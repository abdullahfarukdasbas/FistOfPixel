// Konusma balonu QA: kurtarilan koylu/esir konusurken buyuk afis HIC acilmaz (HUD sayaci artar),
// balon ekran icinde kalir. Bolum 1 koy (kafesler), Bolum 3 kanalizasyon (hucreler) ve
// kurtarilmis dostlarin (Hasan/Ayse/Osman) bulundugu bolumler (forest, factory, desert, volcano, biolab, omega).
process.env.QS = '';
const H = await import('./harness.mjs');
const { boot, run, errors } = H;
const ROOT = process.argv[2];
let fail = 0;
const assert = (c, m) => {
  if (!c) { console.log('FAIL:', m); fail++; } else console.log('ok  ', m);
};
const game = await boot(ROOT);
await run(40);

async function check(levelId) {
  game.scenes.set('level', { level: levelId });
  await run(30);
  const L = game.scenes.top;
  const cages = L.features.objectives.filter((o) => (o.kind === 'cage' || o.kind === 'cell') && o.def.say);
  if (!cages.length) { console.log('skip', levelId, '(esir yok)'); return; }
  const o = cages[0];
  L.player.invuln = 999;
  L.player.x = o.cx; L.player.y = o.y;
  L.banner = null; // bolum basligi afisi
  const before = L.features.objectiveCount;
  o.receiveHit({ damage: 999, x: o.cx, y: o.y });
  await run(25); // objective:done -> balon cikmis, afis ACILMAMALI
  assert(!L.banner, `${levelId}: afis yok, balon var (${L.banner && L.banner.text})`);
  assert(L.features.objectiveCount === before + 1, `${levelId}: HUD sayaci artti (${before} -> ${L.features.objectiveCount})`);
  const r = game.renderer;
  L._drawHud(r);
  const rects = L.speechRects;
  assert(rects.length >= 1, `${levelId}: balon dikdortgeni var`);
  const b = rects[0];
  assert(b.x >= 0 && b.y >= 0 && b.x + b.w <= r.width && b.y + b.h <= r.height, `${levelId}: balon ekran icinde (${b.x},${b.y},${b.w},${b.h})`);
}

await check('village');
for (const id of ['sewer']) await check(id);

// Kurtarilmis dost konusurken (balon) afis acilmaz; fayda metni bildirimde (toast)
async function checkFriend(levelId) {
  game.scenes.set('level', { level: levelId });
  await run(30);
  const L = game.scenes.top;
  const f = L.features.friends[0];
  if (!f) { console.log('skip', levelId, '(dost yok)'); return; }
  game.save.rescue(f.id);
  L.banner = null;
  L.player.invuln = 999;
  L.player.x = f.x - 10; L.player.y = f.y - L.player.h;
  await run(8);
  L.camera && L.camera.snap && L.camera.snap();
  await run(4);
  assert(f.talkT > 0, `${levelId}: ${f.id} konusuyor`);
  assert(!L.banner, `${levelId}: dost konusurken afis yok (${L.banner && L.banner.text})`);
  L._drawHud(game.renderer);
  const b = L.speechRects[0];
  const r = game.renderer;
  assert(b && b.x >= 0 && b.y >= 0 && b.x + b.w <= r.width && b.y + b.h <= r.height, `${levelId}: dost balonu ekran icinde (${b && b.x},${b && b.y},${b && b.w},${b && b.h})`);
}
for (const id of ['forest', 'factory', 'desert', 'volcano', 'biolab', 'omega']) await checkFriend(id);

assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(fail === 0 ? 'ALL PASSED (test34)' : `${fail} FAILED (test34)`);
process.exit(fail === 0 ? 0 : 1);
