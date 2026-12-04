// Bölüm seçimi (Paket A → Paket C'de 16 bölümlük 2 Kısımlı kampanya): ana menü → BOLUM SEC.
// Kısım 1 (Bölüm 1–8) ve Kısım 2 (Bölüm 9–16) sekmeli 4×2 ızgarada gösterilir.
// Satırlar arası yukarı/aşağı geçiş veya L tuşu Kısım 1 ↔ Kısım 2 arasında geçiş yapar.
// Açılmış bölümler seçilebilir; seçilen bölüm, o bölüme en güçlü girildiği andaki
// altın / yükseltme / cephaneyle yeni koşu olarak başlar.
// Kilitli bölümler kilit ikonuyla, henüz yapılmamış bölümler "???" olarak görünür.
// Özellik 9: her Kısım'ın ızgarasının altında GİZLİ BONUS kartı (24/24 kristalde açılır). İmleç sırası:
//   Kısım 1 satır 1 → satır 2 → BONUS 1 → Kısım 2 satır 1 → satır 2 → BONUS 2 → başa.
// Özellik 10: N tuşu KAMPANYA ↔ KABUS (ana kampanya bitince açılır). Kâbus görünümü aynı 16 bölümü kendi
//   ilerlemesiyle (açık / fethedilen / yıldız) ve kâbus renkleriyle gösterir; bonus kartı yerine özet şeridi çıkar.

import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';
import { sprites } from '../gfx/SpriteFactory.js';
import { CONFIG } from '../config.js';
import { LEVELS, bonusOfAct } from '../world/LevelList.js';
import { challengesFor } from '../world/Challenges.js';
import { PixelFont } from './PixelFont.js';
import { t } from '../core/i18n.js';

const COLS = 4;
const PER_ACT = 8;
const CARD_W = 84;
const CARD_H = 50;
const CRYSTALS_PER_LEVEL = 3;   // her ana bölümde 3 Piksel Kristali (LevelList'te `crystals` yoksa)
const GAP = 6;
const BONUS_Y = 168;
const BONUS_H = 32;

const BAND_COLORS = {
  village: () => PAL.skySunset[4],
  castle: () => PAL.skyNight[3],
  sewer: () => PAL.acidDark,
  forest: () => PAL.pineMid,
  train: () => PAL.trainSky[3],
  factory: () => PAL.lavaDark,
  skytower: () => PAL.skyStorm[3],
  citadel: () => PAL.citadelSky[3],
  desert: () => PAL.desertSky[3],
  harbor: () => PAL.harborSky[3],
  glacier: () => PAL.glacierSky[3],
  neoncity: () => PAL.neonSky[3],
  volcano: () => PAL.volcanoSky[3],
  biolab: () => PAL.bioGreenDark,
  station: () => PAL.planetBody,
  omega: () => PAL.omegaRedDark,
};

export class LevelSelect extends Scene {
  constructor(game) {
    super(game);
    this.transparent = true;
    this.t = 0;
    this.index = 0;
    this.denyT = 0;
    this.msg = '';
    this.bonusSel = false;      // imleç Kısım'ın bonus kartında mı
    this.nightmareView = false; // Kâbus görünümü
  }

  enter(params = {}) {
    this.bonusSel = false;
    this.nightmareView = !!params.nightmare && this.game.save.nightmareOpen();
    this._cursorToLast();
  }

  /** İmleç: en son açılan oynanabilir bölüm (görünüme göre). */
  _cursorToLast() {
    const save = this.game.save;
    let last = 0;
    LEVELS.forEach((l, i) => {
      if (l.built && (this.nightmareView ? save.nightmareUnlocked(l.id) : save.isUnlocked(l.id))) last = i;
    });
    this.index = last;
  }

  _available(l) {
    if (!l.built) return false;
    if (this.nightmareView) return this.game.save.nightmareUnlocked(l.id);
    return l.id === 'village' || this.game.save.isUnlocked(l.id);
  }

  _bonusInfo() {
    return bonusOfAct(Math.floor(this.index / PER_ACT) + 1);
  }

  _bonusOpen(b) {
    return !!b && this.game.save.bonusUnlocked(b.id);
  }

