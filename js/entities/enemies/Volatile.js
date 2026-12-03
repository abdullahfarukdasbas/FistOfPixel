// Patlayan düşman: sırtında canisterlar taşıyan çılgın bomba taşıyıcısı.
// Canlıyken oyuncuya koşar, yakında kendini sallar (0,4 sn uyarı) ve küçük bir toslama vurur.
// Ölünce gövdesi yanıp sönerek 0,7 sn geri sayar ve PATLAR: yarıçaptaki oyuncuya VE diğer düşmanlara
// hasar verir. Patlamayla ölen düşmanlar "ortam KO" sayılır (enemy:envko → CONFIG.SCORE.ENV_KO).
// Zincirleme: patlamada ölen başka Patlayan da kendi geri sayımını başlatır.

import { EnemyBase, makeAnims } from './EnemyBase.js';
import { AttackInstance } from '../../combat/Hitbox.js';
import { bus } from '../../core/EventBus.js';
import { aabbOverlap } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';
import { PAL, ENEMY_PAL } from '../../gfx/Palette.js';

const C = CONFIG.COMBAT;
const X = CONFIG.ENEMIES_EXTRA.VOLATILE;
const BLAST_TIME = 0.1;

const BUMP = {
  name: 'volatileBump', damage: X.BUMP_DAMAGE, box: { fx: 2, fy: 7, w: 14, h: 12 },
  active: [0.02, 0.12], total: 0.3,
  knockX: 100, knockY: 140, stun: 0.25, hitstop: C.HITSTOP_LIGHT, shake: 0.15, heavy: false,
};

const BLAST = {
  name: 'volatileBlast', damage: X.BLAST_DMG_PLAYER, box: { fx: 0, fy: 0, w: X.BLAST_RADIUS * 2, h: X.BLAST_RADIUS * 1.6 },
  active: [0, BLAST_TIME], total: BLAST_TIME,
  knockX: 210, knockY: 260, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.5, heavy: true, breaksGuard: true, radial: true,
};

const STATES = {
  chase: {
    enter(e) {
      e.anim.play('walk');
    },
    update(e, dt) {
      if (!e.aggro) {
        e.anim.play('idle');
        e.brake(dt);
        return;
      }
      e.face();
      if (e.navigate(dt)) return;
      if (!e.onGround) {
        e.walkToward(dt, e.cfg.speed, 300);
        return;
      }
      if (e.dist > X.REACH) {
        e.walkToward(dt, e.cfg.speed, 900);
        e.anim.play('walk');
      } else {
        e.brake(dt);
        e.anim.play('idle');
        if (e.cooldown <= 0 && Math.abs(e.dy) < 22 && e.player.alive && e.tryTakeToken()) e.sm.change('shake');
      }
    },
  },

  // Kendini sallar (uyarı): gövde titrer
  shake: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = X.SHAKE_WINDUP;
    },
    update(e, dt) {
      e.brake(dt);
      e.shakeOffset = Math.floor(e.sm.time * 40) % 2 ? 1 : -1;
      if (e.sm.time >= X.SHAKE_WINDUP) e.sm.change('bump');
    },
    exit(e) {
      e.shakeOffset = 0;
    },
  },

  bump: {
    enter(e) {
      e.startAttack(BUMP);
      e.vx = e.facing * 110;
      e.anim.play('attack', true);
    },
    update(e, dt) {
      e.brake(dt, 500);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= BUMP.total) {
        e.endAttack(X.COOLDOWN[0], X.COOLDOWN[1]);
        e.sm.change('chase');
      }
    },
  },
};

