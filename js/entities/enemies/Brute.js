// Kalkanlı İri Yarı: yavaş, ağır, önden gelen hafif saldırıları ve mermileri kalkanla bloklar.
// Kalkanı kıran şeyler: ARKADAN vurmak, aparkat (W+J), 3. kombo tekmesi, ground slam
// (breaksGuard). Kalkan kırılınca uzun süre sersemler, bu sırada havaya savrulabilir.
// Saldırılar: ağır yumruk (kalkan iner → önden savunmasız an) ve omuz hücumu
// (duvara/arena kenarına çarparsa kendini sersemletir).

import { EnemyBase, makeAnims } from './EnemyBase.js';
import { bus } from '../../core/EventBus.js';
import { CONFIG } from '../../config.js';
import { PAL } from '../../gfx/Palette.js';

const C = CONFIG.COMBAT;
const PUNCH_WINDUP = 0.65;
const CHARGE_WINDUP = 0.75;
const CHARGE_SPEED = 170;
const CHARGE_TIME = 0.95;
const GUARDBREAK_TIME = 1.5;
const TURN_DELAY = 0.45;

const PUNCH = {
  name: 'brutePunch', damage: 12, box: { fx: 3, fy: 6, w: 20, h: 14 },
  active: [0.02, 0.15], total: 0.5,
  knockX: 230, knockY: 200, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.35, heavy: true,
};

const CHARGE = {
  name: 'bruteCharge', damage: 10, box: { fx: 0, fy: 2, w: 16, h: 26 },
  active: [0, CHARGE_TIME], total: CHARGE_TIME,
  knockX: 260, knockY: 220, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.35, heavy: true,
};

const STATES = {
  stalk: {
    enter(e) {
      e.anim.play('walk');
    },
    update(e, dt) {
      if (!e.aggro) {
        e.brake(dt);
        e.anim.play('idle');
        return;
      }
      e.face();
      if (e.navigate(dt)) return;
      if (!e.onGround) {
        e.walkToward(dt, e.cfg.speed, 200);
        return;
      }
      const d = e.dist;
      if (e.cooldown <= 0 && e.player.alive && Math.abs(e.dy) < 30) {
        if (d < 34 && e.tryTakeToken()) return e.sm.change('windup');
        if (d > 70 && d < 220 && e.tryTakeToken()) return e.sm.change('chargeWind');
      }
      if (d > 26) {
        e.walkToward(dt, e.cfg.speed, 400);
        e.anim.play('walk');
      } else {
        e.brake(dt);
        e.anim.play('block');
      }
    },
  },

  windup: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = e.tune.punchWindup;
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= e.tune.punchWindup) e.sm.change('punch');
    },
  },

  punch: {
    enter(e) {
      e.startAttack(e.tune.punch);
      e.vx = e.facing * 50;
      e.anim.play('attack', true);
    },
    update(e, dt) {
      e.brake(dt, 400);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= e.tune.punch.total) {
        e.endAttack(1.6 * e.tune.cdMult, 2.4 * e.tune.cdMult);
        e.sm.change('stalk');
      }
    },
  },

  chargeWind: {
    enter(e) {
      e.face();
      e.anim.play('charge', true);
      e.telegraph = e.tune.chargeWindup;
      bus.emit('enemy:stomp', { enemy: e, x: e.cx, y: e.bottom });
    },
    update(e, dt) {
      e.brake(dt);
      // Hücumdan önce ayak sürtme titremesi
      e.shakeOffset = Math.floor(e.sm.time * 30) % 2 ? 1 : -1;
      if (e.sm.time >= e.tune.chargeWindup) e.sm.change('charge');
    },
    exit(e) {
      e.shakeOffset = 0;
    },
  },

  charge: {
    enter(e) {
      e.startAttack(e.tune.charge);
      e.anim.play('charge', true);
      e.chargeDust = 0;
    },
    update(e, dt) {
      e.vx = e.facing * e.tune.chargeSpeed;
      e.updateAttack(e.sm.time);
      e.chargeDust -= dt;
      if (e.chargeDust <= 0) {
        e.chargeDust = 0.08;
        bus.emit('enemy:step', { x: e.cx - e.facing * 6, y: e.bottom, dir: -e.facing });
      }
      const blocked = e.hitWall === e.facing || e.clamped === e.facing;
      if (blocked) {
        // Duvara çarptı: kendini sersemletir
        e.endAttack(1.2, 1.8);
        e.vx = -e.facing * 80;
        e.vy = -120;
        e.onGround = false;
        bus.emit('enemy:bonk', { enemy: e, x: e.cx + e.facing * 10, y: e.cy });
        e.staggerTime = 0.9;
        return e.sm.change('stagger');
      }
      if (e.sm.time >= e.tune.chargeTime) {
        e.endAttack(1.8 * e.tune.cdMult, 2.6 * e.tune.cdMult);
        e.sm.change('recover');
      }
    },
  },

  recover: {
    enter(e) {
      e.anim.play('idle');
    },
    update(e, dt) {
      e.brake(dt, 500);
      if (e.sm.time >= 0.45) e.sm.change('stalk');
    },
  },

  // Kalkan kırıldı / duvara çarptı: savunmasız
  stagger: {
    enter(e) {
      e.anim.play('stagger', true);
      e.attack = null;
      e.telegraph = 0;
    },
    update(e, dt) {
      if (e.onGround) e.brake(dt, 500);
      if (e.sm.time >= e.staggerTime) e.sm.change('stalk');
    },
  },

  // Kısa blok tepkisi (kalkana vuruş)
  blockHit: {
    enter(e) {
      e.anim.play('block', true);
    },
    update(e, dt) {
      e.brake(dt, 400);
      if (e.sm.time >= 0.18) e.sm.change('stalk');
    },
  },
};