  _move(dx, dy) {
    const n = LEVELS.length;
    const rows = Math.ceil(n / COLS);
    let c = this.index % COLS;
    let r = Math.floor(this.index / COLS);
    const act = Math.floor(this.index / PER_ACT);
    if (this.bonusSel) {
      if (dy === 0) return;
      this.bonusSel = false;
      if (dy > 0) this.index = Math.min(n - 1, ((act + 1) % 2) * PER_ACT + c);
      else this.index = Math.min(n - 1, act * PER_ACT + COLS + c);
      bus.emit('ui:move', {});
      return;
    }
    if (!this.nightmareView && dy !== 0) {
      if (dy > 0 && r % 2 === 1) {
        this.bonusSel = true;
        bus.emit('ui:move', {});
        return;
      }
      if (dy < 0 && r % 2 === 0) {
        this.bonusSel = true;
        this.index = Math.min(n - 1, ((act + 1) % 2) * PER_ACT + COLS + c);
        bus.emit('ui:move', {});
        return;
      }
    }
    c = (c + dx + COLS) % COLS;
    r = (r + dy + rows) % rows;
    this.index = Math.min(n - 1, r * COLS + c);
    bus.emit('ui:move', {});
  }

  _toggleAct() {
    const next = this.index < PER_ACT ? this.index + PER_ACT : this.index - PER_ACT;
    this.index = Math.min(LEVELS.length - 1, next);
    bus.emit('ui:move', {});
  }

  _toggleNightmare() {
    const save = this.game.save;
    if (!save.nightmareOpen()) {
      this.denyT = 0.8;
      this.msg = t('KABUS ICIN ANA HIKAYEYI BITIR');
      bus.emit('shop:deny', { id: 'nightmare' });
      return;
    }
    this.nightmareView = !this.nightmareView;
    this.bonusSel = false;
    this._cursorToLast();
    bus.emit('ui:confirm', {});
  }

  _deny(msg) {
    this.denyT = 0.8;
    this.msg = msg;
    bus.emit('shop:deny', {});
  }

  update(dt) {
    this.t += dt;
    this.denyT = Math.max(0, this.denyT - dt);
    if (this.t < 0.2 || this.game.scenes.transitioning) return;
    const input = this.game.input;
    if (input.pressed('back') || input.pressed('shoot')) {
      bus.emit('ui:back', {});
      this.game.scenes.pop();
      return;
    }
    if (input.pressed('swap')) {
      this._toggleAct();
      return;
    }
    if (input.pressed('nightmare')) {
      this._toggleNightmare();
      return;
    }
    if (input.pressed('left')) this._move(-1, 0);
    else if (input.pressed('right')) this._move(1, 0);
    else if (input.pressed('up')) this._move(0, -1);
    else if (input.pressed('down')) this._move(0, 1);
    if (input.pressed('confirm')) {
      if (this.bonusSel && !this.nightmareView) {
        const b = this._bonusInfo();
        if (this._bonusOpen(b)) {
          bus.emit('ui:confirm', {});
          this.game.startBonus(b.id);
        } else {
          this._deny(t('BONUS KILITLI'));
        }
        return;
      }
      const l = LEVELS[this.index];
      if (this._available(l)) {
        bus.emit('ui:confirm', {});
        if (this.nightmareView) this.game.startNightmare(l.id);
        else this.game.startAtLevel(l.id);
      } else {
        this._deny(l.built ? t('BU BOLUM HENUZ ACILMADI') : t('PAKET D ILE YAKINDA'));
      }
    }
  }

