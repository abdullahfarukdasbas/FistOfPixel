// Bölümlere yerleştirilen yakın dövüş silahları ve etkileşimli ortam öğeleri (bölüm dosyalarına dokunmadan).
// LevelScene bölüm kurulunca EnvProps.applyPlacements ile uygular. Koordinatlar tile cinsindendir:
//   tx = sütun, row = üzerinde durulan ZEMİN satırı (tile'ın üst yüzeyi).
//   weapons    : { type: 'pipe'|'bat'|'ice'|'wrench'|'neon', tx, row }
//   barrels    : { tx, row, explosive? }
//   chandeliers: { tx, row }                      (tavan otomatik bulunur; en az MIN_CEIL_ROWS boş satır gerekir)
//   puddles    : { tx0, tx1, row, switchTx, cableTx? }
// validatePlacement: yerleşimin zeminde, katı tile içinde olmadan, tehlike / dükkân / kapı / hedeflerden uzak
// durduğunu doğrular (EnvProps çalışma anında geçersizleri atlar, test19 hepsinin geçerli olduğunu denetler).

import { CONFIG } from '../config.js';
import { T, isSolid, isOneWay } from './Tiles.js';
import { isMeleeId } from '../combat/MeleeWeapons.js';

const TS = CONFIG.PHYSICS.TILE;
const E = CONFIG.ENV_PROPS;

export const PLACEMENTS = Object.freeze({
  village: {
    weapons: [{ type: 'bat', tx: 14, row: 12 }],
    barrels: [{ tx: 31, row: 12 }, { tx: 58, row: 12, explosive: true }],
  },
  castle: {
    weapons: [{ type: 'pipe', tx: 10, row: 12 }],
    barrels: [{ tx: 36, row: 12, explosive: true }],
    chandeliers: [{ tx: 22, row: 12 }, { tx: 15, row: 28 }, { tx: 24, row: 28 }],
  },
  sewer: {
    weapons: [{ type: 'pipe', tx: 11, row: 12 }],
    barrels: [{ tx: 50, row: 28, explosive: true }],
    puddles: [{ tx0: 36, tx1: 41, row: 12, switchTx: 46 }, { tx0: 78, tx1: 84, row: 44, switchTx: 89 }],
  },
  forest: {
    weapons: [{ type: 'bat', tx: 20, row: 16 }],
    barrels: [{ tx: 46, row: 26 }, { tx: 92, row: 26, explosive: true }],
  },
  train: {
    weapons: [{ type: 'wrench', tx: 6, row: 11 }],
    barrels: [{ tx: 22, row: 11 }, { tx: 26, row: 11, explosive: true }],
  },
  factory: {
    weapons: [{ type: 'wrench', tx: 58, row: 24 }, { type: 'pipe', tx: 112, row: 12 }],
    barrels: [{ tx: 86, row: 24, explosive: true }, { tx: 140, row: 24 }],
    puddles: [{ tx0: 128, tx1: 134, row: 24, switchTx: 138 }],
  },
  skytower: {
    weapons: [{ type: 'pipe', tx: 12, row: 76 }],
    barrels: [{ tx: 20, row: 76 }, { tx: 26, row: 76, explosive: true }],
  },
  citadel: {
    weapons: [{ type: 'bat', tx: 5, row: 12 }],
    barrels: [{ tx: 64, row: 12 }],
    chandeliers: [{ tx: 10, row: 12 }],
  },
  desert: {
    weapons: [{ type: 'bat', tx: 58, row: 20 }],
    barrels: [{ tx: 160, row: 20, explosive: true }, { tx: 168, row: 20 }, { tx: 136, row: 20 }],
  },
  harbor: {
    weapons: [{ type: 'pipe', tx: 8, row: 16 }],
    barrels: [{ tx: 38, row: 16 }, { tx: 110, row: 16, explosive: true }],
    puddles: [{ tx0: 140, tx1: 146, row: 12, switchTx: 152 }],
  },
  glacier: {
    weapons: [{ type: 'ice', tx: 14, row: 36 }, { type: 'ice', tx: 40, row: 21 }],
    barrels: [{ tx: 30, row: 31, explosive: true }],
  },
  neoncity: {
    weapons: [{ type: 'neon', tx: 8, row: 12 }],
    barrels: [{ tx: 88, row: 12, explosive: true }, { tx: 95, row: 12 }],
    puddles: [{ tx0: 52, tx1: 57, row: 12, switchTx: 62 }],
  },
  volcano: {
    weapons: [{ type: 'wrench', tx: 8, row: 46 }],
    barrels: [{ tx: 96, row: 46, explosive: true }, { tx: 102, row: 46 }],
  },
  biolab: {
    weapons: [{ type: 'neon', tx: 10, row: 12 }],
    barrels: [{ tx: 20, row: 12, explosive: true }],
    puddles: [{ tx0: 88, tx1: 94, row: 12, switchTx: 98 }, { tx0: 148, tx1: 154, row: 12, switchTx: 158 }],
  },
  station: {
    weapons: [{ type: 'wrench', tx: 72, row: 12 }],
    barrels: [{ tx: 110, row: 28, explosive: true }],
    chandeliers: [{ tx: 100, row: 12 }, { tx: 130, row: 12 }],
    puddles: [{ tx0: 40, tx1: 46, row: 28, switchTx: 51 }],
  },
  omega: {
    weapons: [{ type: 'neon', tx: 8, row: 8 }, { type: 'wrench', tx: 56, row: 20 }],
    barrels: [{ tx: 72, row: 20, explosive: true }],
    chandeliers: [{ tx: 42, row: 12 }],
    puddles: [{ tx0: 116, tx1: 122, row: 36, switchTx: 127 }],
  },
});

