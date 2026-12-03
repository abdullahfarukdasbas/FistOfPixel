// Uçan Dron (Paket C): havada süzülür, oyuncunun bulunduğu yüksekliği (platformlar dahil) takip edip
// üst-yan çaprazında pozisyon alır; 0,65 sn lazer hedef çizgisi uyarısından sonra oyuncuya enerji mermisi sıkar.
// Düz zeminde yerdeki yumruk/tekmenin üstünde süzüldüğü için W+J aparkat, uçan tekme veya
// menzilli silahlarla düşürülür; ölünce yerçekimi açılır ve yere çakılıp patlar.

import { EnemyBase, makeAnims } from './EnemyBase.js';
import { bus } from '../../core/EventBus.js';
import { approach, clamp, rng } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';
import { PAL } from '../../gfx/Palette.js';
import { isSolid, isOneWay } from '../../world/Tiles.js';

const TS = CONFIG.PHYSICS.TILE;
const AIM_TIME = 0.65;
const FIRE_RECOVER = 0.35;
const HOVER_ALT = 24;       // zemin/platform üstünden alt kenar yüksekliği: düz jab vuramaz, W+J aparkat vurur
const LASER_SPEED = 205;

const DRONE_SHOT_DEF = {
  name: 'droneLaser', damage: 8, knockX: 115, knockY: 140, stun: 0.28, hitstop: 0.03, shake: 0.18, heavy: false,
};

const STATES = {
  hover: {
    enter(e) {
      e.anim.play('idle');
    },
    update(e, dt) {
      e.bobTime += dt;
      if (!e.aggro || !e.player || !e.player.alive) {
        const idleFloor = e._localFloor();
        const idleY = idleFloor - HOVER_ALT - e.h + Math.sin(e.bobTime * 5) * 1.5;
        e.vx = approach(e.vx, 0, 260 * dt);
        e.vy = approach(e.vy, clamp((idleY - e.y) * 4, -60, 60), 280 * dt);
        return;
      }

      e.face();
      e.sideTimer -= dt;
      if (e.sideTimer <= 0) {
        e.sideTimer = rng.range(2.0, 3.4);
        e.flank = -e.flank;
      }

      const p = e.player;
      // Oyuncu yüksek bir platforma çıktığında dron da o platformun üstüne yükselir!
      const refSurface = p.onGround ? p.bottom : Math.min(p.bottom + 16, e._localFloor());
      let hoverY = refSurface - HOVER_ALT - e.h + Math.sin(e.bobTime * 5) * 1.5;
      const ceilY = e._ceilingAbove();
      if (hoverY < ceilY + 4) hoverY = ceilY + 4;

      const goalX = p.cx + e.flank * 50;
      e.vx = approach(e.vx, clamp((goalX - e.cx) * 2.8, -e.cfg.speed, e.cfg.speed), 360 * dt);
      e.vy = approach(e.vy, clamp((hoverY - e.y) * 4.5, -155, 155), 460 * dt);
      e.anim.play(Math.abs(e.vx) > 25 ? 'walk' : 'idle');

      // Önce oyuncunun bulunduğu platformun üst hizasına yükselir, hizaya gelince nişan alıp ateş eder!
      const atAltitude = Math.abs(hoverY - e.y) < 28 || e.hitCeiling;
      if (e.cooldown <= 0 && atAltitude && e.dist < 185 && Math.abs(p.cy - e.cy) < 110 && e.tryTakeToken()) {
        e.sm.change('aim');
      }
    },
  },

  aim: {
    enter(e) {
      e.face();
      e.anim.play('windup', true);
      e.telegraph = AIM_TIME;
      e._lockTarget();
    },
    update(e, dt) {
      e.vx = approach(e.vx, 0, 420 * dt);
      e.vy = approach(e.vy, 0, 420 * dt);
      // İlk 0,35 sn oyuncuyu takip eder, son 0,30 sn hedef noktası sabitlenir (adil kaçış penceresi)
      if (e.sm.time < 0.35) e._lockTarget();
      if (e.sm.time >= AIM_TIME) e.sm.change('fire');
    },
  },

  fire: {
    enter(e) {
      e.anim.play('attack', true);
      const mx = e.cx + e.facing * 5;
      const my = e.y + e.h - 3;
      let dx = e.aimX - mx;
      let dy = e.aimY - my;
      if (Math.hypot(dx, dy) < 6) {
        dx = e.facing * 40;
        dy = 20;
      }
      const len = Math.max(1, Math.hypot(dx, dy));
      const vx = (dx / len) * LASER_SPEED;
      const vy = (dy / len) * LASER_SPEED;
      const dir = vx >= 0 ? 1 : -1;
      e.world.projectiles.spawn({
        type: 'dlaser', speed: LASER_SPEED, vx, vy, w: 6, h: 6, life: 2.2, pierce: false, gravity: 0,
        def: DRONE_SHOT_DEF,
      }, mx, my, dir, 'enemy', e);
      e.vy = -18;
      e.vx = -dir * 26;
      bus.emit('enemy:shoot', { enemy: e, x: mx, y: my, facing: dir });
    },
    update(e, dt) {
      e.vx = approach(e.vx, 0, 320 * dt);
      e.vy = approach(e.vy, 0, 320 * dt);
      if (e.sm.time >= FIRE_RECOVER) {
        e.endAttack(1.4, 2.1);
        e.sm.change('hover');
      }
    },
  },
};

