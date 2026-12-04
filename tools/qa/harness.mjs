// Node smoke-test harness: stubs DOM / Canvas / WebAudio / localStorage and boots the game.
import { pathToFileURL } from 'node:url';

const listeners = {};
const docListeners = {};
const errors = [];

function makeCtx() {
  const target = {
    fillStyle: '#000', globalAlpha: 1, globalCompositeOperation: 'source-over', imageSmoothingEnabled: false,
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    drawImage: (img, ...a) => {
      if (!img || typeof img !== 'object') throw new Error('drawImage: invalid image ' + img);
      for (const v of a) if (!Number.isFinite(v)) throw new Error('drawImage: non-finite arg ' + a.join(','));
    },
    fillRect: (...a) => { for (const v of a) if (Number.isNaN(v)) throw new Error('fillRect NaN ' + a.join(',')); },
  };
  return new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k];
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}

function makeCanvas() {
  const c = {
    width: 300, height: 150, style: {}, classList: { toggle() {} },
    getContext() { return this._ctx || (this._ctx = makeCtx()); },
    addEventListener() {}, focus() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 384, height: 216 }; },
  };
  return c;
}

// ---------------- WebAudio stub with validation ----------------
const audioStats = { osc: 0, noise: 0, live: 0, maxLive: 0 };
class Param {
  constructor(v = 0) { this.value = v; }
  _chk(v, t, name) {
    if (!Number.isFinite(v) || !Number.isFinite(t)) throw new TypeError(`${name}: non-finite ${v} @ ${t}`);
  }
  setValueAtTime(v, t) { this._chk(v, t, 'setValueAtTime'); this.value = v; return this; }
  linearRampToValueAtTime(v, t) { this._chk(v, t, 'linearRamp'); this.value = v; return this; }
  exponentialRampToValueAtTime(v, t) {
    this._chk(v, t, 'expRamp');
    if (v <= 0) throw new RangeError('expRamp to non-positive ' + v);
    this.value = v; return this;
  }
  setTargetAtTime(v, t, c) { this._chk(v, t, 'setTarget'); if (!(c > 0)) throw new RangeError('timeConstant'); this.value = v; return this; }
  cancelScheduledValues(t) { this._chk(0, t, 'cancel'); return this; }
}
class Node_ {
  connect(n) { return n; }
  disconnect() {}
}
class FakeAC {
  constructor() { this.currentTime = 0; this.state = 'suspended'; this.sampleRate = 8000; this.destination = new Node_(); }
  resume() { this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  createGain() { const n = new Node_(); n.gain = new Param(1); return n; }
  createOscillator() {
    audioStats.osc++;
    const n = new Node_(); n.frequency = new Param(440); n.detune = new Param(0); n.type = 'sine';
    n.setPeriodicWave = () => {};
    n.start = (t) => { if (!Number.isFinite(t)) throw new Error('osc start'); audioStats.live++; audioStats.maxLive = Math.max(audioStats.maxLive, audioStats.live); };
    n.stop = (t) => { if (!Number.isFinite(t)) throw new Error('osc stop'); n._stopAt = t; pending.push(n); };
    return n;
  }
  createBufferSource() {
    audioStats.noise++;
    const n = new Node_(); n.playbackRate = new Param(1);
    n.start = (t, off) => { if (!Number.isFinite(t)) throw new Error('src start'); audioStats.live++; };
    n.stop = (t) => { n._stopAt = t; pending.push(n); };
    return n;
  }
  createBiquadFilter() { const n = new Node_(); n.frequency = new Param(350); n.Q = new Param(1); return n; }
  createDynamicsCompressor() { const n = new Node_(); for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = new Param(0); return n; }
  createPeriodicWave(re, im) { for (const v of [...re, ...im]) if (!Number.isFinite(v)) throw new Error('periodic NaN'); return {}; }
  createBuffer(ch, len, sr) { const d = new Float32Array(len); return { getChannelData: () => d, length: len }; }
}
const pending = [];
export function advanceAudio(dt) {
  const ac = globalThis.__ac;
  if (!ac) return;
  ac.currentTime += dt;
  for (let i = pending.length - 1; i >= 0; i--) {
    if (pending[i]._stopAt <= ac.currentTime) {
      const n = pending.splice(i, 1)[0];
      audioStats.live--;
      if (n.onended) n.onended();
    }
  }
}

// ---------------- globals ----------------
const store = new Map();
globalThis.window = globalThis;
globalThis.innerWidth = 1536;
globalThis.innerHeight = 864;
globalThis.devicePixelRatio = 1;
// Testler konak diline bakmadan Turkce calisir (?lang= verilmediyse tr zorlanir)
const _qs = process.env.QS || '';
globalThis.location = { search: /lang=/.test(_qs) ? _qs : _qs + (_qs.includes('?') ? '&' : '?') + 'lang=tr' };
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.__store = store;
globalThis.addEventListener = (ev, fn) => { (listeners[ev] ||= []).push(fn); };
globalThis.removeEventListener = (ev, fn) => { listeners[ev] = (listeners[ev] || []).filter((f) => f !== fn); };
globalThis.document = {
  readyState: 'complete', hidden: false,
  createElement: () => makeCanvas(),
  getElementById: () => makeCanvas(),
  addEventListener: (ev, fn) => { (docListeners[ev] ||= []).push(fn); },
};
globalThis.AudioContext = function () { const ac = new FakeAC(); globalThis.__ac = ac; return ac; };
let rafCb = null;
globalThis.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
globalThis.cancelAnimationFrame = () => {};

export function key(code, type = 'keydown') {
  for (const fn of listeners[type] || []) fn({ code, repeat: false, preventDefault() {} });
}
export async function tap(code, frames = 2) {
  key(code, 'keydown');
  await run(frames);
  key(code, 'keyup');
  await run(1);
}
export function setHidden(h) {
  document.hidden = h;
  for (const fn of docListeners.visibilitychange || []) fn();
}

let now = 1000;
export async function run(frames, ms = 1000 / 60) {
  for (let i = 0; i < frames; i++) {
    now += ms;
    const cb = rafCb;
    rafCb = null;
    try {
      cb(now);
    } catch (e) {
      errors.push(e);
      throw e;
    }
    advanceAudio(ms / 1000);
    if (globalThis.__game) globalThis.__game.music._tick();
    await null;
  }
}
export function skipTime(ms) { now += ms; }

export { errors, audioStats, store };

// Hikaye ara sahneleri eski akış testlerinde kapalı (test11 açıkça `game.cutscenes = true` yapar)
globalThis.__FOP_NO_CUTSCENES = true;
globalThis.__FOP_NO_POWERDROPS = true;   // rastgele güç düşmesi eski testleri bozmasın (test27 zorunlu düşmeyi dener)

export async function boot(root) {
  await import(pathToFileURL(root + '/js/main.js').href);
  // give microtasks a turn
  await new Promise((r) => setTimeout(r, 0));
  return globalThis.__game;
}
