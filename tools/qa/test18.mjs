// Özellik 1 QA: düşman çeşitliliği — Zırhlı Kalkancı, Patlayan, Kancacı; Kısım 2 yerleşimi; bölgesel görünüm varyantları.
process.env.QS = '';
const H = await import('./harness.mjs');
const { boot, run, errors } = H;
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
const { diff } = await import(url('/js/core/Difficulty.js'));
const { sprites } = await import(url('/js/gfx/SpriteFactory.js'));
const { enemyVariantKey, REGION_OF_LEVEL } = await import(url('/js/gfx/sprites/enemySprites.js'));
const { bus } = await import(url('/js/core/EventBus.js'));
const X = CONFIG.ENEMIES_EXTRA;
const load = async (id) => { game.scenes.set('level', { level: id }); await run(30); return game.scenes.top; };

/** Düz bir yerde sakin sahne: tüm mevcut düşmanları temizle. */
const clear = (L) => { for (const e of L.enemies) { e.alive = false; e.removed = true; } L.enemies.length = 0; };
const mkHit = (L, over = {}) => ({
  source: { team: 'player', isProjectile: false }, attacker: { team: 'player', onGround: true, cx: 0, x: 0, w: 10 }, target: null,
  def: { name: 'jab' }, damage: 10, baseDamage: 10, crit: false, dir: 1, knockX: 40, knockY: 0, stun: 0.25,
  hitstop: 0, shake: 0, heavy: false, finisher: false, launcher: false, breaksGuard: false, fromBehind: false, blocked: false,
  x: 0, y: 0, ...over,
});
const ready = async (L, e, frames = 30) => { e.cfg.aggroRange = 0; e.aggro = false; await run(frames); e.invuln = 0; return e; };

// ---------- 1) Spawn / kayıt / sprite / CONFIG ----------
let L = await load('village');
clear(L);
const p = L.player;
const gy = p.bottom;
const types = { shieldbearer: 'Shieldbearer', volatile: 'Volatile', hooker: 'Hooker' };
const spawned = {};
for (const t of Object.keys(types)) {
  const e = L.spawnEnemy(t, p.cx + 140, gy);
  e.aggro = false;
  e.cfg.aggroRange = 0;
  spawned[t] = e;
  assert(e && e.type === t && e.constructor.name === types[t], `${t}: spawnEnemy builds ${types[t]}`);
  assert(sprites.has(`${t}_idle0`) && sprites.has(`${t}_windup`) && sprites.has(`${t}_attack`) && sprites.has(`${t}_hurt`) && sprites.has(`${t}_down`) && sprites.has(`${t}_walk3`), `${t}: idle/walk/windup/attack/hurt/down sprites exist`);
}
assert(spawned.shieldbearer.maxHp === Math.round(X.SHIELDBEARER.HP * diff('ENEMY_HP')), 'shieldbearer HP follows CONFIG x difficulty ENEMY_HP');
assert(spawned.volatile.maxHp === Math.round(X.VOLATILE.HP * diff('ENEMY_HP')) && spawned.hooker.maxHp === Math.round(X.HOOKER.HP * diff('ENEMY_HP')), 'volatile + hooker HP follow CONFIG x difficulty');
assert(CONFIG.SCORE.ENEMY.shieldbearer > 0 && CONFIG.SCORE.ENEMY.volatile > 0 && CONFIG.SCORE.ENEMY.hooker > 0, 'SCORE.ENEMY has all three new types');
await run(40);
for (const t of Object.keys(types)) assert(!spawned[t].sm.is('spawn') && spawned[t].alive, `${t}: leaves spawn state and runs its AI`);

// ---------- 2) Hasar alma / ölme (3 tip) ----------
for (const t of Object.keys(types)) {
  const e = spawned[t];
  e.invuln = 0;
  const hp0 = e.hp;
  const dir = e.facing > 0 ? -1 : 1;   // arkadan vur (Kalkancı'da da tam hasar)
  const ok = e.receiveHit(mkHit(L, { damage: 5, fromBehind: true, dir }));
  assert(ok && e.hp === hp0 - 5, `${t}: takes damage (${hp0} -> ${e.hp})`);
}
const killer = L.spawnEnemy('hooker', p.cx + 200, gy);
await ready(L, killer);
let deadEvt = null;
const onDead = (e) => { if (e.type === 'hooker') deadEvt = e; };
bus.on('enemy:dead', onDead, onDead);
killer.receiveHit(mkHit(L, { damage: 999, fromBehind: true }));
assert(!killer.alive && deadEvt && deadEvt.loot.length > 0, 'hooker: dies on lethal hit and emits enemy:dead with loot');
bus.off && bus.off('enemy:dead', onDead);
const scoreBefore = L.score;
const sbKill = L.spawnEnemy('shieldbearer', p.cx + 230, gy);
await ready(L, sbKill);
sbKill.receiveHit(mkHit(L, { damage: 999, fromBehind: true }));
assert(!sbKill.alive && L.score === scoreBefore + CONFIG.SCORE.ENEMY.shieldbearer, 'shieldbearer: dies and awards SCORE.ENEMY.shieldbearer');
clear(L);