export class Brute extends EnemyBase {
  /**
   * @param {object} [over]  alt sınıf ayarları (Paket A: Büyük Kalkanlı Şampiyon)
   * @param {object} [over.cfg]   EnemyBase yapılandırmasının üzerine yazılır
   * @param {object} [over.tune]  saldırı tanımları / süreleri (punch, charge, ...)
   */
  constructor(x, groundY, bank, over = {}) {
    super(x, groundY, {
      type: 'brute', w: 18, h: 32, hp: 90, speed: 28, sprite: 'brute',
      anims: makeAnims({
        block: { frames: ['block'], fps: 1, loop: true },
        charge: { frames: ['charge'], fps: 1, loop: true },
        stagger: { frames: ['stagger'], fps: 1, loop: true },
      }),
      gold: [8, 12], healChance: 0.35, ammoChance: 0.2, knockMult: 0.35, launchMult: 0.8, stunMult: 0.6, aggroRange: 230,
      nav: { cooldown: 1.8, airSpeed: 90, range: 60 },   // ağır: daha seyrek ve kısa zıplar
      ...(over.cfg || {}),
    }, bank, STATES, 'stalk');
    this.tune = {
      punch: PUNCH, charge: CHARGE,
      punchWindup: PUNCH_WINDUP, chargeWindup: CHARGE_WINDUP,
      chargeSpeed: CHARGE_SPEED, chargeTime: CHARGE_TIME,
      guardBreakTime: GUARDBREAK_TIME, turnDelay: TURN_DELAY, cdMult: 1,
      ...(over.tune || {}),
    };
    this.staggerTime = this.tune.guardBreakTime;
    this.shakeOffset = 0;
    this.shieldFlash = 0;
    this.turnTimer = 0;
  }

  /**
   * Ağır gövde yavaş döner: oyuncu arkasına geçince TURN_DELAY boyunca sırtı açık kalır
   * (üstünden atlayıp arkadan vurma stratejisi bu sayede işe yarar).
   */
  face() {
    if (!this.player || Math.abs(this.dx) <= 2) return;
    const want = this.dx > 0 ? 1 : -1;
    if (want === this.facing) {
      this.turnTimer = 0;
      return;
    }
    this.turnTimer += 1 / 60;
    if (this.turnTimer >= this.tune.turnDelay) {
      this.facing = want;
      this.turnTimer = 0;
    }
  }

  /** Kalkan önde mi (blok yapabilir durumlar). */
  shieldUp() {
    return this.alive && this.sm.is('spawn', 'stalk', 'windup', 'chargeWind', 'charge', 'blockHit', 'recover');
  }

  /** Yalnızca kalkan kırılınca / sersemken havaya savrulabilir. */
  canLaunch() {
    return this.sm.is('stagger', 'air');
  }

  isBlocking(hit) {
    if (!this.shieldUp()) return false;
    if (hit.fromBehind) return false;
    if (hit.breaksGuard && !hit.source.isProjectile) return false;
    return true;
  }

  /** CombatSystem blok bildirimi: kısa geri itilme ve kalkan parlaması. */
  onBlock(hit) {
    this.shieldFlash = 0.12;
    this.aggro = true;
    if (!this.sm.is('charge', 'windup', 'chargeWind')) {
      this.vx = hit.dir * 40;
      this.sm.change('blockHit');
    }
    bus.emit('enemy:block', { enemy: this, x: hit.x, y: hit.y, dir: hit.dir });
  }

  receiveHit(hit) {
    if (!this.canBeHit()) return false;
    // Kalkan kırıcı önden vuruş → guard break: uzun sersemleme
    if (this.shieldUp() && !hit.fromBehind && hit.breaksGuard) {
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
      this.staggerTime = this.tune.guardBreakTime;
      this.vx = hit.knockX * 0.3;
      if (hit.launcher) {
        // Aparkat kalkanı kırar VE hafifçe kaldırır
        this.vy = -hit.knockY * 0.55;
        this.onGround = false;
      }
      this.sm.change('stagger');
      return true;
    }
    // Arkadan veya sersemken: normal hasar (taban mantığı)
    const wasStagger = this.sm.is('stagger');
    const res = super.receiveHit(hit);
    if (res && wasStagger && this.alive && this.sm.is('hurt')) {
      // Sersemken alınan vuruş sersemlemeyi uzatmaz ama kısa tepki verir
      this.stun = Math.min(this.stun, 0.25);
    }
    return res;
  }

  update(dt, world) {
    if (this.shieldFlash > 0) this.shieldFlash -= dt;
    super.update(dt, world);
  }

  render(r, alpha) {
    const ox = this.shakeOffset;
    if (ox) this.prevX += ox, this.x += ox;
    super.render(r, alpha);
    if (ox) this.prevX -= ox, this.x -= ox;
  }

  renderExtra(r, alpha, ix, iy) {
    if (this.shieldFlash > 0 && this.shieldUp()) {
      const sx = Math.round(ix + this.w / 2 + this.facing * 9);
      r.rect(sx - 1, Math.round(iy + 4), 3, 16, PAL.white);
    }
  }
}
