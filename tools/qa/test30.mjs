// Bölüm 13 maden vagonu QA: oyuncu vagondan düşüp başa dönerse vagon boş olarak geri gelir ve yeniden binilir;
// vagona atlayan düşmanlar her tetikte tek düşman.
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
const GR = 46;

game.scenes.set('level', { level: 'volcano' });
await run(90);
const L = game.scenes.top;
const p = L.player;
assert(L.name === 'level' && L.levelId === 'volcano', 'volcano running');
const cart = L.level.platforms.find((q) => q.style === 'cart');
assert(cart && cart.returnHome, 'cart has returnHome');
const home = { x: cart.x, y: cart.y };
const keep = () => { p.invuln = 99; p.hp = p.maxHp; };

// Vagona bin
p.x = cart.x + cart.w / 2 - p.w / 2; p.y = cart.y - p.h - 0.5; p.vx = 0; p.vy = 0;
for (let i = 0; i < 60; i++) { keep(); await run(1); }
assert(cart.started, 'boarding starts the cart');
for (let i = 0; i < 60 * 4; i++) { keep(); await run(1); }
const midX = cart.x;
assert(midX > home.x + 3 * TS, 'cart moves along the track (' + Math.round(midX - home.x) + 'px)');

// Düşüp başa dönmüş gibi: oyuncuyu kampa koy
p.x = 4 * TS; p.y = GR * TS - p.h - 0.5; p.vx = 0; p.vy = 0;
let back = false;
for (let i = 0; i < 60 * 12 && !back; i++) { keep(); await run(1); back = !cart.returning && !cart.started && Math.abs(cart.x - home.x) < 1; }
assert(back, 'cart comes back empty to the start and waits');

// Yeniden bin: tekrar gider
p.x = cart.x + cart.w / 2 - p.w / 2; p.y = cart.y - p.h - 0.5; p.vx = 0; p.vy = 0;
for (let i = 0; i < 60 * 3; i++) { keep(); await run(1); }
assert(cart.started && cart.x > home.x + TS, 'cart can be boarded again');

// Sona kadar götür, oyuncu ileride inerse vagon geri dönmez
for (let i = 0; i < 60 * 25 && !cart.finished; i++) {
  keep();
  p.x = cart.x + cart.w / 2 - p.w / 2; p.y = cart.y - p.h - 0.5; p.vy = 0;
  await run(1);
}
assert(cart.finished, 'cart reaches the end');
p.x = 92 * TS; p.y = GR * TS - p.h - 0.5; p.vx = 0; p.vy = 0;
for (let i = 0; i < 120; i++) { keep(); await run(1); }
assert(cart.finished && !cart.returning, 'cart stays at the end when the player went ahead');

// Vagona atlayan düşmanlar: tetik başına tek
const before = L.enemies.filter((e) => e.alive).length;
L.level.featureEvents.riders1.run(L);
L.level.featureEvents.riders2.run(L);
const added = L.enemies.filter((e) => e.alive).length - before;
assert(added === 2, 'riders: one enemy per trigger (' + added + ')');

assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(fail === 0 ? 'ALL PASSED (test30)' : `${fail} FAILED (test30)`);
process.exit(fail === 0 ? 0 : 1);
