// Prosedürel çizim: yakın dövüş silahları ve etkileşimli ortam öğeleri (varil, avize, elektrikli
// su birikintisi, kablo, şalter kutusu). Harici asset yok; her şey Renderer.rect / line ile çizilir,
// renkler Palette.js'ten gelir (MELEE_PAL, ENV_PAL).

import { MELEE_PAL, ENV_PAL, PAL } from './Palette.js';

/** Basit tekrarlanabilir hash (0..1) — titreyen kıvılcım / şimşek için. */
function h01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** 1-3 piksel kalınlığında çizgi (ana eksene dik kaydırmalı). */
function thick(r, x0, y0, x1, y1, th, color) {
  r.line(x0, y0, x1, y1, color);
  if (th < 2) return;
  const horiz = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
  const ox = horiz ? 0 : 1;
  const oy = horiz ? 1 : 0;
  r.line(x0 + ox, y0 + oy, x1 + ox, y1 + oy, color);
  if (th >= 3) r.line(x0 - ox, y0 - oy, x1 - ox, y1 - oy, color);
}

// ---------------------------------------------------------------------------
// Yakın dövüş silahları
// ---------------------------------------------------------------------------

/**
 * Savuruş açısı (radyan; 0 = ileri, + = aşağı). def.active / total'a göre: kaldırma → savurma → toparlanma.
 * step 'cross' ise ters yönde (aşağıdan yukarı) savrulur.
 */
export function meleePose(def, t) {
  const idle = -0.75;
  if (!def) return idle;
  const [a0, a1] = def.active;
  const tot = def.total;
  const up = def.name === 'cross';
  const from = up ? 1.0 : -1.9;
  const mid = up ? 0.7 : -1.2;
  const to = up ? -1.0 : 0.95;
  if (t <= 0) return from;
  if (t < a0) return from + (mid - from) * (t / a0);
  if (t <= a1) return mid + (to - mid) * ((t - a0) / Math.max(0.001, a1 - a0));
  if (t < tot) return to + (idle - to) * ((t - a1) / Math.max(0.001, tot - a1));
  return idle;
}

/**
 * Silah çizer. (hx, hy) elin konumu, ang radyan (0 = bakılan yöne düz), facing ±1, len px.
 * glow > 0 ise silah çevresinde parıltı (yerde bekleyen silahlar).
 */
export function drawMelee(r, id, hx, hy, ang, facing, len, glow = 0) {
  const P = MELEE_PAL[id];
  if (!P) return;
  const dx = Math.cos(ang) * facing;
  const dy = Math.sin(ang);
  const at = (f) => [hx + dx * len * f, hy + dy * len * f];
  const px = -dy;     // dik yön
  const py = dx;
  const [tx, ty] = at(1);

  if (glow > 0) {
    r.setAlpha(Math.min(0.5, glow * 0.5));
    const [mx, my] = at(0.5);
    r.circle(mx, my, Math.max(5, Math.round(len * 0.45)), P.spark);
    r.setAlpha(1);
  }

  switch (id) {
    case 'pipe': {
      const [a, b] = at(0.14);
      thick(r, a, b, tx, ty, 3, PAL.outline);
      thick(r, a, b, tx, ty, 2, P.main);
      r.line(a, b, tx, ty, P.light);
      const [g0x, g0y] = at(0);
      const [g1x, g1y] = at(0.3);
      thick(r, g0x, g0y, g1x, g1y, 2, P.grip);
      const [rx, ry] = at(0.62);
      r.pixel(rx, ry, P.accent);
      r.rect(tx - 1, ty - 1, 3, 3, P.dark);
      r.pixel(tx, ty, P.light);
      break;
    }
    case 'bat': {
      const [a, b] = at(0.0);
      const [m, n] = at(0.38);
      thick(r, a, b, m, n, 2, PAL.outline);
      thick(r, a, b, m, n, 1, P.grip);
      thick(r, m, n, tx, ty, 3, PAL.outline);
      thick(r, m, n, tx, ty, 3, P.dark);
      thick(r, m, n, tx, ty, 2, P.main);
      r.line(m, n, tx, ty, P.light);
      r.pixel(a, b, P.accent);
      const [n1x, n1y] = at(0.8);
      r.pixel(n1x + px, n1y + py, P.accent);
      r.pixel(n1x - px, n1y - py, P.accent);
      break;
    }
    case 'ice': {
      const [g0x, g0y] = at(0);
      const [g1x, g1y] = at(0.2);
      thick(r, g0x, g0y, g1x, g1y, 2, P.grip);
      // kabza koruması
      r.line(g1x + px * 3, g1y + py * 3, g1x - px * 3, g1y - py * 3, P.accent);
      r.pixel(g1x + px * 3, g1y + py * 3, P.light);
      r.pixel(g1x - px * 3, g1y - py * 3, P.light);
      // bıçak
      thick(r, g1x, g1y, tx, ty, 3, P.dark);
      thick(r, g1x, g1y, tx, ty, 2, P.main);
      r.line(g1x, g1y, tx, ty, P.light);
      r.pixel(tx + dx, ty + dy, P.accent);
      break;
    }
    case 'wrench': {
      const [a, b] = at(0);
      const [m, n] = at(0.7);
      thick(r, a, b, m, n, 2, PAL.outline);
      thick(r, a, b, m, n, 2, P.main);
      r.line(a, b, m, n, P.light);
      const [g1x, g1y] = at(0.3);
      thick(r, a, b, g1x, g1y, 2, P.grip);
      // çene: iki çıkıntı
      r.rect(tx - 2, ty - 2, 5, 5, PAL.outline);
      r.rect(tx - 1, ty - 1, 3, 3, P.main);
      r.pixel(tx + dx * 2, ty + dy * 2, PAL.outline);
      r.pixel(tx, ty, P.dark);
      r.pixel(tx - 1, ty - 1, P.light);
      break;
    }
    case 'neon': {
      const [g0x, g0y] = at(0);
      const [g1x, g1y] = at(0.25);
      thick(r, g0x, g0y, g1x, g1y, 2, P.grip);
      r.setAlpha(0.35);
      thick(r, g1x, g1y, tx, ty, 3, P.main);
      r.setAlpha(1);
      thick(r, g1x, g1y, tx, ty, 2, P.dark);
      r.line(g1x, g1y, tx, ty, P.light);
      r.pixel(g1x, g1y, P.accent);
      r.pixel(tx, ty, P.accent);
      break;
    }
    default:
      break;
  }
}

