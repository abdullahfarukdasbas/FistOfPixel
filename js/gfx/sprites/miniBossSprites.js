// Mini ara bosslar — prosedürel sprite'lar (renkler Palette.js → MINIBOSS_PAL).
//   KAR ARABALI KOMUTAN (Buzul): faz 1 kızaklı kar arabası (56×44), faz 2 yaya komutan (44×36) + arabanın enkazı
//   VİNÇ OPERATÖRÜ ROBOT (Liman): sarı iş makinesi robotu, omzunda vinç kolu ve mıknatıs (56×64), faz 2 turuncu
//   USTABAŞI (Fabrika): dev anahtarlı fabrika ustası, faz 2 kaynak maskeli öfke hali (56×60)
// Hepsi sağa bakar; çapa = ayak ortası (kare altı).

import { MINIBOSS_PAL } from '../Palette.js';
import { buildSprite } from '../SpriteFactory.js';

// ===========================================================================
// KAR ARABALI KOMUTAN
// ===========================================================================

export const SNOWCART_CART = Object.freeze({ w: 56, h: 44, ox: 28 });
export const SNOWCART_FOOT = Object.freeze({ w: 44, h: 36, ox: 18 });

/** Parkalı komutan (kafa + gövde + isteğe bağlı bacak/kol/sırık). (x, y) = gövde sol üst. */
function parkaFigure(p, x, y, o) {
  const C = MINIBOSS_PAL.snowcart;
  const lean = o.lean || 0;
  // Bacaklar
  if (o.legs && o.legs !== 'none') {
    const l0 = o.legs === 'walk0' ? -2 : o.legs === 'leap' ? -3 : 0;
    const l1 = o.legs === 'walk1' ? -2 : o.legs === 'leap' ? -1 : 0;
    const spread = o.legs === 'leap' ? 2 : 0;
    p.rect(x + 1 - spread, y + 13 + l0, 4, 6 - l0, C.pants);
    p.rect(x + 1 - spread, y + 19, 5, 2, C.boot);
    p.rect(x + 7 + spread, y + 13 + l1, 4, 6 - l1, C.pantsDark);
    p.rect(x + 7 + spread, y + 19, 5, 2, C.boot);
  }
  // Atkı kuyruğu
  p.rect(x - 3, y + 1, 4, 2, C.scarf);
  p.rect(x - 5, y + 2 + (o.flutter ? 1 : 0), 3, 2, C.scarfDark);
  // Gövde (parka)
  p.rect(x, y + 2, 12, 11, C.parka);
  p.rect(x, y + 2, 2, 11, C.parkaShade);
  p.rect(x, y + 11, 12, 2, C.parkaDark);
  p.rect(x, y + 8, 12, 1, C.pantsDark);
  p.rect(x + 6, y + 3, 1, 5, C.parkaShade);
  p.rect(x, y + 1, 12, 3, C.scarf);
  p.rect(x, y + 3, 12, 1, C.scarfDark);
  // Arka kol
  p.rect(x - 1, y + 4, 3, 6, C.parkaShade);
  p.rect(x - 1, y + 9, 3, 2, C.parkaDark);
  // Kafa: kürklü kapüşon + gözlük
  const hx = x + 1 + lean;
  p.rect(hx, y - 9, 11, 10, C.fur);
  p.rect(hx + 1, y - 10, 9, 1, C.fur);
  p.rect(hx, y - 2, 11, 2, C.furShade);
  p.rect(hx + 4, y - 7, 7, 6, C.skin);
  p.rect(hx + 4, y - 3, 7, 1, C.skinShade);
  p.rect(hx + 4, y - 6, 8, 3, C.goggle);
  p.rect(hx + 6, y - 5, 5, 1, o.rage ? C.lensHot : C.lens);
  p.px(hx + 11, y - 5, C.fur);
  // Ön kol + sırık / kartopu
  const sx = x + 9;
  const sy = y + 4;
  const arm = o.arm || 'down';
  if (arm === 'down') {
    p.rect(sx, sy, 3, 7, C.parka);
    p.rect(sx, sy + 7, 3, 2, C.fur);
  } else if (arm === 'up') {
    p.line(sx + 1, sy, sx + 4, sy - 9, C.parka, 3);
    p.rect(sx + 2, sy - 12, 5, 4, C.fur);
    p.circle(sx + 5, sy - 14, 3, C.snow);
    p.px(sx + 4, sy - 15, C.snowShade);
  } else if (arm === 'fwd') {
    p.rect(sx, sy + 1, 8, 3, C.parka);
    p.rect(sx + 8, sy, 3, 4, C.fur);
  }
  if (o.pole) {
    const hand = arm === 'fwd' ? [sx + 9, sy + 2] : [sx + 1, sy + 8];
    let end;
    if (o.pole === 'hold') end = [hand[0] + 2, hand[1] + 9];
    else if (o.pole === 'back') end = [hand[0] - 16, hand[1] - 14];
    else end = [hand[0] + 13, hand[1] + 1];
    p.line(hand[0], hand[1], end[0], end[1], C.pole, 2);
    p.px(hand[0], hand[1] + 1, C.poleDark);
    p.rect(end[0] - 1, end[1] - 1, 3, 3, C.poleTip);
    p.px(end[0] + 1, end[1] - 1, C.spike);
  }
}

