// Özellik 2+3 QA: yerden alınan yakın dövüş silahları + etkileşimli ortam öğeleri (varil, avize, elektrikli su).
process.env.QS = '';
const H = await import('./harness.mjs');
const { boot, run, errors, tap } = H;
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
const { bus } = await import(url('/js/core/EventBus.js'));
const { PAL, MELEE_PAL, ENV_PAL } = await import(url('/js/gfx/Palette.js'));
const { ATTACKS } = await import(url('/js/combat/Hitbox.js'));
const { meleeDef, MELEE_ORDER } = await import(url('/js/combat/MeleeWeapons.js'));
const { PLACEMENTS, validatePlacement } = await import(url('/js/world/Placements.js'));
const { Level } = await import(url('/js/world/Level.js'));
const { LEVELS } = await import(url('/js/world/LevelList.js'));
const { isSolid, isOneWay } = await import(url('/js/world/Tiles.js'));
const M = CONFIG.MELEE_WEAPONS;
// Yerden alınan silahlar oyunda kapalı (EnvProps.FLOOR_WEAPONS.enabled=false); bu test mekaniği yine de doğrular
(await import(url('/js/world/EnvProps.js'))).FLOOR_WEAPONS.enabled = true;
const E = CONFIG.ENV_PROPS;

const ev = (name) => { const arr = []; bus.on(name, (e) => arr.push(e), arr); return arr; };
const load = async (id) => { game.scenes.set('level', { level: id }); await run(30); return game.scenes.top; };
const quiet = (L) => { for (const a of L.arenas) a.state = 'cleared'; };
const clear = (L) => { for (const e of L.enemies) { e.alive = false; e.removed = true; } L.enemies.length = 0; };
const stand = (L, tx, row) => {
  const p = L.player;
  p.x = tx * TS + 8 - p.w / 2; p.y = row * TS - p.h - 0.5; p.vx = 0; p.vy = 0; p.onGround = false; p.facing = 1;
};
const reset = async (L, tx = 4, row = 12) => {
  const p = L.player;
  clear(L);
  p.alive = true; p.hp = p.maxHp; p.invuln = 0; p.melee = null; p.carry = null;
  p.sm.change('idle');
  stand(L, tx, row);
  Object.defineProperty(p, 'critChance', { get: () => 0, configurable: true });
  L.combo.break();
  L.env.weapons.length = 0;
  for (const b of L.env.barrels) b.state = 'broken';
  await run(14);
};
const mkEnemy = async (L, type, cx, hp = 999) => {
  const e = L.spawnEnemy(type, cx, L.player.bottom);
  e.cfg.aggroRange = 0; e.aggro = false;
  await run(30);
  e.invuln = 0; e.aggro = false; e.hp = e.maxHp = hp; e.cooldown = 99;
  return e;
};
const place = (e, x) => { e.x = x; e.prevX = x; e.vx = 0; e.invuln = 0; };
const swing = async () => { await tap('KeyJ', 2); await run(36); };

// ---------- 1) CONFIG / palet / tanımlar ----------
assert(MELEE_ORDER.length >= 4 && MELEE_ORDER.length === 5, `CONFIG.MELEE_WEAPONS has ${MELEE_ORDER.length} types`);
const reach = (id) => M.TYPES[id].BOX_FX + M.TYPES[id].REACH_W;
const jabReach = ATTACKS.jab.box.fx + ATTACKS.jab.box.w;
assert(MELEE_ORDER.every((id) => reach(id) > jabReach && M.TYPES[id].DAMAGE > ATTACKS.jab.damage && M.TYPES[id].DURABILITY > 0 && M.TYPES[id].LABEL), 'every weapon out-reaches and out-damages the bare jab and has durability + label');
assert(reach('ice') > reach('pipe') && M.TYPES.ice.TOTAL < M.TYPES.pipe.TOTAL && M.TYPES.ice.DURABILITY < M.TYPES.pipe.DURABILITY, 'ice sword: longer reach, faster, more fragile than the pipe');
assert(M.TYPES.bat.KNOCK_X > M.TYPES.pipe.KNOCK_X && M.TYPES.bat.BOX_H > M.TYPES.pipe.BOX_H && M.TYPES.bat.DURABILITY < M.TYPES.pipe.DURABILITY, 'bat: higher knockback, taller arc, less durable than the pipe');
assert(MELEE_ORDER.every((id) => MELEE_PAL[id] && MELEE_PAL[id].main && MELEE_PAL[id].spark) && ENV_PAL.barrel && ENV_PAL.explosive && ENV_PAL.chandelier && ENV_PAL.puddle, 'Palette has MELEE_PAL for every weapon and ENV_PAL for the props');
assert(E.BARREL.EXPLOSIVE.RADIUS > 0 && E.CHANDELIER.DAMAGE > E.BARREL.DAMAGE && E.PUDDLE.WARN > 0.5, 'ENV_PROPS constants present (puddle warning > 0.5 s)');
const sd = meleeDef('pipe', 'jab');
assert(sd.weapon === 'pipe' && sd.next === 'cross' && meleeDef('pipe', 'cross').next === 'kick' && Object.isFrozen(sd), 'meleeDef builds frozen jab/cross swings that chain into the kick');

