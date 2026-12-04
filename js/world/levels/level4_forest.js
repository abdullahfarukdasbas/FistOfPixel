// BÖLÜM 4 — SİSLİ ORMAN (F3 yeniden tasarım: DALLANAN)
// Hedef: Şampiyon'a ulaş. Yol ayrımında Milo; sonra iki yol, en sonda birleşir:
//   ÜST YOL (hızlı, tehlikeli): ağaç tepeleri arası ÇÖKEN KÖPRÜLER, köprü üstünde pusu (çökerken dövüş)
//            — düşen alttaki yola iner (ölüm değil, uzun yol cezası). Kristal 1: yüksek dal (tepe 3)
//   ALT YOL (uzun, ödüllü): sisli orman zemini, çalılardan 2 pusu, daha çok altın ve yiyecek
//            Kristal 2: yüksek dal rafı · Kristal 3: tepe kayasının altındaki SİS / YAPRAK PERDESİNİN ardı (geri bak!)
//   Birleşme → Ara Boss: BÜYÜK KALKANLI ŞAMPİYON
// Harita 170×30 tile: tepe / bitiş zemini satır 16, ağaç tepeleri satır 8-11, sisli zemin satır 26.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';

const TS = CONFIG.PHYSICS.TILE;
const MID = 16;   // tepe ve bitiş zemini
const LOW = 26;   // sisli orman zemini

/** Ağaç tepesi: tek yönlü taç platformu + arka planda dibe inen gövde. */
function crown(L, x0, x1, row) {
  L.fill(x0, row, x1, row, T.ONEWAY);
  const mid = Math.floor((x0 + x1) / 2);
  L.fillBack(mid, row + 1, mid + 1, LOW - 1, B.STONE);
  (L.crowns ||= []).push({ x0, x1, row });
}

/** Ağaç tepesi yaprak kümesi (taç platformunun arkasında ve altında). */
function drawCanopy(r, c, t) {
  const x0 = c.x0 * TS;
  const w = (c.x1 - c.x0 + 1) * TS;
  const y = c.row * TS;
  // Yapraklar platform yüzeyinin altında (basılacak çizgi açık kalsın), üstte yalnızca küçük filizler
  for (let i = 0; i < w; i += 12) {
    const sway = Math.round(Math.sin(t * 1.2 + (x0 + i) * 0.05));
    r.circle(x0 + i + 6 + sway, y + 14, 9, PAL.leafDark);
  }
  for (let i = 4; i < w - 4; i += 12) {
    r.circle(x0 + i + 4, y + 11, 6, PAL.leaf);
    r.rect(x0 + i + 1, y - 3, 2, 3, PAL.leaf);
    r.rect(x0 + i + 6, y - 2, 2, 2, PAL.leafLight);
  }
}

