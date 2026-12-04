// F1 — Bölüm tasarımı yenileme sistemleri (BOLUM_TASARIM_PLANI.md):
//   S1 Hedefler    : vurularak tamamlanan esir hücreleri / kontrol panelleri; hepsi bitince çıkış kilidi kalkar
//   S3 Şalter+Kapı : şalter vurulunca bağlı kapı/kapak kayarak açılır (tile'lar boşalır, chunk yeniden çizilir)
//   S4 Kristaller  : bölüm başına 3 Piksel Kristali; alınan kristal anında kalıcı kaydedilir
//   S2 Kovalamaca  : tetikten sonra sağa ilerleyen çığ duvarı; yakalarsa hasar + ileri savurma, kamera geriye kayamaz
// Pusu (S8) Arena.js içinde (`lock: false`).
// LevelScene bu sınıfı tek örnek olarak tutar: update → targets (dövüş) → renderBack / renderFront.

import { CONFIG } from '../config.js';
import { bus } from '../core/EventBus.js';
import { aabbOverlap } from '../core/MathUtil.js';
import { PAL } from '../gfx/Palette.js';
import { PixelFont } from '../ui/PixelFont.js';
import { drawVillager } from '../gfx/sprites/villagerSprites.js';
import { FRIENDS } from '../story/Story.js';
import { diff } from '../core/Difficulty.js';
import { T } from './Tiles.js';
import { t } from '../core/i18n.js';

const TS = CONFIG.PHYSICS.TILE;
const GATE_OPEN_TIME = 0.55;
const FREED_TIME = 4.2;     // F5: kurtarılan köylü sevinir, konuşur, koşup gider (konuşma balonu bu süre boyunca)
const FRIEND_RANGE = 44;    // F5: yan karakterin konuşmaya başladığı yatay mesafe (px)
const FRIEND_TALK_TIME = 4.5;
// Konusma balonu sadece oyuncu konusana cok yakinken gorunur: yatay 3 kare (48 px), dikey 2 kare (32 px)
const SPEECH_RANGE_X = 48;
const SPEECH_RANGE_Y = 32;
const LIFT_FELL_GAP = 3 * TS;      // asansör tabanından bu kadar aşağı düşen düşman olmuş sayılır
const LIFT_LEFT_GAP = 3 * TS;     // F5: oyuncu asansör tabanından bu kadar aşağıdaysa "kaçırdı" sayılır
const LIFT_RETURN_DELAY = 1.5;     // bu süre aşağıda kalınca asansör geri iner (sn)
const LIFT_RETURN_SPEED = 1.8;     // iniş hızı çarpanı (çıkış hızına göre)
let nextId = 900000;

// ---------------------------------------------------------------------------
// Vurulabilir nesneler (team 'prop' → yalnızca oyuncu vurur)
// ---------------------------------------------------------------------------

/**
 * Hedef türleri: boyut, can, temasla alınma (`touch`).
 * cell esir hücresi · cage köylü kafesi · console kontrol paneli · generator jeneratör ·
 * seal muhafız mührü · brake fren kolu · cargo kargo konteyneri · breaker güç şalteri ·
 * key zindan anahtarı (temas) · map harita parçası (temas)
 */
export const OBJECTIVE_KINDS = Object.freeze({
  cell: { w: 28, h: 30, hp: 30 },
  cage: { w: 24, h: 26, hp: 20 },
  console: { w: 18, h: 24, hp: 1 },
  generator: { w: 26, h: 36, hp: 48 },
  seal: { w: 16, h: 28, hp: 1 },
  brake: { w: 14, h: 24, hp: 1 },
  cargo: { w: 30, h: 28, hp: 36 },
  breaker: { w: 14, h: 22, hp: 1 },
  key: { w: 12, h: 14, touch: true },
  map: { w: 14, h: 14, touch: true },
});

/**
 * F5 konuşma balonu: kuyruk ucu (cx, tipY). "AD: söz" biçiminde ad altın renkte ayrı satırda yazılır
 * ("KOYLU:" / "ESIR:" önekleri atılır). Sözcüklere göre en fazla ~118 px genişlikte satır kırar.
 */
function drawSpeechBubble(r, cx, tipY, text, alpha = 1) {
  cx = Math.round(cx); tipY = Math.round(tipY); // tam piksel: balon konusanla birlikte kayar, titremez
  text = t(text);   // ceviri satirlara kirilmadan once yapilir
  let name = '';
  let body = text;
  const m = /^([A-Z ]{2,16}):\s*(.*)$/.exec(text);
  if (m) {
    body = m[2];
    if (!['KOYLU', 'ESIR', 'VILLAGER', 'PRISONER'].includes(m[1])) name = m[1];
  }
  const lines = [];
  for (const word of body.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && PixelFont.measure(`${last} ${word}`).w <= 118) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  const rows = name ? [name, ...lines] : lines;
  const w = Math.max(...rows.map((l) => PixelFont.measure(l).w)) + 8;
  const h = rows.length * 9 + 5;
  // Ekran icinde kal (kamera dunyasindan ekrana cevrilmis koordinatla cagrilir)
  // Konusan kisiye bagli kalir: sadece birkac px kaydirilabilir, fazlasi gerekiyorsa (konusan ekran disi) hic cizilmez
  const ideal = cx - Math.round(w / 2);
  const x0 = Math.max(2, Math.min(r.width - w - 2, ideal));
  const yTop = tipY - 2 - h;
  if (Math.abs(x0 - ideal) > 6 || cx < 0 || cx >= r.width || yTop < -4 || tipY > r.height + 30) return null;
  const y0 = Math.max(2, yTop);
  r.setAlpha(alpha);
  r.rect(x0 - 1, y0, w + 2, h, PAL.speechEdge);
  r.rect(x0, y0 - 1, w, h + 2, PAL.speechEdge);
  r.rect(x0, y0, w, h, PAL.speech);
  const tx = Math.max(x0 + 3, Math.min(x0 + w - 4, cx));       // kuyruk kutu icinde, konusana dogru
  r.rect(tx - 2, y0 + h, 5, 2, PAL.speechEdge);              // kuyruk
  r.rect(tx - 1, y0 + h, 3, 1, PAL.speech);
  r.rect(tx, y0 + h + 2, 1, 2, PAL.speechEdge);
  const tcx = x0 + Math.round(w / 2);                        // metin kutuyla birlikte kayar
  rows.forEach((l, i) => {
    const isName = name && i === 0;
    PixelFont.draw(r, l, tcx, y0 + 3 + i * 9, isName ? PAL.goldDark : PAL.speechEdge, { align: 'center' });
  });
  r.setAlpha(1);
  return { x: x0 - 1, y: y0 - 1, w: w + 2, h: h + 2 };
}

class Objective {
  constructor(def) {
    this.id = nextId++;
    this.kind = def.kind;
    this.def = def;
    this.team = 'prop';
    this.alive = true;
    const k = OBJECTIVE_KINDS[def.kind] || OBJECTIVE_KINDS.console;
    this.touch = !!k.touch;
    this.w = k.w;
    this.h = k.h;
    this.x = def.x - this.w / 2;
    this.y = def.y - this.h - (this.touch ? 6 : 0);
    this.hp = k.hp || 1;
    this.maxHp = this.hp;
    this.done = false;
    this.flash = 0;
    this.shake = 0;
    this.freedT = 0;     // esir kurtulunca sevinç + ayrılma animasyonu
  }

  /** Temasla alınan hedef (anahtar, harita parçası). */
  collect() {
    if (this.done) return;
    this.done = true;
    this.alive = false;
    this.freedT = 0.6;
    bus.emit('objective:hit', { obj: this, x: this.cx, y: this.y + this.h / 2, final: true });
  }

  get cx() {
    return this.x + this.w / 2;
  }

  canBeHit() {
    return !this.done;
  }

  hurtbox() {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }

  receiveHit(hit) {
    if (this.done) return false;
    this.hp -= hit.damage;
    this.flash = 0.08;
    this.shake = 0.18;
    if (this.hp <= 0) {
      this.done = true;
      this.alive = false;
      this.freedT = this.kind === 'cage' || this.kind === 'cell' ? FREED_TIME : 2.2;
      bus.emit('objective:hit', { obj: this, x: this.cx, y: this.y + this.h / 2, final: true });
    } else {
      bus.emit('objective:hit', { obj: this, x: hit.x, y: hit.y, final: false });
    }
    return true;
  }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
    this.shake = Math.max(0, this.shake - dt);
    if (this.freedT > 0) this.freedT = Math.max(0, this.freedT - dt);
  }

  render(r, t) {
    const sx = this.shake > 0 ? (Math.floor(this.shake * 60) % 2 ? 1 : -1) : 0;
    const x = Math.round(this.x) + sx;
    const y = Math.round(this.y);
    switch (this.kind) {
      case 'cell': this._renderCell(r, x, y, t); break;
      case 'cage': this._renderCage(r, x, y, t); break;
      case 'generator': this._renderGenerator(r, x, y, t); break;
      case 'seal': this._renderSeal(r, x, y, t); break;
      case 'brake': this._renderBrake(r, x, y, t); break;
      case 'cargo': this._renderCargo(r, x, y, t); break;
      case 'breaker': this._renderBreaker(r, x, y, t); break;
      case 'key': this._renderKey(r, x, y, t); break;
      case 'map': this._renderMap(r, x, y, t); break;
      default: this._renderConsole(r, x, y, t);
    }
    if (this.flash > 0 && !this.done) {
      r.setAlpha(0.6);
      r.rect(x, y, this.w, this.h, PAL.white);
      r.setAlpha(1);
    }
  }

  // ---------------- F5: köylü / esir modeli ----------------
  // 3 tip (x konumundan seçilir): 0 hasır şapkalı çiftçi · 1 başörtülü önlüklü kadın · 2 sakallı bastonlu yaşlı.
  // Pozlar: 'plead' (kafeste yardım ister: el sallar / ellerini kavuşturur), 'cheer' (kollar havada zıplar), 'run'.
  get variant() {
    return this.villagerType ?? Math.abs(Math.floor(this.def.x / TS)) % 3;
  }

  _villager(r, px, by, pose, f, k) {
    drawVillager(r, px, by, pose, f, k, this.variant);
  }

  /** Serbest kalma: 1,4 sn yerinde sevinç zıplaması → koşarak uzaklaşıp kaybolma. */
  _renderFreed(r, px, by, dir, t) {
    if (this.freedT <= 0) return;
    const el = FREED_TIME - this.freedT;
    const k = Math.floor(t * 8);
    if (el < 1.4) {
      const jump = Math.round(Math.abs(Math.sin(el * Math.PI * 2.5)) * 5);
      this._villager(r, px, by - jump, 'cheer', dir, k);
    } else {
      const run = (el - 1.4) * 70;
      r.setAlpha(Math.min(1, this.freedT * 1.5));
      this._villager(r, px + Math.round(run * dir), by, 'run', dir, Math.floor(t * 10));
      r.setAlpha(1);
    }
  }

  /** Kurtarılan köylünün söylediği söz: başının üstünde konuşma balonu (sözcüklere göre satır kırar). */
  renderSpeech(r, t, ox = 0, oy = 0, player = null) {
    if (this.freedT <= 0 || !this.def.say || (this.kind !== 'cage' && this.kind !== 'cell')) return null;
    // Yakinlik kafesin/hucrenin yerine gore olculur (kurtulan koylu kosup gitse de oyuncu kafesin yaninda ise balon kalir)
    if (!player || Math.abs(player.cx - this.cx) > SPEECH_RANGE_X || Math.abs((player.y + player.h / 2) - (this.y + this.h / 2)) > SPEECH_RANGE_Y) return null;
    const el = FREED_TIME - this.freedT;
    const dir = this.kind === 'cage' ? -1 : 1;
    const run = Math.max(0, el - 1.4) * 70;
    const cx = Math.round(this.cx + run * dir);
    const by = this.y + this.h - 2 - Math.round(Math.min(1, el * 6) * 2);
    return drawSpeechBubble(r, cx - ox, by - 30 - oy, this.def.say, Math.min(1, this.freedT * 2.5, el * 6));
  }

  _renderCell(r, x, y, t) {
    const bottom = y + this.h;
    if (!this.done) {
      // Arka duvar + esir + parmaklıklar + üst/alt kiriş
      r.rect(x + 1, y + 3, this.w - 2, this.h - 4, PAL.cellBarDark);
      this._villager(r, x + this.w / 2, bottom - 2, 'plead', -1, Math.floor(t * 3));
      for (let bx = x + 2; bx < x + this.w - 1; bx += 4) {
        r.rect(bx, y + 3, 2, this.h - 4, PAL.cellBar);
        r.rect(bx, y + 3, 1, this.h - 4, PAL.cellBarLight);
      }
      r.rect(x, y, this.w, 4, PAL.cellBarDark);
      r.rect(x, y, this.w, 1, PAL.cellBarLight);
      r.rect(x, bottom - 2, this.w, 2, PAL.cellBarDark);
      // Asma kilit
      const lx = x + this.w / 2 - 3;
      r.rect(lx, y + 13, 6, 5, PAL.goldDark);
      r.rect(lx + 1, y + 11, 4, 2, PAL.gold);
      return;
    }
    // Kırık hücre: zemindeki kiriş + sevinçle zıplayıp yukarı süzülerek kaybolan esir
    r.rect(x, bottom - 2, this.w, 2, PAL.cellBarDark);
    this._renderFreed(r, x + this.w / 2, bottom - 2, 1, t);
  }

  _renderConsole(r, x, y, t) {
    r.rect(x, y + 6, this.w, this.h - 6, PAL.hullTitaniumDark);
    r.rect(x + 1, y + 7, this.w - 2, 1, PAL.hullTitaniumLight);
    r.rect(x + 2, y, this.w - 4, 9, PAL.hullTitaniumDeep);
    const on = this.done;
    const blink = Math.floor(t * 3) % 2 === 0;
    r.rect(x + 3, y + 1, this.w - 6, 7, on ? PAL.switchOn : blink ? PAL.switchOff : PAL.hullTitaniumDeep);
    if (on) r.rect(x + 4, y + 3, this.w - 8, 1, PAL.white);
    for (let i = 0; i < 3; i++) r.rect(x + 3 + i * 5, y + 13, 3, 2, i === 1 ? PAL.consoleScreen : PAL.gold);
  }

  /** Köylü kafesi (ahşap çubuklar + ip); kırılınca köylü sevinip koşar. */
  _renderCage(r, x, y, t) {
    const bottom = y + this.h;
    if (!this.done) {
      r.setAlpha(0.45);
      r.rect(x + 1, y + 3, this.w - 2, this.h - 4, PAL.woodDeep);
      r.setAlpha(1);
      this._villager(r, x + this.w / 2, bottom - 3, 'plead', 1, Math.floor(t * 3));
      for (let bx = x + 1; bx < x + this.w; bx += 7) {
        r.rect(bx, y + 2, 2, this.h - 3, PAL.wood);
        r.rect(bx, y + 2, 1, this.h - 3, PAL.woodLight);
      }
      r.rect(x - 1, y, this.w + 2, 3, PAL.woodDark);
      r.rect(x - 1, y, this.w + 2, 1, PAL.woodLight);
      r.rect(x - 1, bottom - 3, this.w + 2, 3, PAL.woodDark);
      r.rect(x + this.w / 2 - 1, y - 6, 2, 6, PAL.rope);
      return;
    }
    r.rect(x - 1, bottom - 3, this.w + 2, 3, PAL.woodDark);
    r.rect(x + 3, bottom - 5, 6, 2, PAL.wood);
    r.rect(x + this.w - 9, bottom - 4, 7, 1, PAL.wood);
    this._renderFreed(r, x + this.w / 2, bottom - 3, -1, t);
  }

  /** Jeneratör: çelik gövde, dönen enerji çekirdeği, can azaldıkça kıvılcım; bitince sönük kabuk. */
  _renderGenerator(r, x, y, t) {
    const w = this.w;
    const h = this.h;
    r.rect(x, y + 4, w, h - 4, PAL.steelDeep);
    r.rect(x + 1, y + 5, w - 2, h - 6, this.done ? PAL.steelDeep : PAL.steelDark);
    r.rect(x + 1, y + 5, w - 2, 1, PAL.steelLight);
    r.rect(x + 3, y, w - 6, 5, PAL.steelDark);
    for (let py = y + 9; py < y + h - 4; py += 6) r.rect(x + 2, py, 3, 2, PAL.hazard);
    const cx = x + w / 2;
    const cy = y + h / 2 + 2;
    if (this.done) {
      r.rect(cx - 5, cy - 6, 10, 12, PAL.smokeDark);
      r.rect(cx - 2, cy - 2, 4, 3, PAL.outline);
      const puff = Math.floor(t * 3) % 3;
      r.setAlpha(0.5);
      r.circle(cx + puff - 1, y - 4 - puff * 3, 3 + puff, PAL.smokeMid);
      r.setAlpha(1);
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    r.setAlpha(0.25 + pulse * 0.2);
    r.circle(cx, cy, 11, PAL.genCore);
    r.setAlpha(1);
    r.rect(cx - 5, cy - 7, 10, 14, PAL.genCoreDark);
    r.rect(cx - 3, cy - 5, 6, 10, PAL.genCore);
    const a = t * 5;
    r.rect(cx + Math.round(Math.cos(a) * 3) - 1, cy + Math.round(Math.sin(a) * 4) - 1, 2, 2, PAL.white);
    if (this.hp < this.maxHp * 0.6 && Math.floor(t * 12) % 3 === 0) {
      r.rect(x + w - 4 - Math.floor(t * 30) % 5, y + 8 + Math.floor(t * 50) % 12, 2, 2, PAL.fireLight);
    }
  }

  /** Muhafız mührü: mor enerji taşı; vurulunca söner. */
  _renderSeal(r, x, y, t) {
    r.rect(x, y + this.h - 6, this.w, 6, PAL.impGoldDark);
    r.rect(x, y + this.h - 6, this.w, 1, PAL.impGold);
    if (this.done) {
      r.rect(x + 4, y + 10, this.w - 8, this.h - 16, PAL.obsidianDark);
      return;
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * 5);
    r.setAlpha(0.2 + pulse * 0.2);
    r.circle(x + this.w / 2, y + 12, 12, PAL.sealGlow);
    r.setAlpha(1);
    r.rect(x + 3, y + 2, this.w - 6, this.h - 8, PAL.sealDark);
    r.rect(x + 5, y + 4, this.w - 10, this.h - 12, PAL.sealGlow);
    r.rect(x + 6, y + 6, 2, 8, PAL.white);
  }

  /** Lokomotif fren kolu. */
  _renderBrake(r, x, y, t) {
    r.rect(x, y + this.h - 8, this.w, 8, PAL.hullDeep);
    r.rect(x + 1, y + this.h - 8, this.w - 2, 1, PAL.hullLight);
    const on = this.done;
    const ang = on ? 0.9 : -0.9;
    for (let i = 0; i < 14; i++) {
      r.rect(x + this.w / 2 + Math.round(Math.sin(ang) * i) - 1, y + this.h - 8 - i, 2, 1, PAL.metalLight);
    }
    const kx = x + this.w / 2 + Math.round(Math.sin(ang) * 14);
    r.rect(kx - 2, y + this.h - 25, 5, 5, on ? PAL.switchOn : (Math.floor(t * 3) % 2 ? PAL.switchOff : PAL.armorRed));
  }

  /** Kargo konteyneri (patlayıcı yüklü): oluklu sac + uyarı şeridi. */
  _renderCargo(r, x, y, t) {
    if (this.done) {
      r.rect(x, y + this.h - 6, this.w, 6, PAL.smokeDark);
      r.rect(x + 3, y + this.h - 9, 8, 3, PAL.contRedDark);
      r.rect(x + this.w - 11, y + this.h - 8, 9, 2, PAL.contRedDark);
      return;
    }
    r.rect(x, y, this.w, this.h, PAL.contRedDark);
    r.rect(x + 1, y + 1, this.w - 2, this.h - 2, PAL.contRed);
    for (let px = x + 3; px < x + this.w - 2; px += 4) r.rect(px, y + 3, 1, this.h - 6, PAL.contRedDark);
    r.rect(x + 2, y + this.h / 2 - 3, this.w - 4, 6, PAL.hazard);
    for (let px = x + 2; px < x + this.w - 2; px += 6) r.rect(px, y + this.h / 2 - 3, 3, 6, PAL.outline);
    if (Math.floor(t * 2) % 2) r.rect(x + this.w - 6, y + 2, 3, 3, PAL.timerRed);
  }

  /** Güç şalteri (laboratuvar): kutu + kol. */
  _renderBreaker(r, x, y, t) {
    r.rect(x, y, this.w, this.h, PAL.labDark);
    r.rect(x + 1, y + 1, this.w - 2, this.h - 2, PAL.labMid);
    r.rect(x + 3, y + 3, this.w - 6, this.h - 6, PAL.labDeep);
    const on = this.done;
    r.rect(x + 5, on ? y + 4 : y + this.h - 10, 4, 6, on ? PAL.switchOn : PAL.switchOff);
    r.rect(x + 2, y - 3, this.w - 4, 3, on ? PAL.switchOn : (Math.floor(t * 3) % 2 ? PAL.switchOff : PAL.labDark));
  }

  /** Temasla alınan anahtar. */
  _renderKey(r, x, y, t) {
    if (this.done) return;
    const bob = Math.round(Math.sin(t * 3) * 2);
    const yy = y + bob;
    r.setAlpha(0.25);
    r.circle(x + 6, yy + 6, 9, PAL.gold);
    r.setAlpha(1);
    r.rect(x + 1, yy, 6, 6, PAL.goldDark);
    r.rect(x + 2, yy + 1, 4, 4, PAL.gold);
    r.rect(x + 3, yy + 2, 2, 2, PAL.goldDark);
    r.rect(x + 4, yy + 6, 2, 8, PAL.gold);
    r.rect(x + 6, yy + 10, 3, 2, PAL.gold);
    r.rect(x + 6, yy + 13, 2, 1, PAL.gold);
  }

  /** Temasla alınan harita parçası (yırtık parşömen). */
  _renderMap(r, x, y, t) {
    if (this.done) return;
    const bob = Math.round(Math.sin(t * 3 + this.x) * 2);
    const yy = y + bob;
    r.setAlpha(0.25);
    r.circle(x + 7, yy + 7, 10, PAL.parchment);
    r.setAlpha(1);
    r.rect(x, yy + 1, 14, 12, PAL.parchmentDark);
    r.rect(x + 1, yy, 12, 12, PAL.parchment);
    r.rect(x + 3, yy + 3, 5, 1, PAL.mapInk);
    r.rect(x + 7, yy + 4, 1, 4, PAL.mapInk);
    r.rect(x + 8, yy + 8, 3, 1, PAL.mapInk);
    r.rect(x + 9, yy + 6, 2, 2, PAL.timerRed);
  }
}

