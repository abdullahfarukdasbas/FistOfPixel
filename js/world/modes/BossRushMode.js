// BOSS RUSH MODU (Paket E — BossRushMode).
// Oyundaki 5 büyük boss'u tek arenada sırayla oyuncunun karşısına çıkarır:
//   1) Demir Komutan -> 2) Kalkanlı Şampiyon -> 3) Siber İmparator -> 4) Gölge Suikastçı -> 5) Omega Çekirdek
// - Her boss yenildiğinde oyuncunun canının %40'ı yenilenir, cephane kutuları düşer ve
//   3 saniyelik geri sayımla sıradaki boss girer.
// - Üst HUD'da canlı Speedrun Kronometresi (dk:sn.ms) çalışır; 5 boss da yenilince en iyi
//   bitirme süresi SaveSystem.js içine kaydedilir.

import { CONFIG } from '../../config.js';
import { LevelScene } from '../../scenes/LevelScene.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';
import { PAL } from '../../gfx/Palette.js';
import { PixelFont } from '../../ui/PixelFont.js';
import { fmtChrono } from '../../scenes/GameOverScene.js';
import { bus } from '../../core/EventBus.js';
import { t } from '../../core/i18n.js';

const TS = CONFIG.PHYSICS.TILE;
const BR = CONFIG.BOSS_RUSH;
const COLS = 26;
const ROWS = 16;

export const BOSS_RUSH_ORDER = [
  { type: 'boss', label: 'DEMIR KOMUTAN' },
  { type: 'champion', label: 'KALKANLI SAMPIYON' },
  { type: 'emperor', label: 'SIBER IMPARATOR' },
  { type: 'shadow', label: 'GOLGE SUIKASTCI' },
  { type: 'omega', label: t('OMEGA CEKIRDEK') },
];

function buildBossRushArena() {
  const L = new Level(COLS, ROWS, 'bossrush');
  L.title = 'BOSS RUSH — 5 BOSS ARENASI';
  L.theme = 'omega_reactor';
  L.next = null;

  // Tavansız, çatlak duvarsız 24-tile iç genişlikli (x: 16..400) ideal Boss Kolezyumu
  L.fill(0, 12, COLS - 1, ROWS - 1, T.GROUND);
  L.fill(0, 0, 0, 11, T.STONE);
  L.fill(COLS - 1, 0, COLS - 1, 11, T.STONE);
  L.fillBack(1, 3, COLS - 2, 11, B.STONE);

  // Hem yer boss'larından kaçış hem de Omega Çekirdek'e tam nişan/yakın dövüş için hizalı platformlar
  L.fill(3, 9, 6, 9, T.ONEWAY);
  L.fill(19, 9, 22, 9, T.ONEWAY);
  L.fill(6, 7, 9, 7, T.ONEWAY);
  L.fill(16, 7, 19, 7, T.ONEWAY);

  L.addDecor('reactorPillar', 2, 9);
  L.addDecor('reactorPillar', 12.5, 9);
  L.addDecor('reactorPillar', 23, 9);

  L.spawn = { x: 6 * TS, y: 12 * TS - 26 };
  L.groundY = 12 * TS;
  return L;
}

export class BossRushMode extends LevelScene {
  _isCampaign() {
    return false;
  }

  _loadLevel() {
    return buildBossRushArena();
  }

  _initialMusic() {
    return 'boss';
  }

  _onModeEnter(params = {}) {
    this.charId = params.character || this.game.save.selectedCharacter;
    // Boss Rush başlangıç teçhizatı: adil hız koşusu için orta seviye yükseltme + cephane
    this.player.importProgress({
      character: this.charId,
      gold: 0,
      upgrades: { hp: 2, melee: 2, ranged: 2, crit: 1 },
      ammo: { knife: 12, shuriken: 10, pistol: 8, plasma: 3 },
      weaponIndex: 0,
    });
    this.player.healFull();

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

    this.stage = 0; // 0..4 (5 boss)
    this.rushState = 'countdown'; // 'countdown' | 'fight' | 'finished'
    this.countdown = 1.2;
    this.rushTime = 0;
    this.chronoRunning = false;
    this.finishTimer = 0;

    // 5. Boss (Omega Çekirdek) son darbeyi aldığında kronometreyi anında dondur
    bus.on('omega:finalBlow', () => {
      if (this.stage === BOSS_RUSH_ORDER.length - 1) {
        this.chronoRunning = false;
      }
    }, this);
  }

