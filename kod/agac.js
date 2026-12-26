// Ağaçlar: kıyı ormanı, bahçe ağaçları, serviler ve kıyı çalıları. Kalıplar kodla büyütülür: gövde, ana dallar ve
// fotoğraftan kesilmiş yaprakların dizildiği demet kartları. Yakındaki ağaç gerçek örgüdür; uzaktaki, aynı kalıptan
// açılışta sekiz yönden çizilmiş iki üçgenlik karttır ve kalıbın kendi ışığını taşır. Sudaki yansımada hep kart vardır.
import * as THREE from 'three';
import { rastgele, fbm, yumusak, karis, kis } from './gurultu.js';
import { ortak, alcakU } from './hava.js';
import { gece, LAMBA_GLSL } from './isiklar.js';
import { kar, KAR_GLSL } from './kar.js';
import { bulutU, bulutGlsl } from './bulut.js';
import { esintiU, ESINTI_GLSL } from './esinti.js';
import { cevre } from './cevre.js';
import { RIHTIM, S_UC, D_IC, ETEK, SATIR as SERIT_SATIR } from './kiyi.js';

const T2 = Math.PI * 2;
const YAKIN = [35, 49];              // metre: gerçek örgüden karta geçiş aralığı (birbirinin içinde erirler)
const YON = 8, HUCRE_YAZ = 256;          // kart atlası: kalıp başına yön sayısı ve bir resmin boyu (piksel)
const DEMET = 512;                   // yaprak demeti atlasında bir hücre (piksel)
const S_ORMAN = 690, D_ORMAN = 330;   // orman bu sınırlara doğru seyrelerek biter; ötesi arazinin boyanmış ormanıdır
// Yazın dışında yaprak daha parlak olabilir (sonbahar sarısı, çiçek, kar): uzak kartın rengi daha geniş aralıkta saklanır
const genis = () => cevre.mevsim !== 'yaz';
// Mevsimin yaprak renkleri. Sonbaharda resim açık ve nötrdür, asıl renk ağaçtan ağaca değişir (agacTonu)
const YAPRAK_RENGI = {
  ilkbahar: { kestane: [77, 101, 44], cinar: [90, 107, 47], cinarY: [86, 104, 48], ihlamur: [76, 100, 49], sarkik: [101, 117, 53], cali: [68, 89, 42], cali2: [80, 95, 41] },
  sonbahar: { kestane: [178, 158, 122], cinar: [184, 164, 126], cinarY: [178, 160, 124], ihlamur: [180, 164, 126], sarkik: [176, 162, 120], cali: [168, 148, 116], cali2: [174, 150, 112] },
};
const yr = (ad, yaz) => YAPRAK_RENGI[cevre.mevsim]?.[ad] || yaz;
const hucre = () => (kar.acik ? 384 : HUCRE_YAZ);      // yapraksız dal incedir: kışın resim daha sık
// Demet atlasının hücreleri (4 × 2)
const H = { kestane: 0, cinar: 1, ihlamur: 2, sarkik: 3, zeytin: 4, servi: 5, cali: 6, kabuk: 7 };

// ---------------------------------------------------------------- yaprak demetleri ----

const resimYukle = (yol) => new Promise((coz) => {
  if (!yol) return coz(null);
  const i = new Image(); i.onload = () => coz(i); i.onerror = () => { console.warn('Yaprak resmi yüklenemedi:', yol); coz(null); }; i.src = yol;
});
const tuvalAc = (en, boy, okunur = true) => { const c = document.createElement('canvas'); c.width = en; c.height = boy; const x = c.getContext('2d', { willReadFrequently: okunur }); x.imageSmoothingQuality = 'high'; return [c, x]; };

// renk resmi ile ayrı saydamlık resmini tek tuvalde birleştirir
function birlestir(renk, saydam) {
  if (!renk || !saydam) return null;
  const w = renk.width, h = renk.height, [, a] = tuvalAc(w, h), [c, x] = tuvalAc(w, h);
  a.drawImage(saydam, 0, 0, w, h); x.drawImage(renk, 0, 0);
  const s = a.getImageData(0, 0, w, h).data, g = x.getImageData(0, 0, w, h), v = g.data;
  for (let i = 0; i < v.length; i += 4) v[i + 3] = 255 * yumusak(0.25, 0.85, s[i] / 255);
  x.putImageData(g, 0, 0);
  return c;
}

// yaprak[0]: her dikdörtgende sapı aşağıda, ucu yukarıda tek yaprak [x0, y0, x1, y1]
const TEK_YAPRAK = [[17, 21, 147, 408], [169, 21, 344, 400], [370, 32, 493, 369], [530, 51, 663, 370], [711, 21, 834, 422], [18, 645, 185, 1000], [222, 591, 362, 1010], [433, 618, 574, 1010]];
// yaprak[1]: resmin saydamlığında yaprak dışına taşan bulaşıklar var; yaprak, sapından ucuna mercek biçiminde kesilir [sap x, y, uç x, y, yarı en]
const YUVARLAK_YAPRAK = [[202, 342, 63, 392, 43], [408, 471, 250, 443, 42], [422, 584, 267, 604, 46], [712, 292, 838, 180, 44], [727, 425, 869, 374, 37], [734, 549, 851, 514, 35]];
// dal: iğne yapraklı dalcıklar, sapı aşağıda
const DALCIK = [[313, 409, 660, 794], [650, 463, 976, 850], [669, 53, 960, 378], [214, 48, 438, 318], [506, 266, 646, 409]];

function kesDikdortgen(kaynak, [x0, y0, x1, y1], boy) {
  const o = boy / (y1 - y0), [c, x] = tuvalAc(Math.max(2, Math.round((x1 - x0) * o)), Math.round(boy));
  x.drawImage(kaynak, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
  return c;
}
function kesMercek(kaynak, [sx, sy, ux, uy, yari], boy) {
  const uz = Math.hypot(ux - sx, uy - sy), o = boy / uz, en = Math.ceil(yari * 2.1 * o), [c, x] = tuvalAc(en, Math.round(boy));
  const kenar = (t) => yari * o * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.86)), 0.62);
  x.beginPath();
  for (let i = 0; i <= 24; i++) x.lineTo(en / 2 + kenar(i / 24), boy * (1 - i / 24));
  for (let i = 24; i >= 0; i--) x.lineTo(en / 2 - kenar(i / 24), boy * (1 - i / 24));
  x.clip();
  x.translate(en / 2, boy); x.scale(o, o); x.rotate(-Math.PI / 2 - Math.atan2(uy - sy, ux - sx)); x.translate(-sx, -sy);
  x.drawImage(kaynak, 0, 0);
  return c;
}
// resim gelmediyse elle çizilmiş yaprak
function yedekYaprak(boy) {
  const en = Math.round(boy * 0.42), [c, x] = tuvalAc(en, Math.round(boy));
  x.fillStyle = '#5c6b33'; x.beginPath(); x.moveTo(en / 2, boy); x.quadraticCurveTo(-en * 0.35, boy * 0.45, en / 2, 0); x.quadraticCurveTo(en * 1.35, boy * 0.45, en / 2, boy); x.fill();
  return c;
}
// Yaprağı istenen ortalama renge çeker (damarları ve lekeleri kalır), üç parlaklıkta kopyalar: 0 arkada kalan, 2 öndeki
function renkle(c, hedef, cesit = 0.4, soluk = 1) {
  const gri = 0.3 * hedef[0] + 0.6 * hedef[1] + 0.1 * hedef[2];   // tam doygun yeşil plastik durur: yeşil ve mavi bir tutam griye çekilir
  hedef = [hedef[0] * (1 - 0.015 * soluk), karis(hedef[1], gri, 0.10 * soluk), karis(hedef[2], gri, 0.15 * soluk)];
  const x = c.getContext('2d'), g = x.getImageData(0, 0, c.width, c.height), v = g.data;
  let r = 0, y = 0, b = 0, n = 0;
  for (let i = 0; i < v.length; i += 4) if (v[i + 3] > 128) { r += v[i]; y += v[i + 1]; b += v[i + 2]; n++; }
  r = Math.max(1, r / n); y = Math.max(1, y / n); b = Math.max(1, b / n);
  const ort = 0.3 * r + 0.6 * y + 0.1 * b;
  return [0.62, 0.88, 1.16].map((k) => {
    const [c2, x2] = tuvalAc(c.width, c.height), g2 = x2.createImageData(c.width, c.height), q = g2.data;
    for (let i = 0; i < v.length; i += 4) {
      const l = (0.3 * v[i] + 0.6 * v[i + 1] + 0.1 * v[i + 2]) / ort;
      q[i] = hedef[0] * k * karis(l, v[i] / r, cesit); q[i + 1] = hedef[1] * k * karis(l, v[i + 1] / y, cesit); q[i + 2] = hedef[2] * k * karis(l, v[i + 2] / b, cesit);
      q[i + 3] = v[i + 3];
    }
    x2.putImageData(g2, 0, 0);
    return c2;
  });
}

// Bir demet: ana sap, iki yanına dizilen dalcıklar, dalcıkların üstünde yapraklar. Hücrenin altından yukarı uzar.
// yapraklar: [yaprak][parlaklık] tuvalleri; zarf: demetin dalcık boyu (piksel)
// kış: yapraksız sürgünler; her çizginin üst yanında kar durur
function ciplakDemet(x, hx, hy, r, { dal = 13, zarf = 236, aci = [22, 52], sap = [98, 84, 71], sarkma = 0, kal = 1 }) {
  const N = DEMET, D = Math.PI / 180, cizgi = [];
  const yurut = (px, py, a, uz, en, kat) => {
    const yol = [[px, py]], adim = 6, don = (r() - 0.5) * 0.7; let yan = r() < 0.5 ? 1 : -1, sonraki = uz * (0.12 + 0.10 * r());
    for (let u = 0; u < uz; u += adim) {
      a += don * adim / uz + (r() - 0.5) * 0.16 - Math.sin(a) * 0.012; if (sarkma) a += Math.sin(Math.PI - a) * sarkma * adim / 100;
      px += Math.sin(a) * adim; py -= Math.cos(a) * adim; if (px < 12 || py < 12 || px > N - 12 || py > N - 12) break; yol.push([px, py]);
      if (kat < 3 && u > sonraki) { sonraki = u + uz * (0.11 + 0.09 * r()); yan = -yan; yurut(px, py, a + yan * (24 + 30 * r()) * D, (uz - u) * 0.34 + uz * 0.13 * (0.6 + 0.8 * r()), en * 0.60, kat + 1); }
    }
    cizgi.push({ yol, en });
  };
  yurut(N / 2, N - 11, (r() - 0.5) * 0.16, N * 0.82, 6.4 * kal, 1);
  const g = cizgi[cizgi.length - 1].yol;
  for (let i = 0; i < dal; i++) { const t = 0.05 + 0.88 * (i + r() * 0.7) / dal, p = g[Math.min(g.length - 1, Math.floor(t * g.length))], yon = i % 2 ? 1 : -1; yurut(p[0], p[1], yon * (aci[0] + r() * (aci[1] - aci[0])) * D * (1.05 - 0.4 * t), zarf * Math.pow(Math.sin(Math.PI * (0.22 + 0.70 * t)), 0.8) * (0.75 + 0.4 * r()), 3.4 * kal, 2); }
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (const c of cizgi) { const k = 0.80 + 0.40 * r(); x.strokeStyle = `rgb(${sap.map((v) => Math.round(v * k)).join(',')})`; x.lineWidth = Math.max(1.5, c.en); x.beginPath(); for (const p of c.yol) x.lineTo(hx + p[0], hy + p[1]); x.stroke(); }
  // kar: yatığa yakın parçaların üstünde, dalın yarısı kalınlığında; yer yer dökülmüş
  x.strokeStyle = 'rgba(238,243,250,0.96)';
  for (const c of cizgi) for (let i = 1; i < c.yol.length; i++) { const [a, b] = [c.yol[i - 1], c.yol[i]], yat = Math.abs(b[0] - a[0]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1); if (yat < 0.42 || r() < 0.22) continue; const e = Math.max(1.5, c.en), w = e * (0.45 + 0.35 * r()) + 0.5; x.lineWidth = w; x.beginPath(); x.moveTo(hx + a[0], hy + a[1] - e * 0.5 - w * 0.12); x.lineTo(hx + b[0], hy + b[1] - e * 0.5 - w * 0.12); x.stroke(); }
}
function demetCiz(x, hx, hy, r, { yapraklar, boy, dal = 10, zarf = 210, aci = [38, 66], ara = 0.42, yaprakAci = [28, 62], sap = '#302c23', sarkma = 0, ucBos = 0 }) {
  const liste = [], cizgiler = [], N = DEMET, pay = 9;
  const D = Math.PI / 180;
  const yaprakKoy = (px, py, a, olcek, derin) => {
    const l = boy * olcek, ux = px + Math.sin(a) * l, uy = py - Math.cos(a) * l;
    if (Math.min(px, ux) < pay + 4 || Math.max(px, ux) > N - pay - 4 || Math.min(py, uy) < pay || Math.max(py, uy) > N - pay) return;
    liste.push({ px, py, a, olcek, derin, k: Math.floor(r() * yapraklar.length) });
  };
  const dalYurut = (px, py, a, uz, kal, yaprakli, donus, cocuk = 0) => {
    const yol = [[px, py]], adim = 7; let kalan = 0, yan = r() < 0.5 ? 1 : -1, sonraki = uz * (0.18 + 0.12 * r());
    for (let u = 0; u < uz; u += adim) {
      a += donus * adim / uz + (r() - 0.5) * 0.10;
      if (sarkma) a += Math.sin(Math.PI - a) * sarkma * adim / 100;
      px += Math.sin(a) * adim; py -= Math.cos(a) * adim;
      const ic = yaprakli ? pay + boy * 0.55 : pay;                 // hücrenin kenarına dayanan sürgün yaprak taşıyamaz: çizilmez
      if (px < ic || py < ic || px > N - ic || py > N - pay) break;
      yol.push([px, py]);
      kalan += adim;
      if (cocuk && u > sonraki) { sonraki = u + uz * (0.20 + 0.12 * r()); yan = -yan; dalYurut(px, py, a + yan * (28 + r() * 30) * D, (uz - u) * 0.30 + uz * 0.16 * (0.7 + 0.6 * r()), kal * 0.65, true, yan * (r() - 0.6) * 0.6); }
      if (yaprakli && u > uz * ucBos && kalan > boy * ara) {
        kalan = 0;
        const n = r() < 0.72 ? 2 : 1;
        for (let q = 0; q < n; q++) { yan = -yan; yaprakKoy(px, py, a + yan * (yaprakAci[0] + r() * (yaprakAci[1] - yaprakAci[0])) * D, 0.72 + r() * 0.42, r()); }
      }
    }
    if (yaprakli) yaprakKoy(px, py, a + (r() - 0.5) * 0.4, 0.8 + r() * 0.3, 0.6 + r() * 0.4);
    cizgiler.push({ yol, kal });
    return yol;
  };
  // ana sap
  const govde = dalYurut(N / 2, N - pay - 2, (r() - 0.5) * 0.16, N * 0.80, 5, false, (r() - 0.5) * 0.35);
  for (let i = 0; i < dal; i++) {
    const t = 0.06 + 0.90 * (i + r() * 0.7) / dal, p = govde[Math.min(govde.length - 1, Math.floor(t * govde.length))], yon = i % 2 ? 1 : -1;
    const uz = zarf * Math.pow(Math.sin(Math.PI * (0.20 + 0.72 * t)), 0.8) * (0.78 + 0.35 * r());
    dalYurut(p[0], p[1], yon * (aci[0] + r() * (aci[1] - aci[0])) * D * (1.05 - 0.45 * t), uz, 2.4, true, yon * (r() * 0.7 - 0.45), 1);
  }
  dalYurut(...govde[govde.length - 4], (r() - 0.5) * 0.3, zarf * 0.28, 2.2, true, 0);
  // çizim: önce arkadaki koyu yapraklar, sonra dallar, en üstte aydınlık yapraklar
  liste.sort((p, q) => p.derin - q.derin);
  const yaprakBas = (l) => {
    const c = yapraklar[l.k][Math.min(2, Math.floor(l.derin * 3))];
    x.save(); x.translate(hx + l.px, hy + l.py); x.rotate(l.a); x.scale(l.olcek * (0.72 + 0.28 * Math.abs(Math.sin(l.px * 7.3 + l.py))), l.olcek);
    x.drawImage(c, -c.width / 2, -c.height); x.restore();
  };
  const yarisi = Math.floor(liste.length * 0.45);
  for (let i = 0; i < yarisi; i++) yaprakBas(liste[i]);
  x.strokeStyle = sap; x.lineCap = 'round'; x.lineJoin = 'round';
  for (const c of cizgiler) { x.lineWidth = c.kal; x.beginPath(); for (const p of c.yol) x.lineTo(hx + p[0], hy + p[1]); x.stroke(); }
  for (let i = yarisi; i < liste.length; i++) yaprakBas(liste[i]);
}

