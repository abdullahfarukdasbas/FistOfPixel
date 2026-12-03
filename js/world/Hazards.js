// Tehlike sistemi: diken tile'ları, dünya dışına düşme (çukur), FAZ 4 ezici tavanlar,
// Paket A: asit havuzu (ACID tile) ve tünel kirişi (TunnelBeam),
// Paket B: yürüyen bant, zamanlı lazer, zıplama pedi, rüzgar,
// Paket C: batan kum (QUICKSAND tile), kaygan buz parıltısı (ICE tile),
//          düşen buz sarkıtı (Icicle) ve yaylı tente (awning jump pad),
// Paket D: ateş püskürten boru (FlamePipe, 0,5 sn kıvılcım uyarısı), yükselen lav çukuru (RisingLava),
//          düşük yerçekimi bölgesi (LowGravity), hareketli lazer ızgarası (MovingLaser) ve
//          tavandan düşen asit damlaları (AcidDropper).
// Tüm döngüler ve sayaçlar sahne dt'sine bağlıdır; Esc duraklatmada hiçbir zamanlayıcı ilerlemez.

import { CONFIG } from '../config.js';
import { T, SPIKE_BOX, ACID_BOX, isSolid } from './Tiles.js';
import { aabbOverlapRaw } from '../core/MathUtil.js';
import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';

const TS = CONFIG.PHYSICS.TILE;

const CRUSH = Object.freeze({
  UP_TIME: 1.5,
  WARN_TIME: 0.55,
  DROP_SPEED: 620,
  HOLD_TIME: 0.45,
  RISE_SPEED: 70,
  BLOCK_W: 32,
  BLOCK_H: 24,
});

export class Crusher {
  constructor(def) {
    this.x = def.x;
    this.w = CRUSH.BLOCK_W;
    this.h = CRUSH.BLOCK_H;
    this.top = def.top;
    this.restY = def.top + 2;
    this.downY = def.floor - this.h;
    this.y = this.restY;
    this.prevY = this.y;
    this.state = 'up';
    this.timer = CRUSH.UP_TIME - (def.offset ?? 0);
    this.shake = 0;
  }

  get dangerous() {
    return this.state === 'drop' || this.state === 'hold';
  }

  get box() {
    return { x: this.x + 2, y: this.y, w: this.w - 4, h: this.h };
  }

  update(dt) {
    this.prevY = this.y;
    this.shake = 0;
    switch (this.state) {
      case 'up':
        this.timer -= dt;
        if (this.timer <= 0) {
          this.state = 'warn';
          this.timer = CRUSH.WARN_TIME;
          bus.emit('crusher:warn', { x: this.x + this.w / 2, y: this.y + this.h });
        }
        break;
      case 'warn':
        this.timer -= dt;
        this.shake = Math.floor(this.timer * 40) % 2 ? 1 : -1;
        if (this.timer <= 0) this.state = 'drop';
        break;
      case 'drop':
        this.y = Math.min(this.downY, this.y + CRUSH.DROP_SPEED * dt);
        if (this.y >= this.downY) {
          this.state = 'hold';
          this.timer = CRUSH.HOLD_TIME;
          bus.emit('crusher:slam', { x: this.x + this.w / 2, y: this.downY + this.h });
        }
        break;
      case 'hold':
        this.timer -= dt;
        if (this.timer <= 0) this.state = 'rise';
        break;
      case 'rise':
        this.y = Math.max(this.restY, this.y - CRUSH.RISE_SPEED * dt);
        if (this.y <= this.restY) {
          this.state = 'up';
          this.timer = CRUSH.UP_TIME;
        }
        break;
      default:
        break;
    }
  }

  render(r, alpha, bank) {
    const y = r.snap(this.prevY + (this.y - this.prevY) * alpha);
    const x = this.x + this.shake;
    const mount = bank.get('crusher_mount');
    r.sprite(mount.img, this.x + this.w / 2 - 8, this.top - 6);
    const rod = bank.get('crusher_rod');
    const rx = x + this.w / 2 - 4;
    for (let ry = this.top; ry < y; ry += 8) {
      const h = Math.min(8, y - ry);
      r.ctx.drawImage(rod.img, 0, 0, 8, h, rx, ry, 8, h);
    }
    const blk = bank.get('crusher_block');
    r.sprite(blk.img, x, y);
    if (this.state === 'warn' || this.state === 'up') {
      const k = this.state === 'warn' ? 0.45 : 0.18;
      r.setAlpha(k);
      r.rect(this.x + 3, this.downY + this.h - 2, this.w - 6, 2, '#140c1c');
      r.setAlpha(1);
    }
  }
}

const BEAM = Object.freeze({
  WARN: 1.3,
  SPEED: 300,
  W: 18,
  GAP: 21,
  HEIGHT: 150,
  SPAWN_AHEAD: 260,
});

export class TunnelBeam {
  constructor(x, roofY) {
    this.x = x;
    this.prevX = x;
    this.roofY = roofY;
    this.bottom = roofY - BEAM.GAP;
    this.top = this.bottom - BEAM.HEIGHT;
    this.w = BEAM.W;
    this.dead = false;
  }

  get box() {
    return { x: this.x, y: this.top, w: this.w, h: this.bottom - this.top };
  }

  update(dt) {
    this.prevX = this.x;
    this.x -= BEAM.SPEED * dt;
  }

  render(r, alpha) {
    const x = r.snap(this.prevX + (this.x - this.prevX) * alpha);
    const b = this.bottom;
    r.setAlpha(0.35);
    r.rect(x - 10, this.top, this.w + 20, b - this.top, PAL.beamDark);
    r.setAlpha(1);
    r.rect(x, this.top, this.w, b - this.top, PAL.beam);
    r.rect(x, this.top, 2, b - this.top, PAL.beamLight);
    r.rect(x + this.w - 3, this.top, 3, b - this.top, PAL.beamDark);
    for (let y = this.top + 6; y < b - 8; y += 12) {
      r.rect(x + 4, y, this.w - 8, 1, PAL.beamDark);
      r.pixel(x + 5, y + 3, PAL.rivet);
      r.pixel(x + this.w - 6, y + 3, PAL.rivet);
    }
    for (let i = 0; i < 4; i++) {
      r.rect(x, b - 8 + i * 2, this.w, 2, i % 2 ? PAL.outline : PAL.hazard);
    }
    r.rect(x - 2, b - 1, this.w + 4, 1, PAL.outline);
  }
}

const LASER = Object.freeze({ WARN: 0.6, W: 8, HURT_W: 6 });
const PAD = Object.freeze({ COMPRESS: 0.22 });
const WIND = Object.freeze({ WARN: 0.8, MAX_STREAKS: 40 });
const ICICLE = Object.freeze({ SHAKE_TIME: 0.35, WAIT_TIME: 3.0, GROW_TIME: 0.3, W: 10, H: 20, TRIGGER_X: 24 });
const FLAME = Object.freeze({ WARN: 0.5, HURT_W: 10 });
const DROP = Object.freeze({ WARN: 0.45, MAX_ACTIVE: 32, W: 6, H: 8 });

