// Hayalî gölün biçimi ve çevresindeki dağlar. Göl, üç kolu bir havzada buluşan dar bir vadi gölüdür;
// kıyıdan ormanlı yamaçlar yükselir. Her şey kodla üretilir: gerçek bir harita ya da yer kullanılmaz.
import * as THREE from 'three';
import { fbm, sirtli, yumusak, karis, rastgele } from './gurultu.js';
import { ortak, alcakU } from './hava.js';
import { gece, LAMBA_GLSL } from './isiklar.js';
import { kar, KAR_GLSL } from './kar.js';
import { cevre } from './cevre.js';
import { bulutU, bulutGlsl } from './bulut.js';
import { suIsigiU, suIsigiGlsl } from './suisigi.js';

// Mevsimin arazi renkleri (yaz: bugünkü metin, ek yok). ormanR: boyanmış orman, cayirR: çayır; altR: gerçek ağaçların altı
const MEVSIM_ARAZI = {
  ilkbahar: /* glsl */`
        { ormanR = mix( vec3( 0.030, 0.050, 0.016 ), vec3( 0.064, 0.086, 0.027 ), g2.g ); ormanR = mix( ormanR, vec3( 0.014, 0.027, 0.015 ), smoothstep( 0.55, 0.75, g2.a ) * 0.60 );
          ormanR *= 0.62 + 0.76 * ton; ormanR = mix( ormanR, vec3( 0.36, 0.31, 0.30 ), smoothstep( 0.80, 0.94, ton ) * smoothstep( 0.52, 0.70, g4.b ) * 0.55 * yakin );      // çiçeğe durmuş tek tük ağaç
          cayirR = mix( vec3( 0.055, 0.090, 0.026 ), vec3( 0.098, 0.128, 0.040 ), g2.b ) * ( 0.78 + 0.44 * g4.g ); }`,
  sonbahar: /* glsl */`
        { float km = g2.r + ( g4.g - 0.5 ) * 0.6;
          ormanR = mix( vec3( 0.118, 0.066, 0.030 ), vec3( 0.300, 0.172, 0.036 ), smoothstep( 0.22, 0.60, ton ) );
          ormanR = mix( ormanR, vec3( 0.265, 0.100, 0.026 ), smoothstep( 0.48, 0.72, km ) * 0.80 ); ormanR = mix( ormanR, vec3( 0.165, 0.042, 0.020 ), smoothstep( 0.66, 0.90, ton + ( g4.b - 0.5 ) * 0.7 ) * 0.70 );
          ormanR = mix( ormanR, vec3( 0.050, 0.062, 0.022 ), smoothstep( 0.48, 0.70, g2.a ) * 0.80 ); ormanR *= 0.60 + 0.55 * ton;
          cayirR = mix( vec3( 0.112, 0.098, 0.036 ), vec3( 0.152, 0.122, 0.052 ), g2.b ) * ( 0.75 + 0.5 * g4.g ); }`,
};
const ALT_RENK = { ilkbahar: 'vec3( 0.056, 0.068, 0.026 )' };
// sonbahar: ağaç altındaki yaprak örtüsü; yakından tek tek yapraklar seçilir, uzakta ortalama rengine döner
const YAPRAK_ORTUSU = /* glsl */`
vec3 dokulmusYaprak( vec2 p, float uz, vec4 g ) {
  vec3 ort = mix( vec3( 0.135, 0.078, 0.032 ), vec3( 0.205, 0.118, 0.036 ), g.b ); float yk = 1.0 - smoothstep( 14.0, 48.0, uz ); if ( yk <= 0.0 ) return ort;
  vec3 r = vec3( 0.058, 0.040, 0.024 );
  for ( int i = 0; i < 3; i ++ ) {
    float fi = float( i ); vec2 q = p * ( 8.5 + fi * 1.7 ) * mat2( 0.8 - 0.3 * fi, 0.6, - 0.6, 0.8 - 0.3 * fi ) + fi * 17.3, c = floor( q ), f = fract( q ) - 0.5;
    float h = fract( sin( dot( c, vec2( 127.1, 311.7 ) ) + fi * 7.0 ) * 43758.5453 ), a = h * 6.283; f += ( vec2( fract( h * 53.0 ), fract( h * 17.0 ) ) - 0.5 ) * 0.62; f = mat2( cos( a ), - sin( a ), sin( a ), cos( a ) ) * f;
    float y = smoothstep( 0.44, 0.34, length( vec2( f.x * 1.75, f.y ) ) * ( 1.05 + 0.5 * fract( h * 71.0 ) ) ), k = fract( h * 31.0 );
    vec3 renk = k < 0.36 ? vec3( 0.40, 0.225, 0.045 ) : k < 0.62 ? vec3( 0.300, 0.110, 0.026 ) : k < 0.76 ? vec3( 0.170, 0.040, 0.020 ) : vec3( 0.130, 0.076, 0.036 );
    r = mix( r, renk * ( 0.75 + 0.5 * fract( h * 91.0 ) ), y * 0.92 );
  }
  return mix( ort, r, yk );
}
`;
// ilkbahar: çayırda, yakından seçilen küçük çiçekler
const KIR_CICEGI = /* glsl */`
        if ( uz < 70.0 && serit > 0.0 ) { vec2 fp = p / 0.19, fi = floor( fp ), ff = fract( fp ) - 0.5; float fh = fract( sin( dot( fi, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
          float cic = step( 0.93 - 0.16 * smoothstep( 0.48, 0.66, g4.a ), fh ) * smoothstep( 0.34, 0.20, length( ff ) ) * cayir * serit * ( 1.0 - kiyi ) * ( 1.0 - smoothstep( 22.0, 70.0, uz ) );
          float fr = fract( fh * 37.0 ); renk = mix( renk, fr < 0.5 ? vec3( 0.62, 0.60, 0.54 ) : fr < 0.8 ? vec3( 0.58, 0.44, 0.05 ) : vec3( 0.26, 0.15, 0.40 ), cic * 0.85 ); }`;