// Üç dört küçük çiçeğin bir kümesi, üç parlaklıkta (renkle ile aynı düzen)
function cicekKumesi(r) {
  const B = 30, yer = Array.from({ length: 4 }, () => [B * (0.28 + 0.44 * r()), B * (0.26 + 0.48 * r()), 4.6 + 2.2 * r(), r() * 6.28]);
  return [0.74, 0.90, 1].map((k) => {
    const [c, x] = tuvalAc(B, B), rgb = (a) => `rgb(${a.map((v) => Math.round(v * k)).join(',')})`;
    for (const [px, py, q, a0] of yer) { for (let i = 0; i < 5; i++) { const a = a0 + i * 1.2566; x.fillStyle = rgb(i % 2 ? [246, 240, 238] : [238, 230, 229]); x.beginPath(); x.ellipse(px + Math.cos(a) * q * 0.72, py + Math.sin(a) * q * 0.72, q * 0.66, q * 0.50, a, 0, 7); x.fill(); } x.fillStyle = rgb([206, 150, 120]); x.beginPath(); x.arc(px, py, q * 0.24, 0, 7); x.fill(); }
    return c;
  });
}

async function demetAtlasi(liste) {
  const Y = liste.yaprak || [], [r0, s0, r1, s1, r2, s2, kb] = await Promise.all([Y[0]?.renk, Y[0]?.saydam, Y[1]?.renk, Y[1]?.saydam, liste.dal?.renk, liste.dal?.saydam, liste.kabuk?.renk].map(resimYukle));
  const tek = birlestir(r0, s0), yuvarlak = birlestir(r1, s1), igne = birlestir(r2, s2);
  const W = DEMET * 4, Hh = DEMET * 2, [c, x] = tuvalAc(W, Hh, false);
  const tekler = (sira, boy, renk, en = 1) => sira.map((i) => { const y = tek ? kesDikdortgen(tek, TEK_YAPRAK[i], boy) : yedekYaprak(boy); if (en === 1) return renkle(y, renk); const [d, dx] = tuvalAc(Math.max(3, Math.round(y.width * en)), y.height); dx.drawImage(y, 0, 0, d.width, d.height); return renkle(d, renk); });
  const yuvarlaklar = (boy, renk) => YUVARLAK_YAPRAK.map((q) => renkle(yuvarlak ? kesMercek(yuvarlak, q, boy) : yedekYaprak(boy), renk, 0.3));
  const yer = (i) => [(i % 4) * DEMET, Math.floor(i / 4) * DEMET];
  if (kar.acik) {
    ciplakDemet(x, ...yer(H.kestane), rastgele(101), { sap: [96, 82, 70] }); ciplakDemet(x, ...yer(H.cinar), rastgele(212), { sap: [118, 106, 92], aci: [28, 60] }); ciplakDemet(x, ...yer(H.ihlamur), rastgele(323), { sap: [90, 78, 70], aci: [18, 46] });
    ciplakDemet(x, ...yer(H.sarkik), rastgele(434), { sap: [116, 98, 70], aci: [14, 40], zarf: 262 }); ciplakDemet(x, ...yer(H.cali), rastgele(656), { sap: [94, 76, 64], dal: 16, kal: 0.9 });
  } else {
  demetCiz(x, ...yer(H.kestane), rastgele(101), { yapraklar: tekler([0, 1, 3, 5, 6], 34, yr('kestane', [54, 70, 39])), boy: 34, dal: 11, zarf: 232, ara: 0.44 });
  demetCiz(x, ...yer(H.cinar), rastgele(212), { yapraklar: [...tekler([1, 3, 5], 29, yr('cinar', [62, 75, 41])), ...yuvarlaklar(29, yr('cinarY', [59, 73, 42]))], boy: 29, dal: 11, zarf: 226, aci: [34, 74], ara: 0.50 });
  demetCiz(x, ...yer(H.ihlamur), rastgele(323), { yapraklar: yuvarlaklar(26, yr('ihlamur', [50, 67, 39])), boy: 26, dal: 12, zarf: 222, aci: [36, 70], ara: 0.52 });
  demetCiz(x, ...yer(H.sarkik), rastgele(434), { yapraklar: tekler([0, 4, 6, 7], 27, yr('sarkik', [64, 78, 44]), 0.6), boy: 27, dal: 13, zarf: 262, aci: [16, 46], ara: 0.42, yaprakAci: [14, 38] });
  }
  // ilkbahar: küçük bahçe ağacı (yazın zeytin) çiçeğe durmuştur: dal boyunca çiçek kümeleri, aralarında tek tük taze yaprak
  if (cevre.mevsim === 'ilkbahar') demetCiz(x, ...yer(H.zeytin), rastgele(545), { yapraklar: [...Array.from({ length: 6 }, (_, i) => cicekKumesi(rastgele(900 + i))), ...tekler([3], 20, [128, 142, 74], 0.7)], boy: 25, dal: 13, zarf: 224, aci: [26, 66], ara: 0.36, yaprakAci: [4, 84], sap: '#4a3a34' });
  else demetCiz(x, ...yer(H.zeytin), rastgele(545), { yapraklar: [...tekler([0, 1, 4], 27, [76, 84, 60], 0.72), ...tekler([3], 27, [104, 110, 88], 0.72)], boy: 27, dal: 12, zarf: 222, aci: [28, 68], ara: 0.40, yaprakAci: [22, 50] });
  if (!kar.acik) demetCiz(x, ...yer(H.cali), rastgele(656), { yapraklar: [...yuvarlaklar(22, yr('cali', [49, 63, 35])), ...tekler([5], 22, yr('cali2', [57, 66, 34]))], boy: 22, dal: 13, zarf: 226, aci: [26, 74], ara: 0.52 });
  // servi: iğneli dalcıklar üst üste, alev gibi yukarı
  {
    const r = rastgele(767), [hx, hy] = yer(H.servi), d = igne ? DALCIK.map((q) => renkle(kesDikdortgen(igne, q, 190), [47, 61, 38], 0.35)) : [yedekYaprak(150)].map((q) => renkle(q, [47, 61, 38]));
    for (let i = 0; i < 58; i++) {
      const t = i / 57, dip = 0.03 + 0.66 * (1 - t), yayil = 0.27 * Math.pow(Math.sin(Math.PI * (0.30 + 0.70 * Math.min(1, dip / 0.72))), 0.8), o = (0.50 + 0.36 * r()) * (1 - 0.25 * dip);
      const px = DEMET * (0.5 + (t === 0 ? 0 : (r() - 0.5) * 2 * yayil)), py = DEMET * (1 - dip), a = (px / DEMET - 0.5) * 0.9 * (1 - dip) + (r() - 0.5) * 0.30, k = d[Math.floor(r() * d.length)][Math.min(2, Math.floor(r() * 3))];
      x.save(); x.translate(hx + px, hy + py); x.rotate(a); x.scale(o * 0.72, o); x.drawImage(k, -k.width / 2, -k.height); x.restore();
    }
  }
  // kabuk
  { const [hx, hy] = yer(H.kabuk); if (kb) { const [k1, kx] = tuvalAc(DEMET, DEMET); kx.filter = 'contrast(1.6) brightness(1.5)'; kx.drawImage(kb, 0, 0, DEMET, DEMET); x.drawImage(renkle(k1, [71, 70, 61], 0.25, 0)[1], hx, hy); } else { x.fillStyle = '#5b5145'; x.fillRect(hx, hy, DEMET, DEMET); } }

  const mip = kapsamaliMip(x.getImageData(0, 0, W, Hh).data, W, Hh, DEMET, 7);
  const doku = new THREE.DataTexture(mip[0].data, W, Hh, THREE.RGBAFormat, THREE.UnsignedByteType);
  doku.mipmaps = mip; doku.colorSpace = THREE.SRGBColorSpace;
  doku.minFilter = THREE.LinearMipmapLinearFilter; doku.magFilter = THREE.LinearFilter; doku.generateMipmaps = false; doku.anisotropy = 4; doku.needsUpdate = true;
  return doku;
}

// Küçültülmüş kopyalar (mip): renk saydamlıkla ağırlıklı ortalanır (yaprak kenarı kararmaz), her hücrede yaprağın
// kapladığı alan korunur (uzaklaşınca yapraklar erimez).
function kapsamaliMip(v0, W, Hh, hucre, kat) {
  const cik = []; let ham = v0, w = W, h = Hh, hc = hucre, kap = null;
  for (let k = 0; k < kat; k++) {
    const v = new Uint8Array(ham), nx = w / hc, ny = h / hc, yeniKap = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const say = new Uint32Array(256); let r = 0, g = 0, b = 0, a = 0;
      for (let y = j * hc; y < (j + 1) * hc; y++) for (let q = (y * w + i * hc) * 4, s = q + hc * 4; q < s; q += 4) { const al = ham[q + 3]; say[al]++; r += ham[q] * al; g += ham[q + 1] * al; b += ham[q + 2] * al; a += al; }
      let olcek = 1;
      if (!kap) { let ust = 0; for (let q = 128; q < 256; q++) ust += say[q]; yeniKap.push(ust / (hc * hc)); }
      else { const hedef = kap[j * nx + i] * hc * hc; let ust = 0, q = 255; for (; q > 8; q--) { ust += say[q]; if (ust >= hedef) break; } olcek = Math.max(1, 128 / q); }
      a = Math.max(1, a); r /= a; g /= a; b /= a;
      for (let y = j * hc; y < (j + 1) * hc; y++) for (let q = (y * w + i * hc) * 4, s = q + hc * 4; q < s; q += 4) {
        const al = ham[q + 3];
        if (al < 6) { v[q] = r; v[q + 1] = g; v[q + 2] = b; }
        v[q + 3] = Math.min(255, al * olcek);
      }
    }
    if (!kap) kap = yeniKap;
    cik.push({ data: v, width: w, height: h });
    if (k === kat - 1) break;
    const w2 = w >> 1, h2 = h >> 1, y2 = new Uint8Array(w2 * h2 * 4);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      const a = (y * 2 * w + x * 2) * 4, b = a + 4, c = a + w * 4, d = c + 4, o = (y * w2 + x) * 4, pa = ham[a + 3], pb = ham[b + 3], pc = ham[c + 3], pd = ham[d + 3], t = pa + pb + pc + pd;
      if (t > 0) for (let q = 0; q < 3; q++) y2[o + q] = (ham[a + q] * pa + ham[b + q] * pb + ham[c + q] * pc + ham[d + q] * pd) / t;
      y2[o + 3] = t / 4;
    }
    ham = y2; w = w2; h = h2; hc >>= 1;
  }
  return cik;
}

// ---------------------------------------------------------------- kalıplar ----
// Yerel çerçeve: metre, kök (0, 0, 0). Taç, dalların ucundaki yaprak öbeklerinden (elipsoit) kurulur; ışık (güneşin
// taç içinden geçerek köşeye ne kadar ulaştığı ve göğün ne kadarının görüldüğü) bu öbeklerden bir kez hesaplanır.

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

