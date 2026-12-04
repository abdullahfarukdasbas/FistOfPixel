// Özellik 4+5 QA: 3 mini ara boss (Kar Arabalı Komutan / Vinç Operatörü Robot / Ustabaşı) + boss sonrası oyun içi diyalog.
process.env.QS = '';
const H = await import('./harness.mjs');
const { boot, run, tap, errors } = H;
const ROOT = process.argv[2];
let pass = 0;
let fail = 0;
const assert = (c, m) => {
  if (!c) { console.log('FAIL:', m); process.exitCode = 1; fail++; } else { console.log('ok  ', m); pass++; }
};
const TS = 16;
const game = await boot(ROOT);
await run(40);
const url = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const { CONFIG } = await import(url('/js/config.js'));
const { diff, setDifficulty } = await import(url('/js/core/Difficulty.js'));
const { sprites } = await import(url('/js/gfx/SpriteFactory.js'));
const { PixelFont } = await import(url('/js/ui/PixelFont.js'));
const { BOSS_LINES } = await import(url('/js/story/BossLines.js'));
const { MINIBOSS_PAL } = await import(url('/js/gfx/Palette.js'));
const bus = game.bus;
const MB = CONFIG.MINI_BOSSES;
const top = () => game.scenes.top && game.scenes.top.name;
const load = async (id) => { game.scenes.set('level', { level: id }); await run(30); return game.scenes.top; };
const mkHit = (over = {}) => ({
  source: { team: 'player', isProjectile: false }, attacker: { team: 'player', onGround: true, cx: 0, x: 0, w: 10 }, target: null,
  def: { name: 'jab' }, damage: 10, baseDamage: 10, crit: false, dir: 1, knockX: 0, knockY: 0, stun: 0, hitstop: 0, shake: 0,
  heavy: false, finisher: false, launcher: false, breaksGuard: false, fromBehind: false, blocked: false, x: 0, y: 0, ...over,
});

/** Arena tetiğine gir, boss doğup girişi bitirene dek bekle. */
async function engage(L, arenaId, type) {
  const a = L.arenas.find((x) => x.id === arenaId);
  const p = L.player;
  p.invuln = 99;
  p.x = a.trigger.x + 6;
  p.y = a.groundY - p.h - 0.5;
  p.vx = 0;
  p.vy = 0;
  let boss = null;
  for (let i = 0; i < 400; i++) {
    await run(1);
    boss = L.enemies.find((e) => e.type === type);
    if (boss && boss.introDone && !boss.sm.is('intro')) break;
  }
  return { a, boss };
}

/** Oyuncuyu bossun solunda `dx` px uzağa dikilir (ayakta, yerde). */
function placeLeft(L, boss, dx) {
  const p = L.player;
  const [mn] = boss.range();
  p.x = Math.max(mn + 2, boss.cx - dx - p.w / 2);
  p.y = boss.bottom - p.h - 0.5;
  p.vx = 0;
  p.vy = 0;
  return p.x;
}

/**
 * Bir saldırı durumunu zorla başlatır, oyuncu hareketsiz bekler (kaçmaz); uyarı süresini ve ilk hasar anını ölçer.
 * Dönüş: { hurt, tel, gap, states }
 */
async function pattern(L, boss, state, { dx = 90, frames = 360, free = false, after = null } = {}) {
  const p = L.player;
  boss.cooldown = 999;
  boss.attack = null;
  boss.telegraph = 0;
  const px = placeLeft(L, boss, dx);
  p.invuln = 0;
  p.hp = p.maxHp;
  p.sm.change('idle');
  let hurtF = null;
  let telF = null;
  let maxTel = 0;
  const states = new Set();
  const off = bus.on('player:hurt', () => { if (hurtF === null && telF !== null) hurtF = f; });
  let f = 0;
  boss.sm.change(state);
  for (; f < frames; f++) {
    await run(1);
    states.add(boss.sm.current);
    if (boss.telegraph > 0 && telF === null) telF = f;
    maxTel = Math.max(maxTel, boss.telegraph);
    if (!free && !p.sm.is('hooked')) { p.x = px; p.vx = 0; }
    if (p.hp <= 0 || !p.alive) break;
    if (hurtF !== null && f > hurtF + 3 && (after ? after(boss, states) : true)) break;
    if (hurtF !== null && p.hp < p.maxHp) { p.hp = p.maxHp; p.invuln = 0; }
  }
  off();
  boss.cooldown = 999;
  p.invuln = 99;
  p.hp = p.maxHp;
  return { hurt: hurtF !== null, tel: maxTel, gap: hurtF !== null && telF !== null ? (hurtF - telF) / 60 : null, states };
}