// Göl çerçevesi: x doğu, z güney (yani -z kuzey). Sandal (0, 0) noktasında.
// Batı-güneybatı kolu güneşe doğru uzanır; köy, kuzey kolunun ağzındaki burundadır.
export const KOL_ACISI = -110 * Math.PI / 180;  // güneşin (ve batı kolunun) göl çerçevesindeki yön açısı
export const PRUVA_ACISI = 10 * Math.PI / 180;  // sandalın burnunun göl çerçevesindeki yön açısı
export const KOY_GOL = { x: 150, z: -290 };     // köyün kıyıdaki orta noktası (yaklaşık; kıyıya oturtulur)
export const MEZRA_GOL = { x: 34, z: -668 };    // kuzeydeki küçük mezranın orta noktası (kıyıdan içeride)

// Kolların orta çizgileri ve yarı genişlikleri (metre)
const ANA = [
  [-20500, 11500, 1400], [-16000, 5800, 1500], [-9400, 3820, 1300], [-4700, 2110, 1050], [-1500, 950, 860],
  [0, 450, 700], [1300, 600, 700], [2500, 100, 680], [3600, -1500, 680], [4700, -4400, 800], [5200, -9100, 900],
];
const KUZEY = [
  [-360, 100, 620], [-995, -1360, 640], [-2050, -3625, 820], [-3745, -7250, 1000], [-5420, -12000, 1100], [-5100, -19000, 1000],
];

function cizgiyeUzaklik(E, x, z) {
  let en = 1e9;
  for (let i = 0; i < E.length - 1; i++) {
    const a = E[i], b = E[i + 1], ex = b[0] - a[0], ez = b[1] - a[1];
    let t = ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = x - (a[0] + ex * t), dz = z - (a[1] + ez * t);
    const d = Math.sqrt(dx * dx + dz * dz) - (a[2] + (b[2] - a[2]) * t);
    if (d < en) en = d;
  }
  return en;
}

// isikAcisi: ışığın (güneş, ay) göl çerçevesinde geleceği yön; göl gökyüzüne göre döndürülür
export function goluKur(gunesAz, isikAcisi = KOL_ACISI) {
  // dünya yön açısı = göl yön açısı + fi
  const fi = gunesAz - isikAcisi, cf = Math.cos(fi), sf = Math.sin(fi);
  const goleX = (x, z) => x * cf + z * sf, goleZ = (x, z) => -x * sf + z * cf;
  const dunyaya = (xl, zl) => ({ x: xl * cf - zl * sf, z: xl * sf + zl * cf });

  // Kıyıya işaretli uzaklık (göl çerçevesinde): karada artı, suda eksi.
  function kiyi(xl, zl) {
    const a = cizgiyeUzaklik(ANA, xl, zl), b = cizgiyeUzaklik(KUZEY, xl, zl);
    // iki kolun arasındaki burnun ucu yuvarlansın
    const k = 150, hh = Math.max(k - Math.abs(a - b), 0) / k;
    let en = Math.min(a, b) - hh * hh * k * 0.25;
    // kıyı çizgisine koylar ve burunlar (köyün yakınında sakin)
    const kx = xl - KOY_GOL.x, kz = zl - KOY_GOL.z, yakin = yumusak(250, 900, Math.sqrt(kx * kx + kz * kz));
    en += (70 * fbm(xl + 300, zl - 800, 2, 900) + 22 * fbm(xl, zl, 2, 260)) * (0.25 + 0.75 * yakin);
    return en;
  }

  // Yükseklik (metre; göl yüzeyi 0). `coz`: o noktadaki ağ aralığı; ondan ince ayrıntı üretilmez.
  function yukseklikGol(xl, zl, coz = 0) {
    const d = kiyi(xl, zl);
    // su altı: kıyıda sığ bir set, beş metre sonra dikleşen dip
    if (d <= 0) return Math.max(d * 0.20 + Math.min(0, d + 5) * 0.35, -60);
    // kütle: kimi yamaç yüksek, kimi alçak
    let M = 0.82 + 0.6 * fbm(xl + 5000, zl - 3000, 3, 9000);
    if (M < 0.42) M = 0.42;
    // güneşin battığı yönde (batı-güneybatı) dağlar alçalır, ufuk açılır
    const gunesYonu = yumusak(8000, 15000, -xl) * yumusak(-3000, 3000, zl);
    M *= karis(1, 0.42, gunesYonu);
    const taban = 1150 * M * (1 - Math.exp(-Math.pow(d / 2400, 1.35)));
    // sırtlar ve dereler: içeri girdikçe büyür
    const A = Math.min(d, 2200) * 0.25 * (0.5 + 0.5 * M) * yumusak(0, 600, d);
    const r = sirtli(xl + 900, zl - 400, 6, 2300, coz * 2.5);
    let h = taban + A * (r - 0.36);
    h += (sirtli(xl - 300, zl + 1200, 4, 760, coz * 2.5) - 0.4) * Math.min(d * 0.16, 95) * yumusak(60, 700, d);
    // dere yatakları: yamaçları yaran keskin çizgiler
    h -= sirtli(xl * 0.9 + 4100, zl * 1.1 - 2500, 4, 640, coz * 2.5) * Math.min(d * 0.15, 85) * yumusak(90, 650, d);
    h += fbm(xl - 70, zl + 40, 4, 310, coz * 2.5) * Math.min(d * 0.10, 26);
    // gölden uzakta yüksek dağlar (karlı dorukları kolların ucunda, pusun içinde görünür)
    h += 1500 * yumusak(3800, 9500, d) * (0.55 + 0.8 * fbm(xl - 2000, zl + 7000, 3, 7000, coz * 2.5)) * karis(1, 0.2, gunesYonu);
    if (h < d * 0.05) h = d * 0.05;
    // doğal kıyı: dar bir çakıllık, arkasında suyun oyduğu alçak bir set; yer yer kumsal, yer yer kayalık
    if (d < 40) {
      const kb = fbm(xl * 1.3 - 900, zl * 1.3 + 400, 2, 95), dk = d + 1.2 * fbm(xl, zl + 60, 2, 11);
      h += Math.min(d * 0.10, 0.25) + (0.95 + 1.5 * Math.max(-0.45, kb)) * yumusak(1.2, 5.2 - 2.0 * Math.max(0, kb), dk);
    } else h += 0.25 + 0.95 + 1.5 * Math.max(-0.45, fbm(xl * 1.3 - 900, zl * 1.3 + 400, 2, 95));
    // köy düzlüğü: kıyıdan yumuşak yükselen bir yelpaze
    const kx = xl - (KOY_GOL.x + 50), kz = zl - (KOY_GOL.z - 100);
    const m = yumusak(420, 190, Math.sqrt(kx * kx + kz * kz));
    if (m > 0) {
      const e = Math.max(0, d - 6);
      const yelpaze = Math.min(1.5, 0.2 + d * 0.6) + e * 0.09 + e * e * 0.00055;
      h = karis(h, Math.min(yelpaze, h + 40), m);
    }
    // mezranın küçük düzlüğü
    const mx = xl - MEZRA_GOL.x, mz = zl - MEZRA_GOL.z, mm = yumusak(125, 62, Math.sqrt(mx * mx + mz * mz));
    if (mm > 0) { const e = Math.max(0, d - 5); h = karis(h, Math.min(1.1, 0.15 + d * 0.5) + e * 0.13 + e * e * 0.0009, mm); }
    return h;
  }

  const yukseklik = (x, z, coz = 0) => yukseklikGol(goleX(x, z), goleZ(x, z), coz);
  const kiyiDunya = (x, z) => kiyi(goleX(x, z), goleZ(x, z));

  return { fi, goleX, goleZ, dunyaya, kiyi, kiyiDunya, yukseklik, yukseklikGol };
}

