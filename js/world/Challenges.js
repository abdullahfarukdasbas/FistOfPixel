// Özellik 7: Bölüm Meydan Okumaları (Zorluk Seçimi'nden bağımsız, her bölümde 2-3 görev).
// Veri tek tablodadır: bölüm kimliği → [{ id, text, kind, param, reward:{ gold? | costume? } }].
// ChallengeTracker bölüm boyunca EventBus olaylarını sayar; bölüm bitince değerlendirilir
// (kayıt: save.challenges = { bölüm: [tamamlanan kimlikler] }, ödül yalnız ilk tamamlamada).
//
// Türler (kind) ve param şekilleri:
//   noweapon  param: yok            yakın dövüş silahı ve atılır silah kullanmadan bitir
//   combo     param: N              ComboTracker en yüksek kombo >= N
//   envko     param: N              N düşmanı ortamla KO et ('enemy:envko', her tür)
//   envkind   param: {kinds[],n}    belirli ortam öğeleriyle (varil=barrel/blast, avize=chandelier, elektrik=electric, çukur=pit) N KO
//   nohit     param: N              bölümü en fazla N hasar alarak bitir (0 = hasarsız)
//   arenahit  param: arenaId        o arenayı/pusuyu hasar almadan geç
//   time      param: saniye         bu sürenin altında bitir
//   kills     param: {type,n}       belirli düşman türünden N tane yen
//   miniboss  param: N              mini boss'u yen; ona en az N vuruşu silahla (yakın dövüş silahı / atılır) yap

import { bus } from '../core/EventBus.js';

export const CHALLENGE_KINDS = Object.freeze(['noweapon', 'combo', 'envko', 'envkind', 'nohit', 'arenahit', 'time', 'kills', 'miniboss']);

const c = (id, text, kind, param, reward) => Object.freeze({ id, text, kind, param, reward: Object.freeze(reward) });

