// FAZ 4 — Kale teması ve ortak bölüm tile'ları / dekorları.
// Tümü offscreen canvas üzerinde Pen (fillRect tabanlı) yardımcılarıyla prosedürel çizilir.
//   castle_floorTop / castle_floor0-1   : kale döşemesi (yüzey + iç dolgu)
//   castle_brick0-1 / castle_brickTop   : kale tuğla duvarı
//   castle_back                         : koyu iç duvar (arka plan katmanı)
//   castle_cracked / tile_cracked       : kırılabilir çatlak duvar (kale / köy)
//   castle_fake                         : sahte gizli duvar (içinden geçilir; ince ipucu çatlağı)
//   deco_torch, torch_f0-2              : duvar meşalesi + 3 karelik alev
//   deco_chain, deco_banner, deco_window: zincir, sancak, kemerli pencere
//   crusher_block, crusher_rod          : düşen tavan / ezici tuzağı

import { PAL } from '../Palette.js';
import { buildSprite } from '../SpriteFactory.js';
import { RNG } from '../../core/MathUtil.js';

const TILE = 16;

function speckle(p, rng, count, colors, x0 = 0, y0 = 0, w = TILE, h = TILE) {
  for (let i = 0; i < count; i++) p.px(x0 + rng.int(0, w - 1), y0 + rng.int(0, h - 1), rng.pick(colors));
}

// ----------------------------- Tile'lar -----------------------------

/** Büyük, düzensiz kale tuğlaları (köy taşından daha iri ve koyu). */
function drawCastleBrick(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.cMortar);
  // Üç sıra: 5 + 5 + 6 piksel yükseklik, kaydırmalı derzler
  const rows = [
    { y: 0, h: 5, cuts: [0, 9] },
    { y: 5, h: 5, cuts: [-3, 5, 12] },
    { y: 10, h: 6, cuts: [0, 7] },
  ];
  for (const row of rows) {
    const cuts = [...row.cuts, 16];
    for (let i = 0; i < cuts.length - 1; i++) {
      const x0 = Math.max(0, cuts[i]);
      const x1 = Math.min(TILE, cuts[i + 1]);
      const w = x1 - x0 - 1;
      if (w <= 0) continue;
      p.rect(x0, row.y, w, row.h - 1, PAL.cStone);
      p.rect(x0, row.y, w, 1, PAL.cStoneLight);
      p.rect(x0, row.y + row.h - 2, w, 1, PAL.cStoneDark);
      if (cuts[i] >= 0) p.rect(x0, row.y, 1, row.h - 1, PAL.cStoneLight);
    }
  }
  speckle(p, rng, 7, [PAL.cStoneDark, PAL.cStoneDeep, PAL.cStoneLight]);
  if (top) {
    // Taç taşı: düz kapak + yosun
    p.rect(0, 0, TILE, 3, PAL.cStoneLight);
    p.rect(0, 3, TILE, 1, PAL.cStoneDark);
    p.rect(0, 0, TILE, 1, PAL.cFloorLight);
    for (let i = 0; i < 2; i++) p.rect(rng.int(0, 12), 0, rng.int(2, 4), 1, PAL.moss);
  }
}

/** Kale döşemesi: üst yüzeyde büyük kare plakalar, altında kaba dolgu. */
function drawCastleFloor(p, rng, top) {
  p.rect(0, 0, TILE, TILE, PAL.cStoneDeep);
  // Kaba dolgu taşları
  for (let i = 0; i < 5; i++) {
    const x = rng.int(0, 12);
    const y = rng.int(top ? 6 : 0, 13);
    p.rect(x, y, 4, 3, PAL.cStoneDark);
    p.rect(x, y, 4, 1, PAL.cStone);
    p.px(x + 3, y + 2, PAL.cMortar);
  }
  speckle(p, rng, 8, [PAL.cMortar, PAL.cStoneDark]);
  if (top) {
    // Döşeme plakası (6 px kalınlık), ortada derz
    p.rect(0, 0, TILE, 6, PAL.cFloor);
    p.rect(0, 0, TILE, 1, PAL.cFloorLight);
    p.rect(0, 5, TILE, 1, PAL.cFloorDark);
    p.rect(7, 1, 1, 4, PAL.cFloorDark);
    p.px(3, 2, PAL.cFloorLight);
    p.px(11, 3, PAL.cFloorDark);
    p.rect(0, 6, TILE, 1, PAL.cMortar);
  }
}

