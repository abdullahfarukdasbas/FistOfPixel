// Bölümler arası ara sahne (hikaye): sinematik siyah bantlar, girilecek bölümün temasında paralaks,
// solda seçili kahraman, sağda konuşan yan karakter (Tüccar Milo, düşmanlar, boss'lar),
// alt kısımda isim etiketli, daktilo efektli diyalog kutusu.
// Akış: bölüm kartı (BOLUM N + ad) → satırlar → onDone(scene).
// Tuşlar: ENTER / SPACE / J → yazıyı tamamla / sonraki satır · ESC → tüm sahneyi atla.
// Parametreler: { id (Story anahtarı), character, onDone(scene) }

import { CONFIG } from '../config.js';
import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';
import { sprites } from '../gfx/SpriteFactory.js';
import { Parallax } from '../gfx/Parallax.js';
import { skinFor } from '../gfx/Costumes.js';
import { levelInfo } from '../world/LevelList.js';
import { STORY, ACTORS } from '../story/Story.js';
import { PixelFont, ADVANCE, TEXT_PITCH_SHADOW } from '../ui/PixelFont.js';

const GROUND_Y = 138;
const BAR_H = 14;
const BOX_Y = 156;
const BOX_H = 46;          // en az; satir sayisi artarsa boxH() yukari buyutur (alt kenar sabit)
const TEXT_TOP = 9;

/** Kutu yuksekligi: ust bosluk + satirlar + son satirin alt isareti/golgesi + alt bosluk. */
export function cutsceneBoxH(rowCount) {
  return Math.max(BOX_H, TEXT_TOP + (Math.max(1, rowCount) - 1) * TEXT_PITCH_SHADOW + 7 + 2 + 5);
}
export const CUTSCENE_BOX_BOTTOM = BOX_Y + BOX_H;
const TEXT_X = 16;
const TEXT_W = CONFIG.VIEW_W - 32;
const CHARS_PER_SEC = 48;
const CARD_TIME = 1.5;
const HERO_X = 104;
const OTHER_X = 280;
const SLIDE_TIME = 0.35;
const SCROLL_SPEED = 10;

const GROUND_COLORS = {
  village: ['#5a3a24', '#63c74d'], castle: ['#2a2434', '#5a5470'], sewer: ['#1e2a26', '#3c6a4a'],
  forest: ['#2a2418', '#3e7a3a'], train: ['#2c2c34', '#7a7a8a'], factory: ['#2a2220', '#8a5a2a'],
  sky_tower: ['#3a3a52', '#c8c2dc'], imperial_citadel: ['#1c1018', '#a0282c'], desert: ['#8a5a2a', '#e8b860'],
  harbor: ['#1a2230', '#4a5a70'], glacier: ['#3a5a7a', '#c8eaff'], neon_city: ['#1a1428', '#ff3ea8'],
  volcano: ['#2a1612', '#ff6b2b'], biolab: ['#1e2a2a', '#63e8a0'], space_station: ['#1c1e2c', '#8ab0d0'],
  omega_reactor: ['#1c1024', '#c85aff'],
};