  render(r) {
    const nm = this.nightmareView;
    r.fadeOverlay(0.84, nm ? PAL.nightmareCardDark : PAL.black);
    const W = r.width;
    PixelFont.draw(r, nm ? t('KABUS HIKAYESI') : t('BOLUM SEC'), W / 2, 5, nm ? PAL.nightmareRed : PAL.gold, { align: 'center', outline: PAL.outline, scale: 2 });

    // Kısım 1 / Kısım 2 sekmeleri
    const act = Math.floor(this.index / PER_ACT);
    const tabs = [t('KISIM 1 (1-8)'), t('KISIM 2 (9-16)')];
    const accent = nm ? PAL.nightmareRed : PAL.gold;
    tabs.forEach((label, a) => {
      const active = a === act;
      const tw = 114;
      const tx = Math.round(W / 2 + (a === 0 ? -tw - 6 : 6));
      const ty = 22;
      r.rect(tx - 1, ty - 1, tw + 2, 13, active ? accent : PAL.outline);
      r.rect(tx, ty, tw, 11, active ? (nm ? PAL.nightmareCard : '#3a2a4e') : '#181422');
      if (active) r.rect(tx, ty, tw, 1, nm ? PAL.nightmareBlood : '#fff2b0');
      r.text(label, tx + tw / 2, ty + 3, active ? accent : PAL.stone, { align: 'center', shadow: PAL.outline });
    });

    const gridW = COLS * CARD_W + (COLS - 1) * GAP;
    const x0 = Math.round(W / 2 - gridW / 2);
    const y0 = 39;
    const start = act * PER_ACT;
    for (let k = 0; k < PER_ACT; k++) {
      const i = start + k;
      if (i >= LEVELS.length) break;
      const c = k % COLS;
      const row = Math.floor(k / COLS);
      const x = x0 + c * (CARD_W + GAP);
      const y = y0 + row * (CARD_H + GAP);
      this._card(r, LEVELS[i], i, x, y);
    }

    // Alt şerit: bonus kartı (Kampanya) veya Kâbus ilerleme özeti
    if (nm) this._nightmareStrip(r, x0, BONUS_Y, gridW, BONUS_H);
    else this._bonusCard(r, x0, BONUS_Y, gridW, BONUS_H);

    // Seçilen bölümün giriş durumu
    const by = y0 + 2 * (CARD_H + GAP) + 4;
    const l = LEVELS[this.index];
    const b = this._bonusInfo();
    const target = this.bonusSel && !nm ? b : l;
    const open = this.bonusSel && !nm ? this._bonusOpen(b) : this._available(l);
    if (open) {
      const fromId = this.bonusSel && !nm ? b.carryFrom : l.id;
      const c = this.game.save.unlockedCarry(fromId) || { gold: 0, upgrades: { hp: 0, melee: 0, ranged: 0, crit: 0 } };
      const u = c.upgrades;
      r.text(t('BASLANGIC: {g} ALTIN   CAN {a}  YUMRUK {b}  SILAH {c}  KRITIK {d}', { g: c.gold, a: u.hp, b: u.melee, c: u.ranged, d: u.crit }), W / 2, by, PAL.stoneLight, { align: 'center', shadow: PAL.outline });
    } else {
      const msg = this.denyT > 0 && this.msg ? this.msg : this.bonusSel && !nm ? t('BONUS BOLUM KILITLI') : target.built ? t('BU BOLUM HENUZ ACILMADI') : t('PAKET D ILE YAKINDA');
      r.text(msg, W / 2, by, this.denyT > 0 ? '#ff4d4d' : PAL.stone, { align: 'center', shadow: PAL.outline });
    }
    if (this.denyT > 0 && this.msg && open) r.text(this.msg, W / 2, by + 8, '#ff4d4d', { align: 'center', shadow: PAL.outline });
    const nmHint = nm ? t('N: NORMAL MOD') : this.game.save.nightmareOpen() ? t('N: KABUS') : t('N: KABUS (KILITLI)');
    r.text(t('YON: SEC  L: KISIM  {h}  ENTER: BASLA  ESC: GERI', { h: nmHint }), W / 2, r.height - 9, PAL.stoneLight, { align: 'center', shadow: PAL.outline });
  }

  /** Üç yıldız simgesi (x, y sol üst). */
  _stars(r, x, y, mask) {
    for (let k = 0; k < 3; k++) {
      const on = !!(mask & (1 << k));
      const sx = x + k * 8;
      const c = on ? PAL.starGold : PAL.starEmpty;
      r.rect(sx + 2, y, 1, 2, c);
      r.rect(sx, y + 2, 5, 1, c);
      r.rect(sx + 1, y + 3, 3, 1, c);
      r.rect(sx, y + 4, 2, 1, c);
      r.rect(sx + 3, y + 4, 2, 1, c);
    }
  }

  /** Küçük kilit simgesi (sol üst x, y). */
  _lock(r, lx, ly) {
    r.rect(lx + 2, ly, 8, 2, PAL.metalDark);
    r.rect(lx + 2, ly, 2, 6, PAL.metalDark);
    r.rect(lx + 8, ly, 2, 6, PAL.metalDark);
    r.rect(lx, ly + 6, 12, 9, PAL.goldDark);
    r.rect(lx + 1, ly + 7, 10, 7, PAL.gold);
    r.rect(lx + 5, ly + 9, 2, 3, PAL.outline);
  }

