// Prosedürel 16-bit ses efektleri — EventBus olaylarına bağlıdır.
// Oyun kodu ses çağırmaz; yalnızca olay yayar (ör. 'player:jump'), burada dinlenir.
// Dinleyiciler SFX örneği bağlamıyla kaydedilir: sahne geçişlerinde (offContext)
// silinmez ve tekrar kaydedilmez → aynı ses iki kez çalınmaz.
// Uzak konumlu olaylar (ezici vb.) `listener` fonksiyonuyla mesafeye göre kısılır.

import { bus } from '../core/EventBus.js';

// Aynı efektin bu süreden (sn) sık çalınmasını engelle (üst üste binme / kulak yorgunluğu)
const MIN_GAP = {
  coin: 0.035, step: 0.08, hit: 0.03, block: 0.05, wood: 0.05, enemyShoot: 0.06,
  jet: 0.12, cursor: 0.03, land: 0.08, death: 0.04, combo: 0.05, bounce: 0.06, telegraph: 0.1,
  blip: 0.05, zzt: 0.07, steam: 0.12,
};
const HEAR_RANGE = 300;

export class SFX {
  /** @param {import('./AudioEngine.js').AudioEngine} engine */
  constructor(engine) {
    this.engine = engine;
    this._last = new Map();
    /** @type {null | (() => {x:number, y:number})} */
    this.listener = null;
    this._bind();
  }

  // ---------------- Yardımcılar ----------------

  get _ok() {
    return this.engine.ready;
  }

  _gate(key) {
    const gap = MIN_GAP[key];
    if (!gap) return true;
    const now = this.engine.now;
    const last = this._last.get(key) ?? -1;
    if (now - last < gap) return false;
    this._last.set(key, now);
    return true;
  }

  /** Mesafeye göre ses çarpanı (0 = duyulmaz). */
  _att(x) {
    if (!this.listener || x === undefined) return 1;
    const l = this.listener();
    if (!l) return 1;
    const d = Math.abs(x - l.x);
    if (d > HEAR_RANGE) return 0;
    return 1 - (d / HEAR_RANGE) * 0.75;
  }

  _t(o) {
    this.engine.synth.tone(this.engine.sfx, o);
  }

  _n(o) {
    this.engine.synth.noise(this.engine.sfx, o);
  }

  /** Adı verilen efekti çalar (olay dışı doğrudan kullanım, ör. menüler). */
  play(name, arg) {
    if (!this._ok) return;
    const fn = this[`s_${name}`];
    if (fn) fn.call(this, arg || {});
  }

  _bind() {
    const on = (ev, fn) => bus.on(ev, (e) => { if (this._ok) fn.call(this, e || {}); }, this);

    // Oyuncu hareketleri
    on('player:jump', (e) => (e.double ? this.s_doubleJump() : this.s_jump()));
    on('player:airdash', () => this.s_teleport());
    on('player:land', (e) => { if (e.vy > 330 && this._gate('land')) this.s_land(); });
    on('player:attack', (e) => this.s_swing(e));
    // Yetenek Ağacı
    on('player:ultimate', () => this.s_ultimate());
    on('player:shadowStrike', () => this.s_teleport());
    on('player:ultiFinal', () => this.s_slam());
    on('player:quake', () => { this.s_slam(); this.s_explosion({ big: true }); });
    on('player:rageFull', () => this.s_rageFull());
    on('skill:levelup', () => this.s_levelUp());
    on('skill:unlock', () => this.s_buy());
    on('skill:deny', () => this.s_deny());
    // Hikaye ara sahneleri: daktilo sesi (konuşana göre perde)
    on('story:blip', (e) => { if (this._gate('blip')) this.s_blip(e); });
    on('player:slamStart', () => this.s_slamStart());
    on('player:slam', () => this.s_slam());
    on('player:shoot', (e) => this.s_shoot(e));
    on('player:hurt', (e) => this.s_hurt(e));
    on('player:dead', () => this.s_playerDead());
    on('player:crushed', () => this.s_crush());
    on('weapon:swap', () => this.s_swap());
    on('weapon:empty', () => this.s_empty());

    // Dövüş
    on('combat:hit', (e) => this.s_hit(e));
    on('combat:block', () => { if (this._gate('block')) this.s_block(); });
    on('enemy:guardbreak', () => this.s_guardBreak());
    on('enemy:dead', (e) => { if (e.type !== 'boss' && e.type !== 'emperor' && this._gate('death')) this.s_enemyDeath(); });
    on('enemy:shoot', (e) => { if (this._gate('enemyShoot')) this.s_enemyShoot(e); });
    on('enemy:bonk', () => this.s_bonk());
    // Düşman çeşitliliği: kalkan şok dalgası, patlayan düşman, kanca
    on('enemy:shockwave', (e) => this.s_shockwave(e));
    on('enemy:blastTick', (e) => { if (this._gate('tick')) this.s_bombTick(e); });
    on('enemy:blast', () => this.s_explosion({ big: true }));
    on('enemy:hookThrow', (e) => this.s_hookThrow(e));
    on('enemy:heal', (e) => this.s_heal(e));
    on('enemy:hookGrab', () => this.s_hookGrab());
    on('player:stun', () => this.s_stun());
    on('enemy:telegraph', (e) => { if (this._gate('telegraph')) this.s_telegraph(e); });
    on('combo:hit', (e) => { if (e.count > 0 && e.count % 5 === 0 && this._gate('combo')) this.s_comboTier(e); });
    // Yakın dövüş silahları ve etkileşimli ortam öğeleri
    on('melee:pickup', () => this.s_meleePickup());
    on('melee:break', () => this.s_meleeBreak());
    on('barrel:pick', () => this.s_barrelPick());
    on('barrel:throw', () => this.s_barrelThrow());
    on('barrel:break', () => this.s_crateBreak());
    on('barrel:hit', () => { if (this._gate('wood')) this.s_woodKnock(); });
    on('barrel:blast', () => { this.s_explosion({ big: true }); this.s_slam(); });
    on('chandelier:warn', (e) => this.s_chandWarn(e));
    on('chandelier:fall', (e) => this.s_chandFall(e));
    on('chandelier:land', (e) => this.s_chandLand(e));
    on('puddle:spark', (e) => { if (this._gate('zzt')) this.s_elecSpark(e); });
    on('puddle:warn', (e) => this.s_elecWarn(e));
    on('puddle:zap', (e) => this.s_elecZap(e));
    on('puddle:switch', (e) => this.s_switchClick(e));

    // Objeler / loot
    on('breakable:break', () => this.s_crateBreak());
    on('breakable:hit', () => { if (this._gate('wood')) this.s_woodKnock(); });
    on('wall:hit', () => { if (this._gate('wood')) this.s_stoneKnock(); });
    on('wall:break', () => this.s_wallBreak());
    on('pickup:collect', (e) => this.s_pickup(e));
    on('pickup:bounce', () => { if (this._gate('bounce')) this.s_bounce(); });
    on('secret:found', () => this.s_secret());
    on('achievement:unlock', () => this.s_achievement());

    // Paket A tehlikeleri
    on('player:acid', () => this.s_acid());
    on('bridge:shake', (e) => this.s_creak(e));
    on('bridge:fall', (e) => this.s_bridgeFall(e));
    on('beam:warn', () => this.s_trainHorn());
    on('beam:pass', () => this.s_beamWhoosh());
    on('player:beam', () => this.s_block());

    // Paket B tehlikeleri
    on('laser:warn', (e) => this.s_laserWarn(e));
    on('laser:fire', (e) => this.s_laserFire(e));
    on('player:laser', () => this.s_hurtZap());
    on('pad:bounce', () => this.s_padBoing());
    on('wind:gust', (e) => this.s_wind(e));

    // Paket C: plazma, bomba, dron, batan kum, buz sarkıtı, gölge suikastçı
    on('plasma:explode', () => this.s_plasmaBoom());
    on('bomb:throw', () => this.s_swing({ name: 'jab' }));
    on('bomb:tick', (e) => { if (this._gate('tick')) this.s_bombTick(e); });
    on('bomb:explode', () => this.s_explosion({ big: false }));
    on('drone:crash', () => this.s_explosion({ big: false }));
    on('player:quicksand', () => this.s_acid());
    on('player:quicksandJump', () => this.s_jump());
    on('icicle:shake', (e) => this.s_icicleCrack(e));
    on('icicle:shatter', (e) => this.s_icicleShatter(e));
    on('player:icicle', () => this.s_hurt());
    on('shadow:dash', () => this.s_saber());
    on('shadow:fan', () => this.s_shoot({ weapon: 'shuriken' }));
    on('shadow:clone', () => this.s_teleport());
    on('shadow:dive', () => this.s_slam());

    // Paket D: alev borusu, asit damlası, kapsül kırılması ve Omega Çekirdek
    on('flame:warn', (e) => { if (this._gate('flameW')) this.s_flameWarn(e); });
    on('flame:fire', (e) => { if (this._gate('flameF')) this.s_flameFire(e); });
    on('player:flame', () => this.s_hurt());
    on('acidDrop:splash', (e) => { if (this._gate('drop')) this.s_acidSplash(e); });
    on('pod:shatter', () => this.s_icicleShatter({ x: this.listener ? this.listener().x : 0 }));
    on('omega:laser', () => this.s_bossLaser());
    on('omega:burst', () => this.s_orbCast());
    on('omega:lowgrav', () => this.s_teleCharge());
    on('omega:finalBlow', () => this.s_explosion({ big: true }));

    // Siber İmparator
    on('emperor:slash', () => this.s_saber());
    on('emperor:teleWarn', () => this.s_teleCharge());
    on('emperor:teleport', () => this.s_teleport());
    on('emperor:laser', () => this.s_bossLaser());
    on('emperor:orb', () => this.s_orbCast());
    on('emperor:column', (e) => { if (this._gate('jet')) this.s_column(e); });
    on('emperor:dash', () => this.s_charge());
    on('boss:phase3', () => this.s_overload());
    on('emperor:finalBlow', () => this.s_explosion({ big: true }));

    // Tuzaklar
    on('crusher:slam', (e) => this.s_crusher(e));
    on('crusher:warn', (e) => this.s_crusherWarn(e));

    // Boss
    on('boss:intro', () => this.s_bossWarning());
    on('boss:punch', () => this.s_bossPunch());
    on('boss:rockets', () => this.s_rocketLaunch());
    on('boss:rocketHit', () => this.s_explosion({ big: false }));
    on('boss:dashWind', () => this.s_charge());
    on('boss:jet', () => { if (this._gate('jet')) this.s_jet(); });
    on('boss:slam', () => this.s_slam());
    on('boss:summon', () => this.s_summon());
    on('boss:phase2start', () => this.s_roar());
    on('boss:explosion', (e) => this.s_explosion(e));
    on('boss:defeated', () => this.s_explosion({ big: true }));

    // Mini ara bosslar (Kar Arabalı Komutan / Vinç Operatörü Robot / Ustabaşı) + boss sonrası diyalog
    on('miniboss:intro', () => this.s_bossWarning());
    on('miniboss:phase2', () => this.s_roar());
    on('miniboss:defeated', () => this.s_explosion({ big: true }));
    on('miniboss:cartBreak', () => this.s_crateBreak());
    on('miniboss:impact', (e) => this.s_miniImpact(e));
    on('miniboss:throw', (e) => this.s_snowThrow(e));
    on('miniboss:ice', (e) => this.s_icicleCrack(e));
    on('miniboss:magnet', (e) => this.s_magnet(e));
    on('miniboss:zap', (e) => this.s_elecZap(e));
    on('miniboss:overheat', () => this.s_steamHiss());
    on('miniboss:steam', () => { if (this._gate('steam')) this.s_steamPuff(); });
    on('dialogue:open', () => this.s_confirm());

    // Arena / akış
    on('arena:start', (e) => { if (!e.arena || !e.arena.isBoss) this.s_alarm(); });
    on('arena:clear', () => this.s_clear());
    on('level:exit', () => this.s_door());
    on('door:close', () => this.s_door());     // F5: çıkışta kapı arkadan kapanır
    on('level:complete', () => this.s_levelJingle());
    on('game:victory', () => this.s_victory());
    on('game:over', () => this.s_gameOver());

    // Dükkan / arayüz
    on('shop:buy', () => this.s_buy());
    on('shop:deny', () => this.s_deny());
    on('shop:open', () => this.s_confirm());
    // F4: geri sayım tık sesi + süre doldu
    on('timer:tick', (e) => this._t({ wave: 'square', freq: e.left <= 3 ? 1480 : 990, attack: 0.001, decay: 0.05, sustain: 0.1, release: 0.03, vol: 0.07 }));
    on('timer:expired', () => this._t({ wave: 'sawtooth', freq: 330, freqEnd: 90, sweep: 0.5, attack: 0.002, decay: 0.4, sustain: 0.2, release: 0.2, vol: 0.12 }));
    on('ui:move', () => { if (this._gate('cursor')) this.s_cursor(); });
    on('ui:confirm', () => this.s_confirm());
    on('ui:back', () => this.s_back());
  }

