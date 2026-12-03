// Mini boss (Bölüm 11 Buzul, zirve istasyonu): KAR ARABALI KOMUTAN
// Faz 1 — kızaklı kar arabası: hızlı SÜRÜŞ (uyarılı, duvara çarpınca buz parçası döker; sonunda savunmasız kayma),
//          KAR TOPU yayları ve BUZ PARÇASI YAĞMURU (yere önceden gölge işareti).
// Faz 2 (can %50 altı) — araba parçalanır, komutan yaya iner: sırıkla ikili YAKIN DÖVÜŞ kombosu, hedefe ZIPLAYIP
//          buz çökmesi (iniş sonrası savunmasız), daha seri kar topları ve seyrek buz yağmuru.
// Ölüm: 'miniboss:defeated' (bölüm sürer; arena açılır).

import { MiniBoss } from './MiniBoss.js';
import { Animator } from '../../gfx/Animator.js';
import { bus } from '../../core/EventBus.js';
import { rng, clamp } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';

const C = CONFIG.COMBAT;
const K = CONFIG.MINI_BOSSES.SNOWCART;
const G = CONFIG.PHYSICS.GRAVITY;

const DASH = {
  name: 'snowDash', damage: K.DASH_DAMAGE, box: { fx: -14, fy: 2, w: 50, h: 28 },
  active: [0, 5], total: 5,
  knockX: 260, knockY: 200, stun: 0.45, hitstop: C.HITSTOP_HEAVY, shake: 0.35, heavy: true,
};

const STRIKE1 = {
  name: 'poleSwing', damage: K.COMBO_DAMAGE, box: { fx: 2, fy: 6, w: 30, h: 12 },
  active: [0.04, 0.14], total: 0.3,
  knockX: 150, knockY: 120, stun: 0.3, hitstop: C.HITSTOP_LIGHT, shake: 0.2, heavy: false,
};

const STRIKE2 = {
  name: 'poleStab', damage: K.STAB_DAMAGE, box: { fx: 2, fy: 8, w: 36, h: 9 },
  active: [0.04, 0.16], total: 0.34,
  knockX: 240, knockY: 140, stun: 0.45, hitstop: C.HITSTOP_HEAVY, shake: 0.3, heavy: true,
};

const LAND = {
  name: 'iceLand', damage: K.LEAP_DAMAGE, box: { fx: -30, fy: 12, w: 60, h: 18 }, centered: true,
  active: [0, 0.1], total: 0.1,
  knockX: 170, knockY: 240, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.35, heavy: true, radial: true,
};

const SNOWBALL = {
  type: 'snowball', w: 7, h: 7, life: 2.6, pierce: false, gravity: K.SNOW_GRAVITY,
  def: { name: 'snowball', damage: K.SNOW_DAMAGE, knockX: 120, knockY: 140, stun: 0.3, hitstop: 0.03, shake: 0.2, heavy: false },
};

const ICE_HIT = {
  name: 'iceShard', damage: K.RAIN_DAMAGE, box: { fx: 0, fy: 0, w: 18, h: 28 },
  active: [0, 0.2], total: 0.2,
  knockX: 140, knockY: 220, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.3, heavy: true, radial: true,
};

const loop = (frames, fps = 1) => ({ frames, fps, loop: true });
const ANIMS_CART = {
  idle: loop(['idle0', 'idle1'], 3), walk: loop(['idle0', 'idle1'], 7), windup: loop(['windup']), dash: loop(['dash']),
  throw: loop(['throw']), hurt: loop(['hurt']), air: loop(['hurt']), down: loop(['hurt']),
};
const ANIMS_FOOT = {
  idle: loop(['idle0', 'idle1'], 3), walk: loop(['walk0', 'walk1'], 8), windup: loop(['windup']), strike1: loop(['strike1']),
  strike2: loop(['strike2']), leap: loop(['leap']), throw: loop(['throw']), hurt: loop(['hurt']), air: loop(['hurt']), down: loop(['hurt']),
};

