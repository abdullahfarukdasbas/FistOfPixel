// Paket A QA: sewer / forest / train mechanics, champion, level select, crit upgrade.
process.env.QS = '?level=sewer';
const H = await import('./harness.mjs');
const { boot, run, tap, key, errors } = H;
const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
key('KeyS'); key('KeyS', 'keyup');
await run(30);
const top = () => game.scenes.top.name;
let L = game.scenes.top;
let p = L.player;

// ---------- Sewer ----------
assert(L.levelId === 'sewer' && game.music.playing === 'sewer', 'sewer loads with music');
assert(game.save.isUnlocked('sewer'), 'sewer unlocked on entry');
// Acid: drop into pool 1 (16-25)
p.invuln = 0; p.hp = p.maxHp;
let acidHits = 0;
const offA = game.bus.on('player:acid', () => acidHits++);
p.x = 20 * TS; p.y = 12 * TS; p.vx = 0; p.vy = 0;
let minY = Infinity;
for (let i = 0; i < 40; i++) { await run(1); minY = Math.min(minY, p.y); }
offA();
assert(acidHits === 1 && p.hp === p.maxHp - 12, 'acid: one hit, 12 dmg (hits ' + acidHits + ', hp ' + p.hp + ')');
assert(minY < 12 * TS - 20, 'acid bounces player upward (minY tile ' + (minY / TS).toFixed(2) + ')');
// Yeniden tasarlanan kanalizasyon (F2): 3 katlı iniş — her katın zemininde dolaş
const checkpoints = [[10, 12], [40, 12], [57, 12], [70, 28], [100, 28], [30, 28], [28, 44], [60, 44], [84, 44], [112, 44]];
for (const [cx, row] of checkpoints) {
  p.x = cx * TS; p.y = row * TS - p.h - 4; p.vx = 0; p.vy = 0; p.invuln = 99;
  await run(40);
}
assert(errors.length === 0, 'sewer traversal no errors');
// Gizli oda yerine: 2 esir hücresi hedefi + 3 Piksel Kristali
assert(L.features.objectiveTotal === 2 && L.features.crystalTotal === 3 && L.level.exitLocked,
  'redesigned sewer: 2 prisoner cells (exit locked) + 3 crystals');
// Shop: crit upgrade row
p.gold = 500;
const sh = L.level.shops[0];
p.x = sh.x - p.w / 2; p.y = sh.y - p.h - 1;
await run(20);
await tap('KeyW'); await run(10);
assert(top() === 'shop', 'sewer shop opens');
const shop = game.scenes.top;
const critIdx = shop.items.findIndex((it) => it.id === 'crit');
assert(critIdx === 3 && shop.items.length === 10, 'crit upgrade in shop (index ' + critIdx + ', items ' + shop.items.length + ')');
for (let i = 0; i < critIdx; i++) await tap('KeyS');
const c0 = p.critChance;
await tap('KeyJ'); await tap('KeyJ');
assert(p.upgrades.crit === 2 && Math.abs(p.critChance - (c0 + 0.16)) < 1e-9, 'crit +8% per level (' + p.critChance.toFixed(2) + ')');
assert(shop.items[0].max() === 8 && shop.items[1].max() === 8 && shop.items[2].max() === 8 && shop.items[3].max() === 8, 'upgrade caps 8/8/8/8');
await tap('Escape'); await run(5);

// crit actually applied in combat (statistical): many hits on a dummy-like thug
{
  const { CombatSystem } = await import(new URL('file:///' + ROOT.replace(/\\/g, '/') + '/js/combat/CombatSystem.js').href);
  const cs = new CombatSystem();
  p.upgrades.crit = 5;
  let crits = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    const hit = cs._buildHit({ owner: p, team: 'player', def: { damage: 10, knockX: 0, knockY: 0 }, isProjectile: false }, { team: 'enemy', x: 0, w: 10 }, { x: 0, y: 0, w: 1, h: 1 });
    if (hit.crit) crits++;
  }
  const rate = crits / N;
  assert(Math.abs(rate - 0.5) < 0.04, 'crit rate with 5 levels ≈ 50% (' + (rate * 100).toFixed(1) + '%)');
  p.upgrades.crit = 2;
}

