// Sandalın hareketi: kürek çekme, hız, dönüş, kıyıya dayanma. Çizimden bağımsızdır (three.js kullanmaz),
// sabit adımla ilerler; böylece saniyede 30 kare çizen makineyle 144 kare çizen makinede sandal aynı hızla gider.
//
// Eksenler: sandalın kendi ekseninde +x sancak (sağ), +z kıç, +y yukarı; y = 0 su çizgisi.
// Yön açısı `az`: -Z'den +X'e doğru (pusula gibi); ileri = (sin az, -cos az).
// Kürekçi buruna bakar ve küreği iterek çeker: sapları öne iter, palalar suyun içinde kıça doğru gider.

const DER = Math.PI / 180;
export const ADIM = 1 / 120;
const YAY = 3.4;                       // sandalın baş-kıç ve yan salınımının doğal hızı (radyan/sn; yaklaşık iki saniyelik salınım)

export const AYAR = {
  // kürek
  palaUzak: 1.45,          // ıskarmozdan pala ortasına (m)
  ucUzak: 1.78,            // ıskarmozdan pala ucuna (m)
  supurme: 0.68,           // bir vuruşta küreğin öne ve arkaya açısı (rad)
  dalis: 21 * DER,         // çekişte küreğin aşağı eğimi (pala suyun içinde)
  havada: 9 * DER,         // dönüşte eğim (pala suyun üstünde)
  yuzer: 15 * DER,         // bırakılmış kürek: pala suyun üstünde yatar
  vurusSuresi: 2.3,        // bir tam vuruş (sn): dalış, çekiş, çıkış, dönüş
  // vuruşun evreleri (0–1)
  uDalis: 0.10, uCekis: 0.50, uCikis: 0.60, uDonus: 0.94,
  palaKuvvet: 44,          // N / (m/s)²: ½·ρ·Cd·A
  // tekne
  kutle: 200,              // kg (sandal + kürekçi + suyun eklenen kütlesi)
  surt1: 4, surt2: 7.5,    // gövde direnci: N/(m/s), N/(m/s)²
  atalet: 320,             // kg·m² (dönme)
  donSurt1: 120, donSurt2: 250,
  kiyiPayi: 0.5,           // sandalın uçları kıyı çizgisine en çok bu kadar yaklaşır (m)
  burunZ: -2.3, kicZ: 1.4, // uçların sandal eksenindeki yeri
};