export const CHALLENGES = Object.freeze({
  village: [
    c('v_noweapon', 'SILAHSIZ BITIR', 'noweapon', 0, { gold: 120 }),
    c('v_thug', '8 HAYDUT YEN', 'kills', { type: 'thug', n: 8 }, { gold: 100 }),
    c('v_combo', '6 KOMBO YAP', 'combo', 6, { gold: 100 }),
  ],
  castle: [
    c('c_chand', 'AVIZEYLE 1 DUSMAN KO', 'envkind', { kinds: ['chandelier'], n: 1 }, { gold: 150 }),
    c('c_guard', 'GARDIYAN ODASI HASARSIZ', 'arenahit', 'guardRoom', { gold: 150 }),
    c('c_time', '5:00 ALTINDA BITIR', 'time', 300, { gold: 120 }),
  ],
  sewer: [
    c('s_electric', 'ELEKTRIKLI SUYLA 1 KO', 'envkind', { kinds: ['electric'], n: 1 }, { gold: 150 }),
    c('s_gunner', '4 NISANCI YEN', 'kills', { type: 'gunner', n: 4 }, { gold: 120 }),
    c('s_nohit', 'EN FAZLA 6 HASAR AL', 'nohit', 6, { gold: 150 }),
  ],
  forest: [
    c('f_envko', '2 DUSMANI ORTAMLA KO', 'envko', 2, { gold: 150 }),
    c('f_ninja', '4 NINJA YEN', 'kills', { type: 'ninja', n: 4 }, { gold: 130 }),
    c('f_combo', '8 KOMBO YAP', 'combo', 8, { gold: 140 }),
  ],
  train: [
    c('t_barrel', 'VARILLE 2 DUSMAN KO', 'envkind', { kinds: ['barrel', 'blast'], n: 2 }, { gold: 150 }),
    c('t_noweapon', 'SILAHSIZ BITIR', 'noweapon', 0, { gold: 150 }),
    c('t_time', '3:30 ALTINDA BITIR', 'time', 210, { gold: 130 }),
  ],
  factory: [
    c('fa_mini', 'USTABASI SILAHLA YEN', 'miniboss', 3, { gold: 220 }),
    c('fa_envko', '3 DUSMANI ORTAMLA KO', 'envko', 3, { gold: 160 }),
    c('fa_combo', '10 KOMBO YAP', 'combo', 10, { gold: 160 }),
  ],
  skytower: [
    c('sk_ninja', '6 NINJA YEN', 'kills', { type: 'ninja', n: 6 }, { gold: 170 }),
    c('sk_combo', '10 KOMBO YAP', 'combo', 10, { gold: 160 }),
    c('sk_noweapon', 'SILAHSIZ BITIR', 'noweapon', 0, { gold: 180 }),
  ],
  citadel: [
    c('ci_chand', 'AVIZEYLE 1 DUSMAN KO', 'envkind', { kinds: ['chandelier'], n: 1 }, { gold: 180 }),
    c('ci_trial', 'SINAV 3 HASARSIZ', 'arenahit', 'trial3', { gold: 180 }),
    c('ci_time', '5:30 ALTINDA BITIR', 'time', 330, { gold: 150 }),
  ],
  desert: [
    c('d_bomber', '6 BOMBACI YEN', 'kills', { type: 'bomber', n: 6 }, { gold: 190 }),
    c('d_barrel', 'VARILLE 2 DUSMAN KO', 'envkind', { kinds: ['barrel', 'blast'], n: 2 }, { gold: 190 }),
    c('d_time', '5:00 ALTINDA BITIR', 'time', 300, { gold: 170 }),
  ],
  harbor: [
    c('h_mini', 'VINC ROBOTU SILAHLA YEN', 'miniboss', 3, { gold: 240 }),
    c('h_electric', 'ELEKTRIKLI SUYLA 1 KO', 'envkind', { kinds: ['electric'], n: 1 }, { gold: 200 }),
    c('h_drone', '4 DRON YEN', 'kills', { type: 'drone', n: 4 }, { gold: 190 }),
  ],
  glacier: [
    c('g_mini', 'KOMUTANI SILAHLA YEN', 'miniboss', 3, { gold: 250 }),
    c('g_nohit', 'EN FAZLA 5 HASAR AL', 'nohit', 5, { gold: 220 }),
    c('g_combo', '12 KOMBO YAP', 'combo', 12, { gold: 200 }),
  ],
  neoncity: [
    c('n_envko', '3 DUSMANI ORTAMLA KO', 'envko', 3, { costume: 'neon' }),
    c('n_combo', '10 KOMBO YAP', 'combo', 10, { gold: 220 }),
    c('n_time', '3:20 ALTINDA BITIR', 'time', 200, { gold: 220 }),
  ],
  volcano: [
    c('vo_nohit', 'EN FAZLA 3 HASAR AL', 'nohit', 3, { gold: 240 }),
    c('vo_time', '3:00 ALTINDA BITIR', 'time', 180, { gold: 220 }),
    c('vo_envko', '2 DUSMANI ORTAMLA KO', 'envko', 2, { gold: 200 }),
  ],
  biolab: [
    c('b_arena', 'ILK ARENA HASARSIZ', 'arenahit', 'bio1', { gold: 260 }),
    c('b_electric', 'ELEKTRIKLE 2 DUSMAN KO', 'envkind', { kinds: ['electric'], n: 2 }, { gold: 240 }),
    c('b_brute', '2 DEVI YEN', 'kills', { type: 'brute', n: 2 }, { gold: 220 }),
  ],
  station: [
    c('st_chand', 'AVIZEYLE 1 DUSMAN KO', 'envkind', { kinds: ['chandelier'], n: 1 }, { gold: 260 }),
    c('st_ninja', '5 NINJA YEN', 'kills', { type: 'ninja', n: 5 }, { gold: 250 }),
    c('st_noweapon', 'SILAHSIZ BITIR', 'noweapon', 0, { gold: 280 }),
  ],
  omega: [
    c('o_guard', 'KORUMA ARENASI HASARSIZ', 'arenahit', 'omegaGuard', { gold: 320 }),
    c('o_combo', '15 KOMBO YAP', 'combo', 15, { gold: 300 }),
    c('o_brute', '2 DEVI YEN', 'kills', { type: 'brute', n: 2 }, { gold: 280 }),
  ],
  // Gizli bonus bölümler (Özellik 9): LevelList.BONUS_LEVELS
  bonus1: [
    c('bo1_combo', '12 KOMBO YAP', 'combo', 12, { gold: 300 }),
    c('bo1_time', '1:45 ALTINDA BITIR', 'time', 105, { gold: 300 }),
  ],
  bonus2: [
    c('bo2_arena', 'SON ARENA HASARSIZ', 'arenahit', 'omegaSim', { gold: 400 }),
    c('bo2_nohit', 'EN FAZLA 8 HASAR AL', 'nohit', 8, { gold: 350 }),
  ],
});

/** Bölümün görevleri (bilinmeyen bölüm → boş liste). */
export function challengesFor(levelId) {
  return CHALLENGES[levelId] || [];
}

/** Bir görevi kimliğinden bulur (tüm bölümlerde). */
export function findChallenge(id) {
  for (const list of Object.values(CHALLENGES)) {
    for (const ch of list) if (ch.id === id) return ch;
  }
  return null;
}

/** Ödül metni: '+150 ALTIN' veya 'YENI KOSTUM'. */
export function rewardText(reward) {
  if (reward && reward.costume) return 'KOSTUM';
  return `+${reward && reward.gold ? reward.gold : 0} ALTIN`;
}

