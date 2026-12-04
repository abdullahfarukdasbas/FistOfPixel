// Etkileşimli ortam öğeleri + yerdeki yakın dövüş silahları (Placements.js ile bölümlere yerleşir).
//   - YERDEKİ SİLAH: boru / sopa / buz kılıcı / anahtar / neon çubuk. Eller boşken üstünden geçince alınır,
//     W ile değiştirilir (dükkân / kapı W'sinden sonra gelir, onları bozmaz).
//   - VARİL: W ile alınır, yumruk tuşuyla fırlatılır; ya da vurulunca yuvarlanır. Çarptığı düşmana hasar + yere düşürme.
//     Kırmızı (patlayıcı) varil alan hasarı verir. Bununla ölen düşman ORTAM KO sayılır (enemy:envko).
//   - AVİZE: tavandan asılı; zincirine / ipine vurulunca kopar ve altındakilere büyük hasar verir. Tek kullanımlık, enkaz kalır.
//   - ELEKTRİKLİ SU BİRİKİNTİSİ: kopuk kablo kıvılcım çakar, aralıklı (uyarılı) elektrik verir; şalter vurularak
//     istenen an tetiklenir. İçindeki herkese hasar + sersemleme; düşmanlar için ORTAM KO.
// Hasar, CombatSystem'e takım 'env' kaynaklarıyla verilir: oyuncuya giden hasar LevelScene.damageModifier üzerinden
// zorluk ENEMY_DAMAGE çarpanından geçer; düşmana giden tam değerdir.

import { CONFIG } from '../config.js';
import { bus } from '../core/EventBus.js';
import { Entity } from '../entities/Entity.js';
import { rng } from '../core/MathUtil.js';
import { PAL } from '../gfx/Palette.js';
import { drawBarrel, drawChandelier, drawChandelierWreck, drawCable, drawFloorWeapon, drawPuddle, drawSwitchBox } from '../gfx/PropArt.js';
import { isMeleeId, meleeStats } from '../combat/MeleeWeapons.js';
import { PLACEMENTS, validatePlacement, ceilingRow } from './Placements.js';
import { t } from '../core/i18n.js';

const TS = CONFIG.PHYSICS.TILE;
const E = CONFIG.ENV_PROPS;
const M = CONFIG.MELEE_WEAPONS;
/** Yerden alınan boru / sopa / buz kılıcı / anahtar / neon çubuk: kapalı (kullanıcı isteği). Yalnız test19 açar. */
export const FLOOR_WEAPONS = { enabled: false };
const G = CONFIG.PHYSICS.GRAVITY;

let sourceId = 1;

/** CombatSystem kaynağı (takım 'env'): AttackInstance ile aynı arayüz. */
function envSource(def, box, opt = {}) {
  const src = {
    id: -(sourceId++), owner: null, team: 'env', def, box, hitSet: new Set(), pierce: true, alive: true,
    damageMult: 1, hits: 0, dir: opt.dir || 0, originX: opt.originX, playerScale: opt.playerScale ?? 1,
    onHit: opt.onHit || null, ttl: opt.ttl ?? Infinity, kind: opt.kind || '',
  };
  if (opt.spare) src.hitSet.add(opt.spare.id);
  return src;
}

const isBossLike = (e) => !!e.isBoss || !!(e.cfg && e.cfg.isBoss) || !!e.isBossClass;

// ---------------------------------------------------------------------------
// Yerdeki silah
// ---------------------------------------------------------------------------

class FloorWeapon {
  constructor(id, cx, bottom, dur, regrab = 0) {
    this.id = id;
    this.dur = dur;
    this.w = 18;
    this.h = 8;
    this.x = cx - this.w / 2;
    this.y = bottom - this.h;
    this.vx = 0;
    this.vy = 0;
    this.dropTimer = 0;
    this.onGround = false;
    this.hitWall = 0;
    this.regrab = regrab;
    this.age = 0;
    this.removed = false;
  }

  get cx() {
    return this.x + this.w / 2;
  }

  get bottom() {
    return this.y + this.h;
  }
}