// Kutupsal ağ: sandalın çevresinde halkalar; uzaklaştıkça seyrelir, böylece yakın kıyı ince, uzak dağ kaba örülür.
// `ortuk(x, z)`: kıyı şeridinin ayrıca ördüğü yerlerde 1; orada bu ağ aşağı bastırılır ki şeridin üstüne çıkmasın.
export function araziOr(gol, { NA = 720, NR = 260, r0 = 45, rSon = 32000, gunesYon, gunesTan, ortuk = null, dilim = 20 }) {
  const g = Math.pow(rSon / r0, 1 / (NR - 1)), lng = Math.log(g);
  const N = NA * NR;
  const konum = new Float32Array(N * 3), yuk = new Float32Array(N), ort = new Uint8Array(N);
  const cs = new Float32Array(NA), sn = new Float32Array(NA);
  for (let j = 0; j < NA; j++) { const a = j / NA * Math.PI * 2; cs[j] = Math.cos(a); sn[j] = Math.sin(a); }
  for (let i = 0; i < NR; i++) {
    const r = r0 * Math.pow(g, i), coz = Math.max(r * (g - 1), r * 2 * Math.PI / NA);
    for (let j = 0; j < NA; j++) {
      const x = r * cs[j], z = r * sn[j], k = i * NA + j;
      let h = gol.yukseklik(x, z, coz);
      if (ortuk && r > 200 && r < 1100 && h > -14) { const o = ortuk(x, z); h -= 7 * o; if (o > 0.999) ort[k] = 1; }
      yuk[k] = h;
      konum[k * 3] = x; konum[k * 3 + 1] = h; konum[k * 3 + 2] = z;
    }
  }
  // su altında kalan üçgenleri atla
  // ve ağı yön dilimlerine ayır: kameranın görmediği dilim hiç çizilmez
  const dizin = [], dilimler = Array.from({ length: dilim }, () => []), seyrek = Array.from({ length: dilim }, () => []);
  const ALT = -6;
  for (let i = 0; i < NR - 1; i++) for (let j = 0; j < NA; j++) {
    const j2 = (j + 1) % NA, a = i * NA + j, b = i * NA + j2, c = (i + 1) * NA + j, d = (i + 1) * NA + j2;
    if (yuk[a] < ALT && yuk[b] < ALT && yuk[c] < ALT && yuk[d] < ALT) continue;
    if (ort[a] && ort[b] && ort[c] && ort[d]) continue;   // kıyı şeridi zaten örtüyor
    dizin.push(a, b, c, b, d, c);
    dilimler[Math.floor(j / NA * dilim)].push(a, b, c, b, d, c);
  }

  // sudaki yansıma için dörtte bir sıklıkta ikinci bir dizin: dalgacıkların altında fark edilmez, üçgeni dörtte bire iner
  for (let i = 0; i < NR - 2; i += 2) for (let j = 0; j < NA; j += 2) {
    const j2 = (j + 2) % NA, a = i * NA + j, b = i * NA + j2, i2 = Math.min(NR - 1, i + 2), c = i2 * NA + j, d = i2 * NA + j2;
    if (yuk[a] < 0 && yuk[b] < 0 && yuk[c] < 0 && yuk[d] < 0) continue;
    if (ort[a] && ort[b] && ort[c] && ort[d]) continue;
    seyrek[Math.floor(j / NA * dilim)].push(a, b, c, b, d, c);
  }

  // ağdan hızlı yükseklik okuma (gölge hesabı için)
  function agdan(x, z) {
    const r = Math.sqrt(x * x + z * z);
    if (r <= r0) return 0;
    let fi = Math.log(r / r0) / lng; if (fi > NR - 1.001) fi = NR - 1.001;
    let a = Math.atan2(z, x); if (a < 0) a += Math.PI * 2;
    const fj = a / (Math.PI * 2) * NA;
    const i = Math.floor(fi), j = Math.floor(fj) % NA, j2 = (j + 1) % NA, ti = fi - i, tj = fj - Math.floor(fj);
    const h00 = yuk[i * NA + j], h01 = yuk[i * NA + j2], h10 = yuk[(i + 1) * NA + j], h11 = yuk[(i + 1) * NA + j2];
    return (h00 + (h01 - h00) * tj) * (1 - ti) + (h10 + (h11 - h10) * tj) * ti;
  }

  // Güneşe doğru ufuk taraması: önündeki dağ güneşi kesiyorsa nokta gölgededir.
  const golge = new Float32Array(N);
  const yat = Math.hypot(gunesYon.x, gunesYon.z), sx = gunesYon.x / yat, sz = gunesYon.z / yat;
  function golgeOku(x, y, z, adim0) {
    let enTan = -1, t = adim0;
    for (let s = 0; s < 30 && t < 16000; s++) {
      const h = agdan(x + sx * t, z + sz * t);
      const tn = (h - y) / t; if (tn > enTan) enTan = tn;
      t *= 1.26;
    }
    return 1 - yumusak(gunesTan - 0.03, gunesTan + 0.035, enTan);
  }
  for (let i = 0; i < NR; i++) {
    const r = r0 * Math.pow(g, i), adim0 = Math.max(12, r * (g - 1) * 1.2);
    for (let j = 0; j < NA; j++) { const k = i * NA + j; golge[k] = golgeOku(konum[k * 3], Math.max(0, konum[k * 3 + 1]), konum[k * 3 + 2], adim0); }
  }

  // Açıklık: nokta çevresinden alçaksa (vadi, dere içi) göğü daha az görür, koyulaşır; sırtlar aydınlık kalır.
  const acik = new Float32Array(N);
  const YON6 = Array.from({ length: 6 }, (_, a) => [Math.cos(a * 1.0472 + 0.3), Math.sin(a * 1.0472 + 0.3)]);
  function acikOku(x, y, z, R1) {
    const R2 = R1 * 3.5;
    let t1 = 0, t2 = 0;
    for (const [c, s] of YON6) { t1 += Math.max(0, agdan(x + c * R1, z + s * R1)); t2 += Math.max(0, agdan(x - s * R2, z + c * R2)); }
    const cukur = ((t1 / 6 - y) / R1) * 0.9 + ((t2 / 6 - y) / R2) * 1.3;
    return Math.max(0, Math.min(1, 0.5 - cukur * 1.25));
  }
  for (let i = 0; i < NR; i++) {
    const r = r0 * Math.pow(g, i), R1 = Math.max(45, r * (g - 1) * 2.5);
    for (let j = 0; j < NA; j++) { const k = i * NA + j; acik[k] = acikOku(konum[k * 3], konum[k * 3 + 1], konum[k * 3 + 2], R1); }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(konum, 3));
  geo.setAttribute('golge', new THREE.BufferAttribute(golge, 1));
  geo.setAttribute('acik', new THREE.BufferAttribute(acik, 1));
  geo.setIndex(dizin);
  geo.computeVertexNormals();
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), rSon * 1.05);
  // yön dilimleri: köşeleri ortak, dizinleri ayrı geometriler
  const parcalar = [], yansimaIcin = [];
  for (const [dz, liste] of [...dilimler.map((q) => [q, parcalar]), ...seyrek.map((q) => [q, yansimaIcin])]) {
    if (!dz.length) continue;
    const p = new THREE.BufferGeometry();
    for (const ad of ['position', 'normal', 'golge', 'acik']) p.setAttribute(ad, geo.attributes[ad]);
    p.setIndex(dz);
    const kutu = new THREE.Box3(), v = new THREE.Vector3();
    for (let q = 0; q < dz.length; q++) kutu.expandByPoint(v.fromArray(konum, dz[q] * 3));
    p.boundingBox = kutu; p.boundingSphere = kutu.getBoundingSphere(new THREE.Sphere());
    liste.push(p);
  }
  // kıyı şeridi aynı gölge ve açıklık hesabını kullanır
  const golgeAcik = (x, y, z) => [golgeOku(x, y, z, 14), acikOku(x, y, z, 45)];
  return { geo, parcalar, yansimaIcin, agdan, golgeAcik, ucgen: dizin.length / 3 };
}