// ---------- 2) Alma / değiştirme / HUD ----------
let L = await load('village');
quiet(L);
let p = L.player;
await reset(L);
const gy = p.bottom;
const picks = ev('melee:pickup');
L.env.spawnWeapon('pipe', p.cx, p.bottom, { settled: true });
await run(6);
assert(p.melee && p.melee.id === 'pipe' && p.melee.dur === M.TYPES.pipe.DURABILITY && L.env.weapons.length === 0, 'walking onto a floor weapon with empty hands picks it up (full durability)');
assert(picks.length === 1 && L.toast && L.toast.text === 'BORU ALINDI', 'pickup emits melee:pickup and shows the Turkish toast');
await run(3);
assert(L.hud.meleeShown && L.hud.meleeShown.id === 'pipe' && L.hud.meleeShown.ratio === 1 && L.hud.meleeShown.label === 'BORU', 'HUD shows the held weapon with a full durability bar');
L.env.spawnWeapon('bat', p.cx, p.bottom, { settled: true });
await run(8);
assert(p.melee.id === 'pipe', 'a second weapon is NOT auto-picked while hands are full');
assert(L.env.prompt() && L.env.prompt().label === 'DEGISTIR', 'prompt offers DEGISTIR (swap) over the second weapon');
await tap('KeyW'); await run(4);
assert(p.melee.id === 'bat' && L.env.weapons.length === 1 && L.env.weapons[0].id === 'pipe' && L.env.weapons[0].regrab > 0, 'W swaps weapons: old one stays on the floor (short regrab delay)');
await run(6);
assert(p.melee.id === 'bat', 'the dropped weapon is not instantly re-grabbed');
assert(p.sm.is('idle') && !p.sm.is('jump'), 'W never makes the player jump');
await reset(L);
assert(L.hud.meleeShown === null || (await run(2), L.hud.meleeShown === null), 'HUD hides the weapon slot when empty-handed');

// ---------- 3) Vuruş: hasar + menzil farkı ----------
const hits = ev('combat:hit');
const trial = async (id, gap, rightEdge = false) => {
  await reset(L);
  if (id) p.giveMelee(id);
  const e = await mkEnemy(L, 'thug', p.cx + 200);
  place(e, rightEdge ? p.cx + gap - e.w : p.cx + gap);
  hits.length = 0;
  await swing();
  const h = hits.find((x) => x.target === e);
  const out = { hit: !!h, h, e };
  clear(L);
  return out;
};
const bare26 = await trial(null, 26);
assert(!bare26.hit, 'bare jab does NOT reach an enemy 26 px away');
const pipe26 = await trial('pipe', 26);
assert(pipe26.hit && pipe26.h.def.weapon === 'pipe', 'pipe reaches the same enemy at 26 px');
const bare0 = await trial(null, 8);
const pipe0 = await trial('pipe', 8);
assert(bare0.hit && pipe0.hit && pipe0.h.baseDamage === meleeDef('pipe', 'jab').damage && pipe0.h.baseDamage > bare0.h.baseDamage, `weapon swing deals more damage (${pipe0.h.baseDamage} vs jab ${bare0.h.baseDamage})`);
assert(pipe0.h.damage === Math.max(1, Math.round(pipe0.h.baseDamage * p.damageMult * 1)), 'weapon hit damage uses the normal damage multiplier path');
const pipe38 = await trial('pipe', 38);
const ice38 = await trial('ice', 38);
assert(!pipe38.hit && ice38.hit, 'ice sword reaches 38 px where the pipe cannot');
const batBack = await trial('bat', 0, true);
const pipeBack = await trial('pipe', 0, true);
assert(batBack.hit && !pipeBack.hit, 'bat arc also sweeps slightly behind the player; pipe does not');
const knockBat = await trial('bat', 8);
const knockPipe = await trial('pipe', 8);
assert(Math.abs(knockBat.h.knockX) > Math.abs(knockPipe.h.knockX), 'bat knocks back harder than the pipe');
assert(knockBat.h.hitstop >= CONFIG.COMBAT.HITSTOP_LIGHT && pipe0.h.shake > CONFIG.COMBAT.SHAKE_LIGHT * 0.5, 'weapon hits carry hit-stop and screen-shake values');
const wrench = await trial('wrench', 8);
assert(wrench.h.breaksGuard === true, 'wrench breaks guards');

