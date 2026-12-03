// F3 QA: Kısım 1 yeniden tasarımı — tetikler (çöken ev), anahtar + kısa yol, asma köprü, silent perde,
// tren patlama cephesi, asansör savunması (S7), ortam KO (S9), değişen arena, İmparator balkonu.
process.env.QS = '?level=village';
const H = await import('./harness.mjs');
const { boot, run, errors } = H;
const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
await run(20);
const { T } = await import(new URL('file:///' + ROOT.replace(/\\/g, '/') + '/js/world/Tiles.js').href);
const load = async (id) => { game.scenes.set('level', { level: id }); await run(30); return game.scenes.top; };
const stand = (L, tx, row) => { const p = L.player; p.x = tx * TS + 8 - p.w / 2; p.y = row * TS - p.h - 0.5; p.vx = 0; p.vy = 0; };
const ev = (name) => { const c = { n: 0 }; c.off = game.bus.on(name, () => c.n++); return c; };

// ---------- 1) Köy: 3 kafes, Milo başta, çöken ev tetiği ----------
let L = game.scenes.top;
assert(L.level.objectiveLabel === 'KOYLULER' && L.features.objectiveTotal === 3 && L.level.exitLocked, 'village: 3 cages, exit locked');
assert(L.level.shops[0].x < 12 * TS, 'village: Milo shop at the start');
assert(L.arenas.filter((a) => a.lock).length === 1, 'village: only one locked arena');
assert(L.level.get(68, 10) === T.EMPTY, 'street open before collapse');
stand(L, 63, 12); L.player.invuln = 99;
L.player.vx = 0;
for (let i = 0; i < 40; i++) { L.player.x += 1.5; await run(1); }
assert(L.level.get(68, 10) === T.STONE && L.features.triggers[0].fired, 'burning house collapses onto the street (trigger)');
const cage = L.features.objectives[0];
for (let i = 0; i < 4 && !cage.done; i++) cage.receiveHit({ damage: 8, x: cage.cx, y: cage.y });
assert(cage.done && L.features.objectiveCount === 1, 'cage breaks after hits (wooden, hp 20)');

// ---------- 2) Kale: anahtar → iç kapı + kısa yol; asma köprü ----------
L = await load('castle');
assert(L.features.objectives[0].kind === 'key' && L.features.objectives[0].touch, 'castle: dungeon key is a touch objective');
assert(L.features.targets().every((t) => t.kind !== 'key'), 'key is not a combat target');
assert(L.level.shops[0].y === 28 * TS, 'castle: shop in the dungeon');
stand(L, 6, 28); L.player.invuln = 99;
for (const a of L.arenas) if (a.id === 'guardRoom') a.state = 'cleared';
await run(60);
assert(L.features.objectivesDone, 'key collected by touch');
await run(40);
assert(['innerGate', 'shaftDoor', 'hallHatch'].every((id) => L.features.gate(id).state === 'open'), 'key opens inner gate + shortcut (shaft door, hall hatch)');
assert(L.level.get(63, 8) === T.EMPTY && L.level.get(1, 12) === T.EMPTY, 'inner gate + hatch tiles cleared');
assert(L.level.get(74, 12) === T.EMPTY, 'moat open before drawbridge');
const bd = ev('bridge:down');
L.features.switches[0].receiveHit({});
await run(80);
bd.off();
assert(bd.n === 1 && L.level.get(70, 12) === T.ONEWAY && L.level.get(79, 12) === T.ONEWAY, 'switch lowers drawbridge -> walkable planks');
stand(L, 74, 12); await run(30);
assert(L.player.onGround && Math.abs(L.player.bottom - 12 * TS) < 1, 'player stands on the lowered bridge');

// ---------- 3) Orman: iki yol + silent perde ----------
L = await load('forest');
assert(L.level.secrets.length === 1 && L.level.secrets[0].silent && L.stats.secretsTotal === 0, 'forest: fog curtain is a silent secret (no score / count)');
stand(L, 22, 26); L.player.invuln = 99;
const sec0 = L.stats.secrets;
await run(20);
assert(L.level.secrets[0].reveal > 0.3 && L.stats.secrets === sec0, 'curtain reveals but gives no secret bonus');
const crystalsByY = L.level.crystals.map((c) => Math.floor(c.y / TS));
assert(crystalsByY.some((r) => r < 12) && crystalsByY.some((r) => r > 18), 'crystals on both upper and lower paths');
stand(L, 57, 20); L.player.vy = 100; await run(60);
assert(L.player.alive && L.player.bottom <= 26 * TS + 1, 'falling from treetops lands on the lower path (not death)');