/** Yerde bekleyen silah: hafif eğik yatar, parıltısı nabız atar. */
export function drawFloorWeapon(r, id, cx, bottom, t, near = false) {
  const len = { pipe: 21, bat: 24, ice: 30, wrench: 16, neon: 24 }[id] || 20;
  const pulse = 0.5 + 0.5 * Math.sin(t * 5);
  const y = bottom - 3 - Math.round(pulse * 0.6);
  drawMelee(r, id, cx - len / 2, y, 0.12, 1, len, 0.5 + pulse * 0.5 + (near ? 0.4 : 0));
  // minik yıldız
  const sx = cx + Math.round(Math.sin(t * 3) * len * 0.3);
  if (Math.floor(t * 4) % 2 === 0) r.pixel(sx, y - 5, MELEE_PAL.ring);
}

/** Silah kırılırken saçılan parça renkleri. */
export function meleePieceColors(id) {
  const P = MELEE_PAL[id] || MELEE_PAL.pipe;
  return [P.main, P.dark, P.light, P.grip, P.spark];
}

// ---------------------------------------------------------------------------
// Varil
// ---------------------------------------------------------------------------

/** Varil (12x14; cx merkez, bottom ayak hizası). spin: yuvarlanırken şeritlerin kayması. */
export function drawBarrel(r, cx, bottom, explosive, opt = {}) {
  const B = explosive ? ENV_PAL.explosive : ENV_PAL.barrel;
  const flash = !!opt.flash;
  const x = Math.round(cx) - 6 + (opt.shake || 0);
  const y = Math.round(bottom) - 14;
  r.rect(x + 1, y, 10, 14, ENV_PAL.barrel.outline);
  r.rect(x, y + 2, 12, 10, ENV_PAL.barrel.outline);
  const body = flash ? PAL.white : B.body;
  r.rect(x + 1, y + 1, 10, 12, body);
  r.rect(x + 1, y + 1, 2, 12, flash ? PAL.white : B.bodyLight);
  r.rect(x + 9, y + 1, 2, 12, flash ? PAL.white : B.bodyDark);
  // çemberler
  const spin = Math.round(opt.spin || 0);
  r.rect(x, y + 3, 12, 2, B.band);
  r.rect(x, y + 9, 12, 2, B.band);
  r.rect(x, y + 3, 12, 1, B.bandLight);
  r.rect(x, y + 9, 12, 1, B.bandLight);
  // dönme izlenimi: tahta çizgileri kayar
  for (let i = 0; i < 3; i++) {
    const lx = x + 3 + ((i * 3 + spin) % 8 + 8) % 8;
    if (lx > x && lx < x + 11) r.rect(lx, y + 5, 1, 4, B.bodyDark);
  }
  if (explosive) {
    // sarı uyarı işareti + kırmızı sönük fitil
    r.rect(x + 4, y + 5, 4, 4, ENV_PAL.explosive.mark);
    r.rect(x + 5, y + 6, 2, 2, ENV_PAL.explosive.markDark);
    r.rect(x + 5, y - 1, 2, 2, B.band);
    if (Math.floor((opt.t || 0) * 6) % 2 === 0) r.pixel(x + 5, y - 2, ENV_PAL.explosive.fuse);
  }
}

