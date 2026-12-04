// F4 QA: Kısım 2 yeniden tasarımı — harita parçaları + tapınak kapısı, ince kum, geri sayım (S5),
// batan gemi (su yükselmesi + yatma), vur-kaç suikastçı, devrilen pano, maden vagonu + lav seli,
// karanlık + şalterler, omega geri sayımı, bölüm yıldızları (S10).
process.env.QS = '?level=desert';
const H = await import('./harness.mjs');
const { boot, run, errors } = H;
const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
await run(20);
const { T } = await import(new URL('file:///' + ROOT.replace(/\\/g, '/') + '/js/world/Tiles.js').href);
const load = async (id) => { game.scenes.set('level', { level: id }); await run(30); return game.scenes.top; };
const stand = (L, tx, row) => { const p = L.player; p.x = tx * TS + 8 - p.w / 2; p.y = row * TS - p.h - 0.5; p.vx = 0; p.vy = 0; };
const ev = (name) => { const c = { n: 0 }; c.off = game.bus.on(name, () => c.n++); return c; };

// ---------- 1) Çöl: 3 harita parçası (dokunmalı) → tapınak kapısı ----------
let L = await load('desert');
assert(L.features.objectiveTotal === 3 && L.features.objectives.every((o) => o.kind === 'map' && o.touch), 'desert: 3 touch map pieces');
assert(L.features.gate('templeDoor').state === 'closed', 'temple door closed at start');
L.player.invuln = 99;
for (const [tx, row] of [[5, 20], [91, 10], [144, 12]]) {
  for (const a of L.arenas) a.state = 'cleared';
  L.camera.unlock();
  stand(L, tx, row); await run(20);
}
await run(60);
assert(L.features.objectivesDone && L.features.gate('templeDoor').state !== 'closed', 'all map pieces open the temple door');

// ---------- 2) Liman: geri sayım tıkırtısı + süre dolunca ölüm ----------
L = await load('harbor');
const tm = L.features.timer;
assert(tm && tm.running && tm.total === 200 && tm.label === 'GEMI KALKIYOR', 'harbor: 200s ship countdown running (CONFIG.LEVEL_TUNING)');
const left0 = tm.left;
await run(60);
assert(tm.left < left0 - 0.9 && tm.left > left0 - 1.1, 'countdown decreases in real time');
const tick = ev('timer:tick');
tm.left = 10.2;
await run(70);
tick.off();
assert(tick.n >= 1, 'timer ticks every second in the last 10 s');
const exp = ev('timer:expired');
tm.left = 0.1;
await run(12);
exp.off();
assert(exp.n === 1 && (!L.player.alive || L.player.hp <= 0), 'countdown expiry kills the player (' + exp.n + ', hp ' + L.player.hp + ', ' + tm.left + ', ' + tm.running + ')');

// ---------- 3) Liman: 5 kargo → sayaç durur, gemi batar (su + yatma) ----------
L = await load('harbor');
L.player.invuln = 99;
for (const o of L.features.objectives) { for (let i = 0; i < 20 && !o.done; i++) { o.receiveHit({ damage: 99, x: 0, y: 0 }); await run(1); } }
await run(120);
assert(!L.features.timer.running && L.level.chase.armed && L.script.sinking, 'cargo done: timer stops, sinking armed');
assert(L.roll > 0.05, 'sinking ship tilts the world (roll ' + (L.roll || 0).toFixed(3) + ')');
stand(L, 130, 12); await run(240);
assert(L.features.chase.state === 'run', 'water rises once the player is on deck');

// ---------- 4) Neon: vur-kaç suikastçı + devrilen pano ----------
L = await load('neoncity');
L.player.invuln = 99;
stand(L, 21, 12); await run(40);
const strike = L.enemies.find((e) => e.type === 'shadow_strike');
assert(strike && strike.alive, 'hit-and-run: Shadow Assassin ambushes on the rooftop');
const flee = ev('shadow:flee');
L.toast = null; L.toastQueue = [];
for (let i = 0; i < 6 && strike.alive; i++) { strike.receiveHit({ damage: 30, knockX: 0, knockY: 0, stun: 0, dir: 1, def: {} }); await run(1); }
await run(3);
flee.off();
assert(flee.n === 1 && strike.fled && strike.removed && L.toast && L.toast.text.includes('KACTI'), 'hit-and-run: assassin flees after losing 40% HP');
for (const a of L.arenas) if (!a.isBoss) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
stand(L, 113, 12); await run(150);
const shadow = L.arenas.find((a) => a.isBoss).boss;
assert(shadow && shadow.type === 'shadow' && L.level.get(120, 10) === T.EMPTY, 'rooftop boss spawned, billboard still standing');
while (shadow.phase === 1) {
  if (shadow.canBeHit()) shadow.receiveHit({ damage: 40, knockX: 0, knockY: 0, stun: 0, dir: 1, def: {} });
  await run(1);
}
await run(150);
assert(L.script.bb.state === 'down' && L.level.get(120, 10) === T.STONE && L.level.get(119, 9) === T.STONE, 'phase 2: billboard topples and splits the arena');
assert(!(L.player.right > 119 * TS && L.player.x < 123 * TS && L.player.bottom > 9 * TS + 1), 'nobody is stuck inside the fallen billboard');