const STATES = {
  drive: {
    enter(e) {
      e.anim.play('idle');
    },
    update(e, dt) {
      e.face();
      const foot = e.phase === 2;
      const speed = foot ? K.FOOT_SPEED : K.SPEED;
      const want = foot ? 34 : 120;
      const d = e.dist;
      const cornered = e.clamped === -Math.sign(e.dx);
      if (d > want + 14) {
        e.walkToward(dt, speed, 260);
        e.anim.play('walk');
      } else if (!foot && d < want - 40 && !cornered) {
        e.walkAway(dt, speed, 260);
        e.anim.play('walk');
      } else {
        e.brake(dt, 600);
        e.anim.play('idle');
      }
      if (e.cooldown <= 0 && e.player.alive) e.sm.change(e.pickAttack());
    },
  },

  // ---------------- Faz 1: araba ----------------
  dashWind: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = K.DASH_WINDUP;
      e.vx = -e.facing * 55;
    },
    update(e, dt) {
      e.brake(dt, 160);
      if (e.sm.time >= K.DASH_WINDUP) e.sm.change('dash');
    },
  },

  dash: {
    enter(e) {
      e.startAttack(DASH);
      e.anim.play('dash', true);
      e.dustT = 0;
      e.wall = false;
    },
    update(e, dt) {
      e.vx = e.facing * K.DASH_SPEED;
      e.updateAttack(e.sm.time);
      e.dustT -= dt;
      if (e.dustT <= 0) {
        e.dustT = 0.07;
        bus.emit('enemy:dash', { x: e.cx - e.facing * 16, y: e.bottom, dir: e.facing });
      }
      const hitWall = e.clamped === e.facing || e.hitWall === e.facing;
      if (hitWall || e.sm.time >= K.DASH_MAX) {
        e.wall = hitWall;
        e.attack = null;
        bus.emit('boss:dashEnd', { x: e.cx + e.facing * 18, y: e.cy, wall: hitWall });
        if (hitWall) e.dropIce(2);
        e.sm.change('skid');
      }
    },
  },

  // Sürüş sonrası kayma: savunmasız pencere
  skid: {
    enter(e) {
      e.anim.play('idle', true);
      e.vulnMult = K.VULN;
    },
    update(e, dt) {
      e.brake(dt, 380);
      const t = e.wall ? K.WALL_RECOVER : K.DASH_RECOVER;
      if (e.sm.time >= t) {
        e.vulnMult = 1;
        e.endAttack(K.COOLDOWN[0], K.COOLDOWN[1]);
        e.sm.change('drive');
      }
    },
  },

  // ---------------- Ortak: kar topu / buz yağmuru ----------------
  volleyWind: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = K.VOLLEY_WINDUP;
    },
    update(e, dt) {
      e.brake(dt, 500);
      e.face();
      if (e.sm.time >= K.VOLLEY_WINDUP) e.sm.change('volley');
    },
  },

  volley: {
    enter(e) {
      e.thrown = 0;
      e.total = e.phase === 1 ? K.VOLLEY_COUNT : K.VOLLEY_COUNT2;
    },
    update(e, dt) {
      e.brake(dt, 500);
      const gap = e.phase === 1 ? K.VOLLEY_GAP : K.VOLLEY_GAP * 0.8;
      if (e.thrown < e.total && e.sm.time >= e.thrown * gap) {
        e.face();
        e.anim.play('throw', true);
        e.throwSnow();
        e.thrown++;
      }
      if (e.thrown >= e.total && e.sm.time >= e.total * gap + 0.35) {
        e.endAttack(K.COOLDOWN[0], K.COOLDOWN[1]);
        e.sm.change('drive');
      }
    },
  },

  rainWind: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = K.RAIN_WINDUP;
    },
    update(e, dt) {
      e.brake(dt, 500);
      if (e.sm.time >= K.RAIN_WINDUP) e.sm.change('rain');
    },
  },

  rain: {
    enter(e) {
      e.anim.play('throw', true);
      e.dropIce(e.phase === 1 ? K.RAIN_COUNT : K.RAIN_COUNT2, true);
    },
    update(e, dt) {
      e.brake(dt, 500);
      if (e.sm.time >= 0.45) e.anim.play('idle');
      if (e.sm.time >= 1.5) {
        e.endAttack(K.COOLDOWN[0] + 0.3, K.COOLDOWN[1] + 0.3);
        e.sm.change('drive');
      }
    },
  },

  // ---------------- Faz 2: yaya, sırık kombosu ----------------
  comboWind: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = K.COMBO_WINDUP;
    },
    update(e, dt) {
      e.brake(dt, 600);
      e.face();
      if (e.sm.time >= K.COMBO_WINDUP) e.sm.change('combo1');
    },
  },

  combo1: {
    enter(e) {
      e.startAttack(STRIKE1);
      e.vx = e.facing * 120;
      e.anim.play('strike1', true);
    },
    update(e, dt) {
      e.brake(dt, 500);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= STRIKE1.total) {
        e.attack = null;
        e.sm.change('combo2Wind');
      }
    },
  },

  // İkinci vuruşun kısa kendi uyarısı (sırık geriye çekilir)
  combo2Wind: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = 0.28;
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= 0.28) e.sm.change('combo2');
    },
  },

  combo2: {
    enter(e) {
      e.startAttack(STRIKE2);
      e.vx = e.facing * 150;
      e.anim.play('strike2', true);
    },
    update(e, dt) {
      e.brake(dt, 500);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= STRIKE2.total) {
        e.attack = null;
        e.sm.change('comboRest');
      }
    },
  },

  comboRest: {
    enter(e) {
      e.anim.play('idle', true);
      e.vulnMult = 1.2;
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= K.COMBO_RECOVER) {
        e.vulnMult = 1;
        e.endAttack(K.COOLDOWN[0], K.COOLDOWN[1]);
        e.sm.change('drive');
      }
    },
  },

  leapWind: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = K.LEAP_WINDUP;
    },
    update(e, dt) {
      e.brake(dt, 600);
      e.face();
      if (e.sm.time >= K.LEAP_WINDUP) e.sm.change('leap');
    },
  },

  // Zıplama hedefi kalkış anında kilitlenir (havadayken yana kaçılabilir)
  leap: {
    enter(e) {
      e.anim.play('leap', true);
      const vy = Math.sqrt(2 * G * 54);
      const air = (2 * vy) / G;
      e.vy = -vy;
      e.vx = clamp(e.dx / air, -180, 180);
      e.onGround = false;
      e.platform = null;
    },
    update(e) {
      if (e.onGround && e.sm.time > 0.12) e.sm.change('land');
    },
  },

  land: {
    enter(e) {
      e.vx = 0;
      e.startAttack(LAND);
      e.updateAttack(0);
      e.anim.play('windup', true);
      e.vulnMult = K.VULN;
      bus.emit('enemy:stomp', { enemy: e, x: e.cx, y: e.bottom });
    },
    update(e, dt) {
      e.brake(dt, 700);
      if (e.attack) e.updateAttack(e.sm.time);
      if (e.sm.time >= LAND.total) e.attack = null;
      if (e.sm.time >= K.LEAP_RECOVER) {
        e.vulnMult = 1;
        e.endAttack(K.COOLDOWN[0], K.COOLDOWN[1]);
        e.sm.change('drive');
      }
    },
  },
};

