// Boss sonrası kısa son sözler (oyun içi konuşma kutusu, 2 satır).
// Anahtar = boss düşman tipi (ana bosslar: boss, champion, emperor, shadow, omega; mini bosslar: snowcart, cranebot, foreman).
// Yazım kuralı: PixelFont büyük ASCII (Türkçe karakter yok), satır başına en çok CONFIG.BOSS_DIALOGUE.MAX_CHARS karakter.
// sprite: portre için kullanılan boss karesi (yenik poz); color: isim / çerçeve vurgusu (Palette → MINIBOSS_PAL.dialog).

import { MINIBOSS_PAL } from '../gfx/Palette.js';

const D = MINIBOSS_PAL.dialog;

export const BOSS_LINES = Object.freeze({
  // ---------------- Ana bosslar ----------------
  boss: Object.freeze({
    name: 'DEMIR KOMUTAN', color: D.boss, sprite: 'boss1_hurt', main: true, voice: 'commander',
    lines: Object.freeze(['ZIRHIM... COKUYOR... NASIL?', 'IMPARATOR SENI HIC BAGISLAMAZ.']),
  }),
  champion: Object.freeze({
    name: 'KALKANLI SAMPIYON', color: D.champion, sprite: 'champion_hurt', main: true, voice: 'champion',
    lines: Object.freeze(['KALKANIM KIRILDI, ONURUM DEGIL.', 'GEC. YOL ARTIK SANA ACIK.']),
  }),
  emperor: Object.freeze({
    name: 'SIBER IMPARATOR', color: D.emperor, sprite: 'emperor3_hurt', main: true, voice: 'emperor',
    lines: Object.freeze(['TAHTIM YIKILDI AMA OYUN BITMEDI.', 'OMEGA SENI BEKLIYOR, KAHRAMAN.']),
  }),
  shadow: Object.freeze({
    name: 'GOLGE SUIKASTCI', color: D.shadowAss, sprite: 'shadow2_hurt', main: true, voice: 'shadow',
    lines: Object.freeze(['GOLGEDEN KACAN GOLGEYE DUSER.', 'IMPARATORUN KALESI SENI BEKLER.']),
  }),
  omega: Object.freeze({
    name: 'OMEGA CEKIRDEK', color: D.omega, sprite: 'omega1_idle0', main: true, voice: 'omega',
    lines: Object.freeze(['ENERJIM SONUYOR... SESSIZLIK...', 'PIKSEL DUNYASI ARTIK SENIN.']),
  }),
  // ---------------- Mini bosslar ----------------
  snowcart: Object.freeze({
    name: 'KAR ARABALI KOMUTAN', color: D.snowcart, sprite: 'snowcart2_hurt', main: false, voice: 'snowcart',
    lines: Object.freeze(['ARABAM PARCALANDI... BUZ ERIDI.', 'TELEFERIK SENIN, KAHRAMAN. GEC.']),
  }),
  cranebot: Object.freeze({
    name: 'VINC OPERATORU ROBOT', color: D.cranebot, sprite: 'cranebot2_hurt', main: false, voice: 'cranebot',
    lines: Object.freeze(['BAGLANTI KOPTU... VINC DURDU.', 'KONTEYNER... KONTEYNER... HATA.']),
  }),
  foreman: Object.freeze({
    name: 'USTABASI', color: D.foreman, sprite: 'foreman2_hurt', main: false, voice: 'foreman',
    lines: Object.freeze(['VARDIYA BITTI... BEN DE BITTIM.', 'KALAN JENERATORLER SENIN, USTA.']),
  }),
});

/** Boss tipine ait son söz kaydı (yoksa null). */
export function bossLines(type) {
  return BOSS_LINES[type] || null;
}
