// Kapışma (VS) modu: girdi ayrımı (P1 yalnız klavye, P2 yalnız kol), karşılıklı vuruş, raunt / maç akışı, menü.
process.env.QS = '';
const H = await import('./harness.mjs');
const { boot, run, key, tap, errors } = H;
const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;

// Sahte gamepad
const pad = { index: 0, connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
let padPlugged = false;
Object.defineProperty(globalThis.navigator, 'getGamepads', { value: () => (padPlugged ? [pad] : []), configurable: true });
const btn = (i, on) => { pad.buttons[i].pressed = on; pad.buttons[i].value = on ? 1 : 0; };
const padTap = async (i, frames = 3) => { btn(i, true); await run(frames); btn(i, false); await run(2); };

const game = await boot(ROOT);
await run(20);
const top = () => game.scenes.top;
const sceneName = () => (top() ? top().name : '?');

// ---------- 1) Menü ve seçim ekranı ----------
let menu = top();
menu.openSub('modes');
assert(menu.name === 'menu' && menu.items.some((i) => i.id === 'versus'), 'main menu has a KAPISMA item');
assert(menu._label({ id: 'versus' }) === 'KAPISMA (2 KISI)', 'menu label');
game.startVersus();
await run(60);
let V = top();
assert(V.constructor.name === 'VersusMode' && V.state === 'select', 'startVersus opens VS scene in select state');
assert(game.input.allowPad === false, 'P1 input: gamepad disabled for keyboard player');
assert(V.padIn.allowKeyboard === false && V.padIn.allowPad === true, 'P2 input: gamepad only');

// Kol yokken P2 hazır olamaz
await tap('Enter');
assert(V.ready[0] === true && V.ready[1] === false, 'P1 ready with keyboard; P2 cannot ready without a pad');
padPlugged = true;
await run(5);
await padTap(0);              // A: onayla
assert(V.ready[1] === true, 'P2 ready with gamepad A');
await run(10);
assert(V.state === 'intro', 'both ready -> intro');
await run(130);
assert(V.state === 'fight', 'intro ends -> fight');

// ---------- 2) Girdi ayrımı ----------
const x1 = V.p1.x; const x2 = V.p2.x;
key('KeyD'); await run(30); key('KeyD', 'keyup');
assert(V.p1.x > x1 + 5, 'keyboard D moves P1 right');
assert(Math.abs(V.p2.x - x2) < 0.5, 'keyboard does not move P2');
await run(40);   // kayma bitsin
const x1b = V.p1.x; const x2b = V.p2.x;
pad.axes[0] = -1; await run(30); pad.axes[0] = 0; await run(5);
assert(V.p2.x < x2b - 5, 'gamepad stick left moves P2 left');
assert(Math.abs(V.p1.x - x1b) < 0.5, 'gamepad does not move P1');

// ---------- 3) Karşılıklı vuruş ----------
const stand = (p, tx) => { p.x = tx * TS; p.y = 11 * TS - p.h - 0.5; p.vx = 0; p.vy = 0; };
await run(40);
stand(V.p1, 10); stand(V.p2, 11.4);
V.p1.facing = 1; V.p2.facing = -1;
const hp2 = V.p2.hp;
for (let i = 0; i < 4 && V.p2.hp === hp2; i++) { await tap('KeyJ'); await run(12); }
assert(V.p2.hp < hp2, `P1 punch (keyboard) hurts P2 (${hp2} -> ${V.p2.hp})`);
await run(80);
stand(V.p1, 10); stand(V.p2, 11.4);
V.p1.facing = 1; V.p2.facing = -1; V.p1.invuln = 0; V.p2.invuln = 0;
const hp1 = V.p1.hp;
for (let i = 0; i < 4 && V.p1.hp === hp1; i++) { await padTap(2); await run(12); }
assert(V.p1.hp < hp1, `P2 punch (gamepad X) hurts P1 (${hp1} -> ${V.p1.hp})`);

// ---------- 4) Raunt ve maç akışı ----------
V.p2.invuln = 0;
V.p2.takeDamage(9999, V.p1.cx);
await run(5);
assert(V.state === 'ko' && V.wins[0] === 1, 'P2 knocked out -> P1 wins round 1');
await run(200);
assert(V.state === 'intro' && V.round === 2 && V.p2.alive && V.p2.hp === V.p2.maxHp, 'round 2 starts with fresh players');
await run(130);
V.p1.invuln = 0;
V.p1.takeDamage(9999, V.p2.cx);
await run(5);
assert(V.wins[1] === 1, 'P1 knocked out -> P2 wins round 2');
await run(200); await run(130);
V.p2.invuln = 0; V.p2.takeDamage(9999, V.p1.cx);
await run(5);
assert(V.wins[0] === 2, 'P1 wins round 3');
await run(160);
assert(V.state === 'matchEnd' && V.winner === 0, 'match ends: P1 is the winner');
await tap('Enter'); await run(10);
assert(V.state === 'intro' && V.wins[0] === 0 && V.wins[1] === 0 && V.round === 1, 'confirm restarts the match');

// Berabere: ikisi de ölünce puan yok, aynı raunt tekrar
await run(130);
V.p1.invuln = 0; V.p2.invuln = 0;
V.p1.takeDamage(9999, V.p2.cx); V.p2.takeDamage(9999, V.p1.cx);
await run(5);
assert(V.state === 'ko' && V.wins[0] === 0 && V.wins[1] === 0, 'double KO: nobody scores');
await run(200);
assert(V.state === 'intro' && V.round === 1, 'double KO: same round is replayed');

// Süre dolunca daha çok canı olan alır
await run(130);
V.p2.hp = 30;
V.roundTime = 0.05;
await run(10);
assert(V.state === 'ko' && V.wins[0] === 1 && V.koText === 'SURE DOLDU!', 'time up: higher HP wins the round');

// ---------- 5) Aynı karakter, kostüm ----------
await run(200);
V.sel = [0, 0]; V._startRound();
assert(V.p2.costume === 'gold' && !V.p1.costume, 'same character: P2 wears an alternate costume');

// ---------- 6) Çıkış: girdi eski haline döner ----------
await tap('Escape'); await run(5);          // duraklat
assert(V.paused === true, 'Esc pauses');
await tap('Backspace'); await run(80);
assert(sceneName() === 'menu', 'Backspace in pause returns to the main menu');
assert(game.input.allowPad === true, 'leaving VS re-enables gamepad on the main input');
assert(errors.length === 0, 'no runtime errors (' + errors.length + ')');
console.log('done');
process.exit(process.exitCode || 0);
