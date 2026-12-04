// Oyuncu: ROOK (dengeli), KIRA (hızlı suikastçı + air-dash) ve TITAN (ağır dövüşçü + geniş slam).
// Platform: ivmeli koşu, değişken yükseklikte zıplama, çift zıplama (takla),
// 100ms coyote time, 120ms jump buffer, tepe noktasında yarı yerçekimi,
// Aşağı + Space ile tek yönlü zeminden inme, hareketli platformda taşınma.
// Zıplama YALNIZCA 'jump' eylemiyle (Space / alternatif Z) yapılır; W/↑ yalnızca yöndür.

import { CONFIG } from '../config.js';
import { Entity } from './Entity.js';
import { StateMachine } from './StateMachine.js';
import { Animator } from '../gfx/Animator.js';
import { makePlayerAnims, playerHandOffset } from '../gfx/sprites/playerSprites.js';
import { ensureCostume } from '../gfx/Costumes.js';
import { PAL, ENEMY_PAL } from '../gfx/Palette.js';
import { approach } from '../core/MathUtil.js';
import { bus } from '../core/EventBus.js';
import { ATTACKS, AttackInstance, boxToWorld, isActive } from '../combat/Hitbox.js';
import { Weapons, WEAPON_ORDER } from '../combat/Weapons.js';
import { meleeDef, meleeStats, isMeleeId } from '../combat/MeleeWeapons.js';
import { drawMelee, meleePose } from '../gfx/PropArt.js';
import { isSolid, isOneWay } from '../world/Tiles.js';

const P = CONFIG.PLAYER;
const C = CONFIG.COMBAT;
const SK = CONFIG.SKILLS;
const TILE = CONFIG.PHYSICS.TILE;

const SLAM_WINDUP = 0.1;
const SLAM_SPEED = 560;
const SLAM_LAND_TIME = 0.24;
const SHOOT_TIME = 0.18;
const GHOST_COLOR = { rook: PAL.bandana, kira: PAL.kiraTrim, titan: PAL.titanOrange };

// ---------------------------------------------------------------------------
// Yetenek Ağacı ULTI zaman çizelgeleri (karaktere özel, 'ultimate' durumu çağırır)
// ---------------------------------------------------------------------------
const ROOK_FLURRY_START = 0.18;
const ROOK_FLURRY_GAP = 0.11;
const ROOK_FLURRY_HITS = 6;
const ROOK_FINAL_AT = 0.86;
const ROOK_END = 1.15;
const KIRA_STRIKE_START = 0.22;
const KIRA_STRIKE_GAP = 0.13;
const TITAN_IMPACT_AT = 0.42;
const TITAN_END = 0.85;

const ULTI = {
  rook(p) {
    const t = p.sm.time;
    if (t >= ROOK_FLURRY_START && p.ultiStep < ROOK_FLURRY_HITS) {
      if (p.ultiStep === 0) p.anim.play('flurry', true);
      if (t >= ROOK_FLURRY_START + p.ultiStep * ROOK_FLURRY_GAP) {
        p.ultiHit(ATTACKS.ulti_rook_hit, boxToWorld(p, ATTACKS.ulti_rook_hit.box));
        p.ultiStep++;
      }
    }
    p.vx = t >= ROOK_FLURRY_START && t < ROOK_FINAL_AT ? p.facing * 70 : 0;
    if (p.ultiStep === ROOK_FLURRY_HITS && t >= ROOK_FINAL_AT) {
      p.anim.play('uppercut', true);
      p.ultiHit(ATTACKS.ulti_rook_final, boxToWorld(p, ATTACKS.ulti_rook_final.box));
      p.ultiStep++;
      bus.emit('player:ultiFinal', { x: p.cx + p.facing * 14, y: p.cy, character: 'rook' });
    }
    if (t >= ROOK_END) p.endUltimate();
  },

  kira(p) {
    const t = p.sm.time;
    const strikes = p.ultiTargets;
    if (t >= KIRA_STRIKE_START) p.ultiHidden = strikes.length > 0;
    if (strikes.length === 0) {
      // Hedef yoksa önündeki alanı tek bir gölge kesiği ile biçer
      if (p.ultiStep === 0 && t >= KIRA_STRIKE_START) {
        p.ultiStep = 1;
        p.ultiHit(ATTACKS.ulti_kira, boxToWorld(p, { fx: 0, fy: -2, w: 64, h: 28 }));
        bus.emit('player:shadowStrike', { x: p.cx + p.facing * 30, y: p.cy });
      }
      if (t >= 0.55) p.endUltimate();
      return;
    }
    p.vx = 0;
    while (p.ultiStep < strikes.length && t >= KIRA_STRIKE_START + p.ultiStep * KIRA_STRIKE_GAP) {
      let e = strikes[p.ultiStep];
      if (!e.alive) e = strikes.find((o) => o.alive) || e;
      p.ultiStep++;
      if (!e.alive) continue;
      const hb = e.hurtbox() || e;
      const box = { x: hb.x - 4, y: hb.y - 4, w: hb.w + 8, h: hb.h + 8 };
      const src = p.ultiHit(ATTACKS.ulti_kira, box);
      src.originX = e.cx - (e.cx >= p.cx ? 1 : -1) * 20;
      const f = e.cx >= p.cx ? 1 : -1;
      p.ghosts.push({
        x: e.cx - f * 14 - p.w / 2, y: e.bottom - p.h, facing: f,
        frame: `${p.skin}_dashpunch`, life: 0.3, color: PAL.kiraTrim,
      });
      bus.emit('player:shadowStrike', { x: e.cx, y: e.cy, dir: f });
    }
    if (t >= KIRA_STRIKE_START + strikes.length * KIRA_STRIKE_GAP + 0.18) p.endUltimate();
  },

  titan(p) {
    const t = p.sm.time;
    p.vx = 0;
    if (p.ultiStep === 0 && t >= TITAN_IMPACT_AT) {
      p.ultiStep = 1;
      p.anim.play('ultiStomp', true);
      const hw = SK.QUAKE_HALF_W;
      p.ultiHit(ATTACKS.ulti_titan, { x: p.cx - hw, y: p.bottom - 72, w: hw * 2, h: 78 }).originX = p.cx;
      bus.emit('player:quake', { x: p.cx, y: p.bottom, width: hw * 2 });
    }
    if (t >= TITAN_END) p.endUltimate();
  },
};