// Kombo zinciri: jab + cross silahla, 3. vuruş normal tekme
await reset(L);
p.giveMelee('pipe');
const atk = ev('player:attack');
atk.length = 0;
for (let i = 0; i < 3; i++) { await tap('KeyJ', 2); await run(5); }
await run(40);
const names = atk.map((a) => `${a.name}${a.weapon ? '*' : ''}`).join(',');
assert(names === 'jab*,cross*,kick', `combo chain: weapon jab, weapon cross, then normal kick (${names})`);
await reset(L);
p.giveMelee('pipe');
atk.length = 0;
H.key('KeyW'); await run(2);
await tap('KeyJ', 2); await run(30);
H.key('KeyW', 'keyup'); await run(10);
assert(atk.length >= 1 && atk[0].name === 'uppercut' && !atk[0].weapon, 'aimed uppercut stays a normal (non-weapon) heavy move');
await reset(L);
p.giveMelee('pipe');
atk.length = 0;
const shoots = ev('player:shoot');
await tap('KeyK', 2); await run(20);
assert(shoots.length >= 1 && p.melee && p.melee.id === 'pipe', 'throwable weapons (K) still work while holding a melee weapon');

// ---------- 4) Dayanıklılık ve kırılma ----------
await reset(L);
p.giveMelee('pipe', 2);
const breaks = ev('melee:break');
const e1 = await mkEnemy(L, 'thug', p.cx + 200);
place(e1, p.cx + 10);
await swing();
assert(p.melee && p.melee.dur === 1, 'one connecting swing costs 1 durability (2 -> 1)');
await run(2);
assert(L.hud.meleeShown && L.hud.meleeShown.ratio < 0.2, 'HUD durability bar shrinks with use');
place(e1, p.cx + 10);
const parts0 = L.particles.count;
atk.length = 0;
let sawBreak = false;
let partsAfter = 0;
let toastBreak = false;
L.toast = null; L.toastQueue = [];
H.key('KeyJ'); await run(2); H.key('KeyJ', 'keyup');
for (let i = 0; i < 40; i++) {
  await run(1);
  if (!p.melee && !sawBreak) { sawBreak = true; partsAfter = L.particles.count; toastBreak = !!(L.toast && L.toast.text === 'SILAH KIRILDI!'); }
}
assert(sawBreak && breaks.length === 1 && breaks[0].id === 'pipe', 'weapon breaks at 0 durability: melee:break event + leaves the hand');
assert(partsAfter > parts0 && toastBreak, 'break spawns scattered pieces and shows SILAH KIRILDI!');
assert(L.env.weapons.length === 0, 'a broken weapon does not remain on the floor');
// Hasar alınca düşürme
await reset(L);
p.giveMelee('wrench', 5);
p.takeDamage(M.DROP_DAMAGE - 3, p.cx + 10);
await run(4);
assert(p.melee && p.melee.id === 'wrench', 'small damage keeps the weapon');
p.invuln = 0;
p.takeDamage(M.DROP_DAMAGE + 3, p.cx + 10);
await run(4);
assert(!p.melee && L.env.weapons.length === 1 && L.env.weapons[0].id === 'wrench' && L.env.weapons[0].dur === 5, 'heavy damage drops the weapon (stays on the floor with its durability)');
await run(12);
assert(!p.melee, 'dropped weapon waits for its regrab delay');
p.sm.change('idle'); p.invuln = 0;
await run(Math.ceil(M.REGRAB_DELAY * 60) + 40);
assert(p.melee && p.melee.id === 'wrench' && p.melee.dur === 5, 'dropped weapon can be picked up again with remaining durability');