// ---------------------------------------------------------------------------
// Varil
// ---------------------------------------------------------------------------

class EnvBarrel extends Entity {
  constructor(env, cx, bottom, explosive) {
    const B = E.BARREL;
    super(cx - B.W / 2, bottom - B.H, B.W, B.H);
    this.env = env;
    this.team = 'prop';
    this.explosive = !!explosive;
    this.state = 'idle';       // 'idle' | 'carried' | 'flying' | 'broken'
    this.hits = 0;
    this.life = 0;
    this.spin = 0;
    this.fuse = 0;             // zincirleme patlama gecikmesi
    this.src = null;
    this.shakeTimer = 0;
  }

  canBeHit() {
    return this.state === 'idle' && this.fuse <= 0;
  }

  /** Oyuncu vuruşu: patlayıcı + mermi = anında patlar; aksi halde varil vuruş yönünde yuvarlanır / fırlar. */
  receiveHit(hit) {
    if (!this.canBeHit()) return false;
    this.flashTimer = 0.08;
    this.shakeTimer = 0.15;
    bus.emit('barrel:hit', { x: this.cx, y: this.cy, explosive: this.explosive });
    if (this.explosive && hit.source && hit.source.isProjectile) {
      this.env.explode(this);
      return true;
    }
    this.env.launch(this, hit.dir || 1, E.BARREL.PUNCH_VX, E.BARREL.PUNCH_VY);
    return true;
  }

  update() {}

  render() {}
}

// ---------------------------------------------------------------------------
// Avize
// ---------------------------------------------------------------------------

class Chandelier extends Entity {
  constructor(env, tx, row, ceilRow) {
    const C = E.CHANDELIER;
    const cx = tx * TS + TS / 2;
    const floorY = row * TS;
    super(cx - 8, floorY - 60, 16, 40);
    this.env = env;
    this.team = 'prop';
    this.cxPix = cx;
    this.floorY = floorY;
    this.ceilY = (ceilRow + 1) * TS;
    this.bodyY0 = floorY - C.HANG_ABOVE_FLOOR - 11;   // gövde üstü (asılıyken)
    this.by = this.bodyY0;
    this.state = 'hang';       // 'hang' | 'warn' | 'fall' | 'wreck'
    this.timer = 0;
    this.vyFall = 0;
    this.src = null;
    this.seed = tx * 7 + row;
    this._syncBox();
  }

  _syncBox() {
    const top = this.by - 4;
    this.x = this.cxPix - 8;
    this.y = top;
    this.w = 16;
    this.h = Math.max(8, this.floorY - 14 - top);   // ip / püskül zemine yakın uzanır (yerden de vurulabilir)
  }

  canBeHit() {
    return this.state === 'hang';
  }

  receiveHit() {
    if (this.state !== 'hang') return false;
    this.trigger();
    return true;
  }

  /** Zincir kopma uyarısı başlar; WARN sonra avize düşer. */
  trigger() {
    if (this.state !== 'hang') return false;
    this.state = 'warn';
    this.timer = E.CHANDELIER.WARN;
    bus.emit('chandelier:warn', { x: this.cxPix, y: this.ceilY + 6 });
    return true;
  }

  update(dt) {
    const C = E.CHANDELIER;
    if (this.state === 'warn') {
      this.timer -= dt;
      if (this.timer <= 0) this._startFall();
    } else if (this.state === 'fall') {
      this.vyFall += G * dt;
      this.by += this.vyFall * dt;
      const landBy = this.floorY - 11;
      if (this.by >= landBy) {
        this.by = landBy;
        this.state = 'wreck';
        if (this.src) this.src.ttl = 0.05;
        bus.emit('chandelier:land', { x: this.cxPix, y: this.floorY, w: C.W });
      } else if (this.src) {
        this.src.box = { x: this.cxPix - C.W / 2, y: this.by, w: C.W, h: Math.max(6, this.floorY - this.by) };
      }
    }
    this._syncBox();
  }

