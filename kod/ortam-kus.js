// Kuşlar, baykuşlar ve uzak köpek. Her tür, yayımlanmış ölçü ve spektrogramlardaki yapısına göre kurulur (hece, kayma, tekrar,
// aralık, tını); kayıt yoktur: her birey kendi dağarcığını kurar, her ötüşü biraz değiştirir.
// Her tür: (A) → { ot(an, guc, cikis, sira) → süre }; sira: nöbetin kaçıncı ötüşü (0'dan). Süreler saniye, sıklıklar Hz.
// Diziyle ötenler (guguk, kumru, ishak, karga …) her çağrıda diziden tek ötüş verir; diziyi ortam.js'teki nobet ve ara kurar.
// A: ortam-ortak.js'teki aletler.
import { TAU } from './ortam-ortak.js';

// düzey biçimi: a çıkış payı, b iniş payı (0–1)
const kabar = (a, b) => (u) => { const x = u < a ? u / a : u > 1 - b ? (1 - u) / b : 1; return x * x * (3 - 2 * x); };
const duz = (f0, f1, us = 1) => (u) => f0 * Math.pow(f1 / f0, Math.pow(u, us));
// üç noktadan geçen yumuşak kayma
const yay = (f0, f1, f2, orta = 0.5) => (u) => { const q = u < orta ? 0.5 - 0.5 * Math.cos(Math.PI * u / orta) : 0.5 - 0.5 * Math.cos(Math.PI * (u - orta) / (1 - orta)); return u < orta ? f0 * Math.pow(f1 / f0, q) : f1 * Math.pow(f2 / f1, q); };
const SAF = [1, 0.035, 0.012], ISLIK = [1, 0.06, 0.03];   // kuş ıslığı neredeyse tek sıklıktır; üst uyumlar çok zayıf

// Karatavuk: 3–4 sn'lik cümle, 3 sn ara. Önce 1,3–3,2 kHz'de ağır, flütsü 4–7 ses; ardından çok daha kısık, 3,5–8 kHz'lik cıvıltı.
export function karatavuk(A) {
  const { ara, tam, sec, r } = A, taban = ara(1650, 1950), ARALIK = [1, 1.122, 1.189, 1.26, 1.335, 1.42, 1.5, 1.587];
  const motif = () => {
    let k = tam(0, 7); const l = [];
    for (let i = tam(5, 7); i > 0; i--) {
      k = Math.max(0, Math.min(ARALIK.length - 1, k + sec([-3, -2, -1, 1, 2, 3]))); const f = taban * ARALIK[k], z = r();
      if (z < 0.46) l.push({ sure: ara(0.14, 0.34), f: yay(f * ara(0.90, 1.12), f, f * ara(0.94, 1.05), ara(0.12, 0.25)), g: kabar(0.16, 0.35), guc: ara(0.75, 1) });
      else if (z < 0.60) l.push({ sure: ara(0.15, 0.30), tril: [f, f * ara(0.92, 1.12), r() < 0.5 ? ara(24, 36) : ara(75, 110), ara(0.10, 0.24)], guc: ara(0.6, 0.85) });
      else if (z < 0.88) l.push({ sure: ara(0.09, 0.19), f: duz(f * ara(0.72, 0.9), f * ara(1.1, 1.38), ara(0.7, 1.5)), g: kabar(0.2, 0.3), guc: ara(0.6, 0.9) });
      else l.push({ sure: ara(0.10, 0.18), f: yay(f * 1.35, f * 0.95, f * 1.05, 0.55), g: kabar(0.15, 0.3), guc: ara(0.7, 0.95) });
      l[l.length - 1].bosluk = r() < 0.25 ? ara(0.10, 0.2) : ara(0.025, 0.07);
    }
    return l;
  };
  const dagarcik = Array.from({ length: 9 }, motif); let son = -1;
  return { ot(an, guc, cikis) {
    let m; do m = tam(0, dagarcik.length - 1); while (m === son); son = m;
    const M = dagarcik[m], hiz = ara(0.95, 1.06), perde = ara(0.985, 1.015), n = tam(2, 8), civ = [];
    for (let i = 0; i < n; i++) civ.push({ sure: ara(0.02, 0.07), bosluk: ara(0.012, 0.06), f0: ara(3400, 7600), k: ara(0.55, 1.5), g: ara(0.07, 0.2) });
    const c = A.cizim(M.reduce((t, h) => t + (h.sure + h.bosluk) * hiz, 0) + civ.reduce((t, h) => t + h.sure + h.bosluk, 0) + 0.2);
    let t = 0.01;
    for (const h of M) { if (h.tril) A.tril(c, t, h.sure * hiz, h.tril[0] * perde, h.tril[1] * perde, h.tril[2], h.tril[3], h.guc); else A.hece(c, t, h.sure * hiz, (u) => h.f(u) * perde, h.g, h.guc); t += (h.sure + h.bosluk) * hiz; }
    t += ara(0, 0.12);
    for (const h of civ) { A.hece(c, t, h.sure, duz(h.f0, h.f0 * h.k), kabar(0.3, 0.4), h.g, 0.01); t += h.sure + h.bosluk; }
    return A.ot(A.dalgalan(A.bitir(c), 0.35), SAF, an, guc, cikis);
  } };
}