export class Drone extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY - HOVER_ALT, {
      type: 'drone', w: 16, h: 16, hp: 28, speed: 88, sprite: 'drone',
      anims: makeAnims({
        idle: { frames: ['idle0', 'idle1'], fps: 14, loop: true },
        walk: { frames: ['walk0', 'walk1', 'walk2', 'walk3'], fps: 14, loop: true },
      }),
      gold: [4, 7], healChance: 0.12, ammoChance: 0.32,
      knockMult: 1.15, launchMult: 0.7, stunMult: 0.85, aggroRange: 260,
      launchable: false, nav: { disabled: true },
    }, bank, STATES, 'hover');
    this.noGravity = true;
    this.bobTime = rng.range(0, 6);
    this.flank = rng.chance(0.5) ? 1 : -1;
    this.sideTimer = rng.range(1.5, 3.0);
    this.aimX = x;
    this.aimY = groundY;
    this.crashed = false;
  }

  /** Oyuncunun tam gövde merkezini nişan alır (360° — platformda, havada veya zeminde). */
  _lockTarget() {
    const p = this.player;
    if (!p) {
      this.aimX = this.cx + this.facing * 56;
      this.aimY = this.cy + 36;
      return;
    }
    this.face();
    this.aimX = p.cx;
    this.aimY = p.cy;
  }

  /** Dronun altındaki en yakın zeminin Y yüksekliği (sakin devriye için). */
  _localFloor() {
    const L = this.world.level;
    const col = clamp(Math.floor(this.cx / TS), 0, L.cols - 1);
    const rStart = Math.max(0, Math.floor(this.bottom / TS));
    for (let r = rStart; r < Math.min(L.rows, rStart + 10); r++) {
      const t = L.get(col, r);
      if (isSolid(t) || isOneWay(t)) return r * TS;
    }
    return L.groundY;
  }

  /** Dronun üstünde katı tavan varsa alt kenar Y değerini döndürür (tavana sıkışmasın). */
  _ceilingAbove() {
    const L = this.world.level;
    const col = clamp(Math.floor(this.cx / TS), 0, L.cols - 1);
    const rStart = clamp(Math.floor(this.y / TS), 0, L.rows - 1);
    for (let r = rStart; r >= 0; r--) {
      if (isSolid(L.get(col, r))) return (r + 1) * TS;
    }
    return 8;
  }

  receiveHit(hit) {
    const res = super.receiveHit(hit);
    if (res && this.alive) {
      this.vy = hit.launcher ? -75 : -25;
    }
    return res;
  }

  die(hit) {
    this.noGravity = false;
    this.dropTimer = 0;
    super.die(hit);
    this.vy = -90;
  }

  update(dt, world) {
    // Canlı uçan dron tek yönlü platformların üstüne takılmaz (yukarı ve aşağı serbestçe süzülür)
    if (this.alive && this.noGravity) this.dropTimer = 0.5;
    // Oyuncu yüksek bir platformdayken de aggro alabilsin (dikey fark sınırı genişletildi)
    if (!this.aggro && world.player && world.player.alive && this.cfg.aggroRange > 0) {
      const dx = Math.abs(world.player.cx - this.cx);
      const dy = Math.abs(world.player.cy - this.cy);
      if (dx < this.cfg.aggroRange && dy < 165) this.aggro = true;
    }
    super.update(dt, world);
    if (!this.alive && this.onGround && !this.crashed) {
      this.crashed = true;
      bus.emit('drone:crash', { x: this.cx, y: this.bottom });
    }
  }

  renderExtra(r, alpha, ix, iy) {
    if (!this.sm.is('aim') || !this.alive) return;
    const on = Math.floor(this.sm.time * 18) % 2 === 0;
    const mx = Math.round(ix + this.w / 2 + this.facing * 5);
    const my = Math.round(iy + this.h - 3);
    r.setAlpha(on ? 0.8 : 0.35);
    r.line(mx, my, Math.round(this.aimX), Math.round(this.aimY), on ? '#ff2a6a' : PAL.yellow);
    r.setAlpha(1);
    r.rect(Math.round(this.aimX) - 2, Math.round(this.aimY) - 2, 5, 5, on ? '#ff2a6a' : PAL.yellow);
  }
}
