// Kırılabilir çatlak duvar (FAZ 4 gizli odaları).
// Haritada T.CRACKED tile'larından oluşan dikdörtgeni kaplar; tile'lar katı olduğu için
// fiziksel engeldir. Oyuncu vurdukça titrer + beyaz parlar; canı bitince tile'lar EMPTY
// yapılır, sahne ilgili chunk'ı yeniden çizer ve 'wall:break' olayı yayınlanır.

import { CONFIG } from '../config.js';
import { Entity } from './Entity.js';
import { bus } from '../core/EventBus.js';
import { T } from '../world/Tiles.js';
import { PAL } from '../gfx/Palette.js';

const TS = CONFIG.PHYSICS.TILE;

export class BreakableWall extends Entity {
  /**
   * @param {object} def  { tx, ty, tw, th, hp? } — tile koordinatı
   * @param {import('../world/Level.js').Level} level
   */
  constructor(def, level) {
    super(def.tx * TS, def.ty * TS, def.tw * TS, def.th * TS);
    this.def = def;
    this.level = level;
    this.team = 'prop';
    this.maxHp = def.hp ?? 36;
    this.hp = this.maxHp;
    this.shakeTimer = 0;
    this.broken = false;
  }

  canBeHit() {
    return !this.broken;
  }

  receiveHit(hit) {
    if (this.broken) return false;
    // F1 güçlendirilmiş duvar: yalnızca Hücum Yumruğu ve ULTI kırar (Yetenek Ağacı'na bağlı kristaller)
    if (this.def.reinforced) {
      const name = hit.def && hit.def.name;
      if (name !== 'dashpunch' && name !== 'ulti') {
        this.shakeTimer = 0.12;
        bus.emit('wall:deny', { wall: this, x: hit.x, y: hit.y });
        return true;
      }
      this.hp = 0;
    }
    this.hp -= hit.damage;
    this.flashTimer = 0.08;
    this.shakeTimer = 0.2;
    if (this.hp <= 0) this._break();
    else bus.emit('wall:hit', { wall: this, x: hit.x, y: hit.y });
    return true;
  }

  _break() {
    this.broken = true;
    this.alive = false;
    const d = this.def;
    const tiles = [];
    for (let y = d.ty; y < d.ty + d.th; y++) {
      for (let x = d.tx; x < d.tx + d.tw; x++) {
        if (this.level.get(x, y) === T.CRACKED) {
          this.level.set(x, y, T.EMPTY);
          tiles.push({ tx: x, ty: y });
        }
      }
    }
    bus.emit('wall:break', { wall: this, tiles, x: this.cx, y: this.cy });
  }

  update(dt) {
    this.tickTimers(dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
  }

  /** Tile'lar chunk'ta çizili; burada yalnızca vuruş parlaması ve çatlak titremesi. */
  render(r) {
    if (this.broken) return;
    if (this.def.reinforced) this._renderPlate(r);
    if (this.flashTimer > 0) {
      r.setAlpha(0.6);
      r.rect(this.x, this.y, this.w, this.h, '#f4f0ff');
      r.setAlpha(1);
    }
    if (this.shakeTimer > 0) {
      const o = Math.floor(this.shakeTimer * 60) % 2 ? 1 : -1;
      r.rect(this.x + (o > 0 ? this.w : -1), this.y + 2, 1, this.h - 4, 'rgba(20,12,28,0.5)');
    }
    // Hasar ilerledikçe kırık parçalar
    const dmg = 1 - this.hp / this.maxHp;
    if (dmg > 0.3) {
      r.rect(this.x + 3, this.y + this.h * 0.3, 4, 3, '#140c1c');
      r.rect(this.x + this.w - 6, this.y + this.h * 0.65, 3, 4, '#140c1c');
    }
    if (dmg > 0.65) {
      r.rect(this.x + this.w / 2 - 2, this.y + this.h * 0.45, 5, 4, '#140c1c');
      r.rect(this.x + 2, this.y + this.h - 8, 3, 3, '#140c1c');
    }
  }

  /** Güçlendirilmiş duvar: perçinli çelik plaka + sarı-siyah uyarı şeridi + yumruk simgesi. */
  _renderPlate(r) {
    const { x, y, w, h } = this;
    r.rect(x, y, w, h, PAL.reinforcedDark);
    r.rect(x + 1, y + 1, w - 2, h - 2, PAL.reinforced);
    r.rect(x + 1, y + 1, w - 2, 1, PAL.reinforcedLight);
    for (let py = y + 4; py < y + h - 2; py += 8) {
      r.rect(x + 2, py, 2, 2, PAL.reinforcedLight);
      r.rect(x + w - 4, py, 2, 2, PAL.reinforcedLight);
    }
    for (let sx = x + 1; sx < x + w - 1; sx += 4) {
      r.rect(sx, y + h - 4, 2, 3, PAL.gateStripe);
      r.rect(sx + 2, y + h - 4, 2, 3, PAL.outline);
    }
    const cx = Math.round(x + w / 2);
    const cy = Math.round(y + h / 2) - 3;
    r.rect(cx - 3, cy - 2, 6, 5, PAL.reinforcedDark);
    r.rect(cx - 2, cy - 3, 4, 1, PAL.reinforcedDark);
    r.rect(cx + 3, cy - 1, 2, 2, PAL.reinforcedDark);
  }

  drawDebug(r) {
    if (!this.broken) r.strokeRect(this.x, this.y, this.w, this.h, '#feae34');
  }
}