async function settle(L, boss, def) {
  L.projectiles.clear();
  boss.hazards.length = 0;
  boss.attack = null;
  boss.vulnMult = 1;
  boss.sm.change(def);
  boss.cooldown = 999;
  await run(20);
}

async function toPhase2(L, boss) {
  boss.invuln = 0;
  boss.invulnerable = false;
  boss.hp = Math.floor(boss.maxHp * 0.5) + 2;
  boss.receiveHit(mkHit({ damage: 6 }));
  for (let i = 0; i < 200 && (boss.phase === 1 || boss.sm.is('transition')); i++) await run(1);
  boss.cooldown = 999;
}

// =============== 1) Veri, kayıt, sprite, zorluk ===============
const BOSSES = [
  { type: 'snowcart', cls: 'SnowCart', level: 'glacier', arena: 'glacierBoss', K: MB.SNOWCART, name: 'KAR ARABALI KOMUTAN', prefix: ['snowcart1', 'snowcart2'] },
  { type: 'cranebot', cls: 'CraneBot', level: 'harbor', arena: 'craneBoss', K: MB.CRANEBOT, name: 'VINC OPERATORU ROBOT', prefix: ['cranebot1', 'cranebot2'] },
  { type: 'foreman', cls: 'Foreman', level: 'factory', arena: 'factoryArena', K: MB.FOREMAN, name: 'USTABASI', prefix: ['foreman1', 'foreman2'] },
];
let L = await load('village');
for (const e of L.enemies) { e.alive = false; e.removed = true; }
L.enemies.length = 0;
const gy = L.player.bottom;
for (const b of BOSSES) {
  const e = L.spawnEnemy(b.type, L.player.cx + 200, gy);
  assert(e && e.constructor.name === b.cls && e.isMiniBoss && e.isBoss && e.name === b.name, `${b.type}: spawnEnemy builds ${b.cls} with HUD name "${b.name}"`);
  assert(b.prefix.every((pf) => sprites.has(`${pf}_idle0`) && sprites.has(`${pf}_hurt`)), `${b.type}: sprites for both phases exist`);
  assert(CONFIG.BOSS_TUNING[b.type] && CONFIG.SCORE.ENEMY[b.type] > 0, `${b.type}: BOSS_TUNING + SCORE.ENEMY entries`);
  const expect = Math.round(b.K.HP * diff('BOSS_HP') * CONFIG.BOSS_TUNING[b.type].hp);
  assert(e.maxHp === expect && e.isBossClass, `${b.type}: HP ${e.maxHp} follows CONFIG x BOSS_HP x BOSS_TUNING`);
  e.alive = false;
  e.removed = true;
}
L.enemies.length = 0;
assert(sprites.has('snowcart1_wreck'), 'snowcart wreck sprite exists');

// Zorluk modları: can farkı (kolay < normal < zor < ekstrem)
const hpBy = {};
for (const id of CONFIG.DIFFICULTY_ORDER) {
  setDifficulty(id);
  hpBy[id] = BOSSES.map((b) => {
    const e = L.spawnEnemy(b.type, L.player.cx + 200, gy);
    const h = e.maxHp;
    e.alive = false;
    e.removed = true;
    return h;
  });
  L.enemies.length = 0;
}
setDifficulty('normal');
const ord = CONFIG.DIFFICULTY_ORDER.map((k) => hpBy[k]);
for (let i = 0; i < BOSSES.length; i++) {
  assert(ord[0][i] < ord[1][i] && ord[1][i] < ord[2][i] && ord[2][i] < ord[3][i], `${BOSSES[i].type}: HP by difficulty ${ord.map((a) => a[i]).join(' / ')}`);
}

