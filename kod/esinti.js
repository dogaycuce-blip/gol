// Esinti: gölün üstünden geçen tek bir rüzgâr kuşağı. Uzakta doğar, sandala doğru yürür, geçer, su yeniden durulur. Su, ağaç, ot, saz,
// sandalın salınımı ve rüzgâr sesi aynı kuşağı okur: önce görülür, sonra duyulur. three.js kullanmaz: sinama/esinti-sina.mjs
export const YON = [0.874, 0.486];               // estiği yön; yağmurun eğimiyle aynı (yagis.js)
export const ESINTI = { hiz: 8, uzak: 380, oteye: 420, on: 16, ilk: [35, 70], ara: [70, 170], boy: [100, 170] };      // m/sn; kuşak sandaldan bu kadar uzakta doğar ve biter (m); ön kenarın yumuşaklığı (m); sn; kuşağın eni (m)
// x: ön kenarın rüzgâr yönündeki yeri, y: güç, z: en, w: kenarın kıvrımı. Bütün gölgelendiriciler bu nesneyi paylaşır.
export const esintiU = { esinti: { value: { x: -1e6, y: 0, z: 100, w: 0 } }, esintiSaat: { value: 0 } };

export const ESINTI_GLSL = /* glsl */`
uniform vec4 esinti; uniform float esintiSaat;
const vec2 ESINTI_YON = vec2( ${YON[0]}, ${YON[1]} );
float esintiGuc( vec2 p ) {
  if ( esinti.y <= 0.0 ) return 0.0;
  float c = dot( p, vec2( - ESINTI_YON.y, ESINTI_YON.x ) ), u = esinti.x - dot( p, ESINTI_YON ) - 9.0 * sin( c / 31.0 + esinti.w ) - 4.0 * sin( c / 13.0 + 2.1 * esinti.w );
  return esinti.y * smoothstep( 0.0, ${ESINTI.on}.0, u ) * ( 1.0 - smoothstep( esinti.z * 0.35, esinti.z, u ) );
}
`;
const yum = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function esintiGuc(x, z, e = esintiU.esinti.value) {
  if (e.y <= 0) return 0;
  const c = -x * YON[1] + z * YON[0], u = e.x - (x * YON[0] + z * YON[1]) - 9 * Math.sin(c / 31 + e.w) - 4 * Math.sin(c / 13 + 2.1 * e.w);
  return e.y * yum(0, ESINTI.on, u) * (1 - yum(e.z * 0.35, e.z, u));
}

// havaya göre güç; siste hava durgundur
export const esintiGucu = (k) => ({ acik: 0.75, bulutlu: 1, sisli: 0, yagisli: k.mevsim === 'kis' ? 0.45 : 0.8 }[k.hava]) * (k.saat === 'gece' ? 0.75 : 1);

export function esintiKur({ kosul, acik = true, r = Math.random }) {
  const e = esintiU.esinti.value, A = ESINTI, ara = ([a, b]) => a + r() * (b - a), guc = acik ? esintiGucu(kosul) : 0; let kalan = ara(A.ilk), esiyor = false, kat = 1;
  e.x = -1e6; e.y = 0;
  const basla = (x, z) => { esiyor = true; e.x = x * YON[0] + z * YON[1] - A.uzak; e.y = guc * (0.75 + 0.25 * r()); e.z = ara(A.boy); e.w = r() * 6.28; };
  return {
    guc, get esiyor() { return esiyor; },
    // dönen: sandalın salınımının katı (yumuşak: birden artmaz)
    guncelle(sure, x, z) {
      esintiU.esintiSaat.value += sure;
      if (guc > 0) {
        if (!esiyor) { kalan -= sure; if (kalan <= 0) basla(x, z); }
        else { e.x += A.hiz * sure; if (e.x - e.z > x * YON[0] + z * YON[1] + A.oteye) { esiyor = false; e.y = 0; kalan = ara(A.ara); } }
      }
      kat += (1 + 1.5 * esintiGuc(x, z) - kat) * (1 - Math.exp(-sure / 1.8)); return kat;
    },
    burada: (x, z) => esintiGuc(x, z),
    // sınama için: kuşağın ön kenarını sandalın `u` metre ötesine koyar (eksi: daha gelmedi)
    zorla(x, z, u, g = 0.9, boy = 130) { esiyor = true; Object.assign(e, { x: x * YON[0] + z * YON[1] + u, y: g, z: boy, w: 1.3 }); },
  };
}
