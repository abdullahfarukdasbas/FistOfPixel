// Çözülebilirlik botu — ARENA bölümü.
// Her bölümde her arenayı (pusu, kilitli arena, boss) tek tek oynar: oyuncuyu tetik bölgesine koyar, ölümsüz bir
// "savaşçı bot" en yakın düşmana yürür, vurur, ateş eder, gerekirse zıplar. Arena süre içinde temizlenmezse BULGU:
// kalan düşmanların konumu, gömülü / sınır dışında / ulaşılamaz tavan üstünde olup olmadığıyla birlikte yazılır.
//
// Kullanım:
//   node tools/qa/solvability.mjs [ROOT]                 tüm bölümler (her biri ayrı süreçte)
//   node tools/qa/solvability.mjs [ROOT] <bolum> [sn]    tek bölüm; sn = arena başına süre sınırı (varsayılan 120, boss 240)
// Çıkış kodu: bulgu varsa 1.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(process.argv[2] && !process.argv[2].startsWith('-') ? process.argv[2] : join(here, '..', '..'));
const ONE = process.argv[3];
const LIMIT = Number(process.argv[4]) || 120;
const ALL = ['village', 'castle', 'sewer', 'forest', 'train', 'factory', 'skytower', 'citadel',
  'desert', 'harbor', 'glacier', 'neoncity', 'volcano', 'biolab', 'station', 'omega', 'bonus1', 'bonus2'];

if (!ONE) {
  let bad = 0;
  for (const id of ALL) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), ROOT, id, String(LIMIT)], { encoding: 'utf8', timeout: 1800000 });
    process.stdout.write(r.stdout || '');
    if (r.stderr) process.stdout.write(r.stderr);
    if (r.status !== 0) bad++;
  }
  console.log(bad ? `\nCOZULEBILIRLIK: ${bad} bolumde bulgu var` : '\nCOZULEBILIRLIK: tum arenalar temizlendi');
  process.exit(bad ? 1 : 0);
}

process.env.QS = `?level=${ONE}`;
const H = await import(new URL('./harness.mjs', import.meta.url).href);
const { boot, run, key, errors } = H;
const TS = 16;
const { isSolid, isOneWay } = await import(new URL('../../js/world/Tiles.js', import.meta.url).href);
const game = await boot(ROOT);
key('KeyS'); key('KeyS', 'keyup');
await run(30);
const L = game.scenes.top;
const p = L.player;
const findings = [];
const log = (...a) => console.log(`[${ONE}]`, ...a);

const KEYS = ['KeyA', 'KeyD', 'Space', 'KeyJ', 'KeyK', 'KeyW', 'KeyS'];
const held = new Set();
const hold = (k, on) => {
  if (on && !held.has(k)) { key(k); held.add(k); }
  if (!on && held.has(k)) { key(k, 'keyup'); held.delete(k); }
};
const releaseAll = () => { for (const k of KEYS) hold(k, false); };

function refill() {
  p.invuln = 99999; p.hp = p.maxHp; p.alive = true;
  try { for (const k of Object.keys(p.weapons.ammo)) p.weapons.ammo[k] = 99; } catch { /* yok */ }
}

/** (cx, cy) çevresinde oyuncunun ayakta durabileceği en yakın boş zemin (yoksa null). Gövde katı tile'a girmez. */
function standingNear(cx, cy, spanTiles = 4, within = null) {
  const x0 = cx - p.w / 2;
  for (let k = 0; k <= spanTiles * 2; k++) {
    const dxT = (k % 2 ? 1 : -1) * Math.ceil(k / 2);
    const x = x0 + dxT * TS;
    // her tile satırının üstüne oturan konum: ayak tam satır üstünde
    const r0 = Math.floor((cy - 3 * TS) / TS);
    for (let r = r0; r <= r0 + 14; r++) {
      const y = r * TS - p.h - 0.01;
      if (y < 0) continue;
      if (within && !(x < within.x + within.w && x + p.w > within.x && y < within.y + within.h && y + p.h > within.y)) continue;
      if (L.physics.rectHitsSolid(x, y, p.w, p.h)) continue;
      // ayak satırının altı katı veya tek yönlü platform mu (merdiven / iskele)?
      const c0 = Math.floor(x / TS);
      const c1 = Math.floor((x + p.w - 1) / TS);
      let ground = false;
      for (let c = c0; c <= c1; c++) { const t = L.level.get(c, r); if (isSolid(t) || isOneWay(t)) ground = true; }
      if (ground) return { x, y };
    }
  }
  return null;
}

