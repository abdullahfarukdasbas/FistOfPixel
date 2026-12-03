// Geri bildirim QA: düşmanlar çok basamaklı platformlara tırmanabiliyor mu + zorluk ayarı.
// F3: oyuncu Fabrika merkezindeki sahanlıkta (satır 18) bekler; merkez zemininden (satır 24)
// doğan her düşman tipi önce alt sahanlığa (satır 21), sonra oyuncunun sahanlığına çıkmalı.
process.env.QS = '?level=factory';
const H = await import('./harness.mjs');
const { boot, run, key, errors } = H;
const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
key('KeyS'); key('KeyS', 'keyup');
await run(30);
const L = game.scenes.top;
const p = L.player;
const { CONFIG } = await import(new URL('file:///' + ROOT.replace(/\\/g, '/') + '/js/config.js').href);
for (const a of L.arenas) a.state = 'cleared';

async function climbTrial(type, fromX, top, platCol, floor = 24) {
  for (const e of L.enemies) e.removed = true;
  await run(2);
  p.x = platCol * TS + 8 - p.w / 2; p.y = top * TS - p.h - 0.5; p.vx = 0; p.vy = 0;
  const e = L.spawnEnemy(type, fromX * TS, floor * TS, {});
  e.aggro = true;
  let landed = false;
  let t = 0;
  for (; t < 60 * 14; t++) {
    p.invuln = 99; p.hp = p.maxHp;
    p.x = platCol * TS + 8 - p.w / 2; p.vx = 0;
    await run(1);
    if (!e.alive) break;
    if (e.onGround && Math.abs(e.bottom - top * TS) < 2) { landed = true; break; }
  }
  assert(landed, `${type} climbs to player's platform (row ${top}) from x${fromX} in ${(t / 60).toFixed(1)} s`);
  e.removed = true;
}

// F3 fabrika merkezi: zemin satır 24, sahanlıklar 21 (63-66 / 83-86) → 18 (67-70 / 79-82) → 15 (63-66 / 83-86)
for (const type of ['thug', 'ninja', 'gunner', 'brute']) {
  await climbTrial(type, 74, 18, 68);
  await climbTrial(type, 86, 18, 69);
}
// Üç basamak: zeminden satır 15 sahanlığına
await climbTrial('thug', 72, 15, 64);

// Kule iskeleleri: avludan (satır 76) 4 basamak yukarıdaki iskeleye (satır 64)
{
  game.gotoLevel('skytower', p.exportProgress()); await run(90);
  const T2 = game.scenes.top;
  const p2 = T2.player;
  for (const a of T2.arenas) a.state = 'cleared';
  const TOPR = 64;
  for (const [type, fx] of [['ninja', 6], ['thug', 24], ['gunner', 14]]) {
    for (const e of T2.enemies) e.removed = true;
    await run(2);
    const e = T2.spawnEnemy(type, fx * TS, 76 * TS, {});
    e.aggro = true;
    let landed = false;
    let t = 0;
    p2.x = 18 * TS; p2.y = TOPR * TS - p2.h; p2.vx = 0; p2.vy = 0;
    for (; t < 60 * 25; t++) {
      p2.invuln = 99; p2.hp = p2.maxHp;
      if (p2.bottom > TOPR * TS + 4) { p2.y = TOPR * TS - p2.h; p2.vy = 0; }
      p2.x = 18 * TS; p2.vx = 0;
      if (!p2.onGround) { p2.y = TOPR * TS - p2.h; p2.vy = 0; }
      await run(1);
      if (!e.alive) break;
      if (e.onGround && Math.abs(e.bottom - TOPR * TS) < 2) { landed = true; break; }
    }
    assert(landed, `${type} climbs 4 tiers on tower scaffolds (${(t / 60).toFixed(1)} s, now row ${(e.bottom / TS).toFixed(1)})`);
  }
}

// Zorluk ayarı uygulanıyor mu
const th = L.spawnEnemy('thug', 30 * TS, 24 * TS, {});
assert(th.maxHp === Math.round(36 * CONFIG.DIFFICULTY.ENEMY_HP), 'enemy hp scaled (' + th.maxHp + ')');
th.removed = true;
const dmg = L.combat.damageModifier({ team: 'enemy' }, p);
assert(dmg === CONFIG.DIFFICULTY.ENEMY_DAMAGE, 'enemy damage multiplier ' + dmg);
assert(CONFIG.PLAYER.HURT_IFRAMES === 1.0 && CONFIG.DIFFICULTY.MAX_ATTACKERS === 3, 'iframes 1.0 s, 3 attackers');
console.log('errors', errors.length, errors.slice(0, 3));
process.exit();
