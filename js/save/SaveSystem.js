// localStorage tabanlı kayıt sistemi (version: 1 — geriye dönük tam uyumlu).
//
// Şema:
// {
//   version: 1,
//   highScore: number, bestCombo: number,
//   selectedCharacter: 'rook' | 'kira' | 'titan',
//   survivalBestWave: number,
//   survivalBestScore: number,
//   bossRushBestTime: number | null,
//   settings: { crt, musicVolume, sfxVolume, muted, screenShake, difficulty, lang },
//   unlocked: { [levelId]: carry },
//   skills: { rook|kira|titan: { xp, level (1..19), nodes: [Yetenek Ağacı düğüm kimlikleri] } },
//   crystals: { [levelId]: bit maskesi 0..7 (bölüm başına 3 Piksel Kristali) },
//   progress: null | {
//     level: LevelList kimliklerinden biri (16 bölüm),
//     carry: { character?, gold, upgrades:{hp,melee,ranged,crit}, ammo:{knife,shuriken,pistol,plasma}, weaponIndex, score },
//     runStats: { levels: [...] },
//     savedAt: number
//   }
// }

import { CONFIG } from '../config.js';
import { LEVELS as LEVEL_LIST, BONUS_LEVELS } from '../world/LevelList.js';
import { skillTree, skillNode, xpToNext, earnedPoints, spentPoints } from '../skills/SkillDefs.js';
import { CHALLENGES, challengesFor } from '../world/Challenges.js';
import { LANGS, t } from '../core/i18n.js';

export const SAVE_VERSION = 1;
/** Ana kampanya bölümleri (toplam yıldız / kristal, Kâbus sırası bunlardan hesaplanır). */
const MAIN_IDS = LEVEL_LIST.map((l) => l.id);
const BONUS_IDS = BONUS_LEVELS.map((l) => l.id);
/** Kayıtta geçerli tüm bölüm kimlikleri (kristal / yıldız / görev kayıtları bonusları da kabul eder). */
const LEVELS = [...MAIN_IDS, ...BONUS_IDS];
const CHAR_IDS = Object.keys(CONFIG.CHARACTERS);
const SK = CONFIG.SKILLS;

function defaultSkills() {
  const out = {};
  for (const id of CHAR_IDS) out[id] = { xp: 0, level: 1, nodes: [] };
  return out;
}

/**
 * Yetenek Ağacı kaydı: { [karakter]: { xp, level, nodes:[düğüm kimliği] } }.
 * Önkoşulu açık olmayan, bilinmeyen veya YP'yi aşan düğümler ağaç sırasıyla elenir.
 */
function cleanSkills(s) {
  const out = defaultSkills();
  if (!isObj(s)) return out;
  for (const id of CHAR_IDS) {
    const c = s[id];
    if (!isObj(c)) continue;
    const level = int(c.level, 1, SK.MAX_LEVEL, 1);
    const xp = level >= SK.MAX_LEVEL ? 0 : int(c.xp, 0, xpToNext(level) - 1, 0);
    const want = Array.isArray(c.nodes) ? c.nodes : [];
    const nodes = [];
    let budget = earnedPoints(level);
    for (const n of skillTree(id)) {
      if (!want.includes(n.id)) continue;
      if (n.requires && !nodes.includes(n.requires)) continue;
      if (n.cost > budget) continue;
      budget -= n.cost;
      nodes.push(n.id);
    }
    out[id] = { xp, level, nodes };
  }
  return out;
}

export function defaultSettings() {
  return { crt: true, musicVolume: 0.6, sfxVolume: 0.8, muted: false, screenShake: true, difficulty: 'normal', lang: null };
}

function defaultData() {
  return {
    version: SAVE_VERSION,
    highScore: 0,
    bestCombo: 0,
    selectedCharacter: 'rook',
    survivalBestWave: 0,
    survivalBestScore: 0,
    bossRushBestTime: null,
    settings: defaultSettings(),
    progress: null,
    unlocked: {},
    skills: defaultSkills(),
    crystals: {},
    stars: {},
    rescued: { hasan: false, ayse: false, osman: false },
    perks: { shopDiscount: 0, crystalCompass: false },
    challenges: {},
    costumes: { unlocked: [], selected: {} },
    campaignDone: false,
    bonusDone: {},
    nightmare: defaultNightmare(),
    achievements: defaultAchievements(),
  };
}

/** Başarımlar: açılanlar { id: true }, sayaçlar { anahtar: n }, alınan güç türleri. */
function defaultAchievements() {
  return { unlocked: {}, counters: {}, powers: [] };
}

