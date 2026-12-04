// BÖLÜM 9 — ÇÖL HARABELERİ (F4 yeniden tasarım: MERKEZ / KEŞİF, uzun)
// Hedef: 3 HARİTA PARÇASI bul → tapınak kapısı açılır. Başlangıç VAHADA (Milo'nun dükkânı merkezde).
//   BATI  : harabe kulübesinde parça 1 · batan kum çukurları · sütunlardan bombacı pususu
//           Kristal 1: İNCE KUM TABAKASI — içine batarsan alttaki gizli odaya düşersin
//   VAHA  : dükkân · yüksek sütun → Kristal 2 yalnızca KUM FIRTINASI sırasında görünür
//   PİRAMİT (vahanın doğusu): basamaklardan tepe → parça 2, bombacılar basamaklarda
//   DOĞU  : kum vadisi üstünde çöken köprüler, kumullarda pusu, yıkık kulenin tepesinde parça 3
//           Kristal 3: kuleden tapınak ÇATISINA atla
//   TAPINAK: kapı açılınca giriş salonunda TEK KİLİTLİ ARENA → TAPINAK ÇÖKER (unutulmaz an):
//           tavan arkadan çökerek kovalar → çıkış kapısı
// Kum fırtınası (betik): aralıklarla görüş azalır. Harita 200×30 tile, zemin satırı 20.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';

const TS = CONFIG.PHYSICS.TILE;
const GR = 20;

function quicksandPit(L, x0, x1) {
  L.fill(x0, GR, x1, GR + 2, T.EMPTY);
  L.addQuicksand(x0, GR, x1, GR + 2);
  L.fill(x0, GR + 3, x1, GR + 3, T.STONE);
}

