// Mini boss (Bölüm 6 Fabrika, doğu-üst döküm arenası): USTABAŞI
// Saldırılar (hepsi uyarılı):
//   ANAHTAR VURUŞU — dev anahtarı yere indirir; iki yana KIVILCIM dalgaları yollar (zıpla), sonra savunmasız.
//   İŞÇİ ÇAĞIR     — düdük çalar, arena kenarlarından haydut işçiler gelir (aynı anda en çok 2; faz 2'de 3).
//   SAVURMA        — yakındaki oyuncuya geniş yatay anahtar savurması.
// Faz 2 (can %50 altı) ÖFKE: kaynak maskesi iner, daha hızlı yürür, kıvılcımlar çift dalga ve daha hızlı,
//   uyarılı DÖNEN ANAHTAR (sonunda başı döner: savunmasız).
// Fabrika bantları arenada zaten aralıklarla ters döner (Factory betiği) — boss da bandın etkisindedir.

import { MiniBoss } from './MiniBoss.js';
import { bus } from '../../core/EventBus.js';
import { rng } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';

const C = CONFIG.COMBAT;
const K = CONFIG.MINI_BOSSES.FOREMAN;

const SLAM = {
  name: 'foremanSlam', damage: K.SLAM_DAMAGE, box: { fx: 6, fy: 12, w: 40, h: 32 },
  active: [0.04, 0.16], total: 0.6,
  knockX: 260, knockY: 220, stun: 0.5, hitstop: C.HITSTOP_FINISHER, shake: 0.45, heavy: true,
};

const SWING = {
  name: 'foremanSwing', damage: K.SWING_DAMAGE, box: { fx: 2, fy: 8, w: 56, h: 22 },
  active: [0.06, 0.2], total: 0.55,
  knockX: 220, knockY: 150, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.3, heavy: true,
};

const SPIN = {
  name: 'foremanSpin', damage: K.SPIN_DAMAGE, box: { fx: 0, fy: 8, w: 68, h: 30 }, centered: true,
  active: [0, 99], total: 99,
  knockX: 210, knockY: 170, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.3, heavy: true, radial: true,
};

const SPARK = {
  type: 'shock', speed: K.SPARK_SPEED, w: 14, h: 10, life: 1.8, pierce: false, gravity: 0,
  def: { name: 'spark', damage: K.SPARK_DAMAGE, knockX: 150, knockY: 240, stun: 0.35, hitstop: 0.04, shake: 0.25, heavy: true },
};

const loop = (frames, fps = 1) => ({ frames, fps, loop: true });
const ANIMS = {
  idle: loop(['idle0', 'idle1'], 3), walk: loop(['walk0', 'walk1'], 6), windup: loop(['windup']), slam: loop(['slam']),
  swingBack: loop(['swingBack']), swing: loop(['swing']), spin: loop(['spin0', 'spin1'], 14), call: loop(['call']),
  dizzy: loop(['dizzy']), hurt: loop(['hurt']), air: loop(['hurt']), down: loop(['hurt']),
};

