// Bölüm Sonu Boss'u: DEMİR KOMUTAN
// Süper zırh: vuruşlar hasar verir ama onu sersemletmez/savurmaz.
// Faz 1 (%100–%50): ağır yürüyüş, yakın ağır yumruk, roket yağmuru (her roketin
//                   düşeceği yerde önceden yanıp sönen uyarı işareti).
// Geçiş: zırh kırılma animasyonu, ekran sarsıntısı, kısa yenilmezlik.
// Faz 2 (%50 altı): daha hızlı; jet atılması (dash), zıplayıp yere çakılma ile iki yana
//                   giden şok dalgaları, sahada en fazla 2 Haydut çağırma, yumruk.
// Ölüm: zincirleme patlamalar, ardından büyük loot ve 'boss:defeated'.

import { EnemyBase } from './EnemyBase.js';
import { AttackInstance } from '../../combat/Hitbox.js';
import { bus } from '../../core/EventBus.js';
import { rng, clamp } from '../../core/MathUtil.js';
import { PAL } from '../../gfx/Palette.js';
import { CONFIG } from '../../config.js';

const C = CONFIG.COMBAT;

const PUNCH_WINDUP = [0, 0.7, 0.6];   // faza göre yumruk hazırlığı (sn)
const DASH_WINDUP = 0.9;              // jet atılması uyarısı (okunaklı olsun)

// Faz 2 dengesi (kolaylaştırıldı): saldırılar arası daha uzun nefes payı,
// daha yavaş jet ve şok dalgası, tek Haydut çağırma.
const P2 = Object.freeze({
  WALK_SPEED: 42,
  DASH_SPEED: 235,
  DASH_CD: [1.6, 2.2],       // jet sonrası saldırı beklemesi
  SLAM_CD: [1.6, 2.2],       // zıplayıp çökme sonrası
  PUNCH_CD: [1.3, 1.8],
  RECOVER: 0.9,              // saldırı sonrası savunmasız duruş (vurma penceresi)
  MAX_THUGS: 1,
  SUMMON_CD: 14,
  REST_CHANCE: 0.25,         // saldırı yerine kısa yürüyüş/bekleme
});

const PUNCH = {
  name: 'bossPunch', damage: 15, box: { fx: 6, fy: 14, w: 32, h: 24 },
  active: [0.03, 0.16], total: 0.55,
  knockX: 280, knockY: 240, stun: 0.5, hitstop: C.HITSTOP_FINISHER, shake: 0.5, heavy: true,
};

const DASH = {
  name: 'bossDash', damage: 13, box: { fx: -12, fy: 4, w: 40, h: 50 },
  active: [0, 5], total: 5,
  knockX: 300, knockY: 260, stun: 0.5, hitstop: C.HITSTOP_HEAVY, shake: 0.45, heavy: true,
};

const ROCKET_BLAST = {
  name: 'rocketBlast', damage: 12, box: { fx: 0, fy: 0, w: 30, h: 26 },
  active: [0, 0.05], total: 0.05,
  knockX: 160, knockY: 240, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.3, heavy: true, radial: true,
};

// Zıplayıp çökme: iniş sırasında gövdenin altındaki ezme alanı (platformdaki oyuncuya da ulaşır)
const STOMP = {
  name: 'bossStomp', damage: 12, box: { fx: 0, fy: 30, w: 40, h: 28 }, centered: true,
  active: [0, 5], total: 5,
  knockX: 180, knockY: 240, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.4, heavy: true, radial: true,
};

export const SHOCKWAVE = Object.freeze({
  type: 'shock', speed: 120, w: 14, h: 10, life: 2.2, pierce: false, gravity: 0,
  def: { name: 'shock', damage: 8, knockX: 170, knockY: 260, stun: 0.4, hitstop: 0.04, shake: 0.3, heavy: true },
});

/** Roket saldırısı: uyarı → düşüş → patlama (tek adımlık alan hasarı). */
class RocketStrike {
  constructor(boss, x, groundY, delay) {
    this.boss = boss;
    this.x = x;
    this.groundY = groundY;
    this.warn = 1.2 + delay;
    this.delay = delay;
    this.y = groundY - 240;
    this.prevY = this.y;
    this.state = 'warn';
    this.source = null;
    this.done = false;
  }

