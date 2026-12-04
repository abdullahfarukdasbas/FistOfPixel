// KAPIŞMA (VS) MODU — iki kişi aynı bilgisayarda birbirine karşı dövüşür.
// - Oyuncu 1 = YALNIZ klavye, oyuncu 2 = YALNIZ gamepad (girdiler ayrılır: Input { keyboard, pad } seçenekleri).
// - Tek ekranlık arena (24×14 tile), kamera yok. 100 canla başlanır, "ilk 2 raundu alan kazanır".
// - Mevcut Player ve CombatSystem aynen kullanılır; oyuncu 2'nin takımı 'player2' (aynı takım birbirine vurmaz).
// - Aşamalar: select (karakter seç) → intro → fight → ko → (sıradaki raunt | matchEnd).

import { CONFIG } from '../../config.js';
import { Scene } from '../../core/SceneManager.js';
import { Input } from '../../core/Input.js';
import { bus } from '../../core/EventBus.js';
import { Level } from '../Level.js';
import { Physics } from '../Physics.js';
import { T, B } from '../Tiles.js';
import { TileRenderer } from '../../gfx/TileRenderer.js';
import { Parallax } from '../../gfx/Parallax.js';
import { sprites } from '../../gfx/SpriteFactory.js';
import { PAL } from '../../gfx/Palette.js';
import { PixelFont } from '../../ui/PixelFont.js';
import { Player } from '../../entities/Player.js';
import { CombatSystem } from '../../combat/CombatSystem.js';
import { ProjectileManager } from '../../entities/Projectile.js';
import { Particles } from '../../fx/Particles.js';
import { DamageNumbers } from '../../fx/DamageNumbers.js';
import { HitStop } from '../../fx/HitStop.js';
import { t } from '../../core/i18n.js';

const TS = CONFIG.PHYSICS.TILE;
const COLS = 24;
const ROWS = 14;
const FLOOR = 11;            // zemin satırı
const CAM_Y = 8;             // 14 satır = 224 px; görünür alan 216 px
const WINS_NEEDED = 2;
const ROUND_TIME = 60;
const VS_HP = 100;
const P2_COSTUME = 'gold';   // iki oyuncu aynı karakteri seçerse oyuncu 2 bu kostümü giyer

export function buildVersusArena() {
  const L = new Level(COLS, ROWS, 'versus');
  L.title = null;
  L.theme = 'desert';    // açık renkli arka plan: koyu karakterler (Kira) net seçilir
  L.next = null;
  L.fill(0, FLOOR, COLS - 1, ROWS - 1, T.GROUND);
  L.fill(0, 0, 0, FLOOR - 1, T.STONE);
  L.fill(COLS - 1, 0, COLS - 1, FLOOR - 1, T.STONE);
  L.fill(0, 0, COLS - 1, 0, T.STONE);
  L.fillBack(1, 1, COLS - 2, FLOOR - 1, B.STONE);
  // Orta ve yan platformlar (tek yönlü)
  L.fill(3, 8, 7, 8, T.ONEWAY);
  L.fill(16, 8, 20, 8, T.ONEWAY);
  L.fill(9, 5, 14, 5, T.ONEWAY);
  L.spawn = { x: 5 * TS, y: FLOOR * TS - 26 };
  L.groundY = FLOOR * TS;
  return L;
}

