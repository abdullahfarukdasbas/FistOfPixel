// F1 sistemleri + F2 pilot bölümleri QA (BOLUM_TASARIM_PLANI.md):
// 1) Kanalizasyon (iniş): kilitli çıkış, esir hücreleri, sifon kapısı + akıntı, ızgaraya çift zıplama,
//    sahte çukur → gizli oda, güçlendirilmiş duvar (Hücum Yumruğu), kilitsiz pusu, kristal kaydı
// 2) Buzul (tırmanış → çığ): kovalamaca başlar, yakalar, düşmanları yutar, kamera geri kayamaz, biter
// 3) Uzay İstasyonu (döngü): şalter → basınç kaybı → dış gövde, düşük yerçekimi, panel → kapı + çıkış

import { boot, run, tap, key, errors, store } from './harness.mjs';

const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;

const game = await boot(ROOT);
await run(20);
const top = () => game.scenes.top && game.scenes.top.name;
let L;
let p;
const stand = (tx, row) => { p.x = tx * TS + 8 - p.w / 2; p.y = row * TS - p.h - 0.5; p.vx = 0; p.vy = 0; p.onGround = false; };
const load = async (id) => {
  game.scenes.set('level', { level: id, carry: { character: 'rook' } });
  await run(15);
  L = game.scenes.top; p = L.player;
};

// ================= 1) KANALİZASYON =================
await load('sewer');
assert(L.level.rows === 48 && L.features.objectiveTotal === 2 && L.features.crystalTotal === 3, 'sewer is a 3-floor descent with 2 cells + 3 crystals');

// Kilitli çıkış
p.invuln = 99;
const ex = L.level.exit;
p.x = ex.x + ex.w / 2 - p.w / 2; p.y = ex.y + ex.h - p.h - 1;
await run(20); await tap('KeyW'); await run(10);
assert(!L.leaving && L.toast && L.toast.text.includes('ESIRLER 0/2'), 'exit refuses with "KILITLI! ONCE ESIRLER 0/2"');

// Izgaraya çift zıplama (kristal 1 sürünme boşluğu)
stand(46, 6); await run(8);
key('Space'); await run(24); key('Space', 'keyup'); await run(30);   // tam (basılı tutulan) zıplama
assert(p.y + p.h <= 3 * TS + 1 && p.onGround, 'full jump from the ledge lands on the ceiling grate (crawlspace reachable)');
stand(41, 3); await run(20);
assert(L.features.crystals[0].got && game.save.crystalCount('sewer') === 1, 'crawlspace crystal collected and saved immediately');

// Kilitsiz pusu: kamera kilitlenmez, düşmanlar doğar
stand(28, 12); await run(70);
const amb = L.arenas.find((a) => a.id === 'sewerAmbush1');
assert(amb.active && !amb.lock && !L.camera.lockRect && L.enemies.length > 0, 'ambush spawns enemies without camera lock');
for (const e of L.enemies) e.die(null);
await run(120);
for (const e of L.enemies) if (e.alive) e.die(null);
await run(60);

// Sifon kapısı kapalı: hücre kırılınca açılır
const siphon = L.features.gate('siphon');
assert(siphon.state === 'closed' && L.level.get(55, 20) !== 0, 'siphon gate closed (solid) before prisoner 1');
const cell1 = L.features.objectives[0];
stand(102, 28); p.facing = 1; await run(5);
for (let i = 0; i < 10 && !cell1.done; i++) { await tap('KeyJ'); await run(14); }
assert(cell1.done && L.features.objectiveCount === 1, 'hitting cell 1 frees prisoner (ESIRLER 1/2)');
await run(50);
assert(siphon.state === 'open' && L.level.get(55, 20) === 0, 'prisoner 1 opens the siphon gate (tiles cleared)');

// Akıntı sola iter
stand(45, 28); await run(4);
const x0 = p.x;
await run(30);
assert(p.x < x0 - 25, 'siphon current drags the player left (' + (x0 - p.x).toFixed(0) + ' px)');

// Sahte çukur → gizli oda (çukur hasarı yok)
p.invuln = 0; p.hp = p.maxHp;
stand(8, 26); p.x = 8 * TS + 4; await run(90);
assert(p.y + p.h > 40 * TS && p.hp === p.maxHp && p.x < 14 * TS, 'fake pit drops into the hidden room on floor 3, no pit damage');
stand(5, 44); await run(10);
assert(L.features.crystals[1].got, 'hidden room crystal collected');