  /** Kısım'ın gizli bonus kartı. Her zaman sağda o kısmın kristal sayacı ("KRISTAL x/24"); kilitliyken açma şartı. */
  _bonusCard(r, x, y, w, h) {
    const b = this._bonusInfo();
    if (!b) return;
    const save = this.game.save;
    const open = this._bonusOpen(b);
    const sel = this.bonusSel;
    const shake = sel && this.denyT > 0 ? Math.round(Math.sin(this.t * 80) * 2) : 0;
    x += shake;
    r.rect(x - 1, y - 1, w + 2, h + 2, sel ? PAL.gold : PAL.outline);
    r.rect(x, y, w, h, open ? '#2e2446' : '#1a1622');
    if (sel) r.rect(x, y, w, 1, '#fff2b0');
    const need = CONFIG.BONUS.CRYSTALS_NEEDED;
    // Kısmın kristal sayacı: bu kısımdaki bölümlerin toplam kristali (8 bölüm × 3 = 24)
    const total = LEVELS.filter((l) => l.act === b.act).reduce((a, l) => a + (l.crystals || CRYSTALS_PER_LEVEL), 0);
    const have = Math.min(total, save.actCrystals(b.act));
    const txt = t('KRISTAL {a}/{b}', { a: have, b: total });
    const tw = PixelFont.measure(txt).w;
    const cy = open ? y + h - 13 : y + 12;
    const tx = open ? x + w / 2 - (tw + 10) / 2 + 10 : x + w - 8 - tw;
    this._crystalIcon(r, tx - 10, cy - 1, have > 0);
    PixelFont.draw(r, txt, tx, cy, have >= total ? PAL.crystalLight : PAL.white, { shadow: PAL.outline });
    if (!open) {
      this._lock(r, x + 8, y + 9);
      r.text(t('??? - {n} KRISTAL TOPLA, KILIT ACILSIN', { n: need }), x + 26, y + 8, PAL.stoneLight, { shadow: PAL.outline });
      r.text(`${b.title}`, x + 26, y + 19, PAL.stone, { shadow: PAL.outline });
      return;
    }
    const band = b.act === 1 ? PAL.bonusGoldBand : PAL.gridLine;
    r.rect(x + 2, y + 2, w - 4, 13, band);
    PixelFont.draw(r, b.tag, x + 6, y + 5, PAL.white, { shadow: PAL.outline });
    r.text(`${b.title}: ${b.name}`, x + 24, y + 5, PAL.white, { shadow: PAL.outline });
    if (sel && Math.floor(this.t * 3) % 2 === 0) r.text(t('> BASLA'), x + 6, y + h - 12, PAL.gold, { shadow: PAL.outline });
    const chTotal = challengesFor(b.id).length;
    if (chTotal > 0) {
      const chDone = save.challengeCount(b.id);
      r.text(`[${chDone}/${chTotal}]`, x + w - 60, y + h - 12, chDone >= chTotal ? PAL.gold : PAL.stone, { shadow: PAL.outline });
    }
    if (save.bonusDone(b.id)) r.text(t('TAMAM'), x + 60, y + h - 12, PAL.grassLight, { shadow: PAL.outline });
    this._stars(r, x + w - 28, y + h - 12, save.starMask(b.id));
    const coin = sprites.get(`coin${Math.floor(this.t * 6) % 4}`);
    r.sprite(coin.img, x + w - 12, y + 4);
  }

  /** Kâbus görünümünün alt şeridi: fethedilen bölüm sayısı + açıklama. */
  _nightmareStrip(r, x, y, w, h) {
    const save = this.game.save;
    r.rect(x - 1, y - 1, w + 2, h + 2, PAL.nightmareRed);
    r.rect(x, y, w, h, PAL.nightmareCard);
    r.rect(x, y, w, 1, PAL.nightmareBlood);
    const done = save.nightmareDoneCount();
    r.text(t('KABUS ILERLEMESI: {a}/{b} FETHEDILDI', { a: done, b: LEVELS.length }), x + w / 2, y + 7, done >= LEVELS.length ? PAL.gold : PAL.white, { align: 'center', shadow: PAL.outline });
    r.text(t('DUSMANLAR VE BOSSLAR DAHA SERT  -  NORMAL KAYIT ETKILENMEZ'), x + w / 2, y + 19, PAL.nightmareRed, { align: 'center', shadow: PAL.outline });
  }

