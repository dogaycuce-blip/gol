// Göl: sahnenin kuruluşu, bakış, kürek tuşları, kalite seçimi ve kare döngüsü.
import * as THREE from 'three';
import { pusuKur, gokYukle, gokKubbesi, yildizlar, alcakSisVar, alcakSisYogun, alcakU } from './hava.js';
import { goluKur, araziOr, araziMalzemesi, gurultuDokusu, ormanDokusu, PRUVA_ACISI, MEZRA_GOL } from './arazi.js';
import { kiyiKur } from './kiyi.js';
import { yerGolgesi } from './golge.js';
import { Su, dalgaDokusu, YANSIMA_KATMANI } from './su.js';
import { sandaliKur } from './sandal.js';
import { hareketKur, ADIM } from './hareket.js';
import { izKur } from './iz.js';
import { balikKur } from './balik.js';
import { kuslarKur } from './kuslar.js';
import { esintiKur } from './esinti.js';
import { bulutKur, bulutVar } from './bulut.js';
import { suIsigiKur } from './suisigi.js';
import { kusKur } from './kus.js';
import { sesKur } from './ses.js';
import { radyoDenetimKur } from './radyodenetim.js';
import { gece, isiklariKur } from './isiklar.js';
import { kar } from './kar.js';
import { cevre } from './cevre.js';
import { atesBocegiKur, bocekVar } from './atesbocegi.js';
import { yagisKur, yuzenYaprak } from './yagis.js';
import { kosulOku } from './kosul.js';
import { secim, secimVar, girince } from './secim.js';
import { manzaraKur } from './manzara.js';
import { dokunmaKur } from './dokunma.js';
import { kilidiAc } from './seskilit.js';
import { KADEME, secileniOku, kayitOku, kademeSec, oneri, kayitGuncelle, geriCikis, bolen } from './kademe.js';

const P = new URLSearchParams(location.search);
const sayi = (ad, v) => (P.has(ad) && isFinite(parseFloat(P.get(ad))) ? parseFloat(P.get(ad)) : v);
const DERECE = Math.PI / 180;
let kosul = kosulOku(P);   // mevsim, saat, hava (kosul.js); seçim ekranı açıksa oradan gelir
let basladi = !secimVar;    // seçim yapılana kadar oyunun tuşları ve sesi çalışmaz

// --- kalite: çizim çözünürlüğü ekran kartının gücüne göre açılışta ölçülerek seçilir ---
// olcek: ekran çözünürlüğünün kaçta kaçı çizilecek; ayna: su yansımasının çözünürlük oranı.
const KALITE = {
  yuksek: { olcek: 1.0, ayna: 0.7, golge: 2048, NA: 640, NR: 236 },
  orta: { olcek: 0.85, ayna: 0.65, golge: 2048, NA: 640, NR: 236 },
  dusuk: { olcek: 0.7, ayna: 0.5, golge: 2048, NA: 640, NR: 236 },
};
const kaliteSabit = Object.keys(KALITE).includes(P.get('kalite'));
let kaliteAdi = kaliteSabit ? P.get('kalite') : 'kendiliğinden';
let K = { ...KALITE[kaliteSabit ? P.get('kalite') : 'yuksek'] };
const EKRAN_ORANI = Math.min(window.devicePixelRatio || 1, 1.5);

const tuval = document.getElementById('sahne');
// --- görüntü kademesi (kademe.js): ?goruntu=sade|dolu|tam, yoksa seçim ekranındaki tercih, o da "Kendiliğinden" ise bu karttaki eski ölçüm.
// ?kalite= ile açılan sınama sayfaları tercihe ve ölçüme bakmaz: hep Dolu.
let depo = null; try { depo = window.localStorage; } catch { /* depo kapalı */ }
let kademe = 'dolu', kademeKendi = false, kademeKayit = null, G_AYAR = KADEME.dolu;
function kartAdi() {
  try { const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }), e = gl.getExtension('WEBGL_debug_renderer_info'), ad = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext(); return ad; } catch { return '?'; }
}
let renderer;
// Kenar yumuşatma çizici kurulurken seçilir, sonradan değişmez; bu yüzden çizici, seçim ekranından sonra kurulur.
function cizicKur() {
  const istenen = KADEME[P.get('goruntu')] ? P.get('goruntu') : kaliteSabit ? 'dolu' : secileniOku(depo);
  kademeKayit = kayitOku(depo, kartAdi()); kademeKendi = !KADEME[istenen]; kademe = kademeSec(istenen, kademeKayit); G_AYAR = KADEME[kademe];
  renderer = new THREE.WebGLRenderer({ canvas: tuval, antialias: G_AYAR.yumusatma && P.get('aa') !== '0', powerPreference: 'high-performance' });
  if (kaliteSabit && G_AYAR.ayna) K.ayna = G_AYAR.ayna;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
}

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x8899aa, 0.0001);   // yalnız pus parçalarını açmak için; asıl hesap hava.js'te
const kamera = new THREE.PerspectiveCamera(sayi('fov', 56), 1, 0.12, 50000);
kamera.rotation.order = 'YXZ';
kamera.layers.enable(1);

const durum = { yaw: sayi('yaw', 0) * DERECE, pitch: sayi('pitch', -4) * DERECE, hYaw: 0, hPitch: 0 };
durum.hYaw = durum.yaw; durum.hPitch = durum.pitch;
const sabitZaman = P.has('t') ? sayi('t', 0) : null;

function boyutla() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5) * K.olcek);
  renderer.setSize(w, h, false);
  kamera.aspect = w / h;
  kamera.updateProjectionMatrix();
  if (su) su.boyutla(Math.max(256, Math.round(w * K.ayna * Math.min(1, EKRAN_ORANI * K.olcek))), Math.max(144, Math.round(h * K.ayna * Math.min(1, EKRAN_ORANI * K.olcek))));
}

const canli = [];   // her karede güncellenen parçalar (bağlı teknelerin salınımı, ağaçların yakın/uzak hâli)
let su = null, sandal = null, gunesIsigi = null, hareket = null, gunesYonu = null, iz = null, balik = null, kuslar = null, esinti = null, bulut = null;
const saat = new THREE.Timer();

// dokular gelmeden sahne açılmasın
const yonetici = new THREE.LoadingManager();
// (dokular birkaç küme hâlinde istenir; onLoad her küme bitince gelir, o yüzden durum tutulur)
let dokuBekleniyor = false, dokuCoz = null;
yonetici.onStart = () => { dokuBekleniyor = true; };
yonetici.onLoad = () => { dokuBekleniyor = false; dokuCoz?.(); };
yonetici.onError = (u) => { console.warn('Doku yüklenemedi:', u); };

