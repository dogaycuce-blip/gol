// Göl suyu. Yansıma gerçek: sahne her karede su düzlemine göre ters çevrilip bir kez daha çizilir
// (three.js'in Water örneğindeki ayna yöntemi, MIT). Dalgacıklar kodla üretilen bir eğim dokusundan gelir;
// rüzgârın değdiği yerler pürüzlü, değmediği yerler ayna gibidir.
import * as THREE from 'three';
import { rastgele } from './gurultu.js';
import { ortak, alcakU } from './hava.js';
import { cevre } from './cevre.js';
import { bulutU, bulutGlsl } from './bulut.js';
import { esintiU, ESINTI_GLSL } from './esinti.js';

// Yağmur: suya düşen damlaların açılan halkaları. Göl karelere bölünür; her karede damla, rastgele aralıkla ve her seferinde
// başka bir noktaya düşer. x, y: yüzeyin eğimi; z: damlanın değdiği andaki parlak nokta.
const DAMLA_GLSL = /* glsl */`
vec3 damla( vec2 p, float kareBoy, float hiz, float kay ) {
  vec2 q = p / kareBoy + kay, i = floor( q );
  vec3 h = fract( sin( vec3( dot( i, vec2( 127.1, 311.7 ) ), dot( i, vec2( 269.5, 183.3 ) ), dot( i, vec2( 113.5, 271.9 ) ) ) ) * 43758.5453 );
  float u = zaman * hiz + h.z * 7.0, n = floor( u ), t = u - n; h.xy = fract( h.xy + n * vec2( 0.618, 0.382 ) );
  vec2 d = fract( q ) - 0.5 - ( h.xy - 0.5 ) * 0.46; float r = length( d ), R = 0.03 + t * 0.24;
  float zarf = exp( - pow( ( r - R ) / 0.034, 2.0 ) ) * ( 1.0 - t ) * ( 1.0 - t ) * smoothstep( 0.0, 0.05, t );
  return vec3( d / max( r, 1e-4 ) * zarf * cos( ( r - R ) * 78.0 ), exp( - r * r * 2600.0 ) * smoothstep( 0.10, 0.0, t ) );
}
`;

// Döşenebilir dalga dokusu: R,G = yüzey eğimi (x, z), B = yükseklik.
export function dalgaDokusu(boyut = 256) {
  const r = rastgele(4711), M = 46;
  const kx = new Float32Array(M), ky = new Float32Array(M), gen = new Float32Array(M), faz = new Float32Array(M);
  for (let i = 0; i < M; i++) {
    const k = 2 + Math.pow(r(), 1.6) * 26, aci = (r() - 0.5) * 2.4 + (r() < 0.25 ? Math.PI * r() : 0);
    kx[i] = Math.round(Math.cos(aci) * k); ky[i] = Math.round(Math.sin(aci) * k);
    if (kx[i] === 0 && ky[i] === 0) kx[i] = 3;
    const kk = Math.hypot(kx[i], ky[i]);
    gen[i] = Math.pow(kk, -1.55) * (0.6 + 0.8 * r()); faz[i] = r() * Math.PI * 2;
  }
  const N = boyut * boyut, ex = new Float32Array(N), ez = new Float32Array(N), hh = new Float32Array(N);
  const w = Math.PI * 2 / boyut;
  for (let y = 0; y < boyut; y++) for (let x = 0; x < boyut; x++) {
    let sx = 0, sz = 0, h = 0;
    for (let i = 0; i < M; i++) {
      const f = (kx[i] * x + ky[i] * y) * w + faz[i], c = Math.cos(f) * gen[i];
      h += Math.sin(f) * gen[i]; sx += c * kx[i]; sz += c * ky[i];
    }
    const k = y * boyut + x; ex[k] = sx; ez[k] = sz; hh[k] = h;
  }
  let kare = 0, hEn = 0;
  for (let i = 0; i < N; i++) { kare += ex[i] * ex[i] + ez[i] * ez[i]; hEn = Math.max(hEn, Math.abs(hh[i])); }
  const kok = Math.sqrt(kare / (2 * N));   // eksen başına etkin eğim → 1'e ölçeklenir
  const v = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    v[i * 4] = Math.max(0, Math.min(255, Math.round((0.5 + ex[i] / kok / 8) * 255)));
    v[i * 4 + 1] = Math.max(0, Math.min(255, Math.round((0.5 + ez[i] / kok / 8) * 255)));
    v[i * 4 + 2] = Math.round((0.5 + 0.5 * hh[i] / hEn) * 255);
    v[i * 4 + 3] = 255;
  }
  const doku = new THREE.DataTexture(v, boyut, boyut, THREE.RGBAFormat, THREE.UnsignedByteType);
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.minFilter = THREE.LinearMipmapLinearFilter; doku.magFilter = THREE.LinearFilter;
  doku.generateMipmaps = true; doku.anisotropy = 8;
  doku.needsUpdate = true;
  return doku;
}

