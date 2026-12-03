// Efekt sprite'ları: vuruş kıvılcımları, ağır vuruş patlaması, toz bulutu,
// namlu alevi ve hasar sayıları için 3 renkte piksel rakamlar.

import { PAL } from '../Palette.js';
import { buildSprite, makeCanvas, outlineCanvas, Sprite, tintCanvas } from '../SpriteFactory.js';

// 4×6 rakam glifleri (satır başına 4 bit) — hasar sayıları için okunaklı, kalın
const DIGITS = [
  [0b0110, 0b1001, 0b1001, 0b1001, 0b1001, 0b0110],
  [0b0010, 0b0110, 0b0010, 0b0010, 0b0010, 0b0111],
  [0b0110, 0b1001, 0b0001, 0b0110, 0b1000, 0b1111],
  [0b1110, 0b0001, 0b0110, 0b0001, 0b0001, 0b1110],
  [0b1001, 0b1001, 0b1111, 0b0001, 0b0001, 0b0001],
  [0b1111, 0b1000, 0b1110, 0b0001, 0b0001, 0b1110],
  [0b0110, 0b1000, 0b1110, 0b1001, 0b1001, 0b0110],
  [0b1111, 0b0001, 0b0010, 0b0100, 0b0100, 0b0100],
  [0b0110, 0b1001, 0b0110, 0b1001, 0b1001, 0b0110],
  [0b0110, 0b1001, 0b1001, 0b0111, 0b0001, 0b0110],
];

function sparkFrame(p, size, frame, colorA, colorB) {
  // Yıldız patlaması: 0 küçük çekirdek, 1 tam yıldız, 2 dağılan uçlar
  const c = Math.floor(size / 2);
  if (frame === 0) {
    p.rect(c - 1, c - 1, 3, 3, colorA);
    p.px(c, c, PAL.white);
    p.px(c, c - 3, colorB);
    p.px(c, c + 3, colorB);
    p.px(c - 3, c, colorB);
    p.px(c + 3, c, colorB);
  } else if (frame === 1) {
    const r = c;
    p.rect(c, 0, 1, size, colorB);
    p.rect(0, c, size, 1, colorB);
    p.rect(c, 1, 1, size - 2, colorA);
    p.rect(1, c, size - 2, 1, colorA);
    for (let i = 1; i < r - 1; i++) {
      p.px(c - i, c - i, colorA);
      p.px(c + i, c - i, colorA);
      p.px(c - i, c + i, colorA);
      p.px(c + i, c + i, colorA);
    }
    p.rect(c - 1, c - 1, 3, 3, PAL.white);
  } else {
    const r = c;
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      p.px(c + dx * r, c + dy * r, colorB);
      p.px(c + dx * (r - 1), c + dy * (r - 1), colorA);
    }
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      p.px(c + dx * (r - 2), c + dy * (r - 2), colorB);
    }
  }
}

function dustFrame(p, frame) {
  // 10×8 toz bulutçuğu, karelerde büyüyüp seyrelir
  const col = '#e8dcc8';
  const shade = '#b8a890';
  if (frame === 0) {
    p.circle(5, 5, 2, shade);
    p.circle(5, 4, 2, col);
  } else if (frame === 1) {
    p.circle(3, 5, 2, shade);
    p.circle(7, 5, 2, shade);
    p.circle(3, 4, 2, col);
    p.circle(7, 4, 2, col);
    p.circle(5, 3, 2, col);
  } else {
    p.px(1, 4, col);
    p.px(2, 2, shade);
    p.px(8, 3, col);
    p.px(5, 1, shade);
    p.px(7, 6, shade);
    p.px(3, 6, col);
  }
}

function muzzleFrame(p) {
  // 8×6 namlu alevi (sağa)
  p.rect(0, 2, 3, 2, PAL.white);
  p.rect(2, 1, 3, 4, PAL.yellow);
  p.rect(4, 2, 3, 2, PAL.gold);
  p.px(7, 2, PAL.bandana);
  p.px(5, 0, PAL.yellow);
  p.px(5, 5, PAL.yellow);
}

function buildDigit(i) {
  const c = makeCanvas(6, 8);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  const rows = DIGITS[i];
  for (let y = 0; y < 6; y++) {
    for (let x = 0; x < 4; x++) {
      if (rows[y] & (1 << (3 - x))) ctx.fillRect(1 + x, 1 + y, 1, 1);
    }
  }
  return c;
}

export function buildFxSprites() {
  const out = {};
  for (let f = 0; f < 3; f++) {
    out[`spark${f}`] = buildSprite(9, 9, (p) => sparkFrame(p, 9, f, PAL.yellow, PAL.gold), { outline: null });
    out[`sparkBig${f}`] = buildSprite(15, 15, (p) => sparkFrame(p, 15, f, PAL.yellow, PAL.bandana), { outline: null });
    out[`sparkBlock${f}`] = buildSprite(9, 9, (p) => sparkFrame(p, 9, f, '#9ad8ff', '#3b5dc9'), { outline: null });
    out[`dust${f}`] = buildSprite(10, 8, (p) => dustFrame(p, f), { outline: null });
  }
  out.muzzle = buildSprite(8, 6, (p) => muzzleFrame(p), { outline: null });

  // Hasar rakamları: beyaz (normal), sarı (ağır), kırmızı (kritik) + koyu dış hat
  const colors = { white: PAL.white, yellow: PAL.yellow, red: '#ff4d4d' };
  for (let i = 0; i < 10; i++) {
    const base = buildDigit(i);
    for (const [name, col] of Object.entries(colors)) {
      const tinted = tintCanvas(base, col);
      out[`num_${name}_${i}`] = new Sprite(outlineCanvas(tinted, PAL.outline));
    }
  }
  return out;
}
