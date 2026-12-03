// Ara Boss (Bölüm 4 sonu): BÜYÜK KALKANLI ŞAMPİYON
// Kalkanlı İri Yarı'nın güçlendirilmiş hali (aynı yapay zeka, büyük gövde, altın kule kalkanı).
// - Önden gelen hafif vuruşları ve mermileri bloklar; kalkanı kırmak için arkadan vur,
//   W+J aparkat, 3. kombo tekmesi veya ground slam (breaksGuard).
// - Kendi can barı: HUD boss barını kullanır (isBoss, name, phase, displayHp).
// - Faz 2 (%50 altı) ÖFKE: daha hızlı yürür ve hücum eder, saldırılar arası bekleme kısalır;
//   her omuz hücumunun sonunda (duvara çarpsa da) kalkanını yere vurup iki yana şok dalgası gönderir.
// - Yenilince 'boss:defeated' yayar → bölüm tamamlanır.

import { Brute } from './Brute.js';
import { SHOCKWAVE } from './Boss.js';
import { bus } from '../../core/EventBus.js';
import { CONFIG } from '../../config.js';

const C = CONFIG.COMBAT;

const PUNCH = {
  name: 'championPunch', damage: 15, box: { fx: 4, fy: 8, w: 26, h: 18 },
  active: [0.02, 0.16], total: 0.55,
  knockX: 260, knockY: 220, stun: 0.45, hitstop: C.HITSTOP_FINISHER, shake: 0.45, heavy: true,
};

const CHARGE_TIME = 1.05;
const CHARGE = {
  name: 'championCharge', damage: 13, box: { fx: 0, fy: 2, w: 22, h: 36 },
  active: [0, CHARGE_TIME], total: CHARGE_TIME,
  knockX: 280, knockY: 240, stun: 0.45, hitstop: C.HITSTOP_HEAVY, shake: 0.4, heavy: true,
};

// Faz 2 ayarları
const RAGE = Object.freeze({ speed: 42, chargeSpeed: 235, cdMult: 0.65, punchWindup: 0.5, chargeWindup: 0.6 });

export class Champion extends Brute {
  constructor(x, groundY, bank) {
    super(x, groundY, bank, {
      cfg: {
        type: 'champion', w: 24, h: 40, hp: 420, speed: 32, sprite: 'champion',
        gold: [40, 60], healChance: 1, ammoChance: 1,
        knockMult: 0.15, launchMult: 0.45, stunMult: 0.45, aggroRange: 9999, hpBar: false, spawnTime: 0.5,
        nav: { cooldown: 1.4, airSpeed: 110, range: 80 },
      },
      tune: {
        punch: PUNCH, charge: CHARGE,
        punchWindup: 0.6, chargeWindup: 0.7,
        chargeSpeed: 200, chargeTime: CHARGE_TIME,
        guardBreakTime: 1.25, turnDelay: 0.32, cdMult: 0.85,
      },
    });
    this.isBoss = true;
    this.name = 'BUYUK KALKANLI SAMPIYON';
    this.phase = 1;
    this.displayHp = this.hp;
    this.introDone = false;
    this.aggro = true;
    this._prevState = 'spawn';
  }

  /** Doğduktan sonra bir kez giriş: boss bandı + boss müziği (LevelScene 'boss:intro' dinler). */
  recover() {
    if (!this.introDone) {
      this.introDone = true;
      bus.emit('boss:intro', { boss: this });
    }
    super.recover();
  }

  receiveHit(hit) {
    const res = super.receiveHit(hit);
    if (res && this.alive && this.phase === 1 && this.hp <= this.maxHp * 0.5) this._enrage();
    return res;
  }

  _enrage() {
    this.phase = 2;
    this.cfg = { ...this.cfg, speed: RAGE.speed };
    Object.assign(this.tune, {
      chargeSpeed: RAGE.chargeSpeed, cdMult: RAGE.cdMult,
      punchWindup: RAGE.punchWindup, chargeWindup: RAGE.chargeWindup,
    });
    bus.emit('boss:phase2start', { boss: this, x: this.cx, y: this.cy });
    bus.emit('boss:phase2', { boss: this, x: this.cx, y: this.cy });
  }

  die(hit) {
    super.die(hit);
    bus.emit('boss:defeated', { boss: this, x: this.cx, y: this.cy });
  }

  update(dt, world) {
    super.update(dt, world);
    this.displayHp += (this.hp - this.displayHp) * Math.min(1, dt * 3);
    // Faz 2: hücum bitince (normal bitiş veya duvara çarpma) kalkan yere vurulur → iki yana şok dalgası
    const st = this.sm.current;
    const chargeEnded = this._prevState === 'charge' && (st === 'recover' || st === 'stagger');
    if (this.alive && this.phase === 2 && chargeEnded) {
      for (const dir of [-1, 1]) {
        world.projectiles.spawn(SHOCKWAVE, this.cx + dir * 16, this.bottom - 6, dir, 'enemy', this);
      }
      bus.emit('enemy:stomp', { enemy: this, x: this.cx, y: this.bottom });
      bus.emit('boss:slam', { x: this.cx, y: this.bottom });
    }
    this._prevState = st;
  }
}
