// Nişancı Muhafız: mesafe korur. Oyuncu yaklaşınca geri çekilir (duvara sıkışırsa
// olduğu yerde ateş eder), uzaklaşınca yaklaşır. Ateş etmeden önce namlu ucunda
// yanıp sönen parlak bir uyarı sinyali verir, ardından yavaş ama hasarlı bir mermi atar.

import { EnemyBase, makeAnims } from './EnemyBase.js';
import { bus } from '../../core/EventBus.js';
import { PAL } from '../../gfx/Palette.js';

const AIM_TIME = 0.85;
const RECOVER_TIME = 0.4;
const MIN_RANGE = 78;
const MAX_RANGE = 165;

export const ENEMY_BULLET = Object.freeze({
  type: 'ebullet', speed: 150, w: 6, h: 4, life: 2.8, pierce: false, gravity: 0,
  def: { name: 'ebullet', damage: 8, knockX: 120, knockY: 150, stun: 0.3, hitstop: 0.03, shake: 0.2, heavy: false },
});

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
      // Oyuncu başka bir kattaysa altına yaklaş (zıplayıp aynı seviyeye çıkmak için)
      if (e.onOtherLevel) {
        if (e.dist > 40) {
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
        e.walkAway(dt, e.cfg.speed);     // geri geri yürür (oyuncuya bakarak)
        e.anim.play('walk');
      } else if (d > MAX_RANGE) {
        e.walkToward(dt, e.cfg.speed);
        e.anim.play('walk');
      } else {
        e.brake(dt);
        e.anim.play('idle');
      }
      if (e.cooldown <= 0 && d < MAX_RANGE + 50 && Math.abs(e.dy) < 46 && e.onGround && e.player.alive && e.tryTakeToken()) {
        e.sm.change('aim');
      }
    },
  },

  aim: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = AIM_TIME;
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= AIM_TIME) e.sm.change('fire');
    },
  },

  fire: {
    enter(e) {
      const mx = e.cx + e.facing * 15;
      const my = e.y + 12;
      e.world.projectiles.spawn(ENEMY_BULLET, mx, my, e.facing, 'enemy', e);
      e.vx = -e.facing * 45;
      e.anim.play('attack', true);
      bus.emit('enemy:shoot', { enemy: e, x: mx, y: my, facing: e.facing });
    },
    update(e, dt) {
      e.brake(dt, 300);
      if (e.sm.time >= RECOVER_TIME) {
        e.endAttack(2.0, 2.8);
        e.sm.change('position');
      }
    },
  },
};

export class Gunner extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'gunner', w: 10, h: 26, hp: 32, speed: 42, sprite: 'gunner', anims: makeAnims(),
      gold: [4, 6], healChance: 0.12, ammoChance: 0.35, knockMult: 1.1, stunMult: 1, aggroRange: 260,
    }, bank, STATES, 'position');
  }

  /** Namlu ucunda yanıp sönen uyarı parıltısı. */
  renderExtra(r, alpha, ix, iy) {
    if (!this.sm.is('aim') || !this.alive) return;
    const t = this.sm.time;
    const on = Math.floor(t * 14) % 2 === 0;
    const mx = Math.round(ix + this.w / 2 + this.facing * 15);
    const my = Math.round(iy + 12);
    const size = t > AIM_TIME * 0.6 ? 3 : 2;
    const col = on ? PAL.white : PAL.yellow;
    r.rect(mx - size, my, size * 2 + 1, 1, col);
    r.rect(mx, my - size, 1, size * 2 + 1, col);
    if (on) r.pixel(mx, my, '#ff4d4d');
  }
}
