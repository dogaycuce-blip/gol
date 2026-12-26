// Kürekli küçük sandal: bindirme kaplamalı (tahtaları üst üste binen) ahşap bir göl sandalı.
// Tamamı kodla kurulur; ahşabın dokusu gerçek malzeme fotoğrafıdır (onay gelince bağlanır).
// Sandalın kendi ekseni: burun -Z, sancak +X, yukarı +Y; y = 0 su çizgisi; oturanın başı z = 0 hizasında.
import * as THREE from 'three';
import { pusBagla } from './hava.js';
import { radyoKur } from './radyo.js';
import { halatKur } from './halat.js';
import { cevre } from './cevre.js';
import { kar, KarAg, karMalzemesi, karDalga } from './kar.js';
import { BESTELER } from './besteler.js';

const KIC_Z = 1.38, KAPLAMA = 7, NS = 52, KALINLIK = 0.012, BINDIRME = 0.011;
const kare = (x) => x * x;

// --- gövde biçimi ---
function yariGenislik(s) {
  if (s < 0.42) return 0.70 * (1 - 0.36 * kare((0.42 - s) / 0.42));
  return 0.70 * Math.pow(Math.max(0, 1 - Math.pow((s - 0.42) / 0.58, 2.3)), 0.72);
}
function borda(s) { return s > 0.4 ? 0.37 + 0.25 * kare((s - 0.4) / 0.6) : 0.37 + 0.07 * kare((0.4 - s) / 0.4); }
function omurga(s) { return s > 0.4 ? -0.145 + 0.13 * Math.pow((s - 0.4) / 0.6, 3) : -0.145 + 0.115 * kare((0.4 - s) / 0.4); }

// s: kıçtan (0) buruna (1); t: omurgadan (0) bordaya (1). `yan`: +1 sancak, -1 iskele.
function govde(s, t, yan, hedef) {
  const B = yariGenislik(s), S = borda(s), K = omurga(s);
  const th = t * Math.PI / 2;
  const a = 0.74 + 0.7 * kare(Math.max(0, (s - 0.55) / 0.45));
  const x = B * (0.78 * Math.pow(Math.sin(th), a) + 0.22 * t);
  const y = K + (S - K) * (1 - Math.pow(Math.cos(th), 1.15));
  const zKic = KIC_Z + 0.09 * t, zBurun = -2.26 - 0.24 * t;
  return hedef.set(x * yan, y, zKic + (zBurun - zKic) * s);
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3();
function govdeNormal(s, t, yan, hedef) {
  const e = 0.004;
  govde(Math.min(1, s + e), t, yan, _a); govde(Math.max(0, s - e), t, yan, _b);
  _a.sub(_b);
  govde(s, Math.min(1, t + e), yan, _b); govde(s, Math.max(0, t - e), yan, _c);
  _b.sub(_c);
  hedef.crossVectors(_a, _b).normalize();
  if (hedef.x * yan < 0) hedef.negate();
  if (!isFinite(hedef.x)) hedef.set(yan, 0, 0);
  return hedef;
}
// verilen z ve y'de iç yüzeyin yarı genişliği
function icGenislik(z, y) {
  let s0 = 0, s1 = 1;
  for (let i = 0; i < 28; i++) { const sm = (s0 + s1) / 2; govde(sm, 0.5, 1, _a); if (_a.z > z) s0 = sm; else s1 = sm; }
  const s = (s0 + s1) / 2;
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 28; i++) { const tm = (t0 + t1) / 2; govde(s, tm, 1, _a); if (_a.y < y) t0 = tm; else t1 = tm; }
  govde(s, (t0 + t1) / 2, 1, _a);
  return Math.max(0, _a.x - KALINLIK - 0.004);
}

// verilen z ve x'te kaburgaların üst yüzü: farş tahtaları bunun altına inemez
function egriYuk(z, x) {
  let s0 = 0, s1 = 1;
  for (let i = 0; i < 24; i++) { const sm = (s0 + s1) / 2; govde(sm, 0.25, 1, _a); if (_a.z > z) s0 = sm; else s1 = sm; }
  const s = (s0 + s1) / 2; let t0 = 0, t1 = 1;
  for (let i = 0; i < 24; i++) { const tm = (t0 + t1) / 2; govde(s, tm, 1, _a); if (_a.x < x) t0 = tm; else t1 = tm; }
  govde(s, (t0 + t1) / 2, 1, _a); return _a.y + KALINLIK + BINDIRME * 0.5 + 0.015 + 0.004;
}

// --- küçük ağ kurucusu ---
class Ag {
  constructor() { this.p = []; this.uv = []; this.i = []; this.c = []; }
  // c: köşe koyuluğu (1 = tam aydınlık); iç yüzeylerde dibe doğru azalır
  nokta(v, u, w, c = 1, a = 0) { this.p.push(v.x, v.y, v.z); this.uv.push(u, w); this.c.push(c, a, 0); return this.p.length / 3 - 1; }
  dortgen(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  ucgen(a, b, c) { this.i.push(a, b, c); }
  // köşeleri verilen kutu (ahşap damarı uzun kenar boyunca)
  kutu(mx, my, mz, bx, by, bz, damar = 'x') {
    const g = new THREE.BoxGeometry(bx, by, bz);
    const pos = g.attributes.position, nor = g.attributes.normal, idx = g.index, taban = this.p.length / 3;
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k), nx = Math.abs(nor.getX(k)), ny = Math.abs(nor.getY(k));
      let u, w;
      const uzun = damar === 'x' ? x : z, kisa = damar === 'x' ? z : x;
      if (ny > 0.5) { u = uzun; w = kisa; } else if ((damar === 'x' && nx > 0.5) || (damar === 'z' && nx < 0.5 && ny < 0.5)) { u = kisa; w = y; } else { u = uzun; w = y; }
      this.p.push(x + mx, y + my, z + mz); this.uv.push(u + mx * 0.37 + my, w + mz * 0.53 + my * 1.7); this.c.push(1, 0.25, 0);
    }
    for (let k = 0; k < idx.count; k++) this.i.push(idx.getX(k) + taban);
    g.dispose();
  }
  // `boy` verilirse (metre) geometri bir çubuktur: damar boyunca uzansın diye doku koordinatları çevrilir
  ekle(geo, matris, boy = 0, kay = 0) {
    const g = geo.index ? geo : geo.toNonIndexed() ; g.applyMatrix4(matris);
    const pos = g.attributes.position, uv = g.attributes.uv, taban = this.p.length / 3;
    for (let k = 0; k < pos.count; k++) {
      this.p.push(pos.getX(k), pos.getY(k), pos.getZ(k)); this.c.push(1, 0, 0);
      if (!uv) this.uv.push(0, 0); else if (boy > 0) this.uv.push(uv.getY(k) * boy + kay, 0.02 + uv.getX(k) * 0.11 + kay * 0.15); else this.uv.push(uv.getX(k), uv.getY(k));
    }
    if (g.index) for (let k = 0; k < g.index.count; k++) this.i.push(g.index.getX(k) + taban);
    else for (let k = 0; k < pos.count; k++) this.i.push(k + taban);
  }
  bitir(olcek = 1 / 1.8) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv.map((v) => v * olcek), 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeVertexNormals();
    return g;
  }
}

