// Paket D + 16 Bölümlük Büyük Final QA:
// 1) Bölüm 12 → 13 → 14 → 15 → 16 tam kampanya zinciri + 16/16 BOLUM SEC
// 2) Ateş Püskürten Boru (0,5 sn kıvılcım uyarısı → alev sütunu), Yükselen Lav Çukuru
// 3) Düşük Yerçekimi Bölgesi (%45 yerçekimi, yüksek zıplama, çıkınca %100 normal yerçekimine dönüş!)
// 4) Hareketli Lazer Izgarası & Tavandan Düşen Asit Damlası + Biyo-Kapsül (bioPod) kırılması
// 5) Esc duraklatmada hareketli lazer / ateş borusu / yükselen lav sayaçlarının sıfır kayma ile donması
// 6) Omega Çekirdek (64×64, 3 Faz, %66 ve %33 bar eşikleri, Faz 1 kalkan + lazer, Faz 2 düşük yerçekimi +
//    çapraz plazma + sütun + en fazla 2 Dron/Bombacı, Faz 3 yanlardan merkeze sıkıştıran lazerler +
//    ardışık şok dalgaları, bellek/havuz sızıntısı yok, epik ölüm + reaktör sönme sekansı → Büyük Final Zafer!)
process.env.QS = '?level=neoncity';
const H = await import('./harness.mjs');
const { boot, run, tap, key, errors } = H;
const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
const { CONFIG } = await import(new URL('file:///' + ROOT.replace(/\\/g, '/') + '/js/config.js').href);
key('KeyS'); key('KeyS', 'keyup');
await run(30);
const top = () => game.scenes.top.name;
let L = game.scenes.top;
let p = L.player;
const stand = (tx, row) => { p.x = tx * TS + 8 - p.w / 2; p.y = row * TS - p.h - 0.5; p.vx = 0; p.vy = 0; };

// ---------- 1) Bölüm 12 (Neon Çatılar) → Bölüm 13 (Volkanik Maden) geçişi ----------
assert(L.levelId === 'neoncity' && L.level.next === 'volcano', 'level 12 neoncity now links to level 13 volcano');
for (const a of L.arenas) if (!a.isBoss) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
stand(113, 12);
await run(70);
const shadow = L.arenas.find((a) => a.isBoss).boss;
while (shadow && shadow.alive) {
  if (shadow.canBeHit()) shadow.receiveHit({ damage: 60, knockX: 0, knockY: 0, stun: 0, dir: 1, def: {} });
  else await run(1);
}
await run(240);
assert(top() === 'complete' && game.scenes.top.victory === false, 'level 12 boss complete (not final victory)');
await run(260); await tap('KeyJ'); await run(15);
assert(top() === 'shop', 'transition shop opens between level 12 and 13');
await tap('KeyK'); await run(60);
L = game.scenes.top; p = L.player;
assert(L.levelId === 'volcano' && game.music.playing === 'volcano' && L.level.theme === 'volcano',
  'transitioned cleanly to level 13 volcano with volcano music & theme');

// ---------- 2) Volkanik Maden: Ateş Borusu + Yükselen Lav + Duraklatma Donması + Gizli Tünel ----------
// Esc duraklatmada ateş borusu ve yükselen lav zamanlayıcıları kesinlikle ilerlememeli
const tBeforePause = L.hazards.time;
const lavaYBeforePause = L.hazards.risingLavas[0].curY;
const pipeStateBefore = L.hazards.flamePipes[0].state;
await tap('Escape'); await run(10);
assert(top() === 'pause', 'pause menu opens in volcano');
await run(120);
assert(L.hazards.time === tBeforePause && L.hazards.risingLavas[0].curY === lavaYBeforePause &&
  L.hazards.flamePipes[0].state === pipeStateBefore, 'flame pipe & rising lava freeze with 0 drift during pause');
await tap('Escape'); await run(10);
assert(top() === 'level', 'resumed from pause');

