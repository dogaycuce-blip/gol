// Gökyüzü, güneş ve pus. Gökyüzü gerçek bir 360° fotoğraftır (HDR); güneşin yeri, rengi ve ufuk rengi
// o fotoğraftan ölçülür, böylece ışık, pus ve su gökyüzüyle aynı şeyi söyler.
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { gece, LAMBA_GLSL } from './isiklar.js';
import { kar, KAR_GLSL, KAR_BOYA } from './kar.js';
import { cevre } from './cevre.js';
import { bulutU, bulutGlsl } from './bulut.js';
import { suIsigiU, suIsigiGlsl } from './suisigi.js';
import { geceGokKur, gunduzGokKur, GECE_KUBBE, ARAC_GLSL, yildizlar } from './gecegok.js';
import { GUNDUZ_GLSL, GUNDUZ_ISLEV, GUNDUZ_KUBBE } from './gunduzgok.js';

const UFUK_N = 128;

// Alçak sis: suyun üstünde yatan bir iki metrelik ince katman; açık sabahlarda ve serin gecelerde. Pus formülünün içine girer, su da oradan geçer.
// Yoğunluk y yükseldikçe exp(-y / BOY) ile söner; ışın boyunca toplamı elle çözülür. sade: tek öbek okuması; tam: ışın boyunca dört okuma ve sandalın açtığı yarık.
export const alcakSisVar = (k) => k.hava === 'acik' && (k.saat === 'sabah' || (k.saat === 'gece' && (k.mevsim === 'sonbahar' || k.mevsim === 'ilkbahar')));
export const alcakSisYogun = (k) => ({ ilkbahar: 0.0075, yaz: 0.0050, sonbahar: 0.0100, kis: 0.0070 }[k.mevsim]) * (k.saat === 'gece' ? 0.75 : 1);
export const alcakU = { alcak: { value: new THREE.Vector4(0, 0, 0, 0) }, alcakSaat: { value: 0 } };      // x: yoğunluk, y, z: sandalın yeri (dünya x, z), w: yarığın gücü
const ALCAK_GLSL = (tam) => /* glsl */`
  uniform vec4 alcak; uniform float alcakSaat;
  // öbekler: 0,25–1,6; rüzgârla çok ağır sürüklenir
  float sisObek( vec2 p ) {
    p = p / 38.0 - alcakSaat * vec2( 0.0070, 0.0039 ); p += 0.6 * sin( p.yx * 0.73 + 1.3 );
    float a = sin( p.x * 1.1 + sin( p.y * 1.7 + alcakSaat * 0.021 ) ) * sin( p.y * 0.9 + 0.8 * sin( p.x * 1.3 ) ), b = sin( p.x * 2.9 + p.y * 1.4 + 2.0 * sin( p.y * 1.1 ) );
    return clamp( 0.85 + 0.62 * a + 0.22 * b, 0.2, 1.7 );
  }
  float alcakSis() {
    const float BOY = 1.15;
    float uz = length( vSisYon ), y0 = cameraPosition.y, y1 = y0 + vSisYon.y, bas = 0.0;
    if ( y0 < 0.0 ) { if ( y1 <= 0.0 ) return 0.0; bas = - y0 / ( y1 - y0 ); y0 = 0.0; }      // ayna: ışının yalnız suyun üstünde kalan bölümü
    y1 = max( y1, 0.0 ); float dy = y1 - y0, L = uz * ( 1.0 - bas );
    float e0 = exp( - y0 / BOY ), opt = abs( dy ) > 0.02 ? BOY * ( e0 - exp( - y1 / BOY ) ) / dy : e0;
    // sisin içinde kalan bölüm: yükselen ışın katmandan erken çıkar, öbek oradan okunur
    float ic = dy > 2.0 * BOY ? 2.0 * BOY / dy : 1.0;
    ${tam ? `float ob = 0.0, ag = 0.0; for ( int i = 0; i < 4; i ++ ) { float s = ( float( i ) + 0.5 ) / 4.0, w = exp( - max( y0 + dy * s * ic, 0.0 ) / BOY ); vec2 q = cameraPosition.xz + vSisYon.xz * mix( bas, 1.0, s * ic ), m = q - alcak.yz; ob += w * sisObek( q ) * ( 1.0 - alcak.w * exp( - dot( m, m ) / 220.0 ) ); ag += w; } ob /= max( ag, 1e-4 );` : 'float ob = sisObek( cameraPosition.xz + vSisYon.xz * mix( bas, 1.0, 0.55 * ic ) );'}
    return 1.0 - exp( - alcak.x * L * opt * ob * smoothstep( 4.0, 26.0, L ) );
  }
`;
// Bütün malzemelerin paylaştığı pus bilgisi.
export const ortak = {
  sisUfuk: { value: null },                                   // ufuk rengi şeridi (yön açısına göre)
  sisAyar: { value: new THREE.Vector4(1.5e-4, 1 / 1100, 0, 0) }, // x: göl düzeyinde yoğunluk, y: yükseklikle sönme
};

