// Seviye verisi: tile ızgarası (ana + arka plan), hareketli platformlar, gizli alanlar,
// doğma noktası ve bitiş işareti. Haritalar yardımcı "fırça" fonksiyonlarıyla
// programatik inşa edilir (okunur, hatasız ve kolay düzenlenir).

import { CONFIG } from '../config.js';
import { T, B } from './Tiles.js';
import { MovingPlatform } from './MovingPlatform.js';
import { CrumblePlatform } from './CrumblePlatform.js';
import { aabbOverlap, damp } from '../core/MathUtil.js';
import { buildVillage } from './levels/level1_village.js';
import { buildCastle } from './levels/level2_castle.js';
import { buildSewer } from './levels/level3_sewer.js';
import { buildForest } from './levels/level4_forest.js';
import { buildTrain } from './levels/level5_train.js';
import { buildFactory } from './levels/level6_factory.js';
import { buildSkyTower } from './levels/level7_skytower.js';
import { buildCitadel } from './levels/level8_citadel.js';
import { buildDesert } from './levels/level9_desert.js';
import { buildHarbor } from './levels/level10_harbor.js';
import { buildGlacier } from './levels/level11_glacier.js';
import { buildNeonCity } from './levels/level12_neoncity.js';
import { buildVolcano } from './levels/level13_volcano.js';
import { buildBiolab } from './levels/level14_biolab.js';
import { buildStation } from './levels/level15_station.js';
import { buildOmega } from './levels/level16_omega.js';
import { buildBonus1 } from './levels/level17_bonus1.js';
import { buildBonus2 } from './levels/level18_bonus2.js';

const TS = CONFIG.PHYSICS.TILE;

export class Level {
  constructor(cols, rows, name = 'level') {
    this.name = name;
    this.cols = cols;
    this.rows = rows;
    this.tiles = new Uint8Array(cols * rows);
    this.back = new Uint8Array(cols * rows);
    this.platforms = [];
    /** Gizli alanlar: { tx, ty, tw, th, reveal(0..1), found } — tile koordinatı */
    this.secrets = [];
    this.spawn = { x: 2 * TS, y: 0 };
    this.goal = null;          // { x, y, w, h } dünya koordinatı
    this.groundY = 12 * TS;    // paralaks hizası için tipik zemin çizgisi
    this.signs = [];           // { x, y, text } öğretici yazılar
    /** Varlık yerleşimleri: { type: 'crate'|'barrel'|'pot'|'dummy', x, y } — x merkez, y zemin */
    this.objects = [];
    /** Kilitli arena tanımları (Arena.js ile örneklenir) */
    this.arenas = [];

    // ---------------- FAZ 4 ----------------
    this.id = name;
    this.title = '';           // bölüm başlığı (giriş bandı)
    this.theme = 'day';        // 'day' (test) | 'village' | 'castle' → Parallax + TileRenderer
    this.next = null;          // çıkış kapısının götürdüğü bölüm kimliği
    /** Dükkan noktaları: { x, y } — x merkez, y zemin (dünya px) */
    this.shops = [];
    /** Görsel dekorlar: { type: 'torch'|'chain'|'banner'|'window', x, y, len? } (dünya px) */
    this.decor = [];
    /** Bölüm sonu kapısı: { x, y, w, h } (dünya px; y üst kenar) */
    this.exit = null;
    /** Ezici tavan tanımları (Hazards.js → Crusher) */
    this.crushers = [];
    /** Kırılabilir çatlak duvarlar: { tx, ty, tw, th, hp } (BreakableWall) */
    this.walls = [];

    // ---------------- Paket A ----------------
    /** Tünel kirişi bölgeleri: { x0, x1, roofY, interval } (Hazards → TunnelBeam) */
    this.beamZones = [];

    // ---------------- Paket B ----------------
    /** Yürüyen bantlar: { x0, x1, y, dir, speed } (y = bant yüzeyi, dünya px) */
    this.conveyors = [];
    /** Zamanlı lazerler: { x, y0, y1, off, on, offset } (dikey ışın) */
    this.lasers = [];
    /** Zıplama pedleri: { x, y, w, power } (y = zemin yüzeyi) */
    this.pads = [];
    /** Rüzgar bölgeleri: { x0, x1, y0, y1, dir, push, off, on, offset } */
    this.windZones = [];
    /** Dikey bölümlerde paralaks referansı: kamera bu y'deyken katmanlar normal yerinde */
    this.parallaxRef = 0;
    this.victoryTitle = null;
    this.victoryText = null;
    this.completeTitle = null;
    this.completeSubtitle = null;
    /** Paket C: düşen buz sarkıtları */
    this.icicles = [];
    /** Paket D: ateş püskürten borular, yükselen lav, düşük yerçekimi, hareketli lazer ve asit damlaları */
    this.flamePipes = [];
    this.risingLavas = [];
    this.lowGravZones = [];
    this.movingLasers = [];
    this.acidDroppers = [];

    // ---------------- F1: bölüm tasarımı yenileme ----------------
    /** Hedefler (esir hücresi, kontrol paneli) */
    this.objectives = [];
    /** HUD'da gösterilen hedef adı (ör. 'ESIRLER') ve tamamlanana dek çıkış kilidi */
    this.objectiveLabel = '';
    this.exitLocked = false;
    this.switches = [];
    this.gates = [];
    this.crystals = [];
    this.chase = null;
    /** Şalter `event` tanımları: { [ad]: { winds:[{x0,x1,y0,y1,dir,push,color}], duration, banner } } */
    this.featureEvents = {};

    // ---------------- F3 ----------------
    /** Konum tetikleri: { x, y, w, h, event } (dünya px) → featureEvents[event] */
    this.triggers = [];
    /** F5 yan karakterler (kurtarılan köylüler): { id, x, y, lines, gift } — LevelFeatures.friends */
    this.friends = [];
    /** Asansörler (S7): { x, w, yBottom, yTop, speed, stops:[{ y, arena, above, banner }] } */
    this.lifts = [];
    /**
     * Bölüme özel betik (unutulmaz anlar): { init(scene), update(scene, dt), renderBack(r, scene, cam)
     * (varlıkların arkası), renderWorld(r, scene, cam) (varlıkların önü), renderScreen(r, scene) } —
     * LevelScene çağırır, hepsi isteğe bağlı.
     */
    this.script = null;

    // ---------------- F4 ----------------
    /** Geri sayım (S5): { seconds, label, stopOn: 'objectives' | 'event' } — bitince oyuncu kaybeder */
    this.timer = null;
    /** Tüm hedefler bitince açılan kapı kimliği (ör. tapınak kapısı) */
    this.allObjectivesOpen = null;
    /** Yıldız S10: süre yıldızı için hedef süre (sn) */
    this.parTime = 240;

    // ---------------- Özellik 9: gizli bonus bölümler ----------------
    /** true: bonus bölüm (kampanya sırası dışı; bitince Bölüm Seç'e dönülür, `next` yoktur) */
    this.bonus = false;
    /** Bonus bölümün ilk tamamlama altın ödülü */
    this.bonusGold = 0;
  }