function nearest(list) {
  return list.slice().sort((a, b) => Math.hypot(a.cx - p.cx, a.cy - p.cy) - Math.hypot(b.cx - p.cx, b.cy - p.cy))[0];
}

/** Bir arenayı oynar; { ok, sec, rest } döndürür. */
async function playArena(A, limitSec) {
  let t = 0;
  let tap = 0;
  let jumpT = 0;
  let stuckSec = 0;
  let lastX = p.cx;
  let idleSec = 0;
  let lastHp = -1;
  let assists = 0;
  const outSince = new Map();   // düşman → arena sınırı DIŞINDA geçirdiği süre
  const B = A.bounds;
  while (t < limitSec) {
    refill();
    const alive = L.enemies.filter((e) => e.alive && (e.arena === A || A.members.includes(e)));
    const t0 = nearest(alive);
    releaseAll();
    if (t0) {
      const dx = t0.cx - p.cx;
      const dy = t0.cy - p.cy;
      const close = Math.abs(dx) < 34 && Math.abs(dy) < 30;
      if (Math.abs(dx) > 22) hold(dx < 0 ? 'KeyA' : 'KeyD', true);
      else if (Math.abs(dx) < 10) hold(dx < 0 ? 'KeyD' : 'KeyA', true);   // üstünden geçme: biraz geri
      if (dy < -26 && Math.abs(dx) < 90) { jumpT ^= 1; hold('Space', !!jumpT); }   // yüksekteki düşman: zıpla (kenar için aç-kapa)
      else if (Math.abs(dx) > 22 && stuckSec > 1.2) { jumpT ^= 1; hold('Space', !!jumpT); }   // duvara dayandı: zıpla
      // uçan düşman: altına gir, zıpla, havada vur (oyuncunun yapacağı gibi)
      if (t0.noGravity && Math.abs(dx) < 60 && dy < -4) {
        jumpT ^= 1; hold('Space', !!jumpT);
        tap ^= 1; hold('KeyJ', !!tap);
      }
      // yön düzelt: bakış yönüne vur / ateş et
      else if (close) { tap ^= 1; hold('KeyJ', !!tap); }
      else if (Math.abs(dx) > 70 && Math.abs(dy) < 40) { tap ^= 1; hold('KeyK', !!tap); }
    }
    await run(4);
    t += 4 / 60;
    // takılma / ilerleme ölçümü
    stuckSec = Math.abs(p.cx - lastX) < 0.5 ? stuckSec + 4 / 60 : 0;
    lastX = p.cx;
    const hpSum = alive.reduce((a, e) => a + e.hp, 0) + alive.length * 1000;
    idleSec = hpSum === lastHp ? idleSec + 4 / 60 : 0;
    lastHp = hpSum;
    // Arena sınırının dışında (yukarıda / yanda) 10 sn'den fazla kalan düşman: tavan üstüne itilmiş veya dışarıda doğmuş
    // olabilir (tapınak hatası böyleydi). Yardım ışınlaması bunu gizlerdi, o yüzden ayrıca BULGU.
    for (const e of alive) {
      const out = e.cx < B.x - 16 || e.cx > B.x + B.w + 16 || e.cy < B.y - 16 || e.cy > B.y + B.h + 16;
      if (!out) { outSince.delete(e); continue; }
      outSince.set(e, (outSince.get(e) || 0) + 4 / 60);
      if (outSince.get(e) > 10) { releaseAll(); return { ok: false, sec: t, rest: alive, outOfBounds: e }; }
    }
    // bot 12 sn hasar veremediyse: düşmanın yanına ışınla (yalnız bot zayıflığını aşmak için; yer yoksa BULGU)
    if (t0 && idleSec > 12) {
      idleSec = 0;
      const spot = standingNear(t0.cx, t0.cy);
      if (spot) { p.x = spot.x; p.y = spot.y; p.vx = 0; p.vy = 0; assists++; }
      else return { ok: false, sec: t, rest: alive, noSpot: t0 };
    }
    if (process.env.DBG && Math.floor(t * 10) % 50 === 0) console.log('  dbg t=' + t.toFixed(1), 'p=', (p.cx / TS).toFixed(1), (p.cy / TS).toFixed(1), 'onG', p.onGround, 'enemies', alive.map((e) => e.type + '@' + (e.cx / TS).toFixed(0) + ',' + (e.cy / TS).toFixed(0) + ' hp' + e.hp).join(' '));
    if (A.state === 'cleared') { releaseAll(); return { ok: true, sec: t, assists }; }
    if (!p.alive) refill();
  }
  releaseAll();
  const rest = L.enemies.filter((e) => e.alive && (e.arena === A || A.members.includes(e)));
  return { ok: false, sec: t, rest, assists };
}