// Kutupsal su ağı: yakında sık, ufka doğru seyrek.
function suAgi(rSon = 45000) {
  const NA = 96, NR = 72, r0 = 0.6, g = Math.pow(rSon / r0, 1 / (NR - 1));
  const konum = [0, 0, 0], dizin = [];
  for (let i = 0; i < NR; i++) {
    const r = r0 * Math.pow(g, i);
    for (let j = 0; j < NA; j++) { const a = j / NA * Math.PI * 2; konum.push(r * Math.cos(a), 0, r * Math.sin(a)); }
  }
  for (let j = 0; j < NA; j++) dizin.push(0, 1 + (j + 1) % NA, 1 + j);
  for (let i = 0; i < NR - 1; i++) for (let j = 0; j < NA; j++) {
    const j2 = (j + 1) % NA, a = 1 + i * NA + j, b = 1 + i * NA + j2, c = 1 + (i + 1) * NA + j, d = 1 + (i + 1) * NA + j2;
    dizin.push(a, b, c, b, d, c);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(konum, 3));
  geo.setIndex(dizin);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), rSon);
  return geo;
}

// Yalnız sudaki yansımada çizilenler (arazinin seyrek örgüsü) bu katmandadır; asıl kamera onu görmez.
export const YANSIMA_KATMANI = 4;

