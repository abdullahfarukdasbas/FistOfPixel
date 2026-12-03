// Objeler, loot, silahlar ve eğitim mankeni — fillRect yardımcılarıyla prosedürel sprite'lar.

import { PAL } from '../Palette.js';
import { buildSprite, makeCanvas, rotateCanvas, rotateCanvasAngle, spriteFromCanvas } from '../SpriteFactory.js';

// ----------------------------- Kırılabilirler -----------------------------

function drawCrate(p, cracked) {
  // 16×16 ahşap sandık
  p.rect(0, 0, 16, 16, PAL.wood);
  p.rect(0, 0, 16, 2, PAL.woodLight);
  p.rect(0, 14, 16, 2, PAL.woodDark);
  p.rect(0, 0, 2, 16, PAL.woodDark);
  p.rect(14, 0, 2, 16, PAL.woodDark);
  p.rect(1, 1, 1, 14, PAL.woodLight);
  // Çapraz destek
  p.line(2, 13, 13, 2, PAL.woodDark, 2);
  p.line(3, 13, 13, 3, PAL.woodLight, 1);
  // Yatay tahta çizgileri
  p.rect(2, 5, 12, 1, PAL.woodDeep);
  p.rect(2, 10, 12, 1, PAL.woodDeep);
  // Köşe çivileri
  for (const [x, y] of [[1, 1], [14, 1], [1, 14], [14, 14]]) p.px(x, y, PAL.nail);
  if (cracked) {
    p.line(9, 0, 7, 5, PAL.woodDeep);
    p.line(7, 5, 10, 9, PAL.woodDeep);
    p.line(10, 9, 8, 15, PAL.woodDeep);
    p.px(3, 7, PAL.woodDeep);
    p.px(4, 8, PAL.woodDeep);
    p.rect(12, 11, 2, 2, PAL.woodDeep);
  }
}

function drawBarrel(p, cracked) {
  // 14×16 fıçı: yuvarlak gövde, metal çemberler
  p.rect(2, 0, 10, 16, PAL.wood);
  p.rect(1, 2, 12, 12, PAL.wood);
  p.rect(0, 4, 14, 8, PAL.wood);
  // Gövde gölgesi ve parlaması
  p.rect(10, 1, 2, 14, PAL.woodDark);
  p.rect(12, 4, 2, 8, PAL.woodDark);
  p.rect(3, 1, 1, 14, PAL.woodLight);
  p.rect(1, 4, 1, 8, PAL.woodLight);
  // Çıta çizgileri
  p.rect(6, 1, 1, 14, PAL.woodDeep);
  // Metal çemberler
  for (const y of [2, 12]) {
    p.rect(1, y, 12, 2, PAL.metalDark);
    p.rect(1, y, 12, 1, PAL.metal);
  }
  p.rect(0, 7, 14, 2, PAL.metalDark);
  p.rect(0, 7, 14, 1, PAL.metal);
  // Kapak
  p.rect(2, 0, 10, 1, PAL.woodLight);
  if (cracked) {
    p.line(4, 3, 5, 6, PAL.woodDeep);
    p.line(9, 9, 8, 12, PAL.woodDeep);
    p.px(10, 5, PAL.woodDeep);
    p.rect(2, 10, 2, 1, PAL.woodDeep);
  }
}

function drawPot(p, cracked) {
  // 12×12 seramik çömlek
  const clay = '#c8643c';
  const clayLight = '#e8905a';
  const clayDark = '#8a3a22';
  p.rect(3, 0, 6, 2, clayDark);           // ağız
  p.rect(4, 0, 4, 1, PAL.ink);
  p.rect(4, 2, 4, 1, clay);                // boyun
  p.rect(1, 3, 10, 8, clay);               // gövde
  p.rect(2, 11, 8, 1, clayDark);
  p.rect(0, 5, 12, 4, clay);
  p.rect(9, 3, 2, 8, clayDark);
  p.rect(10, 5, 2, 4, clayDark);
  p.rect(2, 4, 1, 5, clayLight);
  p.px(3, 3, clayLight);
  // Desen bandı
  p.rect(1, 6, 10, 1, PAL.gold);
  p.px(3, 7, PAL.gold);
  p.px(6, 7, PAL.gold);
  p.px(9, 7, PAL.goldDark);
  if (cracked) {
    p.line(5, 3, 6, 6, clayDark);
    p.line(6, 6, 4, 10, PAL.ink);
    p.px(8, 9, PAL.ink);
  }
}

