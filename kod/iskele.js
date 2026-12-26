// Köyün ve mezranın su kenarı: taş rıhtım (merdivenler, kayık rampası, rıhtım eşyası), ahşap iskeleler ve bağlı tekneler.
// Rıhtımın yüzü ve arka kenarı kiyi.js'teki RIHTIM ölçülerinden gelir; altındaki zemini de o alçaltır.
//
// Yerler iki türlü verilir:
//   (s, m, y)  kıyı boyunca metre, rıhtım duvarının yüzünden içeri metre (suda eksi), yükseklik: kıyının kıvrımını izler;
//   çerçeve    bir noktaya oturan düz eksenler: x kıyı boyunca (+s), y yukarı, z göle doğru: iskele, bank, lamba gibi düz nesneler için.
// Katmanlar: 0 = görüntü ve sudaki yansıma, 1 = yalnız görüntü (küçük ayrıntı ve iskelenin tahtaları).
import * as THREE from 'three';
import { pusBagla, karli } from './hava.js';
import { gurultuDokusu } from './arazi.js';
import { RIHTIM } from './kiyi.js';
import { rastgele, karis, kis } from './gurultu.js';
import { gece, kaynakEkle } from './isiklar.js';
import { kar, KarAg, karMalzemesi, karDalga } from './kar.js';

const DER = Math.PI / 180;
const carp = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// --- ağ kurucusu ---
// Köşe başına: konum, normal, doku yeri, renk ve `boya` (0: çıplak malzeme, renk = ton; 1: boyalı; 2: rengi örnekten gelen boya; 3: branda ya da çiçek kartı)
// duzUv: düz renkli yığınlarda bütün köşeler dokunun beyaz yerinden okur (çiçek kartları dışında)
class Yigin {
  constructor(duzUv = null) { this.duzUv = duzUv; this.p = []; this.n = []; this.uv = []; this.c = []; this.b = []; this.i = []; }
  get ucgen() { return this.i.length / 3; }
  kose(P, N, u, v, c, b = 0) { if (this.duzUv && b !== 3) [u, v] = this.duzUv; this.p.push(P[0], P[1], P[2]); this.n.push(N[0], N[1], N[2]); this.uv.push(u, v); this.c.push(c[0], c[1], c[2]); this.b.push(b); return this.b.length - 1; }
  // köşeler, yüze karşıdan bakınca saatin tersine. uv: [[u,v] × 4]; renk: tek renk ya da köşe başına dört renk
  dort(A, B, C, D, uv, renk, b = 0) {
    const ax = B[0] - A[0], ay = B[1] - A[1], az = B[2] - A[2], cx = C[0] - A[0], cy = C[1] - A[1], cz = C[2] - A[2];
    let x = ay * cz - az * cy, y = az * cx - ax * cz, z = ax * cy - ay * cx; const l = Math.hypot(x, y, z) || 1;
    const N = [x / l, y / l, z / l], r = Array.isArray(renk[0]) ? renk : [renk, renk, renk, renk];
    const k = this.kose(A, N, uv[0][0], uv[0][1], r[0], b);
    this.kose(B, N, uv[1][0], uv[1][1], r[1], b); this.kose(C, N, uv[2][0], uv[2][1], r[2], b); this.kose(D, N, uv[3][0], uv[3][1], r[3], b);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  uc(A, B, C, renk, b = 0) {
    const ax = B[0] - A[0], ay = B[1] - A[1], az = B[2] - A[2], cx = C[0] - A[0], cy = C[1] - A[1], cz = C[2] - A[2];
    const x = ay * cz - az * cy, y = az * cx - ax * cz, z = ax * cy - ay * cx, l = Math.hypot(x, y, z) || 1, N = [x / l, y / l, z / l];
    const k = this.kose(A, N, 0.02, 0.02, renk, b); this.kose(B, N, 0.3, 0.02, renk, b); this.kose(C, N, 0.16, 0.06, renk, b); this.i.push(k, k + 1, k + 2);
  }
  // Çerçevede iki köşesi verilen kutu. yuz: çizilecek yüzler (u üst, a alt, o göle bakan, k karaya bakan, s +x, l -x).
  // damar: ahşapta damar ekseni ('x', 'y', 'z'): her kutu dokudaki on iki tahtadan birini kullanır, tahta aralığı yüze düşmez.
  kutu(F, a, b, renk, { yuz = 'uaoksl', damar = null, r = null, boya = 0, olcek = 1, ustRenk = null } = {}) {
    const [x0, y0, z0] = a, [x1, y1, z1] = b, ku = r ? r() * 7 : 0, sira = r ? Math.floor(r() * 12) : 3;
    const Y = {
      u: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 2], a: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, 2],
      o: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 1], k: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 1],
      s: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 2, 1], l: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], 2, 1],
    };
    const eks = damar ? 'xyz'.indexOf(damar) : -1, boy = [x1 - x0, y1 - y0, z1 - z0];
    for (const f of yuz) {
      const q = Y[f], e0 = q[4], e1 = q[5];
      const uv = [0, 1, 2, 3].map((k) => {
        const P = q[k];
        if (eks < 0) return [P[e0] / olcek + ku, P[e1] / olcek + ku * 0.7];
        const uzun = e0 === eks ? e0 : e1 === eks ? e1 : e0, kisa = uzun === e0 ? e1 : e0, dik = e0 !== eks && e1 !== eks;
        const t = (P[kisa] - a[kisa]) / (boy[kisa] || 1);
        return [P[uzun] / 1.8 * (dik ? 0.35 : 1) + ku, (sira + 0.17 + 0.66 * kis(t, 0, 1) * Math.min(1, boy[kisa] / 0.09)) / 12];
      });
      this.dort(F(...q[0]), F(...q[1]), F(...q[2]), F(...q[3]), uv, f === 'u' && ustRenk ? ustRenk : renk, boya);
    }
  }
  // Çerçevenin y ekseninde silindir ya da kesik koni. Ahşapta damar boyuna; doku çevrede ileri geri sarılır, ek yeri görünmez.
  silindir(F, r0, r1, y0, y1, N, renk, { ust = 0, ustRenk = null, sira = 0, kay = 0, x = 0, z = 0, renkUst = null, boya = 0 } = {}) {
    const O = F(0, 0, 0), yon = (a) => { const q = F(Math.cos(a), 0, Math.sin(a)); return [q[0] - O[0], q[1] - O[1], q[2] - O[2]]; };
    const ilk = this.b.length;
    for (let j = 0; j <= N; j++) {
      const a = -j / N * Math.PI * 2, n = yon(a), v = (sira + 0.16 + 0.68 * Math.abs(((j / N * 4) % 2) - 1)) / 12;
      this.kose(F(x + Math.cos(a) * r0, y0, z + Math.sin(a) * r0), n, y0 / 1.8 + kay, v, renk, boya);
      this.kose(F(x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1), n, y1 / 1.8 + kay, v, renkUst || renk, boya);
    }
    for (let j = 0; j < N; j++) { const k = ilk + j * 2; this.i.push(k, k + 2, k + 3, k, k + 3, k + 1); }
    if (ust) {                                               // tepe: hafif bombeli kapak
      const c = ustRenk || renk, t = F(x, y1 + ust, z), n = [0, 1, 0], o = this.kose(t, n, kay, (sira + 0.5) / 12, c, boya), b0 = this.b.length;
      for (let j = 0; j <= N; j++) { const a = -j / N * Math.PI * 2, q = yon(a); this.kose(F(x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1), [q[0] * 0.4, 0.9, q[2] * 0.4], kay + 0.05 * Math.cos(a), (sira + 0.5 + 0.3 * Math.sin(a)) / 12, c, boya); }
      for (let j = 0; j < N; j++) this.i.push(o, b0 + j, b0 + j + 1);
    }
  }
  // Döner gövde (dökme demir baba, lamba tabanı, saksı): profil [[yarıçap, y], …] aşağıdan yukarı. renk: tek renk ya da (halka no) => renk
  torna(F, profil, N, renk, { x = 0, z = 0, boya = 0 } = {}) {
    const O = F(0, 0, 0), ton = (k) => (typeof renk === 'function' ? renk(k) : renk);
    for (let k = 0; k < profil.length - 1; k++) {
      const [r0, y0] = profil[k], [r1, y1] = profil[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / l, nr = (y1 - y0) / l, ilk = this.b.length;
      for (let j = 0; j <= N; j++) {
        const a = -j / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = F(c * nr, ny, s * nr), n = [q[0] - O[0], q[1] - O[1], q[2] - O[2]];
        this.kose(F(x + c * r0, y0, z + s * r0), n, 0, 0, ton(k), boya); this.kose(F(x + c * r1, y1, z + s * r1), n, 0, 0, ton(k + 1), boya);
      }
      for (let j = 0; j < N; j++) { const i = ilk + j * 2; if (r0 > 1e-4) this.i.push(i, i + 2, i + 3); if (r1 > 1e-4) this.i.push(i, i + 3, i + 1); }
    }
  }
  // Noktalar boyunca ince boru (halat, çember, dirsek). renk: tek renk ya da (k) => renk
  boru(nok, r, N, renk, { kapali = false, boya = 0 } = {}) {
    const n = nok.length, V = (k) => new THREE.Vector3(...nok[(k + n) % n]), T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), don = n + (kapali ? 1 : 0), ilk = this.b.length;
    for (let k = 0; k < don; k++) {
      const a = kapali || k > 0 ? V(k - 1) : V(k), b = kapali || k < n - 1 ? V(k + 1) : V(k); T.copy(b).sub(a).normalize();
      if (k === 0) U.set(Math.abs(T.y) > 0.9 ? 1 : 0, Math.abs(T.y) > 0.9 ? 0 : 1, 0);
      U.addScaledVector(T, -U.dot(T)).normalize(); W.crossVectors(T, U);
      const P = nok[k % n], c = typeof renk === 'function' ? renk(k) : renk;
      for (let j = 0; j <= N; j++) { const t = j / N * Math.PI * 2 + 0.6, x = Math.cos(t), y = Math.sin(t), q = [U.x * x + W.x * y, U.y * x + W.y * y, U.z * x + W.z * y]; this.kose([P[0] + q[0] * r, P[1] + q[1] * r, P[2] + q[2] * r], q, k * 0.1, (3.2 + 0.6 * Math.abs(((j / N * 2) % 2) - 1)) / 12, c, boya); }
    }
    for (let k = 0; k < don - 1; k++) for (let j = 0; j < N; j++) { const a = ilk + k * (N + 1) + j, b = a + N + 1; this.i.push(a, a + 1, b + 1, a, b + 1, b); }
  }
  bitir() {
    const g = new THREE.BufferGeometry(), F = (v, n) => new THREE.Float32BufferAttribute(v, n);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.uv, 2)); g.setAttribute('color', F(this.c, 3)); g.setAttribute('boya', F(this.b, 1));
    g.setIndex(this.i); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

// Çerçeve: matrisi olan, (x, y, z) → dünya noktası veren işlev
function cerceve(m4) {
  const e = m4.elements, F = (x, y, z) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
  F.m = m4;
  F.alt = (x, y, z, ry = 0, rx = 0, rz = 0) => cerceve(m4.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z)));
  return F;
}

// --- malzemeler ---
// Aşağı bakan yüzler (karina, kiriş altı, kapak taşının altı): ortam fotoğrafının alt yarısının parıltısını değil koyu suyu yansıtır,
// ama güneşli duvardan ve sudan geri dönen zayıf, sıcak bir ışık alır (yoksa simsiyah kalırlar).
const ALT_KOYU = /* glsl */`
        { float dikN = inverseTransformDirection( normal, viewMatrix ).y, acK = smoothstep( - 0.9, 0.2, dikN ); reflectedLight.indirectDiffuse *= 0.80 + 0.20 * acK; reflectedLight.indirectSpecular *= 0.15 + 0.85 * acK;
          #if NUM_DIR_LIGHTS > 0
          reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[ 0 ].color * vec3( 0.050, 0.043, 0.033 ) * ( 1.0 - acK ) * RECIPROCAL_PI;
          #endif
        }`;
