// Uçan martı ve karga: gövde ve kanat kodla örülür, kanat çırpışı köşe gölgelendiricisindedir. Yalnız GÖRÜNÜŞ burada;
// nereden, ne zaman geçtiği başka yerde kararlaştırılır. Kuşun kendi ekseninde -z ileri, +y yukarı, +x sağ kanat; ölçüler metre.
import * as THREE from 'three';
import { ortak, alcakU } from './hava.js';

const TUR = {
  // gümüş martı: açıklık 1,36 m; uzun, sivri, uçları siyah kanat; ağır ve seyrek çırpar, çok süzülür
  marti: {
    yari: 0.68, bilek: 0.30, omuz: [0.045, 0.028],
    kanat: [[0, -0.085, 0.185], [0.20, -0.115, 0.185], [0.44, -0.165, 0.170], [0.62, -0.135, 0.135], [0.80, -0.070, 0.092], [0.93, -0.005, 0.050], [1, 0.045, 0.012]],     // [açıklık oranı, ön kenar z, genişlik]
    govde: [[-0.372, 0.003, 0.004, -0.004], [-0.352, 0.008, 0.011, -0.001], [-0.322, 0.013, 0.016, 0.003], [-0.312, 0.026, 0.028, 0.006], [-0.285, 0.040, 0.043, 0.010], [-0.250, 0.043, 0.046, 0.010], [-0.205, 0.045, 0.047, 0.004], [-0.130, 0.062, 0.062, -0.002], [-0.040, 0.072, 0.072, -0.004], [0.050, 0.064, 0.060, 0.000], [0.130, 0.043, 0.038, 0.008], [0.200, 0.024, 0.016, 0.014]],
    kuyruk: [0.17, 0.335, 0.030, 0.095, 5], parmak: 0,
    ust: [0.40, 0.43, 0.47], alt: [0.80, 0.81, 0.82], uc: [0.035, 0.036, 0.040], ucBas: 0.80, arkaKenar: [0.80, 0.81, 0.82],
    renk: (z) => (z < -0.318 ? [0.78, 0.46, 0.06] : [0.86, 0.86, 0.85]), kuyrukRenk: [0.88, 0.88, 0.87],
    vurus: 2.6, genlik: [0.46, 0.62], dur: [0.15, -0.09], evre: 6.4, cirpma: 0.42,
  },
  // leş kargası: açıklık 0,96 m; geniş, ucu parmaklı kanat; gövdesi kül rengi, başı, kanadı ve kuyruğu kara; durmadan çırpar
  karga: {
    yari: 0.355, bilek: 0.19, omuz: [0.040, 0.022],
    kanat: [[0, -0.070, 0.185], [0.30, -0.100, 0.200], [0.58, -0.130, 0.205], [0.82, -0.110, 0.185], [1, -0.085, 0.150]],
    govde: [[-0.268, 0.003, 0.004, -0.010], [-0.245, 0.010, 0.013, -0.004], [-0.215, 0.015, 0.020, 0.002], [-0.205, 0.028, 0.030, 0.006], [-0.180, 0.037, 0.039, 0.008], [-0.150, 0.039, 0.041, 0.006], [-0.110, 0.045, 0.047, 0.000], [-0.040, 0.058, 0.058, -0.004], [0.040, 0.054, 0.051, -0.002], [0.100, 0.038, 0.034, 0.005], [0.150, 0.024, 0.016, 0.010]],
    kuyruk: [0.12, 0.300, 0.026, 0.080, 6], parmak: 6,
    ust: [0.030, 0.031, 0.036], alt: [0.040, 0.041, 0.045], uc: [0.022, 0.022, 0.026], ucBas: 0.95, arkaKenar: [0.030, 0.031, 0.036],
    renk: (z) => (z < -0.118 ? [0.024, 0.024, 0.028] : z > 0.115 ? [0.026, 0.026, 0.030] : [0.155, 0.153, 0.150]), kuyrukRenk: [0.026, 0.026, 0.030],
    vurus: 3.5, genlik: [0.60, 0.62], dur: [0.14, 0.02], evre: 7.5, cirpma: 0.80,
  },
};

const ara = (l, s) => { for (let i = 1; i < l.length; i++) if (s <= l[i][0]) { const t = (s - l[i - 1][0]) / (l[i][0] - l[i - 1][0]), y = t * t * (3 - 2 * t) * 0.35 + t * 0.65; return l[i].map((v, k) => l[i - 1][k] + (v - l[i - 1][k]) * y); } return l[l.length - 1]; };

