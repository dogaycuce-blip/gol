// Gece göğü. İndirilmiş bir gece fotoğrafı yoktur: eldeki gerçek gökyüzü fotoğrafının bulutları gün ışığından arındırılır
// (her nokta, çevresinin geniş ortalamasına bölünür: batan güneşin parıltısı gider, bulutun dokusu kalır) ve ay ışığıyla
// yeniden boyanır. Ay ve yıldızlar kodla çizilir. Işığın ölçülmesi için aynı gölgelendirici küçük bir fotoğrafa da çizilir;
// böylece ortam ışığı, pus ve su gece göğüyle aynı şeyi söyler (hava.js gündüz fotoğrafında ne yapıyorsa).
import * as THREE from 'three';
import { rastgele } from './gurultu.js';

// Fotoğrafın geniş ortalaması: 64 × 32, yumuşatılmış
function ortalamaDoku(image) {
  const { data, width: W, height: H } = image, yari = data instanceof Uint16Array, oku = yari ? (i) => THREE.DataUtils.fromHalfFloat(data[i]) : (i) => data[i];
  const w = 64, h = 32, v = new Float32Array(w * h * 4), kx = W / w, ky = H / h;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let t = [0, 0, 0], n = 0;
    for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) { const k = (Math.floor((j + (b + 0.5) / 8) * ky) * W + Math.floor((i + (a + 0.5) / 8) * kx)) * 4; for (let q = 0; q < 3; q++) t[q] += Math.min(40, oku(k + q)); n++; }
    for (let q = 0; q < 3; q++) v[(j * w + i) * 4 + q] = t[q] / n; v[(j * w + i) * 4 + 3] = 1;
  }
  let a = v;
  for (let tur = 0; tur < 2; tur++) {
    const b = new Float32Array(a.length);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let q = 0; q < 4; q++) {
      let t = 0, s = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -2; di <= 2; di++) { const jj = Math.max(0, Math.min(h - 1, j + dj)), g = (3 - Math.abs(di)) * (2 - Math.abs(dj)); t += a[(jj * w + (i + di + w) % w) * 4 + q] * g; s += g; }
      b[(j * w + i) * 4 + q] = t / s;
    }
    a = b;
  }
  const d = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, THREE.FloatType);
  d.flipY = true; d.wrapS = THREE.RepeatWrapping; d.minFilter = d.magFilter = THREE.LinearFilter; d.colorSpace = THREE.LinearSRGBColorSpace; d.needsUpdate = true;
  return d;
}

export const AY_YARICAP = 0.0066;      // radyan (gerçeği 0,0045; gözün büyük gördüğü kadar büyütüldü)
export const GECE_GLSL = /* glsl */`
uniform sampler2D gokOrt; uniform vec3 ayYon; uniform float kapali;
// x: bulutun örtüsü (0–1), y: dokusu (çevresine göre parlaklığı)
vec2 geceBulut( vec3 foto, vec3 ort ) {
  float l = dot( foto, vec3( 0.2126, 0.7152, 0.0722 ) ), lo = dot( ort, vec3( 0.2126, 0.7152, 0.0722 ) );
  float mavi = ( foto.b - foto.r ) / max( foto.b + foto.r, 1e-4 ), oran = clamp( l / max( lo, 1e-4 ), 0.0, 3.0 );
  float ortu = smoothstep( 0.30, - 0.02, mavi ) * smoothstep( 0.55, 1.15, oran + 0.35 * ( 1.0 - smoothstep( 0.02, 0.2, mavi ) ) );
  return vec2( clamp( ortu, 0.0, 1.0 ), oran );
}
vec3 geceGogu( vec3 d, vec3 foto, vec3 ort ) {
  float y = max( d.y, 0.0 ), ufk = pow( 1.0 - y, 5.0 ), m = max( dot( d, ayYon ), 0.0 );
  vec3 gok = mix( vec3( 0.145, 0.225, 0.46 ), vec3( 0.66, 0.83, 1.14 ), ufk );
  float hale = 0.75 * pow( m, 5.0 ) + 1.9 * pow( m, 90.0 ) + 6.0 * pow( m, 1600.0 );
  gok *= 1.0 + 0.9 * hale;
  vec2 b = geceBulut( foto, ort );
  vec3 bulut = vec3( 0.92, 1.12, 1.46 ) * ( 0.30 + 0.95 * b.y ) * ( 0.62 + 1.1 * pow( m, 4.0 ) + 2.4 * pow( m, 60.0 ) );
  gok = mix( gok, bulut, b.x * 0.72 );
  gok = mix( gok, vec3( 0.52, 0.62, 0.80 ) * ( 0.65 + 0.35 * b.y ) * ( 0.75 + 0.9 * pow( m, 6.0 ) ), kapali );
  return d.y < 0.0 ? gok * mix( 1.0, 0.25, smoothstep( 0.0, - 0.08, d.y ) ) : gok;
}
`;
export const ARAC_GLSL = /* glsl */`
vec2 gokUv( vec3 d ) { return vec2( atan( d.z, d.x ) * 0.15915494309 + 0.5, asin( clamp( d.y, - 1.0, 1.0 ) ) * 0.31830988618 + 0.5 ); }
`;

