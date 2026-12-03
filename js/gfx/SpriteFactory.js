// Offscreen canvas tabanlı pixel-art sprite üreteci.
// Sprite'lar fillRect yardımcıları (Pen) ile prosedürel çizilir; ardından:
//   - isteğe bağlı otomatik 1px dış hat (net silüet)
//   - yatay yansıtılmış kopya
//   - beyaz hit-flash kopyası (+ yansıtılmışı)
// açılışta bir kez önbelleğe alınır. Oyun sırasında hiçbir sprite yeniden çizilmez.

import { PAL, hexToRgb } from './Palette.js';

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return c;
}

/** Tam sayı koordinatlı piksel kalemi. */
export class Pen {
  constructor(ctx) {
    this.ctx = ctx;
  }

  px(x, y, c) {
    this.ctx.fillStyle = c;
    this.ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }

  rect(x, y, w, h, c) {
    if (w <= 0 || h <= 0) return;
    this.ctx.fillStyle = c;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  hline(x, y, len, c) {
    this.rect(x, y, len, 1, c);
  }

  vline(x, y, len, c) {
    this.rect(x, y, 1, len, c);
  }

  /** Kalınlıklı Bresenham çizgi (uzuvlar için). */
  line(x0, y0, x1, y1, c, thick = 1) {
    const ctx = this.ctx;
    ctx.fillStyle = c;
    x0 = Math.round(x0); y0 = Math.round(y0);
    x1 = Math.round(x1); y1 = Math.round(y1);
    const off = Math.floor(thick / 2);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      ctx.fillRect(x0 - off, y0 - off, thick, thick);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** Dolu daire (midpoint). */
  circle(cx, cy, r, c) {
    const ctx = this.ctx;
    ctx.fillStyle = c;
    cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
    if (r <= 0) { ctx.fillRect(cx, cy, 1, 1); return; }
    let x = r;
    let y = 0;
    let err = 1 - r;
    while (x >= y) {
      ctx.fillRect(cx - x, cy + y, 2 * x + 1, 1);
      ctx.fillRect(cx - x, cy - y, 2 * x + 1, 1);
      ctx.fillRect(cx - y, cy + x, 2 * y + 1, 1);
      ctx.fillRect(cx - y, cy - x, 2 * y + 1, 1);
      y++;
      if (err < 0) err += 2 * y + 1;
      else { x--; err += 2 * (y - x) + 1; }
    }
  }

  /** Yukarı bakan basamaklı üçgen (çatı, diken). */
  triUp(x, y, w, h, c) {
    for (let i = 0; i < h; i++) {
      const rw = Math.max(1, Math.round((w * (i + 1)) / h));
      this.rect(x + Math.floor((w - rw) / 2), y + i, rw, 1, c);
    }
  }
}

/** Saydam piksellere komşu (4 yön) dolu piksellerin etrafına dış hat ekler. */
export function outlineCanvas(src, color = PAL.outline) {
  const w = src.width;
  const h = src.height;
  const out = makeCanvas(w, h);
  const octx = out.getContext('2d');
  octx.drawImage(src, 0, 0);
  const data = octx.getImageData(0, 0, w, h);
  const a = data.data;
  const [r, g, b] = hexToRgb(color);
  const solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) solid[i] = a[i * 4 + 3] > 0 ? 1 : 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (solid[i]) continue;
      const n =
        (x > 0 && solid[i - 1]) ||
        (x < w - 1 && solid[i + 1]) ||
        (y > 0 && solid[i - w]) ||
        (y < h - 1 && solid[i + w]);
      if (n) {
        a[i * 4] = r;
        a[i * 4 + 1] = g;
        a[i * 4 + 2] = b;
        a[i * 4 + 3] = 255;
      }
    }
  }
  octx.putImageData(data, 0, 0);
  return out;
}

export function flipCanvas(src) {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d');
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return c;
}

/** Tüm dolu pikselleri tek renge boyar (hit-flash silüeti). */
export function tintCanvas(src, color = '#ffffff') {
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext('2d');
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, src.width, src.height);
  return c;
}

/**
 * 90° katlarında kayıpsız döndürme (takla kareleri için).
 * Dönüş merkezi (cx, cy) tam sayıdır; tuval boyutu korunur.
 */
