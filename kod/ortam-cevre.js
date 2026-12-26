// Hava ve köy: rüzgâr, yağmur, yaprak hışırtısı, taşa vuran su, çan, halat gıcırtısı. Hepsi kodla.
import { TAU, kis01 } from './ortam-ortak.js';

// Rüzgâr: iki yandan ayrı akan pembe gürültü; esip diner, esince hafifçe tizleşir. ince: kışın çıplak dallardan gelen ince ses (0–1)
// dis(): sandaldan geçen esintinin gücü (0–1; esinti.js) ya da null; taban 0 ise esinti yokken tam sessizdir
export function ruzgarKur(A, cikis, guc, ince = 0, dis = null, taban = 1, esintiTaban = 0) {
  const kol = [-0.65, 0.65].map((p) => {
    const s = A.suzgec('bandpass', 330, 0.55), s2 = A.suzgec('lowpass', 1500, 0.5), g = A.kazanc(guc * 0.06); A.zincir(s, s2, g, A.yon(p), cikis);
    let i1 = null; if (ince > 0) { i1 = { s: A.suzgec('bandpass', 1000, 4.5), g: A.kazanc(0) }; A.zincir(i1.s, i1.g, A.yon(p * 0.8), cikis); }
    const bir = A.kazanc(1); bir.connect(s); if (i1) bir.connect(i1.s);
    return { d: A.doku(A.pembe(), bir), s, g, i1 };
  });
  const es = A.gezgin(0.35), fark = A.gezgin(0.5, [2.5, 6]); let e = 0.35, y = 0.5, dSon = 0, tik = 0;
  return (sure, an) => {
    const a = es(sure), b = fark(sure); if (b !== null) y = b;
    for (const k of kol) k.d(sure, an);
    const d = dis ? dis() || 0 : 0; tik += sure; const oynadi = tik > 0.25 && Math.abs(d - dSon) > 0.02;
    if (a === null && !oynadi) return; if (a !== null) e = a; if (oynadi) { dSon = d; tik = 0; } const tau = oynadi ? 0.7 : A.ara(0.9, 1.7);
    const G = guc + Math.max(0, esintiTaban - guc) * Math.min(1, d * 2);      // rüzgârı az koşulda da esinti duyulsun
    kol.forEach((k, i) => {
      const v = kis01(Math.max(taban * e, d) * (i ? 0.75 + 0.5 * y : 1.25 - 0.5 * y));
      k.g.gain.setTargetAtTime(G * (0.05 * Math.max(taban, Math.min(1, v * 4)) + 0.17 * v * v), an, tau); k.s.frequency.setTargetAtTime(250 + 420 * v, an, tau * 1.2);
      if (k.i1) { k.i1.g.gain.setTargetAtTime(guc * ince * 0.24 * v * v, an, tau * 1.15); k.i1.s.frequency.setTargetAtTime(720 + 820 * v + 120 * i, an, tau * 1.5); }
    });
  };
}

