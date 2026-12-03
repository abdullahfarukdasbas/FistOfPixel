// Tüm düşmanların ortak tabanı.
// - FSM: ortak durumlar (spawn, hurt, air, down, dead) + alt sınıfın AI durumları
// - Algılama (aggro), yüze dönme, yürüme/fren yardımcıları
// - Hasar: beyaz flash, sersemleme, aparkatla havaya savrulma + juggle (her havada
//   vuruşta kaldırma azalır), yere düşüp kalkma, süper zırh (boss)
// - Ölüm: fiziksel savrulma, yanıp sönerek kaybolma, altın/can/cephane loot olayı
// - Saldırılar AttackInstance ile CombatSystem'e "kaynak" olarak verilir (team 'enemy')

import { Entity } from '../Entity.js';
import { StateMachine } from '../StateMachine.js';
import { Animator } from '../../gfx/Animator.js';
import { bus } from '../../core/EventBus.js';
import { approach, rng, clamp } from '../../core/MathUtil.js';
import { CONFIG } from '../../config.js';
import { diff } from '../../core/Difficulty.js';
import { AttackInstance, boxToWorld, isActive } from '../../combat/Hitbox.js';
import { PAL } from '../../gfx/Palette.js';
import { T, isSolid } from '../../world/Tiles.js';

const GETUP_TIME = 0.55;
// F5: zorluk değerleri etkin moda göre (core/Difficulty.js → diff)
const DEAD_TIME = 0.9;
const TS = CONFIG.PHYSICS.TILE;
const G = CONFIG.PHYSICS.GRAVITY;
const STEP_SCAN = 0.25;      // basamak arama aralığı (sn)
const STEP_SCAN_X = 220;     // yatayda basamak arama yarıçapı (px)

/** Ortak durumlar — alt sınıflar `defaultState` ile AI'ya döner. */
const BASE_STATES = {
  spawn: {
    enter(e) {
      e.anim.play('idle');
      e.vx = 0;
    },
    update(e, dt) {
      e.brake(dt, 900);
      if (e.sm.time >= e.spawnTime && (e.onGround || e.noGravity)) e.recover();
    },
  },

  hurt: {
    enter(e) {
      e.anim.play('hurt', true);
      e.attack = null;
      e.telegraph = 0;
    },
    update(e, dt) {
      if (e.onGround || e.noGravity) e.brake(dt, 500);
      if (e.sm.time >= e.stun && (e.onGround || e.noGravity)) e.recover();
    },
  },

  air: {
    enter(e) {
      e.anim.play('air', true);
      e.attack = null;
      e.telegraph = 0;
    },
    update(e) {
      if (e.onGround && e.sm.time > 0.05) e.sm.change('down');
    },
  },

  down: {
    enter(e) {
      e.anim.play('down', true);
      e.vx *= 0.3;
      e.airHits = 0;
      bus.emit('enemy:land', { enemy: e, x: e.cx, y: e.bottom });
    },
    update(e, dt) {
      e.brake(dt, 600);
      if (e.sm.time >= GETUP_TIME) {
        e.invuln = 0.2; // kalkarken kısa koruma (yerde kilitlemeyi önler)
        e.recover();
      }
    },
  },

  dead: {
    enter(e) {
      e.anim.play(e.onGround ? 'down' : 'air', true);
      e.attack = null;
      e.telegraph = 0;
    },
    update(e, dt) {
      if (e.onGround) {
        e.anim.play('down');
        e.brake(dt, 500);
      }
      if (e.sm.time >= DEAD_TIME && e.onGround) {
        e.corpseGone = true;
        if (!e.hasPendingFx()) e.removed = true;
      }
      if (e.sm.time >= DEAD_TIME * 4) e.removed = true;
    },
  },
};