// three.js'in sis parçalarını değiştir: pus, ton eşlemeden ÖNCE ve doğrusal ışıkta uygulanır;
// rengi tek değil, bakılan yöndeki ufkun rengidir; yükseldikçe incelir (dağ dorukları pustan çıkar).
export function pusuKur() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying vec3 vSisYon;
#endif`;
  C.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vSisYon = transpose( mat3( viewMatrix ) ) * mvPosition.xyz;
#endif`;
  C.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogDensity;
  varying vec3 vSisYon;
  uniform sampler2D sisUfuk;
  uniform vec4 sisAyar;
  ${cevre.alcakSis ? ALCAK_GLSL(cevre.alcakSis === 'tam') : ''}
  vec3 pusUygula( vec3 renk ) {
    float uz = length( vSisYon );
    vec3 yon = vSisYon / max( uz, 1e-4 );
    float t = yon.y * sisAyar.y * uz;
    float ort = abs( t ) > 1e-3 ? ( 1.0 - exp( - t ) ) / t : 1.0 - 0.5 * t;
    float optik = sisAyar.x * exp( - sisAyar.y * cameraPosition.y ) * uz * ort;
    float f = 1.0 - exp( - optik );
    float u = atan( yon.z, yon.x ) * 0.15915494309 + 0.5;
    vec3 ufuk = texture2D( sisUfuk, vec2( u, 0.5 ) ).rgb;
    ${cevre.alcakSis ? 'renk = mix( renk, ufuk * 1.04, alcakSis() );' : ''}
    return mix( renk, ufuk, f );
  }
#endif`;
  C.fog_fragment = '';
  C.tonemapping_fragment = /* glsl */`
#ifdef USE_FOG
  gl_FragColor.rgb = pusUygula( gl_FragColor.rgb );
#endif
` + C.tonemapping_fragment;
}

