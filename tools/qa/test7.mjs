// Paket C QA: 16 bölüm altyapısı, 8 kademeli dükkan + Plazma Topu, Bombacı, Uçan Dron,
// Batan Kum, Kaygan Buz Zemin, Düşen Buz Sarkıtı, Yaylı Tente, Bölüm 9–12 geçişleri ve
// 32×36 Gölge Suikastçı Ara Boss (2 faz + gölge klon + tepeden dalış).
process.env.QS = '?level=desert';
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

// ---------- 1) Kampanya, Dükkan (8 seviye) ve Plazma Topu ----------
assert(L.levelId === 'desert' && game.music.playing === 'desert', 'level 9 desert loads with desert music');
assert(L.level.theme === 'desert' && game.save.isUnlocked('desert'), 'desert theme + unlocked');

// Dükkan: 8 kademeli yükseltme ve Plazma Topu cephane alımı
p.gold = 5000;
stand(68, 20);
await run(5);
await tap('KeyW'); await run(25);
assert(top() === 'shop', 'oasis shop opens');
const shop = game.scenes.top;
assert(['hp', 'melee', 'ranged', 'crit'].every((k, idx) => shop.items[idx].max() === 8), 'all 4 upgrades have max level 8');
shop.index = shop.items.findIndex((i) => i.id === 'plasma');
assert(shop.index > 0, 'plasma ammo pack in shop');
await tap('KeyJ'); await run(5);
assert(p.weapons.ammo.plasma === 3, 'bought 3 plasma ammo (' + p.weapons.ammo.plasma + ')');
await tap('KeyK'); await run(10);
assert(top() === 'level', 'closed shop');

// Plazma Topu: yavaş mermi + alan hasarı + güçlü geri itme (çömlek/sandık olmayan açık alanda)
p.invuln = 99;
stand(55, 20);
await run(3);
while (p.weapons.currentId !== 'plasma') { await tap('KeyL'); await run(2); }
assert(p.weapons.currentId === 'plasma', 'swapped to plasma cannon');
const t1 = L.spawnEnemy('thug', 58 * TS, 20 * TS, {});
const t2 = L.spawnEnemy('thug', 58 * TS + 14, 20 * TS, {});
t1.cooldown = 99; t2.cooldown = 99;
await run(26); // spawn süresini tamamla
t1.x = 58 * TS; t2.x = 58 * TS + 14; t1.vx = 0; t2.vx = 0;
t1.invuln = 0; t2.invuln = 0;
const hp1 = t1.hp, hp2 = t2.hp, x2Before = t2.x;
p.facing = 1;
let plasmaBoom = 0;
const offP = game.bus.on('plasma:explode', () => plasmaBoom++);
await tap('KeyK');
await run(60);
offP();
assert(plasmaBoom === 1 && t1.hp < hp1 && t2.hp < hp2, 'plasma hits primary + splash damages nearby enemy');
assert(t2.x > x2Before + 12 || !t2.alive, 'plasma splash gives strong knockback');
if (t1.alive) t1.die(null);
if (t2.alive) t2.die(null);
await run(60);

// ---------- 2) Batan Kum (Quicksand) ----------
p.invuln = 0; p.hp = p.maxHp;
p.x = 46 * TS; p.y = 20 * TS - p.h + 2; p.vx = 0; p.vy = 0;
await run(15);
assert(p.inQuicksand > 0 && p.vy > 0 && p.vy <= 30, 'quicksand pulls down slowly (vy=' + p.vy.toFixed(1) + ')');
key('KeyD'); await run(20); key('KeyD', 'keyup');
assert(Math.abs(p.vx) < 70, 'quicksand slows horizontal movement (vx=' + p.vx.toFixed(1) + ')');
const sinkY = p.y;
await tap('Space');
await run(15);
assert(p.y < sinkY - 18, 'jumping escapes quicksand');