// Ateş Püskürten Boru (sütun 20): 0.5 sn kıvılcım uyarısı (hasarsız) → alev sütunu (hasarlı)
let flameWarn = 0, flameFire = 0, flameHurt = 0, hurtDuringWarn = 0;
const of1 = game.bus.on('flame:warn', () => flameWarn++);
const of2 = game.bus.on('flame:fire', () => flameFire++);
const of3 = game.bus.on('player:flame', () => flameHurt++);
const fp0 = L.hazards.flamePipes[0];
for (let i = 0; i < 240 && flameHurt === 0; i++) {
  p.x = fp0.x - p.w / 2;
  p.y = 46 * TS - p.h - 0.5;   // F4: tavan borusu vagon yüksekliğine yağar
  p.vx = 0; p.vy = 0;
  p.invuln = 0; p.hp = p.maxHp;
  await run(1);
  if (fp0.state === 'warn' && p.hp < p.maxHp) hurtDuringWarn++;
}
of1(); of2(); of3();
assert(flameWarn >= 1 && flameFire >= 1 && flameHurt >= 1, 'flame pipe warns (0.5s sparks) then burns player');
assert(hurtDuringWarn === 0, 'flame pipe deals zero damage during 0.5s spark telegraph');

// Yükselen Lav Çukuru: yüzey yüksekliği zamanla değişiyor mu ve temas hasarı veriyor mu
const lv0 = L.hazards.risingLavas[0];
let minLavaY = Infinity, maxLavaY = -Infinity;
p.invuln = 99; stand(10, 46);
for (let i = 0; i < 280; i++) {
  await run(1);
  minLavaY = Math.min(minLavaY, lv0.curY);
  maxLavaY = Math.max(maxLavaY, lv0.curY);
}
assert(maxLavaY - minLavaY > 18, 'rising lava oscillates vertically (' + (maxLavaY - minLavaY).toFixed(1) + ' px)');

// F4: maden vagonu oyuncu binene kadar bekler, binince rayda ilerler
p.invuln = 99; p.hp = p.maxHp;
const cart = L.level.platforms.find((pl) => pl.style === 'cart');
const cartX0 = cart.x;
await run(30);
assert(!cart.started && cart.x === cartX0, 'mine cart waits at the camp until boarded');
stand(24, 46); await run(90);
assert(cart.started && cart.x > cartX0 + 8 && p.platform === cart, 'boarding starts the mine cart and it carries the player');
// Lav seli yalnızca şaftta silahlanır (tünelde zıplamak başlatmaz)
stand(57, 46); p.y = 40 * TS; await run(2);
assert(L.features.chase.state !== 'run' && !L.level.chase.armed, 'jumping high in the cart tunnel does not start the lava flood');
stand(95, 46); await run(5);
stand(94, 43); await run(40);
assert(L.level.chase.armed && L.features.chase.state === 'run', 'lava flood starts once the player climbs the mine shaft');

// Bölüm 13 → Bölüm 14 geçişi
for (const a of L.arenas) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
let ex = L.level.exit;
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1; p.vx = 0; p.vy = 0;
await run(20); await tap('KeyW'); await run(90);
await run(260); await tap('KeyJ'); await run(15); await tap('KeyK'); await run(60);
L = game.scenes.top; p = L.player;
assert(L.levelId === 'biolab' && game.music.playing === 'biolab' && L.level.theme === 'biolab',
  'volcano -> level 14 biolab');

// ---------- 3) Biyo-Laboratuvar: Düşük Yerçekimi + Çıkışta %100 Normal Yerçekimine Dönüş + Asit Damlası + Kapsül ----------
p.invuln = 99;
// Normal yerçekimi zıplama yüksekliği (sütun 4, bölge dışı)
stand(4, 12); await run(5);
assert(p.inLowGrav === false, 'outside low-grav zone: inLowGrav is false');
key('Space'); await run(22);
let minNormalY = p.y;
for (let i = 0; i < 35; i++) { await run(1); minNormalY = Math.min(minNormalY, p.y); }
key('Space', 'keyup');
await run(45);
const normalJumpH = (12 * TS - p.h) - minNormalY;

// Düşük yerçekimi bölgesi içi (sütun 21): %45 yerçekimi → belirgin daha yüksek zıplama + enerji parçacıkları
stand(21, 12); await run(8);
assert(p.inLowGrav === true && L.hazards.lowGravZones[0].motes.length > 0,
  'inside low-grav zone: inLowGrav is true + floating energy motes spawned');
