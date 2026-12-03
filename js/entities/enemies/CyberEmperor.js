// FİNAL BOSS (Bölüm 8 taht odası): SİBER İMPARATOR — 3 fazlı
// Süper zırh: vuruşlar hasar verir ama onu sersemletmez/savurmaz.
//
// Faz 1 (%100–%66): enerji kılıcıyla 2'li kesik, yere vurup iki yana şok dalgası,
//                   kısa parlama uyarısıyla oyuncunun ARKASINA ışınlanma (+ hızlı kesik).
// Faz 2 (%66–%33): zırh çatlar, kızıl aura açılır. Havaya süzülüp yerde yakan tarayıcı
//                   lazer (çarpma noktasından zıplanır), yavaş takip eden plazma küreleri,
//                   sahada en fazla 2 Ninja/Nişancı çağırma. Faz 1 saldırıları da sürer.
// Faz 3 (%33–%0) AŞIRI YÜKLENME: ekran boyu jet-kesik (yatay uyarı çizgisi), arenanın iki
//                   kenarından içeri doğru sırayla yükselen enerji sütunları (zemin uyarısı),
//                   3 vuruşluk ardışık kombo (kesik → kesik → yükselen kesik + şok dalgası).
// Ölüm: uzun hit-stop + beyaz flaş, 3,4 sn zincirleme patlama ve ekran sarsıntısı,
//       ardından 'boss:defeated' → LevelScene gerçek Zafer (Kampanya Tamamlandı) ekranını açar.
// Tüm büyük saldırıların okunaklı uyarısı vardır (kafa üstü "!", zemin/çizgi işaretleri).

import { EnemyBase } from './EnemyBase.js';
import { SHOCKWAVE } from './Boss.js';
import { AttackInstance } from '../../combat/Hitbox.js';
import { bus } from '../../core/EventBus.js';
import { rng, clamp } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';

const C = CONFIG.COMBAT;

// Faz eşikleri (HUD can barında çentik olarak çizilir)
export const EMPEROR_PHASE_MARKS = [2 / 3, 1 / 3];

const AURA = { 2: '#ff3a2a', 3: '#ff7aff' };

// ---------------- Saldırı tanımları ----------------
const SLASH1 = {
  name: 'empSlash1', damage: 12, box: { fx: 4, fy: 8, w: 34, h: 26 },
  active: [0.02, 0.14], total: 0.34,
  knockX: 180, knockY: 160, stun: 0.35, hitstop: C.HITSTOP_HEAVY, shake: 0.35, heavy: true,
};
const SLASH2 = {
  name: 'empSlash2', damage: 14, box: { fx: 2, fy: 14, w: 38, h: 30 },
  active: [0.03, 0.16], total: 0.5,
  knockX: 260, knockY: 220, stun: 0.45, hitstop: C.HITSTOP_FINISHER, shake: 0.45, heavy: true,
};
const UPPER = {
  name: 'empUpper', damage: 15, box: { fx: 0, fy: -10, w: 30, h: 50 },
  active: [0.02, 0.18], total: 0.55,
  knockX: 120, knockY: 300, stun: 0.5, hitstop: C.HITSTOP_FINISHER, shake: 0.5, heavy: true,
};
const SLAM_HIT = {
  name: 'empSlam', damage: 12, box: { fx: 0, fy: 30, w: 48, h: 24 }, centered: true,
  active: [0, 0.06], total: 0.06,
  knockX: 160, knockY: 240, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.4, heavy: true, radial: true,
};
const JET = {
  name: 'empJet', damage: 14, box: { fx: -14, fy: 4, w: 44, h: 46 },
  active: [0, 9], total: 9,
  knockX: 300, knockY: 240, stun: 0.45, hitstop: C.HITSTOP_HEAVY, shake: 0.45, heavy: true,
};
const LASER_BURN = {
  name: 'empLaser', damage: 12, box: { fx: 0, fy: 0, w: 14, h: 22 },
  active: [0, 9], total: 9,
  knockX: 150, knockY: 230, stun: 0.35, hitstop: 0.05, shake: 0.3, heavy: true, radial: true,
};
const ORB_HIT = {
  name: 'empOrb', damage: 10, box: { fx: 0, fy: 0, w: 10, h: 10 },
  active: [0, 9], total: 9,
  knockX: 140, knockY: 200, stun: 0.35, hitstop: 0.04, shake: 0.25, heavy: true, radial: true,
};
const COLUMN_HIT = {
  name: 'empColumn', damage: 14, box: { fx: 0, fy: 0, w: 18, h: 120 },
  active: [0, 9], total: 9,
  knockX: 120, knockY: 300, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.35, heavy: true, radial: true,
};

