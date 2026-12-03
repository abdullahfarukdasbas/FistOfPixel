// Yetenek Ağacı QA:
// 1) Kayıt: eski kayıtta varsayılan yetenek kaydı, bozuk yetenek verisinin ağaç sırasıyla temizlenmesi, kalıcılık
// 2) XP / seviye / Yetenek Puanı (YP), düşman ve bölüm XP'si, seviye atlama bildirimi
// 3) Yetenek Ağacı ekranı: Ana Menü + Duraklatma girişi, YP yetersiz / önkoşul reddi, açma, sıfırlama
// 4) Özel vuruşlar: Hücum Yumruğu (yerde SHIFT), Süpürme Tekmesi (S+J), Kombo Finali (J-J-J-J, 3 karakter)
// 5) ULTI: Öfke barı, Piksel Fırtınası (Rook), Gölge Dansı (Kira), Deprem (Titan), ULTI sırasında hasar almama
// 6) Pasifler: Demir Yumruk, Savaş Ruhu, Çelik Deri, Üçlü Zıplama, Keskin Atılma, Süper Zırh, Öfke Ustası

import { boot, run, tap, key, errors, store } from './harness.mjs';

const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;

store.set('fistofpixel.save.v1', JSON.stringify({
  version: 1, highScore: 100, bestCombo: 3,
  settings: { crt: true, musicVolume: 0.6, sfxVolume: 0.8, muted: false, screenShake: true },
  unlocked: {}, progress: null,
}));

const game = await boot(ROOT);
const modUrl = (p) => new URL('file:///' + ROOT.replace(/\\/g, '/') + p).href;
const { validate } = await import(modUrl('/js/save/SaveSystem.js'));
const { CONFIG } = await import(modUrl('/js/config.js'));
const SK = CONFIG.SKILLS;
const save = game.save;
const top = () => game.scenes.top && game.scenes.top.name;
await run(30);

// ---------- 1) Kayıt ----------
assert(['rook', 'kira', 'titan'].every((c) => save.skillState(c).level === 1 && save.skillPoints(c) === 0 && save.skillNodes(c).length === 0),
  'legacy save gets default skill state (level 1, 0 YP, no nodes) for all 3 characters');
const dirty = validate({
  version: 1,
  skills: {
    rook: { xp: 5, level: 4, nodes: ['sweep', 'dashPunch', 'finisher', 'bogus', 'power'] }, // 3 YP: dashPunch(1)+sweep(2)
    kira: { xp: -9, level: 999, nodes: ['ultimate', 'rageMaster'] },                      // rageMaster önkoşulsuz
    titan: 'garbage',
  },
});
assert(dirty.skills.rook.level === 4 && dirty.skills.rook.nodes.join() === 'dashPunch,sweep',
  'dirty skills: unknown / over-budget nodes dropped in tree order (' + dirty.skills.rook.nodes.join() + ')');
assert(dirty.skills.kira.level === SK.MAX_LEVEL && dirty.skills.kira.xp === 0 && dirty.skills.kira.nodes.join() === 'ultimate',
  'dirty skills: level clamped to max, node without prerequisite dropped');
assert(dirty.skills.titan.level === 1 && dirty.skills.titan.nodes.length === 0, 'dirty skills: garbage character entry reset');

// ---------- 2) XP / seviye ----------
assert(save.addXp('rook', 119) === 0 && save.skillState('rook').xp === 119, 'XP accumulates below threshold (119/120)');
assert(save.addXp('rook', 1) === 1 && save.skillState('rook').level === 2 && save.skillPoints('rook') === 1,
  'reaching 120 XP -> level 2, +1 YP');

// ---------- 3) Yetenek Ağacı ekranı (Ana Menü) ----------
const menu = game.scenes.top;
const skillsIdx = menu.items.findIndex((i) => i.id === 'skills');
assert(skillsIdx >= 0 && menu._label(menu.items[skillsIdx]).includes('1 YP'), 'MainMenu shows YETENEK AGACI with available YP');
menu.index = skillsIdx;
await tap('Enter'); await run(15);
assert(top() === 'skilltree' && game.scenes.top.charId === 'rook', 'YETENEK AGACI opens skill tree for selected character');
const ST = game.scenes.top;

