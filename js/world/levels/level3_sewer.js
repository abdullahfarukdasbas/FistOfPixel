// BÖLÜM 3 — YERALTI KANALİZASYONU (F2 pilot yeniden tasarım: İNİŞ bölümü)
// Şekil: yukarıdan aşağı 3 kat, her katta yön değişir (sağ → sol → sağ).
// Hedef: 2 esir hücresini kır (ESIRLER 0/2) → çıkış kilidi açılır.
//   KAT 1 (satır 4-11, zemin 12)  sağa: rögar girişi → asit havuzu → PUSU (kilitsiz) → ŞAFT A ile aşağı
//        Kristal 1: tavandaki ızgaranın üstündeki sürünme boşluğu (basamaklardan çift zıplama)
//   KAT 2 (satır 17-27, zemin 28) önce sağa: asit kanalı üstünde çıkıntılarda nişancılar (PUSU) → 1. ESİR HÜCRESİ
//        sonra sola: SİFON AKINTISI (sürekli sola iten su) oyuncuyu ŞAFT B'ye sürükler → en alt kat
//        Kristal 2: şaftın ötesindeki "çukur" sahte; altında gizli oda var (çatlak duvarla ana kata açılır)
//   KAT 3 (satır 33-43, zemin 44) sağa: en dipte Milo'nun dükkanı → 2. ESİR HÜCRESİ + PUSU →
//        tek kilitli arena (rögar odası) → çıkış merdiveni
//        Kristal 3: borunun içi — çelik kapak yalnızca Hücum Yumruğu ile kırılır (Yetenek Ağacı)
// Harita 120×48 tile. Arka plan baştan sona tuğla duvar (paralaks görünmez).

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';

const TS = CONFIG.PHYSICS.TILE;
const F1 = 12;   // kat 1 zemini
const F2 = 28;   // kat 2 zemini
const F3 = 44;   // kat 3 zemini

/** Zemin satırında asit havuzu: 2 tile derin çukur, tabanında asit. */
function acidPool(L, x0, x1, floor) {
  L.fill(x0, floor, x1, floor + 1, T.EMPTY);
  L.addAcid(x0, floor + 1, x1, floor + 1);
  L.fillBack(x0, floor, x1, floor, B.STONE);
}

/** İç mekan: boşalt + arka plan tuğla. */
function room(L, x0, y0, x1, y1) {
  L.fill(x0, y0, x1, y1, T.EMPTY);
  L.fillBack(x0, y0, x1, y1, B.STONE);
}

