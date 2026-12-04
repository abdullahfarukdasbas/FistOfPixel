// Özellik 9 + 10 QA: gizli bonus bölümler (kilit, yükleme, oynanış, Bölüm Seç kartı, tamamlanma) ve
// hikâye sonrası KÂBUS kampanyası (kilit, diff() çarpanları, ayrı ilerleme, HUD / görsel ipuçları).
process.env.QS = '';
const H = await import('./harness.mjs');
const { boot, run, tap, errors } = H;
const ROOT = process.argv[2];
let failed = 0;
const assert = (c, m) => { if (!c) { failed++; console.log('FAIL:', m); } else console.log('ok  ', m); };
const TS = 16;
const game = await boot(ROOT);
await run(40);
const url = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const { CONFIG } = await import(url('/js/config.js'));
const LL = await import(url('/js/world/LevelList.js'));
const { Level } = await import(url('/js/world/Level.js'));
const { validate } = await import(url('/js/save/SaveSystem.js'));
const { diff, setNightmare, isNightmare, setDifficulty } = await import(url('/js/core/Difficulty.js'));
const { CHALLENGES } = await import(url('/js/world/Challenges.js'));
const { STORY } = await import(url('/js/story/Story.js'));
const { PixelFont } = await import(url('/js/ui/PixelFont.js'));
const { PAL } = await import(url('/js/gfx/Palette.js'));
const save = game.save;
const top = () => game.scenes.top && game.scenes.top.name;
const load = async (id) => { game.scenes.set('level', { level: id }); await run(40); const L = game.scenes.top; L.player.invuln = 999; return L; };

// Çizim yakalayıcı: text / PixelFont.draw metinleri + fadeOverlay renkleri
let sink = null;
const pfDraw = PixelFont.draw.bind(PixelFont);
PixelFont.draw = (r, s, ...a) => { if (r && r.__fake) { sink.push(String(s)); return undefined; } return pfDraw(r, s, ...a); };
const fakeR = () => {
  const texts = [];
  const overlays = [];
  sink = texts;
  const r = new Proxy({}, {
    get(t, k) {
      if (k === '__fake') return true;
      if (k === 'width') return 384;
      if (k === 'height') return 216;
      if (k === 'text') return (s) => { texts.push(String(s)); };
      if (k === 'fadeOverlay') return (a, c) => { overlays.push(c); };
      return () => {};
    },
  });
  return { r, texts, overlays };
};
const act = (n) => LL.LEVELS.filter((l) => l.act === n).map((l) => l.id);
const fillAct = (n, mask = 7) => { for (const id of act(n)) save.data.crystals[id] = mask; };

// ---------- 1) Veri: kampanya bozulmadı, bonuslar ayrı ----------
assert(LL.MAX_LEVELS === 16 && LL.LEVELS.length === 16 && LL.PLAYABLE_IDS.length === 16, 'MAX_LEVELS / LEVELS / PLAYABLE_IDS still 16');
assert(LL.PLAYABLE_IDS.join() === LL.LEVELS.map((l) => l.id).join() && !LL.PLAYABLE_IDS.some((id) => id.startsWith('bonus')), 'campaign order untouched, no bonus in PLAYABLE_IDS');
assert(LL.BONUS_LEVELS.length === 2 && LL.BONUS_LEVELS.every((b) => b.bonus === true) && LL.BONUS_LEVELS[0].act === 1 && LL.BONUS_LEVELS[1].act === 2, 'two bonus levels (act 1 / act 2) flagged bonus:true');
assert(LL.levelInfo('bonus1').name === 'ALTIN HAZINE ODASI' && LL.levelInfo('bonus2').name === 'OMEGA SIMULASYONU' && LL.isBonus('bonus2') && !LL.isBonus('omega'), 'bonus names / isBonus');
assert(CHALLENGES.bonus1.length === 2 && CHALLENGES.bonus2.length === 2, 'two challenges for each bonus level');
const arenaOk = CHALLENGES.bonus2.filter((d) => d.kind === 'arenahit').every((d) => Level.load('bonus2').arenas.some((a) => a.id === d.param));
assert(arenaOk, 'bonus2 arenahit challenge references an existing arena');

