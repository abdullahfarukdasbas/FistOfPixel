// Oynanış sahnesi (FAZ 4): Level.load ile 'village' / 'castle' / 'test' bölümlerini oynatır.
// FAZ 1B–3 sistemlerinin tamamı (paralaks, tile haritası, platformlar, dövüş, loot,
// düşman yapay zekası, kilitli arenalar, boss) + FAZ 4 eklemeleri:
//   - Tema: Parallax ve TileRenderer bölüm temasına (village / castle / day) göre çizer
//   - Ezici tavan tuzakları, çatlak (kırılabilir) duvarlar, sahte gizli duvarlar
//   - Dükkan NPC'si: yaklaşıp W/↑ → ShopMenu (oyun duraklar)
//   - Çıkış kapısı: W/↑ → Bölüm Tamamlandı → geçiş dükkanı → sonraki bölüm
//     (altın, yükseltmeler ve cephane taşınır)
//   - Boss yenilince Zafer ekranı
// Debug (F3): FPS/durum paneli, gövde/hurtbox/hitbox, tehlike kutuları, platform yolları,
// gizli alanlar, loot kutuları, arena tetik/sınırları ve kamera ölü bölgesi.

import { CONFIG } from '../config.js';
import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { diff, setNightmare } from '../core/Difficulty.js';
import { sprites } from '../gfx/SpriteFactory.js';
import { PAL, MELEE_PAL, ENV_PAL, MINIBOSS_PAL, ENEMY_PAL } from '../gfx/Palette.js';
import { meleePieceColors } from '../gfx/PropArt.js';
import { meleeStats } from '../combat/MeleeWeapons.js';
import { EnvProps } from '../world/EnvProps.js';
import { Camera } from '../gfx/Camera.js';
import { Parallax } from '../gfx/Parallax.js';
import { TileRenderer } from '../gfx/TileRenderer.js';
import { Level } from '../world/Level.js';
import { Physics } from '../world/Physics.js';
import { Hazards } from '../world/Hazards.js';
import { Arena } from '../world/Arena.js';
import { ChallengeTracker } from '../world/Challenges.js';
import { Player } from '../entities/Player.js';
import { Breakable, BREAKABLE_DEFS } from '../entities/Breakable.js';
import { BreakableWall } from '../entities/BreakableWall.js';
import { TrainingDummy } from '../entities/TrainingDummy.js';
import { ProjectileManager } from '../entities/Projectile.js';
import { Pickups } from '../entities/Pickup.js';
import { Thug } from '../entities/enemies/Thug.js';
import { Gunner } from '../entities/enemies/Gunner.js';
import { Brute } from '../entities/enemies/Brute.js';
import { Ninja } from '../entities/enemies/Ninja.js';
import { Boss } from '../entities/enemies/Boss.js';
import { Champion } from '../entities/enemies/Champion.js';
import { CyberEmperor } from '../entities/enemies/CyberEmperor.js';
import { Bomber } from '../entities/enemies/Bomber.js';
import { Drone } from '../entities/enemies/Drone.js';
import { Shieldbearer } from '../entities/enemies/Shieldbearer.js';
import { Volatile } from '../entities/enemies/Volatile.js';
import { Hooker } from '../entities/enemies/Hooker.js';
import { Medic } from '../entities/enemies/Medic.js';
import { SnowCart } from '../entities/enemies/SnowCart.js';
import { CraneBot } from '../entities/enemies/CraneBot.js';
import { Foreman } from '../entities/enemies/Foreman.js';
import { ensureEnemyVariant } from '../gfx/sprites/enemySprites.js';
import { ShadowAssassin, ShadowClone, ShadowStrike } from '../entities/enemies/ShadowAssassin.js';
import { OmegaCore } from '../entities/enemies/OmegaCore.js';
import { levelInfo, levelNumber, MAX_LEVELS, isBonus } from '../world/LevelList.js';
import { CombatSystem } from '../combat/CombatSystem.js';
import { ComboTracker } from '../combat/ComboTracker.js';
import { WEAPON_DEFS } from '../combat/Weapons.js';
import { HitStop } from '../fx/HitStop.js';
import { Particles } from '../fx/Particles.js';
import { DamageNumbers } from '../fx/DamageNumbers.js';
import { aabbOverlap } from '../core/MathUtil.js';
import { HUD } from '../ui/HUD.js';
import { hasStory } from '../story/Story.js';
import { bossLines } from '../story/BossLines.js';
import { BossDialogue, DIALOGUE_KEYS } from '../ui/BossDialogue.js';
import { LevelFeatures } from '../world/LevelFeatures.js';
import { PixelFont } from '../ui/PixelFont.js';
import { POWER_COLORS, powerPickupType, randomPower, rollPowerDrop } from '../world/PowerUps.js';
import { t } from '../core/i18n.js';

const TS = CONFIG.PHYSICS.TILE;
const CB = CONFIG.COMBAT;
const SC = CONFIG.SCORE;

const ENEMY_TYPES = {
  thug: Thug, gunner: Gunner, brute: Brute, ninja: Ninja,
  bomber: Bomber, drone: Drone,
  shieldbearer: Shieldbearer, volatile: Volatile, hooker: Hooker, medic: Medic,
  snowcart: SnowCart, cranebot: CraneBot, foreman: Foreman,
  boss: Boss, champion: Champion, emperor: CyberEmperor,
  shadow: ShadowAssassin, shadow_clone: ShadowClone, shadow_strike: ShadowStrike,
  omega: OmegaCore,
};
/** Büyük gövdeli bölüm sonu boss'ları (itme ayrımı dışı, en arkada çizilir, doğuşta korumasız). */
const BIG_BOSS = new Set(['boss', 'emperor', 'omega']);
// Güç düşürme şansı yüksek iri düşmanlar
const BIG_DROPPERS = new Set(['brute', 'shieldbearer', 'volatile', 'hooker', 'bomber', 'medic']);
const LAVA_THEMES = new Set(['factory', 'imperial_citadel', 'volcano', 'omega_reactor']);
const SHOP_RANGE = 26;       // dükkan merkezine yatay etkileşim mesafesi
const COIN_WAIT = 1.5;      // boss sonrasi altin toplama icin diyalog bekleme ust siniri (sn)
const VICTORY_DELAY = 3.2;   // boss ölümünden zafer ekranına
// F5 kapıdan çıkış: 0-0,3 sn kapıya yürü · 0,3-0,8 sn kapı aralığında sol · 0,8 kapı kapanır · 1,4 tamamlandı ekranı
const EXIT_TIME = 1.4;
const EXIT_FADE_START = 0.3;
const EXIT_FADE_END = 0.8;

export class LevelScene extends Scene {
  /**
   * @param {object} [params]
   * @param {'village'|'castle'|'test'} [params.level]
   * @param {object} [params.carry]  Player.exportProgress() — bölümler arası taşınan durum
   */
  enter(params = {}) {
    const g = this.game;
    this.levelId = params.level || 'village';
    this.startCarry = params.carry ? JSON.parse(JSON.stringify(params.carry)) : null;
    // Özellik 10: Kâbus katmanı yalnız kampanya bölümlerinde (Hayatta Kalma / Boss Rush / bonus hariç); düşmanlar kurulmadan ÖNCE açılır
    this.nightmare = !!g.nightmareRun && this._isCampaign() && !isBonus(this.levelId) && this.levelId !== 'test';
    setNightmare(this.nightmare);
    this.bonusAnnounced = [];    // bu koşuda açılan bonus bölümler (Bölüm Tamamlandı bildirimi)
    this.level = this._loadLevel(params);
    this.physics = new Physics(this.level);
    this.hazards = new Hazards(this.level);
    this.tiles = new TileRenderer(this.level, sprites);
    this.parallax = new Parallax(CONFIG.VIEW_W, CONFIG.VIEW_H, {
      seed: levelInfo(this.levelId) ? levelInfo(this.levelId).seed : 7,
      groundY: this.level.groundY,
      theme: this.level.theme,
      camRef: this.level.parallaxRef || 0,
    });

    const s = this.level.spawn;
    const initChar = params.character || (this.startCarry && this.startCarry.character) || g.save.selectedCharacter;
    this.player = new Player(s.x, s.y, sprites, initChar);
    this.player.importProgress(this.startCarry);
    this.player.useCostumes(g.save);   // seçili kostüm (kampanya, Hayatta Kalma, Boss Rush)
    this._refreshSkills();
    this.modeBoss = null;

    this.camera = new Camera();
    this.camera.setBounds(0, 0, this.level.pixelW, this.level.pixelH);
    this.camera.follow(this.player);
    this.camera.snap();

    // Dövüş ve efekt sistemleri
    this.combat = new CombatSystem();
    this.combo = new ComboTracker();
    // Oyuncu: kombo çarpanı · düşman/boss: zorluk çarpanı (CONFIG.DIFFICULTY.ENEMY_DAMAGE)
    const PW = CONFIG.POWERUPS;
    this.combat.damageModifier = (src, tgt) => {
      if (src.team === 'player') return this.combo.multiplier * (this.player.hasPower('rage') ? PW.RAGE_DAMAGE : 1);
      // DEMIR DERI: oyuncuya gelen tüm dövüş hasarı yarıya iner
      const iron = tgt && tgt.team === 'player' && this.player.hasPower('iron') ? PW.IRON_TAKEN : 1;
      return iron * this._baseDamageMod(src, tgt);
    };
    this._baseDamageMod = (src, tgt) => {
      // Ortam öğeleri (varil patlaması, avize, elektrik): oyuncuya giden hasar zorluk çarpanından geçer; düşmana tam değer
      if (src.team === 'env') return tgt && tgt.team === 'player' ? diff('ENEMY_DAMAGE') * (src.playerScale ?? 1) : 1;
      if (src.team !== 'enemy') return 1;
      // F5: boss başına hasar çarpanı (mermi / ışın kaynağı sahibine bakılır)
      const who = src.owner || src;
      const tune = who && who.bossTune;
      return diff('ENEMY_DAMAGE') * (tune ? tune.damage : 1);
    };
    this.hitStop = new HitStop(g);
    this.particles = new Particles(sprites, this.physics);
    this.numbers = new DamageNumbers(sprites);
    this.projectiles = new ProjectileManager(sprites);
    this.pickups = new Pickups(sprites);

    // Varlıklar
    this.breakables = [];
    this.dummies = [];
    this.enemies = [];
    for (const o of this.level.objects) {
      if (o.type === 'dummy') this.dummies.push(new TrainingDummy(o.x, o.y, sprites));
      else if (o.type.startsWith('pickup:')) {
        const p = this.pickups.spawn(o.type.slice(7), o.x, o.y - 6, 0);
        p.vx = 0;
        p.vy = 0;
        p.life = Infinity;  // haritaya yerleştirilmiş eşya kaybolmaz
        if (o.hover) p.hover = true;
      } else this.breakables.push(new Breakable(o.type, o.x - BREAKABLE_DEFS[o.type].w / 2, o.y, sprites));
    }
    this.walls = this.level.walls.map((d) => new BreakableWall(d, this.level));
    this.arenas = this.level.arenas.map((d) => new Arena(d));
    // F1: hedefler, şalter/kapılar, Piksel Kristalleri, kovalamaca
    this.features = new LevelFeatures(this);
    // Yerden alınan yakın dövüş silahları + etkileşimli ortam öğeleri (varil, avize, elektrikli su); yalnız kampanya bölümlerine yerleşir
    this.env = new EnvProps(this);
    if (this._isCampaign()) this.env.applyPlacements(this.levelId);

    this.world = {
      env: this.env,
      input: g.input,
      physics: this.physics,
      level: this.level,
      hazards: this.hazards,
      projectiles: this.projectiles,
      player: this.player,
      enemies: this.enemies,
      spawnEnemy: (type, x, y, opts) => this.spawnEnemy(type, x, y, opts),
    };

    this.banner = null;
    this.goalReached = false;
    this.deathTimer = 0;
    this.gameOverShown = false;
    this.hurtFlash = 0;
    this.whiteFlash = 0;
    this.hudFlash = { gold: 0, ammo: 0 };
    this.toast = null;
    this.toastQueue = [];
    this.bossBarAlpha = 0;

    // FAZ 4 durumları
    this.nearShop = null;
    this.nearExit = false;
    this.leaving = false;        // çıkış kapısı / zafer sekansı: dünya donar
    this.exitByDoor = false;     // F5: kapıdan çıkış sekansı
    this.exitHidden = false;
    this.leaveTimer = 0;
    this.doorOpen = false;
    this.victoryTimer = 0;
    this.victoryShown = false;
    this.bossDown = false;
    this.dialogue = null;        // boss sonrası konuşma kutusu (açıkken dünya donar)
    this.dialogueQueue = null;   // ölüm animasyonu bitince açılacak diyalog { type, arena, t }
    this.stats = {
      time: 0,
      kills: 0,
      goldStart: this.player.gold,
      goldCollected: 0,        // yalnızca toplanan altın (dükkan harcaması düşülmez)
      secrets: 0,
      secretsTotal: this.level.secrets.filter((s) => !s.silent).length,
      bestCombo: 0,
    };

    // Skor (FAZ 5): bölüm girişindeki koşu skoru ile başlar; ölünce bu değere döner
    this.score = this.startCarry && Number.isFinite(this.startCarry.score) ? this.startCarry.score : 0;
    this.hud = new HUD(this);

    // Ses: bölüm müziği (aynı parça çalıyorsa kesilmez), uzak efektler için dinleyici
    g.music.play(this._initialMusic());
    g.audio.duckMusic(false);
    g.sfx.listener = () => ({ x: this.player.cx, y: this.player.cy });

    // Kayıt: kampanya bölümlerinde giriş kontrol noktasıdır (DEVAM ET buradan açılır); Kâbus normal kaydı etkilemez
    if (this._persists()) {
      g.checkpoint(this.levelId, { ...this.player.exportProgress(), score: this.score });
    }

    // Özellik 7: bölüm meydan okumaları (yalnız normal kampanya + bonus; olayları bölüm boyunca sayar)
    this.challenges = this._persists()
      ? new ChallengeTracker(this.levelId, this, { combo: () => this.combo.best, time: () => this.stats.time })
      : null;
    this._bindEvents();
    if (this.level.title) this._showBanner(this.level.title, 2.8);
    // F3: bölüme özel betik (unutulmaz anlar)
    this.script = this.level.script || null;
    if (this.script && this.script.init) this.script.init(this);
    this._onModeEnter(params);
  }

  _isCampaign() {
    return true;
  }