export class VersusMode extends Scene {
  enter(params = {}) {
    const g = this.game;
    this.chars = Object.keys(CONFIG.CHARACTERS);
    const idx = (id) => Math.max(0, this.chars.indexOf(id));
    this.sel = [idx(params.p1), idx(params.p2 || this.chars[1])];
    this.ready = [!!params.p1, !!params.p2];
    this.state = params.p1 && params.p2 ? 'intro' : 'select';
    this.timer = 0;
    this.t = 0;
    this.paused = false;

    // Girdi ayrımı: oyuncu 1 yalnız klavye (game.input), oyuncu 2 yalnız gamepad (kendi Input'u)
    this.kb = g.input;
    this.kb.allowPad = false;
    this.padIn = new Input(window, { keyboard: false });

    this.level = buildVersusArena();
    this.physics = new Physics(this.level);
    this.tiles = new TileRenderer(this.level, sprites);
    this.parallax = new Parallax(CONFIG.VIEW_W, CONFIG.VIEW_H, { seed: 257, groundY: this.level.groundY, theme: this.level.theme, camRef: 0 });
    this.combat = new CombatSystem();
    this.hitStop = new HitStop(g);
    this.particles = new Particles(sprites, this.physics);
    this.numbers = new DamageNumbers(sprites);
    this.projectiles = new ProjectileManager(sprites);

    this.wins = [0, 0];
    this.round = 1;
    this.winner = -1;        // maç sonu: 0 / 1
    this.koText = '';
    this._bind();
    if (this.state === 'intro') this._startRound();
    g.music.play('desert');
    g.audio.duckMusic(false);
    g.sfx.listener = null;
  }

  exit() {
    bus.offContext(this);
    this.kb.allowPad = true;
    this.kb.reset();
    if (this.padIn) this.padIn.destroy();
    this.padIn = null;
  }

  // ---------------------------------------------------------------------------

  _bind() {
    bus.on('combat:hit', (hit) => {
      this.particles.hitSpark(hit.x, hit.y, hit.dir, hit.heavy);
      this.numbers.spawn(hit.x, hit.y - 6, hit.damage, { heavy: hit.heavy, crit: hit.crit });
      this.hitStop.fromHit(hit);
    }, this);
    bus.on('player:land', (e) => { if (e.vy > 160) this.particles.landDust(e.x, e.y, Math.min(1.5, e.vy / 300)); }, this);
    bus.on('player:jump', (e) => this.particles.dust(e.x, e.y, 2, 3), this);
    bus.on('player:step', (e) => this.particles.dust(e.x, e.y, 1, 1, e.dir), this);
    bus.on('player:dead', (e) => { if (e && Number.isFinite(e.x)) this.particles.explosion(e.x, e.y, false); }, this);
  }

  _makePlayer(slot) {
    const charId = this.chars[this.sel[slot]];
    const spawn = slot === 0 ? 5 * TS : (COLS - 6) * TS;
    const p = new Player(spawn, FLOOR * TS - 26, sprites, charId);
    p.team = slot === 0 ? 'player' : 'player2';
    p.facing = slot === 0 ? 1 : -1;
    if (slot === 1 && this.sel[0] === this.sel[1]) p.setCostume(P2_COSTUME);
    p.maxHp = VS_HP;
    p.hp = VS_HP;
    return p;
  }

  _world(p, input) {
    return {
      env: null, input, physics: this.physics, level: this.level, hazards: null, projectiles: this.projectiles,
      player: p, enemies: [], spawnEnemy: () => null,
    };
  }

  _startRound() {
    this.projectiles = new ProjectileManager(sprites);
    this.particles.clear();
    this.p1 = this._makePlayer(0);
    this.p2 = this._makePlayer(1);
    this.w1 = this._world(this.p1, this.kb);
    this.w2 = this._world(this.p2, this.padIn);
    this.state = 'intro';
    this.timer = 1.8;
    this.roundTime = ROUND_TIME;
    this.koText = '';
  }

  _restartMatch() {
    this.wins = [0, 0];
    this.round = 1;
    this.winner = -1;
    this._startRound();
  }

  // ---------------------------------------------------------------------------
  // Güncelleme
  // ---------------------------------------------------------------------------

