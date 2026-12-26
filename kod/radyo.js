// Sandaldaki radyo: bir çalgı yapımcısının elinden çıkmış gibi. Ceviz gövde, eş ortadan açılmış ladin ön yüz, lavta gülü gibi oyulmuş
// hoparlör, ip kakma, yarım ay kadran, tornada çekilmiş düğmeler, elde dikilmiş deri kulp. Bütün hacimler ve resimler kodla.
// Kadranda yalnız sayılar var (yer ya da istasyon adı yok). Yerel eksen: taban y = 0, ön yüz +Z.
import * as THREE from 'three';
import { pusBagla } from './hava.js';

const W = 0.262, OMUZ = 0.126, H = 0.172, D = 0.084, KEN = 0.0098;                    // KEN: ön yüzün gövde kenarından payı
const GUL = { x: -0.0600, y: 0.0730, r: 0.0425 }, KADRAN = { x: 0.0610, y: 0.0760, r: 0.0480 }, SES = { x: 0.0350, y: 0.0390, r: 0.0140 }, ARA = { x: 0.0890, y: 0.0390, r: 0.0180 };

function resim(w, h, ciz) { const c = document.createElement('canvas'); c.width = w; c.height = h; ciz(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
// gövdenin dış çizgisi: düz omuzlar, yayvan kemer. o: içeri pay. s: Shape, Path ya da tuval bağlamı
function cizgi(s, o = 0) {
  const w = W / 2 - o, a = o, hs = OMUZ, hp = H - o, r = 0.013;
  s.moveTo(-w + r, a); s.lineTo(w - r, a); s.quadraticCurveTo(w, a, w, a + r); s.lineTo(w, hs); s.bezierCurveTo(w, hs + 0.024, w * 0.62, hp, 0, hp); s.bezierCurveTo(-w * 0.62, hp, -w, hs + 0.024, -w, hs); s.lineTo(-w, a + r); s.quadraticCurveTo(-w, a, -w + r, a); return s;
}
const levha = (sekil, kal, pah, bol = 2, egri = 13) => new THREE.ExtrudeGeometry(sekil, { depth: kal - 2 * pah, bevelEnabled: pah > 0, bevelThickness: pah, bevelSize: pah, bevelOffset: -pah, bevelSegments: bol, curveSegments: egri });

// parlak: sahnenin ışık ölçüsü (kadran ışığı pozlamaya göre ayarlanır)
export function radyoKur({ parlak = 1, istasyonSayisi = 3 } = {}) {
  const kok = new THREE.Group(); kok.name = 'Radyo';
  let t = 9241; const r = () => { t = (Math.imul(t, 1664525) + 1013904223) >>> 0; return t / 4294967296; };

  // --- resimler ---
  const cevizR = resim(512, 256, (g, w, h) => {
    g.fillStyle = '#5a3219'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) { const y = r() * h, k = r(); g.strokeStyle = k < 0.62 ? `rgba(30,13,5,${0.10 + 0.24 * r()})` : `rgba(158,98,52,${0.08 + 0.18 * r()})`; g.lineWidth = 0.6 + 2.2 * r(); g.beginPath(); const f = 0.004 + 0.006 * r(), a = 2 + 8 * r(), p = r() * 7; for (let x = 0; x <= w; x += 16) g.lineTo(x, y + a * Math.sin(x * f + p)); g.stroke(); }
  });
  // ön yüz: ladin; damarlar dik, sol yarı sağın aynası. Kakmalar aynı resme işlenir.
  const EN = W - 2 * KEN, BOY = H - 2 * KEN, PX = 1024 / EN;
  const onR = resim(1024, Math.round(BOY * PX), (g, w, h) => {
    g.fillStyle = '#d3a05a'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w / 2;) { const k = x / (w / 2), a = 0.16 + 0.26 * r(), sal = 1.5 * r(), p = r() * 6; for (const yan of [-1, 1]) { g.strokeStyle = `rgba(112,62,20,${a})`; g.lineWidth = 0.8 + 1.6 * r() * (0.6 + k); g.beginPath(); for (let y = 0; y <= h; y += 24) g.lineTo(w / 2 + yan * (x + sal * Math.sin(y * 0.006 + p)), y); g.stroke(); } x += 3.2 + 7.5 * k * (0.7 + 0.6 * r()); }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,226,170,${0.04 + 0.10 * r()})`; const x = r() * w, y = r() * h; g.fillRect(x, y, 6 + 26 * r(), 1 + 1.4 * r()); }      // ladinin ipeksi enine parıltısı
    // koordinatları metreye çevir (y yukarı)
    g.setTransform(PX, 0, 0, -PX, w / 2, h + KEN * PX); g.lineJoin = 'round';
    const dis = (o) => { g.beginPath(); cizgi(g, KEN + o); g.closePath(); };
    // eskiyen cila: kenarlarda ve düğmelerin çevresinde koyu
    for (let i = 0; i < 9; i++) { dis(0); g.lineWidth = 0.004 + i * 0.0045; g.strokeStyle = 'rgba(88,44,12,.050)'; g.stroke(); }
    for (const d of [SES, ARA, KADRAN]) for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(d.x, d.y, d.r + 0.002 + i * 0.0018, 0, 7); g.fillStyle = 'rgba(84,42,12,.055)'; g.fill(); }
    // ip kakma: iki koyu çizgi arasında çapraz kesilmiş açık-koyu parçalar
    const ip = (yol) => { yol(); g.lineWidth = 0.0040; g.strokeStyle = '#1c0f07'; g.stroke(); yol(); g.lineWidth = 0.0027; g.strokeStyle = '#ecd3a0'; g.stroke(); yol(); g.lineWidth = 0.0027; g.strokeStyle = '#6e3416'; g.setLineDash([0.0019, 0.0021]); g.stroke(); g.setLineDash([]); };
    ip(() => dis(0.0050));
    dis(0.0092); g.lineWidth = 0.0006; g.strokeStyle = '#2a160a'; g.stroke();
    ip(() => { g.beginPath(); g.arc(GUL.x, GUL.y, GUL.r + 0.0042, 0, Math.PI * 2); });
    for (const q of [0.0017, 0.0075]) { g.beginPath(); g.arc(GUL.x, GUL.y, GUL.r + q, 0, Math.PI * 2); g.lineWidth = 0.0006; g.strokeStyle = '#2a160a'; g.stroke(); }
    // kemerin altında küçük kakma: iki tepe, bir sandal, su
    g.translate(0, 0.1385); const tepe = (renk, n) => { g.fillStyle = renk; g.beginPath(); g.moveTo(n[0], 0.0022); for (let i = 1; i < n.length; i += 4) g.quadraticCurveTo(n[i], n[i + 1], n[i + 2], n[i + 3]); g.closePath(); g.fill(); };
    tepe('#b0713a', [-0.0010, 0.0100, 0.0175, 0.0215, 0.0022]); tepe('#6a3a1b', [-0.0215, -0.0125, 0.0160, -0.0050, 0.0060, 0.0010, 0.0085, 0.0095, 0.0022]);
    g.fillStyle = '#1d0e06'; g.beginPath(); g.moveTo(-0.0085, -0.0012); g.quadraticCurveTo(0, -0.0082, 0.0090, -0.0006); g.quadraticCurveTo(0, -0.0028, -0.0085, -0.0012); g.fill();
    g.strokeStyle = '#1d0e06'; g.lineWidth = 0.0006; g.beginPath(); g.moveTo(-0.0014, -0.0018); g.lineTo(-0.0092, -0.0066); g.moveTo(0.0018, -0.0018); g.lineTo(0.0096, -0.0064); g.stroke();
    g.lineCap = 'round'; for (const [x0, x1, y, k] of [[-0.0210, -0.0115, -0.0036, '#fff4da'], [0.0120, 0.0205, -0.0030, '#fff4da'], [-0.0160, -0.0040, -0.0080, '#1d0e06'], [0.0010, 0.0150, -0.0084, '#fff4da']]) { g.strokeStyle = k; g.lineWidth = 0.0008; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); }
  });
  const bezR = resim(128, 128, (g, w, h) => { g.fillStyle = '#2e1d10'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { const k = 0.6 + 0.6 * r(), u = ((x + y) / 4) % 2; g.fillStyle = u ? `rgb(${112 * k | 0},${74 * k | 0},${38 * k | 0})` : `rgb(${58 * k | 0},${36 * k | 0},${20 * k | 0})`; g.fillRect(x, y, 3, 3); } });
  const bezI = resim(64, 64, (g) => { const d = g.createRadialGradient(32, 32, 2, 32, 32, 32); d.addColorStop(0, '#e08a34'); d.addColorStop(0.55, '#7a3a10'); d.addColorStop(1, '#150802'); g.fillStyle = d; g.fillRect(0, 0, 64, 64); });
  // yarım ay kadran: sararmış kâğıt, elle yazılmış sayılar; ışık arkadan vurur
  const kadranCiz = (isikli) => (g, w, h) => {
    const d = g.createRadialGradient(w / 2, h, 20, w / 2, h, w / 2); if (isikli) { d.addColorStop(0, '#f2a83e'); d.addColorStop(0.6, '#c8711c'); d.addColorStop(1, '#5a2806'); } else { d.addColorStop(0, '#e6d3a4'); d.addColorStop(0.75, '#d6bd86'); d.addColorStop(1, '#a98550'); } g.fillStyle = d; g.fillRect(0, 0, w, h);
    if (!isikli) for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(96,58,20,${0.04 + 0.10 * r()})`; g.beginPath(); g.arc(r() * w, r() * h, 0.6 + 2.6 * r() * r(), 0, 7); g.fill(); }
    g.translate(w / 2, h - 18); const R = w / 2; g.strokeStyle = g.fillStyle = isikli ? '#1c0a00' : '#2a170b'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const yay = (q, k) => { g.lineWidth = k; g.beginPath(); g.arc(0, 0, R * q, -Math.PI * 0.955, -Math.PI * 0.045); g.stroke(); }; yay(0.94, 2); yay(0.66, 2.5); yay(0.62, 1.2); yay(0.30, 1.5);
    for (let i = 0; i <= 48; i++) { const a = -Math.PI * (0.93 - 0.86 * i / 48), b = i % 8 === 0, q0 = 0.66, q1 = b ? 0.735 : i % 4 === 0 ? 0.71 : 0.69; g.lineWidth = b ? 3.5 : 1.6; g.beginPath(); g.moveTo(Math.cos(a) * R * q0, Math.sin(a) * R * q0); g.lineTo(Math.cos(a) * R * q1, Math.sin(a) * R * q1); g.stroke(); }
    const yaz = (l, q, f) => l.forEach((s, i) => { const a = -Math.PI * (0.93 - 0.86 * i / (l.length - 1)); g.save(); g.rotate(a + Math.PI / 2); g.translate(0, -R * q); g.rotate((r() - 0.5) * 0.05); g.font = f; g.fillText(s, 0, 0); g.restore(); });
    yaz(['55', '65', '80', '100', '120', '140', '160'], 0.835, 'italic bold 44px Georgia, serif'); yaz(['6', '7', '9', '11', '13', '15', '18'], 0.51, 'italic 34px Georgia, serif');
    for (let i = 0; i <= 18; i++) { const a = -Math.PI * i / 18; g.lineWidth = 1; g.beginPath(); g.moveTo(Math.cos(a) * R * 0.10, Math.sin(a) * R * 0.10); g.lineTo(Math.cos(a) * R * 0.27, Math.sin(a) * R * 0.27); g.stroke(); }
  };
  const kadranR = resim(640, 340, kadranCiz(false)), kadranI = resim(640, 340, kadranCiz(true));
  // kulp: yağlı deri, iki kenarında mumlu iplik dikişi
  const deriR = resim(1024, 96, (g, w, h) => {
    g.fillStyle = '#6a3a1c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { g.fillStyle = r() < 0.55 ? `rgba(34,14,4,${0.05 + 0.13 * r()})` : `rgba(190,120,66,${0.04 + 0.10 * r()})`; g.beginPath(); g.ellipse(r() * w, r() * h, 1 + 6 * r(), 0.8 + 2 * r(), r() * 3, 0, 7); g.fill(); }
    const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, 'rgba(20,8,2,.72)'); d.addColorStop(0.12, 'rgba(20,8,2,0)'); d.addColorStop(0.88, 'rgba(20,8,2,0)'); d.addColorStop(1, 'rgba(20,8,2,.72)'); g.fillStyle = d; g.fillRect(0, 0, w, h);
    for (const y of [17, h - 17]) { g.strokeStyle = 'rgba(24,10,3,.55)'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = 6; x < w; x += 25) { g.strokeStyle = '#e4cf9c'; g.lineWidth = 4.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y + 1.6 * (r() - 0.5) + 1.5); g.lineTo(x + 15 + 2 * r(), y + 1.6 * (r() - 0.5) - 1.5); g.stroke(); } }
  });

  // --- malzemeler ---
  const M = (o) => pusBagla(new THREE.MeshStandardMaterial(o));
  cevizR.wrapS = cevizR.wrapT = THREE.RepeatWrapping; cevizR.repeat.set(3.4, 6.5);
  const ceviz = M({ map: cevizR, roughness: 0.34, metalness: 0 }), ladin = M({ map: onR, color: 0xc4a582, roughness: 0.36, metalness: 0 }), abanoz = M({ color: 0x1b0f08, roughness: 0.30, metalness: 0 }), akca = M({ color: 0xd9b57c, roughness: 0.42, metalness: 0 });
  const oyma = M({ color: 0x8c5427, roughness: 0.40, metalness: 0 }), torna = M({ color: 0x4a2411, roughness: 0.24, metalness: 0 }), sedef = M({ color: 0xe9e6da, roughness: 0.16, metalness: 0.15 });
  const pirinc = M({ color: 0xb58d48, roughness: 0.30, metalness: 0.92, side: THREE.DoubleSide }), deri = M({ map: deriR, roughness: 0.62, metalness: 0, side: THREE.DoubleSide }), celik = M({ color: 0x17233c, roughness: 0.25, metalness: 0.7 });
  const bez = M({ map: bezR, roughness: 1, metalness: 0, emissive: 0xffffff, emissiveMap: bezI, emissiveIntensity: 0 }), kadranM = M({ map: kadranR, color: 0xd6c8b0, roughness: 0.34, metalness: 0, emissive: 0xffffff, emissiveMap: kadranI, emissiveIntensity: 0 });

  const ekle = (geo, m, x = 0, y = 0, z = 0, ana = kok) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; ana.add(o); return o; };
  const yay = (geo, w, h, x, y) => { const p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (p.getX(i) - x) / w + 0.5, (p.getY(i) - y) / h + 0.5); return geo; };
  const daire = (x, y, q) => { const p = new THREE.Path(); p.absarc(x, y, q, 0, Math.PI * 2, false); return p; };

  // --- gövde: ceviz; yanlarda ve üstte iki sıra akçaağaç şerit ---
  ekle(levha(cizgi(new THREE.Shape()), D, 0.006, 3), ceviz, 0, 0, -D / 2 + 0.006);
  for (const z of [-0.027, 0.0235]) for (const [o, k, m] of [[-0.0004, 0.0046, abanoz], [-0.0007, 0.0022, akca]]) ekle(levha(cizgi(new THREE.Shape(), o), k, 0), m, 0, 0, z - k / 2);
  // --- ön yüz: abanoz çerçeve, üstünde gülün yeri kesilmiş ladin levha ---
  const ON = D / 2, YUZ = ON + 0.0052;
  ekle(levha(cizgi(new THREE.Shape(), KEN - 0.0030), 0.0040, 0.0010), abanoz, 0, 0, ON - 0.0015);
  { const s = cizgi(new THREE.Shape(), KEN); s.holes.push(daire(GUL.x, GUL.y, GUL.r)); ekle(yay(new THREE.ExtrudeGeometry(s, { depth: 0.0032, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelOffset: -0.0008, bevelSegments: 1, curveSegments: 24 }), EN, BOY, 0, H / 2), ladin, 0, 0, YUZ - 0.0040); }
  // --- gül: tek parça tahtadan oyulmuş kafes; arkasında ışığı sızdıran bez ---
  ekle(yay(new THREE.CircleGeometry(GUL.r, 40), GUL.r * 2, GUL.r * 2, 0, 0), bez, GUL.x, GUL.y, ON + 0.0028);
  {
    const s = new THREE.Shape(Array.from({ length: 48 }, (_, i) => new THREE.Vector2(Math.cos(i * Math.PI / 24), Math.sin(i * Math.PI / 24)).multiplyScalar(GUL.r - 0.0001)));
    const yaprak = (q0, q1, en, a, sis = 0.5) => { const p = new THREE.Path(), c = Math.cos(a), n = Math.sin(a), k = (q, e) => [c * q - n * e, n * q + c * e], m = q0 + (q1 - q0) * sis; p.moveTo(...k(q0, 0)); p.quadraticCurveTo(...k(m, en), ...k(q1, 0)); p.quadraticCurveTo(...k(m, -en), ...k(q0, 0)); s.holes.push(p); };
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; yaprak(0.0066, 0.0212, 0.0082, a); yaprak(0.0128, 0.0224, 0.0052, a + Math.PI / 6, 0.6); }
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; yaprak(0.0240, 0.0352, 0.0088, a + Math.PI / 12, 0.36); const p = new THREE.Path(), c = Math.cos(a), n = Math.sin(a); p.absarc(c * 0.0258, n * 0.0258, 0.0014, 0, Math.PI * 2, false); s.holes.push(p); }
    for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12 + Math.PI / 24, p = new THREE.Path(); p.absarc(Math.cos(a) * 0.0385, Math.sin(a) * 0.0385, 0.0017, 0, Math.PI * 2, false); s.holes.push(p); }
    ekle(new THREE.ExtrudeGeometry(s, { depth: 0.0012, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: 0.0005, bevelOffset: 0, bevelSegments: 1, curveSegments: 5 }), oyma, GUL.x, GUL.y, ON + 0.0034);
    ekle(new THREE.SphereGeometry(0.0036, 16, 8), sedef, GUL.x, GUL.y, YUZ - 0.0002).scale.z = 0.45;
  }
  // --- kadran ---
  const ay = (q, S = THREE.Shape) => { const s = new S(); s.moveTo(q, 0); s.absarc(0, 0, q, 0, Math.PI, false); s.lineTo(-q, -0.0030); s.lineTo(q, -0.0030); s.lineTo(q, 0); return s; };
  ekle(yay(new THREE.ShapeGeometry(ay(KADRAN.r), 30), KADRAN.r * 2, KADRAN.r + 0.003, 0, KADRAN.r / 2 - 0.0015), kadranM, KADRAN.x, KADRAN.y, YUZ + 0.0003);
  { const s = new THREE.Shape(), q = KADRAN.r + 0.0032; s.moveTo(q, 0); s.absarc(0, 0, q, 0, Math.PI, false); s.lineTo(-q, -0.0062); s.lineTo(q, -0.0062); s.lineTo(q, 0); s.holes.push(ay(KADRAN.r, THREE.Path)); ekle(new THREE.ExtrudeGeometry(s, { depth: 0.0022, bevelEnabled: true, bevelThickness: 0.0009, bevelSize: 0.0007, bevelSegments: 1, curveSegments: 22 }), pirinc, KADRAN.x, KADRAN.y, YUZ); }
  const igne = new THREE.Group(); igne.position.set(KADRAN.x, KADRAN.y + 0.0012, YUZ + 0.0022); kok.add(igne);
  { const s = new THREE.Shape(); s.moveTo(-0.0013, -0.004); s.lineTo(-0.0009, 0.030); s.lineTo(0, KADRAN.r * 0.88); s.lineTo(0.0009, 0.030); s.lineTo(0.0013, -0.004); ekle(new THREE.ExtrudeGeometry(s, { depth: 0.0008, bevelEnabled: false }), celik, 0, 0, 0, igne).castShadow = false; ekle(new THREE.CylinderGeometry(0.0034, 0.0040, 0.0026, 18).rotateX(Math.PI / 2), pirinc, 0, 0, 0.0008, igne).castShadow = false; }
  // --- düğmeler: tornada çekilmiş, tabanda pirinç bilezik, ortada sedef ---
  const dugme = ({ x, y, r: q }) => {
    const g = new THREE.Group(); g.position.set(x, y, YUZ); kok.add(g);
    const pr = [[0, 0.0168], [0.30, 0.0166], [0.52, 0.0172], [0.66, 0.0160], [0.74, 0.0140], [0.80, 0.0146], [0.92, 0.0126], [1, 0.0092], [1, 0.0060], [0.90, 0.0038], [0.94, 0.0010], [0.94, 0]].map(([a, z]) => new THREE.Vector2(a * q, z)).reverse();
    ekle(new THREE.LatheGeometry(pr, 24).rotateX(Math.PI / 2), torna, 0, 0, 0, g); ekle(new THREE.TorusGeometry(q * 1.04, 0.0013, 6, 26), pirinc, 0, 0, 0.0008, g);
    ekle(new THREE.SphereGeometry(q * 0.24, 14, 6), sedef, 0, 0, 0.0164, g).scale.z = 0.35; ekle(new THREE.BoxGeometry(0.0015, q * 0.34, 0.0010), akca, 0, q * 0.50, 0.0169, g); return g;
  };
  const araD = dugme(ARA), sesD = dugme(SES);
  // --- kulp: gövdenin kemerini aşan dikişli deri; uçlarında pirinç kabaralar ---
  {
    const nk = cizgi(new THREE.Shape()).getPoints(40), ustY = (x) => { for (let i = 1; i < nk.length; i++) { const a = nk[i - 1], b = nk[i]; if (a.y > OMUZ - 0.001 && b.y > OMUZ - 0.001 && (a.x - x) * (b.x - x) <= 0 && a.x !== b.x) return a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x); } return OMUZ; };
    const u = 0.104, e = new THREE.CatmullRomCurve3([[-u - 0.012, 0.0015], [-u, 0.0018], [-u + 0.014, 0.0040], [-0.062, 0.0205], [-0.028, 0.0265], [0.004, 0.0272], [0.034, 0.0258], [0.066, 0.0195], [u - 0.014, 0.0040], [u, 0.0018], [u + 0.012, 0.0015]].map(([x, y]) => new THREE.Vector3(x, ustY(x) + y, 0)));
    const N = 60, KA = 0.0030, poz = [], uv = [], diz = [], q = new THREE.Vector3(), tg = new THREE.Vector3();
    for (let i = 0; i <= N; i++) {
      const s = i / N; e.getPointAt(s, q); e.getTangentAt(s, tg); const nx = -tg.y, ny = tg.x, uclar = Math.min(1, Math.min(s, 1 - s) * 30), en = (0.0112 + 0.0004 * Math.sin(s * 19)) * (0.55 + 0.45 * Math.sqrt(uclar)), kay = 0.0005 * Math.sin(s * 11 + 1);
      const kose = [[-en, KA / 2, 0], [en, KA / 2, 1], [en, KA / 2, 0.985], [en, -KA / 2, 1], [en, -KA / 2, 1], [-en, -KA / 2, 0], [-en, -KA / 2, 0], [-en, KA / 2, 0.015]];
      for (const [z, h, v] of kose) { poz.push(q.x + nx * h, q.y + ny * h, z + kay); uv.push(s, v); }
      if (i < N) for (let k = 0; k < 8; k += 2) { const a = i * 8 + k; diz.push(a, a + 1, a + 9, a, a + 9, a + 8); }
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(diz); G.computeVertexNormals(); ekle(G, deri);
    for (const y of [-1, 1]) for (const z of [-0.0052, 0.0052]) { const o = ekle(new THREE.SphereGeometry(0.0036, 10, 5), pirinc, y * u, ustY(u) + 0.0036, z); o.scale.y = 0.62; o.rotation.z = -y * 0.62; }
  }
  // --- anten: pirinç, üç boğum; dibinde torna bilezik, ucunda sedef boncuk ---
  {
    const a = new THREE.Group(); a.position.set(W / 2 - 0.020, OMUZ + 0.010, -D / 2 + 0.013); a.rotation.set(-0.20, 0, -0.50); kok.add(a);
    let y = 0; for (const [q, l] of [[0.0028, 0.115], [0.0020, 0.105], [0.0013, 0.095]]) { ekle(new THREE.CylinderGeometry(q, q, l, 10), pirinc, 0, y + l / 2, 0, a); y += l; ekle(new THREE.CylinderGeometry(q * 1.25, q * 1.25, 0.003, 10), pirinc, 0, y - 0.0015, 0, a); }
    ekle(new THREE.SphereGeometry(0.0042, 14, 10), sedef, 0, y + 0.002, 0, a); ekle(new THREE.LatheGeometry([[0, 0.012], [0.0042, 0.011], [0.0052, 0.007], [0.0046, 0.004], [0.0072, 0.001], [0.0074, -0.006]].map(([x, z]) => new THREE.Vector2(x, z)).reverse(), 20), torna, 0, 0, 0, a);
  }

  // Kıpırdamayan parçalar malzemesine göre tek örgüde birleşir; gölgeyi yalnız gövde, kulp ve anten düşürür
  {
    kok.updateMatrixWorld(true); const kume = new Map(), oynak = new Set([igne, araD, sesD]);
    kok.traverse((o) => { if (!o.isMesh) return; if (oynak.has(o.parent)) { o.castShadow = false; return; } if (!kume.has(o.material)) kume.set(o.material, []); kume.get(o.material).push(o); });
    for (const [m, liste] of kume) {
      const dizi = { position: [], normal: [], uv: [] };
      for (const o of liste) { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld); for (const ad in dizi) for (const v of g.attributes[ad].array) dizi[ad].push(v); g.dispose(); o.geometry.dispose(); o.removeFromParent(); }
      const g = new THREE.BufferGeometry(); for (const ad in dizi) g.setAttribute(ad, new THREE.Float32BufferAttribute(dizi[ad], ad === 'uv' ? 2 : 3));
      ekle(g, m).castShadow = m === ceviz || m === deri || m === pirinc;
    }
  }

  // --- durum: ışık, iğne, düğme ---
  const YER = Array.from({ length: istasyonSayisi }, (_, i) => (istasyonSayisi < 2 ? 0 : -0.62 + 1.30 * i / (istasyonSayisi - 1)));   // iğnenin istasyonlardaki yeri (-1 sol uç, +1 sağ uç)
  let isik = 0, yer = YER[0], don = 0.4;
  function guncelle(dt, acik, ist) {
    const k = (h) => 1 - Math.exp(-dt * h);
    isik += ((acik ? 1 : 0) - isik) * k(acik ? 3.2 : 9); yer += (YER[ist % YER.length] - yer) * k(5.5); don += ((acik ? -0.9 : 0.4) - don) * k(12);
    kadranM.emissiveIntensity = 1.15 * parlak * isik; bez.emissiveIntensity = 0.85 * parlak * isik;
    igne.rotation.z = -yer * 1.35; araD.rotation.z = -yer * 3.4; sesD.rotation.z = 1.6 + don;
  }
  guncelle(1, false, 0);

  // Bakış ışını radyoya değiyor mu: 'istasyon' (kadran ve büyük düğme), 'govde' ya da null. Örgü yerine kutulara bakılır.
  const kutu = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  const govdeK = kutu(-W / 2 - 0.006, 0, -D / 2, W / 2 + 0.006, H + 0.03, D / 2 + 0.024), istK = kutu(0.010, 0.066, D / 2 - 0.01, 0.114, 0.130, D / 2 + 0.018), araK = kutu(0.063, 0.012, D / 2 - 0.01, 0.116, 0.066, D / 2 + 0.026);
  const ters = new THREE.Matrix4(), isin = new THREE.Ray(), nokta = new THREE.Vector3();
  function hedef(ray) {
    kok.updateWorldMatrix(true, false); isin.copy(ray).applyMatrix4(ters.copy(kok.matrixWorld).invert());
    if (!isin.intersectBox(govdeK, nokta)) return null;
    return isin.intersectBox(istK, nokta) || isin.intersectBox(araK, nokta) ? 'istasyon' : 'govde';
  }
  return { kok, guncelle, hedef, istasyonSayisi: YER.length };
}