// --------------------------------- Loot ----------------------------------

function drawCoinFrame(p, frame) {
  // 8×8 dönen altın: 0 tam, 1 yarı, 2 kenar, 3 yarı (yansıtılmış)
  if (frame === 0) {
    p.rect(2, 0, 4, 8, PAL.gold);
    p.rect(1, 1, 6, 6, PAL.gold);
    p.rect(0, 2, 8, 4, PAL.gold);
    p.rect(5, 1, 2, 6, PAL.goldDark);
    p.rect(6, 2, 2, 4, PAL.goldDark);
    p.rect(2, 2, 1, 4, '#fff2b0');
    p.rect(3, 2, 2, 4, PAL.yellow);       // ortadaki kabartma
    p.px(3, 3, '#fff2b0');
  } else if (frame === 1 || frame === 3) {
    p.rect(2, 0, 4, 8, PAL.gold);
    p.rect(1, 1, 6, 6, PAL.gold);
    p.rect(frame === 1 ? 4 : 2, 1, 2, 6, PAL.goldDark);
    p.rect(frame === 1 ? 2 : 4, 2, 1, 4, '#fff2b0');
  } else {
    p.rect(3, 0, 2, 8, PAL.goldDark);
    p.rect(3, 1, 1, 6, PAL.gold);
  }
}

function drawApple(p) {
  // 8×8
  p.rect(1, 2, 6, 5, PAL.bandana);
  p.rect(0, 3, 8, 3, PAL.bandana);
  p.rect(2, 7, 4, 1, PAL.bandanaShade);
  p.rect(5, 3, 2, 4, PAL.bandanaShade);
  p.rect(1, 3, 1, 2, '#ff8a8a');
  p.px(2, 2, '#ff8a8a');
  p.rect(3, 1, 2, 1, PAL.bandanaShade);
  p.px(4, 0, PAL.trunk);
  p.rect(5, 0, 2, 1, PAL.grass);
  p.px(6, 1, PAL.grassDark);
}

function drawChicken(p) {
  // 10×8 tavuk budu
  p.rect(1, 1, 6, 5, '#c8783c');
  p.rect(0, 2, 8, 3, '#c8783c');
  p.rect(2, 0, 4, 1, '#c8783c');
  p.rect(5, 1, 2, 5, '#9a5226');
  p.rect(1, 2, 2, 2, '#e8a060');
  p.px(2, 1, '#f0c080');
  // Kemik
  p.rect(7, 4, 2, 1, PAL.white);
  p.rect(8, 3, 2, 1, PAL.white);
  p.rect(8, 5, 2, 1, PAL.white);
  p.px(9, 4, PAL.shirtShade);
}

function drawKnifeIcon(p) {
  // 10×4 bıçak (sağa bakar)
  p.rect(0, 1, 3, 2, PAL.woodDark);       // sap
  p.px(0, 1, PAL.wood);
  p.rect(3, 0, 1, 4, PAL.metalDark);      // balçak
  p.rect(4, 1, 5, 2, PAL.metal);          // ağız
  p.rect(4, 1, 5, 1, PAL.metalLight);
  p.px(9, 1, PAL.metalLight);
}

function drawShuriken(p) {
  // 7×7 dört kollu yıldız
  p.rect(3, 0, 1, 7, PAL.metalDark);
  p.rect(0, 3, 7, 1, PAL.metalDark);
  p.rect(2, 1, 1, 2, PAL.metal);
  p.rect(4, 4, 1, 2, PAL.metal);
  p.rect(4, 2, 2, 1, PAL.metal);
  p.rect(1, 4, 2, 1, PAL.metal);
  p.px(3, 0, PAL.metalLight);
  p.px(6, 3, PAL.metalLight);
  p.rect(2, 2, 3, 3, PAL.metal);
  p.px(3, 3, PAL.ink);
}