// Bölüm yerleşimi
const lvl = {};
for (const id of ['glacier', 'harbor', 'factory']) lvl[id] = await load(id);
const ga = lvl.glacier.level.arenas.find((a) => a.id === 'glacierBoss');
assert(ga && ga.boss && ga.lock !== false && ga.waves[0][0].type === 'snowcart' && lvl.glacier.level.cols === 206, 'glacier: locked mini-boss arena at the cable-car station');
assert(lvl.glacier.level.exit.x > ga.bounds.x && lvl.glacier.level.exit.x < ga.bounds.x + ga.bounds.w, 'glacier: exit is inside the boss arena (locked until the boss falls)');
const ha = lvl.harbor.level.arenas.find((a) => a.id === 'craneBoss');
assert(ha && ha.boss && ha.lock !== false && ha.waves[0][0].type === 'cranebot', 'harbor: locked mini-boss arena on the pier end');
const fa = lvl.factory.level.arenas.find((a) => a.id === 'factoryArena');
assert(fa.waves.length === 4 && fa.waves[3][0].type === 'foreman' && fa.waves[0].every((x) => x.type !== 'foreman'), 'factory: Foreman is the last wave of the east-upper arena');
assert(lvl.factory.features.objectiveTotal === 4 && lvl.harbor.features.objectiveTotal === 5 && lvl.harbor.features.timer.total === 200, 'objectives + harbor 200 s timer untouched');

// =============== 2) Kar Arabalı Komutan ===============
L = await load('glacier');
let { a: arena, boss } = await engage(L, 'glacierBoss', 'snowcart');
assert(boss && boss.type === 'snowcart' && arena.state === 'active', 'glacier: boss spawns when the player enters the station arena');
const seenNames = [];
const origDraw = PixelFont.draw;
PixelFont.draw = function (r, text, ...rest) { seenNames.push(String(text)); return origDraw.call(this, r, text, ...rest); };
await run(60);
PixelFont.draw = origDraw;
assert(L._boss() === boss && L.bossBarAlpha > 0.8 && seenNames.includes('KAR ARABALI KOMUTAN') && seenNames.includes('FAZ 1'), 'HUD boss bar shows the mini boss name + phase');
await settle(L, boss, 'drive');
let r = await pattern(L, boss, 'dashWind', { dx: 130 });
assert(r.hurt && r.tel >= 0.7 && r.gap >= 0.55, `snowcart dash: telegraph ${r.tel.toFixed(2)}s, hurts after ${r.gap && r.gap.toFixed(2)}s`);
await settle(L, boss, 'drive');
const dmg0 = boss.hp;
boss.vulnMult = 1; boss.sm.change('skid');
boss.invuln = 0;
boss.receiveHit(mkHit({ damage: 10 }));
assert(boss.hp === dmg0 - Math.round(10 * MB.SNOWCART.VULN), 'snowcart: skid after the dash is a vulnerable window (x' + MB.SNOWCART.VULN + ')');
await settle(L, boss, 'drive');
r = await pattern(L, boss, 'volleyWind', { dx: 120 });
assert(r.hurt && r.tel >= 0.55 && r.states.has('volley'), `snowcart snowballs: telegraph ${r.tel.toFixed(2)}s then volley hits`);
await settle(L, boss, 'drive');
r = await pattern(L, boss, 'rainWind', { dx: 100 });
assert(r.hurt && r.tel >= 0.5 && r.states.has('rain') && r.gap >= 1.0, `snowcart ice rain: telegraph + ${r.gap && r.gap.toFixed(2)}s ground warning before the shards land`);
await settle(L, boss, 'drive');
// Duvara çarpan sürüş buz parçası döker
boss.facing = 1;
boss.x = boss.range()[1] - 70;
L.player.x = boss.x - 100;
boss.cooldown = 999;
boss.sm.change('dash');
let zones = 0;
for (let i = 0; i < 120 && boss.sm.is('dash'); i++) { await run(1); zones = Math.max(zones, boss.hazards.length); }
assert(zones >= 2, 'snowcart: a wall crash drops ice shards (' + zones + ' warned zones)');
await settle(L, boss, 'drive');

