// Paket E QA:
// 1) Ana Menü (DEVAM ET, YENI OYUN, BOLUM SEC, HAYATTA KALMA, BOSS RUSH, KONTROLLER, SES) + Kayıt Uyumluluğu
// 2) Karakter Seçim Ekranı + 3 Oynanabilir Karakter (ROOK, KIRA air-dash/+%25 hız/+%15 kritik/-%20 can,
//    TITAN +%35 can/+%30 yakın hasar & itme/-%15 hız/geniş Ground Slam)
// 3) Sonsuz Hayatta Kalma Modu (çok katlı arena, 2 zıplama pedi, düşen sandıklar, her 3 dalgada 10 sn mola +
//    doğrudan Dükkan, her 5 dalgada rastgele Boss, survivalBestWave / survivalBestScore kaydı)
// 4) Boss Rush Modu (Demir Komutan -> Kalkanlı Şampiyon -> Siber İmparator -> Gölge Suikastçı -> Omega Çekirdek,
//    %40 can yenileme + cephane kutusu + 3 sn geri sayım, canlı Speedrun Kronometresi ve bossRushBestTime kaydı)

import { boot, run, tap, key, errors, store } from './harness.mjs';

const ROOT = process.argv[2];
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); process.exitCode = 1; } else console.log('ok  ', m); };
const TS = 16;

// ---------- 1) Eski kayıt geriye dönük uyumluluk testi ----------
store.set('fistofpixel.save.v1', JSON.stringify({
  version: 1,
  highScore: 4200,
  bestCombo: 14,
  settings: { crt: true, musicVolume: 0.6, sfxVolume: 0.8, muted: false, screenShake: true },
  unlocked: { village: { gold: 30, upgrades: { hp: 1, melee: 0, ranged: 0, crit: 0 }, ammo: { knife: 8 }, weaponIndex: 0, score: 0 } },
  progress: { level: 'castle', carry: { gold: 50, upgrades: { hp: 1, melee: 1, ranged: 0, crit: 0 }, ammo: { knife: 6 }, weaponIndex: 0, score: 1200 }, runStats: { levels: [] }, savedAt: 100 },
}));

const game = await boot(ROOT);
const { fmtChrono } = await import(new URL('file:///' + ROOT.replace(/\\/g, '/') + '/js/scenes/GameOverScene.js').href);
const top = () => game.scenes.top && game.scenes.top.name;
await run(30);
key('KeyS'); key('KeyS', 'keyup');
await run(25);

assert(game.save.highScore === 4200 && game.save.hasProgress && game.save.progress.level === 'castle',
  'legacy v1 save preserved without wiping progress');
assert(game.save.selectedCharacter === 'rook' && game.save.survivalBestWave === 0 &&
  game.save.survivalBestScore === 0 && game.save.bossRushBestTime === null,
  'Paket E save fields initialized cleanly on legacy save');

const menuIds = game.scenes.top.items.map((i) => i.id).join(',');
assert(menuIds === 'continue,play,modes,skills,achievements,settings',
  'MainMenu top level: DEVAM ET, OYNA, MODLAR, YETENEK AGACI, BASARIMLAR, AYARLAR (' + menuIds + ')');
const subIds = (k) => { game.scenes.top.openSub(k); const s = game.scenes.top.items.map((i) => i.id).join(','); game.scenes.top.closeSub(); return s; };
assert(subIds('play') === 'new,select,back' && subIds('modes') === 'survival,bossrush,versus,back' &&
  subIds('settings') === 'difficulty,sound,lang,controls,back', 'submenus hold the expected rows ending in GERI');

// ---------- 2) Karakter Seçim Ekranı + KIRA (Hızlı Suikastçı) ----------
game.scenes.top.closeSub && game.scenes.top.sub && game.scenes.top.closeSub();
game.scenes.top.openSub('play');
game.scenes.top.index = game.scenes.top.items.findIndex((i) => i.id === 'new');
await tap('Enter'); await run(20);
assert(top() === 'charselect', 'YENI OYUN opens CharacterSelect first');