  restart() {
    this.game.startBossRush(this.charId);
  }

  submitScore() {
    const best = Math.max(this.stats.bestCombo, this.combo.best);
    return this.game.save.submit(this.score, best);
  }

  _spawnCurrentBoss() {
    const spec = BOSS_RUSH_ORDER[this.stage];
    if (!spec) return;
    const spawnX = spec.type === 'omega' ? 13 * TS : 19 * TS;
    const b = this.spawnEnemy(spec.type, spawnX, 12 * TS, { arena: this.arenaAdapter });
    if (!b) return;
    b.arena = this.arenaAdapter;
    this.modeBoss = b;
    this._lastBoss = b;
    this.bossDown = false;
    this.rushState = 'fight';
    this.chronoRunning = true;
  }

  _spawnRecoveryDrops() {
    const midX = 13 * TS;
    const gy = 12 * TS - 10;
    const p1 = this.pickups.spawn('ammo_pistol', midX - 20, gy, -28);
    const p2 = this.pickups.spawn('ammo_shuriken', midX, gy - 4, 0);
    const p3 = this.pickups.spawn('ammo_plasma', midX + 20, gy, 28);
    for (const p of [p1, p2, p3]) {
      if (p) p.life = 25;
    }
  }

  _onBossDefeated(e) {
    this.whiteFlash = 0.35;
    this.camera.addTrauma(0.95);
    this.particles.explosion(e.x, e.y, true);
    if (this.hazards) this.hazards.tempLowGravity = 0;

    // Çağrılmış tüm yardımcı düşmanları ve bombaları temizle
    this.bossDown = true;
    for (const m of this.enemies) {
      if (m !== e) {
        if (m.clearBombs) m.clearBombs();
        if (m.alive) m.die(null);
      }
    }
    this.modeBoss = null;

    if (this.stage < BOSS_RUSH_ORDER.length - 1) {
      // Sıradaki boss öncesi: %40 can yenile + cephane kutusu düşür + 3 sn geri sayım
      const heal = Math.max(1, Math.round(this.player.maxHp * BR.HEAL_RATIO));
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
      this.particles.sparkle(this.player.cx, this.player.cy - 6, PAL.grassLight);
      this._spawnRecoveryDrops();
      this.stage++;
      this.rushState = 'countdown';
      this.countdown = BR.COUNTDOWN;
      this._showBanner(t('+{n} CAN (%40) - SIRADAKI BOSS!', { n: heal }), 2.0);
      return;
    }

    // 5/5 Boss tamamlandı! Kronometreyi durdur ve Büyük Boss Rush Zaferi aç
    this.chronoRunning = false;
    this.rushState = 'finished';
    this.finishTimer = 2.2;
    this.game.music.stop(1.0);
    this._showBanner(t('TUM BOSSLAR YENILDI!'), 2.2);
  }

  _showBossRushVictory() {
    this.combo.break();
    const bestCombo = Math.max(this.stats.bestCombo, this.combo.best);
    const record = this.game.save.submitBossRush(this.rushTime, this.score, bestCombo);
    const bestSaved = this.game.save.bossRushBestTime ?? this.rushTime;
    const g = this.game;

    g.scenes.push('complete', {
      victory: true,
      record,
      title: t('BOSS RUSH ZAFERI!'),
      subtitle: t('BITIRME SURESI: {a}   EN IYI: {b}', { a: fmtChrono(this.rushTime), b: fmtChrono(bestSaved) }),
      stats: {
        time: this.rushTime,
        kills: BOSS_RUSH_ORDER.length,
        gold: this.stats.goldCollected,
        totalGold: this.player.gold,
        secrets: 5,
        secretsTotal: 5,
        bestCombo,
        bonus: 5000,
        score: this.score + 5000,
      },
      onContinue: (_scene, choice) => {
        if (choice === 'menu') g.toMenu();
        else this.restart();
      },
    });
  }

