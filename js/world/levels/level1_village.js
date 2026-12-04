// BÖLÜM 1 — KÖY BASKINI (F3 yeniden tasarım: DÜZ / EĞİTİM, kısa)
// Hedef: 3 kafesteki köylüyü kurtar (KOYLULER 0/3) → çıkış kilidi açılır.
//   A) Başlangıç: Milo'nun dükkânı BAŞTA (tanıtım) + kontrol tabelaları
//   B) Meydan: kilitsiz PUSU (haydutlar) + 1. kafes; alçak ev üstünde zıplama eğitimi
//   C) Çan kulesi: ev çatısından kulenin tepesine → Kristal 1 (yukarı bakmayı öğretir)
//   D) Tarla: 2. PUSU (çıkıntıda nişancı) + 2. kafes; sandık yığınının altında ızgaralı çukur → Kristal 2
//   E) YANAN SOKAK (unutulmaz an): tetikte yanan ev çöker, sokak molozla kapanır → yol yukarı, çatılara kayar
//      Çatı galerisi, baca + arkasındaki raf → Kristal 3, çatıda 3. kafes
//   F) Tek kilitli arena (köy çıkışı) → çıkış kapısı
// Harita 120×16 tile; zemin satırı 12.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';

const TS = CONFIG.PHYSICS.TILE;
const GR = 12;

/** Taş ev: duvar bloğu + tek yönlü ahşap çatı. */
function house(L, x0, x1, roofRow) {
  L.fill(x0, roofRow + 1, x1, GR - 1, T.STONE);
  L.fill(x0, roofRow, x1, roofRow, T.ONEWAY);
}

// ---------------------------------------------------------------------------
// F5 görsel: taş bloklar yerine gerçek köy evleri (kullanıcı: "evler yanıyor diyor ama ev yok, taş var")
// Çarpışma tile'ları aynı kalır; betik üstlerine sıvalı duvar, ahşap kiriş, pencere, kapı, kiremit çizer.
// ---------------------------------------------------------------------------

/** Ev cephesi: x0..x1 px, y0 üst, y1 alt. burn: 0 sağlam · 1 yanıyor (alevli pencere, is) */
function facade(r, t, x0, x1, y0, y1, { door = true, burn = 0 } = {}) {
  const w = x1 - x0;
  const h = y1 - y0;
  r.rect(x0, y0, w, h, PAL.houseWall);
  r.rect(x0, y1 - 3, w, 3, PAL.houseWallShade);
  // Ahşap iskelet: üst kiriş + dikmeler
  r.rect(x0, y0, w, 3, PAL.houseWood);
  for (let x = x0; x <= x1 - 3; x += 32) r.rect(x, y0, 3, h, PAL.houseWood);
  r.rect(x1 - 3, y0, 3, h, PAL.houseWood);
  if (h >= 30) r.rect(x0, y0 + Math.floor(h / 2) - 1, w, 2, PAL.houseWood);
  // Pencereler (dikmelerin arasında; alçak duvarda pencere yok)
  for (let x = x0 + 9; h >= 26 && x + 12 <= x1 - 4; x += 32) {
    const wy = y0 + 7;
    if (door && Math.abs(x + 6 - (x0 + w / 2)) < 14) continue;     // kapının olduğu bölme
    r.rect(x - 1, wy - 1, 14, 12, PAL.houseWood);
    if (burn) {
      const f = Math.floor(t * 10 + x) % 3;
      r.rect(x, wy, 12, 10, PAL.fireDark);
      r.rect(x + 1, wy + 3 + f, 10, 7 - f, PAL.fire);
      r.rect(x + 3, wy + 6, 6, 4, PAL.fireLight);
    } else {
      r.rect(x, wy, 12, 10, PAL.window);
      r.rect(x + 5, wy, 2, 10, PAL.windowDark);
      r.rect(x, wy + 4, 12, 2, PAL.windowDark);
    }
    if (burn) {
      // Pencereden yükselen is lekesi
      r.setAlpha(0.45);
      r.rect(x - 1, y0 + 1, 14, 6, PAL.smokeDark);
      r.setAlpha(1);
    }
  }
  if (door && h >= 30) {
    const dx = Math.round(x0 + w / 2 - 6);
    r.rect(dx - 1, y1 - 21, 14, 21, PAL.houseWood);
    r.rect(dx + 1, y1 - 19, 10, 19, burn ? PAL.smokeDark : PAL.woodDark);
    r.rect(dx + 8, y1 - 10, 2, 2, PAL.gold);
  }
}

