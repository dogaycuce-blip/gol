// iPhone'da bir ses dosyası, ancak oynatıcısı bir dokunuşun içinde bir kez yüklenmişse sonradan kendiliğinden başlayabilir. Radyo ve kıyıdaki
// müzik dosyayı dokunuştan sonra, kare döngüsünden başlatır; bu yüzden oynatıcılar ilk dokunuşta topluca hazırlanır ve buradan alınır.
const SAYI = 8, havuz = []; let acildi = false;
export function kilidiAc() { if (acildi) return; acildi = true; for (let i = 0; i < SAYI; i++) { const o = new Audio(); o.load(); havuz.push(o); } }
export const oynatici = () => havuz.pop() || new Audio();
