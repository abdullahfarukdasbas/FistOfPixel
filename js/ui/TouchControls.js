// Dokunmatik kontroller (telefon / tablet): ekranın üstüne yarı saydam sanal tuşlar.
// - Sol yarı: yüzen analog çubuk (parmağın değdiği yer merkez olur), 8 yön; menülerde yukarı/aşağı/sağ/sol.
// - Sağ alt: VUR, ZIPLA, ATES, ATIL, DEGIS, ULTI (oyun içi) ya da TAMAM / GERI (+ ekrana göre MOD / DEGIS / SIFIRLA).
// - Sağ üst köşe (alt alta): duraklat ve tam ekran. Dik tutulan telefonda "TELEFONU YAN CEVIR" uyarısı.
// Tuşlar Input.setTouch ile klavye/gamepad'in kullandığı aynı eylemlere basar; oyun mantığı hiçbir şey bilmez.
// Katman yalnız dokunmatik cihazda (ilk dokunuşta ya da ?touch=1 ile) açılır; klavye/kol kullanılınca gizlenir.

import { t } from '../core/i18n.js';

const PLAY_SCENES = new Set(['level', 'survival', 'bossrush']);

// Tuş tanımları: id, yazı, basılan eylemler, konum (vmin: sağ / alt), çap (vmin), renk
const PLAY_BUTTONS = [
  { id: 'jump', label: 'ZIPLA', actions: ['jump', 'confirm'], r: 3, b: 6, size: 17, color: '#3ce0a0' },
  { id: 'attack', label: 'VUR', actions: ['attack', 'confirm'], r: 22, b: 3, size: 17, color: '#e43b44' },
  { id: 'shoot', label: 'ATES', actions: ['shoot'], r: 23, b: 22, size: 13, color: '#feae34' },
  { id: 'dash', label: 'ATIL', actions: ['dash'], r: 5, b: 25, size: 13, color: '#8aa0c8' },
  { id: 'swap', label: 'DEGIS', actions: ['swap'], r: 39, b: 3, size: 11, color: '#c0cbdc' },
  { id: 'special', label: 'ULTI', actions: ['special'], r: 38, b: 16, size: 12, color: '#b55088', ulti: true },
  { id: 'interact', label: 'GIR', actions: ['up'], r: 20, b: 39, size: 14, color: '#ffe762', interact: true },
];
const MENU_BUTTONS = [
  { id: 'ok', label: 'TAMAM', actions: ['confirm'], r: 3, b: 6, size: 17, color: '#3ce0a0' },
  { id: 'back', label: 'GERI', actions: ['back'], r: 22, b: 3, size: 15, color: '#e43b44' },
  // Ekrana özel tuşlar (yalnız ilgili menüde görünür)
  { id: 'mswap', label: 'DEGIS', actions: ['swap'], r: 23, b: 21, size: 12, color: '#c0cbdc', scenes: ['levelselect', 'skilltree'] },
  { id: 'mode', label: 'MOD', actions: ['nightmare'], r: 5, b: 25, size: 12, color: '#b55088', scenes: ['levelselect'] },
  { id: 'reset', label: 'SIFIRLA', actions: ['retry'], r: 5, b: 25, size: 12, color: '#feae34', scenes: ['skilltree'] },
];