  // ---------------- Efektler ----------------

  s_jump() {
    this._t({ wave: 'square', freq: 260, freqEnd: 620, sweep: 0.1, attack: 0.002, decay: 0.06, sustain: 0.4, release: 0.05, vol: 0.12 });
  }

  s_doubleJump() {
    this._t({ wave: 'pulse25', freq: 420, freqEnd: 980, sweep: 0.12, attack: 0.002, decay: 0.08, sustain: 0.4, release: 0.06, vol: 0.11 });
    this._t({ wave: 'pulse12', freq: 840, freqEnd: 1600, sweep: 0.1, when: this.engine.now + 0.05, attack: 0.002, decay: 0.05, sustain: 0.3, release: 0.05, vol: 0.05 });
  }

  s_land() {
    this._n({ filter: 'lowpass', cutoff: 500, cutoffEnd: 120, attack: 0.001, decay: 0.06, sustain: 0.1, release: 0.04, vol: 0.18 });
  }

  /** Saldırı savuruşu (vuruş sesinden ayrı, hafif "vuş"). */
  s_swing(e) {
    if (e.weapon) return this.s_meleeSwing(e.weapon);
    const name = e.name;
    if (name === 'uppercut') {
      // Aparkat: yükselen sweep
      this._n({ filter: 'bandpass', cutoff: 600, cutoffEnd: 3200, q: 1.2, attack: 0.005, decay: 0.12, sustain: 0.2, release: 0.05, vol: 0.13 });
      this._t({ wave: 'square', freq: 180, freqEnd: 520, sweep: 0.14, attack: 0.003, decay: 0.1, sustain: 0.2, release: 0.04, vol: 0.06 });
    } else if (name === 'kick' || name === 'flykick') {
      this._n({ filter: 'bandpass', cutoff: 900, cutoffEnd: 400, q: 1, attack: 0.004, decay: 0.1, sustain: 0.2, release: 0.05, vol: 0.12 });
    } else {
      this._n({ filter: 'bandpass', cutoff: name === 'cross' ? 1900 : 2500, cutoffEnd: 900, q: 1.4, attack: 0.002, decay: 0.05, sustain: 0.15, release: 0.03, vol: 0.08 });
    }
  }

  /** Vuruş isabeti: hafif / ağır yumruk, tekme, mermi. */
  s_hit(e) {
    if (!this._gate('hit')) return;
    const tgt = e.target;
    if (tgt && (tgt.team === 'player' || tgt.team === 'player2')) return; // oyuncu hasarı player:hurt'te
    if (tgt && tgt.team === 'prop') return;   // sandık sesleri ayrı
    if (e.def && e.def.weapon) return this.s_meleeHit(e.def.weapon, e);
    const heavy = !!e.heavy || !!e.finisher || !!e.launcher;
    const name = e.def ? e.def.name : '';
    if (name === 'kick' || name === 'flykick' || name === 'slam' || heavy) {
      // Ağır darbe: alçak gövde + gürültü patlaması
      this._t({ wave: 'square', freq: 160, freqEnd: 55, sweep: 0.12, attack: 0.001, decay: 0.09, sustain: 0.2, release: 0.05, vol: 0.2 });
      this._n({ filter: 'lowpass', cutoff: 2600, cutoffEnd: 300, attack: 0.001, decay: 0.08, sustain: 0.2, release: 0.06, vol: 0.24 });
      if (e.crit) this._t({ wave: 'pulse25', freq: 1300, freqEnd: 1900, sweep: 0.05, attack: 0.001, decay: 0.05, sustain: 0.3, release: 0.04, vol: 0.06 });
    } else {
      // Hafif yumruk: kısa, tok "pat"
      this._t({ wave: 'square', freq: 240, freqEnd: 90, sweep: 0.06, attack: 0.001, decay: 0.05, sustain: 0.15, release: 0.03, vol: 0.15 });
      this._n({ filter: 'lowpass', cutoff: 3500, cutoffEnd: 700, attack: 0.001, decay: 0.04, sustain: 0.1, release: 0.03, vol: 0.17 });
    }
  }