// ROOK (0) -> KIRA (1) seç ve başlat
await tap('KeyD'); await run(5);
assert(game.scenes.top.index === 1, 'CharacterSelect cursor moves to KIRA');
await tap('Enter'); await run(45);
assert(top() === 'level' && game.save.selectedCharacter === 'kira', 'selected KIRA saved in SaveSystem & started campaign');

let L = game.scenes.top;
let p = L.player;
const stand = (tx, row) => { p.x = tx * TS + 8 - p.w / 2; p.y = row * TS - p.h - 0.5; p.vx = 0; p.vy = 0; };

assert(p.characterId === 'kira' && p.maxHp === 80, 'KIRA has -20% max HP (80)');
assert(Math.abs(p.critChance - 0.25) < 0.001, 'KIRA has +15% natural crit bonus (25% total base)');
assert(L.player.bank.get('kira_idle0') && L.player.bank.get('kira_airdash') && L.player.bank.get('kira_flip3'),
  'KIRA procedural sprites & flip/airdash frames built');

// KIRA hareket hızı (+%25 = 150 px/sn) ve W asla zıplatmaz kuralı
stand(3, 12); await run(3);
key('KeyW'); await run(15); key('KeyW', 'keyup');
assert(p.onGround === true, 'holding W still NEVER jumps on Kira');

key('KeyD'); await run(25);
const kiraRunVx = p.vx;
key('KeyD', 'keyup');
assert(kiraRunVx > 142, 'KIRA runs +25% faster (' + kiraRunVx.toFixed(1) + ' px/s vs Rook 120)');

// KIRA Air-Dash (havada ileri hızlı atılma)
stand(4, 12); await run(5);
p.facing = 1;
await tap('Space'); await run(8);
const xBeforeDash = p.x;
await tap('ShiftLeft');
assert(p.sm.is('airdash'), 'KIRA enters airdash state in midair');
await run(12);
assert(p.x - xBeforeDash > 36, 'KIRA air-dash bursts forward rapidly (' + (p.x - xBeforeDash).toFixed(1) + ' px)');

// ---------- 3) TITAN (Ağır Dövüşçü) + Geniş Ground Slam ----------
game.toMenu(); await run(45);
game.scenes.top.closeSub && game.scenes.top.sub && game.scenes.top.closeSub();
game.scenes.top.openSub('play');
game.scenes.top.index = game.scenes.top.items.findIndex((i) => i.id === 'new');
await tap('Enter'); await run(20);
await tap('KeyD'); await run(5); // Kira -> Titan
assert(game.scenes.top.index === 2, 'CharacterSelect cursor moves to TITAN');
await tap('Enter'); await run(45);

L = game.scenes.top; p = L.player;
assert(p.characterId === 'titan' && p.maxHp === 135 && game.save.selectedCharacter === 'titan',
  'TITAN has +35% max HP (135) & saved in SaveSystem');
assert(Math.abs(p.damageMult - 1.3) < 0.001 && Math.abs(p.knockMult - 1.3) < 0.001,
  'TITAN has +30% melee damage & +30% knockback');
assert(L.player.bank.get('titan_idle0') && L.player.bank.get('titan_flip4'), 'TITAN procedural sprites built');

stand(3, 12); await run(3);
key('KeyD'); await run(30);
const titanRunVx = p.vx;
key('KeyD', 'keyup');
assert(titanRunVx <= 103 && titanRunVx >= 95, 'TITAN has -15% movement speed (' + titanRunVx.toFixed(1) + ' px/s)');

// TITAN Geniş Ground Slam (112px genişlik: 48px uzaktaki düşmanı vurmalı; normal 56px slam yetişemezdi!)
p.invuln = 99;
stand(5, 12); await run(4);
const farEnemy = L.spawnEnemy('thug', 5 * TS + 8 + 48, 12 * TS, {});
farEnemy.cooldown = 99;
await run(26);
farEnemy.invuln = 0;
farEnemy.x = p.cx + 46 - farEnemy.w / 2; // merkezden ~46px uzakta (normal 28px yarıçapın dışında, Titan 56px yarıçapın içinde!)
const farHp0 = farEnemy.hp;
p.y = 8 * TS; p.vy = 0; p.onGround = false;
await run(2); // fall durumuna geçsin
key('KeyS'); await tap('KeyJ');
await run(25);
key('KeyS', 'keyup');
assert(farEnemy.hp < farHp0, 'TITAN wide Ground Slam shockwave hits distant enemy at +46px');