function dokuYukleyici(renderer, yonetici) {
  const y = new THREE.TextureLoader(yonetici), enCok = renderer.capabilities.getMaxAnisotropy(), bellek = new Map();
  // aynı dosyayı isteyen modüller aynı dokuyu paylaşır
  // dosya yoksa ya da gelmezse tek renkli yer tutucu: `yedek` renk ya da düz kabartma
  const yedekCiz = (renk) => { const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.fillStyle = renk; g.fillRect(0, 0, 1, 1); return c; };
  return (yol, renkli, suzme = 4, yedek = renkli ? 'rgb(128,122,112)' : 'rgb(128,128,255)') => {
    if (!yol) { const t = new THREE.CanvasTexture(yedekCiz(yedek)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = renkli ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; }
    const ad = yol + '|' + !!renkli; if (bellek.has(ad)) { const t = bellek.get(ad); t.anisotropy = Math.max(t.anisotropy, Math.min(suzme, enCok)); return t; }
    const t = y.load(yol, undefined, undefined, () => { t.image = yedekCiz(yedek); t.needsUpdate = true; }); bellek.set(ad, t);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = renkli ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(suzme, enCok);
    return t;
  };
}

async function kur() {
  cizicKur();
  const sureler = {}; let saatT = performance.now();
  const cizgi = document.getElementById('ilerleme');
  let adim = 0;
  // her adımdan sonra ilerleme çizgisi uzar ve tarayıcıya çizme fırsatı verilir
  const tur = async (ad) => { const s = performance.now(); sureler[ad] = Math.round(s - saatT); adim++; if (cizgi) cizgi.style.transform = 'scaleX(' + Math.min(1, adim / 9) + ')'; await new Promise((c) => requestAnimationFrame(() => setTimeout(c, 0))); saatT = performance.now(); };
  const M = manzaraKur(kosul, { foto: P.get('gokboya') !== '1' }); gece.acik = M.gece; kar.acik = M.kar;
  Object.assign(cevre, { mevsim: kosul.mevsim, yagis: M.yagis, islak: M.yagis === 'yagmur', sis: kosul.hava === 'sisli', bulut: bulutVar(kosul) && P.get('bulut') !== '0', suIsigi: !M.kapali && !M.gece && P.get('suisigi') !== '0', alcakSis: alcakSisVar(kosul) && P.get('alcaksis') !== '0' ? (G_AYAR.ek ? 'tam' : 'sade') : null });
  if (cevre.alcakSis) alcakU.alcak.value.set(alcakSisYogun(kosul), 0, 0, 0);
  if (M.kar || M.gece || M.kapali || M.boya || M.renk) tuval.style.background = '#000';      // yarı saydam yaprak kenarlarına sayfanın rengi karışmasın (siste soluk boncuk gibi görünüyordu)
  pusuKur();
  const liste = await fetch('./varliklar/liste.json', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({}));
  const goklar = liste.goklar || (liste.gok ? [liste.gok] : []);
  const { doku: gok, ortam, olcu } = await gokYukle(goklar[Math.max(0, Math.min(goklar.length - 1, P.has('gok') ? Math.round(sayi('gok', 1)) - 1 : M.gok === 'gece' ? M.geceFoto : M.gok))] || null, M, renderer);
  await tur('gök');
  scene.add(gokKubbesi(gok, M, olcu.gece, olcu.boya));
  if (olcu.gece) { const Y = yildizlar({ ayYon: olcu.gunesYon, kapali: M.ayKapali })(olcu.gece.uniforms); scene.add(Y.nokta); canli.push(Y); }
  scene.environment = ortam;

  // Güneş: yönü fotoğraftan; aydınlatmada çok alçak güneş her yeri gölgede bırakacağı için küçük bir pay verilir.
  const isikYuk = Math.max(olcu.gunesYuk, sayi('gunes', M.gunesYuk) * DERECE);
  const gunesYon = new THREE.Vector3(Math.sin(olcu.gunesAz) * Math.cos(isikYuk), Math.sin(isikYuk), -Math.cos(olcu.gunesAz) * Math.cos(isikYuk));
  const parlaklik = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const gokP = parlaklik(olcu.gokOrt);
  const gunesGuc = sayi('guc', M.guc) * olcu.gunesVar * gokP / Math.max(parlaklik(olcu.gunesRenk), 1e-3);
  const gunesIsik = olcu.gunesRenk.clone().multiplyScalar(gunesGuc);       // güneşe dönük beyaz yüzeyin parlaklığı
  const gokRenk = olcu.gokOrt.clone().multiplyScalar(1.0);
  const yerRenk = olcu.gokOrt.clone().multiplyScalar(M.kar ? 0.62 : 0.28).add(gunesIsik.clone().multiplyScalar(M.kar ? 0.10 : 0.035));   // kar göğü geri yansıtır
  renderer.toneMappingExposure = sayi('poz', M.poz / Math.max(gokP, 0.02));

  const gol = goluKur(olcu.gunesAz, M.isikAcisi ?? undefined);
  const pruvaAz = PRUVA_ACISI + gol.fi;

  const kiyi = kiyiKur(gol);
  const golgeler = { koy: yerGolgesi(2), mezra: yerGolgesi(3) };

  const doku = dokuYukleyici(renderer, yonetici);
  const isik = { gunesYon, gunesIsik, gokRenk, yerRenk };
  // koyun parçaları: evler, rıhtım ve iskele, ağaçlar. ?yalniz=evler,iskele… yalnız adı geçenleri yükler (yapım sırasında sınamak için)
  const yalniz = P.has('yalniz') ? P.get('yalniz').split(',') : null, ortakP = { gol, kiyi, golgeler, liste, renderer, doku, isik };
  const parca = async (ad, yukle) => { if (yalniz && !yalniz.includes(ad)) return null; const s = await yukle(); scene.add(s.kok); return s; };
  const evler = await parca('evler', async () => (await import('./evler.js')).evleriKur(ortakP));
  await tur('evler');
  const iskele = await parca('iskele', async () => (await import('./iskele.js')).iskeleyiKur(ortakP));
  await tur('iskele');
  const agac = await parca('agac', async () => (await import('./agac.js')).agaclariKur({ ...ortakP, dikim: [...(evler?.agacYerleri || []), ...(iskele?.agacYerleri || [])], bosMu: evler ? evler.bosMu : (() => true), araziAg: { NA: K.NA, NR: K.NR, r0: 45, rSon: 32000 } }));
  const sus = await parca('sus', async () => (await import('./kiyisusu.js')).kiyiyiSusle(ortakP));
  await tur('ağaçlar');
  canli.push(...[evler, iskele, agac, sus].filter((p) => p?.guncelle));
  // arazi
  const gurultu = gurultuDokusu(256);
  const ag = araziOr(gol, { NA: K.NA, NR: K.NR, r0: 45, rSon: 32000, gunesYon, gunesTan: Math.tan(isikYuk), ortuk: kiyi.ortuk });
  const mezraYer = gol.dunyaya(MEZRA_GOL.x, MEZRA_GOL.z), koyO = kiyi.nokta(0, 82), koyYer = new THREE.Vector3(koyO.x, koyO.z, 330);
  const araziOrtak = { gurultu, orman: ormanDokusu(), gunesYon, gunesIsik, gokRenk, yerRenk, koyYer: koyYer, mezraYer: new THREE.Vector3(mezraYer.x, mezraYer.z, 120) };
  const araziM = araziMalzemesi({ ...araziOrtak, koyGolge: golgeler.koy.u });
  const arazi = new THREE.Group(); arazi.name = 'Arazi';
  // sık örgü yalnız asıl görüntüde (1. katman), seyrek örgü yalnız sudaki yansımada
  const agKoy = (grup, g, m, katman) => { const a = new THREE.Mesh(g, m); a.layers.set(katman); grup.add(a); };
  for (const g of ag.parcalar) agKoy(arazi, g, araziM, 1);
  for (const g of ag.yansimaIcin) agKoy(arazi, g, araziM, YANSIMA_KATMANI);
  // kıyı şeridi: sık örgü, çakıl ve çimen ayrıntısı; mezranın önündeki parçalar mezranın gölgesini okur
  const yakin = { cakil: doku(liste.cakil?.renk, true, 8, 'rgb(125,115,104)'), cakilN: doku(liste.cakil?.normal, false), cimen: doku(liste.cimen?.renk, true, 4, 'rgb(151,131,89)') };
  const seritM = { koy: araziMalzemesi({ ...araziOrtak, koyGolge: golgeler.koy.u, yakin }), mezra: araziMalzemesi({ ...araziOrtak, koyGolge: golgeler.mezra.u, yakin }) };
  const serit = kiyi.orgu({ golgeAcik: ag.golgeAcik }), seritG = new THREE.Group(); seritG.name = 'Kıyı';
  for (const p of serit.parcalar) { const m = (p.s0 + p.s1) / 2 < -240 ? seritM.mezra : seritM.koy; agKoy(seritG, p.geo, m, 1); agKoy(seritG, p.yansima, m, YANSIMA_KATMANI); }
  scene.add(arazi, seritG);
  // çizim sırası önden arkaya: önce sandal, sonra evler ve ağaçlar, en son zemin; arkada kalan zemin boşuna boyanmaz
  const sirala = (kok, n) => kok.traverse((o) => { if (o.isMesh) o.renderOrder = n; });
  // gece: lambaların ve dükkânların ışığı; 1 birim, pozlamadan sonra beyaza yakın
  if (M.gece) { const h = isiklariKur(M.lamba / renderer.toneMappingExposure, M.pus?.yogun); if (h) scene.add(h); }
  if (evler) sirala(evler.kok, 0); if (iskele) sirala(iskele.kok, 0); if (sus) sirala(sus.kok, 0);
  sirala(seritG, 0.6); sirala(arazi, 0.8);
  await tur('arazi');

  // güneş ışığı (hazır malzemeler için) ve sandalın gölgesi
  gunesIsigi = new THREE.DirectionalLight(olcu.gunesRenk, Math.PI * gunesGuc);
  gunesIsigi.position.copy(gunesYon).multiplyScalar(30);
  gunesYonu = gunesYon;
  gunesIsigi.castShadow = true;
  gunesIsigi.shadow.mapSize.set(K.golge, K.golge);
  const gk = gunesIsigi.shadow.camera; gk.left = -3.2; gk.right = 3.2; gk.top = 3.2; gk.bottom = -3.2; gk.near = 5; gk.far = 60;
  gunesIsigi.shadow.bias = -0.0006; gunesIsigi.shadow.normalBias = 0.012; gunesIsigi.shadow.radius = 2.5;
  scene.add(gunesIsigi, gunesIsigi.target);

  // su
  iz = izKur();
  su = new Su({
    dalga: dalgaDokusu(256), gurultu, gunesYon: gunesYon.clone(), gunesRenk: gunesIsik,
    gokRenk, suRenk: new THREE.Color(...(M.suRenk || [0.016, 0.060, 0.062])), iz, dip: kiyi.dipDokusu(),
  });
  su.renderOrder = 2;
  if (M.kapali) su.material.uniforms.gunesGuc.value = 0;      // güneş görünmüyorsa suda parıltısı da yok
  scene.add(su);
  if (kosul.mevsim === 'sonbahar') { const y = yuzenYaprak({ gokRenk, gunesIsik }); scene.add(y.kok); canli.push(y); }
  if (M.yagis) { const y = yagisKur(M.yagis, { renderer, gokRenk, gece: M.gece, oran: G_AYAR.yagis }); scene.add(y.kok); canli.push(y); }

  let bocek = null; if (bocekVar(kosul)) { bocek = atesBocegiKur({ kiyi, renderer }); scene.add(bocek.nokta); canli.push(bocek); }

  esinti = esintiKur({ kosul, acik: P.get('esinti') !== '0' });
  bulut = bulutKur({ acik: cevre.bulut }); suIsigiKur({ gunesYon, yuk: isikYuk, acik: cevre.suIsigi });
  // martı ve karga: yolları kuslar.js'te; görüntü burada, ses sesYeri'nden aynı yolu okur
  // kuşun gördüğü zemin: rıhtım kara sayılır (döşemesinin altı alçaktır, üstünde ağaç var), çan kulesinin yeri yükseltilir
  const kusZemini = (x, z) => { const h = kiyi.zemin(x, z), d = -kiyi.kiyiUzakligi(x, z), K = evler?.kule; return (d > -4 && d < 9 ? Math.max(0, h) : h) + (K && (x - K.x) ** 2 + (z - K.z) ** 2 < 49 ? 14 : 0); };
  kuslar = kuslarKur({ kosul, zemin: kusZemini, kiyiya: kiyi.kiyiUzakligi });
  for (const b of kuslar.bireyler) {
    const k = kusKur({ tur: b.ad, isik }); k.kok.visible = false; scene.add(k.kok);
    canli.push({ guncelle: () => { k.kok.visible = b.ucuyor; if (!b.ucuyor) return; const q = k.guncelle(b.t); k.kok.position.set(b.x, b.y + q.inip, b.z); k.kok.rotation.set(0, -b.az, b.yat); k.kok.scale.setScalar(Math.max(0.01, b.belir)); } });
  }

  // sandal ve bakış
  sandal = sandaliKur({ liste, renderer, yonetici, parlak: M.gece ? 0.42 / renderer.toneMappingExposure : gokP });
  if (P.get('salla') === '0') { sandal.sallanma.yuvarlan = 0; sandal.sallanma.bas = 0; sandal.sallanma.yuksel = 0; }
  // hareket: ?konum=x,z,yön(derece) ile başka bir yerden başlatılabilir; ?hiz= suyun üstünde kat edilen yolu katlar
  const konum = (P.get('konum') || '').split(',').map(parseFloat);
  // kıyı: kıyı çizgisi, rıhtım duvarı, iskele ve bağlı tekneler (kiyi.dayanma). Kıyı şeridinin dışında arazi kaba örülüdür;
  // orada ekranda çizilen arazinin su düzeyine çıktığı yer daha yakınsa o sayılır ki sandal görünen kıyıya girmesin.
  // (arazi ağı başlangıcın 45 m çevresinde örülmez; orada yalnız hesaplanan kıyı çizgisine bakılır)
  const suSiniri = (x, z) => (x * x + z * z > 48 * 48 && !kiyi.seritte(x, z) ? Math.max(kiyi.dayanma(x, z), ag.agdan(x, z) / 0.30) : kiyi.dayanma(x, z)), hizCarpani = sayi('hiz', 1.5);
  hareket = hareketKur({
    kiyi: suSiniri, kilit: sandal.kilit, hizCarpani,
    basla: { x: isFinite(konum[0]) ? konum[0] : 0, z: isFinite(konum[1]) ? konum[1] : 0, az: isFinite(konum[2]) ? pruvaAz + konum[2] * DERECE : pruvaAz },
  });
  balik = balikKur({ kosul, kiyi: suSiniri, hizCarpani });
  scene.add(sandal.kok);
  sandal.kok.traverse((o) => { if (o.isMesh) o.renderOrder = o.material.colorWrite === false ? -1 : -2; });   // su kapağı, sandalın içinden hemen sonra
  sandal.bas.add(kamera);

  await tur('su ve sandal');
  if (dokuBekleniyor) await new Promise((c) => { dokuCoz = c; });
  await tur('dokular');
  for (const ad of ['koy', 'mezra']) {
    const aglar = [evler, iskele, agac].flatMap((p) => p?.golgeAglari?.[ad] || []);
    if (aglar.length) golgeler[ad].hazirla({ scene, renderer, gunesYon, aglar });
  }
  boyutla();
  window.addEventListener('resize', () => { if (yenidenSec) yenidenSec(); boyutla(); });

  window.__gol = { olcu, gol, renderer, scene, kamera, su, durum, ucgen: { arazi: ag.ucgen, serit: serit.ucgen }, evler, iskele, agac, sus, kiyi, golgeler, sandal, hareket, pruvaAz };
  // sınama için: sandalı `sure` saniye, verilen kürek komutuyla ([sol, sağ]) sabit adımlarla ilerletir
  // sınama için: sesin durumu ve o anki düzeyi
  window.__gol.sesDurumu = () => {
    if (!sesBaglam) return { baglam: 'yok', kisik: sesKisik };
    if (!sesOlcer) { sesOlcer = sesBaglam.createAnalyser(); sesOlcer.fftSize = 2048; ses.ana.connect(sesOlcer); }
    const v = new Float32Array(sesOlcer.fftSize); sesOlcer.getFloatTimeDomainData(v);
    let k = 0, tepe = 0; for (const x of v) { k += x * x; tepe = Math.max(tepe, Math.abs(x)); }
    return { baglam: sesBaglam.state, kisik: sesKisik, etkinDuzey: Math.sqrt(k / v.length), tepe };
  };
  window.__gol.radyo = radyo; window.__gol.kosul = kosul; window.__gol.kademe = { K, get tavan() { return tavanOlcek; }, ad: kademe, kendi: kademeKendi, get kayit() { return kademeKayit; } }; window.__gol.bocek = bocek; window.__gol.kuslar = kuslar; window.__gol.esinti = esinti; window.__gol.bulut = bulut; window.__gol.ses = () => ses;
  // sınama için: balığı şimdi, sandal ekseninde verilen yerde çıkarır (+x sağ, -z baş)
  window.__gol.balik = (xb = 3, zb = -3, guc = 1) => { const w = hareket.dunya(xb, zb); hareket.d.olaylar.push({ t: hareket.d.zaman, tur: 'balik', x: w.x, z: w.z, guc }); };
  window.__gol.ilerle = (sure, girdi = [0, 0]) => { hareket.d.girdi = girdi; for (let i = 0; i < Math.round(sure / ADIM); i++) hareket.adim(ADIM); elleIlerledi = true; return { x: hareket.d.x, z: hareket.d.z, az: hareket.d.az, v: hareket.d.v, u: hareket.d.vurus.u }; };
  // gölgelendiriciler birlikte derlenir (tarayıcı destekliyorsa koşut): önce yansıma için, sonra ekran için
  renderer.setRenderTarget(su.hedef); const yansimaHazir = renderer.compileAsync(scene, su.aynaKamera);
  renderer.setRenderTarget(null); await Promise.all([yansimaHazir, renderer.compileAsync(scene, kamera)]);
  await tur('gölgelendiriciler');
  kaliteSec();
  await tur('ilk çizim ve kalite ölçümü');
  window.__gol.kalite = kaliteAdi; window.__gol.sureler = sureler; window.__gol.kareIsle = kare;
  console.info('Göl: kurulum süreleri (ms)', JSON.stringify(sureler));
  renderer.setAnimationLoop(kare);
}

// Kalite seçimi: perde kalkmadan önce sahne iki yerden birkaç kez çizilip gerçek çizim süresi ölçülür:
// başlangıç noktasından ve en ağır yerden (rıhtımın önü: evler, ağaçlar, yansımaları). Çözünürlük ikisine de yetecek kadardır;
// yoksa oyun gölün ortasında akıcı başlar, köye varınca takılır.
// Hedef: saniyede 60 kare (çizim ≤ 9,5 ms, köyde ≤ 12,5 ms). Ona çözünürlüğün en az %70'iyle ulaşılamıyorsa hedef 30 karedir
// (çizim ≤ 20 ms, köyde ≤ 25 ms) ve kareler eşit aralığa kilitlenir: kimi kare 17, kimi 33 ms sürerse göz bunu takılma olarak
// görür; hep 33 ms sürmesi daha akıcıdır.
let yenidenSec = null, secilenOlcek = 0, tavanOlcek = 0;
const aynaOrani = (olcek) => G_AYAR.ayna ?? (olcek >= 0.95 ? 0.7 : 0.6);
function kaliteSec() {
  if (kaliteSabit) return;
  const gl = renderer.getContext(), px = new Uint8Array(4), G = window.__gol;
  const bitir = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const yerlestir = (h, yaw, pitch) => {
    kamera.rotation.set(pitch, -yaw, 0);
    sandal.guncelle(0, kamera, h); sahneyiTasi(h);
    scene.updateMatrixWorld(); kamera.getWorldPosition(_kamYer);
    for (const p of canli) p.guncelle(0, _kamYer, kamera);
  };
  // dört kısa ölçümün en hızlısı alınır: makine o an başka işle uğraşıyorsa ölçüm yalnız uzar, kısalmaz
  const olc = (olcek, ayna) => {
    K.olcek = olcek; K.ayna = ayna; boyutla();
    for (let i = 0; i < 3; i++) renderer.render(scene, kamera);   // ısınma: gölgelendiriciler derlensin, dokular yüklensin
    bitir();
    const sureler = [];
    for (let k = 0; k < 4; k++) {
      const t0 = performance.now();
      for (let i = 0; i < 3; i++) renderer.render(scene, kamera);
      bitir();
      sureler.push((performance.now() - t0) / 3);
    }
    const s = [...sureler].sort((a, b) => a - b); if (s[2] > s[0] * 1.3) guvenli = false;      // turlar dağınıksa makine meşguldür
    return s[0];
  };
  // süre ≈ a + b·ölçek² (a: çözünürlükten bağımsız iş, b: piksel başına iş); dönen işlev verilen süreye sığan ölçeği söyler
  const incele = (ad) => {
    const t1 = olc(1.0, aynaOrani(1)), t7 = olc(0.7, aynaOrani(0.7)), b = Math.max(0.5, (t1 - t7) / 0.51), a = Math.max(0, t1 - b);
    sure[ad] = [+t1.toFixed(1), +t7.toFixed(1)];
    return (ms, k) => (a + b * k <= ms ? 1 : ms > a ? Math.sqrt((ms - a) / (b * k)) : 0);      // k: piksel sayısı ölçümdekinin kaç katı
  };
  let guvenli = true;
  const sure = {}, simdi = hareket.ara(1);
  // önce ağır yer: bütün dokular ve gölgelendiriciler orada yüklenir, ikinci ölçüm temiz çıkar
  const on = G.kiyi.nokta(-30, -20), hedefN = G.kiyi.nokta(-55, 6);
  yerlestir({ ...simdi, x: on.x, z: on.z, az: Math.atan2(hedefN.x - on.x, -(hedefN.z - on.z)) }, 0, 0.05);
  const koyde = incele('koyde');
  // orman kıyısı her koşulda ölçülür: en ağır yer orası
  let ormanda;
  {
    const p = G.kiyi.nokta(-250, -9), q = G.kiyi.nokta(-225, 12); yerlestir({ ...simdi, x: p.x, z: p.z, az: Math.atan2(q.x - p.x, -(q.z - p.z)) }, 0, 0.05); ormanda = incele('ormanda');
  }
  yerlestir(simdi, durum.yaw, durum.pitch);
  const basta = incele('basta');
  // pencere büyüyünce (tam ekran) seçim yeni piksel sayısına göre yinelenir; sahne yeniden ölçülmez
  const piksel = () => window.innerWidth * window.innerHeight * Math.min(window.devicePixelRatio || 1, 1.5) ** 2, px0 = piksel(), olcumYeri = (hedef) => hedef + '|' + Math.round(piksel()) + '|' + [kosul.mevsim, kosul.saat, kosul.hava].join('-');      // en iyi ölçek yalnız aynı hedef, pencere ve koşulda geçerlidir
  yenidenSec = () => {
    const k = piksel() / px0;
    let hedef = 60, olcek = Math.min(basta(9.5, k), koyde(12.5, k), ormanda(14.5, k));
    if (olcek < 0.7) { hedef = 30; olcek = Math.max(0.6, Math.min(basta(20, k), koyde(25, k), ormanda(29, k))); }
    olcek = Math.round(Math.min(1, olcek) * 20) / 20;
    // çalışırken inilmişse pencere büyüyünce o iniş unutulmaz; aynı kart ve pencerede daha iyisi görülmüşse makine boşalınca oraya kadar çıkılabilir
    const inis = tavanOlcek && K.olcek < secilenOlcek ? K.olcek / secilenOlcek : 1; secilenOlcek = olcek; tavanOlcek = Math.max(olcek, Math.min(1, kademeKayit.iyi[kademe + '|' + olcumYeri(hedef)] || 0)); olcek = Math.max(0.5, Math.round(olcek * inis * 20) / 20);
    K.olcek = olcek; K.ayna = aynaOrani(olcek); hedefKare = hedef; cikilacak = 0; yavasPencere = 0; olcumBas = Math.max(olcumBas, performance.now() + 2000); olcumKare = 0;
    kaliteAdi = 'kendiliğinden: ölçek ' + olcek.toFixed(2) + ', hedef ' + hedef + ' kare'; G.kalite = kaliteAdi;
  };
  K.olcek = 1; yenidenSec(); boyutla();
  const sigan30 = (y) => Math.min(basta(20 / y, 1), koyde(25 / y, 1), ormanda(29 / y, 1)), sigan60 = (y) => Math.min(basta(9.5 / y, 1), koyde(12.5 / y, 1), ormanda(14.5 / y, 1));
  if (kademeKendi) kademeKayit = kayitGuncelle(depo, kademeKayit, kademe, oneri(kademe, sigan30, sigan60), { guvenli, yer: olcumYeri(hedefKare), olcek: K.olcek });
  G.kademeOlcum = { guvenli, sigan30: +sigan30(1).toFixed(2), sigan60: +sigan60(1).toFixed(2) };
  G.kaliteOlcum = sure;
  console.info('Göl: kalite →', kaliteAdi, JSON.stringify(sure));
}

// --- bakış ---
let surukle = null;
tuval.addEventListener('pointerdown', (e) => { surukle = { x: e.clientX, y: e.clientY, id: e.pointerId, x0: e.clientX, y0: e.clientY, an: performance.now() }; tuval.setPointerCapture(e.pointerId); tuval.classList.add('tutuldu'); ipucunuKaldir(); });
tuval.addEventListener('pointermove', (e) => {
  if (!surukle) { if (e.pointerType === 'mouse') tuval.classList.toggle('radyoda', !!radyoHedef(e)); return; }
  if (e.pointerId !== surukle.id) return;
  const k = (kamera.fov * DERECE) / window.innerHeight;   // sürüklenen piksel = dönen açı: manzara parmağa yapışır
  durum.hYaw -= (e.clientX - surukle.x) * k; durum.hPitch += (e.clientY - surukle.y) * k;
  durum.hPitch = Math.max(-72 * DERECE, Math.min(62 * DERECE, durum.hPitch));
  surukle.x = e.clientX; surukle.y = e.clientY;
});
const birak = (e) => {
  if (!surukle || e.pointerId !== surukle.id) return;
  // yerinden oynamayan kısa basış: sürükleme değil, tıklama
  const tik = e.type === 'pointerup' && Math.hypot(e.clientX - surukle.x0, e.clientY - surukle.y0) < 7 && performance.now() - surukle.an < 600;
  surukle = null; tuval.classList.remove('tutuldu');
  if (tik) radyo.tikla(radyoHedef(e));
};
tuval.addEventListener('pointerup', birak); tuval.addEventListener('pointercancel', birak);

// --- kürek tuşları ---
// Tuşun üstündeki harfe değil, klavyedeki yerine bakılır (e.code): Türkçe F klavyede de aynı dört tuş çalışır.
const TUS = { KeyW: 'ileri', ArrowUp: 'ileri', KeyS: 'geri', ArrowDown: 'geri', KeyA: 'sol', ArrowLeft: 'sol', KeyD: 'sag', ArrowRight: 'sag' };
const basili = { ileri: false, geri: false, sol: false, sag: false };
let elleIlerledi = false;
window.addEventListener('keydown', (e) => {
  if (!basladi || e.ctrlKey || e.metaKey || e.altKey) return;
  if (TUS[e.code]) { basili[TUS[e.code]] = true; e.preventDefault(); ipucunuKaldir(); }
  else if (e.code === 'KeyF' && !e.repeat) tamEkran();
  else if (e.code === 'KeyR' && !e.repeat) { radyo.cevir(); ipucunuKaldir(); }
  else if (e.code === 'KeyT' && !e.repeat) radyo.istasyon();
});
window.addEventListener('keyup', (e) => { if (TUS[e.code]) basili[TUS[e.code]] = false; });
// dokunmatik ekranda aynı dört komutu soldaki halka verir
const halka = { ileri: false, geri: false, sol: false, sag: false }, dokunma = dokunmaKur({ basili: halka, dokununca: () => ipucunuKaldir() });
const tuslariBirak = () => { for (const k in basili) basili[k] = false; dokunma.birak(); };
window.addEventListener('blur', tuslariBirak);
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') tuslariBirak(); else { olcumBas = Math.max(olcumBas, performance.now() + 2000); olcumKare = 0; yavasPencere = 0; } });   // sekmenin gizli kaldığı süre yavaşlık sayılmasın
// tuşlardan kürek komutu: [sol kürek, sağ kürek]; +1 ileri vuruş, -1 geri vuruş, küçük değer yarım güç
function kurekKomutu() {
  const [ileri, geri, sol, sag] = ['ileri', 'geri', 'sol', 'sag'].map((k) => basili[k] || halka[k]);      // tuşlar ve halka birbirini silmez
  if (ileri && !geri) return [sol && !sag ? 0.45 : 1, sag && !sol ? 0.45 : 1];          // ileri; A/D ile o yana kıvrılır
  if (geri && !ileri) return [sag && !sol ? -0.45 : -1, sol && !sag ? -0.45 : -1];      // geri
  if (sol && !sag) return [-1, 1];                                                       // yerinde sola dön: sağ kürek ileri, sol geri
  if (sag && !sol) return [1, -1];
  return [0, 0];
}

// sandalla birlikte taşınanlar: su ağı (yakında sık örülü) ve sandalın gölgesini düşüren güneş ışığı
function sahneyiTasi(h) {
  su.position.set(h.x, 0, h.z);
  gunesIsigi.position.set(h.x + gunesYonu.x * 30, gunesYonu.y * 30, h.z + gunesYonu.z * 30);
  gunesIsigi.target.position.set(h.x, 0, h.z);
  gunesIsigi.target.updateMatrixWorld();
}

// --- ses ---
// Tarayıcılar sesi ancak ilk dokunuştan ya da tuştan sonra başlatır; ?ses=0 ile hiç açılmaz.
let ses = null, sesBaglam = null, sesKisik = P.get('ses') === '0', sesOlcer = null;
const sesDugme = document.getElementById('ses');
function sesiBaslat() {
  if (!basladi || sesBaglam || sesKisik || sabitZaman !== null) return;
  const Baglam = window.AudioContext || window.webkitAudioContext;
  if (!Baglam) return;
  sesBaglam = new Baglam(); ses = sesKur(sesBaglam, kosul);
  ses.ana.gain.setValueAtTime(0, sesBaglam.currentTime);
  if (hazir) ses.ana.gain.linearRampToValueAtTime(1.2, sesBaglam.currentTime + 1.5);      // perde daha kalkmadıysa kalkınca yükselir (kare)
  radyo.bagla(sesBaglam, ses.ana);
}
function sesiCevir() {
  sesKisik = !sesKisik;
  sesDugme.classList.toggle('kisik', sesKisik);
  if (!sesKisik && !sesBaglam) sesiBaslat();
  else if (ses) { const g = ses.ana.gain, an = sesBaglam.currentTime, v = g.value; g.cancelScheduledValues(an); g.setValueAtTime(v, an); g.setTargetAtTime(sesKisik ? 0 : 1.2, an, 0.15); }   // bekleyen yükselme silinir, yoksa susturmayı ezer
}
sesDugme.classList.toggle('kisik', sesKisik);
sesDugme.addEventListener('click', sesiCevir);
window.addEventListener('pointerdown', sesiBaslat, { capture: true });
// iPhone'da izin veren olay parmağın basması değil kalkmasıdır: basınca kurulup uykuda kalan ses orada uyandırılır
for (const ad of ['pointerup', 'touchend', 'click']) window.addEventListener(ad, () => { kilidiAc(); sesiBaslat(); if (sesBaglam && sesBaglam.state !== 'running' && document.visibilityState === 'visible') sesBaglam.resume().catch(() => {}); }, { capture: true });
window.addEventListener('keydown', (e) => { if (!basladi) return; if (e.code === 'KeyM' && !e.repeat) sesiCevir(); else sesiBaslat(); }, { capture: true });
document.addEventListener('visibilitychange', () => { if (!sesBaglam) return; if (document.visibilityState === 'visible') sesBaglam.resume(); else sesBaglam.suspend(); });
// --- radyo --- (denetimi radyodenetim.js'te; burada yalnız sahneye bağlanır) ?radyo=1|2|3… açık başlatır
const radyo = radyoDenetimKur({ acik: P.has('radyo') && P.get('radyo') !== '0', ist: Math.round(sayi('radyo', 1)) - 1 });
const _isin = new THREE.Raycaster(), _fare = new THREE.Vector2();
function radyoHedef(e) {
  if (!sandal) return null;
  _fare.set(e.clientX / window.innerWidth * 2 - 1, 1 - e.clientY / window.innerHeight * 2);
  _isin.setFromCamera(_fare, kamera); return sandal.radyo.hedef(_isin.ray);
}
const _radYer = new THREE.Vector3(), _bakis = new THREE.Vector3();
const radyoYonu = () => {
  sandal.radyo.kok.getWorldPosition(_radYer); const pan = sesYonu(_radYer.x, _radYer.z);
  kamera.getWorldDirection(_bakis); _radYer.sub(_kamYer).normalize(); return { pan, on: _bakis.dot(_radYer) };
};
const _kamYer = new THREE.Vector3();
// ortam sesleri için sandalın çevresi: köy ve mezra ne kadar uzakta, bakışa göre hangi yanda; kıyıya ne kadar var (metre); sandaldaki radyo; kıyıda çalan bestelerin yerleri
let _yerler = null;
function sesYeri(h) {
  const K = window.__gol.kiyi; _yerler ||= { koy: K.nokta(0, 20), mezra: K.nokta(-391, 20), muzik: Object.entries(ses.ortam.muzik?.noktalar || {}).map(([ad, l]) => [ad, l.map(([s, d]) => K.nokta(s, d))]) };
  const e = kamera.matrixWorld.elements, on = (dx, dz) => -(dx * e[8] + dz * e[10]) / ((Math.hypot(dx, dz) * Math.hypot(e[8], e[10])) || 1);      // 1 karşıda … -1 arkada; başın eğimi yönü değiştirmez
  const bilgi = (n) => ({ uzak: Math.hypot(n.x - h.x, n.z - h.z), pan: sesYonu(n.x, n.z), on: on(n.x - h.x, n.z - h.z) });
  // en yakın kıyının yönü: kıyıya uzaklığın azaldığı yön
  const u = K.kiyiUzakligi, dx = u(h.x - 6, h.z) - u(h.x + 6, h.z), dz = u(h.x, h.z - 6) - u(h.x, h.z + 6);
  const ucan = Object.fromEntries(kuslar.bireyler.map((b) => [b.ad, { uzak: Math.hypot(b.x - _kamYer.x, b.y - _kamYer.y, b.z - _kamYer.z), pan: sesYonu(b.x, b.z), on: on(b.x - h.x, b.z - h.z), cagri: b.cagri, ucuyor: b.ucuyor }]));
  return { kuslar: ucan, esinti: esinti.burada(h.x, h.z), koy: bilgi(_yerler.koy), mezra: bilgi(_yerler.mezra), kiyi: u(h.x, h.z), kiyiYon: { pan: sesYonu(h.x + dx * 50, h.z + dz * 50), on: on(dx, dz) }, radyo, muzik: Object.fromEntries(_yerler.muzik.map(([ad, l]) => [ad, l.map(bilgi)])) };
}
// bir noktanın, bakış yönüne göre sağda mı solda mı olduğu (-1 … +1)
function sesYonu(x, z) {
  kamera.getWorldPosition(_kamYer);
  const e = kamera.matrixWorld.elements, dx = x - _kamYer.x, dz = z - _kamYer.z, l = Math.hypot(dx, dz) || 1;
  return Math.max(-1, Math.min(1, (dx * e[0] + dz * e[2]) / l)) * 0.9;
}

// --- tam ekran ---
const dugme = document.getElementById('tamekran'), ipucu = document.getElementById('ipucu');
dugme.inert = sesDugme.inert = true;      // perde kalkana kadar Tab ile ulaşılıp görünmeden basılamaz
// iPhone'da sayfa tam ekran olamaz: düğme gizlenir, çift dokunuş bir şey yapmaz
const tamEkranVar = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
document.body.classList.toggle('tamekransiz', !tamEkranVar);
function tamEkran() {
  const d = document; if (!tamEkranVar) return;
  if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
  else { const el = d.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen).call(el).catch?.(() => {}); }
}
dugme.addEventListener('click', tamEkran);
tuval.addEventListener('dblclick', (e) => { if (!radyoHedef(e)) tamEkran(); });   // radyoya art arda basmak tam ekranı açmasın
let ipucuKalkti = false;
function ipucunuKaldir() { if (hazir && !ipucuKalkti) {   // yüklenirken basılan tuş sayılmaz
    ipucuKalkti = true; ipucu.classList.remove('gorunur'); } }

