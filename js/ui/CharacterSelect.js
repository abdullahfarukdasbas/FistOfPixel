// Retro 16-bit Karakter Seçim Ekranı (Paket E).
// Yeni Oyun, Hayatta Kalma veya Boss Rush başlatılmadan önce açılır.
// 3 oynanabilir karakter:
//   1) ROOK  — Dengeli Kahraman
//   2) KIRA  — Hızlı Suikastçı (+%25 hız/saldırı, +%15 kritik, -%20 can, havada Air-Dash)
//   3) TITAN — Ağır Dövüşçü (+%35 can, +%30 yakın hasar/itme, -%15 hız, geniş Ground Slam)
// İstatistik çubukları: HIZ, GUC, CAN, OZEL YETENEK. Seçim SaveSystem içine kaydedilir.

import { CONFIG } from '../config.js';
import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { PAL, COSTUME_PAL } from '../gfx/Palette.js';
import { sprites } from '../gfx/SpriteFactory.js';
import { PixelFont } from './PixelFont.js';
import { ensureCostume } from '../gfx/Costumes.js';
import { t } from '../core/i18n.js';

const ORDER = ['rook', 'kira', 'titan'];
// Kostüm listesi: 0 = varsayılan, ardından açılabilir kostümler (CONFIG.COSTUMES.ORDER)
const COSTS = [null, ...CONFIG.COSTUMES.ORDER];

const CARD_THEME = {
  rook: { accent: PAL.bandana, bg: '#2c1e36', bgSel: '#42264a', bar: '#e43b44' },
  kira: { accent: PAL.kiraTrim, bg: '#1e1834', bgSel: '#322052', bar: '#c85aff' },
  titan: { accent: PAL.titanOrange, bg: '#2c201e', bgSel: '#462e22', bar: '#f06e1e' },
};

const PREVIEW_FRAMES = ['idle0', 'idle1', 'punch', 'cross', 'kick', 'uppercut'];

export class CharacterSelect extends Scene {
  constructor(game) {
    super(game);
    this.transparent = true;
    this.t = 0;
    this.index = 0;
    this.target = 'campaign'; // 'campaign' | 'survival' | 'bossrush'
    this.levelId = 'village';
    this.done = false;
    this.costIdx = {};     // karakter -> COSTS indeksi (kilitliyse yalnız önizleme)
    this.denyT = 0;
  }

  enter(params = {}) {
    this.t = 0;
    this.done = false;
    this.target = params.target || 'campaign';
    this.levelId = params.level || 'village';
    const saved = this.game.save.selectedCharacter;
    const idx = ORDER.indexOf(saved);
    this.index = idx >= 0 ? idx : 0;
    this.denyT = 0;
    this.game.save.checkCostumes();
    for (const id of ORDER) this.costIdx[id] = this._savedIdx(id);
  }

  _savedIdx(charId) {
    const i = COSTS.indexOf(this.game.save.selectedCostume(charId));
    return i >= 0 ? i : 0;
  }

  _unlocked(i) {
    return COSTS[i] === null || this.game.save.isCostumeUnlocked(COSTS[i]);
  }

  /** Yukarı/aşağı: seçili karakterin kostümünü değiştirir; açık kostüm hemen kaydedilir, kilitli yalnız önizlenir. */
  _cycleCostume(d) {
    const ch = ORDER[this.index];
    const i = (this.costIdx[ch] + d + COSTS.length) % COSTS.length;
    this.costIdx[ch] = i;
    if (this._unlocked(i)) this.game.save.setCostume(ch, COSTS[i]);
    bus.emit('ui:move', {});
  }

  _move(dx) {
    this.costIdx[ORDER[this.index]] = this._savedIdx(ORDER[this.index]);
    this.index = (this.index + dx + ORDER.length) % ORDER.length;
    bus.emit('ui:move', {});
  }

