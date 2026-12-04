// Boss sonrası kısa son sözler (oyun içi konuşma kutusu, 2 satır).
// Anahtar = boss düşman tipi (ana bosslar: boss, champion, emperor, shadow, omega; mini bosslar: snowcart, cranebot, foreman).
// Yazım kuralı: Türkçe karakterler doğru yazılır (PixelFont geçici olarak ASCII'ye katlar, bkz. gfx/textFold.js), satır başına en çok CONFIG.BOSS_DIALOGUE.MAX_CHARS karakter.
// sprite: portre için kullanılan boss karesi (yenik poz); color: isim / çerçeve vurgusu (Palette → MINIBOSS_PAL.dialog).

import { MINIBOSS_PAL } from '../gfx/Palette.js';

const D = MINIBOSS_PAL.dialog;

export const BOSS_LINES = Object.freeze({
  // ---------------- Ana bosslar ----------------
  boss: Object.freeze({
    name: 'DEMİR KOMUTAN', color: D.boss, sprite: 'boss1_hurt', main: true, voice: 'commander',
    lines: Object.freeze(['ZIRHIM... ÇÖKÜYOR... NASIL?', 'İMPARATOR SENİ HİÇ BAĞIŞLAMAZ.']),
  }),
  champion: Object.freeze({
    name: 'KALKANLI ŞAMPİYON', color: D.champion, sprite: 'champion_hurt', main: true, voice: 'champion',
    lines: Object.freeze(['KALKANIM KIRILDI, ONURUM DEĞİL.', 'GEÇ. YOL ARTIK SANA AÇIK.']),
  }),
  emperor: Object.freeze({
    name: 'SİBER İMPARATOR', color: D.emperor, sprite: 'emperor3_hurt', main: true, voice: 'emperor',
    lines: Object.freeze(['TAHTIM YIKILDI AMA OYUN BİTMEDİ.', 'OMEGA SENİ BEKLİYOR, KAHRAMAN.']),
  }),
  shadow: Object.freeze({
    name: 'GÖLGE SUİKASTÇI', color: D.shadowAss, sprite: 'shadow2_hurt', main: true, voice: 'shadow',
    lines: Object.freeze(['GÖLGEDEN KAÇAN GÖLGEYE DÜŞER.', 'İMPARATORUN KALESİ SENİ BEKLER.']),
  }),
  omega: Object.freeze({
    name: 'OMEGA ÇEKİRDEK', color: D.omega, sprite: 'omega1_idle0', main: true, voice: 'omega',
    lines: Object.freeze(['ENERJİM SÖNÜYOR... SESSİZLİK...', 'PİKSEL DÜNYASI ARTIK SENİN.']),
  }),
  // ---------------- Mini bosslar ----------------
  snowcart: Object.freeze({
    name: 'KAR ARABALI KOMUTAN', color: D.snowcart, sprite: 'snowcart2_hurt', main: false, voice: 'snowcart',
    lines: Object.freeze(['ARABAM PARÇALANDI... BUZ ERİDİ.', 'TELEFERİK SENİN, KAHRAMAN. GEÇ.']),
  }),
  cranebot: Object.freeze({
    name: 'VİNÇ OPERATÖRÜ ROBOT', color: D.cranebot, sprite: 'cranebot2_hurt', main: false, voice: 'cranebot',
    lines: Object.freeze(['BAĞLANTI KOPTU... VİNÇ DURDU.', 'KONTEYNER... KONTEYNER... HATA.']),
  }),
  foreman: Object.freeze({
    name: 'USTABAŞI', color: D.foreman, sprite: 'foreman2_hurt', main: false, voice: 'foreman',
    lines: Object.freeze(['VARDIYA BİTTİ... BEN DE BİTTİM.', 'KALAN JENERATÖRLER SENİN, USTA.']),
  }),
});

/** Boss tipine ait son söz kaydı (yoksa null). */
export function bossLines(type) {
  return BOSS_LINES[type] || null;
}