await tap('KeyS'); await run(2); // Süpürme (2 YP) — 1 YP var
await tap('Enter'); await run(2);
assert(!save.skillNodes('rook').includes('sweep') && ST.msg && ST.msg.text.includes('ONCE'), 'tier-2 node refused before prerequisite');
await tap('KeyW'); await run(2);
await tap('Enter'); await run(2);
assert(save.skillNodes('rook').join() === 'dashPunch' && save.skillPoints('rook') === 0, 'unlocked HUCUM YUMRUGU with Enter (1 YP spent)');
await tap('KeyS'); await run(2);
await tap('Enter'); await run(2);
assert(!save.skillNodes('rook').includes('sweep') && ST.msg.text.includes('YETERSIZ'), 'tier-2 node refused with insufficient YP');
await tap('KeyL'); await run(2);
assert(ST.charId === 'kira', 'L switches the tree to KIRA');
await tap('KeyL'); await tap('KeyL'); await run(2);
assert(ST.charId === 'rook', 'L cycles back to ROOK');

// Tüm ağacı aç: maks seviye (18 YP)
save.addXp('rook', 1e6);
assert(save.skillState('rook').level === SK.MAX_LEVEL && save.skillPoints('rook') === 17, 'max level 19 -> 18 YP total (17 left)');
for (const id of ['sweep', 'finisher', 'power', 'vamp', 'ironSkin', 'ultimate', 'tripleJump', 'rageMaster']) save.unlockSkill('rook', id);
assert(save.skillNodes('rook').length === 9 && save.skillPoints('rook') === 0, 'all 9 ROOK nodes unlocked, 0 YP left');
await tap('Escape'); await run(10);
assert(top() === 'menu', 'Esc returns to main menu');

// ---------- 4) ROOK oyunda ----------
game.startAtLevel('village'); await run(45);
let L = game.scenes.top;
let p = L.player;
const stand = (tx, row = 12) => { p.x = tx * TS + 8 - p.w / 2; p.y = row * TS - p.h - 0.5; p.vx = 0; p.vy = 0; };
const spawn = (type, x) => { const e = L.spawnEnemy(type, x, 12 * TS, {}); e.cooldown = 99; return e; };
const readyEnemies = async (...es) => { await run(30); for (const e of es) { e.invuln = 0; e.cooldown = 99; } };

assert(p.characterId === 'rook' && p.hasSkill('dashPunch') && p.hasSkill('ultimate'), 'level player loads unlocked skills from save');
assert(Math.abs(p.damageMult - SK.POWER_MULT) < 1e-6, 'DEMIR YUMRUK: +15% melee damage (' + p.damageMult.toFixed(2) + ')');

// Hücum Yumruğu
stand(4); await run(4);
p.facing = 1;
let e1 = spawn('thug', 4 * TS + 8 + 60);
await readyEnemies(e1);
stand(4); p.facing = 1; await run(2);
const x0 = p.x;
const hp0 = e1.hp;
await tap('ShiftLeft');
assert(p.sm.is('dashpunch'), 'ground SHIFT triggers HUCUM YUMRUGU');
await run(20);
assert(p.x - x0 > 30, 'dash punch lunges forward (' + (p.x - x0).toFixed(1) + ' px)');
assert(e1.hp < hp0, 'dash punch damages enemy (' + hp0 + ' -> ' + e1.hp + ')');
await run(4);
await tap('ShiftLeft');
assert(!p.sm.is('dashpunch') || p.dashCd > 0, 'dash punch respects cooldown');
e1.die(null);
await run(30);

