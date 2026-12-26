// Tohumlu rastgele sayı ve gürültü araçları. Her şey belirlenimci: aynı tohum, aynı göl.

export function rastgele(tohum) {
  let a = tohum >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- 2B eğim (Perlin) gürültüsü, yaklaşık [-1, 1] ---
const PERM = new Uint8Array(512);
const GX = new Float32Array(256), GY = new Float32Array(256);
{
  const r = rastgele(20261224);
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; GX[i] = Math.cos(a); GY[i] = Math.sin(a); }
}

export function gurultu2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const X = xi & 255, Y = yi & 255;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const aa = PERM[PERM[X] + Y], ab = PERM[PERM[X] + Y + 1];
  const ba = PERM[PERM[X + 1] + Y], bb = PERM[PERM[X + 1] + Y + 1];
  const n00 = GX[aa] * xf + GY[aa] * yf;
  const n10 = GX[ba] * (xf - 1) + GY[ba] * yf;
  const n01 = GX[ab] * xf + GY[ab] * (yf - 1);
  const n11 = GX[bb] * (xf - 1) + GY[bb] * (yf - 1);
  const a = n00 + u * (n10 - n00), b = n01 + u * (n11 - n01);
  return (a + v * (b - a)) * 1.5;
}

// Kesirli Brown gürültüsü; `enKucuk` dalga boyundan ince oktavlar yumuşakça söner (uzakta gereksiz ayrıntı olmasın).
export function fbm(x, y, oktav, dalgaBoyu, enKucuk = 0) {
  let top = 0, gen = 1, f = 1 / dalgaBoyu, norm = 0;
  for (let i = 0; i < oktav; i++) {
    const db = 1 / f;
    let k = 1;
    if (enKucuk > 0) { k = (db - enKucuk) / enKucuk; if (k <= 0) break; if (k > 1) k = 1; }
    top += gurultu2(x * f + i * 17.3, y * f - i * 9.1) * gen * k;
    norm += gen;
    gen *= 0.5; f *= 2.03;
  }
  return norm > 0 ? top / norm : 0;
}

// Sırtlı gürültü: keskin sırtlar ve aralarında vadiler; dağ yamaçlarındaki dereler için.
export function sirtli(x, y, oktav, dalgaBoyu, enKucuk = 0) {
  let top = 0, gen = 1, f = 1 / dalgaBoyu, norm = 0, onceki = 1;
  for (let i = 0; i < oktav; i++) {
    const db = 1 / f;
    let k = 1;
    if (enKucuk > 0) { k = (db - enKucuk) / enKucuk; if (k <= 0) break; if (k > 1) k = 1; }
    let n = 1 - Math.abs(gurultu2(x * f + i * 31.7, y * f + i * 5.3));
    n = n * n;
    top += n * gen * onceki * k;
    norm += gen;
    onceki = Math.min(1, n * 1.6);
    gen *= 0.5; f *= 2.07;
  }
  return norm > 0 ? top / norm : 0.36;
}

export const yumusak = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const karis = (a, b, t) => a + (b - a) * t;
export const kis = (x, a, b) => (x < a ? a : x > b ? b : x);
