// Game Over ekranı (FAZ 5 + Paket E Survival / Boss Rush özel istatistik desteği).
// Seçenekler: TEKRAR DENE · ANA MENU. R tuşu her zaman doğrudan tekrar dener.

import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';
import { sprites } from '../gfx/SpriteFactory.js';
import { PixelFont } from '../ui/PixelFont.js';
import { t } from '../core/i18n.js';

export function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

/** Speedrun kronometresi formatı: dk:sn.ms (00:00.00). */
export function fmtChrono(t) {
  const safe = Math.max(0, Number.isFinite(t) ? t : 0);
  const m = Math.floor(safe / 60).toString().padStart(2, '0');
  const s = Math.floor(safe % 60).toString().padStart(2, '0');
  const cs = Math.floor((safe * 100) % 100).toString().padStart(2, '0');
  return `${m}:${s}.${cs}`;
}

export class GameOverScene extends Scene {
  constructor(game) {
    super(game);
    this.transparent = true;
    this.t = 0;
    this.index = 0;
    this.done = false;
  }

  enter(params = {}) {
    this.t = 0;
    this.index = 0;
    this.done = false;
    this.onRetry = params.onRetry || null;
    this.stats = params.stats || { score: 0, bestCombo: 0, gold: 0, time: 0, record: false };
    this.customRows = params.rows || null;
    bus.emit('game:over', { stats: this.stats });
  }

  update(dt) {
    this.t += dt;
    const input = this.game.input;
    if (this.done || this.t < 0.8) return;
    if (input.pressed('down') || input.pressed('up')) {
      this.index = 1 - this.index;
      bus.emit('ui:move', {});
    }
    const retry = input.pressed('retry') || (input.pressed('confirm') && this.index === 0);
    const menu = input.pressed('confirm') && this.index === 1;
    if (retry) {
      this.done = true;
      bus.emit('ui:confirm', {});
      if (this.onRetry) this.onRetry();
      else this.game.newRun('village');
    } else if (menu) {
      this.done = true;
      bus.emit('ui:confirm', {});
      this.game.toMenu();
    }
  }

  render(r) {
    const a = Math.min(1, this.t * 2.5);
    r.fadeOverlay(0.74 * a, '#1a0610');
    const cx = r.width / 2;
    const drop = Math.round((1 - Math.min(1, this.t * 3)) * -30);
    PixelFont.draw(r, t('GAME OVER'), cx, 20 + drop, PAL.bandana, { align: 'center', outline: PAL.outline, scale: 3 });

    if (this.t < 0.5) return;
    const s = this.stats;
    const pw = 204;
    const px = Math.round(cx - pw / 2);
    const py = 56;
    r.rect(px - 2, py - 2, pw + 4, 70, PAL.outline);
    r.rect(px - 1, py - 1, pw + 2, 68, '#5c1626');
    r.rect(px, py, pw, 66, '#241020');

    const rows = this.customRows || [
      { label: t('TOPLAM SKOR'), val: String(s.score).padStart(7, '0'), col: PAL.white },
      { label: t('EN YUKSEK KOMBO'), val: `${s.bestCombo}`, col: PAL.yellow },
      { label: t('TOPLANAN ALTIN'), val: `${s.gold}`, col: PAL.gold, coin: true },
      { label: t('SURE'), val: fmtTime(s.time), col: PAL.stoneLight },
    ];
    rows.forEach((row, i) => {
      const y = py + 6 + i * 14;
      r.text(row.label, px + 8, y + 1, PAL.stoneLight, { shadow: PAL.outline });
      PixelFont.draw(r, row.val, px + pw - 8, y, row.col || PAL.white, { align: 'right', shadow: PAL.outline });
      if (row.coin) {
        const coin = sprites.get('coin0');
        r.sprite(coin.img, px + pw - 14 - PixelFont.measure(row.val).w, y);
      }
    });
    if (s.record && Math.floor(this.t * 4) % 2 === 0) {
      PixelFont.draw(r, t('YENI REKOR!'), cx, py + 70, PAL.gold, { align: 'center', outline: PAL.outline });
    }

    if (this.t < 0.8) return;
    const opts = [t('TEKRAR DENE'), t('ANA MENU')];
    opts.forEach((label, i) => {
      const sel = i === this.index;
      const y = 152 + i * 15;
      if (sel) r.rect(cx - 64, y - 3, 128, 13, '#4a1a2a');
      if (sel && Math.floor(this.t * 4) % 2 === 0) PixelFont.draw(r, '>', cx - 60, y, PAL.gold, { shadow: PAL.outline });
      PixelFont.draw(r, label, cx, y, sel ? PAL.white : PAL.stoneLight, { align: 'center', shadow: PAL.outline });
    });
    r.text(t('R: HIZLI TEKRAR   W/S SEC   ENTER/SPACE ONAYLA'), cx, r.height - 10, PAL.stoneLight, { align: 'center', shadow: PAL.outline });
  }
}
