// Düzeltme QA: düşmanlar zemine gömülüyordu.
// Neden: aktif arenanın görünmez duvarları haritadaki TÜM düşmanları sınır içine itiyordu; Orman'da arenanın
// altındaki alt yolda kalan haydut arenanın sol kenarına (kayanın içine) ışınlanıyordu.
process.env.QS = '?level=forest';
const H = await import('./harness.mjs');
const { boot, run, errors } = H;
const ROOT = process.argv[2];
let fails = 0;
const assert = (c, m) => { if (!c) { fails++; console.log('FAIL:', m); } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
await run(20);
const load = async (id) => { game.scenes.set('level', { level: id }); await run(30); return game.scenes.top; };
const stand = (L, tx, row) => { const p = L.player; p.x = tx * TS + 8 - p.w / 2; p.y = row * TS - p.h - 0.5; p.vx = 0; p.vy = 0; p.invuln = 99; };
const solid = (L, e) => L.physics.rectHitsSolid(e.x, e.y, e.w, e.h);

// 1) Orman: Şampiyon arenası kilitliyken alt yoldaki haydut arenaya çekilmez, kayaya gömülmez
let L = await load('forest');
for (const a of L.arenas) if (!a.isBoss) a.state = 'cleared';
for (const e of L.enemies) if (e.alive) e.die(null);
const boss = L.arenas.find((a) => a.isBoss);
for (let i = 0; i < 240 && boss.state !== 'active'; i++) { if (i % 20 === 0) stand(L, 149, 16); await run(1); }
assert(boss.state === 'active', 'forest champion arena activates');
const thug = L.spawnEnemy('thug', 136 * TS + 8, 26 * TS);
thug.aggro = true;
await run(120);
assert(thug.alive && !solid(L, thug), `lower-path thug is not inside solid rock (x ${thug.x.toFixed(0)}, y ${thug.y.toFixed(0)})`);
assert(thug.x < boss.bounds.x, 'lower-path thug is not pulled into the arena');
let anyStuck = L.enemies.filter((e) => e.alive && !e.noGravity && solid(L, e));
assert(anyStuck.length === 0, 'no living enemy embedded in solid tiles (forest arena)');

// 2) Arenanın kendi düşmanları hâlâ görünmez duvarla içeride tutulur
const champ = boss.boss || L.enemies.find((e) => e.alive && e.type === 'champion');
assert(!!champ, 'champion present');
champ.x = boss.bounds.x - 40;
await run(2);
assert(champ.x >= boss.bounds.x, 'arena member is still clamped inside the invisible walls');
const p = L.player;
p.x = boss.bounds.x - 30;
await run(2);
assert(p.x >= boss.bounds.x, 'player is still clamped inside the arena');

// 3) Güvenlik: zemine gömülmüş düşman (her nedenle) en yakın boş yere çıkar
const t2 = L.spawnEnemy('thug', 152 * TS + 8, 16 * TS);
t2.y = 18 * TS;   // tamamen kayanın içinde
await run(3);
assert(t2.alive && !solid(L, t2), `embedded enemy is pushed out of solid tiles (y ${t2.y.toFixed(0)})`);
assert(t2.y + t2.h <= 16 * TS + 1, 'it ends up standing on the arena floor');

// 4) Tüm bölümlerde arena dalgaları boyunca gömülen düşman yok (kısa tarama)
const ids = ['village', 'castle', 'sewer', 'forest', 'train', 'factory', 'skytower', 'citadel',
  'desert', 'harbor', 'glacier', 'neoncity', 'volcano', 'biolab', 'station', 'omega'];
let bad = '';
for (const id of ids) {
  L = await load(id);
  L.player.invuln = 999;
  for (const a of L.arenas) {
    if (a.isBoss) continue;
    const tr = a.def && a.def.trigger;
    if (!tr) continue;
    L.player.x = tr.x + tr.w / 2; L.player.y = tr.y + tr.h - L.player.h - 1; L.player.vy = 0;
    await run(150);
  }
  for (const e of L.enemies) if (e.alive && !e.noGravity && solid(L, e)) bad += `${id}:${e.type}@${Math.round(e.x / TS)},${Math.round(e.y / TS)} `;
}
assert(bad === '', 'no enemy embedded in solid tiles after arena waves in 16 levels ' + bad);

// 5) Silah eldeki: ön el konumu her kareden hesaplanır (sabit nokta değil)
const url = (q) => new URL('file:///' + ROOT.replace(/\\/g, '/') + q).href;
const { playerHandOffset } = await import(url('/js/gfx/sprites/playerSprites.js'));
let handBad = '';
for (const c of ['rook', 'kira', 'titan', 'rook~night']) {
  for (const fr of ['idle0', 'idle1', 'run0', 'run1', 'run2', 'run3', 'jump', 'fall', 'land']) {
    const h = playerHandOffset(`${c}_${fr}`);
    if (!h || h.dx < -12 || h.dx > 12 || h.dy < -31 || h.dy > 0) handBad += `${c}_${fr} `;
  }
}
assert(handBad === '', 'front-hand offset exists and lies inside the sprite for every pose ' + handBad);
const runHands = ['run0', 'run1', 'run2', 'run3'].map((fr) => JSON.stringify(playerHandOffset(`rook_${fr}`)));
assert(new Set(runHands).size > 1, 'hand (and weapon) moves with the run animation');
assert(playerHandOffset('rook_flip3') === null, 'flip frames fall back (no pose)');
L = await load('forest');
L.player.giveMelee ? L.player.giveMelee('pipe') : null;
await run(20);
assert(!!L.player.melee, 'player holds a weapon');
await run(30);

assert(errors.length === 0, `zero runtime errors (${errors.length})`);
if (errors.length) console.log(errors.slice(0, 5));
console.log(fails ? `${fails} FAILED (test25)` : 'all passed (test25)');
process.exit(fails ? 1 : 0);
