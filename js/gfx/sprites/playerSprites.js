// 3 Oynanabilir Kahraman Sprite Üreteci (Paket E — 24×32, Pen / fillRect prosedürel):
//   1) ROOK  — Dengeli kahraman: beyaz atlet, mavi pantolon, kırmızı dalgalanan bandana.
//   2) KIRA  — Hızlı suikastçı: siyah/mor gizlilik giysisi, maske, gümüş-mor at kuyruğu ve mor atkı.
//   3) TITAN — Ağır dövüşçü: geniş omuzluklu turuncu/çelik zırh, çelik vizör ve ağır eldivenler.
// Tüm kareler (takla kareleri ve hava atılması dahil) her karakter için ayrı ayrı üretilir.

import { PAL } from '../Palette.js';
import { buildSprite, makeCanvas, rotateCanvas, rotateCanvasAngle, spriteFromCanvas } from '../SpriteFactory.js';

export const PLAYER_SPRITE_W = 24;
export const PLAYER_SPRITE_H = 32;
export const PLAYER_ANCHOR_X = 12;
export const PLAYER_ANCHOR_Y = 31;

export const FLIP_FRAMES = 8;
export const FLIP_FRAME_TIME = 0.052;

// ---------------------------------------------------------------------------
// 1) ROOK (Dengeli Kahraman)
// ---------------------------------------------------------------------------
function drawRook(p, pose) {
  const by = pose.by || 0;
  const lean = pose.lean || 0;
  const tx = 8 + lean;
  const ty = 12 + by;
  const hx = tx + (pose.hx || 0);
  const hy = 3 + by + (pose.hy || 0);

  const shF = { x: tx + 5, y: ty + 1 };
  const shB = { x: tx + 2, y: ty + 1 };
  const hipF = { x: 12 + Math.round(lean / 2) + 1, y: 21 + by };
  const hipB = { x: 12 + Math.round(lean / 2) - 2, y: 21 + by };

  const limb = (origin, seg, thick, cUpper, cLower) => {
    const kx = origin.x + seg[0][0];
    const ky = origin.y + seg[0][1];
    const ex = origin.x + seg[1][0];
    const ey = origin.y + seg[1][1];
    p.line(origin.x, origin.y, kx, ky, cUpper, thick);
    p.line(kx, ky, ex, ey, cLower, thick);
    return { x: ex, y: ey, kx, ky };
  };

  const boot = (foot, shade) => {
    p.rect(foot.x - 1, foot.y - 1, 4, 2, shade ? PAL.bootShade : PAL.boot);
    p.px(foot.x + 2, foot.y, shade ? PAL.outline : PAL.bootShade);
  };

  const fist = (hand, shade) => {
    p.rect(hand.x - 1, hand.y - 1, 3, 3, shade ? PAL.skinShade : PAL.skin);
    p.px(hand.x - 1, hand.y + 1, shade ? PAL.skinDark : PAL.skinShade);
  };

  const handB = limb(shB, pose.aB, 2, PAL.skinShade, PAL.skinShade);
  fist(handB, true);

  const footB = limb(hipB, pose.lB, 3, PAL.pantsShade, PAL.pantsShade);
  boot(footB, true);

  p.rect(tx, ty + 9, 8, 2, PAL.pants);
  p.rect(tx, ty + 10, 8, 1, PAL.pantsShade);

  const footF = limb(hipF, pose.lF, 3, PAL.pants, PAL.pants);
  p.px(footF.kx, footF.ky - 1, '#5a7fe0');
  boot(footF, false);

  p.rect(tx, ty, 8, 8, PAL.shirt);
  p.rect(tx, ty + 1, 1, 7, PAL.shirtShade);
  p.rect(tx + 1, ty + 6, 6, 2, PAL.shirtShade);
  p.rect(tx + 2, ty, 4, 1, PAL.skin);
  p.px(tx + 3, ty + 1, PAL.skin);
  p.px(tx + 4, ty + 1, PAL.skin);
  p.rect(tx + 6, ty + 1, 2, 2, PAL.skin);
  p.rect(tx, ty + 8, 8, 1, PAL.belt);
  p.px(tx + 5, ty + 8, PAL.buckle);

  const t = pose.tail || 0;
  p.px(hx - 1, hy + 2, PAL.bandana);
  p.px(hx - 1, hy + 3, PAL.bandanaShade);
  if (t === 0) {
    p.rect(hx - 4, hy + 3, 3, 1, PAL.bandana);
    p.rect(hx - 5, hy + 4, 2, 1, PAL.bandanaShade);
  } else {
    p.rect(hx - 4, hy + 2, 3, 1, PAL.bandana);
    p.rect(hx - 6, hy + 3, 3, 1, PAL.bandanaShade);
  }
  p.rect(hx + 3, hy + 8, 2, 1, PAL.skinShade);
  p.rect(hx, hy, 8, 8, PAL.skin);
  p.rect(hx, hy, 8, 2, PAL.hair);
  p.rect(hx, hy + 2, 2, 5, PAL.hair);
  p.px(hx + 7, hy, PAL.hair);
  p.rect(hx, hy + 2, 8, 2, PAL.bandana);
  p.rect(hx, hy + 3, 8, 1, PAL.bandanaShade);
  p.px(hx + 6, hy + 2, '#ff6b6b');
  p.px(hx + 3, hy + 5, PAL.skinShade);
  p.px(hx + 6, hy + 4, PAL.hair);
  p.px(hx + 6, hy + 5, PAL.eye);
  p.px(hx + 8, hy + 5, PAL.skin);
  p.px(hx + 6, hy + 7, PAL.skinDark);
  p.rect(hx + 1, hy + 7, 4, 1, PAL.skinShade);

  const handF = limb(shF, pose.aF, 2, PAL.skin, PAL.skin);
  fist(handF, false);
}

