// Seçim ekranı açıkken her koşulda gereken dokular arkadan inmeye başlar; "Göle gir"den sonra tarayıcının belleğinden gelir, beklenmez.
// Gökyüzü inmez: hangisinin gerektiği ancak seçince belli olur. three.js kullanmaz; hata olursa sessizce geçilir, sahne kendi ister.
const yollar = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(yollar) : []);
export async function onYukle() {
  if (navigator.connection?.saveData) return;      // veri tasarrufu açıksa yalnız oynayan indirir
  try {
    const { goklar, gok, ...ortak } = await fetch('./varliklar/liste.json', { cache: 'no-store' }).then((r) => r.json()), sira = [...new Set(yollar(ortak))];
    const isci = async () => { for (let y; (y = sira.shift());) await fetch(y, { priority: 'low' }).then((r) => r.arrayBuffer()).catch(() => {}); };
    await Promise.all([isci(), isci(), isci(), isci()]);
  } catch { /* sahne kendi ister */ }
}
