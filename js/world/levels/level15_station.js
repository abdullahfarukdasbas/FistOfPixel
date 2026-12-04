// BÖLÜM 15 — UZAY İSTASYONU (F2 pilot yeniden tasarım: DÖNGÜ / MERKEZ)
// Hedef: KONTROL PANELİ'ni aç (çıkış kilitli). Kontrol odası kenetlenme bölmesinin hemen sağında ama
// kapısı kapalı → istasyonun ETRAFINDAN dolaşmak gerekir:
//   1) Kenetlenme bölmesi (başlangıç) → sola: hareketli lazer koridoru
//   2) Hava kilidi: ŞALTER → BASINÇ KAYBI! (her şey açılan zemin kapağına doğru çekilir) → dış gövde
//   3) Dış gövde (düşük yerçekimi): yürüyüş yolu boşlukları, süzülen enkaz, dron pususu, tek kilitli arena
//   4) Hava kilidi 2 → Milo'nun dükkanı → şafttan yukarı → kontrol odası (pusu) → KONTROL PANELİ
//   5) Panel açılınca kontrol odası kapısı açılır (başlangıca kısa yol = döngü) ve çıkış kapısı açılır
// Kristaller: 1) yürüyüş yolunun ALTINDAKİ çıkıntı (tek yönlü zeminden in) · 2) lazer koridorunun tavan
// bölmesi · 3) kontrol odasının üstündeki havalandırma (düşük yerçekimli şaftın tepesinden).
// Harita 170×34 tile: üst güverte satır 4-11 (zemin 12), dış uzay satır 16-27, dış yol zemini 28.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';

const TS = CONFIG.PHYSICS.TILE;
const UP = 12;     // üst güverte zemini
const LOW = 28;    // dış gövde yürüyüş yolu

