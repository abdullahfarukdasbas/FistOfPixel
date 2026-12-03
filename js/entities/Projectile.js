// Havuzlu mermiler (bıçak, shuriken, tabanca mermisi, plazma topu; düşman lazer/shurikenleri).
// Her mermi CombatSystem için bir "kaynak"tır: kendi hitSet'i sayesinde aynı hedefe
// bir kez vurur; delmeyen mermi ilk vuruşta tükenir. Katı tile'a çarpınca yok olur.

import { Pool } from '../core/Pool.js';
import { bus } from '../core/EventBus.js';
import { MINIBOSS_PAL } from '../gfx/Palette.js';

let nextProjectileId = 1;
const PAL_YELLOW = '#feae34';

export class Projectile {
  constructor() {
    this.hitSet = new Set();
    this.box = { x: 0, y: 0, w: 1, h: 1 };
    this.alive = false;
  }

  /**
   * @param {object} spec   WEAPON_DEFS[..].projectile benzeri tanım
   * @param {number} x      merkez x
   * @param {number} y      merkez y
   * @param {number} dir    -1 / 1
   * @param {string} team
   * @param {object} owner
   */
  reset(spec, x, y, dir, team, owner) {
    this.id = nextProjectileId++;
    this.spec = spec;
    this.type = spec.type;
    this.def = spec.def;
    this.w = spec.w;
    this.h = spec.h;
    this.x = x - spec.w / 2;
    this.y = y - spec.h / 2;
    this.prevX = this.x;
    this.prevY = this.y;
    this.dir = dir;
    this.vx = spec.vx !== undefined ? spec.vx : spec.speed * dir;
    this.vy = spec.vy ?? 0;
    this.gravity = spec.gravity ?? 0;
    this.life = spec.life;
    this.maxLife = spec.life;
    this.team = team;
    this.owner = owner;
    this.pierce = !!spec.pierce;
    this.noWallCheck = !!spec.noWallCheck;
    this.splash = spec.splash || null;
    this.splashed = false;
    this.isProjectile = true;
    this.alive = true;
    this.hits = 0;
    this.age = 0;
    // Oyuncu mermileri menzilli yükseltme çarpanını kullanır (FAZ 4 dükkan)
    this.damageMult = owner ? owner.rangedMult ?? owner.damageMult ?? 1 : 1;
    this.hitSet.clear();
    this._syncBox();
  }

  get originX() {
    if (this.def && this.def.radial) return this.x + this.w / 2;
    return this.x + this.w / 2 - this.dir * 8;
  }

  _syncBox() {
    this.box.x = this.x;
    this.box.y = this.y;
    this.box.w = this.w;
    this.box.h = this.h;
  }