const SHOCK = SHOCKWAVE;

// Faza göre denge
const TUNE = {
  1: { walk: 46, slashWind: 0.6, cd: [1.1, 1.6], recover: 0.7 },
  2: { walk: 54, slashWind: 0.5, cd: [0.9, 1.4], recover: 0.65 },
  3: { walk: 64, slashWind: 0.42, cd: [0.7, 1.1], recover: 0.55 },
};

// ---------------------------------------------------------------------------
// Özel saldırı nesneleri (kendi AttackInstance'ları ile 'extraSources' olur)
// ---------------------------------------------------------------------------

/** Tarayıcı lazer: önce zeminde yanıp sönen hedef, sonra çarpma noktası arenayı süpürür. */
class SweepLaser {
  constructor(boss, startX, dir, floorY, minX, maxX) {
    this.boss = boss;
    this.x = startX;
    this.dir = dir;
    this.floorY = floorY;
    this.minX = minX;
    this.maxX = maxX;
    this.state = 'warn';
    this.timer = 0.75;
    this.speed = 150;
    this.source = null;
    this.done = false;
  }

  update(dt) {
    if (this.state === 'warn') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = 'sweep';
        this.source = new AttackInstance(this.boss, LASER_BURN, 'enemy');
        bus.emit('emperor:laser', { x: this.x, y: this.floorY });
      }
      return;
    }
    if (this.state === 'sweep') {
      this.x += this.dir * this.speed * dt;
      this.source.box = { x: this.x - 7, y: this.floorY - 22, w: 14, h: 22 };
      this.source.originX = this.x - this.dir * 10;
      if (this.x < this.minX || this.x > this.maxX) {
        this.done = true;
        this.source.alive = false;
      }
    }
  }

  render(r, time) {
    const gx = Math.round(this.x);
    const gy = this.floorY;
    const b = this.boss;
    if (this.state === 'warn') {
      const on = Math.floor(time * 14) % 2 === 0;
      r.rect(gx - 8, gy - 2, 17, 2, on ? '#ff3a2a' : '#feae34');
      r.rect(gx, gy - 12, 1, 9, on ? '#ff3a2a' : '#feae34');
      r.setAlpha(0.35);
      r.line(b.handX, b.handY, gx, gy - 2, '#ff7088');
      r.setAlpha(1);
      return;
    }
    // Işın: elden zemindeki çarpma noktasına ince çizgi (yakmaz) + zeminde büyük alev (yakar)
    r.setAlpha(0.5);
    r.line(b.handX, b.handY, gx, gy - 4, '#ff2a4a');
    r.setAlpha(1);
    r.line(b.handX, b.handY, gx, gy - 4, '#ffe0e8');
    const f = Math.floor(time * 30) % 2;
    r.rect(gx - 7, gy - 22 + f, 14, 22 - f, '#ff2a4a');
    r.rect(gx - 4, gy - 18, 8, 18, '#ff9a5a');
    r.rect(gx - 2, gy - 12, 4, 12, '#ffe0e8');
    // Arkada bıraktığı yanık iz
    r.setAlpha(0.6);
    r.rect(this.dir > 0 ? gx - 30 : gx + 7, gy - 2, 23, 2, '#a81e10');
    r.setAlpha(1);
  }
}

/** Yavaş takip eden plazma küresi (3,5 sn takip eder, sonra düz süzülür ve söner). */
class PlasmaOrb {
  constructor(boss, x, y) {
    this.boss = boss;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = -30;
    this.age = 0;
    this.life = 5.5;
    this.source = new AttackInstance(boss, ORB_HIT, 'enemy');
    this.done = false;
    this.syncBox();
  }

  syncBox() {
    this.source.box = { x: this.x - 5, y: this.y - 5, w: 10, h: 10 };
    this.source.originX = this.x;
  }