// Süpürme Tekmesi (iki yana)
p.invuln = 99;
stand(6); await run(4);
const eL = spawn('thug', 6 * TS + 8 - 16);
const eR = spawn('thug', 6 * TS + 8 + 16);
await readyEnemies(eL, eR);
stand(6); await run(2);
const hpL = eL.hp;
const hpR = eR.hp;
key('KeyS'); await run(4);
await tap('KeyJ'); await run(2);
assert(p.sm.is('attack') && p.attack && p.attack.def.name === 'sweep', 'S + J triggers SUPURME TEKMESI');
assert(p.crouching, 'sweep keeps the low (crouched) hurtbox');
await run(14);
key('KeyS', 'keyup');
assert(eL.hp < hpL && eR.hp < hpR, 'sweep hits enemies on both sides');
assert(eL.sm.is('air', 'down') || !eL.onGround, 'sweep launches enemies');
eL.die(null); eR.die(null);
await run(40);

// Kombo Finali: J-J-J-J → Ejderha Yumruğu
const seen = [];
const onAtk = (e) => seen.push(e.name);
game.bus.on('player:attack', onAtk, 'test10');
stand(8); await run(10);
for (let i = 0; i < 4; i++) {
  await tap('KeyJ', 2);
  await run(i < 2 ? 9 : 16);
}
await run(30);
game.bus.offContext && game.bus.offContext('test10');
assert(seen.join() === 'jab,cross,kick,finisher', 'J-J-J-J chains into KOMBO FINALI (' + seen.join() + ')');

// Üçlü Zıplama
stand(10); await run(6);
assert(p.airJumps === 2, 'UCLU ZIPLAMA: 2 air jumps available');
await tap('Space'); await run(8);
await tap('Space'); await run(12);
await tap('Space'); await run(4);
assert(p.airJumps === 0 && p.sm.is('doublejump'), 'third jump in the air performed');
await run(60);

// Öfke barı + ULTI (Piksel Fırtınası)
stand(4); p.invuln = 0; await run(6);
p.rage = 10;
await tap('KeyE'); await run(2);
assert(!p.sm.is('ultimate') && L.toast && L.toast.text.includes('OFKE'), 'ULTI refused while rage bar not full');
const r0 = p.rage;
p.addRage(10);
assert(Math.abs(p.rage - (r0 + 10 * SK.RAGE_MASTER_GAIN)) < 1e-6, 'OFKE USTASI: rage gain x1.5');
const t1 = spawn('thug', 4 * TS + 8 + 22);
const t2 = spawn('thug', 4 * TS + 8 + 34);
await readyEnemies(t1, t2);
stand(4); p.facing = 1; p.invuln = 0; await run(2);
p.rage = SK.RAGE_MAX;
const hpT1 = t1.hp;
await tap('KeyE');
assert(p.sm.is('ultimate') && p.ultiActive && p.rage === 0, 'full rage + E triggers ULTI (PIKSEL FIRTINASI)');
assert(p.takeDamage(30, p.cx + 10) === false && !p.canBeHit(), 'player cannot be damaged during ULTI');
await run(80);
assert(!p.sm.is('ultimate') && !p.ultiActive, 'ULTI ends and control returns');
assert(t1.hp < hpT1 - 30 || !t1.alive, 'ULTI flurry + final dealt heavy damage (' + hpT1 + ' -> ' + t1.hp + ')');

// Savaş Ruhu + Çelik Deri + XP (maks seviyede XP birikmez)
for (const e of [t1, t2]) if (e.alive) e.die(null);
await run(40);
const vt = spawn('thug', 2 * TS);
await readyEnemies(vt);
p.invuln = 0;
p.hp = 50;
vt.die(null); // enemy:dead eşzamanlı yayılır → can anında artar
assert(p.hp === 50 + SK.VAMP_HEAL, 'SAVAS RUHU heals +' + SK.VAMP_HEAL + ' on enemy kill (50 -> ' + p.hp + ')');
await run(40);
p.invuln = 0;
const hpI = p.hp;
p.takeDamage(20, p.cx + 10);
assert(hpI - p.hp === Math.round(20 * SK.IRON_SKIN), 'CELIK DERI: 20 damage reduced to ' + (hpI - p.hp));
assert(p.rage > 0, 'taking damage fills the rage bar');
await run(80);

