// Ana menü (FAZ 5 → Paket E): arka planda kayan köy paralaksı, "FIST OF PIXEL" piksel logosu.
// İki seviyeli menü (384×216 içine temiz yerleşim):
//   Üst: DEVAM ET (kayıtlı ilerleme varsa) · OYNA > · MODLAR > · YETENEK AGACI · BASARIMLAR · AYARLAR >
//   OYNA: YENI OYUN, BOLUM SEC · MODLAR: HAYATTA KALMA, BOSS RUSH, KAPISMA · AYARLAR: ZORLUK, SES, DIL, KONTROLLER
//   Alt menülerin son satırı GERI; ESC alt menüden üst seviyeye döner (imleç girilen satırda).
//   ZORLUK (F5: KOLAY / NORMAL / ZOR / EKSTREM — Enter veya sol/sağ)
// Yeni Oyun, Hayatta Kalma ve Boss Rush önce Karakter Seçim ekranını (CharacterSelect) açar.

import { CONFIG } from '../config.js';
import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';
import { sprites } from '../gfx/SpriteFactory.js';
import { Parallax } from '../gfx/Parallax.js';
import { makePlayerAnims } from '../gfx/sprites/playerSprites.js';
import { skinFor } from '../gfx/Costumes.js';
import { levelInfo } from '../world/LevelList.js';
import { PixelFont } from './PixelFont.js';
import { fmtChrono } from '../scenes/GameOverScene.js';
import { ACHIEVEMENTS } from '../save/Achievements.js';
import { t, getLang } from '../core/i18n.js';

const SCROLL_SPEED = 26;
const GROUND_Y = CONFIG.VIEW_H - 26;
const MENU_X = 22;            // logo + menü sol hizası
const HERO_X = 262;           // koşan kahraman sağdaki açık manzarada
// Alt menüler: üst seviyedeki satır id'si -> alt menü satırları
const SUBMENUS = {
  play: ['new', 'select'],
  modes: ['survival', 'bossrush', 'versus'],
  settings: ['difficulty', 'sound', 'lang', 'controls'],
};
const SUB_TITLES = { play: 'OYNA', modes: 'MODLAR', settings: 'AYARLAR' };
const levelLabel = (id) => (levelInfo(id) ? t('BOLUM {n}: {name}', { n: levelInfo(id).num, name: t(levelInfo(id).name) }) : '');

export class MainMenu extends Scene {
  enter(params = {}) {
    this.t = 0;
    this.camX = 0;
    this.parallax = new Parallax(CONFIG.VIEW_W, CONFIG.VIEW_H, { seed: 7, groundY: GROUND_Y, theme: 'village' });
    this.index = 0;
    this.sub = null;        // null = üst seviye, yoksa 'play' | 'modes' | 'settings'
    this.repeat = 0;
    this._buildItems();
    this.game.music.play('title');
    this.game.audio.duckMusic(false);
    // Bonus / Kâbus bölümü bitince Bölüm Seç doğrudan açılır (Game.toLevelSelect)
    if (params && params.openLevelSelect) {
      this.openSub('play');
      this.index = Math.max(0, this.items.findIndex((i) => i.id === 'select'));
      this.game.scenes.push('levelselect', { nightmare: !!params.nightmare });
    }
  }

  resume() {
    this._buildItems();
    this.game.input.reset();
  }

  _buildItems() {
    const save = this.game.save;
    let items = [];
    if (this.sub) {
      items = SUBMENUS[this.sub].map((id) => ({ id }));
      items.push({ id: 'back' });
    } else {
      if (save.hasProgress) items.push({ id: 'continue' });
      items.push({ id: 'play', sub: 'play' }, { id: 'modes', sub: 'modes' }, { id: 'skills' }, { id: 'achievements' }, { id: 'settings', sub: 'settings' });
    }
    this.items = items;
    this.index = Math.min(this.index, items.length - 1);
  }

