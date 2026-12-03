// Özellik 8: oyuncu kostümleri. Taban sprite'lar (playerSprites.js) palet eşlemesiyle yeniden boyanır;
// her (karakter, kostüm) çifti ilk istendiğinde bir kez üretilir ve sprite bankasına `karakter~kostüm_poz` adıyla eklenir.

import { PAL, COSTUME_PAL, COSTUME_ROLES, hexToRgb } from './Palette.js';
import { makeCanvas, Sprite } from './SpriteFactory.js';
import { POSES, FLIP_FRAMES } from './sprites/playerSprites.js';

const key = (r, g, b) => (r << 16) | (g << 8) | b;

/** Sprite adı öneki: kostümsüz → karakter kimliği, kostümlü → 'karakter~kostum'. */
export function skinPrefix(charId, costumeId) {
  return costumeId && COSTUME_PAL[costumeId] && COSTUME_ROLES[charId] ? `${charId}~${costumeId}` : charId;
}

/** Karakter için eski renk → yeni renk eşlemesi (anahtar: 24 bit RGB). */
export function costumeMap(charId, costumeId) {
  const pal = COSTUME_PAL[costumeId];
  const roles = COSTUME_ROLES[charId];
  const map = new Map();
  if (!pal || !roles) return map;
  const over = (pal.over && pal.over[charId]) || {};
  for (const [palKey, role] of Object.entries(roles)) {
    const to = over[role] || pal[role];
    if (!PAL[palKey] || !to) continue;
    const [r, g, b] = hexToRgb(PAL[palKey]);
    const k = key(r, g, b);
    if (!map.has(k)) map.set(k, hexToRgb(to));
  }
  return map;
}

function recolor(src, map) {
  const out = makeCanvas(src.width, src.height);
  const ctx = out.getContext('2d');
  ctx.drawImage(src, 0, 0);
  const data = ctx.getImageData(0, 0, src.width, src.height);
  const a = data.data;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] === 0) continue;
    const to = map.get(key(a[i], a[i + 1], a[i + 2]));
    if (!to) continue;
    a[i] = to[0];
    a[i + 1] = to[1];
    a[i + 2] = to[2];
  }
  ctx.putImageData(data, 0, 0);
  return out;
}

/**
 * Kostümün sprite'larını (tüm pozlar + takla kareleri) yoksa üretir; sprite öneki döndürür.
 * Kostüm yok / bilinmiyorsa karakter kimliği döner (taban sprite'lar).
 */
export function ensureCostume(bank, charId, costumeId) {
  const prefix = skinPrefix(charId, costumeId);
  if (prefix === charId || bank.has(`${prefix}_idle0`)) return prefix;
  const map = costumeMap(charId, costumeId);
  const names = [...Object.keys(POSES)];
  for (let i = 0; i < FLIP_FRAMES; i++) names.push(`flip${i}`);
  for (const name of names) {
    const base = bank.get(`${charId}_${name}`);
    bank.add(`${prefix}_${name}`, new Sprite(recolor(base.img, map), base.ox, base.oy));
  }
  return prefix;
}

/** Kayıttaki seçili kostümle sprite önekini hazırlar (oyun, menü, ara sahne ortak yolu). */
export function skinFor(save, bank, charId) {
  const id = save && save.selectedCostume ? save.selectedCostume(charId) : null;
  return ensureCostume(bank, charId, id);
}