export class EnemyBase extends Entity {
  /**
   * @param {number} x        merkez x
   * @param {number} groundY  ayak hizası
   * @param {object} cfg      { w, h, hp, speed, sprite, anims, gold:[min,max], healChance, ammoChance,
   *                            knockMult, launchMult, stunMult, aggroRange, launchable, superArmor, hpBar }
   * @param {object} aiStates alt sınıfın durumları
   */
  constructor(x, groundY, cfg, bank, aiStates, defaultState) {
    super(x - cfg.w / 2, groundY - cfg.h, cfg.w, cfg.h);
    this.cfg = cfg;
    this.bank = bank;
    this.type = cfg.type;
    this.team = 'enemy';
    this.comboable = true;
    // Zorluk: boss'lar (kendi barı olanlar, hpBar:false) ve sıradan düşmanlar ayrı çarpanla
    this.isBossClass = cfg.hpBar === false;
    this.bossTune = CONFIG.BOSS_TUNING[cfg.type] || null;   // F5: boss başına denge
    const hp = Math.round(cfg.hp * diff(this.isBossClass ? 'BOSS_HP' : 'ENEMY_HP') * (this.bossTune ? this.bossTune.hp : 1));
    this.maxHp = hp;
    this.hp = hp;
    this.navStep = null;         // çok basamaklı tırmanış planı { x0, x1, y, landX }
    this.navScan = 0;
    this.navWallTime = 0;
    this.facing = -1;
    this.defaultState = defaultState;
    this.spawnTime = cfg.spawnTime ?? 0.35;

    this.attack = null;
    this.extraSources = [];
    this.cooldown = rng.range(0.5, 1.1);
    this.telegraph = 0;          // >0 iken kafa üstünde "!" uyarısı
    this.stun = 0;
    this.airHits = 0;
    this.aggro = false;
    this.player = null;
    this.world = null;
    this.arena = null;
    this.clamped = 0;            // arena duvarına dayandı mı (-1/0/1)
    this.superArmor = !!cfg.superArmor;
    this.hpShow = 0;
    this.jumpCd = rng.range(0.6, 1.2);
    this.hasToken = false;
    this.slowTime = 0;           // Buz Kılıcı: kalan yavaşlama süresi (dondurma)
    this.slowMult = 1;

    this.anim = new Animator(cfg.anims);
    this.sm = new StateMachine(this, { ...BASE_STATES, ...aiStates }, 'spawn');
  }

  // ---------------- Yardımcılar ----------------

  get dx() {
    return this.player ? this.player.cx - this.cx : 0;
  }

  get dy() {
    return this.player ? this.player.cy - this.cy : 0;
  }

  get dist() {
    return Math.abs(this.dx);
  }

  face() {
    if (this.player && Math.abs(this.dx) > 2) this.facing = this.dx > 0 ? 1 : -1;
  }

  walkToward(dt, speed, accel = 700) {
    this.vx = approach(this.vx, Math.sign(this.dx) * speed, accel * dt);
  }

  walkAway(dt, speed, accel = 700) {
    this.vx = approach(this.vx, -Math.sign(this.dx) * speed, accel * dt);
  }

  brake(dt, decel = 800) {
    this.vx = approach(this.vx, 0, decel * dt);
  }