// ---------------------------------------------------------------------------
// 2) KIRA (Hızlı Suikastçı — ince çevik silüet, mor/siyah kıyafet, maske, at kuyruğu + atkı)
// ---------------------------------------------------------------------------
function drawKira(p, pose) {
  const by = pose.by || 0;
  const lean = pose.lean || 0;
  const tx = 8 + lean;
  const ty = 12 + by;
  const hx = tx + (pose.hx || 0);
  const hy = 3 + by + (pose.hy || 0);

  const shF = { x: tx + 5, y: ty + 1 };
  const shB = { x: tx + 2, y: ty + 1 };
  const hipF = { x: 12 + Math.round(lean / 2) + 1, y: 21 + by };
  const hipB = { x: 12 + Math.round(lean / 2) - 2, y: 21 + by };

  const limb = (origin, seg, thick, cUpper, cLower) => {
    const kx = origin.x + seg[0][0];
    const ky = origin.y + seg[0][1];
    const ex = origin.x + seg[1][0];
    const ey = origin.y + seg[1][1];
    p.line(origin.x, origin.y, kx, ky, cUpper, thick);
    p.line(kx, ky, ex, ey, cLower, thick);
    return { x: ex, y: ey, kx, ky };
  };

  const tabi = (foot, shade) => {
    p.rect(foot.x - 1, foot.y - 1, 4, 2, shade ? PAL.kiraSuitDark : PAL.kiraSuitLight);
    p.px(foot.x + 1, foot.y - 1, PAL.kiraTrim);
  };

  const glove = (hand, shade) => {
    p.rect(hand.x - 1, hand.y - 1, 3, 3, shade ? PAL.kiraTrimDark : PAL.kiraTrim);
    p.px(hand.x + 1, hand.y, PAL.skin);
  };

  // Dalgalanan uzun mor suikastçı atkısı (en arkada)
  const t = pose.tail || 0;
  p.rect(tx - 4, ty + 1, 5, 2, PAL.kiraScarf);
  p.rect(tx - 7, ty + 2 + (t ? 0 : 1), 4, 2, PAL.kiraScarfDark);
  p.px(tx - 8, ty + 3 + (t ? -1 : 1), PAL.kiraTrim);

  const handB = limb(shB, pose.aB, 2, PAL.kiraSuitDark, PAL.kiraSuitDark);
  glove(handB, true);

  const footB = limb(hipB, pose.lB, 2, PAL.kiraSuitDark, PAL.kiraSuitDark);
  tabi(footB, true);

  // Kalça ve mor kuşak
  p.rect(tx + 1, ty + 9, 6, 2, PAL.kiraSuit);
  p.rect(tx, ty + 8, 7, 1, PAL.kiraTrim);
  p.px(tx + 5, ty + 9, PAL.kiraTrimDark);

  const footF = limb(hipF, pose.lF, 2, PAL.kiraSuit, PAL.kiraSuitLight);
  p.px(footF.kx, footF.ky, PAL.kiraTrim);
  tabi(footF, false);

  // Çevik siyah-mor zırhlı yelek + çapraz mor şerit
  p.rect(tx + 1, ty, 6, 8, PAL.kiraSuit);
  p.rect(tx + 1, ty, 6, 1, PAL.kiraSuitLight);
  p.line(tx + 1, ty + 1, tx + 6, ty + 7, PAL.kiraTrim, 1);
  p.rect(tx, ty, 2, 3, PAL.kiraSuitLight);
  p.rect(tx + 5, ty, 2, 3, PAL.kiraSuitLight);

  // Kafa + yüksek maske + gümüş-mor at kuyruğu
  p.rect(hx - 3, hy, 4, 2, PAL.kiraHair);
  p.rect(hx - 5, hy + 1 + (t ? 0 : 1), 3, 3, PAL.kiraHairShade);
  p.rect(hx + 1, hy, 7, 8, PAL.skin);
  // Saç perçemi
  p.rect(hx, hy - 1, 8, 3, PAL.kiraHair);
  p.rect(hx, hy + 1, 2, 4, PAL.kiraHairShade);
  p.px(hx + 7, hy + 1, PAL.kiraHair);
  // Yüz maskesi (alt yarı kapalı)
  p.rect(hx + 1, hy + 5, 7, 3, PAL.kiraSuit);
  p.rect(hx + 1, hy + 5, 7, 1, PAL.kiraScarf);
  // Parlayan keskin göz
  p.rect(hx + 5, hy + 3, 2, 1, PAL.kiraEye);
  p.px(hx + 6, hy + 3, PAL.white);

  const handF = limb(shF, pose.aF, 2, PAL.kiraSuitLight, PAL.kiraSuit);
  glove(handF, false);
}