// Yağmur: suya düşen damlalar (küçük vuruş, bazen hava kabarcığının kısa çınlaması) ve sandalın tahtasına düşenler (boğuk, tok)
export function yagmurKur(A, cikis, guc) {
  const { ara, r, SR } = A;
  const kanal = (sn) => { const n = Math.floor(SR * sn); return [new Float32Array(n), new Float32Array(n)]; };
  const koy = (hedef, b, v, gl, gr) => { const n = hedef[0].length; for (let i = 0, j = b % n; i < v.length; i++) { hedef[0][j] += v[i] * gl; hedef[1][j] += v[i] * gr; if (++j === n) j = 0; } };
  // önce az sayıda küçük damla sesi hesaplanır, sonra binlercesi değişik güç ve yönle üst üste konur
  const bS = A.uret((function* () {
    const su = kanal(8.3), n = su[0].length;
    const vurus = Array.from({ length: 28 }, () => { const D = Math.floor(SR * ara(0.0006, 0.0022)), v = new Float32Array(Math.min(D * 4, 420)), a = ara(0.35, 0.8); let y = 0; for (let i = 0; i < v.length; i++) { y += ((r() * 2 - 1) - y) * a; v[i] = y * Math.exp(-i / D) * 0.8; } return v; }); yield;
    const kabarcik = Array.from({ length: 36 }, () => { const f = 1300 * Math.pow(5, r()), tau = 0.010 * Math.pow(2000 / f, 0.9), v = new Float32Array(Math.floor(SR * tau * 4.5)); let fz = 0; for (let i = 0; i < v.length; i++) { fz += TAU * f * (1 + 0.12 * i / v.length) / SR; v[i] = Math.sin(fz) * Math.exp(-i / (SR * tau)) * Math.min(1, i / 20); } return v; }); yield;
    for (let k = Math.floor(8.3 * 430); k > 0; k--) {
      const b = Math.floor(r() * n), p = r(), g = 0.10 / (0.10 + Math.sqrt(r())) * ara(0.4, 1), gl = g * Math.sqrt(1 - p), gr = g * Math.sqrt(p); koy(su, b, A.sec(vurus), gl, gr);
      if (r() < 0.22) { const g2 = ara(0.15, 0.5); koy(su, b + Math.floor(SR * ara(0.004, 0.02)), A.sec(kabarcik), gl * g2, gr * g2); }
      if (k % 40 === 0) yield;
    }
    return A.tampon(...su);
  })());
  const bT = A.uret((function* () {
    const tahta = kanal(9.7), n = tahta[0].length, tok = [];
    while (tok.length < 30) { const f = ara(230, 620), D = SR * ara(0.009, 0.020), q = ara(2.1, 2.7), f3 = ara(4.2, 5.5), v = new Float32Array(Math.floor(D * 5)); for (let i = 0; i < v.length; i++) { const z = Math.exp(-i / D), t = TAU * f * i / SR; v[i] = (Math.sin(t) * z + 0.5 * Math.sin(t * q) * z * z + 0.25 * Math.sin(t * f3) * z * z * z + (r() * 2 - 1) * 0.5 * Math.exp(-i / (SR * 0.0009))) * Math.min(1, i / 12); } tok.push(v); yield; }
    for (let k = Math.floor(9.7 * 15); k > 0; k--) { const p = r(), g = 0.25 + 0.55 * r() * r(); koy(tahta, Math.floor(r() * n), A.sec(tok), g * Math.sqrt(1 - p), g * Math.sqrt(p)); if (k % 10 === 0) yield; }
    return A.tampon(...tahta);
  })());
  const gS = A.kazanc(guc), gT = A.kazanc(guc * 0.55), uzak = A.kazanc(guc * 0.10), uS = A.suzgec('bandpass', 2300, 0.35);
  A.zincir(gS, A.suzgec('highpass', 420, 0.5), A.suzgec('lowpass', 6800, 0.5), cikis); A.zincir(gT, A.suzgec('lowpass', 3800, 0.6), cikis); A.zincir(uS, uzak, cikis);
  const d = [A.doku(bS, gS, { hiz: [0.9, 1.08] }), A.doku(bS, gS, { hiz: [0.72, 0.9] }), A.doku(bT, gT, { hiz: [0.88, 1.12], gecis: 0.4 }), A.doku(A.pembe(), uS)];
  const siddet = A.gezgin(0.5, [4, 11]);
  return (sure, an) => { for (const x of d) x(sure, an); const s = siddet(sure); if (s !== null) { gS.gain.setTargetAtTime(guc * (0.75 + 0.5 * s), an, 3); gT.gain.setTargetAtTime(guc * 0.55 * (0.75 + 0.5 * s), an, 3); uzak.gain.setTargetAtTime(guc * 0.10 * (0.7 + 0.6 * s), an, 3); } };
}

// Yaprak hışırtısı: binlerce küçük, kuru dokunuş; rüzgârla kabarıp diner. Uzaktan boğuk ve tek yandan bir uğultu, yaklaşınca
// tek tek seçilen, iki yanı saran bir hışırtı. kuru: sonbahar yaprağı (0–1). oran: düzey, yakin: 0–1, aci: ağaçların yönü
export function yaprakKur(A, cikis, kuru) {
  const { ara, r, SR } = A, sn = 7.1, n = Math.floor(SR * sn);
  const b = A.uret((function* () {
    const v = new Float32Array(n);
    const dokunus = Array.from({ length: 48 }, () => { const D = SR * ara(0.0012, 0.005), t = new Float32Array(Math.floor(D * 4)), a = ara(0.3, 0.75) + 0.15 * kuru; let y = 0, z = 0; for (let i = 0; i < t.length; i++) { y += ((r() * 2 - 1) - y) * a; z += (y - z) * 0.12; t[i] = (y - z) * Math.exp(-i / D) * Math.min(1, i / 30); } return t; }); yield;
    for (let k = Math.floor(sn * 800); k > 0; k--) { const t = A.sec(dokunus), g = Math.pow(r(), 5) * 1.5 + 0.03; for (let i = 0, j = Math.floor(r() * n); i < t.length; i++) { v[j] += t[i] * g; if (++j === n) j = 0; } if (k % 40 === 0) yield; }
    return A.tampon(v);
  })());
  const g = A.kazanc(0), s = A.suzgec('lowpass', 2000, 0.5), yan = [-1, 1].map((p) => { const y = A.yon(p * 0.6); y.connect(g); return { p, y, d: A.doku(b, y, { hiz: [0.85, 1.05] }) }; });
  A.zincir(g, s, cikis); const es = A.gezgin(0.4, [1.5, 4]); let e = 0.4;
  return (sure, an, oran, yakin, aci) => {
    for (const x of yan) x.d(sure, an); const a = es(sure); if (a !== null) e = a;
    g.gain.setTargetAtTime(oran * (0.35 + 0.5 * e), an, 2.4); s.frequency.setTargetAtTime(1300 + (2100 + 1700 * kuru) * yakin, an, 1.2);
    for (const x of yan) x.y.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, Math.sin(aci) * 0.7 * (1 - 0.6 * yakin) + x.p * (0.15 + 0.55 * yakin))), an, 0.6);
  };
}