const STATES = {
  walk: {
    enter(e) {
      e.anim.play('idle');
    },
    update(e, dt) {
      e.face();
      const speed = e.phase === 1 ? K.SPEED : K.SPEED2;
      if (e.dist > 42) {
        e.walkToward(dt, speed, 260);
        e.anim.play('walk');
      } else {
        e.brake(dt, 600);
        e.anim.play('idle');
      }
      if (e.cooldown <= 0 && e.player.alive) {
        const a = e.pickAttack();
        if (a) e.sm.change(a);
      }
    },
  },

  // ---------------- Anahtar vuruşu + kıvılcım ----------------
  slamWind: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = e.phase === 1 ? K.SLAM_WINDUP : K.SLAM_WINDUP2;
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= (e.phase === 1 ? K.SLAM_WINDUP : K.SLAM_WINDUP2)) e.sm.change('slam');
    },
  },

  slam: {
    enter(e) {
      e.startAttack(SLAM);
      e.vx = e.facing * 90;
      e.anim.play('slam', true);
      e.waves = 0;
    },
    update(e, dt) {
      e.brake(dt, 500);
      e.updateAttack(e.sm.time);
      if (e.waves === 0 && e.sm.time >= 0.06) {
        e.waves = 1;
        e.spark();
      }
      if (e.phase === 2 && e.waves === 1 && e.sm.time >= 0.42) {
        e.waves = 2;
        e.spark();
      }
      if (e.sm.time >= SLAM.total) {
        e.attack = null;
        e.sm.change('slamRest');
      }
    },
  },

  slamRest: {
    enter(e) {
      e.anim.play('idle', true);
      e.vulnMult = 1.2;
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= K.SLAM_RECOVER) {
        e.vulnMult = 1;
        e.endAttack(K.COOLDOWN[0], K.COOLDOWN[1]);
        e.sm.change('walk');
      }
    },
  },

  // ---------------- İşçi çağır ----------------
  callWind: {
    enter(e) {
      e.anim.play('call', true);
      e.telegraph = K.CALL_WINDUP;
      bus.emit('boss:summon', { boss: e });
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= K.CALL_WINDUP) e.sm.change('call');
    },
  },

  call: {
    enter(e) {
      e.anim.play('idle', true);
      e.callWorkers();
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= 0.5) {
        e.endAttack(0.7, 1.1);
        e.sm.change('walk');
      }
    },
  },

  // ---------------- Savurma ----------------
  swingWind: {
    enter(e) {
      e.face();
      e.anim.play('swingBack', true);
      e.telegraph = K.SWING_WINDUP;
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= K.SWING_WINDUP) e.sm.change('swing');
    },
  },

  swing: {
    enter(e) {
      e.startAttack(SWING);
      e.vx = e.facing * 100;
      e.anim.play('swing', true);
      bus.emit('boss:punch', { x: e.cx + e.facing * 34, y: e.cy });
    },
    update(e, dt) {
      e.brake(dt, 500);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= SWING.total + 0.15) {
        e.endAttack(K.COOLDOWN[0], K.COOLDOWN[1]);
        e.sm.change('walk');
      }
    },
  },

  // ---------------- Faz 2: dönen anahtar ----------------
  spinWind: {
    enter(e) {
      e.face();
      e.anim.play('swingBack', true);
      e.telegraph = K.SPIN_WINDUP;
      bus.emit('boss:dashWind', { boss: e });
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= K.SPIN_WINDUP) e.sm.change('spin');
    },
  },

  spin: {
    enter(e) {
      e.anim.play('spin', true);
      e.spinT = 0;
    },
    update(e, dt) {
      e.face();
      e.vx = Math.sign(e.dx) * K.SPIN_SPEED;
      e.spinT -= dt;
      if (e.spinT <= 0) {
        e.spinT = 0.4;
        e.startAttack(SPIN);
        e.updateAttack(0);
      }
      if (e.sm.time >= K.SPIN_TIME) {
        e.attack = null;
        e.sm.change('dizzy');
      }
    },
  },

  dizzy: {
    enter(e) {
      e.anim.play('dizzy', true);
      e.vulnMult = K.VULN;
      e.vx *= 0.3;
    },
    update(e, dt) {
      e.brake(dt, 400);
      if (e.sm.time >= K.SPIN_DIZZY) {
        e.vulnMult = 1;
        e.spinCd = 7;
        e.endAttack(K.COOLDOWN[0], K.COOLDOWN[1]);
        e.sm.change('walk');
      }
    },
  },
};

export class Foreman extends MiniBoss {
  constructor(x, groundY, bank) {
    super(x, groundY, bank, {
      type: 'foreman', w: K.W, h: K.H, hp: K.HP, speed: K.SPEED, sprite: 'foreman1', anims: ANIMS,
    }, STATES, 'walk', { name: K.NAME, phase2Text: 'OFKE!' });
    this.lastAttack = '';
    this.callCd = 3;
    this.spinCd = 3;
    this.waves = 0;
    this.spinT = 0;
  }

  spritePrefix() {
    return `foreman${this.phase}`;
  }

  onPhase2() {
    this.lastAttack = '';
    this.callCd = 1.5;
    this.spinCd = 2;
  }

  pickAttack() {
    const maxW = this.phase === 1 ? K.CALL_MAX : K.CALL_MAX2;
    if (this.phase === 2 && this.spinCd <= 0 && this.dist < 160) return this._choose('spinWind');
    if (this.callCd <= 0 && this.summonCount() < maxW) return this._choose('callWind');
    if (this.dist < 56) {
      const a = rng.pick(['slamWind', 'swingWind'].filter((n) => n !== this.lastAttack));
      return this._choose(a);
    }
    if (this.dist < 160) return this._choose('slamWind');
    return null;
  }

  _choose(name) {
    this.lastAttack = name;
    if (name === 'callWind') this.callCd = K.CALL_CD;
    return name;
  }

  /** Yere inen anahtarın iki yana kıvılcım dalgaları (zeminde ilerler; zıplayarak aşılır). */
  spark() {
    const spec = this.phase === 1 ? SPARK : { ...SPARK, speed: K.SPARK_SPEED2 };
    for (const dir of [-1, 1]) this.world.projectiles.spawn(spec, this.cx + dir * 24, this.bottom - 6, dir, 'enemy', this);
    bus.emit('boss:slam', { x: this.cx + this.facing * 22, y: this.bottom });
  }

  /** Arena kenarlarından haydut işçiler (en çok `max` canlı). */
  callWorkers() {
    const maxW = this.phase === 1 ? K.CALL_MAX : K.CALL_MAX2;
    const need = Math.max(0, maxW - this.summonCount());
    const [mn, mx] = this.range();
    for (let i = 0; i < need; i++) {
      const left = (i + (this.player.cx < this.cx ? 1 : 0)) % 2 === 0;
      const m = this.world.spawnEnemy('thug', left ? mn + 4 : mx - 4, this.bottom, { arena: this.arena });
      if (m) {
        m.summonedBy = this;
        m.aggro = true;
      }
    }
  }

  update(dt, world) {
    if (this.callCd > 0) this.callCd -= dt;
    if (this.spinCd > 0) this.spinCd -= dt;
    super.update(dt, world);
  }
}
