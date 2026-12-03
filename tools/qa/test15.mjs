// F5 QA: yan karakterler (kurtarılan köylüler yolda bekler, konuşur, hediye bırakır) +
// boss sonrası kısa sahneler (after_<bölüm>) + köylü ara sahne sprite'ları.
process.env.QS = '?level=forest';
const H = await import('./harness.mjs');
const { boot, run, tap, errors } = H;
const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
await run(20);
const url = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const { STORY, ACTORS, FRIENDS } = await import(url('/js/story/Story.js'));
const { sprites } = await import(url('/js/gfx/SpriteFactory.js'));
const load = async (id) => { game.scenes.set('level', { level: id }); await run(30); return game.scenes.top; };
const stand = (L, tx, row) => { const p = L.player; p.x = tx * TS + 8 - p.w / 2; p.y = row * TS - p.h - 0.5; p.vx = 0; p.vy = 0; };
const top = () => game.scenes.top.name;

// ---------- 1) Köylü sprite'ları + aktörler ----------
assert([0, 1, 2].every((v) => ['idle0', 'idle1', 'wave0', 'wave1', 'cheer'].every((k) => sprites.get(`villager${v}_${k}`))), 'villager cutscene sprites built for all 3 types');
assert(['hasan', 'ayse', 'osman'].every((id) => ACTORS[id] && FRIENDS[id]), 'Hasan, Ayse Teyze and Osman Dede are story actors + friends');
assert(STORY.ending.lines.some((l) => l.who === 'hasan') && STORY.ending.lines.some((l) => l.who === 'osman'), 'rescued villagers appear in the ending');

// ---------- 2) Köy: kafesteki köylüler isimleriyle konuşur ----------
let L = await load('village');
const types = L.features.objectives.map((o) => o.variant);
assert(types.join(',') === '0,1,2' && L.features.objectives[0].def.say.startsWith('HASAN:'), 'village cages: Hasan (farmer), Ayse (woman), Osman (elder) in order');

// ---------- 3) Orman: Hasan yolda bekler, konuşur, bir kez hediye verir ----------
L = await load('forest');
const fr = L.features.friends[0];
assert(fr && fr.id === 'hasan' && fr.type === 0 && fr.talkT === 0, 'forest: Hasan waits near the start');
const pickups0 = L.pickups.count;
let meets = 0;
const off = game.bus.on('friend:meet', () => meets++);
L.player.invuln = 99;
stand(L, 10, 16); await run(10);
assert(fr.talkT > 3.5 && fr.lineIdx === 0 && meets === 1 && L.pickups.count > pickups0, 'approaching Hasan: speech bubble + gift (' + (L.pickups.count - pickups0) + ' pickups)');
const facingTowardPlayer = fr.facing === 1;
await run(60 * 5);
assert(fr.talkT === 0 && facingTowardPlayer, 'bubble fades after ~4.5 s, Hasan faces the player');
stand(L, 30, 13); await run(5);
stand(L, 10, 16); await run(5);
off();
assert(fr.lineIdx === 1 && meets === 1 && fr.talkT > 4, 'coming back: next line, no second gift');

// ---------- 4) Diğer bölümlerde yan karakterler ----------
const where = {};
for (const id of ['factory', 'desert', 'volcano', 'biolab', 'omega']) {
  L = await load(id);
  where[id] = L.features.friends.map((f) => f.id).join('+');
}
assert(where.factory === 'ayse' && where.desert === 'osman' && where.volcano === 'hasan' && where.biolab === 'ayse' && where.omega === 'osman',
  'friends placed: ' + JSON.stringify(where));

// ---------- 5) Boss sonrası kısa sahne → Bölüm Tamamlandı ----------
assert(['castle', 'forest', 'citadel', 'neoncity'].every((id) => STORY[`after_${id}`] && STORY[`after_${id}`].lines.length >= 3), 'after-boss scenes exist for all mid bosses');
game.cutscenes = true;
L = await load('castle');
for (const a of L.arenas) if (!a.isBoss) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
L.player.invuln = 99;
const bossArena = L.arenas.find((a) => a.isBoss);
stand(L, bossArena.def ? bossArena.def.trigger.x / TS + 1 : 111, 12);
for (let i = 0; i < 200 && !bossArena.boss; i++) await run(1);
const boss = bossArena.boss;
assert(boss && boss.type === 'boss', 'castle boss (Demir Komutan) spawned');
for (let i = 0; i < 2000 && boss.alive; i++) {
  if (boss.canBeHit()) boss.receiveHit({ damage: 80, knockX: 0, knockY: 0, stun: 0, dir: 1, def: {} });
  await run(1);
}
// Boss sonrası kısa diyalog artık kendiliğinden kapanmaz: açılınca yazı tamamlanana kadar bekle, Enter ile kapat.
for (let i = 0; i < 900 && top() !== 'cutscene'; i++) {
  const s = game.scenes.top;
  if (s.dialogue && s.dialogue.complete) { await tap('Enter'); continue; }
  await run(1);
}
assert(top() === 'cutscene' && game.scenes.top.id === 'after_castle', 'beating the commander plays the after-boss scene (' + top() + ')');
const C = game.scenes.top;
assert(C.cardT <= 0 && C.other === 'commanderDown', 'no chapter card; defeated commander on stage');
await tap('Escape'); await run(30);
assert(top() === 'complete', 'skipping the scene opens Level Complete');
game.cutscenes = false;

console.log('errors', errors.length, errors.slice(0, 3));
assert(errors.length === 0, 'zero runtime errors across F5 friends + after-boss scenes');
process.exit();
