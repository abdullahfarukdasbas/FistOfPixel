// SONSUZ HAYATTA KALMA MODU (Paket E — SurvivalMode).
// - Çok katlı geniş tek arena (36×16 tile, çok kademeli platformlar, 2 zıplama pedi, periyodik düşen sandıklar).
// - Sonsuz dalga sistemi: her dalgada düşman sayısı ve çeşidi artar (Haydut, Nişancı, Kalkanlı, Ninja, Bombacı, Dron).
// - Her 3 dalgada bir 10 saniyelik mola + doğrudan açılan Dükkan fırsatı.
// - Her 5 dalgada bir rastgele Ara Boss veya Boss sahneye iner.
// - Üst HUD'da DALGA: N ve kalan düşman sayacı görünür; ölünce en yüksek dalga ve skor kaydedilir.

import { CONFIG } from '../../config.js';
import { LevelScene } from '../../scenes/LevelScene.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { Breakable, BREAKABLE_DEFS } from '../../entities/Breakable.js';
import { sprites } from '../../gfx/SpriteFactory.js';
import { PAL } from '../../gfx/Palette.js';
import { PixelFont } from '../../ui/PixelFont.js';
import { rng, clamp } from '../../core/MathUtil.js';
import { t } from '../../core/i18n.js';

const TS = CONFIG.PHYSICS.TILE;
const SV = CONFIG.SURVIVAL;
const COLS = 36;
const ROWS = 16;

function buildSurvivalArena() {
  const L = new Level(COLS, ROWS, 'survival');
  L.title = t('HAYATTA KALMA ARENASI');
  L.theme = 'neon_city';
  L.next = null;

  // Ana zemin ve yan sınır duvarları
  L.fill(0, 12, COLS - 1, ROWS - 1, T.GROUND);
  L.fill(0, 0, 0, 11, T.STONE);
  L.fill(COLS - 1, 0, COLS - 1, 11, T.STONE);
  L.fillBack(1, 6, COLS - 2, 11, B.STONE);

  // 2 Zıplama Pedi (sol ve sağ kanat)
  L.addJumpPad(6, 12, 545);
  L.addJumpPad(29, 12, 545);

  // Çok katlı tek yönlü platformlar (3 kademe)
  L.fill(9, 9, 13, 9, T.ONEWAY);
  L.fill(22, 9, 26, 9, T.ONEWAY);
  L.fill(15, 7, 20, 7, T.ONEWAY);
  L.fill(3, 5, 7, 5, T.ONEWAY);
  L.fill(28, 5, 32, 5, T.ONEWAY);

  // Atmosferik neon dekorlar
  L.addDecor('neonSign', 4, 8, { alt: false });
  L.addDecor('neonSign', 17, 9, { alt: true });
  L.addDecor('neonSign', 30, 8, { alt: false });
  L.addDecor('reactorPillar', 2, 9);
  L.addDecor('reactorPillar', 33, 9);

  // Başlangıç ikmal sandıkları
  L.place('crate', 11, 9);
  L.place('barrel', 24, 9);

  L.spawn = { x: 18 * TS - 5, y: 12 * TS - 26 };
  L.groundY = 12 * TS;
  return L;
}

export class SurvivalMode extends LevelScene {
  _isCampaign() {
    return false;
  }

  _loadLevel() {
    return buildSurvivalArena();
  }

  _initialMusic() {
    return 'neoncity';
  }

  _onModeEnter(params = {}) {
    this.charId = params.character || this.game.save.selectedCharacter;
    // Arena sınır adaptörü (tüm düşman ve boss'ların duvar algısı için)
    this.arenaAdapter = {
      active: true,
      isBoss: true,
      bounds: { x: TS, y: 0, w: (COLS - 2) * TS, h: ROWS * TS },
      register: () => {},
      clampEntity: (ent) => {
        const minX = TS;
        const maxX = (COLS - 1) * TS - ent.w;
        if (ent.x < minX) {
          ent.x = minX;
          return -1;
        }
        if (ent.x > maxX) {
          ent.x = maxX;
          return 1;
        }
        return 0;
      },
    };

    this.wave = 0;
    this.waveState = 'intro'; // 'intro' | 'fighting' | 'interwave' | 'break'
    this.stateTimer = 1.0;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.crateTimer = SV.CRATE_INTERVAL * 0.65;
    this.player.gold = 25;
  }

  restart() {
    this.game.startSurvival(this.charId);
  }

