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
const { pathToFileURL } = await import('node:url');
const { PixelFont } = await import(pathToFileURL(ROOT + '/js/ui/PixelFont.js').href);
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
  // Metin ve kutu birlikte durur (metin merkezi = kutu merkezi)
  const drawn = [];
  const _d = PixelFont.draw;
  PixelFont.draw = function (rr, t, x, ...rest) { drawn.push(x); return _d.call(this, rr, t, x, ...rest); };
  L._drawHud(r);
  PixelFont.draw = _d;
  const bc = L.speechRects[0].x + L.speechRects[0].w / 2;
  assert(drawn.some((x) => Math.abs(x - bc) <= 1), `${levelId}: metin kutuyla ayni yerde (kutu merkezi ${bc}, metin x ${drawn.join(',')})`);
  // Oyuncu uzaklasinca (konusan ekran disi) balon cizilmez
  if (levelId === 'village') {
    L.player.x += 14 * 16;
    L.camera && L.camera.snap && L.camera.snap();
    await run(2);
    L._drawHud(r);
    assert(L.speechRects.length === 0, `${levelId}: konusan ekran disinda balon yok (${JSON.stringify(L.speechRects)})`);
  }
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

// Yakinlik + titreme: balon sadece oyuncu konusana ~3 kare yakinken gorunur; kamera kayarken balon konusanla ayni kayar
{
  game.scenes.set('level', { level: 'forest' });
  await run(30);
  const L = game.scenes.top;
  const f = L.features.friends[0];
  const r = game.renderer;
  game.save.rescue(f.id);
  L.banner = null; L.player.invuln = 999;
  const place = async (dx) => {
    L.player.x = f.x + dx; L.player.y = f.y - L.player.h; L.player.vx = 0;
    await run(3); L.camera.snap && L.camera.snap(); await run(2);
    f.talkT = 4; f.lineIdx = 0;
    L.render(r, 1); L._drawHud(r);
    return L.speechRects.length;
  };
  assert((await place(-10)) === 1, 'yakinlik: yakinken balon var');
  assert((await place(-5 * 16)) === 0, 'yakinlik: ~5 kare uzakta balon yok');
  assert((await place(10)) === 1, 'yakinlik: geri donunce (soz hala aktif) balon yine var');
  // Yurume: balon x - konusan ekran x sabit (|fark| <= 1 px, balon x tam sayi)
  const diffs = [];
  let intOk = true;
  L.player.x = f.x - 20; L.player.y = f.y - L.player.h;
  await run(3); L.camera.snap && L.camera.snap();
  for (let i = 0; i < 60; i++) {
    L.player.x += 0.6; L.player.y = f.y - L.player.h;
    await run(1);
    f.talkT = 4;
    L.render(r, 1); L._drawHud(r);
    const b = L.speechRects[0];
    if (!b) continue;
    const v = L._renderView;
    const sprX = f.x + r.snap(-v.x + v.sx);
    if (!Number.isInteger(b.x) || !Number.isInteger(b.y)) intOk = false;
    diffs.push(b.x + Math.round(b.w / 2) - sprX);
  }
  const spread = Math.max(...diffs) - Math.min(...diffs);
  assert(diffs.length >= 50, `titreme: yururken balon surekli gorunur (${diffs.length}/60)`);
  assert(intOk, 'titreme: balon konumu tam sayi');
  assert(spread <= 1, `titreme: balon-konusan ekran farki sabit (yayilim ${spread})`);
}

// Bildirim kuyrugu: iki bildirim arka arkaya, ikisi de sirayla gosterilir; kopya ve tasma yok
{
  game.scenes.set('level', { level: 'village' });
  await run(10);
  const L = game.scenes.top;
  L.toast = null; L.toastQueue = [];
  const shown = [];
  const _tk = L._tickUi.bind(L); L._tickUi = (dt) => { _tk(dt); if (L.toast && shown[shown.length - 1] !== L.toast.text) shown.push(L.toast.text); };
  L._showToast('AAA', 1.0); L._showToast('BBB', 1.0); L._showToast('BBB', 1.0); L._showToast('AAA', 1.0);
  assert(L.toast.text === 'AAA' && L.toastQueue.length === 1, 'kuyruk: kopyalar eklenmez');
  for (let i = 0; i < 10; i++) L._showToast('X' + i, 1.0);
  assert(L.toastQueue.length <= 4, 'kuyruk sinirli (' + L.toastQueue.length + ')');
  L.toast = null; L.toastQueue = []; shown.length = 0;
  L._showToast('AAA', 1.0); L._showToast('BBB', 1.0);
  await run(300);
  assert(shown.join(',') === 'AAA,BBB', 'kuyruk: ikisi de sirayla gosterildi (' + shown.join(',') + ')');
  assert(!L.toast && L.toastQueue.length === 0, 'kuyruk bosaldi');
}

assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(fail === 0 ? 'ALL PASSED (test34)' : `${fail} FAILED (test34)`);
process.exit(fail === 0 ? 0 : 1);
