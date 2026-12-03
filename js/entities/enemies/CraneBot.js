// Mini boss (Bölüm 10 Liman, iskele sonu): VİNÇ OPERATÖRÜ ROBOT
// Saldırılar (hepsi uyarılı):
//   KONTEYNER YAĞMURU — vinç kancası konteynerleri bırakır; düşecek yerde önce zemin gölgesi / ok görünür.
//   MANYETİK ÇEKİM    — mıknatıs yer boyunca elektrik alanı yayar; ZIPLAYAN oyuncu çekilmez (kaçırırsa robot
//                       aşırı ısınır). Çekilen oyuncuya kısa süre sonra elektrik boşalması (yarıçapı işaretli).
//   VİNÇ SAVURMA      — yakına gelene geniş kol süpürmesi.
// Her manyetik/ağır saldırı serisinden sonra AŞIRI ISINMA: robot hareketsiz, buhar çıkarır, hasar çarpanı yüksek.
// Faz 2 (can %50 altı): turuncu kasa, 5 konteyner, boşalma sonrası ek konteyner serisi, kısa soğuma.
// Liman geri sayımı bu dövüş sırasında durur (LevelScene / LevelFeatures timer.paused).

import { MiniBoss } from './MiniBoss.js';
import { bus } from '../../core/EventBus.js';
import { rng } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';
import { MINIBOSS_PAL } from '../../gfx/Palette.js';

const C = CONFIG.COMBAT;
const K = CONFIG.MINI_BOSSES.CRANEBOT;
const P = MINIBOSS_PAL.cranebot;

const SWING = {
  name: 'craneSwing', damage: K.SWING_DAMAGE, box: { fx: 4, fy: 10, w: 60, h: 20 },
  active: [0.06, 0.2], total: 0.5,
  knockX: 230, knockY: 160, stun: 0.45, hitstop: C.HITSTOP_HEAVY, shake: 0.3, heavy: true,
};

const ZAP = {
  name: 'craneZap', damage: K.ZAP_DAMAGE, box: { fx: 0, fy: 4, w: K.ZAP_W, h: 40 }, centered: true,
  active: [0.02, 0.22], total: 0.45,
  knockX: 240, knockY: 260, stun: 0.5, hitstop: C.HITSTOP_HEAVY, shake: 0.4, heavy: true, radial: true,
};

const CONTAINER_HIT = {
  name: 'containerDrop', damage: K.DROP_DAMAGE, box: { fx: 0, fy: 0, w: 28, h: 18 },
  active: [0, 0.3], total: 0.3,
  knockX: 200, knockY: 260, stun: 0.5, hitstop: C.HITSTOP_HEAVY, shake: 0.35, heavy: true, radial: true,
};

const loop = (frames, fps = 1) => ({ frames, fps, loop: true });
const ANIMS = {
  idle: loop(['idle0', 'idle1'], 3), walk: loop(['walk0', 'walk1'], 6), windup: loop(['windup']), drop: loop(['drop']),
  magnet: loop(['magnet']), zap: loop(['zap']), swing: loop(['swing']), overheat: loop(['overheat']),
  hurt: loop(['hurt']), air: loop(['hurt']), down: loop(['hurt']),
};

