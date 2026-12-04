// Uzun metin okunabilirligi: konusma balonu, boss diyalogu, hikaye kutusu. Her satir kutusuna sigar,
// kutu 384x216 icinde, satir araligi Turkce isaretlerin (ust/alt) birbirine degmemesine yeter.
process.env.QS = '';
import { pathToFileURL } from 'node:url';
const H = await import('./harness.mjs');
const { boot, run, errors } = H;
const ROOT = process.argv[2];
let fail = 0;
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); fail++; } else console.log('ok  ', m); };
const imp = (p) => import(pathToFileURL(ROOT + '/' + p).href);

const game = await boot(ROOT);
await run(10);
const { PixelFont, GLYPH_H, TEXT_PITCH, TEXT_PITCH_SHADOW, ADVANCE } = await imp('js/ui/PixelFont.js');
const { layoutSpeechBubble } = await imp('js/world/LevelFeatures.js');
const { wrap, cutsceneBoxH, CUTSCENE_BOX_BOTTOM } = await imp('js/scenes/CutsceneScene.js');
const { STORY } = await imp('js/story/Story.js');
const { BOSS_LINES } = await imp('js/story/BossLines.js');
const { LEVELS } = await imp('js/world/LevelList.js');
const { CONFIG } = await imp('js/config.js');
const W = CONFIG.VIEW_W;
const Hh = CONFIG.VIEW_H;

// Isaret araligi: alt isaret satir GLYPH_H, sonraki satirin ust isareti pitch-1; arasinda >= 1 bos satir (golgede +1)
const clearance = (pitch, shadow) => pitch - 1 - (GLYPH_H + (shadow ? 1 : 0)) - 1;
assert(clearance(TEXT_PITCH, false) >= 1, `balon satir araligi ${TEXT_PITCH}: bosluk ${clearance(TEXT_PITCH, false)} satir`);
assert(clearance(TEXT_PITCH_SHADOW, true) >= 1, `golgeli satir araligi ${TEXT_PITCH_SHADOW}: bosluk ${clearance(TEXT_PITCH_SHADOW, true)} satir`);
assert(PixelFont.measure('A\nB', 1, TEXT_PITCH).h === TEXT_PITCH + GLYPH_H, 'measure lineH secenegi');

// --- Konusma balonlari: oyundaki tum "say" ve dost satirlari ---
const speech = [];
for (const lv of LEVELS.filter((l) => l.built)) {
  game.scenes.set('level', { level: lv.id });
  await run(2);
  const L = game.scenes.top;
  if (!L.features) continue;
  for (const o of L.features.objectives) if (o.def && o.def.say) speech.push([lv.id, o.def.say]);
  for (const f of L.features.friends) for (const l of f.lines) speech.push([lv.id, `${f.name}: ${l}`]);
}
assert(speech.length > 10, `balon satiri toplandi (${speech.length})`);
let maxB = { w: 0, h: 0 };
for (const [id, text] of speech) {
  const b = layoutSpeechBubble(text);
  const fits = b.rows.every((l) => PixelFont.measure(l).w + 8 <= b.w);
  const textH = (b.rows.length - 1) * TEXT_PITCH + GLYPH_H + 2; // ust/alt isaret dahil
  if (!(fits && b.w + 6 <= W && b.h + 6 <= Hh && textH + 3 <= b.h)) assert(false, `${id}: balon sigmiyor "${text}" ${b.w}x${b.h}`);
  if (b.w > maxB.w) maxB = { w: b.w, h: b.h, text };
  if (b.h > maxB.h) maxB.h = b.h;
}
assert(maxB.w <= 200, `en genis balon <= 200 px (${maxB.w}), en yuksek ${maxB.h}`);
assert(speech.every(([, t]) => { const b = layoutSpeechBubble(t); return b.w + 6 <= W && b.h + 6 <= Hh; }), 'tum balonlar 384x216 icinde');

// --- Boss diyalogu ---
const TX = 8 + 6 + 40 + 10;
const bossMaxW = W - TX - 16;
let bossN = 0;
for (const [k, e] of Object.entries(BOSS_LINES)) {
  for (const l of e.lines) {
    bossN++;
    if (PixelFont.measure(l).w > bossMaxW) assert(false, `boss ${k}: satir tasiyor (${PixelFont.measure(l).w} > ${bossMaxW}) "${l}"`);
  }
}
assert(bossN > 0, `boss satirlari kontrol edildi (${bossN})`);
// kutu: y 150..208 ; 2. satir y=150+24+12, alt isaret+golge +9 -> 195 < 208
assert(150 + 24 + 12 + GLYPH_H + 2 <= 150 + 58 && 150 + 58 <= Hh, 'boss kutusu ekranda, 2 satir sigar');

// --- Hikaye / ara sahne ---
const TEXT_W = W - 32;
const names = Object.values(CONFIG.CHARACTERS).map((c) => c.name);
const heroName = names.sort((a, b) => b.length - a.length)[0];
let storyN = 0;
let maxRows = 0;
for (const [id, st] of Object.entries(STORY)) {
  for (const ln of st.lines) {
    const variants = ln.text && typeof ln.text === 'object' ? Object.values(ln.text) : [ln.text || ''];
    for (const v of variants) {
      storyN++;
      const rows = wrap(String(v).replace(/\{HERO\}/g, heroName), TEXT_W);
      maxRows = Math.max(maxRows, rows.length);
      const boxH = cutsceneBoxH(rows.length);
      const top = CUTSCENE_BOX_BOTTOM - boxH;
      const lastBottom = top + 9 + (rows.length - 1) * TEXT_PITCH_SHADOW + GLYPH_H + 2;
      const wide = rows.every((l) => PixelFont.measure(l).w <= TEXT_W);
      if (!(wide && top >= 0 && CUTSCENE_BOX_BOTTOM <= Hh && lastBottom < CUTSCENE_BOX_BOTTOM)) assert(false, `${id}: hikaye satiri sigmiyor "${v}"`);
    }
  }
}
assert(storyN > 20, `hikaye satirlari kontrol edildi (${storyN}), en cok ${maxRows} satir`);
assert(ADVANCE === 6, 'PixelFont ADVANCE');

assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(`en buyuk balon: ${maxB.w}x${maxB.h} "${maxB.text}"`);
console.log(fail === 0 ? 'ALL PASSED (test36)' : `${fail} FAILED (test36)`);
process.exit(fail === 0 ? 0 : 1);
