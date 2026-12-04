// Duraklatma menüsü (FAZ 5): Esc / P / Start ile açılır, oyunu dondurur.
// Alttaki oyun sahnesi çizilmeye devam eder ama güncellenmez; müzik kısılır.
// Seçenekler: DEVAM ET · YETENEK AGACI · KONTROLLER · SES: ACIK/KAPALI · BOLUMU YENIDEN BASLAT · ANA MENUYE DON

import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';
import { PixelFont } from './PixelFont.js';
import { t, getLang } from '../core/i18n.js';

const ITEMS = ['resume', 'skills', 'controls', 'sound', 'lang', 'restart', 'menu'];

export class PauseMenu extends Scene {
  constructor(game) {
    super(game);
    this.transparent = true;
    this.index = 0;
    this.t = 0;
    this.confirming = null;   // 'restart' | 'menu' → "EMIN MISIN?" onayı
    this.closing = false;
  }

  enter() {
    this.game.audio.duckMusic(true);
    bus.emit('ui:confirm', {});
  }

  exit() {
    this.game.audio.duckMusic(false);
    // Duraklatmadan dönüşte biriken gerçek zamanı yok say (ışınlanma olmaz)
    this.game.loop.resetTiming();
  }

  resume() {
    this.game.input.reset();
  }

  _label(id) {
    switch (id) {
      case 'resume': return t('DEVAM ET');
      case 'skills': {
        const lvl = this._level();
        const pts = lvl && lvl.player ? this.game.save.skillPoints(lvl.player.characterId) : 0;
        return pts > 0 ? t('YETENEK AGACI ({n} YP)', { n: pts }) : t('YETENEK AGACI');
      }
      case 'controls': return t('KONTROLLER');
      case 'sound': return t('SES: {s}', { s: this.game.settings.muted ? t('KAPALI') : t('ACIK') });
      case 'lang': return t('DIL: {lang}', { lang: getLang() === 'tr' ? 'TURKCE' : 'ENGLISH' });
      case 'restart': return t('BOLUMU YENIDEN BASLAT');
      case 'menu': return t('ANA MENUYE DON');
      default: return '';
    }
  }

  _level() {
    return this.game.scenes.stack.find((sc) => typeof sc.restart === 'function') || null;
  }

  update(dt) {
    const input = this.game.input;
    this.t += dt;
    if (this.closing) return;

    if (this.confirming) {
      if (input.pressed('confirm')) {
        this.closing = true;
        bus.emit('ui:confirm', {});
        const lvl = this._level();
        if (this.confirming === 'restart') {
          if (lvl) lvl.restart();
          else this.game.newRun('village');
        } else {
          if (lvl) lvl.submitScore();
          this.game.toMenu();
        }
      } else if (input.pressed('back') || input.pressed('pause')) {
        this.confirming = null;
        bus.emit('ui:back', {});
      }
      return;
    }

    if (input.pressed('pause') || input.pressed('back')) {
      bus.emit('ui:back', {});
      this.game.scenes.pop();
      return;
    }
    if (input.pressed('down')) {
      this.index = (this.index + 1) % ITEMS.length;
      bus.emit('ui:move', {});
    }
    if (input.pressed('up')) {
      this.index = (this.index + ITEMS.length - 1) % ITEMS.length;
      bus.emit('ui:move', {});
    }
    if (!input.pressed('confirm')) return;
    const id = ITEMS[this.index];
    switch (id) {
      case 'resume':
        bus.emit('ui:confirm', {});
        this.game.scenes.pop();
        break;
      case 'skills': {
        bus.emit('ui:confirm', {});
        const lvl = this._level();
        this.game.scenes.push('skilltree', { character: lvl && lvl.player ? lvl.player.characterId : undefined });
        break;
      }
      case 'controls':
        bus.emit('ui:confirm', {});
        this.game.scenes.push('controls');
        break;
      case 'sound':
        this.game.toggleMute();
        bus.emit('ui:confirm', {});
        break;
      case 'lang':
        this.game.toggleLang();
        bus.emit('ui:confirm', {});
        break;
      case 'restart':
      case 'menu':
        this.confirming = id;
        bus.emit('ui:move', {});
        break;
      default:
        break;
    }
  }