  update(dt, player, physics) {
    this.age += dt;
    if (this.age < 3.5 && player && player.alive) {
      const dx = player.cx - this.x;
      const dy = player.cy - this.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const sp = 58;
      this.vx += ((dx / d) * sp - this.vx) * Math.min(1, dt * 1.6);
      this.vy += ((dy / d) * sp - this.vy) * Math.min(1, dt * 1.6);
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.syncBox();
    // İsabet edince (hitSet doldu) veya süre bitince söner
    if (this.age >= this.life || this.source.hits > 0 || physics.solidAtPixel(this.x, this.y)) {
      this.done = true;
      this.source.alive = false;
      bus.emit('emperor:orbPop', { x: this.x, y: this.y });
    }
  }

  render(r, time) {
    const x = Math.round(this.x);
    const y = Math.round(this.y);
    const fade = this.age > this.life - 0.6 && Math.floor(time * 16) % 2 === 0;
    if (fade) return;
    const pulse = Math.floor(time * 10) % 2;
    r.setAlpha(0.35);
    r.circle(x, y, 8 + pulse, '#ff3a2a');
    r.setAlpha(1);
    r.circle(x, y, 5, '#c02020');
    r.circle(x, y, 3, '#ff7a5a');
    r.rect(x - 1, y - 2, 2, 2, '#ffe0e8');
  }
}

/** Enerji sütunu: zemin uyarısı (0,6 sn) → yükselen sütun (0,35 sn). */
class EnergyColumn {
  constructor(boss, x, floorY, delay) {
    this.boss = boss;
    this.x = x;
    this.floorY = floorY;
    this.timer = delay + 0.6;
    this.state = 'warn';
    this.active = 0;
    this.source = null;
    this.done = false;
  }

  update(dt) {
    if (this.state === 'warn') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = 'on';
        this.active = 0.35;
        this.source = new AttackInstance(this.boss, COLUMN_HIT, 'enemy');
        this.source.box = { x: this.x - 9, y: this.floorY - 120, w: 18, h: 120 };
        this.source.originX = this.x;
        bus.emit('emperor:column', { x: this.x, y: this.floorY });
      }
    } else if (this.state === 'on') {
      this.active -= dt;
      if (this.active <= 0) {
        this.done = true;
        this.source.alive = false;
      }
    }
  }

  render(r, time) {
    const x = Math.round(this.x);
    const gy = this.floorY;
    if (this.state === 'warn') {
      if (this.timer > 0.6) return;   // sırası gelmeden görünmez
      const on = Math.floor(time * 14) % 2 === 0;
      r.rect(x - 9, gy - 2, 18, 2, on ? '#ff7aff' : '#feae34');
      r.setAlpha(0.25);
      r.rect(x - 9, gy - 120, 18, 118, '#ff7aff');
      r.setAlpha(1);
      return;
    }
    const k = this.active / 0.35;
    const h = Math.round(120 * Math.min(1, (1 - k) * 4 + 0.2));
    r.setAlpha(0.4);
    r.rect(x - 12, gy - h, 24, h, '#ff7aff');
    r.setAlpha(1);
    r.rect(x - 8, gy - h, 16, h, '#c040c0');
    r.rect(x - 4, gy - h, 8, h, '#ffb0ff');
    r.rect(x - 1, gy - h, 2, h, '#ffffff');
  }
}

// ---------------------------------------------------------------------------
// Durumlar
// ---------------------------------------------------------------------------

