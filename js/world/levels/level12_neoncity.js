// BÖLÜM 12 — NEON ÇATILAR (F4 yeniden tasarım: DÜZ + TAKİP, kısa)
// Hedef: GÖLGE SUİKASTÇI'yı çatılar boyunca kovala.
//   Suikastçı yolda 2 kez VUR-KAÇ yapar (kısa karşılaşma, canı azalınca / süresi dolunca kaçar),
//   çatılarda pusular, Milo'nun kamyoneti (dükkân) → çatı finali: Gölge Suikastçı.
//   *** DEV REKLAM PANOSU (unutulmaz an): boss 2. faza geçince pano devrilir, arena ikiye bölünür ***
//   Kristaller: 1) yaylı tentenin en üst noktası · 2) neon tabelanın arkası (sahte cephe)
//               3) sokağa düşen sahte çukur (aşağıda ara sokak, tente geri fırlatır)
// Harita 136×22 tile, çatı zemini satır 12, sokak satır 20. Boss çatısı tavansızdır.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';
import { diff } from '../../core/Difficulty.js';

const TS = CONFIG.PHYSICS.TILE;
const GR = 12;       // çatı
const HI = 7;        // yüksek gökdelen çatısı
const ST = 20;       // sokak
// Reklam panosu (boss arenası ortası)
const BB_X = 118 * TS;
const BB_W = 6 * TS;
const BB_TOP = 3 * TS;
const BB_H = 3 * TS;
const PILE = [119, 9, 122, 11];   // devrilen panonun kapladığı tile'lar

