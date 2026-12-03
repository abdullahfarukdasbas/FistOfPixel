// BÖLÜM 8 — İMPARATORLUK KALESİ (F3 yeniden tasarım: KISA SINAVLAR) — KISIM 1 FİNALİ
// Hedef: 3 MUHAFIZ SINAVINI geç (her odanın sonundaki mührü kır → sıradaki kapı açılır) → taht.
//   SINAV 1 — EZİCİ : üstte 3 ezici; ZOR YOL alttaki dar tünel (hızlı eziciler) → Kristal 1
//   SINAV 2 — LAZER : zamanlı + hareketli lazerler; ZOR YOL üst geçit → Kristal 2
//             *** İMPARATOR BALKONDA BELİRİR (unutulmaz an): yukarıdan tarayıcı lazerle saldırır, kaybolur ***
//   SINAV 3 — LAV   : yükselen lav çukurları + alev borusu; ZOR YOL lavın altında kalan sütun → Kristal 3
//   Taht öncesi Milo'nun son dükkânı → SİBER İMPARATOR (3 fazlı) → KISIM 1 TAMAMLANDI → Bölüm 9
// Harita 128×22 tile, zemin satırı 12. Taht odası tavansızdır (boss / arena kuralı).

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';
import { sprites } from '../../gfx/SpriteFactory.js';
import { bus } from '../../core/EventBus.js';
import { diff } from '../../core/Difficulty.js';

const TS = CONFIG.PHYSICS.TILE;
const GR = 12;