// ---------- 2) Kilitler: 23/24 kilitli, 24/24 açık, Kısımlar ayrı ----------
save.reset();
assert(save.actCrystals(1) === 0 && !save.bonusUnlocked('bonus1') && !save.bonusUnlocked('bonus2'), 'fresh save: both bonuses locked');
fillAct(1);
save.data.crystals.village = 3;   // 2/3 → toplam 23
assert(save.actCrystals(1) === 23 && !save.bonusUnlocked('bonus1'), '23/24 crystals in act 1: bonus1 locked');
save.data.crystals.village = 7;
assert(save.actCrystals(1) === 24 && save.bonusUnlocked('bonus1') && !save.bonusUnlocked('bonus2'), '24/24 act 1: bonus1 open, bonus2 still locked');
fillAct(2);
save.data.crystals.omega = 3;
assert(save.actCrystals(2) === 23 && !save.bonusUnlocked('bonus2') && save.bonusUnlocked('bonus1'), '23/24 act 2: bonus2 locked (acts independent)');
save.data.crystals.omega = 7;
assert(save.bonusUnlocks().join() === 'bonus1,bonus2', '24/24 act 2: bonus2 open');
assert(save.totalCrystals() === 48 && save.totalStars() === 0, 'totalCrystals counts only the 16 campaign levels');
save.data.stars.bonus1 = 7;
assert(save.totalStars() === 0, 'bonus stars do not count toward the costume star total');

// ---------- 3) Bonus bölümleri: harita doğrulama ----------
for (const id of ['bonus1', 'bonus2']) {
  const L = Level.load(id);
  const sx = Math.floor((L.spawn.x + 4) / TS);
  const sy = Math.floor((L.spawn.y + 26) / TS);
  assert(L.bonus === true && L.next === null && L.crystals.length === 0 && L.bonusGold > 0, id + ': bonus flag, no next, no crystals, gold reward');
  assert(L.get(sx, sy) !== 0 && L.get(sx, sy - 2) === 0, id + ': spawn stands on solid ground with free space above');
  const ex = L.exit;
  assert(!!ex && L.get(Math.floor((ex.x + 14) / TS), Math.floor((ex.y + 48) / TS)) !== 0, id + ': exit door sits on the ground');
  assert(L.arenas.length >= 2 && L.arenas.every((a) => a.bounds.x + a.bounds.w <= (L.cols - 2) * TS && a.waves.length >= 2), id + ': arenas / ambushes inside the map with 2+ waves');
  assert(L.shops.length === 1 && L.objects.filter((o) => o.type === 'pickup:coin').length >= 60, id + ': shop + lots of coins (' + L.objects.filter((o) => o.type === 'pickup:coin').length + ')');
}
assert(Level.load('bonus1').pads.length >= 1 && Level.load('bonus1').platforms.length >= 3, 'bonus1 has jump pad + moving platforms');
const b2 = Level.load('bonus2');
assert(b2.lowGravZones.length >= 1 && b2.lasers.length >= 2 && b2.movingLasers.length >= 1, 'bonus2 has low gravity + lasers');
assert(b2.arenas.some((a) => a.id === 'omegaSim' && a.waves.length >= 4), 'bonus2 final tight arena');