key('Space'); await run(22);
let minLowY = p.y;
for (let i = 0; i < 65; i++) { await run(1); minLowY = Math.min(minLowY, p.y); }
key('Space', 'keyup');
await run(70);
const lowGravJumpH = (12 * TS - p.h) - minLowY;
assert(lowGravJumpH > normalJumpH * 1.55, 'low-gravity jump is much higher (' + lowGravJumpH.toFixed(1) + ' vs ' + normalJumpH.toFixed(1) + ')');

// KRİTİK QA KONTROLÜ: Bölgeden çıkınca yerçekimi %100 normale dönmeli!
stand(4, 12); await run(3);
assert(p.inLowGrav === false && p.gravityScale === 1, 'exiting low-gravity restores flags immediately');
p.y = 6 * TS; p.vy = 0; p.onGround = false;
await run(1);
const expectedDeltaVy = CONFIG.PHYSICS.GRAVITY / 60;
assert(Math.abs(p.vy - expectedDeltaVy) < 0.05,
  'exact 100% normal gravity restored outside zone (dVy=' + p.vy.toFixed(3) + ', expected=' + expectedDeltaVy.toFixed(3) + ')');
stand(4, 12); await run(5);

// Tavandan düşen asit damlası (sütun 30)
let acidSplash = 0, acidHurt = 0;
const oa1 = game.bus.on('acidDrop:splash', () => acidSplash++);
const oa2 = game.bus.on('player:acid', () => acidHurt++);
for (let i = 0; i < 180 && acidHurt === 0; i++) {
  p.invuln = 0; p.hp = p.maxHp;
  stand(30, 12);
  await run(1);
}
oa1(); oa2();
assert(acidSplash >= 1 && acidHurt >= 1, 'ceiling acid dropper drips, splashes and damages player');

// Biyo-Kapsül kırılması: 1. arenaya girince bioPod dekorları kırılmalı
p.invuln = 99; p.hp = p.maxHp;
let podShatters = 0;
const op = game.bus.on('pod:shatter', () => podShatters++);
stand(86, 12);
await run(20);
op();
assert(podShatters >= 1, 'bioPods shatter when biolab arena wave starts');

// F4: ışıklar söner → 3 şalter → ışıklar gelir + çıkış açılır
for (const a of L.arenas) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
stand(25, 12); await run(3);
assert(L.script.dark === true, 'lights went out after the lab entrance (blackout)');
assert(!L.features.exitOpen, 'biolab exit locked until breakers are on');
for (const o of L.features.objectives) o.receiveHit({ damage: 5, x: 0, y: 0 });
await run(3);
assert(L.script.dark === false && L.features.exitOpen, '3 breakers restore lights and open the exit');

ex = L.level.exit;
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1; p.vx = 0; p.vy = 0;
await run(20); await tap('KeyW'); await run(90);
await run(260); await tap('KeyJ'); await run(15); await tap('KeyK'); await run(60);
L = game.scenes.top; p = L.player;
assert(L.levelId === 'station' && game.music.playing === 'station' && L.level.theme === 'space_station',
  'biolab -> level 15 space station');

// ---------- 4) Uzay İstasyonu: Hareketli Lazer Izgarası + Duraklatma Donması + Bölüm 16 Geçişi ----------
p.invuln = 99;
const ml0 = L.hazards.movingLasers[0];
const xStart = ml0.x;
await run(35);
assert(Math.abs(ml0.x - xStart) > 8, 'moving laser translates along ceiling rail');

// Esc duraklatmada hareketli lazer konumu ve durumu sıfır kayma ile donmalı
const mlPauseX = ml0.x;
const mlPauseState = ml0.state;
const hzPauseT = L.hazards.time;
await tap('Escape'); await run(10);
assert(top() === 'pause', 'pause menu opens in space station');
await run(120);
assert(ml0.x === mlPauseX && ml0.state === mlPauseState && L.hazards.time === hzPauseT,
  'moving laser position & timer freeze with 0 drift during Esc pause');
await tap('Escape'); await run(10);

// Hareketli lazer ateş anında oyuncuya hasar veriyor mu
let laserHit = 0;
const ol = game.bus.on('player:laser', () => laserHit++);
for (let i = 0; i < 200 && laserHit === 0; i++) {
  p.invuln = 0; p.hp = p.maxHp;
  p.x = ml0.x - p.w / 2;
  p.y = 12 * TS - p.h - 0.5;
  p.vx = 0; p.vy = 0;
  await run(1);
}
ol();
assert(laserHit >= 1, 'moving laser damages player when beam is active');

