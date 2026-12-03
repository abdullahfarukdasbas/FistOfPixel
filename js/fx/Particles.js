// Havuzlu parçacık sistemi.
// Türler:
//   'px'     : tek renk kare parçacık (kıvılcım kırıntısı, tahta/seramik parçası) — yerçekimi, zemin sekmesi
//   'streak' : hız yönünde çizgi (vuruş kıvılcımı)
//   'anim'   : sprite kare dizisi (vuruş yıldızı, toz bulutu, namlu alevi)
//   'ring'   : genişleyen piksel halka (ground slam, çift zıplama)

import { Pool } from '../core/Pool.js';
import { PAL } from '../gfx/Palette.js';
import { rng } from '../core/MathUtil.js';

class Particle {
  constructor() {
    this.reset({});
  }

  reset(o) {
    this.type = o.type || 'px';
    this.x = o.x || 0;
    this.y = o.y || 0;
    this.prevX = this.x;
    this.prevY = this.y;
    this.vx = o.vx || 0;
    this.vy = o.vy || 0;
    this.gravity = o.gravity ?? 0;
    this.drag = o.drag ?? 0;
    this.life = this.max = o.life ?? 0.5;
    this.color = o.color || PAL.white;
    this.color2 = o.color2 || null;
    this.size = o.size ?? 1;
    this.frames = o.frames || null;
    this.flip = !!o.flip;
    this.radius = o.radius ?? 0;
    this.growth = o.growth ?? 0;
    this.bounce = o.bounce ?? 0;
    this.floorY = o.floorY ?? Infinity;
    this.layer = o.layer || 'front';
  }
}

export class Particles {
  /** @param {import('../gfx/SpriteFactory.js').SpriteBank} bank */
  constructor(bank, physics = null) {
    this.bank = bank;
    this.physics = physics;
    this.pool = new Pool(() => new Particle(), (p, o) => p.reset(o), 256, 900);
  }

  get count() {
    return this.pool.size;
  }

  spawn(o) {
    return this.pool.spawn(o);
  }

  clear() {
    this.pool.releaseAll();
  }

  // ---------------- Hazır efektler ----------------

  /** Vuruş: yıldız patlaması + yön çizgileri + kırıntılar. */
  hitSpark(x, y, dir = 1, heavy = false, blocked = false) {
    const frames = blocked ? ['sparkBlock0', 'sparkBlock1', 'sparkBlock2'] : heavy ? ['sparkBig0', 'sparkBig1', 'sparkBig2'] : ['spark0', 'spark1', 'spark2'];
    this.spawn({ type: 'anim', x, y, frames, life: heavy ? 0.16 : 0.12 });
    const n = heavy ? 10 : 6;
    const colA = blocked ? '#9ad8ff' : PAL.yellow;
    const colB = blocked ? PAL.white : PAL.gold;
    for (let i = 0; i < n; i++) {
      const a = rng.range(-0.9, 0.9) + (dir > 0 ? 0 : Math.PI);
      const s = rng.range(120, heavy ? 320 : 220);
      this.spawn({
        type: 'streak', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30,
        drag: 7, life: rng.range(0.08, 0.18), color: i % 2 ? colA : colB,
      });
    }
    for (let i = 0; i < (heavy ? 6 : 3); i++) {
      this.spawn({
        type: 'px', x, y, vx: rng.range(-80, 80) + dir * 60, vy: rng.range(-160, -40),
        gravity: 600, life: rng.range(0.2, 0.4), color: colA, size: 1,
      });
    }
  }

  /** Toz bulutu (koşma adımı, iniş, zıplama). */
  dust(x, y, count = 2, spread = 6, dir = 0) {
    for (let i = 0; i < count; i++) {
      this.spawn({
        type: 'anim', x: x + rng.range(-spread, spread), y: y - 3,
        vx: dir * rng.range(10, 40) + rng.range(-15, 15), vy: rng.range(-20, -5),
        drag: 4, frames: ['dust0', 'dust1', 'dust2'], life: rng.range(0.25, 0.4), layer: 'back',
      });
    }
  }