class Kalip {
  constructor(tohum) { this.r = rastgele(tohum); this.p = []; this.uv = []; this.n = []; this.kn = []; this.renk = []; this.sal = []; this.dizin = []; this.obek = []; this.merkez = V3(0, 0, 0); this.yari = V3(1, 1, 1); this.gecirmez = 0.5; }
  kose(p, u, v, n, kn, renk, sal) { this.p.push(p.x, p.y, p.z); this.uv.push(u, v); this.n.push(n.x, n.y, n.z); this.kn.push(kn ? kn.x : 0, kn ? kn.y : 0, kn ? kn.z : 0, kn ? 1 : 0); this.renk.push(...renk); this.sal.push(sal); return this.p.length / 3 - 1; }
  // gövde ya da dal: noktalar boyunca incelen boru; her boğum kabuk hücresini bir baştan öbürüne geçer
  boru(nk, yan, renk = [1, 1, 1], sal = 0) {
    const hx = (H.kabuk % 4) / 4, hy = Math.floor(H.kabuk / 4) / 2, sira = [];
    const eks = V3(0, 0, 0), a = V3(0, 0, 0), b = V3(0, 0, 0), y = V3(0, 0, 0), n = V3(0, 0, 0);
    nk.forEach((k, i) => {
      eks.copy(nk[Math.min(nk.length - 1, i + 1)].p).sub(nk[Math.max(0, i - 1)].p).normalize();
      a.set(0.31, 0.12, 0.94).cross(eks).normalize(); b.crossVectors(eks, a);
      const bas = this.p.length / 3;
      for (let j = 0; j <= yan; j++) {
        const f = j / yan * T2, c = Math.cos(f), s = Math.sin(f);
        n.set(a.x * c + b.x * s, a.y * c + b.y * s, a.z * c + b.z * s);
        const w = k.r * (1 + (k.dalga || 0) * Math.sin(f * 3 + i)); y.copy(k.p).addScaledVector(n, w);
        this.kose(y, hx + (0.02 + 0.96 * j / yan * Math.min(1, k.r * 5 + 0.25)) / 4, hy + (i % 2 ? 0.97 : 0.03) / 2, n, null, renk, sal * i / (nk.length - 1));
      }
      sira.push(bas);
    });
    for (let i = 0; i < nk.length - 1; i++) for (let j = 0; j < yan; j++) { const q = sira[i] + j, w = sira[i + 1] + j; this.dizin.push(q, w, q + 1, q + 1, w, w + 1); }
  }
  // demet kartı: `dip` bağlandığı nokta, `yon` uzadığı yön, `yuz` kartın normali
  kart(hucre, dip, yon, yuz, en, boy, obek, renk, sal, hacimPay = 0.62) {
    const yan = V3(0, 0, 0).crossVectors(yon, yuz).normalize(), kn = V3(0, 0, 0).crossVectors(yan, yon).normalize();
    const hx = (hucre % 4) / 4, hy = Math.floor(hucre / 4) / 2, e = 3 / DEMET, ters = this.r() < 0.5, bas = this.p.length / 3, k = V3(0, 0, 0), n1 = V3(0, 0, 0), n2 = V3(0, 0, 0);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      k.copy(dip).addScaledVector(yan, (u - 0.5) * en).addScaledVector(yon, v * boy);
      n1.copy(k).sub(obek.m); n1.set(n1.x / obek.r.x, n1.y / obek.r.y, n1.z / obek.r.z).normalize();
      n2.copy(k).sub(this.merkez); n2.set(n2.x / this.yari.x, n2.y / this.yari.y, n2.z / this.yari.z).normalize();
      n1.multiplyScalar(hacimPay).addScaledVector(n2, 1 - hacimPay * 0.7); n1.y += 0.10; n1.normalize();
      const uu = ters ? 1 - u : u;
      this.kose(k, hx + (e + uu * (1 - 2 * e)) / 4, hy + (1 - e - v * (1 - 2 * e)) / 2, n1, kn, renk, sal * (0.5 + 0.5 * v));
    }
    this.dizin.push(bas, bas + 1, bas + 2, bas, bas + 2, bas + 3);
  }
  // bir ışının öbeklerin içinde aldığı yol (metre)
  yol(x, y, z, dx, dy, dz) {
    let top = 0;
    for (const o of this.obek) {
      const ax = (x - o.m.x) / o.r.x, ay = (y - o.m.y) / o.r.y, az = (z - o.m.z) / o.r.z, bx = dx / o.r.x, by = dy / o.r.y, bz = dz / o.r.z;
      const A = bx * bx + by * by + bz * bz, B = ax * bx + ay * by + az * bz, C = ax * ax + ay * ay + az * az - 1, D = B * B - A * C;
      if (D <= 0) continue;
      const s = Math.sqrt(D), t0 = Math.max(0, (-B - s) / A), t1 = (-B + s) / A;
      if (t1 > t0) top += t1 - t0;
    }
    return top;
  }
  // dizilen kartların öbeklere dağılımı: öbeğin yüzeyinde, başka öbeğin içine gömülmeden
  yapraklandir({ hucre, sayi, boyut, ton = [1, 1, 1], sark = 0, sal = 1, dis = 0.5 }) {
    const r = this.r, alan = this.obek.reduce((t, o) => t + (o.agirlik ?? 1) * Math.pow(o.r.x * o.r.y * o.r.z, 2 / 3), 0), d = V3(0, 0, 0), q = V3(0, 0, 0), yon = V3(0, 0, 0), yuz = V3(0, 0, 0), dip = V3(0, 0, 0);
    for (const o of this.obek) {
      if (o.agirlik === 0) continue;
      const n = Math.max(3, Math.round(sayi * (o.agirlik ?? 1) * Math.pow(o.r.x * o.r.y * o.r.z, 2 / 3) / alan)), kay = r() * T2;
      for (let i = 0; i < n; i++) {
        for (let dene = 0; dene < 7; dene++) {
          const yy = 1 - 2 * (i + 0.5) / n + (r() - 0.5) * 0.5, y1 = kis(yy, -0.92, 1), f = i * 2.39996 + kay + dene * 1.7 + (r() - 0.5), g = Math.sqrt(Math.max(0, 1 - y1 * y1));
          d.set(Math.cos(f) * g, y1, Math.sin(f) * g);
          q.set(d.x * o.r.x, d.y * o.r.y, d.z * o.r.z).multiplyScalar(0.55 + 0.45 * Math.sqrt(r())).add(o.m);
          let ic = false;
          for (const p of this.obek) if (p !== o && ((q.x - p.m.x) / p.r.x) ** 2 + ((q.y - p.m.y) / p.r.y) ** 2 + ((q.z - p.m.z) / p.r.z) ** 2 < 0.38) { ic = true; break; }
          if (!ic) break;
        }
        const boy = boyut * (0.78 + 0.5 * r()), en = boy * (0.88 + 0.24 * r());
        yon.copy(d).multiplyScalar(0.9).add(V3(r() - 0.5, r() - 0.35, r() - 0.5).multiplyScalar(0.9)); yon.y += 0.25 - sark * (0.9 + 0.9 * r()); yon.normalize(); if (sark > 0.4) { yon.y = -0.55 - 0.9 * r(); yon.normalize(); }
        // kartların yarısı yüzeye yatık, yarısı dışa doğru dik: hem önden dolu, hem kenarda saçaklı görünsün
        yuz.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); if (r() < dis) yuz.addScaledVector(d, 0.9); else yuz.cross(d);
        const cip = kar.acik && (o.hucre ?? hucre) !== H.zeytin;
        if (cip) { yon.set(q.x * 0.9, Math.max(0.25, q.y - (this.merkez.y - this.yari.y * 1.05)) * 0.62, q.z * 0.9).normalize().add(V3(r() - 0.5, r() - 0.35, r() - 0.5).multiplyScalar(0.55)); if (sark > 0.4) yon.y -= 0.9; yon.normalize(); }
        yuz.addScaledVector(yon, -yuz.dot(yon)); if (yuz.lengthSq() < 0.02) yuz.set(yon.z, 0, -yon.x); yuz.normalize();
        dip.copy(q).addScaledVector(yon, -boy * (sark > 0.4 ? 0.25 : 0.5));
        const pr = 0.86 + 0.28 * r(), sc = (r() - 0.5) * 0.16;
        this.kart(o.hucre ?? hucre, dip, yon, yuz, en, boy, o, [ton[0] * pr * (1 + sc), ton[1] * pr, ton[2] * pr * (1 - sc)], sal);
      }
    }
  }
  // Işığı köşelere işler ve geometri özniteliklerini hazırlar. gunesYerel: üç dönüş için güneşin yerel yönü
  bitir(gunesYerel) {
    const N = this.p.length / 3, ib = new Uint8Array(N * 4), nb = new Int8Array(N * 4), kb = new Int8Array(N * 4), rb = new Uint8Array(N * 4), g = this.gecirmez;
    const yonler = []; for (let i = 0; i < 16; i++) { const y = 0.10 + 0.88 * (i + 0.5) / 16, f = i * 2.39996, q = Math.sqrt(1 - y * y); yonler.push([Math.cos(f) * q, y, Math.sin(f) * q, 0.45 + y]); }
    const agTop = yonler.reduce((t, y) => t + y[3], 0);
    let W = 0, y0 = 1e9, y1 = -1e9, Rx = 0;
    for (let i = 0; i < N; i++) {
      const x = this.p[i * 3], y = this.p[i * 3 + 1], z = this.p[i * 3 + 2], yaprak = this.kn[i * 4 + 3] > 0;
      const bx = x + this.n[i * 3] * 0.15, by = y + this.n[i * 3 + 1] * 0.15, bz = z + this.n[i * 3 + 2] * 0.15;
      for (let b = 0; b < 3; b++) { const L = gunesYerel[b], u = this.yol(bx, by, bz, L.x, L.y, L.z); ib[i * 4 + b] = 255 * (0.05 + 0.95 * Math.exp(-g * Math.max(0, u - 0.35))); }
      let a = 0; for (const o of yonler) a += o[3] * Math.exp(-g * 0.62 * Math.max(0, this.yol(bx, by, bz, o[0], o[1], o[2]) - 0.25));
      a = a / agTop; a *= 0.55 + 0.45 * yumusak(-0.1, 1.6, y);
      ib[i * 4 + 3] = 255 * kis(0.10 + 0.95 * a, 0, 1);
      for (let q = 0; q < 3; q++) { nb[i * 4 + q] = Math.round(127 * this.n[i * 3 + q]); kb[i * 4 + q] = Math.round(127 * this.kn[i * 4 + q]); rb[i * 4 + q] = kis(Math.round(this.renk[i * 3 + q] * 170), 0, 255); }
      nb[i * 4 + 3] = Math.round(127 * kis(this.sal[i], 0, 1)); kb[i * 4 + 3] = yaprak ? 127 : 0;
      const u = Math.hypot(x, z); W = Math.max(W, u); y0 = Math.min(y0, y); y1 = Math.max(y1, y); if (yaprak) Rx = Math.max(Rx, u);
    }
    this.sinir = { W: W * 1.01, y0: Math.max(y0, -0.5), y1: y1 + 0.05 };
    this.R = Rx || W;
    this.oz = {
      position: new THREE.Float32BufferAttribute(this.p, 3), uv: new THREE.Float32BufferAttribute(this.uv, 2),
      hacimN: new THREE.BufferAttribute(nb, 4, true), kartN: new THREE.BufferAttribute(kb, 4, true), isikB: new THREE.BufferAttribute(ib, 4, true), renkB: new THREE.BufferAttribute(rb, 4, true),
    };
    this.ucgen = this.dizin.length / 3;
    return this;
  }
}
const nokta = (x, y, z, r, dalga = 0) => ({ p: V3(x, y, z), r, dalga });
// kış: iki nokta arasında yukarı kıvrılan, hafif dolaşan dal (yapraksızken düz kazık gibi durmasın)
function kivrikDal(r, a, b, q0, q1, n, kabar = 0.12) {
  const L = a.distanceTo(b), d = V3(0, 0, 0).subVectors(b, a).normalize(), y1 = V3(-d.z, 0, d.x).normalize(), y2 = V3(0, 0, 0).crossVectors(d, y1), f = r() * 6.28, g = r() * 6.28, l = [];
  for (let i = 0; i <= n; i++) { const t = i / n, s = Math.sin(Math.PI * t), p = V3(0, 0, 0).lerpVectors(a, b, t); p.y -= kabar * L * s * (1 - 0.4 * t); p.addScaledVector(y1, L * 0.055 * s * Math.sin(t * 5.2 + f)).addScaledVector(y2, L * 0.050 * s * Math.sin(t * 6.7 + g)); l.push({ p, r: q0 + (q1 - q0) * Math.pow(t, 0.72), dalga: 0 }); }
  return l;
}

