// Bombacı (Paket C): orta mesafeden yay çizerek el bombası atar.
// Bomba düştüğü zeminde 0,8 sn yanıp sönerek kırmızı alan uyarısı (telegraph) verir,
// ardından alan hasarıyla patlar. Bombacı ölse bile havadaki / yerdeki bombası
// uyarısını tamamlayıp adil biçimde patlar.

import { EnemyBase, makeAnims } from './EnemyBase.js';
import { AttackInstance } from '../../combat/Hitbox.js';
import { bus } from '../../core/EventBus.js';
import { clamp } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';
import { PAL } from '../../gfx/Palette.js';
import { isSolid, isOneWay } from '../../world/Tiles.js';

const C = CONFIG.COMBAT;
const TS = CONFIG.PHYSICS.TILE;

const WINDUP_TIME = 0.48;
const RECOVER_TIME = 0.45;
const MIN_RANGE = 68;
const MAX_RANGE = 175;
const BOMB_GRAVITY = 520;
const FUSE_TIME = 0.8;
const BLAST_W = 46;
const BLAST_H = 34;

const BOMB_BLAST = {
  name: 'bombBlast', damage: 13, box: { fx: 0, fy: 0, w: BLAST_W, h: BLAST_H },
  active: [0, 0.12], total: 0.12,
  knockX: 205, knockY: 220, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.35,
  heavy: true, breaksGuard: true, radial: true,
};

class ThrownBomb {
  constructor(owner, x, y, vx, vy) {
    this.owner = owner;
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.vx = vx;
    this.vy = vy;
    this.state = 'air';    // air → fuse (0.8s uyarı) → blast → done
    this.timer = 3.5;
    this.tickTimer = 0;
    this.source = null;
    this.done = false;
  }

  _groundAt(level, x, prevY, curY) {
    const col = Math.floor(x / TS);
    const r = Math.floor(curY / TS);
    const t = level.get(col, r);
    const tileTop = r * TS;
    if (isSolid(t)) return tileTop;
    if (isOneWay(t) && this.vy >= 0 && prevY <= tileTop + 2 && curY >= tileTop) return tileTop;
    for (const p of level.platforms) {
      if (p.solid === false) continue;
      if (x >= p.x && x <= p.x + p.w && this.vy >= 0 && prevY <= p.y + 3 && curY >= p.y) return p.y;
    }
    return null;
  }

  update(dt, world) {
    this.prevX = this.x;
    this.prevY = this.y;
    if (this.state === 'air') {
      this.timer -= dt;
      this.vy = Math.min(380, this.vy + BOMB_GRAVITY * dt);
      const nx = this.x + this.vx * dt;
      if (world.physics.solidAtPixel(nx, this.y - 3)) {
        this.vx = -this.vx * 0.45;
      } else {
        this.x = nx;
      }
      const ny = this.y + this.vy * dt;
      const gy = this._groundAt(world.level, this.x, this.y, ny);
      if (gy !== null && this.vy >= 0) {
        this.y = gy;
        this.vx = 0;
        this.vy = 0;
        this.state = 'fuse';
        this.timer = FUSE_TIME;
        this.tickTimer = 0;
        bus.emit('bomb:land', { x: this.x, y: this.y });
      } else {
        this.y = ny;
        if (this.timer <= 0 || this.y > world.level.pixelH + 32) this.done = true;
      }
      return;
    }
    if (this.state === 'fuse') {
      this.timer -= dt;
      this.tickTimer -= dt;
      if (this.tickTimer <= 0) {
        this.tickTimer = this.timer < 0.3 ? 0.1 : 0.2;
        bus.emit('bomb:tick', { x: this.x, y: this.y });
      }
      if (this.timer <= 0) {
        this.state = 'blast';
        this.timer = 0.1;
        this.source = new AttackInstance(this.owner, BOMB_BLAST, 'enemy');
        this.source.box = { x: this.x - BLAST_W / 2, y: this.y - BLAST_H + 4, w: BLAST_W, h: BLAST_H };
        this.source.originX = this.x;
        bus.emit('bomb:explode', { x: this.x, y: this.y });
      }
      return;
    }
    if (this.state === 'blast') {
      this.timer -= dt;
      if (this.timer <= 0) {
        if (this.source) this.source.alive = false;
        this.done = true;
      }
    }
  }