// İspinoz: 2,1–2,8 sn, dakikada ~8. İki üç bölümlü, gittikçe hızlanıp alçalan kuru bir trilin sonunda süslü bir kapanış.
export function ispinoz(A) {
  const { ara, tam } = A;
  const turKur = () => ({ b: [
    { n: tam(4, 6), d: ara(0.155, 0.185), ust: ara(6200, 7400), alt: ara(3700, 4200), s: 0.062 },
    { n: tam(6, 8), d: ara(0.115, 0.14), ust: ara(5000, 5800), alt: ara(2900, 3300), s: 0.056 },
    { n: tam(3, 5), d: ara(0.10, 0.125), ust: ara(4000, 4600), alt: ara(2200, 2500), s: 0.060 }], sus: ara(0.9, 1.1) });
  const tur = [turKur(), turKur()]; let i = 0, kalan = tam(3, 6);
  return { ot(an, guc, cikis) {
    if (--kalan < 0) { i = 1 - i; kalan = tam(3, 6); }
    const T = tur[i], c = A.cizim(3.4); let t = 0.01, top = 0; const N = T.b.reduce((s, b) => s + b.n, 0);
    for (const b of T.b) for (let k = b.n + tam(-1, 1); k > 0; k--) {
      const y = top++ / N, g = 0.35 + 0.65 * Math.min(1, y * 1.6);
      A.hece(c, t, b.s, yay(b.ust * ara(0.98, 1.02), b.alt * 1.25, b.alt, 0.4), kabar(0.12, 0.45), g, 0.006);
      A.hece(c, t + b.s * 1.02, b.s * 0.32, duz(b.alt * 0.98, b.alt * 1.3), kabar(0.3, 0.5), g * 0.45, 0.006); t += b.d * ara(0.985, 1.015);
    }
    A.hece(c, t, 0.05, duz(2300 * T.sus, 5600), kabar(0.3, 0.3), 0.7); t += 0.085;                               // kapanış: yukarı, buruk, aşağı
    { const s = 0.13; A.hece(c, t, s, (u) => 4900 * T.sus * (1 + 0.10 * Math.sin(TAU * 85 * u * s)), kabar(0.15, 0.2), 0.85); t += s + 0.012; }
    A.hece(c, t, 0.17, yay(3900, 3000 * T.sus, 1900 * T.sus, 0.35), kabar(0.1, 0.5), 1); t += 0.17;
    const m = Math.min(c.f.length, Math.ceil((t + 0.06) * 1000)); c.sure = m / 1000; c.f = c.f.slice(0, m); c.g = c.g.slice(0, m);
    return A.ot(A.dalgalan(A.bitir(c), 0.3), SAF, an, guc * 0.8, cikis);
  } };
}