// ---------- 3) Bombacı (Bomber) ----------
stand(56, 20);
p.invuln = 99;
const bomber = L.spawnEnemy('bomber', 62 * TS, 20 * TS, {});
bomber.invuln = 0; bomber.cooldown = 0.05;
let thrown = 0, landed = 0, exploded = 0, hurtDuringFuse = 0;
const ob1 = game.bus.on('bomb:throw', () => thrown++);
const ob2 = game.bus.on('bomb:land', () => landed++);
const ob3 = game.bus.on('bomb:explode', () => exploded++);
for (let i = 0; i < 180 && exploded === 0; i++) {
  if (landed > 0 && exploded === 0 && bomber.bombs[0]) {
    p.invuln = 0; p.hp = p.maxHp;
    p.x = bomber.bombs[0].x - p.w / 2;
    p.y = 20 * TS - p.h - 0.5;
    await run(1);
    if (exploded === 0 && p.hp < p.maxHp) hurtDuringFuse++;
  } else {
    p.invuln = 99;
    await run(1);
  }
}
await run(10);
ob1(); ob2(); ob3();
assert(thrown >= 1 && landed >= 1 && exploded >= 1, 'bomber lobs grenade -> lands -> explodes');
assert(hurtDuringFuse === 0, 'grenade deals no damage during 0.8s blinking telegraph');
if (bomber.alive) bomber.die(null);
await run(60);

// F4: ince kum tabakasının altındaki gizli oda (Kristal 1) — ince kum hasarsız içinden geçirir
p.invuln = 0; p.hp = p.maxHp;
stand(29, 20);
await run(70);
assert(p.hp === p.maxHp && p.bottom > 21 * TS, 'thin quicksand sinks player harmlessly into hidden room (' + (p.bottom / TS).toFixed(1) + ')');
p.invuln = 99;
key('KeyD'); await run(40); key('KeyD', 'keyup');
assert(L.features.crystals.some((c) => Math.abs(c.x / TS - 32.5) < 1 && (c.got || c.had)), 'desert crystal under thin sand collected');

// Bölüm 9 → Bölüm 10 geçişi
for (const a of L.arenas) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
let ex = L.level.exit;
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1; p.vx = 0; p.vy = 0;
await run(20); await tap('KeyW'); await run(90);
assert(top() === 'complete', 'desert exit -> level complete');
await run(300); await tap('KeyJ'); await run(15); await tap('KeyK'); await run(60);
L = game.scenes.top; p = L.player;
assert(L.levelId === 'harbor' && game.music.playing === 'harbor', 'desert -> level 10 harbor');

// ---------- 4) Bölüm 10: Gece Limanı + Uçan Dron ----------
p.invuln = 99;
stand(2, 16);
await run(2);
const drone = L.spawnEnemy('drone', 2 * TS + 12, 16 * TS, {});
drone.cfg = { ...drone.cfg, aggroRange: 0 };
drone.aggro = false;
await run(26); // spawn süresini tamamla, sakin süzülme yüksekliğinde kalsın
drone.invuln = 0;
const dHp0 = drone.hp;
p.facing = 1;
// Düz yumruk havadaki drona yetişmemeli
await tap('KeyJ'); await run(16);
const afterJab = drone.hp;
// W+J aparkat drona vurmalı
stand(2, 16); await run(2); p.facing = 1;
key('KeyW'); await tap('KeyJ'); await run(18); key('KeyW', 'keyup');
assert(afterJab === dHp0 && drone.hp < dHp0, 'drone hovers above jab, hit by W+J uppercut');
// Dron çapraz lazer ateşler (zeminde) ve oyuncu yüksek platforma (satır 5 / satır 8) çıktığında da yükselip vurur!
drone.cfg = { ...drone.cfg, aggroRange: 260 };
drone.aggro = true; drone.cooldown = 0.05;
stand(4, 16);
let droneShot = 0;
const od = game.bus.on('enemy:shoot', (e) => { if (e.enemy === drone) droneShot++; });
await run(120);
od();
assert(droneShot >= 1, 'drone fires diagonal laser downward');

// Yüksek platform testi (F4 liman): oyuncu yüksek konteyner yığınının üstünde (tx=55, row=8) sabit dururken dron yükselip vurmalı!
for (const a of L.arenas) a.state = 'cleared';
drone.x = 50 * TS; drone.y = 13 * TS; drone.vx = 0; drone.vy = 0; drone.cooldown = 0.1;
stand(55, 8);
await run(2); // platforma tam basıp onGround=true olsun
let hitOnHighPlat = false;
for (let i = 0; i < 60 * 4 && !hitOnHighPlat; i++) {
  p.x = 55 * TS + 8 - p.w / 2; p.vx = 0;
  p.invuln = 0; p.hp = p.maxHp;
  await run(1);
  if (p.hp < p.maxHp) hitOnHighPlat = true;
}
assert(hitOnHighPlat && drone.y < 8 * TS, 'drone climbs up above platform (row 8) and hits stationary player');
// Oyuncu tekrar zemine indiğinde dron tek yönlü platforma takılmadan aşağı süzülebilmeli!
stand(50, 16);
for (let i = 0; i < 180 && drone.y <= 8 * TS; i++) await run(1);
assert(drone.y > 8 * TS, 'drone descends freely through one-way platforms when player returns to ground');
let crashed = 0;
const oc = game.bus.on('drone:crash', () => crashed++);
drone.die(null);
await run(50);
oc();
assert(crashed === 1, 'dead drone falls and crashes on ground');

