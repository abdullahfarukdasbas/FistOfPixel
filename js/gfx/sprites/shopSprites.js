// FAZ 4 — Dükkan tezgahı, satıcı NPC, bölüm çıkış kapısı ve dükkan menüsü ikonları.
// Tümü Pen (fillRect tabanlı) yardımcılarıyla prosedürel çizilir; karakterlere otomatik dış hat eklenir.

import { PAL } from '../Palette.js';
import { buildSprite } from '../SpriteFactory.js';

// ----------------------------- Tezgah -----------------------------

/**
 * 56×58 pazar tezgahı: çizgili tente, iki direk, ürün rafı (fıçı, iksir, bıçaklar), tabela.
 * Satıcı tezgahın arkasında ayrı sprite olarak çizilir.
 * F5: tente 14 px yukarı alındı (STALL_LIFT) — eskiden tentenin alt kenarı satıcının başını tamamen örtüyordu.
 */
const STALL_LIFT = 14;
function drawStall(p, castle) {
  const pole = castle ? PAL.ironDark : PAL.woodDark;
  const poleLight = castle ? PAL.ironLight : PAL.woodLight;
  // Direkler
  p.rect(3, 8, 3, 36 + STALL_LIFT, pole);
  p.rect(3, 8, 1, 36 + STALL_LIFT, poleLight);
  p.rect(50, 8, 3, 36 + STALL_LIFT, pole);
  p.rect(50, 8, 1, 36 + STALL_LIFT, poleLight);
  drawAwning(p);
  drawCounter(p, STALL_LIFT);
}

function drawAwning(p) {
  // Tente (çizgili, dalgalı alt kenar)
  for (let i = 0; i < 7; i++) {
    const col = i % 2 === 0 ? PAL.awning : PAL.awningLight;
    const shade = i % 2 === 0 ? PAL.bandanaShade : PAL.shirtShade;
    p.rect(i * 8, 2, 8, 9, col);
    p.rect(i * 8, 9, 8, 2, shade);
    // Dalgalı uç
    p.rect(i * 8 + 1, 11, 6, 2, col);
    p.rect(i * 8 + 2, 13, 4, 1, shade);
  }
  p.rect(0, 0, 56, 2, PAL.woodDark);
  p.rect(0, 0, 56, 1, PAL.woodLight);
}

/** Tezgah gövdesi + ürünler + tabela; dy kadar aşağı kaydırılmış (tente direklerle yukarıda kalır). */
function drawCounter(p0, dy) {
  const p = {
    rect: (x, y, w, h, c) => p0.rect(x, y + dy, w, h, c),
    px: (x, y, c) => p0.px(x, y + dy, c),
    circle: (x, y, rad, c) => p0.circle(x, y + dy, rad, c),
  };
  // Tezgah gövdesi
  p.rect(6, 30, 44, 14, PAL.wood);
  p.rect(6, 30, 44, 2, PAL.woodLight);
  p.rect(6, 42, 44, 2, PAL.woodDark);
  for (const x of [17, 28, 39]) p.rect(x, 32, 1, 10, PAL.woodDark);
  // Kumaş örtü
  p.rect(6, 29, 44, 3, PAL.cloth);
  for (let i = 0; i < 11; i++) p.rect(7 + i * 4, 32, 2, 2, PAL.clothDark);
  // Tezgah üstü ürünler: iksir şişeleri, bıçaklar, altın kesesi
  // İksir 1 (kırmızı)
  p.rect(10, 22, 4, 6, PAL.bandana);
  p.rect(11, 20, 2, 2, PAL.metal);
  p.px(10, 23, '#ff8a8a');
  // İksir 2 (yeşil)
  p.rect(16, 23, 4, 5, PAL.grass);
  p.rect(17, 21, 2, 2, PAL.metal);
  p.px(16, 24, PAL.grassLight);
  // Bıçak demeti
  for (let i = 0; i < 3; i++) {
    p.rect(36 + i * 3, 21, 1, 6, PAL.metalLight);
    p.rect(36 + i * 3, 27, 1, 2, PAL.woodDark);
  }
  // Altın kesesi
  p.rect(43, 24, 6, 5, PAL.goldDark);
  p.rect(44, 23, 4, 1, PAL.gold);
  p.rect(44, 25, 2, 2, PAL.gold);
  // Tabela (altın para ikonu)
  p.rect(22, 34, 12, 7, PAL.woodDeep);
  p.circle(28, 37, 2, PAL.gold);
  p.px(28, 37, PAL.goldDark);
}

// ----------------------------- Satıcı -----------------------------

