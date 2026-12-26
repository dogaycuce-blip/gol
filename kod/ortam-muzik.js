// Kıyıda çalan besteler: radyodan ayrı olarak her bestenin gölde bir yeri olur. Uzaktan parça parça duyulur, yaklaştıkça açılır.
// Kurallar: varınca başlamaz, zaten çalıyordur. Oyuncu yakından dinleyene kadar aralar kısadır (yoksa rıhtıma sessizlikte varılır),
// dinledikten sonra uzun bir sessizlik olur. Aynı anda tek yer çalar: iki yerin arasında, menziline göre yakın olan. Sandaldaki radyo
// açılınca kıyı çekilir, kapanınca yavaşça döner; radyoda o yerin bestesi çalıyorduysa kıyı aynı saniyeden sürdürür.
// Rastgelelik kendi tohumundandır ki kuşların ve öteki seslerin sırası değişmesin.
import { uzaklik, acilim } from './ortam-ortak.js';
import { dosyaYayini } from './radyoses.js';
import { rastgele } from './gurultu.js';
import { yagis } from './kosul.js';

const kis = (k) => k.mevsim === 'kis', gece = (k) => k.saat === 'gece';
// Köyde ve mezrada aynı koşulda tek beste olur (köyün içindeki yerler birbirine karışacak kadar yakın).
// nokta: kıyı koordinatı [s, d] (kiyi.nokta; s köyün ortasından, d kıyıdan içeri metre). İki nokta verilirse dosyanın sol kanalı birinciden,
//   sağ kanalı ikinciden gelir (sinama/beste-iki-yer.mjs). Kahvenin yerini ortam.js verir (mırıltıyla aynı yer).
// duyulur, acik: metre; duyulmaya başlar, bundan yakında yalnız uzaklığın kendi kısması kalır. guc: düzey. bas, tiz: Hz, sesin geçtiği yer
//   (kapı, pencere, açık hava). ortulu: yağışta pencere ve kapı kapanır. yanki: kıyının yankısına giden pay. sis: sisin boğması bundan aza inmez
export const YERLER = [
  // köyün kahvesi, meydanın köşesindeki revak
  { kod: 'vals', yer: 'kahve', olur: (k) => !kis(k) && !gece(k), duyulur: 290, acik: 170, guc: 0.25, bas: 110, tiz: 5600, ortulu: [900, 0.6], yanki: 0.8 },
  // köyün mezradan uzak ucunda, kemerli kapının üstünde tek başına yanan pencere (evler.js: yakan)
  { kod: 'serenat', yer: 'pencere', nokta: [105.5, 8], olur: (k) => !kis(k) && gece(k), duyulur: 270, acik: 150, guc: 0.20, bas: 150, tiz: 6200, ortulu: [1100, 0.7], yanki: 0.8 },
  // kilise: kışın kapısı kapalı, ses taşın içinden gelir
  { kod: 'kis', yer: 'kilise', nokta: [0, 30], olur: kis, duyulur: 290, acik: 170, guc: 0.25, bas: 90, tiz: 2600, ortulu: [2200, 0.95], yanki: 1.5 },
  // mezranın iskelesi ve bağlı tekneler
  { kod: 'kayik', yer: 'iskele', nokta: [-391, 2], olur: (k) => !gece(k), duyulur: 250, acik: 140, guc: 0.19, bas: 100, tiz: 6500, ortulu: [1300, 0.75], yanki: 0.8 },
  // mezranın yanan penceresi
  { kod: 'gece', yer: 'mezraPenceresi', nokta: [-378, 6], olur: gece, duyulur: 250, acik: 140, guc: 0.20, bas: 100, tiz: 4800, ortulu: [1100, 0.75], yanki: 0.9 },
  // köy ile mezra arasındaki ağaçlı kıyı, siste: korno ve fagotlar köyden yana, flüt ile obua mezradan yana
  { kod: 'sabah', dosya: 'sabah-iki.mp3', yer: 'agaclik', nokta: [[-172, 14], [-262, 16]], olur: (k) => k.hava === 'sisli', duyulur: 220, acik: 120, guc: 0.46, bas: 90, tiz: 7000, yanki: 1.4, sis: 0.72 },
];
const HAZIRLA = 40, BIRAK = 60;             // dosya, duyulur sınırından bu kadar uzakta açılır ve bırakılır (metre)
const YAKIN = 70, DOYUM = 90, ENCOK = 3;    // yakından dinlenmiş sayılması için: metre ve tek çalışta saniye; uzakta oyalanana üst üste en çok bu kadar çalar
// guc: rıhtımın dibinde kahve −28 dB dolayı (sandaldaki radyo −24, çevrenin sesi −29; ses.js'in sınırlayıcısından sonra)
const MUZIK = new URL('../muzik/', import.meta.url);