// Faz 2
const evP2 = [];
const offP2 = bus.on('miniboss:phase2', (e) => evP2.push(e));
const cart = { w: boss.w, prefix: boss.spritePrefix() };
boss.invuln = 0;
boss.hp = Math.floor(boss.maxHp * 0.5) + 2;
boss.receiveHit(mkHit({ damage: 6 }));
assert(boss.sm.is('transition') && !boss.canBeHit(), 'snowcart: crossing 50% HP starts an invulnerable transition');
for (let i = 0; i < 200 && boss.sm.is('transition'); i++) await run(1);
offP2();
assert(boss.phase === 2 && evP2.length === 1 && boss.w < cart.w && boss.spritePrefix() === 'snowcart2' && boss.wreck, 'snowcart phase 2: leaves the cart (smaller body, foot sprites, wreck left behind)');
assert(!boss.sm.is('transition') && boss.canBeHit(), 'snowcart: fightable again after the transition');
boss.cooldown = 999;
await settle(L, boss, 'drive');
r = await pattern(L, boss, 'comboWind', { dx: 26 });
assert(r.hurt && r.tel >= 0.4 && r.states.has('combo1'), `snowcart phase 2 pole combo: telegraph ${r.tel.toFixed(2)}s`);
await settle(L, boss, 'drive');
r = await pattern(L, boss, 'leapWind', { dx: 70 });
assert(r.hurt && r.tel >= 0.5 && r.states.has('land'), `snowcart phase 2 leap slam: telegraph ${r.tel.toFixed(2)}s, lands on the locked target`);
const hpL = boss.hp;
boss.invuln = 0;
boss.receiveHit(mkHit({ damage: 10 }));
assert(boss.vulnMult > 1 && hpL - boss.hp === Math.round(10 * boss.vulnMult), 'snowcart: landing recovery is a vulnerable window');
await settle(L, boss, 'drive');
r = await pattern(L, boss, 'volleyWind', { dx: 90 });
assert(r.hurt && r.tel >= 0.55, 'snowcart phase 2: snowballs still telegraphed and hurting');

// Tehlike alanı hasarı zorluk çarpanından geçer (ENEMY_DAMAGE x boss tuning)
{
  const p = L.player;
  boss.cooldown = 999;
  placeLeft(L, boss, 60);
  p.invuln = 0; p.hp = p.maxHp; p.sm.change('idle');
  boss.addZone({ kind: 'ice', x: p.cx, w: 18, h: 28, warn: 0.01, fall: 0.01, active: 0.2, dropH: 20, def: { name: 't', damage: 10, box: { fx: 0, fy: 0, w: 18, h: 28 }, active: [0, 0.2], total: 0.2, knockX: 0, knockY: 0, stun: 0.1, hitstop: 0, shake: 0, heavy: false, radial: true } });
  for (let i = 0; i < 30; i++) await run(1);
  const taken = p.maxHp - p.hp;
  const want = Math.max(1, Math.round(10 * diff('ENEMY_DAMAGE') * CONFIG.BOSS_TUNING.snowcart.damage));
  assert(taken === want, `hazard damage uses ENEMY_DAMAGE x BOSS_TUNING (${taken} == ${want})`);
  p.invuln = 99; p.hp = p.maxHp;
}