  /** Normal kampanya kaydına (kontrol noktası, kristal, yıldız, görev) yazılır mı: kampanya veya bonus, Kâbus değil. */
  _persists() {
    return this._isCampaign() && !this.nightmare;
  }

  /** Bonus bölüm mü (kampanya sırası dışı). */
  _isBonus() {
    return !!(this.level && this.level.bonus);
  }

  /** Bir bonus bölüm bu koşuda açıldı: bildirim bandı + Bölüm Tamamlandı notu. */
  announceBonus(id) {
    if (this.bonusAnnounced.includes(id)) return;
    this.bonusAnnounced.push(id);
    this._showBanner(t('BONUS BOLUM ACILDI!'), 2.8);
    bus.emit('bonus:unlocked', { id });
  }

  _loadLevel() {
    return Level.load(this.levelId);
  }

  _initialMusic() {
    return levelInfo(this.levelId) ? levelInfo(this.levelId).music : 'village';
  }

  _onModeEnter() {}

  _updateMode() {}

  _drawModeHud() {}

  exit() {
    setNightmare(false);
    if (this.game.sfx.listener) this.game.sfx.listener = null;
  }

  // ---------------- Yetenek Ağacı ----------------

  /** Oyuncunun açık yeteneklerini kayıttan yükler (giriş ve duraklat → Yetenek Ağacı dönüşü). */
  _refreshSkills() {
    this.player.setSkills(this.game.save.skillNodes(this.player.characterId));
  }

  levelClearXp() {
    return CONFIG.SKILLS.LEVEL_CLEAR_XP;
  }

  /** Aktif karaktere kalıcı XP verir; seviye atlanırsa bildirir. */
  _gainXp(amount) {
    const ch = this.player.characterId;
    const gained = this.game.save.addXp(ch, amount);
    if (gained > 0) {
      const lvl = this.game.save.skillState(ch).level;
      const msg = t('SEVIYE {l}! +{g} YETENEK PUANI', { l: lvl, g: gained });
      if (this.banner) this._showToast(msg);
      else this._showBanner(msg, 2.4);
      bus.emit('skill:levelup', { character: ch, level: lvl, x: this.player.cx, y: this.player.cy });
    }
    return gained;
  }

  /** Mevcut koşu skoru ve kombo rekorlarını kayda işler. */
  submitScore() {
    const best = Math.max(this.stats.bestCombo, this.combo.best, ...this.game.runStats.levels.map((l) => l.bestCombo || 0));
    return this.game.save.submit(this.score, best);
  }

  /** Koşu toplamları (Game Over ekranı): önceki bölümler + bu bölüm. */
  _runTotals() {
    const L = this.game.runStats.levels;
    return {
      score: this.score,
      bestCombo: Math.max(this.stats.bestCombo, this.combo.best, ...L.map((l) => l.bestCombo || 0)),
      gold: L.reduce((a, l) => a + (l.gold || 0), 0) + this.stats.goldCollected,
      time: L.reduce((a, l) => a + (l.time || 0), 0) + this.stats.time,
    };
  }

  /** Düşman üretici (arena dalgaları ve boss çağırmaları kullanır). */
  spawnEnemy(type, x, groundY, opts = {}) {
    const Cls = ENEMY_TYPES[type];
    if (!Cls) return null;
    const e = new Cls(x, groundY, sprites);
    // Bölgesel görünüm varyantı (yalnız renk/aksesuar): ör. 'thug@glacier'; yoksa özgün sprite
    const variant = ensureEnemyVariant(sprites, type, this.levelId);
    if (variant) e.cfg.sprite = variant;
    e.facing = this.player.cx < x ? -1 : 1;
    e.invuln = BIG_BOSS.has(type) ? 0 : 0.35;
    // Arena girişi katı tile'ın içinde (ör. tavanı alçak arenada 'drop') doğduysa AŞAĞI, en yakın boş yere indir.
    // (Yoksa EnemyBase._unstuck onu yukarı, tavanın üstündeki ulaşılamaz yere iter ve dalga hiç bitmez.)
    if (opts.arena && this.physics.rectHitsSolid(e.x, e.y, e.w, e.h)) {
      const TSZ = CONFIG.PHYSICS.TILE;
      for (let k = 1; k <= 10; k++) {
        if (!this.physics.rectHitsSolid(e.x, e.y + k * TSZ, e.w, e.h)) { e.y += k * TSZ; e.prevY = e.y; break; }
      }
    }
    this.enemies.push(e);
    if (opts.arena) opts.arena.register(e);
    this.particles.dust(x, groundY, 3, 6);
    return e;
  }

  /** Bölümü giriş anındaki durumla yeniden başlat (Game Over / duraklat menüsü). */
  restart() {
    this.game.restartLevel(this.levelId, this.startCarry);
  }

