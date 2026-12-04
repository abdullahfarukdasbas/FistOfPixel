// BÖLÜM 6 — DEMİR FABRİKA (F3 yeniden tasarım: MERKEZ / HUB, uzun)
// Hedef: 4 JENERATÖRÜ istediğin sırayla patlat → merkezdeki çıkış kapısı açılır.
// Merkez (Milo'nun dükkânı burada) iki katlıdır; dört kanadın her biri ayrı bir sınav:
//   BATI ALT  : yürüyen bantlar + lav çukurları          (Kristal 1: hızlı bandın üstündeki raf)
//   BATI ÜST  : zamanlı + hareketli lazer koridoru        (Kristal 2: lazerin geçtiği tavan oyuğu)
//   DOĞU ALT  : alçak tavanlı ezici pres hattı
//   DOĞU ÜST  : lav ızgaraları + TEK KİLİTLİ ARENA — DEĞİŞEN ARENA: zemin bantları aralıklarla TERS döner
//   Kristal 3: merkezdeki vinç kirişinin üstü
// Unutulmaz an — IŞIKLAR SÖNER: her jeneratörde fabrika biraz kararır, tuzaklar yavaşlar.
// Harita 150×30 tile: üst kat zemini satır 12, alt kat zemini satır 24.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';

const TS = CONFIG.PHYSICS.TILE;
const UP = 12;
const DN = 24;

/** Zemin satırında 2 tile derin lav çukuru. */
function lavaPit(L, x0, x1, floor) {
  L.fill(x0, floor, x1, floor + 1, T.EMPTY);
  L.addAcid(x0, floor + 1, x1, floor + 1);
  L.fillBack(x0, floor, x1, floor, B.STONE);
}

