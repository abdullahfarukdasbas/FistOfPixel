// Dokunmatik kontroller QA: Input.setTouch kenarları (basış/bırakma, klavyeyle çakışma, reset), dokunmatik
// katman Node'da kapalı kalır; dokunarak menüde gezinme ve bölümde zıplama/vurma.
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
const inp = game.input;

assert(game.touch && game.touch.active === false, 'touch layer stays off without a touch');
game.touch.update(); // aktif değilken güvenli

// 1) Kenarlar
inp.setTouch('attack', true);
inp.beginStep(1 / 60);
assert(inp.pressed('attack') && inp.down('attack') && inp.lastDevice === 'touch', 'touch press -> pressed + down');
inp.beginStep(1 / 60);
assert(!inp.pressed('attack') && inp.down('attack'), 'held touch stays down, no repeat press');
inp.setTouch('attack', false);
inp.beginStep(1 / 60);
assert(inp.released('attack') && !inp.down('attack'), 'touch release -> released');
// Aynı adımda bas-bırak kaybolmaz
inp.setTouch('jump', true); inp.setTouch('jump', false);
inp.beginStep(1 / 60);
assert(inp.pressed('jump'), 'tap within one step still counts');
// Klavye basılıyken dokunuş bırakılırsa eylem basılı kalır
H.key('KeyD');
inp.setTouch('right', true);
inp.beginStep(1 / 60);
inp.setTouch('right', false);
inp.beginStep(1 / 60);
assert(inp.down('right'), 'keyboard still holds the action after touch release');
H.key('KeyD', 'keyup');
inp.beginStep(1 / 60);
assert(!inp.down('right'), 'released when both sources are up');
inp.setTouch('nope', true); // bilinmeyen eylem sessizce yok sayılır
inp.setTouch('left', true);
inp.reset();
inp.beginStep(1 / 60);
assert(!inp.down('left'), 'reset clears touch state');
inp.setTouch('left', false);

// 2) Menüde dokunarak gezinme
await run(10);
const menu = game.scenes.top;
assert(menu.name === 'menu', 'main menu');
const i0 = menu.index;
inp.setTouch('down', true); await run(2); inp.setTouch('down', false); await run(2);
assert(menu.index === (i0 + 1) % menu.items.length, 'touch down moves menu cursor');

// 3) Bölümde zıplama / vurma
game.startAtLevel('village');
await run(90);
const L = game.scenes.top;
const p = L.player;
await run(30);
const y0 = p.y;
inp.setTouch('jump', true); await run(8); inp.setTouch('jump', false);
assert(p.y < y0 - 4, 'touch jump lifts the player');
await run(60);
inp.setTouch('pause', true); inp.setTouch('pause', false); await run(3);
assert(game.scenes.top.name === 'pause', 'touch pause opens pause menu');
inp.setTouch('back', true); inp.setTouch('back', false); await run(3);
assert(game.scenes.top.name === 'level', 'touch back resumes');

assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(fail === 0 ? 'ALL PASSED (test29)' : `${fail} FAILED (test29)`);
process.exit(fail === 0 ? 0 : 1);
