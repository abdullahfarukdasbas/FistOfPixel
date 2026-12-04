// Bölüm Tamamlandı / Büyük Final Zafer ekranı (16 bölümlük kampanya finali destekli).
// Oyun sahnesinin üstüne biner; istatistik satırları sırayla "sayarak" belirir.
// J / Space / Enter: (sayım bitmediyse önce tamamlar) devam → onContinue(scene, choice).
//   Ara bölümler sonrası: geçiş dükkanı → sonraki bölüm
//   Büyük Final sonrası : 16/16 kampanya özeti + TEKRAR OYNA (yeni koşu) / ANA MENU seçimi

import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';
import { sprites } from '../gfx/SpriteFactory.js';
import { PixelFont } from '../ui/PixelFont.js';
import { fmtTime } from './GameOverScene.js';
import { MAX_LEVELS } from '../world/LevelList.js';
import { CONFIG } from '../config.js';
import { t } from '../core/i18n.js';

const ROW_DELAY = 0.26;
const COUNT_TIME = 0.36;

/** Piksel yıldız (beş köşeli, satır satır): merkez (cx, cy), yarıçap R. */
export function drawStar(r, cx, cy, R, fill, edge) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? R : R * 0.45;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  const inside = (px, py) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  for (let y = Math.floor(cy - R); y <= Math.ceil(cy + R); y++) {
    for (let x = Math.floor(cx - R); x <= Math.ceil(cx + R); x++) {
      if (!inside(x + 0.5, y + 0.5)) continue;
      const border = !inside(x - 0.5, y + 0.5) || !inside(x + 1.5, y + 0.5) || !inside(x + 0.5, y - 0.5) || !inside(x + 0.5, y + 1.5);
      r.pixel(x, y, border ? edge : fill);
    }
  }
}

export class LevelCompleteScene extends Scene {
  constructor(game) {
    super(game);
    this.transparent = true;
    this.t = 0;
    this.done = false;
  }

  /**
   * @param {object} params
   * @param {boolean} params.victory
   * @param {string} params.title
   * @param {string} params.subtitle
   * @param {object} params.stats
   * @param {object|null} params.runStats
   * @param {(scene: LevelCompleteScene, choice: string) => void} params.onContinue
   */
  enter(params = {}) {
    this.victory = !!params.victory;
    this.title = params.title || t('BOLUM TAMAMLANDI!');
    this.subtitle = params.subtitle || '';
    this.onContinue = params.onContinue || null;
    this.record = !!params.record;
    this.choice = 0;
    const s = params.stats || {};
    this.stars = s.stars || null;    // F4 (S10): { time, crystals, noHit }
    this.parTime = s.parTime || 0;
    this.starGold = !!s.starGold;                // bonus bölüm: 2. yıldız KRISTAL yerine ALTIN
    this.notice = params.notice || '';           // 'BONUS BOLUM ACILDI!' / 'KABUS FETHEDILDI!' ...
    this.nightmare = !!params.nightmare;
    // Özellik 7/8: meydan okuma listesi ve yeni kostüm bildirimi
    const ch = params.challenges || null;
    this.chal = ch && ch.list && ch.list.length ? ch.list : null;
    this.chalGold = ch ? ch.gold || 0 : 0;
    this.newCostumes = ch && ch.costumes ? ch.costumes : [];

    if (this.victory && params.runStats && params.runStats.levels && params.runStats.levels.length > 0) {
      const L = params.runStats.levels;
      const total = (k) => L.reduce((a, l) => a + (l[k] || 0), 0);
      const bestRunCombo = Math.max(s.bestCombo ?? 0, L.reduce((a, l) => Math.max(a, l.bestCombo || 0), 0));
      const completed = s.completedLevels ?? Math.min(MAX_LEVELS, L.length);
      this.rows = [
        { label: t('TAMAMLANAN BOLUM'), value: completed, suffix: `/${MAX_LEVELS}` },
        { label: t('TOPLAM SURE'), value: total('time'), fmt: fmtTime },
        { label: t('YENILEN DUSMAN'), value: total('kills') },
        { label: t('TOPLANAN ALTIN'), value: total('gold'), coin: true },
        { label: t('GIZLI ALANLAR'), value: total('secrets'), suffix: `/${Math.max(1, total('secretsTotal'))}` },
        { label: t('EN YUKSEK KOMBO'), value: bestRunCombo },
        { label: t('BOLUM BONUSU'), value: s.bonus ?? 0, gap: true },
        { label: t('TOPLAM SKOR'), value: s.score ?? 0, pad: 7, gap: true },
      ];
    } else {
      this.rows = [
        { label: t('SURE'), value: s.time ?? 0, fmt: fmtTime },
        { label: t('YENILEN DUSMAN'), value: s.kills ?? 0 },
        { label: t('TOPLANAN ALTIN'), value: s.gold ?? 0, coin: true },
        { label: t('EN IYI KOMBO'), value: s.bestCombo ?? 0 },
        s.crystalsTotal
          ? { label: t('PIKSEL KRISTALI'), value: s.crystals ?? 0, suffix: `/${s.crystalsTotal}` }
          : { label: t('GIZLI ALANLAR'), value: s.secrets ?? 0, suffix: `/${s.secretsTotal ?? 0}` },
        { label: t('BOLUM BONUSU'), value: s.bonus ?? 0 },
        { label: t('ELDEKI ALTIN'), value: s.totalGold ?? 0, coin: true, gap: true },
        { label: t('TOPLAM SKOR'), value: s.score ?? 0, pad: 7 },
      ];
    }

    this.confetti = [];
    if (this.victory) {
      for (let i = 0; i < 65; i++) this.confetti.push(this._newConfetti(true));
    }
    bus.emit(this.victory ? 'game:victory' : 'level:complete', { stats: s });
  }