  update(dt) {
    this.t += dt;
    this.denyT = Math.max(0, this.denyT - dt);
    if (this.done || this.t < 0.18 || this.game.scenes.transitioning) return;
    const input = this.game.input;

    if (input.pressed('back')) {
      bus.emit('ui:back', {});
      this.game.scenes.pop();
      return;
    }
    if (input.pressed('left')) this._move(-1);
    else if (input.pressed('right')) this._move(1);
    else if (input.pressed('up')) this._cycleCostume(-1);
    else if (input.pressed('down')) this._cycleCostume(1);

    if (input.pressed('confirm')) {
      if (!this._unlocked(this.costIdx[ORDER[this.index]])) {
        this.denyT = 0.4;
        bus.emit('shop:deny', { id: COSTS[this.costIdx[ORDER[this.index]]] });
        return;
      }
      this.done = true;
      const charId = ORDER[this.index];
      this.game.save.setCharacter(charId);
      bus.emit('ui:confirm', {});
      if (this.target === 'survival') {
        this.game.startSurvival(charId);
      } else if (this.target === 'bossrush') {
        this.game.startBossRush(charId);
      } else {
        this.game.newRun(this.levelId, charId);
      }
    }
  }

  render(r) {
    r.fadeOverlay(0.88, '#100a1c');
    const W = r.width;
    const cx = W / 2;

    const modeTitle =
      this.target === 'survival' ? t('HAYATTA KALMA — KARAKTER SEC')
        : this.target === 'bossrush' ? t('BOSS RUSH — KARAKTER SEC')
        : t('YENI OYUN — KARAKTER SEC');
    PixelFont.draw(r, t('KARAKTER SEC'), cx, 6, PAL.gold, { align: 'center', outline: PAL.outline, scale: 2 });
    r.text(modeTitle, cx, 23, PAL.stoneLight, { align: 'center', shadow: PAL.outline });

    // 3 Karakter Kartı (üst yarı)
    const cardW = 110;
    const cardH = 104;
    const gap = 10;
    const totalW = ORDER.length * cardW + (ORDER.length - 1) * gap;
    const x0 = Math.round(cx - totalW / 2);
    const y0 = 33;

    ORDER.forEach((id, i) => {
      const def = CONFIG.CHARACTERS[id];
      const th = CARD_THEME[id];
      const sel = i === this.index;
      const x = x0 + i * (cardW + gap);
      const y = y0 + (sel ? -2 : 0);

      r.rect(x - 1, y - 1, cardW + 2, cardH + 2, sel ? PAL.gold : PAL.outline);
      r.rect(x, y, cardW, cardH, sel ? th.bgSel : th.bg);
      r.rect(x, y, cardW, 2, sel ? PAL.gold : th.accent);

      // İsim & unvan şeridi
      PixelFont.draw(r, def.name, x + cardW / 2, y + 5, sel ? PAL.white : PAL.stoneLight, {
        align: 'center',
        outline: PAL.outline,
      });
      r.text(def.title, x + cardW / 2, y + 14, sel ? th.accent : PAL.stone, { align: 'center' });

      // Karakter podyumu + canlı animasyon önizlemesi
      const px = x + Math.round(cardW / 2);
      const py = y + 51;
      r.rect(px - 18, py, 36, 3, th.accent);
      r.rect(px - 15, py + 3, 30, 2, PAL.outline);
      const poseKey = sel
        ? PREVIEW_FRAMES[Math.floor(this.t * 3.2) % PREVIEW_FRAMES.length]
        : Math.floor(this.t * 2) % 2 === 0 ? 'idle0' : 'idle1';
      // Önizleme: seçili kartta üzerinde gezilen kostüm (kilitliyse karartılmış), diğerlerinde kayıtlı kostüm
      const ci = this.costIdx[id] ?? 0;
      const locked = sel && !this._unlocked(ci);
      const skin = ensureCostume(sprites, id, COSTS[sel ? ci : this._savedIdx(id)]);
      const spr = sprites.get(`${skin}_${poseKey}`);
      if (spr) {
        if (locked) r.setAlpha(0.3);
        r.sprite(spr.img, px - spr.ox, py - spr.oy - 1);
        if (locked) r.setAlpha(1);
      }

      // İstatistik çubukları: HIZ, GUC, CAN, OZEL
      const stats = [
        [t('HIZ'), def.bars.speed],
        [t('GUC'), def.bars.power],
        [t('CAN'), def.bars.hp],
        [t('OZEL'), def.bars.special],
      ];
      stats.forEach(([label, val], sIdx) => {
        const sy = y + 60 + sIdx * 10;
        r.text(label, x + 6, sy + 1, sel ? PAL.white : PAL.stoneLight);
        const bx = x + 32;
        const bw = 70;
        r.rect(bx - 1, sy, bw + 2, 6, PAL.outline);
        r.rect(bx, sy + 1, bw, 4, '#140e20');
        for (let seg = 0; seg < 10; seg++) {
          const sx = bx + seg * 7;
          if (seg < val) {
            r.rect(sx, sy + 1, 6, 4, sel ? th.bar : th.accent);
            r.rect(sx, sy + 1, 6, 1, PAL.white);
          } else {
            r.rect(sx, sy + 2, 6, 2, '#282038');
          }
        }
      });
    });

    // Seçili karakterin Özel Yetenek ve Pasif Özellikler kutusu (alt panel)
    const activeId = ORDER[this.index];
    const activeDef = CONFIG.CHARACTERS[activeId];
    const activeTh = CARD_THEME[activeId];
    const bx = x0;
    const by = 143;
    const bw = totalW;
    const bh = 60;
    r.rect(bx - 1, by - 1, bw + 2, bh + 2, PAL.outline);
    r.rect(bx, by, bw, bh, '#1c142c');
    r.rect(bx, by, bw, 1, activeTh.accent);

    PixelFont.draw(r, t('OZEL YETENEK: {x}', { x: t(activeDef.specialName) }), cx, by + 4, activeTh.accent, {
      align: 'center',
      outline: PAL.outline,
    });
    r.text(activeDef.desc1, cx, by + 14, PAL.white, { align: 'center', shadow: PAL.outline });
    r.text(activeDef.desc2, cx, by + 21, PAL.yellow, { align: 'center', shadow: PAL.outline });

    // Özellik 8: kostüm şeridi (renk kareleri + ad / kilit koşulu)
    const ci = this.costIdx[activeId] ?? 0;
    const sw = 8;
    const swGap = 4;
    const swX = Math.round(cx - (COSTS.length * sw + (COSTS.length - 1) * swGap) / 2);
    COSTS.forEach((cid, i) => {
      const sx = swX + i * (sw + swGap);
      const sy = by + 29;
      const open = this._unlocked(i);
      const pal = cid ? COSTUME_PAL[cid] : null;
      const over = pal && pal.over && pal.over[activeId] ? pal.over[activeId] : {};
      r.rect(sx - 1, sy - 1, sw + 2, sw + 2, i === ci ? PAL.gold : PAL.outline);
      if (!open) r.setAlpha(0.35);
      r.rect(sx, sy, sw, 4, pal ? pal.c : activeTh.accent);
      r.rect(sx, sy + 4, sw, 4, pal ? over.a || pal.a : activeTh.bg);
      if (!open) r.setAlpha(1);
      if (!open) {
        r.rect(sx + 3, sy + 4, 3, 3, PAL.goldDark);
        r.rect(sx + 4, sy + 2, 1, 2, PAL.metalDark);
      }
    });
    const cName = COSTS[ci] ? CONFIG.COSTUMES.NAMES[COSTS[ci]] : t('VARSAYILAN');
    if (this._unlocked(ci)) {
      r.text(t('KOSTUM: {x}', { x: t(cName) }), cx, by + 42, PAL.white, { align: 'center', shadow: PAL.outline });
    } else {
      const lockCol = this.denyT > 0 ? PAL.bandana : PAL.stoneLight;
      r.text(`${t(cName)} - ${this.game.save.costumeLockText(COSTS[ci])}`, cx, by + 42, lockCol, { align: 'center', shadow: PAL.outline });
    }

    if (Math.floor(this.t * 3.5) % 2 === 0) {
      PixelFont.draw(r, t('> ENTER / SPACE / J: BASLA <'), cx, by + 50, PAL.gold, {
        align: 'center',
        shadow: PAL.outline,
      });
    }

    r.text(t('A/D: KARAKTER   W/S: KOSTUM   ESC: ANA MENU'), cx, r.height - 9, PAL.stoneLight, {
      align: 'center',
      shadow: PAL.outline,
    });
  }
}