export function buildForest() {
  const L = new Level(170, 30, 'forest');
  L.title = 'BOLUM 4: SISLI ORMAN';
  L.theme = 'forest';
  L.next = 'train';
  const G = T.GROUND;
  const O = T.ONEWAY;

  // ---------------- Zeminler ----------------
  L.fill(0, MID, 24, 22, G);                 // tepe (altı oyuk: sis perdesi)
  L.fill(0, 23, 9, 29, G);
  L.fill(10, LOW, 137, 29, G);               // sisli zemin
  L.fill(138, MID, 169, 29, G);              // bitiş + Şampiyon arenası
  L.fill(169, 0, 169, MID - 1, T.STONE);

  // ---------------- Başlangıç + yol ayrımı: Milo (0-24) ----------------
  L.addShop(13, MID);
  L.addFriend('hasan', 9, MID, [
    'BENİ KÖYDE SEN KURTARDIN! AL, YOLDA LAZIM OLUR.',
    'ÜST YOL HIZLI AMA KÖPRÜLER ÇÜRÜK. DURMADAN KOŞ!',
    'SİSİN ARDINDA BİR ŞEY PARLIYOR... ALT YOLA İNİNCE SOLA BAK.',
  ], [{ type: 'apple', count: 2 }]);
  L.place('crate', 4, MID);
  L.place('pot', 7, MID);
  L.fillBack(4, 8, 5, MID - 1, B.STONE);
  L.fill(20, 13, 22, 13, O);                 // ÜST YOL girişi
  L.fill(25, 19, 28, 19, O);                 // ALT YOL inişi
  L.fill(29, 22, 31, 22, O);

  // Kristal 3: tepenin altındaki oyuk, yaprak/sis perdesinin ardında (alt yola inince sola bak)
  L.fill(10, 23, 24, 25, T.EMPTY);
  L.fillBack(10, 23, 24, 25, B.STONE);
  L.fill(21, 23, 24, 25, T.SECRET);
  L.addSecret(21, 23, 4, 3, { silent: true });
  L.addCrystal(13, LOW);
  L.placeCoins(15, 18, LOW, 1);
  L.place('pickup:apple', 11, LOW);

  // ================= ÜST YOL: ağaç tepeleri (23-137) =================
  crown(L, 23, 34, 10);
  L.addCrumble(35, 10, 3);
  L.addCrumble(38, 10, 3);
  L.addCrumble(41, 10, 2);
  crown(L, 43, 52, 9);
  L.addCrumble(53, 9, 3);
  L.addCrumble(56, 9, 3);
  L.addCrumble(59, 9, 2);
  crown(L, 61, 70, 8);
  L.fill(64, 5, 66, 5, O);                   // yüksek dal (Kristal 1)
  L.addCrystal(65, 5);
  L.addCrumble(71, 9, 3);
  L.addCrumble(74, 9, 3);
  L.addCrumble(77, 9, 2);
  crown(L, 79, 88, 10);
  L.addCrumble(89, 10, 3);
  L.addCrumble(92, 10, 3);
  L.addCrumble(95, 10, 2);
  crown(L, 97, 106, 9);
  L.addCrumble(107, 9, 3);
  L.addCrumble(110, 9, 3);
  L.addCrumble(113, 9, 2);
  crown(L, 115, 124, 10);
  L.addCrumble(125, 11, 3);
  L.addCrumble(128, 11, 2);
  L.fill(130, 13, 134, 13, O);               // üst yolun inişi
  L.placeCoins(46, 49, 9, 1);
  L.placeCoins(100, 103, 9, 1);
  L.place('pickup:apple', 84, 10);
  // Köprü üstünde pusu: köprüler çökerken dövüş
  L.addAmbush('canopyAmbush', 44, { x: 40 * TS, y: 0, w: 32 * TS, h: 14 * TS }, [
    [
      { type: 'ninja', side: 'fixed', x: 50 * TS, y: 9 * TS },
      { type: 'gunner', side: 'fixed', x: 66 * TS, y: 8 * TS, delay: 0.4 },
      { type: 'ninja', side: 'drop', delay: 1.0 },
    ],
  ], { groundY: 9 * TS });
  L.addAmbush('canopyAmbush2', 99, { x: 95 * TS, y: 0, w: 30 * TS, h: 14 * TS }, [
    [
      { type: 'ninja', side: 'fixed', x: 104 * TS, y: 9 * TS },
      { type: 'thug', side: 'fixed', x: 119 * TS, y: 10 * TS, delay: 0.5 },
    ],
  ], { groundY: 9 * TS });

  // ================= ALT YOL: sisli zemin (25-137) =================
  L.place('crate', 36, LOW);
  L.placeCoins(38, 42, LOW, 1);
  L.addAmbush('bushAmbush1', 42, { x: 32 * TS, y: 14 * TS, w: 30 * TS, h: 16 * TS }, [
    [
      { type: 'thug', side: 'right' },
      { type: 'ninja', side: 'drop', delay: 0.4 },
      { type: 'thug', side: 'left', delay: 0.9 },
    ],
    [
      { type: 'gunner', side: 'right' },
      { type: 'brute', side: 'left', delay: 0.6 },
    ],
  ], { groundY: LOW * TS });
  L.place('pickup:chicken', 64, LOW);
  L.placeCoins(66, 72, LOW, 1);
  L.place('barrel', 75, LOW);
  L.place('crate', 77, LOW);
  L.addAmbush('bushAmbush2', 86, { x: 76 * TS, y: 14 * TS, w: 32 * TS, h: 16 * TS }, [
    [
      { type: 'ninja', side: 'drop' },
      { type: 'ninja', side: 'right', delay: 0.4 },
      { type: 'gunner', side: 'left', delay: 0.9 },
    ],
    [
      { type: 'brute', side: 'right' },
      { type: 'thug', side: 'drop', delay: 0.5 },
      { type: 'thug', side: 'left', delay: 1.0 },
    ],
  ], { groundY: LOW * TS });
  L.placeCoins(94, 100, LOW, 1);
  // Kristal 2: yüksek dal rafı
  L.fill(104, 23, 106, 23, O);
  L.fill(108, 20, 111, 20, O);
  L.addCrystal(110, 20);
  L.place('pot', 118, LOW);
  L.placeCoins(120, 124, LOW, 1);
  // Birleşme tırmanışı
  L.fill(128, 23, 130, 23, O);
  L.fill(132, 20, 134, 20, O);
  L.fill(135, 17, 137, 17, O);
  L.place('pickup:chicken', 141, MID);

  // ---------------- Ara Boss arenası (145-168) ----------------
  L.fill(148, 13, 151, 13, O);
  L.fill(160, 13, 163, 13, O);
  L.arenas.push({
    id: 'champion',
    boss: true,
    trigger: { x: 148 * TS, y: 4 * TS, w: 2 * TS, h: 12 * TS },
    bounds: { x: 145 * TS, y: 4 * TS, w: 24 * TS, h: 16 * TS },
    groundY: MID * TS,
    waves: [[{ type: 'champion', side: 'fixed', x: 162 * TS }]],
  });

  L.spawn = { x: 2 * TS, y: MID * TS - 26 };
  L.parallaxRef = 6 * TS;
  L.groundY = MID * TS;

  // Alt yolun sisi: zemine yakın sürüklenen yarı saydam sis bantları
  L.script = {
    renderBack(r, scene, cam) {
      const t = scene.game.time;
      for (const c of L.crowns) {
        if ((c.x1 + 2) * TS < cam.x || (c.x0 - 2) * TS > cam.x + CONFIG.VIEW_W) continue;
        drawCanopy(r, c, t);
      }
    },
    renderWorld(r, scene, cam) {
      const t = scene.game.time;
      const y0 = 18 * TS;
      if (cam.y + CONFIG.VIEW_H < y0) return;
      for (let i = 0; i < 4; i++) {
        const y = y0 + i * 2 * TS + Math.round(Math.sin(t * 0.6 + i) * 4);
        r.setAlpha(0.1 + i * 0.03);
        const off = Math.round((t * (8 + i * 5)) % 64);
        for (let x = Math.floor(cam.x / 64) * 64 - 64; x < cam.x + CONFIG.VIEW_W + 64; x += 64) {
          r.rect(x + off, y, 48, 10 + i * 3, i % 2 ? PAL.fog : PAL.fogDeep);
        }
      }
      r.setAlpha(1);
    },
  };

  L.signs = [
    { x: 6 * TS, y: 10 * TS, text: 'SISLI ORMAN' },
    { x: 13 * TS, y: 10 * TS + 8, text: 'YOL AYRIMI' },
    { x: 21 * TS, y: 11 * TS + 4, text: 'UST: HIZLI' },
    { x: 29 * TS, y: 18 * TS - 4, text: 'ALT: UZUN AMA ODULLU' },
    { x: 38 * TS, y: 7 * TS, text: 'KOPRULER COKER - DURMA!' },
    { x: 65 * TS, y: 3 * TS, text: 'DALLAR...' },
    { x: 34 * TS, y: 24 * TS - 4, text: '<- PERDENIN ARDI?' },
    { x: 109 * TS, y: 18 * TS, text: 'YUKARIDA BIR SEY PARLIYOR' },
    { x: 148 * TS, y: 9 * TS, text: 'SAMPIYON SENI BEKLIYOR' },
    { x: 148 * TS, y: 9 * TS + 8, text: 'KALKANI W+J ILE KIR!' },
  ];
  return L;
}
