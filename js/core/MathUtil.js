// Matematik ve çarpışma yardımcıları — saf fonksiyonlar, durum tutmaz.

export const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

export const lerp = (a, b, t) => a + (b - a) * t;

export const invLerp = (a, b, v) => (a === b ? 0 : (v - a) / (b - a));

export const remap = (v, a1, b1, a2, b2) => lerp(a2, b2, invLerp(a1, b1, v));

/** Kare hızından bağımsız üstel yaklaşım: `rate` 1/sn cinsinden. */
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));

/** `current` değerini `target`a en fazla `maxDelta` kadar yaklaştırır. */
export const approach = (current, target, maxDelta) => {
  if (current < target) return Math.min(current + maxDelta, target);
  if (current > target) return Math.max(current - maxDelta, target);
  return target;
};

export const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);

export const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

export const distSq = (x1, y1, x2, y2) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  return dx * dx + dy * dy;
};

export const angleTo = (x1, y1, x2, y2) => Math.atan2(y2 - y1, x2 - x1);

export const DEG = Math.PI / 180;

// ---------- AABB ----------
// Kutular {x, y, w, h} biçimindedir; (x, y) sol-üst köşedir.

export const aabbOverlap = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export const aabbOverlapRaw = (ax, ay, aw, ah, bx, by, bw, bh) =>
  ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

export const pointInRect = (px, py, r) =>
  px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;

/** İki kutunun kesişim alanı (çakışma yoksa null). */
export const aabbIntersection = (a, b) => {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const r = Math.min(a.x + a.w, b.x + b.w);
  const btm = Math.min(a.y + a.h, b.y + b.h);
  if (r <= x || btm <= y) return null;
  return { x, y, w: r - x, h: btm - y };
};

/** a'yı b'den çıkarmak için minimum öteleme vektörü (çakışma yoksa null). */
export const aabbMTV = (a, b) => {
  const dx1 = b.x + b.w - a.x;
  const dx2 = a.x + a.w - b.x;
  const dy1 = b.y + b.h - a.y;
  const dy2 = a.y + a.h - b.y;
  if (dx1 <= 0 || dx2 <= 0 || dy1 <= 0 || dy2 <= 0) return null;
  const mx = dx1 < dx2 ? dx1 : -dx2;
  const my = dy1 < dy2 ? dy1 : -dy2;
  return Math.abs(mx) < Math.abs(my) ? { x: mx, y: 0 } : { x: 0, y: my };
};

// ---------- Easing ----------

export const Ease = Object.freeze({
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => t * (2 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inCubic: (t) => t * t * t,
  outBack: (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  },
  outElastic: (t) => {
    if (t === 0 || t === 1) return t;
    return Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  },
  outBounce: (t) => {
    const n1 = 7.5625;
    const d1 = 2.75;
    if (t < 1 / d1) return n1 * t * t;
    if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
    if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
    return n1 * (t -= 2.625 / d1) * t + 0.984375;
  },
});

// ---------- Seed'li RNG (mulberry32) ----------
// Prosedürel üretimin (paralaks, loot) tekrarlanabilir olması için.

export class RNG {
  constructor(seed = 1) {
    this.seed(seed);
  }

  seed(s) {
    this._s = (s >>> 0) || 1;
    return this;
  }

  /** [0, 1) */
  next() {
    let t = (this._s += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** [min, max) ondalık */
  range(min, max) {
    return min + (max - min) * this.next();
  }

  /** [min, max] tam sayı */
  int(min, max) {
    return Math.floor(min + (max - min + 1) * this.next());
  }

  chance(p) {
    return this.next() < p;
  }

  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }

  /** Ağırlıklı seçim: [{ value, weight }] */
  weighted(entries) {
    let total = 0;
    for (const e of entries) total += e.weight;
    let r = this.next() * total;
    for (const e of entries) {
      r -= e.weight;
      if (r <= 0) return e.value;
    }
    return entries[entries.length - 1].value;
  }

  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

/** Genel amaçlı (görsel efekt) RNG — sonuçların tekrarlanması gerekmeyen yerler için. */
export const rng = new RNG((Date.now() ^ 0x9e3779b9) >>> 0);
