// GERÇEK FİNAL BOSS (Paket D — Bölüm 16 Reaktör Odası & Boss Rush): OMEGA ÇEKİRDEK — 64×64, 3 Fazlı
// Can barında 2 eşik çizgisi (%66 ve %33) ve faza göre renk (Mor → Turuncu → Parlak Kırmızı).
//
// Oynanış ve Geometri Garantileri:
//   - 50×52 geniş hurtbox (64×64 zırhlı çekirdek gövdesini tam kaplar): alt platform (satır 9),
//     üst platform (satır 7), zıplayarak atış ve alçak saldırılarda yerden ateş/kombo %100 isabet eder.
//   - Dönen enerji uyduları yalnızca yakın temas tehlikesidir; oyuncunun mermilerini YUTMAZ.
//   - Sıfır Kör Nokta: sol/sağ üst veya alt platformda sabit bekleyen oyuncuya doğrudan nişanlı
//     360° plazma yaylımı, oyuncu yüksekliğine hizalanan boydan boya çekirdek hücumu (coreDash),
//     üst platformları da kesen yüksek tarama lazeri ve tam boy enerji sütunlarıyla ulaşır.

import { EnemyBase } from './EnemyBase.js';
import { SHOCKWAVE } from './Boss.js';
import { AttackInstance } from '../../combat/Hitbox.js';
import { bus } from '../../core/EventBus.js';
import { rng, clamp } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';
import { PAL } from '../../gfx/Palette.js';

const C = CONFIG.COMBAT;

export const OMEGA_PHASE_MARKS = [2 / 3, 1 / 3];

const SHIELD_HIT = {
  name: 'omegaShield', damage: 10, box: { fx: 0, fy: 0, w: 10, h: 10 },
  active: [0, 9], total: 9,
  knockX: 165, knockY: 155, stun: 0.28, hitstop: C.HITSTOP_LIGHT, shake: 0.2, heavy: false, radial: true,
};

const DASH_HIT = {
  name: 'omegaDash', damage: 14, box: { fx: 0, fy: 4, w: 46, h: 42 }, centered: true,
  active: [0, 4], total: 4,
  knockX: 230, knockY: 190, stun: 0.38, hitstop: C.HITSTOP_HEAVY, shake: 0.36, heavy: true, radial: true,
};

const BEAM_HIT = {
  name: 'omegaBeam', damage: 14, box: { fx: 0, fy: 0, w: 14, h: 120 },
  active: [0, 9], total: 9,
  knockX: 190, knockY: 220, stun: 0.38, hitstop: C.HITSTOP_HEAVY, shake: 0.34, heavy: true, radial: true,
};

const COLUMN_HIT = {
  name: 'omegaColumn', damage: 14, box: { fx: 0, fy: 0, w: 18, h: 168 },
  active: [0, 9], total: 9,
  knockX: 140, knockY: 280, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: 0.35, heavy: true, radial: true,
};

const SQUEEZE_HIT = {
  name: 'omegaSqueeze', damage: 15, box: { fx: 0, fy: 0, w: 12, h: 176 },
  active: [0, 9], total: 9,
  knockX: 210, knockY: 230, stun: 0.42, hitstop: C.HITSTOP_HEAVY, shake: 0.38, heavy: true, radial: true,
};

const PULSE_HIT = {
  name: 'omegaPulse', damage: 13, box: { fx: 0, fy: 0, w: 62, h: 56 }, centered: true,
  active: [0, 0.16], total: 0.16,
  knockX: 220, knockY: 220, stun: 0.38, hitstop: C.HITSTOP_HEAVY, shake: 0.36, heavy: true, radial: true,
};

const PLASMA_BOLT_DEF = {
  name: 'omegaPlasma', damage: 11, knockX: 150, knockY: 160, stun: 0.3, hitstop: 0.03, shake: 0.2, heavy: false,
};

const PHASE_TUNE = {
  1: { swaySpeed: 1.35, swayAmp: 74, cd: [0.85, 1.2] },
  2: { swaySpeed: 1.85, swayAmp: 92, cd: [0.7, 1.05] },
  3: { swaySpeed: 2.4, swayAmp: 106, cd: [0.55, 0.85] },
};

// ---------------------------------------------------------------------------
// Yardımcı saldırı nesneleri (extraSources sızıntısız yönetilir)
// ---------------------------------------------------------------------------

/** Zeminden tavana uzanan uyarı çizgili enerji sütunu (üst platformları da tam kapsar). */
class ReactorColumn {
  constructor(boss, x, floorY, delay, color, hiColor) {
    this.boss = boss;
    this.x = x;
    this.floorY = floorY;
    this.colH = 168;
    this.timer = delay + 0.65;
    this.state = 'warn';
    this.active = 0;
    this.color = color;
    this.hiColor = hiColor;
    this.source = null;
    this.done = false;
  }

  update(dt) {
    if (this.state === 'warn') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = 'on';
        this.active = 0.38;
        this.source = new AttackInstance(this.boss, COLUMN_HIT, 'enemy');
        this.source.box = { x: this.x - 9, y: this.floorY - this.colH, w: 18, h: this.colH };
        this.source.originX = this.x;
        this.boss.extraSources.push(this.source);
        bus.emit('emperor:column', { x: this.x, y: this.floorY });
      }
    } else if (this.state === 'on') {
      this.active -= dt;
      if (this.active <= 0) this.destroy();
    }
  }

  destroy() {
    this.done = true;
    if (this.source) this.source.alive = false;
  }

  render(r, time) {
    const x = Math.round(this.x);
    const gy = this.floorY;
    if (this.state === 'warn') {
      if (this.timer > 0.65) return;
      const on = Math.floor(time * 16) % 2 === 0;
      r.rect(x - 10, gy - 2, 20, 2, on ? this.hiColor : this.color);
      r.setAlpha(on ? 0.48 : 0.22);
      r.rect(x - 2, gy - this.colH, 4, this.colH - 2, this.color);
      r.rect(x - 9, gy - this.colH, 1, this.colH - 2, this.hiColor);
      r.rect(x + 8, gy - this.colH, 1, this.colH - 2, this.hiColor);
      r.setAlpha(1);
      return;
    }
    const k = Math.max(0, this.active / 0.38);
    const h = Math.round(this.colH * Math.min(1, (1 - k) * 4 + 0.35));
    r.setAlpha(0.38);
    r.rect(x - 12, gy - h, 24, h, this.color);
    r.setAlpha(1);
    r.rect(x - 8, gy - h, 16, h, this.color);
    r.rect(x - 4, gy - h, 8, h, this.hiColor);
    r.rect(x - 1, gy - h, 2, h, PAL.white);
  }
}