// ---------- 4) Bölüm Seç: bonus kartı, gezinme, kilitli / açık ----------
save.reset();
fillAct(1);
save.data.crystals.village = 3;
const progBefore = JSON.stringify(save.data.progress);
game.scenes.set('menu', {});
await run(30);
game.scenes.push('levelselect');
await run(30);
let ls = game.scenes.top;
assert(top() === 'levelselect' && !ls.bonusSel && !ls.nightmareView, 'level select opens in campaign view');
let cap = fakeR();
ls.render(cap.r);
assert(cap.texts.some((s) => s === '??? - 24 KRISTAL TOPLA, KILIT ACILSIN'), 'locked bonus card text');
assert(cap.texts.some((s) => s === 'KRISTAL 23/24'), 'act crystal counter shows KRISTAL 23/24');
ls.index = 4;
await tap('KeyS'); await run(3);
assert(ls.bonusSel === true && ls.index === 4, 'down from act 1 bottom row selects the bonus card');
await tap('KeyS'); await run(3);
assert(ls.bonusSel === false && ls.index === 8, 'down again goes to act 2 top row');
await tap('KeyW'); await run(3);
assert(ls.bonusSel === true && ls.index === 4, 'up from act 2 top row goes to act 1 bonus card');
await tap('Enter'); await run(5);
assert(top() === 'levelselect' && ls.denyT > 0, 'locked bonus cannot be started (deny)');
save.data.crystals.village = 7;
await run(5);
cap = fakeR();
ls.render(cap.r);
assert(cap.texts.some((s) => s.includes('KISIM 1 BONUS') && s.includes('ALTIN HAZINE ODASI')), 'unlocked bonus card shows its title');
assert(cap.texts.some((s) => s === 'KRISTAL 24/24'), 'counter stays visible after unlock (KRISTAL 24/24)');
ls.index = 12;
ls.bonusSel = true;
cap = fakeR();
ls.render(cap.r);
assert(cap.texts.some((s) => s === 'KRISTAL 0/24') && cap.texts.some((s) => s.startsWith('??? - 24 KRISTAL TOPLA')), 'act 2 bonus card is locked independently (0/24)');
ls.index = 4;
await tap('KeyL'); await run(3);
assert(ls.bonusSel === true && ls.index === 12, 'L toggles act while on the bonus row');
await tap('KeyL'); await run(3);
ls.index = 3;
ls.bonusSel = false;
await tap('KeyD'); await run(3);
assert(ls.index === 0 && !ls.bonusSel, 'horizontal movement wraps as before');
ls.index = 4;
ls.bonusSel = true;
await tap('Enter'); await run(80);
assert(top() === 'level' && game.scenes.top.levelId === 'bonus1', 'enter on open bonus card starts bonus1');
assert(JSON.stringify(save.data.progress) === progBefore, 'bonus start does not write a campaign checkpoint');

// ---------- 5) Bonus oynanışı: spawn, altın yağmuru, pusu, çıkış → tamamlandı ----------
let L = game.scenes.top;
L.player.invuln = 999;
assert(L.level.bonus && !L.nightmare && L.player.alive && L.player.onGround, 'bonus1 loaded; player alive and standing');
await run(200);
assert(L.level.script.rained >= 3 && errors.length === 0, 'gold rain spawns real coins (' + L.level.script.rained + ')');
const amb = L.arenas.find((a) => a.id === 'vaultAmbush');
L.player.x = amb.trigger.x + 4; L.player.y = amb.trigger.y + 100;
await run(90);
assert(amb.state === 'active' && L.enemies.some((e) => e.alive), 'guardian ambush triggers and spawns enemies');
for (const e of L.enemies) { e.alive = false; e.removed = true; }
await run(240);
const ex = L.level.exit;
const goldBefore = L.player.gold;
L.player.x = ex.x + ex.w / 2 - L.player.w / 2;
L.player.y = ex.y + ex.h - L.player.h - 1;
await run(30);
assert(L.nearExit, 'player reaches the exit door');
await tap('KeyW'); await run(150);
assert(top() === 'complete', 'exit door completes the bonus level');
let sc = game.scenes.top;
assert(sc.victory === false && sc.title === 'BONUS TAMAMLANDI!', 'bonus completion is a normal complete screen (no victory / no ending)');
assert(save.bonusDone('bonus1') && L.player.gold >= goldBefore + CONFIG.BONUS.GOLD.bonus1, 'first completion marked and pays bonus gold');
assert(save.starCount('bonus1') >= 2 && save.challengeCount('bonus1') >= 1, 'stars + challenge recorded for the bonus (' + save.starCount('bonus1') + ' stars)');
assert(!save.campaignDone && save.progress === null, 'bonus completion does not touch campaign progress / campaignDone');
assert(save.totalStars() === 0, 'bonus stars still not counted in totalStars');
cap = fakeR();
sc.t = 30; sc.render(cap.r);
assert(cap.texts.includes('ALTIN'), 'bonus star row says ALTIN instead of KRISTAL');
assert(L.level.next === null && !sc.victory, 'no next level after a bonus');
sc.onContinue(sc, 'continue');
await run(120);
assert(top() === 'levelselect', 'after the bonus the game returns to level select (' + top() + ')');
assert(save.data.unlocked.sewer === undefined, 'campaign unlock list unchanged by the bonus');