function drawCastleBack(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.cBackDeep);
  const rows = [
    { y: 0, h: 8, cuts: [0, 8] },
    { y: 8, h: 8, cuts: [-4, 4, 12] },
  ];
  for (const row of rows) {
    const cuts = [...row.cuts, 16];
    for (let i = 0; i < cuts.length - 1; i++) {
      const x0 = Math.max(0, cuts[i]);
      const x1 = Math.min(TILE, cuts[i + 1]);
      const w = x1 - x0 - 1;
      if (w <= 0) continue;
      p.rect(x0, row.y, w, row.h - 1, PAL.cBack);
      p.rect(x0, row.y + row.h - 2, w, 1, PAL.cBackDark);
    }
  }
  speckle(p, rng, 3, [PAL.cBackDark]);
}

/** Çatlak duvar — kırılabileceği belli olsun diye belirgin yarıklar ve dökülen harç. */
function drawCracked(p, rng, castle) {
  if (castle) drawCastleBrick(p, rng, false);
  else drawVillageStone(p, rng);
  const deep = castle ? PAL.cMortar : PAL.mortar;
  const lip = castle ? PAL.cStoneLight : PAL.stoneLight;
  p.line(8, 0, 6, 4, deep);
  p.line(6, 4, 9, 8, deep);
  p.line(9, 8, 5, 12, deep);
  p.line(5, 12, 7, 15, deep);
  p.line(9, 8, 13, 10, deep);
  p.line(6, 4, 2, 6, deep);
  p.px(7, 4, lip);
  p.px(10, 8, lip);
  p.px(6, 12, lip);
  // Eksik parça
  p.rect(11, 2, 3, 2, deep);
  p.rect(2, 11, 2, 2, deep);
}

function drawVillageStone(p, rng) {
  p.rect(0, 0, TILE, TILE, PAL.mortar);
  const bricks = [[0, 0, 8, 8], [8, 0, 8, 8], [-4, 8, 8, 8], [4, 8, 8, 8], [12, 8, 8, 8]];
  for (const [bx, by, bw, bh] of bricks) {
    const x = Math.max(0, bx);
    const w = Math.min(TILE, bx + bw) - x;
    p.rect(x, by, w - 1, bh - 1, PAL.stone);
    p.rect(x, by, w - 1, 1, PAL.stoneLight);
    p.rect(x, by + bh - 2, w - 1, 1, PAL.stoneDark);
    if (bx >= 0) p.rect(x, by, 1, bh - 1, PAL.stoneLight);
  }
  speckle(p, rng, 6, [PAL.stoneDark, PAL.stoneLight]);
}

/** Sahte duvar: normal kale tuğlası, yalnızca dikkatli göze çarpan ince çatlak ipucu. */
function drawFake(p, rng) {
  drawCastleBrick(p, rng, false);
  p.px(4, 6, PAL.cMortar);
  p.px(5, 7, PAL.cMortar);
  p.px(11, 12, PAL.cMortar);
}

// ----------------------------- Dekorlar -----------------------------

function drawTorchBracket(p) {
  // 8×12: duvar plakası + demir kol + kase
  p.rect(2, 4, 4, 8, PAL.iron);
  p.rect(2, 4, 1, 8, PAL.ironLight);
  p.rect(5, 4, 1, 8, PAL.ironDark);
  p.px(4, 6, PAL.ironDark);
  p.px(4, 10, PAL.ironDark);
  // Kase
  p.rect(0, 0, 8, 3, PAL.iron);
  p.rect(0, 0, 8, 1, PAL.ironLight);
  p.rect(1, 3, 6, 1, PAL.ironDark);
  p.rect(3, 3, 2, 2, PAL.iron);
}

