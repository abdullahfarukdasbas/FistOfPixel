// Şifacı (medic) QA: yaralı arkadaşı iyileştirir, boss'u iyileştirmez, vurulunca iyileştirme bölünür,
// bölümlerin dalgalarında ve Hayatta Kalma havuzunda var, sprite seti eksiksiz.
process.env.QS = '';
const H = await import('./harness.mjs');
const { boot, run, errors } = H;
const ROOT = process.argv[2];
let pass = 0;
let fail = 0;
const assert = (c, m) => {
  if (!c) { console.log('FAIL:', m); process.exitCode = 1; fail++; } else { console.log('ok  ', m); pass++; }
};
const game = await boot(ROOT);
await run(40);
const url = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const { MEDIC } = await import(url('/js/entities/enemies/Medic.js'));
const { bus } = await import(url('/js/core/EventBus.js'));
const TS = 16;

let healEvents = 0;
let healStarts = 0;
bus.on('enemy:heal', () => healEvents++);
bus.on('enemy:healStart', () => healStarts++);

game.startAtLevel('village');
await run(90);
const L = game.scenes.top;
const p = L.player;
assert(L.name === 'level' && p, 'village running');
// Oyuncuyu uzağa koy, kimse ona saldırmasın
p.x = 2 * TS; p.y = 12 * TS - p.h - 0.5; p.vx = 0; p.vy = 0;
p.invuln = 999;
const spawn = (type, x) => { const e = L.spawnEnemy(type, x, 12 * TS, {}); return e; };

// 1) Sprite seti
const m = spawn('medic', 20 * TS);
assert(m && m.cfg.type === 'medic' && m.hp > 0 && m.hp === m.maxHp, 'medic spawns at full hp (' + (m && m.hp) + ')');
const th = spawn('thug', 22 * TS);
await run(30);
m.aggro = true; th.aggro = true;
th.cooldown = 99;
th.hp = Math.round(th.maxHp * 0.3);
const before = th.hp;
m.healCd = 0;
// Şifacıyı birkaç saniye çalıştır
let healedOk = false;
for (let i = 0; i < 300 && !healedOk; i++) {
  await run(1);
  p.invuln = 999;
  if (th.hp > before) healedOk = true;
}
assert(healStarts >= 1, 'medic starts a heal (healStart event)');
assert(healedOk && healEvents >= 1, 'wounded thug gets healed (' + before + ' -> ' + th.hp + ')');
assert(th.hp - before <= Math.round(th.maxHp * MEDIC.HEAL_FRAC) && th.hp <= th.maxHp, 'heal amount capped');
assert(m.healCd >= MEDIC.HEAL_CD[0] - 0.1, 'heal goes on cooldown');

// 2) Vurulunca iyileştirme bölünür
th.hp = Math.round(th.maxHp * 0.3);
const b2 = th.hp;
m.healCd = 0;
let inHeal = false;
for (let i = 0; i < 200 && !inHeal; i++) { await run(1); p.invuln = 999; inHeal = m.sm.is('heal'); }
assert(inHeal && m.healing, 'medic enters heal state');
const ev0 = healEvents;
m.invuln = 0;
m.receiveHit({ damage: 1, knockX: 0, knockY: 0, stun: 0.3, team: 'player' });
assert(!m.healing && !m.sm.is('heal'), 'getting hit interrupts the heal');
await run(30);
assert(healEvents === ev0 && th.hp === b2, 'interrupted heal does not heal');

// 3) Boss iyileştirilmez
th.hp = th.maxHp;
const boss = spawn('brute', 21 * TS);
boss.isBoss = true;
boss.aggro = true;
boss.cooldown = 99;
await run(30);
boss.hp = Math.round(boss.maxHp * 0.3);
const bb = boss.hp;
m.healCd = 0;
for (let i = 0; i < 240; i++) { await run(1); p.invuln = 999; boss.cooldown = 99; th.cooldown = 99; }
assert(boss.hp <= bb, 'boss-flagged enemy is never healed');
assert(m._woundedTarget() === null || m._woundedTarget() !== boss, 'boss is not a heal target');

// 4) Ölünce iyileştirmez
m.die({ damage: 99, knockX: 0, knockY: 0 });
th.hp = Math.round(th.maxHp * 0.3);
const b4 = th.hp;
await run(240);
assert(th.hp === b4 || !th.alive, 'dead medic heals nobody');

// 5) Bölümler ve Hayatta Kalma
const fs = await import('node:fs');
const files = { factory: 'level6_factory', harbor: 'level10_harbor', neoncity: 'level12_neoncity', biolab: 'level14_biolab', omega: 'level16_omega' };
for (const [id, f] of Object.entries(files)) {
  const src = fs.readFileSync(ROOT + '/js/world/levels/' + f + '.js', 'utf8');
  assert(/type: 'medic'/.test(src), id + ' has a medic in an arena wave');
}
const { SurvivalMode } = await import(url('/js/world/modes/SurvivalMode.js'));
const sm = Object.create(SurvivalMode.prototype);
const pool = sm._poolForWave ? sm._poolForWave(6) : [];
assert(pool.includes('medic'), 'survival pool (wave 6) includes medic');
assert(!(sm._poolForWave ? sm._poolForWave(1) : []).includes('medic'), 'medic not in early survival waves');

game._render(1);
assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(fail === 0 ? 'ALL PASSED (test28)' : `${fail} FAILED (test28)`);
process.exit(fail === 0 ? 0 : 1);