export class Volatile extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'volatile', w: X.W, h: X.H, hp: X.HP, speed: X.SPEED, sprite: 'volatile', anims: makeAnims(),
      gold: [3, 6], healChance: 0.1, ammoChance: 0.12, knockMult: 1.2, stunMult: 1, aggroRange: 230,
    }, bank, STATES, 'chase');
    this.shakeOffset = 0;
    this.fuse = 0;            // >0: ölüm geri sayımı sürüyor
    this.tick = 0;
    this.exploded = false;
    this.blastTime = 0;
    this.blastSrc = null;
  }

  /** Ölüm: loot/puan hemen verilir; patlama geri sayımı başlar. */
  die(hit) {
    const wasAlive = this.alive;
    super.die(hit);
    if (wasAlive && !this.exploded) {
      this.vx *= 0.3;     // gövde uzağa fırlamaz: patlama ölüm noktasının yakınında olur
      this.vy = -120;
      this.fuse = X.FUSE;
      this.tick = 0;
    }
  }

  hasPendingFx() {
    return this.fuse > 0 || this.blastTime > 0;
  }

  update(dt, world) {
    this.extraSources.length = 0;
    super.update(dt, world);
    if (!this.alive && this.fuse > 0) this._tickFuse(dt, world);
    if (this.blastTime > 0) {
      this.blastTime -= dt;
      if (this.blastTime > 0 && this.blastSrc) {
        this.extraSources.push(this.blastSrc);
      } else {
        if (this.blastSrc) this.blastSrc.alive = false;
        this.blastSrc = null;
        this.removed = true;
      }
    }
  }

  _tickFuse(dt, world) {
    if (this.y > world.level.pixelH) {
      // Çukura düştü: patlamadan yok olur
      this.fuse = 0;
      this.removed = true;
      return;
    }
    this.fuse -= dt;
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = this.fuse < 0.3 ? 0.07 : 0.14;
      bus.emit('enemy:blastTick', { enemy: this, x: this.cx, y: this.cy });
    }
    if (this.fuse <= 0) this._detonate(world);
  }

  _detonate(world) {
    this.fuse = 0;
    this.exploded = true;
    this.corpseGone = true;
    const R = X.BLAST_RADIUS;
    const x = this.cx;
    const y = this.cy;
    const box = { x: x - R, y: y - R * 0.9, w: R * 2, h: R * 1.6 };

    // Oyuncu: normal saldırı kaynağı (CombatSystem, zorluk hasar çarpanı dahil)
    const src = new AttackInstance(this, BLAST, 'enemy');
    src.box = box;
    src.originX = x;
    this.blastSrc = src;
    this.blastTime = BLAST_TIME;
    this.extraSources.push(src);

    // Diğer düşmanlar: doğrudan hasar; patlamayla ölenler ortam KO sayılır
    for (const m of world.enemies) {
      if (m === this || !m.alive || m.isBossClass || m.cfg.isBoss || !m.canBeHit()) continue;
      const hb = m.hurtbox();
      if (!hb || !aabbOverlap(box, hb)) continue;
      const dir = m.cx >= x ? 1 : -1;
      const hit = {
        source: { team: 'enemy', owner: this, isProjectile: false, originX: x }, attacker: this, target: m, def: BLAST,
        damage: X.BLAST_DMG_ENEMY, baseDamage: X.BLAST_DMG_ENEMY, crit: false, dir,
        knockX: BLAST.knockX * dir, knockY: BLAST.knockY, stun: BLAST.stun, hitstop: BLAST.hitstop, shake: BLAST.shake,
        heavy: true, finisher: false, launcher: true, breaksGuard: true, fromBehind: false, blocked: false,
        x: m.cx, y: m.cy,
      };
      if (m.receiveHit(hit)) {
        bus.emit('combat:hit', hit);
        if (!m.alive) bus.emit('enemy:envko', { enemy: m, kind: 'blast', x: m.cx, y: m.cy });
      }
    }
    bus.emit('enemy:blast', { enemy: this, x, y, radius: R });
  }

  render(r, alpha) {
    if (!(this.fuse > 0) || this.corpseGone) {
      const ox = this.shakeOffset;
      if (ox) this.prevX += ox, this.x += ox;
      super.render(r, alpha);
      if (ox) this.prevX -= ox, this.x -= ox;
      return;
    }
    // Geri sayım: gövde kırmızı/beyaz yanıp söner, patlama yarıçapı yerde uyarılır, parıltı büyür
    const E = ENEMY_PAL.volatile;
    const urg = 1 - this.fuse / X.FUSE;
    const blink = Math.floor(this.fuse * (12 + urg * 18)) % 2 === 0;
    const spr = this.bank.get(`${this.spritePrefix()}_${this.anim.frame}`);
    const flip = this.facing < 0;
    const ix = this.ix(alpha);
    const iy = this.iy(alpha);
    const cx = Math.round(ix + this.w / 2);
    const cy = Math.round(iy + this.h / 2);
    const R = X.BLAST_RADIUS;
    r.setAlpha(0.14 + urg * 0.22);
    r.circle(cx, cy, Math.round(6 + urg * (R - 6)), blink ? E.glow : E.blastRing);
    r.setAlpha(blink ? 0.6 : 0.25);
    const gy = Math.round(iy + this.h);
    r.rect(cx - R, gy - 2, R * 2, 3, blink ? E.fuse : E.glowLight);
    r.rect(cx - R, gy - 7, 2, 7, E.fuse);
    r.rect(cx + R - 2, gy - 7, 2, 7, E.fuse);
    r.setAlpha(1);
    const x = ix + this.w / 2 - (flip ? spr.w - spr.ox : spr.ox);
    const y = iy + this.h - (spr.oy + 1);
    r.sprite(spr.get(flip, blink), x, y);
    r.rect(cx - 1, Math.round(iy - 2), 3, 3, blink ? PAL.white : E.fuse);   // fitil kıvılcımı
  }
}
