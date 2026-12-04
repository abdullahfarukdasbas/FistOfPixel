// Özellik 6 QA: kurtarılan köylülerin somut faydaları
// (kayıt, Hasan indirimi, Ayşe kristal pusulası, Osman kilitli kapak/ödül odası, bildirimler).
process.env.QS = '?level=forest';
const H = await import('./harness.mjs');
const { boot, run, errors } = H;
const ROOT = process.argv[2];
let fails = 0;
const assert = (c, m) => { if (!c) { fails++; console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
await run(20);
const url = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const { validate, SaveSystem } = await import(url('/js/save/SaveSystem.js'));
const { CONFIG } = await import(url('/js/config.js'));
const load = async (id) => { game.scenes.set('level', { level: id }); await run(30); return game.scenes.top; };
const stand = (L, tx, row) => { const p = L.player; p.x = tx * TS + 8 - p.w / 2; p.y = row * TS - p.h - 0.5; p.vx = 0; p.vy = 0; p.invuln = 99; };
const standAt = (L, f) => stand(L, Math.floor(f.x / TS), Math.round(f.y / TS));
const away = async (L) => { stand(L, 3, Math.round(L.features.friends[0].y / TS)); L.features.friends[0].near = false; L.features.friends[0].talkT = 0; await run(3); };
const SAVE = { version: 1, highScore: 5, bestCombo: 2, selectedCharacter: 'rook', settings: {}, unlocked: {}, crystals: {}, stars: {}, progress: null };

// ---------- 1) Kayıt: eski kayıt çökmeden yüklenir, varsayılan uygulanır ----------
const v0 = validate({ ...SAVE, unlocked: { village: {} } });
assert(v0 && v0.rescued && !v0.rescued.hasan && !v0.rescued.ayse && !v0.rescued.osman, 'old save (village not finished, no rescued field): nobody rescued');
assert(v0.perks.shopDiscount === 0 && v0.perks.crystalCompass === false, 'old save: default perks empty');
const v1 = validate({ ...SAVE, unlocked: { village: {}, castle: {} } });
assert(v1.rescued.hasan && v1.rescued.ayse && v1.rescued.osman, 'old save with village finished (castle open): all three counted rescued');
const v2 = validate({ ...SAVE, rescued: { hasan: true, ayse: 'x', osman: 5 }, perks: { shopDiscount: 99, crystalCompass: 'yes' } });
assert(v2.rescued.hasan === true && v2.rescued.ayse === false && v2.rescued.osman === false, 'garbage rescued values are cleaned');
assert(v2.perks.shopDiscount === 2 && v2.perks.crystalCompass === false, 'garbage perks are clamped / cleaned');
const v3 = validate({ ...SAVE, rescued: 'oops', perks: [1, 2] });
assert(v3 && !v3.rescued.hasan && v3.perks.shopDiscount === 0, 'non-object rescued/perks do not crash');

// ---------- 2) Köyde kafes kırılınca kalıcı kayıt ----------
game.save.reset();
assert(!game.save.isRescued('hasan') && !game.save.isRescued('ayse') && !game.save.isRescued('osman'), 'fresh save: nobody rescued');
let L = await load('village');
const cages = L.features.objectives.filter((o) => o.kind === 'cage');
cages[0].receiveHit({ damage: 999, x: cages[0].cx, y: cages[0].y });
await run(2);
assert(game.save.isRescued('hasan') && !game.save.isRescued('ayse'), 'breaking cage 1 rescues Hasan only');
cages[1].receiveHit({ damage: 999, x: cages[1].cx, y: cages[1].y });
cages[2].receiveHit({ damage: 999, x: cages[2].cx, y: cages[2].y });
await run(2);
assert(game.save.isRescued('ayse') && game.save.isRescued('osman'), 'cages 2 and 3 rescue Ayse and Osman');
const reload = new SaveSystem();
assert(reload.isRescued('hasan') && reload.isRescued('ayse') && reload.isRescued('osman'), 'rescued flags persist in storage (new SaveSystem reads them)');
assert(game.save.rescue('hasan') === false, 'rescuing twice reports no change');

// ---------- 3) Hasan: dükkân indirimi ----------
game.save.reset();
L = await load('forest');
let fr = L.features.friends[0];
standAt(L, fr); await run(10);
assert(game.save.perks.shopDiscount === 0 && game.save.shopDiscount() === 0, 'unrescued Hasan gives no discount');
game.save.rescue('hasan');
await away(L);
standAt(L, fr); await run(10);
assert(game.save.perks.shopDiscount === 1 && Math.abs(game.save.shopDiscount() - CONFIG.FRIEND_PERKS.HASAN_DISCOUNT) < 1e-9, 'rescued Hasan in forest: 20% discount saved');
assert(L.toast && /HASAN: DUKKANLARDA %20 INDIRIM/.test(L.toast.text), 'notification: ' + (L.toast && L.toast.text));
game.scenes.push('shop', { player: L.player, mode: 'shop' });
await run(30);
const shop = game.scenes.top;
const up0 = shop.items[0];
assert(shop.discount === 0.2 && shop.priceOf(up0) === Math.round(up0.price() * 0.8), `shop price discounted ${up0.price()} -> ${shop.priceOf(up0)}`);
const chk = shop.items.filter((i) => i.kind !== 'exit').every((i) => shop.priceOf(i) === Math.max(1, Math.round(i.price() * 0.8)));
assert(chk, 'every shop item uses the discounted price');
L.player.gold = 30;
shop.index = 0;
const pr0 = shop.priceOf(up0);
shop._tryBuy();
assert(L.player.gold === 30 - pr0 && L.player.upgrades.hp === 1, 'buying charges the discounted price (gold ' + L.player.gold + ')');
await run(20);
game.scenes.pop();
await run(5);
reload.data = game.save.data;
assert(new SaveSystem().perks.shopDiscount === 1, 'discount perk persists in storage');
// volkan: ek bonus
L = await load('volcano');
fr = L.features.friends[0];
const toasts = []; const _st = L._showToast.bind(L); L._showToast = (t, d) => { toasts.push(t); _st(t, d); };
const shown = []; const _tk = L._tickUi.bind(L); L._tickUi = (dt) => { _tk(dt); if (L.toast && shown[shown.length - 1] !== L.toast.text) shown.push(L.toast.text); };
standAt(L, fr); await run(10);
assert(game.save.perks.shopDiscount === 2 && Math.abs(game.save.shopDiscount() - 0.25) < 1e-9, 'Hasan again in volcano: bonus makes it 25%');
assert(toasts.some((t) => /EK %5/.test(t)), 'bonus notification: ' + toasts.join('|'));
await run(400);
assert(shown.some((t) => /EK %5/.test(t)), 'perk toast is actually displayed even if a gift toast follows: ' + shown.join('|'));
game.scenes.push('shop', { player: L.player, mode: 'shop' });
await run(10);
assert(game.scenes.top.discount === 0.25, 'shop opens with 25% discount');
game.scenes.pop();
await run(3);

// ---------- 4) Ayşe: kristal pusulası ----------
game.save.reset();
L = await load('factory');
fr = L.features.friends[0];
assert(L.features.nearestCrystal() !== null, 'nearestCrystal works without compass perk (query only)');
game.save.rescue('ayse');
standAt(L, fr); await run(10);
assert(game.save.perks.crystalCompass === true, 'rescued Ayse unlocks the crystal compass (saved)');
assert(L.toast && /KRISTAL PUSULASI/.test(L.toast.text), 'compass notification: ' + (L.toast && L.toast.text));
assert(new SaveSystem().perks.crystalCompass === true, 'compass persists in storage');
stand(L, 33, 4); await run(2);
let nc = L.features.nearestCrystal();
assert(nc && nc.crystal.index === 2, 'compass points to nearest uncollected crystal (index ' + (nc && nc.crystal.index) + ')');
nc.crystal.got = true;
nc = L.features.nearestCrystal();
assert(nc && nc.crystal.index === 1, 'after collecting it, compass moves on to the next (index ' + (nc && nc.crystal.index) + ')');
nc.crystal.had = true;
nc = L.features.nearestCrystal();
assert(nc && nc.crystal.index === 0, 'previously saved crystals are skipped (index ' + (nc && nc.crystal.index) + ')');
await run(40);
L.features.crystals[0].got = true;
assert(L.features.nearestCrystal() === null, 'no crystal left -> compass hidden');
const old = L.features.crystals; L.features.crystals = L.features.crystals.map((c) => ({ ...c, got: false, had: false }));
await run(30);
L.features.crystals = old;
// gerçek alım: oyuncu kristalin üstüne gelince pusula sıradakine geçer
L = await load('factory');
stand(L, 33, 4);
L.features.crystals[0].had = true; L.features.crystals[1].had = true;
await run(5);
assert(L.features.nearestCrystal().crystal.index === 2, 'compass at crystal 3');
const c3 = L.features.crystals[2];
L.player.x = c3.x - L.player.w / 2; L.player.y = c3.y - L.player.h / 2;
await run(5);
assert(c3.got === true && L.features.nearestCrystal() === null, 'picking the crystal up removes it from the compass');

// ---------- 5) Ayşe sözleri gerçek kristal yerini tarif eder ----------
const lines6 = (await load('factory')).features.friends[0].lines.join(' ');
assert(/KIRIS|VINC/.test(lines6) && /KRISTAL/.test(lines6), 'factory Ayse hints the crane-beam crystal');
const lines14 = (await load('biolab')).features.friends[0].lines.join(' ');
assert(/KAPSUL/.test(lines14) && /KRISTAL/.test(lines14), 'biolab Ayse hints the glass capsule crystal');

// ---------- 6) Osman: kilitli kapak + ödül odası ----------
for (const [lvl, hx, rowGate, roomRow, stepRow] of [['desert', 65, 20, 24, 23], ['omega', 143, 36, 39, 39]]) {
  game.save.reset();
  L = await load(lvl);
  fr = L.features.friends[0];
  const g = L.features.gate('osmanHatch');
  assert(fr.id === 'osman' && fr.opens === 'osmanHatch' && g && g.state === 'closed', `${lvl}: Osman has a locked hatch (closed)`);
  assert(L.level.get(hx, rowGate) !== 0, `${lvl}: hatch tile is solid`);
  standAt(L, fr); await run(30);
  assert(g.state === 'closed', `${lvl}: hatch stays closed when Osman is not rescued`);
  game.save.rescue('osman');
  await away(L);
  standAt(L, fr); await run(10);
  assert(g.state !== 'closed', `${lvl}: talking to rescued Osman opens the hatch`);
  assert(L.toast && /BU KAPIYI BILIRIM/.test(L.toast.text), `${lvl}: notification: ` + (L.toast && L.toast.text));
  await run(150);
  assert(g.state === 'open' && L.level.get(hx, rowGate) === 0, `${lvl}: hatch tile is now empty`);
  // oda ödülü
  stand(L, hx - 3, roomRow);
  const gold0 = L.player.gold;
  const hp0 = L.player.hp;
  L.player.hp = Math.max(1, L.player.hp - 30);
  for (let tx = hx - 4; tx <= hx + 6; tx++) { stand(L, tx, roomRow); await run(4); }
  assert(L.player.gold > gold0, `${lvl}: reward room gold collected (+${L.player.gold - gold0})`);
  assert(L.player.hp > hp0 - 30, `${lvl}: reward room heals (hp ${L.player.hp})`);
  // oyuncu kapaktan geri çıkabilir (basamak üstünden zıplama mesafesi)
  const stepTop = stepRow * TS;
  assert(stepTop - rowGate * TS <= 52 && stepTop - rowGate * TS > 0, `${lvl}: step to hatch within single jump (${stepTop - rowGate * TS}px)`);
}

// ---------- 7) Hasan'ın tekrar karşılaşması ikinci kez bildirim vermez ----------
game.save.reset();
game.save.rescue('hasan');
L = await load('forest');
fr = L.features.friends[0];
standAt(L, fr); await run(10);
const first = game.save.perks.shopDiscount;
L.banner = null; L.toast = null;
await away(L);
standAt(L, fr); await run(10);
assert(first === 1 && game.save.perks.shopDiscount === 1 && !L.toast, 'meeting Hasan again in the same stage gives no duplicate notification');

assert(errors.length === 0, 'no runtime errors (' + errors.length + ')');
if (errors.length) console.log(errors.slice(0, 3));
console.log(fails ? `test21: ${fails} failed` : 'test21: all passed');
process.exit(fails ? 1 : 0);