  /** Alt menüyü açar (imleç ilk satırda); girilen üst satır geri dönüşte hatırlanır. */
  openSub(sub) {
    this.parentIndex = Math.max(0, this.items.findIndex((i) => i.id === sub));
    this.sub = sub;
    this.index = 0;
    this._buildItems();
  }

  /** Üst seviyeye döner; imleç girilen satırda. */
  closeSub() {
    this.sub = null;
    this._buildItems();
    this.index = Math.min(this.parentIndex || 0, this.items.length - 1);
  }

  _label(item) {
    switch (item.id) {
      case 'continue': return t('DEVAM ET');
      case 'play': return t('OYNA') + ' >';
      case 'modes': return t('MODLAR') + ' >';
      case 'settings': return t('AYARLAR') + ' >';
      case 'back': return t('GERI');
      case 'new': return t('YENI OYUN');
      case 'select': return t('BOLUM SEC');
      case 'survival': return t('HAYATTA KALMA');
      case 'bossrush': return t('BOSS RUSH');
      case 'versus': return t('KAPISMA (2 KISI)');
      case 'skills': {
        const pts = this.game.save.skillPoints(this.game.save.selectedCharacter);
        return pts > 0 ? t('YETENEK AGACI ({n} YP)', { n: pts }) : t('YETENEK AGACI');
      }
      case 'difficulty': {
        const lbl = t(CONFIG.DIFFICULTY_MODES[this.game.settings.difficulty].label);
        return this.items[this.index] === item ? t('ZORLUK: < {lbl} >', { lbl }) : t('ZORLUK: {lbl}', { lbl });
      }
      case 'achievements': return t('BASARIMLAR');
      case 'controls': return t('KONTROLLER');
      case 'sound': return t('SES: {s}', { s: this.game.settings.muted ? t('KAPALI') : t('ACIK') });
      case 'lang': return t('DIL: {lang}', { lang: getLang() === 'tr' ? 'TURKCE' : 'ENGLISH' });
      default: return '';
    }
  }

  update(dt) {
    const input = this.game.input;
    this.t += dt;
    this.camX += SCROLL_SPEED * dt;
    this.parallax.update(dt);
    if (this.game.scenes.transitioning || this.t < 0.3) return;

    if (input.pressed('down')) this._move(1);
    else if (input.pressed('up')) this._move(-1);
    else if (input.down('down') || input.down('up')) {
      this.repeat -= dt;
      if (this.repeat <= 0) {
        this._move(input.down('down') ? 1 : -1);
        this.repeat = 0.12;
      }
    }
    // F5: zorluk satırında sol / sağ ile mod değiştir
    const sel = this.items[this.index];
    if (sel && sel.id === 'difficulty' && (input.pressed('left') || input.pressed('right'))) {
      this.game.cycleDifficulty(input.pressed('left') ? -1 : 1);
      bus.emit('ui:move', {});
    }
    if (input.pressed('confirm')) this._select();
    else if (this.sub && input.pressed('back')) {
      this.closeSub();
      bus.emit('ui:back', {});
    }
  }

  _move(d) {
    this.index = (this.index + d + this.items.length) % this.items.length;
    this.repeat = 0.35;
    bus.emit('ui:move', {});
  }