  _bindEvents() {
    const cam = this.camera;
    const P = CONFIG.PLAYER;

    // ---------------- Oyuncu ----------------
    bus.on('player:hurt', (e) => {
      this.stats.hurt = (this.stats.hurt || 0) + 1;   // S10: hasarsız yıldızı
      cam.addTrauma(e.pit ? 0.35 : 0.45);
      this.hurtFlash = 0.12;
      this.hitStop.heavy();
      this.combo.break();
    }, this);
    bus.on('player:respawn', () => cam.snap(), this);
    bus.on('player:dead', () => {
      this.deathTimer = 1.2;
      cam.addTrauma(0.6);
      this.game.music.stop(0.8);
    }, this);
    bus.on('player:land', (e) => {
      if (e.vy > P.HARD_LAND_VY + 60) cam.addTrauma(0.12);
      if (e.vy > 160) this.particles.landDust(e.x, e.y, Math.min(1.5, e.vy / 300));
    }, this);
    bus.on('player:jump', (e) => {
      if (e.double) this.particles.ring(e.x, e.y, 2, 70, PAL.white, 0.2);
      else this.particles.dust(e.x, e.y, 2, 3);
    }, this);
    bus.on('player:step', (e) => this.particles.dust(e.x, e.y, 1, 1, e.dir), this);
    bus.on('player:airdash', (e) => {
      this.particles.ring(e.x, e.y, 3, 95, PAL.kiraTrim, 0.2);
    }, this);
    bus.on('player:slam', (e) => {
      this.particles.slam(e.x, e.y);
      if (e.titan) {
        this.particles.ring(e.x, e.y - 4, 4, 155, PAL.titanOrange, 0.28);
        this.particles.landDust(e.x - 34, e.y, 1.3);
        this.particles.landDust(e.x + 34, e.y, 1.3);
        cam.addTrauma(0.62);
      } else {
        cam.addTrauma(CB.SHAKE_SLAM);
      }
      this.hitStop.heavy();
    }, this);
    bus.on('player:shoot', (e) => {
      if (e.weapon === 'pistol' || e.weapon === 'plasma') {
        this.particles.muzzle(e.x + e.facing * 6, e.y, e.facing < 0);
        cam.addTrauma(e.weapon === 'plasma' ? 0.18 : 0.12, e.facing);
      }
    }, this);
    bus.on('plasma:explode', (e) => {
      this.particles.explosion(e.x, e.y, false);
      this.particles.ring(e.x, e.y, 3, 120, '#2ce8f5', 0.24);
      cam.addTrauma(0.32);
    }, this);
    bus.on('player:crushed', (e) => {
      this.particles.hitSpark(e.x, e.y, 1, true);
      cam.addTrauma(0.5);
    }, this);
    bus.on('weapon:swap', (e) => {
      this._showToast(`${t(WEAPON_DEFS[e.id].label)} x${e.ammo}`);
      this.hudFlash.ammo = 0.3;
    }, this);
    bus.on('weapon:empty', () => this._showToast(t('CEPHANE YOK!')), this);

    // ---------------- Dövüş ----------------
    bus.on('combat:hit', (hit) => {
      const onPlayer = hit.target === this.player;
      this.particles.hitSpark(hit.x, hit.y, hit.dir, hit.heavy);
      if (hit.target.team !== 'prop') {
        this.numbers.spawn(hit.x, hit.y - 6, hit.damage, { heavy: hit.heavy && !onPlayer, crit: hit.crit || onPlayer });
      }
      this.hitStop.fromHit(hit);
      cam.addTrauma(hit.target.team === 'prop' ? 0.08 : hit.shake ?? CB.SHAKE_LIGHT, hit.dir);
      if (hit.source.team === 'player' && hit.target.comboable) {
        this.combo.hit(hit.damage);
        if (!hit.source.isUlti) this.player.addRage(hit.damage * CONFIG.SKILLS.RAGE_PER_DMG);
      }
    }, this);

    // ---------------- Yetenek Ağacı: özel vuruşlar ve ULTI ----------------
    const ULTI_NAMES = { rook: t('PIKSEL FIRTINASI!'), kira: t('GOLGE DANSI!'), titan: t('DEPREM!') };
    const ULTI_COLORS = { rook: PAL.bandana, kira: PAL.kiraTrim, titan: PAL.titanOrange };
    bus.on('player:dashpunch', (e) => {
      this.particles.dust(e.x, e.y, 4, 8, -e.facing);
      cam.addTrauma(0.12, e.facing);
    }, this);
    bus.on('player:ultimate', (e) => {
      this._showBanner(ULTI_NAMES[e.character] || t('ULTI!'), 1.4);
      this.whiteFlash = 0.18;
      cam.addTrauma(0.35);
      this.particles.ring(e.x, e.y, 4, 140, ULTI_COLORS[e.character] || PAL.gold, 0.3);
      this.particles.ring(e.x, e.y, 3, 80, PAL.white, 0.22);
    }, this);
    bus.on('player:ultiFinal', (e) => {
      this.particles.ring(e.x, e.y, 4, 150, PAL.gold, 0.3);
      cam.addTrauma(0.6);
    }, this);
    bus.on('player:shadowStrike', (e) => {
      this.particles.ring(e.x, e.y, 3, 90, PAL.kiraTrim, 0.22);
      this.particles.hitSpark(e.x, e.y, e.dir || 1, true);
      cam.addTrauma(0.22, e.dir || 1);
    }, this);
    bus.on('player:quake', (e) => {
      this.whiteFlash = 0.22;
      cam.addTrauma(1);
      this.hitStop.heavy();
      this.particles.slam(e.x, e.y);
      this.particles.ring(e.x, e.y - 4, 4, 260, PAL.titanOrange, 0.4);
      for (let dx = -e.width / 2; dx <= e.width / 2; dx += 34) this.particles.landDust(e.x + dx, e.y, 1.2);
    }, this);
    bus.on('player:rageFull', () => this._showToast(t('OFKE DOLU! E / I: ULTI')), this);
    bus.on('player:rageNotReady', () => this._showToast(t('OFKE BARI HENUZ DOLMADI')), this);
    bus.on('combat:block', (hit) => {
      this.particles.hitSpark(hit.x, hit.y, -hit.dir, false, true);
      cam.addTrauma(0.08, hit.dir);
      this.hitStop.trigger(0.02);
    }, this);
    bus.on('projectile:wall', (e) => this.particles.hitSpark(e.x, e.y, -e.dir, false, true), this);

    // ---------------- Objeler / loot ----------------
    bus.on('breakable:break', (e) => {
      this.particles.debris(e.x, e.y, e.breakable.def.debris, 14);
      this.pickups.spawnLoot(e.loot, e.x, e.y - 2);
      this._maybeDropPower(CONFIG.POWERUPS.BREAK_CHANCE, e.x, e.y - 2);
      cam.addTrauma(0.15);
    }, this);
    // Geçici güçlendirmeler
    bus.on('power:collect', (e) => {
      const def = CONFIG.POWERUPS.TYPES[e.id];
      const col = POWER_COLORS[e.id][0];
      this.particles.ring(e.x, e.y, 3, 120, col, 0.3);
      this.particles.sparkle(e.x, e.y - 6, POWER_COLORS[e.id][1]);
      this._showBanner(t('{a}! {b}', { a: t(def.LABEL), b: t(def.DESC) }), 1.8);
    }, this);
    bus.on('power:end', (e) => {
      if (this.player.alive) this._showToast(t('{x} BITTI', { x: t(CONFIG.POWERUPS.TYPES[e.id].LABEL) }), 1.2);
    }, this);
    bus.on('pickup:collect', (e) => {
      if (e.type === 'coin') {
        this.particles.sparkle(e.x, e.y, PAL.gold);
        this.hudFlash.gold = 0.25;
        this.stats.goldCollected += e.amount;
        this.score += e.amount * SC.GOLD;
      } else if (e.type === 'apple' || e.type === 'chicken') {
        this.particles.sparkle(e.x, e.y, PAL.grassLight);
        this._showToast(t('+{n} CAN', { n: e.amount }));
      } else if (!e.type.startsWith('pow_')) {
        this.particles.sparkle(e.x, e.y, PAL.metalLight);
        this.hudFlash.ammo = 0.3;
        this._showToast(e.amount > 0 ? t('+{n} CEPHANE', { n: e.amount }) : t('CEPHANE DOLU'));
      }
    }, this);

    // ---------------- Çatlak duvarlar / tuzaklar ----------------
    const debrisKind = this.level.theme === 'castle' || this.level.theme === 'imperial_citadel' ? 'castle' : 'stone';
    bus.on('wall:hit', (e) => {
      this.particles.debris(e.x, e.y, debrisKind, 4);
    }, this);
    bus.on('wall:break', (e) => {
      for (const t of e.tiles) {
        this.tiles.rebuildAt(t.tx, t.ty);
        this.particles.debris(t.tx * TS + TS / 2, t.ty * TS + TS / 2, debrisKind, 8);
      }
      cam.addTrauma(0.4);
      this.hitStop.heavy();
      this._showToast(t('DUVAR YIKILDI!'));
    }, this);
    bus.on('crusher:slam', (e) => {
      if (!this.camera.isVisible(e.x - 16, e.y - 24, 32, 24, 0)) return;
      this.particles.landDust(e.x - 10, e.y, 1);
      this.particles.landDust(e.x + 10, e.y, 1);
      const d = Math.abs(e.x - this.player.cx);
      cam.addTrauma(d < 120 ? 0.28 : 0.12);
    }, this);
    // ---------------- Paket A tehlikeleri ----------------
    const lava = LAVA_THEMES.has(this.level.theme);
    bus.on('player:acid', (e) => {
      this.particles.sparkle(e.x, e.y - 2, lava ? PAL.lava : PAL.acid);
      this.particles.sparkle(e.x - 6, e.y, lava ? PAL.lavaLight : PAL.acidLight);
      cam.addTrauma(0.25);
      this._showToast(lava ? t('LAV!') : t('ASIT!'));
    }, this);
    // ---------------- Paket B tehlikeleri ----------------
    bus.on('player:laser', (e) => {
      this.particles.hitSpark(e.x, e.y, 1, true);
      cam.addTrauma(0.35);
      this._showToast(t('LAZER!'));
    }, this);
    bus.on('laser:fire', (e) => {
      if (this.camera.isVisible(e.x - 8, e.y, 16, 120, 0)) cam.addTrauma(0.05);
    }, this);
    bus.on('pad:bounce', (e) => {
      this.particles.ring(e.x, e.y - 4, 3, 90, PAL.padTop, 0.22);
      this.particles.dust(e.x, e.y, 3, 6);
    }, this);
    bus.on('wind:gust', () => {
      // İlk esintide bir kez ipucu (her döngüde yazı çıkmasın)
      if (this._windHint) return;
      this._windHint = true;
      this._showToast(t('RUZGAR! YONUNE DIKKAT'));
    }, this);
    // ---------------- Paket C tehlikeleri ve düşmanları ----------------
    bus.on('bomb:explode', (e) => {
      this.particles.explosion(e.x, e.y - 6, false);
      cam.addTrauma(0.32);
    }, this);
    bus.on('drone:crash', (e) => {
      this.particles.explosion(e.x, e.y - 4, false);
      cam.addTrauma(0.16);
    }, this);
    bus.on('player:quicksand', (e) => {
      this.particles.dust(e.x, e.y, 4, 8);
      cam.addTrauma(0.24);
      this._showToast(t('BATAN KUM! SPACE ILE ZIPLA'));
    }, this);
    bus.on('player:quicksandJump', (e) => {
      this.particles.dust(e.x, e.y, 3, 6);
    }, this);
    bus.on('icicle:shake', (e) => {
      if (this.camera.isVisible(e.x - 8, e.y - 8, 16, 24, 0)) this.particles.dust(e.x, e.y, 2, 6);
    }, this);
    bus.on('icicle:shatter', (e) => {
      if (this.camera.isVisible(e.x - 8, e.y - 16, 16, 24, 0)) {
        this.particles.sparkle(e.x, e.y - 4, PAL.iceLight);
        this.particles.dust(e.x, e.y, 3, 8);
      }
    }, this);
    bus.on('player:icicle', (e) => {
      this.particles.sparkle(e.x, e.y, PAL.iceLight);
      cam.addTrauma(0.3);
      this._showToast(t('BUZ SARKITI!'));
    }, this);
    bus.on('shadow:clone', (e) => {
      this.particles.ring(e.x, e.y, 3, 95, PAL.neonPink, 0.25);
    }, this);
    // ---------------- Paket D tehlikeleri ----------------
    bus.on('player:flame', (e) => {
      this.particles.sparkle(e.x, e.y - 4, PAL.flame);
      this.particles.sparkle(e.x + 4, e.y, PAL.flameCore);
      cam.addTrauma(0.28);
      this._showToast(t('ALEV BORUSU!'));
    }, this);
    bus.on('acidDrop:splash', (e) => {
      if (this.camera.isVisible(e.x - 8, e.y - 12, 16, 16, 0)) {
        this.particles.sparkle(e.x, e.y - 2, PAL.acidLight);
      }
    }, this);
    bus.on('bridge:fall', (e) => this.particles.debris(e.x, e.y + 2, 'wood', 6), this);
    bus.on('bridge:respawn', (e) => this.particles.dust(e.x, e.y, 2, 6), this);
    bus.on('crusher:warn', (e) => {
      if (!this.camera.isVisible(e.x - 16, e.y - 24, 32, 24, 0)) return;
      this.particles.dust(e.x, e.y - 22, 2, 12);
    }, this);

    // ---------------- Mankenler ----------------
    bus.on('dummy:defeated', (e) => {
      this.particles.debris(e.x, e.y, 'wood', 10);
      this.particles.ring(e.x, e.y + 8, 3, 120, PAL.white, 0.25);
    }, this);
    bus.on('dummy:respawn', (e) => this.particles.dust(e.x, e.y + 10, 4, 6), this);
    bus.on('dummy:land', (e) => {
      this.particles.landDust(e.x, e.y, e.hard ? 1.2 : 0.6);
      if (e.hard) cam.addTrauma(0.08);
    }, this);

    // ---------------- Düşmanlar ----------------
    // Şifacı: iyileştirme hazırlığı (ilk görüşte ipucu) + iyileştirme halkası
    bus.on('enemy:healStart', (e) => {
      if (!this._medicHint) {
        this._medicHint = true;
        this._showToast(t('SIFACI IYILESTIRIYOR! ONCE ONU VUR'), 2.4);
      }
      this.particles.sparkle(e.x, e.y - 6, ENEMY_PAL.medic.healLight);
    }, this);
    bus.on('enemy:heal', (e) => {
      const M = ENEMY_PAL.medic;
      this.particles.ring(e.x, e.y, 4, e.radius * 2.2, M.heal, 0.35);
      for (const h of e.healed) {
        this.particles.sparkle(h.x, h.y + 4, M.healLight);
        this.particles.spawn({ type: 'px', x: h.x, y: h.y, vx: 0, vy: -40, gravity: -20, life: 0.6, color: M.heal, size: 2 });
      }
    }, this);
    bus.on('enemy:dead', (e) => {
      this.pickups.spawnLoot(e.loot, e.x, e.y);
      if (!this.bossDown && !BIG_BOSS.has(e.type) && !(e.enemy && e.enemy.isBoss)) {
        const PW = CONFIG.POWERUPS;
        this._maybeDropPower(BIG_DROPPERS.has(e.type) ? PW.BIG_CHANCE : PW.ENEMY_CHANCE, e.x, e.y);
      }
      this.stats.kills++;
      if (!this.bossDown && e.enemy) this.env.enemyDrop(e.enemy);   // brute vb. bazen yakin dovus silahi dusurur
      // Boss yenilince dağılan çağrılmış haydutlar puan / XP vermez
      if (!this.bossDown || BIG_BOSS.has(e.type)) {
        const pts = SC.ENEMY[e.type] ?? 100;
        this.score += pts;
        if (pts > 0) this._gainXp(Math.round(pts / CONFIG.SKILLS.KILL_XP_DIV));
        // Savaş Ruhu: yenilen düşman başına can
        const p = this.player;
        if (p.alive && pts > 0 && p.hasSkill('vamp') && p.hp < p.maxHp) {
          p.hp = Math.min(p.maxHp, p.hp + CONFIG.SKILLS.VAMP_HEAL);
          this.particles.sparkle(p.cx, p.y + 4, PAL.grassLight);
        }
      }
      if (!BIG_BOSS.has(e.type)) this.particles.ring(e.x, e.y + 6, 3, 110, PAL.white, 0.22);
    }, this);
    bus.on('enemy:land', (e) => this.particles.landDust(e.x, e.y, 0.9), this);
    bus.on('enemy:step', (e) => this.particles.dust(e.x, e.y, 1, 2, e.dir), this);
    bus.on('enemy:jump', (e) => this.particles.dust(e.x, e.y, 2, 3), this);
    bus.on('enemy:dash', (e) => this.particles.dust(e.x, e.y, 3, 4, -e.dir), this);
    bus.on('enemy:stomp', (e) => {
      this.particles.landDust(e.x, e.y, 0.8);
      cam.addTrauma(0.1);
    }, this);
    bus.on('enemy:shoot', (e) => this.particles.muzzle(e.x + e.facing * 3, e.y, e.facing < 0), this);
    bus.on('enemy:guardbreak', (e) => {
      this.particles.debris(e.x, e.y, 'barrel', 10);
      this.particles.hitSpark(e.x, e.y, e.enemy.facing, true);
      this._showToast(t('KALKAN KIRILDI!'));
      cam.addTrauma(0.3);
    }, this);
    // Düşman çeşitliliği: şok dalgası, patlama, kanca
    bus.on('enemy:shockwave', (e) => {
      this.particles.landDust(e.x, e.y, 1.3);
      this.particles.ring(e.x, e.y - 2, 3, 150, PAL.white, 0.2);
      cam.addTrauma(0.3, e.facing);
    }, this);
    bus.on('enemy:blast', (e) => {
      this.particles.explosion(e.x, e.y, true);
      this.particles.ring(e.x, e.y, 4, 200, PAL.gold, 0.3);
      this.whiteFlash = Math.max(this.whiteFlash || 0, 0.08);
      cam.addTrauma(0.55);
    }, this);
    bus.on('enemy:hookGrab', (e) => {
      this.particles.sparkle(e.x, e.y, PAL.white);
      cam.addTrauma(0.2);
    }, this);
    bus.on('player:stun', (e) => this.particles.sparkle(e.x, e.y, PAL.yellow), this);
    bus.on('enemy:bonk', (e) => {
      this.particles.hitSpark(e.x, e.y, 1, true, true);
      cam.addTrauma(0.35);
    }, this);

    // ---------------- Yakın dövüş silahları ve etkileşimli ortam öğeleri ----------------
    bus.on('melee:pickup', (e) => {
      this._showToast(t('{x} ALINDI', { x: t(meleeStats(e.id).LABEL) }));
      this.particles.sparkle(e.x, e.y, MELEE_PAL[e.id].spark);
      this.hudFlash.ammo = 0.3;
    }, this);
    bus.on('melee:hit', (e) => {
      const P = MELEE_PAL[e.id];
      this.particles.sparkle(e.x, e.y, P.spark);
      if (e.id === 'ice') this.particles.ring(e.x, e.y, 2, 80, P.light, 0.2);
      if (e.id === 'neon') this.particles.ring(e.x, e.y, 2, 70, P.accent, 0.18);
      if (e.id === 'wrench' || e.id === 'pipe') this.particles.hitSpark(e.x, e.y, e.dir || 1, false, true);
    }, this);
    bus.on('melee:break', (e) => {
      const cols = meleePieceColors(e.id);
      for (let i = 0; i < 14; i++) {
        this.particles.spawn({
          type: 'px', x: e.x + (Math.random() - 0.5) * 8, y: e.y + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 260 + e.facing * 40, vy: -60 - Math.random() * 220, gravity: 900, drag: 0.4,
          life: 0.5 + Math.random() * 0.5, color: cols[i % cols.length], size: i % 3 === 0 ? 2 : 1, bounce: 0.35, floorY: e.y + 14,
        });
      }
      this.particles.ring(e.x, e.y, 3, 130, MELEE_PAL[e.id].light, 0.25);
      this.particles.hitSpark(e.x, e.y, e.facing || 1, true);
      cam.addTrauma(0.3);
      this.hitStop.heavy();
      this._showToast(t('SILAH KIRILDI!'));
    }, this);
    bus.on('barrel:pick', (e) => this.particles.dust(e.x, e.y + 6, 2, 5), this);
    bus.on('barrel:throw', (e) => {
      this.particles.dust(e.x, e.y + 6, 2, 5, e.dir);
      cam.addTrauma(0.1, e.dir);
    }, this);
    bus.on('barrel:break', (e) => {
      this.particles.debris(e.x, e.y, 'barrel', 14);
      cam.addTrauma(0.22);
    }, this);
    bus.on('barrel:blast', (e) => {
      this.particles.explosion(e.x, e.y, true);
      this.particles.ring(e.x, e.y, 4, 210, PAL.gold, 0.3);
      this.particles.debris(e.x, e.y, 'barrel', 10);
      this.whiteFlash = Math.max(this.whiteFlash || 0, CONFIG.ENV_PROPS.BARREL.EXPLOSIVE.FLASH);
      cam.addTrauma(0.62);
      this.hitStop.heavy();
    }, this);
    bus.on('chandelier:warn', (e) => {
      this.particles.sparkle(e.x, e.y, ENV_PAL.chandelier.warn);
      cam.addTrauma(0.12);
      this._showToast(t('AVIZE KOPUYOR!'));
    }, this);
    bus.on('chandelier:land', (e) => {
      this.particles.debris(e.x, e.y - 4, 'castle', 14);
      this.particles.landDust(e.x - 10, e.y, 1.4);
      this.particles.landDust(e.x + 10, e.y, 1.4);
      this.particles.ring(e.x, e.y - 3, 4, 170, ENV_PAL.chandelier.goldLight, 0.28);
      cam.addTrauma(0.6);
      this.hitStop.heavy();
    }, this);
    bus.on('puddle:spark', (e) => {
      if (!this.camera.isVisible(e.x - 24, e.y - 24, 48, 48, 0)) return;
      this.particles.sparkle(e.x, e.y, ENV_PAL.puddle.zapEdge);
      this.particles.spawn({ type: 'px', x: e.x, y: e.y, vx: (Math.random() - 0.5) * 90, vy: -50 - Math.random() * 90, gravity: 700, life: 0.3, color: ENV_PAL.puddle.warn, size: 1 });
    }, this);
    bus.on('puddle:warn', (e) => {
      if (!this._elecHint) {
        this._elecHint = true;
        this._showToast(t('ELEKTRIK! SUDAN UZAK DUR'));
      }
      if (this.camera.isVisible(e.x - 40, e.y - 20, 80, 30, 0)) cam.addTrauma(0.05);
    }, this);
    bus.on('puddle:zap', (e) => {
      if (!this.camera.isVisible(e.x - e.w, e.y - 30, e.w * 2, 60, 0)) return;
      this.particles.ring(e.x, e.y - 3, 3, 110, ENV_PAL.puddle.zapEdge, 0.22);
      cam.addTrauma(0.2);
    }, this);
    bus.on('puddle:switch', (e) => {
      this.particles.hitSpark(e.x, e.y, 1, true);
      cam.addTrauma(0.1);
    }, this);

    // ---------------- Arena ----------------
    bus.on('arena:start', (e) => {
      if (!e.arena.isBoss) this._showBanner(e.arena.isAmbush ? t('PUSU!') : t('SAVAS!'));
    }, this);

    // ---------------- F1: hedefler, şalterler, kapılar, kristaller, kovalamaca ----------------
    bus.on('objective:hit', (e) => {
      const kind = e.obj ? e.obj.kind : '';
      const touch = e.obj && e.obj.touch;
      if (!touch) this.particles.debris(e.x, e.y, kind === 'cage' ? 'wood' : 'stone', e.final ? 12 : 3);
      if (e.final) {
        cam.addTrauma(touch ? 0.1 : 0.3);
        this.particles.ring(e.x, e.y, 3, 110, PAL.gold, 0.25);
        if (touch) this.particles.sparkle(e.x, e.y, PAL.gold);
        if (kind === 'generator' || kind === 'cargo') {
          this.particles.explosion(e.x, e.y, true);
          cam.addTrauma(0.6);
          this.whiteFlash = Math.max(this.whiteFlash, 0.12);
        }
      }
    }, this);
    bus.on('objective:done', (e) => {
      const label = t(this.level.objectiveLabel || 'HEDEF');
      // F5: köylü / esir sözleri başının üstünde konuşma balonunda (LevelFeatures.renderSpeech); diğerleri daha uzun bildirim
      const speaks = e.obj && (e.obj.kind === 'cage' || e.obj.kind === 'cell');
      // Balon çıkacaksa büyük afiş hiç açılmaz (üst üste binmesin); sayaç HUD'da zaten görünür
      const bubble = speaks && !!e.say;
      if (!bubble) {
        if (e.all) {
          this._showBanner(this.level.exitLocked ? t('{x} TAMAM! CIKIS ACILDI', { x: label }) : t('{x} TAMAM!', { x: label }), 2.6);
        } else {
          this._showBanner(`${label} ${e.count}/${e.total}`, 2.0);
        }
      }
      if (e.say && !speaks) this._showToast(e.say, 2.6);
    }, this);
    // F5: yan karakterle ilk karşılaşma (hediye bırakır)
    bus.on('friend:meet', (e) => this.particles.sparkle(e.x, e.y, PAL.gold), this);
    // Özellik 6: yeni açılan fayda bildirimi (HASAN: DUKKANLARDA %20 INDIRIM! ...)
    bus.on('perk:open', (e) => {
      // Dost konusma balonu açıkken büyük afiş çıkmaz (üst üste binmesin); fayda metni bildirimde
      this._showToast(e.text, 3.0);
      this.particles.ring(e.x, e.y, 4, 110, PAL.gold, 0.3);
    }, this);    bus.on('switch:on', (e) => {
      this.particles.hitSpark(e.x, e.y, 1, true);
      this._showToast(t('SALTER ACILDI!'));
    }, this);
    bus.on('gate:open', (e) => {
      cam.addTrauma(0.25);
      this.particles.dust(e.x, e.y, 4, 10);
    }, this);
    bus.on('crystal:collect', (e) => {
      this.score += SC.SECRET;
      this.particles.ring(e.x, e.y, 4, 130, PAL.crystalGlow, 0.3);
      this.particles.sparkle(e.x, e.y, PAL.crystalLight);
      this._showBanner(t('PIKSEL KRISTALI {a}/{b}', { a: e.count, b: e.total }), 2.0);
    }, this);
    bus.on('wall:deny', () => {
      if (this._denyHint) return;
      this._denyHint = true;
      this._showToast(t('CELIK KAPAK: HUCUM YUMRUGU GEREKIR'));
    }, this);
    bus.on('chase:start', (e) => {
      this._showBanner(e.banner || t('KAC!'), 2.2);
      cam.addTrauma(0.6);
    }, this);
    const CAUGHT = { avalanche: t('CIG SENI YAKALADI!'), blast: t('PATLAMA SENI SAVURDU!'), lava: t('LAV SENI YAKTI!'), collapse: t('TAVAN USTUNE COKTU!') };
    bus.on('chase:caught', (e) => {
      const kind = this.level.chase ? this.level.chase.kind : 'avalanche';
      this.particles.sparkle(e.x, e.y, kind === 'avalanche' ? PAL.avalanche : PAL.fire);
      this._showToast(CAUGHT[kind] || CAUGHT.avalanche);
    }, this);
    bus.on('chase:end', () => {
      cam.addTrauma(0.5);
      this._showBanner((this.level.chase && this.level.chase.endBanner) || t('KURTULDUN!'), 2.0);
    }, this);
    bus.on('chase:boom', (e) => {
      this.particles.explosion(e.x, e.y, Math.random() < 0.35);
      this.particles.debris(e.x, e.y, 'barrel', 6);
      cam.addTrauma(0.22);
    }, this);
    // F4 (S5): geri sayım
    bus.on('timer:expired', () => {
      const p = this.player;
      this._showBanner(t('SURE DOLDU!'), 2.4);
      if (p.alive) {
        p.invuln = 0;
        p.ultiActive = false;
        p.takeDamage(p.hp + 999, p.cx);
      }
    }, this);
    bus.on('timer:stopped', (e) => {
      if (e.left > 0) this._showToast(t('SURE DURDU! KALAN {n} SN', { n: Math.ceil(e.left) }));
    }, this);
    // F3: asansör, asma köprü, ortam KO'su
    bus.on('lift:start', () => this._showToast(t('ASANSOR HAREKET EDIYOR...')), this);
    bus.on('lift:stop', (e) => {
      this._showBanner(e.banner || t('ASANSOR DURDU! SAVUN!'), 2.0);
      cam.addTrauma(0.3);
    }, this);
    bus.on('lift:top', () => this._showToast(t('ZIRVE!')), this);
    bus.on('lift:return', () => this._showToast(t('ASANSOR GERI INIYOR...')), this);
    bus.on('bridge:down', (e) => {
      cam.addTrauma(0.45);
      this.particles.landDust(e.x, e.y, 1.6);
      this._showBanner(t('ASMA KOPRU INDI!'), 2.0);
    }, this);
    bus.on('enemy:envko', (e) => {
      const bonus = SC.ENV_KO ?? 150;
      this.score += bonus;
      this._gainXp(Math.round(bonus / CONFIG.SKILLS.KILL_XP_DIV));
      this.particles.ring(e.x, e.y, 3, 120, PAL.gold, 0.25);
      this._showToast(t('ORTAM KO! +{n}', { n: bonus }));
      this.stats.envKo = (this.stats.envKo || 0) + 1;
    }, this);
    bus.on('feature:event', (e) => this._onFeatureEvent(e), this);
    bus.on('arena:wave', (e) => {
      if (!e.arena.isBoss && e.index > 0) this._showToast(t('DALGA {n}', { n: e.index + 1 }));
      // Biyo-Laboratuvar: yeni dalga başlarken arenadaki sağlam cam kapsüller kırılır
      const b = e.arena.bounds;
      let brokenNow = 0;
      for (const d of this.level.decor) {
        if (d.type !== 'bioPod' || d.broken) continue;
        if (d.x >= b.x && d.x <= b.x + b.w && brokenNow < 2) {
          d.broken = true;
          brokenNow++;
          this.particles.sparkle(d.x + 8, d.y + 14, PAL.bioGreenLight);
          this.particles.sparkle(d.x + 12, d.y + 24, PAL.iceLight);
          this.particles.debris(d.x + 10, d.y + 20, 'stone', 6);
          bus.emit('pod:shatter', { x: d.x + 10, y: d.y + 20 });
        }
      }
    }, this);
    bus.on('arena:clear', (e) => {
      if (!e.arena.isBoss) this._showBanner(t('TEMIZLENDI!'));
    }, this);

    // ---------------- Boss ----------------
    bus.on('boss:intro', (e) => {
      this._showBanner(e.boss.name);
      cam.addTrauma(0.5);
      this.game.music.play(e.boss.music || 'boss');
    }, this);
    bus.on('combo:end', (e) => {
      if (e.count >= SC.COMBO_MIN) {
        const bonus = e.count * SC.COMBO_PER_HIT;
        this.score += bonus;
        this._showToast(t('{c} KOMBO! +{n}', { c: e.count, n: bonus }));
      }
    }, this);
    bus.on('boss:step', (e) => {
      cam.addTrauma(0.06);
      this.particles.dust(e.x, e.y, 2, 6);
    }, this);
    bus.on('boss:punch', () => cam.addTrauma(0.1), this);
    bus.on('boss:rockets', () => this._showToast(t('ROKET!')), this);
    bus.on('boss:rocketHit', (e) => {
      this.particles.explosion(e.x, e.y - 6, false);
      cam.addTrauma(0.22);
    }, this);
    bus.on('boss:dashWind', (e) => this.particles.dust(e.boss.cx, e.boss.bottom, 3, 10), this);
    bus.on('boss:jet', (e) => {
      this.particles.spawn({ type: 'px', x: e.x, y: e.y, vx: e.dir * 120, vy: -10, drag: 3, life: 0.2, color: '#ff6b2b', size: 2 });
      this.particles.dust(e.x, e.y + 26, 1, 2, e.dir);
    }, this);
    bus.on('boss:dashEnd', (e) => {
      if (e.wall) {
        this.particles.hitSpark(e.x, e.y, 1, true, true);
        cam.addTrauma(0.45);
      }
    }, this);
    bus.on('boss:slam', (e) => {
      this.particles.slam(e.x, e.y);
      cam.addTrauma(0.5);
    }, this);
    bus.on('boss:summon', () => this._showToast(t('TAKVIYE!')), this);
    bus.on('boss:phase2start', (e) => {
      cam.addTrauma(0.6);
      this.whiteFlash = 0.2;
      this.particles.explosion(e.x, e.y, true);
    }, this);
    bus.on('boss:phase2', (e) => {
      cam.addTrauma(0.8);
      this.particles.debris(e.x, e.y - 10, 'barrel', 24);
      this.particles.explosion(e.x + 10, e.y - 16, true);
      const bt = e.boss ? e.boss.type : '';
      this._showBanner(
        bt === 'omega' ? t('FAZ 2: CEKIRDEK ACILISI!')
          : bt === 'emperor' ? t('FAZ 2: KIZIL AURA!')
          : bt === 'shadow' ? t('FAZ 2: GOLGE KLONU!')
          : t('FAZ 2: OFKE!')
      );
    }, this);
    // ---------------- Paket B & D: 3 Fazlı Boss'lar ----------------
    bus.on('boss:phase3', (e) => {
      cam.addTrauma(0.9);
      this.whiteFlash = 0.25;
      this.particles.explosion(e.x - 10, e.y - 10, true);
      this.particles.explosion(e.x + 12, e.y + 4, true);
      const bt = e.boss ? e.boss.type : '';
      this._showBanner(bt === 'omega' ? t('FAZ 3: KRITIK ERIME!') : t('FAZ 3: ASIRI YUKLENME!'));
    }, this);
    bus.on('omega:lowgrav', () => {
      cam.addTrauma(0.18);
      this._showToast(t('DUSUK YERCEKIMI AKTIF!'));
    }, this);
    bus.on('omega:finalBlow', (e) => {
      this.hitStop.trigger(0.65);
      this.whiteFlash = 0.5;
      cam.addTrauma(1);
      this.particles.explosion(e.x, e.y, true);
      this._showBanner(t('CEKIRDEK COKUYOR!'), 1.5);
    }, this);
    bus.on('omega:powerDown', (e) => {
      this.whiteFlash = 0.45;
      cam.addTrauma(0.85);
      this.particles.ring(e.x, e.y, 4, 150, PAL.white, 0.35);
      this._showToast(t('REAKTOR SONDU!'));
    }, this);
    bus.on('emperor:teleWarn', (e) => {
      this.particles.ring(e.from, this.player.cy, 3, 80, '#2ce8f5', 0.25);
      this.particles.ring(e.x, e.y - 20, 3, 60, '#2ce8f5', 0.3);
    }, this);
    bus.on('emperor:teleport', (e) => {
      this.particles.ring(e.x, e.y, 4, 130, '#2ce8f5', 0.25);
      cam.addTrauma(0.2);
    }, this);
    bus.on('emperor:slash', () => cam.addTrauma(0.1), this);
    bus.on('emperor:laser', () => cam.addTrauma(0.2), this);
    bus.on('emperor:orb', () => this._showToast(t('PLAZMA KURESI!')), this);
    bus.on('emperor:orbPop', (e) => this.particles.hitSpark(e.x, e.y, 1, false, true), this);
    bus.on('emperor:column', (e) => {
      this.particles.dust(e.x, e.y, 2, 8);
      cam.addTrauma(0.12);
    }, this);
    bus.on('emperor:columns', () => this._showToast(t('ENERJI SUTUNLARI! ORTAYA KAC')), this);
    bus.on('emperor:dash', () => cam.addTrauma(0.25), this);
    bus.on('emperor:finalBlow', (e) => {
      // Dramatik ölüm: uzun donma, beyaz flaş, güçlü sarsıntı
      this.hitStop.trigger(0.55);
      this.whiteFlash = 0.4;
      cam.addTrauma(1);
      this.particles.explosion(e.x, e.y, true);
      this._showBanner('...!', 1.2);
    }, this);
    bus.on('boss:explosion', (e) => {
      this.particles.explosion(e.x, e.y, e.big);
      cam.addTrauma(e.big ? 0.4 : 0.2);
    }, this);
    bus.on('boss:defeated', (e) => {
      this._onBossDefeated(e);
    }, this);

    // ---------------- Mini ara bosslar ----------------
    const MB = MINIBOSS_PAL;
    bus.on('miniboss:intro', (e) => {
      this._showBanner(e.boss.name);
      cam.addTrauma(0.4);
      const tm = this.features.timer;
      if (tm && tm.running) this._showToast(t('SAYAC DURAKLADI!'), 2.2);
    }, this);
    bus.on('miniboss:phase2', (e) => {
      cam.addTrauma(0.6);
      this.whiteFlash = 0.15;
      this.particles.explosion(e.x, e.y, false);
      this._showBanner(t('FAZ 2: {x}', { x: t(e.boss.phase2Text) }));
    }, this);
    bus.on('miniboss:cartBreak', (e) => {
      this.particles.debris(e.x, e.y - 10, 'wood', 14);
      this.particles.sparkle(e.x, e.y - 14, PAL.iceLight);
      this.particles.ring(e.x, e.y - 8, 3, 110, PAL.iceLight, 0.25);
    }, this);
    bus.on('miniboss:impact', (e) => {
      this.particles.landDust(e.x, e.y, e.kind === 'container' ? 1.3 : 0.8);
      if (e.kind === 'container') this.particles.debris(e.x, e.y - 6, 'barrel', 4);
      else this.particles.sparkle(e.x, e.y - 8, PAL.iceLight);
      if (this.camera.isVisible(e.x - 20, e.y - 24, 40, 28, 0)) cam.addTrauma(0.16);
    }, this);
    bus.on('miniboss:steam', (e) => {
      this.particles.spawn({ type: 'px', x: e.x, y: e.y, vx: (Math.random() - 0.5) * 24, vy: -36 - Math.random() * 30, gravity: -20, life: 0.5, color: MB.cranebot.steam, size: 2 });
    }, this);
    bus.on('miniboss:overheat', () => this._showToast(t('ASIRI ISINDI! SIMDI VUR!'), 1.8), this);
    bus.on('miniboss:magnet', (e) => this._showToast(e.caught ? t('MIKNATIS CEKTI!') : t('KACTIN! ROBOT ISINIYOR'), 1.4), this);
    bus.on('miniboss:zap', (e) => {
      this.particles.ring(e.x, e.y, 3, 100, MB.cranebot.arc, 0.25);
      cam.addTrauma(0.3);
    }, this);
    bus.on('miniboss:defeated', (e) => this._onMiniBossDefeated(e), this);
  }

