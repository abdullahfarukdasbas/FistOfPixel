// BÖLÜM 16 — OMEGA REAKTÖR (F4 yeniden tasarım: KISA REMİKS + ZAMANLI) — KAMPANYA FİNALİ
// Hedef: REAKTÖR AŞIRI ISINIYOR — geri sayım bitmeden çekirdeğe in.
//   *** GERİ SAYIM + İNİŞ (unutulmaz an): reaktör sarsılırken kat kat aşağı inersin;
//       boss odasına girince sayaç durur ***
//   Remiks 1 (KISIM 1 anısı)   : orman çöken köprüleri + kale ezicileri      → Kristal 1 köprülerin altında
//   Remiks 2 (KISIM 2 anısı)   : buzul kaygan buz + sarkıtlar + çöl ince kumu → Kristal 2 kumun altında
//   Remiks 3 (SON İNİŞ)        : düşük yerçekimli lab şaftı + hareketli lazer → Kristal 3 tavan oyuğunda
//   Son muhafız arenası → Milo'nun son dükkânı → OMEGA ÇEKİRDEK (3 fazlı final)
// Harita 196×40 tile. Boss odası zemini satır 36 (eski düzen +24 satır), tavansız.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';

const TS = CONFIG.PHYSICS.TILE;
const R1 = 8;      // giriş + remiks 1 köprüleri
const R1B = 12;    // ezici koridoru
const R2 = 20;     // remiks 2
const GR = 36;     // arena / dükkân / boss odası