// ---------- 5) Volkan: lav seli durana yetişir ----------
L = await load('volcano');
stand(L, 95, 46); await run(5);
stand(L, 94, 43); L.player.invuln = 0; L.player.hp = L.player.maxHp;
const hurt = ev('player:hurt');
for (let i = 0; i < 60 * 8 && hurt.n === 0; i++) { stand(L, 94, 43); await run(1); }
hurt.off();
assert(hurt.n >= 1 && L.features.chase.x < 44 * TS, 'rising lava catches a player who stands still');

// ---------- 6) Biyo-Lab: karartma + kapsül dalgasında ışık titremesi ----------
L = await load('biolab');
L.player.invuln = 99;
assert(!L.script.dark, 'biolab entrance is lit');
stand(L, 25, 12); await run(3);
assert(L.script.dark, 'blackout trigger turns the lights off');
L.script.flicker = 0;
stand(L, 86, 12); await run(60);
assert(L.arenas.find((a) => a.id === 'bio1').state === 'active', 'pod arena starts in the dark');
const wave2 = ev('arena:wave');
for (let i = 0; i < 400 && wave2.n === 0; i++) { for (const e of L.enemies) if (e.alive && e.canBeHit && e.canBeHit()) e.die(null); await run(1); }
wave2.off();
assert(wave2.n >= 1 && L.script.flicker > 0, 'lights flicker as pods break on a new wave');

// ---------- 7) Omega: geri sayım biterse reaktör patlar ----------
L = await load('omega');
assert(L.features.timer.running && L.features.timer.label === 'REAKTOR ERIYOR', 'omega: reactor meltdown countdown');
L.features.timer.left = 0.05;
await run(5);
assert(!L.player.alive || L.player.hp <= 0, 'reactor countdown expiry kills the player');

// ---------- 8) Yıldızlar: hızlı + hasarsız bitiş → ★ süre + ★ hasarsız ----------
L = await load('volcano');
L.player.invuln = 99;
const ex = L.level.exit;
L.player.x = ex.x + ex.w / 2 - L.player.w / 2; L.player.y = ex.y + ex.h - L.player.h - 1; L.player.vx = 0; L.player.vy = 0;
await run(20);
H.key('KeyW'); await run(4); H.key('KeyW', 'keyup');
await run(120);
assert(game.scenes.top.name === 'complete', 'volcano exit reached -> complete');
assert((game.save.starMask('volcano') & 5) === 5 && (game.save.starMask('volcano') & 2) === 0, 'stars saved: time + no-hit, not crystals (mask ' + game.save.starMask('volcano') + ')');

// ---------- 9) F5: köylü modelleri + konuşma balonu ----------
L = await load('village');
const cages = L.features.objectives;
assert(new Set(cages.map((o) => o.variant)).size === 3, 'village: 3 different villager types (farmer / woman / elder)');
const c0 = cages[0];
L.toast = null;
for (let i = 0; i < 6 && !c0.done; i++) { c0.receiveHit({ damage: 8, x: c0.cx, y: c0.y }); await run(1); }
assert(c0.done && !(L.toast && L.toast.text.includes('KURTAR')), 'freed villager speaks in a bubble, not a short toast');
await run(60 * 3.5);
assert(c0.freedT > 0, 'speech bubble still on screen 3.5 s later (' + c0.freedT.toFixed(2) + ' s left)');
await run(60);
assert(c0.freedT === 0, 'villager leaves and bubble disappears after ~4 s');

// ---------- 10) F5: boss dengesi (ara bosslar sertleşti, Omega yumuşadı) ----------
const { CONFIG } = await import(new URL('file:///' + ROOT.replace(/\\/g, '/') + '/js/config.js').href);
const hpOf = {};
for (const type of ['boss', 'champion', 'emperor', 'shadow', 'omega']) {
  const e = L.spawnEnemy(type, 20 * TS, 12 * TS, {});
  const base = { boss: 600, champion: 420, emperor: 960, shadow: 460, omega: 1080 }[type];
  hpOf[type] = e.maxHp;
  assert(e.maxHp === Math.round(base * CONFIG.DIFFICULTY.BOSS_HP * CONFIG.BOSS_TUNING[type].hp), type + ' HP tuned (' + e.maxHp + ')');
  const dm = L.combat.damageModifier({ team: 'enemy', owner: e });
  assert(Math.abs(dm - CONFIG.DIFFICULTY.ENEMY_DAMAGE * CONFIG.BOSS_TUNING[type].damage) < 1e-9, type + ' damage multiplier ' + dm.toFixed(2));
  e.endAttack(1, 1);
  assert(Math.abs(e.cooldown - CONFIG.DIFFICULTY.BOSS_COOLDOWN * CONFIG.BOSS_TUNING[type].cooldown) < 1e-9, type + ' attack cooldown x' + e.cooldown.toFixed(2));
  e.alive = false; e.removed = true;
}
assert(hpOf.omega < hpOf.emperor * 0.85 && hpOf.champion > 700, 'final boss no longer outclasses mid bosses (omega ' + hpOf.omega + ' / emperor ' + hpOf.emperor + ')');

console.log('errors', errors.length, errors.slice(0, 3));
assert(errors.length === 0, 'zero runtime errors across F4');
process.exit();