  /** Oyun içi boss sonrası diyalog açılabilir mi: kampanya + ara sahneler açık (Boss Rush / Hayatta Kalma / test haritası hariç). */
  _dialogueAllowed() {
    return this._isCampaign() && this.game.cutscenes && this.levelId !== 'test';
  }

  /** Ölüm animasyonu oynasın diye kısa gecikmeyle diyalog sıraya alınır (arena diyalog boyunca kapalı kalır). */
  _queueDialogue(type, arena = null) {
    if (!this._dialogueAllowed() || !bossLines(type)) return false;
    this.dialogueQueue = { type, arena, t: CONFIG.BOSS_DIALOGUE.DELAY };
    if (arena) arena.hold = true;
    return true;
  }

  _openDialogue(q) {
    this.dialogue = new BossDialogue(bossLines(q.type));
    this.dialogueType = q.type;
    this.dialogueArena = q.arena;
    this.game.audio.duckMusic(true);
    bus.emit('dialogue:open', { type: q.type });
  }

  _closeDialogue() {
    const d = this.dialogue;
    this.dialogue = null;
    if (this.dialogueArena) this.dialogueArena.hold = false;
    this.dialogueArena = null;
    const input = this.game.input;
    for (const a of DIALOGUE_KEYS) input.consume(a);     // kapatan basış oyuna sızmasın (saldırı / zıplama tamponu)
    this.game.audio.duckMusic(false);
    // Son boss konusmasi kapandiysa zafer / sonraki sahne beklemeden gelsin (eskiden 3 sn bos oyun ekrani kaliyordu)
    if (this.victoryTimer > 0) this.victoryTimer = Math.min(this.victoryTimer, 0.1);
    bus.emit('dialogue:close', { type: this.dialogueType, byKey: d.completedByKey });
  }

