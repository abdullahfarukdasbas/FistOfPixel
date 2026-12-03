// F5 düzeltmeleri QA: Gökyüzü Kulesi iskelelerinden sahanlığa GERÇEK tuşlarla tırmanış, bölüm sonunda kapıdan
// çıkış (kahraman kaybolur, kapı kapanır), tabelaların dükkân tezgâhıyla çakışmaması, köy evlerinin çizimi.
process.env.QS = '?level=skytower';
const H = await import('./harness.mjs');
const { boot, run, key, errors } = H;
const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
await run(20);
const url = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const { PixelFont } = await import(url('/js/ui/PixelFont.js'));
const { PLAYABLE_IDS } = await import(url('/js/world/LevelList.js'));
const { Level } = await import(url('/js/world/Level.js'));
const load = async (id) => { game.scenes.set('level', { level: id }); await run(30); return game.scenes.top; };
const stand = (L, tx, row) => { const p = L.player; p.x = tx * TS + 8 - p.w / 2; p.y = row * TS - p.h - 0.5; p.vx = 0; p.vy = 0; };

/** Basamaktan gerçek tuşlarla zıpla (yön tuşu basılı, tepe noktasında çift zıplama), yere inince dur. */
async function hop(L, dirKey, holdFrames = 40) {
  const p = L.player;
  key('Space'); await run(12); key('Space', 'keyup');
  await run(4);
  key('Space'); key(dirKey);
  for (let i = 0; i < holdFrames; i++) await run(1);
  key('Space', 'keyup');
  key(dirKey, 'keyup');
  for (let i = 0; i < 60 && !p.onGround; i++) await run(1);
  await run(4);
}

// ---------- 1) Kule: iskelelerin sonundan sahanlığa tırmanılabilir ----------
let L = await load('skytower');
L.player.invuln = 999;
for (const a of L.arenas) a.state = 'cleared';
L.hazards.winds = [];   // rüzgârsız: yalnız geometri sınanır
const p = L.player;
stand(L, 21, 55); await run(10);
await hop(L, 'KeyA', 14);
assert(p.onGround && Math.round(p.bottom / TS) === 52, 'scaffold 20,55 -> 15,52 reachable (row ' + (p.bottom / TS).toFixed(1) + ', x ' + (p.cx / TS).toFixed(1) + ')');
stand(L, 15, 52); await run(5);              // basamağın sol ucundan
await hop(L, 'KeyA', 12);
assert(p.onGround && Math.round(p.bottom / TS) === 49, 'scaffold 15,52 -> 10,49 reachable (row ' + (p.bottom / TS).toFixed(1) + ', x ' + (p.cx / TS).toFixed(1) + ')');
stand(L, 14, 49); await run(5);              // basamağın sağ ucundan sahanlığa
await hop(L, 'KeyD', 16);
assert(p.onGround && Math.round(p.bottom / TS) <= 46, 'last scaffold -> lift landing (row 46) reachable (row ' + (p.bottom / TS).toFixed(1) + ', x ' + (p.cx / TS).toFixed(1) + ')');
// Zirve: kule tepesi (satır 12) → 44-47,9 → 40-42,6 → bayrak tepesi 40-42,3
stand(L, 45, 12); await run(5);
await hop(L, 'KeyA', 2);
const r9 = Math.round(p.bottom / TS);
stand(L, 44, 9); await run(5);
await hop(L, 'KeyA', 8);
const r6 = Math.round(p.bottom / TS);
stand(L, 41, 6); await run(5);
await hop(L, 'KeyA', 1);
const r3 = Math.round(p.bottom / TS);
assert(r9 === 9 && r6 === 6 && r3 === 3, 'summit flag platforms climbable (rows ' + [r9, r6, r3].join(' -> ') + ')');

// Asansör kaçırılırsa geri iner (kullanıcı: "bir kez kaçırdın mı altta kalıyorsun")
L = await load('skytower');
L.player.invuln = 999;
const lift = L.features.lifts[0];
const liftBottom = lift.def.yBottom;
stand(L, 8, 46); await run(10);
assert(lift.state === 'move', 'lift starts when boarded');
// Yolculukta düş: oyuncu sahanlığa bırakılır, asansör yukarıda kalmamalı
stand(L, 20, 46); await run(5);
let returns = 0;
const orr = game.bus.on('lift:return', () => returns++);
for (let i = 0; i < 60 * 12 && lift.state !== 'idle'; i++) { L.player.invuln = 999; stand(L, 20, 46); await run(1); }
assert(returns === 1 && lift.state === 'idle' && lift.y === liftBottom, 'player fell off mid-ride -> lift comes back down and waits');
// Durakları temizle, tepeye çıkar, sonra oyuncu aşağıda kalırsa yine iner
for (const a of L.arenas) if (a.id.startsWith('towerLift')) a.state = 'cleared';
for (const e of L.enemies) if (e.alive) e.die(null);
stand(L, 8, 46);
for (let i = 0; i < 60 * 30 && lift.state !== 'done'; i++) { L.player.invuln = 999; await run(1); }
assert(lift.state === 'done' && lift.y === lift.def.yTop, 'second ride skips cleared stops and reaches the top');
stand(L, 20, 46);
for (let i = 0; i < 60 * 12 && lift.state !== 'idle'; i++) { L.player.invuln = 999; stand(L, 20, 46); await run(1); }
orr();
assert(returns === 2 && lift.state === 'idle' && lift.y === liftBottom, 'left behind below the top -> lift returns to the landing');
// Oyuncu tepedeyken asansör aşağı inmez
stand(L, 8, 46);
for (let i = 0; i < 60 * 30 && lift.state !== 'done'; i++) { L.player.invuln = 999; await run(1); }
stand(L, 20, 12);
await run(60 * 3);
assert(lift.state === 'done', 'lift stays at the top while the player is up there');