// ---------------------------------------------------------------------------
// S7 — Asansör (hareketli platformda savunma)
// ---------------------------------------------------------------------------

/**
 * Oyuncu üstüne basınca yükselen geniş platform. `stops` noktalarında bağlı pusu dalgası
 * başlar; dalga temizlenene dek asansör bekler. Pusunun sınırı ve zemini platformla birlikte hareket eder.
 */
class Lift {
  constructor(def, features) {
    this.def = def;
    this.features = features;
    this.x = def.x;
    this.y = def.yBottom;
    this.prevX = this.x;
    this.prevY = this.y;
    this.w = def.w;
    this.h = 6;
    this.dx = 0;
    this.dy = 0;
    this.solid = true;
    this.state = 'idle';     // idle → move → hold → ... → done
    this.stopIndex = 0;
    this.arena = null;
    this.t = 0;
    this.leftT = 0;          // F5: oyuncunun asansörün altında kaldığı süre
  }

  get nextY() {
    const s = this.def.stops[this.stopIndex];
    return s ? s.y : this.def.yTop;
  }

  update(dt, player) {
    this.prevX = this.x;
    this.prevY = this.y;
    this.t += dt;
    const d = this.def;
    // F5: oyuncu asansörü kaçırdıysa / yolculukta düştüyse (asansörün altında kaldıysa) kısa beklemeden sonra
    // asansör geri iner ve en altta yeniden bekler. Temizlenmiş duraklarda bir daha durmaz.
    const below = player && player.alive && player.platform !== this && player.bottom > this.y + LIFT_LEFT_GAP;
    if (this.state !== 'idle' && this.state !== 'return' && below) {
      this.leftT += dt;
      if (this.leftT >= LIFT_RETURN_DELAY) {
        this.state = 'return';
        this.arena = null;
        bus.emit('lift:return', { x: this.x + this.w / 2, y: this.y });
      }
    } else {
      this.leftT = 0;
    }
    if (this.state === 'return') {
      this.y = Math.min(d.yBottom, this.y + d.speed * LIFT_RETURN_SPEED * dt);
      if (this.y >= d.yBottom - 0.01) {
        this.y = d.yBottom;
        this.state = 'idle';
        this.stopIndex = 0;
      }
    } else if (this.state === 'idle') {
      if (player && player.alive && player.platform === this && player.onGround) {
        this.state = 'move';
        bus.emit('lift:start', { x: this.x + this.w / 2, y: this.y });
      }
    } else if (this.state === 'move') {
      const target = this.nextY;
      this.y = Math.max(target, this.y - d.speed * dt);
      if (this.y <= target + 0.01) {
        this.y = target;
        const stop = d.stops[this.stopIndex];
        const stopArena = stop && this.features.scene.arenas.find((a) => a.id === stop.arena);
        if (stop && stopArena && stopArena.state === 'cleared') {
          // İkinci binişte temizlenmiş durakta beklemeden devam et
          this.stopIndex++;
        } else if (stop) {
          this.state = 'hold';
          this.arena = this.features.scene.arenas.find((a) => a.id === stop.arena) || null;
          if (this.arena) this.arena.forceStart = true;
          bus.emit('lift:stop', { x: this.x + this.w / 2, y: this.y, banner: stop.banner || null });
        } else {
          this.state = 'done';
          bus.emit('lift:top', { x: this.x + this.w / 2, y: this.y });
        }
      }
    } else if (this.state === 'hold') {
      // Asansörden düşüp şaftın dibinde kalan düşman olmuş sayılır (çukur KO'su gibi); yoksa dalga bitmez, asansör bekler
      if (this.arena) {
        for (const m of this.arena.members) {
          if (m.alive && !m.removed && m.y > this.y + LIFT_FELL_GAP) {
            bus.emit('enemy:envko', { enemy: m, kind: 'pit', x: m.cx, y: m.cy });
            m.die(null);
          }
        }
      }
      if (!this.arena || this.arena.state === 'cleared') {
        this.stopIndex++;
        this.arena = null;
        this.state = 'move';
        bus.emit('lift:resume', { x: this.x + this.w / 2, y: this.y });
      }
    }
    // Bağlı pusular platformla birlikte hareket eder (sınır ve doğma zemini)
    for (const s of d.stops) {
      const a = this.features.scene.arenas && this.features.scene.arenas.find((ar) => ar.id === s.arena);
      if (!a || a.state === 'cleared') continue;
      a.bounds.y = this.y - (s.above ?? 12 * TS);
      a.groundY = this.y;
    }
    this.dx = 0;
    this.dy = this.y - this.prevY;
  }