  /** Diyalog açıkken dünya donar (düşman, mermi, tuzak, sayaç ilerlemez); yalnız efektler ve arayüz akar. */
  _updateDialogue(dt) {
    const input = this.game.input;
    this.particles.update(dt);
    this.numbers.update(dt);
    this.camera.update(dt);
    this._tickUi(dt);
    this.hud.update(dt);
    const d = this.dialogue;
    d.update(dt);
    let pressed = false;
    for (const a of DIALOGUE_KEYS) if (input.pressed(a)) pressed = true;
    if (pressed) d.press();
    if (d.closed) this._closeDialogue();
  }

  _onMiniBossDefeated(e) {
    const b = e.boss;
    this.whiteFlash = 0.25;
    this.camera.addTrauma(0.8);
    this.particles.explosion(e.x, e.y, true);
    this._showBanner(t('{x} YENILDI!', { x: t(b.name) }), 2.4);
    // Ara boss ödülü: garanti güçlendirme
    const drops = globalThis.__FOP_NO_POWERDROPS ? 0 : CONFIG.POWERUPS.MINIBOSS_DROP;
    for (let i = 0; i < drops; i++) this.pickups.spawn(powerPickupType(randomPower()), e.x, e.y - 8, 0.7);
    this._queueDialogue(e.type, b.arena);
  }

  _onBossDefeated(e) {
    this.whiteFlash = 0.35;
    this.camera.addTrauma(1);
    this.particles.explosion(e.x, e.y, true);
    const bt = e.boss ? e.boss.type : '';
    this._showBanner(
      bt === 'omega' ? t('OMEGA CEKIRDEK YOK EDILDI!')
        : bt === 'champion' ? t('SAMPIYON YENILDI!')
        : bt === 'shadow' ? t('SUIKASTCI YENILDI!')
        : bt === 'emperor' ? t('IMPARATOR DUSTU!')
        : t('BOSS YENILDI!'),
      3
    );
    this.game.music.stop(1.2);
    if (this.hazards) this.hazards.tempLowGravity = 0;
    this.bossDown = true;
    for (const m of this.enemies) {
      if (m.clearBombs) m.clearBombs();
      if (m.alive) m.die(null);
    }
    if (this.levelId !== 'test') this.victoryTimer = VICTORY_DELAY;
    // Son söz: kısa oyun içi diyalog (zafer sayacı diyalog kapanana dek bekler), ardından mevcut after_* / tamamlandı akışı
    this._queueDialogue(bt);
  }

  resume() {
    this.game.input.reset();
    this._refreshSkills();
  }

  /** Şansa bağlı güç düşürme (yerde en fazla CONFIG.POWERUPS.MAX_ON_FIELD güç). */
  _maybeDropPower(chance, x, y) {
    const id = rollPowerDrop(this.pickups, chance);
    if (id) this.pickups.spawn(powerPickupType(id), x, y, 0.7);
    return id;
  }

  /** Aktif güçlerin oyuncu etrafında renkli kıvılcımları. */
  _powerAura(dt) {
    const p = this.player;
    const ids = Object.keys(p.powers);
    if (!ids.length || !p.alive) return;
    this._auraT = (this._auraT || 0) - dt;
    if (this._auraT > 0) return;
    this._auraT = 0.12;
    const id = ids[Math.floor(this.game.time * 8) % ids.length];
    const c = POWER_COLORS[id];
    this.particles.spawn({ type: 'px', x: p.x + Math.random() * p.w, y: p.y + Math.random() * p.h, vx: (Math.random() - 0.5) * 16, vy: -30 - Math.random() * 20, gravity: -10, life: 0.45, color: Math.random() < 0.5 ? c[0] : c[1], size: 1 });
  }

  _showBanner(text, dur = 2.2) {
    this.banner = { text: t(text), t: dur };
  }

  /** Bildirim kuyrugu: gosterilen bildirim ezilmez, yenisi sirada bekler (en fazla 4; ayni metin tekrar eklenmez). */
  _showToast(text, dur = 1.6) {
    text = t(text);
    if (!this.toast) { this.toast = { text, t: dur }; return; }
    if (this.toast.text === text) { this.toast.t = Math.max(this.toast.t, dur); return; }
    const q = this.toastQueue;
    if (q.some((x) => x.text === text)) return;
    q.push({ text, t: dur });
    if (q.length > 4) q.shift();
  }

  /** Aktif arena: kilitli olan öncelikli (kilitsiz pusu açıkken bile boss arenasının duvarları çalışsın). */
  _activeArena() {
    return this.arenas.find((a) => a.active && a.lock) || this.arenas.find((a) => a.active) || null;
  }

  /** Yerdeki düşmanların üst üste yığılmasını önleyen hafif itme. */
  _separateEnemies() {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive || BIG_BOSS.has(a.type)) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (!b.alive || BIG_BOSS.has(b.type)) continue;
        const overlap = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        if (overlap <= 0 || Math.abs(a.bottom - b.bottom) > 8) continue;
        const push = Math.min(1.2, overlap / 2);
        const s = a.cx < b.cx ? -1 : 1;
        // Düzeltme (fuzz bulgusu): itme gövdeyi duvara / zemine sokmaz (eskiden düşman duvara gömülebiliyordu)
        const ph = this.physics;
        if (!ph || !ph.rectHitsSolid(a.x + s * push, a.y, a.w, a.h)) a.x += s * push;
        if (!ph || !ph.rectHitsSolid(b.x - s * push, b.y, b.w, b.h)) b.x -= s * push;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Dükkan ve çıkış
  // ---------------------------------------------------------------------------

  /** Oyuncu etkileşime hazır mı (yerde, saldırı/hasar dışında, arena kilidi yok). */
  _canInteract() {
    const p = this.player;
    // Kilitsiz pusular (F1) etkileşimi engellemez; yalnızca kilitli arena engeller
    return p.alive && p.onGround && p.sm.is('idle', 'run', 'land') && !this.arenas.some((a) => a.active && a.lock);
  }

  _updateInteractions() {
    const p = this.player;
    const input = this.game.input;
    this.nearShop = null;
    for (const s of this.level.shops) {
      if (Math.abs(p.cx - s.x) < SHOP_RANGE && Math.abs(p.bottom - s.y) < 20) this.nearShop = s;
    }
    const ex = this.level.exit;
    this.nearExit = !!ex && aabbOverlap(p, { x: ex.x + 4, y: ex.y, w: ex.w - 8, h: ex.h });

    if (!input.pressed('up')) return;
    // Dükkân / kapı W'si önceliklidir; ortam etkileşimi (varil al, silah değiştir) yalnız bunlar yakında değilken çalışır
    if (!this.nearShop && !this.nearExit) {
      if (this.env.canInteract(p) && this.env.tryInteract(p)) input.consume('up');
      return;
    }
    if (!this._canInteract()) return;
    if (this.nearShop) {
      input.consume('up');
      p.vx = 0;
      this.game.scenes.push('shop', { player: p, mode: 'shop' });
    } else if (this.nearExit) {
      input.consume('up');
      if (!this.features.exitOpen) {
        const f = this.features;
        this._showToast(t('KILITLI! ONCE {x} {a}/{b}', { x: t(this.level.objectiveLabel || 'HEDEF'), a: f.objectiveCount, b: f.objectiveTotal }));
        bus.emit('shop:deny', {});
        return;
      }
      this._beginExit();
    }
  }

