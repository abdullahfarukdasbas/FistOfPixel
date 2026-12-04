// BÖLÜM 10 — GECE LİMANI (F4 yeniden tasarım: DÜZ + ZAMANLI)
// Hedef: GEMİ KALKMADAN 5 KARGO KONTEYNERİNİ PATLAT (geri sayım). Dükkân yok, kilitli arena yok.
//   İskele → vinç boşluğu (hareketli vinç platformlarında dövüş) → konteyner sahası (dron pusuları)
//   → vinç kulesi → ikinci vinç boşluğu → yük gemisi (güverte + köprü üstü)
//   Kristaller: 1) vinç kabininin içi · 2) konteyner yığınının ARKASI (zaman kaybettirir) · 3) geminin direği
//   *** BATAN GEMİ (unutulmaz an): son kargo patlayınca gemi yan yatar, su yükselir —
//       eğilen güverteden PRUVAYA koş, filikaya bin (çıkış) ***
// Harita 190×24 tile: iskele zemini satır 16, gemi güvertesi satır 12.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';

const TS = CONFIG.PHYSICS.TILE;
const GR = 16;     // iskele
const DECK = 12;   // gemi güvertesi

export function buildHarbor() {
  const L = new Level(190, 24, 'harbor');
  L.title = 'BOLUM 10: GECE LIMANI';
  L.theme = 'harbor';
  L.next = 'glacier';
  L.objectiveLabel = 'KARGO';
  L.exitLocked = true;
  L.allObjectivesEvent = 'sink';
  L.timer = { seconds: CONFIG.LEVEL_TUNING.TIMER.harbor, label: 'GEMI KALKIYOR', stopOn: 'objectives' };
  L.parTime = 150;
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;

  L.fill(0, GR, 122, 23, G);

  // ---------------- İskele girişi (0-14) ----------------
  L.addDecor('bollard', 3, GR - 1);
  L.addDecor('bollard', 12, GR - 1);
  L.place('crate', 8, GR);

  // ---------------- Vinç boşluğu 1 (15-34) ----------------
  L.fill(15, GR, 34, 23, T.EMPTY);
  L.addPlatform({ path: [{ x: 16 * TS, y: 15 * TS }, { x: 23 * TS, y: 15 * TS }], w: 3 * TS, speed: 50, wait: 0.4 });
  L.addPlatform({ path: [{ x: 26 * TS, y: 14 * TS }, { x: 31 * TS, y: 13 * TS }], w: 3 * TS, speed: 48, wait: 0.4 });
  L.addDecor('craneHook', 20, 4, { len: 40 });
  L.addDecor('craneHook', 29, 3, { len: 44 });
  L.placeCoins(18, 22, 12, 1);

  // ---------------- Konteyner sahası (35-63) ----------------
  L.fill(42, 11, 47, GR - 1, S);             // yığın 1 (üstünde kargo 1)
  L.fill(39, 13, 41, 13, O);
  L.addObjective('cargo', 45, 11, { say: 'KARGO PATLADI! DORDU KALDI' });
  L.fill(52, 8, 58, GR - 1, S);              // yüksek yığın (arkasında Kristal 2)
  L.fill(49, 12, 51, 12, O);
  L.fill(50, 9, 51, 9, O);
  L.fill(61, 12, 63, GR - 1, S);
  L.addCrystal(59, GR);                      // iki yığın arasındaki dar boşluğun dibi
  L.placeCoins(59, 60, GR, 1);
  L.addAmbush('yard', 48, { x: 36 * TS, y: 2 * TS, w: 30 * TS, h: 16 * TS }, [
    [
      { type: 'drone', side: 'right' },
      { type: 'drone', side: 'left', delay: 0.5 },
      { type: 'gunner', side: 'fixed', x: 55 * TS, y: 8 * TS, delay: 0.9 },
      { type: 'volatile', side: 'left', delay: 1.3 },
      { type: 'medic', side: 'right', delay: 1.8 },
    ],
  ], { groundY: GR * TS });

  // ---------------- Vinç kulesi + kabin (64-80) ----------------
  L.fill(66, 7, 67, GR - 1, S);              // kule ayağı (tepesi satır 7)
  L.fill(70, 2, 74, 6, S);                   // kabin
  L.fill(71, 3, 73, 5, T.EMPTY);
  L.fillBack(71, 3, 73, 5, B.STONE);
  L.fill(71, 6, 73, 6, O);                   // kabin tabanı (alttan girilir)
  L.fill(70, 9, 73, 9, O);                   // kabinin altındaki basamak
  for (const row of [13, 10]) L.fill(64, row, 65, row, O);
  L.addCrystal(72, 6);
  L.addObjective('cargo', 76, GR, { say: 'BIR KARGO DAHA!' });

  // ---------------- Vinç boşluğu 2 (81-104) ----------------
  L.fill(81, GR, 104, 23, T.EMPTY);
  L.addPlatform({ path: [{ x: 82 * TS, y: 15 * TS }, { x: 89 * TS, y: 14 * TS }], w: 3 * TS, speed: 52, wait: 0.4 });
  L.fill(92, 12, 94, 23, S);                 // konteyner adası (kargo 3)
  L.addObjective('cargo', 93, 12, { say: 'IKISI GEMIDE!' });
  L.addPlatform({ path: [{ x: 96 * TS, y: 14 * TS }, { x: 102 * TS, y: 15 * TS }], w: 3 * TS, speed: 54, wait: 0.4 });
  L.addDecor('craneHook', 86, 3, { len: 46 });
  L.addDecor('craneHook', 99, 2, { len: 50 });
  L.addAmbush('cranes', 83, { x: 80 * TS, y: 2 * TS, w: 26 * TS, h: 16 * TS }, [
    [
      { type: 'drone', side: 'drop' },
      { type: 'drone', side: 'right', delay: 0.6 },
    ],
  ], { groundY: GR * TS });

  // ---------------- İskele sonu + iskele köprüsü (105-122) ----------------
  // MİNİ BOSS "Vinç Operatörü Robot": gemiye çıkmadan önce kilitli iskele arenası (tile 105-124).
  // Dövüş sırasında geri sayım durur (LevelScene → timer.paused), böylece boss 200 sn'lik süreyi yemez.
  L.arenas.push({
    id: 'craneBoss',
    boss: true,
    trigger: { x: 105 * TS, y: 2 * TS, w: 2 * TS, h: 16 * TS },
    bounds: { x: 105 * TS, y: 2 * TS, w: 19 * TS, h: 16 * TS },
    groundY: GR * TS,
    waves: [[{ type: 'cranebot', side: 'fixed', x: 117 * TS }]],
  });
  L.place('pickup:chicken', 110, GR);
  L.fill(117, 14, 119, 14, O);
  L.fill(120, DECK, 122, DECK, O);           // gemiye iskele köprüsü

  // ---------------- YÜK GEMİSİ (123-189) ----------------
  L.fill(123, DECK, 186, 23, S);             // gövde
  L.fill(123, DECK, 179, DECK, G);           // güverte
  L.fill(180, 8, 186, DECK - 1, S);          // pruva (yüksek)
  L.fill(177, 10, 179, 10, O);
  // Direk (Kristal 3) + yardalar
  L.fillBack(140, 2, 140, DECK - 1, B.STONE);   // direk (arka plan, güverte yolunu kesmez)
  L.fill(137, 9, 139, 9, O);
  L.fill(141, 6, 143, 6, O);
  L.fill(137, 3, 139, 3, O);
  L.addCrystal(138, 3);
  L.addObjective('cargo', 133, DECK, { say: 'SON KARGO KOPRU USTUNDE!' });
  // Köprü üstü (kaptan köşkü)
  L.fill(160, 5, 168, DECK - 1, S);
  L.fill(157, 9, 159, 9, O);
  L.fill(155, 6, 157, 6, O);
  L.addObjective('cargo', 164, 5);
  L.addAmbush('deckRaid', 128, { x: 122 * TS, y: 0, w: 40 * TS, h: 16 * TS }, [
    [
      { type: 'gunner', side: 'fixed', x: 150 * TS, y: DECK * TS },
      { type: 'brute', side: 'right', delay: 0.5 },
      { type: 'drone', side: 'drop', delay: 1.0 },
      { type: 'shieldbearer', side: 'right', delay: 1.4 },
    ],
    [
      { type: 'ninja', side: 'right' },
      { type: 'gunner', side: 'fixed', x: 164 * TS, y: 5 * TS, delay: 0.5 },
      { type: 'hooker', side: 'fixed', x: 154 * TS, y: DECK * TS, delay: 0.9 },
    ],
  ], { groundY: DECK * TS });
  L.setExit(184, 8);

  // Batan gemi: su yükselir (olayla silahlanır), dünya yan yatar
  L.setRise('water', 99, 24, 9, { ...CONFIG.LEVEL_TUNING.CHASE.harbor, armed: false, banner: 'GEMI BATIYOR! PRUVAYA KOS!', endBanner: 'FILIKAYA BIN!' });
  L.featureEvents.sink = {
    armChase: true, trauma: 1, flash: false, ring: false,
    run: (scene) => { if (scene.script) scene.script.sinking = true; },
  };

  L.spawn = { x: 2 * TS, y: GR * TS - 26 };
  L.parallaxRef = (GR - 12) * TS;
  L.groundY = 12 * TS;

  L.script = {
    sinking: false,
    update(scene, dt) {
      if (!this.sinking) return;
      const target = 0.11;
      scene.roll = (scene.roll || 0) + (target - (scene.roll || 0)) * Math.min(1, dt * 0.8);
    },
  };

  L.signs = [
    { x: 8 * TS, y: 9 * TS, text: 'BOLUM 10: GECE LIMANI' },
    { x: 8 * TS, y: 9 * TS + 8, text: 'GEMI KALKMADAN 5 KARGOYU PATLAT!' },
    { x: 25 * TS, y: 9 * TS, text: 'VINC PLATFORMLARI' },
    { x: 56 * TS, y: 5 * TS + 4, text: 'YIGININ ARKASI?' },
    { x: 72 * TS, y: 11 * TS, text: 'VINC KABINI' },
    { x: 102 * TS, y: 11 * TS, text: 'VINC OPERATORU: SAYAC DURUR' },
    { x: 115 * TS, y: 9 * TS, text: 'GEMIYE ->' },
  ];
  return L;
}
