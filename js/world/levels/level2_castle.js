// BÖLÜM 2 — KALE İÇİ (F3 yeniden tasarım: GERİ DÖNÜŞLÜ)
// Hedef: iç kapının anahtarı zindanda → aşağı in, anahtarı al, kısa yoldan geri dön, kapıyı aç → Demir Komutan.
//   A) Giriş salonu (başlangıç) — zemindeki kapak dönüşte açılır (kısa yol çıkışı)
//   B) Dar koridor: İKİ YANDAN PUSU + diken çukuru
//   C) Büyük salon: avize (Kristal 1, balkondan zıpla) · iç kapı KİLİTLİ · merdiven boşluğundan zindana in
//   D) Zindan (sola): Milo'nun dükkânı ZİNDANDA → ezici koridoru (hücrede Kristal 2: ezici zamanlaması)
//      → muhafız odası (TEK KİLİTLİ ARENA) → ANAHTAR
//   E) Anahtar alınınca iç kapı + kısa yol (şaft kapısı ve giriş salonu kapağı) açılır; şaftta Kristal 3
//   F) İç kapının ardında hendek: ASMA KÖPRÜ ŞALTERİ (unutulmaz an) → köprü iner, avlu açılır
//   G) Avlu pusu → Demir Komutan (boss odası, tavansız)
// Harita 130×32 tile: üst kat zemini satır 12, zindan satır 17-27 (zemin 28).

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';

const TS = CONFIG.PHYSICS.TILE;
const UP = 12;    // üst kat zemini
const DN = 28;    // zindan zemini