// ---------------------------------------------------------------------------
// 3) TITAN (Ağır Dövüşçü — geniş zırhlı gövde, turuncu/çelik omuzluklar, ağır eldivenler)
// ---------------------------------------------------------------------------
function drawTitan(p, pose) {
  const by = pose.by || 0;
  const lean = pose.lean || 0;
  const tx = 7 + lean; // Rook'tan 2px daha geniş gövde (10px)
  const ty = 11 + by;
  const hx = tx + 1 + (pose.hx || 0);
  const hy = 3 + by + (pose.hy || 0);

  const shF = { x: tx + 7, y: ty + 2 };
  const shB = { x: tx + 2, y: ty + 2 };
  const hipF = { x: 12 + Math.round(lean / 2) + 2, y: 21 + by };
  const hipB = { x: 12 + Math.round(lean / 2) - 2, y: 21 + by };

  const limb = (origin, seg, thick, cUpper, cLower) => {
    const kx = origin.x + seg[0][0];
    const ky = origin.y + seg[0][1];
    const ex = origin.x + seg[1][0];
    const ey = origin.y + seg[1][1];
    p.line(origin.x, origin.y, kx, ky, cUpper, thick);
    p.line(kx, ky, ex, ey, cLower, thick);
    return { x: ex, y: ey, kx, ky };
  };

  const greave = (foot, shade) => {
    p.rect(foot.x - 2, foot.y - 1, 5, 2, shade ? PAL.titanSteelDeep : PAL.titanSteelDark);
    p.rect(foot.x - 1, foot.y - 1, 4, 1, shade ? PAL.titanOrangeDark : PAL.titanOrange);
  };

  const gauntlet = (hand, shade) => {
    p.rect(hand.x - 2, hand.y - 2, 4, 4, shade ? PAL.titanOrangeDark : PAL.titanOrange);
    p.rect(hand.x - 2, hand.y - 2, 4, 1, shade ? PAL.titanSteel : PAL.titanOrangeLight);
  };

  // Arka kol ve ağır eldiven
  const handB = limb(shB, pose.aB, 3, PAL.titanSteelDark, PAL.titanSteelDeep);
  gauntlet(handB, true);

  // Arka bacak
  const footB = limb(hipB, pose.lB, 3, PAL.titanSteelDeep, PAL.titanSteelDeep);
  greave(footB, true);

  // Zırhlı kemer ve kalça plakası
  p.rect(tx, ty + 9, 10, 3, PAL.titanSteelDark);
  p.rect(tx, ty + 8, 10, 2, PAL.titanOrangeDark);
  p.rect(tx + 4, ty + 8, 3, 2, PAL.gold);

  // Ön bacak + dizlik
  const footF = limb(hipF, pose.lF, 3, PAL.titanSteel, PAL.titanSteelDark);
  p.rect(footF.kx - 1, footF.ky - 1, 3, 2, PAL.titanOrange);
  greave(footF, false);

  // Geniş çelik/turuncu göğüs zırhı + çekirdek
  p.rect(tx, ty, 10, 9, PAL.titanSteel);
  p.rect(tx, ty, 10, 2, PAL.titanSteelLight);
  p.rect(tx + 1, ty + 2, 8, 5, PAL.titanOrange);
  p.rect(tx + 1, ty + 2, 8, 1, PAL.titanOrangeLight);
  p.rect(tx + 4, ty + 3, 3, 3, PAL.titanSteelDeep);
  p.px(tx + 5, ty + 4, PAL.titanVisor);
  // Arka omuzluk
  p.rect(tx - 2, ty - 1, 4, 4, PAL.titanOrangeDark);

  // Çelik çene zırhlı miğfer + vizör
  p.rect(hx, hy, 8, 8, PAL.titanSteel);
  p.rect(hx, hy, 8, 2, PAL.titanSteelLight);
  p.rect(hx + 1, hy - 1, 5, 2, PAL.titanOrange); // tepe ibiği
  p.rect(hx + 3, hy + 3, 5, 2, PAL.titanSteelDeep);
  p.rect(hx + 4, hy + 3, 4, 1, PAL.titanVisor);
  p.px(hx + 7, hy + 3, PAL.white);
  p.rect(hx + 2, hy + 5, 6, 3, PAL.titanSteelDark);
  p.px(hx + 4, hy + 6, PAL.titanSteelDeep);
  p.px(hx + 6, hy + 6, PAL.titanSteelDeep);

  // Ön omuzluk + ön kol + dev eldiven
  p.rect(tx + 6, ty - 1, 5, 4, PAL.titanOrange);
  p.rect(tx + 6, ty - 1, 5, 1, PAL.titanOrangeLight);
  const handF = limb(shF, pose.aF, 3, PAL.titanSteelLight, PAL.titanSteel);
  gauntlet(handF, false);
}

