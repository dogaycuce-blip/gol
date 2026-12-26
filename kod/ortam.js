// Dış sesler: gölün mevsimine, saatine ve havasına göre kim ötecek, rüzgâr nasıl esecek, ne kadar yankılanacak (kosul.js).
// Yere göre: açıkta neredeyse yalnız su ve hava, uzaktan tek bir kuş ya da çan. Kıyıya yaklaştıkça sesler teker teker girer (önce
// kuşlar, sonra yaprak, en son böcek ve kıyının suyu), uzaklaşınca aynı sırayla çekilir; hiçbiri bir eşikte açılıp kapanmaz.
// Kıyının türü de duyulur: ağaçlıkta kuş, yaprak, böcek; köyün rıhtımında insan izi (mırıltı, fincan,
// ayak, çekiç, kapı), çan, halat, taş; kuşlar orada azalır. Mezrada seyrek bir kır havası.
// Canlı ve çevrimdışı bağlamda çalışır; kendi saati yoktur, her şey guncelle(sure, an, yer) ile ilerler.
// Rastgelelik kendi tohumundandır (Math.random kullanılmaz). Sesler ses.js'in ana düğümüne bağlanır.
import { aletKur, uzaklik, yankiKur, acilim, kis01 } from './ortam-ortak.js';
import * as K from './ortam-kus.js';
import * as B from './ortam-bocek.js';
import * as C from './ortam-cevre.js';
import * as I from './ortam-insan.js';
import { kiyiMuzigiKur } from './ortam-muzik.js';
import { yagis } from './kosul.js';

const ACIK_SU = { koy: { uzak: 364, pan: 0.31 }, mezra: { uzak: 661, pan: -0.13 }, kiyi: 282 };   // yer verilmezse: başlangıç noktası
// kıyı boyunca ölçüler (metre): 0 köyün ortası, + mezraya doğru (karaya bakınca sola). kiyi.js ve evler.js'teki yerlerden
const MEZRA = 382, KOY_YARI = 141, MEZRA_YARI = 19, AGAC_BASI = 155, MEZRA_AGACI = 32;