  render(r, alpha) {
    const x = r.snap(this.prevX + (this.x - this.prevX) * alpha);
    const y = r.snap(this.prevY + (this.y - this.prevY) * alpha);
    const top = this.def.yTop - 40;
    // Halatlar
    r.rect(x + 6, top, 2, y - top, PAL.ironDark);
    r.rect(x + this.w - 8, top, 2, y - top, PAL.ironDark);
    // Kafes korkuluk + güverte
    r.rect(x, y - 14, this.w, 2, PAL.steelDark);
    for (let px = x; px <= x + this.w - 2; px += 12) r.rect(px, y - 14, 2, 14, PAL.steelDark);
    r.rect(x, y, this.w, 6, PAL.steelDeep);
    r.rect(x, y, this.w, 2, PAL.steelLight);
    for (let px = x + 2; px < x + this.w - 2; px += 8) {
      r.rect(px, y + 3, 4, 2, PAL.hazard);
      r.rect(px + 4, y + 3, 4, 2, PAL.outline);
    }
    // Durum ışığı
    const lamp = this.state === 'hold' ? (Math.floor(this.t * 6) % 2 ? PAL.timerRed : PAL.outline) : this.state === 'move' ? PAL.switchOn : PAL.gold;
    r.rect(x + this.w / 2 - 2, y - 18, 4, 4, lamp);
  }

  drawDebug(r) {
    r.strokeRect(this.x, this.y, this.w, this.h, '#2ce8f5');
  }
}

class Switch {
  constructor(def) {
    this.id = nextId++;
    this.def = def;
    this.team = 'prop';
    this.alive = true;
    this.w = 10;
    this.h = 18;
    this.x = def.x - this.w / 2;
    this.y = def.y - this.h;
    this.on = false;
    this.flash = 0;
  }

  get cx() {
    return this.x + this.w / 2;
  }

  canBeHit() {
    return !this.on;
  }

  hurtbox() {
    return { x: this.x - 2, y: this.y, w: this.w + 4, h: this.h };
  }

  receiveHit() {
    if (this.on) return false;
    this.on = true;
    this.alive = false;
    this.flash = 0.12;
    bus.emit('switch:on', { sw: this, x: this.cx, y: this.y + 4 });
    return true;
  }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt);
  }

  render(r) {
    const x = Math.round(this.x);
    const y = Math.round(this.y);
    r.rect(x + 1, y + 10, 8, 8, PAL.gateMetalDark);
    r.rect(x + 2, y + 11, 6, 1, PAL.gateMetalLight);
    // Kol: kapalıyken sola, açıkken sağa yatık
    const knobX = this.on ? x + 7 : x;
    for (let i = 0; i < 7; i++) r.rect(this.on ? x + 4 + Math.floor(i / 2) : x + 5 - Math.floor(i / 2), y + 10 - i, 2, 1, PAL.gateMetalLight);
    r.rect(knobX, y + 1, 4, 4, this.on ? PAL.switchOn : PAL.switchOff);
    r.rect(knobX + 1, y + 1, 1, 1, PAL.white);
    if (this.flash > 0) {
      r.setAlpha(0.7);
      r.rect(x, y, this.w, this.h, PAL.white);
      r.setAlpha(1);
    }
  }
}

class Gate {
  constructor(def) {
    this.def = def;
    this.id = def.id;
    this.x = def.tx0 * TS;
    this.y = def.ty0 * TS;
    this.w = (def.tx1 - def.tx0 + 1) * TS;
    this.h = (def.ty1 - def.ty0 + 1) * TS;
    this.state = 'closed';   // closed → opening → open
    this.t = 0;
  }

  open() {
    if (this.state !== 'closed') return false;
    this.state = 'opening';
    this.t = 0;
    return true;
  }

  /** Asma köprü: menteşe sağ uçta; kapalıyken dik, açılırken yatay konuma iner. */
  _renderBridge(r) {
    const k = this.state === 'opening' ? Math.min(1, this.t / (GATE_OPEN_TIME * 2)) : 0;
    const ang = (Math.PI / 2) * (1 - k * k);
    const px = this.x + this.w;
    const py = this.y;
    const len = this.w;
    for (let i = 0; i < len; i += 2) {
      const bx = Math.round(px - Math.cos(ang) * i);
      const by = Math.round(py - Math.sin(ang) * i);
      r.rect(bx - 2, by, 3, 4, PAL.woodDark);
      r.rect(bx - 1, by, 1, 4, i % 8 < 2 ? PAL.nail : PAL.wood);
    }
    // Zincir: köprü ucundan sur tepesine
    const ex = px - Math.cos(ang) * len;
    const ey = py - Math.sin(ang) * len;
    const topY = py - len - 6;
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      r.rect(Math.round(ex + (px - ex) * u), Math.round(ey + (topY - ey) * u), 2, 2, PAL.ironDark);
    }
  }

  render(r) {
    if (this.state === 'open') return;
    if (this.def.bridge) {
      this._renderBridge(r);
      return;
    }
    const k = this.state === 'opening' ? Math.min(1, this.t / GATE_OPEN_TIME) : 0;
    const hatch = this.def.hatch;
    // Kapı: yukarı kayar · Kapak: yana kayar
    const ox = hatch ? Math.round(k * this.w) : 0;
    const oy = hatch ? 0 : -Math.round(k * this.h);
    const x = this.x + ox;
    const y = this.y + oy;
    const w = this.w - (hatch ? ox : 0);
    const h = this.h + (hatch ? 0 : oy);
    if (w <= 0 || h <= 0) return;
    const yy = hatch ? y : this.y;
    r.rect(x, yy, w, h, PAL.gateMetalDark);
    r.rect(x + 1, yy + 1, Math.max(0, w - 2), Math.max(0, h - 2), PAL.gateMetal);
    if (hatch) {
      for (let sx = x + 2; sx < x + w - 2; sx += 6) {
        r.rect(sx, yy + 2, 3, 3, PAL.gateStripe);
        r.rect(sx + 3, yy + 2, 3, 3, PAL.outline);
      }
      r.rect(x + 1, yy + 1, w - 2, 1, PAL.gateMetalLight);
    } else {
      for (let py = yy + 4; py < yy + h - 2; py += 8) r.rect(x + 2, py, w - 4, 1, PAL.gateMetalLight);
      for (let py = yy + h - 6; py >= yy && py > yy + h - 12; py -= 6) {
        for (let sx = x + 1; sx < x + w - 1; sx += 4) {
          r.rect(sx, py, 2, 3, PAL.gateStripe);
          r.rect(sx + 2, py, 2, 3, PAL.outline);
        }
      }
      r.rect(x + w / 2 - 2, yy + Math.floor(h / 2) - 4, 4, 2, PAL.switchOff);
    }
  }
}