const CSS = `
#touch{position:fixed;inset:0;z-index:10;pointer-events:none;display:none;font-family:monospace;font-weight:bold;
  -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:none}
#touch.on{display:block}
#touch .tz{position:absolute;left:0;bottom:0;width:45vw;height:75vh;pointer-events:auto;touch-action:none}
#touch .tb{position:absolute;border-radius:50%;pointer-events:auto;touch-action:none;display:flex;align-items:center;
  justify-content:center;color:#fff;background:rgba(20,16,32,.38);border:.5vmin solid;letter-spacing:.05em;
  text-shadow:0 0 .5vmin #000,0 .3vmin 0 #000;box-shadow:0 0 1.5vmin rgba(0,0,0,.5)}
#touch .tb.dn{background:rgba(255,255,255,.32);transform:scale(.93)}
#touch .tb.off{opacity:.35}
#touch .tb.hide{display:none}
#touch .sb{position:absolute;width:24vmin;height:24vmin;margin:-12vmin 0 0 -12vmin;border-radius:50%;
  border:.5vmin solid rgba(255,255,255,.35);background:rgba(20,16,32,.25);pointer-events:none}
#touch .sk{position:absolute;width:11vmin;height:11vmin;margin:-5.5vmin 0 0 -5.5vmin;border-radius:50%;
  background:rgba(255,255,255,.4);border:.4vmin solid rgba(255,255,255,.7);pointer-events:none}
#touch .sb.idle{opacity:.55}
#touch .tt{position:absolute;right:2vmin;width:10vmin;height:10vmin;border-radius:2vmin;pointer-events:auto;
  touch-action:none;display:flex;align-items:center;justify-content:center;color:#fff;font-size:3.4vmin;
  background:rgba(20,16,32,.45);border:.4vmin solid rgba(255,255,255,.5)}
#touch .tt.dn{background:rgba(255,255,255,.35)}
#rotate{position:fixed;inset:0;z-index:20;display:none;align-items:center;justify-content:center;flex-direction:column;
  gap:4vmin;background:#0b0a12;color:#feae34;font-family:monospace;font-weight:bold;font-size:6vmin;text-align:center}
#rotate.on{display:flex}
#rotate .ph{width:14vmin;height:24vmin;border:1vmin solid #e8e6f0;border-radius:2.5vmin;animation:fopRot 2s infinite}
@keyframes fopRot{0%,30%{transform:rotate(0)}60%,100%{transform:rotate(-90deg)}}
`;

