// Boss sonrası oyun içi konuşma kutusu: konuşanın portresi + adı + 2 satır, harf harf yazılır.
// - İlk basış (saldırı / zıplama / Enter / Esc ...) yazıyı tamamlar, ikinci basış kapatır.
// - Kendiliğinden KAPANMAZ (kullanıcı isteği): yazı bitince oyuncu tuşa basana kadar ekranda kalır.
// - GRACE süresince tuşlar yok sayılır (ölüm anındaki kombo basışları diyaloğu geçmesin).
// Çizimi LevelScene yapar (dünya donmuş durumdayken ekranın altında).

import { CONFIG } from '../config.js';
import { PAL, MINIBOSS_PAL } from '../gfx/Palette.js';
import { PixelFont, LINE_H } from './PixelFont.js';
import { bus } from '../core/EventBus.js';
import { t } from '../core/i18n.js';

const D = CONFIG.BOSS_DIALOGUE;
const BOX_X = 8;
const BOX_Y = 150;
const BOX_H = 58;
const PORTRAIT = 40;
/** Diyaloğu geçen / kapatan eylemler. */
export const DIALOGUE_KEYS = Object.freeze(['attack', 'jump', 'confirm', 'back', 'pause', 'shoot']);

const cropCache = new Map();

/** Sprite'ın portre bölgesi: en üst dolu satırdan başlayan, üst kısmın yatay ağırlık merkezine ortalı kare. */
function portraitRegion(name, spr) {
  let c = cropCache.get(name);
  if (c) return c;
  const w = spr.w;
  const h = spr.h;
  let y0 = 0;
  let cx = w / 2;
  try {
    const data = spr.img.getContext('2d').getImageData(0, 0, w, h).data;
    let found = -1;
    let sum = 0;
    let n = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] === 0) continue;
        if (found < 0) found = y;
        if (y < found + 18) {
          sum += x;
          n++;
        }
      }
    }
    if (found >= 0 && n > 0) {
      y0 = found;
      cx = sum / n;
    }
  } catch (err) {
    y0 = 0;
  }
  const rw = Math.min(w, PORTRAIT);
  const rh = Math.max(1, Math.min(h - y0, PORTRAIT));
  const sx = Math.max(0, Math.min(w - rw, Math.round(cx - rw / 2)));
  c = { sx, sy: y0, rw, rh };
  cropCache.set(name, c);
  return c;
}

export class BossDialogue {
  /**
   * @param {{name:string,color:string,sprite:string,lines:string[],voice?:string}} entry  BossLines kaydı
   */
  constructor(entry) {
    this.entry = entry;
    this.lines = entry.lines.map((l) => t(l));
    this.total = this.lines[0].length + this.lines[1].length;
    this.t = 0;
    this.shown = 0;
    this.blipAcc = 0;
    this.closed = false;
    this.completedByKey = false;
  }

  get complete() {
    return this.shown >= this.total;
  }

  /** Bir tuş basışı: yazı sürüyorsa tamamlar, tamamsa kapatır (GRACE içinde yok sayılır). */
  press() {
    if (this.closed || this.t < D.GRACE) return false;
    if (!this.complete) {
      this.shown = this.total;
      this.completedByKey = true;
    } else {
      this.closed = true;
    }
    return true;
  }

  update(dt) {
    if (this.closed) return;
    this.t += dt;
    if (!this.complete) {
      const prev = Math.floor(this.shown);
      this.shown = Math.min(this.total, this.shown + D.CPS * dt);
      this.blipAcc += Math.floor(this.shown) - prev;
      if (this.blipAcc >= 3) {
        this.blipAcc = 0;
        bus.emit('story:blip', { who: this.entry.voice || 'n' });
      }
    }
  }

  render(r, bank, time) {
    const W = r.width;
    const E = this.entry;
    const P = MINIBOSS_PAL.dialog;
    // Sinematik üst bant + alt kutu
    r.setAlpha(0.85);
    r.rect(0, 0, W, 12, P.band);
    r.rect(0, BOX_Y - 6, W, r.height - BOX_Y + 6, P.band);
    r.setAlpha(1);
    r.rect(BOX_X, BOX_Y, W - BOX_X * 2, BOX_H, PAL.outline);
    r.rect(BOX_X + 1, BOX_Y + 1, W - BOX_X * 2 - 2, BOX_H - 2, P.panel);
    r.rect(BOX_X + 1, BOX_Y + 1, W - BOX_X * 2 - 2, 1, E.color);

    // Portre çerçevesi
    const fx = BOX_X + 6;
    const fy = BOX_Y + 8;
    r.rect(fx - 1, fy - 1, PORTRAIT + 2, PORTRAIT + 2, E.color);
    r.rect(fx, fy, PORTRAIT, PORTRAIT, P.panelDeep);
    if (bank.has(E.sprite)) {
      const spr = bank.get(E.sprite);
      const c = portraitRegion(E.sprite, spr);
      const bob = this.complete ? 0 : (Math.floor(time * 10) % 2);
      r.spriteRegion(spr.img, c.sx, c.sy, c.rw, c.rh, fx + Math.floor((PORTRAIT - c.rw) / 2), fy + 2 - bob);
    }

    // İsim + metin (harf harf)
    const tx = fx + PORTRAIT + 10;
    PixelFont.draw(r, E.name, tx, BOX_Y + 8, E.color, { shadow: PAL.outline });
    r.rect(tx, BOX_Y + 18, W - tx - 16, 1, P.frame);
    let left = Math.floor(this.shown);
    this.lines.forEach((row, i) => {
      if (left <= 0) return;
      PixelFont.draw(r, row.slice(0, left), tx, BOX_Y + 24 + i * (LINE_H + 3), PAL.white, { shadow: PAL.outline });
      left -= row.length;
    });
    if (this.complete && Math.floor(time * 3) % 2 === 0) {
      PixelFont.draw(r, t('ENTER: GEC'), W - 16, BOX_Y + BOX_H - 11, P.hint, { align: 'right', shadow: PAL.outline });
    }
  }
}