  s_slamStart() {
    this._t({ wave: 'sawtooth', freq: 300, freqEnd: 900, sweep: 0.1, attack: 0.002, decay: 0.08, sustain: 0.2, release: 0.03, vol: 0.06 });
  }

  s_slam() {
    this._t({ wave: 'sine', freq: 120, freqEnd: 30, sweep: 0.35, attack: 0.001, decay: 0.2, sustain: 0.4, release: 0.2, vol: 0.5 });
    this._n({ filter: 'lowpass', cutoff: 1400, cutoffEnd: 80, attack: 0.001, decay: 0.2, sustain: 0.3, release: 0.25, vol: 0.32 });
  }

  s_shoot(e) {
    if (e.weapon === 'plasma') {
      this._t({ wave: 'sawtooth', freq: 520, freqEnd: 140, sweep: 0.22, attack: 0.002, decay: 0.14, sustain: 0.35, release: 0.1, vol: 0.18 });
      this._t({ wave: 'pulse25', freq: 980, freqEnd: 320, sweep: 0.18, attack: 0.001, decay: 0.1, sustain: 0.25, release: 0.08, vol: 0.1 });
    } else if (e.weapon === 'pistol') {
      this._n({ filter: 'lowpass', cutoff: 5000, cutoffEnd: 400, attack: 0.001, decay: 0.07, sustain: 0.2, release: 0.1, vol: 0.3 });
      this._t({ wave: 'square', freq: 700, freqEnd: 90, sweep: 0.1, attack: 0.001, decay: 0.06, sustain: 0.2, release: 0.04, vol: 0.12 });
    } else if (e.weapon === 'shuriken') {
      this._t({ wave: 'pulse12', freq: 1800, freqEnd: 900, sweep: 0.12, attack: 0.002, decay: 0.08, sustain: 0.3, release: 0.05, vol: 0.06, vibrato: 60, vibratoRate: 30 });
      this._n({ filter: 'highpass', cutoff: 5000, attack: 0.002, decay: 0.06, sustain: 0.2, release: 0.04, vol: 0.05 });
    } else {
      // Bıçak: keskin "şiu"
      this._n({ filter: 'bandpass', cutoff: 4200, cutoffEnd: 1500, q: 2, attack: 0.002, decay: 0.08, sustain: 0.15, release: 0.04, vol: 0.12 });
      this._t({ wave: 'triangle', freq: 1400, freqEnd: 700, sweep: 0.08, attack: 0.002, decay: 0.05, sustain: 0.2, release: 0.03, vol: 0.06 });
    }
  }

  s_enemyShoot(e) {
    const a = this._att(e.x) * 0.6;
    if (a <= 0) return;
    this._n({ filter: 'lowpass', cutoff: 3500, cutoffEnd: 400, attack: 0.001, decay: 0.06, sustain: 0.2, release: 0.08, vol: 0.22 * a });
  }

  s_hurt() {
    this._t({ wave: 'square', freq: 520, freqEnd: 140, sweep: 0.22, attack: 0.001, decay: 0.12, sustain: 0.4, release: 0.1, vol: 0.16 });
    this._n({ filter: 'lowpass', cutoff: 2000, attack: 0.001, decay: 0.06, sustain: 0.1, release: 0.05, vol: 0.12 });
  }

  s_playerDead() {
    const syn = this.engine.synth;
    syn.sequence(this.engine.sfx, [
      { n: 'B4', d: 0.12 }, { n: 'A#4', d: 0.12 }, { n: 'A4', d: 0.12 }, { n: 'G#4', d: 0.4 },
    ], { wave: 'square', attack: 0.004, decay: 0.05, sustain: 0.6, release: 0.08, vol: 0.12 });
  }

  s_crush() {
    this._t({ wave: 'sine', freq: 90, freqEnd: 35, sweep: 0.3, attack: 0.001, decay: 0.2, sustain: 0.3, release: 0.1, vol: 0.4 });
  }

  s_swap() {
    this._t({ wave: 'pulse25', freq: 900, attack: 0.001, decay: 0.03, sustain: 0.2, release: 0.02, vol: 0.06 });
    this._t({ wave: 'pulse25', freq: 1350, when: this.engine.now + 0.04, attack: 0.001, decay: 0.03, sustain: 0.2, release: 0.02, vol: 0.06 });
  }

  s_empty() {
    this._t({ wave: 'square', freq: 180, attack: 0.001, decay: 0.03, sustain: 0.1, release: 0.02, vol: 0.08 });
    this._n({ filter: 'highpass', cutoff: 3000, attack: 0.001, decay: 0.015, sustain: 0.1, release: 0.01, vol: 0.06 });
  }

  /** Kalkan bloklama: metalik tınlama (periyodik gürültü + yüksek parçalı tonlar). */
  s_block() {
    this._n({ metallic: true, filter: 'bandpass', cutoff: 3200, q: 6, rate: 1.4, attack: 0.001, decay: 0.05, sustain: 0.35, release: 0.25, vol: 0.18 });
    this._t({ wave: 'triangle', freq: 1870, attack: 0.001, decay: 0.08, sustain: 0.3, release: 0.3, vol: 0.07 });
    this._t({ wave: 'triangle', freq: 2690, attack: 0.001, decay: 0.05, sustain: 0.25, release: 0.2, vol: 0.05 });
  }

  s_guardBreak() {
    this.s_block();
    this._n({ filter: 'lowpass', cutoff: 3000, cutoffEnd: 200, attack: 0.001, decay: 0.2, sustain: 0.3, release: 0.25, vol: 0.3 });
    this._t({ wave: 'square', freq: 400, freqEnd: 80, sweep: 0.3, attack: 0.001, decay: 0.15, sustain: 0.3, release: 0.1, vol: 0.12 });
  }

  s_enemyDeath() {
    this._t({ wave: 'square', freq: 600, freqEnd: 60, sweep: 0.35, attack: 0.001, decay: 0.2, sustain: 0.3, release: 0.12, vol: 0.12 });
    this._n({ filter: 'lowpass', cutoff: 1800, cutoffEnd: 150, attack: 0.001, decay: 0.2, sustain: 0.2, release: 0.15, vol: 0.14 });
  }

  s_bonk() {
    this._t({ wave: 'square', freq: 140, freqEnd: 60, sweep: 0.15, attack: 0.001, decay: 0.12, sustain: 0.3, release: 0.08, vol: 0.2 });
    this._n({ metallic: true, filter: 'bandpass', cutoff: 1200, q: 3, attack: 0.001, decay: 0.08, sustain: 0.2, release: 0.1, vol: 0.12 });
  }

  /** Düşman saldırı uyarısı: kısa "!" sinyali (boss için daha kalın). */
  s_telegraph(e) {
    const a = this._att(e.x) * 0.8;
    if (a <= 0) return;
    const boss = e.type === 'boss' || e.type === 'emperor';
    this._t({ wave: 'pulse25', freq: boss ? 520 : 1560, freqEnd: boss ? 780 : 1760, sweep: 0.05, attack: 0.001, decay: 0.04, sustain: 0.4, release: 0.04, vol: (boss ? 0.09 : 0.05) * a });
  }

  s_comboTier(e) {
    const steps = Math.min(6, Math.floor(e.count / 5));
    const f = 660 * Math.pow(2, steps / 12 * 2);
    this._t({ wave: 'pulse25', freq: f, attack: 0.002, decay: 0.05, sustain: 0.4, release: 0.05, vol: 0.06 });
    this._t({ wave: 'pulse25', freq: f * 1.5, when: this.engine.now + 0.06, attack: 0.002, decay: 0.05, sustain: 0.4, release: 0.08, vol: 0.06 });
  }