// F4: yığınların arasındaki kristal + 5 kargo → batan gemi → filika (çıkış) + Bölüm 11 geçişi
stand(59, 16); await run(20);
assert(L.features.crystals.some((c) => Math.abs(c.x / TS - 59.5) < 1 && (c.got || c.had)), 'harbor crystal behind container stack collected');
for (const a of L.arenas) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
let sinkEvt = 0;
const osk = game.bus.on('feature:fired', (e) => { if (e.name === 'sink') sinkEvt++; });
for (const o of L.features.objectives) { for (let i = 0; i < 20 && !o.done; i++) { o.receiveHit({ damage: 99, x: 0, y: 0 }); await run(1); } }
await run(5);
osk();
assert(sinkEvt === 1 && L.level.chase.armed && !L.features.timer.running, 'all 5 cargo blown: timer stops, ship sinks (water armed)');
ex = L.level.exit;
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1; p.vx = 0; p.vy = 0;
await run(20); await tap('KeyW'); await run(90);
await run(300); await tap('KeyJ'); await run(15); await tap('KeyK'); await run(60);
L = game.scenes.top; p = L.player;
assert(L.levelId === 'glacier' && game.music.playing === 'glacier', 'harbor -> level 11 glacier');

// ---------- 5) Bölüm 11: Buzul Zirvesi (Kaygan Buz + Düşen Buz Sarkıtı) ----------
p.invuln = 99;
// Normal zeminde durma mesafesi vs buz zeminde kayma mesafesi
// Yeniden tasarlanan buzul (F2): taban satır 36, S1 terası satır 31 (x 30-40 buz)
stand(3, 36);
key('KeyD'); await run(25); key('KeyD', 'keyup');
const stopStartNormal = p.x;
await run(30);
const normalSlide = p.x - stopStartNormal;

stand(30, 31);
await run(3);
assert(p.onIce === true, 'player detects T.ICE surface');
key('KeyD'); await run(25); key('KeyD', 'keyup');
const stopStartIce = p.x;
await run(35);
const iceSlide = p.x - stopStartIce;
assert(iceSlide > normalSlide * 3 && iceSlide > 20, 'ice floor slides significantly on brake (' + iceSlide.toFixed(1) + ' vs ' + normalSlide.toFixed(1) + ')');

// Düşen buz sarkıtı (sütun 21, S2 terasının altında): 0.35 sn titreme → düşüş → parçalanma
let shook = 0, shattered = 0, icicleHit = 0;
const oi1 = game.bus.on('icicle:shake', () => shook++);
const oi2 = game.bus.on('icicle:shatter', () => shattered++);
const oi3 = game.bus.on('player:icicle', () => icicleHit++);
p.invuln = 0; p.hp = p.maxHp;
stand(21, 31);
await run(15);
assert(shook === 1 && icicleHit === 0, 'icicle shakes for 0.35s before falling');
await run(50);
oi1(); oi2(); oi3();
assert(shattered === 1 && icicleHit === 1, 'icicle falls fast, hits player and shatters');

// Çatlak buz duvarlı kristal mağarası (S3 sonu) + Bölüm 12 geçişi
p.invuln = 99; p.hp = p.maxHp;
stand(51, 21); p.facing = 1;
for (let i = 0; i < 8; i++) { await tap('KeyJ'); await run(18); }
key('KeyD'); await run(70); key('KeyD', 'keyup');
assert(L.features.crystals[0].got || L.features.crystals[0].had, 'glacier crystal cave: wall broken, crystal collected');
for (const a of L.arenas) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
ex = L.level.exit;
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1; p.vx = 0; p.vy = 0;
await run(20); await tap('KeyW'); await run(90);
await run(300); await tap('KeyJ'); await run(15); await tap('KeyK'); await run(60);
L = game.scenes.top; p = L.player;
assert(L.levelId === 'neoncity' && game.music.playing === 'neoncity', 'glacier -> level 12 neoncity');