// ---------------------------------------------------------------------------
// Durumlar
// ---------------------------------------------------------------------------
const STATES = {
  idle: {
    enter(p) {
      p.anim.play('idle');
    },
    update(p) {
      if (p.tryJumpOrDrop()) return;
      if (p.tryGroundAttack()) return;
      if (p.tryShoot()) return;
      if (!p.onGround) return p.sm.change('fall');
      if (p.tryCrouch()) return;
      if (p.dir !== 0) return p.sm.change('run');
    },
  },

  crouch: {
    enter(p) {
      p.anim.play('crouch', true);
    },
    update(p) {
      if (p.tryJumpOrDrop()) return;
      if (p.tryGroundAttack()) return;
      if (p.tryShoot()) return;
      if (!p.onGround) return p.sm.change('fall');
      if (!p.input.down('down')) p.sm.change(p.dir !== 0 ? 'run' : 'idle');
    },
  },

  run: {
    enter(p) {
      p.anim.play('run');
      p.stepTimer = 0.05;
    },
    update(p, dt) {
      if (p.tryJumpOrDrop()) return;
      if (p.tryGroundAttack()) return;
      if (p.tryShoot()) return;
      if (!p.onGround) return p.sm.change('fall');
      if (p.tryCrouch()) return;
      if (p.dir === 0 && Math.abs(p.vx) < 20) return p.sm.change('idle');
      const runSpd = P.RUN_SPEED * p.charDef.speedMult;
      p.anim.speed = (0.5 + 0.5 * Math.min(1, Math.abs(p.vx) / runSpd)) * p.charDef.speedMult;
      p.stepTimer -= dt * p.charDef.speedMult;
      if (p.stepTimer <= 0 && Math.abs(p.vx) > 80) {
        p.stepTimer = 0.22;
        bus.emit('player:step', { x: p.cx - p.facing * 3, y: p.bottom, dir: -p.facing });
      }
    },
    exit(p) {
      p.anim.speed = 1;
    },
  },

  jump: {
    enter(p, params) {
      p.anim.play('jump', true);
      p.vy = -(params && params.velocity ? params.velocity : P.JUMP_VELOCITY);
      p.jumpCuttable = true;
      p.coyote = 0;
      p.onGround = false;
      p.platform = null;
      bus.emit('player:jump', { x: p.cx, y: p.bottom, double: false });
    },
    update(p) {
      if (p.tryJumpOrDrop()) return;
      if (p.tryAirDash()) return;
      if (p.tryAirAttack()) return;
      if (p.tryShoot()) return;
      if (p.vy >= 0) p.sm.change('fall');
    },
  },

  doublejump: {
    enter(p) {
      p.anim.play('flip', true);
      p.vy = -P.DOUBLE_JUMP_VELOCITY;
      p.jumpCuttable = true;
      p.airJumps--;
      bus.emit('player:jump', { x: p.cx, y: p.bottom, double: true });
    },
    update(p) {
      // Üçlü Zıplama (Rook): takla sürerken de bir sonraki hava zıplamasına izin ver
      if (p.airJumps > 0 && p.sm.time > 0.12 && p.tryJumpOrDrop()) return;
      if (p.tryAirDash()) return;
      if (p.tryAirAttack()) return;
      if (p.tryShoot()) return;
      if (p.anim.done) p.sm.change('fall');
    },
  },

  fall: {
    enter(p) {
      p.anim.play('fall');
    },
    update(p) {
      if (p.tryJumpOrDrop()) return;
      if (p.tryAirDash()) return;
      if (p.tryAirAttack()) return;
      p.tryShoot();
    },
  },

  // Paket E (Kira): Havada ileri doğru kısa hızlı atılma (air-dash)
  airdash: {
    enter(p) {
      p.airDashUsed = true;
      if (p.dir !== 0) p.facing = p.dir;
      p.anim.play('airdash', true);
      p.vx = p.facing * P.AIR_DASH_SPEED;
      p.vy = 0;
      p.gravityScale = 0;
      p.jumpCuttable = false;
      p.ghostTimer = 0;
      // Keskin Atılma (Kira yeteneği): atılma yolundaki düşmanlara hasar
      if (p.hasSkill('dashStrike')) {
        p.attack = new AttackInstance(p, ATTACKS.dashstrike, p.team);
        p.attack.damageMult = p.damageMult;
        p.attack.knockMult = p.knockMult;
        p.attack.box = boxToWorld(p, ATTACKS.dashstrike.box);
      }
      bus.emit('player:airdash', { x: p.cx, y: p.cy, facing: p.facing, strike: !!p.attack });
    },
    update(p, dt) {
      p.vx = p.facing * P.AIR_DASH_SPEED;
      p.vy = 0;
      p.moveLock = 0;
      p.ghostTimer -= dt;
      if (p.ghostTimer <= 0) {
        p.ghostTimer = 0.04;
        p.ghosts.push({ x: p.x, y: p.y, facing: p.facing, frame: p.anim.frame, life: 0.18 });
      }
      if (p.tryAirAttack()) return;
      if (p.tryShoot()) return;
      if (p.sm.time >= P.AIR_DASH_TIME || p.hitWall === p.facing) {
        p.sm.change('fall');
      }
    },
    exit(p) {
      p.gravityScale = 1;
      p.moveLock = 1;
      if (p.attack && p.attack.def === ATTACKS.dashstrike) p.attack = null;
      if (!p.sm.is('flykick', 'slam')) {
        p.vx = p.facing * P.RUN_SPEED * p.charDef.speedMult;
      }
    },
  },

  land: {
    enter(p) {
      p.anim.play('land', true);
    },
    update(p) {
      if (p.tryJumpOrDrop()) return;
      if (p.tryGroundAttack()) return;
      if (p.tryShoot()) return;
      if (!p.onGround) return p.sm.change('fall');
      if (p.tryCrouch()) return;
      if (p.sm.time >= P.LAND_TIME) p.sm.change(p.dir !== 0 ? 'run' : 'idle');
    },
  },

  attack: {
    enter(p, params) {
      let def = ATTACKS[params.name];
      // Elde yakın dövüş silahı varsa hafif zincirin ilk iki vuruşu (jab / cross) silahla yapılır
      if (p.melee && (def.name === 'jab' || def.name === 'cross')) def = meleeDef(p.melee.id, def.name);
      if (p.dir !== 0) p.facing = p.dir;
      p.attack = new AttackInstance(p, def, p.team);
      p.attack.damageMult = p.damageMult;
      p.attack.knockMult = p.knockMult;
      if (def.weapon) p.attack.onHit = (tgt, hit) => p.onMeleeHit(tgt, hit);
      p.vx = p.facing * def.lunge * p.charDef.speedMult;
      p.anim.speed = p.charDef.atkSpeedMult;
      p.anim.play(def.anim, true);
      bus.emit('player:attack', { name: def.name, x: p.cx, y: p.cy, facing: p.facing, weapon: def.weapon || null });
    },
    update(p) {
      const a = p.attack;
      const def = a.def;
      const t = p.sm.time * p.charDef.atkSpeedMult;
      a.box = isActive(def, t) ? boxToWorld(p, def.box, !!def.centered) : null;

      // Dev Çekiç (Titan kombo finali): yere vurduğu anda iki yana şok dalgası
      if (def === ATTACKS.finisher_titan && !a.waveDone && t >= def.active[0]) {
        a.waveDone = true;
        const wave = new AttackInstance(p, ATTACKS.hammerwave, p.team);
        wave.damageMult = p.damageMult;
        wave.knockMult = p.knockMult;
        wave.box = boxToWorld(p, ATTACKS.hammerwave.box, true);
        p.pendingSources.push(wave);
        bus.emit('player:slam', { x: p.cx + p.facing * 8, y: p.bottom, titan: true, width: ATTACKS.hammerwave.box.w });
      }

      if (!p.onGround) return p.sm.change('fall');

      if (t >= def.cancel) {
        if (p.tryDashPunch()) return;
        if (p.input.buffered('attack', C.ATTACK_BUFFER)) {
          p.input.consume('attack');
          let next;
          if (p.aimUp && def.name !== 'uppercut') next = 'uppercut';
          else if (def.name === 'kick' && p.hasSkill('finisher')) next = `finisher_${p.characterId}`;
          else if (p.input.down('down') && p.hasSkill('sweep') && def.name !== 'sweep') next = 'sweep';
          else next = def.next || 'jab';
          return p.sm.change('attack', { name: next });
        }
        if (p.tryJumpOrDrop()) return;
        if (p.tryShoot()) return;
      }
      if (t >= def.total) p.sm.change(p.dir !== 0 ? 'run' : 'idle');
    },
    exit(p) {
      p.attack = null;
      p.anim.speed = 1;
    },
  },

  flykick: {
    enter(p) {
      const def = ATTACKS.flykick;
      p.airAttackUsed = true;
      p.attack = new AttackInstance(p, def, p.team);
      p.attack.damageMult = p.damageMult;
      p.attack.knockMult = p.knockMult;
      p.attack.onHit = () => p.onAirAttackHit();
      p.vx = p.facing * Math.max(Math.abs(p.vx), Math.round(165 * p.charDef.speedMult));
      p.vy = Math.min(p.vy, -40);
      p.jumpCuttable = false;
      p.anim.play('flykick', true);
      bus.emit('player:attack', { name: 'flykick', x: p.cx, y: p.cy, facing: p.facing });
    },
    update(p) {
      const def = ATTACKS.flykick;
      const t = p.sm.time;
      p.attack.box = isActive(def, t) ? boxToWorld(p, def.box) : null;
      p.moveLock = 0.15;
      if (t >= def.total) p.sm.change('fall');
    },
    exit(p) {
      p.attack = null;
      p.moveLock = 1;
    },
  },

  slam: {
    enter(p) {
      p.anim.play('slam', true);
      p.vx *= 0.3;
      p.vy = -60;
      p.gravityScale = 0;
      p.jumpCuttable = false;
      p.airAttackUsed = true;
      bus.emit('player:slamStart', { x: p.cx, y: p.cy });
    },
    update(p) {
      p.moveLock = 0;
      if (p.sm.time < SLAM_WINDUP) {
        p.vy *= 0.6;
      } else {
        p.maxFall = SLAM_SPEED;
        p.vy = SLAM_SPEED;
      }
    },
    exit(p) {
      p.gravityScale = 1;
      p.maxFall = CONFIG.PHYSICS.MAX_FALL;
      p.moveLock = 1;
    },
  },

  slamland: {
    enter(p) {
      p.anim.play('slamland', true);
      p.vx = 0;
      const slamW = p.charDef.slamWidth || ATTACKS.slam.box.w;
      const slamBox = { fx: -slamW / 2, fy: ATTACKS.slam.box.fy, w: slamW, h: p.characterId === 'titan' ? 22 : ATTACKS.slam.box.h };
      const shock = new AttackInstance(p, ATTACKS.slam, p.team);
      shock.damageMult = p.damageMult;
      shock.knockMult = p.knockMult;
      shock.box = boxToWorld(p, slamBox, true);
      p.pendingSources.push(shock);
      bus.emit('player:slam', { x: p.cx, y: p.bottom, titan: p.characterId === 'titan', width: slamW });
    },
    update(p) {
      p.moveLock = 0;
      if (p.sm.time >= SLAM_LAND_TIME) {
        p.moveLock = 1;
        p.sm.change(p.dir !== 0 ? 'run' : 'idle');
      } else if (p.sm.time > 0.12 && p.tryJumpOrDrop()) {
        p.moveLock = 1;
      }
    },
    exit(p) {
      p.moveLock = 1;
    },
  },

  shoot: {
    enter(p) {
      const w = p.weapons.fire();
      p.anim.speed = p.charDef.atkSpeedMult;
      p.anim.play('throw', true);
      if (!w) return;
      const spec = w.projectile;
      const x = p.cx + p.facing * 9;
      const y = p.y + 10;
      p.world.projectiles.spawn(spec, x, y, p.facing, p.team, p);
      if (w.recoil) p.vx -= p.facing * w.recoil;
      bus.emit('player:shoot', { weapon: w.id, x, y, facing: p.facing });
    },
    update(p) {
      if (p.sm.time * p.charDef.atkSpeedMult >= SHOOT_TIME) {
        if (p.onGround) p.sm.change(p.dir !== 0 ? 'run' : 'idle');
        else p.sm.change('fall');
        return;
      }
      if (!p.onGround) {
        if (p.tryJumpOrDrop()) return;
        if (p.tryAirDash()) return;
      }
    },
    exit(p) {
      p.anim.speed = 1;
    },
  },

  // Yetenek Ağacı: Hücum Yumruğu (yerde SHIFT)
  dashpunch: {
    enter(p) {
      const def = ATTACKS.dashpunch;
      if (p.dir !== 0) p.facing = p.dir;
      p.attack = new AttackInstance(p, def, p.team);
      p.attack.damageMult = p.damageMult;
      p.attack.knockMult = p.knockMult;
      p.dashCd = SK.DASH_PUNCH_CD;
      p.vx = p.facing * SK.DASH_PUNCH_SPEED * p.charDef.speedMult;
      p.ghostTimer = 0;
      p.anim.play('dashpunch', true);
      bus.emit('player:attack', { name: 'dashpunch', x: p.cx, y: p.cy, facing: p.facing });
      bus.emit('player:dashpunch', { x: p.cx, y: p.bottom, facing: p.facing });
    },
    update(p, dt) {
      const def = ATTACKS.dashpunch;
      const t = p.sm.time;
      p.attack.box = isActive(def, t) ? boxToWorld(p, def.box) : null;
      if (t < 0.2) {
        p.vx = p.facing * SK.DASH_PUNCH_SPEED * p.charDef.speedMult;
        p.ghostTimer -= dt;
        if (p.ghostTimer <= 0) {
          p.ghostTimer = 0.05;
          p.ghosts.push({ x: p.x, y: p.y, facing: p.facing, frame: p.anim.frame, life: 0.18, color: GHOST_COLOR[p.characterId] });
        }
      }
      if (!p.onGround) return p.sm.change('fall');
      if (t >= def.cancel) {
        if (p.tryJumpOrDrop()) return;
        if (p.input.buffered('attack', C.ATTACK_BUFFER)) {
          p.input.consume('attack');
          return p.sm.change('attack', { name: p.aimUp ? 'uppercut' : 'jab' });
        }
      }
      if (t >= def.total) p.sm.change(p.dir !== 0 ? 'run' : 'idle');
    },
    exit(p) {
      p.attack = null;
    },
  },

  // Yetenek Ağacı: karaktere özel ULTI (Öfke barı dolu + E / I)
  ultimate: {
    enter(p) {
      p.rage = 0;
      p.ultiActive = true;
      p.ultiHidden = false;
      p.ultiStep = 0;
      p.attack = null;
      p.gravityScale = 0;
      p.vx = 0;
      p.vy = 0;
      p.jumpCuttable = false;
      if (p.dir !== 0) p.facing = p.dir;
      p.ultiTargets = p.characterId === 'kira' ? p.findShadowTargets() : [];
      p.anim.play('ultiPower', true);
      bus.emit('player:ultimate', { x: p.cx, y: p.cy, bottom: p.bottom, character: p.characterId, facing: p.facing });
    },
    update(p, dt) {
      p.moveLock = 0;
      p.vy = 0;
      (ULTI[p.characterId] || ULTI.rook)(p, dt);
    },
    exit(p) {
      p.ultiActive = false;
      p.ultiHidden = false;
      p.ultiTargets = null;
      p.gravityScale = 1;
      p.moveLock = 1;
      p.invuln = Math.max(p.invuln, 0.35);
    },
  },

  hurt: {
    enter(p) {
      p.anim.play('hurt', true);
      p.moveLock = 0;
    },
    update(p) {
      if (p.sm.time >= P.HURT_TIME) {
        p.moveLock = 1;
        if (p.onGround) p.sm.change(p.dir !== 0 ? 'run' : 'idle');
        else p.sm.change('fall');
      }
    },
    exit(p) {
      p.moveLock = 1;
    },
  },

  // Sersemleme (Zırhlı Kalkancı şok dalgası): girdi kilitli, yerinde yıldızlar döner
  stun: {
    enter(p) {
      p.anim.play('hurt', true);
      p.moveLock = 0;
      p.attack = null;
    },
    update(p) {
      if (p.sm.time >= p.stunTime) {
        p.moveLock = 1;
        if (p.onGround) p.sm.change(p.dir !== 0 ? 'run' : 'idle');
        else p.sm.change('fall');
      }
    },
    exit(p) {
      p.moveLock = 1;
    },
  },

  // Kanca (Kancacı): kancacıya doğru çekilir, yüzü ona döner; sonra kısa süre kontrol kaybı
  hooked: {
    enter(p) {
      p.anim.play('hurt', true);
      p.moveLock = 0;
      p.attack = null;
    },
    update(p) {
      const h = p.hookTarget;
      if (h) p.facing = h.cx >= p.cx ? 1 : -1;
      if (p.hookDone === null) {
        const dir = h ? (h.cx >= p.cx ? 1 : -1) : 0;
        const near = !h || !h.alive || Math.abs(h.cx - p.cx) <= p.hookStop;
        if (near || p.sm.time >= p.hookMax || !p._groundAhead(dir) || p.hitWall === dir) {
          p.hookDone = p.sm.time;
          p.vx = 0;
        } else {
          p.vx = dir * p.hookPull;
        }
      } else {
        p.vx = 0;
        if (p.sm.time >= p.hookDone + p.hookRecover) {
          p.moveLock = 1;
          p.hookTarget = null;
          if (p.onGround) p.sm.change(p.dir !== 0 ? 'run' : 'idle');
          else p.sm.change('fall');
        }
      }
    },
    exit(p) {
      p.moveLock = 1;
      p.hookTarget = null;
    },
  },
};