// ---------------------------------------------------------------------------
// Kovalamaca duvarı (çığ)
// ---------------------------------------------------------------------------

class ChaseWall {
  constructor(def) {
    this.def = def;
    this.state = 'idle';     // idle → run → done
    this.x = def.start;
    this.prevX = def.start;
    this.pause = 0;
    this.t = 0;
    this.boomT = 0.8;        // 'blast': cephede aralıklı patlama
  }

  get active() {
    return this.state === 'run';
  }
}

// ---------------------------------------------------------------------------
// Yönetici
// ---------------------------------------------------------------------------

export class LevelFeatures {
  /** @param {import('../scenes/LevelScene.js').LevelScene} scene */
  constructor(scene) {
    this.scene = scene;
    const L = scene.level;
    this.level = L;
    this.objectives = L.objectives.map((d) => new Objective(d));
    // F5: aynı bölümdeki köylüler sırayla farklı tipte (çiftçi → kadın → yaşlı)
    let vi = 0;
    for (const o of this.objectives) if (o.kind === 'cage' || o.kind === 'cell') o.villagerType = vi++ % 3;
    this.switches = L.switches.map((d) => new Switch(d));
    this.gates = L.gates.map((d) => new Gate(d));
    // F5 zorluk: kovalamaca hızı (bölüm her yüklemede yeniden kurulur, yerinde ölçeklemek güvenli)
    if (L.chase && !L.chase.diffScaled) {
      L.chase.speed *= diff('CHASE');
      L.chase.maxSpeed *= diff('CHASE');
      L.chase.diffScaled = true;
    }
    this.chase = L.chase ? new ChaseWall(L.chase) : null;
    this.label = L.objectiveLabel || '';
    this.t = 0;
    // F3: asansörler (S7) seviyenin platform listesine katılır (fizik + çizim)
    this.lifts = (L.lifts || []).map((d) => new Lift(d, this));
    for (const lf of this.lifts) L.platforms.push(lf);
    // F3: konum tetikleri → featureEvents
    this.triggers = (L.triggers || []).map((d) => ({ ...d, fired: false }));
    // F5: yan karakterler (kurtarılan köylüler)
    this.friends = (L.friends || []).map((d) => ({
      ...d, type: FRIENDS[d.id] ? FRIENDS[d.id].type : 0, name: FRIENDS[d.id] ? FRIENDS[d.id].name : '',
      met: false, near: false, talkT: 0, lineIdx: -1, facing: -1,
    }));
    // F4 (S5): geri sayım — { left, total, label, running }
    const secs = L.timer ? Math.round(L.timer.seconds * diff('TIMER')) : 0;   // F5 zorluk: geri sayım süresi
    this.timer = L.timer ? { left: secs, total: secs, label: L.timer.label || 'SURE', running: true, stopOn: L.timer.stopOn || 'objectives', tick: Math.ceil(secs) } : null;

    // Kristaller: kayıtta alınmış olanlar soluk "hayalet" olarak görünür, tekrar puan vermez
    const save = scene.game.save;
    const mask = scene._persists() && save.crystalMask ? save.crystalMask(L.id) : 0;
    this.crystals = L.crystals.map((c) => ({ ...c, had: !!(mask & (1 << c.index)), got: false }));
    this.crystalsRun = 0;

    // Dinleyiciler sahne bağlamıyla kaydolur: sahne kapanınca SceneManager otomatik siler
    bus.on('switch:on', (e) => this._onSwitch(e.sw), scene);
    bus.on('objective:hit', (e) => {
      if (e.final) this._onObjectiveDone(e.obj);
    }, scene);
  }

  // ---------------- Sorgular ----------------

  get objectiveTotal() {
    return this.objectives.length;
  }

  get objectiveCount() {
    return this.objectives.filter((o) => o.done).length;
  }

  get objectivesDone() {
    return this.objectiveCount >= this.objectiveTotal;
  }

  /** Çıkış kapısı kullanılabilir mi. */
  get exitOpen() {
    return !this.level.exitLocked || this.objectivesDone;
  }

  get crystalTotal() {
    return this.crystals.length;
  }

  /** `when` bayraklı kristaller (ör. kum fırtınasında görünen) betiğin o bayrağı açıkken görünür. */
  _crystalVisible(c) {
    if (!c.when) return true;
    const s = this.scene.script;
    return !!(s && s[c.when]);
  }

  /** Kayıtlı + bu girişte alınan kristal sayısı. */
  get crystalCount() {
    return this.crystals.filter((c) => c.had || c.got).length;
  }

  /** Dövüş sisteminin hedef listesine eklenen vurulabilir nesneler. */
  targets() {
    const out = [];
    for (const o of this.objectives) if (!o.done && !o.touch) out.push(o);
    for (const s of this.switches) if (!s.on) out.push(s);
    return out;
  }

  gate(id) {
    return this.gates.find((g) => g.id === id) || null;
  }

  // ---------------- Olaylar ----------------

  _openGate(id) {
    const g = this.gate(id);
    if (g && g.open()) bus.emit('gate:open', { gate: g, x: g.x + g.w / 2, y: g.y + g.h / 2 });
  }

  _onSwitch(sw) {
    if (sw.def.gate) this._openGate(sw.def.gate);
    if (sw.def.event) bus.emit('feature:event', { name: sw.def.event, x: sw.cx, y: sw.y });
  }

  /** Geri sayımı durdurur (hedefler bitti / boss odasına girildi). */
  stopTimer() {
    if (!this.timer || !this.timer.running) return;
    this.timer.running = false;
    bus.emit('timer:stopped', { left: this.timer.left });
  }

  /** Özellik 6: yaklaşılan kurtarılmış dost faydasını açar (kalıcı kayıt + bildirim; Osman kapıyı açar). */
  _friendPerk(f) {
    const sc = this.scene;
    const save = sc.game.save;
    if (!save || !save.isRescued || !save.isRescued(f.id)) return;
    const msg = save.meetFriend(f.id, this.level.id);
    if (msg) bus.emit('perk:open', { id: f.id, text: msg, x: f.x, y: f.y - 20 });
    if (f.opens && !f.opened) {
      f.opened = true;
      if (this.gate(f.opens) && this.gate(f.opens).state === 'closed') {
        bus.emit('perk:open', { id: f.id, text: 'OSMAN: BU KAPIYI BILIRIM!', x: f.x, y: f.y - 20 });
        this._openGate(f.opens);
      }
    }
  }

  /** Köyde kafesi kırılan köylüyü kalıcı kaydeder (kafes sırası: Hasan, Ayse, Osman). */
  _rescueFromCage(obj) {
    if (obj.kind !== 'cage' || this.level.id !== 'village') return;
    const save = this.scene.game.save;
    const id = ['hasan', 'ayse', 'osman'][obj.villagerType];
    if (id && save && save.rescue && save.rescue(id)) bus.emit('friend:rescued', { id });
  }

  /** Kristal pusulası: oyuncuya en yakın ALINMAMIŞ ve görünür kristal (yoksa null). */
  nearestCrystal() {
    const p = this.scene.player;
    let best = null;
    let bd = Infinity;
    for (const c of this.crystals) {
      if (c.had || c.got || !this._crystalVisible(c)) continue;
      const d = Math.hypot(c.x - p.cx, c.y - p.cy);
      if (d < bd) { bd = d; best = c; }
    }
    return best ? { crystal: best, dist: bd } : null;
  }

