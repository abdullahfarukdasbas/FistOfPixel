// Bölüm 7 asansör QA: asansörden düşüp şaftın dibine inen düşman olmuş sayılır; dalga biter, asansör oyuncu inmeden devam eder.
process.env.QS = '';
const H = await import('./harness.mjs');
const { boot, run, errors } = H;
const ROOT = process.argv[2];
let fail = 0;
const assert = (c, m) => {
  if (!c) { console.log('FAIL:', m); fail++; } else console.log('ok  ', m);
};
const game = await boot(ROOT);
await run(40);
const TS = 16;

game.scenes.set('level', { level: 'skytower' });
await run(60);
const L = game.scenes.top;
const p = L.player;
const lift = L.features.lifts[0];
assert(L.levelId === 'skytower' && lift, 'skytower running with a lift');
p.x = 8 * TS + 8 - p.w / 2; p.y = 46 * TS - p.h - 0.5; p.vx = 0; p.vy = 0;
for (let i = 0; i < 60 * 8 && lift.state !== 'hold'; i++) { p.invuln = 99; p.hp = p.maxHp; await run(1); }
assert(lift.state === 'hold', 'lift holds at the first stop');
const arena = L.arenas.find((a) => a.id === 'towerLift_stop0');
for (let i = 0; i < 90; i++) { p.invuln = 99; await run(1); }
assert(arena.active && arena.members.some((e) => e.alive), 'wave active with enemies');

// Wave 1'in tüm düşmanlarını asansörden aşağı at (ayakta kalan yok)
const holdY = lift.y;
let envko = 0;
const off = game.bus.on('enemy:envko', () => envko++);
for (const e of arena.members) if (e.alive) { e.y = holdY + 10 * TS; e.vy = 0; }
for (let i = 0; i < 20; i++) { p.invuln = 99; await run(1); }
assert(envko >= 1 && arena.members.every((e) => !e.alive), 'enemies that fell below the lift are KO\'d (' + envko + ')');
// Oyuncu inmeden dalga 2 gelir ve o da biter; asansör devam eder
let guard = 0;
while (arena.state !== 'cleared' && guard++ < 6) {
  for (let i = 0; i < 120; i++) {
    p.invuln = 99; p.hp = p.maxHp;
    for (const e of arena.members) if (e.alive) { e.y = lift.y + 10 * TS; e.vy = 0; }
    await run(1);
  }
}
off();
assert(arena.state === 'cleared', 'arena cleared without the player going down');
for (let i = 0; i < 60 * 3; i++) { p.invuln = 99; p.hp = p.maxHp; await run(1); }
assert(lift.y < holdY - 10, 'lift continues upward');
assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(fail === 0 ? 'ALL PASSED (test32)' : `${fail} FAILED (test32)`);
process.exit(fail === 0 ? 0 : 1);