// ---------------------------------------------------------------------------
// Doğrulama
// ---------------------------------------------------------------------------

const STAND_HAZARDS = new Set([T.SPIKE, T.ACID, T.QUICKSAND]);

/** (c, r) üzerinde durulabilir mi: altı katı / tek yönlü (çatlak duvar hariç), üstünde 2 tile boş ve zararsız. */
export function standable(level, c, r) {
  if (!level.inBounds(c, r - 2) || !level.inBounds(c, r)) return false;
  const g = level.get(c, r);
  if (!(isSolid(g) || isOneWay(g)) || g === T.CRACKED) return false;
  for (const rr of [r - 1, r - 2]) {
    const t = level.get(c, rr);
    if (isSolid(t) || STAND_HAZARDS.has(t)) return false;
  }
  return true;
}

/** Sütunun (c) r satırının üstündeki ilk katı tavan satırı (yoksa -1). */
export function ceilingRow(level, c, r) {
  for (let y = r - 1; y >= 0; y--) if (isSolid(level.get(c, y))) return y;
  return -1;
}

/** Bölümdeki tuzakların kapladığı dünya dikdörtgenleri (x, y, w, h) — yerleşim bunlardan uzak durur. */
function hazardRects(level) {
  const out = [];
  const add = (x, y, w, h) => out.push({ x: x - 10, y: y - 10, w: w + 20, h: h + 20 });
  for (const c of level.crushers) add(c.x, c.top, 2 * TS, c.floor - c.top);
  for (const l of level.lasers) add(l.x - 4, l.y0, 8, l.y1 - l.y0);
  for (const f of level.flamePipes) add(f.x - 8, f.dir === 'down' ? f.y : f.y - f.height, 16, f.height);
  for (const a of level.acidDroppers) add(a.x - 6, a.top, 12, a.floor - a.top);
  for (const i of level.icicles) add(i.x - 6, i.top, 12, i.floor - i.top);
  for (const p of level.pads) add(p.x, p.y - 8, p.w, 8);
  for (const m of level.movingLasers) add(m.x0 - 4, m.y0, m.x1 - m.x0 + 8, m.y1 - m.y0);
  for (const b of level.beamZones) add(b.x0, b.roofY, b.x1 - b.x0, 6 * TS);
  for (const v of level.risingLavas) add(v.x0, v.baseY - 16, v.x1 - v.x0, v.bottomY - v.baseY + 16);
  return out;
}

const rectsOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** Yerleşimin dünya dikdörtgeni (taban bölgesi, tile hizalı). */
function footprint(kind, p) {
  if (kind === 'puddles') {
    const c0 = Math.min(p.cableTx ?? p.tx0 - 1, p.switchTx);
    const c1 = Math.max(p.tx1, p.switchTx);
    return { x: c0 * TS, y: p.row * TS - 26, w: (c1 - c0 + 1) * TS, h: 26 };
  }
  if (kind === 'chandeliers') return { x: (p.tx - 1) * TS, y: p.row * TS - 5 * TS, w: 3 * TS, h: 5 * TS };
  return { x: p.tx * TS, y: p.row * TS - 16, w: TS, h: 16 };
}

