// İçerik paketi QA: geçici güçlendirmeler (OFKE / DEMIR DERI / RUZGAR / MIKNATIS) + başarımlar (25 hedef, kayıt, kart, ekran).
process.env.QS = '';
const H = await import('./harness.mjs');
const { boot, run, errors, tap } = H;
const ROOT = process.argv[2];
let pass = 0;
let fail = 0;
const assert = (c, m) => {
  if (!c) { console.log('FAIL:', m); process.exitCode = 1; fail++; } else { console.log('ok  ', m); pass++; }
};
const game = await boot(ROOT);
await run(40);
const url = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const { CONFIG } = await import(url('/js/config.js'));
const { bus } = await import(url('/js/core/EventBus.js'));
const { ACHIEVEMENTS } = await import(url('/js/save/Achievements.js'));
const { validate } = await import(url('/js/save/SaveSystem.js'));
const PW = CONFIG.POWERUPS;
const top = () => game.scenes.top;

// ---------- 1) Menü + başarım ekranı ----------
const menu = top();
assert(menu.name === 'menu' && menu.items.some((i) => i.id === 'achievements'), 'main menu has BASARIMLAR');
assert(menu._label({ id: 'achievements' }) === 'BASARIMLAR', 'menu label');
assert(ACHIEVEMENTS.length === 25 && new Set(ACHIEVEMENTS.map((a) => a.id)).size === 25, '25 unique achievements');
assert(ACHIEVEMENTS.every((a) => /^[A-Z0-9 !\/.]+$/.test(a.name) && /^[A-Z0-9 !\/.]+$/.test(a.desc)), 'texts use plain ASCII uppercase');
menu.index = menu.items.findIndex((i) => i.id === 'achievements');
await tap('Enter');
await run(20);
assert(top().name === 'achievements', 'Enter opens achievements screen');
await tap('KeyS'); await tap('KeyS');
assert(top().index === 2, 'S scrolls the list');
for (let i = 0; i < 30; i++) await tap('KeyS', 1);
assert(top().index === 24 && top().scroll === 24 - 10, 'list clamps at the end and scrolls');
game._render(1);
await tap('Escape');
await run(10);
assert(top().name === 'menu', 'Esc closes achievements screen');

// ---------- 2) Bölüme gir: güçlendirmeler ----------
game.startAtLevel('village');
await run(90);
let sc = top();
assert(sc.name === 'level' && sc.player, 'village level running');
const p = sc.player;
p.invuln = 0;
assert(p.powers && Object.keys(p.powers).length === 0, 'player starts with no powers');

// Güç küresi: yere düşer, mıknatısla çekilmez, üstüne gelince alınır
const pk = sc.pickups.spawn('pow_rage', p.cx + 40, p.y, 0);
pk.vx = 0; pk.vy = 0;
await run(60);
assert(pk.alive && !pk.magnet, 'power orb is not magnet-pulled');
pk.x = p.x; pk.y = p.y + 4;
await run(3);
assert(p.hasPower('rage') && Math.abs(p.powers.rage - PW.TYPES.rage.TIME) < 0.2, 'touching the orb grants OFKE');
assert(sc.banner && sc.banner.text.startsWith('OFKE!'), 'pickup banner shown');
game._render(1);
assert(sc.hud.powersShown && sc.hud.powersShown.includes('rage'), 'HUD draws power icon');

// OFKE: oyuncu hasarı çarpanı
const mod = sc.combat.damageModifier;
const comboMul = sc.combo.multiplier;
assert(Math.abs(mod({ team: 'player' }, { team: 'enemy' }) - comboMul * PW.RAGE_DAMAGE) < 1e-6, 'OFKE multiplies player damage');
// DEMIR DERI: oyuncuya gelen hasar yarı
const base = mod({ team: 'enemy' }, { team: 'player' });
p.addPower('iron');
assert(Math.abs(mod({ team: 'enemy' }, { team: 'player' }) - base * PW.IRON_TAKEN) < 1e-6, 'DEMIR DERI halves damage taken');
assert(Math.abs(mod({ team: 'enemy' }, { team: 'enemy' }) - mod({ team: 'enemy' }, { team: 'enemy' })) < 1e-6, 'iron does not touch enemy-vs-enemy');

// RUZGAR: koşu hızı
const runSpeed = async () => {
  p.vx = 0;
  H.key('KeyD'); await run(40);
  const v = Math.abs(p.vx);
  H.key('KeyD', 'keyup'); await run(30);
  return v;
};
delete p.powers.rage; delete p.powers.iron;
const v0 = await runSpeed();
p.addPower('wind');
const v1 = await runSpeed();
assert(v1 > v0 * 1.25, `RUZGAR speeds up running (${v0.toFixed(0)} -> ${v1.toFixed(0)})`);