/** 20×30 yaşlı satıcı: sivri şapka, sakal, mor cüppe. f: 0 bekleme, 1 nefes, 2 el sallama */
function drawMerchant(p, f) {
  const bob = f === 1 ? 1 : 0;
  // Cüppe gövde
  p.rect(4, 14 + bob, 12, 16 - bob, PAL.robe);
  p.rect(4, 14 + bob, 3, 16 - bob, PAL.robeShade);
  p.rect(13, 14 + bob, 3, 16 - bob, PAL.robeShade);
  p.rect(5, 28, 10, 2, PAL.robeShade);
  // Kemer
  p.rect(4, 21 + bob, 12, 2, PAL.belt);
  p.rect(9, 21 + bob, 2, 2, PAL.gold);
  // Baş
  p.rect(6, 7 + bob, 8, 7, PAL.skin);
  p.rect(12, 7 + bob, 2, 7, PAL.skinShade);
  p.px(8, 9 + bob, PAL.eye);
  p.px(11, 9 + bob, PAL.eye);
  // Sakal
  p.rect(6, 11 + bob, 8, 5, PAL.beard);
  p.rect(7, 16 + bob, 6, 3, PAL.beard);
  p.rect(8, 19 + bob, 4, 1, PAL.beardShade);
  p.rect(12, 11 + bob, 2, 6, PAL.beardShade);
  p.rect(8, 12 + bob, 4, 1, PAL.skinDark);
  // Burun
  p.px(9, 10 + bob, PAL.skinShade);
  // Sivri şapka
  p.rect(4, 6 + bob, 12, 2, PAL.robeShade);
  p.triUp(6, -1 + bob, 8, 7, PAL.robe);
  p.rect(6, 4 + bob, 8, 2, PAL.robe);
  p.px(12, 1 + bob, PAL.gold);
  p.rect(5, 6 + bob, 10, 1, PAL.gold);
  // Kollar
  if (f === 2) {
    // El sallama: sağ kol yukarıda
    p.rect(16, 9, 3, 6, PAL.robe);
    p.rect(16, 7, 3, 2, PAL.skin);
    p.rect(1, 16, 3, 7, PAL.robe);
    p.rect(1, 23, 3, 2, PAL.skin);
  } else {
    p.rect(1, 16 + bob, 3, 7, PAL.robe);
    p.rect(16, 16 + bob, 3, 7, PAL.robeShade);
    p.rect(1, 23 + bob, 3, 2, PAL.skin);
    p.rect(16, 23 + bob, 3, 2, PAL.skinShade);
  }
}

// ----------------------------- Çıkış kapısı -----------------------------

/** 28×48 kemerli ahşap kapı + taş çerçeve. open: aralık (karanlık iç + ışık şeridi). */
function drawDoor(p, open, castle) {
  const fr = castle ? PAL.cStone : PAL.stone;
  const frL = castle ? PAL.cStoneLight : PAL.stoneLight;
  const frD = castle ? PAL.cStoneDark : PAL.stoneDark;
  // Taş çerçeve
  p.rect(0, 8, 28, 40, fr);
  p.rect(4, 2, 20, 8, fr);
  p.rect(2, 4, 24, 6, fr);
  p.rect(0, 8, 2, 40, frL);
  p.rect(26, 8, 2, 40, frD);
  p.rect(4, 2, 20, 1, frL);
  // Kilit taşı
  p.rect(11, 0, 6, 5, frL);
  p.rect(12, 1, 4, 3, PAL.gold);
  for (const y of [16, 26, 36]) {
    p.rect(0, y, 3, 1, frD);
    p.rect(25, y, 3, 1, frD);
  }
  // Kemer açıklığı
  p.rect(4, 10, 20, 38, PAL.doorDark);
  p.rect(6, 7, 16, 3, PAL.doorDark);
  p.rect(8, 5, 12, 2, PAL.doorDark);
  if (open) {
    // Aralık kapı: sol kanat dar, içeriden sıcak ışık
    p.rect(14, 8, 10, 40, '#ffd27a');
    p.rect(16, 8, 8, 40, '#ffe8a8');
    p.rect(4, 10, 8, 38, PAL.doorWood);
    p.rect(4, 10, 2, 38, PAL.doorWoodLight);
    p.rect(10, 10, 2, 38, PAL.doorWoodDark);
    p.rect(4, 18, 8, 2, PAL.ironDark);
    p.rect(4, 38, 8, 2, PAL.ironDark);
    return;
  }
  // Kapalı kanatlar: dikey tahtalar, demir bantlar, halka tokmak
  p.rect(5, 9, 18, 39, PAL.doorWood);
  p.rect(7, 6, 14, 3, PAL.doorWood);
  for (const x of [9, 13, 17]) p.rect(x, 8, 1, 40, PAL.doorWoodDark);
  p.rect(5, 9, 1, 39, PAL.doorWoodLight);
  p.rect(13, 6, 1, 42, PAL.doorDark);
  for (const y of [14, 36]) {
    p.rect(5, y, 18, 3, PAL.ironDark);
    p.rect(5, y, 18, 1, PAL.ironLight);
    p.px(7, y + 1, PAL.ironLight);
    p.px(20, y + 1, PAL.ironLight);
  }
  p.rect(15, 26, 3, 3, PAL.gold);
  p.px(16, 27, PAL.goldDark);
  p.rect(10, 26, 3, 3, PAL.gold);
  p.px(11, 27, PAL.goldDark);
}

