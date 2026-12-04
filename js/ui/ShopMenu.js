// 16-bit retro dükkan menüsü (sahne yığınında oyunun üstüne biner; oyun duraklar).
//
// Kontroller:
//   ↑/↓ veya W/S (gamepad D-pad / sol çubuk) : seçim (basılı tutunca tekrarlar)
//   J / Space / Enter (gamepad A)            : satın al
//   Esc / K / Backspace (gamepad B)          : çıkış
//
// Ürünler (Paket C: yükseltmeler 8 seviye, 4. menzilli silah Plazma Topu eklendi):
//   Kalıcı yükseltmeler (kademeli artan fiyat + 8'li seviye çubuğu):
//     MAKS. CAN (+20 HP) · YUMRUK GUCU (+%20) · SILAH GUCU (+%25) · KRITIK VURUS SANSI (+%8)
//   Sarf ürünleri: TAVUK (canı yeniler) · bıçak / shuriken / mermi / plazma paketleri

import { CONFIG } from '../config.js';
import { Scene } from '../core/SceneManager.js';
import { bus } from '../core/EventBus.js';
import { PAL } from '../gfx/Palette.js';
import { sprites } from '../gfx/SpriteFactory.js';
import { WEAPON_DEFS } from '../combat/Weapons.js';
import { t } from '../core/i18n.js';

const SH = CONFIG.SHOP;
const P = CONFIG.PLAYER;

const ROW_H = 12;
const PANEL = { x: 24, y: 8, w: 336, h: 200 };
const LIST_Y = 52;

const GREETINGS = ['HOS GELDIN YOLCU!', 'EN IYI MALLAR BURADA!', 'ALTININ VARSA DERDIN YOK.', 'BIR SEY LAZIM MI?'];
const THANKS = ['TESEKKURLER!', 'IYI SECIM!', 'GULE GULE KULLAN!', 'HARIKA ALISVERIS!'];
const DENY = ['PARAN YETMIYOR!', 'BIRAZ DAHA ALTIN TOPLA.', 'VERESIYE YOK!'];

/** Menü satırları — her biri durumunu oyuncudan okur. */
function buildItems(player) {
  const up = (id, label, desc, icon, per) => ({
    kind: 'upgrade',
    id,
    label,
    icon,
    desc,
    per,
    max: () => SH.UPGRADES[id].length,
    level: () => player.upgrades[id],
    price: () => SH.UPGRADES[id][player.upgrades[id]] ?? null,
    blocked: () => (player.upgrades[id] >= SH.UPGRADES[id].length ? t('MAKS') : null),
    buy: () => player.applyUpgrade(id),
  });
  const ammo = (id, icon) => {
    const def = WEAPON_DEFS[id];
    const a = SH.AMMO[id];
    return {
      kind: 'ammo',
      id,
      label: t('{x} PAKETI', { x: t(def.label) }),
      icon,
      desc: t('+{n} {x} (EN FAZLA {m})', { n: a.amount, x: t(def.label), m: def.maxAmmo }),
      price: () => a.price,
      info: () => `${player.weapons.ammo[id]}/${def.maxAmmo}`,
      blocked: () => (player.weapons.ammo[id] >= def.maxAmmo ? t('DOLU') : null),
      buy: () => player.weapons.add(id, a.amount),
    };
  };
  return [
    up('hp', t('MAKS. CAN'), t('+{n} MAKSIMUM CAN VE CANI DOLDURUR', { n: P.UPGRADE_HP }), 'icon_heart',
      (l) => t('{n} HP', { n: Math.round((P.MAX_HP + P.UPGRADE_HP * l) * (player.charDef ? player.charDef.hpMult : 1)) })),
    up('melee', t('YUMRUK GUCU'), t('YUMRUK, TEKME VE KOMBO HASARI +%{n}', { n: Math.round(P.UPGRADE_MELEE * 100) }), 'icon_fist', (l) => `+%${Math.round(P.UPGRADE_MELEE * 100 * l)}`),
    up('ranged', t('SILAH GUCU'), t('TUM MENZILLI SILAH HASARI +%{n}', { n: Math.round(P.UPGRADE_RANGED * 100) }), 'icon_gun', (l) => `+%${Math.round(P.UPGRADE_RANGED * 100 * l)}`),
    up('crit', t('KRITIK VURUS SANSI'), t('YAKIN DOVUSTE +%{n} KRITIK SANS (1.5X HASAR)', { n: Math.round(P.UPGRADE_CRIT * 100) }), 'icon_crit',
      (l) => `%${Math.round((CONFIG.COMBAT.CRIT_CHANCE + (player.charDef ? player.charDef.critBonus : 0) + P.UPGRADE_CRIT * l) * 100)}`),
    {
      kind: 'heal',
      id: 'chicken',
      label: t('KIZARMIS TAVUK'),
      icon: 'chicken',
      desc: t('CANI ANINDA TAMAMEN YENILER'),
      price: () => SH.HEAL_PRICE,
      info: () => `${player.hp}/${player.maxHp}`,
      blocked: () => (player.hp >= player.maxHp ? t('CAN DOLU') : null),
      buy: () => player.healFull(),
    },
    ammo('knife', 'knife'),
    ammo('shuriken', 'shuriken0'),
    ammo('pistol', 'ammo_box'),
    ammo('plasma', 'plasma_cell'),
    { kind: 'exit', id: 'exit', label: t('CIKIS'), icon: null, desc: '', price: () => null, blocked: () => null },
  ];
}