function drawBullet(p) {
  // 6×2 mermi + iz
  p.rect(0, 0, 3, 2, '#ffdd88');
  p.rect(3, 0, 3, 2, PAL.gold);
  p.px(5, 0, '#fff2b0');
}

function drawAmmoBox(p) {
  // 9×7 mermi kutusu
  p.rect(0, 2, 9, 5, '#4a6a3a');
  p.rect(0, 2, 9, 1, '#6a8a4a');
  p.rect(0, 6, 9, 1, '#2e4424');
  p.rect(3, 4, 3, 1, PAL.gold);
  // Üstten görünen mermiler
  for (const x of [1, 3, 5, 7]) {
    p.rect(x, 0, 1, 2, PAL.gold);
    p.px(x, 0, '#fff2b0');
  }
}

function drawPistolIcon(p) {
  // 10×7 tabanca
  p.rect(0, 0, 9, 3, PAL.metalDeep);
  p.rect(0, 0, 9, 1, PAL.metalDark);
  p.rect(8, 0, 2, 2, PAL.metalDark);      // namlu ucu
  p.rect(1, 3, 3, 4, PAL.woodDark);       // kabza
  p.px(1, 3, PAL.wood);
  p.rect(4, 3, 2, 1, PAL.metalDeep);      // tetik korkuluğu
  p.px(5, 4, PAL.metalDeep);
}

function drawPlasmaGunIcon(p) {
  // 10×7 plazma topu (mavi enerji bobinli ağır namlu)
  p.rect(0, 1, 9, 4, PAL.metalDeep);
  p.rect(0, 0, 8, 1, PAL.metalDark);
  p.rect(3, 1, 5, 2, '#2ce8f5');
  p.rect(4, 1, 3, 1, PAL.white);
  p.rect(8, 0, 2, 5, PAL.metal);
  p.px(9, 2, '#2ce8f5');
  p.rect(1, 4, 3, 3, '#3a2a4e');
}

function drawPlasmaCell(p) {
  // 7×7 plazma enerji hücresi (nadir cephane)
  p.rect(1, 0, 5, 7, PAL.metalDark);
  p.rect(2, 0, 3, 1, PAL.metalLight);
  p.rect(1, 6, 5, 1, PAL.metalDeep);
  p.rect(2, 2, 3, 3, '#2ce8f5');
  p.px(3, 3, PAL.white);
  p.px(1, 3, '#8b4bb8');
  p.px(5, 3, '#8b4bb8');
}

function drawPlasmaBall(p, alt) {
  // 10×10 parlayan plazma küresi
  p.circle(5, 5, 4, '#8b4bb8');
  p.circle(5, 5, 3, '#2ce8f5');
  p.circle(5, 5, 1, PAL.white);
  if (alt) {
    p.px(1, 2, '#2ce8f5');
    p.px(8, 8, '#2ce8f5');
    p.px(8, 2, PAL.white);
  } else {
    p.px(2, 8, '#2ce8f5');
    p.px(8, 3, '#2ce8f5');
    p.px(2, 2, PAL.white);
  }
}

// ----------------------------- Eğitim mankeni -----------------------------

function drawDummy(p, squash = 0) {
  // 18×26 kum torbası: halat, dikişli çuval, kırmızı-beyaz hedef
  const sack = '#c8a46a';
  const sackLight = '#e6c890';
  const sackDark = '#8e6e3e';
  const top = 3 + squash;
  const h = 23 - squash;
  const wExtra = squash;
  // Halat
  p.rect(8, 0, 2, top, PAL.woodDark);
  p.px(8, 0, PAL.wood);
  // Bağlama
  p.rect(6 - Math.floor(wExtra / 2), top, 6 + wExtra, 2, PAL.woodDark);
  // Gövde
  const bx = 2 - Math.floor(wExtra / 2);
  const bw = 14 + wExtra;
  p.rect(bx + 1, top + 2, bw - 2, h - 2, sack);
  p.rect(bx, top + 4, bw, h - 6, sack);
  p.rect(bx + bw - 3, top + 3, 2, h - 3, sackDark);
  p.rect(bx + 1, top + 4, 1, h - 7, sackLight);
  p.rect(bx + 2, top + h - 1, bw - 4, 1, sackDark);
  // Dikiş çizgisi
  for (let y = top + 4; y < top + h - 2; y += 2) p.px(bx + 3, y, sackDark);
  // Hedef
  const cx = 9;
  const cy = top + Math.round(h / 2);
  p.circle(cx, cy, 4, PAL.white);
  p.circle(cx, cy, 3, PAL.bandana);
  p.circle(cx, cy, 1, PAL.white);
  p.px(cx, cy, PAL.bandana);
  // Yama
  p.rect(bx + bw - 6, top + h - 6, 3, 3, '#a8845a');
  p.px(bx + bw - 6, top + h - 6, sackDark);
}