/** Faz 3: İki yandan merkeze sıkıştıran hareketli dikey lazer çifti (yan platformları süpürür). */
class SqueezeLaserPair {
  constructor(boss, leftX, rightX, midX, topY, floorY) {
    this.boss = boss;
    this.lx = leftX;
    this.rx = rightX;
    this.midX = midX;
    this.topY = topY;
    this.floorY = floorY;
    this.gapHalf = 42;
    this.state = 'warn';
    this.timer = 0.7;
    this.speed = 98;
    this.hold = 0.24;
    this.srcL = null;
    this.srcR = null;
    this.done = false;
  }

  update(dt) {
    if (this.state === 'warn') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = 'sweep';
        this.srcL = new AttackInstance(this.boss, SQUEEZE_HIT, 'enemy');
        this.srcR = new AttackInstance(this.boss, SQUEEZE_HIT, 'enemy');
        this.boss.extraSources.push(this.srcL, this.srcR);
        this._sync();
        bus.emit('omega:laser', { x: this.midX, y: this.floorY });
      }
      return;
    }
    if (this.state === 'sweep') {
      const stopL = this.midX - this.gapHalf;
      const stopR = this.midX + this.gapHalf;
      this.lx = Math.min(stopL, this.lx + this.speed * dt);
      this.rx = Math.max(stopR, this.rx - this.speed * dt);
      this._sync();
      if (this.lx >= stopL && this.rx <= stopR) {
        this.hold -= dt;
        if (this.hold <= 0) this.destroy();
      }
    }
  }

  _sync() {
    const h = this.floorY - this.topY;
    if (this.srcL) {
      this.srcL.box = { x: this.lx - 6, y: this.topY, w: 12, h };
      this.srcL.originX = this.lx;
    }
    if (this.srcR) {
      this.srcR.box = { x: this.rx - 6, y: this.topY, w: 12, h };
      this.srcR.originX = this.rx;
    }
  }

  destroy() {
    this.done = true;
    if (this.srcL) this.srcL.alive = false;
    if (this.srcR) this.srcR.alive = false;
  }

  render(r, time) {
    const h = this.floorY - this.topY;
    for (const rawX of [this.lx, this.rx]) {
      const x = Math.round(rawX);
      r.rect(x - 6, this.topY - 2, 12, 5, PAL.omegaArmorDark);
      r.rect(x - 3, this.topY + 2, 6, 2, PAL.omegaRed);
      if (this.state === 'warn') {
        const on = Math.floor(time * 18) % 2 === 0;
        r.setAlpha(on ? 0.85 : 0.35);
        r.rect(x - 1, this.topY + 4, 2, h - 4, on ? PAL.white : PAL.omegaRed);
        r.rect(x - 8, this.floorY - 2, 16, 2, PAL.omegaRed);
        r.setAlpha(1);
      } else {
        const w = Math.floor(time * 30) % 2;
        r.setAlpha(0.35);
        r.rect(x - 8 - w, this.topY + 3, 16 + w * 2, h - 3, PAL.omegaRed);
        r.setAlpha(1);
        r.rect(x - 5, this.topY + 3, 10, h - 3, PAL.omegaRed);
        r.rect(x - 2, this.topY + 3, 4, h - 3, '#ffb0c0');
        r.rect(x - 1, this.topY + 3, 2, h - 3, PAL.white);
        r.rect(x - 8, this.floorY - 3, 16, 3, PAL.white);
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Omega Çekirdek Durum Makinesi
// ---------------------------------------------------------------------------

const STATES = {
  intro: {
    enter(e) {
      e.anim.play('charge', true);
      e.invulnerable = true;
      e.vx = 0;
      e.vy = 0;
      bus.emit('boss:intro', { boss: e });
    },
    update(e, dt) {
      e._moveToHover(e.arenaMidX, e.baseHoverY, dt, 3.8);
      if (e.sm.time >= 1.3) {
        e.invulnerable = false;
        e.cooldown = 0.5;
        e.sm.change('hover');
      }
    },
  },

  hover: {
    enter(e) {
      e.anim.play('idle');
    },
    update(e, dt) {
      const tune = PHASE_TUNE[e.phase];
      e.swayT += dt * tune.swaySpeed;
      // Oyuncunun dikey yüksekliğine kısmen uyum sağlayarak dinamik süzülür (hem mermi hem yakın dövüşe açık)
      const playerBiasY = e.player ? clamp((e.player.cy - e.baseHoverY) * 0.35, -18, 28) : 0;
      const tx = e.arenaMidX + Math.sin(e.swayT) * tune.swayAmp;
      const ty = e.baseHoverY + playerBiasY + Math.sin(e.swayT * 2) * 5;
      e._moveToHover(tx, ty, dt, 4.4);
      e.face();

      // Oyuncu bir platformda sabit bekliyorsa anti-camp sayacını hızlandır
      if (e.player && e.player.alive && e.player.bottom < e.groundLevel - 12) {
        e.campTimer += dt;
      } else {
        e.campTimer = Math.max(0, e.campTimer - dt * 1.5);
      }

      if (e.cooldown > 0 || !e.player || !e.player.alive) return;
      e.sm.change(e.chooseAttack());
    },
  },

  // ---------------- TÜM FAZLAR: Oyuncuya doğrudan 360° nişanlı plazma yaylımı ----------------
  aimedSalvo: {
    enter(e) {
      e.anim.play('charge', true);
      e.telegraph = 0.55;
      e.volleyCount = e.phase === 1 ? 1 : 2;
      e.volleyTimer = 0;
      e._lockAim();
    },
    update(e, dt) {
      // Saldırı öncesi oyuncudan karşı yarıya açılarak net nişan hattı kurar
      const side = e.player && e.player.cx < e.arenaMidX ? 1 : -1;
      const holdX = e.arenaMidX + side * 48;
      e._moveToHover(holdX, e.baseHoverY, dt, 4.2);
      if (e.sm.time < 0.52) e._lockAim();

      if (e.sm.time >= 0.55 && e.volleyCount > 0) {
        e.volleyTimer -= dt;
        if (e.volleyTimer <= 0) {
          e._lockAim();
          e.anim.play('fire', true);
          e._fireAimedSpread();
          e.volleyCount--;
          e.volleyTimer = 0.32;
        }
      }
      if (e.volleyCount <= 0 && e.sm.time >= (e.phase === 1 ? 0.82 : 1.1)) {
        e.salvoCd = e.phase === 1 ? 2.4 : 2.0;
        e.endAttack(...PHASE_TUNE[e.phase].cd);
        e.sm.change('hover');
      }
    },
  },

  // ---------------- TÜM FAZLAR: Oyuncunun yüksekliğine inip/çıkıp boydan boya çekirdek hücumu ----------------
  coreDashPrep: {
    enter(e) {
      e.anim.play('charge', true);
      e.telegraph = 0.62;
      e.campTimer = 0;
      // Oyuncunun bulunduğu kat yüksekliğine (zemin, alt platform veya üst platform) tam hizalan!
      const py = e.player ? e.player.cy : e.groundLevel - 24;
      e.dashY = clamp(py, e.groundLevel - 104, e.groundLevel - 28);
      const startLeft = e.player ? e.player.cx > e.arenaMidX : e.cx < e.arenaMidX;
      e.dashDir = startLeft ? 1 : -1;
      e.dashStartX = startLeft ? e.arenaLeft + 34 : e.arenaRight - 34;
    },
    update(e, dt) {
      e._moveToHover(e.dashStartX, e.dashY, dt, 8.5);
      if (e.sm.time >= 0.62) e.sm.change('coreDash');
    },
  },

  coreDash: {
    enter(e) {
      e.anim.play('fire', true);
      e.facing = e.dashDir;
      e.startAttack(DASH_HIT);
      e.updateAttack(0);
      const spd = e.phase === 3 ? 355 : e.phase === 2 ? 320 : 285;
      e.vx = e.dashDir * spd;
      e.vy = 0;
      bus.emit('emperor:dash', { x: e.cx, y: e.cy, dir: e.dashDir });
    },
    update(e, dt) {
      const spd = e.phase === 3 ? 355 : e.phase === 2 ? 320 : 285;
      e.vx = e.dashDir * spd;
      e.vy = clamp((e.dashY - e.cy) * 8, -90, 90);
      e.updateAttack(e.sm.time);
      const stopLeft = e.arenaLeft + 30;
      const stopRight = e.arenaRight - 30;
      if ((e.dashDir > 0 && e.cx >= stopRight) || (e.dashDir < 0 && e.cx <= stopLeft) || e.sm.time >= 1.35) {
        e.attack = null;
        e.vx = 0;
        e.vy = 0;
        bus.emit('boss:dashEnd', { x: e.cx, y: e.cy, wall: true });
        e.dashCd = e.phase === 3 ? 3.6 : 4.5;
        e.sm.change('dashRecover');
      }
      if (dt < 0) e.vx = 0;
    },
    exit(e) {
      e.attack = null;
    },
  },

  // Hücum sonrası kısa nefeslenme: yerdeki/platformdaki oyuncuya yakın dövüş fırsatı verir!
  dashRecover: {
    enter(e) {
      e.anim.play('idle');
      e.vx = 0;
      e.vy = 0;
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= (e.phase === 3 ? 0.5 : 0.7)) {
        e.endAttack(...PHASE_TUNE[e.phase].cd);
        e.sm.change('hover');
      }
    },
  },

  // ---------------- FAZ 1 & 2: Üst platformları da kesen yüksek tarama lazeri ----------------
  laserPrep: {
    enter(e) {
      e.anim.play('charge', true);
      e.telegraph = 0.68;
      // Oyuncunun bulunduğu kanattan başlayıp arenayı boydan boya süpürür;
      // cy = groundLevel - 130 (y=62) yüksekliğine çıkar ki satır 7 (y=86..112) platformunu da tarasın!
      const startLeft = e.player ? e.player.cx < e.arenaMidX : true;
      e.sweepStartX = startLeft ? e.arenaLeft + 28 : e.arenaRight - 28;
      e.sweepDir = startLeft ? 1 : -1;
      e.sweepHoverY = e.groundLevel - 126;
    },
    update(e, dt) {
      e._moveToHover(e.sweepStartX, e.sweepHoverY, dt, 7.5);
      if (e.sm.time >= 0.68) e.sm.change('laserSweep');
    },
  },

  laserSweep: {
    enter(e) {
      e.anim.play('fire', true);
      e.vx = e.sweepDir * (e.phase >= 2 ? 112 : 96);
      e.vy = 0;
      e.beamSource = new AttackInstance(e, BEAM_HIT, 'enemy');
      e.extraSources.push(e.beamSource);
      e._syncBeam();
      bus.emit('omega:laser', { x: e.cx, y: e.groundLevel });
    },
    update(e) {
      const minX = e.arenaLeft + 26;
      const maxX = e.arenaRight - 26;
      e.vx = e.sweepDir * (e.phase >= 2 ? 112 : 96);
      e.vy = clamp((e.sweepHoverY - e.cy) * 6, -80, 80);
      e._syncBeam();
      if ((e.sweepDir > 0 && e.cx >= maxX) || (e.sweepDir < 0 && e.cx <= minX) || e.sm.time >= 3.2) {
        if (e.beamSource) e.beamSource.alive = false;
        e.beamSource = null;
        e.vx = 0;
        e.laserCd = 4.8;
        e.endAttack(...PHASE_TUNE[e.phase].cd);
        e.sm.change('hover');
      }
    },
    exit(e) {
      if (e.beamSource) {
        e.beamSource.alive = false;
        e.beamSource = null;
      }
    },
  },

  // ---------------- FAZ 2 & 3: Çapraz + oyuncuya kilitli plazma yaylımı ----------------
  plasmaVolley: {
    enter(e) {
      e.anim.play('charge', true);
      e.telegraph = 0.55;
      e.volleyCount = e.phase === 3 ? 2 : 1;
      e.volleyTimer = 0;
      e._lockAim();
    },
    update(e, dt) {
      e._moveToHover(e.arenaMidX, e.baseHoverY - 4, dt, 4.5);
      if (e.sm.time >= 0.55 && e.volleyCount > 0) {
        e.volleyTimer -= dt;
        if (e.volleyTimer <= 0) {
          e._lockAim();
          e.anim.play('fire', true);
          e._firePlasmaFan(e.volleyCount % 2 === 0 ? 0.16 : 0);
          e.volleyCount--;
          e.volleyTimer = 0.34;
        }
      }
      if (e.volleyCount <= 0 && e.sm.time >= (e.phase === 3 ? 1.15 : 0.85)) {
        e.endAttack(...PHASE_TUNE[e.phase].cd);
        e.sm.change('hover');
      }
    },
  },

  // ---------------- FAZ 2 & 3: Tam boy enerji sütunları (1 sütun oyuncunun tam üstüne kilitlenir!) ----------------
  energyColumns: {
    enter(e) {
      e.anim.play('charge', true);
      e.telegraph = 0.55;
      e.spawnedCols = false;
      if (e.phase === 2 && e.world.hazards) {
        e.world.hazards.tempLowGravity = Math.max(e.world.hazards.tempLowGravity, 6.5);
        bus.emit('omega:lowgrav', { boss: e });
      }
    },
    update(e, dt) {
      e._moveToHover(e.arenaMidX, e.baseHoverY, dt, 4.5);
      if (!e.spawnedCols && e.sm.time >= 0.3) {
        e.spawnedCols = true;
        const col = e.phase === 3 ? PAL.omegaRed : PAL.omegaOrange;
        const hi = e.phase === 3 ? '#ffb8c8' : PAL.yellow;
        const span = e.arenaRight - e.arenaLeft - 52;
        const count = 4;
        for (let i = 0; i < count; i++) {
          const cx = clamp(e.arenaLeft + 26 + (span * i) / (count - 1), e.arenaLeft + 20, e.arenaRight - 20);
          e.columns.push(new ReactorColumn(e, cx, e.groundLevel, i * 0.1, col, hi));
        }
        // 5. sütun doğrudan oyuncunun o an durduğu platform/zemin X noktasına kilitlenir!
        if (e.player) {
          const px = clamp(e.player.cx, e.arenaLeft + 20, e.arenaRight - 20);
          e.columns.push(new ReactorColumn(e, px, e.groundLevel, 0.05, col, hi));
        }
        bus.emit('emperor:columns', { boss: e });
      }
      if (e.sm.time >= 1.35) {
        e.columnCd = e.phase === 3 ? 5.0 : 6.0;
        e.endAttack(...PHASE_TUNE[e.phase].cd);
        e.sm.change('hover');
      }
    },
  },

  // ---------------- FAZ 2: Dron / Bombacı çağırma (en fazla 2 aktif) ----------------
  summon: {
    enter(e) {
      e.anim.play('charge', true);
      e.telegraph = 0.5;
      e.summoned = false;
      bus.emit('boss:summon', { boss: e });
    },
    update(e, dt) {
      e._moveToHover(e.arenaMidX, e.baseHoverY - 4, dt, 4.0);
      if (!e.summoned && e.sm.time >= 0.5) {
        e.summoned = true;
        const need = Math.max(0, 2 - e.minionCount());
        for (let i = 0; i < need; i++) {
          const side = i === 0 ? -1 : 1;
          const sx = side < 0 ? e.arenaLeft + 24 : e.arenaRight - 24;
          const type = i === 0 ? 'drone' : (rng.chance(0.5) ? 'bomber' : 'drone');
          e.world.spawnEnemy(type, sx, e.groundLevel, { arena: e.arena });
        }
        e.summonCd = 13.5;
      }
      if (e.sm.time >= 0.85) {
        e.endAttack(0.7, 1.0);
        e.sm.change('hover');
      }
    },
  },

  // ---------------- FAZ 3: Yanlardan merkeze sıkıştıran hareketli lazerler ----------------
  squeezeLasers: {
    enter(e) {
      e.anim.play('charge', true);
      e.telegraph = 0.7;
      const topY = e.arena ? e.arena.bounds.y + 12 : e.groundLevel - 176;
      e.squeezers.push(new SqueezeLaserPair(
        e,
        e.arenaLeft + 14,
        e.arenaRight - 14,
        e.arenaMidX,
        topY,
        e.groundLevel
      ));
    },
    update(e, dt) {
      e._moveToHover(e.arenaMidX, e.baseHoverY, dt, 5.0);
      if (e.sm.time > 0.7) e.anim.play('fire', true);
      if (e.squeezers.length === 0 || e.sm.time >= 2.7) {
        e.squeezeCd = 5.8;
        e.endAttack(0.65, 0.95);
        e.sm.change('hover');
      }
    },
  },

  // ---------------- FAZ 3: Alçak çekirdek şok dalgaları + üst platform mermileri ----------------
  shockBarrage: {
    enter(e) {
      e.anim.play('charge', true);
      e.telegraph = 0.52;
      e.wavesLeft = 3;
      e.waveTimer = 0;
    },
    update(e, dt) {
      // Zemine yakın (cy = groundLevel - 38) iner: yerden düz yumruk ve mermiyle vurulabilir!
      e._moveToHover(e.arenaMidX, e.groundLevel - 38, dt, 6.5);
      if (e.sm.time >= 0.52 && e.wavesLeft > 0) {
        e.waveTimer -= dt;
        if (e.waveTimer <= 0) {
          e.anim.play('shock', true);
          e.startAttack(PULSE_HIT);
          e.updateAttack(0);
          for (const dir of [-1, 1]) {
            e.world.projectiles.spawn(SHOCKWAVE, e.arenaMidX + dir * 20, e.groundLevel - 6, dir, 'enemy', e);
          }
          // Platformda bekleyen oyuncuya da her şokta kilitli plazma atışı gider
          e._lockAim();
          e._fireSingleAimed(205);
          bus.emit('omega:burst', { x: e.cx, y: e.groundLevel });
          bus.emit('boss:slam', { x: e.arenaMidX, y: e.groundLevel });
          e.wavesLeft--;
          e.waveTimer = 0.44;
        }
      }
      if (e.attack && e.waveTimer < 0.28) e.attack = null;
      if (e.wavesLeft <= 0 && e.sm.time >= 1.95) {
        e.attack = null;
        e.shockCd = 5.2;
        e.endAttack(0.65, 0.95);
        e.sm.change('hover');
      }
    },
  },

  // ---------------- Faz Geçişleri (%66 → Faz 2, %33 → Faz 3) ----------------
  transition: {
    enter(e, params) {
      e.anim.play('hurt', true);
      e.attack = null;
      e.telegraph = 0;
      e.invulnerable = true;
      e.vx = 0;
      e.vy = 0;
      e.nextPhase = params.phase;
      e.clearFx();
      bus.emit('boss:phase2start', { boss: e, x: e.cx, y: e.cy });
    },
    update(e, dt) {
      e._moveToHover(e.arenaMidX, e.baseHoverY, dt, 5.0);
      if (e.phase !== e.nextPhase && e.sm.time >= 0.65) {
        e.phase = e.nextPhase;
        e.anim.play('charge', true);
        if (e.phase === 2) {
          e.shieldsActive = false;
          if (e.world.hazards) {
            e.world.hazards.tempLowGravity = 7.0;
            bus.emit('omega:lowgrav', { boss: e });
          }
          bus.emit('boss:phase2', { boss: e, x: e.cx, y: e.cy });
        } else if (e.phase === 3) {
          e.shieldsActive = false;
          if (e.world.hazards) e.world.hazards.tempLowGravity = 0;
          bus.emit('boss:phase3', { boss: e, x: e.cx, y: e.cy });
        }
      }
      if (e.sm.time >= 1.65) {
        e.invulnerable = false;
        e.cooldown = 0.3;
        e.sm.change(e.phase === 3 ? 'squeezeLasers' : 'plasmaVolley');
      }
    },
  },

  // ---------------- Epik Ölüm ve Reaktör Sönme Sekansı ----------------
  bossDeath: {
    enter(e) {
      e.anim.play('meltdown', true);
      e.attack = null;
      e.telegraph = 0;
      e.vx = 0;
      e.vy = 0;
      e.shieldsActive = false;
      e.clearFx();
      if (e.world && e.world.hazards) e.world.hazards.tempLowGravity = 0;
      e.boomTimer = 0;
      e.poweredDown = false;
    },
    update(e, dt) {
      if (e.sm.time < 2.5) {
        e.vx = Math.sin(e.sm.time * 42) * 18;
        e.vy = Math.cos(e.sm.time * 35) * 12;
        e.boomTimer -= dt;
        if (e.boomTimer <= 0) {
          e.boomTimer = e.sm.time > 1.6 ? 0.07 : 0.12;
          bus.emit('boss:explosion', {
            x: e.cx + rng.range(-26, 26),
            y: e.cy + rng.range(-26, 26),
            big: e.sm.time > 1.5,
          });
        }
      } else {
        if (!e.poweredDown) {
          e.poweredDown = true;
          e.vx = 0;
          e.vy = 14;
          e.anim.play('dead', true);
          bus.emit('omega:powerDown', { boss: e, x: e.cx, y: e.cy });
        }
        e.vy = Math.max(0, e.vy - 12 * dt);
      }
      if (e.sm.time >= 3.6) {
        bus.emit('enemy:dead', { enemy: e, x: e.cx, y: e.cy, loot: e.rollLoot(), type: 'omega' });
        bus.emit('boss:defeated', { boss: e, x: e.cx, y: e.cy });
        e.removed = true;
      }
    },
  },
};

export class OmegaCore extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'omega',
      w: 52,
      h: 56,
      hp: 1080,
      speed: 64,
      sprite: 'omega1',
      anims: {
        idle: { frames: ['idle0', 'idle1'], fps: 3, loop: true },
        charge: { frames: ['charge', 'idle1'], fps: 8, loop: true },
        fire: { frames: ['fire'], fps: 1, loop: true },
        shock: { frames: ['shock'], fps: 1, loop: true },
        hurt: { frames: ['hurt'], fps: 1, loop: true },
        meltdown: { frames: ['meltdown', 'hurt'], fps: 12, loop: true },
        dead: { frames: ['dead'], fps: 1, loop: true },
        air: { frames: ['hurt'], fps: 1, loop: true },
        down: { frames: ['dead'], fps: 1, loop: true },
      },
      gold: [90, 120],
      healChance: 1,
      ammoChance: 1,
      superArmor: true,
      launchable: false,
      knockMult: 0,
      aggroRange: 9999,
      hpBar: false,
      spawnTime: 0.1,
      noToken: true,
      nav: { disabled: true },
    }, bank, STATES, 'hover');

    // baseHoverY = groundY - 72 (120): 52×56 hurtbox [y = 92..148] aralığını tam kaplar!
    // Üst platform (satır 7, mermi y=96), alt platform (satır 9, mermi y=128) ve yerden zıplama mermileri %100 çarpar.
    this.groundLevel = groundY;
    this.baseHoverY = groundY - 72;
    this.y = this.baseHoverY - this.h / 2;
    this.prevY = this.y;

    this.name = 'OMEGA CEKIRDEK';
    this.isBoss = true;
    this.music = 'omegafinal';
    this.phase = 1;
    this.phaseMarks = OMEGA_PHASE_MARKS;
    this.barColors = {
      1: [PAL.omegaPurple, '#f0c0ff', '#9234d8'],
      2: [PAL.omegaOrange, '#ffe4a8', '#ff5418'],
      3: [PAL.omegaRed, '#ffc8d4', '#c80c28'],
    };
    this.displayHp = this.hp;
    this.invulnerable = false;
    this.noGravity = true;
    this.aggro = true;

    this.swayT = 0;
    this.shieldAngle = 0;
    this.shieldsActive = true;
    this.shields = [
      { x: x, y: this.cy, source: null },
      { x: x, y: this.cy, source: null },
    ];
    this.beamSource = null;
    this.columns = [];
    this.squeezers = [];

    this.aimAngle = Math.PI / 2;
    this.dashY = this.baseHoverY;
    this.dashDir = -1;
    this.dashStartX = x;
    this.campTimer = 0;

    this.salvoCd = 0.6;
    this.dashCd = 2.0;
    this.laserCd = 1.2;
    this.columnCd = 1.4;
    this.summonCd = 2.5;
    this.squeezeCd = 1.0;
    this.shockCd = 2.0;
    this.lowGravRefreshCd = 12.0;
  }

  get arenaLeft() {
    return this.arena ? this.arena.bounds.x : this.cx - 192;
  }

  get arenaRight() {
    return this.arena ? this.arena.bounds.x + this.arena.bounds.w : this.cx + 192;
  }

  get arenaMidX() {
    return (this.arenaLeft + this.arenaRight) / 2;
  }

  recover() {
    this.sm.change(this.sm.is('spawn') ? 'intro' : 'hover');
  }

  spritePrefix() {
    return `omega${this.phase}`;
  }

  canBeHit() {
    return this.alive && !this.invulnerable && !this.sm.is('spawn', 'intro', 'transition', 'bossDeath');
  }

  _moveToHover(tx, ty, dt, gain = 4.5) {
    this.vx = clamp((tx - this.cx) * gain, -210, 210);
    this.vy = clamp((ty - this.cy) * gain, -190, 190);
    if (Math.abs(tx - this.cx) < 1.5 && dt > 0) this.vx *= 0.5;
  }

  _lockAim() {
    if (!this.player) return;
    this.aimAngle = Math.atan2(this.player.cy - this.cy, this.player.cx - this.cx);
  }

  _fireSingleAimed(spd = 190) {
    const vx = Math.cos(this.aimAngle) * spd;
    const vy = Math.sin(this.aimAngle) * spd;
    this.world.projectiles.spawn({
      type: this.phase >= 2 ? 'dlaser' : 'eshuriken',
      speed: spd,
      vx,
      vy,
      w: 8,
      h: 8,
      life: 2.4,
      pierce: false,
      gravity: 0,
      def: PLASMA_BOLT_DEF,
    }, this.cx, this.cy, vx >= 0 ? 1 : -1, 'enemy', this);
  }

  /** Oyuncunun tam konumuna (üst/alt platform veya zemin) 360° açılı yaylım ateşi. */
  _fireAimedSpread() {
    const offsets = this.phase === 3 ? [-0.34, -0.17, 0, 0.17, 0.34] : [-0.22, 0, 0.22];
    const spd = this.phase === 3 ? 205 : this.phase === 2 ? 190 : 176;
    for (const off of offsets) {
      const a = this.aimAngle + off;
      const vx = Math.cos(a) * spd;
      const vy = Math.sin(a) * spd;
      this.world.projectiles.spawn({
        type: this.phase >= 2 ? 'dlaser' : 'eshuriken',
        speed: spd,
        vx,
        vy,
        w: 8,
        h: 8,
        life: 2.4,
        pierce: false,
        gravity: 0,
        def: PLASMA_BOLT_DEF,
      }, this.cx, this.cy, vx >= 0 ? 1 : -1, 'enemy', this);
    }
    bus.emit('omega:burst', { x: this.cx, y: this.cy });
  }

  /** Faz 2 & 3: Hem oyuncunun yönüne kilitli hem de arenayı tarayan geniş plazma yelpazesi. */
  _firePlasmaFan(angleShift = 0) {
    const base = this.player ? Math.atan2(this.player.cy - this.cy, this.player.cx - this.cx) : Math.PI / 2;
    const offsets = [-0.52, -0.26, 0, 0.26, 0.52];
    const spd = this.phase === 3 ? 205 : 182;
    for (const off of offsets) {
      const a = base + off + angleShift;
      const vx = Math.cos(a) * spd;
      const vy = Math.sin(a) * spd;
      this.world.projectiles.spawn({
        type: this.phase === 3 ? 'dlaser' : 'eshuriken',
        speed: spd,
        vx,
        vy,
        w: 8,
        h: 8,
        life: 2.4,
        pierce: false,
        gravity: 0,
        def: PLASMA_BOLT_DEF,
      }, this.cx, this.cy, vx >= 0 ? 1 : -1, 'enemy', this);
    }
    bus.emit('omega:burst', { x: this.cx, y: this.cy });
  }

  _syncBeam() {
    if (!this.beamSource) return;
    // Çekirdeğin alt-ortasından (cy + 12) zemine kadar iner: cy=66 iken y=78..192 olur,
    // satır 7 (y=86..112) ve satır 9 (y=118..144) platformlarını da tam keser!
    const topY = Math.round(this.cy + 12);
    const h = Math.max(16, this.groundLevel - topY);
    this.beamSource.box = { x: this.cx - 7, y: topY, w: 14, h };
    this.beamSource.originX = this.cx;
  }

  minionCount() {
    return this.world.enemies.filter((m) => m.alive && m !== this && (m.type === 'drone' || m.type === 'bomber')).length;
  }

  chooseAttack() {
    // Faz 3: Kritik Erime — sıkıştıran yan lazerler (yan platformları da süpürür) ve şok barajı garantili döner
    if (this.phase === 3) {
      if (this.squeezeCd <= 0) {
        this.campTimer = 0;
        return 'squeezeLasers';
      }
      if (this.shockCd <= 0) return 'shockBarrage';
      if (this.campTimer > 1.3 && this.dashCd <= 0) return 'coreDashPrep';
      if (this.columnCd <= 0 && rng.chance(0.45)) return 'energyColumns';
      this.campTimer = 0;
      return 'plasmaVolley';
    }

    // Faz 1 & 2: Oyuncu üst/yan platformda 1,2 sn'den fazla sabit beklediyse doğrudan o kata saldır!
    if (this.campTimer > 1.2) {
      this.campTimer = 0;
      if (this.phase >= 2 && this.columnCd <= 0) return 'energyColumns';
      if (this.dashCd <= 0 && rng.chance(0.6)) return 'coreDashPrep';
      return 'aimedSalvo';
    }

    if (this.phase === 1) {
      if (this.laserCd <= 0 && rng.chance(0.45)) return 'laserPrep';
      if (this.dashCd <= 0 && rng.chance(0.45)) return 'coreDashPrep';
      return 'aimedSalvo';
    }

    // Faz 2
    if (this.summonCd <= 0 && this.minionCount() < 2) return 'summon';
    if (this.columnCd <= 0 && rng.chance(0.5)) return 'energyColumns';
    if (this.dashCd <= 0 && rng.chance(0.4)) return 'coreDashPrep';
    if (this.laserCd <= 0 && rng.chance(0.35)) return 'laserPrep';
    return 'plasmaVolley';
  }

  _updateShields(dt) {
    if (!this.shieldsActive || !this.alive || this.sm.is('spawn', 'intro', 'transition', 'bossDeath')) {
      for (const sh of this.shields) {
        if (sh.source) {
          sh.source.alive = false;
          sh.source = null;
        }
      }
      return;
    }
    this.shieldAngle += dt * 1.75;
    const radius = 38;
    for (let i = 0; i < 2; i++) {
      const a = this.shieldAngle + i * Math.PI;
      const sx = this.cx + Math.cos(a) * radius;
      const sy = this.cy + Math.sin(a) * radius;
      const sh = this.shields[i];
      sh.x = sx;
      sh.y = sy;
      if (!sh.source || !sh.source.alive) {
        sh.source = new AttackInstance(this, SHIELD_HIT, 'enemy');
        this.extraSources.push(sh.source);
      }
      sh.source.box = { x: sx - 5, y: sy - 5, w: 10, h: 10 };
      sh.source.originX = this.cx;
    }
  }

  clearFx() {
    if (this.beamSource) {
      this.beamSource.alive = false;
      this.beamSource = null;
    }
    for (const sh of this.shields) {
      if (sh.source) {
        sh.source.alive = false;
        sh.source = null;
      }
    }
    for (const c of this.columns) c.destroy();
    this.columns.length = 0;
    for (const s of this.squeezers) s.destroy();
    this.squeezers.length = 0;
    for (const s of this.extraSources) s.alive = false;
    this.extraSources.length = 0;
  }

  receiveHit(hit) {
    if (!this.canBeHit()) return false;
    const res = super.receiveHit(hit);
    if (!res || !this.alive) return res;
    if (this.phase === 1 && this.hp <= this.maxHp * (2 / 3)) {
      this.sm.change('transition', { phase: 2 });
    } else if (this.phase === 2 && this.hp <= this.maxHp * (1 / 3)) {
      this.sm.change('transition', { phase: 3 });
    }
    return res;
  }

  die() {
    if (!this.alive) return;
    this.alive = false;
    this.hp = 0;
    this.clearFx();
    bus.emit('omega:finalBlow', { boss: this, x: this.cx, y: this.cy });
    this.sm.change('bossDeath');
  }

  update(dt, world) {
    this.world = world;
    this.player = world.player;
    if (this.salvoCd > 0) this.salvoCd -= dt;
    if (this.dashCd > 0) this.dashCd -= dt;
    if (this.laserCd > 0) this.laserCd -= dt;
    if (this.columnCd > 0) this.columnCd -= dt;
    if (this.summonCd > 0) this.summonCd -= dt;
    if (this.squeezeCd > 0) this.squeezeCd -= dt;
    if (this.shockCd > 0) this.shockCd -= dt;

    if (this.alive && this.phase === 2 && !this.sm.is('transition', 'bossDeath')) {
      this.lowGravRefreshCd -= dt;
      if (this.lowGravRefreshCd <= 0) {
        this.lowGravRefreshCd = 12.5;
        if (world.hazards) {
          world.hazards.tempLowGravity = Math.max(world.hazards.tempLowGravity, 6.0);
          bus.emit('omega:lowgrav', { boss: this });
        }
      }
    }

    this.displayHp += (this.hp - this.displayHp) * Math.min(1, dt * 3.2);

    if (this.sm.is('bossDeath')) {
      this.savePrev();
      this.tickTimers(dt);
      this.sm.update(dt);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.anim.update(dt);
      return;
    }

    super.update(dt, world);
    this._updateShields(dt);

    for (const c of this.columns) c.update(dt);
    this.columns = this.columns.filter((c) => !c.done);

    for (const s of this.squeezers) s.update(dt);
    this.squeezers = this.squeezers.filter((s) => !s.done);

    for (let i = this.extraSources.length - 1; i >= 0; i--) {
      if (!this.extraSources[i].alive) this.extraSources.splice(i, 1);
    }
  }

  render(r, alpha) {
    const ix = this.ix(alpha);
    const iy = this.iy(alpha);
    const cx = ix + this.w / 2;
    const cy = iy + this.h / 2;

    // Esnek enerji güç bağı (çekirdek hareket ettikçe tavan omurgasından çekirdeğe uzanır)
    const topY = this.arena ? this.arena.bounds.y : 0;
    const anchorX = Math.round(this.arenaMidX);
    if (!this.poweredDown) {
      const beamCol = this.phase === 1 ? PAL.omegaPurpleDark : this.phase === 2 ? '#a83808' : PAL.omegaRedDark;
      r.setAlpha(0.5);
      r.line(anchorX, topY, Math.round(cx), Math.round(cy - 22), beamCol);
      r.setAlpha(1);
    }

    if (!this.poweredDown) {
      const auraCol = this.phase === 1 ? PAL.omegaPurple : this.phase === 2 ? PAL.omegaOrange : PAL.omegaRed;
      const rad = this.phase === 1 ? 28 : this.phase === 2 ? 32 : 36;
      r.setAlpha(this.phase === 3 ? 0.24 : 0.16);
      r.circle(cx, cy, rad, auraCol);
      r.setAlpha(1);
    }

    if (this.sm.is('transition') && Math.floor(this.sm.time * 20) % 2 === 0) {
      this.flashTimer = Math.max(this.flashTimer, 0.02);
    }
    super.render(r, alpha);
  }

  renderRockets(r, alpha, time) {
    const ix = this.ix(alpha);
    const iy = this.iy(alpha);
    const cx = Math.round(ix + this.w / 2);
    const cy = Math.round(iy + this.h / 2);
    const col = this.phase === 1 ? PAL.omegaPurple : this.phase === 2 ? PAL.omegaOrange : PAL.omegaRed;

    // Faz 1 dönen 2 enerji uydusu
    if (this.shieldsActive && this.alive && !this.sm.is('spawn', 'intro', 'transition', 'bossDeath')) {
      for (const sh of this.shields) {
        if (!sh.source || !sh.source.alive) continue;
        const sx = Math.round(sh.x);
        const sy = Math.round(sh.y);
        r.setAlpha(0.32);
        r.line(cx, cy, sx, sy, PAL.omegaPurple);
        r.circle(sx, sy, 8, PAL.omegaPurple);
        r.setAlpha(1);
        r.circle(sx, sy, 5, PAL.omegaPurpleDark);
        r.circle(sx, sy, 3, PAL.omegaPurple);
        r.pixel(sx - 1, sy - 1, PAL.white);
      }
    }

    // 360° nişanlı plazma yaylımı hedef çizgisi (oyuncu hangi platformda olursa olsun uyarır)
    if ((this.sm.is('aimedSalvo') || this.sm.is('plasmaVolley')) && this.sm.time < 0.55 && this.alive) {
      const on = Math.floor(time * 20) % 2 === 0;
      const ex = Math.round(cx + Math.cos(this.aimAngle) * 190);
      const ey = Math.round(cy + Math.sin(this.aimAngle) * 190);
      r.setAlpha(on ? 0.65 : 0.25);
      r.line(cx, cy, ex, ey, on ? PAL.white : col);
      r.setAlpha(1);
    }

    // Boydan boya çekirdek hücumu (coreDashPrep) yatay uyarı şeridi
    if (this.sm.is('coreDashPrep') && this.alive) {
      const on = Math.floor(time * 20) % 2 === 0;
      const x0 = Math.round(this.arenaLeft + 8);
      const w = Math.round(this.arenaRight - this.arenaLeft - 16);
      const dy = Math.round(this.dashY);
      r.setAlpha(on ? 0.78 : 0.3);
      r.rect(x0, dy - 1, w, 2, on ? PAL.white : col);
      r.rect(x0, dy - 16, w, 1, col);
      r.rect(x0, dy + 16, w, 1, col);
      r.setAlpha(1);
    }

    // Dikey lazer uyarısı ve tarama ışını
    if (this.sm.is('laserPrep') && this.alive) {
      const on = Math.floor(time * 18) % 2 === 0;
      const topY = cy + 12;
      const h = Math.max(8, this.groundLevel - topY);
      r.setAlpha(on ? 0.85 : 0.35);
      r.rect(cx - 1, topY, 2, h, on ? PAL.white : col);
      r.rect(cx - 8, this.groundLevel - 2, 16, 2, col);
      r.setAlpha(1);
    } else if (this.sm.is('laserSweep') && this.beamSource && this.beamSource.alive) {
      const topY = cy + 12;
      const h = Math.max(8, this.groundLevel - topY);
      const w = Math.floor(time * 30) % 2;
      r.setAlpha(0.38);
      r.rect(cx - 10 - w, topY, 20 + w * 2, h, col);
      r.setAlpha(1);
      r.rect(cx - 6, topY, 12, h, col);
      r.rect(cx - 3, topY, 6, h, PAL.omegaCoreLight);
      r.rect(cx - 1, topY, 2, h, PAL.white);
      r.rect(cx - 9, this.groundLevel - 3, 18, 3, PAL.white);
    }

    for (const c of this.columns) c.render(r, time);
    for (const s of this.squeezers) s.render(r, time);
  }
}
