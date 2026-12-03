// Sahne yığını: Menü / Oyun / Dükkan / Duraklatma.
// Üstteki sahne güncellenir; alttakiler `transparent` ise çizilmeye devam eder
// (ör. duraklatma menüsü oyunun üstüne yarı saydam biner).
//
// Sahne arayüzü (hepsi isteğe bağlı):
//   enter(params)  — yığına girince
//   exit()         — yığından çıkınca
//   pause()        — üstüne başka sahne itilince
//   resume()       — üstündeki sahne çıkınca
//   update(dt)     — sabit adım (yalnızca en üstteki)
//   frozenUpdate(dt) — hit-stop sırasında sabit adım (yalnızca en üstteki)
//   render(r, alpha) — çizim
//   transparent: boolean — alttaki sahne de çizilsin mi
//   updateBelow: boolean — alttaki sahne de güncellensin mi

import { bus } from './EventBus.js';

export class Scene {
  constructor(game) {
    this.game = game;
    this.transparent = false;
    this.updateBelow = false;
  }
  enter() {}
  exit() {}
  pause() {}
  resume() {}
  update() {}
  frozenUpdate() {}
  render() {}
}

export class SceneManager {
  constructor(game) {
    this.game = game;
    /** @type {Scene[]} */
    this.stack = [];
    /** @type {Map<string, (game) => Scene>} */
    this.registry = new Map();
    this._queue = [];

    // Geçiş efekti (karartma)
    this.fade = 0;            // 0 = görünür, 1 = tam siyah
    this._fadeDir = 0;
    this._fadeSpeed = 4;
    this._fadeAction = null;
  }

  register(name, factory) {
    this.registry.set(name, factory);
  }

  get top() {
    return this.stack[this.stack.length - 1] || null;
  }

  get transitioning() {
    return this._fadeDir !== 0;
  }

  // İşlemler kuyruğa alınır ve güvenli bir noktada (adım sonunda) uygulanır;
  // böylece bir sahne kendi update'i içinde yığını değiştirebilir.

  push(name, params) {
    this._queue.push({ op: 'push', name, params });
  }

  pop() {
    this._queue.push({ op: 'pop' });
  }

  /** Üstteki sahneyi değiştirir. */
  replace(name, params) {
    this._queue.push({ op: 'replace', name, params });
  }

  /** Yığını temizleyip tek sahneyle başlar. */
  set(name, params) {
    this._queue.push({ op: 'set', name, params });
  }

  /** Karartmalı geçiş: karart → işlemi uygula → aç. */
  fadeTo(name, params, op = 'set') {
    if (this._fadeDir !== 0) return;
    this._fadeDir = 1;
    this._fadeAction = () => this._queue.push({ op, name, params });
  }

  update(dt) {
    this._updateFade(dt);
    const top = this.top;
    if (top) {
      if (top.updateBelow && this.stack.length > 1) {
        this.stack[this.stack.length - 2].update(dt);
      }
      top.update(dt);
    }
    this._flush();
  }

  frozenUpdate(dt) {
    this._updateFade(dt);
    const top = this.top;
    if (top) top.frozenUpdate(dt);
    this._flush();
  }

  render(renderer, alpha) {
    // En alttaki opak sahneden başlayarak çiz
    let start = this.stack.length - 1;
    while (start > 0 && this.stack[start].transparent) start--;
    for (let i = Math.max(0, start); i < this.stack.length; i++) {
      this.stack[i].render(renderer, alpha);
    }
    if (this.fade > 0) renderer.fadeOverlay(this.fade);
  }

  _updateFade(dt) {
    if (this._fadeDir === 0) return;
    this.fade += this._fadeDir * this._fadeSpeed * dt;
    if (this._fadeDir > 0 && this.fade >= 1) {
      this.fade = 1;
      this._fadeDir = -1;
      if (this._fadeAction) {
        const action = this._fadeAction;
        this._fadeAction = null;
        action();
      }
    } else if (this._fadeDir < 0 && this.fade <= 0) {
      this.fade = 0;
      this._fadeDir = 0;
    }
  }

  _create(name) {
    const factory = this.registry.get(name);
    if (!factory) throw new Error(`SceneManager: kayıtsız sahne "${name}"`);
    return factory(this.game);
  }

  _flush() {
    while (this._queue.length > 0) {
      const { op, name, params } = this._queue.shift();
      switch (op) {
        case 'push': {
          const prev = this.top;
          if (prev) prev.pause();
          const scene = this._create(name);
          scene.name = name;
          this.stack.push(scene);
          scene.enter(params);
          break;
        }
        case 'pop': {
          const scene = this.stack.pop();
          if (scene) {
            scene.exit();
            bus.offContext(scene);
          }
          const next = this.top;
          if (next) next.resume();
          break;
        }
        case 'replace': {
          const old = this.stack.pop();
          if (old) {
            old.exit();
            bus.offContext(old);
          }
          const scene = this._create(name);
          scene.name = name;
          this.stack.push(scene);
          scene.enter(params);
          break;
        }
        case 'set': {
          while (this.stack.length > 0) {
            const old = this.stack.pop();
            old.exit();
            bus.offContext(old);
          }
          const scene = this._create(name);
          scene.name = name;
          this.stack.push(scene);
          scene.enter(params);
          break;
        }
        default:
          break;
      }
      // Sahne değişince basılı tuşların yeni sahnede tetiklenmesini önle
      this.game.input.reset();
    }
  }
}