/** Kiremit saçak: tek yönlü çatı tahtasının hemen altında, iki yandan taşan şerit. */
function eave(r, x0, x1, y) {
  r.rect(x0 - 4, y + 5, x1 - x0 + 8, 4, PAL.roof);
  r.rect(x0 - 4, y + 9, x1 - x0 + 8, 2, PAL.roofDark);
  for (let x = x0 - 4; x < x1 + 4; x += 6) r.rect(x, y + 5, 1, 4, PAL.roofShade);
}

/** Arka plandaki üçgen kiremit çatı (sokak evleri). */
function gable(r, x0, x1, baseY, burn, t) {
  const w = x1 - x0;
  const rise = Math.min(40, Math.round(w * 0.32));
  for (let i = 0; i < rise; i += 2) {
    const k = i / rise;
    const inset = Math.round(k * w / 2);
    r.rect(x0 + inset - 3, baseY - i - 2, w - inset * 2 + 6, 2, i % 6 === 0 ? PAL.roofShade : PAL.roof);
  }
  r.rect(x0 - 3, baseY - 2, w + 6, 2, PAL.roofDark);
  if (burn) {
    for (let i = 0; i < 3; i++) {
      const x = x0 + w * (0.25 + i * 0.25);
      const fh = 6 + Math.round((Math.sin(t * 8 + i * 2) * 0.5 + 0.5) * 8);
      r.rect(Math.round(x) - 2, baseY - rise * 0.6 - fh, 5, fh, PAL.fire);
      r.rect(Math.round(x) - 1, baseY - rise * 0.6 - fh * 0.6, 3, fh * 0.6, PAL.fireLight);
    }
  }
}

/** Kömürleşmiş kiriş + kırık kiremit yığını (çöken ev / eski yangın molozu). */
function rubble(r, x0, x1, y0, y1) {
  r.rect(x0, y0 + 3, x1 - x0, y1 - y0 - 3, PAL.smokeMid);
  r.rect(x0, y1 - 4, x1 - x0, 4, PAL.smokeDark);
  for (let i = 0; i < 4; i++) {
    const y = y0 + 4 + i * 10;
    if (y > y1 - 4) break;
    r.rect(x0 - 2 + (i % 2) * 6, y, x1 - x0 - 4, 3, PAL.woodDeep);
    r.rect(x0 + (i % 2 ? 2 : 10), y - 3, 8, 3, PAL.roofShade);
  }
  r.rect(x0 + 4, y0, 3, 6, PAL.woodDeep);
  r.rect(x1 - 8, y0 + 1, 3, 5, PAL.woodDeep);
}

/** Yanan ev alevleri (betik çizer): çökmeden önce galeri altında, sonra moloz üstünde. */
function flames(r, t, x0, x1, baseY, h) {
  for (let x = x0; x < x1; x += 6) {
    const k = Math.sin(t * 9 + x * 0.7) * 0.5 + 0.5;
    const fh = Math.round(h * (0.55 + k * 0.45));
    r.setAlpha(0.85);
    r.rect(x, baseY - fh, 5, fh, PAL.fireDark);
    r.rect(x + 1, baseY - Math.round(fh * 0.75), 3, Math.round(fh * 0.75), PAL.fire);
    r.rect(x + 2, baseY - Math.round(fh * 0.4), 1, Math.round(fh * 0.4), PAL.fireLight);
  }
  r.setAlpha(1);
}

