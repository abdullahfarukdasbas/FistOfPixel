// Zırhlı Kalkancı: boydan boya çelik kalkanla ilerleyen ağır düşman.
// Savunma: önden gelen hafif vuruşlar ve mermiler büyük ölçüde (x0.2) azalır, sendelemez.
//   Kalkanı kıranlar: ARKADAN vurmak (ağır gövde yavaş döner), kalkan kıran vuruşlar (tekme, aparkat,
//   hücum yumruğu, yere çakılma) ve ZIPLAYARAK ÜSTTEN vuruş. Kırılınca uzun süre sersemler.
// Saldırı: kalkanı başının üstüne kaldırır (0,6 sn uyarı), sonra yere çakar → önde yerde ilerleyen
//   şok dalgası. Yerdeki oyuncu hasar alır ve sersemler; havadaki (zıplayan) oyuncuya dalga değmez.
//   Kalkan yerdeyken önden savunmasızdır (dalgadan kaçıp cezalandırma penceresi).

import { EnemyBase, makeAnims } from './EnemyBase.js';
import { AttackInstance } from '../../combat/Hitbox.js';
import { bus } from '../../core/EventBus.js';
import { CONFIG } from '../../config.js';
import { PAL, ENEMY_PAL } from '../../gfx/Palette.js';

const C = CONFIG.COMBAT;
const X = CONFIG.ENEMIES_EXTRA.SHIELDBEARER;
const WAVE_W = 16;

/** Şok dalgası: oyuncuyu sersemletir (Player.receiveHit → def.playerStun, yalnız yerdeyken). */
const SLAM_WAVE = {
  name: 'shieldWave', damage: X.SLAM_DAMAGE, box: { fx: 0, fy: 0, w: WAVE_W, h: X.WAVE_H },
  active: [0, 99], total: 99,
  knockX: 80, knockY: 0, stun: 0.3, hitstop: C.HITSTOP_HEAVY, shake: 0.3, heavy: true, radial: true,
  playerStun: X.SLAM_STUN,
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
        e.walkToward(dt, e.cfg.speed, 200);
        return;
      }
      if (e.dist > X.TRIGGER_RANGE * 0.5) {
        e.walkToward(dt, e.cfg.speed, 400);
        e.anim.play('walk');
      } else {
        e.brake(dt);
        e.anim.play('block');
      }
      if (e.cooldown <= 0 && e.dist < X.TRIGGER_RANGE && Math.abs(e.dy) < 26 && e.player.alive && e.tryTakeToken()) {
        e.sm.change('raise');
      }
    },
  },

  // Kalkanı kaldırma (telegraph): bu sırada kalkan başın üstünde, önden hâlâ korumalı
  raise: {
    enter(e) {
      e.facing = e.dx >= 0 ? 1 : -1;
      e.anim.play('windup', true);
      e.telegraph = X.WINDUP;
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= X.WINDUP) e.sm.change('slam');
    },
  },

  // Kalkan yere çakılır: şok dalgası doğar, kalkan inik → önden savunmasız
  slam: {
    enter(e) {
      e.anim.play('attack', true);
      e.spawnWave();
      bus.emit('enemy:shockwave', { enemy: e, x: e.cx + e.facing * 12, y: e.bottom, facing: e.facing });
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= X.SLAM_RECOVER) {
        e.endAttack(X.COOLDOWN[0], X.COOLDOWN[1]);
        e.sm.change('chase');
      }
    },
  },

  // Kalkan kırıldı: savunmasız ve sersem
  stagger: {
    enter(e) {
      e.anim.play('stagger', true);
      e.attack = null;
      e.telegraph = 0;
    },
    update(e, dt) {
      if (e.onGround) e.brake(dt, 500);
      if (e.sm.time >= X.STAGGER) e.sm.change('chase');
    },
  },

  // Kalkana vuruş tepkisi
  blockHit: {
    enter(e) {
      e.anim.play('block', true);
    },
    update(e, dt) {
      e.brake(dt, 400);
      if (e.sm.time >= 0.16) e.sm.change('chase');
    },
  },
};