  /**
   * Kimliğe göre bölüm üretir. Bölüm modülleri bu dosyayı içe aktardığı için
   * kayıt tablosu tembel (çağrı anında) kurulur — döngüsel import güvenli.
   */
  static load(id) {
    const builders = {
      village: buildVillage,
      castle: buildCastle,
      sewer: buildSewer,
      forest: buildForest,
      train: buildTrain,
      factory: buildFactory,
      skytower: buildSkyTower,
      citadel: buildCitadel,
      desert: buildDesert,
      harbor: buildHarbor,
      glacier: buildGlacier,
      neoncity: buildNeonCity,
      volcano: buildVolcano,
      biolab: buildBiolab,
      station: buildStation,
      omega: buildOmega,
      bonus1: buildBonus1,
      bonus2: buildBonus2,
      test: () => Level.createTestLevel(),
    };
    const fn = builders[id];
    if (!fn) throw new Error(`Level: bilinmeyen bölüm "${id}"`);
    const L = fn();
    L.id = id;
    return L;
  }

  /** Dükkan noktası (tezgah + satıcı) — tile sütunu merkezine, verilen zemin satırına. */
  addShop(tx, groundRow) {
    this.shops.push({ x: tx * TS + TS / 2, y: groundRow * TS });
  }

  /** Çıkış kapısı (28×48) — tile sütunu merkezine, zemin satırına oturur. */
  setExit(tx, groundRow) {
    this.exit = { x: tx * TS + TS / 2 - 14, y: groundRow * TS - 48, w: 28, h: 48 };
  }

  /** Dekor ekler (tile koordinatı; meşale/pencere duvar yüksekliğine). */
  addDecor(type, tx, ty, extra = {}) {
    this.decor.push({ type, x: tx * TS, y: ty * TS, ...extra });
  }