  /** İniş tozu: iki yana yayılan bulutlar. */
  landDust(x, y, strength = 1) {
    const n = Math.round(2 + strength * 2);
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      this.spawn({
        type: 'anim', x: x + side * rng.range(2, 6), y: y - 3,
        vx: side * rng.range(30, 70) * strength, vy: rng.range(-15, -5),
        drag: 5, frames: ['dust0', 'dust1', 'dust2'], life: rng.range(0.3, 0.45), layer: 'back',
      });
    }
  }

  /** Genişleyen halka (ground slam, çift zıplama). */
  ring(x, y, radius = 4, growth = 140, color = PAL.white, life = 0.25, color2 = null) {
    this.spawn({ type: 'ring', x, y, radius, growth, color, color2, life });
  }

  /** Ground slam: yer şok dalgası + toz + taş kırıntıları. */
  slam(x, y) {
    this.ring(x, y - 2, 6, 220, PAL.white, 0.28, PAL.yellow);
    this.ring(x, y - 2, 2, 120, '#e8dcc8', 0.35);
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1;
      this.spawn({
        type: 'anim', x: x + side * rng.range(4, 26), y: y - 3,
        vx: side * rng.range(60, 160), vy: rng.range(-30, -5), drag: 4,
        frames: ['dust0', 'dust1', 'dust2'], life: rng.range(0.3, 0.5), layer: 'back',
      });
    }
    for (let i = 0; i < 12; i++) {
      this.spawn({
        type: 'px', x: x + rng.range(-20, 20), y: y - 1,
        vx: rng.range(-120, 120), vy: rng.range(-260, -100), gravity: 900,
        life: rng.range(0.4, 0.7), color: i % 3 ? PAL.dirt : PAL.dirtLight, size: rng.chance(0.4) ? 2 : 1,
        bounce: 0.3, floorY: y,
      });
    }
  }

  /** Kırılan obje parçaları (tahta, metal, seramik). */
  debris(x, y, kind = 'wood', count = 12) {
    const palettes = {
      wood: [PAL.wood, PAL.woodLight, PAL.woodDark, PAL.woodDeep],
      barrel: [PAL.wood, PAL.woodDark, PAL.metalDark, PAL.metal],
      pot: ['#c8643c', '#e8905a', '#8a3a22', PAL.gold],
      stone: [PAL.stone, PAL.stoneLight, PAL.stoneDark, PAL.mortar],
      castle: [PAL.cStone, PAL.cStoneLight, PAL.cStoneDark, PAL.cMortar],
    };
    const cols = palettes[kind] || palettes.wood;
    for (let i = 0; i < count; i++) {
      this.spawn({
        type: 'px', x: x + rng.range(-6, 6), y: y + rng.range(-6, 4),
        vx: rng.range(-150, 150), vy: rng.range(-280, -80), gravity: 900, drag: 0.5,
        life: rng.range(0.5, 0.9), color: rng.pick(cols), size: rng.chance(0.5) ? 2 : rng.chance(0.5) ? 3 : 1,
        bounce: 0.35, floorY: y + 8,
      });
    }
    this.dust(x, y + 6, 3, 8);
  }

  /** Altın parıltısı (toplama). */
  sparkle(x, y, color = PAL.gold) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      this.spawn({ type: 'streak', x, y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70, drag: 6, life: 0.18, color });
    }
  }

  /** Patlama: büyük yıldız + ateş kıvılcımları + duman halkası (roket, boss ölümü). */
  explosion(x, y, big = false) {
    this.spawn({ type: 'anim', x, y, frames: ['sparkBig0', 'sparkBig1', 'sparkBig2'], life: big ? 0.24 : 0.18 });
    this.ring(x, y, 3, big ? 200 : 140, PAL.yellow, 0.22, '#ff6b2b');
    const n = big ? 16 : 10;
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2);
      const s = rng.range(80, big ? 280 : 200);
      this.spawn({
        type: 'streak', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40,
        drag: 5, life: rng.range(0.12, 0.25), color: i % 3 === 0 ? PAL.white : i % 2 ? PAL.yellow : '#ff6b2b',
      });
    }
    for (let i = 0; i < (big ? 8 : 4); i++) {
      this.spawn({
        type: 'px', x, y, vx: rng.range(-140, 140), vy: rng.range(-260, -80), gravity: 800,
        life: rng.range(0.4, 0.8), color: rng.pick([PAL.metalDark, PAL.metal, '#ff6b2b']), size: 2, bounce: 0.3, floorY: y + 20,
      });
    }
    this.dust(x, y + 4, big ? 4 : 2, 8);
  }

  muzzle(x, y, flip) {
    this.spawn({ type: 'anim', x, y, frames: ['muzzle'], life: 0.05, flip });
  }

  // ---------------- Güncelleme / çizim ----------------

  update(dt) {
    this.pool.update((p) => {
      p.life -= dt;
      if (p.life <= 0) return false;
      p.prevX = p.x;
      p.prevY = p.y;
      p.vy += p.gravity * dt;
      if (p.drag) {
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.type === 'ring') p.radius += p.growth * dt;
      // Zemine çarpma: tile fiziği varsa onu, yoksa verilen zemin çizgisini kullan
      if (p.bounce > 0 && p.vy > 0) {
        const hitFloor = this.physics ? this.physics.solidAtPixel(p.x, p.y + p.size) : p.y >= p.floorY;
        if (hitFloor) {
          p.y = p.prevY;
          p.vy = -p.vy * p.bounce;
          p.vx *= 0.6;
          if (Math.abs(p.vy) < 30) {
            p.vy = 0;
            p.gravity = 0;
            p.vx *= 0.3;
          }
        }
      }
      return true;
    });
  }

  render(r, layer = 'front') {
    const ctx = r.ctx;
    this.pool.forEach((p) => {
      if (p.layer !== layer) return;
      const t = p.life / p.max; // 1 → 0
      switch (p.type) {
        case 'px': {
          // Son %25'te yanıp sönerek kaybolur
          if (t < 0.25 && Math.floor(p.life * 30) % 2 === 0) return;
          r.rect(p.x, p.y, p.size, p.size, p.color);
          break;
        }
        case 'streak': {
          const len = 0.03;
          r.line(p.x, p.y, p.x - p.vx * len, p.y - p.vy * len, p.color);
          break;
        }
        case 'anim': {
          const n = p.frames.length;
          const idx = Math.min(n - 1, Math.floor((1 - t) * n));
          const s = this.bank.get(p.frames[idx]);
          r.sprite(s.get(p.flip), p.x - s.w / 2, p.y - s.h / 2);
          break;
        }
        case 'ring': {
          const steps = Math.max(12, Math.round(p.radius * 2.2));
          const col = p.color2 && t < 0.5 ? p.color2 : p.color;
          ctx.fillStyle = col;
          for (let i = 0; i < steps; i++) {
            const a = (i / steps) * Math.PI * 2;
            // Yassı elips: yere yayılan şok dalgası hissi
            const px = Math.round(p.x + Math.cos(a) * p.radius);
            const py = Math.round(p.y + Math.sin(a) * p.radius * 0.35);
            ctx.fillRect(px, py, 1, 1);
          }
          break;
        }
        default:
          break;
      }
    });
  }
}
