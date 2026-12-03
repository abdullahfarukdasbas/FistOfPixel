// Kontroller ekranı (FAZ 5): klavye ve gamepad için tüm hareket / dövüş / dükkan tuşları.
// Ana menüden veya duraklatma menüsünden açılır; Esc / Backspace / J / Enter (gamepad B / A) ile kapanır.

import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';
import { PixelFont } from './PixelFont.js';

// [eylem, klavye, gamepad] — null satır = bölüm başlığı
const ROWS = [
  ['HAREKET', null, null],
  ['SAGA / SOLA KOS', 'A / D  VEYA  <- ->', 'SOL CUBUK / D-PAD'],
  ['ZIPLA (HAVADA: CIFT ZIPLA)', 'SPACE  (ALT: Z)', 'A'],
  ['PLATFORMDAN IN', 'S + SPACE', 'ASAGI + A'],
  ['YUKARI BAK', 'W / YUKARI OK', 'YUKARI'],
  ['EGIL (TUNEL KIRISI)', 'S / ASAGI OK', 'ASAGI'],
  ['DOVUS', null, null],
  ['YUMRUK KOMBOSU (J-J-J)', 'J  (ALT: X)', 'X'],
  ['APARKAT', 'W + J', 'YUKARI + X'],
  ['UCAN TEKME (HAVADA)', 'J', 'X'],
  ['YERE CAKILMA (HAVADA)', 'S + J', 'ASAGI + X'],
  ['HAVA ATILMASI (KIRA)', 'SHIFT / CIFT YON / 3. SPACE', 'LB / A (3.)'],
  ['HUCUM YUMRUGU (YETENEK)', 'YERDE SHIFT', 'LB'],
  ['SUPURME / KOMBO FINALI', 'S + J  -  J-J-J-J', 'ASAGI + X  -  X x4'],
  ['ULTI (OFKE BARI DOLU)', 'E / I', 'RB'],
  ['SILAH AT', 'K  (ALT: C)', 'B'],
  ['SILAH DEGISTIR', 'L  (ALT: V)', 'Y'],
  ['DUNYA / DUKKAN', null, null],
  ['DUKKAN / KAPI', 'W / YUKARI OK', 'YUKARI'],
  ['DUKKANDA SEC / SATIN AL', 'W/S  -  J/SPACE/ENTER', 'D-PAD  -  A'],
  ['DUKKANDAN CIK', 'ESC / K', 'B'],
  ['SISTEM', null, null],
  ['DURAKLAT', 'ESC / P', 'START'],
  ['SES AC / KAPA - CRT - DEBUG', 'M  -  F4  -  F3', '-'],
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
    PixelFont.draw(r, 'KONTROLLER', W / 2, 10, PAL.gold, { align: 'center', outline: PAL.outline });

    const cA = x + 6;
    const cK = x + 150;
    const cG = x + 268;
    let y = 22;
    r.text('EYLEM', cA, y, PAL.stone);
    r.text('KLAVYE', cK, y, PAL.stone);
    r.text('GAMEPAD', cG, y, PAL.stone);
    r.rect(x + 4, y + 6, w - 8, 1, PAL.woodDark);
    y += 9;
    for (const [label, key, pad] of ROWS) {
      if (key === null) {
        r.text(label, cA, y + 1, PAL.gold, { shadow: PAL.outline });
        y += 8;
        continue;
      }
      r.text(label, cA + 4, y, PAL.white);
      r.text(key, cK, y, PAL.yellow);
      r.text(pad, cG, y, '#2ce8f5');
      y += 6;
    }
    r.text('W / YUKARI OK ASLA ZIPLATMAZ: ZIPLAMA YALNIZCA SPACE (Z / GAMEPAD A)', W / 2, r.height - 22, PAL.stoneLight, { align: 'center' });
    if (Math.floor(this.t * 2.5) % 2 === 0) {
      r.text('ESC / ENTER: GERI', W / 2, r.height - 14, PAL.white, { align: 'center', shadow: PAL.outline });
    }
  }
}
