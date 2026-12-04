// Pixel-perfect renderer.
// - Canvas'ın iç çözünürlüğü sabit 384×216; CSS ile TAM SAYI katıyla büyütülür
//   (bulanıklık veya düzensiz piksel olmaz). Pencereye sığmayan kısım letterbox olur.
// - imageSmoothingEnabled her zaman kapalı.
// - Dünya çizimi için kamera ofseti + ekran sarsıntısı push/pop ile uygulanır;
//   tüm koordinatlar tam sayıya yuvarlanır (alt-piksel titremesi olmaz).
// - Harici font yok: 3×5 dahili küçük font (ipuçları, debug); başlık/HUD için ui/PixelFont.js (5×7).

import { CONFIG } from '../config.js';
import { foldChar } from './textFold.js';

// 3×5 bitmap glif tablosu: her glif 5 satır, her satır 3 bit (soldan sağa).
const GLYPHS = {
  'A': [0b010, 0b101, 0b111, 0b101, 0b101],
  'B': [0b110, 0b101, 0b110, 0b101, 0b110],
  'C': [0b011, 0b100, 0b100, 0b100, 0b011],
  'D': [0b110, 0b101, 0b101, 0b101, 0b110],
  'E': [0b111, 0b100, 0b110, 0b100, 0b111],
  'F': [0b111, 0b100, 0b110, 0b100, 0b100],
  'G': [0b011, 0b100, 0b101, 0b101, 0b011],
  'H': [0b101, 0b101, 0b111, 0b101, 0b101],
  'I': [0b111, 0b010, 0b010, 0b010, 0b111],
  'J': [0b001, 0b001, 0b001, 0b101, 0b010],
  'K': [0b101, 0b101, 0b110, 0b101, 0b101],
  'L': [0b100, 0b100, 0b100, 0b100, 0b111],
  'M': [0b101, 0b111, 0b111, 0b101, 0b101],
  'N': [0b110, 0b101, 0b101, 0b101, 0b101],
  'O': [0b010, 0b101, 0b101, 0b101, 0b010],
  'P': [0b110, 0b101, 0b110, 0b100, 0b100],
  'Q': [0b010, 0b101, 0b101, 0b110, 0b011],
  'R': [0b110, 0b101, 0b110, 0b101, 0b101],
  'S': [0b011, 0b100, 0b010, 0b001, 0b110],
  'T': [0b111, 0b010, 0b010, 0b010, 0b010],
  'U': [0b101, 0b101, 0b101, 0b101, 0b111],
  'V': [0b101, 0b101, 0b101, 0b101, 0b010],
  'W': [0b101, 0b101, 0b111, 0b111, 0b101],
  'X': [0b101, 0b101, 0b010, 0b101, 0b101],
  'Y': [0b101, 0b101, 0b010, 0b010, 0b010],
  'Z': [0b111, 0b001, 0b010, 0b100, 0b111],
  '0': [0b111, 0b101, 0b101, 0b101, 0b111],
  '1': [0b010, 0b110, 0b010, 0b010, 0b111],
  '2': [0b110, 0b001, 0b010, 0b100, 0b111],
  '3': [0b110, 0b001, 0b010, 0b001, 0b110],
  '4': [0b101, 0b101, 0b111, 0b001, 0b001],
  '5': [0b111, 0b100, 0b110, 0b001, 0b110],
  '6': [0b011, 0b100, 0b111, 0b101, 0b111],
  '7': [0b111, 0b001, 0b010, 0b010, 0b010],
  '8': [0b111, 0b101, 0b111, 0b101, 0b111],
  '9': [0b111, 0b101, 0b111, 0b001, 0b110],
  ' ': [0, 0, 0, 0, 0],
  '.': [0, 0, 0, 0, 0b010],
  ',': [0, 0, 0, 0b010, 0b100],
  ':': [0, 0b010, 0, 0b010, 0],
  ';': [0, 0b010, 0, 0b010, 0b100],
  '!': [0b010, 0b010, 0b010, 0, 0b010],
  '?': [0b110, 0b001, 0b010, 0, 0b010],
  '-': [0, 0, 0b111, 0, 0],
  '+': [0, 0b010, 0b111, 0b010, 0],
  '=': [0, 0b111, 0, 0b111, 0],
  '/': [0b001, 0b001, 0b010, 0b100, 0b100],
  '\\': [0b100, 0b100, 0b010, 0b001, 0b001],
  '(': [0b010, 0b100, 0b100, 0b100, 0b010],
  ')': [0b010, 0b001, 0b001, 0b001, 0b010],
  '[': [0b110, 0b100, 0b100, 0b100, 0b110],
  ']': [0b011, 0b001, 0b001, 0b001, 0b011],
  '<': [0b001, 0b010, 0b100, 0b010, 0b001],
  '>': [0b100, 0b010, 0b001, 0b010, 0b100],
  '%': [0b100, 0b001, 0b010, 0b100, 0b001],
  '*': [0b101, 0b010, 0b111, 0b010, 0b101],
  "'": [0b010, 0b010, 0, 0, 0],
  '"': [0b101, 0b101, 0, 0, 0],
  '_': [0, 0, 0, 0, 0b111],
  '#': [0b101, 0b111, 0b101, 0b111, 0b101],
  '$': [0b011, 0b110, 0b010, 0b011, 0b110],
  'x': [0, 0b101, 0b010, 0b101, 0],
};