// ---------------------------------------------------------------------------
// Avize
// ---------------------------------------------------------------------------

/** Asılı avize: zincir tavandan (ceilY) gövdeye iner. warn=true iken sarsılır ve kırmızı kıvılcım saçar. */
export function drawChandelier(r, cx, ceilY, bodyY, w, t, warn = false) {
  const C = ENV_PAL.chandelier;
  const sh = warn ? Math.round(Math.sin(t * 60) * 1.5) : 0;
  const x = Math.round(cx) + sh;
  // zincir
  for (let y = Math.round(ceilY); y < bodyY; y++) {
    const k = (y - Math.round(ceilY)) % 3;
    r.rect(x, y, 1, 1, k === 0 ? C.chainLight : C.chain);
    if (k === 1) r.rect(x + 1, y, 1, 1, C.chain);
  }
  r.rect(x - 2, Math.round(ceilY), 5, 2, C.iron);
  // gövde: demir kol + altın süs
  const left = x - Math.round(w / 2);
  r.rect(left, bodyY + 4, w, 3, PAL.outline);
  r.rect(left + 1, bodyY + 4, w - 2, 2, C.iron);
  r.rect(left + 1, bodyY + 4, w - 2, 1, C.ironLight);
  r.rect(x - 3, bodyY + 2, 7, 6, C.iron);
  r.rect(x - 2, bodyY + 3, 5, 3, C.gold);
  r.rect(x - 1, bodyY + 3, 2, 1, C.goldLight);
  r.rect(x - 1, bodyY + 8, 3, 3, C.gold);
  r.pixel(x, bodyY + 11, C.goldLight);
  // mumlar
  const n = 5;
  for (let i = 0; i < n; i++) {
    const cxm = left + 2 + Math.round((i * (w - 5)) / (n - 1));
    r.rect(cxm, bodyY + 1, 2, 3, C.candle);
    const fl = h01(Math.floor(t * 10) + i * 7) > 0.5 ? 2 : 1;
    r.rect(cxm, bodyY + 1 - fl, 2, fl, C.flame);
    r.pixel(cxm, bodyY + 1 - fl, C.flameCore);
  }
  if (warn) {
    for (let i = 0; i < 3; i++) {
      const sx = x + Math.round((h01(Math.floor(t * 20) + i) - 0.5) * 8);
      const sy = Math.round(ceilY) + 2 + Math.round(h01(Math.floor(t * 20) + i * 3) * 6);
      r.pixel(sx, sy, C.warn);
      r.pixel(sx + 1, sy + 1, C.flame);
    }
  }
}

/** Düşmüş avizenin enkazı (zeminde kalır). */
export function drawChandelierWreck(r, cx, floorY, w, seed = 1) {
  const C = ENV_PAL.chandelier;
  const x = Math.round(cx);
  r.rect(x - Math.round(w / 2), floorY - 3, w, 2, C.wreck);
  r.rect(x - Math.round(w / 2) + 1, floorY - 3, w - 2, 1, C.ironLight);
  r.rect(x - 4, floorY - 6, 8, 4, C.iron);
  r.rect(x - 2, floorY - 5, 4, 2, C.gold);
  for (let i = 0; i < 6; i++) {
    const px = x - Math.round(w / 2) + Math.round(h01(seed + i) * w);
    r.rect(px, floorY - 2 - (i % 2), 2, 1 + (i % 2), i % 3 === 0 ? C.candle : i % 3 === 1 ? C.gold : C.chain);
  }
  r.pixel(x + 5, floorY - 4, C.flame);
}

// ---------------------------------------------------------------------------
// Elektrikli su birikintisi + kablo + şalter
// ---------------------------------------------------------------------------

/**
 * Birikinti: x0 sol kenar (px), w genişlik, floorY zemin yüzeyi. state: 'off' | 'warn' | 'on'.
 */