const STATES = {
  patrol: {
    enter(e) {
      e.anim.play('idle');
    },
    update(e, dt) {
      e.face();
      const d = e.dist;
      const cornered = e.clamped === -Math.sign(e.dx);
      if (d > 150) {
        e.walkToward(dt, K.SPEED, 240);
        e.anim.play('walk');
      } else if (d < 76 && !cornered) {
        e.walkAway(dt, K.SPEED, 240);
        e.anim.play('walk');
      } else {
        e.brake(dt, 600);
        e.anim.play('idle');
      }
      if (e.cooldown <= 0 && e.player.alive) e.sm.change(e.pickAttack());
    },
  },

  // ---------------- Konteyner yağmuru ----------------
  dropWind: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = K.DROP_WINDUP;
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= K.DROP_WINDUP) e.sm.change('drop');
    },
  },

  drop: {
    enter(e) {
      e.anim.play('drop', true);
      e.dropEnd = e.dropContainers(e.chain);
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= e.dropEnd) {
        if (e.chain) {
          e.chain = false;
          e.sm.change('overheat');
        } else {
          e.endAttack(K.COOLDOWN[0], K.COOLDOWN[1]);
          e.sm.change('patrol');
        }
      }
    },
  },

  // ---------------- Manyetik çekim ----------------
  magnetWind: {
    enter(e) {
      e.face();
      e.anim.play('magnet', true);
      e.telegraph = K.MAGNET_WINDUP;
    },
    update(e, dt) {
      e.brake(dt, 600);
      e.face();
      if (e.sm.time >= K.MAGNET_WINDUP) e.sm.change('pull');
    },
  },

  pull: {
    enter(e) {
      e.anim.play('magnet', true);
      const p = e.player;
      // Yalnız yerdeki ve menzildeki oyuncu çekilir: ZIPLAYAN kaçar
      const ok = p.alive && p.onGround && e.dist <= K.MAGNET_RANGE && !p.sm.is('hooked')
        && p.startHook(e, { pullSpeed: K.PULL_SPEED, maxTime: K.PULL_MAX, stopDist: K.PULL_STOP, recover: K.PULL_RECOVER });
      e.caught = !!ok;
      bus.emit('miniboss:magnet', { x: e.cx, y: e.cy, caught: e.caught });
      if (!ok) {
        e.overheatTime = K.OVERHEAT_MISS;
        e.sm.change('overheat');
      }
    },
    update(e, dt) {
      e.brake(dt, 600);
      e.face();
      if ((e.sm.time > 0.12 && !e.player.sm.is('hooked')) || e.sm.time >= 1.6) e.sm.change('zapWind');
    },
  },

  zapWind: {
    enter(e) {
      e.face();
      e.anim.play('magnet', true);
      e.telegraph = K.ZAP_WINDUP;
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= K.ZAP_WINDUP) e.sm.change('zap');
    },
  },

  zap: {
    enter(e) {
      e.startAttack(ZAP);
      e.anim.play('zap', true);
      bus.emit('miniboss:zap', { x: e.cx, y: e.bottom - 10 });
    },
    update(e, dt) {
      e.brake(dt, 600);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= ZAP.total) {
        e.attack = null;
        if (e.phase === 2) {
          e.chain = true;
          e.sm.change('drop');
        } else e.sm.change('overheat');
      }
    },
  },

  // ---------------- Vinç savurma ----------------
  swingWind: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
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
      e.vx = e.facing * 70;
      e.anim.play('swing', true);
      bus.emit('boss:punch', { x: e.cx + e.facing * 34, y: e.cy });
    },
    update(e, dt) {
      e.brake(dt, 500);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= SWING.total + 0.2) {
        e.endAttack(K.COOLDOWN[0], K.COOLDOWN[1]);
        e.sm.change('patrol');
      }
    },
  },

  // ---------------- Aşırı ısınma: savunmasız ----------------
  overheat: {
    enter(e) {
      e.anim.play('overheat', true);
      e.vulnMult = K.VULN;
      e.steamT = 0;
      e.heatTime = e.overheatTime ?? (e.phase === 1 ? K.OVERHEAT : K.OVERHEAT2);
      e.overheatTime = null;
      bus.emit('miniboss:overheat', { boss: e, x: e.cx, y: e.cy });
    },
    update(e, dt) {
      e.brake(dt, 600);
      e.steamT -= dt;
      if (e.steamT <= 0) {
        e.steamT = 0.16;
        bus.emit('miniboss:steam', { x: e.cx + rng.range(-8, 8), y: e.y + 4 });
      }
      if (e.sm.time >= e.heatTime) {
        e.vulnMult = 1;
        e.endAttack(K.COOLDOWN[0], K.COOLDOWN[1]);
        e.sm.change('patrol');
      }
    },
  },
};