// Hazır (three.js) malzemelere ortak pus bilgisini bağlar. Başka bir onBeforeCompile varsa ondan sonra çalışır.
export function karli(malzeme) { if (kar.acik) malzeme.defines = { ...malzeme.defines, KARLI: '' }; return malzeme; }   // yukarı bakan yüzleri karlı
export function pusBagla(malzeme, ek) {
  malzeme.onBeforeCompile = (shader, renderer) => {
    shader.uniforms.sisUfuk = ortak.sisUfuk;
    shader.uniforms.sisAyar = ortak.sisAyar;
    if (cevre.alcakSis) Object.assign(shader.uniforms, alcakU);
    if (ek) ek(shader, renderer);
    // bulut gölgesi ve (yerleşim gölgesini okuyan yüzeylerde) sudan seken güneş; dünya yeri, pusun taşıdığı bakış yönünden bulunur
    if (cevre.bulut || cevre.suIsigi) {
      Object.assign(shader.uniforms, cevre.bulut ? bulutU : {}, cevre.suIsigi ? suIsigiU : {}); const golgeli = shader.fragmentShader.includes('koyGolgeOku( vKoyGolge');
      let blok = cevre.bulut ? 'float bi = bulutIsik( hy.xz ); reflectedLight.directDiffuse *= bi; reflectedLight.directSpecular *= bi;' : 'const float bi = 1.0;';
      if (cevre.suIsigi && golgeli) blok += ' vec3 hN = inverseTransformDirection( nonPerturbedNormal, viewMatrix ); float ss = suSeken( hy, hN, esintiSaat ); if ( ss > 0.0 ) reflectedLight.directDiffuse += directionalLights[ 0 ].color * RECIPROCAL_PI * diffuseColor.rgb * ss * bi * mix( 0.18, 1.0, koyGolgeOku( vKoyGolge, max( 0.3, dot( normal, directionalLights[ 0 ].direction ) ) ) );';
      shader.fragmentShader = shader.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + bulutGlsl() + (cevre.suIsigi && golgeli ? 'uniform float esintiSaat;' + suIsigiGlsl() : ''))
        .replace('#include <aomap_fragment>', '#if NUM_DIR_LIGHTS > 0\n{ vec3 hy = cameraPosition + vSisYon; ' + blok + ' }\n#endif\n#include <aomap_fragment>');
    }
    if (kar.acik && malzeme.defines?.KARLI !== undefined) shader.fragmentShader = shader.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + KAR_GLSL).replace('#include <emissivemap_fragment>', KAR_BOYA + '#include <emissivemap_fragment>');
    // yağmur: ıslanan yüzey koyulaşır ve parlar; yukarı bakan yüz daha çok. Boyalı yüzey (userData.boyali) su emmez, yalnız parlar.
    if (cevre.islak && shader.fragmentShader.includes('#include <roughnessmap_fragment>')) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`
      { float ust = smoothstep( - 0.3, 0.7, inverseTransformDirection( normal, viewMatrix ).y ), su1 = 0.45 + 0.55 * ust;
        diffuseColor.rgb *= 1.0 - ${malzeme.userData.boyali ? '0.10' : '0.36'} * su1; roughnessFactor = mix( roughnessFactor, min( roughnessFactor, 0.17 ), 0.78 * su1 ); }
      #include <emissivemap_fragment>`);
    else if (cevre.islak) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'diffuseColor.rgb *= 0.66;\n#include <emissivemap_fragment>');      // ot ve saz: yalnız koyulaşır
    // gece: lambaların ışığı bütün hazır malzemelere, son renge eklenir (dünya yeri, pusun taşıdığı bakış yönünden bulunur)
    if (gece.acik) {
      Object.assign(shader.uniforms, gece.u);
      shader.fragmentShader = shader.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + LAMBA_GLSL)
        .replace('#include <opaque_fragment>', 'outgoingLight += lambaIsigi( cameraPosition + vSisYon, inverseTransformDirection( normal, viewMatrix ), 0.05 ) * diffuseColor.rgb;\n#include <opaque_fragment>');
    }
  };
  return malzeme;
}

// --- gökyüzü ---