// =============== 3) Ölüm → diyalog (ara boss) ===============
game.cutscenes = true;
const defeated = [];
const offD = bus.on('miniboss:defeated', (e) => defeated.push(e.type));
const dOpen = [];
const offO = bus.on('dialogue:open', (e) => dOpen.push(e.type));
const dClose = [];
const offC = bus.on('dialogue:close', (e) => dClose.push(e));
boss.invuln = 0;
boss.cooldown = 999;
boss.receiveHit(mkHit({ damage: 99999 }));
const scoreDone = L.score;
assert(!boss.alive && defeated.join() === 'snowcart', 'glacier mini boss dies -> miniboss:defeated (not boss:defeated)');
assert(!L.bossDown && L.victoryTimer === 0, 'mini boss does not end the level');
assert(L.dialogue === null && arena.hold === true && L.dialogueQueue, 'dialogue queued, arena held open');
await run(Math.round(CONFIG.BOSS_DIALOGUE.DELAY * 60) + 6);
assert(L.dialogue && dOpen.join() === 'snowcart' && arena.state === 'active', 'after the death pause the dialogue opens while the arena is still locked');
// Dünya donar: yakındaki düşman hareket etmez, oyuncu hasar almaz
const thug = L.spawnEnemy('thug', L.player.cx + 24, L.player.bottom);
thug.aggro = true;
thug.invuln = 0;
const thugX = thug.x;
const hpFrozen = L.player.hp;
L.player.invuln = 0;
await run(30);
assert(thug.x === thugX && L.player.hp === hpFrozen && thug.telegraph === 0, 'world is frozen during the dialogue (enemies idle, no new damage)');
// Esc: duraklatma açılmaz; ilk basış tamamlar, ikincisi kapatır
await run(10);
const tot = L.dialogue.total;
assert(L.dialogue.shown < tot || L.dialogue.complete, 'typewriter progress is tracked');
const pausedBefore = top();
await tap('Escape');
assert(top() === 'level' && pausedBefore === 'level', 'Esc during the dialogue does not open the pause menu');
if (L.dialogue) {
  assert(L.dialogue.complete && L.dialogue.shown === tot, '1st press completes the text');
  await tap('KeyJ');
}
assert(L.dialogue === null && dClose.length === 1 && dClose[0].type === 'snowcart', '2nd press closes the dialogue');
await run(70);
assert(arena.state === 'cleared' && L.camera.lockRect === null, 'after the dialogue the arena opens and the camera unlocks');
assert(!L.bossDown && L.score >= scoreDone, 'level continues normally');
// Tuşla hızlı geçme: Enter ve Space
thug.alive = false; thug.removed = true;
offD(); offO(); offC();
// Çıkış kapısı artık kullanılabilir mi
const ex = L.level.exit;
L.player.x = ex.x + ex.w / 2 - L.player.w / 2;
L.player.y = ex.y + ex.h - L.player.h - 1;
L.player.vx = 0; L.player.vy = 0; L.player.invuln = 99;
await run(20);
await tap('KeyW');
await run(120);
assert(top() === 'complete', 'glacier exit works after the mini boss -> level complete');
game.cutscenes = false;