  _newConfetti(initial) {
    const cols = [PAL.gold, PAL.bandana, PAL.white, PAL.grassLight, PAL.yellow, '#2ce8f5', PAL.omegaPurple];
    return {
      x: Math.random() * 384,
      y: initial ? Math.random() * -216 : -8,
      vy: 30 + Math.random() * 42,
      sway: Math.random() * Math.PI * 2,
      c: cols[Math.floor(Math.random() * cols.length)],
    };
  }

  /** Satır i'nin sayım ilerlemesi (0..1). */
  _rowProgress(i) {
    const start = 0.55 + i * ROW_DELAY;
    return Math.max(0, Math.min(1, (this.t - start) / COUNT_TIME));
  }

  get _allCounted() {
    return this._rowProgress(this.rows.length - 1) >= 1;
  }

  update(dt) {
    this.t += dt;
    for (const c of this.confetti) {
      c.y += c.vy * dt;
      c.sway += dt * 3;
      c.x += Math.sin(c.sway) * 20 * dt;
      if (c.y > 220) Object.assign(c, this._newConfetti(false));
    }
    if (this.done || this.t < 0.5) return;
    const input = this.game.input;
    if (this.victory && this._allCounted && (input.pressed('down') || input.pressed('up') || input.pressed('left') || input.pressed('right'))) {
      this.choice = 1 - this.choice;
      bus.emit('ui:move', {});
    }
    if (input.pressed('confirm') || input.pressed('attack')) {
      if (!this._allCounted) {
        this.t = 0.55 + this.rows.length * ROW_DELAY + COUNT_TIME;
        return;
      }
      this.done = true;
      bus.emit('ui:confirm', {});
      const choice = this.victory && this.choice === 1 ? 'menu' : 'continue';
      if (this.onContinue) this.onContinue(this, choice);
      else this.game.scenes.pop();
    }
  }