// Onay bekleyen gerçek gökyüzü gelene kadar kullanılan yer tutucu: kodla boyanmış akşam göğü.
function yerTutucuGok() {
  const W = 1024, H = 512, v = new Float32Array(W * H * 4);
  const gunAz = -2.2, gunYuk = 6 * Math.PI / 180;
  const gx = Math.cos(gunAz) * Math.cos(gunYuk), gy = Math.sin(gunYuk), gz = Math.sin(gunAz) * Math.cos(gunYuk);
  for (let j = 0; j < H; j++) {
    const lat = (0.5 - (j + 0.5) / H) * Math.PI, cl = Math.cos(lat), sl = Math.sin(lat);
    for (let i = 0; i < W; i++) {
      const phi = ((i + 0.5) / W - 0.5) * 2 * Math.PI;
      const x = Math.cos(phi) * cl, y = sl, z = Math.sin(phi) * cl;
      const c = Math.max(0, x * gx + y * gy + z * gz);
      const yy = Math.max(0, y), u = Math.pow(1 - yy, 5);
      let r = 0.10 + 0.50 * u, g = 0.22 + 0.42 * u, b = 0.52 + 0.20 * u;
      const isik = Math.pow(c, 6), hale = Math.pow(c, 60);
      r += isik * 1.5 * u + hale * 5; g += isik * 0.8 * u + hale * 3.2; b += isik * 0.25 * u + hale * 1.6;
      if (c > 0.99996) { r += 3000; g += 2100; b += 1100; }
      if (y < 0) { r *= 0.35; g *= 0.4; b *= 0.5; }
      const k = (j * W + i) * 4;
      v[k] = r; v[k + 1] = g; v[k + 2] = b; v[k + 3] = 1;
    }
  }
  const doku = new THREE.DataTexture(v, W, H, THREE.RGBAFormat, THREE.FloatType);
  // HDRLoader ile aynı düzen: satır 0 görüntünün tepesi, flipY = true
  doku.flipY = true;
  doku.colorSpace = THREE.LinearSRGBColorSpace;
  doku.minFilter = doku.magFilter = THREE.LinearFilter;
  doku.needsUpdate = true;
  return doku;
}

// M: kod/manzara.js (göğün rengi, gece, pus); renderer yalnız gece göğünü ölçmek için
export async function gokYukle(url, M = {}, renderer = null) {
  let doku = null, gercek = false;
  if (url) {
    try {
      doku = await new HDRLoader().loadAsync(url);
      gercek = true;
    } catch (e) {
      console.info('Gökyüzü dosyası bulunamadı, yer tutucu gök kullanılıyor.');
    }
  }
  if (!doku) doku = yerTutucuGok();
  doku.mapping = THREE.EquirectangularReflectionMapping;
  if (M.pus) ortak.sisAyar.value.set(M.pus.yogun, M.pus.sonme, 0, 0);
  if (M.gece || M.boya) return yenidenBoya(doku, M, renderer);
  const olcu = gokCozumle(doku.image);
  olcu.gercek = gercek;
  ortak.sisUfuk.value = olcu.ufukDoku;
  const ortam = ortamDokusu(doku.image, olcu.tipikUfuk * 8);
  if (M.renk) { olcuyuRenkle(olcu, M.renk); dokuyuRenkle(ortam.image.data, M.renk); }
  if (M.gunesRenk) olcu.gunesRenk.setRGB(...M.gunesRenk);
  // Kapalı ya da sisli gökte güneş ölçülmez (gunesVar 0'a yakın); ışık, göğün aydınlık yanından, verilen yükseklikten ve verilen güçte yumuşak gelir
  olcu.olculenVarlik = olcu.gunesVar;
  if (M.kapali) { const y = M.gunesYuk * Math.PI / 180; olcu.gunesVar = 1; olcu.gunesYuk = y; olcu.gunesYon.set(Math.sin(olcu.gunesAz) * Math.cos(y), Math.sin(y), -Math.cos(olcu.gunesAz) * Math.cos(y)); }
  return { doku, ortam, olcu };
}