  /**
   * Dikey takip: oyuncu yukarıdaki bir platformda duruyorsa ona yetecek kadar zıplar,
   * aşağıdaysa tek yönlü zeminden iner. AI durumları her adım başında çağırır;
   * bir hareket başlattıysa true döner (o adımda başka karar verilmez).
   */
  navigate(dt) {
    if (this.jumpCd > 0) this.jumpCd -= dt;
    if (this.onGround && this.navAir) {
      // Basamağa indi: bir sonraki basamağa kısa beklemeyle zincirleme tırmanabilsin
      this.navAir = false;
      this.jumpCd = Math.min(this.jumpCd, 0.3);
    }
    // Hesaplanmış platform sıçrayışı sürerken AI yatay hızı bozmasın (iniş noktası tutturulsun)
    if (this.navAir && !this.onGround && this.alive) return true;
    const p = this.player;
    if (!p || !p.alive || !this.aggro || !this.onGround) return false;
    const nav = this.cfg.nav || {};
    if (nav.disabled) return false;

    const heightDiff = this.bottom - p.bottom;   // + : oyuncu daha yukarıda
    const horiz = Math.abs(p.cx - this.cx);

    // Oyuncu aşağıda: tek yönlü zeminden in
    if (heightDiff < -20 && (this.groundType === 'oneway' || this.groundType === 'platform') && horiz < 110) {
      this.dropTimer = 0.25;
      this.onGround = false;
      this.platform = null;
      this.y += 1;
      this.vy = 40;
      return true;
    }

    if (heightDiff <= 20 || !p.onGround) {
      this.navStep = null;
      return false;
    }
    const maxH = nav.maxHeight ?? 120;
    const range = nav.range ?? 72;

    // 1) Oyuncunun zeminine doğrudan zıplanabiliyorsa: yaklaş ve zıpla
    if (heightDiff + 10 <= maxH && horiz < range && this._clearAbove(p.cx, p.bottom)) {
      this.navStep = null;
      if (this.jumpCd > 0) {
        // Bekleme bitene kadar yerinde dur (oyuncunun altına yürüyüp kenardan düşmesin)
        this.vx = approach(this.vx, 0, 900 * dt);
        this.face();
        return true;
      }
      this._jumpTo(p.cx, p.bottom);
      return true;
    }

    // 2) Çok basamaklı tırmanış: oyuncuya yaklaştıran, ulaşılabilir bir ara zemin (basamak) bul,
    //    altına / kenarına yürü ve ona zıpla. Basamağa inince bir sonraki aranır.
    this.navScan -= dt;
    if (this.navScan <= 0 || (this.navStep && this.navStep.y >= this.bottom - 4)) {
      this.navScan = STEP_SCAN;
      this.navStep = this._findStep(maxH);
    }
    const s = this.navStep;
    if (!s) return false;
    const dxTo = s.landX - this.cx;
    if (Math.abs(dxTo) <= this._jumpReach(s.y) * 0.85) {
      if (this.jumpCd <= 0) {
        this._jumpTo(s.landX, s.y);
        this.navStep = null;
        this.navScan = 0;
        return true;
      }
      // Menzilde ama zıplama beklemesi sürüyor: kenardan düşmemek için yerinde bekle
      this.vx = approach(this.vx, 0, 900 * dt);
      this.facing = dxTo > 0 ? 1 : -1;
      if (this.anim.name !== 'idle') this.anim.play('idle');
      return true;
    }
    // Basamağa doğru yürü (duvara takılırsa yine de zıplamayı dene)
    this.vx = approach(this.vx, Math.sign(dxTo) * this.cfg.speed * 1.1, 900 * dt);
    this.facing = dxTo > 0 ? 1 : -1;
    if (this.anim.name !== 'walk') this.anim.play('walk');
    if (this.hitWall !== 0) {
      this.navWallTime += dt;
      if (this.navWallTime > 0.4 && this.jumpCd <= 0) {
        this.navWallTime = 0;
        this._jumpTo(s.landX, s.y);
        this.navStep = null;
      }
    } else {
      this.navWallTime = 0;
    }
    return true;
  }

  /** Bu yüksekliğe zıplarken yatayda kat edilebilecek en uzun mesafe (px). */
  _jumpReach(surfaceY) {
    const nav = this.cfg.nav || {};
    const h = Math.max(24, this.bottom - surfaceY + 14);
    const v = Math.min(Math.sqrt(2 * G * h), 560);
    const t = v / G + Math.sqrt((2 * 14) / G);
    return (nav.airSpeed ?? 120) * 1.25 * t;
  }

  /** (x, yüzeyY) noktasına balistik zıplama: tepe yüksekliği + iniş süresine göre yatay hız. */
  _jumpTo(tx, surfaceY) {
    const nav = this.cfg.nav || {};
    const h = Math.max(24, this.bottom - surfaceY + 14);
    const v = Math.min(Math.sqrt(2 * G * h), 560);
    const tUp = v / G;
    const tDown = Math.sqrt((2 * Math.max(4, h - (this.bottom - surfaceY))) / G);
    const air = nav.airSpeed ?? 120;
    this.vy = -v;
    this.vx = clamp((tx - this.cx) / (tUp + tDown), -air * 1.25, air * 1.25);
    this.onGround = false;
    this.platform = null;
    this.jumpCd = nav.cooldown ?? 1.1;
    this.navAir = true;   // iniş anına kadar AI yatay hızı bozmaz
    this.facing = tx >= this.cx ? 1 : -1;
    bus.emit('enemy:jump', { enemy: this, x: this.cx, y: this.bottom });
  }

  /** Hedef yüzeyin hemen üstü ile düşmanın kafası arasında katı tavan yok mu (oneway geçilir). */
  _clearAbove(tx, surfaceY) {
    const L = this.world.level;
    const col = Math.floor(this.cx / TS);
    const rTop = Math.floor((surfaceY - 2) / TS);
    const rHead = Math.floor((this.y - 1) / TS);
    for (let r = rHead; r > rTop; r--) {
      if (isSolid(L.get(col, r))) {
        // Kafa üstü kapalı: hedef başka sütundaysa yandan zıplanabilir
        return Math.abs(tx - this.cx) > TS * 1.5;
      }
    }
    return true;
  }

