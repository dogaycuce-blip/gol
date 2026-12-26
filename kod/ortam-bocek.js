// Böcekler. Yakındaki tekler ötüş çizimiyle (ortam-ortak.js), kıyı boyu korosu ise bir kez hesaplanan uzun bir tamponla çalınır;
// tampon döngüsüz dokudur: rastgele yerlerden okunur, tekrarı duyulmaz.
import { TAU } from './ortam-ortak.js';

const vurus = (x) => (x <= 0 || x >= 1 ? 0 : Math.pow(Math.sin(Math.PI * Math.pow(x, 0.75)), 1.4));   // tek kanat vuruşu: çabuk açılır, yavaş söner

// Ağaç cırcır böceği (yaz gecesinin yumuşak "krüü"sü): 2,4–2,8 kHz; 8–21 vuruşluk (0,3–0,7 sn) ötüşler, saniyede bire yakın. serin: sonbaharda yavaş ve pes
export function agacCirciri(A, serin = 0) {
  const { ara, tam } = A, f = ara(2480, 2780) * (1 - 0.13 * serin), p = ara(0.032, 0.036) * (1 + 0.7 * serin);
  return { ot(an, guc, cikis, sira = 3) {
    const n = tam(2, 3), l = []; let t = 0.02;
    for (let i = 0; i < n; i++) { const v = tam(8, 20); l.push([t, v]); t += v * p + ara(0.24, 0.52) * (1 + serin); }
    const c = A.cizim(t + 0.05);
    l.forEach(([t0, v], i) => { const kat = 0.45 + 0.55 * Math.min(1, (sira * 2.5 + i + 1) / 3); for (let k = 0; k < v; k++) A.hece(c, t0 + k * p, p * 0.72, (u) => f * (1.006 - 0.012 * u) * (0.988 + 0.012 * Math.min(1, k / 4)), vurus, kat * (0.5 + 0.5 * Math.min(1, (k + 1) / 5)), 0.001); });
    return A.ot(A.dalgalan(A.bitir(c), 0.25), [1, 0.05, 0.035], an, guc, cikis);
  } };
}

// Tarla cırcır böceği: 4,7 kHz; 21 ms'lik 3–4 vuruş, 16 ms ara; saniyede 2–4 "cır"
export function tarlaCirciri(A, serin = 0) {
  const { ara, tam, r } = A, f = ara(4450, 4950) * (1 - 0.08 * serin), hiz = ara(0.30, 0.42) * (1 + 0.9 * serin), y = 1 + 0.5 * serin;
  return { ot(an, guc, cikis, sira = 3) {
    const n = tam(4, 7), l = []; let t = 0.02; for (let i = 0; i < n; i++) { l.push(t); t += hiz * ara(0.93, 1.08) + (r() < 0.06 ? ara(0.3, 0.9) : 0); }
    const c = A.cizim(t + 0.05);
    l.forEach((t0, i) => { const v = r() < 0.75 ? 4 : 3, kat = 0.4 + 0.6 * Math.min(1, (sira * 5 + i + 1) / 4); for (let k = 0; k < v; k++) A.hece(c, t0 + k * 0.037 * y, 0.021 * y, (u) => f * (1.004 - 0.010 * u), vurus, kat * (0.45 + 0.55 * (k + 1) / v), 0.001); });
    return A.ot(A.dalgalan(A.bitir(c), 0.25), [1, 0.03], an, guc * 0.7, cikis);
  } };
}

// Çekirge: yaz günü kıyıda kısa, kuru "tsrrr" (6,5–8,5 kHz)
export function cekirge(A) {
  const { ara, SR, r } = A, f = ara(6400, 8200);
  const h = A.havuz(8, function* () {
    const s = ara(0.5, 1.3), n = Math.floor(SR * s), v = new Float32Array(n), tit = ara(16, 21);
    for (let t = 0; t < s - 0.01; t += ara(0.0035, 0.0055)) { const u = t / s, g = Math.min(1, u * 4) * Math.min(1, (1 - u) * 6) * (0.35 + 0.65 * Math.abs(Math.sin(Math.PI * tit * t))) * ara(0.5, 1), b = Math.floor(t * SR), w = TAU * f * ara(0.95, 1.05) / SR; for (let i = 0; i < 150 && b + i < n; i++) v[b + i] += g * 0.5 * Math.sin(w * i) * Math.exp(-i / (SR * 0.0006)); yield; }
    return A.tampon(v);
  });
  return { ot: (an, guc, cikis) => A.cal(h(), an, guc * 0.6, cikis, ara(0.95, 1.06)) };
}