function cleanAchievements(a) {
  const out = defaultAchievements();
  if (!isObj(a)) return out;
  if (isObj(a.unlocked)) for (const [k, v] of Object.entries(a.unlocked)) if (v === true && /^[a-zA-Z0-9_]{1,24}$/.test(k)) out.unlocked[k] = true;
  if (isObj(a.counters)) for (const [k, v] of Object.entries(a.counters)) if (/^[a-zA-Z0-9_]{1,24}$/.test(k) && Number.isFinite(v)) out.counters[k] = Math.max(0, Math.min(1e9, Math.floor(v)));
  if (Array.isArray(a.powers)) out.powers = [...new Set(a.powers.filter((x) => CONFIG.POWERUPS.ORDER.includes(x)))];
  return out;
}

function defaultNightmare() {
  return { unlocked: [MAIN_IDS[0]], done: [], stars: {} };
}

/** Bonus bölüm tamamlandı işaretleri: { bonus1: true, ... } */
function cleanBonusDone(b) {
  const out = {};
  if (!isObj(b)) return out;
  for (const id of BONUS_IDS) if (b[id] === true) out[id] = true;
  return out;
}

/**
 * Kâbus kampanyası ilerlemesi (normal ilerlemeden AYRI): unlocked = açık bölümler, done = bitenler,
 * stars = bölüm yıldız maskeleri. Bitmiş her bölümün sonraki bölümü açık sayılır; ilk bölüm her zaman açık.
 */
function cleanNightmare(n) {
  const out = defaultNightmare();
  if (!isObj(n)) return out;
  const pick = (a) => (Array.isArray(a) ? [...new Set(a.filter((x) => MAIN_IDS.includes(x)))] : []);
  out.done = pick(n.done);
  out.unlocked = [...new Set([MAIN_IDS[0], ...pick(n.unlocked)])];
  for (const id of out.done) {
    if (!out.unlocked.includes(id)) out.unlocked.push(id);
    const nx = MAIN_IDS[MAIN_IDS.indexOf(id) + 1];
    if (nx && !out.unlocked.includes(nx)) out.unlocked.push(nx);
  }
  if (isObj(n.stars)) {
    for (const id of MAIN_IDS) {
      const m = Number.isFinite(n.stars[id]) ? Math.floor(n.stars[id]) & 7 : 0;
      if (m) out.stars[id] = m;
    }
  }
  return out;
}

const COSTUME_IDS = CONFIG.COSTUMES.ORDER;

/** Meydan okuma kaydı: { [bölüm]: [tamamlanan kimlikler] } — bilinmeyen bölüm / kimlik elenir, tekrarlar silinir. */
function cleanChallenges(c) {
  const out = {};
  if (!isObj(c)) return out;
  for (const id of LEVELS) {
    if (!Array.isArray(c[id])) continue;
    const valid = challengesFor(id).map((d) => d.id);
    const ids = [...new Set(c[id].filter((x) => valid.includes(x)))];
    if (ids.length) out[id] = ids;
  }
  return out;
}

/** Kostüm kaydı: { unlocked:[kimlik], selected:{ karakter: kimlik } }. */
function cleanCostumes(c) {
  const out = { unlocked: [], selected: {} };
  if (!isObj(c)) return out;
  if (Array.isArray(c.unlocked)) out.unlocked = [...new Set(c.unlocked.filter((x) => COSTUME_IDS.includes(x)))];
  if (isObj(c.selected)) {
    for (const ch of CHAR_IDS) if (COSTUME_IDS.includes(c.selected[ch])) out.selected[ch] = c.selected[ch];
  }
  return out;
}

const FRIEND_IDS = ['hasan', 'ayse', 'osman'];

/**
 * Kurtarılan köylüler. Alan yoksa (eski kayıt) boş varsayılır; ancak köy (1. bölüm) zaten bitmişse
 * (2. bölüm açık) çıkış için üç kafes de kırılmış demektir → üçü de kurtarılmış sayılır.
 */
function cleanRescued(r, unlocked) {
  const out = { hasan: false, ayse: false, osman: false };
  if (isObj(r)) for (const id of FRIEND_IDS) out[id] = r[id] === true;
  if (isObj(unlocked) && unlocked[LEVELS[1]] !== undefined) for (const id of FRIEND_IDS) out[id] = true;
  return out;
}

/** Kalıcı faydalar: shopDiscount 0 (yok) | 1 (%20) | 2 (%25), crystalCompass bool. */
function cleanPerks(p) {
  const d = { shopDiscount: 0, crystalCompass: false };
  if (!isObj(p)) return d;
  return { shopDiscount: int(p.shopDiscount, 0, 2, 0), crystalCompass: p.crystalCompass === true };
}