export function drawPuddle(r, x0, floorY, w, t, state) {
  const P = ENV_PAL.puddle;
  const X = Math.round(x0);
  const W = Math.round(w);
  r.rect(X + 1, floorY - 1, W - 2, 1, P.waterDeep);
  r.rect(X, floorY - 2, W, 1, P.water);
  r.rect(X + 2, floorY - 3, W - 4, 1, P.waterLight);
  // parıltı: kayan noktalar
  for (let i = 0; i < Math.max(2, Math.floor(W / 14)); i++) {
    const sx = X + 3 + Math.floor(((t * 6 + i * 11) % Math.max(4, W - 6)));
    r.pixel(sx, floorY - 3, P.shine);
  }
  if (state === 'warn') {
    const on = Math.floor(t * 14) % 2 === 0;
    for (let i = 0; i < 5; i++) {
      const sx = X + 1 + Math.floor(h01(Math.floor(t * 18) + i * 5) * (W - 2));
      r.pixel(sx, floorY - 4 - (i % 2), on ? P.warn : P.zapEdge);
    }
    r.rect(X, floorY - 3, W, 1, on ? P.warn : P.waterLight);
  } else if (state === 'on') {
    // şimşek yayları: yüzeyden yukarı kırık çizgiler
    const frame = Math.floor(t * 30);
    for (let i = 0; i < Math.max(3, Math.floor(W / 9)); i++) {
      let lx = X + 2 + Math.floor(h01(frame * 3 + i) * (W - 4));
      let ly = floorY - 2;
      for (let s = 0; s < 6; s++) {
        const nx = lx + (h01(frame * 7 + i * 13 + s) > 0.5 ? 1 : -1);
        const ny = ly - 2;
        r.line(lx, ly, nx, ny, s % 2 ? P.zap : P.zapEdge);
        lx = nx;
        ly = ny;
      }
      r.pixel(lx, ly, P.zapCore);
    }
    r.setAlpha(0.45);
    r.rect(X, floorY - 4, W, 4, P.zapEdge);
    r.setAlpha(1);
  }
}

/** Kopuk kablo: dikey direkten sarkan, ucu bakır açıkta kalan kablo. spark>0 ise ucu kıvılcım çakar. */
export function drawCable(r, x, floorY, t, spark = 0) {
  const P = ENV_PAL.puddle;
  const X = Math.round(x);
  r.rect(X - 1, floorY - 22, 3, 22, PAL.outline);
  r.rect(X, floorY - 22, 1, 22, P.boxDark);
  r.rect(X - 2, floorY - 24, 5, 3, P.box);
  r.rect(X - 2, floorY - 24, 5, 1, P.boxLight);
  // sarkan kablo (hafif sallanır)
  const sway = Math.round(Math.sin(t * 2.2) * 1);
  for (let i = 0; i < 9; i++) {
    r.pixel(X + 2 + Math.round(i * 0.5) + (i > 5 ? sway : 0), floorY - 21 + i, i > 7 ? P.copper : P.cable);
  }
  const ex = X + 6 + sway;
  const ey = floorY - 12;
  r.pixel(ex, ey, P.copper);
  if (spark > 0) {
    const f = Math.floor(t * 24);
    for (let i = 0; i < 3; i++) {
      r.pixel(ex + Math.round((h01(f + i) - 0.5) * 7), ey + Math.round((h01(f + i * 4) - 0.2) * 6), i % 2 ? P.zapCore : P.warn);
    }
  }
}

/** Şalter kutusu (12x16): kırmızı kol; açıkken kol aşağıda ve kutu kıvılcım saçar. */
export function drawSwitchBox(r, x, floorY, on, t, cooldown = false) {
  const P = ENV_PAL.puddle;
  const X = Math.round(x) - 6;
  const Y = Math.round(floorY) - 16;
  r.rect(X, Y, 12, 16, PAL.outline);
  r.rect(X + 1, Y + 1, 10, 14, P.box);
  r.rect(X + 1, Y + 1, 10, 2, P.boxLight);
  r.rect(X + 1, Y + 13, 10, 2, P.boxDark);
  // uyarı şeridi
  for (let i = 0; i < 5; i++) r.rect(X + 1 + i * 2, Y + 12, 1, 2, i % 2 ? P.hazard : P.boxDark);
  // kol yuvası + kol
  r.rect(X + 5, Y + 4, 2, 6, PAL.outline);
  if (on) {
    r.rect(X + 5, Y + 7, 2, 4, P.lever);
    r.rect(X + 4, Y + 10, 4, 2, P.lever);
  } else {
    r.rect(X + 5, Y + 3, 2, 4, cooldown ? P.leverOff : P.lever);
    r.rect(X + 4, Y + 2, 4, 2, cooldown ? P.leverOff : P.lever);
  }
  if (on && Math.floor(t * 20) % 2 === 0) {
    r.pixel(X - 1 + Math.floor(h01(Math.floor(t * 20)) * 14), Y - 1 - Math.floor(h01(Math.floor(t * 20) + 9) * 3), P.zapCore);
  }
}
