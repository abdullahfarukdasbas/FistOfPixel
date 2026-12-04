// Paket B QA: yürüyen bant, zamanlı lazer, zıplama pedi, rüzgar, duraklatma,
// Bölüm 6–8 gezintisi, gizli alanlar, Siber İmparator (3 faz) ve Kampanya Tamamlandı ekranı.
process.env.QS = '?level=factory';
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
const stand = (tx, row) => { p.x = tx * TS + 8 - p.w / 2; p.y = row * TS - p.h - 0.5; p.vx = 0; p.vy = 0; };

// ---------- Bölüm 6: Demir Fabrika ----------
assert(L.levelId === 'factory' && game.music.playing === 'factory', 'factory loads with music');
assert(L.level.theme === 'factory' && game.save.isUnlocked('factory'), 'factory theme + unlocked');

// F3: fabrika merkez + 4 kanat. Batı alt kanat: hızlı taşıyan bant (34-45, dir -1) oyuncuyu sola taşır
p.invuln = 99;
stand(41, 24);
await run(2);
const bx0 = p.x;
await run(60);
assert(p.x < bx0 - 25 && p.x > bx0 - 75, 'conveyor carries idle player left (' + (p.x - bx0).toFixed(1) + ' px/s)');
// Bant düşmanı da taşır (18-29, dir +1)
const th = L.spawnEnemy('thug', 21 * TS, 24 * TS, {});
th.aggro = false; th.cooldown = 99;
await run(30);
const tx0 = th.x;
p.x = 74 * TS;   // oyuncu uzakta: düşman sakin
th.aggro = false;
await run(30);
assert(th.x > tx0 + 10, 'conveyor carries enemies too (' + (th.x - tx0).toFixed(1) + ')');
th.die(null);
await run(60);

// Lav (ACID tile, lav görünümü) — batı alt kanat çukuru 46-49
p.invuln = 0; p.hp = p.maxHp;
let lavaHits = 0;
const offL = game.bus.on('player:acid', () => lavaHits++);
p.x = 47 * TS + 4; p.y = 24 * TS; p.vx = 0; p.vy = 0;
await run(40);
offL();
assert(lavaHits === 1 && p.hp === p.maxHp - 12, 'lava pit: one hit, 12 dmg (' + lavaHits + ', ' + p.hp + ')');

// Zamanlı lazer: uyarı → ateş; yalnızca ateşte hasar (batı üst kanat, ilk lazer x 56)
p.invuln = 99;
stand(56, 12);
let warn = 0, fire = 0, laserHits = 0, hitInWarn = 0;
const o1 = game.bus.on('laser:warn', () => warn++);
const o2 = game.bus.on('laser:fire', () => fire++);
const o3 = game.bus.on('player:laser', () => { laserHits++; if (L.hazards.lasers[0].state !== 'on') hitInWarn++; });
for (let i = 0; i < 60 * 5; i++) { p.invuln = 0; p.hp = p.maxHp; stand(56, 12); await run(1); p.invuln = 0; }
o1(); o2(); o3();
assert(warn >= 1 && fire >= 1, 'laser warns then fires (' + warn + '/' + fire + ')');
assert(laserHits >= 1 && hitInWarn === 0, 'laser hurts only while firing (' + laserHits + ' hits)');

// Duraklatma: tuzak zamanı ilerlemez
p.invuln = 99; p.hp = p.maxHp;
await tap('Escape'); await run(3);
assert(top() === 'pause', 'pause opens during hazards');
const ht = L.hazards.time;
const lstate = L.hazards.lasers.map((l) => l.state).join();
await run(120);
assert(L.hazards.time === ht && L.hazards.lasers.map((l) => l.state).join() === lstate, 'hazards frozen while paused');
await tap('Escape'); await run(10);
assert(top() === 'level', 'resume from pause');

// F3: vinç kirişindeki kristal (merkez)
p.invuln = 99;
const cr0 = L.features.crystalCount;
stand(77, 6);
await run(10);
assert(L.features.crystalCount === cr0 + 1, 'factory crane-beam crystal collected');

// Gezinti (iki kat, dört kanat)
for (const [cx, cy] of [[10, 22], [40, 22], [74, 22], [100, 22], [130, 22], [10, 10], [40, 10], [100, 10], [140, 10]]) {
  p.x = cx * TS; p.y = cy * TS; p.vx = 0; p.vy = 0; p.invuln = 99; await run(40);
}
for (const a of L.arenas) { a.state = 'cleared'; }
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
await run(60);
assert(errors.length === 0, 'factory traversal no errors');