// Kodla boyanan gökler: gece (ay, fotoğraftaki güneşin yerine geçer), öğle, kapalı. Işığın yönü ve rengi ölçülmez, verilir;
// gerisi (ufuk rengi, ortam ışığı, göğün ortalaması) boyanan gökten, gündüz fotoğrafındakiyle aynı yoldan ölçülür.
function yenidenBoya(doku, M, renderer) {
  const gunduz = gokCozumle(doku.image);
  // göl, gündüzkiyle aynı bulutların altında kalsın: ayın dünya yönü, göl çerçevesindeki yerinden bulunur
  const az = gunduz.gunesAz + ((M.isikAcisi ?? KOL) - KOL), yuk = M.gece ? M.ayYuk : M.gunesYuk * Math.PI / 180, yon = new THREE.Vector3(Math.sin(az) * Math.cos(yuk), Math.sin(yuk), -Math.cos(az) * Math.cos(yuk));
  const G = M.gece ? geceGokKur({ foto: doku, ayYon: yon, kapali: M.ayKapali || 0, renderer }) : gunduzGokKur({ foto: doku, isikYon: yon, B: M.boya, glsl: GUNDUZ_GLSL, islev: GUNDUZ_ISLEV, renderer }), olcu = gokCozumle(G.image);
  Object.assign(olcu, { gunesYon: yon, gunesAz: az, gunesYuk: yuk, gunesRenk: new THREE.Color(...(M.gece ? M.ayRenk : M.boya.gunes)), gunesVar: 1, gercek: false });
  if (M.gece) olcu.gece = G; else olcu.boya = G;
  ortak.sisUfuk.value = olcu.ufukDoku;
  return { doku, ortam: ortamDokusu(G.image, olcu.tipikUfuk * 8), olcu };
}
const KOL = -110 * Math.PI / 180;      // arazi.js → KOL_ACISI (oradan alınmaz: arazi.js bu dosyayı içe aktarır)

const _renkle = (m, r, g, b) => [m[0] * r + m[1] * g + m[2] * b, m[3] * r + m[4] * g + m[5] * b, m[6] * r + m[7] * g + m[8] * b].map((v) => Math.max(0, v));
function dokuyuRenkle(v, m) { for (let i = 0; i < v.length; i += 4) [v[i], v[i + 1], v[i + 2]] = _renkle(m, v[i], v[i + 1], v[i + 2]); }
function olcuyuRenkle(o, m) {
  for (const ad of ['gunesRenk', 'gokOrt', 'tepe', 'ufukOrt']) o[ad].setRGB(..._renkle(m, o[ad].r, o[ad].g, o[ad].b));
  const en = Math.max(o.gunesRenk.r, o.gunesRenk.g, o.gunesRenk.b) || 1; o.gunesRenk.multiplyScalar(1 / en);
  dokuyuRenkle(o.ufukDoku.image.data, m); o.ufukDoku.needsUpdate = true;
}

// Ortam ışığı için küçültülmüş ve güneşi kırpılmış kopya: gök her yönden aydınlatır,
// güneşin kendisi ise ayrı bir ışık olarak (gölgesiyle birlikte) eklenir; ikisi üst üste sayılmasın.
function ortamDokusu(image, tavan) {
  const { data, width: W, height: H } = image;
  const yari = data instanceof Uint16Array;
  const oku = yari ? (i) => THREE.DataUtils.fromHalfFloat(data[i]) : (i) => data[i];
  const w = Math.min(512, W), h = w / 2, kx = W / w, ky = H / h, n = Math.min(3, Math.max(1, Math.floor(kx))), ara = kx / n;
  const v = new Float32Array(w * h * 4);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let r = 0, g = 0, b = 0, s = 0;
    for (let dj = 0; dj < n; dj++) for (let di = 0; di < n; di++) {
      const k = ((Math.min(H - 1, Math.floor(j * ky + dj * ara))) * W + Math.min(W - 1, Math.floor(i * kx + di * ara))) * 4;
      let pr = oku(k), pg = oku(k + 1), pb = oku(k + 2);
      const l = 0.2126 * pr + 0.7152 * pg + 0.0722 * pb;
      if (l > tavan) { const q = tavan / l; pr *= q; pg *= q; pb *= q; }
      r += pr; g += pg; b += pb; s++;
    }
    const k = (j * w + i) * 4;
    v[k] = r / s; v[k + 1] = g / s; v[k + 2] = b / s; v[k + 3] = 1;
  }
  const doku = new THREE.DataTexture(v, w, h, THREE.RGBAFormat, THREE.FloatType);
  doku.flipY = true;
  doku.colorSpace = THREE.LinearSRGBColorSpace;
  doku.minFilter = doku.magFilter = THREE.LinearFilter;
  doku.mapping = THREE.EquirectangularReflectionMapping;
  doku.needsUpdate = true;
  return doku;
}