  /**
   * Ulaşılabilir ara basamak: düşmanın en az 20px, en çok maxH üstünde, üstünde 2 tile boşluk olan
   * zemin parçası (tek yönlü veya katı). Puan = oyuncuya yatay uzaklık + kalan yükseklik
   * + düşmana yatay uzaklık (yakın ve oyuncuya doğru olan basamak seçilir).
   */
  _findStep(maxH) {
    const L = this.world.level;
    const p = this.player;
    const minY = this.bottom - maxH;
    const maxY = this.bottom - 20;
    const c0 = Math.max(0, Math.floor((this.cx - STEP_SCAN_X) / TS));
    const c1 = Math.min(L.cols - 1, Math.floor((this.cx + STEP_SCAN_X) / TS));
    const a = this.arena;
    const ax0 = a && a.active ? a.bounds.x : -Infinity;
    const ax1 = a && a.active ? a.bounds.x + a.bounds.w : Infinity;
    let best = null;
    let bestScore = Infinity;
    for (let r = Math.max(1, Math.ceil(minY / TS)); r * TS <= maxY; r++) {
      let c = c0;
      while (c <= c1) {
        if (!this._standable(L, c, r)) {
          c++;
          continue;
        }
        // Aynı satırdaki bitişik basamak tile'larını tek parça say
        let e = c;
        while (e + 1 <= c1 && this._standable(L, e + 1, r)) e++;
        const x0 = Math.max(c * TS, ax0 + 8);
        const x1 = Math.min((e + 1) * TS, ax1 - 8);
        c = e + 1;
        if (x1 - x0 < 12) continue;
        const y = r * TS;
        // İniş noktası: düşmana en yakın nokta (kenarlardan 8px içeride) → platformlar arası
        // en kısa sıçrayış; puanlamada basamağın oyuncuya yakınlığı kullanılır
        let tx = clamp(this.cx, x0 + 8, x1 - 8);
        const oneway = L.get(Math.floor(tx / TS), r) === T.ONEWAY;
        // Katı basamağın altındaysa (kafa çarpar) kenarından zıplanmalı
        if (!oneway && this.cx > x0 - 4 && this.cx < x1 + 4) tx = this.cx - x0 < x1 - this.cx ? x0 + 8 : x1 - 8;
        const toPlayer = Math.abs(clamp(p.cx, x0, x1) - p.cx);
        const score = toPlayer + Math.max(0, y - p.bottom) * 1.5 + Math.abs(tx - this.cx) * 0.6;
        if (score < bestScore) {
          bestScore = score;
          best = { x0, x1, y, landX: tx };
        }
      }
    }
    return best;
  }

  /** (c, r) tile'ı üstünde durulabilir bir zemin mi (2 tile kafa boşluğu ile). */
  _standable(L, c, r) {
    const t = L.get(c, r);
    if (!(t === T.ONEWAY || isSolid(t))) return false;
    if (isSolid(L.get(c, r - 1)) || L.get(c, r - 1) === T.SPIKE || L.get(c, r - 1) === T.ACID) return false;
    return !isSolid(L.get(c, r - 2));
  }

  /** Oyuncu farklı bir kattaysa (yukarıda/aşağıda) yatay yaklaşma hedefi: altına git. */
  get onOtherLevel() {
    const p = this.player;
    return !!p && Math.abs(this.bottom - p.bottom) > 20;
  }

  startAttack(def) {
    this.attack = new AttackInstance(this, def, 'enemy');
    this.attack.box = null;
    return this.attack;
  }

  updateAttack(t) {
    if (!this.attack) return;
    const def = this.attack.def;
    this.attack.box = isActive(def, t) ? boxToWorld(this, def.box, !!def.centered) : null;
  }

  endAttack(cdMin, cdMax) {
    this.attack = null;
    // Zorluk: saldırılar arası bekleme kısaldı (uyarı süreleri aynı)
    const k = diff(this.isBossClass ? 'BOSS_COOLDOWN' : 'ENEMY_COOLDOWN') * (this.bossTune ? this.bossTune.cooldown : 1);
    this.cooldown = rng.range(cdMin, cdMax) * k;
    this.hasToken = false;
  }