// ---------- 3) Kalkancı savunması ----------
const sb = L.spawnEnemy('shieldbearer', p.cx + 120, gy);
await ready(L, sb);
sb.aggro = false;
sb.facing = -1;
const front = (over) => mkHit(L, { dir: 1, fromBehind: false, ...over });
let hp0 = sb.hp;
sb.receiveHit(front({ damage: 10 }));
const reduced = hp0 - sb.hp;
assert(reduced === Math.max(1, Math.round(10 * X.SHIELDBEARER.FRONT_MULT)) && reduced < 10, `shieldbearer: frontal jab reduced 10 -> ${reduced}`);
assert(!sb.sm.is('hurt', 'air', 'stagger'), 'shieldbearer: frontal light hit does not stagger');
sb.sm.change('chase'); sb.invuln = 0;
hp0 = sb.hp;
sb.receiveHit(front({ damage: 1 }));
assert(hp0 - sb.hp === 1, 'shieldbearer: frontal minimum chip damage is 1');
sb.sm.change('chase'); sb.invuln = 0;
hp0 = sb.hp;
sb.receiveHit(mkHit(L, { damage: 10, fromBehind: true, dir: -1 }));
assert(hp0 - sb.hp === 10, 'shieldbearer: hit from behind deals full damage');
sb.sm.change('chase'); sb.invuln = 0; sb.vx = 0;
hp0 = sb.hp;
sb.receiveHit(front({ damage: 10, breaksGuard: true, heavy: true }));
assert(hp0 - sb.hp === 10 && sb.sm.is('stagger'), 'shieldbearer: guard-breaking heavy hit deals full damage and staggers');
sb.sm.change('chase'); sb.invuln = 0;
hp0 = sb.hp;
sb.receiveHit(front({ damage: 10, attacker: { team: 'player', onGround: false, cx: 0, x: 0, w: 10 } }));
assert(hp0 - sb.hp === 10 && sb.sm.is('stagger'), 'shieldbearer: jumping strike from above breaks the shield (full damage + stagger)');
sb.sm.change('chase'); sb.invuln = 0;
hp0 = sb.hp;
sb.receiveHit(front({ damage: 10, source: { team: 'player', isProjectile: true } }));
assert(hp0 - sb.hp < 10, 'shieldbearer: frontal projectile also reduced');
sb.sm.change('stagger'); sb.invuln = 0;
hp0 = sb.hp;
sb.receiveHit(front({ damage: 10 }));
assert(hp0 - sb.hp === 10, 'shieldbearer: staggered (shield down) takes full damage from the front');
clear(L);

// ---------- 4) Şok dalgası ----------
// Oyuncu solda, kalkancı sağda ve sola bakıyor
const placeDuel = async (gap) => {
  clear(L);
  p.invuln = 0; p.hp = p.maxHp; p.sm.change('idle');
  const e = L.spawnEnemy('shieldbearer', p.cx + gap, gy);
  await ready(L, e);
  e.aggro = false; e.facing = -1; e.cooldown = 99;
  return e;
};
let wv = await placeDuel(60);
p.hp = p.maxHp; p.invuln = 0;
const hpG = p.hp;
wv.sm.change('slam');
await run(2);
assert(!!wv.wave && wv.extraSources.length > 0, 'shieldbearer slam spawns a shockwave source');
await run(45);
assert(p.hp < hpG, `shockwave damages grounded player (${hpG} -> ${p.hp})`);
assert(p.sm.is('stun') || p.stunTime > 0, 'shockwave stuns grounded player (stun state)');
assert(p.sm.is('stun') && p.moveLock === 0, 'stunned player has input locked (moveLock 0)');
const xStun = p.x;
H.key('KeyD'); await run(10); H.key('KeyD', 'keyup');
assert(Math.abs(p.x - xStun) < 1.5 || p.sm.is('stun'), 'stunned player cannot run');
await run(Math.ceil((X.SHIELDBEARER.SLAM_STUN + 0.3) * 60));
assert(!p.sm.is('stun'), 'stun ends after SLAM_STUN seconds');

