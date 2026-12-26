// Kar örtüsü. İki türlü konur:
//   boya    yukarı bakan yüzler gölgelendiricide beyazlar (KAR_BOYA: hazır malzemeler; arazi ve ağaçlar aynı rengi kullanır);
//   hacim   göz hizasından kenarı görünen yerlerde (saçak, rıhtım kenarı, iskele, küpeşte) gerçek kalınlığı olan örtü: KarAg.
// Göz suyun bir metre üstünde olduğu için rıhtımın ve damların üstü çoğu yerden görünmez; karı kar yapan, kenardaki kalınlığıdır.
import * as THREE from 'three';
import { pusBagla } from './hava.js';

export const kar = { acik: false };
export const KAR_RENK = [0.80, 0.835, 0.885];
const v3 = (a) => 'vec3( ' + a.map((x) => x.toFixed(4)).join(', ') + ' )';

export const KAR_GLSL = /* glsl */`
const vec3 KAR_R = ${v3(KAR_RENK)};
float karG( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float karGur( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( karG( i ), karG( i + vec2( 1.0, 0.0 ) ), f.x ), mix( karG( i + vec2( 0.0, 1.0 ) ), karG( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
`;
// Hazır malzemeye (malzeme.defines.KARLI varsa) normalden sonra girer; kabartma kar altında büyük ölçüde kaybolur
export const KAR_BOYA = /* glsl */`
#ifdef KARLI
{
  float dik = inverseTransformDirection( nonPerturbedNormal, viewMatrix ).y;
  if ( dik > 0.12 ) {                          // duvarlar hesaba girmez
  vec3 karD = cameraPosition + vSisYon; float karUz = length( vSisYon ), kab = inverseTransformDirection( normal, viewMatrix ).y - dik, gur = 0.5;
  if ( karUz < 110.0 ) gur = mix( karGur( karD.xz * 2.3 ) * 0.6 + karGur( karD.xz * 7.1 + karD.y * 3.0 ) * 0.4, 0.5, smoothstep( 20.0, 110.0, karUz ) );
  float k = smoothstep( 0.46, 0.72, dik + kab * 0.5 + ( gur - 0.5 ) * 0.34 );
  diffuseColor.rgb = mix( diffuseColor.rgb, KAR_R * ( 0.93 + 0.12 * gur ), k );
  roughnessFactor = mix( roughnessFactor, 0.92, k ); normal = normalize( mix( normal, nonPerturbedNormal, 0.8 * k ) );
  }
}
#endif
`;

// yere bağlı düzensizlik (aynı noktada hep aynı değer: komşu örtülerin ortak kenarı tutar)
const g2 = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
export function karDalga(x, z, boy = 1) {
  x /= boy; z /= boy; const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b);
  return (g2(i, j) * (1 - u) + g2(i + 1, j) * u) * (1 - w) + (g2(i, j + 1) * (1 - u) + g2(i + 1, j + 1) * u) * w;
}
// kenarda sıfırdan yuvarlanarak yükselen kesit (t: kenara uzaklık / pah)
const yuvarla = (t) => (t >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t))));