  /** Ekran-uzayı kristal pusulası: ekran kenarında en yakın kristale dönük parıltılı ok; yakında nabız gibi atar. */
  renderCompass(r, cam) {
    const save = this.scene.game.save;
    if (!save || !save.perks || !save.perks.crystalCompass) return;
    const nc = this.nearestCrystal();
    if (!nc) return;
    const FP = CONFIG.FRIEND_PERKS;
    const c = nc.crystal;
    const sx = c.x - cam.x;
    const sy = c.y - cam.y;
    const W = CONFIG.VIEW_W;
    const H = CONFIG.VIEW_H;
    const E = FP.COMPASS_EDGE;
    const t = this.t;
    const near = nc.dist < FP.COMPASS_NEAR;
    const pulse = near ? 0.5 + 0.5 * Math.sin(t * 12) : 0.5 + 0.5 * Math.sin(t * 3);
    // Ekran içindeyse kristalin üstünde işaret; dışındaysa kenara kenetli ok
    const inside = sx > E && sx < W - E && sy > E + 14 && sy < H - E;
    let ax = Math.max(E, Math.min(W - E, sx));
    let ay = Math.max(E + 14, Math.min(H - E, sy));
    let dx = sx - W / 2;
    let dy = sy - H / 2;
    if (inside) { ax = sx; ay = sy - 16; dx = 0; dy = 1; }
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const px = -dy;
    const py = dx;
    const grow = near ? Math.round(pulse * 2) : 0;
    r.setAlpha(0.25 + 0.25 * pulse);
    r.circle(Math.round(ax), Math.round(ay), 8 + grow, PAL.crystalGlow);
    r.setAlpha(1);
    // Ok ucu (üçgen): uç + iki kanat, gövde
    const tipX = ax + dx * (5 + grow);
    const tipY = ay + dy * (5 + grow);
    for (let k = 0; k <= 8; k++) {
      const hw = k < 5 ? Math.floor(k * 0.7) + (k > 2 ? grow : 0) : 0;   // başlık genişler, gövde tek piksel
      for (let s = -hw; s <= hw; s++) {
        const col = s === 0 ? PAL.white : k < 5 ? PAL.crystalLight : PAL.crystal;
        r.pixel(Math.round(tipX - dx * k + px * s), Math.round(tipY - dy * k + py * s), col);
      }
    }
    if (Math.floor(t * 6) % 4 === 0) r.pixel(Math.round(ax + px * 5), Math.round(ay + py * 5), PAL.white);
  }

  _onObjectiveDone(obj) {
    this._rescueFromCage(obj);
    if (obj.def.opens) this._openGate(obj.def.opens);
    if (obj.def.event) bus.emit('feature:event', { name: obj.def.event, x: obj.cx, y: obj.y });
    const done = this.objectivesDone;
    // F4: tüm hedefler bitince açılan kapı (ör. tapınak kapısı) ve hedefe bağlı geri sayımın durması
    if (done && this.level.allObjectivesOpen) this._openGate(this.level.allObjectivesOpen);
    if (done && this.level.allObjectivesEvent) bus.emit('feature:event', { name: this.level.allObjectivesEvent, x: obj.cx, y: obj.y });
    if (done && this.timer && this.timer.stopOn === 'objectives') this.stopTimer();
    bus.emit('objective:done', {
      obj, count: this.objectiveCount, total: this.objectiveTotal, all: done, say: obj.def.say,
    });
  }

  // ---------------- Güncelleme ----------------

  update(dt) {
    this.t += dt;
    const sc = this.scene;
    const p = sc.player;
    for (const o of this.objectives) {
      o.update(dt);
      // Temasla alınan hedefler (anahtar, harita parçası)
      if (o.touch && !o.done && p.alive && aabbOverlap(p, o)) o.collect();
    }
    for (const s of this.switches) s.update(dt);

    for (const g of this.gates) {
      if (g.state !== 'opening') continue;
      g.t += dt;
      const d = g.def;
      if (g.t >= GATE_OPEN_TIME * (d.bridge ? 2 : 1)) {
        g.state = 'open';
        // Asma köprü inince yürünebilir olur; kapı / kapak boşalır
        const tile = d.bridge ? T.ONEWAY : T.EMPTY;
        for (let ty = d.ty0; ty <= d.ty1; ty++) {
          for (let tx = d.tx0; tx <= d.tx1; tx++) {
            this.level.set(tx, ty, tile);
            if (sc.tiles) sc.tiles.rebuildAt(tx, ty);
          }
        }
        if (d.bridge) bus.emit('bridge:down', { x: g.x + g.w / 2, y: g.y });
      }
    }

    // F5 yan karakterler: yaklaşınca sıradaki söz + ilk karşılaşmada hediye
    for (const f of this.friends) {
      const dx = p.cx - f.x;
      const near = p.alive && Math.abs(dx) < FRIEND_RANGE && Math.abs(p.bottom - f.y) < 40;
      if (Math.abs(dx) > 4) f.facing = dx < 0 ? -1 : 1;
      if (near && !f.near && f.talkT < 1) {
        f.lineIdx = (f.lineIdx + 1) % f.lines.length;
        f.talkT = FRIEND_TALK_TIME;
        if (!f.met) {
          f.met = true;
          if (sc.pickups && f.gift.length) sc.pickups.spawnLoot(f.gift, f.x, f.y - 16);
          bus.emit('friend:meet', { id: f.id, x: f.x, y: f.y - 20 });
        }
        this._friendPerk(f);
      }
      f.near = near;
      if (f.talkT > 0) f.talkT = Math.max(0, f.talkT - dt);
    }

    // Konum tetikleri
    for (const tr of this.triggers) {
      if (tr.fired || !p.alive) continue;
      if (aabbOverlap(p, tr)) {
        tr.fired = true;
        bus.emit('feature:event', { name: tr.event, x: p.cx, y: p.cy });
      }
    }

    // Geri sayım (S5): son 10 saniyede her saniye uyarı, bitince oyuncu kaybeder
    const tm = this.timer;
    // `paused`: mini boss dövüşü sırasında sayaç durur (LevelScene kurar) — dövüş süreyi yemez
    if (tm && tm.running && p.alive && !tm.paused) {
      tm.left = Math.max(0, tm.left - dt);
      const sec = Math.ceil(tm.left);
      if (sec < tm.tick) {
        tm.tick = sec;
        if (sec <= 10 && sec > 0) bus.emit('timer:tick', { left: sec });
      }
      if (tm.left <= 0) {
        tm.running = false;
        bus.emit('timer:expired', {});
      }
    }

    // Kristaller (oyuncu temas edince) — `when` koşullu kristal yalnızca betik bayrağı açıkken görünür
    for (const c of this.crystals) {
      if (c.had || c.got || !p.alive) continue;
      if (!this._crystalVisible(c)) continue;
      if (aabbOverlap(p, { x: c.x - 6, y: c.y - 8, w: 12, h: 16 })) {
        c.got = true;
        this.crystalsRun++;
        // Özellik 9: son kristal bir Kısım'ın 24'ünü tamamlarsa bonus bölüm açılır → bildirim (kristal bandının ÜSTÜNE)
        let opened = [];
        if (sc._persists() && sc.game.save.collectCrystal) {
          const save = sc.game.save;
          const before = save.bonusUnlocks();
          if (save.collectCrystal(this.level.id, c.index)) opened = save.bonusUnlocks().filter((id) => !before.includes(id));
        }
        bus.emit('crystal:collect', { x: c.x, y: c.y, count: this.crystalCount, total: this.crystalTotal });
        for (const id of opened) sc.announceBonus(id);
      }
    }

    if (this.chase) this._updateChase(dt);
  }

  /**
   * F4 dikey kovalamaca: aşağıdan YÜKSELEN lav / su. Oyuncu tetik yüksekliğini geçince başlar;
   * yakalarsa hasar + yukarı fırlatma; kamera yüzeyin altına inemez.
   */
  _updateRise(dt) {
    const c = this.chase;
    const d = c.def;
    const sc = this.scene;
    const p = sc.player;
    c.prevX = c.x;
    c.t += dt;
    if (c.state === 'idle') {
      if (p.alive && (d.armed === undefined || d.armed) && p.bottom < d.trigger) {
        c.state = 'run';
        c.x = d.start;
        c.prevX = c.x;
        bus.emit('chase:start', { kind: d.kind, banner: d.banner, x: p.cx, y: c.x });
      }
      return;
    }
    if (c.state !== 'run') return;
    if (c.pause > 0) c.pause -= dt;
    else {
      const gap = c.x - p.bottom;
      const speed = gap > 150 ? d.maxSpeed : d.speed + Math.min(14, c.t * 0.5);
      c.x = Math.max(d.end, c.x - speed * dt);
    }
    for (const e of sc.enemies) {
      if (e.alive && e.bottom > c.x + 6) e.die(null);
    }
    if (p.alive && p.bottom > c.x + 3) {
      if (p.takeDamage(d.damage, p.cx, { knockY: 470 })) {
        c.pause = 1.2;
        bus.emit('chase:caught', { x: p.cx, y: p.bottom });
      }
    }
    const cam = sc.camera;
    const maxY = Math.min(this.level.pixelH, Math.max(CONFIG.VIEW_H, c.x + 48));
    cam.setBounds(0, 0, this.level.pixelW, maxY);
    if (c.x <= d.end) {
      c.state = 'done';
      cam.setBounds(0, 0, this.level.pixelW, this.level.pixelH);
      bus.emit('chase:end', { kind: d.kind, x: p.cx });
    }
  }