// ----------------------------- Menü ikonları (12×12) -----------------------------

/** Kritik vuruş ikonu: sarı patlama yıldızı + kırmızı merkez. */
function drawCritIcon(p) {
  p.rect(5, 0, 2, 12, PAL.yellow);
  p.rect(0, 5, 12, 2, PAL.yellow);
  for (let i = 0; i < 4; i++) {
    p.px(2 + i, 2 + i, PAL.gold);
    p.px(9 - i, 2 + i, PAL.gold);
    p.px(2 + i, 9 - i, PAL.gold);
    p.px(9 - i, 9 - i, PAL.gold);
  }
  p.rect(4, 4, 4, 4, PAL.bandana);
  p.rect(5, 5, 2, 2, PAL.white);
}

function drawHeart(p) {
  p.rect(1, 2, 4, 4, PAL.bandana);
  p.rect(7, 2, 4, 4, PAL.bandana);
  p.rect(0, 3, 12, 3, PAL.bandana);
  p.rect(1, 6, 10, 2, PAL.bandana);
  p.rect(3, 8, 6, 1, PAL.bandana);
  p.rect(4, 9, 4, 1, PAL.bandana);
  p.rect(5, 10, 2, 1, PAL.bandana);
  p.rect(8, 5, 3, 3, PAL.bandanaShade);
  p.rect(2, 3, 2, 1, '#ff9aa0');
  p.px(2, 4, '#ff9aa0');
  // Artı işareti
  p.rect(5, 3, 2, 5, PAL.white);
  p.rect(4, 4, 4, 3, PAL.white);
  p.rect(5, 4, 2, 3, PAL.white);
}

function drawFist(p) {
  // Yumruk: dört parmak boğumu + başparmak + bilek sargısı
  p.rect(2, 2, 8, 6, PAL.skin);
  for (let i = 0; i < 4; i++) {
    p.rect(2 + i * 2, 1, 2, 2, PAL.skin);
    p.px(3 + i * 2, 3, PAL.skinShade);
  }
  p.rect(2, 7, 8, 1, PAL.skinShade);
  p.rect(0, 4, 3, 3, PAL.skin);
  p.rect(0, 6, 3, 1, PAL.skinShade);
  p.rect(3, 8, 6, 3, PAL.bandana);
  p.rect(3, 8, 6, 1, '#ff7a80');
  p.rect(3, 10, 6, 1, PAL.bandanaShade);
  // Darbe çizgileri
  p.px(11, 1, PAL.yellow);
  p.px(11, 4, PAL.yellow);
  p.px(10, 0, PAL.yellow);
}

function drawGunIcon(p) {
  // Nişangah + mermi
  p.rect(1, 5, 10, 2, PAL.metal);
  p.rect(5, 1, 2, 10, PAL.metal);
  p.rect(3, 3, 6, 6, PAL.metalDark);
  p.rect(4, 4, 4, 4, PAL.metalDeep);
  p.rect(5, 5, 2, 2, PAL.bandana);
  p.px(1, 5, PAL.metalLight);
  p.px(5, 1, PAL.metalLight);
}

function drawPotion(p) {
  p.rect(4, 0, 4, 2, PAL.woodLight);
  p.rect(4, 2, 4, 2, PAL.metal);
  p.rect(2, 4, 8, 7, PAL.bandana);
  p.rect(1, 5, 10, 5, PAL.bandana);
  p.rect(2, 11, 8, 1, PAL.bandanaShade);
  p.rect(8, 5, 2, 5, PAL.bandanaShade);
  p.rect(2, 5, 2, 2, '#ff9aa0');
  p.rect(3, 8, 5, 1, '#ff7a80');
}

export function buildShopSprites() {
  const out = {
    shop_stall: buildSprite(56, 44 + STALL_LIFT, (p) => drawStall(p, false)),
    shop_stallCastle: buildSprite(56, 44 + STALL_LIFT, (p) => drawStall(p, true)),
    door_closed: buildSprite(28, 48, (p) => drawDoor(p, false, false)),
    door_open: buildSprite(28, 48, (p) => drawDoor(p, true, false)),
    door_closedCastle: buildSprite(28, 48, (p) => drawDoor(p, false, true)),
    door_openCastle: buildSprite(28, 48, (p) => drawDoor(p, true, true)),
    icon_heart: buildSprite(12, 12, drawHeart),
    icon_fist: buildSprite(12, 12, drawFist),
    icon_gun: buildSprite(12, 12, drawGunIcon),
    icon_crit: buildSprite(12, 12, drawCritIcon),
    icon_potion: buildSprite(12, 12, drawPotion),
  };
  for (let f = 0; f < 3; f++) out[`merchant${f}`] = buildSprite(20, 30, (p) => drawMerchant(p, f));
  return out;
}