  _select() {
    const item = this.items[this.index];
    const g = this.game;
    switch (item.id) {
      case 'play':
      case 'modes':
      case 'settings':
        this.openSub(item.id);
        bus.emit('ui:confirm', {});
        break;
      case 'back':
        this.closeSub();
        bus.emit('ui:back', {});
        break;
      case 'continue':
        bus.emit('ui:confirm', {});
        g.continueRun();
        break;
      case 'new':
        bus.emit('ui:confirm', {});
        g.scenes.push('charselect', { target: 'campaign', level: 'village' });
        break;
      case 'select':
        bus.emit('ui:confirm', {});
        g.scenes.push('levelselect');
        break;
      case 'survival':
        bus.emit('ui:confirm', {});
        g.scenes.push('charselect', { target: 'survival' });
        break;
      case 'bossrush':
        bus.emit('ui:confirm', {});
        g.scenes.push('charselect', { target: 'bossrush' });
        break;
      case 'versus':
        bus.emit('ui:confirm', {});
        g.startVersus();
        break;
      case 'skills':
        bus.emit('ui:confirm', {});
        g.scenes.push('skilltree', { character: g.save.selectedCharacter });
        break;
      case 'controls':
        bus.emit('ui:confirm', {});
        g.scenes.push('controls');
        break;
      case 'achievements':
        bus.emit('ui:confirm', {});
        g.scenes.push('achievements');
        break;
      case 'difficulty':
        g.cycleDifficulty(1);
        bus.emit('ui:confirm', {});
        break;
      case 'sound':
        g.toggleMute();
        bus.emit('ui:confirm', {});
        break;
      case 'lang':
        g.toggleLang();
        bus.emit('ui:confirm', {});
        break;
      default:
        break;
    }
  }

  // F5 sade yerleşim (kullanıcı: "çok karışık duruyor"): sahne sağda serbest; solda yumuşak koyu panel üstünde
  // logo + kutusuz menü listesi; seçili satırda altın çizgi; tek satır ipucu + tek satır rekor (zemin şeridinde).
  render(r) {
    this.parallax.draw(r, this.camX, 0, 0, 0, 1);
    this._drawGround(r);
    this._drawPanel(r);
    this._drawLogo(r);
    this._drawItems(r);
    this._drawFooter(r);
  }

  /** Sol tarafta sağa doğru şeffaflaşan koyu panel (metin okunur, manzara sağda açık kalır). */
  _drawPanel(r) {
    const solid = 150;
    const fade = 70;
    r.setAlpha(0.62);
    r.rect(0, 0, solid, GROUND_Y, PAL.black);
    for (let i = 0; i < fade; i += 2) {
      r.setAlpha(0.62 * (1 - i / fade));
      r.rect(solid + i, 0, 2, GROUND_Y, PAL.black);
    }
    r.setAlpha(1);
  }

  _drawGround(r) {
    const W = r.width;
    const y = GROUND_Y;
    const off = Math.floor(this.camX) % 16;
    r.rect(0, y, W, r.height - y, PAL.dirt);
    r.rect(0, y, W, 3, PAL.grass);
    r.rect(0, y + 3, W, 1, PAL.grassDark);
    for (let x = -off; x < W + 16; x += 16) {
      r.rect(x + 3, y + 7, 2, 2, PAL.dirtDark);
      r.rect(x + 11, y + 14, 3, 2, PAL.dirtLight);
      r.rect(x + 7, y + 20, 2, 1, PAL.pebble);
      r.rect(x + 1, y - 1, 1, 1, PAL.grassLight);
      r.rect(x + 9, y - 1, 2, 1, PAL.grassLight);
    }
    const ch = this.game.save.selectedCharacter;
    const anims = makePlayerAnims(ch, skinFor(this.game.save, sprites, ch));
    const frame = anims.run.frames[Math.floor(this.t * anims.run.fps) % anims.run.frames.length];
    const s = sprites.get(frame);
    if (s) r.sprite(s.img, HERO_X, y - s.h + 1);
  }