// Bir eğri boyunca dikdörtgen kesit süpürür. nokta(k) → merkez, yan(k) → kesitin "genişlik" yönü, ust(k) → "yükseklik" yönü
function supur(ag, N, merkez, genYon, yukYon, gen, yuk, kapat = true) {
  const kose = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const sira = [];
  let uzun = 0; const onceki = new THREE.Vector3(), m = new THREE.Vector3(), g = new THREE.Vector3(), y = new THREE.Vector3(), v = new THREE.Vector3();
  for (let k = 0; k <= N; k++) {
    merkez(k / N, m); genYon(k / N, g); yukYon(k / N, y);
    if (k > 0) uzun += m.distanceTo(onceki);
    onceki.copy(m);
    const halka = [];
    // her yüz için ayrı köşe (keskin kenar)
    for (let f = 0; f < 4; f++) {
      const c0 = kose[f], c1 = kose[(f + 1) % 4];
      const en = f % 2 === 0 ? gen : yuk;
      v.copy(m).addScaledVector(g, c0[0] * gen / 2).addScaledVector(y, c0[1] * yuk / 2); const i0 = ag.nokta(v, uzun, f * 0.15 + 0.03);
      v.copy(m).addScaledVector(g, c1[0] * gen / 2).addScaledVector(y, c1[1] * yuk / 2); const i1 = ag.nokta(v, uzun, f * 0.15 + 0.03 + Math.min(en, 0.11));
      halka.push([i0, i1]);
    }
    sira.push(halka);
  }
  for (let k = 0; k < N; k++) for (let f = 0; f < 4; f++) {
    const a = sira[k][f], b = sira[k + 1][f];
    ag.dortgen(a[0], b[0], b[1], a[1]);
  }
  if (kapat) for (const k of [0, N]) {
    merkez(k / N, m); genYon(k / N, g); yukYon(k / N, y);
    const ids = kose.map((c) => { v.copy(m).addScaledVector(g, c[0] * gen / 2).addScaledVector(y, c[1] * yuk / 2); return ag.nokta(v, c[0] * gen, c[1] * yuk); });
    if (k === 0) ag.dortgen(ids[0], ids[1], ids[2], ids[3]); else ag.dortgen(ids[3], ids[2], ids[1], ids[0]);
  }
}

// Kenarları pahlı tek tahta. a: damar boyunca (sabit ya da c'ye bağlı işlev: ucu gövdeye uyar), c: enine.
// Doku yan yana 15 cm'lik tahtaların fotoğrafıdır; her tahta fotoğraftaki tek bir tahtanın (j) içinden örneklenir ki arasındaki siyah derzler görünmesin.
const TAHTA = 0.15, tahtaV = (j) => (((j % 12) + 12) % 12 + 0.5) * TAHTA - 0.004;
function tahta(ag, { a0, a1, c0, c1, y, kal, j = 0, eksen = 'z', pah = 0.004 }) {
  const cm = (c0 + c1) / 2, olc = Math.min(1, 0.126 / (c1 - c0)), v0 = tahtaV(j), V = new THREE.Vector3(), f = (v, c, yy) => (typeof v === 'function' ? v(c, yy) : v);
  const kesit = [[c0, y - kal], [c0, y - pah], [c0 + pah * 0.3, y - pah * 0.3], [c0 + pah, y], [c1 - pah, y], [c1 - pah * 0.3, y - pah * 0.3], [c1, y - pah], [c1, y - kal]];
  // yan yüzler dokuyu başka bir tahtadan alır (üstteki budak kenarda aynalanmasın)
  const n = (a, c, yy, yanYuz) => ag.nokta(eksen === 'z' ? V.set(c, yy, a) : V.set(a, yy, c), a + j * 0.37 + (yanYuz ? c : 0), yanYuz ? tahtaV(j + 5) + (yy - y + kal / 2) : v0 + Math.sign(c - cm) * (Math.abs(c - cm) + y - yy) * olc);
  for (let i = 0; i < kesit.length - 1; i++) { const [p, r] = kesit[i], [q, u] = kesit[i + 1], yy = i === 0 || i === kesit.length - 2; ag.dortgen(n(f(a0, p, r), p, r, yy), n(f(a1, p, r), p, r, yy), n(f(a1, q, u), q, u, yy), n(f(a0, q, u), q, u, yy)); }
  for (const uc of [a0, a1]) { const h = kesit.map(([c, yy]) => n(f(uc, c, yy), c, yy, true)); for (let i = 1; i < h.length - 1; i++) ag.ucgen(h[0], h[i], h[i + 1]); }
}

// Kış: küpeştenin üstünde ince, düzensiz kar. Iskarmoz takozunun ve göğüslüğün önünde kesilir, yer yer elin değdiği yerde erimiştir.
function kupesteKari(iskS) {
  const K = new KarAg(), T = Array.from({ length: 171 }, (_, i) => 0.012 + 0.852 * i / 170), q = new THREE.Vector3(), n = new THREE.Vector3();
  const adim = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (const yan of [1, -1]) {
    const orta = (s) => { govde(s, 1, yan, q); govdeNormal(s, 1, yan, n); n.y = 0; n.normalize(); return [q.x - n.x * 0.006, q.y + 0.0195, q.z - n.z * 0.006]; }, yon = (s) => { govdeNormal(s, 1, yan, n); const l = Math.hypot(n.x, n.z) || 1; return [n.x / l, n.z / l]; };
    const g = (s) => karDalga(s * 23 + yan * 7, 3.3) * 0.6 + karDalga(s * 61 + yan * 5, 9.1) * 0.4;
    // 0: çıplak, 1: tam; takozun iki yanında ve uçlarda söner
    const var01 = (s) => adim(0.030, 0.052, Math.abs(s - iskS)) * adim(0.012, 0.03, s) * adim(0.864, 0.846, s) * adim(0.24, 0.42, g(s) + 0.12);
    const parca = []; let p = null; for (const s of T) { if (var01(s) > 0.02) { if (!p) parca.push(p = []); p.push(s); } else p = null; }
    for (const l of parca) if (l.length > 2) K.serit(l, orta, yon, (s) => (s === l[0] || s === l[l.length - 1] ? 0.004 : 0.012 + (0.034 + 0.010 * g(s + 0.31)) * Math.sqrt(var01(s))), (s) => (0.003 + 0.017 * g(s + 0.17)) * var01(s) * (s === l[0] || s === l[l.length - 1] ? 0.1 : 1));
  }
  return K;
}