  _updateChase(dt) {
    const c = this.chase;
    const d = c.def;
    if (d.axis === 'y') {
      this._updateRise(dt);
      return;
    }
    const sc = this.scene;
    const p = sc.player;
    c.prevX = c.x;
    c.t += dt;
    if (c.state === 'idle') {
      if (p.alive && (d.armed === undefined || d.armed) && p.cx > d.trigger) {
        c.state = 'run';
        c.x = d.start;
        c.prevX = c.x;
        bus.emit('chase:start', { kind: d.kind, banner: d.banner, x: c.x });
      }
      return;
    }
    if (c.state !== 'run') return;

    if (c.pause > 0) c.pause -= dt;
    else {
      // Esneklik: oyuncu çok önde kalırsa duvar hızlanır (gerilim hep ekranda)
      const gap = p.x - c.x;
      const speed = gap > 150 ? d.maxSpeed : d.speed + Math.min(18, c.t * 0.8);
      c.x = Math.min(d.end, c.x + speed * dt);
    }

    // Patlama cephesi (tren): aralıklı patlamalar, kopan vagon parçaları
    if (d.kind === 'blast') {
      c.boomT -= dt;
      if (c.boomT <= 0) {
        c.boomT = 0.55 + ((c.t * 7.3) % 1) * 0.5;
        const cam = sc.camera;
        bus.emit('chase:boom', { x: c.x - 6, y: cam.y + 40 + ((c.t * 53) % 1) * (CONFIG.VIEW_H - 70) });
      }
    }
    // Duvarın gerisindeki düşmanları süpürür
    for (const e of sc.enemies) {
      if (e.alive && e.cx < c.x) e.die(null);
    }
    // Oyuncuyu yakaladı mı
    if (p.alive && p.x < c.x - 2) {
      if (p.takeDamage(d.damage, c.x - 40, { knockY: 300 })) {
        p.vx = 260;
        c.pause = 1.1;
        bus.emit('chase:caught', { x: p.cx, y: p.cy });
      }
    }
    // Kamera duvarın gerisine kayamaz
    const cam = sc.camera;
    const minX = Math.max(0, Math.min(c.x - 40, this.level.pixelW - CONFIG.VIEW_W));
    cam.setBounds(minX, 0, this.level.pixelW - minX, this.level.pixelH);

    if (c.x >= d.end) {
      c.state = 'done';
      cam.setBounds(0, 0, this.level.pixelW, this.level.pixelH);
      bus.emit('chase:end', { kind: d.kind, x: c.x });
    }
  }

  // ---------------- Çizim ----------------

  /** Dünya katmanı (tile'ların üstü, varlıkların arkası): kapılar, hücreler, şalterler, kristaller. */
  renderBack(r) {
    const t = this.t;
    for (const g of this.gates) g.render(r);
    for (const o of this.objectives) o.render(r, t);
    for (const s of this.switches) s.render(r);
    for (const f of this.friends) {
      const talk = f.talkT > 0;
      const bob = talk ? 0 : Math.floor(t * 1.6) % 2;
      drawVillager(r, Math.round(f.x), Math.round(f.y) - bob, talk ? 'wave' : 'idle', f.facing, Math.floor(t * (talk ? 6 : 2)), f.type);
    }
    for (const c of this.crystals) {
      if (c.got) continue;
      if (!this._crystalVisible(c)) continue;
      const bob = Math.round(Math.sin(t * 3 + c.index) * 2);
      const x = Math.round(c.x);
      const y = Math.round(c.y) + bob;
      if (c.had) {
        // Daha önce alınmış: soluk dış hat
        r.setAlpha(0.35);
        this._crystalShape(r, x, y, PAL.crystalLight, PAL.crystalLight, PAL.crystalLight);
        r.setAlpha(1);
        continue;
      }
      r.setAlpha(0.22 + 0.1 * Math.sin(t * 5));
      r.circle(x, y, 9, PAL.crystalGlow);
      r.setAlpha(1);
      this._crystalShape(r, x, y, PAL.crystal, PAL.crystalLight, PAL.crystalDark);
      if (Math.floor(t * 4 + c.index) % 5 === 0) r.rect(x + 3, y - 6, 1, 1, PAL.white);
    }
  }

  _crystalShape(r, x, y, mid, light, dark) {
    r.rect(x - 1, y - 7, 2, 1, light);
    r.rect(x - 2, y - 6, 4, 2, light);
    r.rect(x - 3, y - 4, 6, 4, mid);
    r.rect(x - 4, y - 2, 8, 2, mid);
    r.rect(x - 3, y, 6, 3, dark);
    r.rect(x - 2, y + 3, 4, 2, dark);
    r.rect(x - 1, y + 5, 2, 1, dark);
    r.rect(x - 1, y - 4, 1, 3, light);
  }

  /**
   * Köylü / esir / yan karakter konuşma balonları. Dünya katmanında değil, HUD geçişinde
   * (LevelScene._drawHud, büyük yazı bandından SONRA) çizilir; böylece afiş/toast altında kalmaz.
   * Dünya koordinatları kameraya göre ekrana çevrilir. @returns {{x,y,w,h}[]} çizilen balon dikdörtgenleri
   */
  renderSpeechBubbles(r, cam, player = null) {
    const rects = [];
    // Dunya katmaniyla AYNI kaydirma: Renderer.pushWorld translate(snap(-kamera + sarsinti)); cam = {x, y, sx, sy}
    const ox = -r.snap(-cam.x + (cam.sx || 0));
    const oy = -r.snap(-cam.y + (cam.sy || 0));
    for (const o of this.objectives) {
      const b = o.renderSpeech(r, this.t, ox, oy, player);
      if (b) rects.push(b);
    }
    for (const f of this.friends) {
      if (f.talkT <= 0 || !player) continue;
      if (Math.abs(player.cx - f.x) > SPEECH_RANGE_X || Math.abs((player.y + player.h / 2) - f.y) > SPEECH_RANGE_Y) continue;
      const el = FRIEND_TALK_TIME - f.talkT;
      const b = drawSpeechBubble(r, f.x - ox, f.y - 30 - oy, `${t(f.name)}: ${t(f.lines[f.lineIdx])}`, Math.min(1, f.talkT * 2.5, el * 6));
      if (b) rects.push(b);
    }
    return rects;
  }

  /** Ön katman: çığ duvarı. */
  renderFront(r, alpha, cam) {
    const c = this.chase;
    if (!c || c.state !== 'run') return;
    const x = c.prevX + (c.x - c.prevX) * alpha;
    const t = this.t;
    if (c.def.axis === 'y') {
      this._renderRise(r, x, cam, t, c.def.kind);
      return;
    }
    const top = Math.max(0, cam.y - 8);
    const bottom = Math.min(this.level.pixelH, cam.y + CONFIG.VIEW_H + 8);
    const back = Math.max(cam.x - 8, x - 260);
    if (c.def.kind === 'blast') {
      this._renderBlast(r, x, back, top, bottom, cam, t);
      return;
    }
    if (c.def.kind === 'collapse') {
      this._renderCollapse(r, x, back, top, bottom, cam, t);
      return;
    }
    if (x < back) {
      // Çığ ekranın solunda: kenarda nabız gibi atan kar sisi uyarısı (yakınlığa göre)
      const near = Math.max(0, 1 - (cam.x - x) / 160);
      const pulse = 0.25 + 0.2 * Math.sin(t * 10);
      for (let i = 0; i < 4; i++) {
        r.setAlpha((pulse + near * 0.35) * (1 - i * 0.22));
        r.rect(cam.x + i * 5, top, 5, bottom - top, i === 0 ? PAL.avalanche : PAL.avalancheShade);
      }
      r.setAlpha(1);
      return;
    }
    r.rect(back, top, x - back - 10, bottom - top, PAL.avalancheShade);
    // Yuvarlanan kar kütleleri (dalgalı ön cephe)
    for (let y = top - (Math.floor(t * 60) % 14); y < bottom + 14; y += 14) {
      const k = Math.sin(y * 0.07 + t * 6);
      const fx = x - 12 + Math.round(k * 5);
      r.circle(fx, y, 10, PAL.avalanche);
      r.circle(fx - 9, y + 6, 8, PAL.avalancheShade);
      r.rect(fx + 3, y - 3, 3, 2, PAL.white);
    }
    for (let i = 0; i < 10; i++) {
      const py = top + ((i * 37 + Math.floor(t * 140)) % Math.max(1, bottom - top));
      const px = x + 4 + ((i * 13 + Math.floor(t * 50)) % 18);
      r.rect(px, py, 2, 2, PAL.white);
    }
    r.setAlpha(0.18);
    r.rect(x, top, 26, bottom - top, PAL.avalanche);
    r.setAlpha(1);
  }