// Taş: fotoğraftaki turuncuyu griye çeker; su çizgisinde düzensiz yosun ve ıslaklık bandı, yukarıdan akan kir izleri.
// cesit: örgünün 2 m'lik yinelemesi kırılır: duvar boyunca yavaş değişen bir gürültü, dokunun kaydırılmış kopyalarından birini seçer;
// iki kopyanın birleştiği yerde geçiş derzleri izler. Geçiş dışında tek örnek okunur. boya = 1 olan yüzler (tek taş kapaklar) buna girmez.
function tasMalzemesi(ek, leke, { harita, normal, ort, hedef, denge, renkPay, kuvvet = 1, puruz = 0.93, cesit = false, ad }) {
  const v = (a) => 'vec3( ' + a.map((x) => x.toFixed(4)).join(', ') + ' )';
  const m = pusBagla(new THREE.MeshStandardMaterial({ map: harita, normalMap: normal, normalScale: new THREE.Vector2(kuvvet, kuvvet), vertexColors: true, roughness: puruz, metalness: 0 }), (shader) => {
    ek(shader);
    shader.uniforms.leke = { value: leke };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float boya; varying float vYuk; varying float vSabit;').replace('#include <project_vertex>', '#include <project_vertex>\nvYuk = transformed.y; vSabit = boya;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vYuk; varying float vSabit; uniform sampler2D leke;\nfloat islakK = 0.0;')
      .replace('#include <normal_fragment_maps>', cesit ? THREE.ShaderChunk.normal_fragment_maps.replace(/texture2D\( normalMap, vNormalMapUv \)/g, 'tN') : '#include <normal_fragment_maps>')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${ALT_KOYU}
        { float kuyu = mix( 0.10, 1.0, smoothstep( 0.03, 0.18, vColor.r ) ); reflectedLight.directDiffuse *= kuyu; reflectedLight.directSpecular *= kuyu; reflectedLight.indirectDiffuse *= kuyu; reflectedLight.indirectSpecular *= kuyu; }`)   // su çıkışlarının içi
      .replace('#include <map_fragment>', (cesit ? /* glsl */`
        float sec = textureLod( leke, vMapUv * vec2( 0.058, 0.050 ) + 0.13, 3.0 ).a * 9.0, secF = fract( sec ), secN = floor( sec );
        vec2 kayA = vec2( 0.0 ), kayB = vec2( 0.0 ), gx = dFdx( vMapUv ), gy = dFdy( vMapUv );
        if ( vSabit > 0.5 ) secF = 0.0; else { kayA = fract( vec2( 0.381, 0.617 ) * secN ); kayB = fract( vec2( 0.381, 0.617 ) * ( secN + 1.0 ) ); }
        vec3 tR, tA, tB; vec4 tN;
        if ( secF < 0.24 ) { tR = textureGrad( map, vMapUv + kayA, gx, gy ).rgb; tN = textureGrad( normalMap, vMapUv + kayA, gx, gy ); }
        else if ( secF > 0.76 ) { tR = textureGrad( map, vMapUv + kayB, gx, gy ).rgb; tN = textureGrad( normalMap, vMapUv + kayB, gx, gy ); }
        else {
          tA = textureGrad( map, vMapUv + kayA, gx, gy ).rgb; tB = textureGrad( map, vMapUv + kayB, gx, gy ).rgb;
          float secW = smoothstep( 0.44, 0.56, secF + 0.55 * clamp( dot( tB - tA, vec3( 0.30, 0.55, 0.15 ) ) / ${ort.toFixed(4)}, - 0.36, 0.36 ) );
          tR = mix( tA, tB, secW ); tN = mix( textureGrad( normalMap, vMapUv + kayA, gx, gy ), textureGrad( normalMap, vMapUv + kayB, gx, gy ), secW );
        }` : /* glsl */`
        vec3 tR = texture2D( map, vMapUv ).rgb;`) + /* glsl */`
        vec4 lk = texture2D( leke, vMapUv * vec2( 0.11, 0.17 ) + 0.37 );
        vec4 ak = texture2D( leke, vMapUv * vec2( 1.30, 0.15 ) );
        float par = dot( tR, vec3( 0.30, 0.55, 0.15 ) ) / ${ort.toFixed(4)};
        vec3 tas = mix( ${v(hedef)} * par, tR * ${v(denge)}, ${renkPay.toFixed(2)} ) * vColor.rgb;
        tas *= 0.58 + 0.84 * lk.r;
        tas = mix( tas, tas * vec3( 0.86, 0.96, 1.02 ), smoothstep( 0.45, 0.70, lk.g ) );
        tas *= 1.0 - 0.34 * smoothstep( 0.52, 0.78, ak.r ) * smoothstep( - 0.4, 0.6, vYuk );
        float yb = vYuk + ( lk.b - 0.5 ) * 0.70 + ( ak.g - 0.5 ) * 0.40 + ( 1.0 - par ) * 0.16;   // derzlerde daha yukarı tırmanır
        float yosunK = smoothstep( 0.66, 0.16, yb );
        tas = mix( tas, vec3( 0.036, 0.041, 0.017 ) * ( 0.35 + 0.75 * par ), yosunK * 0.88 );
        islakK = smoothstep( 0.30, 0.10, vYuk + ( lk.b - 0.5 ) * 0.24 + ( ak.g - 0.5 ) * 0.20 );
        tas *= 1.0 - 0.70 * islakK;
        diffuseColor.rgb *= tas;`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.72, islakK * 0.9 );');
  });
  m.customProgramCacheKey = () => 'iskele-tas-' + ad;
  return karli(m);
}
// Branda: güneş arkadan vurunca bezin içinden sıcak bir ışık geçer
const KUMAS = /* glsl */`
        #if NUM_DIR_LIGHTS > 0
        if ( vKumas > 0.5 ) { float tersN = - dot( normal, directionalLights[ 0 ].direction ); if ( tersN > 0.0 ) reflectedLight.directDiffuse += directionalLights[ 0 ].color * tersN * koyGolgeOku( vKoyGolge, tersN ) * diffuseColor.rgb * vec3( 0.52, 0.42, 0.28 ) * RECIPROCAL_PI; }
        #endif`;
// Ahşap: cilalı kırmızı fotoğraf yalnız damar olarak kullanılır, renk köşeden gelir (güneşte ağarmış gri kahve).
// Boyalı yerlerde damar belli belirsiz kalır, boya yer yer soyulur. Su çizgisinde koyu ve yosunlu.
// tekne: iki yüzlü; su çizgisi kiri yalnız boyalı bordada (içerideki çıplak tahtalar kurudur), branda (boya 3) arkadan vuran güneşi geçirir.
function ahsapMalzemesi(ek, leke, { harita, normal, tekne: iki = false }) {
  const m = pusBagla(new THREE.MeshStandardMaterial({ map: harita, normalMap: normal, normalScale: new THREE.Vector2(0.7, 0.7), vertexColors: true, roughness: 0.9, metalness: 0, side: iki ? THREE.DoubleSide : THREE.FrontSide }), (shader) => {
    ek(shader);
    shader.uniforms.leke = { value: leke };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float boya; varying float vBoya; varying float vKumas; varying float vYuk;')
      .replace('#include <color_vertex>', /* glsl */`
        vColor = vec4( color, 1.0 ); vBoya = min( boya, 1.0 ); vKumas = step( 2.5, boya );
        #ifdef USE_INSTANCING_COLOR
          if ( boya > 1.5 && boya < 2.5 ) vColor.rgb = instanceColor.rgb * color.r;
        #endif`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvYuk = transformed.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vBoya; varying float vKumas; varying float vYuk; uniform sampler2D leke;\nfloat islakK = 0.0;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${ALT_KOYU}${iki ? KUMAS : ''}`)
      .replace('#include <map_fragment>', /* glsl */`
        float damar = min( texture2D( map, vMapUv ).r / 0.162, 2.2 );
        vec4 lk = texture2D( leke, vMapUv * vec2( 0.45, 1.1 ) );
        vec3 ciplak = vColor.rgb * ( 0.36 + 0.64 * damar ) * ( 0.78 + 0.44 * lk.r );
        vec3 boyali = vColor.rgb * ( 0.84 + 0.16 * damar ) * ( 0.86 + 0.28 * lk.r );
        float soyuk = smoothstep( 0.70, 0.98, lk.g + ( 1.0 - damar ) * 0.20 ) * 0.7;
        boyali = mix( boyali, vec3( 0.15, 0.125, 0.095 ) * ( 0.4 + 0.6 * damar ), soyuk );
        vec3 ahsapR = mix( ciplak, boyali, vBoya );
        float yb = vYuk + ( lk.b - 0.5 ) * 0.22;
        ${iki ? /* glsl */`
        float yosunK = smoothstep( 0.17, 0.03, vYuk + ( lk.b - 0.5 ) * 0.16 ) * vBoya * 0.80;
        islakK = smoothstep( 0.10, 0.02, vYuk + ( lk.b - 0.5 ) * 0.08 ) * vBoya * 0.6;
        ahsapR *= 1.0 - 0.24 * vBoya * ( 1.0 - vKumas ) * smoothstep( 0.48, 0.74, texture2D( leke, vec2( vMapUv.x * 1.9 + 0.21, 0.37 ) ).r );   // bordadan süzülen kir` : /* glsl */`
        float yosunK = smoothstep( 0.42, 0.10, yb ) * ( 1.0 - 0.80 * vBoya );
        islakK = smoothstep( 0.25, 0.08, yb ) * ( 1.0 - 0.60 * vBoya );`}
        ahsapR = mix( ahsapR, vec3( 0.036, 0.042, 0.018 ) * ( 0.5 + 0.5 * damar ), yosunK * 0.85 );
        diffuseColor.rgb *= ahsapR * ( 1.0 - 0.50 * islakK );`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix( mix( roughnessFactor, 0.52, vBoya ), 0.32, islakK * 0.85 );');
  });
  m.customProgramCacheKey = () => (iki ? 'iskele-tekne' : 'iskele-ahsap');
  return karli(m);
}
// Düz renkli küçük eşya (demir, halat, kil) ve çiçek kartları: ikisi aynı ağda, aynı dokudan. Kartın iki yüzü de aynı normalle aydınlanır.
function esyaMalzemesi(ek, cicek) {
  const m = pusBagla(new THREE.MeshStandardMaterial({ map: cicek, alphaTest: 0.42, vertexColors: true, roughness: 0.62, metalness: 0, side: THREE.DoubleSide }), (shader) => {
    ek(shader);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float boya; varying float vKart;').replace('#include <project_vertex>', '#include <project_vertex>\nvKart = step( 2.5, boya );');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vKart;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif ( vKart > 0.5 ) roughnessFactor = 0.85;')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif ( vKart > 0.5 ) normal = normalize( vNormal );')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${ALT_KOYU}`);
    // gece: lambanın camı (boya 5) yanar
    if (gece.acik) {
      shader.vertexShader = shader.vertexShader.replace('vKart = step( 2.5, boya );', 'vKart = step( 2.5, boya ) * step( boya, 4.0 ); vCam = step( 4.5, boya );').replace('varying float vKart;', 'varying float vKart; varying float vCam;');
      shader.fragmentShader = shader.fragmentShader.replace('varying float vKart;', 'varying float vKart; varying float vCam;').replace('#include <emissivemap_fragment>', 'if ( vCam > 0.5 ) totalEmissiveRadiance += vec3( 1.0, 0.66, 0.34 ) * lambaGuc * 2.6;\n#include <emissivemap_fragment>');
    }
  });
  m.customProgramCacheKey = () => 'iskele-esya';
  return karli(m);
}
// Sardunya öbekleri: delikli kartların dokusu. Üç sıra (kırmızı, pembe, beyaz); her sırada bir geniş öbek (kasa) ve bir kare öbek (saksı). En altta beyaz şerit.
const CICEK = { en: 768, boy: 800, goz: 256 }, DUZ_UV = [0.5, 785 / 800];
function cicekDokusu() {
  const { en, boy, goz } = CICEK, t = document.createElement('canvas'); t.width = en; t.height = boy;
  const c = t.getContext('2d', { willReadFrequently: true }), r = rastgele(9101), ara = (a, b) => a + (b - a) * r(), nokta = (x, y, q, renk, bas = 1, don = 0) => { c.fillStyle = renk; c.beginPath(); c.ellipse(x, y, q, q * bas, don, 0, 6.2832); c.fill(); };
  const TAC = [[[150, 22, 26], [206, 44, 40]], [[176, 74, 104], [222, 138, 156]], [[196, 184, 166], [236, 228, 212]]], rgb = (a, b, k) => `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * k)).join(',')})`;
  for (let s = 0; s < 3; s++) for (const [x0, w, n, m] of [[0, 512, 560, 19], [512, 256, 300, 10]]) {
    c.save(); c.beginPath(); c.rect(x0 + 1, s * goz + 1, w - 2, goz - 2); c.clip();
    const faz = r() * 6, tepe = (u) => (0.60 + 0.13 * Math.sin(u * w / 40 + faz) + 0.08 * Math.sin(u * w / 17 + faz * 2)) * Math.pow(Math.sin(Math.PI * kis(u, 0.02, 0.98)), 0.42), Y = (h) => (s + 1) * goz - 8 - h * goz;
    for (let k = 0; k < n; k++) {                                                    // yapraklar: arkadakiler koyu, öndekiler açık
      const o = k / n, u = ara(0.07, 0.93), h = tepe(u) * Math.sqrt(r()) * 1.02 + 0.03, q = ara(5, 9.5), x = x0 + u * w, y = Y(h), a = ara(-0.9, 0.9), g = 0.35 + 0.65 * o * ara(0.7, 1.1);
      nokta(x, y, q, rgb([24, 38, 16], [84, 112, 44], g), ara(0.68, 0.95), a); nokta(x - q * 0.12, y - q * 0.22, q * 0.62, rgb([30, 48, 20], [108, 136, 58], g), 0.72, a);
    }
    for (let k = 0; k < m; k++) {                                                    // çiçek başları: küçük taç yapraklı top öbekler
      const u = (k + ara(0.2, 0.8)) / m * 0.84 + 0.08, h = tepe(u) * ara(0.62, 1.10) + 0.05, x = x0 + u * w, y = Y(h), R = ara(9, 15);
      c.strokeStyle = 'rgb(70,96,40)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x + ara(-8, 8), y + 30); c.stroke();
      for (let j = 0; j < 17; j++) { const a = r() * 6.283, q = Math.sqrt(r()) * R; nokta(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.82, ara(2.8, 4.8), rgb(TAC[s][0], TAC[s][1], kis(0.55 - Math.sin(a) * q / R * 0.5 + ara(-0.25, 0.25), 0, 1)), ara(0.7, 1), a); }
    }
    c.restore();
    if (kar.acik) { c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = 'rgba(70,58,46,0.80)'; c.fillRect(x0, s * goz, w, goz); c.fillStyle = 'rgba(232,238,246,0.96)'; for (let a = 0; a < w; a += 3) { const u = a / w; c.fillRect(x0 + a, s * goz, 4, Y(tepe(u) * (0.62 + 0.12 * Math.sin(a * 0.19) + 0.08 * Math.sin(a * 0.071))) - s * goz); } c.restore(); }
  }
  const g = c.getImageData(0, 0, en, boy).data, v = new Uint8Array(en * boy * 4);
  for (let i = 0; i < en * boy; i++) { const a = g[i * 4 + 3]; if (i >= en * 768) { v[i * 4] = v[i * 4 + 1] = v[i * 4 + 2] = v[i * 4 + 3] = 255; continue; } v[i * 4] = a ? g[i * 4] : 48; v[i * 4 + 1] = a ? g[i * 4 + 1] : 66; v[i * 4 + 2] = a ? g[i * 4 + 2] : 28; v[i * 4 + 3] = a; }   // boş yerler yeşil: kartın kenarında koyu saçak olmasın
  const d = new THREE.DataTexture(v, en, boy, THREE.RGBAFormat, THREE.UnsignedByteType); d.colorSpace = THREE.SRGBColorSpace; d.minFilter = THREE.LinearMipmapLinearFilter; d.magFilter = THREE.LinearFilter; d.generateMipmaps = true; d.anisotropy = 4; d.needsUpdate = true;
  return d;
}

// --- renkler (doğrusal ışık) ---
const DEMIR = [0.022, 0.026, 0.026], PAS = [0.036, 0.021, 0.014], HALAT = [0.33, 0.255, 0.155], KIL = [0.235, 0.112, 0.068], CAM = [0.62, 0.59, 0.49];
const agarmis = (r, k = 1) => { const t = r(), p = k * (0.78 + 0.40 * r()); return [karis(0.225, 0.190, t) * p, karis(0.202, 0.157, t) * p, karis(0.168, 0.113, t) * p]; };
const kesmeTon = (r) => { const k = 0.84 + 0.30 * r(), t = r() * 0.07; return [k * (1 + t), k, k * (1 - t)]; };

// --- iki tekne kalıbı --- (burun -z, sancak +x, y = 0 su çizgisi)
// Teknelerin iç tabanı su düzeyinin birkaç santim üstündedir; böylece su yüzeyi teknenin içinde görünmez, ayrı bir kapak gerekmez.
function govdeOrgu(dis, ic, B) {
  const { nokta, S, perde, hBol, kusak, tabanY, disRenk, kusakRenk, icRenk, icBoya, dosemeRenk, kupeste, r } = B, SI = S.slice(0, perde + 1), e = 0.004;   // iç yüzler burun güvertesinin altındaki perdede biter
  const nrm = (s, h, yan) => {
    const a = nokta(Math.min(1, s + e), h, yan), b = nokta(Math.max(0, s - e), h, yan), c = nokta(s, Math.min(1, h + e), yan), d = nokta(s, Math.max(0, h - e), yan);
    const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1;
    n = n.map((x) => x / l * yan); return l < 1e-9 ? [yan, 0, 0] : n;
  };
  const hBul = (s, y) => { let a = 0, b = 1; for (let k = 0; k < 24; k++) { const m = (a + b) / 2; if (nokta(s, m, 1)[1] < y) a = m; else b = m; } return (a + b) / 2; };
  for (const yan of [1, -1]) {
    // dış yüz: gövde şeritleri ve en üstte başka renkte bir kuşak
    for (let k = 0; k < hBol.length - 1; k++) {
      const kus = k === hBol.length - 2 && kusak, c = kus ? kusakRenk : disRenk, b = kus ? 1 : 2, ilk = dis.b.length;
      for (const s of S) for (const h of [hBol[k], hBol[k + 1]]) dis.kose(nokta(s, h, yan), nrm(s, h, yan), s * 3.1, (k * 2 + 0.2 + 0.6 * (h === hBol[k] ? 0 : 1)) / 12, h === hBol[k] ? carp(c, 0.74) : c, b);
      for (let j = 0; j < S.length - 1; j++) { const a = ilk + j * 2; if (yan > 0) dis.i.push(a, a + 2, a + 3, a, a + 3, a + 1); else dis.i.push(a, a + 3, a + 2, a, a + 1, a + 3); }
    }
    // iç yüz: küpeşteden iç tabana
    const icK = [], icU = [], ilk = ic.b.length;
    for (const s of SI) {
      const yT = tabanY(s), h0 = hBul(s, yT);
      for (let q = 0; q <= 1; q++) { const h = karis(1, h0, q), P = nokta(s, h, yan), n = nrm(s, h, yan); P[0] -= yan * Math.min(Math.abs(P[0]), 0.028); ic.kose(P, [-n[0], -n[1], -n[2]], s * 3.1, (5.2 + q * 0.6) / 12, carp(icRenk, q ? 0.52 : 1), icBoya); (q ? icK : icU).push(P); }
    }
    for (let j = 0; j < SI.length - 1; j++) { const a = ilk + j * 2; if (yan > 0) ic.i.push(a, a + 3, a + 1, a, a + 2, a + 3); else ic.i.push(a, a + 1, a + 3, a, a + 3, a + 2); }
    B['taban' + yan] = icK; B['ust' + yan] = icU;
    // küpeşte: bordanın üst kenarında dolaşan çıta (dış yüzü yansımada da görünür)
    const [kg, kh] = kupeste.olcu, u0 = dis.b.length;
    for (const s of S) { const P = nokta(s, 1, yan), n = nrm(s, 1, yan), l = Math.hypot(n[0], n[2]) || 1, N = [n[0] / l, 0, n[2] / l]; for (const y of [-kh * 0.75, kh * 0.25]) dis.kose([P[0] + N[0] * 0.018, P[1] + y, P[2] + N[2] * 0.018], N, s * 3.1, (y > 0 ? 7.7 : 7.3) / 12, kupeste.renk, kupeste.boya); }
    for (let j = 0; j < S.length - 1; j++) { const a = u0 + j * 2; if (yan > 0) dis.i.push(a, a + 2, a + 3, a, a + 3, a + 1); else dis.i.push(a, a + 3, a + 2, a, a + 1, a + 3); }
    const u1 = ic.b.length;
    for (const s of S) { const P = nokta(s, 1, yan), n = nrm(s, 1, yan), l = Math.hypot(n[0], n[2]) || 1; for (const g of [0.018, 0.018 - kg]) { let x = P[0] + n[0] / l * g; if (x * yan < 0) x = 0; ic.kose([x, P[1] + kh * 0.25, P[2] + n[2] / l * g], [0, 1, 0], s * 3.1, (g > 0 ? 7.7 : 7.2) / 12, carp(kupeste.renk, 1.08), kupeste.boya); } }
    for (let j = 0; j < S.length - 1; j++) { const a = u1 + j * 2; if (yan > 0) ic.i.push(a, a + 2, a + 3, a, a + 3, a + 1); else ic.i.push(a, a + 3, a + 2, a, a + 1, a + 3); }
  }
  // iç taban (farş tahtaları)
  const sag = B.taban1, sol = B['taban-1'], t0 = ic.b.length;
  SI.forEach((s, j) => { for (const P of [sol[j], sag[j]]) ic.kose([P[0], tabanY(s), P[2]], [0, 1, 0], P[2] / 1.8 + 0.4, 0.5 + P[0] / 1.8, dosemeRenk, 0); });
  for (let j = 0; j < SI.length - 1; j++) { const a = t0 + j * 2; ic.i.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  { const p = perde, y = tabanY(S[p]), A = [sol[p][0], y, sol[p][2]], C = [sag[p][0], y, sag[p][2]]; ic.dort(A, C, B.ust1[p], B['ust-1'][p], [[0, 0.60], [0.3, 0.60], [0.3, 0.645], [0, 0.645]], [carp(icRenk, 0.45), carp(icRenk, 0.45), carp(icRenk, 0.7), carp(icRenk, 0.7)], icBoya); }   // perde
  // ayna kıç
  const ay = hBol.map((h) => nokta(0, h, 1));
  for (let k = 0; k < ay.length - 1; k++) {
    const a = ay[k], b = ay[k + 1], ustte = k === ay.length - 2 && kusak, q = (P) => [-P[0], P[1], P[2]];
    dis.dort(q(a), a, b, q(b), [[0, 0.44], [0.3, 0.44], [0.3, 0.48], [0, 0.48]], ustte ? kusakRenk : disRenk, ustte ? 1 : 2);
    const g = (P) => [P[0] * 0.95, P[1], P[2] - 0.03];
    if (b[1] > tabanY(0)) ic.dort(g(a), g(q(a)), g(q(b)), g(b), [[0, 0.44], [0.3, 0.44], [0.3, 0.48], [0, 0.48]], carp(icRenk, 0.75), icBoya);
  }
  const kz = nokta(0, 1, 1); ic.kutu(cerceve(new THREE.Matrix4()), [-kz[0] - 0.02, kz[1] - 0.02, kz[2] - 0.045], [kz[0] + 0.02, kz[1] + 0.012, kz[2] + 0.015], kupeste.renk, { yuz: 'uok', damar: 'x', r, boya: kupeste.boya });
  return { hBul };
}

// (a) kayık: oyuncunun sandalıyla akraba, 4,3 m
function kayikKalibi() {
  const r = rastgele(8101), dis = new Yigin(), ic = new Yigin(), F = cerceve(new THREE.Matrix4()), k2 = (x) => x * x;
  const yari = (s) => (s < 0.42 ? 0.74 * (1 - 0.34 * k2((0.42 - s) / 0.42)) : 0.74 * Math.pow(Math.max(0, 1 - Math.pow((s - 0.42) / 0.58, 2.3)), 0.72));
  const borda = (s) => (s > 0.4 ? 0.40 + 0.28 * k2((s - 0.4) / 0.6) : 0.40 + 0.08 * k2((0.4 - s) / 0.4));
  const omurga = (s) => (s > 0.4 ? -0.15 + 0.14 * Math.pow((s - 0.4) / 0.6, 3) : -0.15 + 0.12 * k2((0.4 - s) / 0.4));
  const nokta = (s, t, yan) => {
    const th = t * Math.PI / 2, a = 0.74 + 0.7 * k2(Math.max(0, (s - 0.55) / 0.45)), zK = 1.90 + 0.09 * t, zB = -2.08 - 0.25 * t;
    return [yan * yari(s) * (0.78 * Math.pow(Math.sin(th), a) + 0.22 * t), omurga(s) + (borda(s) - omurga(s)) * (1 - Math.pow(Math.cos(th), 1.15)), zK + (zB - zK) * s];
  };
  const S = [0, 0.12, 0.26, 0.41, 0.56, 0.69, 0.80, 0.885, 0.95, 1], tabanY = (s) => Math.max(0.05, omurga(s) + 0.10);
  const cita = [0.20, 0.135, 0.080], tahta = [0.27, 0.205, 0.135];
  govdeOrgu(dis, ic, { nokta, S, perde: 7, hBol: [0, 0.36, 0.60, 0.82, 1], kusak: true, tabanY, disRenk: [1, 1, 1], kusakRenk: [0.58, 0.55, 0.47], icRenk: [0.47, 0.44, 0.365], icBoya: 1, dosemeRenk: [0.200, 0.160, 0.115], kupeste: { olcu: [0.075, 0.05], renk: cita, boya: 0 }, r });
  const icYari = (s, y) => { let a = 0, b = 1; for (let k = 0; k < 20; k++) { const m = (a + b) / 2; if (nokta(s, m, 1)[1] < y) a = m; else b = m; } return nokta(s, a, 1)[0] - 0.03; };
  // oturaklar
  for (const [s, g] of [[0.12, 0.34], [0.42, 0.24], [0.68, 0.22]]) { const z = nokta(s, 0.8, 1)[2], w = Math.min(icYari(s - 0.03, 0.25), icYari(s + 0.03, 0.25)); ic.kutu(F, [-w, 0.235, z - g / 2], [w, 0.265, z + g / 2], tahta, { yuz: 'uok', damar: 'x', r }); }
  // eğriler: gövde örgüsünün kesitlerinde dururlar, yoksa düz geçilen iç bordaya gömülürler
  for (const s of [0.12, 0.26, 0.41, 0.56, 0.69, 0.80]) for (const yan of [1, -1]) { const y1 = borda(s) - 0.03, y0 = tabanY(s), a = icYari(s, y1) * yan, b = (icYari(s, y0) - 0.012) * yan, z = nokta(s, 0.9, 1)[2], d = 0.02, u = 0.022 * yan; const A = [a - u, y1, z + d], B = [a - u, y1, z - d], C = [b - u, y0, z - d], D = [b - u, y0, z + d]; if (yan > 0) ic.dort(D, C, B, A, [[0, 0.1], [0, 0.12], [0.2, 0.12], [0.2, 0.1]], [0.40, 0.37, 0.30], 1); else ic.dort(C, D, A, B, [[0, 0.1], [0, 0.12], [0.2, 0.12], [0.2, 0.1]], [0.40, 0.37, 0.30], 1); }
  // burun güvertesi ve bodoslama
  { const q = [0.84, 0.92, 1].map((s) => nokta(s, 1, 1)); for (let k = 0; k < 2; k++) { const [a, b] = [q[k], q[k + 1]]; ic.dort([-a[0], a[1] + 0.008, a[2]], [a[0], a[1] + 0.008, a[2]], [b[0], b[1] + 0.008, b[2]], [-b[0], b[1] + 0.008, b[2]], [[0, 0.60], [0.4, 0.60], [0.3, 0.645], [0.1, 0.645]], tahta); } }
  dis.kutu(F.alt(0, 0, -2.085, 0, -0.315), [-0.022, -0.06, -0.035], [0.022, 0.775, 0.05], cita, { yuz: 'uoksl', damar: 'y', r });   // bodoslama gövdenin eğimini izler
  // içine yatırılmış iki kürek
  for (const yan of [1, -1]) { const A = [yan * 0.20, 0.285, 1.55], C = [yan * 0.13, 0.30, -0.95], D = [yan * 0.11, 0.31, -1.62]; ic.boru([A, C], 0.021, 4, [0.30, 0.215, 0.125]); ic.dort([D[0] - 0.07, D[1], D[2]], [D[0] - 0.055, C[1], C[2]], [D[0] + 0.075, C[1], C[2]], [D[0] + 0.07, D[1], D[2]], [[0, 0.1], [0.3, 0.1], [0.3, 0.14], [0, 0.14]], [0.30, 0.215, 0.125]); }
  return { dis, ic, burun: [0, 0.70, -2.27], kic: [0.42, 0.50, 1.86], on: 2.33, arka: 1.99, yari: 0.76 };
}

// (b) göl teknesi: uzun, dar, düz tabanlı; burnu ve kıçı kalkık, kıç yarısında kemerli tente çubukları ve branda
function golTeknesiKalibi() {
  const r = rastgele(8202), dis = new Yigin(), ic = new Yigin(), F = cerceve(new THREE.Matrix4());
  const yari = (s) => (s < 0.45 ? 0.86 * (1 - 0.52 * Math.pow((0.45 - s) / 0.45, 2.2)) : 0.86 * Math.pow(Math.max(0, 1 - Math.pow((s - 0.45) / 0.55, 2.4)), 0.85));
  const borda = (s) => (s > 0.5 ? 0.44 + 0.70 * Math.pow((s - 0.5) / 0.5, 2.3) : 0.44 + 0.27 * Math.pow((0.5 - s) / 0.5, 2));
  const dip = (s) => (s > 0.5 ? -0.15 + 0.76 * Math.pow((s - 0.5) / 0.5, 2.7) : -0.15 + 0.22 * Math.pow((0.5 - s) / 0.5, 2.2));
  const nokta = (s, h, yan) => { const zK = 2.90 + 0.26 * h, zB = -2.72 - 0.78 * h; return [yan * yari(s) * (0.64 + 0.36 * Math.pow(h, 0.85)), karis(dip(s), borda(s), h), zK + (zB - zK) * s]; };
  const S = [0, 0.09, 0.21, 0.34, 0.47, 0.59, 0.69, 0.78, 0.86, 0.93, 1], tabanY = (s) => Math.max(0.05, dip(s) + 0.04);
  const cita = [0.15, 0.105, 0.066], tahta = [0.235, 0.18, 0.125];
  govdeOrgu(dis, ic, { nokta, S, perde: 8, hBol: [0, 0.42, 0.78, 1], kusak: true, tabanY, disRenk: [1, 1, 1], kusakRenk: [0.50, 0.46, 0.38], icRenk: [0.235, 0.18, 0.125], icBoya: 0, dosemeRenk: [0.215, 0.175, 0.13], kupeste: { olcu: [0.095, 0.055], renk: cita, boya: 0 }, r });
  // düz tabanın sudan çıkan ucu (burun ve kıç altı)
  for (const [a, b] of [[7, 8], [8, 9], [9, 10]]) { const p = (s, y) => nokta(S[s], 0, y); dis.dort(p(a, -1), p(b, -1), p(b, 1), p(a, 1), [[0, 0.1], [0.3, 0.1], [0.3, 0.14], [0, 0.14]], [1.5, 1.5, 1.5], 2); }
  // oturaklar, burun ve kıç güvertesi
  for (const s of [0.30, 0.50, 0.68]) { const P = nokta(s, 0.7, 1), w = P[0] - 0.05; ic.kutu(F, [-w, P[1] - 0.03, P[2] - 0.12], [w, P[1], P[2] + 0.12], tahta, { yuz: 'uok', damar: 'x', r }); }
  for (const q of [[0.82, 0.90, 1], [0, 0.07, 0.13]]) for (let k = 0; k < 2; k++) { const a = nokta(q[k], 1, 1), b = nokta(q[k + 1], 1, 1), d = -0.02; ic.dort([-a[0], a[1] + d, a[2]], [a[0], a[1] + d, a[2]], [b[0], b[1] + d, b[2]], [-b[0], b[1] + d, b[2]], [[0, 0.60], [0.4, 0.60], [0.3, 0.645], [0.1, 0.645]], tahta); }
  // kemerler ve branda
  const kem = (s, a, k = 1) => { const w = yari(s) * 0.97 * k; return [Math.cos(a) * w, borda(s) + 1.12 * k * Math.pow(Math.sin(a), 0.78), nokta(s, 1, 1)[2]]; };
  const KS = [0.10, 0.26, 0.42, 0.58];
  for (const s of KS) ic.boru([0, 0.12, 0.28, 0.43, 0.57, 0.72, 0.88, 1].map((q) => kem(s, 0.02 + q * (Math.PI - 0.04))), 0.017, 3, [0.24, 0.175, 0.11]);
  {
    const sira = [0.085, 0.18, 0.26, 0.34, 0.42, 0.50, 0.592], aci = [0.17, 0.28, 0.39, 0.5, 0.61, 0.72, 0.83], kv = [1.02, 0.985, 1.018, 0.985, 1.018, 0.985, 1.02], ilk = dis.b.length;
    const bez = [0.44, 0.385, 0.285];
    sira.forEach((s, i) => aci.forEach((q, j) => {
      const P = kem(s, q * Math.PI, kv[i] * (j === 0 || j === 6 ? 1.012 : 1)), a = kem(s, (q + 0.02) * Math.PI), b = kem(s, (q - 0.02) * Math.PI), tx = a[0] - b[0], ty = a[1] - b[1], l = Math.hypot(tx, ty) || 1;
      dis.kose(P, [ty / l, -tx / l, 0], s * 2, (5.1 + 0.8 * j / 6) / 12, carp(bez, 0.92 + 0.12 * r()), 3);
    }));
    for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) { const a = ilk + i * 7 + j, b = a + 7; dis.i.push(a, b, b + 1, a, b + 1, a + 1); }
  }
  // boyuna uzanan uzun kürek ve kürek çatalı
  ic.boru([[0.30, 0.50, 2.7], [-0.12, 0.52, -2.35]], 0.024, 4, [0.28, 0.20, 0.12]);
  ic.kutu(F, [0.62, 0.42, 0.85], [0.68, 0.80, 0.93], cita, { yuz: 'uoksl', damar: 'y', r });
  return { dis, ic, burun: [0, 1.10, -3.34], kic: [0.34, 0.68, 2.95], on: 3.50, arka: 3.16, yari: 0.90 };
}

// ---------------------------------------------------------------------------------------------------------------------
export function iskeleyiKur({ gol, kiyi, golgeler, liste, renderer, doku, isik }) {
  const kok = new THREE.Group(); kok.name = 'İskele ve rıhtım';
  const golgeAglari = { koy: [], mezra: [] }, agacYerleri = [];
  const tas = { renk: doku(liste.tas?.renk, true, 8), nor: doku(liste.tas?.normal, false) }, siva = { renk: doku(liste.siva?.renk, true), nor: doku(liste.siva?.normal, false) };
  const dos = { renk: doku(liste.doseme?.renk, true), nor: doku(liste.doseme?.normal, false) }, ahs = { renk: doku(liste.ahsap?.renk, true, 8), nor: doku(liste.ahsap?.normal, false) };
  const leke = gurultuDokusu(128), cicek = cicekDokusu(), K1 = kar.acik ? { koy: new KarAg(), mezra: new KarAg() } : null;      // K1: kalınlığı olan kar
  const M = {};
  for (const yer of ['koy', 'mezra']) {
    const ek = golgeler[yer].ek;
    M[yer] = {
      tas: tasMalzemesi(ek, leke, { harita: tas.renk, normal: tas.nor, ort: 0.268, hedef: [0.163, 0.151, 0.131], denge: [0.46, 0.61, 0.86], renkPay: 0.20, kuvvet: 1.15, cesit: true, ad: 'moloz' }),
      kesme: tasMalzemesi(ek, leke, { harita: siva.renk, normal: siva.nor, ort: 0.397, hedef: [0.198, 0.187, 0.165], denge: [0.47, 0.48, 0.48], renkPay: 0.3, kuvvet: 1.4, puruz: 0.88, ad: 'kesme' }),
      ahsap: ahsapMalzemesi(ek, leke, { harita: ahs.renk, normal: ahs.nor }),
      tekne: ahsapMalzemesi(ek, leke, { harita: ahs.renk, normal: ahs.nor, tekne: true }),
      renkli: esyaMalzemesi(ek, cicek),
    };
  }
  M.koy.doseme = tasMalzemesi(golgeler.koy.ek, leke, { harita: dos.renk, normal: dos.nor, ort: 0.234, hedef: [0.165, 0.152, 0.130], denge: [0.60, 0.64, 0.70], renkPay: 0.55, ad: 'doseme' });

  const koyA = { tas: [new Yigin(), new Yigin(), new Yigin()], kesme: [new Yigin(), new Yigin(), new Yigin()], doseme: new Yigin(), ahsap0: new Yigin(), ahsap1: new Yigin(), renkli0: new Yigin(DUZ_UV), renkli1: [new Yigin(DUZ_UV), new Yigin(DUZ_UV), new Yigin(DUZ_UV)] };
  const mezA = { tas: new Yigin(), ahsap0: new Yigin(), ahsap1: new Yigin(), renkli1: new Yigin(DUZ_UV) };
  const parcaNo = (s) => (s < -47 ? 0 : s < 47 ? 1 : 2);

  // --- kıyı hattı: duvar yüzü boyunca her metrede bir ölçülen noktalar ---
  function hatKur(R) {
    const a = Math.floor(R.s0) - 1, n = Math.ceil(R.s1) + 1 - a, T = [];
    for (let k = 0; k <= n; k++) T.push(kiyi.nokta(a + k, R.yuz));
    const yer = (s, m = 0) => { const f = kis(s - a, 0, n - 0.001), i = Math.floor(f), t = f - i, p = T[i], q = T[i + 1]; let nx = karis(p.nx, q.nx, t), nz = karis(p.nz, q.nz, t); const l = Math.hypot(nx, nz); nx /= l; nz /= l; return { x: karis(p.x, q.x, t) + nx * m, z: karis(p.z, q.z, t) + nz * m, nx, nz }; };
    const W = (s, m, y) => { const q = yer(s, m); return [q.x, y, q.z]; };
    // (s, m, y) noktasına oturan çerçeve; don: y ekseninde dönme
    const cer = (s, m, y, don = 0) => { const q = yer(s, m), F = cerceve(new THREE.Matrix4().makeBasis(new THREE.Vector3(-q.nz, 0, q.nx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-q.nx, 0, -q.nz)).setPosition(q.x, y, q.z)); return don ? F.alt(0, 0, 0, don) : F; };
    return { yer, W, cer };
  }

  // --- kapak taşları: bir yol boyunca dizilen, birkaç santim taşan, pahlı ve yer yer köşesi kırık taşlar ---
  // yol(t) → { x, z, ox, oz }: kenar noktası ve dışarı bakan birim yön; t metre
  const TAS_YUZU = [[0.075, 0.245, 0.380, 0.495], [0.435, 0.612, 0.375, 0.495], [0.66, 0.83, 0.028, 0.142]];   // moloz fotoğrafındaki tek büyük taşlar (mezranın kaba kapakları)
  // kış: kapağın üstünde, suya birkaç santim sarkan kar; kalınlığı ve kenarı düzensiz, yer yer kırılmış
  function kapakKari(K, yol, L, ust, tasma = 0.055, gen = 0.95) {
    const n = Math.max(2, Math.ceil(L / 0.30)), T = Array.from({ length: n + 1 }, (_, i) => i / n * L);
    const kopuk = (q) => Math.max(0, karDalga(q.x * 0.55 + 9, q.z * 0.55) - 0.66) / 0.34;      // düşmüş, geriden başlayan yerler
    const sarkma = (q) => tasma - 0.05 + 0.075 * karDalga(q.x * 1.1, q.z * 1.1) + 0.055 * karDalga(q.x * 2.9, q.z * 2.9) - 0.17 * kopuk(q);
    const s = T.map((t) => { const q = yol(Math.min(L - 0.01, Math.max(0.01, t))), o = sarkma(q), k = (0.060 + 0.075 * karDalga(q.x, q.z, 1.4) + 0.055 * karDalga(q.x, q.z, 0.5)) * (1 - 0.45 * kopuk(q)), uc = Math.min(1, Math.min(t, L - t) / 0.3 + 0.35); return [[o - 0.045, -0.012], [o + 0.004, k * 0.34 * uc], [o - 0.02, k * 0.74 * uc], [o - 0.10, k * uc], [o - 0.40, k * 0.92 * uc], [-gen, 0.004]].map(([d, y]) => K.kose(q.x + q.ox * d, ust + 0.006 + y, q.z + q.oz * d)); });
    for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) K.i.push(s[i][j], s[i + 1][j], s[i + 1][j + 1], s[i][j], s[i + 1][j + 1], s[i][j + 1]);
  }
  function kapakDizi(ag, yol, L, ust, r, { kal = 0.20, tasma = 0.055, gen = 0.50, enAz = 1.45, enCok = 2.5, kaba = false } = {}) {
    let t = 0;
    if (K1) kapakKari(ag === mezA.tas ? K1.mezra : K1.koy, yol, L, ust, tasma);
    while (t < L - 0.02) {
      let b = enAz + r() * (enCok - enAz); if (L - t - b < enAz * 0.75) b = L - t;
      const o = tasma + (r() - 0.5) * (kaba ? 0.06 : 0.022), h = ust + (r() - 0.5) * (kaba ? 0.035 : 0.010), pah = (kaba ? 0.03 : 0.016) + 0.014 * r(), c = kaba ? carp([1.03, 1.0, 0.95], 0.72 + 0.30 * r()) : kesmeTon(r);
      const ku = r() * 5, kv = r() * 5, y0 = h - kal * (kaba ? 0.85 + 0.4 * r() : 1), Q = TAS_YUZU[Math.floor(r() * 3)];
      const kirik = r() < (kaba ? 0.6 : 0.34) ? (r() < 0.5 ? -1 : 1) : 0, kg = 0.07 + 0.13 * r(), kd = 0.03 + 0.045 * r(), ky = 0.025 + 0.05 * r();
      const ist = [[t + 0.007, kirik < 0 ? 1 : 0]]; if (kirik) ist.push([kirik < 0 ? t + 0.007 + kg : t + b - 0.007 - kg, 0]); ist.push([t + b - 0.007, kirik > 0 ? 1 : 0]);
      const kes = ist.map(([q, k]) => { const Y = yol(q), P = (dis, y) => [Y.x + Y.ox * dis, y, Y.z + Y.oz * dis]; return { q, p: [P(-0.02, y0), P(o, y0), P(o - k * kd, h - pah - k * ky), P(o - pah - k * kd * 1.6, h), P(-gen, h)] }; });
      const profil = [0, 0.08, 0.08 + kal, 0.10 + kal, 0.12 + kal + gen], pT = profil[4], uv = (q, k) => (kaba ? [karis(Q[0], Q[1], (q - t) / b), karis(Q[2], Q[3], profil[k] / pT)] : [q / 0.9 + ku, profil[k] / 0.9 + kv]);
      for (let i = 0; i < kes.length - 1; i++) for (let k = 0; k < 4; k++) { const A = kes[i], B = kes[i + 1], cc = k === 0 ? carp(c, 0.80) : k === 2 ? carp(c, 1.10) : c; ag.dort(A.p[k], B.p[k], B.p[k + 1], A.p[k + 1], [uv(A.q, k), uv(B.q, k), uv(B.q, k + 1), uv(A.q, k + 1)], cc, kaba ? 1 : 0); }
      // iki uçta, komşu taşla arasındaki derzden görünen yan yüzler
      const Y0 = yol(t + 0.007), Y1 = yol(t + b - 0.007), son = kes.length - 1, d = carp(c, 0.7);
      ag.dort([Y0.x - Y0.ox * 0.02, y0, Y0.z - Y0.oz * 0.02], kes[0].p[1], kes[0].p[2], [Y0.x - Y0.ox * 0.02, h, Y0.z - Y0.oz * 0.02], [uv(t, 0), uv(t + 0.05, 0), uv(t + 0.05, 2), uv(t, 2)], d, kaba ? 1 : 0);
      ag.dort(kes[son].p[1], [Y1.x - Y1.ox * 0.02, y0, Y1.z - Y1.oz * 0.02], [Y1.x - Y1.ox * 0.02, h, Y1.z - Y1.oz * 0.02], kes[son].p[2], [uv(t, 0), uv(t + 0.05, 0), uv(t + 0.05, 2), uv(t, 2)], d, kaba ? 1 : 0);
      t += b;
    }
  }

  // --- rıhtım --- (iki yerleşimde ortak; ag(s) → { tas, kesme } parçası)
  function rihtim(R, H, ag, { bolumler, kaba = false, tohum }) {
    const r = rastgele(tohum), UST = R.ust, ALT = -R.derin - 0.75, KH = kaba ? 0.22 : 0.20, beyaz = [1, 1, 1];
    // duvar yüzü: üstte kapağın gölgesi, altta su altına iner
    const yuz = (s0, s1, m, y0, kay, taban = beyaz) => {
      const n = Math.max(1, Math.ceil((s1 - s0) / 4.2)), ya = UST - KH - 0.30, yb = UST - KH, yk = Math.max(y0, ya);
      for (let i = 0; i < n; i++) {
        const a = karis(s0, s1, i / n), b = karis(s0, s1, (i + 1) / n), g = ag((a + b) / 2).tas, satir = [[y0, taban], [yk, beyaz], [yb + 0.02, [0.62, 0.62, 0.62]], [UST - 0.02, [0.30, 0.30, 0.30]]].filter((q, k) => k !== 1 || yk > y0);
        for (let k = 0; k < satir.length - 1; k++) { const [ya0, c0] = satir[k], [ya1, c1] = satir[k + 1]; g.dort(H.W(a, m, ya0), H.W(b, m, ya0), H.W(b, m, ya1), H.W(a, m, ya1), [[a / 2 + kay, ya0 / 2 + kay], [b / 2 + kay, ya0 / 2 + kay], [b / 2 + kay, ya1 / 2 + kay], [a / 2 + kay, ya1 / 2 + kay]], [c0, c0, c1, c1]); }
      }
    };
    // kıyıya dik duvar parçası: s'de, m0 → m1; alt kenarı m'ye göre değişir. yon: baktığı taraf (+1: +s)
    const dik = (s, m0, m1, alt, yon, kay, ust = () => UST - 0.02) => {
      const n = Math.max(1, Math.ceil((m1 - m0) / 2.6)), g = ag(s).tas;
      for (let i = 0; i < n; i++) {
        const a = karis(m0, m1, i / n), b = karis(m0, m1, (i + 1) / n), q = yon > 0 ? [a, b] : [b, a], P = (m, y) => H.W(s, m, y), V = (m, y) => [m / 2 * yon + kay, y / 2 + kay], [p, t] = q, c = [0.86, 0.86, 0.86];
        g.dort(P(p, alt(p)), P(t, alt(t)), P(t, ust(t)), P(p, ust(p)), [V(p, alt(p)), V(t, alt(t)), V(t, ust(t)), V(p, ust(p))], c);
      }
    };
    const boyuna = (m, s0) => (t) => { const q = H.yer(s0 + t, m); return { x: q.x, z: q.z, ox: -q.nx, oz: -q.nz }; };
    // kıyıya dik kenar için kapak yolu; m1'den m0'a (yon +1) ya da m0'dan m1'e yürür ki taşın yüzü dışarı baksın
    const enine = (s, m0, m1, yon) => (t) => { const q = H.yer(s, yon > 0 ? m0 + t : m1 - t); return { x: q.x, z: q.z, ox: -q.nz * yon, oz: q.nx * yon }; };
    const basamak = (a, b, m0, m1, y, onKal, r2) => {   // tek taş basamak: üst yüz ve ön kenar
      const g = ag((a + b) / 2).kesme, c = carp(kesmeTon(r2), 0.92), ku = r2() * 5; if (!g) return;
      g.dort(H.W(a, m0, y), H.W(b, m0, y), H.W(b, m1, y), H.W(a, m1, y), [[a + ku, m0], [b + ku, m0], [b + ku, m1], [a + ku, m1]], [c, c, carp(c, 0.72), carp(c, 0.72)]);
      g.dort(H.W(a, m0, y - onKal), H.W(b, m0, y - onKal), H.W(b, m0, y), H.W(a, m0, y), [[a + ku, 0], [b + ku, 0], [b + ku, onKal], [a + ku, onKal]], c);
    };
    const DERIN = 1.35, TR = 0.30;
    // sBas'tan `yon` yönüne inen basamaklar; n basamak yüksekliği, son düzlük ayrıca çizilir
    const inis = (sBas, yon, n, ris) => {
      const r2 = rastgele(tohum + Math.round(sBas * 10) + 77);
      for (let i = 1; i < n; i++) {
        const y = UST - i * ris, sa = sBas + yon * (i - 1) * TR, sb = sa + yon * TR, a = Math.min(sa, sb), b = Math.max(sa, sb), g = ag((a + b) / 2);
        basamak(a, b, -0.02, DERIN, y, 0.16, r2);
        rihtKutusu(g, a, b, y, sa, yon, y + ris, r2);
        g.tas.dort(H.W(a, 0, ALT), H.W(b, 0, ALT), H.W(b, 0, y - 0.005), H.W(a, 0, y - 0.005), [[a / 2, ALT / 2], [b / 2, ALT / 2], [b / 2, y / 2], [a / 2, y / 2]], beyaz);
        yuz(a, b, DERIN, y, 0.27, [0.55, 0.55, 0.55]);
      }
      // en üst basamağın önünde rıhtımın kendi kenarı
    };
    const rihtKutusu = (g, a, b, y, s, yon, yUst, r2) => {                    // basamağın alnı
      const c = carp(kesmeTon(r2), 0.80), p = yon > 0 ? [-0.02, DERIN] : [DERIN, -0.02];
      g.kesme.dort(H.W(s, p[0], y), H.W(s, p[1], y), H.W(s, p[1], yUst), H.W(s, p[0], yUst), [[p[0], 0], [p[1], 0], [p[1], 0.2], [p[0], 0.2]], [carp(c, 0.7), carp(c, 0.7), c, c]);
    };

    for (const B of bolumler) {
      const kay = B.kay || 0;
      if (B.tur === 'duvar') {
        yuz(B.s0, B.s1, 0, ALT, kay);
        // kapaklar parçalara ayrılarak dizilir
        for (let s = B.s0; s < B.s1 - 0.1;) { const no = parcaSonu(s), e = Math.min(B.s1, no); kapakDizi(kaba ? ag(s + 0.1).tas : ag(s + 0.1).kesme, boyuna(0, s), e - s, UST, r, { kaba, kal: KH }); s = e; }
      } else if (B.tur === 'cift') {
        // meydanın önünde ortadaki sahanlığa iki yandan inen çift kollu merdiven
        const o = (B.s0 + B.s1) / 2, ys = 0.28, n = 9, ris = (UST - ys) / n, w = 1.6, r2 = rastgele(tohum + 5);
        inis(B.s0, 1, n, ris); inis(B.s1, -1, n, ris);
        for (const [a, b] of [[o - w, o - w / 3], [o - w / 3, o + w / 3], [o + w / 3, o + w]]) {
          basamak(a, b, -0.02, DERIN, ys, 0.18, r2);
          ag(o).tas.dort(H.W(a, 0, ALT), H.W(b, 0, ALT), H.W(b, 0, ys - 0.1), H.W(a, 0, ys - 0.1), [[a / 2, ALT / 2], [b / 2, ALT / 2], [b / 2, 0.09], [a / 2, 0.09]], beyaz);
          basamak(a + 0.04, b - 0.0, -0.36, -0.02, 0.105, 0.5, r2);           // suya inen iki basamak
          basamak(a + 0.04, b - 0.0, -0.70, -0.36, -0.07, 0.5, r2);
        }
        for (const yon of [1, -1]) { const s = o + yon * w; for (const [m0, m1, ys2] of [[-0.70, -0.36, -0.07], [-0.36, 0, 0.105]]) { const p = yon > 0 ? [m0, m1] : [m1, m0]; ag(o).kesme.dort(H.W(s, p[0], -0.6), H.W(s, p[1], -0.6), H.W(s, p[1], ys2), H.W(s, p[0], ys2), [[p[0], 0], [p[1], 0], [p[1], 0.6], [p[0], 0.6]], [0.8, 0.8, 0.8]); } rihtKutusu(ag(o), 0, 0, ys, s, -yon, ys + ris, r2); }
        yuz(o - w, o + w, DERIN, ys, 0.27, [0.55, 0.55, 0.55]);
        kapakDizi(ag(o).kesme, boyuna(DERIN, B.s0), B.s1 - B.s0, UST, r);
        const A = H.yer(o - w + 0.45, -0.3), C = H.yer(o + w - 0.45, -0.3); kiyi.engelEkle(A.x, A.z, C.x, C.z, 0.45);
      } else if (B.tur === 'merdiven') {
        const n = 10, ris = 0.183, yon = B.yon, bas = yon > 0 ? B.s0 : B.s1, sa = bas + yon * (n - 1) * TR, son = yon > 0 ? B.s1 : B.s0, y = UST - n * ris, a = Math.min(sa, son), b = Math.max(sa, son), r2 = rastgele(tohum + 6);
        inis(bas, yon, n, ris);
        basamak(a, b, -0.02, DERIN, y, 0.18, r2); rihtKutusu(ag(a), 0, 0, y, sa, yon, y + ris, r2);
        ag(a).tas.dort(H.W(a, 0, ALT), H.W(b, 0, ALT), H.W(b, 0, y - 0.1), H.W(a, 0, y - 0.1), [[a / 2, ALT / 2], [b / 2, ALT / 2], [b / 2, 0], [a / 2, 0]], beyaz);
        yuz(a, b, DERIN, y, 0.27, [0.55, 0.55, 0.55]);
        dik(son, 0, DERIN, () => y, -yon, 0.4);
        kapakDizi(ag(a).kesme, boyuna(DERIN, B.s0), B.s1 - B.s0, UST, r);
        kapakDizi(ag(a).kesme, enine(son, 0, DERIN, -yon), DERIN, UST, r, { gen: 0.42, enAz: 0.6, enCok: 0.9 });
      } else if (B.tur === 'rampa') {
        // kayıkların çekildiği taş döşeli eğik düzlem
        const yR = B.y, satir = [-3.2, -1.2, 0.2, 2.6, 5.2, B.m1], g = koyA.doseme, a = B.s0, b = B.s1, k = 0.32;
        for (let i = 0; i < satir.length - 1; i++) {
          const p = satir[i], q = satir[i + 1], cz = p < 0 ? 0.8 : 1, uv = (s, m) => [s / 1.9, m / 1.9];
          g.dort(H.W(a, p, yR(p)), H.W(b, p, yR(p)), H.W(b, q, yR(q)), H.W(a, q, yR(q)), [uv(a, p), uv(b, p), uv(b, q), uv(a, q)], [cz, cz, cz]);
          // iki yanda kesme taş bordür
          for (const [x0, x1, ic] of [[a, a + k, 1], [b - k, b, -1]]) {
            const c = carp(kesmeTon(r), 0.9), u = 0.05, K = ag(a).kesme; K.dort(H.W(x0, p, yR(p) + u), H.W(x1, p, yR(p) + u), H.W(x1, q, yR(q) + u), H.W(x0, q, yR(q) + u), [[x0, p], [x1, p], [x1, q], [x0, q]], c);
            const s = ic > 0 ? x1 : x0, [e0, e1] = ic > 0 ? [p, q] : [q, p]; K.dort(H.W(s, e0, yR(e0) - 0.02), H.W(s, e1, yR(e1) - 0.02), H.W(s, e1, yR(e1) + u), H.W(s, e0, yR(e0) + u), [[e0, 0], [e1, 0], [e1, 0.1], [e0, 0.1]], carp(c, 0.8));
          }
        }
        for (const [s, yon] of [[a, 1], [b, -1]]) {
          dik(s, 0, B.m1 - 0.12, yR, yon, 0.15); dik(s, -3.2, 0, () => -1.6, -yon, 0.15, (m) => yR(m) + 0.05); // yan duvarlar ve suyun içindeki etek
          kapakDizi(ag(s + yon).kesme, enine(s, 0, B.m1, yon), B.m1, UST, r, { gen: 0.42 });
        }
        const A = H.yer(a + 0.9, -0.55), C = H.yer(b - 0.9, -0.55); kiyi.engelEkle(A.x, A.z, C.x, C.z, 0.9);
      }
    }
    // iki uçta karaya dönen duvar
    for (const [s, yon] of [[R.s0, -1], [R.s1, 1]]) {
      const ar = kiyi.nokta(s, R.arka + 0.2), b = H.yer(s, 0), L = Math.hypot(ar.x - b.x, ar.z - b.z);
      dik(s, 0, L, () => (kaba ? -1.4 : -2.0), yon, 0.6);
      kapakDizi(kaba ? ag(s).tas : ag(s).kesme, enine(s, 0, L, yon), L, UST, r, { kaba, kal: KH });
    }
  }
  const parcaSonu = (s) => (s < -47 ? -47 : s < 47 ? 47 : 1e9);

  // --- rıhtımın üst döşemesi ---
  function doseme(R, H, g, delikler, olcek = 1.9) {
    const kes = new Set([R.s0, R.s1]); for (let s = R.s0; s < R.s1; s += 5) kes.add(s); for (const D of delikler) { kes.add(D.s0); kes.add(D.s1); }
    const S = [...kes].sort((a, b) => a - b), ar = S.map((s) => kiyi.nokta(s, R.arka + 0.2)), y = R.ust - 0.008, uv = (s, m) => [s / olcek, m / olcek];
    for (let i = 0; i < S.length - 1; i++) {
      if (S[i + 1] - S[i] < 0.05) continue;
      const o = (S[i] + S[i + 1]) / 2, D = delikler.find((d) => o > d.s0 && o < d.s1), m = D ? D.m : 0.40, A = ar[i], B = ar[i + 1];
      g.dort(H.W(S[i], m, y), H.W(S[i + 1], m, y), [B.x, y, B.z], [A.x, y, A.z], [uv(S[i], m), uv(S[i + 1], m), uv(S[i + 1], 8.4), uv(S[i], 8.4)], [1, 1, 1]);
    }
  }

  // --- ahşap iskele --- F: kökü duvar yüzünde; x kıyı boyunca, z göle doğru
  // UZ uzunluk, GEN genişlik, UST üst kot, uc: { en, boy } uçtaki T, kiyiUst: rıhtımın üst kotu
  function ahsapIskele(F, a0, a1, { UZ, GEN, UST, uc, kiyiUst, ara, eski, tohum }) {
    const r = rastgele(tohum), G = GEN / 2, zS = uc ? UZ - uc.boy : UZ, KA = 0.045, koyu = (k = 0.40) => carp(agarmis(r), k), ton = () => carp(agarmis(r), eski ? 0.86 : 1.0);
    // 1) üst tahtalar: her biri ayrı; boyu, kotu ve tonu hafif farklı
    // tahtaların hemen altında koyu bir yüzey: aralardan suyun parlaklığı değil, gölge görünür (tahtası eksik yerler açık kalır)
    const golgelik = (za, zb, x0 = -G + 0.04, x1 = G - 0.04) => { a1.dort(F(x0, UST - 0.018, zb), F(x1, UST - 0.018, zb), F(x1, UST - 0.018, za), F(x0, UST - 0.018, za), [[0, 0.3], [0.1, 0.3], [0.1, 0.33], [0, 0.33]], [0.020, 0.017, 0.013]); for (let k = a1.n.length - 12; k < a1.n.length; k += 3) { a1.n[k] = a1.n[k + 2] = 0; a1.n[k + 1] = -1; } };   // normal aşağı: alçak güneş aralıkta parlamaz
    let z = 0.05, no = 0, z0 = 0.07;
    while (z < zS - 0.06) {
      const en = 0.172 + 0.032 * r(), eksik = eski && (no === 23 || no === 38), y = UST + (r() - 0.5) * (eski ? 0.016 : 0.007), s = eski ? 0.055 : 0.03, c = r() < 0.07 ? [0.27, 0.205, 0.130] : ton();
      if (eksik) { golgelik(z0, z - 0.01); z0 = z + en + 0.01; }
      if (!eksik) a1.kutu(F, [-G - r() * s, y - KA, z], [G + r() * s, y, Math.min(z + en, zS - 0.01)], c, { yuz: 'usl', damar: 'x', r });
      z += en + 0.010 + 0.008 * r(); no++;
    }
    if (K1) {
      const K = eski ? K1.mezra : K1.koy, ortu = (x0, x1, za, zb, pay = 0.05) => {
        const du = (L) => { const n = Math.max(3, Math.ceil(L / 0.45)), p = 0.07 / L; return [0, p * 0.35, p, ...Array.from({ length: n - 1 }, (_, i) => p + (1 - 2 * p) * (i + 1) / n), 1 - p, 1 - p * 0.35, 1]; };
        K.izgara(du(x1 - x0), du(zb - za), (u, w) => F(x0 + (x1 - x0) * u, UST + 0.004, za + (zb - za) * w), (x, z, u, w) => { const e = Math.min(Math.min(u, 1 - u) * (x1 - x0), Math.min(w, 1 - w) * (zb - za)); return e < 0.001 ? -pay : (0.045 + 0.045 * karDalga(x, z, 0.8)) * Math.sqrt(Math.min(1, e / 0.07)); }, true);
      };
      ortu(-G - 0.035, G + 0.035, 0.30, zS + (uc ? 0.02 : 0.0)); if (uc) ortu(-uc.en / 2 - 0.02, uc.en / 2 + 0.02, zS, UZ + 0.03);
    }
    golgelik(z0, zS - 0.02); if (uc) golgelik(zS + 0.03, UZ - 0.03, -uc.en / 2 + 0.03, uc.en / 2 - 0.03);
    if (uc) {
      const E = uc.en / 2; let x = -E;
      while (x < E - 0.06) { const en = 0.172 + 0.032 * r(), x1 = Math.min(x + en, E), y = UST + (r() - 0.5) * 0.007, ilk = x === -E, son = x1 > E - 0.07; a1.kutu(F, [x, y - KA, zS + 0.004 - r() * 0.02], [x1, y, UZ + r() * 0.03], ton(), { yuz: 'uok' + (ilk ? 'l' : '') + (son ? 's' : ''), damar: 'z', r }); x = x1 + 0.010 + 0.008 * r(); }
    }
    // 2) yansımada görünen sade tabla: alttan bakınca görünen yüz ve kenar şeridi (üstten görünmez)
    const A = koyu(0.30), tabla = (x0, x1, z0, z1, yuz) => { a0.kutu(F, [x0, UST - KA - 0.004, z0], [x1, UST - 0.012, z1], ton(), { yuz, damar: 'z', r }); a0.kutu(F, [x0, UST - KA - 0.004, z0], [x1, UST - 0.012, z1], A, { yuz: 'a', damar: 'z', r }); };
    tabla(-G + 0.02, G - 0.02, 0.05, zS, uc ? 'sl' : 'slo');
    if (uc) tabla(-uc.en / 2 + 0.02, uc.en / 2 - 0.02, zS + 0.02, UZ - 0.02, 'slok');
    // 3) boyuna kirişler, kazık sıraları ve başlık kirişleri
    const kb = 0.16, y1 = UST - KA - 0.004, y2 = y1 - kb, y3 = y2 - 0.20;
    for (const x of [-G + 0.22, 0, G - 0.22]) a0.kutu(F, [x - 0.05, y2, 0], [x + 0.05, y1, zS + (uc ? 0.4 : 0)], koyu(0.5), { yuz: (x === 0 ? 'a' : 'asl') + (uc ? '' : 'o'), damar: 'z', r });
    if (uc) for (const zz of [zS + 0.25, UZ - 0.25]) a0.kutu(F, [-uc.en / 2 + 0.05, y2, zz - 0.06], [uc.en / 2 - 0.05, y1, zz + 0.06], koyu(0.6), { yuz: 'aoksl', damar: 'x', r });
    const kazik = (x, zz, ust, R0) => {
      const eg = eski ? 0.045 : 0.018, K = F.alt(x, 0, zz, r() * 6.3, (r() - 0.5) * eg * 2, (r() - 0.5) * eg * 2), c = carp(agarmis(r), 0.82), s = Math.floor(r() * 12), alt = -2.4;
      a0.silindir(K, R0 * 1.04, R0 * 0.95, alt, ust, 8, c, { ust: 0.02, ustRenk: carp(c, 1.15), sira: s, kay: r() * 5 });
      if (K1) { const p = K(0, ust + 0.012, 0); (eski ? K1.mezra : K1.koy).kubbe(p[0], p[1], p[2], R0 * 0.98, 0.07 + 0.04 * karDalga(p[0] * 5, p[2] * 5)); }
      return K;
    };
    const uzunlar = [], sirasi = [];
    for (let q = 1.25; q < zS - 0.9; q += ara) sirasi.push(q);
    sirasi.forEach((q, k) => {
      a0.kutu(F, [-G - 0.24, y3, q - 0.08], [G + 0.24, y2, q + 0.08], koyu(0.62), { yuz: 'uaoksl', damar: 'x', r });
      for (const yan of [1, -1]) {
        const uzun = yan > 0 ? k % 2 === 1 : k % 3 === 0, R0 = 0.105 + 0.02 * r(), ust = uzun ? UST + 0.50 + 0.22 * r() : UST + 0.02 + 0.06 * r(), x = yan * (G + 0.05 + R0);
        kazik(x, q + 0.05 * (r() - 0.5), ust, R0); if (uzun) uzunlar.push({ x, z: q, ust, R: R0 });
      }
    });
    if (uc) {
      const E = uc.en / 2;
      for (const x of [-E + 0.14, -E / 3, E / 3, E - 0.14]) { const uzun = Math.abs(x) > E / 2; kazik(x, zS + 0.25, UST - 0.06, 0.11); const R0 = 0.12, ust = uzun ? UST + 0.62 + 0.15 * r() : UST + 0.05; kazik(x, UZ + 0.04 + R0, ust, R0); if (uzun) uzunlar.push({ x, z: UZ + 0.04 + R0, ust, R: R0 }); }
    } else for (const yan of [1, -1]) { const R0 = 0.115, x = yan * (G - 0.12), ust = UST + 0.45 + 0.2 * r(); kazik(x, UZ + 0.04 + R0, ust, R0); uzunlar.push({ x, z: UZ + 0.04 + R0, ust, R: R0 }); }
    // 4) rıhtımdan iskeleye inen ahşap basamaklar
    const fark = kiyiUst - UST, n = Math.max(2, Math.round(fark / 0.21)), ris = fark / n, tr = 0.29, bg = Math.min(0.78, G - 0.12);
    for (let k = 1; k < n; k++) { const y = kiyiUst - k * ris; a1.kutu(F, [-bg, y - 0.045, 0.03 + (k - 1) * tr], [bg, y, 0.05 + k * tr], ton(), { yuz: 'uaosl', damar: 'x', r }); }
    { const L = (n - 1) * tr, e = Math.atan2(fark - ris * 0.4, L + 0.12), boy = Math.hypot(fark, L) + 0.06; for (const yan of [1, -1]) { const K = F.alt(yan * (bg + 0.025), kiyiUst - 0.20, 0.02, 0, e); a1.kutu(K, [-0.025, -0.13, 0], [0.025, 0.10, boy], koyu(0.85), { yuz: 'uaslo', damar: 'z', r }); } }
    // 5) suya inen kısa merdiven
    const merdiven = (K) => { for (const x of [-0.21, 0.21]) a1.kutu(K, [x - 0.025, -0.75, 0.02], [x + 0.025, UST + (eski ? 0.05 : 0.42), 0.085], ton(), { yuz: 'uoksl', damar: 'y', r }); for (let y = -0.45; y < UST - 0.05; y += 0.27) a1.kutu(K, [-0.21, y - 0.02, 0.03], [0.21, y + 0.02, 0.075], koyu(0.8), { yuz: 'uaok', damar: 'x', r }); };
    if (uc) { merdiven(F.alt(uc.en / 6, 0, UZ + 0.02)); merdiven(F.alt(-G - 0.03, 0, zS * 0.52, -Math.PI / 2)); } else merdiven(F.alt(0, 0, UZ + 0.02));
    return { uzunlar, G, zS };
  }

  // --- küçük eşya ---
  const halat = (ag, A, B, sarkma, R0 = 0.012, N = 5) => { const nok = []; for (let k = 0; k <= N; k++) { const t = k / N; nok.push([karis(A[0], B[0], t), karis(A[1], B[1], t) - sarkma * 4 * t * (1 - t), karis(A[2], B[2], t)]); } ag.boru(nok, R0, 3, (k) => carp(HALAT, k % 2 ? 0.86 : 1.06)); };
  const sargi = (ag, F, x, y, z, R0, tur = 2) => { for (let k = 0; k < tur; k++) ag.boru(Array.from({ length: 7 }, (_, j) => { const a = j / 7 * Math.PI * 2; return F(x + Math.cos(a) * R0, y + k * 0.028 + 0.006 * Math.sin(a), z + Math.sin(a) * R0); }), 0.015, 3, carp(HALAT, k % 2 ? 0.85 : 1), { kapali: true }); };
  const baba = (ag, F) => ag.torna(F, [[0.135, 0], [0.080, 0.075], [0.075, 0.290], [0.130, 0.355], [0.120, 0.415], [0, 0.455]], 7, DEMIR);
  // duvarda demir halka (göz plakası ve sarkan halka)
  const halka = (ag, F) => { ag.kutu(F, [-0.05, -0.05, 0], [0.05, 0.05, 0.018], PAS, { yuz: 'uo' }); ag.boru(Array.from({ length: 8 }, (_, j) => { const a = j / 8 * Math.PI * 2; return F(Math.sin(a) * 0.066, -0.058 + Math.cos(a) * 0.066, 0.030 + 0.016 * (1 - Math.cos(a))); }), 0.009, 3, PAS, { kapali: true }); };
  // halat usturmaça: rıhtımın kenarından sarkan sarılı halat tomarı (sarımlar açık koyu halkalar)
  const USTURMACA = [[0.030, 0], [0.080, 0.04], [0.098, 0.10], [0.104, 0.16], [0.104, 0.22], [0.104, 0.28], [0.104, 0.34], [0.098, 0.40], [0.080, 0.46], [0.030, 0.50]];
  const usturmaca = (ag, F, L) => { ag.torna(F, USTURMACA.map(([q, y]) => [q, y - L - 0.50]), 7, (k) => carp(HALAT, k % 2 ? 0.52 : 0.20 + 0.012 * k), { z: 0.115 }); ag.boru([F(0, -L, 0.115), F(0, -0.02, 0.085), F(0, 0.02, -0.25)], 0.013, 3, carp(HALAT, 0.70)); };
  // tek kollu dökme demir sokak lambası; kol +z'ye (göle) uzanır
  const lamba = (a0, a1, F, H = 3.7) => {
    a0.silindir(F, 0.052, 0.034, 0.5, H - 0.42, 6, DEMIR); a0.torna(F, [[0.085, H - 0.72], [0.125, H - 0.42]], 6, CAM, { z: 0.62, boya: gece.acik ? 5 : 0 });
    { const p = F(0, H - 0.57, 0.62); kaynakEkle({ x: p[0], y: p[1], z: p[2], guc: 34, r: 23, hale: 0.95 }); }
    a0.torna(F, [[0.165, H - 0.42], [0.05, H - 0.27], [0, H - 0.24]], 6, DEMIR, { z: 0.62 });
    a1.torna(F, [[0.175, 0], [0.160, 0.10], [0.095, 0.17], [0.060, 0.52]], 8, DEMIR); a1.torna(F, [[0.048, H - 0.42], [0, H - 0.22]], 6, DEMIR);
    a1.torna(F, [[0, H - 0.80], [0.088, H - 0.72]], 6, DEMIR, { z: 0.62 }); if (K1) { const p = F(0, H - 0.385, 0.62); K1.koy.kubbe(p[0], p[1], p[2], 0.150, 0.165); }
    a1.boru([[0, H - 0.72], [0.045, H - 0.50], [0.13, H - 0.31], [0.25, H - 0.18], [0.39, H - 0.12], [0.51, H - 0.13], [0.59, H - 0.18], [0.62, H - 0.26]].map(([z, y]) => F(0, y, z)), 0.016, 3, DEMIR);
    a1.boru([[0.03, H - 0.98], [0.14, H - 0.88], [0.22, H - 0.73], [0.25, H - 0.56], [0.21, H - 0.45], [0.14, H - 0.46]].map(([z, y]) => F(0, y, z)), 0.010, 3, DEMIR);
  };
  // eşyanın tepesindeki kar: yerel nokta, yarıçap, kalınlık
  const tepeKari = (F, x, y, z, R0, h) => { if (K1) { const p = F(x, y, z); K1.koy.kubbe(p[0], p[1], p[2], R0, h); } };
  const bank = (ag, F, r) => {
    if (K1) { const A = [0, 0.03, 0.12, 0.3, 0.5, 0.7, 0.88, 0.97, 1], B = [0, 0.12, 0.5, 0.88, 1]; K1.koy.izgara(A, B, (u, w) => F(-0.84 + 1.68 * u, 0.462, 0.17 - 0.34 * w), (x, z, u, w) => (Math.min(u, 1 - u) < 0.001 || Math.min(w, 1 - w) < 0.001 ? -0.01 : 0.075 + 0.03 * karDalga(x * 3, z * 3))); }
    const c = [0.040, 0.027, 0.017];
    for (const x of [-0.72, 0.72]) { ag.kutu(F, [x - 0.02, 0, 0.12], [x + 0.02, 0.43, 0.17], DEMIR, { yuz: 'oksl' }); ag.kutu(F, [x - 0.02, 0.38, -0.24], [x + 0.02, 0.43, 0.17], DEMIR, { yuz: 'asl' }); const K = F.alt(x, 0, -0.24, 0, -0.14); ag.kutu(K, [-0.02, 0, -0.02], [0.02, 0.88, 0.03], DEMIR, { yuz: 'uoksl' }); ag.kutu(F, [x - 0.02, 0.62, -0.33], [x + 0.02, 0.65, 0.16], DEMIR, { yuz: 'uaosl' }); }
    for (const z of [-0.17, -0.05, 0.07]) ag.kutu(F, [-0.85, 0.43, z], [0.85, 0.46, z + 0.10], carp(c, 0.85 + 0.3 * r()), { yuz: 'uao' });
    for (const y of [0.56, 0.72]) { const K = F.alt(0, y, -0.24 - y * 0.14 + 0.035, 0, -0.14); ag.kutu(K, [-0.85, 0, 0], [0.85, 0.11, 0.028], carp(c, 0.85 + 0.3 * r()), { yuz: 'uaok' }); }
  };
  // düzensiz tümsek: yaprak öbeğinin ve ağ yığınının gövdesi
  const tumsek = (ag, F, [gx, gy, gz], N, halkalar, renk, r) => {
    const ilk = ag.b.length, O = F(0, 0, 0), e = Array.from({ length: N }, () => 0.82 + 0.36 * r());
    const kose = (x, y, z, n) => { const q = F(...n); return ag.kose(F(x, y, z), [q[0] - O[0], q[1] - O[1], q[2] - O[2]], 0, 0, carp(renk, 0.55 + 0.45 * y / gy + 0.55 * r())); };
    for (const [q, y] of halkalar) for (let j = 0; j < N; j++) { const a = -j / N * 6.283, c = Math.cos(a), t = Math.sin(a), w = q * e[j] * (0.9 + 0.2 * r()); kose(c * gx * w, y * gy * (0.86 + 0.28 * r()), t * gz * w, [c * 0.7, 0.2 + 0.7 * y, t * 0.7]); }
    const t = kose(0, gy, 0, [0, 1, 0]), K = halkalar.length;
    for (let k = 0; k < K - 1; k++) for (let j = 0; j < N; j++) { const a = ilk + k * N + j, b = ilk + k * N + (j + 1) % N; ag.i.push(a, b, b + N, a, b + N, a + N); }
    for (let j = 0; j < N; j++) ag.i.push(ilk + (K - 1) * N + j, ilk + (K - 1) * N + (j + 1) % N, t);
  };
  // sardunya öbeği: çapraz duran delikli kartlar. sira: 0 kırmızı, 1 pembe, 2 beyaz; genis: kasa öbeği, değilse saksı öbeği.
  // Normaller kartın değil öbeğin yuvarlağını izler; böylece kartlar ayrı ayrı değil tek bir öbek gibi aydınlanır.
  const kart = (ag, F, K, [x0, x1, y0, y1], genis, sira, ters = false) => {
    const O = F(0, 0, 0), g = genis ? [0, 512] : [512, 768], u = (ters ? [g[1] - 2, g[0] + 2] : [g[0] + 2, g[1] - 2]).map((q) => q / CICEK.en), v = [(sira + 1) * 256 - 3, sira * 256 + 3].map((q) => q / CICEK.boy), ilk = ag.b.length;
    for (const [x, y, a, b] of [[x0, y0, 0, 0], [x1, y0, 1, 0], [x1, y1, 1, 1], [x0, y1, 0, 1]]) { const P = K(x, y, 0), t = b ? 0.75 : 0.15, n = F(0.7 * (a * 2 - 1) * (genis ? 0.5 : 1), t, 0.75).map((q, i) => q - O[i]), l = Math.hypot(...n), k = b ? 0.46 : 0.20; ag.kose(P, n.map((q) => q / l), u[a], v[b], [k, k, k], 3); }
    ag.i.push(ilk, ilk + 1, ilk + 2, ilk, ilk + 2, ilk + 3);
  };
  const saksi = (ag, F, k, sira, r) => {
    ag.torna(F, [[0.15 * k, 0], [0.205 * k, 0.29 * k], [0.24 * k, 0.30 * k], [0.24 * k, 0.37 * k], [0.21 * k, 0.37 * k], [0.19 * k, 0.33 * k]], 10, (q) => carp(KIL, [0.34, 0.62, 0.50, 0.74, 0.60, 0.16][q]));
    const y = 0.33 * k, d = r() * 1.0; [0, 1.05, 2.1].forEach((a, i) => kart(ag, F, F.alt(0, y, 0, a + d - 0.5), [-0.42 * k, 0.42 * k, -0.07 * k, (0.62 + 0.06 * r()) * k], false, sira, i === 1));
    kart(ag, F, F.alt(0, y, 0.10 * k, d - 0.4, 0.45), [-0.36 * k, 0.36 * k, -0.10 * k, 0.40 * k], false, sira, true);      // öne eğilen öbek saksının ağzını örter
  };
  // korkuluğa demir çemberlerle asılı kasa: önden sarkan, ortada duran ve iki çapraz öbek
  const cicekKasasi = (ag, F, sira) => {
    const c = carp(KIL, 0.27); ag.kutu(F, [-0.42, 0, -0.10], [0.42, 0.19, 0.10], c, { yuz: 'aoksl' }); ag.kutu(F, [-0.435, 0.165, -0.115], [0.435, 0.20, 0.115], carp(KIL, 0.35), { yuz: 'aoksl' });
    for (const x of [-0.27, 0.27]) { ag.kutu(F, [x - 0.014, -0.012, -0.11], [x + 0.014, 0.21, 0.122], DEMIR, { yuz: 'oa' }); ag.kutu(F, [x - 0.012, 0.16, -0.125], [x + 0.012, 0.25, -0.115], DEMIR, { yuz: 'o' }); }
    const Y = F.alt(0, 0.17, 0.02);
    kart(ag, Y, Y, [-0.49, 0.49, -0.05, 0.37], true, sira); kart(ag, Y, Y.alt(0, -0.03, 0.10, 0, 0.30), [-0.50, 0.50, -0.17, 0.25], true, sira, true);
    for (const yan of [1, -1]) kart(ag, Y, Y.alt(yan * 0.24, 0, 0.01, yan * 0.95), [-0.24, 0.24, -0.05, 0.33], false, sira, yan > 0);
  };
  const kasa = (ag, F, c, r, boya) => { // çıtalı balık kasası 60 × 40 × 22
    for (const y of [0.01, 0.12]) for (const [a, b, yz] of [[[-0.30, y, 0.185], [0.30, y + 0.095, 0.20], 'uo'], [[-0.30, y, -0.20], [0.30, y + 0.095, -0.185], 'uk'], [[0.285, y, -0.2], [0.30, y + 0.095, 0.2], 'us'], [[-0.30, y, -0.2], [-0.285, y + 0.095, 0.2], 'ul']]) ag.kutu(F, a, b, carp(c, 0.85 + 0.3 * r()), { yuz: yz, damar: yz[1] === 'o' || yz[1] === 'k' ? 'x' : 'z', r, boya });
    ag.kutu(F, [-0.29, 0, -0.19], [0.29, 0.10, 0.19], carp(c, 0.35), { yuz: 'u', damar: 'x', r });
  };
  const agYigini = (ag, F, g, h, r) => { // katlanıp bırakılmış balık ağı ve mantarları: üst üste binen birkaç kat, yanında sarılı halat
    for (const [x, z, a, b, k] of [[0, 0, 1, 0.52, 1], [-0.32, 0.06, 0.54, 0.90, 0.75], [0.26, -0.04, 0.60, 1, 1.15]]) tumsek(ag, F.alt(x * g, 0, z * g, r() * 6), [g * a, h * b, g * a * 0.74], 6, [[1, 0], [0.86, 0.46], [0.42, 0.90]], carp([0.034, 0.050, 0.044], k), r);
    ag.boru(Array.from({ length: 8 }, (_, j) => { const a = j / 8 * 6.283; return F(-g * 1.35 + Math.cos(a) * 0.17, 0.020, 0.08 + Math.sin(a) * 0.17); }), 0.024, 3, carp(HALAT, 0.5), { kapali: true });
    for (let k = 0; k < 5; k++) { const a = r() * 6.283, q = 0.35 + 0.55 * r(); ag.kutu(F.alt(Math.cos(a) * g * q, h * (1 - q * q) * 0.95 + 0.01, Math.sin(a) * g * 0.7 * q, r() * 6), [-0.035, 0, -0.022], [0.035, 0.045, 0.022], [0.32, 0.17, 0.07], { yuz: 'uok' }); }
  };

  // =============================================== KÖY ===============================================
  const R = RIHTIM[0], H = hatKur(R), UST = R.ust, T3 = (s) => koyA.renkli1[parcaNo(s)];
  const rampaY = (m) => 0.113 + 0.229 * m, RAMPA = { s0: -66.5, s1: -61.5, m1: (UST - 0.113) / 0.229 };
  const CIFT = { s0: -4.0, s1: 4.0 }, TEK = { s0: 64, s1: 68.4 };
  rihtim(R, H, (s) => ({ tas: koyA.tas[parcaNo(s)], kesme: koyA.kesme[parcaNo(s)] }), {
    tohum: 4101, bolumler: [
      { tur: 'duvar', s0: R.s0, s1: -104, kay: 0.13 }, { tur: 'duvar', s0: -104, s1: RAMPA.s0, kay: 0.61 }, { tur: 'rampa', ...RAMPA, y: rampaY }, { tur: 'duvar', s0: RAMPA.s1, s1: -30, kay: 0.34 }, { tur: 'duvar', s0: -30, s1: CIFT.s0, kay: 0.83 },
      { tur: 'cift', ...CIFT }, { tur: 'duvar', s0: CIFT.s1, s1: 33, kay: 0.47 }, { tur: 'duvar', s0: 33, s1: TEK.s0, kay: 0.05 }, { tur: 'merdiven', ...TEK, yon: 1 }, { tur: 'duvar', s0: TEK.s1, s1: 104, kay: 0.72 }, { tur: 'duvar', s0: 104, s1: R.s1, kay: 0.27 },
    ],
  });
  doseme(R, H, koyA.doseme, [{ ...CIFT, m: 1.75 }, { ...TEK, m: 1.75 }, { ...RAMPA, m: RAMPA.m1 - 0.02 }]);
  // meydan: döşeme evlerin arasında zemine kadar uzanır. evler.js kiliseye çıkan döşemeyi zeminin 7 cm üstüne serer;
  // buradaki onun altında kalır (düzlükte 4-8 mm, yükselen yerde 5 cm) ki ikisi iç içe geçmesin.
  {
    const D = [R.arka + 0.2, 9.4, 11.2, 13], S = [-10, -5, 0, 5, 10], P = S.map((s) => D.map((d) => kiyi.nokta(s, d))), Y = P.map((p) => p.map((q, j) => (j ? Math.max(UST - 0.008, kiyi.zemin(q.x, q.z) + 0.02) : UST - 0.008)));
    const K = (i, j) => [P[i][j].x, Y[i][j], P[i][j].z], uv = (i, j) => [S[i] / 1.9, 8.4 / 1.9 + j * 1.0];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) koyA.doseme.dort(K(i, j), K(i + 1, j), K(i + 1, j + 1), K(i, j + 1), [uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), uv(i, j + 1)], [1, 1, 1]);
  }
  // duvar parçalarının birleştiği yerlerde kesme taş ayaklar ve su çıkışları
  {
    const r = rastgele(4300);
    for (const s of [-104, -30, 33, 104, RAMPA.s0 - 0.24, RAMPA.s1 + 0.24, TEK.s1 + 0.24]) { const F = H.cer(s, 0, 0), g = koyA.kesme[parcaNo(s)]; let y = -0.75; while (y < UST - 0.22) { const h = Math.min(0.36 + 0.12 * r(), UST - 0.20 - y), w = 0.20 + 0.05 * r(); g.kutu(F, [-w, y + 0.008, 0], [w, y + h - 0.008, 0.035 + 0.012 * r()], carp(kesmeTon(r), 0.95), { yuz: 'uosl', r }); y += h; } }
    for (const s of [-122, -90, -57, -18, 28.5, 50, 80, 118]) { const F = H.cer(s, 0, 0.72), w = 0.16; koyA.kesme[parcaNo(s)].kutu(F, [-w - 0.14, 0.26, 0], [w + 0.14, 0.42, 0.05], kesmeTon(r), { yuz: 'uaosl', r }); koyA.kesme[parcaNo(s)].dort(F(-w, 0, 0.006), F(w, 0, 0.006), F(w, 0.27, 0.006), F(-w, 0.27, 0.006), [[0, 0], [1, 0], [1, 1], [0, 1]], [0.045, 0.043, 0.040]); koyA.kesme[parcaNo(s)].kutu(F, [-w, -0.05, 0], [w, 0.01, 0.13], kesmeTon(r), { yuz: 'uaosl', r }); }
  }

  // iskele
  const ISK_S = -46, iF = H.cer(ISK_S, 0, 0), IU = 0.86;
  const isk = ahsapIskele(iF, koyA.ahsap0, koyA.ahsap1, { UZ: 24, GEN: 2.4, UST: IU, uc: { en: 8, boy: 3 }, kiyiUst: UST, ara: 2.9, eski: false, tohum: 5201 });
  { const E = (x0, z0, x1, z1, q) => { const a = iF(x0, 0, z0), b = iF(x1, 0, z1); kiyi.engelEkle(a[0], a[2], b[0], b[2], q); }; E(0, -1, 0, 21, 1.45); E(-3.15, 21.95, 3.15, 21.95, 0.98); E(-3.15, 23.3, 3.15, 23.3, 0.98);
    E(-3.86, 21.2, -3.86, 24.1, 0.3); E(3.86, 21.2, 3.86, 24.1, 0.3); E(-3.86, 24.1, 3.86, 24.1, 0.3); }   // baştaki köşe kazıkları
  lamba(koyA.renkli0, koyA.renkli1[0], iF.alt(-3.55, IU, 21.45, -Math.PI / 2 + 0.6), 3.1);

  // rıhtım eşyası
  const r = rastgele(6007);
  const BABA = [-128, -69.5, -58.6, -39.4, -12, 17.0, 25.8, 37.6, 46, 76, 104, 128];
  for (const s of BABA) { baba(T3(s), H.cer(s, 0.30, UST)); tepeKari(H.cer(s, 0.30, UST), 0, 0.435, 0, 0.115, 0.075); }
  for (const s of [-113, -84, -55.2, -7, 7, 41.7, 85.3]) lamba(koyA.renkli0, T3(s), H.cer(s, 0.62, UST));
  for (const s of [-98.5, -24, 24, 40, 100.5]) bank(T3(s), H.cer(s, 2.1, UST, (r() - 0.5) * 0.06), r);
  // demir korkuluk: kesik kesik, aralarında yanaşma açıklıkları
  for (const [s0, s1] of [[-125.5, -106], [-28.6, -13.8], [48.4, 61.8], [78, 97.5]]) {
    const n = Math.round((s1 - s0) / 2.25), ds = (s1 - s0) / n, g = T3((s0 + s1) / 2), m = 0.20;
    for (let k = 0; k <= n; k++) { const F = H.cer(s0 + k * ds, m, UST); g.kutu(F, [-0.017, 0, -0.017], [0.017, 0.95, 0.017], DEMIR, { yuz: 'oksl' }); g.torna(F, [[0.032, 0.94], [0, 1.02]], 4, DEMIR); }
    for (const y of [0.90, 0.50]) for (let k = 0; k < n; k += 2) g.boru([H.W(s0 + k * ds, m, UST + y), H.W(s0 + Math.min(n, k + 2) * ds, m, UST + y)], y > 0.8 ? 0.017 : 0.012, 4, DEMIR);
    // korkuluğa asılı çiçek kasaları
    for (const q of s0 < -100 ? [0.5] : [0.22, 0.72]) { cicekKasasi(g, H.cer(s0 + (s1 - s0) * q, m, UST + 0.66).alt(0, 0, 0.14), r() < 0.6 ? 0 : 1); }
  }
  for (const [s, k, c] of [[-5.3, 1.15, 0], [5.3, 1.15, 0], [-10.6, 0.95, 2], [63.0, 1.0, 1]]) saksi(T3(s), H.cer(s, 0.62, UST), k, c, r);
  for (const s of [-77, -52.5, -10.4, 11.5, 72.5]) halka(T3(s), H.cer(s, 0, 1.18));
  for (const s of [-54, -50.2, 19.4, 23.4]) usturmaca(T3(s), H.cer(s, 0, UST), 0.88 + 0.16 * r());   // tomar, bağlı teknenin küpeştesi hizasında
  // iskele başında balık kasaları ve ağ yığını; bir iki parça da iskelenin ucunda
  {
    const g = koyA.ahsap1, MAVI = [0.10, 0.17, 0.21], COK = [0.26, 0.215, 0.155];
    kasa(g, H.cer(-43.3, 0.85, UST, 0.15), COK, r, 0); kasa(g, H.cer(-43.25, 0.87, UST + 0.23, -0.1), MAVI, r, 1); kasa(g, H.cer(-42.5, 0.95, UST, -0.35), COK, r, 0);
    agYigini(koyA.renkli1[1], H.cer(-41.2, 0.80, UST), 0.62, 0.34, r);
    kasa(g, iF.alt(3.2, IU, 21.7, 0.2), COK, r, 0); agYigini(koyA.renkli1[1], iF.alt(2.2, IU, 21.65), 0.40, 0.15, r);
  }
  // sıra ağaçlar: her birinin dibinde taş çerçeveli toprak kare
  for (const s of [-134, -119.5, -105, -91, -76, -31.5, -16.5, 16.5, 31, 46.5, 61.5, 78, 92.5, 107.5, 122, 135.5]) {
    const q = kiyi.nokta(s, 3.6), boy = 6.5 + 2 * r(); agacYerleri.push({ x: q.x, z: q.z, y: UST, tur: 'genis', boy });
    const F = cerceve(new THREE.Matrix4().makeBasis(new THREE.Vector3(-q.nz, 0, q.nx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-q.nx, 0, -q.nz)).setPosition(q.x, UST, q.z)), g = T3(s), w = 0.72, c = carp(kesmeTon(r), 0.19);
    for (const [a, b] of [[[-w, -0.05, w - 0.14], [w, 0.07, w]], [[-w, -0.05, -w], [w, 0.07, -w + 0.14]], [[-w, -0.05, -w + 0.14], [-w + 0.14, 0.07, w - 0.14]], [[w - 0.14, -0.05, -w + 0.14], [w, 0.07, w - 0.14]]]) g.kutu(F, a, b, c, { yuz: b[2] === w ? 'uo' : 'u', r });
    T3(s).kutu(F, [-w + 0.1, -0.05, -w + 0.1], [w - 0.1, 0.025, w - 0.1], [0.052, 0.040, 0.026], { yuz: 'u' });
  }

  // =============================================== MEZRA ===============================================
  const Rm = RIHTIM[1], Hm = hatKur(Rm), Um = Rm.ust;
  rihtim(Rm, Hm, () => ({ tas: mezA.tas, kesme: null }), { tohum: 4707, kaba: true, bolumler: [{ tur: 'duvar', s0: Rm.s0, s1: Rm.s1, kay: 0.39 }] });
  doseme(Rm, Hm, mezA.tas, [], 2.6);
  const mS = -391, mF = Hm.cer(mS, 0, 0), MU = 0.70;
  const mIsk = ahsapIskele(mF, mezA.ahsap0, mezA.ahsap1, { UZ: 13, GEN: 1.7, UST: MU, uc: null, kiyiUst: Um, ara: 2.35, eski: true, tohum: 5303 });
  { const a = mF(0, 0, -1), b = mF(0, 0, 12.1); kiyi.engelEkle(a[0], a[2], b[0], b[2], 1.12); const c = mF(-0.73, 0, 13.1), e = mF(0.73, 0, 13.1); kiyi.engelEkle(c[0], c[2], e[0], e[2], 0.3); }
  {
    const g = mezA.ahsap1, rm = rastgele(6203), w = [0.25, 0.205, 0.15];
    for (const s of [-407, -397.6, -384.6, -381.2]) g.silindir(Hm.cer(s, 0.34, Um), 0.105, 0.09, -0.02, 0.52 + 0.1 * rm(), 8, carp(w, 0.8), { ust: 0.02, sira: 4, kay: rm() * 3 });   // ahşap babalar
    kasa(g, Hm.cer(-388.4, 0.8, Um, 0.3), w, rm, 0); kasa(g, Hm.cer(-387.6, 0.95, Um, -0.2), w, rm, 0);
    agYigini(mezA.renkli1, Hm.cer(-386.3, 0.9, Um), 0.6, 0.30, rm);
    for (const s of [-394.4, -376.5]) halka(mezA.renkli1, Hm.cer(s, 0, 0.86));
    for (const k of [2]) { const u = mIsk.uzunlar[k % mIsk.uzunlar.length]; sargi(mezA.renkli1, mF, u.x, MU + 0.2, u.z, u.R + 0.012, 2); }
  }

  // =============================================== TEKNELER ===============================================
  const KAL = { kayik: kayikKalibi(), gol: golTeknesiKalibi() }, tekneler = [];
  // burun yönü (dx, dz) olan tekneyi (x, z)'ye koyar; ek: karaya çekilmiş kayıkta eğim ve yatıklık
  function tekneKoy(yer, kalip, x, z, dx, dz, renk, { y = 0, bas = 0, yat = 0, sabit = false, engel = true } = {}) {
    const yon = Math.atan2(-dx, -dz), m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(bas, yon, yat, 'YXZ')).setPosition(x, y, z);
    const T = { yer, kalip, x, y, z, yon, bas, yat, renk: new THREE.Color(...renk), sabit, faz: tekneler.length * 2.39 + 0.7, F: cerceve(m), m }, K = KAL[kalip]; tekneler.push(T);
    if (engel && !sabit) { const a = T.F(0, 0, -K.on + K.yari * 0.8), b = T.F(0, 0, K.arka - K.yari * 0.8); kiyi.engelEkle(a[0], a[2], b[0], b[2], K.yari); }
    return T;
  }
  const R1 = { mavi: [0.030, 0.082, 0.140], krem: [0.46, 0.42, 0.33], yesil: [0.024, 0.070, 0.044], kizil: [0.165, 0.026, 0.018], turkuaz: [0.045, 0.135, 0.138], katran: [0.050, 0.032, 0.021], koyuYesil: [0.018, 0.050, 0.038] };
  // burnu duvara dönük bağlı kayık: iki baş halatı duvardaki halkalara
  function duvaraBagli(yer, Hy, s, sapma, renk, hy, halatAg) {
    const q = Hy.yer(s, -(0.85 + 2.33)), a = Math.atan2(q.nz, q.nx) + sapma, T = tekneKoy(yer, 'kayik', q.x, q.z, Math.cos(a), Math.sin(a), renk);
    const b = T.F(...KAL.kayik.burun);
    for (const ds of [-0.95, 0.8]) { const F = Hy.cer(s + ds, 0, hy); halka(halatAg, F); halat(halatAg, b, F(0, -0.16, 0.06), 0.16 + 0.06 * Math.abs(ds)); }
    // duvarla kayık arasına girilip sıkışılmasın
    const d0 = Hy.yer(s, -0.2); kiyi.engelEkle(d0.x, d0.z, q.x, q.z, 0.72);
    return q;
  }
  const g1 = koyA.renkli1;
  duvaraBagli('koy', H, -34.6, 0.05, R1.mavi, 1.16, g1[1]); duvaraBagli('koy', H, -30.9, -0.07, R1.krem, 1.16, g1[1]);
  duvaraBagli('koy', H, 39.8, -0.06, R1.yesil, 1.16, g1[1]); duvaraBagli('koy', H, 43.6, 0.08, R1.kizil, 1.16, g1[1]);
  for (const [a, b] of [[-34.6, -30.9], [39.8, 43.6]]) { const p = H.yer(a, -1.9), q = H.yer(b, -1.9); kiyi.engelEkle(p.x, p.z, q.x, q.z, 1.5); }
  // iskeleye yanaşık göl teknesi
  {
    const p = iF(2.52, 0, 6.6), u = iF(2.52, 0, 7.6), T = tekneKoy('koy', 'gol', p[0], p[2], u[0] - p[0], u[2] - p[2], R1.koyuYesil), K = KAL.gol;
    const bag = (P, z) => { const u2 = isk.uzunlar.filter((q) => q.x > 0 && q.z < 20).sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z))[0]; const B = iF(u2.x, IU + 0.26, u2.z); halat(g1[1], P, B, 0.10); sargi(g1[1], iF, u2.x, IU + 0.22, u2.z, u2.R + 0.012, 2); };
    bag(T.F(...K.burun), 10); bag(T.F(-K.kic[0], K.kic[1], K.kic[2]), 4.2);
    const a = iF(2.4, 0, 0.3), b = iF(2.4, 0, 3.6); kiyi.engelEkle(a[0], a[2], b[0], b[2], 0.95);   // duvarla tekne arasındaki dar cep kapalı
  }
  // rıhtıma boylamasına bağlı göl teknesi
  {
    const q = H.yer(21.4, -(0.90 + 0.34)), T = tekneKoy('koy', 'gol', q.x, q.z, -q.nz, q.nx, R1.katran), K = KAL.gol;
    halat(g1[1], T.F(...K.burun), H.W(25.8, 0.24, UST + 0.20), 0.05); halat(g1[1], T.F(-K.kic[0], K.kic[1], K.kic[2]), H.W(17.0, 0.24, UST + 0.20), 0.08);
  }
  // rampaya çekilmiş kayık
  { const m = 3.4, q = H.yer(-64.4, m), e = Math.atan(0.229), a = Math.atan2(q.nz, q.nx) + 0.10; tekneKoy('koy', 'kayik', q.x, q.z, Math.cos(a), Math.sin(a), R1.turkuaz, { y: rampaY(m) + 0.215, bas: e, yat: 0.13, sabit: true }); for (const dm of [-1.35, 0.1, 1.5]) { const K = H.cer(-64.4, m + dm, rampaY(m + dm) + 0.045, 0.10 + dm * 0.06).alt(0, 0, 0, 0, 0, Math.PI / 2); koyA.ahsap0.silindir(K, 0.05, 0.045, -0.75, 0.75, 6, [0.16, 0.125, 0.09], { sira: 4, kay: dm }); } halat(g1[0], tekneler.at(-1).F(...KAL.kayik.burun), H.W(-66.42, 5.6, 1.74), 0.05); g1[0].kutu(H.cer(-66.5, 5.6, 1.74, Math.PI / 2), [-0.05, -0.05, 0], [0.05, 0.05, 0.07], PAS, { yuz: 'uos' }); }
  // mezra: bir kayık, bir eski göl teknesi
  duvaraBagli('mezra', Hm, -381, 0.06, R1.kizil, 0.86, mezA.renkli1);
  { const q = Hm.yer(-402.3, -(0.90 + 0.30)), T = tekneKoy('mezra', 'gol', q.x, q.z, q.nz, -q.nx, R1.katran), K = KAL.gol; halat(mezA.renkli1, T.F(...K.burun), Hm.W(-407, 0.26, Um + 0.24), 0.04); halat(mezA.renkli1, T.F(K.kic[0], K.kic[1], K.kic[2]), Hm.W(-397.6, 0.26, Um + 0.24), 0.05); }

  // =============================================== AĞLAR ===============================================
  const ekle = (yer, ag, malz, katman, golge, ad) => { if (!ag.ucgen) return null; const m = new THREE.Mesh(ag.bitir(), malz); m.name = ad; m.layers.set(katman); m.matrixAutoUpdate = false; if (golge) golgeAglari[yer].push(m); kok.add(m); return m; };
  for (let k = 0; k < 3; k++) { ekle('koy', koyA.tas[k], M.koy.tas, 0, true, 'duvar'); ekle('koy', koyA.kesme[k], M.koy.kesme, 0, true, 'kapak taşları'); ekle('koy', koyA.renkli1[k], M.koy.renkli, 1, false, 'rıhtım eşyası'); }
  ekle('koy', koyA.doseme, M.koy.doseme, 0, false, 'döşeme'); ekle('koy', koyA.ahsap0, M.koy.ahsap, 0, true, 'iskele ayakları'); ekle('koy', koyA.ahsap1, M.koy.ahsap, 1, true, 'iskele tahtaları'); ekle('koy', koyA.renkli0, M.koy.renkli, 0, true, 'lambalar');
  ekle('mezra', mezA.tas, M.mezra.tas, 0, true, 'mezra rıhtımı'); ekle('mezra', mezA.ahsap0, M.mezra.ahsap, 0, true, 'mezra iskelesi'); ekle('mezra', mezA.ahsap1, M.mezra.ahsap, 1, true, 'mezra tahtaları'); ekle('mezra', mezA.renkli1, M.mezra.renkli, 1, false, 'mezra eşyası');

  if (K1) for (const yer of ['koy', 'mezra']) if (K1[yer].ucgen) { const m = new THREE.Mesh(K1[yer].bitir(), karMalzemesi(golgeler[yer].ek)); m.name = 'kar ' + yer; m.matrixAutoUpdate = false; kok.add(m); }

  // tekneler: kalıp başına bir gövde (yansımada da) ve bir iç ağ (yalnız görüntü), örneklenmiş
  const filolar = [];
  for (const kalip of ['kayik', 'gol']) {
    const geo = { dis: KAL[kalip].dis.bitir(), ic: KAL[kalip].ic.bitir() };
    for (const yer of ['koy', 'mezra']) {
      const D = tekneler.filter((t) => t.yer === yer && t.kalip === kalip); if (!D.length) continue;
      const aglar = ['dis', 'ic'].map((ad) => { const m = new THREE.InstancedMesh(geo[ad], M[yer].tekne, D.length); m.name = kalip + ' ' + ad; D.forEach((t, i) => { m.setMatrixAt(i, t.m); m.setColorAt(i, t.renk); }); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.layers.set(ad === 'dis' ? 0 : 1); m.computeBoundingBox(); m.computeBoundingSphere(); m.boundingSphere.radius += 0.3; kok.add(m); return m; });
      golgeAglari[yer].push(aglar[0]); filolar.push({ D, aglar });
    }
  }

  // Bağlı tekneler kendi fazlarıyla çok hafif sallanır; yalnız yakındakiler hesaplanır.
  const _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
  function guncelle(t, kam) {
    for (const f of filolar) {
      let degisti = false;
      f.D.forEach((b, i) => {
        if (b.sabit || (b.x - kam.x) ** 2 + (b.z - kam.z) ** 2 > 14400) return;
        const p = b.faz, k = b.kalip === 'gol' ? 0.6 : 1;
        _e.set(0.0040 * k * (Math.sin(t * 0.67 + p) + 0.5 * Math.sin(t * 1.19 + p * 2)), b.yon + 0.0055 * k * Math.sin(t * 0.29 + p * 1.7), 0.0105 * k * (Math.sin(t * 0.91 + p * 1.3) + 0.4 * Math.sin(t * 1.47 + p)));
        _m.makeRotationFromEuler(_e).setPosition(b.x, 0.008 * (Math.sin(t * 0.83 + p) + 0.4 * Math.sin(t * 1.6 + p * 3)), b.z);
        for (const a of f.aglar) a.setMatrixAt(i, _m);
        degisti = true;
      });
      if (degisti) for (const a of f.aglar) a.instanceMatrix.needsUpdate = true;
    }
  }

  return { kok, golgeAglari, guncelle, agacYerleri };
}