  s_crateBreak() {
    this._n({ filter: 'bandpass', cutoff: 900, cutoffEnd: 300, q: 0.9, attack: 0.001, decay: 0.12, sustain: 0.3, release: 0.12, vol: 0.3 });
    this._t({ wave: 'square', freq: 220, freqEnd: 70, sweep: 0.12, attack: 0.001, decay: 0.08, sustain: 0.2, release: 0.04, vol: 0.12 });
    this._n({ filter: 'highpass', cutoff: 2500, when: this.engine.now + 0.05, attack: 0.001, decay: 0.05, sustain: 0.2, release: 0.06, vol: 0.08 });
  }

  s_woodKnock() {
    this._t({ wave: 'triangle', freq: 330, freqEnd: 180, sweep: 0.05, attack: 0.001, decay: 0.04, sustain: 0.1, release: 0.03, vol: 0.18 });
  }

  s_stoneKnock() {
    this._n({ filter: 'lowpass', cutoff: 1200, attack: 0.001, decay: 0.05, sustain: 0.15, release: 0.04, vol: 0.2 });
  }

  s_wallBreak() {
    this._n({ filter: 'lowpass', cutoff: 2200, cutoffEnd: 90, attack: 0.002, decay: 0.3, sustain: 0.4, release: 0.4, vol: 0.38 });
    this._t({ wave: 'sine', freq: 100, freqEnd: 35, sweep: 0.4, attack: 0.001, decay: 0.2, sustain: 0.3, release: 0.2, vol: 0.35 });
  }

  s_pickup(e) {
    const syn = this.engine.synth;
    const dst = this.engine.sfx;
    if (typeof e.type === 'string' && e.type.startsWith('pow_')) {
      // Güçlendirme: hızlı yükselen arpej + parlak bitiş
      syn.sequence(dst, [{ n: 'C5', d: 0.05 }, { n: 'E5', d: 0.05 }, { n: 'G5', d: 0.05 }, { n: 'C6', d: 0.05 }, { n: 'E6', d: 0.05 }, { n: 'G6', d: 0.22 }], { wave: 'square', attack: 0.001, decay: 0.03, sustain: 0.5, release: 0.08, vol: 0.07 });
      return;
    }
    if (e.type === 'coin' || e.type === 'gem') {
      if (!this._gate('coin')) return;
      // Klasik iki notalı "ding-ding"
      syn.sequence(dst, [{ n: 'B5', d: 0.055 }, { n: 'E6', d: 0.16 }], { wave: 'pulse25', attack: 0.001, decay: 0.04, sustain: 0.5, release: 0.08, vol: 0.08 });
    } else if (e.type === 'apple' || e.type === 'chicken') {
      // Can yeme: "hap-hap" + yükselen ton
      this._n({ filter: 'bandpass', cutoff: 1400, q: 1.5, attack: 0.002, decay: 0.03, sustain: 0.2, release: 0.02, vol: 0.12 });
      this._n({ filter: 'bandpass', cutoff: 1400, q: 1.5, when: this.engine.now + 0.09, attack: 0.002, decay: 0.03, sustain: 0.2, release: 0.02, vol: 0.12 });
      syn.sequence(dst, [{ n: 'C5', d: 0.07 }, { n: 'E5', d: 0.07 }, { n: 'G5', d: 0.07 }, { n: 'C6', d: 0.18 }], { wave: 'triangle', attack: 0.002, decay: 0.03, sustain: 0.6, release: 0.06, vol: 0.12, when: this.engine.now + 0.16 });
    } else {
      // Cephane: mekanik "çak-çak"
      this._n({ metallic: true, filter: 'highpass', cutoff: 1500, attack: 0.001, decay: 0.03, sustain: 0.2, release: 0.02, vol: 0.1 });
      this._t({ wave: 'square', freq: 520, when: this.engine.now + 0.06, attack: 0.001, decay: 0.04, sustain: 0.3, release: 0.04, vol: 0.07 });
      this._t({ wave: 'square', freq: 780, when: this.engine.now + 0.11, attack: 0.001, decay: 0.04, sustain: 0.3, release: 0.06, vol: 0.07 });
    }
  }

  s_bounce() {
    this._t({ wave: 'triangle', freq: 900, freqEnd: 1200, sweep: 0.03, attack: 0.001, decay: 0.02, sustain: 0.2, release: 0.02, vol: 0.03 });
  }

  /** Başarım açıldı: kısa zafer fanfarı. */
  s_achievement() {
    this.engine.synth.sequence(this.engine.sfx, [
      { n: 'G5', d: 0.08 }, { n: 'C6', d: 0.08 }, { n: 'E6', d: 0.08 }, { n: 'G6', d: 0.12 }, { n: 'E6', d: 0.06 }, { n: 'G6', d: 0.3 },
    ], { wave: 'pulse25', attack: 0.002, decay: 0.03, sustain: 0.6, release: 0.08, vol: 0.08 });
  }

  s_secret() {
    this.engine.synth.sequence(this.engine.sfx, [
      { n: 'G5', d: 0.09 }, { n: 'F#5', d: 0.09 }, { n: 'D#5', d: 0.09 }, { n: 'A4', d: 0.09 },
      { n: 'G#4', d: 0.09 }, { n: 'E5', d: 0.09 }, { n: 'G#5', d: 0.09 }, { n: 'C6', d: 0.3 },
    ], { wave: 'pulse25', attack: 0.002, decay: 0.03, sustain: 0.6, release: 0.06, vol: 0.08 });
  }

  s_crusher(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._t({ wave: 'sine', freq: 110, freqEnd: 40, sweep: 0.25, attack: 0.001, decay: 0.15, sustain: 0.3, release: 0.12, vol: 0.38 * a });
    this._n({ filter: 'lowpass', cutoff: 1500, cutoffEnd: 100, attack: 0.001, decay: 0.12, sustain: 0.2, release: 0.12, vol: 0.22 * a });
  }

  s_crusherWarn(e) {
    const a = this._att(e.x) * 0.7;
    if (a <= 0) return;
    this._n({ metallic: true, filter: 'bandpass', cutoff: 700, q: 2, attack: 0.02, decay: 0.2, sustain: 0.6, hold: 0.2, release: 0.1, vol: 0.08 * a });
  }

  /** Asit: cızırdayan köpük + düşen ton. */
  s_acid() {
    this._n({ filter: 'highpass', cutoff: 3000, attack: 0.002, decay: 0.2, sustain: 0.4, release: 0.2, vol: 0.18 });
    this._t({ wave: 'pulse12', freq: 900, freqEnd: 200, sweep: 0.3, attack: 0.002, decay: 0.15, sustain: 0.3, release: 0.1, vol: 0.08, vibrato: 80, vibratoRate: 25 });
  }

  /** Çöken köprü titremesi: tahta gıcırtısı. */
  s_creak(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._t({ wave: 'sawtooth', freq: 160, freqEnd: 120, sweep: 0.4, curve: 'lin', attack: 0.02, decay: 0.2, sustain: 0.6, hold: 0.15, release: 0.1, vol: 0.06 * a, vibrato: 40, vibratoRate: 18 });
  }

  s_bridgeFall(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._n({ filter: 'bandpass', cutoff: 700, cutoffEnd: 200, q: 0.8, attack: 0.001, decay: 0.15, sustain: 0.3, release: 0.15, vol: 0.2 * a });
    this._t({ wave: 'triangle', freq: 300, freqEnd: 90, sweep: 0.4, attack: 0.001, decay: 0.2, sustain: 0.3, release: 0.1, vol: 0.12 * a });
  }

  /** Tünel uyarısı: iki tonlu tren düdüğü. */
  s_trainHorn() {
    const t = this.engine.now;
    for (const [f, d] of [[311, 0], [370, 0]]) {
      this._t({ wave: 'square', freq: f, when: t + d, attack: 0.03, decay: 0.1, sustain: 0.8, hold: 0.45, release: 0.15, vol: 0.06 });
      this._t({ wave: 'square', freq: f, when: t + 0.75, attack: 0.03, decay: 0.1, sustain: 0.8, hold: 0.3, release: 0.15, vol: 0.06 });
    }
  }

  s_beamWhoosh() {
    this._n({ filter: 'bandpass', cutoff: 400, cutoffEnd: 2400, q: 0.9, attack: 0.15, decay: 0.3, sustain: 0.4, release: 0.3, vol: 0.14 });
  }

  // ---------------- Paket B ----------------