// --- kadro: kim, nereden, ne kadar --------------------------------------------------------------------------------------
// yer: agac (kıyının ağaçları), cakil (doğal kıyının suyu), koy (evler), meydan (rıhtımın üstü ve kahvenin önü), rihtim, mezra, uzak (tepeler), gok (uçarak geçer)
// gir: [a, b] kendi yerine a metre kala duyulmaya başlar, b metrede tam girer; arada düzeyi ve sıklığı birlikte artar
//      (ağaçtaki kuşlarınki KUS_GIRIS'ten: ilki uzaktan, ötekiler yaklaştıkça)
// nobet: art arda kaç ötüş; ara: ötüşler arası sn; sus: nöbetler arası dinlenme sn; guc: 60 m'de düzey
// dizi: nöbet bölünmez, arada başka kuş araya girmez (guguk, guguk, guguk …)
const KUS_GIRIS = [[410, 170], [200, 105], [140, 75], [105, 55]];
export const TUR = {
  karatavuk: { kur: K.karatavuk, yer: 'agac', guc: 0.062, nobet: [3, 7], ara: [2.6, 4.4], sus: [16, 40] },
  ispinoz: { kur: K.ispinoz, yer: 'agac', guc: 0.050, nobet: [3, 6], ara: [4.6, 7.0], sus: [20, 50] },
  bastankara: { kur: K.bastankara, yer: 'agac', guc: 0.045, nobet: [2, 5], ara: [2.2, 4.0], sus: [22, 55] },
  kizilgerdan: { kur: K.kizilgerdan, yer: 'agac', guc: 0.052, nobet: [3, 6], ara: [4.0, 6.5], sus: [22, 50] },
  ishak: { kur: K.ishak, yer: 'agac', guc: 0.052, nobet: [8, 26], ara: [2.25, 2.4], dizi: true, sus: [30, 75] },
  guguk: { kur: K.guguk, yer: 'uzak', guc: 0.13, gir: [900, 120], nobet: [4, 11], ara: [0.82, 0.98], dizi: true, sus: [40, 95] },
  alacaBaykus: { kur: K.alacaBaykus, yer: 'uzak', guc: 0.15, gir: [900, 120], nobet: [1, 2], ara: [9, 16], sus: [45, 110] },
  kumru: { kur: K.kumru, yer: 'koy', guc: 0.056, gir: [320, 130], nobet: [3, 9], ara: [0.34, 0.46], dizi: true, sus: [35, 80] },
  serce: { kur: K.serce, yer: 'koy', guc: 0.044, gir: [210, 90], nobet: [2, 5], ara: [0.8, 3], sus: [12, 35] },
  can: { kur: C.can, yer: 'koy', guc: 0.058, gir: [600, 170], nobet: [1, 1], ara: [1, 2], sus: [100, 230] },
  kopek: { kur: K.kopek, yer: 'koy', guc: 0.12, gir: [620, 260], nobet: [2, 6], ara: [0.20, 0.45], dizi: true, sus: [70, 170], arkada: 330 },
  halat: { kur: C.halatGicirtisi, yer: 'rihtim', guc: 0.043, gir: [72, 30], nobet: [1, 2], ara: [3, 7], sus: [9, 26], zemin: true },
  tasSuyu: { kur: C.tasSuyu, yer: 'rihtim', guc: 0.036, gir: [62, 22], nobet: [4, 12], ara: [0.3, 1.9], sus: [0.8, 3.5], zemin: true, dipte: true },
  cakilSuyu: { kur: C.cakilSuyu, yer: 'cakil', guc: 0.034, gir: [70, 22], nobet: [3, 8], ara: [0.9, 3.2], sus: [2, 6], zemin: true, dipte: true },
  fincan: { kur: I.fincan, yer: 'meydan', guc: 0.032, gir: [62, 18], nobet: [1, 4], ara: [0.5, 3.5], sus: [4, 13], zemin: true, insan: 'kahve' },
  ayak: { kur: I.ayak, yer: 'meydan', guc: 0.036, gir: [58, 16], nobet: [1, 1], ara: [1, 2], sus: [7, 22], zemin: true, yurur: true, insan: 'ayak' },
  cekic: { kur: I.cekic, yer: 'meydan', guc: 0.036, gir: [180, 60], nobet: [1, 4], ara: [1.2, 4], sus: [22, 60], zemin: true, insan: 'is' },
  kapi: { kur: I.kapi, yer: 'meydan', guc: 0.030, gir: [85, 28], nobet: [1, 1], ara: [1, 2], sus: [22, 65], zemin: true, insan: 'kapi' },
  cingirak: { kur: C.cingirak, yer: 'mezra', guc: 0.030, gir: [140, 50], nobet: [1, 4], ara: [1.5, 6], sus: [25, 70], zemin: true },
  kirlangic: { kur: K.kirlangic, yer: 'gok', guc: 0.040, nobet: [2, 4], ara: [0.7, 2.4], sus: [22, 60] },
  marti: { kur: K.marti, yer: 'gok', guc: 0.050, nobet: [1, 5], ara: [0.10, 0.18], dizi: true, sus: [50, 130], uzakUc: [110, 260] },
  karga: { kur: K.karga, yer: 'gok', guc: 0.060, nobet: [2, 5], ara: [0.36, 0.50], dizi: true, sus: [45, 120], uzakUc: [130, 300] },
  agacCirciri: { kur: B.agacCirciri, yer: 'agac', guc: 0.030, gir: [120, 50], nobet: [5, 22], ara: [0.02, 0.10], sus: [6, 22], bocek: true, zemin: true },
  tarlaCirciri: { kur: B.tarlaCirciri, yer: 'agac', guc: 0.022, gir: [110, 45], nobet: [4, 16], ara: [0.02, 0.10], sus: [9, 28], bocek: true, zemin: true },
  cekirge: { kur: B.cekirge, yer: 'agac', guc: 0.022, gir: [90, 40], nobet: [2, 6], ara: [0.9, 3.5], sus: [10, 30], bocek: true, zemin: true },
  agustos: { kur: B.agustosTek, yer: 'agac', guc: 0.040, gir: [150, 60], nobet: [1, 4], ara: [0.8, 4], sus: [14, 40], bocek: true, zemin: true },
};
// mevsim ve saate göre: [tür, kaç birey, sıklık (1 olağan; küçük = seyrek)]; ağaçtaki kuşlar bu sırayla girer. Yaz akşamüstü bugünkü sahnedir: en seyreği.
const KADRO = {
  ilkbahar: {
    sabah: [['karatavuk', 2, 1.3], ['ispinoz', 1, 1], ['bastankara', 1, 1], ['kizilgerdan', 1, 0.8], ['guguk', 1, 1], ['kumru', 1, 0.8], ['serce', 1, 1]],
    ogle: [['ispinoz', 1, 0.8], ['bastankara', 1, 0.8], ['guguk', 1, 0.6], ['kumru', 1, 0.8], ['serce', 1, 1], ['cekirge', 1, 0.5]],
    aksamustu: [['karatavuk', 1, 1], ['kizilgerdan', 1, 0.7], ['kirlangic', 1, 0.8], ['kumru', 1, 0.7], ['serce', 1, 0.7], ['marti', 1, 0.6]],
    gece: [['alacaBaykus', 1, 1], ['tarlaCirciri', 1, 0.8], ['kopek', 1, 0.8]],
  },
  yaz: {
    sabah: [['karatavuk', 1, 0.9], ['ispinoz', 1, 0.6], ['kumru', 1, 1], ['kirlangic', 1, 1], ['serce', 1, 1.2]],
    ogle: [['bastankara', 1, 0.35], ['agustos', 2, 1], ['cekirge', 1, 1], ['kumru', 1, 0.5], ['serce', 1, 0.6], ['marti', 1, 0.5]],
    aksamustu: [['karatavuk', 1, 0.6], ['bastankara', 1, 0.55], ['kirlangic', 1, 0.75], ['marti', 1, 0.6], ['agacCirciri', 1, 0.6], ['cekirge', 1, 0.5], ['kumru', 1, 0.7], ['serce', 1, 0.7]],
    gece: [['ishak', 1, 1], ['agacCirciri', 3, 1], ['tarlaCirciri', 1, 1], ['kopek', 1, 1], ['alacaBaykus', 1, 0.5]],
  },
  sonbahar: {
    sabah: [['kizilgerdan', 1, 0.9], ['bastankara', 1, 0.35], ['karga', 1, 0.8], ['serce', 1, 0.6]],
    ogle: [['kizilgerdan', 1, 0.5], ['karga', 1, 0.7], ['serce', 1, 0.7], ['marti', 1, 0.5]],
    aksamustu: [['kizilgerdan', 1, 0.8], ['karga', 1, 1], ['marti', 1, 0.6], ['serce', 1, 0.5]],
    gece: [['alacaBaykus', 1, 1.2], ['tarlaCirciri', 1, 0.6], ['agacCirciri', 1, 0.5], ['kopek', 1, 0.8]],
  },
  kis: {
    sabah: [['bastankara', 1, 0.3], ['karga', 1, 0.8], ['serce', 1, 0.4]],
    ogle: [['karga', 1, 0.9], ['marti', 1, 0.35], ['serce', 1, 0.4]],
    aksamustu: [['kizilgerdan', 1, 0.3], ['karga', 1, 1]],
    gece: [['alacaBaykus', 1, 0.6], ['kopek', 1, 0.6]],
  },
};
// köyde insan izi ne kadar: kahve (mırıltı ve fincan), ayak, is (çekiç), kapi. Kışın ve yağmurda herkes içeride, gece tek tük.
export function insanIzi(k) {
  const s = { sabah: [0.45, 0.9, 0.7, 1], ogle: [0.9, 1, 1, 0.8], aksamustu: [1, 1, 0.6, 0.8], gece: [k.mevsim === 'yaz' ? 0.55 : 0.2, 0.3, 0, 0.45] }[k.saat], m = { ilkbahar: 0.9, yaz: 1, sonbahar: 0.7, kis: 0.22 }[k.mevsim], dis = yagis(k) ? 0.25 : k.hava === 'sisli' ? 0.6 : 1;
  return { kahve: s[0] * m * dis, ayak: s[1] * (0.4 + 0.6 * m) * (0.4 + 0.6 * dis), is: yagis(k) ? 0 : s[2] * m, kapi: s[3] };
}
const KOY_KUSU = new Set(['kumru', 'serce']);
const YAGMURDA_SUSAN = new Set(['kirlangic', 'serce', 'ispinoz', 'guguk', 'ishak', 'agacCirciri', 'tarlaCirciri', 'cekirge', 'agustos', 'kumru', 'cingirak']);
const SISTE_SUSAN = new Set(['kirlangic', 'cekirge', 'agustos']);

