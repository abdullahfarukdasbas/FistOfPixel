import { boot, run, tap, key, errors, audioStats, store, setHidden, skipTime } from './harness.mjs';

const ROOT = process.argv[2];
const log = (...a) => console.log(...a);
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };

const game = await boot(ROOT);
const top = () => game.scenes.top && game.scenes.top.name;
const busCount = () => { let n = 0; for (const l of game.bus._handlers.values()) n += l.length; return n; };

await run(30);
assert(top() === 'menu', 'boots into main menu');
assert(!game.save.hasProgress, 'no progress on fresh save');
key('KeyS'); key('KeyS', 'keyup');
await run(30);
assert(game.audio.unlocked, 'audio unlocked by first keydown');
assert(game.music.playing === 'title', 'title music playing: ' + game.music.playing);
// menu index after S press: moved to KONTROLLER (index 1). go back up
await tap('KeyW');
assert(game.scenes.top.index === 0, 'menu index back to YENI OYUN');
await tap('KeyM');
assert(game.settings.muted === true, 'M mutes');
await tap('KeyM');
assert(game.settings.muted === false, 'M unmutes');
// Controls screen (navigate to KONTROLLER item in expanded 6/7-item MainMenu)
game.scenes.top.openSub('settings');
game.scenes.top.index = game.scenes.top.items.findIndex((i) => i.id === 'controls');
await tap('Enter');
await run(20);
assert(top() === 'controls', 'controls screen opens');
await tap('Escape');
await run(3);
assert(top() === 'menu', 'controls closes back to menu');
game.scenes.top.closeSub();
game.scenes.top.openSub('play');
game.scenes.top.index = game.scenes.top.items.findIndex((i) => i.id === 'new');
const baseBus = busCount();
await tap('Enter');
await run(20);
assert(top() === 'charselect', 'new game -> character select');
await tap('Enter');
await run(40);
assert(top() === 'level', 'character select -> level');
assert(game.music.playing === 'village', 'village music: ' + game.music.playing);
assert(game.save.hasProgress && game.save.progress.level === 'village', 'checkpoint saved for village');
const lvl = game.scenes.top;
const ammo0 = lvl.player.weapons.ammo.knife;
assert(game.save.progress.carry.ammo.knife === ammo0, 'checkpoint keeps starting ammo ' + ammo0);

// gameplay: run, jump, attack chain, shoot
key('KeyD');
await run(40);
await tap('Space', 6);
await run(30);
key('KeyD', 'keyup');
for (let i = 0; i < 6; i++) await tap('KeyJ', 3);
await tap('KeyK');
await tap('KeyL');
await run(30);
assert(errors.length === 0, 'no runtime errors in gameplay');

// Pause
await tap('Escape');
await run(2);
assert(top() === 'pause', 'Esc opens pause');
assert(game.audio._duck < 1, 'music ducked in pause');
const px = lvl.player.x;
await run(60);
assert(lvl.player.x === px, 'world frozen while paused');
// tab switch while paused, then long gap
setHidden(true); skipTime(5000); setHidden(false);
await run(2);
await tap('Escape');
await run(2);
assert(top() === 'level', 'Esc resumes');
assert(game.audio._duck === 1, 'music unducked');
// tab hide with big gap in gameplay: must not teleport
const before = { x: lvl.player.x, t: lvl.stats.time };
setHidden(true); skipTime(3000); setHidden(false);
await run(1);
assert(lvl.stats.time - before.t < 0.05, 'no dt jump after tab switch (dt ' + (lvl.stats.time - before.t).toFixed(3) + ')');
skipTime(800);
await run(1);
assert(lvl.stats.time - before.t < 0.08, 'hitch >MAX_FRAME is clamped to one step');

// Death -> game over
lvl.player.invuln = 0;
lvl.player.takeDamage(9999, lvl.player.cx + 10);
await run(100);
assert(top() === 'gameover', 'game over shown');
assert(game.music.playing === null, 'music stopped on death');
await run(60);
await tap('KeyS');
await tap('Enter');
await run(50);
assert(top() === 'menu', 'game over -> main menu');
assert(game.scenes.top.items[0].id === 'continue', 'DEVAM ET visible with progress');
await tap('Enter');
await run(50);
assert(top() === 'level', 'continue -> level');
assert(busCount() <= baseBus + 200, 'listener count stable: ' + busCount() + ' base ' + baseBus);
const lvlCount1 = busCount();

// Restart via pause x3, listener count must stay equal
for (let i = 0; i < 3; i++) {
  await tap('Escape'); await run(2);
  // DEVAM ET · YETENEK AGACI · KONTROLLER · SES · DIL · BOLUMU YENIDEN BASLAT (5. satır)
  for (let k = 0; k < 5; k++) await tap('KeyS');
  await tap('Enter'); await run(2);
  await tap('Enter'); await run(50);
}
assert(top() === 'level', 'restart via pause works');
assert(busCount() === lvlCount1, 'no listener leak after restarts: ' + busCount() + ' vs ' + lvlCount1);

// Go to castle with carry
const l2 = game.scenes.top;
l2.player.gold = 500;
game.gotoLevel('castle', { ...l2.player.exportProgress(), score: 1234 });
await run(50);
assert(top() === 'level' && game.scenes.top.levelId === 'castle', 'castle loaded');
assert(game.music.playing === 'castle', 'castle music');
assert(game.scenes.top.score === 1234, 'score carried');
assert(game.save.progress.level === 'castle' && game.save.progress.carry.gold === 500, 'castle checkpoint saved with gold');

// Corrupt save handling
store.set('fistofpixel.save.v1', '{not json');
const { SaveSystem } = await import(new URL('file:///' + ROOT.replace(/\\/g, '/') + '/js/save/SaveSystem.js').href);
const s2 = new SaveSystem();
assert(s2.data.version === 1 && s2.progress === null, 'corrupt save resets cleanly');
store.set('fistofpixel.save.v1', JSON.stringify({ version: 1, highScore: 'x', progress: { level: 'mars' } }));
const s3 = new SaveSystem();
assert(s3.highScore === 0 && s3.progress === null, 'invalid fields sanitized');

log('audio osc', audioStats.osc, 'noise', audioStats.noise, 'live', audioStats.live, 'maxLive', audioStats.maxLive);
log('errors', errors.length);
process.exit();