  /**
   * F1 olay tetikleri (şalter `event`): bölüm verisindeki `featureEvents[name]`
   * ör. Uzay İstasyonu basınç kaybı = süreli güçlü rüzgar bölgeleri + banner + sarsıntı.
   */
  _onFeatureEvent(e) {
    const def = this.level.featureEvents && this.level.featureEvents[e.name];
    if (!def) return;
    for (const z of def.winds || []) this.hazards.addTimedWind(z, def.duration || 3);
    // F3: tile değişimi (çöken ev, açılan kısa yol), arena başlatma, kapı açma, betik
    for (const [x0, y0, x1, y1, t] of def.tiles || []) {
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          this.level.set(tx, ty, t);
          this.tiles.rebuildAt(tx, ty);
        }
      }
      this.particles.debris((x0 + x1 + 1) * TS / 2, (y0 + y1 + 1) * TS / 2, def.debris || 'stone', 14);
      this.particles.landDust((x0 + x1 + 1) * TS / 2, (y1 + 1) * TS, 1.4);
    }
    if (def.arena) {
      const a = this.arenas.find((ar) => ar.id === def.arena);
      if (a && a.state === 'idle') a.forceStart = true;
    }
    for (const gid of [].concat(def.gate || [])) this.features._openGate(gid);
    if (def.stopTimer) this.features.stopTimer();
    if (def.armChase && this.level.chase) this.level.chase.armed = true;
    if (def.run) def.run(this, e);
    if (def.banner) this._showBanner(def.banner, 2.4);
    if (def.toast) this._showToast(def.toast);
    this.camera.addTrauma(def.trauma ?? 0.7);
    if (def.flash !== false) this.whiteFlash = Math.max(this.whiteFlash, 0.15);
    if (def.ring !== false) this.particles.ring(e.x, e.y, 4, 150, PAL.white, 0.3);
    bus.emit('feature:fired', { name: e.name });
  }

  _beginExit() {
    this.leaving = true;
    this.leaveTimer = EXIT_TIME;
    this.exitByDoor = true;        // F5: kapıdan çıkış sekansı (yürü → içeride kaybol → kapı kapanır)
    this.exitHidden = false;
    this.doorOpen = true;
    this.player.vx = 0;
    this.player.sm.change('idle');
    bus.emit('level:exit', { level: this.levelId });
  }

  /**
   * Özellik 7/8: bölüm sonunda meydan okumaları değerlendirir, kaydeder, ilk tamamlama ödülünü (altın) verir;
   * kampanya finalini işler ve kostüm koşullarını denetler.
   * @returns {{list: Array, gold: number, costumes: string[]}} Bölüm Tamamlandı ekranı için özet
   */
  _finishChallenges(victory) {
    const save = this.game.save;
    const res = { list: [], gold: 0, costumes: [], campaignNew: false };
    if (!this._persists()) return res;
    if (this.challenges) {
      const results = this.challenges.finish();
      const fresh = save.completeChallenges(this.levelId, results.filter((x) => x.done).map((x) => x.def.id));
      const saved = save.challengeDone(this.levelId);
      for (const { def } of results) {
        const isNew = fresh.includes(def.id);
        res.list.push({ id: def.id, text: def.text, done: saved.includes(def.id), isNew, reward: def.reward });
        if (isNew && def.reward.gold) res.gold += def.reward.gold;
      }
      if (res.gold > 0) this.player.gold += res.gold;
    }
    if (victory) res.campaignNew = save.markCampaignDone();
    res.costumes = save.checkCostumes().map((id) => CONFIG.COSTUMES.NAMES[id]);
    return res;
  }

  /** Bölüm Tamamlandı ekranı → (geçiş dükkanı) → sonraki bölüm. */
  _showComplete(victory) {
    const st = this.stats;
    const player = this.player;
    const g = this.game;
    // Açık kombo varsa bonusu şimdi kapat (bölüm sonu skorunda kaybolmasın)
    this.combo.break();
    const bestCombo = Math.max(st.bestCombo, this.combo.best);
    // Bölüm bonusu: sabit + hızlı bitirme
    const bonus = SC.LEVEL_CLEAR + Math.max(0, Math.floor(SC.TIME_PAR - st.time)) * SC.TIME_BONUS;
    this.score += bonus;
    this._gainXp(this.levelClearXp());
    g.runStats.levels.push({
      id: this.levelId,
      time: st.time,
      kills: st.kills,
      gold: st.goldCollected,
      secrets: st.secrets,
      secretsTotal: st.secretsTotal,
      bestCombo,
      score: this.score,
    });
    const record = this.submitScore();
    // F4 (S10) bölüm yıldızları: ★ hedef süre · ★ 3 kristal · ★ hasarsız
    const f = this.features;
    // Bonus bölümde 2. yıldız kristal yerine ALTIN (bonus bölümde kristal yok)
    const bonusLevel = this._isBonus();
    if (bonusLevel) victory = false;   // bonus: büyük final / kampanya zaferi yok, bitince Bölüm Seç'e dönülür
    const stars = {
      time: st.time <= (this.level.parTime || 240),
      crystals: bonusLevel ? st.goldCollected >= CONFIG.BONUS.STAR_GOLD : f.crystalTotal > 0 && f.crystalCount >= f.crystalTotal,
      noHit: !(st.hurt > 0),
    };
    const starMask = (stars.time ? 1 : 0) | (stars.crystals ? 2 : 0) | (stars.noHit ? 4 : 0);
    // Başarımlar (hasarsız / hızlı bitirme) yalnız gerçek bölümlerde
    if (this.levelId !== 'test') bus.emit('level:complete', { levelId: this.levelId, time: st.time, noHit: stars.noHit, victory, nightmare: this.nightmare });
    if (this._persists() && g.save.recordStars) g.save.recordStars(this.levelId, starMask);
    // Kâbus: ayrı ilerleme (kendi kilit sırası ve yıldızları); normal kayıt dokunulmaz
    const nm = this.nightmare ? g.save.completeNightmare(this.levelId, starMask) : null;
    if (victory && this._persists()) g.save.clearProgress();
    const chal = this._finishChallenges(victory);
    let bonusGold = 0;
    if (bonusLevel && g.save.markBonusDone(this.levelId)) bonusGold = this.level.bonusGold || 0;
    if (nm && nm.conquered) bonusGold = CONFIG.NIGHTMARE.CONQUER_GOLD;
    if (bonusGold > 0) player.gold += bonusGold;
    // Bölüm Tamamlandı bildirimi: yeni bonus bölüm / Kâbus kampanyası açıldı / Kâbus fethedildi
    let notice = '';
    if (this.bonusAnnounced.length > 0) notice = t('BONUS BOLUM ACILDI!');
    else if (this.nightmare && victory) notice = t('KABUS FETHEDILDI!');
    else if (victory && chal.campaignNew) notice = t('KABUS HIKAYESI ACILDI!');
    const next = this.level.next;
    g.music.stop(0.4);
    const nightTitle = this.nightmare && victory;
    const params = {
      victory,
      record,
      notice,
      nightmare: this.nightmare,
      title: nightTitle
        ? t('KABUS FETHEDILDI!')
        : victory
          ? this.level.victoryTitle || t('ZAFER!')
          : this.nightmare
            ? t('KABUS: BOLUM {n} TAMAM!', { n: levelNumber(this.levelId) })
            : t(this.level.completeTitle || t('BOLUM {n} TAMAMLANDI!', { n: levelNumber(this.levelId) || '' })),
      subtitle: nightTitle
        ? t('TUM BOLUMLER KABUS MODUNDA TAMAMLANDI!')
        : victory
          ? this.level.victoryText || t('TUM BOLUMLER TAMAMLANDI!')
          : bonusGold > 0 && this.level.completeSubtitle
            ? t('{x}  +{n} ALTIN', { x: t(this.level.completeSubtitle), n: bonusGold })
            : t(this.level.completeSubtitle || this.level.title),
      stats: {
        time: st.time,
        kills: st.kills,
        gold: st.goldCollected,
        totalGold: player.gold,
        secrets: st.secrets,
        secretsTotal: st.secretsTotal,
        crystals: this.features.crystalCount,
        crystalsTotal: this.features.crystalTotal,
        stars: this._isCampaign() ? stars : null,
        starGold: bonusLevel,
        parTime: this.level.parTime || 240,
        bestCombo,
        bonus,
        score: this.score,
        completedLevels: Math.min(MAX_LEVELS, Math.max(g.runStats.levels.length, g.save.data.unlocked.length)),
      },
      runStats: victory ? g.runStats : null,
      challenges: chal,
      onContinue: (scene, choice) => {
        if (bonusLevel) {
          g.toLevelSelect(false);   // bonus bitti → Bölüm Seç (kampanyaya devam yok)
          return;
        }
        if (victory || !next) {
          if (choice === 'menu') g.toMenu();
          else if (this.nightmare) g.startNightmare('village');
          else g.newRun('village');
          return;
        }
        // Bölüm geçişinde dükkan: tamamlandı ekranının yerini alır
        scene.game.scenes.replace('shop', {
          player,
          mode: 'transition',
          subtitle: levelInfo(next) ? t('SIRADAKI: BOLUM {n} - {x}', { n: levelInfo(next).num, x: t(levelInfo(next).name) }) : t('YOLA CIKMADAN ONCE HAZIRLAN!'),
          onClose: () => g.gotoLevel(next, { ...player.exportProgress(), score: this.score }),
        });
      },
    };
    // Kampanyanın büyük finali: önce final ara sahnesi, ardından zafer ekranı
    const endingId = this.nightmare ? 'nightmare_end' : 'ending';
    if (victory && this._isCampaign() && g.cutscenes && hasStory(endingId)) {
      g.scenes.push('cutscene', {
        id: endingId,
        character: player.characterId,
        onDone: () => g.scenes.replace('complete', params),
      });
    } else if (this.bossDown && this._isCampaign() && !this.nightmare && g.cutscenes && hasStory(`after_${this.levelId}`)) {
      // F5: boss sonrası kısa sahne, ardından Bölüm Tamamlandı
      g.scenes.push('cutscene', {
        id: `after_${this.levelId}`,
        character: player.characterId,
        onDone: () => g.scenes.replace('complete', params),
      });
    } else {
      g.scenes.push('complete', params);
    }
  }

  // ---------------------------------------------------------------------------
  // Güncelleme
  // ---------------------------------------------------------------------------

  update(dt) {
    const input = this.game.input;
    // Boss sonrası diyalog: dünya donar; Esc / saldırı / zıplama / Enter yazıyı tamamlar, ikinci basış kapatır (duraklatma açılmaz)
    if (this.dialogue) {
      this._updateDialogue(dt);
      return;
    }
    if (this.leaving) {
      this._updateLeaving(dt);
      return;
    }
    if (input.pressed('pause') && this.player.alive) {
      this.game.scenes.push('pause');
      return;
    }

    this.camera.shakeEnabled = this.game.settings.screenShake;
    this.parallax.update(dt);
    if (this.player.alive) this.stats.time += dt;

    // 1) Dünya: platformlar → tuzaklar → oyuncu → arenalar → düşmanlar
    this.level.update(dt, this.player);
    this.hazards.update(dt, this.player);
    this.player.update(dt, this.world);
    for (const a of this.arenas) a.update(dt, { player: this.player, camera: this.camera, spawnEnemy: this.world.spawnEnemy });
    for (const e of this.enemies) e.update(dt, this.world);
    this._separateEnemies();
    // Mini boss dövüşü sırasında bölüm geri sayımı durur (adil: dövüş süreyi yemez)
    if (this.features.timer) this.features.timer.paused = this._miniBossFighting();
    this.features.update(dt);
    this.env.update(dt);
    if (this.script && this.script.update) this.script.update(this, dt);
    this._updateMode(dt);

    // Görünmez arena duvarları
    const arena = this._activeArena();
    if (arena) {
      arena.clampEntity(this.player, this.physics, true);
      for (const e of this.enemies) e.clamped = e.alive ? arena.clampEntity(e, this.physics) : 0;
    } else {
      for (const e of this.enemies) e.clamped = 0;
    }

    for (const d of this.dummies) d.update(dt, this.world);
    for (const b of this.breakables) if (!b.broken) b.update(dt, this.world);
    for (const w of this.walls) if (!w.broken) w.update(dt);
    this.projectiles.update(dt, this.physics);
    if (arena) {
      for (const p of this.projectiles.sources) if (p.alive && arena.outside(p.box)) p.alive = false;
    }

    // 2) Dövüş çözümü (tüm takımlar tek geçişte; takım kuralları CombatSystem'de)
    const sources = [...this.player.activeSources(), ...this.projectiles.sources, ...this.env.sources()];
    for (const e of this.enemies) for (const s of e.activeSources()) sources.push(s);
    const targets = [...this.enemies, ...this.dummies, ...this.breakables, ...this.walls, ...this.features.targets(), ...this.env.targets(), this.player];
    this.combat.resolve(sources, targets);
    this.player.clearPendingSources();
    this.projectiles.sweep();
    this.breakables = this.breakables.filter((b) => !b.broken);
    this.walls = this.walls.filter((w) => !w.broken);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].removed) this.enemies.splice(i, 1);
    }

    // 3) Loot ve efektler
    if (this.bossDown) this.pickups.pullCoins();   // boss sonrasi altinlar diyalog / zafer oncesi otomatik toplanir
    this.pickups.update(dt, this.world, this.player);
    this.particles.update(dt);
    this.numbers.update(dt);
    this.combo.update(dt);
    this.stats.bestCombo = Math.max(this.stats.bestCombo, this.combo.count);

    for (const s of this.level.secrets) {
      if (s.justFound) {
        s.justFound = false;
        this.stats.secrets++;
        this.score += SC.SECRET;
        this._showBanner(t('GIZLI ODA BULUNDU!'));
        bus.emit('secret:found', { secret: s });
      }
    }

    // 4) Dükkan / çıkış etkileşimi
    this._updateInteractions();

    // Test haritası bayrağı
    const goal = this.level.goal;
    if (!this.goalReached && goal && aabbOverlap(this.player, goal)) {
      this.goalReached = true;
      this._showBanner(t('TEST HARITASI TAMAMLANDI!'));
      bus.emit('level:goal', {});
    }

    // Boss sonrası diyalog sırası (ölüm animasyonu için kısa gecikme); oyuncu öldüyse vazgeçilir
    const q = this.dialogueQueue;
    if (q) {
      q.t -= dt;
      // Ana boss: yerdeki altinlar toplanana dek (en fazla COIN_WAIT sn) diyalog acilmaz
      if (q.t <= 0 && this.bossDown && this.pickups.hasCoins() && this.player.alive && (q.wait = (q.wait || 0) + dt) < COIN_WAIT) {
        // bekle
      } else if (q.t <= 0) {
        this.dialogueQueue = null;
        if (this.player.alive) this._openDialogue(q);
        else if (q.arena) q.arena.hold = false;
      }
    }

    // Zafer sekansı (boss sonrası)
    if (this.victoryTimer > 0 && this.player.alive && !this.dialogueQueue) {
      this.victoryTimer -= dt;
      if (this.victoryTimer <= 0 && !this.victoryShown) {
        this.pickups.creditCoins(this.player);   // toplanamayan altin kalmasin
        this.victoryShown = true;
        this.leaving = true;
        this.leaveTimer = 0;
        this._showComplete(!this.level.next);
      }
    }

    // Ölüm → kısa bekleme, sonra Game Over ekranı
    if (!this.player.alive && !this.gameOverShown) {
      this.deathTimer -= dt;
      if (this.deathTimer <= 0) {
        this.gameOverShown = true;
        this._onPlayerDeathGameOver();
      }
    }

    this._powerAura(dt);
    this.camera.update(dt);
    this._tickUi(dt);
    const boss = this._boss();
    this.bossBarAlpha = Math.max(0, Math.min(1, this.bossBarAlpha + (boss ? dt * 3 : -dt * 2)));
    this.hud.update(dt);
  }

  /** Kapı açıldıktan sonra: oyuncu içeri yürür ve kaybolur, ardından tamamlandı ekranı. */
  _updateLeaving(dt) {
    this.parallax.update(dt);
    this.level.update(dt, null);
    this.hazards.update(dt);
    this.particles.update(dt);
    this.camera.update(dt);
    this._tickUi(dt);
    if (this.leaveTimer <= 0) return;
    this.leaveTimer -= dt;
    const p = this.player;
    const ex = this.level.exit;
    if (ex) {
      p.savePrev();
      const cx = ex.x + ex.w / 2;
      p.x += Math.sign(cx - p.cx) * Math.min(Math.abs(cx - p.cx), 50 * dt);
      p.anim.update(dt);
    }
    // F5: kahraman karanlık kapı aralığında kaybolur, ardından kapı kapanır (toz + sarsıntı)
    if (this.exitByDoor && !this.exitHidden && EXIT_TIME - this.leaveTimer >= EXIT_FADE_END) {
      this.exitHidden = true;
      this.doorOpen = false;
      if (ex) this.particles.dust(ex.x + ex.w / 2, ex.y + ex.h, 6, 12);
      this.camera.addTrauma(0.18);
      bus.emit('door:close', { x: ex ? ex.x + ex.w / 2 : p.cx, y: ex ? ex.y + ex.h : p.bottom });
    }
    // Kapıdan çıkış: kampanyanın son bölümüyse zafer ekranı
    if (this.leaveTimer <= 0) this._showComplete(!this.level.next);
  }

  _tickUi(dt) {
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    if (this.toast) {
      // Sirada bekleyen varsa mevcut bildirim biraz hizli biter (kuyruk geride kalmasin)
      this.toast.t -= this.toastQueue.length ? dt * 1.6 : dt;
      if (this.toast.t <= 0) this.toast = this.toastQueue.shift() || null;
    }
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.whiteFlash = Math.max(0, this.whiteFlash - dt);
    this.hudFlash.gold = Math.max(0, this.hudFlash.gold - dt);
    this.hudFlash.ammo = Math.max(0, this.hudFlash.ammo - dt);
  }

  frozenUpdate(dt) {
    this.camera.frozenUpdate(dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.whiteFlash = Math.max(0, this.whiteFlash - dt);
  }

  _onPlayerDeathGameOver() {
    const record = this.submitScore();
    this.game.scenes.push('gameover', { onRetry: () => this.restart(), stats: { ...this._runTotals(), record } });
  }

  _boss() {
    if (this.modeBoss && !this.modeBoss.removed) return this.modeBoss;
    for (const a of this.arenas) {
      if (a.isBoss && a.boss && !a.boss.removed && a.state === 'active') return a.boss;
    }
    // Mini ara bosslar: kendi adıyla aynı boss barı (dalga arenası içinde de çıkabilir)
    for (const e of this.enemies) if (e.isMiniBoss && e.alive && !e.removed) return e;
    return null;
  }

  /** Canlı bir mini boss var mı (liman sayacı bu süre durur). */
  _miniBossFighting() {
    return this.enemies.some((e) => e.isMiniBoss && e.alive && !e.removed);
  }

  // ---------------------------------------------------------------------------
  // Çizim
  // ---------------------------------------------------------------------------

  render(r, alpha) {
    const cam = this.camera.view(alpha);
    const sx = this.camera.shakeX;
    const sy = this.camera.shakeY;
    this._renderView = { x: cam.x, y: cam.y, sx, sy }; // HUD balonlari dunya katmaniyla ayni kaydirmayi kullanir

    this.parallax.draw(r, cam.x, cam.y, sx, sy, alpha);

    r.pushWorld(cam.x, cam.y, sx, sy);
    // F4: bölüm betiği dünyayı yatırabilir (batan gemi) — ekran merkezi etrafında döndürme
    if (this.roll) {
      const ccx = cam.x + r.width / 2;
      const ccy = cam.y + r.height / 2;
      r.ctx.translate(ccx, ccy);
      r.ctx.rotate(this.roll);
      r.ctx.translate(-ccx, -ccy);
    }
    this.tiles.draw(r, cam.x, cam.y);
    this.hazards.renderBack(r, cam.x, r.width);
    this._drawDecor(r, cam);
    // Betik 'renderBehind': dükkanın ARKASINDA kalan dekor (ör. Bölüm 12 Milo'nun kamyoneti)
    if (this.script && this.script.renderBehind) this.script.renderBehind(r, this, cam);
    this._drawShops(r);
    this._drawExit(r);
    this._drawSigns(r);
    this._drawGoal(r);
    this.particles.render(r, 'back');
    for (const w of this.walls) w.render(r);
    // F5: betik arka katmanı (ev cepheleri, pano, ray) hedeflerin / kristallerin ARKASINDA kalır
    if (this.script && this.script.renderBack) this.script.renderBack(r, this, cam);
    this.features.renderBack(r);
    for (const b of this.breakables) b.render(r, alpha);
    this.pickups.render(r, alpha);
    this.env.render(r, alpha);
    for (const p of this.level.platforms) p.render(r, alpha, sprites);
    for (const d of this.dummies) d.render(r, alpha);
    // Ölüler arkada, canlılar önde; boss en arkada (büyük gövde)
    const sorted = [...this.enemies].sort((a, b) => (BIG_BOSS.has(a.type) ? -1 : 0) - (BIG_BOSS.has(b.type) ? -1 : 0) || (a.alive ? 1 : 0) - (b.alive ? 1 : 0));
    for (const e of sorted) e.render(r, alpha);
    if (this.exitByDoor) {
      // F5: kapıdan çıkış — önce yürür, sonra kapı aralığında solarak kaybolur; kapı kapanınca hiç çizilmez
      const el = EXIT_TIME - this.leaveTimer;
      if (!this.exitHidden) {
        const k = Math.max(0, Math.min(1, (el - EXIT_FADE_START) / (EXIT_FADE_END - EXIT_FADE_START)));
        this.player.fadeAlpha = 1 - k;
        this.player.render(r, alpha);
        this.player.fadeAlpha = 1;
      }
    } else if (!(this.leaving && this.leaveTimer > 0 && this.leaveTimer < 0.35)) this.player.render(r, alpha);
    this.env.renderCarry(r, alpha);
    this.projectiles.render(r, alpha);
    for (const e of this.enemies) if (e.renderRockets) e.renderRockets(r, alpha, this.game.time);
    this.hazards.render(r, alpha, sprites, cam.x, r.width);
    if (this.script && this.script.renderWorld) this.script.renderWorld(r, this, cam);
    this.particles.render(r, 'front');
    this.features.renderFront(r, alpha, cam);
    this.tiles.drawSecrets(r, cam.x, cam.y);
    this._drawPrompts(r);
    this.numbers.render(r);

    if (this.game.debug) this._drawWorldDebug(r, cam);
    r.popWorld();

    if (this.script && this.script.renderScreen) this.script.renderScreen(r, this, cam);
    // Kâbus: hafif kırmızı-mor ton + kenarlarda karanlık (Palette.js renkleri)
    if (this.nightmare) {
      r.fadeOverlay(0.11 + Math.sin(this.game.time * 1.6) * 0.02, PAL.nightmareTint);
      r.rect(0, 0, r.width, 2, PAL.nightmareBlood);
      r.rect(0, r.height - 2, r.width, 2, PAL.nightmareBlood);
    }
    if (this.hurtFlash > 0) r.flash(PAL.bandana, this.hurtFlash * 2);
    if (this.whiteFlash > 0) r.flash(PAL.white, this.whiteFlash * 2.5);
    this._drawHud(r);
  }

  /** Kale dekorları: animasyonlu meşaleler, zincirler, sancaklar, pencereler. */
  _drawDecor(r, cam) {
    const t = this.game.time;
    for (const d of this.level.decor) {
      if (d.x + 32 < cam.x || d.x - 32 > cam.x + r.width) continue;
      switch (d.type) {
        case 'torch': {
          const k = (d.x * 0.013) % 1;
          // Sıcak ışık halesi (titrer)
          const flick = Math.sin(t * 11 + k * 20) * 0.5 + Math.sin(t * 17 + k * 9) * 0.5;
          r.setAlpha(0.13 + flick * 0.03);
          r.circle(d.x + 8, d.y + 2, 20 + Math.round(flick), PAL.torchFlame);
          r.setAlpha(0.1);
          r.circle(d.x + 8, d.y + 2, 12, PAL.torchCore);
          r.setAlpha(1);
          const br = sprites.get('deco_torch');
          r.sprite(br.img, d.x + 4, d.y + 4);
          const f = sprites.get(`torch_f${Math.floor(t * 10 + k * 3) % 3}`);
          r.sprite(f.img, d.x + 4, d.y - 5);
          break;
        }
        case 'chain': {
          const s = sprites.get('deco_chain');
          const sway = Math.round(Math.sin(t * 1.3 + d.x) * 0.6);
          for (let y = 0; y < d.len; y += 8) r.sprite(s.img, d.x + 5 + (y > d.len / 2 ? sway : 0), d.y + y);
          // Uçta çengel
          r.rect(d.x + 6 + sway, d.y + d.len, 4, 2, PAL.ironDark);
          r.rect(d.x + 9 + sway, d.y + d.len - 2, 1, 3, PAL.ironDark);
          break;
        }
        case 'banner':
          r.sprite(sprites.get('deco_banner').img, d.x + 1, d.y);
          break;
        case 'window':
          r.sprite(sprites.get('deco_window').img, d.x, d.y);
          break;
        case 'pipe': {
          // Kanalizasyon borusu ağzı (duvardan çıkan halka + sızan balçık)
          r.rect(d.x, d.y, 32, 30, PAL.pipeDark);
          r.rect(d.x + 2, d.y + 2, 28, 26, PAL.pipe);
          r.rect(d.x + 2, d.y + 2, 28, 2, PAL.pipeLight);
          r.rect(d.x + 6, d.y + 6, 20, 18, PAL.sewerSky[0]);
          r.rect(d.x + 6, d.y + 6, 20, 2, PAL.black);
          r.rect(d.x + 12, d.y + 24, 6, 4, PAL.slime);
          const drip = (t * 0.8 + d.x * 0.01) % 1;
          r.rect(d.x + 14, d.y + 28 + Math.round(drip * 30), 2, 3, PAL.slime);
          break;
        }
        case 'drip': {
          // Tavandan damlayan balçık (döngüsel)
          const k = (t * 0.7 + d.x * 0.013) % 1;
          r.rect(d.x + 7, d.y, 3, 3, PAL.slimeDark);
          r.rect(d.x + 8, d.y + 3 + Math.round(k * 140), 1, 3, PAL.slime);
          break;
        }
        case 'wheel': {
          // Tren tekerleği: dönen jant çubuğu (tren hareket hissi)
          const s = sprites.get('train_wheel');
          r.sprite(s.img, d.x, d.y + 12);
          const a = t * 14 + d.x;
          const cx = d.x + 8;
          const cy = d.y + 20;
          r.rect(cx + Math.round(Math.cos(a) * 5) - 1, cy + Math.round(Math.sin(a) * 5) - 1, 3, 3, PAL.rivet);
          r.rect(d.x - 2, d.y + 19, 20, 2, PAL.hullDeep);   // biyel kolu
          break;
        }
        case 'coupling':
          r.rect(d.x - 4, d.y + 2, 40, 4, PAL.hullDeep);
          r.rect(d.x - 4, d.y + 2, 40, 1, PAL.hullDark);
          r.rect(d.x + 12, d.y, 8, 8, PAL.hullDark);
          break;
        case 'cabRecess': {
          // Lokomotif kabin kapısı girintisi: koyu çelik paneller, perçinler, kırmızı zırh şeridi,
          // üstte gölge ve yan kenarlarda iç yüzey — gövde (train_hull) ile aynı palet
          const W = d.w * TS;
          const Hh = d.h * TS;
          r.rect(d.x, d.y, W, Hh, PAL.hullDeep);
          for (let i = 0; i < d.w; i++) {
            const px = d.x + i * TS + 2;
            r.rect(px, d.y + 4, TS - 4, Hh - 6, PAL.hullDark);
            r.rect(px, d.y + 4, TS - 4, 1, PAL.hull);
            for (const py of [d.y + 7, d.y + Hh - 6]) {
              r.pixel(px + 1, py, PAL.rivet);
              r.pixel(px + TS - 6, py, PAL.rivet);
            }
          }
          r.rect(d.x, d.y + 22, W, 2, PAL.armorRed);
          r.rect(d.x, d.y + 22, W, 1, PAL.armorRedLight);
          // Derinlik: üstte gölge, yanlarda koyu iç kenar, tabanda eşik
          r.setAlpha(0.55);
          r.rect(d.x, d.y, W, 5, PAL.outline);
          r.setAlpha(1);
          r.rect(d.x, d.y, 2, Hh, PAL.hullDeep);
          r.rect(d.x + W - 2, d.y, 2, Hh, PAL.outline);
          r.rect(d.x, d.y + Hh - 2, W, 2, PAL.hullDark);
          break;
        }
        case 'gear': {
          // Paket B fabrika: duvarda dönen büyük dişli (8 diş)
          const cx = d.x + 8;
          const cy = d.y + 8;
          const R = d.r || 12;
          const a0 = t * (d.dir || 1) * 1.4;
          r.circle(cx, cy, R, PAL.steelDeep);
          for (let i = 0; i < 8; i++) {
            const a = a0 + (i * Math.PI) / 4;
            r.rect(cx + Math.round(Math.cos(a) * (R + 1)) - 2, cy + Math.round(Math.sin(a) * (R + 1)) - 2, 4, 4, PAL.steelDeep);
          }
          r.circle(cx, cy, R - 3, PAL.steelDark);
          r.circle(cx, cy, 3, PAL.steel);
          r.rect(cx + Math.round(Math.cos(a0) * (R - 6)) - 1, cy + Math.round(Math.sin(a0) * (R - 6)) - 1, 2, 2, PAL.steelLight);
          break;
        }
        case 'throne': {
          // Paket B: İmparator tahtı (arka plan)
          r.rect(d.x, d.y, 40, 56, PAL.obsidianDark);
          r.rect(d.x + 4, d.y + 4, 32, 52, PAL.carpetDark);
          r.rect(d.x, d.y, 40, 3, PAL.impGold);
          for (let i = 0; i < 5; i++) r.rect(d.x + 2 + i * 8, d.y - 6 - (i === 2 ? 4 : 0), 4, 6 + (i === 2 ? 4 : 0), PAL.impGold);
          r.rect(d.x - 4, d.y + 36, 48, 6, PAL.impGoldDark);
          r.rect(d.x - 4, d.y + 36, 48, 1, PAL.impGold);
          r.rect(d.x + 16, d.y + 12, 8, 8, PAL.impGold);
          r.rect(d.x + 18, d.y + 14, 4, 4, PAL.bandana);
          break;
        }
        case 'obelisk': {
          // Paket C Çöl Harabeleri: altın tepeli dikilitaş
          r.rect(d.x + 2, d.y, 12, 48, PAL.sandstone);
          r.rect(d.x + 2, d.y, 3, 48, PAL.sandstoneLight);
          r.rect(d.x + 11, d.y, 3, 48, PAL.sandstoneDark);
          for (let i = 0; i < 6; i++) r.rect(d.x + 2 + i, d.y - 6 + i, 12 - i * 2, 1, PAL.impGold);
          for (let y = d.y + 8; y < d.y + 42; y += 8) r.rect(d.x + 6, y, 4, 2, PAL.sandstoneDeep);
          r.rect(d.x, d.y + 44, 16, 4, PAL.sandstoneDark);
          break;
        }
        case 'bollard': {
          // Paket C Gece Limanı: iskele babası
          r.rect(d.x + 3, d.y + 8, 10, 8, PAL.pierDark);
          r.rect(d.x + 1, d.y + 6, 14, 3, PAL.pier);
          r.rect(d.x + 1, d.y + 6, 14, 1, PAL.pierLight);
          r.rect(d.x + 4, d.y + 11, 8, 2, PAL.rope);
          break;
        }
        case 'craneHook': {
          // Paket C Gece Limanı: sallanan vinç kancası
          const len = d.len || 40;
          const sw = Math.round(Math.sin(t * 1.4 + d.x * 0.03) * 1.5);
          r.rect(d.x + 7 + sw, d.y, 2, len, PAL.pierDark);
          r.rect(d.x + 4 + sw, d.y + len, 8, 5, PAL.hazard);
          r.rect(d.x + 6 + sw, d.y + len + 5, 4, 4, PAL.pierLight);
          r.rect(d.x + 5 + sw, d.y + len + 8, 3, 2, PAL.pierLight);
          break;
        }
        case 'crystal': {
          // Paket C Buzul Zirvesi: parlayan buz kristali
          const glow = 0.1 + 0.05 * Math.sin(t * 4 + d.x);
          r.setAlpha(glow);
          r.circle(d.x + 8, d.y + 8, 12, PAL.ice);
          r.setAlpha(1);
          r.rect(d.x + 6, d.y + 2, 4, 14, PAL.ice);
          r.rect(d.x + 7, d.y, 2, 16, PAL.iceLight);
          r.rect(d.x + 2, d.y + 7, 4, 9, PAL.iceMid);
          r.rect(d.x + 10, d.y + 6, 4, 10, PAL.iceDark);
          r.pixel(d.x + 7, d.y + 1, PAL.white);
          break;
        }
        case 'neonSign': {
          // Paket C Neon Çatılar: titreşen neon tabela
          const c1 = d.alt ? PAL.neonCyan : PAL.neonPink;
          const c2 = d.alt ? PAL.neonPink : PAL.neonCyan;
          const blink = Math.floor(t * 6 + d.x) % 7 !== 0;
          r.rect(d.x, d.y, 24, 14, PAL.neonBack);
          r.rect(d.x - 1, d.y - 1, 26, 1, blink ? c1 : PAL.neonWall);
          r.rect(d.x - 1, d.y + 14, 26, 1, blink ? c1 : PAL.neonWall);
          r.rect(d.x - 1, d.y, 1, 14, blink ? c1 : PAL.neonWall);
          r.rect(d.x + 24, d.y, 1, 14, blink ? c1 : PAL.neonWall);
          if (blink) {
            r.setAlpha(0.16);
            r.circle(d.x + 12, d.y + 7, 16, c1);
            r.setAlpha(1);
            r.rect(d.x + 3, d.y + 4, 8, 2, c2);
            r.rect(d.x + 13, d.y + 4, 8, 2, PAL.white);
            r.rect(d.x + 5, d.y + 8, 14, 2, c1);
          }
          break;
        }
        case 'mineCart': {
          // Paket D Volkanik Maden: magma cevheri dolu demir maden vagonu
          r.rect(d.x + 2, d.y + 4, 20, 3, PAL.magmaGlow);
          r.rect(d.x + 5, d.y + 2, 6, 3, PAL.lavaLight);
          r.rect(d.x + 13, d.y + 3, 5, 2, PAL.yellow);
          r.rect(d.x, d.y + 6, 24, 9, PAL.basaltDark);
          r.rect(d.x, d.y + 6, 24, 2, PAL.railSteelLight);
          r.rect(d.x + 3, d.y + 9, 18, 4, PAL.basalt);
          r.circle(d.x + 6, d.y + 15, 2, PAL.railSteel);
          r.circle(d.x + 18, d.y + 15, 2, PAL.railSteel);
          break;
        }
        case 'bioPod': {
          // Paket D Biyo-Laboratuvar: yeşil cam numune kapsülü (dalga başlayınca kırılır)
          r.rect(d.x, d.y, 20, 4, PAL.bioWallDark);
          r.rect(d.x + 1, d.y, 18, 1, PAL.bioWallLight);
          r.rect(d.x, d.y + 32, 20, 4, PAL.bioWallDark);
          r.rect(d.x + 1, d.y + 32, 18, 1, PAL.bioWallLight);
          if (d.broken) {
            r.rect(d.x + 2, d.y + 4, 16, 28, '#0c1614');
            // Kırık cam dişleri
            r.rect(d.x + 2, d.y + 4, 3, 6, PAL.bioGreenLight);
            r.rect(d.x + 14, d.y + 4, 4, 5, PAL.bioGreen);
            r.rect(d.x + 3, d.y + 26, 4, 6, PAL.bioGreen);
            r.rect(d.x + 13, d.y + 27, 5, 5, PAL.bioGreenLight);
            r.rect(d.x + 4, d.y + 34, 12, 2, PAL.acid);
          } else {
            const bob = Math.round(Math.sin(t * 3 + d.x * 0.05) * 1.5);
            r.setAlpha(0.18);
            r.circle(d.x + 10, d.y + 18, 15, PAL.bioGreen);
            r.setAlpha(1);
            r.rect(d.x + 2, d.y + 4, 16, 28, PAL.bioGlassDark);
            r.rect(d.x + 4, d.y + 5, 12, 26, PAL.bioGreenDark);
            r.rect(d.x + 6, d.y + 11 + bob, 8, 13, '#102820');
            r.rect(d.x + 7, d.y + 13 + bob, 2, 2, PAL.yellow);
            r.rect(d.x + 11, d.y + 13 + bob, 2, 2, PAL.yellow);
            r.rect(d.x + 4, d.y + 6, 2, 24, PAL.bioGreenLight);
          }
          break;
        }
        case 'spaceWindow': {
          // Paket D Uzay İstasyonu: yıldızlı uzay gözlem penceresi
          r.rect(d.x, d.y, 28, 18, PAL.stationDark);
          r.rect(d.x + 2, d.y + 2, 24, 14, PAL.spaceSky[0]);
          r.rect(d.x + 6, d.y + 5, 1, 1, PAL.starBright);
          r.rect(d.x + 18, d.y + 4, 1, 1, PAL.white);
          r.rect(d.x + 12, d.y + 11, 1, 1, PAL.starDim);
          r.circle(d.x + 21, d.y + 12, 3, PAL.planetRim);
          r.rect(d.x + 13, d.y + 2, 2, 14, PAL.stationDark);
          r.rect(d.x, d.y, 28, 1, PAL.stationTrim);
          break;
        }
        case 'reactorPillar': {
          // Paket D Omega Reaktör: nabız atan mor/kırmızı enerji sütunu
          const hot = Math.floor(t * 5 + d.x * 0.02) % 2 === 0;
          r.rect(d.x + 2, d.y, 12, 48, PAL.omegaArmorDark);
          r.rect(d.x + 4, d.y, 8, 48, PAL.omegaArmor);
          r.rect(d.x + 6, d.y + 2, 4, 44, hot ? PAL.omegaRed : PAL.omegaPurple);
          r.rect(d.x + 7, d.y + 2, 2, 44, PAL.omegaCoreLight);
          for (let py = d.y + 8; py < d.y + 44; py += 12) {
            r.rect(d.x + 1, py, 14, 3, PAL.omegaArmorLight);
          }
          break;
        }
        default:
          break;
      }
    }
  }

  /** Kale görünümlü tezgah / kapı kullanan temalar. */
  get _castleLook() {
    return this.level.theme === 'castle' || this.level.theme === 'imperial_citadel';
  }

  _drawShops(r) {
    const castle = this._castleLook;
    const t = this.game.time;
    for (const s of this.level.shops) {
      const stall = sprites.get(castle ? 'shop_stallCastle' : 'shop_stall');
      const near = this.nearShop === s;
      // Satıcı tezgahın arkasında (oyuncu yaklaşınca el sallar)
      const mf = near ? (Math.floor(t * 4) % 2 ? 2 : 0) : Math.floor(t * 1.5) % 2;
      const m = sprites.get(`merchant${mf}`);
      r.sprite(m.img, s.x - 10, s.y - 42);
      r.sprite(stall.img, s.x - stall.w / 2, s.y - stall.h + 1);
    }
  }

  _drawExit(r) {
    const ex = this.level.exit;
    if (!ex) return;
    const castle = this._castleLook;
    const key = this.doorOpen ? (castle ? 'door_openCastle' : 'door_open') : castle ? 'door_closedCastle' : 'door_closed';
    const s = sprites.get(key);
    r.sprite(s.img, ex.x, ex.y + ex.h - s.h + 1);
    // F1: hedefler bitene dek kapıda zincir + asma kilit
    if (!this.features.exitOpen) {
      const cx = ex.x + ex.w / 2;
      const cy = ex.y + 24;
      r.rect(ex.x + 2, cy - 1, ex.w - 4, 2, PAL.cellBar);
      r.rect(ex.x + 2, cy - 1, ex.w - 4, 1, PAL.cellBarLight);
      r.rect(cx - 4, cy - 2, 8, 7, PAL.goldDark);
      r.rect(cx - 3, cy - 5, 6, 3, PAL.gold);
      r.rect(cx - 2, cy - 4, 4, 2, PAL.goldDark);
      r.rect(cx - 1, cy + 1, 2, 2, PAL.outline);
    }
    // Kapı üstü meşaleleri (köyde fener)
    const t = this.game.time;
    [-6, ex.w + 2].forEach((dx, k) => {
      r.rect(ex.x + dx, ex.y + 14, 4, 6, PAL.ironDark);
      const f = sprites.get(`torch_f${(Math.floor(t * 10) + k) % 3}`);
      r.sprite(f.img, ex.x + dx - 2, ex.y + 5);
    });
  }

  /** Etkileşim ipuçları: dükkan ve kapı üstünde zıplayan "W" balonu. */
  _drawPrompts(r) {
    if (this.leaving || !this.player.alive) return;
    const tm = this.game.time;
    const bob = Math.round(Math.sin(tm * 6) * 1.5);
    const touch = this.game.input.lastDevice === 'touch';
    const draw = (x, y, label) => {
      const w = touch ? label.length * 4 + 6 : label.length * 4 + 14;
      r.rect(x - w / 2 - 1, y - 1 + bob, w + 2, 11, PAL.outline);
      r.rect(x - w / 2, y + bob, w, 9, PAL.white);
      if (touch) {
        r.text(label, x - w / 2 + 3, y + 2 + bob, PAL.ink);
      } else {
        r.rect(x - w / 2 + 2, y + 1 + bob, 7, 7, PAL.ink);
        r.text('W', x - w / 2 + 4, y + 2 + bob, PAL.white);
        r.text(label, x - w / 2 + 11, y + 2 + bob, PAL.ink);
      }
      r.rect(x - 1, y + 9 + bob, 3, 2, PAL.white);
    };
    if (this.nearShop) draw(this.nearShop.x, this.nearShop.y - 72, t('DUKKAN'));
    else if (this.nearExit) draw(this.level.exit.x + this.level.exit.w / 2, this.level.exit.y - 14, this.features.exitOpen ? t('GIR') : t('KILITLI'));
    else {
      const ep = this.env.prompt();
      if (ep) draw(ep.x, ep.y, ep.label);
    }
  }

  _drawSigns(r) {
    for (const s of this.level.signs) {
      r.text(s.text, s.x, s.y, PAL.white, { align: 'center', shadow: PAL.outline });
    }
  }

  _drawGoal(r) {
    const g = this.level.goal;
    if (!g) return;
    const t = this.game.time;
    r.rect(g.x + 5, g.y, 2, g.h, PAL.metalDark);
    r.rect(g.x + 5, g.y, 1, g.h, PAL.metal);
    r.rect(g.x + 3, g.y + g.h - 3, 6, 3, PAL.stoneDark);
    r.circle(g.x + 6, g.y - 1, 2, PAL.gold);
    for (let i = 0; i < 12; i++) {
      const off = Math.round(Math.sin(t * 6 + i * 0.6) * 1.2);
      r.rect(g.x + 7 + i, g.y + 2 + off, 1, 8 - Math.floor(i / 3), i % 4 < 2 ? PAL.bandana : PAL.bandanaShade);
    }
  }

  _drawHud(r) {
    // Arena: dalga bilgisi + GO oku (HUD'ın altında kalır)
    for (const a of this.arenas) {
      a.renderWaveInfo(r);
      a.renderHud(r, this.game.time);
    }
    this.hud.render(r);
    if (this.features) this.features.renderCompass(r, this.camera);
    this._drawModeHud(r);

    if (this.toast) {
      const a = Math.min(1, this.toast.t * 4);
      r.setAlpha(a);
      PixelFont.draw(r, this.toast.text, r.width / 2, 146, PAL.white, { align: 'center', outline: PAL.outline });
      r.setAlpha(1);
    }

    if (this.banner) {
      const a = Math.min(1, this.banner.t * 3);
      r.setAlpha(a);
      r.rect(0, 90, r.width, 21, 'rgba(20,12,28,0.7)');
      r.rect(0, 90, r.width, 1, PAL.goldDark);
      r.rect(0, 110, r.width, 1, PAL.goldDark);
      PixelFont.draw(r, this.banner.text, r.width / 2, 94, PAL.gold, { align: 'center', outline: PAL.outline, scale: 2 });
      r.setAlpha(1);
    }

    // Köylü / esir konuşma balonları afiş ve toast'un ÜSTÜNDE (okunabilir kalsın)
    this.speechRects = this.features ? this.features.renderSpeechBubbles(r, this._renderView || { x: this.camera.x, y: this.camera.y, sx: 0, sy: 0 }, this.player) : [];

    // Boss sonrası konuşma kutusu (her şeyin üstünde)
    if (this.dialogue) this.dialogue.render(r, sprites, this.game.time);
  }

  _drawWorldDebug(r, cam) {
    this.player.drawDebug(r);
    for (const e of this.enemies) if (e.alive) e.drawDebug(r);
    for (const d of this.dummies) if (d.alive) d.drawDebug(r);
    for (const b of this.breakables) b.drawDebug(r);
    for (const w of this.walls) w.drawDebug(r);
    for (const a of this.arenas) a.drawDebug(r);
    this.projectiles.drawDebug(r);
    this.pickups.drawDebug(r);
    this.hazards.drawDebug(r, cam.x, cam.y);
    this.features.drawDebug(r);
    for (const p of this.level.platforms) p.drawDebug(r);
    for (const s of this.level.secrets) {
      r.strokeRect(s.tx * TS, s.ty * TS, s.tw * TS, s.th * TS, '#feae34');
    }
    for (const s of this.level.shops) r.strokeRect(s.x - SHOP_RANGE, s.y - 30, SHOP_RANGE * 2, 30, '#2ce8f5');
    if (this.level.exit) {
      const e = this.level.exit;
      r.strokeRect(e.x, e.y, e.w, e.h, '#63c74d');
    }
    if (this.level.goal) {
      const g = this.level.goal;
      r.strokeRect(g.x, g.y, g.w, g.h, '#f4f0ff');
    }
    const ls = this.player.lastSafe;
    r.strokeRect(ls.x, ls.y, this.player.w, this.player.h, 'rgba(99,199,77,0.5)');
    const dz = this.camera.deadzone;
    r.strokeRect(
      this.camera.goalX + r.width / 2 - dz.w / 2,
      this.camera.goalY + r.height / 2 - dz.h / 2,
      dz.w,
      dz.h,
      'rgba(254,174,52,0.6)'
    );
    for (const e of this.enemies) {
      r.text(e.sm.current.toUpperCase(), e.cx, e.y - 14, '#2ce8f5', { align: 'center' });
    }
  }

  debugLines() {
    const c = this.camera;
    const a = this._activeArena();
    const u = this.player.upgrades;
    return [
      ...this.player.debugLines(),
      `LEVEL ${this.levelId.toUpperCase()}  THEME ${this.level.theme.toUpperCase()}  GOLD ${this.player.gold}  UPG ${u.hp}/${u.melee}/${u.ranged}`,
      `CAM ${c.x.toFixed(0)},${c.y.toFixed(0)}  TRAUMA ${c.trauma.toFixed(2)}  LOCK ${c.lockRect ? 1 : 0}`,
      `PART ${this.particles.count}  LOOT ${this.pickups.count}  PROJ ${this.projectiles.sources.length}  ENEMY ${this.enemies.length}`,
      `COMBO ${this.combo.count} X${this.combo.multiplier.toFixed(1)}  BEST ${this.combo.best}`,
      `ARENA ${a ? `${a.id} W${a.waveIndex + 1}/${a.totalWaves}` : '-'}`,
    ];
  }
}