export class Player extends Entity {
  /**
   * @param {number} x
   * @param {number} y
   * @param {import('../gfx/SpriteFactory.js').SpriteBank} bank
   * @param {'rook'|'kira'|'titan'} [characterId]
   */
  constructor(x, y, bank, characterId = 'rook') {
    super(x, y, P.BODY_W, P.BODY_H);
    this.bank = bank;
    this.team = 'player';
    this.characterId = CONFIG.CHARACTERS[characterId] ? characterId : 'rook';
    this.charDef = CONFIG.CHARACTERS[this.characterId];

    // Yetenek Ağacı: açılmış düğümler (LevelScene kayıttan doldurur) + Öfke barı + ULTI durumu
    this.skillSet = new Set();
    this.rage = 0;
    this.dashCd = 0;
    this.ultiActive = false;
    this.ultiHidden = false;
    this.ultiStep = 0;
    this.ultiTargets = null;

    this.dir = 0;
    this.aimUp = false;
    this.lookingUp = false;
    this.coyote = 0;
    this.airJumps = this.maxAirJumps;
    this.airDashUsed = false;
    this.jumpCuttable = false;
    this.moveLock = 1;
    this.lastSafe = { x, y };
    this.input = null;
    this.world = null;
    this.stepTimer = 0;
    this.onIce = false;
    this.inQuicksand = 0;
    this.ghostTimer = 0;
    this.ghosts = [];
    this._tapDir = 0;
    this._tapTimer = 0;
    this._airDashDoubleTap = false;

    this.attack = null;
    this.pendingSources = [];
    this.airAttackUsed = false;
    this.weapons = new Weapons({ knife: 8, shuriken: 6, pistol: 6 });
    this.melee = null;           // elde tutulan yakın dövüş silahı { id, dur, max } (atılır silahlardan ayrı)
    this.carry = null;           // taşınan varil (EnvProps.EnvBarrel)
    this.gold = 0;
    this.upgrades = { hp: 0, melee: 0, ranged: 0, crit: 0 };
    this.powers = {};            // geçici güçlendirmeler: { rage|iron|wind|magnet: kalan sn } (world/PowerUps.js)

    this._recalcMaxHp();
    this.hp = this.maxHp;

    this.skin = this.characterId;   // sprite öneki: karakter kimliği ya da 'karakter~kostum'
    this.costume = null;
    this.costumeOf = null;          // (karakter) => kostüm kimliği | null (LevelScene kayıttan bağlar)
    this.anim = new Animator(makePlayerAnims(this.characterId));
    this.sm = new StateMachine(this, STATES, 'idle');
  }

