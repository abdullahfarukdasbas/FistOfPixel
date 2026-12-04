// Başarımlar: 25 kalıcı hedef (kayıtta `achievements`). AchievementTracker oyun boyunca tek örnektir (Game kurar),
// EventBus olaylarını dinler, sayaçları artırır, koşulu tutan başarımı açar ve ekranın üstünde kısa bir
// "BASARIM ACILDI" kartı gösterir (Game._render tüm sahnelerin üstüne çizer). Ana menü → BASARIMLAR listeyi açar.
// Tür: counter (sayaç ≥ hedef) · flag (tek seferlik olay) · check (kayıttaki bir değere bakar).

import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';
import { PixelFont } from '../ui/PixelFont.js';

const FRIENDS = ['hasan', 'ayse', 'osman'];

export const ACHIEVEMENTS = Object.freeze([
  { id: 'firstBlood', name: 'ILK KAN', desc: 'ILK DUSMANINI YEN', counter: 'kills', goal: 1 },
  { id: 'kills100', name: 'TEMIZLIKCI', desc: '100 DUSMAN YEN', counter: 'kills', goal: 100 },
  { id: 'kills1000', name: 'KATLIAMCI', desc: '1000 DUSMAN YEN', counter: 'kills', goal: 1000 },
  { id: 'combo20', name: 'KOMBO USTASI', desc: '20 VURUSLUK KOMBO YAP', counter: 'bestCombo', goal: 20 },
  { id: 'combo50', name: 'KOMBO EFSANESI', desc: '50 VURUSLUK KOMBO YAP', counter: 'bestCombo', goal: 50 },
  { id: 'envko10', name: 'ORTAMI KULLAN', desc: '10 DUSMANI VARIL / TUZAKLA YEN', counter: 'envko', goal: 10 },
  { id: 'gold1000', name: 'HAZINE AVCISI', desc: 'TOPLAM 1000 ALTIN TOPLA', counter: 'gold', goal: 1000 },
  { id: 'secrets10', name: 'GIZLI KASIF', desc: '10 GIZLI ALAN BUL', counter: 'secrets', goal: 10 },
  { id: 'crystals12', name: 'KRISTAL AVCISI', desc: '12 PIKSEL KRISTALI TOPLA', counter: 'crystals', goal: 12 },
  { id: 'rescue3', name: 'KURTARICI', desc: 'UC KOYLUYU DE KURTAR', check: (s) => FRIENDS.every((f) => s.isRescued(f)) },
  { id: 'champion', name: 'KALKAN KIRAN', desc: 'BUYUK KALKANLI SAMPIYONU YEN', flag: true },
  { id: 'emperor', name: 'TAHT DEVIREN', desc: 'SIBER IMPARATORU YEN', flag: true },
  { id: 'shadow', name: 'GOLGE AVCISI', desc: 'GOLGE SUIKASTCIYI YEN', flag: true },
  { id: 'omega', name: 'SON SOZ', desc: 'OMEGA CEKIRDEGI YOK ET', flag: true },
  { id: 'mini3', name: 'ARA BOSS AVCISI', desc: '3 ARA BOSS YEN', counter: 'miniboss', goal: 3 },
  { id: 'ulti', name: 'ULTI!', desc: 'ILK ULTI SALDIRINI YAP', counter: 'ulti', goal: 1 },
  { id: 'power1', name: 'GUCLENDIN', desc: 'ILK GUCLENDIRMEYI AL', counter: 'powers', goal: 1 },
  { id: 'power4', name: 'GUC KOLEKSIYONU', desc: 'DORT FARKLI GUCU DE AL', check: (s) => s._achv().powers.length >= 4 },
  { id: 'shop10', name: 'IYI MUSTERI', desc: 'DUKKANDAN 10 KEZ ALISVERIS YAP', counter: 'shop', goal: 10 },
  { id: 'noHit', name: 'DOKUNULMAZ', desc: 'BIR BOLUMU HASAR ALMADAN BITIR', flag: true },
  { id: 'speed', name: 'HIZ CANAVARI', desc: 'BIR BOLUMU 90 SN ALTINDA BITIR', flag: true },
  { id: 'survival10', name: 'HAYATTA KALAN', desc: 'HAYATTA KALMADA 10. DALGAYA ULAS', check: (s) => s.survivalBestWave >= 10 },
  { id: 'bossrush', name: 'BOSS AVCISI', desc: 'BOSS RUSH MODUNU BITIR', check: (s) => s.bossRushBestTime !== null },
  { id: 'story', name: 'HIKAYE KAHRAMANI', desc: 'HIKAYEYI BASTAN SONA BITIR', check: (s) => s.campaignFinished() },
  { id: 'nightmare', name: 'KABUS FATIHI', desc: 'KABUS HIKAYESINI BITIR', check: (s) => s.nightmareConquered() },
]);

export const achievementDef = (id) => ACHIEVEMENTS.find((a) => a.id === id) || null;

const BOSS_FLAGS = { champion: 'champion', emperor: 'emperor', shadow: 'shadow', omega: 'omega' };
const SPEED_TIME = 90;
const CARD_TIME = 3.2;
const FLUSH_EVERY = 3;

