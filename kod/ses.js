// Ses: hepsi kodla üretilir (kayıt dosyası yok). Bordaya vuran su, küreğin suya girişi, suyun içindeki çekiş,
// çıkıştaki damlalar, ıskarmozun tıkırtısı, sandal hızlandıkça gövdenin su sesi. Kuşlar, böcekler, rüzgâr, yağmur, köy: ortam.js.
// Kurucu hem canlı ses bağlamıyla (AudioContext) hem de sınama için çevrimdışı bağlamla (OfflineAudioContext) çalışır.
import { ortamKur } from './ortam.js';
import { VARSAYILAN } from './kosul.js';

// kosul: kosul.js (mevsim, saat, hava). secenek: { tohum, ortam: false, butce, muzik } yalnız sınama için.
// Ortam seslerinin tohumu canlıda her açılışta başka, çevrimdışı bağlamda (sınama) aynıdır.
export function sesKur(ctx, kosul = VARSAYILAN, { tohum = typeof ctx.startRendering === 'function' ? 1 : (Date.now() ^ Math.floor(performance.now() * 1000)) >>> 0, ortam: ortamVar = true, butce, muzik } = {}) {
  const SR = ctx.sampleRate;
  // güvenlik: tepe değerleri kırpılmasın diye sonda yumuşak bir sınırlayıcı
  const sinir = ctx.createDynamicsCompressor();
  sinir.threshold.value = -16; sinir.knee.value = 10; sinir.ratio.value = 8; sinir.attack.value = 0.003; sinir.release.value = 0.2;
  const ana = ctx.createGain(); ana.gain.value = 1.2;
  ana.connect(sinir); sinir.connect(ctx.destination);

  // gürültü tamponları: beyaz ve pembe (pembe: alçak sesleri daha dolgun; su ve hava için)
  const tampon = (sn, pembe) => {
    const b = ctx.createBuffer(1, Math.floor(SR * sn), SR), v = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, tohum = pembe ? 987654321 : 123456789;
    for (let i = 0; i < v.length; i++) {
      tohum = (Math.imul(tohum, 1664525) + 1013904223) | 0;
      const w = (tohum / 2147483648);
      if (pembe) { b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913; v[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22; } else v[i] = w;
    }
    return b;
  };
  const BEYAZ = tampon(3.1, false), PEMBE = tampon(4.7, true);
  const kaynak = (b, dongu = true) => { const k = ctx.createBufferSource(); k.buffer = b; k.loop = dongu; return k; };
  const suzgec = (tur, f, q = 1) => { const s = ctx.createBiquadFilter(); s.type = tur; s.frequency.value = f; s.Q.value = q; return s; };
  const kazanc = (g = 0) => { const k = ctx.createGain(); k.gain.value = g; return k; };
  const yon = (p = 0) => { const k = ctx.createStereoPanner(); k.pan.value = p; return k; };

  const ortam = ortamVar ? ortamKur(ctx, ana, kosul, tohum, butce, muzik) : null, H = ortam ? ortam.H : { su: 1, suAra: 1, taban: 1 };

  // 1) hava: çok kısık, sürekli bir taban (sessizlik "ölü" durmasın)
  { const k = kaynak(PEMBE), s = suzgec('lowpass', 420, 0.5), g = kazanc(0.035 * H.taban); k.connect(s); s.connect(g); g.connect(ana); k.start(0); }

  // 2) gövdenin suda ilerleme sesi: hıza bağlı
  const akis = kazanc(0);
  { const k = kaynak(PEMBE), s = suzgec('bandpass', 620, 0.5), s2 = suzgec('highpass', 180, 0.5); k.connect(s); s.connect(s2); s2.connect(akis); akis.connect(ana); k.start(0, 1.3); }

  // 3) küreğin suyun içindeki sesi: her kürek ayrı, sağ-sol yönlü
  const kurek = [0, 1].map((i) => {
    const k = kaynak(BEYAZ), s = suzgec('bandpass', 520, 0.9), s2 = suzgec('lowpass', 1800, 0.5), g = kazanc(0), p = yon(i === 0 ? -0.7 : 0.7);
    k.connect(s); s.connect(s2); s2.connect(g); g.connect(p); p.connect(ana); k.start(0, i * 1.1);
    return { g, p };
  });

  // --- tek seferlik sesler ---
  // suyun bordaya vurması: kısa, yumuşak bir kabarma
  function sipirti(an = ctx.currentTime, guc = 1, pan = 0) {
    const k = kaynak(PEMBE, true), s = suzgec('bandpass', 380 + Math.random() * 520, 1.6), g = kazanc(0), p = yon(pan);
    k.connect(s); s.connect(g); g.connect(p); p.connect(ana);
    const tepe = 0.11 * guc, cik = 0.10 + Math.random() * 0.12, in_ = 0.35 + Math.random() * 0.4;
    g.gain.setValueAtTime(0, an); g.gain.linearRampToValueAtTime(tepe, an + cik); g.gain.exponentialRampToValueAtTime(0.0008, an + cik + in_);
    s.frequency.setValueAtTime(s.frequency.value, an); s.frequency.exponentialRampToValueAtTime(s.frequency.value * 0.7, an + cik + in_);
    k.start(an, Math.random() * 3); k.stop(an + cik + in_ + 0.05);
  }
  // küreğin suya girişi: "şlop"
  function giris(an = ctx.currentTime, guc = 1, pan = 0) {
    const k = kaynak(BEYAZ, true), s = suzgec('bandpass', 1300, 1.3), g = kazanc(0), p = yon(pan);
    k.connect(s); s.connect(g); g.connect(p); p.connect(ana);
    s.frequency.setValueAtTime(1300, an); s.frequency.exponentialRampToValueAtTime(340, an + 0.26);
    g.gain.setValueAtTime(0, an); g.gain.linearRampToValueAtTime(0.30 * guc, an + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, an + 0.34);
    k.start(an, Math.random() * 2); k.stop(an + 0.4);
    // alçak "tok": suyun kütlesi
    const o = ctx.createOscillator(), og = kazanc(0); o.type = 'sine';
    o.frequency.setValueAtTime(120, an); o.frequency.exponentialRampToValueAtTime(62, an + 0.10);
    og.gain.setValueAtTime(0, an); og.gain.linearRampToValueAtTime(0.14 * guc, an + 0.008); og.gain.exponentialRampToValueAtTime(0.0008, an + 0.14);
    o.connect(og); og.connect(p); o.start(an); o.stop(an + 0.16);
  }
  // sudan çıkış: kısa bir hışırtı ve palanın ucundan düşen damlalar
  function cikis(an = ctx.currentTime, guc = 1, pan = 0) {
    const k = kaynak(BEYAZ, true), s = suzgec('highpass', 900, 0.7), g = kazanc(0), p = yon(pan);
    k.connect(s); s.connect(g); g.connect(p); p.connect(ana);
    g.gain.setValueAtTime(0, an); g.gain.linearRampToValueAtTime(0.07 * guc, an + 0.03); g.gain.exponentialRampToValueAtTime(0.0008, an + 0.22);
    k.start(an, Math.random() * 2); k.stop(an + 0.26);
    const n = 4 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) damla(an + 0.10 + Math.random() * 0.9, 0.5 + Math.random() * 0.5, pan * (0.8 + Math.random() * 0.3));
  }
  function damla(an, guc = 1, pan = 0) {
    const o = ctx.createOscillator(), g = kazanc(0), p = yon(Math.max(-1, Math.min(1, pan)));
    const f = 850 + Math.random() * 1500;
    o.type = 'sine'; o.frequency.setValueAtTime(f, an); o.frequency.exponentialRampToValueAtTime(f * 1.7, an + 0.035);
    g.gain.setValueAtTime(0, an); g.gain.linearRampToValueAtTime(0.045 * guc, an + 0.003); g.gain.exponentialRampToValueAtTime(0.0006, an + 0.06);
    o.connect(g); g.connect(p); p.connect(ana); o.start(an); o.stop(an + 0.08);
  }
  // ıskarmozda küreğin tıkırtısı: ahşabın madene değmesi
  function tikirti(an = ctx.currentTime, guc = 1, pan = 0) {
    const k = kaynak(BEYAZ, true), s = suzgec('bandpass', 290 + Math.random() * 90, 5), g = kazanc(0), p = yon(pan);
    k.connect(s); s.connect(g); g.connect(p); p.connect(ana);
    g.gain.setValueAtTime(0, an); g.gain.linearRampToValueAtTime(0.16 * guc, an + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, an + 0.07);
    k.start(an, Math.random() * 2); k.stop(an + 0.09);
  }
  // sandalın kıyıya dayanması: boğuk bir vuruş
  function dayanma(an = ctx.currentTime, guc = 1) {
    const o = ctx.createOscillator(), g = kazanc(0); o.type = 'sine';
    o.frequency.setValueAtTime(95, an); o.frequency.exponentialRampToValueAtTime(48, an + 0.22);
    g.gain.setValueAtTime(0, an); g.gain.linearRampToValueAtTime(0.32 * guc, an + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, an + 0.32);
    o.connect(g); g.connect(ana); o.start(an); o.stop(an + 0.36);
    sipirti(an + 0.05, 1.4, 0);
  }

  // balığın suyu kabartması: yumuşak bir "şıp" (kapanan suyun içinde yükselen iki küçük kabarcık, üstünde ince bir su sesi)
  function balik(an = ctx.currentTime, guc = 1, pan = 0) {
    const p = yon(pan); p.connect(ana);
    for (const [ge, f, g0, sure] of [[0, 400 + Math.random() * 90, 0.078, 0.13], [0.10 + Math.random() * 0.04, 620 + Math.random() * 160, 0.036, 0.09]]) {
      const o = ctx.createOscillator(), g = kazanc(0), b = an + ge; o.type = 'sine';
      o.frequency.setValueAtTime(f, b); o.frequency.exponentialRampToValueAtTime(f * 1.75, b + sure * 0.7);
      g.gain.setValueAtTime(0, b); g.gain.linearRampToValueAtTime(g0 * guc, b + 0.010); g.gain.exponentialRampToValueAtTime(0.0006, b + sure);
      o.connect(g); g.connect(p); o.start(b); o.stop(b + sure + 0.02);
    }
    const k = kaynak(BEYAZ, true), s = suzgec('bandpass', 1500, 0.9), g = kazanc(0);
    k.connect(s); s.connect(g); g.connect(p);
    s.frequency.setValueAtTime(1500, an); s.frequency.exponentialRampToValueAtTime(700, an + 0.22);
    g.gain.setValueAtTime(0, an); g.gain.linearRampToValueAtTime(0.034 * guc, an + 0.015); g.gain.exponentialRampToValueAtTime(0.0006, an + 0.26);
    k.start(an, Math.random() * 2); k.stop(an + 0.3);
  }

  // hareket.js'in olayı → ses. pan: -1 sol … +1 sağ (bakış yönüne göre dışarıda hesaplanır)
  function olay(o, pan = 0, an = ctx.currentTime) {
    if (o.tur === 'giris') { tikirti(an, 0.7 + 0.3 * o.guc, pan * 0.6); giris(an + 0.03, o.guc, pan); }
    else if (o.tur === 'cikis') { cikis(an, o.guc, pan); tikirti(an + 0.12, 0.6, pan * 0.6); }
    else if (o.tur === 'dayanma') dayanma(an, o.guc);
    else if (o.tur === 'balik') balik(an + 0.12, o.guc, pan);
  }

  // Sürekli seslerin düzeyi. hiz: m/s; kurekler: [{ guc: 0–1, pan }]
  let sonraki = 0.4;
  // yer: { koy: { uzak, pan }, mezra: { uzak, pan }, kiyi, radyo: { acik, calan }, muzik: { yer: [{ uzak, pan, on }] } } metre; ortam sesleri bunu okur (verilmeyebilir)
  function guncelle(sure, hiz, kurekler, an = ctx.currentTime, yer = null) {
    const v = Math.min(1, Math.abs(hiz) / 1.7);
    akis.gain.setTargetAtTime(0.12 * v * v, an, 0.25);
    for (let i = 0; i < 2; i++) {
      const k = kurekler[i]; if (!k) continue;
      kurek[i].g.gain.setTargetAtTime(0.20 * Math.min(1, k.guc), an, 0.05);
      kurek[i].p.pan.setTargetAtTime(Math.max(-1, Math.min(1, k.pan)), an, 0.08);
    }
    // bordaya vuran su: düzensiz aralıklarla; sandal ilerlerken daha sık
    sonraki -= sure;
    if (sonraki <= 0) {
      sonraki = (0.5 + Math.random() * 1.3) / (1 + v * 1.5) * H.suAra;
      sipirti(an, (0.55 + Math.random() * 0.6 + v * 0.4) * H.su, (Math.random() - 0.5) * 1.3);
    }
    if (ortam) ortam.guncelle(sure, an, yer);
  }

  return { ana, olay, guncelle, sipirti, giris, cikis, damla, tikirti, dayanma, balik, ortam };
}