export function buildNeonCity() {
  const L = new Level(136, 22, 'neoncity');
  L.title = 'BOLUM 12: NEON CATILAR';
  L.theme = 'neon_city';
  L.next = 'volcano';
  L.completeTitle = 'BOLUM 12 TAMAMLANDI!';
  L.completeSubtitle = 'GOLGE SUIKASTCI YENILDI - VOLKANIK MADENE INILIYOR!';
  L.parTime = 170;
  const G = T.GROUND;
  const S = T.STONE;
  const O = T.ONEWAY;

  L.fill(0, GR, 135, 21, G);

  // ---------------- 1. çatı (0-14) ----------------
  L.fillBack(0, 7, 12, 11, B.STONE);
  L.addDecor('neonSign', 4, 8, { alt: false });
  L.addDecor('neonSign', 10, 8, { alt: true });
  L.place('crate', 13, GR);

  // Sokak boşluğu (gerçek çukur)
  L.fill(15, GR, 18, 21, T.EMPTY);

  // ---------------- 2. çatı + yaylı tente (19-30) ----------------
  L.addAwning(27, GR, 2, 580);
  L.addCrystal(28, 1);                        // Kristal 1: tentenin tepe noktası (dik fırla + çift zıpla)
  L.placeCoins(27, 28, 4, 1);
  // Vur-kaç 1: suikastçı tentenin önünde yolu keser
  L.addTrigger(21, 0, 21, 15, 'strike1');

  // ---------------- Yüksek gökdelen çatısı (31-44) ----------------
  L.fill(31, HI, 44, 21, S);
  L.fill(31, HI, 44, HI, G);
  L.placeCoins(33, 42, HI - 1, 1);
  L.addDecor('neonSign', 38, HI + 2, { alt: true });
  L.addAmbush('highRoof', 34, { x: 30 * TS, y: 0, w: 16 * TS, h: 16 * TS }, [
    [
      { type: 'ninja', side: 'fixed', x: 42 * TS, y: HI * TS },
      { type: 'drone', side: 'left', delay: 0.5 },
      { type: 'drone', side: 'right', delay: 1.0 },
      { type: 'shieldbearer', side: 'fixed', x: 36 * TS, y: HI * TS, delay: 1.3 },
    ],
  ], { groundY: HI * TS });

  // ---------------- Sahte çukur: aşağıda ara sokak (45-56) ----------------
  L.fill(45, GR, 49, ST - 1, T.EMPTY);
  L.fill(50, 16, 56, ST - 1, T.EMPTY);        // çatının altındaki ara sokak
  L.fillBack(45, 13, 56, ST - 1, B.STONE);
  L.fill(45, ST, 56, 21, G);
  L.addAwning(46, ST, 2, 640);                // geri fırlatan sokak tentesi
  L.addCrystal(55, ST);                       // Kristal 3
  L.placeCoins(51, 54, ST, 1);
  L.place('pickup:apple', 52, ST);
  L.addDecor('neonSign', 53, 17, { alt: false });

  // ---------------- 3. çatı + neon tabelalı bina (50-80) ----------------
  L.fill(61, 10, 62, 10, O);                  // binaya çıkış basamağı
  L.fill(64, 8, 80, 21, S);                   // bina (çatısı satır 8)
  L.fill(64, 8, 80, 8, G);
  // Kristal 2: neon tabelanın arkasındaki sahte cephe → küçük oda
  L.fill(64, 9, 67, 11, T.SECRET);
  L.fillBack(64, 9, 67, 11, B.STONE);
  L.addSecret(64, 9, 4, 3, { silent: true });
  L.addCrystal(66, GR);
  L.addDecor('neonSign', 65, 9, { alt: true });
  // Çatı lazerleri (tabela iskelesinden)
  L.fill(70, 2, 78, 2, S);
  L.addLaser(72, 3, 8, { off: 1.3, on: 0.8, offset: 0 });
  L.addLaser(76, 3, 8, { off: 1.3, on: 0.8, offset: 0.65 });
  L.placeCoins(68, 70, 7, 1);

  // Sokak boşluğu (gerçek çukur)
  L.fill(81, GR, 83, 21, T.EMPTY);

  // ---------------- 4. çatı: pusu + vur-kaç 2 (84-99) ----------------
  L.fill(88, 9, 91, 9, O);
  L.fill(94, 9, 97, 9, O);
  L.addAmbush('roofRaid', 87, { x: 83 * TS, y: 0, w: 17 * TS, h: 16 * TS }, [
    [
      { type: 'bomber', side: 'right' },
      { type: 'drone', side: 'drop', delay: 0.5 },
      { type: 'ninja', side: 'left', delay: 1.0 },
      { type: 'volatile', side: 'right', delay: 1.6 },
      { type: 'medic', side: 'left', delay: 2.0 },
    ],
  ], { groundY: GR * TS });
  L.addTrigger(98, 0, 98, 15, 'strike2');

  // ---------------- Milo'nun kamyoneti (100-107) ----------------
  L.addShop(104, GR);
  L.place('pickup:chicken', 101, GR);
  L.place('pickup:ammo_pistol', 106, GR);

  // ---------------- Çatı finali: Gölge Suikastçı (108-135) ----------------
  L.fill(132, 0, 135, GR - 1, S);
  L.fill(111, 8, 114, 8, O);
  L.fill(126, 8, 129, 8, O);
  L.addDecor('neonSign', 110, 9, { alt: true });
  L.addDecor('neonSign', 130, 9, { alt: false });
  L.arenas.push({
    id: 'rooftopBoss',
    boss: true,
    trigger: { x: 112 * TS, y: 0, w: 2 * TS, h: 12 * TS },
    bounds: { x: 108 * TS, y: 0, w: 24 * TS, h: 16 * TS },
    groundY: GR * TS,
    waves: [[{ type: 'shadow', side: 'fixed', x: 126 * TS }]],
  });

  L.featureEvents.strike1 = {
    toast: 'GOLGE SUIKASTCI!', trauma: 0.3, flash: false, ring: false,
    run: (scene) => scene.script && scene.script.strike(scene, 26, false),
  };
  L.featureEvents.strike2 = {
    toast: 'YINE O! VUR VE KACIR!', trauma: 0.3, flash: false, ring: false,
    run: (scene) => scene.script && scene.script.strike(scene, 104, true),
  };
  L.featureEvents.billboard = {
    tiles: [[PILE[0], PILE[1], PILE[2], PILE[3], S]],
    banner: 'PANO DEVRILDI!', trauma: 1, flash: false, ring: false,
  };

  L.spawn = { x: 2 * TS, y: GR * TS - 26 };
  L.groundY = GR * TS;

  L.script = {
    strikes: [],
    bb: { state: 'up', t: 0, y: 0, vy: 0, hit: false },

    strike(scene, tx, fromSky) {
      const x = tx * TS + 8;
      const e = scene.spawnEnemy('shadow_strike', x, GR * TS);
      if (!e) return;
      if (fromSky) e.y -= 110;
      scene.particles.ring(e.cx, e.cy, 4, 120, PAL.neonPink, 0.3);
      this.strikes.push(e);
    },

    update(scene, dt) {
      for (const e of this.strikes) {
        if (e.fled && !e.noted) {
          e.noted = true;
          scene.particles.ring(e.cx, e.cy, 5, 140, PAL.neonPurple, 0.35);
          scene.particles.dust(e.cx, e.bottom, 6, 10);
          scene._showToast('SUIKASTCI KACTI! PESINDEN!');
        }
      }
      const bb = this.bb;
      if (bb.state === 'up') {
        const a = scene.arenas.find((ar) => ar.isBoss);
        const boss = a && a.boss;
        if (boss && boss.alive && boss.phase >= 2) {
          bb.state = 'shake';
          bb.t = 0;
          scene._showToast('PANO SALLANIYOR!');
        }
      } else if (bb.state === 'shake') {
        bb.t += dt;
        if (bb.t > 0.9) { bb.state = 'fall'; bb.t = 0; }
      } else if (bb.state === 'fall') {
        bb.vy += 1500 * dt;
        bb.y += bb.vy * dt;
        const p = scene.player;
        const top = BB_TOP + bb.y;
        if (!bb.hit && p.alive && p.right > BB_X && p.x < BB_X + BB_W && p.y < top + BB_H && p.bottom > top) {
          bb.hit = true;
          p.takeDamage(Math.round(CONFIG.LEVEL_TUNING.BILLBOARD_DAMAGE * diff('ENEMY_DAMAGE')), BB_X + BB_W / 2, {});
        }
        if (top + BB_H >= GR * TS) {
          bb.state = 'down';
          scene._onFeatureEvent({ name: 'billboard', x: BB_X + BB_W / 2, y: GR * TS });
          // Yığının içinde kalan herkesi üstüne çıkar
          const x0 = PILE[0] * TS;
          const x1 = (PILE[2] + 1) * TS;
          const yTop = PILE[1] * TS;
          for (const ent of [p, ...scene.enemies]) {
            if (!ent.alive) continue;
            if (ent.right > x0 && ent.x < x1 && ent.bottom > yTop) {
              ent.y = yTop - ent.h - 0.5;
              ent.vy = 0;
            }
          }
        }
      }
    },

    // Milo'nun kamyoneti: dükkândan (tezgah + satıcı) ÖNCE çizilir, yoksa dükkânı örter
    renderBehind(r) {
      const vx = 100 * TS;
      const vy = 8 * TS + 6;
      r.rect(vx, vy, 8 * TS, GR * TS - vy - 5, PAL.neonWallLight);
      r.rect(vx, vy, 8 * TS, 3, PAL.neonAmber);
      r.rect(vx + 6 * TS, vy - 10, 2 * TS, 12, PAL.neonWallLight);
      r.rect(vx + 6 * TS + 4, vy - 7, 2 * TS - 8, 7, PAL.neonCyan);
      r.rect(vx + 4, vy + 10, 5 * TS, 2, PAL.neonPink);
      for (const wx of [vx + 20, vx + 8 * TS - 22]) {
        r.rect(wx - 6, GR * TS - 10, 12, 10, PAL.black);
        r.rect(wx - 2, GR * TS - 6, 4, 4, PAL.steelLight);
      }
    },

    renderBack(r, scene) {
      const bb = this.bb;
      const t = scene.game.time;
      if (bb.state !== 'up' && bb.state !== 'shake') return;
      const sx = bb.state === 'shake' ? Math.round(Math.sin(t * 70) * 1.5) : 0;
      // Direkler
      r.rect(BB_X + 2 * TS + 4, BB_TOP + BB_H, 6, GR * TS - BB_TOP - BB_H, PAL.steelDark);
      r.rect(BB_X + 3 * TS + 6, BB_TOP + BB_H, 6, GR * TS - BB_TOP - BB_H, PAL.steelDark);
      r.rect(BB_X + 2 * TS + 4, BB_TOP + BB_H, 2, GR * TS - BB_TOP - BB_H, PAL.steel);
      this._board(r, BB_X + sx, BB_TOP, t);
      if (bb.state === 'shake' && Math.floor(t * 12) % 2 === 0) {
        r.rect(BB_X, GR * TS - 2, BB_W, 2, PAL.laserWarn);
      }
    },

    renderWorld(r, scene) {
      const bb = this.bb;
      const t = scene.game.time;
      if (bb.state === 'fall') this._board(r, BB_X, BB_TOP + bb.y, t);
      if (bb.state === 'down') {
        // Ezilmiş pano yığını (tile'ların üstüne)
        const x0 = PILE[0] * TS;
        const y0 = PILE[1] * TS;
        const w = (PILE[2] - PILE[0] + 1) * TS;
        const h = (PILE[3] - PILE[1] + 1) * TS;
        r.rect(x0 - 3, y0 + 2, w + 6, h - 2, PAL.neonWallDark);
        r.rect(x0 - 3, y0 + 2, w + 6, 2, PAL.neonPink);
        r.rect(x0 + 4, y0 + 10, w - 10, 3, PAL.neonCyan);
        r.rect(x0 + 10, y0 + 22, w - 18, 2, PAL.neonPurple);
        if (Math.floor(t * 9) % 4 === 0) r.rect(x0 + 6 + Math.floor(t * 31) % (w - 12), y0, 2, 3, PAL.white);
      }
    },

    _board(r, x, y, t) {
      const on = Math.floor(t * 3) % 5 !== 0;
      r.rect(x, y, BB_W, BB_H, PAL.neonWallDark);
      r.rect(x + 2, y + 2, BB_W - 4, BB_H - 4, PAL.neonBack);
      r.rect(x, y, BB_W, 2, on ? PAL.neonPink : PAL.neonWall);
      r.rect(x, y + BB_H - 2, BB_W, 2, on ? PAL.neonPink : PAL.neonWall);
      r.rect(x + 8, y + 10, BB_W - 16, 4, on ? PAL.neonCyan : PAL.neonWallLight);
      r.rect(x + 14, y + 20, BB_W - 28, 3, PAL.neonAmber);
      r.rect(x + 14, y + 30, BB_W - 40, 3, PAL.neonPurple);
    },
  };

  L.signs = [
    { x: 7 * TS, y: 6 * TS, text: 'BOLUM 12: NEON CATILAR' },
    { x: 7 * TS, y: 6 * TS + 8, text: 'GOLGE SUIKASTCIYI KOVALA!' },
    { x: 24 * TS, y: 8 * TS, text: 'YAYLI TENTE: DIK FIRLA!' },
    { x: 47 * TS + 8, y: 10 * TS + 8, text: 'SOKAK?' },
    { x: 72 * TS, y: 5 * TS + 4, text: 'LAZER ISKELESI' },
    { x: 104 * TS, y: 7 * TS, text: "MILO'NUN KAMYONETI" },
    { x: 120 * TS, y: 1 * TS + 4, text: 'CATI FINALI' },
  ];
  return L;
}