  /** Kayıttaki seçili kostümleri bağlar ve geçerli karaktere uygular. */
  useCostumes(save) {
    this.costumeOf = (ch) => save.selectedCostume(ch);
    this.setCostume(this.costumeOf(this.characterId));
  }

  /** Kostüm giyer (null = varsayılan): sprite'lar lazy üretilir, animasyon yeni öneke geçer. */
  setCostume(costumeId) {
    const curAnim = this.anim && this.anim.name ? this.anim.name : 'idle';
    this.costume = costumeId || null;
    this.skin = ensureCostume(this.bank, this.characterId, this.costume);
    this.anim = new Animator(makePlayerAnims(this.characterId, this.skin));
    this.anim.play(curAnim, true);
  }

  /** Aktif oynanabilir karakteri günceller ve sprite/istatistikleri uyarlar. */
  setCharacter(charId) {
    const clean = CONFIG.CHARACTERS[charId] ? charId : 'rook';
    const curAnim = this.anim && this.anim.name ? this.anim.name : 'idle';
    this.characterId = clean;
    this.charDef = CONFIG.CHARACTERS[clean];
    this.costume = this.costumeOf ? this.costumeOf(clean) || null : null;
    this.skin = ensureCostume(this.bank, clean, this.costume);
    this.anim = new Animator(makePlayerAnims(clean, this.skin));
    this.anim.play(curAnim, true);
    this._recalcMaxHp();
    this.hp = Math.min(this.hp, this.maxHp);
  }

  // ---------------- Yükseltmeler ve Karakter Çarpanları ----------------

  get damageMult() {
    return (1 + P.UPGRADE_MELEE * this.upgrades.melee) * this.charDef.meleeMult * (this.hasSkill('power') ? SK.POWER_MULT : 1);
  }

  // ---------------- Yetenek Ağacı ----------------

  /** @param {string[]} nodes  SaveSystem.skillNodes(karakter) */
  setSkills(nodes) {
    this.skillSet = new Set(Array.isArray(nodes) ? nodes : []);
    this.airJumps = Math.min(this.airJumps, this.maxAirJumps);
    if (!this.hasSkill('ultimate')) this.rage = 0;
  }

  hasSkill(id) {
    return this.skillSet.has(id);
  }

  get maxAirJumps() {
    return P.MAX_AIR_JUMPS + (this.hasSkill('tripleJump') ? 1 : 0);
  }

  get rageFull() {
    return this.rage >= SK.RAGE_MAX;
  }

  /** Öfke barını doldurur (yalnızca ULTI açıksa). */
  addRage(amount) {
    if (!this.hasSkill('ultimate') || !(amount > 0) || this.ultiActive) return;
    const wasFull = this.rageFull;
    const mult = this.hasSkill('rageMaster') ? SK.RAGE_MASTER_GAIN : 1;
    this.rage = Math.min(SK.RAGE_MAX, this.rage + amount * mult);
    if (!wasFull && this.rageFull) bus.emit('player:rageFull', { x: this.cx, y: this.cy });
  }

  tryDashPunch() {
    if (!this.onGround || !this.hasSkill('dashPunch') || this.dashCd > 0) return false;
    if (!this.input.pressed('dash')) return false;
    this.input.consume('dash');
    this.sm.change('dashpunch');
    return true;
  }

  tryUltimate() {
    if (!this.hasSkill('ultimate') || this.sm.is('ultimate', 'hurt')) return false;
    this.input.consume('special');
    if (!this.rageFull) {
      bus.emit('player:rageNotReady', { rage: this.rage });
      return false;
    }
    this.sm.change('ultimate');
    return true;
  }