  /**
   * Özellik 7: bu bölümün meydan okumaları ve anlık durumları.
   * [X] tamam (ya da önceki oyunda alınmış) · [-] bozuldu · [ ] sürüyor.
   */
  _drawChallenges(r, cx, y) {
    const lvl = this._level();
    const tr = lvl && lvl.challenges;
    if (!tr || tr.defs.length === 0) return;
    const saved = this.game.save.challengeDone(lvl.levelId);
    const w = 240;
    const x = Math.round(cx - w / 2);
    const h = 14 + tr.defs.length * 10;
    r.rect(x - 1, y - 1, w + 2, h + 2, PAL.outline);
    r.rect(x, y, w, h, '#1c142c');
    r.rect(x, y, w, 1, PAL.goldDark);
    r.text(t('MEYDAN OKUMALAR'), x + 6, y + 4, PAL.gold, { shadow: PAL.outline });
    tr.defs.forEach((d, i) => {
      const st = tr.status(i, false);
      const had = saved.includes(d.id);
      const ok = st.done || had;
      const yy = y + 14 + i * 10;
      const col = ok ? PAL.grassLight : st.failed ? PAL.stone : PAL.white;
      r.text(ok ? '[X]' : st.failed ? '[-]' : '[ ]', x + 6, yy, col, { shadow: PAL.outline });
      r.text(d.text, x + 24, yy, col, { shadow: PAL.outline });
      const right = st.done ? t('TAMAM') : had ? t('ALINDI') : st.failed ? t('OLMADI') : st.progress;
      if (right) r.text(right, x + w - 6, yy, ok ? PAL.gold : PAL.stoneLight, { align: 'right', shadow: PAL.outline });
    });
  }

  render(r) {
    r.fadeOverlay(0.6, PAL.black);
    const cx = r.width / 2;
    const pw = 176;
    const ph = 112;
    const px = Math.round(cx - pw / 2);
    const py = 46;
    r.rect(px - 2, py - 2, pw + 4, ph + 4, PAL.outline);
    r.rect(px - 1, py - 1, pw + 2, ph + 2, PAL.goldDark);
    r.rect(px, py, pw, ph, '#241830');
    r.rect(px, py, pw, 1, PAL.gold);
    PixelFont.draw(r, t('DURAKLATILDI'), cx, 26, PAL.gold, { align: 'center', outline: PAL.outline, scale: 2 });

    ITEMS.forEach((id, i) => {
      const sel = i === this.index;
      const y = py + 10 + i * 14;
      if (sel) {
        r.rect(px + 6, y - 3, pw - 12, 13, '#3a2a4e');
        if (Math.floor(this.t * 4) % 2 === 0) PixelFont.draw(r, '>', px + 10, y, PAL.gold, { shadow: PAL.outline });
      }
      PixelFont.draw(r, this._label(id), cx, y, sel ? PAL.white : PAL.stoneLight, { align: 'center', shadow: PAL.outline });
    });

    this._drawChallenges(r, cx, py + ph + 6);

    if (this.confirming) {
      r.fadeOverlay(0.5, PAL.black);
      const msg = this.confirming === 'restart' ? t('BOLUM BASTAN BASLASIN MI?') : t('ANA MENUYE DONULSUN MU?');
      r.rect(cx - 120, 82, 240, 40, PAL.outline);
      r.rect(cx - 119, 83, 238, 38, '#3a1420');
      PixelFont.draw(r, msg, cx, 89, PAL.white, { align: 'center', shadow: PAL.outline });
      r.text(t('BOLUM GIRISINDEKI KAYITTAN DEVAM EDILIR'), cx, 101, PAL.stoneLight, { align: 'center' });
      r.text(t('ENTER/SPACE: EVET    ESC: HAYIR'), cx, 111, PAL.gold, { align: 'center', shadow: PAL.outline });
    }

    r.text(t('W/S SEC   ENTER/SPACE ONAYLA   ESC DEVAM'), cx, r.height - 12, PAL.stoneLight, { align: 'center', shadow: PAL.outline });
  }
}