  _drawLogo(r) {
    const drop = Math.round((1 - Math.min(1, this.t * 2.5)) * -40);
    const x = MENU_X;
    const y = 16 + drop;
    PixelFont.draw(r, t('FIST OF'), x, y, PAL.gold, { outline: PAL.outline, shadow: PAL.goldDark, scale: 2 });
    PixelFont.draw(r, t('PIXEL'), x + 2, y + 18 + 2, PAL.bandanaShade, { scale: 3 });
    PixelFont.draw(r, t('PIXEL'), x, y + 18, PAL.bandana, { outline: PAL.outline, scale: 3 });
    // Logonun altında ince altın çizgi + üzerinde kayan parıltı
    const w = 88;
    r.rect(x, y + 44, w, 1, PAL.goldDark);
    const sweep = ((this.t * 60) % 200) - 20;
    if (sweep > 0 && sweep < w - 6) r.rect(x + sweep, y + 44, 6, 1, PAL.gold);
  }

  _drawItems(r) {
    const x = MENU_X;
    const n = this.items.length;
    const rowH = 12;
    let top = 74;
    if (this.sub) {
      // Alt menü başlığı logonun altında
      PixelFont.draw(r, t(SUB_TITLES[this.sub]), x, 66, PAL.gold, { shadow: PAL.outline });
      top = 80;
    }
    this.items.forEach((item, i) => {
      const sel = i === this.index;
      const y = top + i * rowH;
      const label = this._label(item);
      if (sel) {
        // Seçili satır: soldan altın çizgi + hafif vurgu şeridi, metin 6 px içeri kayar
        r.setAlpha(0.35);
        r.rect(x - 4, y - 2, 128, 11, PAL.goldDark);
        r.setAlpha(1);
        r.rect(x - 4, y - 2, 2, 11, PAL.gold);
        PixelFont.draw(r, label, x + 6, y, PAL.white, { shadow: PAL.outline });
      } else {
        PixelFont.draw(r, label, x, y, PAL.stoneLight, { shadow: PAL.outline });
      }
    });
    // Seçili öğenin kısa açıklaması (yalnızca bilgi varsa; tek satır, sönük)
    const info = this._info(this.items[this.index]);
    if (info) r.text(info, x, top + this.items.length * rowH + 4, PAL.gold, { shadow: PAL.outline });
  }

  _info(item) {
    const save = this.game.save;
    switch (item.id) {
      case 'continue': return save.progress ? levelLabel(save.progress.level) : '';
      case 'play': return levelLabel(save.progress ? save.progress.level : 'village');
      case 'new': return t('KARAKTER: {c}', { c: t(save.selectedCharacter.toUpperCase()) });
      case 'survival': return t('EN IYI DALGA {n}', { n: save.survivalBestWave });
      case 'bossrush': return t('EN IYI SURE {s}', { s: save.bossRushBestTime !== null ? fmtChrono(save.bossRushBestTime) : '--:--.--' });
      case 'skills': {
        const st = save.skillState(save.selectedCharacter);
        return t('SEVIYE {l}  YETENEK {n}/9', { l: st.level, n: st.nodes.length });
      }
      case 'difficulty': return t(CONFIG.DIFFICULTY_MODES[this.game.settings.difficulty].desc);
      case 'achievements': return t('{a} / {b} ACILDI', { a: save.achievementCount(), b: ACHIEVEMENTS.length });
      default: return '';
    }
  }

  _drawFooter(r) {
    const save = this.game.save;
    const y = r.height - 12;
    r.text(this.sub ? t('W/S SEC   ENTER ONAYLA   ESC GERI') : t('W/S SEC   ENTER ONAYLA'), MENU_X, y, PAL.stoneLight, { shadow: PAL.outline });
    r.text(t('REKOR {s}   KOMBO {c}', { s: String(save.highScore).padStart(7, '0'), c: save.bestCombo }), r.width - 8, y, PAL.gold, { align: 'right', shadow: PAL.outline });
    if (!this.game.audio.unlocked && Math.floor(this.t * 2) % 2 === 0) {
      r.text(t('SES ICIN BIR TUSA BASIN'), r.width - 8, 14, PAL.white, { align: 'right', shadow: PAL.outline });
    }
    r.text(`V${CONFIG.VERSION}`, r.width - 4, 3, PAL.stone, { align: 'right' });
  }
}
