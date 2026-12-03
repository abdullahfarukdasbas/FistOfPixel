// Eksen bazlı AABB tile çarpışması.
// - Önce X ekseninde hareket edip çözülür, sonra Y (köşelere takılma olmaz).
// - Katı tile'lar (GROUND/STONE) her yönden engeller.
// - Tek yönlü tile'lar (ONEWAY) ve hareketli platformlar yalnızca yukarıdan, önceki
//   karede üstünde olan ve düşmekte olan gövdeyi tutar; `dropTimer > 0` iken yok sayılır
//   (Aşağı + Space ile platformdan inme).
// - Adım başına hareket < 1 tile olduğundan (MAX_FALL / 60 ≈ 7px) tünelleme olmaz;
//   yine de büyük hızlar için hareket alt adımlara bölünür.

import { CONFIG } from '../config.js';
import { T, isSolid, isOneWay } from './Tiles.js';

const TS = CONFIG.PHYSICS.TILE;
const EPS = 0.001;
const MAX_SUBSTEP = TS * 0.5;

export class Physics {
  /** @param {import('./Level.js').Level} level */
  constructor(level) {
    this.level = level;
  }

  solidAt(tx, ty) {
    return isSolid(this.level.get(tx, ty));
  }

  /** Piksel noktasındaki tile katı mı. */
  solidAtPixel(px, py) {
    return this.solidAt(Math.floor(px / TS), Math.floor(py / TS));
  }

  /** Dikdörtgen herhangi bir katı tile ile kesişiyor mu. */
  rectHitsSolid(x, y, w, h) {
    const c0 = Math.floor(x / TS);
    const c1 = Math.floor((x + w - EPS) / TS);
    const r0 = Math.floor(y / TS);
    const r1 = Math.floor((y + h - EPS) / TS);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (this.solidAt(c, r)) return true;
      }
    }
    return false;
  }

  /**
   * Gövdeyi hareket ettirir ve çarpışmaları çözer.
   * Gövde alanları: x, y, w, h, vx, vy, dropTimer, (çıktı) onGround, groundType,
   * platform, hitWall, hitCeiling.
   * @param {object} e
   * @param {number} dt
   * @param {Array} platforms  MovingPlatform listesi
   * @param {number} extraDx   taşıyıcı platformun bu adımdaki yatay kayması
   */
  move(e, dt, platforms = [], extraDx = 0) {
    e.hitWall = 0;
    e.hitCeiling = false;

    // X ekseni
    let dx = e.vx * dt + extraDx;
    while (Math.abs(dx) > EPS) {
      const step = Math.abs(dx) > MAX_SUBSTEP ? Math.sign(dx) * MAX_SUBSTEP : dx;
      if (!this.moveX(e, step)) break;
      dx -= step;
    }

    // Y ekseni
    e.onGround = false;
    e.onIce = false;
    e.groundType = null;
    e.platform = null;
    let dy = e.vy * dt;
    if (dy === 0) dy = EPS; // her adım zemini yokla (yerde kalma tespiti)
    while (Math.abs(dy) > 0) {
      const step = Math.abs(dy) > MAX_SUBSTEP ? Math.sign(dy) * MAX_SUBSTEP : dy;
      if (!this.moveY(e, step, platforms)) break;
      dy -= step;
      if (Math.abs(dy) < EPS) break;
    }
  }

  /** @returns {boolean} hareket engellenmeden tamamlandıysa true */
  moveX(e, dx) {
    e.x += dx;
    const r0 = Math.floor(e.y / TS);
    const r1 = Math.floor((e.y + e.h - EPS) / TS);
    if (dx > 0) {
      const c = Math.floor((e.x + e.w - EPS) / TS);
      for (let r = r0; r <= r1; r++) {
        if (this.solidAt(c, r)) {
          e.x = c * TS - e.w;
          e.vx = 0;
          e.hitWall = 1;
          return false;
        }
      }
    } else if (dx < 0) {
      const c = Math.floor(e.x / TS);
      for (let r = r0; r <= r1; r++) {
        if (this.solidAt(c, r)) {
          e.x = (c + 1) * TS;
          e.vx = 0;
          e.hitWall = -1;
          return false;
        }
      }
    }
    // Dünya sınırları
    const maxX = this.level.pixelW - e.w;
    if (e.x < 0) { e.x = 0; e.vx = 0; e.hitWall = -1; return false; }
    if (e.x > maxX) { e.x = maxX; e.vx = 0; e.hitWall = 1; return false; }
    return true;
  }

  moveY(e, dy, platforms) {
    const prevBottom = e.y + e.h;
    e.y += dy;
    const c0 = Math.floor(e.x / TS);
    const c1 = Math.floor((e.x + e.w - EPS) / TS);

    if (dy > 0) {
      const bottom = e.y + e.h;
      const r = Math.floor((bottom - EPS) / TS);
      const tileTop = r * TS;
      let landY = Infinity;
      let landType = null;
      let landPlat = null;
      let landIce = false;

      for (let c = c0; c <= c1; c++) {
        const t = this.level.get(c, r);
        if (isSolid(t)) {
          if (tileTop < landY) { landY = tileTop; landType = 'solid'; landIce = t === T.ICE; }
          else if (tileTop === landY && t === T.ICE) landIce = true;
        } else if (isOneWay(t) && e.dropTimer <= 0 && prevBottom <= tileTop + EPS) {
          if (tileTop < landY) { landY = tileTop; landType = 'oneway'; landIce = false; }
        }
      }

      if (e.dropTimer <= 0) {
        for (const p of platforms) {
          if (p.solid === false) continue;   // düşen / kaybolmuş çöken köprü
          if (e.x + e.w <= p.x || e.x >= p.x + p.w) continue;
          // Platform bu adımda yukarı çıkmış olabilir: önceki üst kenarını da hesaba kat
          const topNow = p.y;
          const topBefore = p.prevY;
          if (prevBottom <= Math.max(topNow, topBefore) + 1 && bottom >= topNow) {
            if (topNow < landY) { landY = topNow; landType = 'platform'; landPlat = p; landIce = false; }
          }
        }
      }

      if (landY !== Infinity && bottom >= landY) {
        e.y = landY - e.h;
        if (e.vy > 0) e.vy = 0;
        e.onGround = true;
        e.onIce = landIce;
        e.groundType = landType;
        e.platform = landPlat;
        return false;
      }
    } else if (dy < 0) {
      const r = Math.floor(e.y / TS);
      for (let c = c0; c <= c1; c++) {
        if (this.solidAt(c, r)) {
          e.y = (r + 1) * TS;
          if (e.vy < 0) e.vy = 0;
          e.hitCeiling = true;
          return false;
        }
      }
    }
    return true;
  }

  /**
   * Gövde şu an tek yönlü bir zeminde mi (Aşağı + Space ile inilebilir mi).
   */
  standingOnDroppable(e) {
    return e.onGround && (e.groundType === 'oneway' || e.groundType === 'platform');
  }

  /** Gövdenin altındaki tüm tile'lar katı mı (güvenli yer kaydı için). */
  standingOnSafeGround(e) {
    if (!e.onGround || e.groundType !== 'solid') return false;
    const r = Math.floor((e.y + e.h + 1) / TS);
    const c0 = Math.floor((e.x - 4) / TS);
    const c1 = Math.floor((e.x + e.w + 4) / TS);
    for (let c = c0; c <= c1; c++) {
      if (!this.solidAt(c, r)) return false;
      const above = this.level.get(c, r - 1);
      if (above === T.SPIKE || above === T.QUICKSAND || above === T.ACID) return false;
    }
    return true;
  }
}
