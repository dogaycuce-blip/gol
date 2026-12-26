// Köy ve mezra: evler, kilise, çan kulesi, dar sokaklar, yukarı çıkan yol, taş teraslar.
// Kıyıdan görülen cephelerde pencere, kapı, revak ve çatı galerisi gerçek boşluktur: duvar boşluğun çevresinden örülür,
// içine söve derinliği, doğrama ve panjur konur. Arkadaki evlerde pencere düz resimdir.
//
// Köşelere yazılan `ek` (dört sayı): x = göğü ne kadar gördüğü (söve içi, saçak altı koyulur); y = yerden yükseklik (nem ve kir);
// z ve w = üstten ve yandan düşen gölgenin sınırına uzaklık (metre, eksiyse gölgede). Yerleşimin gölge haritası 25 cm'den ince
// gölgeyi göremez; söve ve saçak gölgesi bu yüzden güneşin açısından hesaplanıp köşelere yazılır.
//
// Göz suyun bir metre üstündedir: yukarı bakan küçük yüzler (denizlik üstü, balkon döşemesi) hiç görünmez, örülmez.
// Evlerin arkası ise görünür: kıyı köyün iki yanında içeri kıvrılır, doğu ve kuzey koldan bakınca arka duvar ve arka çatı gerekir.
import * as THREE from 'three';
import { rastgele, kis } from './gurultu.js';
import { pusBagla, karli } from './hava.js';
import { RIHTIM } from './kiyi.js';
import { KOY_GOLGE_GLSL } from './arazi.js';
import { gece, kaynakEkle } from './isiklar.js';
import { kar as karAcik, KarAg, karMalzemesi, karDalga } from './kar.js';

// doku başına metre
const K_SIVA = 1 / 2.4, K_TAS = 1 / 2.2, K_DOSE = 1 / 2.0, K_KIREMIT = 1 / 4.8;
const PI = Math.PI;

// ---------------------------------------------------------------- renkler
const _c = new THREE.Color();
const R = (h) => { _c.set(h); return [_c.r, _c.g, _c.b]; };
const carp = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const kar = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const gri = (c) => { const l = 0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2]; return [l * 1.04, l, l * 0.92]; };
const BEYAZ = [1, 1, 1];
// güneş yemiş sıva renkleri
const SIVA = ['#d8b483', '#cf9f84', '#bd846a', '#dfcda8', '#d6b7a0', '#d8bf8c', '#d3cab8', '#b8b79f', '#c4966c', '#cebc92', '#b88f7e', '#c7ab86', '#ac7e65', '#d3ac90', '#c6a26a'].map(R);
const PANJUR = ['#5b7160', '#526456', '#7e8a78', '#7a6250', '#8a7d6c', '#69787f', '#70504a', '#646d5c'].map((h) => kar(R(h), gri(R(h)), 0.18));
const PJ_AILE = [0, 0, 0, 2, 2, 3, 4, 0];      // yeşiller, cevizler, mavimsi gri, bordo: komşu iki ev aynı aileden seçmez
const TAS_ACIK = R('#ded6c4'), TAS_GRI = R('#b9b3a5'), AHSAP = R('#a08a6e'), DEMIR = [0.05, 0.047, 0.043];

