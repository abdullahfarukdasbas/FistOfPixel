// Fiziksel loot: altın, elma/tavuk (can), cephane.
// Doğunca havaya saçılır, zeminde sekerek durur, kısa gecikmeden sonra oyuncu
// yaklaşınca mıknatısla çekilir (bu sırada duvarlardan geçer, takılmaz).
// Ömrünün son 3 saniyesinde yanıp söner ve kaybolur.

import { CONFIG } from '../config.js';
import { Pool } from '../core/Pool.js';
import { bus } from '../core/EventBus.js';
import { rng, aabbOverlap } from '../core/MathUtil.js';
import { drawPowerIcon, POWER_COLORS } from '../world/PowerUps.js';

const L = CONFIG.LOOT;

export const PICKUP_DEFS = Object.freeze({
  coin: { sprite: 'coin', w: 8, h: 8, anim: true, value: 1 },
  apple: { sprite: 'apple', w: 8, h: 8, heal: L.APPLE_HEAL },
  chicken: { sprite: 'chicken', w: 10, h: 8, heal: L.CHICKEN_HEAL },
  ammo_knife: { sprite: 'knife', w: 10, h: 5, ammo: ['knife', 5] },
  ammo_shuriken: { sprite: 'shuriken0', w: 8, h: 8, ammo: ['shuriken', 5] },
  ammo_pistol: { sprite: 'ammo_box', w: 9, h: 8, ammo: ['pistol', 4] },
  ammo_plasma: { sprite: 'plasma_cell', w: 9, h: 9, ammo: ['plasma', 2] },
  // Geçici güçlendirmeler (world/PowerUps.js çizer; ömrü daha uzun, mıknatısla çekilmez)
  pow_rage: { w: 9, h: 9, power: 'rage' },
  pow_iron: { w: 9, h: 9, power: 'iron' },
  pow_wind: { w: 9, h: 9, power: 'wind' },
  pow_magnet: { w: 9, h: 9, power: 'magnet' },
});

class Pickup {
  constructor() {
    this.alive = false;
  }

  reset(type, x, y, burst = 1) {
    const def = PICKUP_DEFS[type];
    this.type = type;
    this.def = def;
    this.w = def.w;
    this.h = def.h;
    this.x = x - def.w / 2;
    this.y = y - def.h / 2;
    this.prevX = this.x;
    this.prevY = this.y;
    // Saçılma: yukarı ve yanlara rastgele
    const a = rng.range(-Math.PI * 0.85, -Math.PI * 0.15);
    const s = rng.range(90, 170) * burst;
    this.vx = Math.cos(a) * s;
    this.vy = Math.sin(a) * s - 40;
    this.age = 0;
    this.life = def.power ? L.LIFETIME * 1.5 : L.LIFETIME;
    this.magnet = false;
    this.force = false;      // boss sonrası: gecikme / menzil beklemeden oyuncuya uçar
    this.magnetSpeed = 0;
    this.alive = true;
    this.onGround = false;
    this.wasOnGround = false;
    this.groundType = null;
    this.platform = null;
    this.dropTimer = 0;
    this.hitWall = 0;
    this.hitCeiling = false;
    this.animOffset = rng.range(0, 1);
    this.hover = false;      // haritaya havada yerleştirilmiş eşya (altın izi): yerçekimi yok
  }
}

export class Pickups {
  constructor(bank) {
    this.bank = bank;
    this.pool = new Pool(() => new Pickup(), (p, ...a) => p.reset(...a), 48, 200);
  }

  spawn(type, x, y, burst = 1) {
    return this.pool.spawn(type, x, y, burst);
  }

  /** Loot listesini ({type, count}) bir noktadan saçar. */
  spawnLoot(list, x, y) {
    for (const item of list) {
      for (let i = 0; i < item.count; i++) this.spawn(item.type, x, y, item.type === 'coin' ? 1 : 0.8);
    }
  }

  clear() {
    this.pool.releaseAll();
  }

  get count() {
    return this.pool.size;
  }

