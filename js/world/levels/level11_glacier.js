// BÖLÜM 11 — BUZUL ZİRVESİ (F2 pilot yeniden tasarım: TIRMANIŞ → KOVALAMACA)
// 1. yarı: dağın yamacında zikzak buz terasları (sarkıtlar, kilitsiz pusular) ile zirveye tırmanış.
// Zirve kampı: Milo'nun dükkanı + anten tepesinde kristal. Kampın sonunda alarm → ÇIĞ!
// 2. yarı: yokuş aşağı kaçış. Çığ duvarı arkadan gelir (yakalarsa hasar + ileri savurma, gerisindeki
// düşmanları yutar), önde düşmanlar ve buz yarıkları; teleferik istasyonunda çığ durur → çıkış.
// Kristaller: 1) S3 terasının sonundaki çatlak buz duvarlı mağara · 2) iniş yolunun üstünde süzülen
// buz platformu (zaman kaybettirir) · 3) zirve anteninin tepesi.
// Harita 206×40 tile. Tek kilitli arena: teleferik istasyonundaki mini boss (Kar Arabalı Komutan, tile 181-205).

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';

const TS = CONFIG.PHYSICS.TILE;
const BASE = 36;     // tırmanış tabanı
const SUMMIT = 11;   // zirve kampı

/** Kalın teras (2 satır): üst satır isteğe bağlı buz. */
function slab(L, x0, x1, row, ice = false) {
  L.fill(x0, row, x1, row + 1, T.STONE);
  if (ice) L.addIce(x0, row, x1, row);
}

