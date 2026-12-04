// BONUS 1 — ALTIN HAZINE ODASI (Kısım 1'in 24 kristali toplanınca açılır; kampanya sırası dışı)
// Kısa, hızlı ve altın dolu: gökten altın yağar, tek yönlü platformlardan oluşan bir "altın koşusu",
// iki dalgalı hazine bekçisi pususu, dikenli çukur üstünde hareketli platformlar ve kilitli son arena.
//   A) Hazine girişi (başlangıç + Milo'nun dükkânı)
//   B) Altın koşusu: yükselip alçalan platformlar, her biri altın dolu · zıplama pedi kısa yolu
//   C) Bekçi pususu (iki dalga)
//   D) Dikenli çukur: hareketli platformlar + üst geçit altınları
//   E) Hazine bekçisi arenası (3 dalga) → çıkış kapısı
// Harita 124×24 tile, zemin satırı 16. Arena tavansızdır (üstte yalnız arka duvar).

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';
import { rng } from '../../core/MathUtil.js';

const TS = CONFIG.PHYSICS.TILE;
const GR = 16;

export function buildBonus1() {
  const L = new Level(124, 24, 'bonus1');
  L.title = 'KISIM 1 BONUS: ALTIN HAZINE ODASI';
  L.theme = 'castle';
  L.next = null;
  L.bonus = true;
  L.bonusGold = CONFIG.BONUS.GOLD.bonus1;
  L.completeTitle = 'BONUS TAMAMLANDI!';
  L.completeSubtitle = 'ALTIN HAZINE ODASI';
  L.parTime = 105;
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;

  // Zemin + yan duvarlar + arka duvar
  L.fill(0, GR, 123, 23, S);
  L.fill(0, GR, 123, GR, G);
  L.fill(0, 0, 1, GR - 1, S);
  L.fill(122, 0, 123, GR - 1, S);
  L.fillBack(2, 0, 121, GR - 1, B.STONE);

  // ---------------- A) Hazine girişi (2-19) ----------------
  L.addDecor('torch', 5, 10);
  L.addDecor('banner', 8, 5);
  L.addDecor('torch', 14, 10);
  L.addShop(12, GR);
  L.placeCoins(5, 10, GR, 2);
  L.place('crate', 8, GR);
  L.place('pot', 17, GR);
  L.place('crate', 18, GR);

  // ---------------- B) Altın koşusu (20-45) ----------------
  L.addJumpPad(20, GR, 560);
  const run = [[22, 25, 13], [27, 30, 10], [32, 35, 7], [37, 40, 10], [42, 45, 13]];
  for (const [a, b, row] of run) {
    L.fill(a, row, b, row, O);
    L.placeCoins(a, b, row, 2);
  }
  L.placeCoins(23, 44, GR, 1);
  L.addDecor('torch', 30, 11);
  L.addDecor('torch', 40, 11);
  L.place('pot', 26, GR);
  L.place('crate', 38, GR);

  // ---------------- C) Bekçi pususu (46-70) ----------------
  L.addDecor('banner', 52, 5);
  L.addDecor('banner', 64, 5);
  L.addAmbush('vaultAmbush', 47, { x: 46 * TS, y: 2 * TS, w: 24 * TS, h: 15 * TS }, [
    [
      { type: 'thug', side: 'left' },
      { type: 'thug', side: 'right', delay: 0.2 },
      { type: 'brute', side: 'left', delay: 0.7 },
    ],
    [
      { type: 'gunner', side: 'right' },
      { type: 'shieldbearer', side: 'left', delay: 0.3 },
      { type: 'thug', side: 'right', delay: 0.9 },
    ],
  ], { groundY: GR * TS });
  L.place('barrel', 58, GR);
  L.place('pot', 66, GR);
  L.placeCoins(60, 62, GR, 2);

  // ---------------- D) Dikenli çukur: hareketli platformlar (76-93) ----------------
  L.fill(76, GR, 93, GR + 1, T.EMPTY);
  L.fill(76, GR + 1, 93, GR + 1, T.SPIKE);
  L.fillBack(76, GR, 93, GR + 1, B.STONE);
  L.addPlatform({ path: [{ x: 76 * TS, y: 14 * TS }, { x: 81 * TS, y: 14 * TS }], w: 3 * TS, speed: 46, wait: 0.4 });
  L.addPlatform({ path: [{ x: 82 * TS, y: 12 * TS }, { x: 87 * TS, y: 13 * TS }], w: 3 * TS, speed: 48, wait: 0.4 });
  L.addPlatform({ path: [{ x: 88 * TS, y: 14 * TS }, { x: 92 * TS, y: 14 * TS }], w: 3 * TS, speed: 50, wait: 0.4 });
  // Üst geçit (cesurlar için): altın dolu
  L.fill(78, 8, 82, 8, O);
  L.fill(85, 8, 89, 8, O);
  L.placeCoins(78, 82, 8, 2);
  L.placeCoins(85, 89, 8, 2);
  L.placeCoins(94, 97, GR, 2);
  L.addDecor('torch', 74, 10);
  L.addDecor('torch', 95, 10);

  // ---------------- E) Hazine bekçisi arenası (100-120) ----------------
  L.fill(104, 13, 107, 13, O);
  L.fill(113, 13, 116, 13, O);
  L.fill(108, 10, 111, 10, O);
  L.placeCoins(104, 107, 13, 1);
  L.placeCoins(113, 116, 13, 1);
  L.arenas.push({
    id: 'vaultFinal',
    go: 'none',   // cikis kapisi hemen yaninda: GO isareti anlamsiz
    trigger: { x: 99 * TS, y: 3 * TS, w: 2 * TS, h: 13 * TS },
    bounds: { x: 100 * TS, y: 3 * TS, w: 20 * TS, h: 14 * TS },
    groundY: GR * TS,
    waves: [
      [
        { type: 'thug', side: 'left' },
        { type: 'thug', side: 'right', delay: 0.3 },
        { type: 'gunner', side: 'left', delay: 0.8 },
        { type: 'ninja', side: 'drop', delay: 1.2 },
      ],
      [
        { type: 'brute', side: 'right' },
        { type: 'shieldbearer', side: 'left', delay: 0.5 },
        { type: 'gunner', side: 'right', delay: 1.0 },
        { type: 'bomber', side: 'drop', delay: 1.4 },
      ],
      [
        { type: 'brute', side: 'left' },
        { type: 'ninja', side: 'right', delay: 0.4 },
        { type: 'volatile', side: 'right', delay: 0.9 },
        { type: 'thug', side: 'drop', delay: 1.3 },
        { type: 'hooker', side: 'left', delay: 1.7 },
      ],
    ],
  });
  L.setExit(120, GR);
  L.addDecor('banner', 102, 5);
  L.addDecor('banner', 118, 5);

  L.spawn = { x: 4 * TS, y: GR * TS - 26 };
  L.groundY = GR * TS;
  L.parallaxRef = 0;

  L.signs = [
    { x: 3 * TS, y: 11 * TS, text: 'ALTIN YAGIYOR! TOPLA!' },
    { x: 21 * TS, y: 11 * TS, text: 'PED: ALTIN KOSUSU' },
    { x: 75 * TS, y: 11 * TS, text: 'UST GECIT: EKSTRA ALTIN' },
  ];

  // Altın yağmuru: gökten sınırlı sayıda gerçek altın düşer; ekrana altın tozu ve sıcak bir ton biner.
  L.script = {
    rained: 0,
    acc: 0,
    init() {
      this.rained = 0;
      this.acc = 0;
    },
    update(scene, dt) {
      const p = scene.player;
      if (!p.alive || this.rained >= CONFIG.BONUS.RAIN_MAX) return;
      this.acc += dt;
      if (this.acc < 0.5) return;
      this.acc = 0;
      const x = Math.max(3 * TS, Math.min(120 * TS, p.cx + rng.range(-170, 170)));
      const y = Math.max(8, p.y - 120);
      scene.pickups.spawn('coin', x, y, 0);
      this.rained++;
    },
    renderWorld(r, scene, cam) {
      const t = scene.game.time;
      for (let i = 0; i < 26; i++) {
        const x = cam.x + ((i * 59 + 11) % 384);
        const y = cam.y + ((t * (46 + (i % 5) * 9) + i * 41) % 230) - 8;
        r.setAlpha(0.55);
        r.rect(Math.floor(x), Math.floor(y), 1, 3, i % 3 === 0 ? PAL.white : PAL.gold);
      }
      r.setAlpha(1);
    },
    renderScreen(r) {
      r.fadeOverlay(0.07, PAL.bonusGoldBand);
    },
  };
  return L;
}