  /** ULTI vuruşu: dünya kutusuna tek adımlık saldırı kaynağı ekler. */
  ultiHit(def, box) {
    const src = new AttackInstance(this, def, this.team);
    src.damageMult = this.damageMult * (this.hasSkill('rageMaster') ? SK.RAGE_MASTER_DMG : 1);
    src.knockMult = this.knockMult;
    src.box = box;
    src.isUlti = true;
    this.pendingSources.push(src);
    return src;
  }

  endUltimate() {
    if (this.onGround) this.sm.change(this.dir !== 0 ? 'run' : 'idle');
    else this.sm.change('fall');
  }

  /** Kira Gölge Dansı: yakındaki canlı düşmanlar (uzaklığa göre), en fazla SHADOW_STRIKES vuruş. */
  findShadowTargets() {
    const list = (this.world && this.world.enemies) || [];
    const near = list
      .filter((e) => e.alive && !e.removed && Math.abs(e.cx - this.cx) < SK.SHADOW_RANGE && Math.abs(e.cy - this.cy) < 130)
      .sort((a, b) => Math.abs(a.cx - this.cx) - Math.abs(b.cx - this.cx));
    if (near.length === 0) return [];
    const out = [];
    for (let i = 0; i < SK.SHADOW_STRIKES; i++) out.push(near[i % near.length]);
    return out;
  }

  get knockMult() {
    return this.charDef.knockMult;
  }

  get rangedMult() {
    return 1 + P.UPGRADE_RANGED * this.upgrades.ranged;
  }

  get critChance() {
    return C.CRIT_CHANCE + this.charDef.critBonus + P.UPGRADE_CRIT * this.upgrades.crit;
  }

  get crouching() {
    return this.sm.is('crouch') || (this.sm.is('attack') && !!this.attack && !!this.attack.def.low);
  }

  tryCrouch() {
    if (!this.onGround || !this.input.down('down') || this.input.down('up')) return false;
    this.sm.change('crouch');
    return true;
  }

  _recalcMaxHp() {
    this.maxHp = Math.round((P.MAX_HP + P.UPGRADE_HP * this.upgrades.hp) * this.charDef.hpMult);
  }

  applyUpgrade(id) {
    if (!(id in this.upgrades)) return;
    this.upgrades[id]++;
    if (id === 'hp') {
      this._recalcMaxHp();
      this.hp = this.maxHp;
    }
    bus.emit('player:upgrade', { id, level: this.upgrades[id] });
  }

  healFull() {
    const before = this.hp;
    this.hp = this.maxHp;
    return this.hp - before;
  }

  exportProgress() {
    return {
      character: this.characterId,
      gold: this.gold,
      upgrades: { ...this.upgrades },
      ammo: { ...this.weapons.ammo },
      weaponIndex: this.weapons.index,
      hp: this.hp,
    };
  }

  importProgress(s) {
    if (!s) return;
    if (s.character && CONFIG.CHARACTERS[s.character]) {
      this.setCharacter(s.character);
    }
    if (Number.isFinite(s.gold)) this.gold = Math.max(0, Math.floor(s.gold));
    if (s.upgrades) {
      for (const k of Object.keys(this.upgrades)) {
        if (Number.isFinite(s.upgrades[k])) this.upgrades[k] = Math.max(0, Math.floor(s.upgrades[k]));
      }
    }
    this._recalcMaxHp();
    if (s.ammo) {
      for (const k of Object.keys(this.weapons.ammo)) {
        if (!Number.isFinite(s.ammo[k])) continue;
        this.weapons.ammo[k] = 0;
        this.weapons.add(k, Math.max(0, Math.floor(s.ammo[k])));
      }
    }
    if (Number.isFinite(s.weaponIndex)) this.weapons.index = s.weaponIndex % WEAPON_ORDER.length;
    this.hp = Number.isFinite(s.hp) ? Math.max(1, Math.min(this.maxHp, Math.round(s.hp))) : this.maxHp;
  }

  // ---------------- Eylem yardımcıları ----------------

  tryJumpOrDrop() {
    const input = this.input;
    if (!input.buffered('jump', P.JUMP_BUFFER)) return false;

    if (input.down('down') && this.onGround && this.physics.standingOnDroppable(this)) {
      input.consume('jump');
      this.dropTimer = P.DROP_TIME;
      this.onGround = false;
      this.platform = null;
      this.y += 1;
      this.vy = Math.max(this.vy, 40);
      this.coyote = 0;
      this.sm.change('fall');
      bus.emit('player:drop', { x: this.cx, y: this.bottom });
      return true;
    }

    if (this.onGround || this.coyote > 0 || this.inQuicksand > 0) {
      input.consume('jump');
      const fromSand = this.inQuicksand > 0;
      const vel = fromSand ? P.JUMP_VELOCITY * 0.95 : P.JUMP_VELOCITY;
      this.sm.change('jump', { velocity: vel });
      if (fromSand) {
        this.jumpCuttable = false;
        this.airJumps = this.maxAirJumps;
        this.airDashUsed = false;
        bus.emit('player:quicksandJump', { x: this.cx, y: this.bottom });
      }
      return true;
    }

    if (this.airJumps > 0 && input.pressed('jump')) {
      input.consume('jump');
      this.sm.change('doublejump');
      return true;
    }

    // Kira: çift zıplama harcandıktan sonra 3. kez Space'e basılırsa hava atılması (air-dash)
    if (this.charDef.airDash && !this.airDashUsed && this.airJumps <= 0 && input.pressed('jump')) {
      input.consume('jump');
      this.sm.change('airdash');
      return true;
    }
    return false;
  }

  /** Kira özel yeteneği: havada Shift veya hızlı çift yön (A-A / D-D) ile ileri atılma. */
  tryAirDash() {
    if (!this.charDef.airDash || this.onGround || this.airDashUsed) return false;
    if (this.input.pressed('dash') || this._airDashDoubleTap) {
      this._airDashDoubleTap = false;
      this.sm.change('airdash');
      return true;
    }
    return false;
  }

  tryGroundAttack() {
    if (!this.onGround) return false;
    if (this.tryDashPunch()) return true;
    if (!this.input.buffered('attack', 0.1)) return false;
    this.input.consume('attack');
    // Süpürme Tekmesi: eğilirken (S basılı, W basılı değil) J
    const low = this.hasSkill('sweep') && this.input.down('down') && !this.aimUp;
    this.sm.change('attack', { name: low ? 'sweep' : this.aimUp ? 'uppercut' : 'jab' });
    return true;
  }

  tryAirAttack() {
    if (this.onGround) return false;
    if (!this.input.pressed('attack')) return false;
    if (this.input.down('down')) {
      this.input.consume('attack');
      this.sm.change('slam');
      return true;
    }
    if (!this.airAttackUsed) {
      this.input.consume('attack');
      this.sm.change('flykick');
      return true;
    }
    return false;
  }

  tryShoot() {
    if (!this.input.pressed('shoot')) return false;
    if (this.weapons.canFire()) {
      this.sm.change('shoot');
      return true;
    }
    this.weapons.fire();
    return false;
  }

  // ---------------- Yakın dövüş silahı ----------------

  /** Silahı eline alır (dayanıklılık verilmezse tam dolu). Önceki silah çağıran tarafından bırakılmış olmalı. */
  giveMelee(id, dur) {
    if (!isMeleeId(id)) return false;
    const max = meleeStats(id).DURABILITY;
    this.melee = { id, dur: Math.max(1, Math.min(max, Math.round(dur ?? max))), max };
    bus.emit('melee:pickup', { id, x: this.cx, y: this.cy, dur: this.melee.dur, max });
    return true;
  }

