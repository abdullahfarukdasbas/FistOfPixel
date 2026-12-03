// Boss: DEMİR KOMUTAN — 64×64 mekanik zırhlı komutan.
// Faz 1: ağır mavi zırh, camgöbeği vizör ve soğuk çekirdek.
// Faz 2: çatlamış/kopmuş zırh plakaları, açıkta kablolar, kırmızı parlayan göz ve çekirdek.
// Tek parametrik çizim fonksiyonu + poz verisi; sağa bakar, çapa ayak ortası (30, 63).

import { PAL } from '../Palette.js';
import { buildSprite } from '../SpriteFactory.js';

export const BOSS_W = 64;
export const BOSS_H = 64;
export const BOSS_ANCHOR_X = 30;
export const SHADOW_W = 32;
export const SHADOW_H = 36;
export const SHADOW_ANCHOR_X = 16;

const M = {
  metal: '#7a8296',
  metalL: '#a9b2c6',
  metalLL: '#d4dae8',
  metalD: '#4b5266',
  metalDD: '#2c3142',
};

const PHASE = {
  1: { paint: '#3b5dc9', paintL: '#5a7fe0', paintD: '#29408f', eye: '#2ce8f5', core: '#2ce8f5', coreD: '#1a8a9a' },
  2: { paint: '#8e2a2a', paintL: '#c04040', paintD: '#5a1a1a', eye: '#ff3030', core: '#ff4d1a', coreD: '#a81e10' },
};

function drawBoss(p, pose, phase) {
  const C = PHASE[phase];
  const by = pose.by || 0;
  const lean = pose.lean || 0;
  const tx = 17 + lean;      // gövde sol üst
  const ty = 24 + by;
  const tw = 26;
  const th = 18;

  // --- Bacaklar ---
  const leg = (hipX, def, colA, colB) => {
    const hipY = ty + th + 1;
    const lift = def.lift || 0;
    const fx = hipX + def.fx;
    const fy = 59 - lift;
    const kx = Math.round((hipX + fx) / 2) + 3;
    const ky = Math.round((hipY + fy) / 2) - 1;
    p.line(hipX, hipY, kx, ky, colA, 7);
    p.line(kx, ky, fx, fy, colB, 6);
    p.rect(kx - 3, ky - 3, 7, 6, M.metalD);                 // diz eklemi
    p.rect(kx - 2, ky - 2, 3, 2, M.metalL);
    p.rect(fx - 5, fy - 1, 13, 5, M.metalDD);                // ayak
    p.rect(fx - 5, fy - 1, 13, 1, M.metalD);
    p.rect(fx + 5, fy, 3, 4, M.metalD);                      // ayak burnu
  };
  leg(tx + 7, pose.lB || { fx: -4 }, M.metalD, M.metalDD);

  // --- Sırt çantası (jet) ---
  p.rect(tx - 8, ty + 1, 9, 15, M.metalD);
  p.rect(tx - 8, ty + 1, 9, 2, M.metal);
  p.rect(tx - 7, ty + 16, 3, 3, M.metalDD);
  p.rect(tx - 3, ty + 16, 3, 3, M.metalDD);
  if (pose.jet) {
    p.rect(tx - 8, ty + 19, 4, 5, PAL.yellow);
    p.rect(tx - 4, ty + 19, 4, 7, PAL.yellow);
    p.rect(tx - 7, ty + 23, 2, 3, '#ff6b2b');
    p.rect(tx - 3, ty + 25, 2, 4, '#ff6b2b');
    p.px(tx - 6, ty + 20, PAL.white);
    p.px(tx - 2, ty + 21, PAL.white);
  }

  // --- Roket bölmesi (omuz arkası) ---
  p.rect(tx - 3, ty - 9, 12, 8, M.metalD);
  p.rect(tx - 3, ty - 9, 12, 1, M.metal);
  if (pose.pods) {
    for (let i = 0; i < 3; i++) {
      p.rect(tx - 2 + i * 4, ty - 13, 3, 5, M.metalL);
      p.rect(tx - 2 + i * 4, ty - 14, 3, 2, PAL.bandana);
    }
  } else {
    p.rect(tx - 2, ty - 8, 10, 2, M.metalDD);
  }

  // --- Arka kol ---
  const arm = (sx, sy, def, front) => {
    const ex = sx + def.e[0];
    const ey = sy + def.e[1];
    const hx = sx + def.h[0];
    const hy = sy + def.h[1];
    p.line(sx, sy, ex, ey, front ? M.metal : M.metalD, 6);
    p.line(ex, ey, hx, hy, front ? M.metalD : M.metalDD, 6);
    p.rect(ex - 2, ey - 2, 5, 5, front ? M.metalL : M.metal);
    // Dev eldiven (yumruk)
    p.rect(hx - 5, hy - 5, 11, 11, front ? C.paint : C.paintD);
    p.rect(hx - 5, hy - 5, 11, 2, front ? C.paintL : C.paint);
    p.rect(hx - 5, hy + 4, 11, 2, front ? C.paintD : M.metalDD);
    p.rect(hx + 3, hy - 4, 2, 9, M.metalD);
    for (let i = 0; i < 3; i++) p.px(hx - 3 + i * 3, hy - 1, M.metalDD); // parmak boğumları
  };
  arm(tx + 5, ty + 4, pose.aB, false);

  // --- Ön bacak ---
  leg(tx + 18, pose.lF || { fx: 4 }, M.metal, M.metalD);

  // --- Kalça ---
  p.rect(tx + 3, ty + th - 1, tw - 6, 5, M.metalD);
  p.rect(tx + 3, ty + th - 1, tw - 6, 1, M.metal);

  // --- Gövde ---
  p.rect(tx, ty, tw, th, M.metal);
  p.rect(tx, ty, tw, 2, M.metalL);
  p.rect(tx, ty + 2, 2, th - 2, M.metalD);
  p.rect(tx + tw - 2, ty + 2, 2, th - 2, M.metalD);
  // Göğüs plakası (boyalı)
  p.rect(tx + 3, ty + 2, tw - 6, 9, C.paint);
  p.rect(tx + 3, ty + 2, tw - 6, 1, C.paintL);
  p.rect(tx + 3, ty + 10, tw - 6, 1, C.paintD);
  // Karın segmentleri
  for (let i = 0; i < 3; i++) {
    p.rect(tx + 5, ty + 12 + i * 2, tw - 10, 1, M.metalD);
  }
  // Çekirdek
  const cx = tx + 13;
  const cy = ty + 7;
  p.circle(cx, cy, 4, M.metalDD);
  p.circle(cx, cy, 3, C.coreD);
  p.circle(cx, cy, 2, C.core);
  p.px(cx - 1, cy - 1, PAL.white);

  // --- Kafa ---
  const hx = tx + 8 + (pose.hx || 0);
  const hy = ty - 12 + (pose.hy || 0);
  p.rect(hx, hy, 13, 12, M.metal);
  p.rect(hx, hy, 13, 2, M.metalL);
  p.rect(hx, hy + 2, 2, 10, M.metalD);
  p.rect(hx + 2, hy - 2, 7, 2, C.paint);                    // tepe ibiği
  p.rect(hx + 3, hy - 3, 4, 1, C.paintL);
  p.rect(hx + 5, hy + 4, 9, 3, M.metalDD);                  // vizör yuvası
  p.rect(hx + 6, hy + 5, 7, 1, C.eye);
  p.px(hx + 12, hy + 5, PAL.white);
  p.rect(hx + 6, hy + 8, 6, 3, M.metalD);                   // çene/ızgara
  for (let i = 0; i < 3; i++) p.px(hx + 7 + i * 2, hy + 9, M.metalDD);

  // --- Ön omuzluk ---
  if (phase === 1) {
    p.rect(tx + 17, ty - 4, 13, 10, C.paint);
    p.rect(tx + 17, ty - 4, 13, 2, C.paintL);
    p.rect(tx + 17, ty + 4, 13, 2, C.paintD);
    p.rect(tx + 29, ty - 2, 2, 7, M.metalD);
    p.px(tx + 20, ty - 1, M.metalLL);
    p.px(tx + 26, ty - 1, M.metalLL);
  } else {
    // Kopmuş omuzluk: tırtıklı kenar, altında kablolar
    p.rect(tx + 17, ty - 1, 9, 7, C.paint);
    p.rect(tx + 17, ty - 1, 9, 1, C.paintL);
    p.px(tx + 26, ty, C.paint);
    p.px(tx + 26, ty + 2, C.paint);
    p.rect(tx + 23, ty + 5, 3, 1, C.paintD);
    p.px(tx + 27, ty + 2, '#ff4d1a');
    p.px(tx + 28, ty + 4, PAL.yellow);
  }

  // --- Faz 2 hasar detayları ---
  if (phase === 2) {
    p.line(tx + 4, ty + 3, tx + 9, ty + 9, M.metalDD);
    p.line(tx + 9, ty + 9, tx + 7, ty + 12, M.metalDD);
    p.line(tx + 20, ty + 2, tx + 17, ty + 8, M.metalDD);
    p.rect(tx + 1, ty + 12, 3, 2, '#ff4d1a');              // açıkta kablolar
    p.px(tx + 2, ty + 14, PAL.yellow);
    p.px(tx + 22, ty + 13, '#ff4d1a');
    p.px(tx + 23, ty + 14, PAL.yellow);
    p.rect(hx + 1, hy + 1, 3, 1, M.metalDD);               // kafada çizik
    p.px(hx + 10, hy + 2, M.metalDD);
    // Çekirdek halesi
    p.px(cx - 5, cy, '#ff4d1a');
    p.px(cx + 5, cy, '#ff4d1a');
    p.px(cx, cy - 5, '#ff4d1a');
  }

  // --- Ön kol (en üstte) ---
  arm(tx + 22, ty + 4, pose.aF, true);
}

