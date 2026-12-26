// Köyün insan izi: uzaktan sözleri seçilmeyen bir kahve mırıltısı, fincan ve tabak, taşta ayak sesi, tahtaya vuran çekiç, kapanan kapı.
// Yalnız sesi vardır; sahnede insan görünmez. Hepsi kodla; ağır hesaplar üreteçtir (ortam-ortak.js, iş kuyruğu).
import { TAU } from './ortam-ortak.js';

// Türkçe ünlülerin yaklaşık ilk üç tınlaması (Hz): a e ı i o ö u ü
const UNLU = [[740, 1250, 2500], [520, 1850, 2550], [400, 1420, 2400], [300, 2250, 2950], [480, 900, 2400], [430, 1550, 2300], [340, 800, 2300], [310, 1750, 2250]];
const SIK = [0, 0, 0, 1, 1, 2, 3, 3, 4, 6, 7, 5];   // konuşmadaki sıklıklarına yakın

// Kahvenin önündeki mırıltı: yedi konuşan, ikisi üçü aynı anda. Her biri saniyede 4,5–6 hece söyler, 1–3 sn'de bir nefes alır, sırasını
// ötekine bırakır. Sözcük yoktur: gırtlak vuruşu (hava akımının türevi: açılırken yumuşak, kapanırken keskin), her hecede bir ünlüye kayan üç tınlama ve arada ünsüzün kesintisi ya da hışırtısı.
export function* mirilti(A) {
  const { ara, tam, sec, r, SR } = A, sn = 18, n = SR * sn, v = new Float32Array(n);
  for (let k = 0; k < 7; k++) {
    const kadin = k % 5 > 2, f0 = kadin ? ara(175, 225) : ara(95, 135), boy = kadin ? ara(1.12, 1.2) : ara(0.95, 1.04), guc = 0.35 + 0.65 * r(), hiz = ara(0.9, 1.15);
    const z = [0, 1, 2].map(() => ({ y1: 0, y2: 0, a: 0, b: 0, g: 0 })), GEN = [90, 120, 190], PAY = [1, 0.95, 0.8]; let t = ara(0, 5), faz = 0, once = UNLU[2], oy = 1, h1 = 0;
    while (t < sn - 0.6) {
      const heceler = tam(4, 13), soru = r() < 0.25, tepe = tam(1, Math.max(1, heceler - 2)); let top = 0;
      for (let s = 0; s < heceler && t < sn - 0.35; s++) {
        const son = s === heceler - 1, sure = ara(0.13, 0.215) * (son ? 1.5 : 1) / hiz, unlu = UNLU[sec(SIK)], unsuz = r(), kes = unsuz < 0.35 ? ara(0.035, 0.06) : unsuz < 0.55 ? ara(0.05, 0.08) : ara(0.02, 0.045), sus = unsuz < 0.35 ? 0 : unsuz < 0.55 ? 0.08 : 0.4, fis = unsuz >= 0.35 && unsuz < 0.55 ? 0.05 : 0;
        const u0 = s / heceler, vurgu = s === tepe ? 1.16 : 1 + 0.05 * (r() - 0.5), p0 = f0 * (1.10 - 0.22 * u0) * vurgu * (son && soru ? 1.22 : 1), p1 = p0 * (son ? (soru ? 1.12 : 0.86) : ara(0.95, 1.02)), kat = guc * ara(0.7, 1) * (son ? 0.75 : 1), m = Math.floor(sure * SR), bas = Math.floor(t * SR);
        for (let i = 0; i < m && bas + i < n; i++) {
          const x = i / m, q = i / SR;
          if (i % 48 === 0) { const w = Math.min(1, x / 0.45), e = w * w * (3 - 2 * w); for (let j = 0; j < 3; j++) { const f = (once[j] + (unlu[j] - once[j]) * e) * boy, rr = Math.exp(-Math.PI * GEN[j] / SR); z[j].a = 2 * rr * Math.cos(TAU * f / SR); z[j].b = -rr * rr; z[j].g = (1 - rr) * PAY[j] * 2; } }
          faz += (p0 + (p1 - p0) * x) * oy / SR; if (faz >= 1) { faz -= 1; oy = 1 + (r() - 0.5) * 0.025; }
          const g = faz < 0.62 ? faz / 0.62 : 0, gir = (2 * g - 3 * g * g) * (q < kes ? sus : Math.min(1, sus + (q - kes) / 0.025)) * Math.min(1, (sure - q) / 0.045), w = r() * 2 - 1; let y = 0;
          for (let j = 0; j < 3; j++) { const d = z[j], c = gir * d.g + d.a * d.y1 + d.b * d.y2; d.y2 = d.y1; d.y1 = c; y += j === 1 ? -c : c; }
          const his = w - h1; h1 = w; v[bas + i] += (y + (q < kes ? his * fis * Math.sin(Math.PI * q / kes) : his * 0.004)) * kat;
          if ((i & 2047) === 2047) yield;
        }
        once = unlu; t += sure; top += sure; yield;
      }
      t += ara(0.5, 1.4) + (r() < 0.45 ? ara(1.5, 5) : 0);   // nefes; bazen sırasını ötekine bırakır
    }
  }
  // tını dengesi: konuşmanın ortalama dağılımına yaklaştırır (pes uğultu azalır, tınlamalar açılır)
  { let a = 0, y = 0; const k = 1 - Math.exp(-TAU * 250 / SR); for (let i = 0; i < n; i++) { const x = v[i] - 0.85 * a; a = v[i]; y += (x - y) * k; v[i] = x - y; if ((i & 8191) === 8191) yield; } }
  let e = 0; for (let i = 0; i < n; i++) { e += v[i] * v[i]; if ((i & 16383) === 16383) yield; } const kat = 0.16 / Math.sqrt(e / n); for (let i = 0; i < n; i++) { v[i] *= kat; if ((i & 16383) === 16383) yield; }
  return A.tampon(v);
}