// Büyük baştankara: yarım saniyede bir yinelenen iki ya da üç sesli bir kalıp ("ti-ta, ti-ta"), 3–7 kez.
export function bastankara(A) {
  const { ara, tam, r } = A;
  const kur = () => (r() < 0.5
    ? { d: ara(0.36, 0.44), h: [[0, 0.11, 5300, 5050, 0.8], [0.17, 0.13, 3950, 3850, 1]] }
    : { d: ara(0.46, 0.54), h: [[0, 0.055, 2750, 3900, 0.75], [0.055, 0.12, 3850, 3790, 1], [0.21, 0.06, 5300, 4300, 0.7], [0.30, 0.085, 2420, 2340, 0.55]] });
  const tur = [kur(), kur()], ton = ara(0.96, 1.04); let i = 0;
  return { ot(an, guc, cikis) {
    if (r() < 0.25) i = 1 - i; const T = tur[i], n = tam(3, 7), c = A.cizim(n * T.d + 0.15);
    for (let k = 0; k < n; k++) for (const [t, s, a, b, g] of T.h) A.hece(c, 0.01 + k * T.d + t + ara(-0.004, 0.004), s, duz(a * ton, b * ton), kabar(0.13, 0.4), g * (0.65 + 0.35 * Math.min(1, (k + 1) / 2)));
    return A.ot(A.dalgalan(A.bitir(c), 0.3), SAF, an, guc * 0.7, cikis);
  } };
}

// Kızılgerdan: ince, hüzünlü; 1,5–3 sn, 4–6 sn ara. Uzun tiz sesler (3–4,5 kHz ve 5,6–8 kHz), arada hızlı süzülen küçük titreşimler.
export function kizilgerdan(A) {
  const { ara, tam, r } = A;
  return { ot(an, guc, cikis) {
    const l = []; let tiz = r() < 0.5;
    for (let i = tam(4, 7); i > 0; i--) {
      const z = r(), f = tiz ? ara(5600, 8000) : ara(2900, 4300); if (r() < 0.6) tiz = !tiz;
      if (z < 0.50) { const s = ara(0.16, 0.46), e = ara(0.93, 1.05); l.push([s, yay(f * ara(1.0, 1.12), f, f * e, 0.2), kabar(0.22, 0.45), tiz ? ara(0.3, 0.5) : ara(0.6, 1)]); }
      else if (z < 0.68) l.push([ara(0.2, 0.45), null, [f, f * ara(0.75, 1.02), ara(20, 42), ara(0.12, 0.34)], tiz ? 0.32 : ara(0.45, 0.75)]);
      else l.push([ara(0.05, 0.11), duz(f * ara(1.15, 1.5), f * ara(0.7, 0.9), 0.7), kabar(0.2, 0.4), tiz ? 0.3 : 0.6]);
    }
    const c = A.cizim(l.reduce((t, h) => t + h[0] + 0.07, 0) + 0.1); let t = 0.01;
    for (const [s, f, g, q] of l) { if (f) A.hece(c, t, s, f, g, q); else A.tril(c, t, s, ...g, q); t += s + ara(0.008, 0.07); }
    return A.ot(A.dalgalan(A.bitir(c), 0.35), SAF, an, guc * 0.7, cikis);
  } };
}

// Guguk: 0,1 sn'lik kavisli ilk ses (~700 Hz), 0,39 sn sonra düz ikinci ses (~550 Hz, 0,2 sn). Her 1,5 sn'de bir, dizi hâlinde.
export function guguk(A) {
  const { ara } = A, ton = ara(0.96, 1.04);
  return { ot(an, guc, cikis, sira = 1) {
    const c = A.cizim(0.62), g = sira ? 1 : 0.75;
    A.hece(c, 0.005, 0.125, yay(660 * ton, 735 * ton, 640 * ton, 0.35), kabar(0.25, 0.4), g * 0.8, 0.002); A.hece(c, 0.39, 0.21, yay(545 * ton, 555 * ton, 545 * ton, 0.3), kabar(0.18, 0.4), g, 0.002);
    return A.ot(A.dalgalan(A.bitir(c), 0.3), [1, 0.05, 0.02], an, guc, cikis);
  } };
}

// Kumru: "gu-guuu-gu", 1,55 sn'de bir; ~550 Hz'de üç kavisli ses. Köyün damlarından.
export function kumru(A) {
  const { ara } = A, f = ara(500, 560);
  return { ot(an, guc, cikis) {
    const c = A.cizim(1.18);
    A.hece(c, 0.005, 0.23, yay(f * 0.88, f * 1.09, f * 0.93), kabar(0.3, 0.35), 0.75, 0.003); A.hece(c, 0.285, 0.37, yay(f * 0.90, f * 1.05, f * 0.95, 0.4), kabar(0.22, 0.35), 1, 0.003); A.hece(c, 0.925, 0.23, yay(f * 0.90, f * 1.03, f * 0.90, 0.4), kabar(0.3, 0.4), 0.65, 0.003);
    return A.ot(A.dalgalan(A.bitir(c), 0.2), [1, 0.10, 0.03], an, guc, cikis);
  } };
}