const CART_POSES = {
  idle0: { by: 0 },
  idle1: { by: 1, flutter: true },
  windup: { lean: -2, tail: -3, nose: -3, arm: 'up' },
  dash: { lean: 3, nose: 1, lines: true, flutter: true },
  throw: { arm: 'up', lean: 1 },
  hurt: { lean: -2, by: 1, rage: true },
};

function drawCart(p, pose, rage) {
  const C = MINIBOSS_PAL.snowcart;
  const by = pose.by || 0;
  // Komutan arabanın arkasında ayakta (bacakları araba gövdesinin içinde kalır)
  parkaFigure(p, 15, 14 + by, { lean: pose.lean || 0, arm: pose.arm || 'fwd', flutter: pose.flutter, rage: rage || pose.rage, legs: 'stand' });
  // Dizgin: eldivenden burnun ucuna
  if (!pose.arm || pose.arm === 'fwd') p.line(35, 20 + by, 47, 28, C.woodDark, 1);
  const nose = pose.nose || 0;
  const tail = pose.tail || 0;
  // Kızak sürgüleri
  p.rect(5, 39 + tail, 44, 3, C.runner);
  p.rect(5, 41 + tail, 44, 1, C.runnerDark);
  p.rect(48, 36 + nose, 4, 3, C.runner);
  p.rect(51, 34 + nose, 2, 3, C.runner);
  p.rect(12, 33, 3, 7, C.woodDark);
  p.rect(37, 33, 3, 7, C.woodDark);
  // Araba gövdesi
  p.rect(6, 26, 40, 10, C.wood);
  p.rect(6, 26, 40, 2, C.woodLight);
  p.rect(6, 34, 40, 2, C.woodDark);
  p.rect(8, 29, 36, 4, rage ? C.rage : C.paint);
  p.rect(8, 29, 36, 1, rage ? C.rage : C.paintLight);
  p.rect(8, 32, 36, 1, C.paintDark);
  for (let i = 0; i < 4; i++) p.px(12 + i * 9, 30, C.snow);   // perçinler / kar tozu
  // Arka korkuluk
  p.rect(5, 22, 3, 14, C.woodDark);
  p.rect(5, 22, 3, 2, C.woodLight);
  // Burun: kar küreği + buz dikenleri
  p.rect(44, 28 + nose, 6, 8, C.paint);
  p.rect(46, 26 + nose, 5, 3, C.paintLight);
  p.rect(50, 30 + nose, 3, 6, C.paintDark);
  for (let i = 0; i < 3; i++) p.triUp(50 + i * 2 - 1, 22 + nose + i * 2, 3, 5 + (i % 2), C.spike);
  // Hız çizgileri
  if (pose.lines) {
    for (let i = 0; i < 4; i++) p.rect(0, 22 + i * 5, 5 + (i % 2) * 2, 1, C.snow);
  }
}

const FOOT_POSES = {
  idle0: { arm: 'down', pole: 'hold' },
  idle1: { arm: 'down', pole: 'hold', flutter: true },
  walk0: { arm: 'down', pole: 'hold', legs: 'walk0' },
  walk1: { arm: 'down', pole: 'hold', legs: 'walk1', flutter: true },
  windup: { arm: 'down', pole: 'back', lean: -1 },
  strike1: { arm: 'fwd', pole: 'fwd', lean: 2 },
  strike2: { arm: 'fwd', pole: 'back', lean: 1 },
  leap: { arm: 'up', legs: 'leap', lean: 1 },
  throw: { arm: 'up', pole: 'hold' },
  hurt: { arm: 'down', pole: 'hold', lean: -2 },
};