// Fotoğrafı okuyup güneşin yönünü, rengini, ufuk rengini ve ortam ışığını çıkarır.
// Eşleme three.js'in equirectUv işleviyle aynı: u = atan(z, x) / 2π + 0.5, v = asin(y) / π + 0.5; satır 0 tepe.
function gokCozumle(image) {
  const { data, width: W, height: H } = image;
  const yari = data instanceof Uint16Array;
  const oku = yari ? (i) => THREE.DataUtils.fromHalfFloat(data[i]) : (i) => data[i];
  const adim = Math.max(1, Math.round(W / 1024));
  const isik = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

  // 1) en parlak nokta
  let enP = -1, ei = 0, ej = 0;
  for (let j = 0; j < H * 0.56; j += adim) for (let i = 0; i < W; i += adim) {
    const k = (j * W + i) * 4, l = isik(oku(k), oku(k + 1), oku(k + 2));
    if (l > enP) { enP = l; ei = i; ej = j; }
  }
  // 2) çevresinde ağırlıklı merkez
  const pencere = Math.round(W * 5 / 360);
  let sx = 0, sy = 0, sz = 0, sr = 0, sg = 0, sb = 0, sw = 0;
  for (let dj = -pencere; dj <= pencere; dj++) for (let di = -pencere; di <= pencere; di++) {
    const j = ej + dj; if (j < 0 || j >= H) continue;
    const i = ((ei + di) % W + W) % W, k = (j * W + i) * 4;
    const r = oku(k), g = oku(k + 1), b = oku(k + 2), l = isik(r, g, b);
    const w = Math.max(0, l - enP * 0.25); if (w <= 0) continue;
    const phi = ((i + 0.5) / W - 0.5) * 2 * Math.PI, lat = (0.5 - (j + 0.5) / H) * Math.PI;
    sx += Math.cos(phi) * Math.cos(lat) * w; sy += Math.sin(lat) * w; sz += Math.sin(phi) * Math.cos(lat) * w;
    sr += r * w; sg += g * w; sb += b * w; sw += w;
  }
  const gunesYon = new THREE.Vector3(sx, sy, sz).normalize();
  const enb = Math.max(sr, sg, sb) || 1;
  const gunesRenk = new THREE.Color(sr / enb, sg / enb, sb / enb);

  // 3) ufuk şeridi: 0,5°–6° arası ortalama, güneşin patlaması kırpılarak
  const ufuk = new Float32Array(UFUK_N * 4), say = new Float32Array(UFUK_N);
  const j0 = Math.floor(H * (0.5 - 6 / 180)), j1 = Math.floor(H * (0.5 - 0.5 / 180));
  // önce tipik parlaklık
  let top = 0, n = 0;
  for (let j = j0; j <= j1; j += adim) for (let i = 0; i < W; i += adim * 4) { const k = (j * W + i) * 4; top += Math.min(50, isik(oku(k), oku(k + 1), oku(k + 2))); n++; }
  const tipik = top / n, tavan = tipik * 5;
  for (let j = j0; j <= j1; j += adim) for (let i = 0; i < W; i += adim) {
    const k = (j * W + i) * 4;
    let r = oku(k), g = oku(k + 1), b = oku(k + 2);
    const l = isik(r, g, b);
    if (l > tavan) { const s = tavan / l; r *= s; g *= s; b *= s; }
    const q = Math.min(UFUK_N - 1, Math.floor(i / W * UFUK_N));
    ufuk[q * 4] += r; ufuk[q * 4 + 1] += g; ufuk[q * 4 + 2] += b; say[q]++;
  }
  for (let q = 0; q < UFUK_N; q++) { const s = say[q] || 1; ufuk[q * 4] /= s; ufuk[q * 4 + 1] /= s; ufuk[q * 4 + 2] /= s; }
  // dairesel yumuşatma
  const yum = new Float32Array(UFUK_N * 4), R = 4;
  for (let q = 0; q < UFUK_N; q++) {
    let r = 0, g = 0, b = 0, w = 0;
    for (let d = -R; d <= R; d++) { const p = ((q + d) % UFUK_N + UFUK_N) % UFUK_N, a = R + 1 - Math.abs(d); r += ufuk[p * 4] * a; g += ufuk[p * 4 + 1] * a; b += ufuk[p * 4 + 2] * a; w += a; }
    yum[q * 4] = r / w; yum[q * 4 + 1] = g / w; yum[q * 4 + 2] = b / w; yum[q * 4 + 3] = 1;
  }
  const ufukDoku = new THREE.DataTexture(yum, UFUK_N, 1, THREE.RGBAFormat, THREE.FloatType);
  ufukDoku.wrapS = THREE.RepeatWrapping; ufukDoku.wrapT = THREE.ClampToEdgeWrapping;
  ufukDoku.minFilter = ufukDoku.magFilter = THREE.LinearFilter;
  ufukDoku.colorSpace = THREE.LinearSRGBColorSpace;
  ufukDoku.needsUpdate = true;

  // 4) ortam ışığı: üst yarımkürenin ortalaması (güneş kırpılarak) ve tepe rengi
  let ar = 0, ag = 0, ab = 0, aw = 0, zr = 0, zg = 0, zb = 0, zw = 0;
  for (let j = 0; j < H / 2; j += adim * 2) {
    const lat = (0.5 - (j + 0.5) / H) * Math.PI, cl = Math.cos(lat);
    for (let i = 0; i < W; i += adim * 2) {
      const k = (j * W + i) * 4;
      let r = oku(k), g = oku(k + 1), b = oku(k + 2);
      const l = isik(r, g, b);
      if (l > tavan * 2) { const s = tavan * 2 / l; r *= s; g *= s; b *= s; }
      ar += r * cl; ag += g * cl; ab += b * cl; aw += cl;
      if (lat > 1.0) { zr += r; zg += g; zb += b; zw++; }
    }
  }
  const gokOrt = new THREE.Color(ar / aw, ag / aw, ab / aw);
  const tepe = new THREE.Color(zr / zw, zg / zw, zb / zw);
  const ufukOrt = new THREE.Color(0, 0, 0);
  for (let q = 0; q < UFUK_N; q++) { ufukOrt.r += yum[q * 4] / UFUK_N; ufukOrt.g += yum[q * 4 + 1] / UFUK_N; ufukOrt.b += yum[q * 4 + 2] / UFUK_N; }

  // 5) gökte güneş var mı
  // Kapalı gökte en parlak piksel bir bulutun kenarıdır: yönü anlamsız, sert gölgesi yanlış olur. O zaman ışık geniş
  // parlaklığın geldiği yandan ve yukarıdan sayılır; gücü de 'gunesVar' kadar kısılır (ana.js).
  // Ölçü: en parlak noktanın ufka oranı (eldeki iki akşam göğünde 41 ve 16; kapalı gökte 5'in altı).
  const gv = Math.max(0, Math.min(1, (enP / Math.max(tipik, 1e-6) - 5) / 9)), gunesVar = gv * gv * (3 - 2 * gv);
  if (gunesVar < 0.2) {
    let x = 0, z = 0;
    for (let j = 0; j < H / 2; j += adim * 4) { const cl = Math.cos((0.5 - (j + 0.5) / H) * Math.PI); for (let i = 0; i < W; i += adim * 4) { const k = (j * W + i) * 4, l = Math.min(tavan, isik(oku(k), oku(k + 1), oku(k + 2))) * cl * cl, phi = ((i + 0.5) / W - 0.5) * 2 * Math.PI; x += Math.cos(phi) * l; z += Math.sin(phi) * l; } }
    const l = Math.hypot(x, z), a = l > 1e-9 ? Math.atan2(z, x) : 0, yuk = 50 * Math.PI / 180;
    gunesYon.set(Math.cos(a) * Math.cos(yuk), Math.sin(yuk), Math.sin(a) * Math.cos(yuk));
    const e = Math.max(gokOrt.r, gokOrt.g, gokOrt.b) || 1; gunesRenk.setRGB(gokOrt.r / e, gokOrt.g / e, gokOrt.b / e);
  }
  const gunesYuk = Math.asin(gunesYon.y);
  // yön açısı: -Z'den +X'e doğru ölçülür (pusula gibi); yön = (sin az, ·, -cos az)
  const gunesAz = Math.atan2(gunesYon.x, -gunesYon.z);
  return { gunesVar, gunesYon, gunesRenk, gunesAz, gunesYuk, enParlak: enP, tipikUfuk: tipik, gokOrt, tepe, ufukOrt, ufukDoku };
}