/** Piksel Kristalleri: { [bölüm]: bit maskesi (bit i = i. kristal alındı) } */
function cleanCrystals(c) {
  const out = {};
  if (!c || typeof c !== 'object' || Array.isArray(c)) return out;
  for (const id of LEVELS) {
    const m = Number.isFinite(c[id]) ? Math.floor(c[id]) & 7 : 0;
    if (m) out[id] = m;
  }
  return out;
}

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v, min, max, def) => (Number.isFinite(v) ? Math.max(min, Math.min(max, Math.floor(v))) : def);
const num = (v, min, max, def) => (Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : def);
const cleanChar = (v) => (CHAR_IDS.includes(v) ? v : 'rook');

function cleanSettings(s) {
  const d = defaultSettings();
  if (!isObj(s)) return d;
  return {
    crt: typeof s.crt === 'boolean' ? s.crt : d.crt,
    musicVolume: num(s.musicVolume, 0, 1, d.musicVolume),
    sfxVolume: num(s.sfxVolume, 0, 1, d.sfxVolume),
    muted: typeof s.muted === 'boolean' ? s.muted : d.muted,
    screenShake: typeof s.screenShake === 'boolean' ? s.screenShake : d.screenShake,
    difficulty: CONFIG.DIFFICULTY_MODES[s.difficulty] ? s.difficulty : d.difficulty,   // F5 zorluk modu
    lang: LANGS.includes(s.lang) ? s.lang : d.lang,   // 'tr' | 'en' | null (null = tarayici dilinden sec)
  };
}

function cleanCarry(c) {
  if (!isObj(c)) return null;
  const up = isObj(c.upgrades) ? c.upgrades : {};
  const am = isObj(c.ammo) ? c.ammo : {};
  const S = CONFIG.SHOP.UPGRADES;
  const out = {
    gold: int(c.gold, 0, 99999, 0),
    upgrades: {
      hp: int(up.hp, 0, S.hp.length, 0),
      melee: int(up.melee, 0, S.melee.length, 0),
      ranged: int(up.ranged, 0, S.ranged.length, 0),
      crit: int(up.crit, 0, S.crit.length, 0),
    },
    ammo: {
      knife: int(am.knife, 0, 99, 0),
      shuriken: int(am.shuriken, 0, 99, 0),
      pistol: int(am.pistol, 0, 99, 0),
      plasma: int(am.plasma, 0, 99, 0),
    },
    weaponIndex: int(c.weaponIndex, 0, 3, 0),
    score: int(c.score, 0, 99999999, 0),
  };
  if (CHAR_IDS.includes(c.character)) out.character = c.character;
  return out;
}

function cleanRunStats(rs) {
  if (!isObj(rs) || !Array.isArray(rs.levels)) return { levels: [] };
  const levels = [];
  for (const l of rs.levels.slice(0, 16)) {
    if (!isObj(l)) continue;
    levels.push({
      id: LEVELS.includes(l.id) ? l.id : 'village',
      time: num(l.time, 0, 1e6, 0),
      kills: int(l.kills, 0, 1e5, 0),
      gold: int(l.gold, 0, 1e6, 0),
      secrets: int(l.secrets, 0, 99, 0),
      secretsTotal: int(l.secretsTotal, 0, 99, 0),
      bestCombo: int(l.bestCombo, 0, 1e5, 0),
      score: int(l.score, 0, 1e8, 0),
    });
  }
  return { levels };
}

function cleanProgress(p) {
  if (!isObj(p) || !LEVELS.includes(p.level)) return null;
  return {
    level: p.level,
    carry: cleanCarry(p.carry),
    runStats: cleanRunStats(p.runStats),
    savedAt: int(p.savedAt, 0, Number.MAX_SAFE_INTEGER, 0),
  };
}

function cleanUnlocked(u) {
  const out = {};
  if (!isObj(u)) return out;
  for (const id of LEVELS) {
    if (u[id] !== undefined) out[id] = cleanCarry(u[id]) || cleanCarry({});
  }
  return out;
}

function cleanBestTime(v) {
  if (!Number.isFinite(v) || v <= 0) return null;
  return Math.min(359999, Math.round(v * 1000) / 1000);
}

