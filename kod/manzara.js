// Koşuldan (mevsim, saat, hava) görüntünün ayarlarına: hangi gök, ışığın yönü ve gücü, pozlama, pus, suyun rengi.
// Sahne seçimden sonra bir kez kurulur; değerler çalışırken değişmez. Varsayılan koşulda (yaz, akşamüstü, açık) her
// ayar boştur (null): modüller o zaman bugünkü sahneyi, bugünkü gölgelendirici metniyle kurar.
import { yagis } from './kosul.js';

const DERECE = Math.PI / 180;

// Gerçek gökyüzü fotoğrafları: varliklar/liste.json → goklar sırası. Yalnız seçilen koşulunki yüklenir.
const GOK = { aksamustu: 0, kis: 1, sabah: 2, ogle: 3, kapali: 4, sis: 5 };
function gercekGok(M, { mevsim, saat, hava, kis }) {
  const kar = M.yagis === 'kar', yag = hava === 'yagisli';
  if (hava === 'acik') {
    if (saat === 'sabah') Object.assign(M, { gok: GOK.sabah, boya: null, renk: renkDonusumu(0.90, [0.98, 1.0, 1.04]), gunesRenk: [1.0, 0.66, 0.42], isikAcisi: 152 * DERECE, gunesYuk: 9, guc: kis ? 3.0 : 3.4, poz: kis ? 0.40 : 0.58 });
    else if (saat === 'ogle' && !kis) Object.assign(M, { gok: GOK.ogle, boya: null, renk: renkDonusumu(0.92, [0.95, 1.02, 1.0]), isikAcisi: 163 * DERECE, gunesYuk: 0, guc: 6.4, poz: 0.42 });
  } else if (hava === 'sisli') {
    // sabah ve akşamüstü sisin içinden güneş süzülür: gök kodla boyanır (yukarıdaki boya), altındaki doku bu fotoğraftan; öğlen fotoğrafın kendisi
    M.gok = GOK.sis;
    if (saat === 'ogle') Object.assign(M, { boya: null, renk: renkDonusumu(0.85, [1.0, 1.0, 1.0]), bulan: 0.24 });
  } else Object.assign(M, { gok: GOK.kapali, boya: null, renk: renkDonusumu(0.85, { sabah: [0.90, 0.99, 1.15], ogle: [1.0, 1.0, 1.02], aksamustu: [1.06, 1.0, 0.92] }[saat]), isikAcisi: null, bulan: kar ? 0.24 : yag ? 0.12 : 0, poz: M.poz * 1.28 });
}

// --- renk dönüşümü: gök fotoğrafı ile ondan ölçülen bütün ışık aynı 3×3 dönüşümden geçer (doğrusal olduğu için ortalamalar da doğru kalır) ---
const PAY = [0.2126, 0.7152, 0.0722];
// doygunluk (1: olduğu gibi, 0: gri) ve kanal başına kazanç; satır satır
export function renkDonusumu(doygunluk, [r, g, b], kazanc = 1) {
  const k = [r, g, b], m = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) m.push(kazanc * k[i] * ((1 - doygunluk) * PAY[j] + (i === j ? doygunluk : 0)));
  return m;
}

