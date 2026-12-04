// Ara Boss (Paket C — Bölüm 12 Neon Çatılar sonu): GÖLGE SUİKASTÇI (32×36)
// Hızlı, çevik 2 fazlı Ara Boss + kendi HUD can barı.
//   Faz 1 (%100–%50):
//     - Hızlı zıplamalı shuriken yelpazesi (havada 3'lü shuriken yaylımı)
//     - Uyarı çizgili yatay kılıç atılması (dash + ardıl gölge izleri)
//   Faz 2 (%50 altı):
//     - Kısa süreli (6,5 sn), düşük canlı 1 adet Gölge Klonu (`ShadowClone`) bırakır
//     - Tepeden dikey dalış saldırısı (dikey uyarı çizgisi + yere çarpınca şok dalgası)

import { EnemyBase } from './EnemyBase.js';
import { SHOCKWAVE } from './Boss.js';
import { bus } from '../../core/EventBus.js';
import { rng, clamp } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';
import { PAL } from '../../gfx/Palette.js';

const C = CONFIG.COMBAT;

const SHADOW_ANIMS = {
  idle: { frames: ['idle0', 'idle1'], fps: 4, loop: true },
  walk: { frames: ['walk0', 'walk1'], fps: 10, loop: true },
  crouch: { frames: ['crouch'], fps: 1, loop: true },
  leap: { frames: ['leap'], fps: 1, loop: true },
  fan: { frames: ['fan'], fps: 1, loop: true },
  dash: { frames: ['dash'], fps: 1, loop: true },
  dive: { frames: ['dive'], fps: 1, loop: true },
  slam: { frames: ['slam'], fps: 1, loop: true },
  clone: { frames: ['clone'], fps: 1, loop: true },
  hurt: { frames: ['hurt'], fps: 1, loop: true },
  air: { frames: ['hurt'], fps: 1, loop: true },
  down: { frames: ['down'], fps: 1, loop: true },
};

const DASH_HIT = {
  name: 'shadowDash', damage: 13, box: { fx: -6, fy: 2, w: 28, h: 24 },
  active: [0, 0.4], total: 0.4,
  knockX: 220, knockY: 180, stun: 0.38, hitstop: C.HITSTOP_HEAVY, shake: 0.32, heavy: true,
};

const DIVE_HIT = {
  name: 'shadowDive', damage: 15, box: { fx: 0, fy: 2, w: 24, h: 28 }, centered: true,
  active: [0, 2], total: 2,
  knockX: 190, knockY: 240, stun: 0.42, hitstop: C.HITSTOP_FINISHER, shake: 0.42,
  heavy: true, breaksGuard: true, radial: true,
};

const CLONE_DASH = {
  name: 'cloneDash', damage: 9, box: { fx: -4, fy: 4, w: 24, h: 20 },
  active: [0, 0.3], total: 0.3,
  knockX: 150, knockY: 150, stun: 0.28, hitstop: C.HITSTOP_LIGHT, shake: 0.2, heavy: false,
};

const FAN_SHURIKEN_DEF = {
  name: 'shadowShuriken', damage: 9, knockX: 120, knockY: 130, stun: 0.26, hitstop: 0.025, shake: 0.14, heavy: false,
};

// ---------------------------------------------------------------------------
// Kısa süreli, düşük canlı Gölge Klonu (Faz 2)
// ---------------------------------------------------------------------------
const CLONE_STATES = {
  stalk: {
    enter(e) {
      e.anim.play('walk');
    },
    update(e, dt) {
      if (!e.player || !e.player.alive) {
        e.brake(dt);
        return;
      }
      e.face();
      if (e.navigate(dt)) return;
      if (e.dist > 56) {
        e.walkToward(dt, e.cfg.speed, 950);
        e.anim.play('walk');
      } else {
        e.brake(dt, 900);
        e.anim.play('idle');
      }
      if (e.cooldown <= 0 && e.onGround && e.dist < 150) {
        e.sm.change('warn');
      }
    },
  },
  warn: {
    enter(e) {
      e.face();
      e.anim.play('crouch', true);
      e.telegraph = 0.48;
    },
    update(e, dt) {
      e.brake(dt, 1100);
      if (e.sm.time >= 0.48) e.sm.change('slash');
    },
  },
  slash: {
    enter(e) {
      e.startAttack(CLONE_DASH);
      e.anim.play('dash', true);
      bus.emit('shadow:dash', { x: e.cx, y: e.cy });
    },
    update(e) {
      e.vx = e.facing * 265;
      e.updateAttack(e.sm.time);
      if (e.sm.time >= 0.28 || e.hitWall === e.facing || e.clamped === e.facing) {
        e.endAttack(1.2, 1.7);
        e.sm.change('stalk');
      }
    },
  },
};