  update(dt) {
    this.prevY = this.y;
    if (this.state === 'warn') {
      this.warn -= dt;
      if (this.warn <= 0.35) this.state = 'fall';
    } else if (this.state === 'fall') {
      this.y += 640 * dt;
      if (this.y >= this.groundY - 14) {
        this.state = 'blast';
        const src = new AttackInstance(this.boss, ROCKET_BLAST, 'enemy');
        src.box = { x: this.x - 15, y: this.groundY - 26, w: 30, h: 26 };
        src.originX = this.x;
        this.source = src;
        bus.emit('boss:rocketHit', { x: this.x, y: this.groundY });
      }
    } else if (this.state === 'blast') {
      this.done = true;
      if (this.source) this.source.alive = false;
    }
  }

  render(r, alpha, bank, time) {
    if (this.state === 'warn' || this.state === 'fall') {
      // Zemindeki uyarı işareti: yanıp sönen kırmızı hedef
      const on = Math.floor(time * 12) % 2 === 0;
      const col = on ? PAL.bandana : PAL.yellow;
      const gx = Math.round(this.x);
      const gy = this.groundY - 2;
      r.rect(gx - 9, gy, 19, 2, col);
      r.rect(gx - 6, gy - 2, 13, 1, col);
      r.rect(gx, gy - 9, 1, 6, col);
      if (on) r.rect(gx - 1, gy - 12, 3, 2, PAL.white);
    }
    if (this.state === 'fall') {
      const s = bank.get('proj_rocket');
      const y = this.prevY + (this.y - this.prevY) * alpha;
      r.sprite(s.img, this.x - s.w / 2, y - s.h);
    }
  }
}

