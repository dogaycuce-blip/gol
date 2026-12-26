// Balık halkaları: kürekler bırakılıp sandal ağırlaşınca yakında bir balık suyu kabartır. Yalnız NE ZAMAN ve NEREDE burada;
// halkayı iz.js çizer, sesi ses.js verir. three.js kullanmaz, tarayıcısız sınanır: sinama/balik-sina.mjs
export const BALIK = {
  bekle: 8,                  // son vuruştan sonra en az bu kadar sessizlik (sn)
  enHiz: 0.9,                // sandal suyun üstünde bundan hızlı süzülürken çıkmaz (m/sn)
  ilk: [1, 5],               // koşullar oluşunca ilk balığa kadar (sn)
  ara: [20, 60],             // sonrakiler arasında (sn); saatin çarpanıyla uzar
  saat: { sabah: 1, aksamustu: 1, ogle: 1.5, gece: 2 },
  govdeye: [2.0, 3.4],       // bordadan uzaklık (m): halka sandala varacak kadar yakın, içine çıkmayacak kadar uzak
  yandan: 1.6,               // sandalın orta çizgisine en az bu kadar yandan: tam önde baş tahtası suyu örter
  kiyidan: 2,                // kıyıya, rıhtıma, iskeleye, bağlı teknelere en az bu kadar uzak (m)
  onGoru: 3,                 // halka sandala varana kadar geçen süre: sandal süzülüyorsa oraya göre yer seçilir (sn)
};
const BURUN = -2.2, KIC = 1.4, YARIM = 0.7;      // gövdenin sandal eksenindeki kaba sınırı

// sandal eksenindeki bir noktanın gövdeye uzaklığı
export const govdeyeUzak = (xb, zb) => Math.hypot(Math.max(0, Math.abs(xb) - YARIM), Math.max(0, BURUN - zb, zb - KIC));

// kiyi(x, z): hareket.js'in kıyı işlevi (artı değer kara). r: rastgele sayı kaynağı
export function balikKur({ kosul, kiyi = null, hizCarpani = 1, r = Math.random } = {}) {
  const A = BALIK, yok = kosul.mevsim === 'kis', kat = A.saat[kosul.saat] || 1, arada = ([a, b]) => a + r() * (b - a);
  let sakindi = false, sonraki = 0, son = -1e9;

  // Yer: çoğu kez bakılan yönde. bakis: dünyadaki bakış yönü (hareket.js'in `az`ı gibi). Uygun yer yoksa null.
  function yer(d, bakis) {
    const c = Math.cos(d.az), s = Math.sin(d.az), yol = d.v * hizCarpani * A.onGoru, mx = d.x + s * yol, mz = d.z - c * yol;
    for (let i = 0; i < 60; i++) {
      const az = r() < 0.8 ? bakis + (r() - 0.5) * 1.2 : r() * Math.PI * 2, uz = 2.5 + r() * 3.2;
      const dx = Math.sin(az) * uz, dz = -Math.cos(az) * uz, xb = c * dx + s * dz, zb = -s * dx + c * dz, g = govdeyeUzak(xb, zb);
      if (Math.abs(xb) < A.yandan || g < A.govdeye[0] || g > A.govdeye[1]) continue;
      const x = mx + dx, z = mz + dz;
      // sandalın şimdiki yerine de değmesin
      const ex = x - d.x, ez = z - d.z; if (govdeyeUzak(c * ex + s * ez, -s * ex + c * ez) < 1.2) continue;
      if (kiyi && kiyi(x, z) > -A.kiyidan) continue;
      return { x, z };
    }
    return null;
  }

  // Her karede çağrılır; balık çıkacaksa { tur, x, z, guc } döner, yoksa null.
  function guncelle(d, bakis) {
    if (yok) return null;
    const sakin = d.vurus.sayi > 0 && !d.vurus.etkin && d.bos >= A.bekle && Math.abs(d.v) * hizCarpani < A.enHiz;
    if (!sakin) { sakindi = false; return null; }
    if (!sakindi) { sakindi = true; sonraki = Math.max(d.zaman + arada(A.ilk), son + A.ara[0] * kat); }
    if (d.zaman < sonraki) return null;
    const y = yer(d, bakis);
    if (!y) { sonraki = d.zaman + 3; return null; }           // burada açık su yok: birazdan yine bakılır
    son = d.zaman; sonraki = d.zaman + arada(A.ara) * kat;
    return { tur: 'balik', ...y, guc: 0.75 + r() * 0.4 };
  }
  return { guncelle, yer };
}
