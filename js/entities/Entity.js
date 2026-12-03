// Tüm oyun varlıklarının tabanı: fizik gövdesi, interpolasyon, can, yenilmezlik,
// hit-flash ve hitbox/hurtbox arayüzü.
// Konum (x, y) fizik gövdesinin sol-üst köşesidir; sprite'lar ayak ortasına çapalanır.

import { CONFIG } from '../config.js';

let nextId = 1;

export class Entity {
  constructor(x = 0, y = 0, w = 16, h = 16) {
    this.id = nextId++;
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.prevX = x;
    this.prevY = y;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;

    // Fizik çıktıları (Physics.move doldurur)
    this.onGround = false;
    this.wasOnGround = false;
    this.groundType = null;
    this.platform = null;
    this.hitWall = 0;
    this.hitCeiling = false;
    this.dropTimer = 0;
    this.gravityScale = 1;
    this.inLowGrav = false;
    this.maxFall = CONFIG.PHYSICS.MAX_FALL;   // ground slam gibi durumlarda yükseltilir
    this.team = 'neutral';
    this.comboable = false;                    // vurulunca kombo sayacını artırır mı

    // Sağlık
    this.maxHp = 1;
    this.hp = 1;
    this.invuln = 0;       // yenilmezlik süresi (sn)
    this.flashTimer = 0;   // beyaz hit-flash süresi (sn)
    this.alive = true;
    this.removed = false;
  }

  get cx() {
    return this.x + this.w / 2;
  }

  get cy() {
    return this.y + this.h / 2;
  }

  get bottom() {
    return this.y + this.h;
  }

  /** Her sabit adımın başında çağrılır (interpolasyon için). */
  savePrev() {
    this.prevX = this.x;
    this.prevY = this.y;
    this.wasOnGround = this.onGround;
  }

  /** Işınlanmada interpolasyon kuyruğu oluşmasın. */
  teleport(x, y) {
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.vx = 0;
    this.vy = 0;
  }

  ix(alpha) {
    return this.prevX + (this.x - this.prevX) * alpha;
  }

  iy(alpha) {
    return this.prevY + (this.y - this.prevY) * alpha;
  }

  /** Hasar alınabilen bölge (varsayılan: gövde). */
  hurtbox() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  /** Aktif saldırı kutuları (FAZ 2'de dövüş sistemi doldurur). */
  hitboxes() {
    return [];
  }

  /** Yerçekimini uygular; tepe noktasında ve düşük yerçekimi bölgelerinde hafifletir. */
  applyGravity(dt, apexHold = false) {
    const PH = CONFIG.PHYSICS;
    const apex = apexHold && Math.abs(this.vy) < PH.APEX_THRESHOLD;
    const lowG = this.inLowGrav ? PH.LOW_GRAVITY_MULT : 1;
    const g = PH.GRAVITY * this.gravityScale * lowG * (apex ? PH.APEX_GRAVITY_MULT : 1);
    const cap = this.inLowGrav && this.maxFall <= PH.MAX_FALL ? PH.MAX_FALL * 0.68 : this.maxFall;
    this.vy = Math.min(cap, this.vy + g * dt);
  }

  tickTimers(dt) {
    if (this.invuln > 0) this.invuln = Math.max(0, this.invuln - dt);
    if (this.flashTimer > 0) this.flashTimer = Math.max(0, this.flashTimer - dt);
    if (this.dropTimer > 0) this.dropTimer = Math.max(0, this.dropTimer - dt);
  }

  update() {}

  render() {}

  /** Debug: gövde (yeşil), hurtbox (mavi), hitbox (kırmızı). */
  drawDebug(r) {
    r.strokeRect(this.x, this.y, this.w, this.h, '#63c74d');
    const hb = this.hurtbox();
    if (hb) r.strokeRect(hb.x, hb.y, hb.w, hb.h, '#2ce8f5');
    for (const h of this.hitboxes()) r.strokeRect(h.x, h.y, h.w, h.h, '#ff004d');
    // Ayak çapa noktası
    r.pixel(this.cx, this.bottom, '#feae34');
  }
}