// Havadaki oyuncu: dalga değmez
wv = await placeDuel(60);
p.hp = p.maxHp; p.invuln = 0;
const hpA = p.hp;
wv.sm.change('slam');
const airY = gy - 56 - p.h;
for (let i = 0; i < 40; i++) {
  p.y = airY; p.prevY = airY; p.vy = 0; p.onGround = false; p.platform = null;
  await run(1);
}
assert(p.hp === hpA && !p.sm.is('stun'), 'airborne player is not hit or stunned by the shockwave');
p.vy = 0;
await run(40);
clear(L);

// Doğrudan kural: yerdeyken stun, havadayken yalnız hasar
p.invuln = 0; p.hp = p.maxHp; p.sm.change('idle'); await run(70);
const waveDef = { name: 'shieldWave', damage: 9, playerStun: 1.0, radial: true, knockX: 80, knockY: 0, stun: 0.3 };
p.onGround = true; p.invuln = 0;
p.receiveHit({ ...mkHit(L, { damage: 9 }), def: waveDef, source: { team: 'enemy', originX: p.cx + 30 }, attacker: null });
assert(p.sm.is('stun'), 'Player.receiveHit: def.playerStun on ground -> stun');
p.sm.change('idle'); await run(70); p.invuln = 0;
p.onGround = false; p.y -= 40; p.prevY = p.y;
p.receiveHit({ ...mkHit(L, { damage: 9 }), def: waveDef, source: { team: 'enemy', originX: p.cx + 30 }, attacker: null });
assert(!p.sm.is('stun'), 'Player.receiveHit: def.playerStun while airborne -> no stun');
p.sm.change('idle'); await run(90); p.invuln = 0; p.hp = p.maxHp;

// ---------- 5) Patlayan ----------
clear(L);
p.invuln = 0; p.hp = p.maxHp; p.sm.change('idle'); await run(10);
const vol = L.spawnEnemy('volatile', p.cx + 24, gy);
const thug = L.spawnEnemy('thug', p.cx + 44, gy);
await ready(L, vol);
await ready(L, thug, 5);
vol.aggro = false; thug.aggro = false; vol.cooldown = 99; thug.cooldown = 99;
thug.hp = 20;
const far = L.spawnEnemy('thug', p.cx + 300, gy);
await ready(L, far, 5);
far.aggro = false; far.cooldown = 99;
const farHp = far.hp;
const pHp = p.hp;
const envBefore = L.stats.envKo || 0;
const scoreV = L.score;
let blasts = 0;
const onBlast = () => { blasts++; };
bus.on('enemy:blast', onBlast, onBlast);
vol.receiveHit(mkHit(L, { damage: 999, fromBehind: true }));
assert(!vol.alive && vol.fuse > 0 && !vol.exploded, 'volatile: dies and starts a fuse (not yet exploded)');
assert(L.score === scoreV + CONFIG.SCORE.ENEMY.volatile, 'volatile: kill score awarded at death');
await run(30);
assert(!vol.exploded && blasts === 0 && thug.hp === 20 && p.hp === pHp, 'volatile: no blast during the first 0.5 s');
await run(Math.ceil(X.VOLATILE.FUSE * 60) - 20);
assert(vol.exploded && blasts === 1, 'volatile: explodes after the 0.7 s fuse (enemy:blast emitted)');
assert(p.hp < pHp, `volatile: blast damages the player in radius (${pHp} -> ${p.hp})`);
assert(thug.hp < 20 || !thug.alive, 'volatile: blast damages nearby enemies');
assert(!thug.alive && (L.stats.envKo || 0) === envBefore + 1, 'volatile: enemy killed by blast counts as environment KO');
assert(far.hp === farHp, 'volatile: enemy outside the radius is untouched');
await run(30);
assert(vol.removed || L.enemies.indexOf(vol) === -1, 'volatile: removed after the blast');
bus.off && bus.off('enemy:blast', onBlast);
clear(L);

