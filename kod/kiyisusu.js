// Doğal kıyının ayrıntısı: kayalar (gerçek taramadan sadeleştirilmiş), sazlık öbekleri, ot tutamları.
// Kıyı boyunca parçalara bölünür; her parça tek ağdır, uzaktayken sade hâli çizilir.
import * as THREE from 'three';
import { rastgele, fbm, kis } from './gurultu.js';
import { pusBagla, karli } from './hava.js';
import { kar } from './kar.js';
import { cevre } from './cevre.js';
import { esintiU, ESINTI_GLSL } from './esinti.js';
import { RIHTIM, S_UC } from './kiyi.js';

const PARCA = 128;
// sazlık öbekleri: [ortası (s), yarı boyu]; rıhtımlardan uzak. Ateş böcekleri de bunları okur (atesbocegi.js)
export const SAZLIK = [[-262, 16], [-318, 9], [-505, 20], [182, 12], [246, 22], [355, 15], [470, 24]];

// Saydam zeminde ot ya da kamış resmi (kodla çizilir). İki hücre: solda ot, sağda kamış.
function otDokusu() {
  const B = 256, c = document.createElement('canvas'); c.width = B * 2; c.height = B;
  const x = c.getContext('2d'), r = rastgele(515);
  const yaprak = (x0, boy, egik, en, renk) => {
    x.fillStyle = renk; x.beginPath(); x.moveTo(x0 - en, B);
    x.quadraticCurveTo(x0 - en * 0.6 + egik * 0.25, B - boy * 0.6, x0 + egik, B - boy);
    x.quadraticCurveTo(x0 + en * 0.6 + egik * 0.25, B - boy * 0.6, x0 + en, B); x.fill();
  };
  for (let i = 0; i < 95; i++) { const t = r(); yaprak(24 + r() * 208, 60 + r() * 165 * (1 - Math.abs(t - 0.5) * 0.5), (r() - 0.5) * 95, 2.2 + r() * 2.2, `hsl(${48 + r() * 36}, ${20 + r() * 20}%, ${24 + r() * 30}%)`); }
  for (let i = 0; i < 46; i++) {
    const x0 = B + 26 + r() * 204, boy = 120 + r() * 128, eg = (r() - 0.5) * 46;
    yaprak(x0, boy, eg, 2.4 + r() * 1.8, `hsl(${46 + r() * 38}, ${18 + r() * 20}%, ${26 + r() * 30}%)`);
    if (r() < 0.22) { x.strokeStyle = '#6b5230'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(x0 + eg * 0.9, B - boy * 0.96); x.lineTo(x0 + eg, B - boy * 0.82); x.stroke(); }
  }
  if (cevre.mevsim === 'ilkbahar' || cevre.mevsim === 'sonbahar') {
    const bahar = cevre.mevsim === 'ilkbahar'; x.globalCompositeOperation = 'source-atop'; x.fillStyle = bahar ? 'rgba(82,110,48,0.50)' : 'rgba(158,116,58,0.50)'; x.fillRect(0, 0, B * 2, B); x.globalCompositeOperation = 'source-over';
    if (bahar) for (let i = 0; i < 26; i++) { const a = 20 + r() * (B - 40), b = B * (0.10 + 0.5 * r()), q = 3 + 2.4 * r(); x.fillStyle = ['#f2efe6', '#e9c94a', '#b79ad6'][Math.floor(r() * 3)]; for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(a + Math.cos(k * 1.257) * q * 0.8, b + Math.sin(k * 1.257) * q * 0.8, q * 0.62, 0, 7); x.fill(); } }
  }
  // kış: ot sararmış, ucunda ve sapında kar tutmuş
  if (kar.acik) {
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(158,130,92,0.74)'; x.fillRect(0, 0, B * 2, B);
    for (let i = 0; i < 900; i++) { const t = r(), a = r() * B * 2, b = B * (0.03 + 0.80 * t * t), u = 5 + 16 * r(); x.fillStyle = `rgba(234,240,247,${0.35 + 0.5 * r()})`; x.fillRect(a, b, 1 + 1.3 * r(), u); }
    x.globalCompositeOperation = 'source-over';
  }
  // saydam yerlerin rengi de ot renginde olsun ki kenarlarda koyu hale kalmasın
  const v = x.getImageData(0, 0, B * 2, B), d = v.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = 92; d[i + 1] = 88; d[i + 2] = 46; d[i + 3] = 0; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), B * 2, B, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export async function kiyiyiSusle({ kiyi, golgeler, liste, doku }) {
  const kok = new THREE.Group(); kok.name = 'Kıyı süsü';
  const sekiller = liste.kaya?.sekil ? await fetch(liste.kaya.sekil).then((y) => y.json()).catch(() => null) : null;
  const r = rastgele(90210), np = Math.ceil(2 * S_UC / PARCA);
  const bos = () => ({ p: [], n: [], uv: [], c: [], i: [] });
  const yakin = Array.from({ length: np }, bos), uzak = Array.from({ length: np }, bos), ot = Array.from({ length: np }, bos), kamis = Array.from({ length: np }, bos);
  const sira = (s) => kis(Math.floor((s + S_UC) / PARCA), 0, np - 1);
  const rihtimda = (s, pay) => RIHTIM.some((R) => s > R.s0 - pay && s < R.s1 + pay);

  // --- kayalar ---
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  function kayaKoy(ag, g, ton) {
    const t = ag.p.length / 3;
    for (let k = 0; k < g.p.length; k += 3) {
      v.fromArray(g.p, k).applyMatrix4(m); ag.p.push(v.x, v.y, v.z);
      const yosun = kis((0.35 - v.y) / 0.5, 0, 1);                                   // su çizgisinde koyu ve ıslak
      v.fromArray(g.n, k).applyMatrix3(nm).normalize(); ag.n.push(v.x, v.y, v.z);
      const kk = ton * (1 - 0.55 * yosun); ag.c.push(kk * (1.35 - 0.1 * yosun), kk * 1.28, kk * 1.18);
    }
    for (let k = 0; k < g.uv.length; k++) ag.uv.push(g.uv[k]);
    for (const k of g.i) ag.i.push(k + t);
  }
  if (sekiller) {
    for (let s = -S_UC + 20; s < S_UC - 20;) {
      const kayalik = fbm(s, 77, 2, 95), oldu = kayalik > -0.12;
      const n = oldu ? 3 + Math.floor(r() * (6 + 14 * Math.max(0, kayalik + 0.12))) : (r() < 0.25 ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const ss = s + (r() - 0.5) * 13; if (rihtimda(ss, 3)) continue;
        const dd = -2.3 + 5.2 * Math.pow(r(), 0.8), boy = (0.20 + 0.72 * Math.pow(r(), 2.6)) * (oldu ? 1 : 0.7) * (dd > 1.2 ? 0.62 : 1);
        const g = sekiller[Math.floor(r() * sekiller.length)], y = kiyi.nokta(ss, dd), zm = kiyi.zemin(y.x, y.z), yuk = g.boy[2] * boy;
        q.setFromEuler(e.set((r() - 0.5) * 0.36, r() * 6.283, (r() - 0.5) * 0.36));
        m.compose(v.set(y.x, zm - yuk * ((dd > 1.2 ? 0.40 : 0.24) + 0.24 * r()), y.z), q, new THREE.Vector3(boy, boy * (0.85 + 0.3 * r()), boy)); nm.getNormalMatrix(m);
        const ton = 0.95 + 0.6 * r(), i = sira(ss);
        kayaKoy(uzak[i], g.uzak, ton); kayaKoy(yakin[i], boy > 0.42 ? g.yakin : g.uzak, ton);
        const yari = Math.max(g.boy[0], g.boy[1]) * boy * 0.42;
        if (dd < 0.4 && zm + yuk * 0.7 > -0.18) kiyi.engelEkle(y.x, y.z, y.x, y.z, yari);
      }
      s += 5 + r() * 12;
    }
  }

  // --- otlar ve kamışlar: çapraz iki kart; normal yukarı bakar ki zeminle aynı ışığı alsın ---
  function tutam(ag, x, y, z, gen, boy, kamis, ton) {
    const a0 = r() * 3.14;
    for (let k = 0; k < 2; k++) {
      const a = a0 + k * 1.57, cx = Math.cos(a) * gen / 2, cz = Math.sin(a) * gen / 2, t = ag.p.length / 3, u0 = kamis ? 0.5 : 0, eg = (r() - 0.5) * 0.25 * boy;
      ag.p.push(x - cx, y, z - cz, x + cx, y, z + cz, x + cx + eg, y + boy, z + cz + eg, x - cx + eg, y + boy, z - cz + eg);
      for (let j = 0; j < 4; j++) { ag.n.push(0, 1, 0); const kk = ton * (j < 2 ? 0.42 : 1.12); ag.c.push(kk, kk, kk * 0.92); }
      ag.uv.push(u0 + 0.01, 0.004, u0 + 0.49, 0.004, u0 + 0.49, 0.996, u0 + 0.01, 0.996);
      ag.i.push(t, t + 1, t + 2, t, t + 2, t + 3);
    }
  }
  for (let s = -S_UC + 8; s < S_UC - 8; s += 0.30 + r() * 0.42) {
    if (rihtimda(s, 1)) continue;
    const sik = fbm(s, 311, 2, 40);
    const dd = 2.2 + Math.pow(r(), 1.7) * 8, y = kiyi.nokta(s, dd), zm = kiyi.zemin(y.x, y.z);
    if (zm < 0.55 || r() > 0.62 + sik) continue;
    const b = 0.22 + 0.62 * r() * r(); tutam(ot[sira(s)], y.x, zm - 0.05, y.z, b * 1.9, b, false, 0.85 + 0.6 * r());
  }
  // sazlıklar: rıhtımlardan uzak, sığ ve taşsız yerlerde
  for (const [s0, yari] of SAZLIK) {
    // sandal sazların önünde durur, içlerine girmez
    for (let a = s0 - yari; a < s0 + yari - 0.01; a += 6) { const p = kiyi.nokta(a, -0.6), q = kiyi.nokta(Math.min(s0 + yari, a + 6), -0.6); kiyi.engelEkle(p.x, p.z, q.x, q.z, 1.1); }
    for (let k = 0; k < yari * 5; k++) {
      const s = s0 + (r() + r() - 1) * yari, dd = -1.35 + 2.0 * r(), y = kiyi.nokta(s, dd), zm = kiyi.zemin(y.x, y.z), b = 1.25 + 0.95 * r();
      tutam(kamis[sira(s)], y.x, zm - 0.1, y.z, 0.95, b + Math.max(0, -zm), true, 0.8 + 0.6 * r());
    }
  }

  // --- ağlar ---
  const kayaDoku = { map: doku(liste.kaya?.renk, true), normalMap: doku(liste.kaya?.normal, false) };
  const otD = otDokusu();
  const malz = {};
  for (const ad of ['koy', 'mezra']) {
    const kaya = pusBagla(new THREE.MeshStandardMaterial({ vertexColors: true, ...kayaDoku, roughness: 0.86, metalness: 0 }), golgeler[ad].ek);
    const otM = pusBagla(new THREE.MeshLambertMaterial({ vertexColors: true, map: otD, alphaTest: 0.38, side: THREE.DoubleSide }), golgeler[ad].ek);
    // kartın iki yüzü de zeminin normaliyle aydınlanır
    const ek = otM.onBeforeCompile;
    otM.onBeforeCompile = (sh, re) => { ek(sh, re); Object.assign(sh.uniforms, esintiU);
      // esintide yalnız üst uçlar yatar, dip yerinde kalır
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + ESINTI_GLSL).replace('#include <begin_vertex>', '#include <begin_vertex>\nif ( uv.y > 0.5 ) { float eg = esintiGuc( position.xz ); transformed.xz += ESINTI_YON * eg * ( 0.17 + 0.11 * sin( esintiSaat * 3.1 + position.x * 1.7 + position.z * 1.3 ) ); }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'); };
    karli(kaya); kaya.customProgramCacheKey = () => 'yer-golge'; otM.customProgramCacheKey = () => 'yer-golge-ot';
    malz[ad] = { kaya, ot: otM };
  }
  const bitir = (a) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(a.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(a.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(a.c, 3)); g.setIndex(a.i);
    g.computeBoundingSphere(); return g;
  };
  const parcalar = [];
  for (let i = 0; i < np; i++) {
    const orta = -S_UC + (i + 0.5) * PARCA, M = malz[orta < -240 ? 'mezra' : 'koy'], o = kiyi.nokta(orta, 0), P = { x: o.x, z: o.z };
    if (uzak[i].i.length) { P.uzak = new THREE.Mesh(bitir(uzak[i]), M.kaya); P.yakin = new THREE.Mesh(bitir(yakin[i]), M.kaya); P.yakin.visible = false; kok.add(P.uzak, P.yakin); }
    if (ot[i].i.length) { P.ot = new THREE.Mesh(bitir(ot[i]), M.ot); P.ot.layers.set(1); kok.add(P.ot); }
    if (kamis[i].i.length) { P.kamis = new THREE.Mesh(bitir(kamis[i]), M.ot); kok.add(P.kamis); }   // sudaki sazların yansıması da çizilir
    parcalar.push(P);
  }
  let ox = 1e9, oz = 1e9;
  function guncelle(t, k) {
    if (Math.hypot(k.x - ox, k.z - oz) < 3) return;
    ox = k.x; oz = k.z;
    for (const P of parcalar) {
      const uz = Math.hypot(P.x - k.x, P.z - k.z) - PARCA / 2;
      if (P.uzak) { P.yakin.visible = uz < 28; P.uzak.visible = !P.yakin.visible && uz < 520; }
      if (P.ot) P.ot.visible = uz < 170;
      if (P.kamis) P.kamis.visible = uz < 220;
    }
  }
  return { kok, golgeAglari: { koy: [], mezra: [] }, guncelle, ucgen: { kaya: uzak.reduce((a, b) => a + b.i.length / 3, 0), ot: [...ot, ...kamis].reduce((a, b) => a + b.i.length / 3, 0) } };
}