// =============== 4) Vinç Operatörü Robot ===============
L = await load('harbor');
({ a: arena, boss } = await engage(L, 'craneBoss', 'cranebot'));
assert(boss && boss.type === 'cranebot' && arena.state === 'active' && L.player.alive, 'harbor: boss spawns in the pier arena');
const tm = L.features.timer;
const t0 = tm.left;
await run(90);
assert(tm.paused === true && Math.abs(tm.left - t0) < 0.02 && tm.running, `harbor countdown pauses during the fight (${t0.toFixed(2)} -> ${tm.left.toFixed(2)})`);
await settle(L, boss, 'patrol');
r = await pattern(L, boss, 'dropWind', { dx: 60 });
assert(r.hurt && r.tel >= 0.55 && r.states.has('drop') && r.gap >= 1.0, `crane container drop: telegraph + shadow warning ${r.gap && r.gap.toFixed(2)}s before impact`);
await settle(L, boss, 'patrol');
r = await pattern(L, boss, 'swingWind', { dx: 40 });
assert(r.hurt && r.tel >= 0.5 && r.states.has('swing'), `crane arm swing: telegraph ${r.tel.toFixed(2)}s`);
await settle(L, boss, 'patrol');
// Manyetik çekim: yerdeki oyuncu çekilir, sonra boşalma
let hookedSeen = 0;
const offH = bus.on('player:hooked', () => hookedSeen++);
r = await pattern(L, boss, 'magnetWind', { dx: 110, free: true, frames: 500, after: (b, s) => s.has('zap') });
offH();
assert(hookedSeen >= 1 && r.hurt && r.states.has('pull') && r.states.has('zap') && r.tel >= 0.85, `crane magnet: pulls a grounded player, then the discharge hits (telegraph ${r.tel.toFixed(2)}s)`);
for (let i = 0; i < 300 && !boss.sm.is('overheat'); i++) await run(1);
assert(boss.sm.is('overheat') && boss.vulnMult === MB.CRANEBOT.VULN, 'crane overheats after the series (vulnerable window x' + MB.CRANEBOT.VULN + ')');
const hpO = boss.hp;
boss.invuln = 0;
boss.receiveHit(mkHit({ damage: 10 }));
assert(hpO - boss.hp === Math.round(10 * MB.CRANEBOT.VULN), 'overheated robot takes extra damage');
await settle(L, boss, 'patrol');
// Zıplayan oyuncu çekilmez -> robot boşa ısınır
{
  const p = L.player;
  boss.cooldown = 999;
  placeLeft(L, boss, 110);
  p.invuln = 99; p.hp = p.maxHp;
  boss.sm.change('magnetWind');
  let missed = false;
  for (let i = 0; i < 120; i++) {
    if (boss.sm.is('magnetWind') && boss.sm.time > 0.8) { p.y = boss.bottom - p.h - 70; p.vy = -60; p.onGround = false; }
    await run(1);
    if (boss.sm.is('overheat')) { missed = true; break; }
  }
  assert(missed && boss.heatTime === MB.CRANEBOT.OVERHEAT_MISS && !p.sm.is('hooked'), 'jumping dodges the magnet: robot overheats for nothing');
}
await settle(L, boss, 'patrol');
// Faz 2
await toPhase2(L, boss);
assert(boss.phase === 2 && boss.spritePrefix() === 'cranebot2', 'crane phase 2 (orange chassis)');
await settle(L, boss, 'patrol');
boss.sm.change('dropWind');
await run(Math.round(MB.CRANEBOT.DROP_WINDUP * 60) + 6);
assert(boss.sm.is('drop') && boss.hazards.length >= 4, `crane phase 2: more containers per drop (${boss.hazards.length})`);
await settle(L, boss, 'patrol');
// Ölüm → diyalog → sayaç tekrar işler
game.cutscenes = true;
const tmBefore = tm.left;
boss.invuln = 0;
boss.cooldown = 999;
boss.receiveHit(mkHit({ damage: 99999 }));
await run(Math.round(CONFIG.BOSS_DIALOGUE.DELAY * 60) + 6);
assert(L.dialogue && !boss.alive, 'crane dies -> dialogue');
const tmDuring = tm.left;
await run(40);
assert(tm.left === tmDuring, 'countdown does not run while the dialogue is open');
await run(10);
await tap('Enter'); await tap('Enter');
assert(L.dialogue === null, 'Enter x2 skips the dialogue');
await run(70);
assert(arena.state === 'cleared' && tm.paused === false, 'pier arena opens and the countdown resumes');
const tmResume = tm.left;
await run(60);
assert(tm.left < tmResume - 0.5 && tm.running, `harbor countdown ticks again after the fight (${tmResume.toFixed(1)} -> ${tm.left.toFixed(1)})`);
assert(tm.left < tmBefore + 0.01, 'timer never went up');
game.cutscenes = false;