// ---------- Forest (crumble bridge + champion) ----------
game.gotoLevel('forest', { ...p.exportProgress(), score: L.score });
await run(50);
L = game.scenes.top; p = L.player;
assert(L.levelId === 'forest' && game.music.playing === 'forest', 'forest loads with music');
const br = L.level.platforms.find((q) => q.constructor.name === 'CrumblePlatform');
p.x = br.x + 10; p.y = br.y - p.h - 2; p.vx = 0; p.vy = 0; p.invuln = 99;
await run(5);
assert(br.state === 'shake', 'bridge starts shaking when stepped on: ' + br.state);
await run(25);
assert(br.state === 'shake', 'still shaking before 0.5s');
await run(10);
assert(br.state === 'fall' && !br.solid, 'bridge falls after 0.5s');
await run(20);
assert(!p.onGround || p.y > br.homeY, 'player falls with bridge');
p.x = 3 * TS; p.y = 12 * TS - p.h - 1; p.vx = 0; p.vy = 0;
await run(200);
assert(br.state === 'solid' && br.y === br.homeY, 'bridge respawns after 3s');
// Champion
p.x = 148 * TS; p.y = 12 * TS - p.h - 1; p.invuln = 99;
let bossMusic = false;
for (let i = 0; i < 200; i++) { p.invuln = 99; await run(1); if (game.music.playing === 'boss') bossMusic = true; }
const champ = L._boss();
assert(champ && champ.type === 'champion', 'champion boss active with HUD bar');
assert(bossMusic, 'boss music for champion');
// front jab blocked
let blocks = 0;
const offB = game.bus.on('combat:block', (h) => { if (h.target === champ) blocks++; });
champ.x = p.x + p.w + 2; champ.facing = -1; champ.sm.change('stalk'); p.facing = 1;
key('KeyJ'); await run(2); key('KeyJ', 'keyup'); await run(8);
offB();
assert(blocks >= 1, 'champion blocks front jab');
champ.hp = Math.floor(champ.maxHp * 0.5) + 1;
champ.receiveHit({ damage: 5, knockX: 0, knockY: 0, dir: 1, stun: 0.1, fromBehind: true, breaksGuard: false, launcher: false, heavy: false, source: {} });
assert(champ.phase === 2, 'champion enrages at 50%');
let shocks = 0; const seen = new Set();
for (let i = 0; i < 60 * 20 && shocks === 0; i++) {
  p.invuln = 99; p.x = champ.cx - 130; p.y = 12 * TS - p.h - 1;
  await run(1);
  seen.add(champ.sm.current);
  shocks = L.projectiles.sources.filter((s) => s.def && s.def.name === 'shock').length;
}
assert(shocks > 0, 'phase 2 charge ends with shockwaves');
console.log('   champ states', [...seen].join(','), 'dist', Math.round(champ.cx - p.cx), 'cd', champ.cooldown.toFixed(2), 'token', champ.hasToken);
champ.hp = 1;
champ.receiveHit({ damage: 50, knockX: 10, knockY: 0, dir: 1, stun: 0.1, fromBehind: true, breaksGuard: false, launcher: false, heavy: false, source: {} });
for (let i = 0; i < 60 * 6 && top() !== 'complete'; i++) { p.invuln = 99; await run(1); }
assert(top() === 'complete' && !game.scenes.top.victory, 'champion defeat -> level complete');
await run(220);
await tap('KeyJ'); await run(4);
assert(top() === 'shop', 'transition shop');
await run(20);
await tap('KeyW'); await tap('KeyJ'); await run(60);
console.log('   after shop top', top(), game.scenes.stack.map(s=>s.name).join('>'), game.scenes.transitioning);
L = game.scenes.top; p = L.player;
assert(L.levelId === 'train' && game.music.playing === 'train', 'forest -> train');