// Yeniden tasarım (F2): kontrol paneli açılmadan çıkış kilitli → paneli aç → Bölüm 16 geçişi
p.invuln = 99; p.hp = p.maxHp;
ex = L.level.exit;
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1; p.vx = 0; p.vy = 0;
L.toast = null; L.toastQueue = [];
await run(45); await tap('KeyW'); await run(10);   // önceki lazer vuruşunun "hurt" durumu bitsin
assert(top() === 'level' && !L.leaving && L.toast && L.toast.text.includes('KILITLI'),
  'station exit locked until control panel is activated (' + (L.toast ? L.toast.text : 'no toast') + ', near ' + L.nearExit + ', ' + p.sm.current + ', ground ' + p.onGround + ', arenas ' + L.arenas.filter((a) => a.active).map((a) => a.id).join('/') + ')');
L.features.objectives[0].receiveHit({ damage: 5, x: 0, y: 0 });
await run(2);
assert(L.features.exitOpen && L.features.gate('control').state !== 'closed', 'control panel opens exit and loop door');

for (const a of L.arenas) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);
ex = L.level.exit;
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1; p.vx = 0; p.vy = 0;
await run(20); await tap('KeyW'); await run(90);
await run(260); await tap('KeyJ'); await run(15); await tap('KeyK'); await run(60);
L = game.scenes.top; p = L.player;
assert(L.levelId === 'omega' && game.music.playing === 'omega' && L.level.theme === 'omega_reactor',
  'station -> final level 16 omega reactor');

// ---------- 5) Bölüm 16: Omega Reaktör + 3 Fazlı OMEGA ÇEKİRDEK + Bellek Kontrolü + Büyük Final ----------
assert(L.level.shops.length === 1 && L.features.timer && L.features.timer.running, 'level 16 has final pre-boss shop & reactor countdown');
for (const a of L.arenas) if (!a.isBoss) a.state = 'cleared';
L.camera.unlock();
for (const e of L.enemies) if (e.alive) e.die(null);

// F4: boss odasının girişinde geri sayım durur
stand(152, 36); await run(5);
assert(!L.features.timer.running, 'reactor countdown stops at the core room entrance');
// Boss odasına gir: OMEGA ÇEKİRDEK doğmalı ve epik 'omegafinal' müziği başlamalı
stand(160, 36);
await run(150); // arena kilidi + spawn + intro tamamlansın
const bossArena = L.arenas.find((a) => a.isBoss);
const omega = bossArena.boss;
assert(omega && omega.type === 'omega' && omega.isBoss, 'Omega Core spawned in reactor room');
assert(game.music.playing === 'omegafinal', 'True Final Boss music omegafinal plays');
const ospr1 = L.player.bank.get('omega1_idle0');
const ospr2 = L.player.bank.get('omega2_idle0');
const ospr3 = L.player.bank.get('omega3_idle0');
assert(ospr1.w === 64 && ospr1.h === 64 && ospr2.w === 64 && ospr3.w === 64, 'Omega Core 3-phase 64x64 sprites built');
assert(omega.phaseMarks.length === 2 && Math.abs(omega.phaseMarks[0] - 2 / 3) < 0.01 && Math.abs(omega.phaseMarks[1] - 1 / 3) < 0.01,
  'Omega Core HP bar has 66% and 33% threshold marks');

// Faz 1 (%100 - %66): her platformdan gerçek silah atışı (KeyK) isabet etmeli + sol/sağ üst platformda kör nokta olmamalı!
assert(omega.shieldsActive && omega.shields.length === 2 && !!omega.shields[0].source, 'Phase 1 has 2 active rotating satellites');

// 1) Alt platformdan (satır 9), üst platformdan (satır 7) ve yerden zıplayarak gerçek silah (KeyK) isabet testi
p.weapons.ammo.knife = 30;
while (p.weapons.currentId !== 'knife') { await tap('KeyL'); await run(2); }

