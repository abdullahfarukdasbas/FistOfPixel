// 16×16 tile sprite'ları — fillRect ile prosedürel, seed'li RNG ile doku.
// Tile'lar dış hatsız üretilir (yan yana kusursuz döşenmeleri için).

import { PAL } from '../Palette.js';
import { buildSprite } from '../SpriteFactory.js';
import { RNG } from '../../core/MathUtil.js';

export const TILE = 16;

function speckle(p, rng, count, colors, x0 = 0, y0 = 0, w = TILE, h = TILE) {
  for (let i = 0; i < count; i++) {
    p.px(x0 + rng.int(0, w - 1), y0 + rng.int(0, h - 1), rng.pick(colors));
  }
}

function drawDirt(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.dirt);
  speckle(p, rng, 14, [PAL.dirtDark, PAL.dirtLight]);
  // Küçük çakıl taşları
  for (let i = 0; i < 2; i++) {
    const x = rng.int(1, 12);
    const y = rng.int(1, 12);
    p.rect(x, y, 2, 2, PAL.pebble);
    p.px(x + 1, y + 1, PAL.dirtDark);
    p.px(x, y + 2, PAL.dirtDeep);
    p.px(x + 1, y + 2, PAL.dirtDeep);
  }
  p.px(rng.int(0, 15), rng.int(0, 15), PAL.dirtDeep);
}

function drawGrassTop(p, rng) {
  drawDirt(p, rng);
  // Çim katmanı
  p.rect(0, 0, TILE, 4, PAL.grass);
  p.rect(0, 0, TILE, 1, PAL.grassLight);
  // Tırtıklı alt kenar (çimin toprağa sarkması)
  for (let x = 0; x < TILE; x++) {
    const d = (x * 7 + 3) % 5 === 0 ? 3 : (x * 3) % 4 === 0 ? 2 : 1;
    p.rect(x, 4, 1, d, PAL.grassDark);
    if (d > 1) p.px(x, 4 + d, PAL.grassDeep);
  }
  speckle(p, rng, 5, [PAL.grassLight, PAL.grassDark], 0, 1, TILE, 3);
}

function drawStone(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.mortar);
  // İki sıra tuğla, alt sıra yarım kaydırmalı
  const bricks = [
    [0, 0, 8, 8], [8, 0, 8, 8],
    [-4, 8, 8, 8], [4, 8, 8, 8], [12, 8, 8, 8],
  ];
  for (const [bx, by, bw, bh] of bricks) {
    const x = Math.max(0, bx);
    const w = Math.min(TILE, bx + bw) - x;
    p.rect(x, by, w - 1, bh - 1, PAL.stone);
    p.rect(x, by, w - 1, 1, PAL.stoneLight);
    p.rect(x, by + bh - 2, w - 1, 1, PAL.stoneDark);
    if (bx >= 0) p.rect(x, by, 1, bh - 1, PAL.stoneLight);
  }
  speckle(p, rng, 6, [PAL.stoneDark, PAL.stoneLight]);
  if (top) {
    p.rect(0, 0, TILE, 2, PAL.stoneLight);
    p.rect(0, 2, TILE, 1, PAL.stone);
    // Yosun lekeleri
    for (let i = 0; i < 3; i++) p.rect(rng.int(0, 13), 0, rng.int(2, 3), 1, PAL.grassDark);
  }
}

function drawBackStone(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.backStoneDeep);
  const bricks = [[0, 0, 8, 8], [8, 0, 8, 8], [-4, 8, 8, 8], [4, 8, 8, 8], [12, 8, 8, 8]];
  for (const [bx, by, bw, bh] of bricks) {
    const x = Math.max(0, bx);
    const w = Math.min(TILE, bx + bw) - x;
    p.rect(x, by, w - 1, bh - 1, PAL.backStone);
    p.rect(x, by + bh - 2, w - 1, 1, PAL.backStoneDark);
  }
  speckle(p, rng, 4, [PAL.backStoneDark]);
}

function drawOneWay(p) {
  // Ahşap kalas (üst 6 piksel) + alt destek kirişleri
  p.rect(0, 0, TILE, 5, PAL.wood);
  p.rect(0, 0, TILE, 1, PAL.woodLight);
  p.rect(0, 4, TILE, 1, PAL.woodDark);
  p.rect(7, 1, 1, 3, PAL.woodDark);        // kalas ek yeri
  p.px(2, 2, PAL.nail);
  p.px(12, 2, PAL.nail);
  p.px(4, 1, PAL.woodDark);
  p.px(10, 3, PAL.woodLight);
  // Çapraz destek
  p.rect(2, 5, 2, 2, PAL.woodDark);
  p.rect(12, 5, 2, 2, PAL.woodDark);
  p.rect(3, 7, 1, 2, PAL.woodDeep);
  p.rect(12, 7, 1, 2, PAL.woodDeep);
}

function drawSpikes(p) {
  // Taban plakası
  p.rect(0, 13, TILE, 3, PAL.metalDeep);
  p.rect(0, 13, TILE, 1, PAL.metalDark);
  // 4 diken
  for (let i = 0; i < 4; i++) {
    const x = i * 4;
    p.triUp(x, 5, 4, 8, PAL.metalDark);
    p.vline(x + 1, 6, 7, PAL.metal);
    p.px(x + 1, 5, PAL.metalLight);
    p.px(x + 1, 6, PAL.metalLight);
    p.px(x + 2, 12, PAL.metalDeep);
  }
  // Paslı uçlar
  p.px(5, 7, PAL.rust);
  p.px(13, 8, PAL.rust);
}

function drawPlatformSegment(p, cap) {
  // Hareketli platform: metal çerçeveli ahşap
  p.rect(0, 0, TILE, 6, PAL.wood);
  p.rect(0, 0, TILE, 1, PAL.woodLight);
  p.rect(0, 5, TILE, 1, PAL.metalDeep);
  p.rect(0, 4, TILE, 1, PAL.metalDark);
  p.rect(5, 1, 1, 3, PAL.woodDark);
  p.rect(11, 1, 1, 3, PAL.woodDark);
  if (cap === 'left') {
    p.rect(0, 0, 2, 6, PAL.metalDark);
    p.px(0, 0, PAL.metalLight);
    p.px(1, 2, PAL.nail);
  } else if (cap === 'right') {
    p.rect(14, 0, 2, 6, PAL.metalDark);
    p.px(15, 0, PAL.metalLight);
    p.px(14, 2, PAL.nail);
  }
}

function drawFlower(p, color) {
  p.vline(2, 2, 3, PAL.grassDark);
  p.px(1, 3, PAL.grass);
  p.px(2, 1, color);
  p.px(1, 1, color);
  p.px(3, 1, color);
  p.px(2, 0, color);
  p.px(2, 1, PAL.yellow);
}

function drawTuft(p) {
  p.px(0, 3, PAL.grassDark);
  p.px(1, 1, PAL.grass);
  p.px(1, 2, PAL.grass);
  p.px(2, 0, PAL.grassLight);
  p.px(2, 1, PAL.grass);
  p.px(2, 2, PAL.grassDark);
  p.px(3, 2, PAL.grass);
  p.px(4, 3, PAL.grassDark);
}