  _startFall() {
    const C = E.CHANDELIER;
    this.state = 'fall';
    this.vyFall = 60;
    const env = this.env;
    this.src = envSource({
      name: 'chandelier', damage: C.DAMAGE, knockX: C.KNOCK_X, knockY: C.KNOCK_Y, stun: C.STUN, hitstop: 0.09, shake: 0.5,
      heavy: true, launcher: true, breaksGuard: true, radial: true,
    }, { x: this.cxPix - C.W / 2, y: this.by, w: C.W, h: this.floorY - this.by }, {
      originX: this.cxPix, playerScale: C.PLAYER_DAMAGE / C.DAMAGE, kind: 'chandelier',
      onHit: (tgt) => env.markKo(tgt, 'chandelier'),
    });
    env.addSource(this.src);
    bus.emit('chandelier:fall', { x: this.cxPix, y: this.by });
  }
}

// ---------------------------------------------------------------------------
// Elektrikli su birikintisi
// ---------------------------------------------------------------------------

class PuddleSwitch extends Entity {
  constructor(puddle, cx, floorY) {
    super(cx - 6, floorY - 16, 12, 16);
    this.puddle = puddle;
    this.team = 'prop';
  }

  canBeHit() {
    return true;
  }

  receiveHit() {
    this.flashTimer = 0.08;
    this.puddle.manualTrigger();
    return true;
  }
}

class Puddle {
  constructor(env, p) {
    const P = E.PUDDLE;
    this.env = env;
    this.p = p;
    this.x0 = p.tx0 * TS;
    this.w = (p.tx1 - p.tx0 + 1) * TS;
    this.floorY = p.row * TS;
    this.cableX = (p.cableTx ?? p.tx0 - 1) * TS + TS / 2;
    this.switchX = p.switchTx * TS + TS / 2;
    this.state = 'off';        // 'off' | 'warn' | 'on'
    this.timer = 0;
    this.cycleT = P.INITIAL_DELAY;
    this.pulseT = 0;
    this.sparkT = 0.5;
    this.swCooldown = 0;
    this.pulses = 0;
    this.sw = new PuddleSwitch(this, this.switchX, this.floorY);
    this.t = (p.tx0 * 3.1) % 5;
  }

  get active() {
    return this.state === 'on';
  }

  /** Şalter vuruldu: kısa uyarıdan sonra elektrik hemen gelir (soğuma süresi var). */
  manualTrigger() {
    const P = E.PUDDLE;
    bus.emit('puddle:switch', { x: this.switchX, y: this.floorY - 8 });
    if (this.swCooldown > 0 || this.state !== 'off') return false;
    this.swCooldown = P.SWITCH_COOLDOWN;
    this._startWarn(P.SWITCH_WARN);
    return true;
  }

  _startWarn(t) {
    this.state = 'warn';
    this.timer = t;
    bus.emit('puddle:warn', { x: this.x0 + this.w / 2, y: this.floorY });
  }

  _activate() {
    const P = E.PUDDLE;
    this.state = 'on';
    this.timer = P.ACTIVE;
    this.pulseT = 0;
    bus.emit('puddle:zap', { x: this.x0 + this.w / 2, y: this.floorY, w: this.w });
  }

  _pulse() {
    const P = E.PUDDLE;
    const env = this.env;
    this.pulses++;
    env.addSource(envSource({
      name: 'electric', damage: P.DAMAGE, knockX: 0, knockY: 0, stun: P.STUN, playerStun: P.PLAYER_STUN, hitstop: 0.04, shake: 0.22,
      heavy: false, radial: true,
    }, { x: this.x0, y: this.floorY - P.HEIGHT, w: this.w, h: P.HEIGHT }, {
      originX: this.x0 + this.w / 2, playerScale: P.PLAYER_DAMAGE / P.DAMAGE, ttl: 0.06, kind: 'electric',
      onHit: (tgt) => env.markKo(tgt, 'electric'),
    }));
  }

