// Geçici güçlendirmeler: OFKE (vuruş 1.6x), DEMIR DERI (alınan hasar yarı), RUZGAR (hız 1.35x),
// MIKNATIS (altınlar uzaktan çekilir). Yerde parlayan küre olarak durur (Pickups sistemi taşır),
// alınınca oyuncuda `powers[id] = kalan sn` olur; HUD sol üstte ikon + süre çubuğu gösterir.
// Süre bölüm içinde işler, bölümler arası taşınmaz (exportProgress'e girmez).

import { CONFIG } from '../config.js';
import { PAL } from '../gfx/Palette.js';
import { rng } from '../core/MathUtil.js';

const PW = CONFIG.POWERUPS;

/** Güç renkleri: [ana, açık, koyu]. */
export const POWER_COLORS = Object.freeze({
  rage: ['#e43b44', '#ff9a9a', '#8e1a2a'],
  iron: ['#8aa0c8', '#e0ecff', '#3e4e72'],
  wind: ['#3ce0a0', '#c4ffe8', '#1a7a5a'],
  magnet: ['#feae34', '#fff2b0', '#a0601a'],
});

export const powerPickupType = (id) => `pow_${id}`;
export const powerFromPickup = (type) => (typeof type === 'string' && type.startsWith('pow_') ? type.slice(4) : null);

/** Rastgele bir güç kimliği. */
export function randomPower() {
  const o = PW.ORDER;
  return o[Math.floor(rng.range(0, o.length)) % o.length];
}

/**
 * 9×9 güç simgesi (yerdeki küre ve HUD ikonu ortak). x, y: sol üst köşe.
 * Her gücün tek bakışta okunan kendi işareti var: yumruk / kalkan / ok / mıknatıs.
 */
export function drawPowerIcon(r, id, x, y, t = 0) {
  const [c, cl, cd] = POWER_COLORS[id] || POWER_COLORS.rage;
  x = Math.round(x);
  y = Math.round(y);
  // Küre
  r.rect(x + 2, y, 5, 9, PAL.outline);
  r.rect(x, y + 2, 9, 5, PAL.outline);
  r.rect(x + 1, y + 1, 7, 7, PAL.outline);
  r.rect(x + 2, y + 1, 5, 7, cd);
  r.rect(x + 1, y + 2, 7, 5, cd);
  r.rect(x + 2, y + 2, 5, 5, c);
  r.rect(x + 2, y + 2, 2, 1, cl);
  // İşaret
  const w = PAL.white;
  switch (id) {
    case 'rage':      // yumruk
      r.rect(x + 3, y + 3, 3, 3, w);
      r.rect(x + 6, y + 4, 1, 2, w);
      r.rect(x + 3, y + 3, 1, 1, cd);
      break;
    case 'iron':      // kalkan
      r.rect(x + 3, y + 3, 3, 2, w);
      r.rect(x + 4, y + 5, 1, 1, w);
      break;
    case 'wind': {    // sağa ok
      r.rect(x + 2, y + 4, 4, 1, w);
      r.rect(x + 5, y + 3, 1, 3, w);
      r.rect(x + 6, y + 4, 1, 1, w);
      break;
    }
    case 'magnet':    // U mıknatıs
      r.rect(x + 3, y + 3, 1, 3, w);
      r.rect(x + 5, y + 3, 1, 3, w);
      r.rect(x + 3, y + 5, 3, 1, w);
      r.rect(x + 3, y + 3, 1, 1, PAL.bandana);
      r.rect(x + 5, y + 3, 1, 1, PAL.bandana);
      break;
    default:
      break;
  }
  // Parıltı
  if (Math.floor(t * 4) % 4 === 0) r.rect(x + 6, y + 1, 1, 1, w);
}

/** Yerde güç sayısı (aynı anda fazla birikmesin). */
export function powersOnField(pickups) {
  let n = 0;
  pickups.pool.forEach((p) => { if (powerFromPickup(p.type)) n++; });
  return n;
}

/** Düşen bir varlıktan güç düşsün mü: tür / şans / sahadaki sınır. */
export function rollPowerDrop(pickups, chance) {
  if (chance <= 0 || powersOnField(pickups) >= PW.MAX_ON_FIELD) return null;
  // Node QA düzeneği eski testler belirlenimci kalsın diye şansa bağlı düşmeyi kapatır (şans 1 = zorunlu düşme çalışır)
  if (globalThis.__FOP_NO_POWERDROPS && chance < 1) return null;
  return rng.range(0, 1) < chance ? randomPower() : null;
}