// ---------- 6) Bölüm 12: Neon Çatılar + Yaylı Tente + Gölge Suikastçı ----------
p.invuln = 99;
let awningBounce = 0;
const oa = game.bus.on('pad:bounce', () => awningBounce++);
stand(27, 12);
let minAwningY = Infinity;
for (let i = 0; i < 55; i++) { await run(1); minAwningY = Math.min(minAwningY, p.y); }
oa();
assert(awningBounce >= 1 && 12 * TS - p.h - minAwningY > 115, 'springy neon awning launches high onto rooftop');

for (const a of L.arenas) if (!a.isBoss) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);

// Çatı finali: Gölge Suikastçı
stand(113, 12);
await run(90);
const bossArena = L.arenas.find((a) => a.isBoss);
const shadow = bossArena.boss;
assert(shadow && shadow.type === 'shadow' && shadow.isBoss, 'Shadow Assassin spawned with boss bar');
const spr = L.player.bank.get('shadow1_idle0');
assert(spr.w === 32 && spr.h === 36, 'Shadow Assassin sprite is 32x36 (' + spr.w + 'x' + spr.h + ')');

const seenP1 = new Set();
for (let i = 0; i < 60 * 10; i++) {
  p.invuln = 99; p.hp = p.maxHp;
  await run(1);
  seenP1.add(shadow.sm.current);
}
assert(seenP1.has('fanPrep') || seenP1.has('fanLeap') || seenP1.has('dashWarn') || seenP1.has('dashSlash'),
  'Phase 1 uses leap shuriken fan / warning-line dash (' + [...seenP1].join(',') + ')');

// Faz 2 (%50 altı): gölge klon + tepeden dalış
let phase2Evt = 0, cloneEvt = 0, diveEvt = 0;
const os1 = game.bus.on('boss:phase2', () => phase2Evt++);
const os2 = game.bus.on('shadow:clone', () => cloneEvt++);
const os3 = game.bus.on('shadow:dive', () => diveEvt++);
while (shadow.hp > shadow.maxHp * 0.46) {
  if (shadow.canBeHit()) shadow.receiveHit({ damage: 25, knockX: 0, knockY: 0, stun: 0, dir: 1, def: {} });
  else await run(1);
}
for (let i = 0; i < 60 * 14 && (cloneEvt === 0 || diveEvt === 0); i++) {
  p.invuln = 99; p.hp = p.maxHp;
  await run(1);
}
os1(); os2(); os3();
assert(shadow.phase === 2 && phase2Evt === 1, 'Shadow Assassin enters Phase 2 below 50%');
assert(cloneEvt >= 1, 'Phase 2 spawns short-lived shadow clone');
assert(diveEvt >= 1, 'Phase 2 performs overhead dive slam');

// Boss yenilgisi → Bölüm 12 Tamamlandı
while (shadow.alive) {
  if (shadow.canBeHit()) shadow.receiveHit({ damage: 45, knockX: 0, knockY: 0, stun: 0, dir: 1, def: {} });
  else await run(1);
}
await run(60 * 4);
assert(top() === 'complete', 'defeating Shadow Assassin completes level 12');

// Bölüm Seç ekranında Kısım 2 kartları
game.toMenu(); await run(60);
const menu = game.scenes.top;
menu.closeSub && menu.sub && menu.closeSub();
menu.openSub('play');
menu.index = menu.items.findIndex((i) => i.id === 'select');
await tap('Enter'); await run(15);
assert(top() === 'levelselect', 'level select opens');
assert(game.scenes.top.index === 11, 'cursor defaults to last unlocked level 12 (index 11)');
await tap('KeyL'); await run(5);
assert(game.scenes.top.index < 8, 'L toggles between Act 2 and Act 1 in level select');
await tap('KeyL'); await run(5);
game.scenes.top.index = 9; // Bölüm 10: Gece Limanı
await tap('Enter'); await run(60);
assert(top() === 'level' && game.scenes.top.levelId === 'harbor', 'level select launches Act 2 level 10 harbor');

console.log('errors', errors.length, errors.slice(0, 3));
assert(errors.length === 0, 'zero runtime errors across Paket C');
process.exit();
