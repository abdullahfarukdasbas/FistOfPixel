// 4 kanallı (melodi, armoni, bas, davul) pattern tabanlı 16-bit chiptune tracker.
//
// Parça tanımı:
//   bpm      : tempo (adım = 16'lık nota)
//   chords   : ölçü başına akor ('Am', 'F#', 'B7', 'Cm' ...); ölçü sayısını belirler
//   melody   : ölçü başına 8 token (8'lik nota). 'C5' nota, '.' önceki notayı uzat, '-' sus
//   bass     : 'walk' | 'pump' | 'gallop' | 'drive'
//   arp      : 'up' | 'updown' | 'stab'
//   drums    : { a: 16 karakter, fill: 16 karakter }  k kick · s snare · h hat · o açık hat · t tom · c crash · . boş
//   fillEvery: kaç ölçüde bir fill çalınacağı
// Zamanlama: 25 ms'lik zamanlayıcı, 0,12 sn ileriye bakarak AudioContext saatine
// göre notaları önceden kurar (kare hızından bağımsız, kayma yok).
// Parçalar: title, village, castle, sewer, forest, train (Paket A),
// factory, skytower, citadel, final (Paket B — final = Siber İmparator), boss.
// Geçiş: play() aynı parça çalıyorsa hiçbir şey yapmaz; farklıysa eskisi kısılarak
// susturulur ve zamanlaması durdurulur, yenisi yumuşakça açılır — parçalar üst üste binmez.

import { noteMidi, midiFreq } from './Synth.js';

const LOOKAHEAD = 0.12;
const TICK_MS = 25;

const QUALITY = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  7: [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  dim: [0, 3, 6],
  5: [0, 7, 12],
};