  /** Lazer şarjı: yükselen ince vızıltı (uzaklığa göre kısılır). */
  s_laserWarn(e) {
    const a = this._att(e.x) * 0.6;
    if (a <= 0) return;
    this._t({ wave: 'pulse12', freq: 600, freqEnd: 1500, sweep: 0.55, curve: 'lin', attack: 0.02, decay: 0.2, sustain: 0.6, hold: 0.3, release: 0.05, vol: 0.05 * a });
  }

  /** Lazer ateşi: cızırtılı testere + yüksek gürültü. */
  s_laserFire(e) {
    const a = this._att(e.x) * 0.7;
    if (a <= 0) return;
    this._t({ wave: 'sawtooth', freq: 1800, freqEnd: 1100, sweep: 0.3, attack: 0.002, decay: 0.15, sustain: 0.5, hold: 0.25, release: 0.1, vol: 0.06 * a, vibrato: 90, vibratoRate: 40 });
    this._n({ filter: 'highpass', cutoff: 4500, attack: 0.002, decay: 0.2, sustain: 0.4, hold: 0.2, release: 0.1, vol: 0.06 * a });
  }

  s_hurtZap() {
    this._t({ wave: 'square', freq: 1400, freqEnd: 200, sweep: 0.18, attack: 0.001, decay: 0.1, sustain: 0.3, release: 0.06, vol: 0.1 });
  }

  /** Zıplama pedi: yay "boing" (aşağı-yukarı sweep). */
  s_padBoing() {
    this._t({ wave: 'triangle', freq: 180, freqEnd: 720, sweep: 0.16, attack: 0.002, decay: 0.12, sustain: 0.4, release: 0.08, vol: 0.2, vibrato: 30, vibratoRate: 22 });
    this._t({ wave: 'pulse25', freq: 360, freqEnd: 1100, sweep: 0.14, when: this.engine.now + 0.03, attack: 0.002, decay: 0.08, sustain: 0.3, release: 0.06, vol: 0.06 });
  }

  /** Rüzgar esintisi: kabarıp sönen bant geçiren gürültü. */
  s_wind(e) {
    const a = this._att(e.x) * 0.8;
    if (a <= 0) return;
    this._n({ filter: 'bandpass', cutoff: 500, cutoffEnd: 1400, q: 0.7, attack: 0.35, decay: 0.6, sustain: 0.5, hold: 0.8, release: 0.6, vol: 0.12 * a });
  }

  /** Enerji kılıcı: parlak "vuuş". */
  s_saber() {
    this._t({ wave: 'sawtooth', freq: 220, freqEnd: 660, sweep: 0.12, attack: 0.002, decay: 0.1, sustain: 0.3, release: 0.06, vol: 0.08, vibrato: 25, vibratoRate: 30 });
    this._n({ filter: 'bandpass', cutoff: 2600, cutoffEnd: 900, q: 1.2, attack: 0.002, decay: 0.1, sustain: 0.2, release: 0.05, vol: 0.12 });
  }

  s_teleCharge() {
    this._t({ wave: 'pulse25', freq: 400, freqEnd: 1600, sweep: 0.45, curve: 'lin', attack: 0.01, decay: 0.2, sustain: 0.5, hold: 0.2, release: 0.05, vol: 0.07 });
  }

  s_teleport() {
    this._t({ wave: 'square', freq: 1600, freqEnd: 300, sweep: 0.16, attack: 0.001, decay: 0.12, sustain: 0.3, release: 0.06, vol: 0.09 });
    this._n({ filter: 'highpass', cutoff: 3000, attack: 0.001, decay: 0.08, sustain: 0.2, release: 0.06, vol: 0.08 });
  }

  s_bossLaser() {
    this._t({ wave: 'sawtooth', freq: 110, freqEnd: 90, sweep: 1.2, attack: 0.05, decay: 0.3, sustain: 0.7, hold: 1.2, release: 0.4, vol: 0.12, vibrato: 60, vibratoRate: 18 });
    this._n({ filter: 'bandpass', cutoff: 1800, q: 1, attack: 0.05, decay: 0.3, sustain: 0.5, hold: 1.2, release: 0.4, vol: 0.08 });
  }

  s_orbCast() {
    this.engine.synth.sequence(this.engine.sfx, [{ n: 'E5', d: 0.06 }, { n: 'A#5', d: 0.06 }, { n: 'E6', d: 0.14 }], { wave: 'pulse12', attack: 0.002, decay: 0.04, sustain: 0.5, release: 0.06, vol: 0.08, vibrato: 40, vibratoRate: 20 });
  }

  s_column(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._t({ wave: 'sawtooth', freq: 90, freqEnd: 500, sweep: 0.25, attack: 0.002, decay: 0.15, sustain: 0.4, release: 0.1, vol: 0.12 * a });
    this._n({ filter: 'lowpass', cutoff: 2400, cutoffEnd: 400, attack: 0.002, decay: 0.15, sustain: 0.3, release: 0.1, vol: 0.12 * a });
  }

  /** Faz 3 aşırı yüklenme: yükselen elektrik çığlığı + kükreme. */
  s_overload() {
    this.s_roar();
    this._t({ wave: 'square', freq: 200, freqEnd: 1800, sweep: 1.0, curve: 'lin', attack: 0.05, decay: 0.3, sustain: 0.6, hold: 0.5, release: 0.2, vol: 0.07, vibrato: 80, vibratoRate: 30 });
  }

  /** Boss uyarısı: iki tonlu siren, üç kez. */
  s_bossWarning() {
    const t0 = this.engine.now;
    for (let i = 0; i < 3; i++) {
      const w = t0 + i * 0.5;
      this._t({ wave: 'square', freq: 440, freqEnd: 880, sweep: 0.22, curve: 'lin', when: w, attack: 0.01, decay: 0.05, sustain: 0.8, hold: 0.15, release: 0.04, vol: 0.1 });
      this._t({ wave: 'square', freq: 880, freqEnd: 440, sweep: 0.22, curve: 'lin', when: w + 0.25, attack: 0.01, decay: 0.05, sustain: 0.8, hold: 0.15, release: 0.04, vol: 0.1 });
    }
  }

  s_bossPunch() {
    this._n({ filter: 'bandpass', cutoff: 700, cutoffEnd: 250, q: 1, attack: 0.004, decay: 0.12, sustain: 0.2, release: 0.05, vol: 0.14 });
  }

  s_rocketLaunch() {
    this._n({ filter: 'bandpass', cutoff: 400, cutoffEnd: 3000, q: 1, attack: 0.02, decay: 0.25, sustain: 0.3, release: 0.15, vol: 0.14 });
  }

  s_charge() {
    this._t({ wave: 'sawtooth', freq: 60, freqEnd: 160, sweep: 0.5, curve: 'lin', attack: 0.05, decay: 0.2, sustain: 0.7, hold: 0.2, release: 0.1, vol: 0.08 });
  }

  s_jet() {
    this._n({ filter: 'bandpass', cutoff: 1100, q: 0.8, attack: 0.01, decay: 0.08, sustain: 0.5, release: 0.05, vol: 0.06 });
  }

  s_summon() {
    this.engine.synth.sequence(this.engine.sfx, [{ n: 'C4', d: 0.08 }, { n: 'G4', d: 0.08 }, { n: 'C5', d: 0.16 }], { wave: 'square', attack: 0.002, decay: 0.04, sustain: 0.6, release: 0.05, vol: 0.08 });
  }

  s_roar() {
    this._t({ wave: 'sawtooth', freq: 140, freqEnd: 55, sweep: 0.9, attack: 0.05, decay: 0.3, sustain: 0.7, hold: 0.4, release: 0.3, vol: 0.18, vibrato: 50, vibratoRate: 14 });
    this._n({ filter: 'lowpass', cutoff: 900, cutoffEnd: 200, attack: 0.05, decay: 0.4, sustain: 0.5, hold: 0.3, release: 0.3, vol: 0.18 });
  }

  s_explosion(e) {
    const big = !!e.big;
    this._n({ filter: 'lowpass', cutoff: big ? 3000 : 2200, cutoffEnd: 60, attack: 0.002, decay: big ? 0.4 : 0.22, sustain: 0.35, release: big ? 0.6 : 0.3, vol: big ? 0.42 : 0.28 });
    this._t({ wave: 'sine', freq: big ? 90 : 120, freqEnd: 28, sweep: big ? 0.7 : 0.35, attack: 0.001, decay: 0.2, sustain: 0.3, release: 0.3, vol: big ? 0.45 : 0.25 });
  }