  submitScore() {
    const best = Math.max(this.stats.bestCombo, this.combo.best);
    return this.game.save.submitSurvival(this.wave, this.score, best);
  }

  get remainingEnemies() {
    let alive = 0;
    for (const e of this.enemies) if (e.alive) alive++;
    return this.spawnQueue.length + alive;
  }

  _poolForWave(w) {
    if (w <= 1) return ['thug', 'thug', 'gunner'];
    if (w === 2) return ['thug', 'gunner', 'ninja', 'bomber'];
    if (w >= 4) return ['thug', 'gunner', 'brute', 'ninja', 'bomber', 'drone', 'shieldbearer', 'volatile', 'hooker', 'medic'];
    return ['thug', 'gunner', 'brute', 'ninja', 'bomber', 'drone'];
  }

  _startWave(n) {
    this.wave = n;
    this.waveState = 'fighting';
    this.level.shops = [];
    this.bossDown = false;
    this.spawnQueue = [];
    this.spawnTimer = 0.25;

    const isBossWave = n % SV.BOSS_EVERY === 0;
    const pool = this._poolForWave(n);

    if (isBossWave) {
      const bossPool = n >= 10 ? ['champion', 'shadow', 'boss', 'emperor', 'omega'] : ['champion', 'shadow', 'boss'];
      const bossType = rng.pick(bossPool);
      this.spawnQueue.push({ type: bossType, isBoss: true });
      const escortCount = Math.min(4, 1 + Math.floor(n / 5));
      for (let i = 0; i < escortCount; i++) {
        this.spawnQueue.push({ type: rng.pick(pool), isBoss: false });
      }
      this._showBanner(t('DALGA {n}: BOSS BASKINI!', { n }), 2.2);
    } else {
      const count = 3 + Math.floor(n * 1.45);
      for (let i = 0; i < count; i++) {
        this.spawnQueue.push({ type: rng.pick(pool), isBoss: false });
      }
      this._showBanner(t('DALGA {n}', { n }), 1.6);
      if (this.game.music.playing !== 'neoncity') this.game.music.play('neoncity');
    }
  }

  _spawnNextFromQueue() {
    const spec = this.spawnQueue.shift();
    if (!spec) return;
    const groundY = 12 * TS;
    let x;
    if (spec.isBoss) {
      x = this.player.cx < (COLS * TS) / 2 ? (COLS - 7) * TS : 7 * TS;
    } else {
      const mode = rng.int(0, 2);
      if (mode === 0) x = 2.5 * TS;
      else if (mode === 1) x = (COLS - 2.5) * TS;
      else x = rng.int(5 * TS, (COLS - 5) * TS);
    }
    const e = this.spawnEnemy(spec.type, x, groundY, { arena: this.arenaAdapter });
    if (!e) return;
    e.arena = this.arenaAdapter;
    if (!spec.isBoss && rng.chance(0.35) && spec.type !== 'drone') {
      // Bazı düşmanlar yukarıdan paraşütsüz iner
      e.y = 24;
      e.prevY = 24;
      e.onGround = false;
    }
    // İleri dalgalarda kademeli can artışı
    if (this.wave > 6 && !spec.isBoss) {
      const scale = 1 + (this.wave - 6) * 0.06;
      e.maxHp = Math.round(e.maxHp * scale);
      e.hp = e.maxHp;
    }
    if (spec.isBoss) {
      this.modeBoss = e;
      this._lastBoss = e;
    }
  }

  _dropSupplyCrate() {
    const kind = rng.chance(0.45) ? 'barrel' : 'crate';
    const def = BREAKABLE_DEFS[kind];
    const x = clamp(rng.int(3 * TS, (COLS - 4) * TS), 2 * TS, (COLS - 3) * TS);
    const b = new Breakable(kind, x - def.w / 2, 24, sprites);
    b.onGround = false;
    b.vy = 40;
    this.breakables.push(b);
    this.particles.dust(x, 24, 3, 8);
    this._showToast(t('IKMAL SANDIGI DUSTU!'));
  }

  _onBossDefeated(e) {
    // Survival'da boss yenilmek oyunu bitirmez; dalga devam eder / temizlenir
    this.whiteFlash = 0.3;
    this.camera.addTrauma(0.85);
    this.particles.explosion(e.x, e.y, true);
    if (this.hazards) this.hazards.tempLowGravity = 0;
    this.modeBoss = null;
    this._showToast(t('BOSS YENILDI! +50 ALTIN'));
    this.player.gold += 50;
    this.stats.goldCollected += 50;
    this.game.music.play('neoncity');
  }

