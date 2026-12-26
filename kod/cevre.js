// Seçilen koşulun, sahneyi kuran modüllerin hepsinin baktığı küçük özeti. ana.js, hiçbir şey kurulmadan önce doldurur.
// Varsayılanda hepsi boştur: modüller bugünkü metin ve renklerle kurar. (Kar: kar.js → kar.acik, gece: isiklar.js → gece.acik)
export const cevre = {
  mevsim: 'yaz',
  islak: false,      // yağmur: ahşap, taş, sıva ıslak
  yagis: null,       // 'yagmur' | 'kar'
  sis: false,
  bulut: false,      // gezen bulut gölgesi (bulut.js)
  suIsigi: false,    // sudan seken güneş (suisigi.js)
  alcakSis: null,    // suyun üstünde yatan sis (hava.js): 'sade' | 'tam'
};