// Döşenebilir eğim gürültüsü dokusu: dört kanal, dört ayrı desen (arazi rengi ve rüzgâr yamaları için)
export function gurultuDokusu(boyut = 256) {
  const v = new Uint8Array(boyut * boyut * 4);
  for (let kanal = 0; kanal < 4; kanal++) {
    const alan = new Float32Array(boyut * boyut);
    let gen = 1, norm = 0;
    for (const L of [4, 8, 16, 32, 64]) {
      const r = rastgele(977 + kanal * 131 + L), gx = new Float32Array(L * L), gy = new Float32Array(L * L);
      for (let i = 0; i < L * L; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
      for (let y = 0; y < boyut; y++) for (let x = 0; x < boyut; x++) {
        const fx = x / boyut * L, fy = y / boyut * L, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
        const x1 = (x0 + 1) % L, y1 = (y0 + 1) % L;
        const u = tx * tx * tx * (tx * (tx * 6 - 15) + 10), w = ty * ty * ty * (ty * (ty * 6 - 15) + 10);
        const n00 = gx[y0 * L + x0] * tx + gy[y0 * L + x0] * ty, n10 = gx[y0 * L + x1] * (tx - 1) + gy[y0 * L + x1] * ty;
        const n01 = gx[y1 * L + x0] * tx + gy[y1 * L + x0] * (ty - 1), n11 = gx[y1 * L + x1] * (tx - 1) + gy[y1 * L + x1] * (ty - 1);
        alan[y * boyut + x] += ((n00 + (n10 - n00) * u) * (1 - w) + (n01 + (n11 - n01) * u) * w) * gen;
      }
      norm += gen; gen *= 0.55;
    }
    for (let i = 0; i < alan.length; i++) v[i * 4 + kanal] = Math.max(0, Math.min(255, Math.round((0.5 + alan[i] / norm * 1.25) * 255)));
  }
  const doku = new THREE.DataTexture(v, boyut, boyut, THREE.RGBAFormat, THREE.UnsignedByteType);
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.minFilter = THREE.LinearMipmapLinearFilter; doku.magFilter = THREE.LinearFilter;
  doku.generateMipmaps = true; doku.anisotropy = 4;
  doku.needsUpdate = true;
  return doku;
}

// Orman örtüsü dokusu: yukarıdan bakılan ağaç tepeleri. R,G = tepe eğimi, B = yükseklik, A = ağaçtan ağaca ton farkı.
export function ormanDokusu(boyut = 512, metre = 64, agac = 190) {
  const r = rastgele(31337), yuk = new Float32Array(boyut * boyut), ton = new Float32Array(boyut * boyut).fill(0.5);
  const pm = boyut / metre;
  for (let k = 0; k < agac; k++) {
    const cx = r() * boyut, cy = r() * boyut, yr = (1.9 + r() * 2.9) * pm, boy = 0.55 + 0.45 * r(), t = r();
    const R = Math.ceil(yr);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const q = (dx * dx + dy * dy) / (yr * yr); if (q >= 1) continue;
      const hh = Math.sqrt(1 - q) * boy * (0.9 + 0.1 * Math.sin(dx * 1.7 + k) * Math.sin(dy * 1.3 + k * 2));
      const x = ((Math.round(cx) + dx) % boyut + boyut) % boyut, y = ((Math.round(cy) + dy) % boyut + boyut) % boyut, i = y * boyut + x;
      if (hh > yuk[i]) { yuk[i] = hh; ton[i] = t; }
    }
  }
  const v = new Uint8Array(boyut * boyut * 4);
  for (let y = 0; y < boyut; y++) for (let x = 0; x < boyut; x++) {
    const i = y * boyut + x, xl = y * boyut + (x + boyut - 1) % boyut, xr = y * boyut + (x + 1) % boyut, yu = ((y + boyut - 1) % boyut) * boyut + x, yd = ((y + 1) % boyut) * boyut + x;
    const ex = (yuk[xr] - yuk[xl]) * 2.2, ey = (yuk[yd] - yuk[yu]) * 2.2;
    v[i * 4] = Math.max(0, Math.min(255, Math.round((0.5 - ex * 0.5) * 255)));
    v[i * 4 + 1] = Math.max(0, Math.min(255, Math.round((0.5 - ey * 0.5) * 255)));
    v[i * 4 + 2] = Math.round(yuk[i] * 255);
    v[i * 4 + 3] = Math.round(ton[i] * 255);
  }
  const doku = new THREE.DataTexture(v, boyut, boyut, THREE.RGBAFormat, THREE.UnsignedByteType);
  doku.wrapS = doku.wrapT = THREE.RepeatWrapping;
  doku.minFilter = THREE.LinearMipmapLinearFilter; doku.magFilter = THREE.LinearFilter;
  doku.generateMipmaps = true; doku.anisotropy = 8;
  doku.needsUpdate = true;
  return doku;
}