// ---------------------------------------------------------------------------
// Paket A temaları: kanalizasyon (sewer), sisli orman (forest), zırhlı tren (train)
// ---------------------------------------------------------------------------

/** Ortak tuğla deseni (iki sıra, alt sıra yarım kaydırmalı). */
function brickPattern(p, rng, base, light, dark, mortar, rows = 2) {
  p.rect(0, 0, TILE, TILE, mortar);
  const bh = TILE / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? -4 : 0;
    for (let bx = off; bx < TILE; bx += 8) {
      const x = Math.max(0, bx);
      const w = Math.min(TILE, bx + 8) - x;
      if (w <= 1) continue;
      const y = r * bh;
      p.rect(x, y, w - 1, bh - 1, base);
      p.rect(x, y, w - 1, 1, light);
      p.rect(x, y + bh - 2, w - 1, 1, dark);
    }
  }
  speckle(p, rng, 5, [dark, light]);
}

function drawSewerBrick(p, rng, top, fake) {
  brickPattern(p, rng, PAL.sewerBrick, PAL.sewerBrickLight, PAL.sewerBrickDark, PAL.sewerMortar);
  // Yosun / balçık izleri
  for (let i = 0; i < 2; i++) p.rect(rng.int(0, 13), rng.int(4, 14), 2, rng.int(1, 3), PAL.slimeDark);
  if (top) {
    p.rect(0, 0, TILE, 2, PAL.sewerBrickLight);
    for (let i = 0; i < 3; i++) {
      const x = rng.int(0, 14);
      p.rect(x, 2, 1, rng.int(2, 4), PAL.slime);         // damlayan balçık
    }
  }
  if (fake) {
    // Sahte duvar ipucu: derzlerde ince karanlık yarık
    p.rect(7, 2, 1, 12, PAL.sewerMortar);
    p.px(8, 6, PAL.black);
    p.px(6, 10, PAL.black);
  }
}

function drawSewerFloor(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.sewerFloor);
  speckle(p, rng, 12, [PAL.sewerFloorDark, PAL.sewerFloorLight]);
  // Büyük döşeme taşı derzleri
  p.rect(0, 8, TILE, 1, PAL.sewerFloorDark);
  p.rect(rng.int(3, 12), 0, 1, 8, PAL.sewerFloorDark);
  p.rect(rng.int(3, 12), 9, 1, 7, PAL.sewerFloorDark);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.sewerFloorLight);
    p.rect(0, 3, TILE, 1, PAL.sewerFloorDark);
    for (let i = 0; i < 2; i++) p.rect(rng.int(0, 12), 0, rng.int(2, 4), 1, PAL.slime);
  }
}

function drawSewerBack(p, rng) {
  brickPattern(p, rng, PAL.sewerBack, mixLight(PAL.sewerBack), PAL.sewerBackDark, PAL.sewerBackDark);
}

/** Arka plan tuğlası için tek tonluk açık kenar. */
function mixLight(hex) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.min(255, v + 18).toString(16).padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

function drawSewerGrate(p) {
  // Tek yönlü metal ızgara yürüme yolu
  p.rect(0, 0, TILE, 4, PAL.metalDark);
  p.rect(0, 0, TILE, 1, PAL.metal);
  for (let x = 1; x < TILE; x += 3) p.rect(x, 1, 1, 3, PAL.metalDeep);
  p.rect(0, 4, TILE, 1, PAL.metalDeep);
  p.rect(2, 5, 2, 3, PAL.metalDeep);
  p.rect(12, 5, 2, 3, PAL.metalDeep);
  p.px(5, 2, PAL.rust);
  p.px(11, 1, PAL.rust);
}

function drawAcid(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.acidDark);
  p.rect(0, 8, TILE, 8, PAL.acidDeep);
  speckle(p, rng, 6, [PAL.acid, PAL.acidDeep], 0, 4);
  if (top) {
    p.ctx.clearRect(0, 0, TILE, 4);   // yüzeyin üstü boş: arka plan görünür
    p.rect(0, 4, TILE, 2, PAL.acid);
    p.rect(0, 4, TILE, 1, PAL.acidLight);
    // Kabarcıklar
    p.px(rng.int(1, 6), 7, PAL.acidLight);
    p.px(rng.int(8, 14), 9, PAL.acid);
    p.rect(rng.int(2, 12), 2, 2, 2, PAL.acid);
  }
}

function drawForestGrass(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.soil);
  speckle(p, rng, 12, [PAL.soilDark, PAL.soilLight]);
  p.rect(0, 0, TILE, 4, PAL.moss);
  p.rect(0, 0, TILE, 1, PAL.mossLight);
  for (let x = 0; x < TILE; x++) {
    const d = (x * 5 + 1) % 4 === 0 ? 3 : (x * 3) % 5 === 0 ? 2 : 1;
    p.rect(x, 4, 1, d, PAL.mossDark);
  }
  // Kök parçaları
  p.rect(rng.int(1, 9), rng.int(9, 13), 5, 1, PAL.barkDark);
}

function drawForestSoil(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.soil);
  speckle(p, rng, 16, [PAL.soilDark, PAL.soilLight]);
  const x = rng.int(1, 10);
  p.rect(x, rng.int(2, 12), 4, 1, PAL.barkDark);
  p.px(rng.int(0, 15), rng.int(0, 15), PAL.pebble);
}

function drawBark(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.bark);
  // Dikey kabuk lifleri
  for (let x = 1; x < TILE; x += rng.int(2, 4)) p.rect(x, 0, 1, TILE, PAL.barkDark);
  for (let i = 0; i < 4; i++) p.rect(rng.int(0, 14), rng.int(0, 13), 1, rng.int(2, 4), PAL.barkLight);
  // Budak
  const kx = rng.int(4, 10);
  const ky = rng.int(4, 10);
  p.rect(kx, ky, 3, 3, PAL.barkDark);
  p.px(kx + 1, ky + 1, PAL.soilDark);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.moss);
    p.rect(0, 0, TILE, 1, PAL.mossLight);
    p.rect(rng.int(0, 10), 3, 4, 1, PAL.mossDark);
  }
}

function drawLeaves(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.leafDark);
  for (let i = 0; i < 14; i++) {
    const x = rng.int(0, 13);
    const y = rng.int(0, 13);
    p.rect(x, y, 3, 2, i % 3 ? PAL.leaf : PAL.leafLight);
  }
  speckle(p, rng, 6, [PAL.leafDark]);
}

function drawBranch(p) {
  // Tek yönlü dal platformu: kalın dal + yaprak öbekleri
  p.rect(0, 1, TILE, 4, PAL.bark);
  p.rect(0, 1, TILE, 1, PAL.barkLight);
  p.rect(0, 4, TILE, 1, PAL.barkDark);
  p.rect(5, 2, 1, 2, PAL.barkDark);
  p.rect(11, 2, 1, 2, PAL.barkDark);
  p.rect(1, 0, 4, 1, PAL.moss);
  p.rect(9, 0, 3, 1, PAL.mossLight);
  p.rect(3, 5, 3, 2, PAL.leaf);
  p.rect(10, 5, 4, 2, PAL.leafDark);
}

