// Paket A QA: sewer / forest / train mechanics, champion, level select, crit upgrade.
process.env.QS = '?level=sewer';
const H = await import('./harness.mjs');
const { boot, run, tap, key, errors } = H;
const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;
const { CONFIG } = await import(new URL('file:///' + ROOT.replace(/\\/g, '/') + '/js/config.js').href);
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

// ---------- Train (acik yuk vagonu + vagon atlayisi) ----------
// F3: tren kovalamacali; atlayis testinde patlama cephesi devre disi
L.features.chase.state = 'done';
assert(L.level.beamZones.length === 0 && L.hazards.beams.length === 0, 'train: no tunnel-beam zones');
assert(L.features.crystalTotal === 3 && L.level.crystals.map((c) => c.index).join() === '0,1,2', 'train: exactly 3 crystals, indices 0,1,2');
{
  const lv = L.level;
  const solid = (tx, ty) => lv.get(tx, ty) !== 0;
  let gapEmpty = true;
  for (let tx = 59; tx <= 61; tx++) for (let ty = 0; ty < lv.rows; ty++) if (lv.get(tx, ty) !== 0) gapEmpty = false;
  assert(gapEmpty, 'train: 3-tile gap 59-61 is empty down to the bottom');
  assert(solid(55, 10) && !solid(55, 9) && solid(56, 9) && !solid(56, 8) && solid(57, 8) && solid(58, 8) && !solid(57, 7) && solid(52, 11) && !solid(52, 10),
    'train: car A stairs (rows 10 / 9 / 8 stack), open top');
  assert(solid(62, 9) && lv.arenas.some((a) => a.id === 'wagonAmbush'), 'train: car B roof + ambush defined');
}
const CRY = L.features.crystals[1];
const onB = () => p.onGround && p.x > 62 * TS - 8 && p.y < 9 * TS;
const reset = async (x, y) => {
  key('KeyD', 'keyup'); key('Space', 'keyup');
  p.x = x; p.y = y; p.vx = 0; p.vy = 0; p.invuln = 99; p.hp = p.maxHp; p.facing = 1;
  CRY.got = false;
  for (const a of L.arenas) if (a.id === 'wagonAmbush') { a.state = 'idle'; a.waveIndex = -1; a.queue = []; a.members = []; }
  await run(25);
};
// Vagon A merdivenleri: kosarak + zipla ile yigin tepesine cik
await reset(53 * TS, 11 * TS - p.h - 0.01);
let topped = false;
for (let att = 0; att < 14 && !topped; att++) {
  // kisa sicrama: zipla, havada yonu birak (basamak basamak cik)
  key('KeyD'); key('Space');
  for (let f = 0; f < 90; f++) {
    await run(1);
    if (f === 3) key('KeyD', 'keyup');
    if (f === 14) key('Space', 'keyup');
    if (f > 4 && p.onGround) break;
  }
  key('Space', 'keyup'); key('KeyD', 'keyup');
  await run(8);
  if (p.onGround && p.x > 57 * TS && p.y < 9 * TS) topped = true;
}
assert(topped, 'train: player climbs car A stairs to the crate stack top (x ' + Math.round(p.x) + ', y ' + Math.round(p.y) + ')');
// Boslugu zipla (tek zıplama, kosarak): vagon B'ye ini, kristal ALINMAZ, haydut pusu tetiklenir
for (const ch of ['rook', 'titan', 'kira']) {
  p.charDef = CONFIG.CHARACTERS[ch]; p.characterId = ch;
  await reset(57 * TS + 1, 8 * TS - p.h - 0.01);
  key('KeyD'); await run(4); key('Space');
  let lastY = 0;
  for (let i = 0; i < 70; i++) { await run(1); if (i === 40) key('Space', 'keyup'); if (i > 6 && p.onGround) break; }
  key('Space', 'keyup'); key('KeyD', 'keyup');
  assert(onB(), 'train: ' + ch + ' single jump clears the 3-tile gap onto car B (x ' + Math.round(p.x) + ', y ' + Math.round(p.y) + ')');
  assert(!CRY.got, 'train: ' + ch + ' single jump does NOT collect crystal 2');
  await run(30);
  const amb = L.arenas.find((a) => a.id === 'wagonAmbush');
  assert(amb.state !== 'idle', 'train: ' + ch + ' landing on car B triggers the thug ambush');
  const th = amb.members.filter((m) => m.alive !== false);
  assert(th.length <= 1, 'train: ambush spawns a single enemy');
  for (const m of amb.members) {
    const tl = Math.floor(m.x / TS), tr = Math.floor((m.x + m.w - 1) / TS);
    let inside = false;
    for (let tx = tl; tx <= tr; tx++) for (let ty = Math.floor(m.y / TS); ty <= Math.floor((m.y + m.h - 1) / TS); ty++) if (L.level.get(tx, ty) !== 0) inside = true;
    assert(!inside, 'train: ambush enemy not spawned inside solid tiles');
  }
  for (const e of L.enemies) { e.alive = false; e.removed = true; }
  L.enemies.length = 0;
}
// Cift zıplama: yigin tepesinden zipla, tepe noktasinda ikinci zipla → kristal 2 alinir, vagon B'ye ini
for (const ch of ['rook', 'titan', 'kira']) {
  p.charDef = CONFIG.CHARACTERS[ch]; p.characterId = ch;
  await reset(57 * TS + 1, 8 * TS - p.h - 0.01);
  key('KeyD'); await run(4); key('Space');
  for (let i = 0; i < 80; i++) {
    await run(1);
    if (i === 17) key('Space', 'keyup');
    if (i === 18) key('Space');
    if (i === 24) key('Space', 'keyup');
    if (i > 26 && p.onGround) break;
  }
  key('Space', 'keyup'); key('KeyD', 'keyup');
  assert(CRY.got, 'train: ' + ch + ' double jump from stack top collects crystal 2');
  assert(onB(), 'train: ' + ch + ' double jump still lands on car B (x ' + Math.round(p.x) + ')');
}
for (const e of L.enemies) { e.alive = false; e.removed = true; }
L.enemies.length = 0;
for (const a of L.arenas) if (a.id === 'wagonAmbush') a.state = 'cleared';
p.charDef = CONFIG.CHARACTERS.rook; p.characterId = 'rook';
assert(errors.length === 0, 'no errors in train');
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