  update(dt) {
    this.t += dt;
    this.padIn.beginStep(dt);
    this.parallax.update(dt);

    if (this.state === 'select') { this._updateSelect(); return; }

    if (this.state !== 'matchEnd') {
      if (this.kb.pressed('pause') || this.padIn.pressed('pause')) this.paused = !this.paused;
    }
    if (this.paused) {
      if (this.kb.pressed('back')) this.game.toMenu();
      return;
    }

    if (this.state === 'matchEnd') {
      this.particles.update(dt);
      this.numbers.update(dt);
      if (this.kb.pressed('confirm') || this.padIn.pressed('confirm')) this._restartMatch();
      else if (this.kb.pressed('back') || this.padIn.pressed('back')) this.game.toMenu();
      return;
    }

    this.timer -= dt;
    if (this.state === 'intro') {
      // Oyuncular yerinde bekler; geri sayım bitince dövüş
      if (this.timer <= 0) { this.state = 'fight'; this.timer = 0; }
      this.particles.update(dt);
      return;
    }

    this._stepFight(dt);

    if (this.state === 'fight') {
      this.roundTime -= dt;
      const a = !this.p1.alive;
      const b = !this.p2.alive;
      if (a || b) this._endRound(a && b ? -1 : a ? 1 : 0);
      else if (this.roundTime <= 0) {
        const f1 = this.p1.hp / this.p1.maxHp;
        const f2 = this.p2.hp / this.p2.maxHp;
        this._endRound(Math.abs(f1 - f2) < 0.001 ? -1 : f1 > f2 ? 0 : 1, true);
      }
    } else if (this.state === 'ko' && this.timer <= 0) {
      if (this.wins[0] >= WINS_NEEDED || this.wins[1] >= WINS_NEEDED) {
        this.winner = this.wins[0] >= WINS_NEEDED ? 0 : 1;
        this.state = 'matchEnd';
        this.koText = '';
      } else {
        this.round++;
        this._startRound();
      }
    }
  }

  _stepFight(dt) {
    this.p1.update(dt, this.w1);
    this.p2.update(dt, this.w2);
    for (const p of [this.p1, this.p2]) {
      const minX = TS;
      const maxX = (COLS - 1) * TS - p.w;
      if (p.x < minX) { p.x = minX; p.vx = Math.max(0, p.vx); }
      if (p.x > maxX) { p.x = maxX; p.vx = Math.min(0, p.vx); }
    }
    this.projectiles.update(dt, this.physics);
    for (const pr of this.projectiles.sources) {
      if (pr.alive && pr.box && (pr.box.x < 0 || pr.box.x > COLS * TS)) pr.alive = false;
    }
    const sources = [...this.p1.activeSources(), ...this.p2.activeSources(), ...this.projectiles.sources];
    this.combat.resolve(sources, [this.p1, this.p2]);
    this.p1.clearPendingSources();
    this.p2.clearPendingSources();
    this.projectiles.sweep();
    this.particles.update(dt);
    this.numbers.update(dt);
  }

  /** winner: 0 / 1 = o oyuncu raundu aldı, -1 = berabere (puan yok, raunt tekrarlanır). */
  _endRound(winner, timeUp = false) {
    this.state = 'ko';
    this.timer = 2.4;
    if (winner >= 0) {
      this.wins[winner]++;
      this.koText = timeUp ? t('SURE DOLDU!') : 'K.O.!';
    } else {
      this.koText = t('BERABERE!');
      this.round--;      // aynı raunt yeniden oynanır
    }
    this.lastRoundWinner = winner;
  }

  // ---------------------------------------------------------------------------
  // Karakter seçimi
  // ---------------------------------------------------------------------------

  _updateSelect() {
    const padOk = this.padIn.gamepadIndex >= 0;
    // P1: klavye
    if (!this.ready[0]) {
      if (this.kb.pressed('left')) this.sel[0] = (this.sel[0] + this.chars.length - 1) % this.chars.length;
      if (this.kb.pressed('right')) this.sel[0] = (this.sel[0] + 1) % this.chars.length;
      if (this.kb.pressed('confirm')) this.ready[0] = true;
    } else if (this.kb.pressed('back')) this.ready[0] = false;
    // P2: gamepad
    if (padOk) {
      if (!this.ready[1]) {
        if (this.padIn.pressed('left')) this.sel[1] = (this.sel[1] + this.chars.length - 1) % this.chars.length;
        if (this.padIn.pressed('right')) this.sel[1] = (this.sel[1] + 1) % this.chars.length;
        if (this.padIn.pressed('confirm')) this.ready[1] = true;
      } else if (this.padIn.pressed('back')) this.ready[1] = false;
    } else this.ready[1] = false;
    // Hiçbiri hazır değilken Esc / Backspace menüye döner
    if (!this.ready[0] && !this.ready[1] && this.kb.pressed('back')) { this.game.toMenu(); return; }
    if (this.ready[0] && this.ready[1]) this._startRound();
  }