// Pozlar: kol (omuza göre dirsek e / el h), bacak (ayak x ofseti fx, kaldırma lift)
const POSES = {
  idle0: { by: 0, aF: { e: [4, 8], h: [7, 16] }, aB: { e: [-2, 8], h: [0, 16] }, lF: { fx: 4 }, lB: { fx: -4 } },
  idle1: { by: 1, aF: { e: [4, 8], h: [7, 15] }, aB: { e: [-2, 8], h: [0, 15] }, lF: { fx: 4 }, lB: { fx: -4 } },
  walk0: { by: 0, lean: 1, aF: { e: [2, 8], h: [2, 16] }, aB: { e: [0, 8], h: [4, 15] }, lF: { fx: 9 }, lB: { fx: -7, lift: 2 } },
  walk1: { by: -1, lean: 1, aF: { e: [4, 8], h: [7, 15] }, aB: { e: [-2, 8], h: [-2, 16] }, lF: { fx: -2, lift: 3 }, lB: { fx: 4 } },
  windup: { by: 1, lean: -2, hx: -1, aF: { e: [-4, 4], h: [-9, 0] }, aB: { e: [-2, 8], h: [0, 15] }, lF: { fx: 7 }, lB: { fx: -6 } },
  punch: { by: 1, lean: 2, aF: { e: [8, 2], h: [15, 2] }, aB: { e: [-3, 7], h: [-5, 13] }, lF: { fx: 9 }, lB: { fx: -8 } },
  launch: { by: 1, pods: true, aF: { e: [5, -3], h: [8, -10] }, aB: { e: [-2, 8], h: [0, 15] }, lF: { fx: 5 }, lB: { fx: -5 } },
  slamUp: { by: -3, aF: { e: [3, -6], h: [4, -14] }, aB: { e: [-1, -6], h: [0, -14] }, lF: { fx: 3, lift: 4 }, lB: { fx: -3, lift: 4 } },
  slamDown: { by: 4, lean: 1, aF: { e: [6, 9], h: [10, 18] }, aB: { e: [2, 9], h: [4, 18] }, lF: { fx: 8 }, lB: { fx: -8 } },
  dash: { by: 1, lean: 4, jet: true, hy: 1, aF: { e: [6, 3], h: [12, 4] }, aB: { e: [-4, 5], h: [-8, 8] }, lF: { fx: 6, lift: 2 }, lB: { fx: -9, lift: 1 } },
  roar: { by: -1, hy: -1, aF: { e: [7, -3], h: [13, -8] }, aB: { e: [-6, -2], h: [-10, -8] }, lF: { fx: 7 }, lB: { fx: -7 } },
  hurt: { by: 2, lean: -2, hx: -1, aF: { e: [2, 7], h: [0, 14] }, aB: { e: [-3, 7], h: [-6, 12] }, lF: { fx: 6 }, lB: { fx: -6 } },
};