const { T, isSolid } = await import(url('/js/world/Tiles.js'));
const lev = Level.load('skytower');
const blocked = [];
for (let row = 47; row < 76; row++) {
  for (let x = 0; x < 36; x++) {
    if (lev.get(x, row) !== T.ONEWAY) continue;
    // Basamağın üstünde 3 satır boşluk olmalı (kafa payı + zıplama)
    if ([1, 2, 3].some((d) => isSolid(lev.get(x, row - d)))) blocked.push(`${x},${row}`);
  }
}
assert(blocked.length === 0, 'no scaffold step sits under a solid slab (' + blocked.join(' ') + ')');

// ---------- 2) Bölüm sonu: kahraman kapıdan girer, kapı kapanır ----------
L = await load('village');
for (const o of L.features.objectives) for (let i = 0; i < 6 && !o.done; i++) o.receiveHit({ damage: 9, x: 0, y: 0 });
for (const a of L.arenas) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
await run(5);
const ex = L.level.exit;
L.player.x = ex.x + ex.w / 2 - L.player.w / 2; L.player.y = ex.y + ex.h - L.player.h - 1; L.player.vx = 0; L.player.vy = 0;
await run(20);
let closes = 0;
const oc = game.bus.on('door:close', () => closes++);
key('KeyW'); await run(3); key('KeyW', 'keyup');
await run(20);
assert(L.leaving && L.doorOpen && !L.exitHidden, 'exit: door opens, hero walks in');
await run(40);
assert(L.exitHidden && !L.doorOpen && closes === 1, 'hero disappears inside and the door closes behind him');
await run(60);
oc();
assert(game.scenes.top.name === 'complete' && L.exitHidden && !L.doorOpen, 'Level Complete over a closed door (hero not standing in the doorway)');

// ---------- 3) Tabelalar dükkân tezgâhına binmiyor ----------
const clashes = [];
for (const id of PLAYABLE_IDS) {
  const lv = Level.load(id);
  for (const s of lv.signs) {
    const w = PixelFont.measure(s.text).w;
    for (const sh of lv.shops) {
      if (s.x - w / 2 < sh.x + 28 && s.x + w / 2 > sh.x - 28 && s.y < sh.y && s.y + 8 > sh.y - 58) clashes.push(`${id}:${s.text}`);
    }
  }
}
assert(clashes.length === 0, 'no sign overlaps a shop stall (' + clashes.join(' | ') + ')');

// ---------- 4) Köy evleri betikle çiziliyor ----------
L = await load('village');
assert(typeof L.script.renderBack === 'function', 'village draws house facades over the stone blocks');

// ---------- 5) Eşya mıknatısı: oyuncunun etrafında daire çizmez ----------
L = await load('village');
for (const a of L.arenas) a.state = 'cleared';
L.player.invuln = 99;
const pl = L.player;
pl.x = 5 * TS; pl.y = 12 * TS - pl.h - 0.5; pl.vx = 0; pl.vy = 0;
await run(5);
const coin = L.pickups.spawn('coin', pl.cx - 40, pl.cy - 6, 0);
coin.vx = 0; coin.vy = -260;                   // yandan, dik yukarı fırlayan altın (eskiden yörüngeye giriyordu)
let gotCoin = false, frames = 0, prevD = Infinity, grewWhileMagnet = 0;
const ocoin = game.bus.on('pickup:collect', (e) => { if (e.type === 'coin') gotCoin = true; });
for (; frames < 120 && !gotCoin; frames++) {
  await run(1);
  if (!gotCoin && coin.magnet) {
    const d = Math.hypot(pl.cx - (coin.x + coin.w / 2), pl.cy - (coin.y + coin.h / 2));
    if (d > prevD + 0.5) grewWhileMagnet++;
    prevD = d;
  }
}
ocoin();
assert(gotCoin && grewWhileMagnet === 0 && frames < 70, 'magnet pulls a coin straight in (' + frames + ' frames, never circles)');
pl.hp = pl.maxHp;
const apple = L.pickups.spawn('apple', pl.cx + 30, pl.cy, 0);
apple.vx = 0; apple.vy = 0;
let gotApple = false;
const oap = game.bus.on('pickup:collect', (e) => { if (e.type === 'apple') gotApple = true; });
await run(90);
assert(!gotApple && !apple.magnet && apple.onGround, 'full health: food stays on the ground instead of orbiting the hero');
pl.hp = pl.maxHp - 30;
await run(60);
oap();
assert(gotApple, 'after taking damage the food is pulled in and eaten');

console.log('errors', errors.length, errors.slice(0, 3));
assert(errors.length === 0, 'zero runtime errors across F5 fixes');
process.exit();
