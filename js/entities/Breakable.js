// Kırılabilir objeler: sandık, fıçı, çömlek.
// Vurulunca titrer + beyaz parlar, canı yarıya inince çatlak görünür,
// kırılınca 'breakable:break' olayı yayınlar (sahne parçacık ve loot üretir).

import { Entity } from './Entity.js';
import { bus } from '../core/EventBus.js';
import { rng } from '../core/MathUtil.js';

export const BREAKABLE_DEFS = Object.freeze({
  crate: {
    sprite: 'crate', cracked: 'crate_cracked', w: 16, h: 16, hp: 20, debris: 'wood',
    loot: { coins: [3, 6], extra: [{ type: 'ammo_knife', chance: 0.35 }, { type: 'ammo_shuriken', chance: 0.3 }, { type: 'ammo_pistol', chance: 0.15 }] },
  },
  barrel: {
    sprite: 'barrel', cracked: 'barrel_cracked', w: 14, h: 16, hp: 30, debris: 'barrel',
    loot: { coins: [4, 8], extra: [{ type: 'chicken', chance: 0.35 }, { type: 'apple', chance: 0.4 }, { type: 'ammo_pistol', chance: 0.2 }, { type: 'ammo_plasma', chance: 0.08 }] },
  },
  pot: {
    sprite: 'pot', cracked: 'pot_cracked', w: 12, h: 12, hp: 8, debris: 'pot',
    loot: { coins: [1, 3], extra: [{ type: 'apple', chance: 0.3 }] },
  },
});

export class Breakable extends Entity {
  /**
   * @param {string} kind  'crate' | 'barrel' | 'pot'
   * @param {number} x     sol kenar (dünya)
   * @param {number} y     alt kenar (dünya) — objeler zemine oturur
   */
  constructor(kind, x, y, bank) {
    const def = BREAKABLE_DEFS[kind];
    super(x, y - def.h, def.w, def.h);
    this.kind = kind;
    this.def = def;
    this.bank = bank;
    this.team = 'prop';
    this.maxHp = def.hp;
    this.hp = def.hp;
    this.shakeTimer = 0;
    this.broken = false;
  }

  canBeHit() {
    return !this.broken;
  }

  receiveHit(hit) {
    if (this.broken) return false;
    this.hp -= hit.damage;
    this.flashTimer = 0.08;
    this.shakeTimer = 0.18;
    // Ağır vuruşlar objeyi hafifçe zıplatır
    if (hit.knockY > 100 && this.onGround) this.vy = -90;
    if (this.hp <= 0) {
      this.broken = true;
      this.alive = false;
      bus.emit('breakable:break', { breakable: this, x: this.cx, y: this.cy, kind: this.kind, loot: this.rollLoot() });
    } else {
      bus.emit('breakable:hit', { breakable: this, x: this.cx, y: this.cy });
    }
    return true;
  }

  /** Loot tablosunu zarla: [{ type, count }] */
  rollLoot() {
    const L = this.def.loot;
    const out = [{ type: 'coin', count: rng.int(L.coins[0], L.coins[1]) }];
    for (const e of L.extra) if (rng.chance(e.chance)) out.push({ type: e.type, count: 1 });
    return out;
  }

  update(dt, world) {
    this.savePrev();
    this.tickTimers(dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    this.vx = 0;
    this.applyGravity(dt);
    world.physics.move(this, dt, world.level.platforms, this.platform && this.onGround ? this.platform.dx : 0);
  }

  render(r, alpha) {
    const s = this.bank.get(this.hp <= this.maxHp / 2 ? this.def.cracked : this.def.sprite);
    const shake = this.shakeTimer > 0 ? (Math.floor(this.shakeTimer * 60) % 2 ? 1 : -1) : 0;
    const x = this.ix(alpha) + this.w / 2 - s.w / 2 + shake;
    const y = this.iy(alpha) + this.h - s.h + 1;
    r.sprite(s.get(false, this.flashTimer > 0), x, y);
  }
}