// Taşa vuran su: yumuşak bir kabarma ve içinde birkaç küçük kabarcık
export function tasSuyu(A) {
  const { ara, tam, r, SR } = A;
  const h = A.havuz(12, function* () {
    const s = ara(0.55, 1.1), n = Math.floor(SR * s), v = new Float32Array(n), f = ara(420, 900); let y1 = 0, y2 = 0, y3 = 0;
    const tepe = ara(0.15, 0.4), a = 2 * Math.PI * f / SR;
    for (let i = 0; i < n; i++) { const u = i / n, g = u < tepe ? Math.pow(u / tepe, 1.5) : Math.pow((1 - u) / (1 - tepe), 2), k = a * (1 + 0.8 * g); y1 += ((r() * 2 - 1) - y1) * k; y2 += (y1 - y2) * k * 0.25; y3 += (y1 - y2 - y3) * k * 1.6; v[i] = y3 * g * 3.4; if ((i & 2047) === 2047) yield; }
    for (let k = tam(2, 6); k > 0; k--) { const b = Math.floor(n * ara(tepe * 0.6, 0.8)), q = 380 * Math.pow(3.6, r()), D = SR * 0.014 * Math.pow(700 / q, 0.8), L = Math.min(Math.floor(D * 5), n - b), g = ara(0.06, 0.22); let fz = 0; for (let i = 0; i < L; i++) { fz += TAU * q * (1 + 0.35 * i / L) / SR; v[b + i] += Math.sin(fz) * Math.exp(-i / D) * Math.min(1, i / 40) * g; } }
    return A.tampon(v);
  });
  return { ot: (an, guc, cikis) => A.cal(h(), an, guc, cikis, ara(0.84, 1.18)) };
}

// Doğal kıyının suyu: sığda art arda iki dört küçük şıpırtı, her biri ötekinden hafif; içinde kabarcıkların ufak "lıp"ları. Uğultusu yoktur.
export function cakilSuyu(A) {
  const { ara, tam, r, SR } = A, h = A.havuz(12, function* () {
    const v = new Float32Array(Math.floor(SR * 2.4)); let t = 0.01, guc = 1;
    for (let k = tam(2, 4); k > 0 && t < 1.9; k--) {
      const L = Math.floor(SR * ara(0.16, 0.32)), b = Math.floor(t * SR), w = TAU * ara(420, 780) / SR; let y1 = 0, y2 = 0, y3 = 0;
      for (let i = 0; i < L && b + i < v.length; i++) { const u = i / L, g = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.55)), 2); y1 += ((r() * 2 - 1) - y1) * w; y2 += (y1 - y2) * w * 1.3; y3 += (y2 - y3) * w * 0.35; v[b + i] += (y2 - y3) * g * guc * 1.9; }
      yield;
      for (let j = tam(2, 5); j > 0; j--) { const c = b + Math.floor(L * ara(0.2, 1.3)), q = 520 * Math.pow(3, r()), D = SR * 0.012 * Math.pow(800 / q, 0.7), M = Math.min(Math.floor(D * 5), v.length - c), g = guc * ara(0.06, 0.20); let fz = 0; for (let i = 0; i < M; i++) { fz += TAU * q * (1 + 0.4 * i / M) / SR; v[c + i] += Math.sin(fz) * Math.exp(-i / D) * Math.min(1, i / 40) * g; } }
      t += ara(0.32, 0.62); guc *= ara(0.5, 0.75);
    }
    return A.tampon(v);
  });
  return { ot: (an, guc, cikis) => A.cal(h(), an, guc, cikis, ara(0.88, 1.15)) };
}

