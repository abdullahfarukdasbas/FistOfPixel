// Mini ara boss tabanı (Buzul / Liman / Fabrika).
// - EnemyBase üzerinde: süper zırh, kendi HUD can barı (isBoss + name + phase + displayHp → _boss()),
//   zorluk modu çarpanları (hpBar:false → BOSS_HP / BOSS_COOLDOWN) ve CONFIG.BOSS_TUNING[type] otomatik uygulanır.
// - Akış: doğuş → yenilmez giriş (miniboss:intro) → saldırı döngüsü → can %50 altı yenilmez geçiş (faz 2) → ölüm.
// - Ölümde 'boss:defeated' DEĞİL 'miniboss:defeated' yayar: bölüm devam eder, arena açılır.
// - StrikeZone: uyarılı (gölge / zemin işareti) düşen tehlike alanı — konteyner, buz parçası.

import { EnemyBase } from './EnemyBase.js';
import { AttackInstance } from '../../combat/Hitbox.js';
import { bus } from '../../core/EventBus.js';
import { rng } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';
import { MINIBOSS_PAL } from '../../gfx/Palette.js';

const M = CONFIG.MINI_BOSSES;
const FADE_TIME = 0.25;

/** Uyarı → düşüş → vuruş → solma. Vuruş penceresinde AttackInstance (extraSources) hasar verir. */
export class StrikeZone {
  /**
   * @param {object} owner  mini boss
   * @param {object} o      { kind:'container'|'ice', x (merkez), groundY, w, h, warn, fall, active, def, skin?, dropH? }
   */
  constructor(owner, o) {
    this.owner = owner;
    this.kind = o.kind;
    this.x = o.x;
    this.groundY = o.groundY;
    this.w = o.w;
    this.h = o.h;
    this.warn = o.warn;
    this.fall = o.fall;
    this.active = o.active;
    this.def = o.def;
    this.skin = o.skin || 0;
    this.dropH = o.dropH ?? 150;
    this.state = 'warn';
    this.pt = 0;
    this.source = null;
    this.done = false;
  }

  update(dt) {
    this.pt += dt;
    if (this.state === 'warn' && this.pt >= this.warn) {
      this.state = 'fall';
      this.pt = 0;
    } else if (this.state === 'fall' && this.pt >= this.fall) {
      this.state = 'hit';
      this.pt = 0;
      const src = new AttackInstance(this.owner, this.def, 'enemy');
      src.box = { x: this.x - this.w / 2, y: this.groundY - this.h, w: this.w, h: this.h };
      src.originX = this.x;
      this.source = src;
      bus.emit('miniboss:impact', { x: this.x, y: this.groundY, kind: this.kind, w: this.w });
    } else if (this.state === 'hit' && this.pt >= this.active) {
      this.state = 'fade';
      this.pt = 0;
      if (this.source) {
        this.source.alive = false;
        this.source.box = null;
      }
    } else if (this.state === 'fade' && this.pt >= FADE_TIME) {
      this.done = true;
    }
  }

  render(r, time) {
    const P = MINIBOSS_PAL;
    const gx = Math.round(this.x);
    const gy = Math.round(this.groundY);
    const left = Math.round(this.x - this.w / 2);
    if (this.state === 'warn' || this.state === 'fall') {
      // Zemin gölgesi: düşüşe yaklaştıkça koyulaşır ve parlar
      const k = this.state === 'fall' ? 1 : Math.min(1, this.pt / this.warn);
      r.setAlpha(0.25 + 0.4 * k);
      r.rect(left - 2, gy - 3, this.w + 4, 3, P.shadow);
      r.setAlpha(1);
      const on = Math.floor(time * (this.state === 'fall' ? 20 : 8 + k * 8)) % 2 === 0;
      for (let i = 0; i < this.w + 4; i += 4) r.rect(left - 2 + i, gy - 2, 2, 2, (i / 4) % 2 === 0 ? (on ? P.warn : P.warnAlt) : P.shadow);
      // Düşeceği yeri gösteren aşağı ok
      const ay = gy - 16 - Math.round(Math.sin(time * 14) * 1.5);
      r.rect(gx - 1, ay - 5, 3, 6, on ? P.warn : P.warnAlt);
      r.rect(gx - 3, ay, 7, 1, on ? P.warn : P.warnAlt);
      r.rect(gx - 2, ay + 1, 5, 1, on ? P.warn : P.warnAlt);
      r.rect(gx - 1, ay + 2, 3, 1, on ? P.warn : P.warnAlt);
    }
    let y = this.groundY - this.h;
    if (this.state === 'warn') return;
    if (this.state === 'fall') y -= this.dropH * (1 - this.pt / this.fall);
    if (this.state === 'fade') r.setAlpha(1 - this.pt / FADE_TIME);
    if (this.kind === 'container') this._drawContainer(r, left, Math.round(y));
    else this._drawIce(r, left, Math.round(y));
    r.setAlpha(1);
  }