// ---------------------------------------------------------------------------

export function buildPropSprites() {
  const out = {};
  const S = (w, h, fn, outline = true) => buildSprite(w, h, fn, { outline: outline ? PAL.outline : null });

  // Kırılabilirler sağlam/çatlak (dış hat için 1px pay bırakılır)
  out.crate = S(18, 18, (p) => { p.ctx.translate(1, 1); drawCrate(p, false); });
  out.crate_cracked = S(18, 18, (p) => { p.ctx.translate(1, 1); drawCrate(p, true); });
  out.barrel = S(16, 18, (p) => { p.ctx.translate(1, 1); drawBarrel(p, false); });
  out.barrel_cracked = S(16, 18, (p) => { p.ctx.translate(1, 1); drawBarrel(p, true); });
  out.pot = S(14, 14, (p) => { p.ctx.translate(1, 1); drawPot(p, false); });
  out.pot_cracked = S(14, 14, (p) => { p.ctx.translate(1, 1); drawPot(p, true); });

  // Altın (4 kare)
  for (let i = 0; i < 4; i++) out[`coin${i}`] = S(10, 10, (p) => { p.ctx.translate(1, 1); drawCoinFrame(p, i); });
  out.apple = S(10, 10, (p) => { p.ctx.translate(1, 1); drawApple(p); });
  out.chicken = S(12, 10, (p) => { p.ctx.translate(1, 1); drawChicken(p); });
  out.ammo_box = S(11, 9, (p) => { p.ctx.translate(1, 1); drawAmmoBox(p); });

  // Silahlar / mermiler
  out.knife = S(12, 6, (p) => { p.ctx.translate(1, 1); drawKnifeIcon(p); });
  out.shuriken0 = S(9, 9, (p) => { p.ctx.translate(1, 1); drawShuriken(p); });
  out.shuriken1 = spriteFromCanvas(rotateCanvasAngle(out.shuriken0.img, Math.PI / 4, 4.5, 4.5));
  out.bullet = S(6, 2, (p) => drawBullet(p), false);
  out.pistol = S(12, 9, (p) => { p.ctx.translate(1, 1); drawPistolIcon(p); });
  out.plasma_gun = S(12, 9, (p) => { p.ctx.translate(1, 1); drawPlasmaGunIcon(p); });
  out.plasma_cell = S(9, 9, (p) => { p.ctx.translate(1, 1); drawPlasmaCell(p); });
  out.plasma_ball0 = S(12, 12, (p) => { p.ctx.translate(1, 1); drawPlasmaBall(p, false); });
  out.plasma_ball1 = S(12, 12, (p) => { p.ctx.translate(1, 1); drawPlasmaBall(p, true); });

  // Eğitim mankeni: normal, ezilmiş (vuruş), havada dönen 8 kare
  out.dummy_idle = S(20, 28, (p) => { p.ctx.translate(1, 1); drawDummy(p, 0); });
  out.dummy_hit = S(20, 28, (p) => { p.ctx.translate(1, 1); drawDummy(p, 3); });
  const pad = makeCanvas(32, 32);
  pad.getContext('2d').drawImage(out.dummy_idle.img, 6, 2);
  for (let i = 0; i < 8; i++) {
    const c = i % 2 === 0 ? rotateCanvas(pad, i / 2, 16, 16) : rotateCanvasAngle(pad, (i * Math.PI) / 4, 16, 16);
    out[`dummy_spin${i}`] = spriteFromCanvas(c);
  }
  return out;
}