export class Shieldbearer extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'shieldbearer', w: X.W, h: X.H, hp: X.HP, speed: X.SPEED, sprite: 'shieldbearer',
      anims: makeAnims({
        block: { frames: ['block'], fps: 1, loop: true },
        stagger: { frames: ['stagger'], fps: 1, loop: true },
      }),
      gold: [8, 12], healChance: 0.3, ammoChance: 0.2, knockMult: 0.35, launchMult: 0.8, stunMult: 0.6, aggroRange: 230,
      nav: { cooldown: 1.8, airSpeed: 90, range: 60 },
    }, bank, STATES, 'chase');
    this.turnTimer = 0;
    this.shieldFlash = 0;
    this.wave = null;       // { src, x, dir, dist }
  }

  /** Ağır gövde yavaş döner: oyuncu arkasına geçince TURN_DELAY boyunca sırtı açık kalır. */
  face() {
    if (!this.player || Math.abs(this.dx) <= 2) return;
    const want = this.dx > 0 ? 1 : -1;
    if (want === this.facing) {
      this.turnTimer = 0;
      return;
    }
    this.turnTimer += 1 / 60;
    if (this.turnTimer >= X.TURN_DELAY) {
      this.facing = want;
      this.turnTimer = 0;
    }
  }

  /** Kalkan önde ve kaldırılmış / hazır mı. */
  shieldUp() {
    return this.alive && this.sm.is('spawn', 'chase', 'raise', 'blockHit');
  }

  /** Yalnızca kalkan kırılınca / sersemken havaya savrulabilir. */
  canLaunch() {
    return this.sm.is('stagger', 'air');
  }

  /** Bu vuruş zıplayarak, üstten mi geldi (oyuncu havada, mermi değil). */
  _fromAbove(hit) {
    const a = hit.attacker;
    return !!a && a !== this && a.team === 'player' && a.onGround === false && !(hit.source && hit.source.isProjectile);
  }

  /** Dalga kutusu: yerde ilerleyen alçak şerit. */
  spawnWave() {
    const src = new AttackInstance(this, SLAM_WAVE, 'enemy');
    src.originX = this.cx;
    this.wave = { src, x: this.cx + this.facing * 8, dir: this.facing, dist: 0 };
    this._placeWave();
    this.extraSources.push(src);
  }

  _placeWave() {
    const w = this.wave;
    w.src.box = { x: w.x - WAVE_W / 2, y: this.bottom - X.WAVE_H, w: WAVE_W, h: X.WAVE_H };
  }

  receiveHit(hit) {
    if (!this.canBeHit()) return false;
    if (this.shieldUp() && !hit.fromBehind) {
      if (hit.breaksGuard || this._fromAbove(hit)) return this._guardBreak(hit);
      // Önden hafif vuruş / mermi: kalkan emer (büyük ölçüde azaltılmış hasar), sendeletmez
      hit.damage = Math.max(1, Math.round(hit.damage * X.FRONT_MULT));
      hit.blockedFront = true;
      this.hp = Math.max(0, this.hp - hit.damage);
      this.flashTimer = 0.05;
      this.shieldFlash = 0.12;
      this.hpShow = 2.5;
      this.aggro = true;
      bus.emit('enemy:hit', { enemy: this, hit });
      bus.emit('enemy:block', { enemy: this, x: hit.x, y: hit.y, dir: hit.dir });
      if (this.hp <= 0) {
        this.die(hit);
        return true;
      }
      if (!this.sm.is('raise')) {
        this.vx = hit.dir * 30;
        if (this.sm.is('chase')) this.sm.change('blockHit');
      }
      return true;
    }
    return super.receiveHit(hit);
  }

  _guardBreak(hit) {
    this.hp = Math.max(0, this.hp - hit.damage);
    this.flashTimer = 0.12;
    this.hpShow = 2.5;
    this.aggro = true;
    bus.emit('enemy:hit', { enemy: this, hit });
    bus.emit('enemy:guardbreak', { enemy: this, x: this.cx + this.facing * 8, y: this.cy });
    if (this.hp <= 0) {
      this.die(hit);
      return true;
    }
    this.attack = null;
    this.telegraph = 0;
    this.hasToken = false;
    this.vx = hit.knockX * 0.3;
    if (hit.launcher) {
      this.vy = -hit.knockY * 0.55;
      this.onGround = false;
    }
    this.sm.change('stagger');
    return true;
  }

  die(hit) {
    this.wave = null;
    super.die(hit);
  }

  hasPendingFx() {
    return !!this.wave;
  }

  update(dt, world) {
    if (this.shieldFlash > 0) this.shieldFlash -= dt;
    const w = this.wave;
    if (w) {
      const step = X.WAVE_SPEED * dt;
      w.x += w.dir * step;
      w.dist += step;
      const blocked = world.physics.solidAtPixel(w.x + w.dir * WAVE_W / 2, this.bottom - 4);
      const pl = world.player;
      if (w.dist >= X.WAVE_RANGE || blocked || !w.src.alive) {
        w.src.alive = false;
        w.src.box = null;
        this.wave = null;
      } else {
        this._placeWave();
        // Havadaki (zıplayan) oyuncuya dalga değmez
        if (pl && !pl.onGround) w.src.box = null;
      }
    }
    // Dalga kaynağı yalnız yaşıyken listede kalır
    this.extraSources = this.extraSources.filter((s) => s.alive);
    super.update(dt, world);
  }

  /** Dalganın görseli: yerde ilerleyen toz/çatlak şeridi + kalkan parlaması. */
  renderExtra(r, alpha, ix, iy) {
    const E = ENEMY_PAL.shieldbearer;
    if (this.shieldFlash > 0) {
      const sx = Math.round(ix + this.w / 2 + this.facing * 9);
      r.rect(sx - 1, Math.round(iy + 6), 3, 14, PAL.white);
    }
    const w = this.wave;
    if (!w || !this.alive) return;
    const gy = Math.round(this.bottom);
    const x0 = Math.round(w.x - WAVE_W / 2);
    const t = Math.floor(w.dist / 6) % 2;
    r.rect(x0, gy - X.WAVE_H, WAVE_W, X.WAVE_H, E.waveEdge);
    r.rect(x0 + 2, gy - X.WAVE_H + 2, WAVE_W - 4, X.WAVE_H - 3, E.waveCore);
    for (let i = 0; i < 4; i++) r.rect(x0 + i * 4 + t * 2, gy - X.WAVE_H - 2 + (i % 2), 2, 2, E.waveDust);
    // Çakılma noktasında kalan çatlak
    const bx = Math.round(this.cx + this.facing * 8);
    r.rect(bx - 2, gy - 1, 5, 1, E.waveEdge);
  }
}
