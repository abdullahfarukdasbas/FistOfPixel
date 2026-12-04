// Ana orkestratör: renderer, girdi, döngü, sahneler, ses, kayıt ve global ayarları birbirine bağlar.

import { CONFIG } from '../config.js';
import { Loop } from './Loop.js';
import { Input } from './Input.js';
import { SceneManager } from './SceneManager.js';
import { bus } from './EventBus.js';
import { Renderer } from '../gfx/Renderer.js';
import { SaveSystem } from '../save/SaveSystem.js';
import { AudioEngine } from '../audio/AudioEngine.js';
import { SFX } from '../audio/SFX.js';
import { Music } from '../audio/Music.js';
import { PLAYABLE_IDS, isBonus, levelInfo } from '../world/LevelList.js';
import { hasStory } from '../story/Story.js';
import { setDifficulty } from './Difficulty.js';
import { detectLang, setLang, getLang } from './i18n.js';
import { AchievementTracker } from '../save/Achievements.js';
import { TouchControls } from '../ui/TouchControls.js';

export class Game {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {HTMLElement|null} crtEl
   */
  constructor(canvas, crtEl = null) {
    this.canvas = canvas;
    this.crtEl = crtEl;
    this.bus = bus;
    this.renderer = new Renderer(canvas, crtEl);
    this.renderer.onResize = () => {
      if (this.scenes && this.scenes.top) this._render(1);
    };
    this.input = new Input(canvas);
    this.scenes = new SceneManager(this);

    // Kayıt (FAZ 5): ayarlar, rekorlar ve aktif oyun ilerlemesi
    this.save = new SaveSystem();
    this.settings = { ...this.save.settings };
    setDifficulty(this.settings.difficulty);
    setLang(detectLang(this.settings.lang));   // ?lang= > kayitli ayar > tarayici dili
    this.debug = false;

    // Ses (FAZ 5): motor + EventBus'a bağlı efektler + müzik tracker'ı.
    // Bunlar oyun boyunca tek örnektir; sahne geçişlerinde yeniden kurulmaz.
    this.audio = new AudioEngine(this.settings);
    this.sfx = new SFX(this.audio);
    this.music = new Music(this.audio);
    // Başarımlar: tüm oyun boyunca olayları dinler, açılınca ekranın üstünde kart gösterir
    this.achievements = new AchievementTracker(this);
    // Telefon / tablet: ekrandaki dokunmatik tuşlar (ilk dokunuşta açılır)
    this.touch = new TouchControls(this);

    // Bölümler arası ilerleme (FAZ 4): altın, yükseltmeler, cephane, can.
    // Bir bölüme girerken buradaki anlık görüntü yüklenir; ölünce bölüm aynı
    // görüntüyle yeniden başlar (ölmeden önce toplananlar kaybolur, çoğaltma olmaz).
    this.carry = null;
    // Özellik 10: Kâbus kampanyası koşusu (yalnız startNightmare açar; diğer tüm girişler kapatır)
    this.nightmareRun = false;
    // Koşu istatistikleri (bölüm sonu / zafer ekranı)
    this.runStats = { levels: [] };
    // Hikaye ara sahneleri (Node QA düzeneği eski akış testleri için __FOP_NO_CUTSCENES ile kapatır)
    this.cutscenes = !globalThis.__FOP_NO_CUTSCENES;
    this._applySettings();

    this.loop = new Loop({
      update: (dt) => this._update(dt),
      frozenUpdate: (dt) => this._frozenUpdate(dt),
      render: (alpha) => this._render(alpha),
    });

    canvas.addEventListener('pointerdown', () => canvas.focus());
  }

  start(initialScene, params) {
    this.scenes.set(initialScene, params);
    // Kuyruğu hemen uygula ki ilk karede sahne hazır olsun
    this.scenes._flush();
    this.canvas.focus();
    this.loop.start();
    bus.emit('game:start', { scene: initialScene });
  }

  // ---------------- Bölüm ilerlemesi (FAZ 4) ----------------

  /** Sıfırdan yeni koşu: seçilen karakterle başlar, taşınan durum ve kayıtlı ilerleme temizlenir. */
  newRun(firstLevel = 'village', charId = null) {
    const character = charId || this.save.selectedCharacter;
    this.save.setCharacter(character);
    this.nightmareRun = false;
    this.carry = { character };
    this.runStats = { levels: [] };
    this.save.clearProgress();
    const carry = this.carry;
    this.playStory(firstLevel, character, () => this.scenes.fadeTo('level', { level: firstLevel, carry }));
  }

  /**
   * Hikaye ara sahnesi: varsa önce sahne oynar (karartmalı), bitince / ESC ile atlanınca `then` çağrılır.
   * Ara sahne kapalıysa veya o bölümün sahnesi yoksa `then` hemen çağrılır.
   */
  playStory(id, character, then) {
    if (!this.cutscenes || this.nightmareRun || !hasStory(id)) {
      then();
      return;
    }
    this.scenes.fadeTo('cutscene', { id, character, onDone: () => then() });
  }

