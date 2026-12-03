// Saldırı verileri ve hitbox geometrisi.
// Kutu koordinatları sahibin gövdesine göredir:
//   fx: gövde merkezinden İLERİ (bakış yönüne) ofset, fy: gövde üstünden aşağı ofset.
// Zaman alanları saniye cinsindendir ve saldırı durumuna girişten itibaren ölçülür:
//   active: [başla, bitir]  — hitbox'ın aktif olduğu pencere
//   cancel: bu andan sonra bir sonraki saldırı/zıplama girdisi kabul edilir (input buffer)
//   total : saldırının toplam süresi
// knockX: yatay itme (bakış yönünde), knockY: dikey fırlatma (yukarı pozitif)
// stun: hedefin sersemleme süresi, hitstop: vuruş anındaki donma

import { CONFIG } from '../config.js';

const C = CONFIG.COMBAT;

export const ATTACKS = Object.freeze({
  jab: {
    name: 'jab', damage: 8, box: { fx: 3, fy: 6, w: 15, h: 9 },
    active: [0.04, 0.1], cancel: 0.09, total: 0.22,
    knockX: 50, knockY: 0, stun: 0.25, hitstop: C.HITSTOP_LIGHT, shake: C.SHAKE_LIGHT,
    lunge: 40, next: 'cross', anim: 'jab', heavy: false,
  },
  cross: {
    name: 'cross', damage: 10, box: { fx: 3, fy: 6, w: 17, h: 9 },
    active: [0.05, 0.11], cancel: 0.1, total: 0.26,
    knockX: 70, knockY: 0, stun: 0.3, hitstop: C.HITSTOP_LIGHT, shake: C.SHAKE_LIGHT,
    lunge: 60, next: 'kick', anim: 'cross', heavy: false,
  },
  kick: {
    name: 'kick', damage: 16, box: { fx: 2, fy: 4, w: 20, h: 12 },
    active: [0.08, 0.17], cancel: 0.3, total: 0.42,
    knockX: 240, knockY: 120, stun: 0.55, hitstop: C.HITSTOP_FINISHER, shake: C.SHAKE_HEAVY,
    lunge: 90, next: null, anim: 'kick', heavy: true, finisher: true, breaksGuard: true,
  },
  uppercut: {
    name: 'uppercut', damage: 14, box: { fx: 0, fy: -8, w: 15, h: 22 },
    active: [0.06, 0.15], cancel: 0.26, total: 0.36,
    knockX: 40, knockY: 380, stun: 0.6, hitstop: C.HITSTOP_HEAVY, shake: C.SHAKE_HEAVY,
    lunge: 30, next: null, anim: 'uppercut', heavy: true, launcher: true, breaksGuard: true,
  },
  flykick: {
    name: 'flykick', damage: 12, box: { fx: 2, fy: 12, w: 16, h: 13 },
    active: [0.03, 0.45], cancel: 0.45, total: 0.45,
    knockX: 190, knockY: 90, stun: 0.45, hitstop: C.HITSTOP_HEAVY, shake: C.SHAKE_LIGHT,
    lunge: 0, next: null, anim: 'flykick', heavy: true,
  },
  slam: {
    // Yere çakılma inişindeki alan hasarı (şok dalgası) — tek adımlık
    name: 'slam', damage: 18, box: { fx: -28, fy: 12, w: 56, h: 18 }, centered: true,
    active: [0, 0.05], cancel: 0, total: 0.05,
    knockX: 160, knockY: 260, stun: 0.6, hitstop: C.HITSTOP_FINISHER, shake: C.SHAKE_SLAM,
    lunge: 0, next: null, anim: null, heavy: true, launcher: true, breaksGuard: true, radial: true,
  },

  // ---------------- Yetenek Ağacı: özel vuruşlar ----------------
  dashpunch: {
    // Hücum Yumruğu (yerde SHIFT): atılırken aktif, kalkan kırar
    name: 'dashpunch', damage: 20, box: { fx: 2, fy: 4, w: 18, h: 13 },
    active: [0.03, 0.22], cancel: 0.3, total: 0.36,
    knockX: 260, knockY: 140, stun: 0.6, hitstop: C.HITSTOP_HEAVY, shake: C.SHAKE_HEAVY,
    lunge: 0, next: null, anim: 'dashpunch', heavy: true, breaksGuard: true,
  },
  sweep: {
    // Süpürme Tekmesi (eğilirken J): iki yana alçak, havaya savurur
    name: 'sweep', damage: 12, box: { fx: -20, fy: 18, w: 40, h: 9 }, centered: true,
    active: [0.06, 0.18], cancel: 0.26, total: 0.34,
    knockX: 60, knockY: 230, stun: 0.5, hitstop: C.HITSTOP_HEAVY, shake: C.SHAKE_LIGHT,
    lunge: 0, next: null, anim: 'sweep', heavy: true, launcher: true, low: true, radial: true,
  },
  finisher_rook: {
    // Ejderha Yumruğu: kombo sonu yükselen dev aparkat
    name: 'finisher', damage: 26, box: { fx: -1, fy: -12, w: 19, h: 32 },
    active: [0.07, 0.22], cancel: 0.4, total: 0.5,
    knockX: 90, knockY: 470, stun: 0.8, hitstop: C.HITSTOP_FINISHER, shake: C.SHAKE_SLAM,
    lunge: 70, next: null, anim: 'finisher', heavy: true, launcher: true, breaksGuard: true, finisher: true,
  },
  finisher_kira: {
    // Gölge Kesiği: ileri fırlayan kesin kritik kesik
    name: 'finisher', damage: 18, box: { fx: -4, fy: 3, w: 34, h: 15 },
    active: [0.03, 0.17], cancel: 0.26, total: 0.34,
    knockX: 230, knockY: 110, stun: 0.6, hitstop: C.HITSTOP_FINISHER, shake: C.SHAKE_HEAVY,
    lunge: 290, next: null, anim: 'finisher', heavy: true, breaksGuard: true, finisher: true, forceCrit: true,
  },
  finisher_titan: {
    // Dev Çekiç: iki elle yere vuruş (+ iki yana şok dalgası, Player.js)
    name: 'finisher', damage: 28, box: { fx: 1, fy: 0, w: 22, h: 26 },
    active: [0.17, 0.26], cancel: 0.45, total: 0.56,
    knockX: 220, knockY: 300, stun: 0.8, hitstop: C.HITSTOP_FINISHER, shake: C.SHAKE_SLAM,
    lunge: 30, next: null, anim: 'finisher', heavy: true, launcher: true, breaksGuard: true, finisher: true,
  },
  hammerwave: {
    name: 'hammerwave', damage: 12, box: { fx: -48, fy: 14, w: 96, h: 14 }, centered: true,
    active: [0, 0.05], cancel: 0, total: 0.05,
    knockX: 170, knockY: 220, stun: 0.5, hitstop: C.HITSTOP_HEAVY, shake: C.SHAKE_HEAVY,
    lunge: 0, next: null, anim: null, heavy: true, launcher: true, breaksGuard: true, radial: true,
  },
  dashstrike: {
    // Kira Keskin Atılma: hava atılması sırasında gövde çevresi
    name: 'dashstrike', damage: 14, box: { fx: -6, fy: 2, w: 22, h: 22 },
    active: [0, 1], cancel: 1, total: 1,
    knockX: 170, knockY: 120, stun: 0.45, hitstop: C.HITSTOP_HEAVY, shake: C.SHAKE_LIGHT,
    lunge: 0, next: null, anim: null, heavy: true,
  },
  // ULTI vuruşları (kutular Player.js'te dünyaya yerleştirilir)
  ulti_rook_hit: {
    name: 'ulti', damage: 8, box: { fx: -2, fy: 0, w: 32, h: 24 },
    active: [0, 0.05], cancel: 0, total: 0.05,
    knockX: 40, knockY: 0, stun: 0.45, hitstop: C.HITSTOP_LIGHT, shake: C.SHAKE_LIGHT,
    lunge: 0, next: null, anim: null, heavy: false,
  },
  ulti_rook_final: {
    name: 'ulti', damage: 32, box: { fx: -2, fy: -10, w: 36, h: 36 },
    active: [0, 0.05], cancel: 0, total: 0.05,
    knockX: 260, knockY: 440, stun: 0.9, hitstop: C.HITSTOP_FINISHER, shake: C.SHAKE_SLAM,
    lunge: 0, next: null, anim: null, heavy: true, launcher: true, breaksGuard: true, finisher: true,
  },
  ulti_kira: {
    name: 'ulti', damage: 22, box: { fx: 0, fy: 0, w: 1, h: 1 },
    active: [0, 0.05], cancel: 0, total: 0.05,
    knockX: 120, knockY: 260, stun: 0.8, hitstop: C.HITSTOP_HEAVY, shake: C.SHAKE_HEAVY,
    lunge: 0, next: null, anim: null, heavy: true, launcher: true, breaksGuard: true, radial: true,
  },
  ulti_titan: {
    name: 'ulti', damage: 36, box: { fx: 0, fy: 0, w: 1, h: 1 },
    active: [0, 0.05], cancel: 0, total: 0.05,
    knockX: 240, knockY: 380, stun: 1.0, hitstop: C.HITSTOP_FINISHER, shake: C.SHAKE_SLAM,
    lunge: 0, next: null, anim: null, heavy: true, launcher: true, breaksGuard: true, radial: true,
  },
});

