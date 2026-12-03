// Web Audio ses motoru: tekil AudioContext ve kanal yönlendirmesi.
//
//   [müzik parçaları] → music ┐
//                             ├→ master → (kompresör) → hoparlör
//   [efektler]        → sfx   ┘
//
// - Tarayıcılar sesi ilk kullanıcı etkileşimine kadar kilitler: ilk klavye / fare /
//   dokunma / gamepad girdisinde context oluşturulur veya `resume()` edilir.
// - M tuşu (Game.settings.muted) master kanalını anında susturur.
// - Sekme gizlenince context askıya alınır (müzik zamanlayıcısı ileri sıçramaz),
//   görünür olunca devam eder.
// - Duraklatma menüsünde müzik kısılır (duck).

import { bus } from '../core/EventBus.js';
import { Synth } from './Synth.js';

export class AudioEngine {
  /** @param {{ musicVolume:number, sfxVolume:number, muted:boolean }} settings */
  constructor(settings) {
    this.ctx = null;
    this.synth = null;
    this.master = null;
    this.music = null;
    this.sfx = null;
    this.unlocked = false;
    this.settings = settings;
    this._duck = 1;
    this._onUnlockedCbs = [];

    const unlock = () => this.unlock();
    this._unlockHandler = unlock;
    for (const ev of ['keydown', 'pointerdown', 'touchstart', 'mousedown']) {
      window.addEventListener(ev, unlock, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {});
      else if (this.unlocked) this.ctx.resume().catch(() => {});
    });
    bus.on('settings:changed', (e) => {
      if (e.key === 'muted' || e.key === 'musicVolume' || e.key === 'sfxVolume') this.applySettings();
    }, this);
  }

  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  /** Kilit açma: ilk etkileşimde çağrılır (gamepad için Game döngüsünden). */
  unlock() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      try {
        this.ctx = new AC({ latencyHint: 'interactive' });
      } catch {
        return;
      }
      this._buildGraph();
    }
    if (this.ctx.state !== 'running' && !document.hidden) {
      this.ctx.resume().then(() => this._markUnlocked()).catch(() => {});
    } else if (this.ctx.state === 'running') {
      this._markUnlocked();
    }
  }

  /** Kilit açılınca bir kez çalışacak geri çağırma (ör. bekleyen müziği başlat). */
  onUnlocked(fn) {
    if (this.unlocked) fn();
    else this._onUnlockedCbs.push(fn);
  }

  _markUnlocked() {
    if (this.unlocked) return;
    this.unlocked = true;
    for (const ev of ['keydown', 'pointerdown', 'touchstart', 'mousedown']) {
      window.removeEventListener(ev, this._unlockHandler, { capture: true });
    }
    const cbs = this._onUnlockedCbs;
    this._onUnlockedCbs = [];
    for (const fn of cbs) fn();
  }

  _buildGraph() {
    const ctx = this.ctx;
    this.synth = new Synth(ctx);
    // Hafif kompresör: üst üste binen efektlerde kırpılmayı önler
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.connect(comp);
    this.music = ctx.createGain();
    this.music.connect(this.master);
    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);
    this.applySettings(true);
  }

  /** Ayarları kanallara uygular (immediate: rampa olmadan). */
  applySettings(immediate = false) {
    if (!this.ctx) return;
    const s = this.settings;
    const t = this.ctx.currentTime;
    const set = (param, v) => {
      if (immediate) param.setValueAtTime(v, t);
      else param.setTargetAtTime(v, t, 0.015);
    };
    set(this.master.gain, s.muted ? 0 : 0.9);
    set(this.music.gain, s.musicVolume * 0.55 * this._duck);
    set(this.sfx.gain, s.sfxVolume);
  }

  /** Müziği kıs (duraklatma) veya eski haline getir. */
  duckMusic(on) {
    this._duck = on ? 0.35 : 1;
    this.applySettings();
  }
}
