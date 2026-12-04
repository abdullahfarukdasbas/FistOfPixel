// Retro oyun içi HUD (FAZ 5).
//   Sol üst : kahraman portresi, gecikmeli azalan (trailing damage) can barı,
//             aktif silah ikonu + cephane
//   Sağ üst : altın ikonu + sayaç, skor, M ses durumu ikonu
//   Kombo   : vuruş yaptıkça büyüyüp sönen "xN COMBO!" ve süre çubuğu
//   Boss    : boss odasında ekran altında beliren; Faz 2'de kırmızılaşan ve titreyen bar
// Portre ve ses ikonu offscreen canvas'ta fillRect ile üretilir (harici görsel yok).

import { CONFIG } from '../config.js';
import { PAL } from '../gfx/Palette.js';
import { sprites } from '../gfx/SpriteFactory.js';
import { drawMelee } from '../gfx/PropArt.js';
import { PixelFont } from './PixelFont.js';
import { drawPowerIcon, POWER_COLORS } from '../world/PowerUps.js';
import { t } from '../core/i18n.js';

const TRAIL_DELAY = 0.45;   // hasardan sonra beyaz izin beklemesi (sn)
const TRAIL_SPEED = 0.7;    // maks. canın saniyedeki oranı
const BAR_BASE_W = 64;      // 100 canlık bar genişliği

function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  draw((x, y, ww, hh, col) => {
    g.fillStyle = col;
    g.fillRect(x, y, ww, hh);
  });
  return c;
}

let PORTRAITS = null;

function buildPortraits() {
  const rookFace = (hurt) => makeCanvas(16, 16, (px) => {
    px(0, 0, 16, 16, hurt ? '#5a1a24' : '#2e2446');
    px(0, 12, 16, 4, hurt ? '#43121a' : '#241c38');
    px(3, 1, 10, 4, PAL.hair);
    px(2, 3, 2, 4, PAL.hair);
    px(4, 4, 8, 9, PAL.skin);
    px(11, 5, 1, 7, PAL.skinShade);
    px(4, 12, 7, 1, PAL.skinShade);
    px(3, 3, 10, 2, PAL.bandana);
    px(3, 4, 10, 1, PAL.bandanaShade);
    px(13, 4, 2, 1, PAL.bandana);
    px(14, 5, 2, 1, PAL.bandanaShade);
    if (hurt) {
      px(5, 7, 2, 1, PAL.eye);
      px(9, 7, 2, 1, PAL.eye);
      px(6, 10, 4, 1, PAL.skinDark);
    } else {
      px(5, 6, 2, 1, PAL.hair);
      px(9, 6, 2, 1, PAL.hair);
      px(6, 7, 1, 2, PAL.eye);
      px(9, 7, 1, 2, PAL.eye);
      px(7, 10, 3, 1, PAL.skinDark);
    }
    px(4, 13, 8, 3, PAL.shirt);
    px(7, 13, 2, 2, PAL.shirtShade);
  });

  const kiraFace = (hurt) => makeCanvas(16, 16, (px) => {
    px(0, 0, 16, 16, hurt ? '#521836' : '#221638');
    px(0, 12, 16, 4, '#180e28');
    px(2, 1, 11, 4, PAL.kiraHair);
    px(2, 4, 2, 5, PAL.kiraHairShade);
    px(12, 2, 3, 2, PAL.kiraHairShade);
    px(4, 4, 8, 8, PAL.skin);
    px(4, 9, 8, 4, PAL.kiraSuit);
    px(4, 9, 8, 1, PAL.kiraScarf);
    if (hurt) {
      px(5, 7, 2, 1, PAL.kiraEye);
      px(9, 7, 2, 1, PAL.kiraEye);
    } else {
      px(5, 6, 2, 2, PAL.kiraEye);
      px(9, 6, 2, 2, PAL.kiraEye);
      px(6, 6, 1, 1, PAL.white);
      px(10, 6, 1, 1, PAL.white);
    }
    px(3, 13, 10, 3, PAL.kiraSuitLight);
    px(5, 13, 6, 1, PAL.kiraTrim);
  });

  const titanFace = (hurt) => makeCanvas(16, 16, (px) => {
    px(0, 0, 16, 16, hurt ? '#582018' : '#2c2224');
    px(0, 12, 16, 4, '#1e1618');
    px(3, 2, 10, 10, PAL.titanSteel);
    px(3, 2, 10, 2, PAL.titanSteelLight);
    px(6, 1, 4, 2, PAL.titanOrange);
    px(4, 5, 8, 3, PAL.titanSteelDeep);
    px(5, 6, 6, 1, hurt ? '#ff4d4d' : PAL.titanVisor);
    px(9, 6, 2, 1, PAL.white);
    px(4, 9, 8, 3, PAL.titanSteelDark);
    px(2, 12, 12, 4, PAL.titanOrange);
    px(2, 12, 12, 1, PAL.titanOrangeLight);
  });

  PORTRAITS = {
    rook: { normal: rookFace(false), hurt: rookFace(true) },
    kira: { normal: kiraFace(false), hurt: kiraFace(true) },
    titan: { normal: titanFace(false), hurt: titanFace(true) },
  };
}