export class Icicle {
  constructor(def) {
    this.x = def.x;
    this.w = ICICLE.W;
    this.h = ICICLE.H;
    this.top = def.top;
    this.floor = def.floor;
    this.y = this.top;
    this.prevY = this.y;
    this.vy = 0;
    this.state = 'idle';
    this.timer = 0;
    this.shake = 0;
  }

  get dangerous() {
    return this.state === 'fall';
  }

  get box() {
    return { x: this.x + 1, y: this.y, w: this.w - 2, h: this.h - 1 };
  }

  shatter() {
    if (this.state !== 'fall') return;
    bus.emit('icicle:shatter', { x: this.x + this.w / 2, y: this.y + this.h });
    this.state = 'wait';
    this.timer = ICICLE.WAIT_TIME;
    this.vy = 0;
  }

  update(dt, player) {
    this.prevY = this.y;
    this.shake = 0;
    switch (this.state) {
      case 'idle':
        if (
          player && player.alive &&
          Math.abs(player.cx - (this.x + this.w / 2)) <= ICICLE.TRIGGER_X &&
          player.bottom > this.top && player.y <= this.floor + 8
        ) {
          this.state = 'shake';
          this.timer = ICICLE.SHAKE_TIME;
          bus.emit('icicle:shake', { x: this.x + this.w / 2, y: this.top + 8 });
        }
        break;
      case 'shake':
        this.timer -= dt;
        this.shake = Math.floor(this.timer * 44) % 2 ? 1 : -1;
        if (this.timer <= 0) {
          this.state = 'fall';
          this.vy = 55;
          this.shake = 0;
        }
        break;
      case 'fall':
        this.vy = Math.min(520, this.vy + 1600 * dt);
        this.y += this.vy * dt;
        if (this.y + this.h >= this.floor) {
          this.y = this.floor - this.h;
          this.shatter();
        }
        break;
      case 'wait':
        this.timer -= dt;
        if (this.timer <= 0) {
          this.state = 'grow';
          this.timer = ICICLE.GROW_TIME;
          this.y = this.top;
          this.prevY = this.top;
        }
        break;
      case 'grow':
        this.timer -= dt;
        if (this.timer <= 0) this.state = 'idle';
        break;
      default:
        break;
    }
  }

  render(r, alpha) {
    if (this.state === 'wait') {
      r.rect(this.x + 1, this.top, this.w - 2, 2, PAL.iceDark);
      r.rect(this.x + 2, this.top, this.w - 4, 1, PAL.iceLight);
      return;
    }
    const y = r.snap(this.prevY + (this.y - this.prevY) * alpha);
    const x = this.x + this.shake;
    const scaleH = this.state === 'grow' ? Math.max(4, Math.round((1 - this.timer / ICICLE.GROW_TIME) * this.h)) : this.h;
    for (let row = 0; row < scaleH; row++) {
      const k = 1 - row / scaleH;
      const rw = Math.max(2, Math.round(this.w * k));
      const rx = x + Math.floor((this.w - rw) / 2);
      r.rect(rx, y + row, rw, 1, PAL.iceDark);
      if (rw >= 3) r.rect(rx + 1, y + row, rw - 2, 1, PAL.ice);
      if (rw >= 4) r.pixel(rx + 1, y + row, row < 4 ? PAL.white : PAL.iceLight);
    }
    r.rect(x, y, this.w, 2, PAL.iceLight);
  }
}

function cyclePhase(t, off, warn, on, offset) {
  const total = off + warn + on;
  const k = (((t + offset) % total) + total) % total;
  if (k < off) return 'off';
  if (k < off + warn) return 'warn';
  return 'on';
}

/** Git-gel hareketi için deterministik üçgen dalga (0..1..0). */
function pingPong(t, span, speed, offset = 0) {
  if (span <= 0) return 0;
  const half = span / Math.max(1, speed);
  const period = half * 2;
  const k = (((t + offset) % period) + period) % period;
  return k < half ? k / half : 2 - k / half;
}

export class Hazards {
  constructor(level) {
    this.level = level;
    this.conveyors = level.conveyors || [];
    this.lasers = (level.lasers || []).map((l) => ({ ...l, state: 'off' }));
    this.pads = (level.pads || []).map((p) => ({ ...p, squash: 0 }));
    this.winds = (level.windZones || []).map((w) => ({ ...w, state: 'off', streaks: [], spawn: 0 }));
    this.icicles = (level.icicles || []).map((d) => new Icicle(d));
    // Paket D tehlikeleri ve bölgeleri
    this.flamePipes = (level.flamePipes || []).map((f) => ({ ...f, state: 'off' }));
    this.risingLavas = (level.risingLavas || []).map((lv) => ({ ...lv, curY: lv.baseY }));
    this.lowGravZones = (level.lowGravZones || []).map((z) => ({ ...z, motes: [], spawn: 0 }));
    this.movingLasers = (level.movingLasers || []).map((ml) => ({ ...ml, x: ml.x0, prevX: ml.x0, state: ml.alwaysOn ? 'on' : 'off' }));
    this.acidDroppers = (level.acidDroppers || []).map((ad) => ({
      ...ad,
      timer: Math.max(0.05, ad.interval - ((ad.offset ?? 0) % ad.interval)),
    }));
    this.acidDrops = [];
    this.tempLowGravity = 0; // Omega Çekirdek Faz 2 tarafından açılabilen geçici düşük yerçekimi süresi
    this.timeScale = 1;

    this.lava = level.theme === 'factory' || level.theme === 'imperial_citadel' || level.theme === 'volcano' || level.theme === 'omega_reactor';
    this.crushers = (level.crushers || []).map((d) => new Crusher(d));
    this.zones = (level.beamZones || []).map((z) => ({ ...z, timer: 2.5, warned: false }));
    this.beams = [];
    this.warnTimer = 0;
    this.warnRoofY = 0;
    this.time = 0;
    this.playerX = 0;
  }