// ===========================================================================
// FİNAL BOSS: SİBER İMPARATOR — 64×64, 3 faz (Paket B)
// Faz 1: kusursuz siyah-altın zırh, camgöbeği vizör ve enerji kılıcı, kızıl pelerin.
// Faz 2: zırh çatlakları kızıl parlar, kızıl vizör/kılıç, yırtık pelerin.
// Faz 3 (Aşırı Yüklenme): omuzluk ve göğüs plakası kopmuş, çekirdek beyaz-mor yanar,
//        kılıç beyaz-sıcak, gövdede kıvılcım çatlakları.
// Sağa bakar; çapa ayak ortası (30, 63). Normal / yansıtılmış / hit-flash kopyaları
// Sprite sınıfı tarafından otomatik üretilir.
// ===========================================================================

const EMP = {
  1: {
    armor: '#45405e', armorL: '#77729a', armorD: '#26223a', visor: '#2ce8f5', blade: '#4ad8ff', bladeCore: '#e8ffff',
    cape: '#7a1424', capeD: '#4a0a18', core: '#2ce8f5', coreD: '#1a7a8a', crack: null,
  },
  2: {
    armor: '#463a52', armorL: '#74607e', armorD: '#261c2e', visor: '#ff3030', blade: '#ff4040', bladeCore: '#ffe0e0',
    cape: '#6a1020', capeD: '#3a0812', core: '#ff3a2a', coreD: '#8a1410', crack: '#ff6a3a',
  },
  3: {
    armor: '#523a62', armorL: '#86649a', armorD: '#2c1a36', visor: '#ffffff', blade: '#ff7aff', bladeCore: '#ffffff',
    cape: '#5a0c1c', capeD: '#30060e', core: '#ffb0ff', coreD: '#c040c0', crack: '#ffd0ff',
  },
};
const GOLD = '#e0b040';
const GOLD_L = '#ffe08a';
const GOLD_D = '#9a6e1e';