  render(r, alpha, time, bank) {
    if (this.state === 'blast' || this.done) return;
    const x = Math.round(this.prevX + (this.x - this.prevX) * alpha);
    const y = Math.round(this.prevY + (this.y - this.prevY) * alpha);
    if (this.state === 'fuse') {
      const urg = 1 - Math.max(0, this.timer / FUSE_TIME);
      const blink = Math.floor(time * (12 + urg * 16)) % 2 === 0;
      const hw = Math.round(BLAST_W / 2);
      // Zemin patlama yarıçapı uyarısı
      r.setAlpha(blink ? 0.55 : 0.22);
      r.rect(x - hw, y - 2, BLAST_W, 3, blink ? '#ff2a4a' : PAL.yellow);
      r.rect(x - hw, y - 7, 2, 7, '#ff2a4a');
      r.rect(x + hw - 2, y - 7, 2, 7, '#ff2a4a');
      r.setAlpha(0.18 + urg * 0.2);
      r.circle(x, y - 6, Math.round(8 + urg * 12), '#ff3a2a');
      r.setAlpha(1);
      const spr = bank.get('proj_bomb');
      r.sprite(spr.get(false, blink), x - spr.w / 2, y - spr.h + 1);
      // Fitil kıvılcımı
      r.rect(x + 1, y - spr.h - 1, 2, 2, blink ? PAL.white : PAL.yellow);
      return;
    }
    const spr = bank.get('proj_bomb');
    r.sprite(spr.img, x - spr.w / 2, y - spr.h / 2);
    // Uçuş kıvılcım izi
    r.pixel(x - Math.sign(this.vx || 1) * 4, y - 4, PAL.yellow);
  }
}

const STATES = {
  position: {
    enter(e) {
      e.anim.play('idle');
    },
    update(e, dt) {
      if (!e.aggro) {
        e.brake(dt);
        e.anim.play('idle');
        return;
      }
      e.face();
      if (e.navigate(dt)) return;
      if (!e.onGround) return;
      if (e.onOtherLevel) {
        if (e.dist > 44) {
          e.walkToward(dt, e.cfg.speed);
          e.anim.play('walk');
        } else {
          e.brake(dt);
          e.anim.play('idle');
        }
        return;
      }
      const d = e.dist;
      const cornered = (e.hitWall !== 0 && Math.sign(e.hitWall) === -Math.sign(e.dx)) || e.clamped === -Math.sign(e.dx);
      if (d < MIN_RANGE && !cornered) {
        e.walkAway(dt, e.cfg.speed);
        e.anim.play('walk');
      } else if (d > MAX_RANGE) {
        e.walkToward(dt, e.cfg.speed);
        e.anim.play('walk');
      } else {
        e.brake(dt);
        e.anim.play('idle');
      }
      if (e.cooldown <= 0 && d < MAX_RANGE + 35 && Math.abs(e.dy) < 76 && e.onGround && e.player.alive && e.tryTakeToken()) {
        e.sm.change('windup');
      }
    },
  },

  windup: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = WINDUP_TIME;
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= WINDUP_TIME) e.sm.change('throwBomb');
    },
  },

  throwBomb: {
    enter(e) {
      e.face();
      e.anim.play('attack', true);
      const sx = e.cx + e.facing * 8;
      const sy = e.y + 8;
      const tx = clamp(e.player ? e.player.cx - sx : e.facing * 100, -175, 175);
      const ty = e.player ? clamp(e.player.bottom - sy, -48, 80) : 18;
      const flight = clamp(Math.abs(tx) / 155, 0.48, 0.95);
      const vx = tx / flight;
      const vy = (ty - 0.5 * BOMB_GRAVITY * flight * flight) / flight;
      e.bombs.push(new ThrownBomb(e, sx, sy, vx, vy));
      bus.emit('bomb:throw', { enemy: e, x: sx, y: sy, facing: e.facing });
    },
    update(e, dt) {
      e.brake(dt, 500);
      if (e.sm.time >= RECOVER_TIME) {
        e.endAttack(2.0, 2.8);
        e.sm.change('position');
      }
    },
  },
};

export class Bomber extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'bomber', w: 11, h: 26, hp: 36, speed: 44, sprite: 'bomber', anims: makeAnims(),
      gold: [5, 8], healChance: 0.14, ammoChance: 0.3, knockMult: 1.0, stunMult: 1.0, aggroRange: 250,
    }, bank, STATES, 'position');
    this.bombs = [];
  }

  hasPendingFx() {
    return this.bombs.length > 0;
  }

  clearBombs() {
    for (const b of this.bombs) if (b.source) b.source.alive = false;
    this.bombs.length = 0;
    this.extraSources.length = 0;
  }

  update(dt, world) {
    this.extraSources.length = 0;
    for (const b of this.bombs) {
      b.update(dt, world);
      if (b.source && b.source.alive && b.source.box) this.extraSources.push(b.source);
    }
    this.bombs = this.bombs.filter((b) => !b.done);
    super.update(dt, world);
  }

  renderRockets(r, alpha, time) {
    for (const b of this.bombs) b.render(r, alpha, time, this.bank);
  }
}