export function buildGlacier() {
  const L = new Level(206, 40, 'glacier');
  L.title = 'BOLUM 11: BUZUL ZIRVESI';
  L.theme = 'glacier';
  L.next = 'neoncity';
  const G = T.GROUND;
  const O = T.ONEWAY;

  // ======================= 1. YARI: TIRMANIŞ (0-51) =======================
  L.fill(0, BASE, 51, 39, G);
  L.addDecor('crystal', 4, BASE - 1);
  L.place('crate', 7, BASE);
  L.place('pot', 9, BASE);

  // Zikzak teraslar + ara basamaklar (her biri tek zıplamayla)
  slab(L, 18, 46, 31, false);
  L.addIce(30, 31, 40, 31);
  L.fill(12, 34, 15, 34, O);
  slab(L, 2, 28, 26);
  L.fill(31, 28, 33, 28, O);
  slab(L, 22, 51, 21, false);
  L.addIce(36, 21, 44, 21);
  L.fill(16, 23, 19, 23, O);
  slab(L, 4, 34, 16);
  L.fill(37, 18, 40, 18, O);
  L.fill(21, 13, 23, 13, O);

  // Terasların altından sarkan buz sarkıtları
  L.addIcicle(21, 27, 31);
  L.addIcicle(25, 27, 31);
  L.addIcicle(27, 17, 21);
  L.addIcicle(32, 17, 21);
  L.placeCoins(5, 9, 26, 1);
  L.placeCoins(8, 12, 16, 1);
  L.place('pickup:apple', 3, 26);

  // Pusular (kilitsiz): teraslarda bekleyen dağ haydutları
  L.addAmbush('glacierAmbush1', 24, { x: 16 * TS, y: 23 * TS, w: 32 * TS, h: 10 * TS }, [
    [
      { type: 'thug', side: 'fixed', x: 42 * TS, y: 31 * TS },
      { type: 'bomber', side: 'fixed', x: 45 * TS, y: 31 * TS, delay: 0.5 },
      { type: 'volatile', side: 'fixed', x: 43 * TS, y: 31 * TS, delay: 0.9 },
    ],
  ], { groundY: 31 * TS });
  L.addAmbush('glacierAmbush2', 26, { x: 20 * TS, y: 13 * TS, w: 32 * TS, h: 10 * TS }, [
    [
      { type: 'ninja', side: 'fixed', x: 40 * TS, y: 21 * TS },
      { type: 'gunner', side: 'fixed', x: 48 * TS, y: 21 * TS, delay: 0.4 },
    ],
    [
      { type: 'drone', side: 'fixed', x: 44 * TS, y: 17 * TS },
      { type: 'shieldbearer', side: 'fixed', x: 43 * TS, y: 21 * TS, delay: 0.4 },
    ],
  ], { groundY: 21 * TS });

  // Kristal 1: S3'ün sonundaki çatlak buz duvarlı mağara (dağ kütlesinin içi)
  // (kütle aşağıda doldurulur; mağara sonra oyulur)

  // ======================= ZİRVE KAMPI (26-88) =======================
  L.fill(26, SUMMIT, 51, SUMMIT + 1, T.STONE);
  L.fill(52, SUMMIT, 88, 39, G);          // dağ kütlesi
  L.fill(52, 18, 60, 20, T.EMPTY);         // mağara
  L.fillBack(52, 18, 60, 20, B.STONE);
  L.addCrackedWall(52, 18, 1, 3, 24);
  L.addCrystal(58, 21);
  L.placeCoins(54, 56, 21, 1);

  L.addShop(62, SUMMIT);
  L.addDecor('crystal', 57, SUMMIT - 1);
  L.addDecor('crystal', 70, SUMMIT - 1);
  L.place('pickup:chicken', 67, SUMMIT);
  L.place('crate', 72, SUMMIT);
  // Anten (kristal 3)
  L.fill(74, 8, 76, 8, O);
  L.fill(78, 5, 81, 5, O);
  L.addCrystal(80, 5);
  L.addWind(56, 88, 2, SUMMIT - 1, -1, { push: 60, off: 2.6, on: 1.8 });

  // ======================= 2. YARI: ÇIĞ KOVALAMACASI (88-189) =======================
  const steps = [
    [89, 95, 11], [96, 103, 13], [104, 111, 15],
    [114, 121, 17], [122, 129, 19], [130, 137, 21],
    [140, 147, 23], [148, 155, 26], [156, 163, 29],
    [166, 173, 32], [174, 205, BASE],
  ];
  for (const [x0, x1, row] of steps) L.fill(x0, row, x1, 39, G);
  L.addIce(96, 13, 103, 13);
  L.addIce(122, 19, 129, 19);
  L.addIce(148, 26, 155, 26);
  L.addIce(166, 32, 173, 32);
  // Kristal 2: yolun üstünde süzülen buz platformu
  L.fill(124, 15, 127, 15, O);
  L.addCrystal(126, 15);
  L.placeCoins(106, 109, 15, 1);
  L.placeCoins(142, 145, 23, 1);
  L.place('barrel', 118, 17);
  L.place('pot', 160, 29);

  // Yoldaki düşmanlar: kovalamaca başlarken iner (çığ gerisindekileri yutar)
  L.addAmbush('glacierRun', 87, { x: 86 * TS, y: 2 * TS, w: 104 * TS, h: 38 * TS }, [
    [
      { type: 'thug', side: 'fixed', x: 108 * TS, y: 15 * TS },
      { type: 'brute', side: 'fixed', x: 134 * TS, y: 21 * TS, delay: 0.3 },
      { type: 'ninja', side: 'fixed', x: 152 * TS, y: 26 * TS, delay: 0.5 },
      { type: 'bomber', side: 'fixed', x: 170 * TS, y: 32 * TS, delay: 0.7 },
    ],
  ], { groundY: 15 * TS });

  L.setChase('avalanche', 86, 66, 177, { ...CONFIG.LEVEL_TUNING.CHASE.glacier, banner: 'CIG! KAC!' });

  // Teleferik istasyonu: çığ 177'de durur; geçit nöbetçisi MİNİ BOSS "Kar Arabalı Komutan" (kilitli arena, 24 tile)
  L.place('pickup:chicken', 180, BASE);
  L.arenas.push({
    id: 'glacierBoss',
    boss: true,
    trigger: { x: 184 * TS, y: (BASE - 10) * TS, w: 2 * TS, h: 12 * TS },
    bounds: { x: 181 * TS, y: (BASE - 12) * TS, w: 24 * TS, h: 16 * TS },
    groundY: BASE * TS,
    waves: [[{ type: 'snowcart', side: 'fixed', x: 199 * TS }]],
  });
  L.setExit(201, BASE);

  L.spawn = { x: 2 * TS, y: BASE * TS - 26 };
  L.parallaxRef = L.pixelH - CONFIG.VIEW_H;
  L.groundY = BASE * TS - L.parallaxRef;

  L.signs = [
    { x: 9 * TS, y: 31 * TS, text: 'ZIRVEYE TIRMAN' },
    { x: 9 * TS, y: 31 * TS + 8, text: 'SARKITLARA DIKKAT!' },
    { x: 47 * TS, y: 17 * TS + 6, text: 'BU BUZ CATLAK ->' },
    { x: 62 * TS, y: 6 * TS, text: 'ZIRVE KAMPI' },
    { x: 62 * TS, y: 6 * TS + 8, text: 'W: ALISVERIS' },
    { x: 84 * TS, y: 7 * TS, text: 'DIKKAT: CIG BOLGESI' },
    { x: 178 * TS, y: 33 * TS, text: 'DIKKAT: ISTASYON NOBETCISI' },
    { x: 197 * TS, y: 33 * TS, text: 'TELEFERIK  W: GIR' },
  ];
  return L;
}