// ---------- 5) Buz kılıcı yavaşlatması ----------
const ice = await trial('ice', 12);
assert(ice.hit && ice.e.slowTime > 0 && ice.e.slowMult === M.TYPES.ice.SLOW_MULT, 'ice sword hit slows the enemy (slowTime + slowMult set)');
await reset(L, 50, 12);
const fast = await mkEnemy(L, 'thug', p.cx - 110);
const slow = await mkEnemy(L, 'thug', p.cx + 110);
fast.aggro = true; slow.aggro = true; fast.cooldown = 99; slow.cooldown = 99;
slow.applySlow(4, 0.4);
const fx0 = fast.x; const sx0 = slow.x;
await run(45);
const df = Math.abs(fast.x - fx0); const ds = Math.abs(slow.x - sx0);
assert(df > 8 && ds < df * 0.7, `frozen enemy moves slower (${ds.toFixed(1)} px vs ${df.toFixed(1)} px)`);
await run(Math.ceil(4 / 0.4 * 60 * 0.2));
slow.slowTime = 0.01; await run(5);
assert(slow.slowTime === 0, 'slow wears off');
clear(L);

// ---------- 6) Varil ----------
await reset(L);
const picksB = ev('barrel:pick');
const throwsB = ev('barrel:throw');
const envKo = ev('enemy:envko');
const farB = L.env.spawnBarrel(p.cx + 80, p.bottom, false);
const nearB = L.env.spawnBarrel(p.cx + 14, p.bottom, false);
await run(20);
assert(L.env.prompt() && L.env.prompt().label === 'VARIL AL', 'prompt offers VARIL AL near a barrel');
await tap('KeyW'); await run(4);
assert(p.carry === nearB && nearB.state === 'carried' && farB.state === 'idle' && picksB.length === 1, 'W picks up the nearest barrel only');
assert(nearB.y + nearB.h <= p.y + 2, 'carried barrel is held above the player');
const spd0 = p.x;
H.key('KeyD'); await run(20); H.key('KeyD', 'keyup');
assert(p.x - spd0 > 5 && p.x - spd0 < CONFIG.PLAYER.RUN_SPEED * 0.45 * 1.05, 'carrying slows the player but allows walking');
await run(10);
const target = await mkEnemy(L, 'thug', p.cx + 200, 6);
place(target, p.cx + 90);
const koBefore = L.stats.envKo || 0;
const scoreBefore = L.score;
await tap('KeyJ', 2);
assert(!p.carry && nearB.state === 'flying' && throwsB.length === 1, 'punch key throws the carried barrel');
await run(70);
assert(!target.alive, 'thrown barrel kills the weakened enemy');
assert((L.stats.envKo || 0) === koBefore + 1 && envKo.some((k) => k.enemy === target && k.kind === 'barrel'), 'enemy killed by the barrel counts as ENV KO (enemy:envko)');
assert(L.score >= scoreBefore + CONFIG.SCORE.ENV_KO + CONFIG.SCORE.ENEMY.thug, 'ENV KO score bonus added');
// Hasar + yere düşürme (canlı kalan düşman)
await reset(L);
const brl = L.env.spawnBarrel(p.cx + 14, p.bottom, false);
await run(14);
await tap('KeyW'); await run(3);
const tank = await mkEnemy(L, 'thug', p.cx + 200, 500);
place(tank, p.cx + 70);
const hp0 = tank.hp;
await tap('KeyJ', 2);
let sawDown = false;
for (let i = 0; i < 50; i++) { await run(1); if (tank.sm.is('air', 'down')) sawDown = true; }
assert(tank.hp === hp0 - E.BARREL.DAMAGE && sawDown, `thrown barrel damages (${E.BARREL.DAMAGE}) and knocks the enemy down`);
// Vurulunca yuvarlanır
await reset(L);
const roll = L.env.spawnBarrel(p.cx + 14, p.bottom, false);
await run(14);
await tap('KeyJ', 2); await run(10);
assert(roll.state === 'flying' && roll.vx > 0, 'punching an idle barrel sends it rolling');
await run(Math.ceil((E.BARREL.ROLL_LIFE + 1) * 60));
assert(roll.state !== 'flying', 'rolling barrel eventually settles or breaks');
// Dükkân / kapı W'si bozulmadı
await reset(L);
const shop = L.level.shops[0];
p.x = shop.x - p.w / 2; p.y = shop.y - p.h - 0.5; p.vx = 0; p.vy = 0; p.onGround = false;
L.env.spawnBarrel(shop.x + 8, shop.y, false);
await run(18);
await tap('KeyW'); await run(4);
assert(game.scenes.top.name === 'shop' && !p.carry, 'W next to the shop still opens the shop (barrel not picked up)');
game.scenes.set('level', { level: 'village' }); await run(30);
L = game.scenes.top; p = L.player;
await reset(L);
const exitD = L.level.exit;
p.x = exitD.x + exitD.w / 2 - p.w / 2; p.y = exitD.y + exitD.h - p.h - 1; p.vx = 0; p.vy = 0; p.onGround = false;
L.env.spawnBarrel(exitD.x + exitD.w / 2 + 6, exitD.y + exitD.h, false);
await run(18);
await tap('KeyW'); await run(4);
assert(!p.carry && (L.leaving || (L.toast && L.toast.text.startsWith('KILITLI'))), 'W at the exit door still works (enter or locked message), barrel ignored');