/** Ham JSON'u doğrular; geçersizse null. Eski v1 kayıtlarını silmeden yeni alanları varsayılanlarla tamamlar. */
export function validate(raw) {
  if (!isObj(raw) || raw.version !== SAVE_VERSION) return null;
  const data = {
    version: SAVE_VERSION,
    highScore: int(raw.highScore, 0, 99999999, 0),
    bestCombo: int(raw.bestCombo, 0, 99999, 0),
    selectedCharacter: cleanChar(raw.selectedCharacter),
    survivalBestWave: int(raw.survivalBestWave, 0, 99999, 0),
    survivalBestScore: int(raw.survivalBestScore, 0, 99999999, 0),
    bossRushBestTime: cleanBestTime(raw.bossRushBestTime),
    settings: cleanSettings(raw.settings),
    progress: cleanProgress(raw.progress),
    unlocked: cleanUnlocked(raw.unlocked),
    skills: cleanSkills(raw.skills),
    crystals: cleanCrystals(raw.crystals),
    stars: cleanCrystals(raw.stars),
    rescued: null,
    perks: cleanPerks(raw.perks),
    challenges: cleanChallenges(raw.challenges),
    costumes: cleanCostumes(raw.costumes),
    campaignDone: raw.campaignDone === true,
    bonusDone: cleanBonusDone(raw.bonusDone),
    nightmare: cleanNightmare(raw.nightmare),
    achievements: cleanAchievements(raw.achievements),
  };
  if (data.progress && !data.unlocked[data.progress.level]) {
    data.unlocked[data.progress.level] = data.progress.carry || cleanCarry({});
  }
  data.rescued = cleanRescued(raw.rescued, data.unlocked);
  return data;
}

export class SaveSystem {
  constructor(key = CONFIG.STORAGE_KEY) {
    this.key = key;
    this.data = this._load();
  }

  _storage() {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }

  _load() {
    const ls = this._storage();
    if (!ls) return defaultData();
    let data = null;
    let raw = null;
    try {
      raw = ls.getItem(this.key);
      if (raw) data = validate(JSON.parse(raw));
    } catch {
      data = null;
    }
    if (!data) {
      data = defaultData();
      try {
        const old = ls.getItem(CONFIG.SETTINGS_KEY);
        if (old) data.settings = cleanSettings(JSON.parse(old));
      } catch {
        data.settings = defaultSettings();
      }
      this.data = data;
      if (raw !== null) this.flush();
    }
    return data;
  }

  /** Kaydı diske yazar. */
  flush() {
    const ls = this._storage();
    if (!ls) return false;
    try {
      ls.setItem(this.key, JSON.stringify(this.data));
      return true;
    } catch {
      return false;
    }
  }

  // ---------------- Ayarlar & Karakter Seçimi ----------------

  get settings() {
    return this.data.settings;
  }

  saveSettings(settings) {
    this.data.settings = cleanSettings(settings);
    this.flush();
  }

  get selectedCharacter() {
    return cleanChar(this.data.selectedCharacter);
  }

  setCharacter(id) {
    this.data.selectedCharacter = cleanChar(id);
    this.flush();
  }

  // ---------------- Yetenek Ağacı ----------------

  /** Karakterin canlı yetenek kaydı { xp, level, nodes }. */
  skillState(charId) {
    const id = cleanChar(charId);
    if (!isObj(this.data.skills)) this.data.skills = defaultSkills();
    if (!this.data.skills[id]) this.data.skills[id] = { xp: 0, level: 1, nodes: [] };
    return this.data.skills[id];
  }

  /** Açılmış düğüm kimlikleri (kopya). */
  skillNodes(charId) {
    return [...this.skillState(charId).nodes];
  }

  /** Harcanabilir Yetenek Puanı. */
  skillPoints(charId) {
    const s = this.skillState(charId);
    return earnedPoints(s.level) - spentPoints(cleanChar(charId), s.nodes);
  }

  /**
   * XP ekler; seviye atlanırsa kaydı diske yazar.
   * @returns {number} kazanılan seviye sayısı
   */
  addXp(charId, amount) {
    const s = this.skillState(charId);
    if (!Number.isFinite(amount) || amount <= 0 || s.level >= SK.MAX_LEVEL) return 0;
    s.xp += Math.round(amount);
    let gained = 0;
    while (s.level < SK.MAX_LEVEL && s.xp >= xpToNext(s.level)) {
      s.xp -= xpToNext(s.level);
      s.level++;
      gained++;
    }
    if (s.level >= SK.MAX_LEVEL) s.xp = 0;
    if (gained > 0) this.flush();
    return gained;
  }

  /** 'ok' | 'owned' | 'locked' (önkoşul) | 'points' (YP yetersiz) | 'unknown' */
  canUnlockSkill(charId, nodeId) {
    const node = skillNode(cleanChar(charId), nodeId);
    if (!node) return 'unknown';
    const s = this.skillState(charId);
    if (s.nodes.includes(nodeId)) return 'owned';
    if (node.requires && !s.nodes.includes(node.requires)) return 'locked';
    if (this.skillPoints(charId) < node.cost) return 'points';
    return 'ok';
  }

