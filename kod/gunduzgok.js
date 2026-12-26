// Kodla türetilen gündüz gökleri: öğle, kapalı (bulutlu, yağışlı) ve sisli. Eldeki gerçek fotoğrafın bulut dokusu kullanılır
// (gecegok.js'teki yöntem: her nokta çevresinin geniş ortalamasına bölünür, akşam güneşinin parıltısı gider), renk ve ışık yenidir.
// Onaylanan gerçek bir gökyüzü fotoğrafı gelirse manzara.js'te `boya` yerine o fotoğraf verilir.
export const GUNDUZ_GLSL = /* glsl */`
uniform sampler2D gokOrt; uniform vec3 isikYon; uniform vec3 tepeR; uniform vec3 ufukR; uniform vec3 bulutR; uniform vec3 golgeR; uniform vec3 haleR; uniform float kapali; uniform float doku; uniform float bulan;
vec3 gunduzGogu( vec3 d, vec3 foto, vec3 ort ) {
  float y = max( d.y, 0.0 ), m = max( dot( d, isikYon ), 0.0 );
  float l = dot( foto, vec3( 0.2126, 0.7152, 0.0722 ) ), lo = dot( ort, vec3( 0.2126, 0.7152, 0.0722 ) ), oran = clamp( l / max( lo, 1e-4 ), 0.0, 3.0 );
  float mavi = ( foto.b - foto.r ) / max( foto.b + foto.r, 1e-4 );
  float ortu = clamp( smoothstep( 0.30, - 0.02, mavi ) * smoothstep( 0.55, 1.15, oran + 0.35 * ( 1.0 - smoothstep( 0.02, 0.2, mavi ) ) ), 0.0, 1.0 );
  vec3 gok = mix( tepeR, ufukR, pow( 1.0 - y, 4.5 ) );
  gok += haleR * ( 0.10 * pow( m, 3.0 ) + 0.55 * pow( m, 28.0 ) + 3.2 * pow( m, 420.0 ) );
  vec3 bulut = mix( golgeR, bulutR, smoothstep( 0.50, 1.45, oran ) ) * ( 1.0 + 0.35 * pow( m, 6.0 ) );
  gok = mix( gok, bulut, ortu * 0.88 * ( 1.0 - kapali ) );
  // kapalı gök: fotoğraftaki bulutların kabartısı gri örtünün açık ve koyusu olur; ufka doğru örtü incelir, aydınlanır
  // bulan: siste ve yağışta göğün alt bölümü de pusun rengindedir; dağ, önünde kesilmiş kâğıt gibi durmaz, içinde erir
  float yb = max( 0.0, ( y - bulan ) / ( 1.0 - bulan ) ), kab = mix( 1.0, clamp( oran, 0.45, 1.7 ), doku * smoothstep( 0.0, 0.14 + 0.5 * bulan, yb ) );
  vec3 kap = mix( tepeR, ufukR, pow( 1.0 - yb, 2.6 ) ) * kab + haleR * ( 0.30 * pow( m, 5.0 ) + 0.35 * pow( m, 24.0 ) );
  gok = mix( gok, kap, kapali );
  return d.y < 0.0 ? gok * mix( 1.0, 0.16, smoothstep( 0.0, - 0.012, d.y ) ) : gok;
}
`;
export const GUNDUZ_ISLEV = 'gunduzGogu';
// Kubbe: gök ve (açıksa) güneş diski
export const GUNDUZ_KUBBE = (arac) => /* glsl */`
      uniform sampler2D gok; uniform float diskGuc;
      varying vec3 vYon;
      ${arac} ${GUNDUZ_GLSL}
      void main() {
        vec3 d = normalize( vYon ); vec2 uv = gokUv( d );
        vec3 renk = gunduzGogu( d, textureLod( gok, uv, 0.0 ).rgb, textureLod( gokOrt, uv, 0.0 ).rgb );
        renk += haleR * diskGuc * smoothstep( 0.999978, 0.999990, dot( d, isikYon ) );
        gl_FragColor = vec4( renk, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
