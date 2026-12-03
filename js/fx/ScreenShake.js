// Travma tabanlı ekran sarsıntısı.
// - add(t): 0..1 travma ekler (toplanır, 1'de kırpılır)
// - Sarsıntı genliği = MAX_OFFSET × travma² → küçük vuruşlar hafif, büyükler sert hissedilir
// - Travma zamanla doğrusal söner; ofset değeri her adımda yeniden üretilir.
// - Yön ağırlığı (dirX): yatay vuruşlarda sarsıntı vuruş eksenine yönelir.

import { CONFIG } from '../config.js';
import { rng } from '../core/MathUtil.js';

export class ScreenShake {
  constructor() {
    this.trauma = 0;
    this.x = 0;
    this.y = 0;
    this.enabled = true;
    this.maxOffset = CONFIG.SHAKE.MAX_OFFSET;
    this.decay = CONFIG.SHAKE.DECAY;
    this.bias = 0;        // -1..1 yatay yön eğilimi
  }

  add(amount, dirX = 0) {
    this.trauma = Math.min(1, this.trauma + amount);
    if (dirX) this.bias = Math.sign(dirX);
  }

  reset() {
    this.trauma = 0;
    this.x = 0;
    this.y = 0;
  }

  update(dt) {
    if (this.trauma > 0) this.trauma = Math.max(0, this.trauma - this.decay * dt);
    if (!this.enabled || this.trauma <= 0) {
      this.x = 0;
      this.y = 0;
      this.bias = 0;
      return;
    }
    const amp = this.trauma * this.trauma * this.maxOffset;
    // Yön eğilimi: vuruş yönünde biraz daha fazla salınım
    const bx = this.bias * 0.35;
    this.x = Math.round((rng.range(-1, 1) + bx) * amp);
    this.y = Math.round(rng.range(-1, 1) * amp * 0.8);
  }
}