// Sol alt platform (tx=158, row=9) -> KeyK atışı
omega.cooldown = 2.5; omega.sm.change('hover'); omega.x = 168 * TS - omega.w / 2; omega.y = omega.baseHoverY - omega.h / 2; omega.vx = 0; omega.vy = 0;
p.invuln = 99; stand(158, 33); p.facing = 1;
const hpBeforeLowPlat = omega.hp;
await tap('KeyK');
for (let i = 0; i < 35; i++) { omega.vx = 0; omega.vy = 0; await run(1); }
assert(omega.hp < hpBeforeLowPlat, 'Weapon shot from lower platform (row 9) hits Omega Core cleanly');

// Sol üst platform (tx=161, row=7) -> KeyK atışı
omega.cooldown = 2.5; omega.sm.change('hover'); omega.x = 168 * TS - omega.w / 2; omega.y = omega.baseHoverY - omega.h / 2; omega.vx = 0; omega.vy = 0;
p.invuln = 99; stand(161, 31); p.facing = 1;
const hpBeforeHighPlat = omega.hp;
await tap('KeyK');
for (let i = 0; i < 35; i++) { omega.vx = 0; omega.vy = 0; await run(1); }
assert(omega.hp < hpBeforeHighPlat, 'Weapon shot from upper platform (row 7) hits Omega Core cleanly');

// Yerden kısa zıplama + KeyK atışı
omega.cooldown = 2.5; omega.sm.change('hover'); omega.x = 168 * TS - omega.w / 2; omega.y = omega.baseHoverY - omega.h / 2; omega.vx = 0; omega.vy = 0;
p.invuln = 99; stand(159, 36); p.facing = 1;
const hpBeforeJumpShot = omega.hp;
key('Space'); await run(12); await tap('KeyK'); key('Space', 'keyup');
for (let i = 0; i < 40; i++) { omega.vx = 0; omega.vy = 0; await run(1); }
assert(omega.hp < hpBeforeJumpShot, 'Jump weapon shot from ground floor hits Omega Core cleanly');

// 2) Kör nokta testi: Sol Üst Platformda (tx=161, row=7) ve Sağ Üst Platformda (tx=173, row=7) sabit bekleyen oyuncuya vurabilmeli!
let hitLeftTop = false;
for (let i = 0; i < 60 * 5 && !hitLeftTop; i++) {
  stand(161, 31);
  p.invuln = 0; p.hp = p.maxHp;
  await run(1);
  if (p.hp < p.maxHp) hitLeftTop = true;
}
assert(hitLeftTop, 'No blind spot on left upper platform: Omega Core hits stationary player');

let hitRightTop = false;
for (let i = 0; i < 60 * 5 && !hitRightTop; i++) {
  stand(173, 31);
  p.invuln = 0; p.hp = p.maxHp;
  await run(1);
  if (p.hp < p.maxHp) hitRightTop = true;
}
assert(hitRightTop, 'No blind spot on right upper platform: Omega Core hits stationary player');

// Faz 2 (%66 - %33): dış kabuk kırılır, geçici düşük yerçekimi, çapraz plazma, sütunlar, en fazla 2 Dron/Bombacı
let p2Evt = 0, lowGravEvt = 0, burstEvt = 0, colEvt = 0, maxMinions = 0;
const op2 = game.bus.on('boss:phase2', () => p2Evt++);
const olg = game.bus.on('omega:lowgrav', () => lowGravEvt++);
const obr = game.bus.on('omega:burst', () => burstEvt++);
const ocl = game.bus.on('emperor:column', () => colEvt++);
while (omega.hp > omega.maxHp * 0.62) {
  if (omega.canBeHit()) omega.receiveHit({ damage: 30, knockX: 0, knockY: 0, stun: 0, dir: 1, def: {} });
  else await run(1);
}
for (let i = 0; i < 60 * 14; i++) {
  p.invuln = 99; p.hp = p.maxHp;
  await run(1);
  const mc = L.enemies.filter((m) => m.alive && m !== omega && (m.type === 'drone' || m.type === 'bomber')).length;
  maxMinions = Math.max(maxMinions, mc);
}
op2(); olg(); obr(); ocl();
assert(omega.phase === 2 && p2Evt === 1 && !omega.shieldsActive, 'Phase 2 cracks outer shell & disables shields');
assert(lowGravEvt >= 1 && burstEvt >= 1 && colEvt >= 1, 'Phase 2 triggers low-gravity, plasma volley & energy columns');
assert(maxMinions <= 2, 'Phase 2 Drone/Bomber summons capped at max 2 (' + maxMinions + ')');