// bonus2: yüklenir, oynanır
fillAct(2);
assert(game.startBonus('bonus2') === true, 'startBonus(bonus2) works when act 2 is complete');
await run(80);
L = game.scenes.top;
L.player.invuln = 999;
assert(top() === 'level' && L.levelId === 'bonus2' && L.player.alive, 'bonus2 loads');
const sim = L.arenas.find((a) => a.id === 'omegaSim');
L.player.x = sim.trigger.x + 4; L.player.y = sim.trigger.y + 150;
await run(90);
assert(sim.state === 'active' && L.enemies.length > 0, 'bonus2 final arena activates and spawns');
const lg = L.level.lowGravZones[0];
L.player.x = lg.x0 + 100; L.player.y = (lg.y1 - 40);
await run(10);
assert(L.physics && errors.length === 0, 'bonus2 low-gravity zone runs without errors');
save.reset();
assert(game.startBonus('bonus1') === false, 'startBonus refuses a locked bonus');
await run(5);

// ---------- 6) Bonus açılış bildirimi (son kristal) ----------
save.reset();
fillAct(1);
save.data.crystals.village = 3;
L = await load('village');
const cr = L.features.crystals.find((c) => c.index === 2);
cr.had = false; cr.got = false;
L.player.x = cr.x - L.player.w / 2; L.player.y = cr.y - L.player.h / 2;
await run(6);
assert(save.bonusUnlocked('bonus1') && L.bonusAnnounced.includes('bonus1'), 'last crystal unlocks bonus1 and announces it');
assert(L.banner && L.banner.text === 'BONUS BOLUM ACILDI!', 'banner reads BONUS BOLUM ACILDI! (' + (L.banner && L.banner.text) + ')');
L._showComplete(false);
await run(10);
sc = game.scenes.top;
assert(top() === 'complete' && sc.notice === 'BONUS BOLUM ACILDI!', 'complete screen carries the BONUS BOLUM ACILDI! notice');
cap = fakeR();
sc.t = 30; sc.render(cap.r);
assert(cap.texts.some((s) => s === 'BONUS BOLUM') && cap.texts.includes('ACILDI!'), 'notice is drawn on the complete screen');
game.scenes.pop();
await run(5);

// ---------- 7) Eski kayıt uyumu ----------
const old = validate({ version: 1, highScore: 5, unlocked: {}, crystals: { village: 7 }, stars: { omega: 1 } });
assert(old && old.nightmare && old.nightmare.unlocked.join() === 'village' && old.nightmare.done.length === 0, 'old save: nightmare defaults to {village}');
assert(old && JSON.stringify(old.bonusDone) === '{}', 'old save: bonusDone defaults to {}');
const junk = validate({ version: 1, nightmare: 5, bonusDone: 'x', stars: { bonus1: 7, nope: 3 } });
assert(junk && junk.nightmare.unlocked.join() === 'village' && junk.stars.bonus1 === 7 && junk.stars.nope === undefined, 'garbage nightmare / bonusDone falls back to defaults; bonus star id accepted');
const mid = validate({ version: 1, nightmare: { done: ['village', 'castle', 'bogus'], unlocked: ['village'], stars: { village: 5, bogus: 7 } } });
assert(mid.nightmare.done.join() === 'village,castle' && mid.nightmare.unlocked.includes('sewer') && mid.nightmare.stars.village === 5 && !mid.nightmare.stars.bogus, 'nightmare save sanitized; next level of a done one is unlocked');
save.reset();
assert(!save.nightmareOpen(), 'fresh save: nightmare closed');
save.recordStars('omega', 1);
assert(save.nightmareOpen() && !save.campaignDone, 'legacy save with Omega stars counts as campaign finished');
save.reset();