// foto: false verilirse yeni fotoğraflar yerine kodla boyanan gökler kullanılır (karşılaştırmak için: ?gokboya=1)
export function manzaraKur(kosul, { foto = true } = {}) {
  const { mevsim, saat, hava } = kosul, kis = mevsim === 'kis', gece = saat === 'gece';
  const M = {
    kosul, yagis: yagis(kosul),
    kar: kis,                      // yer, çatı, rıhtım, ağaç karlı; dallar çıplak
    gece,                          // pencere ve lambalar yanar, gökte ay ve yıldız
    gok: 0,                        // varliklar/liste.json → goklar sırası; 'gece' kodla çizilen gece göğü
    geceFoto: 0,                   // gece göğünün bulutları hangi fotoğraftan
    renk: null,                    // fotoğrafın renk dönüşümü
    boya: null,                    // gök kodla boyanacaksa renkleri (gunduzgok.js); null: fotoğrafın kendisi
    kapali: false,                 // güneş ve ay görünmüyor
    isikAcisi: null,               // ışığın (güneş ya da ay) göl çerçevesindeki yön açısı; null: batı kolunun ucu (arazi.js KOL_ACISI)
    gunesYuk: 8,                   // aydınlatmada en düşük güneş yüksekliği (derece)
    guc: 4.0,                      // güneşin göğe oranı
    gunesRenk: null,               // ışığın rengi; null: fotoğraftaki güneşten ölçülür
    bulan: 0,                      // göğün alt bölümünde pusun rengine karıştığı yükseklik (sin): sis ve yağış
    poz: 0.62,                     // göğün ortalama parlaklığının ekrandaki yeri
    pus: null,                     // { yogun, sonme }: göl düzeyinde yoğunluk ve yükseklikle sönme; null: hava.js'teki değer
    suRenk: null,                  // derin suyun rengi
  };
  if (kosul.mevsim === 'yaz' && saat === 'aksamustu' && hava === 'acik') return M;

  // --- saat ---
  if (gece) {
    M.gok = 'gece';
    M.isikAcisi = -21 * DERECE;    // ay açık suyun üstünde: başlangıç bakışında solda, ışık yolu sandala uzanır; köyün önü gölgede, pencereler parlar
    M.ayYuk = 21 * DERECE; M.ayRenk = [0.80, 0.90, 1.0]; M.ayKapali = { acik: 0, bulutlu: 0.70, sisli: 0.93, yagisli: 1 }[hava];
    M.gunesYuk = 0; M.guc = 3.2; M.poz = 0.073; M.lamba = 1.0;
  } else if (saat === 'ogle') {    // öğle: eldeki fotoğraflar akşam göğüdür; bulutları kullanılır, renk ve güneş yenidir (gunduzgok.js)
    M.isikAcisi = 163 * DERECE; M.gunesYuk = mevsim === 'yaz' ? 56 : 43; M.guc = 6.4; M.poz = 0.40;      // güneş köyün cephesine yandan vurur: saçak ve panjur gölgeleri düşer
    M.boya = { tepe: [0.17, 0.41, 0.94], ufuk: [0.80, 1.02, 1.24], bulut: [2.7, 2.7, 2.65], golge: [1.05, 1.16, 1.32], hale: [1.5, 1.42, 1.28], disk: 60, gunes: [1.0, 0.955, 0.88] };
  } else if (saat === 'sabah') { M.isikAcisi = 152 * DERECE; M.gunesYuk = 10; M.renk = renkDonusumu(0.86, [1.0, 0.99, 1.06]); M.guc = 3.8; }

  // --- kış: alçak ve soğuk ışık; karın parlaklığı pozlamayı kısar ---
  if (kis && !gece) {
    M.gok = saat === 'aksamustu' ? 0 : 1; M.boya = null; if (saat === 'ogle') M.isikAcisi = null;                 // akşamüstü: güneşi alçak ve ılık olan gök (öğleden ayrılsın)
    M.renk = saat === 'aksamustu' ? renkDonusumu(0.88, [0.98, 0.99, 1.07]) : renkDonusumu(0.74, [0.90, 0.99, 1.14]);
    M.gunesYuk = saat === 'ogle' ? 19 : 9; M.guc = saat === 'ogle' ? 3.4 : 3.2; M.poz = 0.385;
    M.suRenk = [0.013, 0.043, 0.052];
  }
  if (kis && gece) { M.poz = 0.090; M.suRenk = [0.012, 0.040, 0.052]; }

  // --- hava ---
  // Bulutlu, sisli ve yağışlı gökte güneş görünmez: gök kodla boyanır (kapali: 1), ışık yukarıdan ve yumuşak gelir, suda parıltı olmaz.
  if (hava !== 'acik') {
    M.kapali = true;
    const yag = hava === 'yagisli', sis = hava === 'sisli', kar = M.yagis === 'kar';
    M.pus = sis ? { yogun: 3.7e-3, sonme: 1 / 190 } : kar ? { yogun: 1.7e-3, sonme: 1 / 900 } : yag ? { yogun: 8.0e-4, sonme: 1 / 1000 } : { yogun: 2.4e-4, sonme: 1 / 1400 };
    if (gece) { M.guc *= sis ? 0.14 : yag ? 0.08 : 0.30; M.poz *= sis ? 0.98 : yag ? 1.12 : 1.08; }
    else {
      M.gok = 1; M.renk = null; M.isikAcisi = saat === 'sabah' ? 152 * DERECE : saat === 'ogle' ? -150 * DERECE : null;
      if (sis && saat === 'sabah') M.isikAcisi = 41 * DERECE;      // sabah güneşi sisin arkasında, köyün sağında: soluk bir yuvarlak ve ılık bir ışıma
      M.gunesYuk = saat === 'ogle' ? 56 : sis ? (saat === 'sabah' ? 23 : 17) : 34; M.guc = sis ? 0.60 : yag ? 0.30 : 0.55;
      const R = { sabah: { tepe: [0.56, 0.68, 0.90], ufuk: [0.98, 1.04, 1.18], hale: [0.62, 0.50, 0.40] }, ogle: { tepe: [0.80, 0.87, 0.95], ufuk: [1.10, 1.14, 1.18], hale: [0.34, 0.33, 0.31] }, aksamustu: { tepe: [0.60, 0.62, 0.74], ufuk: [1.16, 1.04, 0.94], hale: [1.10, 0.74, 0.46] } }[saat];
      const S = { sabah: { tepe: [0.78, 0.86, 0.98], ufuk: [1.02, 0.99, 0.97], hale: [2.0, 1.36, 0.76], disk: 0.9 }, ogle: { tepe: [0.96, 1.00, 1.05], ufuk: [1.02, 1.04, 1.07], hale: [0.50, 0.48, 0.44] }, aksamustu: { tepe: [0.78, 0.82, 0.92], ufuk: [1.05, 0.98, 0.94], hale: [1.7, 1.02, 0.54], disk: 0.9 } }[saat];
      M.boya = { ...(sis ? S : R), kapali: 1, bulan: sis ? 0.24 : kar ? 0.24 : yag ? 0.10 : 0, doku: sis ? 0.22 : yag ? 0.85 : 0.92, gunes: [1.0, 0.975, 0.94] };
      M.poz = { sabah: 0.46, ogle: 0.55, aksamustu: 0.42 }[saat] * (yag ? 0.98 : sis ? 1.10 : 1) * (kis ? 0.86 : 1);
    }
    if (yag && !kar) M.suRenk = [0.018, 0.050, 0.050];
  }
  if (foto && gece && (hava === 'bulutlu' || hava === 'yagisli')) M.geceFoto = GOK.kapali;
  if (foto && gece && hava === 'sisli') M.geceFoto = GOK.sis;
  if (foto && !gece) gercekGok(M, { mevsim, saat, hava, kis });
  return M;
}
