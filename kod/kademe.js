// Görüntü kademeleri: Sade (zayıf kart), Dolu (onaylı görüntü), Tam (Dolu + ileride gelecek ağır ekler; bugün Dolu ile aynı).
// Çözünürlük bundan ayrıdır (ana.js → kaliteSec). Oyunun anlamı ve sesi hiçbir kademede değişmez. three.js kullanmaz: sinama/kademe-sina.mjs
export const KADEME = {
  sade: { yumusatma: false, ayna: 0.4, yagis: 0.5, ek: false },
  dolu: { yumusatma: true, ayna: null, yagis: 1, ek: false },        // ayna null: çözünürlükle birlikte seçilen bugünkü oran
  tam: { yumusatma: true, ayna: null, yagis: 1, ek: true },          // ek: ağır eklerin yükleneceği yer
};
export const SECENEK = ['kendi', 'sade', 'dolu', 'tam'];              // seçim ekranındaki sıra; kendi: Kendiliğinden
const SECIM = 'gol-goruntu', KAYIT = 'gol-kademe';

const oku = (d, ad) => { try { return JSON.parse(d.getItem(ad)); } catch { return null; } };
const yaz = (d, ad, v) => { try { d.setItem(ad, JSON.stringify(v)); } catch { /* depo kapalıysa hatırlanmaz */ } };
let elde = null;      // depo kapalıysa tercih bu ziyaret boyunca burada durur
export const secileniOku = (d) => { const v = d ? oku(d, SECIM) : elde; return SECENEK.includes(v) ? v : 'kendi'; };
export const secileniYaz = (d, v) => { if (!d) elde = v; else yaz(d, SECIM, v); };

// bu kart için saklanan ölçüm: { kart, kademe, aday, iyi: { 'kademe|yer': ölçek } } (yer: hedef kare, pencere, koşul); kart değiştiyse yok sayılır
export function kayitOku(d, kart) { const v = oku(d, KAYIT); return v && v.kart === kart && KADEME[v.kademe] ? { iyi: {}, aday: null, ...v } : { kart, kademe: 'dolu', aday: null, iyi: {} }; }
export const kademeSec = (secilen, kayit) => (KADEME[secilen] ? secilen : kayit.kademe);

// Ölçümden sonraki girişin kademesi. sigan(k): çizim süresi k katına çıksaydı 30 karede (o60: 60 karede) sığacak çözünürlük oranı.
// Dolu, 30 karede ekranın %70'ini tutturamıyorsa Sade; Sade'de iki katı yük bile rahat sığıyorsa Dolu; 60 karede payı bolsa Tam.
export function oneri(simdi, sigan30, sigan60) {
  if (simdi === 'sade') return sigan30(1.7) >= 0.85 ? 'dolu' : 'sade';
  if (sigan30(1) < 0.7) return 'sade';
  return sigan60(1.7) >= 1 ? 'tam' : 'dolu';
}
// Tek bir ölçüm kademeyi değiştirmez: makine o an meşgul olabilir. Aynı öneri art arda iki girişte gelirse geçilir; dağınık ölçüm sayılmaz.
export function kayitGuncelle(d, kayit, simdi, yeni, { guvenli, yer, olcek }) {
  const k = { ...kayit, iyi: { ...kayit.iyi } };
  if (guvenli) {
    if (yeni === k.kademe) k.aday = null; else if (k.aday === yeni) { k.kademe = yeni; k.aday = null; } else k.aday = yeni;
  }
  const ad = simdi + '|' + yer; k.iyi[ad] = Math.max(k.iyi[ad] || 0, olcek);
  const l = Object.keys(k.iyi); if (l.length > 24) delete k.iyi[l[0]];
  yaz(d, KAYIT, k); return k;
}

// Çalışırken çözünürlük: yavaşlayınca iner (ana.js), kart işini erken bitiriyorsa yavaşça geri çıkar; açılışta uygun görülenin üstüne çıkmaz.
// bitti(erken): örneklenen karelerde kart işini payla bitirdi mi. Dönen değer yeni ölçek ya da null.
export function geriCikis() {
  const PENCERE = 60, DENEME = 20000; let erken = 0, sayi = 0, denendi = -1e9, yasak = false;
  return {
    bitti(oldu, olcek, tavan, an = 0) {
      if (yasak || olcek >= tavan) { erken = sayi = 0; return null; }
      sayi++; if (oldu) erken++; if (sayi < PENCERE) return null;
      const iyi = erken / sayi >= 0.95; erken = sayi = 0; if (!iyi) return null;
      denendi = an; return Math.min(tavan, Math.round((olcek + 0.05) * 20) / 20);
    },
    // yavaşladığı için inildi: son yirmi saniyede çıkılan basamak tutmadıysa bu oturumda bir daha denenmez
    indi(an = 0) { if (an - denendi < DENEME) yasak = true; erken = sayi = 0; },
    get yasak() { return yasak; },
  };
}

// Hızlı ekranlarda kaç yenilemede bir çizilsin: 120 → 60, 144 → 72, 165 → 82, 240 → 60; 60–100 Hz'de her yenilemede. aralik: ms
export const bolen = (aralik) => (aralik > 0 ? Math.max(1, Math.floor(16.9 / aralik)) : 1);