/**
 * Saldırı kutusunu dünya koordinatına çevirir.
 * @param {{x:number,y:number,w:number,h:number,facing:number}} owner
 * @param {{fx:number,fy:number,w:number,h:number}} box
 * @param {boolean} centered  true: kutu yatayda gövde merkezine ortalanır (yönden bağımsız)
 */
export function boxToWorld(owner, box, centered = false) {
  const cx = owner.x + owner.w / 2;
  let x;
  if (centered) x = cx - box.w / 2;
  else if (owner.facing >= 0) x = cx + box.fx;
  else x = cx - box.fx - box.w;
  return { x, y: owner.y + box.fy, w: box.w, h: box.h };
}

/** Bu an (t) saldırının aktif penceresinde mi. */
export function isActive(def, t) {
  return t >= def.active[0] && t <= def.active[1];
}

let nextAttackId = 1;

/**
 * Çalışan bir saldırı örneği: aynı saldırının aynı hedefe bir kez vurmasını
 * `hitSet` garanti eder. CombatSystem'e "kaynak" olarak verilir.
 */
export class AttackInstance {
  constructor(owner, def, team) {
    this.id = nextAttackId++;
    this.owner = owner;
    this.def = def;
    this.team = team;
    this.hitSet = new Set();
    this.box = null;       // her adım güncellenir; null = pasif
    this.hits = 0;
    this.pierce = true;    // yakın dövüş birden çok hedefe vurabilir
    this.alive = true;
    this.damageMult = 1;
  }
}