// sönümlü birkaç titreşimin toplamı: [sıklık, güç, sönme sn]
function vur(A, v, bas, kip, guc) { const { SR, r } = A; for (const [f, g, s] of kip) { const q = r() * 0.6, L = Math.min(v.length - bas, Math.floor(SR * s * 6)); for (let i = 0; i < L; i++) v[bas + i] += Math.sin(TAU * f * i / SR + q) * Math.exp(-i / (SR * s)) * Math.min(1, i / 10) * g * guc; } }

// Fincan, tabak, kaşık: porselenin kuru "tık"ı ya da camın kısa "tın"ı, bir iki kez
export function fincan(A) {
  const { ara, tam, r, SR } = A, h = A.havuz(10, function* () {
    const v = new Float32Array(Math.floor(SR * 0.7)), cam = r() < 0.35, f = cam ? ara(2700, 3900) : ara(1700, 2700), s = cam ? ara(0.05, 0.10) : ara(0.012, 0.028); let t = 0.002;
    for (let k = tam(1, 3); k > 0; k--) { const e = ara(0.985, 1.015); vur(A, v, Math.floor(t * SR), [[f * e, 0.5, s], [f * 1.83 * e, 0.32, s * 0.6], [f * 2.71 * e, 0.2, s * 0.4], [f * 0.42, 0.18, 0.009]], ara(0.4, 1)); t += ara(0.06, 0.2); yield; }
    return A.tampon(v);
  });
  return { ot: (an, guc, cikis) => A.cal(h(), an, guc, cikis, ara(0.93, 1.08)) };
}

// Taş döşemede ayak sesi: topuk (kısa, tok), 0,1 sn sonra taban (daha hafif, sürtünmeli). Saniyede 1,7–2 adım, 7–15 adım; yürüyen yer değiştirir.
export function ayak(A) {
  const { ara, tam, r, SR } = A, h = A.havuz(9, function* () {
    const v = new Float32Array(Math.floor(SR * 0.26)); vur(A, v, 40, [[ara(95, 150), 0.7, 0.016], [ara(260, 380), 0.4, 0.011], [ara(1100, 1700), 0.20, 0.004], [ara(2300, 3100), 0.10, 0.0025]], 1); yield;
    const b = Math.floor(SR * ara(0.085, 0.115)), L = Math.floor(SR * 0.075); let y = 0, z = 0; for (let i = 0; i < L; i++) { y += ((r() * 2 - 1) - y) * 0.3; z += (y - z) * 0.05; v[b + i] += (y - z) * 0.20 * Math.pow(Math.sin(Math.PI * Math.pow(i / L, 0.6)), 2); } vur(A, v, b, [[ara(170, 240), 0.25, 0.010]], 1);
    return A.tampon(v);
  });
  return { ot(an, guc, cikis) { const n = tam(7, 15), d = ara(0.50, 0.59), kat = ara(0.75, 1); let t = 0; for (let k = 0; k < n; k++) { const b = h(); if (b) A.cal(b, an + t, guc * kat * (k % 2 ? 0.86 : 1) * ara(0.85, 1), cikis, ara(0.94, 1.06)); t += d * ara(0.96, 1.04); } return t; } };
}

// Tekne onaran birinin çekici: tahtaya 3–7 vuruş, saniyede ikiye yakın; sonra uzun ara
export function cekic(A) {
  const { ara, tam, SR } = A, f = ara(330, 460), h = A.havuz(6, function* () { const v = new Float32Array(Math.floor(SR * 0.35)); vur(A, v, 0, [[f * ara(0.98, 1.02), 0.6, 0.030], [f * 2.32, 0.42, 0.018], [f * 4.1, 0.24, 0.009], [f * 7.3, 0.10, 0.004]], 1); yield; return A.tampon(v); });
  return { ot(an, guc, cikis) { const n = tam(3, 7), d = ara(0.42, 0.56); let t = 0; for (let k = 0; k < n; k++) { A.cal(h(), an + t, guc * (0.6 + 0.4 * Math.min(1, k / 2)) * ara(0.85, 1), cikis, ara(0.98, 1.03)); t += d * ara(0.92, 1.08); } return t; } };
}

// Tahta kapı ya da panjur: mandalın tıkı, ardından boğuk bir kapanış
export function kapi(A) {
  const { ara, r, SR } = A, h = A.havuz(5, function* () {
    const v = new Float32Array(Math.floor(SR * 0.7)), b = Math.floor(SR * ara(0.10, 0.2)); vur(A, v, 0, [[ara(1300, 1900), 0.16, 0.006], [ara(2600, 3300), 0.08, 0.004]], 1); yield;
    vur(A, v, b, [[ara(88, 120), 0.8, 0.05], [ara(190, 260), 0.45, 0.03], [ara(480, 640), 0.22, 0.014]], 1); if (r() < 0.6) vur(A, v, b + Math.floor(SR * ara(0.06, 0.12)), [[ara(150, 210), 0.22, 0.025], [ara(1200, 1700), 0.07, 0.006]], 1); return A.tampon(v);
  });
  return { ot: (an, guc, cikis) => A.cal(h(), an, guc, cikis, ara(0.92, 1.08)) };
}