// Çalan dosya: canlı sayfada muzik/ klasöründen akar. Çevrimdışı bağlam dosya akıtamaz; sınama kendi kaynağını verir.
function dosyadan(ctx) {
  let liste = null; const oku = () => (liste ??= fetch(new URL('liste.json', MUZIK)).then((y) => { if (!y.ok) throw new Error('liste.json ' + y.status); return y.json(); }).catch((e) => { liste = null; throw e; }));
  return async (Y) => { const p = (await oku()).find((x) => x.kod === Y.kod); if (!p) throw new Error(Y.kod + ' listede yok'); return { sure: p.sure, yayin: dosyaYayini(ctx, [{ adres: new URL(Y.dosya || p.dosya, MUZIK).href, sure: p.sure }]) }; };
}

// Bir yer: parçanın saati, dosyası ve sesinin yolu
function yerKur(A, Y, { kosul, H, kuru, yanki, tohum, kaynak }) {
  const { kazanc, suzgec, yon, zincir, ctx } = A, r = rastgele((tohum ^ 0x5ac3) >>> 0), ara = (a, b) => a + (b - a) * r();
  const ortulu = Y.ortulu && yagis(kosul), TIZ = ortulu ? Y.ortulu[0] : Y.tiz, GUC = Y.guc * (ortulu ? Y.ortulu[1] : 1), BOGMA = Math.max(H.bogma, Y.sis || 0), iki = Array.isArray(Y.nokta?.[0]);

  // yol: iki kanalın her biri kendi yerinden ve yönünden; tek yerde ikisi yakınlaştıkça biraz açılır
  const giris = kazanc(1), kapi = kazanc(0), hp = suzgec('highpass', Y.bas, 0.6), bol = ctx.createChannelSplitter(2), top = ctx.createChannelMerger(2), y = kazanc(0);
  giris.channelCount = 2; giris.channelCountMode = 'explicit';            // tek kanallı parça iki kola da eşit gitsin
  zincir(giris, kapi, hp, bol);
  const kol = [-1, 1].map((p, i) => { const lp = suzgec('lowpass', 1200, 0.5), g = kazanc(0), n = yon(0); bol.connect(lp, i); zincir(lp, g, n, kuru); g.connect(top, 0, i); return { p, lp, g, n }; });
  zincir(top, y, yanki);

  let K = null, istek = false, k = null, acildi = false, bastan = false, t0 = null, yakinda = false, duyulan = 0, kez = 0, sonra = -1e9, engelli = false, engelAn = -1e9, izi = null, son = { uz: 1e9, kazanc: 0 }, esinti = 0.6, esKalan = 0, tik = 1;
  function iste(an) {
    if (istek || an < sonra) return; istek = true;
    Promise.resolve().then(() => kaynak(Y)).then((x) => { K = x; }).catch((e) => { istek = false; sonra = an + 20; console.warn('Kıyıdaki müzik hazırlanamadı:', e.message || e); });
  }
  function birak() { if (!k) return; k.kapat(); k = null; acildi = false; }
  // menzile ilk girişte parça bir süredir çalıyordur; sonraki girişlerde ya kaldığı yerden sürer ya da az sonra başlar
  function gir(an) { duyulan = kez = 0; if (t0 === null || (K && an - t0 >= K.sure)) t0 = an - ara(20, 40); else if (t0 - an > 8) t0 = an + ara(2, 8); }

  // yerler: [{ uz, aci }] bir ya da iki nokta (metre; bakışa göre yön, radyan: 0 önde, + sağda); radyo: { acik, calan: { kod, sn } | null }; sira: çalma sırası bunda mı
  function guncelle(sure, an, yerler, radyo, sira) {
    const uz = Math.min(...yerler.map((q) => q.uz));
    // --- radyo ve öteki yerler ---
    if (radyo?.acik && radyo.calan) izi = { kod: radyo.calan.kod, t0: an - radyo.calan.sn, an };
    const engel = !!radyo?.acik || !sira;
    if (engel !== engelli) {
      engelli = engel; engelAn = an; kapi.gain.cancelScheduledValues(an);
      if (engel) kapi.gain.setTargetAtTime(0, an, 0.5);
      else { if (yakinda && izi?.kod === Y.kod && an - izi.an < 1) { birak(); t0 = izi.t0; } if (k && acildi) kapi.gain.setTargetAtTime(1, an, 1.6); }
    }
    // --- menzil ---
    const iceride = uz < Y.duyulur + (yakinda ? BIRAK : HAZIRLA); if (iceride && !yakinda) gir(an); yakinda = iceride;
    if (!iceride) { birak(); son = { uz, kazanc: 0 }; return; }
    if (!K) { iste(an); return; }
    // --- parçanın saati: dosya çalarken onu izler ---
    if (k?.hazir) { t0 = an - k.konum(); if (uz < YAKIN && !engelli) duyulan += sure; }
    if (an - t0 >= K.sure - 0.3) { birak(); const doydu = sira && (duyulan >= DOYUM || ++kez >= ENCOK); t0 = an + (doydu ? ara(60, 110) : ara(7, 12)); duyulan = 0; if (doydu) kez = 0; }
    if (k?.hata) { birak(); sonra = an + 15; }
    if (engelli) { if (an - engelAn > 4) birak(); }
    else if (!k && an >= sonra && an - t0 > -4) { bastan = an - t0 < 1; k = K.yayin.ac(0, Math.max(0, an - t0)); k.dugum.connect(giris); acildi = false; kapi.gain.cancelScheduledValues(an); kapi.gain.setValueAtTime(0, an); }
    if (k && !acildi && an >= t0) { k.oynat(); if (k.hazir) { acildi = true; if (!engelli) { if (bastan) kapi.gain.setValueAtTime(1, an); else kapi.gain.setTargetAtTime(1, an, 1.6); } } }
    // --- düzey, tiz, yankı, yön ---
    esKalan -= sure; if (esKalan <= 0) { esKalan = ara(3, 8); esinti = Math.min(1, esinti * 0.35 + r() * 0.85); }      // uzaktaki müzik havayla gelir gider
    tik += sure; if (tik < 0.1) return; tik = 0; son = { uz, kazanc: 0 };
    kol.forEach((x, i) => {
      const q = yerler[i] || yerler[0], u = uzaklik(q.uz, BOGMA), v = acilim(q.uz, Y.duyulur, Y.acik), yakin = acilim(q.uz, 120, 20), gezinme = 0.10 + 0.62 * (1 - acilim(q.uz, 230, 60)), arka = Math.cos(q.aci) < 0 ? 0.85 : 1;
      const g = GUC * u.kazanc * v * (1 + 0.32 * yakin) * (1 - gezinme * (1 - esinti)); son.kazanc = Math.max(son.kazanc, g);
      x.g.gain.setTargetAtTime(g, an, q.uz > 120 ? 1.4 : 0.5); x.lp.frequency.setTargetAtTime(Math.min(TIZ, u.kesim * 0.75) * arka, an, 0.4);
      x.n.pan.setTargetAtTime(Math.max(-0.95, Math.min(0.95, Math.sin(q.aci) * 0.8 + (iki ? 0 : x.p * (0.05 + 0.30 * yakin)))), an, 0.3);
    });
    y.gain.setTargetAtTime(uzaklik(uz, BOGMA).yanki * Y.yanki, an, 0.8);
  }
  const caliyor = () => !!(k && acildi && k.hazir && !engelli);
  return {
    Y, guncelle, cikis: top, pan: () => kol.map((x) => x.n.pan.value),
    sirayaGir(an) { sonra = Math.max(sonra, an + 3); },      // öteki yer sönerken az bekler
    kalan: (an) => (caliyor() && son.uz < 200 && K ? Math.max(1, t0 + K.sure - an) : 0),
    ertele: (an) => { if (t0 !== null && t0 > ctx.currentTime && t0 < an) t0 = an; },
    durum: (an = ctx.currentTime) => ({ kod: Y.kod, yer: Y.yer, caliyor: caliyor(), sn: t0 === null ? null : an - t0, dosya: !!k, duyulan, ...son }),
  };
}