// Gece göğünü küçük bir fotoğrafa çizer ve piksellerini okur (satır 0 tepe): ölçüm ve ortam ışığı için
function kucukFoto(renderer, uniforms, en = 1024, glsl = GECE_GLSL, islev = 'geceGogu') {
  const boy = en / 2, hedef = new THREE.WebGLRenderTarget(en, boy, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms,
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: `uniform sampler2D gok; varying vec2 vUv; ${ARAC_GLSL} ${glsl}
      void main() { float phi = ( vUv.x - 0.5 ) * 6.28318530718, lat = ( 0.5 - vUv.y ) * 3.14159265359; vec3 d = vec3( cos( phi ) * cos( lat ), sin( lat ), sin( phi ) * cos( lat ) ); vec2 uv = gokUv( d ); gl_FragColor = vec4( ${islev}( d, textureLod( gok, uv, 0.0 ).rgb, textureLod( gokOrt, uv, 0.0 ).rgb ), 1.0 ); }` });
  const ag = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), m); ag.frustumCulled = false;
  const sahne = new THREE.Scene(); sahne.add(ag);
  const eski = renderer.getRenderTarget(), ton = renderer.toneMapping, veri = new Float32Array(en * boy * 4);
  renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(hedef); renderer.render(sahne, new THREE.Camera());
  renderer.readRenderTargetPixels(hedef, 0, 0, en, boy, veri);
  renderer.setRenderTarget(eski); renderer.toneMapping = ton; hedef.dispose(); m.dispose(); ag.geometry.dispose();
  return { data: veri, width: en, height: boy };
}

// foto: gündüz gökyüzü dokusu; ayYon: dünya yönü; kapali: 0 açık gece … 1 ay görünmeyen kapalı gece
export function geceGokKur({ foto, ayYon, kapali = 0, renderer }) {
  foto.wrapS = THREE.RepeatWrapping;
  const u = { gok: { value: foto }, gokOrt: { value: ortalamaDoku(foto.image) }, ayYon: { value: ayYon.clone() }, kapali: { value: kapali }, ayGuc: { value: 9.0 * (1 - kapali) } };
  return { uniforms: u, image: kucukFoto(renderer, u) };
}

// Kodla türetilen gündüz göğü (gunduzgok.js): aynı fotoğraf, aynı ölçüm. B: manzara.js → boya (renkler doğrusal ışıkta)
export function gunduzGokKur({ foto, isikYon, B, glsl, islev, renderer }) {
  foto.wrapS = THREE.RepeatWrapping;
  const r = (a) => ({ value: new THREE.Vector3(...a) }), u = { gok: { value: foto }, gokOrt: { value: ortalamaDoku(foto.image) }, isikYon: { value: isikYon.clone() }, tepeR: r(B.tepe), ufukR: r(B.ufuk), bulutR: r(B.bulut || [1, 1, 1]), golgeR: r(B.golge || [0.6, 0.6, 0.6]), haleR: r(B.hale || [0, 0, 0]), kapali: { value: B.kapali ?? 0 }, doku: { value: B.doku ?? 0.8 }, bulan: { value: B.bulan ?? 0 }, diskGuc: { value: B.disk ?? 0 } };
  return { uniforms: u, image: kucukFoto(renderer, u, 1024, glsl, islev) };
}