export function buildSewer() {
  const L = new Level(120, 48, 'sewer');
  L.title = 'BOLUM 3: YERALTI KANALIZASYONU';
  L.theme = 'sewer';
  L.next = 'forest';
  L.objectiveLabel = 'ESIRLER';
  L.exitLocked = true;
  const G = T.GROUND;
  const O = T.ONEWAY;

  // Her yer önce tuğla; katlar ve geçitler oyulur
  L.fill(0, 0, 119, 47, T.STONE);

  // ======================= KAT 1 (sağa) =======================
  room(L, 0, 4, 59, F1 - 1);
  L.fill(0, F1, 59, F1, G);
  // Sürünme boşluğu (tavanın üstü) + ızgara
  room(L, 39, 0, 52, 2);
  L.fill(46, 3, 47, 3, O);
  L.addCrystal(41, 3);
  L.placeCoins(43, 45, 3, 1);
  L.place('pickup:apple', 50, 3);

  L.place('crate', 6, F1);
  L.place('barrel', 8, F1);
  L.addDecor('torch', 3, 7);
  L.addDecor('pipe', 9, 5);

  // Asit havuzu 1 + ızgara basamakları
  acidPool(L, 14, 21, F1);
  L.fill(15, 10, 16, 10, O);
  L.fill(19, 9, 20, 9, O);
  L.addDecor('drip', 18, 4);

  // Pusu alanı: çıkıntılar (aynı zamanda kristal 1'e giden basamaklar)
  L.fill(30, 9, 33, 9, O);
  L.fill(42, 9, 44, 9, O);
  L.fill(45, 6, 48, 6, O);
  L.addDecor('torch', 37, 7);
  L.place('pot', 35, F1);
  L.addAmbush('sewerAmbush1', 28, { x: 24 * TS, y: 3 * TS, w: 28 * TS, h: 13 * TS }, [
    [
      { type: 'thug', side: 'right' },
      { type: 'thug', side: 'left', delay: 0.4 },
      { type: 'gunner', side: 'fixed', x: 31.5 * TS, y: 9 * TS, delay: 0.8 },
    ],
    [
      { type: 'ninja', side: 'drop', delay: 0.2 },
      { type: 'thug', side: 'right', delay: 0.7 },
    ],
  ], { groundY: F1 * TS });

  // Şaft A: kat 1 → kat 2
  room(L, 56, F1, 58, 16);
  L.addDecor('drip', 55, 4);

  // ======================= KAT 2 =======================
  room(L, 0, 17, 112, F2 - 1);
  L.fill(0, F2, 112, F2, G);

  // Sağ kanat: asit kanalı + çıkıntılarda düşmanlar → 1. esir hücresi
  acidPool(L, 66, 88, F2);
  L.fill(66, 25, 69, 25, O);
  L.fill(72, 23, 75, 23, O);
  L.fill(78, 25, 81, 25, O);
  L.fill(84, 22, 86, 22, O);
  L.fill(86, 25, 88, 25, O);
  L.addDecor('drip', 70, 17);
  L.addDecor('drip', 82, 17);
  L.addDecor('torch', 62, 22);
  L.addDecor('torch', 94, 22);
  L.addAmbush('sewerAmbush2', 64, { x: 60 * TS, y: 16 * TS, w: 42 * TS, h: 16 * TS }, [
    [
      { type: 'gunner', side: 'fixed', x: 73.5 * TS, y: 23 * TS },
      { type: 'thug', side: 'fixed', x: 79.5 * TS, y: 25 * TS, delay: 0.3 },
      { type: 'thug', side: 'right', delay: 0.6 },
    ],
    [
      { type: 'ninja', side: 'drop', delay: 0.2 },
      { type: 'gunner', side: 'right', delay: 0.6 },
    ],
  ], { groundY: F2 * TS });
  // 1. hücre kırılınca sifon kapısı açılır (geri dönüşü olmayan aşağı yol ancak o zaman açılır)
  L.addObjective('cell', 104, F2, { say: 'ESIR: SAG OL! DIGERI EN ALTTA, SIFONUN DIBINDE!', opens: 'siphon' });
  L.addGate('siphon', 55, 17, 55, F2 - 1);
  L.placeCoins(96, 99, F2, 1);
  L.place('crate', 109, F2);

  // Sol kanat: sifon akıntısı (sürekli sola iter) → şaft B
  L.addWind(23, 54, 17, F2 - 1, -1, { always: true, quiet: true, push: 85, color: PAL.waterStreak });
  room(L, 20, F2, 22, 32);
  L.addDecor('pipe', 24, 18);
  L.addDecor('drip', 33, 17);
  L.addDecor('drip', 46, 17);
  L.place('barrel', 40, F2);
  // Sahte çukur (kristal 2): şaftın ötesinde, gizli odaya düşer
  room(L, 8, F2, 9, 32);
  L.addDecor('torch', 13, 22);

  // ======================= KAT 3 (sağa) =======================
  room(L, 0, 33, 117, F3 - 1);
  L.fill(0, F3, 117, F3, G);
  // Gizli oda (sahte çukurun altı) — çatlak duvarla ana kata açılır
  L.fill(14, 33, 15, F3 - 1, T.STONE);
  L.addCrackedWall(14, 40, 2, 4, 30);
  L.addCrystal(5, F3);
  L.placeCoins(2, 4, F3, 2);
  L.placeCoins(8, 11, F3, 1);
  L.place('pickup:chicken', 12, F3);

  // En dipte Milo'nun dükkanı
  L.addShop(28, F3);
  L.addDecor('torch', 24, 38);
  L.addDecor('torch', 32, 38);
  L.place('pot', 33, F3);

  // Küçük asit kanalı + 2. esir hücresi (pusu)
  acidPool(L, 38, 43, F3);
  L.fill(39, 41, 42, 41, O);
  L.addObjective('cell', 60, F3, { say: 'ESIR: KURTULDUK! CIKIS ROGAR MERDIVENINDE!' });
  L.addAmbush('sewerAmbush3', 52, { x: 48 * TS, y: 32 * TS, w: 22 * TS, h: 16 * TS }, [
    [
      { type: 'thug', side: 'drop' },
      { type: 'thug', side: 'left', delay: 0.4 },
      { type: 'gunner', side: 'right', delay: 0.9 },
    ],
    [
      { type: 'brute', side: 'right', delay: 0.2 },
      { type: 'ninja', side: 'drop', delay: 0.8 },
    ],
  ], { groundY: F3 * TS });
  L.addDecor('drip', 56, 33);

  // Tek kilitli arena: rögar odası
  L.fill(76, 41, 79, 41, O);
  L.fill(88, 41, 91, 41, O);
  L.fill(82, 38, 85, 38, O);
  L.arenas.push({
    id: 'sewerArena',
    go: 'none',   // cikis kapisi hemen yaninda: GO isareti anlamsiz
    trigger: { x: 75 * TS, y: 32 * TS, w: 2 * TS, h: 12 * TS },
    bounds: { x: 72 * TS, y: 32 * TS, w: 24 * TS, h: 16 * TS },
    groundY: F3 * TS,
    waves: [
      [
        { type: 'thug', side: 'right' },
        { type: 'thug', side: 'left', delay: 0.4 },
        { type: 'gunner', side: 'right', delay: 0.9 },
      ],
      [
        { type: 'ninja', side: 'drop', delay: 0.2 },
        { type: 'ninja', side: 'left', delay: 0.6 },
        { type: 'gunner', side: 'left', delay: 1.2 },
      ],
      [
        { type: 'brute', side: 'right' },
        { type: 'thug', side: 'drop', delay: 0.6 },
        { type: 'ninja', side: 'drop', delay: 1.2 },
      ],
    ],
  });

  // Boru odası (kristal 3): çelik kapak yalnızca Hücum Yumruğu ile kırılır
  L.fill(95, 40, 98, 40, O);
  L.fill(99, 35, 107, 40, T.STONE);
  room(L, 100, 36, 106, 39);
  L.addReinforcedWall(99, 36, 1, 4);
  L.addCrystal(104, 40);
  L.placeCoins(101, 102, 40, 1);
  L.addDecor('pipe', 102, 33);

  // Çıkış: rögar merdiveni
  L.place('pickup:chicken', 110, F3);
  L.setExit(114, F3);
  L.addDecor('torch', 111, 38);
  L.addDecor('torch', 117, 38);

  L.spawn = { x: 2 * TS, y: F1 * TS - 26 };
  L.parallaxRef = (L.pixelH - CONFIG.VIEW_H) / 2;
  L.groundY = F1 * TS;

  L.signs = [
    { x: 10 * TS, y: 7 * TS, text: 'GOREV: 2 ESIR HUCRESINI KIR' },
    { x: 10 * TS, y: 7 * TS + 8, text: 'YESIL ASIDE DOKUNMA!' },
    { x: 45 * TS, y: 4 * TS + 6, text: 'TAVANDA BIR IZGARA...' },
    { x: 57 * TS + 8, y: 8 * TS, text: 'ASAGI!' },
    { x: 92 * TS, y: 18 * TS + 4, text: 'HUCREYI VURARAK KIR ->' },
    { x: 62 * TS, y: 20 * TS, text: '<- KAPI: ESIR KURTULUNCA ACILIR' },
    { x: 38 * TS, y: 19 * TS, text: '<- SIFON: AKINTI SENI CEKER' },
    { x: 11 * TS, y: 19 * TS, text: 'CUKUR MU... ?' },
    { x: 28 * TS, y: 36 * TS, text: 'DUKKAN - W: ALISVERIS' },
    { x: 97 * TS, y: 34 * TS - 2, text: 'CELIK KAPAK: HUCUM YUMRUGU' },
    { x: 114 * TS + 8, y: 37 * TS, text: 'ORMANA ->  W: GIR' },
  ];
  return L;
}
