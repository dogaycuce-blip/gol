// Radyonun sesi: yayın (besteler) küçük bir hoparlörden çıkıyormuş gibi süzülür; cızırtı, istasyon arama, düğme tıkırtısı.
// Canlı ses bağlamında da çevrimdışı bağlamda da (sınama) çalışır; her tetikleyici isteğe bağlı bir zaman alır.
// Yayın radyo kapalıyken de sürer: açınca parça baştan değil, o an neresindeyse oradan duyulur. Tek saat ses bağlamının saatidir;
// hangi parçanın neresinde olunduğu ondan hesaplanır; çalan dosya kayarsa saat ona uydurulur (dosya sarılmaz).

import { oynatici } from './seskilit.js';

// Yayının düzeni: parçalar sırayla, aralarında kısa bir sessizlikle; sonu başına bağlanır.
export function yayinDuzeni(sureler, ara = 3) { let t = 0; const parcalar = sureler.map((s) => { const p = { bas: t, son: t + s }; t += s + ara; return p; }); return { uzunluk: t, parcalar }; }

// Parçaları dosyadan akıtarak çalar: aynı anda en çok iki dosya açıktır (çalan ve sıradaki), hiçbiri belleğe bütünüyle alınmaz.
// dosyalar: [{ adres, sure }]. Kanal: { dugum, hazir, konum(), oynat(), sar(sn), kapat() }.
export function dosyaYayini(ctx, dosyalar) {
  const bos = [], acik = new Set();
  const uyu = () => { for (const k of acik) if (ctx.state === 'running') { if (k.calsin) k.oynat(); } else k.o.pause(); };   // sekme gizlenince bağlam durur, dosya da durur
  ctx.addEventListener('statechange', uyu);
  function ac(i, sn) {
    let e = bos.pop();
    if (!e) { const o = oynatici(); o.preload = 'auto'; e = { o, dugum: ctx.createMediaElementSource(o) }; }
    const { o, dugum } = e; let hata = false, izinAn = 0;      // izinAn: tarayıcı izin vermediyse (dokunuş bekliyor) ne zaman yeniden deneneceği
    const k = {
      o, dugum, calsin: false,
      get hazir() { return !hata && k.calsin && !o.paused && !o.seeking && o.readyState >= 3; }, get hata() { return hata; },
      konum: () => o.currentTime, sar: (s) => { o.currentTime = Math.max(0, s); },
      oynat() { k.calsin = true; if (o.paused && ctx.state === 'running' && performance.now() >= izinAn) o.play().catch((h) => { if (h.name === 'NotAllowedError') izinAn = performance.now() + 1000; else if (h.name !== 'AbortError') hata = true; }); },
      kapat() { if (!acik.delete(k)) return; k.calsin = false; o.onerror = null; o.pause(); o.removeAttribute('src'); o.load(); dugum.disconnect(); bos.push(e); },
    };
    o.onerror = () => { hata = true; console.warn('Radyo parçası açılamadı:', dosyalar[i].adres); };
    o.src = dosyalar[i].adres; if (sn > 0.05) o.currentTime = sn; acik.add(k); return k;
  }
  return { duzen: yayinDuzeni(dosyalar.map((x) => x.sure)), ac };
}