  /** Silahı elden bırakır; { id, dur } döndürür (yoksa null). */
  dropMelee() {
    const m = this.melee;
    if (!m) return null;
    this.melee = null;
    bus.emit('melee:drop', { id: m.id, x: this.cx, y: this.cy, dur: m.dur });
    return { id: m.id, dur: m.dur };
  }

  /** Silahlı savuruş bir hedefe vurdu: savuruş başına bir dayanıklılık düşer, özel etki uygulanır. */
  onMeleeHit(tgt, hit) {
    const m = this.melee;
    const a = this.attack;
    if (!m || !a) return;
    const def = hit.def;
    if (def && def.slowTime > 0 && tgt && tgt.applySlow) tgt.applySlow(def.slowTime, def.slowMult);
    bus.emit('melee:hit', { id: m.id, x: hit.x, y: hit.y, dir: hit.dir, target: tgt, slowed: !!(def && def.slowTime > 0 && tgt && tgt.slowTime > 0) });
    if (a.durCharged) return;
    a.durCharged = true;
    m.dur--;
    if (m.dur <= 0) {
      this.melee = null;
      bus.emit('melee:break', { id: m.id, x: this.cx + this.facing * 12, y: this.y + 14, facing: this.facing });
    }
  }

  launchPad(power) {
    this.sm.change('jump', { velocity: power });
    this.jumpCuttable = false;
    this.airJumps = this.maxAirJumps;
    this.airAttackUsed = false;
    this.airDashUsed = false;
    this.coyote = 0;
  }

  onAirAttackHit() {
    this.vy = -210;
    this.vx = -this.facing * 60;
    this.airAttackUsed = false;
    this.sm.change('fall');
  }

  activeSources() {
    const out = [];
    if (this.attack && this.attack.box) out.push(this.attack);
    for (const s of this.pendingSources) out.push(s);
    return out;
  }

  clearPendingSources() {
    this.pendingSources.length = 0;
  }

  // ---------------- Hasar ----------------

  canBeHit() {
    return this.alive && this.invuln <= 0 && !this.ultiActive;
  }

  receiveHit(hit) {
    let fromX;
    if (hit.source && (hit.source.isProjectile || hit.def.radial)) fromX = hit.source.originX ?? hit.x - hit.dir * 10;
    else if (hit.attacker) fromX = hit.attacker.x + hit.attacker.w / 2;
    else fromX = this.cx - hit.dir;
    const def = hit.def || {};
    // Özel düşman vuruşları: kanca (çekme, sıçratmasız) ve şok dalgası (yerdeki oyuncuyu sersemletir)
    if (def.hook || def.playerStun) {
      const grounded = this.onGround;
      const ok = this.takeDamage(hit.damage, fromX, { knockY: 0 });
      if (ok && this.alive && !def.hook && def.playerStun && grounded) this.applyStun(def.playerStun, true);
      return ok;
    }
    return this.takeDamage(hit.damage, fromX, { knockY: Math.max(P.HURT_KNOCK_Y, Math.min(260, hit.knockY)) });
  }

  /** Sersemleme: girdi kilitli, yıldızlar döner (yalnız yerdeyken uygulanır; havadaki oyuncu etkilenmez). */
  applyStun(time, wasGrounded = false) {
    if (!this.alive || this.ultiActive || !(this.onGround || wasGrounded)) return false;
    this.stunTime = time;
    this.vx *= 0.3;
    this.sm.change('stun');
    bus.emit('player:stun', { x: this.cx, y: this.y, time });
    return true;
  }

  /** Kanca isabeti: oyuncu kancacıya doğru çekilir, yüzü ona döner, kısa süre kontrol kaybı. */
  startHook(hooker, opt = {}) {
    if (!this.alive || this.ultiActive) return false;
    this.hookTarget = hooker;
    this.hookPull = opt.pullSpeed ?? 210;
    this.hookMax = opt.maxTime ?? 0.9;
    this.hookStop = opt.stopDist ?? 22;
    this.hookRecover = opt.recover ?? 0.25;
    this.hookDone = null;
    this.invuln = Math.min(this.invuln, 0.3);   // sonraki yakın vuruş iyileşme süresine takılmasın
    this.vy = Math.min(this.vy, 0);
    this.sm.change('hooked');
    bus.emit('player:hooked', { x: this.cx, y: this.cy, hooker });
    return true;
  }

  /** Çekilme yönünde zemin var mı (kancacı oyuncuyu uçuruma çekmesin). */
  _groundAhead(dir) {
    const world = this.world;
    if (!world || !world.physics) return true;
    const px = this.cx + dir * 8;
    const py = this.bottom + 3;
    const L = world.level;
    const t = L.get(Math.floor(px / TILE), Math.floor(py / TILE));
    if (isSolid(t) || isOneWay(t)) return true;
    for (const pl of L.platforms) {
      if (pl.solid === false) continue;
      if (px >= pl.x && px <= pl.x + pl.w && py >= pl.y - 2 && py <= pl.y + 8) return true;
    }
    return false;
  }

  takeDamage(amount, fromX, opt = {}) {
    if (this.invuln > 0 || !this.alive || this.ultiActive) return false;
    // Çelik Deri: alınan tüm hasar azalır
    if (this.hasSkill('ironSkin')) amount = Math.max(1, Math.round(amount * SK.IRON_SKIN));
    this.hp = Math.max(0, this.hp - amount);
    this.invuln = P.HURT_IFRAMES;
    this.flashTimer = 0.08;
    this.addRage(amount * SK.RAGE_PER_HURT);
    // Süper Zırh (Titan): saldırı sırasında vurulunca sendelemez, saldırı kesilmez
    if (this.hp > 0 && this.hasSkill('superArmor') && this.sm.is('attack', 'dashpunch', 'slam', 'slamland')) {
      bus.emit('player:hurt', { amount, hp: this.hp, x: this.cx, y: this.cy, armored: true });
      return true;
    }
    const away = this.cx < fromX ? -1 : 1;
    this.vx = away * P.HURT_KNOCK_X;
    this.vy = -(opt.knockY ?? P.HURT_KNOCK_Y);
    this.onGround = false;
    this.platform = null;
    this.airJumps = this.maxAirJumps;
    this.airDashUsed = false;
    this.sm.change('hurt');
    bus.emit('player:hurt', { amount, hp: this.hp, x: this.cx, y: this.cy });
    if (this.hp <= 0) {
      this.alive = false;
      bus.emit('player:dead', { x: this.cx, y: this.cy });
    }
    return true;
  }

  respawnAtSafe() {
    this.teleport(this.lastSafe.x, this.lastSafe.y);
    this.platform = null;
    this.invuln = Math.max(this.invuln, P.HURT_IFRAMES);
    this.sm.change('fall');
  }

  respawn(x, y) {
    this.teleport(x, y);
    this.hp = this.maxHp;
    this.alive = true;
    this.invuln = P.HURT_IFRAMES;
    this.airJumps = this.maxAirJumps;
    this.airDashUsed = false;
    this.platform = null;
    this.lastSafe = { x, y };
    this.sm.change('idle');
  }

  // ---------------- Güncelleme ----------------

  /** Geçici güç ver (aynı güç tekrar alınırsa süre baştan başlar). Döner: süre (sn). */
  addPower(id) {
    const def = CONFIG.POWERUPS.TYPES[id];
    if (!def) return 0;
    this.powers[id] = def.TIME;
    bus.emit('power:collect', { id, x: this.cx, y: this.cy, time: def.TIME });
    return def.TIME;
  }

  hasPower(id) {
    return (this.powers[id] || 0) > 0;
  }

  _tickPowers(dt) {
    for (const id of Object.keys(this.powers)) {
      const left = this.powers[id] - dt;
      if (left <= 0) {
        delete this.powers[id];
        bus.emit('power:end', { id });
      } else this.powers[id] = left;
    }
  }