  s_alarm() {
    const t = this.engine.now;
    this._t({ wave: 'square', freq: 660, when: t, attack: 0.002, decay: 0.05, sustain: 0.6, hold: 0.06, release: 0.04, vol: 0.08 });
    this._t({ wave: 'square', freq: 660, when: t + 0.16, attack: 0.002, decay: 0.05, sustain: 0.6, hold: 0.06, release: 0.04, vol: 0.08 });
    this._t({ wave: 'square', freq: 990, when: t + 0.32, attack: 0.002, decay: 0.05, sustain: 0.6, hold: 0.14, release: 0.06, vol: 0.08 });
  }

  s_clear() {
    this.engine.synth.sequence(this.engine.sfx, [{ n: 'E5', d: 0.08 }, { n: 'G5', d: 0.08 }, { n: 'C6', d: 0.24 }], { wave: 'pulse25', attack: 0.002, decay: 0.04, sustain: 0.6, release: 0.08, vol: 0.09 });
  }

  s_door() {
    this._n({ filter: 'lowpass', cutoff: 600, cutoffEnd: 200, attack: 0.05, decay: 0.3, sustain: 0.4, hold: 0.1, release: 0.2, vol: 0.14 });
    this._t({ wave: 'sawtooth', freq: 90, freqEnd: 70, sweep: 0.4, attack: 0.05, decay: 0.2, sustain: 0.5, hold: 0.1, release: 0.1, vol: 0.05 });
  }

  s_levelJingle() {
    const syn = this.engine.synth;
    const dst = this.engine.sfx;
    const base = { attack: 0.003, decay: 0.05, sustain: 0.7, release: 0.1, vol: 0.1 };
    syn.sequence(dst, [
      { n: 'C5', d: 0.12 }, { n: 'E5', d: 0.12 }, { n: 'G5', d: 0.12 }, { n: 'C6', d: 0.24 }, { n: 'G5', d: 0.12 }, { n: 'C6', d: 0.5 },
    ], { ...base, wave: 'pulse25' });
    syn.sequence(dst, [{ n: 'C3', d: 0.36 }, { n: 'G2', d: 0.36 }, { n: 'C3', d: 0.5 }], { ...base, wave: 'triangle', vol: 0.18 });
  }

  /** Zafer fanfarı: üç kanallı kısa marş. */
  s_victory() {
    const syn = this.engine.synth;
    const dst = this.engine.sfx;
    const base = { attack: 0.004, decay: 0.06, sustain: 0.75, release: 0.12, vol: 0.11 };
    const t = this.engine.now + 0.05;
    syn.sequence(dst, [
      { n: 'G4', d: 0.13 }, { n: 'G4', d: 0.13 }, { n: 'G4', d: 0.13 }, { n: 'C5', d: 0.4 },
      { n: '-', d: 0.06 }, { n: 'A#4', d: 0.2 }, { n: 'C5', d: 0.13 }, { n: 'D5', d: 0.2 },
      { n: 'C5', d: 0.13 }, { n: 'D5', d: 0.13 }, { n: 'E5', d: 0.13 }, { n: 'G5', d: 0.9 },
    ], { ...base, wave: 'pulse25', when: t, vibrato: 10 });
    syn.sequence(dst, [
      { n: 'E4', d: 0.39 }, { n: 'E4', d: 0.46 }, { n: 'F4', d: 0.53 }, { n: 'G4', d: 0.39 }, { n: 'C5', d: 0.9 },
    ], { ...base, wave: 'pulse12', vol: 0.06, when: t });
    syn.sequence(dst, [
      { n: 'C3', d: 0.39 }, { n: 'C3', d: 0.46 }, { n: 'A#2', d: 0.53 }, { n: 'G2', d: 0.39 }, { n: 'C3', d: 0.9 },
    ], { ...base, wave: 'triangle', vol: 0.2, when: t });
  }

  s_gameOver() {
    const syn = this.engine.synth;
    const dst = this.engine.sfx;
    const base = { attack: 0.005, decay: 0.08, sustain: 0.7, release: 0.2, vol: 0.1 };
    syn.sequence(dst, [
      { n: 'C5', d: 0.3 }, { n: 'G4', d: 0.3 }, { n: 'E4', d: 0.3 }, { n: 'A4', d: 0.2 }, { n: 'B4', d: 0.2 },
      { n: 'A4', d: 0.2 }, { n: 'G#4', d: 0.25 }, { n: 'A#4', d: 0.25 }, { n: 'G#4', d: 0.25 }, { n: 'G4', d: 0.9 },
    ], { ...base, wave: 'pulse25' });
    syn.sequence(dst, [{ n: 'C3', d: 0.9 }, { n: 'F2', d: 0.6 }, { n: 'C#3', d: 0.75 }, { n: 'C3', d: 0.9 }], { ...base, wave: 'triangle', vol: 0.16 });
  }

  s_buy() {
    const syn = this.engine.synth;
    syn.sequence(this.engine.sfx, [{ n: 'E6', d: 0.06 }, { n: 'G6', d: 0.06 }, { n: 'C7', d: 0.2 }], { wave: 'pulse25', attack: 0.001, decay: 0.04, sustain: 0.5, release: 0.08, vol: 0.07 });
    this._n({ metallic: true, filter: 'highpass', cutoff: 4000, attack: 0.001, decay: 0.05, sustain: 0.3, release: 0.1, vol: 0.06 });
  }

  s_ultimate() {
    this._t({ wave: 'sawtooth', freq: 140, freqEnd: 880, sweep: 0.32, attack: 0.005, decay: 0.2, sustain: 0.5, release: 0.15, vol: 0.14 });
    this._t({ wave: 'pulse25', freq: 280, freqEnd: 1760, sweep: 0.3, attack: 0.005, decay: 0.15, sustain: 0.4, release: 0.12, vol: 0.08 });
    this._n({ filter: 'bandpass', cutoff: 500, cutoffEnd: 4000, q: 1, attack: 0.01, decay: 0.25, sustain: 0.3, release: 0.1, vol: 0.1 });
  }

  s_blip(e) {
    const pitch = {
      n: 520, hero: 880, milo: 1040, omega: 260, emperor: 330, commander: 300, champion: 360,
      shadow: 620, snowcart: 760, cranebot: 240, foreman: 340,
    };
    const f = pitch[e.who] || 700;
    this._t({ wave: 'pulse25', freq: f, attack: 0.001, decay: 0.03, sustain: 0.2, release: 0.02, vol: 0.035 });
  }

  s_rageFull() {
    this.engine.synth.sequence(this.engine.sfx, [{ n: 'A5', d: 0.05 }, { n: 'C#6', d: 0.05 }, { n: 'E6', d: 0.05 }, { n: 'A6', d: 0.16 }], { wave: 'pulse25', attack: 0.001, decay: 0.04, sustain: 0.5, release: 0.08, vol: 0.07 });
  }

  s_levelUp() {
    this.engine.synth.sequence(this.engine.sfx, [{ n: 'C6', d: 0.07 }, { n: 'E6', d: 0.07 }, { n: 'G6', d: 0.07 }, { n: 'C7', d: 0.24 }], { wave: 'pulse12', attack: 0.001, decay: 0.05, sustain: 0.55, release: 0.1, vol: 0.09 });
  }

  s_deny() {
    this._t({ wave: 'square', freq: 150, attack: 0.002, decay: 0.05, sustain: 0.8, hold: 0.12, release: 0.05, vol: 0.1 });
    this._t({ wave: 'square', freq: 110, when: this.engine.now + 0.2, attack: 0.002, decay: 0.05, sustain: 0.8, hold: 0.12, release: 0.05, vol: 0.1 });
  }

  s_cursor() {
    this._t({ wave: 'pulse25', freq: 1200, attack: 0.001, decay: 0.025, sustain: 0.2, release: 0.02, vol: 0.06 });
  }

  s_confirm() {
    this.engine.synth.sequence(this.engine.sfx, [{ n: 'A5', d: 0.05 }, { n: 'E6', d: 0.12 }], { wave: 'pulse25', attack: 0.001, decay: 0.03, sustain: 0.5, release: 0.05, vol: 0.08 });
  }

  s_back() {
    this.engine.synth.sequence(this.engine.sfx, [{ n: 'E5', d: 0.05 }, { n: 'A4', d: 0.1 }], { wave: 'pulse25', attack: 0.001, decay: 0.03, sustain: 0.5, release: 0.05, vol: 0.07 });
  }

