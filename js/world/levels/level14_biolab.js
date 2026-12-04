// BÖLÜM 14 — BİYO-LABORATUVAR (F4 yeniden tasarım: HEDEF + KARANLIK)
// Hedef: 3 GÜÇ ŞALTERİNİ AÇ → ışıklar gelir → çıkış açılır.
//   Lab girişi (aydınlık) → *** IŞIKLAR SÖNER (unutulmaz an): bölümün yarısı el feneri yarıçapında ***
//   → asit koridoru → düşük yerçekimi odası → kapsül arenası (ışık titreyince kapsüller kırılır, düşman salar)
//   → Milo'nun dükkânı + şalter 2 → cam kapsül → şalter 3 (ışıklar geri gelir) → ikinci kapsül arenası → çıkış
//   Her şalter el fenerinin yarıçapını büyütür.
//   Kristaller: 1) karanlıkta parlayan mantar izinin gösterdiği zemin altı oyuk
//               2) düşük yerçekiminde tavan oyuğuna sıçrayarak · 3) kırılabilir cam kapsülün içi
// Harita 190×16 tile, zemin satırı 12.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';
import { drawDarkness } from '../LevelFeatures.js';
import { bus } from '../../core/EventBus.js';

const TS = CONFIG.PHYSICS.TILE;
const GR = 12;
const LIGHT_R = [62, 80, 98];     // el feneri yarıçapı (açılan şalter sayısına göre)

function acidVat(L, x0, x1) {
  L.fill(x0, GR, x1, 14, T.EMPTY);
  L.addAcid(x0, 13, x1, 14);
  L.fill(x0 - 1, GR, x0 - 1, 14, T.STONE);
  L.fill(x1 + 1, GR, x1 + 1, 14, T.STONE);
  L.fillBack(x0, 11, x1, 14, B.STONE);
}