  update(dt, world) {
    this.input = world.input;
    this.physics = world.physics;
    this.world = world;
    const input = world.input;

    this.savePrev();
    this.tickTimers(dt);
    this.weapons.update(dt);
    this._tickPowers(dt);
    if (this.dashCd > 0) this.dashCd = Math.max(0, this.dashCd - dt);

    // Ardıl gölge izleri (Kira air-dash)
    if (this.ghosts.length > 0) {
      for (const g of this.ghosts) g.life -= dt;
      this.ghosts = this.ghosts.filter((g) => g.life > 0);
    }

    // Havada hızlı çift yön basışı algılama (Kira air-dash alternatifi)
    this._airDashDoubleTap = false;
    if (this._tapTimer > 0) this._tapTimer -= dt;
    if (this.alive && this.charDef.airDash) {
      const pressedDir = input.pressed('right') ? 1 : input.pressed('left') ? -1 : 0;
      if (pressedDir !== 0) {
        if (!this.onGround && this._tapTimer > 0 && this._tapDir === pressedDir) {
          this._airDashDoubleTap = true;
          this._tapTimer = 0;
        } else {
          this._tapDir = pressedDir;
          this._tapTimer = 0.24;
        }
      }
    }

    this.dir = this.alive ? input.axisX() : 0;
    this.aimUp = input.down('up');
    this.inQuicksand = this.alive && world.hazards && world.hazards.inQuicksand ? world.hazards.inQuicksand(this) : 0;
    this.inLowGrav = !!(this.alive && world.hazards && world.hazards.inLowGravity && world.hazards.inLowGravity(this));

    if (this.onGround) {
      this.coyote = P.COYOTE_TIME;
      this.airJumps = this.maxAirJumps;
      this.airAttackUsed = false;
      this.airDashUsed = false;
    } else if (this.inQuicksand > 0) {
      this.airJumps = this.maxAirJumps;
      this.airAttackUsed = false;
      this.airDashUsed = false;
    } else {
      this.coyote = Math.max(0, this.coyote - dt);
    }

    // Taşınan varil: yumruk tuşu fırlatır (silahlı / kombo saldırısı yerine)
    if (this.alive && this.carry && world.env && input.pressed('attack') && this.sm.is('idle', 'run', 'land', 'jump', 'doublejump', 'fall', 'crouch')) {
      input.consume('attack');
      world.env.throwBarrel(this);
    }
    if (this.alive && input.pressed('swap')) this.weapons.swap();
    if (this.alive && input.pressed('special')) this.tryUltimate();

    this.sm.update(dt);

    if (this.jumpCuttable && !input.down('jump') && this.vy < 0) {
      this.vy *= P.JUMP_CUT_MULT;
      this.jumpCuttable = false;
    }
    if (this.vy >= 0) this.jumpCuttable = false;

    const attacking = this.sm.is('attack', 'slamland', 'dashpunch');
    const airDashing = this.sm.is('airdash', 'ultimate');
    if (this.dir !== 0 && this.moveLock > 0 && !attacking && !this.sm.is('flykick', 'shoot', 'airdash', 'ultimate')) {
      this.facing = this.dir;
    }
    if (!airDashing) {
      const onIce = this.onGround && this.onIce;
      const charSpd = this.charDef.speedMult;
      const speedMult = charSpd * (this.powers.wind > 0 ? CONFIG.POWERUPS.WIND_SPEED : 1) * (onIce ? P.ICE_SPEED_MULT : 1) * (this.inQuicksand > 0 ? P.QUICKSAND_SLOW : 1) * (this.carry ? CONFIG.ENV_PROPS.BARREL.CARRY_SPEED : 1);
      const target = this.dir * P.RUN_SPEED * speedMult * this.moveLock;
      let accel;
      if (this.inQuicksand > 0) accel = 900;
      else if (onIce) accel = this.dir !== 0 ? P.ICE_ACCEL * charSpd : P.ICE_DECEL;
      else if (this.onGround) accel = this.dir !== 0 ? P.GROUND_ACCEL * charSpd : P.GROUND_DECEL;
      else accel = this.dir !== 0 ? P.AIR_ACCEL * charSpd : P.AIR_DECEL;
      if (attacking) accel = onIce ? 260 : 700;
      if (this.sm.is('flykick')) accel = 200;
      if (this.sm.is('hurt')) accel = P.AIR_DECEL * 0.5;
      const crouching = this.sm.is('crouch');
      if (crouching) accel = onIce ? P.ICE_DECEL * 0.85 : P.GROUND_DECEL;
      if (!this.sm.is('hooked')) {
        this.vx = approach(this.vx, this.sm.is('hurt', 'stun') || attacking || crouching ? 0 : target, accel * dt);
      }
    }

    const apexHold = input.down('jump') && this.sm.is('jump', 'doublejump', 'fall');
    if ((!this.sm.is('slam') || this.sm.time < SLAM_WINDUP) && !airDashing) {
      this.applyGravity(dt, apexHold);
    }
    if (this.inQuicksand > 0 && this.vy > -10) {
      this.vy = Math.min(this.vy, P.QUICKSAND_SINK);
    }

    let carryDx = 0;
    if (this.platform && this.onGround) {
      carryDx = this.platform.dx;
      this.y += this.platform.dy;
    }
    if (this.alive && world.hazards && world.hazards.pushDx) carryDx += world.hazards.pushDx(this, dt, true);

    const preVy = this.vy;
    world.physics.move(this, dt, world.level.platforms, carryDx);

    if (this.onGround && !this.wasOnGround) this._onLand(preVy);
    if (!this.onGround && this.wasOnGround && this.sm.is('idle', 'run', 'land', 'attack', 'slamland', 'crouch', 'dashpunch')) {
      this.sm.change('fall');
    }

    if (this.attack && this.attack.box) {
      const def = this.attack.def;
      this.attack.box = boxToWorld(this, def.box, !!def.centered);
    }

    this.lookingUp = this.aimUp && this.onGround && this.dir === 0 && this.sm.is('idle');

    if (world.physics.standingOnSafeGround(this)) {
      this.lastSafe.x = this.x;
      this.lastSafe.y = this.y;
    }

    if (this.alive && world.hazards) {
      const hz = world.hazards.check(this.hurtbox());
      if (hz) this._onHazard(hz);
    }

    this.anim.update(dt);
  }

  _onLand(impactVy) {
    bus.emit('player:land', { x: this.cx, y: this.bottom, vy: impactVy });
    if (this.sm.is('slam')) {
      this.sm.change('slamland');
      return;
    }
    if (this.sm.is('jump', 'doublejump', 'fall', 'flykick', 'shoot', 'airdash')) {
      if (impactVy >= P.HARD_LAND_VY) this.sm.change('land');
      else this.sm.change(this.dir !== 0 ? 'run' : 'idle');
    }
  }