// Güçlendirilmiş duvar: jab kırmaz, Hücum Yumruğu kırar
const plate = L.walls.find((w) => w.def.reinforced);
let denied = 0;
const offDeny = game.bus.on('wall:deny', () => denied++);
p.invuln = 99;
stand(98, 40); p.facing = 1; await run(6);
await tap('KeyJ'); await run(20);
assert(denied >= 1 && !plate.broken, 'jab bounces off the reinforced plate (needs HUCUM YUMRUGU)');
p.setSkills(['dashPunch']);
stand(96, 40); p.facing = 1; await run(6);
await tap('ShiftLeft'); await run(25);
offDeny();
assert(plate.broken, 'dash punch breaks the reinforced plate');
stand(103, 40); await run(5); stand(104, 40); await run(10);
assert(L.features.crystals[2].got && game.save.crystalCount('sewer') === 3, 'pipe crystal collected -> 3/3 saved');

// 2. hücre → çıkış açılır
const cell2 = L.features.objectives[1];
cell2.receiveHit({ damage: 99, x: 0, y: 0 });
await run(2);
assert(L.features.exitOpen, 'both prisoners freed -> exit unlocked');

// Yeniden girişte kristaller "alınmış" görünür
await load('sewer');
assert(L.features.crystals.every((c) => c.had) && L.features.crystalCount === 3, 're-entering sewer shows the 3 crystals as already collected');

// ================= 2) BUZUL: ÇIĞ KOVALAMACASI =================
await load('glacier');
assert(L.level.rows === 40 && L.level.chase && L.level.arenas.every((a) => a.lock === false || a.id === 'glacierBoss'), 'glacier: climb + avalanche, only the station mini-boss arena is locked');
p.invuln = 99;
stand(80, 11); await run(10);
const ch = L.features.chase;
assert(ch.state === 'idle', 'avalanche idle before the alarm');
stand(88, 11); await run(4);
assert(ch.state === 'run', 'crossing the summit triggers the avalanche (CIG! KAC!)');
const runAmb = L.arenas.find((a) => a.id === 'glacierRun');
await run(70);
assert(runAmb.active && L.enemies.some((e) => e.alive), 'path enemies drop in when the chase starts');
// Bekleyen oyuncuyu yakalar
p.invuln = 0; p.hp = p.maxHp;
let caught = 0;
const offC = game.bus.on('chase:caught', () => caught++);
for (let i = 0; i < 600 && !caught; i++) { p.vx = 0; await run(1); }
offC();
assert(caught === 1 && p.hp === p.maxHp - 30, 'avalanche catches an idle player: 30 dmg + forward knock');
assert(L.camera.bounds.x > 60 * TS, 'camera cannot scroll back behind the avalanche (minX ' + (L.camera.bounds.x / TS).toFixed(1) + ')');
// Gerideki düşman yutulur
const lag = L.spawnEnemy('thug', ch.x - 30, 15 * TS, {});
const lagInfo = `cx ${lag.cx.toFixed(0)} front ${ch.x.toFixed(0)} state ${ch.state}`;
await run(12);   // yakalanma sonrası hit-stop donması geçsin
assert(!lag.alive, 'avalanche swallows enemies behind its front (' + lagInfo + ')');
// Sona ulaşınca durur
p.invuln = 99;
stand(182, 36);
for (let i = 0; i < 900 && ch.state === 'run'; i++) await run(1);
assert(ch.state === 'done' && L.camera.bounds.x === 0, 'avalanche stops at the cable car station, camera bounds restored');

// ================= 3) UZAY İSTASYONU =================
await load('station');
assert(L.features.switches.length === 1 && L.features.gate('hatch') && L.features.gate('control'), 'station has airlock switch, floor hatch and control door');
p.invuln = 99;
const sw = L.features.switches[0];
stand(7, 12); p.facing = -1; await run(5);
await tap('KeyJ'); await run(4);
assert(sw.on, 'airlock switch toggled by a punch');
stand(24, 12); await run(1);
let fell = false;
for (let i = 0; i < 300; i++) {
  await run(1);
  if (p.y > 20 * TS) { fell = true; break; }
}
assert(fell && L.features.gate('hatch').state === 'open', 'DECOMPRESSION drags the player into the open hatch -> outer hull');
await run(60);
assert(p.inLowGrav && p.onGround && Math.abs(p.bottom - 28 * TS) < 2, 'player lands on the low-gravity outer walkway');
// Panel → kapı + çıkış
const panel = L.features.objectives[0];
assert(!L.features.exitOpen && L.level.get(81, 8) !== 0, 'exit locked & control door solid before the panel');
panel.receiveHit({ damage: 1, x: 0, y: 0 });
await run(50);
assert(L.features.exitOpen && L.level.get(81, 8) === 0, 'panel opens the control door (loop shortcut) and unlocks the exit');

console.log('errors', errors.length, errors.slice(0, 3));
assert(errors.length === 0, 'zero runtime errors across F1/F2');
process.exit();