  /** Sonsuz Hayatta Kalma Modunu başlatır (Paket E). */
  startSurvival(charId = null) {
    const character = charId || this.save.selectedCharacter;
    this.save.setCharacter(character);
    this.nightmareRun = false;
    this.scenes.fadeTo('survival', { character });
  }

  /** Kapışma (2 kişilik VS) modunu başlatır: karakter seçimi sahnenin içinde yapılır. */
  startVersus(params = {}) {
    this.nightmareRun = false;
    this.scenes.fadeTo('versus', params);
  }

  /** Boss Rush Modunu başlatır (Paket E). */
  startBossRush(charId = null) {
    const character = charId || this.save.selectedCharacter;
    this.save.setCharacter(character);
    this.nightmareRun = false;
    this.scenes.fadeTo('bossrush', { character });
  }

  /** Kayıtlı ilerlemeden devam et (ana menü → DEVAM ET). */
  continueRun() {
    const p = this.save.progress;
    if (!p) {
      this.newRun('village');
      return;
    }
    this.nightmareRun = false;
    this.runStats = JSON.parse(JSON.stringify(p.runStats));
    this.carry = p.carry ? JSON.parse(JSON.stringify(p.carry)) : { character: this.save.selectedCharacter };
    if (!this.carry.character) this.carry.character = this.save.selectedCharacter;
    this.scenes.fadeTo('level', { level: p.level, carry: this.carry });
  }

  /** Ana menüye dön (ilerleme bölüm girişindeki kayıtta durur). */
  toMenu() {
    this.nightmareRun = false;
    this.scenes.fadeTo('menu', {});
  }

  /** Ana menüye dön ve Bölüm Seç'i aç (bonus / Kâbus bölümü bitince). `nightmare`: Kâbus sayfasında aç. */
  toLevelSelect(nightmare = false) {
    this.nightmareRun = false;
    this.scenes.fadeTo('menu', { openLevelSelect: true, nightmare });
  }

  /** Bölüm girişinde ilerlemeyi kaydet (kontrol noktası). `test` haritası kaydedilmez. */
  checkpoint(levelId, carry) {
    if (!PLAYABLE_IDS.includes(levelId)) return;
    this.save.saveProgress(levelId, carry || {}, this.runStats);
  }

  /**
   * Bölüm seçimi (ana menü → BOLUM SEC): açılmış bir bölümü (veya Bölüm 1'i), o bölüme en güçlü
   * girildiği andaki altın / yükseltme / cephane ile yeni bir koşu olarak başlatır (skor 0).
   */
  startAtLevel(levelId) {
    if (!PLAYABLE_IDS.includes(levelId)) return;
    if (levelId !== 'village' && !this.save.isUnlocked(levelId)) return;
    const carry = this.save.unlockedCarry(levelId);
    const character = this.save.selectedCharacter;
    this.nightmareRun = false;
    this.runStats = { levels: [] };
    this.carry = carry ? { ...carry, character, score: 0 } : { character, score: 0 };
    this.scenes.fadeTo('level', { level: levelId, carry: this.carry });
  }

  /**
   * Gizli bonus bölümü başlatır (Kısım'ın 24 kristali toplanmış olmalı). Altın / yükseltmeler, bağlı olduğu
   * Kısım'ın son bölümünden gelir; kayıt kontrol noktası ve kampanya ilerlemesi değişmez.
   */
  startBonus(levelId) {
    if (!isBonus(levelId) || !this.save.bonusUnlocked(levelId)) return false;
    const info = levelInfo(levelId);
    const carry = this.save.unlockedCarry(info.carryFrom);
    const character = this.save.selectedCharacter;
    this.nightmareRun = false;
    this.runStats = { levels: [] };
    this.carry = carry ? { ...carry, character, score: 0 } : { character, score: 0 };
    this.scenes.fadeTo('level', { level: levelId, carry: this.carry });
    return true;
  }

  /**
   * KÂBUS kampanyasını belirtilen bölümden başlatır (ana kampanya bitmiş ve bölüm Kâbus'ta açılmış olmalı).
   * Normal kampanya kaydı (kontrol noktası, yıldız, kristal, görev) bu koşuda değişmez.
   */
  startNightmare(levelId = 'village') {
    if (!PLAYABLE_IDS.includes(levelId) || !this.save.nightmareOpen() || !this.save.nightmareUnlocked(levelId)) return false;
    const carry = this.save.unlockedCarry(levelId);
    const character = this.save.selectedCharacter;
    this.nightmareRun = true;
    this.runStats = { levels: [] };
    this.carry = carry ? { ...carry, character, score: 0 } : { character, score: 0 };
    this.scenes.fadeTo('level', { level: levelId, carry: this.carry });
    return true;
  }