// ---------- 4) SONSUZ HAYATTA KALMA MODU (SurvivalMode) ----------
game.toMenu(); await run(45);
game.scenes.top.closeSub && game.scenes.top.sub && game.scenes.top.closeSub();
game.scenes.top.openSub('modes');
game.scenes.top.index = game.scenes.top.items.findIndex((i) => i.id === 'survival');
await tap('Enter'); await run(20);
assert(top() === 'charselect' && game.scenes.top.target === 'survival', 'HAYATTA KALMA opens CharacterSelect');
await tap('KeyD'); await run(4); // Titan -> Rook
await tap('Enter'); await run(50);
assert(top() === 'survival', 'SurvivalMode started');

let S = game.scenes.top;
p = S.player;
assert(S.level.pads.length === 2 && S.level.cols === 36, 'Survival arena has multi-tier layout + 2 jump pads');

// Dalga 1 doğmasını bekle ve temizle → Dalga 2 → Dalga 3 → 10 sn mola + doğrudan Dükkan!
await run(80);
assert(S.wave === 1 && S.remainingEnemies > 0, 'Survival Wave 1 active with enemies (' + S.remainingEnemies + ')');

// Düşen ikmal sandığı kontrolü
const cratesBefore = S.breakables.length;
S.crateTimer = 0.05;
await run(10);
assert(S.breakables.length === cratesBefore + 1 && !S.breakables[S.breakables.length - 1].onGround,
  'Supply crate spawns overhead and falls into arena');

// Dalga 1, 2 ve 3'ü hızlıca temizle → Dalga 3 sonunda 10 sn mola + ShopMenu doğrudan açılmalı!
const clearCurrentWave = async () => {
  for (let guard = 0; guard < 600; guard++) {
    p.invuln = 99; p.hp = p.maxHp;
    while (S.spawnQueue.length > 0) S._spawnNextFromQueue();
    for (const e of S.enemies) {
      if (e.alive) {
        e.invuln = 0;
        if (e.invulnerable) e.invulnerable = false;
        e.die(null);
      }
    }
    await run(2);
    if (S.waveState !== 'fighting' || top() === 'shop') break;
  }
};

await clearCurrentWave(); // Dalga 1 biter
await run(110);           // Dalga 2 başlar
assert(S.wave === 2, 'Survival advances to Wave 2');
await clearCurrentWave(); // Dalga 2 biter
await run(110);           // Dalga 3 başlar
assert(S.wave === 3, 'Survival advances to Wave 3');
await clearCurrentWave(); // Dalga 3 biter → Dükkan doğrudan açılmalı!
assert(top() === 'shop' && S.waveState === 'break' && Math.abs(S.stateTimer - 10) < 0.5,
  'Every 3rd wave triggers 10s break and opens ShopMenu directly');

// Dükkandan çık, molayı bitir → Dalga 4 → Dalga 5 (Rastgele Boss dalgası!)
await run(20); // ShopMenu açılış animasyonunu geç
await tap('KeyK'); await run(10);
assert(top() === 'survival', 'closed break shop back to survival');
S.stateTimer = 0.05;
await run(10);
assert(S.wave === 4, 'Wave 4 started after 10s break');
await clearCurrentWave();
await run(110);
assert(S.wave === 5, 'Wave 5 started');
await run(30);
assert(S.modeBoss && S.modeBoss.isBoss, 'Every 5th wave spawns a random Boss/Mini-Boss (' + S.modeBoss.type + ')');

// Survival ölüm → survivalBestWave & survivalBestScore kaydı
S.score = 7770;
p.invuln = 0;
p.takeDamage(9999, p.cx + 10);
await run(95);
assert(top() === 'gameover', 'Survival death opens GameOverScene');
assert(game.save.survivalBestWave === 5 && game.save.survivalBestScore === 7770,
  'SaveSystem recorded survivalBestWave=5 and survivalBestScore=7770');