function speaker(muted) {
  return makeCanvas(11, 9, (px) => {
    const c = PAL.white;
    px(0, 3, 2, 3, c);
    px(2, 2, 1, 5, c);
    px(3, 1, 1, 7, c);
    px(4, 0, 1, 9, c);
    if (muted) {
      const r = '#ff4d4d';
      for (let i = 0; i < 5; i++) {
        px(6 + i, 2 + i, 1, 1, r);
        px(10 - i, 2 + i, 1, 1, r);
      }
    } else {
      px(6, 3, 1, 3, c);
      px(8, 2, 1, 1, c);
      px(9, 3, 1, 3, c);
      px(8, 6, 1, 1, c);
    }
  });
}

let SPK_ON = null;
let SPK_OFF = null;

export class HUD {
  /** @param {import('../scenes/LevelScene.js').LevelScene} scene */
  constructor(scene) {
    this.scene = scene;
    if (!PORTRAITS) buildPortraits();
    if (!SPK_ON) {
      SPK_ON = speaker(false);
      SPK_OFF = speaker(true);
    }
    const p = scene.player;
    this.displayHp = p.hp;
    this.trailDelay = 0;
    this.healFlash = 0;
    this.lastHp = p.hp;
    this.hurtT = 0;
    this.t = 0;
    // Kombo görselleri
    this.comboShown = 0;       // son gösterilen kombo sayısı
    this.comboFade = 0;        // kombo bitince sönme süresi
    this.comboFadeCount = 0;
    this.comboPop = 0;
    // Skor sayacı akışı
    this.displayScore = scene.score;
    this.bossShake = 0;
    this._lastBossHp = null;
    this.meleeShown = null;    // son çizilen yakın dövüş silahı bilgisi { id, label, dur, max, ratio }
  }

  update(dt) {
    const p = this.scene.player;
    this.t += dt;
    // Can izi: hasarda beyaz iz bir süre durur, sonra akarak azalır
    if (p.hp < this.lastHp) {
      this.trailDelay = TRAIL_DELAY;
      this.hurtT = 0.5;
    } else if (p.hp > this.lastHp) {
      this.healFlash = 0.5;
    }
    this.lastHp = p.hp;
    if (this.displayHp < p.hp) this.displayHp = p.hp;
    if (this.trailDelay > 0) this.trailDelay -= dt;
    else if (this.displayHp > p.hp) this.displayHp = Math.max(p.hp, this.displayHp - p.maxHp * TRAIL_SPEED * dt);
    this.healFlash = Math.max(0, this.healFlash - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);

    // Kombo
    const c = this.scene.combo;
    if (c.count > this.comboShown) this.comboPop = 1;
    if (c.count === 0 && this.comboShown >= 2) {
      this.comboFade = 0.6;
      this.comboFadeCount = this.comboShown;
    }
    this.comboShown = c.count;
    this.comboPop = Math.max(0, this.comboPop - dt * 5);
    this.comboFade = Math.max(0, this.comboFade - dt);

    // Skor akarak artar
    const target = this.scene.score;
    if (this.displayScore < target) {
      this.displayScore = Math.min(target, this.displayScore + Math.max(1, Math.ceil((target - this.displayScore) * dt * 8)));
    } else {
      this.displayScore = target;
    }

    // Boss vuruş titremesi
    const boss = this.scene._boss();
    if (boss) {
      if (this._lastBossHp !== null && boss.hp < this._lastBossHp) this.bossShake = 0.18;
      this._lastBossHp = boss.hp;
    }
    this.bossShake = Math.max(0, this.bossShake - dt);
  }

  render(r) {
    this._topLeft(r);
    this._topRight(r);
    this._combo(r);
    this._bossBar(r);
    this._features(r);
    this._nightmareTag(r);
  }