  /**
   * Sonraki bölüme geç: oyuncu durumu (altın, yükseltmeler, cephane, can) taşınır.
   * @param {string} levelId
   * @param {object} carry  Player.exportProgress() çıktısı
   */
  gotoLevel(levelId, carry) {
    this.carry = carry ? JSON.parse(JSON.stringify(carry)) : null;
    const c = this.carry;
    const character = (c && c.character) || this.save.selectedCharacter;
    this.playStory(levelId, character, () => this.scenes.fadeTo('level', { level: levelId, carry: c }));
  }

  /** Bölümü giriş anındaki durumla yeniden başlat (ölüm / duraklat menüsü). */
  restartLevel(levelId, carry) {
    const c = carry ? { ...JSON.parse(JSON.stringify(carry)), hp: undefined } : null;
    this.scenes.fadeTo('level', { level: levelId, carry: c });
  }

  /** Hit-stop (ekran donması) — saniye cinsinden. */
  hitStop(seconds) {
    this.loop.freeze(seconds);
  }

  get time() {
    return this.loop.simTime;
  }

  // ---------------- Ayarlar ----------------

  setSetting(key, value) {
    // Ayar nesnesi AudioEngine ile paylaşılır: yerinde güncellenir
    this.settings[key] = value;
    this._applySettings();
    this.save.saveSettings(this.settings);
    bus.emit('settings:changed', { key, value });
  }

  toggleMute() {
    this.setSetting('muted', !this.settings.muted);
  }

  /** Dil degistirir (TR <-> EN) ve kaydeder; metinler cizim aninda cevrildigi icin aninda gecerli olur. */
  toggleLang() {
    const next = getLang() === 'tr' ? 'en' : 'tr';
    setLang(next);
    this.setSetting('lang', next);
    if (this.touch && this.touch.relabel) this.touch.relabel();
  }

  /** F5: zorluk modunu sırayla değiştirir (dir: +1 / -1). KOLAY → NORMAL → ZOR → EKSTREM. */
  cycleDifficulty(dir = 1) {
    const order = CONFIG.DIFFICULTY_ORDER;
    const i = Math.max(0, order.indexOf(this.settings.difficulty));
    this.setSetting('difficulty', order[(i + dir + order.length) % order.length]);
  }

  _applySettings() {
    if (this.crtEl) this.crtEl.classList.toggle('off', !this.settings.crt);
    setDifficulty(this.settings.difficulty);   // F5: zorluk modu
  }

  // ---------------- Döngü kancaları ----------------

  /** F3 hata ayiklama: yalniz adreste ?debug parametresi varsa acilir. */
  _debugAllowed() {
    return typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');
  }

  _globalHotkeys() {
    const input = this.input;
    if (input.pressed('debug') && this._debugAllowed()) {
      this.debug = !this.debug;
      bus.emit('debug:toggle', this.debug);
    }
    if (input.pressed('crt')) this.setSetting('crt', !this.settings.crt);
    if (input.pressed('mute')) this.toggleMute();
  }

  _update(dt) {
    this.input.beginStep(dt);
    // Gamepad basışları DOM olayı üretmez: ses kilidini döngüden de açmayı dene
    if (!this.audio.unlocked && this.input.lastDevice === 'gamepad' && this.input.anyPressed()) this.audio.unlock();
    this._globalHotkeys();
    this.scenes.update(dt);
    this.achievements.update(dt);
    this.touch.update();
  }

  _frozenUpdate(dt) {
    // Hit-stop sırasında girdiler kaybolmasın: tampon süreleri ilerlemeden basışlar
    // biriksin diye beginStep çağrılmaz; ham olaylar donma bitince işlenir.
    this.scenes.frozenUpdate(dt);
  }

  _render(alpha) {
    const r = this.renderer;
    r.beginFrame();
    this.scenes.render(r, alpha);
    this.achievements.render(r);
    if (this.debug) this._renderDebug(r);
  }

  _renderDebug(r) {
    const l = this.loop;
    const top = this.scenes.top;
    const lines = [
      `FPS ${l.fps}  STEP ${(l.step * 1000).toFixed(1)}MS`,
      `UPD ${l.updateMs.toFixed(2)}  RND ${l.renderMs.toFixed(2)}`,
      `SCALE ${r.scale.toFixed(2)}X  ${r.width}x${r.height}`,
      `SCENE ${top ? top.name : '-'} (${this.scenes.stack.length})`,
      `INPUT ${this.input.lastDevice}${l.frozen ? '  HITSTOP' : ''}`,
    ];
    if (top && typeof top.debugLines === 'function') lines.push(...top.debugLines());
    r.textPanel(lines, 2, 2, CONFIG.COLORS.GREEN);
  }
}