  unlockSkill(charId, nodeId) {
    if (this.canUnlockSkill(charId, nodeId) !== 'ok') return false;
    this.skillState(charId).nodes.push(nodeId);
    this.flush();
    return true;
  }

  /** Tüm düğümleri kapatır, puanlar iade edilir (seviye / XP korunur). */
  resetSkills(charId) {
    this.skillState(charId).nodes = [];
    this.flush();
  }

  // ---------------- Piksel Kristalleri ----------------

  crystalMask(levelId) {
    if (!this.data.crystals || typeof this.data.crystals !== 'object') this.data.crystals = {};
    return this.data.crystals[levelId] || 0;
  }

  /** Kristal sayısı (0..3). */
  crystalCount(levelId) {
    const m = this.crystalMask(levelId);
    return (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);
  }

  /** Kristali kalıcı olarak kaydeder (ölünce de kaybolmaz). Yeni alındıysa true. */
  collectCrystal(levelId, index) {
    if (!LEVELS.includes(levelId) || index < 0 || index > 2) return false;
    const m = this.crystalMask(levelId);
    const bit = 1 << index;
    if (m & bit) return false;
    this.data.crystals[levelId] = m | bit;
    this.flush();
    return true;
  }

  // ---------------- Özellik 6: kurtarılan köylüler ve kalıcı faydalar ----------------

  isRescued(id) {
    return !!(isObj(this.data.rescued) && this.data.rescued[id] === true);
  }

  /** Köyde kafesi kırılan köylüyü kalıcı kaydeder. Yeni kurtarıldıysa true. */
  rescue(id) {
    if (!FRIEND_IDS.includes(id) || this.isRescued(id)) return false;
    if (!isObj(this.data.rescued)) this.data.rescued = cleanRescued(null, null);
    this.data.rescued[id] = true;
    this.flush();
    return true;
  }

  get perks() {
    if (!isObj(this.data.perks)) this.data.perks = cleanPerks(null);
    return this.data.perks;
  }

  /** Dükkân indirimi oranı (0 | 0.20 | 0.25). */
  shopDiscount() {
    const FP = CONFIG.FRIEND_PERKS;
    const t = this.perks.shopDiscount;
    return t >= 2 ? FP.HASAN_DISCOUNT + FP.HASAN_BONUS : t === 1 ? FP.HASAN_DISCOUNT : 0;
  }

  /**
   * Kurtarılmış bir yan karakterle karşılaşınca faydayı açar.
   * @returns {string|null} yeni açılan faydanın bildirim metni (zaten açıksa / kurtarılmamışsa null)
   */
  meetFriend(id, levelId) {
    if (!this.isRescued(id)) return null;
    const FP = CONFIG.FRIEND_PERKS;
    const pk = this.perks;
    let msg = null;
    if (id === 'hasan') {
      if (pk.shopDiscount === 0) {
        pk.shopDiscount = levelId === FP.HASAN_BONUS_LEVEL ? 2 : 1;
        msg = pk.shopDiscount === 2
          ? t('HASAN: DUKKANLARDA %{p} INDIRIM!', { p: Math.round((FP.HASAN_DISCOUNT + FP.HASAN_BONUS) * 100) })
          : t('HASAN: DUKKANLARDA %{p} INDIRIM!', { p: Math.round(FP.HASAN_DISCOUNT * 100) });
      } else if (pk.shopDiscount === 1 && levelId === FP.HASAN_BONUS_LEVEL) {
        pk.shopDiscount = 2;
        msg = t('HASAN: EK %{b}! TOPLAM %{p} INDIRIM!', { b: Math.round(FP.HASAN_BONUS * 100), p: Math.round((FP.HASAN_DISCOUNT + FP.HASAN_BONUS) * 100) });
      }
    } else if (id === 'ayse' && !pk.crystalCompass) {
      pk.crystalCompass = true;
      msg = t('AYSE TEYZE: KRISTAL PUSULASI ACILDI!');
    }
    if (msg) this.flush();
    return msg;
  }

  // ---------------- F4 (S10) Bölüm yıldızları ----------------

  /** Yıldız maskesi: bit0 süre · bit1 3 kristal · bit2 hasarsız (en iyi kayıtlar birleşir). */
  starMask(levelId) {
    if (!this.data.stars || typeof this.data.stars !== 'object') this.data.stars = {};
    return this.data.stars[levelId] || 0;
  }

  starCount(levelId) {
    const m = this.starMask(levelId);
    return (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);
  }