  update(dt) {
    const P = E.PUDDLE;
    this.t += dt;
    if (this.swCooldown > 0) this.swCooldown = Math.max(0, this.swCooldown - dt);
    if (this.state === 'off') {
      this.cycleT -= dt;
      this.sparkT -= dt;
      if (this.sparkT <= 0) {
        this.sparkT = P.SPARK_GAP * (0.7 + 0.6 * ((this.t * 7.3) % 1));
        bus.emit('puddle:spark', { x: this.cableX + 6, y: this.floorY - 12 });
      }
      if (this.cycleT <= 0) this._startWarn(P.WARN);
    } else if (this.state === 'warn') {
      this.timer -= dt;
      this.sparkT -= dt;
      if (this.sparkT <= 0) {
        this.sparkT = 0.08;
        bus.emit('puddle:spark', { x: this.cableX + 6, y: this.floorY - 12 });
      }
      if (this.timer <= 0) this._activate();
    } else {
      this.timer -= dt;
      this.pulseT -= dt;
      if (this.pulseT <= 0) {
        this.pulseT = P.PULSE_GAP;
        this._pulse();
      }
      if (this.timer <= 0) {
        this.state = 'off';
        this.cycleT = P.CYCLE;
        this.sparkT = 0.4;
      }
    }
  }

  render(r) {
    drawPuddle(r, this.x0, this.floorY, this.w, this.t, this.state);
    drawCable(r, this.cableX, this.floorY, this.t, this.state === 'off' ? (this.sparkT < 0.12 ? 1 : 0) : 1);
    drawSwitchBox(r, this.switchX, this.floorY, this.state !== 'off', this.t, this.swCooldown > 0);
  }
}

// ---------------------------------------------------------------------------
// Yönetici
// ---------------------------------------------------------------------------

export class EnvProps {
  /** @param {import('../scenes/LevelScene.js').LevelScene} scene */
  constructor(scene) {
    this.scene = scene;
    this.weapons = [];
    this.barrels = [];
    this.chandeliers = [];
    this.puddles = [];
    this._sources = [];
    this.t = 0;
    this.skipped = 0;          // geçersiz bulunup atlanan yerleşimler
    bus.on('player:hurt', (e) => this._onPlayerHurt(e), scene);
  }

  // ---------------- Kurulum ----------------

  /** Bölüm kimliğine göre Placements.js listesini uygular; geçersiz kayıtlar atlanır. Döndürür: yerleşen öğe sayıları. */
  applyPlacements(levelId = this.scene.levelId) {
    const P = PLACEMENTS[levelId];
    const level = this.scene.level;
    const out = { weapons: 0, barrels: 0, chandeliers: 0, puddles: 0 };
    if (!P) return out;
    for (const kind of ['weapons', 'barrels', 'chandeliers', 'puddles']) {
      for (const p of P[kind] || []) {
        if (validatePlacement(level, kind, p).length) {
          this.skipped++;
          continue;
        }
        if (kind === 'weapons') this.spawnWeapon(p.type, p.tx * TS + TS / 2, p.row * TS, { settled: true });
        else if (kind === 'barrels') this.spawnBarrel(p.tx * TS + TS / 2, p.row * TS, !!p.explosive);
        else if (kind === 'chandeliers') this.spawnChandelier(p.tx, p.row);
        else this.spawnPuddle(p);
        out[kind]++;
      }
    }
    return out;
  }

  /** Yerde silah bırakır. opt: dur (dayanıklılık), vx, vy (fırlatma), regrab (alınma gecikmesi), settled (yerde hazır). */
  spawnWeapon(id, cx, bottom, opt = {}) {
    if (!FLOOR_WEAPONS.enabled || !isMeleeId(id)) return null;
    const dur = opt.dur ?? meleeStats(id).DURABILITY;
    const it = new FloorWeapon(id, cx, bottom, dur, opt.regrab ?? 0);
    it.vx = opt.vx || 0;
    it.vy = opt.vy || 0;
    it.onGround = !!opt.settled;
    this.weapons.push(it);
    return it;
  }

  spawnBarrel(cx, bottom, explosive = false) {
    const b = new EnvBarrel(this, cx, bottom, explosive);
    this.barrels.push(b);
    return b;
  }

  spawnChandelier(tx, row) {
    const ceil = ceilingRow(this.scene.level, tx, row);
    if (ceil < 0) return null;
    const c = new Chandelier(this, tx, row, ceil);
    this.chandeliers.push(c);
    return c;
  }