// ---------------------------------------------------------------- biriktiren ağ
let yanan = [0, 0];      // gece: o an örülen yüzün camı ne kadar aydınlık, ışığı ne kadar sıcak
class Yigin {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.ek = []; this.i = []; this.y = gece.acik ? [] : null; }
  get ucgen() { return this.i.length / 3; }
  // q: üç ya da dört nokta (dışarıdan bakınca saat yönünün tersine); e: tek bir ek ya da köşe başına ek
  yuz(q, uv, renk, e, nn) {
    const t = this.p.length / 3, a = q[0], b = q[1], c = q[2], d = q[3] || q[2], coklu = Array.isArray(e[0]);
    let nx, ny, nz;
    if (nn) [nx, ny, nz] = nn;
    else {
      const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = (q[3] ? d[0] : c[0]) - b[0], vy = (q[3] ? d[1] : c[1]) - b[1], vz = (q[3] ? d[2] : c[2]) - b[2];
      if (q[3]) { nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; }
      else { const wx = b[0] - a[0], wy = b[1] - a[1], wz = b[2] - a[2]; nx = wy * uz - wz * uy; ny = wz * ux - wx * uz; nz = wx * uy - wy * ux; }
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    }
    for (let k = 0; k < q.length; k++) {
      const s = q[k], w = coklu ? e[k] : e;
      this.p.push(s[0], s[1], s[2]); this.n.push(nx, ny, nz); this.uv.push(uv[k][0], uv[k][1]); this.c.push(renk[0], renk[1], renk[2]); this.ek.push(w[0], w[1], w[2], w[3]);
      if (this.y) this.y.push(yanan[0], yanan[1]);
    }
    this.i.push(t, t + 1, t + 2); if (q[3]) this.i.push(t, t + 2, t + 3);
  }
  bitir() {
    const g = new THREE.BufferGeometry(), f = (v, n) => new THREE.Float32BufferAttribute(v, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.uv, 2)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('ek', f(this.ek, 4)); if (this.y) g.setAttribute('yanan', f(this.y, 2));
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// Gece hangi pencere yanar: rastgele diziden değil, pencerenin yerinden (dizi oynarsa köy yeniden dağılır). Kimi ev karanlık, kimi uyanık.
const YANAR = { pencere: 0.34, pencerePerde: 0.62, pencereKahve: 0.42, pencereAcik: 0.10, balkonKapi: 0.44, kapi: 0.30, dukkan: 0.62, gul: 1, kilisePencere: 1, duzYesil: 0.36, duzKahve: 0.40, duzGri: 0.36, duzTas: 0.34 };
const karma = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
function yakan(ad, F, a, y) {
  const p = YANAR[ad]; if (!p) return [0, 0];
  if (p === 1) return [0.17, 0.1];                                       // kilise: içeride birkaç mum
  const ev = karma(Math.round(F.x), 3, Math.round(F.z)), z = karma(Math.round(F.x * 4 + a * 3), Math.round(y * 5), Math.round(F.z * 4));
  return z < p * (ev < 0.22 ? 0.12 : 0.45 + 1.05 * ev) ? [0.55 + 0.65 * karma(a, y, F.x), karma(y, F.z, a)] : [0, 0];
}

// ---------------------------------------------------------------- çizilen parçalar (atlas): doğrama, panjur, kapı, saçak altı…
const AT = 2048;
const HUCRE = {      // x, y, en, boy (piksel)
  pencere: [0, 0, 256, 512], pencerePerde: [256, 0, 256, 512], pencereKahve: [512, 0, 256, 512], pencereAcik: [768, 0, 256, 512],
  balkonKapi: [1024, 0, 256, 512], kapi: [1280, 0, 256, 512], kalasKapi: [1536, 0, 256, 512], panjur: [1792, 0, 256, 512],
  dukkan: [0, 512, 512, 512], kayikhane: [512, 512, 512, 512], gul: [1024, 512, 512, 512], kiliseKapi: [1536, 512, 512, 512],
  kilisePencere: [0, 1024, 256, 512], kalas: [256, 1024, 256, 512], kose: [512, 1024, 256, 512],
  duzYesil: [768, 1024, 256, 256], duzKahve: [1024, 1024, 256, 256], duzGri: [1280, 1024, 256, 256], kapaliYesil: [1536, 1024, 256, 256], kapaliKahve: [1792, 1024, 256, 256],
  duzTas: [768, 1280, 256, 256], golge: [1024, 1280, 256, 256], saat: [1280, 1280, 256, 256], tas: [1536, 1280, 256, 256], ahsap: [1792, 1280, 256, 256],
};
// Yatayda yinelenen şeritler: y, boy (piksel), 2048 pikselin kaç metre olduğu, şeridin yüksekliği (metre)
const BANT = { mertek: [1536, 96, 5.2], yan: [1632, 32, 5.2], ucu: [1664, 96, 4.84], korkuluk: [1760, 128, 4.0], tenteA: [1888, 48, 4.0], tenteB: [1936, 48, 4.0], cicek: [1984, 48, 2.6], metal: [2032, 16, 2.0] };
const hucre = (ad) => { const h = HUCRE[ad], p = 5; return [(h[0] + p) / AT, 1 - (h[1] + h[3] - p) / AT, (h[0] + h[2] - p) / AT, 1 - (h[1] + p) / AT]; };   // u0, v0 (alt), u1, v1 (üst)
const bant = (ad) => { const b = BANT[ad], p = Math.min(3, b[1] * 0.12); return { v0: 1 - (b[0] + b[1] - p) / AT, v1: 1 - (b[0] + p) / AT, k: 1 / b[2] }; };

// islemci: tuvali ekran kartı yerine işlemcide çizdirir (yalnız ilk çizim kaybolmuşsa)
function atlasCiz(renderer, islemci = false) {
  const c = document.createElement('canvas'); c.width = c.height = AT; const x = c.getContext('2d', islemci ? { willReadFrequently: true } : undefined);
  const cq = document.createElement('canvas'); cq.width = cq.height = AT / 2; const q = cq.getContext('2d', islemci ? { willReadFrequently: true } : undefined);   // pürüz: cam parlak, gerisi mat
  q.fillStyle = 'rgb(226,226,226)'; q.fillRect(0, 0, AT, AT); q.scale(0.5, 0.5);
  const r = rastgele(4217);
  const icinde = (h, ciz) => { for (const k of [x, q]) { k.save(); k.translate(h[0], h[1]); k.beginPath(); k.rect(0, 0, h[2], h[3]); k.clip(); } ciz(h[2], h[3]); x.restore(); q.restore(); };
  const dol = (renk, a, b, w, h) => { x.fillStyle = renk; x.fillRect(a, b, w, h); };
  const puruz = (p, a, b, w, h) => { const v = Math.round(p * 255); q.fillStyle = `rgb(${v},${v},${v})`; q.fillRect(a, b, w, h); };
  const golgeUst = (a, b, w, h, k) => { const g = x.createLinearGradient(0, b, 0, b + h); g.addColorStop(0, `rgba(0,0,0,${k})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(a, b, w, h); };
  // ahşap damarı ve yıpranma
  const damar = (a, b, w, h, dik, n, k = 0.10) => {
    for (let i = 0; i < n; i++) {
      x.fillStyle = r() < 0.55 ? `rgba(40,28,18,${k * r()})` : `rgba(255,246,228,${k * r()})`;
      if (dik) x.fillRect(a + r() * w, b + r() * h * 0.7, 1 + r() * 1.5, h * (0.15 + r() * 0.5)); else x.fillRect(a + r() * w * 0.7, b + r() * h, w * (0.15 + r() * 0.5), 1 + r() * 1.5);
    }
  };
  const benek = (a, b, w, h, n, k, boy = 3) => { for (let i = 0; i < n; i++) { x.fillStyle = r() < 0.5 ? `rgba(60,48,34,${k * r()})` : `rgba(255,250,238,${k * r()})`; x.beginPath(); x.ellipse(a + r() * w, b + r() * h, 0.5 + r() * boy, 0.5 + r() * boy, 0, 0, 7); x.fill(); } };
  const cam = (a, b, w, h, perde) => {
    const g = x.createLinearGradient(0, b, 0, b + h); g.addColorStop(0, '#232b2f'); g.addColorStop(0.6, '#161b1e'); g.addColorStop(1, '#1b1a18'); x.fillStyle = g; x.fillRect(a, b, w, h);
    if (perde) for (let i = 0; i < w; i += 5) { const k = 0.5 + 0.5 * Math.sin(i * 0.33 + r()); x.fillStyle = `rgba(${150 + 40 * k | 0},${143 + 38 * k | 0},${128 + 34 * k | 0},${perde})`; x.fillRect(a + i, b, 5, h); }
    golgeUst(a, b, w, Math.min(18, h * 0.3), 0.55);
    x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(a, b, 2, h);
    puruz(0.11, a, b, w, h);
  };
  // çerçeveli tahta: ışık alan üst/sol kenar, gölgeli alt/sağ kenar
  const cita = (renk, a, b, w, h) => { dol(renk, a, b, w, h); x.fillStyle = 'rgba(255,250,235,0.28)'; x.fillRect(a, b, w, 1.5); x.fillRect(a, b, 1.5, h); x.fillStyle = 'rgba(20,14,8,0.42)'; x.fillRect(a, b + h - 1.5, w, 1.5); x.fillRect(a + w - 1.5, b, 1.5, h); };

  const pencere = (W, H, { renk, perde = 0, satir = 3, acik = false, tabla = 0 }) => {
    dol(renk, 0, 0, W, H); damar(0, 0, W, H, true, 60, 0.14); puruz(0.7, 0, 0, W, H);
    const k = 15, orta = W / 2, alt = H - 16;
    x.fillStyle = 'rgba(20,14,8,0.55)'; x.fillRect(k - 2, 14, W - 2 * k + 4, alt - 12);
    for (const yan of [0, 1]) {
      const a0 = yan ? orta + 1 : k, a1 = yan ? W - k : orta - 1, w = a1 - a0;
      if (acik && yan) { dol('#0c0d0e', a0, 16, w, alt - 16); puruz(0.9, a0, 16, w, alt - 16); golgeUst(a0, 16, w, 60, 0.6); x.fillStyle = 'rgba(120,112,98,0.35)'; x.fillRect(a0 + 6, 40, 20, alt - 80); continue; }
      cita(renk, a0, 16, w, alt - 16); damar(a0, 16, w, alt - 16, true, 26, 0.16);
      const g = 13, camAlt = alt - g - tabla * (alt - 16), hh = (camAlt - (16 + g)) / satir;
      for (let s = 0; s < satir; s++) cam(a0 + g, 16 + g + s * hh + (s ? 3 : 0), w - 2 * g, hh - (s < satir - 1 ? 3 : 0), perde);
      if (tabla) { const ty = camAlt + 10, th = alt - g - ty; cita(renk, a0 + g - 2, ty, w - 2 * g + 4, th); x.fillStyle = 'rgba(20,14,8,0.22)'; x.fillRect(a0 + g + 8, ty + 10, w - 2 * g - 16, th - 20); }
    }
    x.fillStyle = 'rgba(20,14,8,0.6)'; x.fillRect(orta - 1, 16, 2, alt - 16);
    x.fillStyle = 'rgba(60,50,38,0.9)'; x.fillRect(orta - 7, H * 0.52, 4, 22);
    golgeUst(0, 0, W, 26, 0.45);
  };
  icinde(HUCRE.pencere, (w, h) => pencere(w, h, { renk: '#ddd5c3' }));
  icinde(HUCRE.pencerePerde, (w, h) => pencere(w, h, { renk: '#d8d0be', perde: 0.42 }));
  icinde(HUCRE.pencereKahve, (w, h) => pencere(w, h, { renk: '#7a6350', perde: 0.16 }));
  icinde(HUCRE.pencereAcik, (w, h) => pencere(w, h, { renk: '#d6cdba', acik: true }));
  icinde(HUCRE.balkonKapi, (w, h) => pencere(w, h, { renk: '#d5ccb9', perde: 0.22, satir: 3, tabla: 0.20 }));
  icinde(HUCRE.kapi, (w, h) => {
    dol('#5d4632', 0, 0, w, h); damar(0, 0, w, h, true, 160, 0.12);
    cam(18, 16, w - 36, 70); for (let i = 1; i < 4; i++) dol('#5d4632', 18 + (w - 36) * i / 4 - 3, 16, 6, 70);
    cita('#664d38', 12, 96, w / 2 - 13, h - 100); cita('#664d38', w / 2 + 1, 96, w / 2 - 13, h - 100); damar(12, 96, w - 24, h - 100, true, 120, 0.11);
    for (const a of [26, w / 2 + 15]) for (const [b, hh] of [[114, 120], [252, 70], [340, 150]]) { x.fillStyle = 'rgba(15,9,4,0.5)'; x.fillRect(a - 2, b - 2, 90, hh + 4); cita('#5a432f', a + 3, b + 4, 80, hh - 8); damar(a + 3, b + 4, 80, hh - 8, true, 22, 0.11); }
    x.fillStyle = '#1a120b'; x.fillRect(w / 2 - 1.5, 96, 3, h); x.fillStyle = '#8c7a50'; x.beginPath(); x.arc(w / 2 + 14, 300, 6, 0, 7); x.fill();
    golgeUst(0, 0, w, 40, 0.5); x.fillStyle = 'rgba(120,105,85,0.25)'; x.fillRect(0, h - 40, w, 40);
  });
  const kalaslar = (w, h, renk, n, koyu) => { for (let i = 0; i < n; i++) { const a = w * i / n, t = (r() - 0.5) * 0.24; dol(renk, a, 0, w / n + 1, h); x.fillStyle = t > 0 ? `rgba(255,240,215,${t})` : `rgba(20,12,6,${-t})`; x.fillRect(a, 0, w / n, h); x.fillStyle = `rgba(15,10,5,${koyu})`; x.fillRect(a, 0, 3, h); } damar(0, 0, w, h, true, 40 * n, 0.2); };
  icinde(HUCRE.kalasKapi, (w, h) => { kalaslar(w, h, '#79654f', 6, 0.7); for (const b of [70, 300, 440]) { cita('#6d5a46', 6, b, w - 12, 30); damar(6, b, w - 12, 30, false, 20, 0.2); } x.fillStyle = '#26211c'; x.fillRect(w - 40, 270, 10, 34); golgeUst(0, 0, w, 40, 0.5); });
  // panjur: açık gri çizilir, rengini köşe renginden alır
  icinde(HUCRE.panjur, (w, h) => {
    dol('#c9c9c9', 0, 0, w, h); damar(0, 0, w, h, true, 50, 0.12);
    const sk = 27, ust = 20;
    for (const [b0, b1] of [[ust, h * 0.47], [h * 0.47 + 22, h - 24]]) {
      dol('#3b3b3b', sk, b0, w - 2 * sk, b1 - b0);
      for (let b = b0 + 1; b < b1 - 6; b += 13.4) { const g = x.createLinearGradient(0, b, 0, b + 13); g.addColorStop(0, '#d2d2d2'); g.addColorStop(0.62, '#a9a9a9'); g.addColorStop(0.72, '#4a4a4a'); g.addColorStop(1, '#2d2d2d'); x.fillStyle = g; x.fillRect(sk, b, w - 2 * sk, 13); }
      x.fillStyle = 'rgba(0,0,0,0.4)'; x.fillRect(sk, b0, 4, b1 - b0); x.fillRect(sk, b0, w - 2 * sk, 4);
    }
    x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 3; x.strokeRect(1, 1, w - 2, h - 2);
    damar(0, 0, w, h, true, 40, 0.2); benek(0, 0, w, h, 90, 0.2, 2);
  });
  icinde(HUCRE.kalas, (w, h) => { kalaslar(w, h, '#bdbdbd', 4, 0.7); for (const b of [60, 390]) { dol('#a8a8a8', 6, b, w - 12, 44); x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(6, b + 42, w - 12, 5); damar(6, b, w - 12, 44, false, 20, 0.2); } });
  icinde(HUCRE.dukkan, (w, h) => {
    const t = '#5f5646'; dol(t, 0, 0, w, h); damar(0, 0, w, h, true, 120, 0.16);
    const ic = (a, b, ww, hh) => { cam(a, b, ww, hh); const g = x.createLinearGradient(0, b, 0, b + hh); g.addColorStop(0, 'rgba(96,74,44,0.55)'); g.addColorStop(1, 'rgba(40,32,24,0.25)'); x.fillStyle = g; x.fillRect(a, b, ww, hh); };
    // yelpaze pencere
    ic(14, 14, w - 28, 190); x.strokeStyle = t; x.lineWidth = 9; for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo(w / 2, 212); x.lineTo(w / 2 + 330 * Math.cos(PI * i / 6), 212 - 330 * Math.sin(PI * i / 6)); x.stroke(); }
    cita(t, 0, 200, w, 20);
    ic(20, 226, 128, 200); ic(w - 148, 226, 128, 200); ic(172, 226, 78, 220); ic(262, 226, 78, 220);
    // rafların ve tezgâhın belirsiz lekeleri
    for (const a of [20, w - 148]) for (const b of [286, 330, 374]) { x.fillStyle = 'rgba(120,96,64,0.30)'; x.fillRect(a, b, 128, 3); for (let q = a + 6; q < a + 118; q += 7 + r() * 13) { const hh = 8 + r() * 18, ww = 5 + r() * 9; x.fillStyle = `rgba(${105 + r() * 60 | 0},${88 + r() * 45 | 0},${62 + r() * 40 | 0},${0.16 + 0.18 * r()})`; x.beginPath(); x.ellipse(q, b - hh / 2, ww / 2, hh / 2, 0, 0, 7); x.fill(); } }
    for (const a of [20, w - 148]) { cita('#564d3f', a, 436, 128, 70); } cita('#564d3f', 170, 456, 82, 52); cita('#564d3f', 260, 456, 82, 52);
    x.fillStyle = 'rgba(10,6,3,0.7)'; x.fillRect(w / 2 - 1.5, 220, 3, h);
  });
  icinde(HUCRE.kayikhane, (w, h) => {
    kalaslar(w, h, '#75665280'.slice(0, 7), 12, 0.65);
    for (const b of [110, 300, 440]) { cita('#6a5b49', 8, b, w / 2 - 12, 34); cita('#6a5b49', w / 2 + 4, b, w / 2 - 12, 34); damar(8, b, w - 16, 34, false, 30, 0.2); }
    x.fillStyle = '#0f0b07'; x.fillRect(w / 2 - 3, 0, 6, h); x.fillStyle = '#2a2622'; for (const b of [120, 450]) { x.fillRect(8, b, 120, 9); x.fillRect(w - 128, b, 120, 9); } x.fillRect(w / 2 + 14, 330, 12, 40);
    const g = x.createLinearGradient(0, h - 130, 0, h); g.addColorStop(0, 'rgba(30,32,22,0)'); g.addColorStop(1, 'rgba(30,32,22,0.6)'); x.fillStyle = g; x.fillRect(0, h - 130, w, 130); golgeUst(0, 0, w, 120, 0.5);
  });
  icinde(HUCRE.gul, (w, h) => {
    cam(0, 0, w, h); const m = w / 2; x.strokeStyle = '#cfc5b0'; x.fillStyle = '#cfc5b0';
    const halka = (rr, l) => { x.lineWidth = l; x.beginPath(); x.arc(m, m, rr, 0, 7); x.stroke(); };
    halka(m - 8, 34); halka(66, 20); halka(26, 10);
    for (let i = 0; i < 10; i++) { const a = i * PI / 5; x.lineWidth = 15; x.beginPath(); x.moveTo(m + 70 * Math.cos(a), m + 70 * Math.sin(a)); x.lineTo(m + 172 * Math.cos(a), m + 172 * Math.sin(a)); x.stroke(); x.lineWidth = 13; x.beginPath(); x.arc(m + 186 * Math.cos(a + PI / 10), m + 186 * Math.sin(a + PI / 10), 46, 0, 7); x.stroke(); }
    benek(0, 0, w, h, 500, 0.12); golgeUst(0, 0, w, 120, 0.4);
  });
  icinde(HUCRE.kiliseKapi, (w, h) => {
    dol('#54402c', 0, 0, w, h); damar(0, 0, w, h, true, 260, 0.2);
    for (const yan of [0, 1]) for (let s = 0; s < 6; s++) for (let k = 0; k < 2; k++) { const a = 20 + yan * (w / 2 - 6) + k * 116, b = 18 + s * 82; x.fillStyle = 'rgba(12,7,3,0.55)'; x.fillRect(a, b, 104, 70); cita('#5f4933', a + 7, b + 7, 90, 56); cita('#523d2a', a + 22, b + 18, 60, 34); damar(a + 7, b + 7, 90, 56, true, 14, 0.2); }
    x.fillStyle = '#120c06'; x.fillRect(w / 2 - 3, 0, 6, h); golgeUst(0, 0, w, 70, 0.55); x.fillStyle = '#8c7a50'; x.beginPath(); x.arc(w / 2 + 24, 300, 8, 0, 7); x.fill();
  });
  icinde(HUCRE.kilisePencere, (w, h) => {
    dol('#cfc3a6', 0, 0, w, h); benek(0, 0, w, h, 300, 0.08); const m = w / 2;
    const yol = (p) => { x.beginPath(); x.moveTo(p, h - p * 0.7); x.lineTo(p, m); x.arc(m, m, m - p, PI, 0); x.lineTo(w - p, h - p * 0.7); x.closePath(); };
    x.fillStyle = '#d9d0bb'; yol(6); x.fill(); x.fillStyle = '#8f8470'; yol(30); x.fill(); x.fillStyle = '#1c2226'; yol(42); x.fill(); puruz(0.2, 50, 60, w - 100, h - 110);
    x.save(); yol(42); x.clip(); x.strokeStyle = 'rgba(120,116,104,0.75)'; x.lineWidth = 2.5; for (let i = -12; i < 24; i++) { x.beginPath(); x.moveTo(i * 26, 0); x.lineTo(i * 26 + 300, h); x.moveTo(i * 26, 0); x.lineTo(i * 26 - 300, h); x.stroke(); } golgeUst(0, 40, w, 110, 0.6); x.restore();
  });
  // köşe taşları: bir uzun bir kısa; kısa taşın yanı saydam
  icinde(HUCRE.kose, (w, h) => { x.clearRect(0, 0, w, h); dol('rgba(212,205,188,0.03)', 0, 0, w, h); for (let i = 0; i < 8; i++) { const ww = i % 2 ? 236 : 158, t = 205 + r() * 26 | 0; dol(`rgb(${t},${t - 7},${t - 24})`, 0, i * 64 + 2, ww, 60); x.fillStyle = 'rgba(255,255,245,0.25)'; x.fillRect(0, i * 64 + 2, ww, 3); x.fillStyle = 'rgba(60,48,32,0.34)'; x.fillRect(0, i * 64 + 59, ww, 3); x.fillRect(ww - 3, i * 64 + 2, 3, 60); benek(4, i * 64 + 6, ww - 8, 50, 40, 0.14, 4); } });
  // düz pencereler (arka sıralar): doğrama ve panjur hücrelerinden derlenir
  const kopya = (ad, a, b, w, h) => { const k = HUCRE[ad]; for (const [t, s] of [[x, 1], [q, 0.5]]) { t.save(); t.beginPath(); t.rect(a, b, w, h); t.clip(); t.drawImage(t === x ? c : cq, k[0] * s, k[1] * s, k[2] * s, k[3] * s, a, b, w, h); t.restore(); } };
  const boya = (renk, a, b, w, h) => { x.save(); x.globalCompositeOperation = 'multiply'; x.fillStyle = renk; x.fillRect(a, b, w, h); x.restore(); };
  const duz = (ad, renk, ic) => icinde(HUCRE[ad], (w, h) => { kopya('panjur', 0, 0, 66, h); kopya('panjur', w - 66, 0, 66, h); boya(renk, 0, 0, 66, h); boya(renk, w - 66, 0, 66, h); kopya(ic, 66, 0, w - 132, h); golgeUst(66, 0, w - 132, 40, 0.5); x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(66, 0, 7, h); x.fillRect(w - 71, 0, 5, h); dol('#c9c0ac', 58, h - 14, w - 116, 14); });
  duz('duzYesil', '#7f8c70', 'pencere'); duz('duzKahve', '#97795c', 'pencerePerde'); duz('duzGri', '#8f9a92', 'pencereKahve');
  const kapali = (ad, renk) => icinde(HUCRE[ad], (w, h) => { kopya('panjur', 0, 0, w / 2, h); kopya('panjur', w / 2, 0, w / 2, h); boya(renk, 0, 0, w, h); x.fillStyle = 'rgba(0,0,0,0.6)'; x.fillRect(w / 2 - 1.5, 0, 3, h); golgeUst(0, 0, w, 26, 0.5); });
  kapali('kapaliYesil', '#7f8c70'); kapali('kapaliKahve', '#97795c');
  icinde(HUCRE.duzTas, (w, h) => { dol('#bdb3a0', 0, 0, w, h); benek(0, 0, w, h, 300, 0.16, 4); kopya('pencereKahve', 34, 30, w - 68, h - 62); golgeUst(34, 30, w - 68, 44, 0.6); x.fillStyle = 'rgba(0,0,0,0.5)'; x.fillRect(34, 30, 7, h - 62); x.fillStyle = 'rgba(30,22,12,0.35)'; for (const b of [70, 130, 190]) { x.fillRect(0, b, 34, 2); x.fillRect(w - 34, b, 34, 2); } });
  icinde(HUCRE.golge, (w, h) => { x.clearRect(0, 0, w, h); dol('rgba(30,26,24,0.55)', 0, 0, w, h); });
  icinde(HUCRE.saat, (w, h) => {
    dol('#cbc0a8', 0, 0, w, h); benek(0, 0, w, h, 200, 0.1); const m = w / 2; x.fillStyle = '#8f8470'; x.beginPath(); x.arc(m, m, 122, 0, 7); x.fill(); x.fillStyle = '#e4dcc8'; x.beginPath(); x.arc(m, m, 110, 0, 7); x.fill();
    x.strokeStyle = '#38322a'; for (let i = 0; i < 12; i++) { const a = i * PI / 6; x.lineWidth = i % 3 ? 4 : 8; x.beginPath(); x.moveTo(m + 84 * Math.cos(a), m + 84 * Math.sin(a)); x.lineTo(m + 102 * Math.cos(a), m + 102 * Math.sin(a)); x.stroke(); }
    x.lineWidth = 9; x.beginPath(); x.moveTo(m, m); x.lineTo(m + 44, m + 26); x.stroke(); x.lineWidth = 6; x.beginPath(); x.moveTo(m, m); x.lineTo(m - 34, m - 76); x.stroke();
  });
  icinde(HUCRE.tas, (w, h) => { dol('#d6d6d6', 0, 0, w, h); benek(0, 0, w, h, 900, 0.13, 5); for (let i = 0; i < 8; i++) { x.fillStyle = `rgba(70,60,45,${0.05 + r() * 0.06})`; x.fillRect(r() * w, 0, 2 + r() * 8, h); } });
  icinde(HUCRE.ahsap, (w, h) => { dol('#cfcfcf', 0, 0, w, h); damar(0, 0, w, h, false, 420, 0.28); });
  // --- şeritler ---
  const serit = (ad, ciz) => { const b = BANT[ad]; icinde([0, b[0], AT, b[1]], ciz); };
  serit('mertek', (w, h) => {      // saçak altı: açık kahve tahta, aralıklı mertekler
    dol('#a08c70', 0, 0, w, h); for (let i = 0; i < 6; i++) { x.fillStyle = `rgba(${r() < 0.5 ? '40,30,20' : '250,238,214'},${0.05 + r() * 0.1})`; x.fillRect(0, i * h / 6, w, h / 6); x.fillStyle = 'rgba(35,26,16,0.5)'; x.fillRect(0, i * h / 6, w, 2); } damar(0, 0, w, h, false, 700, 0.16);
    for (let i = 0; i < 8; i++) { const a = i * 256 + 128; x.fillStyle = 'rgba(25,18,10,0.40)'; x.fillRect(a - 30, 0, 66, h); dol('#87725a', a - 18, 0, 36, h); damar(a - 18, 0, 36, h, true, 30, 0.2); }
  });
  serit('yan', (w, h) => {         // çatının yan kenarı: eğim boyunca birbirine binen kapak kiremitleri, altında harç
    const n = 13, p = w / n;
    for (let i = 0; i < n; i++) { const t = r() * 1.5 - 0.3, g = x.createLinearGradient(0, 0, 0, 24), k = (a) => `rgb(${(150 + 26 * t) * a | 0},${(116 + 22 * t) * a | 0},${(94 + 20 * t) * a | 0})`; g.addColorStop(0, k(1.12)); g.addColorStop(0.55, k(0.92)); g.addColorStop(1, k(0.5)); x.fillStyle = g; x.fillRect(i * p, 0, p + 1, 24); x.fillStyle = 'rgba(24,15,9,0.78)'; x.fillRect(i * p, 0, 15, 24); x.fillStyle = 'rgba(255,240,220,0.34)'; x.fillRect(i * p + 15, 1, 16, 15); }
    dol('#8b7c69', 0, 24, w, h - 24); benek(0, 0, w, h, 500, 0.16, 3); x.fillStyle = 'rgba(25,16,8,0.5)'; x.fillRect(0, 23, w, 2);
  });
  serit('ucu', (w, h) => {         // saçak kenarı: kapak kiremitlerinin uçları (çoğu harçla dolmuş), aralarında oluk kiremitleri, altta alın tahtası
    dol('#3f3027', 0, 0, w, h); const p = w / 22;
    for (let i = 0; i < 22; i++) {
      const a = (i + 0.5) * p, t = r(), y = 58 + (r() - 0.5) * 5, kr = (q) => `rgb(${(136 + 34 * t) * q | 0},${(103 + 26 * t) * q | 0},${(83 + 22 * t) * q | 0})`;
      x.fillStyle = kr(0.72); x.beginPath(); x.ellipse(a + p / 2, 40, p * 0.34, 19, 0, 0, PI); x.fill();
      const g = x.createLinearGradient(0, y - 48, 0, y); g.addColorStop(0, kr(1.08)); g.addColorStop(1, kr(0.80)); x.fillStyle = g; x.beginPath(); x.ellipse(a, y, p * 0.43, 48, 0, PI, 0); x.fill();
      x.fillStyle = r() < 0.68 ? `rgb(${112 + 20 * t | 0},${98 + 18 * t | 0},${82 + 16 * t | 0})` : '#33261f'; x.beginPath(); x.ellipse(a, y, p * 0.31, 34, 0, PI, 0); x.fill();
      const q = x.createLinearGradient(0, y - 34, 0, y - 8); q.addColorStop(0, 'rgba(20,13,8,0.62)'); q.addColorStop(1, 'rgba(20,13,8,0)'); x.fillStyle = q; x.beginPath(); x.ellipse(a, y, p * 0.31, 34, 0, PI, 0); x.fill();
    }
    benek(0, 0, w, 60, 400, 0.14, 3); dol('#75644f', 0, 62, w, h - 62); damar(0, 62, w, h - 62, false, 300, 0.2); x.fillStyle = 'rgba(15,9,4,0.5)'; x.fillRect(0, 60, w, 6);
  });
  serit('korkuluk', (w, h) => {    // ince demir korkuluk
    x.clearRect(0, 0, w, h); x.fillStyle = '#d8d8d8'; x.fillRect(0, 2, w, 8); x.fillRect(0, h - 18, w, 6); x.fillRect(0, 24, w, 4); const p = w / 36;
    for (let i = 0; i < 36; i++) { x.fillRect(i * p + p / 2 - 3.5, 4, 7, h - 18); x.strokeStyle = '#d8d8d8'; x.lineWidth = 4; if (i % 2) { x.beginPath(); x.ellipse(i * p + p / 2, 64, 13, 15, 0, 0, 7); x.stroke(); } }
  });
  const tente = (ad, renk) => serit(ad, (w, h) => { for (let i = 0; i < 24; i++) { dol(i % 2 ? '#d9cfb8' : renk, i * w / 24, 0, w / 24 + 1, h); } for (let i = 0; i < 160; i++) { x.fillStyle = `rgba(90,75,55,${0.10 * r()})`; x.fillRect(r() * w, 0, 3 + r() * 30, h); } });
  tente('tenteA', '#a9705c'); tente('tenteB', '#7f8d76');
  serit('cicek', (w, h) => {        // (şerit enine 788, boyuna 115 piksel/metre: yapraklar enine geniş çizilir)
    x.clearRect(0, 0, w, h); dol('rgba(66,78,44,0.03)', 0, 0, w, h);
    const boy = (a) => 0.24 + 0.13 * Math.sin(a * 6 * PI / w) + 0.09 * Math.sin(a * 22 * PI / w + 1) + 0.05 * Math.sin(a * 58 * PI / w + 2);      // üst çizgi düz değil
    for (let i = 0; i < 2300; i++) { const a = r() * w, u = Math.pow(r(), 0.85), y = h * (boy(a) + (1.04 - boy(a) - 0.20 * r()) * u), t = r() * (1.05 - 0.7 * u); x.fillStyle = `rgb(${38 + 62 * t | 0},${52 + 62 * t | 0},${30 + 30 * t | 0})`; x.beginPath(); x.ellipse(a, y, 10 + r() * 14, 1.6 + r() * 1.9, (r() - 0.5) * 0.12, 0, 7); x.fill(); }
    if (karAcik.acik) { x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(74,62,48,0.72)'; x.fillRect(0, 0, w, h); x.fillStyle = 'rgba(232,238,246,0.95)'; for (let a = 0; a < w; a += 3) x.fillRect(a, 0, 4, h * (boy(a) + 0.20 + 0.10 * Math.sin(a * 0.21) + 0.08 * Math.sin(a * 0.067))); x.globalCompositeOperation = 'source-over'; }
    else for (let i = 0; i < 26; i++) { const a = r() * w, c = ['#a13a34', '#b04a40', '#93312f', '#b0606a'][Math.floor(r() * 4)], y = h * (boy(a) + 0.04 + 0.36 * r()); for (let k = 0; k < 6; k++) { x.fillStyle = c; x.beginPath(); x.ellipse(a + (r() - 0.5) * 52, y + (r() - 0.5) * 6, 9 + r() * 8, 1.4 + r() * 1.1, 0, 0, 7); x.fill(); } }
  });
  serit('metal', (w, h) => { dol('#c4c4c4', 0, 0, w, h); damar(0, 0, w, h, false, 120, 0.3); puruz(0.55, 0, 0, w, h); });

  // Sıkışık bir ekran kartı büyük tuvali, dokuya yüklenmeden önce silebiliyor: köyün bütün doğraması kararıyor. Resim bu yüzden hemen
  // belleğe alınır; o ana kadar kaybolmuşsa (ilk pencerenin açık renkli çerçevesi koyuysa) işlemcide yeniden çizilir.
  // gece: pürüz resminde cam olan yerler mavi kanala maske olarak yazılır (uzakta da doğru küçülsün diye eşik önce uygulanır)
  const maske = (v) => { for (let i = 0; i < v.length; i += 4) v[i + 2] = v[i + 1] < 62 ? 255 : 0; };
  const bellege = (cn, k, isle) => { const g = k.getImageData(0, 0, cn.width, cn.height); isle?.(g.data); const y = document.createElement('canvas'); y.width = cn.width; y.height = cn.height; y.getContext('2d', { willReadFrequently: true }).putImageData(g, 0, 0); return [y, g.data]; };
  const [cB, vB] = bellege(c, x), [cqB, vqB] = bellege(cq, q, gece.acik ? maske : null);
  if (!islemci) { let en = 0, enq = 0; for (let i = 0; i < 200; i++) { en = Math.max(en, vB[((60 + i) * AT + 5) * 4]); enq = Math.max(enq, vqB[((30 + i) * AT / 2 + 3) * 4]); } if (en < 120 || enq < 100) { console.info('Göl: pencere resmi yeniden çizildi'); return atlasCiz(renderer, true); } }
  const doku = (cn, renkli) => { const t = new THREE.CanvasTexture(cn); t.colorSpace = renkli ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4; return t; };
  return { renk: doku(cB, true), puruz: doku(cqB, false), tuval: cB, yeniden: islemci };
}

// Döşenebilir leke dokusu: R geniş leke, G aşağı akan izler, B orta boy leke, A ince pürüz
function kirDokusu(n = 256) {
  const v = new Uint8Array(n * n * 4);
  const kanal = (k, oktavlar, tohum) => {
    const alan = new Float32Array(n * n); let top = 0, gen = 1;
    for (const [lx, ly] of oktavlar) {
      const r = rastgele(tohum + lx * 7 + ly * 131), g = new Float32Array(lx * ly); for (let i = 0; i < g.length; i++) g[i] = r();
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fx = x / n * lx, fy = y / n * ly, x0 = Math.floor(fx), y0 = Math.floor(fy), a = fx - x0, b = fy - y0, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b), x1 = (x0 + 1) % lx, y1 = (y0 + 1) % ly; alan[y * n + x] += gen * ((g[y0 * lx + x0] * (1 - u) + g[y0 * lx + x1] * u) * (1 - w) + (g[y1 * lx + x0] * (1 - u) + g[y1 * lx + x1] * u) * w); }
      top += gen; gen *= 0.6;
    }
    let en = 1e9, ek = -1e9; for (const q of alan) { en = Math.min(en, q); ek = Math.max(ek, q); }
    for (let i = 0; i < alan.length; i++) v[i * 4 + k] = Math.round((alan[i] - en) / (ek - en) * 255);
  };
  kanal(0, [[4, 4], [9, 9], [19, 19], [41, 41]], 11); kanal(1, [[24, 2], [57, 4], [111, 9]], 23); kanal(2, [[8, 8], [17, 17], [37, 37], [79, 79]], 37); kanal(3, [[64, 64], [128, 128]], 53);
  const t = new THREE.DataTexture(v, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- malzeme yamaları
// Yerden ve sudan seken ışık: gök fotoğrafının alt yarısı karanlıktır, onsuz saçak altları siyah kalır
const SEKEN = 'irradiance += PI * yerIsik * ( 0.5 - 0.5 * dot( geometryNormal, viewMatrix[ 1 ].xyz ) );';
const RENK_GLSL = {
  // sıva: geniş lekeler, solma, aşağı akan izler; tabanda nem ve dökülme, saçak altında koyuluk
  duvar: /* glsl */`
    { vec2 m = vMapUv * 2.4; vec4 k1 = texture2D( kir, m / 11.0 ), k2 = texture2D( kir, m / 3.7 + 0.37 );
      vec3 r = vColor.rgb * 0.45 * mix( vec3( 1.0 ), texture2D( map, vMapUv ).rgb / vec3( 0.436, 0.392, 0.335 ), 0.85 );
      r *= 0.80 + 0.36 * k1.r;
      float l = dot( r, vec3( 0.3, 0.6, 0.1 ) );
      r = mix( r, l * vec3( 1.10, 1.03, 0.92 ), clamp( ( k1.b - 0.42 ) * 1.5, 0.0, 0.45 ) );
      r *= 1.0 - 0.28 * smoothstep( 0.50, 0.80, k1.g ) * smoothstep( 0.35, 0.65, k2.r );
      float nem = smoothstep( 2.3, 0.20, vEk.y + ( k2.r - 0.5 ) * 1.7 );
      r = mix( r, r * vec3( 0.60, 0.58, 0.52 ) + vec3( 0.012, 0.014, 0.008 ), nem * 0.80 );
      float dok = smoothstep( 0.66, 0.70, k2.b + 0.10 * k1.b ) * smoothstep( 3.6, 0.5, vEk.y );
      r = mix( r, vec3( 0.27, 0.225, 0.17 ) * ( 0.55 + 0.75 * k2.a ), dok * 0.75 );
      r *= 1.0 - 0.26 * smoothstep( 1.0, 0.0, vEk.z ) * ( 0.55 + 0.75 * k1.g );
      diffuseColor.rgb = r; }`,
  // kiremit: turuncusu solmuş, yer yer liken
  cati: /* glsl */`
    { vec3 t = texture2D( map, vMapUv ).rgb; float l = dot( t, vec3( 0.35, 0.50, 0.15 ) ); vec4 k1 = texture2D( kir, vMapUv * 0.55 + 0.13 );
      t = mix( t, l * vec3( 1.66, 1.22, 0.92 ), 0.60 );
      t = mix( t, l * vec3( 1.50, 1.42, 1.16 ), smoothstep( 0.48, 0.82, k1.r ) * 0.60 );
      diffuseColor.rgb = t * vColor.rgb * ( 0.58 + 0.44 * k1.b ); }`,
  tas: /* glsl */`
    { vec3 t = texture2D( map, vMapUv ).rgb; float l = dot( t, vec3( 0.3, 0.6, 0.1 ) ); vec4 k1 = texture2D( kir, vMapUv * 0.19 + 0.21 );
      t = mix( t, mix( l, 0.30, 0.24 ) * vec3( 1.0, 1.0, 0.97 ), 0.86 );
      t = mix( t, l * vec3( 0.72, 0.80, 0.48 ), smoothstep( 0.55, 0.85, k1.b ) * smoothstep( 3.0, 0.2, vEk.y ) * 0.55 );
      diffuseColor.rgb = t * vColor.rgb * ( 0.50 + 0.44 * k1.r ) * ( 1.0 - 0.30 * smoothstep( 0.6, 0.0, vEk.y ) ); }`,
  doseme: /* glsl */`
    { vec3 t = texture2D( map, vMapUv ).rgb; vec4 k1 = texture2D( kir, vMapUv * 0.12 );
      diffuseColor.rgb = mix( t, vec3( dot( t, vec3( 0.3, 0.6, 0.1 ) ) ) * vec3( 1.08, 1.0, 0.88 ), 0.45 ) * vColor.rgb * ( 0.62 + 0.35 * k1.r ); }`,
};
// Gölge haritasını yumuşak okur: üç kareye üç kare, ağırlıklar noktanın kare içindeki yerine göre (gölge kenarı basamak basamak görünmesin)
const GOLGE_YUMUSAK = /* glsl */`
uniform sampler2D koyGolge; uniform vec2 koyGolgeAyar;
float koyGolgeOku( vec3 k, float ndl ) {
  float kemer = 1.0;
  if ( vEk.z > 50.0 ) {      // revağın arka duvarı: ışıklı alan kemerin kendisinden (bkz. kemerIsigi); haritadan yalnız cephenin önündekiler (ağaç) okunur
    float j = floor( ( vEk.z - 90.0 ) / 20.0 ), u = vEk.z - 100.0 - 20.0 * j, v = max( vEk.w, 0.0 );
    kemer = smoothstep( - 0.02, 0.03, min( 1.0 - sqrt( u * u + v * v ), 1.0 - abs( u - ( j - 5.0 ) * 0.1 ) ) );
    k.z -= 5.0 * koyGolgeAyar.y;
  }
  if ( koyGolgeAyar.x < 0.5 || k.x < 0.0 || k.x > 1.0 || k.y < 0.0 || k.y > 1.0 || k.z > 1.0 ) return kemer;
  float c = clamp( ndl, 0.06, 1.0 ), pay = clamp( 0.45 * sqrt( 1.0 - c * c ) / c, 0.25, 3.5 ), z = k.z - pay * koyGolgeAyar.y, isik = 0.0;
  ivec2 n = textureSize( koyGolge, 0 ); vec2 p = k.xy * vec2( n ), f = fract( p ); ivec2 i = ivec2( floor( p ) );
  vec3 wx = vec3( 1.0 - f.x, 1.0, f.x ), wy = vec3( 1.0 - f.y, 1.0, f.y );
  for ( int b = 0; b < 3; b ++ ) for ( int a = 0; a < 3; a ++ )
    isik += wx[ a ] * wy[ b ] * step( z, texelFetch( koyGolge, clamp( i + ivec2( a - 1, b - 1 ), ivec2( 0 ), n - 1 ), 0 ).r );
  return isik * 0.25 * kemer;
}
`;
function evYamasi(tur, golge, kir, yerIsik, seyrek) {
  return (sh, renderer) => {
    golge.ek(sh, renderer);
    sh.uniforms.kir = { value: kir }; sh.uniforms.yerIsik = { value: yerIsik };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 ek; varying vec4 vEk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEk = ek;');
    const yanar = gece.acik && tur === 'atlas';
    if (yanar) sh.vertexShader = sh.vertexShader.replace('attribute vec4 ek;', 'attribute vec4 ek; attribute vec2 yanan; varying vec2 vYanan;').replace('vEk = ek;', 'vEk = ek; vYanan = yanan;');
    let f = sh.fragmentShader.replace(KOY_GOLGE_GLSL, () => GOLGE_YUMUSAK)
      .replace('#include <common>', '#include <common>\nvarying vec4 vEk; uniform sampler2D kir; uniform vec3 yerIsik;')
      .replace('#include <lights_fragment_begin>', '#include <lights_fragment_begin>\n{ float gs = vEk.z > 50.0 ? 1.0 : smoothstep( - 0.012, 0.02, min( vEk.z, vEk.w ) ); reflectedLight.directDiffuse *= gs; reflectedLight.directSpecular *= gs; reflectedLight.directSpecular = min( reflectedLight.directSpecular, directLight.color * 0.016 ); }')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vEk.x; reflectedLight.indirectSpecular *= vEk.x;\n#include <aomap_fragment>')      // im yerinde kalır: bulut gölgesi ve su ışığı ona bağlanır (hava.js);
    if (RENK_GLSL[tur]) {
      // mat yüzeyler: göğün yansıması okunmaz (iki doku okuması eksilir)
      f = f.replace('#include <map_fragment>', '').replace('#include <color_fragment>', RENK_GLSL[tur])
        .replace('#include <lights_fragment_maps>', '#if defined( USE_ENVMAP ) && defined( RE_IndirectDiffuse )\nirradiance += getIBLIrradiance( geometryNormal );\n#endif\n' + SEKEN);
    } else {
      f = f.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + SEKEN).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.66;');
      // cam: çift camın yansıması tek yüzeyinkinden güçlü
      f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor = mix( vec3( 0.03 ), vec3( 0.055 ), 1.0 - smoothstep( 0.2, 0.5, roughnessFactor ) ); material.specularColorBlended = material.specularColor;');
      if (seyrek) f = f.replace('#include <map_fragment>', `#include <map_fragment>\nif ( diffuseColor.a < ${seyrek.toFixed(2)} ) discard;`);
    }
    // yanan pencere: camın ışığı perdeyi, rafı, tozu izler; üstte (lambanın olduğu yerde) biraz daha aydınlık
    if (yanar) f = f.replace('varying vec4 vEk;', 'varying vec4 vEk; varying vec2 vYanan;').replace('#include <emissivemap_fragment>', `
      if ( vYanan.x > 0.0 ) {
        float l = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) );
        vec3 sicak = mix( vec3( 1.0, 0.47, 0.15 ), vec3( 1.0, 0.68, 0.36 ), vYanan.y );
        totalEmissiveRadiance += sicak * ( vYanan.x * lambaGuc * texelRoughness.b * ( 0.44 + 2.5 * l ) );
      }
      #include <emissivemap_fragment>`);      // kar ve ıslaklık bundan sonra girer (hava.js → pusBagla)
    sh.fragmentShader = f;
  };
}

// ================================================================ yerleşim
export function evleriKur({ gol, kiyi, golgeler, liste = {}, renderer, doku, isik }) {
  const kok = new THREE.Group(); kok.name = 'Evler';
  const r = rastgele(8128);
  const sec = (d) => d[Math.floor(r() * d.length)], ara = (a, b) => a + (b - a) * r();
  const zemin = kiyi.zemin, nokta = kiyi.nokta;
  const RK = RIHTIM.find((q) => q.ad === 'koy'), RM = RIHTIM.find((q) => q.ad === 'mezra');

  // güneş: söve ve saçak gölgesi için
  const gy = isik.gunesYon, gYat = Math.hypot(gy.x, gy.z) || 1, GX = gy.x / gYat, GZ = gy.z / gYat, GTAN = gy.y / gYat;

  // yerel çerçeve: a sağa, y yukarı, b dışarı (cepheden göle)
  class Cerceve {
    constructor(x, z, nx, nz) {
      this.x = x; this.z = z; this.nx = nx; this.nz = nz; this.sx = nz; this.sz = -nx;
      const c = nx * GX + nz * GZ, s = this.sx * GX + this.sz * GZ;
      this.gunes = c > 0.1; this.yan = this.gunes ? s / c : 0; this.ust = this.gunes ? GTAN / c : 0;
    }
    yer(a, y, b) { return [this.x + this.sx * a + this.nx * b, y, this.z + this.sz * a + this.nz * b]; }
    alt(a, b, aci) { const c = Math.cos(aci), s = Math.sin(aci), p = this.yer(a, 0, b); return new Cerceve(p[0], p[2], -s * this.sx + c * this.nx, -s * this.sz + c * this.nz); }
    zemin(a, b) { const p = this.yer(a, 0, b); return zemin(p[0], p[2]); }
  }
  // iki kıyı noktasının arasına oturan cephe (bitişik evler köşeden köşeye gelir)
  const cepheCercevesi = (s0, s1, d) => { const p = nokta(s0, d), q = nokta(s1, d), w = Math.hypot(q.x - p.x, q.z - p.z), sx = (q.x - p.x) / w, sz = (q.z - p.z) / w; return { F: new Cerceve((p.x + q.x) / 2, (p.z + q.z) / 2, -sz, sx), w }; };

  // çizim parçaları: köy kıyı boyunca üçe bölünür; mezra ayrı
  const yeniParca = () => ({ duvar: new Yigin(), cati: new Yigin(), tas: new Yigin(), atlas: new Yigin(), ayr: new Yigin(), doseme: null, kar: karAcik.acik ? new KarAg() : null });
  const KOY = [yeniParca(), yeniParca(), yeniParca()], MEZRA = yeniParca(), koyDoseme = new Yigin(), mezraDoseme = new Yigin();
  for (const p of KOY) p.doseme = koyDoseme; MEZRA.doseme = mezraDoseme;
  const parcaBul = (s) => KOY[s < -39.8 ? 0 : s < 40.4 ? 1 : 2];

  // --- doluluk: dikdörtgenler ve çubuklar ---
  const sekiller = [];
  const dolu = (F, a0, a1, b0, b1) => sekiller.push({ tur: 0, F, a: (a0 + a1) / 2, b: (b0 + b1) / 2, ya: (a1 - a0) / 2, yb: (b1 - b0) / 2, x: F.yer((a0 + a1) / 2, 0, (b0 + b1) / 2)[0], z: F.yer((a0 + a1) / 2, 0, (b0 + b1) / 2)[2], R: Math.hypot(a1 - a0, b1 - b0) / 2 });
  const doluCubuk = (p, q, yari) => sekiller.push({ tur: 1, x0: p[0], z0: p[1], ex: q[0] - p[0], ez: q[1] - p[1], k: 1 / Math.max(1e-6, (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2), yari, x: (p[0] + q[0]) / 2, z: (p[1] + q[1]) / 2, R: Math.hypot(q[0] - p[0], q[1] - p[1]) / 2 + yari });
  const uzaklik = (e, x, z) => {
    if (e.tur === 0) { const dx = x - e.F.x, dz = z - e.F.z, a = Math.abs(dx * e.F.sx + dz * e.F.sz - e.a) - e.ya, b = Math.abs(dx * e.F.nx + dz * e.F.nz - e.b) - e.yb; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0); }
    const ax = x - e.x0, az = z - e.z0, t = kis((ax * e.ex + az * e.ez) * e.k, 0, 1); return Math.hypot(ax - e.ex * t, az - e.ez * t) - e.yari;
  };
  const enYakin = (x, z, ust = 60) => { let en = ust; for (const e of sekiller) { if (Math.hypot(x - e.x, z - e.z) - e.R > en) continue; en = Math.min(en, uzaklik(e, x, z)); } return en; };
  const sigarMi = (F, w, dp, pay) => { for (const a of [-w / 2, 0, w / 2]) for (const b of [0, -dp / 2, -dp]) { const p = F.yer(a, 0, b); if (enYakin(p[0], p[2]) < pay) return false; } return true; };

  let sonPj = -1;
  const pjSec = () => { let i; do { i = Math.floor(r() * PANJUR.length); } while (PJ_AILE[i] === sonPj || (PJ_AILE[i] === 4 && r() < 0.5)); sonPj = PJ_AILE[i]; return { ad: 'panjur', renk: PANJUR[i] }; };

  // ------------------------------------------------------------ küçük kurucular
  const EK = [1, 5, 9, 9];
  const YUZ = {
    o: (a0, a1, y0, y1, b0, b1) => [[a0, y0, b1], [a1, y0, b1], [a1, y1, b1], [a0, y1, b1]],
    r: (a0, a1, y0, y1, b0) => [[a1, y0, b0], [a0, y0, b0], [a0, y1, b0], [a1, y1, b0]],
    s: (a0, a1, y0, y1, b0, b1) => [[a1, y0, b1], [a1, y0, b0], [a1, y1, b0], [a1, y1, b1]],
    l: (a0, a1, y0, y1, b0, b1) => [[a0, y0, b0], [a0, y0, b1], [a0, y1, b1], [a0, y1, b0]],
    u: (a0, a1, y0, y1, b0, b1) => [[a0, y1, b1], [a1, y1, b1], [a1, y1, b0], [a0, y1, b0]],
    a: (a0, a1, y0, y1, b0, b1) => [[a0, y0, b0], [a1, y0, b0], [a1, y0, b1], [a0, y0, b1]],
  };
  const dunya = (F, q) => q.map((p) => F.yer(p[0], p[1], p[2]));
  // yüzleri seçilen kutu; doku metreyle ölçülür (sıva, taş)
  function kutuM(Y, K, F, a0, a1, y0, y1, b0, b1, yuzler, renk, yz = -99, ao = 1) {
    for (const h of yuzler) {
      const q = YUZ[h](a0, a1, y0, y1, b0, b1), yat = h === 'u' || h === 'a';
      Y.yuz(dunya(F, q), q.map((p) => (yat ? [p[0] * K, p[2] * K] : h === 's' || h === 'l' ? [p[2] * K, p[1] * K] : [p[0] * K, p[1] * K])), renk, q.map((p) => [h === 'a' ? ao * 0.6 : ao, p[1] - yz, 9, 9]));
    }
  }
  // yüzleri seçilen kutu; doku atlasın bir hücresi (hücre bir metre sayılır)
  function kutuA(Y, ad, F, a0, a1, y0, y1, b0, b1, yuzler, renk, ao = 1) {
    const [u0, v0, u1, v1] = hucre(ad), du = u1 - u0, dv = v1 - v0;
    for (const h of yuzler) {
      const q = YUZ[h](a0, a1, y0, y1, b0, b1), L = h === 's' || h === 'l' ? b1 - b0 : a1 - a0, H = h === 'u' || h === 'a' ? b1 - b0 : y1 - y0;
      const g = Math.min(1, L) * du, e = Math.min(1, H) * dv, ou = u0 + r() * (du - g), ov = v0 + r() * (dv - e), k = h === 'a' ? ao * 0.8 : ao;
      Y.yuz(dunya(F, q), [[ou, ov], [ou + g, ov], [ou + g, ov + e], [ou, ov + e]], renk, [k, 5, 9, 9]);
    }
  }
  // atlas hücresini dik bir dikdörtgene yapıştırır
  function resim(Y, ad, F, a0, a1, y0, y1, b, renk = BEYAZ, e = EK, nn = null, ters = false) {
    let [u0, v0, u1, v1] = hucre(ad); if (ters) [u0, u1] = [u1, u0];
    if (Y.y) yanan = yakan(ad, F, (a0 + a1) / 2, y0);
    Y.yuz(dunya(F, [[a0, y0, b], [a1, y0, b], [a1, y1, b], [a0, y1, b]]), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], renk, e, nn); yanan = [0, 0];
  }
  // atlas hücresinin yuvarlak ortası (küçük gül pencere)
  function yuvarlakResim(Y, ad, F, a, y, b, rr, sove, e = EK, n = 16) {
    const [u0, v0, u1, v1] = hucre(ad), um = (u0 + u1) / 2, vm = (v0 + v1) / 2, [t0, t1] = hucre('tas'), q = (i, k) => { const t = i * 2 * PI / n; return [a + k * Math.cos(t), y + k * Math.sin(t)]; };
    for (let i = 0; i < n; i++) {
      const p0 = q(i, rr), p1 = q(i + 1, rr), d0 = q(i, rr * 1.22), d1 = q(i + 1, rr * 1.22), uv = (p) => [um + (p[0] - a) / rr * (u1 - u0) / 2, vm + (p[1] - y) / rr * (v1 - v0) / 2];
      if (Y.y) yanan = yakan(ad, F, a, y);
      Y.yuz(dunya(F, [[a, y, b], [p0[0], p0[1], b], [p1[0], p1[1], b]]), [[um, vm], uv(p0), uv(p1)], BEYAZ, e); yanan = [0, 0];
      Y.yuz(dunya(F, [[p0[0], p0[1], b + 0.03], [d0[0], d0[1], b + 0.03], [d1[0], d1[1], b + 0.03], [p1[0], p1[1], b + 0.03]]), [[t0, t1], [t0 + 0.02, t1], [t0 + 0.02, t1 + 0.02], [t0, t1 + 0.02]], sove, EK);
    }
  }
  // yatayda yinelenen şerit: q dünya noktaları (alt sol, alt sağ, üst sağ, üst sol); a0, a1 metre
  function seritYuz(Y, ad, q, a0, a1, renk = BEYAZ, e = EK, a2 = a1, a3 = a0) { const B = bant(ad); Y.yuz(q, [[a0 * B.k, B.v0], [a1 * B.k, B.v0], [a2 * B.k, B.v1], [a3 * B.k, B.v1]], renk, e); }

  // Duvar: boşlukların (dikdörtgen) çevresinden en az yüzle örülür. Aynı düzlemdeki yüzler birbirine 3 mm biner (çatlak görünmesin).
  function duvarOr(Y, K, F, { a0, a1, y0, y1, b = 0, bosluk = [], renk, yz, sacakG = 0, ao = 1, kay = 0 }) {
    const ys = [...new Set([y0, y1, ...bosluk.flatMap((o) => [o.y0, o.y1])].map((v) => +kis(v, y0, y1).toFixed(4)))].sort((p, q) => p - q);
    const katlar = [];
    for (let i = 0; i < ys.length - 1; i++) {
      const ya = ys[i], yb = ys[i + 1]; if (yb - ya < 1e-3) continue;
      const B = bosluk.filter((o) => o.y0 <= ya + 1e-3 && o.y1 >= yb - 1e-3).sort((p, q) => p.a0 - q.a0), d = []; let k = a0;
      for (const o of B) { if (o.a0 - k > 1e-3) d.push([k, o.a0]); k = Math.max(k, o.a1); }
      if (a1 - k > 1e-3) d.push([k, a1]);
      const im = JSON.stringify(d), son = katlar[katlar.length - 1];
      if (son && son.im === im) son.y1 = yb; else katlar.push({ im, d, y0: ya, y1: yb });
    }
    for (const k of katlar) for (const [p, q] of k.d) {
      const ya = Math.max(y0, k.y0 - 0.003), yb = Math.min(y1, k.y1 + 0.003);
      Y.yuz(dunya(F, [[p, ya, b], [q, ya, b], [q, yb, b], [p, yb, b]]), [[(p + kay) * K, ya * K], [(q + kay) * K, ya * K], [(q + kay) * K, yb * K], [(p + kay) * K, yb * K]], renk,
        [[ao, ya - yz, y1 - ya - sacakG, 9], [ao, ya - yz, y1 - ya - sacakG, 9], [ao, yb - yz, y1 - yb - sacakG, 9], [ao, yb - yz, y1 - yb - sacakG, 9]]);
    }
  }
  // kemer noktaları: üzengi çizgisinden tepeye ve öbür yana
  const kemerN = (o, n) => { const m = (o.a0 + o.a1) / 2, R2 = (o.a1 - o.a0) / 2, h = Math.min(o.kemer, o.y1 - o.y0), p = []; for (let i = 0; i <= n; i++) { const t = PI * i / n; p.push([m - R2 * Math.cos(t), o.y1 - h + h * Math.sin(t)]); } return p; };
  // Boşluğun içi: söve yüzleri, kemer dolgusu ve içindeki resim
  // o: { a0, a1, y0, y1, kemer, derin, ic (hücre), renk (söve), duvar (duvar rengi), icRenk, n }
  function boslukIci(P, Y, K, F, o, yz, kay = 0) {
    const d = o.derin, yU = o.kemer ? o.y1 - Math.min(o.kemer, o.y1 - o.y0) : o.y1, dis = 0.95, ic = o.aoIc ?? 0.42, e = (k, y) => [k, y - yz, 9, 9], so = o.sove || o.duvar, S = Y === P.tas && o.sove ? P.duvar : Y, KS = S === Y ? K : K_SIVA;
    const uvD = (b, y) => [b * KS, y * KS];
    // sol ve sağ söve (taş evde söve içi sıvalıdır)
    S.yuz(dunya(F, [[o.a0, o.y0, 0], [o.a0, o.y0, -d], [o.a0, yU, -d], [o.a0, yU, 0]]), [uvD(0, o.y0), uvD(d, o.y0), uvD(d, yU), uvD(0, yU)], so, [e(dis, o.y0), e(ic, o.y0), e(ic, yU), e(dis, yU)]);
    S.yuz(dunya(F, [[o.a1, o.y0, -d], [o.a1, o.y0, 0], [o.a1, yU, 0], [o.a1, yU, -d]]), [uvD(d, o.y0), uvD(0, o.y0), uvD(0, yU), uvD(d, yU)], so, [e(ic, o.y0), e(dis, o.y0), e(dis, yU), e(ic, yU)]);
    if (o.kemer) {
      const n = o.n || 8, p = kemerN(o, n), uv = (q) => [(q[0] + kay) * K, q[1] * K], tepe = o.kemerTepe ?? o.y1;
      for (let i = 0; i < n; i++) {
        const a = p[i], b = p[i + 1], sol = i < n / 2, kose = [sol ? o.a0 : o.a1, tepe], ek = (q) => [1, q[1] - yz, 9, 9];
        // kemerin üst köşelerindeki dolgu
        Y.yuz(dunya(F, [[a[0], a[1], 0], [b[0], b[1], 0], [kose[0], kose[1], 0]]), [uv(a), uv(b), uv(kose)], o.duvar, [ek(a), ek(b), ek(kose)]);
        // kemer altı
        S.yuz(dunya(F, [[a[0], a[1], -d], [b[0], b[1], -d], [b[0], b[1], 0], [a[0], a[1], 0]]), [[a[0] * KS, 0], [b[0] * KS, 0], [b[0] * KS, d * KS], [a[0] * KS, d * KS]], so, [e(ic * 0.8, a[1]), e(ic * 0.8, b[1]), e(dis * 0.8, b[1]), e(dis * 0.8, a[1])]);
      }
    } else S.yuz(dunya(F, [[o.a0, o.y1, -d], [o.a1, o.y1, -d], [o.a1, o.y1, 0], [o.a0, o.y1, 0]]), [[o.a0 * KS, 0], [o.a1 * KS, 0], [o.a1 * KS, d * KS], [o.a0 * KS, d * KS]], so, [e(ic * 0.8, o.y1), e(ic * 0.8, o.y1), e(dis * 0.8, o.y1), e(dis * 0.8, o.y1)]);
    if (o.ic) {
      // içerideki resim: üst eşiğin ve yan sövenin gölgesi güneşin açısından
      const gu = d * F.ust, gya = d * Math.abs(F.yan), sagdan = F.yan > 0, s = (a) => (sagdan ? o.a1 - a : a - o.a0) - gya, k = o.aoResim ?? 0.62;
      // cam her pencerede birkaç derece başka yöne bakar: gökyüzünü aynı yerden yansıtmasınlar
      const ea = (r() - 0.5) * 0.09, ey = (r() - 0.5) * 0.06, nn = [F.nx + F.sx * ea, ey, F.nz + F.sz * ea], l = Math.hypot(...nn);
      resim(P.atlas, o.ic, F, o.a0, o.a1, o.y0, o.y1, -d, o.icRenk || BEYAZ, [[k, 1, o.y1 - o.y0 - gu, s(o.a0)], [k, 1, o.y1 - o.y0 - gu, s(o.a1)], [k * 0.8, 1, -gu, s(o.a1)], [k * 0.8, 1, -gu, s(o.a0)]], nn.map((q) => q / l), o.ters);
    }
  }
  // Panjur kanadı çifti. durum: 'acik' (duvara yatık), 'yari' (aralık), 'kapali', 'tek' (biri kapalı)
  function panjurlar(P, F, o, durum, ad, renk, ayrinti) {
    const wl = (o.a1 - o.a0) / 2 + (durum === 'kapali' ? 0.002 : -0.004), y0 = o.y0 + 0.02, y1 = o.y1 - 0.015, t = 0.021;
    const aciSec = (yan) => (durum === 'acik' ? PI - 0.05 - r() * 0.05 : durum === 'kapali' ? 0 : durum === 'tek' ? (yan === tekYan ? 0 : PI - 0.08) : 0.35 + r() * 2.1);
    const tekYan = r() < 0.5 ? 0 : 1, [u0, v0, u1, v1] = hucre(ad);
    for (const yan of [0, 1]) {
      const fi = aciSec(yan), kapali = fi < 0.01, L = F.alt(yan ? o.a1 : o.a0, kapali ? -0.055 : 0.052, yan ? PI - fi : fi), on = L.nx * F.nx + L.nz * F.nz > 0;
      const cift = Math.abs(L.nx * F.nx + L.nz * F.nz) < 0.93, koyu = kapali ? 1.05 : 1.25;
      for (const h of cift ? ['o', 'r'] : [on ? 'o' : 'r']) { const q = YUZ[h](0, wl, y0, y1, -t, t); const isikta = (L.nx * GX + L.nz * GZ) * (h === 'o' ? 1 : -1) > 0.12; P.atlas.yuz(dunya(L, q), [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], isikta ? renk : [renk[0] * 1.18, renk[1], renk[2] * 0.80], [isikta ? koyu : 1.9, 5, 9, 9]); }
      if (ayrinti && !kapali) kutuA(P.ayr, 'ahsap', L, 0, wl, y0, y1, -t, t, 'sla', carp(renk, 0.75), 0.8);
      // kanadın duvara düşen gölgesi (yalnız açıklıktan uzağa düşüyorsa)
      const ha = yan ? o.a1 : o.a0, dis = yan ? 1 : -1, ba = 0.052 + wl * Math.sin(fi), ua = ha + (yan ? -1 : 1) * wl * Math.cos(fi), dus = Math.max(ba, 0.075) * -F.yan;
      if (ayrinti && !kapali && F.gunes && (dus * dis > 0 || fi > 2.9) && Math.abs(dus) > 0.02) {
        const uc = ua + dus, en = fi > 2.9 ? (dus > 0 ? Math.max(ha, ua) : Math.min(ha, ua)) : ha, dy = ba * F.ust; if (fi > 2.9 || (uc - ha) * dis > 0.03) {
          const k0 = Math.min(en, uc), k1 = Math.max(en, uc); if (k1 - k0 > 0.02 && !(k1 > o.a0 + 0.01 && k0 < o.a1 - 0.01)) resim(P.ayr, 'golge', F, k0, k1, y0 - dy, y1 - dy, 0.008);
        }
      }
    }
  }
  // Pencere sövesi, denizliği, üst kaşı (1. katman)
  function sove(P, F, o, tur, renk, durum) {
    const g = 0.13, c = 0.032;
    kutuA(P.ayr, 'tas', F, o.a0 - 0.09, o.a1 + 0.09, o.y0 - 0.085, o.y0 + 0.005, 0, 0.11, 'oasl', renk);
    if (P.kar) P.kar.izgara([0, 0.08, 0.5, 0.92, 1], [0, 0.35, 1], (u, w) => F.yer(o.a0 - 0.08 + u * (o.a1 - o.a0 + 0.16), o.y0 + 0.004, 0.105 - w * 0.10), (x, z, u, w) => (w === 0 || u === 0 || u === 1 ? -0.004 : 0.032 + 0.02 * karDalga(x * 3, z * 3)));   // denizlikte kar
    if (tur === 'yok') return;
    kutuA(P.ayr, 'tas', F, o.a0 - g, o.a1 + g, o.y1, o.y1 + g, 0, c, 'osla', renk);
    if (tur === 'kas') kutuA(P.ayr, 'tas', F, o.a0 - g - 0.05, o.a1 + g + 0.05, o.y1 + g, o.y1 + g + 0.07, 0, 0.10, 'oasl', renk);
    if (durum !== 'acik') for (const [p, q] of [[o.a0 - g, o.a0], [o.a1, o.a1 + g]]) kutuA(P.ayr, 'tas', F, p, q, o.y0, o.y1, 0, c, p < o.a0 ? 'ol' : 'os', renk);
  }
  // Kemerli açıklığın taş sövesi (1. katman)
  function kemerSove(P, F, o, renk, g = 0.17, c = 0.045) {
    const n = o.n || 8, p = kemerN(o, n), m = (o.a0 + o.a1) / 2, yU = p[0][1], ic = p, dis = p.map((q, i) => { const t = PI * i / n; return [q[0] - g * Math.cos(t), q[1] + g * Math.sin(t)]; }), [u0, v0, u1, v1] = hucre('tas');
    for (let i = 0; i < n; i++) P.ayr.yuz(dunya(F, [[ic[i][0], ic[i][1], c], [ic[i + 1][0], ic[i + 1][1], c], [dis[i + 1][0], dis[i + 1][1], c], [dis[i][0], dis[i][1], c]]), [[u0, v0], [u0 + 0.05, v0], [u0 + 0.05, v0 + 0.02], [u0, v0 + 0.02]], carp(renk, 0.92 + 0.12 * (i % 2)), EK);
    for (const [a, b, h] of [[o.a0 - g, o.a0, 'ol'], [o.a1, o.a1 + g, 'os']]) kutuA(P.ayr, 'tas', F, a, b, o.y0, yU, 0, c, h, renk);
    kutuA(P.ayr, 'tas', F, m - 0.11, m + 0.11, o.y1 - 0.02, o.y1 + g + 0.06, 0, c + 0.05, 'osla', renk);
  }
  // Balkon: döşeme 0. katmanda (yansıması görünür), konsol ve korkuluk 1. katmanda
  function balkon(P, F, a0, a1, y, der, { ahsap = false, cicek = false } = {}) {
    const ad = ahsap ? 'ahsap' : 'tas', renk = ahsap ? carp(AHSAP, 0.8) : TAS_GRI, B = bant('korkuluk');
    kutuA(P.atlas, ad, F, a0, a1, y - 0.13, y, 0, der, 'oasl', renk);
    const n = Math.max(2, Math.round((a1 - a0) / 1.1));
    for (let i = 0; i < n; i++) { const m = a0 + 0.16 + (a1 - a0 - 0.32) * i / (n - 1), g = ahsap ? 0.05 : 0.075; kutuA(P.ayr, ad, F, m - g, m + g, y - 0.26, y - 0.13, 0, der * 0.82, 'oasl', renk, 0.8); kutuA(P.ayr, ad, F, m - g, m + g, y - 0.40, y - 0.26, 0, der * 0.45, 'oasl', renk, 0.75); }
    const yk = y - 0.02, h = 1.0, q = [[a0 + 0.03, 0, a0 + 0.03, der - 0.04], [a0 + 0.03, der - 0.04, a1 - 0.03, der - 0.04], [a1 - 0.03, der - 0.04, a1 - 0.03, 0]]; let u = 0;
    for (const [p0, b0, p1, b1] of q) { const L = Math.hypot(p1 - p0, b1 - b0); P.ayr.yuz(dunya(F, [[p0, yk, b0], [p1, yk, b1], [p1, yk + h, b1], [p0, yk + h, b0]]), [[u * B.k, B.v0], [(u + L) * B.k, B.v0], [(u + L) * B.k, B.v1], [u * B.k, B.v1]], DEMIR, EK); u += L; }
    if (cicek) { const m = a1 - a0 > 2.2 ? 2 : 1, g = 0.48; for (let i = 0; i < m; i++) { const c = m === 1 ? (a0 + a1) / 2 + ara(-0.1, 0.1) : a0 + (a1 - a0) * (i ? 0.74 : 0.26) + ara(-0.12, 0.12), o = r() * 2.6; kutuA(P.ayr, 'ahsap', F, c - g, c + g, y + 0.64, y + 0.82, der - 0.02, der + 0.17, 'oasl', R('#8f6d56')); seritYuz(P.ayr, 'cicek', dunya(F, [[c - g - 0.08, y + 0.60, der + 0.20], [c + g + 0.08, y + 0.60, der + 0.20], [c + g + 0.08, y + 1.10, der + 0.12], [c - g - 0.08, y + 1.10, der + 0.12]]), o, o + 2 * g + 0.16); } }
  }
  function cicekKutusu(P, F, o) { const y = o.y0, a0 = o.a0 + 0.02, a1 = o.a1 - 0.02, u = r(); kutuA(P.ayr, 'ahsap', F, a0, a1, y + 0.005, y + 0.15, 0.0, 0.15, 'osl', R('#94694c')); seritYuz(P.ayr, 'cicek', dunya(F, [[a0 - 0.04, y + 0.04, 0.17], [a1 + 0.04, y + 0.04, 0.17], [a1 + 0.04, y + 0.42, 0.10], [a0 - 0.04, y + 0.42, 0.10]]), u, u + a1 - a0); }
  // Eğimli tente; etek ve yan üçgenler
  function tente(P, F, a0, a1, y, der, dus, ad) {
    const B = bant(ad), q = (x1, y1, b1, x2, y2, b2) => dunya(F, [[x1, y2, b2], [x2, y2, b2], [x2, y1, b1], [x1, y1, b1]]), u0 = r() * 2, L = a1 - a0;
    seritYuz(P.atlas, ad, q(a0, y, 0.03, a1, y - dus, der), u0, u0 + L);
    seritYuz(P.atlas, ad, dunya(F, [[a0, y - dus - 0.2, der + 0.005], [a1, y - dus - 0.2, der + 0.005], [a1, y - dus, der], [a0, y - dus, der]]), u0, u0 + L, [0.9, 0.9, 0.9]);
    const M = bant('metal'), uv = [[0, M.v0], [0.3, M.v0], [0.3, M.v1], [0, M.v1]], yk = y - dus - 0.42, yu = y - dus - 0.02;
    for (const a of [a0 + 0.06, a1 - 0.06]) for (const q of [[[a, yk - 0.035, 0.03], [a, yu - 0.035, der - 0.03], [a, yu, der - 0.03], [a, yk, 0.03]], [[a - 0.018, yk - 0.035, 0.03], [a + 0.018, yk - 0.035, 0.03], [a + 0.018, yu - 0.035, der - 0.03], [a - 0.018, yu - 0.035, der - 0.03]]]) P.ayr.yuz(dunya(F, q), uv, DEMIR, EK);
  }
  // Oluk ve düşey boru
  function oluk(P, F, a0, a1, y, b, boru, y0, renk) {
    seritYuz(P.ayr, 'metal', dunya(F, [[a0, y - 0.085, b + 0.10], [a1, y - 0.085, b + 0.10], [a1, y, b + 0.135], [a0, y, b + 0.135]]), a0, a1, renk);
    seritYuz(P.ayr, 'metal', dunya(F, [[a0, y - 0.10, b + 0.015], [a1, y - 0.10, b + 0.015], [a1, y - 0.085, b + 0.10], [a0, y - 0.085, b + 0.10]]), a0, a1, carp(renk, 0.7), [0.6, 5, 9, 9]);
    if (boru === null) return;
    const g = 0.045, yk = y - 0.62;
    for (const [p, q] of [[[boru - g, y - 0.09, b + 0.09], [boru + g, y - 0.09, b + 0.09]]]) seritYuz(P.ayr, 'metal', dunya(F, [[boru - g, yk, 0.13], [boru + g, yk, 0.13], q, p]), 0, 0.1, renk);
    for (const h of 'osl') { const q = YUZ[h](boru - g, boru + g, y0, yk, 0.03, 0.13); seritYuz(P.ayr, 'metal', dunya(F, q), 0, 0.1, h === 'o' ? renk : carp(renk, 0.8)); }
  }

  // ------------------------------------------------------------ çatılar
  const KAL = 0.15;       // kiremit ve tahtanın toplam kalınlığı
  const kiremitRengi = () => { const t = ara(1.28, 1.75); return [t * ara(0.94, 1.04), t * ara(0.95, 1.06), t * ara(0.92, 1.12)]; };
  // kış: damın üstünde kalınlığı olan kar; Y hangi parçanın çatısıysa kar da onundur
  const karBul = new Map([...KOY, MEZRA].map((P) => [P.cati, P.kar]));
  function catiYuz(Y, q, renk, u0 = 0, kar = {}) {      // q[0], q[1] saçak; doku saçaktan mahyaya akar
    if (karAcik.acik && kar) karBul.get(Y)?.cati(q, kar);
    const e = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], L = Math.hypot(...e); for (let i = 0; i < 3; i++) e[i] /= L;
    const uv = q.map((p) => { const d = [p[0] - q[0][0], p[1] - q[0][1], p[2] - q[0][2]], t = d[0] * e[0] + d[1] * e[1] + d[2] * e[2]; return [(t + u0) * K_KIREMIT, Math.hypot(d[0] - e[0] * t, d[1] - e[1] * t, d[2] - e[2] * t) * K_KIREMIT]; });
    Y.yuz(q, uv, renk, EK);
  }
  function mahya(P, p, q, F, renk) {          // mahya kiremidi: öne bakan yüzü
    const g = 0.17, v = (a, dy, db) => [a[0] + F.nx * db, a[1] + dy, a[2] + F.nz * db], L = Math.hypot(q[0] - p[0], q[2] - p[2]) * K_KIREMIT;
    P.cati.yuz([v(p, -0.03, g), v(q, -0.03, g), v(q, 0.08, 0), v(p, 0.08, 0)], [[0, 0], [0, L], [0.045, L], [0.045, 0]], carp(renk, 1.12), EK);
    P.cati.yuz([v(q, -0.03, -g), v(p, -0.03, -g), v(p, 0.08, 0), v(q, 0.08, 0)], [[0, L], [0, 0], [0.045, 0], [0.045, L]], carp(renk, 1.12), EK);
  }
  // Beşik çatı, mahyası cepheye koşut. Döner: { yE, yM }
  function besikCati(P, F, { w, dp, y, egim, so, renk, solAcik, sagAcik, yan = 0.22, mertek = false, boya = BEYAZ, oluklu = false }) {
    const aL = -w / 2 - (solAcik ? yan : 0), aR = w / 2 + (sagAcik ? yan : 0), bM = -dp / 2, bB = -dp - 0.3, yE = y - so * egim, yM = y + dp / 2 * egim, yB = y - 0.3 * egim, k = KAL;
    catiYuz(P.cati, dunya(F, [[aL, yE + k, so], [aR, yE + k, so], [aR, yM + k, bM], [aL, yM + k, bM]]), renk, r() * 4, { yanlar: true, sarkma: oluklu ? 0.165 : 0.045 });
    seritYuz(P.atlas, 'ucu', dunya(F, [[aL, yE - 0.03, so], [aR, yE - 0.03, so], [aR, yE + k, so], [aL, yE + k, so]]), aL, aR, boya, [0.8, 5, 9, 9]);
    seritYuz(P.atlas, 'mertek', dunya(F, [[aL, y, 0], [aR, y, 0], [aR, yE, so], [aL, yE, so]]), aL, aR, boya, [[0.6, 5, 9, 9], [0.6, 5, 9, 9], [0.95, 5, 9, 9], [0.95, 5, 9, 9]]);
    mahya(P, F.yer(aL, yM + k, bM), F.yer(aR, yM + k, bM), F, renk);
    // arka yüz
    catiYuz(P.cati, dunya(F, [[aR, yB + k, bB], [aL, yB + k, bB], [aL, yM + k, bM], [aR, yM + k, bM]]), renk, r() * 4, { yanlar: true });
    seritYuz(P.atlas, 'ucu', dunya(F, [[aR, yB - 0.03, bB], [aL, yB - 0.03, bB], [aL, yB + k, bB], [aR, yB + k, bB]]), aL, aR, boya, [1, 5, 9, 9]);
    seritYuz(P.atlas, 'mertek', dunya(F, [[aR, y, -dp], [aL, y, -dp], [aL, yB, bB], [aR, yB, bB]]), aL, aR, boya, [0.7, 5, 9, 9]);
    for (const [acik, a, aw, h] of [[sagAcik, aR, w / 2, 's'], [solAcik, aL, -w / 2, 'l']]) {
      if (!acik) continue;
      const ters = h === 'l', yz = (q) => dunya(F, ters ? [q[1], q[0], q[3], q[2]] : q), kc = carp(renk, 0.74), L1 = Math.hypot(so - bM, yM - yE), L2 = Math.hypot(bM - bB, yM - yB), ek = [F.gunes ? 1 : 1.2, 5, 9, 9], u = r() * 5;
      seritYuz(P.atlas, 'yan', yz([[a, yE - 0.03, so], [a, yM - 0.03, bM], [a, yM + k + 0.03, bM], [a, yE + k + 0.03, so]]), ters ? u + L1 : u, ters ? u : u + L1, kc, ek);
      seritYuz(P.atlas, 'yan', yz([[a, yM - 0.03, bM], [a, yB - 0.03, bB], [a, yB + k + 0.03, bB], [a, yM + k + 0.03, bM]]), ters ? u + L2 : u, ters ? u : u + L2, kc, ek);
      const g = Math.abs(a - aw); if (g < 0.02) continue;
      // yan saçağın altı: tahta eğim boyunca, arada kısa mertek uçları
      const yanAlt = (q, L, t) => { const B = bant('mertek'), uv = [[0, B.v0], [0, B.v1], [L * B.k, B.v1], [L * B.k, B.v0]]; P.atlas.yuz(q, t ? uv : [uv[1], uv[0], uv[3], uv[2]], boya, [0.6, 5, 9, 9]); };
      const alt = (p0, p1) => { const q = [[aw, p0[0], p0[1]], [a, p0[0], p0[1]], [a, p1[0], p1[1]], [aw, p1[0], p1[1]]]; return dunya(F, ters ? q : [q[1], q[0], q[3], q[2]]); };
      yanAlt(alt([yE - 0.03, so], [yM - 0.03, bM]), L1, ters); yanAlt(alt([yM - 0.03, bM], [yB - 0.03, bB]), L2, ters);
    }
    if (mertek) {      // gerçek mertekler, resimdekilerin tam üstünde
      const [u0, v0, u1, v1] = hucre('ahsap'), e = so - 0.05, g = 0.045, hh = 0.11, yy = (b) => y - b * egim, c = kar(carp(AHSAP, 0.95), boya, 0.15), uv = [[u0, v0], [u1, v0], [u1, v0 + 0.012], [u0, v0 + 0.012]];
      for (let j = Math.ceil(aL / 0.65); (j + 0.5) * 0.65 < aR - 0.05; j++) {
        const a = (j + 0.5) * 0.65; if (a < aL + 0.05) continue;
        P.ayr.yuz(dunya(F, [[a - g, yy(0) - hh, 0], [a + g, yy(0) - hh, 0], [a + g, yy(e) - hh, e], [a - g, yy(e) - hh, e]]), uv, c, [0.55, 5, 9, 9]);
        P.ayr.yuz(dunya(F, [[a + g, yy(e) - hh, e], [a + g, yy(0) - hh, 0], [a + g, yy(0), 0], [a + g, yy(e), e]]), uv, c, [0.5, 5, 9, 9]);
        P.ayr.yuz(dunya(F, [[a - g, yy(0) - hh, 0], [a - g, yy(e) - hh, e], [a - g, yy(e), e], [a - g, yy(0), 0]]), uv, c, [0.5, 5, 9, 9]);
        P.ayr.yuz(dunya(F, [[a - g, yy(e) - hh, e], [a + g, yy(e) - hh, e], [a + g, yy(e), e], [a - g, yy(e), e]]), uv, carp(c, 1.1), [0.9, 5, 9, 9]);
      }
    }
    return { yE, yM };
  }
  // Kırma çatı (ayrı duran evler); arka yüzü örülmez. F: cephe ortası
  function kirmaCati(P, F, { w, dp, y, egim, so, renk, boya = BEYAZ }) {
    const W = w / 2 + so, D = dp / 2 + so, kisa = Math.min(W, D), bO = -dp / 2, yE = y - so * egim, yM = yE + kisa * egim, k = KAL, Y = P.cati;
    const T = (a, yy, b) => F.yer(a, yy + k, bO + b), FL = T(-W, yE, D), FR = T(W, yE, D), BR = T(W, yE, -D), BL = T(-W, yE, -D);
    if (W >= D) { const m0 = T(-(W - kisa), yM, 0), m1 = T(W - kisa, yM, 0); if (W - D > 0.02) { catiYuz(Y, [FL, FR, m1, m0], renk, r() * 4); mahya(P, m0, m1, F, renk); } else catiYuz(Y, [FL, FR, m0], renk, r() * 4); catiYuz(Y, [FR, BR, m1], renk); catiYuz(Y, [BL, FL, m0], renk); }
    if (W >= D) catiYuz(Y, W - D > 0.02 ? [BR, BL, T(-(W - kisa), yM, 0), T(W - kisa, yM, 0)] : [BR, BL, T(0, yM, 0)], renk);
    else { const m0 = T(0, yM, D - kisa), m1 = T(0, yM, -(D - kisa)); catiYuz(Y, [BR, BL, m1], renk); catiYuz(Y, [FL, FR, m0], renk, r() * 4); catiYuz(Y, [FR, BR, m1, m0], renk); catiYuz(Y, [BL, FL, m0, m1], renk); }
    const kenar = [[[-W, D], [W, D], [w / 2, dp / 2], [-w / 2, dp / 2]], [[W, D], [W, -D], [w / 2, -dp / 2], [w / 2, dp / 2]], [[W, -D], [-W, -D], [-w / 2, -dp / 2], [w / 2, -dp / 2]], [[-W, -D], [-W, D], [-w / 2, dp / 2], [-w / 2, -dp / 2]]];
    for (const [p, q, q2, p2] of kenar) {
      const L = Math.hypot(q[0] - p[0], q[1] - p[1]), A = (s, yy) => F.yer(s[0], yy, bO + s[1]);
      seritYuz(P.atlas, 'ucu', [A(p, yE - 0.03), A(q, yE - 0.03), A(q, yE + k), A(p, yE + k)], -L / 2, L / 2, boya, [0.8, 5, 9, 9]);
      seritYuz(P.atlas, 'mertek', [A(p2, y), A(q2, y), A(q, yE), A(p, yE)], -L / 2 + so, L / 2 - so, boya, [[0.6, 5, 9, 9], [0.6, 5, 9, 9], [0.95, 5, 9, 9], [0.95, 5, 9, 9]], L / 2, -L / 2);
    }
    return { yE, yM };
  }
  function baca(P, F, a, b, yAlt, yUst, g, der, renk, sade = false) {
    kutuM(P.duvar, K_SIVA, F, a - g / 2, a + g / 2, yAlt, yUst, b - der / 2, b + der / 2, 'oslr', renk, yAlt - 3);
    kutuA(P.atlas, 'tas', F, a - g / 2 - 0.07, a + g / 2 + 0.07, yUst, yUst + 0.08, b - der / 2 - 0.07, b + der / 2 + 0.07, 'osla', TAS_GRI);
    if (P.kar) { const A = [0, 0.12, 0.5, 0.88, 1], n = (u, w) => F.yer(a + (u - 0.5) * (g + 0.12), yUst + 0.08, b + (0.5 - w) * (der + 0.12)); P.kar.izgara(A, A, n, (x, z, u, w) => (Math.min(u, 1 - u, w, 1 - w) < 0.01 ? -0.01 : Math.min(u, 1 - u, w, 1 - w) < 0.2 ? 0.055 : 0.075)); }
    if (sade) return;
    kutuA(P.atlas, 'tas', F, a - g / 2 + 0.04, a + g / 2 - 0.04, yUst + 0.08, yUst + 0.27, b - der / 2 + 0.04, b + der / 2 - 0.04, 'osl', [0.05, 0.045, 0.04]);
    const kr = [1.35, 1.32, 1.3], y = yUst + 0.27, W = g / 2 + 0.10, D = der / 2 + 0.10, kiremitli = r() < 0.7;
    kutuA(P.atlas, 'tas', F, a - W, a + W, y, y + (kiremitli ? 0.04 : 0.07), b - D, b + D, 'osla', kiremitli ? [0.50, 0.33, 0.25] : TAS_GRI);
    if (!kiremitli) return;
    P.cati.yuz(dunya(F, [[a - W, y + 0.04, b + D], [a + W, y + 0.04, b + D], [a + W, y + 0.2, b], [a - W, y + 0.2, b]]), [[0, 0], [2 * W * K_KIREMIT, 0], [2 * W * K_KIREMIT, 0.08], [0, 0.08]], kr, EK);
    for (const q of [[[a + W, y + 0.04, b + D], [a + W, y + 0.04, b - D], [a + W, y + 0.2, b]], [[a - W, y + 0.04, b - D], [a - W, y + 0.04, b + D], [a - W, y + 0.2, b]]]) P.cati.yuz(dunya(F, q), [[0, 0], [0.1, 0], [0.05, 0.05]], carp(kr, 0.9), EK);
  }

  // ------------------------------------------------------------ ev
  // Arkasında gerçek hacim olan açıklık (revak, çatı galerisi): arka duvar, tavan, yan duvarlar
  // Kemerlerden içeri düşen güneş. Gölge haritası 25 cm'lik karelerle okunduğundan kemerin gölgesi basamak basamak çıkıyordu; arka duvarda ve
  // üstündeki kapılarda ışıklı alan kemerin biçiminden hesaplanır. Köşeye yazılan: ek.z = 100 + 20 j + u, ek.w = v; (u, v) noktanın, güneşin
  // yönünde kaydırılmış kemere göre yeri (yarım açıklık ve kemer yüksekliği 1 sayılır), j duvar kalınlığının yandan kestiği pay.
  function kemerIsigi(F, kemerler, D, on) {
    const L = kemerler.map((o) => { const h = Math.min(o.kemer, o.y1 - o.y0), g = (o.a1 - o.a0) / 2; return { m: (o.a0 + o.a1) / 2 - F.yan * D, g, yU: o.y1 - h - F.ust * D, h, j: 5 + kis(Math.round(F.yan * on / g * 10), -5, 5) }; });
    return { sinir: L.slice(1).map((l, i) => (l.m + L[i].m) / 2), alt: kemerler[0].y0 - F.ust * D, ek: (i, a, y) => [100 + 20 * L[i].j + kis((a - L[i].m) / L[i].g, -9.5, 9.5), (y - L[i].yU) / L[i].h] };
  }
  function kemerliYuz(Y, F, I, a0, a1, y0, y1, b, uv, renk, ao, yz) {      // yüz, kemerlerin payına göre bölünür
    const xs = [a0, ...I.sinir.filter((q) => q > a0 + 0.02 && q < a1 - 0.02), a1], ys = I.alt > y0 + 0.02 && I.alt < y1 - 0.02 ? [y0, I.alt, y1] : [y0, y1];
    for (let i = 0; i < xs.length - 1; i++) for (let k = 0; k < ys.length - 1; k++) {
      const no = I.sinir.filter((q) => q <= (xs[i] + xs[i + 1]) / 2).length, golgede = ys[k + 1] <= I.alt + 0.02, q = [[xs[i], ys[k]], [xs[i + 1], ys[k]], [xs[i + 1], ys[k + 1]], [xs[i], ys[k + 1]]];
      Y.yuz(dunya(F, q.map((p) => [p[0], p[1], b])), q.map((p) => uv(p[0], p[1])), renk, q.map((p) => [ao(p[1]), p[1] - yz, ...(golgede ? [209, 9] : I.ek(no, p[0], p[1]))]));
    }
  }
  function icHacim(P, Y, K, F, { a0, a1, y0, y1, on, der, renk, yz, dolgular, kemerler }) {
    const b = -on - der, koyu = carp(renk, 0.92), e = (k, y) => [k, y - yz, 209, 9];      // yan duvarlar: doğrudan güneş yok
    kemerliYuz(Y, F, kemerIsigi(F, kemerler, on + der, on), a0, a1, y0, y1, b, (a, y) => [a * K, y * K], koyu, (y) => 0.55 - 0.21 * (y - y0) / (y1 - y0), yz);
    Y.yuz(dunya(F, [[a0, y0, -on], [a0, y0, b], [a0, y1, b], [a0, y1, -on]]), [[0, y0 * K], [der * K, y0 * K], [der * K, y1 * K], [0, y1 * K]], koyu, [e(0.6, y0), e(0.45, y0), e(0.3, y1), e(0.4, y1)]);
    Y.yuz(dunya(F, [[a1, y0, b], [a1, y0, -on], [a1, y1, -on], [a1, y1, b]]), [[der * K, y0 * K], [0, y0 * K], [0, y1 * K], [der * K, y1 * K]], koyu, [e(0.45, y0), e(0.6, y0), e(0.4, y1), e(0.3, y1)]);
    seritYuz(P.atlas, 'mertek', dunya(F, [[a0, y1, b], [a1, y1, b], [a1, y1, -on * 0.5], [a0, y1, -on * 0.5]]), a0, a1, BEYAZ, [0.42, 5, 9, 9]);
    for (const g of dolgular) {
      const [u0, v0, u1, v1] = hucre(g.ad), p = g.a - g.w / 2, q = y0 + (g.y || 0);
      if (P.atlas.y) {      // yanan dükkânın ışığı revağın içine ve önündeki taşlığa düşer
        yanan = yakan(g.ad, F, g.a, q);
        if (yanan[0] > 0 && (g.ad === 'dukkan' || der > 2)) { const k = F.yer(g.a, 0, b + 1.25); kaynakEkle({ x: k[0], y: q + 2.15, z: k[2], guc: (g.ad === 'dukkan' ? 3.4 : 1.5) * yanan[0], r: 9 }); }
      }
      kemerliYuz(P.atlas, F, kemerIsigi(F, kemerler, on + der - 0.06, on), p, p + g.w, q, q + g.h, b + 0.06, (a, y) => [u0 + (u1 - u0) * (a - p) / g.w, v0 + (v1 - v0) * (y - q) / g.h], g.renk || BEYAZ, () => 0.5, yz); yanan = [0, 0];
    }
  }

  // E: { P, F, w, dp, y0 (eşik), yz (cephe önündeki yer), kat: [yükseklikler], tip, zeminKat, renk, sev, sol, sag (komşular), … }
  // sev 3: ön sıra (gerçek boşluk + bütün ayrıntı), 2: ikinci sıra ve villa (gerçek boşluk, az ayrıntı), 1: düz pencere
  function ev(E) {
    const { P, F, w, dp, y0, sev } = E, nem = E.nem ?? ara(-0.3, 0.5), tasMi = E.mal === 'tas', Y = tasMi ? P.tas : P.duvar, K = tasMi ? K_TAS : K_SIVA, renk = E.renk, sr = E.sr, kay = r() * 9, W = w / 2;
    const yS = y0 + E.kat.reduce((p, q) => p + q, 0) + 0.18, yz = E.yz ?? y0, taban = Math.min(yz, E.enAlt ?? yz) - (E.gomme ?? 1.0), egim = E.egim ?? ara(0.33, 0.42), so = E.so ?? ara(0.55, 0.85);
    const kr = E.kiremit || kiremitRengi(), B = [], sonra = [];
    const pj = E.pj || (E.pj = pjSec()), n = E.n || Math.max(1, Math.round((w - 0.5) / 2.65)), ax = (j) => -W + w * (j + 0.5) / n;
    const pw = E.pw ?? ara(0.94, 1.06), icAd = E.ic || (r() < 0.7 ? 'pencere' : 'pencereKahve'), soveTur = E.soveTur || sec(['kas', 'bant', 'bant', 'yok']);
    const kapiRenk = E.kapiRenk || sec([[0.86, 0.90, 0.96], [0.62, 0.66, 0.72], [0.42, 0.95, 0.86], [0.55, 0.88, 1.35], [0.92, 0.55, 0.50], [1.15, 1.22, 1.30]]);
    const durumSec = () => { const t = r(); return t < 0.60 ? 'acik' : t < 0.76 ? 'yari' : t < 0.92 ? 'kapali' : 'tek'; };
    const duzAd = pj.ad === 'kalas' ? ['duzTas', 'duzTas', 'kapaliKahve'] : pj.renk[1] > pj.renk[0] * 1.12 ? ['duzYesil', 'duzYesil', 'kapaliYesil', 'duzYesil'] : pj.renk[2] > pj.renk[0] ? ['duzGri', 'duzGri', 'duzGri', 'kapaliYesil'] : ['duzKahve', 'duzKahve', 'kapaliKahve', 'duzKahve'];
    const cam = (a, y, h, gw = pw, panjurlu = true) => {
      if (sev === 1) { const ad = E.duzSabit || sec(duzAd), kpl = ad.startsWith('kapali') || ad === 'duzTas', g = kpl ? gw / 2 + 0.06 : gw / 2 + gw * 0.53; resim(P.atlas, ad, F, a - g, a + g, y, y + h, 0.02, BEYAZ); return; }
      const durum = panjurlu ? durumSec() : 'yok', kpl = durum === 'kapali';
      const o = { a0: a - gw / 2, a1: a + gw / 2, y0: y, y1: y + h, derin: kpl ? 0.075 : E.derin ?? 0.2, ic: kpl ? null : r() < 0.10 ? 'pencereAcik' : r() < 0.35 ? 'pencerePerde' : icAd, duvar: renk, sove: soveTur === 'yok' ? carp(renk, 1.03) : sr };
      B.push(o);
      sonra.push(() => { if (panjurlu) panjurlar(P, F, o, durum, pj.ad, pj.renk, sev === 3); if (sev === 3) { sove(P, F, o, soveTur, sr, durum); if (r() < 0.11 && y > y0 + 2) cicekKutusu(P, F, o); } else kutuA(P.ayr, 'tas', F, o.a0 - 0.08, o.a1 + 0.08, o.y0 - 0.08, o.y0, 0, 0.1, 'oa', sr); });
    };
    const kapi = (a, gw, h, ad, kemer = 0, der = 0.28) => {
      if (sev === 1) { resim(P.atlas, ad, F, a - gw / 2, a + gw / 2, y0, y0 + h, 0.03, BEYAZ, [0.8, 5, 9, 9]); return; }
      const o = { a0: a - gw / 2, a1: a + gw / 2, y0, y1: y0 + h, kemer, derin: der, ic: ad, icRenk: kapiRenk, duvar: renk, sove: sr, n: gw > 2 ? 14 : 8 }; B.push(o);
      if (sev === 2 && E.yz !== undefined && y0 - E.yz > 0.2) sonra.push(() => { const h = (y0 - E.yz) / 2; for (const k of [1, 2]) kutuA(P.ayr, 'tas', F, a - gw / 2 - 0.2 * k, a + gw / 2 + 0.2 * k, y0 - k * h - (k > 1 ? 0.3 : 0), y0 - (k - 1) * h - 0.01, 0, 0.36 * k, 'osl', TAS_GRI); });      // eşik basamakları
      sonra.push(() => { if (kemer) kemerSove(P, F, o, sr); else { for (const [p, q, hh] of [[o.a0 - 0.17, o.a0, 'ol'], [o.a1, o.a1 + 0.17, 'os']]) kutuA(P.ayr, 'tas', F, p, q, y0, o.y1, 0, 0.05, hh, sr); kutuA(P.ayr, 'tas', F, o.a0 - 0.17, o.a1 + 0.17, o.y1, o.y1 + 0.2, 0, 0.06, 'oa', sr); } });
      return o;
    };

    // --- zemin kat ---
    const h0 = E.kat[0], zk = E.zeminKat || 'kapi';
    let kapilar = [];
    if (zk === 'revak') {
      const nb = Math.max(2, Math.round((w - 0.6) / 2.75)), ay = 0.58, gc = (w - ay * (nb + 1)) / nb, tepe = y0 + h0 - 0.42, on = 0.5;
      for (let j = 0; j < nb; j++) { const a0 = -W + ay + j * (gc + ay), o = { a0, a1: a0 + gc, y0, y1: tepe, kemer: Math.min(gc / 2, 1.25), derin: on, ic: null, duvar: renk, sove: sr, n: sev === 3 ? 14 : 8, aoIc: 0.6 }; B.push(o); sonra.push(() => { if (sev === 3) kemerSove(P, F, o, sr, 0.15); }); }
      const ds = []; for (let j = 0; j < nb; j++) { const a = -W + ay + gc / 2 + j * (gc + ay), t = (j + (E.no || 0)) % 3; ds.push(t === 0 ? { ad: 'dukkan', a, w: 2.0, h: 2.5 } : t === 1 ? { ad: 'kapi', a, w: 1.15, h: 2.35 } : { ad: 'balkonKapi', a, w: 1.3, h: 2.3 }); }
      sonra.push(() => icHacim(P, Y, K, F, { a0: -W + 0.14, a1: W - 0.14, y0, y1: y0 + h0 - 0.15, on, der: 2.6, renk, yz, dolgular: ds, kemerler: B.slice(0, nb) }));
    } else if (zk !== 'yok') {
      // öğeler eşit aralıkla dizilir
      const og = { kapi: [], dukkan: [], kayikhane: [] };
      if (zk === 'dukkan') { og.d = w > 8.2 ? ['D', 'k', 'D'] : w > 6 ? ['D', 'k'] : ['D']; if (w <= 6) og.d.push('k'); }
      else if (zk === 'kayikhane') og.d = w > 7 ? ['K', 'k', 'p'] : ['K', 'k'];
      else og.d = n >= 3 ? ['p', 'k', 'p'] : n === 2 ? (r() < 0.5 ? ['k', 'p'] : ['p', 'k']) : ['k'];
      if (sev === 1 && w > 6.5 && n >= 3) og.d = ['p', 'k', 'p'];
      const G = { D: 2.25, K: 2.9, k: 1.1, p: 1.0 }, bos = (w - og.d.reduce((p, q) => p + G[q], 0)) / (og.d.length + 1); let a = -W + bos;
      const kem = r() < 0.6;
      for (const t of og.d) {
        const m = a + G[t] / 2; a += G[t] + bos;
        if (t === 'D') { const o = kapi(m, G.D, Math.min(2.95, h0 - 0.45), 'dukkan', 0.95, 0.32); if (o && E.tente && r() < 0.85) sonra.push(() => tente(P, F, m - 1.35, m + 1.35, y0 + Math.min(2.95, h0 - 0.45) - 0.02, 1.25, 0.62, E.tente)); kapilar.push(m); }
        else if (t === 'K') { kapi(m, G.K, Math.min(3.0, h0 - 0.4), 'kayikhane', 1.05, 0.4); kapilar.push(m); }
        else if (t === 'k') { kapi(m, G.k, kem ? 2.5 : 2.3, E.kapiAd || 'kapi', kem ? 0.55 : 0); kapilar.push(m); }
        else cam(m, y0 + 1.05, 1.25, 0.9, sev !== 3 || r() < 0.5);
      }
    }
    // --- üst katlar ---
    let y = y0 + h0;
    for (let k = 1; k < E.kat.length; k++) {
      const h = E.kat[k], son = k === E.kat.length - 1;
      if (son && E.tip === 'loggia' && sev > 1) {
        const nb = Math.max(2, Math.round((w - 0.5) / 2.0)), ay = 0.34, gc = (w - 0.9 - ay * (nb - 1)) / nb, on = 0.3, yT = y + h - 0.12, yA = y + 0.1, ust = [];
        for (let j = 0; j < nb; j++) { const a0 = -W + 0.45 + j * (gc + ay), o = { a0, a1: a0 + gc, y0: y + 0.92, y1: yT - 0.12, kemer: Math.min(gc / 2, 0.7), derin: on, ic: null, duvar: renk, sove: carp(sr, 0.97), n: sev === 3 ? 10 : 6, aoIc: 0.65 }; B.push(o); ust.push(o); if (sev === 3) sonra.push(() => { kutuA(P.ayr, 'tas', F, o.a0 - 0.06, o.a1 + 0.06, o.y0 - 0.09, o.y0, 0, 0.09, 'oasl', sr); }); }
        sonra.push(() => icHacim(P, Y, K, F, { a0: -W + 0.14, a1: W - 0.14, y0: yA, y1: yT, on, der: 1.6, renk, yz: y0 - 6, kemerler: ust, dolgular: [{ ad: 'balkonKapi', a: -w * 0.18, w: 1.1, h: 2.1, renk: [0.30, 0.23, 0.17] }, { ad: 'pencereKahve', a: w * 0.2, w: 1.0, h: 1.3, y: 0.85, renk: [0.8, 0.8, 0.8] }] }));
      } else {
        const ph = son && h < 2.75 ? 1.12 : k === 1 ? 1.68 : 1.55, sil = son && h < 2.75 ? 0.95 : 0.86, bal = E.balkon && E.balkon.kat === k ? E.balkon : null;
        for (let j = 0; j < n; j++) {
          const a = ax(j), balkonlu = bal && (bal.tam || j === (bal.j ?? Math.floor(n / 2)));
          if (balkonlu && sev > 1) {
            const gw = pw + 0.08, o = { a0: a - gw / 2, a1: a + gw / 2, y0: y + 0.04, y1: y + 2.42, derin: 0.2, ic: 'balkonKapi', duvar: renk, sove: sr }; B.push(o);
            sonra.push(() => { panjurlar(P, F, o, 'acik', pj.ad, pj.renk, sev === 3); if (sev === 3) kutuA(P.ayr, 'tas', F, o.a0 - 0.2, o.a1 + 0.2, o.y1, o.y1 + 0.16, 0, 0.07, 'oasl', sr); });
          } else cam(a, y + sil, ph);
        }
        if (bal && sev > 1) { const g = bal.tam ? W - 0.35 : bal.gen / 2, m = bal.tam ? 0 : ax(bal.j ?? Math.floor(n / 2)), yb = y + 0.04; sonra.push(() => balkon(P, F, m - g, m + g, yb, bal.der || 0.95, bal)); }
      }
      if (sev === 3 && E.silme && k <= 2) { const yy = y; sonra.push(() => kutuA(P.ayr, 'tas', F, -W, W, yy - 0.08, yy + 0.07, 0, 0.055, 'oasl', sr)); }
      y += h;
    }

    // --- duvarlar ---
    const sacakG = so * egim + so * F.ust + 0.05;
    duvarOr(Y, K, F, { a0: -W, a1: W, y0: taban, y1: yS, bosluk: B, renk, yz: yz + nem, sacakG, kay });
    for (const o of B) boslukIci(P, Y, K, F, o, yz + nem, kay);
    for (const f of sonra) f();
    // subasman: taş ya da koyu sıva bandı; kapıların önünde kesilir
    const subas = E.subTur === 'siva' ? [P.duvar, K_SIVA] : [P.tas, K_TAS], subR = E.subTur === 'siva' ? carp(kar(renk, gri(renk), 0.7), 0.66) : E.tasRenk || TAS_ACIK;
    if (!tasMi && E.subasman !== 0) {
      const yu = y0 + (E.subasman ?? 0.55), ks = sev > 1 ? B.filter((o) => o.y0 < yu).sort((p, q) => p.a0 - q.a0) : [], c = sev === 3 ? 0.05 : 0.06; let k = -W;
      for (const o of [...ks, { a0: W, a1: W }]) { const s = sev === 3 ? 0.19 : 0.05, a1 = o === ks[ks.length] ? W : o.a0 - (o.a0 === W ? 0 : s); if (a1 - k > 0.05) kutuM(...subas, F, k, a1, taban, yu, 0, c, 'o', subR, yz); k = o.a1 + s; }
    }
    if (E.kose && sev === 3) for (const [a, ters] of [[-W, false], [W, true]]) for (let yy = y0 + 0.55; yy < yS - 0.5; yy += 2.9) { const h = Math.min(2.9, yS - 0.1 - yy), [u0, v0, u1, v1] = hucre('kose'), vt = v0 + (v1 - v0) * h / 2.9, q = ters ? [[a - 0.52, yy, 0.022], [a, yy, 0.022], [a, yy + h, 0.022], [a - 0.52, yy + h, 0.022]] : [[a, yy, 0.022], [a + 0.52, yy, 0.022], [a + 0.52, yy + h, 0.022], [a, yy + h, 0.022]]; P.ayr.yuz(dunya(F, q), ters ? [[u1, v0], [u0, v0], [u0, vt], [u1, vt]] : [[u0, v0], [u1, v0], [u1, vt], [u0, vt]], carp(sr, 1.02), EK); }
    // yanlar: komşusu alçaksa ya da yoksa görünür
    const kirma = E.cati === 'kirma', yM0 = kirma ? yS : yS + dp / 2 * egim, acik = {};
    for (const [ad, aci, a] of [['sag', -PI / 2, W], ['sol', PI / 2, -W]]) {
      const kom = E[ad]; acik[ad] = !kom || kom.yM < yM0 - 0.12;
      const S = F.alt(a, -dp / 2, aci), alt = kom ? kis(kom.yS - 0.8, taban, yS) : Math.min(taban, y0 - 1.2), dn = carp(renk, 0.98);
      // komşu cepheler aynı hizada değildir: öne çıkan evin yan yüzü (yoksa aradan gök görünür)
      if (kom) { const g = sev === 3 ? 0.7 : 1.8, q = ad === 'sag' ? -dp / 2 : dp / 2 - g; duvarOr(Y, K, S, { a0: q, a1: q + g, y0: taban, y1: acik[ad] ? alt : yS, renk: dn, yz: yz + nem, sacakG: -9, kay: kay + 3 }); }
      if (!acik[ad]) continue;
      const YB = [], ys = [];
      if (sev === 3 && !kom) {      // geçide, meydana ya da kıyıya bakan yan: gerçek boşluklar
        const m = Math.max(2, Math.round(dp / 3.7)); let yy = y0;
        for (let k = 0; k < E.kat.length; k++) { const son = k === E.kat.length - 1 && E.kat[k] < 2.75; for (let j = 0; j < m; j++) { if (r() < (k ? 0.16 : 0.5)) continue; const aa = -dp / 2 + dp * (j + 0.5) / m, gw = k ? pw : 0.8, b0 = yy + (k ? son ? 0.95 : 0.86 : 1.25), durum = k ? durumSec() : 'yok', kpl = durum === 'kapali', o = { a0: aa - gw / 2, a1: aa + gw / 2, y0: b0, y1: b0 + (k ? son ? 1.12 : 1.55 : 1.0), derin: kpl ? 0.075 : 0.2, ic: kpl ? null : r() < 0.35 ? 'pencerePerde' : icAd, duvar: dn, sove: soveTur === 'yok' ? carp(renk, 1.03) : sr }; YB.push(o); ys.push(() => { if (k) panjurlar(P, S, o, durum, pj.ad, pj.renk, true); sove(P, S, o, soveTur === 'kas' ? 'bant' : soveTur, sr, durum); }); } yy += E.kat[k]; }
        if (E.kose) { const on = ad === 'sag', a = on ? -dp / 2 : dp / 2, [u0, v0, u1, v1] = hucre('kose'); for (let q = y0 + 0.55; q < yS - 0.5; q += 2.9) { const h = Math.min(2.9, yS - 0.1 - q), vt = v0 + (v1 - v0) * h / 2.9, p0 = on ? a : a - 0.52, p1 = on ? a + 0.52 : a, x0 = on ? u0 : u1, x1 = on ? u1 : u0; P.ayr.yuz(dunya(S, [[p0, q, 0.022], [p1, q, 0.022], [p1, q + h, 0.022], [p0, q + h, 0.022]]), [[x0, v0], [x1, v0], [x1, vt], [x0, vt]], carp(sr, 1.02), EK); } }
      }
      duvarOr(Y, K, S, { a0: -dp / 2, a1: dp / 2, y0: alt, y1: yS, bosluk: YB, renk: dn, yz: kom ? yz - 4 : yz + 0.3 + nem, sacakG: kirma ? so * egim : -9, kay: kay + 3 });
      for (const o of YB) boslukIci(P, Y, K, S, o, yz + nem, kay + 3); for (const f of ys) f();
      if (!kirma) { const e = (yy) => [1, yy - yz, 9, 9]; Y.yuz(dunya(S, [[-dp / 2, yS, 0], [dp / 2, yS, 0], [0, yS + dp / 2 * egim, 0]]), [[0, yS * K], [dp * K, yS * K], [dp / 2 * K, (yS + dp / 2 * egim) * K]], dn, [e(yS), e(yS), e(yS + 2)]); }
      if (!kom && !tasMi && E.subasman !== 0) kutuM(...subas, S, -dp / 2, dp / 2, Math.min(taban, y0 - 1.2), y0 + (E.subasman ?? 0.55), 0, 0.05, 'o', subR, yz);
      if (sev === 3 && !kom) continue;
      // yan pencereler: düz
      let yy = y0 + h0; const m = kom ? 1 : Math.max(1, Math.floor(dp / 3.6));
      for (let k = 1; k < E.kat.length; k++) { if (yy + 0.8 > alt + 0.6) for (let j = 0; j < m; j++) { if (r() < (kom ? 0.45 : 0.22)) continue; const ad2 = sec(duzAd), g = ad2.startsWith('kapali') || ad2 === 'duzTas' ? 0.56 : 1.0, aa = -dp / 2 + dp * (j + 0.5) / m + ara(-0.2, 0.2); resim(P.atlas, ad2, S, aa - g, aa + g, yy + 0.86, yy + 2.3, 0.02, BEYAZ, [S.gunes ? 1.1 : 1.6, 5, 9, 9]); } yy += E.kat[k]; }
    }
    { // arka duvar: düz pencereli
      const S = F.alt(0, -dp, PI), dn = carp(renk, 0.95), yA = Math.min(S.zemin(-W, 0), S.zemin(W, 0)); let yy = y0;
      duvarOr(Y, K, S, { a0: -W, a1: W, y0: Math.min(yA, y0) - 0.8, y1: yS, renk: dn, yz: yA, sacakG: 0.1, kay: kay + 6 });
      for (let k = 0; k < E.kat.length; k++) { if (yy + 0.9 > yA + 0.6) for (let j = 0; j < n; j++) { if (r() < 0.38) continue; const ad2 = sec(duzAd), g = ad2.startsWith('kapali') || ad2 === 'duzTas' ? 0.56 : 1.0, aa = ax(j) + ara(-0.15, 0.15); resim(P.atlas, ad2, S, aa - g, aa + g, yy + 0.9, yy + 2.3, 0.02, BEYAZ, [S.gunes ? 1.1 : 1.6, 5, 9, 9]); } yy += E.kat[k]; }
    }
    // --- çatı ---
    const c = kirma ? kirmaCati(P, F, { w, dp, y: yS, egim, so, renk: kr }) : besikCati(P, F, { w, dp, y: yS, egim, so, renk: kr, boya: E.boya, solAcik: acik.sol, sagAcik: acik.sag, yan: E.yanSacak ?? 0.24, mertek: sev === 3, oluklu: sev >= 2 && E.oluk !== false });
    if (sev >= 2 && E.oluk !== false) oluk(P, F, -W - (acik.sol ? 0.2 : 0), W + (acik.sag ? 0.2 : 0), c.yE + 0.10, so, sev === 3 ? W - 0.14 : null, y0, E.olukRenk || sec([[0.36, 0.32, 0.28], [0.28, 0.25, 0.22], [0.40, 0.27, 0.18]]));
    const nb = E.baca ?? (r() < 0.55 ? 1 : 2);
    let a1 = null;
    for (let i = 0; i < nb; i++) { let a = ara(-0.36, 0.36) * w; if (a1 !== null && Math.abs(a - a1) < 1.3) a = a1 + (a1 > 0 ? -1.4 : 1.4); a1 = a; const b = -dp * ara(0.26, 0.46), yc = yS + (kirma ? Math.min(-b, W - Math.abs(a)) : -b) * egim; baca(P, F, a, b, yc - 0.4, Math.max(yc + 0.6, c.yM + ara(0.1, 0.55)), ara(0.44, 0.68), ara(0.38, 0.48), E.bacaRenk || carp(kar(renk, gri(renk), 0.45), 0.85), sev === 1); }
    dolu(F, -W, W, -dp, 0.1);
    E.yS = yS; E.yM = c.yM; E.egim = egim;
    return E;
  }

  // ------------------------------------------------------------ köyün renk ve malzeme seçimi
  let sonRenk = [];
  const renkNo = [], renkFark = (a, b) => Math.hypot(...a.map((v, i) => Math.sqrt(v) - Math.sqrt(b[i])));
  function renkSec() {        // bitişik iki evden gözle ayrılan ilk renk; yoksa en uzağı
    let en = null, ek = -9, no = 0;
    for (let k = 0; k < 14; k++) {
      const i = Math.floor(r() * SIVA.length), c = carp(kar(SIVA[i], gri(SIVA[i]), ara(0.14, 0.46)), ara(0.90, 1.08)), p = Math.min(...sonRenk.map((q, j) => renkFark(c, q) - (j ? 0.13 : 0.07)), 9);
      if (p > ek) { ek = p; en = c; no = i; } if (p >= 0) break;
    }
    sonRenk = sonRenk.length < 2 ? [sonRenk[0] || en, en] : [sonRenk[1], en]; renkNo.push(no); return en;
  }
  const soveRengi = () => kar(sec([TAS_ACIK, TAS_GRI, R('#e6dfd0')]), R('#d8c8ae'), r() * 0.5);

  // ============================================================ KÖY
  let binaSayisi = 0;
  const KOY_Y = RK.ust, ON_D = 7.6;
  // geçitler: sahilden yukarı çıkan dar sokaklar (s0, s1); ortada meydan
  const GECIT = [[-79.5, -76.8], [-41.2, -38.4], [39.0, 41.8], [81.0, 83.7]];

  // yukarı çıkan yol (s, d); önce işaretlenir ki evler üstüne gelmesin
  const YOL = [[118.6, 7.5], [120.6, 15], [120.4, 26], [113, 36], [100, 42.4], [80, 45.6], [58, 46.6], [40, 47.4], [27, 51], [19.5, 58], [21, 66], [32, 69.6], [50, 69.8], [75, 70.6], [97, 74], [111, 83], [112.5, 94], [101, 102.5], [80, 106], [50, 110], [20, 115], [-12, 121], [-38, 126], [-52, 134], [-55, 146], [-43, 156], [-10, 163], [30, 170], [58, 180]];
  const yolNokta = (() => {
    const e = new THREE.CatmullRomCurve3(YOL.map(([s, d]) => { const p = nokta(s, d); return new THREE.Vector3(p.x, 0, p.z); }), false, 'centripetal'), n = Math.round(e.getLength() / 4.6);
    return e.getSpacedPoints(n);
  })();
  for (let i = 0; i < yolNokta.length - 1; i++) doluCubuk([yolNokta[i].x, yolNokta[i].z], [yolNokta[i + 1].x, yolNokta[i + 1].z], 1.95);

  // kilisenin yeri (eskisiyle aynı)
  const kilP = nokta(0, 36), KF = new Cerceve(kilP.x + kilP.nx * (6 - 11.5), kilP.z + kilP.nz * (6 - 11.5), -kilP.nx, -kilP.nz), KW = 11, KD = 23;
  dolu(KF, -KW / 2 - 0.6, KW / 2 + 0.6, -KD, 1.9); dolu(KF, KW / 2 + 0.8, KW / 2 + 6.1, -KD + 0.9, -KD + 6.2);
  // meydan ve geçitler
  { const p = cepheCercevesi(-10.5, 10.5, 7.4); dolu(p.F, -p.w / 2, p.w / 2, -23, 0); }
  for (const s of [-15.5, 15]) { const p = nokta(s, 21), q = nokta(s, 45); doluCubuk([p.x, p.z], [q.x, q.z], 1.7); }      // kilisenin iki yanındaki döşeli aralık
  for (const [s0, s1] of GECIT) { const p = nokta((s0 + s1) / 2, 7.4), q = nokta((s0 + s1) / 2, 46); doluCubuk([p.x, p.z], [q.x, q.z], (s1 - s0) / 2 - 0.35); }

  // --- ön sıra: her ev elle seçilmiştir. [tip, en, katlar, zemin kat, ek] ---
  const ON_SIRA = [
    { s0: -112, s1: -79.5, ev: [
      ['genis', 10.2, [3.5, 3.2, 2.9], 'kapi', { balkon: { kat: 1, gen: 2.5, cicek: true }, kose: true, silme: true, soveTur: 'kas' }],
      ['dar', 5.5, [3.5, 3.1, 3.0, 2.6], 'dukkan', { tente: 'tenteB' }],
      ['loggia', 8.8, [3.6, 3.1, 3.0, 2.85], 'kayikhane', { silme: true }],
      ['sira', 7.6, [3.4, 3.0, 2.6], 'kapi', { balkon: { kat: 1, tam: true, ahsap: true, der: 1.05 }, soveTur: 'yok' }]] },
    { s0: -76.8, s1: -41.2, ev: [
      ['sira', 7.4, [3.5, 3.2, 3.0], 'dukkan', { tente: 'tenteA', soveTur: 'bant' }],
      ['revak', 11.4, [3.7, 3.2, 3.0, 2.6], 'revak', { silme: true, soveTur: 'kas', balkon: { kat: 1, gen: 2.3 } }],
      ['dar', 5.0, [3.3, 3.0, 2.9], 'kapi', { balkon: { kat: 2, j: 0, gen: 1.6, der: 0.7, cicek: true } }],
      ['genis', 11.2, [3.6, 3.3, 3.1, 2.7], 'dukkan', { balkon: { kat: 1, gen: 3.0, cicek: true }, silme: true, kose: true, soveTur: 'kas', tente: 'tenteB', n: 3 }]] },
    { s0: -38.4, s1: -10.6, ev: [
      ['dar', 5.4, [3.4, 3.0, 2.9, 2.5], 'kapi', { soveTur: 'bant' }],
      ['sira', 7.3, [3.5, 3.1, 2.8], 'dukkan', { tente: 'tenteA', balkon: { kat: 1, j: 1, gen: 2.0 } }],
      ['dar', 4.9, [3.4, 3.1, 3.0, 2.8], 'kapi', { soveTur: 'yok' }],
      ['revak', 10.0, [3.7, 3.2, 3.0], 'revak', { silme: true, soveTur: 'bant', kose: true, no: 1 }]] },
    { s0: 10.6, s1: 39.0, ev: [
      ['genis', 10.0, [3.6, 3.3, 3.0, 2.6], 'dukkan', { balkon: { kat: 1, gen: 2.8 }, silme: true, soveTur: 'kas', tente: 'tenteA' }],
      ['dar', 4.9, [3.3, 2.9, 2.7], 'kapi', { soveTur: 'bant' }],
      ['loggia', 7.8, [3.5, 3.1, 2.8], 'kayikhane', { soveTur: 'bant' }],
      ['dar', 5.5, [3.5, 3.1, 3.0, 2.6], 'dukkan', { balkon: { kat: 2, j: 1, gen: 1.7, der: 0.75, cicek: true } }]] },
    { s0: 41.8, s1: 81.0, ev: [
      ['sira', 7.1, [3.4, 3.0, 2.8], 'kapi', { balkon: { kat: 1, tam: true, ahsap: true, der: 1.1, cicek: true } }],
      ['dar', 5.0, [3.5, 3.2, 3.0, 2.7], 'kayikhane', { soveTur: 'bant' }],
      ['revak', 11.0, [3.7, 3.3, 2.9], 'revak', { silme: true, soveTur: 'kas', no: 2, balkon: { kat: 1, gen: 2.4, cicek: true } }],
      ['sira', 6.6, [3.4, 3.0, 2.9, 2.5], 'dukkan', { tente: 'tenteB', soveTur: 'yok' }],
      ['genis', 9.6, [3.5, 3.2, 2.9], 'kapi', { kose: true, soveTur: 'kas', balkon: { kat: 1, gen: 2.6 } }]] },
    { s0: 83.7, s1: 112, ev: [
      ['dar', 5.4, [3.4, 3.1, 2.9, 2.6], 'kapi', { balkon: { kat: 1, j: 0, gen: 1.6, der: 0.75 } }],
      ['loggia', 9.0, [3.6, 3.2, 3.0, 2.9], 'dukkan', { tente: 'tenteA', silme: true, soveTur: 'kas' }],
      ['sira', 6.6, [3.4, 3.0, 2.6], 'kapi', { soveTur: 'bant' }],
      ['genis', 8.4, [3.4, 2.9], 'kayikhane', { soveTur: 'yok', n: 3 }]] },
  ];
  const kur3 = (dizi, sev, d, kurucu) => { for (let i = 0; i < dizi.length; i++) { const E = dizi[i]; E.sol = dizi[i - 1] || null; E.sag = dizi[i + 1] || null; } };
  // Bir sıra evin üst kotları önceden hesaplanır ki komşusundan yüksek kalan yan duvar örülebilsin
  const kotla = (E) => { E.egim = E.egim ?? ara(0.33, 0.42); E.yS = E.y0 + E.kat.reduce((p, q) => p + q, 0) + 0.18; E.yM = E.yS + E.dp / 2 * E.egim; };
  for (const parca of ON_SIRA) {
    const top = parca.ev.reduce((p, q) => p + q[1], 0), k = (parca.s1 - parca.s0) / top, dizi = []; let s = parca.s0;
    for (const [tip, en, kat, zeminKat, ek] of parca.ev) {
      const s1 = s + en * k, m = (s + s1) / 2, { F, w } = cepheCercevesi(s, s1, ON_D + (r() < 0.45 ? 0 : ara(0.05, 0.4)));
      const E = { P: parcaBul(m), F, w: w + 0.015, dp: ara(9.2, 11.2), y0: KOY_Y, yz: KOY_Y, kat: kat.map((h) => h * ara(0.985, 1.02)), tip, zeminKat, renk: renkSec(), sr: soveRengi(), sev: 3, gomme: 0.9, ...sec([{}, { subasman: 0.85 }, { subasman: 0.7, subTur: 'siva' }, { subasman: 0 }, { subasman: 0.45 }, { subasman: 0.95, subTur: 'siva' }]), n: tip === 'dar' ? 2 : undefined, s0: s, s1, ...ek };
      kotla(E); dizi.push(E); s = s1;
    }
    kur3(dizi); for (const E of dizi) { ev(E); binaSayisi++; }
    parca.dizi = dizi;
  }

  // --- ikinci sıra: ön sıranın üstünden görünen katlarda gerçek boşluk ---
  sonRenk = [];
  const IKI = [[-110, -79.5], [-76.8, -41.4], [-38.2, -17.5], [18, 38.8], [42, 80.8], [83.9, 103]];
  for (const [b0, b1] of IKI) {
    const dizi = []; let s = b0;
    while (b1 - s > 4.6) {
      let en = Math.min(b1 - s, ara(5.2, 9.6)); if (b1 - s - en < 4.6) en = b1 - s;
      if (en > 10.5) en /= 2;
      const tip = en < 6 ? 'dar' : en > 8 && r() < 0.35 ? 'loggia' : 'sira', { F, w } = cepheCercevesi(s, s + en, 25.5 + ara(-0.6, 0.8)), yz = F.zemin(0, 0.5), y0 = yz + 0.35, nk = r() < 0.45 ? 4 : 3;
      const kat = [3.1, 3.0, 2.9, 2.6].slice(0, nk).map((h) => h * ara(0.97, 1.03));
      const E = { P: parcaBul(s + en / 2), F, w: w + 0.015, dp: ara(8.6, 10), y0, yz, enAlt: yz, kat, tip, zeminKat: 'kapi', renk: renkSec(), sr: soveRengi(), sev: 2, n: tip === 'dar' ? 2 : undefined, soveTur: 'bant', balkon: en > 7 && r() < 0.4 ? { kat: nk - 1, gen: 2.2 } : null };
      kotla(E); dizi.push(E); s += en;
    }
    kur3(dizi); for (const E of dizi) { ev(E); binaSayisi++; }
  }

  // --- arka sıralar: seyrek, bahçeli; kimi taş ev ---
  const tekEv = (s, d, w, dp, kat, ek = {}) => {
    const p = nokta(s, d), dn = ek.don ?? ara(-0.12, 0.12), c = Math.cos(dn), q = Math.sin(dn), nx = -(p.nx * c - p.nz * q), nz = -(p.nx * q + p.nz * c), F = new Cerceve(p.x, p.z, nx, nz);
    if (!ek.zorla && !sigarMi(F, w, dp, ek.pay ?? 1.6)) return null;
    let en = 1e9, on = 1e9; for (const a of [-w / 2, 0, w / 2]) { on = Math.min(on, F.zemin(a, 0.3)); for (const b of [0, -dp / 2, -dp]) en = Math.min(en, F.zemin(a, b)); }
    const y0 = on + (ek.yuksel ?? 0.45);
    const E = { P: ek.P || parcaBul(s), F, w, dp, y0, yz: on, enAlt: en, gomme: 1.2, kat, tip: 'tek', renk: ek.mal === 'tas' ? carp(TAS_ACIK, ara(0.95, 1.2)) : renkSec(), sr: soveRengi(), sev: 1, ...ek };
    // önündeki düzlüğü taşıyan alçak taş set (ev çimenin üstüne konmuş gibi durmasın)
    const g = w / 2 + 1.0, sd = ek.set ?? ara(2.4, 3.6), yer = [-g, 0, g].flatMap((a) => [sd, sd / 2].map((b) => F.yer(a, 0, b)));
    if (yer.every((p) => enYakin(p[0], p[2]) > 0.6)) {
      const zz = yer.map((p) => zemin(p[0], p[2])), zA = Math.min(...zz), yU = y0 - 0.14;
      if (yU - zA > 0.3) { kutuM(E.P.tas, K_TAS, F, -g, g, zA - 0.6, yU, -0.4, sd, 'osl', carp(TAS_ACIK, ara(0.55, 0.75)), zA); dolu(F, -g, g, 0, sd + 0.25); }
    }
    ev(E); binaSayisi++; return E;
  };
  sonRenk = [];
  for (const [d, yari] of [[51.5, 112], [75, 104], [90.5, 84]]) {
    let s = -yari;
    while (s < yari) {
      const tas = r() < 0.28, w = tas ? ara(5.2, 7) : ara(6.2, 10), kat = tas ? [2.7, 2.6] : [3.0, 2.9, 2.7].slice(0, r() < 0.68 ? 3 : 2);
      const E = tekEv(s + w / 2, d + ara(-2.5, 3.2), w, ara(7.5, 9.5), kat, { mal: tas ? 'tas' : 'siva', pj: tas ? { ad: 'kalas', renk: PANJUR[3] } : undefined, kapiAd: tas ? 'kalasKapi' : 'kapi', cati: r() < 0.35 ? 'kirma' : 'besik', baca: 1 });
      s += E ? w + (r() < 0.45 ? 0.4 : ara(2.5, 8)) : 2.5;
    }
  }

  // --- yamaçta gösterişli villa: önünde set ve iki servi sırası ---
  const agacYerleri = [], agacEkle = (s, d, tur, boy, pay = 1.2) => { const p = nokta(s, d); if (enYakin(p.x, p.z) < pay || agacYerleri.some((a) => Math.hypot(a.x - p.x, a.z - p.z) < 2.2)) return; agacYerleri.push({ x: p.x, z: p.z, tur, boy: +boy.toFixed(1) }); };
  {
    const sV = -77, dV = 136, p = nokta(sV, dV), F = new Cerceve(p.x, p.z, -p.nx, -p.nz), P = parcaBul(sV), w = 17, dp = 11, on = F.zemin(0, 7), y0 = F.zemin(0, 0) + 0.7, renk = kar(R('#e3cfa6'), R('#e6dcc8'), 0.35), sr = R('#ded5c3');
    // orta gövde öne çıkar
    const ort = { P, F: F.alt(0, 0.9, 0), w: 6.6, dp: 11, y0, yz: y0, enAlt: on, gomme: 2.2, kat: [3.7, 3.4, 3.0], tip: 'loggia', zeminKat: 'revak', renk, sr, sev: 2, n: 3, balkon: { kat: 1, tam: true, der: 1.1 }, cati: 'kirma', so: 0.7, egim: 0.36, baca: 0, subasman: 0.5, pj: { ad: 'panjur', renk: PANJUR[1] }, derin: 0.22 };
    for (const yon of [-1, 1]) ev({ ...ort, F: F.alt(yon * 5.9, 0, 0), w: 5.25, dp: 10, kat: [3.7, 3.4], tip: 'tek', zeminKat: 'kapi', kapiAd: 'balkonKapi', n: 2, balkon: null, baca: 1, sol: null, sag: null });
    ev(ort); binaSayisi++;
    // önündeki set: korkuluklu
    const T = F.alt(0, 8.2, 0), yt = y0 - 0.12, G = 12; kutuM(P.tas, K_TAS, T, -G, G, T.zemin(0, 0.3) - 1.1, yt, -8, 0, 'osl', TAS_ACIK, T.zemin(0, 0.3)); kutuA(P.atlas, 'tas', T, -G - 0.1, G + 0.1, yt, yt + 0.12, -0.5, 0.1, 'oasl', TAS_GRI);
    for (let i = 0; i <= 8; i++) kutuA(P.ayr, 'tas', T, -G + i * 3 - 0.18, -G + i * 3 + 0.18, yt + 0.12, yt + 1.0, -0.36, 0, 'osl', TAS_GRI); kutuA(P.ayr, 'tas', T, -G, G, yt + 0.86, yt + 1.0, -0.32, -0.04, 'oa', TAS_GRI); kutuA(P.ayr, 'tas', T, -G, G, yt + 0.12, yt + 0.5, -0.24, -0.12, 'o', carp(TAS_GRI, 0.8));
    dolu(T, -G, G, -8, 0.2);
    for (const yon of [-1, 1]) for (let i = 0; i < 6; i++) agacEkle(sV + yon * 5.2, dV - 11.5 - i * 4.6, 'servi', ara(9, 12), 1.0);
    for (const yon of [-1, 1]) agacEkle(sV + yon * 15.5, dV - 2, 'genis', ara(9, 11));
  }
  // --- dağınık evler ---
  sonRenk = [];
  for (const [s, d, w, dp, nk, tur] of [[-131, 30, 9, 8, 2, 0], [-124, 58, 8, 7.5, 3, 0], [-116, 92, 10.5, 9, 2, 0], [-140, 108, 7, 6.5, 2, 1], [-34, 98, 11, 9, 3, 0], [-8, 101, 8.4, 8, 2, 0], [30, 92, 9.6, 8.5, 3, 0], [64, 93, 7, 6.5, 2, 1], [70, 126, 11.5, 9, 3, 0], [106, 118, 9, 8, 2, 0], [130, 52, 9.6, 8, 3, 0], [139, 84, 8, 7.5, 2, 0], [16, 137, 10, 8.5, 2, 0], [-18, 143, 8, 7.5, 2, 0], [96, 150, 7.4, 7, 2, 1], [-112, 152, 9, 8, 2, 0], [44, 146, 8.4, 7.5, 2, 0]])
    tekEv(s + ara(-2, 2), d + ara(-1.5, 1.5), w, dp, [3.0, 2.9, 2.6].slice(0, nk), { mal: tur ? 'tas' : 'siva', pj: tur ? { ad: 'kalas', renk: PANJUR[3] } : undefined, kapiAd: tur ? 'kalasKapi' : 'kapi', cati: tur || r() < 0.3 ? 'besik' : 'kirma', so: 0.6, baca: 1, don: ara(-0.3, 0.3), pay: 2.2, zeminKat: !tur && w > 9 && r() < 0.6 ? 'revak' : 'kapi', sev: !tur && w > 9 ? 2 : 1, oluk: false });

  // ------------------------------------------------------------ kilise ve çan kulesi
  {
    const P = KOY[1], F = KF, W = KW / 2, dp = KD, zy = []; for (const a of [-W, 0, W]) for (const b of [0, -dp / 2, -dp]) zy.push(F.zemin(a, b));
    const en = Math.min(...zy), ek = Math.max(...zy), z0 = en + 0.3 * (ek - en), ust = z0 + 11.5, onY = F.zemin(0, 1), krem = R('#dcc9a0'), acik = R('#e2d8c0'), tr = R('#d9d0be'), Y = P.duvar, K = K_SIVA, egim = 0.5, yM = ust + W * egim;
    // cephe: kapı, gül pencere ve iki yan pencere gerçek girinti
    const RG = 1.35, gulY = z0 + 8.1, gul = { a0: -RG, a1: RG, y0: gulY - RG, y1: gulY + RG }, kapiO = { a0: -1.15, a1: 1.15, y0: z0, y1: z0 + 3.7, derin: 0.5, ic: 'kiliseKapi', duvar: krem, sove: tr };
    const yanlar = [-1, 1].map((q) => ({ a0: q * 3.75 - 0.5, a1: q * 3.75 + 0.5, y0: z0 + 4.3, y1: z0 + 6.9, kemer: 0.5, n: 6, derin: 0.32, ic: 'kilisePencere', duvar: krem, sove: tr }));
    duvarOr(Y, K, F, { a0: -W, a1: W, y0: onY - 1.2, y1: ust, bosluk: [gul, kapiO, ...yanlar], renk: krem, yz: z0, sacakG: -0.5 });
    boslukIci(P, Y, K, F, kapiO, z0); for (const o of yanlar) { boslukIci(P, Y, K, F, o, z0); kemerSove(P, F, o, tr, 0.16); kutuA(P.ayr, 'tas', F, o.a0 - 0.2, o.a1 + 0.2, o.y0 - 0.12, o.y0, 0, 0.14, 'oasl', tr); }
    { // gül pencere: yuvarlak boşluk
      const n = 28, d = 0.42, q = (t, rr) => [rr * Math.cos(t), gulY + rr * Math.sin(t)], uv = (p) => [p[0] * K, p[1] * K], e = [1, 8, 9, 9];
      for (let i = 0; i < n; i++) {
        const t0 = -i * 2 * PI / n, t1 = -(i + 1) * 2 * PI / n, a = q(t0, RG), b = q(t1, RG), tm = (t0 + t1) / 2, ko = [Math.sign(Math.cos(tm)) * RG, gulY + Math.sign(Math.sin(tm)) * RG];
        Y.yuz(dunya(F, [[a[0], a[1], 0], [b[0], b[1], 0], [ko[0], ko[1], 0]]), [uv(a), uv(b), uv(ko)], krem, e);
        Y.yuz(dunya(F, [[a[0], a[1], -d], [b[0], b[1], -d], [b[0], b[1], 0], [a[0], a[1], 0]]), [[0, 0], [0.1, 0], [0.1, d * K], [0, d * K]], tr, [[0.4, 8, 9, 9], [0.4, 8, 9, 9], [0.9, 8, 9, 9], [0.9, 8, 9, 9]]);
        const a2 = q(t0, RG + 0.26), b2 = q(t1, RG + 0.26), [u0, v0] = hucre('tas'); P.ayr.yuz(dunya(F, [[a[0], a[1], 0.07], [b[0], b[1], 0.07], [b2[0], b2[1], 0.05], [a2[0], a2[1], 0.05]]), [[u0, v0], [u0 + 0.05, v0], [u0 + 0.05, v0 + 0.03], [u0, v0 + 0.03]], tr, EK);
      }
      const gu = d * F.ust, gya = d * Math.abs(F.yan); resim(P.atlas, 'gul', F, -RG, RG, gulY - RG, gulY + RG, -d, BEYAZ, [[0.6, 1, 2 * RG - gu, F.yan > 0 ? 2 * RG - gya : -gya], [0.6, 1, 2 * RG - gu, F.yan > 0 ? -gya : 2 * RG - gya], [0.5, 1, -gu, F.yan > 0 ? -gya : 2 * RG - gya], [0.5, 1, -gu, F.yan > 0 ? 2 * RG - gya : -gya]]);
    }
    // plastırlar, saçaklık, kaide
    kutuM(P.tas, K_TAS, F, -W - 0.12, -1.55, onY - 1.2, z0 + 0.75, 0, 0.2, 'osl', TAS_ACIK, onY); kutuM(P.tas, K_TAS, F, 1.55, W + 0.12, onY - 1.2, z0 + 0.75, 0, 0.2, 'osl', TAS_ACIK, onY);
    for (const a of [-W + 0.42, -2.2, 2.2, W - 0.42]) {
      const g = 0.4; kutuM(Y, K, F, a - g, a + g, z0 + 0.75, ust - 1.15, 0, 0.17, 'osl', acik, z0);
      kutuA(P.ayr, 'tas', F, a - g - 0.07, a + g + 0.07, z0 + 0.75, z0 + 1.0, 0, 0.25, 'osla', tr); kutuA(P.ayr, 'tas', F, a - g - 0.05, a + g + 0.05, ust - 1.5, ust - 1.32, 0, 0.23, 'osla', tr); kutuA(P.ayr, 'tas', F, a - g - 0.1, a + g + 0.1, ust - 1.27, ust - 1.12, 0, 0.29, 'osla', tr);
    }
    kutuA(P.atlas, 'tas', F, -W - 0.1, W + 0.1, ust - 1.12, ust - 0.75, 0, 0.26, 'oasl', tr); kutuM(Y, K, F, -W - 0.06, W + 0.06, ust - 0.75, ust - 0.25, 0, 0.19, 'osl', acik, z0); kutuA(P.atlas, 'tas', F, -W - 0.34, W + 0.34, ust - 0.25, ust, 0, 0.5, 'oasl', tr);
    // alınlık: üçgen duvar ve eğik silmeler
    { const e = [1, 9, 9, 9]; Y.yuz(dunya(F, [[-W, ust, 0.05], [W, ust, 0.05], [0, yM, 0.05]]), [[-W * K, ust * K], [W * K, ust * K], [0, yM * K]], acik, e);
      yuvarlakResim(P.atlas, 'gul', F, 0, ust + 1.12, 0.1, 0.55, tr, [0.7, 5, 9, 9]);
      for (const q of [-1, 1]) { const S = [[q * (W + 0.35), ust - 0.2], [0, yM - 0.03]], h = 0.42, [u0, v0, u1] = hucre('tas'), bb = 0.46, qq = (p, y, b) => F.yer(p[0], p[1] + y, b), uv = [[u0, v0], [u1, v0], [u1, v0 + 0.03], [u0, v0 + 0.03]];
        const k = q > 0 ? [S[1], S[0]] : [S[0], S[1]]; P.atlas.yuz([qq(k[0], 0, bb), qq(k[1], 0, bb), qq(k[1], h, bb), qq(k[0], h, bb)], uv, tr, EK); P.atlas.yuz([qq(k[0], 0, 0.05), qq(k[1], 0, 0.05), qq(k[1], 0, bb), qq(k[0], 0, bb)], uv, tr, [0.5, 5, 9, 9]); } }
    // kapı sövesi ve üstündeki küçük alınlık
    for (const q of [-1, 1]) kutuA(P.ayr, 'tas', F, q * 1.36 - 0.2, q * 1.36 + 0.2, z0, z0 + 3.75, 0, 0.16, 'osl', tr);
    kutuA(P.ayr, 'tas', F, -1.65, 1.65, z0 + 3.75, z0 + 4.15, 0, 0.18, 'oasl', tr); kutuA(P.ayr, 'tas', F, -1.85, 1.85, z0 + 4.15, z0 + 4.3, 0, 0.36, 'oasl', tr);
    { const [u0, v0, u1] = hucre('tas'), y = z0 + 4.3; P.ayr.yuz(dunya(F, [[-1.85, y, 0.3], [1.85, y, 0.3], [0, y + 0.75, 0.3]]), [[u0, v0], [u1, v0], [u0 + 0.05, v0 + 0.05]], tr, EK); }
    // basamaklar
    { const n = Math.max(3, Math.round((z0 - onY) / 0.16)), h = (z0 - onY + 0.02) / n; for (let i = 0; i < n; i++) { const g = 1.9 + (n - i) * 0.30, b = 0.45 + (n - i) * 0.34; kutuA(P.atlas, 'tas', F, -g, g, z0 - (n - i) * h - (i ? 0 : 0.5), z0 - (n - i - 1) * h, 0, b, 'oslu', carp(TAS_GRI, 0.92 + 0.1 * (i % 2))); } }
    // yan duvarlar
    for (const [aci, a] of [[-PI / 2, W], [PI / 2, -W]]) {
      const S = F.alt(a, -dp / 2, aci); duvarOr(Y, K, S, { a0: -dp / 2, a1: dp / 2, y0: en - 1.2, y1: ust, renk: krem, yz: z0, sacakG: 0.2, kay: 5 });
      for (let j = 0; j < 4; j++) { const m = -dp / 2 + 3.5 + j * 5.2; resim(P.atlas, 'kilisePencere', S, m - 0.65, m + 0.65, z0 + 6.1, z0 + 8.7, 0.03); kutuM(Y, K, S, m - 2.6 - 0.3, m - 2.6 + 0.3, en - 1.2, ust - 0.5, 0, 0.22, 'osl', acik, z0); }
    }
    { const S = F.alt(0, -dp, PI); duvarOr(Y, K, S, { a0: -W, a1: W, y0: en - 1.2, y1: ust, renk: krem, yz: z0, sacakG: -9, kay: 2 }); Y.yuz(dunya(S, [[-W, ust, 0], [W, ust, 0], [0, yM, 0]]), [[-W * K, ust * K], [W * K, ust * K], [0, yM * K]], krem, [1, 9, 9, 9]); }
    // çatı: mahya derinliğe koşar
    { const so = 0.55, yE = ust - so * egim, X = W + so, b1 = 0.4, b0 = -dp - 0.3, k = KAL, kr = [1.5, 1.45, 1.4];
      catiYuz(P.cati, dunya(F, [[X, yE + k, b1], [X, yE + k, b0], [0, yM + k + 0.12, b0], [0, yM + k + 0.12, b1]]), kr); catiYuz(P.cati, dunya(F, [[-X, yE + k, b0], [-X, yE + k, b1], [0, yM + k + 0.12, b1], [0, yM + k + 0.12, b0]]), kr);
      for (const q of [-1, 1]) { const g = q > 0 ? [0, X] : [-X, 0], y = q > 0 ? [yM + 0.12, yE] : [yE, yM + 0.12]; P.cati.yuz(dunya(F, [[g[0], y[0] - 0.02, b1], [g[1], y[1] - 0.02, b1], [g[1], y[1] + k, b1], [g[0], y[0] + k, b1]]), [[0, 0], [1.2, 0], [1.2, 0.03], [0, 0.03]], carp(kr, 0.85), EK);
        const S = q > 0 ? [[X, b1], [X, b0]] : [[-X, b0], [-X, b1]], L = b1 - b0; seritYuz(P.atlas, 'ucu', [F.yer(S[0][0], yE - 0.03, S[0][1]), F.yer(S[1][0], yE - 0.03, S[1][1]), F.yer(S[1][0], yE + k, S[1][1]), F.yer(S[0][0], yE + k, S[0][1])], 0, L, BEYAZ, [0.8, 5, 9, 9]);
        seritYuz(P.atlas, 'mertek', [F.yer(q * W, ust, S[0][1]), F.yer(q * W, ust, S[1][1]), F.yer(S[1][0], yE, S[1][1]), F.yer(S[0][0], yE, S[0][1])], 0, L, BEYAZ, [0.5, 5, 9, 9]); } }
    binaSayisi++;

    // --- çan kulesi ---
    const T = F.alt(W + 3.4, -dp + 3.5, 0), kw = 5.0, H = kw / 2, kb = z0 + 27, cy = kb - 6.0, yuzler = [0, -PI / 2, PI, PI / 2].map((aci) => { const s = Math.sin(aci), c = Math.cos(aci); return T.alt(-s * H, c * H, aci); });
    yuzler.forEach((S, i) => {
      duvarOr(Y, K, S, { a0: -H, a1: H, y0: en - 1.2, y1: cy, renk: acik, yz: z0, sacakG: -1 });      // gövde
      if (i !== 2) {
        for (const q of [-1, 1]) kutuM(Y, K, S, q * (H - 0.38) - 0.38, q * (H - 0.38) + 0.38, z0, cy - 0.35, 0, 0.12, q < 0 ? 'os' : 'ol', krem, z0);
        for (const y of [z0 + 6.8, z0 + 13.4]) kutuA(P.ayr, 'tas', S, -H - 0.14, H + 0.14, y, y + 0.22, 0, 0.2, 'oa', tr);
        resim(P.atlas, 'saat', S, -1.15, 1.15, cy - 3.5, cy - 1.2, 0.1); for (const y of [z0 + 4.2, z0 + 10.4]) kutuA(P.atlas, 'tas', S, -0.14, 0.14, y, y + 1.1, 0.01, 0.03, 'o', [0.03, 0.03, 0.032]);
      }
      kutuA(P.atlas, 'tas', S, -H - 0.3, H + 0.3, cy - 0.35, cy, 0, 0.3, 'oa', tr);
      // çan odası: dört yanda gerçek kemer
      const o = { a0: -1.05, a1: 1.05, y0: cy + 1.0, y1: cy + 4.9, kemer: 1.05, n: 10, derin: 0.55, ic: null, duvar: acik, sove: tr, aoIc: 0.6 };
      duvarOr(Y, K, S, { a0: -H, a1: H, y0: cy, y1: kb, bosluk: [o], renk: acik, yz: z0, sacakG: 0 }); boslukIci(P, Y, K, S, o, z0); kemerSove(P, S, o, tr, 0.2);
      const I = S.alt(0, -0.55, PI), oi = { ...o, duvar: carp(acik, 0.8) }; duvarOr(Y, K, I, { a0: -H + 0.55, a1: H - 0.55, y0: cy, y1: kb, bosluk: [oi], renk: carp(acik, 0.8), yz: z0, ao: 0.45 });
      const kp = kemerN(oi, 10); for (let k = 0; k < 10; k++) Y.yuz(dunya(I, [[kp[k][0], kp[k][1], 0], [kp[k + 1][0], kp[k + 1][1], 0], [k < 5 ? oi.a0 : oi.a1, oi.y1, 0]]), [[0, 0], [0.1, 0], [0, 0.1]], carp(acik, 0.8), [0.45, 9, 9, 9]);
      for (const q of [-1, 1]) kutuM(Y, K, S, q * (H - 0.3) - 0.3, q * (H - 0.3) + 0.3, cy, kb - 0.3, 0, 0.1, q < 0 ? 'os' : 'ol', krem, z0);
      kutuA(P.atlas, 'tas', S, -H - 0.22, H + 0.22, kb - 0.3, kb, 0, 0.22, 'oa', tr); kutuA(P.atlas, 'tas', S, -H - 0.45, H + 0.45, kb, kb + 0.3, 0, 0.45, 'oa', tr);
    });
    seritYuz(P.atlas, 'mertek', dunya(T, [[-H, kb - 0.05, -H], [H, kb - 0.05, -H], [H, kb - 0.05, H], [-H, kb - 0.05, H]]), 0, 5, BEYAZ, [0.35, 5, 9, 9]);
    { // çan ve kirişi
      const m = T.yer(0, 0, 0), y = cy + 2.0, pr = [[0.62, 0], [0.56, 0.12], [0.44, 0.35], [0.36, 0.75], [0.30, 1.0], [0.12, 1.12]], n = 10, B = bant('metal'), br = R('#8a7350');
      for (let j = 0; j < pr.length - 1; j++) for (let i = 0; i < n; i++) { const t0 = -i * 2 * PI / n, t1 = -(i + 1) * 2 * PI / n, p = (t, k) => [m[0] + pr[k][0] * Math.cos(t), y + pr[k][1], m[2] + pr[k][0] * Math.sin(t)]; P.atlas.yuz([p(t0, j), p(t1, j), p(t1, j + 1), p(t0, j + 1)], [[0, B.v0], [0.1, B.v0], [0.1, B.v1], [0, B.v1]], br, [0.7, 5, 9, 9]); }
      kutuA(P.atlas, 'ahsap', T, -H + 0.4, H - 0.4, y + 1.12, y + 1.36, -0.13, 0.13, 'orasl', carp(AHSAP, 0.55), 0.6);
    }
    const TF = T.alt(0, H, 0); kirmaCati(P, TF, { w: kw + 0.3, dp: kw + 0.3, y: kb + 0.42, egim: 0.92, so: 0.42, renk: [1.45, 1.42, 1.4] });
    { const y = kb + 0.42 + (H + 0.15) * 0.92 + 0.1; kutuA(P.ayr, 'tas', T, -0.16, 0.16, y - 0.2, y + 0.25, -0.16, 0.16, 'osl', TAS_GRI); kutuA(P.ayr, 'tas', T, -0.035, 0.035, y + 0.25, y + 1.7, -0.035, 0.035, 'osl', DEMIR); kutuA(P.ayr, 'tas', T, -0.38, 0.38, y + 1.15, y + 1.22, -0.035, 0.035, 'oa', DEMIR); }
    for (let k = 0; k < 5; k++) { const p = F.yer(-W - 2.4 - (k % 2) * 1.5, 0, -3 - k * 4.0); agacYerleri.push({ x: p[0], z: p[2], tur: 'servi', boy: +ara(11, 15).toFixed(1) }); }
  }

  // ------------------------------------------------------------ yer: meydan, geçitler, sokaklar, yol, teraslar
  const dos = (Y, q, renk) => Y.yuz(q, q.map((p) => [p[0] * K_DOSE, p[2] * K_DOSE]), renk, [1, 5, 9, 9]);
  const yerY = (x, z, d) => zemin(x, z) + 0.07 + 0.16 * kis((d - 55) / 40, 0, 1);      // yukarıda çizilen yer seyrek örülü: pay büyür
  const DOS = [1.1, 1.08, 1.04];
  { // meydan: rıhtım kotundan kiliseye doğru yükselir
    const ss = [-10.6, -7, -3.5, 0, 3.5, 7, 10.6], ds = [7.38, 10, 13.5, 18, 24, 31], G = ss.map((s) => ds.map((d) => { const p = nokta(s, d); return [p.x, Math.max(KOY_Y, yerY(p.x, p.z, d)), p.z]; }));
    for (let i = 0; i < ss.length - 1; i++) for (let j = 0; j < ds.length - 1; j++) dos(koyDoseme, [G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]], DOS);
    // kilisenin iki yanı: ön sıra evlerin arkasından yukarı, arka sokağa ve yukarıdaki evlere bağlanan döşeli aralık
    for (const [sa, sb, son] of [[-16.6, -10.6, 31], [-17.2, -13.6, 46], [10.6, 16.9, 31], [13.0, 16.9, 44]]) for (let d = son === 31 ? 19.4 : 31; d < son - 0.1;) { const d1 = Math.min(son, d + 3.9), q = [[sa, d], [sb, d], [sb, d1], [sa, d1]].map(([a, b]) => { const p = nokta(a, b); return [p.x, yerY(p.x, p.z, b), p.z]; }); dos(koyDoseme, q, DOS); d = d1; }
    // evlerin önündeki dar eşik şeridi (rıhtım döşemesinin arkası) ve arkadaki sokak
    for (let s = -112; s < 112; s += 8) for (const [d0, d1, sabit] of [[7.38, 8.4, true], [20.4, 23.2, false]]) { if (!sabit && Math.abs(s + 4) < 16) continue; const q = [[s, d0], [s + 8, d0], [s + 8, d1], [s, d1]].map(([a, d]) => { const p = nokta(a, d); return [p.x, sabit ? KOY_Y - 0.004 : yerY(p.x, p.z, d), p.z]; }); dos(koyDoseme, q, DOS); }
  }
  // basamağın dik yüzü: taş dokusu, altta koyu
  const basamak = (P, a, b, y) => { const L = Math.hypot(a[1][0] - a[0][0], a[1][2] - a[0][2]), v = (y * 3.7) % 1; P.tas.yuz([a[0], a[1], b[1], b[0]], [[0, v], [L * K_TAS, v], [L * K_TAS, v + 0.075], [0, v + 0.075]], carp(TAS_GRI, 0.92), [[0.7, 0.1, 9, 9], [0.7, 0.1, 9, 9], [1, 0.6, 9, 9], [1, 0.6, 9, 9]]); };
  // basamaklı geçitler
  for (const [s0, s1] of GECIT) {
    const m = (s0 + s1) / 2, yari = (s1 - s0) / 2 - 0.02, P = parcaBul(m); let d = 8.3, y = KOY_Y;
    const kenar = (dd, yy) => { const p = nokta(m, dd); return [-yari, yari].map((a) => [p.x - p.nz * a, yy, p.z + p.nx * a]); };
    while (d < 45) {
      const p = nokta(m, d + 1.2), hy = zemin(p.x, p.z) + 0.12, adim = 0.165;
      if (hy <= y + 0.05) { const a = kenar(d, y), b = kenar(d + 1.2, y); dos(koyDoseme, [a[0], a[1], b[1], b[0]], DOS); d += 1.2; continue; }
      const egm = Math.max(0.04, hy - y) / 1.2, L = kis(adim / egm, 0.42, 1.9), a = kenar(d, y), a2 = kenar(d, y + adim), b = kenar(d + L, y + adim);
      basamak(P, a, a2, y); dos(koyDoseme, [a2[0], a2[1], b[1], b[0]], DOS); y += adim; d += L;
    }
  }
  // iki geçidin üstünde evleri birbirine yaslayan kemer
  for (const i of [1, 2]) { const [s0, s1] = GECIT[i], { F, w } = cepheCercevesi(s0 - 0.1, s1 + 0.1, 10.2), P = parcaBul((s0 + s1) / 2), y = KOY_Y + (i === 1 ? 4.2 : 3.6), c = carp(TAS_ACIK, 1.05), o = { a0: -w / 2, a1: w / 2, y0: y, y1: y + 1.0, kemer: 0.95, n: 8, derin: 0.5, ic: null, duvar: c, aoIc: 0.6 }; duvarOr(P.tas, K_TAS, F, { a0: -w / 2, a1: w / 2, y0: y + 1.0, y1: y + 1.75, renk: c, yz: KOY_Y }); boslukIci(P, P.tas, K_TAS, F, o, KOY_Y); }

  // Taş duvar şeridi: noktalar boyunca; yuz = duvarın baktığı yön (dünya). alt/üst: kot dizileri
  function tasSerit(Y, p, q, alt, ust, yz, bakan, renk, u) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]); let k = [[p[0], alt[0], p[1]], [q[0], alt[1], q[1]], [q[0], ust[1], q[1]], [p[0], ust[0], p[1]]], uv = [[u, alt[0]], [u + L, alt[1]], [u + L, ust[1]], [u, ust[0]]], e = [[1, alt[0] - yz[0], 9, 9], [1, alt[1] - yz[1], 9, 9], [1, ust[1] - yz[1], 9, 9], [1, ust[0] - yz[0], 9, 9]];
    // sarım: istenen yöne baksın
    if (-(q[1] - p[1]) * bakan[0] + (q[0] - p[0]) * bakan[1] < 0) { const c = (d) => [d[1], d[0], d[3], d[2]]; k = c(k); uv = c(uv); e = c(e); }
    Y.yuz(k, uv.map((t) => [t[0] * K_TAS, t[1] * K_TAS]), renk, e);
  }
  const parcaYer = (x, z) => { const y = kiyi.sBul(x, z); return parcaBul(y ? y.s : 0); };
  { // yukarı çıkan yol: üç metre, iki yanı alçak taş duvarlı; aşağı yanında duvar yolu taşır
    const N = yolNokta.length, G = [];
    for (let i = 0; i < N; i++) {
      const p = yolNokta[i], a = yolNokta[Math.max(0, i - 1)], b = yolNokta[Math.min(N - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / l, tz = (b.z - a.z) / l, d = gol.kiyiDunya(p.x, p.z);
      const yan = (k) => [p.x - tz * k, p.z + tx * k]; let y = -1e9; for (const k of [-1.5, 0, 1.5]) { const q = yan(k); y = Math.max(y, yerY(q[0], q[1], d)); }
      G.push({ yan, y: Math.max(y, i < 2 ? KOY_Y : -1e9), sx: -tz, sz: tx });
    }
    let u = 0;
    for (let i = 0; i < N - 1; i++) {
      const A = G[i], B = G[i + 1], L = Math.hypot(yolNokta[i + 1].x - yolNokta[i].x, yolNokta[i + 1].z - yolNokta[i].z), P = parcaYer(yolNokta[i].x, yolNokta[i].z), pt = (g, k) => { const q = g.yan(k); return [q[0], g.y, q[1]]; };
      dos(koyDoseme, [pt(A, 1.6), pt(A, -1.6), pt(B, -1.6), pt(B, 1.6)].reverse(), [0.98, 0.93, 0.85]);
      if (i === 0) { u += L; continue; }
      for (const k of [-1, 1]) {      // her yanda dış yüz ve yola bakan iç yüz
        const p0 = A.yan(k * 1.85), q0 = B.yan(k * 1.85), p1 = A.yan(k * 1.55), q1 = B.yan(k * 1.55), z0 = zemin(...p0), z1 = zemin(...q0), h = 0.62, t0 = Math.max(A.y, z0 - 0.1) + h, t1 = Math.max(B.y, z1 - 0.1) + h, c = carp(TAS_ACIK, 1.0 + 0.08 * Math.sin(i * 1.7));
        tasSerit(P.tas, p0, q0, [z0 - 0.6, z1 - 0.6], [t0, t1], [z0, z1], [k * A.sx, k * A.sz], c, u); tasSerit(P.tas, p1, q1, [A.y - 0.1, B.y - 0.1], [t0, t1], [A.y, B.y], [-k * A.sx, -k * A.sz], c, u);
      }
      u += L;
    }
  }
  // Teras duvarı: noktalar dizisi; iki ucu alçalıp toprağa karışır
  function terasOr(P, G, renk = 1) {
    if (G.length < 6) return; const son = G.length - 1; let u = r() * 5;
    const h = (i) => { const e = Math.min(i, son - i); return G[i].z + G[i].h * (e === 0 ? 0.35 : e === 1 ? 0.9 : 1); };
    for (let i = 0; i < son; i++) { const a = G[i], b = G[i + 1]; tasSerit((P || parcaBul(a.s)).tas, a.p, b.p, [a.z - 0.7, b.z - 0.7], [h(i), h(i + 1)], [a.z, b.z], a.n, carp(TAS_ACIK, renk * ara(0.46, 0.62)), u); u += Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]); }
    for (let i = 0; i < son; i++) doluCubuk(G[i].p, G[i + 1].p, 0.35);
  }
  { // teraslar: eşyükseltiye koşut taş duvarlar; evlere, yola ve ağaç sıralarına gelince kesilir
    for (const d of [63.5, 98.5, 107.5, 116.5, 126, 135.5, 145.5, 156, 167, 178.5, 190.5]) {
      const yari = d < 80 ? 116 : 150 - Math.abs(d - 125) * 0.35; let s = -yari - r() * 14, acik = false, on = [];
      const h0 = ara(1.32, 1.66);
      while (s < yari + 14) {
        const p = nokta(s, d + 0.8 * Math.sin(s * 0.05 + d)), bos = enYakin(p.x, p.z) > 0.9 && agacYerleri.every((a) => Math.hypot(a.x - p.x, a.z - p.z) > 1.2);
        if (!acik && r() < 0.35) acik = true; else if (acik && r() < 0.05) acik = false;
        if (bos && acik) on.push({ p: [p.x, p.z], z: zemin(p.x, p.z), n: [-p.nx, -p.nz], h: h0 + 0.12 * Math.sin(s * 0.7) + ara(-0.07, 0.07), s });
        else { terasOr(null, on); on = []; if (!bos) acik = r() < 0.75; }
        s += 4.2;
      }
      terasOr(null, on);
    }
  }
  // bahçe ağaçları
  for (let k = 0, dene = 0; k < 24 && dene < 900; dene++) { const s = ara(-128, 128), d = ara(38, 150), p = nokta(s, d); if (enYakin(p.x, p.z) < 3.2 || agacYerleri.some((a) => Math.hypot(a.x - p.x, a.z - p.z) < 7)) continue; const cali = r() < 0.4; agacYerleri.push({ x: p.x, z: p.z, tur: cali ? 'cali' : 'genis', boy: +(cali ? ara(1.2, 2.2) : ara(5.5, 9)).toFixed(1) }); k++; }

  // ============================================================ MEZRA: daha yoksul, daha eski
  const YAMALI = ['#cfc6b2', '#c4b79c', '#bfae96', '#d2c9b8', '#b8aa92'].map(R);
  {
    const P = MEZRA, my = RM.ust; let rn = 0;
    const kalas = () => ({ ad: 'kalas', renk: carp(sec([PANJUR[3], PANJUR[4], PANJUR[0]]), ara(0.85, 1.05)) });
    const ortak = (tas) => ({ mal: tas ? 'tas' : 'siva', renk: tas ? carp(TAS_ACIK, ara(0.92, 1.15)) : carp(YAMALI[rn++ % YAMALI.length], ara(0.88, 1.02)), sr: carp(TAS_GRI, ara(0.85, 1)), pj: kalas(), kapiAd: 'kalasKapi', kapiRenk: sec([[0.60, 0.80, 1.15], [0.46, 0.60, 0.86], [0.76, 1.00, 1.40]]), boya: [0.74, 0.76, 0.80], bacaRenk: carp(R('#b7ab95'), ara(0.7, 0.95)), ic: 'pencereKahve', kiremit: carp([1.25, 1.28, 1.3], ara(0.9, 1.12)), tasRenk: carp(TAS_ACIK, 0.95), soveTur: 'bant', so: ara(0.45, 0.65), egim: ara(0.38, 0.46), pw: 0.86, derin: 0.24, oluk: false, baca: 1, nem: ara(0.7, 1.5) });
    // rıhtım boyunca: kayıkhane (iki taş kemer) ve üç ev
    {
      const { F, w } = cepheCercevesi(-409.6, -399.9, 5.4), W = w / 2, dp = 8.5, y1 = my + 4.0, renk = carp(TAS_ACIK, 1.02), egim = 0.36, B = [-1, 1].map((q) => ({ a0: q * 2.3 - 1.55, a1: q * 2.3 + 1.55, y0: my, y1: my + 3.1, kemer: 1.5, n: 12, derin: q < 0 ? 0.55 : 0.9, ic: 'kayikhane', icRenk: q < 0 ? [0.60, 0.78, 1.10] : [0.48, 0.62, 0.88], duvar: renk, sove: carp(TAS_GRI, 0.9), aoIc: 0.4 }));
      duvarOr(P.tas, K_TAS, F, { a0: -W, a1: W, y0: my - 0.9, y1, bosluk: B, renk, yz: my, sacakG: 0.2 });
      for (const o of B) { boslukIci(P, P.tas, K_TAS, F, o, my); kemerSove(P, F, o, carp(TAS_GRI, 0.92), 0.28, 0.05); }
      for (const [aci, a] of [[-PI / 2, W], [PI / 2, -W]]) { const S = F.alt(a, -dp / 2, aci); duvarOr(P.tas, K_TAS, S, { a0: -dp / 2, a1: dp / 2, y0: my - 1.2, y1, renk, yz: my }); P.tas.yuz(dunya(S, [[-dp / 2, y1, 0], [dp / 2, y1, 0], [0, y1 + dp / 2 * egim, 0]]), [[0, y1 * K_TAS], [dp * K_TAS, y1 * K_TAS], [dp / 2 * K_TAS, (y1 + 1.5) * K_TAS]], renk, EK); }
      besikCati(P, F, { w, dp, y: y1, egim, so: 0.5, renk: [1.2, 1.24, 1.28], solAcik: true, sagAcik: true, mertek: true, boya: [0.74, 0.76, 0.80] }); { const S = F.alt(0, -dp, PI); duvarOr(P.tas, K_TAS, S, { a0: -W, a1: W, y0: my - 1.2, y1, renk, yz: my }); } dolu(F, -W, W, -dp, 0.1); binaSayisi++;
    }
    for (const dizi of [[[-397.4, -391.0, [2.9, 2.6], true], [-391.0, -385.2, [3.0, 2.7], false]], [[-382.4, -374.9, [2.9, 2.7], false]]]) {
      const E = dizi.map(([s0, s1, kat, tas]) => { const { F, w } = cepheCercevesi(s0, s1, 5.4 + ara(0, 0.4)), e = { P, F, w: w + 0.01, dp: ara(7.4, 8.6), y0: my, yz: my, kat, tip: 'sira', zeminKat: 'kapi', sev: 3, n: 2, gomme: 0.9, balkon: !tas && w < 7 ? { kat: 1, tam: true, ahsap: true, der: 0.95 } : null, ...ortak(tas) }; kotla(e); return e; });
      kur3(E); for (const e of E) { ev(e); binaSayisi++; }
    }
    for (const [s, d, w, dp, tas, k] of [[-406, 21.5, 6.6, 6.4, false, 2], [-394.5, 20.5, 7.2, 6.8, true, 2], [-382.5, 22, 6.2, 6.4, false, 2], [-401, 37, 6.4, 6, true, 2], [-388, 38.5, 7, 6.6, false, 2], [-376.5, 41, 5.8, 6, true, 1]])
      tekEv(s, d, w, dp, [2.7, 2.6].slice(0, k), { P, ...ortak(tas), sev: d < 30 ? 2 : 1, baca: 1, pay: 0.8, don: ara(-0.16, 0.16), n: 2 });
    // şapel: alçak çan duvarı
    {
      const p = nokta(-366.5, 25), F = new Cerceve(p.x, p.z, -p.nx, -p.nz), W = 2.6, dp = 7.5, on = F.zemin(0, 0.4), y0 = on + 0.45, ust = y0 + 4.3, egim = 0.55, yM = ust + W * egim, c = carp(R('#d3c9b2'), 0.95), tr = carp(TAS_GRI, 0.95), Y = P.duvar, K = K_SIVA;
      const O = [{ a0: -0.6, a1: 0.6, y0, y1: y0 + 2.4, kemer: 0.6, n: 8, derin: 0.35, ic: 'kalasKapi', duvar: c, sove: tr }];
      duvarOr(Y, K, F, { a0: -W, a1: W, y0: on - 1.2, y1: ust, bosluk: O, renk: c, yz: on, sacakG: -1 }); boslukIci(P, Y, K, F, O[0], on); kemerSove(P, F, O[0], tr, 0.18);
      Y.yuz(dunya(F, [[-W, ust, 0], [W, ust, 0], [0, yM, 0]]), [[-W * K, ust * K], [W * K, ust * K], [0, yM * K]], c, EK); yuvarlakResim(P.atlas, 'gul', F, 0, y0 + 3.7, 0.04, 0.42, tr, [0.7, 5, 9, 9], 12);
      for (const [aci, a] of [[-PI / 2, W], [PI / 2, -W]]) { const S = F.alt(a, -dp / 2, aci); duvarOr(Y, K, S, { a0: -dp / 2, a1: dp / 2, y0: on - 1.2, y1: ust, renk: c, yz: on, sacakG: 0.1 }); resim(P.atlas, 'kilisePencere', S, -0.4, 0.4, y0 + 2.1, y0 + 3.6, 0.03); }
      { const S = F.alt(0, -dp, PI); duvarOr(Y, K, S, { a0: -W, a1: W, y0: on - 1.2, y1: ust, renk: c, yz: on, sacakG: -9 }); Y.yuz(dunya(S, [[-W, ust, 0], [W, ust, 0], [0, yM, 0]]), [[-W * K, ust * K], [W * K, ust * K], [0, yM * K]], c, EK); }
      const X = W + 0.35, yE = ust - 0.35 * egim, k = KAL, kr = [1.2, 1.24, 1.28];
      catiYuz(P.cati, dunya(F, [[X, yE + k, 0.3], [X, yE + k, -dp], [0, yM + k, -dp], [0, yM + k, 0.3]]), kr); catiYuz(P.cati, dunya(F, [[-X, yE + k, -dp], [-X, yE + k, 0.3], [0, yM + k, 0.3], [0, yM + k, -dp]]), kr);
      for (const q of [-1, 1]) { const g = q > 0 ? [0, X] : [-X, 0], y = q > 0 ? [yM, yE] : [yE, yM]; P.cati.yuz(dunya(F, [[g[0], y[0] - 0.02, 0.3], [g[1], y[1] - 0.02, 0.3], [g[1], y[1] + k, 0.3], [g[0], y[0] + k, 0.3]]), [[0, 0], [0.6, 0], [0.6, 0.03], [0, 0.03]], carp(kr, 0.85), EK); }
      for (const q of [-1, 1]) seritYuz(P.atlas, 'mertek', q > 0 ? dunya(F, [[0, yM - 0.01, 0], [X, yE - 0.01, 0], [X, yE - 0.01, 0.3], [0, yM - 0.01, 0.3]]) : dunya(F, [[-X, yE - 0.01, 0], [0, yM - 0.01, 0], [0, yM - 0.01, 0.3], [-X, yE - 0.01, 0.3]]), 0, 3, BEYAZ, [0.6, 5, 9, 9]);
      // çan duvarı: tepede tek kemerli taş levha
      const G = 0.85, cb = yM - 0.5, ct = yM + 2.1, o = { a0: -0.42, a1: 0.42, y0: yM + 0.45, y1: yM + 1.55, kemer: 0.42, n: 8, derin: 0.45, ic: null, duvar: c, sove: tr, aoIc: 0.7 }, S = F.alt(0, 0.12, 0);
      duvarOr(Y, K, S, { a0: -G, a1: G, y0: cb, y1: ct, bosluk: [o], renk: c, yz: on, sacakG: -1 }); boslukIci(P, Y, K, S, o, on); kutuM(Y, K, S, -G, G, cb, ct, -0.45, 0, 'sl', c, on);
      Y.yuz(dunya(S, [[-G, ct, 0], [G, ct, 0], [0, ct + 0.5, 0]]), [[0, 0], [2 * G * K, 0], [G * K, 0.5 * K]], c, EK); kutuA(P.ayr, 'tas', S, -G - 0.08, G + 0.08, ct - 0.02, ct + 0.09, -0.5, 0.07, 'oasl', tr);
      { const m = S.yer(0, 0, -0.22), B = bant('metal'), br = R('#7d6a4c'), pr = [[0.24, 0], [0.18, 0.12], [0.13, 0.34], [0.05, 0.42]], yb = yM + 0.75; for (let j = 0; j < 3; j++) for (let i = 0; i < 8; i++) { const t0 = -i * PI / 4, t1 = -(i + 1) * PI / 4, q = (t, h) => [m[0] + pr[h][0] * Math.cos(t), yb + pr[h][1], m[2] + pr[h][0] * Math.sin(t)]; P.atlas.yuz([q(t0, j), q(t1, j), q(t1, j + 1), q(t0, j + 1)], [[0, B.v0], [0.1, B.v0], [0.1, B.v1], [0, B.v1]], br, [0.7, 5, 9, 9]); } }
      dolu(F, -W - 0.2, W + 0.2, -dp, 0.3); binaSayisi++;
    }
    // aradan çıkan basamaklı yol
    { let d = 5.0, y = my; const m = -384, yari = 1.15, kenar = (dd, yy) => { const s = -383.8 + 1.4 * Math.sin((dd - 5) * 0.11), p = nokta(s, dd); return [-yari, yari].map((a) => [p.x - p.nz * a, yy, p.z + p.nx * a]); }, yol = [];
      while (d < 47) { const p = nokta(-383.8 + 1.4 * Math.sin((d - 4) * 0.11), d + 1), hy = zemin(p.x, p.z) + 0.13, L = hy <= y + 0.04 ? 1.0 : kis(0.17 / (Math.max(0.05, hy - y)), 0.4, 1.6), yy = hy <= y + 0.04 ? y : y + 0.17, a = kenar(d, y), a2 = kenar(d, yy), b = kenar(d + L, yy); if (yy > y) basamak(P, a, a2, y); dos(mezraDoseme, [a2[0], a2[1], b[1], b[0]], [0.95, 0.92, 0.86]); yol.push(nokta(-383.8, d)); y = yy; d += L; }
      for (let i = 0; i < yol.length - 1; i += 3) { const q = yol[Math.min(yol.length - 1, i + 3)]; if (enYakin(yol[i].x, yol[i].z) > -0.5) doluCubuk([yol[i].x, yol[i].z], [q.x, q.z], 1.6); } }
    // eşik şeridi ve birkaç teras
    for (let s = -410; s < -372; s += 7.6) { const q = [[s, 4.55], [s + 7.6, 4.55], [s + 7.6, 6.2], [s, 6.2]].map(([a, d]) => { const p = nokta(a, d); return [p.x, my - 0.004, p.z]; }); dos(mezraDoseme, q, DOS); }
    for (const d of [15.8, 31.5, 49, 57.5, 66]) { let on = []; const h0 = ara(1.25, 1.6); for (let s = -426 + r() * 8; s < -350 + r() * 8; s += 3.6) { const p = nokta(s, d + 0.7 * Math.sin(s * 0.13 + d)); if (enYakin(p.x, p.z) < 0.8 || r() < 0.06) { terasOr(P, on, 0.85); on = []; continue; } on.push({ p: [p.x, p.z], z: zemin(p.x, p.z), n: [-p.nx, -p.nz], h: h0 + ara(-0.1, 0.1), s }); } terasOr(P, on, 0.85); }
    for (const [s, d, tur, boy] of [[-371.2, 27, 'servi', 9], [-362, 24, 'servi', 10.5], [-414, 24, 'genis', 6.5], [-411, 45, 'genis', 7.5], [-394, 29.5, 'genis', 5], [-369, 47, 'genis', 7], [-399.4, 28, 'cali', 1.6], [-377, 31, 'cali', 1.5]]) agacEkle(s, d, tur, boy, 0.9);
  }

  // ------------------------------------------------------------ malzemeler ve ağlar
  const kir = kirDokusu(), at = atlasCiz(renderer), aa = renderer?.getContext?.().getContextAttributes?.()?.antialias !== false;
  const yerIsik = isik.gokRenk.clone().multiplyScalar(0.34).add(isik.gunesIsik.clone().multiplyScalar(0.12));
  const SV = liste.siva || {}, KR = liste.kiremit || {}, TS = liste.tas || {}, DS = liste.doseme || {};
  const dk = { duvar: [doku(SV.renk, true, 8), doku(SV.normal, false)], cati: [doku(KR.renk, true, 8), doku(KR.normal, false)], tas: [doku(TS.renk, true, 8), doku(TS.normal, false)], doseme: [doku(DS.renk, true, 8), doku(DS.normal, false)] };
  const malzemeler = (golge) => {
    const m = {};
    for (const ad of ['duvar', 'cati', 'tas', 'doseme']) {
      m[ad] = pusBagla(new THREE.MeshStandardMaterial({ vertexColors: true, map: dk[ad][0], normalMap: dk[ad][1], roughness: 0.92, metalness: 0 }), evYamasi(ad, golge, kir, yerIsik));
      karli(m[ad]); if (ad === 'tas') m[ad].normalScale.setScalar(1.3); m[ad].customProgramCacheKey = () => 'evler-' + ad;
    }
    m.doseme.polygonOffset = true; m.doseme.polygonOffsetFactor = -1; m.doseme.polygonOffsetUnits = -4;
    // pay sabittir: eğime bağlı pay (factor) yandan görünen ince yüzleri önlerindeki duvardan koyu çizgi olarak sızdırıyordu
    m.atlas = pusBagla(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, map: at.renk, roughnessMap: at.puruz, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8 }), evYamasi('atlas', golge, kir, yerIsik));
    karli(m.atlas); m.atlas.customProgramCacheKey = () => 'evler-atlas';
    // ayrıntı: korkuluk, çiçek ve köşe taşının saydamlığı çoklu örneklemeyle yumuşar
    m.ayr = pusBagla(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, map: at.renk, roughnessMap: at.puruz, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -14, alphaToCoverage: aa }), evYamasi('ayr', golge, kir, yerIsik, aa ? 0.08 : 0.45));
    m.ayr.customProgramCacheKey = () => 'evler-ayr' + (aa ? 1 : 0);
    return m;
  };
  const golgeAglari = { koy: [], mezra: [] }, ozet = { ucgen0: 0, ucgen1: 0, cagri: 0 };
  const agEkle = (Y, mal, ad, golgeye, katman = 0) => { if (!Y.i.length) return; const g = new THREE.Mesh(Y.bitir(), mal); g.name = ad; g.matrixAutoUpdate = false; if (katman) g.layers.set(katman); kok.add(g); if (golgeye) golgeye.push(g); ozet[katman ? 'ucgen1' : 'ucgen0'] += Y.ucgen; ozet.cagri++; };
  const mk = malzemeler(golgeler.koy), mm = malzemeler(golgeler.mezra);
  if (karAcik.acik) for (const [P, g, ad] of [...KOY.map((P, i) => [P, golgeler.koy, 'Köy kar ' + i]), [MEZRA, golgeler.mezra, 'Mezra kar']]) agEkle(P.kar, karMalzemesi(g.ek), ad, null);
  KOY.forEach((P, i) => { agEkle(P.duvar, mk.duvar, 'Köy duvar ' + i, golgeAglari.koy); agEkle(P.cati, mk.cati, 'Köy çatı ' + i, golgeAglari.koy); agEkle(P.tas, mk.tas, 'Köy taş ' + i, golgeAglari.koy); { const [du, ta] = ['duvar', 'taş'].map((ad) => kok.children.find((m) => m.name === 'Köy ' + ad + ' ' + i)); ta.userData.golgeKutu = du.geometry.boundingBox.clone(); }      // yol ve teraslar gölge haritasını genişletmesin
     agEkle(P.atlas, mk.atlas, 'Köy doğrama ' + i, golgeAglari.koy); agEkle(P.ayr, mk.ayr, 'Köy ayrıntı ' + i, null, 1); });
  agEkle(koyDoseme, mk.doseme, 'Köy döşeme', null);
  agEkle(MEZRA.duvar, mm.duvar, 'Mezra duvar', golgeAglari.mezra); agEkle(MEZRA.cati, mm.cati, 'Mezra çatı', golgeAglari.mezra); agEkle(MEZRA.tas, mm.tas, 'Mezra taş', golgeAglari.mezra); agEkle(MEZRA.atlas, mm.atlas, 'Mezra doğrama', golgeAglari.mezra); agEkle(MEZRA.ayr, mm.ayr, 'Mezra ayrıntı', null, 1); agEkle(mezraDoseme, mm.doseme, 'Mezra döşeme', null);

  // ------------------------------------------------------------ boş yer sorgusu: bir metrelik ızgarada en yakın yapıya uzaklık
  const izgaralar = [];
  {
    const EN = 12, kume = [[], []]; for (const e of sekiller) { const y = kiyi.sBul(e.x, e.z); kume[y && y.s < -250 ? 1 : 0].push(e); }
    for (const K of kume) {
      if (!K.length) continue; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const e of K) { x0 = Math.min(x0, e.x - e.R); x1 = Math.max(x1, e.x + e.R); z0 = Math.min(z0, e.z - e.R); z1 = Math.max(z1, e.z + e.R); }
      x0 = Math.floor(x0 - EN - 1); z0 = Math.floor(z0 - EN - 1); const nx = Math.ceil(x1 + EN + 2 - x0), nz = Math.ceil(z1 + EN + 2 - z0), u = new Float32Array(nx * nz).fill(EN);
      for (const e of K) { const rr = e.R + EN, i0 = Math.max(0, Math.floor(e.x - rr - x0)), i1 = Math.min(nx - 1, Math.ceil(e.x + rr - x0)), j0 = Math.max(0, Math.floor(e.z - rr - z0)), j1 = Math.min(nz - 1, Math.ceil(e.z + rr - z0)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = uzaklik(e, x0 + i, z0 + j), k = j * nx + i; if (q < u[k]) u[k] = q; } }
      izgaralar.push({ x0, z0, nx, nz, u });
    }
  }
  function bosMu(x, z, pay = 1.5) {
    for (const g of izgaralar) { const fx = x - g.x0, fz = z - g.z0; if (fx < 0 || fz < 0 || fx >= g.nx - 1 || fz >= g.nz - 1) continue; const i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, k = j * g.nx + i; return (g.u[k] * (1 - a) + g.u[k + 1] * a) * (1 - b) + (g.u[k + g.nx] * (1 - a) + g.u[k + g.nx + 1] * a) * b > pay; }
    return true;
  }
  const dikilir = agacYerleri.filter((a) => bosMu(a.x, a.z, a.tur === 'genis' ? 2 : 0.7));
  return { kok, golgeAglari, agacYerleri: dikilir, bosMu, binaSayisi, kule: (([x, , z]) => ({ x, z }))(KF.yer(KW / 2 + 3.4, 0, -KD + 3.5)), sinama: { ozet, renkNo, atlas: at.tuval, atlasYeniden: at.yeniden } };
}