export function buildStation() {
  const L = new Level(170, 34, 'station');
  L.title = 'BOLUM 15: UZAY ISTASYONU';
  L.theme = 'space_station';
  L.next = 'omega';
  L.objectiveLabel = 'KONTROL PANELI';
  L.exitLocked = true;
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;

  // ======================= ÜST GÜVERTE (istasyonun içi) =======================
  L.fill(0, 0, 169, 3, S);                  // tavan
  L.fill(0, UP, 169, 15, S);                // zemin plakası
  L.fill(0, UP, 169, UP, G);
  L.fill(0, 4, 3, 11, S);                   // sol dış duvar
  L.fill(166, 4, 169, 11, S);               // sağ dış duvar
  L.fillBack(4, 4, 165, 11, B.STONE);

  // 1) Kenetlenme bölmesi (59-80): başlangıç
  L.addDecor('spaceWindow', 61, 6);
  L.addDecor('spaceWindow', 72, 6);
  L.place('crate', 76, UP);
  L.place('barrel', 78, UP);
  // Kontrol odası kapısı (panel açınca açılır → döngü kısa yolu)
  L.addGate('control', 81, 4, 81, 11);

  // 2) Hareketli lazer koridoru (20-58)
  L.addMovingLaser(22, 30, 4, UP, { speed: 44, off: 1.1, on: 1.35, offset: 0 });
  L.addMovingLaser(40, 50, 4, UP, { speed: 52, off: 1.0, on: 1.4, offset: 0.8 });
  L.addDecor('spaceWindow', 44, 6);
  L.placeCoins(24, 28, 10, 1);
  // Kristal 2: tavandaki bölme (tek yönlü basamaktan)
  L.fill(33, 7, 36, 7, O);
  L.fill(34, 1, 37, 3, T.EMPTY);
  L.fillBack(34, 1, 37, 3, B.STONE);
  L.fill(34, 4, 37, 4, O);
  L.addCrystal(36, 4);

  // 3) Hava kilidi 1 (4-19): şalter → basınç kaybı → zemin kapağı açılır
  L.addDecor('spaceWindow', 15, 6);
  L.addSwitch(6, UP, 'hatch', { event: 'decompress' });
  L.addGate('hatch', 10, UP, 13, 15, { hatch: true });
  L.featureEvents.decompress = {
    duration: 3.2,
    banner: 'BASINC KAYBI!',
    winds: [
      // İki bölge kapağın ORTASINDA buluşur: her iki yandan oyuncu kapak boşluğunun üstüne çekilir
      { x0: 4 * TS, x1: 12 * TS, y0: 4 * TS, y1: UP * TS, dir: 1, push: 230 },
      { x0: 12 * TS, x1: 46 * TS, y0: 4 * TS, y1: UP * TS, dir: -1, push: 230 },
    ],
  };

  // ======================= DIŞ GÖVDE (düşük yerçekimi) =======================
  L.addLowGravity(0, 162, 16, LOW + 1);
  const walk = [[4, 29], [35, 59], [67, 94], [100, 165]];
  for (const [x0, x1] of walk) L.fill(x0, LOW, x1, LOW + 1, S);
  L.fill(4, LOW, 165, LOW, G);
  for (const [a, b] of [[30, 34], [60, 66], [95, 99]]) L.fill(a, LOW, b, LOW + 1, T.EMPTY);
  // Geniş boşlukta süzülen enkaz
  L.addPlatform({ path: [{ x: 60 * TS, y: 25 * TS }, { x: 64 * TS, y: 23 * TS }], w: 3 * TS, speed: 34, wait: 0.5 });
  L.placeCoins(36, 40, LOW, 1);
  L.place('crate', 56, LOW);

  // Kristal 1: yolun altındaki çıkıntı (tek yönlü zeminden S+SPACE ile in)
  L.fill(75, LOW, 79, LOW + 1, T.EMPTY);
  L.fill(75, LOW, 79, LOW, O);
  L.fill(74, 31, 80, 31, O);
  L.addCrystal(77, 31);
  L.placeCoins(75, 76, 31, 1);

  // Dron pususu (kilitsiz)
  L.addAmbush('stationAmbush1', 40, { x: 34 * TS, y: 16 * TS, w: 34 * TS, h: 18 * TS }, [
    [
      { type: 'drone', side: 'fixed', x: 50 * TS, y: 23 * TS },
      { type: 'drone', side: 'fixed', x: 56 * TS, y: 21 * TS, delay: 0.4 },
      { type: 'ninja', side: 'fixed', x: 54 * TS, y: LOW * TS, delay: 0.8 },
    ],
  ], { groundY: LOW * TS });

  // Tek kilitli arena: dış güverte (120-143)
  L.fill(124, 25, 127, 25, O);
  L.fill(136, 25, 139, 25, O);
  L.fill(130, 22, 133, 22, O);
  L.arenas.push({
    id: 'stationArena',
    trigger: { x: 123 * TS, y: 16 * TS, w: 2 * TS, h: 13 * TS },
    bounds: { x: 120 * TS, y: 16 * TS, w: 24 * TS, h: 18 * TS },
    groundY: LOW * TS,
    waves: [
      [
        { type: 'drone', side: 'drop' },
        { type: 'ninja', side: 'right', delay: 0.4 },
        { type: 'gunner', side: 'left', delay: 0.9 },
        { type: 'hooker', side: 'right', delay: 1.4 },
      ],
      [
        { type: 'brute', side: 'right' },
        { type: 'drone', side: 'drop', delay: 0.5 },
        { type: 'ninja', side: 'left', delay: 1.0 },
        { type: 'shieldbearer', side: 'left', delay: 1.6 },
      ],
      [
        { type: 'gunner', side: 'right' },
        { type: 'gunner', side: 'left', delay: 0.3 },
        { type: 'drone', side: 'drop', delay: 0.8 },
        { type: 'ninja', side: 'drop', delay: 1.4 },
        { type: 'volatile', side: 'right', delay: 1.8 },
      ],
    ],
  });

  // 4) Hava kilidi 2: dükkan + şafttan yukarı
  L.addShop(147, LOW);
  L.place('pickup:chicken', 151, LOW);
  L.fill(152, 25, 155, 25, O);
  L.fill(157, 22, 160, 22, O);
  L.fill(152, 19, 155, 19, O);
  L.fill(157, 16, 160, 16, O);
  L.fill(155, 13, 159, 15, T.EMPTY);        // zemin plakasında şaft
  L.fill(155, UP, 159, UP, O);
  // Kristal 3: şaftın tepesi → kontrol odası tavanındaki havalandırma
  L.fill(160, 1, 165, 3, T.EMPTY);
  L.fillBack(160, 1, 165, 3, B.STONE);
  L.fill(160, 4, 165, 4, O);
  L.fill(161, 7, 164, 7, O);
  L.addCrystal(164, 4);

  // 5) Kontrol odası (82-165): pusu + panel + çıkış
  L.addDecor('spaceWindow', 90, 6);
  L.addDecor('spaceWindow', 112, 6);
  L.addDecor('spaceWindow', 140, 6);
  L.addMovingLaser(104, 114, 4, UP, { speed: 40, off: 1.4, on: 1.2, offset: 0.4 });
  L.addAmbush('stationAmbush2', 150, { x: 120 * TS, y: 3 * TS, w: 46 * TS, h: 13 * TS }, [
    [
      { type: 'ninja', side: 'left' },
      { type: 'gunner', side: 'fixed', x: 128 * TS, y: UP * TS, delay: 0.4 },
      { type: 'ninja', side: 'drop', delay: 0.9 },
    ],
  ], { groundY: UP * TS });
  L.addObjective('console', 120, UP, { opens: 'control', say: 'KONTROL SENDE! KAPILAR ACILIYOR...' });
  L.place('pickup:chicken', 96, UP);
  L.setExit(88, UP);

  L.spawn = { x: 66 * TS, y: UP * TS - 26 };
  L.parallaxRef = 0;
  L.groundY = UP * TS;

  L.signs = [
    { x: 69 * TS, y: 7 * TS, text: 'GOREV: KONTROL PANELINI AC' },
    { x: 69 * TS, y: 7 * TS + 8, text: '<- KAPI KILITLI: HAVA KILIDINI KULLAN' },
    { x: 12 * TS, y: 7 * TS, text: 'HAVA KILIDI' },
    { x: 12 * TS, y: 7 * TS + 8, text: 'SALTERI VUR' },
    { x: 35 * TS, y: 9 * TS + 2, text: 'TAVAN BOLMESI?' },
    { x: 77 * TS, y: 24 * TS, text: 'YOLUN ALTI? (S+SPACE)' },
    { x: 147 * TS, y: 23 * TS - 4, text: 'DUKKAN  -  SAFTTAN YUKARI' },
  ];
  return L;
}