// F3 hub: 4 jeneratör patlayınca çıkış açılır; her jeneratörde fabrika kararır, tuzaklar yavaşlar
assert(L.features.objectiveTotal === 4 && !L.features.exitOpen, 'factory: 4 generators, exit locked');
for (const g of L.features.objectives) { g.receiveHit({ damage: 99, x: g.cx, y: g.y }); await run(30); }
await run(90);
assert(L.features.exitOpen, 'all generators down -> exit open');
assert(L.script.dark > 0.3 && L.hazards.timeScale < 0.6, 'lights dim + traps slow (dark ' + L.script.dark.toFixed(2) + ', ts ' + L.hazards.timeScale.toFixed(2) + ')');

// Çıkış → Bölüm Tamamlandı → dükkan → Bölüm 7
let ex = L.level.exit;
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1; p.vx = 0; p.vy = 0;
await run(20);
await tap('KeyW'); await run(90);
assert(top() === 'complete' && !game.scenes.top.victory, 'factory exit -> level complete');
await run(300); await tap('KeyJ'); await run(10);
assert(top() === 'shop', 'transition shop after factory');
await run(20); await tap('KeyK'); await run(60);
L = game.scenes.top; p = L.player;
assert(L.levelId === 'skytower' && game.music.playing === 'skytower', 'factory -> skytower');

// ---------- Bölüm 7: Gökyüzü Kulesi ----------
assert(L.level.rows === 80 && L.parallax.camRef === L.level.pixelH - 216, 'vertical tower + parallax reference');
for (const a of L.arenas) if (a.id.startsWith('scaffold')) a.state = 'cleared';
// Rüzgar (iskele bölgesi): esinti başlayınca duran oyuncu sola itilir
p.invuln = 99;
stand(18, 64);
await run(2);
let gust = false;
const wA = L.hazards.winds[0];
for (let i = 0; i < 60 * 8 && !gust; i++) { stand(18, 64); await run(1); gust = wA.state === 'on'; }
const wx0 = p.x;
await run(30);
assert(gust && p.x < wx0 - 12, 'wind gust pushes player (' + (p.x - wx0).toFixed(1) + ' px in 0.5s)');
// F3: avludaki sahte zemin → altındaki çukurda kristal
const sc0 = L.features.crystalCount;
stand(32, 76);
await run(40);
assert(L.features.crystalCount === sc0 + 1 && p.y > 76 * TS, 'tower fake floor drops into crystal pit');
assert(errors.length === 0, 'tower no errors');
// Gezinti (dikey)
for (const [cx, cy] of [[5, 74], [20, 62], [22, 50], [28, 44], [20, 10], [40, 10], [55, 10]]) {
  p.x = cx * TS; p.y = cy * TS; p.vx = 0; p.vy = 0; p.invuln = 99; await run(40);
}
for (const a of L.arenas) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
await run(60);
assert(errors.length === 0, 'skytower traversal no errors');
ex = L.level.exit;
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1; p.vx = 0; p.vy = 0;
await run(20);
await tap('KeyW'); await run(90);
assert(top() === 'complete' && !game.scenes.top.victory, 'skytower exit -> level complete');
await run(300); await tap('KeyJ'); await run(10);
await run(20); await tap('KeyK'); await run(60);
L = game.scenes.top; p = L.player;
assert(L.levelId === 'citadel' && game.music.playing === 'citadel', 'skytower -> citadel');

// ---------- Bölüm 8: İmparatorluk Kalesi ----------
for (const cx of [10, 22, 40, 56, 68, 75, 93]) { p.x = cx * TS; p.y = 8 * TS; p.vx = 0; p.vy = 0; p.invuln = 99; await run(40); }
for (const a of L.arenas) if (!a.isBoss) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
await run(60);
assert(errors.length === 0, 'citadel traversal no errors');
// F3: 3 muhafız mührü sıradaki kapıyı açar
assert(L.features.objectiveTotal === 3 && L.features.gates.length === 3, 'citadel: 3 trial seals + 3 gates');
L.features.objectives[0].receiveHit({ damage: 5, x: 0, y: 0 });
await run(45);
assert(L.features.gate('g1').state === 'open' && L.features.gate('g2').state === 'closed', 'seal 1 opens gate 1 only');

