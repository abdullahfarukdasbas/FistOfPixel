// BÖLÜM 7 — GÖKYÜZÜ KULESİ (F3 yeniden tasarım: TIRMANIŞ, kilitli arena yok)
// Hedef: zirveye çık.
//   A) Kule avlusu (en alt): SAHTE ZEMİN — çatlak görünümlü taşların altında Kristal 1
//   B) Dış iskeleler: zikzak tırmanış, aralıklı RÜZGAR, ninja pusuları (kilitsiz, iskelelere iner)
//      Kristal 2: rüzgârın savurduğu uzak dış çıkıntı (esintiyle birlikte zıpla)
//   C) Asansör sahanlığı: Milo'nun dükkânı ASANSÖR ÖNCESİ
//   D) ASANSÖR YOLCULUĞU (unutulmaz an): kulenin dışında açık asansör; şimşek çakarken iki durakta
//      düşmanlar platforma iner → temizlenmeden asansör kalkmaz (S7)
//   E) Zirve: rüzgârlı tepe, bayrak direği (tepesinde Kristal 3), çıkış kapısı → Bölüm 8
// Harita 64×80 tile. Paralaks dikey referansı en alttaki kamera konumudur.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';

const TS = CONFIG.PHYSICS.TILE;
const BASE = 76;    // avlu zemini
const LAND = 46;    // asansör sahanlığı
const TOP = 12;     // zirve