export function buildOmega() {
  const L = new Level(196, 40, 'omega');
  L.title = 'BOLUM 16: OMEGA REAKTOR';
  L.theme = 'omega_reactor';
  L.next = null; // 16 Bölümlük Kampanya Gerçek Finali
  L.victoryTitle = 'HIKAYE TAMAMLANDI!';
  L.victoryText = 'OMEGA CEKIRDEK YOK EDILDI - 16 BOLUM ZAFERLE BITTI!';
  L.timer = { seconds: CONFIG.LEVEL_TUNING.TIMER.omega, label: 'REAKTOR ERIYOR' };
  L.parTime = 200;
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;
  const E = T.EMPTY;

  L.fill(0, 0, 195, 39, S);

  // ---------------- Reaktör girişi (1-16) ----------------
  L.fill(1, 2, 16, R1 - 1, E);
  L.fillBack(1, 2, 16, R1 - 1, B.STONE);
  L.fill(0, R1, 16, R1, G);
  L.addDecor('reactorPillar', 4, R1 - 3);
  L.addDecor('reactorPillar', 13, R1 - 3);

  // ================= REMİKS 1 — KISIM 1 ANISI (17-52) =================
  // Orman: çöken köprüler (derin reaktör kuyusu üstünde)
  L.fill(17, 2, 31, 38, E);
  L.fillBack(17, 2, 31, 38, B.STONE);
  L.addCrumble(17, R1, 3);
  L.addCrumble(22, R1, 3);
  L.addCrumble(27, R1, 3);
  L.placeCoins(18, 29, R1 - 2, 1);
  // Kristal 1: köprülerin altındaki çıkıntı + geri fırlatan ped
  L.fill(21, 16, 25, 16, S);
  L.addCrystal(21, 16);
  L.addJumpPad(24, 16, 610);
  // Kale: ezici koridoru
  L.fill(32, R1, 52, R1B - 1, E);
  L.fillBack(32, R1, 52, R1B - 1, B.STONE);
  L.fill(32, R1B, 52, R1B, G);
  L.addCrusher(38, R1 - 1, R1B, 0);
  L.addCrusher(45, R1 - 1, R1B, 0.7);
  L.addDecor('torch', 35, R1 + 1);
  L.addDecor('torch', 50, R1 + 1);

  // ================= REMİKS 2 — KISIM 2 ANISI (53-95) =================
  L.fill(53, R1, 56, R2 - 1, E);             // aşağı iniş deliği
  L.fillBack(53, R1, 56, R2 - 1, B.STONE);
  L.fill(57, 16, 95, R2 - 1, E);
  L.fillBack(57, 16, 95, R2 - 1, B.STONE);
  L.fill(53, R2, 95, R2, G);
  // Buzul: kaygan buz + düşen sarkıtlar
  L.addIce(58, R2, 70, R2);
  L.addIcicle(61, 15, R2);
  L.addIcicle(66, 15, R2);
  L.addAmbush('remixIce', 72, { x: 56 * TS, y: 8 * TS, w: 40 * TS, h: 14 * TS }, [
    [
      { type: 'ninja', side: 'right' },
      { type: 'brute', side: 'left', delay: 0.6 },
    ],
  ], { groundY: R2 * TS });
  // Çöl: ince kum tabakası → altında gizli oda (Kristal 2)
  L.fill(75, R2 + 1, 83, R2 + 3, E);
  L.fillBack(75, R2 + 1, 83, R2 + 3, B.STONE);
  L.addQuicksand(77, R2, 80, R2);
  L.addCrystal(82, R2 + 4);
  L.placeCoins(76, 78, R2 + 4, 1);
  L.place('pickup:apple', 88, R2);

  // ================= REMİKS 3 — SON İNİŞ (96-111) =================
  L.fill(96, 16, 111, GR - 1, E);
  L.fillBack(96, 16, 111, GR - 1, B.STONE);
  L.addLowGravity(96, 111, 16, GR);
  L.fill(98, 23, 101, 23, O);
  L.fill(105, 28, 109, 28, O);
  L.fill(98, 32, 102, 32, O);
  L.addMovingLaser(97, 110, 29, GR, { speed: 46, off: 1.2, on: 1.1, offset: 0 });
  L.addAcidDropper(103, 15, GR, { interval: 2.0, offset: 0.5 });
  // Kristal 3: şaft tavanındaki oyuk (düşük yerçekiminde sıçra)
  L.fill(106, 12, 108, 15, E);
  L.fillBack(106, 12, 108, 15, B.STONE);
  L.addCrystal(107, 15);

  // ---------------- Son muhafız arenası (112-135) ----------------
  L.fill(112, 20, 189, GR - 1, E);
  L.fillBack(112, 20, 189, GR - 1, B.STONE);
  L.fill(96, GR, 189, GR, G);
  L.fill(116, 32, 119, 32, O);
  L.fill(128, 32, 131, 32, O);
  L.addDecor('reactorPillar', 114, GR - 3);
  L.addDecor('reactorPillar', 133, GR - 3);
  L.arenas.push({
    id: 'omegaGuard',
    trigger: { x: 115 * TS, y: 20 * TS, w: 2 * TS, h: 16 * TS },
    bounds: { x: 112 * TS, y: 20 * TS, w: 24 * TS, h: 18 * TS },
    groundY: GR * TS,
    waves: [
      [
        { type: 'brute', side: 'left' },
        { type: 'drone', side: 'right', delay: 0.35 },
        { type: 'bomber', side: 'right', delay: 0.85 },
        { type: 'volatile', side: 'left', delay: 1.4 },
      ],
      [
        { type: 'ninja', side: 'left' },
        { type: 'ninja', side: 'right', delay: 0.35 },
        { type: 'gunner', side: 'left', delay: 1.0 },
        { type: 'hooker', side: 'right', delay: 1.5 },
        { type: 'medic', side: 'left', delay: 2.0 },
      ],
    ],
  });

  // ---------------- Milo'nun son dükkânı (136-149) ----------------
  L.addShop(142, GR);
  L.addDecor('reactorPillar', 137, GR - 3);
  L.addDecor('reactorPillar', 148, GR - 3);
  L.place('pickup:chicken', 139, GR);
  L.addFriend('osman', 137, GR, [
    'SON KAPIYA GELDİN EVLAT. BÜTÜN KÖY SENİ BEKLİYOR.',
    'O ÇEKİRDEK BİZDEN KORKUYOR. SENDEN DAHA ÇOK.',
    'YEN ONU... SONRA EVE GEL. SOFRAN HAZIR.',
  ], [{ type: 'coin', count: 6 }], { opens: 'osmanHatch' });
  // Osman Dede'nin kilitli kapağı: reaktör altı depo odası (altın + can); yalnızca Osman'la konuşunca açılır
  // (2 tile yüksekliğinde oda: zemin satırı GR+3 harita tabanı; 48px düşüş tek zıplamayla çıkılır)
  L.fill(140, GR + 1, 148, GR + 2, E);
  L.fillBack(140, GR + 1, 148, GR + 2, B.STONE);
  L.addGate('osmanHatch', 143, GR, 144, GR, { hatch: true });
  L.placeCoins(140, 142, GR + 3, 2);
  L.placeCoins(145, 148, GR + 3, 2);
  L.place('pickup:chicken', 141, GR + 3);
  L.place('pickup:apple', 147, GR + 3);
  L.place('pickup:chicken', 145, GR);
  L.place('pickup:chicken', 149, GR);        // F5: final öncesi tam can
  L.place('pickup:ammo_plasma', 146, GR);

  // ---------------- Reaktör odası: OMEGA ÇEKİRDEK (150-195) ----------------
  // Tavansız 24-tile boss arenası; çekirdeğe tam isabet eden 2 kademeli yan platformlar (satır 33 ve 31)
  L.fill(157, GR - 3, 160, GR - 3, O);
  L.fill(175, GR - 3, 178, GR - 3, O);
  L.fill(160, GR - 5, 163, GR - 5, O);
  L.fill(172, GR - 5, 175, GR - 5, O);
  L.addDecor('reactorPillar', 155, GR - 3);
  L.addDecor('reactorPillar', 167.5, GR - 3);
  L.addDecor('reactorPillar', 180, GR - 3);
  L.arenas.push({
    id: 'omegaCoreRoom',
    boss: true,
    trigger: { x: 160 * TS, y: 24 * TS, w: 2 * TS, h: 12 * TS },
    bounds: { x: 156 * TS, y: 24 * TS, w: 24 * TS, h: 16 * TS },
    groundY: GR * TS,
    waves: [[{ type: 'omega', side: 'fixed', x: 168 * TS }]],
  });
  // Boss odasına girince sayaç durur
  L.addTrigger(150, 20, 155, GR - 1, 'core');
  L.featureEvents.core = { stopTimer: true, banner: 'SAYAC DURDU!', trauma: 0.4, flash: false, ring: false };

  L.spawn = { x: 3 * TS, y: R1 * TS - 26 };
  L.groundY = GR * TS;
  L.parallaxRef = (GR - 12) * TS;

  // Reaktör sarsıntısı: sayaç azaldıkça sıklaşır
  L.script = {
    quake: 2.5,
    update(scene, dt) {
      const tm = scene.features.timer;
      if (!tm || !tm.running) return;
      this.quake -= dt;
      if (this.quake <= 0) {
        const k = 1 - tm.left / tm.total;
        this.quake = 3.2 - 2.2 * k;
        scene.camera.addTrauma(0.12 + 0.25 * k);
        scene.particles.dust(scene.player.cx + Math.sin(scene.game.time * 7) * 100, scene.camera.y + 4, 3, 8);
      }
    },
  };

  L.signs = [
    { x: 8 * TS, y: 3 * TS + 4, text: 'FINAL: OMEGA REAKTOR' },
    { x: 8 * TS, y: 3 * TS + 12, text: 'SAYAC BITMEDEN CEKIRDEGE IN!' },
    { x: 24 * TS, y: 3 * TS + 4, text: 'KISIM 1 ANISI' },
    { x: 88 * TS, y: 16 * TS + 6, text: 'KISIM 2 ANISI' },
    { x: 103 * TS, y: 18 * TS, text: 'SON INIS' },
    { x: 142 * TS, y: 30 * TS, text: 'SON DUKKAN' },
    { x: 168 * TS, y: 21 * TS + 4, text: 'OMEGA CEKIRDEK ODASI' },
  ];
  return L;
}