// Kubbenin gölgelendiricisi (hava.js → gokKubbesi): gök, ay yüzü
export const GECE_KUBBE = /* glsl */`
      uniform sampler2D gok; uniform float ayGuc;
      varying vec3 vYon;
      ${ARAC_GLSL} ${GECE_GLSL}
      float ayG( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float ayGur( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( ayG( i ), ayG( i + vec2( 1.0, 0.0 ) ), f.x ), mix( ayG( i + vec2( 0.0, 1.0 ) ), ayG( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
      void main() {
        vec3 d = normalize( vYon );
        vec2 uv = gokUv( d );
        vec3 foto = textureLod( gok, uv, 0.0 ).rgb, ort = textureLod( gokOrt, uv, 0.0 ).rgb;
        vec3 renk = geceGogu( d, foto, ort );
        if ( ayGuc > 0.0 && dot( d, ayYon ) > 0.9995 ) {
          vec3 sag = normalize( cross( vec3( 0.0, 1.0, 0.0 ), ayYon ) ), yuk = cross( ayYon, sag );
          vec2 p = vec2( dot( d, sag ), dot( d, yuk ) ) / ${AY_YARICAP.toFixed(5)};
          float r = length( p ), kenar = fwidth( r ) * 0.9;
          float yuz = 1.0 - smoothstep( 1.0 - kenar, 1.0 + kenar, r );
          vec3 n = vec3( p, sqrt( max( 0.0, 1.0 - r * r ) ) );
          float isikli = smoothstep( - 0.06, 0.30, dot( n, normalize( vec3( 0.62, 0.16, 0.77 ) ) ) );      // dolunaya iki gün kala
          float deniz = smoothstep( 0.42, 0.66, ayGur( p * 1.7 + 3.1 ) * 0.62 + ayGur( p * 4.3 + 9.7 ) * 0.38 );
          float ton = mix( 1.0, 0.56, deniz ) * ( 0.90 + 0.18 * ayGur( p * 9.0 ) );
          renk = mix( renk, vec3( 1.0, 0.965, 0.89 ) * ayGuc * ton * isikli + renk * 0.6, yuz * ( 1.0 - 0.65 * geceBulut( foto, ort ).x ) * ( 1.0 - smoothstep( 0.55, 0.90, kapali ) ) );
        }
        gl_FragColor = vec4( renk, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;

// Yıldızlar: ufukta sönük, bulutun arkasında görünmez; parlakları az, sönükleri çok. Yalnız boş göğe düşer.
export function yildizlar({ ayYon, kapali = 0, sayi = 2600 }) {
  const r = rastgele(1859), p = [], g = [], c = [], V = new THREE.Vector3();
  for (let i = 0; i < sayi; i++) {
    const y = 0.02 + 0.98 * r(), f = r() * Math.PI * 2, q = Math.sqrt(1 - y * y); V.set(Math.cos(f) * q, y, Math.sin(f) * q);
    const parlak = Math.min(1, 0.125 * Math.pow(Math.max(r(), 1e-4), -0.60)), son = 1 - Math.exp(-y * 6), t = r(), aya = Math.max(0, V.dot(ayYon));
    p.push(V.x, V.y, V.z); g.push(parlak * son * (1 - 0.8 * Math.pow(aya, 6)) * (1 - kapali), r() * 6.283);
    c.push(...(t < 0.18 ? [1.0, 0.86, 0.70] : t < 0.6 ? [1, 0.97, 0.92] : [0.80, 0.89, 1.0]));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('guc', new THREE.Float32BufferAttribute(g, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return (uniforms) => {
    const m = new THREE.ShaderMaterial({
      name: 'Yıldız', transparent: true, depthWrite: false, fog: false, vertexColors: true, blending: THREE.AdditiveBlending,
      uniforms: { gok: uniforms.gok, gokOrt: uniforms.gokOrt, ayYon: uniforms.ayYon, kapali: uniforms.kapali, zaman: { value: 0 }, boy: { value: 1080 } },
      vertexShader: /* glsl */`
        attribute vec2 guc; uniform sampler2D gok; uniform float zaman; uniform float boy; varying vec3 vRenk;
        ${ARAC_GLSL} ${GECE_GLSL}
        void main() {
          vec2 uv = gokUv( position ); float ortu = geceBulut( textureLod( gok, uv, 0.0 ).rgb, textureLod( gokOrt, uv, 0.0 ).rgb ).x;
          float g = guc.x * ( 1.0 - ortu ) * ( 1.0 + ( 0.10 + 0.22 * pow( 1.0 - position.y, 4.0 ) ) * sin( zaman * 5.1 + guc.y ) * sin( zaman * 3.3 + guc.y * 2.7 ) );
          vRenk = color * min( 1.0, g * 1.9 );
          gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position.z = gl_Position.w;
          gl_PointSize = boy / 1080.0 * ( 1.6 + 2.6 * sqrt( g ) );
          if ( g < 0.012 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vRenk;
        void main() { float q = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( vRenk * exp( - q * q * 3.2 ) * ( 1.0 - smoothstep( 0.8, 1.0, q ) ), 1.0 ); }`,
    });
    const n = new THREE.Points(geo, m); n.name = 'Yıldızlar'; n.frustumCulled = false; n.renderOrder = 11;
    n.onBeforeRender = (re) => { const h = re.getRenderTarget(); m.uniforms.boy.value = h ? h.height : re.domElement.height; };
    return { nokta: n, guncelle: (t) => { m.uniforms.zaman.value = t; } };
  };
}
