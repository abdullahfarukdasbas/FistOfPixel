// Boss sonrasi altin toplama QA: ana boss olunce yerdeki altinlar diyalogdan / bolum sonundan once oyuncuya ucar.
process.env.QS = '';
const H = await import('./harness.mjs');
const { boot, run, tap, errors } = H;
const ROOT = process.argv[2];
let fail = 0;
const assert = (c, m) => {
  if (!c) { console.log('FAIL:', m); fail++; } else console.log('ok  ', m);
};
const url = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const game = await boot(ROOT);
await run(40);
const top = () => game.scenes.top && game.scenes.top.name;
const mkHit = (over = {}) => ({
  source: { team: 'player', isProjectile: false }, attacker: { team: 'player', onGround: true, cx: 0, x: 0, w: 10 }, target: null,
  def: { name: 'jab' }, damage: 10, baseDamage: 10, crit: false, dir: 1, knockX: 0, knockY: 0, stun: 0, hitstop: 0, shake: 0,
  heavy: false, finisher: false, launcher: false, breaksGuard: false, fromBehind: false, blocked: false, x: 0, y: 0, ...over,
});

async function scenario(withDialogue) {
  const tag = withDialogue ? 'dialogue on' : 'dialogue off';
  game.cutscenes = withDialogue;
  game.scenes.set('level', { level: 'castle' });
  await run(30);
  const L = game.scenes.top;
  for (const x of L.arenas) if (!x.isBoss) x.state = 'cleared';
  L.camera.unlock();
  for (const e of L.enemies) if (e.alive) e.die(null);
  const ba = L.arenas.find((x) => x.isBoss);
  const p = L.player;
  p.invuln = 99;
  p.x = ba.trigger.x + 8;
  p.y = ba.groundY - p.h - 0.5;
  for (let i = 0; i < 300 && !ba.boss; i++) await run(1);
  const boss = ba.boss;
  assert(boss && boss.type === 'boss', tag + ': boss spawned');
  L.pickups.clear();
  const gold0 = p.gold;
  // Birkac altin: yakin ve uzak (oyuncudan ~150px)
  const N = 6;
  for (let i = 0; i < N; i++) L.pickups.spawn('coin', p.x + (i % 2 ? 150 : 20) + i * 3, p.y - 4, 0.2);
  const coinsMax = () => { let n = 0; L.pickups.pool.forEach((c) => { if (c.def.value) n++; }); return n; };
  let atOpen = null;
  for (let i = 0; i < 2500 && boss.alive; i++) {
    if (boss.canBeHit()) boss.receiveHit(mkHit({ damage: 80 }));
    p.hp = p.maxHp;
    await run(1);
  }
  for (let i = 0; i < 900 && !L.dialogue && top() === 'level' && !L.victoryShown; i++) {
    p.hp = p.maxHp;
    await run(1);
  }
  atOpen = { coins: coinsMax(), gold: p.gold, dlg: !!L.dialogue, shown: L.victoryShown, scene: top() };
  assert(atOpen.coins === 0, tag + ': no coins left on the field when the dialogue opens / level ends (' + atOpen.coins + ')');
  assert(atOpen.gold >= gold0 + N, tag + ': gold increased by at least the spawned coins (' + (atOpen.gold - gold0) + ' >= ' + N + ')');
  if (withDialogue) assert(atOpen.dlg, 'dialogue opened after the coins');
  // Bolum tamamlanir
  for (let i = 0; i < 1200 && top() === 'level'; i++) { p.hp = p.maxHp; await run(1); if (L.dialogue) { await tap('Enter'); await tap('Enter'); } }
  assert(top() !== 'level', tag + ': level proceeds to the end screens (' + top() + ')');
}

await scenario(false);
await scenario(true);
game.cutscenes = false;

assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(fail === 0 ? 'ALL PASSED (test31)' : `${fail} FAILED (test31)`);
process.exit(fail === 0 ? 0 : 1);