// Bağlı teknenin halatı: gerilirken tutup bırakan liflerin gıcırtısı; tekne sallandıkça iki üç kez yinelenir
export function halatGicirtisi(A) {
  const { ara, tam, r, SR } = A, govde = [ara(330, 460), ara(820, 1050), ara(1600, 2100)];
  const h = A.havuz(7, function* () {
    const s = ara(0.35, 0.8), n = Math.floor(SR * s), v = new Float32Array(n), d0 = ara(38, 55), d1 = d0 * ara(1.25, 1.8), yz = govde.map((f, i) => { const w = TAU * f * ara(0.97, 1.03) / SR, q = Math.exp(-w / (2 * [9, 12, 10][i])); return { a: 2 * q * Math.cos(w), b: -q * q, y1: 0, y2: 0, g: [1, 0.7, 0.3][i] * (1 - q) }; }); let faz = 0, hiz = 1;
    for (let i = 0; i < n; i++) { const u = i / n, g = Math.sin(Math.PI * Math.pow(u, 0.8)); faz += (d0 + (d1 - d0) * Math.sin(Math.PI * u)) * hiz / SR; let x = (r() * 2 - 1) * 0.02 * g; if (faz >= 1) { faz -= 1; hiz = ara(0.78, 1.25); x += g * g * ara(0.4, 1.4); } let t = 0; for (const m of yz) { const y = x + m.a * m.y1 + m.b * m.y2; m.y2 = m.y1; m.y1 = y; t += y * m.g; } v[i] = t * 6; if ((i & 1023) === 1023) yield; }
    return A.tampon(v);
  });
  return { ot(an, guc, cikis) { const k = tam(1, 3), aralik = ara(1.7, 2.6); let son = 0; for (let j = 0; j < k; j++) { A.cal(h(), an + son, guc * (j % 2 ? 0.7 : 1), cikis, ara(0.93, 1.08)); son += aralik * ara(0.9, 1.1); } return son; } };
}

// Köy kilisesinin küçük çanı: uyumsuz kısmi sesler (alt ses, asıl, küçük üçlü, beşli, sekizli …), alttakiler çift ve hafif vuruşumlu.
// Bir vuruş 6–8 sn sönümlenir; her çalışta 1–4 ağır vuruş.
export function can(A) {
  const { ara, tam } = A, F = 523 * ara(0.98, 1.02);
  const KISMI = [[0.5, 0.30, 7.5, 0.0011], [1, 0.36, 4.6, 0.0016], [1.187, 0.46, 4.2, 0.0013], [1.503, 0.10, 2.6, 0], [2, 0.58, 2.3, 0.0008], [2.52, 0.14, 1.3, 0], [3.01, 0.28, 1.1, 0], [4.17, 0.18, 0.65, 0], [5.44, 0.10, 0.42, 0], [6.8, 0.05, 0.28, 0]];
  return { ot(an, guc, cikis) {
    const n = tam(1, 4), d = ara(2.1, 2.6);
    for (let k = 0; k < n; k++) {
      const t = an + k * d * ara(0.985, 1.015), g0 = guc * ara(0.8, 1) * 0.5;
      for (const [o, g, s, cift] of KISMI) for (const y of cift ? [-1, 1] : [0]) {
        const f = F * o * (1 + y * cift); if (f > 6500) continue;
        const os = A.ctx.createOscillator(), gg = A.kazanc(0), tepe = g0 * g * (cift ? 0.55 + 0.1 * y : 1) * ara(0.85, 1.1), son = t + s * 1.35;
        os.frequency.value = f; gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(tepe, t + 0.004 + 0.012 / o); gg.gain.setTargetAtTime(0, t + 0.004 + 0.012 / o, s / 5.2);
        os.connect(gg); gg.connect(cikis); os.start(t); os.stop(son); A.say(son);
      }
    }
    return n * d + 5;
  } };
}

// Mezranın çıngırağı: otlayan bir keçinin boynundaki küçük, kısık çan; düzensiz iki üç tıngırtı
export function cingirak(A) {
  const { ara, tam } = A, F = ara(640, 860), KISMI = [[1, 0.5, 0.34], [1.52, 0.34, 0.22], [2.33, 0.26, 0.15], [3.42, 0.14, 0.09], [4.6, 0.07, 0.06]];
  return { ot(an, guc, cikis) {
    const n = tam(1, 4); let t = 0;
    for (let k = 0; k < n; k++) {
      const g0 = guc * ara(0.35, 1), b = an + t;
      for (const [o, g, s] of KISMI) { const os = A.ctx.createOscillator(), gg = A.kazanc(0), son = b + s * 2.4; os.frequency.value = F * o * ara(0.997, 1.003); gg.gain.setValueAtTime(0, b); gg.gain.linearRampToValueAtTime(g0 * g * ara(0.7, 1.1), b + 0.002); gg.gain.setTargetAtTime(0, b + 0.002, s / 3); os.connect(gg); gg.connect(cikis); os.start(b); os.stop(son); A.say(son); }
      t += ara(0.22, 0.75);
    }
    return t + 0.4;
  } };
}