export function buildFactory() {
  const L = new Level(150, 30, 'factory');
  L.title = 'BOLUM 6: DEMIR FABRIKA';
  L.theme = 'factory';
  L.next = 'skytower';
  L.objectiveLabel = 'JENERATOR';
  L.exitLocked = true;
  const S = T.STONE;
  const O = T.ONEWAY;
  const G = T.GROUND;

  // Kabuk: tavan, kat döşemesi, alt zemin; merkez iki kat boyunca açık
  L.fill(0, 0, 149, 3, S);
  L.fill(0, UP, 149, UP + 1, S);
  L.fill(0, UP, 149, UP, G);
  L.fill(0, DN, 149, 29, G);
  L.fill(62, UP, 87, UP + 1, T.EMPTY);
  L.fillBack(0, 4, 149, DN - 1, B.STONE);
  L.fill(0, 4, 0, DN - 1, S);
  L.fill(149, 4, 149, DN - 1, S);

  // ================= MERKEZ (62-87) =================
  L.addShop(70, DN);
  L.setExit(82, DN);
  L.place('pickup:chicken', 76, DN);
  L.addFriend('ayse', 73, DN, [
    'EVLADIM! BENI DE BURAYA GETIRMISLERDI, KACTIM.',
    'MILOYA SENDEN BAHSETTIM. AL SU ALTINLARI.',
    'SOL SAHANLIKTAN KANCAYA, ORADAN VINC KIRISINE ZIPLA: KRISTAL!',
  ], [{ type: 'coin', count: 8 }]);
  // Kat merdiveni (iki yanda tek yönlü sahanlıklar) + üst geçit
  for (const [x0, row] of [[63, 21], [67, 18], [63, 15], [83, 21], [79, 18], [83, 15]]) L.fill(x0, row, x0 + 3, row, O);
  L.fill(62, UP, 87, UP, O);
  // Vinç: kanca sahanlığı → kiriş (Kristal 3)
  L.fill(68, 9, 69, 9, O);
  L.fill(71, 6, 78, 6, O);
  L.addDecor('chain', 72, 4, { len: 28 });
  L.addDecor('chain', 77, 4, { len: 28 });
  L.addCrystal(77, 6);
  L.addDecor('gear', 64, 5, { r: 12, dir: 1 });
  L.addDecor('gear', 84, 6, { r: 9, dir: -1 });

  // ================= BATI ALT: bantlar + lav (1-61) =================
  L.addConveyor(50, 61, DN, 1, 52);          // geri iten bant (karşı yürü)
  lavaPit(L, 46, 49, DN);
  L.fill(47, 21, 48, 21, O);
  L.addConveyor(34, 45, DN, -1, 62);         // hızlı taşıyan bant: sonunda lav!
  lavaPit(L, 30, 33, DN);
  L.addConveyor(18, 29, DN, 1, 46);
  lavaPit(L, 14, 17, DN);
  L.fill(15, 21, 16, 21, O);
  L.fill(38, 19, 40, 19, O);                 // Kristal 1: hızlı bandın üstündeki raf
  L.addCrystal(39, 19);
  L.addObjective('generator', 6, DN, { event: 'gen' });
  L.addDecor('gear', 24, 17, { r: 10, dir: 1 });
  L.placeCoins(52, 56, DN, 1);

  // ================= BATI ÜST: lazer koridoru (1-61) =================
  L.addLaser(56, 4, UP, { off: 1.3, on: 0.8, offset: 0 });
  L.addLaser(51, 4, UP, { off: 1.3, on: 0.8, offset: 0.6 });
  L.addLaser(46, 4, UP, { off: 1.3, on: 0.8, offset: 1.2 });
  L.addMovingLaser(24, 38, 4, UP, { speed: 46, off: 1.1, on: 1.4, offset: 0.3 });
  L.addLaser(18, 4, UP, { off: 1.2, on: 0.9, offset: 0.4 });
  L.addLaser(13, 4, UP, { off: 1.2, on: 0.9, offset: 1.0 });
  // Kristal 2: tavan oyuğu (hareketli lazerin geçtiği basamaktan)
  L.fill(31, 8, 32, 8, O);
  L.fill(30, 1, 33, 3, T.EMPTY);
  L.fillBack(30, 1, 33, 3, B.STONE);
  L.fill(30, 4, 33, 4, O);
  L.addCrystal(32, 4);
  L.addObjective('generator', 6, UP, { event: 'gen' });
  L.place('pickup:apple', 41, UP);

  // ================= DOĞU ALT: ezici pres hattı (88-148) =================
  L.fill(88, 14, 148, 18, S);                // alçak tavan
  L.addCrusher(92, 18, DN, 0);
  L.addCrusher(98, 18, DN, 0.5);
  L.addCrusher(104, 18, DN, 1.0);
  L.addCrusher(110, 18, DN, 1.5);
  L.addCrusher(116, 18, DN, 0.25);
  L.addCrusher(122, 18, DN, 0.75);
  L.placeCoins(95, 96, DN, 1);
  L.placeCoins(107, 108, DN, 1);
  L.placeCoins(119, 120, DN, 1);
  L.place('pickup:chicken', 132, DN);
  L.addObjective('generator', 144, DN, { event: 'gen' });

  // ================= DOĞU ÜST: lav ızgaraları + değişen arena (88-148) =================
  lavaPit(L, 92, 95, UP);
  L.fill(93, 9, 94, 9, O);
  lavaPit(L, 100, 103, UP);
  L.fill(101, 9, 102, 9, O);
  L.addFlamePipe(107, UP, { dir: 'up', height: 40, off: 1.6, on: 0.9, offset: 0.3 });
  L.addConveyor(113, 134, UP, 1, 40);        // arena zemini (dalga sırasında ters döner)
  L.fill(117, 9, 120, 9, O);
  L.fill(127, 9, 130, 9, O);
  L.arenas.push({
    id: 'factoryArena',
    trigger: { x: 115 * TS, y: 4 * TS, w: 2 * TS, h: 8 * TS },
    bounds: { x: 112 * TS, y: 3 * TS, w: 24 * TS, h: 13 * TS },
    groundY: UP * TS,
    waves: [
      [
        { type: 'thug', side: 'right' },
        { type: 'thug', side: 'left', delay: 0.4 },
        { type: 'gunner', side: 'right', delay: 1.0 },
      ],
      [
        { type: 'brute', side: 'right' },
        { type: 'gunner', side: 'left', delay: 0.6 },
        { type: 'thug', side: 'drop', delay: 1.2 },
        { type: 'volatile', side: 'right', delay: 1.7 },
        { type: 'medic', side: 'left', delay: 2.2 },     // Şifacı tanıtımı: arkadaşlarını iyileştirir, önce onu düşür
      ],
      [
        { type: 'brute', side: 'left' },
        { type: 'ninja', side: 'drop', delay: 0.5 },
        { type: 'ninja', side: 'right', delay: 1.1 },
      ],
      // Son dalga: MİNİ BOSS "Ustabaşı" (kendi can barı; işçi çağırır, 2. fazda öfkelenir)
      [
        { type: 'foreman', side: 'fixed', x: 131 * TS },
      ],
    ],
  });
  L.addObjective('generator', 143, UP, { event: 'gen' });

  L.spawn = { x: 66 * TS, y: DN * TS - 26 };
  L.parallaxRef = L.pixelH - CONFIG.VIEW_H;
  L.groundY = DN * TS - L.parallaxRef;

  // Unutulmaz an: jeneratör başına karartma + tuzak yavaşlaması; arenada bantlar ters döner
  L.script = {
    init() {
      this.dark = 0;
      this.flipT = 3.2;
      this.flicker = 0;
    },
    update(scene, dt) {
      const n = scene.features.objectiveCount;
      const target = Math.min(0.46, n * 0.115);
      if (target > this.dark + 0.001) this.flicker = 0.5;
      this.dark += (target - this.dark) * Math.min(1, dt * 2);
      if (this.flicker > 0) this.flicker -= dt;
      scene.hazards.timeScale = 1 - n * 0.12;
      const a = scene.arenas.find((ar) => ar.id === 'factoryArena');
      if (a && a.active) {
        this.flipT -= dt;
        if (this.flipT <= 0) {
          this.flipT = 3.4;
          for (const c of scene.hazards.conveyors) {
            if (c.x0 >= 113 * TS && c.x1 <= 135 * TS) c.dir *= -1;
          }
          scene._showToast('BANTLAR TERS DONDU!');
          scene.camera.addTrauma(0.15);
        }
      }
    },
    renderScreen(r, scene) {
      let d = this.dark;
      if (this.flicker > 0 && Math.floor(this.flicker * 20) % 2 === 0) d = Math.min(0.75, d + 0.3);
      if (d <= 0.005) return;
      r.setAlpha(d);
      r.rect(0, 0, r.width, r.height, PAL.darkness);
      r.setAlpha(1);
    },
  };

  L.signs = [
    // Dükkân tezgâhının sağında, çıkış kapısının üstünde (HUD'a ve tezgâha binmez)
    { x: 78 * TS, y: 19 * TS + 4, text: 'GOREV: 4 JENERATORU PATLAT' },
    { x: 78 * TS, y: 20 * TS + 4, text: 'ISTEDIGIN SIRAYLA' },
    { x: 56 * TS, y: 21 * TS, text: '<- BANT HATTI' },
    { x: 56 * TS, y: 9 * TS, text: '<- LAZER KORIDORU' },
    { x: 94 * TS, y: 21 * TS + 4, text: 'PRES HATTI ->' },
    { x: 96 * TS, y: 6 * TS, text: 'DOKUM HATTI ->' },
    { x: 39 * TS, y: 17 * TS, text: 'RAF?' },
    { x: 74 * TS, y: 4 * TS + 6, text: 'VINC' },
  ];
  return L;
}