// Faz 3 (%33 - %0): hızlanır, yanlardan merkeze sıkıştıran lazerler + ardışık şok dalgaları + bellek kontrolü
let p3Evt = 0, sqLaser = 0, shockSlams = 0;
const op3 = game.bus.on('boss:phase3', () => p3Evt++);
const osq = game.bus.on('omega:laser', () => sqLaser++);
const osl = game.bus.on('boss:slam', () => shockSlams++);
while (omega.hp > omega.maxHp * 0.28) {
  if (omega.canBeHit()) omega.receiveHit({ damage: 35, knockX: 0, knockY: 0, stun: 0, dir: 1, def: {} });
  else await run(1);
}
let maxExtraSources = 0, maxProjectiles = 0;
for (let i = 0; i < 60 * 14; i++) {
  p.invuln = 99; p.hp = p.maxHp;
  await run(1);
  maxExtraSources = Math.max(maxExtraSources, omega.extraSources.length);
  maxProjectiles = Math.max(maxProjectiles, L.projectiles.sources.length);
}
op3(); osq(); osl();
assert(omega.phase === 3 && p3Evt === 1, 'Phase 3 Critical Meltdown entered below 33%');
assert(sqLaser >= 1 && shockSlams >= 2, 'Phase 3 fires side-to-center squeezing lasers & consecutive shockwaves');
assert(maxExtraSources <= 12 && maxProjectiles <= 64,
  'zero pool/array leaks in boss fight (maxExtra=' + maxExtraSources + ', maxProj=' + maxProjectiles + ')');
assert(p.inLowGrav === false, 'arena temporary low-gravity cleanly expired in Phase 3');

// Omega Çekirdek Ölüm Sekansı: finalBlow → zincirleme patlamalar → powerDown → boss:defeated → Büyük Final Victory!
let finalBlow = 0, booms = 0, powerDown = 0, victoryEvt = 0;
const ofb = game.bus.on('omega:finalBlow', () => finalBlow++);
const obm = game.bus.on('boss:explosion', () => booms++);
const opd = game.bus.on('omega:powerDown', () => powerDown++);
const ovc = game.bus.on('game:victory', () => victoryEvt++);
while (omega.alive) {
  if (omega.canBeHit()) omega.receiveHit({ damage: 50, knockX: 0, knockY: 0, stun: 0, dir: 1, def: {} });
  else await run(1);
}
assert(finalBlow === 1 && game.loop.frozen > 0.5, 'Omega Core triggers 0.65s hit-stop + finalBlow');
await run(60 * 8);
ofb(); obm(); opd(); ovc();
assert(booms >= 12 && powerDown === 1 && victoryEvt === 1,
  'chain explosions (' + booms + ') + reactor power-down -> Grand Finale Victory!');
assert(top() === 'complete' && game.scenes.top.victory === true && game.scenes.top.title === 'HIKAYE TAMAMLANDI!',
  'Grand Finale Victory screen displayed with HIKAYE TAMAMLANDI!');
assert(game.scenes.top.rows.some((r) => r.label === 'TAMAMLANAN BOLUM' && r.suffix === '/16'),
  'Victory screen shows N/16 completed levels summary');
assert(game.save.data.progress === null, 'active campaign progress cleared upon beating level 16');

// Büyük Final ekranından ANA MENU → BOLUM SEC (16/16 bölüm kontrolü)
await run(300); // satır sayımlarını bitir
await tap('ArrowDown'); await run(5); // ANA MENU seç
await tap('Enter'); await run(60);
assert(top() === 'menu', 'returned to Main Menu from Grand Finale');

// Tüm 16 bölümü kilitsiz doğrulama
const { LEVELS, PLAYABLE_IDS } = await import(new URL('file:///' + ROOT.replace(/\\/g, '/') + '/js/world/LevelList.js').href);
assert(LEVELS.length === 16 && PLAYABLE_IDS.length === 16, 'all 16/16 campaign levels are built and playable');

console.log('errors', errors.length, errors.slice(0, 3));
assert(errors.length === 0, 'zero runtime errors across Paket D & 16-level Grand Finale');
process.exit();
