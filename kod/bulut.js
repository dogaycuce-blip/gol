// Bulutun gölgesi: açık öğlede yamacın, köyün ve suyun üstünden ağır ağır geçen tek bir yumuşak leke. Yalnız doğrudan güneşi kısar;
// gök yerinde durur (fotoğraf kaydırılırsa güneş de kayar). Bütün malzemeler aynı nesneyi okur. three.js kullanmaz: sinama/bulut-sina.mjs
import { cevre } from './cevre.js';
import { YON } from './esinti.js';
export const BULUT = { hiz: 7, uzak: 1500, yari: [180, 300], ilk: [15, 60], ara: [60, 160], yan: 260, koyu: 0.70 };      // m/sn; yolun yarısı (m); lekenin yarı boyu; sn; sandalın yanından en çok bu kadar açıktan geçer (m); en koyu yerde kısılan güneş payı
export const bulutU = { bulutYer: { value: { x: 0, y: 0, z: 300, w: 0 } } };      // x, y: ortası (dünya x, z), z: yarı boy, w: koyuluk
export const bulutVar = (k) => k.hava === 'acik' && k.saat === 'ogle';

// güneşin kalan payı (0–1); koşulda yoksa 1 sabittir ve gölgelendiricinin metnine girmez
export const bulutGlsl = () => (cevre.bulut ? /* glsl */`
uniform vec4 bulutYer;
float bulutIsik( vec2 p ) {
  if ( bulutYer.w <= 0.0 ) return 1.0;
  vec2 d = ( p - bulutYer.xy ) / bulutYer.z; if ( dot( d, d ) > 5.0 ) return 1.0;
  d += 0.20 * sin( d.yx * 2.7 + bulutYer.z ) + 0.08 * sin( d.yx * 6.1 + 1.7 );
  d = vec2( dot( d, vec2( ${YON[0]}, ${YON[1]} ) ) * 0.72, dot( d, vec2( - ${YON[1]}, ${YON[0]} ) ) );
  return 1.0 - bulutYer.w * ( 1.0 - smoothstep( 0.45, 1.15, length( d ) ) );
}
` : '');
const yum = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function bulutIsik(x, z, b = bulutU.bulutYer.value) {
  if (b.w <= 0) return 1; let u = (x - b.x) / b.z, v = (z - b.y) / b.z; if (u * u + v * v > 5) return 1;
  const a = u + 0.20 * Math.sin(v * 2.7 + b.z) + 0.08 * Math.sin((v) * 6.1 + 1.7), c = v + 0.20 * Math.sin(u * 2.7 + b.z) + 0.08 * Math.sin((u) * 6.1 + 1.7);
  return 1 - b.w * (1 - yum(0.45, 1.15, Math.hypot((a * YON[0] + c * YON[1]) * 0.72, -a * YON[1] + c * YON[0])));
}

export function bulutKur({ acik, r = Math.random }) {
  const b = bulutU.bulutYer.value, A = BULUT, ara = ([p, q]) => p + r() * (q - p); let kalan = ara(A.ilk), geciyor = false, yol = 0; b.w = 0;
  return {
    acik, get geciyor() { return geciyor; },
    guncelle(sure, x, z) {
      if (!acik) return;
      if (!geciyor) { kalan -= sure; if (kalan > 0) return; geciyor = true; b.z = ara(A.yari); const yan = (r() * 2 - 1) * A.yan; yol = -A.uzak; b.x = x + YON[0] * yol - YON[1] * yan; b.y = z + YON[1] * yol + YON[0] * yan; }
      yol += A.hiz * sure; b.x += YON[0] * A.hiz * sure; b.y += YON[1] * A.hiz * sure;
      b.w = A.koyu * yum(-A.uzak, -A.uzak + 250, yol) * (1 - yum(A.uzak - 250, A.uzak, yol));      // uzakta belirir, uzakta dağılır
      if (yol >= A.uzak) { geciyor = false; b.w = 0; kalan = ara(A.ara); }
    },
    burada: (x, z) => bulutIsik(x, z),
    zorla(x, z, yari = 320, koyu = A.koyu) { geciyor = true; yol = 0; Object.assign(b, { x, y: z, z: yari, w: koyu }); },
  };
}