  /**
   * Saldırı sırası: aynı anda en fazla MAX_ATTACKERS düşman saldırıya geçebilir.
   * Sıra doluysa düşman kısa süre bekler (kalabalıkta adil, okunabilir dövüş).
   */
  tryTakeToken() {
    if (this.cfg.noToken) return true;
    const list = this.world ? this.world.enemies : [];
    let busy = 0;
    for (const m of list) if (m !== this && m.alive && m.hasToken) busy++;
    if (busy >= diff('MAX_ATTACKERS')) {
      this.cooldown = rng.range(0.4, 0.8);
      return false;
    }
    this.hasToken = true;
    return true;
  }

  recover() {
    this.sm.change(this.defaultState);
  }

  /** CombatSystem kaynakları. */
  activeSources() {
    const out = [];
    if (this.attack && this.attack.box && this.alive) out.push(this.attack);
    for (const s of this.extraSources) if (s.alive && s.box) out.push(s);
    return out;
  }

  hitboxes() {
    return this.activeSources().map((s) => s.box);
  }

  // ---------------- Hasar ----------------

  canBeHit() {
    return this.alive && this.invuln <= 0 && !this.sm.is('spawn', 'dead', 'down');
  }

  /** Alt sınıflar fırlatılabilirliği koşula bağlayabilir (ör. kalkan kırılınca). */
  canLaunch() {
    return this.cfg.launchable !== false;
  }

  receiveHit(hit) {
    if (!this.canBeHit()) return false;
    this.hp = Math.max(0, this.hp - hit.damage);
    this.flashTimer = 0.09;
    this.hpShow = 2.5;
    this.aggro = true;
    bus.emit('enemy:hit', { enemy: this, hit });

    if (this.hp <= 0) {
      this.die(hit);
      return true;
    }
    if (this.superArmor) return true;

    this.attack = null;
    this.telegraph = 0;
    this.hasToken = false;
    // Vurulan düşman hemen karşı saldırıya geçmesin
    this.cooldown = Math.max(this.cooldown, 0.6);
    const airborne = !this.onGround || this.sm.is('air');
    if ((hit.launcher || airborne) && this.canLaunch()) {
      // Juggle: havadaki her ek vuruş kaldırmayı azaltır (sonsuz kombo olmasın)
      const decay = Math.max(0.45, 1 - this.airHits * 0.14);
      const lift = hit.knockY > 0 ? hit.knockY * (this.cfg.launchMult ?? 1) : 170;
      this.vy = -Math.max(140, lift) * decay;
      this.vx = hit.knockX * 0.5 * (this.cfg.knockMult ?? 1);
      this.onGround = false;
      this.platform = null;
      this.airHits++;
      this.sm.change('air');
    } else {
      this.vx = hit.knockX * (this.cfg.knockMult ?? 1);
      if (hit.heavy && hit.knockY > 100 && this.canLaunch()) {
        this.vy = -hit.knockY * 0.45;
        this.onGround = false;
      }
      this.stun = hit.stun * (this.cfg.stunMult ?? 1);
      this.sm.change('hurt');
    }
    return true;
  }

  die(hit) {
    this.alive = false;
    this.hasToken = false;
    this.attack = null;
    this.extraSources.length = 0;
    this.telegraph = 0;
    const dir = hit ? Math.sign(hit.knockX) || hit.dir || 1 : -this.facing;
    this.vx = dir * 120;
    this.vy = -220;
    this.onGround = false;
    this.platform = null;
    this.sm.change('dead');
    bus.emit('enemy:dead', { enemy: this, x: this.cx, y: this.cy, loot: this.rollLoot(), type: this.type });
  }

  rollLoot() {
    const c = this.cfg;
    const out = [{ type: 'coin', count: rng.int(c.gold[0], c.gold[1]) }];
    // Zorluk: sıradan düşmanlardan can düşme ihtimali azaldı (boss'lar garanti verir)
    const heal = (c.healChance ?? 0.15) * (this.isBossClass ? 1 : diff('HEAL_DROP'));
    if (rng.chance(heal)) out.push({ type: rng.chance(0.75) ? 'apple' : 'chicken', count: 1 });
    if (rng.chance(c.ammoChance ?? 0.1)) {
      const ammoType = rng.chance(0.14) ? 'ammo_plasma' : rng.pick(['ammo_knife', 'ammo_shuriken', 'ammo_pistol']);
      out.push({ type: ammoType, count: 1 });
    }
    return out;
  }

  /** Alt sınıfın bitmemiş mermi / bomba efekti var mı. */
  hasPendingFx() {
    return false;
  }

  // ---------------- Güncelleme ----------------