  /** Özellik 10: Kâbus koşusunda sağ altta kırmızı "KABUS" etiketi (yanıp sönen). */
  _nightmareTag(r) {
    if (!this.scene.nightmare) return;
    const pulse = Math.floor(this.scene.game.time * 2) % 2 === 0;
    const txt = t('KABUS');
    const w = PixelFont.measure(txt).w;
    const x = r.width - 5;
    const y = r.height - 11;
    r.rect(x - w - 4, y - 3, w + 6, 11, PAL.nightmareCardDark);
    r.rect(x - w - 4, y - 3, w + 6, 1, PAL.nightmareRed);
    PixelFont.draw(r, txt, x, y, pulse ? PAL.nightmareRed : PAL.white, { align: 'right', shadow: PAL.outline });
  }

  /** F1: hedef sayacı (üst orta) + Piksel Kristali sayacı (sağ, skorun altı). */
  _features(r) {
    const f = this.scene.features;
    if (!f) return;
    const label = this.scene.level.objectiveLabel ? t(this.scene.level.objectiveLabel) : '';
    if (label && f.objectiveTotal > 0) {
      const done = f.objectivesDone;
      const text = done ? t('{x} TAMAM', { x: label }) : `${label} ${f.objectiveCount}/${f.objectiveTotal}`;
      const col = done ? PAL.grassLight : PAL.gold;
      PixelFont.draw(r, text, r.width / 2, 15, col, { align: 'center', shadow: PAL.outline });
    }
    // F4 (S5): geri sayım (üst orta, hedef sayacının altı)
    const tm = f.timer;
    if (tm) {
      const left = Math.max(0, tm.left);
      const mm = Math.floor(Math.ceil(left) / 60);
      const ss = String(Math.ceil(left) % 60).padStart(2, '0');
      const urgent = tm.running && left <= 10;
      const blinkOff = urgent && Math.floor(left * 4) % 2 === 0;
      const col = !tm.running ? PAL.grassLight : tm.paused ? PAL.iceLight : urgent ? (blinkOff ? PAL.white : PAL.timerRed) : left <= 30 ? PAL.yellow : PAL.white;
      PixelFont.draw(r, `${t(tm.label)} ${mm}:${ss}`, r.width / 2, 25, col, { align: 'center', shadow: PAL.outline, scale: urgent ? 1 : 1 });
    }
    if (f.crystalTotal > 0) {
      const x = r.width - 22;
      const y = 25;
      const txt = `${f.crystalCount}/${f.crystalTotal}`;
      PixelFont.draw(r, txt, x, y, f.crystalCount >= f.crystalTotal ? PAL.crystalLight : PAL.white, { align: 'right', shadow: PAL.outline });
      const ix = x - PixelFont.measure(txt).w - 7;
      r.rect(ix, y, 2, 1, PAL.crystalLight);
      r.rect(ix - 1, y + 1, 4, 2, PAL.crystal);
      r.rect(ix - 2, y + 3, 6, 1, PAL.crystal);
      r.rect(ix - 1, y + 4, 4, 2, PAL.crystalDark);
      r.rect(ix, y + 6, 2, 1, PAL.crystalDark);
    }
  }

  // ---------------- Sol üst ----------------