// ---------- Train (beam + crouch) ----------
// F3: tren kovalamacalı; kiriş testinde patlama cephesi devre dışı
L.features.chase.state = 'done';
const BX = 57;
p.x = BX * TS; p.y = 9 * TS - p.h - 1; p.vx = 0; p.vy = 0; p.invuln = 0; p.hp = p.maxHp;
let beamHits = 0, warns = 0;
const o1 = game.bus.on('player:beam', () => beamHits++);
const o2 = game.bus.on('beam:warn', () => warns++);
for (let i = 0; i < 60 * 6; i++) await run(1);
assert(warns >= 1, 'EGIL warning shown in beam zone');
assert(beamHits >= 1, 'standing player gets hit by beam (' + beamHits + ')');
// crouch: hold S
p.invuln = 0; p.hp = p.maxHp; beamHits = 0;
p.x = BX * TS; p.y = 9 * TS - p.h - 1; p.vx = 0;
key('KeyS');
let crouchSeen = false;
for (let i = 0; i < 60 * 9; i++) { await run(1); if (p.crouching) crouchSeen = true; p.x = BX * TS; }
key('KeyS', 'keyup');
o1(); o2();
assert(crouchSeen, 'S enters crouch on ground');
assert(beamHits === 0, 'crouching player is not hit by beams');
assert(L.hazards.beams.length >= 0 && errors.length === 0, 'no errors in train');
// train traversal
for (const cx of [5, 22, 40, 57, 78, 88]) { p.x = cx * TS; p.y = 2 * TS; p.vx = 0; p.vy = 0; p.invuln = 99; await run(40); }
assert(errors.length === 0, 'train traversal ok');
// F3: kapı fren kolu çekilene dek kilitli
assert(!L.features.exitOpen && L.level.objectiveLabel === 'FREN', 'train exit locked until brake');
L.features.objectives[0].receiveHit({ damage: 5, x: 0, y: 0 });
await run(5);
assert(L.features.exitOpen, 'brake lever pulled -> exit open');
// End of train: exit -> level complete -> transition shop -> factory (Paket B)
for (const a of L.arenas) a.state = 'cleared';
L.camera.unlock();
const ex = L.level.exit;
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1; p.vx = 0; p.vy = 0;
await run(20);
console.log('   exit dbg', JSON.stringify({x:p.x,y:p.y,og:p.onGround,st:p.sm.current,alive:p.alive,near:L.nearExit,leaving:L.leaving, arena: L._activeArena() && L._activeArena().id, ex}));
await tap('KeyW'); await run(90);
console.log('   after exit', game.scenes.stack.map(s=>s.name).join('>'), L.leaving, L.leaveTimer, game.scenes.top.victory);
assert(top() === 'complete' && !game.scenes.top.victory, 'train exit -> level complete (not final)');
await run(300); await tap('KeyJ'); await run(10);
assert(top() === 'shop', 'transition shop after train');
await run(20); await tap('KeyK'); await run(60);
assert(top() === 'level' && game.scenes.top.levelId === 'factory', 'train -> factory');

// ---------- Level select ----------
game.toMenu(); await run(60);
assert(top() === 'menu', 'back to menu');
const menu = game.scenes.top;
const selIdx = menu.items.findIndex((i) => i.id === 'select');
assert(selIdx >= 0, 'BOLUM SEC visible (' + menu.items.map((i) => i.id).join(',') + ')');
menu.index = selIdx;
await tap('Enter'); await run(10);
assert(top() === 'levelselect', 'level select opens');
const ls = game.scenes.top;
ls.index = 3; // forest
await tap('Enter'); await run(60);
assert(top() === 'level' && game.scenes.top.levelId === 'forest', 'level select starts forest');
assert(game.scenes.top.player.upgrades.crit >= 2, 'level select keeps unlocked carry upgrades');
assert(game.scenes.top.score === 0, 'level select starts with score 0');
console.log('errors', errors.length);
process.exit();