// ---------- 5) BOSS RUSH MODU (BossRushMode) ----------
game.toMenu(); await run(45);
game.scenes.top.closeSub && game.scenes.top.sub && game.scenes.top.closeSub();
game.scenes.top.openSub('modes');
game.scenes.top.index = game.scenes.top.items.findIndex((i) => i.id === 'bossrush');
await tap('Enter'); await run(20);
assert(top() === 'charselect' && game.scenes.top.target === 'bossrush', 'BOSS RUSH opens CharacterSelect');
await tap('Enter'); await run(50);
assert(top() === 'bossrush', 'BossRushMode started');

const BR = game.scenes.top;
p = BR.player;
await run(90); // İlk boss doğsun

const expectedOrder = ['boss', 'champion', 'emperor', 'shadow', 'omega'];
for (let idx = 0; idx < expectedOrder.length; idx++) {
  const b = BR.modeBoss;
  assert(b && b.type === expectedOrder[idx], `Boss Rush stage ${idx + 1}/5 is ${expectedOrder[idx]}`);

  if (idx === 0) {
    // Kronometre çalışıyor mu ve Esc duraklatmada donuyor mu?
    const t0 = BR.rushTime;
    await run(20);
    assert(BR.rushTime > t0, 'Speedrun chronometer ticks live (' + fmtChrono(BR.rushTime) + ')');
    const tPaused = BR.rushTime;
    await tap('Escape'); await run(30);
    assert(top() === 'pause' && BR.rushTime === tPaused, 'Speedrun chronometer freezes during Esc pause');
    await tap('Escape'); await run(5);
  }

  // Oyuncunun canını %30'a düşür ki boss ölünce +%40 yenilemeyi doğrulayalım
  p.hp = Math.round(p.maxHp * 0.3);
  const hpBeforeKill = p.hp;
  const pickupsBefore = BR.pickups.count;

  // Boss'u yen (ölüm sekansı olan boss'lar için bossDeath süresini de ilerlet)
  while (b.alive) {
    p.invuln = 99;
    if (b.canBeHit()) b.receiveHit({ damage: 150, knockX: 0, knockY: 0, stun: 0, dir: 1, def: {} });
    else await run(1);
  }
  // Emperor / Omega gibi bossDeath sekansı olanlar için boss:defeated olayına kadar ilerlet
  for (let w = 0; w < 260 && BR.modeBoss === b; w++) {
    p.invuln = 99;
    await run(1);
  }

  if (idx < 4) {
    const expectedHeal = Math.round(p.maxHp * 0.4);
    assert(p.hp === Math.min(p.maxHp, hpBeforeKill + expectedHeal),
      `After boss ${idx + 1}: healed +40% max HP (${hpBeforeKill} -> ${p.hp})`);
    assert(BR.pickups.count > pickupsBefore, `After boss ${idx + 1}: ammo pickups dropped`);
    assert(BR.rushState === 'countdown' && Math.abs(BR.countdown - 3.0) < 0.25,
      `After boss ${idx + 1}: 3-second countdown started (${BR.countdown.toFixed(2)}s)`);
    // 3 saniyelik geri sayımı ilerlet → sıradaki boss sahneye inmeli
    await run(195);
  }
}

// 5. Boss (Omega Çekirdek) yenildi → Kronometre durmalı, bossRushBestTime kaydedilmeli ve Zafer ekranı açılmalı!
const frozenRushTime = BR.rushTime;
await run(160);
assert(BR.rushTime === frozenRushTime, 'Speedrun chronometer froze immediately upon final boss defeat');
assert(top() === 'complete' && game.scenes.top.victory === true && game.scenes.top.title === 'BOSS RUSH ZAFERI!',
  'Boss Rush Victory screen opened after defeating all 5 bosses');
assert(game.save.bossRushBestTime !== null && Math.abs(game.save.bossRushBestTime - frozenRushTime) < 0.01,
  'SaveSystem recorded bossRushBestTime (' + fmtChrono(game.save.bossRushBestTime) + ')');

console.log('errors', errors.length, errors.slice(0, 3));
assert(errors.length === 0, 'zero runtime errors across Paket E');
process.exit();
