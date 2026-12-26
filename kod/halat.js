// Bağlama halatı: üç kollu bükülü kenevir. Baş döşemesine gelişigüzel bırakılmış; kendi üstünden aşar, ucu açılmış, lifleri kabarık.
import * as THREE from 'three';
import { pusBagla } from './hava.js';

const R = 0.0078, ADIM_BUKUM = 0.046;

// zemin(x, z): halatın altındaki yüzeyin yüksekliği; bagla: halkanın yeri
export function halatKur({ zemin, bagla }) {
  const kok = new THREE.Group(); kok.name = 'Halat';
  let t = 77123; const r = () => { t = (Math.imul(t, 1664525) + 1013904223) >>> 0; return t / 4294967296; };

  // --- lif dokusu: her kol için v = 0…1 (kenarlar oluk, koyu) ---
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#cda478'; g.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 620; i++) { const y = r() * 64, x = r() * 256, l = 20 + 90 * r(), k = r(); g.strokeStyle = k < 0.45 ? `rgba(74,54,28,${0.18 + 0.3 * r()})` : `rgba(226,206,160,${0.16 + 0.34 * r()})`; g.lineWidth = 0.5 + 1.1 * r(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (r() - 0.5) * 9); g.stroke(); if (x + l > 256) { g.beginPath(); g.moveTo(x - 256, y); g.lineTo(x + l - 256, y); g.stroke(); } }
  const d = g.createLinearGradient(0, 0, 0, 64); d.addColorStop(0, 'rgba(38,24,8,.80)'); d.addColorStop(0.26, 'rgba(38,24,8,.05)'); d.addColorStop(0.74, 'rgba(38,24,8,.05)'); d.addColorStop(1, 'rgba(38,24,8,.80)'); g.fillStyle = d; g.fillRect(0, 0, 256, 64);
  const doku = new THREE.CanvasTexture(c); doku.wrapS = doku.wrapT = THREE.RepeatWrapping; doku.colorSpace = THREE.SRGBColorSpace; doku.anisotropy = 4;
  const halatM = pusBagla(new THREE.MeshStandardMaterial({ map: doku, roughness: 1, metalness: 0 }));
  const lifM = pusBagla(new THREE.MeshStandardMaterial({ color: 0xcdb685, roughness: 1, metalness: 0, side: THREE.DoubleSide }));

  const poz = [], uv = [], diz = [], lif = [];
  const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _y = new THREE.Vector3();
  // ince lif: iki boğumlu, ucu sivrilen bir iplik
  const lifEkle = (yer, yon, boy, en) => {
    _w.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(yon).normalize().multiplyScalar(en / 2);
    const bk = new THREE.Vector3((r() - 0.5), (r() - 0.7), (r() - 0.5)).multiplyScalar(boy * 0.5), o = yer.clone().addScaledVector(yon, boy * 0.5), u = yer.clone().addScaledVector(yon, boy).add(bk);
    const a1 = yer.clone().add(_w), a2 = yer.clone().sub(_w), b1 = o.clone().add(_w), b2 = o.clone().sub(_w);
    for (const p of [a1, a2, b1, b1, b2, u]) lif.push(p.x, p.y, p.z);
  };
  // noktalardan geçen bükülü halat; örgü kenarları kolları izler
  function or(noktalar, { tuy = 1, ic = 1 } = {}) {
    const e = new THREE.CatmullRomCurve3(noktalar, false, 'centripetal'), L = e.getLength(); e.arcLengthDivisions = 600; e.updateArcLengths();
    const N = Math.ceil(L / 0.0088), F = e.computeFrenetFrames(N, false), taban = poz.length / 3, H = 12;
    for (let i = 0; i <= N; i++) {
      e.getPointAt(i / N, _y); const fi = i / N * L / ADIM_BUKUM * Math.PI * 2, sis = 1 + 0.05 * Math.sin(i * 0.31) + 0.04 * Math.sin(i * 0.113 + 2);
      for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) {
        const th = fi + (k + j / 3) * Math.PI * 2 / 3, q = R * ic * sis * (0.66 + 0.40 * Math.pow(Math.sin(Math.PI * j / 3), 0.6));
        _v.copy(_y).addScaledVector(F.normals[i], Math.cos(th) * q).addScaledVector(F.binormals[i], Math.sin(th) * q);
        poz.push(_v.x, _v.y, _v.z); uv.push(i / N * L / 0.05 + k * 0.33, j / 3);
      }
      if (i < N) for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const a = taban + i * H + k * 4 + j; diz.push(a, a + 1, a + H, a + 1, a + H + 1, a + H); }
      const n = tuy * (0.8 + 1.4 * r());
      for (let q = r(); q < n; q++) { const th = r() * 6.283; _v.copy(F.normals[i]).multiplyScalar(Math.cos(th)).addScaledVector(F.binormals[i], Math.sin(th)); const yer = _y.clone().addScaledVector(_v, R * ic * 0.9), yon = _v.clone().multiplyScalar(0.35 + 0.8 * r()).addScaledVector(F.tangents[i], (r() < 0.5 ? -1 : 1) * (0.5 + r())).normalize(); lifEkle(yer, yon, 0.006 + 0.016 * r() * r(), 0.0006); }
    }
    return { son: e.getPointAt(1), yon: e.getTangentAt(1) };
  }

  // --- yığının izi (x, z): düzensiz halkalar, sonra oturağın üstünden aşan kuyruk ---
  const iz = [[-0.012, bagla.z + 0.10], [-0.045, bagla.z + 0.18]];
  for (let a = -1.2; a < Math.PI * 2 * 3.7; a += 0.42) {
    const k = a / (Math.PI * 2 * 3.7), rr = 0.098 + 0.030 * Math.sin(a * 0.63 + 0.8) + 0.018 * Math.sin(a * 1.71) + 0.014 * (r() - 0.5);
    iz.push([-0.115 + 0.036 * Math.sin(a * 0.41 + 0.4) + Math.cos(a) * rr * 1.18, -1.755 + 0.034 * Math.cos(a * 0.57) - 0.02 * k + Math.sin(a) * rr * 0.92]);
  }
  iz.push([-0.235, -1.640], [-0.300, -1.560], [-0.315, -1.475], [-0.262, -1.405], [-0.180, -1.372], [-0.128, -1.325], [-0.150, -1.268], [-0.185, -1.246]);
  // aynı aralıkla örnekle
  const duz = new THREE.CatmullRomCurve3(iz.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); duz.arcLengthDivisions = 1200;
  const L = duz.getLength(), n = Math.ceil(L / 0.008), P = []; for (let i = 0; i <= n; i++) P.push(duz.getPointAt(i / n));
  // yükseklik: altındaki yüzey ya da daha önce serilmiş halatın üstü; aşarken yumuşak bir kemer yapar
  const h = P.map((p) => zemin(p.x, p.z) + R);
  for (let tur = 0; tur < 4; tur++) {
    for (let i = 0; i <= n; i++) for (let j = 0; j < i - 6; j++) { const q = Math.hypot(P[i].x - P[j].x, P[i].z - P[j].z); if (q < R * 1.95) h[i] = Math.max(h[i], h[j] + Math.sqrt(Math.max(0, R * R * 3.8 - q * q)) * 0.92); }
    const o = h.slice(); for (let i = 0; i <= n; i++) { let s = 0, k = 0; for (let j = Math.max(0, i - 5); j <= Math.min(n, i + 5); j++) { const w = 6 - Math.abs(i - j); s += o[j] * w; k += w; } h[i] = Math.max(o[i], s / k); }
  }
  const yol = [new THREE.Vector3(bagla.x + 0.004, bagla.y - 0.030, bagla.z + 0.012), new THREE.Vector3(bagla.x + 0.010, bagla.y - 0.085, bagla.z + 0.026), new THREE.Vector3(bagla.x + 0.002, (bagla.y + h[0]) / 2 - 0.035, bagla.z + 0.050)];
  for (let i = 0; i <= n; i += 2) yol.push(new THREE.Vector3(P[i].x, h[i], P[i].z));
  // oturağın ön kenarından sarkan uç
  const s = P[n], y0 = h[n]; yol.push(new THREE.Vector3(s.x - 0.010, y0 - 0.006, s.z + 0.017), new THREE.Vector3(s.x - 0.015, y0 - 0.034, s.z + 0.026), new THREE.Vector3(s.x - 0.012, y0 - 0.082, s.z + 0.024));
  const uc = or(yol);
  // halkadaki bağ: halat kendi üstüne üç kez dolanır
  { const m = new THREE.Vector3(bagla.x + 0.004, bagla.y - 0.030, bagla.z + 0.014), q = []; q.push(new THREE.Vector3(bagla.x - 0.012, bagla.y + 0.002, bagla.z + 0.004)); for (let a = 0; a <= Math.PI * 2 * 2.8; a += 0.7) q.push(new THREE.Vector3(m.x + Math.cos(a) * R * 1.75, m.y - a * R * 0.30 + 0.012, m.z + Math.sin(a) * R * 1.75)); q.push(new THREE.Vector3(m.x + 0.040, m.y - 0.062, m.z + 0.014)); const b = or(q, { tuy: 1.4 }); for (let i = 0; i < 40; i++) lifEkle(b.son, b.yon.clone().add(_v.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.9)).normalize(), 0.010 + 0.018 * r(), 0.0008); }
  // açılmış uç: üç kol ayrılır, lifler saçılır; hemen üstünde mumlu iplikle sarılı piyan
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.4, y = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); or([uc.son.clone(), uc.son.clone().addScaledVector(uc.yon, 0.014).addScaledVector(y, 0.004), uc.son.clone().addScaledVector(uc.yon, 0.034).addScaledVector(y, 0.012 + 0.006 * r())], { ic: 0.5, tuy: 3 }); }
  for (let i = 0; i < 130; i++) lifEkle(uc.son.clone().addScaledVector(uc.yon, 0.028 * r()).add(_v.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.014)), uc.yon.clone().add(_v.set(r() - 0.5, (r() - 0.5) * 0.4, r() - 0.5).multiplyScalar(1.3)).normalize(), 0.014 + 0.030 * r(), 0.0008);

  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(poz, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(diz); G.computeVertexNormals();
  const govde = new THREE.Mesh(G, halatM); govde.castShadow = govde.receiveShadow = true;
  const Lf = new THREE.BufferGeometry(); Lf.setAttribute('position', new THREE.Float32BufferAttribute(lif, 3)); Lf.computeVertexNormals();
  const lifler = new THREE.Mesh(Lf, lifM); lifler.receiveShadow = true;
  const piyan = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.08, R * 1.08, 0.013, 14, 1), pusBagla(new THREE.MeshStandardMaterial({ color: 0x4b3420, roughness: 0.7, metalness: 0 })));
  piyan.position.copy(uc.son).addScaledVector(uc.yon, -0.007); piyan.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), uc.yon); piyan.castShadow = true;
  kok.add(govde, lifler, piyan);
  return { kok, ucgen: diz.length / 3 + lif.length / 9 };
}