export function rotateCanvas(src, quarterTurns, cx = src.width / 2, cy = src.height / 2) {
  const q = ((quarterTurns % 4) + 4) % 4;
  const c = makeCanvas(src.width, src.height);
  if (q === 0) {
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }
  const w = src.width;
  const h = src.height;
  const sctx = src.getContext('2d');
  const sd = sctx.getImageData(0, 0, w, h).data;
  const ctx = c.getContext('2d');
  const out = ctx.createImageData(w, h);
  const od = out.data;
  cx = Math.round(cx);
  cy = Math.round(cy);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      if (sd[si + 3] === 0) continue;
      const rx = x - cx;
      const ry = y - cy;
      let nx;
      let ny;
      if (q === 1) { nx = -ry; ny = rx; }        // saat yönü 90°
      else if (q === 2) { nx = -rx; ny = -ry; }  // 180°
      else { nx = ry; ny = -rx; }                // 270°
      nx += cx;
      ny += cy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const di = (ny * w + nx) * 4;
      od[di] = sd[si];
      od[di + 1] = sd[si + 1];
      od[di + 2] = sd[si + 2];
      od[di + 3] = sd[si + 3];
    }
  }
  ctx.putImageData(out, 0, 0);
  return c;
}

/**
 * Herhangi bir açıyla en-yakın-komşu döndürme (ters eşleme: delik/boşluk oluşmaz).
 * 90° katları dışındaki ara kareler (ör. 45°) için; renkler paletten çıkmaz,
 * kenar yumuşatma yapılmaz. Açı radyan, pozitif = saat yönü (ekran koordinatı).
 */
export function rotateCanvasAngle(src, angle, cx = src.width / 2, cy = src.height / 2) {
  const w = src.width;
  const h = src.height;
  const sd = src.getContext('2d').getImageData(0, 0, w, h).data;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const out = ctx.createImageData(w, h);
  const od = out.data;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Hedef pikselin merkezini kaynak uzayına geri döndür
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const sx = Math.floor(cos * dx + sin * dy + cx);
      const sy = Math.floor(-sin * dx + cos * dy + cy);
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
      const si = (sy * w + sx) * 4;
      if (sd[si + 3] === 0) continue;
      const di = (y * w + x) * 4;
      od[di] = sd[si];
      od[di + 1] = sd[si + 1];
      od[di + 2] = sd[si + 2];
      od[di + 3] = sd[si + 3];
    }
  }
  ctx.putImageData(out, 0, 0);
  return c;
}

/** Önbellekli sprite: normal, yansıtılmış, flash ve flash-yansıtılmış. */
export class Sprite {
  constructor(img, ox = 0, oy = 0) {
    this.img = img;
    this.w = img.width;
    this.h = img.height;
    // Çapa ofseti (sprite içindeki referans noktası; ör. ayak ortası)
    this.ox = ox;
    this.oy = oy;
    this.flip = flipCanvas(img);
    this.flash = tintCanvas(img, '#ffffff');
    this.flashFlip = flipCanvas(this.flash);
  }

  /** İstenen varyantı döndürür. */
  get(flipX = false, flash = false) {
    if (flash) return flipX ? this.flashFlip : this.flash;
    return flipX ? this.flip : this.img;
  }
}

/**
 * Bir sprite üretir.
 * @param {number} w
 * @param {number} h
 * @param {(pen: Pen, ctx: CanvasRenderingContext2D) => void} draw
 * @param {object} [opt]
 * @param {string|null} [opt.outline]  dış hat rengi (null = yok)
 * @param {number} [opt.ox] @param {number} [opt.oy]  çapa
 */
export function buildSprite(w, h, draw, opt = {}) {
  const { outline = PAL.outline, ox = 0, oy = 0 } = opt;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  draw(new Pen(ctx), ctx);
  const img = outline ? outlineCanvas(c, outline) : c;
  return new Sprite(img, ox, oy);
}

/** Hazır bir canvas'tan sprite (döndürülmüş kareler vb.). */
export function spriteFromCanvas(canvas, ox = 0, oy = 0) {
  return new Sprite(canvas, ox, oy);
}

/** İsimle erişilen sprite deposu. */
export class SpriteBank {
  constructor() {
    this.map = new Map();
  }

  add(name, sprite) {
    this.map.set(name, sprite);
    return sprite;
  }

  addAll(obj) {
    for (const [k, v] of Object.entries(obj)) this.map.set(k, v);
  }

  get(name) {
    const s = this.map.get(name);
    if (!s) throw new Error(`SpriteBank: bilinmeyen sprite "${name}"`);
    return s;
  }

  has(name) {
    return this.map.has(name);
  }
}

/** Oyun genelinde paylaşılan sprite deposu. */
export const sprites = new SpriteBank();
