// Yetenek Ağacı ekranı: Ana Menü → YETENEK AGACI veya Duraklatma → YETENEK AGACI.
// Her karakterin 3 dal × 3 kademe (9 düğüm) ağacı; düğümler Yetenek Puanı (YP) ile açılır.
// YP, karakter seviye atladıkça kazanılır (düşman yenmek, bölüm / dalga bitirmek XP verir).
// Kontroller: W/A/S/D veya oklar seç · ENTER/SPACE/J aç · R sıfırla (puanlar iade) ·
//             L karakter değiştir · ESC geri.

import { CONFIG } from '../config.js';
import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';
import { sprites } from '../gfx/SpriteFactory.js';
import { BRANCHES, skillTree, skillNode, xpToNext } from '../skills/SkillDefs.js';
import { PixelFont } from './PixelFont.js';
import { t } from '../core/i18n.js';

/** Sayi iceren ceviri bekleyen metin: sayi {n} yapilip aranir ('+3 CAN YENILER' -> '+{n} CAN YENILER'). */
const tNum = (s) => { const m = /\d+/.exec(s); return m ? t(s.replace(m[0], '{n}'), { n: m[0] }) : t(s); };

const ORDER = ['rook', 'kira', 'titan'];
const THEME = {
  rook: { accent: PAL.bandana, bg: '#42264a' },
  kira: { accent: PAL.kiraTrim, bg: '#322052' },
  titan: { accent: PAL.titanOrange, bg: '#462e22' },
};
const COL_X = 16;
const COL_W = 112;
const COL_GAP = 8;
const NODE_Y = [60, 88, 116];
const NODE_H = 22;

/** Seçili düğümün önizleme pozları (karakter sprite'ı, 2 kare). */
const PREVIEW = {
  dashPunch: ['guard', 'dashpunch'],
  sweep: ['sweep', 'sweep2'],
  finisher: { rook: ['land', 'rising'], kira: ['guard', 'dashpunch'], titan: ['hammer0', 'hammer1'] },
  power: ['guard', 'punch'],
  vamp: ['idle0', 'idle1'],
  ironSkin: ['guard', 'idle1'],
  ultimate: ['power', 'guard'],
  tripleJump: ['jump', 'tuck'],
  dashStrike: ['airdash', 'fall'],
  superArmor: ['guard', 'cross'],
  rageMaster: ['power', 'uppercut'],
};

export class SkillTree extends Scene {
  constructor(game) {
    super(game);
    this.transparent = true;
    this.t = 0;
    this.charIndex = 0;
    this.col = 0;
    this.row = 0;
    this.msg = null;
    this.confirmReset = false;
    this.unlockFlash = null;
  }

  enter(params = {}) {
    this.t = 0;
    const ch = params.character || this.game.save.selectedCharacter;
    this.charIndex = Math.max(0, ORDER.indexOf(ch));
    this.col = 0;
    this.row = 0;
    this.msg = null;
    this.confirmReset = false;
    this.unlockFlash = null;
  }

  get charId() {
    return ORDER[this.charIndex];
  }

  get node() {
    return skillTree(this.charId)[this.col * 3 + this.row];
  }

  _say(text, color = PAL.white) {
    this.msg = { text, color, t: 1.6 };
  }

  update(dt) {
    this.t += dt;
    if (this.msg) {
      this.msg.t -= dt;
      if (this.msg.t <= 0) this.msg = null;
    }
    if (this.unlockFlash) {
      this.unlockFlash.t -= dt;
      if (this.unlockFlash.t <= 0) this.unlockFlash = null;
    }
    if (this.t < 0.18 || this.game.scenes.transitioning) return;
    const input = this.game.input;
    const save = this.game.save;

    if (this.confirmReset) {
      if (input.pressed('confirm')) {
        save.resetSkills(this.charId);
        this.confirmReset = false;
        bus.emit('ui:confirm', {});
        this._say(t('YETENEKLER SIFIRLANDI - PUANLAR IADE EDILDI'), PAL.gold);
      } else if (input.pressed('back') || input.pressed('pause')) {
        this.confirmReset = false;
        bus.emit('ui:back', {});
      }
      return;
    }

    if (input.pressed('back') || input.pressed('pause')) {
      bus.emit('ui:back', {});
      this.game.scenes.pop();
      return;
    }
    if (input.pressed('left')) this._move(-1, 0);
    else if (input.pressed('right')) this._move(1, 0);
    else if (input.pressed('up')) this._move(0, -1);
    else if (input.pressed('down')) this._move(0, 1);

    if (input.pressed('swap')) {
      this.charIndex = (this.charIndex + 1) % ORDER.length;
      this.msg = null;
      bus.emit('ui:move', {});
    }
    if (input.pressed('retry')) {
      if (save.skillNodes(this.charId).length === 0) this._say(t('SIFIRLANACAK YETENEK YOK'), PAL.stoneLight);
      else {
        this.confirmReset = true;
        bus.emit('ui:move', {});
      }
    }
    if (input.pressed('confirm')) this._tryUnlock();
  }

