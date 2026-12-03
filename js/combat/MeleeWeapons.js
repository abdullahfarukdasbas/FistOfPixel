// Yerden alınan geçici YAKIN DÖVÜŞ silahları (BORU, SOPA, BUZ KILICI, ANAHTAR, NEON CUBUK).
// Atılır silahlardan (Weapons.js) ayrı sistemdir. Bu modül yalnızca saldırı tanımlarını üretir;
// elde tutma / dayanıklılık Player'da, yerdeki eşyalar ve efektler EnvProps'ta yaşar.
// Hafif saldırı zincirinde (jab → cross → tekme) ilk iki vuruş silahla yapılır; tekme ve diğer
// ağır hareketler normal kalır.

import { CONFIG } from '../config.js';

const M = CONFIG.MELEE_WEAPONS;
const C = CONFIG.COMBAT;

export const MELEE_ORDER = Object.freeze(Object.keys(M.TYPES));

export function isMeleeId(id) {
  return Object.prototype.hasOwnProperty.call(M.TYPES, id);
}

export function meleeStats(id) {
  return M.TYPES[id];
}

const cache = new Map();

/**
 * Silahın savuruş tanımı (Hitbox.js ATTACKS biçimi). step: 'jab' (1. savuruş) | 'cross' (2. savuruş).
 * Tanımlar önbelleklenir ve dondurulur; `weapon` alanı isabetin silahtan geldiğini bildirir.
 */
export function meleeDef(id, step = 'jab') {
  const key = `${id}:${step}`;
  let def = cache.get(key);
  if (def) return def;
  const T = M.TYPES[id];
  const second = step === 'cross';
  def = Object.freeze({
    name: step,
    weapon: id,
    damage: Math.round(T.DAMAGE * (second ? M.CROSS_MULT : 1)),
    box: Object.freeze({ fx: T.BOX_FX, fy: T.BOX_FY, w: T.REACH_W, h: T.BOX_H }),
    active: Object.freeze([T.ACTIVE[0], T.ACTIVE[1]]),
    cancel: T.CANCEL,
    total: T.TOTAL,
    knockX: T.KNOCK_X,
    knockY: T.KNOCK_Y,
    stun: T.STUN,
    hitstop: Math.max(T.HITSTOP, C.HITSTOP_LIGHT),
    shake: T.SHAKE,
    lunge: T.LUNGE,
    next: second ? 'kick' : 'cross',
    anim: step,
    heavy: !!T.HEAVY,
    breaksGuard: !!T.BREAKS_GUARD,
    slowTime: T.SLOW,
    slowMult: T.SLOW_MULT,
  });
  cache.set(key, def);
  return def;
}
