// Dokunmatik kürek: sol alttaki halka. Parmak halkanın içinde nereye itilirse, klavyedeki aynı tuşlar basılmış sayılır
// (W A S D'nin karşılığı); kürek komutunun kendisi ana.js'te, sandalın hareketi hareket.js'te değişmeden kalır.
// Halkanın kendi parmağı vardır: öteki parmak aynı anda bakışı sürükleyebilir. three.js kullanmaz.

const ESIK = 0.28;      // halkanın yarıçapına oranla: bundan kısa itiş sayılmaz (duran parmağın titremesi)
// (x, y): halkanın ortasından itiş, yarıçapa oranla; +x sağ, +y aşağı. Sekiz yön: köşelerde iki tuş birden basılır.
export function yonler(x, y) {
  const u = Math.hypot(x, y); if (u < ESIK) return { ileri: false, geri: false, sol: false, sag: false };
  const s = 0.383, bx = x / u, by = y / u;      // sin 22,5°
  return { ileri: by < -s, geri: by > s, sol: bx < -s, sag: bx > s };
}

export function dokunmaKur({ basili, dokununca, kok = document.getElementById('kurek') }) {
  const topuz = kok.querySelector('i'); let parmak = null, hazir = false;
  const dokunmatik = () => document.body.classList.add('dokunmatik');
  if (window.matchMedia('(pointer: coarse)').matches) dokunmatik();
  // hem fareli hem dokunmatik bilgisayarda halka ancak ekrana parmakla dokununca çıkar
  // (az sonra: düğmeler o sırada yer değiştirir, dokunulan düğme parmağın altından kaçmasın)
  window.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') setTimeout(dokunmatik, 350); }, { capture: true });

  const uygula = (e) => {
    const r = kok.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R;
    Object.assign(basili, yonler(x, y));
    const u = Math.hypot(x, y), k = u > 0.62 ? 0.62 / u : 1;      // topuz halkanın içinde kalır, parmak dışarı taşabilir
    topuz.style.transform = `translate(${(x * k * R).toFixed(1)}px, ${(y * k * R).toFixed(1)}px)`;
  };
  function birak() {
    if (parmak === null) return; parmak = null; topuz.style.transform = '';
    for (const k in basili) basili[k] = false;
  }
  kok.addEventListener('pointerdown', (e) => { if (!hazir || parmak !== null) return; e.preventDefault(); parmak = e.pointerId; try { kok.setPointerCapture(parmak); } catch { /* parmak çoktan kalktı */ } uygula(e); dokununca(); });
  kok.addEventListener('pointermove', (e) => { if (e.pointerId === parmak) uygula(e); });
  for (const ad of ['pointerup', 'pointercancel', 'lostpointercapture']) kok.addEventListener(ad, (e) => { if (e.pointerId === parmak) birak(); });
  document.addEventListener('contextmenu', (e) => { if (document.body.classList.contains('dokunmatik') && e.pointerType !== 'mouse') e.preventDefault(); });      // uzun basınca menü açılmasın

  return { birak, goster() { hazir = true; kok.classList.add('gorunur'); }, get dokunmatik() { return document.body.classList.contains('dokunmatik'); } };
}