/** Alev kareleri: 8×10, her karede farklı dil şekli (titrek animasyon). */
function drawFlame(p, f) {
  const shapes = [
    [[3, 0, 2, 2], [2, 2, 4, 3], [1, 5, 6, 5]],
    [[4, 0, 2, 2], [2, 2, 5, 3], [1, 5, 6, 5]],
    [[2, 1, 2, 2], [1, 3, 5, 3], [1, 5, 6, 5]],
  ];
  for (const [x, y, w, h] of shapes[f]) p.rect(x, y, w, h, PAL.torchOuter);
  const inner = [
    [[3, 2, 2, 3], [2, 5, 4, 4]],
    [[4, 2, 2, 3], [3, 5, 3, 4]],
    [[2, 3, 2, 2], [2, 5, 4, 4]],
  ];
  for (const [x, y, w, h] of inner[f]) p.rect(x, y, w, h, PAL.torchFlame);
  p.rect(3, 6 - (f === 2 ? 1 : 0), 2, 3, PAL.torchCore);
}

function drawChain(p) {
  // 6×8 dikey zincir segmenti (iki halka); üst üste döşenir
  // Yatay halka: içi boş kare (4 kenar ayrı çizilir)
  p.rect(1, 0, 4, 1, PAL.ironLight);
  p.rect(1, 0, 1, 4, PAL.ironLight);
  p.rect(4, 0, 1, 4, PAL.ironDark);
  p.rect(1, 3, 4, 1, PAL.ironDark);
  p.rect(2, 4, 2, 4, PAL.iron);
  p.px(2, 4, PAL.ironLight);
  p.px(3, 7, PAL.ironDark);
}

function drawBanner(p) {
  // 14×30: çubuk + kumaş + kalkan amblemi + çatal uç
  p.rect(0, 0, 14, 2, PAL.woodDark);
  p.rect(0, 0, 14, 1, PAL.woodLight);
  p.rect(1, 2, 12, 22, PAL.banner);
  p.rect(1, 2, 2, 22, PAL.bannerLight);
  p.rect(11, 2, 2, 22, PAL.bannerDark);
  // Çatal (kırlangıç kuyruğu) alt uç
  for (let i = 0; i < 6; i++) {
    p.rect(1 + i, 24 + i, 6 - i, 1, i < 2 ? PAL.banner : PAL.bannerDark);
    p.rect(7, 24 + i, 6 - i, 1, PAL.banner);
  }
  // Altın kenar şeridi
  p.rect(1, 4, 12, 1, PAL.gold);
  // Kalkan amblemi
  p.rect(4, 8, 6, 7, PAL.gold);
  p.rect(5, 15, 4, 2, PAL.gold);
  p.px(6, 17, PAL.gold);
  p.px(7, 17, PAL.gold);
  p.rect(5, 9, 4, 5, PAL.goldDark);
  p.rect(6, 9, 2, 7, PAL.gold);
}

function drawWindow(p) {
  // 16×24 kemerli pencere (gece göğü + parmaklık)
  p.rect(2, 6, 12, 18, PAL.cStoneDark);
  p.rect(4, 2, 8, 4, PAL.cStoneDark);
  p.rect(3, 4, 10, 2, PAL.cStoneDark);
  // İç: koyu gök + yıldız
  p.rect(4, 7, 8, 15, PAL.skyNight[1]);
  p.rect(5, 4, 6, 3, PAL.skyNight[1]);
  p.rect(4, 15, 8, 7, PAL.skyNight[2]);
  p.px(6, 9, PAL.star);
  p.px(10, 13, PAL.star);
  // Parmaklıklar
  p.rect(7, 4, 2, 18, PAL.ironDark);
  p.rect(4, 12, 8, 1, PAL.ironDark);
  // Pervaz
  p.rect(1, 22, 14, 2, PAL.cStoneLight);
  p.rect(1, 23, 14, 1, PAL.cStoneDark);
}