// --- kare ---
let kareSay = 0, olcumBas = 0, olcumKare = 0, hazir = false, sonKipirti = 0, hedefKare = 60, sonCizim = -1e9, yavasPencere = 0;
// ekranın yenileme aralığı: art arda çağrıların en kısalarından (çizilmeyen kareler de sayılır)
const rafAralik = []; let sonRaf = 0;
// Kareler sürekli gecikirken kısa aralık hiç gelmez, ölçüm yanıltır: o zaman son geçerli ölçüm kullanılır.
let bilinenAdim = 0, bolSay = 0, bolAdim = 0;
// kart, çizim işini payla bitiriyor mu: arada bir kareye im konur, süre dolunca bakılır
const cikis = geriCikis(); let imSay = 0, cikilacak = 0;
function erkenBittiMi() {
  if (kaliteSabit || sabitZaman !== null || K.olcek >= tavanOlcek || ++imSay < 15) return; imSay = 0;
  const gl = renderer.getContext(), im = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!im) return; gl.flush();
  setTimeout(() => {
    const oldu = gl.getSyncParameter(im, gl.SYNC_STATUS) === gl.SIGNALED; gl.deleteSync(im); if (document.visibilityState !== 'visible') return;
    const y = cikis.bitti(oldu, K.olcek, tavanOlcek, performance.now()); if (y !== null) cikilacak = y;      // tuval burada büyütülürse silinir ve boş görünür: bir sonraki çizimden hemen önce büyütülür (kare)
  }, hedefKare === 30 ? 22 : 13);
}
function olcekKoy(v, not) { K.olcek = v; K.ayna = aynaOrani(v); boyutla(); cikilacak = 0; kaliteAdi = 'kendiliğinden: ölçek ' + v.toFixed(2) + ' (' + not + ')'; window.__gol.kalite = kaliteAdi; olcumBas = Math.max(olcumBas, performance.now() + 1000); olcumKare = 0; yavasPencere = 0; }
const ekranAdimi = () => { if (rafAralik.length >= 30) { const l = [...rafAralik].sort((a, b) => a - b), e = l[Math.floor(l.length * 0.1)]; if (e <= 21) bilinenAdim = Math.max(4, e); } return bilinenAdim; };
// 30 kareye kilitliyken yavaş sayılacak ortalama: olağan aralığın (60 Hz'de 33,3, 50 Hz'de 40 ms) %13 üstü; adım bilinmiyorsa 45 ms
const kilitEsigi = () => { const e = ekranAdimi(); return e ? Math.ceil(27 / e - 0.02) * e * 1.13 : 45; };
function kare(zamanMs) {
  if (sonRaf && zamanMs - sonRaf > 3) { rafAralik.push(zamanMs - sonRaf); if (rafAralik.length > 120) rafAralik.shift(); } sonRaf = zamanMs;
  // 30 kare hedefinde iki ekran yenilemesinden birinde çizilir (eşit aralık)
  if (hedefKare === 30 && sabitZaman === null) { if (zamanMs - sonCizim < 27) return; }
  // hızlı ekranda (120, 144 Hz …) her yenilemede değil, 60–80 kareye düşen eşit aralıkla çizilir: kartın işi yarıya iner
  if (hedefKare === 60 && sabitZaman === null) { if (++bolSay >= 30) { bolSay = 0; const l = [...rafAralik].sort((a, b) => a - b); bolAdim = l.length >= 30 ? l[l.length >> 1] : 0; } const n = bolen(bolAdim); if (n > 1 && zamanMs - sonCizim < (n - 0.5) * bolAdim) return; }
  if (cikilacak) olcekKoy(cikilacak, 'geri çıktı');
  // çizilen karelerin aralığı (sınama için son 600 kare tutulur)
  if (window.__gol) { const k = window.__gol.kareler || (window.__gol.kareler = []); k.push(zamanMs - sonCizim); if (k.length > 600) k.shift(); }
  sonCizim = zamanMs;
  saat.update(zamanMs);
  const dt = Math.min(saat.getDelta(), 0.1);
  const t = sabitZaman !== null ? sabitZaman : saat.getElapsed();

  // yumuşak bakış
  const y = 1 - Math.exp(-dt * 14);
  durum.yaw += (durum.hYaw - durum.yaw) * (sabitZaman !== null ? 1 : y);
  durum.pitch += (durum.hPitch - durum.pitch) * (sabitZaman !== null ? 1 : y);
  kamera.rotation.set(durum.pitch, -durum.yaw, 0);

  // sandal: zaman dondurulmuşsa (?t=) yalnız elle ilerletilir
  let ara = 1;
  if (sabitZaman === null) { hareket.d.girdi = kurekKomutu(); ara = hareket.ilerlet(dt); }
  const h = hareket.ara(ara);
  if (hazir && sabitZaman === null) { sandal.sallanma.kat = esinti.guncelle(dt, h.x, h.z); bulut.guncelle(dt, h.x, h.z); alcakU.alcakSaat.value += dt; }
  if (cevre.alcakSis) { const a = alcakU.alcak.value; a.y = h.x; a.z = h.z; a.w += (0.55 + 0.4 * Math.min(1, Math.abs(h.v)) - a.w) * (sabitZaman !== null ? 1 : 1 - Math.exp(-dt / 2)); }
  sandal.guncelle(t, kamera, h);
  sahneyiTasi(h);
  kamera.getWorldPosition(_kamYer);
  if (hazir && sabitZaman === null) { const v = h.v * hareket.carpan; kuslar.guncelle(dt, { x: h.x, z: h.z, vx: Math.sin(h.az) * v, vz: -Math.cos(h.az) * v }, h.az + durum.yaw); }
  for (const p of canli) p.guncelle(t, _kamYer, kamera);

  // olaylar: küreğin suya girişi, çıkışı, gövdenin izi, durunca balık → sudaki halkalar
  const simT = hareket.d.zaman;
  if (hazir && sabitZaman === null) { const o = balik.guncelle(hareket.d, h.az + durum.yaw); if (o) { o.t = simT; hareket.d.olaylar.push(o); } }
  for (const o of hareket.d.olaylar) { iz.olay(o, o.t); if (ses && !sesKisik) ses.olay(o, sesYonu(o.x, o.z)); }
  hareket.d.olaylar.length = 0;
  // sandal dururken de bordaya vuran küçük kıpırtılar
  if (simT - sonKipirti > 1.3) {
    sonKipirti = simT + Math.random() * 0.9;
    const yan = Math.random() < 0.5 ? -1 : 1, w = hareket.dunya(yan * (0.45 + Math.random() * 0.2), -1.6 + Math.random() * 2.6);
    iz.olay({ tur: 'kipirti', x: w.x, z: w.z, guc: 0.6 + Math.random() * 0.6 }, simT);
  }
  iz.ciz(renderer, h.x, h.z, simT);
  if (ses && !sesKisik) {
    const kr = hareket.d.kurek.map((k) => { const p = hareket.palaYeri(k), w = hareket.dunya(p.xb, p.zb); return { guc: Math.min(1, Math.pow(Math.abs(k.bagilHiz) / 2.2, 2)) * k.dalma, pan: sesYonu(w.x, w.z) }; });
    ses.guncelle(dt, h.v, kr, undefined, sesYeri(h));
  }

  radyo.guncelle(dt, sandal.radyo, radyoYonu);

  su.material.uniforms.zaman.value = t;
  renderer.render(scene, kamera);
  if (hazir) erkenBittiMi();

  kareSay++;
  if (!hazir && kareSay >= 4) {
    hazir = true; window.__hazir = true;
    const perde = document.getElementById('perde');
    if (sabitZaman !== null) perde.style.transition = 'none';
    perde.classList.add('kalkti');
    dugme.inert = sesDugme.inert = false; dugme.classList.add('gorunur'); sesDugme.classList.add('gorunur'); dokunma.goster();
    if (!P.has('yaw')) { if (dokunma.dokunmatik) ipucu.textContent = 'Bakmak için sürükleyin · Kürek için soldaki halkayı itin · Radyo için radyoya dokunun'; ipucu.classList.add('gorunur'); setTimeout(ipucunuKaldir, 9000); }
    if (ses && !sesKisik) { ses.ana.gain.setValueAtTime(0, sesBaglam.currentTime); ses.ana.gain.linearRampToValueAtTime(1.2, sesBaglam.currentTime + 2.5); }
    olcumBas = zamanMs + 5000; olcumKare = 0;   // ilk beş saniye ölçülmez
    if (sabitZaman === null && P.get('ses') !== '0') radyo.hazirla();
  }
  // güvenlik ağı: çalışırken kare süresi belirgin biçimde uzarsa çözünürlük biraz daha düşer
  if (hazir && !kaliteSabit && sabitZaman === null) {
    if (zamanMs >= olcumBas) olcumKare++;
    const gecen = zamanMs - olcumBas;
    if (gecen > 4000) {
      const ort = gecen / olcumKare;
      // tek bir yavaş pencere sayılmaz (açılıştaki derleme, sekmenin arkada kalması); art arda iki pencere gerekir
      // 60 kare hedefinde kareler yetişmiyorsa önce 30'a kilitlenir (eşik 24: 50 Hz ekranda olağan aralık 20 ms'dir)
      const esik = kilitEsigi(), yavas = hedefKare === 60 ? ort > 24 : ort > esik;      // eşik her pencerede hesaplanır ki ekran adımı 60 kare hedefindeyken de öğrenilsin
      yavasPencere = yavas && document.visibilityState === 'visible' ? yavasPencere + 1 : 0;
      if (yavasPencere >= 2 && K.olcek > secilenOlcek) { cikis.indi(performance.now()); olcekKoy(secilenOlcek, 'çıkılan basamak tutmadı'); }      // önce, sonradan çıkılan çözünürlük geri alınır
      else if (yavasPencere >= 2 && hedefKare === 60) { yavasPencere = 0; hedefKare = 30; kaliteAdi += ' → 30 kareye kilitlendi'; }
      else if (yavasPencere >= 2 && K.olcek > 0.55) {
        yavasPencere = 0;
        K.olcek = Math.max(0.5, Math.round(K.olcek * 0.85 * 20) / 20); K.ayna = aynaOrani(K.olcek); cikis.indi(performance.now());
        boyutla();
        kaliteAdi = 'kendiliğinden: ölçek ' + K.olcek.toFixed(2) + ' (çalışırken düşürüldü)';
        console.info('Göl: çözünürlük düşürüldü →', K.olcek.toFixed(2), '(ortalama kare ' + ort.toFixed(0) + ' ms)');
      }
      window.__gol.kareMs = ort; window.__gol.kalite = kaliteAdi;
      olcumBas = zamanMs; olcumKare = 0;
    }
  }
}

// Seçim ekranı açıksa sahne seçimden sonra kurulur; ses o dokunuşla, seçilen koşulla başlar.
girince((k) => { kosul = k; basladi = true; sesiBaslat(); });
// Düğmeye bu dosya inmeden basıldıysa dinleyen daha yoktu: seçim buradan alınır, ses ilk tuşta ya da dokunuşta başlar.
secim.then((k) => { if (k) { kosul = k; basladi = true; } return kur(); }).catch((e) => { console.error(e); document.querySelector('#perde p').textContent = 'Sahne açılamadı.'; });