/**
 * Yerleşim geçerli mi: döndürülen liste boşsa geçerlidir (her öğe bir sorunu anlatan metin).
 * @param {import('./Level.js').Level} level
 * @param {'weapons'|'barrels'|'chandeliers'|'puddles'} kind
 */
export function validatePlacement(level, kind, p) {
  const bad = [];
  if (!p || typeof p !== 'object') return ['bos kayit'];
  if (kind === 'weapons' && !isMeleeId(p.type)) bad.push(`bilinmeyen silah ${p.type}`);

  // Tile denetimi
  if (kind === 'puddles') {
    if (!Number.isInteger(p.tx0) || !Number.isInteger(p.tx1) || !Number.isInteger(p.row) || !Number.isInteger(p.switchTx)) return ['eksik alan'];
    if (p.tx1 - p.tx0 < 2 || p.tx1 - p.tx0 > 14) bad.push('birikinti genisligi 3-15 tile olmali');
    const cable = p.cableTx ?? p.tx0 - 1;
    for (let c = Math.min(cable, p.tx0); c <= p.tx1; c++) if (!standable(level, c, p.row)) bad.push(`zemin uygun degil tx=${c}`);
    if (!standable(level, p.switchTx, p.row)) bad.push(`salter zemini uygun degil tx=${p.switchTx}`);
    if (p.switchTx >= Math.min(cable, p.tx0) && p.switchTx <= p.tx1) bad.push('salter birikintinin icinde');
  } else if (kind === 'chandeliers') {
    if (!Number.isInteger(p.tx) || !Number.isInteger(p.row)) return ['eksik alan'];
    for (let c = p.tx - 1; c <= p.tx + 1; c++) if (!standable(level, c, p.row)) bad.push(`zemin uygun degil tx=${c}`);
    const ceil = ceilingRow(level, p.tx, p.row);
    if (ceil < 0) bad.push('tavan yok');
    else {
      if (p.row - 1 - ceil < E.CHANDELIER.MIN_CEIL_ROWS) bad.push('tavan cok alcak');
      for (let c = p.tx - 1; c <= p.tx + 1; c++) {
        for (let y = ceil + 1; y < p.row; y++) if (isSolid(level.get(c, y))) bad.push(`avize alani dolu (${c},${y})`);
      }
    }
  } else {
    if (!Number.isInteger(p.tx) || !Number.isInteger(p.row)) return ['eksik alan'];
    if (!standable(level, p.tx, p.row)) bad.push('zemin uygun degil');
  }
  if (bad.length) return bad;

  // Tuzak / dükkân / çıkış / hedef çakışması
  const fp = footprint(kind, p);
  for (const h of hazardRects(level)) if (rectsOverlap(fp, h)) { bad.push('tuzak yakini'); break; }
  for (const s of level.shops) {
    if (rectsOverlap(fp, { x: s.x - 26, y: s.y - 40, w: 52, h: 44 })) { bad.push('dukkan yakini'); break; }
  }
  const ex = level.exit;
  if (ex && rectsOverlap(fp, { x: ex.x - 14, y: ex.y - 8, w: ex.w + 28, h: ex.h + 16 })) bad.push('cikis yakini');
  const marks = [...level.objectives, ...level.switches, ...level.crystals, ...level.friends];
  for (const m of marks) {
    if (rectsOverlap(fp, { x: m.x - 14, y: m.y - 36, w: 28, h: 44 })) { bad.push('hedef/salter/kristal yakini'); break; }
  }
  for (const l of level.lifts) {
    if (rectsOverlap(fp, { x: l.x - 4, y: Math.min(l.yTop, l.yBottom) - 8, w: l.w + 8, h: Math.abs(l.yBottom - l.yTop) + 16 })) { bad.push('asansor yakini'); break; }
  }
  if (rectsOverlap(fp, { x: level.spawn.x - 12, y: level.spawn.y - 40, w: 24 + 10, h: 90 })) bad.push('dogus noktasi yakini');
  return bad;
}