  _topLeft(r) {
    const p = this.scene.player;
    const flash = this.scene.hudFlash;

    // Portre çerçevesi (aktif karaktere göre)
    const shakeX = this.hurtT > 0 ? Math.round(Math.sin(this.t * 70) * 1.5) : 0;
    const pSet = PORTRAITS[p.characterId] || PORTRAITS.rook;
    r.rect(2 + shakeX, 2, 20, 20, PAL.outline);
    r.rect(3 + shakeX, 3, 18, 18, PAL.goldDark);
    r.ctx.drawImage(this.hurtT > 0 ? pSet.hurt : pSet.normal, 4 + shakeX, 4);
    r.rect(3 + shakeX, 3, 18, 1, PAL.gold);

    // Can barı (maks. can yükseltmesiyle uzar)
    const barW = Math.round(BAR_BASE_W * (p.maxHp / CONFIG.PLAYER.MAX_HP));
    const x = 25;
    const y = 4;
    r.rect(x - 1, y - 1, barW + 2, 9, PAL.outline);
    r.rect(x, y, barW, 7, PAL.stoneDeep);
    r.rect(x, y + 6, barW, 1, PAL.mortar);
    const trailW = Math.round((Math.max(0, this.displayHp) / p.maxHp) * barW);
    const curW = Math.round((Math.max(0, p.hp) / p.maxHp) * barW);
    r.rect(x, y, trailW, 6, this.trailDelay > 0 ? PAL.white : '#ff8a8a');
    const low = p.hp <= p.maxHp * 0.3;
    const blink = low && Math.floor(this.t * 5) % 2 === 0;
    const col = this.healFlash > 0 ? PAL.grassLight : low ? (blink ? '#ff4d4d' : PAL.bandana) : PAL.grass;
    r.rect(x, y, curW, 6, col);
    r.rect(x, y, curW, 1, low ? '#ff9a9a' : PAL.grassLight);
    // 20 canlık çentikler
    for (let hp = 20; hp < p.maxHp; hp += 20) {
      const cx = x + Math.round((hp / p.maxHp) * barW);
      r.rect(cx, y + 4, 1, 2, PAL.outline);
    }
    r.text(`${p.hp}/${p.maxHp}`, x + 1, y + 10, low ? '#ff9a9a' : PAL.white, { shadow: PAL.outline });

    // Aktif silah + cephane
    const wpn = p.weapons;
    const wx = 58; // "180/180" yazısının sağında
    const wy = 13;
    const iconKey = wpn.currentId === 'plasma' ? 'plasma_gun'
      : wpn.currentId === 'pistol' ? 'pistol'
      : wpn.currentId === 'shuriken' ? 'shuriken0' : 'knife';
    const icon = sprites.get(iconKey);
    r.rect(wx - 1, wy - 1, 14, 11, PAL.outline);
    r.rect(wx, wy, 12, 9, flash.ammo > 0 ? PAL.goldDark : '#2e2446');
    r.sprite(icon.img, wx + Math.round((12 - icon.w) / 2), wy + Math.round((9 - icon.h) / 2));
    const ammoCol = wpn.currentAmmo === 0 ? '#ff4d4d' : flash.ammo > 0 ? PAL.yellow : PAL.white;
    PixelFont.draw(r, `x${wpn.currentAmmo}`, wx + 16, wy + 1, ammoCol, { shadow: PAL.outline });
    r.text(wpn.current.label, wx + 16 + 26, wy + 3, PAL.stoneLight, { shadow: PAL.outline });

    this._rageBar(r, p);
    this._meleeSlot(r, p);
    this._powers(r, p);
  }

  /** Geçici güçler: portrenin altında ikon + kalan süre çubuğu (son 3 sn yanıp söner). */
  _powers(r, p) {
    const ids = CONFIG.POWERUPS.ORDER.filter((id) => p.hasPower && p.hasPower(id));
    this.powersShown = ids;
    if (!ids.length || !p.alive) return;
    let x = 3;
    const y = p.hasSkill('ultimate') ? 30 : 25;
    for (const id of ids) {
      const left = p.powers[id];
      const k = Math.max(0, Math.min(1, left / CONFIG.POWERUPS.TYPES[id].TIME));
      const blinkOff = left < 3 && Math.floor(this.t * 8) % 2 === 0;
      if (!blinkOff) drawPowerIcon(r, id, x, y, this.t);
      r.rect(x, y + 10, 9, 2, PAL.outline);
      r.rect(x, y + 10, Math.max(1, Math.round(9 * k)), 1, POWER_COLORS[id][1]);
      x += 12;
    }
  }

  /** Yakın dövüş silahı: küçük silah ikonu + dayanıklılık çubuğu (silah yoksa çizilmez). */
  _meleeSlot(r, p) {
    const m = p.melee;
    this.meleeShown = null;
    if (!m || !p.alive) return;
    const st = CONFIG.MELEE_WEAPONS.TYPES[m.id];
    const ratio = Math.max(0, Math.min(1, m.dur / m.max));
    this.meleeShown = { id: m.id, label: t(st.LABEL), dur: m.dur, max: m.max, ratio };
    const x = 104;
    const y = 22;
    const low = ratio <= 0.3;
    const blink = low && Math.floor(this.t * 6) % 2 === 0;
    r.rect(x - 1, y - 1, 15, 12, PAL.outline);
    r.rect(x, y, 13, 10, this.scene.hudFlash.ammo > 0 ? PAL.goldDark : '#2e2446');
    drawMelee(r, m.id, x + 2, y + 8, -0.62, 1, Math.min(13, st.LEN * 0.5 + 4));
    const bx = x + 17;
    const bw = 30;
    r.rect(bx - 1, y + 1, bw + 2, 7, PAL.outline);
    r.rect(bx, y + 2, bw, 5, PAL.stoneDeep);
    const col = low ? (blink ? PAL.white : '#ff4d4d') : ratio <= 0.55 ? PAL.yellow : PAL.grass;
    r.rect(bx, y + 2, Math.max(1, Math.round(bw * ratio)), 5, col);
    r.rect(bx, y + 2, Math.max(1, Math.round(bw * ratio)), 1, low ? '#ff9a9a' : PAL.grassLight);
    for (let i = 1; i < m.max && m.max <= 20; i++) r.rect(bx + Math.round((bw * i) / m.max), y + 5, 1, 2, PAL.outline);
    r.text(`${st.LABEL} ${m.dur}`, bx, y + 10, PAL.stoneLight, { shadow: PAL.outline });
  }