  /**
   * @param {number} dt
   * @param {object} world  { player, physics, level, projectiles, spawnEnemy, enemies }
   */
  /**
   * Güvenlik: gövde katı tile'ın içinde kaldıysa (dışarıdan itme, ışınlama vb.) en yakın boş yere çıkarır:
   * önce yukarı (en çok 4 tile), sonra yanlara (en çok 3 tile). Boş yer yoksa dokunmaz.
   */
  _unstuck(physics) {
    if (!physics || !physics.rectHitsSolid(this.x, this.y, this.w, this.h)) return;
    const TSZ = CONFIG.PHYSICS.TILE;
    const footRow = Math.floor((this.y + this.h - 0.01) / TSZ);
    for (let k = 0; k <= 4; k++) {
      const ny = (footRow - k) * TSZ - this.h - 0.01;
      if (!physics.rectHitsSolid(this.x, ny, this.w, this.h)) {
        this.y = ny;
        if (this.vy > 0) this.vy = 0;
        return;
      }
    }
    for (let k = 1; k <= 3; k++) {
      for (const s of [-1, 1]) {
        const nx = this.x + s * k * TSZ;
        if (!physics.rectHitsSolid(nx, this.y, this.w, this.h)) {
          this.x = nx;
          return;
        }
      }
    }
  }

  update(dt, world) {
    this.world = world;
    this.player = world.player;
    // Yavaşlatma (Buz Kılıcı): bu düşmanın zamanı yavaş akar (hareket, bekleme ve uyarı süreleri dahil)
    if (this.slowTime > 0) {
      this.slowTime = Math.max(0, this.slowTime - dt);
      dt *= this.slowMult;
    }
    this.savePrev();
    this.tickTimers(dt);
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.telegraph > 0) this.telegraph = Math.max(0, this.telegraph - dt);
    if (this.hpShow > 0) this.hpShow -= dt;

    if (!this.aggro && this.player && this.player.alive) {
      const range = this.cfg.aggroRange ?? 200;
      if (this.dist < range && Math.abs(this.dy) < 90) this.aggro = true;
    }
    // Oyuncu ölünce saldırgan durumlar sakinleşir
    if (this.player && !this.player.alive) this.aggro = false;

    this.sm.update(dt);
    // Saldırı uyarısı başladı: görsel "!" ile birlikte sesli ipucu (SFX dinler)
    const tg = this.telegraph > 0 && this.alive;
    if (tg && !this._tgWas) bus.emit('enemy:telegraph', { enemy: this, x: this.cx, y: this.y, type: this.type });
    this._tgWas = tg;
    // Güvenlik: AI varsayılan/tepki durumuna döndüyse saldırı sırasını bırak
    if (this.hasToken && this.sm.is(this.defaultState, 'hurt', 'air', 'down', 'dead')) this.hasToken = false;

    if (!this.noGravity) {
      this.inLowGrav = !!(this.alive && world.hazards && world.hazards.inLowGravity && world.hazards.inLowGravity(this));
      this.applyGravity(dt);
    } else {
      this.inLowGrav = false;
    }
    let carry = this.platform && this.onGround ? this.platform.dx : 0;
    // Paket B: yürüyen bant düşmanları da taşır
    if (world.hazards && world.hazards.pushDx) carry += world.hazards.pushDx(this, dt, false);
    if (this.platform && this.onGround) this.y += this.platform.dy;
    world.physics.move(this, dt, world.level.platforms, carry);
    if (!this.noGravity) this._unstuck(world.physics);

    // Saldırı kutusu hareketten sonra güncel konuma oturur
    if (this.attack && this.attack.box) {
      const def = this.attack.def;
      this.attack.box = boxToWorld(this, def.box, !!def.centered);
    }

