// Eğitim mankeni / kum torbası.
// - Vurulunca ezilir ve geri itilir, aparkat/fırlatıcılarla havaya savrulur (havada
//   tekrar vurulabilir = juggle), yere düşünce bir kez seker.
// - Canı bitince toz bulutuyla yok olur, kısa süre sonra başlangıç noktasında yenilenir.
// - Boştayken yavaşça kendi yerine geri kayar (sürekli antrenman için).
// - Kombo sayacını artırır (comboable).

import { Entity } from './Entity.js';
import { bus } from '../core/EventBus.js';

const MAX_HP = 160;
const RESPAWN_TIME = 1.4;

export class TrainingDummy extends Entity {
  constructor(x, y, bank) {
    // x: merkez, y: zemin
    super(x - 7, y - 24, 14, 24);
    this.bank = bank;
    this.home = { x: this.x, y: this.y };
    this.team = 'dummy';
    this.comboable = true;
    this.facing = -1;
    this.maxHp = MAX_HP;
    this.hp = MAX_HP;
    this.stun = 0;
    this.airborne = false;
    this.spin = 0;
    this.squash = 0;
    this.idleTime = 0;
    this.respawnTimer = 0;
    this.bounced = false;
  }

  canBeHit() {
    return this.alive && this.respawnTimer <= 0;
  }

  receiveHit(hit) {
    if (!this.canBeHit()) return false;
    this.hp = Math.max(0, this.hp - hit.damage);
    this.flashTimer = 0.1;
    this.squash = 0.12;
    this.stun = Math.max(this.stun, hit.stun);
    this.idleTime = 0;

    const launched = hit.knockY > 0 || !this.onGround;
    if (launched) {
      // Havadayken her vuruş biraz yukarı tutar (juggle)
      const lift = hit.knockY > 0 ? hit.knockY : 150;
      this.vy = -Math.max(lift, this.onGround ? 0 : 150);
      this.vx = hit.knockX * 0.8;
      this.airborne = true;
      this.onGround = false;
      this.platform = null;
      this.bounced = false;
    } else {
      this.vx = hit.knockX;
    }

    if (this.hp <= 0) {
      this.alive = false;
      this.respawnTimer = RESPAWN_TIME;
      bus.emit('dummy:defeated', { dummy: this, x: this.cx, y: this.cy });
    }
    return true;
  }

  _respawn() {
    this.teleport(this.home.x, this.home.y);
    this.hp = this.maxHp;
    this.alive = true;
    this.airborne = false;
    this.spin = 0;
    this.stun = 0;
    this.onGround = false;
    bus.emit('dummy:respawn', { dummy: this, x: this.cx, y: this.cy });
  }

  update(dt, world) {
    this.savePrev();
    this.tickTimers(dt);
    if (this.squash > 0) this.squash = Math.max(0, this.squash - dt);

    if (this.respawnTimer > 0) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) this._respawn();
      return;
    }

    if (this.stun > 0) this.stun = Math.max(0, this.stun - dt);

    // Zemin sürtünmesi ve havada dönme
    if (this.onGround && !this.airborne) {
      const decel = this.stun > 0 ? 300 : 700;
      this.vx = Math.sign(this.vx) * Math.max(0, Math.abs(this.vx) - decel * dt);
      // Boşta: yerine geri kay
      if (this.stun <= 0 && Math.abs(this.vx) < 1) {
        this.idleTime += dt;
        const dx = this.home.x - this.x;
        if (this.idleTime > 1.2 && Math.abs(dx) > 1) this.vx = Math.sign(dx) * Math.min(35, Math.abs(dx) * 3);
      }
    } else {
      this.spin += (this.vx >= 0 ? 1 : -1) * 14 * dt;
    }

    const preVy = this.vy;
    this.applyGravity(dt);
    world.physics.move(this, dt, world.level.platforms, this.platform && this.onGround ? this.platform.dx : 0);

    if (this.onGround && !this.wasOnGround && this.airborne) {
      if (!this.bounced && preVy > 160) {
        // Bir kez sek
        this.vy = -preVy * 0.35;
        this.onGround = false;
        this.bounced = true;
        bus.emit('dummy:land', { x: this.cx, y: this.bottom, hard: true });
      } else {
        this.airborne = false;
        this.spin = 0;
        this.vx *= 0.4;
        bus.emit('dummy:land', { x: this.cx, y: this.bottom, hard: false });
      }
    }
    // Dünyanın altına düşerse yenilen
    if (this.y > world.level.pixelH + 40) {
      this.alive = false;
      this.respawnTimer = 0.5;
    }
  }

  render(r, alpha) {
    if (this.respawnTimer > 0) return;
    const flash = this.flashTimer > 0;
    const cx = this.ix(alpha) + this.w / 2;
    const bottom = this.iy(alpha) + this.h;
    if (this.airborne) {
      const f = ((Math.round(this.spin) % 8) + 8) % 8;
      const s = this.bank.get(`dummy_spin${f}`);
      r.sprite(s.get(false, flash), cx - s.w / 2, bottom - this.h / 2 - s.h / 2);
    } else {
      const s = this.bank.get(this.squash > 0 ? 'dummy_hit' : 'dummy_idle');
      r.sprite(s.get(false, flash), cx - s.w / 2, bottom - s.h + 1);
    }
    // Can çubuğu (vurulduktan sonra kısa süre görünür)
    if (this.hp < this.maxHp) {
      const w = 18;
      const x = Math.round(cx - w / 2);
      const y = Math.round(this.iy(alpha) - 8);
      r.rect(x - 1, y - 1, w + 2, 4, '#140c1c');
      r.rect(x, y, Math.round((this.hp / this.maxHp) * w), 2, this.hp > this.maxHp * 0.3 ? '#feae34' : '#e43b44');
    }
  }
}
