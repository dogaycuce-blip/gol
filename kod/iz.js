// Suyun sandala ve küreklere tepkisi: küreğin girdiği ve çıktığı yerde halkalar, gövdenin ardında iz.
// Her halka küçük bir dokuya (sandalı izleyen, kuşbakışı bir kare) eğim olarak çizilir; su bu dokuyu
// piksel başına bir kez okur. Böylece halka sayısı arttıkça suyun çizim maliyeti artmaz.
import * as THREE from 'three';

const EN_COK = 192;

export function izKur({ boy = 22, cozunurluk = 384 } = {}) {
  const hedef = new THREE.WebGLRenderTarget(cozunurluk, cozunurluk, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  hedef.texture.wrapS = hedef.texture.wrapT = THREE.ClampToEdgeWrapping;

  // her halka bir örnek: (x, z, doğum anı, güç) ve (yayılma hızı, dalga boyu, ömür, ilk yarıçap)
  const a1 = new Float32Array(EN_COK * 4), a2 = new Float32Array(EN_COK * 4);
  for (let i = 0; i < EN_COK; i++) a1[i * 4 + 2] = -1e6;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const o1 = new THREE.InstancedBufferAttribute(a1, 4), o2 = new THREE.InstancedBufferAttribute(a2, 4);
  o1.setUsage(THREE.DynamicDrawUsage); o2.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('halka', o1); geo.setAttribute('bicim', o2);
  geo.instanceCount = EN_COK;

  const malzeme = new THREE.ShaderMaterial({
    name: 'Iz', depthTest: false, depthWrite: false, fog: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { merkez: { value: new THREE.Vector2() }, yari: { value: boy / 2 }, zaman: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec4 halka; attribute vec4 bicim;
      uniform vec2 merkez; uniform float yari; uniform float zaman;
      varying vec2 vYer; varying vec4 vHalka; varying vec4 vBicim;
      void main() {
        float yas = zaman - halka.z;
        float dis = bicim.w + bicim.x * yas + bicim.y * ( 1.0 + 0.35 * yas ) * 3.0;   // halkanın şu anki dış sınırı (dalga boyu yaşla uzar; kare dar kalırsa halka düz bir çizgiyle kesilir)
        vec2 yer = halka.xy + position.xy * dis;
        vYer = yer - halka.xy; vHalka = halka; vBicim = bicim;
        gl_Position = vec4( ( yer - merkez ) / yari, 0.0, 1.0 );
        if ( yas < 0.0 || yas > bicim.z ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );   // ölü halka: ekran dışı
      }`,
    fragmentShader: /* glsl */`
      uniform float zaman;
      varying vec2 vYer; varying vec4 vHalka; varying vec4 vBicim;
      void main() {
        float yas = zaman - vHalka.z;
        float r = length( vYer );
        float R = vBicim.w + vBicim.x * yas;
        float boyu = vBicim.y * ( 1.0 + 0.35 * yas );
        float zarf = exp( - pow( ( r - R ) / ( boyu * 1.3 ), 2.0 ) );
        float guc = vHalka.w * smoothstep( 0.0, 0.12, yas ) * ( 1.0 - smoothstep( vBicim.z * 0.55, vBicim.z, yas ) ) * sqrt( vBicim.w / max( R, vBicim.w ) );
        float egim = guc * zarf * cos( 6.2831853 * ( r - R ) / boyu );
        vec2 yon = vYer / max( r, 1e-4 );
        // ortadaki çalkantı: küreğin bıraktığı "göz"
        float calkanti = vHalka.w * exp( - r * r / ( vBicim.w * vBicim.w * 6.0 ) ) * exp( - yas / 1.4 );
        if ( vBicim.w > 0.25 ) calkanti *= smoothstep( 0.0, 0.4, yas );      // balığın geniş halkası suyu bir anda bulandırmasın
        gl_FragColor = vec4( yon * egim, calkanti, 1.0 );
      }`,
  });
  const ag = new THREE.Mesh(geo, malzeme); ag.frustumCulled = false;
  const sahne = new THREE.Scene(); sahne.add(ag);
  const kam = new THREE.Camera();

  let sira = 0;
  const eskiRenk = new THREE.Color();
  function halkaEkle(x, z, t, guc, hiz, dalgaBoyu, omur, yaricap) {
    const i = sira; sira = (sira + 1) % EN_COK;
    a1[i * 4] = x; a1[i * 4 + 1] = z; a1[i * 4 + 2] = t; a1[i * 4 + 3] = guc;
    a2[i * 4] = hiz; a2[i * 4 + 1] = dalgaBoyu; a2[i * 4 + 2] = omur; a2[i * 4 + 3] = yaricap;
    o1.needsUpdate = true; o2.needsUpdate = true;
  }

  // hareket.js'in olaylarını halkalara çevirir
  function olay(o, t) {
    const g = o.guc;
    if (o.tur === 'giris') { halkaEkle(o.x, o.z, t, 0.11 * g, 0.46, 0.22, 5.0, 0.12); halkaEkle(o.x, o.z, t + 0.18, 0.05 * g, 0.34, 0.16, 3.5, 0.08); }
    else if (o.tur === 'iz') halkaEkle(o.x, o.z, t, 0.05 * g, 0.34, 0.18, 3.6, 0.10);
    else if (o.tur === 'cikis') { halkaEkle(o.x, o.z, t, 0.085 * g, 0.40, 0.25, 6.0, 0.16); halkaEkle(o.x, o.z, t + 0.25, 0.04 * g, 0.30, 0.18, 4.0, 0.10); }
    else if (o.tur === 'burun') halkaEkle(o.x, o.z, t, 0.040 * g, 0.50, 0.30, 5.5, 0.10);
    else if (o.tur === 'dumen') halkaEkle(o.x, o.z, t, 0.030 * g, 0.30, 0.34, 4.5, 0.24);
    else if (o.tur === 'dayanma') halkaEkle(o.x, o.z, t, 0.12 * g, 0.55, 0.32, 5.0, 0.20);
    else if (o.tur === 'kipirti') halkaEkle(o.x, o.z, t, 0.016 * g, 0.36, 0.20, 3.5, 0.10);
    // balık: su bir noktadan kabarır, sonra iç içe üç halka sandala varacak hızla açılır
    else if (o.tur === 'balik') {
      halkaEkle(o.x, o.z, t, 0.13 * g, 0.16, 0.55, 1.9, 0.10);
      halkaEkle(o.x, o.z, t + 0.25, 0.230 * g, 0.80, 0.34, 7.0, 0.38); halkaEkle(o.x, o.z, t + 0.65, 0.170 * g, 0.76, 0.30, 6.8, 0.32); halkaEkle(o.x, o.z, t + 1.10, 0.100 * g, 0.72, 0.28, 6.4, 0.26);
    }
  }

  // Dokuyu çizer: merkez sandalın yeri. Halkalar dünya koordinatında saklandığı için sandal ilerlese de yerlerinde kalırlar.
  function ciz(renderer, cx, cz, t) {
    malzeme.uniforms.merkez.value.set(cx, cz); malzeme.uniforms.zaman.value = t;
    const eski = renderer.getRenderTarget(), eskiTon = renderer.toneMapping, eskiAlfa = renderer.getClearAlpha();
    renderer.getClearColor(eskiRenk);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(hedef);
    renderer.setClearColor(0x000000, 0); renderer.clear();
    renderer.render(sahne, kam);
    renderer.setRenderTarget(eski);
    renderer.setClearColor(eskiRenk, eskiAlfa);
    renderer.toneMapping = eskiTon;
  }

  return { doku: hedef.texture, boy, olay, halkaEkle, ciz, merkez: malzeme.uniforms.merkez.value };
}