function orgu(T) {
  const p = [], n = [], c = [], k = [], d = [];
  const nokta = (x, y, z, nx, ny, nz, renk, kanat) => { p.push(x, y, z); n.push(nx, ny, nz); c.push(...renk); k.push(kanat); return p.length / 3 - 1; };
  const N = 12;
  // gövde: gagadan kuyruk köküne halkalar
  T.govde.forEach(([z, rx, ry, y], i) => { const o = T.govde[Math.max(0, i - 1)], s = T.govde[Math.min(T.govde.length - 1, i + 1)], eg = -((s[1] + s[2]) - (o[1] + o[2])) / 2 / Math.max(1e-4, s[0] - o[0]);
    for (let j = 0; j < N; j++) { const a = j / N * Math.PI * 2, u = Math.cos(a), v = Math.sin(a), l = Math.hypot(1, eg); nokta(u * rx, y + v * ry, z, u / l, v / l, eg / l, T.renk(z), 0); } });
  for (let i = 0; i < T.govde.length - 1; i++) for (let j = 0; j < N; j++) { const a = i * N + j, b = i * N + (j + 1) % N, e = a + N, f = b + N; d.push(a, b, e, b, f, e); }
  // iki yüzlü ince levha: üst ve alt yüzün rengi ayrı
  const levha = (izgara, gen, ustR, altR, kanat) => { for (const yuz of [1, -1]) { const t0 = p.length / 3; for (const [x, y, z, s, w] of izgara) nokta(x, y + (yuz > 0 ? 0.004 : -0.002), z, 0, yuz, 0, yuz > 0 ? ustR(s, w) : altR(s, w), kanat); for (let i = 0; i + gen < izgara.length; i += gen) for (let j = 0; j < gen - 1; j++) d.push(t0 + i + j, t0 + i + j + 1, t0 + i + gen + j, t0 + i + j + 1, t0 + i + gen + j + 1, t0 + i + gen + j); } };
  { const [z0, z1, w0, w1, dis] = T.kuyruk, g = []; for (let i = 0; i <= 3; i++) for (let j = 0; j <= dis; j++) { const u = j / dis * 2 - 1, t = i / 3; g.push([u * (w0 + (w1 - w0) * t), 0.014 - 0.012 * u * u * t, z0 + (z1 - z0) * t * (1 - 0.10 * u * u), t, 0]); } levha(g, dis + 1, () => T.kuyrukRenk, () => T.kuyrukRenk, 0); }
  for (const yan of [1, -1]) {
    const g = [], S = 16, W = 5, kambur = (w) => 0.10 * Math.sin(Math.PI * Math.pow(w, 0.7));
    for (let i = 0; i <= S; i++) { const s = i / S, [, on, gen] = ara(T.kanat, s); for (let j = 0; j <= W; j++) { const w = j / W; g.push([yan * (0.012 + s * T.yari), kambur(w) * gen, on + gen * w, s, w]); } }
    const boya = (r) => (s, w) => { const u = T.ucBas - 0.10 * (1 - w); return s > u ? T.uc : w > 0.9 ? T.arkaKenar : r; };
    levha(g, W + 1, boya(T.ust), boya(T.alt), 1);
    // parmak tüyler: kanadın ucunda, ayrık, yelpaze gibi açılan ince uzun levhalar
    for (let f = 0; f < T.parmak; f++) {
      const o = f / (T.parmak - 1), [, on, gen] = ara(T.kanat, 1), x0 = 0.012 + T.yari - 0.02, z0 = on + gen * (0.06 + 0.86 * o), aci = -0.10 + 1.15 * o * o + 0.15 * o, boy = 0.150 - 0.055 * o + 0.02 * Math.sin(o * 3.1), h = [];
      for (let i = 0; i <= 4; i++) { const t = i / 4, en = 0.0155 * (1 - 0.75 * t * t * t), x = x0 + Math.cos(aci) * boy * t, z = z0 + Math.sin(aci) * boy * t; for (const q of [-1, 1]) h.push([yan * (x - Math.sin(aci) * en * q), 0.010 + 0.022 * t * t * (1 - o), z + Math.cos(aci) * en * q, 1, 0.5]); }
      levha(h, 2, () => T.uc, () => T.uc, 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geo.setAttribute('kanat', new THREE.Float32BufferAttribute(k, 1)); geo.setIndex(d);
  return geo;
}

// isik: { gunesYon, gunesIsik, gokRenk, yerRenk } (ana.js'teki). Dönen: { kok, guncelle(t) }; kok'un yeri ve yönü dışarıdan verilir.
export function kusKur({ tur, isik, tohum = 0 }) {
  const T = TUR[tur], u = { aci: { value: new THREE.Vector4() }, boy: { value: 1080 } };
  const m = new THREE.ShaderMaterial({
    name: 'Kuş', side: THREE.DoubleSide, vertexColors: true, fog: true,
    uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), { ...u, omuz: { value: new THREE.Vector3(T.omuz[0], T.omuz[1], T.bilek) }, gunesYon: { value: isik.gunesYon }, gunesIsik: { value: isik.gunesIsik }, gokRenk: { value: isik.gokRenk }, yerRenk: { value: isik.yerRenk }, sisUfuk: ortak.sisUfuk, sisAyar: ortak.sisAyar, ...alcakU }),
    vertexShader: /* glsl */`
      attribute float kanat; uniform vec4 aci; uniform vec3 omuz; uniform float boy; varying vec3 vRenk; varying vec3 vN; varying float vKanat;
      #include <common>
      #include <fog_pars_vertex>
      void main() {
        vec3 p = position, n = normal;
        if ( kanat > 0.5 ) {
          // aci.x: kolun, aci.y: elin yükselişi; aci.z: elin geriye toplanması (yukarı vuruşta)
          float yan = sign( p.x ), x = abs( p.x ), el = max( x - omuz.z, 0.0 ), kol = min( x, omuz.z ), gec = smoothstep( omuz.z - 0.10, omuz.z + 0.10, x );
          float a = mix( aci.x, aci.y, gec );
          vec2 q = vec2( cos( aci.x ), sin( aci.x ) ) * kol + vec2( cos( aci.y ), sin( aci.y ) ) * el * ( 1.0 - 0.22 * aci.z );
          float uy = p.y; p = vec3( yan * ( omuz.x + q.x - sin( a ) * uy ), omuz.y + q.y + cos( a ) * uy, p.z + el * 0.55 * aci.z );
          p.y += aci.w * ( position.z + 0.08 ) * smoothstep( 0.0, omuz.z, x );          // kanadın burulması: aşağı vuruşta ön kenar iner
          n = normalize( vec3( - yan * sin( a ) * n.y, cos( a ) * n.y, - aci.w * n.y ) );
        }
        vec4 d = modelMatrix * vec4( p, 1.0 ); vec3 dn = normalize( mat3( modelMatrix ) * n );
        d.xyz += dn * 0.40 * length( d.xyz - cameraPosition ) * 1.063 / boy;            // uzakta bir pikselin altına inmesin, titremesin
        vN = dn; vRenk = color; vKanat = kanat;
        vec4 mvPosition = viewMatrix * d; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 gunesYon; uniform vec3 gunesIsik; uniform vec3 gokRenk; uniform vec3 yerRenk; varying vec3 vRenk; varying vec3 vN; varying float vKanat;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        vec3 N = normalize( vN ); float g = dot( N, gunesYon );
        vec3 isik = mix( yerRenk, gokRenk, N.y * 0.5 + 0.5 ) + gunesIsik * ( max( g, 0.0 ) + vKanat * 0.30 * max( - g, 0.0 ) );       // tüy ışığı biraz geçirir
        gl_FragColor = vec4( vRenk * isik, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const kok = new THREE.Mesh(orgu(T), m); kok.name = 'Kuş: ' + tur; kok.frustumCulled = false; kok.rotation.order = 'YXZ';
  kok.onBeforeRender = (re) => { const h = re.getRenderTarget(); u.boy.value = h ? h.height : re.domElement.height; m.uniformsNeedUpdate = true; };
  // çırpış ile süzülüş yumuşak geçer: her evrenin başında birkaç vuruş, kalanında gergin kanat
  function guncelle(t) {
    const e = ((t / T.evre + tohum) % 1 + 1) % 1, y = (a, b) => { const v = Math.min(1, Math.max(0, (e - a) / (b - a))); return v * v * (3 - 2 * v); }, k = y(0, 0.08) * (1 - y(T.cirpma, T.cirpma + 0.10));
    const f = t * T.vurus * Math.PI * 2 + tohum * 6.28, s = Math.sin(f), yuk = Math.max(0, Math.cos(f)), A = T.genlik, D = T.dur;
    u.aci.value.set(D[0] + k * A[0] * (s + 0.12), D[1] + k * (A[1] * Math.sin(f - 0.85) + 0.10), k * yuk * 0.75 + (1 - k) * 0.10, k * 0.35 * Math.cos(f) + 0.02);
    return { cirpma: k, inip: -Math.sin(f - 0.4) * k * 0.022 };       // gövde vuruşla birkaç santim inip kalkar
  }
  guncelle(0);
  return { kok, guncelle, ucgen: kok.geometry.index.count / 3 };
}