  /** Bölüm sonunda kazanılan yıldızları ekler; yeni yıldız geldiyse true. */
  recordStars(levelId, mask) {
    if (!LEVELS.includes(levelId)) return false;
    const m = this.starMask(levelId);
    const next = m | (mask & 7);
    if (next === m) return false;
    this.data.stars[levelId] = next;
    this.flush();
    return true;
  }

  // ---------------- Özellik 7: Bölüm Meydan Okumaları ----------------

  /** Bölümde tamamlanmış meydan okuma kimlikleri (kopya). */
  challengeDone(levelId) {
    const c = this.data.challenges;
    return isObj(c) && Array.isArray(c[levelId]) ? [...c[levelId]] : [];
  }

  /** Bölümdeki tamamlanan görev sayısı. */
  challengeCount(levelId) {
    return this.challengeDone(levelId).length;
  }

  /**
   * Bölüm sonunda tamamlanan görevleri kaydeder.
   * @returns {string[]} YENİ tamamlananlar (ödül yalnız bunlar için verilir)
   */
  completeChallenges(levelId, ids) {
    if (!LEVELS.includes(levelId)) return [];
    if (!isObj(this.data.challenges)) this.data.challenges = {};
    const valid = challengesFor(levelId).map((d) => d.id);
    const have = this.challengeDone(levelId);
    const fresh = [];
    for (const id of ids) {
      if (valid.includes(id) && !have.includes(id) && !fresh.includes(id)) fresh.push(id);
    }
    if (fresh.length) {
      this.data.challenges[levelId] = [...have, ...fresh];
      this.flush();
    }
    return fresh;
  }

  // ---------------- Özellik 8: kostümler ----------------

  totalStars() {
    return MAIN_IDS.reduce((a, id) => a + this.starCount(id), 0);
  }

  totalCrystals() {
    return MAIN_IDS.reduce((a, id) => a + this.crystalCount(id), 0);
  }

  // ---------------- Özellik 9: gizli bonus bölümler ----------------

  /** Kısım `act`'in 8 bölümündeki toplanmış kristal sayısı (0..24). */
  actCrystals(act) {
    return LEVEL_LIST.filter((l) => l.act === act).reduce((a, l) => a + this.crystalCount(l.id), 0);
  }

  /** Bonus bölüm açık mı: bağlı olduğu Kısım'ın 24 kristali toplanmış olmalı. */
  bonusUnlocked(id) {
    const b = BONUS_LEVELS.find((l) => l.id === id);
    return !!b && this.actCrystals(b.act) >= CONFIG.BONUS.CRYSTALS_NEEDED;
  }

  /** Şu an açık bonus bölüm kimlikleri. */
  bonusUnlocks() {
    return BONUS_IDS.filter((id) => this.bonusUnlocked(id));
  }

  bonusDone(id) {
    return isObj(this.data.bonusDone) && this.data.bonusDone[id] === true;
  }

  /** Bonus bölümü tamamlandı işaretler; ilk kez ise true (ilk tamamlama altın ödülü için). */
  markBonusDone(id) {
    if (!BONUS_IDS.includes(id) || this.bonusDone(id)) return false;
    if (!isObj(this.data.bonusDone)) this.data.bonusDone = {};
    this.data.bonusDone[id] = true;
    this.flush();
    return true;
  }

  // ---------------- Özellik 10: KÂBUS kampanyası (normal ilerlemeden ayrı) ----------------

  _nm() {
    if (!isObj(this.data.nightmare)) this.data.nightmare = defaultNightmare();
    return this.data.nightmare;
  }

  /** Ana kampanya bitti mi (kayıtlı işaret ya da eski kayıtlarda Omega bölümünden kazanılmış yıldız / görev). */
  campaignFinished() {
    const last = MAIN_IDS[MAIN_IDS.length - 1];
    return this.campaignDone || this.starMask(last) > 0 || this.challengeCount(last) > 0;
  }

  /** Kâbus kampanyası açık mı. */
  nightmareOpen() {
    return this.campaignFinished();
  }

  nightmareUnlocked(id) {
    return this._nm().unlocked.includes(id);
  }

  nightmareDone(id) {
    return this._nm().done.includes(id);
  }

  /** Kâbus'ta fethedilen bölüm sayısı. */
  nightmareDoneCount() {
    return this._nm().done.length;
  }

  /** Kâbus tümüyle fethedildi mi (son bölüm bitti). */
  nightmareConquered() {
    return this.nightmareDone(MAIN_IDS[MAIN_IDS.length - 1]);
  }

  nightmareStarMask(id) {
    return this._nm().stars[id] || 0;
  }

