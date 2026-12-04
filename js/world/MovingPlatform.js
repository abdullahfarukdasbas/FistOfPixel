// Yol takip eden hareketli platform. Üstten basılabilir (tek yönlü).
// Her adımda dx/dy kaydedilir; üzerindeki gövdeler (rider) bu kadar taşınır.
// Uç noktalarda kısa bekleme ve yumuşak hızlanma (ease in/out) vardır.

import { Ease } from '../core/MathUtil.js';
import { PAL } from '../gfx/Palette.js';

export class MovingPlatform {
  /**
   * @param {object} def
   * @param {Array<{x:number,y:number}>} def.path  dünya koordinatında yol noktaları (sol üst)
   * @param {number} def.w      genişlik (piksel, 16'nın katı önerilir)
   * @param {number} [def.speed] piksel/sn
   * @param {number} [def.wait]  uç noktalarda bekleme (sn)
   * @param {boolean} [def.loop] true: kapalı döngü, false: git-gel
   */
  constructor(def) {
    this.path = def.path.map((p) => ({ x: p.x, y: p.y }));
    this.w = def.w;
    this.h = 6;
    this.speed = def.speed ?? 50;
    this.wait = def.wait ?? 0.5;
    this.loop = def.loop ?? false;
    // F4 (Bölüm 13 maden vagonu): 'cart' görünümü; board = oyuncu binene kadar bekler; once = sona varınca durur
    this.style = def.style || 'plat';
    this.board = !!def.board;
    this.once = !!def.once;
    this.started = !this.board;
    this.finished = false;
    // returnHome: binilen tek seferlik vagon, oyuncu geride kalırsa (ör. lava düşüp başa döndü) boş olarak
    // hızlıca başlangıca döner ve yeniden binilmeyi bekler. Yoksa oyuncu karşı uçta kalan vagon yüzünden takılır.
    this.returnHome = !!def.returnHome;
    this.returnSpeed = def.returnSpeed ?? this.speed * 3;
    this.returning = false;

    this.x = this.path[0].x;
    this.y = this.path[0].y;
    this.prevX = this.x;
    this.prevY = this.y;
    this.dx = 0;
    this.dy = 0;

    this.from = 0;
    this.to = 1;
    this.dirStep = 1;
    this.t = 0;          // segment ilerlemesi 0..1
    this.waitTimer = this.wait;
    this._segLen = this._len(0, 1);
  }

  _len(a, b) {
    const pa = this.path[a];
    const pb = this.path[b];
    return Math.max(1, Math.hypot(pb.x - pa.x, pb.y - pa.y));
  }

  _advanceSegment() {
    const n = this.path.length;
    this.from = this.to;
    if (this.loop) {
      this.to = (this.to + 1) % n;
    } else {
      if (this.to + this.dirStep >= n || this.to + this.dirStep < 0) this.dirStep *= -1;
      this.to += this.dirStep;
    }
    this.t = 0;
    this._segLen = this._len(this.from, this.to);
    this.waitTimer = this.wait;
  }

  /** Oyuncu vagonun gerisinde ve üstünde değil mi (geri dönüş koşulu). */
  _playerBehind(player) {
    return !!player && player.alive !== false && player.platform !== this && player.x + (player.w || 0) < this.x - 8;
  }