// ---------- 8) Kâbus kilidi ----------
assert(game.startNightmare('village') === false, 'startNightmare refused while the campaign is unfinished');
game.scenes.set('menu', {});
await run(30);
game.scenes.push('levelselect');
await run(30);
ls = game.scenes.top;
assert(CONFIG.KEYS.nightmare.includes('KeyN'), 'N is mapped to the nightmare toggle');
await tap('KeyN'); await run(5);
assert(!ls.nightmareView && ls.denyT > 0, 'N while locked: stays in campaign view with a deny message');
cap = fakeR();
ls.render(cap.r);
assert(cap.texts.some((s) => s.includes('N: KABUS (KILITLI)')), 'footer hints that nightmare is locked');
save.markCampaignDone();
await tap('KeyN'); await run(5);
assert(ls.nightmareView === true, 'N after the campaign is done: nightmare view');
cap = fakeR();
ls.render(cap.r);
assert(cap.texts.includes('KABUS HIKAYESI') || cap.texts.some((s) => s.includes('KABUS ILERLEMESI: 0/16')), 'nightmare view draws its own header / strip');
assert(cap.overlays.includes(PAL.nightmareCardDark), 'nightmare level select uses the nightmare backdrop color');
ls._card(cap.r, LL.LEVELS[1], 1, 10, 10);
assert(cap.texts.includes('KILITLI'), 'in nightmare, level 2 is locked until level 1 is conquered');
ls.index = 0;
await tap('Enter'); await run(80);
assert(top() === 'level' && game.nightmareRun === true && game.scenes.top.nightmare === true && isNightmare(), 'enter starts the nightmare campaign from level 1');
assert(game.scenes.top.levelId === 'village', 'nightmare campaign starts at level 1');

// ---------- 9) diff(): mod × NIGHTMARE (en az iki zorluk modu) ----------
setNightmare(false);
const KEYS = ['ENEMY_HP', 'ENEMY_DAMAGE', 'ENEMY_COOLDOWN', 'BOSS_HP', 'BOSS_COOLDOWN', 'HEAL_DROP', 'TIMER', 'CHASE'];
for (const mode of ['easy', 'normal', 'hard', 'extreme']) {
  setDifficulty(mode);
  setNightmare(false);
  const base = Object.fromEntries(KEYS.map((k) => [k, diff(k)]));
  const baseAtt = diff('MAX_ATTACKERS');
  setNightmare(true);
  const okAll = KEYS.every((k) => Math.abs(diff(k) - base[k] * CONFIG.NIGHTMARE[k]) < 1e-9);
  assert(okAll && diff('MAX_ATTACKERS') === baseAtt + CONFIG.NIGHTMARE.MAX_ATTACKERS_ADD, mode + ': nightmare diff() = mode x NIGHTMARE (attackers +1)');
  setNightmare(false);
  assert(KEYS.every((k) => Math.abs(diff(k) - base[k]) < 1e-9) && diff('MAX_ATTACKERS') === baseAtt, mode + ': flag off restores the mode values');
}
setDifficulty('normal');
const Nn = CONFIG.NIGHTMARE;
assert(Nn.ENEMY_HP > 1 && Nn.ENEMY_DAMAGE > 1 && Nn.ENEMY_COOLDOWN < 1 && Nn.BOSS_HP > 1 && Nn.HEAL_DROP < 1 && Nn.TIMER < 1, 'NIGHTMARE multipliers make the game harder');
game.setSetting('difficulty', 'hard');
L = game.scenes.top;
assert(L.nightmare && game.nightmareRun, 'nightmare layer is active in the level (selected difficulty: hard)');
game.setSetting('difficulty', 'normal');