function drawForestBack(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.barkDark);
  for (let x = 0; x < TILE; x += 3) p.rect(x, 0, 1, TILE, PAL.soilDark);
  speckle(p, rng, 5, [PAL.bark]);
}

function drawBridgePlank(p) {
  // Çöken köprü kalası (16×6): halat bağlı tahtalar
  p.rect(0, 0, TILE, 5, PAL.plank);
  p.rect(0, 0, TILE, 1, PAL.plankLight);
  p.rect(0, 4, TILE, 1, PAL.plankDark);
  p.rect(5, 0, 1, 5, PAL.plankDark);
  p.rect(10, 0, 1, 5, PAL.plankDark);
  p.px(2, 2, PAL.plankDark);
  p.px(13, 3, PAL.plankLight);
  p.rect(0, 5, TILE, 1, PAL.rope);
  p.px(4, 5, PAL.plankDark);
  p.px(12, 5, PAL.plankDark);
}

function drawFern(p) {
  p.px(2, 4, PAL.mossDark);
  p.rect(2, 1, 1, 3, PAL.moss);
  p.px(1, 2, PAL.mossLight);
  p.px(0, 1, PAL.moss);
  p.px(3, 2, PAL.mossLight);
  p.px(4, 1, PAL.moss);
  p.px(1, 0, PAL.mossLight);
  p.px(3, 0, PAL.mossLight);
}

function drawMushroom(p) {
  p.rect(1, 0, 4, 2, PAL.mushroom);
  p.px(2, 0, PAL.white);
  p.px(4, 1, PAL.white);
  p.rect(2, 2, 2, 2, PAL.beard);
}

function drawHullPlate(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.hull);
  p.rect(0, 0, TILE, 1, PAL.hullLight);
  p.rect(0, 0, 1, TILE, PAL.hullLight);
  p.rect(TILE - 1, 0, 1, TILE, PAL.hullDark);
  p.rect(0, TILE - 1, TILE, 1, PAL.hullDark);
  for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) {
    p.px(x, y, PAL.rivet);
    p.px(x + 1, y + 1, PAL.hullDark);
  }
  p.rect(0, 7, TILE, 2, PAL.armorRed);
  p.rect(0, 7, TILE, 1, PAL.armorRedLight);
  speckle(p, rng, 3, [PAL.hullDark, PAL.rust]);
  if (top) {
    // Çatı yürüme yolu: kaymaz desenli sac
    p.rect(0, 0, TILE, 4, PAL.hullDark);
    p.rect(0, 0, TILE, 1, PAL.hullLight);
    for (let x = 1; x < TILE; x += 4) {
      p.px(x, 2, PAL.hullLight);
      p.px(x + 2, 3, PAL.hullLight);
    }
  }
}

function drawDeck(p, rng, top) {
  if (top) {
    // Platform vagon ahşap güverte
    p.rect(0, 0, TILE, 6, PAL.deck);
    p.rect(0, 0, TILE, 1, PAL.deckLight);
    p.rect(0, 5, TILE, 1, PAL.deckDark);
    p.rect(7, 0, 1, 5, PAL.deckDark);
    p.px(2, 2, PAL.nail);
    p.px(12, 2, PAL.nail);
    p.rect(0, 6, TILE, 10, PAL.hullDeep);
    p.rect(0, 6, TILE, 2, PAL.hullDark);
    p.rect(3, 9, 2, 5, PAL.hullDark);
    p.rect(11, 9, 2, 5, PAL.hullDark);
    return;
  }
  // Şasi: çapraz çelik kafes
  p.rect(0, 0, TILE, TILE, PAL.hullDeep);
  p.rect(0, 0, TILE, 2, PAL.hullDark);
  p.rect(0, 14, TILE, 2, PAL.hullDark);
  for (let i = 0; i < 12; i++) p.px(2 + i, 2 + i, PAL.hullDark);
  speckle(p, rng, 2, [PAL.rust]);
}

function drawTrainBack(p, rng) {
  // Kargo vagonu iç duvarı: dikey tahta kaplama
  p.rect(0, 0, TILE, TILE, PAL.deckDark);
  for (let x = 0; x < TILE; x += 4) p.rect(x, 0, 1, TILE, PAL.woodDeep);
  p.rect(0, 7, TILE, 2, PAL.hullDeep);
  speckle(p, rng, 4, [PAL.deck]);
}

function drawTrainWheel(p) {
  // 16×16 tekerlek (vagon altı dekoru)
  p.circle(8, 8, 7, PAL.hullDeep);
  p.circle(8, 8, 6, PAL.hullDark);
  p.circle(8, 8, 3, PAL.hull);
  p.rect(7, 2, 2, 12, PAL.hullDeep);
  p.rect(2, 7, 12, 2, PAL.hullDeep);
  p.rect(7, 7, 2, 2, PAL.rivet);
}

// ---------------------------------------------------------------------------
// Paket B temaları: demir fabrika (factory), gökyüzü kulesi (sky_tower),
// İmparatorluk Kalesi (imperial_citadel) + lav (fabrika ve kalede ACID tile'ı)
// ---------------------------------------------------------------------------

function drawLava(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.lavaDark);
  p.rect(0, 9, TILE, 7, PAL.lavaDeep);
  speckle(p, rng, 7, [PAL.lava, PAL.lavaDeep], 0, 4);
  // Kabuklaşmış koyu damarlar
  p.rect(rng.int(0, 8), rng.int(9, 13), 6, 1, PAL.lavaDeep);
  if (top) {
    p.ctx.clearRect(0, 0, TILE, 4);
    p.rect(0, 4, TILE, 2, PAL.lava);
    p.rect(0, 4, TILE, 1, PAL.lavaLight);
    p.px(rng.int(1, 6), 7, PAL.lavaLight);
    p.px(rng.int(8, 14), 8, PAL.lava);
    p.rect(rng.int(2, 12), 2, 2, 2, PAL.lava);
  }
}

/** Fabrika zemini: kaymaz desenli çelik sac + altta kiriş. */
function drawSteelFloor(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.steelDark);
  p.rect(0, 0, TILE, 1, PAL.steel);
  p.rect(0, TILE - 1, TILE, 1, PAL.steelDeep);
  p.rect(7, 0, 1, TILE, PAL.steelDeep);
  for (const [x, y] of [[2, 3], [12, 3], [2, 12], [12, 12]]) p.px(x, y, PAL.steelLight);
  speckle(p, rng, 4, [PAL.steelDeep, PAL.rust]);
  if (top) {
    p.rect(0, 0, TILE, 4, PAL.steel);
    p.rect(0, 0, TILE, 1, PAL.steelLight);
    for (let x = 1; x < TILE; x += 4) {
      p.rect(x, 1, 2, 1, PAL.steelLight);
      p.rect(x + 2, 2, 2, 1, PAL.steelDark);
    }
    // Sarı-siyah kenar şeridi
    p.rect(0, 4, TILE, 1, PAL.steelDeep);
  }
}