export function buildCitadel() {
  const L = new Level(128, 22, 'citadel');
  L.title = 'BOLUM 8: IMPARATORLUK KALESI';
  L.theme = 'imperial_citadel';
  L.next = 'desert';
  L.completeTitle = 'KISIM 1 TAMAMLANDI!';
  L.completeSubtitle = 'SIBER IMPARATOR YENILDI - KISIM 2 BASLIYOR!';
  L.objectiveLabel = 'MUHAFIZ SINAVI';
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;

  L.fill(0, GR, 127, 21, S);
  L.fill(0, GR, 127, GR, G);
  L.fill(0, 0, 99, 3, S);                    // sınav salonlarının tavanı
  L.fillBack(0, 4, 99, 11, B.STONE);

  // ---------------- Kale kapısı (0-10) ----------------
  L.addDecor('torch', 3, 7);
  L.addDecor('banner', 6, 4);
  L.place('pot', 8, GR);

  // ================= SINAV 1 — EZİCİ (11-35) =================
  L.addCrusher(16, 3, GR, 0);
  L.addCrusher(22, 3, GR, 0.6);
  L.addCrusher(28, 3, GR, 1.2);
  // Zor yol: zemin altındaki dar tünel (tek yönlü kapaktan in, hızlı eziciler)
  L.fill(13, GR + 1, 33, GR + 4, T.EMPTY);
  L.fillBack(13, GR + 1, 33, GR + 4, B.STONE);
  L.fill(13, GR, 14, GR, O);
  L.fill(32, GR, 33, GR, O);
  L.fill(30, GR + 3, 31, GR + 3, O);
  L.addCrusher(19, GR, GR + 5, 0.3);
  L.addCrusher(25, GR, GR + 5, 0.9);
  L.addCrystal(28, GR + 5);
  L.addAmbush('trial1', 18, { x: 11 * TS, y: 3 * TS, w: 25 * TS, h: 10 * TS }, [
    [
      { type: 'thug', side: 'right' },
      { type: 'brute', side: 'left', delay: 0.5 },
    ],
  ], { groundY: GR * TS });
  L.addObjective('seal', 34, GR, { opens: 'g1', say: 'BIRINCI MUHUR KIRILDI!' });
  L.addGate('g1', 36, 4, 36, 11);

  // ================= SINAV 2 — LAZER (37-61) =================
  L.addLaser(41, 3, GR, { off: 1.3, on: 0.8, offset: 0 });
  L.addLaser(45, 3, GR, { off: 1.3, on: 0.8, offset: 0.65 });
  L.addMovingLaser(49, 57, 3, GR, { speed: 50, off: 1.0, on: 1.3, offset: 0.2 });
  // Zor yol: üst geçit (lazerler buradan da geçer)
  L.fill(38, 9, 39, 9, O);
  L.fill(40, 7, 58, 7, O);
  L.addCrystal(57, 7);
  L.addAmbush('trial2', 43, { x: 37 * TS, y: 3 * TS, w: 25 * TS, h: 10 * TS }, [
    [
      { type: 'gunner', side: 'fixed', x: 52 * TS, y: 7 * TS },
      { type: 'ninja', side: 'drop', delay: 0.6 },
      { type: 'ninja', side: 'right', delay: 1.2 },
    ],
  ], { groundY: GR * TS });
  L.addObjective('seal', 60, GR, { opens: 'g2', say: 'IKINCI MUHUR KIRILDI!' });
  L.addGate('g2', 62, 4, 62, 11);
  // İmparator balkonda belirir (boss önizlemesi)
  L.addTrigger(47, 0, 47, 15, 'emperor');
  L.featureEvents.emperor = {
    banner: 'IMPARATOR!', trauma: 0.6, flash: false, ring: false,
    run: (scene) => { if (scene.script) scene.script.balcony = { t: 0, phase: 'appear' }; },
  };

  // ================= SINAV 3 — LAV (63-87) =================
  L.fill(66, GR, 70, GR + 3, T.EMPTY);
  L.fillBack(66, GR, 70, GR + 3, B.STONE);
  L.addRisingLava(66, 70, GR + 2, GR + 3, { risePx: 28, holdLow: 1.4, riseTime: 0.9, holdHigh: 1.0, fallTime: 0.9 });
  L.fill(68, GR, 68, GR, O);
  L.fill(74, GR, 81, GR + 3, T.EMPTY);
  L.fillBack(74, GR, 81, GR + 3, B.STONE);
  L.addRisingLava(74, 81, GR + 3, GR + 3, { risePx: 40, holdLow: 1.6, riseTime: 1.0, holdHigh: 1.2, fallTime: 1.0, offset: 0.8 });
  L.fill(77, GR + 2, 77, GR + 3, S);         // lavın altında kalan sütun (Kristal 3)
  L.addCrystal(77, GR + 2);
  L.fill(75, 9, 80, 9, O);                   // ana yol: lavın üstündeki köprü
  L.addFlamePipe(78, 3, { dir: 'down', height: 62, off: 1.5, on: 0.9, offset: 0.4 });
  L.addAmbush('trial3', 71, { x: 63 * TS, y: 3 * TS, w: 25 * TS, h: 10 * TS }, [
    [
      { type: 'brute', side: 'right' },
      { type: 'gunner', side: 'left', delay: 0.5 },
      { type: 'ninja', side: 'drop', delay: 1.0 },
    ],
  ], { groundY: GR * TS });
  L.addObjective('seal', 86, GR, { opens: 'g3', say: 'SON MUHUR! TAHT ODASI ACIK' });
  L.addGate('g3', 88, 4, 88, 11);

  // ---------------- Son dükkân (89-99) ----------------
  L.addShop(94, GR);
  L.place('pickup:chicken', 90, GR);
  L.place('pickup:chicken', 98, GR);
  L.place('pickup:ammo_pistol', 91, GR);
  L.addDecor('torch', 90, 7);
  L.addDecor('torch', 98, 7);

  // ---------------- Taht odası: Siber İmparator (100-127) ----------------
  L.fillBack(100, 2, 124, 11, B.STONE);
  L.fill(125, 0, 127, GR - 1, S);
  L.fill(104, 8, 107, 8, O);
  L.fill(118, 8, 121, 8, O);
  L.addDecor('throne', 111, 8.5);
  L.addDecor('banner', 103, 3);
  L.addDecor('banner', 111, 3);
  L.addDecor('banner', 122, 3);
  L.addDecor('torch', 101, 7);
  L.addDecor('torch', 123, 7);
  L.arenas.push({
    id: 'throne',
    boss: true,
    trigger: { x: 104 * TS, y: 0, w: 2 * TS, h: 12 * TS },
    bounds: { x: 101 * TS, y: 0, w: 24 * TS, h: 16 * TS },
    groundY: GR * TS,
    waves: [[{ type: 'emperor', side: 'fixed', x: 119 * TS }]],
  });

  L.spawn = { x: 2 * TS, y: GR * TS - 26 };
  L.groundY = GR * TS;

  // Balkon sahnesi: belir → zeminde hedef çizgisi → tarayıcı lazer → ışınlanıp kaybol
  const BX = 50 * TS;
  const BY = 7 * TS;     // üst geçidin hizası (İmparator geçidin üstünde belirir)
  L.script = {
    balcony: null,
    update(scene, dt) {
      const b = this.balcony;
      if (!b) return;
      b.t += dt;
      const p = scene.player;
      if (b.phase === 'appear' && b.t > 0.7) {
        b.phase = 'aim';
        b.t = 0;
        scene._showToast('IMPARATOR: TAHTIMA ULASAMAYACAKSIN!');
      } else if (b.phase === 'aim' && b.t > 0.9) {
        b.phase = 'sweep';
        b.t = 0;
        b.x = 38 * TS;
        bus.emit('emperor:laser', {});
      } else if (b.phase === 'sweep') {
        b.x = 38 * TS + Math.min(1, b.t / 2.6) * 22 * TS;
        // Yalnızca zemindeki alev yakar (üstünden zıplanır; üst geçit güvenli)
        if (p.alive && Math.abs(p.cx - b.x) < 9 && p.bottom > GR * TS - 20) {
          p.takeDamage(Math.round(CONFIG.LEVEL_TUNING.BALCONY_DAMAGE * diff('ENEMY_DAMAGE')), b.x, {});
        }
        if (b.t > 2.6) {
          b.phase = 'vanish';
          b.t = 0;
          scene.particles.ring(BX, BY - 30, 4, 130, '#2ce8f5', 0.3);
          bus.emit('emperor:teleport', { x: BX, y: BY - 30 });
        }
      } else if (b.phase === 'vanish' && b.t > 0.5) {
        this.balcony = null;
      }
    },
    renderWorld(r, scene) {
      const b = this.balcony;
      if (!b) return;
      const t = scene.game.time;
      // Altın balkon çıkıntısı
      r.rect(BX - 22, BY - 2, 44, 4, PAL.impGoldDark);
      r.rect(BX - 22, BY - 2, 44, 1, PAL.impGold);
      if (b.phase !== 'vanish' || Math.floor(t * 20) % 2) {
        const spr = sprites.get(b.phase === 'sweep' ? 'emperor1_cast' : 'emperor1_idle0');
        if (spr) r.sprite(spr.get(true, b.phase === 'appear' && Math.floor(t * 16) % 2 === 0), BX - 32, BY - 62);
      }
      if (b.phase === 'aim' && Math.floor(t * 12) % 2 === 0) {
        r.rect(38 * TS, GR * TS - 2, 22 * TS, 2, PAL.laserWarn);
      }
      if (b.phase === 'sweep') {
        // İnce görsel ışın + zeminde yakan alev (14×20)
        const x = Math.round(b.x);
        r.line(BX - 6, BY - 40, x, GR * TS - 4, PAL.laserCore);
        const fl = Math.floor(t * 20) % 2;
        r.rect(x - 7, GR * TS - 20 + fl, 14, 20 - fl, PAL.laser);
        r.rect(x - 4, GR * TS - 15, 8, 15, PAL.laserCore);
        r.rect(x - 2, GR * TS - 9, 4, 9, PAL.white);
      }
    },
  };

  L.signs = [
    { x: 6 * TS, y: 6 * TS, text: 'IMPARATORLUK KALESI' },
    { x: 6 * TS, y: 6 * TS + 8, text: '3 MUHAFIZ SINAVI' },
    { x: 14 * TS, y: 8 * TS, text: 'ZOR YOL: ASAGI' },
    { x: 49 * TS, y: 5 * TS + 4, text: 'ZOR YOL: YUKARI' },
    { x: 77 * TS, y: 6 * TS, text: 'ZOR YOL: LAVIN DIBI' },
    { x: 94 * TS, y: 5 * TS, text: 'SON DUKKAN' },
    { x: 94 * TS, y: 5 * TS + 8, text: 'CAN DOLDUR, YUKSELT' },
    { x: 104 * TS, y: 1 * TS + 4, text: 'TAHT ODASI' },
  ];
  return L;
}
