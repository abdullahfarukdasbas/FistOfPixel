// Haydut: yakın dövüşçü. Oyuncuya yaklaşır, kısa bir hazırlık (telegraph) karesi
// gösterir ve yumruk atar. Birden çok haydut aynı noktaya yığılmasın diye her birinin
// kişisel mesafe ofseti vardır.

import { EnemyBase, makeAnims } from './EnemyBase.js';
import { rng } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';

const C = CONFIG.COMBAT;
const WINDUP = 0.5;

const PUNCH = {
  name: 'thugPunch', damage: 6, box: { fx: 2, fy: 7, w: 15, h: 10 },
  active: [0.02, 0.12], total: 0.36,
  knockX: 130, knockY: 150, stun: 0.3, hitstop: C.HITSTOP_LIGHT, shake: 0.2, heavy: false,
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
        e.walkToward(dt, e.cfg.speed, 300);   // havada hafif yön kontrolü
        return;
      }
      if (e.dist > e.reach) {
        e.walkToward(dt, e.cfg.speed);
        e.anim.play('walk');
      } else {
        e.brake(dt);
        e.anim.play('idle');
        if (e.cooldown <= 0 && Math.abs(e.dy) < 22 && e.player.alive && e.tryTakeToken()) e.sm.change('windup');
      }
    },
  },

  windup: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = WINDUP;
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= WINDUP) e.sm.change('punch');
    },
  },

  punch: {
    enter(e) {
      e.startAttack(PUNCH);
      e.vx = e.facing * 70;
      e.anim.play('attack', true);
    },
    update(e, dt) {
      e.brake(dt, 500);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= PUNCH.total) {
        e.endAttack(1.4, 2.2);
        e.sm.change('chase');
      }
    },
  },
};

export class Thug extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'thug', w: 10, h: 26, hp: 36, speed: 44, sprite: 'thug', anims: makeAnims(),
      gold: [3, 5], healChance: 0.15, ammoChance: 0.1, knockMult: 1, stunMult: 1, aggroRange: 220,
    }, bank, STATES, 'chase');
    this.reach = rng.range(17, 24);
  }
}
