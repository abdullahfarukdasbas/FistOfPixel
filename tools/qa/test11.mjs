// Hikaye ara sahneleri QA:
// 1) Veri: 16 bölümün hepsinde + finalde sahne var, tüm sprite anahtarları mevcut, metinler kutuya sığıyor
// 2) YENI OYUN → karakter seçimi → giriş sahnesi (bölüm kartı, daktilo, {HERO}) → Bölüm 1
// 3) Bölüm geçişi (gotoLevel) → ara sahne → ESC ile atlama → bölüm
// 4) Karaktere özel satırlar (Kira / Titan)
// 5) Final: Omega Çekirdek zaferi → final sahnesi → zafer ekranı
// 6) Ara sahneler kapalıyken akış doğrudan bölüme gider

import { boot, run, tap, errors } from './harness.mjs';

const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const modUrl = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;

const game = await boot(ROOT);
const { STORY, ACTORS } = await import(modUrl('/js/story/Story.js'));
const { PLAYABLE_IDS } = await import(modUrl('/js/world/LevelList.js'));
const { sprites } = await import(modUrl('/js/gfx/SpriteFactory.js'));
const top = () => game.scenes.top && game.scenes.top.name;
game.cutscenes = true;
await run(30);

// ---------- 1) Veri ----------
assert(PLAYABLE_IDS.every((id) => STORY[id]) && STORY.ending, 'every one of the 16 levels + ending has a story scene');
const missing = [];
for (const [id, a] of Object.entries(ACTORS)) {
  for (const k of [...a.frames, ...Object.values(a.poses || {}).flat()]) if (!sprites.get(k)) missing.push(`${id}:${k}`);
}
for (const [sid, s] of Object.entries(STORY)) {
  if (s.cast && !ACTORS[s.cast]) missing.push(`${sid}:cast ${s.cast}`);
  for (const l of s.lines) {
    if (l.who !== 'n' && l.who !== 'hero' && !ACTORS[l.who]) missing.push(`${sid}:who ${l.who}`);
    if (l.who === 'hero' && l.pose) for (const c of ['rook', 'kira', 'titan']) if (!sprites.get(`${c}_${l.pose}`)) missing.push(`${sid}:${c}_${l.pose}`);
    const texts = typeof l.text === 'object' ? Object.values(l.text) : [l.text];
    for (const t of texts) {
      if (/[^A-Z0-9 .,:;!?\-+'()/{}%]/.test(t)) missing.push(`${sid}: bad glyph in "${t}"`);
      if (t.replace('{HERO}', 'TITAN').length > 58 * 3) missing.push(`${sid}: too long "${t}"`);
    }
  }
}
assert(missing.length === 0, 'all actor sprites, hero poses and glyphs valid; text fits 3 rows (' + missing.slice(0, 4).join(' | ') + ')');

// ---------- 2) YENI OYUN → giriş sahnesi ----------
game.scenes.top.closeSub && game.scenes.top.sub && game.scenes.top.closeSub();
game.scenes.top.openSub('play');
game.scenes.top.index = game.scenes.top.items.findIndex((i) => i.id === 'new');
await tap('Enter'); await run(20);
assert(top() === 'charselect', 'YENI OYUN opens character select');
await tap('Enter'); await run(45);
assert(top() === 'cutscene' && game.scenes.top.id === 'village', 'intro cutscene plays before Bölüm 1');
let C = game.scenes.top;
assert(C.cardT > 0 && C.cardTitle === 'BOLUM 1' && C.cardSub === 'KOY BASKINI', 'chapter card shows BOLUM 1 - KOY BASKINI');
await run(100);
assert(C.cardT <= 0 && C.index === 0 && C.line.who === 'n', 'card ends, first narrator line starts');
assert(C.shown > 0 && C.shown < C.lineText.length, 'typewriter reveals text gradually (' + Math.floor(C.shown) + '/' + C.lineText.length + ')');
await tap('Enter'); await run(2);
assert(C.shown === C.lineText.length && C.index === 0, 'ENTER completes the current line instantly');
await tap('Enter'); await run(2);
assert(C.index === 1, 'second ENTER advances to next line');
// Milo satırına kadar ilerle ({HERO} yer değiştirmesi)
while (C.line && C.line.who !== 'milo') { await tap('Enter'); await tap('Enter'); }
assert(C.lineText.startsWith('ROOK!') && C.other === 'milo', '{HERO} replaced with ROOK, merchant Milo slides in');
await tap('Enter'); await tap('Enter');
assert(C.line.who === 'hero' && C.lineText.includes('KOYUMA'), 'ROOK speaks his own intro line');
for (let i = 0; i < 20 && top() === 'cutscene'; i++) { await tap('Enter'); await run(2); }
await run(50);
assert(top() === 'level' && game.scenes.top.levelId === 'village', 'after the last line Bölüm 1 starts');

// ---------- 3) Bölüm geçişi + ESC ile atlama ----------
const L = game.scenes.top;
game.gotoLevel('castle', { ...L.player.exportProgress(), score: 500 });
await run(45);
assert(top() === 'cutscene' && game.scenes.top.id === 'castle', 'level transition plays the castle cutscene');
C = game.scenes.top;
await run(100);
await tap('Escape'); await run(50);
assert(top() === 'level' && game.scenes.top.levelId === 'castle' && game.scenes.top.score === 500, 'ESC skips the whole scene and keeps carry (score 500)');

// ---------- 4) Karaktere özel satırlar ----------
game.scenes.push('cutscene', { id: 'glacier', character: 'kira' });
await run(3);
C = game.scenes.top;
const kiraLine = C._text(STORY.glacier.lines[2]);
assert(C.heroName === 'KIRA' && kiraLine.includes('YAVASLATMAZ'), 'Kira gets her own line (' + kiraLine + ')');
C.character = 'titan';
assert(C._text(STORY.glacier.lines[2]).includes('ZIRHIMIN'), 'Titan gets his own line');
await tap('Escape'); await run(5);
assert(top() === 'level', 'cutscene pushed without onDone pops back');

// ---------- 5) Final ----------
game.scenes.set('level', { level: 'omega', carry: { character: 'titan' } });
await run(10);
const O = game.scenes.top;
O._showComplete(true);
await run(5);
assert(top() === 'cutscene' && game.scenes.top.id === 'ending' && game.scenes.top.cardTitle === 'SON', 'Omega victory plays the ending scene first');
assert(game.scenes.top.character === 'titan', 'ending uses the active hero (TITAN)');
await tap('Escape'); await run(5);
assert(top() === 'complete' && game.scenes.top.victory === true, 'ending scene leads to the victory screen');

// ---------- 6) Kapalıyken ----------
game.cutscenes = false;
game.toMenu(); await run(40);
game.gotoLevel('sewer', { character: 'rook' }); await run(45);
assert(top() === 'level' && game.scenes.top.levelId === 'sewer', 'with cutscenes disabled transitions go straight to the level');

console.log('errors', errors.length, errors.slice(0, 3));
assert(errors.length === 0, 'zero runtime errors across story cutscenes');
process.exit();