// Türkçe harfler: gövde glifi + üstte (satır -1) ve/veya altta (satır 5) 1 satırlık işaret.
// FONT_LINE 7 olduğundan işaretler satır aralığındaki 2 boş satıra düşer; yerleşim değişmez.
// Glif dizisi 7 satır = [üst işaret, gövde x5, alt işaret]. Gerçek glif varsa katlama (textFold) devreye girmez.
const TR_MARKS = {
  'Ç': ['C', 0, 0b010], 'Ş': ['S', 0, 0b010], 'Ğ': ['G', 0b101, 0],
  'Ö': ['O', 0b101, 0], 'Ü': ['U', 0b101, 0], 'İ': ['I', 0b010, 0],
};
for (const [ch, [base, up, down]] of Object.entries(TR_MARKS)) GLYPHS[ch] = [up, ...GLYPHS[base], down];

export const FONT_W = 3;
export const FONT_H = 5;
export const FONT_ADVANCE = 4;
export const FONT_LINE = 7;

export class Renderer {
  /** @param {HTMLCanvasElement} canvas */
  constructor(canvas, crtEl = null) {
    this.canvas = canvas;
    this.crtEl = crtEl;
    this.width = CONFIG.VIEW_W;
    this.height = CONFIG.VIEW_H;
    canvas.width = this.width;
    canvas.height = this.height;

    this.ctx = canvas.getContext('2d', { alpha: false });
    this.ctx.imageSmoothingEnabled = false;

    this.scale = 1;      // CSS ölçeği (oyun pikseli başına CSS pikseli)
    this.k = 1;          // fiziksel ölçek (oyun pikseli başına cihaz pikseli, tam sayı)
    // Kamera (dünya → ekran) ofseti, push/pop ile yönetilir
    this.camX = 0;
    this.camY = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this._worldDepth = 0;

    // Glif önbelleği: renk → offscreen canvas atlası
    this._fontCache = new Map();

    this._onResize = this.resize.bind(this);
    window.addEventListener('resize', this._onResize);
    // F11 / tam ekran geçişinde boyut olayı pencere son ölçüsüne varmadan gelebilir: bir kez daha ölç
    this._onFs = () => { this.resize(); setTimeout(this._onResize, 150); setTimeout(this._onResize, 600); };
    document.addEventListener('fullscreenchange', this._onFs);
    window.addEventListener('resize', () => { clearTimeout(this._rzT); this._rzT = setTimeout(this._onResize, 120); });
    this.resize();
  }

  destroy() {
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener?.('fullscreenchange', this._onFs);
  }