// ---------- 7) Patlayıcı varil ----------
await reset(L);
const blasts = ev('barrel:blast');
const ex1 = L.env.spawnBarrel(p.cx + 150, p.bottom, true);
await run(14);
const near = await mkEnemy(L, 'thug', ex1.cx + 14, 10);
const near2 = await mkEnemy(L, 'thug', ex1.cx - 20, 500);
const farE = await mkEnemy(L, 'thug', ex1.cx + 260, 500);
place(near, ex1.cx + 14); place(near2, ex1.cx - 28); place(farE, ex1.cx + 200);
const farHp = farE.hp; const n2Hp = near2.hp;
const koB2 = L.stats.envKo || 0;
const pHp0 = p.hp;
L.env.explode(ex1);
await run(8);
assert(blasts.length === 1 && blasts[0].radius === E.BARREL.EXPLOSIVE.RADIUS, 'explosive barrel emits barrel:blast with its radius');
assert(!near.alive && (L.stats.envKo || 0) === koB2 + 1, 'enemy killed by the blast counts as ENV KO');
assert(near2.hp < n2Hp && n2Hp - near2.hp === E.BARREL.EXPLOSIVE.DAMAGE, `blast deals ${E.BARREL.EXPLOSIVE.DAMAGE} to enemies in radius`);
assert(farE.hp === farHp, 'enemy outside the blast radius is untouched');
assert(p.hp === pHp0, 'player outside the radius is unharmed');
// Oyuncuya hasar zorluk çarpanından geçer
const X = E.BARREL.EXPLOSIVE;
const dmgAt = async (mode) => {
  setDifficulty(mode);
  await reset(L);
  const b = L.env.spawnBarrel(p.cx + 8, p.bottom, true);
  await run(14);
  p.invuln = 0;
  const h0 = p.hp;
  L.env.explode(b);
  await run(6);
  const lost = h0 - p.hp;
  const expect = Math.max(1, Math.round(X.DAMAGE * (X.PLAYER_DAMAGE / X.DAMAGE) * diff('ENEMY_DAMAGE')));
  return { lost, expect };
};
const dEasy = await dmgAt('easy');
const dHard = await dmgAt('extreme');
setDifficulty('normal');
const dNorm = await dmgAt('normal');
assert(dNorm.lost === dNorm.expect && dEasy.lost === dEasy.expect && dHard.lost === dHard.expect, `blast damage to the player follows difficulty (easy ${dEasy.lost}, normal ${dNorm.lost}, extreme ${dHard.lost})`);
assert(dHard.lost > dEasy.lost, 'harder difficulty -> more environment damage to the player');
// Mermiyle patlar, zincirleme
await reset(L);
const c1 = L.env.spawnBarrel(p.cx + 120, p.bottom, true);
const c2 = L.env.spawnBarrel(p.cx + 136, p.bottom, true);
await run(14);
blasts.length = 0;
const sr = { team: 'player', isProjectile: true };
c1.receiveHit({ source: sr, dir: 1, damage: 5 });
await run(30);
assert(blasts.length === 2 && c2.state === 'broken', 'shooting an explosive barrel detonates it and chains to the next one');