const STATES = {
  intro: {
    enter(e) {
      e.anim.play('roar', true);
      e.invulnerable = true;
      bus.emit('boss:intro', { boss: e });
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= 1.4) {
        e.invulnerable = false;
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
      // Platformdayken oyuncu aşağıdaysa tek yönlü zeminden in
      if (e.onGround && (e.groundType === 'oneway' || e.groundType === 'platform') && e.player.bottom > e.bottom + 20) {
        e.dropTimer = 0.3;
        e.onGround = false;
        e.platform = null;
        e.y += 1;
        e.vy = 60;
        return;
      }
      const d = e.dist;
      const speed = e.phase === 1 ? 34 : P2.WALK_SPEED;
      if (d > 40) {
        e.walkToward(dt, speed, 300);
        e.anim.play('walk');
        e.stepTimer -= dt;
        if (e.stepTimer <= 0 && e.onGround) {
          e.stepTimer = e.phase === 1 ? 0.5 : 0.35;
          bus.emit('boss:step', { x: e.cx + e.facing * 6, y: e.bottom });
        }
      } else {
        e.brake(dt);
        e.anim.play('idle');
      }
      if (e.cooldown > 0 || !e.player.alive) return;
      e.sm.change(e.chooseAttack());
    },
  },

  punchWind: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = PUNCH_WINDUP[e.phase];
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= PUNCH_WINDUP[e.phase]) e.sm.change('punch');
    },
  },

  punch: {
    enter(e) {
      e.startAttack(PUNCH);
      e.vx = e.facing * 120;
      e.anim.play('punch', true);
      bus.emit('boss:punch', { x: e.cx + e.facing * 30, y: e.cy });
    },
    update(e, dt) {
      e.brake(dt, 500);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= PUNCH.total) {
        if (e.phase === 1) e.endAttack(1.4, 2.0);
        else e.endAttack(...P2.PUNCH_CD);
        e.sm.change('walk');
      }
    },
  },

  rocketWind: {
    enter(e) {
      e.anim.play('launch', true);
      e.telegraph = 0.6;
      e.vx = 0;
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= 0.6) {
        e.fireRockets();
        e.sm.change('rocketHold');
      }
    },
  },

  rocketHold: {
    enter(e) {
      e.anim.play('launch');
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= 1.1) {
        // Oyuncu platformda saklanıyorsa roketler daha sık gelir
        e.rocketCd = e.playerAbove ? 3.5 : e.phase === 1 ? 5.5 : 7.5;
        e.endAttack(1.0, 1.5);
        e.sm.change('walk');
      }
    },
  },

  dashWind: {
    enter(e) {
      e.face();
      e.anim.play('dash', true);
      e.telegraph = DASH_WINDUP;
      bus.emit('boss:dashWind', { boss: e });
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= DASH_WINDUP) e.sm.change('dash');
    },
  },

  dash: {
    enter(e) {
      e.startAttack(DASH);
      e.anim.play('dash', true);
      e.jetTimer = 0;
    },
    update(e, dt) {
      e.vx = e.facing * P2.DASH_SPEED;
      e.updateAttack(e.sm.time);
      e.jetTimer -= dt;
      if (e.jetTimer <= 0) {
        e.jetTimer = 0.05;
        bus.emit('boss:jet', { x: e.cx - e.facing * 22, y: e.y + 30, dir: -e.facing });
      }
      if (e.clamped === e.facing || e.hitWall === e.facing || e.sm.time >= 1.2) {
        e.endAttack(...P2.DASH_CD);
        bus.emit('boss:dashEnd', { x: e.cx + e.facing * 18, y: e.cy, wall: e.sm.time < 1.2 });
        e.sm.change('bossRecover');
      }
    },
  },

  // Zıplayıp çökme: her iki fazda. Oyuncu platformdaysa o yüksekliğe yetecek kadar
  // zıplar ve inişte altını ezer. Faz 2'de inişte iki yana şok dalgası da yollar.
  shockJump: {
    enter(e) {
      e.face();
      e.anim.play('slamUp', true);
      e.telegraph = 0.55;
      e.vx = 0;
      e.jumped = false;
    },
    update(e, dt) {
      if (!e.jumped) {
        e.brake(dt);
        if (e.sm.time >= 0.55) {
          e.jumped = true;
          const rise = Math.max(0, e.bottom - e.player.bottom);
          const h = Math.max(50, rise + 14);
          e.vy = -Math.min(470, Math.sqrt(2 * CONFIG.PHYSICS.GRAVITY * h));
          e.vx = clamp(e.dx * 0.9, -120, 120);
          e.onGround = false;
          e.platform = null;
        }
        return;
      }
      if (e.vy > 0) {
        e.anim.play('slamDown');
        if (!e.attack) e.startAttack(STOMP);
        e.updateAttack(0);
      }
      if (e.onGround && e.sm.time > 0.65) {
        e.vx = 0;
        const gy = e.bottom;
        if (e.phase === 2) {
          for (const dir of [-1, 1]) {
            e.world.projectiles.spawn(SHOCKWAVE, e.cx + dir * 22, gy - 6, dir, 'enemy', e);
          }
        }
        bus.emit('boss:slam', { x: e.cx, y: gy });
        if (e.phase === 1) e.endAttack(1.3, 1.8);
        else e.endAttack(...P2.SLAM_CD);
        e.sm.change('bossRecover');
      }
    },
  },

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
        const alive = e.world.enemies.filter((m) => m.alive && m.type === 'thug').length;
        const need = Math.max(0, P2.MAX_THUGS - alive);
        const arena = e.arena;
        for (let i = 0; i < need; i++) {
          const side = i === 0 ? (e.player.cx < e.cx ? 1 : -1) : -1;
          const x = arena
            ? (side < 0 ? arena.bounds.x + 14 : arena.bounds.x + arena.bounds.w - 14)
            : e.cx + side * 120;
          e.world.spawnEnemy('thug', x, e.bottom, { arena });
        }
        e.summonCd = P2.SUMMON_CD;
      }
      if (e.sm.time >= 0.9) {
        e.endAttack(0.6, 1.0);
        e.sm.change('walk');
      }
    },
  },

  bossRecover: {
    enter(e) {
      e.anim.play('idle');
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= (e.phase === 1 ? 0.7 : P2.RECOVER)) e.sm.change('walk');
    },
  },

  transition: {
    enter(e) {
      e.anim.play('hurt', true);
      e.attack = null;
      e.telegraph = 0;
      e.invulnerable = true;
      e.vx = 0;
      e.rockets.length = 0;
      bus.emit('boss:phase2start', { boss: e, x: e.cx, y: e.cy });
    },
    update(e, dt) {
      e.brake(dt);
      // Zırh parçalanır → faz değişimi ortada gerçekleşir
      if (e.phase === 1 && e.sm.time >= 0.8) {
        e.phase = 2;
        e.anim.play('roar', true);
        bus.emit('boss:phase2', { boss: e, x: e.cx, y: e.cy });
      }
      if (e.sm.time >= 1.9) {
        e.invulnerable = false;
        e.cooldown = 0.5;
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
      e.rockets.length = 0;
      e.boomTimer = 0;
    },
    update(e, dt) {
      e.brake(dt);
      e.boomTimer -= dt;
      if (e.boomTimer <= 0) {
        e.boomTimer = 0.16;
        bus.emit('boss:explosion', {
          x: e.x + rng.range(0, e.w),
          y: e.y + rng.range(0, e.h * 0.8),
          big: e.sm.time > 2,
        });
      }
      if (e.sm.time >= 2.3) {
        bus.emit('enemy:dead', { enemy: e, x: e.cx, y: e.cy, loot: e.rollLoot(), type: 'boss' });
        bus.emit('boss:defeated', { boss: e, x: e.cx, y: e.cy });
        e.removed = true;
      }
    },
  },
};