export class ShopMenu extends Scene {
  constructor(game) {
    super(game);
    this.transparent = true;
    this.t = 0;
    this.index = 0;
  }

  /**
   * @param {object} params
   * @param {import('../entities/Player.js').Player} params.player
   * @param {'shop'|'transition'} [params.mode]  transition: bölüm geçişindeki dükkan
   * @param {string} [params.subtitle]
   * @param {() => void} [params.onClose]
   */
  enter(params = {}) {
    this.player = params.player;
    this.mode = params.mode || 'shop';
    this.subtitle = params.subtitle || (this.mode === 'transition' ? t('YOLA CIKMADAN ONCE...') : '');
    this.onClose = params.onClose || null;
    this.items = buildItems(this.player);
    // Özellik 6: Hasan indirimi (kayıttan; oran 0 / 0.20 / 0.25)
    const sv = this.game.save;
    this.discount = sv && sv.shopDiscount ? sv.shopDiscount() : 0;
    if (this.mode === 'transition') this.items[this.items.length - 1].label = t('DEVAM ET');
    this.displayGold = this.player.gold;
    this.line = t(GREETINGS[Math.floor(Math.random() * GREETINGS.length)]);
    this.lineTimer = 0;
    this.denyTimer = 0;
    this.denyRow = -1;
    this.buyTimer = 0;
    this.buyRow = -1;
    this.panelShake = 0;
    this.floaters = [];
    this.sparks = [];
    this.repeat = 0;
    this.closing = false;
    this.openT = 0;
    this.purchases = 0;
    bus.emit('shop:open', { mode: this.mode });
  }

  _move(d) {
    this.index = (this.index + d + this.items.length) % this.items.length;
    bus.emit('ui:move', {});
  }

  _close() {
    if (this.closing) return;
    this.closing = true;
    bus.emit('shop:close', { purchases: this.purchases });
    this.game.scenes.pop();
    if (this.onClose) this.onClose();
  }

  _say(list) {
    this.line = t(list[Math.floor(Math.random() * list.length)]);
    this.lineTimer = 1.6;
  }

  _rowY(i) {
    return LIST_Y + i * ROW_H;
  }

  /** İndirimli fiyat (en az 1); satılamayan ürün için null. */
  priceOf(item) {
    const base = item.price();
    if (base === null || !this.discount) return base;
    return Math.max(1, Math.round(base * (1 - this.discount)));
  }