// Serçe: köyden dağınık, kısa cıvıltılar (2,5–5 kHz, 70–120 ms)
export function serce(A) {
  const { ara, tam, r } = A;
  return { ot(an, guc, cikis) {
    const n = tam(2, 6), l = []; let t = 0.01; for (let i = 0; i < n; i++) { l.push(t); t += ara(0.28, 0.9); }
    const c = A.cizim(t + 0.1), f = ara(3000, 3700);
    for (const t0 of l) { const q = f * ara(0.9, 1.1), s = ara(0.07, 0.12); A.hece(c, t0, s, yay(q * 0.85, q * 1.32, q * 0.8, ara(0.3, 0.55)), kabar(0.15, 0.4), ara(0.6, 1), 0.02); if (r() < 0.35) A.hece(c, t0 + s + 0.02, 0.05, duz(q * 1.25, q * 0.8), kabar(0.2, 0.4), 0.5, 0.02); }
    return A.ot(A.bitir(c), [1, 0.22, 0.10, 0.04], an, guc * 0.55, cikis);
  } };
}

// Kırlangıç: uçarken 3–7 kHz'i dikine tarayan 30–45 ms'lik "vit" sesleri, çoğu tek ya da çift; ara sıra 1,5–3 sn'lik aceleci cıvıltı.
export function kirlangic(A) {
  const { ara, tam, r, sec } = A;
  const vit = (c, t, g) => { const u = ara(5600, 6900), a = ara(3000, 3500), s = ara(0.028, 0.045); A.hece(c, t, s, r() < 0.65 ? yay(a * 1.1, u, a, 0.3) : duz(a, u), kabar(0.2, 0.35), g, 0.012); };
  return { ot(an, guc, cikis) {
    if (r() < 0.68) { const c = A.cizim(2.4); let t = 0.01; for (let i = tam(1, 3); i > 0; i--) { vit(c, t, 1); if (r() < 0.5) vit(c, t + ara(0.09, 0.12), 0.9); t += ara(0.4, 0.75); } return A.ot(A.dalgalan(A.bitir(c), 0.3), ISLIK, an, guc * 0.6, cikis); }
    const c = A.cizim(ara(1.6, 2.9)); let t = 0.01;
    while (t < c.sure - 0.3) {
      const z = r(), f = ara(3000, 5200), g = ara(0.45, 1);
      if (z < 0.55) vit(c, t, g); else if (z < 0.85) A.hece(c, t, ara(0.04, 0.08), yay(f * 1.35, f * 0.85, f * 1.2, 0.5), kabar(0.2, 0.3), g); else { const s = ara(0.12, 0.2), h = ara(45, 60); A.hece(c, t, s, (u) => f * (1 + 0.12 * Math.sin(TAU * h * u * s)), kabar(0.15, 0.2), g * 0.8); t += s * 0.8; }
      t += sec([0.075, 0.09, 0.11, 0.13]) * ara(0.9, 1.15);
    }
    return A.ot(A.dalgalan(A.bitir(c), 0.35), ISLIK, an, guc * 0.5, cikis);
  } };
}