  update(dt, player = null) {
    // F3: bölüm betiği tuzakları yavaşlatabilir (Fabrika: jeneratörler patladıkça)
    dt *= this.timeScale;
    this.time += dt;
    if (this.tempLowGravity > 0) this.tempLowGravity = Math.max(0, this.tempLowGravity - dt);
    for (const c of this.crushers) c.update(dt);
    for (const ic of this.icicles) ic.update(dt, player);
    if (this.warnTimer > 0) this.warnTimer -= dt;
    if (player) this.playerX = player.cx;
    for (const z of this.zones) {
      const inside = player && player.alive && player.cx >= z.x0 && player.cx <= z.x1;
      if (!inside) {
        z.timer = Math.max(z.timer, BEAM.WARN + 0.6);
        z.warned = false;
        continue;
      }
      z.timer -= dt;
      if (!z.warned && z.timer <= BEAM.WARN) {
        z.warned = true;
        this.warnTimer = BEAM.WARN + 0.8;
        this.warnRoofY = z.roofY;
        bus.emit('beam:warn', { x: player.cx + BEAM.SPAWN_AHEAD, y: z.roofY });
      }
      if (z.timer <= 0) {
        this.beams.push(new TunnelBeam(player.cx + BEAM.SPAWN_AHEAD, z.roofY));
        bus.emit('beam:pass', { x: player.cx + BEAM.SPAWN_AHEAD, y: z.roofY });
        z.timer = z.interval;
        z.warned = false;
      }
    }
    for (const b of this.beams) {
      b.update(dt);
      if (b.x + b.w < this.playerX - 320) b.dead = true;
    }
    if (this.beams.length) this.beams = this.beams.filter((b) => !b.dead);
    this._updatePaketB(dt, player);
    this._updatePaketD(dt, player);
  }

  _updatePaketB(dt, player) {
    const t = this.time;
    const near = (x) => !player || Math.abs(x - player.cx) < 260;
    for (const l of this.lasers) {
      const st = cyclePhase(t, l.off, LASER.WARN, l.on, l.offset);
      if (st !== l.state) {
        if (st === 'warn' && near(l.x)) bus.emit('laser:warn', { x: l.x, y: l.y0 });
        if (st === 'on' && near(l.x)) bus.emit('laser:fire', { x: l.x, y: l.y0 });
        l.state = st;
      }
    }
    for (const p of this.pads) {
      if (p.squash > 0) p.squash = Math.max(0, p.squash - dt);
      if (!player || !player.alive || !player.onGround || player.vy < 0) continue;
      if (player.sm.is('hurt')) continue;
      if (Math.abs(player.bottom - p.y) > 1.5) continue;
      if (player.x + player.w - 3 <= p.x || player.x + 3 >= p.x + p.w) continue;
      player.launchPad(p.power);
      p.squash = PAD.COMPRESS;
      bus.emit('pad:bounce', { x: p.x + p.w / 2, y: p.y });
    }
    for (const w of this.winds) {
      // F1: `always` = sürekli akıntı (kanalizasyon suyu) · `until` = olayla açılan süreli itiş (basınç kaybı)
      let st;
      if (w.always) st = 'on';
      else if (w.until !== undefined) st = t < w.until ? 'on' : 'off';
      else st = cyclePhase(t, w.off, WIND.WARN, w.on, w.offset);
      if (st !== w.state) {
        if (st === 'on' && !w.quiet && near((w.x0 + w.x1) / 2)) bus.emit('wind:gust', { x: (w.x0 + w.x1) / 2, y: w.y0, dir: w.dir });
        w.state = st;
      }
      const rate = st === 'on' ? 34 : st === 'warn' ? 10 : 1.5;
      w.spawn += rate * dt;
      while (w.spawn >= 1) {
        w.spawn -= 1;
        if (w.streaks.length >= WIND.MAX_STREAKS) break;
        const start = w.dir > 0 ? w.x0 : w.x1;
        w.streaks.push({
          x: start + Math.random() * (w.x1 - w.x0) * (st === 'on' ? 0.5 : 1) * w.dir,
          y: w.y0 + Math.random() * (w.y1 - w.y0),
          len: 4 + Math.floor(Math.random() * 8),
          v: (st === 'on' ? 230 : 120) + Math.random() * 60,
          life: 1.6,
        });
      }
      for (const s of w.streaks) {
        s.x += w.dir * s.v * dt;
        s.y += Math.sin((s.x + t * 40) * 0.05) * 6 * dt;
        s.life -= dt;
      }
      w.streaks = w.streaks.filter((s) => s.life > 0 && s.x >= w.x0 - 12 && s.x <= w.x1 + 12);
    }
    if (this.winds.some((w) => w.until !== undefined && t > w.until + 1.6)) {
      this.winds = this.winds.filter((w) => w.until === undefined || t <= w.until + 1.6);
    }
  }

  /**
   * F1: olayla açılan süreli yatay itiş (ör. Uzay İstasyonu basınç kaybı).
   * @param {{x0:number,x1:number,y0:number,y1:number,dir:number,push:number,color?:string}} zone dünya px
   */
  addTimedWind(zone, duration) {
    this.winds.push({ ...zone, until: this.time + duration, quiet: true, state: 'off', streaks: [], spawn: 0 });
  }

  _updatePaketD(dt, player) {
    const t = this.time;
    const near = (x) => !player || Math.abs(x - player.cx) < 260;

    // 1) Ateş püskürten borular: kapalı → 0,5 sn kıvılcım uyarısı → alev sütunu
    for (const fp of this.flamePipes) {
      const st = cyclePhase(t, fp.off, FLAME.WARN, fp.on, fp.offset);
      if (st !== fp.state) {
        if (st === 'warn' && near(fp.x)) bus.emit('flame:warn', { x: fp.x, y: fp.y });
        if (st === 'on' && near(fp.x)) bus.emit('flame:fire', { x: fp.x, y: fp.y });
        fp.state = st;
      }
    }

    // 2) Yükselen lav çukurları: deterministik periyodik yükselme / alçalma
    for (const lv of this.risingLavas) {
      const cycle = lv.holdLow + lv.riseTime + lv.holdHigh + lv.fallTime;
      const k = (((t + lv.offset) % cycle) + cycle) % cycle;
      let frac = 0;
      if (k < lv.holdLow) frac = 0;
      else if (k < lv.holdLow + lv.riseTime) {
        const u = (k - lv.holdLow) / lv.riseTime;
        frac = u * u * (3 - 2 * u);
      } else if (k < lv.holdLow + lv.riseTime + lv.holdHigh) frac = 1;
      else {
        const u = 1 - (k - lv.holdLow - lv.riseTime - lv.holdHigh) / lv.fallTime;
        frac = u * u * (3 - 2 * u);
      }
      lv.curY = lv.baseY - frac * lv.risePx;
    }

    // 3) Düşük yerçekimi bölgeleri: yukarı süzülen hafif enerji parçacıkları
    for (const z of this.lowGravZones) {
      z.spawn += 9 * dt;
      while (z.spawn >= 1) {
        z.spawn -= 1;
        if (z.motes.length >= 26) break;
        z.motes.push({
          x: z.x0 + 4 + Math.random() * Math.max(4, z.x1 - z.x0 - 8),
          y: z.y1 - 2 - Math.random() * Math.min(24, z.y1 - z.y0),
          vy: 18 + Math.random() * 18,
          life: 1.8 + Math.random() * 0.8,
        });
      }
      for (const m of z.motes) {
        m.y -= m.vy * dt;
        m.x += Math.sin(t * 3 + m.y * 0.08) * 6 * dt;
        m.life -= dt;
      }
      z.motes = z.motes.filter((m) => m.life > 0 && m.y >= z.y0);
    }

    // 4) Hareketli lazer ızgarası (ray üstünde git-gel + zamanlı döngü)
    for (const ml of this.movingLasers) {
      ml.prevX = ml.x;
      const u = pingPong(t, ml.x1 - ml.x0, ml.speed, ml.offset);
      ml.x = ml.x0 + (ml.x1 - ml.x0) * u;
      if (ml.alwaysOn) {
        ml.state = 'on';
      } else {
        const st = cyclePhase(t, ml.off, LASER.WARN, ml.on, ml.offset);
        if (st !== ml.state) {
          if (st === 'warn' && near(ml.x)) bus.emit('laser:warn', { x: ml.x, y: ml.y0 });
          if (st === 'on' && near(ml.x)) bus.emit('laser:fire', { x: ml.x, y: ml.y0 });
          ml.state = st;
        }
      }
    }

    // 5) Tavandan düşen asit damlaları
    for (const ad of this.acidDroppers) {
      ad.timer -= dt;
      if (ad.timer <= 0) {
        ad.timer += ad.interval;
        if (this.acidDrops.length < DROP.MAX_ACTIVE) {
          this.acidDrops.push({
            x: ad.x,
            y: ad.top + 4,
            prevY: ad.top + 4,
            vy: 30,
            floor: ad.floor,
            dead: false,
          });
        }
      }
    }
    for (const d of this.acidDrops) {
      d.prevY = d.y;
      d.vy = Math.min(290, d.vy + 720 * dt);
      d.y += d.vy * dt;
      if (d.y + DROP.H >= d.floor) {
        d.dead = true;
        if (near(d.x)) bus.emit('acidDrop:splash', { x: d.x, y: d.floor });
      }
    }
    if (this.acidDrops.length) this.acidDrops = this.acidDrops.filter((d) => !d.dead);
  }