  /**
   * Ezici tavan: 2 tile genişliğinde blok, tavan satırının altından zemine iner.
   * @param {number} tx          sol tile sütunu
   * @param {number} ceilRow     tavanın son katı satırı (blok bunun altından sarkar)
   * @param {number} floorRow    zemin satırı
   * @param {number} [offset]    faz kayması (sn)
   */
  addCrusher(tx, ceilRow, floorRow, offset = 0) {
    this.crushers.push({ x: tx * TS, top: (ceilRow + 1) * TS, floor: floorRow * TS, offset });
  }

  /** Çatlak duvar: tile'ları CRACKED yapar ve kırılabilir varlık tanımı ekler. */
  addCrackedWall(tx, ty, tw, th, hp = 36) {
    this.fill(tx, ty, tx + tw - 1, ty + th - 1, T.CRACKED);
    this.walls.push({ tx, ty, tw, th, hp });
  }

  /** Tek tek yerleştirilen altın yığını (gizli oda ödülleri). */
  placeCoins(tx0, tx1, groundRow, perTile = 2) {
    for (let tx = tx0; tx <= tx1; tx++) {
      for (let i = 0; i < perTile; i++) {
        this.objects.push({ type: 'pickup:coin', x: tx * TS + 4 + i * 8, y: groundRow * TS - i * 6 });
      }
    }
  }

  /**
   * Havada asılı duran altın izi (zıplama yayı): her nokta (px) için { x, y } — y altının alt kenarı.
   * Yerçekimi uygulanmaz (çukurun üstünde düşüp kaybolmaz).
   */
  placeCoinTrail(points) {
    for (const p of points) this.objects.push({ type: 'pickup:coin', x: p.x, y: p.y, hover: true });
  }

  /** Bir tile sütununun zeminine (tile koordinatı) obje yerleştirir. */
  place(type, tx, groundRow) {
    this.objects.push({ type, x: tx * TS + TS / 2, y: groundRow * TS });
  }

  get pixelW() {
    return this.cols * TS;
  }

  get pixelH() {
    return this.rows * TS;
  }

  inBounds(tx, ty) {
    return tx >= 0 && ty >= 0 && tx < this.cols && ty < this.rows;
  }

  /** Harita dışı: yanlar katı duvar, üst ve alt boş (çukura düşülebilir). */
  get(tx, ty) {
    if (tx < 0 || tx >= this.cols) return T.STONE;
    if (ty < 0 || ty >= this.rows) return T.EMPTY;
    return this.tiles[ty * this.cols + tx];
  }

  set(tx, ty, t) {
    if (this.inBounds(tx, ty)) this.tiles[ty * this.cols + tx] = t;
  }

  getBack(tx, ty) {
    if (!this.inBounds(tx, ty)) return B.EMPTY;
    return this.back[ty * this.cols + tx];
  }

  setBack(tx, ty, b) {
    if (this.inBounds(tx, ty)) this.back[ty * this.cols + tx] = b;
  }