// Köyün gölge haritasını okuyan parça (köy malzemeleri ve arazi ortak kullanır)
export const KOY_GOLGE_GLSL = /* glsl */`
uniform sampler2D koyGolge; uniform vec2 koyGolgeAyar;
float koyGolgeOku( vec3 k, float ndl ) {
  if ( koyGolgeAyar.x < 0.5 || k.x < 0.0 || k.x > 1.0 || k.y < 0.0 || k.y > 1.0 || k.z > 1.0 ) return 1.0;
  float c = clamp( ndl, 0.06, 1.0 );
  float pay = clamp( 0.45 * sqrt( 1.0 - c * c ) / c, 0.25, 3.5 );   // metre: ışık yüzeyi sıyırdıkça büyür
  float isik = 0.0, z = k.z - pay * koyGolgeAyar.y;
  // üç kareye üç kare, ağırlıklar noktanın kare içindeki yerine göre: gölge kenarı basamak basamak görünmez
  ivec2 n = textureSize( koyGolge, 0 ); vec2 p = k.xy * vec2( n ), f = fract( p ); ivec2 i = ivec2( floor( p ) );
  vec3 wx = vec3( 1.0 - f.x, 1.0, f.x ), wy = vec3( 1.0 - f.y, 1.0, f.y );
  for ( int b = 0; b < 3; b ++ ) for ( int a = 0; a < 3; a ++ )
    isik += wx[ a ] * wy[ b ] * step( z, texelFetch( koyGolge, clamp( i + ivec2( a - 1, b - 1 ), ivec2( 0 ), n - 1 ), 0 ).r );
  return isik * 0.25;
}
`;

