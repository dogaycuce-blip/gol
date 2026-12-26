// Gecenin yapay ışıkları: rıhtım lambaları ve revakların altındaki dükkânlar. three.js'in nokta ışıkları kullanılmaz:
// arazi, kıyı ve ağaç kendi gölgelendiricilerini taşır, o ışıkları görmez. Bunun yerine lambaların etkisi kuşbakışı küçük
// bir haritaya bir kez yazılır (her noktada: lambalara yön, güç, lamba yüksekliği); bütün malzemeler aynı haritayı bir kez okur.
import * as THREE from 'three';
import { cevre } from './cevre.js';

export const gece = {
  acik: false,
  u: { lambaH: { value: null }, lambaYer: { value: new THREE.Vector3(0, 0, 0) }, lambaRenk: { value: new THREE.Color(1.0, 0.56, 0.24) }, lambaGuc: { value: 1 } },
};
const kaynaklar = [];
// { x, y, z: ışığın yeri; guc: bir metredeki etkisi; r: menzil (metre); hale: ışığın havadaki halesi (yarıçap, metre; 0: yok) }
export const kaynakEkle = (k) => { if (gece.acik) kaynaklar.push({ guc: 1, r: 15, hale: 0, ...k }); };

// d: dünya noktası, N: dünya normali. Dönen değer, beyaz mat yüzeyin parlaklığıdır (rengiyle çarpılır).
export const LAMBA_GLSL = /* glsl */`
uniform sampler2D lambaH; uniform vec3 lambaYer; uniform vec3 lambaRenk; uniform float lambaGuc;
vec3 lambaIsigi( vec3 d, vec3 N, float sarma ) {
  vec2 uv = ( d.xz - lambaYer.xy ) * lambaYer.z + 0.5;
  if ( uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) return vec3( 0.0 );
  vec4 t = textureLod( lambaH, uv, 0.0 );
  if ( t.z < 1e-4 ) return vec3( 0.0 );
  vec3 L = vec3( t.x, t.w, t.y ) / t.z; L.y -= d.y;
  float yat = dot( L.xz, L.xz ), u2 = yat + L.y * L.y;
  float nl = max( ( dot( N, L ) / sqrt( u2 + 1e-4 ) + sarma ) / ( 1.0 + sarma ), 0.0 );
  return lambaRenk * ( lambaGuc * t.z * ( yat + 4.0 ) / ( u2 + 4.0 ) * nl );
}
`;

// Bütün kaynaklar tanıtıldıktan sonra bir kez: haritayı ve haleleri kurar
export function isiklariKur(guc, pus = 1.5e-4) {
  gece.u.lambaGuc.value = guc;
  if (!kaynaklar.length) return null;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const k of kaynaklar) { x0 = Math.min(x0, k.x - k.r); x1 = Math.max(x1, k.x + k.r); z0 = Math.min(z0, k.z - k.r); z1 = Math.max(z1, k.z + k.r); }
  const boy = Math.max(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, N = 640, v = new Float32Array(N * N * 4), tm = boy / N;
  for (const k of kaynaklar) {
    const i0 = Math.max(0, Math.floor((k.x - k.r - mx) / tm + N / 2)), i1 = Math.min(N - 1, Math.ceil((k.x + k.r - mx) / tm + N / 2)), j0 = Math.max(0, Math.floor((k.z - k.r - mz) / tm + N / 2)), j1 = Math.min(N - 1, Math.ceil((k.z + k.r - mz) / tm + N / 2));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = k.x - (mx + ((i + 0.5) / N - 0.5) * boy), dz = k.z - (mz + ((j + 0.5) / N - 0.5) * boy), u2 = dx * dx + dz * dz, q = 1 - u2 / (k.r * k.r); if (q <= 0) continue;
      const w = k.guc / (u2 + 4) * q * q, o = (j * N + i) * 4; v[o] += dx * w; v[o + 1] += dz * w; v[o + 2] += w; v[o + 3] += k.y * w;
    }
  }
  const y = new Uint16Array(v.length); for (let i = 0; i < v.length; i++) y[i] = THREE.DataUtils.toHalfFloat(v[i]);
  const d = new THREE.DataTexture(y, N, N, THREE.RGBAFormat, THREE.HalfFloatType); d.minFilter = d.magFilter = THREE.LinearFilter; d.needsUpdate = true;
  gece.u.lambaH.value = d; gece.u.lambaYer.value.set(mx, mz, 1 / boy);
  return haleler(pus);
}

// Işığın çevresindeki havada dağılan yumuşak hale: göze dönen kartlar, gökten sonra eklenerek çizilir (yansımada da)
// pus: havanın yoğunluğu; sisli gecede uzaktaki hale de köyle birlikte erir
function haleler(pus) {
  const l = kaynaklar.filter((k) => k.hale > 0); if (!l.length) return null;
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('yer', new THREE.InstancedBufferAttribute(new Float32Array(l.flatMap((k) => [k.x, k.y, k.z, k.hale])), 4)); g.instanceCount = l.length;
  const m = new THREE.ShaderMaterial({
    name: 'Hale', transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { lambaRenk: gece.u.lambaRenk, pus: { value: pus * 0.6 } },
    vertexShader: /* glsl */`
      attribute vec4 yer; uniform float pus; varying vec2 vP; varying float vUz; varying float vSon;
      void main() {
        vec4 m = viewMatrix * vec4( yer.xyz, 1.0 ); vUz = length( m.xyz ); vSon = exp( - pus * max( vUz - 330.0, 0.0 ) );
        float R = yer.w * ${cevre.sis ? '2.6' : cevre.yagis ? '1.5' : '1.0'} * ( 1.0 + vUz * 0.004 );                     // uzakta ışık bir noktaya sıkışır, göz onu biraz yayılmış görür
        m.xy += position.xy * R; m.z += 0.35; vP = position.xy; gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 lambaRenk; varying vec2 vP; varying float vUz; varying float vSon;
      void main() { float r = length( vP ); float k = pow( max( 0.0, 1.0 - r ), 3.0 ) * ${cevre.sis ? '0.34' : '0.22'} + 0.55 * exp( - r * r * ${cevre.sis ? '500.0' : '90.0'} ); gl_FragColor = vec4( lambaRenk * k * vSon, 1.0 ); }`,
  });
  const a = new THREE.Mesh(g, m); a.name = 'Haleler'; a.frustumCulled = false; a.renderOrder = 12;
  return a;
}