export function buildCastle() {
  const L = new Level(130, 32, 'castle');
  L.title = 'BOLUM 2: KALE ICI';
  L.theme = 'castle';
  L.next = 'sewer';     // Demir Komutan yenilince Bölüm 3
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;

  // Önce her yer taş; üst kat ve zindan oyulur
  L.fill(0, UP, 129, 31, S);
  L.fill(0, UP, 129, UP, G);
  // Kale içi tavan + arka duvar (avlu ve boss odası açık gökyüzü)
  L.fill(0, 0, 63, 2, S);
  L.fillBack(0, 3, 69, 11, B.STONE);

  // ---------------- A) Giriş salonu (0-12) ----------------
  L.addDecor('torch', 5, 7);
  L.addDecor('banner', 8, 4);
  L.addDecor('torch', 11, 7);
  L.place('crate', 9, UP);

  // ---------------- B) Dar koridor: iki yandan pusu + diken çukuru (13-40) ----------------
  L.fill(13, 3, 40, 6, S);                   // alçak tavan
  L.fill(30, UP, 33, UP + 1, T.EMPTY);
  L.fill(30, UP + 1, 33, UP + 1, T.SPIKE);
  L.fillBack(30, UP, 33, UP + 1, B.STONE);
  L.addDecor('torch', 18, 8);
  L.addDecor('torch', 36, 8);
  L.addAmbush('castleCorridor', 22, { x: 13 * TS, y: 3 * TS, w: 28 * TS, h: 13 * TS }, [
    [
      { type: 'thug', side: 'left' },
      { type: 'thug', side: 'right', delay: 0.2 },
      { type: 'gunner', side: 'right', delay: 0.9 },
    ],
    [
      { type: 'ninja', side: 'left', delay: 0.2 },
      { type: 'thug', side: 'right', delay: 0.5 },
    ],
  ], { groundY: UP * TS });

  // ---------------- C) Büyük salon: avize, iç kapı, merdiven boşluğu (41-63) ----------------
  L.fill(43, 9, 45, 9, O);                   // balkon
  L.fill(48, 6, 51, 6, O);                   // avize (zincirle asılı)
  L.addDecor('chain', 48, 3, { len: 40 });
  L.addDecor('chain', 50, 3, { len: 40 });
  L.addCrystal(50, 6);
  L.addDecor('window', 54, 3);
  L.addDecor('banner', 46, 3);
  L.addDecor('torch', 60, 7);
  L.fill(56, UP, 58, 16, T.EMPTY);           // zindana inen merdiven boşluğu
  L.fillBack(56, UP, 58, 16, B.STONE);
  L.addGate('innerGate', 63, 3, 63, 11);

  // ---------------- D) Zindan (1-62, satır 17-27) ----------------
  L.fill(1, 17, 62, DN - 1, T.EMPTY);
  L.fillBack(1, 17, 62, DN - 1, B.STONE);
  L.fill(1, DN, 62, DN, G);
  L.addDecor('torch', 60, 21);
  L.addDecor('chain', 47, 17, { len: 30 });
  // Milo zindanda
  L.addShop(52, DN);
  L.place('pot', 49, DN);
  // Ezici koridoru: alçak tavan + 3 ezici; ortadaki hücrede kristal
  L.fill(30, 17, 46, 21, S);
  L.addCrusher(32, 21, DN, 0);
  L.addCrusher(37, 21, DN, 0.7);
  L.addCrusher(43, 21, DN, 1.4);
  L.addCrystal(40, DN);
  L.addDecor('chain', 40, 22, { len: 20 });
  L.placeCoins(34, 35, DN, 1);
  // Muhafız odası (tek kilitli arena) + anahtar
  L.fill(8, 24, 11, 24, O);
  L.fill(17, 24, 20, 24, O);
  L.fill(13, 21, 15, 21, O);
  L.arenas.push({
    id: 'guardRoom',
    go: 'up-left',   // arena bitince yol sola (anahtar) ve şafttan yukarı
    trigger: { x: 24 * TS, y: 17 * TS, w: 2 * TS, h: 11 * TS },
    bounds: { x: 3 * TS, y: 15 * TS, w: 24 * TS, h: 16 * TS },
    groundY: DN * TS,
    waves: [
      [
        { type: 'thug', side: 'left' },
        { type: 'thug', side: 'right', delay: 0.4 },
        { type: 'gunner', side: 'left', delay: 0.9 },
      ],
      [
        { type: 'brute', side: 'left' },
        { type: 'ninja', side: 'drop', delay: 0.7 },
      ],
      [
        { type: 'gunner', side: 'right' },
        { type: 'ninja', side: 'left', delay: 0.4 },
        { type: 'thug', side: 'drop', delay: 1.0 },
      ],
    ],
  });
  L.addObjective('key', 6, DN, { opens: 'innerGate', event: 'shortcut', say: 'ANAHTAR SENDE! KISA YOL AÇILDI' });
  L.objectiveLabel = 'ANAHTAR';
  L.addDecor('torch', 5, 21);

  // ---------------- E) Kısa yol: şaft (x 1-2) + kapı + giriş salonu kapağı; şaftta Kristal 3 ----------------
  L.fill(1, 13, 2, 16, T.EMPTY);
  L.fillBack(1, 13, 2, DN - 1, B.STONE);
  for (const row of [25, 22, 19, 16, 14]) L.fill(1, row, 2, row, O);
  L.addGate('shaftDoor', 3, 22, 3, DN - 1);
  L.fill(3, 17, 3, 21, S);
  L.addGate('hallHatch', 1, UP, 2, UP, { hatch: true });
  L.addCrystal(2, 19);
  L.featureEvents.shortcut = { gate: ['shaftDoor', 'hallHatch'], banner: 'KISA YOL ACILDI!', trauma: 0.4 };

  // ---------------- F) Hendek + asma köprü (64-79) ----------------
  L.addSwitch(67, UP, 'drawbridge');
  L.addDecor('torch', 65, 7);
  L.fill(70, UP, 79, 16, T.EMPTY);
  L.fill(70, 16, 79, 16, T.SPIKE);
  L.fillBack(70, UP, 79, 16, B.STONE);
  L.addBridge('drawbridge', 70, 79, UP);
  L.fill(80, 4, 80, 9, S);                   // köprü kulesi (zincir buraya bağlı)

  // ---------------- G) Avlu pusu + boss odası (81-129) ----------------
  L.fill(86, 9, 89, 9, O);
  L.fill(95, 8, 98, 8, O);
  L.addAmbush('courtyard', 84, { x: 80 * TS, y: 0, w: 24 * TS, h: 16 * TS }, [
    [
      { type: 'brute', side: 'right' },
      { type: 'gunner', side: 'fixed', x: 96.5 * TS, y: 8 * TS, delay: 0.4 },
      { type: 'thug', side: 'left', delay: 0.9 },
    ],
    [
      { type: 'ninja', side: 'drop' },
      { type: 'ninja', side: 'right', delay: 0.6 },
    ],
  ], { groundY: UP * TS });
  L.place('pickup:chicken', 102, UP);
  L.addDecor('banner', 92, 3);

  L.fill(106, 8, 109, 8, O);
  L.fill(124, 8, 127, 8, O);
  L.fill(129, 0, 129, UP - 1, S);
  L.arenas.push({
    id: 'boss',
    boss: true,
    trigger: { x: 110 * TS, y: 0, w: 2 * TS, h: 12 * TS },
    bounds: { x: 105 * TS, y: 0, w: 24 * TS, h: 16 * TS },
    groundY: UP * TS,
    waves: [[{ type: 'boss', side: 'fixed', x: 123 * TS }]],
  });
  L.addDecor('banner', 111, 3);
  L.addDecor('banner', 121, 3);
  L.addDecor('torch', 113, 7);
  L.addDecor('torch', 119, 7);

  L.spawn = { x: 6 * TS, y: UP * TS - 26 };
  L.groundY = UP * TS;

  L.signs = [
    { x: 7 * TS, y: 7 * TS, text: 'KALEYE GIRDIN' },
    { x: 7 * TS, y: 7 * TS + 8, text: 'KOMUTANI BUL VE YEN!' },
    { x: 26 * TS, y: 8 * TS, text: 'DAR KORIDOR... SESSIZ OL' },
    { x: 46 * TS, y: 10 * TS + 4, text: 'AVIZE?' },
    { x: 60 * TS, y: 7 * TS, text: 'KAPI KILITLI!' },
    { x: 60 * TS, y: 7 * TS + 8, text: 'ANAHTAR ZINDANDA' },
    { x: 57 * TS + 8, y: 9 * TS + 4, text: 'ZINDAN ASAGI' },
    { x: 52 * TS, y: 21 * TS + 6, text: 'ZINDAN DUKKANI' },
    { x: 46 * TS, y: 25 * TS, text: '<- EZICI! ZAMANLA' },
    { x: 14 * TS, y: 19 * TS, text: 'MUHAFIZ ODASI' },
    { x: 67 * TS, y: 7 * TS, text: 'SALTERI VUR:' },
    { x: 67 * TS, y: 7 * TS + 8, text: 'ASMA KOPRU' },
    { x: 108 * TS, y: 7 * TS, text: 'KOMUTAN ->' },
  ];
  return L;
}
