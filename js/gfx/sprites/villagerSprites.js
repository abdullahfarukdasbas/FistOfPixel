// F5 — Köylü / esir modeli (kafesler, yan karakterler, ara sahne sprite'ları ortak kullanır).
// 3 tip: 0 hasır şapkalı bıyıklı çiftçi · 1 başörtülü önlüklü kadın · 2 ak sakallı bastonlu yaşlı.
// Pozlar: idle · wave (el sallar) · plead (kafeste yardım ister) · cheer (kollar havada) · run.
// r: rect(x, y, w, h, renk) sunan herhangi bir çizici (Renderer veya sprite Pen).

import { PAL } from '../Palette.js';
import { buildSprite } from '../SpriteFactory.js';

/** px: gövde ortası, by: ayak tabanı, f: bakış yönü (1 sağ, -1 sol), k: animasyon sayacı, v: tip (0-2). */
export function drawVillager(r, px, by, pose, f, k, v) {
  const step = pose === 'run' ? (k % 2 ? 1 : -1) : 0;
  const sleeve = v === 0 ? PAL.tunic : v === 1 ? PAL.dress : PAL.prisonerShirt;
  const h = v === 2 ? 2 : 0;          // yaşlı biraz kambur / kısa
  const top = by - 21 + h;            // başın üstü
  // --- Bacaklar / etek ---
  if (v === 1) {
    r.rect(px - 3 + step, by - 2, 2, 2, PAL.boot);
    r.rect(px + 1 - step, by - 2, 2, 2, PAL.boot);
    r.rect(px - 5, by - 11, 10, 8, PAL.dress);
    r.rect(px - 6, by - 5, 12, 3, PAL.dress);
    r.rect(px - 6, by - 3, 12, 1, PAL.dressDark);
    r.rect(px - 3, by - 12, 6, 8, PAL.apron);
    r.rect(px - 3, by - 5, 6, 1, PAL.beardShade);
  } else {
    const leg = v === 0 ? PAL.pantsShade : PAL.vestDark;
    r.rect(px - 4 + step, by - 7, 3, 5, leg);
    r.rect(px + 1 - step, by - 7, 3, 5, leg);
    r.rect(px - 4 + step, by - 2, 3, 2, PAL.boot);
    r.rect(px + 1 - step, by - 2, 3, 2, PAL.bootShade);
  }
  // --- Gövde ---
  if (v === 0) {
    r.rect(px - 5, by - 15, 10, 8, PAL.tunic);
    r.rect(px - 5, by - 9, 10, 2, PAL.tunicDark);
    r.rect(px - 5, by - 11, 10, 1, PAL.vestDark);
    r.rect(px - 1, by - 11, 2, 1, PAL.gold);
  } else if (v === 1) {
    r.rect(px - 4, by - 15, 8, 4, PAL.dress);
    r.rect(px - 4, by - 12, 8, 1, PAL.dressDark);
  } else {
    r.rect(px - 4, by - 13, 9, 6, PAL.prisonerShirt);
    r.rect(px - 4, by - 13, 3, 6, PAL.vest);
    r.rect(px + 2, by - 13, 3, 6, PAL.vest);
    r.rect(px - 4, by - 8, 9, 1, PAL.vestDark);
  }
  // --- Kollar ---
  const sy = by - 15 + h;             // omuz hizası
  const armL = px - 7;
  const armR = px + 5;
  if (pose === 'cheer') {
    const w = k % 2;
    r.rect(armL, sy - 7 - w, 2, 7, sleeve);
    r.rect(armR, sy - 7 - (1 - w), 2, 7, sleeve);
    r.rect(armL, sy - 9 - w, 2, 2, PAL.skin);
    r.rect(armR, sy - 9 - (1 - w), 2, 2, PAL.skin);
  } else if (pose === 'plead') {
    if (k % 4 < 2) {
      // Kollar parmaklıklara uzanır, bir el "yardım!" diye sallanır
      const wv = k % 2;
      r.rect(px + 3 * f - 1, sy + 1, 2, 5, sleeve);
      r.rect(px - 5 * f - 1, sy - 6 + wv, 2, 7, sleeve);
      r.rect(px - 5 * f - 1, sy - 8 + wv, 2, 2, PAL.skin);
      r.rect(px + 4 * f - 1, sy + 5, 3, 2, PAL.skin);
    } else {
      // Eller önde kavuşturulmuş (yalvarma)
      r.rect(armL + 1, sy, 2, 5, sleeve);
      r.rect(armR - 1, sy, 2, 5, sleeve);
      r.rect(px - 2, sy + 4, 4, 3, PAL.skin);
    }
  } else if (pose === 'wave') {
    // Bakış yönündeki kol havada sallanır, diğeri yanda
    const wv = k % 2;
    const up = f > 0 ? armR : armL;
    const dn = f > 0 ? armL : armR;
    r.rect(up + f * wv, sy - 7, 2, 7, sleeve);
    r.rect(up + f * wv, sy - 9, 2, 2, PAL.skin);
    r.rect(dn, sy, 2, 6, sleeve);
    r.rect(dn, sy + 6, 2, 2, PAL.skin);
  } else {
    const sw = pose === 'run' ? step * 2 : 0;
    r.rect(armL, sy + sw, 2, 6, sleeve);
    r.rect(armR, sy - sw, 2, 6, sleeve);
    r.rect(armL, sy + 6 + sw, 2, 2, PAL.skin);
    r.rect(armR, sy + 6 - sw, 2, 2, PAL.skin);
  }
  // --- Baş ---
  r.rect(px - 3, top + 1, 7, 6, PAL.skin);
  r.rect(px - 3, top + 6, 7, 1, PAL.skinShade);
  const ex = f > 0 ? px + 1 : px - 1;
  const happy = pose !== 'plead';
  if (happy) r.rect(ex - 1, top + 3, 3, 1, PAL.eye);          // gülen göz (yay)
  else r.rect(ex, top + 3, 1, 2, PAL.eye);
  r.rect(ex + f * 2, top + 5, 1, 1, PAL.blush);
  if (v === 0) {
    r.rect(px - 2, top + 6, 5, 1, PAL.hair);                  // bıyık
    r.rect(px - 6, top + 1, 13, 2, PAL.straw);                 // hasır şapka siperi
    r.rect(px - 6, top + 2, 13, 1, PAL.strawDark);
    r.rect(px - 3, top - 2, 7, 3, PAL.straw);
    r.rect(px - 3, top, 7, 1, PAL.scarf);
  } else if (v === 1) {
    r.rect(px - 4, top - 1, 9, 3, PAL.scarf);                  // başörtüsü
    r.rect(px - 3, top + 2, 7, 1, PAL.hair);                   // perçem
    r.rect(px - 4, top + 1, 1, 6, PAL.scarf);
    r.rect(px + 4, top + 1, 1, 6, PAL.scarf);
    r.rect(px - 4, top + 7, 9, 1, PAL.scarfDark);
    r.rect(px - 1 - f * 5, top + 3, 2, 4, PAL.scarfDark);      // arkadaki düğüm
  } else {
    r.rect(px - 3, top + 1, 7, 1, PAL.greyHair);
    r.rect(px - 4, top + 1, 2, 3, PAL.greyHair);
    r.rect(px + 3, top + 1, 2, 3, PAL.greyHair);
    r.rect(px - 3, top + 5, 7, 4, PAL.beard);                  // sakal
    r.rect(px - 2, top + 8, 5, 1, PAL.beardShade);
    if (pose !== 'cheer') {
      const cx = px + (pose === 'plead' ? -7 : 7) * f;
      r.rect(cx, by - 11, 1, 11, PAL.cane);                    // baston
      r.rect(cx - f, by - 12, 2, 1, PAL.cane);
    }
  }
}

/** Ara sahne sprite'ları: villager{tip}_idle0/1, _wave0/1, _cheer (20×30, sağa bakar; ayak tabanı alt kenar). */
export function buildVillagerSprites() {
  const out = {};
  const W = 20;
  const H = 30;
  const make = (v, pose, k, dy = 0) => buildSprite(W, H, (p) => drawVillager(p, 10, H - 1 - dy, pose, 1, k, v), { ox: 10, oy: H - 1 });
  for (let v = 0; v < 3; v++) {
    out[`villager${v}_idle0`] = make(v, 'idle', 0);
    out[`villager${v}_idle1`] = make(v, 'idle', 0, 1);
    out[`villager${v}_wave0`] = make(v, 'wave', 0);
    out[`villager${v}_wave1`] = make(v, 'wave', 1);
    out[`villager${v}_cheer`] = make(v, 'cheer', 1, 2);
  }
  return out;
}