export class ShadowClone extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'shadow_clone', w: 14, h: 28, hp: 22, speed: 78, sprite: 'shadow2',
      anims: SHADOW_ANIMS,
      gold: [0, 0], healChance: 0, ammoChance: 0,
      knockMult: 1.2, launchMult: 1.0, stunMult: 0.9, aggroRange: 9999, spawnTime: 0.2,
    }, bank, CLONE_STATES, 'stalk');
    this.aggro = true;
    this.life = 6.5;
    this.cooldown = 0.55;
  }

  rollLoot() {
    return [];
  }

  update(dt, world) {
    this.life -= dt;
    if (this.alive && this.life <= 0) {
      this.alive = false;
      this.removed = true;
      bus.emit('emperor:orbPop', { x: this.cx, y: this.cy });
      return;
    }
    super.update(dt, world);
  }

  render(r, alpha) {
    if (this.life < 1.2 && Math.floor(this.life * 16) % 2 === 0) return;
    r.setAlpha(0.55);
    super.render(r, alpha);
    r.setAlpha(1);
  }
}

// ---------------------------------------------------------------------------
// F4 Bölüm 12: VUR-KAÇ Gölge Suikastçı (arena dışı kısa karşılaşma)
//   Klon davranışını (sinsice yaklaş → uyarı → atılma) kullanır; canının %40'ını
//   kaybedince ya da süresi dolunca duman halkasıyla KAÇAR (ölmez, ödül vermez).
// ---------------------------------------------------------------------------
export class ShadowStrike extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'shadow_strike', w: 14, h: 28, hp: CONFIG.LEVEL_TUNING.STRIKE.hp, speed: 92, sprite: 'shadow1',
      anims: SHADOW_ANIMS,
      gold: [0, 0], healChance: 0, ammoChance: 0,
      knockMult: 0.5, launchMult: 0.5, stunMult: 0.6, aggroRange: 9999, spawnTime: 0.3,
      nav: { cooldown: 0.9, airSpeed: 155, range: 96 },
    }, bank, CLONE_STATES, 'stalk');
    this.aggro = true;
    this.life = CONFIG.LEVEL_TUNING.STRIKE.life;
    this.cooldown = 0.7;
    this.fled = false;
  }

  rollLoot() {
    return [];
  }

  flee() {
    if (!this.alive) return;
    this.alive = false;
    this.removed = true;
    this.fled = true;
    bus.emit('shadow:flee', { x: this.cx, y: this.cy });
  }

  receiveHit(hit) {
    const res = super.receiveHit(hit);
    if (res && this.alive && this.hp <= this.maxHp * CONFIG.LEVEL_TUNING.STRIKE.fleeAt) this.flee();
    return res;
  }

  update(dt, world) {
    this.life -= dt;
    if (this.alive && this.life <= 0) {
      this.flee();
      return;
    }
    super.update(dt, world);
  }
}

