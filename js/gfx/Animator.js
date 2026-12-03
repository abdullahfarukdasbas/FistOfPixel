// Kare tabanlı animasyon oynatıcı.
// Tanım: { frames: ['spriteAdı', ...], fps: 10, loop: true, durations?: [sn, ...], next?: 'anim' }
// - durations verilirse her karenin kendi süresi olur (vuruş karesi daha uzun vb.).
// - onFrame(name, index) olay kareleri için (FAZ 2'de hitbox aktivasyonu).

export class Animator {
  /** @param {Record<string, {frames:string[], fps?:number, loop?:boolean, durations?:number[], next?:string}>} defs */
  constructor(defs) {
    this.defs = defs;
    this.name = null;
    this.def = null;
    this.index = 0;
    this.time = 0;       // geçerli karede geçen süre
    this.total = 0;      // animasyonda geçen toplam süre
    this.done = false;
    this.speed = 1;
    this.onFrame = null; // (animName, frameIndex) => void
    this.onEnd = null;   // (animName) => void
  }

  /**
   * Animasyonu başlatır. Aynı animasyon zaten oynuyorsa `force` olmadan baştan başlamaz.
   */
  play(name, force = false) {
    if (!force && this.name === name) return;
    const def = this.defs[name];
    if (!def) throw new Error(`Animator: bilinmeyen animasyon "${name}"`);
    this.name = name;
    this.def = def;
    this.index = 0;
    this.time = 0;
    this.total = 0;
    this.done = false;
    if (this.onFrame) this.onFrame(name, 0);
  }

  frameDuration(i) {
    const d = this.def;
    if (d.durations) return d.durations[i] ?? d.durations[d.durations.length - 1];
    return 1 / (d.fps || 10);
  }

  update(dt) {
    if (!this.def || this.done) return;
    const d = this.def;
    this.time += dt * this.speed;
    this.total += dt * this.speed;
    let dur = this.frameDuration(this.index);
    // Büyük dt'lerde birden çok kare atlanabilir
    while (this.time >= dur) {
      this.time -= dur;
      if (this.index < d.frames.length - 1) {
        this.index++;
      } else if (d.loop !== false) {
        this.index = 0;
      } else {
        this.done = true;
        this.time = 0;
        if (this.onEnd) this.onEnd(this.name);
        if (d.next) this.play(d.next, true);
        return;
      }
      if (this.onFrame) this.onFrame(this.name, this.index);
      dur = this.frameDuration(this.index);
    }
  }

  /** Geçerli karenin sprite adı. */
  get frame() {
    return this.def ? this.def.frames[this.index] : null;
  }

  /** Animasyonun toplam süresi (döngüsüz animasyonlar için). */
  get duration() {
    if (!this.def) return 0;
    let t = 0;
    for (let i = 0; i < this.def.frames.length; i++) t += this.frameDuration(i);
    return t;
  }

  is(name) {
    return this.name === name;
  }
}
