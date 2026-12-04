// Girdi sistemi: klavye + gamepad, eylem tabanlı.
// Sabit adım başına `beginStep(dt)` çağrılır; böylece "pressed/released" kenarları
// adım sayısından bağımsız olarak tam bir kez görülür, iki adım arasında basılıp
// bırakılan çok hızlı vuruşlar da kaybolmaz.

import { CONFIG } from '../config.js';

const ACTIONS = Object.keys(CONFIG.KEYS);

class ActionState {
  constructor() {
    this.down = false;        // bu adımda basılı mı
    this.pressed = false;     // bu adımda basılmaya başladı mı
    this.released = false;    // bu adımda bırakıldı mı
    this.heldTime = 0;        // ne kadar süredir basılı (sn)
    this.sincePressed = Infinity; // son basıştan bu yana geçen süre (tampon için)
    // Ham olay verisi (adımlar arasında biriken)
    this._rawDown = false;
    this._hits = 0;
    this._releases = 0;
  }
}

export class Input {
  /**
   * @param {HTMLElement} target  odak/blur takibi için eleman
   * @param {{keyboard?:boolean, pad?:boolean}} [opt]  Kapışma modunda girdi kaynakları ayrılır:
   *   oyuncu 1 = yalnız klavye, oyuncu 2 = yalnız gamepad. Varsayılan ikisi de açık.
   */
  constructor(target = window, opt = {}) {
    this.target = target;
    this.allowKeyboard = opt.keyboard !== false;
    this.allowPad = opt.pad !== false;
    /** @type {Record<string, ActionState>} */
    this.actions = {};
    for (const a of ACTIONS) this.actions[a] = new ActionState();

    // KeyboardEvent.code -> eylem listesi
    this._codeMap = new Map();
    for (const [action, codes] of Object.entries(CONFIG.KEYS)) {
      for (const code of codes) {
        if (!this._codeMap.has(code)) this._codeMap.set(code, []);
        this._codeMap.get(code).push(action);
      }
    }
    // Bir eylem birden çok tuşa bağlı olabilir: basılı tuşları say
    this._keysDown = new Set();

    this.gamepadIndex = -1;
    this._padDown = {};       // eylem -> bool (önceki gamepad durumu)
    this._touchDown = {};     // eylem -> bool (ekrandaki dokunmatik tuşlar, ui/TouchControls.js)
    this.lastDevice = 'keyboard';
    this.enabled = true;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onBlur = this._onBlur.bind(this);
    this._onPadConnect = (e) => {
      if (this.gamepadIndex === -1) this.gamepadIndex = e.gamepad.index;
    };
    this._onPadDisconnect = (e) => {
      if (this.gamepadIndex === e.gamepad.index) this.gamepadIndex = -1;
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._onBlur();
    });
    window.addEventListener('gamepadconnected', this._onPadConnect);
    window.addEventListener('gamepaddisconnected', this._onPadDisconnect);
  }

  destroy() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    window.removeEventListener('gamepadconnected', this._onPadConnect);
    window.removeEventListener('gamepaddisconnected', this._onPadDisconnect);
  }

  // ---------------- Sorgular ----------------

  down(action) {
    return this.actions[action].down;
  }

  pressed(action) {
    return this.actions[action].pressed;
  }

  released(action) {
    return this.actions[action].released;
  }

  heldTime(action) {
    return this.actions[action].heldTime;
  }

  /** Eylem son `window` saniye içinde basıldıysa true (jump buffering vb.). */
  buffered(action, window = CONFIG.INPUT.BUFFER_TIME) {
    return this.actions[action].sincePressed <= window;
  }

  /** Tamponlanmış basışı tüketir; aynı basış iki kez tetiklenmez. */
  consume(action) {
    const s = this.actions[action];
    s.sincePressed = Infinity;
    s.pressed = false;
  }

  /** -1 / 0 / 1 yatay yön */
  axisX() {
    return (this.down('right') ? 1 : 0) - (this.down('left') ? 1 : 0);
  }

  /** -1 (yukarı) / 0 / 1 (aşağı) dikey yön */
  axisY() {
    return (this.down('down') ? 1 : 0) - (this.down('up') ? 1 : 0);
  }

  anyPressed() {
    for (const a of ACTIONS) if (this.actions[a].pressed) return true;
    return false;
  }

  /** Tüm durumları sıfırlar (sahne geçişlerinde basılı tuşun sızmasını önler). */
  reset() {
    this._keysDown.clear();
    for (const a of ACTIONS) {
      const s = this.actions[a];
      s.down = s.pressed = s.released = false;
      s._rawDown = false;
      s._hits = s._releases = 0;
      s.heldTime = 0;
      s.sincePressed = Infinity;
    }
    this._padDown = {};
    this._touchDown = {};
  }

  /**
   * Dokunmatik tuş durumu (ekrandaki sanal tuşlar). Klavye/gamepad ile aynı kenar mantığı:
   * eyleme bağlı başka bir kaynak hâlâ basılıysa bırakma sayılmaz.
   */
  setTouch(action, isDown) {
    const s = this.actions[action];
    if (!s) return;
    const was = !!this._touchDown[action];
    if (was === isDown) return;
    this._touchDown[action] = isDown;
    this.lastDevice = 'touch';
    if (isDown) {
      if (!s._rawDown) s._hits++;
      s._rawDown = true;
    } else {
      const otherHeld = CONFIG.KEYS[action].some((c) => this._keysDown.has(c)) || this._padDown[action];
      if (!otherHeld) {
        if (s._rawDown) s._releases++;
        s._rawDown = false;
      }
    }
  }

  // ---------------- Adım güncellemesi ----------------

  /** Her sabit simülasyon adımının başında çağrılır. */
  beginStep(dt) {
    this._pollGamepad();
    for (const a of ACTIONS) {
      const s = this.actions[a];
      const wasDown = s.down;
      s.down = this.enabled && s._rawDown;
      s.pressed = this.enabled && (s._hits > 0 || (s.down && !wasDown));
      s.released = this.enabled && (s._releases > 0 || (!s.down && wasDown));
      s._hits = 0;
      s._releases = 0;

      if (s.pressed) {
        s.sincePressed = 0;
        s.heldTime = 0;
      } else {
        s.sincePressed += dt;
      }
      if (s.down) s.heldTime += dt;
      else if (!s.pressed) s.heldTime = 0;
    }
  }

  // ---------------- Olay işleyicileri ----------------

  _onKeyDown(e) {
    if (!this.allowKeyboard) return;
    const actions = this._codeMap.get(e.code);
    if (!actions) return;
    // Tarayıcı kaydırma/sekme davranışlarını engelle (F3/F4 dahil)
    e.preventDefault();
    if (e.repeat) return;
    this.lastDevice = 'keyboard';
    this._keysDown.add(e.code);
    for (const a of actions) {
      const s = this.actions[a];
      if (!s._rawDown) s._hits++;
      s._rawDown = true;
    }
  }

  _onKeyUp(e) {
    if (!this.allowKeyboard) return;
    const actions = this._codeMap.get(e.code);
    if (!actions) return;
    e.preventDefault();
    this._keysDown.delete(e.code);
    for (const a of actions) {
      // Eyleme bağlı başka bir tuş hâlâ basılıysa bırakma sayılmaz
      const stillHeld = CONFIG.KEYS[a].some((c) => this._keysDown.has(c)) || this._padDown[a] || this._touchDown[a];
      if (!stillHeld) {
        const s = this.actions[a];
        if (s._rawDown) s._releases++;
        s._rawDown = false;
      }
    }
  }

  _onBlur() {
    // Pencere odağı kaybolunca takılı kalan tuşları bırak
    this._keysDown.clear();
    for (const a of ACTIONS) {
      const s = this.actions[a];
      if (s._rawDown) s._releases++;
      s._rawDown = false;
    }
    this._padDown = {};
    this._touchDown = {};
  }

  _pollGamepad() {
    if (!this.allowPad) return;
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    if (!pads) return;
    let pad = this.gamepadIndex >= 0 ? pads[this.gamepadIndex] : null;
    if (!pad) {
      for (const p of pads) {
        if (p && p.connected) {
          pad = p;
          this.gamepadIndex = p.index;
          break;
        }
      }
    }
    if (!pad) return;

    const dz = CONFIG.INPUT.GAMEPAD_DEADZONE;
    const ax = pad.axes[0] || 0;
    const ay = pad.axes[1] || 0;

    for (const a of ACTIONS) {
      const buttons = CONFIG.PAD[a];
      let isDown = false;
      if (buttons) {
        for (const b of buttons) {
          const btn = pad.buttons[b];
          if (btn && (btn.pressed || btn.value > 0.5)) {
            isDown = true;
            break;
          }
        }
      }
      if (a === 'left' && ax < -dz) isDown = true;
      if (a === 'right' && ax > dz) isDown = true;
      if (a === 'up' && ay < -dz) isDown = true;
      if (a === 'down' && ay > dz) isDown = true;

      const was = !!this._padDown[a];
      if (isDown === was) continue;
      this._padDown[a] = isDown;
      this.lastDevice = 'gamepad';

      const s = this.actions[a];
      const keyHeld = CONFIG.KEYS[a].some((c) => this._keysDown.has(c)) || this._touchDown[a];
      if (isDown) {
        if (!s._rawDown) s._hits++;
        s._rawDown = true;
      } else if (!keyHeld) {
        if (s._rawDown) s._releases++;
        s._rawDown = false;
      }
    }
  }
}
