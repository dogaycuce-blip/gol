// Radyonun denetimi: açık mı, hangi istasyonda, yayının hazırlanması ve sese bağlanması. Çizimi radyo.js, sesi radyoses.js.
// Durum ses bağlamından bağımsız tutulur: ses kapalıyken de radyo açılır, kadranı yanar.
import { BESTELER } from './besteler.js';
import { radyoSesiKur, dosyaYayini } from './radyoses.js';

const MUZIK = new URL('../muzik/', import.meta.url);
export function radyoDenetimKur({ acik = false, ist = 0 } = {}) {
  const n = BESTELER.length;
  const d = { acik, ist: Math.max(0, Math.min(n - 1, ist)), ses: null, liste: null, hazirla, bagla, cevir, istasyon, tikla, guncelle };
  let istek = null, baglam = null;
  // o an duyulan parça ve kaçıncı saniyesi: kıyıdaki müzik (ortam-muzik.js) radyo kapanınca buradan sürdürür
  Object.defineProperty(d, 'calan', { get: () => { const c = d.ses?.calan; return c ? { kod: BESTELER[c.i].kod, sn: c.sn } : null; } });
  // Yalnız parçaların listesi okunur (birkaç yüz bayt); sesler radyo açılınca dosyadan akar. Liste gelmeden açılırsa radyo cızırdar.
  function hazirla() {
    istek ??= fetch(new URL('liste.json', MUZIK)).then((y) => { if (!y.ok) throw new Error('liste.json ' + y.status); return y.json(); })
      .then((l) => { d.liste = BESTELER.map((b) => { const p = l.find((x) => x.kod === b.kod); if (!p) throw new Error(b.kod + ' listede yok'); return p; }); ver(); })
      .catch((e) => { istek = null; console.warn('Radyo yayını hazırlanamadı:', e.message || e); });   // radyo yeniden açılınca bir daha denenir
  }
  function ver() { if (d.ses && d.liste) d.ses.yayinVer(dosyaYayini(baglam, d.liste.map((p) => ({ adres: new URL(p.dosya, MUZIK).href, sure: p.sure })))); }
  function bagla(ctx, cikis) { baglam = ctx; d.ses = radyoSesiKur(ctx, cikis); d.ses.istasyonSec(d.ist); ver(); if (d.acik) { hazirla(); d.ses.ac(); } }
  function cevir() { d.acik = !d.acik; if (d.acik) { hazirla(); d.ses?.ac(); } else d.ses?.kapat(); }
  function istasyon() { d.ist = (d.ist + 1) % n; d.ses?.istasyonSec(d.ist); }
  function tikla(hedef) { if (!hedef) return; if (hedef === 'istasyon' && d.acik) istasyon(); else cevir(); }
  // model: radyo.js; yon(): { pan: -1 sol … 1 sağ, on: 1 karşıda … -1 arkada }
  function guncelle(dt, model, yon) { model.guncelle(dt, d.acik, d.ist); if (d.ses) { const y = yon(); d.ses.guncelle(y.pan, y.on); } }
  return d;
}