  spawnPuddle(p) {
    const pd = new Puddle(this, p);
    this.puddles.push(pd);
    return pd;
  }

  addSource(src) {
    this._sources.push(src);
    return src;
  }

  // ---------------- CombatSystem arayüzü ----------------

  /** Oyuncunun vurabileceği ortam hedefleri (varil, asılı avize, şalter kutuları). */
  targets() {
    const out = [];
    for (const b of this.barrels) if (b.state === 'idle') out.push(b);
    for (const c of this.chandeliers) if (c.state === 'hang') out.push(c);
    for (const p of this.puddles) out.push(p.sw);
    return out;
  }

  /** Bu adım hasar veren ortam kaynakları. */
  sources() {
    const out = [];
    for (const s of this._sources) if (s.alive && s.box) out.push(s);
    return out;
  }

  /** Düşman ortam öğesiyle öldüyse ORTAM KO olayını yayar (bossolar sayılmaz). */
  markKo(tgt, kind) {
    if (!tgt || tgt.team !== 'enemy' || tgt.alive || isBossLike(tgt)) return false;
    bus.emit('enemy:envko', { enemy: tgt, kind, x: tgt.cx, y: tgt.cy });
    return true;
  }

  // ---------------- Varil işlemleri ----------------

  _barrelSource(b, dir) {
    const B = E.BARREL;
    const env = this;
    const src = envSource({
      name: 'barrel', damage: B.DAMAGE, knockX: B.KNOCK_X, knockY: B.KNOCK_Y, stun: B.STUN, hitstop: 0.06, shake: 0.35,
      heavy: true, launcher: true, breaksGuard: true,
    }, { x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 }, {
      dir, spare: this.scene.player, kind: 'barrel',
      onHit: (tgt) => {
        if (tgt.team !== 'enemy') return;
        env.markKo(tgt, 'barrel');
        b.hits++;
        if (b.explosive) env.explode(b);
        else {
          b.vx *= 0.6;
          if (b.hits >= B.MAX_HITS) env.smash(b);
        }
      },
    });
    return src;
  }

  /** Varili yatay hızla fırlatır / yuvarlar; yolu üzerindeki düşmanlara çarpar. */
  launch(b, dir, vx, vy) {
    if (b.state === 'broken') return;
    b.state = 'flying';
    b.life = E.BARREL.ROLL_LIFE;
    b.vx = dir * vx;
    b.vy = vy;
    b.onGround = false;
    b.platform = null;
    b.hits = 0;
    if (b.src) b.src.alive = false;
    b.src = this._barrelSource(b, dir);
    this.addSource(b.src);
    bus.emit('barrel:throw', { x: b.cx, y: b.cy, explosive: b.explosive, dir });
  }

  /** Oyuncu varili alır (W). */
  pickBarrel(p, b) {
    if (p.carry || b.state !== 'idle') return false;
    b.state = 'carried';
    b.vx = 0;
    b.vy = 0;
    p.carry = b;
    bus.emit('barrel:pick', { x: b.cx, y: b.cy, explosive: b.explosive });
    return true;
  }

  /** Taşınan varili yumruk tuşuyla fırlatır. */
  throwBarrel(p) {
    const b = p.carry;
    if (!b) return false;
    p.carry = null;
    const f = p.facing >= 0 ? 1 : -1;
    b.x = p.cx + f * 6 - b.w / 2;
    b.y = p.y - 2;
    b.prevX = b.x;
    b.prevY = b.y;
    this.launch(b, f, E.BARREL.THROW_VX, E.BARREL.THROW_VY);
    return true;
  }

  /** Taşınan varili ayak önüne yavaşça bırakır (veya hasar yiyince düşürür). */
  putDownBarrel(p, toss = false) {
    const b = p.carry;
    if (!b) return false;
    p.carry = null;
    const f = p.facing >= 0 ? 1 : -1;
    b.state = 'idle';
    b.x = p.cx + f * 10 - b.w / 2;
    b.y = p.bottom - b.h;
    b.prevX = b.x;
    b.prevY = b.y;
    b.vx = toss ? -f * 70 : 0;
    b.vy = toss ? -110 : 0;
    return true;
  }