  /**
   * Kâbus'ta bölüm bitti: bölümü işaretler, sonrakini açar, yıldızları birleştirir.
   * @returns {{ first: boolean, next: string|null, conquered: boolean }} first: bölüm ilk kez bitti
   */
  completeNightmare(id, starMask = 0) {
    if (!MAIN_IDS.includes(id)) return { first: false, next: null, conquered: false };
    const nm = this._nm();
    const first = !nm.done.includes(id);
    if (first) nm.done.push(id);
    if (!nm.unlocked.includes(id)) nm.unlocked.push(id);
    const next = MAIN_IDS[MAIN_IDS.indexOf(id) + 1] || null;
    if (next && !nm.unlocked.includes(next)) nm.unlocked.push(next);
    const m = (starMask & 7) | (nm.stars[id] || 0);
    if (m) nm.stars[id] = m;
    this.flush();
    return { first, next, conquered: id === MAIN_IDS[MAIN_IDS.length - 1] && first };
  }

  /** Ana kampanya (16. bölümün finali) bitirildi mi. */
  get campaignDone() {
    return this.data.campaignDone === true;
  }

  markCampaignDone() {
    if (this.data.campaignDone === true) return false;
    this.data.campaignDone = true;
    this.flush();
    return true;
  }

  // ---------------- Başarımlar ----------------

  _achv() {
    if (!isObj(this.data.achievements)) this.data.achievements = defaultAchievements();
    return this.data.achievements;
  }

  achievementUnlocked(id) {
    return this._achv().unlocked[id] === true;
  }

  /** Başarımı açar; yeni açıldıysa true. */
  unlockAchievement(id) {
    const a = this._achv();
    if (a.unlocked[id]) return false;
    a.unlocked[id] = true;
    this.flush();
    return true;
  }

  achievementCount() {
    return Object.keys(this._achv().unlocked).length;
  }

  achvCounter(key) {
    return this._achv().counters[key] || 0;
  }

  /** Sayaç artırır (diske yazmaz; AchievementTracker toplu yazar). */
  addAchvCounter(key, n = 1) {
    const c = this._achv().counters;
    c[key] = Math.min(1e9, (c[key] || 0) + n);
    return c[key];
  }

  /** Sayacı en az bu değere çeker (en iyi kombo gibi). */
  maxAchvCounter(key, v) {
    const c = this._achv().counters;
    if (v > (c[key] || 0)) c[key] = Math.floor(v);
    return c[key] || 0;
  }

  /** Alınan güç türünü işaretler; toplam farklı tür sayısını döner. */
  notePower(id) {
    const a = this._achv();
    if (!a.powers.includes(id)) a.powers.push(id);
    return a.powers.length;
  }

  _costumes() {
    if (!isObj(this.data.costumes)) this.data.costumes = cleanCostumes(null);
    return this.data.costumes;
  }

  isCostumeUnlocked(id) {
    return this._costumes().unlocked.includes(id);
  }

  /** Açılma koşulu şu an sağlanıyor mu (kayıttan bağımsız hesap). */
  costumeMet(id) {
    const rule = CONFIG.COSTUMES.UNLOCK[id];
    if (!rule) return false;
    switch (rule.type) {
      case 'stars': return this.totalStars() >= rule.n;
      case 'crystals': return this.totalCrystals() >= rule.n;
      case 'campaign': return this.campaignDone;
      case 'challenge':
        return Object.entries(CHALLENGES).some(([lvl, list]) => {
          const done = this.challengeDone(lvl);
          return list.some((d) => d.reward && d.reward.costume === id && done.includes(d.id));
        });
      default: return false;
    }
  }

  /** Koşulu sağlanan kostümleri açar; YENİ açılanların kimliklerini döndürür. */
  checkCostumes() {
    const cs = this._costumes();
    const fresh = [];
    for (const id of COSTUME_IDS) {
      if (!cs.unlocked.includes(id) && this.costumeMet(id)) {
        cs.unlocked.push(id);
        fresh.push(id);
      }
    }
    if (fresh.length) this.flush();
    return fresh;
  }

  /** Kilitli kostümün koşul yazısı ("10 YILDIZ GEREKLI"). */
  costumeLockText(id) {
    const rule = CONFIG.COSTUMES.UNLOCK[id];
    if (!rule) return '';
    switch (rule.type) {
      case 'stars': return t('{n} YILDIZ GEREKLI', { n: rule.n });
      case 'crystals': return t('{n} KRISTAL GEREKLI', { n: rule.n });
      case 'campaign': return t('HIKAYEYI BITIR');
      case 'challenge': {
        const info = LEVELS.includes(rule.level) ? challengesFor(rule.level).find((d) => d.reward && d.reward.costume === id) : null;
        return info ? t('GOREV: {text}', { text: t(info.text) }) : t('MEYDAN OKUMA GEREKLI');
      }
      default: return '';
    }
  }