/**
 * Bölüm boyunca olayları sayar. `src` canlı kaynaklar sağlar: { combo(): number, time(): number }.
 * Dinleyiciler `ctx` bağlamıyla eklenir (sahne çıkınca bus.offContext(ctx) hepsini kaldırır).
 */
export class ChallengeTracker {
  constructor(levelId, ctx, src = {}) {
    this.levelId = levelId;
    this.defs = challengesFor(levelId);
    this.ctx = ctx;
    this.src = src;
    this.weaponUsed = false;
    this.hits = 0;
    this.comboBest = 0;
    this.envKo = 0;
    this.envKinds = {};
    this.kills = {};
    this.arenas = {};         // id → { started, cleared, hurt }
    this.miniDown = false;
    this.miniWeaponHits = 0;
    this._bind();
  }

  _bind() {
    const on = (ev, fn) => bus.on(ev, fn, this.ctx);
    on('melee:hit', (e) => {
      this.weaponUsed = true;
      if (e && e.target && e.target.isMiniBoss) this.miniWeaponHits++;
    });
    on('player:shoot', () => { this.weaponUsed = true; });
    on('combat:hit', (h) => {
      const s = h && h.source;
      if (s && s.isProjectile && s.team === 'player' && h.target && h.target.isMiniBoss) this.miniWeaponHits++;
    });
    on('player:hurt', () => {
      this.hits++;
      for (const a of Object.values(this.arenas)) if (a.started && !a.cleared) a.hurt = true;
    });
    on('combo:end', (e) => { if (e && e.count > this.comboBest) this.comboBest = e.count; });
    on('enemy:envko', (e) => {
      this.envKo++;
      const k = e && e.kind ? e.kind : 'other';
      this.envKinds[k] = (this.envKinds[k] || 0) + 1;
    });
    on('enemy:dead', (e) => {
      if (e && e.type) this.kills[e.type] = (this.kills[e.type] || 0) + 1;
    });
    on('arena:start', (e) => {
      const id = e && e.arena && e.arena.id;
      if (id) this.arenas[id] = { started: true, cleared: false, hurt: false };
    });
    on('arena:clear', (e) => {
      const id = e && e.arena && e.arena.id;
      if (id && this.arenas[id]) this.arenas[id].cleared = true;
    });
    on('miniboss:defeated', () => { this.miniDown = true; });
  }

  /** Şu ana kadarki en yüksek kombo (biten kombolar + açık kombo). */
  bestCombo() {
    const live = this.src.combo ? this.src.combo() : 0;
    return Math.max(this.comboBest, live || 0);
  }

  _time() {
    return this.src.time ? this.src.time() : 0;
  }

  _envKindCount(kinds) {
    let n = 0;
    for (const k of kinds) n += this.envKinds[k] || 0;
    return n;
  }

  /**
   * Görevin durumu: { done, failed, progress }.
   * @param {boolean} final  bölüm bitti mi (süre / silahsız / hasar görevleri yalnız o zaman "tamam" olur)
   */
  status(i, final = false) {
    const d = this.defs[i];
    if (!d) return { done: false, failed: false, progress: '' };
    const p = d.param;
    switch (d.kind) {
      case 'noweapon':
        return { done: final && !this.weaponUsed, failed: this.weaponUsed, progress: '' };
      case 'combo': {
        const b = this.bestCombo();
        return { done: b >= p, failed: false, progress: `${Math.min(b, p)}/${p}` };
      }
      case 'envko':
        return { done: this.envKo >= p, failed: false, progress: `${Math.min(this.envKo, p)}/${p}` };
      case 'envkind': {
        const n = this._envKindCount(p.kinds);
        return { done: n >= p.n, failed: false, progress: `${Math.min(n, p.n)}/${p.n}` };
      }
      case 'nohit':
        return { done: final && this.hits <= p, failed: this.hits > p, progress: `${this.hits}/${p}` };
      case 'arenahit': {
        const a = this.arenas[p];
        return { done: !!(a && a.cleared && !a.hurt), failed: !!(a && a.hurt), progress: '' };
      }
      case 'time': {
        const t = this._time();
        return { done: final && t <= p, failed: t > p, progress: '' };
      }
      case 'kills': {
        const n = this.kills[p.type] || 0;
        return { done: n >= p.n, failed: false, progress: `${Math.min(n, p.n)}/${p.n}` };
      }
      case 'miniboss':
        return { done: this.miniDown && this.miniWeaponHits >= p, failed: this.miniDown && this.miniWeaponHits < p, progress: `${Math.min(this.miniWeaponHits, p)}/${p}` };
      default:
        return { done: false, failed: false, progress: '' };
    }
  }

  /** Bölüm sonu: tüm görevlerin kesin sonucu [{ def, done }]. */
  finish() {
    return this.defs.map((def, i) => ({ def, done: this.status(i, true).done }));
  }
}