export class SnowCart extends MiniBoss {
  constructor(x, groundY, bank) {
    super(x, groundY, bank, {
      type: 'snowcart', w: K.W, h: K.H, hp: K.HP, speed: K.SPEED, sprite: 'snowcart1', anims: ANIMS_CART,
    }, STATES, 'drive', { name: K.NAME, phase2Text: 'ARABA PARCALANDI!' });
    this.lastAttack = '';
    this.rainCd = 2;
    this.dustT = 0;
    this.wall = false;
    this.thrown = 0;
    this.total = 0;
    this.wreck = null;
  }

  spritePrefix() {
    return this.phase === 1 ? 'snowcart1' : 'snowcart2';
  }

  /** Arabadan inme: gövde küçülür, enkaz yerde kalır, yaya anim seti. */
  onPhase2() {
    const cx = this.cx;
    const b = this.bottom;
    this.w = K.FOOT_W;
    this.h = K.FOOT_H;
    this.x = cx - this.w / 2;
    this.y = b - this.h;
    this.prevX = this.x;
    this.prevY = this.y;
    this.anim = new Animator(ANIMS_FOOT);
    this.wreck = { x: cx, y: b };
    this.rainCd = 3;
    this.lastAttack = '';
    bus.emit('miniboss:cartBreak', { x: cx, y: b });
  }

  pickAttack() {
    if (this.phase === 2 && this.rainCd <= 0) {
      this.rainCd = K.RAIN_CD2;
      this.lastAttack = 'rainWind';
      return 'rainWind';
    }
    const pool = this.phase === 1 ? ['dashWind', 'volleyWind', 'rainWind'] : ['comboWind', 'leapWind', 'volleyWind'];
    let a = rng.pick(pool.filter((n) => n !== this.lastAttack));
    if (this.phase === 2) {
      if (a === 'comboWind' && this.dist > 70) a = 'leapWind';
      else if (a === 'leapWind' && this.dist < 36) a = 'comboWind';
    }
    this.lastAttack = a;
    return a;
  }

  /** Oyuncuya yaylı kar topu (iniş noktası: oyuncunun şimdiki konumu). */
  throwSnow() {
    const p = this.player;
    const sx = this.cx + this.facing * 10;
    const sy = this.y + 4;
    const t = clamp(this.dist / 200, 0.42, 0.85);
    const vx = (p.cx - sx) / t;
    const vy = (p.cy - sy - 0.5 * K.SNOW_GRAVITY * t * t) / t;
    this.world.projectiles.spawn({ ...SNOWBALL, vx, vy }, sx, sy, vx >= 0 ? 1 : -1, 'enemy', this);
    bus.emit('miniboss:throw', { x: sx, y: sy, kind: 'snow' });
  }

  /** Buz parçaları: oyuncunun hizasına + çevresine (gölge uyarısı, düşmeden önce). */
  dropIce(count, aimed = false) {
    const px = this.player.cx + (aimed ? 0 : rng.range(-30, 30));
    const xs = this.spreadXs(count, px, 26, 22);
    xs.forEach((x, i) => {
      this.addZone({
        kind: 'ice', x, w: 18, h: 28, warn: K.RAIN_WARN + i * 0.12, fall: 0.25, active: 0.2, dropH: 180, def: ICE_HIT,
      });
    });
    bus.emit('miniboss:ice', { x: this.cx, y: this.cy, count: xs.length });
  }

  update(dt, world) {
    if (this.rainCd > 0) this.rainCd -= dt;
    super.update(dt, world);
  }

  renderExtra(r) {
    if (this.wreck && this.alive) {
      const s = this.bank.get('snowcart1_wreck');
      r.sprite(s.img, Math.round(this.wreck.x - s.ox), Math.round(this.wreck.y - s.oy - 1));
    }
    super.renderExtra(r);
  }
}