// ---------- 10) Kâbus etkisi: haydut / boss canı, ekstra düşman, HUD, ton ----------
game.nightmareRun = false;
L = await load('village');
const thugN = L.spawnEnemy('thug', 20 * TS, 16 * TS, {}).maxHp;
const bossN = L.spawnEnemy('champion', 24 * TS, 16 * TS, {}).maxHp;
const waveN = L.arenas.length ? L.arenas[0] : null;
game.nightmareRun = true;
L = await load('village');
const thugK = L.spawnEnemy('thug', 20 * TS, 16 * TS, {}).maxHp;
const bossK = L.spawnEnemy('champion', 24 * TS, 16 * TS, {}).maxHp;
assert(L.nightmare && thugK > thugN && Math.abs(thugK / thugN - Nn.ENEMY_HP) < 0.1, 'nightmare thug HP x' + (thugK / thugN).toFixed(2) + ' (' + thugN + ' -> ' + thugK + ')');
assert(bossK > bossN && Math.abs(bossK / bossN - Nn.BOSS_HP) < 0.05, 'nightmare boss HP x' + (bossK / bossN).toFixed(2) + ' (' + bossN + ' -> ' + bossK + ')');
const dmN = L.combat.damageModifier({ team: 'enemy', owner: L.enemies[0] });
setNightmare(false);
const dm0 = L.combat.damageModifier({ team: 'enemy', owner: L.enemies[0] });
setNightmare(true);
assert(Math.abs(dmN / dm0 - Nn.ENEMY_DAMAGE) < 1e-6, 'enemy damage modifier x' + (dmN / dm0).toFixed(2));
// ekstra düşman: aynı arenanın ilk dalgası
game.nightmareRun = false;
L = await load('castle');
const ar0 = L.arenas.find((a) => a.id === 'guardRoom');
ar0._queueWave(0, 0);
const n0 = ar0.queue.length;
game.nightmareRun = true;
L = await load('castle');
const ar1 = L.arenas.find((a) => a.id === 'guardRoom');
ar1._queueWave(0, 0);
assert(ar1.queue.length === n0 + Nn.EXTRA_ENEMIES && ar1.queue.some((e) => e.extra), 'nightmare adds ' + Nn.EXTRA_ENEMIES + ' extra enemy to each wave (' + n0 + ' -> ' + ar1.queue.length + ')');
// HUD etiketi + ton
cap = fakeR();
L.hud._nightmareTag(cap.r);
assert(cap.texts.includes('KABUS'), 'HUD shows the red KABUS tag in nightmare');
const seen = [];
const fo = game.renderer.fadeOverlay.bind(game.renderer);
game.renderer.fadeOverlay = (a, c) => { seen.push(c); return fo(a, c); };
await run(6);
game.renderer.fadeOverlay = fo;
assert(seen.includes(PAL.nightmareTint), 'nightmare screen uses a red-purple tint');
game.nightmareRun = false;
L = await load('castle');
cap = fakeR();
L.hud._nightmareTag(cap.r);
assert(!cap.texts.includes('KABUS') && !isNightmare(), 'no KABUS tag / flag in the normal campaign');

// ---------- 11) Survival / Boss Rush kâbustan etkilenmez ----------
game.nightmareRun = true;
game.scenes.set('survival', { character: 'rook' });
await run(40);
assert(top() === 'survival' && !game.scenes.top.nightmare && !isNightmare() && diff('ENEMY_HP') === 1.3, 'survival ignores the nightmare flag');
game.nightmareRun = true;
game.scenes.set('bossrush', { character: 'rook' });
await run(40);
assert(top() === 'bossrush' && !game.scenes.top.nightmare && !isNightmare(), 'boss rush ignores the nightmare flag');
game.startSurvival();
assert(game.nightmareRun === false, 'startSurvival clears nightmareRun');
await run(60);
game.nightmareRun = true;
game.startAtLevel('village');
assert(game.nightmareRun === false, 'normal level start clears nightmareRun');
await run(60);