function drawEmperor(p, pose, phase) {
  const C = EMP[phase];
  const by = pose.by || 0;
  const lean = pose.lean || 0;
  const tx = 20 + lean;      // gövde sol üst
  const ty = 22 + by;
  const tw = 20;
  const th = 18;
  const hipY = ty + th;

  // --- Pelerin (en arkada; dalgalanma ofseti cape) ---
  const flow = pose.cape ?? 0;
  for (let i = 0; i < 30; i++) {
    const y = ty + 1 + i;
    const w = 8 + Math.floor(i / 3);
    const x = tx - 3 - Math.floor(i / 4) - Math.round((flow * i) / 30);
    if (y > 60) break;
    p.rect(x, y, w, 1, i % 7 === 6 ? C.capeD : C.cape);
    p.px(x, y, C.capeD);
  }
  if (phase >= 2) {
    // Yırtık pelerin ucu
    p.rect(tx - 10 - flow, ty + 27, 3, 2, C.capeD);
    p.ctx.clearRect(tx - 6 - flow, ty + 26, 2, 3);
  }

  // --- Bacaklar ---
  const leg = (hx, def, col, colD) => {
    const lift = def.lift || 0;
    const fx = hx + def.fx;
    const fy = 60 - lift;
    const kx = Math.round((hx + fx) / 2) + 2;
    const ky = Math.round((hipY + fy) / 2);
    p.line(hx, hipY, kx, ky, col, 5);
    p.line(kx, ky, fx, fy, colD, 5);
    p.rect(kx - 2, ky - 2, 5, 4, GOLD_D);                // diz koruması
    p.px(kx - 1, ky - 2, GOLD);
    p.rect(fx - 4, fy - 1, 10, 4, C.armorD);            // sabaton
    p.rect(fx - 4, fy - 1, 10, 1, C.armorL);
    p.rect(fx + 4, fy, 3, 3, GOLD_D);
  };
  leg(tx + 6, pose.lB || { fx: -4 }, C.armorD, C.armorD);

  // --- Arka kol ---
  const arm = (sx, sy, def, front) => {
    const ex = sx + def.e[0];
    const ey = sy + def.e[1];
    const hx = sx + def.h[0];
    const hy = sy + def.h[1];
    p.line(sx, sy, ex, ey, front ? C.armor : C.armorD, 5);
    p.line(ex, ey, hx, hy, front ? C.armorL : C.armor, 4);
    p.rect(ex - 2, ey - 2, 4, 4, GOLD_D);
    p.rect(hx - 3, hy - 3, 6, 6, front ? C.armorL : C.armorD);  // eldiven
    p.px(hx - 2, hy - 2, GOLD);
    return { hx, hy };
  };
  const back = arm(tx + 4, ty + 3, pose.aB, false);
  if (pose.swordBack) blade(p, back.hx, back.hy, pose.swordBack, C, false);

  // --- Ön bacak ---
  leg(tx + 15, pose.lF || { fx: 4 }, C.armor, C.armorD);

  // --- Kalça / kemer ---
  p.rect(tx + 1, hipY - 2, tw - 2, 4, C.armorD);
  p.rect(tx + 1, hipY - 2, tw - 2, 1, GOLD);
  p.rect(tx + 8, hipY - 2, 4, 4, GOLD);

  // --- Gövde ---
  p.rect(tx, ty, tw, th - 2, C.armor);
  p.rect(tx, ty, tw, 2, C.armorL);
  p.rect(tx, ty + 2, 2, th - 4, C.armorD);
  p.rect(tx + tw - 2, ty + 2, 2, th - 4, C.armorD);
  if (phase < 3) {
    // Göğüs plakası: altın V kakma
    p.rect(tx + 3, ty + 2, tw - 6, 9, C.armorL);
    for (let i = 0; i < 5; i++) {
      p.px(tx + 4 + i, ty + 3 + i, GOLD);
      p.px(tx + tw - 5 - i, ty + 3 + i, GOLD);
    }
  } else {
    // Kopmuş göğüs plakası: açıkta kablolar
    p.rect(tx + 3, ty + 2, tw - 6, 9, C.armorD);
    p.rect(tx + 3, ty + 2, 4, 3, C.armorL);
    p.px(tx + 5, ty + 9, '#ff4d1a');
    p.px(tx + 14, ty + 8, PAL.yellow);
  }
  for (let i = 0; i < 2; i++) p.rect(tx + 4, ty + 12 + i * 2, tw - 8, 1, C.armorD);

  // Çekirdek (faz 3'te büyük ve parlak)
  const cx = tx + 10;
  const cy = ty + 7;
  const cr = phase === 3 ? 4 : 3;
  p.circle(cx, cy, cr + 1, C.armorD);
  p.circle(cx, cy, cr, C.coreD);
  p.circle(cx, cy, cr - 1, C.core);
  p.px(cx - 1, cy - 1, PAL.white);
  if (phase === 3) {
    p.px(cx - 6, cy, C.core);
    p.px(cx + 6, cy, C.core);
    p.px(cx, cy - 6, C.core);
    p.px(cx, cy + 6, C.core);
  }

  // Çatlaklar (faz 2+): parlayan kızıl / beyaz-mor damarlar
  if (C.crack) {
    p.line(tx + 2, ty + 3, tx + 6, ty + 9, C.crack);
    p.line(tx + 6, ty + 9, tx + 4, ty + 13, C.crack);
    p.line(tx + 16, ty + 2, tx + 13, ty + 7, C.crack);
    p.px(tx + 17, ty + 12, C.crack);
    if (phase === 3) {
      p.line(tx + 12, ty + 11, tx + 17, ty + 15, C.crack);
      p.px(tx + 1, ty + 15, PAL.white);
    }
  }

  // --- Kafa: taçlı miğfer ---
  const hx = tx + 5 + (pose.hx || 0);
  const hy = ty - 12 + (pose.hy || 0);
  p.rect(hx, hy, 11, 11, C.armor);
  p.rect(hx, hy, 11, 2, C.armorL);
  p.rect(hx, hy + 2, 2, 9, C.armorD);
  // Taç dişleri
  for (let i = 0; i < 3; i++) {
    p.rect(hx + 1 + i * 4, hy - 3 - (i === 1 ? 2 : 0), 2, 3 + (i === 1 ? 2 : 0), GOLD);
    p.px(hx + 1 + i * 4, hy - 3 - (i === 1 ? 2 : 0), GOLD_L);
  }
  p.rect(hx, hy - 1, 11, 1, GOLD_D);
  // Vizör
  p.rect(hx + 4, hy + 4, 8, 3, C.armorD);
  p.rect(hx + 5, hy + 5, 6, 1, C.visor);
  p.px(hx + 11, hy + 5, PAL.white);
  // Çene plakası
  p.rect(hx + 5, hy + 8, 5, 3, C.armorD);
  p.px(hx + 6, hy + 9, GOLD_D);
  p.px(hx + 8, hy + 9, GOLD_D);
  if (phase >= 2) p.px(hx + 2, hy + 3, C.crack);

  // --- Omuzluk ---
  if (phase < 3) {
    p.rect(tx + 12, ty - 4, 12, 8, C.armorL);
    p.rect(tx + 12, ty - 4, 12, 2, GOLD);
    p.rect(tx + 12, ty + 3, 12, 1, C.armorD);
    p.px(tx + 22, ty - 3, GOLD_L);
    if (phase === 2) p.line(tx + 14, ty - 2, tx + 18, ty + 3, C.crack);
  } else {
    // Kopmuş omuzluk: tırtıklı kenar + kıvılcım
    p.rect(tx + 12, ty - 1, 7, 5, C.armorL);
    p.rect(tx + 12, ty - 1, 7, 1, GOLD_D);
    p.px(tx + 20, ty, C.crack);
    p.px(tx + 21, ty + 2, PAL.yellow);
  }

  // --- Ön kol + kılıç (en üstte) ---
  const front = arm(tx + 17, ty + 3, pose.aF, true);
  if (pose.sword) blade(p, front.hx, front.hy, pose.sword, C, true);
  if (pose.orb) {
    // Avuçta plazma küresi
    p.circle(front.hx + 4, front.hy, 3, C.coreD);
    p.circle(front.hx + 4, front.hy, 2, C.core);
    p.px(front.hx + 3, front.hy - 1, PAL.white);
  }
  if (pose.glow) {
    // Işınlanma: gövdeyi saran enerji halkası
    for (let i = 0; i < 6; i++) {
      p.px(tx - 2 + i * 5, ty - 6 + ((i * 7) % 11), C.visor);
      p.px(tx + 3 + i * 4, ty + 22 + ((i * 5) % 9), C.visor);
    }
  }
}

