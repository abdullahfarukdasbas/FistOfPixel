// F5 QA: zorluk modları (KOLAY / NORMAL / ZOR / EKSTREM) — ana menü seçimi, kayıt, düşman canı / hasarı /
// saldırı sıklığı / aynı anda saldıran sayısı / can düşürme, geri sayım ve kovalamaca hızı; Normal boss dengesi.
process.env.QS = '';
const H = await import('./harness.mjs');
const { boot, run, tap, errors } = H;
const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
await run(40);
const url = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const { CONFIG } = await import(url('/js/config.js'));
const { diff, difficultyId } = await import(url('/js/core/Difficulty.js'));
const top = () => game.scenes.top.name;
const load = async (id) => { game.scenes.set('level', { level: id }); await run(30); return game.scenes.top; };
const M = CONFIG.DIFFICULTY_MODES;

// ---------- 1) Varsayılan Normal + ana menüden seçim ----------
assert(difficultyId() === 'normal' && game.settings.difficulty === 'normal', 'default difficulty is NORMAL');
assert(CONFIG.DIFFICULTY_ORDER.join(',') === 'easy,normal,hard,extreme', 'four modes: KOLAY, NORMAL, ZOR, EKSTREM');
const menu = game.scenes.top;
assert(top() === 'menu', 'main menu open');
menu.closeSub && menu.sub && menu.closeSub();
menu.openSub('settings');
menu.index = menu.items.findIndex((i) => i.id === 'difficulty');
assert(menu.index >= 0 && menu._label(menu.items[menu.index]) === 'ZORLUK: < NORMAL >', 'menu shows ZORLUK: < NORMAL > when selected');
await tap('KeyD'); await run(3);
assert(game.settings.difficulty === 'hard' && difficultyId() === 'hard', 'right arrow -> ZOR');
await tap('KeyD'); await run(3);
assert(difficultyId() === 'extreme', 'right again -> EKSTREM');
await tap('KeyA'); await run(3); await tap('KeyA'); await run(3); await tap('KeyA'); await run(3);
assert(difficultyId() === 'easy', 'left x3 -> KOLAY');
await tap('Enter'); await run(3);
assert(difficultyId() === 'normal', 'ENTER cycles to the next mode (NORMAL)');
assert(game.save.data.settings.difficulty === 'normal', 'difficulty saved in settings');
game.setSetting('difficulty', 'hard');
assert(game.save.data.settings.difficulty === 'hard' && menu._info(menu.items[menu.index]) === M.hard.desc, 'saved as ZOR, menu info shows mode description');

// ---------- 2) Çarpanlar her modda doğru ve sıralı ----------
const vals = {};
for (const id of CONFIG.DIFFICULTY_ORDER) {
  game.setSetting('difficulty', id);
  vals[id] = { dmg: diff('ENEMY_DAMAGE'), hp: diff('ENEMY_HP'), bhp: diff('BOSS_HP'), cd: diff('ENEMY_COOLDOWN'), att: diff('MAX_ATTACKERS'), heal: diff('HEAL_DROP'), timer: diff('TIMER'), chase: diff('CHASE') };
}
const inc = (k) => vals.easy[k] < vals.normal[k] && vals.normal[k] < vals.hard[k] && vals.hard[k] < vals.extreme[k];
const dec = (k) => vals.easy[k] > vals.normal[k] && vals.normal[k] > vals.hard[k] && vals.hard[k] > vals.extreme[k];
assert(inc('dmg') && inc('hp') && inc('bhp') && inc('att') && inc('chase'), 'damage, HP, boss HP, attackers, chase speed rise with difficulty');
assert(dec('cd') && dec('heal') && dec('timer'), 'attack pauses, heal drops and countdowns shrink with difficulty');
assert(vals.normal.dmg === CONFIG.DIFFICULTY.ENEMY_DAMAGE && vals.normal.att === 3, 'NORMAL equals the base DIFFICULTY values');

// ---------- 3) Oyunda: düşman canı / hasarı / bekleme + sayaç + kovalamaca ----------
const sample = {};
for (const id of CONFIG.DIFFICULTY_ORDER) {
  game.setSetting('difficulty', id);
  const L = await load('harbor');
  const t = L.spawnEnemy('thug', 10 * TS, 16 * TS, {});
  const b = L.spawnEnemy('champion', 14 * TS, 16 * TS, {});
  t.endAttack(1, 1);
  sample[id] = { thugHp: t.maxHp, champHp: b.maxHp, cd: t.cooldown, dm: L.combat.damageModifier({ team: 'enemy', owner: t }), timer: L.features.timer.total, chase: L.level.chase.speed };
  t.alive = false; t.removed = true; b.alive = false; b.removed = true;
}
const s = sample;
assert(s.easy.thugHp < s.normal.thugHp && s.normal.thugHp < s.hard.thugHp && s.hard.thugHp < s.extreme.thugHp, 'thug HP ' + CONFIG.DIFFICULTY_ORDER.map((k) => s[k].thugHp).join(' / '));
assert(s.easy.champHp < s.normal.champHp && s.normal.champHp < s.extreme.champHp, 'boss HP ' + CONFIG.DIFFICULTY_ORDER.map((k) => s[k].champHp).join(' / '));
assert(s.easy.dm < s.normal.dm && s.normal.dm < s.extreme.dm, 'enemy damage x' + CONFIG.DIFFICULTY_ORDER.map((k) => s[k].dm.toFixed(2)).join(' / '));
assert(s.easy.cd > s.normal.cd && s.normal.cd > s.extreme.cd, 'attack cooldown ' + CONFIG.DIFFICULTY_ORDER.map((k) => s[k].cd.toFixed(2)).join(' / '));
assert(s.easy.timer > s.normal.timer && s.normal.timer === CONFIG.LEVEL_TUNING.TIMER.harbor && s.extreme.timer < s.normal.timer, 'harbor countdown ' + CONFIG.DIFFICULTY_ORDER.map((k) => s[k].timer).join(' / ') + ' s');
assert(s.easy.chase < s.normal.chase && s.normal.chase === CONFIG.LEVEL_TUNING.CHASE.harbor.speed && s.extreme.chase > s.normal.chase, 'rising water speed ' + CONFIG.DIFFICULTY_ORDER.map((k) => s[k].chase.toFixed(1)).join(' / '));

// ---------- 4) Normal: ara bosslar sertleşti, Omega yumuşadı ----------
game.setSetting('difficulty', 'normal');
const L = await load('harbor');
const hp = {};
for (const type of ['boss', 'champion', 'emperor', 'shadow', 'omega']) {
  const e = L.spawnEnemy(type, 20 * TS, 16 * TS, {});
  hp[type] = { hp: e.maxHp, dm: L.combat.damageModifier({ team: 'enemy', owner: e }) };
  e.alive = false; e.removed = true;
}
assert(hp.boss.hp >= 1080 && hp.champion.hp >= 800 && hp.emperor.hp >= 1580 && hp.shadow.hp >= 800, 'NORMAL mid bosses tougher: ' + ['boss', 'champion', 'emperor', 'shadow'].map((k) => hp[k].hp).join(' / '));
assert(hp.omega.hp < 900 && hp.omega.dm < 0.9 && hp.omega.hp < hp.emperor.hp * 0.6, 'NORMAL final boss eased: Omega HP ' + hp.omega.hp + ', damage x' + hp.omega.dm.toFixed(2));

game.setSetting('difficulty', 'normal');
console.log('errors', errors.length, errors.slice(0, 3));
assert(errors.length === 0, 'zero runtime errors across difficulty modes');
process.exit();
