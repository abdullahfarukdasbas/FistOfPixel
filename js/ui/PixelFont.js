// 5×7 bitmap piksel font (harici font dosyası yok).
// Glifler offscreen canvas'a fillRect ile bir kez çizilir; renk başına bir atlas
// önbelleğe alınır. Büyük harf, rakam, noktalama; Türkçe harfler en yakın glife eşlenir.
//
//   PixelFont.draw(r, 'SKOR 120', x, y, color, { align, shadow, outline, scale })
//   PixelFont.measure(text, scale) → { w, h }

import { foldChar } from '../gfx/textFold.js';

const G = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  0: ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '..#..', '.#...'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  ';': ['.....', '.##..', '.##..', '.....', '.##..', '..#..', '.#...'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '=': ['.....', '.....', '#####', '.....', '#####', '.....', '.....'],
  '/': ['.....', '....#', '...#.', '..#..', '.#...', '#....', '.....'],
  '(': ['...#.', '..#..', '.#...', '.#...', '.#...', '..#..', '...#.'],
  ')': ['.#...', '..#..', '...#.', '...#.', '...#.', '..#..', '.#...'],
  '[': ['.###.', '.#...', '.#...', '.#...', '.#...', '.#...', '.###.'],
  ']': ['.###.', '...#.', '...#.', '...#.', '...#.', '...#.', '.###.'],
  '<': ['...#.', '..#..', '.#...', '#....', '.#...', '..#..', '...#.'],
  '>': ['.#...', '..#..', '...#.', '....#', '...#.', '..#..', '.#...'],
  '%': ['##...', '##..#', '...#.', '..#..', '.#...', '#..##', '...##'],
  '*': ['.....', '#.#.#', '.###.', '#####', '.###.', '#.#.#', '.....'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '"': ['.#.#.', '.#.#.', '.#.#.', '.....', '.....', '.....', '.....'],
  '_': ['.....', '.....', '.....', '.....', '.....', '.....', '#####'],
  '#': ['.#.#.', '.#.#.', '#####', '.#.#.', '#####', '.#.#.', '.#.#.'],
  x: ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  // Ok glifleri (kontroller ekranı)
  '^': ['..#..', '.###.', '#.#.#', '..#..', '..#..', '..#..', '..#..'],
  '~': ['..#..', '..#..', '..#..', '..#..', '#.#.#', '.###.', '..#..'],
  '{': ['.....', '..#..', '.#...', '#####', '.#...', '..#..', '.....'],
  '}': ['.....', '..#..', '...#.', '#####', '...#.', '..#..', '.....'],
};


// Türkçe harfler: gövde glifi + üstte (satır -1) ve/veya altta (satır 7) 1 satırlık işaret.
// LINE_H 9 olduğundan işaretler satır aralığındaki 2 boş satıra düşer; yerleşim değişmez.
// Glif dizisi 9 satır = [üst işaret, gövde x7, alt işaret]. Gerçek glif varsa katlama (textFold) devreye girmez.
const BLANK = '.....';
const TR_MARKS = {
  'Ç': ['C', BLANK, '..#..'], 'Ş': ['S', BLANK, '..#..'], 'Ğ': ['G', '#...#', BLANK],
  'Ö': ['O', '.#.#.', BLANK], 'Ü': ['U', '.#.#.', BLANK], 'İ': ['I', '..#..', BLANK],
};
for (const [ch, [base, up, down]] of Object.entries(TR_MARKS)) G[ch] = [up, ...G[base], down];

export const GLYPH_W = 5;
export const GLYPH_H = 7;
export const ADVANCE = 6;
export const LINE_H = 9;
// Cok satirli hikaye/konusma metni: Turkce isaretler govdenin 1 satir ustunde/altinda (satir -1 ve 7).
// Alt isaret govde+7, sonraki satirin ust isareti govde+pitch-1: arada en az 1 bos satir icin pitch >= 10;
// golge (sag-alt, +1) varsa alt isaretin golgesi de bosluga girer: pitch >= 11.
export const TEXT_PITCH = 10;
export const TEXT_PITCH_SHADOW = 11;

const CHARS = Object.keys(G);
const INDEX = new Map(CHARS.map((c, i) => [c, i]));
const atlases = new Map();

function atlas(color) {
  let a = atlases.get(color);
  if (a) return a;
  a = document.createElement('canvas');
  a.width = CHARS.length * ADVANCE;
  a.height = GLYPH_H + 2; // üst/alt işaret satırları
  const g = a.getContext('2d');
  g.fillStyle = color;
  CHARS.forEach((ch, i) => {
    const rows = G[ch];
    const oy = rows.length === GLYPH_H ? 1 : 0;
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < GLYPH_W; x++) if (row[x] === '#') g.fillRect(i * ADVANCE + x, y + oy, 1, 1);
    }
  });
  atlases.set(color, a);
  return a;
}

function norm(ch) {
  if (INDEX.has(ch)) return ch; // glif varsa o kazanir
  const up = ch.toUpperCase(); // ç->Ç, ı->I ...
  if (INDEX.has(up)) return up;
  const f = foldChar(up); // glifi olmayan Turkce harf -> ASCII
  return INDEX.has(f) ? f : '?';
}

function lineWidth(line, scale) {
  return Math.max(0, line.length * ADVANCE - 1) * scale;
}

export const PixelFont = {
  measure(text, scale = 1, lineH = LINE_H) {
    const lines = String(text).split('\n');
    let w = 0;
    for (const l of lines) w = Math.max(w, lineWidth(l, scale));
    return { w, h: (lines.length * lineH - (lineH - GLYPH_H)) * scale };
  },

  _raw(r, text, x, y, color, align, scale, lineH = LINE_H) {
    const img = atlas(color);
    const ctx = r.ctx;
    const lines = String(text).split('\n');
    let cy = Math.round(y);
    for (const line of lines) {
      const lw = lineWidth(line, scale);
      let cx = Math.round(x);
      if (align === 'center') cx = Math.round(x - lw / 2);
      else if (align === 'right') cx = Math.round(x - lw);
      for (const raw of line) {
        if (raw !== ' ') {
          const i = INDEX.get(norm(raw));
          ctx.drawImage(img, i * ADVANCE, 0, GLYPH_W, GLYPH_H + 2, cx, cy - scale, GLYPH_W * scale, (GLYPH_H + 2) * scale);
        }
        cx += ADVANCE * scale;
      }
      cy += lineH * scale;
    }
  },

  /**
   * @param {import('../gfx/Renderer.js').Renderer} r
   * @param {object} [opt]
   * @param {'left'|'center'|'right'} [opt.align]
   * @param {string} [opt.shadow]   sağ-alt gölge rengi
   * @param {string} [opt.outline]  4 yönlü dış hat rengi
   * @param {number} [opt.scale]
   * @param {number} [opt.lineH]   satir araligi (varsayilan LINE_H)
   */
  draw(r, text, x, y, color, opt = {}) {
    const { align = 'left', shadow = null, outline = null, scale = 1, lineH = LINE_H } = opt;
    if (outline) {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        this._raw(r, text, x + dx * scale, y + dy * scale, outline, align, scale, lineH);
      }
    }
    if (shadow) this._raw(r, text, x + scale, y + scale, shadow, align, scale, lineH);
    this._raw(r, text, x, y, color, align, scale, lineH);
  },
};

/** Karakterin gerçek glifi var mı (katlama gerekmez)? Test/teşhis için. */
export function hasGlyph(ch) {
  return INDEX.has(ch);
}