  /** Dikdörtgen doldurma (uçlar dahil). */
  fill(x0, y0, x1, y1, t) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, t);
  }

  fillBack(x0, y0, x1, y1, b) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.setBack(x, y, b);
  }

  addPlatform(def) {
    const p = new MovingPlatform(def);
    this.platforms.push(p);
    return p;
  }

  /** Çöken köprü: tile koordinatında sol üst, genişlik tile cinsinden. */
  addCrumble(tx, ty, wTiles) {
    const p = new CrumblePlatform({ x: tx * TS, y: ty * TS, w: wTiles * TS });
    this.platforms.push(p);
    return p;
  }

  /**
   * Tünel kirişi bölgesi (Bölüm 5): oyuncu [tx0, tx1] arasındayken kirişler aralıklarla
   * sağdan gelir; çatı satırının (roofRow) hemen üstünde, yalnızca eğilerek geçilir.
   * @param {number} [interval] iki kiriş arası (sn)
   */
  addBeamZone(tx0, tx1, roofRow, interval = 4.5) {
    this.beamZones.push({ x0: tx0 * TS, x1: (tx1 + 1) * TS, roofY: roofRow * TS, interval });
  }

  /**
   * Yürüyen bant (Paket B): satırı katı yapar, üstündekileri `dir` yönünde iter.
   * @param {number} dir   -1 sola / 1 sağa
   * @param {number} [speed] px/sn
   */
  addConveyor(tx0, tx1, row, dir, speed = 48) {
    this.fill(tx0, row, tx1, row, T.STONE);
    this.conveyors.push({ x0: tx0 * TS, x1: (tx1 + 1) * TS, y: row * TS, dir, speed });
  }

  /**
   * Zamanlı dikey lazer: tavan satırının (topRow) altından zemin satırına (floorRow) iner.
   * Döngü: kapalı `off` sn → 0,6 sn ince uyarı çizgisi → `on` sn kalın ışın.
   */
  addLaser(tx, topRow, floorRow, opt = {}) {
    this.lasers.push({
      x: tx * TS + TS / 2, y0: topRow * TS, y1: floorRow * TS,
      off: opt.off ?? 1.6, on: opt.on ?? 0.9, offset: opt.offset ?? 0,
    });
  }

  /** Zıplama pedi: zemin satırının üstüne oturur, basınca yüksekçe fırlatır. */
  addJumpPad(tx, groundRow, power = 560, style = 'pad') {
    this.pads.push({ x: tx * TS, y: groundRow * TS, w: TS, power, style });
  }

  /** Yaylı tente (Paket C Neon Çatılar): geniş zıplama pedi. */
  addAwning(tx, groundRow, wTiles = 2, power = 575) {
    this.pads.push({ x: tx * TS, y: groundRow * TS, w: wTiles * TS, power, style: 'awning' });
  }

  /** Batan kum havuzu (Paket C): verilen dikdörtgeni QUICKSAND yapar. */
  addQuicksand(x0, y0, x1, y1) {
    this.fill(x0, y0, x1, y1, T.QUICKSAND);
  }

  /** Kaygan buz zemin (Paket C): verilen dikdörtgeni ICE yapar. */
  addIce(x0, y0, x1, y1) {
    this.fill(x0, y0, x1, y1, T.ICE);
  }

  /** Düşen buz sarkıtı (Paket C): tavan satırının altından zemine düşer. */
  addIcicle(tx, ceilRow, floorRow) {
    this.icicles.push({ x: tx * TS + 3, top: (ceilRow + 1) * TS, floor: floorRow * TS });
  }

  /**
   * Ateş püskürten boru (Paket D): 0,5 sn kıvılcım uyarısı sonrası periyodik alev sütunu çıkarır.
   * `dir === 'up'` ise zemin satırı `row` üstünden yukarı, `'down'` ise `(row + 1)` tavan altından aşağı.
   */
  addFlamePipe(tx, row, opt = {}) {
    const dir = opt.dir || 'up';
    this.flamePipes.push({
      x: tx * TS + TS / 2,
      y: dir === 'down' ? (row + 1) * TS : row * TS,
      dir,
      height: opt.height ?? 44,
      off: opt.off ?? 1.6,
      on: opt.on ?? 1.0,
      offset: opt.offset ?? 0,
    });
  }

  /**
   * Yükselen lav çukuru (Paket D): `baseRow` yüzeyinden `risePx` kadar periyodik yükselip alçalan magma.
   */
  addRisingLava(tx0, tx1, baseRow, bottomRow, opt = {}) {
    this.risingLavas.push({
      x0: tx0 * TS,
      x1: (tx1 + 1) * TS,
      baseY: baseRow * TS,
      bottomY: (bottomRow + 1) * TS,
      risePx: opt.risePx ?? 20,
      holdLow: opt.holdLow ?? 1.5,
      riseTime: opt.riseTime ?? 1.1,
      holdHigh: opt.holdHigh ?? 0.9,
      fallTime: opt.fallTime ?? 1.1,
      offset: opt.offset ?? 0,
    });
  }

  /** Düşük yerçekimi bölgesi (Paket D): alan içinde yerçekimi %45'e düşer, çıkınca normale döner. */
  addLowGravity(tx0, tx1, row0, row1) {
    this.lowGravZones.push({
      x0: tx0 * TS,
      x1: (tx1 + 1) * TS,
      y0: row0 * TS,
      y1: (row1 + 1) * TS,
    });
  }

  /** Hareketli lazer ızgarası (Paket D): tavan rayı üzerinde [tx0, tx1] arasında gidip gelen lazer. */
  addMovingLaser(tx0, tx1, topRow, floorRow, opt = {}) {
    this.movingLasers.push({
      x0: tx0 * TS + TS / 2,
      x1: tx1 * TS + TS / 2,
      y0: topRow * TS,
      y1: floorRow * TS,
      speed: opt.speed ?? 46,
      off: opt.off ?? 1.2,
      on: opt.on ?? 1.3,
      offset: opt.offset ?? 0,
      alwaysOn: !!opt.alwaysOn,
    });
  }

  /** Tavandan belirli aralıklarla düşen yeşil asit damlası (Paket D). */
  addAcidDropper(tx, ceilRow, floorRow, opt = {}) {
    this.acidDroppers.push({
      x: tx * TS + TS / 2,
      top: (ceilRow + 1) * TS,
      floor: floorRow * TS,
      interval: opt.interval ?? 2.0,
      offset: opt.offset ?? 0,
    });
  }

  /** Aralıklı rüzgar itişi: tile dikdörtgeni içinde yatay kuvvet. */
  addWind(tx0, tx1, row0, row1, dir, opt = {}) {
    this.windZones.push({
      x0: tx0 * TS, x1: (tx1 + 1) * TS, y0: row0 * TS, y1: (row1 + 1) * TS, dir,
      push: opt.push ?? 70, off: opt.off ?? 2.4, on: opt.on ?? 2.2, offset: opt.offset ?? 0,
      always: !!opt.always, quiet: !!opt.quiet, color: opt.color,
    });
  }

  // ---------------------------------------------------------------------
  // F1 — Bölüm tasarımı yenileme sistemleri (LevelFeatures.js örnekler)
  // ---------------------------------------------------------------------

  /**
   * Hedef nesnesi (vurularak tamamlanır): 'cell' esir hücresi · 'console' kontrol paneli.
   * Tüm hedefler bitince `exitLocked` kalkar ve `opens` kapıları açılır.
   */
  addObjective(kind, tx, groundRow, opt = {}) {
    this.objectives.push({
      kind, x: tx * TS + TS / 2, y: groundRow * TS,
      opens: opt.opens || null, say: opt.say || null, event: opt.event || null,
    });
  }

  /** Şalter: vurulunca kendi kapısını (gate id) açar. `event` ile özel olay (ör. 'decompress') tetikler. */
  addSwitch(tx, groundRow, gateId, opt = {}) {
    this.switches.push({ x: tx * TS + TS / 2, y: groundRow * TS, gate: gateId, event: opt.event || null, label: opt.label || null });
  }

  /** Kapı / kapak: tile dikdörtgenini katı yapar; açılınca boşalır. `hatch` = yatay zemin kapağı. */
  addGate(id, tx0, ty0, tx1, ty1, opt = {}) {
    this.fill(tx0, ty0, tx1, ty1, T.STONE);
    this.gates.push({ id, tx0, ty0, tx1, ty1, hatch: !!opt.hatch, style: opt.style || 'metal' });
  }

  /**
   * Piksel Kristali (bölüm başına 3): tile ortasında, verilen satırın zemininde süzülür.
   * `opt.when` = betik bayrağı (ör. 'storm'): yalnızca o bayrak açıkken görünür ve alınır.
   */
  addCrystal(tx, groundRow, opt = {}) {
    this.crystals.push({ x: tx * TS + TS / 2, y: groundRow * TS - 10, index: this.crystals.length, when: opt.when || null });
  }

  /**
   * F4 dikey kovalamaca: oyuncu `triggerRow`'un üstüne çıkınca `startRow`'dan yükselen lav / su;
   * `endRow`'da durur. `opt.armed: false` ise yalnızca olayla (`level.chase.armed = true`) silahlanır.
   */
  setRise(kind, triggerRow, startRow, endRow, opt = {}) {
    this.chase = {
      kind,
      axis: 'y',
      trigger: triggerRow * TS,
      start: startRow * TS,
      end: endRow * TS,
      speed: opt.speed ?? 30,
      maxSpeed: opt.maxSpeed ?? 120,
      damage: opt.damage ?? 25,
      banner: opt.banner || null,
      endBanner: opt.endBanner || null,
      armed: opt.armed ?? true,
    };
  }

  /** Güçlendirilmiş duvar: yalnızca Hücum Yumruğu (ve ULTI) kırar. */
  addReinforcedWall(tx, ty, tw, th, hp = 30) {
    this.fill(tx, ty, tx + tw - 1, ty + th - 1, T.CRACKED);
    this.walls.push({ tx, ty, tw, th, hp, reinforced: true });
  }

  /**
   * Pusu: kilitsiz karşılaşma (kamera kilitlenmez, görünmez duvar yok). Girişler 'fixed' + `x`/`y`
   * (dünya px, y = ayak hizası), 'left'/'right' (bölge kenarı) veya 'drop' olabilir.
   */
  addAmbush(id, triggerTx, bounds, waves, opt = {}) {
    this.arenas.push({
      id,
      lock: false,
      ambush: true,
      trigger: { x: triggerTx * TS, y: bounds.y, w: 2 * TS, h: bounds.h },
      bounds,
      groundY: opt.groundY ?? bounds.y + bounds.h - 4 * TS,
      waves,
    });
  }

  /**
   * Kovalamaca: oyuncu `triggerTx`'i geçince `startTx`'ten sağa ilerleyen ölümcül duvar (çığ),
   * `endTx`'te durur. Kamera duvarın gerisine kayamaz.
   */
  setChase(kind, triggerTx, startTx, endTx, opt = {}) {
    this.chase = {
      kind,
      trigger: triggerTx * TS,
      start: startTx * TS,
      end: endTx * TS,
      speed: opt.speed ?? 92,
      maxSpeed: opt.maxSpeed ?? 150,
      damage: opt.damage ?? 30,
      banner: opt.banner || null,
      endBanner: opt.endBanner || null,
    };
  }

  // ---------------------------------------------------------------------
  // F3 — tetikler, asansör, asma köprü
  // ---------------------------------------------------------------------

  /** Konum tetiği (tile dikdörtgeni, uçlar dahil): oyuncu girince `featureEvents[event]` bir kez çalışır. */
  /**
   * F5 yan karakter: kurtarılan köylü yolda bekler. Oyuncu yaklaşınca el sallar, sözlerini balonda söyler
   * (her yaklaşmada sıradaki söz) ve ilk karşılaşmada hediyesini bırakır.
   * @param {string} id      Story.FRIENDS anahtarı (hasan | ayse | osman)
   * @param {string[]} lines konuşma balonu sözleri
   * @param {Array<{type:string,count:number}>} gift  pickup listesi (coin, apple, chicken, ammo_pistol...)
   */
  addFriend(id, tx, row, lines, gift = [], opt = {}) {
    // opt.opens: kurtarılmış dostla karşılaşınca açılan kapı kimliği (Osman Dede'nin kilitli kapağı)
    this.friends.push({ id, x: tx * TS + TS / 2, y: row * TS, lines, gift, opens: opt.opens || null });
  }

  addTrigger(tx0, ty0, tx1, ty1, event) {
    this.triggers.push({ x: tx0 * TS, y: ty0 * TS, w: (tx1 - tx0 + 1) * TS, h: (ty1 - ty0 + 1) * TS, event });
  }

  /**
   * Asma köprü: başta boş satır; kapı kimliğiyle açılınca (şalter) iner ve tek yönlü zemin olur.
   * Menteşe sağ uçtadır (tx1).
   */
  addBridge(id, tx0, tx1, row) {
    this.fill(tx0, row, tx1, row, T.EMPTY);
    this.gates.push({ id, tx0, ty0: row, tx1, ty1: row, bridge: true, style: 'bridge' });
  }

  /**
   * Asansör (S7): oyuncu basınca `fromRow` zemininden `toRow`'a yükselir. Her durakta (`stops`)
   * bağlı pusu (dalga listesi) başlar ve temizlenene dek asansör bekler.
   * @param {number} tx       sol tile sütunu
   * @param {number} wTiles   genişlik (tile)
   * @param {Array<{row:number, waves:Array, banner?:string}>} stops
   */
  addLift(id, tx, wTiles, fromRow, toRow, stops = [], opt = {}) {
    const x = tx * TS;
    const w = wTiles * TS;
    const above = opt.above ?? 12 * TS;
    const lift = { id, x, w, yBottom: fromRow * TS, yTop: toRow * TS, speed: opt.speed ?? 34, stops: [] };
    stops.forEach((s, i) => {
      const aid = `${id}_stop${i}`;
      const y = s.row * TS;
      this.arenas.push({
        id: aid, lock: false, ambush: true, trigger: null,
        bounds: { x, y: y - above, w, h: above + 2 * TS },
        groundY: y,
        waves: s.waves,
      });
      lift.stops.push({ y, arena: aid, above, banner: s.banner || null });
    });
    this.lifts.push(lift);
    return lift;
  }

  /** Asit havuzu: verilen dikdörtgeni ACID tile'larıyla doldurur. */
  addAcid(x0, y0, x1, y1) {
    this.fill(x0, y0, x1, y1, T.ACID);
  }

  /** Gizli alan: içindeki SECRET tile'lar oyuncu girince saydamlaşır. */
  addSecret(tx, ty, tw, th, opt = {}) {
    // F3: `silent` = yalnızca görsel perde (yaprak / sis); puan ve "GIZLI ODA" bildirimi yok (kristal saklar)
    this.secrets.push({ tx, ty, tw, th, reveal: 0, found: false, silent: !!opt.silent });
  }

  /** Platformları ve gizli alan görünürlüğünü günceller. */
  update(dt, player) {
    for (const p of this.platforms) p.update(dt, player);
    if (!player) return;
    const box = { x: player.x, y: player.y, w: player.w, h: player.h };
    for (const s of this.secrets) {
      const zone = { x: s.tx * TS, y: s.ty * TS, w: s.tw * TS, h: s.th * TS };
      const inside = aabbOverlap(box, zone);
      s.reveal = damp(s.reveal, inside ? 1 : 0, 10, dt);
      if (inside && !s.found) {
        s.found = true;
        s.justFound = !s.silent;
      }
    }
  }

  // ---------------------------------------------------------------------
  // TEST HARİTASI (FAZ 1B): zemin, basamaklar, tek yönlü platformlar,
  // hareketli platform, diken çukuru, yüksek duvar ve gizli oda.
  // ---------------------------------------------------------------------
  static createTestLevel() {
    const L = new Level(200, 16, 'test');
    L.title = 'TEST HARITASI';
    L.theme = 'day';
    const G = T.GROUND;
    const S = T.STONE;
    const O = T.ONEWAY;
    const K = T.SPIKE;

    // Ana zemin (satır 12-15)
    L.fill(0, 12, 199, 15, G);

    // 1) Başlangıç düzlüğü + basamaklar (x 16-23)
    L.fill(16, 11, 17, 11, G);
    L.fill(18, 10, 19, 11, G);
    L.fill(20, 9, 23, 11, G);
    L.fill(24, 10, 25, 11, G);

    // 2) Tek yönlü ahşap platformlar (merdiven)
    L.fill(29, 9, 32, 9, O);
    L.fill(34, 6, 37, 6, O);

    // 3) Diken çukuru (x 41-50): zemin 2 tile alçak, tabanda dikenler
    L.fill(41, 12, 50, 13, T.EMPTY);
    L.fill(41, 13, 50, 13, K);
    // Çukurun iki yanı taş kenarlı
    L.fill(40, 12, 40, 13, S);
    L.fill(51, 12, 51, 13, S);
    // Çukurun iç yüzeyi: arkada koyu taş duvar (gökyüzü görünmesin)
    L.fillBack(41, 12, 50, 13, B.STONE);
    // Çukur üstünde yatay hareketli platform
    L.addPlatform({
      path: [{ x: 41 * TS, y: 10 * TS }, { x: 48 * TS, y: 10 * TS }],
      w: 3 * TS,
      speed: 46,
      wait: 0.6,
    });

    // 4) Yüksek taş duvar (x 62-63, satır 5-11) — tek yönlü platformlarla tırmanılır
    L.fill(62, 5, 63, 11, S);
    L.fill(56, 9, 59, 9, O);
    L.fill(57, 6, 60, 6, O);
    // Duvarın arkasında alçak çıkıntı
    L.fill(64, 9, 66, 11, S);

    // 5) Eğitim: alçak tavan koridoru (zıplama yüksekliği hissi)
    L.fill(72, 7, 80, 8, S);
    L.fill(74, 11, 75, 11, G);

    // 6) Gizli oda: taş blok (x 88-100, satır 6-11)
    //    Dışarıdan katı görünen SECRET tile'lar (giriş + oda içi), arkada koyu taş duvar.
    L.fill(88, 6, 100, 11, S);
    L.fill(88, 8, 98, 11, T.SECRET);   // giriş cephesi + oda boşluğu
    L.fill(88, 6, 100, 7, S);          // tavan
    L.fill(99, 8, 100, 11, S);         // arka duvar
    L.fillBack(89, 8, 98, 11, B.STONE);
    L.addSecret(88, 8, 11, 4);
    // Bloğun üstüne çıkmak için tek yönlü platform
    L.fill(83, 9, 85, 9, O);

    // 7) Son düzlük: küçük basamaklı tepe ve bitiş
    L.fill(108, 11, 111, 11, G);
    L.fill(110, 10, 111, 10, G);
    L.fill(116, 9, 119, 9, O);

    // 8) FAZ 3: Kilitli arena (x 128-151) — 24 tile = tam bir ekran genişliği
    L.fill(127, 12, 127, 12, G);
    L.fill(132, 9, 135, 9, O);
    L.fill(144, 9, 147, 9, O);
    L.fill(138, 6, 141, 6, O);
    L.arenas.push({
      id: 'arena1',
      trigger: { x: 131 * TS, y: 0, w: 2 * TS, h: 12 * TS },
      bounds: { x: 128 * TS, y: 0, w: 24 * TS, h: 16 * TS },
      groundY: 12 * TS,
      waves: [
        [
          { type: 'thug', side: 'right' },
          { type: 'thug', side: 'left', delay: 0.5 },
        ],
        [
          { type: 'gunner', side: 'right' },
          { type: 'thug', side: 'left', delay: 0.4 },
          { type: 'ninja', side: 'drop', delay: 1.1 },
        ],
        [
          { type: 'brute', side: 'right' },
          { type: 'ninja', side: 'left', delay: 0.7 },
          { type: 'gunner', side: 'left', delay: 1.4 },
        ],
      ],
    });

    // 9) Ara koridor: can yenileme + uyarı
    L.place('pickup:chicken', 155, 12);
    L.place('pot', 157, 12);

    // 10) Boss odası (x 160-183)
    L.fill(159, 11, 159, 11, S);
    L.fill(161, 8, 164, 8, O);
    L.fill(179, 8, 182, 8, O);
    L.arenas.push({
      id: 'boss',
      boss: true,
      trigger: { x: 165 * TS, y: 0, w: 2 * TS, h: 12 * TS },
      bounds: { x: 160 * TS, y: 0, w: 24 * TS, h: 16 * TS },
      groundY: 12 * TS,
      waves: [[{ type: 'boss', side: 'fixed', x: 178 * TS }]],
    });

    // Doğma noktası ve bitiş bayrağı (boss odasının ardında)
    L.spawn = { x: 4 * TS, y: 12 * TS - 26 };
    L.goal = { x: 192 * TS, y: 12 * TS - 40, w: 12, h: 40 };
    L.groundY = 12 * TS;

    // FAZ 2: Eğitim mankenleri (başlangıç düzlüğü) ve kırılabilir objeler
    L.place('dummy', 10, 12);
    L.place('dummy', 14, 12);
    L.place('crate', 27, 12);
    L.place('pot', 28, 12);
    L.place('pot', 35, 6);             // yüksek ahşap platformun üstünde
    L.place('barrel', 54, 12);
    L.place('crate', 66, 9);           // duvar arkasındaki çıkıntı
    L.place('pot', 77, 12);            // alçak tavan koridoru
    L.place('barrel', 92, 12);         // gizli oda ödülleri
    L.place('crate', 94, 12);
    L.place('crate', 95, 12);
    L.place('pot', 97, 12);
    L.place('crate', 104, 12);
    L.place('barrel', 106, 12);
    L.place('pot', 117, 9);

    // Öğretici tabelalar (dünya koordinatında)
    L.signs = [
      { x: 12 * TS, y: 3 * TS, text: 'J J J: KOMBO   W+J: APARKAT' },
      { x: 12 * TS, y: 3 * TS + 8, text: 'HAVADA J: UCAN TEKME   HAVADA S+J: YERE CAK' },
      { x: 12 * TS, y: 3 * TS + 16, text: 'K: AT   L: SILAH DEGISTIR' },
      { x: 5 * TS, y: 8 * TS, text: 'A/D: KOS   SPACE: ZIPLA' },
      { x: 26 * TS, y: 5 * TS, text: 'HAVADA SPACE: CIFT ZIPLAMA' },
      { x: 35 * TS, y: 3 * TS, text: 'ASAGI+SPACE: PLATFORMDAN IN' },
      { x: 44 * TS, y: 7 * TS, text: 'DIKKAT: DIKEN!' },
      { x: 86 * TS, y: 3 * TS, text: 'BU DUVARDA BIR TUHAFLIK VAR...' },
      { x: 123 * TS, y: 7 * TS, text: 'ARENA ->' },
      { x: 123 * TS, y: 7 * TS + 8, text: 'ARKADAN VUR VEYA W+J: KALKAN KIRILIR' },
      { x: 156 * TS, y: 7 * TS, text: 'BOSS ODASI ->' },
      { x: 190 * TS, y: 7 * TS, text: 'FAZ 3 TAMAM' },
    ];
    return L;
  }
}