function drawIronBrick(p, rng, top, fake) {
  brickPattern(p, rng, PAL.ironBrick, PAL.ironBrickLight, PAL.ironBrickDark, PAL.ironMortar);
  // Kurum lekeleri
  for (let i = 0; i < 2; i++) p.rect(rng.int(0, 13), rng.int(2, 14), 2, 1, PAL.steelDeep);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.steelDark);
    p.rect(0, 0, TILE, 1, PAL.steelLight);
    for (let x = 0; x < TILE; x += 8) {
      p.rect(x, 3, 4, 1, PAL.hazard);
      p.rect(x + 4, 3, 4, 1, PAL.outline);
    }
  }
  if (fake) {
    p.rect(8, 1, 1, 13, PAL.ironMortar);
    p.px(7, 5, PAL.black);
    p.px(9, 10, PAL.black);
  }
}

function drawFactoryGrate(p) {
  // Tek yönlü çelik ızgara geçit + sarı korkuluk ucu
  p.rect(0, 0, TILE, 4, PAL.steelDark);
  p.rect(0, 0, TILE, 1, PAL.hazard);
  for (let x = 1; x < TILE; x += 3) p.rect(x, 1, 1, 3, PAL.steelDeep);
  p.rect(0, 4, TILE, 1, PAL.steelDeep);
  p.rect(1, 5, 2, 4, PAL.steelDeep);
  p.rect(13, 5, 2, 4, PAL.steelDeep);
}

function drawFactoryBack(p, rng) {
  // İç duvar: dikey oluklu sac + yatay kiriş
  p.rect(0, 0, TILE, TILE, PAL.fBuildShade);
  for (let x = 0; x < TILE; x += 4) p.rect(x, 0, 1, TILE, PAL.fBuild);
  p.rect(0, 10, TILE, 2, PAL.steelDeep);
  speckle(p, rng, 3, [PAL.rust]);
}

/** Kule zemini: mermer döşeme (açık) + altın derz. */
function drawMarble(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.marble);
  // Damarlar
  for (let i = 0; i < 3; i++) {
    let x = rng.int(0, 15);
    let y = rng.int(0, 4);
    for (let k = 0; k < 8; k++) {
      p.px(x, y, PAL.marbleDark);
      x = (x + rng.int(-1, 1) + TILE) % TILE;
      y += rng.int(1, 2);
      if (y >= TILE) break;
    }
  }
  p.rect(0, TILE - 1, TILE, 1, PAL.marbleDeep);
  p.rect(TILE - 1, 0, 1, TILE, PAL.marbleDark);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.marbleLight);
    p.rect(0, 3, TILE, 1, PAL.impGoldDark);
    p.rect(0, 2, TILE, 1, PAL.impGold);
  }
}

function drawTowerStone(p, rng, top, fake) {
  brickPattern(p, rng, PAL.towerStone, PAL.towerStoneLight, PAL.towerStoneDark, PAL.towerStoneDeep);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.marbleLight);
    p.rect(0, 3, TILE, 1, PAL.marbleDark);
  }
  if (fake) {
    p.rect(8, 1, 1, 13, PAL.towerStoneDeep);
    p.px(7, 6, PAL.black);
    p.px(9, 11, PAL.black);
  }
}

function drawGantry(p) {
  // Tek yönlü metal iskele + mavi ışık
  p.rect(0, 0, TILE, 4, PAL.towerStoneLight);
  p.rect(0, 0, TILE, 1, PAL.marbleLight);
  p.rect(0, 3, TILE, 1, PAL.towerStoneDark);
  for (let x = 2; x < TILE; x += 6) p.px(x, 1, PAL.boltGlow);
  p.rect(2, 4, 2, 4, PAL.towerStoneDark);
  p.rect(12, 4, 2, 4, PAL.towerStoneDark);
  p.rect(4, 6, 8, 1, PAL.towerStoneDeep);
}

function drawTowerBack(p, rng) {
  brickPattern(p, rng, PAL.spire, PAL.spireLight, PAL.spireShade, PAL.towerStoneDeep);
}

/** Kale zemini: obsidyen döşeme + kırmızı halı şeridi (yüzey). */
function drawObsidianFloor(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.obsidian);
  speckle(p, rng, 8, [PAL.obsidianLight, PAL.obsidianDark]);
  p.rect(0, 8, TILE, 1, PAL.obsidianDark);
  p.rect(rng.int(3, 12), 0, 1, 8, PAL.obsidianDark);
  if (top) {
    p.rect(0, 0, TILE, 5, PAL.carpet);
    p.rect(0, 0, TILE, 1, PAL.carpetLight);
    p.rect(0, 4, TILE, 1, PAL.impGoldDark);
    p.px(4, 2, PAL.impGold);
    p.px(12, 2, PAL.impGold);
  }
}

function drawObsidianBlock(p, rng, top, fake) {
  brickPattern(p, rng, PAL.obsidian, PAL.obsidianLight, PAL.obsidianDark, PAL.black);
  // Altın kakma
  p.rect(0, 7, TILE, 1, PAL.impGoldDark);
  if (top) {
    p.rect(0, 0, TILE, 2, PAL.impGold);
    p.rect(0, 0, TILE, 1, PAL.impGoldLight);
    p.rect(0, 2, TILE, 1, PAL.impGoldDark);
  }
  if (fake) {
    p.rect(8, 2, 1, 12, PAL.black);
    p.px(6, 10, PAL.impGoldDark);
  }
}

function drawGoldLedge(p) {
  p.rect(0, 0, TILE, 4, PAL.impGold);
  p.rect(0, 0, TILE, 1, PAL.impGoldLight);
  p.rect(0, 3, TILE, 1, PAL.impGoldDark);
  p.rect(2, 4, 3, 3, PAL.obsidianLight);
  p.rect(11, 4, 3, 3, PAL.obsidianLight);
  p.px(7, 1, PAL.white);
}

function drawCitadelBack(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.obsidianDark);
  for (let x = 0; x < TILE; x += 8) p.rect(x, 0, 1, TILE, PAL.obsidian);
  p.rect(0, 12, TILE, 1, PAL.carpetDark);
  speckle(p, rng, 3, [PAL.obsidian]);
}

// ---------------------------------------------------------------------------
// Paket C: Batan kum + Buz zemin + 4 yeni tema (desert, harbor, glacier, neon_city)
// ---------------------------------------------------------------------------

function drawQuicksand(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.quicksand);
  for (let y = 2; y < TILE; y += 4) {
    p.rect(0, y, TILE, 1, y % 8 === 2 ? PAL.quicksandDark : PAL.quicksandLight);
  }
  speckle(p, rng, 10, [PAL.quicksandDark, PAL.quicksandDeep, PAL.quicksandLight]);
  if (top) {
    p.rect(0, 0, TILE, 2, PAL.quicksandLight);
    for (let x = 0; x < TILE; x += 4) p.px(x + 1, 2, PAL.quicksandDark);
  }
}