  _updateMode(dt) {
    // Oyuncu ve düşmanları arena duvarları içinde tut
    this.arenaAdapter.clampEntity(this.player);
    for (const e of this.enemies) {
      e.clamped = e.alive ? this.arenaAdapter.clampEntity(e) : 0;
    }

    // Periyodik düşen ikmal sandıkları
    if (this.player.alive && this.waveState === 'fighting') {
      this.crateTimer -= dt;
      if (this.crateTimer <= 0) {
        this.crateTimer = SV.CRATE_INTERVAL;
        if (this.breakables.length < SV.MAX_CRATES) this._dropSupplyCrate();
      }
    }

    if (this.waveState === 'intro' || this.waveState === 'interwave') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this._startWave(this.wave + 1);
      return;
    }

    if (this.waveState === 'break') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this._startWave(this.wave + 1);
      }
      return;
    }

    // Dalga içi düşman doğurma
    let aliveCount = 0;
    for (const e of this.enemies) if (e.alive) aliveCount++;
    if (this.spawnQueue.length > 0 && aliveCount < SV.MAX_ACTIVE_ENEMIES) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnNextFromQueue();
        this.spawnTimer = 0.45;
      }
    }

    // Dalga temizlendi mi?
    if (this.spawnQueue.length === 0 && aliveCount === 0 && !this.modeBoss) {
      const bonusGold = 15 + this.wave * 4;
      this.player.gold += bonusGold;
      this.stats.goldCollected += bonusGold;
      this.score += 250 * this.wave;
      this.submitScore();
      this._gainXp(this.levelClearXp());

      if (this.wave % SV.BREAK_EVERY === 0) {
        // Her 3 dalgada bir 10 sn mola + doğrudan açılan Dükkan fırsatı
        this.waveState = 'break';
        this.stateTimer = SV.BREAK_TIME;
        this.level.shops = [{ x: 18 * TS, y: 12 * TS }];
        this._showBanner(t('DALGA {n} TAMAM - 10SN MOLA!', { n: this.wave }), 2.0);
        this.game.scenes.push('shop', {
          player: this.player,
          mode: 'transition',
          subtitle: t('DALGA {n} TAMAMLANDI - MOLA DUKKANI!', { n: this.wave }),
        });
      } else {
        this.waveState = 'interwave';
        this.stateTimer = 1.6;
        this._showToast(t('DALGA {n} TEMIZLENDI! +{g} ALTIN', { n: this.wave, g: bonusGold }));
      }
    }
  }

  _onPlayerDeathGameOver() {
    const bestCombo = Math.max(this.stats.bestCombo, this.combo.best);
    const record = this.game.save.submitSurvival(this.wave, this.score, bestCombo);
    this.game.scenes.push('gameover', {
      onRetry: () => this.restart(),
      stats: { score: this.score, bestCombo, gold: this.stats.goldCollected, time: this.stats.time, record },
      rows: [
        { label: t('ULASILAN DALGA'), val: `${this.wave}`, col: PAL.gold },
        { label: t('EN YUKSEK DALGA'), val: `${this.game.save.survivalBestWave}`, col: PAL.yellow },
        { label: t('SURVIVAL SKOR'), val: String(this.score).padStart(7, '0'), col: PAL.white },
        { label: t('EN IYI KOMBO'), val: `${bestCombo}`, col: '#2ce8f5' },
      ],
    });
  }

  _drawModeHud(r) {
    const cx = r.width / 2;
    const bw = 104;
    const bx = Math.round(cx - bw / 2);
    r.rect(bx - 1, 2, bw + 2, 19, PAL.outline);
    r.rect(bx, 3, bw, 17, 'rgba(20,12,28,0.82)');
    r.rect(bx, 3, bw, 1, PAL.gold);

    PixelFont.draw(r, t('DALGA: {n}', { n: Math.max(1, this.wave) }), cx, 5, PAL.gold, {
      align: 'center',
      shadow: PAL.outline,
    });
    if (this.waveState === 'break') {
      r.text(t('MOLA: {n}SN (W:DUKKAN)', { n: Math.ceil(this.stateTimer) }), cx, 13, '#63c74d', {
        align: 'center',
        shadow: PAL.outline,
      });
    } else {
      r.text(t('KALAN DUSMAN: {n}', { n: this.remainingEnemies }), cx, 13, PAL.white, {
        align: 'center',
        shadow: PAL.outline,
      });
    }
  }
}