  // ---------------------------------------------------------------------------
  // Çizim
  // ---------------------------------------------------------------------------

  render(r, alpha) {
    this.parallax.draw(r, 0, 0, 0, 0, alpha);
    r.pushWorld(0, CAM_Y, 0, 0);
    this.tiles.draw(r, 0, CAM_Y);
    if (this.state !== 'select') {
      this.particles.render(r, 'back');
      for (const p of [this.p1, this.p2]) p.render(r, alpha);
      this.projectiles.render(r, alpha);
      this.particles.render(r, 'front');
      this.numbers.render(r);
    }
    r.popWorld();
    if (this.state === 'select') this._drawSelect(r);
    else this._drawHud(r);
  }

  _bar(r, x, y, w, frac, col, right) {
    r.rect(x - 1, y - 1, w + 2, 9, PAL.outline);
    r.rect(x, y, w, 7, '#2a1a22');
    const fw = Math.max(0, Math.round(w * Math.max(0, Math.min(1, frac))));
    r.rect(right ? x + w - fw : x, y, fw, 7, col);
    r.rect(right ? x + w - fw : x, y, fw, 1, 'rgba(255,255,255,0.35)');
  }

  _drawHud(r) {
    const W = r.width;
    const names = [this.p1, this.p2].map((p) => CONFIG.CHARACTERS[p.characterId].name);
    const cols = ['#63c74d', '#2ce8f5'];
    this._bar(r, 8, 10, 132, this.p1.hp / this.p1.maxHp, cols[0], false);
    this._bar(r, W - 8 - 132, 10, 132, this.p2.hp / this.p2.maxHp, cols[1], true);
    PixelFont.draw(r, `P1 ${names[0]}`, 8, 2, PAL.white, { shadow: PAL.outline });
    PixelFont.draw(r, `P2 ${names[1]}`, W - 8, 2, PAL.white, { align: 'right', shadow: PAL.outline });
    // Kazanılan raundlar (altın kareler)
    for (let i = 0; i < WINS_NEEDED; i++) {
      r.rect(8 + i * 9, 21, 7, 7, PAL.outline);
      r.rect(9 + i * 9, 22, 5, 5, i < this.wins[0] ? PAL.gold : '#3a2a1a');
      r.rect(W - 15 - i * 9, 21, 7, 7, PAL.outline);
      r.rect(W - 14 - i * 9, 22, 5, 5, i < this.wins[1] ? PAL.gold : '#3a2a1a');
    }
    // Süre
    PixelFont.draw(r, String(Math.max(0, Math.ceil(this.roundTime))), W / 2, 6, PAL.gold, { align: 'center', shadow: PAL.outline, scale: 2 });

    const mid = r.height / 2 - 20;
    if (this.state === 'intro') {
      const go = this.timer < 0.6;
      PixelFont.draw(r, go ? t('DOVUS!') : t('RAUNT {n}', { n: this.round }), W / 2, mid, go ? PAL.bandana : PAL.gold, { align: 'center', shadow: PAL.outline, outline: PAL.outline, scale: 3 });
    } else if (this.state === 'ko') {
      PixelFont.draw(r, this.koText, W / 2, mid, PAL.bandana, { align: 'center', shadow: PAL.outline, outline: PAL.outline, scale: 3 });
    } else if (this.state === 'matchEnd') {
      r.setAlpha(0.7);
      r.rect(0, 0, W, r.height, PAL.black);
      r.setAlpha(1);
      const w = this.winner;
      const nm = CONFIG.CHARACTERS[(w === 0 ? this.p1 : this.p2).characterId].name;
      PixelFont.draw(r, t('OYUNCU {n} KAZANDI!', { n: w + 1 }), W / 2, 70, w === 0 ? '#63c74d' : '#2ce8f5', { align: 'center', shadow: PAL.outline, outline: PAL.outline, scale: 3 });
      PixelFont.draw(r, nm, W / 2, 100, PAL.gold, { align: 'center', shadow: PAL.outline, scale: 2 });
      PixelFont.draw(r, `${this.wins[0]} - ${this.wins[1]}`, W / 2, 124, PAL.white, { align: 'center', shadow: PAL.outline, scale: 2 });
      if (Math.floor(this.t * 2) % 2 === 0) PixelFont.draw(r, t('ENTER / A: TEKRAR   ESC / B: MENU'), W / 2, 160, PAL.white, { align: 'center', shadow: PAL.outline });
    }
    if (this.paused) {
      r.setAlpha(0.6);
      r.rect(0, 0, W, r.height, PAL.black);
      r.setAlpha(1);
      PixelFont.draw(r, t('DURAKLATILDI'), W / 2, 84, PAL.gold, { align: 'center', shadow: PAL.outline, scale: 2 });
      PixelFont.draw(r, t('ESC / P: DEVAM   BACKSPACE: MENU'), W / 2, 112, PAL.white, { align: 'center', shadow: PAL.outline });
    }
  }