  _onHazard(hz) {
    if (hz.type === 'pit') {
      this.hp = Math.max(0, this.hp - P.PIT_DAMAGE);
      bus.emit('player:hurt', { amount: P.PIT_DAMAGE, hp: this.hp, x: this.cx, y: this.cy, pit: true });
      if (this.hp <= 0) {
        this.alive = false;
        bus.emit('player:dead', { x: this.cx, y: this.cy });
        return;
      }
      this.respawnAtSafe();
      bus.emit('player:respawn', { x: this.x, y: this.y });
    } else if (hz.type === 'spike') {
      this.takeDamage(P.SPIKE_DAMAGE, hz.x, { knockY: P.SPIKE_BOUNCE });
    } else if (hz.type === 'acid') {
      if (this.takeDamage(P.ACID_DAMAGE, hz.x, { knockY: P.ACID_BOUNCE })) {
        this.vx *= 0.5;
        bus.emit('player:acid', { x: this.cx, y: this.bottom });
      }
    } else if (hz.type === 'beam') {
      if (this.takeDamage(P.BEAM_DAMAGE, hz.x, { knockY: 150 })) {
        bus.emit('player:beam', { x: this.cx, y: this.cy });
      }
    } else if (hz.type === 'laser') {
      if (this.takeDamage(P.LASER_DAMAGE, hz.x, { knockY: 170 })) {
        bus.emit('player:laser', { x: this.cx, y: this.cy });
      }
    } else if (hz.type === 'quicksand') {
      if (this.takeDamage(P.QUICKSAND_DAMAGE, hz.x, { knockY: P.QUICKSAND_BOUNCE })) {
        this.vx *= 0.4;
        bus.emit('player:quicksand', { x: this.cx, y: this.bottom });
      }
    } else if (hz.type === 'icicle') {
      if (this.takeDamage(P.ICICLE_DAMAGE, hz.x, { knockY: 160 })) {
        bus.emit('player:icicle', { x: this.cx, y: this.cy });
      }
    } else if (hz.type === 'flame') {
      if (this.takeDamage(P.FLAME_DAMAGE, hz.x, { knockY: 210 })) {
        bus.emit('player:flame', { x: this.cx, y: this.cy });
      }
    } else if (hz.type === 'acidDrop') {
      if (this.takeDamage(P.ACID_DROP_DAMAGE, hz.x, { knockY: 150 })) {
        bus.emit('player:acid', { x: this.cx, y: this.cy });
      }
    } else if (hz.type === 'crush') {
      if (this.takeDamage(P.CRUSH_DAMAGE, hz.x, { knockY: 140 })) {
        this.vx = (this.cx < hz.x ? -1 : 1) * 190;
        bus.emit('player:crushed', { x: this.cx, y: this.cy });
      }
    }
  }

  hurtbox() {
    if (this.crouching) {
      const cut = P.CROUCH_CUT;
      return { x: this.x + 1, y: this.y + cut, w: this.w - 2, h: this.h - cut };
    }
    return { x: this.x + 1, y: this.y + 2, w: this.w - 2, h: this.h - 2 };
  }

  hitboxes() {
    return this.activeSources().map((s) => s.box);
  }

  render(r, alpha) {
    // Kira hava atılması ardıl gölgeleri
    for (const g of this.ghosts) {
      const gSpr = this.bank.get(g.frame);
      if (!gSpr) continue;
      const gFlip = g.facing < 0;
      r.setAlpha(Math.min(1, g.life / 0.18) * 0.48);
      r.circle(g.x + this.w / 2, g.y + this.h / 2, 10, g.color || PAL.kiraTrim);
      r.sprite(gSpr.get(gFlip, false), g.x + this.w / 2 - (gFlip ? gSpr.w - gSpr.ox : gSpr.ox), g.y + this.h - (gSpr.oy + 1));
    }
    r.setAlpha(1);

    // ULTI: Kira gölge dansında görünmez; diğerlerinde karakter renginde nabız atan aura
    if (this.ultiHidden) return;
    if (this.ultiActive) {
      const pulse = 0.25 + 0.15 * Math.sin(this.sm.time * 40);
      r.setAlpha(pulse);
      r.circle(this.cx, this.cy, 15, GHOST_COLOR[this.characterId] || PAL.white);
      r.setAlpha(pulse * 0.8);
      r.circle(this.cx, this.cy, 9, PAL.white);
      r.setAlpha(1);
    }

    if (this.invuln > 0 && !this.sm.is('hurt', 'stun', 'hooked') && Math.floor(this.invuln * 16) % 2 === 0) return;
    const spr = this.bank.get(this.anim.frame);
    const flip = this.facing < 0;
    const img = spr.get(flip, this.flashTimer > 0);
    const x = this.ix(alpha) + this.w / 2 - (flip ? spr.w - spr.ox : spr.ox);
    const y = this.iy(alpha) + this.h - (spr.oy + 1);
    // F5: bölüm sonu kapısında solarak içeri girer (LevelScene.fadeAlpha ayarlar)
    r.sprite(img, x, y, false, this.fadeAlpha ?? 1);
    if (this.melee && this.alive && !this.sm.is('ultimate')) this._drawMelee(r, alpha);
    // Sersemleme: başın üstünde dönen yıldızlar
    if (this.sm.is('stun') && this.alive) {
      const cx = Math.round(this.ix(alpha) + this.w / 2);
      const cy = Math.round(this.iy(alpha) - 3);
      const t = this.sm.time * 7;
      for (let i = 0; i < 3; i++) {
        const a = t + (i * Math.PI * 2) / 3;
        const sx = Math.round(cx + Math.cos(a) * 7);
        const sy = Math.round(cy + Math.sin(a) * 2);
        r.rect(sx - 1, sy, 3, 1, ENEMY_PAL.stunStar);
        r.rect(sx, sy - 1, 1, 3, ENEMY_PAL.stunStar);
      }
    }
  }

  /** Elde tutulan yakın dövüş silahı: oyuncu karesine göre prosedürel çizilir; savuruşta açı animasyonu. */
  _drawMelee(r, alpha) {
    const m = this.melee;
    const st = meleeStats(m.id);
    const f = this.facing >= 0 ? 1 : -1;
    const cx = this.ix(alpha) + this.w / 2;
    const top = this.iy(alpha);
    let ang = -0.75 + (this.sm.is('run') ? Math.sin(this.sm.time * 16) * 0.12 : 0);
    let ext = 0;
    const a = this.attack;
    if (this.sm.is('attack') && a && a.def.weapon) {
      const t = this.sm.time * this.charDef.atkSpeedMult;
      ang = meleePose(a.def, t);
      ext = t >= a.def.active[0] && t <= a.def.active[1] ? 3 : 0;
    }
    // Silah, çizilen karedeki ÖN elin gerçek konumundan tutulur (yürüme / zıplama / vuruş pozlarıyla birlikte oynar).
    // Pozu olmayan karelerde (takla) eski sabit noktaya düşülür.
    const hand = playerHandOffset(this.anim.frame);
    if (hand) {
      const bottom = top + this.h;
      const hx = f > 0 ? cx + hand.dx + 0.5 : cx - hand.dx - 0.5;
      drawMelee(r, m.id, Math.round(hx + f * ext), Math.round(bottom + hand.dy - 0.5), ang, f, st.LEN);
    } else {
      drawMelee(r, m.id, cx + f * (6 + ext), top + 14 + (this.crouching ? 6 : 0), ang, f, st.LEN);
    }
  }

  debugLines() {
    const a = this.attack;
    return [
      `CHAR ${this.characterId.toUpperCase()}  STATE ${this.sm.current.toUpperCase()} ${this.sm.time.toFixed(2)}  ANIM ${this.anim.name}:${this.anim.index}`,
      `POS ${this.x.toFixed(1)},${this.y.toFixed(1)}  VEL ${this.vx.toFixed(0)},${this.vy.toFixed(0)}`,
      `GROUND ${this.onGround ? this.groundType : '-'}  COYOTE ${this.coyote.toFixed(2)}  AIRJ ${this.airJumps}`,
      `HP ${this.hp}/${this.maxHp}  INV ${this.invuln.toFixed(2)}  AIMUP ${this.aimUp ? 1 : 0}`,
      `ATK ${a ? a.def.name + (a.box ? ' ACTIVE' : '') + ' HITS ' + a.hits : '-'}`,
    ];
  }
}