export function buildDesert() {
  const L = new Level(200, 30, 'desert');
  L.title = 'BOLUM 9: COL HARABELERI';
  L.theme = 'desert';
  L.next = 'harbor';
  L.objectiveLabel = 'HARITA';
  L.allObjectivesOpen = 'templeDoor';
  L.parTime = 330;
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;

  L.fill(0, GR, 199, 29, G);

  // ================= BATI HARABELERİ (1-58) =================
  // Harabe kulübesi: parça 1
  L.fill(2, 14, 12, 14, S);
  L.fill(12, 15, 12, 17, S);
  L.fillBack(2, 15, 11, GR - 1, B.STONE);
  L.addObjective('map', 5, GR, { say: 'HARITA PARCASI! TAPINAK DOGUDA...' });
  L.place('pot', 9, GR);
  L.addDecor('torch', 7, 16);
  // Devrik sütunlar
  L.fill(20, 18, 21, GR - 1, S);
  L.fill(38, 17, 39, GR - 1, S);
  L.addDecor('obelisk', 16, 17);
  // Kristal 1: ince kum tabakasının altındaki gizli oda
  L.fill(25, GR, 35, GR + 3, S);
  L.fill(26, GR + 1, 34, GR + 3, T.EMPTY);
  L.fillBack(26, GR + 1, 34, GR + 3, B.STONE);
  L.addQuicksand(28, GR, 31, GR);
  L.addCrystal(32, GR + 4);
  L.placeCoins(27, 29, GR + 4, 2);
  L.place('pickup:apple', 34, GR + 4);
  quicksandPit(L, 44, 49);
  L.placeCoins(45, 48, 17, 1);
  L.addAmbush('westRuins', 40, { x: 14 * TS, y: 6 * TS, w: 45 * TS, h: 18 * TS }, [
    [
      { type: 'bomber', side: 'fixed', x: 38.5 * TS, y: 17 * TS },
      { type: 'thug', side: 'right', delay: 0.4 },
      { type: 'thug', side: 'left', delay: 0.9 },
      { type: 'volatile', side: 'right', delay: 1.4 },
    ],
    [
      { type: 'bomber', side: 'fixed', x: 21 * TS, y: 18 * TS },
      { type: 'ninja', side: 'drop', delay: 0.6 },
    ],
  ], { groundY: GR * TS });

  // ================= VAHA (59-81) =================
  L.addShop(68, GR);
  L.addDecor('obelisk', 61, 17);
  L.place('pickup:chicken', 64, GR);
  L.addFriend('osman', 62, GR, [
    'GENCKEN BU COLU YAYAN GECTIM. HARITA DOGRU SOYLER.',
    'FIRTINA KOPUNCA YUKSEK SUTUNUN TEPESINE BAK.',
    'KUMUN HER YERI SAGLAM DEGILDIR. BAZEN BATTIGIN YER BIR KAPIDIR.',
  ], [{ type: 'chicken', count: 1 }], { opens: 'osmanHatch' });
  // Osman Dede'nin kilitli kapağı: kum altı depo odası (altın + can); kapak yalnızca Osman'la konuşunca açılır
  L.fill(61, 21, 69, 23, T.EMPTY);
  L.fillBack(61, 21, 69, 23, B.STONE);
  L.fill(65, 23, 66, 23, S);                 // basamak: odadan kapaktan çıkış
  L.addGate('osmanHatch', 65, GR, 66, GR, { hatch: true });
  L.placeCoins(61, 64, 24, 2);
  L.placeCoins(67, 69, 24, 2);
  L.place('pickup:chicken', 62, 24);
  L.place('pickup:apple', 68, 24);
  L.place('pot', 71, GR);
  // Yüksek sütun: tepesinde fırtınada beliren kristal
  L.fill(77, 10, 78, GR - 1, S);
  L.fill(72, 16, 74, 16, O);
  L.fill(74, 13, 76, 13, O);
  L.addCrystal(77, 10, { when: 'storm' });

  // ================= PİRAMİT (82-100) =================
  for (const [x0, x1, r0] of [[82, 100, 18], [84, 98, 16], [86, 96, 14], [88, 94, 12], [90, 92, 10]]) L.fill(x0, r0, x1, r0 + 1, G);
  L.addObjective('map', 91, 10, { say: 'IKINCI PARCA! SON PARCA DOGU KUMULLARINDA' });
  L.addAmbush('pyramid', 86, { x: 80 * TS, y: 2 * TS, w: 24 * TS, h: 20 * TS }, [
    [
      { type: 'bomber', side: 'fixed', x: 93.5 * TS, y: 12 * TS },
      { type: 'bomber', side: 'fixed', x: 97 * TS, y: 16 * TS, delay: 0.4 },
      { type: 'thug', side: 'right', delay: 0.9 },
    ],
  ], { groundY: GR * TS });

  // ================= DOĞU KUMULLARI (101-149) =================
  L.fill(103, 18, 108, GR - 1, G);           // kumul
  L.fill(104, 17, 107, 17, G);
  quicksandPit(L, 112, 127);
  L.addCrumble(113, 17, 3);
  L.addCrumble(118, 16, 3);
  L.addCrumble(123, 17, 3);
  L.placeCoins(114, 125, 14, 1);
  L.fill(129, 18, 133, GR - 1, G);           // kumul
  L.addAmbush('dunes', 108, { x: 100 * TS, y: 6 * TS, w: 48 * TS, h: 18 * TS }, [
    [
      { type: 'bomber', side: 'fixed', x: 105.5 * TS, y: 17 * TS },
      { type: 'gunner', side: 'fixed', x: 131 * TS, y: 18 * TS, delay: 0.4 },
      { type: 'ninja', side: 'drop', delay: 1.0 },
    ],
    [
      { type: 'brute', side: 'right' },
      { type: 'bomber', side: 'left', delay: 0.6 },
      { type: 'shieldbearer', side: 'left', delay: 1.2 },
    ],
  ], { groundY: GR * TS });
  // Yıkık kule: parça 3
  L.fill(140, 12, 146, GR - 1, S);
  L.fill(135, 17, 137, 17, O);
  L.fill(137, 14, 139, 14, O);
  L.addObjective('map', 144, 12, { say: 'SON PARCA! TAPINAK KAPISI ACILIYOR!' });
  // Kristal 3: tapınak çatısı (kuleden atla)
  L.fill(147, 10, 148, 10, O);
  L.addCrystal(165, 8);

  // ================= TAPINAK (150-199) =================
  L.fill(150, 8, 199, GR - 1, S);
  L.fill(151, 12, 197, GR - 1, T.EMPTY);
  L.fillBack(151, 12, 197, GR - 1, B.STONE);
  L.addGate('templeDoor', 150, 16, 150, GR - 1);
  L.addDecor('obelisk', 158, 17);
  L.addDecor('obelisk', 171, 17);
  L.addDecor('torch', 154, 14);
  L.addDecor('torch', 174, 14);
  L.fill(157, 17, 160, 17, O);
  L.fill(167, 17, 170, 17, O);
  L.arenas.push({
    id: 'templeHall',
    go: 'none',   // cikis kapisi hemen yaninda: GO isareti anlamsiz
    trigger: { x: 155 * TS, y: 12 * TS, w: 2 * TS, h: 8 * TS },
    bounds: { x: 152 * TS, y: 10 * TS, w: 24 * TS, h: 12 * TS },
    groundY: GR * TS,
    waves: [
      [
        { type: 'thug', side: 'right' },
        { type: 'bomber', side: 'right', delay: 0.4 },
        { type: 'thug', side: 'left', delay: 0.9 },
      ],
      [
        { type: 'brute', side: 'right' },
        { type: 'bomber', side: 'drop', delay: 0.6 },
        { type: 'ninja', side: 'left', delay: 1.1 },
      ],
      [
        { type: 'bomber', side: 'left' },
        { type: 'bomber', side: 'right', delay: 0.3 },
        { type: 'brute', side: 'drop', delay: 0.9 },
      ],
    ],
  });
  // Tapınak çöker: tavan arkadan kovalar
  L.setChase('collapse', 177, 151, 193, {
    ...CONFIG.LEVEL_TUNING.CHASE.desert,
    banner: 'TAPINAK COKUYOR! KAC!', endBanner: 'DISARI CIKTIN!',
  });
  L.addDecor('torch', 186, 14);
  L.place('pickup:chicken', 181, GR);
  L.setExit(196, GR);

  L.spawn = { x: 66 * TS, y: GR * TS - 26 };
  L.parallaxRef = (GR - 12) * TS;
  L.groundY = 12 * TS;

  // Kum fırtınası: 13 sn sakin → 1 sn uyarı → 6 sn fırtına (tapınak içinde hissedilmez)
  L.script = {
    init() {
      this.t = 4;
      this.storm = false;
      this.k = 0;
      this.warned = false;
    },
    update(scene, dt) {
      this.t += dt;
      const ph = this.t % 20;
      const was = this.storm;
      this.storm = ph >= 14;
      if (ph >= 13 && ph < 14 && !this.warned) {
        this.warned = true;
        scene._showToast('KUM FIRTINASI GELIYOR!');
      }
      if (ph < 13) this.warned = false;
      if (this.storm && !was) scene.camera.addTrauma(0.15);
      const inside = scene.player.cx > 151 * TS && scene.player.cy > 12 * TS;
      const target = this.storm && !inside ? 1 : 0;
      this.k += (target - this.k) * Math.min(1, dt * 2.5);
    },
    renderScreen(r, scene) {
      if (this.k < 0.02) return;
      const t = scene.game.time;
      r.setAlpha(0.55 * this.k);
      r.rect(0, 0, r.width, r.height, PAL.sand);
      r.setAlpha(0.35 * this.k);
      for (let i = 0; i < 40; i++) {
        const y = (i * 37 + Math.floor(t * 60)) % r.height;
        const x = r.width - ((i * 91 + Math.floor(t * 420)) % (r.width + 60));
        r.rect(x, y, 22 + (i % 4) * 6, 1, PAL.sandDark);
      }
      r.setAlpha(1);
    },
  };

  L.signs = [
    { x: 66 * TS, y: 13 * TS, text: 'KISIM 2: COL HARABELERI' },
    { x: 66 * TS, y: 13 * TS + 8, text: '3 HARITA PARCASINI BUL' },
    { x: 56 * TS, y: 16 * TS, text: '<- BATI HARABELERI' },
    { x: 91 * TS, y: 7 * TS, text: 'PIRAMIT' },
    { x: 110 * TS, y: 14 * TS, text: 'DOGU KUMULLARI ->' },
    { x: 30 * TS, y: 16 * TS, text: 'BU KUM INCE...' },
    { x: 75 * TS, y: 8 * TS, text: 'FIRTINADA PARLIYOR?' },
    { x: 152 * TS, y: 5 * TS, text: 'KAPI: 3 PARCA GEREKIR' },
  ];
  return L;
}