// ---------- 8) Avize ----------
let C = await load('castle');
L = C; p = L.player;
quiet(L);
assert(L.env.chandeliers.length >= 3 && L.env.skipped === 0, `castle has chandeliers (${L.env.chandeliers.length}) and no skipped placements`);
const warns = ev('chandelier:warn');
const falls = ev('chandelier:fall');
const lands = ev('chandelier:land');
await reset(L, 4, 12);
const ch0 = L.env.chandeliers[0];
assert(ch0.state === 'hang' && ch0.ceilY < ch0.by && ch0.by < ch0.floorY, 'chandelier hangs between ceiling and floor');
p.x = ch0.cxPix - 16 - p.w / 2; p.y = ch0.floorY - p.h - 0.5; p.vx = 0; p.vy = 0; p.onGround = false; p.facing = 1;
await run(12);
await tap('KeyJ', 2);
await run(4);
assert(ch0.state === 'warn' && warns.length === 1, 'hitting the chandelier rope with a normal jab starts the warning (chain shakes)');
let sawFall = false;
for (let i = 0; i < 90; i++) { await run(1); if (ch0.state === 'fall') sawFall = true; }
assert(sawFall && falls.length === 1 && lands.length === 1 && ch0.state === 'wreck', 'chandelier falls and lands: warn -> fall -> wreck (single use)');
assert(!ch0.trigger() && !ch0.receiveHit({}) && !L.env.targets().includes(ch0), 'a fallen chandelier cannot be triggered again and is no longer a target');
// Altındaki düşman ölür
await reset(L, 4, 28);
const ch1 = L.env.chandeliers.find((c) => c.floorY === 28 * TS);
const under = await mkEnemy(L, 'thug', ch1.cxPix, 30);
const bystander = await mkEnemy(L, 'thug', ch1.cxPix + 120, 200);
place(under, ch1.cxPix - under.w / 2); place(bystander, ch1.cxPix + 120);
p.x = ch1.cxPix + 170; p.y = 28 * TS - p.h - 0.5; p.onGround = false; p.vy = 0;
const byHp = bystander.hp;
const koC = L.stats.envKo || 0;
ch1.trigger();
await run(100);
assert(!under.alive && (L.stats.envKo || 0) === koC + 1 && envKo.some((k) => k.enemy === under && k.kind === 'chandelier'), 'enemy under the falling chandelier dies and counts as ENV KO');
assert(bystander.hp === byHp, 'enemy away from the chandelier is untouched');
assert(p.hp === p.maxHp, 'player away from the chandelier is unharmed');
// Oyuncu altındaysa adil uyarı + zorluk çarpanlı hasar
await reset(L, 4, 28);
const ch2 = L.env.chandeliers.find((c) => c !== ch1 && c.floorY === 28 * TS && c.state === 'hang');
p.x = ch2.cxPix - p.w / 2; p.y = 28 * TS - p.h - 0.5; p.onGround = false; p.vy = 0;
await run(10);
const pH = p.hp;
ch2.trigger();
await run(10);
assert(p.hp === pH, 'no damage during the warning window (fair telegraph)');
await run(90);
const CD = E.CHANDELIER;
assert(pH - p.hp === Math.max(1, Math.round(CD.DAMAGE * (CD.PLAYER_DAMAGE / CD.DAMAGE) * diff('ENEMY_DAMAGE'))), `player under the chandelier takes difficulty-scaled damage (${pH - p.hp})`);