  pushDx(body, dt, isPlayer = false) {
    let dx = 0;
    if (body.onGround && body.groundType === 'solid') {
      for (const c of this.conveyors) {
        if (Math.abs(body.y + body.h - c.y) > 1) continue;
        // Gövde bandın üstünde durduğu sürece (kutu bandla kesişiyorsa) bant iter. Eskiden yalnız gövde ORTASI
        // bandın içindeyken itiyordu: bant ucunda yarısı boşta kalan oyuncu orada asılı kalıp lava düşmüyordu.
        if (body.x + body.w <= c.x0 || body.x >= c.x1) continue;
        const mid = body.x + body.w / 2;
        if (mid < c.x0 || mid > c.x1) {
          // Orta bandın dışında: yanındaki tile katı zemin ise (bant yerde bitiyor) oyuncu o zeminde durur, itme
          const tx = Math.floor((mid < c.x0 ? c.x0 - 1 : c.x1) / 16);
          if (isSolid(this.level.get(tx, Math.floor(c.y / 16)))) continue;
        }
        dx += c.dir * c.speed * dt;
        break;
      }
    }
    if (isPlayer) {
      const cx = body.x + body.w / 2;
      const cy = body.y + body.h / 2;
      for (const w of this.winds) {
        if (w.state !== 'on') continue;
        if (cx < w.x0 || cx > w.x1 || cy < w.y0 || cy > w.y1) continue;
        dx += w.dir * w.push * (body.onGround ? 0.8 : 1) * dt;
      }
    }
    return dx;
  }

  /** Gövde düşük yerçekimi alanı içinde mi (%45 yerçekimi). */
  inLowGravity(body) {
    if (this.tempLowGravity > 0) return true;
    if (!this.lowGravZones.length) return false;
    const cx = body.x + body.w / 2;
    const cy = body.y + body.h / 2;
    for (const z of this.lowGravZones) {
      if (cx >= z.x0 && cx <= z.x1 && cy >= z.y0 && cy <= z.y1) return true;
    }
    return false;
  }

