// Kamera: yumuşak takip, ölü bölge (deadzone), yöne göre look-ahead,
// sınır kilitleme, arena kilidi (FAZ 3) ve travma tabanlı ekran sarsıntısı.
// Sabit adımda güncellenir; render sırasında önceki konumla interpolasyon yapılır.

import { CONFIG } from '../config.js';
import { clamp, damp } from '../core/MathUtil.js';
import { ScreenShake } from '../fx/ScreenShake.js';

export class Camera {
  constructor(viewW = CONFIG.VIEW_W, viewH = CONFIG.VIEW_H) {
    this.viewW = viewW;
    this.viewH = viewH;
    this.x = 0;
    this.y = 0;
    this.prevX = 0;
    this.prevY = 0;

    this.bounds = { x: 0, y: 0, w: viewW, h: viewH };
    this.lockRect = null;      // arena kilidi: kamera bu dikdörtgende kalır
    this.target = null;

    this.lookAhead = 0;
    this.lookUp = 0;           // yukarı bakma ofseti (W/↑ basılı tutulunca)
    this.focusX = 0;
    this.focusY = 0;
    this.goalX = 0;
    this.goalY = 0;

    this.cfg = CONFIG.CAMERA;
    this.deadzone = { w: this.cfg.DEADZONE_W, h: this.cfg.DEADZONE_H };

    // Sarsıntı (travma² tabanlı, fx/ScreenShake.js)
    this.shaker = new ScreenShake();
  }

  get trauma() {
    return this.shaker.trauma;
  }

  get shakeX() {
    return this.shaker.x;
  }

  get shakeY() {
    return this.shaker.y;
  }

  set shakeEnabled(v) {
    this.shaker.enabled = v;
  }

  setBounds(x, y, w, h) {
    this.bounds = { x, y, w, h };
  }

  follow(entity) {
    this.target = entity;
  }

  /** Arena kilidi: kamera verilen dünya dikdörtgeni içinde sabitlenir. */
  lockTo(rect) {
    this.lockRect = rect;
  }

  unlock() {
    this.lockRect = null;
  }

  /** 0..1 travma ekler; sarsıntı = travma² (küçük vuruşlar hafif, büyükler sert). */
  addTrauma(amount, dirX = 0) {
    this.shaker.add(amount, dirX);
  }

  /** Hedefe anında atla (spawn / ışınlanma). */
  snap() {
    if (this.target) {
      this._computeFocus(0);
      this.x = this.focusX - this.viewW / 2;
      this.y = this.focusY - this.viewH / 2;
    }
    this._clamp();
    this.prevX = this.x;
    this.prevY = this.y;
    this.goalX = this.x;
    this.goalY = this.y;
  }

  _computeFocus(dt) {
    const t = this.target;
    const moving = Math.abs(t.vx) > 10;
    const desiredLA = t.facing * this.cfg.LOOK_AHEAD * (moving ? 1 : 0.4);
    // Look-ahead hızı: yön değişiminde yavaşça kayar, ani sıçrama olmaz
    this.lookAhead = dt > 0 ? damp(this.lookAhead, desiredLA, 2.5, dt) : desiredLA;
    const wantUp = t.lookingUp ? -28 : 0;
    this.lookUp = dt > 0 ? damp(this.lookUp, wantUp, 4, dt) : wantUp;
    this.focusX = t.x + t.w / 2 + this.lookAhead;
    this.focusY = t.y + t.h / 2 - 12 + this.lookUp;
  }

  update(dt) {
    this.prevX = this.x;
    this.prevY = this.y;

    if (this.target) {
      this._computeFocus(dt);

      // Yatay ölü bölge: odak ekran merkezinden DEADZONE/2'den fazla saparsa takip et
      const cx = this.goalX + this.viewW / 2;
      const halfW = this.deadzone.w / 2;
      if (this.focusX > cx + halfW) this.goalX = this.focusX - halfW - this.viewW / 2;
      else if (this.focusX < cx - halfW) this.goalX = this.focusX + halfW - this.viewW / 2;

      // Dikey ölü bölge: yerdeyken veya bölge dışına çıkınca takip et
      const cy = this.goalY + this.viewH / 2;
      const halfH = this.deadzone.h / 2;
      if (this.focusY > cy + halfH) this.goalY = this.focusY - halfH - this.viewH / 2;
      else if (this.focusY < cy - halfH) this.goalY = this.focusY + halfH - this.viewH / 2;
      if (this.target.onGround) {
        // Yerdeyken hedefi yavaşça merkeze oturt (platformlar arası seviye değişimi)
        this.goalY = damp(this.goalY, this.focusY - this.viewH / 2, 3, dt);
      }

      this.goalX = this._clampX(this.goalX);
      this.goalY = this._clampY(this.goalY);

      this.x = damp(this.x, this.goalX, this.cfg.LERP, dt);
      this.y = damp(this.y, this.goalY, this.cfg.LERP * 0.75, dt);
    }
    this._clamp();
    this._updateShake(dt);
  }

  _area() {
    return this.lockRect || this.bounds;
  }

  _clampX(x) {
    const a = this._area();
    if (a.w <= this.viewW) return a.x + (a.w - this.viewW) / 2;
    return clamp(x, a.x, a.x + a.w - this.viewW);
  }

  _clampY(y) {
    const a = this._area();
    if (a.h <= this.viewH) return a.y + (a.h - this.viewH) / 2;
    return clamp(y, a.y, a.y + a.h - this.viewH);
  }

  _clamp() {
    this.x = this._clampX(this.x);
    this.y = this._clampY(this.y);
  }

  _updateShake(dt) {
    this.shaker.update(dt);
  }

  /** Hit-stop sırasında yalnızca sarsıntı ilerler (kamera konumu donuk). */
  frozenUpdate(dt) {
    this._updateShake(dt);
  }

  /**
   * İnterpolasyonlu render konumu. Bilerek yuvarlanmaz: Renderer cihaz pikseline
   * oturtur; burada oyun pikseline yuvarlamak katmanların farklı karelerde
   * 1px zıplamasına (paralaks titremesi) yol açar.
   */
  view(alpha) {
    return {
      x: this.prevX + (this.x - this.prevX) * alpha,
      y: this.prevY + (this.y - this.prevY) * alpha,
    };
  }

  /** Dünya dikdörtgeni ekranda görünür mü (culling). */
  isVisible(x, y, w, h, margin = 16) {
    return (
      x + w > this.x - margin &&
      x < this.x + this.viewW + margin &&
      y + h > this.y - margin &&
      y < this.y + this.viewH + margin
    );
  }
}