const susar = (k, ad) => (yagis(k) === 'yagmur' && YAGMURDA_SUSAN.has(ad)) || (k.hava === 'sisli' && SISTE_SUSAN.has(ad));
// bu koşulda gökten geçenler: kuslar.js uçuşları bundan kurar
export const gokKuslari = (k) => KADRO[k.mevsim][k.saat].filter(([ad]) => TUR[ad].yer === 'gok' && !susar(k, ad)).map(([ad, , sik]) => ({ ad, sik }));

export function havaDurumu(k) {
  const kar = yagis(k) === 'kar', yagmur = yagis(k) === 'yagmur', varsayilan = k.mevsim === 'yaz' && k.saat === 'aksamustu' && k.hava === 'acik';
  const ruzgar = varsayilan ? 0 : ({ ilkbahar: 0.16, yaz: 0.07, sonbahar: 0.26, kis: 0.24 }[k.mevsim] + { sabah: -0.03, ogle: 0.05, aksamustu: 0.02, gece: -0.03 }[k.saat]) * { acik: 1, bulutlu: 1, sisli: 0.35, yagisli: kar ? 0.45 : 1 }[k.hava] + (k.hava === 'bulutlu' ? 0.30 : yagmur ? 0.12 : 0);
  return {
    varsayilan, kar, yagmur, ruzgar, ince: k.mevsim === 'kis' ? (kar ? 0.5 : 1) : k.mevsim === 'sonbahar' ? 0.25 : 0,
    bogma: k.hava === 'sisli' ? 0.42 : kar ? 0.45 : yagmur ? 0.8 : 1,                                 // uzak seslerin boğulması
    seyrek: k.hava === 'sisli' ? 1.5 : kar ? 2.2 : yagmur ? 2.2 : k.hava === 'bulutlu' ? 1.35 : 1,    // dinlenmeler bu kadar uzar
    su: kar ? 0.62 : k.hava === 'sisli' ? 0.75 : k.hava === 'bulutlu' ? 1.12 : 1,                      // bordaya vuran suyun gücü
    suAra: (kar ? 1.7 : k.hava === 'sisli' ? 1.4 : 1) * (k.saat === 'gece' ? 1.25 : 1),                       // iki şıpırtının arası
    taban: kar ? 0.75 : k.hava === 'sisli' ? 0.85 : 1,                                                 // sürekli hava tabanı (ses.js)
  };
}