// ---------- 4) Tren: patlama cephesi ----------
L = await load('train');
const ch = L.features.chase;
assert(ch && ch.def.kind === 'blast' && ch.state === 'idle', 'train: blast chase defined');
stand(L, 46, 9); L.player.invuln = 99;
for (let i = 0; i < 30; i++) { L.player.x += 1.5; await run(1); }
assert(ch.state === 'run', 'alarm after the shop -> blast front runs');
const boom = ev('chase:boom');
const caught = ev('chase:caught');
L.player.invuln = 0;
for (let i = 0; i < 60 * 6 && caught.n === 0; i++) { stand(L, 48, 9); await run(1); }
boom.off(); caught.off();
assert(boom.n >= 2 && caught.n === 1, 'explosions along the front, catches an idle player (' + boom.n + ' booms)');
assert(L.arenas.every((a) => !a.lock), 'train: no locked arena');

// ---------- 5) Kule: asansör savunması (S7) ----------
L = await load('skytower');
const lift = L.features.lifts[0];
assert(lift && L.level.platforms.includes(lift), 'tower lift registered as platform');
stand(L, 8, 46); L.player.invuln = 99;
for (let i = 0; i < 60 * 8 && lift.state !== 'hold'; i++) { L.player.invuln = 99; await run(1); }
assert(lift.state === 'hold' && Math.abs(lift.y - 34 * TS) < 1, 'lift rises and holds at first stop');
const stopArena = L.arenas.find((a) => a.id === 'towerLift_stop0');
await run(90);
assert(stopArena.active && stopArena.groundY === lift.y && L.enemies.some((e) => e.alive), 'stop ambush active on the lift (enemies drop in)');
assert(L.player.alive && Math.abs(L.player.bottom - lift.y) < 2, 'player rides the lift');
const holdY = lift.y;
await run(60);
assert(lift.y === holdY, 'lift waits while enemies alive');
for (let k = 0; k < 6 && stopArena.state !== 'cleared'; k++) {
  for (const e of L.enemies) if (e.alive) e.die(null);
  await run(90);
}
for (let i = 0; i < 60 * 3; i++) { L.player.invuln = 99; await run(1); }
assert(stopArena.state === 'cleared' && lift.y < holdY - 10, 'lift resumes after wave cleared');

// ---------- 6) Ortam KO (S9): düşmanı lava it ----------
L = await load('factory');
const envko = ev('enemy:envko');
const s0 = L.score;
const th = L.spawnEnemy('thug', 47 * TS + 8, 22 * TS, {});
th.aggro = false;
await run(60);
envko.off();
assert(!th.alive && envko.n === 1 && L.score >= s0 + CONFIG_ENV(), 'enemy in lava -> ORTAM KO bonus (+' + (L.score - s0) + ')');
function CONFIG_ENV() { return 150; }
// Değişen arena: bantlar ters döner
const ar = L.arenas.find((a) => a.id === 'factoryArena');
const conv = L.hazards.conveyors.find((c) => c.x0 === 113 * TS);
const d0 = conv.dir;
stand(L, 116, 12); L.player.invuln = 99;
for (let i = 0; i < 60 * 5; i++) { L.player.invuln = 99; L.player.hp = L.player.maxHp; await run(1); }
assert(ar.active && conv.dir === -d0, 'changing arena: conveyor floor reverses during waves');

// ---------- 7) İmparatorluk Kalesi: balkon tarayıcı lazeri ----------
L = await load('citadel');
stand(L, 46, 12); L.player.invuln = 99;
for (let i = 0; i < 20; i++) { L.player.x += 1.5; await run(1); }
assert(L.script.balcony && L.script.balcony.phase === 'appear', 'emperor appears on the walkway (trigger)');
for (let i = 0; i < 100 && L.script.balcony.phase !== 'sweep'; i++) await run(1);
let hurt = 0;
const oh = game.bus.on('player:hurt', () => hurt++);
L.player.invuln = 0;
// Üst geçitte güvende
for (let i = 0; i < 60; i++) { stand(L, 44, 7); await run(1); }
const onWalk = hurt;
for (let i = 0; i < 120 && hurt === 0; i++) { L.player.invuln = 0; stand(L, 56, 12); await run(1); }
oh();
assert(onWalk === 0 && hurt >= 1, 'sweep burns only the floor (walkway safe, floor hit)');
for (let i = 0; i < 200 && L.script.balcony; i++) { L.player.invuln = 99; await run(1); }
assert(!L.script.balcony, 'emperor vanishes after the sweep');

assert(errors.length === 0, 'zero runtime errors across F3');
console.log('errors', errors.length, errors.slice(0, 3));
process.exit();