/** Metni piksel genişliğine göre satırlara böler. */
export function wrap(text, maxW) {
  const maxChars = Math.max(8, Math.floor(maxW / ADVANCE));
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

export class CutsceneScene extends Scene {
  enter(params = {}) {
    this.id = params.id;
    this.story = STORY[this.id] || { theme: 'village', lines: [] };
    this.character = CONFIG.CHARACTERS[params.character] ? params.character : this.game.save.selectedCharacter;
    this.heroName = CONFIG.CHARACTERS[this.character].name;
    this.onDone = params.onDone || null;
    this.t = 0;
    this.camX = 0;
    this.done = false;
    this.parallax = new Parallax(CONFIG.VIEW_W, CONFIG.VIEW_H, { seed: 17, groundY: GROUND_Y, theme: this.story.theme });

    // Bölüm kartı (BOLUM N - AD); final sahnesinde 'SON'
    const info = levelInfo(this.id);
    this.cardTitle = this.story.title || (info ? `BOLUM ${info.num}` : '');
    this.cardSub = this.story.title ? '' : info ? info.name : '';
    this.cardAct = this.story.act || '';
    this.cardT = this.cardTitle ? CARD_TIME : 0;

    this.index = -1;
    this.lineT = 0;
    this.shown = 0;
    this.blipAcc = 0;
    this.other = this.story.cast || null;
    this.otherSlide = this.other ? 0 : 1;
    this.heroSlide = 0;
    this.shake = 0;
    if (this.story.music) this.game.music.play(this.story.music);
    this.game.audio.duckMusic(true);
    if (!this.cardT) this._next();
  }

  exit() {
    this.game.audio.duckMusic(false);
  }

  get line() {
    return this.story.lines[this.index] || null;
  }

  _text(line) {
    let s = line.text;
    if (s && typeof s === 'object') s = s[this.character] || s.rook || '';
    return String(s || '').replace(/\{HERO\}/g, this.heroName);
  }

  _next() {
    this.index++;
    const line = this.line;
    if (!line) {
      this._finish();
      return;
    }
    this.lineText = this._text(line);
    this.lineRows = wrap(this.lineText, TEXT_W);
    this.lineT = 0;
    this.shown = 0;
    if (line.who !== 'n' && line.who !== 'hero' && ACTORS[line.who] && this.other !== line.who) {
      this.other = line.who;
      this.otherSlide = 0;
    }
    if (line.pose === 'roar' || line.pose === 'charge' || line.pose === 'attack') this.shake = 0.25;
  }

  _finish() {
    if (this.done) return;
    this.done = true;
    bus.emit('story:end', { id: this.id });
    if (this.onDone) this.onDone(this);
    else this.game.scenes.pop();
  }

  update(dt) {
    this.t += dt;
    this.camX += SCROLL_SPEED * dt;
    this.parallax.update(dt);
    this.heroSlide = Math.min(1, this.heroSlide + dt / SLIDE_TIME);
    this.otherSlide = Math.min(1, this.otherSlide + dt / SLIDE_TIME);
    this.shake = Math.max(0, this.shake - dt);
    if (this.done || this.game.scenes.transitioning) return;
    const input = this.game.input;

    if (input.pressed('back') || input.pressed('pause')) {
      bus.emit('ui:back', {});
      this._finish();
      return;
    }

    if (this.cardT > 0) {
      this.cardT -= dt;
      if (input.pressed('confirm')) this.cardT = 0;
      if (this.cardT <= 0) this._next();
      return;
    }

    const total = this.lineText.length;
    if (this.shown < total) {
      this.lineT += dt;
      const prev = Math.floor(this.shown);
      this.shown = Math.min(total, this.lineT * CHARS_PER_SEC);
      if (Math.floor(this.shown) > prev) {
        this.blipAcc += Math.floor(this.shown) - prev;
        if (this.blipAcc >= 3) {
          this.blipAcc = 0;
          bus.emit('story:blip', { who: this.line.who });
        }
      }
      if (input.pressed('confirm')) this.shown = total;
      return;
    }
    if (input.pressed('confirm')) {
      bus.emit('ui:move', {});
      this._next();
    }
  }

  // ---------------------------------------------------------------------------
  // Çizim
  // ---------------------------------------------------------------------------

  render(r) {
    const W = r.width;
    const sx = this.shake > 0 ? Math.round((Math.random() * 2 - 1) * 2) : 0;
    this.parallax.draw(r, this.camX, 0, sx, 0, 1);
    this._drawGround(r, sx);
    r.fadeOverlay(0.18, PAL.black);
    this._drawActors(r, sx);

    // Sinematik bantlar
    r.rect(0, 0, W, BAR_H, PAL.black);
    r.rect(0, BOX_Y - 4, W, r.height - BOX_Y + 4, PAL.black);
    r.rect(0, BAR_H, W, 1, '#2a2038');

    if (this.cardT > 0) this._drawCard(r);
    else this._drawBox(r);

    r.text('ENTER: DEVAM   ESC: ATLA', W - 4, 4, PAL.stone, { align: 'right' });
    if (this.cardAct && this.cardT <= 0) r.text(this.cardAct, 4, 4, PAL.gold);
  }

  _drawGround(r, sx) {
    const [dirt, top] = GROUND_COLORS[this.story.theme] || GROUND_COLORS.village;
    r.rect(0, GROUND_Y, r.width, BOX_Y - GROUND_Y, dirt);
    r.rect(0, GROUND_Y, r.width, 2, top);
    const off = Math.floor(this.camX) % 24;
    for (let x = -off + sx; x < r.width; x += 24) r.rect(x + 6, GROUND_Y + 4, 3, 1, top);
  }

  _speaker() {
    const l = this.cardT > 0 ? null : this.line;
    return l ? l.who : null;
  }

  _drawSpriteAt(r, key, cx, footY, flip, alpha) {
    const s = sprites.get(key);
    if (!s) return;
    const ax = s.ox || Math.floor(s.w / 2);
    const ay = s.oy || s.h - 1;
    r.sprite(s.img, Math.round(cx - (flip ? s.w - ax : ax)), Math.round(footY - ay), flip, alpha);
  }

  _drawActors(r, sx) {
    const speaker = this._speaker();
    const line = this.line;
    const blink = Math.floor(this.t * 2.2) % 2;

    // Kahraman (solda, sağa bakar)
    const heroTalk = speaker === 'hero';
    let heroPose = blink ? 'idle1' : 'idle0';
    if (heroTalk && line.pose) heroPose = Math.floor(this.t * 3) % 2 ? line.pose : 'guard';
    const ease = (k) => 1 - (1 - k) * (1 - k);
    const hx = HERO_X - (1 - ease(this.heroSlide)) * 140 + sx;
    const hb = heroTalk ? -Math.round(Math.abs(Math.sin(this.t * 6))) : 0;
    this._drawSpriteAt(r, `${skinFor(this.game.save, sprites, this.character)}_${heroPose}`, hx, GROUND_Y + hb, false, heroTalk || speaker === 'n' || !speaker ? 1 : 0.6);

    // Yan karakter (sağda, sola bakar)
    if (!this.other) return;
    const a = ACTORS[this.other];
    const talk = speaker === this.other;
    let frames = a.frames;
    if (talk && line.pose && a.poses && a.poses[line.pose]) frames = a.poses[line.pose];
    const key = frames[Math.floor(this.t * (talk ? 3 : 2.2)) % frames.length];
    const ox = OTHER_X + (1 - ease(this.otherSlide)) * 150 + sx;
    const bob = a.float ? Math.round(Math.sin(this.t * 2) * 2) - a.float : 0;
    const tb = talk ? -Math.round(Math.abs(Math.sin(this.t * 6))) : 0;
    // Merchant sprite'ı zaten sola bakacak şekilde çizilmiştir; diğerleri sağa bakar → yansıt
    this._drawSpriteAt(r, key, ox, GROUND_Y + bob + tb, this.other !== 'milo', talk || speaker === 'n' || !speaker ? 1 : 0.6);
  }

  _drawCard(r) {
    const cx = r.width / 2;
    const k = Math.min(1, (CARD_TIME - this.cardT) * 4, this.cardT * 4);
    r.setAlpha(Math.max(0, k));
    r.rect(0, 60, r.width, 52, 'rgba(10,6,16,0.82)');
    r.rect(0, 60, r.width, 1, PAL.goldDark);
    r.rect(0, 111, r.width, 1, PAL.goldDark);
    if (this.cardAct) r.text(this.cardAct, cx, 64, PAL.yellow, { align: 'center', shadow: PAL.outline });
    PixelFont.draw(r, this.cardTitle, cx, 72, PAL.gold, { align: 'center', outline: PAL.outline, scale: 2 });
    if (this.cardSub) PixelFont.draw(r, this.cardSub, cx, 95, PAL.white, { align: 'center', shadow: PAL.outline });
    r.setAlpha(1);
  }

  _drawBox(r) {
    const line = this.line;
    if (!line) return;
    const W = r.width;
    const narr = line.who === 'n';
    const a = ACTORS[line.who];
    const color = narr ? PAL.stoneLight : line.who === 'hero' ? PAL.white : a ? a.color : PAL.white;
    const name = narr ? '' : line.who === 'hero' ? this.heroName : a ? a.name : '';

    const boxH = cutsceneBoxH(this.lineRows.length);
    const boxY = CUTSCENE_BOX_BOTTOM - boxH;
    r.rect(8, boxY, W - 16, boxH, PAL.outline);
    r.rect(9, boxY + 1, W - 18, boxH - 2, narr ? '#140e1e' : '#1e1630');
    r.rect(9, boxY + 1, W - 18, 1, narr ? '#3a3450' : color);

    if (name) {
      const nw = PixelFont.measure(name).w + 10;
      const nx = line.who === 'hero' ? 14 : W - 14 - nw;
      r.rect(nx - 1, boxY - 7, nw + 2, 11, PAL.outline);
      r.rect(nx, boxY - 6, nw, 9, '#2e2446');
      r.rect(nx, boxY - 6, nw, 1, color);
      PixelFont.draw(r, name, nx + 5, boxY - 5, color, { shadow: PAL.outline });
    }

    // Daktilo: gösterilen karakter sayısına göre satırları kes
    let left = Math.floor(this.shown);
    const y0 = boxY + TEXT_TOP;
    this.lineRows.forEach((row, i) => {
      if (left <= 0) return;
      const part = row.slice(0, left);
      left -= row.length + 1;
      PixelFont.draw(r, part, TEXT_X, y0 + i * TEXT_PITCH_SHADOW, narr ? PAL.yellow : PAL.white, { shadow: PAL.outline });
    });

    if (this.shown >= this.lineText.length && Math.floor(this.t * 3) % 2 === 0) {
      PixelFont.draw(r, '>', W - 18, CUTSCENE_BOX_BOTTOM - 11, PAL.gold, { shadow: PAL.outline });
    }
  }
}
