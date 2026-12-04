// Kontroller ekranı (FAZ 5): klavye ve gamepad için tüm hareket / dövüş / dükkan tuşları.
// Ana menüden veya duraklatma menüsünden açılır; Esc / Backspace / J / Enter (gamepad B / A) ile kapanır.

import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';
import { PixelFont } from './PixelFont.js';
import { t } from '../core/i18n.js';

// [eylem, klavye, gamepad, dokunmatik] — null satır = bölüm başlığı. Dokunmatik cihazda gamepad sütunu yerine dokunmatik tuş adları.
const ROWS = [
  ['HAREKET', null, null],
  ['SAGA / SOLA KOS', 'A / D  VEYA  <- ->', 'SOL CUBUK / D-PAD', 'CUBUK SAG / SOL'],
  ['ZIPLA (HAVADA: CIFT ZIPLA)', 'SPACE  (ALT: Z)', 'A', 'ZIPLA'],
  ['PLATFORMDAN IN', 'S + SPACE', 'ASAGI + A', 'CUBUK ASAGI + ZIPLA'],
  ['YUKARI BAK', 'W / YUKARI OK', 'YUKARI', 'CUBUK YUKARI'],
  ['EGIL', 'S / ASAGI OK', 'ASAGI', 'CUBUK ASAGI'],
  ['DOVUS', null, null],
  ['YUMRUK KOMBOSU (J-J-J)', 'J  (ALT: X)', 'X', 'VUR'],
  ['APARKAT', 'W + J', 'YUKARI + X', 'CUBUK YUKARI + VUR'],
  ['UCAN TEKME (HAVADA)', 'J', 'X', 'VUR'],
  ['YERE CAKILMA (HAVADA)', 'S + J', 'ASAGI + X', 'CUBUK ASAGI + VUR'],
  ['HAVA ATILMASI (KIRA)', 'SHIFT / CIFT YON / 3. SPACE', 'LB / A (3.)', 'ATIL / ZIPLA (3.)'],
  ['HUCUM YUMRUGU (YETENEK)', 'YERDE SHIFT', 'LB', 'ATIL'],
  ['SUPURME / KOMBO FINALI', 'S + J  -  J-J-J-J', 'ASAGI + X  -  X x4', 'ASAGI + VUR  -  VUR x4'],
  ['ULTI (OFKE BARI DOLU)', 'E / I', 'RB', 'ULTI'],
  ['SILAH AT', 'K  (ALT: C)', 'B', 'ATES'],
  ['SILAH DEGISTIR', 'L  (ALT: V)', 'Y', 'DEGIS'],
  ['DUNYA / DUKKAN', null, null],
  ['DUKKAN / KAPI', 'W / YUKARI OK', 'YUKARI', 'CUBUK YUKARI'],
  ['DUKKANDA SEC / SATIN AL', 'W/S  -  J/SPACE/ENTER', 'D-PAD  -  A', 'CUBUK  -  TAMAM'],
  ['DUKKANDAN CIK', 'ESC / K', 'B', 'GERI'],
  ['SISTEM', null, null],
  ['DURAKLAT', 'ESC / P', 'START', 'II'],
  ['SES AC / KAPA - CRT', 'M  -  F4', '-', '-'],
];

export class ControlsScreen extends Scene {
  constructor(game) {
    super(game);
    this.transparent = true;
    this.t = 0;
  }

  enter() {
    this.t = 0;
  }

  update(dt) {
    this.t += dt;
    if (this.t < 0.2) return;
    const input = this.game.input;
    if (input.pressed('back') || input.pressed('pause') || input.pressed('confirm') || input.pressed('shoot')) {
      bus.emit('ui:back', {});
      this.game.scenes.pop();
    }
  }

  render(r) {
    const k = Math.min(1, this.t * 6);
    r.fadeOverlay(0.85 * k, PAL.black);
    const W = r.width;
    const x = 10;
    const w = W - 20;
    r.rect(x - 2, 4, w + 4, r.height - 8, PAL.outline);
    r.rect(x - 1, 5, w + 2, r.height - 10, PAL.goldDark);
    r.rect(x, 6, w, r.height - 12, '#241830');
    PixelFont.draw(r, t('KONTROLLER'), W / 2, 10, PAL.gold, { align: 'center', outline: PAL.outline });

    const cA = x + 6;
    const cK = x + 150;
    const cG = x + 268;
    let y = 22;
    r.text(t('EYLEM'), cA, y, PAL.stone);
    r.text(t('KLAVYE'), cK, y, PAL.stone);
    const touch = this.game.input.lastDevice === 'touch';
    r.text(touch ? t('DOKUNMATIK') : t('GAMEPAD'), cG, y, PAL.stone);
    r.rect(x + 4, y + 6, w - 8, 1, PAL.woodDark);
    y += 9;
    for (const [label, key, pad, tch] of ROWS) {
      if (key === null) {
        r.text(t(label), cA, y + 1, PAL.gold, { shadow: PAL.outline });
        y += 8;
        continue;
      }
      r.text(t(label), cA + 4, y, PAL.white);
      r.text(t(key), cK, y, PAL.yellow);
      r.text(t(touch ? tch : pad), cG, y, '#2ce8f5');
      y += 6;
    }
    r.text(t('W / YUKARI OK ASLA ZIPLATMAZ: ZIPLAMA YALNIZCA SPACE (Z / GAMEPAD A)'), W / 2, r.height - 22, PAL.stoneLight, { align: 'center' });
    if (Math.floor(this.t * 2.5) % 2 === 0) {
      r.text(touch ? t('GERI / TAMAM: KAPAT') : t('ESC / ENTER: GERI'), W / 2, r.height - 14, PAL.white, { align: 'center', shadow: PAL.outline });
    }
  }
}
