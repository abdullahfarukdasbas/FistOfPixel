// Konusma balonu QA: kurtarilan koylu balonu buyuk yazi bandinin (afis) USTUNDE cizilir,
// ekran icinde kalir. Bolum 1 koy (kafesler) ve Bolum 3 kanalizasyon (hucreler).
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
  o.receiveHit({ damage: 999, x: o.cx, y: o.y });
  await run(25); // objective:done -> afis acik, balon cikmis
  assert(!!L.banner, `${levelId}: afis acik (${L.banner && L.banner.text})`);
  // Cizim sirasini kaydet: afis bandi (y=90,h=21) ile balonun kenar dikdortgeni
  const r = game.renderer;
  const calls = [];
  const orig = r.rect.bind(r);
  r.rect = (x, y, w, h, c) => { calls.push({ x, y, w, h, c }); return orig(x, y, w, h, c); };
  L._drawHud(r);
  r.rect = orig;
  const bannerIdx = calls.findIndex((q) => q.y === 90 && q.w === r.width && q.h === 21);
  const edgeIdx = calls.findIndex((q) => q.c === '#2a2236');
  assert(bannerIdx >= 0 && edgeIdx > bannerIdx, `${levelId}: balon afisten SONRA cizilir (${edgeIdx} > ${bannerIdx})`);
  const rects = L.speechRects;
  assert(rects.length >= 1, `${levelId}: balon dikdortgeni var`);
  const b = rects[0];
  assert(b.x >= 0 && b.y >= 0 && b.x + b.w <= r.width && b.y + b.h <= r.height, `${levelId}: balon ekran icinde (${b.x},${b.y},${b.w},${b.h})`);
}

await check('village');
for (const id of ['sewer']) await check(id);

assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(fail === 0 ? 'ALL PASSED (test34)' : `${fail} FAILED (test34)`);
process.exit(fail === 0 ? 0 : 1);
