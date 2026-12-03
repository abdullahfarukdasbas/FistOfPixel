// Kilitli arena ("GO!" mekaniği).
// - Oyuncu tetik bölgesine girince kamera arena sınırlarına kilitlenir ve kenarlara
//   görünmez duvar konur (oyuncu ve düşmanlar arenadan çıkamaz).
// - Dalgalar sırayla gelir; bir dalgadaki girişler kendi gecikmeleriyle doğar
//   ('left' / 'right' = ekran kenarından, 'drop' = yukarıdan düşer, 'fixed' = verilen x).
// - Dalga temizlenince kısa ara, sonra sıradaki. Hepsi bitince kilit açılır ve
//   ekranda yanıp sönen piksel "GO →" oku belirir.

import { bus } from '../core/EventBus.js';
import { aabbOverlap, clamp } from '../core/MathUtil.js';
import { PAL } from '../gfx/Palette.js';
import { CONFIG } from '../config.js';
import { isNightmare } from '../core/Difficulty.js';

const WAVE_GAP = 1.0;
const START_DELAY = 0.7;
const GO_TIME = 4.0;

export class Arena {
  /**
   * @param {object} def
   * @param {string} def.id
   * @param {{x:number,y:number,w:number,h:number}} def.trigger  dünya koordinatı
   * @param {{x:number,y:number,w:number,h:number}} def.bounds   kamera kilidi + duvarlar
   * @param {number} def.groundY  arena zemini (spawn ayak hizası)
   * @param {Array<Array<{type:string, side?:string, x?:number, delay?:number}>>} def.waves
   * @param {boolean} [def.boss]
   */
  constructor(def) {
    this.id = def.id;
    this.trigger = def.trigger;
    this.bounds = def.bounds;
    this.groundY = def.groundY;
    this.waves = def.waves;
    this.isBoss = !!def.boss;
    // F1 pusu: kilitsiz karşılaşma (kamera kilidi, görünmez duvar ve "GO →" yok)
    this.lock = def.lock !== false;
    this.isAmbush = !!def.ambush;
    this.state = 'idle';      // idle → active → cleared
    this.waveIndex = -1;
    this.queue = [];          // bu dalganın bekleyen girişleri
    this.timer = 0;
    this.members = [];        // bu arenaya ait düşmanlar
    this.goTimer = 0;
    this.boss = null;
    this.hold = false;
  }

  get active() {
    return this.state === 'active';
  }

  get totalWaves() {
    return this.waves.length;
  }

  /**
   * @param {number} dt
   * @param {object} ctx  { player, camera, spawnEnemy(type, x, groundY, opts) }
   */
  update(dt, ctx) {
    if (this.goTimer > 0) this.goTimer -= dt;

    if (this.state === 'idle') {
      // F3: `forceStart` = asansör durağı / olay tetiği arenayı doğrudan başlatır
      if (this.forceStart || (this.trigger && ctx.player.alive && aabbOverlap(ctx.player, this.trigger))) this._start(ctx);
      return;
    }
    if (this.state !== 'active') return;

    // Bekleyen girişleri zamanı gelince doğur
    this.timer -= dt;
    if (this.timer <= 0) {
      for (const entry of this.queue) {
        if (entry.spawned) continue;
        entry.wait -= dt;
        if (entry.wait <= 0) {
          entry.spawned = true;
          this._spawn(entry, ctx);
        }
      }
    }

    const pending = this.queue.some((e) => !e.spawned);
    this.members = this.members.filter((m) => !m.removed);
    const aliveCount = this.members.filter((m) => m.alive).length;

    // `hold`: mini boss yenilgisi sonrası kısa diyalog bitene kadar arena açılmaz (LevelScene kurar)
    if (!pending && aliveCount === 0 && this.timer <= 0 && !this.hold) {
      if (this.waveIndex < this.waves.length - 1) {
        this._queueWave(this.waveIndex + 1, WAVE_GAP);
        bus.emit('arena:wave', { arena: this, index: this.waveIndex, total: this.waves.length });
      } else {
        this._clear(ctx);
      }
    }
  }

  _start(ctx) {
    this.state = 'active';
    if (this.lock) ctx.camera.lockTo(this.bounds);
    this._queueWave(0, START_DELAY);
    bus.emit('arena:start', { arena: this });
    bus.emit('arena:wave', { arena: this, index: 0, total: this.waves.length });
  }

  _queueWave(index, delay) {
    this.waveIndex = index;
    this.timer = delay;
    const wave = this.waves[index];
    this.queue = wave.map((e) => ({ ...e, wait: e.delay ?? 0, spawned: false }));
    // Kâbus: her dalgaya sıradan bir ekstra düşman (dalganın son sıradan düşmanının kopyası, karşı kenardan)
    if (isNightmare()) {
      const N = CONFIG.NIGHTMARE;
      for (let k = 0; k < N.EXTRA_ENEMIES; k++) {
        const src = [...wave].reverse().find((e) => N.EXTRA_TYPES.includes(e.type));
        if (!src) break;
        const side = src.side === 'left' ? 'right' : src.side === 'right' ? 'left' : src.side;
        const delay = (src.delay ?? 0) + N.EXTRA_DELAY;
        this.queue.push({ ...src, side, delay, wait: delay, spawned: false, extra: true });
      }
    }
  }