  /** S10: üç bölüm yıldızı (süre / kristal / hasarsız), sırayla "pop" ile belirir. */
  _drawStars(r, x, y) {
    const t0 = 0.55 + this.rows.length * ROW_DELAY + COUNT_TIME;
    const items = [
      [this.stars.time, t('SURE'), this.parTime ? `<${Math.floor(this.parTime / 60)}:${String(Math.round(this.parTime % 60)).padStart(2, '0')}` : ''],
      this.starGold ? [this.stars.crystals, t('ALTIN'), `${CONFIG.BONUS.STAR_GOLD}+`] : [this.stars.crystals, t('KRISTAL'), '3/3'],
      [this.stars.noHit, t('HASARSIZ'), ''],
    ];
    items.forEach(([on, label, sub], i) => {
      const k = Math.max(0, Math.min(1, (this.t - t0 - i * 0.18) / 0.2));
      if (k <= 0) return;
      const yy = y + i * 24;
      const big = k < 1 ? 1 + (1 - k) * 0.6 : 1;
      drawStar(r, x + 8, yy + 7, Math.round(6 * big), on ? PAL.starGold : PAL.starEmpty, on ? PAL.goldDark : PAL.outline);
      r.text(label, x + 18, yy + 2, on ? PAL.gold : PAL.stoneLight, { shadow: PAL.outline });
      if (sub) r.text(sub, x + 18, yy + 9, PAL.stoneLight, { shadow: PAL.outline });
    });
  }

  /** Yeni bonus bölüm / Kâbus bildirimi: yanıp sönen, sığması için en çok 12 harfli satırlara bölünür. */
  _drawNotice(r, x, y) {
    const lines = [];
    let cur = '';
    for (const w of this.notice.split(' ')) {
      if ((cur + ' ' + w).trim().length > 12) {
        lines.push(cur.trim());
        cur = w;
      } else cur = `${cur} ${w}`;
    }
    lines.push(cur.trim());
    const blink = Math.floor(this.t * 4) % 2 === 0;
    const col = this.nightmare ? PAL.nightmareRed : PAL.gold;
    lines.forEach((ln, i) => r.text(ln, x, y + i * 9, blink ? PAL.white : col, { shadow: PAL.outline }));
  }

  /** Özellik 7: meydan okuma listesi (tamamlananlar [X], yeni olanlar parlar) + ödül satırı + yeni kostüm. */
  _drawChallenges(r, cx, x, y, w) {
    const t0 = 0.55 + this.rows.length * ROW_DELAY + COUNT_TIME + 0.5;
    const glow = Math.floor(this.t * 6) % 2 === 0;
    if (this.chal) {
      r.text(t('MEYDAN OKUMALAR'), x + 2, y, PAL.stoneLight, { shadow: PAL.outline });
      this.chal.forEach((c, i) => {
        const k = Math.max(0, Math.min(1, (this.t - t0 - i * 0.2) / 0.2));
        if (k <= 0) return;
        const yy = y + 9 + i * 10;
        const col = c.isNew ? (glow ? PAL.white : PAL.gold) : c.done ? PAL.grassLight : PAL.stone;
        if (c.isNew) r.rect(x - 2, yy - 2, w + 4, 9, '#3a2a4e');
        r.text(c.done ? '[X]' : '[ ]', x + 2, yy, col, { shadow: PAL.outline });
        r.text(t(c.text), x + 18, yy, col, { shadow: PAL.outline });
        let rw = t('+{n} ALTIN', { n: c.reward.gold || 0 });
        if (c.reward.costume) rw = c.isNew ? t('KOSTUM ACILDI') : t('KOSTUM');
        else if (c.done && !c.isNew) rw = t('ALINDI');
        r.text(rw, x + w - 2, yy, c.isNew ? PAL.gold : PAL.stoneLight, { align: 'right', shadow: PAL.outline });
      });
    }
    const yy = y + 9 + (this.chal ? this.chal.length : 0) * 10 + 3;
    if (this.chalGold > 0 && this.t > t0 + 0.7) {
      PixelFont.draw(r, t('MEYDAN OKUMA: +{n} ALTIN', { n: this.chalGold }), cx, yy, glow ? PAL.yellow : PAL.gold, { align: 'center', shadow: PAL.outline });
    }
    if (this.newCostumes.length > 0 && this.t > t0 + 1.0) {
      PixelFont.draw(r, t('YENI KOSTUM: {x}', { x: this.newCostumes.map((c) => t(c)).join(', ') }), cx, yy + 11, glow ? PAL.white : PAL.gold, { align: 'center', shadow: PAL.outline });
    }
  }

