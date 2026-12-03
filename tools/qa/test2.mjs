// Mechanics QA on the test map (?level=test)
process.env.QS = '?level=test';
const H = await import('./harness.mjs');
const { boot, run, tap, key, errors } = H;
const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
await run(10);
const L = game.scenes.top;
const p = L.player;
const place = (tx, ty) => { p.teleport ? p.teleport(tx, ty) : (p.x = tx, p.y = ty); p.vx = 0; p.vy = 0; };
const releaseAll = () => { for (const k of ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'KeyJ']) key(k, 'keyup'); };
const god = () => { p.invuln = 99; };

// ---- A) one-way drop S+Space
place(30 * TS + 2, 9 * TS - p.h - 2);
await run(20);
assert(p.onGround && p.groundType === 'oneway', 'stands on one-way: ' + p.groundType);
const y0 = p.y;
key('KeyS'); await run(2); key('Space'); await run(3); key('Space', 'keyup'); await run(40); key('KeyS', 'keyup');
assert(p.y > y0 + 20 && p.onGround && p.groundType === 'solid', 'S+Space drops through to ground');
// ---- B) W never jumps; W+J uppercut stays grounded
place(10 * TS, 12 * TS - p.h - 1);
await run(20);
const yg = p.y;
key('KeyW'); await run(30);
assert(Math.abs(p.y - yg) < 0.5 && p.onGround, 'holding W does not jump');
let minY = p.y;
key('KeyJ'); await run(2); key('KeyJ', 'keyup');
let sawUpper = false;
for (let i = 0; i < 30; i++) { await run(1); minY = Math.min(minY, p.y); if (p.attack && p.attack.def.name === 'uppercut') sawUpper = true; }
key('KeyW', 'keyup');
assert(sawUpper, 'W+J triggers uppercut');
assert(minY > yg - 0.5, 'uppercut does not leave the ground (minY ' + (yg - minY).toFixed(2) + ')');
// W + J + Space pressed together: Space jumps (only Space), uppercut does not suppress jump forever
releaseAll(); await run(20);

// ---- C) moving platform carry
const plat = L.level.platforms[0];
place(plat.x + 16, plat.y - p.h - 1);
await run(5);
let maxSlip = 0;
const off0 = p.x - plat.x;
let onCount = 0;
for (let i = 0; i < 240; i++) {
  await run(1);
  if (p.platform === plat) onCount++;
  maxSlip = Math.max(maxSlip, Math.abs((p.x - plat.x) - off0));
}
assert(onCount > 230, 'stays on moving platform (' + onCount + '/240)');
assert(maxSlip < 0.6, 'no sliding on moving platform (slip ' + maxSlip.toFixed(3) + ')');
// jump while riding and land again
key('Space'); await run(4); key('Space', 'keyup'); await run(60);
assert(p.onGround, 'lands after jump from moving platform: ' + p.groundType);

// ---- D) secret wall: walk in and out
place(84 * TS, 12 * TS - p.h - 1);
await run(10);
key('KeyD'); await run(90); key('KeyD', 'keyup');
assert(p.x > 90 * TS, 'walks through fake secret wall (x tile ' + (p.x / TS).toFixed(1) + ')');
assert(L.level.secrets[0].found, 'secret found');
key('KeyA'); await run(110); key('KeyA', 'keyup');
assert(p.x < 88 * TS, 'walks back out of secret room (x tile ' + (p.x / TS).toFixed(1) + ')');
assert(L.stats.secrets === 1, 'secret counted once');

// ---- E) spikes: damage once per iframe window
p.hp = p.maxHp; p.invuln = 0;
const hp0 = p.hp;
let hurts = 0;
const off = game.bus.on('player:hurt', () => hurts++);
place(45 * TS, 12 * TS - p.h);
await run(60);
off();
assert(hurts === 1 && p.hp === hp0 - 15, 'spike hits once within iframes (hurts ' + hurts + ', hp ' + p.hp + ')');
await run(200);
assert(p.alive, 'player alive after spike pit');

// ---- F) corner / wall stuck: jump into wall corner of step and keep running
place(12 * TS, 12 * TS - p.h - 1);
god();
await run(10);
key('KeyD');
for (let i = 0; i < 4; i++) { key('Space'); await run(14); key('Space', 'keyup'); await run(16); }
await run(30); key('KeyD', 'keyup');
assert(p.x > 23 * TS, 'climbs steps without corner snag (x tile ' + (p.x / TS).toFixed(1) + ')');
// against high wall: no penetration
place(60 * TS, 12 * TS - p.h - 1);
key('KeyD'); await run(60); key('KeyD', 'keyup');
assert(p.x + p.w <= 62 * TS + 0.01, 'wall blocks without penetration');
key('KeyA'); await run(20); key('KeyA', 'keyup');
assert(p.x < 61.5 * TS, 'can walk away from wall (not stuck)');

