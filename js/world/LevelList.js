// Kampanya bölüm listesi (16 bölümlük 2 Kısımlı kampanya: Kısım 1 = 1–8, Kısım 2 = 9–16).
// Sıra, kayıt sistemi, bölüm seçimi, müzik ve bölüm numaraları bu tek tablodan okunur.
// Paket D ile tüm 16 bölüm (Volkanik Maden, Biyo-Laboratuvar, Uzay İstasyonu, Omega Reaktör) tamamlandı.

export const MAX_LEVELS = 16;

export const LEVELS = [
  // ---------------- KISIM 1 (Bölüm 1–8) ----------------
  { id: 'village', num: 1, act: 1, name: 'KOY BASKINI', music: 'village', seed: 7, built: true },
  { id: 'castle', num: 2, act: 1, name: 'KALE ICI', music: 'castle', seed: 31, built: true },
  { id: 'sewer', num: 3, act: 1, name: 'YERALTI KANALIZASYONU', music: 'sewer', seed: 53, built: true, crystals: 3 },
  { id: 'forest', num: 4, act: 1, name: 'SISLI ORMAN', music: 'forest', seed: 71, built: true },
  { id: 'train', num: 5, act: 1, name: 'ZIRHLI TREN', music: 'train', seed: 97, built: true },
  { id: 'factory', num: 6, act: 1, name: 'DEMIR FABRIKA', music: 'factory', seed: 101, built: true },
  { id: 'skytower', num: 7, act: 1, name: 'GOKYUZU KULESI', music: 'skytower', seed: 113, built: true },
  { id: 'citadel', num: 8, act: 1, name: 'IMPARATORLUK KALESI', music: 'citadel', seed: 127, built: true },
  // ---------------- KISIM 2 (Bölüm 9–16) ----------------
  { id: 'desert', num: 9, act: 2, name: 'COL HARABELERI', music: 'desert', seed: 139, built: true },
  { id: 'harbor', num: 10, act: 2, name: 'GECE LIMANI', music: 'harbor', seed: 149, built: true },
  { id: 'glacier', num: 11, act: 2, name: 'BUZUL ZIRVESI', music: 'glacier', seed: 163, built: true, crystals: 3 },
  { id: 'neoncity', num: 12, act: 2, name: 'NEON CATILAR', music: 'neoncity', seed: 179, built: true },
  { id: 'volcano', num: 13, act: 2, name: 'VOLKANIK MADEN', music: 'volcano', seed: 191, built: true },
  { id: 'biolab', num: 14, act: 2, name: 'BIYO LABORATUVAR', music: 'biolab', seed: 199, built: true },
  { id: 'station', num: 15, act: 2, name: 'UZAY ISTASYONU', music: 'station', seed: 211, built: true, crystals: 3 },
  { id: 'omega', num: 16, act: 2, name: 'OMEGA REAKTOR', music: 'omega', seed: 223, built: true },
];

/** Oynanabilir (yapılmış) bölüm kimlikleri, kampanya sırasıyla. */
export const PLAYABLE_IDS = LEVELS.filter((l) => l.built).map((l) => l.id);

/**
 * Gizli bonus bölümler (kampanya sırasının, MAX_LEVELS'ın ve PLAYABLE_IDS'in DIŞINDA).
 * Kısım `act`'in 8 bölümündeki 24 kristalin hepsi toplanınca açılır; bitince Bölüm Seç'e dönülür.
 * `carryFrom`: bonusa girerken altın / yükseltmelerin alındığı kampanya bölümü.
 */
export const BONUS_LEVELS = [
  { id: 'bonus1', num: 0, tag: 'B1', act: 1, name: 'ALTIN HAZINE ODASI', title: 'KISIM 1 BONUS', music: 'citadel', seed: 241, built: true, bonus: true, carryFrom: 'citadel' },
  { id: 'bonus2', num: 0, tag: 'B2', act: 2, name: 'OMEGA SIMULASYONU', title: 'KISIM 2 BONUS', music: 'neoncity', seed: 257, built: true, bonus: true, carryFrom: 'omega' },
];

export const BONUS_IDS = BONUS_LEVELS.map((l) => l.id);

export function isBonus(id) {
  return BONUS_IDS.includes(id);
}

/** Bir Kısım'ın bonus bölümü (yoksa null). */
export function bonusOfAct(act) {
  return BONUS_LEVELS.find((l) => l.act === act) || null;
}

/** Kampanya bölümü veya bonus bölüm bilgisi. */
export function levelInfo(id) {
  return LEVELS.find((l) => l.id === id) || BONUS_LEVELS.find((l) => l.id === id) || null;
}

export function levelNumber(id) {
  const l = levelInfo(id);
  return l ? l.num : 0;
}