// Geniş yapraklı ağaç: gövde, dal uçlarında öbekler
function genisAgac(tohum, { boy, tacAlt, yari, obekSay, obekBoy, govdeR, kart, kartSay, hucre, ton, tepe = 0.62, egiklik = 0.25, dalKal = 1, sivri = 0, gecirmez = 0.5 }) {
  const K = new Kalip(tohum), r = K.r, orta = (boy + tacAlt) / 2, ry = (boy - tacAlt) / 2;
  K.merkez.set(0, orta - ry * 0.15, 0); K.yari.set(yari, ry * 1.1, yari); K.gecirmez = gecirmez;
  // öbek merkezleri: taç zarfının içinde altın açıyla, boyları ve uzaklıkları düzensiz
  for (let i = 0; i < obekSay; i++) {
    const t = (i + 0.5) / obekSay, yy = karis(-0.62, 0.80, t) + (r() - 0.5) * 0.18, f = i * 2.39996 + r() * 0.8, daral = Math.sqrt(Math.max(0.06, 1 - Math.pow(Math.max(0, yy), 2))) * (1 - sivri * (yy * 0.5 + 0.5));
    const u = yari * tepe * daral * (0.72 + 0.50 * r()), b = obekBoy * yari * (0.80 + 0.45 * r()) * (1 - sivri * 0.35 * t);
    K.obek.push({ m: V3(Math.cos(f) * u, orta + yy * ry * 0.92, Math.sin(f) * u), r: V3(b, b * (0.70 + 0.18 * r()), b) });
  }
  // gövde: hafif eğri, dipte kök boğumu
  const ex = (r() - 0.5) * egiklik * 2, ez = (r() - 0.5) * egiklik * 2, ust = tacAlt + (boy - tacAlt) * 0.55;
  const eks = (y) => { const t = y / ust; return [ex * t * t + Math.sin(t * 5 + tohum) * 0.10 * t, ez * t * t + Math.cos(t * 4 + tohum) * 0.10 * t]; };
  const gn = []; for (const [y, k, d] of [[-0.5, 1.7, 0.10], [0.12, 1.32, 0.08], [tacAlt * 0.45, 1, 0.03], [tacAlt * 1.0, 0.86, 0.02], ...(kar.acik ? [[karis(tacAlt, ust, 0.35), 0.52, 0], [karis(tacAlt, ust, 0.7), 0.27, 0], [ust, 0.05, 0]] : [[karis(tacAlt, ust, 0.55), 0.55, 0], [ust, 0.16, 0]])]) { const [x, z] = eks(Math.max(0, y)); gn.push(nokta(x, y, z, govdeR * k, d)); }
  K.boru(gn, 7);
  // ana dallar: gövdeden öbek merkezine
  K.obek.forEach((o, i) => {
    if (!kar.acik && i > 2 && i % 2) return;      // yapraksız ağaçta her öbeğin dalı görünür
    const alt = tacAlt * 0.80, y = karis(alt, Math.max(alt + 0.2, Math.min(ust * 0.95, o.m.y - 0.55 * Math.hypot(o.m.x, o.m.z))), 0.15 + 0.7 * r()), [x, z] = eks(y), q = govdeR * dalKal * (0.38 + 0.16 * r());
    if (kar.acik) K.boru(kivrikDal(r, V3(x, y, z), V3(o.m.x * 1.12, o.m.y + o.r.y * 0.55, o.m.z * 1.12), q * 0.86, q * 0.07, 5), 5, [1, 1, 1], 0.3);
    else K.boru([nokta(x, y, z, q), nokta(karis(x, o.m.x, 0.44), karis(y, o.m.y, 0.56), karis(z, o.m.z, 0.44), q * 0.60), nokta(o.m.x, o.m.y + o.r.y * 0.2, o.m.z, q * 0.18)], 4, [0.9, 0.9, 0.9], 0.3);
  });
  if (kar.acik) {      // öbeklerin içinde dallanan ikinci sıra dallar
    K.gecirmez = 0.13;
    for (const o of K.obek) for (let i = 0; i < 4; i++) { const f = r() * T2, q = govdeR * dalKal * 0.15, ic = V3(o.m.x * 0.62, karis(tacAlt * 0.9, o.m.y, 0.68), o.m.z * 0.62), u = V3(o.m.x + Math.cos(f) * o.r.x * 0.8, o.m.y + o.r.y * (0.1 + 0.8 * r()), o.m.z + Math.sin(f) * o.r.z * 0.8); K.boru(kivrikDal(r, ic, u, q, q * 0.10, 3, 0.08), 3, [1, 1, 1], 0.4); }
    kartSay = Math.round(kartSay * 0.86); kart *= 0.94;
  }
  K.yapraklandir({ hucre, sayi: kartSay, boyut: kart, ton });
  return K;
}

function kalipKur(ad) {
  switch (ad) {
    // yuvarlak, gür (kestane havası)
    case 'genisA': return genisAgac(4101, { boy: 11, tacAlt: 2.5, yari: 4.3, obekSay: 12, obekBoy: 0.40, govdeR: 0.27, kart: 2.4, kartSay: 156, hucre: H.kestane, ton: [1, 1, 1], tepe: 0.66 });
    // uzun, yumurta biçimli (ıhlamur havası)
    case 'genisB': return genisAgac(5203, { boy: 13, tacAlt: 2.7, yari: 3.5, obekSay: 13, obekBoy: 0.43, govdeR: 0.25, kart: 2.3, kartSay: 150, hucre: H.ihlamur, ton: [0.96, 1, 1], tepe: 0.60, sivri: 0.35 });
    // geniş, açık taçlı, dalları görünen (çınar havası)
    case 'genisC': return genisAgac(6317, { boy: 12, tacAlt: 3.0, yari: 5.3, obekSay: 13, obekBoy: 0.31, govdeR: 0.34, kart: 2.35, kartSay: 150, hucre: H.cinar, ton: [1.03, 1.02, 0.96], tepe: 0.74, dalKal: 1.25, egiklik: 0.5 });
    // zeytin ve küçük bahçe ağacı: kısa, eğri, çatal gövde; seyrek boz yaprak
    case 'zeytin': {
      const K = new Kalip(7411), r = K.r; K.merkez.set(0, 3.0, 0); K.yari.set(2.3, 1.7, 2.3); K.gecirmez = 0.55;
      for (let i = 0; i < 9; i++) { const f = i * 2.39996 + r() * 0.6, y = 2.2 + 1.9 * (i + 0.4) / 9 + (r() - 0.5) * 0.4, u = 1.65 * (1 - 0.6 * Math.pow((y - 2.2) / 2.1, 2)) * (0.75 + 0.4 * r()), b = 0.78 + 0.35 * r(); K.obek.push({ m: V3(Math.cos(f) * u, y, Math.sin(f) * u), r: V3(b, b * 0.78, b) }); }
      K.boru([nokta(0, -0.4, 0, 0.29, 0.14), nokta(0.03, 0.1, 0.02, 0.21, 0.14), nokta(0.12, 0.75, -0.06, 0.155, 0.10), nokta(0.05, 1.25, -0.02, 0.15, 0.08)], 7, [1.05, 1.02, 0.98]);
      K.obek.forEach((o, i) => { if (i % 2 && i > 3) return; const q = 0.075 + 0.03 * r(); K.boru([nokta(0.05, 1.12, -0.02, q), nokta(o.m.x * 0.5 + (r() - 0.5) * 0.3, karis(1.12, o.m.y, 0.42), o.m.z * 0.5 + (r() - 0.5) * 0.3, q * 0.7), nokta(o.m.x, o.m.y, o.m.z, q * 0.2)], 4, [1.1, 1.08, 1], 0.3); });
      K.yapraklandir({ hucre: H.zeytin, sayi: 122, boyut: 1.42, ton: [1, 1, 1] });
      return K;
    }
    // suya eğilen kıyı ağacı: gövde +x yönüne yatık, dallar sarkar
    case 'egik': {
      const K = new Kalip(8501), r = K.r; K.merkez.set(2.3, 4.6, 0); K.yari.set(3.6, 2.8, 3.1); K.gecirmez = 0.5;
      for (const [x, y, z, b, s] of [[0.6, 5.5, 0.5, 1.45, 0], [2.0, 6.4, -0.4, 1.5, 0], [3.6, 5.7, 0.7, 1.45, 0], [1.6, 4.9, 2.0, 1.35, 1], [1.9, 4.6, -2.1, 1.4, 1], [4.7, 4.5, -0.9, 1.35, 1], [5.4, 3.5, 0.9, 1.05, 1], [3.6, 3.8, 2.1, 1.1, 1], [3.7, 3.4, -2.2, 1.05, 1], [-0.7, 4.4, -0.6, 1.15, 0]])
        K.obek.push({ m: V3(x + (r() - 0.5) * 0.4, y, z + (r() - 0.5) * 0.4), r: V3(b, b * 0.85, b), hucre: s ? H.sarkik : H.cinar, sark: s });
      K.boru([nokta(-0.25, -0.5, 0, 0.42, 0.10), nokta(0, 0.1, 0, 0.30, 0.08), nokta(0.45, 1.5, 0.08, 0.23), nokta(1.15, 2.9, -0.05, 0.19), ...(kar.acik ? [nokta(1.75, 4.1, 0.1, 0.115), nokta(2.25, 5.2, -0.12, 0.07), nokta(2.5, 6.4, -0.3, 0.018)] : [nokta(1.9, 4.2, 0.05, 0.13), nokta(2.4, 5.6, -0.1, 0.05)])], 7);
      K.obek.forEach((o, i) => { const t = 0.35 + 0.45 * r(), x = karis(0.45, 1.9, t), y = karis(1.5, 4.2, t), q = 0.085 + 0.03 * r(); if (i === 1) return; if (kar.acik) return void K.boru(kivrikDal(r, V3(x, y, 0), V3(o.m.x * 1.08, o.m.y + o.r.y * (o.sark ? 0.1 : 0.5), o.m.z * 1.08), q, q * 0.10, 5, o.sark ? -0.10 : 0.10), 5, [1, 1, 1], 0.3); K.boru([nokta(x, y, 0, q), nokta(karis(x, o.m.x, 0.5), karis(y, o.m.y, 0.62), o.m.z * 0.5, q * 0.65), nokta(o.m.x, o.m.y, o.m.z, q * 0.18)], 4, [0.9, 0.9, 0.9], 0.3); });
      const hepsi = K.obek, dik = hepsi.filter((o) => !o.sark), sarkan = hepsi.filter((o) => o.sark);
      K.obek = hepsi; dik.forEach((o) => { o.agirlik = 1; }); sarkan.forEach((o) => { o.agirlik = 0; });
      if (kar.acik) K.gecirmez = 0.13;
      K.yapraklandir({ hucre: H.cinar, sayi: 60, boyut: 2.1 });
      dik.forEach((o) => { o.agirlik = 0; }); sarkan.forEach((o) => { o.agirlik = 1; });
      K.yapraklandir({ hucre: H.sarkik, sayi: 74, boyut: 2.2, sark: 1, dis: 0.35 });
      return K;
    }
    // servi: ince, koyu, sivri
    case 'servi': {
      const K = new Kalip(9601), r = K.r, B = 12, R = 0.92; K.merkez.set(0, 4.6, 0); K.yari.set(1, 7, 1); K.gecirmez = 0.8;
      const yari = (t) => R * Math.pow(Math.min(1, (t + 0.035) * 5.5), 0.55) * Math.pow(Math.max(0, 1 - t), 0.74);
      for (let i = 0; i < 6; i++) { const t = (i + 0.5) / 6.6, q = yari(t); K.obek.push({ m: V3(0, 0.5 + t * (B - 0.5), 0), r: V3(q * 0.98, 1.35, q * 0.98) }); }
      K.boru([nokta(0, -0.4, 0, 0.17), nokta(0, 0.9, 0, 0.13)], 5, [0.9, 0.9, 0.9]);
      // koyu çekirdek: arkası görünmesin
      const ck = [0.02, 0.10, 0.32, 0.62, 0.93].map((t) => nokta(0, 0.45 + t * (B - 0.7), 0, yari(t) * 0.62 + 0.02, 0.08)); K.boru(ck, 6, [0.08, 0.17, 0.08], 0.4);
      const d = V3(0, 0, 0), yon = V3(0, 0, 0), yuz = V3(0, 0, 0), dip = V3(0, 0, 0), n = 178;
      for (let i = 0; i < n; i++) {
        const t = Math.pow((i + 0.5) / n, 1.12) * 0.965, f = i * 2.39996 + r() * 0.5, q = yari(t); d.set(Math.cos(f), 0, Math.sin(f));
        const y = 0.35 + t * (B - 0.35), boy = karis(1.55, 1.05, t) * (0.85 + 0.3 * r()), en = karis(0.98, 0.42, Math.pow(t, 1.6)) * (0.85 + 0.3 * r());
        dip.set(d.x * q * 0.80, y - boy * 0.38, d.z * q * 0.80);
        yon.copy(d).multiplyScalar(0.10 + 0.14 * r() - 0.20 * t).add(V3((r() - 0.5) * 0.12, 1, (r() - 0.5) * 0.12)).normalize();
        yuz.copy(d); if (i % 4 === 0) yuz.set(-d.z, 0, d.x); yuz.add(V3((r() - 0.5) * 0.55, 0, (r() - 0.5) * 0.55)); yuz.addScaledVector(yon, -yuz.dot(yon)).normalize();
        const o = K.obek[Math.min(5, Math.floor(t * 6.4))], pr = 0.84 + 0.32 * r();
        K.kart(H.servi, dip, yon, yuz, en, boy, { m: V3(0, y, 0), r: o.r }, [pr, pr, pr], 0.5 + 0.5 * t, 0.8);
      }
      for (let i = 0; i < 3; i++) { const f = i * 1.05; K.kart(H.servi, V3(0, B - 1.15 + 0.12 * i, 0), V3(0.02 * i, 1, 0.03).normalize(), V3(Math.cos(f), 0, Math.sin(f)), 0.42, 1.45 - 0.15 * i, { m: V3(0, B - 0.8, 0), r: V3(0.4, 1.3, 0.4) }, [1, 1, 1], 1, 0.8); }
      return K;
    }
    // çalılar: dik ve yuvarlak; alçak ve suya sarkan
    case 'caliA': case 'caliB': {
      const A = ad === 'caliA', K = new Kalip(A ? 1013 : 1127), r = K.r; K.merkez.set(0, A ? 0.7 : 0.35, 0); K.yari.set(1.7, A ? 1.9 : 1.2, 1.7); K.gecirmez = 0.8;
      for (let i = 0; i < 7; i++) { const f = i * 2.39996, u = i ? 0.55 + 0.75 * r() : 0, b = (A ? 0.78 : 0.70) * (0.75 + 0.5 * r()); K.obek.push({ m: V3(Math.cos(f) * u, (A ? 0.55 + 0.95 * r() : 0.35 + 0.45 * r()) * (1.15 - 0.25 * u), Math.sin(f) * u), r: V3(b, b * 0.85, b), }); }
      if (kar.acik) K.gecirmez = 0.3;
      K.yapraklandir({ hucre: H.cali, sayi: A ? 74 : 46, boyut: A ? 1.15 : 1.05 });
      if (!A) K.yapraklandir({ hucre: H.sarkik, sayi: 26, boyut: 1.35, sark: 0.75, ton: [0.92, 0.95, 0.9], dis: 0.3 });
      return K;
    }
  }
}
// yazın ölçülen taç yarıçapları (metre): ağaçların yeri ve boyu her mevsimde aynı kalsın diye yerleşim bunlarla yapılır
const YAZ_R = [6.522392303556044, 5.186420640855054, 7.384383131469953, 3.517508467752913, 7.763174869635809, 1.4271597472875317, 2.648924208304675, 3.033888879595985];
const KALIPLAR = ['genisA', 'genisB', 'genisC', 'zeytin', 'egik', 'servi', 'caliA', 'caliB'];
const K_BOY = { genisA: 11, genisB: 13, genisC: 12, zeytin: 4.8, egik: 7.6, servi: 12, caliA: 2.3, caliB: 1.5 };   // kalıbın kendi boyu