// =============== 5) Ustabaşı ===============
L = await load('factory');
{
  const far = L.arenas.find((x) => x.id === 'factoryArena');
  far.waves = [far.waves[3]];   // test: yalnız boss dalgası
}
({ a: arena, boss } = await engage(L, 'factoryArena', 'foreman'));
assert(boss && boss.type === 'foreman' && arena.state === 'active', 'factory: Foreman spawns as the last wave of the arena');
assert(L._boss() === boss, 'wave-arena mini boss still gets the HUD boss bar');
await settle(L, boss, 'walk');
r = await pattern(L, boss, 'slamWind', { dx: 28 });
assert(r.hurt && r.tel >= 0.65 && r.states.has('slam'), `foreman wrench slam: telegraph ${r.tel.toFixed(2)}s`);
await settle(L, boss, 'walk');
// Kıvılcım dalgaları uzaktaki oyuncuya ulaşır (yerde durursa)
let sparks = 0;
const offS = bus.on('boss:slam', () => sparks++);
r = await pattern(L, boss, 'slamWind', { dx: 120 });
offS();
assert(r.hurt && sparks >= 1, 'foreman: sparks travel along the floor and hurt a player who stays put');
await settle(L, boss, 'walk');
r = await pattern(L, boss, 'swingWind', { dx: 30 });
assert(r.hurt && r.tel >= 0.5 && r.states.has('swing'), `foreman swing: telegraph ${r.tel.toFixed(2)}s`);
await settle(L, boss, 'walk');
boss.cooldown = 999;
boss.sm.change('callWind');
await run(Math.round(MB.FOREMAN.CALL_WINDUP * 60) + 30);
const w1 = L.enemies.filter((e) => e.alive && e.summonedBy === boss).length;
assert(w1 === MB.FOREMAN.CALL_MAX, `foreman calls workers (max ${MB.FOREMAN.CALL_MAX} at once): ${w1}`);
for (const e of L.enemies) if (e.summonedBy === boss) { e.alive = false; e.removed = true; }
await settle(L, boss, 'walk');
await toPhase2(L, boss);
assert(boss.phase === 2 && boss.spritePrefix() === 'foreman2', 'foreman phase 2: rage');
await settle(L, boss, 'walk');
boss.cooldown = 999;
boss.sm.change('callWind');
await run(Math.round(MB.FOREMAN.CALL_WINDUP * 60) + 30);
const w2 = L.enemies.filter((e) => e.alive && e.summonedBy === boss).length;
assert(w2 === MB.FOREMAN.CALL_MAX2, `foreman rage calls up to ${MB.FOREMAN.CALL_MAX2} workers: ${w2}`);
for (const e of L.enemies) if (e.summonedBy === boss) { e.alive = false; e.removed = true; }
await settle(L, boss, 'walk');
r = await pattern(L, boss, 'spinWind', { dx: 30, frames: 400 });
assert(r.hurt && r.tel >= 0.7 && r.states.has('spin'), `foreman rage spin: telegraph ${r.tel.toFixed(2)}s`);
for (let i = 0; i < 200 && !boss.sm.is('dizzy'); i++) await run(1);
const hpZ = boss.hp;
boss.invuln = 0;
boss.receiveHit(mkHit({ damage: 10 }));
assert(boss.sm.is('dizzy') && hpZ - boss.hp === Math.round(10 * MB.FOREMAN.VULN), 'foreman is dizzy and vulnerable after the spin');
// Ölürken çağrılan işçiler dağılır
boss.cooldown = 999;
await settle(L, boss, 'walk');
const wk = L.spawnEnemy('thug', boss.cx - 60, boss.bottom, { arena });
wk.summonedBy = boss;
game.cutscenes = false;
boss.invuln = 0;
boss.receiveHit(mkHit({ damage: 99999 }));
await run(5);
assert(!boss.alive && !wk.alive, 'foreman death also drops the summoned workers');
await run(120);
assert(L.dialogue === null && arena.state === 'cleared', 'cutscenes off: no dialogue, arena opens right away');