// ---------- 9) Elektrikli su birikintisi ----------
L = await load('sewer');
p = L.player;
quiet(L);
const pd = L.env.puddles[0];
assert(L.env.puddles.length >= 2 && pd.state === 'off', 'sewer has electric puddles that start inactive');
const warnsP = ev('puddle:warn');
const zaps = ev('puddle:zap');
const sparks = ev('puddle:spark');
const sws = ev('puddle:switch');
await reset(L, pd.p.tx0 + 2, pd.p.row);
pd.cycleT = 9999;
const cx = pd.x0 + pd.w / 2;
const ee = await mkEnemy(L, 'thug', cx, 300);
place(ee, cx - ee.w / 2);
p.x = pd.x0 + 6; p.y = pd.floorY - p.h - 0.5; p.vy = 0; p.onGround = false;
sparks.length = 0;
const eHp = ee.hp; const pHp1 = p.hp;
await run(100);
assert(pd.state === 'off' && ee.hp === eHp && p.hp === pHp1, 'inactive puddle damages nobody (enemy and player standing in it)');
assert(sparks.length >= 3, 'broken cable keeps throwing sparks while inactive');
// Şalter: oyuncu vurunca tetiklenir
await reset(L, pd.p.switchTx - 1, pd.p.row);
pd.cycleT = 9999; pd.swCooldown = 0;
const trigE = ev('puddle:switch');
trigE.length = 0;
p.x = pd.switchX - 16 - p.w / 2; p.y = pd.floorY - p.h - 0.5; p.vy = 0; p.onGround = false; p.facing = 1;
await run(12);
await tap('KeyJ', 2); await run(3);
assert(trigE.length >= 1 && pd.state === 'warn' && pd.swCooldown > 0, 'hitting the switch box starts the (short) warning right away');
const seq = [];
for (let i = 0; i < 100; i++) { await run(1); if (!seq.length || seq[seq.length - 1] !== pd.state) seq.push(pd.state); }
assert(seq[0] === 'warn' && seq.includes('on') && seq[seq.length - 1] === 'off', `switch sequence warn -> on -> off (${seq.join('>')})`);
assert(!pd.manualTrigger(), 'switch has a cooldown (cannot be spammed)');
// Aktifken içindekilere hasar + sersemleme + ORTAM KO
await reset(L, pd.p.tx0 + 2, pd.p.row);
pd.cycleT = 9999; pd.swCooldown = 0; pd.state = 'off';
const tough = await mkEnemy(L, 'thug', cx, 300);
const weak = await mkEnemy(L, 'thug', cx + 14, 5);
place(tough, cx - 20); place(weak, cx + 20);
p.x = pd.x0 + 4; p.y = pd.floorY - p.h - 0.5; p.vy = 0; p.onGround = false;
await run(10);
const tHp = tough.hp; const pH2 = p.hp;
const koP = L.stats.envKo || 0;
let sawStun = false; let sawHurt = false; let sawWarnFirst = false;
const warnCount = warnsP.length;
pd.manualTrigger();
for (let i = 0; i < 80; i++) {
  await run(1);
  if (p.sm.is('stun')) sawStun = true;
  if (tough.sm.is('hurt')) sawHurt = true;
  if (pd.state === 'warn' && p.hp === pH2 && tough.hp === tHp) sawWarnFirst = true;
}
assert(warnsP.length === warnCount + 1 && sawWarnFirst, 'a warning phase precedes the electric burst (nobody hurt during it)');
assert(zaps.length >= 1 && tough.hp < tHp && tHp - tough.hp >= E.PUDDLE.DAMAGE, `active puddle damages enemies standing in it (${tHp} -> ${tough.hp})`);
assert(sawHurt, 'electrified enemies are stunned (hurt state)');
assert(!weak.alive && (L.stats.envKo || 0) === koP + 1 && envKo.some((k) => k.enemy === weak && k.kind === 'electric'), 'enemy killed by electricity counts as ENV KO');
const exp = Math.max(1, Math.round(E.PUDDLE.DAMAGE * (E.PUDDLE.PLAYER_DAMAGE / E.PUDDLE.DAMAGE) * diff('ENEMY_DAMAGE')));
const lostP = pH2 - p.hp;
assert(lostP >= exp && lostP <= exp * 2 && sawStun, `player in the puddle is hurt (${lostP}, difficulty-scaled) and stunned`);
// Zıplayan etkilenmez
await reset(L, pd.p.tx0 + 2, pd.p.row);
pd.cycleT = 9999; pd.swCooldown = 0; pd.state = 'off';
p.x = pd.x0 + 8; p.y = pd.floorY - 50; p.vy = 0; p.onGround = false;
const hA = p.hp;
pd._activate();
for (let i = 0; i < 12; i++) { p.y = pd.floorY - p.h - 40; p.prevY = p.y; p.vy = 0; p.onGround = false; await run(1); }
assert(p.hp === hA, 'a player in the air above the puddle is not shocked');
pd.state = 'off'; pd.cycleT = 9999;
// Otomatik aralıklı döngü
L = await load('sewer');
p = L.player;
quiet(L);
const pd2 = L.env.puddles[0];
const states2 = [];
for (let i = 0; i < Math.ceil((E.PUDDLE.INITIAL_DELAY + E.PUDDLE.WARN + E.PUDDLE.ACTIVE + 1) * 60); i++) {
  p.hp = p.maxHp; p.invuln = 99;
  await run(1);
  if (!states2.length || states2[states2.length - 1] !== pd2.state) states2.push(pd2.state);
}
assert(states2.join('>') === 'off>warn>on>off', `puddle cycles by itself with a warning (${states2.join('>')})`);