// ---------------------------------------------------------------- gölgelendiriciler ----

// Ağaçtan ağaca renk. İlkbaharda çiçekli ağaç beyazdan pembeye; sonbaharda türe ve bulunduğu öbeğe göre yeşil-sarı → altın → turuncu → kızıl.
const AGAC_TONU = () => {
  const yaz = 'return ton.x * vec3( 1.0 + 0.24 * ton.y, 1.0 + 0.03 * ton.y, 1.0 - 0.26 * ton.y );';
  if (cevre.mevsim === 'ilkbahar') return `vec3 agacTonu() {
  float kl = floor( ton.w / 4.0 + 0.01 );
  if ( kl > 2.5 && kl < 3.5 ) { float z = fract( sin( dot( yer.xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); return ton.x * mix( vec3( 1.02, 0.99, 0.96 ), vec3( 1.02, 0.70, 0.78 ), smoothstep( 0.50, 0.92, z ) ); }
  ${yaz} }`;
  if (cevre.mevsim === 'sonbahar') return `vec3 agacTonu() {
  float kl = floor( ton.w / 4.0 + 0.01 );
  if ( ( kl > 2.5 && kl < 3.5 ) || ( kl > 4.5 && kl < 5.5 ) ) { ${yaz} }      // zeytin ve servi her dem yeşil
  float z = fract( sin( dot( yer.xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ), kume = 0.5 + 0.5 * sin( yer.x * 0.031 + 1.7 * sin( yer.z * 0.023 ) + 2.1 * sin( yer.z * 0.011 ) );
  float a = kl < 0.5 && abs( hal.z ) < 1.001 ? 0.26 + 0.26 * z : clamp( z * 0.60 + kume * 0.40 + ( kl > 0.5 && kl < 1.5 ? - 0.14 : kl > 1.5 && kl < 2.5 ? 0.06 : 0.0 ), 0.0, 1.0 );      // rıhtım sırası tek türdür: altından turuncuya
  vec3 c = mix( vec3( 0.36, 0.47, 0.22 ), vec3( 1.02, 0.70, 0.22 ), smoothstep( 0.10, 0.34, a ) );
  c = mix( c, vec3( 0.88, 0.37, 0.15 ), smoothstep( 0.46, 0.68, a ) ); c = mix( c, vec3( 0.52, 0.145, 0.12 ), smoothstep( 0.76, 0.93, a ) );
  c = mix( c, vec3( 0.40, 0.27, 0.19 ), step( 0.87, fract( z * 7.3 ) ) );
  return ton.x * c; }`;
  return 'vec3 agacTonu() { ' + yaz + ' }';
};
const YERLESIM = () => /* glsl */`
attribute vec4 yer;        // kök (x, y, z), yatay ölçek
attribute vec4 hal;        // cos, sin (dönüş), ayna (işareti; büyüklüğü 1 + erken geçiş payı, metre), düşey ölçek
attribute vec4 ton;        // parlaklık, sıcaklık, komşu ağaçların gölge yüksekliği, ışık dönüşü + 4 × kalıp
uniform vec3 gunesYon; uniform vec2 gunesDuz; uniform float zaman; uniform vec2 gecis;
uniform sampler2D golgeK; uniform mat4 golgeKMat; uniform vec2 golgeKAyar;
uniform sampler2D golgeM; uniform mat4 golgeMMat; uniform vec2 golgeMAyar;
vec2 aynala( vec2 d ) { vec2 m = vec2( - gunesDuz.y, gunesDuz.x ); return hal.z < 0.0 ? d - 2.0 * dot( d, m ) * m : d; }
vec3 dunyayaYon( vec3 v ) { vec2 q = vec2( hal.x * v.x + hal.y * v.z, - hal.y * v.x + hal.x * v.z ); q = aynala( q ); return vec3( q.x, v.y, q.y ); }
float birGolge( sampler2D h, mat4 M, vec2 ayar, vec3 d ) {
  if ( ayar.x < 0.5 ) return 1.0;
  vec3 k = ( M * vec4( d, 1.0 ) ).xyz;
  if ( k.x < 0.0 || k.x > 1.0 || k.y < 0.0 || k.y > 1.0 || k.z > 1.0 || k.z < 0.0 ) return 1.0;
  return step( k.z - 0.4 * ayar.y, textureLod( h, k.xy, 0.0 ).r );
}
${bulutGlsl()}// yerleşimin gölgesi, köşe başına tek okuma; ağaç kendi gölge kartına takılmasın diye nokta güneşe doğru taç yarıçapı kadar itilir
float yerlesimGolgesi( vec3 d, float it ) { d += gunesYon * it; return min( birGolge( golgeK, golgeKMat, golgeKAyar, d ), birGolge( golgeM, golgeMMat, golgeMAyar, d ) )${cevre.bulut ? ' * bulutIsik( d.xz )' : ''}; }
${AGAC_TONU()}
${ESINTI_GLSL}
vec3 ruzgar( float h ) {
  float f = zaman * 1.05 + yer.x * 0.11 + yer.z * 0.07, eg = esintiGuc( yer.xz ), y = eg * ( 0.015 + 0.009 * sin( esintiSaat * 2.2 + yer.x * 0.31 + yer.z * 0.23 ) );      // esintide yatar ve silkinir
  return ( vec3( sin( f ), 0.0, cos( f * 0.83 + 1.3 ) ) * 0.0045 + vec3( ESINTI_YON.x, 0.0, ESINTI_YON.y ) * y ) * h;
}
`;
// Bir yaprak kümesinin aldığı güneş: S taç içinden geçen ışık, N taç normali, L güneşe, V göze doğru
const YAPRAK_ISIK = /* glsl */`
float yaprakGunesi( float S, vec3 N, vec3 L, vec3 V, float yaprak ) {
  float nl = dot( N, L );
  float sarma = mix( max( nl, 0.0 ), clamp( ( nl + 0.35 ) / 1.35, 0.0, 1.0 ), yaprak );
  float gecen = yaprak * 0.55 * pow( max( dot( - V, L ), 0.0 ), 3.0 );   // güneşe karşı: yaprağın içinden süzülen ışık
  return S * sarma + pow( S, 0.6 ) * gecen;
}
float yaprakGogu( float ao, vec3 N ) { return ao * ( 0.28 + 0.72 * ( N.y * 0.5 + 0.5 ) ); }
`;
// kış: her dem yeşilin (servi, zeytin) üstünde, gövde ve dalların yukarı bakan yüzünde kar. N dünya normali, d dünya noktası, y yaprak mı
const KAR_YAPRAK = /* glsl */`
// çıplak dal demetinin kırağısı: resmindeki karın üstüne, taç yukarı baktıkça
float dalKiragi( vec3 N ) { return 0.16 + 0.40 * smoothstep( - 0.35, 0.75, N.y ); }
float agacKari( vec3 N, vec3 d, float y ) { return y > 0.5 ? smoothstep( 0.05, 0.80, N.y + ( karGur( d.xz * 2.1 + d.y * 1.7 ) - 0.5 ) * 0.9 ) * 0.86 : smoothstep( 0.30, 0.72, N.y ); }
`;
// aa: çoklu örnekleme açık mı; kapalıysa yaprak kenarı kapsama ile yumuşatılamaz, düz eşik kullanılır
// gece: lambaların ışığı köşe başına okunur
function malzemeler({ isik, golgeler, demet, kartRenk, kartIsik, sinir, aa = true }) {
  const G = gece.acik ? { tanim: LAMBA_GLSL + 'varying vec3 vLamba;', oku: 'varying vec3 vLamba;', ekle: ' + vLamba' } : { tanim: '', oku: '', ekle: '' };
  const ESIK = aa ? '0.06' : '0.5';
  const duz = new THREE.Vector2(isik.gunesYon.x, isik.gunesYon.z).normalize();
  const paylasilan = {
    zaman: { value: 0 }, gecis: { value: new THREE.Vector2(...YAKIN) }, gunesDuz: { value: duz },
    gunesYon: { value: isik.gunesYon }, gunesRenk: { value: isik.gunesIsik }, gokRenk: { value: isik.gokRenk.clone().multiplyScalar(1.35) },   // gök payı + çevredeki yaprak ve yerden seken ışık
    golgeK: golgeler.koy.u.koyGolge, golgeKMat: golgeler.koy.u.koyGolgeMat, golgeKAyar: golgeler.koy.u.koyGolgeAyar,
    golgeM: golgeler.mezra.u.koyGolge, golgeMMat: golgeler.mezra.u.koyGolgeMat, golgeMAyar: golgeler.mezra.u.koyGolgeAyar,
    sisUfuk: ortak.sisUfuk, sisAyar: ortak.sisAyar, ...alcakU, ...esintiU, ...(cevre.bulut ? bulutU : {}), ...(gece.acik ? gece.u : {}),
  };
  const sis = () => THREE.UniformsUtils.merge([THREE.UniformsLib.fog]);
  // yakın: gerçek örgü
  const yakinYap = (tacYari) => new THREE.ShaderMaterial({
    name: 'Ağaç', fog: true, side: THREE.DoubleSide, alphaToCoverage: aa,
    uniforms: Object.assign(sis(), paylasilan, { demet: { value: demet }, tacYari: { value: tacYari } }),
    vertexShader: /* glsl */`
      attribute vec4 hacimN; attribute vec4 kartN; attribute vec4 isikB; attribute vec4 renkB;
      uniform float tacYari;
      varying vec2 vUv; varying vec3 vRenk; varying vec2 vIsik; varying vec2 vKenar; varying float vKalan;
      #include <common>
      #include <fog_pars_vertex>
      ${YERLESIM()} ${YAPRAK_ISIK} ${G.tanim} ${kar.acik ? KAR_GLSL + KAR_YAPRAK + 'varying float vKar;' : ''}
      void main() {
        vec3 d = yer.xyz + dunyayaYon( position * vec3( yer.w, hal.w, yer.w ) );
        float uz = distance( cameraPosition.xz, yer.xz ) + abs( hal.z ) - 1.0;
        float g = zaman * 2.3 + dot( position, vec3( 1.9, 1.1, 2.3 ) ) + yer.x;
        d += ruzgar( position.y * hal.w ) + vec3( sin( g ), 0.6 * sin( g * 1.31 + 2.0 ), cos( g * 0.87 ) ) * 0.014 * hacimN.w;
        vec3 N = dunyayaYon( normalize( hacimN.xyz ) ), V = normalize( cameraPosition - d );
        float yaprak = step( 0.5, kartN.w ), bin = mod( ton.w, 4.0 );
        float S = bin < 0.5 ? isikB.x : ( bin < 1.5 ? isikB.y : isikB.z );
        float dis = yerlesimGolgesi( d, tacYari * yer.w ) * ${kar.acik ? 'mix( 0.72, 1.0,' : 'mix( 0.24, 1.0,'} smoothstep( - 2.0, 1.2, d.y - ton.z ) );
        vIsik = vec2( yaprakGunesi( S, N, gunesYon, V, yaprak ) * dis, yaprakGogu( isikB.w, N ) );
        vKenar = vec2( yaprak > 0.5 ? dot( dunyayaYon( kartN.xyz ), V ) : 1.0, yaprak );
        vRenk = renkB.rgb * 1.5 * mix( vec3( ton.x ), agacTonu(), yaprak );
        vUv = uv;${kar.acik ? `
        vKar = yaprak > 0.5 && ( uv.x < 0.5 && uv.y > 0.5 ) == false ? dalKiragi( N ) : agacKari( N, d, yaprak );` : ''}${gece.acik ? '\n        vLamba = lambaIsigi( d, N, 0.45 ) * ( 0.35 + 0.65 * isikB.w );' : ''}
        vec4 mvPosition = viewMatrix * vec4( d, 1.0 );
        // karta geçerken ağaç saydamlaşmaz (göğün önünde hayalet gibi durur); önce gövde ve dallar
        // (kartın resminde de var; yapraksız kalmış dal görünmesin), sonra yaprak demetleri tek tek eksilir
        float sira = yaprak > 0.5 ? fract( sin( dot( kartN.xyz, vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 ) : 0.12;
        vKalan = 1.0 - smoothstep( sira * 0.84, sira * 0.84 + 0.16, smoothstep( 0.40, 1.0, ( uz - gecis.x ) / ( gecis.y - gecis.x ) ) );
        gl_Position = projectionMatrix * mvPosition;
        if ( vKalan <= 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D demet; uniform vec3 gunesRenk; uniform vec3 gokRenk;
      varying vec2 vUv; varying vec3 vRenk; varying vec2 vIsik; varying vec2 vKenar; varying float vKalan; ${G.oku}${kar.acik ? ' varying float vKar;' : ''}
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        vec4 t = texture2D( demet, vUv );${kar.acik ? ' vec3 govdeR = mix( t.rgb * vRenk, vec3( 0.80, 0.835, 0.885 ), clamp( vKar, 0.0, 1.0 ) );' : ''}
        float a = clamp( ( t.a - 0.5 ) / max( fwidth( t.a ), 0.02 ) + 0.5, 0.0, 1.0 ) * vKalan;
        if ( vKenar.y > 0.5 ) {                       // göze yandan bakan kart ince bir çizgi gibi görünmesin: sürgün sürgün eksilir
          float sira = fract( sin( dot( floor( vUv * vec2( 85.0, 43.0 ) ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 ) * 0.8;
          a *= smoothstep( sira, sira + 0.2, smoothstep( 0.10, 0.27, abs( vKenar.x ) ) );
        }
        if ( a < ${ESIK} ) discard;
        gl_FragColor = vec4( ${kar.acik ? 'govdeR' : 't.rgb * vRenk'} * ( gunesRenk * vIsik.x + gokRenk * vIsik.y${G.ekle} ), a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  // uzak: kalıbın sekiz yönden çizilmiş resmi. Ayna kamerası suyun altındadır (cameraPosition.y < 0): orada yakın ağaç da karttır.
  const kart = new THREE.ShaderMaterial({
    name: 'AğaçKart', fog: true, side: THREE.DoubleSide, alphaToCoverage: aa,
    uniforms: Object.assign(sis(), paylasilan, { kartRenk: { value: kartRenk }, kartIsik: { value: kartIsik }, sinir: { value: sinir } }),
    vertexShader: /* glsl */`
      uniform vec4 sinir[ ${KALIPLAR.length} ];   // kalıp: yarı en, alt, üst, taç yarıçapı
      varying vec2 vUv; varying vec3 vRenk; varying vec3 vHucre; varying vec4 vBin; varying vec3 vGolge; varying float vGecis;
      #include <common>
      #include <fog_pars_vertex>
      ${YERLESIM()} ${G.tanim}
      void main() {
        vec2 c = cameraPosition.xz - yer.xz; float uz = max( length( c ), 0.01 ); c /= uz;
        vGecis = cameraPosition.y < 0.0 ? 1.0 : clamp( ( uz + abs( hal.z ) - 1.0 - gecis.x ) / ( gecis.y - gecis.x ), 0.0, 1.0 );
        float bin = mod( ton.w, 4.0 ), kalip = floor( ton.w / 4.0 + 0.01 );
        vec4 sn = sinir[ int( kalip ) ];
        float y = mix( sn.y, sn.z, position.y ) * hal.w;
        vec3 sag = vec3( c.y, 0.0, - c.x );
        vec3 d = yer.xyz + sag * ( position.x * sn.x * yer.w ) + vec3( 0.0, y, 0.0 );
        d += ruzgar( max( y, 0.0 ) );
        // hangi yönden bakılıyor (kalıbın kendi çerçevesinde)
        vec2 a = aynala( c ); a = vec2( hal.x * a.x - hal.y * a.y, hal.y * a.x + hal.x * a.y );
        float f = atan( a.y, a.x ) * ${(YON / T2).toFixed(6)} + ${YON}.0, k = floor( f );
        vHucre = vec3( mod( k, ${YON}.0 ), mod( k + 1.0, ${YON}.0 ), smoothstep( 0.40, 0.60, f - k ) );
        vBin = vec4( bin < 0.5 ? 1.0 : 0.0, bin > 0.5 && bin < 1.5 ? 1.0 : 0.0, bin > 1.5 ? 1.0 : 0.0, kalip );
        vUv = vec2( hal.z < 0.0 ? 0.5 - 0.5 * position.x : 0.5 + 0.5 * position.x, position.y );
        vRenk = agacTonu();
        vec3 og = yer.xyz + vec3( 0.0, mix( 0.12, 0.88, position.y ) * sn.z * hal.w, 0.0 );
        vGolge = vec3( yerlesimGolgesi( og, sn.w * yer.w ), d.y - ton.z, 0.0 );
${gece.acik ? '        vLamba = lambaIsigi( d, vec3( c.x, 0.0, c.y ), 0.45 ) * 0.75;\n' : ''}        vec4 mvPosition = viewMatrix * vec4( d, 1.0 );
        gl_Position = projectionMatrix * mvPosition;
        if ( vGecis <= 0.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );   // yakında: örgüsü çiziliyor
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D kartRenk; uniform sampler2D kartIsik; uniform vec3 gunesRenk; uniform vec3 gokRenk;
      varying vec2 vUv; varying vec3 vRenk; varying vec3 vHucre; varying vec4 vBin; varying vec3 vGolge; varying float vGecis; ${G.oku}
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        const vec2 OL = vec2( ${(1 / YON).toFixed(6)}, ${(1 / KALIPLAR.length).toFixed(6)} );
        vec2 e = clamp( vUv, 0.006, 0.994 ), dx = dFdx( vUv ) * OL, dy = dFdy( vUv ) * OL;
        vec2 u0 = ( vec2( vHucre.x, vBin.w ) + e ) * OL, u1 = ( vec2( vHucre.y, vBin.w ) + e ) * OL, uv = vHucre.z < 0.5 ? u0 : u1;
        vec4 r = textureGrad( kartRenk, uv, dx, dy ), g = textureGrad( kartIsik, uv, dx, dy );
        if ( vHucre.z > 0.0 && vHucre.z < 1.0 ) {   // iki yönün arasında: resimler birbirine karışır
          float m = vHucre.z < 0.5 ? vHucre.z : 1.0 - vHucre.z; uv = vHucre.z < 0.5 ? u1 : u0;
          r = mix( r, textureGrad( kartRenk, uv, dx, dy ), m ); g = mix( g, textureGrad( kartIsik, uv, dx, dy ), m );
        }
        float kat = max( 0.0, 0.5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) * ${(YON * hucre()) ** 2}.0 ) );
        float a = r.a * ( 1.0 + 0.16 * kat );   // küçüldükçe seyrelmesin
        ${kar.acik ? 'a = kat < 0.6 ? ( a - 0.42 ) / max( fwidth( a ), 0.12 ) + 0.5 : clamp( a * ( 1.05 + 0.22 * kat ), 0.0, 1.0 );' : 'a = ( a - 0.5 ) / max( fwidth( a ), 0.04 ) + 0.5;'}
        a = min( a, 1.0 );
        if ( vGecis < 0.6 ) {                         // örgünün arkasında yaprak öbeği öbeği belirir
          float sira = fract( sin( dot( floor( vUv * 23.0 ), vec2( 127.1, 311.7 ) ) ) * 43758.5453 ) * 0.82;
          a *= smoothstep( sira, sira + 0.18, vGecis / 0.6 );
        }
        if ( a < ( cameraPosition.y < 0.0 ? ${kar.acik ? 'mix( 0.22, 0.62, fract( sin( dot( floor( gl_FragCoord.xy ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) )' : '0.5'} : ${ESIK} ) || r.a < 0.02 ) discard;
        g /= r.a;
        vec3 alb = r.rgb / r.a; alb = alb * alb * ${genis() ? '1.0' : '0.25'} * vRenk;
        float gunes = dot( g.rgb, vBin.xyz ) * 1.6 * vGolge.x * mix( ${kar.acik ? '0.72' : '0.24'}, 1.0, smoothstep( - 2.0, 1.2, vGolge.y ) );
        gl_FragColor = vec4( alb * ( gunesRenk * gunes + gokRenk * g.a${G.ekle} ), a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return { yakinYap, kart, zaman: paylasilan.zaman, gecis: paylasilan.gecis.value };
}

// Kart atlasları: bütün kalıplar, sekiz yönden, tek çizimde. Renk (karekökü, saydamlıkla çarpılı) ve ışık (üç dönüş için güneş + gök payı).
function kartAtlasi(renderer, kaliplar, demet, gunesYerel) {
  const en = YON * hucre(), boy = kaliplar.length * hucre();
  const hedefAc = () => { const h = new THREE.WebGLRenderTarget(en, boy, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true }); h.texture.anisotropy = kar.acik ? 1 : 2; return h; };
  const renk = hedefAc(), isikH = hedefAc(), sahne = new THREE.Scene(), kam = new THREE.Camera();
  const m = new THREE.ShaderMaterial({
    name: 'KartBoya', side: THREE.DoubleSide, uniforms: { demet: { value: demet }, cikis: { value: 0 }, gunesYerel: { value: gunesYerel.flat() } },
    vertexShader: /* glsl */`
      attribute vec4 hacimN; attribute vec4 kartN; attribute vec4 isikB; attribute vec4 renkB; attribute vec2 hucre; attribute vec3 kutu;
      uniform vec3 gunesYerel[ ${3 * KALIPLAR.length} ];
      varying vec2 vUv; varying vec3 vRenk; varying vec4 vIsik; varying vec2 vKenar;
      ${YAPRAK_ISIK} ${kar.acik ? KAR_GLSL + KAR_YAPRAK + 'varying float vKar;' : ''}
      void main() {
        float f = hucre.x * ${(T2 / YON).toFixed(6)}; vec3 c = vec3( cos( f ), 0.0, sin( f ) ), sag = vec3( c.z, 0.0, - c.x );
        vec2 p = vec2( dot( position, sag ) / kutu.x * 0.5 + 0.5, ( position.y - kutu.y ) / ( kutu.z - kutu.y ) );
        p = ( hucre + clamp( p, 0.0, 1.0 ) ) / vec2( ${YON}.0, ${KALIPLAR.length}.0 );
        gl_Position = vec4( p * 2.0 - 1.0, - dot( position, c ) / ( kutu.x * 1.6 ), 1.0 );
        vec3 N = normalize( hacimN.xyz ); float yaprak = step( 0.5, kartN.w ); int q = int( hucre.y ) * 3;
        vIsik = vec4( yaprakGunesi( isikB.x, N, gunesYerel[ q ], c, yaprak ), yaprakGunesi( isikB.y, N, gunesYerel[ q + 1 ], c, yaprak ), yaprakGunesi( isikB.z, N, gunesYerel[ q + 2 ], c, yaprak ), yaprakGogu( isikB.w, N ) );
        vKenar = vec2( dot( kartN.xyz, c ), yaprak ); vRenk = renkB.rgb * 1.5; vUv = uv;${kar.acik ? ' vKar = yaprak > 0.5 && ( uv.x < 0.5 && uv.y > 0.5 ) == false ? dalKiragi( N ) : agacKari( N, position, yaprak );' : ''}
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D demet; uniform float cikis;
      varying vec2 vUv; varying vec3 vRenk; varying vec4 vIsik; varying vec2 vKenar;${kar.acik ? ' varying float vKar;' : ''}
      void main() {
        vec4 t = texture2D( demet, vUv );
        if ( t.a * mix( 1.0, smoothstep( 0.10, 0.40, abs( vKenar.x ) ), step( 0.5, vKenar.y ) ) < 0.5 ) discard;
        ${kar.acik ? 'vec3 rk = mix( t.rgb * vRenk, vec3( 0.80, 0.835, 0.885 ), clamp( vKar, 0.0, 1.0 ) ); float al = min( 1.0, t.a * 1.4 );' : ''}gl_FragColor = cikis < 0.5 ? vec4( sqrt( clamp( ${kar.acik ? 'rk' : genis() ? 't.rgb * vRenk' : 't.rgb * vRenk * 4.0'}, 0.0, 1.0 ) ), 1.0 ) : vec4( vIsik.xyz / 1.6, vIsik.w );
      }`,
  });
  const gecici = [];
  kaliplar.forEach((K, s) => {
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(K.dizin); for (const ad in K.oz) g.setAttribute(ad, K.oz[ad]);
    const h = new Float32Array(YON * 2), k = new Float32Array(YON * 3);
    for (let i = 0; i < YON; i++) { h[i * 2] = i; h[i * 2 + 1] = s; k[i * 3] = K.sinir.W; k[i * 3 + 1] = K.sinir.y0; k[i * 3 + 2] = K.sinir.y1; }
    g.setAttribute('hucre', new THREE.InstancedBufferAttribute(h, 2)); g.setAttribute('kutu', new THREE.InstancedBufferAttribute(k, 3)); g.instanceCount = YON;
    const ag = new THREE.Mesh(g, m); ag.frustumCulled = false; sahne.add(ag); gecici.push(g);
  });
  const eskiHedef = renderer.getRenderTarget(), eskiRenk = renderer.getClearColor(new THREE.Color()), eskiSaydam = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 0);
  for (const [h, c] of [[renk, 0], [isikH, 1]]) { m.uniforms.cikis.value = c; renderer.setRenderTarget(h); renderer.clear(); renderer.render(sahne, kam); }
  renderer.setRenderTarget(eskiHedef); renderer.setClearColor(eskiRenk, eskiSaydam);
  m.dispose();
  return { renk: renk.texture, isik: isikH.texture, hedefler: [renk, isikH] };
}