// =============== 6) Ana boss son sözü → after_castle akışı ===============
game.cutscenes = true;
L = await load('castle');
for (const x of L.arenas) if (!x.isBoss) x.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
{
  const ba = L.arenas.find((x) => x.isBoss);
  L.player.invuln = 99;
  L.player.x = ba.trigger.x + 8;
  L.player.y = ba.groundY - L.player.h - 0.5;
  for (let i = 0; i < 300 && !ba.boss; i++) await run(1);
  const cb = ba.boss;
  assert(cb && cb.type === 'boss', 'castle boss spawned');
  let opened = 0;
  const offX = bus.on('dialogue:open', (e) => { if (e.type === 'boss') opened++; });
  for (let i = 0; i < 2500 && cb.alive; i++) {
    if (cb.canBeHit()) cb.receiveHit(mkHit({ damage: 80 }));
    await run(1);
  }
  for (let i = 0; i < 900 && !L.dialogue; i++) await run(1);
  offX();
  assert(L.dialogue && opened === 1 && L.bossDown, 'main boss death opens the in-game last-words dialogue');
  assert(top() === 'level' && L.victoryTimer > 0, 'victory timer is held while the dialogue is open');
  const vt = L.victoryTimer;
  await run(20);
  assert(L.victoryTimer === vt, 'victory timer frozen during the dialogue');
  await run(30);
  await tap('KeyX');
  await tap('Space');
  assert(L.dialogue === null, 'attack then jump key skip the dialogue');
  for (let i = 0; i < 900 && top() !== 'cutscene'; i++) await run(1);
  assert(top() === 'cutscene' && game.scenes.top.id === 'after_castle', 'then the existing after_castle scene plays (' + top() + ')');
  await tap('Escape'); await run(30);
  assert(top() === 'complete', 'after_castle -> level complete (flow intact)');
}
game.cutscenes = false;

// Kendiliğinden kapanmaz (kullanıcı isteği): yazı bitse de tuşa basılana kadar ekranda kalır
L = await load('glacier');
game.cutscenes = true;
L.player.invuln = 99;
L._queueDialogue('foreman');
L.dialogueQueue.t = 0.01;
await run(5);
assert(L.dialogue && L.dialogueType === 'foreman', 'dialogue opens from the queue');
await run(600);
assert(L.dialogue && L.dialogue.complete, 'dialogue does NOT auto-close: still on screen after 10 s, text complete');
await tap('Enter'); await run(3);
assert(L.dialogue === null, 'Enter closes the finished dialogue');
game.cutscenes = false;

// =============== 7) Metin verisi + Boss Rush / Hayatta Kalma ===============
const LINE_RE = /^[A-ZÇŞĞÖÜİ0-9 .,:;!?\-+=/()'"%*#]+$/;
let bad = '';
for (const [k, v] of Object.entries(BOSS_LINES)) {
  if (v.lines.length !== 2) bad += `${k}: needs 2 lines; `;
  for (const ln of v.lines) {
    if (ln.length > CONFIG.BOSS_DIALOGUE.MAX_CHARS) bad += `${k}: "${ln}" too long (${ln.length}); `;
    if (!LINE_RE.test(ln)) bad += `${k}: "${ln}" not PixelFont ASCII; `;
  }
  if (!LINE_RE.test(v.name) || !sprites.has(v.sprite)) bad += `${k}: name/portrait sprite; `;
}
assert(bad === '', 'BossLines: 2 lines each, <=34 chars, ASCII caps, portrait sprites exist' + (bad ? ' -> ' + bad : ''));
assert(['boss', 'champion', 'emperor', 'shadow', 'omega', 'snowcart', 'cranebot', 'foreman'].every((k) => BOSS_LINES[k]), 'lines exist for all 5 main bosses + 3 mini bosses');
assert(MINIBOSS_PAL.dialog.snowcart && MINIBOSS_PAL.cranebot.containers.length === 3, 'mini-boss palette entries');

game.cutscenes = true;
game.start('bossrush', { character: game.save.selectedCharacter });
await run(40);
const BR = game.scenes.top;
assert(top() === 'bossrush' && BR._dialogueAllowed() === false, 'Boss Rush: dialogue not allowed');
assert(BR._queueDialogue('boss') === false && BR.dialogueQueue === null, 'Boss Rush: queueing a dialogue is refused (flow untouched)');
game.start('survival', { character: game.save.selectedCharacter });
await run(40);
assert(top() === 'survival' && game.scenes.top._dialogueAllowed() === false, 'Survival: dialogue not allowed');
game.cutscenes = false;

assert(errors.length === 0, 'zero runtime errors across mini bosses + boss dialogue');
console.log(`errors ${errors.length}`, errors.slice(0, 3));
console.log(`${pass} passed, ${fail} failed`);
process.exit();