export function sandaliKur({ liste = {}, renderer, yonetici, parlak = 1 }) {
  const kok = new THREE.Group(); kok.rotation.order = 'YXZ';
  const govdeGrubu = new THREE.Group(); kok.add(govdeGrubu);

  const disAg = new Ag(), icAg = new Ag(), vernikAg = new Ag(), dosemeAg = new Ag(), kurekAg = new Ag(), madenAg = new Ag(), deriAg = new Ag();
  const P = new THREE.Vector3(), Q = new THREE.Vector3(), N1 = new THREE.Vector3();

  // boyanın nerede soyulduğu (0–1): dipte su ve ayak, kürekçinin önünde, üst kenarda el değen yerler
  const adim01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const yipranma = (s, t) => Math.min(1, 0.62 * adim01(0.34, 0.04, t) + 0.30 * adim01(0.55, 0.15, t) * Math.exp(-Math.pow((s - 0.45) / 0.16, 2)) + 0.38 * adim01(0.84, 1.0, t) + 0.12);

  // burunda iki yan birbirine yaklaştıkça iç yüz koyulaşır (köşeye az ışık girer)
  const kose = (s) => 1 - 0.34 * adim01(0.86, 1.0, s);

  // 1) kaplama tahtaları: dış ve iç yüz, her sıra bir öncekinin üstüne biner
  for (const yan of [1, -1]) {
    for (let k = 0; k < KAPLAMA; k++) {
      const t0 = k / KAPLAMA, t1 = (k + 1) / KAPLAMA;
      const dis = [], ic = [];
      for (let j = 0; j <= NS; j++) {
        const s = j / NS, u = (1 - s) * 3.9;
        govde(s, t0, yan, P); govdeNormal(s, t0, yan, N1);
        const d0 = disAg.nokta(Q.copy(P).addScaledVector(N1, BINDIRME), u, k * 0.15 + 0.008);
        if (k === 0) Q.set(0, P.y + KALINLIK, P.z); else Q.copy(P).addScaledVector(N1, -KALINLIK);   // omurgada iki yan birleşir (arada delik kalmasın)
        const i0 = icAg.nokta(Q, u, k * 0.15 + 0.008, (0.50 + 0.50 * Math.pow(t0, 0.8)) * kose(s), yipranma(s, t0));
        govde(s, t1, yan, P); govdeNormal(s, t1, yan, N1);
        const d1 = disAg.nokta(Q.copy(P), u, k * 0.15 + 0.142);
        const i1 = icAg.nokta(Q.copy(P).addScaledVector(N1, -KALINLIK - BINDIRME), u, k * 0.15 + 0.142, (0.50 + 0.50 * Math.pow(t1, 0.8)) * 0.9 * kose(s), yipranma(s, t1));
        dis.push([d0, d1]); ic.push([i0, i1]);
      }
      for (let j = 0; j < NS; j++) {
        if (yan > 0) { disAg.dortgen(dis[j][0], dis[j + 1][0], dis[j + 1][1], dis[j][1]); icAg.dortgen(ic[j][0], ic[j][1], ic[j + 1][1], ic[j + 1][0]); }
        else { disAg.dortgen(dis[j][0], dis[j][1], dis[j + 1][1], dis[j + 1][0]); icAg.dortgen(ic[j][0], ic[j + 1][0], ic[j + 1][1], ic[j][1]); }
      }
      // bindirme basamağı (dışta alt kenar, içte üst kenar)
      if (k > 0) {
        const bd = [], bi = [];
        for (let j = 0; j <= NS; j++) {
          const s = j / NS, u = (1 - s) * 3.9;
          govde(s, t0, yan, P); govdeNormal(s, t0, yan, N1);
          bd.push([disAg.nokta(Q.copy(P), u, 0.02), disAg.nokta(Q.copy(P).addScaledVector(N1, BINDIRME), u, 0.035)]);
          bi.push([icAg.nokta(Q.copy(P).addScaledVector(N1, -KALINLIK - BINDIRME), u, 0.02), icAg.nokta(Q.copy(P).addScaledVector(N1, -KALINLIK), u, 0.035)]);
        }
        for (let j = 0; j < NS; j++) {
          if (yan > 0) { disAg.dortgen(bd[j][0], bd[j + 1][0], bd[j + 1][1], bd[j][1]); icAg.dortgen(bi[j][0], bi[j + 1][0], bi[j + 1][1], bi[j][1]); }
          else { disAg.dortgen(bd[j][0], bd[j][1], bd[j + 1][1], bd[j + 1][0]); icAg.dortgen(bi[j][0], bi[j][1], bi[j + 1][1], bi[j + 1][0]); }
        }
      }
    }
  }

  // 2) ayna kıç (kıçtaki düz tahta): dış ve iç yüz, üst kenarı
  {
    const NT = 18, disK = [], icK = [];
    for (const [ag, dz, liste2] of [[disAg, 0, disK], [vernikAg, -0.028, icK]]) {
      for (const yan of [-1, 1]) for (let j = 0; j <= NT; j++) {
        const t = yan < 0 ? 1 - j / NT : j / NT;
        govde(0, t, yan, P); P.z += dz;
        if (yan > 0 && j === 0) continue;
        liste2.push(ag.nokta(P, P.x, P.y));
      }
      const ust = borda(0) + 0.012;
      const orta = ag.nokta(P.set(0, ust, KIC_Z + 0.09 + dz), 0, ust);
      for (let j = 0; j < liste2.length - 1; j++) { if (dz === 0) ag.ucgen(orta, liste2[j + 1], liste2[j]); else ag.ucgen(orta, liste2[j], liste2[j + 1]); }
    }
    // üst kenar şeridi
    const B0 = yariGenislik(0), yu = borda(0) + 0.014;
    vernikAg.kutu(0, yu - 0.007, KIC_Z + 0.09 - 0.014, B0 * 2 + 0.03, 0.03, 0.05, 'x');
  }

  // 3) küpeşte (borda boyunca çıta): dışta ve içte, her iki yanda
  for (const yan of [1, -1]) {
    const merkez = (u, h) => { const s = u; govde(s, 1, yan, h); govdeNormal(s, 1, yan, N1); N1.y = 0; N1.normalize(); h.addScaledVector(N1, -0.006); h.y += 0.004; return h; };
    const genYon = (u, h) => { govdeNormal(u, 1, yan, h); h.y = 0; return h.normalize(); };
    const yukYon = (u, h) => h.set(0, 1, 0);
    supur(vernikAg, 60, merkez, genYon, yukYon, 0.062, 0.030, true);
  }

  // 4) burun: iç bodoslama, göğüslük (iki küpeşteyi bodoslamaya bağlayan kavisli ağaç) ve çıtalı baş döşemesi
  const BAS_Y = 0.212;
  // verilen yükseklikte iç yarı genişliğin `x` olduğu yer (buruna doğru daralır)
  const burunZ = (x, y) => { let a = -1.2, b = -2.49; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (icGenislik(m, y) > x) a = m; else b = m; } return (a + b) / 2; };
  {
    // iç bodoslama: yan tahtaların birleştiği köşeyi örten dik ağaç
    const y0 = BAS_Y - 0.10, y1 = 0.60;
    supur(vernikAg, 16, (u, h) => { const y = y0 + (y1 - y0) * u; return h.set(0, y, burunZ(0.027, Math.min(y, 0.56)) - Math.max(0, y - 0.56) * 0.3 - 0.004); }, (u, h) => h.set(1, 0, 0), (u, h) => h.set(0, 0.12, 1).normalize(), 0.060, 0.034, true);
    // göğüslük: iki yarım, damarları küpeşte boyunca, arka kenarı kavisli
    const sU = 0.868, NI = 18, NJ = 5, KAL = 0.032, uc = new THREE.Vector3(); govde(sU, 1, 1, uc); const zU = uc.z, X = uc.x - 0.030; govde(0.942, 1, 1, uc); const zO = uc.z;
    for (const yan of [1, -1]) {
      const ust = [], alt = [], kenU = [], kenA = [];
      for (let i = 0; i <= NI; i++) {
        govde(0.997 + (sU - 0.997) * i / NI, 1, 1, P); const a = Math.max(0, Math.min(1, (P.z - zO) / (zU - zO))), xi = X * Math.sqrt(Math.max(0, 1 - (1 - a) * (1 - a))), xd = Math.max(0.001, P.x - 0.010), ys = P.y + 0.021, s1 = [], s2 = [];
        for (let j = 0; j <= NJ; j++) { const x = Math.min(xi, xd) + (xd - Math.min(xi, xd)) * j / NJ, u = -P.z + 0.3, v = tahtaV(yan > 0 ? 4 : 7) + (xd - x - 0.09) * 0.62; s1.push(vernikAg.nokta(Q.set(x * yan, ys - (j === 0 && a > 0 ? 0.003 : 0), P.z), u, v)); s2.push(vernikAg.nokta(Q.set(x * yan, ys - KAL, P.z), u, v)); }
        ust.push(s1); alt.push(s2);
        kenU.push(vernikAg.nokta(Q.set(Math.min(xi, xd) * yan, ys - 0.003, P.z), P.z, tahtaV(2))); kenA.push(vernikAg.nokta(Q.set(Math.min(xi, xd) * yan, ys - KAL, P.z), P.z, tahtaV(2) - KAL));
      }
      for (let i = 0; i < NI; i++) { for (let j = 0; j < NJ; j++) { vernikAg.dortgen(ust[i][j], ust[i][j + 1], ust[i + 1][j + 1], ust[i + 1][j]); vernikAg.dortgen(alt[i][j], alt[i + 1][j], alt[i + 1][j + 1], alt[i][j + 1]); } vernikAg.dortgen(kenU[i], kenA[i], kenA[i + 1], kenU[i + 1]); }
    }
    // baş döşemesi: boyuna çıtalar, uçları gövdenin kıvrımına uyar; aralarından beyaz kaplama görünür
    const GEN = 0.080, ARA = 0.015, zA = -1.492;
    for (let k = -4; k <= 4; k++) {
      const x = k * (GEN + ARA), dis = Math.abs(x) + GEN / 2; if (icGenislik(zA - 0.05, BAS_Y) < dis - GEN * 0.75) continue;
      const son = (c) => Math.min(zA - 0.02, burunZ(Math.max(0.030, Math.abs(c)) + 0.016, BAS_Y - 0.016));
      tahta(vernikAg, { a0: zA, a1: son, c0: x - GEN / 2, c1: x + GEN / 2, y: BAS_Y, kal: 0.016, j: k + 5, pah: 0.0035 });
    }
    // kenar çıtası: döşemeyi gövdeye bağlar, dış kenarı kaplamaya yaslanır (kaburgalar içinden geçer), çıtaların ucunu örter
    const KE = 0.046, zE = burunZ(0.040, BAS_Y + 0.011);
    for (const yan of [1, -1]) {
      const y = BAS_Y + 0.0055 - (yan < 0 ? 0.0004 : 0), dis = (z) => icGenislik(z, y) + 0.005, nx = (z) => { const e = 0.02, dx = dis(z - e) - dis(z + e), l = Math.hypot(dx, 2 * e); return [2 * e / l, dx / l]; };
      const zU = (u) => zA + (zE - zA) * (1 - Math.pow(1 - u, 1.4));
      supur(vernikAg, 40, (u, h) => { const z = zU(u), [a, b] = nx(z); return h.set(yan * (dis(z) - a * KE / 2), y, z - b * KE / 2); }, (u, h) => { const [a, b] = nx(zU(u)); return h.set(yan * a, 0, b).normalize(); }, (u, h) => h.set(0, 1, 0), KE, 0.012, true);
    }
    // burunda iki kenar çıtasını bağlayan takoz (iç bodoslamanın dibi buna oturur)
    { const zT = burunZ(0.100, BAS_Y + 0.011), k = [[-0.100, zT], [0, zT + 0.018], [0.100, zT], [0.034, zE - 0.02], [-0.034, zE - 0.02]], yT = BAS_Y + 0.0135, ust = k.map(([x, z]) => vernikAg.nokta(P.set(x, yT, z), x + 0.4, tahtaV(9) + (z - zT + 0.07) * 0.6)); for (let i = 1; i < 4; i++) vernikAg.ucgen(ust[0], ust[i], ust[i + 1]);
      for (let i = 0; i < 2; i++) { const [a, b] = [k[i], k[i + 1]], n = (p, y, v) => vernikAg.nokta(P.set(p[0], y, p[1]), p[0] + 0.4, tahtaV(9) + v); vernikAg.dortgen(n(a, yT, 0.014), n(b, yT, 0.014), n(b, BAS_Y, 0), n(a, BAS_Y, 0)); } }
    // çıtaları taşıyan iki kuşak
    for (const [z, j] of [[-1.535, 9], [-1.86, 3]]) tahta(vernikAg, { eksen: 'x', a0: (c, yy) => -icGenislik(c, yy) - 0.004, a1: (c, yy) => icGenislik(c, yy) + 0.004, c0: z - 0.022, c1: z + 0.022, y: BAS_Y - 0.0165, kal: 0.026, j });
  }

  // 5) omurga ve baş bodoslaması (ortadaki boyuna ağaç; burunda yukarı kıvrılır)
  {
    const merkez = (u, h) => { if (u < 0.86) { const s = u / 0.86; govde(s, 0, 1, h); h.x = 0; h.y -= 0.016; } else { const t = (u - 0.86) / 0.14 * 0.985; govde(1, Math.min(t, 1), 1, h); h.x = 0; if (t > 1) h.y += (t - 1) * (borda(1) - omurga(1)); h.z -= 0.014; } return h; };
    const genYon = (u, h) => h.set(1, 0, 0);
    const yukYon = (u, h) => { const e = 0.01; merkez(Math.min(1, u + e), _a); merkez(Math.max(0, u - e), _b); _a.sub(_b).normalize(); return h.set(0, _a.z, -_a.y).normalize(); };
    supur(disAg, 70, merkez, genYon, yukYon, 0.034, 0.05, true);
  }

  // 6) eğriler (içteki kaburgalar)
  for (let s = 0.07; s < 0.93; s += 0.0445) {
    const NT = 22, on = [], arka = [];
    for (const [dz, dizi] of [[0.011, on], [-0.011, arka]]) {
      for (let j = -NT; j <= NT; j++) {
        const yan = j < 0 ? -1 : 1, t = Math.min(0.955, Math.abs(j) / NT);
        govde(s, t, yan, P); govdeNormal(s, t, yan, N1);
        const ic1 = Q.copy(P).addScaledVector(N1, -KALINLIK - BINDIRME * 0.5), ic2 = _c.copy(P).addScaledVector(N1, -KALINLIK - BINDIRME * 0.5 - 0.015);
        ic1.z += dz; ic2.z += dz;
        const ko = (0.55 + 0.45 * Math.pow(t, 0.8)) * kose(s);
        const ya = Math.min(0.62, yipranma(s, t) + 0.2), en = dz > 0 ? 0 : 0.026;
        dizi.push([icAg.nokta(ic1, j * 0.05, 0.020, ko * 0.8, ya), icAg.nokta(ic2, j * 0.05, 0.035, ko, ya), icAg.nokta(ic2, j * 0.05, 0.040 + en, ko, ya), icAg.nokta(ic1, j * 0.05, 0.060 + en, ko * 0.8, ya)]);
      }
    }
    for (let j = 0; j < on.length - 1; j++) {
      icAg.dortgen(on[j][2], arka[j][2], arka[j + 1][2], on[j + 1][2]);          // üst yüz
      icAg.dortgen(on[j][0], on[j][1], on[j + 1][1], on[j + 1][0]);              // ön yan
      icAg.dortgen(arka[j][3], arka[j + 1][3], arka[j + 1][1], arka[j][1]);      // arka yan
    }
  }

  // 7) oturaklar: her biri tek parça tahta, uçları gövdenin kıvrımına uyar
  const oturak = (z0, z1, yUst, j) => {
    const uc = (c, yy) => icGenislik(c, yy) + 0.006;
    tahta(vernikAg, { eksen: 'x', a0: (c, yy) => -uc(c, yy), a1: uc, c0: z0, c1: z1, y: yUst, kal: 0.032, j, pah: 0.007 });
  };
  const OTURAK_Y = 0.205;
  oturak(-0.02, 0.21, OTURAK_Y, 1);       // kürekçi oturağı (bakan kişi burada)
  // oturak dirsekleri: oturağı küpeşteye bağlayan, içi kavisli eğri ağaçlar
  const dirsek = (zm, yUst, j) => {
    let s0 = 0, s1 = 1; for (let i = 0; i < 26; i++) { const m = (s0 + s1) / 2; govde(m, 1, 1, _a); if (_a.z > zm) s0 = m; else s1 = m; }
    const yC = borda(s0) - 0.006, kal = 0.015, dis = (y) => icGenislik(zm, y) + 0.004, xT = dis(yC), x0 = dis(yUst), BOY = 0.215;
    const b0 = [xT - 0.030, yC], b1 = [xT - 0.050, yUst + 0.060], b2 = [x0 - 0.075, yUst + 0.026], b3 = [x0 - BOY, yUst + 0.014], N = 22, dik = yC - yUst, ic = [], dk = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; ic.push([0, 1].map((e) => k[0] * b0[e] + k[1] * b1[e] + k[2] * b2[e] + k[3] * b3[e]));
      const l = t * (dik + BOY); if (l < dik) { const y = yC - l; dk.push([dis(y), y]); } else dk.push([x0 - (l - dik), yUst - 0.0015]);
    }
    const PAH = 0.0045, icP = ic.map((p, i) => { const q = dk[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [p[0] + (q[0] - p[0]) / l * PAH, p[1] + (q[1] - p[1]) / l * PAH]; });
    for (const yan of [1, -1]) {
      const n = (p, dz, v = 0) => vernikAg.nokta(P.set(p[0] * yan, p[1], zm + dz), p[0] + j * 0.31, tahtaV(j) + (p[1] - yUst - 0.10) * 0.60 + v);
      for (const d of [1, -1]) { const a = icP.map((p) => n(p, d * kal)), b = dk.map((p) => n(p, d * kal)), e = icP.map((p) => n(p, d * kal)), f = ic.map((p) => n(p, d * (kal - PAH), 0.004)); for (let i = 0; i < N; i++) { vernikAg.dortgen(a[i], b[i], b[i + 1], a[i + 1]); vernikAg.dortgen(e[i], f[i], f[i + 1], e[i + 1]); } }
      const g = ic.map((p) => n(p, kal - PAH, 0.012)), h = ic.map((p) => n(p, PAH - kal, -0.012)); for (let i = 0; i < N; i++) vernikAg.dortgen(g[i], h[i], h[i + 1], g[i + 1]);
      for (const i of [0, N]) vernikAg.dortgen(n(ic[i], kal - PAH, 0.012), n(dk[i], kal, 0.012), n(dk[i], -kal, -0.012), n(ic[i], PAH - kal, -0.012));
    }
  };
  dirsek(0.095, OTURAK_Y, 6); dirsek(-1.352, 0.245, 10); dirsek(1.13, 0.225, 8);
  oturak(-1.46, -1.25, 0.245, 3);         // baş oturağı
  for (let k = 0; k < 4; k++) oturak(0.905 + k * 0.109, 0.905 + k * 0.109 + 0.099, 0.225, 5 + k * 2);   // kıç oturağı: dört tahta

  const FARS_Y = -0.040;
  // oturakları taşıyan kuşak: gövdenin içinde boydan boya uzanan çıta
  for (const yan of [1, -1]) {
    const yK = (z) => { const n = [[-1.95, 0.176], [-1.355, 0.194], [0.095, 0.154], [1.10, 0.174]]; for (let i = 1; i < n.length; i++) if (z <= n[i][0] || i === n.length - 1) { const t = adim01(n[i - 1][0], n[i][0], z); return n[i - 1][1] * (1 - t) + n[i][1] * t; } };
    supur(icAg, 54, (u, h) => { const z = 1.30 - 2.78 * u, y = yK(z); return h.set(yan * (icGenislik(z, y) - 0.013), y, z); }, (u, h) => h.set(1, 0, 0), (u, h) => h.set(0, 1, 0), 0.036, 0.034, true);
  }

  // 8) farş tahtaları (tabandaki boyuna döşeme): uçları gövdeye uyar, aralarında ince boşluk
  {
    const GEN = 0.112, ARA = 0.013;
    // iki uçtan da: tahtanın alt yüzü kaburganın üstünde kaldığı son nokta
    const uc = (c, yon) => { let a = -0.3, b = yon < 0 ? -1.90 : 1.16; const sigar = (z) => egriYuk(z, Math.abs(c)) <= FARS_Y - 0.016; if (sigar(b)) return b; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; if (sigar(m)) a = m; else b = m; } return (a + b) / 2; };
    for (let k = -3; k <= 3; k++) {
      const x = k * (GEN + ARA), dis = Math.abs(x) + GEN / 2, x0 = x - GEN / 2, x1 = x + GEN / 2;
      if (egriYuk(-0.3, dis) > FARS_Y - 0.016) continue;
      // uç düz kesilir: iki köşenin kısa olanı (dış köşe) sınırdır, iç köşe pahlanır
      const kenar = (yon) => { let a = uc(x0, yon), b = uc(x1, yon); const enCok = GEN * 1.15; if (yon < 0) { if (a < b - enCok) a = b - enCok; if (b < a - enCok) b = a - enCok; } else { if (a > b + enCok) a = b + enCok; if (b > a + enCok) b = a + enCok; } return (c) => a + (b - a) * (c - x0) / GEN; };
      tahta(dosemeAg, { a0: kenar(1), a1: kenar(-1), c0: x0, c1: x1, y: FARS_Y, kal: 0.016, j: k * 3 + 10, pah: 0.0035 });
    }
  }

  // 9) ıskarmozlar (küreğin oturduğu maden çatal) ve kürekler
  const ISK_Z = -0.30;
  const iskS = (() => { let s0 = 0, s1 = 1; for (let i = 0; i < 28; i++) { const sm = (s0 + s1) / 2; govde(sm, 1, 1, _a); if (_a.z > ISK_Z) s0 = sm; else s1 = sm; } return (s0 + s1) / 2; })();
  govde(iskS, 1, 1, P);
  const iskX = P.x - 0.004, iskY = P.y + 0.02;
  const kurekler = [];
  for (const yan of [1, -1]) {
    // küpeşte üstünde takoz
    vernikAg.kutu(yan * iskX, iskY + 0.012, ISK_Z, 0.06, 0.028, 0.17, 'z');
    // çatal: açık halka + mil
    const halka = new THREE.TorusGeometry(0.036, 0.0065, 10, 28, Math.PI * 1.5);
    madenAg.ekle(halka, new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeRotationZ(-Math.PI * 0.25)).setPosition(yan * iskX, iskY + 0.026 + 0.05, ISK_Z));
    madenAg.ekle(new THREE.CylinderGeometry(0.0075, 0.0075, 0.05, 10), new THREE.Matrix4().makeTranslation(yan * iskX, iskY + 0.026 + 0.012, ISK_Z));

    // kürek: tutamak (içeride) → şaft → pala (dışarıda). Yerel ekseni +Y dışarı doğru.
    const k = new Ag(), deri = new Ag();
    const IC = 0.70, DIS = 1.78;
    k.ekle(new THREE.CylinderGeometry(0.0165, 0.0165, 0.15, 16), new THREE.Matrix4().makeTranslation(0, -IC + 0.075, 0), 0.15, 0);          // tutamak
    k.ekle(new THREE.CylinderGeometry(0.022, 0.0175, 0.035, 16), new THREE.Matrix4().makeTranslation(0, -IC + 0.1675, 0), 0.035, 0.15);      // geçiş
    k.ekle(new THREE.CylinderGeometry(0.021, 0.022, IC - 0.185 + 1.12, 16, 6), new THREE.Matrix4().makeTranslation(0, (-IC + 0.185 + 1.12) / 2, 0), IC - 0.185 + 1.12, 0.185); // şaft
    // pala: yassılaşan uç
    const pala = new THREE.CylinderGeometry(0.07, 0.021, 0.66, 18, 8);
    { const pp = pala.attributes.position; for (let i = 0; i < pp.count; i++) { const yy = (pp.getY(i) + 0.33) / 0.66, yas = 1 - 0.86 * Math.min(1, yy * 2.2); pp.setZ(i, pp.getZ(i) * Math.max(0.14, yas) * (1 - 0.35 * yy)); pp.setX(i, pp.getX(i) * (1 + 0.0 * yy)); } }
    k.ekle(pala, new THREE.Matrix4().makeTranslation(0, 1.12 + 0.33, 0), 0.66, 1.8);
    k.ekle(new THREE.SphereGeometry(0.0165, 16, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.Matrix4().makeTranslation(0, -IC, 0), 0.03, 0);
    deri.ekle(new THREE.CylinderGeometry(0.0255, 0.0255, 0.26, 16), new THREE.Matrix4().makeTranslation(0, 0.0, 0));
    deri.ekle(new THREE.TorusGeometry(0.0285, 0.008, 8, 20), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, -0.115, 0));
    const grup = new THREE.Group();
    grup.userData = { ag: k, deri, yan };
    grup.position.set(yan * iskX, iskY + 0.026 + 0.045, ISK_Z);
    kurekler.push(grup);
  }

  // --- malzemeler ---
  const yukle = new THREE.TextureLoader(yonetici);
  const doku = (yol, renkli, tekrar = [1, 1], don = 0) => {
    if (!yol) return null;
    const d = yukle.load(yol);
    d.wrapS = d.wrapT = THREE.RepeatWrapping; d.repeat.set(tekrar[0], tekrar[1]); d.rotation = don;
    d.colorSpace = renkli ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    d.anisotropy = renderer ? Math.min(4, renderer.capabilities.getMaxAnisotropy()) : 4;
    return d;
  };
  const A = liste.ahsap || {};
  const don = A.don || 0;
  const ahsapRenk = doku(A.renk, true, [1, 1], don), ahsapNormal = doku(A.normal, false, [1, 1], don), ahsapPuruz = doku(A.puruz, false, [1, 1], don);
  const varDoku = !!ahsapRenk;
  // cilalı ahşap: ayrı bir cila katmanı (clearcoat) tümleşik ekran kartlarında pahalı; düşük pürüzle aynı parlaklık elde ediliyor
  const vernik = pusBagla(new THREE.MeshStandardMaterial({
    color: varDoku ? new THREE.Color(1.42, 1.48, 1.08) : 0x7a4a2a, map: ahsapRenk, normalMap: ahsapNormal, roughnessMap: ahsapPuruz,
    roughness: varDoku ? 0.50 : 0.45, metalness: 0, envMapIntensity: 1.15, side: THREE.DoubleSide,
  }));
  // iç boya: köşe rengi (koyuluk, yıpranma) taşır; yıpranmanın çok olduğu ve ahşabın damarının açık olduğu yerde boya soyulur, alttan ahşap görünür
  const boyaIc = pusBagla(new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xd6cdb4, map: ahsapRenk, roughnessMap: ahsapPuruz, normalMap: ahsapNormal, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.66, metalness: 0, side: THREE.DoubleSide }), (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', /* glsl */`
        float koyuK = 1.0, asinK = 0.0;
        #ifdef USE_COLOR
          koyuK = vColor.r; asinK = vColor.g;
        #endif
        #ifdef USE_MAP
          vec3 ahsapR = texture2D( map, vMapUv ).rgb;
          float damar = dot( ahsapR, vec3( 0.45, 0.40, 0.15 ) );
          float soyuk = smoothstep( 0.56, 0.70, asinK * 0.80 + ( damar - 0.13 ) * 1.7 );
          vec3 boya = diffuseColor.rgb * ( 0.80 + 1.1 * damar );
          diffuseColor.rgb = mix( boya, ahsapR * 0.85, soyuk ) * koyuK;
        #else
          diffuseColor.rgb *= koyuK;
        #endif`)
      .replace('#include <color_fragment>', '');
  });
  boyaIc.userData.boyali = true;
  boyaIc.customProgramCacheKey = () => 'sandal-ic-boya';
  const boyaDis = pusBagla(new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.5, metalness: 0, side: THREE.DoubleSide })); if (cevre.islak) { boyaDis.userData.boyali = true; boyaDis.customProgramCacheKey = () => 'sandal-dis-islak'; }
  const doseme = pusBagla(new THREE.MeshStandardMaterial({ color: varDoku ? new THREE.Color(1.30, 1.34, 0.98) : 0x8a6a48, map: ahsapRenk, normalMap: ahsapNormal, roughnessMap: ahsapPuruz, roughness: 0.68, metalness: 0, side: THREE.DoubleSide }));
  const kurekM = pusBagla(new THREE.MeshStandardMaterial({ color: varDoku ? new THREE.Color(1.9, 1.78, 1.55) : 0xc9a777, map: ahsapRenk, roughnessMap: ahsapPuruz, normalMap: ahsapNormal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.42, metalness: 0, side: THREE.DoubleSide }));
  const maden = pusBagla(new THREE.MeshStandardMaterial({ color: 0xa08a5a, roughness: 0.42, metalness: 0.9, side: THREE.DoubleSide }));
  const deriM = pusBagla(new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }));

  const parca = (ag, malz, olcek) => { const m = new THREE.Mesh(ag.bitir(olcek), malz); m.castShadow = m.receiveShadow = true; return m; };
  // içerideki parçalar yalnız asıl kamerada çizilir (1. katman); su yansımasında görünmezler, boşuna çizilmesinler
  const ic = [parca(icAg, boyaIc), parca(vernikAg, vernik), parca(dosemeAg, doseme), parca(madenAg, maden, 1)];
  for (const m of ic) m.layers.set(1);
  govdeGrubu.add(parca(disAg, boyaDis), ...ic);

  // --- ayrıntılar ---
  const ayrinti = [];
  if (kar.acik) {      // küpeşte, göğüslük ve kıç aynasının üst kenarı
    const K = kupesteKari(iskS), du = (n) => Array.from({ length: n + 1 }, (_, i) => i / n), P0 = new THREE.Vector3(), yu = borda(0) + 0.022, B0 = yariGenislik(0) - 0.07;
    // göğüslük: 4. adımdaki örgünün üstünde, kenarlarından içeride
    const sU = 0.868; govde(sU, 1, 1, P0); const zU = P0.z, X = P0.x - 0.030; govde(0.942, 1, 1, P0); const zO = P0.z;
    for (const yan of [1, -1]) K.izgara(du(16), du(5), (a, b) => { govde(0.985 + (sU + 0.012 - 0.985) * a, 1, 1, P0); const t = Math.max(0, Math.min(1, (P0.z - zO) / (zU - zO))), xi = X * Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t))) + 0.010, xd = P0.x - 0.014; return [yan * (Math.min(xi, xd) + (xd - Math.min(xi, xd)) * b), P0.y + 0.0205, P0.z]; }, (x, z, a, b) => { const e = Math.min(a, 1 - a, b, 1 - b); return e < 0.01 ? -0.003 : 0.004 + 0.016 * karDalga(x * 14, z * 14); }, yan > 0);
    K.serit(du(40).map((t) => -B0 + 2 * B0 * t), (x) => [x, yu, KIC_Z + 0.076], () => [0, 1], (x) => 0.030 + 0.012 * karDalga(x * 11, 1.7), (x) => (Math.abs(x) > B0 - 0.02 ? 0.002 : 0.004 + 0.018 * karDalga(x * 9, 4.2)));
    const m = new THREE.Mesh(K.bitir(), karMalzemesi()); m.castShadow = false; m.receiveShadow = true; ayrinti.push(m);
  }
  // perçinler: her kaburganın her bindirmeyi kestiği yerde bakır bir baş
  {
    const bas = new THREE.SphereGeometry(0.0052, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2);
    const yerler = [];
    for (let sk = 0.07; sk < 0.93; sk += 0.0445) for (const yan of [1, -1]) for (let k = 1; k <= KAPLAMA; k++) {
      const t = Math.min(0.94, k / KAPLAMA - 0.012);
      govde(sk, t, yan, P); govdeNormal(sk, t, yan, N1);
      yerler.push([P.clone().addScaledVector(N1, -KALINLIK - BINDIRME * 0.5 - 0.0152), N1.clone().negate()]);
    }
    const bakir = pusBagla(new THREE.MeshStandardMaterial({ color: 0xb06a3a, roughness: 0.42, metalness: 0.9 }));
    const percin = new THREE.InstancedMesh(bas, bakir, yerler.length);
    const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), bir = new THREE.Vector3(1, 0.55, 1), yuk = new THREE.Vector3(0, 1, 0);
    yerler.forEach(([yer, nrm], i) => { q4.setFromUnitVectors(yuk, nrm); m4.compose(yer, q4, bir); percin.setMatrixAt(i, m4); });
    percin.instanceMatrix.needsUpdate = true; percin.receiveShadow = true;
    ayrinti.push(percin);
  }
  // bağlama halkası iç bodoslamada; halat ondan iner, döşemeye yığılır, ucu oturağın üstünden aşar
  const HALKA = new THREE.Vector3(0, 0.425, burunZ(0.027, 0.425) + 0.030);
  {
    const zemin = (x, z) => (z > -1.462 ? 0.245 : z < -1.49 ? BAS_Y + (Math.abs(x) > icGenislik(z, BAS_Y) - 0.056 || z < burunZ(0.100, BAS_Y) + 0.03 ? 0.0135 : 0) : BAS_Y + (0.245 - BAS_Y) * (z + 1.49) / 0.028);
    ayrinti.push(halatKur({ zemin, bagla: HALKA }).kok);
  }
  // galvanizli kova (su boşaltmak için), kürekçinin sağ önünde
  {
    const pr = [[0, 0.004], [0.098, 0.004], [0.104, 0], [0.128, 0.235], [0.133, 0.243], [0.128, 0.246], [0.122, 0.238], [0.099, 0.014], [0, 0.014]].map(([r, y]) => new THREE.Vector2(r, y));
    const govdeK = new THREE.LatheGeometry(pr, 28);
    const galvaniz = pusBagla(new THREE.MeshStandardMaterial({ color: 0x9da3a6, roughness: 0.48, metalness: 0.85, side: THREE.DoubleSide }));
    const kova = new THREE.Mesh(govdeK, galvaniz); kova.castShadow = kova.receiveShadow = true;
    const sap = new THREE.Mesh(new THREE.TorusGeometry(0.129, 0.0035, 6, 24, Math.PI), galvaniz);
    sap.position.y = 0.236; sap.rotation.x = Math.PI / 2 - 0.25; sap.castShadow = true;
    const g = new THREE.Group(); g.add(kova, sap); g.position.set(0.185, FARS_Y + 0.001, -0.62); g.rotation.y = 0.6;
    ayrinti.push(g);
  }
  // baş oturağında, halatın yanında eski radyo; yüzü kürekçiye dönük
  const radyo = radyoKur({ parlak, istasyonSayisi: BESTELER.length });
  radyo.kok.position.set(0.155, 0.246, -1.362); radyo.kok.rotation.y = -0.17;
  ayrinti.push(radyo.kok);
  {
    const halka = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0040, 10, 28), maden), mapa = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0036, 8, 18), maden), pul = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0175, 0.005, 20), maden);
    halka.position.set(0, HALKA.y - 0.004, HALKA.z); halka.rotation.x = 0.16; mapa.position.set(0, HALKA.y + 0.017, HALKA.z - 0.006); mapa.rotation.y = Math.PI / 2; pul.position.set(0, HALKA.y + 0.017, HALKA.z - 0.014); pul.rotation.x = Math.PI / 2;
    for (const m of [halka, mapa, pul]) m.castShadow = m.receiveShadow = true; ayrinti.push(halka, mapa, pul);
  }
  for (const a of ayrinti) { a.traverse((o) => { o.layers.set(1); }); govdeGrubu.add(a); }
  for (const g of kurekler) {
    g.add(parca(g.userData.ag, kurekM), parca(g.userData.deri, deriM, 1));
    govdeGrubu.add(g);
  }

  // Küreğin duruşu. fi: süpürme açısı (+ pala buruna doğru), teta: aşağı eğim, psi: palanın dikliği (0 yatık, 1 dik).
  // Küreğin yerel +Y ekseni şaft boyunca dışarı bakar; palanın geniş ekseni yerel X'tir.
  const _ky = new THREE.Vector3(), _xd = new THREE.Vector3(), _xk = new THREE.Vector3(), _kx = new THREE.Vector3(), _kz = new THREE.Vector3(), _ust = new THREE.Vector3(0, 1, 0), _km = new THREE.Matrix4();
  function kurekKoy(g, fi, teta, psi) {
    const yan = g.userData.yan, ct = Math.cos(teta);
    _ky.set(yan * ct * Math.cos(fi), -Math.sin(teta), -ct * Math.sin(fi));
    _xd.crossVectors(_ust, _ky).normalize();                             // yatık pala: geniş ekseni yatay
    _xk.copy(_ust).addScaledVector(_ky, -_ust.dot(_ky)).normalize();     // dik pala: geniş ekseni düşey
    const a = psi * Math.PI / 2;
    _kx.copy(_xd).multiplyScalar(Math.cos(a)).addScaledVector(_xk, Math.sin(a)).normalize();
    _kz.crossVectors(_kx, _ky);
    _km.makeBasis(_kx, _ky, _kz);
    g.quaternion.setFromRotationMatrix(_km);
  }
  for (const g of kurekler) kurekKoy(g, -0.2, 15 * Math.PI / 180, 0);

  // suyun sandalın içine "dolmasını" önleyen görünmez kapak: borda hizasında, yalnız derinliğe yazar
  {
    const ag = new Ag(), sol = [], sag = [];
    for (let j = 0; j <= NS; j++) { const s = j / NS; govde(s, 1, -1, P); sol.push(ag.nokta(P, 0, 0)); govde(s, 1, 1, P); sag.push(ag.nokta(P, 0, 0)); }
    for (let j = 0; j < NS; j++) ag.dortgen(sol[j], sag[j], sag[j + 1], sol[j + 1]);
    const kapak = new THREE.Mesh(ag.bitir(), new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide, fog: false }));
    kapak.renderOrder = 1; kapak.layers.set(1);
    govdeGrubu.add(kapak);
  }

  // bakan kişinin başı: boyun ekseni; göz biraz yukarıda ve önde
  const bas = new THREE.Group();
  bas.position.set(0, OTURAK_Y + 0.72, 0.02);
  kok.add(bas);
  const GOZ = new THREE.Vector3(0, 0.095, -0.085);

  const sallanma = { yuvarlan: 0.55 * Math.PI / 180, bas: 0.28 * Math.PI / 180, yuksel: 0.010, kat: 1 };      // kat: esintide artan salınım (esinti.js)
  // h: hareket.js'ten gelen ara durum (konum, yön, hız, küreklerin duruşu); verilmezse sandal yerinde durur.
  function guncelle(t, kamera, h) {
    // durgun suda çok hafif salınım: sandal dursa da su canlı
    let yalpa = sallanma.kat * sallanma.yuvarlan * (Math.sin(t * 0.83) + 0.45 * Math.sin(t * 1.37 + 1.1));
    let basA = sallanma.kat * sallanma.bas * (Math.sin(t * 0.61 + 2.0) + 0.5 * Math.sin(t * 1.13));
    const yuk = sallanma.kat * sallanma.yuksel * (Math.sin(t * 0.9 + 0.5) + 0.4 * Math.sin(t * 1.7));
    let egil = 0;
    if (h) {
      kok.position.x = h.x; kok.position.z = h.z; kok.rotation.y = -h.az;
      yalpa += h.yat;   // dönerken ve tek kürekle çekerken hafif yatar
      basA += h.bas;    // hızlanırken burun azıcık kalkar (ikisi de hareket.js'te, gecikmeli)
      for (const g of kurekler) {
        const k = h.kurek[g.userData.yan < 0 ? 0 : 1], yuzuyor = Math.max(0, 1 - Math.abs(k.teta - 15 * Math.PI / 180) * 30);
        kurekKoy(g, k.fi + yuzuyor * 0.02 * Math.sin(t * 0.37 + g.userData.yan * 2), k.teta + yuzuyor * 0.012 * Math.sin(t * 0.9 + g.userData.yan), k.psi);
      }
      egil = -(h.kurek[0].fi + h.kurek[1].fi) / 2 / 0.68;                      // çekişin sonunda gövde öne eğilir
    }
    kok.rotation.z = yalpa; kok.rotation.x = basA; kok.position.y = yuk;
    if (kamera) { kamera.position.copy(GOZ).applyEuler(kamera.rotation); kamera.position.z -= 0.055 * egil; kamera.position.y -= 0.012 * egil * egil; }
  }

  return { kok, bas, guncelle, kurekler, sallanma, radyo, kilit: { x: iskX, y: iskY + 0.026 + 0.045, z: ISK_Z } };
}