// ---------- 12) Kâbus ilerlemesi normal ilerlemeden ayrı ----------
save.reset();
save.markCampaignDone();
save.recordStars('village', 1);
save.completeChallenges('village', ['v_combo']);
save.saveProgress('village', { gold: 7 }, { levels: [] });
const snap = () => JSON.stringify([save.data.unlocked, save.data.stars, save.data.challenges, save.data.progress && save.data.progress.level, save.data.crystals]);
const before = snap();
assert(game.startNightmare('castle') === false, 'nightmare level 2 refused before level 1 is conquered');
assert(game.startNightmare('village') === true, 'startNightmare(village) ok');
await run(80);
L = game.scenes.top;
L.player.invuln = 999;
assert(L.nightmare && game.nightmareRun && L.challenges === null, 'nightmare level: no challenge tracker (rewards stay in normal mode)');
const cc = L.features.crystals[0];
if (cc) { L.player.x = cc.x - L.player.w / 2; L.player.y = cc.y - L.player.h / 2; await run(6); }
assert(save.crystalCount('village') === 0, 'crystals taken in nightmare are not written to the normal save');
L._showComplete(false);
await run(10);
sc = game.scenes.top;
assert(top() === 'complete' && sc.nightmare === true && /^KABUS: BOLUM 1/.test(sc.title), 'nightmare complete screen: ' + sc.title);
assert(save.nightmareDone('village') && save.nightmareUnlocked('castle') && !save.nightmareUnlocked('sewer'), 'nightmare progress: level 1 done, level 2 unlocked');
assert(snap() === before, 'normal unlocked / stars / challenges / progress / crystals unchanged by the nightmare run');
assert(!save.isUnlocked('castle') && save.nightmareStarMask('village') > 0, 'normal castle still locked; nightmare stars stored separately');
assert(new (save.constructor)().nightmareDone('village'), 'nightmare progress persists in storage');
game.gotoLevel('castle', { ...L.player.exportProgress(), score: 0 });
await run(60);
assert(game.scenes.top.levelId === 'castle' && game.scenes.top.nightmare === true, 'next nightmare level keeps the nightmare layer');
L = game.scenes.top;
L._onPlayerDeathGameOver && L.restart && L.restart();
await run(60);
assert(game.scenes.top.levelId === 'castle' && game.scenes.top.nightmare === true, 'restart (death) stays in nightmare');

// ---------- 13) Final: Kâbus fethi / Kampanya bitişinde Kâbus açılışı ----------
assert(STORY.nightmare_end && STORY.nightmare_end.lines.length >= 3, 'nightmare_end story exists');
for (const id of LL.PLAYABLE_IDS.slice(1)) save.completeNightmare(LL.PLAYABLE_IDS[LL.PLAYABLE_IDS.indexOf(id) - 1]);
L = await load('omega');
const goldK = L.player.gold;
game.nightmareRun = true;
L = await load('omega');
const g0 = L.player.gold;
L._showComplete(true);
await run(10);
sc = game.scenes.top;
assert(top() === 'complete' && sc.victory && sc.title === 'KABUS FETHEDILDI!' && sc.notice === 'KABUS FETHEDILDI!', 'conquering the last nightmare level shows KABUS FETHEDILDI!');
assert(save.nightmareConquered() && L.player.gold >= g0 + CONFIG.NIGHTMARE.CONQUER_GOLD, 'conquest pays the one-time gold reward');
assert(save.progress && save.progress.level === 'village', 'victory in nightmare does not clear the normal checkpoint');
game.nightmareRun = false;
save.reset();
L = await load('omega');
L._showComplete(true);
await run(10);
sc = game.scenes.top;
assert(sc.victory && sc.notice === 'KABUS HIKAYESI ACILDI!' && save.campaignDone && save.nightmareOpen(), 'finishing the main campaign announces the nightmare campaign');
assert(save.isCostumeUnlocked('ice') && save.nightmareDoneCount() === 0, 'campaign costume still unlocks; nightmare starts empty');
void goldK; void waveN;

// ---------- 14) Hatalar ----------
await run(60);
assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);