function describe(e) {
  const b = L.arenas.find((a) => a.members && a.members.includes(e))?.bounds;
  const inSolid = L.physics.rectHitsSolid(e.x, e.y, e.w, e.h);
  const out = b ? (e.cx < b.x || e.cx > b.x + b.w || e.cy < b.y || e.cy > b.y + b.h) : false;
  return `${e.type}@${(e.cx / TS).toFixed(0)},${(e.cy / TS).toFixed(0)} hp=${e.hp}${inSolid ? ' GOMULU' : ''}${out ? ' SINIR-DISI' : ''}`;
}

const arenas = L.arenas;
log(`${arenas.length} arena`);
for (let i = 0; i < arenas.length; i++) {
  const A = arenas[i];
  if (!A.trigger) { log(`arena ${A.id}: tetiksiz (asansör / olay) — atlandı`); continue; }
  // diğer arenaları kapat, kamera kilidini kaldır, düşmanları temizle
  for (const o of arenas) if (o !== A) o.state = 'cleared';
  A.state = 'idle'; A.waveIndex = -1; A.queue = []; A.members = [];
  L.camera.unlock();
  for (const e of L.enemies) if (e.alive) e.die(null);
  // oyuncuyu tetik bölgesinin ortasına koy (zemine düşer)
  const T = A.trigger;
  // tetik kutusuna basan, zemine oturan bir konum ara (tetik kutusu genişse sağa-sola tara)
  let spot0 = null;
  for (let off = 0; off <= T.w / 2 && !spot0; off += TS) {
    for (const sx of off ? [-off, off] : [0]) spot0 = spot0 || standingNear(T.x + T.w / 2 + sx, T.y + T.h / 2, 0, T);
  }
  let airborne = false;
  if (!spot0) {
    // Zemin yok (ör. boşluk / vinç üstü): oyuncu havada geçerken tetikler → tetik kutusunun ortasına bırak
    airborne = true;
    spot0 = { x: T.x + T.w / 2 - p.w / 2, y: T.y + T.h / 2 - p.h / 2 };
  }
  p.x = spot0.x; p.y = spot0.y; p.vx = 0; p.vy = 0;
  if (airborne) log(`arena ${A.id}: tetik kutusunda zemin yok, havadan tetiklendi`);
  refill();
  await run(6);
  const isBoss = A.isBoss || A.waves.flat().some((w) => ['boss', 'champion', 'emperor', 'omega', 'shadow'].includes(w.type) || /boss|emperor|omega|assassin|champion/i.test(w.type));
  const res = await playArena(A, isBoss ? Math.max(LIMIT, 240) : LIMIT);
  if (res.ok) log(`arena ${A.id}: temizlendi (${res.sec.toFixed(0)} sn${res.assists ? `, ${res.assists} yardım ışınlaması` : ''})`);
  else {
    const msg = `arena ${A.id}: ${res.outOfBounds ? 'DUSMAN ARENA DISINDA KALDI (tavan üstü / dışarıda doğdu): ' + describe(res.outOfBounds) + ' —' : res.noSpot ? 'DUSMANA ULASILAMIYOR (yanında basılacak zemin yok): ' + describe(res.noSpot) + ' —' : res.sec.toFixed(0) + ' sn içinde TEMIZLENMEDI;'} kalan: ${res.rest.map(describe).join(' | ') || '(yaşayan yok; bekleyen doğuş?)'} · dalga ${A.waveIndex + 1}/${A.waves.length}`;
    // Kilitli arena (kamera + görünmez duvar) ilerlemeyi keser → BULGU. Kilitsiz pusu engellemez → UYARI.
    if (A.lock) { findings.push(msg); log('BULGU (ENGEL)', msg); }
    else log('uyarı (pusu, engellemez)', msg);
  }
}
if (errors.length) { findings.push(`çalışma zamanı hatası: ${String(errors[0]).slice(0, 200)}`); }
log(findings.length ? `${findings.length} bulgu` : 'temiz');
process.exit(findings.length ? 1 : 0);