  /** Gövde batan kum (T.QUICKSAND) içindeyse batma derinliğini (px > 0), değilse 0 döndürür. */
  inQuicksand(body) {
    const c0 = Math.floor((body.x + 1) / TS);
    const c1 = Math.floor((body.x + body.w - 1.001) / TS);
    const r0 = Math.floor((body.y + 4) / TS);
    const r1 = Math.floor((body.y + body.h - 0.001) / TS);
    let maxDepth = 0;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (this.level.get(c, r) !== T.QUICKSAND) continue;
        let sr = r;
        while (sr > 0 && this.level.get(c, sr - 1) === T.QUICKSAND) sr--;
        const depth = Math.max(1, body.y + body.h - sr * TS);
        if (depth > maxDepth) maxDepth = depth;
      }
    }
    return maxDepth;
  }

  /**
   * F3 (S9) düşmanlar için ortam tehlikesi: çukur, ezici, yükselen lav ve diken / asit / lav tile'ları.
   * Yan etkisizdir (sarkıt kırmaz, damla tüketmez).
   */
  checkEnv(box) {
    if (box.y > this.level.pixelH + 24) return { type: 'pit' };
    for (const c of this.crushers) {
      if (!c.dangerous) continue;
      const b = c.box;
      if (aabbOverlapRaw(box.x, box.y, box.w, box.h, b.x, b.y, b.w, b.h)) return { type: 'crush' };
    }
    for (const lv of this.risingLavas) {
      const topY = lv.curY + 3;
      if (aabbOverlapRaw(box.x, box.y, box.w, box.h, lv.x0 + 1, topY, lv.x1 - lv.x0 - 2, Math.max(4, lv.bottomY - topY))) return { type: 'acid' };
    }
    const c0 = Math.floor(box.x / TS);
    const c1 = Math.floor((box.x + box.w - 0.001) / TS);
    const r0 = Math.floor(box.y / TS);
    const r1 = Math.floor((box.y + box.h - 0.001) / TS);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const t = this.level.get(c, r);
        if (t === T.SPIKE) {
          if (aabbOverlapRaw(box.x, box.y, box.w, box.h, c * TS + SPIKE_BOX.x, r * TS + SPIKE_BOX.y, SPIKE_BOX.w, SPIKE_BOX.h)) return { type: 'spike' };
        } else if (t === T.ACID) {
          const surface = this.level.get(c, r - 1) !== T.ACID;
          const ay = r * TS + (surface ? ACID_BOX.y : 0);
          if (aabbOverlapRaw(box.x, box.y, box.w, box.h, c * TS + ACID_BOX.x, ay, ACID_BOX.w, surface ? ACID_BOX.h : TS)) return { type: 'acid' };
        }
      }
    }
    return null;
  }

  check(box) {
    if (box.y > this.level.pixelH + 24) {
      return { type: 'pit', x: box.x + box.w / 2, y: this.level.pixelH };
    }
    for (const ic of this.icicles) {
      if (!ic.dangerous) continue;
      const b = ic.box;
      if (aabbOverlapRaw(box.x, box.y, box.w, box.h, b.x, b.y, b.w, b.h)) {
        const hx = b.x + b.w / 2;
        const hy = b.y + b.h;
        ic.shatter();
        return { type: 'icicle', x: hx, y: hy };
      }
    }
    for (const c of this.crushers) {
      if (!c.dangerous) continue;
      const b = c.box;
      if (aabbOverlapRaw(box.x, box.y, box.w, box.h, b.x, b.y, b.w, b.h)) {
        return { type: 'crush', x: b.x + b.w / 2, y: b.y + b.h };
      }
    }
    for (const bm of this.beams) {
      const b = bm.box;
      if (aabbOverlapRaw(box.x, box.y, box.w, box.h, b.x, b.y, b.w, b.h)) {
        return { type: 'beam', x: b.x + b.w + 12, y: bm.bottom };
      }
    }
    for (const l of this.lasers) {
      if (l.state !== 'on') continue;
      const hx = l.x - LASER.HURT_W / 2;
      if (aabbOverlapRaw(box.x, box.y, box.w, box.h, hx, l.y0, LASER.HURT_W, l.y1 - l.y0)) {
        return { type: 'laser', x: box.x + box.w / 2 < l.x ? l.x + 6 : l.x - 6, y: box.y + box.h / 2 };
      }
    }
    for (const ml of this.movingLasers) {
      if (ml.state !== 'on') continue;
      const hx = ml.x - LASER.HURT_W / 2;
      if (aabbOverlapRaw(box.x, box.y, box.w, box.h, hx, ml.y0, LASER.HURT_W, ml.y1 - ml.y0)) {
        return { type: 'laser', x: box.x + box.w / 2 < ml.x ? ml.x + 6 : ml.x - 6, y: box.y + box.h / 2 };
      }
    }
    for (const fp of this.flamePipes) {
      if (fp.state !== 'on') continue;
      const fx = fp.x - FLAME.HURT_W / 2;
      const fy = fp.dir === 'down' ? fp.y + 4 : fp.y - fp.height;
      if (aabbOverlapRaw(box.x, box.y, box.w, box.h, fx, fy, FLAME.HURT_W, fp.height - 4)) {
        return { type: 'flame', x: fp.x, y: fy + fp.height / 2 };
      }
    }
    for (const lv of this.risingLavas) {
      const topY = lv.curY + 3;
      const h = Math.max(4, lv.bottomY - topY);
      if (aabbOverlapRaw(box.x, box.y, box.w, box.h, lv.x0 + 1, topY, lv.x1 - lv.x0 - 2, h)) {
        return { type: 'acid', x: box.x + box.w / 2, y: topY };
      }
    }
    for (const d of this.acidDrops) {
      if (d.dead) continue;
      if (aabbOverlapRaw(box.x, box.y, box.w, box.h, d.x - DROP.W / 2, d.y, DROP.W, DROP.H)) {
        d.dead = true;
        bus.emit('acidDrop:splash', { x: d.x, y: d.y + DROP.H });
        return { type: 'acidDrop', x: d.x, y: d.y };
      }
    }
    const c0 = Math.floor(box.x / TS);
    const c1 = Math.floor((box.x + box.w - 0.001) / TS);
    const r0 = Math.floor(box.y / TS);
    const r1 = Math.floor((box.y + box.h - 0.001) / TS);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const t = this.level.get(c, r);
        if (t === T.SPIKE) {
          const sx = c * TS + SPIKE_BOX.x;
          const sy = r * TS + SPIKE_BOX.y;
          if (aabbOverlapRaw(box.x, box.y, box.w, box.h, sx, sy, SPIKE_BOX.w, SPIKE_BOX.h)) {
            return { type: 'spike', x: c * TS + TS / 2, y: r * TS + SPIKE_BOX.y };
          }
        } else if (t === T.ACID) {
          const surface = this.level.get(c, r - 1) !== T.ACID;
          const ay = r * TS + (surface ? ACID_BOX.y : 0);
          const ah = surface ? ACID_BOX.h : TS;
          if (aabbOverlapRaw(box.x, box.y, box.w, box.h, c * TS + ACID_BOX.x, ay, ACID_BOX.w, ah)) {
            return { type: 'acid', x: c * TS + TS / 2, y: ay };
          }
        } else if (t === T.QUICKSAND) {
          let sr = r;
          while (sr > 0 && this.level.get(c, sr - 1) === T.QUICKSAND) sr--;
          // F4: altı boş ince kum tabakası boğmaz — oyuncu içinden aşağıdaki odaya batar (Çöl kristali)
          let br = r;
          while (this.level.get(c, br + 1) === T.QUICKSAND) br++;
          if (this.level.get(c, br + 1) === T.EMPTY) continue;
          if (box.y + box.h - sr * TS >= 24) {
            return { type: 'quicksand', x: c * TS + TS / 2, y: sr * TS };
          }
        }
      }
    }
    return null;
  }

  render(r, alpha, bank, camX, camW) {
    for (const c of this.crushers) {
      if (c.x + c.w < camX - 16 || c.x > camX + camW + 16) continue;
      c.render(r, alpha, bank);
    }
    for (const ic of this.icicles) {
      if (ic.x + ic.w < camX - 16 || ic.x > camX + camW + 16) continue;
      ic.render(r, alpha);
    }
    this._renderRisingLava(r, camX, camW);
    this._renderAcid(r, camX, camW);
    this._renderQuicksand(r, camX, camW);
    this._renderFlamePipes(r, camX, camW);
    this._renderAcidDrops(r, alpha, camX, camW);
    for (const b of this.beams) {
      if (b.x + b.w < camX - 30 || b.x > camX + camW + 30) continue;
      b.render(r, alpha);
    }
    this._renderBeamWarning(r, camX, camW);
    this._renderLasers(r, alpha, camX, camW);
    this._renderWind(r, camX, camW);
  }

  renderBack(r, camX, camW) {
    const t = this.time;
    this._renderLowGravity(r, camX, camW);
    for (const c of this.conveyors) {
      if (c.x1 < camX - 16 || c.x0 > camX + camW + 16) continue;
      const w = c.x1 - c.x0;
      const y = c.y;
      r.rect(c.x0, y, w, 7, PAL.belt);
      r.rect(c.x0, y, w, 1, PAL.beltLight);
      r.rect(c.x0, y + 6, w, 1, PAL.outline);
      const off = Math.floor((t * c.speed) % 12);
      for (let x = c.x0 - 12 + (c.dir > 0 ? off : 12 - off); x < c.x1; x += 12) {
        if (x < c.x0 || x + 4 > c.x1) continue;
        const ax = Math.round(x);
        const tip = c.dir > 0 ? ax + 2 : ax;
        const tail = c.dir > 0 ? ax : ax + 2;
        r.pixel(tail, y + 2, PAL.beltArrow);
        r.pixel(ax + 1, y + 3, PAL.beltArrow);
        r.pixel(tip, y + 3, PAL.beltArrow);
        r.pixel(tail, y + 4, PAL.beltArrow);
      }
      for (const gx of [c.x0 + 4, c.x1 - 4]) {
        r.circle(gx, y + 10, 4, PAL.steelDark);
        r.circle(gx, y + 10, 2, PAL.steel);
        const a = t * c.dir * (c.speed / 6);
        r.pixel(gx + Math.round(Math.cos(a) * 3), y + 10 + Math.round(Math.sin(a) * 3), PAL.steelLight);
        r.pixel(gx - Math.round(Math.cos(a) * 3), y + 10 - Math.round(Math.sin(a) * 3), PAL.steelLight);
      }
    }
    for (const p of this.pads) {
      if (p.x + p.w < camX - 16 || p.x > camX + camW + 16) continue;
      const k = p.squash > 0 ? p.squash / PAD.COMPRESS : 0;
      if (p.style === 'awning') {
        const dip = k > 0.5 ? 3 : k > 0 ? 2 : 0;
        const top = p.y - 7 + dip;
        r.rect(p.x + 2, p.y - 4, 2, 4, PAL.steelDark);
        r.rect(p.x + p.w - 4, p.y - 4, 2, 4, PAL.steelDark);
        for (let sx = 0; sx < p.w; sx += 4) {
          const stripe = (sx / 4) % 2 === 0 ? PAL.neonPink : PAL.neonCyan;
          r.rect(p.x + sx, top, Math.min(4, p.w - sx), 4, stripe);
        }
        r.rect(p.x, top, p.w, 1, PAL.white);
        r.rect(p.x, top + 4, p.w, 1, PAL.outline);
        if (Math.floor(t * 3 + p.x * 0.01) % 2 === 0) {
          const ax = p.x + Math.floor(p.w / 2) - 1;
          r.rect(ax, top - 6, 2, 3, PAL.neonCyan);
          r.rect(ax - 1, top - 6, 4, 1, PAL.neonCyan);
          r.pixel(ax, top - 7, PAL.white);
        }
        continue;
      }
      const springH = k > 0.5 ? 2 : k > 0 ? 3 : 5;
      const top = p.y - 2 - springH - 2;
      r.rect(p.x + 1, p.y - 2, p.w - 2, 2, PAL.steelDeep);
      r.rect(p.x + 1, p.y - 2, p.w - 2, 1, PAL.steelDark);
      for (let i = 0; i < springH; i++) {
        r.rect(p.x + 4 + (i % 2) * 2, p.y - 3 - i, 6, 1, i % 2 ? PAL.steelLight : PAL.steel);
      }
      r.rect(p.x, top, p.w, 2, PAL.padTop);
      r.rect(p.x, top, p.w, 1, PAL.grassLight);
      r.rect(p.x + 2, top + 2, p.w - 4, 1, PAL.padTopDark);
      if (Math.floor(t * 3 + p.x * 0.01) % 2 === 0) {
        const ax = p.x + p.w / 2 - 1;
        r.rect(ax, top - 6, 2, 3, PAL.padTop);
        r.rect(ax - 1, top - 6, 4, 1, PAL.padTop);
        r.pixel(ax, top - 7, PAL.padTop);
        r.pixel(ax + 1, top - 7, PAL.padTop);
      }
    }
    this._renderIceGlint(r, camX, camW);
    // Ateş borusu ağızlıkları
    for (const fp of this.flamePipes) {
      if (fp.x < camX - 16 || fp.x > camX + camW + 16) continue;
      if (fp.dir === 'down') {
        r.rect(fp.x - 6, fp.y, 12, 5, PAL.steelDeep);
        r.rect(fp.x - 7, fp.y + 4, 14, 2, PAL.steel);
      } else {
        r.rect(fp.x - 6, fp.y - 5, 12, 5, PAL.steelDeep);
        r.rect(fp.x - 7, fp.y - 6, 14, 2, PAL.steel);
        r.rect(fp.x - 4, fp.y - 5, 8, 1, fp.state === 'off' ? PAL.steelDark : PAL.lavaLight);
      }
    }
    // Asit damlatıcı tavan nozülleri
    for (const ad of this.acidDroppers) {
      if (ad.x < camX - 16 || ad.x > camX + camW + 16) continue;
      r.rect(ad.x - 4, ad.top, 8, 4, PAL.pipeDark);
      r.rect(ad.x - 3, ad.top, 6, 1, PAL.pipeLight);
      if (ad.timer <= DROP.WARN) {
        const swell = ad.timer < 0.2 ? 3 : 2;
        r.circle(ad.x, ad.top + 5, swell, PAL.acid);
        r.pixel(ad.x - 1, ad.top + 4, PAL.acidLight);
      } else {
        r.rect(ad.x - 1, ad.top + 4, 2, 1, PAL.slime);
      }
    }
    // Sabit lazer yuvaları
    for (const l of this.lasers) {
      if (l.x < camX - 16 || l.x > camX + camW + 16) continue;
      r.rect(l.x - 6, l.y0, 12, 5, PAL.steelDark);
      r.rect(l.x - 6, l.y0, 12, 1, PAL.steelLight);
      r.rect(l.x - 2, l.y0 + 5, 4, 2, l.state === 'off' ? PAL.steelDeep : PAL.laser);
      r.rect(l.x - 5, l.y1 - 3, 10, 3, PAL.steelDark);
      r.rect(l.x - 2, l.y1 - 3, 4, 1, l.state === 'off' ? PAL.steelDeep : PAL.laserWarn);
    }
    // Hareketli lazer ızgarası rayı + kayar başlık
    for (const ml of this.movingLasers) {
      if (ml.x1 < camX - 16 || ml.x0 > camX + camW + 16) continue;
      r.rect(ml.x0 - 6, ml.y0 + 1, ml.x1 - ml.x0 + 12, 3, PAL.steelDeep);
      r.rect(ml.x0 - 6, ml.y0 + 1, ml.x1 - ml.x0 + 12, 1, PAL.steel);
      const mx = Math.round(ml.x);
      r.rect(mx - 6, ml.y0, 12, 6, PAL.steelDark);
      r.rect(mx - 5, ml.y0, 10, 1, PAL.steelLight);
      r.rect(mx - 2, ml.y0 + 5, 4, 2, ml.state === 'off' ? PAL.steelDeep : PAL.laser);
    }
  }

  _renderLowGravity(r, camX, camW) {
    const t = this.time;
    if (this.tempLowGravity > 0) {
      r.setAlpha(0.08 + 0.04 * Math.sin(t * 6));
      r.rect(camX, 0, camW, this.level.pixelH, PAL.stationLed);
      r.setAlpha(0.65);
      for (let i = 0; i < 16; i++) {
        const mx = camX + ((i * 29 + Math.floor(t * 8)) % camW);
        const my = 190 - ((Math.floor(t * 28) + i * 23) % 176);
        r.rect(mx, my, 2, 2, i % 2 ? PAL.stationLed : PAL.omegaPurple);
      }
      r.setAlpha(1);
    }
    for (const z of this.lowGravZones) {
      if (z.x1 < camX - 16 || z.x0 > camX + camW + 16) continue;
      r.setAlpha(0.08 + 0.03 * Math.sin(t * 4 + z.x0 * 0.01));
      r.rect(z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0, PAL.stationLed);
      r.setAlpha(0.35);
      r.rect(z.x0, z.y0, 1, z.y1 - z.y0, PAL.stationLed);
      r.rect(z.x1 - 1, z.y0, 1, z.y1 - z.y0, PAL.stationLed);
      for (const m of z.motes) {
        r.setAlpha(Math.min(0.8, m.life * 0.6));
        r.rect(Math.round(m.x), Math.round(m.y), 2, 2, PAL.stationLed);
        r.pixel(Math.round(m.x), Math.round(m.y) + 2, PAL.white);
      }
      r.setAlpha(1);
    }
  }

  _renderFlamePipes(r, camX, camW) {
    const t = this.time;
    for (const fp of this.flamePipes) {
      if (fp.x < camX - 20 || fp.x > camX + camW + 20) continue;
      if (fp.state === 'warn') {
        // 0,5 sn kıvılcım uyarısı
        const blink = Math.floor(t * 24) % 2 === 0;
        const wy = fp.dir === 'down' ? fp.y + 6 : fp.y - 10;
        r.rect(fp.x - 4, wy, 8, 4, blink ? PAL.lavaLight : PAL.lava);
        r.pixel(fp.x - 5 + (Math.floor(t * 30) % 10), wy - 3, PAL.white);
        r.pixel(fp.x + 3 - (Math.floor(t * 26) % 7), wy - 5, PAL.yellow);
      } else if (fp.state === 'on') {
        const segs = Math.max(3, Math.floor(fp.height / 6));
        for (let i = 0; i < segs; i++) {
          const wob = Math.round(Math.sin(t * 34 + i * 1.3) * 1.5);
          const w = Math.max(6, 14 - Math.floor((i / segs) * 5));
          const sy = fp.dir === 'down' ? fp.y + 5 + i * 6 : fp.y - 6 - (i + 1) * 6;
          r.rect(fp.x - Math.floor(w / 2) + wob, sy, w, 7, PAL.lavaDark);
          r.rect(fp.x - Math.floor((w - 4) / 2) + wob, sy + 1, w - 4, 5, PAL.lava);
          if (i < segs - 1) r.rect(fp.x - 2 + wob, sy + 2, 4, 4, i < 2 ? PAL.white : PAL.lavaLight);
        }
      }
    }
  }

  _renderRisingLava(r, camX, camW) {
    const t = this.time;
    for (const lv of this.risingLavas) {
      if (lv.x1 < camX - 16 || lv.x0 > camX + camW + 16) continue;
      const y = Math.round(lv.curY);
      const w = lv.x1 - lv.x0;
      const h = Math.max(2, lv.bottomY - y);
      r.setAlpha(0.22);
      r.rect(lv.x0, y - 6, w, 6, PAL.lava);
      r.setAlpha(1);
      r.rect(lv.x0, y + 2, w, h, PAL.lavaDark);
      r.rect(lv.x0, y + 8, w, Math.max(0, h - 6), PAL.lavaDeep);
      r.rect(lv.x0, y, w, 3, PAL.lava);
      r.rect(lv.x0, y, w, 1, PAL.lavaLight);
      for (let x = lv.x0 + 4; x < lv.x1 - 4; x += 14) {
        const sx = x + Math.round(Math.sin(t * 5 + x) * 2);
        r.rect(sx, y + 1, 4, 1, PAL.white);
      }
    }
  }

  _renderAcidDrops(r, alpha, camX, camW) {
    for (const d of this.acidDrops) {
      if (d.x < camX - 12 || d.x > camX + camW + 12) continue;
      const y = Math.round(d.prevY + (d.y - d.prevY) * alpha);
      const x = Math.round(d.x);
      r.rect(x - 1, y, 2, 2, PAL.acidLight);
      r.rect(x - 2, y + 2, 4, 4, PAL.acid);
      r.rect(x - 1, y + 6, 2, 2, PAL.acidDark);
      r.pixel(x - 1, y + 3, PAL.white);
    }
  }

  _drawBeamAt(r, lx, y0, y1, state, t) {
    const top = y0 + 7;
    const h = y1 - 3 - top;
    if (state === 'warn') {
      if (Math.floor(t * 20) % 2 === 0) r.rect(lx, top, 1, h, PAL.laserWarn);
      r.setAlpha(0.35);
      r.rect(lx - 1, top, 3, h, PAL.laser);
      r.setAlpha(1);
    } else if (state === 'on') {
      const wob = Math.floor(t * 30) % 2;
      r.setAlpha(0.3);
      r.rect(lx - LASER.W / 2 - 3, top, LASER.W + 6, h, PAL.laser);
      r.setAlpha(1);
      r.rect(lx - LASER.W / 2 + wob, top, LASER.W - wob * 2, h, PAL.laser);
      r.rect(lx - 1, top, 2, h, PAL.laserCore);
      r.rect(lx - 5 + ((Math.floor(t * 40) % 3) - 1) * 2, y1 - 5, 2, 2, PAL.laserCore);
      r.rect(lx + 3, y1 - 6 + (Math.floor(t * 33) % 2), 1, 1, PAL.yellow);
    }
  }

  _renderLasers(r, alpha, camX, camW) {
    const t = this.time;
    for (const l of this.lasers) {
      if (l.x < camX - 16 || l.x > camX + camW + 16) continue;
      this._drawBeamAt(r, l.x, l.y0, l.y1, l.state, t);
    }
    for (const ml of this.movingLasers) {
      const lx = r.snap(ml.prevX + (ml.x - ml.prevX) * alpha);
      if (lx < camX - 16 || lx > camX + camW + 16) continue;
      this._drawBeamAt(r, lx, ml.y0, ml.y1, ml.state, t);
    }
  }

  _renderWind(r, camX, camW) {
    for (const w of this.winds) {
      if (w.x1 < camX - 16 || w.x0 > camX + camW + 16) continue;
      const strong = w.state === 'on';
      for (const s of w.streaks) {
        const a = Math.min(1, s.life * 2) * (strong ? 0.85 : 0.45);
        r.setAlpha(a);
        const x = Math.round(s.x - (w.dir > 0 ? s.len : 0));
        r.rect(x, Math.round(s.y), s.len, 1, w.color || PAL.windStreak);
        if (strong) r.pixel(w.dir > 0 ? x + s.len : x - 1, Math.round(s.y) - 1, PAL.white);
      }
      r.setAlpha(1);
    }
  }

  _renderAcid(r, camX, camW) {
    const L = this.level;
    const c0 = Math.max(0, Math.floor(camX / TS));
    const c1 = Math.min(L.cols - 1, Math.floor((camX + camW) / TS));
    const t = this.time;
    const hi = this.lava ? PAL.lavaLight : PAL.acidLight;
    const mid = this.lava ? PAL.lava : PAL.acid;
    for (let ty = 0; ty < L.rows; ty++) {
      for (let tx = c0; tx <= c1; tx++) {
        if (L.get(tx, ty) !== T.ACID || L.get(tx, ty - 1) === T.ACID) continue;
        const x = tx * TS;
        const y = ty * TS + 4;
        const k = (tx * 7) % 16;
        const sx = Math.floor(t * 12 + k) % 16;
        r.rect(x + sx, y, 3, 1, hi);
        r.rect(x + ((sx + 8) % 16), y + 1, 2, 1, mid);
        const ph = (t * 1.3 + tx * 0.37) % 1;
        if (ph < 0.35) {
          const by = y - Math.round(ph * (this.lava ? 22 : 10));
          r.rect(x + 4 + (tx % 3) * 3, by, 2, 2, mid);
          r.pixel(x + 4 + (tx % 3) * 3, by, hi);
        }
      }
    }
  }

  _renderQuicksand(r, camX, camW) {
    const L = this.level;
    const c0 = Math.max(0, Math.floor(camX / TS));
    const c1 = Math.min(L.cols - 1, Math.floor((camX + camW) / TS));
    const t = this.time;
    for (let ty = 0; ty < L.rows; ty++) {
      for (let tx = c0; tx <= c1; tx++) {
        if (L.get(tx, ty) !== T.QUICKSAND || L.get(tx, ty - 1) === T.QUICKSAND) continue;
        const x = tx * TS;
        const y = ty * TS;
        const sx = Math.floor(t * 9 + tx * 5) % 14;
        r.rect(x + 1 + sx, y + 1, 2, 1, PAL.quicksandLight);
        const sinkY = Math.floor((t * 10 + tx * 3) % 8);
        r.pixel(x + 7, y + 2 + sinkY, PAL.quicksandDeep);
        r.pixel(x + 12, y + 1 + ((sinkY + 4) % 8), PAL.quicksandDark);
      }
    }
  }

  _renderIceGlint(r, camX, camW) {
    const L = this.level;
    const c0 = Math.max(0, Math.floor(camX / TS));
    const c1 = Math.min(L.cols - 1, Math.floor((camX + camW) / TS));
    const t = this.time;
    for (let ty = 0; ty < L.rows; ty++) {
      for (let tx = c0; tx <= c1; tx++) {
        if (L.get(tx, ty) !== T.ICE || L.get(tx, ty - 1) === T.ICE) continue;
        const ph = (t * 1.4 + tx * 0.23) % 2.4;
        if (ph < 0.4) {
          const gx = tx * TS + Math.floor((ph / 0.4) * 13);
          r.rect(gx, ty * TS + 1, 2, 1, PAL.white);
        }
      }
    }
  }

  _renderBeamWarning(r, camX, camW) {
    if (this.warnTimer <= 0) return;
    if (Math.floor(this.warnTimer * 6) % 2 === 0) return;
    const x = camX + camW - 70;
    const y = this.warnRoofY - 66;
    r.rect(x - 2, y - 2, 60, 22, PAL.outline);
    r.rect(x - 1, y - 1, 58, 20, PAL.hazard);
    r.rect(x + 1, y + 1, 54, 16, PAL.outline);
    r.text('EGIL!', x + 22, y + 4, PAL.hazard, { scale: 2, align: 'center' });
    r.text('S', x + 48, y + 6, PAL.white);
    r.rect(x - 14, y + 7, 8, 4, PAL.hazard);
    for (let i = 0; i < 5; i++) r.rect(x - 18 + i, y + 9 - i, 1, 1 + i * 2, PAL.hazard);
  }

  drawDebug(r, camX, camY) {
    const L = this.level;
    const c0 = Math.max(0, Math.floor(camX / TS));
    const c1 = Math.min(L.cols - 1, Math.floor((camX + r.width) / TS));
    const r0 = Math.max(0, Math.floor(camY / TS));
    const r1 = Math.min(L.rows - 1, Math.floor((camY + r.height) / TS));
    for (let y = r0; y <= r1; y++) {
      for (let x = c0; x <= c1; x++) {
        if (L.get(x, y) === T.SPIKE) {
          r.strokeRect(x * TS + SPIKE_BOX.x, y * TS + SPIKE_BOX.y, SPIKE_BOX.w, SPIKE_BOX.h, '#ff004d');
        }
      }
    }
    for (const bm of this.beams) {
      const b = bm.box;
      r.strokeRect(b.x, b.y, b.w, b.h, '#ff004d');
    }
    for (const z of this.zones) {
      r.strokeRect(z.x0, z.roofY - 2, z.x1 - z.x0, 2, '#feae34');
    }
    for (const l of this.lasers) {
      r.strokeRect(l.x - LASER.HURT_W / 2, l.y0, LASER.HURT_W, l.y1 - l.y0, l.state === 'on' ? '#ff004d' : '#feae34');
    }
    for (const ml of this.movingLasers) {
      r.strokeRect(ml.x - LASER.HURT_W / 2, ml.y0, LASER.HURT_W, ml.y1 - ml.y0, ml.state === 'on' ? '#ff004d' : '#feae34');
    }
    for (const fp of this.flamePipes) {
      const fy = fp.dir === 'down' ? fp.y + 4 : fp.y - fp.height;
      r.strokeRect(fp.x - FLAME.HURT_W / 2, fy, FLAME.HURT_W, fp.height - 4, fp.state === 'on' ? '#ff004d' : '#feae34');
    }
    for (const lv of this.risingLavas) {
      r.strokeRect(lv.x0, lv.curY, lv.x1 - lv.x0, lv.bottomY - lv.curY, '#ff6a1e');
    }
    for (const z of this.lowGravZones) {
      r.strokeRect(z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0, '#38d8ff');
    }
    for (const d of this.acidDrops) {
      r.strokeRect(d.x - DROP.W / 2, d.y, DROP.W, DROP.H, '#7ce03a');
    }
    for (const c of this.conveyors) r.strokeRect(c.x0, c.y - 2, c.x1 - c.x0, 2, '#2ce8f5');
    for (const p of this.pads) r.strokeRect(p.x, p.y - 4, p.w, 4, '#63c74d');
    for (const ic of this.icicles) {
      const b = ic.box;
      r.strokeRect(b.x, b.y, b.w, b.h, ic.dangerous ? '#ff004d' : '#2ce8f5');
    }
    for (const w of this.winds) r.strokeRect(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0, w.state === 'on' ? '#2ce8f5' : '#8b4bb8');
    for (const c of this.crushers) {
      const b = c.box;
      r.strokeRect(b.x, b.y, b.w, b.h, c.dangerous ? '#ff004d' : '#feae34');
      r.text(c.state.toUpperCase(), c.x + c.w / 2, c.top + 2, '#2ce8f5', { align: 'center' });
    }
  }
}