// Kış: yer karla örtülür, uzaktan bakınca dağ beyaz okunur. Orman yapraksızdır: dallar kar tutmuş, aralarından yerdeki kar görünür;
// dere içleri ve koyu iğne yapraklı öbekler biraz koyu kalır ki yamacın biçimi seçilsin. Dik kaya çıplak kalır. Kıyı çakılını dalga açık tutar.
const KAR_ARAZI = /* glsl */`
        {
          float egN = egim + ( g4.r - 0.5 ) * 0.20 + ( g2.r - 0.5 ) * 0.12;
          float tut = smoothstep( 0.46, 0.27, egN );                                       // karın tutunduğu eğim
          #ifdef YAKIN
          float ince = 0.5; if ( uz < 260.0 ) { vec4 gi = texture2D( gurultu, DON * p / 17.0 + 0.41 ); ince = mix( gi.r * 0.6 + gi.b * 0.4, 0.5, smoothstep( 50.0, 260.0, uz ) ); }
          #else
          float ince = 0.5;
          #endif      // uzakta kum gibi titremesin
          vec3 karR = KAR_R * ( 0.90 + 0.12 * g4.g + 0.06 * ince );
          vec3 acikR = mix( renk, karR, tut );                                              // çayır, kaya
          #ifdef YAKIN
          acikR = mix( acikR, mix( renk, vec3( 0.20, 0.16, 0.10 ), 0.5 ), 0.34 * smoothstep( 0.66, 0.90, ince + ( g4.b - 0.5 ) * 0.5 ) * ( 1.0 - kiyi ) );   // kardan çıkan kuru ot
          float ustu = smoothstep( 0.26, 0.58, h + ( g4.b - 0.5 ) * 0.34 + ( ince - 0.5 ) * 0.22 );   // dalganın yetiştiği çakıl açık ve ıslak
          renk = mix( renk, acikR, ustu ); cn *= 1.0 - 0.94 * ustu;                          // çakılın kabartması karın içinden geçmesin
          renk = mix( renk, vec3( 0.16, 0.13, 0.10 ), altta * 0.20 * smoothstep( 0.45, 0.75, ince ) );   // ağaçların altında dökülmüş dal, yaprak
          #else
          renk = mix( renk, acikR, smoothstep( 0.2, 1.0, h ) );
          #endif
          vec3 dalR = mix( vec3( 0.125, 0.102, 0.080 ), vec3( 0.225, 0.190, 0.155 ), ton );
          dalR = mix( dalR, vec3( 0.030, 0.044, 0.032 ), smoothstep( 0.58, 0.75, g2.a ) * 0.70 );
          float ormKar = 0.60 + 0.22 * ( tepeHam - 0.5 ) * yakin + 0.72 * ( g4.g - 0.5 ) + 0.55 * ( g2.b - 0.5 ) + 0.40 * ( g5.b - 0.5 ) + 0.90 * ( vAcik - 0.5 ) + 0.22 * smoothstep( 250.0, 900.0, h + ( g3.g - 0.5 ) * 400.0 );
          renk = mix( renk, mix( dalR, karR, clamp( ormKar, 0.24, 0.94 ) ), orm );
          tepeE *= 0.45; tepeY = mix( tepeY, 0.80, 0.62 );                                  // yapraksız tepeler birbirini az gölgeler
        }
        `;