// ---------------------------------------------------------------- yerleşim ----

// Ekranda çizilen yer: kıyı şeridi seyrek satırlarla (kiyi.js SATIR), ötesi kutupsal ağla (arazi.js araziOr) örülür; ikisi de
// hesaplanan yükseklikten yer yer bir metreyi aşan farkla geçer. Ağaç, gözün gördüğü yüzeye oturur. AG: ana.js'in araziyi ördüğü ölçüler.
const SATIR = SERIT_SATIR.filter((d) => d > 2);
function cizilenZemin(gol, kiyi, AG) {
  const g = Math.pow(AG.rSon / AG.r0, 1 / (AG.NR - 1)), lng = Math.log(g), bellek = new Map(), uz = gol.kiyiDunya;
  const kose = (i, j) => {
    const k = i * AG.NA + j; let h = bellek.get(k);
    if (h === undefined) { const r = AG.r0 * Math.pow(g, i), a = j / AG.NA * T2, x = r * Math.cos(a), z = r * Math.sin(a); h = gol.yukseklik(x, z, Math.max(r * (g - 1), r * T2 / AG.NA)); if (r > 200 && r < 1100 && h > -14) h -= 7 * kiyi.ortuk(x, z); bellek.set(k, h); }
    return h;
  };
  const kaba = (x, z) => {
    const fi = Math.log(Math.hypot(x, z) / AG.r0) / lng, fj = (Math.atan2(z, x) / T2 + 1) * AG.NA, i = Math.floor(fi), t = fi - i, u = fj - Math.floor(fj), j = Math.floor(fj) % AG.NA, j2 = (j + 1) % AG.NA, b = kose(i, j2), c = kose(i + 1, j);
    if (t + u < 1) { const a = kose(i, j); return a + (b - a) * u + (c - a) * t; }
    const d = kose(i + 1, j2); return d + (c - d) * (1 - u) + (b - d) * (1 - t);
  };
  const seritte = (x, z, d) => {
    let r = 1; while (r < SATIR.length - 1 && SATIR[r] < d) r++;
    const e = 1.5, gx = uz(x + e, z) - uz(x - e, z), gz = uz(x, z + e) - uz(x, z - e), l = (gx * gx + gz * gz) / (2 * e), yuk = (d1) => kiyi.zemin(x + gx / l * (d1 - d), z + gz / l * (d1 - d));
    return karis(yuk(SATIR[r - 1]), yuk(SATIR[r]) - (r === SATIR.length - 1 ? ETEK : 0), kis((d - SATIR[r - 1]) / (SATIR[r] - SATIR[r - 1]), 0, 1));
  };
  // şeridin iki ucunda hangi yüzeyin üstte kaldığı kestirilemez: alçak olanı alınır, ağaç havada kalmaz
  return (x, z, s, d) => {
    if (d >= D_IC || Math.abs(s) > S_UC + 15) return kaba(x, z);
    if (Math.abs(s) > S_UC - 16) return Math.min(seritte(x, z, d), kaba(x, z));
    return Math.max(seritte(x, z, d), d > 150 || Math.abs(s) > S_UC - 60 ? kaba(x, z) : -1e9);
  };
}

