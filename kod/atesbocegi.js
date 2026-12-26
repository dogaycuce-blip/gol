// Yaz gecesi ateş böcekleri: köyün dışındaki sazlıklarda seyrek yanıp sönen noktalar. Tek nokta kümesi; gezinme ve yanıp sönme
// köşe gölgelendiricisinde. Sudaki akis ayrıca çizilmez: noktalar suyun aynasında da çizilir (su.js), dalga onları kendisi titretir.
import * as THREE from 'three';
import { rastgele } from './gurultu.js';
import { SAZLIK } from './kiyisusu.js';

export const bocekVar = (k) => k.mevsim === 'yaz' && k.saat === 'gece' && (k.hava === 'acik' || k.hava === 'bulutlu');
const YOGUN = 1.0;                    // sazlığın yarı boyunun metresi başına böcek (yedi öbekte toplam 118)
const GORUNUR = [44, 70];             // her böcek kendi uzaklığında belirir (m): yaklaştıkça tek tek çoğalırlar

export function atesBocegiKur({ kiyi, renderer }) {
  const r = rastgele(6047), yer = [], huy = [], obek = [];
  for (const [s0, yari] of SAZLIK) {
    const o = kiyi.nokta(s0, 0); obek.push([o.x, o.z, yari]);
    for (let i = 0; i < Math.round(yari * YOGUN); i++) {
      const y = kiyi.nokta(s0 + (r() + r() - 1) * yari * 1.1, -2.2 + 4.6 * r());      // sazların içi, su kenarı ve hemen ardındaki ot
      yer.push(y.x, Math.max(0, kiyi.zemin(y.x, y.z)) + 0.55 + 1.35 * r(), y.z);
      huy.push(r(), 3.2 + 3.6 * r(), GORUNUR[0] + (GORUNUR[1] - GORUNUR[0]) * r(), 0.65 + 0.35 * r());   // tohum, yanma aralığı (sn), belirdiği uzaklık, parlaklık
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(yer, 3)); geo.setAttribute('huy', new THREE.Float32BufferAttribute(huy, 4));
  const m = new THREE.ShaderMaterial({
    name: 'Ateş böceği', transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { zaman: { value: 0 }, boy: { value: 1080 }, renk: { value: new THREE.Color() } },
    vertexShader: /* glsl */`
      attribute vec4 huy; uniform float zaman; uniform float boy; varying float vGuc;
      float kar1( float n ) { return fract( sin( n * 78.233 + huy.x * 437.31 ) * 4375.5453 ); }
      void main() {
        // yavaş, kapanmayan bir eğride gezinir (yaklaşık bir metre)
        float f = huy.x * 6.2832, z = zaman * ( 0.75 + 0.5 * huy.w );
        vec3 d = position + vec3( 0.65 * sin( z * 0.31 + f ) + 0.30 * sin( z * 0.73 + f * 3.1 ), 0.20 * sin( z * 0.47 + f * 2.3 ) + 0.10 * sin( z * 1.13 + f * 5.0 ), 0.65 * cos( z * 0.27 + f * 1.7 ) + 0.30 * sin( z * 0.67 + f * 4.3 ) );
        // her aralıkta bir kez, başka bir anda yanar; kimi aralığı boş geçer
        float n = floor( zaman / huy.y + huy.x * 9.0 ), sn = fract( zaman / huy.y + huy.x * 9.0 ) * huy.y - kar1( n ) * ( huy.y - 1.1 );
        float yanma = step( 0.28, kar1( n + 17.0 ) ) * smoothstep( 0.0, 0.14, sn ) * ( 1.0 - smoothstep( 0.26, 1.05, sn ) );
        vec4 g = viewMatrix * vec4( d, 1.0 ); float uz = length( g.xyz );
        vGuc = yanma * huy.w * ( 1.0 - smoothstep( huy.z - 6.0, huy.z, uz ) );
        gl_Position = projectionMatrix * g;
        gl_PointSize = boy / 1080.0 * min( 7.0 + 150.0 / uz, 46.0 );
        if ( vGuc < 0.01 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 renk; varying float vGuc;
      void main() { float q = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( renk * vGuc * ( exp( - q * q * 22.0 ) + 0.26 * exp( - q * q * 4.0 ) ) * ( 1.0 - smoothstep( 0.75, 1.0, q ) ), 1.0 ); }`,
  });
  const nokta = new THREE.Points(geo, m); nokta.name = 'Ateş böcekleri'; nokta.frustumCulled = false; nokta.renderOrder = 12;   // sudan (2) ve gökten (10) sonra: arada çizilirse silinir
  // Ekrana doğrudan görünen renk yazılır; aynanın dokusu ise pozlamadan önceki ışığı tutar, su onu sonra pozlar.
  const RENK = new THREE.Color(0.80, 1.0, 0.36), AYNA = RENK.clone().convertSRGBToLinear();
  nokta.onBeforeRender = (re) => {
    const h = re.getRenderTarget(); m.uniforms.boy.value = h ? h.height : re.domElement.height;
    if (h) m.uniforms.renk.value.copy(AYNA).multiplyScalar(2.2 / renderer.toneMappingExposure); else m.uniforms.renk.value.copy(RENK);
    m.uniformsNeedUpdate = true;
  };
  return { nokta, obek, guncelle: (t, k) => { m.uniforms.zaman.value = t; nokta.visible = obek.some(([x, z, yari]) => Math.hypot(x - k.x, z - k.z) < GORUNUR[1] + yari * 1.1 + 5); } };
}
