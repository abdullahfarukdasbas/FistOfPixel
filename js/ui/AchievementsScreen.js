// Başarımlar ekranı: ana menü → BASARIMLAR. 25 hedefin listesi (açık: altın kupa, kilitli: gri),
// sayaçlı olanlarda ilerleme (45/100). W/S veya yön tuşlarıyla kaydırılır; Esc / Backspace / Enter kapatır.

import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';
import { PixelFont } from './PixelFont.js';
import { ACHIEVEMENTS } from '../save/Achievements.js';
import { t } from '../core/i18n.js';

const ROW_H = 15;
const TOP = 34;
const VISIBLE = 11;

export class AchievementsScreen extends Scene {
  constructor(game) {
    super(game);
    this.transparent = true;
    this.t = 0;
    this.index = 0;
    this.scroll = 0;
    this.repeat = 0;
  }

  enter() {
    this.t = 0;
    this.index = 0;
    this.scroll = 0;
    this.game.achievements.checkAll();
  }

  update(dt) {
    this.t += dt;
    if (this.t < 0.2) return;
    const input = this.game.input;
    if (input.pressed('back') || input.pressed('pause') || input.pressed('confirm') || input.pressed('shoot')) {
      bus.emit('ui:back', {});
      this.game.scenes.pop();
      return;
    }
    let d = 0;
    if (input.pressed('down')) d = 1;
    else if (input.pressed('up')) d = -1;
    else if (input.down('down') || input.down('up')) {
      this.repeat -= dt;
      if (this.repeat <= 0) {
        d = input.down('down') ? 1 : -1;
        this.repeat = 0.09;
      }
    }
    if (d) {
      if (input.pressed('down') || input.pressed('up')) this.repeat = 0.3;
      this.index = Math.max(0, Math.min(ACHIEVEMENTS.length - 1, this.index + d));
      if (this.index < this.scroll) this.scroll = this.index;
      if (this.index >= this.scroll + VISIBLE) this.scroll = this.index - VISIBLE + 1;
      bus.emit('ui:move', {});
    }
  }

  render(r) {
    const k = Math.min(1, this.t * 6);
    r.fadeOverlay(0.88 * k, PAL.black);
    const save = this.game.save;
    const tracker = this.game.achievements;
    const W = r.width;
    const done = ACHIEVEMENTS.filter((a) => save.achievementUnlocked(a.id)).length;
    PixelFont.draw(r, t('BASARIMLAR'), W / 2, 6, PAL.gold, { align: 'center', outline: PAL.outline, scale: 2 });
    r.text(t('{a} / {b} ACILDI', { a: done, b: ACHIEVEMENTS.length }), W / 2, 23, done === ACHIEVEMENTS.length ? PAL.grassLight : PAL.stoneLight, { align: 'center', shadow: PAL.outline });

    const x = 30;
    const w = W - 60;
    for (let i = 0; i < VISIBLE; i++) {
      const idx = this.scroll + i;
      const a = ACHIEVEMENTS[idx];
      if (!a) break;
      const y = TOP + i * ROW_H;
      const open = save.achievementUnlocked(a.id);
      const sel = idx === this.index;
      if (sel) {
        r.setAlpha(0.35);
        r.rect(x - 4, y - 2, w + 8, ROW_H - 1, PAL.goldDark);
        r.setAlpha(1);
        r.rect(x - 4, y - 2, 2, ROW_H - 1, PAL.gold);
      }
      this._cup(r, x, y, open);
      PixelFont.draw(r, a.name, x + 16, y, open ? PAL.white : PAL.stone, { shadow: PAL.outline });
      r.text(a.desc, x + 16, y + 8, open ? PAL.gold : PAL.stone, { shadow: PAL.outline });
      const prog = open ? t('TAMAM') : tracker.progressText(a);
      if (prog) r.text(prog, x + w, y + 1, open ? PAL.grassLight : PAL.stoneLight, { align: 'right', shadow: PAL.outline });
    }
    // Kaydırma göstergesi
    const total = ACHIEVEMENTS.length;
    if (total > VISIBLE) {
      const trackH = VISIBLE * ROW_H - 4;
      const barH = Math.max(8, Math.round((trackH * VISIBLE) / total));
      const barY = TOP + Math.round(((trackH - barH) * this.scroll) / (total - VISIBLE));
      r.rect(W - 22, TOP, 2, trackH, PAL.stoneDeep);
      r.rect(W - 22, barY, 2, barH, PAL.gold);
    }
    r.text(t('W/S KAYDIR   ESC GERI'), W / 2, r.height - 10, PAL.stoneLight, { align: 'center', shadow: PAL.outline });
  }

  _cup(r, x, y, open) {
    const c = open ? PAL.gold : PAL.stone;
    const cl = open ? '#fff2b0' : PAL.stoneLight;
    const cd = open ? PAL.goldDark : PAL.outline;
    r.rect(x + 1, y, 9, 5, c);
    r.rect(x + 2, y + 1, 2, 2, cl);
    r.rect(x - 1, y + 1, 2, 2, cd);
    r.rect(x + 10, y + 1, 2, 2, cd);
    r.rect(x + 4, y + 5, 3, 3, cd);
    r.rect(x + 2, y + 8, 7, 3, c);
  }
}