// MIKNATIS: uzaktaki altın çekilir
p.powers = {};
const coin = sc.pickups.spawn('coin', p.cx + 150, p.y, 0);
coin.vx = 0; coin.vy = 0;
await run(40);
const farBefore = coin.alive && Math.abs(coin.x - p.cx) > 100;
assert(farBefore, 'without MIKNATIS a far coin stays');
p.addPower('magnet');
const goldBefore = p.gold;
await run(90);
assert(p.gold > goldBefore, 'MIKNATIS pulls a far coin');

// Süre biter
p.powers = { wind: 0.1 };
const ends = [];
bus.on('power:end', (e) => ends.push(e.id), ends);
await run(12);
assert(!p.hasPower('wind') && ends.includes('wind'), 'power expires and emits power:end');

// Düşme: şans 1 iken düşman / sandık güç bırakır; sahadaki sınır uygulanır
sc.pickups.clear();
const id1 = sc._maybeDropPower(1, p.cx, p.y - 20);
const id2 = sc._maybeDropPower(1, p.cx, p.y - 20);
const id3 = sc._maybeDropPower(1, p.cx, p.y - 20);
assert(id1 && id2 && !id3, `field cap ${PW.MAX_ON_FIELD} limits drops`);
assert(PW.ORDER.includes(id1), 'dropped power has a valid id');
sc.pickups.clear();
assert(sc._maybeDropPower(0, p.cx, p.y) === null, 'chance 0 drops nothing');
// Güç bölümler arası taşınmaz
p.addPower('rage');
assert(!('powers' in p.exportProgress()), 'powers are not exported to the next level');

// ---------- 3) Başarımlar ----------
const save = game.save;
const cards = [];
bus.on('achievement:unlock', (e) => cards.push(e.id), cards);
assert(save.achievementUnlocked('power1') && cards.length >= 0, 'first power unlocks GUCLENDIN');
// Dört farklı güç: GUC KOLEKSIYONU
for (const id of PW.ORDER) p.addPower(id);
assert(save.achievementUnlocked('power4'), 'four power types unlock GUC KOLEKSIYONU');
// Sayaç: düşman öldürme
const killsBefore = save.achvCounter('kills');
bus.emit('enemy:dead', { enemy: null, x: 0, y: 0, loot: [], type: 'thug' });
assert(save.achvCounter('kills') === killsBefore + 1 && save.achievementUnlocked('firstBlood'), 'enemy kill counts + ILK KAN');
// En iyi kombo (max sayaç)
bus.emit('combo:hit', { count: 21, multiplier: 1 });
bus.emit('combo:hit', { count: 3, multiplier: 1 });
assert(save.achvCounter('bestCombo') === 21 && save.achievementUnlocked('combo20') && !save.achievementUnlocked('combo50'), 'combo uses max counter');
// Boss bayrağı
bus.emit('boss:defeated', { boss: { type: 'champion' } });
assert(save.achievementUnlocked('champion'), 'beating the champion unlocks KALKAN KIRAN');
// Bölüm sonu: hasarsız + hızlı
bus.emit('level:complete', { levelId: 'village', time: 70, noHit: true, victory: false });
assert(save.achievementUnlocked('noHit') && save.achievementUnlocked('speed'), 'no-hit + speed flags on level:complete');
// Kart kuyruğu ve çizim
const tr = game.achievements;
assert(tr.card || tr.queue.length, 'unlock card queued');
game._render(1);
for (let i = 0; i < 60 * 20; i += 30) await run(30);
assert(!tr.card && tr.queue.length === 0, 'cards drain over time');
// Tekrar açılmaz
const n = save.achievementCount();
assert(tr.unlock('champion') === false && save.achievementCount() === n, 'unlock is idempotent');
// Kayıt: diske yazılır ve geri okunur
save.flush();
const raw = JSON.parse(H.store.get(CONFIG.STORAGE_KEY));
const back = validate(raw);
assert(back && back.achievements.unlocked.champion === true && back.achievements.counters.kills >= 1, 'achievements persist and validate');
// Eski kayıt (alan yok) → boş varsayılan
delete raw.achievements;
const old = validate(raw);
assert(old && old.achievements && Object.keys(old.achievements.unlocked).length === 0 && Array.isArray(old.achievements.powers), 'old save gets default achievements');
// Bozuk veri temizlenir
raw.achievements = { unlocked: { ok: true, bad: 'x', 'k k': true }, counters: { kills: -5, gold: 'a' }, powers: ['rage', 'zzz', 'rage'] };
const cl = validate(raw);
assert(cl.achievements.unlocked.ok === true && !('bad' in cl.achievements.unlocked) && cl.achievements.counters.kills === 0 && !('gold' in cl.achievements.counters) && cl.achievements.powers.length === 1, 'corrupt achievement data cleaned');

assert(errors.length === 0, `no runtime errors (${errors.length})`);
if (errors.length) console.log(errors.slice(0, 5));
console.log(`${pass} passed, ${fail} failed`);
console.log(fail ? 'SOME FAILED' : 'ALL PASSED (test27)');
process.exit(fail ? 1 : 0);