  s_plasmaBoom() {
    this._t({ wave: 'sine', freq: 180, freqEnd: 38, sweep: 0.28, attack: 0.001, decay: 0.18, sustain: 0.35, release: 0.16, vol: 0.36 });
    this._n({ filter: 'bandpass', cutoff: 1800, cutoffEnd: 240, q: 1.5, attack: 0.001, decay: 0.16, sustain: 0.25, release: 0.18, vol: 0.26 });
  }

  s_bombTick(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._t({ wave: 'square', freq: 1450, attack: 0.001, decay: 0.03, sustain: 0.1, release: 0.02, vol: 0.07 * a });
  }

  s_icicleCrack(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._t({ wave: 'triangle', freq: 1700, freqEnd: 900, sweep: 0.08, attack: 0.001, decay: 0.05, sustain: 0.2, release: 0.04, vol: 0.1 * a });
  }

  /** Mini boss tehlike inişi: konteyner = ağır çarpma, buz parçası = kırılma. */
  s_miniImpact(e) {
    if (e.kind !== 'container') return this.s_icicleShatter(e);
    const a = this._att(e.x);
    if (a <= 0) return;
    this._t({ wave: 'sine', freq: 110, freqEnd: 34, sweep: 0.3, attack: 0.001, decay: 0.18, sustain: 0.3, release: 0.16, vol: 0.4 * a });
    this._n({ metallic: true, filter: 'bandpass', cutoff: 1500, q: 1.5, attack: 0.001, decay: 0.14, sustain: 0.2, release: 0.14, vol: 0.22 * a });
  }

  /** Kar topu fırlatma: kısa, yumuşak "fış". */
  s_snowThrow(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._n({ filter: 'bandpass', cutoff: 1400, cutoffEnd: 600, q: 0.8, attack: 0.003, decay: 0.07, sustain: 0.15, release: 0.04, vol: 0.12 * a });
  }

  /** Vinç mıknatısı: yakalarsa alçalan elektrik uğultusu, kaçırırsa yarım kalan cızırtı. */
  s_magnet(e) {
    if (e.caught) {
      this._t({ wave: 'sawtooth', freq: 70, freqEnd: 240, sweep: 0.5, curve: 'lin', attack: 0.01, decay: 0.2, sustain: 0.6, hold: 0.3, release: 0.15, vol: 0.12, vibrato: 40, vibratoRate: 24 });
      this.s_hookGrab();
    } else {
      this._n({ filter: 'highpass', cutoff: 2800, attack: 0.002, decay: 0.2, sustain: 0.2, release: 0.15, vol: 0.12 });
    }
  }

  /** Aşırı ısınma: uzun buhar tıslaması. */
  s_steamHiss() {
    this._n({ filter: 'highpass', cutoff: 3000, attack: 0.02, decay: 0.3, sustain: 0.5, hold: 0.5, release: 0.4, vol: 0.14 });
    this._t({ wave: 'triangle', freq: 220, freqEnd: 90, sweep: 0.6, attack: 0.01, decay: 0.3, sustain: 0.3, release: 0.3, vol: 0.08 });
  }

  s_steamPuff() {
    this._n({ filter: 'highpass', cutoff: 3600, attack: 0.005, decay: 0.08, sustain: 0.2, release: 0.08, vol: 0.05 });
  }

  s_icicleShatter(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._n({ metallic: true, filter: 'highpass', cutoff: 3200, attack: 0.001, decay: 0.09, sustain: 0.2, release: 0.1, vol: 0.16 * a });
    this._t({ wave: 'pulse12', freq: 2100, freqEnd: 750, sweep: 0.12, attack: 0.001, decay: 0.07, sustain: 0.2, release: 0.06, vol: 0.08 * a });
  }

  s_flameWarn(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._n({ filter: 'highpass', cutoff: 4500, attack: 0.002, decay: 0.05, sustain: 0.2, release: 0.04, vol: 0.09 * a });
  }

  s_flameFire(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._n({ filter: 'bandpass', cutoff: 950, cutoffEnd: 350, q: 1.2, attack: 0.01, decay: 0.18, sustain: 0.4, release: 0.18, vol: 0.2 * a });
  }

  s_acidSplash(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._t({ wave: 'sine', freq: 680, freqEnd: 240, sweep: 0.07, attack: 0.001, decay: 0.05, sustain: 0.1, release: 0.04, vol: 0.06 * a });
  }

  /** Kalkan yere çakılır: alçak gümbürtü + metalik tınlama. */
  s_shockwave(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._t({ wave: 'sine', freq: 130, freqEnd: 40, sweep: 0.3, attack: 0.001, decay: 0.2, sustain: 0.3, release: 0.18, vol: 0.34 * a });
    this._n({ metallic: true, filter: 'bandpass', cutoff: 1500, q: 3, attack: 0.001, decay: 0.1, sustain: 0.25, release: 0.15, vol: 0.2 * a });
  }

  /** Kanca fırlatma: hızlı zincir vınlaması. */
  /** Şifacı iyileştirmesi: yumuşak, yükselen üç nota (uzaklığa göre kısılır). */
  s_heal(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this.engine.synth.sequence(this.engine.sfx, [{ n: 'E5', d: 0.07 }, { n: 'A5', d: 0.07 }, { n: 'E6', d: 0.2 }], { wave: 'triangle', attack: 0.005, decay: 0.05, sustain: 0.5, release: 0.12, vol: 0.09 * a });
  }

  s_hookThrow(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._n({ metallic: true, filter: 'highpass', cutoff: 2600, attack: 0.001, decay: 0.12, sustain: 0.3, release: 0.1, vol: 0.14 * a });
    this._t({ wave: 'pulse25', freq: 700, freqEnd: 1500, sweep: 0.1, attack: 0.001, decay: 0.08, sustain: 0.2, release: 0.05, vol: 0.05 * a });
  }

  /** Kanca oyuncuya takılır: sert metal "çat". */
  s_hookGrab() {
    this._n({ metallic: true, filter: 'bandpass', cutoff: 2400, q: 5, attack: 0.001, decay: 0.06, sustain: 0.3, release: 0.18, vol: 0.2 });
    this._t({ wave: 'square', freq: 300, freqEnd: 110, sweep: 0.12, attack: 0.001, decay: 0.08, sustain: 0.2, release: 0.06, vol: 0.1 });
  }

  /** Oyuncu sersemler: tepkili "dıııng". */
  s_stun() {
    this._t({ wave: 'triangle', freq: 880, freqEnd: 440, sweep: 0.3, attack: 0.001, decay: 0.2, sustain: 0.3, release: 0.25, vol: 0.12 });
    this._t({ wave: 'triangle', freq: 1320, freqEnd: 660, sweep: 0.3, attack: 0.001, decay: 0.15, sustain: 0.2, release: 0.2, vol: 0.06 });
  }

  // ---------------- Yakın dövüş silahları ----------------

  /** Silah savuruşu: silaha göre farklı "vuş". */
  s_meleeSwing(id) {
    if (id === 'bat') {
      this._n({ filter: 'bandpass', cutoff: 700, cutoffEnd: 260, q: 0.9, attack: 0.004, decay: 0.14, sustain: 0.2, release: 0.06, vol: 0.17 });
    } else if (id === 'ice') {
      this._n({ filter: 'highpass', cutoff: 3200, cutoffEnd: 6000, attack: 0.002, decay: 0.09, sustain: 0.15, release: 0.05, vol: 0.1 });
      this._t({ wave: 'sine', freq: 1500, freqEnd: 2800, sweep: 0.08, attack: 0.001, decay: 0.07, sustain: 0.2, release: 0.04, vol: 0.05 });
    } else if (id === 'neon') {
      this._t({ wave: 'sawtooth', freq: 220, freqEnd: 760, sweep: 0.1, attack: 0.002, decay: 0.09, sustain: 0.3, release: 0.05, vol: 0.07 });
      this._n({ filter: 'bandpass', cutoff: 2600, cutoffEnd: 1400, q: 2, attack: 0.002, decay: 0.06, sustain: 0.1, release: 0.04, vol: 0.06 });
    } else if (id === 'wrench') {
      this._n({ filter: 'bandpass', cutoff: 1100, cutoffEnd: 450, q: 1.1, attack: 0.003, decay: 0.12, sustain: 0.2, release: 0.05, vol: 0.14 });
    } else {
      this._n({ filter: 'bandpass', cutoff: 1500, cutoffEnd: 600, q: 1.2, attack: 0.003, decay: 0.1, sustain: 0.2, release: 0.05, vol: 0.13 });
    }
  }

