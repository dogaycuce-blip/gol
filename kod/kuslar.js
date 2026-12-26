// Gökten geçen martı ve karga: kim, ne zaman, hangi yoldan. Görüntü (kus.js) da ses (ortam.js) da yolu buradan okur; böylece sesi
// duyulan kuş gerçekten oradadır, ses kapalıyken de geçer. three.js kullanmaz, tarayıcısız sınanır: sinama/kuslar-sina.mjs
import { TUR, havaDurumu, gokKuslari } from './ortam.js';

export const UCUS = {
  yakin: [35, 70],        // yolun sandala en yakın yeri (yatayda, m)
  yuksek: [9, 30],        // suyun üstünden yükseklik (m)
  boy: 190,               // en yakın yerin iki yanında bu kadar uçar: uzakta küçücük belirir, uzakta erir (m)
  hiz: { marti: [8, 10.5], karga: [9, 11] },
  ilk: [14, 34],          // oyunun ilk kuşu (sn)
  sessiz: 0.3,            // bu kadarı hiç ses çıkarmadan geçer (ilki hep öter)
  pay: 21,                // karanın üstünden geçerken zeminden en az bu kadar yukarıda: ağaca, eve girmez (m)
};
export const GORULEN = ['marti', 'karga'];

// zemin(x, z): yerin yüksekliği (suda eksi). kiyiya(x, z): kıyıya uzaklık (m). r: rastgele sayı kaynağı
export function kuslarKur({ kosul, zemin = () => -5, kiyiya = () => 280, r = Math.random } = {}) {
  const A = UCUS, ara = (a, b) => a + r() * (b - a), seyrek = havaDurumu(kosul).seyrek;
  const bireyler = gokKuslari(kosul).filter((k) => GORULEN.includes(k.ad)).map(({ ad, sik }) => ({ ad, sik, ucuyor: false, cagri: 0, x: 0, y: 0, z: 0, az: 0, yat: 0, belir: 0, t: 0, yol: null, kalan: ara(...TUR[ad].sus) * seyrek / sik * r() }));
  // ilk kuş erken gelir ki oyuncu göğe bakmayı öğrensin; ötekiler sırasını bekler
  if (bireyler.length) { const b = bireyler[Math.floor(r() * bireyler.length)]; for (const x of bireyler) x.kalan = Math.max(x.kalan, A.ilk[1] + 30); b.kalan = ara(...A.ilk); b.ilk = true; }

  const nokta = (Y, u) => { const k = 7 * Math.sin(u / 62 + Y.faz); return { x: Y.x + Y.ix * u + Y.iz * k, z: Y.z + Y.iz * u - Y.ix * k }; };      // hafif kıvrılan bir doğru
  // sandalın çevresinden geçen, karaya ve ağaca değmeyen bir yol; bulunamazsa null
  function yolBul(d, bakis, ad) {
    const hiz = ara(...A.hiz[ad]);
    for (let i = 0; i < 8; i++) {
      const a = r() < 0.7 ? bakis + (r() - 0.5) * 2.4 : r() * Math.PI * 2, m = ara(...A.yakin), yan = r() < 0.5 ? 1 : -1, yuk = ara(...A.yuksek), sin = Math.sin(a), cos = -Math.cos(a), sure = A.boy / hiz;
      const mx = d.x + (d.vx || 0) * sure * 0.5, mz = d.z + (d.vz || 0) * sure * 0.5, Y = { x: mx + sin * m, z: mz + cos * m, ix: -cos * yan, iz: sin * yan, faz: ara(0, 6.28), yuk, hiz };
      let olur = true; for (let u = -A.boy; u <= A.boy && olur; u += 4) { const p = nokta(Y, u), h = zemin(p.x, p.z); if (h > -0.3 && yuk < h + A.pay) olur = false; }
      // kürek sürerse de fazla yaklaşmasın
      for (let u = -A.boy; u <= A.boy && olur; u += 6) { const p = nokta(Y, u), s = (u + A.boy) / hiz; if (Math.hypot(p.x - d.x - (d.vx || 0) * s, p.z - d.z - (d.vz || 0) * s) < A.yakin[0] - 2) olur = false; }
      if (olur) return Y;
    }
    return null;
  }

  // d: { x, z, vx, vz } sandalın dünyadaki yeri ve hızı; bakis: bakılan yön (hareket.js'in `az`ı gibi)
  function guncelle(sure, d, bakis) {
    const k = kiyiya(d.x, d.z), tempo = 0.6 + 0.4 * Math.min(1, Math.max(0, (280 - k) / 210));      // kıyıya yaklaştıkça sıklaşır
    for (const b of bireyler) {
      if (!b.ucuyor) {
        b.kalan -= sure * (b.ilk ? 1 : tempo); if (b.kalan > 0) continue;
        if (bireyler.some((x) => x.ucuyor)) { b.kalan = ara(4, 12); continue; }                    // gökte tek kuş
        const y = yolBul(d, bakis, b.ad); if (!y) { b.kalan = 0.4; continue; }      // az deneme, sık yineleme: arama tek karede yığılmasın
        Object.assign(b, { ucuyor: true, yol: y, t: 0, an: b.ilk || r() > A.sessiz ? A.boy / y.hiz + ara(-4, 1.5) : null, ilk: false });
      }
      b.t += sure; const Y = b.yol, u = -A.boy + Y.hiz * b.t;
      if (u >= A.boy) { b.ucuyor = false; b.kalan = ara(...TUR[b.ad].sus) * seyrek / b.sik; continue; }
      const p = nokta(Y, u), q = nokta(Y, u + 1), kiv = 7 / 62 * Math.sin(u / 62 + Y.faz);
      b.x = p.x; b.z = p.z; b.y = Y.yuk + 0.7 * Math.sin(b.t * 0.45 + Y.faz); b.az = Math.atan2(q.x - p.x, -(q.z - p.z)); b.yat = -kiv * 1.6;
      b.belir = Math.min(1, (u + A.boy) / 14, (A.boy - u) / 14);
      if (b.an !== null && b.t >= b.an) { b.an = null; b.cagri++; }                                  // ses şimdi, kuşun olduğu yerden
    }
  }
  return { bireyler, guncelle, yolBul };
}