function parseChord(name) {
  const m = /^([A-G][#b]?)(m7|m|7|dim|5)?$/.exec(name);
  if (!m) return { root: 45, tones: QUALITY[''] };
  return { root: noteMidi(`${m[1]}2`), tones: QUALITY[m[2] || ''] };
}

export const TRACKS = {
  // ---------------- Ana Menü: kahramanca, La minör ----------------
  title: {
    bpm: 112,
    chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'E', 'F', 'G', 'Em', 'Am', 'Dm', 'G', 'E', 'E'],
    melody: [
      'A4 . . C5 E5 . D5 C5',
      'C5 . A4 . F4 . A4 C5',
      'E5 . . G5 E5 . D5 C5',
      'D5 . . . B4 . G4 .',
      'A4 . . C5 E5 . A5 .',
      'G5 . F5 . E5 . C5 .',
      'D5 . B4 . D5 . G5 .',
      'E5 . . . G#4 . B4 .',
      'A5 . . G5 F5 . E5 F5',
      'G5 . . F5 E5 . D5 .',
      'E5 . G5 . B5 . G5 E5',
      'A5 . . . E5 . C5 .',
      'D5 . F5 . A5 . F5 D5',
      'B4 . D5 . G5 . F5 D5',
      'E5 . . . G#5 . B5 .',
      'E5 . . . - . . .',
    ],
    bass: 'walk',
    arp: 'updown',
    drums: { a: 'k...h.k.s...h...', fill: 'k...h.k.s.t.ttss' },
    fillEvery: 8,
  },

  // ---------------- Köy Baskını: hareketli, Re majör ----------------
  village: {
    bpm: 144,
    chords: ['D', 'C', 'G', 'D', 'D', 'C', 'A', 'A', 'Bm', 'G', 'D', 'A', 'Bm', 'G', 'A', 'A'],
    melody: [
      'D5 . F#5 . A5 . F#5 D5',
      'E5 . G5 . E5 . C5 .',
      'D5 . B4 . G4 . B4 D5',
      'A4 . . . - . A4 B4',
      'D5 . F#5 A5 D6 . A5 F#5',
      'G5 . E5 . C5 . E5 G5',
      'A5 . G5 . F#5 . E5 .',
      'C#5 . . . E5 . A4 .',
      'B4 . D5 . F#5 . D5 B4',
      'G5 . . F#5 E5 . D5 .',
      'F#5 . A5 . D6 . A5 .',
      'E5 . . . C#5 . E5 .',
      'D5 . F#5 . B5 . A5 F#5',
      'G5 . B5 . D6 . B5 G5',
      'A5 . . G5 F#5 . E5 .',
      'A5 . . . - . . .',
    ],
    bass: 'pump',
    arp: 'up',
    drums: { a: 'k.h.s.h.k.hks.h.', fill: 'k.h.s.h.k.sssstt' },
    fillEvery: 4,
  },

  // ---------------- Kale İçi: karanlık, Mi minör (armonik) ----------------
  castle: {
    bpm: 126,
    chords: ['Em', 'C', 'D', 'B', 'Em', 'C', 'Am', 'B7', 'Em', 'G', 'D', 'Em', 'C', 'D', 'B7', 'B7'],
    melody: [
      'E5 . . G5 F#5 . E5 .',
      'C5 . E5 . G5 . E5 .',
      'D5 . F#5 . A5 . F#5 D5',
      'D#5 . . . B4 . . .',
      'E5 . B4 . E5 . G5 .',
      'A5 . G5 . E5 . C5 .',
      'C5 . E5 . A5 . G5 E5',
      'D#5 . F#5 . A5 . F#5 .',
      'G5 . . F#5 E5 . B4 .',
      'D5 . G5 . B5 . G5 .',
      'A5 . F#5 . D5 . F#5 A5',
      'G5 . . . E5 . . .',
      'E5 . G5 . C6 . B5 A5',
      'F#5 . A5 . D6 . C6 A5',
      'B5 . A5 . F#5 . D#5 .',
      'B4 . . . - . . .',
    ],
    bass: 'gallop',
    arp: 'updown',
    drums: { a: 'k..ks..kk..ks.h.', fill: 'k..ks..kk.ttttss' },
    fillEvery: 8,
  },

  // ---------------- Bölüm 3 Kanalizasyon: ürkütücü, Re minör, dörtnala bas ----------------
  sewer: {
    bpm: 118,
    chords: ['Dm', 'Dm', 'Bb', 'A', 'Dm', 'Gm', 'A', 'A', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A', 'Dm', 'A'],
    melody: [
      'D5 . F5 . A5 . G5 F5',
      'E5 . D5 . A4 . . .',
      'D5 . F5 . Bb5 . A5 G5',
      'A5 . . . C#5 . E5 .',
      'F5 . E5 D5 A4 . D5 .',
      'G5 . F5 . D5 . Bb4 .',
      'C#5 . E5 . A5 . G5 .',
      'E5 . . . - . . .',
      'F5 . A5 . C6 . A5 F5',
      'E5 . G5 . C6 . G5 E5',
      'D5 . F5 . A5 . F5 D5',
      'D5 . . . Bb4 . . .',
      'Bb4 . D5 . G5 . F5 D5',
      'C#5 . E5 . A5 . E5 C#5',
      'D5 . A4 . F5 . E5 .',
      'A4 . . . - . . .',
    ],
    bass: 'gallop',
    arp: 'updown',
    drums: { a: 'k..hs..hk.h.s..h', fill: 'k..hs..hk.ttsstt' },
    fillEvery: 8,
  },

  // ---------------- Bölüm 4 Sisli Orman: gizemli, Mi minör, seyrek davul ----------------
  forest: {
    bpm: 100,
    chords: ['Em', 'D', 'C', 'D', 'Em', 'D', 'C', 'B', 'Am', 'Em', 'D', 'Em', 'C', 'G', 'D', 'B'],
    melody: [
      'B4 . E5 . G5 . F#5 E5',
      'F#5 . . . A4 . D5 .',
      'E5 . G5 . C6 . B5 A5',
      'A5 . . . F#5 . . .',
      'G5 . F#5 . E5 . B4 .',
      'D5 . E5 . F#5 . A5 .',
      'G5 . E5 . C5 . E5 .',
      'D#5 . . . F#5 . B4 .',
      'C5 . E5 . A5 . G5 E5',
      'B4 . . . E5 . G5 .',
      'F#5 . A5 . D6 . A5 F#5',
      'G5 . . . E5 . . .',
      'C6 . B5 . G5 . E5 .',
      'D5 . G5 . B5 . A5 G5',
      'A5 . F#5 . D5 . F#5 .',
      'D#5 . . . B4 . . .',
    ],
    bass: 'walk',
    arp: 'up',
    drums: { a: 'k.......s...k.h.', fill: 'k.......s.t.ttss' },
    fillEvery: 8,
  },

  // ---------------- Bölüm 5 Zırhlı Tren: hızlı, La minör, tren "çuf-çuf" hi-hat ----------------
  train: {
    bpm: 152,
    chords: ['Am', 'Am', 'G', 'G', 'F', 'F', 'E', 'E', 'Am', 'C', 'G', 'D', 'F', 'G', 'E', 'E'],
    melody: [
      'A4 A4 - C5 E5 . A5 .',
      'G5 . E5 . C5 . E5 .',
      'G4 G4 - B4 D5 . G5 .',
      'F5 . D5 . B4 . D5 .',
      'F5 . A5 . C6 . A5 .',
      'G5 . F5 . E5 . C5 .',
      'E5 . G#5 . B5 . G#5 .',
      'E5 . . . B4 . E5 .',
      'A5 . E5 . C5 . E5 .',
      'G5 . E5 . C5 . G4 .',
      'B4 . D5 . G5 . D5 .',
      'F#5 . A5 . D6 . A5 .',
      'C6 . A5 . F5 . A5 .',
      'B5 . G5 . D5 . G5 .',
      'G#5 . B5 . E6 . B5 G#5',
      'E5 . D5 . B4 . G#4 .',
    ],
    bass: 'pump',
    arp: 'stab',
    drums: { a: 'k.hhs.hhk.hhs.hh', fill: 'k.hhs.hhk.ssttss' },
    fillEvery: 4,
  },

  // ---------------- Bölüm 6 Demir Fabrika: mekanik, Mi minör, örs gibi vuran davul ----------------
  factory: {
    bpm: 136,
    chords: ['Em', 'Em', 'C', 'D', 'Em', 'Em', 'C', 'B', 'Am', 'Am', 'Em', 'Em', 'C', 'D', 'B', 'B'],
    melody: [
      'E5 - E5 - G5 . E5 .',
      'D5 - D5 - B4 . G4 .',
      'C5 - E5 - G5 . C6 .',
      'B5 . A5 . F#5 . D5 .',
      'E5 - E5 - B5 . E5 .',
      'G5 . F#5 . E5 . B4 .',
      'C5 . E5 . G5 . E5 C5',
      'D#5 . . . F#5 . B4 .',
      'A4 - A4 - C5 . E5 .',
      'A5 . G5 . E5 . C5 .',
      'B4 - B4 - E5 . G5 .',
      'B5 . . . G5 . E5 .',
      'C6 . B5 . G5 . E5 .',
      'D6 . C6 . A5 . F#5 .',
      'D#6 . B5 . F#5 . D#5 .',
      'B5 . . . - . B4 .',
    ],
    bass: 'drive',
    arp: 'stab',
    drums: { a: 'k.hks.hkk.hks.ht', fill: 'k.hks.hkk.ttsstt' },
    fillEvery: 4,
  },

  // ---------------- Bölüm 7 Gökyüzü Kulesi: yükselen, Sol majör / Mi minör ----------------
  skytower: {
    bpm: 128,
    chords: ['G', 'D', 'Em', 'C', 'G', 'D', 'C', 'D', 'Em', 'C', 'G', 'D', 'Am', 'C', 'D', 'D'],
    melody: [
      'G5 . . B5 D6 . B5 G5',
      'F#5 . A5 . D6 . A5 .',
      'E5 . G5 . B5 . G5 E5',
      'C6 . . . G5 . E5 .',
      'D5 . G5 . B5 . D6 .',
      'A5 . F#5 . D5 . A5 .',
      'G5 . E5 . C5 . E5 G5',
      'A5 . . . F#5 . D5 .',
      'E5 . B5 . G5 . E5 .',
      'C6 . G5 . E5 . C5 .',
      'D5 . G5 . B5 . G5 .',
      'F#5 . A5 . D6 . . .',
      'E6 . C6 . A5 . E5 .',
      'G5 . C6 . E6 . C6 .',
      'D6 . C6 . B5 . A5 .',
      'F#5 . . . D5 . . .',
    ],
    bass: 'walk',
    arp: 'updown',
    drums: { a: 'k...h.k.s...h.o.', fill: 'k...h.k.s.t.tsss' },
    fillEvery: 8,
  },

  // ---------------- Bölüm 8 İmparatorluk Kalesi: ağır marş, Do minör ----------------
  citadel: {
    bpm: 116,
    chords: ['Cm', 'Ab', 'Bb', 'G', 'Cm', 'Ab', 'Fm', 'G', 'Ab', 'Bb', 'Cm', 'Cm', 'Fm', 'Ab', 'G', 'G'],
    melody: [
      'C5 . . Eb5 G5 . . C6',
      'Ab5 . G5 . Eb5 . C5 .',
      'Bb4 . D5 . F5 . Bb5 .',
      'B4 . . . D5 . G4 .',
      'C5 . Eb5 . G5 . C6 .',
      'Eb6 . D6 . C6 . Ab5 .',
      'F5 . Ab5 . C6 . Ab5 F5',
      'G5 . . . B4 . D5 .',
      'Ab5 . . G5 F5 . Eb5 .',
      'D5 . F5 . Bb5 . D6 .',
      'Eb6 . C6 . G5 . Eb5 .',
      'C5 . . . - . G4 .',
      'F5 . Ab5 . C6 . F6 .',
      'Eb6 . C6 . Ab5 . Eb5 .',
      'D6 . B5 . G5 . D5 .',
      'G5 . . . - . . .',
    ],
    bass: 'gallop',
    arp: 'updown',
    drums: { a: 'k..ks..kt..ks.k.', fill: 'k..ks..ktttts.ss' },
    fillEvery: 8,
  },

  // ---------------- Final Boss: Siber İmparator — çok hızlı, Re minör, epik ----------------
  final: {
    bpm: 184,
    chords: ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Bb', 'A', 'Gm', 'Gm', 'Dm', 'Dm', 'Bb', 'C', 'A', 'A7'],
    melody: [
      'D5 D5 F5 D5 A5 . D5 .',
      'C6 . A5 . F5 . A5 .',
      'Bb5 Bb5 D6 Bb5 F5 . Bb5 .',
      'C6 . E6 . G6 . E6 C6',
      'D6 . A5 . F5 . D5 .',
      'F5 . A5 . D6 . F6 .',
      'E6 . D6 . Bb5 . F5 .',
      'C#6 . . . E6 . A5 .',
      'G5 . Bb5 . D6 . G6 .',
      'F6 . D6 . Bb5 . G5 .',
      'A5 . D6 . F6 . D6 A5',
      'D6 . . . A5 . F5 .',
      'Bb5 . D6 . F6 . D6 Bb5',
      'C6 . E6 . G6 . E6 C6',
      'C#6 . E6 . A6 . E6 C#6',
      'A5 . G5 . E5 . C#5 .',
    ],
    bass: 'drive',
    arp: 'stab',
    drums: { a: 'k.hkskhkk.hkskhs', fill: 'kssskssskstststt' },
    fillEvery: 4,
  },

  // ---------------- Boss Savaşı: hızlı, Do minör ----------------
  boss: {
    bpm: 168,
    chords: ['Cm', 'Cm', 'Ab', 'Bb', 'Cm', 'Cm', 'Ab', 'G', 'Fm', 'Fm', 'Cm', 'Cm', 'Ab', 'Bb', 'G', 'G'],
    melody: [
      'C5 C5 - C5 Eb5 . C5 .',
      'G5 . F5 . Eb5 . D5 .',
      'C5 C5 - C5 Eb5 . Ab5 .',
      'G5 . F5 . D5 . Bb4 .',
      'C6 . G5 . Eb5 . G5 .',
      'C6 . D6 . Eb6 . D6 C6',
      'Ab5 . G5 . F5 . Eb5 .',
      'D5 . . . B4 . G4 .',
      'F5 . Ab5 . C6 . Ab5 F5',
      'G5 . Ab5 . G5 . F5 .',
      'Eb5 . G5 . C6 . G5 Eb5',
      'D5 . Eb5 . C5 . . .',
      'Ab5 . C6 . Eb6 . C6 Ab5',
      'Bb5 . D6 . F6 . D6 Bb5',
      'B5 . . . D6 . B5 G5',
      'G5 . F5 . D5 . B4 .',
    ],
    bass: 'drive',
    arp: 'stab',
    drums: { a: 'k.h.s.hkk.h.s.hk', fill: 'k.s.ssk.sssstttt' },
    fillEvery: 4,
  },

  // ---------------- Paket C — Bölüm 9 Çöl Harabeleri: egzotik Hicaz / Re frijyen ----------------
  desert: {
    bpm: 124,
    chords: ['D', 'Eb', 'D', 'Cm', 'D', 'Eb', 'Gm', 'D', 'Cm', 'Gm', 'Eb', 'D', 'Gm', 'Eb', 'D', 'D'],
    melody: [
      'D5 . Eb5 . F#5 . G5 A5',
      'Bb5 . A5 . G5 . Eb5 .',
      'F#5 . G5 . A5 . F#5 Eb5',
      'C5 . Eb5 . G5 . Eb5 C5',
      'D5 . F#5 . A5 . Bb5 A5',
      'G5 . Eb5 . Bb4 . Eb5 G5',
      'Bb5 . A5 . G5 . D5 .',
      'F#5 . . . D5 . . .',
      'C5 . Eb5 . G5 . C6 .',
      'Bb5 . G5 . D5 . G5 .',
      'Eb5 . G5 . Bb5 . A5 G5',
      'F#5 . A5 . D6 . A5 F#5',
      'G5 . Bb5 . D6 . C6 Bb5',
      'Eb6 . Bb5 . G5 . Eb5 .',
      'F#5 . G5 . A5 . F#5 Eb5',
      'D5 . . . - . . .',
    ],
    bass: 'gallop',
    arp: 'updown',
    drums: { a: 'k..ks.h.k.k.s.t.', fill: 'k..ks.h.k.ttttss' },
    fillEvery: 4,
  },

  // ---------------- Paket C — Bölüm 10 Gece Limanı: karanlık ritmik Fa# minör ----------------
  harbor: {
    bpm: 122,
    chords: ['F#m', 'D', 'E', 'C#m', 'F#m', 'Bm', 'E', 'C#7', 'D', 'E', 'F#m', 'C#m', 'Bm', 'D', 'C#7', 'C#7'],
    melody: [
      'F#5 . . A5 C#6 . B5 A5',
      'A5 . F#5 . D5 . F#5 A5',
      'G#5 . B5 . E6 . B5 G#5',
      'C#5 . E5 . G#5 . . .',
      'F#5 . A5 . C#6 . F#6 .',
      'D6 . B5 . F#5 . B5 .',
      'B5 . G#5 . E5 . G#5 B5',
      'F5 . . . C#5 . G#5 .',
      'D5 . F#5 . A5 . D6 .',
      'E5 . G#5 . B5 . E6 .',
      'C#6 . A5 . F#5 . A5 C#6',
      'G#5 . . . E5 . C#5 .',
      'B4 . D5 . F#5 . B5 .',
      'A5 . D6 . F#6 . D6 A5',
      'G#5 . B5 . F5 . C#5 .',
      'C#5 . . . - . . .',
    ],
    bass: 'walk',
    arp: 'up',
    drums: { a: 'k..hs..hk.hks..o', fill: 'k..hs..hk.ssttss' },
    fillEvery: 8,
  },

  // ---------------- Paket C — Bölüm 11 Buzul Zirvesi: kristal arpejli Si minör ----------------
  glacier: {
    bpm: 132,
    chords: ['Bm', 'G', 'D', 'A', 'Bm', 'Em', 'G', 'F#', 'G', 'A', 'Bm', 'D', 'Em', 'G', 'F#', 'F#'],
    melody: [
      'B5 . F#5 . D6 . B5 F#5',
      'G5 . B5 . D6 . G6 .',
      'F#6 . D6 . A5 . D6 .',
      'E6 . C#6 . A5 . E5 .',
      'B5 . D6 . F#6 . D6 B5',
      'G5 . B5 . E6 . B5 G5',
      'B5 . D6 . G6 . F#6 D6',
      'C#6 . . . A#5 . F#5 .',
      'G5 . B5 . D6 . B5 G5',
      'A5 . C#6 . E6 . C#6 A5',
      'B5 . F#6 . D6 . B5 .',
      'A5 . D6 . F#6 . A6 .',
      'G6 . E6 . B5 . G5 .',
      'B5 . D6 . G6 . D6 B5',
      'C#6 . F#6 . A#5 . C#6 .',
      'F#5 . . . - . . .',
    ],
    bass: 'pump',
    arp: 'up',
    drums: { a: 'k.h.s.h.k.h.s.ho', fill: 'k.h.s.h.k.t.ttss' },
    fillEvery: 8,
  },

  // ---------------- Paket C — Bölüm 12 Neon Çatılar: hızlı synthwave Do# minör ----------------
  neoncity: {
    bpm: 148,
    chords: ['C#m', 'A', 'E', 'B', 'C#m', 'A', 'F#m', 'G#', 'A', 'B', 'C#m', 'E', 'F#m', 'A', 'G#', 'G#'],
    melody: [
      'C#5 C#5 E5 G#5 C#6 . B5 G#5',
      'A5 . E5 . C#5 . E5 A5',
      'G#5 . B5 . E6 . B5 G#5',
      'F#5 . B5 . D#6 . B5 .',
      'C#6 . G#5 . E5 . G#5 C#6',
      'E6 . C#6 . A5 . E5 .',
      'F#5 . A5 . C#6 . A5 F#5',
      'G#5 . . . C6 . D#6 .',
      'E6 . C#6 . A5 . C#6 E6',
      'D#6 . B5 . F#5 . B5 D#6',
      'C#6 . G#5 . E5 . G#5 .',
      'B5 . G#5 . E5 . B4 .',
      'F#5 . A5 . C#6 . F#6 .',
      'E6 . C#6 . A5 . E5 .',
      'D#6 . C6 . G#5 . D#5 .',
      'G#5 . . . - . . .',
    ],
    bass: 'drive',
    arp: 'stab',
    drums: { a: 'k.hks.hkk.hks.ho', fill: 'k.hks.hkk.sssstt' },
    fillEvery: 4,
  },

  // ---------------- Paket D — Bölüm 13 Volkanik Maden: ağır Re minör maden ritmi ----------------
  volcano: {
    bpm: 140,
    chords: ['Dm', 'Dm', 'Bb', 'A', 'Dm', 'Gm', 'Bb', 'A7', 'Gm', 'Dm', 'Bb', 'A', 'Gm', 'Bb', 'A7', 'A7'],
    melody: [
      'D5 - D5 F5 A5 . G5 F5',
      'E5 . F5 . D5 . A4 .',
      'Bb4 . D5 . F5 . Bb5 .',
      'A5 . G5 . E5 . C#5 .',
      'D5 . F5 . A5 . D6 .',
      'Bb5 . G5 . D5 . G5 .',
      'F5 . Bb5 . D6 . C6 Bb5',
      'A5 . . . E5 . C#5 .',
      'G5 . Bb5 . D6 . Bb5 G5',
      'F5 . A5 . D6 . A5 F5',
      'Bb5 . A5 . G5 . F5 .',
      'E5 . G5 . A5 . C#6 .',
      'Bb5 . G5 . D5 . Bb4 .',
      'F5 . Bb5 . D6 . F6 .',
      'E6 . C#6 . A5 . E5 .',
      'A5 . . . - . . .',
    ],
    bass: 'drive',
    arp: 'stab',
    drums: { a: 'k.k.s.hkk.hks.ht', fill: 'k.k.s.hkk.ttttss' },
    fillEvery: 4,
  },

  // ---------------- Paket D — Bölüm 14 Biyo-Laboratuvar: tekinsiz Mi minör bilimkurgu ----------------
  biolab: {
    bpm: 126,
    chords: ['Em', 'Cm', 'G', 'B7', 'Em', 'Am', 'C', 'B7', 'Am', 'Em', 'C', 'B7', 'Am', 'C', 'B7', 'B7'],
    melody: [
      'E5 . B5 . G5 . F#5 E5',
      'Eb5 . G5 . C6 . G5 Eb5',
      'D5 . G5 . B5 . A5 G5',
      'F#5 . . . D#5 . B4 .',
      'E5 . G5 . B5 . E6 .',
      'C6 . A5 . E5 . A5 .',
      'G5 . C6 . E6 . C6 G5',
      'F#5 . A5 . D#6 . B5 .',
      'A5 . C6 . E6 . C6 A5',
      'G5 . B5 . E6 . B5 G5',
      'C6 . B5 . G5 . E5 .',
      'F#5 . . . B4 . D#5 .',
      'E5 . A5 . C6 . E6 .',
      'G6 . E6 . C6 . G5 .',
      'F#6 . D#6 . B5 . F#5 .',
      'B5 . . . - . . .',
    ],
    bass: 'walk',
    arp: 'updown',
    drums: { a: 'k..hs.h.k..ks.ho', fill: 'k..hs.h.k.ssttss' },
    fillEvery: 8,
  },

  // ---------------- Paket D — Bölüm 15 Uzay İstasyonu: kozmik Fa# minör synth ----------------
  station: {
    bpm: 138,
    chords: ['F#m', 'D', 'A', 'E', 'F#m', 'D', 'Bm', 'C#7', 'D', 'E', 'F#m', 'A', 'Bm', 'D', 'C#7', 'C#7'],
    melody: [
      'F#5 . C#6 . A5 . F#5 .',
      'D6 . A5 . F#5 . A5 .',
      'E6 . C#6 . A5 . E5 .',
      'B5 . G#5 . E5 . G#5 B5',
      'C#6 . F#6 . E6 . C#6 .',
      'D6 . B5 . A5 . F#5 .',
      'B5 . D6 . F#6 . D6 B5',
      'C#6 . . . G#5 . F5 .',
      'F#6 . D6 . A5 . D6 .',
      'E6 . B5 . G#5 . B5 .',
      'C#6 . A5 . F#5 . A5 C#6',
      'E6 . C#6 . A5 . . .',
      'D6 . B5 . F#5 . B5 D6',
      'F#6 . D6 . A5 . D6 F#6',
      'F6 . C#6 . G#5 . F5 .',
      'C#6 . . . - . . .',
    ],
    bass: 'pump',
    arp: 'up',
    drums: { a: 'k.h.s.h.k.h.s.ho', fill: 'k.h.s.h.k.ttssss' },
    fillEvery: 8,
  },

  // ---------------- Paket D — Bölüm 16 Omega Reaktör: yoğun Do minör final tırmanışı ----------------
  omega: {
    bpm: 156,
    chords: ['Cm', 'Ab', 'Fm', 'G7', 'Cm', 'Bb', 'Ab', 'G7', 'Fm', 'Cm', 'Ab', 'G7', 'Fm', 'Ab', 'G7', 'G7'],
    melody: [
      'C5 C5 Eb5 G5 C6 . B5 G5',
      'Ab5 . F5 . C5 . F5 Ab5',
      'F5 . Ab5 . C6 . D6 C6',
      'B5 . G5 . D5 . G5 B5',
      'C6 . Eb6 . G6 . Eb6 C6',
      'D6 . Bb5 . F5 . Bb5 .',
      'C6 . Ab5 . Eb5 . Ab5 C6',
      'B5 . . . G5 . D5 .',
      'F5 . Ab5 . C6 . F6 .',
      'Eb6 . C6 . G5 . Eb5 .',
      'Ab5 . C6 . Eb6 . C6 Ab5',
      'D6 . B5 . G5 . . .',
      'F6 . C6 . Ab5 . F5 .',
      'Eb6 . C6 . Ab5 . Eb5 .',
      'D6 . B5 . G5 . F5 .',
      'G5 . . . - . . .',
    ],
    bass: 'gallop',
    arp: 'stab',
    drums: { a: 'k.hks.hkk.hks.hk', fill: 'k.hks.hkkstttsss' },
    fillEvery: 4,
  },

  // ---------------- Paket D — Gerçek Final Boss: OMEGA ÇEKİRDEK (192 bpm epik final) ----------------
  omegafinal: {
    bpm: 192,
    chords: ['Dm', 'Bb', 'Gm', 'A7', 'Dm', 'Cm', 'Bb', 'A7', 'Gm', 'A7', 'Dm', 'Bb', 'Gm', 'Bb', 'A7', 'A7'],
    melody: [
      'D5 F5 A5 D6 F6 . E6 D6',
      'Bb5 D6 F6 D6 Bb5 . A5 G5',
      'G5 Bb5 D6 G6 F6 . E6 D6',
      'C#6 E6 A6 E6 C#6 . A5 .',
      'D6 A5 F5 A5 D6 . F6 .',
      'Eb6 C6 G5 C6 Eb6 . G6 .',
      'F6 D6 Bb5 D6 F6 . E6 D6',
      'C#6 . . . A5 . E6 .',
      'G6 . D6 . Bb5 . G5 Bb5',
      'C#6 . E6 . A6 . G6 E6',
      'F6 . D6 . A5 . D6 F6',
      'Bb5 . D6 . F6 . D6 Bb5',
      'G5 . Bb5 . D6 . G6 .',
      'F6 . D6 . Bb5 . F5 .',
      'E6 . C#6 . A5 . G5 E5',
      'A5 . C#6 . E6 . A6 .',
    ],
    bass: 'drive',
    arp: 'stab',
    drums: { a: 'k.hkskhkkshkskhs', fill: 'ksssksttkssstttt' },
    fillEvery: 4,
  },
};

/** Parça tanımını zamanlanabilir olaylara derler. */
function compile(def) {
  const bars = def.chords.length;
  const chords = def.chords.map(parseChord);
  const melody = [];
  for (let b = 0; b < bars; b++) {
    const toks = (def.melody[b] || '- - - - - - - -').trim().split(/\s+/);
    for (let i = 0; i < 8; i++) melody.push(toks[i] || '.');
  }
  // 8'lik token → { step, midi, len (adım) }
  const notes = [];
  for (let i = 0; i < melody.length; i++) {
    const tok = melody[i];
    if (tok === '.' || tok === '-') continue;
    const midi = noteMidi(tok);
    if (midi < 0) continue;
    let len = 1;
    while (i + len < melody.length && melody[i + len] === '.') len++;
    notes.push({ step: i * 2, midi, len: len * 2 });
  }
  const fix = (s) => (s + '................').slice(0, 16);
  return {
    bars,
    totalSteps: bars * 16,
    stepDur: 60 / def.bpm / 4,
    chords,
    notesByStep: new Map(notes.map((n) => [n.step, n])),
    drumA: fix(def.drums.a),
    drumFill: fix(def.drums.fill),
    fillEvery: def.fillEvery || 8,
    bass: def.bass,
    arp: def.arp,
  };
}

const COMPILED = {};
for (const id of Object.keys(TRACKS)) COMPILED[id] = compile(TRACKS[id]);

export class Music {
  /** @param {import('./AudioEngine.js').AudioEngine} engine */
  constructor(engine) {
    this.engine = engine;
    this.current = null;      // { id, c, gain, step, next }
    this.wanted = null;       // kilit açılmadan istenen parça
    this._timer = setInterval(() => this._tick(), TICK_MS);
    engine.onUnlocked(() => {
      if (this.wanted && !this.current) this._start(this.wanted);
    });
  }

  get playing() {
    return this.current ? this.current.id : null;
  }

  /** Parçayı başlatır; zaten çalıyorsa dokunmaz. */
  play(id) {
    if (!COMPILED[id]) return;
    this.wanted = id;
    if (this.current && this.current.id === id) return;
    if (!this.engine.ready) {
      // Kilit açılınca _start çağrılır; eski parça (varsa) yine de susturulur
      this._fadeOutCurrent(0.3);
      return;
    }
    this._fadeOutCurrent(0.45);
    this._start(id);
  }

  /** Müziği yumuşakça durdurur. */
  stop(fade = 0.6) {
    this.wanted = null;
    this._fadeOutCurrent(fade);
  }

  _fadeOutCurrent(fade) {
    const cur = this.current;
    if (!cur) return;
    this.current = null;
    const ctx = this.engine.ctx;
    if (ctx) {
      const t = ctx.currentTime;
      cur.gain.gain.cancelScheduledValues(t);
      cur.gain.gain.setValueAtTime(cur.gain.gain.value, t);
      cur.gain.gain.linearRampToValueAtTime(0.0001, t + fade);
    }
    setTimeout(() => cur.gain.disconnect(), fade * 1000 + 400);
  }

  _start(id) {
    const eng = this.engine;
    if (!eng.ready) return;
    const ctx = eng.ctx;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(1, t + 0.35);
    gain.connect(eng.music);
    this.current = { id, c: COMPILED[id], gain, step: 0, next: t + 0.08 };
  }

  _tick() {
    const cur = this.current;
    const eng = this.engine;
    if (!cur) {
      if (this.wanted && eng.ready) this._start(this.wanted);
      return;
    }
    if (!eng.ready) return;
    const now = eng.ctx.currentTime;
    // Uzun bir duraksamadan sonra geride kalındıysa zamanı yakala (toplu nota patlaması olmaz)
    if (cur.next < now - 0.1) cur.next = now + 0.03;
    while (cur.next < now + LOOKAHEAD) {
      this._scheduleStep(cur, cur.step, cur.next);
      cur.next += cur.c.stepDur;
      cur.step = (cur.step + 1) % cur.c.totalSteps;
    }
  }

  _scheduleStep(cur, step, when) {
    const c = cur.c;
    const syn = this.engine.synth;
    const dest = cur.gain;
    const bar = Math.floor(step / 16);
    const pos = step % 16;
    const chord = c.chords[bar];
    const sd = c.stepDur;

    // --- Melodi (pulse %25, uzun notalarda vibrato) ---
    const n = c.notesByStep.get(step);
    if (n) {
      const dur = n.len * sd;
      syn.tone(dest, {
        wave: 'pulse25',
        freq: midiFreq(n.midi),
        when,
        attack: 0.006,
        decay: 0.08,
        sustain: 0.7,
        hold: Math.max(0, dur * 0.88 - 0.09),
        release: 0.06,
        vol: 0.12,
        vibrato: n.len >= 4 ? 14 : 0,
        vibratoRate: 5.5,
      });
      // Hafif yankı: bir oktav aşağıda, gecikmeli ve çok kısık (16-bit "chorus" hissi)
      syn.tone(dest, {
        wave: 'pulse12',
        freq: midiFreq(n.midi - 12),
        when: when + sd * 0.5,
        attack: 0.01,
        decay: 0.05,
        sustain: 0.5,
        hold: Math.max(0, dur * 0.6 - 0.06),
        release: 0.05,
        vol: 0.035,
      });
    }

    // --- Armoni / arpej (pulse %12,5) ---
    const base = chord.root + 24; // 4. oktav
    const tones = chord.tones;
    if (c.arp === 'stab') {
      if (pos % 4 === 2) {
        for (const tn of tones.slice(0, 3)) {
          syn.tone(dest, { wave: 'pulse12', freq: midiFreq(base + tn), when, attack: 0.003, decay: 0.05, sustain: 0.3, hold: 0.02, release: 0.04, vol: 0.04 });
        }
      }
    } else {
      const ext = [...tones.slice(0, 3), tones[0] + 12];
      let idx;
      if (c.arp === 'updown') {
        const cyc = [0, 1, 2, 3, 2, 1];
        idx = cyc[pos % cyc.length];
      } else {
        idx = pos % ext.length;
      }
      syn.tone(dest, { wave: 'pulse12', freq: midiFreq(base + ext[idx]), when, attack: 0.003, decay: 0.04, sustain: 0.4, hold: sd * 0.4, release: 0.03, vol: 0.038 });
    }

    // --- Bas (üçgen) ---
    let off = null;
    let len = 1;
    switch (c.bass) {
      case 'walk':
        if (pos % 4 === 0) {
          off = [0, 7, 12, 7][pos / 4];
          len = 3;
        }
        break;
      case 'pump':
        if (pos % 2 === 0) {
          off = pos % 4 === 0 ? 0 : 12;
          len = 1.6;
        }
        break;
      case 'gallop':
        if ([0, 3, 4, 8, 11, 12].includes(pos)) {
          off = pos === 12 ? 7 : 0;
          len = 1;
        }
        break;
      case 'drive':
        off = pos % 8 === 6 ? 12 : pos % 8 === 7 ? 10 : 0;
        len = 0.8;
        break;
      default:
        break;
    }
    if (off !== null) {
      syn.tone(dest, { wave: 'triangle', freq: midiFreq(chord.root + 12 + off), when, attack: 0.004, decay: 0.05, sustain: 0.85, hold: Math.max(0, len * sd - 0.06), release: 0.04, vol: 0.2 });
    }

    // --- Davul ---
    const isFill = (bar + 1) % c.fillEvery === 0;
    const ch = (isFill ? c.drumFill : c.drumA)[pos];
    if (step === 0) this._drum(dest, 'c', when);
    if (ch !== '.') this._drum(dest, ch, when);
  }

  _drum(dest, kind, when) {
    const syn = this.engine.synth;
    switch (kind) {
      case 'k':
        syn.tone(dest, { wave: 'sine', freq: 150, freqEnd: 42, sweep: 0.09, when, attack: 0.001, decay: 0.08, sustain: 0.2, release: 0.06, vol: 0.42 });
        syn.noise(dest, { filter: 'lowpass', cutoff: 1800, when, attack: 0.001, decay: 0.012, sustain: 0.01, release: 0.01, vol: 0.05 });
        break;
      case 's':
        syn.noise(dest, { filter: 'bandpass', cutoff: 2200, q: 0.7, when, attack: 0.001, decay: 0.06, sustain: 0.25, release: 0.08, vol: 0.16 });
        syn.tone(dest, { wave: 'triangle', freq: 220, freqEnd: 140, sweep: 0.06, when, attack: 0.001, decay: 0.05, sustain: 0.1, release: 0.03, vol: 0.12 });
        break;
      case 'h':
        syn.noise(dest, { filter: 'highpass', cutoff: 7500, when, attack: 0.001, decay: 0.02, sustain: 0.1, release: 0.015, vol: 0.05 });
        break;
      case 'o':
        syn.noise(dest, { filter: 'highpass', cutoff: 6500, when, attack: 0.001, decay: 0.08, sustain: 0.3, release: 0.08, vol: 0.05 });
        break;
      case 't':
        syn.tone(dest, { wave: 'triangle', freq: 210, freqEnd: 90, sweep: 0.12, when, attack: 0.001, decay: 0.1, sustain: 0.2, release: 0.05, vol: 0.22 });
        break;
      case 'c':
        syn.noise(dest, { filter: 'highpass', cutoff: 4000, metallic: false, when, attack: 0.002, decay: 0.25, sustain: 0.3, release: 0.4, vol: 0.06 });
        break;
      default:
        break;
    }
  }
}