// ---- G) single hit per attack instance on an enemy
place(20 * TS, 12 * TS - p.h - 1);
await run(5);
p.x = 140 * TS; p.y = 12 * TS - p.h - 1;  // inside arena? avoid trigger: arena trigger 131-133; we're at 140 -> it's inside bounds but trigger passed... use far region instead
p.x = 105 * TS;
await run(30);
const thug = L.spawnEnemy('thug', p.cx + 14, 12 * TS);
thug.facing = -1;
for (let i = 0; i < 40; i++) { thug.invuln = 0; await run(1); if (!thug.sm.is('spawn')) break; }
const hitLog = new Map();
const off2 = game.bus.on('combat:hit', (h) => {
  if (h.target !== thug) return;
  hitLog.set(h.source, (hitLog.get(h.source) || 0) + 1);
});
p.facing = 1;
god();
for (let i = 0; i < 4; i++) { key('KeyJ'); await run(2); key('KeyJ', 'keyup'); await run(9); }
await run(30);
off2();
const multi = [...hitLog.values()].filter((n) => n > 1).length;
assert(hitLog.size > 0, 'attacks landed on thug (' + hitLog.size + ' instances)');
assert(multi === 0, 'each attack instance hits a target at most once');

// ---- H) Brute shield block / back hit / guard break
for (const e of L.enemies) e.alive && e.die(null);
await run(80);
p.x = 105 * TS; p.y = 12 * TS - p.h - 1; p.facing = 1;
const brute = L.spawnEnemy('brute', p.cx + 18, 12 * TS);
brute.facing = -1;
for (let i = 0; i < 60; i++) { brute.invuln = 0; await run(1); if (!brute.sm.is('spawn')) break; }
let blocks = 0, bhits = 0, gbreak = 0;
const o1 = game.bus.on('combat:block', (h) => { if (h.target === brute) blocks++; });
const o2 = game.bus.on('combat:hit', (h) => { if (h.target === brute) bhits++; });
const o3 = game.bus.on('enemy:guardbreak', () => gbreak++);
// front jab
brute.facing = p.cx < brute.cx ? -1 : 1;
p.facing = 1; god();
key('KeyJ'); await run(2); key('KeyJ', 'keyup'); await run(6);
assert(blocks >= 1 && bhits === 0, 'front jab is blocked (blocks ' + blocks + ', hits ' + bhits + ')');
await run(30);
// front uppercut breaks guard
brute.x = p.x + p.w + 2; brute.facing = -1; brute.sm.change(brute.defaultState || 'stalk');
key('KeyW'); await run(1); key('KeyJ'); await run(2); key('KeyJ', 'keyup'); await run(10); key('KeyW', 'keyup');
assert(gbreak === 1, 'W+J uppercut breaks the guard (guardbreak ' + gbreak + ')');
await run(120);
// from behind: put player behind brute
brute.facing = 1; brute.sm.change(brute.defaultState || 'stalk');
p.x = brute.x - p.w - 4; p.facing = 1;
const bh0 = bhits, bl0 = blocks;
key('KeyJ'); await run(2); key('KeyJ', 'keyup'); await run(6);
assert(bhits > bh0 && blocks === bl0, 'hit from behind lands (' + (bhits - bh0) + ')');
o1(); o2(); o3();

// ---- I) Telegraph precedes enemy attack hitbox
for (const e of L.enemies) e.alive && e.die(null);
await run(80);
p.x = 105 * TS; p.y = 12 * TS - p.h - 1;
const t2 = L.spawnEnemy('thug', p.cx + 16, 12 * TS);
let tgAt = -1, atkAt = -1, f = 0;
const o4 = game.bus.on('enemy:telegraph', (e) => { if (e.enemy === t2 && tgAt < 0) tgAt = f; });
for (f = 0; f < 400 && atkAt < 0; f++) {
  god();
  await run(1);
  if (t2.activeSources().length > 0) atkAt = f;
}
o4();
assert(tgAt >= 0 && atkAt > tgAt + 10, `telegraph before attack (telegraph f${tgAt}, hitbox f${atkAt})`);

console.log('errors', errors.length);
process.exit();