  smash(b) {
    if (b.state === 'broken') return;
    b.state = 'broken';
    b.alive = false;
    if (b.src) b.src.alive = false;
    bus.emit('barrel:break', { x: b.cx, y: b.cy, explosive: false });
  }

  /** Patlayıcı varil: alan hasarı (oyuncu dahil, adil değerle), yakın varilleri zincirler. */
  explode(b) {
    if (b.state === 'broken') return;
    const X = E.BARREL.EXPLOSIVE;
    const wasCarried = this.scene.player.carry === b;
    if (wasCarried) this.scene.player.carry = null;
    b.state = 'broken';
    b.alive = false;
    if (b.src) b.src.alive = false;
    const cx = b.cx;
    const cy = b.cy;
    const env = this;
    this.addSource(envSource({
      name: 'barrelBlast', damage: X.DAMAGE, knockX: X.KNOCK_X, knockY: X.KNOCK_Y, stun: X.STUN, hitstop: 0.1, shake: 0.65,
      heavy: true, launcher: true, breaksGuard: true, radial: true,
    }, { x: cx - X.RADIUS, y: cy - X.RADIUS * 0.9, w: X.RADIUS * 2, h: X.RADIUS * 1.6 }, {
      originX: cx, playerScale: X.PLAYER_DAMAGE / X.DAMAGE, ttl: 0.1, kind: 'blast',
      onHit: (tgt) => env.markKo(tgt, 'blast'),
    }));
    bus.emit('barrel:blast', { x: cx, y: cy, radius: X.RADIUS });
    // Zincirleme: yakındaki patlayıcı varil kısa gecikmeyle patlar, sıradan varil savrulur
    for (const o of this.barrels) {
      if (o === b || o.state !== 'idle') continue;
      const d = Math.abs(o.cx - cx);
      if (d > X.RADIUS * 1.25 || Math.abs(o.cy - cy) > X.RADIUS) continue;
      if (o.explosive) o.fuse = 0.16;
      else this.launch(o, o.cx >= cx ? 1 : -1, E.BARREL.PUNCH_VX, E.BARREL.PUNCH_VY);
    }
  }

  // ---------------- Silah işlemleri ----------------

  _near(p, it) {
    const R = M.PICKUP_RADIUS;
    return Math.abs(p.cx - it.cx) <= R + 4 && p.bottom >= it.y - 2 && p.y <= it.bottom + 4;
  }

  /** Eldeki silahı bırakır (yerde kalır, kısa süre alınamaz). */
  dropHeld(p, opt = {}) {
    const d = p.dropMelee();
    if (!d) return null;
    if (opt.toss) this.scene._showToast(t('SILAH DUSTU!'));
    const f = p.facing >= 0 ? 1 : -1;
    return this.spawnWeapon(d.id, p.cx, p.bottom - 2, {
      dur: d.dur, regrab: M.REGRAB_DELAY, vx: opt.toss ? -f * 80 : f * 20, vy: opt.toss ? -150 : -60,
    });
  }

  _takeWeapon(p, it) {
    const idx = this.weapons.indexOf(it);
    if (idx < 0) return false;
    this.weapons.splice(idx, 1);
    return p.giveMelee(it.id, it.dur);
  }

