// Hit-stop (vuruş donması): simülasyon kısa süre durur, render ve ekran sarsıntısı akar.
// Loop.freeze üzerine kurulu ince bir katman: ön tanımlı şiddetler ve aynı karede
// gelen çoklu vuruşlarda yalnızca en uzun donmanın uygulanması.

import { CONFIG } from '../config.js';

const C = CONFIG.COMBAT;

export class HitStop {
  /** @param {import('../core/Game.js').Game} game */
  constructor(game) {
    this.game = game;
    this.enabled = true;
  }

  trigger(seconds) {
    if (!this.enabled || seconds <= 0) return;
    this.game.hitStop(seconds);
  }

  light() {
    this.trigger(C.HITSTOP_LIGHT);
  }

  heavy() {
    this.trigger(C.HITSTOP_HEAVY);
  }

  finisher() {
    this.trigger(C.HITSTOP_FINISHER);
  }

  /** Vuruş bilgisine göre uygun donmayı seçer. */
  fromHit(hit) {
    if (hit.target && hit.target.team === 'prop') return this.trigger(C.HITSTOP_PROP);
    let t = hit.hitstop ?? C.HITSTOP_LIGHT;
    if (hit.crit) t = Math.max(t, C.HITSTOP_HEAVY);
    if (hit.finisher) t = Math.max(t, C.HITSTOP_FINISHER);
    this.trigger(t);
  }

  get active() {
    return this.game.loop.frozen;
  }
}