// Taht odası → Siber İmparator
stand(104, 12);
p.invuln = 99;
await run(120);
const arena = L.arenas.find((a) => a.isBoss);
const boss = arena.boss;
if (!boss) console.log('   dbg', JSON.stringify({ x: p.x, y: p.y, alive: p.alive, st: p.sm.current, arena: arena.state, wave: arena.waveIndex, enemies: L.enemies.map((e) => e.type + ':' + e.sm.current), top: top() }));
assert(boss && boss.type === 'emperor', 'emperor spawned in throne room');
assert(game.music.playing === 'final', 'final boss music');
assert(boss.phaseMarks && boss.phaseMarks.length === 2, 'boss bar has 2 phase marks (66% / 33%)');
const seen = new Set();
let maxMinions = 0;
const watch = async (frames) => {
  for (let i = 0; i < frames; i++) {
    p.invuln = 99; p.hp = p.maxHp;
    await run(1);
    seen.add(boss.sm.current);
    maxMinions = Math.max(maxMinions, L.enemies.filter((m) => m.alive && m !== boss).length);
  }
};
const hit = (dmg) => boss.receiveHit({ damage: dmg, knockX: 0, knockY: 0, stun: 0, dir: 1, def: {} });
await watch(60 * 12);
assert(boss.phase === 1, 'phase 1 holds at full hp');
assert(seen.has('slashWind') || seen.has('slamWind') || seen.has('teleOut'), 'phase 1 attacks (' + [...seen].join(',') + ')');
// Boss saldırıları gerçekten isabet ediyor mu (oyuncu korumasız, yakında duruyor)
{
  let hurts = 0;
  const oh = game.bus.on('player:hurt', () => hurts++);
  p.invuln = 0;
  for (let i = 0; i < 60 * 10; i++) {
    if (p.hp < 40) p.hp = p.maxHp;
    if (p.sm.is('idle')) { p.x = Math.max(arena.bounds.x + 4, Math.min(boss.cx - 30, arena.bounds.x + arena.bounds.w - 30)); }
    await run(1);
  }
  oh();
  p.hp = p.maxHp;
  assert(hurts >= 1 && p.alive, 'emperor attacks hit an unprotected player (' + hurts + ' hits)');
}
// Faz 2
let p2 = 0, p3 = 0;
const o6 = game.bus.on('boss:phase2', () => p2++);
const o7 = game.bus.on('boss:phase3', () => p3++);
while (boss.hp > boss.maxHp * 0.6) { boss.invulnerable = false; if (boss.canBeHit()) hit(20); else await run(1); }
await watch(140);
assert(boss.phase === 2 && p2 === 1, 'emperor phase 2 at 66%');
seen.clear();
await watch(60 * 25);
assert(seen.has('hoverUp') || seen.has('hoverLaser'), 'phase 2 hover laser used (' + [...seen].join(',') + ')');
assert(seen.has('cast') || seen.has('summon'), 'phase 2 orbs / summon used');
assert(maxMinions <= 2, 'phase 2 minion cap 2 (max ' + maxMinions + ')');
// Faz 3
while (boss.hp > boss.maxHp * 0.3) { if (boss.canBeHit()) hit(20); else await run(1); }
await watch(140);
assert(boss.phase === 3 && p3 === 1, 'emperor phase 3 at 33%');
seen.clear();
for (let k = 0; k < 4 && !(seen.has('jetWind') && seen.has('columns')); k++) await watch(60 * 15);
assert(seen.has('jetWind') || seen.has('jet'), 'phase 3 jet dash used (' + [...seen].join(',') + ')');
assert(seen.has('columns'), 'phase 3 energy columns used');
o6(); o7();
assert(errors.length === 0, 'boss fight no errors');
// Ölüm sekansı → Kampanya Tamamlandı
let defeated = 0;
const o8 = game.bus.on('boss:defeated', () => defeated++);
while (boss.alive) { if (boss.canBeHit()) hit(40); else await run(1); }
await watch(60 * 3);
assert(defeated === 0 && boss.sm.current === 'bossDeath', 'dramatic death sequence plays (>3 s)');
await watch(60 * 2);
assert(defeated === 1, 'boss:defeated after death sequence');
o8();
await run(60 * 4);
assert(top() === 'complete' && !game.scenes.top.victory, 'citadel boss -> Act 1 complete screen');
assert(game.scenes.top.title === 'KISIM 1 TAMAMLANDI!', 'Act 1 complete title: ' + game.scenes.top.title);
await run(300); await tap('KeyJ'); await run(10);
assert(top() === 'shop', 'transition shop after Act 1');
await run(20); await tap('KeyK'); await run(60);
assert(top() === 'level' && game.scenes.top.levelId === 'desert', 'citadel transitions to level 9 desert');

// Bölüm seçimi: 16 bölümlük kampanya, ilk 12 bölüm yapıldı ve açılanlar seçilebilir
const { LEVELS } = await import(new URL('file:///' + ROOT.replace(/\\/g, '/') + '/js/world/LevelList.js').href);
assert(LEVELS.length === 16 && LEVELS.slice(0, 12).every((l) => l.built), '16-level campaign (1-12 built)');
assert(['factory', 'skytower', 'citadel', 'desert'].every((id) => game.save.isUnlocked(id)), 'levels 6-9 unlocked in save');
game.toMenu(); await run(60);
const menu = game.scenes.top;
menu.closeSub && menu.sub && menu.closeSub();
menu.openSub('play');
menu.index = menu.items.findIndex((i) => i.id === 'select');
await tap('Enter'); await run(10);
assert(top() === 'levelselect', 'level select opens');
game.scenes.top.index = 7;
await tap('Enter'); await run(60);
assert(top() === 'level' && game.scenes.top.levelId === 'citadel', 'level select starts citadel (card 8)');
console.log('errors', errors.length, errors.slice(0, 3));
process.exit();