// ---------------------------------------------------------------------------
// Gölge Suikastçı (2 fazlı Ara Boss)
// ---------------------------------------------------------------------------
const STATES = {
  intro: {
    enter(e) {
      e.anim.play('clone', true);
      e.invulnerable = true;
      bus.emit('boss:intro', { boss: e });
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= 0.85) {
        e.invulnerable = false;
        e.cooldown = 0.45;
        e.sm.change('stalk');
      }
    },
  },

  stalk: {
    enter(e) {
      e.anim.play('walk');
    },
    update(e, dt) {
      if (!e.player || !e.player.alive) {
        e.brake(dt);
        e.anim.play('idle');
        return;
      }
      e.face();
      if (e.navigate(dt)) return;
      const spd = e.phase === 2 ? 96 : 82;
      if (e.dist > 82) {
        e.walkToward(dt, spd, 1000);
        e.anim.play('walk');
      } else if (e.dist < 44) {
        e.walkAway(dt, spd * 0.85, 1000);
        e.anim.play('walk');
      } else {
        e.brake(dt, 900);
        e.anim.play('idle');
      }
      if (e.cooldown <= 0 && e.onGround) {
        const next = e.chooseMove();
        e.sm.change(next);
      }
    },
  },

  // --- Faz 1 & 2: Hızlı zıplamalı shuriken yelpazesi ---
  fanPrep: {
    enter(e) {
      e.face();
      e.anim.play('crouch', true);
      e.telegraph = 0.4;
    },
    update(e, dt) {
      e.brake(dt, 1200);
      if (e.sm.time >= 0.4) e.sm.change('fanLeap');
    },
  },

  fanLeap: {
    enter(e) {
      e.face();
      e.anim.play('leap', true);
      e.vy = -345;
      // Arenanın ortasına / karşı kanadına doğru sıçra
      const a = e.arena;
      const mid = a ? a.bounds.x + a.bounds.w / 2 : e.cx;
      const dir = e.cx < mid ? 1 : -1;
      e.vx = dir * 135;
      e.onGround = false;
      e.fanned = false;
    },
    update(e) {
      if (!e.fanned && e.vy >= -55) {
        e.fanned = true;
        e.face();
        e.anim.play('fan', true);
        e.vy = -30;
        e.vx *= 0.35;
        e._fireShurikenFan();
      }
      if (e.onGround && e.sm.time > 0.12) {
        e.endAttack(e.phase === 2 ? 0.85 : 1.15, e.phase === 2 ? 1.25 : 1.6);
        e.sm.change('recover');
      }
    },
  },

  // --- Faz 1 & 2: Uyarı çizgili yatay kılıç atılması ---
  dashWarn: {
    enter(e) {
      e.face();
      e.anim.play('crouch', true);
      const wt = e.phase === 2 ? 0.48 : 0.56;
      e.warnDur = wt;
      e.telegraph = wt;
      const a = e.arena;
      const x0 = e.cx;
      const rawX1 = e.cx + e.facing * 220;
      e.warnX0 = Math.min(x0, rawX1);
      e.warnX1 = Math.max(x0, rawX1);
      if (a) {
        e.warnX0 = Math.max(a.bounds.x + 6, e.warnX0);
        e.warnX1 = Math.min(a.bounds.x + a.bounds.w - 6, e.warnX1);
      }
      e.warnY = e.cy;
    },
    update(e, dt) {
      e.brake(dt, 1400);
      if (e.sm.time >= e.warnDur) e.sm.change('dashSlash');
    },
  },

  dashSlash: {
    enter(e) {
      e.startAttack(DASH_HIT);
      e.anim.play('dash', true);
      e.ghostTimer = 0;
      bus.emit('shadow:dash', { x: e.cx, y: e.cy, dir: e.facing });
    },
    update(e, dt) {
      const spd = e.phase === 2 ? 390 : 345;
      e.vx = e.facing * spd;
      e.updateAttack(e.sm.time);
      e.ghostTimer -= dt;
      if (e.ghostTimer <= 0) {
        e.ghostTimer = 0.045;
        e.ghosts.push({ x: e.x, y: e.y, facing: e.facing, frame: e.anim.frame, life: 0.22 });
      }
      if (e.sm.time >= 0.36 || e.hitWall === e.facing || e.clamped === e.facing) {
        e.attack = null;
        e.vx *= 0.2;
        e.endAttack(e.phase === 2 ? 0.8 : 1.1, e.phase === 2 ? 1.2 : 1.55);
        e.sm.change('recover');
      }
    },
  },

  // --- Faz 2: Gölge klonu çağırma ---
  cloneCast: {
    enter(e) {
      e.face();
      e.anim.play('clone', true);
      e.telegraph = 0.42;
      e.casted = false;
    },
    update(e, dt) {
      e.brake(dt, 1200);
      if (!e.casted && e.sm.time >= 0.42) {
        e.casted = true;
        if (e.activeCloneCount() < 1) {
          const a = e.arena;
          const minX = a ? a.bounds.x + 24 : e.cx - 80;
          const maxX = a ? a.bounds.x + a.bounds.w - 24 : e.cx + 80;
          const cx = clamp(e.cx - e.facing * 44, minX, maxX);
          e.world.spawnEnemy('shadow_clone', cx, e.groundLevel, { arena: a });
          bus.emit('shadow:clone', { boss: e, x: cx, y: e.groundLevel - 14 });
        }
        e.cloneCd = 9.0;
      }
      if (e.sm.time >= 0.65) {
        e.endAttack(0.65, 1.0);
        e.sm.change('stalk');
      }
    },
  },

  // --- Faz 2: Tepeden dikey dalış saldırısı ---
  divePrep: {
    enter(e) {
      e.face();
      e.anim.play('crouch', true);
      e.vx = 0;
    },
    update(e) {
      if (e.sm.time >= 0.24) {
        const a = e.arena;
        const minX = a ? a.bounds.x + 24 : e.cx - 120;
        const maxX = a ? a.bounds.x + a.bounds.w - 24 : e.cx + 120;
        const tx = clamp(e.player ? e.player.cx : e.cx, minX, maxX);
        bus.emit('shadow:clone', { boss: e, x: e.cx, y: e.cy });
        e.teleport(tx - e.w / 2, e.groundLevel - 118);
        e.diveX = tx;
        e.noGravity = true;
        e.sm.change('diveHover');
      }
    },
  },

  diveHover: {
    enter(e) {
      e.anim.play('dive', true);
      e.telegraph = 0.55;
      e.vx = 0;
      e.vy = 0;
    },
    update(e) {
      if (e.sm.time >= 0.55) {
        e.noGravity = false;
        e.sm.change('diveDrop');
      }
    },
  },

  diveDrop: {
    enter(e) {
      e.startAttack(DIVE_HIT);
      e.anim.play('dive', true);
      e.vx = 0;
      e.vy = 520;
      e.maxFall = 560;
    },
    update(e, dt) {
      e.vy = 540;
      e.updateAttack(e.sm.time);
      e.ghostTimer -= dt;
      if (e.ghostTimer <= 0) {
        e.ghostTimer = 0.04;
        e.ghosts.push({ x: e.x, y: e.y, facing: e.facing, frame: 'dive', life: 0.18 });
      }
      if (e.onGround) {
        e.attack = null;
        e.maxFall = CONFIG.PHYSICS.MAX_FALL;
        e.sm.change('diveLand');
      }
    },
    exit(e) {
      e.noGravity = false;
      e.maxFall = CONFIG.PHYSICS.MAX_FALL;
    },
  },

  diveLand: {
    enter(e) {
      e.anim.play('slam', true);
      e.vx = 0;
      for (const dir of [-1, 1]) {
        e.world.projectiles.spawn(SHOCKWAVE, e.cx + dir * 14, e.bottom - 6, dir, 'enemy', e);
      }
      bus.emit('shadow:dive', { x: e.cx, y: e.bottom });
      bus.emit('boss:slam', { x: e.cx, y: e.bottom });
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= 0.48) {
        e.diveCd = 4.2;
        e.endAttack(0.85, 1.25);
        e.sm.change('stalk');
      }
    },
  },

  recover: {
    enter(e) {
      e.anim.play('idle');
    },
    update(e, dt) {
      e.brake(dt, 900);
      if (e.sm.time >= (e.phase === 2 ? 0.38 : 0.48)) e.sm.change('stalk');
    },
  },

  transition: {
    enter(e) {
      e.anim.play('clone', true);
      e.attack = null;
      e.telegraph = 0;
      e.noGravity = false;
      e.invulnerable = true;
      e.vx = 0;
      bus.emit('boss:phase2start', { boss: e, x: e.cx, y: e.cy });
    },
    update(e, dt) {
      e.brake(dt);
      if (e.phase === 1 && e.sm.time >= 0.55) {
        e.phase = 2;
        bus.emit('boss:phase2', { boss: e, x: e.cx, y: e.cy });
      }
      if (e.sm.time >= 1.35) {
        e.invulnerable = false;
        e.cooldown = 0.25;
        e.sm.change('cloneCast');
      }
    },
  },
};