// Gök kubbesi: fotoğraf doğrudan, her kameranın çevresine çizilir (ayna kamerası dahil).
// three.js'in hazır arka planı aynı fotoğrafı altı yüzlü küpe çevirip belleği dört katına çıkarıyordu.
// M.renk: göğün renk dönüşümü; gece: gecegok.js'in kurduğu gece göğü (olcu.gece)
export function gokKubbesi(doku, M = {}, gece = null, boya = null) {
  doku.wrapS = THREE.RepeatWrapping;
  const renk = !gece && !boya && M.renk ? `mat3( ${[0, 3, 6, 1, 4, 7, 2, 5, 8].map((i) => M.renk[i].toFixed(5)).join(', ')} ) * ` : '';
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({
    // saydamlar sırasına alınır (sudan sonra çizilsin diye); kendisi saydam değildir
    name: 'Gok', side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, transparent: true, blending: THREE.NoBlending,
    uniforms: gece || boya ? (gece || boya).uniforms : { gok: { value: doku }, ...(M.bulan ? { sisUfuk: ortak.sisUfuk } : {}) },
    vertexShader: /* glsl */`
      varying vec3 vYon;
      void main() {
        vYon = position;
        gl_Position = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 );
        gl_Position.z = gl_Position.w;
      }`,
    fragmentShader: gece ? GECE_KUBBE : boya ? GUNDUZ_KUBBE(ARAC_GLSL) : /* glsl */`
      uniform sampler2D gok;${M.bulan ? ' uniform sampler2D sisUfuk;' : ''}
      varying vec3 vYon;
      void main() {
        vec3 d = normalize( vYon );
        vec2 uv = vec2( atan( d.z, d.x ) * 0.15915494309 + 0.5, asin( clamp( d.y, - 1.0, 1.0 ) ) * 0.31830988618 + 0.5 );
        gl_FragColor = vec4( ${renk}textureLod( gok, uv, 0.0 ).rgb, 1.0 );${M.bulan ? `\n        gl_FragColor.rgb = mix( texture2D( sisUfuk, vec2( uv.x, 0.5 ) ).rgb, gl_FragColor.rgb, smoothstep( ${(M.bulan * 0.25).toFixed(3)}, ${(M.bulan * 1.6).toFixed(3)}, d.y ) );` : ''}${renk ? '\n        gl_FragColor.rgb *= mix( 1.0, 0.13, smoothstep( 0.0, - 0.012, d.y ) );      // ufkun altı: dalga kenarları suda parlak nokta gibi yansımasın' : ''}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  // en son çizilir ve yalnız boş kalan piksellere (en uzak derinlik) düşer: dağın, suyun, sandalın arkasında boşuna boyanmaz
  m.frustumCulled = false; m.renderOrder = 10;
  return m;
}

export { yildizlar };
