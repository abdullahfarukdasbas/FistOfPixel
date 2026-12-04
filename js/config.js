// FIST OF PIXEL — merkezi yapılandırma.
// Dengeleme sayıları burada tutulur; kod içine sabit gömülmez.

export const CONFIG = Object.freeze({
  TITLE: 'FIST OF PIXEL',
  VERSION: '1.0.0',

  // İç (mantıksal) çözünürlük — ekrana tam sayı katlarıyla büyütülür
  VIEW_W: 384,
  VIEW_H: 216,

  // Sabit adımlı döngü
  LOOP: Object.freeze({
    STEP: 1 / 60,          // simülasyon adımı (saniye)
    MAX_FRAME: 0.1,        // bundan uzun kare = takılma: telafi edilmez, tek adım ilerlenir
    MAX_STEPS: 6,          // spiral-of-death koruması: kare başına en fazla adım
  }),

  // Girdi zamanlamaları (saniye)
  INPUT: Object.freeze({
    BUFFER_TIME: 0.12,     // jump buffer / saldırı tamponu
    GAMEPAD_DEADZONE: 0.35,
  }),

  // Tuş atamaları: eylem -> KeyboardEvent.code listesi.
  // ÖNEMLİ: W / Yukarı Ok yalnızca yön (aparkat vb.) içindir; zıplama Space (alternatif: Z).
  // Alternatif düzen: Z = zıplama, X = saldırı, C = atış.
  KEYS: Object.freeze({
    left:    ['ArrowLeft', 'KeyA'],
    right:   ['ArrowRight', 'KeyD'],
    up:      ['ArrowUp', 'KeyW'],
    down:    ['ArrowDown', 'KeyS'],
    jump:    ['Space', 'KeyZ'],
    attack:  ['KeyJ', 'KeyX'],
    shoot:   ['KeyK', 'KeyC'],
    swap:    ['KeyL', 'KeyV'],
    dash:    ['ShiftLeft', 'ShiftRight'],
    special: ['KeyE', 'KeyI'],   // Yetenek Ağacı: Öfke barı dolunca ULTI
    pause:   ['Escape', 'KeyP'],
    confirm: ['Enter', 'Space', 'KeyJ', 'KeyX'],
    back:    ['Escape', 'Backspace'],
    retry:   ['KeyR'],
    debug:   ['F3'],
    mute:    ['KeyM'],
    crt:     ['F4'],
    nightmare: ['KeyN'],   // Bölüm Seç: HIKAYE <-> KABUS
  }),

  // Standart gamepad eşlemesi (buton indeksleri)
  PAD: Object.freeze({
    jump:    [0],          // A / Çarpı
    attack:  [2],          // X / Kare
    shoot:   [1],          // B / Daire
    swap:    [3],          // Y / Üçgen
    dash:    [4],          // LB: hava atılması / Hücum Yumruğu
    special: [5],          // RB: ULTI
    pause:   [9],          // Start
    confirm: [0, 9],
    back:    [1, 8],
    nightmare: [4],        // Bölüm Seç: LB = HIKAYE / KABUS
    left:    [14],
    right:   [15],
    up:      [12],
    down:    [13],
  }),

  // Zorluk (kullanıcı geri bildirimi: "oyun genel olarak kolay"). Uyarı (telegraph) süreleri
  // değiştirilmedi — oyun adil kalır; düşmanlar daha sert vurur, daha dayanıklıdır ve daha sık saldırır.
  DIFFICULTY: Object.freeze({
    ENEMY_DAMAGE: 1.4,     // tüm düşman/boss saldırı ve mermi hasarı çarpanı
    ENEMY_HP: 1.3,         // sıradan düşman canı çarpanı
    BOSS_HP: 1.2,          // boss / ara boss canı çarpanı
    ENEMY_COOLDOWN: 0.7,   // sıradan düşmanların saldırılar arası bekleme çarpanı
    BOSS_COOLDOWN: 0.85,   // boss'ların saldırılar arası bekleme çarpanı
    MAX_ATTACKERS: 3,      // aynı anda saldırabilen düşman sayısı (eskiden 2)
    HEAL_DROP: 0.6,        // düşmanlardan can (elma/tavuk) düşme ihtimali çarpanı
  }),

  // F5 boss dengesi (kullanıcı: "son bossa kadar bosslar çok kolay, son boss inanılmaz zor").
  // DIFFICULTY çarpanlarının ÜSTÜNE boss başına: can · saldırılar arası bekleme · verdiği hasar.
  // İkinci tur (kullanıcı: "son boss'a kadar olanları biraz daha artır, son boss'u azalt"; bu NORMAL mod).
  BOSS_TUNING: Object.freeze({
    boss: Object.freeze({ hp: 1.5, cooldown: 0.74, damage: 1.22 }),      // Demir Komutan (Bölüm 2)
    champion: Object.freeze({ hp: 1.6, cooldown: 0.74, damage: 1.22 }),  // Kalkanlı Şampiyon (Bölüm 4)
    emperor: Object.freeze({ hp: 1.38, cooldown: 0.78, damage: 1.18 }),  // Siber İmparator (Bölüm 8)
    shadow: Object.freeze({ hp: 1.45, cooldown: 0.78, damage: 1.18 }),   // Gölge Suikastçı (Bölüm 12)
    omega: Object.freeze({ hp: 0.66, cooldown: 1.45, damage: 0.6 }),     // Omega Çekirdek (final)
    // Mini ara bosslar (zorluk modu çarpanları BOSS_HP / BOSS_COOLDOWN / ENEMY_DAMAGE üstüne biner)
    snowcart: Object.freeze({ hp: 1.15, cooldown: 0.85, damage: 1.1 }),  // Kar Arabalı Komutan (Buzul)
    cranebot: Object.freeze({ hp: 1.25, cooldown: 0.85, damage: 1.1 }),  // Vinç Operatörü Robot (Liman)
    foreman: Object.freeze({ hp: 1.3, cooldown: 0.85, damage: 1.1 }),    // Ustabaşı (Fabrika)
  }),

  // Zorluk modları (ana menü → ZORLUK; kayıtta settings.difficulty). Normal = yukarıdaki DIFFICULTY + BOSS_TUNING.
  // Değerler DIFFICULTY çarpanlarının ÜSTÜNE çarpılır; MAX_ATTACKERS mutlak sayıdır.
  // TIMER: geri sayım süresi · CHASE: kovalamaca (çığ, lav, su...) hızı.
  DIFFICULTY_ORDER: Object.freeze(['easy', 'normal', 'hard', 'extreme']),
  DIFFICULTY_MODES: Object.freeze({
    easy: Object.freeze({
      label: 'KOLAY', desc: 'DUSMANLAR YUMUSAK, BOL CAN',
      ENEMY_DAMAGE: 0.6, ENEMY_HP: 0.75, BOSS_HP: 0.72, ENEMY_COOLDOWN: 1.35, BOSS_COOLDOWN: 1.3,
      HEAL_DROP: 1.7, MAX_ATTACKERS: 2, TIMER: 1.35, CHASE: 0.85,
    }),
    normal: Object.freeze({
      label: 'NORMAL', desc: 'DENGELI MACERA',
      ENEMY_DAMAGE: 1, ENEMY_HP: 1, BOSS_HP: 1, ENEMY_COOLDOWN: 1, BOSS_COOLDOWN: 1,
      HEAL_DROP: 1, MAX_ATTACKERS: 3, TIMER: 1, CHASE: 1,
    }),
    hard: Object.freeze({
      label: 'ZOR', desc: 'SERT VURUSLAR, AZ CAN',
      ENEMY_DAMAGE: 1.3, ENEMY_HP: 1.25, BOSS_HP: 1.25, ENEMY_COOLDOWN: 0.85, BOSS_COOLDOWN: 0.88,
      HEAL_DROP: 0.7, MAX_ATTACKERS: 4, TIMER: 0.88, CHASE: 1.1,
    }),
    extreme: Object.freeze({
      label: 'EKSTREM', desc: 'YALNIZCA USTALAR ICIN',
      ENEMY_DAMAGE: 1.7, ENEMY_HP: 1.55, BOSS_HP: 1.5, ENEMY_COOLDOWN: 0.7, BOSS_COOLDOWN: 0.75,
      HEAL_DROP: 0.45, MAX_ATTACKERS: 5, TIMER: 0.78, CHASE: 1.2,
    }),
  }),

  // Özellik 10: KÂBUS kampanyası (hikâye sonrası). Seçili zorluk modunun ÜSTÜNE çarpılır (diff() içinde).
  // MAX_ATTACKERS_ADD mutlak sayıya eklenir; EXTRA_ENEMIES her dalgaya eklenen ekstra (sıradan) düşman sayısıdır.
  NIGHTMARE: Object.freeze({
    ENEMY_HP: 1.4, ENEMY_DAMAGE: 1.35, ENEMY_COOLDOWN: 0.8,
    BOSS_HP: 1.35, BOSS_COOLDOWN: 0.85,
    HEAL_DROP: 0.6, TIMER: 0.9, CHASE: 1.1,
    MAX_ATTACKERS_ADD: 1,
    EXTRA_ENEMIES: 1,
    EXTRA_TYPES: Object.freeze(['thug', 'gunner', 'brute', 'ninja', 'bomber', 'drone', 'shieldbearer', 'volatile', 'hooker']),
    EXTRA_DELAY: 0.7,           // ekstra düşmanın dalga içi gecikmesi (sn)
    CONQUER_GOLD: 1500,         // Kâbus ilk kez fethedilince verilen altın
  }),

  // Özellik 9: gizli bonus bölümler (Kısım başına 24 kristal gerekir)
  BONUS: Object.freeze({
    CRYSTALS_NEEDED: 24,
    GOLD: Object.freeze({ bonus1: 300, bonus2: 400 }),   // ilk tamamlama altın ödülü
    STAR_GOLD: 80,              // bonus bölümde 2. yıldız: bu kadar altın topla
    RAIN_MAX: 70,             // Altın Hazine Odası: yağan altın sayısı üst sınırı
  }),

  // F5 denge: bölüm tasarımı mekaniklerinin ayarları tek yerde (sayaçlar, kovalamaca hızları, vur-kaç)
  LEVEL_TUNING: Object.freeze({
    TIMER: Object.freeze({ harbor: 200, omega: 240 }),          // geri sayım (sn)
    CHASE: Object.freeze({                                      // px/sn; maxSpeed: oyuncu çok öndeyken yetişme hızı
      train: Object.freeze({ speed: 64, maxSpeed: 140, damage: 25 }),
      desert: Object.freeze({ speed: 70, maxSpeed: 150, damage: 25 }),
      glacier: Object.freeze({ speed: 92, maxSpeed: 150, damage: 30 }),
      harbor: Object.freeze({ speed: 26, maxSpeed: 90, damage: 20 }),
      volcano: Object.freeze({ speed: 30, maxSpeed: 95, damage: 22 }),
    }),
    STRIKE: Object.freeze({ hp: 120, life: 8, fleeAt: 0.6 }),  // vur-kaç suikastçı: can, süre, kaçış can oranı
    BILLBOARD_DAMAGE: 18,                                       // devrilen pano (zorluk çarpanıyla)
    BALCONY_DAMAGE: 16,                                         // İmparator balkon taraması
  }),

  // Düşman çeşitliliği: Zırhlı Kalkancı, Patlayan, Kancacı (süreler sn, mesafeler px, hasarlar taban değer;
  // zorluk çarpanı ENEMY_DAMAGE / ENEMY_HP / ENEMY_COOLDOWN mevcut akıştan geçer)
  ENEMIES_EXTRA: Object.freeze({
    SHIELDBEARER: Object.freeze({
      HP: 80, SPEED: 26, W: 16, H: 32,
      FRONT_MULT: 0.2,           // önden gelen hafif vuruş / mermi hasarı çarpanı (en az 1 hasar)
      TURN_DELAY: 0.4,           // oyuncu arkasına geçince dönme gecikmesi (arkadan vurma penceresi)
      WINDUP: 0.6,               // kalkanı kaldırma (telegraph)
      SLAM_DAMAGE: 9, SLAM_STUN: 1.0,
      WAVE_SPEED: 170, WAVE_RANGE: 104, WAVE_H: 8,
      SLAM_RECOVER: 0.6,         // kalkan yerdeyken önden savunmasız
      STAGGER: 1.3,              // kalkan kırılınca sersemleme
      TRIGGER_RANGE: 84,
      COOLDOWN: [2.2, 3.2],
    }),
    VOLATILE: Object.freeze({
      HP: 24, SPEED: 66, W: 10, H: 26,
      FUSE: 0.7,                 // ölümden patlamaya geri sayım
      BLAST_RADIUS: 38,          // patlama kutusunun yarı genişliği
      BLAST_DMG_PLAYER: 16, BLAST_DMG_ENEMY: 30,
      SHAKE_WINDUP: 0.4, BUMP_DAMAGE: 5, REACH: 22,
      COOLDOWN: [1.4, 2.2],
    }),
    HOOKER: Object.freeze({
      HP: 36, SPEED: 36, W: 10, H: 26,
      MIN_RANGE: 70, MAX_RANGE: 150,
      WINDUP: 0.7,               // kolu savurma (telegraph)
      HOOK_SPEED: 280, HOOK_LEN: 160, RETRACT_SPEED: 420, HOOK_DAMAGE: 4,
      PULL_SPEED: 210, PULL_MAX: 0.9, CONTROL_LOSS: 0.25, STOP_DIST: 16,
      PUNCH_WINDUP: 0.3, PUNCH_DAMAGE: 8,
      COOLDOWN: [2.2, 3.0],
    }),
  }),

  // Mini ara bosslar (Buzul / Liman / Fabrika): süreler sn, mesafeler px, hasarlar taban değer (zorluk + BOSS_TUNING üstüne biner).
  // Her saldırının uyarısı (WINDUP / WARN) en az 0,5 sn; faz 2 = can %50 altı.
  MINI_BOSSES: Object.freeze({
    PHASE2_AT: 0.5,             // can oranı: bunun altında faz 2
    INTRO_TIME: 1.1,            // doğuş sonrası yenilmez giriş
    TRANSITION_TIME: 1.3,       // faz geçişi (yenilmez)
    SNOWCART: Object.freeze({
      NAME: 'KAR ARABALI KOMUTAN', HP: 240, W: 34, H: 30, FOOT_W: 14, FOOT_H: 30,
      SPEED: 40, FOOT_SPEED: 56,
      DASH_WINDUP: 0.75, DASH_SPEED: 235, DASH_MAX: 1.5, DASH_DAMAGE: 13, DASH_RECOVER: 1.0, WALL_RECOVER: 1.3,
      VOLLEY_WINDUP: 0.6, VOLLEY_GAP: 0.3, VOLLEY_COUNT: 3, VOLLEY_COUNT2: 2, SNOW_DAMAGE: 8, SNOW_GRAVITY: 420,
      RAIN_WINDUP: 0.55, RAIN_COUNT: 4, RAIN_COUNT2: 5, RAIN_WARN: 1.0, RAIN_DAMAGE: 12, RAIN_CD2: 9,
      COMBO_WINDUP: 0.45, COMBO_DAMAGE: 9, STAB_DAMAGE: 11, COMBO_RECOVER: 0.55,
      LEAP_WINDUP: 0.55, LEAP_DAMAGE: 12, LEAP_RECOVER: 0.75,
      VULN: 1.25,                 // sürüş sonu / iniş sonrası savunmasız pencerede hasar çarpanı
      COOLDOWN: [1.0, 1.6],
    }),
    CRANEBOT: Object.freeze({
      NAME: 'VINC OPERATORU ROBOT', HP: 260, W: 30, H: 44, SPEED: 30,
      DROP_WINDUP: 0.6, DROP_COUNT: 3, DROP_COUNT2: 5, DROP_WARN: 1.1, DROP_FALL: 0.3, DROP_DAMAGE: 14, DROP_HOLD: 1.0,
      MAGNET_WINDUP: 0.9, MAGNET_RANGE: 190, PULL_SPEED: 175, PULL_MAX: 0.85, PULL_STOP: 34, PULL_RECOVER: 0.2,
      ZAP_WINDUP: 0.55, ZAP_DAMAGE: 13, ZAP_W: 64,
      SWING_RANGE: 66, SWING_WINDUP: 0.55, SWING_DAMAGE: 13,
      OVERHEAT: 2.2, OVERHEAT2: 1.7, OVERHEAT_MISS: 1.6, VULN: 1.6,
      COOLDOWN: [1.0, 1.7],
    }),
    FOREMAN: Object.freeze({
      NAME: 'USTABASI', HP: 280, W: 28, H: 44, SPEED: 34, SPEED2: 54,
      SLAM_WINDUP: 0.7, SLAM_WINDUP2: 0.55, SLAM_DAMAGE: 15, SLAM_RECOVER: 0.85, SPARK_SPEED: 135, SPARK_SPEED2: 175, SPARK_DAMAGE: 7,
      CALL_WINDUP: 0.6, CALL_MAX: 2, CALL_MAX2: 3, CALL_CD: 9,
      SWING_WINDUP: 0.55, SWING_DAMAGE: 12,
      SPIN_WINDUP: 0.75, SPIN_TIME: 1.25, SPIN_SPEED: 90, SPIN_DAMAGE: 10, SPIN_DIZZY: 1.2, VULN: 1.4,
      COOLDOWN: [1.0, 1.6],
    }),
  }),

  // Boss sonrası kısa konuşma kutusu (oyun içi, harf harf): ana bosslar + mini bosslar
  BOSS_DIALOGUE: Object.freeze({
    DELAY: 0.9,                 // ölümden diyalog açılışına (ölüm animasyonu oynasın)
    CPS: 42,                    // harf / sn
    GRACE: 0.35,                // açılıştan sonra bu süre tuş yok sayılır (kombo basışları geçmesin)
    MAX_CHARS: 34,              // satır başına en fazla karakter
  }),

  // Yerden alınan geçici YAKIN DÖVÜŞ silahları (atılır silahlardan ayrı sistem). Hafif saldırı (J/X) zincirinin
  // ilk iki vuruşu silahla yapılır; 3. vuruş (tekme), aparkat, süpürme, hücum yumruğu, hava saldırıları ve ULTI normal kalır.
  // Mesafeler px (REACH_W = kutu genişliği, BOX_FX = gövde merkezinden ileri ofset), süreler sn, DURABILITY = isabetli savuruş sayısı.
  MELEE_WEAPONS: Object.freeze({
    PICKUP_RADIUS: 14,          // yürüyerek alma (eller boşken) ve W ile değiştirme mesafesi
    REGRAB_DELAY: 0.8,          // düşürülen / bırakılan silahın tekrar alınmaya başlama gecikmesi
    DROP_DAMAGE: 12,            // bu kadar veya daha fazla hasar yiyince silah elden düşer (yerde kalır)
    CROSS_MULT: 1.12,           // zincirin 2. savuruşunun hasar çarpanı
    ENEMY_DROPS: Object.freeze({ brute: Object.freeze({ chance: 0.22, types: Object.freeze(['bat', 'pipe']) }) }),
    TYPES: Object.freeze({
      pipe: Object.freeze({    // BORU: orta menzil, sağlam, iyi itme
        LABEL: 'BORU', DAMAGE: 15, BOX_FX: 2, BOX_FY: 5, REACH_W: 28, BOX_H: 10, ACTIVE: [0.06, 0.14], CANCEL: 0.16, TOTAL: 0.3,
        LUNGE: 40, KNOCK_X: 190, KNOCK_Y: 40, STUN: 0.42, HITSTOP: 0.04, SHAKE: 0.2, DURABILITY: 16, LEN: 21,
        HEAVY: false, BREAKS_GUARD: false, SLOW: 0, SLOW_MULT: 1,
      }),
      bat: Object.freeze({     // SOPA: geniş yay (yüksek + arkayı da tarar), yüksek itme, orta dayanıklılık
        LABEL: 'SOPA', DAMAGE: 17, BOX_FX: -6, BOX_FY: -6, REACH_W: 36, BOX_H: 24, ACTIVE: [0.09, 0.2], CANCEL: 0.22, TOTAL: 0.4,
        LUNGE: 30, KNOCK_X: 290, KNOCK_Y: 110, STUN: 0.5, HITSTOP: 0.05, SHAKE: 0.28, DURABILITY: 10, LEN: 24,
        HEAVY: true, BREAKS_GUARD: false, SLOW: 0, SLOW_MULT: 1,
      }),
      ice: Object.freeze({     // BUZ KILICI: uzun menzil, hızlı, vurduğunu yavaşlatır (dondurur), kırılgan
        LABEL: 'BUZ KILICI', DAMAGE: 11, BOX_FX: 2, BOX_FY: 5, REACH_W: 38, BOX_H: 9, ACTIVE: [0.03, 0.09], CANCEL: 0.1, TOTAL: 0.2,
        LUNGE: 55, KNOCK_X: 90, KNOCK_Y: 0, STUN: 0.3, HITSTOP: 0.03, SHAKE: 0.12, DURABILITY: 7, LEN: 30,
        HEAVY: false, BREAKS_GUARD: false, SLOW: 2.4, SLOW_MULT: 0.4,
      }),
      wrench: Object.freeze({  // ANAHTAR: kısa ama ağır; kalkan kırar (fabrika / istasyon / maden)
        LABEL: 'ANAHTAR', DAMAGE: 20, BOX_FX: 2, BOX_FY: 4, REACH_W: 22, BOX_H: 12, ACTIVE: [0.1, 0.18], CANCEL: 0.26, TOTAL: 0.42,
        LUNGE: 25, KNOCK_X: 160, KNOCK_Y: 60, STUN: 0.55, HITSTOP: 0.06, SHAKE: 0.3, DURABILITY: 13, LEN: 16,
        HEAVY: true, BREAKS_GUARD: true, SLOW: 0, SLOW_MULT: 1,
      }),
      neon: Object.freeze({    // NEON CUBUK: hızlı, uzun sersemletme (neon şehir / lab / reaktör)
        LABEL: 'NEON CUBUK', DAMAGE: 10, BOX_FX: 2, BOX_FY: 5, REACH_W: 30, BOX_H: 10, ACTIVE: [0.04, 0.1], CANCEL: 0.12, TOTAL: 0.24,
        LUNGE: 45, KNOCK_X: 70, KNOCK_Y: 0, STUN: 0.8, HITSTOP: 0.035, SHAKE: 0.14, DURABILITY: 10, LEN: 24,
        HEAVY: false, BREAKS_GUARD: false, SLOW: 0, SLOW_MULT: 1,
      }),
    }),
  }),

  // Etkileşimli ortam öğeleri (Placements.js ile bölümlere yerleşir). Düşmana hasar taban değerdir; oyuncuya
  // verilen hasar (PLAYER_*) LevelScene.damageModifier üzerinden zorluk ENEMY_DAMAGE çarpanından geçer.
  ENV_PROPS: Object.freeze({
    INTERACT_RANGE: 22,         // W ile varil alma / şalter mesafesi
    BARREL: Object.freeze({
      W: 12, H: 14, HP: 24,
      CARRY_SPEED: 0.8,         // taşırken yürüme hızı çarpanı
      THROW_VX: 215, THROW_VY: -95, PUNCH_VX: 170, PUNCH_VY: -70,
      DAMAGE: 24, KNOCK_X: 170, KNOCK_Y: 250, STUN: 0.6,
      MAX_HITS: 3,              // sıradan varil bu kadar düşmana çarpınca parçalanır
      ROLL_LIFE: 2.4,           // fırlatıldıktan sonra en çok bu kadar sn yuvarlanır
      EXPLOSIVE: Object.freeze({ RADIUS: 42, DAMAGE: 36, PLAYER_DAMAGE: 18, KNOCK_X: 250, KNOCK_Y: 300, STUN: 0.8, FLASH: 0.1 }),
    }),
    CHANDELIER: Object.freeze({
      W: 32, BODY_H: 10,
      HANG_ABOVE_FLOOR: 26,     // avize gövdesinin altı zeminden bu kadar yukarıda (zıplama / aparkat / mermi erişir)
      WARN: 0.55,               // zincir kopma uyarısı (sarsılır, kıvılcım) — altındaki oyuncu kaçabilir
      DAMAGE: 70, PLAYER_DAMAGE: 24, KNOCK_X: 140, KNOCK_Y: 200, STUN: 0.9,
      MIN_CEIL_ROWS: 3,         // tavan ile zemin arası en az bu kadar boş satır
    }),
    PUDDLE: Object.freeze({
      CYCLE: 6.0,               // iki elektrik darbesi arası (sn)
      WARN: 0.9,                // aktiften önce uyarı (su titrer, kıvılcım sıklaşır)
      ACTIVE: 1.0,              // elektriğin açık kaldığı süre
      PULSE_GAP: 0.5,           // aktif süresince iki hasar darbesi arası
      HEIGHT: 14,               // hasar kutusunun yüksekliği (zıplayan etkilenmez)
      DAMAGE: 18, PLAYER_DAMAGE: 9, STUN: 0.8, PLAYER_STUN: 0.6,
      SPARK_GAP: 0.35,          // pasifken kablo kıvılcım aralığı
      SWITCH_WARN: 0.35,        // şalter vurulunca kısa uyarı
      SWITCH_COOLDOWN: 2.2,     // şalter yeniden tetiklenebilme
      INITIAL_DELAY: 3.0,       // bölüm başında ilk otomatik darbeye kadar
    }),
  }),

  // Fizik (birim: piksel, saniye)
  PHYSICS: Object.freeze({
    GRAVITY: 1250,
    APEX_GRAVITY_MULT: 0.5,     // zıplama tepesinde yerçekimi çarpanı
     APEX_THRESHOLD: 40,         // |vy| bu değerin altındayken "tepe" sayılır
    MAX_FALL: 420,
    LOW_GRAVITY_MULT: 0.45,     // Paket D: düşük yerçekimi bölgesinde yerçekimi %45'e düşer
    TILE: 16,
  }),

  PLAYER: Object.freeze({
    BODY_W: 10,                 // fizik gövdesi (sprite 24×32)
    BODY_H: 26,
    RUN_SPEED: 120,
    GROUND_ACCEL: 1400,
    GROUND_DECEL: 1800,
    AIR_ACCEL: 900,
    AIR_DECEL: 500,
    JUMP_VELOCITY: 360,         // ≈52px tek zıplama
    DOUBLE_JUMP_VELOCITY: 310,
    JUMP_CUT_MULT: 0.45,        // tuş erken bırakılınca vy çarpanı
    COYOTE_TIME: 0.10,
    JUMP_BUFFER: 0.12,
    MAX_AIR_JUMPS: 1,
    DROP_TIME: 0.2,             // Aşağı+Space sonrası tek yönlü zeminleri yok sayma süresi
    LAND_TIME: 0.07,            // sert inişte çömelme karesi
    HARD_LAND_VY: 300,          // bu hızın üstündeki inişler "sert"
    ATTACK_TIME: 0.25,
    MAX_HP: 100,
    HURT_IFRAMES: 1.0,          // zorluk ayarı: 1,3 → 1,0 sn (vuruşlar arası nefes payı kısaldı)
    HURT_TIME: 0.3,
    HURT_KNOCK_X: 110,
    HURT_KNOCK_Y: 180,
    SPIKE_DAMAGE: 15,
    SPIKE_BOUNCE: 300,
    PIT_DAMAGE: 10,
    CRUSH_DAMAGE: 25,
    ACID_DAMAGE: 12,            // Paket A: asit havuzu
    ACID_BOUNCE: 340,           // asitten geri sıçrama (≈46px, 2 tile derin havuzdan çıkarır)
    BEAM_DAMAGE: 20,            // Paket A: tünel kirişi
    LASER_DAMAGE: 16,           // Paket B: zamanlı lazer
    QUICKSAND_DAMAGE: 12,       // Paket C: batan kum dibe batma hasarı
    QUICKSAND_BOUNCE: 340,      // batan kumdan yukarı fırlatma
    QUICKSAND_SINK: 26,         // batan kumda saniyede batma hızı (px/sn)
    QUICKSAND_SLOW: 0.45,       // batan kumda yatay hız çarpanı
    ICE_ACCEL: 520,             // Paket C: buz zeminde ivmelenme
    ICE_DECEL: 220,             // buz zeminde fren / kayma ivmesi
    ICE_SPEED_MULT: 1.12,       // buzda azami hız çarpanı
    ICICLE_DAMAGE: 16,          // düşen buz sarkıtı hasarı
    FLAME_DAMAGE: 15,           // Paket D: ateş püskürten boru hasarı
    ACID_DROP_DAMAGE: 12,       // Paket D: tavandan düşen asit damlası hasarı
    CROUCH_CUT: 10,             // eğilince hurtbox'ın üstten kısalması (px): 26 → 16 (çömelme sprite'ı 17-18px)
    // Dükkan yükseltmeleri (FAZ 4)
    UPGRADE_HP: 20,             // seviye başına maksimum can
    UPGRADE_MELEE: 0.2,         // seviye başına yakın dövüş hasarı
    UPGRADE_RANGED: 0.25,       // seviye başına silah hasarı
    UPGRADE_CRIT: 0.08,         // Paket A: seviye başına kritik vuruş şansı (temel %10'a eklenir)
    AIR_DASH_SPEED: 315,        // Paket E Kira: havada ileri hızlı atılma hızı (px/sn)
    AIR_DASH_TIME: 0.16,        // Kira: havada atılma süresi (sn)
  }),

  // Paket E: 3 Oynanabilir Karakter tanımları ve istatistik çubukları (1..10)
  CHARACTERS: Object.freeze({
    rook: Object.freeze({
      id: 'rook',
      name: 'ROOK',
      title: 'DENGELI KAHRAMAN',
      speedMult: 1.0,
      atkSpeedMult: 1.0,
      hpMult: 1.0,
      meleeMult: 1.0,
      knockMult: 1.0,
      critBonus: 0,
      airDash: false,
      slamWidth: 56,
      bars: Object.freeze({ speed: 6, power: 6, hp: 6, special: 6 }),
      specialName: 'DENGELI DOVUSCU',
      desc1: 'DENGELI HIZ, HASAR VE SAVUNMA',
      desc2: 'KLASIK SOKAK DOVUSU KOMBOLARI',
    }),
    kira: Object.freeze({
      id: 'kira',
      name: 'KIRA',
      title: 'HIZLI SUIKASTCI',
      speedMult: 1.25,
      atkSpeedMult: 1.25,
      hpMult: 0.8,
      meleeMult: 1.0,
      knockMult: 1.0,
      critBonus: 0.15,
      airDash: true,
      slamWidth: 56,
      bars: Object.freeze({ speed: 10, power: 7, hp: 4, special: 9 }),
      specialName: 'HAVA ATILMASI (AIR-DASH)',
      desc1: '+%25 HIZ VE SALDIRI, +%15 KRITIK, -%20 CAN',
      desc2: 'HAVADA SHIFT / CIFT YON / 3. SPACE: ATILMA',
    }),
    titan: Object.freeze({
      id: 'titan',
      name: 'TITAN',
      title: 'AGIR ZIRHLI DOVUSCU',
      speedMult: 0.85,
      atkSpeedMult: 0.95,
      hpMult: 1.35,
      meleeMult: 1.3,
      knockMult: 1.3,
      critBonus: 0,
      airDash: false,
      slamWidth: 112,
      bars: Object.freeze({ speed: 4, power: 10, hp: 10, special: 9 }),
      specialName: 'DEV SOK DALGASI (SLAM)',
      desc1: '+%35 MAKS CAN, +%30 YAKIN HASAR VE ITME',
      desc2: '-%15 HIZ, HAVADA S+J GENIS SOK DALGASI',
    }),
  }),

  // Paket E: Sonsuz Hayatta Kalma ve Boss Rush dengeleme sabitleri
  SURVIVAL: Object.freeze({
    CRATE_INTERVAL: 13.5,       // saniyede bir yukarıdan düşen ikmal sandığı
    MAX_CRATES: 4,              // sahada aynı anda en fazla kırılmamış sandık
    BREAK_EVERY: 3,             // her 3 dalgada bir mola + dükkan
    BREAK_TIME: 10.0,           // mola süresi (sn)
    BOSS_EVERY: 5,              // her 5 dalgada bir rastgele Boss / Ara Boss
    MAX_ACTIVE_ENEMIES: 6,      // aynı anda sahada bulunabilecek en fazla düşman
  }),

  // Yetenek Ağacı: karakter başına kalıcı XP / seviye / Yetenek Puanı (YP) ve özel vuruş dengeleri
  SKILLS: Object.freeze({
    XP_BASE: 120,               // seviye 1 → 2 için gereken XP
    XP_STEP: 60,                // her seviyede gereken XP artışı
    MAX_LEVEL: 19,              // 18 YP = tüm ağaç
    KILL_XP_DIV: 10,            // düşman XP'si = skor puanı / 10 (haydut 10, boss 500)
    LEVEL_CLEAR_XP: 60,         // bölüm / dalga molası / boss rush aşaması bonusu
    TIER_COST: Object.freeze([1, 2, 3]),
    POWER_MULT: 1.15,           // Demir Yumruk: +%15 yakın dövüş hasarı
    VAMP_HEAL: 3,               // Savaş Ruhu: düşman başına can
    IRON_SKIN: 0.85,            // Çelik Deri: alınan hasar çarpanı
    DASH_PUNCH_SPEED: 330,      // Hücum Yumruğu atılma hızı
    DASH_PUNCH_CD: 0.85,        // Hücum Yumruğu bekleme süresi (sn)
    RAGE_MAX: 100,
    RAGE_PER_DMG: 0.7,          // verilen hasar başına öfke
    RAGE_PER_HURT: 0.4,         // alınan hasar başına öfke
    RAGE_MASTER_GAIN: 1.5,      // Öfke Ustası: öfke kazanımı çarpanı
    RAGE_MASTER_DMG: 1.3,       // Öfke Ustası: ULTI hasar çarpanı
    QUAKE_HALF_W: 170,          // Titan Deprem: yarı genişlik (px)
    SHADOW_STRIKES: 5,          // Kira Gölge Dansı: en fazla vuruş
    SHADOW_RANGE: 220,          // Kira Gölge Dansı: hedef arama yarıçapı
  }),

  BOSS_RUSH: Object.freeze({
    HEAL_RATIO: 0.4,            // her boss sonrası yenilenen maksimum can oranı (%40)
    COUNTDOWN: 3.0,             // sıradaki boss geri sayımı (sn)
  }),

  // Dükkan (FAZ 4, FAZ 6'da dengelendi, Paket C'de 16 bölüm için 8 seviyeye çıkarıldı):
  // kademeli fiyatlar; dizinin uzunluğu = maksimum seviye.
  SHOP: Object.freeze({
    UPGRADES: Object.freeze({
      hp:     [30, 55, 85, 120, 160, 210, 265, 325],
      melee:  [35, 65, 100, 140, 190, 245, 305, 370],
      ranged: [30, 60, 95, 135, 180, 230, 285, 345],
      crit:   [40, 75, 115, 160, 210, 265, 325, 390],
    }),
    HEAL_PRICE: 20,
    AMMO: Object.freeze({
      knife:    { price: 12, amount: 8 },
      shuriken: { price: 15, amount: 10 },
      pistol:   { price: 25, amount: 6 },
      plasma:   { price: 45, amount: 3 },
    }),
  }),

  // Özellik 6: kurtarılan köylülerin kalıcı faydaları
  FRIEND_PERKS: Object.freeze({
    HASAN_DISCOUNT: 0.20,       // Hasan'la ilk karşılaşmadan itibaren tüm dükkân fiyatlarında
    HASAN_BONUS: 0.05,          // Volkan'da Hasan'ı tekrar görünce ek indirim (toplam %25)
    HASAN_BONUS_LEVEL: 'volcano',
    COMPASS_NEAR: 96,           // Kristal pusulası: bu mesafede (px) ok nabız gibi atar
    COMPASS_EDGE: 14,           // okun ekran kenarından uzaklığı (px)
  }),

  // Özellik 8: açılabilir oyuncu kostümleri (varsayılan hariç; renkler Palette.js COSTUME_PAL).
  // Açılma türleri: stars (toplam yıldız) · crystals (toplam kristal) · challenge (ödülü bu kostüm olan meydan okuma) · campaign (kampanyayı bitir)
  COSTUMES: Object.freeze({
    ORDER: Object.freeze(['night', 'gold', 'neon', 'ice']),
    NAMES: Object.freeze({ night: 'GECE MAVISI', gold: 'ALTIN SAMPIYON', neon: 'NEON', ice: 'BUZUL' }),
    UNLOCK: Object.freeze({
      night: Object.freeze({ type: 'stars', n: 10 }),
      gold: Object.freeze({ type: 'crystals', n: 24 }),
      neon: Object.freeze({ type: 'challenge', level: 'neoncity' }),
      ice: Object.freeze({ type: 'campaign' }),
    }),
  }),

  // Skor (FAZ 5): düşman başına puan, altın, gizli oda, kombo ve bölüm bonusları
  SCORE: Object.freeze({
    ENEMY: Object.freeze({
      thug: 100, gunner: 150, drone: 170, bomber: 180, ninja: 200, brute: 300,
      shieldbearer: 320, volatile: 140, hooker: 220, medic: 260,
      snowcart: 1500, cranebot: 1700, foreman: 1900,
      shadow_clone: 0, shadow_strike: 400, champion: 2500, shadow: 4500, boss: 5000, emperor: 10000, omega: 15000,
    }),
    GOLD: 5,                    // toplanan altın başına
    SECRET: 500,
    COMBO_MIN: 5,               // bu sayıdan uzun kombolar bonus verir
    COMBO_PER_HIT: 20,          // kombo bitince vuruş başına bonus
    LEVEL_CLEAR: 1000,
    TIME_PAR: 300,              // bu sürenin (sn) altındaki her saniye +10
    TIME_BONUS: 10,
    ENV_KO: 150,                // F3 (S9): düşmanı asit / lav / diken / çukur / eziciye itince ek puan
  }),

  COMBAT: Object.freeze({
    HITSTOP_LIGHT: 0.025,
    HITSTOP_HEAVY: 0.05,
    HITSTOP_FINISHER: 0.06,
    HITSTOP_PROP: 0.02,         // sandık/fıçı vuruşları
    SHAKE_LIGHT: 0.12,
    SHAKE_HEAVY: 0.3,
    SHAKE_SLAM: 0.45,
    COMBO_TIMEOUT: 1.4,         // vuruşlar arası en uzun süre (sn)
    COMBO_STEP: 5,              // her 5 vuruşta çarpan +0.1
    COMBO_MAX_MULT: 2.0,
    CRIT_CHANCE: 0.1,
    CRIT_MULT: 1.5,
    ATTACK_BUFFER: 0.18,        // kombo zinciri için saldırı tamponu
  }),

  LOOT: Object.freeze({
    MAGNET_RADIUS: 52,
    MAGNET_DELAY: 0.4,
    MAGNET_ACCEL: 900,
    MAGNET_MAX: 280,
    LIFETIME: 14,
    APPLE_HEAL: 15,
    CHICKEN_HEAL: 40,
  }),

  // Geçici güçlendirmeler (sandık / düşman / ara boss düşürür; süre biter, bölümler arası taşınmaz)
  POWERUPS: Object.freeze({
    ORDER: Object.freeze(['rage', 'iron', 'wind', 'magnet']),
    TYPES: Object.freeze({
      rage: Object.freeze({ LABEL: 'OFKE', DESC: 'VURUSLAR 1.6X', TIME: 12 }),
      iron: Object.freeze({ LABEL: 'DEMIR DERI', DESC: 'HASAR YARIYA INER', TIME: 12 }),
      wind: Object.freeze({ LABEL: 'RUZGAR', DESC: 'HIZ 1.35X', TIME: 12 }),
      magnet: Object.freeze({ LABEL: 'MIKNATIS', DESC: 'ALTINLAR SANA KOSAR', TIME: 20 }),
    }),
    RAGE_DAMAGE: 1.6,
    IRON_TAKEN: 0.5,
    WIND_SPEED: 1.35,
    MAGNET_RADIUS: 220,
    ENEMY_CHANCE: 0.04,         // sıradan düşman ölünce
    BIG_CHANCE: 0.14,           // iri yarı / kalkancı / patlayan / kancacı
    BREAK_CHANCE: 0.07,         // kırılan sandık / fıçı
    MINIBOSS_DROP: 1,           // ara boss yenilince garanti düşen güç sayısı
    MAX_ON_FIELD: 2,            // yerde aynı anda en fazla bu kadar güç
  }),

  CAMERA: Object.freeze({
    LERP: 8,                   // takip yumuşaklığı (1/sn)
    LOOK_AHEAD: 36,
    DEADZONE_W: 24,
    DEADZONE_H: 28,
  }),

  // Ekran sarsıntısı (travma tabanlı)
  SHAKE: Object.freeze({
    MAX_OFFSET: 6,
    DECAY: 1.6,                 // travma/sn
  }),

  // Arayüz / debug temel renkleri (sprite paleti: gfx/Palette.js)
  COLORS: Object.freeze({
    BG: '#0b0a12',
    INK: '#14101c',
    WHITE: '#f4f0ff',
    LIGHT: '#c8c2dc',
    MID: '#7a7290',
    DARK: '#3a3450',
    RED: '#e43b44',
    ORANGE: '#f77622',
    YELLOW: '#feae34',
    GREEN: '#63c74d',
    CYAN: '#2ce8f5',
    BLUE: '#3b5dc9',
    PURPLE: '#8b4bb8',
    SKY_TOP: '#3b5dc9',
    SKY_BOTTOM: '#8fd3ff',
  }),

  STORAGE_KEY: 'fistofpixel.save.v1',
  SETTINGS_KEY: 'fistofpixel.settings.v1',
});