  _move(dc, dr) {
    this.col = (this.col + dc + 3) % 3;
    this.row = (this.row + dr + 3) % 3;
    bus.emit('ui:move', {});
  }

  _tryUnlock() {
    const save = this.game.save;
    const n = this.node;
    const res = save.canUnlockSkill(this.charId, n.id);
    if (res === 'ok' && save.unlockSkill(this.charId, n.id)) {
      this.unlockFlash = { id: n.id, t: 0.5 };
      bus.emit('skill:unlock', { character: this.charId, id: n.id });
      this._say(t('{x} ACILDI!', { x: t(n.name) }), PAL.gold);
      return;
    }
    bus.emit('skill:deny', {});
    if (res === 'owned') this._say(t('BU YETENEK ZATEN ACIK'), PAL.stoneLight);
    else if (res === 'locked') this._say(t('ONCE {x} ACILMALI', { x: t(skillNode(this.charId, n.requires).name) }), '#ff8a8a');
    else this._say(t('YETERSIZ PUAN: {n} YP GEREKLI', { n: n.cost }), '#ff8a8a');
  }

  // ---------------------------------------------------------------------------
  // Çizim
  // ---------------------------------------------------------------------------

  render(r) {
    r.fadeOverlay(1, '#100a1c');
    const W = r.width;
    const cx = W / 2;
    PixelFont.draw(r, t('YETENEK AGACI'), cx, 4, PAL.gold, { align: 'center', outline: PAL.outline, scale: 2 });
    this._drawTabs(r, cx);
    this._drawInfo(r);
    this._drawGrid(r);
    this._drawPanel(r);
    r.text(t('OKLAR/WASD: SEC   ENTER/J: AC   R: SIFIRLA   L: KARAKTER   ESC: GERI'), cx, r.height - 9, PAL.stoneLight, {
      align: 'center',
      shadow: PAL.outline,
    });
    if (this.confirmReset) this._drawConfirm(r, cx);
  }

  _drawTabs(r, cx) {
    ORDER.forEach((id, i) => {
      const sel = i === this.charIndex;
      const th = THEME[id];
      const w = 58;
      const x = Math.round(cx + (i - 1) * 66 - w / 2);
      const y = 21;
      r.rect(x - 1, y - 1, w + 2, 12, sel ? PAL.gold : PAL.outline);
      r.rect(x, y, w, 10, sel ? th.bg : '#1c142c');
      r.rect(x, y, w, 1, th.accent);
      const pts = this.game.save.skillPoints(id);
      r.text(CONFIG.CHARACTERS[id].name, x + 6, y + 3, sel ? PAL.white : PAL.stone);
      if (pts > 0) r.text(t('{n}YP', { n: pts }), x + w - 4, y + 3, PAL.gold, { align: 'right' });
    });
  }

  _drawInfo(r) {
    const save = this.game.save;
    const s = save.skillState(this.charId);
    const maxed = s.level >= CONFIG.SKILLS.MAX_LEVEL;
    const y = 37;
    PixelFont.draw(r, t('SEVIYE {n}', { n: s.level }), 16, y, PAL.white, { shadow: PAL.outline });
    const bx = 82;
    const bw = 120;
    const need = xpToNext(s.level);
    const k = maxed ? 1 : s.xp / need;
    r.rect(bx - 1, y, bw + 2, 7, PAL.outline);
    r.rect(bx, y + 1, bw, 5, PAL.stoneDeep);
    r.rect(bx, y + 1, Math.round(bw * k), 5, maxed ? PAL.gold : '#2ce8f5');
    r.rect(bx, y + 1, Math.round(bw * k), 1, PAL.white);
    r.text(maxed ? t('MAKS SEVIYE') : t('XP {a}/{b}', { a: s.xp, b: need }), bx + bw + 5, y + 1, PAL.stoneLight, { shadow: PAL.outline });
    const pts = save.skillPoints(this.charId);
    PixelFont.draw(r, t('YP: {n}', { n: pts }), r.width - 16, y, pts > 0 ? PAL.gold : PAL.stone, { align: 'right', shadow: PAL.outline });
  }