  update(dt, physics) {
    this.prevX = this.x;
    this.prevY = this.y;
    this.age += dt;
    this.life -= dt;
    if (this.life <= 0) {
      this.alive = false;
      return;
    }
    if (this.noWallCheck) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this._syncBox();
      return;
    }
    this.vy += this.gravity * dt;
    // Hızlı mermilerde tünellemeyi önlemek için alt adımlarla ilerle
    const dist = Math.abs(this.vx * dt) + Math.abs(this.vy * dt);
    const steps = Math.max(1, Math.ceil(dist / 6));
    for (let i = 0; i < steps; i++) {
      this.x += (this.vx * dt) / steps;
      this.y += (this.vy * dt) / steps;
      if (physics.rectHitsSolid(this.x, this.y, this.w, this.h)) {
        this.alive = false;
        this.wallHit = true;
        bus.emit('projectile:wall', {
          x: this.x + (this.dir > 0 ? this.w : 0),
          y: this.y + this.h / 2,
          dir: this.dir,
          type: this.type,
        });
        break;
      }
    }
    this._syncBox();
  }

  render(r, alpha, bank) {
    const x = this.prevX + (this.x - this.prevX) * alpha;
    const y = this.prevY + (this.y - this.prevY) * alpha;
    const flip = this.dir < 0;
    if (this.type === 'shuriken' || this.type === 'eshuriken') {
      const s = bank.get(Math.floor(this.age * 24) % 2 ? 'shuriken1' : 'shuriken0');
      if (this.type === 'eshuriken') {
        r.setAlpha(0.5);
        r.circle(x + this.w / 2, y + this.h / 2, 5, '#b84aff');
        r.setAlpha(1);
      }
      r.sprite(s.img, x + this.w / 2 - s.w / 2, y + this.h / 2 - s.h / 2);
    } else if (this.type === 'plasma') {
      const cx = x + this.w / 2;
      const cy = y + this.h / 2;
      r.setAlpha(0.35);
      r.circle(cx - this.dir * 4, cy, 5, '#2ce8f5');
      r.circle(cx, cy, 8, '#8b4bb8');
      r.setAlpha(1);
      const s = bank.get(Math.floor(this.age * 16) % 2 ? 'plasma_ball1' : 'plasma_ball0');
      r.sprite(s.img, cx - s.w / 2, cy - s.h / 2);
    } else if (this.type === 'plasma_blast') {
      const k = Math.max(0, this.life / this.maxLife);
      const cx = x + this.w / 2;
      const cy = y + this.h / 2;
      const rad = Math.round(8 + (1 - k) * 18);
      r.setAlpha(0.45 * k);
      r.circle(cx, cy, rad + 4, '#8b4bb8');
      r.setAlpha(0.8 * k);
      r.circle(cx, cy, rad, '#2ce8f5');
      r.setAlpha(k);
      r.circle(cx, cy, Math.max(2, Math.round(rad * 0.45)), '#f4f0ff');
      r.setAlpha(1);
    } else if (this.type === 'dlaser') {
      const cx = x + this.w / 2;
      const cy = y + this.h / 2;
      const sp = Math.max(1, Math.hypot(this.vx, this.vy));
      const ux = this.vx / sp;
      const uy = this.vy / sp;
      r.setAlpha(0.45);
      r.line(cx - ux * 8, cy - uy * 8, cx + ux * 3, cy + uy * 3, '#ff2a6a');
      r.setAlpha(1);
      r.line(cx - ux * 5, cy - uy * 5, cx + ux * 2, cy + uy * 2, '#ffe0f0');
      r.rect(cx - 1, cy - 1, 3, 3, '#ff2a6a');
      r.pixel(cx, cy, '#ffffff');
    } else if (this.type === 'ebullet') {
      const s = bank.get('proj_ebullet');
      r.rect(x + (flip ? this.w : -4), y + 1, 4, 2, 'rgba(255,122,48,0.5)');
      r.sprite(s.img, x + this.w / 2 - s.w / 2, y + this.h / 2 - s.h / 2);
    } else if (this.type === 'shock') {
      const t = this.age;
      const cols = ['#ff6b2b', PAL_YELLOW, '#ffffff'];
      for (let i = 0; i < this.w; i += 2) {
        const h = Math.round(this.h * (0.45 + 0.55 * Math.abs(Math.sin(t * 22 + i * 0.7))));
        const bx = x + i;
        r.rect(bx, y + this.h - h, 2, h, cols[0]);
        r.rect(bx, y + this.h - Math.round(h * 0.6), 2, Math.round(h * 0.6), cols[1]);
        if (i % 4 === 0) r.rect(bx, y + this.h - 2, 2, 2, cols[2]);
      }
    } else if (this.type === 'snowball') {
      // Kar topu (Kar Arabalı Komutan): yuvarlak, gölgeli, küçük buz tozu izi
      const S = MINIBOSS_PAL.snowcart;
      const cx = Math.round(x + this.w / 2);
      const cy = Math.round(y + this.h / 2);
      r.setAlpha(0.45);
      r.rect(cx - Math.sign(this.vx || 1) * 6, cy, 3, 1, S.snow);
      r.setAlpha(1);
      r.circle(cx, cy, 3, S.snowDark);
      r.circle(cx, cy, 2, S.snowShade);
      r.rect(cx - 1, cy - 2, 2, 2, S.snow);
    } else if (this.type === 'bullet') {
      const s = bank.get('bullet');
      r.rect(x + (flip ? this.w : -6), y + 0.5, 6, 1, 'rgba(255,221,136,0.55)');
      r.sprite(s.get(flip), x, y);
    } else {
      const s = bank.get('knife');
      r.sprite(s.get(flip), x + this.w / 2 - s.w / 2, y + this.h / 2 - s.h / 2);
    }
  }
}

export class ProjectileManager {
  constructor(bank) {
    this.bank = bank;
    this.pool = new Pool(() => new Projectile(), (p, ...a) => p.reset(...a), 32, 128);
  }

  spawn(spec, x, y, dir, team, owner) {
    return this.pool.spawn(spec, x, y, dir, team, owner);
  }

  /** CombatSystem kaynakları (aktif mermiler). */
  get sources() {
    return this.pool.active;
  }

  _detonateSplash(info) {
    const blast = this.spawn(info.splash, info.cx, info.cy, 0, info.team, info.owner);
    // Doğrudan vurulan hedef alan patlamasından ikinci kez hasar almasın
    for (const id of info.hitIds) blast.hitSet.add(id);
    bus.emit('plasma:explode', { x: info.cx, y: info.cy });
  }

  update(dt, physics) {
    const blasts = [];
    this.pool.update((p) => {
      if (p.alive) p.update(dt, physics);
      if (!p.alive && p.splash && !p.splashed && p.wallHit) {
        p.splashed = true;
        blasts.push({
          splash: p.splash, cx: p.x + p.w / 2, cy: p.y + p.h / 2,
          team: p.team, owner: p.owner, hitIds: [...p.hitSet],
        });
      }
      return p.alive;
    });
    for (const info of blasts) this._detonateSplash(info);
  }

  /** Vuruştan sonra tükenen mermileri temizle (plazma isabet ettiyse alan patlaması doğurur). */
  sweep() {
    const blasts = [];
    this.pool.update((p) => {
      if (!p.alive && p.splash && !p.splashed && p.hits > 0) {
        p.splashed = true;
        blasts.push({
          splash: p.splash, cx: p.x + p.w / 2, cy: p.y + p.h / 2,
          team: p.team, owner: p.owner, hitIds: [...p.hitSet],
        });
      }
      return p.alive;
    });
    for (const info of blasts) this._detonateSplash(info);
  }

  clear() {
    this.pool.releaseAll();
  }

  render(r, alpha) {
    this.pool.forEach((p) => p.render(r, alpha, this.bank));
  }

  drawDebug(r) {
    this.pool.forEach((p) => r.strokeRect(p.box.x, p.box.y, p.box.w, p.box.h, '#ff004d'));
  }
}