function drawCrusherBlock(p) {
  // 32×24 demir ezici: perçinli gövde, altta dişler
  p.rect(0, 0, 32, 16, PAL.iron);
  p.rect(0, 0, 32, 2, PAL.ironLight);
  p.rect(0, 14, 32, 2, PAL.ironDark);
  p.rect(0, 0, 2, 16, PAL.ironLight);
  p.rect(30, 0, 2, 16, PAL.ironDark);
  // Uyarı şeritleri
  for (let i = 0; i < 4; i++) {
    p.rect(4 + i * 7, 5, 4, 6, PAL.yellow);
    p.rect(4 + i * 7, 10, 4, 1, PAL.goldDark);
  }
  // Perçinler
  for (const x of [3, 28]) for (const y of [3, 12]) {
    p.px(x, y, PAL.ironLight);
    p.px(x + 1, y + 1, PAL.ironDark);
  }
  // Dişler
  for (let i = 0; i < 8; i++) {
    const x = i * 4;
    p.rect(x, 16, 4, 2, PAL.ironDark);
    p.rect(x + 1, 18, 2, 4, PAL.metalDark);
    p.px(x + 1, 18, PAL.metal);
    p.px(x + 1, 22, PAL.metalLight);
    p.px(x + 2, 23, PAL.metalLight);
  }
}

function drawCrusherRod(p) {
  // 8×8 dikey piston segmenti
  p.rect(1, 0, 6, 8, PAL.ironDark);
  p.rect(2, 0, 2, 8, PAL.ironLight);
  p.rect(5, 0, 1, 8, PAL.iron);
  p.rect(0, 6, 8, 2, PAL.iron);
  p.rect(0, 6, 8, 1, PAL.ironLight);
}

function drawCrusherMount(p) {
  // 16×6 tavan bağlantı plakası
  p.rect(0, 0, 16, 6, PAL.iron);
  p.rect(0, 5, 16, 1, PAL.ironDark);
  p.rect(0, 0, 16, 1, PAL.ironLight);
  p.px(2, 2, PAL.ironLight);
  p.px(13, 2, PAL.ironLight);
}

export function buildCastleSprites(seed = 4242) {
  const rng = new RNG(seed);
  const t = (fn) => buildSprite(TILE, TILE, fn, { outline: null });
  const raw = (w, h, fn) => buildSprite(w, h, fn, { outline: null });
  const out = {
    castle_floorTop: t((p) => drawCastleFloor(p, rng, true)),
    castle_floor0: t((p) => drawCastleFloor(p, rng, false)),
    castle_floor1: t((p) => drawCastleFloor(p, rng, false)),
    castle_brick0: t((p) => drawCastleBrick(p, rng, false)),
    castle_brick1: t((p) => drawCastleBrick(p, rng, false)),
    castle_brickTop: t((p) => drawCastleBrick(p, rng, true)),
    castle_back: t((p) => drawCastleBack(p, rng)),
    castle_cracked: t((p) => drawCracked(p, rng, true)),
    castle_fake: t((p) => drawFake(p, rng)),
    tile_cracked: t((p) => drawCracked(p, rng, false)),
    deco_torch: buildSprite(8, 12, drawTorchBracket),
    deco_chain: raw(6, 8, drawChain),
    deco_banner: buildSprite(14, 30, drawBanner),
    deco_window: raw(16, 24, drawWindow),
    crusher_block: buildSprite(32, 24, drawCrusherBlock),
    crusher_rod: raw(8, 8, drawCrusherRod),
    crusher_mount: raw(16, 6, drawCrusherMount),
  };
  for (let f = 0; f < 3; f++) out[`torch_f${f}`] = raw(8, 10, (p) => drawFlame(p, f));
  return out;
}