const rihtimda = (s, d, pay = 4) => RIHTIM.find((R) => s > R.s0 - pay && s < R.s1 + pay && d < R.arka + 0.8) || null;

// Bütün ağaçlar: { x, y, z, s, d, k: kalıp, o: yatay ölçek, oy: düşey ölçek, p: parlaklık, w: sıcaklık, bolge }
function agaclariDik({ gol, kiyi, dikim, bosMu, yariCap, araziAg }) {
  const A = [], r = rastgele(60606), cizilen = cizilenZemin(gol, kiyi, araziAg), zeminK = (x, z, s, d) => cizilen(x, z, s, d) - 0.08 - 0.0008 * Math.max(0, d);   // hafif gömülü
  const koyde = (s) => yumusak(232, 186, Math.abs(s)), mezrada = (s, d) => yumusak(-452, -434, s) * yumusak(-328, -346, s) * yumusak(92, 66, d);
  const ekle = (x, y, z, s, d, k, boy, en = 1, ek = {}) => {
    const oy = boy / K_BOY[KALIPLAR[k]];
    A.push({ x, y, z, s, d, k, o: oy * en, oy, p: 0.76 + 0.40 * r(), w: (r() - 0.68) * 1.1, bolge: null, ...ek });
  };
  const bas = A.length;
  // 1) istenen ağaçlar (rıhtım boyu, meydan, bahçeler)
  // Taç, çevresindeki duvarlara girmeyecek kadar daraltılır (budanmış gibi). Rıhtım boyu tek türdür: sıra ağaç, kestane.
  for (const q of dikim || []) {
    const y1 = kiyi.sBul(q.x, q.z), s = y1 ? y1.s : 0, d = gol.kiyiDunya(q.x, q.z), R = rihtimda(s, d, 0), zar = r();
    let k = q.tur === 'servi' ? 5 : q.tur === 'cali' ? (zar < 0.5 ? 6 : 7) : R ? 0 : (q.boy || 8) < 5 ? 3 : [0, 1, 2, 0][Math.floor(zar * 4)];
    let boy = (q.boy || (k === 5 ? 10 : k > 5 ? 1.6 : 8)) * (0.94 + 0.12 * r()), en = k === 5 ? 0.9 + 0.35 * r() : 0.95 + 0.12 * r(), bos = 0;
    while (bos < 7 && bosMu(q.x, q.z, bos + 0.25)) bos += 0.25;
    bos = Math.max(0.5, bos + 0.15); if (R) bos = Math.min(bos, 3.3);                       // rıhtımda balkonlara da yer kalsın
    const yari = () => yariCap[k] * boy / K_BOY[KALIPLAR[k]];
    if (k === 2 && yari() * 0.72 > bos) k = 1;
    en = Math.min(en, Math.max(0.70, bos / yari())); if (yari() * en > bos) boy *= Math.max(0.6, bos / (yari() * en));
    ekle(q.x, q.y !== undefined ? q.y - 0.05 : R ? R.ust - 0.05 : zeminK(q.x, q.z, s, d), q.z, s, d, k, boy, en, { istenen: true, p: 1.0 + 0.2 * r(), w: 0.05 + 0.4 * (r() - 0.4) });
  }
  const istenenler = A.slice(bas), yakinIstenen = (x, z, u) => istenenler.some((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < u * u);
  // 2) orman: dünya düzleminde titretilmiş ızgara
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let s = -S_ORMAN; s <= S_ORMAN; s += 10) { const [x, z] = kiyi.cizgi(s); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const ad = 6.5;
  for (let j = Math.floor((z0 - D_ORMAN) / ad); j * ad < z1 + D_ORMAN; j++) for (let i = Math.floor((x0 - D_ORMAN) / ad); i * ad < x1 + D_ORMAN; i++) {
    const x = (i + 0.5 + (r() - 0.5) * 0.86) * ad, z = (j + 0.5 + (r() - 0.5) * 0.86) * ad, zar = r(), tur = r(), boyZ = r();
    const d = gol.kiyiDunya(x, z); if (d < 5.5 || d > D_ORMAN) continue;
    const q = kiyi.sBul(x, z); if (!q || Math.abs(q.s) > S_ORMAN) continue;
    const s = q.s, kb = koyde(s), mb = mezrada(s, d), acikYer = Math.max(kb, mb);
    if (rihtimda(s, d)) continue;
    const n1 = fbm(x + 700, z - 300, 2, 46), n2 = fbm(x - 1200, z + 900, 2, 120);
    // ormanda küçük açıklıklar; yerleşimde öbek öbek bahçe ağacı; yukarı ve köyün iki ucuna doğru sıklaşır
    const yogun = karis(yumusak(-0.62, -0.30, n1), 0.10 + 0.24 * yumusak(0.05, 0.4, n1) + (0.30 * yumusak(120, 205, d) + 0.11 * yumusak(142, 172, Math.abs(s))) * kb, acikYer);
    if (zar > yogun * yumusak(D_ORMAN, 200, d) * yumusak(S_ORMAN, 570, Math.abs(s))) continue;
    const uygun = (k, boy, en = 1) => acikYer <= 0.02 || bosMu(x, z, 0.4 + 0.88 * yariCap[k] * en * boy / K_BOY[KALIPLAR[k]]);
    if (istenenler.length && acikYer > 0.02 && yakinIstenen(x, z, 5)) continue;
    const y = zeminK(x, z, s, d); if (y < 0.75) continue;
    if (acikYer > 0.5) {
      const k = tur < 0.17 ? 5 : tur < 0.52 ? 3 : tur < 0.66 ? 6 : Math.floor((tur - 0.66) / 0.34 * 2.999);
      const boy = k === 5 ? 7.5 + 7 * boyZ : k === 3 ? 3.6 + 2.2 * boyZ : k === 6 ? 1.6 + 1.6 * boyZ : 6 + 4.5 * boyZ;
      if (uygun(k, boy)) ekle(x, y, z, s, d, k, boy, k === 5 ? 0.85 + 0.4 * r() : 1.05);
    } else {
      // türler ormanda yer yer öbeklenir; kıyıda alçak, içeride yüksek
      const kiyida = yumusak(34, 6, d), t2 = tur + n2 * 0.9, k = t2 < 0.36 ? 0 : t2 < 0.70 ? 1 : 2, boy = (8.8 + 5.4 * boyZ) * (1 - 0.34 * kiyida);
      if (!uygun(k, boy, 1.1)) continue;
      if (d < 20 && boyZ < 0.16) { ekle(x, y, z, s, d, 6, 1.9 + 2.0 * r(), 1.2); continue; }
      if (r() < 0.018 + 0.05 * yumusak(320, 240, Math.abs(s))) { ekle(x, y, z, s, d, 5, 10 + 5 * boyZ); continue; }
      // ilkbahar: kıyıya yakın ormanda tek tük yabani kiraz (yeri rastgele diziden değil, konumundan)
      const kiraz = cevre.mevsim === 'ilkbahar' && d < 150 && Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1 < 0.085;
      ekle(x, y, z, s, d, kiraz ? 3 : k, kiraz ? boy * 0.72 : boy, 1.02 + 0.14 * r(), { p: (0.62 + 0.40 * r()) * (1 + 0.22 * n1), w: (r() - 0.78) * 1.0 + n2 * 0.5 });
      // ormanın önünde alt örtü: gövdelerin arasından arkadaki açık yer görünmesin
      if (d < 42 && r() < 0.36) { const a = r() * T2, ax = x + Math.cos(a) * 3, az = z + Math.sin(a) * 3, ay = zeminK(ax, az, s, gol.kiyiDunya(ax, az)); if (ay > 0.75 && (acikYer <= 0.02 || bosMu(ax, az, 2.2))) ekle(ax, ay, az, s, d, 6, 1.4 + 1.5 * r(), 1.35, { p: 0.55 + 0.25 * r() }); }
    }
  }
  // 3) kıyının ilk sırası: çalılar ve suya eğilen ağaçlar
  let sonEgik = -1e9;
  for (let s = -640; s < 640; s += 1.7 + 2.4 * r()) {
    const kb = Math.max(koyde(s) * 0.8, mezrada(s, 5) * 0.75), n = fbm(s + 50, 77, 2, 34), zar = r(), dz = r();
    if (rihtimda(s, 0, 5)) continue;
    const egik = s - sonEgik > 13 + 16 * dz && zar > 0.55 && kb < 0.4;
    if (!egik && (zar < kb || n < -0.42)) continue;
    const d = egik ? 3.6 + 1.6 * dz : 2.6 + 3.4 * dz * dz + 1.2 * r(), q = kiyi.nokta(s, d);
    if (kb > 0.02 && !bosMu(q.x, q.z, 1.5)) continue;
    const y = zeminK(q.x, q.z, s, d) - 0.03; if (y < 0.45) continue;
    if (egik) { sonEgik = s; ekle(q.x, y, q.z, s, d, 4, 5.8 + 2.6 * r(), 1, { suya: [-q.nx, -q.nz] }); }
    else ekle(q.x, y, q.z, s, d, r() < 0.45 ? 6 : 7, 1.1 + 1.5 * r() * (0.6 + 0.4 * dz), 1.1 + 0.4 * r());
  }
  // 4) öteki kıyılar: köyün şeridinin bittiği yerden gölün bütün çevresine, suya yakın bir ağaç kuşağı. Uzaklaştıkça kuşak
  // daralır, ağaçlar seyrelip irileşir (uzaktan yine dolu görünür). Göz başlangıç noktasının 2,7 km çevresine kadar gider.
  {
    const r4 = rastgele(71717), AD = 9.5, KUTU = 8, UZAK = 2700;
    for (let bj = Math.floor(-UZAK / (AD * KUTU)); bj * AD * KUTU < UZAK; bj++) for (let bi = Math.floor(-UZAK / (AD * KUTU)); bi * AD * KUTU < UZAK; bi++) {
      const db = gol.kiyiDunya((bi + 0.5) * AD * KUTU, (bj + 0.5) * AD * KUTU); if (db < -75 || db > 300) continue;      // kıyıdan uzak kutular atlanır
      for (let j = 0; j < KUTU; j++) for (let i = 0; i < KUTU; i++) {
        const x = (bi * KUTU + i + 0.5 + (r4() - 0.5) * 0.9) * AD, z = (bj * KUTU + j + 0.5 + (r4() - 0.5) * 0.9) * AD, zar = r4(), tur = r4(), boyZ = r4(), ek = r4(), u = Math.hypot(x, z);
        if (u > UZAK) continue;
        const d = gol.kiyiDunya(x, z); if (d < 3) continue;
        const q = kiyi.sBul(x, z), 
          // kıyı koordinatı ±700 m'de biter; ötesi uçtan uzaklıkla sürdürülür ki kuşak yumuşakça daralsın
          as = q ? Math.abs(q.s) + (Math.abs(q.s) >= S_ORMAN + 10 ? Math.sqrt(Math.max(0, q.uz * q.uz - d * d)) : 0) : 1e4, uc = yumusak(S_ORMAN + 200, S_ORMAN - 80, as);
        const kusak = karis(karis(135, 70, yumusak(900, 2300, u)), 300, uc); if (d > kusak) continue;
        const n1 = fbm(x + 700, z - 300, 2, 46), n2 = fbm(x - 1200, z + 900, 2, 120), n3 = fbm(x + 90, z + 40, 2, 330);
        const yogun = yumusak(-0.62, -0.28, n1) * (0.62 + 0.38 * yumusak(-0.45, 0.10, n3)) * yumusak(kusak, kusak * 0.55, d) * karis(1, 0.60, yumusak(1100, 2500, u)) * yumusak(S_ORMAN - 125, S_ORMAN, as);
        if (zar > yogun) continue;
        const s = q ? q.s : 1e4, y = zeminK(x, z, s, d); if (y < 0.7) continue;
        const iri = karis(1, 1.28, yumusak(900, 2300, u));
        if (d < 8 && tur < 0.45) { ekle(x, y, z, s, d, ek < 0.5 ? 6 : 7, 1.5 + 1.8 * boyZ, 1.3, { uzak: true }); continue; }
        if (ek < 0.03) { ekle(x, y, z, s, d, 5, 10 + 5 * boyZ, 1, { uzak: true }); continue; }
        const t2 = tur + n2 * 0.9, k = t2 < 0.36 ? 0 : t2 < 0.70 ? 1 : 2;
        ekle(x, y, z, s, d, k, (8.6 + 5.2 * boyZ) * (1 - 0.30 * yumusak(30, 6, d)) * iri, 1.05 + 0.18 * ek, { uzak: true, p: (0.62 + 0.40 * r4()) * (1 + 0.22 * n1), w: (r4() - 0.78) + n2 * 0.5 });
      }
    }
  }
  // yukarı çıktıkça arazinin boyanmış ormanının tonuna yaklaşır (kışın sarıya kaymaz: kar beyaz kalsın)
  for (const a of A) if (a.k < 3 && !a.istenen) { const u = yumusak(12, 190, a.d); a.p *= 1 + 0.24 * u; a.w = Math.min(a.w, 0.28) + (kar.acik ? 0 : 0.80 * u); }
  for (const a of A) a.bolge = a.d < 190 && Math.abs(a.s) < 172 ? 'koy' : a.s > -438 && a.s < -344 && a.d < 62 ? 'mezra' : null;
  return A;
}

// Ağacın önündeki (güneş yönündeki) ağaçların onu hangi yüksekliğe kadar gölgelediği
function komsuGolgesi(A, kaliplar, gunesYon) {
  const yat = Math.hypot(gunesYon.x, gunesYon.z), gx = gunesYon.x / yat, gz = gunesYon.z / yat, tan = gunesYon.y / yat, KUTU = 16, kova = new Map(), an = (x, z) => Math.floor(x / KUTU) * 4096 + Math.floor(z / KUTU);
  for (const a of A) { const k = an(a.x, a.z); if (!kova.has(k)) kova.set(k, []); kova.get(k).push(a); a.tepe = a.y + kaliplar[a.k].sinir.y1 * a.oy; a.yari = kaliplar[a.k].R * a.o; }
  for (const a of A) {
    a.gy = -1000; if (a.bolge) continue;             // yerleşimde gölge haritası var
    let en = -1000, iki = -1000; const gorulen = new Set();
    for (let t = 3; t < 62; t += KUTU * 0.6) for (const yan of [-6, 6]) {
      const k = an(a.x + gx * t - gz * yan, a.z + gz * t + gx * yan); if (gorulen.has(k)) continue; gorulen.add(k);
      for (const b of kova.get(k) || []) {
        if (b === a) continue; const dx = b.x - a.x, dz = b.z - a.z, u = dx * gx + dz * gz, v = Math.abs(dx * gz - dz * gx);
        if (u < 1.5) continue;
        const ort = yumusak(b.yari + a.yari * 0.7, b.yari * 0.35, v); if (ort <= 0) continue;
        const h = karis(a.y, b.tepe - 0.8 - u * tan, ort); if (h > en) { iki = en; en = h; } else if (h > iki) iki = h;
      }
    }
    a.gy = en > -999 ? karis(en, Math.max(iki, a.y), 0.35) : -1000;
  }
}

// ---------------------------------------------------------------- kuruluş ----

export async function agaclariKur({ gol, kiyi, golgeler, liste, renderer, isik, dikim, bosMu = () => true, araziAg }) {
  const kok = new THREE.Group(); kok.name = 'Ağaçlar';
  const demet = await demetAtlasi(liste);
  const L = isik.gunesYon, gYat = Math.hypot(L.x, L.z), gx = L.x / gYat, gz = L.z / gYat;
  const aynala = (x, z) => { const q = 2 * (-x * gz + z * gx); return [x + q * gz, z - q * gx]; };

  // Her kalıbın ışığı üç dönüş için hazırdır; ağaçlar bu dönüşlerden birine (ve güneş düzlemindeki aynasına) yakın döner
  const donus = KALIPLAR.map((ad, i) => [0, 1, 2].map((b) => i * 0.77 + b * T2 / 3));
  {
    let c = 0, s = 0; for (let q = 200; q < 600; q += 25) for (const yon of [1, -1]) { const n = kiyi.nokta(q * yon, 4); c += -n.nx; s += n.nz; }
    const a = Math.atan2(s, c); donus[4] = [a - 0.6, a, a + 0.6];
  }
  const yerelGunes = donus.map((D) => D.map((a) => new THREE.Vector3(Math.cos(a) * L.x - Math.sin(a) * L.z, L.y, Math.sin(a) * L.x + Math.cos(a) * L.z)));
  const kaliplar = KALIPLAR.map((ad, i) => kalipKur(ad).bitir(yerelGunes[i]));
  const atlas = kartAtlasi(renderer, kaliplar, demet, yerelGunes);

  // --- ağaçların yeri ve hâli ---
  const A = agaclariDik({ gol, kiyi, dikim, bosMu, araziAg, yariCap: kar.acik ? YAZ_R : kaliplar.map((K) => K.R) }), r = rastgele(8080);
  komsuGolgesi(A, kaliplar, L);
  for (const a of A) {
    let b = Math.floor(r() * 3), ay = r() < 0.5 ? 1 : -1, aci = donus[a.k][b] + (r() - 0.5) * 0.7;
    if (a.suya) {                                    // eğik ağaç suya döner; en yakın hazır ışık seçilir
      let en = 9;
      for (const m of [1, -1]) {
        const [wx, wz] = m > 0 ? a.suya : aynala(...a.suya), q = Math.atan2(-wz, wx) + (r() - 0.5) * 0.5;
        for (let i = 0; i < 3; i++) { const f = Math.abs(Math.atan2(Math.sin(q - donus[4][i]), Math.cos(q - donus[4][i]))); if (f < en) { en = f; b = i; ay = m; aci = q; } }
      }
    }
    // ormanın içindekiler ilk sıraların arkasında kaldığından karta daha erken geçer
    a.ek = a.bolge || a.istenen ? 0 : Math.min(14, 0.6 * Math.max(0, a.d - 12));
    a.oz = [a.x, a.y, a.z, a.o, Math.cos(aci), Math.sin(aci), ay * (1 + a.ek), a.oy, a.p, a.w, a.gy, b + 4 * a.k]; a.aci = aci; a.ay = ay;
  }
  // şeridin iki ucunda alçak yüzeye oturtulup derine gömülenler (cizilenZemin'e bakınız) dikilmez
  for (let i = A.length - 1; i >= 0; i--) { const a = A[i], u = Math.abs(a.s); if (u > S_UC - 17 && u < S_UC + 16 && a.d < D_IC && kiyi.zemin(a.x, a.z) - a.y > 1.2) A.splice(i, 1); }
  const sinir = kaliplar.map((K) => new THREE.Vector4(K.sinir.W, K.sinir.y0, K.sinir.y1, K.R));
  const mal = malzemeler({ isik, golgeler, demet, kartRenk: atlas.renk, kartIsik: atlas.isik, sinir, aa: renderer.getContext().getContextAttributes()?.antialias !== false });

  // --- yakın örgüler: kalıp başına tek çizim, yalnız asıl görüntüde ---
  const KAP = 110, yakinlar = kaliplar.map((K) => {
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(K.dizin); for (const ad in K.oz) g.setAttribute(ad, K.oz[ad]);
    for (const ad of ['yer', 'hal', 'ton']) { const q = new THREE.InstancedBufferAttribute(new Float32Array(KAP * 4), 4); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(ad, q); }
    g.instanceCount = 0;
    const ag = new THREE.Mesh(g, mal.yakinYap(K.R)); ag.frustumCulled = false; ag.visible = false; ag.layers.set(1); ag.renderOrder = -2; kok.add(ag);
    return { K, ag, g, liste: [] };
  });

  // --- kartlar: kıyı boyunca parçalar; parçanın içinde sudan içeri sıralı (göz hep suda: önden arkaya) ---
  // öteki kıyıların ağaçları başlangıç noktasına göre yönlerine ayrılır: bakılmayan yön çizilmesin
  const PARCA = 11, YON_UZAK = 14, kova = Array.from({ length: PARCA + YON_UZAK }, () => []);
  for (const a of A) if (a.uzak) kova[PARCA + (Math.floor((Math.atan2(a.z, a.x) / T2 + 1) * YON_UZAK) % YON_UZAK)].push(a); else kova[kis(Math.floor((a.s + S_ORMAN) / (2 * S_ORMAN) * PARCA), 0, PARCA - 1)].push(a);
  const kartlar = [];
  const kare = new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3);
  for (const l of kova) {
    if (!l.length) continue;
    l.sort((p, q) => p.d - q.d);
    const g = new THREE.InstancedBufferGeometry(); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('position', kare);
    ['yer', 'hal', 'ton'].forEach((ad, i) => { const v = new Float32Array(l.length * 4); l.forEach((a, j) => { for (let q = 0; q < 4; q++) v[j * 4 + q] = a.oz[i * 4 + q]; }); g.setAttribute(ad, new THREE.InstancedBufferAttribute(v, 4)); });
    g.instanceCount = l.length;
    const kutu = new THREE.Box3(), v = new THREE.Vector3();
    for (const a of l) { const w = kaliplar[a.k].sinir.W * a.o; kutu.expandByPoint(v.set(a.x - w, a.y - 0.5, a.z - w)); kutu.expandByPoint(v.set(a.x + w, a.tepe + 0.3, a.z + w)); }
    g.boundingBox = kutu; g.boundingSphere = kutu.getBoundingSphere(new THREE.Sphere());
    const ag = new THREE.Mesh(g, mal.kart); ag.renderOrder = -1; kok.add(ag); kartlar.push(ag);
  }

  // --- gölge: yerleşimdeki ağaçların güneşe dönük kartları; yalnız gölge haritasına çizilir ---
  const golgeAglari = { koy: [], mezra: [] };
  for (const [ad, katman] of [['koy', 2], ['mezra', 3]]) {
    const l = A.filter((a) => a.bolge === ad); if (!l.length) continue;
    const p = [], uv = [], dz = [];
    for (const a of l) {
      const S = kaliplar[a.k].sinir, c = Math.cos(a.aci), s = Math.sin(a.aci), lx = c * gx - s * gz, lz = s * gx + c * gz, k = ((Math.round(Math.atan2(lz, lx) / T2 * YON) % YON) + YON) % YON, bas0 = p.length / 3;
      for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
        p.push(a.x + gz * u * S.W * a.o, a.y + karis(S.y0, S.y1, v) * a.oy, a.z - gx * u * S.W * a.o);
        uv.push((k + kis(0.5 + 0.5 * u * a.ay, 0.006, 0.994)) / YON, (a.k + kis(v, 0.006, 0.994)) / KALIPLAR.length);
      }
      dz.push(bas0, bas0 + 1, bas0 + 2, bas0, bas0 + 2, bas0 + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(dz);
    const m = new THREE.MeshBasicMaterial({ map: atlas.renk, alphaTest: 0.45, side: THREE.DoubleSide, fog: false }), ag = new THREE.Mesh(g, m);
    ag.userData.golgeMalzeme = m; ag.layers.set(katman); kok.add(ag); golgeAglari[ad].push(ag);
  }

  // --- yakındakileri ayırma: göz 4 m'den çok yer değiştirince ya da belirgin dönünce ---
  const sayi = { agac: A.length, kartUcgen: A.length * 2, kalipUcgen: Object.fromEntries(KALIPLAR.map((ad, i) => [ad, kaliplar[i].ucgen])), yakin: 0, yakinUcgen: 0 };
  let sx = 1e9, sz = 1e9, sBak = 9, sDik = 0, sAci = 0;
  const PAY_M = 4.5, PAY_A = 0.16, enUz = YAKIN[1] + PAY_M;
  let simdi = 0, hedefU = 0;                  // örgünün bittiği uzaklık: hedefine birkaç karede kayar, sıçramaz
  const gecisKoy = (u) => { simdi = u; mal.gecis.set(u - PAY_M - (YAKIN[1] - YAKIN[0]), u - PAY_M); };
  const TAVAN = 26500, cevre = [];            // gözün çevresindeki (bütün yönlerde) örgü üçgeni; kartlarla birlikte ekranda 40 bini aşmasın
  function ayir(x, z, bak, yari, sicra) {
    for (const y of yakinlar) y.liste.length = 0;
    cevre.length = 0;
    for (const a of A) { const dx = a.x - x, dz = a.z - z, u2 = dx * dx + dz * dz; if (u2 < enUz * enUz) { a.uz = Math.sqrt(u2) + a.ek; if (a.uz < enUz) cevre.push(a); } }
    cevre.sort((p, q) => p.uz - q.uz);
    // sık ormanda geçiş uzaklığı kısalır ki üçgen sayısı tavanı aşmasın (bakılan yöne bağlı değil: dönerken değişmez)
    let top = 0, son = enUz, ust = enUz;
    for (const a of cevre) { top += kaliplar[a.k].ucgen; if (top > TAVAN && son === enUz) son = Math.max(26, a.uz); if (top > TAVAN * 1.07) { ust = Math.max(26, a.uz); break; } }
    hedefU = son; if (sicra) gecisKoy(son); else if (simdi > ust) gecisKoy(ust);
    son = Math.max(son, simdi);
    for (const a of cevre) {
      if (a.uz > son) break;
      const dx = a.x - x, dz = a.z - z, u = a.uz - a.ek, w = kaliplar[a.k].sinir.W * a.o + PAY_M;
      if (yari < 3 && u > w) { const f = Math.atan2(dz, dx) - bak, fark = Math.abs(Math.atan2(Math.sin(f), Math.cos(f))); if (fark > yari + PAY_A + Math.asin(w / u)) continue; }
      yakinlar[a.k].liste.push(a);
    }
    sayi.yakin = 0; sayi.yakinUcgen = 0;
    for (const y of yakinlar) {
      const l = y.liste, n = Math.min(KAP, l.length), { yer, hal, ton } = y.g.attributes;
      for (let i = 0; i < n; i++) for (let q = 0; q < 4; q++) { yer.array[i * 4 + q] = l[i].oz[q]; hal.array[i * 4 + q] = l[i].oz[4 + q]; ton.array[i * 4 + q] = l[i].oz[8 + q]; }
      if (n) for (const q of [yer, hal, ton]) { q.clearUpdateRanges(); q.addUpdateRange(0, n * 4); q.needsUpdate = true; }
      y.g.instanceCount = n; y.ag.visible = n > 0; sayi.yakin += n; sayi.yakinUcgen += n * y.K.ucgen;
    }
  }
  function guncelle(t, kameraYer, kamera) {
    mal.zaman.value = t;
    if (simdi !== hedefU) gecisKoy(Math.abs(hedefU - simdi) < 0.05 ? hedefU : simdi + (hedefU - simdi) * 0.06);
    const e = kamera.matrixWorld.elements, fx = -e[8], fz = -e[10], dik = Math.abs(e[9]) > 0.5 ? 1 : 0, bak = Math.atan2(fz, fx), yari = dik ? 4 : Math.atan(Math.tan(kamera.fov * Math.PI / 360) * kamera.aspect * 1.12);
    const dx = kameraYer.x - sx, dz = kameraYer.z - sz, da = Math.abs(Math.atan2(Math.sin(bak - sBak), Math.cos(bak - sBak)));
    if (dx * dx + dz * dz < 16 && da < PAY_A && dik === sDik && Math.abs(yari - sAci) < 0.02) return;
    sx = kameraYer.x; sz = kameraYer.z; sBak = bak; sDik = dik; sAci = yari;
    ayir(sx, sz, bak, yari, dx * dx + dz * dz > 900);
  }

  return { kok, golgeAglari, guncelle, sayi, kartlar, yariCap: kaliplar.map((K) => K.R), agacSay: A.length, atlas: { ...atlas, demet } };
}