function drawFoot(p, pose) {
  parkaFigure(p, 12, 14, { ...pose, legs: pose.legs || 'stand', rage: true });
}

function drawWreck(p) {
  const C = MINIBOSS_PAL.snowcart;
  p.rect(2, 12, 18, 6, C.wood);
  p.rect(2, 12, 18, 1, C.woodLight);
  p.rect(2, 16, 18, 2, C.woodDark);
  p.rect(4, 13, 14, 3, C.paintDark);
  p.rect(26, 14, 16, 4, C.wood);
  p.rect(26, 14, 16, 1, C.woodLight);
  p.rect(30, 15, 8, 2, C.paintDark);
  p.line(1, 19, 24, 17, C.runner, 2);
  p.line(24, 19, 45, 11, C.runnerDark, 2);
  p.px(20, 11, C.wood);
  p.px(22, 9, C.woodDark);
  p.triUp(36, 6, 3, 5, C.spike);
  p.triUp(41, 8, 3, 4, C.spike);
}

// ===========================================================================
// VİNÇ OPERATÖRÜ ROBOT
// ===========================================================================

export const CRANEBOT_SIZE = Object.freeze({ w: 56, h: 64, ox: 24 });

const CRANE_POSES = {
  idle0: { by: 0, boom: [50, 8], cable: 14 },
  idle1: { by: 1, boom: [50, 9], cable: 15 },
  walk0: { by: 0, boom: [50, 8], cable: 14, legs: 'walk0' },
  walk1: { by: 1, boom: [50, 9], cable: 15, legs: 'walk1' },
  windup: { by: 1, boom: [47, 2], cable: 6, hot: 1 },
  drop: { by: 0, boom: [48, 1], cable: 4, hot: 1, arcs: true },
  magnet: { by: 1, boom: [54, 24], cable: 6, hot: 1, arcs: true },
  zap: { by: -1, boom: [54, 22], cable: 8, hot: 2, arcs: true, flare: true },
  swing: { by: 1, boom: [55, 28], cable: 3, hot: 1 },
  overheat: { by: 3, boom: [46, 12], cable: 20, hot: 2, steam: true, headDown: true },
  hurt: { by: 2, boom: [48, 12], cable: 18, hot: 1, headDown: true },
};