    // F3 (S9) ortam KO'su: asit / lav / diken / ezici / çukur düşmanı anında bitirir (+bonus)
    if (this.alive && !this.isBoss && !this.cfg.isBoss && world.hazards && world.hazards.checkEnv) {
      const hz = world.hazards.checkEnv(this);
      const t = hz && hz.type;
      if (t === 'pit' || t === 'crush' || (!this.noGravity && (t === 'acid' || t === 'spike'))) {
        bus.emit('enemy:envko', { enemy: this, kind: t, x: this.cx, y: this.cy });
        this.die(null);
      }
    }
    if (this.y > world.level.pixelH + 40) {
      if (this.alive) {
        bus.emit('enemy:envko', { enemy: this, kind: 'pit', x: this.cx, y: world.level.pixelH });
        this.die(null);
      }
      this.removed = true;
    }
    this.anim.update(dt);
  }

  /** Yavaşlatma uygular (boss sınıfı etkilenmez). Daha güçlü / uzun etki kısasının yerini alır. */
  applySlow(time, mult) {
    if (this.isBossClass || this.cfg.isBoss || !this.alive || !(time > 0)) return false;
    this.slowMult = this.slowTime > 0 ? Math.min(this.slowMult, mult) : mult;
    this.slowTime = Math.max(this.slowTime, time);
    return true;
  }

  /** Sprite önekini döndürür (boss faza göre değiştirir). */
  spritePrefix() {
    return this.cfg.sprite;
  }

  // ---------------- Çizim ----------------

  render(r, alpha) {
    if (this.corpseGone) return;
    if (this.sm.is('dead') && this.sm.time > DEAD_TIME * 0.5 && Math.floor(this.sm.time * 20) % 2 === 0) return;
    if (this.invuln > 0 && this.sm.is('spawn') && Math.floor(this.invuln * 20) % 2 === 0) return;
    const key = `${this.spritePrefix()}_${this.anim.frame}`;
    const spr = this.bank.get(key);
    const flip = this.facing < 0;
    const img = spr.get(flip, this.flashTimer > 0);
    const ix = this.ix(alpha);
    const iy = this.iy(alpha);
    const x = ix + this.w / 2 - (flip ? spr.w - spr.ox : spr.ox);
    const y = iy + this.h - (spr.oy + 1);
    r.sprite(img, x, y);

    // Donma: buz mavisi yarı saydam kaplama + kristal çerçeve
    if (this.slowTime > 0 && this.alive) {
      r.setAlpha(0.3);
      r.rect(ix, iy, this.w, this.h, PAL.ice);
      r.setAlpha(1);
      r.strokeRect(ix - 1, iy - 1, this.w + 2, this.h + 2, PAL.iceLight);
      if (Math.floor(this.slowTime * 8) % 2 === 0) r.pixel(ix + this.w - 1, iy + 2, PAL.white);
    }

    this.renderExtra(r, alpha, ix, iy);

    // Saldırı uyarısı: kafa üstünde yanıp sönen "!"
    if (this.telegraph > 0 && this.alive) {
      const blink = Math.floor(this.telegraph * 16) % 2 === 0;
      const tx = ix + this.w / 2;
      const ty = iy - 10;
      r.rect(tx - 2, ty - 1, 5, 9, PAL.outline);
      r.rect(tx - 1, ty, 3, 5, blink ? PAL.yellow : PAL.bandana);
      r.rect(tx - 1, ty + 6, 3, 1, blink ? PAL.yellow : PAL.bandana);
    }

    // Küçük can çubuğu (vurulduktan sonra kısa süre)
    if (this.cfg.hpBar !== false && this.hpShow > 0 && this.alive) {
      const w = Math.max(16, this.w + 6);
      const bx = Math.round(ix + this.w / 2 - w / 2);
      const by = Math.round(iy - 6);
      r.rect(bx - 1, by - 1, w + 2, 4, PAL.outline);
      r.rect(bx, by, w, 2, PAL.stoneDeep);
      r.rect(bx, by, Math.round((this.hp / this.maxHp) * w), 2, this.hp > this.maxHp * 0.35 ? PAL.yellow : PAL.bandana);
    }
  }

  /** Alt sınıf ek çizimleri (namlu parlaması, kalkan kıvılcımı vb.). */
  renderExtra() {}

  debugLine() {
    return `${this.type} ${this.sm.current} HP${this.hp}`;
  }
}

/** Kısa ad → tam sprite karesi anim tanımları üretir (önek render'da eklenir). */
export function makeAnims(extra = {}) {
  return {
    idle: { frames: ['idle0', 'idle1'], fps: 3, loop: true },
    walk: { frames: ['walk0', 'walk1', 'walk2', 'walk3'], fps: 8, loop: true },
    windup: { frames: ['windup'], fps: 1, loop: true },
    attack: { frames: ['attack'], fps: 1, loop: true },
    hurt: { frames: ['hurt'], fps: 1, loop: true },
    air: { frames: ['air'], fps: 1, loop: true },
    down: { frames: ['down'], fps: 1, loop: true },
    ...extra,
  };
}