export class AchievementTracker {
  constructor(game) {
    this.game = game;
    this.save = game.save;
    this.queue = [];        // gösterilecek kartlar
    this.card = null;       // { def, t }
    this.dirty = false;
    this.flushT = 0;
    this._bind();
    this.checkAll();
  }

  _bind() {
    const on = (ev, fn) => bus.on(ev, fn, this);
    on('enemy:dead', () => this._count('kills'));
    on('enemy:envko', () => this._count('envko'));
    on('combo:hit', (e) => this._max('bestCombo', e.count));
    on('pickup:collect', (e) => { if (e.type === 'coin' && e.amount > 0) this._count('gold', e.amount); });
    on('secret:found', () => this._count('secrets'));
    on('crystal:collect', () => this._count('crystals'));
    on('friend:rescued', () => this.checkAll());
    on('boss:defeated', (e) => {
      const t = e.boss && e.boss.type;
      if (BOSS_FLAGS[t]) this.unlock(BOSS_FLAGS[t]);
    });
    on('miniboss:defeated', () => this._count('miniboss'));
    on('player:ultimate', () => this._count('ulti'));
    on('power:collect', (e) => {
      this.save.notePower(e.id);
      this._count('powers');
    });
    on('shop:buy', () => this._count('shop'));
    on('level:complete', (e) => {
      if (e.noHit) this.unlock('noHit');
      if (Number.isFinite(e.time) && e.time > 0 && e.time < SPEED_TIME) this.unlock('speed');
      this.checkAll();
    });
    on('game:over', () => this.checkAll());
    on('story:end', () => this.checkAll());
  }

  _count(key, n = 1) {
    this.save.addAchvCounter(key, n);
    this.dirty = true;
    this._checkCounter(key);
  }

  _max(key, v) {
    const before = this.save.achvCounter(key);
    if (v <= before) return;
    this.save.maxAchvCounter(key, v);
    this.dirty = true;
    this._checkCounter(key);
  }

  _checkCounter(key) {
    const v = this.save.achvCounter(key);
    for (const a of ACHIEVEMENTS) if (a.counter === key && v >= a.goal) this.unlock(a.id);
    if (key === 'powers') this.checkAll();
  }

  /** Kayıttaki değerlere bakan başarımları ve sayaçları yeniden denetler (eski kayıtlar da açılır). */
  checkAll() {
    const s = this.save;
    for (const a of ACHIEVEMENTS) {
      if (s.achievementUnlocked(a.id)) continue;
      let ok = false;
      try {
        if (a.check) ok = !!a.check(s);
        else if (a.counter) ok = s.achvCounter(a.counter) >= a.goal;
      } catch {
        ok = false;
      }
      if (ok) this.unlock(a.id);
    }
  }

  /** Başarımı açar ve kart kuyruğuna ekler. */
  unlock(id) {
    const def = achievementDef(id);
    if (!def || !this.save.unlockAchievement(id)) return false;
    this.dirty = false;
    this.queue.push(def);
    bus.emit('achievement:unlock', { id, name: def.name });
    return true;
  }

  /** İlerleme yazısı (liste ekranı): sayaçlı başarımlarda "45/100". */
  progressText(def) {
    if (!def.counter) return '';
    return `${Math.min(def.goal, this.save.achvCounter(def.counter))}/${def.goal}`;
  }

  update(dt) {
    if (this.dirty) {
      this.flushT += dt;
      if (this.flushT >= FLUSH_EVERY) {
        this.flushT = 0;
        this.dirty = false;
        this.save.flush();
      }
    }
    if (!this.card && this.queue.length) this.card = { def: this.queue.shift(), t: 0 };
    if (this.card) {
      this.card.t += dt;
      if (this.card.t >= CARD_TIME) this.card = null;
    }
  }

  /** Ekranın üst ortasında kayarak inen başarım kartı. */
  render(r) {
    const c = this.card;
    if (!c) return;
    const k = Math.min(1, c.t * 6, (CARD_TIME - c.t) * 5);
    const w = Math.max(150, PixelFont.measure(c.def.name).w + 40);
    const h = 24;
    const x = Math.round((r.width - w) / 2);
    const y = Math.round(-h + (h + 4) * Math.max(0, k));
    r.rect(x - 1, y - 1, w + 2, h + 2, PAL.outline);
    r.rect(x, y, w, h, '#2e2446');
    r.rect(x, y, w, 1, PAL.gold);
    r.rect(x, y + h - 1, w, 1, PAL.goldDark);
    // Kupa simgesi
    const ix = x + 6;
    const iy = y + 5;
    r.rect(ix, iy, 11, 6, PAL.gold);
    r.rect(ix + 1, iy + 1, 3, 2, '#fff2b0');
    r.rect(ix - 2, iy + 1, 2, 3, PAL.goldDark);
    r.rect(ix + 11, iy + 1, 2, 3, PAL.goldDark);
    r.rect(ix + 4, iy + 6, 3, 4, PAL.goldDark);
    r.rect(ix + 2, iy + 10, 7, 3, PAL.gold);
    r.text('BASARIM ACILDI', x + 24, y + 4, PAL.gold, { shadow: PAL.outline });
    PixelFont.draw(r, c.def.name, x + 24, y + 13, PAL.white, { shadow: PAL.outline });
  }
}
