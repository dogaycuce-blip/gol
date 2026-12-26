// Kıyı şeridi: sandalın yaklaşabildiği kıyı boyunca sık örülmüş arazi. Uzak dağları ören kutupsal ağ (arazi.js)
// kıyıda kabadır; burada kıyı çizgisi izlenir ve arazi ona göre örülür. Rıhtım, iskele, evler ve ağaçlar
// yerlerini aynı kıyı koordinatından alır:
//   s: kıyı boyunca metre (0 köyün ortası; karaya bakınca + sağa, yani doğuya; - sola, kuzeye),
//   d: kıyı çizgisinden içeri metre (karada artı, suda eksi).
import * as THREE from 'three';
import { yumusak, karis, kis } from './gurultu.js';
import { KOY_GOL } from './arazi.js';
import { kar } from './kar.js';

export const S_UC = 640;                 // şerit kıyı boyunca -S_UC … +S_UC arasında örülür
export const D_IC = 226;                 // ve içeri doğru bu kadar
// Rıhtımlar: s aralığı, duvarın yüzü (d), arka kenarı (d), üst yüzünün yüksekliği, önündeki suyun derinliği
export const RIHTIM = [
  { ad: 'koy', s0: -141, s1: 141, yuz: -0.6, arka: 7.4, ust: 1.9, derin: 1.7 },
  { ad: 'mezra', s0: -410, s1: -372, yuz: -0.4, arka: 4.6, ust: 1.35, derin: 1.2 },
];
export const SATIR = [-16, -10.5, -7, -4.6, -3, -1.9, -1.1, -0.5, 0, 0.4, 0.9, 1.5, 2.2, 3.1, 4.2, 5.6, 7.5, 10, 13.5, 18, 24, 32, 43, 57, 75, 97, 124, 156, 190, D_IC];

export const ETEK = 2.5;                   // şeridin kenar satırı bu kadar aşağı iner (altındaki kaba arazinin içine)