function drawIceTile(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.ice);
  p.rect(0, TILE - 2, TILE, 2, PAL.iceDark);
  // Çapraz kristal yansımalar
  p.line(2, 13, 12, 3, PAL.iceLight);
  p.line(6, 14, 14, 6, PAL.iceMid);
  speckle(p, rng, 4, [PAL.iceLight, PAL.iceMid]);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.iceLight);
    p.rect(0, 0, TILE, 1, PAL.white);
    p.rect(0, 3, TILE, 1, PAL.iceMid);
  }
}

function drawDesertFloor(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.sandstoneDark);
  speckle(p, rng, 10, [PAL.sandstone, PAL.sandstoneDeep]);
  p.rect(0, 9, TILE, 1, PAL.sandstoneDeep);
  if (top) {
    p.rect(0, 0, TILE, 4, PAL.sandstone);
    p.rect(0, 0, TILE, 1, PAL.sandstoneLight);
    for (let x = 0; x < TILE; x += 5) p.px(x + 2, 4, PAL.sandstone);
  }
}

function drawDesertStone(p, rng, top, fake) {
  brickPattern(p, rng, PAL.sandstone, PAL.sandstoneLight, PAL.sandstoneDark, PAL.sandstoneDeep);
  // Antik hiyeroglif çizgisi
  p.rect(3, 4, 2, 1, PAL.sandstoneDeep);
  p.rect(11, 11, 2, 1, PAL.sandstoneDeep);
  if (top) {
    p.rect(0, 0, TILE, 2, PAL.sandstoneLight);
    p.rect(0, 2, TILE, 1, PAL.impGoldDark);
  }
  if (fake) {
    p.rect(7, 1, 1, 14, PAL.sandstoneDeep);
    p.px(6, 6, PAL.black);
    p.px(8, 11, PAL.black);
  }
}

function drawDesertPlank(p) {
  p.rect(0, 0, TILE, 4, PAL.sandstone);
  p.rect(0, 0, TILE, 1, PAL.sandstoneLight);
  p.rect(0, 4, TILE, 1, PAL.sandstoneDeep);
  p.rect(2, 5, 3, 3, PAL.sandstoneDark);
  p.rect(11, 5, 3, 3, PAL.sandstoneDark);
}

function drawDesertBack(p, rng) {
  brickPattern(p, rng, PAL.ruinBack, PAL.sandstoneDeep, PAL.ruinBackDark, PAL.black);
}

function drawHarborFloor(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.pierDark);
  p.rect(7, 0, 1, TILE, PAL.pierDeep);
  speckle(p, rng, 5, [PAL.pier, PAL.pierDeep]);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.pier);
    p.rect(0, 0, TILE, 1, PAL.pierLight);
    for (let x = 0; x < TILE; x += 8) {
      p.rect(x, 3, 4, 1, PAL.hazard);
      p.rect(x + 4, 3, 4, 1, PAL.pierDeep);
    }
  }
}

function drawHarborContainer(p, rng, top, fake) {
  const red = rng.chance(0.45);
  const base = red ? PAL.contRed : PAL.contBlue;
  const dark = red ? PAL.contRedDark : PAL.contBlueDark;
  const light = red ? PAL.armorRedLight : PAL.contBlueLight;
  p.rect(0, 0, TILE, TILE, base);
  for (let x = 2; x < TILE - 1; x += 3) {
    p.vline(x, 2, TILE - 4, dark);
    p.vline(x + 1, 2, TILE - 4, light);
  }
  p.rect(0, 0, TILE, 2, dark);
  p.rect(0, TILE - 2, TILE, 2, PAL.pierDeep);
  if (top) p.rect(0, 0, TILE, 1, PAL.pierLight);
  if (fake) {
    p.rect(7, 2, 2, 12, PAL.pierDeep);
    p.px(8, 7, PAL.hazard);
  }
}

function drawHarborCatwalk(p) {
  p.rect(0, 0, TILE, 4, PAL.pier);
  p.rect(0, 0, TILE, 1, PAL.pierLight);
  for (let x = 1; x < TILE; x += 3) p.rect(x, 1, 1, 2, PAL.pierDeep);
  p.rect(0, 4, TILE, 1, PAL.pierDeep);
  p.rect(2, 5, 2, 3, PAL.pierDark);
  p.rect(12, 5, 2, 3, PAL.pierDark);
}

function drawHarborBack(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.pierDeep);
  for (let x = 0; x < TILE; x += 4) p.vline(x, 0, TILE, PAL.harborFar);
  p.rect(0, 8, TILE, 1, PAL.pierDark);
  speckle(p, rng, 3, [PAL.rust]);
}

function drawGlacierFloor(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.permafrost);
  speckle(p, rng, 8, [PAL.permafrostDark, PAL.permafrostLight]);
  if (top) {
    p.rect(0, 0, TILE, 4, PAL.snow);
    p.rect(0, 0, TILE, 1, PAL.white);
    for (let x = 0; x < TILE; x++) {
      if ((x * 5 + 1) % 3 === 0) p.px(x, 4, PAL.snowShade);
    }
  }
}

function drawGlacierStone(p, rng, top, fake) {
  brickPattern(p, rng, PAL.permafrost, PAL.permafrostLight, PAL.permafrostDark, PAL.glacierBackDark);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.snow);
    p.rect(0, 0, TILE, 1, PAL.white);
  }
  if (fake) {
    p.rect(8, 1, 1, 14, PAL.glacierBackDark);
    p.px(7, 5, PAL.iceLight);
    p.px(9, 10, PAL.black);
  }
}

function drawGlacierLedge(p) {
  p.rect(0, 0, TILE, 4, PAL.ice);
  p.rect(0, 0, TILE, 1, PAL.white);
  p.rect(0, 3, TILE, 1, PAL.iceDark);
  p.triUp(2, 4, 3, 4, PAL.iceMid);
  p.triUp(11, 4, 3, 4, PAL.iceMid);
}

function drawGlacierBack(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.glacierBack);
  p.line(1, 14, 14, 1, PAL.glacierBackDark);
  speckle(p, rng, 5, [PAL.glacierBackDark, PAL.permafrostDark]);
}

function drawNeonFloor(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.neonFloor);
  p.rect(0, 8, TILE, 1, PAL.neonFloorDark);
  p.rect(8, 0, 1, 8, PAL.neonFloorDark);
  speckle(p, rng, 4, [PAL.neonFloorLight, PAL.neonFloorDark]);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.neonFloorLight);
    p.rect(0, 0, TILE, 1, PAL.neonCyan);
    p.rect(0, 3, TILE, 1, PAL.neonPink);
  }
}

function drawNeonWall(p, rng, top, fake) {
  brickPattern(p, rng, PAL.neonWall, PAL.neonWallLight, PAL.neonWallDark, PAL.neonBack);
  if (rng.chance(0.4)) p.rect(3, 3, 2, 2, PAL.neonCyan);
  if (top) {
    p.rect(0, 0, TILE, 2, PAL.neonPink);
    p.rect(0, 0, TILE, 1, '#ff9ad0');
  }
  if (fake) {
    p.rect(8, 1, 1, 14, PAL.neonCyan);
    p.px(7, 7, PAL.neonPink);
  }
}