  /** Karakterin seçili ve AÇIK kostümü (yoksa null = varsayılan). */
  selectedCostume(charId) {
    const id = this._costumes().selected[cleanChar(charId)];
    return id && this.isCostumeUnlocked(id) ? id : null;
  }

  /** Kostüm seçer (null = varsayılan). Kilitliyse reddeder (false). */
  setCostume(charId, id) {
    const ch = cleanChar(charId);
    const cs = this._costumes();
    if (id === null || id === undefined || id === 'default') delete cs.selected[ch];
    else if (COSTUME_IDS.includes(id) && cs.unlocked.includes(id)) cs.selected[ch] = id;
    else return false;
    this.flush();
    return true;
  }

  // ---------------- Skorlar ve Mod Rekorları ----------------

  get highScore() {
    return this.data.highScore;
  }

  get bestCombo() {
    return this.data.bestCombo;
  }

  get survivalBestWave() {
    return this.data.survivalBestWave;
  }

  get survivalBestScore() {
    return this.data.survivalBestScore;
  }

  get bossRushBestTime() {
    return this.data.bossRushBestTime;
  }

  /** Skor/kombo rekorlarını günceller. Yeni skor rekoru kırıldıysa true. */
  submit(score, combo) {
    let record = false;
    if (Number.isFinite(score) && score > this.data.highScore) {
      this.data.highScore = Math.floor(score);
      record = true;
    }
    if (Number.isFinite(combo) && combo > this.data.bestCombo) this.data.bestCombo = Math.floor(combo);
    this.flush();
    return record;
  }

  /** Sonsuz Hayatta Kalma rekorlarını günceller. Yeni dalga veya skor rekoru kırıldıysa true. */
  submitSurvival(wave, score, combo = 0) {
    let record = false;
    if (Number.isFinite(wave) && Math.floor(wave) > this.data.survivalBestWave) {
      this.data.survivalBestWave = Math.floor(wave);
      record = true;
    }
    if (Number.isFinite(score) && Math.floor(score) > this.data.survivalBestScore) {
      this.data.survivalBestScore = Math.floor(score);
      record = true;
    }
    if (Number.isFinite(score) && Math.floor(score) > this.data.highScore) {
      this.data.highScore = Math.floor(score);
    }
    if (Number.isFinite(combo) && Math.floor(combo) > this.data.bestCombo) {
      this.data.bestCombo = Math.floor(combo);
    }
    this.flush();
    return record;
  }

  /** Boss Rush en iyi bitirme süresini (sn) günceller. Daha kısa sürede bittiyse true. */
  submitBossRush(timeSec, score = 0, combo = 0) {
    let record = false;
    const clean = cleanBestTime(timeSec);
    if (clean !== null && (this.data.bossRushBestTime === null || clean < this.data.bossRushBestTime)) {
      this.data.bossRushBestTime = clean;
      record = true;
    }
    if (Number.isFinite(score) && Math.floor(score) > this.data.highScore) {
      this.data.highScore = Math.floor(score);
    }
    if (Number.isFinite(combo) && Math.floor(combo) > this.data.bestCombo) {
      this.data.bestCombo = Math.floor(combo);
    }
    this.flush();
    return record;
  }

  // ---------------- Aktif oyun ilerlemesi ----------------

  get progress() {
    return this.data.progress;
  }

  get hasProgress() {
    return !!this.data.progress;
  }

  saveProgress(level, carry, runStats) {
    const p = cleanProgress({ level, carry, runStats, savedAt: Date.now() });
    if (!p) return;
    this.data.progress = p;
    const prev = this.data.unlocked[level];
    const sum = (c) => (c ? Object.values(c.upgrades).reduce((a, b) => a + b, 0) : -1);
    if (!prev || sum(p.carry) >= sum(prev)) this.data.unlocked[level] = { ...p.carry, score: 0 };
    this.flush();
  }

  // ---------------- Bölüm seçimi ----------------

  isUnlocked(level) {
    return !!this.data.unlocked[level];
  }

  get unlockedCount() {
    return Object.keys(this.data.unlocked).length;
  }

  unlockedCarry(level) {
    const c = this.data.unlocked[level];
    return c ? JSON.parse(JSON.stringify(c)) : null;
  }

  clearProgress() {
    this.data.progress = null;
    this.flush();
  }

  reset() {
    this.data = defaultData();
    this.flush();
  }
}
