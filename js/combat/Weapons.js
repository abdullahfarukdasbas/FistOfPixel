// Menzilli silah envanteri. K: atış, L: silah değiştir.
//   knife    : fırlatma bıçağı — düz, hızlı
//   shuriken : deler geçer (birden çok hedef), dönerek uçar
//   pistol   : çok hızlı mermi, yüksek hasar, ağır geri tepme hissi
//   plasma   : Plazma Topu (Paket C) — yavaş ama çarpınca alan hasarı + güçlü geri itme, nadir cephane
// Cephane sınırlıdır; sandıklardan / dükkandan gelir.

import { CONFIG } from '../config.js';
import { bus } from '../core/EventBus.js';

const C = CONFIG.COMBAT;

export const PLASMA_SPLASH = Object.freeze({
  type: 'plasma_blast', speed: 0, w: 54, h: 46, life: 0.14, pierce: true, gravity: 0, noWallCheck: true,
  def: {
    name: 'plasmaBlast', damage: 22, knockX: 235, knockY: 185, stun: 0.5,
    hitstop: C.HITSTOP_HEAVY, shake: C.SHAKE_HEAVY, heavy: true, breaksGuard: true, radial: true,
  },
});

export const WEAPON_DEFS = Object.freeze({
  knife: {
    id: 'knife', label: 'BICAK', maxAmmo: 15, cooldown: 0.28,
    projectile: {
      type: 'knife', speed: 330, w: 10, h: 3, life: 1.0, pierce: false, gravity: 0,
      def: { name: 'knife', damage: 12, knockX: 90, knockY: 30, stun: 0.3, hitstop: C.HITSTOP_LIGHT, shake: C.SHAKE_LIGHT, heavy: false },
    },
  },
  shuriken: {
    id: 'shuriken', label: 'SHURIKEN', maxAmmo: 20, cooldown: 0.22,
    projectile: {
      type: 'shuriken', speed: 280, w: 7, h: 7, life: 1.2, pierce: true, gravity: 0,
      def: { name: 'shuriken', damage: 8, knockX: 40, knockY: 0, stun: 0.2, hitstop: C.HITSTOP_LIGHT, shake: 0.05, heavy: false },
    },
  },
  pistol: {
    id: 'pistol', label: 'TABANCA', maxAmmo: 12, cooldown: 0.38,
    projectile: {
      type: 'bullet', speed: 560, w: 6, h: 2, life: 0.8, pierce: false, gravity: 0,
      def: { name: 'bullet', damage: 22, knockX: 160, knockY: 40, stun: 0.4, hitstop: C.HITSTOP_HEAVY, shake: C.SHAKE_HEAVY * 0.6, heavy: true },
    },
    recoil: 60,
  },
  plasma: {
    id: 'plasma', label: 'PLAZMA TOPU', maxAmmo: 6, cooldown: 0.62,
    projectile: {
      type: 'plasma', speed: 165, w: 10, h: 10, life: 1.8, pierce: false, gravity: 0, splash: PLASMA_SPLASH,
      def: {
        name: 'plasma', damage: 30, knockX: 260, knockY: 195, stun: 0.55,
        hitstop: C.HITSTOP_FINISHER, shake: C.SHAKE_HEAVY, heavy: true, breaksGuard: true,
      },
    },
    recoil: 95,
  },
});

export const WEAPON_ORDER = ['knife', 'shuriken', 'pistol', 'plasma'];

export class Weapons {
  constructor(start = {}) {
    this.ammo = {};
    for (const id of WEAPON_ORDER) this.ammo[id] = Math.min(WEAPON_DEFS[id].maxAmmo, start[id] ?? 0);
    this.index = 0;
    this.cooldown = 0;
  }

  get currentId() {
    return WEAPON_ORDER[this.index];
  }

  get current() {
    return WEAPON_DEFS[this.currentId];
  }

  get currentAmmo() {
    return this.ammo[this.currentId];
  }

  update(dt) {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
  }

  /** Sıradaki silaha geç (bıçak → shuriken → tabanca → plazma → bıçak). */
  swap() {
    this.index = (this.index + 1) % WEAPON_ORDER.length;
    bus.emit('weapon:swap', { id: this.currentId, ammo: this.currentAmmo });
  }

  add(id, amount) {
    const def = WEAPON_DEFS[id];
    if (!def) return 0;
    const before = this.ammo[id];
    this.ammo[id] = Math.min(def.maxAmmo, before + amount);
    const gained = this.ammo[id] - before;
    // Elde cephanesiz silah varsa yeni alınana otomatik geç
    if (gained > 0 && this.currentAmmo === 0) this.index = WEAPON_ORDER.indexOf(id);
    return gained;
  }

  canFire() {
    return this.cooldown <= 0 && this.currentAmmo > 0;
  }

  /**
   * Ateş eder: cephaneyi düşer ve mermi tanımını döndürür (yoksa null).
   */
  fire() {
    if (this.cooldown > 0) return null;
    const def = this.current;
    if (this.ammo[def.id] <= 0) {
      this.cooldown = 0.2;
      bus.emit('weapon:empty', { id: def.id });
      return null;
    }
    this.ammo[def.id]--;
    this.cooldown = def.cooldown;
    return def;
  }
}