  _spawn(entry, ctx) {
    const b = this.bounds;
    let x;
    let y = this.groundY;
    switch (entry.side) {
      case 'left':
        x = b.x + 12;
        break;
      case 'right':
        x = b.x + b.w - 12;
        break;
      case 'drop':
        x = clamp(entry.x ?? ctx.player.cx + (Math.random() < 0.5 ? -70 : 70), b.x + 24, b.x + b.w - 24);
        y = b.y + 40;
        break;
      default:
        x = entry.x ?? b.x + b.w / 2;
        if (entry.y !== undefined) y = entry.y;
    }
    const e = ctx.spawnEnemy(entry.type, x, y, { arena: this });
    if (e) {
      e.aggro = true;
      if (e.type === 'boss' || e.isBoss) this.boss = e;
    }
  }

  /** Düşman bu arenaya kaydolur (boss çağırmaları dahil). */
  register(enemy) {
    this.members.push(enemy);
    enemy.arena = this;
  }

  _clear(ctx) {
    this.state = 'cleared';
    if (this.lock) ctx.camera.unlock();
    this.goTimer = this.isBoss || !this.lock ? 0 : GO_TIME;
    bus.emit('arena:clear', { arena: this });
  }

  /**
   * Görünmez duvarlar: aktif arenada gövdeyi sınırlar içinde tutar. Dayandıysa yönü döner.
   * Düzeltme (düşman zemine gömülüyordu): arenaya ait olmayan ve sınırların dışında kalan düşmanlar
   * (ör. Orman'da arenanın altındaki alt yol) artık içeri ÇEKİLMEZ; itme gövdeyi katı tile'a sokacaksa yapılmaz.
   * @param {object} e
   * @param {{rectHitsSolid?:Function}} [physics]
   * @param {boolean} [isPlayer]
   */
  clampEntity(e, physics = null, isPlayer = false) {
    if (this.state !== 'active' || !this.lock) return 0;
    const b = this.bounds;
    const inside = e.x + e.w > b.x && e.x < b.x + b.w && e.y + e.h > b.y && e.y < b.y + b.h;
    if (!isPlayer && e.arena !== this && !this.members.includes(e) && !inside) return 0;
    const minX = b.x + 2;
    const maxX = b.x + b.w - e.w - 2;
    let nx = e.x;
    let side = 0;
    if (e.x < minX) { nx = minX; side = -1; }
    else if (e.x > maxX) { nx = maxX; side = 1; }
    if (!side) return 0;
    if (physics && physics.rectHitsSolid(nx, e.y, e.w, e.h)) return 0;
    e.x = nx;
    if (side < 0 && e.vx < 0) e.vx = 0;
    if (side > 0 && e.vx > 0) e.vx = 0;
    return side;
  }

  /** Mermi arena dışına çıktı mı (aktifken görünmez duvar mermileri de durdurur). */
  outside(box) {
    if (this.state !== 'active' || !this.lock) return false;
    return box.x + box.w < this.bounds.x - 8 || box.x > this.bounds.x + this.bounds.w + 8;
  }

  /** Ekran alanı: yanıp sönen "GO →" oku. */
  renderHud(r, time) {
    if (this.goTimer <= 0) return;
    if (Math.floor(time * 4) % 2 === 1) return;
    const x = r.width - 74;
    const y = 86;
    r.text('GO', x, y + 6, PAL.gold, { shadow: PAL.outline, scale: 3 });
    // Piksel ok
    const ax = x + 28;
    const ay = y + 13;
    r.rect(ax - 1, ay - 4, 22, 10, PAL.outline);
    r.rect(ax, ay - 3, 14, 8, PAL.gold);
    for (let i = 0; i < 9; i++) {
      r.rect(ax + 14 + i, ay - 8 + i, 1, 18 - i * 2, i === 8 ? PAL.outline : PAL.gold);
    }
    r.rect(ax, ay - 3, 14, 2, PAL.yellow);
  }

  /** Ekran alanı: dalga bilgisi. */
  renderWaveInfo(r) {
    if (this.state !== 'active' || this.isBoss) return;
    r.text(`DALGA ${this.waveIndex + 1}/${this.waves.length}`, r.width / 2, 6, PAL.white, { align: 'center', shadow: PAL.outline });
  }

  drawDebug(r) {
    if (this.trigger) r.strokeRect(this.trigger.x, this.trigger.y, this.trigger.w, this.trigger.h, '#8b4bb8');
    if (this.state === 'active') r.strokeRect(this.bounds.x, this.bounds.y, this.bounds.w, this.bounds.h, '#ff004d');
  }
}