export class ShadowAssassin extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'shadow', w: 14, h: 28, hp: 460, speed: 82, sprite: 'shadow1',
      anims: SHADOW_ANIMS,
      gold: [48, 68], healChance: 1, ammoChance: 1, superArmor: true, launchable: false,
      knockMult: 0, aggroRange: 9999, hpBar: false, spawnTime: 0.15,
      nav: { cooldown: 0.9, airSpeed: 155, range: 96 },
    }, bank, STATES, 'stalk');
    this.isBoss = true;
    this.name = 'GÖLGE SUİKASTÇI';
    this.phase = 1;
    this.phaseMarks = [0.5];
    this.displayHp = this.hp;
    this.invulnerable = false;
    this.aggro = true;
    this.cloneCd = 0;
    this.diveCd = 1.2;
    this.ghostTimer = 0;
    this.ghosts = [];
    this.warnX0 = 0;
    this.warnX1 = 0;
    this.warnY = 0;
    this.diveX = x;
  }

  recover() {
    this.sm.change(this.sm.is('spawn') ? 'intro' : 'stalk');
  }

  spritePrefix() {
    return `shadow${this.phase}`;
  }

  canBeHit() {
    return this.alive && !this.invulnerable && !this.sm.is('spawn', 'intro', 'transition');
  }

  activeCloneCount() {
    return this.world.enemies.filter((m) => m.alive && m.type === 'shadow_clone').length;
  }

  chooseMove() {
    if (this.phase >= 2) {
      if (this.cloneCd <= 0 && this.activeCloneCount() < 1) return 'cloneCast';
      if (this.diveCd <= 0 && rng.chance(0.5)) return 'divePrep';
    }
    return rng.chance(0.52) ? 'dashWarn' : 'fanPrep';
  }

  _fireShurikenFan() {
    const sx = this.cx + this.facing * 6;
    const sy = this.cy - 2;
    const tx = this.player ? this.player.cx - sx : this.facing * 90;
    const ty = this.player ? Math.max(24, this.player.cy - sy) : 50;
    const base = Math.atan2(ty, tx);
    const spd = this.phase === 2 ? 235 : 210;
    for (const off of [-0.3, 0, 0.3]) {
      const a = base + off;
      const vx = Math.cos(a) * spd;
      const vy = Math.sin(a) * spd;
      this.world.projectiles.spawn({
        type: 'eshuriken', speed: spd, vx, vy, w: 7, h: 7, life: 1.8, pierce: false, gravity: 0,
        def: FAN_SHURIKEN_DEF,
      }, sx, sy, vx >= 0 ? 1 : -1, 'enemy', this);
    }
    bus.emit('shadow:fan', { x: sx, y: sy });
  }

  receiveHit(hit) {
    if (!this.canBeHit()) return false;
    const res = super.receiveHit(hit);
    if (res && this.alive && this.phase === 1 && this.hp <= this.maxHp * 0.5) {
      this.sm.change('transition');
    }
    return res;
  }

  die(hit) {
    this.noGravity = false;
    this.ghosts.length = 0;
    super.die(hit);
    bus.emit('boss:defeated', { boss: this, x: this.cx, y: this.cy });
  }

  update(dt, world) {
    if (this.groundLevel === undefined && this.onGround) this.groundLevel = this.bottom;
    if (this.groundLevel === undefined) this.groundLevel = world.level.groundY;
    if (this.cloneCd > 0) this.cloneCd -= dt;
    if (this.diveCd > 0) this.diveCd -= dt;
    this.displayHp += (this.hp - this.displayHp) * Math.min(1, dt * 3);
    for (const g of this.ghosts) g.life -= dt;
    this.ghosts = this.ghosts.filter((g) => g.life > 0);
    super.update(dt, world);
  }

  render(r, alpha) {
    // Ardıl gölge izleri
    for (const g of this.ghosts) {
      const spr = this.bank.get(`${this.spritePrefix()}_${g.frame}`);
      const flip = g.facing < 0;
      r.setAlpha((g.life / 0.22) * 0.4);
      r.sprite(spr.get(flip, false), g.x + this.w / 2 - (flip ? spr.w - spr.ox : spr.ox), g.y + this.h - (spr.oy + 1));
    }
    r.setAlpha(1);
    if (this.phase >= 2 && this.alive) {
      r.setAlpha(0.16);
      r.circle(this.ix(alpha) + this.w / 2, this.iy(alpha) + this.h / 2, 18, PAL.neonPink);
      r.setAlpha(1);
    }
    if (this.sm.is('transition') && Math.floor(this.sm.time * 20) % 2 === 0) {
      this.flashTimer = Math.max(this.flashTimer, 0.02);
    }
    super.render(r, alpha);
  }

  renderRockets(r, alpha, time) {
    // Yatay kılıç atılması uyarı çizgisi
    if (this.sm.is('dashWarn') && this.alive) {
      const on = Math.floor(time * 18) % 2 === 0;
      const col = this.phase >= 2 ? PAL.neonPink : PAL.neonCyan;
      const w = Math.max(8, Math.round(this.warnX1 - this.warnX0));
      r.setAlpha(on ? 0.85 : 0.35);
      r.rect(Math.round(this.warnX0), Math.round(this.warnY) - 1, w, 2, on ? PAL.white : col);
      r.rect(Math.round(this.warnX0), Math.round(this.warnY) - 7, w, 1, col);
      r.rect(Math.round(this.warnX0), Math.round(this.warnY) + 6, w, 1, col);
      r.setAlpha(1);
    }
    // Tepeden dalış dikey uyarı çizgisi
    if (this.sm.is('diveHover') && this.alive) {
      const on = Math.floor(time * 18) % 2 === 0;
      const dx = Math.round(this.diveX);
      const y0 = Math.round(this.bottom);
      const h = Math.max(8, Math.round(this.groundLevel - y0));
      r.setAlpha(on ? 0.85 : 0.35);
      r.rect(dx - 1, y0, 3, h, on ? PAL.white : PAL.neonPink);
      r.rect(dx - 11, this.groundLevel - 2, 23, 2, on ? PAL.neonPink : PAL.yellow);
      r.setAlpha(1);
    }
  }
}