  /** Silah isabeti: boru = çınlayan metal, sopa = tok tahta, buz = kristal, anahtar = ağır çarpma, neon = elektrik. */
  s_meleeHit(id, e) {
    if (id === 'bat') {
      this._t({ wave: 'square', freq: 130, freqEnd: 45, sweep: 0.1, attack: 0.001, decay: 0.1, sustain: 0.2, release: 0.06, vol: 0.24 });
      this._n({ filter: 'lowpass', cutoff: 1800, cutoffEnd: 200, attack: 0.001, decay: 0.09, sustain: 0.2, release: 0.07, vol: 0.28 });
    } else if (id === 'ice') {
      this._n({ metallic: true, filter: 'highpass', cutoff: 3400, attack: 0.001, decay: 0.1, sustain: 0.2, release: 0.12, vol: 0.18 });
      this._t({ wave: 'pulse12', freq: 2400, freqEnd: 900, sweep: 0.14, attack: 0.001, decay: 0.08, sustain: 0.2, release: 0.07, vol: 0.08 });
    } else if (id === 'neon') {
      this._t({ wave: 'sawtooth', freq: 900, freqEnd: 180, sweep: 0.12, attack: 0.001, decay: 0.1, sustain: 0.3, release: 0.08, vol: 0.12 });
      this._n({ filter: 'bandpass', cutoff: 3000, q: 3, attack: 0.001, decay: 0.07, sustain: 0.3, release: 0.1, vol: 0.12 });
    } else if (id === 'wrench') {
      this._t({ wave: 'square', freq: 190, freqEnd: 60, sweep: 0.1, attack: 0.001, decay: 0.09, sustain: 0.2, release: 0.05, vol: 0.2 });
      this._n({ metallic: true, filter: 'bandpass', cutoff: 1700, q: 3, attack: 0.001, decay: 0.08, sustain: 0.25, release: 0.12, vol: 0.2 });
    } else {
      this._n({ metallic: true, filter: 'bandpass', cutoff: 1300, q: 4, attack: 0.001, decay: 0.08, sustain: 0.3, release: 0.2, vol: 0.24 });
      this._t({ wave: 'triangle', freq: 520, freqEnd: 300, sweep: 0.2, attack: 0.001, decay: 0.12, sustain: 0.2, release: 0.1, vol: 0.09 });
    }
    if (e && e.crit) this._t({ wave: 'pulse25', freq: 1300, freqEnd: 1900, sweep: 0.05, attack: 0.001, decay: 0.05, sustain: 0.3, release: 0.04, vol: 0.06 });
  }

  s_meleePickup() {
    const t = this.engine.now;
    this._t({ wave: 'pulse25', freq: 520, when: t, attack: 0.002, decay: 0.04, sustain: 0.5, hold: 0.03, release: 0.03, vol: 0.09 });
    this._t({ wave: 'pulse25', freq: 780, when: t + 0.06, attack: 0.002, decay: 0.05, sustain: 0.5, hold: 0.05, release: 0.05, vol: 0.09 });
  }

  /** Silah kırılır: çatırtı + metal parçalar. */
  s_meleeBreak() {
    this._n({ filter: 'highpass', cutoff: 2200, attack: 0.001, decay: 0.12, sustain: 0.25, release: 0.18, vol: 0.28 });
    this._n({ metallic: true, filter: 'bandpass', cutoff: 1900, q: 2, attack: 0.001, decay: 0.2, sustain: 0.2, release: 0.25, vol: 0.2 });
    this._t({ wave: 'square', freq: 320, freqEnd: 60, sweep: 0.25, attack: 0.001, decay: 0.15, sustain: 0.2, release: 0.12, vol: 0.14 });
  }

  // ---------------- Ortam öğeleri ----------------

  s_barrelPick() {
    this._n({ filter: 'lowpass', cutoff: 900, cutoffEnd: 300, attack: 0.002, decay: 0.06, sustain: 0.2, release: 0.04, vol: 0.14 });
  }

  s_barrelThrow() {
    this._n({ filter: 'bandpass', cutoff: 500, cutoffEnd: 1500, q: 0.8, attack: 0.004, decay: 0.16, sustain: 0.2, release: 0.06, vol: 0.18 });
    this._t({ wave: 'square', freq: 110, freqEnd: 60, sweep: 0.12, attack: 0.002, decay: 0.08, sustain: 0.2, release: 0.05, vol: 0.1 });
  }

  /** Avizenin zinciri kopmadan önce gıcırdar. */
  s_chandWarn(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._n({ metallic: true, filter: 'bandpass', cutoff: 2200, q: 6, attack: 0.01, decay: 0.3, sustain: 0.3, release: 0.25, vol: 0.14 * a });
    this._t({ wave: 'triangle', freq: 380, freqEnd: 520, sweep: 0.4, attack: 0.01, decay: 0.3, sustain: 0.3, release: 0.2, vol: 0.06 * a });
  }

  s_chandFall(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._n({ filter: 'bandpass', cutoff: 800, cutoffEnd: 200, q: 1, attack: 0.002, decay: 0.2, sustain: 0.2, release: 0.1, vol: 0.14 * a });
    this._t({ wave: 'sine', freq: 900, freqEnd: 200, sweep: 0.22, attack: 0.002, decay: 0.15, sustain: 0.2, release: 0.1, vol: 0.08 * a });
  }

  /** Avize yere çakılır: gümleme + cam / metal şangırtısı. */
  s_chandLand(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._t({ wave: 'sine', freq: 110, freqEnd: 28, sweep: 0.4, attack: 0.001, decay: 0.25, sustain: 0.4, release: 0.25, vol: 0.5 * a });
    this._n({ metallic: true, filter: 'highpass', cutoff: 2600, attack: 0.001, decay: 0.3, sustain: 0.3, release: 0.4, vol: 0.3 * a });
    this._n({ filter: 'lowpass', cutoff: 1600, cutoffEnd: 100, attack: 0.001, decay: 0.2, sustain: 0.3, release: 0.3, vol: 0.3 * a });
  }

  /** Kopuk kablo: kısa "zzt". */
  s_elecSpark(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._n({ filter: 'highpass', cutoff: 4200, attack: 0.001, decay: 0.04, sustain: 0.2, release: 0.04, vol: 0.1 * a });
    this._t({ wave: 'sawtooth', freq: 1800, freqEnd: 600, sweep: 0.05, attack: 0.001, decay: 0.04, sustain: 0.1, release: 0.03, vol: 0.04 * a });
  }

  /** Elektrik gelmeden önce yükselen vızıltı (uyarı). */
  s_elecWarn(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._t({ wave: 'sawtooth', freq: 120, freqEnd: 520, sweep: 0.8, attack: 0.02, decay: 0.7, sustain: 0.4, release: 0.15, vol: 0.09 * a });
    this._n({ filter: 'bandpass', cutoff: 3000, q: 3, attack: 0.02, decay: 0.7, sustain: 0.3, release: 0.1, vol: 0.06 * a });
  }

  /** Elektrik boşalır: çatırdayan gürültü + sert vızıltı. */
  s_elecZap(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._n({ filter: 'highpass', cutoff: 2400, attack: 0.001, decay: 0.5, sustain: 0.5, release: 0.4, vol: 0.26 * a });
    this._t({ wave: 'sawtooth', freq: 90, freqEnd: 70, sweep: 0.4, attack: 0.001, decay: 0.5, sustain: 0.5, release: 0.3, vol: 0.18 * a });
    this._t({ wave: 'square', freq: 1400, freqEnd: 400, sweep: 0.2, attack: 0.001, decay: 0.15, sustain: 0.2, release: 0.1, vol: 0.07 * a });
  }

  s_switchClick(e) {
    const a = this._att(e.x);
    if (a <= 0) return;
    this._t({ wave: 'square', freq: 220, freqEnd: 120, sweep: 0.04, attack: 0.001, decay: 0.04, sustain: 0.2, release: 0.03, vol: 0.14 * a });
    this._n({ metallic: true, filter: 'bandpass', cutoff: 2400, q: 4, attack: 0.001, decay: 0.05, sustain: 0.2, release: 0.1, vol: 0.14 * a });
  }
}