// --------------------------- Ortak Keyframe Pozları ---------------------------

export const POSES = {
  idle0: { by: 0, aF: [[2, 4], [5, 2]], aB: [[1, 4], [4, 1]], lF: [[1, 5], [2, 10]], lB: [[-1, 5], [-2, 10]], tail: 0 },
  idle1: { by: 1, aF: [[2, 4], [5, 3]], aB: [[1, 4], [4, 2]], lF: [[2, 4], [2, 9]], lB: [[-1, 4], [-2, 9]], tail: 1 },

  run0: { by: 0, lean: 1, aF: [[-2, 3], [-1, 6]], aB: [[3, 3], [5, 1]], lF: [[3, 4], [6, 9]], lB: [[-2, 4], [-5, 8]], tail: 1 },
  run1: { by: -1, lean: 1, aF: [[0, 4], [2, 6]], aB: [[1, 4], [2, 6]], lF: [[2, 5], [0, 11]], lB: [[1, 3], [-2, 6]], tail: 0 },
  run2: { by: 0, lean: 1, aF: [[3, 3], [5, 1]], aB: [[-2, 3], [-1, 6]], lF: [[-2, 4], [-5, 8]], lB: [[3, 4], [6, 9]], tail: 1 },
  run3: { by: -1, lean: 1, aF: [[1, 4], [2, 6]], aB: [[0, 4], [2, 6]], lF: [[1, 3], [-2, 6]], lB: [[2, 5], [0, 11]], tail: 0 },

  jump: { by: -1, aF: [[2, -3], [3, -6]], aB: [[-2, 2], [-4, 4]], lF: [[3, 3], [2, 8]], lB: [[-1, 4], [-3, 8]], tail: 0 },
  fall: { by: 0, aF: [[3, 1], [6, -1]], aB: [[-3, 1], [-6, 0]], lF: [[2, 5], [3, 10]], lB: [[-2, 5], [-3, 9]], tail: 1 },
  airdash: { by: 2, lean: 3, hx: 1, hy: 1, aF: [[4, 0], [8, 0]], aB: [[-3, 1], [-6, 2]], lF: [[-2, 2], [-6, 4]], lB: [[-3, 3], [-7, 5]], tail: 1 },

  tuck: { by: 7, lean: 1, hx: 1, hy: 1, aF: [[3, 3], [5, 5]], aB: [[2, 3], [4, 5]], lF: [[4, -3], [3, 2]], lB: [[3, -2], [1, 3]], tail: 1 },
  land: { by: 2, aF: [[2, 4], [4, 6]], aB: [[1, 4], [3, 6]], lF: [[3, 4], [3, 8]], lB: [[-2, 4], [-3, 8]], tail: 0 },

  crouch0: { by: 8, lean: 2, hx: 1, hy: 3, aF: [[3, 2], [6, 1]], aB: [[2, 3], [5, 2]], lF: [[4, -3], [5, 2]], lB: [[-1, -2], [-3, 2]], tail: 0 },
  crouch1: { by: 8, lean: 2, hx: 1, hy: 3, aF: [[3, 2], [6, 2]], aB: [[2, 3], [5, 3]], lF: [[4, -3], [5, 2]], lB: [[-1, -2], [-3, 2]], tail: 1 },

  guard: { by: 1, lean: 1, aF: [[2, 3], [6, 0]], aB: [[2, 4], [5, 2]], lF: [[3, 4], [5, 9]], lB: [[-2, 4], [-4, 9]], tail: 0 },
  punch: { by: 1, lean: 2, aF: [[4, 0], [7, 0]], aB: [[0, 4], [2, 1]], lF: [[3, 4], [5, 9]], lB: [[-3, 4], [-5, 9]], tail: 1 },
  cross: { by: 1, lean: 2, aF: [[1, 4], [3, 2]], aB: [[4, 0], [8, 0]], lF: [[3, 4], [5, 9]], lB: [[-3, 4], [-5, 9]], tail: 0 },
  kick: { by: 0, lean: -1, hx: -1, aF: [[-2, 2], [-4, 4]], aB: [[-2, 3], [-3, 6]], lF: [[5, -2], [9, -3]], lB: [[0, 5], [-1, 10]], tail: 1 },
  uppercut: { by: 0, lean: 1, hy: -1, aF: [[2, -3], [3, -9]], aB: [[1, 4], [3, 2]], lF: [[2, 4], [3, 9]], lB: [[-2, 5], [-4, 10]], tail: 1 },
  flykick: { by: -1, lean: -1, aF: [[-2, -2], [-4, -4]], aB: [[-3, 1], [-5, -1]], lF: [[5, 3], [9, 6]], lB: [[1, 2], [-2, 5]], tail: 1 },
  slam: { by: 2, lean: 1, hy: 1, aF: [[2, 4], [3, 8]], aB: [[1, 4], [2, 8]], lF: [[3, -1], [3, 4]], lB: [[2, 0], [0, 4]], tail: 0 },
  throw: { by: 1, lean: 2, aF: [[4, -1], [8, -2]], aB: [[0, 4], [1, 6]], lF: [[3, 4], [5, 9]], lB: [[-3, 4], [-5, 9]], tail: 1 },
  hurt: { by: 1, lean: -1, hx: -1, aF: [[-2, 2], [-4, -1]], aB: [[-3, 1], [-5, -2]], lF: [[2, 5], [3, 9]], lB: [[-1, 5], [-1, 9]], tail: 1 },

  // Yetenek Ağacı özel vuruş pozları
  dashpunch: { by: 2, lean: 3, hx: 1, aF: [[5, 0], [9, 0]], aB: [[-2, 2], [-4, 4]], lF: [[4, 3], [7, 8]], lB: [[-4, 3], [-8, 6]], tail: 1 },
  sweep: { by: 8, lean: 1, hx: 1, hy: 3, aF: [[2, 2], [0, 5]], aB: [[-2, 2], [-4, 5]], lF: [[5, 0], [10, 1]], lB: [[-1, -2], [-3, 2]], tail: 1 },
  sweep2: { by: 8, lean: 1, hx: 1, hy: 3, aF: [[2, 2], [4, 5]], aB: [[-2, 2], [-1, 5]], lF: [[1, -2], [3, 2]], lB: [[-5, 0], [-10, 1]], tail: 0 },
  rising: { by: -3, lean: 1, hy: -1, aF: [[1, -4], [2, -10]], aB: [[-2, 2], [-3, 5]], lF: [[3, 2], [4, 7]], lB: [[-2, 4], [-3, 8]], tail: 1 },
  hammer0: { by: 0, lean: -1, hy: -1, aF: [[1, -4], [0, -9]], aB: [[0, -4], [-1, -9]], lF: [[3, 4], [4, 9]], lB: [[-2, 4], [-4, 9]], tail: 0 },
  hammer1: { by: 3, lean: 2, hx: 1, hy: 1, aF: [[4, 2], [8, 6]], aB: [[3, 2], [7, 6]], lF: [[4, 3], [5, 7]], lB: [[-3, 3], [-5, 7]], tail: 1 },
  power: { by: -1, aF: [[3, -2], [6, -5]], aB: [[-3, -2], [-6, -5]], lF: [[3, 4], [5, 9]], lB: [[-3, 4], [-5, 9]], tail: 1 },
};