  /** Yetenek Ağacı: ULTI açıksa portrenin altında Öfke barı (dolunca yanıp söner). */
  _rageBar(r, p) {
    if (!p.hasSkill('ultimate')) return;
    const x = 3;
    const y = 24;
    const w = 52;
    const k = Math.max(0, Math.min(1, p.rage / CONFIG.SKILLS.RAGE_MAX));
    const full = k >= 1;
    const blink = Math.floor(this.t * 6) % 2 === 0;
    r.rect(x - 1, y - 1, w + 2, 5, PAL.outline);
    r.rect(x, y, w, 3, PAL.stoneDeep);
    const col = p.ultiActive ? PAL.white : full ? (blink ? PAL.gold : '#ff6b2b') : '#c85aff';
    r.rect(x, y, Math.round(w * k), 3, col);
    if (k > 0) r.rect(x, y, Math.round(w * k), 1, full ? PAL.white : '#e6a8ff');
    if (full && !p.ultiActive) {
      r.text(t('E: ULTI!'), x + w + 4, y - 1, blink ? PAL.gold : PAL.white, { shadow: PAL.outline });
    } else {
      r.text(t('OFKE'), x + w + 4, y - 1, PAL.stoneLight, { shadow: PAL.outline });
    }
  }

  // ---------------- Sağ üst ----------------

  _topRight(r) {
    const W = r.width;
    const flash = this.scene.hudFlash;
    // Ses durumu ikonu
    const muted = this.scene.game.settings.muted;
    r.ctx.drawImage(muted ? SPK_OFF : SPK_ON, W - 14, 4);
    r.text('M', W - 12, 15, muted ? '#ff4d4d' : PAL.stone, { shadow: PAL.outline });

    // Altın
    const gold = this.scene.player.gold;
    const coin = sprites.get(`coin${Math.floor(this.t * 6) % 4}`);
    const gx = W - 22;
    PixelFont.draw(r, `${gold}`, gx, 4, flash.gold > 0 ? PAL.white : PAL.gold, { align: 'right', shadow: PAL.outline });
    const gw = PixelFont.measure(`${gold}`).w;
    r.sprite(coin.img, gx - gw - 11, 3);

    // Skor
    const s = String(Math.floor(this.displayScore)).padStart(7, '0');
    PixelFont.draw(r, s, gx, 14, PAL.white, { align: 'right', shadow: PAL.outline });
    r.text(t('SKOR'), gx - PixelFont.measure(s).w - 4, 16, PAL.stoneLight, { align: 'right', shadow: PAL.outline });
  }

  // ---------------- Kombo ----------------

  _comboColor(count) {
    if (count >= 30) return Math.floor(this.t * 10) % 2 ? '#ff4d4d' : PAL.gold;
    if (count >= 20) return '#ff6b2b';
    if (count >= 10) return PAL.yellow;
    if (count >= 5) return PAL.gold;
    return PAL.white;
  }

