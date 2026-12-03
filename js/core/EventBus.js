// Modüller arası gevşek bağlı olay sistemi.
// Örn: bus.emit('hit', { attacker, target, damage }) — ses, HUD ve FX ayrı ayrı dinler.

export class EventBus {
  constructor() {
    /** @type {Map<string, Array<{fn: Function, ctx: any, once: boolean}>>} */
    this._handlers = new Map();
    this._emitDepth = 0;
    this._pendingRemovals = [];
  }

  /** Dinleyici ekler; kaldırmak için çağrılabilir bir fonksiyon döndürür. */
  on(event, fn, ctx = null) {
    return this._add(event, fn, ctx, false);
  }

  once(event, fn, ctx = null) {
    return this._add(event, fn, ctx, true);
  }

  off(event, fn, ctx = null) {
    const list = this._handlers.get(event);
    if (!list) return;
    for (let i = list.length - 1; i >= 0; i--) {
      const h = list[i];
      if (h.fn === fn && (ctx === null || h.ctx === ctx)) {
        if (this._emitDepth > 0) {
          h.dead = true;
          this._pendingRemovals.push(event);
        } else {
          list.splice(i, 1);
        }
      }
    }
    if (this._emitDepth === 0 && list.length === 0) this._handlers.delete(event);
  }

  /** Belirli bir bağlama (ör. sahne) ait tüm dinleyicileri kaldırır. */
  offContext(ctx) {
    for (const [event, list] of this._handlers) {
      for (const h of list) {
        if (h.ctx === ctx) h.dead = true;
      }
      this._pendingRemovals.push(event);
    }
    if (this._emitDepth === 0) this._flushRemovals();
  }

  emit(event, payload) {
    const list = this._handlers.get(event);
    if (!list || list.length === 0) return;
    this._emitDepth++;
    try {
      // Emit sırasında eklenen dinleyiciler bu emit'te çağrılmaz
      const n = list.length;
      for (let i = 0; i < n; i++) {
        const h = list[i];
        if (h.dead) continue;
        if (h.once) {
          h.dead = true;
          this._pendingRemovals.push(event);
        }
        h.fn.call(h.ctx, payload);
      }
    } finally {
      this._emitDepth--;
      if (this._emitDepth === 0) this._flushRemovals();
    }
  }

  clear() {
    this._handlers.clear();
    this._pendingRemovals.length = 0;
  }

  listenerCount(event) {
    const list = this._handlers.get(event);
    return list ? list.filter((h) => !h.dead).length : 0;
  }

  _add(event, fn, ctx, once) {
    if (typeof fn !== 'function') throw new TypeError(`EventBus: "${event}" için dinleyici fonksiyon değil`);
    let list = this._handlers.get(event);
    if (!list) {
      list = [];
      this._handlers.set(event, list);
    }
    list.push({ fn, ctx, once, dead: false });
    return () => this.off(event, fn, ctx);
  }

  _flushRemovals() {
    if (this._pendingRemovals.length === 0) return;
    const events = new Set(this._pendingRemovals);
    this._pendingRemovals.length = 0;
    for (const event of events) {
      const list = this._handlers.get(event);
      if (!list) continue;
      const alive = list.filter((h) => !h.dead);
      if (alive.length === 0) this._handlers.delete(event);
      else this._handlers.set(event, alive);
    }
  }
}

/** Oyun genelinde paylaşılan tek olay yolu. */
export const bus = new EventBus();