// HUD öfke barı çizimi hata vermez
assert(L.hud && typeof L.hud._rageBar === 'function', 'HUD rage bar present');

// ---------- 5) KIRA: Gölge Dansı + Keskin Atılma ----------
save.setCharacter('kira');
save.addXp('kira', 1e6);
for (const id of ['ultimate', 'dashStrike']) save.unlockSkill('kira', id);
game.startAtLevel('village'); await run(45);
L = game.scenes.top; p = L.player;
assert(p.characterId === 'kira' && p.hasSkill('dashStrike') && !p.hasSkill('dashPunch'), 'KIRA loads her own skill set');
const k1 = spawn('thug', 6 * TS - 60);
const k2 = spawn('thug', 6 * TS + 70);
const k3 = spawn('gunner', 6 * TS + 120);
await readyEnemies(k1, k2, k3);
stand(6); p.facing = 1; p.invuln = 0; await run(2);
const kh = [k1.hp, k2.hp, k3.hp];
p.rage = SK.RAGE_MAX;
await tap('KeyI');
assert(p.sm.is('ultimate') && p.ultiTargets.length === SK.SHADOW_STRIKES, 'KIRA ULTI (GOLGE DANSI) picks 5 strikes from nearby enemies');
await run(20);
assert(p.ultiHidden, 'Kira vanishes into shadow during the dance');
await run(60);
assert([k1, k2, k3].every((e, i) => !e.alive || e.hp < kh[i]), 'GOLGE DANSI hits every nearby enemy');
assert(!p.sm.is('ultimate') && !p.ultiHidden, 'GOLGE DANSI ends, Kira visible again');
for (const e of [k1, k2, k3]) if (e.alive) e.die(null);
await run(40);

// Keskin Atılma
const kd = spawn('thug', 9 * TS + 60);
await readyEnemies(kd);
stand(9); p.facing = 1; p.invuln = 99; await run(2);
const kdHp = kd.hp;
await tap('Space'); await run(6);
p.y = kd.y - 8; p.vy = 0; p.onGround = false;
await tap('ShiftLeft', 1);
assert(p.sm.is('airdash') && p.attack && p.attack.def.name === 'dashstrike', 'Kira air-dash carries KESKIN ATILMA hitbox');
await run(14);
assert(kd.hp < kdHp, 'KESKIN ATILMA: air-dash damages enemy in its path (' + kdHp + ' -> ' + kd.hp + ')');
kd.die(null);
await run(40);

// ---------- 6) TITAN: XP, seviye atlama, Deprem, Dev Çekiç, Süper Zırh, Duraklatma girişi ----------
save.setCharacter('titan');
game.startAtLevel('village'); await run(45);
L = game.scenes.top; p = L.player;
const levelups = [];
game.bus.on('skill:levelup', (e) => levelups.push(e), 'test10b');
const xpThug = spawn('thug', 5 * TS);
await readyEnemies(xpThug);
xpThug.die(null);
await run(2);
assert(save.skillState('titan').xp === CONFIG.SCORE.ENEMY.thug / SK.KILL_XP_DIV, 'killing a thug gives 10 XP to the active character');
for (let i = 0; i < 12; i++) {
  const e = spawn('thug', 5 * TS + i * 3);
  await run(1);
  e.die(null);
}
await run(4);
assert(save.skillState('titan').level === 2 && levelups.length === 1, 'TITAN levels up from kills (skill:levelup emitted)');
assert(L.banner && L.banner.text.includes('YETENEK PUANI') || (L.toast && L.toast.text.includes('YETENEK PUANI')), 'level-up announced in HUD');
game.bus.offContext && game.bus.offContext('test10b');
await run(40);