  _nearestWeapon(p) {
    let best = null;
    let bd = Infinity;
    for (const it of this.weapons) {
      if (!this._near(p, it)) continue;
      const d = Math.abs(p.cx - it.cx);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  _nearestBarrel(p) {
    let best = null;
    let bd = Infinity;
    for (const b of this.barrels) {
      if (b.state !== 'idle') continue;
      const dx = Math.abs(p.cx - b.cx);
      if (dx > E.INTERACT_RANGE || Math.abs(p.bottom - b.bottom) > 10) continue;
      if (dx < bd) { bd = dx; best = b; }
    }
    return best;
  }

  /** W için uygun etkileşim hâli (yerde, hasar / saldırı / özel hareket dışında). */
  canInteract(p) {
    return p.alive && p.onGround && p.sm.is('idle', 'run', 'land');
  }

  /** W: varil bırak / silah al-değiştir / varil al. Etkileşim yapıldıysa true. */
  tryInteract(p) {
    if (p.carry) return this.putDownBarrel(p);
    const w = this._nearestWeapon(p);
    if (w && w.regrab <= 0) {
      if (p.melee) this.dropHeld(p);
      return this._takeWeapon(p, w);
    }
    const b = this._nearestBarrel(p);
    if (b) return this.pickBarrel(p, b);
    return false;
  }

  /** Etkileşim ipucu balonu: { x, y, label } veya null. */
  prompt() {
    const p = this.scene.player;
    if (!p.alive || !this.canInteract(p)) return null;
    if (p.carry) return { x: p.cx, y: p.y - 34, label: t('BIRAK') };
    const w = this._nearestWeapon(p);
    if (w && w.regrab <= 0 && p.melee) return { x: w.cx, y: w.y - 22, label: t('DEGISTIR') };
    const b = this._nearestBarrel(p);
    if (b) return { x: b.cx, y: b.y - 20, label: t('VARIL AL') };
    return null;
  }

  _onPlayerHurt(e) {
    const p = this.scene.player;
    if (!p || e.pit) return;
    if (p.carry) this.putDownBarrel(p, true);
    if (p.melee && e.amount >= M.DROP_DAMAGE) this.dropHeld(p, { toss: true });
  }

  /** Düşmanın yere düşürdüğü silah (brute vb.). */
  enemyDrop(enemy) {
    const d = M.ENEMY_DROPS[enemy.type];
    if (!d || !d.types.length || !rng.chance(d.chance)) return null;
    const id = rng.pick(d.types);
    return this.spawnWeapon(id, enemy.cx, enemy.y + enemy.h * 0.6, { vy: -140, vx: rng.range(-40, 40), regrab: 0.6 });
  }

  // ---------------- Güncelleme ----------------

  update(dt) {
    this.t += dt;
    const sc = this.scene;
    const phys = sc.physics;
    const plats = sc.level.platforms;
    const p = sc.player;

    // Yerdeki silahlar
    for (let i = this.weapons.length - 1; i >= 0; i--) {
      const it = this.weapons[i];
      it.age += dt;
      if (it.regrab > 0) it.regrab -= dt;
      it.vy = Math.min(CONFIG.PHYSICS.MAX_FALL, it.vy + G * 0.9 * dt);
      phys.move(it, dt, plats, 0);
      if (it.hitWall) it.vx = 0;
      if (it.onGround) it.vx *= 0.82;
      if (Math.abs(it.vx) < 2) it.vx = 0;
      if (it.y > sc.level.pixelH + 32) { this.weapons.splice(i, 1); continue; }
      // Eller boşken üstünden geçince otomatik al
      if (p.alive && it.regrab <= 0 && !p.melee && !p.carry && this._near(p, it)) this._takeWeapon(p, it);
    }

    // Varil
    for (let i = this.barrels.length - 1; i >= 0; i--) {
      const b = this.barrels[i];
      if (b.state === 'broken') { this.barrels.splice(i, 1); continue; }
      b.savePrev();
      b.tickTimers(dt);
      if (b.shakeTimer > 0) b.shakeTimer = Math.max(0, b.shakeTimer - dt);
      if (b.fuse > 0) {
        b.fuse -= dt;
        if (b.fuse <= 0) this.explode(b);
        continue;
      }
      if (b.state === 'carried') {
        b.x = p.cx - b.w / 2;
        b.y = p.y - b.h - 1;
        b.vx = 0;
        b.vy = 0;
        continue;
      }
      b.vy = Math.min(CONFIG.PHYSICS.MAX_FALL, b.vy + G * dt);
      const pvx = b.vx;
      phys.move(b, dt, plats, 0);
      if (b.y > sc.level.pixelH + 32) { b.state = 'broken'; b.alive = false; if (b.src) b.src.alive = false; continue; }
      if (b.state === 'idle') {
        if (b.onGround) b.vx = Math.abs(b.vx) < 4 ? 0 : b.vx * 0.8;
        continue;
      }
      // flying / rolling
      b.spin += b.vx * dt * 0.12;
      b.life -= dt;
      if (b.onGround) b.vx -= Math.sign(b.vx) * Math.min(Math.abs(b.vx), 55 * dt);
      const dir = Math.sign(b.vx) || (b.src ? b.src.dir : 1);
      if (b.src) {
        b.src.box = { x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 };
        b.src.dir = dir;
      }
      if (b.hitWall && Math.abs(pvx) > 80 && b.life < E.BARREL.ROLL_LIFE - 0.05) {
        // Duvara çarptı: patlayıcı patlar, sıradan varil parçalanır
        if (b.explosive) this.explode(b); else this.smash(b);
        continue;
      }
      const settled = b.onGround && Math.abs(b.vx) < 22;
      if (settled || b.life <= 0) {
        if (b.explosive && b.life <= 0 && !settled) { this.explode(b); continue; }
        b.state = 'idle';
        b.vx = 0;
        if (b.src) b.src.alive = false;
        b.src = null;
      }
    }

    // Avize
    for (const c of this.chandeliers) c.update(dt);
    // Su birikintileri
    for (const pd of this.puddles) {
      pd.update(dt);
      if (pd.sw.flashTimer > 0) pd.sw.flashTimer = Math.max(0, pd.sw.flashTimer - dt);
    }

    // Kaynak ömürleri
    for (let i = this._sources.length - 1; i >= 0; i--) {
      const s = this._sources[i];
      if (s.ttl !== Infinity) {
        s.ttl -= dt;
        if (s.ttl <= 0) s.alive = false;
      }
      if (!s.alive) this._sources.splice(i, 1);
    }
  }

  // ---------------- Çizim ----------------

  render(r, alpha) {
    const t = this.scene.game.time;
    for (const pd of this.puddles) pd.render(r);
    for (const c of this.chandeliers) {
      if (c.state === 'wreck') drawChandelierWreck(r, c.cxPix, c.floorY, E.CHANDELIER.W, c.seed);
      else {
        drawChandelier(r, c.cxPix, c.ceilY, c.by, E.CHANDELIER.W, t, c.state === 'warn');
        if (c.state === 'hang' || c.state === 'warn') this._drawRope(r, c);
      }
    }
    const p = this.scene.player;
    for (const it of this.weapons) drawFloorWeapon(r, it.id, it.cx, it.bottom, t + it.age, p.alive && this._near(p, it) && it.regrab <= 0);
    for (const b of this.barrels) {
      if (b.state === 'carried' || b.state === 'broken') continue;
      const x = b.ix(alpha) + b.w / 2;
      const y = b.iy(alpha) + b.h;
      drawBarrel(r, x, y, b.explosive, { flash: b.flashTimer > 0, spin: b.spin, shake: b.shakeTimer > 0 ? (Math.floor(b.shakeTimer * 60) % 2 ? 1 : -1) : 0, t });
    }
  }

  _drawRope(r, c) {
    const x = Math.round(c.cxPix);
    const y0 = Math.round(c.by) + 11;
    const y1 = Math.round(c.floorY) - 14;
    for (let y = y0; y < y1; y++) r.rect(x, y, 1, 1, (y - y0) % 2 ? PAL.woodDark : PAL.woodLight);
    r.rect(x - 1, y1, 3, 3, PAL.gold);
    r.rect(x, y1 + 3, 1, 2, PAL.goldDark);
  }

  /** Oyuncunun üstünde taşınan varil (oyuncudan sonra çizilir). */
  renderCarry(r, alpha) {
    const p = this.scene.player;
    const b = p.carry;
    if (!b || b.state !== 'carried') return;
    drawBarrel(r, p.ix(alpha) + p.w / 2, p.iy(alpha) - 1, b.explosive, { t: this.scene.game.time });
  }

  /** Test / HUD için kısa özet. */
  counts() {
    return { weapons: this.weapons.length, barrels: this.barrels.length, chandeliers: this.chandeliers.length, puddles: this.puddles.length };
  }
}