export class Boss extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'boss', w: 34, h: 56, hp: 600, speed: 40, sprite: 'boss1',
      anims: {
        idle: { frames: ['idle0', 'idle1'], fps: 2, loop: true },
        walk: { frames: ['walk0', 'idle0', 'walk1', 'idle1'], fps: 5, loop: true },
        windup: { frames: ['windup'], fps: 1, loop: true },
        punch: { frames: ['punch'], fps: 1, loop: true },
        launch: { frames: ['launch'], fps: 1, loop: true },
        slamUp: { frames: ['slamUp'], fps: 1, loop: true },
        slamDown: { frames: ['slamDown'], fps: 1, loop: true },
        dash: { frames: ['dash'], fps: 1, loop: true },
        roar: { frames: ['roar', 'idle0'], durations: [0.25, 0.08], loop: true },
        hurt: { frames: ['hurt'], fps: 1, loop: true },
        air: { frames: ['hurt'], fps: 1, loop: true },
        down: { frames: ['hurt'], fps: 1, loop: true },
      },
      gold: [40, 60], healChance: 1, ammoChance: 1, superArmor: true, launchable: false,
      knockMult: 0, aggroRange: 9999, hpBar: false, spawnTime: 0.1,
    }, bank, STATES, 'walk');
    this.name = 'DEMIR KOMUTAN';
    this.isBoss = true;
    this.phase = 1;
    this.invulnerable = false;
    this.rockets = [];
    this.rocketCd = 2.5;
    this.summonCd = 3;
    this.stepTimer = 0;
    this.jetTimer = 0;
    this.boomTimer = 0;
    this.aggro = true;
    this.displayHp = this.hp;   // HUD gecikmeli can çubuğu
  }

  recover() {
    // Spawn'dan sonra giriş kükremesi
    this.sm.change(this.sm.is('spawn') ? 'intro' : 'walk');
  }

  spritePrefix() {
    return `boss${this.phase}`;
  }

  canBeHit() {
    return this.alive && !this.invulnerable && !this.sm.is('spawn', 'intro', 'transition', 'bossDeath');
  }

  /** Oyuncu boss'tan belirgin şekilde yukarıda (platformda) mı. */
  get playerAbove() {
    return !!this.player && this.bottom - this.player.bottom > 24;
  }

  chooseAttack() {
    const d = this.dist;
    const above = this.playerAbove && this.player.onGround;
    if (this.phase === 1) {
      // Platformda saklanan oyuncuya: roket ya da zıplayıp çökme
      if (above) {
        if (this.rocketCd <= 0) return 'rocketWind';
        if (d < 110) return 'shockJump';
        this.cooldown = 0.3;
        return 'walk';
      }
      if (d < 58) return 'punchWind';
      if (this.rocketCd <= 0) return 'rocketWind';
      this.cooldown = 0.3;
      return 'walk';
    }
    const thugs = this.world.enemies.filter((m) => m.alive && m.type === 'thug').length;
    if (above && d < 120) return rng.chance(0.5) || this.rocketCd > 0 ? 'shockJump' : 'rocketWind';
    if (d < 52 && rng.chance(0.6)) return 'punchWind';
    if (this.summonCd <= 0 && thugs < P2.MAX_THUGS) return 'summon';
    // Arada bir saldırmadan yürür: oyuncuya nefes alma ve karşı saldırı fırsatı
    if (rng.chance(P2.REST_CHANCE)) {
      this.cooldown = 0.8;
      return 'walk';
    }
    if (this.rocketCd <= 0 && rng.chance(0.3)) return 'rocketWind';
    return rng.chance(0.55) ? 'dashWind' : 'shockJump';
  }

  fireRockets() {
    const n = this.phase === 1 ? 5 : 6;
    const px = this.player.cx;
    const a = this.arena;
    const minX = a ? a.bounds.x + 16 : px - 120;
    const maxX = a ? a.bounds.x + a.bounds.w - 16 : px + 120;
    // Biri doğrudan oyuncunun üstüne, diğerleri etrafa yayılır
    const xs = [px];
    for (let i = 1; i < n; i++) xs.push(px + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * rng.range(34, 46));
    xs.forEach((x, i) => {
      const rx = clamp(x, minX, maxX);
      // Roket hedefin altındaki ilk yüzeye (platform dahil) düşer
      this.rockets.push(new RocketStrike(this, rx, this.surfaceAt(rx), i * 0.18));
    });
    bus.emit('boss:rockets', { boss: this, count: n });
  }

  /** x sütununda yukarıdan aşağı ilk basılabilir yüzeyin (katı veya tek yönlü) üst kenarı. */
  surfaceAt(x) {
    const L = this.world.level;
    const ts = CONFIG.PHYSICS.TILE;
    const tx = Math.floor(x / ts);
    for (let ty = 1; ty < L.rows; ty++) {
      const t = L.get(tx, ty);
      if (t === 1 || t === 2 || t === 3) return ty * ts;
    }
    return this.groundLevel;
  }

  receiveHit(hit) {
    if (!this.canBeHit()) return false;
    const res = super.receiveHit(hit);
    // Faz geçişi
    if (this.alive && this.phase === 1 && this.hp <= this.maxHp * 0.5 && !this.sm.is('transition')) {
      this.sm.change('transition');
    }
    return res;
  }

  die(hit) {
    this.alive = false;
    this.attack = null;
    this.rockets.length = 0;
    this.extraSources.length = 0;
    this.sm.change('bossDeath');
    bus.emit('boss:dying', { boss: this, x: this.cx, y: this.cy });
  }

  update(dt, world) {
    if (this.groundLevel === undefined && this.onGround) this.groundLevel = this.bottom;
    if (this.groundLevel === undefined) this.groundLevel = world.level.groundY;
    if (this.rocketCd > 0) this.rocketCd -= dt;
    if (this.summonCd > 0) this.summonCd -= dt;
    this.displayHp += (this.hp - this.displayHp) * Math.min(1, dt * 3);

    // Roketler
    this.extraSources.length = 0;
    for (const rk of this.rockets) {
      rk.update(dt);
      if (rk.source && rk.source.alive) this.extraSources.push(rk.source);
    }
    this.rockets = this.rockets.filter((rk) => !rk.done || (rk.source && rk.source.alive));
    super.update(dt, world);
  }

  render(r, alpha) {
    // Ölüm sırasında titreme
    if (this.sm.is('bossDeath')) {
      const s = Math.floor(this.sm.time * 40) % 2 ? 1 : -1;
      this.prevX += s;
      this.x += s;
      super.render(r, alpha);
      this.prevX -= s;
      this.x -= s;
    } else if (this.sm.is('transition') && Math.floor(this.sm.time * 20) % 2 === 0) {
      // Faz geçişinde beyaz yanıp sönme
      this.flashTimer = Math.max(this.flashTimer, 0.02);
      super.render(r, alpha);
    } else {
      super.render(r, alpha);
    }
  }

  renderRockets(r, alpha, time) {
    for (const rk of this.rockets) rk.render(r, alpha, this.bank, time);
  }

  rollLoot() {
    return [
      { type: 'coin', count: 40 },
      { type: 'chicken', count: 2 },
      { type: 'ammo_pistol', count: 1 },
      { type: 'ammo_shuriken', count: 1 },
    ];
  }
}
