// Zorluk modu (F5): KOLAY · NORMAL · ZOR · EKSTREM.
// Etkin mod oyun ayarlarından (settings.difficulty) Game tarafından kurulur. Oyun kodu sabit
// CONFIG.DIFFICULTY değerleri yerine `diff(anahtar)` kullanır: temel değer × etkin modun çarpanı.
// MAX_ATTACKERS mutlak sayıdır (modda verilmişse temel değerin yerine geçer).
// Özellik 10: KÂBUS bayrağı ayrı bir katmandır — açıkken değer, seçili modun değeri × CONFIG.NIGHTMARE olur
// (MAX_ATTACKERS'a MAX_ATTACKERS_ADD eklenir). Bayrağı bölüm sahnesi kurar; Hayatta Kalma / Boss Rush kapatır.

import { CONFIG } from '../config.js';

let current = 'normal';
let nightmare = false;

export function setDifficulty(id) {
  current = CONFIG.DIFFICULTY_MODES[id] ? id : 'normal';
}

export function difficultyId() {
  return current;
}

/** Kâbus katmanını aç / kapat. */
export function setNightmare(on) {
  nightmare = !!on;
}

export function isNightmare() {
  return nightmare;
}

/** Etkin modun tanımı ({ label, desc, ...çarpanlar }). */
export function difficultyMode() {
  return CONFIG.DIFFICULTY_MODES[current];
}

/** Zorluk değeri: CONFIG.DIFFICULTY[key] × mod çarpanı × (Kâbus açıksa CONFIG.NIGHTMARE[key]). */
export function diff(key) {
  const mode = CONFIG.DIFFICULTY_MODES[current];
  const N = CONFIG.NIGHTMARE;
  if (key === 'MAX_ATTACKERS') {
    const base = mode.MAX_ATTACKERS ?? CONFIG.DIFFICULTY.MAX_ATTACKERS;
    return nightmare ? base + N.MAX_ATTACKERS_ADD : base;
  }
  const base = CONFIG.DIFFICULTY[key] ?? 1;
  const v = base * (mode[key] ?? 1);
  return nightmare ? v * (N[key] ?? 1) : v;
}