  /** Pencereye sığan en büyük tam sayı ölçeği seçer. */
  resize() {
    const dpr = window.devicePixelRatio || 1;
    const availW = window.innerWidth;
    const availH = window.innerHeight;
    // Fiziksel piksel cinsinden tam sayı ölçek → her oyun pikseli tam N×N ekran pikseli
    const physScale = Math.max(1, Math.floor(Math.min((availW * dpr) / this.width, (availH * dpr) / this.height)));
    // Tam ekranda (F11) tam sayı ölçek ekranı doldurmaz (üst/alt siyah boşluk): kesirli ölçekle pencereye
    // en çok sığacak büyüklüğe çık. Tampon yine tam sayı k'da kalır; CSS büyütmesi 'pixelated' ile keskin.
    // Dokunmatik cihazda (ui/TouchControls `fill`) de ekranı doldur: telefonda tam sayı ölçek çok küçük kalır
    const fs = !!this.fill || !!document.fullscreenElement || (window.screen && availW >= window.screen.width - 2 && availH >= window.screen.height - 2);
    const fitScale = Math.min((availW * dpr) / this.width, (availH * dpr) / this.height);
    this.scale = (fs ? Math.max(physScale, fitScale) : physScale) / dpr;
    // Backing buffer cihaz çözünürlüğünde: oyun 384×216 birimle çizilir, ctx k kat ölçekler.
    // Böylece kamera/paralaks 1 cihaz pikseli hassasiyetinde kayar (titreme olmaz),
    // sprite pikselleri ise her zaman tam k×k blok olarak kalır.
    if (this.k !== physScale || this.canvas.width !== this.width * physScale) {
      this.k = physScale;
      this.canvas.width = this.width * physScale;
      this.canvas.height = this.height * physScale;
    }
    let cssW = this.width * this.scale;
    let cssH = this.height * this.scale;
    // 16:10 gibi 16:9'dan farklı ekranlarda uniform ölçek üst/alt (veya yan) siyah boşluk bırakır.
    // Tam ekranda sapma %20'yi geçmiyorsa görüntü pencereyi iki eksende de doldurur (hafif esner).
    if (fs) {
      const ax = availW / cssW;
      const ay = availH / cssH;
      if (Math.max(ax, ay) / Math.min(ax, ay) <= 1.2) { cssW = availW; cssH = availH; }
    }
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    if (this.crtEl) {
      this.crtEl.style.width = `${cssW}px`;
      this.crtEl.style.height = `${cssH}px`;
      // Scanline aralığını ölçeğe bağla: her oyun pikseli satırına bir çizgi
      const line = Math.max(2, this.scale);
      this.crtEl.style.background = `repeating-linear-gradient(to bottom, rgba(0,0,0,0.55) 0px, rgba(0,0,0,0.55) ${Math.max(1, line / 3)}px, transparent ${Math.max(1, line / 3)}px, transparent ${line}px)`;
    }
    // Canvas boyutu değişmese de bazı tarayıcılar context ayarını sıfırlar
    this.ctx.imageSmoothingEnabled = false;
    // Boyut değişimi tuvali temizler: döngü duraklatılmış olsa bile hemen yeniden çiz
    if (this.onResize) this.onResize();
  }