  _drawContainer(r, x, y) {
    const C = MINIBOSS_PAL.cranebot.containers[this.skin % MINIBOSS_PAL.cranebot.containers.length];
    r.rect(x, y, this.w, this.h, C.main);
    r.rect(x, y, this.w, 2, C.light);
    r.rect(x, y + this.h - 2, this.w, 2, C.dark);
    for (let i = 3; i < this.w - 2; i += 4) r.rect(x + i, y + 2, 1, this.h - 4, C.dark);
    r.rect(x, y, 2, this.h, C.dark);
    r.rect(x + this.w - 2, y, 2, this.h, C.dark);
    r.rect(x + 1, y + 1, 1, 1, MINIBOSS_PAL.cranebot.magnetTip);
  }

  _drawIce(r, x, y) {
    const C = MINIBOSS_PAL.snowcart;
    for (let i = 0; i < this.h; i++) {
      const rw = Math.max(2, Math.round(this.w * (1 - i / this.h)));
      const rx = x + Math.floor((this.w - rw) / 2);
      r.rect(rx, y + i, rw, 1, C.shard);
      r.rect(rx, y + i, 1, 1, C.shardLight);
      r.rect(rx + rw - 1, y + i, 1, 1, C.shardDark);
    }
  }
}

const COMMON_STATES = {
  // Doğuştan sonra yenilmez giriş: bant + sarsıntı (LevelScene 'miniboss:intro' dinler)
  intro: {
    enter(e) {
      e.anim.play('idle', true);
      e.invulnerable = true;
      e.vx = 0;
      bus.emit('miniboss:intro', { boss: e, x: e.cx, y: e.cy });
    },
    update(e, dt) {
      e.brake(dt);
      e.face();
      if (e.sm.time >= M.INTRO_TIME) {
        e.invulnerable = false;
        e.introDone = true;
        e.cooldown = 0.7;
        e.sm.change(e.defaultState);
      }
    },
  },

  // Faz 2'ye geçiş: yenilmez, ortada görünüm değişir (onPhase2)
  transition: {
    enter(e) {
      e.anim.play('hurt', true);
      e.attack = null;
      e.telegraph = 0;
      e.invulnerable = true;
      e.vx = 0;
      e.vulnMult = 1;
      e.hazards.length = 0;
      e.extraSources.length = 0;
    },
    update(e, dt) {
      e.brake(dt, 700);
      if (e.phase === 1 && e.sm.time >= 0.5) {
        e.phase = 2;
        e.onPhase2();
        e.anim.play('hurt', true);
        bus.emit('miniboss:phase2', { boss: e, x: e.cx, y: e.cy });
      }
      if (e.sm.time >= M.TRANSITION_TIME) {
        e.invulnerable = false;
        e.cooldown = 0.5;
        e.sm.change(e.defaultState);
      }
    },
  },
};