// Alaca baykuş: "huuu" (0,75 sn, 770 → 875 → 790 Hz), 3–4 sn bekleyiş, tek kısa "hu", sonra titreyerek uzayan son ses.
export function alacaBaykus(A) {
  const { ara } = A, ton = ara(0.92, 1.03);
  return { ot(an, guc, cikis) {
    const ilk = ara(0.70, 0.82), t2 = 0.02 + ilk + ara(2.7, 3.8), son = ara(1.25, 1.6), h = ara(11.5, 14), c = A.cizim(t2 + 0.55 + son + 0.1);
    A.hece(c, 0.02, ilk, yay(770 * ton, 875 * ton, 790 * ton, 0.4), kabar(0.22, 0.4), 0.9, 0.002);
    A.hece(c, t2, 0.10, yay(760 * ton, 800 * ton, 770 * ton), kabar(0.35, 0.45), 0.4, 0.002);
    const tit = (u) => Math.max(0, 1 - u * 1.7);   // titreme sona doğru düzleşir
    A.hece(c, t2 + 0.40, son, (u) => (800 + 75 * Math.sin(Math.PI * Math.min(1, u * 1.15)) - 45 * u) * ton * (1 + 0.016 * tit(u) * Math.sin(TAU * h * u * son)), (u) => kabar(0.18, 0.4)(u) * (1 - 0.42 * tit(u) * (0.5 + 0.5 * Math.cos(TAU * h * u * son))), 1, 0.002);
    return A.ot(A.dalgalan(A.bitir(c), 0.2), [1, 0.07, 0.035, 0.01], an, guc, cikis);
  } };
}

// İshak kuşu: tek, kısa bir "tüü": 1,95 kHz'den 30 ms'de inip 1,3 kHz'de 0,25 sn düz kalır; 2,7 sn'de bir, saat gibi, uzun diziyle.
export function ishak(A) {
  const { ara } = A, f = ara(1230, 1360);
  return { ot(an, guc, cikis) {
    const c = A.cizim(0.32), s = ara(0.25, 0.29), q = f * ara(0.995, 1.005);
    A.hece(c, 0.005, s, (u) => q * (1 + 0.36 * Math.exp(-u * s / 0.013) - 0.012 * u), (u) => kabar(0.10, 0.45)(u) * (0.7 + 0.3 * Math.min(1, u * 6)), 1, 0.0015);
    return A.ot(A.dalgalan(A.bitir(c), 0.2), [1, 0.045, 0.02], an, guc * 0.8, cikis);
  } };
}

// --- boğuk ve kaba sesler: dolu bir uyum dizisi, her devirde ufak düzensizlik ve hırıltı; örnek örnek hesaplanır ---
// zarf(f): f Hz'deki uyumun gücü; f0(u): temel sıklık; puruz: devirden devire oynama; hirilti: gürültü payı; kaba: 40–130 Hz'lik çatlama
const N = 2048;
function uyumTablosu(A, ort, zarf) {
  const { SR, r } = A, tablo = new Float32Array(N + 1), K = Math.min(32, Math.floor(Math.min(9000, SR * 0.45) / ort)); let guc = 0;
  for (let k = 1; k <= K; k++) { const g = zarf(k * ort), w = TAU * k / N, c = 2 * Math.cos(w), q = r() * TAU; guc += g * g; if (g < 0.004) continue; let y1 = Math.sin(q - w), y2 = Math.sin(q - 2 * w); for (let i = 0; i <= N; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; tablo[i] += g * y; } }
  const olcek = 1 / Math.sqrt(guc) / 2.2; for (let i = 0; i <= N; i++) tablo[i] *= olcek; return tablo;
}
function* kabaSes(A, tablo, { sure, f0, gur, puruz = 0.02, hirilti = 0.15, kaba = 0, kabaHiz = 60 }) {
  const { SR, r } = A, n = Math.floor(SR * sure), v = new Float32Array(n); let faz = r(), oy = 1, y = 0, kf = r(), h1 = 0, h2 = 0;
  let F = f0(0), G = 0, dF = 0, dG = 0;   // sıklık ve düzey 32 örnekte bir hesaplanır, arası düz geçilir
  for (let i = 0; i < n; i++) {
    if (i % 32 === 0) { const u = Math.min(1, (i + 32) / n); dF = (f0(u) - F) / 32; dG = (gur(u) - G) / 32; }
    F += dF; G += dG; faz += F * oy / SR; if (faz >= 1) { faz -= 1; oy = 1 + (r() - 0.5) * 2 * puruz; y = (r() - 0.5) * puruz * 6; }
    const p = faz * N, q = p | 0, s = tablo[q] + (tablo[q + 1] - tablo[q]) * (p - q);
    kf += kabaHiz * (1 + 0.2 * y) / SR; if (kf >= 1) kf -= 1; const w = r() * 2 - 1; h1 += (w - h1) * 0.42; h2 += (h1 - h2) * 0.08;
    v[i] = (s * (1 + y) * (1 - kaba * 4 * kf * (1 - kf)) + (h1 - h2) * hirilti * (0.6 + 0.4 * Math.abs(s))) * G; if ((i & 1023) === 1023) yield;
  }
  return A.tampon(v);
}
const tumsek = (f, m, g) => Math.exp(-Math.pow(Math.log2(f / m) / g, 2));