// Kıyı boyu cırcır böceği korosu: dokuz böcek, hiçbiri ötekiyle eş değil
export function* cirCirKorosu(A, serin = 0) {
  const { ara, tam, r, SR } = A, sn = 11, n = SR * sn, v = new Float32Array(n);
  for (let b = 0; b < 9; b++) {
    const tarla = b >= 7, f0 = (tarla ? ara(4450, 4950) : ara(2420, 2820)) * (1 - 0.12 * serin), p = (tarla ? 0.037 : ara(0.032, 0.037)) * (1 + 0.6 * serin), guc = Math.pow(r(), 1.3) * 0.75 + 0.2;
    let t = ara(0, 1);
    while (t < sn - 0.8) {
      const m = tarla ? tam(3, 4) : tam(8, 20);
      for (let k = 0; k < m; k++) {
        const bas = Math.floor((t + k * p) * SR), boy = Math.floor(p * (tarla ? 0.58 : 0.72) * SR), w = TAU * f0 * ara(0.997, 1.003) / SR, c2 = 2 * Math.cos(w); let y1 = Math.sin(-w + k), y2 = Math.sin(-2 * w + k);
        const g = guc * (tarla ? 0.45 : 0.8) * (0.5 + 0.5 * Math.min(1, (k + 1) / 5));
        for (let i = 0; i < boy && bas + i < n; i++) { const y = c2 * y1 - y2; y2 = y1; y1 = y; const x = i / boy; v[bas + i] += y * g * 4 * x * (1 - x) * (1.3 - 0.6 * x); }
      }
      t += m * p + (tarla ? ara(0.18, 0.3) : ara(0.24, 0.6)) * (1 + serin) + (r() < 0.04 ? ara(1, 2.5) : 0); yield;
    }
  }
  return A.tampon(v);
}

// Ağustos böceği: 85–115 ms'lik hışırtılar, 85–95 ms ara (saniyede 5–6); ~4,3 kHz çevresinde, tık tık timbal vuruşlarından örülü
function* agustosSesi(A, v, bas, son, guc) {
  const { ara, SR } = A, f1 = ara(4050, 4550), f2 = f1 * ara(1.35, 1.6), D = Math.floor(SR * 0.0032); let t = bas; const kalip = [0, 1, 2].map(() => { const a = new Float32Array(D), q1 = ara(0, 6), q2 = ara(0, 6); for (let i = 0; i < D; i++) { const s = i / SR; a[i] = (Math.sin(TAU * f1 * s + q1) * Math.exp(-s / 0.00085) + 0.45 * Math.sin(TAU * f2 * s + q2) * Math.exp(-s / 0.00045)) * Math.min(1, i / 6); } return a; });
  while (t < son) {
    const e = ara(0.086, 0.114), kat = guc * Math.min(1, (t - bas) / 0.8, (son - t) / 0.8) * ara(0.85, 1); let u = 0, k = 0;
    while (u < e) { const x = u / e, g = kat * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, x * 0.9 + 0.1))) * ara(0.7, 1), b = Math.floor((t + u) * SR), a = kalip[k++ % 3]; for (let i = 0; i < D && b + i < v.length; i++) v[b + i] += a[i] * g; u += ara(0.0024, 0.0034); }
    t += e + ara(0.078, 0.098); yield;
  }
}
export function agustosTek(A) {
  const { ara, SR } = A, h = A.havuz(4, function* () { const s = ara(3.5, 7), v = new Float32Array(Math.floor(SR * s)); yield* agustosSesi(A, v, 0.02, s - 0.05, 0.5); return A.tampon(v); });
  return { ot: (an, guc, cikis) => A.cal(h(), an, guc, cikis, ara(0.97, 1.03)) };
}
export function* agustosKorosu(A) {
  const { ara, SR } = A, sn = 10, v = new Float32Array(SR * sn);
  for (let b = 0; b < 6; b++) { let t = ara(-3, 1); while (t < sn) { const s = Math.min(sn, t + ara(4, 9)); yield* agustosSesi(A, v, Math.max(0, t), s, 0.12 + 0.3 * A.r()); t = s + ara(0.6, 2.5); } }
  return A.tampon(v);
}