// `yakin` verilirse ({ cakil, cakilN, cimen } dokuları) kıyı şeridinin malzemesidir: çakıl, ıslak taş, çimen ayrıntısı.
// `yerGolge`: yerleşimin gölge haritası (golge.js); `koyYer`, `mezraYer`: (x, z, yarıçap), ormanın açıldığı yerler.
export function araziMalzemesi({ gurultu, orman, gunesYon, gunesIsik, gokRenk, yerRenk, koyGolge, koyYer, mezraYer, yakin = null }) {
  return new THREE.ShaderMaterial({
    name: yakin ? 'Kıyı' : 'Arazi',
    defines: { ...(yakin ? { YAKIN: 1 } : {}), ...(kar.acik ? { KAR: 1 } : {}) },
    fog: true,
    uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), {
      gurultu: { value: gurultu }, orman: { value: orman },
      gunesYon: { value: gunesYon }, gunesRenk: { value: gunesIsik },
      gokRenk: { value: gokRenk }, yerRenk: { value: yerRenk }, koyYer: { value: koyYer }, mezraYer: { value: mezraYer || new THREE.Vector3(0, 0, -1) },
      sisUfuk: ortak.sisUfuk, sisAyar: ortak.sisAyar, ...alcakU,
      koyGolge: koyGolge.koyGolge, koyGolgeMat: koyGolge.koyGolgeMat, koyGolgeAyar: koyGolge.koyGolgeAyar,
    }, yakin ? { cakil: { value: yakin.cakil }, cakilN: { value: yakin.cakilN }, cimen: { value: yakin.cimen } } : {}, yakin && gece.acik ? gece.u : {}, cevre.bulut ? bulutU : {}, yakin && cevre.suIsigi ? suIsigiU : {}),
    vertexShader: /* glsl */`
      attribute float golge; attribute float acik;
      uniform mat4 koyGolgeMat;
      #ifdef YAKIN
      attribute vec4 kiyiYer; varying vec4 vKiyi;   // d, şeridin içinde mi, s, kesit boyunca uzunluk
      #endif
      varying vec3 vDunya; varying vec3 vNormalD; varying float vGolge; varying vec3 vKoyGolge; varying float vAcik;
      #include <common>
      #include <fog_pars_vertex>
      #include <logdepthbuf_pars_vertex>
      void main() {
        vec4 d = modelMatrix * vec4( position, 1.0 );
        vDunya = d.xyz; vNormalD = normal; vGolge = golge; vAcik = acik;
        #ifdef YAKIN
        vKiyi = kiyiYer;
        #endif
        vKoyGolge = ( koyGolgeMat * d ).xyz;
        vec4 mvPosition = viewMatrix * d;
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D gurultu; uniform sampler2D orman;
      uniform vec3 gunesYon; uniform vec3 gunesRenk; uniform vec3 gokRenk; uniform vec3 yerRenk; uniform vec3 koyYer; uniform vec3 mezraYer;
      #ifdef YAKIN
      uniform sampler2D cakil; uniform sampler2D cakilN; uniform sampler2D cimen; varying vec4 vKiyi;
      #endif
      varying vec3 vDunya; varying vec3 vNormalD; varying float vGolge; varying vec3 vKoyGolge; varying float vAcik;
      #include <common>
      #include <fog_pars_fragment>
      #include <logdepthbuf_pars_fragment>
      ${KOY_GOLGE_GLSL}${bulutGlsl()}${yakin && cevre.suIsigi ? 'uniform float esintiSaat;' + suIsigiGlsl() : ''}${yakin && gece.acik ? LAMBA_GLSL : ''}${kar.acik ? KAR_GLSL : ''}${yakin && cevre.mevsim === 'sonbahar' ? YAPRAK_ORTUSU : ''}
      const mat2 DON = mat2( 0.8, 0.6, - 0.6, 0.8 );
      void main() {
        #include <logdepthbuf_fragment>
        vec3 Ng = normalize( vNormalD );
        float h = vDunya.y;
        float uz = length( vDunya - cameraPosition );
        #ifdef YAKIN
        // suyun altında, suyun soğurması ve yansıması yüzünden görünmeyecek dip: hesaplamadan geç (su.js ile aynı bağıntı)
        if ( h < - 0.4 ) {
          float vy = clamp( ( cameraPosition.y - h ) / uz, 0.0, 1.0 );
          float gorunen = exp( 0.62 * h * ( 1.0 + 1.0 / sqrt( 1.0 - ( 1.0 - vy * vy ) * 0.565 ) ) ) * ( 0.98 - 0.98 * pow( 1.0 - vy, 5.0 ) );
          if ( gorunen < 0.025 ) { gl_FragColor = vec4( 0.05, 0.09, 0.08, 1.0 ); return; }
        }
        #endif
        vec2 p = vDunya.xz;
        vec4 g2 = texture2D( gurultu, DON * p / 470.0 + 0.37 );
        vec4 g3 = texture2D( gurultu, p / 3300.0 + 0.71 );
        vec4 g4 = texture2D( gurultu, DON * p / 61.0 + 0.13 );
        float egim = 1.0 - Ng.y;
        float g5y = g2.g;

        // örtü: orman, çayır, kaya, kar, kıyı çakılı
        float orm = smoothstep( 0.285, 0.235, egim + ( g2.r - 0.5 ) * 0.16 + ( g4.r - 0.5 ) * 0.16 ) * smoothstep( 1650.0, 1250.0, h + ( g3.g - 0.5 ) * 600.0 );
        // yüksekteki yaylalar: ormanın içinde açıklıklar
        float yayla = smoothstep( 520.0, 900.0, h + ( g3.a - 0.5 ) * 500.0 ) * smoothstep( 0.54, 0.66, g2.a + ( g4.g - 0.5 ) * 0.35 + ( g5y - 0.5 ) * 0.3 ) * smoothstep( 0.22, 0.10, egim );
        orm *= 1.0 - yayla * 0.8;
        float cayir = ( 1.0 - orm ) * smoothstep( 0.34, 0.20, egim + ( g2.b - 0.5 ) * 0.2 );
        float kar = smoothstep( 1900.0, 2250.0, h + ( g3.b - 0.5 ) * 500.0 ) * smoothstep( 0.80, 0.50, egim );
        #ifdef YAKIN
        float kiyi = smoothstep( 1.05, 0.42, h + ( g4.a - 0.5 ) * 0.9 + ( g4.r - 0.5 ) * 0.5 );
        #else
        float kiyi = smoothstep( 1.4, 0.4, h + ( g4.a - 0.5 ) * 0.9 );
        #endif
        orm *= 1.0 - kiyi;
        // köyün çevresi: orman yerine bahçeler (teras duvarları gerçek ağdır: evler.js)
        float koyY = 1.0 - smoothstep( koyYer.z * 0.50, koyYer.z * 0.85, distance( p, koyYer.xy ) + ( g2.b - 0.5 ) * 70.0 );
        koyY = max( koyY, 1.0 - smoothstep( mezraYer.z * 0.55, mezraYer.z, distance( p, mezraYer.xy ) + ( g2.b - 0.5 ) * 40.0 ) );
        orm *= 1.0 - koyY * 0.92;
        cayir = max( cayir, koyY * ( 1.0 - kiyi ) );

        // ağaç tepeleri: yakında tek tek ağaçlar, uzakta ağaç öbekleri
        float yakin = 1.0 - smoothstep( 1200.0, 4500.0, uz );
        float orta = 1.0 - smoothstep( 4000.0, 12000.0, uz );
        #ifdef YAKIN
        vec4 t1 = vec4( 0.5 ), t2 = vec4( 0.5 );        // şeritte gerçek ağaçlar var; boyanmış tepeler yalnız kenarda
        if ( vKiyi.y < 0.99 && orm > 0.0 ) { t1 = textureLod( orman, p / 64.0, 1.5 ); t2 = textureLod( orman, DON * p / 97.0 + 0.5, 1.5 ); }
        #else
        vec4 t1 = texture2D( orman, p / 64.0 );
        vec4 t2 = texture2D( orman, DON * p / 97.0 + 0.5 );
        #endif
        vec4 g5 = texture2D( gurultu, p / 137.0 + 0.29 );
        // iki ayrı ölçek ve açı: döşeme tekrarı göze batmasın
        vec2 tepeE = ( ( t1.rg - 0.5 ) * 1.3 + ( t2.rg - 0.5 ) * 1.3 * mat2( 0.8, - 0.6, 0.6, 0.8 ) ) * ( 0.25 * orta + 0.75 * yakin );
        float tepeHam = max( t1.b, t2.b * 0.9 );
        float tepeY = mix( 0.55 + ( g5.r - 0.5 ) * 0.7, tepeHam, 0.35 * orta + 0.5 * yakin );
        float ton = mix( 0.5 + ( g5.g - 0.5 ) * 1.2, mix( t1.a, t2.a, step( t1.b, t2.b * 0.9 ) ), yakin * 0.7 );

        vec3 ormanR = mix( vec3( 0.020, 0.033, 0.014 ), vec3( 0.040, 0.056, 0.020 ), g2.g );
        ormanR = mix( ormanR, vec3( 0.062, 0.058, 0.022 ), smoothstep( 0.52, 0.80, g3.r ) * 0.5 );    // sararan yamaçlar
        ormanR = mix( ormanR, vec3( 0.012, 0.024, 0.014 ), smoothstep( 0.55, 0.75, g2.a ) * 0.65 );   // koyu iğne yapraklı öbekler
        ormanR *= 0.62 + 0.76 * ton;
        vec3 cayirR = mix( vec3( 0.060, 0.080, 0.026 ), vec3( 0.105, 0.105, 0.040 ), g2.b ) * ( 0.75 + 0.5 * g4.g );
        ${MEVSIM_ARAZI[cevre.mevsim] || ''}vec3 kayaR = mix( vec3( 0.085, 0.080, 0.074 ), vec3( 0.185, 0.170, 0.150 ), g4.g ) * ( 0.7 + 0.6 * g4.b ) * ( 0.75 + 0.5 * g5.b );
        vec3 renk = kayaR;
        renk = mix( renk, cayirR, cayir );
        renk = mix( renk, ormanR, orm );
        renk *= mix( 1.0, 0.72 + 0.5 * vAcik, 0.7 );   // dere içleri koyu, sırtlar açık
        renk = mix( renk, vec3( 0.80, 0.82, 0.86 ), kar );
        #ifdef YAKIN
        // yakından ayrıntı: dokular kendi ortalamalarına bölünür, böylece uzaktaki renk değişmez; uzakta hiç okunmaz
        float serit = vKiyi.y, yk = 1.0 - smoothstep( 110.0, 170.0, uz );
        vec3 cim = vec3( 1.0 ), ck = vec3( 0.205, 0.172, 0.138 );
        vec2 cn = vec2( 0.0 ), ckUv = vKiyi.zw / 2.16;
        vec4 dP = vec4( dFdx( p ), dFdy( p ) ), dC = vec4( dFdx( ckUv ), dFdy( ckUv ) );
        if ( yk > 0.0 ) {
          if ( kiyi < 1.0 ) {
            cim = textureGrad( cimen, p / 2.6, dP.xy / 2.6, dP.zw / 2.6 ).rgb;
            cim = mix( cim, textureGrad( cimen, DON * p / 13.0, DON * dP.xy / 13.0, DON * dP.zw / 13.0 ).rgb, 0.5 ) / vec3( 0.310, 0.226, 0.101 );
            cim = mix( vec3( 1.0 ), mix( vec3( dot( cim, vec3( 0.3, 0.6, 0.1 ) ) ), cim, 0.55 ), yk );
          }
          if ( kiyi > 0.0 ) {
            vec3 c = mix( textureGrad( cakil, ckUv, dC.xy, dC.zw ).rgb, textureGrad( cakil, DON * ckUv * 0.58 + 0.31, DON * dC.xy * 0.58, DON * dC.zw * 0.58 ).rgb, 0.35 );
            ck = mix( ck, c, yk );
            if ( uz < 90.0 ) cn = ( textureGrad( cakilN, ckUv, dC.xy, dC.zw ).rg * 2.0 - 1.0 ) * kiyi * 0.9 * ( 1.0 - smoothstep( 25.0, 90.0, uz ) );
          }
        }
        // biçilmemiş ot: öbek öbek kuru ve taze
        float ot = smoothstep( 0.40, 0.62, g4.g * 0.55 + g4.b * 0.45 );
        renk = mix( renk, cayirR * mix( vec3( 1.02, 0.86, 0.80 ), vec3( 0.74, 0.86, 0.74 ), ot ) * cim * ( 0.72 + 0.56 * g4.a ), cayir * serit );
        // gerçek ağaçların altı: yaprak ve gölge, boyanmış ağaç tepesi değil
        ${cevre.mevsim === 'ilkbahar' ? KIR_CICEGI : ''}renk = mix( renk, ${cevre.mevsim === 'sonbahar' ? 'dokulmusYaprak( p, uz, g4 )' : ALT_RENK[cevre.mevsim] || 'vec3( 0.050, 0.050, 0.024 )'} * cim * ( 0.7 + 0.6 * g4.g ), orm * serit );
        float altta = orm * serit;             // ormanın altı: güneşin çoğu taçlarda kalır
        orm *= 1.0 - serit;
        renk = mix( renk, ck * vec3( 0.72, 0.70, 0.66 ) * ( 0.70 + 0.55 * g4.g ), kiyi );
        float islak = kiyi * smoothstep( 0.24, 0.06, h + ( g4.b - 0.5 ) * 0.22 );
        renk *= 1.0 - 0.52 * islak;
        #else
        renk = mix( renk, vec3( 0.17, 0.155, 0.135 ) * ( 0.7 + 0.6 * g4.g ), kiyi * ( 1.0 - kar ) );
        #endif

        ${kar.acik ? KAR_ARAZI : ''}${cevre.islak ? 'renk *= 0.80;\n        ' : ''}vec3 N = normalize( Ng + vec3( tepeE.x, 0.0, tepeE.y ) * orm * 1.1 );
        #ifdef YAKIN
        N = normalize( N + vec3( cn.x, 0.0, - cn.y ) );
        #endif
        float nl = dot( N, gunesYon );
        float sarma = mix( max( nl, 0.0 ), clamp( ( nl + 0.30 ) / 1.30, 0.0, 1.0 ), orm * 0.6 );
        float kg = koyGolgeOku( vKoyGolge, max( dot( Ng, gunesYon ), 0.0 ) );
        float dogrudan = sarma * vGolge * kg${cevre.bulut ? ' * bulutIsik( p )' : ''};
        #ifdef YAKIN
        dogrudan *= 1.0 - 0.65 * altta;
        #endif
        dogrudan *= mix( 1.0, 0.22 + 0.78 * smoothstep( 0.08, 0.70, tepeY ), orm );   // tepelerin arasına güneş girmez
        vec3 ortam = mix( yerRenk, gokRenk, N.y * 0.5 + 0.5 ) * ( 0.42 + 0.95 * vAcik );
        ortam *= mix( 1.0, 0.30 + 0.70 * tepeY, orm );
        vec3 sonuc = renk * ( gunesRenk * dogrudan + ortam );
${yakin && cevre.suIsigi ? '        if ( h < 0.05 && suIsikGuc.y > 0.0 ) sonuc += renk * gunesRenk * dogrudan * suIsikGuc.y * ( 2.6 * suAgi( p * 2.2, esintiSaat ) - 0.30 ) * smoothstep( 0.05, - 0.25, h ) * exp( h * 0.45 );      // dipte gezen ışık ağı\n' : ''}        #ifdef YAKIN
        vec3 Bk = normalize( cameraPosition - vDunya );
        sonuc += gunesRenk * dogrudan * islak * 0.10 * pow( max( dot( N, normalize( Bk + gunesYon ) ), 0.0 ), 40.0 );
        #endif
${yakin && gece.acik ? '        sonuc += renk * lambaIsigi( vDunya, N, 0.0 );\n' : ''}        gl_FragColor = vec4( sonuc, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
