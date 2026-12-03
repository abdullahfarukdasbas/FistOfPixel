// Hitbox × Hurtbox çözümü.
// Kaynak (source) arayüzü:
//   { owner, team, def, box, hitSet:Set, pierce:boolean, alive:boolean, damageMult?:number,
//     dir?:number, originX?:number, onHit?(target, hit) }
// Hedef (target) arayüzü:
//   { id, team, alive, hurtbox(), receiveHit(hit) → boolean,
//     canBeHit?() → boolean, isBlocking?(hit) → boolean, facing?, comboable? }
// Kurallar:
//   - Kaynak ile hedef aynı takımdaysa vuruş olmaz.
//   - 'prop' takımı (sandık vb.) yalnızca oyuncu tarafından kırılabilir.
//   - Bir kaynak aynı hedefe yalnızca BİR KEZ vurur (hitSet).
//   - Delmeyen (pierce=false) kaynak ilk vuruşta tükenir.
//   - Hedef önden blok yapıyorsa ve saldırı guard kırmıyorsa → 'combat:block'.

import { CONFIG } from '../config.js';
import { bus } from '../core/EventBus.js';
import { aabbIntersection, rng } from '../core/MathUtil.js';

const C = CONFIG.COMBAT;

export class CombatSystem {
  constructor() {
    /** (source) => sayı: kombo çarpanı gibi global hasar düzenleyici */
    this.damageModifier = null;
    this.lastHits = [];     // debug: son adımın vuruşları
  }

  canHit(source, target) {
    if (!target.alive) return false;
    if (source.team === target.team) return false;
    // Sandıklar ve eğitim mankenleri yalnızca oyuncu tarafından vurulabilir
    if ((target.team === 'prop' || target.team === 'dummy') && source.team !== 'player') return false;
    if (target.canBeHit && !target.canBeHit()) return false;
    return true;
  }

  /**
   * @param {Array} sources  aktif saldırı kaynakları
   * @param {Array} targets  vurulabilir varlıklar
   * @returns {Array} bu adımda gerçekleşen vuruşlar
   */
  resolve(sources, targets) {
    const results = [];
    for (const src of sources) {
      if (!src.alive || !src.box) continue;
      for (const tgt of targets) {
        if (!src.alive) break;
        if (tgt === src.owner) continue;
        if (src.hitSet.has(tgt.id)) continue;
        if (!this.canHit(src, tgt)) continue;
        const hb = tgt.hurtbox();
        if (!hb) continue;
        const inter = aabbIntersection(src.box, hb);
        if (!inter) continue;

        const hit = this._buildHit(src, tgt, inter);
        src.hitSet.add(tgt.id);

        if (tgt.isBlocking && tgt.isBlocking(hit)) {
          hit.blocked = true;
          if (tgt.onBlock) tgt.onBlock(hit);
          bus.emit('combat:block', hit);
          // Bloklanan mermi (delici olsa bile) kalkanda durur
          if (!src.pierce || src.isProjectile) src.alive = false;
          results.push(hit);
          continue;
        }

        const accepted = tgt.receiveHit(hit);
        if (!accepted) continue;
        src.hits = (src.hits || 0) + 1;
        if (src.onHit) src.onHit(tgt, hit);
        if (!src.pierce) src.alive = false;
        results.push(hit);
        bus.emit('combat:hit', hit);
      }
    }
    this.lastHits = results;
    return results;
  }

  _buildHit(src, tgt, inter) {
    const def = src.def;
    const owner = src.owner;
    // Yön: kaynağın açık yönü (mermi), yoksa sahip→hedef konumu, yoksa bakış yönü
    let dir = src.dir;
    if (!dir) {
      if (def.radial) {
        const ox = src.originX ?? (owner ? owner.x + owner.w / 2 : inter.x);
        dir = tgt.x + tgt.w / 2 >= ox ? 1 : -1;
      } else {
        dir = owner && owner.facing ? owner.facing : 1;
      }
    }

    let mult = src.damageMult ?? 1;
    if (this.damageModifier) mult *= this.damageModifier(src, tgt);
    let crit = false;
    // Kritik şans: oyuncunun "Kritik Vurus Sansi" yükseltmesi dahil (Player.critChance)
    const critChance = owner && Number.isFinite(owner.critChance) ? owner.critChance : C.CRIT_CHANCE;
    if ((src.team === 'player' || src.team === 'player2') && !src.isProjectile && tgt.team !== 'prop' && (def.forceCrit || rng.chance(critChance))) {
      crit = true;
      mult *= C.CRIT_MULT;
    }
    const damage = Math.max(1, Math.round(def.damage * mult));

    // Arka kontrolü: hedef bakış yönünün tersinden mi vuruluyor
    const srcX = src.originX ?? (owner ? owner.x + owner.w / 2 : inter.x);
    const tgtCx = tgt.x + tgt.w / 2;
    const fromBehind = tgt.facing ? (srcX - tgtCx) * tgt.facing < 0 : false;

    return {
      source: src,
      attacker: owner,
      target: tgt,
      def,
      damage,
      baseDamage: def.damage,
      crit,
      dir,
      knockX: def.knockX * (src.knockMult ?? 1) * dir,
      knockY: def.knockY,
      stun: def.stun,
      hitstop: def.hitstop,
      shake: def.shake,
      heavy: !!def.heavy || crit,
      finisher: !!def.finisher,
      launcher: !!def.launcher,
      breaksGuard: !!def.breaksGuard,
      fromBehind,
      blocked: false,
      x: inter.x + inter.w / 2,
      y: inter.y + inter.h / 2,
    };
  }
}
