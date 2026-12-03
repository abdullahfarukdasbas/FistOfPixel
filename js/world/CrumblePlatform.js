// Çöken köprü platformu (Bölüm 4).
// Tek yönlü (üstten basılan) ahşap köprü parçası. Döngü:
//   sağlam → oyuncu üstüne basınca 0,5 sn titrer → düşer (çarpışma kapanır) → 3 sn sonra
//   yerinde yeniden belirir (oyuncu o noktadaysa çıkana kadar bekler).
// MovingPlatform ile aynı arayüzü sunar (x, y, w, h, prevX, prevY, dx, dy, solid, update,
// render, drawDebug) — Physics ve oyuncu taşıma kodu ikisini aynı şekilde işler.

import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';

const SHAKE_TIME = 0.5;
const RESPAWN_TIME = 3.0;
const FALL_GRAVITY = 900;

export class CrumblePlatform {
  /**
   * @param {object} def
   * @param {number} def.x  sol kenar (dünya px)
   * @param {number} def.y  üst kenar (dünya px)
   * @param {number} def.w  genişlik (px, 16'nın katı)
   */
  constructor(def) {
    this.homeX = def.x;
    this.homeY = def.y;
    this.x = def.x;
    this.y = def.y;
    this.w = def.w;
    this.h = 6;
    this.prevX = this.x;
    this.prevY = this.y;
    this.dx = 0;
    this.dy = 0;
    this.state = 'solid';     // solid → shake → fall → gone → solid
    this.timer = 0;
    this.vy = 0;
    this.shakeX = 0;
    this.fade = 1;            // yeniden belirmede saydamlık
  }

  /** Physics yalnızca solid=true platformlarla çarpışır. */
  get solid() {
    return this.state === 'solid' || this.state === 'shake';
  }

  /**
   * @param {number} dt
   * @param {object|null} player
   */
  update(dt, player) {
    this.prevX = this.x;
    this.prevY = this.y;
    this.shakeX = 0;
    switch (this.state) {
      case 'solid':
        if (this.fade < 1) this.fade = Math.min(1, this.fade + dt * 4);
        if (player && player.onGround && player.platform === this) {
          this.state = 'shake';
          this.timer = SHAKE_TIME;
          bus.emit('bridge:shake', { x: this.x + this.w / 2, y: this.y });
        }
        break;
      case 'shake':
        this.timer -= dt;
        this.shakeX = Math.floor(this.timer * 40) % 2 ? 1 : -1;
        if (this.timer <= 0) {
          this.state = 'fall';
          this.vy = 0;
          this.timer = RESPAWN_TIME;
          bus.emit('bridge:fall', { x: this.x + this.w / 2, y: this.y });
        }
        break;
      case 'fall':
        this.vy += FALL_GRAVITY * dt;
        this.y += this.vy * dt;
        this.timer -= dt;
        if (this.y > this.homeY + 200) this.state = 'gone';
        break;
      case 'gone':
        this.timer -= dt;
        if (this.timer <= 0) {
          // Oyuncu tam bu noktadaysa onu içinden itmemek için bekle
          const blocked = player && player.x + player.w > this.homeX && player.x < this.homeX + this.w &&
            player.y + player.h > this.homeY - 2 && player.y < this.homeY + this.h;
          if (!blocked) {
            this.state = 'solid';
            this.x = this.homeX;
            this.y = this.homeY;
            this.prevY = this.y;
            this.fade = 0;
            bus.emit('bridge:respawn', { x: this.x + this.w / 2, y: this.y });
          }
        }
        break;
      default:
        break;
    }
    // Taşıma hesabı: titrerken ve dururken sıfır (oyuncu kaymaz)
    this.dx = 0;
    this.dy = 0;
  }

  render(r, alpha, bank) {
    if (this.state === 'gone') return;
    const y = r.snap(this.prevY + (this.y - this.prevY) * alpha);
    const x = this.x + this.shakeX;
    const segs = Math.max(1, Math.round(this.w / 16));
    const img = bank.get('bridge_plank').img;
    if (this.fade < 1) r.setAlpha(this.fade);
    // Halat askıları (yalnızca yerindeyken)
    if (this.state !== 'fall') {
      r.rect(this.homeX - 1, this.homeY - 2, 2, 8, PAL.rope);
      r.rect(this.homeX + this.w - 1, this.homeY - 2, 2, 8, PAL.rope);
    }
    for (let i = 0; i < segs; i++) {
      // Düşerken kalaslar hafifçe ayrışır
      const spread = this.state === 'fall' ? (i - (segs - 1) / 2) * (this.y - this.homeY) * 0.08 : 0;
      r.ctx.drawImage(img, Math.round(x + i * 16 + spread), y);
    }
    if (this.state === 'shake') {
      r.setAlpha(0.6);
      r.rect(x + 3, y + 6, this.w - 6, 1, PAL.plankDark);
    }
    r.setAlpha(1);
  }

  drawDebug(r) {
    r.strokeRect(this.homeX, this.homeY, this.w, this.h, this.solid ? '#2ce8f5' : '#ff004d');
    r.text(this.state.toUpperCase(), this.homeX + this.w / 2, this.homeY - 8, '#2ce8f5', { align: 'center' });
  }
}
