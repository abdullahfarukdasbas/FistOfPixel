// Şifacı: kendisi zayıf ama arkadaşlarını iyileştirir — önce onu düşür.
// - Oyuncudan uzak durur (yaklaşınca geri çekilir), yaralı arkadaşın yanına gider.
// - İyileştirme: şırıngayı havaya kaldırır (0,9 sn uyarı, başının üstünde yeşil haç), ardından çevresindeki
//   (HEAL_RADIUS) yaralı düşmanların canını en çok canlarının %35'i kadar doldurur. Vurulursa iyileştirme bölünür.
// - Köşeye sıkışırsa ya da oyuncu dibindeyse şırıngayla kısa bir saplama yapar.
// - Boss'ları iyileştirmez (isBossClass / isBoss).

import { EnemyBase, makeAnims } from './EnemyBase.js';
import { bus } from '../../core/EventBus.js';
import { ENEMY_PAL } from '../../gfx/Palette.js';

const MIN_RANGE = 92;
const MAX_RANGE = 180;
export const MEDIC = Object.freeze({
  HEAL_RADIUS: 96,
  HEAL_FRAC: 0.35,
  HEAL_TIME: 0.9,
  HEAL_CD: [4.2, 5.4],
  FIRST_CD: [1.6, 2.4],
});

const STAB = {
  name: 'medicStab', damage: 6, box: { fx: 6, fy: 8, w: 14, h: 8 },
  active: [0.06, 0.18], total: 0.42,
  knockX: 110, knockY: 120, stun: 0.25, hitstop: 0.03, shake: 0.12, heavy: false,
};

/** İyileştirilebilir yaralı arkadaş mı. */
function healable(e, m) {
  return e !== m && e.alive && e.team === 'enemy' && !e.isBossClass && !e.isBoss && e.hp < e.maxHp && !e.removed;
}

const STATES = {
  position: {
    enter(e) {
      e.anim.play('idle');
    },
    update(e, dt) {
      if (!e.aggro) {
        e.brake(dt);
        e.anim.play('idle');
        return;
      }
      if (e.navigate(dt)) return;
      if (!e.onGround) return;
      e.healCd -= dt;
      const d = e.dist;
      const cornered = (e.hitWall !== 0 && Math.sign(e.hitWall) === -Math.sign(e.dx)) || e.clamped === -Math.sign(e.dx);
      // Dipte / köşede: saplama
      if (d < 26 && Math.abs(e.dy) < 30 && e.cooldown <= 0 && e.player.alive && e.tryTakeToken()) {
        e.face();
        e.sm.change('stab');
        return;
      }
      // Yaralı arkadaş varsa yanına git ve iyileştir
      const target = e._woundedTarget();
      if (target && e.healCd <= 0) {
        const td = Math.abs(target.cx - e.cx);
        if (td < MEDIC.HEAL_RADIUS * 0.7) {
          e.sm.change('heal');
          return;
        }
        // Oyuncu tam aradaysa ve çok yakınsa önce uzaklaş
        if (!(d < MIN_RANGE * 0.6 && Math.sign(target.cx - e.cx) === Math.sign(e.dx))) {
          e.vx = Math.sign(target.cx - e.cx) * e.cfg.speed;
          e.facing = Math.sign(target.cx - e.cx) || e.facing;
          e.anim.play('walk');
          return;
        }
      }
      e.face();
      if (d < MIN_RANGE && !cornered) {
        e.walkAway(dt, e.cfg.speed * 1.1);
        e.anim.play('walk');
      } else if (d > MAX_RANGE && !e.onOtherLevel) {
        e.walkToward(dt, e.cfg.speed);
        e.anim.play('walk');
      } else {
        e.brake(dt);
        e.anim.play('idle');
      }
    },
  },

  heal: {
    enter(e) {
      e.anim.play('windup', true);
      e.healing = true;
      bus.emit('enemy:healStart', { enemy: e, x: e.cx, y: e.y });
    },
    update(e, dt) {
      e.brake(dt);
      if (e.sm.time >= MEDIC.HEAL_TIME) {
        e._doHeal();
        e.sm.change('position');
      }
    },
    exit(e) {
      e.healing = false;
    },
  },

  stab: {
    enter(e) {
      e.startAttack(STAB);
      e.vx = e.facing * 60;
      e.anim.play('attack', true);
    },
    update(e, dt) {
      e.brake(dt, 400);
      e.updateAttack(e.sm.time);
      if (e.sm.time >= STAB.total) {
        e.endAttack(1.6, 2.4);
        e.sm.change('position');
      }
    },
  },
};

export class Medic extends EnemyBase {
  constructor(x, groundY, bank) {
    super(x, groundY, {
      type: 'medic', w: 10, h: 26, hp: 30, speed: 50, sprite: 'medic', anims: makeAnims(),
      gold: [6, 9], healChance: 0.4, ammoChance: 0.15, knockMult: 1.2, stunMult: 1.1, aggroRange: 280,
    }, bank, STATES, 'position');
    this.healCd = MEDIC.FIRST_CD[0] + Math.random() * (MEDIC.FIRST_CD[1] - MEDIC.FIRST_CD[0]);
    this.healing = false;
    this.healPulse = 0;
  }

  /** En yaralı (oran olarak) arkadaş; yoksa null. */
  _woundedTarget() {
    const list = this.world ? this.world.enemies : [];
    let best = null;
    let bestK = 1;
    for (const m of list) {
      if (!healable(m, this)) continue;
      const k = m.hp / m.maxHp;
      if (k < bestK) { bestK = k; best = m; }
    }
    return best;
  }

  _doHeal() {
    const list = this.world ? this.world.enemies : [];
    const healed = [];
    for (const m of list) {
      if (!healable(m, this)) continue;
      if (Math.abs(m.cx - this.cx) > MEDIC.HEAL_RADIUS || Math.abs(m.cy - this.cy) > 48) continue;
      const amount = Math.max(1, Math.min(m.maxHp - m.hp, Math.round(m.maxHp * MEDIC.HEAL_FRAC)));
      m.hp += amount;
      healed.push({ enemy: m, amount, x: m.cx, y: m.y });
    }
    this.healCd = MEDIC.HEAL_CD[0] + Math.random() * (MEDIC.HEAL_CD[1] - MEDIC.HEAL_CD[0]);
    this.healPulse = 0.4;
    bus.emit('enemy:heal', { enemy: this, x: this.cx, y: this.cy, radius: MEDIC.HEAL_RADIUS, healed });
    return healed;
  }

  update(dt, world) {
    super.update(dt, world);
    if (this.healPulse > 0) this.healPulse -= dt;
  }

  /** İyileştirme hazırlığında başının üstünde yanıp sönen yeşil haç. */
  renderExtra(r, alpha, ix, iy) {
    if (!this.alive || !this.healing) return;
    const E = ENEMY_PAL.medic;
    const on = Math.floor(this.sm.time * 10) % 2 === 0;
    const cx = Math.round(ix + this.w / 2);
    const cy = Math.round(iy - 9);
    const c = on ? E.healLight : E.heal;
    r.rect(cx - 1, cy - 3, 3, 7, c);
    r.rect(cx - 3, cy - 1, 7, 3, c);
  }
}