const STATES = {
  intro: {
    enter(e) {
      e.anim.play('roar', true);
      e.invulnerable = true;
      bus.emit('boss:intro', { boss: e });
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= 1.6) {
        e.invulnerable = false;
        e.cooldown = 0.8;
        e.sm.change('walk');
      }
    },
  },

  walk: {
    enter(e) {
      e.anim.play('walk');
    },
    update(e, dt) {
      e.face();
      const d = e.dist;
      if (d > 44) {
        e.walkToward(dt, TUNE[e.phase].walk, 400);
        e.anim.play('walk');
      } else {
        e.brake(dt);
        e.anim.play('idle');
      }
      if (e.cooldown > 0 || !e.player.alive) return;
      // chooseAttack 'durum' veya ['durum', params] döndürür
      const next = e.chooseAttack();
      if (Array.isArray(next)) e.sm.change(next[0], next[1]);
      else e.sm.change(next);
    },
  },

  // --- 2'li kesik ---
  slashWind: {
    enter(e, params) {
      e.face();
      e.anim.play('wind', true);
      e.windTime = params && params.fast ? 0.32 : TUNE[e.phase].slashWind;
      e.telegraph = e.windTime;
      e.comboMode = !!(params && params.combo);
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= e.windTime) e.sm.change('slash1');
    },
  },

  slash1: {
    enter(e) {
      e.face();
      e.startAttack(SLASH1);
      e.vx = e.facing * 150;
      e.anim.play('slashA', true);
      bus.emit('emperor:slash', { x: e.cx + e.facing * 20, y: e.cy });
    },
    update(e, dt) {
      e.brake(dt, 600);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= SLASH1.total) e.sm.change('slash2');
    },
  },

  slash2: {
    enter(e) {
      e.face();
      e.startAttack(SLASH2);
      e.vx = e.facing * 190;
      e.anim.play('slashB', true);
      bus.emit('emperor:slash', { x: e.cx + e.facing * 20, y: e.cy });
    },
    update(e, dt) {
      e.brake(dt, 600);
      e.updateAttack(e.sm.time);
      // Faz 3 kombosu: üçüncü vuruş olarak yükselen kesik
      if (e.comboMode && e.sm.time >= 0.28) {
        e.attack = null;
        e.sm.change('upperWind');
        return;
      }
      if (e.sm.time >= SLASH2.total) {
        e.endAttack(...TUNE[e.phase].cd);
        e.sm.change('empRecover');
      }
    },
  },

  upperWind: {
    enter(e) {
      e.face();
      e.anim.play('slam', true);
      e.telegraph = 0.3;
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= 0.3) e.sm.change('upper');
    },
  },

  upper: {
    enter(e) {
      e.startAttack(UPPER);
      e.vx = e.facing * 120;
      e.anim.play('upper', true);
      bus.emit('emperor:slash', { x: e.cx, y: e.y });
      for (const dir of [-1, 1]) e.world.projectiles.spawn(SHOCK, e.cx + dir * 20, e.bottom - 6, dir, 'enemy', e);
      bus.emit('boss:slam', { x: e.cx, y: e.bottom });
    },
    update(e, dt) {
      e.brake(dt, 500);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= UPPER.total) {
        e.endAttack(...TUNE[e.phase].cd);
        e.sm.change('empRecover');
      }
    },
  },

  // --- Yere vurup şok dalgası ---
  slamWind: {
    enter(e) {
      e.face();
      e.anim.play('roar', true);
      e.telegraph = 0.55;
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= 0.55) e.sm.change('slam');
    },
  },

  slam: {
    enter(e) {
      e.anim.play('slam', true);
      e.startAttack(SLAM_HIT);
      e.updateAttack(0);
      for (const dir of [-1, 1]) e.world.projectiles.spawn(SHOCK, e.cx + dir * 22, e.bottom - 6, dir, 'enemy', e);
      bus.emit('boss:slam', { x: e.cx, y: e.bottom });
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time > SLAM_HIT.total) e.attack = null;
      if (e.sm.time >= 0.7) {
        e.endAttack(...TUNE[e.phase].cd);
        e.sm.change('empRecover');
      }
    },
  },

  // --- Işınlanma: parlama uyarısı (hem çıkış hem varış noktasında) → oyuncunun arkası ---
  teleOut: {
    enter(e) {
      e.anim.play('tele', true);
      e.vx = 0;
      e.telegraph = 0.5;
      // Varış noktası: oyuncunun baktığı yönün tersine, 34 px arkası
      const p = e.player;
      const behind = p.cx - p.facing * 34;
      const a = e.arena;
      const minX = a ? a.bounds.x + 20 : behind - 1;
      const maxX = a ? a.bounds.x + a.bounds.w - 20 : behind + 1;
      e.teleX = clamp(behind, minX, maxX);
      e.teleY = e.groundLevel;
      bus.emit('emperor:teleWarn', { x: e.teleX, y: e.teleY, from: e.cx });
    },
    update(e, dt) {
      e.brake(dt, 2000);
      if (e.sm.time >= 0.5) {
        e.x = e.teleX - e.w / 2;
        e.prevX = e.x;
        e.vx = 0;
        bus.emit('emperor:teleport', { x: e.cx, y: e.cy });
        e.sm.change('teleIn');
      }
    },
  },

  teleIn: {
    enter(e) {
      e.anim.play('tele', true);
      e.hidden = 0.12;
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= 0.22) e.sm.change('slashWind', { fast: true });
    },
  },

  // --- Faz 2: süzülüp tarayan lazer ---
  hoverUp: {
    enter(e) {
      e.anim.play('hover', true);
      e.noGravity = true;
      e.vx = 0;
      e.vy = -110;
      e.telegraph = 0.4;
      // Arenanın oyuncudan uzak yarısına süzül
      const a = e.arena;
      if (a) {
        const left = e.player.cx > a.bounds.x + a.bounds.w / 2;
        e.hoverX = left ? a.bounds.x + 46 : a.bounds.x + a.bounds.w - 46;
      } else {
        e.hoverX = e.cx;
      }
    },
    update(e, dt) {
      e.vx = clamp((e.hoverX - e.cx) * 3, -140, 140);
      const targetY = e.groundLevel - e.h - 62;
      e.vy = clamp((targetY - e.y) * 4, -140, 140);
      if (e.sm.time >= 0.9) e.sm.change('hoverLaser');
    },
  },

  hoverLaser: {
    enter(e) {
      e.anim.play('hover');
      e.vx = 0;
      e.vy = 0;
      e.face();
      const a = e.arena;
      const minX = a ? a.bounds.x + 8 : e.cx - 200;
      const maxX = a ? a.bounds.x + a.bounds.w - 8 : e.cx + 200;
      const dir = e.facing;
      // Tarama boss'un hemen önünden başlar, uzak duvara gider
      e.lasers.push(new SweepLaser(e, e.cx + dir * 20, dir, e.groundLevel, minX, maxX));
      e.telegraph = 0.75;
    },
    update(e, dt) {
      e.vx = 0;
      e.vy = Math.sin(e.sm.time * 5) * 10;
      if (e.lasers.length === 0 || e.sm.time >= 4.2) {
        e.sm.change('hoverDown');
      }
    },
  },

  hoverDown: {
    enter(e) {
      e.anim.play('hover');
      e.noGravity = false;
      e.vy = 40;
    },
    update(e, dt) {
      e.brake(dt);
      if (e.onGround && e.sm.time > 0.1) {
        bus.emit('boss:step', { x: e.cx, y: e.bottom });
        e.laserCd = e.phase === 2 ? 7 : 9;
        e.endAttack(0.9, 1.3);
        e.sm.change('empRecover');
      }
    },
  },

  // --- Faz 2: plazma küreleri ---
  cast: {
    enter(e) {
      e.face();
      e.anim.play('cast', true);
      e.telegraph = 0.6;
      e.cast = false;
    },
    update(e, dt) {
      e.brake(dt);
      if (!e.cast && e.sm.time >= 0.6) {
        e.cast = true;
        const n = e.phase === 3 ? 3 : 2;
        for (let i = 0; i < n; i++) {
          e.orbs.push(new PlasmaOrb(e, e.cx + e.facing * 18, e.y + 8 - i * 12));
        }
        bus.emit('emperor:orb', { x: e.cx, y: e.cy });
      }
      if (e.sm.time >= 1.0) {
        e.orbCd = 8;
        e.endAttack(0.8, 1.2);
        e.sm.change('walk');
      }
    },
  },

  // --- Faz 2: çağırma (sahada en fazla 2 Ninja/Nişancı) ---
  summon: {
    enter(e) {
      e.anim.play('roar', true);
      e.telegraph = 0.5;
      e.summoned = false;
      bus.emit('boss:summon', { boss: e });
    },
    update(e, dt) {
      e.brake(dt);
      if (!e.summoned && e.sm.time >= 0.5) {
        e.summoned = true;
        const need = Math.max(0, 2 - e.minionCount());
        const a = e.arena;
        for (let i = 0; i < need; i++) {
          const side = i === 0 ? (e.player.cx < e.cx ? 1 : -1) : -1;
          const x = a ? (side < 0 ? a.bounds.x + 14 : a.bounds.x + a.bounds.w - 14) : e.cx + side * 120;
          const type = rng.chance(0.5) ? 'ninja' : 'gunner';
          e.world.spawnEnemy(type, x, e.groundLevel, { arena: a });
        }
        e.summonCd = 15;
      }
      if (e.sm.time >= 0.9) {
        e.endAttack(0.6, 1.0);
        e.sm.change('walk');
      }
    },
  },

  // --- Faz 3: ekran çapı jet-kesik ---
  jetWind: {
    enter(e, params) {
      e.face();
      e.anim.play('dash', true);
      e.telegraph = 0.6;
      e.chain = params && params.chain ? params.chain : 0;
      bus.emit('boss:dashWind', { boss: e });
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= 0.6) e.sm.change('jet');
    },
  },

  jet: {
    enter(e) {
      e.startAttack(JET);
      e.anim.play('dash', true);
      e.jetTimer = 0;
      bus.emit('emperor:dash', { x: e.cx, y: e.cy, dir: e.facing });
    },
    update(e, dt) {
      e.vx = e.facing * 380;
      e.updateAttack(e.sm.time);
      e.jetTimer -= dt;
      if (e.jetTimer <= 0) {
        e.jetTimer = 0.04;
        bus.emit('boss:jet', { x: e.cx - e.facing * 18, y: e.y + 26, dir: -e.facing });
      }
      if (e.clamped === e.facing || e.hitWall === e.facing || e.sm.time >= 1.6) {
        bus.emit('boss:dashEnd', { x: e.cx + e.facing * 18, y: e.cy, wall: true });
        e.attack = null;
        e.vx = 0;
        // %50 ihtimalle (bir kez) geri dönüp ikinci jet
        if (e.chain === 0 && rng.chance(0.5)) {
          e.facing = -e.facing;
          e.sm.change('jetWind', { chain: 1 });
          return;
        }
        e.endAttack(1.0, 1.4);
        e.sm.change('empRecover');
      }
    },
  },

  // --- Faz 3: kenarlardan yükselen enerji sütunları ---
  columns: {
    enter(e) {
      e.anim.play('roar', true);
      e.telegraph = 0.5;
      e.vx = 0;
      const a = e.arena;
      const left = a ? a.bounds.x : e.cx - 192;
      const right = a ? a.bounds.x + a.bounds.w : e.cx + 192;
      for (let i = 0; i < 4; i++) {
        const delay = 0.3 + i * 0.22;
        e.columns.push(new EnergyColumn(e, left + 18 + i * 38, e.groundLevel, delay));
        e.columns.push(new EnergyColumn(e, right - 18 - i * 38, e.groundLevel, delay));
      }
      bus.emit('emperor:columns', { boss: e });
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= 1.9) {
        e.columnCd = 7;
        e.endAttack(0.6, 1.0);
        e.sm.change('walk');
      }
    },
  },

  empRecover: {
    enter(e) {
      e.anim.play('idle');
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= TUNE[e.phase].recover) e.sm.change('walk');
    },
  },

  transition: {
    enter(e, params) {
      e.anim.play('hurt', true);
      e.attack = null;
      e.telegraph = 0;
      e.invulnerable = true;
      e.noGravity = false;
      e.vx = 0;
      e.nextPhase = params.phase;
      e.clearFx();
      bus.emit('boss:phase2start', { boss: e, x: e.cx, y: e.cy });
    },
    update(e, dt) {
      e.brake(dt);
      if (e.phase !== e.nextPhase && e.sm.time >= 0.8) {
        e.phase = e.nextPhase;
        e.anim.play('roar', true);
        bus.emit(e.phase === 3 ? 'boss:phase3' : 'boss:phase2', { boss: e, x: e.cx, y: e.cy });
      }
      if (e.sm.time >= 2.0) {
        e.invulnerable = false;
        e.cooldown = 0.4;
        e.sm.change('walk');
      }
    },
  },

  bossDeath: {
    enter(e) {
      e.anim.play('hurt', true);
      e.attack = null;
      e.telegraph = 0;
      e.vx = 0;
      e.noGravity = false;
      e.clearFx();
      e.boomTimer = 0;
    },
    update(e, dt) {
      e.brake(dt);
      e.boomTimer -= dt;
      if (e.boomTimer <= 0) {
        e.boomTimer = e.sm.time > 2.4 ? 0.07 : 0.13;
        bus.emit('boss:explosion', {
          x: e.x + rng.range(-6, e.w + 6),
          y: e.y + rng.range(0, e.h * 0.85),
          big: e.sm.time > 2.2,
        });
      }
      if (e.sm.time >= 3.4) {
        bus.emit('enemy:dead', { enemy: e, x: e.cx, y: e.cy, loot: e.rollLoot(), type: 'emperor' });
        bus.emit('boss:defeated', { boss: e, x: e.cx, y: e.cy });
        e.removed = true;
      }
    },
  },
};