export class MiniBoss extends EnemyBase {
  /**
   * @param {object} cfg    EnemyBase cfg (type, w, h, hp, speed, sprite, anims ...)
   * @param {object} meta   { name, phase2Text }
   */
  constructor(x, groundY, bank, cfg, aiStates, defaultState, meta) {
    super(x, groundY, {
      gold: [40, 60], healChance: 1, ammoChance: 0.6, knockMult: 0, launchable: false, superArmor: true,
      aggroRange: 9999, hpBar: false, spawnTime: 0.45, ...cfg,
    }, bank, { ...COMMON_STATES, ...aiStates }, defaultState);
    this.name = meta.name;
    this.phase2Text = meta.phase2Text || 'OFKE!';
    this.isBoss = true;
    this.isMiniBoss = true;
    this.phase = 1;
    this.displayHp = this.hp;
    this.introDone = false;
    this.invulnerable = false;
    this.vulnMult = 1;          // savunmasız pencerede hasar çarpanı
    this.hazards = [];          // StrikeZone listesi
    this.rt = 0;                // çizim zamanı (uyarı yanıp sönmesi)
    this.aggro = true;
  }

  recover() {
    if (!this.introDone && !this.sm.is('intro')) this.sm.change('intro');
    else if (this.introDone) super.recover();
  }

  canBeHit() {
    return this.alive && !this.invulnerable && this.invuln <= 0 && !this.sm.is('spawn', 'intro', 'transition', 'dead');
  }

  /** Faz 2 görünümü / değerleri (alt sınıf). */
  onPhase2() {}

  receiveHit(hit) {
    if (!this.canBeHit()) return false;
    if (this.vulnMult !== 1) hit.damage = Math.max(1, Math.round(hit.damage * this.vulnMult));
    const ok = super.receiveHit(hit);
    if (ok && this.alive && this.phase === 1 && this.hp <= this.maxHp * M.PHASE2_AT && !this.sm.is('transition')) {
      this.sm.change('transition');
    }
    return ok;
  }

  die(hit) {
    this.hazards.length = 0;
    this.vulnMult = 1;
    const w = this.world;
    if (w) for (const m of w.enemies) if (m !== this && m.alive && m.summonedBy === this) m.die(null);
    super.die(hit);
    bus.emit('miniboss:defeated', { boss: this, type: this.type, x: this.cx, y: this.cy });
  }

  /** Arena sınırları [minX, maxX] (arena yoksa bölüm sınırı). */
  range() {
    const a = this.arena;
    if (a && a.bounds) return [a.bounds.x + 14, a.bounds.x + a.bounds.w - 14];
    const L = this.world && this.world.level;
    return [24, (L ? L.pixelW : 4000) - 24];
  }

  /** Uyarılı düşen tehlike ekler. */
  addZone(o) {
    const z = new StrikeZone(this, { groundY: this.bottom, ...o });
    this.hazards.push(z);
    return z;
  }

  /**
   * Tehlike alanı x konumları: biri doğrudan `px`'te (oyuncunun üstü), diğerleri iki yana `step` aralıkla yayılır;
   * arena dışına taşan / çakışan adaylar atlanır (kenarda sıkışmadan istenen sayıya ulaşılır).
   */
  spreadXs(count, px, step, minGap) {
    const [mn, mx] = this.range();
    const xs = [];
    const add = (x) => {
      if (x < mn || x > mx || xs.length >= count || xs.some((o) => Math.abs(o - x) < minGap)) return;
      xs.push(x);
    };
    add(Math.min(mx, Math.max(mn, px)));
    for (let k = 1; xs.length < count && k < 14; k++) {
      const j = rng.range(-5, 5);
      const side = rng.chance(0.5) ? 1 : -1;
      add(px + side * k * step + j);
      add(px - side * k * step - j);
    }
    return xs;
  }

  /** Bu boss'un çağırdığı canlı düşman sayısı. */
  summonCount() {
    return this.world ? this.world.enemies.filter((m) => m.alive && m.summonedBy === this).length : 0;
  }

  update(dt, world) {
    this.world = world;
    this.rt += dt;
    this.displayHp += (this.hp - this.displayHp) * Math.min(1, dt * 3);
    this.extraSources.length = 0;
    for (const z of this.hazards) {
      z.update(dt);
      if (z.source && z.source.alive && z.source.box) this.extraSources.push(z.source);
    }
    this.hazards = this.hazards.filter((z) => !z.done);
    super.update(dt, world);
  }

  renderExtra(r) {
    for (const z of this.hazards) z.render(r, this.rt);
  }
}
