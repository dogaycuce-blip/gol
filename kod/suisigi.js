// Sudan seken güneş: alçak güneşte rıhtım duvarında, iskelenin altında ve kemerlerde gezinen soluk ışık ağı; yüksek güneşte sığ dipte.
// Ağ kodla hesaplanır (doku yok). Yalnız suya yakın yüzeylerde çalışır; güneş görünmüyorsa hiç yoktur.
import { cevre } from './cevre.js';
import { esintiU } from './esinti.js';
export const suIsigiU = { suIsikGuc: { value: { x: 0, y: 0 } }, suIsikYon: { value: { x: 0, y: 1, z: 0 } }, esintiSaat: esintiU.esintiSaat };      // x: duvara, y: dibe vuran pay; yön: güneşe doğru

// yuk: güneşin yüksekliği (radyan). Alçak güneşin sudan yansıyan payı büyüktür, dibe inen payı küçük.
export function suIsigiKur({ gunesYon, yuk, acik }) {
  const s = Math.sin(Math.max(0.02, yuk)), F = 0.02 + 0.98 * Math.pow(1 - s, 5);
  suIsigiU.suIsikYon.value = { x: gunesYon.x, y: gunesYon.y, z: gunesYon.z };
  suIsigiU.suIsikGuc.value = acik ? { x: Math.min(0.62, F * 1.25), y: Math.min(0.9, s * 1.1) } : { x: 0, y: 0 };
}
export const suIsigiGlsl = () => (cevre.suIsigi ? /* glsl */`
uniform vec2 suIsikGuc; uniform vec3 suIsikYon;
float suAgi( vec2 p, float t ) {      // iki kat bükülmüş çizgi ağı: 0–1, çoğu yerde 0'a yakın
  p += 0.85 * sin( p.yx * 0.93 + vec2( t * 0.71, - t * 0.57 ) ); p += 0.42 * sin( p.yx * 2.13 + vec2( - t * 0.93, t * 0.83 ) + 1.7 );
  float a = abs( sin( p.x * 1.13 + 0.6 * sin( p.y * 0.71 + t * 0.4 ) ) ), b = abs( sin( p.y * 1.27 + 0.6 * sin( p.x * 0.83 - t * 0.5 ) + 0.9 ) );
  float c = 1.0 - min( a, b ); c *= c; c *= c; return c * c;
}
// d: dünya yeri, N: dünya normali. Suyun yansıttığı güneş aşağıdan gelir: güneşe bakan yüzler ve alttan görünen yüzler alır.
float suSeken( vec3 d, vec3 N, float t ) {
  if ( d.y > 6.5 || suIsikGuc.x <= 0.0 ) return 0.0;
  float nl = max( dot( N, normalize( vec3( suIsikYon.x, - max( suIsikYon.y, 0.12 ), suIsikYon.z ) ) ), 0.0 ); if ( nl <= 0.0 ) return 0.0;
  vec2 q = vec2( dot( d.xz, vec2( 0.80, 0.60 ) ), dot( d.xz, vec2( - 0.60, 0.80 ) ) + d.y * 1.7 );      // yüzeyin yönünden bağımsız: pürüzlü taşta desen dağılmaz
  float yayil = clamp( d.y / 4.0, 0.0, 1.0 );      // sudan uzaklaştıkça ağ yumuşar (ölçek sabit: yer büyük sayıdır, ölçek oynarsa desen çizgi çizgi bozulur)
  float ag = suAgi( q * 2.1, t * 1.15 );
  return suIsikGuc.x * nl * ( 0.02 + 2.1 * mix( ag, 0.16, yayil * 0.5 ) ) * exp( - max( d.y, 0.0 ) / 2.1 );
}
` : '');
