// BÖLÜM 13 — VOLKANİK MADEN (F4 yeniden tasarım: DİKEY + KOVALAMACA)
// Hedef: MADEN ŞAFTINDAN YUKARI KAÇ.
//   Üs kampı (Milo'nun dükkânı) → MADEN VAGONU: lav hendeği üstündeki rayda giden vagon;
//   tavandan düşmanlar vagona atlar, tavan boruları alev püskürtür → şaft dibi
//   *** LAV SELİ (unutulmaz an): şafta girince lav yükselmeye başlar, durmak yok ***
//   Kristaller: 1) vagon yolunda tavan oyuğu (vagondan çift zıpla) · 2) şaftın yan odası (lav gelmeden önce)
//               3) şaft tepesindeki kiriş
// Harita 124×52 tile: kamp/vagon zemini satır 46, şaft x 90-107, çıkış koridoru satır 6.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';

const TS = CONFIG.PHYSICS.TILE;
const GR = 46;
const TOP = 6;

export function buildVolcano() {
  const L = new Level(124, 52, 'volcano');
  L.title = 'BOLUM 13: VOLKANIK MADEN';
  L.theme = 'volcano';
  L.next = 'biolab';
  L.parTime = 150;
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;
  const E = T.EMPTY;

  L.fill(0, 0, 123, 51, S);

  // ---------------- Üs kampı (1-21) ----------------
  L.fill(1, 36, 21, GR - 1, E);
  L.fillBack(1, 36, 21, GR - 1, B.STONE);
  L.fill(0, GR, 21, GR, G);
  L.addShop(12, GR);
  L.addDecor('torch', 4, 41);
  L.addDecor('torch', 19, 41);
  L.addDecor('mineCart', 7, GR - 1);
  L.place('crate', 3, GR);
  L.place('pickup:apple', 17, GR);
  L.addFriend('hasan', 15, GR, [
    'BIZI BU MADENDE CALISTIRDILAR! SIMDI SIRA ONLARDA.',
    'VAGONDAYKEN YUKARI BAK, TAVANDA BIR OYUK VAR.',
    'SAFTTA LAV YUKSELIR. YAN ODAYA GIRECEKSEN HIZLI OL!',
  ], [{ type: 'ammo_pistol', count: 1 }]);

  // ---------------- Vagon tüneli + lav hendeği (22-89) ----------------
  L.fill(22, 40, 89, GR - 1, E);
  L.fillBack(22, 40, 89, GR - 1, B.STONE);
  L.fill(22, GR, 89, 51, E);
  L.fillBack(22, GR, 89, 51, B.STONE);
  L.addRisingLava(22, 89, 49.6, 51, { risePx: 22, holdLow: 1.6, riseTime: 1.0, holdHigh: 0.8, fallTime: 1.0 });
  L.addPlatform({
    path: [{ x: 22 * TS, y: GR * TS }, { x: 85 * TS, y: GR * TS }],
    w: 5 * TS, speed: 62, wait: 0.6, style: 'cart', board: true, once: true, returnHome: true,
  });
  // Tavan alev boruları (vagonun üstüne yağar: vagon üzerinde kenara kaç)
  L.addFlamePipe(36, 39, { dir: 'down', height: 92, off: 1.8, on: 0.8, offset: 0 });
  L.addFlamePipe(48, 39, { dir: 'down', height: 92, off: 1.8, on: 0.8, offset: 0.9 });
  L.addFlamePipe(68, 39, { dir: 'down', height: 92, off: 1.8, on: 0.8, offset: 0.4 });
  L.addFlamePipe(78, 39, { dir: 'down', height: 92, off: 1.8, on: 0.8, offset: 1.3 });
  // Kristal 1: tavandaki oyuk (vagondan çift zıplayarak)
  L.fill(56, 36, 58, 39, E);
  L.fillBack(56, 36, 58, 39, B.STONE);
  L.addCrystal(57, 40);
  L.placeCoins(30, 33, 43, 1);
  L.placeCoins(60, 64, 43, 1);
  // Tavandan vagona atlayan düşmanlar (kullanıcı: "kafama 3 düşman atıyorsun, çok zor" → her tetikte tek düşman)
  L.addTrigger(30, 36, 30, 45, 'riders1');
  L.addTrigger(62, 36, 62, 45, 'riders2');

  // ---------------- Şaft dibi + şaft (90-107) ----------------
  L.fill(90, 1, 107, GR - 1, E);
  L.fillBack(90, 1, 107, GR - 1, B.STONE);
  L.fill(90, GR, 107, GR, G);
  L.place('pickup:chicken', 94, GR);
  const ledges = [
    [92, 96, 43], [99, 103, 40], [91, 95, 37], [100, 105, 34], [92, 96, 31], [98, 102, 28],
    [103, 106, 25], [96, 100, 22], [91, 95, 19], [97, 101, 16], [102, 106, 13], [96, 100, 9],
  ];
  for (const [a, b, row] of ledges) L.fill(a, row, b, row, O);
  L.fill(100, TOP, 101, TOP, O);
  // Kristal 2: şaftın sol duvarındaki yan oda (lav gelmeden git-dön)
  L.fill(84, 34, 89, 36, E);
  L.fillBack(84, 34, 89, 36, B.STONE);
  L.addCrystal(85, 37);
  L.placeCoins(87, 88, 37, 1);
  // Kristal 3: şaft tepesindeki kiriş
  L.fill(94, 4, 96, 4, O);
  L.addCrystal(95, 4);
  // Şaft dronları
  L.addTrigger(90, 27, 107, 27, 'shaftDrones');
  L.addTrigger(90, 15, 107, 15, 'shaftDrones2');

  // ---------------- Çıkış koridoru (104-123) ----------------
  L.fill(104, 1, 122, TOP - 1, E);
  L.fillBack(104, 1, 122, TOP - 1, B.STONE);
  L.fill(102, TOP, 122, TOP, G);
  L.fill(104, TOP + 1, 107, TOP + 1, S);
  L.addDecor('torch', 112, 3);
  L.setExit(118, TOP);

  // Lav seli: şafta girince silahlanır, ilk basamağa çıkınca başlar
  // (tetik yalnızca yüksekliğe bakar; vagon tünelinde zıplamak başlatmasın diye şaft tetikleyicisiyle silahlanır)
  L.setRise('lava', 44, 50, TOP + 2, {
    ...CONFIG.LEVEL_TUNING.CHASE.volcano, armed: false,
    banner: 'LAV YUKSELIYOR! TIRMAN!', endBanner: 'CIKIS YAKIN!',
  });
  L.addTrigger(90, 30, 107, 45, 'flood');
  L.featureEvents.flood = { armChase: true, trauma: 0.5, flash: false, ring: false };

  const riders = (scene, types) => {
    const cart = scene.level.platforms.find((p) => p.style === 'cart');
    if (!cart) return;
    types.forEach((type, i) => {
      const e = scene.spawnEnemy(type, cart.x + cart.w - 14 - i * 22, cart.y);
      if (e) { e.y -= 56; e.vy = 0; }
    });
  };
  const drones = (scene) => {
    const p = scene.player;
    for (const dx of [-70, 70]) {
      const x = Math.max(91 * TS, Math.min(106 * TS, p.cx + dx));
      scene.spawnEnemy('drone', x, p.y - 30);
    }
  };
  L.featureEvents.riders1 = { toast: 'VAGONA ATLIYORLAR!', trauma: 0.2, flash: false, ring: false, run: (s) => riders(s, ['thug']) };
  L.featureEvents.riders2 = { trauma: 0.2, flash: false, ring: false, run: (s) => riders(s, ['ninja']) };
  L.featureEvents.shaftDrones = { trauma: 0.1, flash: false, ring: false, run: drones };
  L.featureEvents.shaftDrones2 = { trauma: 0.1, flash: false, ring: false, run: drones };

  L.spawn = { x: 3 * TS, y: GR * TS - 26 };
  L.groundY = GR * TS;
  L.parallaxRef = (GR - 12) * TS;

  L.script = {
    renderBack(r) {
      // Vagon rayı (hendeğin üstünde)
      const y = GR * TS + 18;
      r.rect(22 * TS, y, 68 * TS, 2, PAL.steelDark);
      r.rect(22 * TS, y, 68 * TS, 1, PAL.steel);
      for (let x = 22 * TS; x < 90 * TS; x += 24) r.rect(x, y + 2, 3, 8, PAL.steelDeep);
    },
  };

  L.signs = [
    { x: 9 * TS, y: 38 * TS, text: 'BOLUM 13: VOLKANIK MADEN' },
    { x: 9 * TS, y: 38 * TS + 8, text: 'SAFTTAN YUKARI KAC!' },
    { x: 22 * TS, y: 41 * TS, text: 'VAGONA BIN ->' },
    { x: 57 * TS, y: 41 * TS + 4, text: 'YUKARI BAK' },
    { x: 98 * TS, y: 44 * TS, text: 'DURMAK YOK!' },
    { x: 113 * TS, y: 2 * TS + 4, text: 'BIYO-LABORATUVARA ->' },
  ];
  return L;
}
