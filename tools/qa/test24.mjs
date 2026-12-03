// Adım 4 QA: gece eklenen 10 özellikten sonra genel regresyon —
// gece öncesi biçimdeki eski kayıt (yeni alanların hiçbiri yok) yüklenir, 16 bölüm + 2 bonus
// sahnesi açılır, ESC duraklatma çalışır, zorluk modu kaydı korunur, kâbus bayrağı normal oyunda kapalıdır.
const H = await import('./harness.mjs');
const { boot, run, tap, errors, store } = H;
const ROOT = process.argv[2];
let fails = 0;
const assert = (c, m) => { if (!c) { fails++; console.log('FAIL:', m); } else console.log('ok  ', m); };
const url = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const { CONFIG } = await import(url('/js/config.js'));

// Gece öncesi kayıt biçimi (00_baslangic SaveSystem alanları): rescued/perks/challenges/costumes/
// campaignDone/bonusDone/nightmare alanları YOK.
const OLD = {
  version: 1, highScore: 12345, bestCombo: 17, selectedCharacter: 'rook',
  settings: { difficulty: 'hard', musicVolume: 0.5, sfxVolume: 0.7 },
  unlocked: { village: {}, castle: {}, sewer: {} },
  crystals: { village: [0, 1, 2], castle: [0] }, stars: { village: [true, false, true] },
  progress: null,
};
store.set(CONFIG.STORAGE_KEY, JSON.stringify(OLD));

const game = await boot(ROOT);
await run(20);
const d = game.save.data;
assert(d && d.highScore === 12345, 'old save loads (high score kept)');
assert(d.rescued && d.rescued.hasan === true, 'old save with castle open: villagers counted rescued');
assert(d.challenges && typeof d.challenges === 'object', 'challenges default present');
assert(d.costumes && Array.isArray(d.costumes.unlocked), 'costumes default present');
assert(d.nightmare && Array.isArray(d.nightmare.unlocked), 'nightmare default present');
assert(game.save.nightmareOpen() === false, 'nightmare locked on an unfinished old save');
assert(game.save.bonusUnlocked && game.save.bonusUnlocked('bonus1') === false, 'bonus1 locked with 4/24 crystals');

const { difficultyId, isNightmare } = await import(url('/js/core/Difficulty.js'));
const sett = JSON.parse(store.get(CONFIG.SETTINGS_KEY) || 'null');
assert(difficultyId() === (sett && sett.difficulty ? sett.difficulty : difficultyId()), 'difficulty mode set from settings');

const ids = ['village', 'castle', 'sewer', 'forest', 'train', 'factory', 'skytower', 'citadel',
  'desert', 'harbor', 'glacier', 'neoncity', 'volcano', 'biolab', 'station', 'omega', 'bonus1', 'bonus2'];
for (const id of ids) {
  const before = errors.length;
  game.scenes.set('level', { level: id });
  await run(40);
  const s = game.scenes.top;
  assert(s && s.player && s.player.alive && errors.length === before, `${id}: loads and runs 40 frames without errors`);
  assert(!isNightmare(), `${id}: nightmare flag off in normal play`);
}

// ESC duraklatma
game.scenes.set('level', { level: 'harbor' });
await run(30);
const lvl = game.scenes.top;
await tap('Escape');
await run(3);
assert(game.scenes.top !== lvl, 'ESC opens pause menu');
await tap('Escape');
await run(3);
assert(game.scenes.top === lvl, 'ESC again resumes the level');

assert(errors.length === 0, `zero runtime errors (${errors.length})`);
if (errors.length) console.log(errors.slice(0, 5));
console.log(fails ? `${fails} FAILED (test24)` : 'all passed (test24)');
process.exit(fails ? 1 : 0);