function drawNeonCatwalk(p) {
  p.rect(0, 0, TILE, 4, PAL.neonFloorLight);
  p.rect(0, 0, TILE, 1, PAL.neonCyan);
  p.rect(0, 3, TILE, 1, PAL.neonWallDark);
  p.px(4, 1, PAL.neonPink);
  p.px(12, 1, PAL.neonPink);
  p.rect(2, 4, 2, 3, PAL.neonWall);
  p.rect(12, 4, 2, 3, PAL.neonWall);
}

function drawNeonBack(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.neonBack);
  p.rect(0, 7, TILE, 1, PAL.neonWallDark);
  p.rect(7, 0, 1, TILE, PAL.neonWallDark);
  if (rng.chance(0.3)) p.px(3, 3, PAL.neonPurple);
}

// ---------------------------------------------------------------------------
// Paket D: 4 yeni tema (volcano, biolab, space_station, omega_reactor)
// ---------------------------------------------------------------------------

function drawVolcFloor(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.basalt);
  speckle(p, rng, 9, [PAL.basaltDark, PAL.basaltLight, PAL.basaltDeep]);
  // Parlayan ince magma damarları
  p.line(2, 11, 7, 14, PAL.magmaVein);
  if (rng.chance(0.5)) p.px(5, 13, PAL.magmaGlow);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.basaltLight);
    p.rect(0, 3, TILE, 1, PAL.magmaVein);
    p.px(3, 0, PAL.magmaGlow);
    p.px(11, 0, PAL.basalt);
  }
}

function drawVolcStone(p, rng, top, fake) {
  brickPattern(p, rng, PAL.basalt, PAL.basaltLight, PAL.basaltDark, PAL.basaltDeep);
  if (rng.chance(0.45)) p.rect(4, 5, 3, 1, PAL.magmaVein);
  if (top) {
    p.rect(0, 0, TILE, 2, PAL.mineWood);
    p.rect(0, 0, TILE, 1, PAL.mineWoodLight);
  }
  if (fake) {
    p.rect(8, 1, 1, 14, PAL.magmaVein);
    p.px(8, 7, PAL.magmaGlow);
  }
}

function drawVolcRail(p) {
  // Maden rayı + ahşap traversler
  p.rect(0, 0, TILE, 2, PAL.rail);
  p.rect(0, 0, TILE, 1, PAL.metalLight);
  for (let x = 1; x < TILE; x += 5) {
    p.rect(x, 2, 3, 4, PAL.mineWood);
    p.rect(x, 5, 3, 1, PAL.mineWoodDark);
  }
}

function drawVolcBack(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.basaltDeep);
  speckle(p, rng, 6, [PAL.basaltDark]);
  if (rng.chance(0.35)) p.line(1, 10, 8, 13, PAL.lavaDeep);
}

function drawBioFloor(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.labMid);
  p.rect(0, TILE - 1, TILE, 1, PAL.labDark);
  p.rect(7, 0, 1, TILE, PAL.labDark);
  speckle(p, rng, 3, [PAL.labDark]);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.labWhite);
    p.rect(0, 0, TILE, 1, PAL.labLight);
    p.rect(0, 3, TILE, 1, PAL.bioGreen);
    p.px(4, 3, PAL.bioGreenLight);
  }
}

function drawBioWall(p, rng, top, fake) {
  p.rect(0, 0, TILE, TILE, PAL.labDark);
  p.rect(1, 1, TILE - 2, TILE - 2, PAL.labMid);
  p.rect(1, 1, TILE - 2, 1, PAL.labWhite);
  p.px(3, 3, PAL.labDeep);
  p.px(12, 3, PAL.labDeep);
  if (rng.chance(0.4)) p.rect(5, 7, 6, 2, PAL.bioGreenDark);
  if (top) {
    p.rect(0, 0, TILE, 2, PAL.labLight);
    p.rect(0, 2, TILE, 1, PAL.bioGreen);
  }
  if (fake) {
    p.rect(7, 1, 2, 14, PAL.bioGreenDark);
    p.vline(8, 2, 12, PAL.bioGreen);
  }
}

function drawBioGrate(p) {
  p.rect(0, 0, TILE, 4, PAL.labMid);
  p.rect(0, 0, TILE, 1, PAL.labLight);
  for (let x = 2; x < TILE - 1; x += 3) p.rect(x, 1, 1, 2, PAL.bioGreen);
  p.rect(0, 4, TILE, 1, PAL.labDeep);
}

function drawBioBack(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.labBack);
  p.vline(4, 0, TILE, PAL.bioGlass);
  p.rect(0, 11, TILE, 1, PAL.labDeep);
  if (rng.chance(0.3)) p.px(4, 6, PAL.bioGreen);
}

function drawSpaceFloor(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.hullTitaniumDark);
  p.rect(0, 8, TILE, 1, PAL.hullTitaniumDeep);
  p.rect(8, 0, 1, TILE, PAL.hullTitaniumDeep);
  speckle(p, rng, 3, [PAL.hullTitanium]);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.hullTitanium);
    p.rect(0, 0, TILE, 1, PAL.hullTitaniumLight);
    p.rect(0, 3, TILE, 1, PAL.hullTitaniumDeep);
    p.rect(2, 2, 3, 1, PAL.stationLed);
    p.rect(11, 2, 3, 1, PAL.stationLed);
  }
}

function drawSpaceWall(p, rng, top, fake) {
  p.rect(0, 0, TILE, TILE, PAL.hullTitaniumDeep);
  p.rect(1, 1, TILE - 2, TILE - 2, PAL.hullTitaniumDark);
  p.rect(2, 2, TILE - 4, 1, PAL.hullTitanium);
  p.px(2, 13, PAL.hullTitaniumLight);
  p.px(13, 13, PAL.hullTitaniumLight);
  if (top) {
    p.rect(0, 0, TILE, 2, PAL.hullTitaniumLight);
    p.rect(0, 2, TILE, 1, PAL.stationLed);
  }
  if (fake) {
    p.rect(7, 1, 2, 14, PAL.stationLed);
    p.px(7, 7, PAL.white);
  }
}

function drawSpaceCatwalk(p) {
  p.rect(0, 0, TILE, 4, PAL.hullTitanium);
  p.rect(0, 0, TILE, 1, PAL.hullTitaniumLight);
  p.rect(0, 3, TILE, 1, PAL.hullTitaniumDeep);
  p.px(3, 1, PAL.stationLed);
  p.px(12, 1, PAL.stationLed);
  p.rect(2, 4, 2, 3, PAL.hullTitaniumDark);
  p.rect(12, 4, 2, 3, PAL.hullTitaniumDark);
}

function drawSpaceBack(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.stationBack);
  p.rect(0, 7, TILE, 1, PAL.hullTitaniumDeep);
  p.vline(7, 0, TILE, PAL.hullTitaniumDeep);
  if (rng.chance(0.25)) p.px(11, 3, PAL.stationLed);
}

function drawOmegaFloor(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.reactorMetal);
  p.rect(0, 9, TILE, 1, PAL.reactorDark);
  speckle(p, rng, 5, [PAL.reactorLight, PAL.reactorDark]);
  if (top) {
    p.rect(0, 0, TILE, 3, PAL.reactorLight);
    p.rect(0, 0, TILE, 1, PAL.omegaRed);
    p.rect(0, 3, TILE, 1, PAL.omegaPurple);
    p.px(4, 1, PAL.omegaCoreLight);
    p.px(12, 1, PAL.omegaCoreLight);
  }
}

