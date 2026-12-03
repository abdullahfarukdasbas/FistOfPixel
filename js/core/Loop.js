// Sabit adımlı oyun döngüsü (accumulator) + interpolasyonlu render.
// - update(dt) her zaman CONFIG.LOOP.STEP ile çağrılır → fizik kare hızından bağımsız.
// - render(alpha) her animasyon karesinde bir kez; alpha = [0,1) arası ara değer.
// - Hit-stop: `freeze(sn)` süresince simülasyon adımları atlanır, `frozenUpdate`
//   çağrılmaya devam eder (ekran sarsıntısı / flash akmaya devam etsin diye).

import { CONFIG } from '../config.js';

export class Loop {
  /**
   * @param {object} hooks
   * @param {(dt:number)=>void} hooks.update        sabit adım simülasyonu
   * @param {(alpha:number)=>void} hooks.render     kare başına çizim
   * @param {(dt:number)=>void} [hooks.frozenUpdate] hit-stop sırasında sabit adım
   * @param {(dt:number)=>void} [hooks.frame]       gerçek kare süresiyle (UI anim vb.)
   */
  constructor({ update, render, frozenUpdate = null, frame = null }) {
    this.update = update;
    this.render = render;
    this.frozenUpdate = frozenUpdate;
    this.frame = frame;

    this.step = CONFIG.LOOP.STEP;
    this.maxFrame = CONFIG.LOOP.MAX_FRAME;
    this.maxSteps = CONFIG.LOOP.MAX_STEPS;

    this.running = false;
    this.timeScale = 1;        // yavaş çekim için (0..1)
    this.accumulator = 0;
    this.lastTime = 0;
    this.freezeTime = 0;       // kalan hit-stop süresi (sn)
    this.simTime = 0;          // toplam simüle edilmiş süre
    this.frameCount = 0;
    this.stepCount = 0;

    // İstatistik
    this.fps = 60;
    this.frameMs = 0;
    this.updateMs = 0;
    this.renderMs = 0;
    this._fpsAccum = 0;
    this._fpsFrames = 0;

    this._raf = 0;
    this._tick = this._tick.bind(this);
    this._resetNext = false;
    // Sekme geri gelince ilk kare uzun bir boşluk görür: zamanı sıfırla ki
    // birikmiş adımlar tek karede koşup "ışınlanma" yapmasın.
    document.addEventListener('visibilitychange', () => this.resetTiming());
    window.addEventListener('focus', () => this.resetTiming());
  }

  /** Sonraki karede gerçek zaman farkını yok say (duraklatma dönüşü, sekme değişimi). */
  resetTiming() {
    this._resetNext = true;
    this.accumulator = 0;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this._raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this._raf);
  }

  /** Hit-stop uygular; üst üste binen istekler en uzun olanı korur. */
  freeze(seconds) {
    if (seconds > this.freezeTime) this.freezeTime = seconds;
  }

  get frozen() {
    return this.freezeTime > 0;
  }

  _tick(now) {
    if (!this.running) return;
    this._raf = requestAnimationFrame(this._tick);

    let frameTime = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (frameTime < 0) frameTime = 0;
    if (this._resetNext) {
      this._resetNext = false;
      frameTime = this.step;
    }
    // Takılma (sekme arka planda kısıldı, GC, debugger): kayıp zamanı telafi etme,
    // tek adım ilerle — oyuncu/düşmanlar ileri sıçramaz
    if (frameTime > this.maxFrame) frameTime = this.step;

    // FPS ölçümü (gerçek zaman)
    this.frameMs = frameTime * 1000;
    this._fpsAccum += frameTime;
    this._fpsFrames++;
    if (this._fpsAccum >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsAccum = 0;
      this._fpsFrames = 0;
    }

    if (this.frame) this.frame(frameTime);

    this.accumulator += frameTime * this.timeScale;

    const t0 = performance.now();
    let steps = 0;
    while (this.accumulator >= this.step && steps < this.maxSteps) {
      if (this.freezeTime > 0) {
        this.freezeTime = Math.max(0, this.freezeTime - this.step);
        if (this.frozenUpdate) this.frozenUpdate(this.step);
      } else {
        this.update(this.step);
        this.simTime += this.step;
      }
      this.accumulator -= this.step;
      steps++;
      this.stepCount++;
    }
    // Çok fazla birikmişse (yavaş cihaz) fazlasını at — spiral-of-death önlemi
    if (steps >= this.maxSteps) this.accumulator = 0;

    const t1 = performance.now();
    // Donmuşken interpolasyon yapma: görüntü tam olarak donuk kalsın
    const alpha = this.freezeTime > 0 ? 1 : this.accumulator / this.step;
    this.render(alpha);
    const t2 = performance.now();

    this.updateMs = t1 - t0;
    this.renderMs = t2 - t1;
    this.frameCount++;
  }
}