// ---------- 10) Yerleşimler (16 bölüm) ----------
const ids = LEVELS.map((l) => l.id);
assert(ids.length === 16 && ids.every((id) => PLACEMENTS[id]), 'Placements.js has an entry for all 16 levels');
let allValid = true; let allWeapons = true; let envLevels = 0; let manual = true;
const problems = [];
for (const id of ids) {
  const lv = Level.load(id);
  const P = PLACEMENTS[id];
  if (!(P.weapons && P.weapons.length >= 1)) allWeapons = false;
  if ((P.barrels || []).length + (P.chandeliers || []).length + (P.puddles || []).length >= 1) envLevels++;
  const solidBelow = (c, r) => isSolid(lv.get(c, r)) || isOneWay(lv.get(c, r));
  for (const kind of ['weapons', 'barrels', 'chandeliers', 'puddles']) {
    for (const q of P[kind] || []) {
      const bad = validatePlacement(lv, kind, q);
      if (bad.length) { allValid = false; problems.push(`${id}.${kind}: ${bad.join('; ')}`); }
      // Bağımsız denetim: katı tile içinde değil, altı zemin
      const cols = kind === 'puddles' ? Array.from({ length: q.tx1 - q.tx0 + 1 }, (_, i) => q.tx0 + i).concat([q.switchTx, q.cableTx ?? q.tx0 - 1])
        : kind === 'chandeliers' ? [q.tx - 1, q.tx, q.tx + 1] : [q.tx];
      for (const c of cols) {
        if (isSolid(lv.get(c, q.row - 1)) || isSolid(lv.get(c, q.row - 2)) || !solidBelow(c, q.row)) { manual = false; problems.push(`${id}.${kind} col ${c}: not on open floor`); }
      }
    }
  }
}
for (const s of problems.slice(0, 5)) console.log('   ', s);
assert(allValid && manual, 'every Placements coordinate is valid (open tile, solid floor below, away from hazards/shop/exit/objectives)');
assert(allWeapons, 'every one of the 16 levels has at least one melee weapon');
assert(envLevels >= 8, `at least 8 levels carry an environment prop (${envLevels})`);
const typesIn = (id) => new Set(PLACEMENTS[id].weapons.map((w) => w.type));
assert([...typesIn('glacier')].every((t) => t === 'ice') && typesIn('harbor').has('pipe') && typesIn('neoncity').has('neon'), 'weapons fit their region (glacier ice sword, harbor pipe, neon city neon rod)');
const used = new Set(); for (const id of ids) for (const w of PLACEMENTS[id].weapons) used.add(w.type);
assert(used.size === 5, 'all five weapon types appear somewhere in the campaign');
const kinds = (k) => ids.filter((id) => (PLACEMENTS[id][k] || []).length > 0);
assert(kinds('puddles').includes('sewer') && kinds('puddles').includes('factory') && kinds('puddles').includes('harbor') && kinds('puddles').includes('biolab'), 'electric puddles in sewer, factory, harbor and bio-lab');
assert(kinds('chandeliers').includes('castle') && kinds('chandeliers').includes('citadel'), 'chandeliers in the castle and imperial citadel');
// Çalışma anında: hiçbiri atlanmadı, sahnedeki sayılar listeyle aynı
let runtimeOk = true;
for (const id of ids) {
  const S = await load(id);
  const P = PLACEMENTS[id];
  const c = S.env.counts();
  const want = { weapons: (P.weapons || []).length, barrels: (P.barrels || []).length, chandeliers: (P.chandeliers || []).length, puddles: (P.puddles || []).length };
  if (S.env.skipped !== 0 || c.weapons !== want.weapons || c.barrels !== want.barrels || c.chandeliers !== want.chandeliers || c.puddles !== want.puddles) {
    runtimeOk = false;
    console.log('   mismatch', id, JSON.stringify(c), JSON.stringify(want), 'skipped', S.env.skipped);
  }
}
assert(runtimeOk, 'all 16 level scenes load every placement (none skipped)');

// ---------- 11) Düşman silah düşürmesi ----------
L = await load('village');
let dropped = 0; let okIds = true;
for (let i = 0; i < 90; i++) {
  const it = L.env.enemyDrop({ type: 'brute', cx: 200, y: 100, h: 30 });
  if (it) { dropped++; if (!['bat', 'pipe'].includes(it.id)) okIds = false; }
}
const none = L.env.enemyDrop({ type: 'thug', cx: 200, y: 100, h: 30 });
assert(dropped >= 1 && dropped < 90 && okIds && !none, `brutes sometimes drop a bat or pipe (${dropped}/90); other enemies never do`);

console.log('errors', errors.length, errors.slice(0, 3));
assert(errors.length === 0, 'zero runtime errors');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