  _drawGrid(r) {
    const save = this.game.save;
    const owned = save.skillNodes(this.charId);
    const pts = save.skillPoints(this.charId);
    const tree = skillTree(this.charId);
    BRANCHES.forEach((b, c) => {
      const x = COL_X + c * (COL_W + COL_GAP);
      r.text(b.name, x + COL_W / 2, 49, b.color, { align: 'center', shadow: PAL.outline });
      r.rect(x + 8, 55, COL_W - 16, 1, b.color);
      for (let t = 0; t < 3; t++) {
        const n = tree[c * 3 + t];
        const has = owned.includes(n.id);
        const prereq = !n.requires || owned.includes(n.requires);
        const avail = !has && prereq && pts >= n.cost;
        const y = NODE_Y[t];
        // Kademeler arası bağlantı
        if (t > 0) {
          const lineCol = has ? b.color : prereq ? PAL.stone : '#3a3450';
          r.rect(x + COL_W / 2 - 1, NODE_Y[t - 1] + NODE_H + 1, 2, y - NODE_Y[t - 1] - NODE_H - 2, lineCol);
        }
        this._drawNode(r, n, x, y, b.color, { has, prereq, avail, sel: c === this.col && t === this.row });
      }
    });
  }

  _drawNode(r, n, x, y, color, st) {
    const pulse = Math.floor(this.t * 3) % 2 === 0;
    const flash = this.unlockFlash && this.unlockFlash.id === n.id;
    let border = PAL.outline;
    if (st.sel) border = pulse ? PAL.white : PAL.gold;
    else if (st.avail) border = pulse ? PAL.gold : PAL.goldDark;
    else if (st.has) border = color;
    r.rect(x - 1, y - 1, COL_W + 2, NODE_H + 2, border);
    r.rect(x, y, COL_W, NODE_H, flash ? PAL.white : st.has ? '#2e2446' : st.sel ? '#2a2038' : '#171022');
    if (st.has) r.rect(x, y, 3, NODE_H, color);
    // Simge kutusu
    r.rect(x + 5, y + 4, 14, 14, st.has ? color : '#241c34');
    drawIcon(r, n.icon, x + 6, y + 5, st.has ? PAL.outline : st.prereq ? PAL.stoneLight : '#4a4260');
    const nameCol = st.has ? PAL.white : st.prereq ? PAL.stoneLight : PAL.stone;
    r.text(n.name, x + 23, y + 5, nameCol, { shadow: PAL.outline });
    let tag;
    let tagCol;
    if (st.has) {
      tag = t('ACIK');
      tagCol = color;
    } else if (!st.prereq) {
      tag = t('KILITLI');
      tagCol = '#6a6280';
    } else {
      tag = t('{n} YP', { n: n.cost });
      tagCol = st.avail ? PAL.gold : '#ff8a8a';
    }
    r.text(tag, x + 23, y + 13, tagCol);
    r.text(`K${n.tier + 1}`, x + COL_W - 4, y + 13, PAL.stone, { align: 'right' });
  }

  _drawPanel(r) {
    const n = this.node;
    const b = BRANCHES[n.branch];
    const save = this.game.save;
    const x = 16;
    const y = 144;
    const w = r.width - 32;
    const h = 52;
    r.rect(x - 1, y - 1, w + 2, h + 2, PAL.outline);
    r.rect(x, y, w, h, '#1c142c');
    r.rect(x, y, w, 1, b.color);

    // Canlı poz önizlemesi
    const th = THEME[this.charId];
    r.rect(x + 6, y + 44, 34, 2, th.accent);
    const pv = PREVIEW[n.id];
    const frames = Array.isArray(pv) ? pv : (pv && pv[this.charId]) || ['idle0', 'idle1'];
    const spr = sprites.get(`${this.charId}_${frames[Math.floor(this.t * 2.5) % frames.length]}`);
    if (spr) r.sprite(spr.img, x + 23 - spr.ox, y + 44 - spr.oy - 1);

    const tx = x + 50;
    PixelFont.draw(r, n.name, tx, y + 5, b.color, { shadow: PAL.outline });
    r.text(tNum(n.desc[0]), tx, y + 17, PAL.white, { shadow: PAL.outline });
    r.text(tNum(n.desc[1]), tx, y + 25, PAL.white, { shadow: PAL.outline });
    r.text(t('TUS: {x}', { x: t(n.input) }), tx, y + 35, PAL.yellow, { shadow: PAL.outline });

    // Durum / mesaj satırı
    let status;
    let col;
    if (this.msg) {
      status = this.msg.text;
      col = this.msg.color;
    } else {
      const res = save.canUnlockSkill(this.charId, n.id);
      if (res === 'owned') {
        status = t('ACIK - KULLANIMA HAZIR');
        col = b.color;
      } else if (res === 'locked') {
        status = t('ONCE: {x}', { x: t(skillNode(this.charId, n.requires).name) });
        col = '#ff8a8a';
      } else if (res === 'points') {
        status = t('{n} YP GEREKLI (SEVIYE ATLAYARAK KAZAN)', { n: n.cost });
        col = '#ff8a8a';
      } else {
        status = t('ENTER: AC ({n} YP)', { n: n.cost });
        col = Math.floor(this.t * 3) % 2 === 0 ? PAL.gold : PAL.white;
      }
    }
    r.text(status, x + w - 6, y + 44, col, { align: 'right', shadow: PAL.outline });
  }

