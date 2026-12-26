// Koşullar: gölün mevsimi, günün saati ve hava. Göle girmeden seçilir; görüntü (hava.js, arazi.js …) ile sesler (ses.js) aynı nesneyi okur.
// Bu dosya ortak sözleşmedir: adları değiştiren, öteki tarafı da değiştirmelidir (PLAN.md).
export const MEVSIM = ['ilkbahar', 'yaz', 'sonbahar', 'kis'];
export const SAAT = ['sabah', 'ogle', 'aksamustu', 'gece'];
export const HAVA = ['acik', 'bulutlu', 'sisli', 'yagisli'];
export const VARSAYILAN = Object.freeze({ mevsim: 'yaz', saat: 'aksamustu', hava: 'acik' });   // bugünkü sahne

// adresten okur: ?mevsim=kis&saat=gece&hava=yagisli (bilinmeyen değer varsayılana döner)
export function kosulOku(P, taban = VARSAYILAN) {
  const sec = (ad, liste) => (liste.includes(P.get(ad)) ? P.get(ad) : taban[ad]);
  return { mevsim: sec('mevsim', MEVSIM), saat: sec('saat', SAAT), hava: sec('hava', HAVA) };
}
// yağışlı havada ne yağar: kışın kar, öteki mevsimlerde yağmur
export const yagis = (k) => (k.hava !== 'yagisli' ? null : k.mevsim === 'kis' ? 'kar' : 'yagmur');
