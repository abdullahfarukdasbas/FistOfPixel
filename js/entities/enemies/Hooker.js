// Kancacı: uzak mesafede durur (Nişancı gibi mesafe korur), kolunu savurarak (0,7 sn uyarı) zincirli
// kanca fırlatır. Kanca oyuncuya isabet ederse oyuncu kancacıya doğru çekilir, YÜZÜ ona döner ve kısa
// süre kontrolünü kaybeder; ardından kancacı yakın vuruş yapar (kısa uyarılı).
// Adil karşılık: kanca göğüs hizasında uçar → ZIPLAYARAK veya EĞİLEREK geçilir; kancacıya VURMAK
// atışı iptal eder; kancaya vuran yakın saldırı / mermi zinciri koparır; duvarda geri çekilir.
// Çekilme uçurum kenarında durur (Player._groundAhead) → oyuncu çukura çekilmez.

import { EnemyBase, makeAnims } from './EnemyBase.js';
import { AttackInstance } from '../../combat/Hitbox.js';
import { bus } from '../../core/EventBus.js';
import { aabbOverlap } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';
import { PAL, ENEMY_PAL } from '../../gfx/Palette.js';

const C = CONFIG.COMBAT;
const X = CONFIG.ENEMIES_EXTRA.HOOKER;
const HOOK_Y = 7;          // kancanın gövde üstünden uzaklığı (göğüs/baş hizası; eğilen oyuncunun üstünden geçer)
const HOOK_H = 4;
const REEL_MAX = 1.4;

const HOOK_DEF = {
  name: 'hookGrab', damage: X.HOOK_DAMAGE, box: { fx: 0, fy: HOOK_Y, w: 8, h: HOOK_H },
  active: [0, 99], total: 99,
  knockX: 0, knockY: 0, stun: 0, hitstop: C.HITSTOP_LIGHT, shake: 0.2, heavy: false,
  hook: true,
};

const PUNCH = {
  name: 'hookerPunch', damage: X.PUNCH_DAMAGE, box: { fx: 2, fy: 7, w: 16, h: 11 },
  active: [0.02, 0.12], total: 0.36,
  knockX: 160, knockY: 150, stun: 0.3, hitstop: C.HITSTOP_HEAVY, shake: 0.3, heavy: false,
};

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
      if (d < X.MIN_RANGE && !cornered) {
        e.walkAway(dt, e.cfg.speed);
        e.anim.play('walk');
      } else if (d > X.MAX_RANGE) {
        e.walkToward(dt, e.cfg.speed);
        e.anim.play('walk');
      } else {
        e.brake(dt);
        e.anim.play('idle');
      }
      if (e.cooldown <= 0 && d < X.HOOK_LEN - 12 && d > 30 && Math.abs(e.dy) < 28 && e.onGround && e.player.alive && e.tryTakeToken()) {
        e.sm.change('aim');
      }
    },
  },

  aim: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = X.WINDUP;
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= X.WINDUP) e.sm.change('throw');
    },
  },

  // Kanca havada (hareketi Hooker.update yürütür)
  throw: {
    enter(e) {
      e.face();
      e.anim.play('attack', true);
      e.launchHook();
    },
    update(e, dt) {
      e.brake(dt);
      if (!e.hook) {
        e.endAttack(X.COOLDOWN[0], X.COOLDOWN[1]);
        e.sm.change('position');
      }
    },
  },

  // Kanca takıldı: oyuncu çekilirken bekle, yaklaşınca vur
  reel: {
    enter(e) {
      e.anim.play('attack', true);
    },
    update(e, dt) {
      e.brake(dt);
      const p = e.player;
      e.face();
      const pulling = p && p.sm.is('hooked');
      const close = e.dist <= X.STOP_DIST + 18;
      if (!pulling && close && p.alive) return e.sm.change('punchWind');
      if (!pulling || e.sm.time >= REEL_MAX || !p.alive) {
        e.dropHook();
        e.endAttack(X.COOLDOWN[0], X.COOLDOWN[1]);
        e.sm.change('position');
      }
    },
  },

  punchWind: {
    enter(e) {
      e.dropHook();
      e.face();
      e.anim.play('windup', true);
      e.telegraph = X.PUNCH_WINDUP;
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= X.PUNCH_WINDUP) e.sm.change('punch');
    },
  },

  punch: {
    enter(e) {
      e.startAttack(PUNCH);
      e.vx = e.facing * 60;
      e.anim.play('attack', true);
    },
    update(e, dt) {
      e.brake(dt, 500);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= PUNCH.total) {
        e.endAttack(X.COOLDOWN[0], X.COOLDOWN[1]);
        e.sm.change('position');
      }
    },
  },
};