function drawCraneBot(p, pose, phase) {
  const C = MINIBOSS_PAL.cranebot;
  const by = pose.by || 0;
  const body = phase === 2 ? C.rageBody : C.body;
  const bodyL = phase === 2 ? C.heatLight : C.bodyLight;
  const bodyD = phase === 2 ? C.magnetDark : C.bodyDark;
  const hot = pose.hot || 0;
  // Bacaklar (piston) + ayaklar
  const l0 = pose.legs === 'walk0' ? -3 : 0;
  const l1 = pose.legs === 'walk1' ? -3 : 0;
  p.rect(13, 50 + by, 7, 10 + l0 - by, C.plateDark);
  p.rect(13, 50 + by, 2, 8, C.plate);
  p.rect(28, 50 + by, 7, 10 + l1 - by, C.plateDark);
  p.rect(28, 50 + by, 2, 8, C.plate);
  p.rect(10, 59 + l0, 13, 5 - l0, C.plateDark);
  p.rect(10, 59 + l0, 13, 1, C.plateLight);
  p.rect(25, 59 + l1, 13, 5 - l1, C.plateDark);
  p.rect(25, 59 + l1, 13, 1, C.plateLight);
  // Kalça
  p.rect(10, 46 + by, 28, 6, C.plateDark);
  p.rect(10, 46 + by, 28, 1, C.plate);
  // Vinç kolu: omuz tabanı + bom + kablo + mıknatıs
  const bx = 36;
  const bY = 20 + by;
  const ex = pose.boom[0];
  const ey = pose.boom[1];
  p.rect(32, 16 + by, 11, 9, C.plateDark);
  p.rect(32, 16 + by, 11, 2, C.plate);
  p.line(bx + 2, bY, ex, ey, C.plateDark, 4);
  p.line(bx + 2, bY - 1, ex, ey - 1, C.plate, 2);
  p.rect(ex - 2, ey - 2, 5, 4, C.hazard);
  p.px(ex, ey - 1, C.hazardDark);
  const cl = pose.cable;
  const my = ey + cl;
  p.vline(ex, ey + 2, cl, C.cableLight);
  p.vline(ex + 1, ey + 2, cl, C.cable);
  p.rect(ex - 4, my, 10, 5, C.magnet);
  p.rect(ex - 4, my, 10, 1, C.magnetTip);
  p.rect(ex - 4, my + 4, 3, 3, C.magnetTip);
  p.rect(ex + 3, my + 4, 3, 3, C.magnetTip);
  p.rect(ex - 1, my + 1, 4, 3, C.magnetDark);
  if (pose.arcs) {
    p.px(ex - 5, my + 8, C.arc);
    p.px(ex + 6, my + 7, C.arc);
    p.line(ex - 3, my + 7, ex - 1, my + 11, C.arc, 1);
    p.line(ex + 4, my + 7, ex + 2, my + 12, C.arc, 1);
    p.px(ex, my + 10, C.arcCore);
  }
  // Gövde
  p.rect(9, 22 + by, 30, 26, body);
  p.rect(9, 22 + by, 30, 2, bodyL);
  p.rect(9, 24 + by, 2, 24, bodyD);
  p.rect(37, 24 + by, 2, 24, bodyD);
  for (let i = 0; i < 10; i++) p.rect(9 + i * 3, 43 + by, 3, 4, i % 2 ? C.hazardDark : C.hazard);
  // Göğüs paneli + çekirdek
  p.rect(14, 28 + by, 20, 11, C.plate);
  p.rect(14, 28 + by, 20, 1, C.plateLight);
  for (let i = 0; i < 4; i++) p.rect(15, 31 + by + i * 2, 4, 1, C.plateDark);
  const core = hot === 2 ? C.heatLight : hot === 1 ? C.heat : C.arc;
  p.rect(23, 30 + by, 8, 6, C.visor);
  p.rect(24, 31 + by, 6, 4, core);
  p.px(25, 32 + by, C.arcCore);
  // Sol kol (manipülatör)
  p.rect(4, 26 + by, 6, 16, C.plateDark);
  p.rect(4, 26 + by, 6, 2, C.plate);
  p.rect(3, 40 + by, 8, 5, C.plate);
  p.rect(3, 44 + by, 3, 2, C.plateDark);
  p.rect(8, 44 + by, 3, 2, C.plateDark);
  // Kafa
  const hy = (pose.headDown ? 14 : 9) + by;
  p.rect(15, hy, 19, 13, C.plate);
  p.rect(15, hy, 19, 2, C.plateLight);
  p.rect(15, hy + 2, 2, 11, C.plateDark);
  p.rect(18, hy + 4, 15, 6, C.visor);
  p.rect(26, hy + 5, 5, 4, hot || phase === 2 ? C.eyeHot : C.eye);
  p.px(28, hy + 6, C.arcCore);
  p.rect(19, hy + 5, 4, 1, C.cable);
  p.line(22, hy, 22, hy - 5, C.plateDark, 1);
  p.rect(21, hy - 7, 3, 3, hot ? C.eyeHot : C.eye);
  if (pose.flare) {
    for (let i = 0; i < 6; i++) p.px(6 + i * 7, 20 + (i % 2) * 14 + by, C.arc);
    p.line(8, 30 + by, 3, 24 + by, C.arc, 1);
    p.line(40, 40 + by, 46, 45 + by, C.arc, 1);
  }
  if (pose.steam) {
    p.circle(14, hy - 2, 3, C.steam);
    p.circle(20, hy - 7, 2, C.steam);
    p.circle(30, hy - 3, 3, C.steam);
    p.circle(35, hy - 8, 2, C.steam);
  }
}

// ===========================================================================
// USTABAŞI
// ===========================================================================

export const FOREMAN_SIZE = Object.freeze({ w: 56, h: 60, ox: 24 });

const FOREMAN_POSES = {
  idle0: { by: 0, wrench: 'rest' },
  idle1: { by: 1, wrench: 'rest' },
  walk0: { by: 0, wrench: 'rest', legs: 'walk0' },
  walk1: { by: 1, wrench: 'rest', legs: 'walk1' },
  windup: { by: 0, wrench: 'up', lean: -1 },
  slam: { by: 3, wrench: 'slam', lean: 3 },
  swingBack: { by: 0, wrench: 'back', lean: -2 },
  swing: { by: 1, wrench: 'fwd', lean: 3 },
  spin0: { by: 0, wrench: 'fwd', lean: 0, blur: true },
  spin1: { by: 1, wrench: 'bwd', lean: 0, blur: true },
  call: { by: 0, wrench: 'rest', whistle: true },
  dizzy: { by: 3, wrench: 'slam', lean: -2, dizzy: true },
  hurt: { by: 2, wrench: 'rest', lean: -2 },
};

