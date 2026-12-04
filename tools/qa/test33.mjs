// GO isareti yonu QA: arena `go` alani (varsayilan sag), Bolum 2 muhafiz odasi yukari-sola,
// arena temizlenince HUD dogru yonde cizer, 'none' ve boss cizmez.
process.env.QS = '';
import { pathToFileURL } from 'node:url';
const H = await import('./harness.mjs');
const { boot, run, errors } = H;
const ROOT = process.argv[2];
let fail = 0;
const assert = (c, m) => {
  if (!c) { console.log('FAIL:', m); fail++; } else console.log('ok  ', m);
};
const game = await boot(ROOT);
await run(40);

const { Arena } = await import(pathToFileURL(ROOT + '/js/world/Arena.js').href);

// Sahte cizici: cagrilari ve renkli dikdortgenlerin agirlik merkezini toplar
function probe(arena) {
  const calls = { text: [], rects: [] };
  const r = {
    width: 384, height: 216,
    text: (...a) => calls.text.push(a),
    rect: (x, y, w, h, c) => calls.rects.push({ x, y, w, h, c }),
  };
  arena.goTimer = 3;
  arena.renderHud(r, 0);
  const gold = calls.rects.filter((q) => q.c !== calls.rects[0].c);
  const n = gold.length || 1;
  const cx = gold.reduce((s, q) => s + q.x + q.w / 2, 0) / n;
  const cy = gold.reduce((s, q) => s + q.y + q.h / 2, 0) / n;
  return { calls, cx, cy, rects: calls.rects.length };
}
const mk = (go) => new Arena({ id: 't', trigger: { x: 0, y: 0, w: 1, h: 1 }, bounds: { x: 0, y: 0, w: 1, h: 1 }, groundY: 0, waves: [[]], go });

assert(mk().go === 'right', 'default go = right');
assert(mk('bogus').go === 'right', 'invalid go falls back to right');
const right = probe(mk('right'));
const left = probe(mk('left'));
assert(right.calls.text.length === 1 && right.calls.text[0][0] === 'GO', 'right draws GO text');
assert(left.cx < right.cx, 'left arrow sits left of right arrow');
const upl = probe(mk('up-left'));
const upr = probe(mk('up-right'));
const up = probe(mk('up'));
assert(upl.cx < up.cx && up.cx < upr.cx, 'up-left < up < up-right horizontally');
assert(upl.calls.text.length === 1 && upl.rects > 0, 'up-left draws text + arrow');
assert(probe(mk('none')).calls.text.length === 0 && probe(mk('none')).rects === 0, "'none' draws nothing");
const bossA = new Arena({ id: 'b', boss: true, trigger: null, bounds: { x: 0, y: 0, w: 1, h: 1 }, groundY: 0, waves: [[]], go: 'left' });
bossA._clear({ camera: { unlock() {} } });
assert(bossA.goTimer === 0, 'boss arena shows no GO');
const noneA = mk('none');
noneA._clear({ camera: { unlock() {} } });
assert(noneA.goTimer === 0, "go 'none' never starts the timer");

// Gercek bolum: kale muhafiz odasi
game.scenes.set('level', { level: 'castle' });
await run(60);
const L = game.scenes.top;
const guard = L.arenas.find((a) => a.id === 'guardRoom');
assert(guard && guard.go === 'up-left', 'castle guardRoom go = up-left');
const p = L.player;
p.invuln = 999; p.hp = p.maxHp;
p.x = guard.trigger.x + 2; p.y = guard.trigger.y + 40; p.vx = 0; p.vy = 0;
for (let i = 0; i < 20 && guard.state === 'idle'; i++) await run(1);
assert(guard.state === 'active', 'guardRoom activates');
for (let i = 0; i < 60 * 40 && guard.state !== 'cleared'; i++) {
  p.invuln = 999; p.hp = p.maxHp;
  for (const e of L.enemies) if (e.alive) e.die(null);
  await run(1);
}
assert(guard.state === 'cleared' && guard.goTimer > 0, 'guardRoom cleared, GO timer running');
const live = probe(guard);
assert(live.calls.text.length === 1 && live.cx < 192 && live.cy < 108, 'cleared castle arena draws GO at the up-left');
// Sahne gercekten arenanin renderHud'unu cagirir
let hudCalled = 0;
const orig = guard.renderHud.bind(guard);
guard.renderHud = (...a) => { hudCalled++; return orig(...a); };
L._drawHud(game.renderer);
assert(hudCalled === 1, 'LevelScene._drawHud uses arena.renderHud');

// Cikis kapisina bitisik son arenalar GO gostermez (Bolum 1 koy ciksi vb.)
for (const [lvl, id] of [['village', 'villageArena'], ['sewer', 'sewerArena'], ['biolab', 'bio2'], ['desert', 'templeHall'], ['bonus1', 'vaultFinal'], ['bonus2', 'omegaSim']]) {
  game.scenes.set('level', { level: lvl });
  await run(30);
  const a = game.scenes.top.arenas.find((q) => q.id === id);
  assert(a && a.go === 'none', `${lvl} ${id} go = none`);
}

assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(fail === 0 ? 'ALL PASSED (test33)' : `${fail} FAILED (test33)`);
process.exit(fail === 0 ? 0 : 1);