export class Hooker extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'hooker', w: X.W, h: X.H, hp: X.HP, speed: X.SPEED, sprite: 'hooker', anims: makeAnims(),
      gold: [5, 8], healChance: 0.14, ammoChance: 0.3, knockMult: 1.1, stunMult: 1, aggroRange: 260,
    }, bank, STATES, 'position');
    this.hook = null;   // { x, dir, len, mode: 'out' | 'back' | 'grab', src }
  }

  /** Kancanın çıkış noktası (el). */
  _handX() {
    return this.cx + this.facing * 8;
  }

  launchHook() {
    const src = new AttackInstance(this, HOOK_DEF, 'enemy');
    src.pierce = false;
    src.originX = this.cx;
    src.onHit = (tgt) => {
      if (!this.hook || this.hook.mode !== 'out' || !tgt || !tgt.startHook) return;
      if (tgt.startHook(this, { pullSpeed: X.PULL_SPEED, maxTime: X.PULL_MAX, stopDist: X.STOP_DIST, recover: X.CONTROL_LOSS })) {
        this.hook.mode = 'grab';
        this.hook.src.box = null;
        bus.emit('enemy:hookGrab', { enemy: this, x: tgt.cx, y: tgt.cy });
        if (this.alive && this.sm.is('throw')) this.sm.change('reel');
      }
    };
    const dir = this.facing;
    this.hook = { x: this._handX(), dir, len: 0, mode: 'out', src };
    this._placeHook();
    bus.emit('enemy:hookThrow', { enemy: this, x: this.cx, y: this.y + HOOK_Y, facing: dir });
  }

  _placeHook() {
    const h = this.hook;
    const x0 = Math.min(this._handX(), h.x);
    const x1 = Math.max(this._handX(), h.x);
    h.src.box = { x: x0 - 1, y: this.y + HOOK_Y - 1, w: Math.max(8, x1 - x0 + 4), h: HOOK_H };
  }

  /** Kancayı bırak (zincir kopar / çekilir). */
  dropHook() {
    if (this.hook) {
      this.hook.src.alive = false;
      this.hook.src.box = null;
    }
    this.hook = null;
  }

  hasPendingFx() {
    return false;
  }

  die(hit) {
    this.dropHook();
    super.die(hit);
  }

  receiveHit(hit) {
    const ok = super.receiveHit(hit);
    // Vurulan kancacı atışı kaybeder (kanca takılmışsa zincir de kopar)
    if (ok && this.alive) this.dropHook();
    return ok;
  }

  _hookParried(world) {
    const h = this.hook;
    const box = h.src.box;
    if (!box) return false;
    const p = world.player;
    if (p && p.alive) {
      for (const s of p.activeSources()) if (s.box && aabbOverlap(box, s.box)) return true;
    }
    const proj = world.projectiles && world.projectiles.sources;
    if (proj) {
      for (const s of proj) {
        if (s.alive && s.team === 'player' && s.box && aabbOverlap(box, s.box)) {
          s.alive = false;
          return true;
        }
      }
    }
    return false;
  }

  update(dt, world) {
    this.extraSources.length = 0;
    super.update(dt, world);
    const h = this.hook;
    if (!h) return;
    if (!this.alive || !this.sm.is('throw', 'reel')) {
      this.dropHook();
      return;
    }
    if (h.mode === 'grab') {
      // Kanca oyuncuda: zincir oyuncuya uzanır; oyuncu çekim durumundan çıkınca bırakılır (reel durumu)
      return;
    }
    if (h.mode === 'out') {
      const step = X.HOOK_SPEED * dt;
      h.x += h.dir * step;
      h.len += step;
      const wall = world.physics.solidAtPixel(h.x + h.dir * 4, this.y + HOOK_Y + 1);
      if (h.len >= X.HOOK_LEN || wall || this._hookParried(world)) {
        if (wall) bus.emit('projectile:wall', { x: h.x, y: this.y + HOOK_Y, dir: h.dir });
        h.mode = 'back';
        h.src.alive = false;
        h.src.box = null;
      } else {
        this._placeHook();
        if (h.src.alive && h.src.box) this.extraSources.push(h.src);
      }
      return;
    }
    // back: zincir geri sarılır
    h.x -= h.dir * X.RETRACT_SPEED * dt;
    if ((h.x - this._handX()) * h.dir <= 2) this.hook = null;
  }

  /** Zincir + çengel çizimi. */
  renderExtra(r, alpha, ix, iy) {
    const h = this.hook;
    if (!h || !this.alive) {
      if (this.sm.is('aim') && this.alive) this._renderAimGlint(r, ix, iy);
      return;
    }
    const E = ENEMY_PAL.hooker;
    const sx = Math.round(ix + this.w / 2 + this.facing * 8);
    const sy = Math.round(iy + HOOK_Y + 2);
    let ex = Math.round(h.x - (this.x - ix));
    let ey = sy;
    if (h.mode === 'grab' && this.player) {
      ex = Math.round(this.player.cx - (this.x - ix));
      ey = Math.round(this.player.cy - 4 - (this.y - iy));
    }
    const n = Math.max(1, Math.floor(Math.hypot(ex - sx, ey - sy) / 3));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      r.rect(Math.round(sx + (ex - sx) * t), Math.round(sy + (ey - sy) * t), 2, 1, i % 2 ? E.chain : E.chainDark);
    }
    // Çengel
    const d = h.dir;
    r.rect(ex - 1, ey - 2, 4, 5, E.hookDark);
    r.rect(ex, ey - 1, 3, 3, E.hookMetal);
    r.rect(ex + d * 2, ey + 1, 1, 3, E.hookMetal);
    r.pixel(ex + d * 2, ey + 3, PAL.white);
  }

  /** Savurma uyarısı: elde parlayan çengel ışıltısı. */
  _renderAimGlint(r, ix, iy) {
    const E = ENEMY_PAL.hooker;
    const on = Math.floor(this.sm.time * 14) % 2 === 0;
    const mx = Math.round(ix + this.w / 2 - this.facing * 5);
    const my = Math.round(iy + 3);
    const s = this.sm.time > X.WINDUP * 0.6 ? 3 : 2;
    const col = on ? PAL.white : E.hookMetal;
    r.rect(mx - s, my, s * 2 + 1, 1, col);
    r.rect(mx, my - s, 1, s * 2 + 1, col);
  }
}