function drawOmegaWall(p, rng, top, fake) {
  brickPattern(p, rng, PAL.reactorMetal, PAL.reactorLight, PAL.reactorDark, PAL.reactorBack);
  p.rect(0, 7, TILE, 1, PAL.omegaPurple);
  if (top) {
    p.rect(0, 0, TILE, 2, PAL.omegaRed);
    p.rect(0, 0, TILE, 1, PAL.omegaCoreLight);
  }
  if (fake) {
    p.rect(7, 1, 2, 14, PAL.omegaRed);
    p.vline(8, 2, 12, PAL.omegaCoreLight);
  }
}

function drawOmegaGrate(p) {
  p.rect(0, 0, TILE, 4, PAL.reactorLight);
  p.rect(0, 0, TILE, 1, PAL.omegaRed);
  p.rect(0, 3, TILE, 1, PAL.reactorDark);
  for (let x = 2; x < TILE; x += 4) p.px(x, 1, PAL.omegaPurple);
  p.rect(2, 4, 2, 3, PAL.reactorMetal);
  p.rect(12, 4, 2, 3, PAL.reactorMetal);
}

function drawOmegaBack(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.reactorBack);
  p.vline(3, 0, TILE, PAL.reactorDark);
  p.vline(11, 0, TILE, PAL.reactorDark);
  if (rng.chance(0.35)) p.rect(3, 6, 1, 3, PAL.omegaPurple);
}