export function buildVillage() {
  const L = new Level(120, 16, 'village');
  L.title = 'BOLUM 1: KOY BASKINI';
  L.theme = 'village';
  L.next = 'castle';
  L.objectiveLabel = 'KOYLULER';
  L.exitLocked = true;
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;

  L.fill(0, GR, 119, 15, G);

  // ---------------- A) Başlangıç + Milo (0-15) ----------------
  L.addShop(9, GR);
  L.place('crate', 3, GR);
  L.place('pot', 14, GR);

  // ---------------- B) Meydan: pusu + 1. kafes (16-33) ----------------
  house(L, 19, 23, 10);                      // alçak ev: zıplama eğitimi
  L.place('pot', 21, 10);
  L.addObjective('cage', 29, GR, { say: 'HASAN: SAG OL EVLAT! AYSE TEYZE VE OSMAN DEDE ILERIDE!' });
  L.addAmbush('villageAmbush1', 24, { x: 16 * TS, y: 0, w: 20 * TS, h: 16 * TS }, [
    [
      { type: 'thug', side: 'right' },
      { type: 'thug', side: 'left', delay: 0.6 },
    ],
  ], { groundY: GR * TS });
  L.place('barrel', 32, GR);

  // ---------------- C) Ev + çan kulesi: Kristal 1 (34-43) ----------------
  L.fill(33, 10, 34, 10, O);                 // basamak
  house(L, 35, 40, 8);
  L.fill(41, 5, 42, 11, S);                  // çan kulesi (tepesi satır 5)
  L.addCrystal(41, 5);
  L.place('crate', 37, 8);

  // ---------------- D) Tarla: 2. pusu + 2. kafes + sandık çukuru (44-62) ----------------
  L.fill(49, 9, 52, 9, O);
  L.addObjective('cage', 55, GR, { say: 'AYSE TEYZE: ALLAH RAZI OLSUN! CATILARA CIK, EVLER YANIYOR!' });
  L.addAmbush('villageAmbush2', 46, { x: 43 * TS, y: 0, w: 22 * TS, h: 16 * TS }, [
    [
      { type: 'thug', side: 'right' },
      { type: 'gunner', side: 'fixed', x: 50.5 * TS, y: 9 * TS, delay: 0.5 },
      { type: 'thug', side: 'left', delay: 1.0 },
    ],
    [
      { type: 'thug', side: 'right', delay: 0.2 },
      { type: 'thug', side: 'drop', delay: 0.8 },
    ],
  ], { groundY: GR * TS });
  // Kristal 2: sandık yığınının altındaki ızgaralı çukur (sandıkları kır, S+SPACE ile in)
  L.fill(58, GR + 1, 61, GR + 2, T.EMPTY);
  L.fillBack(58, GR, 61, GR + 2, B.STONE);
  L.fill(59, GR, 60, GR, O);
  L.fill(58, GR, 58, GR, G);
  L.fill(61, GR, 61, GR, G);
  L.place('crate', 59, GR);
  L.place('crate', 60, GR);
  L.addCrystal(59, GR + 3);
  L.placeCoins(60, 60, GR + 3, 2);

  // ---------------- E) Yanan sokak → çatı galerisi (63-95) ----------------
  L.fillBack(66, 6, 95, 11, B.STONE);        // evlerin iç duvarı (sokak bunun önünden geçer)
  L.fill(63, 10, 64, 10, O);                 // galeriye basamak
  L.fill(66, 8, 95, 8, O);                   // ahşap çatı galerisi
  L.fill(86, 8, 87, 8, T.EMPTY);             // galeride kırık boşluk
  L.fill(88, 9, 89, 11, S);                  // sokakta eski yangın molozu (sokak çıkmaz)
  L.fill(84, 10, 85, 10, O);                 // sokağa düşen geri tırmanır
  // Baca + arkasındaki yüksek raf (Kristal 3)
  L.fill(78, 5, 79, 7, S);
  L.fill(80, 3, 81, 3, O);
  L.addCrystal(81, 3);
  L.placeCoins(70, 74, 8, 1);
  L.addObjective('cage', 92, 8, { say: 'OSMAN DEDE: YASLI KEMIKLERIM SAGOLSUN... KOY CIKISINI TUTMUSLAR!' });
  // Çökme: oyuncu sokağa girince yanan ev molozla yolu kapatır
  L.addTrigger(65, 0, 65, 15, 'collapse');
  L.featureEvents.collapse = {
    tiles: [[68, 9, 70, 11, S]],
    debris: 'wood',
    banner: 'EV COKTU! CATILARA CIK!',
    trauma: 0.8,
    ring: false,
  };

  // ---------------- F) Tek kilitli arena: köy çıkışı (96-119) ----------------
  L.fill(101, 9, 104, 9, O);
  L.fill(111, 9, 114, 9, O);
  L.arenas.push({
    id: 'villageArena',
    go: 'none',   // cikis kapisi hemen yaninda: GO isareti anlamsiz
    trigger: { x: 99 * TS, y: 0, w: 2 * TS, h: 12 * TS },
    bounds: { x: 96 * TS, y: 0, w: 24 * TS, h: 16 * TS },
    groundY: GR * TS,
    waves: [
      [
        { type: 'thug', side: 'right' },
        { type: 'thug', side: 'left', delay: 0.5 },
        { type: 'gunner', side: 'right', delay: 1.0 },
      ],
      [
        { type: 'brute', side: 'right' },
        { type: 'thug', side: 'left', delay: 0.8 },
      ],
      [
        { type: 'ninja', side: 'left' },
        { type: 'ninja', side: 'right', delay: 0.6 },
        { type: 'thug', side: 'drop', delay: 1.3 },
      ],
    ],
  });
  L.place('pickup:chicken', 106, GR);
  L.setExit(116, GR);

  L.spawn = { x: 2 * TS, y: GR * TS - 26 };
  L.groundY = GR * TS;

  // Unutulmaz an: yanan ev (çökmeden önce galeri altında, sonra moloz üstünde alevler)
  L.script = {
    update(scene) {
      this.collapsed = scene.level.get(68, 10) === T.STONE;
    },
    // Evler: taş çarpışma bloklarının ve sokak arka duvarının üstüne cephe (tek yönlü çatı tahtaları açıkta kalır)
    renderBack(r, scene) {
      const t = scene.game.time;
      // Meydandaki alçak kulübe (çatı satır 10) + çan kulesinin yanındaki ev (çatı satır 8)
      facade(r, t, 19 * TS, 24 * TS, 11 * TS, GR * TS, { door: false });
      r.rect(21 * TS + 4, 11 * TS + 4, 10, 8, PAL.window);
      r.rect(21 * TS + 8, 11 * TS + 4, 2, 8, PAL.windowDark);
      eave(r, 19 * TS, 24 * TS, 10 * TS);
      facade(r, t, 35 * TS, 41 * TS, 9 * TS, GR * TS);
      eave(r, 35 * TS, 41 * TS, 8 * TS);
      // Çan kulesi: ahşap çan yuvası + çan
      const bx = 41 * TS;
      r.rect(bx, 5 * TS, 32, 7 * TS, PAL.houseWallShade);
      r.rect(bx, 5 * TS, 3, 7 * TS, PAL.houseWood);
      r.rect(bx + 29, 5 * TS, 3, 7 * TS, PAL.houseWood);
      r.rect(bx, 5 * TS, 32, 3, PAL.houseWood);
      r.rect(bx + 6, 5 * TS + 6, 20, 18, PAL.windowDark);
      const sw = Math.round(Math.sin(t * 2) * 1.5);
      r.rect(bx + 12 + sw, 5 * TS + 9, 8, 9, PAL.gold);
      r.rect(bx + 10 + sw, 5 * TS + 16, 12, 3, PAL.goldDark);
      r.rect(bx + 15 + sw, 5 * TS + 19, 2, 2, PAL.goldDark);
      for (let y = 8 * TS; y < GR * TS; y += 16) r.rect(bx + 3, y, 26, 1, PAL.houseWood);

      // Yanan sokak: üç ev, üst kat (satır 6-7) + kat arası kiriş + alt kat (satır 9-11); galeri tahtası açıkta
      const houses = [[66, 75, 1], [75, 84, 0], [84, 96, 1]];
      for (const [a, b, burn] of houses) {
        const x0 = a * TS;
        const x1 = b * TS;
        gable(r, x0, x1, 6 * TS, burn, t + a);
        facade(r, t, x0, x1, 6 * TS, 8 * TS, { door: false, burn });
        r.rect(x0, 8 * TS + 6, x1 - x0, 10, PAL.houseWood);
        facade(r, t, x0, x1, 9 * TS, GR * TS, { door: a !== 84, burn });
      }
      // Baca (taş blok 78-79, satır 5-7): tuğla + duman
      const cx = 78 * TS;
      r.rect(cx, 5 * TS, 32, 3 * TS, PAL.roofShade);
      for (let y = 5 * TS; y < 8 * TS; y += 6) {
        r.rect(cx, y, 32, 1, PAL.roofDark);
        r.rect(cx + ((y / 6) % 2 ? 8 : 20), y, 1, 6, PAL.roofDark);
      }
      r.rect(cx - 2, 5 * TS, 36, 4, PAL.roofDark);
      // Sokağa düşenin tırmandığı tahta (84-85, satır 10) cephenin üstünde kalsın
      r.rect(84 * TS, 10 * TS, 32, 5, PAL.wood);
      r.rect(84 * TS, 10 * TS, 32, 1, PAL.woodLight);
      r.rect(84 * TS, 10 * TS + 5, 32, 1, PAL.woodDeep);
    },
    renderWorld(r, scene) {
      const t = scene.game.time;
      // Molozlar: eski yangın (88-89) + çöken ev (68-70, çöktükten sonra)
      rubble(r, 88 * TS, 90 * TS, 9 * TS, GR * TS);
      if (this.collapsed) rubble(r, 68 * TS, 71 * TS, 9 * TS, GR * TS);
      if (!this.collapsed) flames(r, t, 67 * TS, 72 * TS, 12 * TS, 34);
      else flames(r, t, 68 * TS, 71 * TS, 9 * TS, 18);
      flames(r, t, 88 * TS, 90 * TS, 9 * TS, 12);
    },
  };

  L.signs = [
    { x: 7 * TS, y: 3 * TS, text: 'A/D: KOS   SPACE: ZIPLA   J: VUR' },
    { x: 7 * TS, y: 3 * TS + 8, text: 'K: AT   L: SILAH DEGISTIR' },
    { x: 9 * TS, y: 5 * TS + 6, text: 'MILO - W: ALISVERIS' },
    { x: 26 * TS, y: 5 * TS, text: 'GOREV: 3 KAFESI KIR' },
    { x: 37 * TS, y: 6 * TS, text: 'YUKARI BAK!' },
    { x: 59 * TS + 8, y: 9 * TS, text: 'SANDIKLARIN ALTI?' },
    { x: 62 * TS, y: 5 * TS, text: 'KOY YANIYOR!' },
    { x: 80 * TS, y: 1 * TS + 12, text: 'BACANIN ARKASI' },
    { x: 108 * TS, y: 5 * TS, text: 'KOY CIKISI ->' },
    { x: 116 * TS + 8, y: 7 * TS, text: 'KALEYE  W: GIR' },
  ];
  return L;
}
