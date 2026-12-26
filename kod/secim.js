// Göle girmeden önceki seçim: mevsim, saat, hava. Arkada seçilen koşulun oyundan alınmış görüntüsü durur; "Göle gir"den
// sonra yükleme çizgisi onun üstünde yürür, perde kalkınca aynı bakışta oyun başlar.
// three.js kullanmaz: büyük modüller inerken ekran hazır olsun.
import { MEVSIM, SAAT, HAVA, VARSAYILAN } from './kosul.js';
import { onYukle } from './onyukle.js';
import { SECENEK, secileniOku, secileniYaz } from './kademe.js';

const AD = {
  ilkbahar: 'İlkbahar', yaz: 'Yaz', sonbahar: 'Sonbahar', kis: 'Kış',
  sabah: 'Sabah', ogle: 'Öğle', aksamustu: 'Akşamüstü', gece: 'Gece',
  kendi: 'Kendiliğinden', sade: 'Sade', dolu: 'Dolu', tam: 'Tam',
  acik: 'Açık', bulutlu: 'Bulutlu', sisli: 'Sisli', yagisli: 'Yağışlı',
};
const SATIRLAR = [['mevsim', 'Mevsim', MEVSIM], ['saat', 'Saat', SAAT], ['hava', 'Hava', HAVA], ['goruntu', 'Görüntü', SECENEK]];
const depo = () => { try { return window.localStorage; } catch { return null; } };
const ANAHTAR = 'gol-kosul';

// --- arkadaki manzara ---
// Oyunun ilk bakışının, sandalsız çekilmiş görüntüsü: 64 koşulun her biri için bir tane (sinama/onizleme-cek.cjs)
const RESIM = (k) => './varliklar/onizleme/' + [k.mevsim, k.saat, k.hava].join('-') + '.jpg';

function boya(kok, k) {
  // görüntü inince yavaşça öncekinin üstüne gelir; hızlı seçimde yalnız sonuncusu görünür
  const son = kok.dataset.son = RESIM(k), kutu = kok.querySelector('.resimler');
  if (kutu.lastElementChild?.getAttribute('src') === son) return;
  const r = new Image(); r.alt = ''; r.src = son;
  r.decode().then(() => { if (kok.dataset.son !== son) return; kutu.append(r); r.getBoundingClientRect(); r.classList.add('gorunur'); setTimeout(() => { while (kutu.children.length > 1 && kutu.firstChild !== r) kutu.firstChild.remove(); }, 1000); }, () => {});
}
const resimCiz = () => '<div class="resimler"></div><div class="koyu"></div>';

// --- adres ---
const P = new URLSearchParams(location.search);
// adreste herhangi bir ayar varsa ekran atlanır (koşul ya da ?t=, ?ses=0 gibi sınama ayarları); ?secim=1 yine de açar
export const secimVar = [...P.keys()].length === 0 || P.get('secim') === '1';

function sonSecim() {
  try {
    const k = JSON.parse(localStorage.getItem(ANAHTAR));
    if (k && MEVSIM.includes(k.mevsim) && SAAT.includes(k.saat) && HAVA.includes(k.hava)) return { mevsim: k.mevsim, saat: k.saat, hava: k.hava };
  } catch { /* depo kapalıysa varsayılan */ }
  return { ...VARSAYILAN };
}

// "Göle gir"e basılınca çağrılacaklar, dokunuşun içinde ve hemen çalışır (tarayıcı sesi ancak o zaman başlatır)
const dinleyen = [];
export const girince = (f) => dinleyen.push(f);

// Seçilen koşulla çözülür; ekran atlandıysa null.
export const secim = !secimVar ? Promise.resolve(null) : new Promise((coz) => {
  const perde = document.getElementById('perde'), form = document.getElementById('secim'), arka = document.getElementById('secim-resim');
  const k = sonSecim(), secili = { ...k, goruntu: secileniOku(depo()) };
  perde.classList.add('secimde');
  arka.innerHTML = resimCiz();
  form.querySelector('.satirlar').innerHTML = SATIRLAR.map(([ad, baslik, liste]) => `<fieldset class="s-${ad}"><legend>${baslik}</legend><div class="secenekler">${liste.map((v) => `<label><input type="radio" name="${ad}" value="${v}"${secili[ad] === v ? ' checked' : ''}><span>${AD[v]}</span></label>`).join('')}</div></fieldset>`).join('');
  boya(arka, k); setTimeout(onYukle, 800);      // önce ekranın kendi görüntüsü insin
  form.addEventListener('change', (e) => { if (e.target.name === 'goruntu') { secileniYaz(depo(), e.target.value); return; } k[e.target.name] = e.target.value; boya(arka, k); });
  const gir = form.querySelector('button');
  if (window.top === window) gir.focus({ preventScroll: true });      // sitedeki çerçevede tarayıcı izinsiz odağı reddeder
  // Form gönderilmez, yalnız dinlenir: sitedeki çerçeve (sandbox) form göndermeyi engelliyor, "Göle gir" orada çalışmıyordu.
  form.addEventListener('submit', (e) => e.preventDefault());
  form.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target !== gir) { e.preventDefault(); gir.click(); } });
  gir.addEventListener('click', () => {
    if (gir.disabled) return; gir.disabled = true;
    const son = Object.freeze({ ...k });
    try { localStorage.setItem(ANAHTAR, JSON.stringify(son)); } catch { /* hatırlanmaz */ }
    for (const f of dinleyen) f(son);
    perde.classList.remove('secimde'); perde.classList.add('girildi'); form.inert = true;
    setTimeout(() => coz(son), 420);                              // form silinirken büyük işler başlayıp geçişi dondurmasın
  });
});