  _tryBuy() {
    const item = this.items[this.index];
    if (item.kind === 'exit') {
      this._close();
      return;
    }
    const price = this.priceOf(item);
    const blocked = item.blocked();
    if (blocked || price === null) {
      this._deny(blocked === t('MAKS') ? t('EN YUKSEK SEVIYE!') : blocked === t('CAN DOLU') ? t('CANIN ZATEN DOLU.') : t('CANTAN DOLU!'));
      return;
    }
    if (this.player.gold < price) {
      this._deny(null);
      return;
    }
    this.player.gold -= price;
    item.buy();
    this.purchases++;
    this.buyTimer = 0.45;
    this.buyRow = this.index;
    const y = this._rowY(this.index);
    this.floaters.push({ text: `-${price}`, x: PANEL.x + PANEL.w - 30, y: 24, t: 0.9, color: PAL.bandana });
    this.floaters.push({ text: t('ALINDI!'), x: PANEL.x + 120, y: y - 2, t: 0.7, color: PAL.grassLight });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const s = 40 + Math.random() * 50;
      this.sparks.push({
        x: PANEL.x + 16,
        y: y + 5,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 20,
        t: 0.5 + Math.random() * 0.2,
        color: i % 3 === 0 ? PAL.white : i % 3 === 1 ? PAL.gold : PAL.yellow,
      });
    }
    this._say(THANKS);
    bus.emit('shop:buy', { id: item.id, kind: item.kind, price, gold: this.player.gold });
  }

  _deny(reason) {
    this.denyTimer = 0.5;
    this.denyRow = this.index;
    this.panelShake = 0.18;
    if (reason) {
      this.line = reason;
      this.lineTimer = 1.4;
    } else {
      this._say(DENY);
    }
    bus.emit('shop:deny', { id: this.items[this.index].id });
  }

  update(dt) {
    const input = this.game.input;
    this.t += dt;
    this.openT = Math.min(1, this.openT + dt * 6);
    this.lineTimer = Math.max(0, this.lineTimer - dt);
    this.denyTimer = Math.max(0, this.denyTimer - dt);
    this.buyTimer = Math.max(0, this.buyTimer - dt);
    this.panelShake = Math.max(0, this.panelShake - dt);
    if (this.displayGold !== this.player.gold) {
      const diff = this.player.gold - this.displayGold;
      const step = Math.max(1, Math.ceil(Math.abs(diff) * dt * 6));
      this.displayGold += Math.sign(diff) * Math.min(Math.abs(diff), step);
    }
    for (const f of this.floaters) {
      f.t -= dt;
      f.y -= 14 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.t > 0);
    for (const s of this.sparks) {
      s.t -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 160 * dt;
    }
    this.sparks = this.sparks.filter((s) => s.t > 0);

    if (this.closing || this.openT < 1) return;

    if (input.pressed('back') || input.pressed('pause') || input.pressed('shoot')) {
      this._close();
      return;
    }
    if (input.pressed('down')) {
      this._move(1);
      this.repeat = 0.32;
    } else if (input.pressed('up')) {
      this._move(-1);
      this.repeat = 0.32;
    } else if (input.down('down') || input.down('up')) {
      this.repeat -= dt;
      if (this.repeat <= 0) {
        this._move(input.down('down') ? 1 : -1);
        this.repeat = 0.09;
      }
    }
    if (input.pressed('confirm') || input.pressed('attack')) this._tryBuy();
  }

  _frame(r, x, y, w, h) {
    r.rect(x - 2, y - 2, w + 4, h + 4, PAL.outline);
    r.rect(x - 1, y - 1, w + 2, h + 2, PAL.goldDark);
    r.rect(x, y, w, h, PAL.woodDeep);
    r.rect(x + 1, y + 1, w - 2, h - 2, '#241830');
    r.rect(x + 1, y + 1, w - 2, 1, PAL.gold);
    r.rect(x + 1, y + h - 2, w - 2, 1, PAL.woodDark);
    for (const [cx, cy] of [[x, y], [x + w - 3, y], [x, y + h - 3], [x + w - 3, y + h - 3]]) {
      r.rect(cx, cy, 3, 3, PAL.gold);
      r.pixel(cx + 1, cy + 1, PAL.white);
    }
  }

  render(r) {
    const k = this.openT;
    r.fadeOverlay(0.6 * k, PAL.black);
    const shake = this.panelShake > 0 ? Math.round(Math.sin(this.t * 90) * 3) : 0;
    const slide = Math.round((1 - k) * 20);
    const px = PANEL.x + shake;
    const py = PANEL.y + slide;
    r.setAlpha(k);
    this._frame(r, px, py, PANEL.w, PANEL.h);

    // Başlık şeridi
    r.rect(px + 4, py + 4, PANEL.w - 8, 15, PAL.awning);
    for (let i = 0; i < PANEL.w - 8; i += 16) r.rect(px + 4 + i, py + 4, 8, 15, PAL.bandanaShade);
    r.rect(px + 4, py + 18, PANEL.w - 8, 1, PAL.outline);
    r.text(t('DUKKAN'), px + PANEL.w / 2, py + 6, PAL.white, { align: 'center', shadow: PAL.outline, scale: 2 });

    // Altın sayacı (sağ üst)
    const goldFlash = this.denyTimer > 0 && Math.floor(this.denyTimer * 16) % 2 === 0;
    const coin = sprites.get(`coin${Math.floor(this.t * 8) % 4}`);
    r.rect(px + PANEL.w - 70, py + 21, 64, 12, PAL.outline);
    r.sprite(coin.img, px + PANEL.w - 67, py + 23);
    r.text(`${Math.round(this.displayGold)}`, px + PANEL.w - 10, py + 25, goldFlash ? '#ff4d4d' : PAL.gold, { align: 'right', shadow: PAL.outline });

    // Satıcı + konuşma balonu
    const mf = this.lineTimer > 0 ? 2 : Math.floor(this.t * 1.5) % 2;
    const m = sprites.get(`merchant${mf}`);
    r.sprite(m.img, px + 8, py + 20);
    r.rect(px + 32, py + 23, 204, 11, PAL.white);
    r.rect(px + 30, py + 27, 2, 3, PAL.white);
    r.rect(px + 32, py + 33, 204, 1, PAL.shirtShade);
    r.text(this.line, px + 36, py + 26, PAL.ink);
    if (this.subtitle) r.text(this.subtitle, px + 36, py + 36, PAL.stoneLight, { shadow: PAL.outline });

    // Sütun başlıkları
    const hy = py + LIST_Y - 8;
    r.text(t('URUN'), px + 30, hy, PAL.stone);
    r.text(t('SEVIYE / DURUM'), px + 152, hy, PAL.stone);
    if (this.discount) {
      r.text(t('HASAN INDIRIMI -%{n}', { n: Math.round(this.discount * 100) }), px + PANEL.w - 12, hy, PAL.gold, { align: 'right', shadow: PAL.outline });
    } else {
      r.text(t('FIYAT'), px + PANEL.w - 12, hy, PAL.stone, { align: 'right' });
    }
    r.rect(px + 6, hy + 6, PANEL.w - 12, 1, PAL.woodDark);

    this.items.forEach((item, i) => this._row(r, item, i, px, py));

    // Açıklama + kontroller
    const sel = this.items[this.index];
    const dy = py + PANEL.h - 22;
    r.rect(px + 6, dy - 3, PANEL.w - 12, 1, PAL.woodDark);
    let desc = sel.desc;
    if (sel.kind === 'upgrade') {
      const lv = sel.level();
      desc = lv >= sel.max() ? t('{x}: EN YUKSEK SEVIYE ({n})', { x: sel.label, n: sel.per(lv) }) : `${sel.desc}  (${sel.per(lv)} -> ${sel.per(lv + 1)})`;
    } else if (sel.kind === 'exit') {
      desc = this.mode === 'transition' ? t('SONRAKI BOLUME GEC') : t('DUKKANDAN CIK VE OYUNA DON');
    }
    r.text(desc, px + PANEL.w / 2, dy + 1, PAL.white, { align: 'center', shadow: PAL.outline });
    r.text(t('W/S: SEC   J/SPACE/ENTER: SATIN AL   ESC/K: CIK'), px + PANEL.w / 2, dy + 11, PAL.stoneLight, { align: 'center' });

    for (const s of this.sparks) {
      r.setAlpha(Math.min(1, s.t * 3) * k);
      r.rect(s.x + shake, s.y + py, 2, 2, s.color);
    }
    r.setAlpha(k);
    for (const f of this.floaters) {
      r.setAlpha(Math.min(1, f.t * 2.5) * k);
      r.text(f.text, f.x + shake, f.y + py, f.color, { shadow: PAL.outline });
    }
    r.setAlpha(1);
  }

  _row(r, item, i, px, py) {
    const y = py + this._rowY(i);
    const sel = i === this.index;
    const price = this.priceOf(item);
    const blocked = item.blocked();
    const affordable = price !== null && this.player.gold >= price;
    const deny = this.denyTimer > 0 && this.denyRow === i;
    const bought = this.buyTimer > 0 && this.buyRow === i;

    if (deny && Math.floor(this.denyTimer * 16) % 2 === 0) {
      r.rect(px + 6, y - 2, PANEL.w - 12, ROW_H - 2, '#8a1a24');
    } else if (bought) {
      r.setAlpha(Math.min(1, this.buyTimer * 3) * 0.8);
      r.rect(px + 6, y - 2, PANEL.w - 12, ROW_H - 2, PAL.grassDark);
      r.setAlpha(1);
    } else if (sel) {
      r.rect(px + 6, y - 2, PANEL.w - 12, ROW_H - 2, '#3a2a4e');
      r.rect(px + 6, y - 2, PANEL.w - 12, 1, '#5a4476');
    }
    if (sel && Math.floor(this.t * 4) % 2 === 0) r.text('>', px + 9, y + 3, PAL.gold, { shadow: PAL.outline });

    if (item.icon) {
      const s = sprites.get(item.icon);
      r.sprite(s.img, px + 16 + Math.round((12 - s.w) / 2), y - 1 + Math.round((11 - s.h) / 2));
    }

    const dim = blocked && item.kind !== 'exit';
    const nameCol = item.kind === 'exit' ? (sel ? PAL.yellow : PAL.stoneLight) : dim ? PAL.stone : sel ? PAL.white : PAL.shirtShade;
    r.text(item.label, px + 32, y + 3, nameCol, { shadow: PAL.outline });

    // 8 kademeli seviye çubuğu / durum
    const sx = px + 152;
    if (item.kind === 'upgrade') {
      const max = item.max();
      const lv = item.level();
      for (let p = 0; p < max; p++) {
        const filled = p < lv;
        r.rect(sx + p * 9, y + 1, 8, 7, PAL.outline);
        r.rect(sx + p * 9 + 1, y + 2, 6, 5, filled ? PAL.gold : PAL.stoneDeep);
        if (filled) r.rect(sx + p * 9 + 1, y + 2, 6, 1, '#fff2b0');
        if (!filled && p === lv && sel && Math.floor(this.t * 3) % 2 === 0) r.rect(sx + p * 9 + 1, y + 2, 6, 5, PAL.goldDark);
      }
      r.text(item.per(lv), sx + max * 9 + 3, y + 3, PAL.stoneLight);
    } else if (item.info) {
      r.text(item.info(), sx, y + 3, PAL.stoneLight);
    }

    // Fiyat
    const rx = px + PANEL.w - 12;
    if (item.kind === 'exit') return;
    if (blocked) {
      r.text(blocked, rx, y + 3, blocked === t('MAKS') ? PAL.gold : PAL.stone, { align: 'right', shadow: PAL.outline });
      return;
    }
    const col = deny ? '#ff4d4d' : affordable ? PAL.gold : '#c8505a';
    r.text(`${price}`, rx, y + 3, col, { align: 'right', shadow: PAL.outline });
    const coin = sprites.get('coin0');
    const tw = `${price}`.length * 4;
    r.sprite(coin.img, rx - tw - 10, y + 1);
    // Hasan indirimi: eski fiyat üstü çizili, madalyonun soluna
    if (this.discount) {
      const old = `${item.price()}`;
      const ow = old.length * 4;
      const ox = rx - tw - 14;
      r.text(old, ox, y + 3, PAL.stone, { align: 'right', shadow: PAL.outline });
      r.rect(ox - ow, y + 5, ow, 1, '#c8505a');
    }
  }
}