// Karga: 0,42–0,54 sn'lik kemerli "kraa", temel ~290 Hz; güç 1–3,3 kHz'de, 4 kHz'de çukur, üstünde ikinci bir kuşak. 0,9 sn arayla 2–4 kez.
export function karga(A) {
  const { ara } = A, ort = ara(275, 310);
  const tablo = uyumTablosu(A, ort, (f) => 0.25 * tumsek(f, 560, 0.5) + tumsek(f, 1500, 0.75) + 0.55 * tumsek(f, 2900, 0.35) + 0.22 * tumsek(f, 6200, 0.45));
  let ton = 1;
  return { ot(an, guc, cikis, sira = 0) {
    if (sira === 0) ton = ara(0.97, 1.04);
    const sure = ara(0.42, 0.54), b = kabaSes(A, tablo, { sure, f0: (u) => ort * ton * (0.90 + 0.17 * Math.sin(Math.PI * Math.min(1, 0.08 + u * 0.92)) - 0.05 * u), gur: (u) => kabar(0.10, 0.28)(u) * (1 - 0.25 * u), puruz: 0.03, hirilti: 0.17, kaba: 0.24, kabaHiz: ara(60, 85) });
    return A.calUret(b, sure, an, guc * (sira === 0 ? 0.85 : 1) * ara(0.9, 1), cikis);
  } };
}

// Martı: burundan gelen, inerek biten "kiyov": 0,4–0,55 sn; temel ~750 → 1150 → 780 Hz, dolu uyumlar. Tek tek ya da 3–5'li dizi.
export function marti(A) {
  const { ara, r } = A, ort = ara(880, 1020);
  const tablo = uyumTablosu(A, ort, (f) => 0.8 * tumsek(f, 1050, 0.5) + tumsek(f, 2300, 0.6) + 0.45 * tumsek(f, 4000, 0.5));
  let uzun = false;
  return { ot(an, guc, cikis, sira = 0) {
    if (sira === 0) uzun = r() < 0.4;   // kısa kesik dizi ya da tek tek uzun çağrılar
    const s = uzun ? ara(0.26, 0.34) : ara(0.40, 0.55), e = ara(0.95, 1.05) * (uzun ? 1 - Math.min(6, sira) * 0.02 : 1);
    const b = kabaSes(A, tablo, { sure: s, f0: (u) => ort * e * (u < 0.18 ? 0.78 + 0.42 * Math.sin(Math.PI / 2 * u / 0.18) : 1.20 - 0.38 * Math.pow((u - 0.18) / 0.82, 0.8)), gur: (u) => kabar(0.10, 0.45)(u), puruz: 0.016, hirilti: 0.10, kaba: 0.17, kabaHiz: ara(70, 110) });
    return A.calUret(b, s, an, guc * (sira === 0 ? 0.8 : ara(0.85, 1)), cikis) + (uzun ? 0 : ara(0.4, 0.9));
  } };
}

// Çok uzaktaki köpek: 0,15–0,22 sn'lik havlamalar, 2–5'li kümeler; temel ~360 → 510 → 330 Hz
export function kopek(A) {
  const { ara } = A, ort = ara(400, 470);
  const tablo = uyumTablosu(A, ort, (f) => tumsek(f, 520, 0.5) + 0.9 * tumsek(f, 1050, 0.5) + 0.35 * tumsek(f, 2200, 0.5));
  return { ot(an, guc, cikis) {
    const e = ara(0.93, 1.06), sure = ara(0.15, 0.22), b = kabaSes(A, tablo, { sure, f0: (u) => ort * e * (0.82 + 0.36 * Math.sin(Math.PI * Math.pow(u, 0.75)) - 0.1 * u), gur: (u) => kabar(0.12, 0.6)(u), puruz: 0.05, hirilti: 0.22, kaba: 0.25, kabaHiz: ara(90, 130) });
    return A.calUret(b, sure, an, guc * ara(0.75, 1), cikis);
  } };
}
