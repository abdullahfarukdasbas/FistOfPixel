// Uçuşan hasar sayıları: vuruş noktasından fırlayıp yükselir, yavaşlar ve yanıp sönerek kaybolur.
//   normal  → beyaz, 1×
//   ağır    → sarı, 2× (giriş anında kısa "pop")
//   kritik  → kırmızı, 2× + "!" yerine hafif titreme

import { Pool } from '../core/Pool.js';
import { rng } from '../core/MathUtil.js';

class DamageNumber {
  reset(x, y, value, style) {
    this.x = x + rng.range(-3, 3);
    this.y = y;
    this.vx = rng.range(-20, 20);
    this.vy = style === 'white' ? -70 : -95;
    this.value = Math.max(0, Math.round(value));
    this.style = style;
    this.scale = style === 'white' ? 1 : 2;
    this.life = this.max = style === 'white' ? 0.6 : 0.85;
    this.digits = String(this.value).split('').map(Number);
  }
}

export class DamageNumbers {
  /** @param {import('../gfx/SpriteFactory.js').SpriteBank} bank */
  constructor(bank) {
    this.bank = bank;
    this.pool = new Pool(() => new DamageNumber(), (n, x, y, v, s) => n.reset(x, y, v, s), 32, 64);
  }

  /**
   * @param {object} [opt]
   * @param {boolean} [opt.heavy]
   * @param {boolean} [opt.crit]
   */
  spawn(x, y, value, opt = {}) {
    const style = opt.crit ? 'red' : opt.heavy ? 'yellow' : 'white';
    return this.pool.spawn(x, y, value, style);
  }

  clear() {
    this.pool.releaseAll();
  }

  update(dt) {
    this.pool.update((n) => {
      n.life -= dt;
      if (n.life <= 0) return false;
      n.vy += 140 * dt;           // yerçekimi benzeri yavaşlama
      if (n.vy > 10) n.vy = 10;   // tepeden sonra neredeyse asılı kalır
      n.x += n.vx * dt;
      n.y += n.vy * dt;
      n.vx *= 0.92;
      return true;
    });
  }

  render(r) {
    const ctx = r.ctx;
    this.pool.forEach((n) => {
      const t = n.life / n.max;
      // Son %30'da yanıp sönme
      if (t < 0.3 && Math.floor(n.life * 24) % 2 === 0) return;
      // Pop: ilk 0.08 sn'de bir kademe büyük
      const age = n.max - n.life;
      const scale = n.scale + (n.scale > 1 && age < 0.08 ? 1 : 0);
      const dw = 5 * scale;  // rakam adımı (6px sprite, 1px üst üste binme)
      const totalW = n.digits.length * dw + scale;
      let x = r.snap(n.x - totalW / 2);
      let y = r.snap(n.y - 4 * scale);
      if (n.style === 'red') x += Math.round(rng.range(-1, 1)) * (t > 0.6 ? 1 : 0);
      for (const d of n.digits) {
        const s = this.bank.get(`num_${n.style}_${d}`);
        ctx.drawImage(s.img, x, y, s.w * scale, s.h * scale);
        x += dw;
      }
    });
  }
}
