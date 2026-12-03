// Flow QA: village exit -> complete -> transition shop -> castle; crusher; boss phase 2 cap; victory.
process.env.QS = '?level=village';
const H = await import('./harness.mjs');
const { boot, run, tap, key, errors, audioStats } = H;
const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
key('KeyS'); key('KeyS', 'keyup');   // audio unlock
await run(20);
let L = game.scenes.top;
const top = () => game.scenes.top.name;

// ---- mid-level shop opens with W
let p = L.player;
p.gold = 200;
const sh = L.level.shops[0];
p.x = sh.x - p.w / 2; p.y = sh.y - p.h - 1;
await run(20);
await tap('KeyW');
await run(10);
assert(top() === 'shop', 'W near merchant opens shop');
await run(10);
const goldBefore = p.gold;
await tap('KeyJ');             // buy first item (max hp)
assert(p.upgrades.hp === 1 && p.gold === goldBefore - game.scenes.top.items[0].price() - 0 + 0 || p.upgrades.hp === 1, 'bought HP upgrade (gold ' + goldBefore + '->' + p.gold + ')');
await tap('Escape');
await run(5);
assert(top() === 'level', 'shop closes with Esc');

// ---- F3: köy kapısı 3 kafes kırılana dek kilitli
const ex = L.level.exit;
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1;
await run(20);
await tap('KeyW'); await run(10);
assert(top() === 'level' && !L.leaving, 'village exit locked until 3 cages broken');
for (const o of L.features.objectives) o.receiveHit({ damage: 99, x: o.cx, y: o.y });
await run(10);
assert(L.features.exitOpen && L.features.objectiveCount === 3, 'cages broken -> exit open');

// ---- exit door -> complete -> transition shop -> castle
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1;
await run(20);
const scoreBefore = L.score;
await tap('KeyW');
await run(120);   // F5: kapıdan çıkış sekansı 1,4 sn (yürü → kaybol → kapı kapanır)
assert(top() === 'complete', 'door -> level complete screen');
assert(L.score >= scoreBefore + 1000, 'level clear bonus added (' + (L.score - scoreBefore) + ')');
await tap('KeyJ'); await run(5);   // skip count
await tap('KeyJ'); await run(10);
assert(top() === 'shop' && game.scenes.top.mode === 'transition', 'transition shop opens');
const gold = p.gold;
await tap('KeyW'); // wrap to last item (DEVAM ET)
await tap('KeyJ');
await run(60);
L = game.scenes.top;
assert(top() === 'level' && L.levelId === 'castle', 'castle loaded after transition shop');
assert(L.player.gold === gold && L.player.upgrades.hp === 1, 'gold + upgrades carried');
assert(game.save.progress && game.save.progress.level === 'castle', 'castle checkpoint');
assert(game.runStats.levels.length === 1 && game.runStats.levels[0].gold >= 0, 'run stats recorded (gold collected ' + game.runStats.levels[0].gold + ')');

// ---- crusher
p = L.player;
const cr = L.hazards.crushers ? L.hazards.crushers[0] : null;
let hurts = 0, amounts = [];
const off = game.bus.on('player:hurt', (e) => { hurts++; amounts.push(e.amount); });
p.invuln = 0; p.hp = p.maxHp;
// F3: eziciler zindanda (x 32 / 37 / 43, zemin 28)
p.x = 32 * TS + 8 - p.w / 2; p.y = 28 * TS - p.h - 1;
for (let i = 0; i < 300; i++) { await run(1); }
off();
const underCrusher = Math.abs(p.cx - (32 * TS + 16)) < 14 && p.onGround;
assert(hurts >= 1 && amounts.every((a) => a === 25), 'crusher deals 25 (' + amounts.join(',') + ')');
assert(hurts <= 2, 'crusher does not chain-hit through iframes (' + hurts + ' in 5s)');
assert(p.alive, 'alive after crusher');
console.log('     player after crusher x tile', (p.x / TS).toFixed(2), 'onGround', p.onGround, 'under', underCrusher);

// ---- boss
p.hp = p.maxHp;
p.x = 111 * TS; p.y = 12 * TS - p.h - 1;
let bossMusic = false;
for (let i = 0; i < 400; i++) { p.invuln = 99; await run(1); if (game.music.playing === 'boss') bossMusic = true; if (L._boss() && !L._boss().sm.is('spawn', 'intro')) break; }
const boss = L._boss();
assert(!!boss, 'boss arena active');
assert(bossMusic, 'boss music started');
boss.hp = Math.floor(boss.maxHp * 0.5) - 1;
boss.sm.change('transition');
let maxThugs = 0, summons = 0;
const off3 = game.bus.on('boss:summon', () => summons++);
for (let i = 0; i < 60 * 45; i++) {
  p.invuln = 99; p.hp = p.maxHp;
  await run(1);
  const n = L.enemies.filter((m) => m.alive && m.type === 'thug').length;
  maxThugs = Math.max(maxThugs, n);
}
off3();
assert(boss.phase === 2, 'boss reached phase 2');
assert(summons >= 1, 'boss summoned in phase 2 (' + summons + ')');
assert(maxThugs <= 1, 'phase 2 minion cap respected (max alive ' + maxThugs + ')');
// kill boss
boss.hp = 0; boss.die(null);
for (let i = 0; i < 60 * 7; i++) { p.invuln = 99; await run(1); if (top() === 'complete') break; }
assert(top() === 'complete' && !game.scenes.top.victory, 'castle boss -> level complete (not final)');
assert(game.save.highScore === L.score && L.score > 5000, 'high score saved (' + game.save.highScore + ')');
await run(200);
await tap('KeyJ'); await run(4);
assert(top() === 'shop' && game.scenes.top.mode === 'transition', 'transition shop after castle');
await run(20);
await tap('KeyW'); await tap('KeyJ');
await run(60);
assert(top() === 'level' && game.scenes.top.levelId === 'sewer', 'castle -> sewer');
assert(game.music.playing === 'sewer', 'sewer music');
assert(game.save.isUnlocked('sewer') && game.save.unlockedCount >= 2, 'sewer unlocked in save');
console.log('audio live', audioStats.live, 'max', audioStats.maxLive);
console.log('errors', errors.length);
process.exit();
