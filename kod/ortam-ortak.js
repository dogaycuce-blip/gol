// Ortam seslerinin ortak aletleri: rastgelelik, düğümler, uzaklık (düzey + tiz kaybı + yankı), ötüş çizimi, döngüsüz doku.
// Rastgelelik kendi tohumundan gelir; Math.random'a dokunulmaz ki kürek sesleri bundan etkilenmesin.
import { rastgele, yumusak } from './gurultu.js';

export const kis01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const TAU = Math.PI * 2;
// a metrede 0, b metrede 1 (a > b): uzaktan yaklaştıkça yumuşakça açılan pay
export const acilim = (uzak, a, b) => yumusak(a, b, uzak);

export function aletKur(ctx, tohum, butce) {
  const SR = ctx.sampleRate, r = rastgele(tohum);
  const ara = (a, b) => a + (b - a) * r(), tam = (a, b) => Math.floor(ara(a, b + 1)), sec = (l) => l[Math.floor(r() * l.length)];
  const kazanc = (g = 0) => { const k = ctx.createGain(); k.gain.value = g; return k; };
  // süzgeç ve yön ayarı 128 örnekte bir hesaplanır (k-rate): yavaş değiştikleri için duyulmaz, işlemci yükünü birkaç kat azaltır
  const seyrek = (p) => { try { p.automationRate = 'k-rate'; } catch { /* tarayıcı izin vermiyorsa olduğu gibi */ } };
  const suzgec = (tur, f, q = 0.7) => { const s = ctx.createBiquadFilter(); s.type = tur; s.frequency.value = f; s.Q.value = q; seyrek(s.frequency); seyrek(s.Q); return s; };
  const yon = (p = 0) => { const k = ctx.createStereoPanner(); k.pan.value = p; seyrek(k.pan); return k; };
  const zincir = (...d) => { for (let i = 1; i < d.length; i++) d[i - 1].connect(d[i]); return d[0]; };
  const tampon = (...kanal) => { const b = ctx.createBuffer(kanal.length, kanal[0].length, SR); kanal.forEach((v, i) => b.copyToChannel(v, i)); return b; };

  // çalan tek seferlik seslerin bitiş anları (sızıntı sınaması bunu okur; düğümün kendisi tutulmaz)
  let bitisler = [];
  const say = (son) => { bitisler.push(son); if (bitisler.length > 64) bitisler = bitisler.filter((x) => x > ctx.currentTime); };
  const canli = (an = ctx.currentTime) => bitisler.reduce((n, x) => n + (x > an ? 1 : 0), 0);

  // --- iş kuyruğu: ağır hesap küçük adımlara bölünür (üreteçler) ve her karede en çok `butce` ms çalışır ki kare takılmasın.
  // Ötüşler önce, arka plandaki tamponlar sonra. Çevrimdışı bağlamda bütçe sınırsızdır: iş hemen biter. ---
  const onde = [], arkada = []; let simdi = 0;
  function is(uretec, arka = false) { if (butce === Infinity) { while (!uretec.next().done); return; } (arka ? arkada : onde).push(uretec); }
  function calis(an) {
    simdi = an; if (!onde.length && !arkada.length) return; const t0 = performance.now();
    do { const l = onde.length ? onde : arkada; if (!l.length) return; if (l[0].next().done) l.shift(); } while (performance.now() - t0 < butce);
  }
  const baslama = (an) => (butce === Infinity ? an : Math.max(an, simdi + 0.03));   // hesap geciktiyse ses de o kadar geç başlar
  // arka planda hazırlanan tampon: { b } dolana kadar boştur
  const uret = (uretec) => { const t = { b: null }; is((function* () { t.b = yield* uretec; })(), true); return t; };

  // --- ötüş: tek salıngaç, bütün cümle boyunca milisaniyelik sıklık ve düzey eğrisi ---
  function cizim(sure) {
    const n = Math.max(3, Math.ceil(sure * 1000) + 2);
    return { sure: n / 1000, f: new Float32Array(n), g: new Float32Array(n), isler: [] };
  }
  // hece: t0 sn'de başlar; frek(u) Hz, gur(u) 0–1 (u: 0 → 1). Kuş sesi hiç tam düz değildir: ufak, yumuşak bir titreme eklenir.
  // (hece, bitir ve dalgalan hemen çizmez, çizimin işlerine eklenir; hepsi ot() kuyruğa girince sırayla yapılır)
  const hece = (c, ...x) => { c.isler.push(() => heceCiz(c, ...x)); }, bitir = (c) => { c.isler.push(() => bitirCiz(c)); return c; }, dalgalan = (c, d) => { c.isler.push(() => dalgaCiz(c, d)); return c; };
  function heceCiz(c, t0, sure, frek, gur, guc = 1, titreme = 0.004) {
    const a = Math.round(t0 * 1000), m = Math.max(2, Math.round(sure * 1000)); let s = 0;
    for (let i = 0; i <= m; i++) {
      const j = a + i; if (j < 0 || j >= c.f.length - 1) continue;
      const u = i / m; s = s * 0.86 + (r() - 0.5) * 0.5;
      const g = Math.max(0, gur(u)) * guc * (1 + s * 0.22);
      if (g >= c.g[j]) { c.f[j] = frek(u) * (1 + s * titreme * 2); c.g[j] = g; }
    }
  }
  // tril: art arda küçük, hızlı kaymalar; ne arası ne boyu ne gücü tam eşittir (düzgün titreşim hemen yapay durur)
  function tril(c, t0, sure, f0, f1, hiz, genis, guc) {
    let t = 0, k = 0; const h1 = hiz * ara(0.85, 1.25), tek = r() < 0.4, bicim = r();
    while (t < sure - 0.015) {
      const u = t / sure, d = 1 / (hiz + (h1 - hiz) * u) * ara(0.9, 1.12), f = f0 * Math.pow(f1 / f0, u) * ara(0.985, 1.015), g = genis * ara(0.8, 1.15) * (tek && k % 2 ? 0.55 : 1);
      hece(c, t0 + t, d * 0.82, bicim < 0.55 ? (x) => f * (1 + g * (0.5 - Math.pow(x, 0.7))) : bicim < 0.8 ? (x) => f * (1 + g * (Math.sin(Math.PI * x) - 0.5)) : (x) => f * (1 + g * (Math.pow(x, 1.3) - 0.5)),
        (x) => Math.pow(Math.sin(Math.PI * Math.pow(x, 0.8)), 0.8), guc * Math.min(1, 0.45 + u * 5, 0.3 + (1 - u) * 4) * ara(0.78, 1), 0.008); t += d; k++;
    }
  }
  // hecelerin arasındaki boşluklarda sıklık bir sonraki hecenin başına tutulur; uçlar sıfırlanır
  function bitirCiz(c) {
    const { f, g } = c; let son = 0;
    for (let i = f.length - 1; i >= 0; i--) { if (f[i] > 0) son = f[i]; else f[i] = son; }
    for (let i = 1; i < f.length; i++) if (!f[i]) f[i] = f[i - 1] || 1000;
    g[0] = 0; g[g.length - 1] = 0; g[g.length - 2] *= 0.5;
  }
  // havadan geçerken sesin kabarıp sönmesi (uzaktaki ses rüzgârla dalgalanır)
  function dalgaCiz(c, derinlik) {
    let hedef = 1, v = 1; const { g } = c;
    for (let i = 0; i < g.length; i++) { if (i % 90 === 0) hedef = 1 - derinlik * r() * r() * 1.6; v += (hedef - v) * 0.012; g[i] *= Math.max(0.1, v); }
  }
  const dalgalar = new Map();
  function dalga(uyum) { const ad = uyum.join(); if (!dalgalar.has(ad)) { const re = new Float32Array(uyum.length + 1), im = new Float32Array(uyum.length + 1); uyum.forEach((v, i) => { im[i + 1] = v; }); dalgalar.set(ad, ctx.createPeriodicWave(re, im)); } return dalgalar.get(ad); }
  function ot(c, uyum, an, guc, cikis) {
    is((function* () {
      for (const f of c.isler) { f(); yield; }
      if (guc !== 1) for (let i = 0; i < c.g.length; i++) c.g[i] *= guc;
      const o = ctx.createOscillator(), g = kazanc(0), bas = baslama(an), son = bas + c.sure + 0.01; o.setPeriodicWave(dalga(uyum));
      o.frequency.setValueCurveAtTime(c.f, bas, c.sure); g.gain.setValueCurveAtTime(c.g, bas, c.sure);
      o.connect(g); g.connect(cikis); o.start(bas); o.stop(son); say(son);
    })());
    return c.sure;
  }
  // örnek örnek hesaplanmış kısa ses (karga, martı, gıcırtı, damla kümesi …); b yoksa (havuz daha dolmadıysa) sessiz geçer
  function cal(b, an, guc, cikis, hiz = 1) {
    if (!b) return 0.4;
    const k = ctx.createBufferSource(), g = kazanc(guc), bas = baslama(an), son = bas + b.duration / hiz + 0.01; k.buffer = b; k.playbackRate.value = hiz;
    k.connect(g); g.connect(cikis); k.start(bas); k.stop(son); say(son); return b.duration / hiz;
  }
  const calUret = (uretec, sure, an, guc, cikis) => { is((function* () { cal(yield* uretec, an, guc, cikis); })()); return sure; };
  // sık çalan kısa sesler her seferinde yeniden hesaplanmaz: n çeşidi arka planda birikir, değişik hız ve güçle sırasız çalınır
  function havuz(n, uretec) {
    const l = []; let son = -1; for (let i = 0; i < n; i++) is((function* () { l.push(yield* uretec()); })(), true);
    return () => { if (!l.length) return null; let k; do k = tam(0, l.length - 1); while (k === son && l.length > 1); son = k; return l[k]; };
  }

  // --- döngüsüz doku: uzun bir tampondan rastgele yerlerden alınan, birbirine karışan parçalar; tekrar duyulmaz ---
  // Çalan parça, yerine yenisi konana kadar sürer: sayfa takılsa bile ses kesilmez.
  // t: { b } (uret); tampon hazır olunca kendiliğinden başlar.
  function doku(t, cikis, { boy = [5, 9], gecis = 0.8, hiz = [0.96, 1.04] } = {}) {
    let simdiki = null, kalan = 0;
    function parca(an) {
      const k = ctx.createBufferSource(), g = kazanc(0); k.buffer = t.b; k.loop = true; k.playbackRate.value = ara(...hiz);
      k.connect(g); g.connect(cikis); k.start(an, r() * t.b.duration * 0.98);
      const tau = gecis / 3; g.gain.setValueAtTime(0, an); g.gain.setTargetAtTime(1, an, simdiki ? tau * 0.55 : 0.4);
      if (simdiki) { simdiki.g.gain.setTargetAtTime(0, an, tau); simdiki.k.stop(an + gecis * 2.2); say(an + gecis * 2.2); }
      simdiki = { k, g }; kalan = ara(...boy);
    }
    return (sure, an) => { if (!t.b) return; kalan -= sure; if (!simdiki || kalan <= 0) parca(an); };
  }

  // --- pembe gürültü (13 sn): rüzgâr, yaprak ve kıyı bunu ayrı yerlerinden okur ---
  let _pembe = null;
  const pembe = () => (_pembe ||= uret((function* () {
    const n = Math.floor(SR * 13), v = new Float32Array(n); let b0 = 0, b1 = 0, b2 = 0, t = tohum | 1;
    for (let i = 0; i < n; i++) { t = (Math.imul(t, 1664525) + 1013904223) | 0; const w = t / 2147483648; b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913; v[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22; if ((i & 8191) === 8191) yield; }
    return tampon(v);
  })()));
  // yavaş ve düzensiz gezinen bir değer (0–1): rüzgârın esip dinmesi
  function gezgin(bas = 0.4, aralik = [1.6, 4.5]) {
    let v = bas, kalan = 0;
    return (sure) => { kalan -= sure; if (kalan > 0) return null; kalan = ara(...aralik); v = kis01(v * 0.45 + (r() * r() * 1.5) * 0.55); return v; };
  }
  return { ctx, SR, r, ara, tam, sec, kazanc, suzgec, yon, zincir, tampon, cizim, hece, tril, bitir, dalgalan, ot, cal, calUret, havuz, uret, doku, pembe, gezgin, say, canli, calis };
}

// --- uzaklık: sesin yolu uzadıkça düzeyi ve tizi azalır, yankı payı artar. bogma: sis ve kar (1 açık hava, küçüldükçe boğuk) ---
export function uzaklik(uzak, bogma = 1) {
  const d = Math.max(4, uzak);
  return { kazanc: 1 / (1 + Math.pow(d / 60, 1.3)) * (0.45 + 0.55 * bogma), kesim: Math.min(16000, (1000 + 14600 * Math.exp(-d / 205)) * Math.pow(bogma, 1.15)), yanki: 0.06 + 0.70 * d / (d + 260) };
}

// Göl çevresinin yankısı: kıyıdaki ağaçlardan ve duvarlardan sık küçük yansımalar (0,75 sn'lik evrişim), bir saniye sonra da
// vadinin boğuk cevabı. Geç cevap aynı evrişimden ikinci kez geçirilir: uzun bir evrişim işlemciyi birkaç kat fazla yorar.
export function yankiKur(A, cikis, duzey) {
  const { ctx, SR, r } = A, n = Math.floor(SR * 0.75), giris = A.kazanc(1), evr = ctx.createConvolver(), g = A.kazanc(duzey), gec = ctx.createDelay(1.2), gg = A.kazanc(0.16);
  evr.normalize = false; gec.delayTime.value = 0.98; A.zincir(giris, evr, g, cikis); A.zincir(giris, A.suzgec('lowpass', 1300, 0.5), gec, gg, evr);
  A.uret((function* () {
    const kanal = [0, 1].map(() => new Float32Array(n));
    for (const v of kanal) {
      let y1 = 0, y2 = 0, zarf = 0, a = 0, a2 = 0, sik = 0;
      for (let i = 0; i < n; i++) {
        if (i % 32 === 0) { const t = i / SR; sik = Math.min(1, 0.02 + t * 6); a = 0.62 * Math.exp(-t * 1.9) + 0.05; a2 = Math.min(1, a * 1.5); zarf = Math.exp(-t * 5.2) * Math.min(1, t / 0.012) * Math.min(1, (n - i) / (SR * 0.2)); }   // yansımalar baştan seyrek, sonra sıklaşır; geç gelen daha boğuk
        const w = r(), x = w < sik ? (w / sik * 2 - 1) * zarf : 0; y1 += (x - y1) * a; y2 += (y1 - y2) * a2; v[i] = y2; if ((i & 4095) === 4095) yield;
      }
    }
    return (evr.buffer = A.tampon(...kanal));
  })());
  return giris;
}
