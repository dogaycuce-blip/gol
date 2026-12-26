// Havadan inen ve suda yüzen küçük şeyler: yağmur çizgileri, kar taneleri, sonbaharda suyun üstündeki yapraklar.
// Hepsi gözün çevresindeki bir kutuda durur ama dünyaya bağlıdır: sandal ilerleyince kutu kayar, damla kaymaz
// (yer, kutunun boyuna göre sarılır). Hesabın tamamı köşe gölgelendiricisindedir.
import * as THREE from 'three';
import { rastgele } from './gurultu.js';
import { gece as lamba, LAMBA_GLSL } from './isiklar.js';
import { cevre } from './cevre.js';
import { bulutU, bulutGlsl } from './bulut.js';

function orneklenmis(sayi, tohum, kose) {
  const r = rastgele(tohum), v = new Float32Array(sayi * 4); for (let i = 0; i < v.length; i++) v[i] = r();
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(kose, 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('tohum', new THREE.InstancedBufferAttribute(v, 4)); g.instanceCount = sayi; return g;
}
const KARE = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
const SAR = /* glsl */`
attribute vec4 tohum; uniform float zaman; uniform vec3 kutu; uniform float boy;
vec3 sar( vec3 hiz ) { vec3 p = tohum.xyz * kutu + hiz * zaman; vec3 o = cameraPosition; o.y = max( o.y, 0.0 ); return mod( p - o + kutu * 0.5, kutu ) - kutu * 0.5 + o; }
`;

// oran: damla ve tane sayısının payı (Sade kademesinde yarısı)
export function yagisKur(tur, { gokRenk, gece = false, oran = 1 }) {
  const kok = new THREE.Group(); kok.name = 'Yağış';
  const isik = lamba.acik ? { ...lamba.u } : {}, LG = lamba.acik ? LAMBA_GLSL : '', zaman = { value: 0 }, boy = { value: 1080 };
  const ekle = (g, m) => { const n = new THREE.Mesh(g, m); n.frustumCulled = false; n.renderOrder = 13; n.layers.set(1); n.onBeforeRender = (re) => { boy.value = re.domElement.height; }; kok.add(n); };
  const ort = (k) => gokRenk.clone().multiplyScalar(k);
  if (tur === 'yagmur') {
    // yakın ve orta uzaklık: ince, eğik çizgiler. Çizgi, damlanın bir kare boyunca aldığı yoldur
    for (const [sayi, K, uz, son, saydam, tohum] of [[2000, [13, 10, 13], 0.30, 7.5, 0.34, 11], [3400, [44, 16, 44], 0.55, 24, 0.27, 12]]) ekle(orneklenmis(Math.round(sayi * oran), tohum, [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), new THREE.ShaderMaterial({
      name: 'Yağmur', transparent: true, depthWrite: false, fog: false, uniforms: { ...isik, zaman, boy, kutu: { value: new THREE.Vector3(...K) }, renk: { value: ort(gece ? 1.7 : 1.05) } },
      vertexShader: /* glsl */`
        ${SAR} ${LG} varying vec3 vR; uniform vec3 renk; varying vec2 vP;
        void main() {
          vec3 hiz = vec3( 0.9, - 8.2 - 1.6 * tohum.w, 0.5 ), d = sar( hiz ), yon = normalize( hiz );
          vec3 V = d - cameraPosition; float uz = length( V ); vec3 yan = normalize( cross( yon, V ) );
          float en = max( 0.0011, uz * 0.62 / boy );
          vec3 p = d - yon * position.y * ${uz.toFixed(2)} * ( 0.7 + 0.6 * tohum.w ) + yan * position.x * en;
          float a = ${saydam.toFixed(2)} * smoothstep( 0.7, 2.0, uz ) * ( 1.0 - smoothstep( ${(son * 0.55).toFixed(1)}, ${son.toFixed(1)}, uz ) ) * step( 0.0, p.y );
          vR = renk; ${lamba.acik ? 'vR += lambaIsigi( d, vec3( 0.0, 1.0, 0.0 ), 1.0 ) * 0.9;' : ''} vP = vec2( position.y, a );
          gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); if ( a < 0.004 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vR; varying vec2 vP;
        void main() { gl_FragColor = vec4( vR, vP.y * smoothstep( 0.0, 0.25, vP.x ) * ( 1.0 - smoothstep( 0.7, 1.0, vP.x ) ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
  } else {
    for (const [sayi, K, R, son, tohum] of [[2400, [12, 9, 12], 0.0075, 7, 21], [10500, [42, 18, 42], 0.0145, 23, 22]]) ekle(orneklenmis(Math.round(sayi * oran), tohum, KARE), new THREE.ShaderMaterial({
      name: 'Kar tanesi', transparent: true, depthWrite: false, fog: false, uniforms: { ...isik, zaman, boy, kutu: { value: new THREE.Vector3(...K) }, renk: { value: ort(gece ? 2.3 : 1.55) } },
      vertexShader: /* glsl */`
        ${SAR} ${LG} varying vec3 vR; uniform vec3 renk; varying vec3 vP;
        void main() {
          vec3 d = sar( vec3( 0.42, - 0.85 - 0.55 * tohum.w, 0.24 ) );
          float f = zaman * ( 0.7 + 0.9 * tohum.x ) + tohum.w * 43.0; d += vec3( sin( f ), 0.25 * sin( f * 1.7 ), cos( f * 0.83 + tohum.z * 9.0 ) ) * 0.16;      // savrulma
          vec4 m = viewMatrix * vec4( d, 1.0 ); float uz = length( m.xyz ), R = ${R.toFixed(4)} * ( 0.55 + 0.9 * tohum.w * tohum.w ), enAz = uz * 0.9 / boy;
          float a = min( 1.0, R / enAz ) * smoothstep( 0.45, 1.5, uz ) * ( 1.0 - smoothstep( ${(son * 0.6).toFixed(1)}, ${son.toFixed(1)}, uz ) ) * step( 0.0, d.y );
          m.xy += position.xy * max( R, enAz );
          vR = renk; ${lamba.acik ? 'vR += lambaIsigi( d, vec3( 0.0, 1.0, 0.0 ), 1.0 ) * 0.9;' : ''} vP = vec3( position.xy, a * 0.92 );
          gl_Position = projectionMatrix * m; if ( a < 0.01 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vR; varying vec3 vP;
        void main() { float r = length( vP.xy ); gl_FragColor = vec4( vR, vP.z * ( 1.0 - smoothstep( 0.35, 1.0, r ) ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
  }
  return { kok, guncelle: (t) => { zaman.value = t; } };
}

// Sonbahar: suda ağır ağır sürüklenen dökülmüş yapraklar. Sandalın içi ve kıyı derinlikle kendiliğinden örtülür.
export function yuzenYaprak({ gokRenk, gunesIsik, sayi = 130 }) {
  const zaman = { value: 0 }, m = new THREE.ShaderMaterial({
    name: 'Yüzen yaprak', side: THREE.DoubleSide, fog: false, alphaToCoverage: true, uniforms: { zaman, boy: { value: 1080 }, kutu: { value: new THREE.Vector3(34, 1, 34) }, isik: { value: gokRenk.clone().multiplyScalar(0.85).add(gunesIsik.clone().multiplyScalar(0.25)) }, ...(cevre.bulut ? { ...bulutU, gunesPay: { value: gunesIsik.clone().multiplyScalar(0.25) } } : {}) },
    vertexShader: /* glsl */`
      ${SAR} varying vec2 vP; varying vec3 vR; varying float vUz; ${bulutGlsl()}${cevre.bulut ? 'uniform vec3 isik; uniform vec3 gunesPay;' : ''}
      void main() {
        vec3 d = sar( vec3( 0.018, 0.0, 0.011 ) ); float a = tohum.w * 6.283 + 0.12 * sin( zaman * 0.21 + tohum.x * 9.0 ), b = 0.021 + 0.022 * tohum.y;
        vec2 q = vec2( position.x * 0.62, position.y ) * b; vec3 p = vec3( d.x + cos( a ) * q.x - sin( a ) * q.y, 0.006 + 0.004 * position.x * position.x + 0.003 * sin( zaman * 0.8 + tohum.z * 20.0 ), d.z + sin( a ) * q.x + cos( a ) * q.y );
        vP = position.xy; float z = fract( tohum.z * 7.7 );
        vR = z < 0.42 ? vec3( 0.46, 0.24, 0.045 ) : z < 0.72 ? vec3( 0.36, 0.115, 0.026 ) : z < 0.86 ? vec3( 0.21, 0.045, 0.022 ) : vec3( 0.16, 0.085, 0.036 );
${cevre.bulut ? '        vR *= ( isik - gunesPay * ( 1.0 - bulutIsik( d.xz ) ) ) / isik;\n' : ''}        vUz = length( p.xz - cameraPosition.xz ); gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); if ( vUz > 16.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 isik; varying vec2 vP; varying vec3 vR; varying float vUz;
      void main() {
        float y = vP.y * 0.5 + 0.5, en = pow( sin( 3.14159 * pow( y, 0.8 ) ), 0.75 ) * 0.86 + 0.02, k = ( en - abs( vP.x ) ) / max( fwidth( vP.x ), 0.02 );
        if ( k < 0.0 ) discard;
        float damar = 1.0 - 0.28 * smoothstep( 0.09, 0.0, abs( vP.x ) ) - 0.10 * smoothstep( 0.6, 1.0, abs( fract( ( y * 5.0 - abs( vP.x ) * 1.2 ) ) - 0.5 ) * 2.0 );
        gl_FragColor = vec4( vR * isik * damar * 1.15, min( 1.0, k ) * ( 1.0 - smoothstep( 11.0, 16.0, vUz ) ) );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const n = new THREE.Mesh(orneklenmis(sayi, 31, KARE), m); n.name = 'Yüzen yapraklar'; n.frustumCulled = false; n.renderOrder = 3; n.layers.set(1);
  return { kok: n, guncelle: (t) => { zaman.value = t; } };
}