  _card(r, l, i, x, y) {
    const nm = this.nightmareView;
    const sel = i === this.index && !this.bonusSel;
    const open = this._available(l);
    const shake = sel && this.denyT > 0 ? Math.round(Math.sin(this.t * 80) * 2) : 0;
    x += shake;
    r.rect(x - 1, y - 1, CARD_W + 2, CARD_H + 2, sel ? (nm ? PAL.nightmareRed : PAL.gold) : PAL.outline);
    r.rect(x, y, CARD_W, CARD_H, open ? (nm ? PAL.nightmareCard : '#2e2446') : nm ? PAL.nightmareCardDark : '#1a1622');
    if (sel) r.rect(x, y, CARD_W, 1, nm ? PAL.nightmareBlood : '#fff2b0');
    const bandFn = BAND_COLORS[l.id];
    const band = nm ? PAL.nightmareBlood : bandFn ? bandFn() : PAL.stoneDeep;
    r.rect(x + 2, y + 2, CARD_W - 4, 13, open ? band : PAL.stoneDeep);
    PixelFont.draw(r, `${l.num}`, x + 5, y + 5, open ? PAL.white : PAL.stone, { shadow: PAL.outline });
    // Piksel Kristalleri: her bölümde 3 simge (bant sağında). Alınan kristalin içi dolu, eksiğin içi boş/soluk;
    // kayıttaki bit maskesine göre: hangi kristalin (1./2./3.) eksik olduğu da görünür.
    if (!nm) {
      const n = l.crystals || CRYSTALS_PER_LEVEL;
      const mask = this.game.save.crystalMask(l.id);
      for (let k = 0; k < n; k++) {
        this._crystalIcon(r, x + CARD_W - 10 - (n - 1 - k) * 8, y + 4, (mask & (1 << k)) !== 0);
      }
    }
    if (open) {
      const words = l.name.split(' ');
      const lines = [];
      let cur = '';
      for (const w of words) {
        if ((cur + ' ' + w).trim().length > 19) {
          lines.push(cur.trim());
          cur = w;
        } else cur = `${cur} ${w}`;
      }
      lines.push(cur.trim());
      lines.slice(0, 2).forEach((ln, k) => r.text(ln, x + 4, y + 19 + k * 8, sel ? PAL.white : PAL.stoneLight, { shadow: PAL.outline }));
      if (sel && Math.floor(this.t * 3) % 2 === 0) r.text(t('> BASLA'), x + 4, y + CARD_H - 8, nm ? PAL.nightmareRed : PAL.gold, { shadow: PAL.outline });
      if (nm) {
        // Kâbus: fethedildi işareti + Kâbus yıldızları
        if (this.game.save.nightmareDone(l.id)) r.text(t('TAMAM'), x + 33, y + CARD_H - 8, PAL.grassLight, { shadow: PAL.outline });
        this._stars(r, x + CARD_W - 25, y + CARD_H - 9, this.game.save.nightmareStarMask(l.id));
      } else {
        // Özellik 7: meydan okuma sayacı (ör. [2/3]) — yıldızların solunda
        const chTotal = challengesFor(l.id).length;
        if (chTotal > 0) {
          const chDone = this.game.save.challengeCount(l.id);
          r.text(`[${chDone}/${chTotal}]`, x + 35, y + CARD_H - 8, chDone >= chTotal ? PAL.gold : PAL.stone, { shadow: PAL.outline });
        }
        // F4 (S10): kazanılan bölüm yıldızları (süre / kristal / hasarsız)
        if (this.game.save.starMask) this._stars(r, x + CARD_W - 25, y + CARD_H - 9, this.game.save.starMask(l.id));
      }
    } else {
      this._lock(r, x + CARD_W / 2 - 6, y + 19);
      r.text(l.built ? t('KILITLI') : '???', x + CARD_W / 2, y + CARD_H - 8, PAL.stone, { align: 'center' });
    }
    if (open && sel) {
      // Seçili kartta dönen altın: numaranın sağında (sağ taraf kristallerin)
      const coin = sprites.get(`coin${Math.floor(this.t * 6) % 4}`);
      r.sprite(coin.img, x + 9 + PixelFont.measure(`${l.num}`).w, y + 4);
    }
  }

  /** 6×7 kristal simgesi (x, y: sol üst). Dolu: kristal renkleri; boş: soluk çerçeve, koyu iç. */
  _crystalIcon(r, x, y, filled) {
    const rows = [[2, 2], [1, 4], [0, 6], [0, 6], [0, 6], [1, 4], [2, 2]];
    // Dış hat (her bant renginde okunsun diye 1 px koyu kenar)
    rows.forEach(([o, w], i) => r.rect(x + o - 1, y + i, w + 2, 1, PAL.outline));
    r.rect(x + 2, y - 1, 2, 1, PAL.outline);
    r.rect(x + 2, y + 7, 2, 1, PAL.outline);
    if (filled) {
      rows.forEach(([o, w], i) => r.rect(x + o, y + i, w, 1, i < 2 ? PAL.crystalLight : i > 4 ? PAL.crystalDark : PAL.crystal));
      r.rect(x + 1, y + 2, 1, 2, PAL.crystalLight);
      return;
    }
    rows.forEach(([o, w], i) => r.rect(x + o, y + i, w, 1, PAL.stone));
    rows.slice(1, 6).forEach(([o, w], i) => r.rect(x + o + 1, y + i + 1, w - 2, 1, PAL.stoneDeep));
  }
}