  update(dt, player) {
    this.prevX = this.x;
    this.prevY = this.y;
    // Geri dönüşü başlat: yolda ya da sonda, oyuncu geride kaldıysa
    if (this.returnHome && this.started && !this.returning && this._playerBehind(player)
      && (this.finished || player.platform !== this && this.x > this.path[0].x + this.w)) {
      this.returning = true;
      this.finished = false;
      this.waitTimer = 0.5;
      // Bulunduğu yerden başlangıca tek parça yol
      this._retFrom = { x: this.x, y: this.y };
      this.t = 0;
      this._segLen = Math.max(1, Math.hypot(this.x - this.path[0].x, this.y - this.path[0].y));
    }
    if (this.returning) {
      if (this.waitTimer > 0) this.waitTimer -= dt;
      else {
        this.t = Math.min(1, this.t + (this.returnSpeed * dt) / this._segLen);
        const k = Ease.inOutQuad(this.t);
        const a = this._retFrom;
        const b = this.path[0];
        this.x = a.x + (b.x - a.x) * k;
        this.y = a.y + (b.y - a.y) * k;
        if (this.t >= 1) {
          // Başlangıçta: ilk durum, yeniden binilmeyi bekler
          this.returning = false;
          this.started = false;
          this.from = 0;
          this.to = 1;
          this.dirStep = 1;
          this.t = 0;
          this._segLen = this._len(0, 1);
          this.waitTimer = this.wait;
        }
      }
      this.dx = this.x - this.prevX;
      this.dy = this.y - this.prevY;
      return;
    }
    if (!this.started && player && player.platform === this && player.onGround) {
      this.started = true;
      this.waitTimer = Math.min(this.waitTimer, 0.35);
    }
    if (this.path.length < 2 || !this.started || this.finished) {
      this.dx = this.dy = 0;
      return;
    }
    if (this.waitTimer > 0) {
      this.waitTimer -= dt;
    } else {
      this.t = Math.min(1, this.t + (this.speed * dt) / this._segLen);
      const k = Ease.inOutQuad(this.t);
      const a = this.path[this.from];
      const b = this.path[this.to];
      this.x = a.x + (b.x - a.x) * k;
      this.y = a.y + (b.y - a.y) * k;
      if (this.t >= 1) {
        if (this.once && this.to === this.path.length - 1) this.finished = true;
        else this._advanceSegment();
      }
    }
    this.dx = this.x - this.prevX;
    this.dy = this.y - this.prevY;
  }

  render(r, alpha, bank) {
    // Oyuncu ile aynı ızgaraya (cihaz pikseli) oturtulur; üstünde dururken kayma görünmez
    const x = r.snap(this.prevX + (this.x - this.prevX) * alpha);
    const y = r.snap(this.prevY + (this.y - this.prevY) * alpha);
    if (this.style === 'cart') {
      // Maden vagonu: üst kenar basılan yüzey, gövde ve tekerler altında
      r.rect(x, y, this.w, 3, PAL.steelLight);
      r.rect(x + 1, y + 3, this.w - 2, 11, PAL.steelDark);
      r.rect(x + 3, y + 5, this.w - 6, 2, PAL.steel);
      r.rect(x + 3, y + 10, this.w - 6, 1, PAL.steelDeep);
      for (const wx of [x + 10, x + this.w - 10]) {
        r.rect(wx - 4, y + 13, 8, 5, PAL.black);
        r.rect(wx - 1, y + 14, 2, 2, PAL.steelLight);
      }
      return;
    }
    const segs = Math.max(1, Math.round(this.w / 16));
    for (let i = 0; i < segs; i++) {
      const key = segs === 1 ? 'tile_platM' : i === 0 ? 'tile_platL' : i === segs - 1 ? 'tile_platR' : 'tile_platM';
      r.ctx.drawImage(bank.get(key).img, 0, 0, 16, 6, x + i * 16, y, 16, 6);
    }
    // Alt gölge çizgisi ve askı halkaları
    r.rect(x + 2, y + 6, this.w - 4, 1, 'rgba(20,12,28,0.45)');
  }

  /** Yolun tamamını debug için çizer. */
  drawDebug(r) {
    for (let i = 0; i < this.path.length - 1; i++) {
      const a = this.path[i];
      const b = this.path[i + 1];
      r.line(a.x + this.w / 2, a.y + 3, b.x + this.w / 2, b.y + 3, '#2ce8f5');
    }
    r.strokeRect(this.x, this.y, this.w, this.h, '#2ce8f5');
  }
}