export function radyoSesiKur(ctx, cikis) {
  const SR = ctx.sampleRate;
  const kazanc = (g = 0) => { const k = ctx.createGain(); k.gain.value = g; return k; };
  const suzgec = (tur, f, q = 0.7, g = 0) => { const s = ctx.createBiquadFilter(); s.type = tur; s.frequency.value = f; s.Q.value = q; s.gain.value = g; return s; };
  const zincir = (...d) => { for (let i = 1; i < d.length; i++) d[i - 1].connect(d[i]); return d[0]; };

  // hoparlör: bası ve tizi olmayan, ortası öne çıkan, hafifçe boğulan ses
  const bukum = ctx.createWaveShaper(); { const n = 1024, e = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; e[i] = Math.tanh(2.0 * x + 0.10) - Math.tanh(0.10); } bukum.curve = e; }
  const hop = kazanc(0.172), uzak = suzgec('lowpass', 5200, 0.5), yon = ctx.createStereoPanner(), giris = suzgec('highpass', 210, 0.8);
  giris.channelCount = 1; giris.channelCountMode = 'explicit';   // tek hoparlör: iki kanallı parça burada teke iner
  zincir(giris, suzgec('highpass', 140, 0.6), suzgec('peaking', 1150, 0.8, 5), suzgec('lowpass', 3700, 0.8), bukum, suzgec('highpass', 160, 0.6), suzgec('lowpass', 4300, 0.7), hop, uzak, yon, cikis);

  // cızırtı: ince hışırtı ve seyrek çıtırtılar, dört saniyelik bir döngü
  const CIZ = ctx.createBuffer(1, Math.floor(SR * 4.3), SR);
  { const v = CIZ.getChannelData(0); let t = 24680, b = 0; const r = () => { t = (Math.imul(t, 1664525) + 1013904223) | 0; return t / 2147483648; };
    for (let i = 0; i < v.length; i++) { const w = r(); b = 0.86 * b + 0.14 * w; v[i] = 0.55 * w + 1.1 * b; }
    for (let c = 0; c < 46; c++) { const y = Math.floor(Math.abs(r()) * (v.length - 900)), g = 0.8 + 2.2 * Math.abs(r()), n = 60 + Math.floor(Math.abs(r()) * 500); for (let i = 0; i < n; i++) v[y + i] += g * r() * Math.exp(-i / (n * 0.22)); } }
  const ciz = kazanc(0); { const k = ctx.createBufferSource(); k.buffer = CIZ; k.loop = true; zincir(k, suzgec('bandpass', 1900, 0.45), ciz, hop); k.start(0); }
  const TABAN = 0.030, ARAMA = 0.37;   // çalarken alttaki hışırtı; istasyonlar arasındaki cızırtı

  let yayin = null, t0 = null, acik = false, ist = 0, ses = null, siradaki = null, bekle = null;
  const parcalar = () => yayin.duzen.parcalar, uzunluk = () => yayin.duzen.uzunluk;
  const konum = (an) => (((an - t0) + parcalar()[ist].bas) % uzunluk() + uzunluk()) % uzunluk();
  // o anda çalması gereken parça ve onun kaçıncı saniyesi; parçalar arasındaysa sıradaki ve ona kalan süre (eksi)
  function yer(an) { const p = parcalar(); if (t0 === null) return { i: ist, sn: 0 }; const k = konum(an), i = p.findIndex((x) => k < x.son); return i < 0 ? { i: 0, sn: k - uzunluk() } : { i, sn: k - p[i].bas }; }
  const yaklas = (p, v, an, tau) => { p.cancelScheduledValues(an); p.setTargetAtTime(v, an, tau); };

  function kanalAc(i, sn) { const k = yayin.ac(i, Math.max(0, sn)), g = kazanc(0); k.dugum.connect(g); g.connect(giris); return { i, k, g, acildi: false }; }
  // ses kısılır, tıkırtı olmasın diye dosya az sonra bırakılır
  const biten = [];
  function sustur(an, tau = 0.02) { for (const s of [ses, siradaki]) if (s) { s.g.gain.cancelScheduledValues(an); s.g.gain.setTargetAtTime(0, an, tau); biten.push({ s, an: an + tau * 8 }); } ses = siradaki = null; }
  function supur(an, hepsi = false) { for (let i = biten.length - 1; i >= 0; i--) if (hepsi || biten[i].an <= an) { const { s } = biten.splice(i, 1)[0]; s.k.kapat(); s.g.disconnect(); } }
  // Her karede çağrılır: çalması gereken parçayı açar, gelince cızırtıyı indirir, sıradakini önceden hazırlar, saati çalan dosyaya uydurur.
  function surdur(an) {
    supur(an); if (!acik || !yayin || !bekle) return;
    const olacak = yer(Math.max(an, bekle.an));
    if (ses && (ses.i !== olacak.i || olacak.sn < 0)) { const s = ses; ses = null; biten.push({ s, an: an + 0.4 }); }
    if (!ses) {
      if (siradaki && siradaki.i !== olacak.i) { siradaki.k.kapat(); siradaki = null; }
      if (olacak.sn < 0) { siradaki ??= kanalAc(olacak.i, 0); if (an >= bekle.an && !bekle.indi) { bekle.indi = true; yaklas(ciz.gain, TABAN, an, bekle.tau); } return; }   // iki parça arasındaki sessizlik
      if (siradaki) { ses = siradaki; siradaki = null; } else ses = kanalAc(olacak.i, olacak.sn);
    }
    if (an < bekle.an) return;
    if (!ses.acildi) { ses.k.oynat(); if (!ses.k.hazir) return; }                                // dosya gelene kadar cızırtı sürer
    if (t0 === null) t0 = an - ses.k.konum();                                                   // yayın, radyo ilk açıldığında başlar: ilk parça baştan duyulur
    // Dosya takılır ya da saati ayrılırsa (telefonda olur) parça SARILMAZ, yayının saati ona uyar: sarmak duyulan bir atlamaydı, sarma da gecikince
    // iki saniyede bir yineleniyordu. Biten ya da bekleyen dosyaya uyulmaz, yoksa saat parçanın sonunda takılır (sinama/radyo-kayma-sina.mjs).
    if (ses.k.hazir) { const fark = ses.k.konum() - yer(an).sn; if (Math.abs(fark) > 0.35) t0 -= fark; }
    if (!ses.acildi) { ses.acildi = true; ses.g.gain.setTargetAtTime(1, an, bekle.tau); if (!bekle.indi) yaklas(ciz.gain, TABAN, an, bekle.tau); bekle.indi = true; }
    const p = parcalar(), kalan = p[ses.i].son - p[ses.i].bas - yer(an).sn; if (kalan < 6 && !siradaki) siradaki = kanalAc((ses.i + 1) % p.length, 0);
  }
  // açma-kapama düğmesi ve istasyon düğmesinin dişi: kısa, kuru bir tık
  function tik(an, guc = 1, f = 1500) {
    const k = ctx.createBufferSource(), g = kazanc(0); k.buffer = CIZ; zincir(k, suzgec('bandpass', f, 2.5), g, uzak);
    g.gain.setValueAtTime(0, an); g.gain.linearRampToValueAtTime(0.16 * guc, an + 0.001); g.gain.exponentialRampToValueAtTime(0.0004, an + 0.03); k.start(an, 1.1); k.stop(an + 0.04);
  }
  // istasyon ararken yükselip alçalan ıslık
  function islik(an, sure) {
    const o = ctx.createOscillator(), g = kazanc(0); o.type = 'sine'; o.frequency.setValueAtTime(1500, an); o.frequency.exponentialRampToValueAtTime(260, an + sure * 0.55); o.frequency.exponentialRampToValueAtTime(900, an + sure);
    g.gain.setValueAtTime(0, an); g.gain.linearRampToValueAtTime(0.067, an + sure * 0.25); g.gain.linearRampToValueAtTime(0, an + sure); o.connect(g); g.connect(hop); o.start(an); o.stop(an + sure + 0.02);
  }
  // cızırtı yükselir, `sure` sonra yayın gelir; dosya henüz gelmediyse gelene kadar cızırtı sürer
  function ara(an, sure, tau) { yaklas(ciz.gain, ARAMA, an, 0.04); bekle = { an: an + sure, tau }; }

  return {
    get acik() { return acik; }, get istasyon() { return ist; }, get hazir() { return !!ses?.acildi; }, get dugum() { return yon; }, get calan() { return ses?.acildi ? { i: ses.i, sn: ses.k.konum() } : null; },
    konum: (an = ctx.currentTime) => (yayin && t0 !== null ? konum(an) : null),
    // y: dosyaYayini(…) ya da aynı arayüzü veren başka bir kaynak (sınamada bellekteki ses)
    yayinVer(y) { yayin = y; },
    ac(an = ctx.currentTime) { if (acik) return; acik = true; tik(an); ara(an + 0.05, 0.75, 0.22); },
    kapat(an = ctx.currentTime) { if (!acik) return; acik = false; bekle = null; tik(an, 1, 1200); sustur(an, 0.012); yaklas(ciz.gain, 0, an, 0.012); },
    istasyonSec(i, an = ctx.currentTime) {
      if (i === ist) return; ist = i; tik(an, 0.5, 2100); if (!acik) return;
      sustur(an, 0.03); ara(an, 0.8, 0.12); islik(an + 0.05, 0.7);
    },
    // pan: -1 sol … +1 sağ; on: 1 karşıda, -1 arkada (arkadayken biraz boğuk)
    guncelle(pan, on, an = ctx.currentTime) { surdur(an); yon.pan.setTargetAtTime(Math.max(-0.75, Math.min(0.75, pan * 0.75)), an, 0.08); uzak.frequency.setTargetAtTime(on > 0 ? 5200 : 5200 + 2800 * on, an, 0.12); },
  };
}