// Canlı Patlayan oyuncuya koşar ve kendini sallar (telegraph)
p.invuln = 0; p.hp = p.maxHp; p.sm.change('idle'); await run(40);
const v2 = L.spawnEnemy('volatile', p.cx + 110, gy);
await ready(L, v2);
v2.aggro = true; v2.cooldown = 0;
let sawShake = false;
for (let i = 0; i < 160 && !sawShake; i++) { await run(1); if (v2.sm.is('shake')) sawShake = true; }
assert(sawShake && v2.telegraph > 0, 'live volatile runs at the player and shakes (telegraph)');
clear(L);

// ---------- 6) Kancacı ----------
const aim = async (gap) => {
  clear(L);
  p.invuln = 0; p.hp = p.maxHp; p.sm.change('idle'); await run(60);
  const e = L.spawnEnemy('hooker', p.cx + gap, gy);
  await ready(L, e);
  e.aggro = true; e.cooldown = 0; e.facing = -1;
  return e;
};
let hk = await aim(100);
p.facing = -1;
p.invuln = 0;   // önceki vuruşun dokunulmazlık süresi kanca hasarını yutmasın (kararsızlık düzeltmesi)
const hpH = p.hp;
const x0 = p.cx;
hk.sm.change('aim');
await run(8);
assert(hk.telegraph > 0, 'hooker: windup shows a telegraph before throwing');
let sawHook = false;
for (let i = 0; i < 90 && !sawHook; i++) { p.invuln = 0; await run(1); if (hk.hook) sawHook = true; }
assert(sawHook, 'hooker: throws a chain hook after the windup');
let hooked = false;
let faceOk = false;
for (let i = 0; i < 60; i++) {
  if (!hooked) p.invuln = 0;   // kanca isabet edene kadar dokunulmazlık hasarı yutmasın
  await run(1);
  if (p.sm.is('hooked')) { hooked = true; if (p.facing === 1) faceOk = true; }
}
assert(hooked, 'hook hit puts the player in the hooked state');
assert(p.hp < hpH, `hook deals small damage (${hpH} -> ${p.hp})`);
assert(faceOk, 'hooked player is turned to face the hooker');
assert(p.cx > x0 + 20 && Math.abs(hk.cx - p.cx) < 100 - 20, `hook pulls the player toward the hooker (${Math.round(hk.cx - p.cx)} px left)`);
await run(150);
assert(p.hp < hpH - X.HOOKER.HOOK_DAMAGE, `hooker follows up with a melee strike (${p.hp}/${hpH})`);

// Zıplayarak engellenir
hk = await aim(110);
const hpJ = p.hp;
hk.sm.change('aim');
const jy = gy - 40 - p.h;
for (let i = 0; i < 150; i++) {
  if (hk.hook || hk.sm.is('aim', 'throw')) { p.y = jy; p.prevY = jy; p.vy = 0; p.onGround = false; p.platform = null; }
  await run(1);
}
assert(p.hp === hpJ && !p.sm.is('hooked'), 'jumping over the hook avoids it');

// Eğilerek engellenir (hurtbox kancanın altında)
hk = await aim(110);
const hpC = p.hp;
hk.sm.change('aim');
let crouchOk = true;
H.key('KeyS');
await run(4);
const crouched = p.crouching;
for (let i = 0; i < 150 && !(hk.hook && hk.hook.mode === 'back'); i++) {
  await run(1);
  if (p.sm.is('hooked')) crouchOk = false;
}
H.key('KeyS', 'keyup');
await run(2);
assert(crouched && crouchOk && p.hp === hpC, 'crouching hurtbox is below the hook line (hook misses)');

// Kancacıya vurmak atışı iptal eder
hk = await aim(110);
const hpI = p.hp;
hk.sm.change('aim');
await run(20);
hk.receiveHit(mkHit(L, { damage: 4, fromBehind: false, dir: -1, knockX: 60 }));
await run(40);
assert(!hk.hook && p.hp === hpI && !p.sm.is('hooked'), 'hitting the hooker mid-windup cancels the throw');

// Uçurum güvenliği: çukur yönünde zemin yoksa çekme durur
const Lh = await load('harbor');
clear(Lh);
const ph = Lh.player;
ph.x = 14.6 * TS - ph.w / 2; ph.prevX = ph.x;
await run(30);
assert(ph._groundAhead(-1) === true, 'groundAhead: solid floor behind the player');
ph.x = 14.9 * TS - ph.w / 2;
assert(ph._groundAhead(1) === false, 'groundAhead: no floor over the harbor gap -> pull stops at the edge');
// Ortam KO ve kanca çekimi birlikte: çekilme yönü çukur olmayan kancacı
clear(Lh);