export function buildSkyTower() {
  const L = new Level(64, 80, 'skytower');
  L.title = 'BOLUM 7: GOKYUZU KULESI';
  L.theme = 'sky_tower';
  L.next = 'citadel';
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;

  // ---------------- Kule gövdesi + avlu ----------------
  L.fill(0, BASE, 63, 79, G);
  L.fill(36, TOP, 63, BASE - 1, S);          // kule gövdesi (sağda)
  L.fill(14, TOP, 35, TOP + 1, S);           // zirve köprüsü (asansörden kuleye)
  L.fill(0, BASE - 8, 0, BASE - 1, S);       // avlu korkuluğu

  // ---------------- A) Avlu + sahte zemin (Kristal 1) ----------------
  L.fill(30, BASE, 33, BASE, T.SECRET);
  L.addSecret(30, BASE, 4, 3, { silent: true });
  L.fill(30, BASE + 1, 33, BASE + 2, T.EMPTY);
  L.fillBack(30, BASE + 1, 33, BASE + 2, B.STONE);
  L.addCrystal(32, BASE + 3);
  L.placeCoins(30, 31, BASE + 3, 1);
  L.place('crate', 13, BASE);
  L.place('pot', 27, BASE);

  // ---------------- B) Dış iskeleler (satır 49-73) ----------------
  // Son iki basamak sahanlığın SOLUNDA (eskiden x 20 satır 49 sahanlığın taş tabanının altındaydı → yukarı çıkılamıyordu):
  // 20,55 → 15,52 → 10,49 → sahanlık / asansör (satır 46)
  const steps = [[10, 73], [16, 70], [22, 67], [16, 64], [9, 61], [14, 58], [20, 55], [15, 52], [10, 49]];
  for (const [x, row] of steps) L.fill(x, row, x + 4, row, O);
  L.addWind(2, 35, 62, 69, -1, { push: 72, off: 2.3, on: 2.0, offset: 0.4 });
  L.addWind(2, 35, 50, 60, -1, { push: 92, off: 2.0, on: 2.2, offset: 1.2 });
  // Kristal 2: rüzgârın savurduğu uzak dış çıkıntı (esintide sola zıpla)
  L.fill(2, 56, 4, 56, O);
  L.addCrystal(3, 56);
  L.placeCoins(17, 19, 64, 1);
  L.place('pickup:apple', 22, 55);
  L.arenas.push({
    id: 'scaffold1', lock: false, ambush: true,
    trigger: { x: 2 * TS, y: 65 * TS, w: 34 * TS, h: 2 * TS },
    bounds: { x: 2 * TS, y: 52 * TS, w: 34 * TS, h: 26 * TS },
    groundY: BASE * TS,
    waves: [[
      { type: 'ninja', side: 'fixed', x: 18 * TS, y: 64 * TS },
      { type: 'gunner', side: 'fixed', x: 11 * TS, y: 61 * TS, delay: 0.5 },
      { type: 'ninja', side: 'drop', delay: 1.1 },
    ]],
  });
  L.arenas.push({
    id: 'scaffold2', lock: false, ambush: true,
    trigger: { x: 2 * TS, y: 53 * TS, w: 34 * TS, h: 2 * TS },
    bounds: { x: 2 * TS, y: 38 * TS, w: 34 * TS, h: 20 * TS },
    groundY: LAND * TS,
    waves: [[
      { type: 'ninja', side: 'fixed', x: 12 * TS, y: 49 * TS },
      { type: 'gunner', side: 'fixed', x: 31 * TS, y: LAND * TS, delay: 0.4 },
      { type: 'ninja', side: 'drop', delay: 0.9 },
    ]],
  });

  // ---------------- C) Asansör sahanlığı + dükkân ----------------
  L.fill(16, LAND, 35, LAND + 1, S);
  L.addShop(29, LAND);
  L.place('pickup:chicken', 20, LAND);

  // ---------------- D) Asansör (S7): x 4-13, satır 46 → 12 ----------------
  L.addLift('towerLift', 4, 10, LAND, TOP, [
    {
      row: 34, banner: 'ASANSOR DURDU! SAVUN!',
      waves: [
        [
          { type: 'ninja', side: 'drop' },
          { type: 'thug', side: 'drop', delay: 0.5 },
        ],
        [
          { type: 'gunner', side: 'drop' },
          { type: 'ninja', side: 'drop', delay: 0.6 },
        ],
      ],
    },
    {
      row: 22, banner: 'YINE DURDU! SAVUN!',
      waves: [
        [
          { type: 'ninja', side: 'drop' },
          { type: 'ninja', side: 'drop', delay: 0.3 },
          { type: 'gunner', side: 'drop', delay: 0.9 },
        ],
        [
          { type: 'brute', side: 'drop' },
          { type: 'ninja', side: 'drop', delay: 0.8 },
        ],
      ],
    },
  ], { speed: 36 });

  // ---------------- E) Zirve: rüzgâr, bayrak (Kristal 3), çıkış ----------------
  L.addWind(14, 50, 4, TOP - 1, -1, { push: 70, off: 2.6, on: 1.8, offset: 0 });
  L.fill(44, 9, 47, 9, O);
  L.fill(40, 6, 42, 6, O);
  L.fill(40, 3, 42, 3, O);                   // bayrak direğinin tepesi
  L.addCrystal(41, 3);
  L.place('pickup:chicken', 52, TOP);
  L.setExit(59, TOP);

  L.spawn = { x: 2 * TS, y: BASE * TS - 26 };
  L.parallaxRef = L.pixelH - CONFIG.VIEW_H;
  L.groundY = BASE * TS - L.parallaxRef;

  // Bayrak direği + dalgalanan sancak (zirvenin simgesi)
  L.script = {
    renderWorld(r, scene) {
      const t = scene.game.time;
      const px = 41 * TS + 7;
      r.rect(px, 3 * TS + 6, 2, (TOP - 3) * TS - 6, PAL.metalDark);
      r.rect(px, 3 * TS + 6, 1, (TOP - 3) * TS - 6, PAL.metalLight);
      for (let i = 0; i < 14; i++) {
        const off = Math.round(Math.sin(t * 7 + i * 0.6) * 1.5);
        r.rect(px + 2 + i, 7 * TS + 2 + off, 1, 9 - Math.floor(i / 4), i % 4 < 2 ? PAL.bandana : PAL.bandanaShade);
      }
    },
  };

  L.signs = [
    { x: 14 * TS, y: 69 * TS, text: 'GOKYUZU KULESI: ZIRVEYE CIK' },
    { x: 32 * TS, y: 73 * TS, text: 'BU TASLAR CATLAK...' },
    { x: 28 * TS, y: 63 * TS, text: 'RUZGAR SOLA ITER!' },
    { x: 8 * TS, y: 55 * TS, text: '<- ESINTIYLE ZIPLA' },
    { x: 26 * TS, y: 39 * TS + 8, text: 'ASANSOR <-  USTUNE BAS' },
    { x: 29 * TS, y: 40 * TS + 8, text: 'BULUT DUKKANI' },
    { x: 50 * TS, y: 7 * TS, text: 'ZIRVE!' },
  ];
  return L;
}