  _drawConfirm(r, cx) {
    r.fadeOverlay(0.5, PAL.black);
    r.rect(cx - 130, 82, 260, 42, PAL.outline);
    r.rect(cx - 129, 83, 258, 40, '#3a1420');
    PixelFont.draw(r, t('{x} YETENEKLERI SIFIRLANSIN MI?', { x: t(CONFIG.CHARACTERS[this.charId].name) }), cx, 89, PAL.white, {
      align: 'center',
      shadow: PAL.outline,
    });
    r.text(t('TUM HARCANAN PUANLAR IADE EDILIR (SEVIYE KORUNUR)'), cx, 102, PAL.stoneLight, { align: 'center' });
    r.text(t('ENTER/SPACE: EVET    ESC: HAYIR'), cx, 113, PAL.gold, { align: 'center', shadow: PAL.outline });
  }
}

// ---------------------------------------------------------------------------
// 12×12 simgeler (fillRect)
// ---------------------------------------------------------------------------
function drawIcon(r, type, x, y, c) {
  const px = (dx, dy, w = 1, h = 1) => r.rect(x + dx, y + dy, w, h, c);
  switch (type) {
    case 'dash': // ileri ok + hız çizgileri
      px(0, 3, 4, 1); px(0, 6, 5, 1); px(0, 9, 4, 1);
      px(5, 4, 4, 4); px(9, 5, 2, 2); px(6, 2, 2, 2); px(6, 8, 2, 2);
      break;
    case 'sweep': // yerde süpüren bacak + hareket çizgileri
      px(1, 1, 3, 3); px(2, 4, 2, 4); px(3, 8, 8, 2); px(10, 7, 2, 2);
      px(5, 11, 6, 1); px(0, 11, 3, 1); px(6, 5, 4, 1);
      break;
    case 'rise': // yükselen yumruk
      px(4, 0, 4, 4); px(3, 1, 1, 3); px(5, 4, 2, 7); px(1, 8, 2, 1); px(9, 8, 2, 1); px(2, 5, 1, 2); px(9, 5, 1, 2);
      break;
    case 'blade': // çapraz kılıç
      for (let i = 0; i < 8; i++) px(2 + i, 9 - i, 2, 1);
      px(0, 9, 3, 3); px(1, 7, 1, 1); px(4, 10, 1, 1);
      break;
    case 'hammer':
      px(1, 1, 10, 4); px(5, 5, 2, 7); px(0, 2, 1, 2); px(11, 2, 1, 2);
      break;
    case 'fist':
      px(2, 3, 8, 6); px(3, 2, 6, 1); px(2, 9, 6, 2); px(4, 4, 1, 1); px(6, 4, 1, 1); px(8, 4, 1, 1);
      break;
    case 'heart':
      px(1, 2, 4, 4); px(7, 2, 4, 4); px(2, 1, 2, 1); px(8, 1, 2, 1); px(2, 6, 8, 2); px(3, 8, 6, 1); px(4, 9, 4, 1); px(5, 10, 2, 1); px(5, 3, 2, 3);
      break;
    case 'shield':
      px(1, 1, 10, 6); px(2, 7, 8, 2); px(3, 9, 6, 1); px(4, 10, 4, 1); px(5, 11, 2, 1);
      break;
    case 'star':
      px(5, 0, 2, 3); px(0, 4, 12, 2); px(2, 6, 8, 2); px(3, 3, 6, 1); px(2, 8, 3, 2); px(7, 8, 3, 2); px(1, 10, 2, 1); px(9, 10, 2, 1);
      break;
    case 'wing':
      px(0, 2, 3, 2); px(2, 4, 3, 2); px(4, 6, 3, 2); px(6, 8, 4, 2); px(3, 1, 2, 2); px(5, 3, 2, 2); px(7, 5, 2, 2); px(9, 7, 2, 1);
      break;
    case 'flame':
      px(5, 0, 2, 2); px(4, 2, 4, 2); px(3, 4, 6, 3); px(2, 7, 8, 3); px(3, 10, 6, 2); px(1, 5, 1, 3); px(10, 5, 1, 3);
      break;
    default:
      px(2, 2, 8, 8);
  }
}