// muzikKaynagi: yalnız sınama için (ortam-muzik.js → kaynak)
export function ortamKur(ctx, cikis, kosul, tohum, butce = typeof ctx.startRendering === 'function' ? Infinity : 1.5, muzikKaynagi) {
  const A = aletKur(ctx, tohum, butce), { r, ara, kazanc, suzgec, yon } = A, H = havaDurumu(kosul), D = [];
  const kuru = kazanc(1), yanki = yankiKur(A, cikis, 0.052); kuru.connect(cikis);

  // --- nerede olduğumuz: köy ve mezra uzaklıklarından kıyı boyundaki yer (s), hangi yapıya kaç metre kaldığı ve kıyının yönü ---
  const yerler = structuredClone(ACIK_SU), Y = { s: 0, kiyi: 282, agac: 282, rihtim: 282, cakil: 282, mezra: 661, koy: 364, kir: 0, koyde: 0, kussuz: 0, meydan: 282, aci: 0, yakin: 0 };
  let koyAci = 0.2;
  // kiyi en yakın HERHANGİ bir kıyıya uzaklıktır: gölün öbür ucundaki kıyıya yaklaşan, köye yaklaşmış sayılmasın diye köyün ve
  // mezranın gerçek uzaklığı alt sınırdır (PAY: ölçü noktası kıyıdan 20 m içeride, kıyı da düz değil; yakında sınır hiç işlemez)
  const PAY = 45;
  function yerCoz(yer) {
    if (yer) { for (const ad of ['koy', 'mezra']) for (const k of ['uzak', 'pan', 'on']) if (Number.isFinite(yer[ad]?.[k])) yerler[ad][k] = yer[ad][k]; if (Number.isFinite(yer.kiyi)) yerler.kiyi = yer.kiyi; }   // eksik ya da bozuk bilgi sesi durdurmasın
    const a = yerler.koy.uzak, b = yerler.mezra.uzak, d = Math.max(3, yerler.kiyi), ic = d + 20;   // köy ve mezra noktaları kıyıdan 20 m içeride
    const s0 = (a * a + MEZRA * MEZRA - b * b) / (2 * MEZRA), boy = Math.sqrt(Math.max(0, a * a - ic * ic)), boyM = Math.sqrt(Math.max(0, b * b - ic * ic)), w = acilim(Math.abs(s0), 60, 130);
    const s = s0 * (1 - w) + (s0 < 0 ? -boy : boy) * w, ks = Math.abs(s), ms = Math.min(boyM, Math.abs(s - MEZRA) + 40);
    Y.s = s; Y.kiyi = d; Y.koy = a; Y.agac = Math.hypot(d, Math.max(0, AGAC_BASI - ks), Math.max(0, MEZRA_AGACI - ms)); Y.cakil = Math.hypot(d, Math.max(0, KOY_YARI - ks), Math.max(0, MEZRA_YARI - ms));
    Y.mezra = Math.max(Math.hypot(d, Math.max(0, ms - MEZRA_YARI)), b - MEZRA_YARI - PAY); Y.meydan = Math.max(Math.hypot(d, Math.max(0, ks - KOY_YARI)), a - KOY_YARI - PAY); Y.rihtim = Math.min(Y.meydan, Y.mezra + 20); Y.kir = acilim(Y.mezra, 130, 35); Y.koyde = acilim(Y.meydan, 130, 30); Y.kussuz = acilim(Y.meydan, 85, 22);
    Y.yakin = acilim(Math.min(Y.agac, Y.rihtim), 70, 15);
    // bakış yönü: pan yalnız sağ-solu söyler; ön-arka, mezranın yerinden çözülür (gölden bakınca mezra hep köyün solundadır)
    const s1 = Math.max(-1, Math.min(1, yerler.koy.pan / 0.9)), s2 = Math.max(-1, Math.min(1, yerler.mezra.pan / 0.9)), cd = Math.max(-1, Math.min(1, (a * a + b * b - MEZRA * MEZRA) / (2 * a * b || 1))), sd = Math.sqrt(1 - cd * cd);
    const c = Math.sqrt(1 - s1 * s1), c0 = Number.isFinite(yerler.koy.on) ? yerler.koy.on : sd > 0.12 ? (s1 * cd - s2) / sd : Math.cos(koyAci); koyAci = Math.atan2(s1, c0 < 0 ? -c : c); Y.aci = Y.aciKoy = koyAci - Math.atan2(s, ic);       // aciKoy: köyün önündeki kıyıya dik yön (köyün seslerinin yeri buna göre); aci: en yakın kıyı
    if (Number.isFinite(yer?.kiyiYon?.pan) && Number.isFinite(yer.kiyiYon.on)) Y.aci = Math.atan2(yer.kiyiYon.pan / 0.9, yer.kiyiYon.on);   // en yakın kıyının yönü verildiyse o esastır (karşı kıyılarda da doğru)
  }

  // --- sürekli olanlar ---
  let esen = null;      // sandaldan geçen esinti; ruzgarı olmayan koşulda sesi, ilk kez verildiğinde kurulur (guncelle)
  if (H.ruzgar > 0) D.push(C.ruzgarKur(A, kuru, Math.min(0.44, H.ruzgar), H.ince, () => esen, 1, H.kar ? 0.15 : 0.32));   // kapalı havanın en sert esintisi bile suyun önüne geçmesin
  if (H.yagmur) D.push(C.yagmurKur(A, kuru, 0.075));
  const yaprakGuc = { ilkbahar: 0.8, yaz: 0.8, sonbahar: 1, kis: 0.12 }[kosul.mevsim] * (H.varsayilan ? 0.55 : 0.35 + 1.1 * H.ruzgar) * (H.kar ? 0.3 : 1);
  { const f = C.yaprakKur(A, kuru, kosul.mevsim === 'sonbahar' ? 1 : 0); D.push((s, an) => { const v = acilim(Y.agac, 175, 8); f(s, an, 0.074 * yaprakGuc * v * v * one(Y.agac, 0.25), acilim(Y.agac, 130, 15), Y.aci); }); }
  const bocekKorosu = kosul.mevsim === 'yaz' && !H.yagmur && kosul.hava !== 'sisli' && (kosul.saat === 'gece' || kosul.saat === 'ogle');
  if (bocekKorosu) {
    const gece = kosul.saat === 'gece', t = A.uret(gece ? B.cirCirKorosu(A) : B.agustosKorosu(A)), lp = suzgec('lowpass', 6000, 0.5), g = kazanc(0), y = kazanc(0);
    const kol = [-1, 1].map((p) => { const n = yon(p * 0.4); n.connect(lp); return { p, n, d: A.doku(t, n, { hiz: [0.985, 1.015], boy: [6, 11], gecis: 1.6 }) }; });
    A.zincir(lp, g, kuru); g.connect(y); y.connect(yanki); const es = A.gezgin(0.5, [3, 8]); let e = 0.5;
    D.push((s, an) => {
      for (const x of kol) x.d(s, an); const a = es(s); if (a !== null) e = a; const u = uzaklik(Y.agac + 40, H.bogma), v = acilim(Y.agac, gece ? 270 : 190, 60), genis = acilim(Y.agac, 160, 30);
      g.gain.setTargetAtTime((gece ? 0.034 : 0.036) * u.kazanc * v * (0.7 + 0.5 * e) * one(Y.agac, 0.4), an, 1.2); y.gain.setTargetAtTime(u.yanki, an, 1); lp.frequency.setTargetAtTime(u.kesim, an, 1);
      for (const x of kol) x.n.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, Math.sin(Y.aci) * 0.7 * (1 - 0.7 * genis) + x.p * (0.2 + 0.6 * genis))), an, 0.8);
    });
  }

  // köyün kahvesi, meydanın köşesindeki revak: önündeki mırıltının ve içinden gelen müziğin yeri
  const KAHVE = 15, kahveYeri = () => ({ uz: Math.max(Math.hypot(Y.s - KAHVE, Y.kiyi + 24), Y.koy - PAY), aci: Y.aciKoy - Math.atan2(KAHVE - Y.s, Y.kiyi + 24) });
  const muzik = kiyiMuzigiKur(A, { kosul, H, kuru, yanki, tohum, kaynak: muzikKaynagi });
  // kahvenin önündeki mırıltı: köyün ortasından gelir, yaklaştıkça açılır
  const IZ = insanIzi(kosul);
  if (IZ.kahve > 0.05) {
    const t = A.uret(I.mirilti(A)), lp = suzgec('lowpass', 1500, 0.5), g = kazanc(0), y = kazanc(0), kol = [-1, 1].map((p) => { const n = yon(p * 0.2); n.connect(lp); return { p, n, d: A.doku(t, n, { hiz: [0.97, 1.03], boy: [6, 11], gecis: 1.8 }) }; });
    A.zincir(lp, g, kuru); g.connect(y); y.connect(yanki); const es = A.gezgin(0.6, [4, 9]); let e = 0.6;
    D.push((s, an) => {
      for (const x of kol) x.d(s, an); const a = es(s); if (a !== null) e = a; const { uz, aci } = kahveYeri(), u = uzaklik(uz, H.bogma), v = acilim(Y.meydan, 125, 16);
      g.gain.setTargetAtTime(0.082 * Math.sqrt(IZ.kahve) * u.kazanc * v * (0.65 + 0.35 * e), an, 1.2); y.gain.setTargetAtTime(u.yanki * 1.3, an, 1); lp.frequency.setTargetAtTime(Math.min(2600, u.kesim * 0.32), an, 1);
      for (const x of kol) x.n.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, Math.sin(aci) * 0.75 + x.p * (0.08 + 0.3 * v))), an, 0.8);
    });
  }

  // --- ötenler ve kıyının sesleri ---
  const liste = [...KADRO[kosul.mevsim][kosul.saat]];
  liste.push(['can', 1, kosul.saat === 'gece' ? 0.5 : 1], ['halat', 1, H.kar ? 0.6 : 0.8 + H.ruzgar], ['tasSuyu', 2, 1], ['cakilSuyu', 2, 1]);
  for (const [ad, sayi] of [['fincan', 1], ['ayak', 2], ['cekic', 1], ['kapi', 1]]) if (IZ[TUR[ad].insan] > 0.08) liste.push([ad, sayi, IZ[TUR[ad].insan]]);
  if (kosul.mevsim !== 'kis' && kosul.saat !== 'gece') liste.push(['cingirak', 1, 1]);
  if (kosul.saat !== 'gece') liste.push(['kopek', 1, 0.6, [260, 110]]);   // gündüz köpeği yalnız köyün önünde duyulur
  const serin = kosul.mevsim === 'sonbahar' ? 1 : kosul.mevsim === 'ilkbahar' ? 0.35 : 0, bireyler = []; let kusSira = 0;
  for (const [ad, sayi, sik, gir] of liste) {
    if (susar(kosul, ad)) continue;
    for (let i = 0; i < (H.yagmur && !TUR[ad].dipte ? 1 : sayi); i++) {
      const T = TUR[ad], giris = kazanc(1), lp = suzgec('lowpass', 6000, 0.5), g = kazanc(0), p = yon(0), y = kazanc(0);
      A.zincir(giris, lp, g, p, kuru); g.connect(y); y.connect(yanki);
      bireyler.push({ ad, T, giris, lp, g, p, y, ses: T.kur(A, T.bocek ? serin : undefined), sik, gir: gir || T.gir || (T.yer === 'agac' ? KUS_GIRIS[Math.min(kusSira++, KUS_GIRIS.length - 1)] : null), s: null, ek: T.bocek ? ara(3, 22) : T.zemin ? ara(0, 6) : ara(8, 40), aci: ara(-0.7, 0.7), tepe: ara(180, 420), kalan: 0, nobet: 0, yol: null, biter: 0 });
    }
  }
  const dinlenme = (b) => ara(...b.T.sus) * (b.T.dipte ? 1 : H.seyrek) / b.sik;
  // başlangıç: herkes dinlenmesinin rastgele bir yerindedir (her açılış başka sırayla); yalnız uzaktan duyulabilenlerden biri ilk yarım dakikada ses verir
  for (const b of bireyler) b.kalan = r() * dinlenme(b);
  { const l = bireyler.filter((b) => !b.T.zemin && b.ad !== 'can' && b.ad !== 'kopek' && (!b.gir || b.gir[0] > 400)); if (l.length) { const b = A.sec(l); b.kalan = Math.min(b.kalan, ara(6, 25)); b.ilk = true; } }

  // o sesin kendi yerine kaç metre kaldığı ve ne kadar "içeri girdiği" (0–1)
  const uzagi = (b) => { const t = b.T.yer; return t === 'agac' ? Y.agac : t === 'cakil' ? Y.cakil : t === 'rihtim' ? Y.rihtim : t === 'mezra' ? Y.mezra : t === 'meydan' ? Y.meydan : t === 'koy' ? Y.koy : Y.kiyi; };
  const varlik = (b) => (b.gir ? acilim(uzagi(b), ...b.gir) : 1);
  // yakında halat öne çıkar; mezra kısık kalır. Kuş, su ve yaprak çarpansızdır: birden yükselince neyin sesi olduğu anlaşılmıyor
  const one = (uz, kat) => (1 + kat * acilim(uz, 62, 8)) * (1 - 0.35 * Y.kir);
  // sıklık: açıkta seyrek, yaklaştıkça artar; uçanlar da kıyının yakınında çoğalır, mezranın önünde herkes, köyün önünde bütün kuşlar durulur (adim)
  const tempo = (b) => (b.T.dipte ? 1 : b.gir ? 0.2 + 0.8 * varlik(b) : 0.28 + 0.72 * acilim(Math.min(Y.agac, Y.rihtim), 280, 70)) * (1 + 0.35 * Y.yakin) * (b.T.yer === 'agac' || b.T.yer === 'gok' ? 1 - 0.45 * Y.kir : KOY_KUSU.has(b.ad) ? 1 : b.T.yer === 'koy' ? 1 + 0.4 * Y.koyde : 1);
  // kıyıda bir yer seçer: ağaçtakiler köyün ve mezranın dışında kalır; sandal ilerledikçe kuş yerinde durur, geride kalır
  function yerSec(b) {
    const t = b.T.yer, sag = r() < 0.5 ? -1 : 1;
    if (t === 'agac') { let s = Y.s + sag * (b.T.bocek ? ara(4, 40) : ara(8, 105)); if (Math.abs(s) < AGAC_BASI) s = (Y.s < 0 ? -1 : 1) * (AGAC_BASI + ara(0, 45)); if (Math.abs(s - MEZRA) < MEZRA_AGACI) s = MEZRA + (s < MEZRA ? -1 : 1) * (MEZRA_AGACI + ara(0, 25)); b.s = s; }
    else if (t === 'cakil') b.s = Y.s + sag * ara(2, 22);
    else if (t === 'rihtim') b.s = Y.mezra < Math.max(0, Math.abs(Y.s) - KOY_YARI) ? MEZRA + ara(-MEZRA_YARI, MEZRA_YARI) : Math.max(-KOY_YARI, Math.min(KOY_YARI, Y.s + sag * ara(3, 32)));
    else if (t === 'mezra') b.s = MEZRA + ara(-45, 45);
    else if (t === 'meydan') b.s = b.ad === 'fincan' ? ara(-10, 40) : Math.max(-KOY_YARI, Math.min(KOY_YARI, Y.s + sag * ara(4, 55)));
    else b.s = ara(-80, 80);
  }
  const SINIR = { agac: 125, cakil: 34, rihtim: 45, meydan: 70 };
  function yerlestir(b, an, hemen) {
    const T = b.T; let uz, aci;
    if (b.ucus) { uz = b.ucus.uzak; aci = Math.atan2(b.ucus.pan / 0.9, b.ucus.on); }            // görünen kuş: ses, kuşun o anki yerinden
    else if (T.yer === 'gok') { const Q = b.yol; if (!Q) return; const t = an - Q.an, x = Q.x + Q.vx * t, z = Q.z + Q.vz * t; uz = Math.hypot(x, z, 25); aci = Math.atan2(x, z) + koyAci; }
    else if (T.yer === 'uzak') { uz = Y.kiyi + b.tepe; aci = Y.aci + b.aci; }
    else if (T.arkada) { uz = Math.max(420, Y.koy + T.arkada * 0.7); aci = koyAci + b.aci * 0.4; }
    else {
      if (b.s === null || (hemen && b.nobet === 0 && SINIR[T.yer] && (T.yurur || Math.abs(b.s - Y.s) > SINIR[T.yer]))) { yerSec(b); b.t0 = an; b.v0 = T.yurur ? (r() < 0.5 ? -1 : 1) * ara(1.1, 1.5) : 0; }
      const boy = b.s + (b.v0 || 0) * (an - (b.t0 || 0)) - Y.s, en = T.yer === 'meydan' ? Y.kiyi + 5 + b.ek * 2 : T.zemin && T.yer !== 'mezra' ? Y.kiyi * 0.95 + b.ek : Y.kiyi + b.ek + (T.yer === 'koy' ? 12 : 0); uz = Math.hypot(boy, en); aci = (T.yer === 'koy' || T.yer === 'meydan' ? Y.aciKoy : Y.aci) - Math.atan2(boy, en);
    }
    const u = uzaklik(uz, H.bogma), v = varlik(b), arka = Math.cos(aci) < 0 ? 0.85 : 1, tau = hemen ? 0.02 : 0.3; b.v = v;
    b.g.gain.setTargetAtTime(u.kazanc * v * (T.yer === 'gok' ? 1 - 0.35 * Y.kussuz : T.yer === 'uzak' || T.arkada || T.insan ? 1 : KOY_KUSU.has(b.ad) ? 1 - 0.35 * Y.kussuz : T.yer === 'koy' ? 1 + 0.8 * Y.koyde : one(uzagi(b), T.bocek ? 0.3 : T.dipte ? 0 : T.zemin ? 0.8 : 0)), an, tau); b.lp.frequency.setTargetAtTime(u.kesim * arka, an, tau); b.p.pan.setTargetAtTime(Math.sin(aci) * 0.85, an, tau); b.y.gain.setTargetAtTime(u.yanki, an, tau);
  }
  // uçarak geçen kuşun yolu: sandalın çevresinde rastgele bir doğru
  function yolCiz(b, an) { const a = ara(0, Math.PI * 2), m = ara(...(b.T.uzakUc || [45, 130])), h = ara(5, 10), yan = r() < 0.5 ? 1 : -1, bas = -ara(10, 60); b.yol = { an, x: Math.cos(a) * m - Math.sin(a) * bas * yan, z: Math.sin(a) * m + Math.cos(a) * bas * yan, vx: -Math.sin(a) * h * yan, vz: Math.cos(a) * h * yan }; }

  // aynı anda en çok bu kadar kuş ya da köpek öter; ötekiler sırasını bekler. Açıkta tek ses, kıyıda bir fazlası.
  const enCok = kosul.mevsim === 'ilkbahar' && kosul.saat === 'sabah' && kosul.hava === 'acik' ? 3 : kosul.mevsim === 'kis' || H.yagmur ? 1 : 2, sinir = () => (Math.min(Y.agac, Y.rihtim) > 170 ? 1 : H.varsayilan && Y.yakin < 0.2 ? 1 : enCok); let otenler = [];
  const KUS = (b) => (b.T.yer === 'agac' && !b.T.bocek) || b.T.yer === 'gok' || KOY_KUSU.has(b.ad), sayac = {}; let tik = 1;
  function adim(b, an) {
    const T = b.T;
    if (b.ucus && b.nobet === 0 && !(b.ucus.ucuyor && b.ucus.uzak < 115)) { b.istek = false; return; }      // sırası gelene kadar kuş uzaklaştı: sessiz geçer
    if (T.yer === 'gok' && !b.ucus && b.nobet === 0) yolCiz(b, an);
    yerlestir(b, an, true);
    if (KUS(b) && r() < 0.85 * Y.kussuz) { b.nobet = 0; b.istek = false; b.kalan = dinlenme(b); return; }   // köyün önünde kuşların çoğu susar, başlamış dizi de yarıda kalır
    if (b.v < 0.015) { b.nobet = 0; b.kalan = ara(1.5, 5); return; }
    if (b.ad === 'can') { const m = muzik?.kalan(an); if (m) { b.kalan = m + ara(1, 3); return; } }   // çan, kahvedeki parçanın üstüne çalmaz; bitince çalar
    if (!T.zemin && !(T.dizi && b.nobet > 0)) { otenler = otenler.filter((x) => x > an); if (otenler.length >= sinir()) { b.kalan = b.ucus ? ara(0.4, 1.2) : ara(1.5, 4.5); return; } }
    b.istek = false;
    if (b.nobet === 0) { b.nobet = Math.max(1, Math.round(A.tam(...T.nobet) * (H.yagmur && !T.zemin ? 0.55 : 1) * (T.dipte ? 1 : 0.55 + 0.45 * b.v))); b.sira = 0; b.gur = ara(0.8, 1.08); }
    const s = b.ses.ot(an + 0.06, T.guc * b.gur * (T.dizi ? 1 : ara(0.9, 1)), b.giris, b.sira++); if (!T.zemin) otenler.push(an + s + (T.dizi && b.nobet > 1 ? T.ara[1] : 0));
    if (b.ad === 'can') muzik?.ertele(an + s - 4);   // s, son vuruştan sonraki sönümü de sayar: parça son vuruştan üç saniye kadar sonra başlar
    b.nobet--; b.ilk = false; b.biter = an + s + 2.5; sayac[b.ad] = (sayac[b.ad] || 0) + 1;
    b.kalan = s + (b.nobet > 0 ? ara(...T.ara) : dinlenme(b));
  }
  // görünen kuşlar (kuslar.js; yer.kuslar): ne zaman öteceklerine uçuş karar verir, kendi sayaçları işlemez
  function ucuslar(l, an) {
    for (const b of bireyler) {
      const u = l[b.ad]; if (!u) continue;
      if (!b.ucus) { b.cagri = u.cagri; if (b.ilk) { b.ilk = false; const a = bireyler.filter((x) => !l[x.ad] && !x.T.zemin && x.ad !== 'can' && x.ad !== 'kopek' && (!x.gir || x.gir[0] > 400)); if (a.length) { const c = A.sec(a); c.kalan = Math.min(c.kalan, b.kalan); c.ilk = true; } } }   // açılışın ilk sesi, sayacı işleyen bir kuşa devredilir
      b.ucus = u; if (b.nobet > 0 && an > b.biter) b.nobet = 0;      // ses kapalıyken yarım kalan dizi: kuş çoktan gitti, açılınca sürmez
      if (u.cagri !== b.cagri) { b.cagri = u.cagri; if (b.nobet === 0) { b.istek = true; b.kalan = 0; } }
    }
  }
  yerCoz(null);
  return {
    H, Y, bireyler, sayac, varlik, canli: A.canli, muzik,
    guncelle(sure, an, yer) {
      tik += sure; A.calis(an); if (yer?.kuslar) ucuslar(yer.kuslar, an);
      if (Number.isFinite(yer?.esinti)) { if (esen === null && !(H.ruzgar > 0)) D.push(C.ruzgarKur(A, kuru, 0.40, 0, () => esen, 0)); esen = yer.esinti; }
      if (tik > 0.12) { tik = 0; yerCoz(yer); for (const b of bireyler) if (b.biter > an) yerlestir(b, an, false); }
      for (const d of D) d(sure, an);
      // kıyıda çalan bestelerin yerleri: kahve buradan, ötekiler kıyıdaki gerçek noktalarından (ana.js → sesYeri)
      muzik?.guncelle(sure, an, (ad) => (ad === 'kahve' ? [kahveYeri()] : yer?.muzik?.[ad]?.map((n) => ({ uz: n.uzak, aci: Math.atan2(n.pan / 0.9, n.on) })) || null), yer?.radyo);
      // dinlenme, yere göre hızlanıp yavaşlar; ötüşün kendi arası değişmez
      let is = 0; for (const b of bireyler) { if (b.ucus && b.nobet === 0 && !b.istek) continue; b.kalan -= sure * (b.nobet > 0 || b.ilk || b.istek || b.biter - 2.5 > an ? 1 : tempo(b)); if (b.kalan <= 0 && !is++) adim(b, an); }   // bir karede en çok bir ses başlar
    },
  };
}