  _updateMode(dt) {
    this.arenaAdapter.clampEntity(this.player);
    for (const e of this.enemies) {
      e.clamped = e.alive ? this.arenaAdapter.clampEntity(e) : 0;
    }

    if (this.chronoRunning && this.player.alive) {
      this.rushTime += dt;
    }

    if (this.rushState === 'countdown' && this.player.alive) {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this._spawnCurrentBoss();
      }
    } else if (this.rushState === 'finished' && this.player.alive) {
      this.finishTimer -= dt;
      if (this.finishTimer <= 0 && !this.victoryShown) {
        this.victoryShown = true;
        this.leaving = true;
        this.leaveTimer = 0;
        this._showBossRushVictory();
      }
    }
  }

  _onPlayerDeathGameOver() {
    this.chronoRunning = false;
    const bestCombo = Math.max(this.stats.bestCombo, this.combo.best);
    const record = this.submitScore();
    this.game.scenes.push('gameover', {
      onRetry: () => this.restart(),
      stats: { score: this.score, bestCombo, gold: this.stats.goldCollected, time: this.rushTime, record },
      rows: [
        { label: t('BOSS ASAMASI'), val: `${this.stage + 1}/${BOSS_RUSH_ORDER.length}`, col: PAL.gold },
        { label: t('GECEN SURE'), val: fmtChrono(this.rushTime), col: PAL.white },
        { label: t('EN IYI SURE'), val: this.game.save.bossRushBestTime ? fmtChrono(this.game.save.bossRushBestTime) : '--:--.--', col: PAL.yellow },
        { label: t('TOPLAM SKOR'), val: String(this.score).padStart(7, '0'), col: '#2ce8f5' },
      ],
    });
  }

  _drawModeHud(r) {
    const cx = r.width / 2;
    const bw = 112;
    const bx = Math.round(cx - bw / 2);
    r.rect(bx - 1, 2, bw + 2, 19, PAL.outline);
    r.rect(bx, 3, bw, 17, 'rgba(20,12,28,0.84)');
    r.rect(bx, 3, bw, 1, '#2ce8f5');

    // Canlı Speedrun Kronometresi (dk:sn.ms)
    PixelFont.draw(r, fmtChrono(this.rushTime), cx, 5, this.chronoRunning ? PAL.white : PAL.gold, {
      align: 'center',
      shadow: PAL.outline,
    });

    const best = this.game.save.bossRushBestTime;
    const sub = best !== null
      ? t('BOSS {a}/5  EN IYI {b}', { a: Math.min(5, this.stage + 1), b: fmtChrono(best) })
      : t('BOSS {a} / {b}', { a: Math.min(5, this.stage + 1), b: BOSS_RUSH_ORDER.length });
    r.text(sub, cx, 13, PAL.gold, { align: 'center', shadow: PAL.outline });

    // Boss'lar arası 3 saniyelik canlı geri sayım göstergesi
    if (this.rushState === 'countdown' && this.stage > 0 && this.countdown > 0) {
      const sec = Math.max(1, Math.ceil(this.countdown));
      const nextName = t(BOSS_RUSH_ORDER[this.stage].label);
      PixelFont.draw(r, `${sec}`, cx, 66, PAL.gold, { align: 'center', outline: PAL.outline, scale: 3 });
      r.text(t('SIRADAKI: {x}', { x: nextName }), cx, 92, PAL.white, { align: 'center', shadow: PAL.outline });
    }
  }
}