export class Su extends THREE.Mesh {
  // dip: kiyi.js'ten zemin yüksekliği haritası { doku, yer: (orta x, orta z, kenar boyu) }; sığ suda dip görünür, kıyıda ince köpük olur
  constructor({ en = 1024, boy = 512, dalga, gurultu, gunesYon, gunesRenk, gokRenk, suRenk, iz, dip }) {
    super(suAgi());
    this.isSu = true;
    this.frustumCulled = false;
    const scope = this;

    const mirrorPlane = new THREE.Plane();
    const normal = new THREE.Vector3(0, 1, 0);
    const mirrorWorldPosition = new THREE.Vector3();
    const cameraWorldPosition = new THREE.Vector3();
    const rotationMatrix = new THREE.Matrix4();
    const lookAtPosition = new THREE.Vector3(0, 0, -1);
    const clipPlane = new THREE.Vector4();
    const view = new THREE.Vector3();
    const target = new THREE.Vector3();
    const q = new THREE.Vector4();
    const textureMatrix = new THREE.Matrix4();
    const mirrorCamera = new THREE.PerspectiveCamera();
    mirrorCamera.layers.enable(YANSIMA_KATMANI);
    const renderTarget = new THREE.WebGLRenderTarget(en, boy, { type: THREE.HalfFloatType });
    this.hedef = renderTarget;
    this.aynaKamera = mirrorCamera;

    this.material = new THREE.ShaderMaterial({
      name: 'Su',
      fog: true,
      // sığ yerde saydamlaşır: renk önceden saydamlıkla çarpılmış olarak yazılır
      transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: true,
      uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), {
        ayna: { value: renderTarget.texture },
        textureMatrix: { value: textureMatrix },
        dalga: { value: dalga }, gurultu: { value: gurultu },
        zaman: { value: 0 },
        gunesYon: { value: gunesYon }, gunesRenk: { value: gunesRenk },
        gokRenk: { value: gokRenk }, suRenk: { value: suRenk },
        gunesGuc: { value: 1.0 },
        izDoku: { value: iz ? iz.doku : null }, izMerkez: { value: iz ? iz.merkez : new THREE.Vector2() }, izBoy: { value: iz ? iz.boy : 1 },
        dip: { value: dip ? dip.doku : null }, dipYer: { value: dip ? dip.yer : new THREE.Vector3( 0, 0, 0 ) },
        sisUfuk: ortak.sisUfuk, sisAyar: ortak.sisAyar, ...alcakU, ...esintiU, ...(cevre.bulut ? bulutU : {}),
      }),
      vertexShader: /* glsl */`
        uniform mat4 textureMatrix;
        varying vec4 vAyna; varying vec3 vDunya;
        #include <common>
        #include <fog_pars_vertex>
        #include <logdepthbuf_pars_vertex>
        void main() {
          vec4 d = modelMatrix * vec4( position, 1.0 );
          vDunya = d.xyz;
          vAyna = textureMatrix * d;
          vec4 mvPosition = viewMatrix * d;
          gl_Position = projectionMatrix * mvPosition;
          #include <logdepthbuf_vertex>
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D ayna; uniform sampler2D dalga; uniform sampler2D gurultu; uniform sampler2D izDoku;
        uniform vec2 izMerkez; uniform float izBoy;
        uniform sampler2D dip; uniform vec3 dipYer;
        uniform mat4 textureMatrix;
        uniform float zaman; uniform float gunesGuc;
        uniform vec3 gunesYon; uniform vec3 gunesRenk; uniform vec3 gokRenk; uniform vec3 suRenk;
        varying vec4 vAyna; varying vec3 vDunya;
        #include <common>
        #include <fog_pars_fragment>
        #include <logdepthbuf_pars_fragment>

        vec2 aynaUv( vec3 yon ) { vec4 q = textureMatrix * vec4( yon, 0.0 ); return q.xy / max( q.w, 1e-5 ); }
        vec3 aynaOku( vec2 uv ) {
          vec3 c = textureLod( ayna, clamp( uv, 0.001, 0.999 ), 0.0 ).rgb;
          float l = max( c.r, max( c.g, c.b ) );
          return c * min( 1.0, 24.0 / max( l, 1e-4 ) );   // güneş diskinin patlamasını kırp; parıltı ayrıca hesaplanır
        }

        ${ESINTI_GLSL}${bulutGlsl()}${cevre.islak ? DAMLA_GLSL : ''}
        void main() {
          #include <logdepthbuf_fragment>
          vec3 V = cameraPosition - vDunya; float uz = length( V ); V /= uz;
          vec2 p = vDunya.xz;

          // rüzgâr yamaları: 0 = ayna gibi durgun, 1 = pürüzlü
          vec4 yg = texture2D( gurultu, p / 420.0 + zaman * 0.0005 );
          float yama = yg.r * 0.6 + yg.b * 0.4;
          float kip = mix( 0.16, 1.0, smoothstep( 0.42, 0.58, yama ) );${cevre.islak ? ' kip = mix( kip, 0.62, 0.55 );' : cevre.sis ? ' kip *= 0.62;' : ''}

          // esinti kuşağı: suyu kırıştırır, yansımayı dağıtır (kenarı yamalarla kırılır)
          float eg = esintiGuc( p ) * mix( 0.65, 1.15, smoothstep( 0.40, 0.60, yama ) ); kip = max( kip, eg * 1.1 );

          // çözülebilen dalgacıklar (yakın)
          vec2 e = vec2( 0.0 );
          e += ( texture2D( dalga, p / 5.7 + zaman * vec2( 0.034, 0.019 ) ).rg - 0.5 ) * 8.0 * 0.030;
          e += ( texture2D( dalga, p.yx / 1.9 + zaman * vec2( - 0.060, 0.041 ) ).gr - 0.5 ) * 8.0 * 0.020;
          e += ( texture2D( dalga, p / 21.0 + zaman * vec2( 0.012, - 0.010 ) ).rg - 0.5 ) * 8.0 * 0.022;
          e *= kip * ( 1.0 + 0.45 * eg );
          if ( eg > 0.01 && uz < 60.0 ) e += ( texture2D( dalga, p / 0.92 + esintiSaat * vec2( - 0.62, - 0.36 ) ).rg - 0.5 ) * 0.34 * eg * ( 1.0 - smoothstep( 14.0, 60.0, uz ) );      // ince kırışıklar, rüzgârla yürür

          // dibin derinliği (metre); haritanın dışında göl derindir
          float derin = 20.0;
          vec2 dUv = ( p - dipYer.xy ) / max( dipYer.z, 1.0 ) + 0.5;
          if ( dipYer.z > 0.0 && dUv.x > 0.0 && dUv.x < 1.0 && dUv.y > 0.0 && dUv.y < 1.0 ) derin = - textureLod( dip, dUv, 0.0 ).r;
          float cirpinti = 0.0;
          if ( derin < 2.0 ) {
            cirpinti = textureLod( dalga, p / 7.0 + zaman * vec2( 0.021, - 0.013 ), 0.0 ).b - 0.5;
            derin = max( derin + cirpinti * 0.05 + 0.012 * sin( zaman * 0.9 + p.x * 0.35 + p.y * 0.28 ), 0.0 );
            e *= mix( 0.55, 1.0, smoothstep( 0.0, 1.2, derin ) );
          }

          // sandalın ve küreklerin bıraktığı halkalar (sandalı izleyen küçük dokudan)
          vec2 izUv = ( p - izMerkez ) / izBoy + 0.5;
          vec2 izKenar = min( izUv, 1.0 - izUv );
          vec3 iz = textureLod( izDoku, clamp( izUv, 0.0, 1.0 ), 0.0 ).rgb * smoothstep( 0.0, 0.07, min( izKenar.x, izKenar.y ) );
          e += iz.rg;
${cevre.islak ? `          float dml = 0.0, dmy = 1.0 - smoothstep( 7.0, 26.0, uz );
          if ( dmy > 0.0 ) { vec3 a = damla( p, 0.46, 0.9, 0.0 ), b = damla( p.yx, 0.31, 1.15, 13.7 ), c = damla( p, 0.62, 0.75, 31.3 ); e += ( a.xy + b.yx * 0.8 + c.xy ) * 0.34 * dmy; dml = ( a.z + b.z + c.z ) * ( 1.0 - smoothstep( 3.0, 10.0, uz ) ); }
` : ''}
          // çözülemeyen pürüz (uzak): piksel başına düşen dalgacıklar görünmez ama yansımayı yukarı doğru sürer
          float uzakP = smoothstep( 12.0, 160.0, uz );
          float sigma = 0.042 * kip * ( 1.0 + 0.9 * eg ) * uzakP + 0.0035 + iz.b * 0.06${cevre.islak ? ' + 0.022 * smoothstep( 5.0, 30.0, uz )' : ''};

          vec3 N = normalize( vec3( - e.x, 1.0, - e.y ) );
          vec2 ileri = normalize( V.xz + 1e-6 );
          vec3 Rduz = reflect( - V, vec3( 0.0, 1.0, 0.0 ) );
          vec2 uv0 = vAyna.xy / vAyna.w;
          vec2 uvDuz = aynaUv( Rduz );

          // üç örnek: yüzey izleyene doğru eğildikçe yansıma göğün daha yukarısından gelir
          vec3 yansima = vec3( 0.0 );
          for ( int i = 0; i < 3; i ++ ) {
            float a = ( float( i ) * 1.15 - 0.35 ) * sigma;
            float w = i == 0 ? 0.36 : ( i == 1 ? 0.42 : 0.22 );
            vec3 Ni = normalize( N + vec3( ileri.x, 0.0, ileri.y ) * a );
            vec3 R = reflect( - V, Ni );
            R.y = max( R.y, 0.004 );
            yansima += aynaOku( uv0 + aynaUv( normalize( R ) ) - uvDuz ) * w;
          }

          // Fresnel: ortalama eğim izleyene dönük olduğundan uzakta tam ayna olmaz
          vec3 Nf = normalize( N + vec3( ileri.x, 0.0, ileri.y ) * sigma * 0.9 );
          float nv = max( dot( Nf, V ), 0.0 );
          float F = 0.02 + 0.98 * pow( 1.0 - nv, 5.0 );
          F *= 1.0 - 0.52 * eg * smoothstep( 5.0, 40.0, uz );      // kırışan suyun yüzü göze döner: daha az yansıtır, koyu görünür

          // güneş parıltısı
          vec3 Rg = reflect( - V, Nf );
          float c = max( dot( Rg, gunesYon ), 0.0 );
          float se = max( sigma * 1.6, 0.006 );
          float parilti = exp( - ( 1.0 - c ) / ( 2.0 * se * se ) ) * min( 0.012 / ( se * se ), 60.0 ) * gunesGuc;

          float gi = ${cevre.bulut ? 'bulutIsik( p )' : '1.0'}; parilti *= gi;
          // suyun kendi rengi (derin göl)
          vec3 govde = suRenk * ( gokRenk * 0.9 + gunesRenk * 0.35 * gi * max( gunesYon.y, 0.08 ) * gunesGuc );

          // sığ su: ışık dibe iner ve döner; yeşili ve mavisi daha az soğurulur
          // eğik bakışta ışık dibi, bakılan noktanın ilerisinde bulur: derinlik oradan okunur (yoksa sığlığın kenarı cetvelle çizilmiş gibi durur)
          float derinA = derin;
          if ( derin < 6.0 ) { vec2 gi = V.xz / max( V.y, 0.08 ); for ( int i = 0; i < 2; i ++ ) derinA = max( derinA, - textureLod( dip, ( p - gi * derinA - dipYer.xy ) / dipYer.z + 0.5, 0.0 ).r ); }
          float yol = derinA * ( 1.0 + 1.0 / sqrt( 1.0 - ( 1.0 - V.y * V.y ) * 0.565 ) );
          float gecen = exp( - yol * 0.62 );
          vec3 sig = vec3( 0.052, 0.120, 0.100 ) * ( gokRenk * 0.9 + gunesRenk * 0.5 * gi * max( gunesYon.y, 0.08 ) );
          govde = mix( sig, govde, smoothstep( 0.4, 5.0, derin ) );
          // kıyıda ince, kesik köpük
          float kopuk = 0.0;
          if ( derin < 0.03 ) kopuk = smoothstep( 0.030, 0.006, derin ) * smoothstep( 0.0, 0.28, cirpinti + 0.10 * sin( zaman * 0.7 + p.x * 1.3 - p.y ) ) * ( 0.35 + 0.65 * textureLod( gurultu, p / 1.3, 1.0 ).g );
          float saydam = ( 1.0 - F ) * gecen * ( 1.0 - 0.6 * kopuk );
          vec3 renk = mix( govde * ( 1.0 - gecen ), yansima, F ) + gunesRenk * parilti * F + kopuk * 0.35 * ( gokRenk + gunesRenk * 0.3 * gi )${cevre.islak ? ' + dml * 0.16 * gokRenk' : ''};
          float ort = max( 1.0 - saydam, 0.02 );
          gl_FragColor = vec4( renk / ort, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4( gl_FragColor.rgb * ort, ort );
        }`,
    });

    this.onBeforeRender = function (renderer, scene, camera) {
      mirrorWorldPosition.setFromMatrixPosition(scope.matrixWorld);
      cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
      normal.set(0, 1, 0);
      view.subVectors(mirrorWorldPosition, cameraWorldPosition);
      if (view.dot(normal) > 0) return;   // kamera suyun altındaysa ayna çizilmez
      view.reflect(normal).negate();
      view.add(mirrorWorldPosition);

      rotationMatrix.extractRotation(camera.matrixWorld);
      lookAtPosition.set(0, 0, -1).applyMatrix4(rotationMatrix).add(cameraWorldPosition);
      target.subVectors(mirrorWorldPosition, lookAtPosition);
      target.reflect(normal).negate();
      target.add(mirrorWorldPosition);

      mirrorCamera.position.copy(view);
      mirrorCamera.up.set(0, 1, 0).applyMatrix4(rotationMatrix).reflect(normal);
      mirrorCamera.lookAt(target);
      mirrorCamera.near = camera.near; mirrorCamera.far = camera.far;
      mirrorCamera.updateMatrixWorld();
      mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);

      textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
      textureMatrix.multiply(mirrorCamera.projectionMatrix);
      textureMatrix.multiply(mirrorCamera.matrixWorldInverse);

      // Su düzleminin altını kırpan eğik yakın düzlem (Lengyel)
      mirrorPlane.setFromNormalAndCoplanarPoint(normal, mirrorWorldPosition);
      mirrorPlane.applyMatrix4(mirrorCamera.matrixWorldInverse);
      clipPlane.set(mirrorPlane.normal.x, mirrorPlane.normal.y, mirrorPlane.normal.z, mirrorPlane.constant);
      const pm = mirrorCamera.projectionMatrix;
      q.x = (Math.sign(clipPlane.x) + pm.elements[8]) / pm.elements[0];
      q.y = (Math.sign(clipPlane.y) + pm.elements[9]) / pm.elements[5];
      q.z = -1.0;
      q.w = (1.0 + pm.elements[10]) / pm.elements[14];
      clipPlane.multiplyScalar(2.0 / clipPlane.dot(q));
      pm.elements[2] = clipPlane.x;
      pm.elements[6] = clipPlane.y;
      pm.elements[10] = clipPlane.z + 1.0;
      pm.elements[14] = clipPlane.w;

      const eskiHedef = renderer.getRenderTarget();
      const eskiXr = renderer.xr.enabled, eskiGolge = renderer.shadowMap.autoUpdate;
      scope.visible = false;
      renderer.xr.enabled = false;
      renderer.shadowMap.autoUpdate = false;
      // Su, aynanın yalnız ufuktan aşağısını okur (yansıyan ışın hep yukarı gider): üst bölüm hiç çizilmez.
      // Ufuk, sandal yatınca eğilir; ekranın iki yanındaki yüksekliğinin büyüğü ve birkaç piksel pay alınır.
      const m = mirrorCamera.matrixWorldInverse.elements, P0 = camera.projectionMatrix.elements, H = renderTarget.height;
      let ust = H;
      if (m[5] < -0.1) { const b = (x) => P0[5] / m[5] * (m[6] - m[4] * x / P0[0]); ust = Math.min(H, Math.ceil((Math.max(b(-1), b(1)) * 0.5 + 0.5) * H) + 6); }
      if (ust <= 0) { scope.visible = true; renderer.xr.enabled = eskiXr; renderer.shadowMap.autoUpdate = eskiGolge; return; }
      renderTarget.scissor.set(0, 0, renderTarget.width, ust); renderTarget.scissorTest = ust < H;
      renderer.setRenderTarget(renderTarget);
      renderer.state.buffers.depth.setMask(true);
      if (renderer.autoClear === false) renderer.clear();
      renderer.render(scene, mirrorCamera);
      scope.visible = true;
      renderer.xr.enabled = eskiXr;
      renderer.shadowMap.autoUpdate = eskiGolge;
      renderer.setRenderTarget(eskiHedef);
      const viewport = camera.viewport;
      if (viewport !== undefined) renderer.state.viewport(viewport);
    };
  }

  boyutla(en, boy) { this.hedef.setSize(en, boy); }
}
