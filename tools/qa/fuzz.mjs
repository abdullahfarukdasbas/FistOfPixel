// Stres / bug avı: her bölümü (16 + 2 bonus), 3 karakteri, Kâbus'u, Hayatta Kalma ve Boss Rush'ı tohumlu
// rastgele tuşlarla oynatır; her 5 karede tutarlılık denetler. Kullanım:
//   node tools/qa/fuzz.mjs "<ROOT>" [kare_sayısı=1500] [tohum=1]
// Bulguları 'BUG' satırlarıyla yazar; bulgu yoksa çıkış 0.
const H = await import('./harness.mjs');
const { boot, run, key, errors } = H;
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
const ROOT = resolve(process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
const FRAMES = parseInt(process.argv[3] || '1500', 10);
let seed = parseInt(process.argv[4] || '1', 10);
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const url = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const { setNightmare } = await import(url('/js/core/Difficulty.js'));

const game = await boot(ROOT);
await run(20);
const findings = new Map();
const bug = (k, msg) => { if (!findings.has(k)) { findings.set(k, msg); console.log('BUG', k, '::', msg); } };
const fin = (v) => Number.isFinite(v);

const HOLD = ['KeyD', 'KeyA', 'KeyS'];
const TAPS = ['Space', 'Space', 'KeyJ', 'KeyJ', 'KeyJ', 'KeyK', 'ShiftLeft', 'KeyE', 'KeyW', 'KeyL'];
const held = new Set();
const release = () => { for (const k of held) key(k, 'keyup'); held.clear(); };

async function fuzz(label, opts = {}) {
  const { invuln = true, maxFrames = FRAMES, teleport = true } = opts;
  const errs0 = errors.length;
  const stuckP = { n: 0 };
  const stuckE = new Map();
  let last = null;
  let lastProgress = 0;
  let maxX = 0;
  for (let f = 0; f < maxFrames; f++) {
    const s = game.scenes.top;
    if (!s) { bug(label + ':noscene', 'scene stack empty'); break; }
    if (s.name !== 'level' && s.name !== 'survival' && s.name !== 'bossrush' && !s.player) {
      // tamamlandı / cutscene / gameover / pause: çık
      if (s.name === 'pause') { key('Escape'); await run(2); key('Escape', 'keyup'); continue; }
      break;
    }
    const L = s;
    const p = L.player;
    if (invuln && p) { p.invuln = Math.max(p.invuln, 0.5); if (p.hp < 30) p.hp = p.maxHp; }
    // girdi
    if (f % 10 === 0) {
      release();
      const r = rnd();
      const k = r < 0.72 ? 'KeyD' : r < 0.9 ? 'KeyA' : r < 0.95 ? 'KeyS' : null;
      if (k) { key(k); held.add(k); }
    }
    if (rnd() < 0.12) { const t = TAPS[Math.floor(rnd() * TAPS.length)]; key(t); await run(1); key(t, 'keyup'); f++; }
    // ilerleyemiyorsa ileri ışınla (oyuncu takılmasını ayrı raporla)
    // (rastgele girdi bulmaca / kilitli kapı çözemez; bu bir bulgu değil) — yalnız BOŞ bir yere ışınla
    if (p && teleport && L.level && L.physics && f - lastProgress > 420) {
      const TS = 16;
      let done = false;
      for (let dx = 4; dx <= 12 && !done; dx++) {
        for (let r = 0; r < L.level.rows - 1 && !done; r++) {
          const nx = p.x + dx * TS;
          const ny = r * TS - p.h - 0.5;
          if (nx > L.level.pixelW - 40 || ny < 0) continue;
          if (!L.physics.rectHitsSolid(nx, ny, p.w, p.h) && L.physics.solidAt(Math.floor((nx + p.w / 2) / TS), r)) {
            p.x = nx; p.y = ny; p.vx = 0; p.vy = 0; done = true;
          }
        }
      }
      lastProgress = f;
    }
    // Arena kilitlenmesi: aktif arena, canlı düşman yok, bekleyen doğuş yok, 6 sn boyunca → softlock
    for (const a of (L.arenas || [])) {
      const alive = (L.enemies || []).some((e) => e.alive && (e.arena === a || (a.members || []).includes(e)));
      const pending = (a.queue || []).some((q) => !q.spawned);
      if (a.state === 'active' && !alive && !pending && !(a.timer > 0) && !a.hold) {
        a._fz = (a._fz || 0) + 1;
        if (a._fz === 360) bug(`${label}:arena-softlock:${a.id || a.def?.id}`, `arena active with no enemies / no pending spawns for 6 s (wave ${a.waveIndex})`);
      } else a._fz = 0;
    }
    // Oyuncu haritanın çok altına düştü ve hâlâ yaşıyor
    if (p && L.level && p.alive && p.y > L.level.pixelH + 120) bug(`${label}:player-below-map`, `player alive at y ${Math.round(p.y)} below map`);
    await run(1);
    if (!p) continue;
    if (p.x > maxX + 8) { maxX = p.x; lastProgress = f; }
    if (f % 5) continue;
    // ---- denetimler ----
    const ph = L.physics;
    if (!fin(p.x) || !fin(p.y) || !fin(p.vx) || !fin(p.vy)) bug(label + ':player-nan', `player pos/vel not finite ${p.x},${p.y}`);
    if (!fin(p.hp)) bug(label + ':player-hp-nan', 'player hp not finite');
    if (ph && p.alive && ph.rectHitsSolid(p.x, p.y, p.w, p.h)) {
      if (++stuckP.n === 6) bug(`${label}:player-embedded@${Math.round(p.x / 16)},${Math.round(p.y / 16)}`, `player inside solid tiles for 0.5 s (state ${p.sm && p.sm.current})`);
    } else stuckP.n = 0;
    const ens = L.enemies || [];
    if (ens.length > 80) bug(label + ':enemy-flood', `${ens.length} enemies in list`);
    for (const e of ens) {
      if (!e.alive) continue;
      if (!fin(e.x) || !fin(e.y)) bug(`${label}:enemy-nan:${e.type}`, `enemy ${e.type} position not finite`);
      if (!fin(e.hp)) bug(`${label}:enemy-hp-nan:${e.type}`, `enemy ${e.type} hp ${e.hp}`);
      if (L.level && e.y > L.level.pixelH + 200) bug(`${label}:enemy-fell:${e.type}`, `enemy ${e.type} alive far below the map (y ${Math.round(e.y)})`);
      if (ph && !e.noGravity && ph.rectHitsSolid(e.x, e.y, e.w, e.h)) {
        const n = (stuckE.get(e) || 0) + 1; stuckE.set(e, n);
        if (n === 6) {
          const c0 = Math.floor(e.x / 16), c1 = Math.floor((e.x + e.w - 0.01) / 16), r0 = Math.floor(e.y / 16), r1 = Math.floor((e.y + e.h - 0.01) / 16);
          let map = '';
          for (let r = r0 - 1; r <= r1 + 1; r++) { map += ' |'; for (let c = c0 - 2; c <= c1 + 2; c++) map += ph.solidAt(c, r) ? '#' : '.'; }
          bug(`${label}:enemy-embedded:${e.type}@${Math.round(e.x / 16)},${Math.round(e.y / 16)}`,
            `${e.type} inside solid tiles for 0.5 s (state ${e.sm && e.sm.current}) box ${e.x.toFixed(1)},${e.y.toFixed(1)} ${e.w}x${e.h} v ${e.vx.toFixed(0)},${e.vy.toFixed(0)} ground ${e.onGround} noGrav ${e.noGravity} tiles c${c0 - 2}..${c1 + 2} r${r0 - 1}..${r1 + 1}${map}`);
        }
      } else stuckE.delete(e);
    }
    const pr = L.projectiles && (L.projectiles.sources || L.projectiles.list || L.projectiles.items);
    if (pr && pr.length > 400) bug(label + ':projectile-flood', `${pr.length} projectiles`);
    const parts = L.particles && (L.particles.list || L.particles.items || L.particles.pool);
    if (parts && parts.length > 5000) bug(label + ':particle-flood', `${parts.length} particles`);
    if (errors.length > errs0 && last !== errors.length) {
      last = errors.length;
      bug(label + ':runtime-error', String(errors[errors.length - 1]).slice(0, 300));
    }
  }
  release();
}

const LEVELS = ['village', 'castle', 'sewer', 'forest', 'train', 'factory', 'skytower', 'citadel',
  'desert', 'harbor', 'glacier', 'neoncity', 'volcano', 'biolab', 'station', 'omega', 'bonus1', 'bonus2'];
const CHARS = ['rook', 'kira', 'titan'];
let i = 0;
for (const id of LEVELS) {
  const ch = CHARS[i++ % 3];
  game.scenes.set('level', { level: id });
  await run(10);
  const L = game.scenes.top;
  if (L.player && L.player.setCharacter) L.player.setCharacter(ch);
  console.log('..', id, ch);
  await fuzz(`${id}/${ch}`);
}
// Kâbus: 4 bölüm
game.nightmareRun = true;
for (const id of ['castle', 'harbor', 'glacier', 'omega']) {
  setNightmare(true);
  game.scenes.set('level', { level: id });
  await run(10);
  console.log('.. nightmare', id);
  await fuzz(`NM:${id}`);
}
game.nightmareRun = false;
setNightmare(false);
// Ölümlü koşu (invuln yok): ölüm → yeniden doğma / game over akışı
for (const id of ['factory', 'station']) {
  game.scenes.set('level', { level: id });
  await run(10);
  console.log('.. mortal', id);
  await fuzz(`mortal:${id}`, { invuln: false, maxFrames: 1200 });
}
// Hayatta Kalma + Boss Rush
for (const m of ['startSurvival', 'startBossRush']) {
  if (typeof game[m] !== 'function') { bug('mode:' + m, 'mode starter missing'); continue; }
  game[m]();
  await run(60);
  console.log('..', m, game.scenes.top && game.scenes.top.name);
  await fuzz(m, { teleport: false, maxFrames: 2400 });
}
console.log(`\nFUZZ BITTI: ${findings.size} bulgu, ${errors.length} runtime hatasi`);
if (errors.length) console.log(errors.slice(0, 5).map((e) => String(e).slice(0, 400)).join('\n'));
process.exit(findings.size || errors.length ? 1 : 0);