// Duraklatma → Yetenek Ağacı → Demir Yumruk aç → oyuna dönünce anında aktif
save.addXp('titan', 1e6);
p.invuln = 99;
await tap('Escape'); await run(4);
assert(top() === 'pause', 'pause opened');
await tap('KeyS'); await run(2);
await tap('Enter'); await run(15);
assert(top() === 'skilltree' && game.scenes.top.charId === 'titan', 'pause menu opens skill tree for the active character');
await tap('KeyD'); await run(2); // GUC dalı
await tap('Enter'); await run(2);
assert(save.skillNodes('titan').includes('power'), 'unlocked DEMIR YUMRUK from pause');
await tap('Escape'); await run(6);
await tap('Escape'); await run(6);
assert(top() === 'level' && p.hasSkill('power'), 'returning from pause applies new skill immediately');
for (const id of ['dashPunch', 'sweep', 'finisher', 'ultimate', 'superArmor']) save.unlockSkill('titan', id);
await tap('Escape'); await run(4); await tap('Escape'); await run(6);
assert(p.hasSkill('superArmor') && p.hasSkill('finisher'), 'TITAN skills refreshed after pause');

// Deprem: 150 px uzaktaki düşman da sarsıntıdan etkilenir
const q1 = spawn('thug', 8 * TS + 150);
const q2 = spawn('thug', 8 * TS - 150);
await readyEnemies(q1, q2);
stand(8); p.invuln = 0; await run(2);
const qh = [q1.hp, q2.hp];
p.rage = SK.RAGE_MAX;
await tap('KeyE');
assert(p.sm.is('ultimate'), 'TITAN ULTI (DEPREM) started');
await run(60);
assert(q1.hp < qh[0] && q2.hp < qh[1], 'DEPREM hits enemies 150 px away on both sides');
for (const e of [q1, q2]) if (e.alive) e.die(null);
await run(40);

// Süper Zırh: saldırı sırasında vurulunca sendelemez
stand(8); p.invuln = 0; await run(4);
await tap('KeyJ', 1);
assert(p.sm.is('attack'), 'titan attacking');
const hpA = p.hp;
p.takeDamage(10, p.cx + 10);
assert(p.hp < hpA && p.sm.is('attack'), 'SUPER ZIRH: damaged but attack not interrupted');
await run(60);

// Dev Çekiç: kombo finali iki yana şok dalgası
const hw = spawn('thug', 10 * TS + 8 - 40);
await readyEnemies(hw);
stand(10); p.facing = 1; p.invuln = 99; await run(10);
const hwHp = hw.hp;
const seen2 = [];
game.bus.on('player:attack', (e) => seen2.push(e.name), 'test10c');
for (let i = 0; i < 4; i++) {
  await tap('KeyJ', 2);
  await run(i < 2 ? 11 : 20);
}
await run(30);
game.bus.offContext && game.bus.offContext('test10c');
assert(seen2.includes('finisher') && hw.hp < hwHp, 'DEV CEKIC shockwave hits enemy behind Titan (' + seen2.join() + ')');

// ---------- 7) Sıfırlama + kalıcılık ----------
await tap('Escape'); await run(4);
await tap('KeyS'); await run(2);
await tap('Enter'); await run(15);
const before = save.skillPoints('titan');
await tap('KeyR'); await run(2);
assert(game.scenes.top.confirmReset, 'R asks for reset confirmation');
await tap('Enter'); await run(2);
assert(save.skillNodes('titan').length === 0 && save.skillPoints('titan') > before && save.skillState('titan').level === SK.MAX_LEVEL,
  'reset refunds all YP and keeps level');
const persisted = validate(JSON.parse(store.get('fistofpixel.save.v1')));
assert(persisted.skills.rook.nodes.length === 9 && persisted.skills.kira.nodes.join() === 'ultimate,dashStrike' && persisted.skills.titan.nodes.length === 0,
  'skill tree persisted to localStorage');

console.log('errors', errors.length, errors.slice(0, 3));
assert(errors.length === 0, 'zero runtime errors across skill tree');
process.exit();