const kis = (x, a, b) => (x < a ? a : x > b ? b : x);
const yum = (t) => { t = kis(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

// Vuruşun `u` anında, `c` komutuyla (−1…1; işaret yön, büyüklük güç) küreğin hedef duruşu.
// fi: süpürme açısı (+ pala buruna doğru), teta: aşağı eğim, psi: palanın dikliği (1 dik, 0 yatık).
export function vurusDurusu(u, c, A = AYAR) {
  const a = A.supurme * Math.min(1, Math.abs(c)), yon = c < 0 ? -1 : 1;
  let fi, teta, psi;
  if (u < A.uDalis) { fi = a; teta = A.havada + (A.dalis - A.havada) * yum(u / A.uDalis); psi = 1; }
  else if (u < A.uCekis) { fi = a * Math.cos(Math.PI * yum((u - A.uDalis) / (A.uCekis - A.uDalis))); teta = A.dalis; psi = 1; }
  else if (u < A.uCikis) { const s = yum((u - A.uCekis) / (A.uCikis - A.uCekis)); fi = -a; teta = A.dalis + (A.havada - A.dalis) * s; psi = 1 - s; }
  else if (u < A.uDonus) { const s = (u - A.uCikis) / (A.uDonus - A.uCikis); fi = -a * Math.cos(Math.PI * yum(s)); teta = A.havada; psi = yum((s - 0.72) / 0.28); }
  else { fi = a; teta = A.havada; psi = 1; }
  return { fi: fi * yon, teta, psi };
}

export function hareketKur({ kiyi = null, kilit = { x: 0.69, y: 0.46, z: -0.30 }, hizCarpani = 1, basla = { x: 0, z: 0, az: 0 } } = {}) {
  const A = { ...AYAR };
  // hızCarpani: sandalın fiziği aynı kalır, suyun üstünde kat ettiği yol bu kadar katlanır (uzun mesafeler için)

  const kurekYap = (yan) => ({
    yan, komut: 0,
    fi: -0.2, teta: A.yuzer, psi: 0,          // şimdiki duruş
    fiO: -0.2, tetaO: A.yuzer, psiO: 0,       // bir önceki adım (çizimde ara değer için)
    palaZ: 0, bagilHiz: 0, dalma: 0, itki: 0, izSayaci: 0, sudaydi: false, sayildi: false,
  });
  const d = {
    x: basla.x, z: basla.z, az: basla.az, v: 0, w: 0,
    xO: basla.x, zO: basla.z, azO: basla.az,
    ivme: 0, donIvme: 0,
    bas: 0, basH: 0, basO: 0, yat: 0, yatH: 0, yatO: 0,      // burnun kalkması ve yana yatma (radyan), hızları, bir önceki adım
    kurek: [kurekYap(-1), kurekYap(1)],       // 0: iskele (sol), 1: sancak (sağ)
    vurus: { etkin: false, u: 0, sayi: 0 },
    bos: 99,                                   // son vuruştan beri geçen süre
    girdi: [0, 0],                             // istenen komut: [sol, sağ]
    olaylar: [],                               // çizim ve ses için: { tur, yan, x, z, guc }
    yol: 0, izYol: 0, zaman: 0, dayandi: 0,
  };

  const dunya = (xb, zb) => { const c = Math.cos(d.az), s = Math.sin(d.az); return { x: d.x + c * xb - s * zb, z: d.z + s * xb + c * zb }; };
  const palaYeri = (k) => { const ct = Math.cos(k.teta); return { xb: k.yan * (kilit.x + A.palaUzak * ct * Math.cos(k.fi)), yb: kilit.y - A.palaUzak * Math.sin(k.teta), zb: kilit.z - A.palaUzak * ct * Math.sin(k.fi) }; };

  function mandalla() { d.kurek[0].komut = d.girdi[0]; d.kurek[1].komut = d.girdi[1]; d.vurus.sayi++; }

  function adim(dt = ADIM) {
    d.zaman += dt;
    d.xO = d.x; d.zO = d.z; d.azO = d.az;
    const istek = d.girdi[0] !== 0 || d.girdi[1] !== 0;

    // 1) vuruş saati: iki kürek aynı saate bağlıdır; komut her vuruşun başında alınır
    if (!d.vurus.etkin) {
      if (istek) { d.vurus.etkin = true; d.vurus.u = 0; mandalla(); d.bos = 0; } else d.bos += dt;
    } else {
      d.vurus.u += dt / A.vurusSuresi;
      if (d.vurus.u >= 1) {
        if (istek) { d.vurus.u -= 1; mandalla(); } else { d.vurus.etkin = false; d.vurus.u = 0; d.kurek[0].komut = 0; d.kurek[1].komut = 0; d.bos = 0; }
      }
    }

    // 2) küreklerin duruşu ve suya verdiği kuvvet
    let itki = 0, tork = 0;
    for (const k of d.kurek) {
      k.fiO = k.fi; k.tetaO = k.teta; k.psiO = k.psi;
      let h;
      if (d.vurus.etkin && k.komut !== 0) h = vurusDurusu(d.vurus.u, k.komut, A);
      else if (d.vurus.etkin || d.bos < 3.5 || Math.abs(d.v) > 0.30) h = { fi: 0, teta: A.havada, psi: 0 };               // küreği suyun üstünde tut
      else h = { fi: -0.2 - kis(d.v * 0.6, -0.3, 0.5), teta: A.yuzer, psi: 0 };                                          // bırak: pala suda yüzer
      const hf = 1 - Math.exp(-dt / 0.05), ht = 1 - Math.exp(-dt / 0.07);
      k.fi += (h.fi - k.fi) * hf; k.teta += (h.teta - k.teta) * ht; k.psi += (h.psi - k.psi) * ht;

      const p = palaYeri(k), palaZonce = k.palaZ;
      k.palaZ = p.zb;
      const palaHiz = k.sayildi ? (p.zb - palaZonce) / dt : 0;       // palanın sandala göre kıça doğru hızı
      k.sayildi = true;
      const suHiz = d.v - d.w * p.xb;                                  // o noktada suyun sandala göre kıça doğru hızı
      k.bagilHiz = palaHiz - suHiz;
      const derin = kis((0.03 - p.yb) / 0.10, 0, 1);
      k.dalma = derin * (0.22 + 0.78 * k.psi);
      k.itki = kis(A.palaKuvvet * k.dalma * k.bagilHiz * Math.abs(k.bagilHiz), -160, 160);
      itki += k.itki; tork += -k.itki * p.xb;

      // olaylar: suya giriş, sudan çıkış, suyun içindeki iz
      const suda = derin > 0.5;
      if (suda !== k.sudaydi) {
        const w = dunya(p.xb, p.zb);
        if (d.vurus.etkin && k.komut !== 0) d.olaylar.push({ t: d.zaman, tur: suda ? 'giris' : 'cikis', yan: k.yan, x: w.x, z: w.z, guc: Math.min(1, 0.35 + Math.abs(k.bagilHiz) * 0.5) });
        k.sudaydi = suda;
      }
      if (suda && Math.abs(k.bagilHiz) > 0.25) {
        k.izSayaci += dt;
        if (k.izSayaci > 0.11) { k.izSayaci = 0; const w = dunya(p.xb, p.zb); d.olaylar.push({ t: d.zaman, tur: 'iz', yan: k.yan, x: w.x, z: w.z, guc: Math.min(1, Math.abs(k.bagilHiz) * 0.55) }); }
      }
    }

    // 3) gövde: direnç ve dönme direnci (hız arttıkça omurga dönüşe daha çok direnir)
    const F = itki - (A.surt1 * d.v + A.surt2 * d.v * Math.abs(d.v));
    const T = tork - (A.donSurt1 * (1 + 0.6 * Math.abs(d.v)) * d.w + A.donSurt2 * d.w * Math.abs(d.w));
    d.ivme = F / A.kutle; d.donIvme = T / A.atalet;
    d.v += d.ivme * dt; d.w += d.donIvme * dt;
    // Gövde kürek kuvvetine ağırlığıyla, gecikerek yanıt verir (sönümlü yay). Kuvvet suya giriş ve çıkışta bir anda değişir;
    // açı doğrudan ona bağlanırsa her vuruşta görüntü zıplar.
    d.basO = d.bas; d.yatO = d.yat;
    d.basH += (YAY * YAY * (d.ivme * 0.020 - d.bas) - 1.6 * YAY * d.basH) * dt; d.bas += d.basH * dt;
    d.yatH += (YAY * YAY * (d.w * 0.035 + (d.kurek[1].itki - d.kurek[0].itki) * 0.00010 - d.yat) - 1.6 * YAY * d.yatH) * dt; d.yat += d.yatH * dt;
    d.az += d.w * dt;
    const ix = Math.sin(d.az), iz = -Math.cos(d.az);
    d.x += d.v * hizCarpani * ix * dt; d.z += d.v * hizCarpani * iz * dt;
    d.yol += Math.abs(d.v) * hizCarpani * dt;

    // 4) kıyı: burun ve kıç kıyı çizgisine yaklaşamaz; sandal kıyıya dayanır ve yavaşlar
    if (kiyi) {
      d.dayandi = Math.max(0, d.dayandi - dt);
      for (const zb of [A.burunZ, A.kicZ, 0]) {
        const w = dunya(0, zb), u = kiyi(w.x, w.z) + A.kiyiPayi + (zb === 0 ? 0.6 : 0);
        if (u > 0) {
          // yön kısa adımla ölçülür: küçük kayalarda uzun adım öbür yana geçip itmeyi ters çeviriyordu
          const e = 0.12, gx = kiyi(w.x + e, w.z) - kiyi(w.x - e, w.z), gz = kiyi(w.x, w.z + e) - kiyi(w.x, w.z - e), l = Math.hypot(gx, gz) || 1;
          const nx = gx / l, nz = gz / l;                               // karaya doğru birim yön
          // bir adımda en çok sandalın o adımdaki yolu kadar (ve 8 mm) itilir: görüntü sıçramaz
          const it = Math.min(u, (Math.abs(d.v) * hizCarpani + Math.abs(d.w) * Math.abs(zb)) * dt + 0.008);
          d.x -= nx * it; d.z -= nz * it;
          const yaklasma = (ix * nx + iz * nz) * d.v * (zb > 0 ? 1 : 1);   // karaya doğru hız bileşeni
          if (yaklasma > 0.02) {
            if (d.dayandi <= 0 && yaklasma > 0.15) d.olaylar.push({ t: d.zaman, tur: 'dayanma', yan: 0, x: w.x, z: w.z, guc: Math.min(1, yaklasma) });
            d.dayandi = 0.6;
            d.v *= Math.exp(-dt * 6);
            // ucu kıyı boyunca kaydır: burun dayanınca sandal kıyıya paralel dönmeye çalışır
            const yanal = (Math.cos(d.az) * nx + Math.sin(d.az) * nz) * (zb < 0 ? 1 : zb > 0 ? -1 : 0);
            d.w -= yanal * yaklasma * 0.9 * dt;
          }
        }
      }
    }

    // 5) gövdenin suda bıraktığı iz
    d.izYol += Math.abs(d.v) * dt;
    if (d.izYol > 0.32 && Math.abs(d.v) > 0.12) {
      d.izYol = 0;
      const g = Math.min(1, Math.abs(d.v) / 1.6);
      for (const yan of [-1, 1]) { const w = dunya(yan * 0.16, d.v > 0 ? -2.05 : 1.3); d.olaylar.push({ t: d.zaman, tur: 'burun', yan, x: w.x, z: w.z, guc: g }); }
      const k = dunya(0, d.v > 0 ? 1.45 : -2.2); d.olaylar.push({ t: d.zaman, tur: 'dumen', yan: 0, x: k.x, z: k.z, guc: g * 0.7 });
    }
  }

  // Çizim için: son iki adım arasında `a` (0–1) oranında ara durum
  function ara(a) {
    let daz = d.az - d.azO;
    return {
      x: d.xO + (d.x - d.xO) * a, z: d.zO + (d.z - d.zO) * a, az: d.azO + daz * a, v: d.v, w: d.w, ivme: d.ivme, bas: d.basO + (d.bas - d.basO) * a, yat: d.yatO + (d.yat - d.yatO) * a,
      kurek: d.kurek.map((k) => ({ yan: k.yan, fi: k.fiO + (k.fi - k.fiO) * a, teta: k.tetaO + (k.teta - k.tetaO) * a, psi: k.psiO + (k.psi - k.psiO) * a, dalma: k.dalma, bagilHiz: k.bagilHiz, itki: k.itki })),
    };
  }

  let birikim = 0;
  // Gerçek süreyi sabit adımlara böler; dönen değer çizimde kullanılacak ara oranıdır.
  function ilerlet(sure) {
    birikim += Math.min(sure, 0.25);
    let n = 0;
    while (birikim >= ADIM && n < 40) { adim(ADIM); birikim -= ADIM; n++; }
    if (n === 40) birikim = 0;
    return birikim / ADIM;
  }

  return { d, A, adim, ilerlet, ara, palaYeri, dunya, kilit, carpan: hizCarpani };
}