  /** Patlama cephesi: duman perdesi + alev dili + kıvılcımlar (ekran dışındayken kenar uyarısı). */
  _renderBlast(r, x, back, top, bottom, cam, t) {
    if (x < back) {
      const near = Math.max(0, 1 - (cam.x - x) / 160);
      const pulse = 0.25 + 0.2 * Math.sin(t * 12);
      for (let i = 0; i < 4; i++) {
        r.setAlpha((pulse + near * 0.35) * (1 - i * 0.22));
        r.rect(cam.x + i * 5, top, 5, bottom - top, i === 0 ? PAL.fire : PAL.fireDark);
      }
      r.setAlpha(1);
      return;
    }
    r.rect(back, top, x - back - 8, bottom - top, PAL.smokeDark);
    for (let y = top - (Math.floor(t * 50) % 16); y < bottom + 16; y += 16) {
      const k = Math.sin(y * 0.09 + t * 7);
      const fx = x - 10 + Math.round(k * 6);
      r.circle(fx - 10, y + 4, 11, PAL.smokeMid);
      r.circle(fx, y, 9, PAL.fireDark);
      r.circle(fx + 2, y + 1, 6, PAL.fire);
      r.rect(fx + 1, y - 2, 4, 3, PAL.fireLight);
    }
    for (let i = 0; i < 12; i++) {
      const py = top + ((i * 41 + Math.floor(t * 120)) % Math.max(1, bottom - top));
      const px = x + 2 + ((i * 17 + Math.floor(t * 70)) % 22);
      r.rect(px, py, 2, 2, i % 3 ? PAL.fireLight : PAL.yellow);
    }
    r.setAlpha(0.16);
    r.rect(x, top, 30, bottom - top, PAL.fire);
    r.setAlpha(1);
  }

  /** Çöken tavan: toz perdesi + düşen taş blokları (tapınak). */
  _renderCollapse(r, x, back, top, bottom, cam, t) {
    if (x < back) {
      const near = Math.max(0, 1 - (cam.x - x) / 160);
      for (let i = 0; i < 4; i++) {
        r.setAlpha((0.3 + near * 0.35) * (1 - i * 0.22));
        r.rect(cam.x + i * 5, top, 5, bottom - top, i === 0 ? PAL.sandstoneLight : PAL.sandstoneDark);
      }
      r.setAlpha(1);
      return;
    }
    r.rect(back, top, x - back - 6, bottom - top, PAL.sandstoneDeep);
    for (let i = 0; i < 9; i++) {
      const fx = x - 30 + ((i * 23) % 34);
      const fy = top + ((i * 47 + Math.floor(t * 260)) % Math.max(1, bottom - top));
      r.rect(fx, fy, 10, 8, PAL.sandstoneDark);
      r.rect(fx, fy, 10, 2, PAL.sandstone);
    }
    r.setAlpha(0.35);
    r.rect(x - 8, top, 28, bottom - top, PAL.sandstoneLight);
    r.setAlpha(1);
  }

  /** Yükselen lav / su yüzeyi (dikey kovalamaca). */
  _renderRise(r, y, cam, t, kind) {
    const W = CONFIG.VIEW_W + 16;
    const x0 = cam.x - 8;
    const bottom = cam.y + CONFIG.VIEW_H + 8;
    if (y > bottom + 20) {
      // Ekranın altında: kenarda yaklaşma uyarısı
      const near = Math.max(0, 1 - (y - bottom) / 160);
      r.setAlpha(0.25 + near * 0.4 + 0.15 * Math.sin(t * 10));
      r.rect(x0, bottom - 14, W, 6, kind === 'water' ? PAL.harborWaterLight : PAL.lava);
      r.setAlpha(1);
      return;
    }
    const water = kind === 'water';
    const deep = water ? PAL.harborWater : PAL.lavaDark;
    const mid = water ? PAL.harborWaterLight : PAL.lava;
    const foam = water ? PAL.harborWaterFoam : PAL.lavaLight;
    r.rect(x0, y + 6, W, Math.max(0, bottom - y), deep);
    for (let i = 0; i < W; i += 8) {
      const k = Math.sin(t * 4 + (x0 + i) * 0.08);
      const h = 6 + Math.round(k * 3);
      r.rect(x0 + i, y + 6 - h, 8, h + 2, mid);
      r.rect(x0 + i, y + 6 - h, 8, 1, foam);
    }
    for (let i = 0; i < 10; i++) {
      const bx = x0 + ((i * 41 + Math.floor(t * 30)) % W);
      const by = y + 12 + ((i * 17 + Math.floor(t * 40)) % 40);
      r.rect(bx, by, 2, 2, foam);
    }
    if (!water) {
      r.setAlpha(0.18);
      r.rect(x0, y - 30, W, 24, PAL.lavaLight);
      r.setAlpha(1);
    }
  }

  drawDebug(r) {
    for (const o of this.objectives) r.strokeRect(o.x, o.y, o.w, o.h, '#feae34');
    for (const s of this.switches) r.strokeRect(s.x, s.y, s.w, s.h, '#63c74d');
    for (const g of this.gates) r.strokeRect(g.x, g.y, g.w, g.h, '#e43b44');
    if (this.chase && this.chase.state === 'run') {
      if (this.chase.def.axis === 'y') r.strokeRect(0, this.chase.x - 2, this.level.pixelW, 4, '#2ce8f5');
      else r.strokeRect(this.chase.x - 2, 0, 4, this.level.pixelH, '#2ce8f5');
    }
  }
}

// ---------------------------------------------------------------------------
// S6 — Karanlık: oyuncunun çevresinde el feneri halkası (ekran koordinatı)
// ---------------------------------------------------------------------------

/**
 * Ekranı karartır, (sx, sy) çevresinde yumuşak kenarlı aydınlık bir daire bırakır.
 * Satır satır dikdörtgenlerle çizilir (gradyan / bileşim işlemi gerekmez).
 * @param {number} radius  tam aydınlık yarıçap
 * @param {number} alpha   karanlık yoğunluğu (0..1)
 */
export function drawDarkness(r, sx, sy, radius, alpha = 0.94) {
  const W = r.width;
  const H = r.height;
  const soft = 18;
  const R2 = radius + soft;
  const top = Math.max(0, Math.floor(sy - R2));
  const bot = Math.min(H, Math.ceil(sy + R2));
  r.setAlpha(alpha);
  if (top > 0) r.rect(0, 0, W, top, PAL.darkness);
  if (bot < H) r.rect(0, bot, W, H - bot, PAL.darkness);
  const STEP = 2;
  for (let y = top; y < bot; y += STEP) {
    const dy = y + STEP / 2 - sy;
    const outer = Math.sqrt(Math.max(0, R2 * R2 - dy * dy));
    r.rect(0, y, Math.max(0, sx - outer), STEP, PAL.darkness);
    r.rect(sx + outer, y, Math.max(0, W - sx - outer), STEP, PAL.darkness);
  }
  // Yumuşak kenar: iç yarıçap ile dış yarıçap arası yarı saydam halka
  r.setAlpha(alpha * 0.55);
  for (let y = top; y < bot; y += STEP) {
    const dy = y + STEP / 2 - sy;
    const outer = Math.sqrt(Math.max(0, R2 * R2 - dy * dy));
    const inner = Math.sqrt(Math.max(0, radius * radius - dy * dy));
    if (outer <= 0) continue;
    if (inner <= 0) {
      r.rect(sx - outer, y, outer * 2, STEP, PAL.darkness);
    } else {
      r.rect(sx - outer, y, outer - inner, STEP, PAL.darkness);
      r.rect(sx + inner, y, outer - inner, STEP, PAL.darkness);
    }
  }
  r.setAlpha(1);
}