function drawWrench(p, hx, hy, ex, ey, rage) {
  const C = MINIBOSS_PAL.foreman;
  p.line(hx, hy, ex, ey, C.wrenchDark, 4);
  p.line(hx, hy, ex, ey, C.wrench, 2);
  // Ağız (çene) + parlama
  p.rect(ex - 4, ey - 4, 9, 9, C.wrench);
  p.rect(ex - 4, ey - 4, 9, 2, C.wrenchLight);
  p.rect(ex - 1, ey - 2, 6, 4, C.wrenchDark);
  p.rect(ex - 4, ey + 3, 9, 2, C.wrenchDark);
  if (rage) p.px(ex + 3, ey - 3, C.spark);
  p.rect(hx - 2, hy - 2, 5, 5, C.glove);
  p.rect(hx - 2, hy + 1, 5, 2, C.gloveDark);
}

function drawForeman(p, pose, phase) {
  const C = MINIBOSS_PAL.foreman;
  const by = pose.by || 0;
  const lean = pose.lean || 0;
  const rage = phase === 2;
  // Bacaklar + botlar
  const l0 = pose.legs === 'walk0' ? -3 : 0;
  const l1 = pose.legs === 'walk1' ? -3 : 0;
  p.rect(14, 46 + by, 9, 11 + l0 - by, C.overallsDark);
  p.rect(26, 46 + by, 9, 11 + l1 - by, C.overalls);
  p.rect(12, 56 + l0, 12, 4 - l0, C.boot);
  p.rect(25, 56 + l1, 12, 4 - l1, C.boot);
  p.rect(12, 56 + l0, 12, 1, C.bootDark);
  p.rect(25, 56 + l1, 12, 1, C.bootDark);
  // Arka kol
  p.rect(7 + lean, 26 + by, 7, 16, C.shirtDark);
  p.rect(6 + lean, 40 + by, 8, 5, C.glove);
  // Gövde: tulum + gömlek
  p.rect(11 + lean, 22 + by, 26, 26, C.overalls);
  p.rect(11 + lean, 22 + by, 26, 2, C.overallsLight);
  p.rect(11 + lean, 24 + by, 3, 24, C.overallsDark);
  p.rect(34 + lean, 24 + by, 3, 24, C.overallsDark);
  p.rect(17 + lean, 24 + by, 14, 10, C.shirt);
  p.rect(17 + lean, 32 + by, 14, 2, C.shirtDark);
  p.rect(17 + lean, 22 + by, 3, 14, C.overalls);
  p.rect(28 + lean, 22 + by, 3, 14, C.overalls);
  p.rect(11 + lean, 41 + by, 26, 3, C.belt);
  p.rect(21 + lean, 41 + by, 6, 3, C.buckle);
  p.rect(17 + lean, 36 + by, 5, 4, C.overallsDark);   // cep
  // Kafa: baret + kaynak maskesi
  const hx = 17 + lean;
  const hy = 8 + by + (pose.dizzy ? 3 : 0);
  p.rect(hx, hy, 14, 14, C.skin);
  p.rect(hx, hy + 11, 14, 3, C.skinShade);
  p.rect(hx - 1, hy - 5, 16, 7, C.hat);
  p.rect(hx - 1, hy - 5, 16, 2, C.hatLight);
  p.rect(hx - 2, hy + 1, 18, 2, C.hatDark);
  p.rect(hx + 5, hy - 7, 4, 3, C.hat);
  if (rage) {
    // Kaynak maskesi inik: yeşil cam, kızıl parlama
    p.rect(hx + 1, hy + 4, 13, 7, C.mask);
    p.rect(hx + 3, hy + 6, 10, 3, C.maskLens);
    p.rect(hx + 10, hy + 6, 3, 3, C.rage);
    p.rect(hx + 1, hy + 4, 13, 1, C.rageDark);
  } else {
    p.rect(hx + 8, hy + 5, 4, 2, C.mask);       // gözler
    p.px(hx + 10, hy + 5, C.sparkHot);
    p.rect(hx + 5, hy + 10, 8, 1, C.skinShade);
    p.rect(hx + 1, hy - 1, 6, 2, C.mask);       // alnındaki maske (kalkık)
    p.px(hx + 3, hy - 1, C.maskLens);
  }
  if (pose.whistle) {
    p.rect(hx + 12, hy + 9, 4, 2, C.wrenchLight);
    p.px(hx + 17, hy + 8, C.spark);
    p.px(hx + 18, hy + 10, C.spark);
  }
  if (pose.dizzy) {
    p.px(hx + 1, hy - 8, C.spark);
    p.px(hx + 7, hy - 10, C.sparkOrange);
    p.px(hx + 13, hy - 8, C.spark);
  }
  // Ön kol + anahtar
  const sx = 36 + lean;
  const sy = 26 + by;
  p.rect(sx - 2, sy - 1, 7, 7, C.shirt);
  p.rect(sx - 2, sy + 4, 7, 2, C.shirtDark);
  switch (pose.wrench) {
    case 'up':
      p.rect(sx, sy + 3, 4, 4, C.shirt);
      drawWrench(p, sx + 2, sy - 6, sx + 5, 5, rage);
      break;
    case 'slam':
      p.rect(sx, sy + 3, 6, 10, C.shirt);
      drawWrench(p, sx + 5, sy + 13, sx + 11, 55, rage);
      break;
    case 'back':
      drawWrench(p, sx + 1, sy - 2, 6, 6, rage);
      break;
    case 'fwd':
      p.rect(sx, sy + 3, 8, 4, C.shirt);
      drawWrench(p, sx + 9, sy + 6, 52, sy + 7, rage);
      break;
    case 'bwd':
      drawWrench(p, sx - 8, sy + 6, 4, sy + 7, rage);
      break;
    default:   // omzunda dinlenir
      p.rect(sx, sy + 3, 4, 9, C.shirt);
      p.rect(sx - 1, sy + 11, 6, 4, C.glove);
      p.line(sx + 3, sy + 11, sx + 9, sy - 12, C.wrenchDark, 3);
      p.line(sx + 3, sy + 11, sx + 9, sy - 12, C.wrench, 1);
      p.rect(sx + 5, sy - 17, 9, 8, C.wrench);
      p.rect(sx + 5, sy - 17, 9, 2, C.wrenchLight);
      p.rect(sx + 9, sy - 15, 5, 4, C.wrenchDark);
  }
  if (pose.blur) {
    for (let i = 0; i < 3; i++) p.rect(pose.wrench === 'bwd' ? 2 : 38, 28 + by + i * 5, 14, 1, C.wrenchLight);
  }
  if (rage) {
    p.px(14 + lean, 25 + by, C.rage);
    p.px(33 + lean, 28 + by, C.rage);
  }
}