// kaynak(Y) → { sure, yayin } (ya da sözü); yayin.ac(0, sn): radyoses.js → dosyaYayini'nin kanalı
export function kiyiMuzigiKur(A, ayar) {
  const kaynak = ayar.kaynak ?? (typeof A.ctx.createMediaElementSource === 'function' ? dosyadan(A.ctx) : null), L = kaynak ? YERLER.filter((y) => y.olur(ayar.kosul)).map((Y, i) => yerKur(A, Y, { ...ayar, kaynak, tohum: ayar.tohum + i * 7919 })) : [];
  if (!L.length) return null; let sirada = null;
  // yerBul(yer): [{ uz, aci }] ya da null (yeri bilinmiyorsa o yer hiç çalmaz)
  function guncelle(sure, an, yerBul, radyo) {
    const l = L.map((m) => { const q = yerBul(m.Y.yer); return { m, q, oran: q ? Math.min(...q.map((p) => p.uz)) / m.Y.duyulur : 9 }; });
    let en = l[0]; for (const x of l) if (x.oran < en.oran) en = x;
    const simdi = l.find((x) => x.m === sirada);
    if (!simdi || (en !== simdi && en.oran < simdi.oran - 0.10)) { if (simdi && simdi.oran < 1.2) en.m.sirayaGir(an); sirada = en.m; }      // pay: iki yerin tam ortasında gidip gelmesin
    for (const { m, q } of l) if (q) m.guncelle(sure, an, q, radyo, m === sirada);
  }
  return {
    guncelle, yerler: L, noktalar: Object.fromEntries(L.filter((m) => m.Y.nokta).map((m) => [m.Y.yer, Array.isArray(m.Y.nokta[0]) ? m.Y.nokta : [m.Y.nokta]])),
    // çan, parça yakında duyulurken susar; parçanın bitmesine kalan süreyi buradan öğrenir (saniye; çalmıyorsa 0)
    kalan: (an) => Math.max(...L.map((m) => m.kalan(an))),
    // çan çalarken parça yeni başlayacaksa, son vuruştan sonraya kalır
    ertele: (an) => { for (const m of L) m.ertele(an); },
    durum: (an) => (sirada || L[0]).durum(an), hepsi: (an) => L.map((m) => m.durum(an)),
  };
}
