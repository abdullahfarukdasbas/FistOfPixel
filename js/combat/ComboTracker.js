// Kombo sayacı: vuruşlar COMBO_TIMEOUT içinde devam ettikçe artar.
// Çarpan: her COMBO_STEP vuruşta +0.1 (en fazla COMBO_MAX_MULT).
// Kombo bitince 'combo:end' olayı (sayı ve en iyi skor ile) yayınlanır.

import { CONFIG } from '../config.js';
import { bus } from '../core/EventBus.js';

const C = CONFIG.COMBAT;

export class ComboTracker {
  constructor() {
    this.count = 0;
    this.timer = 0;
    this.best = 0;
    this.totalDamage = 0;
    this.pulse = 0;        // HUD "zıplama" efekti için (vuruşta 1 → 0)
  }

  get active() {
    return this.count > 0;
  }

  get multiplier() {
    return Math.min(C.COMBO_MAX_MULT, 1 + Math.floor(this.count / C.COMBO_STEP) * 0.1);
  }

  /** Kalan süre oranı 0..1 (HUD çubuğu için). */
  get timeRatio() {
    return this.count > 0 ? this.timer / C.COMBO_TIMEOUT : 0;
  }

  hit(damage = 0) {
    this.count++;
    this.timer = C.COMBO_TIMEOUT;
    this.totalDamage += damage;
    this.pulse = 1;
    if (this.count > this.best) this.best = this.count;
    bus.emit('combo:hit', { count: this.count, multiplier: this.multiplier });
  }

  /** Oyuncu hasar alınca kombo kırılır. */
  break() {
    if (this.count > 0) this._end();
  }

  update(dt) {
    if (this.pulse > 0) this.pulse = Math.max(0, this.pulse - dt * 6);
    if (this.count <= 0) return;
    this.timer -= dt;
    if (this.timer <= 0) this._end();
  }

  _end() {
    bus.emit('combo:end', { count: this.count, damage: this.totalDamage, best: this.best });
    this.count = 0;
    this.timer = 0;
    this.totalDamage = 0;
  }
}
