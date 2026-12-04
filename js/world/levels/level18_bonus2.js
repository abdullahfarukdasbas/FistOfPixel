// BONUS 2 — OMEGA SİMÜLASYONU (Kısım 2'nin 24 kristali toplanınca açılır; kampanya sırası dışı)
// Dijital ızgara görünümlü kısa bir antrenman: Kısım 2 düşman karması (dron, ninja, nişancı, kancacı, patlayan,
// kalkancı), düşük yerçekimli lazer koridoru, zıplama pedli çıkış rampası ve sondaki sıkı arena.
//   A) Simülasyon girişi (başlangıç + dükkân)
//   B) Dron / ninja pususu
//   C) Düşük yerçekimi + zamanlı ve hareketli lazerler (altın platformlar)
//   D) Kancacı / patlayan / kalkancı pususu, zıplama pedi rampası
//   E) Sıkı final arenası (4 dalga) → çıkış kapısı
// Harita 132×28 tile, zemin satırı 18. Arena tavansızdır.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';

const TS = CONFIG.PHYSICS.TILE;
const GR = 18;

export function buildBonus2() {
  const L = new Level(132, 28, 'bonus2');
  L.title = 'KISIM 2 BONUS: OMEGA SIMULASYONU';
  L.theme = 'neon_city';
  L.next = null;
  L.bonus = true;
  L.bonusGold = CONFIG.BONUS.GOLD.bonus2;
  L.completeTitle = 'BONUS TAMAMLANDI!';
  L.completeSubtitle = 'OMEGA SIMULASYONU';
  L.parTime = 130;
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;

  L.fill(0, GR, 131, 27, S);
  L.fill(0, GR, 131, GR, G);
  L.fill(0, 0, 1, GR - 1, S);
  L.fill(130, 0, 131, GR - 1, S);
  L.fillBack(2, 0, 129, GR - 1, B.STONE);

  // ---------------- A) Simülasyon girişi (2-19) ----------------
  L.addDecor('spaceWindow', 8, 9);
  L.addDecor('spaceWindow', 15, 9);
  L.addShop(14, GR);
  L.placeCoins(5, 9, GR, 2);
  L.place('crate', 10, GR);
  L.place('barrel', 18, GR);

  // ---------------- B) Dron / ninja pususu (20-44) ----------------
  L.addAmbush('simAmbush1', 22, { x: 20 * TS, y: 3 * TS, w: 25 * TS, h: 16 * TS }, [
    [
      { type: 'drone', side: 'drop' },
      { type: 'ninja', side: 'left', delay: 0.4 },
      { type: 'gunner', side: 'right', delay: 0.9 },
    ],
    [
      { type: 'hooker', side: 'right' },
      { type: 'ninja', side: 'left', delay: 0.4 },
      { type: 'drone', side: 'drop', delay: 0.9 },
    ],
  ], { groundY: GR * TS });
  L.addDecor('spaceWindow', 30, 9);
  L.addDecor('spaceWindow', 38, 9);
  L.placeCoins(33, 36, GR, 2);

  // ---------------- C) Düşük yerçekimi + lazer koridoru (46-84) ----------------
  L.addLowGravity(46, 84, 3, GR + 1);
  L.addLaser(52, 3, GR, { off: 1.4, on: 0.9, offset: 0 });
  L.addLaser(58, 3, GR, { off: 1.4, on: 0.9, offset: 0.7 });
  L.addLaser(64, 3, GR, { off: 1.4, on: 0.9, offset: 1.4 });
  L.addMovingLaser(68, 80, 3, GR, { speed: 44, off: 1.2, on: 1.3, offset: 0.3 });
  for (const [a, b, row] of [[54, 56, 12], [60, 62, 9], [66, 69, 12], [72, 75, 8]]) {
    L.fill(a, row, b, row, O);
    L.placeCoins(a, b, row, 2);
  }
  L.placeCoins(48, 50, GR, 2);
  L.placeCoins(76, 82, GR, 1);
  L.addDecor('spaceWindow', 56, 6);

  // ---------------- D) Kancacı / patlayan / kalkancı pususu + pedli rampa (86-107) ----------------
  L.addAmbush('simAmbush2', 86, { x: 85 * TS, y: 3 * TS, w: 22 * TS, h: 16 * TS }, [
    [
      { type: 'volatile', side: 'left' },
      { type: 'shieldbearer', side: 'right', delay: 0.4 },
      { type: 'hooker', side: 'left', delay: 1.0 },
    ],
    [
      { type: 'drone', side: 'drop' },
      { type: 'drone', side: 'drop', delay: 0.5 },
      { type: 'ninja', side: 'right', delay: 0.9 },
      { type: 'brute', side: 'left', delay: 1.3 },
    ],
  ], { groundY: GR * TS });
  L.addJumpPad(92, GR, 560);
  L.fill(94, 14, 97, 14, O);
  L.fill(99, 10, 102, 10, O);
  L.placeCoins(94, 97, 14, 2);
  L.placeCoins(99, 102, 10, 2);
  L.addDecor('spaceWindow', 88, 9);
  L.addDecor('spaceWindow', 103, 9);

  // ---------------- E) Sıkı final arenası (109-127) ----------------
  L.fill(112, 14, 115, 14, O);
  L.fill(121, 14, 124, 14, O);
  L.arenas.push({
    id: 'omegaSim',
    go: 'none',   // cikis kapisi hemen yaninda: GO isareti anlamsiz
    trigger: { x: 108 * TS, y: 3 * TS, w: 2 * TS, h: 15 * TS },
    bounds: { x: 109 * TS, y: 4 * TS, w: 18 * TS, h: 15 * TS },
    groundY: GR * TS,
    waves: [
      [
        { type: 'ninja', side: 'left' },
        { type: 'ninja', side: 'right', delay: 0.3 },
        { type: 'gunner', side: 'right', delay: 0.9 },
      ],
      [
        { type: 'shieldbearer', side: 'left' },
        { type: 'hooker', side: 'right', delay: 0.4 },
        { type: 'drone', side: 'drop', delay: 0.9 },
        { type: 'volatile', side: 'right', delay: 1.4 },
      ],
      [
        { type: 'brute', side: 'right' },
        { type: 'brute', side: 'left', delay: 0.5 },
        { type: 'gunner', side: 'drop', delay: 1.0 },
        { type: 'ninja', side: 'drop', delay: 1.4 },
      ],
      [
        { type: 'shieldbearer', side: 'right' },
        { type: 'hooker', side: 'left', delay: 0.3 },
        { type: 'volatile', side: 'left', delay: 0.8 },
        { type: 'drone', side: 'drop', delay: 1.2 },
        { type: 'ninja', side: 'right', delay: 1.6 },
      ],
    ],
  });
  L.setExit(128, GR);

  L.spawn = { x: 4 * TS, y: GR * TS - 26 };
  L.groundY = GR * TS;
  L.parallaxRef = 0;

  L.signs = [
    { x: 3 * TS, y: 13 * TS, text: 'SIMULASYON BASLADI' },
    { x: 47 * TS, y: 13 * TS, text: 'DUSUK YERCEKIMI + LAZER' },
    { x: 108 * TS, y: 13 * TS, text: 'SON TEST' },
  ];

  // Dijital ızgara: arka planda ince hatlar + süzülen tarama çizgisi; ekrana soğuk koyu ton.
  L.script = {
    renderBack(r, scene, cam) {
      const t = scene.game.time;
      r.setAlpha(0.16);
      const x0 = Math.floor(cam.x / 16) * 16;
      for (let x = x0; x < cam.x + 400; x += 16) r.rect(x, cam.y, 1, 216, PAL.gridLine);
      const y0 = Math.floor(cam.y / 16) * 16;
      for (let y = y0; y < cam.y + 232; y += 16) r.rect(cam.x, y, 384, 1, PAL.gridLine);
      r.setAlpha(0.3);
      r.rect(cam.x, Math.floor(cam.y + ((t * 55) % 216)), 384, 1, PAL.neonCyan);
      r.setAlpha(1);
    },
    renderScreen(r) {
      r.fadeOverlay(0.1, PAL.gridDark);
    },
  };
  return L;
}