const DRAWERS = {
  rook: drawRook,
  kira: drawKira,
  titan: drawTitan,
};

/** Ön omuz (sprite içi piksel): çizim fonksiyonlarındaki shF ile aynı formül. */
const SHOULDER_F = {
  rook: (pose) => ({ x: 8 + (pose.lean || 0) + 5, y: 12 + (pose.by || 0) + 1 }),
  kira: (pose) => ({ x: 8 + (pose.lean || 0) + 5, y: 12 + (pose.by || 0) + 1 }),
  titan: (pose) => ({ x: 7 + (pose.lean || 0) + 7, y: 11 + (pose.by || 0) + 2 }),
};

/**
 * Sprite karesinin ÖN eli (silahı tutan el), sprite çapasına göre piksel ofseti { dx, dy }
 * (dx: bakılan yöne doğru +, dy: ayak hizasına göre, yukarı −). Kare adı 'rook_run2' veya
 * kostümlü 'rook~night_run2' olabilir. Takla kareleri gibi pozu olmayan karelerde null.
 */
export function playerHandOffset(frameName) {
  if (!frameName) return null;
  const us = frameName.lastIndexOf('_');
  if (us < 0) return null;
  const charId = frameName.slice(0, us).split('~')[0];
  const pose = POSES[frameName.slice(us + 1)];
  const sh = SHOULDER_F[charId];
  if (!pose || !sh || !pose.aF) return null;
  const s = sh(pose);
  return { dx: s.x + pose.aF[1][0] - PLAYER_ANCHOR_X, dy: s.y + pose.aF[1][1] - PLAYER_ANCHOR_Y };
}

