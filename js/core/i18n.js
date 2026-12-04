// Dil sistemi (TR / EN). Kaynak metin Turkce (ASCII); Ingilizce karsiliklar js/i18n/en_*.js sozluklerinde.
//
//   t('KOY BASKINI')              -> 'tr': ayni metin · 'en': sozlukteki karsilik (yoksa Turkce metin)
//   t('BOLUM {n}', { n: 3 })      -> {n} yer tutuculari doldurulur (her iki dilde)
//   T('KOY BASKINI')              -> yalniz isaret: metni degistirmez, "bu metin ceviri bekler" der.
//                                    Yukleme aninda sabit veri tablolarinda kullan; EKRANA cizerken t() cagir.
//
// Kurallar:
//   - Ceviri CIZIM ANINDA yapilir (modul yuklenirken degil): ayarlardan dil degisince aninda gecerli olur.
//   - Satir kaydirmadan (balon, ara sahne) ONCE cevir; kaydirilmis parcalar sozlukte bulunmaz.
//   - Sozluk anahtari = Turkce kaynak metnin birebir kendisi. Sozluk dosyalari: js/i18n/en_ui.js, en_story.js, en_levels.js.
//   - Eksik anahtarlari listelemek icin: node tools/i18n_missing.mjs
//   - Renderer.text ve PixelFont.draw son care olarak duz metni ayrica ceviri sozlugunden gecirir (tr2en).

import { EN_UI } from '../i18n/en_ui.js';
import { EN_STORY } from '../i18n/en_story.js';
import { EN_LEVELS } from '../i18n/en_levels.js';

export const LANGS = Object.freeze(['tr', 'en']);

const DICT = new Map();
for (const d of [EN_UI, EN_STORY, EN_LEVELS]) for (const [k, v] of Object.entries(d)) DICT.set(k, v);

let lang = 'tr';

/** Baslangic dili: ?lang= her zaman kazanir; sonra kayitli ayar; sonra tarayici dili (tr ile baslarsa 'tr', yoksa 'en'). */
export function detectLang(saved) {
  let q = null;
  try {
    const s = globalThis.location && globalThis.location.search;
    if (s) q = new URLSearchParams(s).get('lang');
  } catch {
    q = null;
  }
  if (LANGS.includes(q)) return q;
  if (LANGS.includes(saved)) return saved;
  const nav = (globalThis.navigator && globalThis.navigator.language) || '';
  return String(nav).toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

export function getLang() {
  return lang;
}

export function setLang(l) {
  if (LANGS.includes(l)) lang = l;
  return lang;
}

function fill(s, vars) {
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
}

/** Turkce kaynak metnin gecerli dildeki karsiligi (+ {yer} doldurma). */
export function t(s, vars) {
  if (typeof s !== 'string') return s;
  const out = lang === 'en' ? DICT.get(s) : undefined;
  return fill(out === undefined ? s : out, vars);
}

/** Yalniz isaret (kimlik islevi): sabit tablolardaki ceviri bekleyen metinleri isaretler. */
export const T = (s) => s;

/** Son care: duz metni (yer tutucusuz) sozlukten gecirir; bulamazsa aynen dondurur. Cizim yardimcilari kullanir. */
export function tr2en(s) {
  if (lang !== 'en' || typeof s !== 'string') return s;
  const out = DICT.get(s);
  return out === undefined ? s : out;
}

/** Ingilizce sozlukte bu anahtar var mi? (QA / araclar) */
export function hasEn(s) {
  return DICT.has(s);
}