  /** Ekran koordinatını (ör. fare) oyun pikseline çevirir. */
  screenToView(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: Math.floor(((clientX - rect.left) / rect.width) * this.width),
      y: Math.floor(((clientY - rect.top) / rect.height) * this.height),
    };
  }

  /** Değeri cihaz pikseli ızgarasına oturtur (1/k oyun pikseli adımları). */
  snap(v) {
    return Math.round(v * this.k) / this.k;
  }

  /** Temel dönüşüm: oyun birimi → cihaz pikseli. */
  resetTransform() {
    this.ctx.setTransform(this.k, 0, 0, this.k, 0, 0);
  }

  // ---------------- Kare yönetimi ----------------

  beginFrame(clearColor = CONFIG.COLORS.BG) {
    const ctx = this.ctx;
    this.resetTransform();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = clearColor;
    ctx.fillRect(0, 0, this.width, this.height);
    this._worldDepth = 0;
  }

  /** Dünya koordinatlarında çizime başla (kamera + sarsıntı uygulanır). */
  pushWorld(camX, camY, shakeX = 0, shakeY = 0) {
    this.camX = camX;
    this.camY = camY;
    this.shakeX = shakeX;
    this.shakeY = shakeY;
    this.ctx.save();
    this.ctx.translate(this.snap(-camX + shakeX), this.snap(-camY + shakeY));
    this._worldDepth++;
  }

  popWorld() {
    if (this._worldDepth <= 0) return;
    this.ctx.restore();
    this._worldDepth--;
  }

  /** Paralaks katmanı için kaydırma faktörlü dönüşüm. */
  pushParallax(factorX, factorY = 0, shakeX = 0, shakeY = 0) {
    this.ctx.save();
    this.ctx.translate(
      this.snap(-this.camX * factorX + shakeX),
      this.snap(-this.camY * factorY + shakeY)
    );
    this._worldDepth++;
  }

  // ---------------- Temel çizim ----------------

  rect(x, y, w, h, color) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  /** 1 piksel kalınlığında dış çizgi (yarım piksel kayması olmadan). */
  strokeRect(x, y, w, h, color) {
    const ctx = this.ctx;
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    ctx.fillStyle = color;
    ctx.fillRect(rx, ry, rw, 1);
    ctx.fillRect(rx, ry + rh - 1, rw, 1);
    ctx.fillRect(rx, ry, 1, rh);
    ctx.fillRect(rx + rw - 1, ry, 1, rh);
  }

  pixel(x, y, color) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
  }

  /** Bresenham çizgi — kenar yumuşatma olmadan. */
  line(x0, y0, x1, y1, color) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    x0 = Math.round(x0); y0 = Math.round(y0);
    x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      ctx.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  /** Dolu piksel daire (midpoint algoritması). */
  circle(cx, cy, r, color) {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    cx = Math.round(cx); cy = Math.round(cy); r = Math.round(r);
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

  /**
   * Sprite/offscreen canvas çizer.
   * @param {CanvasImageSource} img
   * @param {boolean} flipX  yatay yansıt (çapa noktası sprite'ın kendi kutusu)
   */
  sprite(img, x, y, flipX = false, alpha = 1) {
    const ctx = this.ctx;
    // Hareketli nesneler cihaz pikseline oturtulur: kamera ile birlikte pürüzsüz kayar
    const rx = this.snap(x);
    const ry = this.snap(y);
    if (alpha !== 1) ctx.globalAlpha = alpha;
    if (flipX) {
      ctx.save();
      ctx.translate(rx + img.width, ry);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(img, rx, ry);
    }
    if (alpha !== 1) ctx.globalAlpha = 1;
  }

  /** Atlas içinden bölge çizer. */
  spriteRegion(img, sx, sy, sw, sh, x, y, flipX = false) {
    const ctx = this.ctx;
    const rx = this.snap(x);
    const ry = this.snap(y);
    if (flipX) {
      ctx.save();
      ctx.translate(rx + sw, ry);
      ctx.scale(-1, 1);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      ctx.restore();
    } else {
      ctx.drawImage(img, sx, sy, sw, sh, rx, ry, sw, sh);
    }
  }

  setAlpha(a) {
    this.ctx.globalAlpha = a;
  }

  // ---------------- Ekran efektleri ----------------

  /** Tam ekran karartma (sahne geçişi). */
  fadeOverlay(amount, color = '#000') {
    const ctx = this.ctx;
    ctx.save();
    this.resetTransform();
    ctx.globalAlpha = Math.max(0, Math.min(1, amount));
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();
  }

  /** Tam ekran renk flaşı (boss vuruşu, hasar alma). */
  flash(color, alpha) {
    this.fadeOverlay(alpha, color);
  }

  /** Sıralı (Bayer 4×4) dither ile karartma — 16-bit geçiş efekti. */
  ditherOverlay(amount, color = '#000') {
    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const level = Math.floor(Math.max(0, Math.min(1, amount)) * 16);
    if (level <= 0) return;
    const ctx = this.ctx;
    ctx.save();
    this.resetTransform();
    ctx.fillStyle = color;
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (BAYER[(y & 3) * 4 + (x & 3)] < level) ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.restore();
  }

  // ---------------- Dahili 3×5 font ----------------

  _fontAtlas(color) {
    let atlas = this._fontCache.get(color);
    if (atlas) return atlas;
    const chars = Object.keys(GLYPHS);
    const c = document.createElement('canvas');
    c.width = chars.length * FONT_ADVANCE;
    c.height = FONT_H + 2; // üst/alt işaret satırları
    const g = c.getContext('2d');
    g.fillStyle = color;
    const index = new Map();
    chars.forEach((ch, i) => {
      index.set(ch, i);
      const rows = GLYPHS[ch];
      const oy = rows.length === FONT_H ? 1 : 0; // 5 satırlık glif gövde konumunda (satır 1)
      for (let ry = 0; ry < rows.length; ry++) {
        for (let rx = 0; rx < FONT_W; rx++) {
          if (rows[ry] & (1 << (FONT_W - 1 - rx))) g.fillRect(i * FONT_ADVANCE + rx, ry + oy, 1, 1);
        }
      }
    });
    atlas = { canvas: c, index };
    this._fontCache.set(color, atlas);
    return atlas;
  }

  static measureText(str) {
    const lines = String(str).split('\n');
    let w = 0;
    for (const l of lines) w = Math.max(w, l.length * FONT_ADVANCE - 1);
    return { w: Math.max(0, w), h: lines.length * FONT_LINE - (FONT_LINE - FONT_H) };
  }

  /**
   * Metin çizer.
   * @param {object} [opt]
   * @param {'left'|'center'|'right'} [opt.align]
   * @param {string|null} [opt.shadow]  1px gölge rengi
   * @param {number} [opt.scale]        tam sayı büyütme (başlıklar için)
   */
  text(str, x, y, color = CONFIG.COLORS.WHITE, opt = {}) {
    const { align = 'left', shadow = null, scale = 1 } = opt;
    if (shadow) this._drawText(str, x + scale, y + scale, shadow, align, scale);
    this._drawText(str, x, y, color, align, scale);
  }

  _drawText(str, x, y, color, align, scale) {
    const atlas = this._fontAtlas(color);
    const ctx = this.ctx;
    const lines = String(str).toUpperCase().split('\n');
    let cy = Math.round(y);
    for (const line of lines) {
      const lw = (line.length * FONT_ADVANCE - 1) * scale;
      let cx = Math.round(x);
      if (align === 'center') cx = Math.round(x - lw / 2);
      else if (align === 'right') cx = Math.round(x - lw);
      for (const rawCh of line) {
        let ch = rawCh;
        let i = atlas.index.get(ch); // glif varsa o kazanir
        if (i === undefined) { ch = foldChar(rawCh); i = atlas.index.get(ch); }
        if (i !== undefined && ch !== ' ') {
          ctx.drawImage(
            atlas.canvas,
            i * FONT_ADVANCE, 0, FONT_W, FONT_H + 2,
            cx, cy - scale, FONT_W * scale, (FONT_H + 2) * scale
          );
        }
        cx += FONT_ADVANCE * scale;
      }
      cy += FONT_LINE * scale;
    }
  }

  /** Yarı saydam arka planlı metin kutusu (debug overlay vb.). */
  textPanel(lines, x, y, color = CONFIG.COLORS.WHITE, bg = 'rgba(10,8,18,0.75)') {
    const str = lines.join('\n');
    const m = Renderer.measureText(str);
    const ctx = this.ctx;
    ctx.fillStyle = bg;
    ctx.fillRect(Math.round(x), Math.round(y), m.w + 4, m.h + 4);
    this.text(str, x + 2, y + 2, color);
  }
}