export class CyberEmperor extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'emperor', w: 28, h: 52, hp: 960, speed: 46, sprite: 'emperor1',
      anims: {
        idle: { frames: ['idle0', 'idle1'], fps: 2, loop: true },
        walk: { frames: ['walk0', 'idle0', 'walk1', 'idle1'], fps: 6, loop: true },
        wind: { frames: ['wind'], fps: 1, loop: true },
        slashA: { frames: ['slashA'], fps: 1, loop: true },
        slashB: { frames: ['slashB'], fps: 1, loop: true },
        upper: { frames: ['upper'], fps: 1, loop: true },
        slam: { frames: ['slam'], fps: 1, loop: true },
        hover: { frames: ['hover'], fps: 1, loop: true },
        cast: { frames: ['cast'], fps: 1, loop: true },
        dash: { frames: ['dash'], fps: 1, loop: true },
        roar: { frames: ['roar', 'idle0'], durations: [0.25, 0.08], loop: true },
        tele: { frames: ['tele'], fps: 1, loop: true },
        hurt: { frames: ['hurt'], fps: 1, loop: true },
        air: { frames: ['hurt'], fps: 1, loop: true },
        down: { frames: ['hurt'], fps: 1, loop: true },
      },
      gold: [60, 80], healChance: 1, ammoChance: 1, superArmor: true, launchable: false,
      knockMult: 0, aggroRange: 9999, hpBar: false, spawnTime: 0.1,
    }, bank, STATES, 'walk');
    this.name = 'SIBER IMPARATOR';
    this.isBoss = true;
    this.music = 'final';
    this.phase = 1;
    this.phaseMarks = EMPEROR_PHASE_MARKS;
    this.invulnerable = false;
    this.noGravity = false;
    this.lasers = [];
    this.orbs = [];
    this.columns = [];
    this.laserCd = 2;
    this.orbCd = 4;
    this.summonCd = 3;
    this.columnCd = 1.5;
    this.teleCd = 3;
    this.hidden = 0;
    this.handX = 0;
    this.handY = 0;
    this.aggro = true;
    this.displayHp = this.hp;
  }

  recover() {
    this.sm.change(this.sm.is('spawn') ? 'intro' : 'walk');
  }

  spritePrefix() {
    return `emperor${this.phase}`;
  }

  canBeHit() {
    return this.alive && !this.invulnerable && this.hidden <= 0 &&
      !this.sm.is('spawn', 'intro', 'transition', 'bossDeath', 'teleOut');
  }

  minionCount() {
    return this.world.enemies.filter((m) => m.alive && m !== this && (m.type === 'ninja' || m.type === 'gunner')).length;
  }

  chooseAttack() {
    const d = this.dist;
    const ph = this.phase;
    if (ph >= 2 && this.summonCd <= 0 && this.minionCount() < 2) return 'summon';
    if (ph === 3) {
      if (this.columnCd <= 0 && rng.chance(0.5)) return 'columns';
      if (d < 54 && rng.chance(0.6)) return ['slashWind', { combo: true }];
      if (rng.chance(0.45)) return 'jetWind';
    }
    if (ph >= 2) {
      if (this.laserCd <= 0 && rng.chance(0.55)) return 'hoverUp';
      if (this.orbCd <= 0 && rng.chance(0.5)) return 'cast';
    }
    if (d < 52) return rng.chance(0.7) ? 'slashWind' : 'slamWind';
    if (this.teleCd <= 0 && d > 90) {
      this.teleCd = ph === 1 ? 6 : 5;
      return 'teleOut';
    }
    if (d > 130 && rng.chance(0.4)) return 'slamWind';
    // Arada bir saldırmadan yürür (nefes payı)
    this.cooldown = 0.35;
    return 'walk';
  }

  clearFx() {
    for (const list of [this.lasers, this.orbs, this.columns]) {
      for (const f of list) if (f.source) f.source.alive = false;
      list.length = 0;
    }
    this.extraSources.length = 0;
  }

  receiveHit(hit) {
    if (!this.canBeHit()) return false;
    const res = super.receiveHit(hit);
    if (this.alive && !this.sm.is('transition')) {
      if (this.phase === 1 && this.hp <= this.maxHp * EMPEROR_PHASE_MARKS[0]) this.sm.change('transition', { phase: 2 });
      else if (this.phase === 2 && this.hp <= this.maxHp * EMPEROR_PHASE_MARKS[1]) this.sm.change('transition', { phase: 3 });
    }
    return res;
  }

  die() {
    this.alive = false;
    this.attack = null;
    this.clearFx();
    this.sm.change('bossDeath');
    bus.emit('boss:dying', { boss: this, x: this.cx, y: this.cy });
    bus.emit('emperor:finalBlow', { boss: this, x: this.cx, y: this.cy });
  }

  update(dt, world) {
    if (this.groundLevel === undefined && this.onGround) this.groundLevel = this.bottom;
    if (this.groundLevel === undefined) this.groundLevel = world.level.groundY;
    for (const k of ['laserCd', 'orbCd', 'summonCd', 'columnCd', 'teleCd']) if (this[k] > 0) this[k] -= dt;
    if (this.hidden > 0) this.hidden -= dt;
    this.displayHp += (this.hp - this.displayHp) * Math.min(1, dt * 3);

    // Özel saldırılar → CombatSystem kaynakları
    this.extraSources.length = 0;
    for (const l of this.lasers) {
      l.update(dt);
      if (l.source && l.source.alive && l.source.box) this.extraSources.push(l.source);
    }
    for (const o of this.orbs) {
      o.update(dt, world.player, world.physics);
      if (o.source.alive) this.extraSources.push(o.source);
    }
    for (const c of this.columns) {
      c.update(dt);
      if (c.source && c.source.alive) this.extraSources.push(c.source);
    }
    this.lasers = this.lasers.filter((l) => !l.done);
    this.orbs = this.orbs.filter((o) => !o.done);
    this.columns = this.columns.filter((c) => !c.done);

    super.update(dt, world);
    // Lazer çıkış noktası: ön el (kabaca)
    this.handX = this.cx + this.facing * 16;
    this.handY = this.y + 20;
  }

  render(r, alpha) {
    if (this.hidden > 0) return;
    const ix = this.ix(alpha);
    const iy = this.iy(alpha);
    // Faz 2+: kızıl / mor enerji aurası (nabız gibi atar)
    if (this.phase >= 2 && this.alive) {
      const t = this.sm.time;
      const k = 0.18 + 0.08 * Math.sin(t * 8);
      r.setAlpha(k);
      r.circle(ix + this.w / 2, iy + this.h / 2, 30 + Math.round(Math.sin(t * 6) * 2), AURA[this.phase]);
      r.setAlpha(k * 0.7);
      r.circle(ix + this.w / 2, iy + this.h / 2 - 4, 22, AURA[this.phase]);
      r.setAlpha(1);
    }
    if (this.sm.is('teleOut') && Math.floor(this.sm.time * 24) % 2 === 0) {
      this.flashTimer = Math.max(this.flashTimer, 0.02);
    }
    if (this.sm.is('bossDeath')) {
      const s = Math.floor(this.sm.time * 40) % 2 ? 1 : -1;
      this.prevX += s;
      this.x += s;
      super.render(r, alpha);
      this.prevX -= s;
      this.x -= s;
      return;
    }
    if (this.sm.is('transition') && Math.floor(this.sm.time * 20) % 2 === 0) {
      this.flashTimer = Math.max(this.flashTimer, 0.02);
    }
    super.render(r, alpha);
  }

  /** LevelScene her kare çağırır: özel saldırı uyarıları ve efektleri. */
  renderRockets(r, alpha, time) {
    // Işınlanma varış uyarısı: zeminde parlayan halka
    if (this.sm.is('teleOut')) {
      const on = Math.floor(time * 16) % 2 === 0;
      const x = Math.round(this.teleX);
      const y = this.teleY;
      r.rect(x - 10, y - 2, 21, 2, on ? '#2ce8f5' : '#f4f0ff');
      r.rect(x - 1, y - 40, 3, 36, on ? 'rgba(44,232,245,0.35)' : 'rgba(244,240,255,0.2)');
    }
    // Jet-kesik uyarısı: arenayı boydan boya geçen yatay yanıp sönen çizgi
    if (this.sm.is('jetWind') && this.arena) {
      const on = Math.floor(time * 14) % 2 === 0;
      const b = this.arena.bounds;
      const y = Math.round(this.y + this.h / 2);
      r.setAlpha(on ? 0.8 : 0.35);
      r.rect(b.x, y, b.w, 1, '#ff7aff');
      r.rect(b.x, y - 14, b.w, 1, '#ff7aff');
      r.rect(b.x, y + 14, b.w, 1, '#ff7aff');
      r.setAlpha(1);
    }
    for (const l of this.lasers) l.render(r, time);
    for (const c of this.columns) c.render(r, time);
    for (const o of this.orbs) o.render(r, time);
  }

  rollLoot() {
    return [
      { type: 'coin', count: 60 },
      { type: 'chicken', count: 2 },
    ];
  }
}
