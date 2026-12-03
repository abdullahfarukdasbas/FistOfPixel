// Çevik Ninja: hızlı, mesafe kollayan, sıçrayan düşman.
// - Oyuncunun etrafında ~70px mesafede dolanır, ara sıra küçük zıplamalar yapar
// - Kısa çömelme uyarısından (telegraph) sonra ya yerden atılır (dash kesiği)
//   ya da havaya sıçrayıp inerken kesik atar
// - Oyuncu yakınında saldırırken bazen geri takla ile kaçar

import { EnemyBase, makeAnims } from './EnemyBase.js';
import { rng, clamp } from '../../core/MathUtil.js';
import { bus } from '../../core/EventBus.js';
import { CONFIG } from '../../config.js';

const C = CONFIG.COMBAT;
const PREP_TIME = 0.6;
const DASH_TIME = 0.28;
const DASH_SPEED = 240;

const DASH = {
  name: 'ninjaDash', damage: 8, box: { fx: -2, fy: 4, w: 18, h: 16 },
  active: [0, DASH_TIME], total: DASH_TIME,
  knockX: 160, knockY: 160, stun: 0.3, hitstop: C.HITSTOP_LIGHT, shake: 0.2, heavy: false,
};

const SLASH = {
  name: 'ninjaSlash', damage: 9, box: { fx: -2, fy: 6, w: 20, h: 20 },
  active: [0, 2], total: 2,
  knockX: 150, knockY: 200, stun: 0.35, hitstop: C.HITSTOP_HEAVY, shake: 0.25, heavy: true,
};

const STATES = {
  stalk: {
    enter(e) {
      e.anim.play('walk');
      e.hopTimer = rng.range(0.8, 1.6);
    },
    update(e, dt) {
      if (!e.aggro) {
        e.brake(dt);
        e.anim.play('idle');
        return;
      }
      e.face();
      if (e.navigate(dt)) return;
      if (e.navAir) return;   // platforma sıçrayışta mesafe koruma hızı bozmasın
      if (e.onGround && e.onOtherLevel) {
        // Başka kattaki oyuncunun altına koş, sonra zıpla
        e.walkToward(dt, e.cfg.speed, 900);
        e.anim.play('walk');
        return;
      }
      const d = e.dist;
      if (d > e.keep + 20) {
        e.walkToward(dt, e.cfg.speed, 900);
        e.anim.play('walk');
      } else if (d < e.keep - 20) {
        e.walkAway(dt, e.cfg.speed * 0.8, 900);
        e.anim.play('walk');
      } else {
        e.brake(dt, 900);
        e.anim.play('idle');
      }
      // Küçük zıplamalar (öngörülmezlik)
      e.hopTimer -= dt;
      if (e.hopTimer <= 0 && e.onGround) {
        e.hopTimer = rng.range(2.0, 3.5);
        e.vy = -170;
        e.onGround = false;
      }
      // Kaçınma: oyuncu yakında saldırıyorsa geri takla (seyrek)
      const p = e.player;
      if (e.dodgeCd <= 0 && d < 42 && p.attack && p.attack.box && e.onGround && rng.chance(0.15)) {
        return e.sm.change('evade');
      }
      if (e.cooldown <= 0 && e.onGround && p.alive && e.tryTakeToken()) {
        e.nextMove = Math.abs(e.dy) < 20 && rng.chance(0.6) ? 'dash' : 'leap';
        e.sm.change('prep');
      }
    },
  },

  prep: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = PREP_TIME;
    },
    update(e, dt) {
      e.brake(dt, 1200);
      if (e.sm.time >= PREP_TIME) e.sm.change(e.nextMove);
    },
  },

  dash: {
    enter(e) {
      e.startAttack(DASH);
      e.anim.play('attack', true);
      bus.emit('enemy:dash', { enemy: e, x: e.cx, y: e.bottom, dir: e.facing });
    },
    update(e) {
      e.vx = e.facing * DASH_SPEED;
      e.updateAttack(e.sm.time);
      if (e.sm.time >= DASH_TIME || e.hitWall === e.facing || e.clamped === e.facing) {
        e.endAttack(1.8, 2.6);
        e.sm.change('recover');
      }
    },
  },

  leap: {
    enter(e) {
      e.vy = -310;
      e.vx = clamp(e.dx * 1.4, -130, 130);
      e.onGround = false;
      e.anim.play('leap', true);
      e.slashing = false;
    },
    update(e) {
      if (!e.slashing && e.vy > -40) {
        // Tepe noktasından itibaren inerken kesik
        e.slashing = true;
        e.face();
        e.startAttack(SLASH);
        e.anim.play('slash', true);
      }
      if (e.slashing) e.updateAttack(e.sm.time);
      if (e.onGround && e.sm.time > 0.1) {
        e.endAttack(1.9, 2.7);
        e.sm.change('recover');
      }
    },
  },

  evade: {
    enter(e) {
      e.dodgeCd = 2.5;
      e.vy = -280;
      e.vx = -Math.sign(e.dx || e.facing) * 150;
      e.onGround = false;
      e.anim.play('leap', true);
      e.invuln = 0.25;
    },
    update(e) {
      if (e.onGround && e.sm.time > 0.1) e.sm.change('stalk');
    },
  },

  recover: {
    enter(e) {
      e.anim.play('idle');
    },
    update(e, dt) {
      e.brake(dt, 900);
      if (e.sm.time >= 0.6) e.sm.change('stalk');
    },
  },
};

export class Ninja extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'ninja', w: 10, h: 24, hp: 28, speed: 68, sprite: 'ninja',
      anims: makeAnims({
        walk: { frames: ['walk0', 'walk1', 'walk2', 'walk3'], fps: 10, loop: true },
        leap: { frames: ['leap'], fps: 1, loop: true },
        slash: { frames: ['slash'], fps: 1, loop: true },
      }),
      gold: [4, 7], healChance: 0.15, ammoChance: 0.3, knockMult: 1.2, launchMult: 1.1, stunMult: 0.9, aggroRange: 240,
      nav: { cooldown: 1.0, airSpeed: 150, range: 90 },  // çevik: diğerlerinden sık ve uzun zıplar
    }, bank, STATES, 'stalk');
    this.keep = rng.range(60, 80);
    this.dodgeCd = 0;
    this.hopTimer = 1;
  }

  update(dt, world) {
    if (this.dodgeCd > 0) this.dodgeCd -= dt;
    super.update(dt, world);
  }
}