  /**
   * @param {number} dt
   * @param {object} world  { physics, level }
   * @param {import('./Player.js').Player} player
   */
  update(dt, world, player) {
    const pcx = player.x + player.w / 2;
    const pcy = player.y + player.h / 2;
    this.pool.update((p) => {
      p.prevX = p.x;
      p.prevY = p.y;
      p.wasOnGround = p.onGround;
      p.age += dt;
      p.life -= dt;
      if (p.life <= 0) return false;

      const dx = pcx - (p.x + p.w / 2);
      const dy = pcy - (p.y + p.h / 2);
      const dist = Math.hypot(dx, dy);
      // F5: can doluyken yiyecek oyuncuya çekilmez (eskiden çekilip alınamayınca oyuncunun etrafında dönüyordu)
      // Güçler mıknatısla çekilmez (oyuncu bilerek alsın); MIKNATIS gücü altınları uzaktan çeker
      const wanted = !(p.def.heal && player.hp >= player.maxHp) && !p.def.power;
      if (!wanted) p.magnet = false;
      const radius = p.def.value && player.powers && player.powers.magnet > 0 ? CONFIG.POWERUPS.MAGNET_RADIUS : L.MAGNET_RADIUS;
      if (player.alive && wanted && (p.force || (p.age >= L.MAGNET_DELAY && (p.magnet || dist < radius)))) {
        // Mıknatıs: hız her karede doğrudan oyuncuya yönelir ve giderek artar (tile çarpışması yok).
        // Eskiden ivme uygulanıyordu → yandan gelen eşya oyuncunun etrafında yörüngeye girip daire çiziyordu.
        if (!p.magnet) p.magnetSpeed = Math.min(L.MAGNET_MAX, Math.hypot(p.vx, p.vy) * 0.5);
        p.magnet = true;
        const cap = p.force ? L.MAGNET_MAX * 1.6 : L.MAGNET_MAX;
        p.magnetSpeed = Math.min(cap, Math.max(p.force ? 220 : 0, p.magnetSpeed || 0) + L.MAGNET_ACCEL * dt);
        const step = Math.min(dist, p.magnetSpeed * dt);
        const inv = 1 / Math.max(1, dist);
        p.vx = dx * inv * p.magnetSpeed;
        p.vy = dy * inv * p.magnetSpeed;
        p.x += dx * inv * step;
        p.y += dy * inv * step;
      } else if (!p.hover) {
        p.vy = Math.min(CONFIG.PHYSICS.MAX_FALL, p.vy + CONFIG.PHYSICS.GRAVITY * 0.9 * dt);
        const preVy = p.vy;
        const preVx = p.vx;
        world.physics.move(p, dt, world.level.platforms, p.platform && p.wasOnGround ? p.platform.dx : 0);
        if (p.hitWall) p.vx = -preVx * 0.5; // duvardan sek
        if (p.onGround) {
          if (preVy > 70) {
            // Sekme: her çarpmada enerji kaybeder
            p.vy = -preVy * 0.45;
            p.onGround = false;
            if (p.type === 'coin' && preVy > 140) bus.emit('pickup:bounce', { x: p.x, y: p.y });
          } else {
            p.vy = 0;
          }
          p.vx *= 0.82; // zemin sürtünmesi
          if (Math.abs(p.vx) < 2) p.vx = 0;
        }
        // Dünya altına düşen loot kaybolur
        if (p.y > world.level.pixelH + 32) return false;
      }

      // Toplama
      if (player.alive && p.age >= 0.15 && aabbOverlap(p, player)) {
        if (this._apply(p, player)) return false;
      }
      return true;
    });
  }

  /** Boss yenilince: yerdeki tüm altınlar güçlü mıknatısla oyuncuya uçar. */
  pullCoins() {
    this.pool.forEach((p) => { if (p.def.value) p.force = true; });
  }

  /** Yerde altın kaldı mı. */
  hasCoins() {
    let n = 0;
    this.pool.forEach((p) => { if (p.def.value) n++; });
    return n > 0;
  }

  /** Güvenlik: bölüm biterken toplanmamış altınları oyuncuya yazar; eklenen miktarı döner. */
  creditCoins(player) {
    let sum = 0;
    this.pool.update((p) => {
      if (!p.def.value) return true;
      sum += p.def.value;
      return false;
    });
    player.gold += sum;
    return sum;
  }

  /** Etkiyi uygular; uygulanamıyorsa (ör. can dolu) false. */
  _apply(p, player) {
    const def = p.def;
    let amount = 0;
    if (def.value) {
      player.gold += def.value;
      amount = def.value;
    } else if (def.heal) {
      if (player.hp >= player.maxHp && p.age < L.LIFETIME - 0.5) {
        // Can doluyken yiyecek yerde kalır (mıknatıs kapanır)
        p.magnet = false;
        return false;
      }
      const before = player.hp;
      player.hp = Math.min(player.maxHp, player.hp + def.heal);
      amount = player.hp - before;
    } else if (def.ammo) {
      amount = player.weapons.add(def.ammo[0], def.ammo[1]);
    } else if (def.power) {
      if (!player.addPower) return false;
      amount = player.addPower(def.power);
    }
    bus.emit('pickup:collect', { type: p.type, x: p.x + p.w / 2, y: p.y + p.h / 2, amount });
    return true;
  }

  render(r, alpha) {
    this.pool.forEach((p) => {
      if (p.life < 3 && Math.floor(p.life * 10) % 2 === 0) return;
      const x = p.prevX + (p.x - p.prevX) * alpha;
      let y = p.prevY + (p.y - p.prevY) * alpha;
      if (p.def.power) {
        // Güç küresi: yukarı aşağı süzülür, etrafında renkli hale
        const bob = Math.round(Math.sin((p.age + p.animOffset) * 4) * 1.5);
        const glow = 0.25 + 0.15 * Math.sin(p.age * 6);
        r.setAlpha(glow);
        r.circle(x + 4.5, y + 3.5 + bob, 8, POWER_COLORS[p.def.power][0]);
        r.setAlpha(1);
        drawPowerIcon(r, p.def.power, x, y - 1 + bob, p.age);
        return;
      }
      let key = p.def.sprite;
      if (p.def.anim) {
        const f = Math.floor((p.age + p.animOffset) * 10) % 4;
        key = `coin${f}`;
      } else if (p.onGround && !p.magnet) {
        // Yerde duran eşyalar hafifçe süzülür
        y -= Math.round((Math.sin((p.age + p.animOffset) * 5) + 1) * 0.5);
      }
      const s = this.bank.get(key);
      r.sprite(s.img, x + p.w / 2 - s.w / 2, y + p.h - s.h + 1);
    });
  }

  drawDebug(r) {
    this.pool.forEach((p) => r.strokeRect(p.x, p.y, p.w, p.h, p.magnet ? '#feae34' : '#63c74d'));
  }
}