export class KarAg {
  constructor() { this.p = []; this.i = []; }
  get ucgen() { return this.i.length / 3; }
  kose(x, y, z) { this.p.push(x, y, z); return this.p.length / 3 - 1; }
  // nokta(a, b) → [x, y, z]: yüzey; A, B: a ve b durakları; kal(x, z, a, b) → kalınlık. Kalınlık hep yukarı doğrudur.
  izgara(A, B, nokta, kal, ters = false) {
    const s = A.map((a) => B.map((b) => { const q = nokta(a, b); return this.kose(q[0], q[1] + kal(q[0], q[2], a, b), q[2]); }));
    for (let i = 0; i < A.length - 1; i++) for (let j = 0; j < B.length - 1; j++) { const [p, q, r, t] = [s[i][j], s[i + 1][j], s[i + 1][j + 1], s[i][j + 1]]; if (ters) this.i.push(p, r, q, p, t, r); else this.i.push(p, q, r, p, r, t); }
  }
  // Çatı yüzü: q[0], q[1] saçak, q[2], q[3] mahya (üç köşeliyse q[2] tepe). Saçakta ve (yanlar açıksa) yan kenarda yuvarlanır,
  // birkaç santim dışa sarkar. Mahyada ve kırma çatının sırtında komşu yüzle aynı yükseklikte birleşir.
  // sarkma: karın saçaktan öteye taştığı pay (oluk varsa onun üstünü örtecek kadar)
  cati(q, { yanlar = false, kal = 0.14, ara = 0.95, sarkma = 0.045 } = {}) {
    const [a, b, c, d = c] = q, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), orta = [0, 1, 2].map((k) => (c[k] + d[k] - a[k] - b[k]) / 2), H = Math.hypot(...orta) || 1;
    const n = Math.max(2, Math.ceil(L / ara)), A = Array.from({ length: n + 1 }, (_, k) => k / n), pah = 0.13;
    if (yanlar) A.splice(1, 0, Math.min(0.03, 0.05 / L), Math.min(0.06, pah / L)), A.splice(A.length - 1, 0, 1 - Math.min(0.06, pah / L), 1 - Math.min(0.03, 0.05 / L));
    const B = [-sarkma / H, (0.045 - sarkma) / H, (0.11 - sarkma) / H, Math.max(0.10, 0.19 - sarkma) / H, Math.min(0.5, 0.9 / H), 1];
    const nokta = (u, w) => { const o = Math.max(0, w), s = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u + (d[k] - a[k] + (c[k] - d[k] - b[k] + a[k]) * u) * o); if (w < 0) for (let k = 0; k < 3; k++) s[k] += orta[k] * w; return s; };
    const dalgali = (x, z) => 0.55 * karDalga(x, z, 1.9) + 0.45 * karDalga(x + 31, z, 0.8);
    const u3 = orta[1] / H, ters = (() => { const x = b[0] - a[0], z = b[2] - a[2]; return x * orta[2] - z * orta[0] > 0; })();
    this.izgara(A, B, nokta, (x, z, u, w) => {
      const kenar = Math.min((w + sarkma / H) * H, yanlar ? Math.min(u, 1 - u) * L : 9), k = kal * (0.55 + 0.90 * dalgali(x, z)) / Math.max(0.6, Math.sqrt(1 - u3 * u3));
      return (kenar <= 0.001 ? -0.02 : k * yuvarla(kenar / pah));
    }, ters);
  }
  // Bir yol boyunca uzanan şerit: orta(t) → [x, y, z], yan(t) → [x, z] birim (sağa); T: duraklar (metre ya da oran); gen, kal: işlev ya da sayı
  serit(T, orta, yan, gen, kal, kesit = [-1, -0.86, -0.55, 0, 0.55, 0.86, 1]) {
    const f = (v, t) => (typeof v === 'function' ? v(t) : v), s = T.map((t) => { const o = orta(t), y = yan(t), g = f(gen, t) / 2, k = f(kal, t); return kesit.map((u) => { const e = Math.abs(u) === 1; return this.kose(o[0] + y[0] * u * g, o[1] + (e ? -0.004 : k * Math.sqrt(1 - Math.pow(Math.abs(u), 3))), o[2] + y[1] * u * g); }); });
    for (let i = 0; i < T.length - 1; i++) for (let j = 0; j < kesit.length - 1; j++) this.i.push(s[i][j], s[i][j + 1], s[i + 1][j + 1], s[i][j], s[i + 1][j + 1], s[i + 1][j]);
  }
  // Küçük kubbe: baba, kazık, lamba başı
  kubbe(x, y, z, R, h, N = 9) {
    const t = this.kose(x, y + h, z), h1 = [], h2 = [], h3 = [];
    for (let j = 0; j < N; j++) { const a = j / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 0.94 + 0.10 * g2(x + j, z); h1.push(this.kose(x + c * R * 0.55 * e, y + h * 0.86, z + s * R * 0.55 * e)); h2.push(this.kose(x + c * R * 0.92 * e, y + h * 0.42, z + s * R * 0.92 * e)); h3.push(this.kose(x + c * R * e, y - 0.006, z + s * R * e)); }
    for (let j = 0; j < N; j++) { const k = (j + 1) % N; this.i.push(t, h1[k], h1[j], h1[j], h1[k], h2[k], h1[j], h2[k], h2[j], h2[j], h2[k], h3[k], h2[j], h3[k], h3[j]); }
  }
  bitir() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setIndex(this.i);
    g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}

// Örtünün malzemesi. ek: yerleşimin gölgesi (golge.js) ya da yok
export function karMalzemesi(ek = null) {
  const m = pusBagla(new THREE.MeshStandardMaterial({ color: new THREE.Color(...KAR_RENK), roughness: 0.92, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1 }), (sh, r) => {
    if (ek) ek(sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + KAR_GLSL).replace('#include <emissivemap_fragment>', /* glsl */`
      { vec3 karD = cameraPosition + vSisYon; float yk = 1.0 - smoothstep( 20.0, 110.0, length( vSisYon ) ); if ( yk > 0.0 ) { diffuseColor.rgb *= 1.0 + yk * ( 0.10 * karGur( karD.xz * 3.1 ) + 0.05 * karGur( karD.xz * 13.0 + karD.y * 9.0 ) - 0.07 );
        vec2 e = vec2( karGur( karD.xz * 6.0 ) - 0.5, karGur( karD.zx * 6.0 + 7.3 ) - 0.5 ) * 0.16 * yk; normal = normalize( normal + ( viewMatrix * vec4( e.x, 0.0, e.y, 0.0 ) ).xyz ); } }`);
  });
  m.customProgramCacheKey = () => 'kar' + (ek ? 1 : 0);
  return m;
}