/** Enerji kılıcı: altın kabza + parlayan bıçak (açı derece, 0 = ileri, + = aşağı). */
function blade(p, hx, hy, def, C, front) {
  const a = (def.a * Math.PI) / 180;
  const len = def.len ?? 22;
  const ex = hx + Math.cos(a) * len;
  const ey = hy + Math.sin(a) * len;
  const gx = hx + Math.cos(a) * 3;
  const gy = hy + Math.sin(a) * 3;
  // Kabza ve siper
  p.line(hx - Math.cos(a) * 3, hy - Math.sin(a) * 3, gx, gy, GOLD_D, 2);
  p.line(gx - Math.sin(a) * 3, gy + Math.cos(a) * 3, gx + Math.sin(a) * 3, gy - Math.cos(a) * 3, GOLD, 2);
  // Bıçak: dış parıltı + çekirdek
  p.line(gx, gy, ex, ey, front ? C.blade : C.coreD, 3);
  p.line(gx, gy, ex, ey, C.bladeCore, 1);
}

// Pozlar: kol (omuza göre dirsek e / el h), bacak (fx, lift), kılıç {a (derece), len}
const EMP_POSES = {
  idle0: { by: 0, cape: 0, aF: { e: [3, 7], h: [7, 13] }, aB: { e: [-2, 7], h: [-1, 14] }, sword: { a: 60 }, lF: { fx: 4 }, lB: { fx: -4 } },
  idle1: { by: 1, cape: 1, aF: { e: [3, 7], h: [7, 12] }, aB: { e: [-2, 7], h: [-1, 13] }, sword: { a: 62 }, lF: { fx: 4 }, lB: { fx: -4 } },
  walk0: { by: 0, lean: 1, cape: 2, aF: { e: [3, 7], h: [8, 12] }, aB: { e: [0, 7], h: [3, 13] }, sword: { a: 50 }, lF: { fx: 8 }, lB: { fx: -6, lift: 2 } },
  walk1: { by: -1, lean: 1, cape: 3, aF: { e: [3, 7], h: [6, 13] }, aB: { e: [-2, 7], h: [-3, 13] }, sword: { a: 55 }, lF: { fx: -2, lift: 3 }, lB: { fx: 4 } },
  wind: { by: 1, lean: -2, hx: -1, cape: 1, aF: { e: [-3, -5], h: [-6, -12] }, aB: { e: [-3, 7], h: [-4, 13] }, sword: { a: -150, len: 24 }, lF: { fx: 7 }, lB: { fx: -6 } },
  slashA: { by: 1, lean: 3, cape: 4, aF: { e: [7, 1], h: [14, 1] }, aB: { e: [-3, 6], h: [-6, 11] }, sword: { a: -5, len: 26 }, lF: { fx: 9 }, lB: { fx: -8 } },
  slashB: { by: 2, lean: 3, cape: 5, aF: { e: [7, 4], h: [12, 9] }, aB: { e: [-3, 6], h: [-6, 11] }, sword: { a: 35, len: 26 }, lF: { fx: 10 }, lB: { fx: -8 } },
  upper: { by: -2, lean: 1, cape: 3, aF: { e: [5, -5], h: [8, -12] }, aB: { e: [-2, 6], h: [-4, 12] }, sword: { a: -80, len: 26 }, lF: { fx: 5, lift: 2 }, lB: { fx: -5 } },
  slam: { by: 4, lean: 2, cape: 0, aF: { e: [6, 8], h: [10, 16] }, aB: { e: [2, 8], h: [4, 16] }, sword: { a: 88, len: 20 }, lF: { fx: 8 }, lB: { fx: -8 } },
  hover: { by: -3, cape: 6, aF: { e: [5, 4], h: [11, 5] }, aB: { e: [-2, 5], h: [-4, 10] }, sword: { a: 20 }, lF: { fx: 2, lift: 5 }, lB: { fx: -2, lift: 4 } },
  cast: { by: 0, lean: 1, cape: 2, orb: true, aF: { e: [7, 0], h: [13, -1] }, aB: { e: [-3, 6], h: [-5, 12] }, swordBack: { a: 100, len: 18 }, lF: { fx: 6 }, lB: { fx: -6 } },
  dash: { by: 2, lean: 5, hy: 1, cape: 8, aF: { e: [5, 4], h: [2, 9] }, aB: { e: [-4, 5], h: [-8, 8] }, sword: { a: 170, len: 24 }, lF: { fx: 6, lift: 2 }, lB: { fx: -9, lift: 1 } },
  roar: { by: -1, hy: -1, cape: 4, aF: { e: [7, -3], h: [13, -8] }, aB: { e: [-6, -2], h: [-10, -8] }, sword: { a: -60 }, lF: { fx: 7 }, lB: { fx: -7 } },
  tele: { by: 4, cape: 0, glow: true, aF: { e: [4, 6], h: [8, 10] }, aB: { e: [-2, 6], h: [-2, 12] }, sword: { a: 80, len: 18 }, lF: { fx: 6 }, lB: { fx: -6 } },
  hurt: { by: 2, lean: -2, hx: -1, cape: 1, aF: { e: [2, 6], h: [0, 12] }, aB: { e: [-3, 6], h: [-6, 11] }, sword: { a: 100 }, lF: { fx: 6 }, lB: { fx: -6 } },
};