export class CraneBot extends MiniBoss {
  constructor(x, groundY, bank) {
    super(x, groundY, bank, {
      type: 'cranebot', w: K.W, h: K.H, hp: K.HP, speed: K.SPEED, sprite: 'cranebot1', anims: ANIMS,
    }, STATES, 'patrol', { name: K.NAME, phase2Text: 'ASIRI YUKLENME!' });
    this.lastAttack = '';
    this.chain = false;
    this.caught = false;
    this.dropEnd = 0;
    this.overheatTime = null;
    this.heatTime = 0;
    this.steamT = 0;
  }

  spritePrefix() {
    return `cranebot${this.phase}`;
  }

  onPhase2() {
    this.lastAttack = '';
  }

  pickAttack() {
    if (this.dist < K.SWING_RANGE && rng.chance(0.55)) {
      this.lastAttack = 'swingWind';
      return 'swingWind';
    }
    const opts = ['dropWind', 'magnetWind'].filter((n) => n !== this.lastAttack);
    const a = rng.pick(opts);
    this.lastAttack = a;
    return a;
  }

  /** Konteynerler: biri oyuncunun üstüne, diğerleri yanlara (gölge uyarılı). Dönen değer: serinin bitiş süresi. */
  dropContainers(quick) {
    const n = this.phase === 1 ? K.DROP_COUNT : K.DROP_COUNT2;
    const count = quick ? 3 : n;
    const warn = quick ? K.DROP_WARN * 0.85 : K.DROP_WARN;
    const xs = this.spreadXs(count, this.player.cx, 34, 31);
    xs.forEach((x, i) => {
      this.addZone({
        kind: 'container', x, w: 28, h: 18, warn: warn + i * 0.14, fall: K.DROP_FALL, active: 0.3,
        dropH: 190, skin: i, def: CONTAINER_HIT,
      });
    });
    bus.emit('miniboss:drop', { x: this.cx, y: this.cy, count: xs.length });
    return warn + xs.length * 0.14 + K.DROP_FALL + 0.3 + K.DROP_HOLD * 0.4;
  }

  renderExtra(r, alpha, ix, iy) {
    super.renderExtra(r);
    const gy = Math.round(this.bottom) - 1;
    if (this.sm.is('magnetWind')) {
      // Elektrik alanı: zemin boyunca genişleyen kıvılcım çizgileri (menzil içinde ZIPLA!)
      const k = this.sm.time / K.MAGNET_WINDUP;
      const reach = K.MAGNET_RANGE * (0.3 + 0.7 * k);
      for (let d = 22, i = 0; d < reach; d += 8, i++) {
        const on = (Math.floor(this.rt * 16) + i) % 2 === 0;
        for (const s of [-1, 1]) r.rect(Math.round(this.cx + s * d), gy - (on ? 1 : 0), 4, on ? 2 : 1, on ? P.arc : P.arcCore);
      }
      const mx = Math.round(this.cx + this.facing * 30);
      const my = Math.round(this.bottom - 24);
      r.line(mx, my, mx + this.facing * 3, my + 6, P.arc);
      r.line(mx + this.facing * 3, my + 6, mx - this.facing * 2, my + 12, P.arcCore);
    }
    if (this.sm.is('zapWind')) {
      // Boşalma yarıçapı: iki kenar işareti yanıp söner
      const on = Math.floor(this.rt * 16) % 2 === 0;
      const hw = Math.round(K.ZAP_W / 2);
      for (const s of [-1, 1]) {
        r.rect(Math.round(this.cx + s * hw), gy - 30, 1, 30, on ? P.arcCore : P.arc);
        r.rect(Math.round(this.cx + s * hw) - 1, gy - 1, 3, 2, on ? P.heatLight : P.arc);
      }
    }
    if (this.sm.is('zap')) {
      const hw = Math.round(K.ZAP_W / 2);
      for (let i = 0; i < 8; i++) {
        const x = Math.round(this.cx - hw + (i * K.ZAP_W) / 7);
        r.rect(x, gy - 14 - (i % 3) * 6, 1, 14 + (i % 3) * 6, i % 2 ? P.arc : P.arcCore);
      }
    }
  }
}