// ---------- 7) Kısım 2 yerleşimi ----------
const NEW = new Set(['shieldbearer', 'volatile', 'hooker']);
const placed = {};
for (const id of ['desert', 'harbor', 'glacier', 'neoncity', 'volcano', 'biolab', 'station', 'omega']) {
  const S = await load(id);
  const found = new Set();
  for (const a of S.arenas) for (const w of a.waves) for (const en of w) if (NEW.has(en.type)) found.add(en.type);
  if (id === 'volcano') {
    for (const ev of ['riders1', 'riders2']) {
      S.level.featureEvents[ev].run(S);
    }
    for (const e of S.enemies) if (NEW.has(e.type)) found.add(e.type);
  }
  placed[id] = [...found];
  // Volkanik Maden: vagona atlayan düşmanlar kullanıcı isteğiyle tek sıradan düşmana indirildi (yeni tür yok)
  if (id === 'volcano') continue;
  assert(found.size >= 2, `Part 2 level ${id}: uses >= 2 new enemy types (${[...found].join(', ')})`);
}
const F = await load('factory');
let factoryNew = 0;
for (const a of F.arenas) for (const w of a.waves) for (const en of w) if (NEW.has(en.type)) factoryNew++;
assert(factoryNew >= 1, 'Part 1 factory has an intro placement of a new enemy');
void placed;

// ---------- 8) Bölgesel varyantlar ----------
const regions = { desert: 'desert', harbor: 'harbor', glacier: 'glacier', neoncity: 'neoncity', volcano: 'volcano', biolab: 'biolab' };
assert(Object.keys(REGION_OF_LEVEL).length >= 6, 'region table maps at least 6 levels');
const base = await load('village');
const baseStats = {};
for (const t of ['thug', 'gunner', 'brute']) {
  const e = base.spawnEnemy(t, base.player.cx + 100, base.player.bottom);
  baseStats[t] = { hp: e.maxHp, speed: e.cfg.speed, sprite: e.cfg.sprite };
  assert(e.cfg.sprite === t, `village ${t} keeps the original sprite key`);
}
for (const [lvl, reg] of Object.entries(regions)) {
  const S = await load(lvl);
  for (const t of ['thug', 'gunner', 'brute']) {
    const e = S.spawnEnemy(t, S.player.cx + 100, S.player.bottom);
    const key = `${t}@${reg}`;
    if (t === 'thug') {
      assert(e.cfg.sprite === key && enemyVariantKey(t, lvl) === key, `${lvl}: ${t} uses variant sprite key ${key}`);
      assert(sprites.has(`${key}_idle0`) && sprites.has(`${key}_walk2`) && sprites.has(`${key}_windup`) && sprites.has(`${key}_attack`) && sprites.has(`${key}_hurt`) && sprites.has(`${key}_down`), `${lvl}: ${key} sprite set built`);
    } else {
      assert(e.cfg.sprite === key, `${lvl}: ${t} -> ${key}`);
    }
    assert(e.maxHp === baseStats[t].hp && e.cfg.speed === baseStats[t].speed, `${lvl}: ${t} gameplay values unchanged by the variant`);
  }
  await run(40);
}
const SV = await load('station');
const e0 = SV.spawnEnemy('thug', SV.player.cx + 80, SV.player.bottom);
assert(e0.cfg.sprite === 'thug' && enemyVariantKey('champion', 'desert') === null, 'unmapped level / boss types keep original sprites');

// ---------- 9) Hayatta Kalma havuzu ----------
game.scenes.set('survival', { character: 'rook' });
await run(30);
const sv = game.scenes.top;
const pool = sv._poolForWave ? sv._poolForWave(6) : [];
assert(['shieldbearer', 'volatile', 'hooker'].every((t) => pool.includes(t)), 'survival pool (wave 6) includes the new enemies');
for (const t of ['shieldbearer', 'volatile', 'hooker']) {
  const e = sv.spawnEnemy(t, 12 * TS, 12 * TS, {});
  assert(e && e.alive, `survival: ${t} spawns without error`);
}
await run(240);

console.log('errors', errors.length, errors.slice(0, 3));
assert(errors.length === 0, 'zero runtime errors');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