// ===========================================================================

export function buildMiniBossSprites() {
  const out = {};
  const S = SNOWCART_CART;
  for (const [name, pose] of Object.entries(CART_POSES)) {
    out[`snowcart1_${name}`] = buildSprite(S.w, S.h, (p) => drawCart(p, pose, false), { ox: S.ox, oy: S.h - 1 });
  }
  out.snowcart1_wreck = buildSprite(48, 22, (p) => drawWreck(p), { ox: 24, oy: 21 });
  const F = SNOWCART_FOOT;
  for (const [name, pose] of Object.entries(FOOT_POSES)) {
    out[`snowcart2_${name}`] = buildSprite(F.w, F.h, (p) => drawFoot(p, pose), { ox: F.ox, oy: F.h - 1 });
  }
  const R = CRANEBOT_SIZE;
  for (const phase of [1, 2]) {
    for (const [name, pose] of Object.entries(CRANE_POSES)) {
      out[`cranebot${phase}_${name}`] = buildSprite(R.w, R.h, (p) => drawCraneBot(p, pose, phase), { ox: R.ox, oy: R.h - 1 });
    }
  }
  const M = FOREMAN_SIZE;
  for (const phase of [1, 2]) {
    for (const [name, pose] of Object.entries(FOREMAN_POSES)) {
      out[`foreman${phase}_${name}`] = buildSprite(M.w, M.h, (p) => drawForeman(p, pose, phase), { ox: M.ox, oy: M.h - 1 });
    }
  }
  return out;
}