  _drawSelect(r) {
    const W = r.width;
    r.setAlpha(0.55);
    r.rect(0, 0, W, r.height, PAL.black);
    r.setAlpha(1);
    PixelFont.draw(r, t('KAPISMA'), W / 2, 10, PAL.gold, { align: 'center', shadow: PAL.outline, outline: PAL.outline, scale: 3 });
    PixelFont.draw(r, t('ILK 2 RAUNDU ALAN KAZANIR'), W / 2, 36, PAL.white, { align: 'center', shadow: PAL.outline });
    const padOk = this.padIn.gamepadIndex >= 0;
    for (let slot = 0; slot < 2; slot++) {
      const cx = slot === 0 ? W * 0.27 : W * 0.73;
      const col = slot === 0 ? '#63c74d' : '#2ce8f5';
      const id = this.chars[this.sel[slot]];
      const def = CONFIG.CHARACTERS[id];
      const ok = slot === 0 || padOk;
      PixelFont.draw(r, slot === 0 ? t('OYUNCU 1 (KLAVYE)') : t('OYUNCU 2 (KOL)'), cx, 54, col, { align: 'center', shadow: PAL.outline });
      if (ok) {
        const spr = sprites.get(`${id}_idle0`);
        if (spr) r.sprite(spr.img, Math.round(cx - spr.w / 2), 108 - spr.h);
        PixelFont.draw(r, this.ready[slot] ? def.name : `< ${def.name} >`, cx, 114, this.ready[slot] ? PAL.gold : PAL.white, { align: 'center', shadow: PAL.outline, scale: 2 });
        PixelFont.draw(r, def.title || '', cx, 134, PAL.white, { align: 'center', shadow: PAL.outline });
        PixelFont.draw(r, this.ready[slot] ? t('HAZIR!') : (slot === 0 ? t('A/D SEC  ENTER ONAYLA') : t('SOL/SAG SEC  A ONAYLA')), cx, 150, this.ready[slot] ? '#63c74d' : PAL.white, { align: 'center', shadow: PAL.outline });
      } else {
        PixelFont.draw(r, t('KOL BAGLA'), cx, 100, PAL.bandana, { align: 'center', shadow: PAL.outline, scale: 2 });
        PixelFont.draw(r, t('VE BIR TUSUNA BAS'), cx, 122, PAL.white, { align: 'center', shadow: PAL.outline });
      }
    }
    PixelFont.draw(r, t('ESC: MENU'), W / 2, 200, PAL.white, { align: 'center', shadow: PAL.outline });
  }
}