export function kiyiKur(gol) {
  const d = gol.kiyiDunya;
  // birim yön ve eğimin büyüklüğü (kiyi() tam uzaklık değildir; eğimi 0,85–1,07 arasında oynar)
  const egim = (x, z) => { const e = 1.5, gx = d(x + e, z) - d(x - e, z), gz = d(x, z + e) - d(x, z - e), l = Math.hypot(gx, gz) || 1; return [gx / l, gz / l, l / (2 * e)]; };
  const oturt = (x, z, d0, n = 6) => { for (let k = 0; k < n; k++) { const u = d(x, z) - d0; if (Math.abs(u) < 0.004) break; const g = egim(x, z); x -= g[0] * u / g[2]; z -= g[1] * u / g[2]; } return [x, z]; };

  // kıyı çizgisi: her metrede bir nokta
  const YARI = S_UC + 60, bx = new Float64Array(2 * YARI + 1), bz = new Float64Array(2 * YARI + 1);
  {
    const uc = gol.dunyaya(KOY_GOL.x, KOY_GOL.z);
    const bas = oturt(uc.x, uc.z, 0, 12);
    for (const yon of [1, -1]) {
      let [x, z] = bas;
      for (let s = 0; s <= YARI; s++) {
        bx[YARI + yon * s] = x; bz[YARI + yon * s] = z;
        const g = egim(x, z);
        [x, z] = oturt(x - g[1] * yon, z + g[0] * yon, 0, 3);
      }
    }
  }
  const cizgi = (s) => { const f = kis(s + YARI, 0, 2 * YARI - 0.001), i = Math.floor(f), t = f - i; return [bx[i] + (bx[i + 1] - bx[i]) * t, bz[i] + (bz[i + 1] - bz[i]) * t]; };

  // (s, d) → dünya noktası ve içeri bakan birim yön. Kıyıdan içeri, eğim çizgisi boyunca yürünerek bulunur (çizgiler kesişmez).
  function nokta(s, d0) {
    let [x, z] = cizgi(s), k = 0;
    const adim = d0 < 0 ? -6 : 10;
    while (Math.abs(d0 - k) > Math.abs(adim)) { const g = egim(x, z); x += g[0] * adim / g[2]; z += g[1] * adim / g[2]; k += adim; }
    { const g = egim(x, z); x += g[0] * (d0 - k) / g[2]; z += g[1] * (d0 - k) / g[2]; }
    [x, z] = oturt(x, z, d0, 3);
    const g = egim(x, z);
    return { x, z, nx: g[0], nz: g[1] };
  }

  // dünya noktası → (s, d); s, en yakın kıyı noktasından. Kıyı şeridinden çok uzaksa null.
  let kx0 = 1e9, kx1 = -1e9, kz0 = 1e9, kz1 = -1e9;
  for (let i = 0; i < bx.length; i++) { kx0 = Math.min(kx0, bx[i]); kx1 = Math.max(kx1, bx[i]); kz0 = Math.min(kz0, bz[i]); kz1 = Math.max(kz1, bz[i]); }
  function sBul(x, z) {
    if (x < kx0 - 300 || x > kx1 + 300 || z < kz0 - 300 || z > kz1 + 300) return null;
    let en = 1e18, ei = 0;
    for (let i = 0; i < bx.length; i += 20) { const q = (bx[i] - x) ** 2 + (bz[i] - z) ** 2; if (q < en) { en = q; ei = i; } }
    for (let i = Math.max(0, ei - 20); i <= Math.min(bx.length - 1, ei + 20); i++) { const q = (bx[i] - x) ** 2 + (bz[i] - z) ** 2; if (q < en) { en = q; ei = i; } }
    return { s: ei - YARI, uz: Math.sqrt(en) };
  }

  // Rıhtımın altındaki ve önündeki zemin: duvarın önünde su derin, rıhtım döşemesinin altında arazi alçalır.
  function rihtimZemini(h, s, dd) {
    for (const R of RIHTIM) {
      if (s < R.s0 - 1 || s > R.s1 + 1) continue;
      const q = yumusak(R.s0 + 0.4, R.s0 + 5, s) * yumusak(R.s1 - 0.4, R.s1 - 5, s) * yumusak(R.arka - 0.4, R.arka - 1.8, dd);
      if (q > 0) h = karis(h, Math.min(h, -R.derin - 0.30 * Math.max(0, R.yuz - dd)), q);
    }
    return h;
  }
  const zeminSd = (x, z, s, dd) => rihtimZemini(gol.yukseklik(x, z, 0), s, dd);
  // Ekranda çizilen yer yüzeyi (kıyı şeridinin içinde doğru değer)
  function zemin(x, z) { const dd = d(x, z), y = dd < 9 ? sBul(x, z) : null; return y ? zeminSd(x, z, y.s, dd) : gol.yukseklik(x, z, 0); }

  // Kutupsal ağın kıyı şeridinin altında kalan yerleri bastırılır (0: olduğu gibi, 1: tam bastır)
  function ortuk(x, z) {
    const dd = d(x, z);
    if (dd < -16 || dd > D_IC) return 0;
    const y = sBul(x, z); if (!y || Math.abs(y.s) >= S_UC) return 0;
    return yumusak(D_IC, D_IC - 34, dd) * Math.max(0.4 / 7, yumusak(S_UC - 20, S_UC - 54, Math.abs(y.s))) * yumusak(-16, -9, dd);   // uçlarda bir ağ gözü önce söner: kıyı çizgisi basamak yapmaz
  }

  // Örgü: kıyı boyunca parçalara bölünür; görünmeyen parça hiç çizilmez.
  function orgu({ adimS = 2.5, parca = 128, golgeAcik }) {
    const NS = Math.round(2 * S_UC / adimS), NR = SATIR.length, N = (NS + 1) * NR;
    const p = new Float32Array(N * 3), gl = new Float32Array(N), ac = new Float32Array(N), ky = new Float32Array(N * 4);
    for (let i = 0; i <= NS; i++) {
      const s = -S_UC + i * adimS;
      // kıyı çizgisinden önce içeri, sonra suya doğru yürünür
      const bas = SATIR.indexOf(0);
      for (const yon of [1, -1]) {
        let [x, z] = cizgi(s), k = 0, yay = 0, oy = 0, od = 0;
        for (let r = yon > 0 ? bas : bas - 1; r >= 0 && r < NR; r += yon) {
          const hedef = SATIR[r];
          while (Math.abs(hedef - k) > 1e-6) { const a = kis(hedef - k, -10, 10), g = egim(x, z); x += g[0] * a / g[2]; z += g[1] * a / g[2]; k += a; }
          [x, z] = oturt(x, z, hedef, 2);
          const o = i * NR + r;
          let y = zeminSd(x, z, s, hedef);
          const kenar = r === NR - 1 || r === 0 || i === 0 || i === NS;
          const [g0, a0] = golgeAcik(x, Math.max(0, y), z);
          yay += Math.hypot(hedef - od, y - oy) * yon; od = hedef; oy = y;   // kesit boyunca gerçek uzunluk: çakıl dik yüzde uzamasın
          if (kenar) y -= ETEK;                         // etek: kenar, altındaki kaba arazinin içine iner
          p[o * 3] = x; p[o * 3 + 1] = y; p[o * 3 + 2] = z; gl[o] = g0; ac[o] = a0;
          ky[o * 4] = hedef; ky[o * 4 + 2] = s; ky[o * 4 + 3] = yay; ky[o * 4 + 1] = yumusak(D_IC - 4, D_IC - 50, hedef) * yumusak(S_UC - 4, S_UC - 50, Math.abs(s));
        }
      }
    }
    // kış: beyaz zeminde, köşeden köşeye sıçrayan dağ gölgesi ve açıklık üçgenler hâlinde okunur; ikisi de komşularıyla yumuşatılır
    if (kar.acik) for (const v of [gl, ac]) for (let tur = 0; tur < 5; tur++) {
      const e = v.slice();
      for (let i = 0; i <= NS; i++) for (let r = 0; r < NR; r++) { let t = 0, w = 0; for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) { const j = i + a, q = r + b; if (j < 0 || j > NS || q < 0 || q >= NR) continue; const k = (3 - Math.abs(a)) * (2 - Math.abs(b)); t += e[j * NR + q] * k; w += k; } v[i * NR + r] = t / w; }
    }
    const dizin = [];
    for (let i = 0; i < NS; i++) for (let r = 0; r < NR - 1; r++) { const a = i * NR + r, b = a + 1, c = a + NR, e = c + 1; dizin.push(a, b, c, b, e, c); }
    const ortakGeo = new THREE.BufferGeometry();
    ortakGeo.setAttribute('position', new THREE.BufferAttribute(p, 3)); ortakGeo.setIndex(dizin); ortakGeo.computeVertexNormals();
    // sarım: yüzler yukarı baksın
    const nrm = ortakGeo.attributes.normal;
    const ters = nrm.getY(Math.floor(NS / 2) * NR + NR - 6) < 0;
    if (ters) { for (let k = 0; k < dizin.length; k += 3) { const t = dizin[k + 1]; dizin[k + 1] = dizin[k + 2]; dizin[k + 2] = t; } ortakGeo.setIndex(dizin); ortakGeo.computeVertexNormals(); }
    if (kar.acik) {      // kar, zeminin ince kırışığını örter: normaller de yumuşar
      const n = ortakGeo.attributes.normal.array;
      for (let tur = 0; tur < 4; tur++) { const e = n.slice(); for (let i = 0; i <= NS; i++) for (let r = 0; r < NR; r++) { let x = 0, y = 0, z = 0; for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) { const j = i + a, q = r + b; if (j < 0 || j > NS || q < 0 || q >= NR) continue; const k = (3 - Math.abs(a)) * (2 - Math.abs(b)), o = (j * NR + q) * 3; x += e[o] * k; y += e[o + 1] * k; z += e[o + 2] * k; } const l = Math.hypot(x, y, z) || 1, o = (i * NR + r) * 3; n[o] = x / l; n[o + 1] = y / l; n[o + 2] = z / l; } }
    }
    const oz = { position: ortakGeo.attributes.position, normal: ortakGeo.attributes.normal, golge: new THREE.BufferAttribute(gl, 1), acik: new THREE.BufferAttribute(ac, 1), kiyiYer: new THREE.BufferAttribute(ky, 4) };
    // yansıma için seyrek dizin: sütunların ve satırların yarısı, su altı hiç yok
    const su0 = SATIR.indexOf(-0.5), seyrekD = (i, son) => {
      const dz = [], rs = []; for (let r = su0; r < NR - 1; r += 2) rs.push(r); rs.push(NR - 1);
      for (let a = i; a < son; a += 2) { const b = Math.min(NS, a + 2); for (let q = 0; q < rs.length - 1; q++) { const k0 = a * NR + rs[q], k1 = a * NR + rs[q + 1], k2 = b * NR + rs[q], k3 = b * NR + rs[q + 1]; if (ters) dz.push(k0, k2, k1, k1, k2, k3); else dz.push(k0, k1, k2, k1, k3, k2); } }
      return dz;
    };
    const parcalar = [], sutun = Math.round(parca / adimS), yuzS = (NR - 1) * 6;
    for (let i = 0; i < NS; i += sutun) {
      const g = new THREE.BufferGeometry(), son = Math.min(NS, i + sutun);
      for (const ad in oz) g.setAttribute(ad, oz[ad]);
      g.setIndex(dizin.slice(i * yuzS, son * yuzS));
      const kutu = new THREE.Box3(), v = new THREE.Vector3();
      for (let j = i; j <= son; j++) for (let r = 0; r < NR; r++) kutu.expandByPoint(v.fromArray(p, (j * NR + r) * 3));
      g.boundingBox = kutu; g.boundingSphere = kutu.getBoundingSphere(new THREE.Sphere());
      const y = new THREE.BufferGeometry(); for (const ad in oz) y.setAttribute(ad, oz[ad]);
      y.setIndex(seyrekD(i, son)); y.boundingBox = kutu; y.boundingSphere = g.boundingSphere;
      parcalar.push({ geo: g, yansima: y, s0: -S_UC + i * adimS, s1: -S_UC + son * adimS });
    }
    return { parcalar, ucgen: dizin.length / 3 };
  }

  // Suyun okuduğu dip haritası: kare bir bölgede zemin yüksekliği (metre). Su bununla sığlığı ve kıyı çizgisini bilir.
  function dipDokusu(boyut = 256) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 60; i < bx.length - 60; i++) { x0 = Math.min(x0, bx[i]); x1 = Math.max(x1, bx[i]); z0 = Math.min(z0, bz[i]); z1 = Math.max(z1, bz[i]); }
    const boy = Math.max(x1 - x0, z1 - z0) + 60, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const v = new Uint16Array(boyut * boyut), yarim = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < boyut; j++) for (let i = 0; i < boyut; i++) {
      const x = mx + ((i + 0.5) / boyut - 0.5) * boy, z = mz + ((j + 0.5) / boyut - 0.5) * boy, dd = d(x, z);
      let h = -20;
      if (dd > -45) {
        if (dd > 14) h = 6;
        else {
          const y = sBul(x, z); h = y ? dipSd(x, z, y.s, dd) : gol.yukseklik(x, z, 0);
          h = Math.min(6, h);
        }
        if (y0Kenar(i, j, boyut)) h = -20;
      }
      v[j * boyut + i] = yarim(h);
    }
    const doku = new THREE.DataTexture(v, boyut, boyut, THREE.RedFormat, THREE.HalfFloatType);
    doku.minFilter = doku.magFilter = THREE.LinearFilter; doku.generateMipmaps = false; doku.needsUpdate = true;
    return { doku, yer: new THREE.Vector3(mx, mz, boy) };
  }
  const y0Kenar = (i, j, n) => i < 1 || j < 1 || i > n - 2 || j > n - 2;
  // Dip haritası seyrek (≈4–5 m) örneklenir: rıhtım duvarının arkasında yükselen döşeme altı, duvarın önündeki
  // suya sızmasın diye rıhtım boyunca derinlik duvarın arkasında da sürdürülür.
  function dipSd(x, z, s, dd) {
    const h = gol.yukseklik(x, z, 0);
    let y = h;
    for (const R of RIHTIM) {
      const q = yumusak(R.s0 - 0.5, R.s0 + 5, s) * yumusak(R.s1 + 0.5, R.s1 - 5, s);
      if (q > 0) y = karis(y, -R.derin - 0.30 * Math.max(0, R.yuz - dd), q);
    }
    return y;
  }

  // --- engeller: sandalın içinden geçemeyeceği yapılar (iskele, bağlı tekneler). Her biri yuvarlak uçlu bir çubuktur. ---
  const engeller = [];
  const engelEkle = (x0, z0, x1, z1, yari) => engeller.push({ x0, z0, ex: x1 - x0, ez: z1 - z0, k: 1 / Math.max(1e-6, (x1 - x0) ** 2 + (z1 - z0) ** 2), r: yari });
  // Hareketin baktığı uzaklık: kıyı, rıhtım duvarı ve engellerden en yakını (içeride artı, açıkta eksi)
  function dayanma(x, z) {
    let u = d(x, z);
    if (u > -60 && u < 20) {
      const y = sBul(x, z);
      {
        let pay = 0.35;                                    // doğal kıyıda dip, çizgiden biraz önce karaya oturtur
        if (y) for (const R of RIHTIM) { const q = yumusak(R.s0 - 1.5, R.s0 + 0.5, y.s) * yumusak(R.s1 + 1.5, R.s1 - 0.5, y.s); pay = karis(pay, -R.yuz, q); }
        u += pay;
      }
    }
    for (const E of engeller) {
      const ax = x - E.x0, az = z - E.z0, t = kis((ax * E.ex + az * E.ez) * E.k, 0, 1), q = E.r - Math.hypot(ax - E.ex * t, az - E.ez * t);
      if (q > u) u = q;
    }
    return u;
  }
  // nokta kıyı şeridinin ördüğü bölgede mi (orada kutupsal ağın kaba yüzeyine bakılmaz)
  function seritte(x, z) { const dd = d(x, z); if (dd < -16 || dd > D_IC - 40) return false; const y = sBul(x, z); return !!y && Math.abs(y.s) < S_UC - 56; }

  // gölün üstündeki bir noktanın doğal kıyı çizgisine uzaklığı (metre; açıkta artı)
  const kiyiUzakligi = (x, z) => -d(x, z);
  return { nokta, sBul, zemin, ortuk, orgu, dipDokusu, engelEkle, engeller, dayanma, seritte, cizgi, kiyiUzakligi };
}