/** Dokunmatik cihaz mı (kaba işaretçi ya da dokunma noktası). */
export function isTouchDevice() {
  if (typeof window === 'undefined') return false;
  const coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : false;
  return coarse || (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
}

export class TouchControls {
  /** @param {import('../core/Game.js').Game} game */
  constructor(game) {
    this.game = game;
    this.input = game.input;
    this.active = false;     // katman kuruldu mu
    this.visible = false;
    this.mode = '';          // 'play' | 'menu' | 'none'
    this.stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
    this.buttons = [];
    this._sceneName = '';
    if (typeof document === 'undefined') return;
    const force = /[?&]touch=1/.test(location.search);
    if (force) this.activate();
    else {
      // İlk gerçek dokunuşta aç (dokunmatik ekranlı dizüstünde fareyle oynayan görmez)
      this._first = (e) => {
        if (e.pointerType === 'touch' || e.type === 'touchstart') {
          this.activate();
          this._fullscreen();
        }
      };
      window.addEventListener('pointerdown', this._first, true);
      window.addEventListener('touchstart', this._first, { capture: true, passive: true });
    }
  }

  activate() {
    if (this.active) return;
    this.active = true;
    if (this._first) {
      window.removeEventListener('pointerdown', this._first, true);
      window.removeEventListener('touchstart', this._first, true);
    }
    this._build();
    this.input.lastDevice = 'touch';
    // Telefonda görüntü ekranı doldursun (tam sayı ölçek küçük kalıyor)
    const r = this.game.renderer;
    if (r) { r.fill = true; r.resize(); }
    this._orient();
  }

  _build() {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    const root = document.createElement('div');
    root.id = 'touch';
    this.root = root;

    // Analog çubuk bölgesi
    const zone = document.createElement('div');
    zone.className = 'tz';
    const base = document.createElement('div');
    base.className = 'sb idle';
    const knob = document.createElement('div');
    knob.className = 'sk';
    root.append(zone, base, knob);
    this.zone = zone;
    this.base = base;
    this.knob = knob;
    zone.addEventListener('pointerdown', (e) => this._stickDown(e));
    zone.addEventListener('pointermove', (e) => this._stickMove(e));
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) zone.addEventListener(ev, (e) => this._stickUp(e));

    // Eylem tuşları
    for (const def of [...PLAY_BUTTONS.map((d) => ({ ...d, mode: 'play' })), ...MENU_BUTTONS.map((d) => ({ ...d, mode: 'menu' }))]) {
      const el = document.createElement('div');
      el.className = 'tb';
      el.textContent = t(def.label);
      el.style.right = `${def.r}vmin`;
      el.style.bottom = `${def.b}vmin`;
      el.style.width = el.style.height = `${def.size}vmin`;
      el.style.fontSize = `${Math.max(2.6, def.size * 0.22)}vmin`;
      el.style.borderColor = def.color;
      root.appendChild(el);
      const btn = { def, el, pointers: new Set() };
      this._bindPress(el, btn.pointers, (down) => this._press(btn, down));
      this.buttons.push(btn);
    }

    // Üst tuşlar: duraklat + tam ekran
    const pause = this._topButton('II', 2, () => {}, ['pause', 'back']);
    const fs = this._topButton(t('TAM'), 14, () => this._fullscreen(), null);
    this.pauseBtn = pause;
    this.fsBtn = fs;

    document.body.appendChild(root);

    // Dik ekran uyarısı
    const rot = document.createElement('div');
    rot.id = 'rotate';
    rot.innerHTML = '<div class="ph"></div><div></div>';
    rot.lastChild.textContent = t('TELEFONU YAN CEVIR');
    document.body.appendChild(rot);
    this.rotate = rot;
    const onOrient = () => this._orient();
    window.addEventListener('resize', onOrient);
    window.addEventListener('orientationchange', onOrient);

    // Uzun basışta bağlam menüsü / büyüteç çıkmasın
    root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Dil degisince dokunmatik tus yazilarini yeniler. */
  relabel() {
    if (!this.root) return;
    for (const b of this.buttons) b.el.textContent = t(b.def.label);
    if (this.fsBtn) this.fsBtn.el.textContent = t('TAM');
    if (this.rotate && this.rotate.lastChild) this.rotate.lastChild.textContent = t('TELEFONU YAN CEVIR');
  }

  _topButton(text, top, onTap, actions) {
    const el = document.createElement('div');
    el.className = 'tt';
    el.textContent = text;
    el.style.top = `${top}vmin`;
    this.root.appendChild(el);
    const pointers = new Set();
    this._bindPress(el, pointers, (down) => {
      el.classList.toggle('dn', down);
      if (actions) for (const a of actions) this.input.setTouch(a, down);
      if (down) onTap();
    });
    return { el, actions, pointers };
  }

  /** Bir elemana çoklu dokunuş güvenli basma/bırakma bağlar. */
  _bindPress(el, pointers, cb) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* eski tarayıcı */ }
      const was = pointers.size > 0;
      pointers.add(e.pointerId);
      if (!was) cb(true);
    });
    const up = (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.delete(e.pointerId);
      if (pointers.size === 0) cb(false);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  }

  _press(btn, down) {
    btn.el.classList.toggle('dn', down);
    for (const a of btn.def.actions) this.input.setTouch(a, down);
  }

  // ---------------- Analog çubuk ----------------

  _stickDown(e) {
    if (this.stick.id !== null) return;
    e.preventDefault();
    try { this.zone.setPointerCapture(e.pointerId); } catch (_) { /* eski tarayıcı */ }
    this.stick.id = e.pointerId;
    this.stick.ox = this.stick.x = e.clientX;
    this.stick.oy = this.stick.y = e.clientY;
    this.base.classList.remove('idle');
    this._stickApply();
  }

  _stickMove(e) {
    if (e.pointerId !== this.stick.id) return;
    this.stick.x = e.clientX;
    this.stick.y = e.clientY;
    this._stickApply();
  }

  _stickUp(e) {
    if (e.pointerId !== this.stick.id) return;
    this.stick.id = null;
    this.base.classList.add('idle');
    for (const a of ['left', 'right', 'up', 'down']) this.input.setTouch(a, false);
    this._placeIdleStick();
  }

  _stickApply() {
    const vmin = Math.min(window.innerWidth, window.innerHeight) / 100;
    const maxR = 10 * vmin;
    let dx = this.stick.x - this.stick.ox;
    let dy = this.stick.y - this.stick.oy;
    const d = Math.hypot(dx, dy);
    // Parmak çok uzaklaşırsa merkez peşinden gelir (yön değiştirmek kolay olsun)
    if (d > maxR * 1.6) {
      const k = (d - maxR * 1.6) / d;
      this.stick.ox += dx * k;
      this.stick.oy += dy * k;
      dx = this.stick.x - this.stick.ox;
      dy = this.stick.y - this.stick.oy;
    }
    const dead = 3.2 * vmin;
    const ax = Math.abs(dx);
    const ay = Math.abs(dy);
    // Yatay hareket öncelikli: yürürken yanlışlıkla eğilme / yukarı olmasın
    const horiz = ax > dead && ax > ay * 0.45;
    const vert = ay > dead * 1.3 && ay > ax * 0.75;
    this.input.setTouch('left', horiz && dx < 0);
    this.input.setTouch('right', horiz && dx > 0);
    this.input.setTouch('up', vert && dy < 0);
    this.input.setTouch('down', vert && dy > 0);
    // Görsel
    const kd = Math.min(Math.hypot(dx, dy), maxR);
    const ang = Math.atan2(dy, dx);
    this._pos(this.base, this.stick.ox, this.stick.oy);
    this._pos(this.knob, this.stick.ox + Math.cos(ang) * kd, this.stick.oy + Math.sin(ang) * kd);
  }

  _placeIdleStick() {
    const vmin = Math.min(window.innerWidth, window.innerHeight) / 100;
    const x = 18 * vmin;
    const y = window.innerHeight - 20 * vmin;
    this._pos(this.base, x, y);
    this._pos(this.knob, x, y);
  }

  _pos(el, x, y) {
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }

  // ---------------- Ekran ----------------

  _fullscreen() {
    const d = document;
    const el = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) return;
    const req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) return;
    try {
      const p = req.call(el);
      const lock = () => { try { screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {}); } catch (_) { /* yok */ } };
      if (p && p.then) p.then(lock).catch(() => {});
      else lock();
    } catch (_) { /* izin yok */ }
  }

  _orient() {
    if (!this.rotate) return;
    const portrait = window.innerHeight > window.innerWidth * 1.05;
    const warn = this.visible && portrait;
    if (!warn) this._autoPaused = false;
    this._warned = warn;
    this.rotate.classList.toggle('on', warn);
    if (this.stick.id === null) this._placeIdleStick();
  }

  /** Her sabit adımda (Game._update): görünürlük ve sahneye göre tuş takımı. */
  update() {
    if (!this.active) return;
    const dev = this.input.lastDevice;
    const show = dev === 'touch';
    if (show !== this.visible) {
      this.visible = show;
      this.root.classList.toggle('on', show);
      if (!show) this._releaseAll();
      this._orient();
    }
    if (!show) return;
    const top = this.game.scenes.top;
    const name = top ? top.name : '';
    const mode = PLAY_SCENES.has(name) ? 'play' : name === 'versus' ? 'none' : 'menu';
    const p = mode === 'play' && top ? top.player : null;
    const ulti = !!(p && p.hasSkill && p.hasSkill('ultimate'));
    const interactLabel = mode === 'play' && top
      ? (top.nearShop ? 'DUKKAN'
        : (top.nearExit ? 'GIR'
          : (top.env && p && top.env.canInteract && top.env.canInteract(p) ? 'GIR' : '')))
      : '';
    if (mode !== this.mode || name !== this._sceneName || ulti !== this._ulti || interactLabel !== this._interact) {
      if (mode !== this.mode) this._releaseAll();
      this.mode = mode;
      this._sceneName = name;
      this._ulti = ulti;
      this._interact = interactLabel;
      for (const b of this.buttons) {
        const d = b.def;
        let vis = d.mode === mode;
        if (vis && d.scenes) vis = d.scenes.includes(name);
        if (vis && d.ulti) vis = ulti;
        if (vis && d.interact) {
          vis = !!interactLabel;
          if (vis) b.el.textContent = t(interactLabel);
        }
        b.el.classList.toggle('hide', !vis);
      }
      const stickOn = mode !== 'none';
      this.zone.style.display = this.base.style.display = this.knob.style.display = stickOn ? '' : 'none';
      this.fsBtn.el.style.display = (document.fullscreenEnabled || document.webkitFullscreenEnabled) ? '' : 'none';
    }
    // Oyun sürerken telefon dik çevrilirse bir kez duraklat (uyarının arkasında dövülmesin)
    if (this._warned && mode === 'play' && !this._autoPaused) {
      this._autoPaused = true;
      this.input.setTouch('pause', true);
      this.input.setTouch('pause', false);
    }
  }

  _releaseAll() {
    for (const b of this.buttons) {
      if (b.pointers.size) { b.pointers.clear(); this._press(b, false); }
    }
    if (this.stick.id !== null) this._stickUp({ pointerId: this.stick.id });
  }
}