/** 3 karakterin tüm sprite ve takla karelerini üretir. */
export function buildPlayerSprites() {
  const out = {};
  for (const [charId, drawFn] of Object.entries(DRAWERS)) {
    for (const [name, pose] of Object.entries(POSES)) {
      out[`${charId}_${name}`] = buildSprite(PLAYER_SPRITE_W, PLAYER_SPRITE_H, (p) => drawFn(p, pose), {
        ox: PLAYER_ANCHOR_X,
        oy: PLAYER_ANCHOR_Y,
      });
    }
    const pad = makeCanvas(32, 32);
    pad.getContext('2d').drawImage(out[`${charId}_tuck`].img, 4, 0);
    for (let i = 0; i < FLIP_FRAMES; i++) {
      const rotated =
        i % 2 === 0
          ? rotateCanvas(pad, i / 2, 17, 20)
          : rotateCanvasAngle(pad, (i * Math.PI) / 4, 17.5, 20.5);
      out[`${charId}_flip${i}`] = spriteFromCanvas(rotated, 16, 31);
    }
  }
  return out;
}

/** Verilen karakter kimliği için animasyon tablosu üretir. */
export function makePlayerAnims(charId = 'rook', skin = null) {
  const pf = DRAWERS[charId] ? charId : 'rook';
  const sk = skin || pf;   // kostüm önekli sprite adı (ör. 'rook~night')
  return {
    idle: { frames: [`${sk}_idle0`, `${sk}_idle1`], fps: 2.5, loop: true },
    run: { frames: [`${sk}_run0`, `${sk}_run1`, `${sk}_run2`, `${sk}_run3`], fps: 11, loop: true },
    jump: { frames: [`${sk}_jump`], fps: 1, loop: true },
    fall: { frames: [`${sk}_fall`], fps: 1, loop: true },
    airdash: { frames: [`${sk}_airdash`], fps: 1, loop: true },
    flip: {
      frames: [
        `${sk}_tuck`, `${sk}_flip1`, `${sk}_flip2`, `${sk}_flip3`,
        `${sk}_flip4`, `${sk}_flip5`, `${sk}_flip6`, `${sk}_flip7`, `${sk}_tuck`,
      ],
      durations: [0.04, ...Array(FLIP_FRAMES - 1).fill(FLIP_FRAME_TIME), 0.05],
      loop: false,
    },
    land: { frames: [`${sk}_land`], fps: 1, loop: true },
    crouch: { frames: [`${sk}_crouch0`, `${sk}_crouch1`], fps: 2, loop: true },
    jab: { frames: [`${sk}_guard`, `${sk}_punch`, `${sk}_guard`], durations: [0.04, 0.1, 0.08], loop: false },
    cross: { frames: [`${sk}_guard`, `${sk}_cross`, `${sk}_guard`], durations: [0.05, 0.12, 0.09], loop: false },
    kick: { frames: [`${sk}_guard`, `${sk}_kick`, `${sk}_kick`, `${sk}_guard`], durations: [0.08, 0.12, 0.12, 0.1], loop: false },
    uppercut: { frames: [`${sk}_land`, `${sk}_uppercut`, `${sk}_uppercut`], durations: [0.06, 0.14, 0.16], loop: false },
    flykick: { frames: [`${sk}_flykick`], fps: 1, loop: true },
    slam: { frames: [`${sk}_tuck`, `${sk}_slam`], durations: [0.1, 1], loop: false },
    slamland: { frames: [`${sk}_land`], fps: 1, loop: true },
    throw: { frames: [`${sk}_throw`, `${sk}_guard`], durations: [0.1, 0.1], loop: false },
    hurt: { frames: [`${sk}_hurt`], fps: 1, loop: true },
    // Yetenek Ağacı
    dashpunch: { frames: [`${sk}_guard`, `${sk}_dashpunch`, `${sk}_dashpunch`, `${sk}_guard`], durations: [0.03, 0.18, 0.08, 0.1], loop: false },
    sweep: { frames: [`${sk}_crouch0`, `${sk}_sweep`, `${sk}_sweep2`, `${sk}_crouch0`], durations: [0.05, 0.08, 0.09, 0.12], loop: false },
    finisher: FINISHER_FRAMES[pf](sk),
    flurry: { frames: [`${sk}_punch`, `${sk}_cross`], fps: 16, loop: true },
    ultiPower: { frames: [`${sk}_power`, `${sk}_guard`], fps: 10, loop: true },
    ultiStomp: { frames: [`${sk}_hammer1`], fps: 1, loop: true },
  };
}

const FINISHER_FRAMES = {
  rook: (pf) => ({ frames: [`${pf}_land`, `${pf}_rising`, `${pf}_rising`, `${pf}_fall`], durations: [0.07, 0.14, 0.15, 0.14], loop: false }),
  kira: (pf) => ({ frames: [`${pf}_guard`, `${pf}_dashpunch`, `${pf}_cross`], durations: [0.03, 0.15, 0.16], loop: false }),
  titan: (pf) => ({ frames: [`${pf}_hammer0`, `${pf}_hammer1`, `${pf}_hammer1`, `${pf}_guard`], durations: [0.17, 0.14, 0.13, 0.12], loop: false }),
};

export const PLAYER_ANIMS = makePlayerAnims('rook');