export function buildBiolab() {
  const L = new Level(190, 16, 'biolab');
  L.title = 'BOLUM 14: BIYO LABORATUVAR';
  L.theme = 'biolab';
  L.next = 'station';
  L.objectiveLabel = 'SALTER';
  L.exitLocked = true;
  L.allObjectivesEvent = 'lights';
  L.parTime = 230;
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;

  L.fill(0, GR, 189, 15, G);
  L.fillBack(0, 2, 189, 11, B.STONE);

  // ---------------- Lab girişi (0-23, aydınlık) + düşük yerçekimi deneme odası ----------------
  L.addDecor('bioPod', 4, 9.75);
  L.addDecor('bioPod', 9, 9.75);
  L.place('crate', 2, GR);
  L.addLowGravity(14, 22, 2, GR);
  L.fill(16, 7, 19, 7, O);
  L.placeCoins(16, 19, 5, 1);
  L.addTrigger(25, 0, 25, 15, 'blackout');

  // ---------------- Asit koridoru (26-56, KARANLIK) ----------------
  L.fill(26, 0, 56, 3, S);
  L.addAcidDropper(30, 3, GR, { interval: 1.9, offset: 0 });
  L.addAcidDropper(34, 3, GR, { interval: 1.9, offset: 0.65 });
  L.addAcidDropper(38, 3, GR, { interval: 1.9, offset: 1.3 });
  acidVat(L, 41, 44);
  L.fill(42, 9, 43, 9, O);
  // Kristal 1: parlayan mantar izi → zemindeki sahte kapak → alt oyuk
  L.fill(47, GR, 48, GR, T.SECRET);
  L.fill(46, 13, 52, 14, T.EMPTY);
  L.fillBack(46, 13, 52, 14, B.STONE);
  L.addSecret(47, GR, 2, 1, { silent: true });
  L.addCrystal(51, 15);
  L.placeCoins(49, 50, 15, 1);
  L.addObjective('breaker', 55, GR, { say: 'ŞALTER 1 AÇIK! ACİL IŞIK' });

  // ---------------- Düşük yerçekimi odası (58-81, KARANLIK) ----------------
  L.fill(58, 0, 81, 3, S);
  L.addLowGravity(58, 81, 4, GR);
  acidVat(L, 60, 79);
  L.fill(62, 9, 64, 9, O);
  L.fill(68, 7, 72, 7, O);
  L.fill(76, 9, 78, 9, O);
  // Kristal 2: tavan oyuğu
  L.fill(69, 1, 71, 3, T.EMPTY);
  L.fillBack(69, 1, 71, 3, B.STONE);
  L.addCrystal(70, 3);
  L.addAcidDropper(66, 3, 9, { interval: 2.2, offset: 0.3 });
  L.addAcidDropper(74, 3, 9, { interval: 2.2, offset: 1.1 });

  // ---------------- Kapsül arenası (82-105, KARANLIK) ----------------
  L.fill(86, 8, 89, 8, O);
  L.fill(98, 8, 101, 8, O);
  for (const tx of [84, 88, 92, 96, 100, 103]) L.addDecor('bioPod', tx, 9.75);
  L.arenas.push({
    id: 'bio1',
    trigger: { x: 86 * TS, y: 0, w: 2 * TS, h: 12 * TS },
    bounds: { x: 82 * TS, y: 0, w: 24 * TS, h: 16 * TS },
    groundY: GR * TS,
    waves: [
      [
        { type: 'ninja', side: 'left' },
        { type: 'thug', side: 'right', delay: 0.4 },
      ],
      [
        { type: 'drone', side: 'left' },
        { type: 'brute', side: 'right', delay: 0.45 },
      ],
      [
        { type: 'bomber', side: 'left' },
        { type: 'ninja', side: 'drop', delay: 0.8 },
        { type: 'volatile', side: 'right', delay: 1.2 },
        { type: 'medic', side: 'left', delay: 1.7 },
      ],
    ],
  });

  // ---------------- Milo'nun dükkânı + şalter 2 (106-114) ----------------
  L.addShop(108, GR);
  L.place('pickup:chicken', 106, GR);
  L.addFriend('ayse', 104, GR, [
    'KARANLIKTAN KORKMA EVLADIM. ŞALTERLER KIRMIZI PARLAR.',
    'MANTAR İZİNİ GÖRÜRSEN TAKİP ET. YERDE BİR KAPAK VAR.',
    'SAĞDAKİ BÜYÜK CAM KAPSÜLÜN SOL DUVARINI KIR: KRİSTAL İÇERİDE!',
  ], [{ type: 'apple', count: 2 }]);
  L.addObjective('breaker', 113, GR, { say: 'ŞALTER 2 AÇIK! BİRİ KALDI' });

  // ---------------- Cam kapsül + şalter 3 (115-141, KARANLIK) ----------------
  L.fill(120, 7, 126, GR - 1, S);            // kapsül bloğu (üstünden geçilir)
  L.fill(121, 8, 125, GR - 1, T.EMPTY);
  L.fillBack(121, 8, 125, GR - 1, B.STONE);
  L.addCrackedWall(120, 8, 1, 4, 30);        // kırılabilir cam
  L.addCrystal(123, GR);                     // Kristal 3: kapsülün içi
  L.place('pickup:ammo_plasma', 125, GR);
  L.fill(116, 9, 117, 9, O);
  L.fill(128, 0, 138, 1, S);
  L.addAcidDropper(131, 1, GR, { interval: 1.8, offset: 0.2 });
  L.addAcidDropper(135, 1, GR, { interval: 1.8, offset: 1.0 });
  L.addObjective('breaker', 140, GR, { say: 'ŞALTER 3 AÇIK!' });

  // ---------------- İkinci kapsül arenası (143-166, AYDINLIK) ----------------
  L.fill(147, 8, 150, 8, O);
  L.fill(159, 8, 162, 8, O);
  for (const tx of [145, 149, 153, 157, 161, 164]) L.addDecor('bioPod', tx, 9.75);
  L.arenas.push({
    id: 'bio2',
    go: 'none',   // cikis kapisi hemen yaninda: GO isareti anlamsiz
    trigger: { x: 147 * TS, y: 0, w: 2 * TS, h: 12 * TS },
    bounds: { x: 143 * TS, y: 0, w: 24 * TS, h: 16 * TS },
    groundY: GR * TS,
    waves: [
      [
        { type: 'drone', side: 'left' },
        { type: 'drone', side: 'right', delay: 0.4 },
        { type: 'ninja', side: 'left', delay: 0.9 },
        { type: 'hooker', side: 'right', delay: 1.3 },
      ],
      [
        { type: 'brute', side: 'right' },
        { type: 'bomber', side: 'left', delay: 0.45 },
        { type: 'gunner', side: 'drop', delay: 1.0 },
        { type: 'shieldbearer', side: 'left', delay: 1.5 },
      ],
    ],
  });

  // ---------------- Mekik çıkışı (167-189) ----------------
  L.place('pickup:chicken', 172, GR);
  L.setExit(184, GR);

  L.featureEvents.blackout = {
    banner: 'ISIKLAR SONDU!', trauma: 0.4, flash: false, ring: false,
    run: (scene) => { if (scene.script) { scene.script.dark = true; scene.script.flicker = 0.6; } },
  };
  L.featureEvents.lights = {
    banner: 'ISIKLAR GELDI! CIKIS ACIK', trauma: 0.3, ring: false,
    run: (scene) => { if (scene.script) { scene.script.dark = false; scene.script.flicker = 0.5; } },
  };

  L.spawn = { x: 2 * TS, y: GR * TS - 26 };
  L.groundY = GR * TS;

  // Karanlıkta parlayan işaretler (dünya koordinatı)
  const GLOWS = [
    { x: 45 * TS + 8, y: 11 * TS + 10, c: 'acid' }, { x: 46 * TS + 6, y: 11 * TS + 13, c: 'acid' },
    { x: 47 * TS + 4, y: 11 * TS + 14, c: 'acid' }, { x: 48 * TS + 10, y: 11 * TS + 14, c: 'acid' },
    { x: 49 * TS + 2, y: 11 * TS + 12, c: 'acid' },
  ];

  L.script = {
    dark: false,
    flicker: 0,
    init(scene) {
      // Değişen arena: her dalgada ışık titrer (kapsüller kırılırken)
      bus.on('arena:wave', (e) => { if (e.arena && !e.arena.isBoss) this.flicker = 0.5; }, scene);
    },
    update(scene, dt) {
      if (this.flicker > 0) this.flicker = Math.max(0, this.flicker - dt);
    },
    renderScreen(r, scene, cam) {
      const flick = this.flicker > 0 && Math.floor(this.flicker * 24) % 2 === 0;
      if (!this.dark) {
        if (flick) { r.setAlpha(0.5); r.rect(0, 0, r.width, r.height, PAL.darkness); r.setAlpha(1); }
        return;
      }
      const p = scene.player;
      const done = scene.features.objectives.filter((o) => o.done).length;
      const ox = -cam.x + (r.shakeX || 0);
      const oy = -cam.y + (r.shakeY || 0);
      const rad = LIGHT_R[Math.min(done, LIGHT_R.length - 1)] * (flick ? 0.55 : 1);
      drawDarkness(r, p.cx + ox, p.cy + oy, rad, 0.95);
      // Parlayan ipuçları: mantar izi, şalterler, çıkış yönü
      const t = scene.game.time;
      for (const g of GLOWS) {
        r.setAlpha(0.55 + 0.35 * Math.sin(t * 3 + g.x));
        r.rect(Math.round(g.x + ox) - 1, Math.round(g.y + oy) - 1, 3, 3, PAL.bioGreenLight);
      }
      for (const o of scene.features.objectives) {
        if (o.done) continue;
        const bx = Math.round(o.x + o.w / 2 + ox);
        const by = Math.round(o.y + oy);
        r.setAlpha(Math.floor(t * 4) % 2 ? 0.9 : 0.5);
        r.rect(bx - 2, by - 8, 4, 4, PAL.laserWarn);
        r.rect(bx - 1, by + 4, 2, 6, PAL.laserWarn);
      }
      r.setAlpha(1);
    },
  };

  L.signs = [
    { x: 8 * TS, y: 5 * TS, text: 'BOLUM 14: BIYO LABORATUVAR' },
    { x: 8 * TS, y: 5 * TS + 8, text: '3 GUC SALTERINI AC!' },
    { x: 18 * TS, y: 3 * TS + 4, text: 'DUSUK YERCEKIMI' },
    { x: 108 * TS, y: 5 * TS, text: "MILO'NUN DUKKANI" },
    { x: 123 * TS, y: 5 * TS, text: 'CAM KAPSUL' },
    { x: 184 * TS, y: 5 * TS, text: 'UZAY ISTASYONUNA ->' },
  ];
  return L;
}