export function buildBossSprites() {
  const out = {};
  for (const phase of [1, 2]) {
    for (const [name, pose] of Object.entries(POSES)) {
      out[`boss${phase}_${name}`] = buildSprite(BOSS_W, BOSS_H, (p) => drawBoss(p, pose, phase), {
        ox: BOSS_ANCHOR_X,
        oy: BOSS_H - 1,
      });
    }
  }
  for (const phase of [1, 2, 3]) {
    for (const [name, pose] of Object.entries(EMP_POSES)) {
      out[`emperor${phase}_${name}`] = buildSprite(BOSS_W, BOSS_H, (p) => drawEmperor(p, pose, phase), {
        ox: BOSS_ANCHOR_X,
        oy: BOSS_H - 1,
      });
    }
  }
  for (const phase of [1, 2]) {
    for (const [name, pose] of Object.entries(SHADOW_POSES)) {
      out[`shadow${phase}_${name}`] = buildSprite(SHADOW_W, SHADOW_H, (p) => drawShadowAssassin(p, pose, phase), {
        ox: SHADOW_ANCHOR_X,
        oy: SHADOW_H - 1,
      });
    }
  }
  for (const phase of [1, 2, 3]) {
    for (const [name, pose] of Object.entries(OMEGA_POSES)) {
      out[`omega${phase}_${name}`] = buildSprite(BOSS_W, BOSS_H, (p) => drawOmegaCore(p, pose, phase), {
        ox: 32,
        oy: 59,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Paket C Ara Boss: GÖLGE SUİKASTÇI (32×36, çift bıçaklı çevik suikastçı)
// ---------------------------------------------------------------------------

function drawShadowBlade(p, hx, hy, angleDeg, len, edgeCol, coreCol) {
  const a = (angleDeg * Math.PI) / 180;
  const ex = hx + Math.cos(a) * len;
  const ey = hy + Math.sin(a) * len;
  p.rect(hx - 1, hy - 1, 2, 2, '#3a2448');
  p.line(hx, hy, ex, ey, edgeCol, 2);
  p.line(hx, hy, ex, ey, coreCol, 1);
}

function drawShadowAssassin(p, pose, phase) {
  const p2 = phase >= 2;
  const suit = p2 ? '#2c1842' : '#1e1c36';
  const suitLight = p2 ? '#4a286e' : '#322e56';
  const suitDark = '#120e22';
  const trim = p2 ? PAL.neonPink : PAL.neonCyan;
  const bladeEdge = p2 ? '#ff2a8a' : '#2ce8f5';
  const bladeCore = PAL.white;
  const scarf = p2 ? '#ff2a8a' : '#8b4bb8';
  const scarfDark = p2 ? '#9c1654' : '#522472';

  const by = pose.by || 0;
  const lean = pose.lean || 0;
  const cx = SHADOW_ANCHOR_X + lean;
  const ty = 13 + by;
  const tw = 9;
  const th = 9;
  const tx = cx - Math.floor(tw / 2);

  // Dalgalanan gölge atkı (arkada)
  const sc = pose.scarf || 0;
  p.rect(tx - 5, ty + 1 + sc, 6, 2, scarf);
  p.rect(tx - 9, ty + 2 + sc, 5, 2, scarfDark);
  p.px(tx - 10, ty + 3 + sc, scarfDark);

  // Arka kol + arka bıçak
  const shB = { x: tx + 1, y: ty + 2 };
  const shF = { x: tx + tw - 2, y: ty + 2 };
  const hbX = shB.x + pose.aB[0];
  const hbY = shB.y + pose.aB[1];
  p.line(shB.x, shB.y, hbX, hbY, suitDark, 2);
  if (pose.bB !== null && pose.bB !== undefined) {
    drawShadowBlade(p, hbX, hbY, pose.bB, 11, scarfDark, trim);
  }

  // Bacaklar
  const hipY = ty + th;
  const footY = 34;
  const lB = pose.lB || { fx: -3, lift: 0 };
  const lF = pose.lF || { fx: 3, lift: 0 };
  p.line(cx - 2, hipY, cx + lB.fx, footY - (lB.lift || 0), suitDark, 3);
  p.rect(cx + lB.fx - 1, footY - (lB.lift || 0) - 1, 4, 2, '#0e0a18');
  p.line(cx + 1, hipY, cx + lF.fx, footY - (lF.lift || 0), suit, 3);
  p.rect(cx + lF.fx - 1, footY - (lF.lift || 0) - 1, 4, 2, trim);

  // Gövde zırhı + çapraz kuşak
  p.rect(tx, ty, tw, th, suit);
  p.rect(tx + 1, ty, tw - 2, 1, suitLight);
  p.line(tx + 1, ty + 1, tx + tw - 2, ty + th - 2, trim, 1);
  p.rect(tx - 1, ty, 3, 3, suitLight);
  p.rect(tx + tw - 2, ty, 3, 3, suitLight);
  p.rect(tx, ty + th - 1, tw, 2, scarf);

  // Kukuletalı kafa + parlayan vizör gözler
  const hx = cx - 4 + (pose.hx || 0);
  const hy = ty - 8 + (pose.hy || 0);
  p.rect(hx, hy, 8, 8, suit);
  p.rect(hx + 1, hy, 6, 2, suitLight);
  p.rect(hx + 2, hy + 3, 6, 2, PAL.outline);
  p.rect(hx + 4, hy + 3, 3, 1, trim);
  p.px(hx + 6, hy + 3, PAL.white);
  p.rect(hx, hy + 6, 8, 2, scarf);

  // Ön kol + ön bıçak
  const hfX = shF.x + pose.aF[0];
  const hfY = shF.y + pose.aF[1];
  p.line(shF.x, shF.y, hfX, hfY, suitLight, 2);
  p.rect(hfX - 1, hfY - 1, 2, 2, trim);
  if (pose.bF !== null && pose.bF !== undefined) {
    drawShadowBlade(p, hfX, hfY, pose.bF, pose.bLen || 13, bladeEdge, bladeCore);
  }
}

const SHADOW_POSES = {
  idle0: { by: 0, scarf: 0, aF: [4, 4], aB: [-3, 4], bF: 35, bB: 145, lF: { fx: 4 }, lB: { fx: -4 } },
  idle1: { by: 1, scarf: 1, aF: [4, 5], aB: [-3, 5], bF: 40, bB: 140, lF: { fx: 4 }, lB: { fx: -4 } },
  walk0: { by: 0, lean: 2, scarf: 1, aF: [3, 4], aB: [-4, 3], bF: 155, bB: 165, lF: { fx: 6 }, lB: { fx: -5, lift: 2 } },
  walk1: { by: -1, lean: 2, scarf: 0, aF: [2, 4], aB: [-3, 4], bF: 150, bB: 160, lF: { fx: -2, lift: 3 }, lB: { fx: 5 } },
  crouch: { by: 4, lean: -1, scarf: 0, aF: [-2, 3], aB: [3, 2], bF: -155, bB: 15, lF: { fx: 6 }, lB: { fx: -5 } },
  leap: { by: -2, lean: 1, scarf: 2, aF: [4, -3], aB: [-3, 2], bF: -45, bB: 135, lF: { fx: 4, lift: 5 }, lB: { fx: -3, lift: 3 } },
  fan: { by: -2, lean: 1, scarf: 2, aF: [7, 1], aB: [-4, -2], bF: null, bB: -135, lF: { fx: 5, lift: 4 }, lB: { fx: -4, lift: 5 } },
  dash: { by: 3, lean: 4, scarf: 2, aF: [8, 0], aB: [-4, 2], bF: 0, bLen: 15, bB: 180, lF: { fx: 7, lift: 1 }, lB: { fx: -7, lift: 1 } },
  dive: { by: 0, lean: 0, scarf: -2, aF: [2, 6], aB: [-2, 6], bF: 86, bLen: 14, bB: 94, lF: { fx: 2, lift: 5 }, lB: { fx: -2, lift: 5 } },
  slam: { by: 5, lean: 1, scarf: 1, aF: [5, 5], aB: [-4, 5], bF: 25, bB: 155, lF: { fx: 7 }, lB: { fx: -6 } },
  clone: { by: 1, lean: 0, scarf: 0, aF: [2, -1], aB: [2, 0], bF: null, bB: -120, lF: { fx: 4 }, lB: { fx: -4 } },
  hurt: { by: 2, lean: -2, hx: -1, scarf: 1, aF: [-2, 3], aB: [-4, 2], bF: 110, bB: null, lF: { fx: 4 }, lB: { fx: -3 } },
  down: { by: 7, lean: -3, hy: 2, scarf: 2, aF: [4, 5], aB: [-4, 5], bF: 10, bB: null, lF: { fx: 7, lift: 4 }, lB: { fx: -5, lift: 4 } },
};

// ===========================================================================
// GERÇEK FİNAL BOSS (Paket D — Bölüm 16): OMEGA ÇEKİRDEK — 64×64, 3 faz
// Faz 1 (Savunma Kabuğu): bütün zırh kabuğu, hidrolik kenetler, MOR enerji çekirdeği.
// Faz 2 (Çekirdek Açılışı): dış zırh plakaları çatlayıp dışa açılır, TURUNCU plazma çekirdeği.
// Faz 3 (Kritik Erime): parçalanmış zırh şarapnelleri havada asılı, PARLAK KIRMIZI çekirdek.
// Çapa (32, 50) → 38×38 hurtbox ile tam merkez (32, 32) hizalanır.
// ===========================================================================

const OMEGA_PHASE = {
  1: {
    core: PAL.omegaPurple,
    coreDark: PAL.omegaPurpleDark,
    coreHi: PAL.omegaCoreLight,
    rim: '#9254d8',
    vein: '#d28aff',
  },
  2: {
    core: PAL.omegaOrange,
    coreDark: '#a83808',
    coreHi: '#fff0b8',
    rim: PAL.magmaGlow,
    vein: PAL.yellow,
  },
  3: {
    core: PAL.omegaRed,
    coreDark: PAL.omegaRedDark,
    coreHi: PAL.white,
    rim: '#ff5a78',
    vein: '#ffd0dc',
  },
};

const OMEGA_POSES = {
  idle0: { open: 0, pulse: 0, tilt: 0, power: 1 },
  idle1: { open: 1, pulse: 1, tilt: 0, power: 1 },
  charge: { open: 2, pulse: 2, tilt: 0, flare: true, power: 1 },
  fire: { open: 3, pulse: 2, tilt: 1, beam: true, power: 1 },
  shock: { open: 3, pulse: 1, tilt: -1, flare: true, power: 1 },
  hurt: { open: 2, pulse: 0, tilt: -2, spark: true, power: 1 },
  meltdown: { open: 4, pulse: 2, tilt: 2, flare: true, spark: true, power: 1 },
  dead: { open: 3, pulse: -2, tilt: 1, power: 0 },
};

function drawOmegaCore(p, pose, phase) {
  const C = OMEGA_PHASE[phase];
  const dead = pose.power === 0;
  const cx = 32 + (pose.tilt || 0);
  const cy = 32;
  const baseOpen = phase === 1 ? 0 : phase === 2 ? 4 : 7;
  const open = baseOpen + (pose.open || 0);

  // --- Üst ve alt reaktör güç kabloları / bağlantı sütunu ---
  p.rect(cx - 6, 0, 12, 11, PAL.omegaArmorDark);
  p.rect(cx - 4, 0, 8, 10, PAL.omegaArmor);
  p.rect(cx - 1, 0, 2, 10, dead ? PAL.omegaArmorDark : C.coreDark);
  p.rect(cx - 9, 3, 3, 9, PAL.omegaCable);
  p.rect(cx + 6, 3, 3, 9, PAL.omegaCable);

  p.rect(cx - 5, 52, 10, 10, PAL.omegaArmorDark);
  p.rect(cx - 3, 52, 6, 8, PAL.omegaArmor);
  p.rect(cx - 1, 52, 2, 9, dead ? PAL.omegaArmorDark : C.coreDark);
  p.rect(cx - 2, 60, 4, 3, PAL.metalDark);

  // --- Arka dairesel reaktör şasisi ---
  p.circle(cx, cy, 20, PAL.outline);
  p.circle(cx, cy, 19, PAL.omegaArmorDark);
  p.circle(cx, cy, 16, '#1a1228');

  // İç enerji ızgarası çizgileri
  const veinCol = dead ? '#2a1e34' : C.coreDark;
  p.rect(cx - 15, cy - 1, 30, 2, veinCol);
  p.rect(cx - 1, cy - 15, 2, 30, veinCol);

  // --- Dört çeyrek zırh kabuğu (faz ilerledikçe çatlar ve dışa açılır) ---
  const drawQuad = (sx, sy) => {
    const ox = cx + sx * (3 + Math.floor(open * 0.65));
    const oy = cy + sy * (3 + Math.floor(open * 0.55));
    const qw = phase === 3 ? 10 : 13;
    const qh = phase === 3 ? 9 : 12;
    const x0 = sx < 0 ? ox - qw : ox;
    const y0 = sy < 0 ? oy - qh : oy;

    p.rect(x0 - 1, y0 - 1, qw + 2, qh + 2, PAL.outline);
    p.rect(x0, y0, qw, qh, PAL.omegaArmor);
    p.rect(x0, y0, qw, 2, PAL.omegaArmorLight);
    p.rect(x0, y0 + qh - 2, qw, 2, PAL.omegaArmorDark);
    // Köşe perçini ve zırh şeridi
    p.px(x0 + 2, y0 + 3, PAL.metalLight);
    p.px(x0 + qw - 3, y0 + 3, PAL.metalLight);
    p.rect(x0 + 2, y0 + Math.floor(qh / 2), qw - 4, 2, dead ? PAL.omegaArmorDark : C.rim);

    // Faz 2+: plaka üstünde parlayan çatlaklar
    if (phase >= 2 && !dead) {
      p.line(x0 + 2, y0 + 2, x0 + qw - 3, y0 + qh - 2, C.vein, 1);
    }
    // Faz 3: kopmuş şarapnel parçası
    if (phase === 3) {
      const fx = ox + sx * (qw + 2);
      const fy = oy + sy * 3;
      p.rect(fx - 2, fy - 2, 4, 4, PAL.omegaArmorDark);
      p.rect(fx - 1, fy - 1, 2, 2, dead ? PAL.metalDark : C.core);
    }
  };

  drawQuad(-1, -1);
  drawQuad(1, -1);
  drawQuad(-1, 1);
  drawQuad(1, 1);

  // Yan hidrolik kenetler (Faz 1 ve 2'de sağlam, Faz 3'te kırık)
  if (phase < 3) {
    const clampOff = Math.floor(open * 0.5);
    p.rect(cx - 24 - clampOff, cy - 5, 6, 10, PAL.metalDark);
    p.rect(cx - 23 - clampOff, cy - 4, 4, 2, PAL.metalLight);
    p.rect(cx + 18 + clampOff, cy - 5, 6, 10, PAL.metalDark);
    p.rect(cx + 19 + clampOff, cy - 4, 4, 2, PAL.metalLight);
  } else if (!dead) {
    // Faz 3 enerji arkları
    p.line(cx - 24, cy - 6, cx - 15, cy - 1, C.vein, 1);
    p.line(cx + 24, cy + 6, cx + 15, cy + 1, C.vein, 1);
  }

  // --- Merkez Enerji Çekirdeği (Mor → Turuncu → Parlak Kırmızı; ölünce söner) ---
  const baseR = phase === 1 ? 8 : phase === 2 ? 11 : 13;
  const rCore = Math.max(5, baseR + (pose.pulse || 0));
  if (dead) {
    p.circle(cx, cy, 9, PAL.outline);
    p.circle(cx, cy, 8, '#1e1626');
    p.circle(cx, cy, 5, '#342238');
    p.px(cx - 2, cy - 1, '#6a2434');
    p.px(cx + 1, cy + 2, '#4a1824');
    return;
  }

  p.circle(cx, cy, rCore + 2, PAL.outline);
  p.circle(cx, cy, rCore + 1, C.coreDark);
  p.circle(cx, cy, rCore, C.core);
  p.circle(cx, cy, Math.max(3, rCore - 3), C.rim);
  p.circle(cx, cy, Math.max(2, rCore - 5), C.coreHi);
  p.rect(cx - 2, cy - 2, 3, 2, PAL.white);

  // Çekirdek göz/reaktör yarığı
  p.rect(cx - rCore + 2, cy - 1, (rCore - 2) * 2, 2, C.coreHi);
  p.rect(cx - 2, cy - 3, 4, 6, PAL.white);

  // Saldırı yükleme / ateşleme parıltıları
  if (pose.flare) {
    p.px(cx - rCore - 4, cy - 4, C.coreHi);
    p.px(cx + rCore + 3, cy - 3, C.coreHi);
    p.px(cx - rCore - 3, cy + 5, C.vein);
    p.px(cx + rCore + 4, cy + 4, C.vein);
  }
  if (pose.beam) {
    p.rect(cx - 5, cy + rCore, 10, 12, C.core);
    p.rect(cx - 2, cy + rCore, 4, 14, PAL.white);
  }
  if (pose.spark) {
    p.line(cx - 16, cy - 14, cx - 9, cy - 7, PAL.yellow, 1);
    p.line(cx + 16, cy + 12, cx + 8, cy + 6, PAL.white, 1);
  }
}