export function buildTileSprites(seed = 1337) {
  const rng = new RNG(seed);
  const t = (fn) => buildSprite(TILE, TILE, fn, { outline: null });
  return {
    tile_grass0: t((p) => drawGrassTop(p, rng)),
    tile_grass1: t((p) => drawGrassTop(p, rng)),
    tile_dirt0: t((p) => drawDirt(p, rng)),
    tile_dirt1: t((p) => drawDirt(p, rng)),
    tile_dirt2: t((p) => drawDirt(p, rng)),
    tile_stone0: t((p) => drawStone(p, rng, false)),
    tile_stone1: t((p) => drawStone(p, rng, false)),
    tile_stoneTop: t((p) => drawStone(p, rng, true)),
    tile_backStone: t((p) => drawBackStone(p, rng)),
    tile_oneway: t((p) => drawOneWay(p)),
    tile_spikes: t((p) => drawSpikes(p)),
    tile_platL: t((p) => drawPlatformSegment(p, 'left')),
    tile_platM: t((p) => drawPlatformSegment(p, 'mid')),
    tile_platR: t((p) => drawPlatformSegment(p, 'right')),
    deco_flowerRed: buildSprite(5, 5, (p) => drawFlower(p, PAL.flowerRed), { outline: null }),
    deco_flowerWhite: buildSprite(5, 5, (p) => drawFlower(p, PAL.flowerWhite), { outline: null }),
    deco_tuft: buildSprite(5, 4, (p) => drawTuft(p), { outline: null }),

    // Asit (tüm temalar)
    tile_acidTop: t((p) => drawAcid(p, rng, true)),
    tile_acid: t((p) => drawAcid(p, rng, false)),

    // Kanalizasyon
    sewer_brickTop: t((p) => drawSewerBrick(p, rng, true, false)),
    sewer_brick0: t((p) => drawSewerBrick(p, rng, false, false)),
    sewer_brick1: t((p) => drawSewerBrick(p, rng, false, false)),
    sewer_fake: t((p) => drawSewerBrick(p, rng, false, true)),
    sewer_floorTop: t((p) => drawSewerFloor(p, rng, true)),
    sewer_floor0: t((p) => drawSewerFloor(p, rng, false)),
    sewer_floor1: t((p) => drawSewerFloor(p, rng, false)),
    sewer_back: t((p) => drawSewerBack(p, rng)),
    sewer_grate: t((p) => drawSewerGrate(p)),

    // Sisli orman
    forest_grass0: t((p) => drawForestGrass(p, rng)),
    forest_grass1: t((p) => drawForestGrass(p, rng)),
    forest_soil0: t((p) => drawForestSoil(p, rng)),
    forest_soil1: t((p) => drawForestSoil(p, rng)),
    forest_barkTop: t((p) => drawBark(p, rng, true)),
    forest_bark0: t((p) => drawBark(p, rng, false)),
    forest_bark1: t((p) => drawBark(p, rng, false)),
    forest_leaves: t((p) => drawLeaves(p, rng)),
    forest_branch: t((p) => drawBranch(p)),
    forest_back: t((p) => drawForestBack(p, rng)),
    bridge_plank: buildSprite(TILE, 6, (p) => drawBridgePlank(p), { outline: null }),
    deco_fern: buildSprite(5, 5, (p) => drawFern(p), { outline: null }),
    deco_mushroom: buildSprite(6, 4, (p) => drawMushroom(p), { outline: null }),

    // Zırhlı tren
    train_roof: t((p) => drawHullPlate(p, rng, true)),
    train_hull0: t((p) => drawHullPlate(p, rng, false)),
    train_hull1: t((p) => drawHullPlate(p, rng, false)),
    train_deckTop: t((p) => drawDeck(p, rng, true)),
    train_frame: t((p) => drawDeck(p, rng, false)),
    train_back: t((p) => drawTrainBack(p, rng)),
    train_wheel: buildSprite(TILE, TILE, (p) => drawTrainWheel(p), { outline: null }),

    // Paket B: lav
    tile_lavaTop: t((p) => drawLava(p, rng, true)),
    tile_lava: t((p) => drawLava(p, rng, false)),
    // Demir fabrika
    factory_floorTop: t((p) => drawSteelFloor(p, rng, true)),
    factory_floor0: t((p) => drawSteelFloor(p, rng, false)),
    factory_floor1: t((p) => drawSteelFloor(p, rng, false)),
    factory_brickTop: t((p) => drawIronBrick(p, rng, true, false)),
    factory_brick0: t((p) => drawIronBrick(p, rng, false, false)),
    factory_brick1: t((p) => drawIronBrick(p, rng, false, false)),
    factory_fake: t((p) => drawIronBrick(p, rng, false, true)),
    factory_grate: t((p) => drawFactoryGrate(p)),
    factory_back: t((p) => drawFactoryBack(p, rng)),
    // Gökyüzü kulesi
    sky_floorTop: t((p) => drawMarble(p, rng, true)),
    sky_floor0: t((p) => drawMarble(p, rng, false)),
    sky_floor1: t((p) => drawMarble(p, rng, false)),
    sky_stoneTop: t((p) => drawTowerStone(p, rng, true, false)),
    sky_stone0: t((p) => drawTowerStone(p, rng, false, false)),
    sky_stone1: t((p) => drawTowerStone(p, rng, false, false)),
    sky_fake: t((p) => drawTowerStone(p, rng, false, true)),
    sky_gantry: t((p) => drawGantry(p)),
    sky_back: t((p) => drawTowerBack(p, rng)),
    // İmparatorluk kalesi
    cit_floorTop: t((p) => drawObsidianFloor(p, rng, true)),
    cit_floor0: t((p) => drawObsidianFloor(p, rng, false)),
    cit_floor1: t((p) => drawObsidianFloor(p, rng, false)),
    cit_blockTop: t((p) => drawObsidianBlock(p, rng, true, false)),
    cit_block0: t((p) => drawObsidianBlock(p, rng, false, false)),
    cit_block1: t((p) => drawObsidianBlock(p, rng, false, false)),
    cit_fake: t((p) => drawObsidianBlock(p, rng, false, true)),
    cit_ledge: t((p) => drawGoldLedge(p)),
    cit_back: t((p) => drawCitadelBack(p, rng)),

    // Paket C: Batan kum & Buz zemin
    tile_quicksandTop: t((p) => drawQuicksand(p, rng, true)),
    tile_quicksand: t((p) => drawQuicksand(p, rng, false)),
    tile_iceTop: t((p) => drawIceTile(p, rng, true)),
    tile_ice: t((p) => drawIceTile(p, rng, false)),

    // Bölüm 9: Çöl Harabeleri
    desert_floorTop: t((p) => drawDesertFloor(p, rng, true)),
    desert_floor0: t((p) => drawDesertFloor(p, rng, false)),
    desert_floor1: t((p) => drawDesertFloor(p, rng, false)),
    desert_stoneTop: t((p) => drawDesertStone(p, rng, true, false)),
    desert_stone0: t((p) => drawDesertStone(p, rng, false, false)),
    desert_stone1: t((p) => drawDesertStone(p, rng, false, false)),
    desert_fake: t((p) => drawDesertStone(p, rng, false, true)),
    desert_plank: t((p) => drawDesertPlank(p)),
    desert_back: t((p) => drawDesertBack(p, rng)),

    // Bölüm 10: Gece Limanı
    harbor_floorTop: t((p) => drawHarborFloor(p, rng, true)),
    harbor_floor0: t((p) => drawHarborFloor(p, rng, false)),
    harbor_floor1: t((p) => drawHarborFloor(p, rng, false)),
    harbor_contTop: t((p) => drawHarborContainer(p, rng, true, false)),
    harbor_cont0: t((p) => drawHarborContainer(p, rng, false, false)),
    harbor_cont1: t((p) => drawHarborContainer(p, rng, false, false)),
    harbor_fake: t((p) => drawHarborContainer(p, rng, false, true)),
    harbor_catwalk: t((p) => drawHarborCatwalk(p)),
    harbor_back: t((p) => drawHarborBack(p, rng)),

    // Bölüm 11: Buzul Zirvesi
    glacier_floorTop: t((p) => drawGlacierFloor(p, rng, true)),
    glacier_floor0: t((p) => drawGlacierFloor(p, rng, false)),
    glacier_floor1: t((p) => drawGlacierFloor(p, rng, false)),
    glacier_stoneTop: t((p) => drawGlacierStone(p, rng, true, false)),
    glacier_stone0: t((p) => drawGlacierStone(p, rng, false, false)),
    glacier_stone1: t((p) => drawGlacierStone(p, rng, false, false)),
    glacier_fake: t((p) => drawGlacierStone(p, rng, false, true)),
    glacier_ledge: t((p) => drawGlacierLedge(p)),
    glacier_back: t((p) => drawGlacierBack(p, rng)),

    // Bölüm 12: Neon Çatılar
    neon_floorTop: t((p) => drawNeonFloor(p, rng, true)),
    neon_floor0: t((p) => drawNeonFloor(p, rng, false)),
    neon_floor1: t((p) => drawNeonFloor(p, rng, false)),
    neon_wallTop: t((p) => drawNeonWall(p, rng, true, false)),
    neon_wall0: t((p) => drawNeonWall(p, rng, false, false)),
    neon_wall1: t((p) => drawNeonWall(p, rng, false, false)),
    neon_fake: t((p) => drawNeonWall(p, rng, false, true)),
    neon_catwalk: t((p) => drawNeonCatwalk(p)),
    neon_back: t((p) => drawNeonBack(p, rng)),

    // Bölüm 13: Volkanik Maden
    volc_floorTop: t((p) => drawVolcFloor(p, rng, true)),
    volc_floor0: t((p) => drawVolcFloor(p, rng, false)),
    volc_floor1: t((p) => drawVolcFloor(p, rng, false)),
    volc_stoneTop: t((p) => drawVolcStone(p, rng, true, false)),
    volc_stone0: t((p) => drawVolcStone(p, rng, false, false)),
    volc_stone1: t((p) => drawVolcStone(p, rng, false, false)),
    volc_fake: t((p) => drawVolcStone(p, rng, false, true)),
    volc_rail: t((p) => drawVolcRail(p)),
    volc_back: t((p) => drawVolcBack(p, rng)),

    // Bölüm 14: Biyo-Laboratuvar
    bio_floorTop: t((p) => drawBioFloor(p, rng, true)),
    bio_floor0: t((p) => drawBioFloor(p, rng, false)),
    bio_floor1: t((p) => drawBioFloor(p, rng, false)),
    bio_wallTop: t((p) => drawBioWall(p, rng, true, false)),
    bio_wall0: t((p) => drawBioWall(p, rng, false, false)),
    bio_wall1: t((p) => drawBioWall(p, rng, false, false)),
    bio_fake: t((p) => drawBioWall(p, rng, false, true)),
    bio_grate: t((p) => drawBioGrate(p)),
    bio_back: t((p) => drawBioBack(p, rng)),

    // Bölüm 15: Uzay İstasyonu
    space_floorTop: t((p) => drawSpaceFloor(p, rng, true)),
    space_floor0: t((p) => drawSpaceFloor(p, rng, false)),
    space_floor1: t((p) => drawSpaceFloor(p, rng, false)),
    space_wallTop: t((p) => drawSpaceWall(p, rng, true, false)),
    space_wall0: t((p) => drawSpaceWall(p, rng, false, false)),
    space_wall1: t((p) => drawSpaceWall(p, rng, false, false)),
    space_fake: t((p) => drawSpaceWall(p, rng, false, true)),
    space_catwalk: t((p) => drawSpaceCatwalk(p)),
    space_back: t((p) => drawSpaceBack(p, rng)),

    // Bölüm 16: Omega Reaktör
    omega_floorTop: t((p) => drawOmegaFloor(p, rng, true)),
    omega_floor0: t((p) => drawOmegaFloor(p, rng, false)),
    omega_floor1: t((p) => drawOmegaFloor(p, rng, false)),
    omega_wallTop: t((p) => drawOmegaWall(p, rng, true, false)),
    omega_wall0: t((p) => drawOmegaWall(p, rng, false, false)),
    omega_wall1: t((p) => drawOmegaWall(p, rng, false, false)),
    omega_fake: t((p) => drawOmegaWall(p, rng, false, true)),
    omega_grate: t((p) => drawOmegaGrate(p)),
    omega_back: t((p) => drawOmegaBack(p, rng)),
  };
}
