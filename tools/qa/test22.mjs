// Özellik 7 + 8 QA: bölüm meydan okumaları (veri, sayım, kayıt, ödül, arayüz) ve kostümler
// (açılma koşulları, kayıt, Karakter Seç arayüzü, oyunda sprite anahtarı, Hayatta Kalma / Boss Rush).
process.env.QS = '?level=village';
const H = await import('./harness.mjs');
const { boot, run, tap, errors } = H;
const ROOT = process.argv[2];
let fails = 0;
const assert = (c, m) => { if (!c) { fails++; console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const game = await boot(ROOT);
await run(20);
const url = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const { CHALLENGES, CHALLENGE_KINDS, ChallengeTracker } = await import(url('/js/world/Challenges.js'));
const { LEVELS } = await import(url('/js/world/LevelList.js'));
const { Level } = await import(url('/js/world/Level.js'));
const { bus } = await import(url('/js/core/EventBus.js'));
const { CONFIG } = await import(url('/js/config.js'));
const { validate } = await import(url('/js/save/SaveSystem.js'));
const { sprites } = await import(url('/js/gfx/SpriteFactory.js'));
const { PAL, COSTUME_PAL } = await import(url('/js/gfx/Palette.js'));
const { costumeMap, skinPrefix } = await import(url('/js/gfx/Costumes.js'));
const { PixelFont } = await import(url('/js/ui/PixelFont.js'));
let sink = null;   // fakeR sırasında PixelFont.draw metinleri de yakalanır
const pfDraw = PixelFont.draw.bind(PixelFont);
PixelFont.draw = (r, s, ...a) => { if (r && r.__fake) { sink.push(String(s)); return undefined; } return pfDraw(r, s, ...a); };
const save = game.save;
const top = () => game.scenes.top && game.scenes.top.name;
const load = async (id, extra = {}) => { game.scenes.set('level', { level: id, ...extra }); await run(30); const L = game.scenes.top; L.player.invuln = 99; return L; };
// Çizim yakalayıcı: text() çağrılarını toplar, diğer her çağrı no-op
const fakeR = () => {
  const texts = [];
  sink = texts;
  const r = new Proxy({}, {
    get(t, k) {
      if (k === '__fake') return true;
      if (k === 'width') return 384;
      if (k === 'height') return 216;
      if (k === 'text') return (s) => { texts.push(String(s)); };
      return () => {};
    },
  });
  return { r, texts };
};
const ctxs = [];
const mk = (levelId, src = {}) => { const ctx = { n: ctxs.length }; ctxs.push(ctx); return new ChallengeTracker(levelId, ctx, src); };
const idx = (levelId, id) => CHALLENGES[levelId].findIndex((d) => d.id === id);
const doneIds = (tr) => tr.finish().filter((x) => x.done).map((x) => x.def.id);

// ---------- 1) Veri ----------
const ids = LEVELS.map((l) => l.id);
assert(ids.every((id) => CHALLENGES[id] && CHALLENGES[id].length >= 2 && CHALLENGES[id].length <= 3), '16 levels each have 2-3 challenges');
const all = ids.flatMap((id) => CHALLENGES[id]);
assert(all.every((d) => CHALLENGE_KINDS.includes(d.kind)), 'every challenge has a valid kind');
assert(new Set(all.map((d) => d.kind)).size >= 6, 'at least 6 different kinds used (' + new Set(all.map((d) => d.kind)).size + ')');
assert(new Set(all.map((d) => d.id)).size === all.length, 'challenge ids are unique');
assert(all.every((d) => /^[A-Z0-9 :+\/\-]+$/.test(d.text) && d.text.length <= 26), 'texts are short ASCII uppercase');
assert(all.every((d) => (d.reward.gold > 0) !== !!d.reward.costume && (!d.reward.costume || CONFIG.COSTUMES.ORDER.includes(d.reward.costume))), 'rewards are gold or a known costume');
const paramOk = (d) => {
  const p = d.param;
  switch (d.kind) {
    case 'noweapon': return true;
    case 'combo': case 'envko': case 'time': case 'miniboss': return Number.isFinite(p) && p > 0;
    case 'nohit': return Number.isFinite(p) && p >= 0;
    case 'envkind': return Array.isArray(p.kinds) && p.kinds.length > 0 && p.n > 0;
    case 'kills': return typeof p.type === 'string' && p.n > 0;
    case 'arenahit': return typeof p === 'string';
    default: return false;
  }
};
assert(all.every(paramOk), 'every challenge param matches its kind');
const arenaChecks = all.filter((d) => d.kind === 'arenahit');
const arenaMissing = arenaChecks.filter((d) => !Level.load(ids.find((id) => CHALLENGES[id].includes(d))).arenas.some((a) => a.id === d.param));
assert(arenaChecks.length >= 3 && arenaMissing.length === 0, 'arenahit ids exist in their levels (' + arenaMissing.map((d) => d.id).join(',') + ')');
assert(all.some((d) => d.reward.costume === 'neon'), 'a challenge rewards a costume');

// ---------- 2) Sayım (ChallengeTracker) ----------
let tr = mk('village');
assert(doneIds(tr).includes('v_noweapon'), 'noweapon: no weapon used -> success');
tr = mk('village');
bus.emit('melee:hit', { id: 'bat', target: {} });
assert(!doneIds(tr).includes('v_noweapon') && tr.status(idx('village', 'v_noweapon'), false).failed, 'noweapon: melee weapon hit -> fail');
tr = mk('village');
bus.emit('player:shoot', { weapon: 'knife', x: 0, y: 0, facing: 1 });
assert(!doneIds(tr).includes('v_noweapon'), 'noweapon: thrown weapon -> fail');
tr = mk('village');
bus.emit('combo:end', { count: 5, damage: 10, best: 5 });
assert(!doneIds(tr).includes('v_combo'), 'combo 5 < 6 not done');
bus.emit('combo:end', { count: 7, damage: 10, best: 7 });
assert(doneIds(tr).includes('v_combo') && tr.bestCombo() === 7, 'combo 7 done (best ' + tr.bestCombo() + ')');
let live = 0;
tr = mk('village', { combo: () => live });
live = 9;
assert(tr.status(idx('village', 'v_combo')).done, 'live combo source counts too');
tr = mk('forest');
bus.emit('enemy:envko', { enemy: {}, kind: 'pit', x: 0, y: 0 });
assert(!tr.status(idx('forest', 'f_envko')).done && tr.status(idx('forest', 'f_envko')).progress === '1/2', 'envko 1/2 not done');
bus.emit('enemy:envko', { enemy: {}, kind: 'acid', x: 0, y: 0 });
assert(tr.status(idx('forest', 'f_envko')).done, 'envko 2/2 done (any kind)');
tr = mk('castle');
bus.emit('enemy:envko', { enemy: {}, kind: 'blast', x: 0, y: 0 });
assert(!tr.status(idx('castle', 'c_chand')).done, 'envkind chandelier: barrel KO does not count');
bus.emit('enemy:envko', { enemy: {}, kind: 'chandelier', x: 0, y: 0 });
assert(tr.status(idx('castle', 'c_chand')).done, 'envkind chandelier: chandelier KO counts');
tr = mk('train');
bus.emit('enemy:envko', { enemy: {}, kind: 'barrel', x: 0, y: 0 });
bus.emit('enemy:envko', { enemy: {}, kind: 'blast', x: 0, y: 0 });
assert(tr.status(idx('train', 't_barrel')).done, 'envkind barrel+blast kinds add up');
tr = mk('village');
for (let i = 0; i < 7; i++) bus.emit('enemy:dead', { type: 'thug', enemy: {}, x: 0, y: 0, loot: [] });
bus.emit('enemy:dead', { type: 'gunner', enemy: {}, x: 0, y: 0, loot: [] });
assert(!tr.status(idx('village', 'v_thug')).done && tr.status(idx('village', 'v_thug')).progress === '7/8', 'kills: 7/8 thugs not done (gunner ignored)');
bus.emit('enemy:dead', { type: 'thug', enemy: {}, x: 0, y: 0, loot: [] });
assert(tr.status(idx('village', 'v_thug')).done, 'kills: 8 thugs done');
tr = mk('sewer');
for (let i = 0; i < 6; i++) bus.emit('player:hurt', { amount: 5, hp: 50 });
assert(doneIds(tr).includes('s_nohit'), 'nohit: 6 hits allowed (max 6)');
bus.emit('player:hurt', { amount: 5, hp: 40 });
assert(!doneIds(tr).includes('s_nohit') && tr.status(idx('sewer', 's_nohit')).failed, 'nohit: 7th hit fails');
tr = mk('castle');
const arenaObj = { id: 'guardRoom' };
bus.emit('arena:start', { arena: arenaObj });
bus.emit('arena:clear', { arena: arenaObj });
assert(tr.status(idx('castle', 'c_guard')).done, 'arenahit: cleared without damage -> done');
tr = mk('castle');
bus.emit('arena:start', { arena: arenaObj });
bus.emit('player:hurt', { amount: 5, hp: 50 });
bus.emit('arena:clear', { arena: arenaObj });
assert(!tr.status(idx('castle', 'c_guard')).done && tr.status(idx('castle', 'c_guard')).failed, 'arenahit: damage inside the arena -> fail');
tr = mk('castle');
bus.emit('player:hurt', { amount: 5, hp: 50 });
bus.emit('arena:start', { arena: arenaObj });
bus.emit('arena:clear', { arena: arenaObj });
assert(tr.status(idx('castle', 'c_guard')).done, 'arenahit: damage BEFORE the arena does not matter');
let tm = 200;
tr = mk('castle', { time: () => tm });
assert(doneIds(tr).includes('c_time'), 'time: 200s < 300s done');
tm = 301;
assert(!doneIds(tr).includes('c_time'), 'time: 301s fails');
tr = mk('factory');
const boss = { isMiniBoss: true };
for (let i = 0; i < 2; i++) bus.emit('melee:hit', { id: 'pipe', target: boss });
bus.emit('miniboss:defeated', { boss, type: 'foreman' });
assert(!tr.status(idx('factory', 'fa_mini')).done, 'miniboss: defeated with only 2 weapon hits -> not done');
tr = mk('factory');
bus.emit('melee:hit', { id: 'pipe', target: boss });
bus.emit('combat:hit', { source: { isProjectile: true, team: 'player' }, target: boss });
bus.emit('combat:hit', { source: { isProjectile: true, team: 'player' }, target: boss });
bus.emit('miniboss:defeated', { boss, type: 'foreman' });
assert(tr.status(idx('factory', 'fa_mini')).done, 'miniboss: melee + thrown weapon hits then defeat -> done');
tr = mk('factory');
for (let i = 0; i < 5; i++) bus.emit('combat:hit', { source: { isProjectile: false, team: 'player' }, target: boss });
bus.emit('miniboss:defeated', { boss, type: 'foreman' });
assert(!tr.status(idx('factory', 'fa_mini')).done, 'miniboss: bare-hand hits do not count');
for (const c of ctxs) bus.offContext(c);

// ---------- 3) Eski kayıt ----------
const OLD = { version: 1, highScore: 5, bestCombo: 2, selectedCharacter: 'rook', settings: {}, unlocked: { village: {} }, crystals: {}, stars: {}, progress: null };
const v0 = validate(OLD);
assert(v0 && JSON.stringify(v0.challenges) === '{}' && v0.costumes.unlocked.length === 0 && Object.keys(v0.costumes.selected).length === 0 && v0.campaignDone === false, 'old save (no fields) -> challenges {} / costumes empty');
const v1 = validate({ ...OLD, challenges: { village: ['v_combo', 'v_combo', 'bogus'], nowhere: ['x'], castle: 'oops' }, costumes: { unlocked: ['night', 'night', 'zzz'], selected: { rook: 'neon', kira: 'bogus', ghost: 'night' } }, campaignDone: 'yes' });
assert(v1.challenges.village.length === 1 && v1.challenges.village[0] === 'v_combo' && !v1.challenges.nowhere && !v1.challenges.castle, 'garbage challenges cleaned (dedupe, unknown ids/levels)');
assert(v1.costumes.unlocked.length === 1 && v1.costumes.selected.rook === 'neon' && !v1.costumes.selected.kira && !v1.costumes.selected.ghost && v1.campaignDone === false, 'garbage costumes cleaned');
const v2 = validate({ ...OLD, challenges: 5, costumes: [1, 2] });
assert(v2 && JSON.stringify(v2.challenges) === '{}' && v2.costumes.unlocked.length === 0, 'non-object challenges/costumes do not crash');

// ---------- 4) Oyun içi: izleme + duraklatma menüsü ----------
save.reset();
let L = await load('village');
assert(L.challenges && L.challenges.defs.length === 3, 'LevelScene creates a tracker with the level challenges');
const gold0 = L.player.gold;
game.scenes.push('pause');
await run(10);
assert(top() === 'pause', 'pause menu open');
let cap = fakeR();
game.scenes.top._drawChallenges(cap.r, 192, 156);
const joined = cap.texts.join('|');
assert(joined.includes('MEYDAN OKUMALAR') && CHALLENGES.village.every((d) => joined.includes(d.text)), 'pause menu lists all challenge texts');
assert(cap.texts.filter((s) => s === '[ ]').length === 3, 'pause menu: three pending markers [ ]');
bus.emit('combo:end', { count: 7, damage: 20, best: 7 });
cap = fakeR();
game.scenes.top._drawChallenges(cap.r, 192, 156);
assert(cap.texts.includes('[X]') && cap.texts.filter((s) => s === '[ ]').length === 2, 'pause menu: combo challenge shows [X] live');
await run(20);
assert(errors.length === 0, 'pause menu renders with challenges (no errors)');
game.scenes.pop();
await run(5);
// Bölüm sonu: kayıt + altın (yalnız ilk sefer)
L = game.scenes.top;
const g1 = L.player.gold;
L._showComplete(false);
await run(10);
assert(top() === 'complete', 'complete screen opened');
const done1 = save.challengeDone('village');
assert(done1.includes('v_noweapon') && done1.includes('v_combo') && !done1.includes('v_thug'), 'completion saved: ' + done1.join(','));
assert(L.player.gold === g1 + 120 + 100, 'first completion gold added to wallet (' + (L.player.gold - g1) + ')');
let sc = game.scenes.top;
assert(sc.chal && sc.chal.length === 3 && sc.chal.filter((c) => c.isNew).length === 2 && sc.chalGold === 220, 'complete scene receives list: 2 new, 220 gold');
sc.t = 30;
cap = fakeR();
sc.render(cap.r);
const jt = cap.texts.join('|');
assert(jt.includes('MEYDAN OKUMALAR') && jt.includes('[X]') && jt.includes('[ ]') && jt.includes('+120 ALTIN'), 'complete screen draws list, markers and reward lines');
await run(400);
assert(errors.length === 0, 'complete screen renders / glows without errors');
// Aynı bölümü tekrar bitir: ödül yok
game.scenes.pop();
L = await load('village');
const g2 = L.player.gold;
bus.emit('combo:end', { count: 9, damage: 20, best: 9 });
L._showComplete(false);
await run(10);
sc = game.scenes.top;
assert(L.player.gold === g2 && sc.chalGold === 0 && sc.chal.every((c) => !c.isNew), 'second completion: no new reward, nothing glows');
assert(sc.chal.filter((c) => c.done).length === 2, 'previously earned challenges still shown as done');
assert(save.challengeCount('village') === 2, 'challenge count 2 persisted');
cap = fakeR();
sc.t = 30; sc.render(cap.r);
assert(cap.texts.includes('ALINDI'), 'old completion shows ALINDI');
assert(new (save.constructor)().challengeCount('village') === 2, 'saved challenges persist in storage');
// Yeniden başlatınca sayaç sıfırlanır
game.scenes.pop();
L = await load('village');
assert(L.challenges.bestCombo() === 0 && !L.challenges.weaponUsed, 'new level instance starts with a fresh tracker');
// Bölüm Seç sayacı
game.scenes.push('levelselect');
await run(30);
cap = fakeR();
game.scenes.top._card(cap.r, LEVELS[0], 0, 10, 10);
assert(cap.texts.includes('[2/3]'), 'level select card shows challenge counter [2/3]');
game.scenes.pop();
await run(5);

// ---------- 5) Kostüm koşulları ----------
save.reset();
assert(save.checkCostumes().length === 0, 'fresh save: no costume unlocked');
assert(CONFIG.COSTUMES.ORDER.length >= 3 && CONFIG.COSTUMES.ORDER.length <= 4, 'config defines 3-4 costumes');
assert(CONFIG.COSTUMES.ORDER.every((id) => COSTUME_PAL[id] && CONFIG.COSTUMES.NAMES[id] && CONFIG.COSTUMES.UNLOCK[id]), 'every costume has palette, name and unlock rule');
assert(save.costumeLockText('night') === '10 YILDIZ GEREKLI' && save.costumeLockText('gold') === '24 KRISTAL GEREKLI', 'lock texts: ' + save.costumeLockText('night') + ' / ' + save.costumeLockText('gold'));
assert(save.costumeLockText('ice') === 'KAMPANYAYI BITIR' && /^GOREV: /.test(save.costumeLockText('neon')), 'lock texts: campaign + challenge');
save.data.stars = { village: 7, castle: 7, sewer: 7 };
assert(save.totalStars() === 9 && save.checkCostumes().length === 0, '9 stars: night still locked');
save.data.stars.forest = 1;
let nw = save.checkCostumes();
assert(nw.length === 1 && nw[0] === 'night' && save.isCostumeUnlocked('night'), '10 stars unlocks night');
assert(save.checkCostumes().length === 0, 'unlock reported only once');
save.data.crystals = { sewer: 7, glacier: 7, station: 7 };
assert(save.totalCrystals() === 9 && !save.checkCostumes().includes('gold'), '9 crystals: gold locked');
save.data.crystals = { village: 7, castle: 7, sewer: 7, forest: 7, train: 7, factory: 7, skytower: 7, citadel: 7 };
nw = save.checkCostumes();
assert(nw.includes('gold') && save.isCostumeUnlocked('gold'), '24 crystals unlock gold');
assert(!save.isCostumeUnlocked('neon'), 'neon locked before its challenge');
save.completeChallenges('neoncity', ['n_envko']);
assert(save.checkCostumes().includes('neon'), 'completing the neoncity costume challenge unlocks neon');
assert(!save.isCostumeUnlocked('ice') && save.markCampaignDone() && save.checkCostumes().includes('ice'), 'finishing the campaign unlocks ice');
assert(new (save.constructor)().isCostumeUnlocked('ice'), 'unlocked costumes persist in storage');
assert(save.setCostume('rook', 'night') && save.selectedCostume('rook') === 'night', 'setCostume stores an unlocked costume');
assert(save.setCostume('rook', null) && save.selectedCostume('rook') === null, 'null selects default');
save.reset();
assert(save.setCostume('kira', 'night') === false && save.selectedCostume('kira') === null, 'locked costume cannot be selected');

// ---------- 6) Sprite eşlemesi ----------
const key = (hex) => { const n = parseInt(hex.slice(1), 16); return n; };
const m = costumeMap('rook', 'night');
const rgb = (hex) => [(key(hex) >> 16) & 255, (key(hex) >> 8) & 255, key(hex) & 255];
assert(m.size >= 6 && JSON.stringify(m.get(key(PAL.shirt))) === JSON.stringify(rgb(COSTUME_PAL.night.over.rook.a)), 'rook night: shirt remapped via override (' + m.size + ' colors)');
assert(m.get(key(PAL.skin)) === undefined && m.get(key(PAL.hair)) === undefined, 'skin / hair are not recolored');
assert(costumeMap('kira', 'neon').size >= 6 && costumeMap('titan', 'ice').size >= 6, 'kira / titan have role maps');
assert(skinPrefix('rook', null) === 'rook' && skinPrefix('rook', 'night') === 'rook~night' && skinPrefix('rook', 'bogus') === 'rook', 'skinPrefix');

// ---------- 7) Karakter Seç arayüzü ----------
save.reset();
game.scenes.set('menu', {});
await run(10);
game.scenes.push('charselect', { target: 'campaign', level: 'village' });
await run(30);
let cs = game.scenes.top;
assert(top() === 'charselect' && cs.costIdx.rook === 0, 'character select open, default costume');
await tap('ArrowDown');
assert(cs.costIdx.rook === 1 && !save.selectedCostume('rook'), 'ArrowDown previews night (locked: not saved)');
cap = fakeR();
cs.render(cap.r);
assert(cap.texts.some((s) => s.includes('10 YILDIZ GEREKLI')), 'locked costume shows its requirement text');
await tap('Enter');
await run(5);
assert(top() === 'charselect' && cs.denyT > 0, 'confirm on locked costume is refused (scene stays)');
save.data.stars = { village: 7, castle: 7, sewer: 7, forest: 1 };
save.checkCostumes();
await tap('ArrowDown');
await tap('ArrowUp');
assert(cs.costIdx.rook === 1 && save.selectedCostume('rook') === 'night', 'unlocked costume is selectable and saved');
cap = fakeR();
cs.render(cap.r);
assert(cap.texts.some((s) => s.includes('GECE MAVISI')), 'unlocked costume shows its name');
await tap('ArrowRight');
assert(cs.costIdx.kira === 0 && cs.index === 1, 'switching character keeps default costume for kira');
await tap('ArrowLeft');
assert(cs.costIdx.rook === 1 && sprites.has('rook~night_idle0'), 'rook preview costume generated lazily (rook~night_idle0)');
await tap('Enter');
await run(80);
L = game.scenes.top;
assert(top() === 'level' && L.player.characterId === 'rook' && L.player.skin === 'rook~night' && L.player.costume === 'night', 'game starts with the selected costume (skin ' + L.player.skin + ')');
assert(L.player.anim.frame.startsWith('rook~night_') && sprites.has(L.player.anim.frame), 'player anim frames use the costume sprite keys (' + L.player.anim.frame + ')');
const frames0 = L.player.anim.frame;
save.setCostume('rook', null);
L = await load('village');
assert(L.player.skin === 'rook' && L.player.anim.frame.startsWith('rook_') && frames0 !== L.player.anim.frame, 'sprite key changes back with the default costume');
// Kira + neon
save.data.stars = {};
save.completeChallenges('neoncity', ['n_envko']);
save.checkCostumes();
assert(save.setCostume('kira', 'neon'), 'kira can wear neon');
L = await load('village', { character: 'kira' });
assert(L.player.characterId === 'kira' && L.player.skin === 'kira~neon', 'kira level uses kira~neon (' + L.player.skin + ')');
await run(30);
assert(errors.length === 0, 'costume sprites render in-game without errors');
// Karakter değişince kostüm de değişir
L.player.setCharacter('rook');
assert(L.player.skin === 'rook' && L.player.costume === null, 'setCharacter re-resolves the costume for the new character');
L.player.setCharacter('kira');
assert(L.player.skin === 'kira~neon', 'setCharacter back to kira restores neon');
// Hayatta Kalma ve Boss Rush
save.setCostume('rook', null);
game.scenes.set('survival', { character: 'kira' });
await run(30);
assert(top() === 'survival' && game.scenes.top.player.skin === 'kira~neon', 'survival uses the selected costume');
assert(game.scenes.top.challenges === null, 'survival has no challenge tracker');
game.scenes.set('bossrush', { character: 'kira' });
await run(30);
assert(top() === 'bossrush' && game.scenes.top.player.skin === 'kira~neon', 'boss rush uses the selected costume');
await run(60);

// ---------- 8) Yeni kostüm bildirimi ----------
save.reset();
save.data.stars = { village: 7, castle: 7, sewer: 7, forest: 7 };
L = await load('neoncity');
for (let i = 0; i < 3; i++) bus.emit('enemy:envko', { enemy: {}, kind: 'acid', x: 0, y: 0 });
const gN = L.player.gold;
L._showComplete(false);
await run(10);
sc = game.scenes.top;
assert(top() === 'complete' && sc.newCostumes.includes('NEON') && sc.newCostumes.includes('GECE MAVISI'), 'complete screen reports new costumes: ' + sc.newCostumes.join(','));
assert(L.player.gold === gN + 220 && sc.chalGold === 220 && sc.chal.find((c) => c.id === 'n_envko').reward.costume === 'neon', 'costume reward adds no gold (only the fast-finish challenge pays 220)');
sc.t = 30;
cap = fakeR();
sc.render(cap.r);
assert(cap.texts.some((s) => s.startsWith('YENI KOSTUM: ')), 'complete screen draws YENI KOSTUM line');
assert(cap.texts.includes('KOSTUM ACILDI'), 'reward line says KOSTUM ACILDI');
assert(save.isCostumeUnlocked('neon') && save.isCostumeUnlocked('night'), 'neon (challenge) and night (stars) unlocked at level end');
await run(400);

assert(errors.length === 0, 'no runtime errors (' + errors.length + ')');
if (errors.length) console.log(errors.slice(0, 3));
console.log(`${fails ? fails + ' failed' : 'all passed'} (test22)`);
process.exit(fails ? 1 : 0);