  render(r) {
    const a = Math.min(1, this.t * 2.5);
    r.fadeOverlay(0.76 * a, this.victory ? '#140a24' : PAL.black);
    const cx = r.width / 2;

    for (const c of this.confetti) r.rect(c.x, c.y, 2, Math.sin(c.sway) > 0 ? 2 : 1, c.c);

    // Başlık: 384px genişliğe her zaman sığacak ölçek seçilir
    const drop = Math.round((1 - Math.min(1, this.t * 3)) * -28);
    const titleCol = this.nightmare ? PAL.nightmareRed : this.victory ? (Math.floor(this.t * 4) % 2 ? PAL.gold : PAL.yellow) : PAL.gold;
    const titleScale = this.victory && PixelFont.measure(this.title, 3).w <= 368 ? 3 : 2;
    PixelFont.draw(r, this.title, cx, 7 + drop, titleCol, { align: 'center', outline: PAL.outline, scale: titleScale });
    const subY = titleScale === 3 ? 31 : 24;
    if (this.subtitle) r.text(this.subtitle, cx, subY, PAL.white, { align: 'center', shadow: PAL.outline });

    // İstatistik paneli (384×216 içine taşmasız yerleşim)
    const pw = 216;
    const px = Math.round(cx - pw / 2);
    const py = subY + 9;
    const rowStep = this.rows.length > 8 ? 9 : 10;
    const gaps = this.rows.filter((x) => x.gap).length;
    const ph = this.rows.length * rowStep + 9 + gaps * 3;
    r.rect(px - 2, py - 2, pw + 4, ph + 4, PAL.outline);
    r.rect(px - 1, py - 1, pw + 2, ph + 2, PAL.goldDark);
    r.rect(px, py, pw, ph, '#241830');
    r.rect(px, py, pw, 1, PAL.gold);

    let y = py + 5;
    this.rows.forEach((row, i) => {
      if (row.gap) {
        r.rect(px + 8, y - 1, pw - 16, 1, PAL.woodDark);
        y += 3;
      }
      const k = this._rowProgress(i);
      if (k > 0) {
        r.setAlpha(Math.min(1, k * 3));
        r.text(row.label, px + 10, y, PAL.stoneLight, { shadow: PAL.outline });
        const v = row.value * k;
        const num = row.pad ? String(Math.round(v)).padStart(row.pad, '0') : `${Math.round(v)}`;
        const text = (row.fmt ? row.fmt(v) : num) + (row.suffix || '');
        r.text(text, px + pw - 10, y, k < 1 ? PAL.white : PAL.gold, { align: 'right', shadow: PAL.outline });
        if (row.coin) {
          const coin = sprites.get('coin0');
          r.sprite(coin.img, px + pw - 14 - text.length * 4 - 8, y - 2);
        }
        r.setAlpha(1);
      }
      y += rowStep;
    });

    if (!this._allCounted) return;
    if (this.stars) this._drawStars(r, px + pw + 8, py + 2);
    if (this.notice) this._drawNotice(r, px + pw + 8, py + (this.stars ? 78 : 4));
    const hasChal = !!(this.chal || this.newCostumes.length);
    if (hasChal) this._drawChallenges(r, cx, px, py + ph + 6, pw);
    const by = hasChal ? r.height - 15 : Math.min(r.height - 15, py + ph + 7);
    if (this.victory) {
      if (this.record && Math.floor(this.t * 4) % 2 === 0) {
        PixelFont.draw(r, t('YENI REKOR!'), px + pw + 6, py + 4, PAL.gold, { outline: PAL.outline });
      }
      [t('TEKRAR OYNA'), t('ANA MENU')].forEach((label, i) => {
        const sel = i === this.choice;
        const x = cx + (i === 0 ? -56 : 56);
        if (sel) r.rect(x - 46, by - 3, 92, 13, '#3a2a4e');
        PixelFont.draw(r, (sel ? '>' : ' ') + label, x, by, sel ? PAL.white : PAL.stoneLight, { align: 'center', shadow: PAL.outline });
      });
    } else if (Math.floor(this.t * 2.5) % 2 === 0) {
      r.text(t('J / SPACE: DEVAM (DUKKAN)'), cx, by + 2, PAL.white, { align: 'center', shadow: PAL.outline });
    }
  }
}