  _combo(r) {
    const c = this.scene.combo;
    const x = 4;
    const y = this.scene.player.hasSkill('ultimate') ? 36 : 30; // Öfke barı varsa altına kayar
    if (c.count >= 2) {
      const scale = this.comboPop > 0.55 ? 3 : 2;
      const lift = Math.round(this.comboPop * 2);
      const col = this._comboColor(c.count);
      const num = `x${c.count}`;
      PixelFont.draw(r, num, x, y - lift, col, { outline: PAL.outline, scale });
      const nw = PixelFont.measure(num, scale).w;
      PixelFont.draw(r, t('COMBO!'), x + nw + 4, y + 7 * scale - 7 - lift, PAL.white, { outline: PAL.outline });
      if (c.multiplier > 1) r.text(t('HASAR X{n}', { n: c.multiplier.toFixed(1) }), x + nw + 4, y + 7 * scale - 14 - lift, PAL.gold, { shadow: PAL.outline });
      // Kombo süre çubuğu
      const bw = 56;
      const by = y + 7 * scale + 3;
      r.rect(x - 1, by - 1, bw + 2, 4, PAL.outline);
      r.rect(x, by, bw, 2, PAL.stoneDeep);
      const k = c.timeRatio;
      r.rect(x, by, Math.round(bw * k), 2, k < 0.3 ? '#ff4d4d' : col);
    } else if (this.comboFade > 0) {
      // Kombo bitti: büyüyüp sönerek kaybolur
      const k = this.comboFade / 0.6;
      r.setAlpha(k);
      PixelFont.draw(r, `x${this.comboFadeCount}`, x, y, PAL.stone, { outline: PAL.outline, scale: 2 });
      r.setAlpha(1);
    }
  }

  // ---------------- Boss can barı ----------------

  _bossBar(r) {
    const sc = this.scene;
    const boss = sc._boss() || sc._lastBoss;
    if (boss) sc._lastBoss = boss;
    if (!boss || sc.bossBarAlpha <= 0) return;
    const phase2 = boss.phase >= 2;
    const phase3 = boss.phase >= 3;
    const w = 220;
    // Faz 2+'da sürekli hafif titreme, vuruşta güçlü titreme
    const jitter = (this.bossShake > 0 ? 2 : 0) + (phase2 ? 1 : 0);
    const jx = jitter ? Math.round((Math.random() * 2 - 1) * jitter) : 0;
    const jy = jitter ? Math.round((Math.random() * 2 - 1) * Math.min(1, jitter)) : 0;
    const slide = Math.round((1 - sc.bossBarAlpha) * 24);
    const x = Math.round(r.width / 2 - w / 2) + jx;
    const y = r.height - 14 + slide + jy;
    r.setAlpha(sc.bossBarAlpha);
    r.rect(x - 4, y - 14, w + 8, 22, 'rgba(20,12,28,0.8)');
    r.rect(x - 4, y - 14, w + 8, 1, phase2 ? '#c02828' : PAL.goldDark);
    PixelFont.draw(r, boss.name, x, y - 11, phase2 ? '#ff4d4d' : PAL.white, { shadow: PAL.outline });
    if (phase2) {
      const blink = Math.floor(sc.game.time * (phase3 ? 7 : 4)) % 2 === 0;
      const hot = phase3 ? '#ff7aff' : '#ff4d4d';
      PixelFont.draw(r, t('FAZ {n}', { n: boss.phase }), x + w, y - 11, blink ? hot : PAL.yellow, { align: 'right', shadow: PAL.outline });
    } else {
      PixelFont.draw(r, t('FAZ 1'), x + w, y - 11, PAL.stoneLight, { align: 'right', shadow: PAL.outline });
    }
    r.rect(x - 1, y - 1, w + 2, 7, PAL.outline);
    r.rect(x, y, w, 5, PAL.stoneDeep);
    const lag = Math.round((Math.max(0, boss.displayHp) / boss.maxHp) * w);
    const cur = Math.round((Math.max(0, boss.hp) / boss.maxHp) * w);
    r.rect(x, y, lag, 5, PAL.white);
    const pulse = phase2 && Math.floor(sc.game.time * 8) % 2 === 0;
    let fill = PAL.yellow;
    let hi = '#fff2b0';
    if (boss.barColors && boss.barColors[boss.phase]) {
      const bc = boss.barColors[boss.phase];
      fill = pulse ? bc[2] || bc[0] : bc[0];
      hi = bc[1];
    } else if (phase3) {
      fill = pulse ? '#e040e0' : '#a020a8';
      hi = '#ffc0ff';
    } else if (phase2) {
      fill = pulse ? '#e02f2f' : '#a81e1e';
      hi = '#ff8a8a';
    }
    r.rect(x, y, cur, 5, fill);
    r.rect(x, y, cur, 1, hi);
    // Faz eşiği çentikleri: varsayılan %50; Siber İmparator %66 ve %33 (boss.phaseMarks)
    const marks = boss.phaseMarks || [0.5];
    for (const m of marks) {
      const mx = x + Math.round(w * m);
      r.rect(mx, y - 2, 1, 9, PAL.outline);
      r.rect(mx + 1, y - 2, 1, 2, PAL.gold);
      r.rect(mx + 1, y + 5, 1, 2, PAL.gold);
    }
    r.setAlpha(1);
  }
}
