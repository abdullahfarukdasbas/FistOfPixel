// Prosedürel paralaks arka plan — bölüm temasına göre palet ve katmanlar otomatik seçilir.
// Katmanlar açılışta bir kez offscreen canvas'lara çizilir ve yatayda kusursuz döşenir
// (periyodik sinüs toplamları sayesinde kenar dikişi yoktur).
//
// Tema 'day' (test haritası) ve 'village' (Bölüm 1, günbatımı):
//   0. Gökyüzü: bant gradyanı (bant geçişlerinde 4px dither) + güneş   (sabit)
//   1. Uzak dağlar (karlı)                                            (0.08×)
//   2. Bulutlar (kendi rüzgâr hızıyla kayar)                          (0.15× + drift)
//   3. Yakın dağlar                                                   (0.20×)
//   4. Ağaçlı tepeler                                                 (0.35×)
//   5. Köy evleri silüetleri                                          (0.55×)
// Tema 'castle' (Bölüm 2, gece):
//   0. Gece göğü + ay + yıldızlar                                     (sabit)
//   1. Uzak karanlık dağlar                                           (0.06×)
//   2. İnce gece bulutları                                            (0.12× + drift)
//   3. Uzak kale kuleleri (ışıklı pencereler)                         (0.22×)
//   4. Yakın sur duvarı: mazgallar, kemerler, zincirler, sancaklar,
//      ANİMASYONLU meşaleler (alevler her kare yeniden çizilir)        (0.45×)

import { PAL } from './Palette.js';
import { makeCanvas, Pen } from './SpriteFactory.js';
import { RNG } from '../core/MathUtil.js';
import { hexToRgb, mix } from './Palette.js';

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Periyodik yükseklik fonksiyonu üretir: x ∈ [0, W) için dikişsiz. */
function periodicHeights(W, rng, base, terms) {
  const comps = terms.map(([amp, freq]) => ({ amp, freq, ph: rng.range(0, Math.PI * 2) }));
  const out = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    let h = base;
    for (const c of comps) h += c.amp * Math.sin((2 * Math.PI * c.freq * x) / W + c.ph);
    out[x] = h;
  }
  return out;
}

/** Tema renk setleri. */
const THEMES = {
  day: {
    sky: PAL.sky, sun: PAL.sun, sunGlow: PAL.sunGlow, sunX: 0.86, sunY: 30, sunR: 11,
    mtnFar: PAL.mtnFar, mtnFarShade: PAL.mtnFarShade, mtnNear: PAL.mtnNear, mtnNearShade: PAL.mtnNearShade,
    snow: PAL.snow, snowShade: PAL.snowShade,
    cloud: PAL.cloud, cloudShade: PAL.cloudShade, cloudDeep: PAL.cloudDeep,
    hill: PAL.hill, hillShade: PAL.hillShade, tree: PAL.tree, treeLight: PAL.treeLight, treeDark: PAL.treeDark,
    litChance: 0.6,
  },
  village: {
    sky: PAL.skySunset, sun: PAL.sunSunset, sunGlow: PAL.sunSunsetGlow, sunX: 0.78, sunY: 128, sunR: 16,
    mtnFar: PAL.mtnFarDusk, mtnFarShade: PAL.mtnFarDuskShade, mtnNear: PAL.mtnNearDusk, mtnNearShade: PAL.mtnNearDuskShade,
    snow: PAL.snowDusk, snowShade: PAL.snowDuskShade,
    cloud: PAL.cloudDusk, cloudShade: PAL.cloudDuskShade, cloudDeep: PAL.cloudDuskDeep,
    hill: PAL.hillDusk, hillShade: PAL.hillDuskShade, tree: PAL.treeDusk, treeLight: PAL.treeDuskLight, treeDark: PAL.treeDuskDark,
    litChance: 0.9,
  },
  castle: {
    sky: PAL.skyNight,
    mtnFar: PAL.castleFar, mtnFarShade: PAL.castleFarShade,
    cloud: mix(PAL.skyNight[3], PAL.moon, 0.15), cloudShade: PAL.skyNight[3], cloudDeep: PAL.skyNight[2],
  },
  // Paket A
  sewer: { sky: PAL.sewerSky },
  forest: {
    sky: PAL.forestSky,
    cloud: PAL.fog, cloudShade: PAL.fogDeep, cloudDeep: mix(PAL.fogDeep, PAL.pineFar, 0.4),
  },
  train: {
    sky: PAL.trainSky, sun: '#ffe2a0', sunGlow: '#ffb070', sunX: 0.72, sunY: 120, sunR: 22,
    mtnFar: PAL.desertFar, mtnFarShade: PAL.desertFarShade, mtnNear: PAL.desertMid, mtnNearShade: PAL.desertMidShade,
    snow: PAL.sand, snowShade: PAL.sandDark,
    cloud: '#f6c08a', cloudShade: '#d88a68', cloudDeep: '#a85a5a',
  },
  // Paket B
  factory: {
    sky: PAL.factorySky,
    cloud: PAL.smog, cloudShade: PAL.smogShade, cloudDeep: mix(PAL.smogShade, PAL.fBuildShade, 0.5),
  },
  sky_tower: {
    sky: PAL.skyStorm,
    cloud: PAL.cloudSeaShade, cloudShade: PAL.cloudSeaDeep, cloudDeep: PAL.spire,
  },
  imperial_citadel: {
    sky: PAL.citadelSky, sun: PAL.bloodSun, sunGlow: PAL.bloodSunGlow, sunX: 0.7, sunY: 78, sunR: 20,
    mtnFar: PAL.citFar, mtnFarShade: PAL.citFarShade,
    cloud: '#c8503a', cloudShade: '#8a2a2a', cloudDeep: '#5a1620',
  },
  // Paket C
  desert: {
    sky: PAL.desertSky, sun: PAL.desertSun, sunGlow: PAL.desertSunGlow, sunX: 0.76, sunY: 54, sunR: 18,
    mtnFar: PAL.duneFar, mtnFarShade: PAL.duneFarShade, mtnNear: PAL.duneNear, mtnNearShade: PAL.duneNearShade,
    snow: PAL.sandstoneLight, snowShade: PAL.sandstone,
    cloud: '#fce0a8', cloudShade: '#e2a868', cloudDeep: '#b87444',
  },
  harbor: {
    sky: PAL.harborSky,
    mtnFar: PAL.harborFar, mtnFarShade: PAL.harborFarShade,
    cloud: '#385878', cloudShade: '#223a56', cloudDeep: '#162840',
  },
  glacier: {
    sky: PAL.glacierSky,
    mtnFar: PAL.glacierMtnFar, mtnFarShade: PAL.glacierMtnShade,
    mtnNear: PAL.glacierMtnNear, mtnNearShade: PAL.glacierMtnNearShade,
    snow: PAL.snow, snowShade: PAL.snowShade,
    cloud: '#d8f0ff', cloudShade: '#9cc8e8', cloudDeep: '#6a98c0',
  },
  neon_city: {
    sky: PAL.neonSky,
    cloud: '#52246e', cloudShade: '#381650', cloudDeep: '#220c36',
  },
  // Paket D
  volcano: {
    sky: PAL.volcanoSky,
    mtnFar: PAL.basalt, mtnFarShade: PAL.basaltDark,
    cloud: '#7a3428', cloudShade: '#54201c', cloudDeep: '#341214',
  },
  biolab: {
    sky: PAL.biolabSky,
    cloud: '#245856', cloudShade: '#183e3e', cloudDeep: '#102a2c',
  },
  space_station: {
    sky: PAL.spaceSky,
    cloud: '#263868', cloudShade: '#182448', cloudDeep: '#0e1630',
  },
  omega_reactor: {
    sky: PAL.omegaSky,
    cloud: '#6a1848', cloudShade: '#440e34', cloudDeep: '#260820',
  },
};

/** Basit tam sayı hash'i (şimşek konumları için deterministik). */
function ihash(n) {
  let h = (n * 2654435761) >>> 0;
  h = (h ^ (h >>> 15)) * 2246822519;
  return (h ^ (h >>> 13)) >>> 0;
}

export class Parallax {
  /**
   * @param {number} viewW
   * @param {number} viewH
   * @param {object} [opt]
   * @param {number} [opt.seed]
   * @param {number} [opt.groundY]  dünya koordinatında zemin çizgisi (katman tabanları buna hizalanır)
   * @param {'day'|'village'|'castle'} [opt.theme]
   */
  constructor(viewW, viewH, opt = {}) {
    this.viewW = viewW;
    this.viewH = viewH;
    this.seed = opt.seed ?? 2024;
    this.groundY = opt.groundY ?? viewH - 24;
    // Dikey bölümler (Gökyüzü Kulesi): kamera bu y'deyken katmanlar normal yerinde durur
    this.camRef = opt.camRef ?? 0;
    this.theme = THEMES[opt.theme] ? opt.theme : 'day';
    this.C = THEMES[this.theme];
    this.time = 0;
    this.prevTime = 0;
    this.layers = [];
    this._build();
  }

  /** Temayı çalışma anında değiştir (katmanlar yeniden üretilir). */
  setTheme(theme, groundY = this.groundY) {
    if (!THEMES[theme]) return;
    this.theme = theme;
    this.C = THEMES[theme];
    this.groundY = groundY;
    this._build();
  }

  _build() {
    const rng = new RNG(this.seed);
    const C = this.C;
    if (this.theme === 'castle') {
      this.sky = this._buildNightSky(rng);
      this.layers = [
        { img: this._buildMountains(rng, 512, 110, C.mtnFar, C.mtnFarShade, 56, [[16, 1], [9, 3], [4, 7]], false), fx: 0.06, fy: 0.05, lift: 30, drift: 0 },
        { img: this._buildClouds(rng, 640, 80, 5), fx: 0.12, fy: 0.08, lift: 100, drift: 4 },
        { img: this._buildTowers(rng, 640, 130), fx: 0.22, fy: 0.15, lift: 14, drift: 0 },
        this._buildRampart(rng, 512, 110),
      ];
      return;
    }
    if (this.theme === 'sewer') {
      this.sky = this._buildSewerSky(rng);
      this.layers = [
        { img: this._buildSewerArches(rng, 512, 170, PAL.sewerArch, PAL.sewerArchShade, 0), fx: 0.1, fy: 0.08, lift: 26, drift: 0 },
        { img: this._buildPipes(rng, 640, 150), fx: 0.28, fy: 0.2, lift: 10, drift: 0 },
        { img: this._buildSewerArches(rng, 512, 120, PAL.sewerArchLight, PAL.sewerArch, 1), fx: 0.45, fy: 0.4, lift: 0, drift: 0 },
        { img: this._buildChannel(rng, 256, 22), fx: 0.6, fy: 0.6, lift: -8, drift: 18 },
      ];
      return;
    }
    if (this.theme === 'forest') {
      this.sky = this._buildSkyPlain();
      this.layers = [
        { img: this._buildPines(rng, 512, 120, PAL.pineFar, PAL.pineFarShade, 0.6, 18), fx: 0.06, fy: 0.05, lift: 40, drift: 0 },
        { img: this._buildFog(rng, 640, 40, 0.55), fx: 0.1, fy: 0.08, lift: 46, drift: 5 },
        { img: this._buildPines(rng, 512, 140, PAL.pineMid, PAL.pineMidShade, 0.8, 26), fx: 0.18, fy: 0.12, lift: 22, drift: 0 },
        { img: this._buildFog(rng, 640, 36, 0.45), fx: 0.25, fy: 0.15, lift: 18, drift: 9 },
        { img: this._buildPines(rng, 512, 170, PAL.pineNear, PAL.pineNearShade, 1, 34), fx: 0.38, fy: 0.5, lift: 0, drift: 0 },
      ];
      return;
    }
    if (this.theme === 'train') {
      // Tren hareket ediyor: katmanlar kendi drift hızlarıyla sürekli akar (uzaktan yakına hızlanır)
      this.sky = this._buildSky();
      this.layers = [
        { img: this._buildMountains(rng, 512, 110, C.mtnFar, C.mtnFarShade, 60, [[20, 1], [8, 4], [4, 9]], false), fx: 0.05, fy: 0.04, lift: 40, drift: 8 },
        { img: this._buildClouds(rng, 640, 80, 5), fx: 0.1, fy: 0.06, lift: 110, drift: 22 },
        { img: this._buildMesas(rng, 640, 90), fx: 0.15, fy: 0.1, lift: 26, drift: 45 },
        { img: this._buildDesertNear(rng, 512, 60), fx: 0.3, fy: 0.3, lift: 6, drift: 260 },
        { img: this._buildRails(256, 26), fx: 0.5, fy: 0.5, lift: -18, drift: 720 },
      ];
      return;
    }
    if (this.theme === 'factory') {
      this.sky = this._buildSkyPlain();
      this.layers = [
        { img: this._buildStacks(rng, 640, 150), fx: 0.06, fy: 0.05, lift: 30, drift: 0 },
        { img: this._buildClouds(rng, 640, 80, 6), fx: 0.1, fy: 0.08, lift: 110, drift: 5 },
        { img: this._buildHalls(rng, 512, 110), fx: 0.2, fy: 0.15, lift: 12, drift: 0 },
        { img: this._buildGantries(rng, 512, 130), fx: 0.4, fy: 0.4, lift: 0, drift: 0 },
        { img: this._buildLavaRiver(rng, 256, 22), fx: 0.55, fy: 0.55, lift: -10, drift: 14, glow: PAL.lava },
      ];
      return;
    }
    if (this.theme === 'sky_tower') {
      this.sky = this._buildStormSky(rng);
      this.layers = [
        { img: this._buildSpires(rng, 640, 180, PAL.spireShade, PAL.towerStoneDeep), fx: 0.04, fy: 0.03, lift: 20, drift: 0 },
        { img: this._buildClouds(rng, 640, 90, 6), fx: 0.08, fy: 0.05, lift: 150, drift: 10 },
        { img: this._buildSpires(rng, 512, 150, PAL.spire, PAL.spireShade), fx: 0.12, fy: 0.08, lift: 0, drift: 0 },
        { img: this._buildCloudSea(rng, 512, 60, PAL.cloudSeaDeep, PAL.cloudSeaShade), fx: 0.18, fy: 0.12, lift: -14, drift: 8 },
        { img: this._buildCloudSea(rng, 640, 50, PAL.cloudSeaShade, PAL.cloudSea), fx: 0.32, fy: 0.25, lift: -34, drift: 18 },
      ];
      return;
    }
    if (this.theme === 'imperial_citadel') {
      this.sky = this._buildSky();
      this.layers = [
        { img: this._buildMountains(rng, 512, 110, C.mtnFar, C.mtnFarShade, 50, [[16, 1], [8, 3], [4, 8]], false), fx: 0.05, fy: 0.04, lift: 30, drift: 0 },
        { img: this._buildClouds(rng, 640, 80, 5), fx: 0.1, fy: 0.07, lift: 100, drift: 6 },
        { img: this._buildCitadelSpires(rng, 640, 150), fx: 0.18, fy: 0.12, lift: 10, drift: 0 },
        this._buildColonnade(rng, 512, 140),
      ];
      return;
    }
    if (this.theme === 'desert') {
      this.sky = this._buildSky();
      this.layers = [
        { img: this._buildPyramids(rng, 640, 120), fx: 0.06, fy: 0.05, lift: 34, drift: 0 },
        { img: this._buildClouds(rng, 640, 70, 5), fx: 0.1, fy: 0.06, lift: 112, drift: 7 },
        { img: this._buildMountains(rng, 512, 84, C.mtnNear, C.mtnNearShade, 38, [[14, 2], [7, 5]], false), fx: 0.18, fy: 0.12, lift: 14, drift: 0 },
        { img: this._buildDesertRuins(rng, 512, 110), fx: 0.38, fy: 0.35, lift: 0, drift: 0 },
      ];
      return;
    }
    if (this.theme === 'harbor') {
      this.sky = this._buildNightSky(rng);
      this.layers = [
        { img: this._buildHarborCranes(rng, 640, 150), fx: 0.08, fy: 0.06, lift: 24, drift: 0 },
        { img: this._buildClouds(rng, 640, 75, 5), fx: 0.12, fy: 0.08, lift: 110, drift: 5 },
        { img: this._buildContainerYard(rng, 512, 100), fx: 0.28, fy: 0.22, lift: 6, drift: 0 },
        { img: this._buildHarborSea(rng, 256, 26), fx: 0.5, fy: 0.5, lift: -14, drift: 12 },
      ];
      return;
    }
    if (this.theme === 'glacier') {
      this.sky = this._buildAuroraSky(rng);
      this.layers = [
        { img: this._buildMountains(rng, 512, 130, C.mtnFar, C.mtnFarShade, 68, [[22, 1], [11, 3], [5, 8]], true), fx: 0.06, fy: 0.05, lift: 34, drift: 0 },
        { img: this._buildClouds(rng, 640, 80, 6), fx: 0.12, fy: 0.08, lift: 108, drift: 8 },
        { img: this._buildMountains(rng, 512, 105, C.mtnNear, C.mtnNearShade, 50, [[16, 2], [8, 6]], true), fx: 0.2, fy: 0.14, lift: 16, drift: 0 },
        { img: this._buildIceCliffs(rng, 512, 100), fx: 0.38, fy: 0.35, lift: 0, drift: 0 },
      ];
      return;
    }
    if (this.theme === 'neon_city') {
      this.sky = this._buildNightSky(rng);
      this.layers = [
        { img: this._buildNeonTowers(rng, 640, 165, PAL.neonBuildFar, PAL.neonBuildFarShade, false), fx: 0.07, fy: 0.05, lift: 26, drift: 0 },
        { img: this._buildClouds(rng, 640, 70, 4), fx: 0.11, fy: 0.07, lift: 118, drift: 5 },
        { img: this._buildNeonTowers(rng, 512, 145, PAL.neonBuildMid, PAL.neonBuildMidShade, true), fx: 0.22, fy: 0.16, lift: 10, drift: 0 },
        { img: this._buildNeonRoofs(rng, 512, 95), fx: 0.4, fy: 0.35, lift: -4, drift: 0 },
      ];
      return;
    }
    if (this.theme === 'volcano') {
      this.sky = this._buildSkyPlain();
      this.layers = [
        { img: this._buildVolcanoPeaks(rng, 640, 140), fx: 0.06, fy: 0.05, lift: 28, drift: 0 },
        { img: this._buildClouds(rng, 640, 75, 6), fx: 0.1, fy: 0.07, lift: 112, drift: 8 },
        { img: this._buildMineShafts(rng, 512, 125), fx: 0.28, fy: 0.22, lift: 4, drift: 0 },
        { img: this._buildLavaRiver(rng, 256, 22), fx: 0.52, fy: 0.5, lift: -10, drift: 16, glow: PAL.lava },
      ];
      return;
    }
    if (this.theme === 'biolab') {
      this.sky = this._buildSkyPlain();
      this.layers = [
        { img: this._buildBioPipes(rng, 512, 155), fx: 0.1, fy: 0.08, lift: 20, drift: 0 },
        { img: this._buildBioTanks(rng, 640, 130, 0.55), fx: 0.22, fy: 0.16, lift: 8, drift: 0 },
        { img: this._buildBioTanks(rng, 512, 115, 1.0), fx: 0.38, fy: 0.3, lift: 0, drift: 0, glow: PAL.bioGreenDark },
      ];
      return;
    }
    if (this.theme === 'space_station') {
      this.sky = this._buildSpaceSky(rng);
      this.layers = [
        { img: this._buildSolarArrays(rng, 640, 130), fx: 0.07, fy: 0.05, lift: 36, drift: 2 },
        { img: this._buildStationCorridor(rng, 512, 135), fx: 0.28, fy: 0.2, lift: 4, drift: 0 },
      ];
      return;
    }
    if (this.theme === 'omega_reactor') {
      this.sky = this._buildOmegaSky(rng);
      this.layers = [
        { img: this._buildReactorColumns(rng, 640, 165, true), fx: 0.1, fy: 0.08, lift: 20, drift: 0 },
        { img: this._buildReactorColumns(rng, 512, 145, false), fx: 0.32, fy: 0.25, lift: 0, drift: 0, glow: PAL.omegaRed },
      ];
      return;
    }
    this.sky = this._buildSky();
    this.layers = [
      { img: this._buildMountains(rng, 512, 120, C.mtnFar, C.mtnFarShade, 62, [[18, 1], [10, 3], [5, 7]], true), fx: 0.08, fy: 0.05, lift: 34, drift: 0 },
      { img: this._buildClouds(rng, 640, 90, 7), fx: 0.15, fy: 0.08, lift: 92, drift: 6 },
      { img: this._buildMountains(rng, 512, 100, C.mtnNear, C.mtnNearShade, 48, [[14, 2], [8, 5], [3, 11]], false), fx: 0.2, fy: 0.12, lift: 20, drift: 0 },
      { img: this._buildHills(rng, 512, 80), fx: 0.35, fy: 0.7, lift: 8, drift: 0 },
      { img: this._buildVillage(rng, 640, 90), fx: 0.55, fy: 0.9, lift: 0, drift: 0 },
    ];
  }

  // ---------------- Gökyüzü ----------------

  /** Düz bant gradyanı; dither yalnızca bantlar arasındaki ince geçiş şeridinde. */
  _skyBands(ctx, W, H, stopsHex) {
    const img = ctx.createImageData(W, H);
    const d = img.data;
    const stops = stopsHex.map(hexToRgb);
    const n = stops.length - 1;
    const skyH = Math.round(H * 0.8);
    const TRANSITION = 4;
    for (let y = 0; y < H; y++) {
      const band = (Math.min(y, skyH - 1) / skyH) * (n + 1);
      const i = Math.min(n, Math.floor(band));
      const bandTop = Math.round((i * skyH) / (n + 1));
      const bandBottom = Math.round(((i + 1) * skyH) / (n + 1));
      const intoTransition = y - (bandBottom - TRANSITION);
      for (let x = 0; x < W; x++) {
        let col = stops[i];
        if (i < n && intoTransition >= 0 && y >= bandTop) {
          const f = (intoTransition + 1) / (TRANSITION + 1);
          if (f > BAYER4[(y & 3) * 4 + (x & 3)] / 16) col = stops[i + 1];
        }
        const k = (y * W + x) * 4;
        d[k] = col[0];
        d[k + 1] = col[1];
        d[k + 2] = col[2];
        d[k + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  _buildSky() {
    const W = this.viewW;
    const H = this.viewH;
    const C = this.C;
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    this._skyBands(ctx, W, H, C.sky);
    // Güneş: düz renkli eşmerkezli halkalar (gürültüsüz parıltı)
    const p = new Pen(ctx);
    const sx = Math.round(W * C.sunX);
    const sy = C.sunY;
    const r = C.sunR;
    const bg = C.sky[Math.min(C.sky.length - 1, Math.floor((sy / (H * 0.8)) * C.sky.length))];
    p.circle(sx, sy, r + 6, mix(bg, C.sunGlow, 0.25));
    p.circle(sx, sy, r + 3, mix(bg, C.sunGlow, 0.55));
    p.circle(sx, sy, r, C.sunGlow);
    p.circle(sx, sy, r - 2, C.sun);
    p.rect(sx - 4, sy - 5, 3, 2, '#ffffff');
    p.px(sx - 5, sy - 3, '#ffffff');
    if (this.theme === 'village') {
      // Günbatımı: güneşin önünden geçen yatay ince bulut şeritleri
      p.rect(sx - r - 10, sy + 3, r * 2 + 18, 2, C.cloudShade);
      p.rect(sx - r - 4, sy + 7, r * 2 + 8, 1, C.cloudDeep);
      p.rect(sx - r + 2, sy - 6, r * 2 - 2, 1, C.cloud);
    }
    return c;
  }

  _buildNightSky(rng) {
    const W = this.viewW;
    const H = this.viewH;
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    this._skyBands(ctx, W, H, PAL.skyNight);
    const p = new Pen(ctx);
    // Yıldızlar (üst yarıda yoğun)
    for (let i = 0; i < 70; i++) {
      const x = rng.int(0, W - 1);
      const y = Math.floor(Math.pow(rng.next(), 1.6) * H * 0.6);
      p.px(x, y, rng.chance(0.25) ? PAL.white : PAL.star);
      if (rng.chance(0.08)) {
        p.px(x - 1, y, PAL.skyNight[3]);
        p.px(x + 1, y, PAL.skyNight[3]);
        p.px(x, y - 1, PAL.skyNight[3]);
        p.px(x, y + 1, PAL.skyNight[3]);
      }
    }
    // Ay: hale + krater lekeleri
    const mx = Math.round(W * 0.2);
    const my = 34;
    p.circle(mx, my, 17, mix(PAL.skyNight[1], PAL.moon, 0.12));
    p.circle(mx, my, 14, mix(PAL.skyNight[1], PAL.moon, 0.25));
    p.circle(mx, my, 11, PAL.moon);
    p.circle(mx + 3, my + 2, 9, PAL.moonShade);
    p.circle(mx + 1, my, 9, PAL.moon);
    p.rect(mx - 4, my - 3, 3, 2, PAL.moonShade);
    p.rect(mx + 2, my + 4, 2, 2, PAL.moonShade);
    p.px(mx - 1, my + 5, PAL.moonShade);
    return c;
  }

  // ---------------- Ortak katmanlar ----------------

  _buildMountains(rng, W, H, color, shade, base, terms, snowy) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    const C = this.C;
    const heights = periodicHeights(W, rng, base, terms);
    const snowLine = base - terms[0][0] * 0.55;
    for (let x = 0; x < W; x++) {
      const top = Math.round(H - heights[x]);
      // Eğimi birkaç piksel ileriden ölç: alt-piksel dalgalanmalarında renk titremesi olmaz
      const slope = heights[(x + 3) % W] - heights[(x + W - 3) % W];
      const shaded = slope < -0.6;
      p.rect(x, top, 1, H - top, color);
      if (shaded) {
        const depth = Math.min(H - top, Math.round(5 + (H - top) * 0.3));
        p.rect(x, top, 1, depth, shade);
      }
      if (snowy && heights[x] > snowLine + terms[0][0]) {
        const depth = Math.round((heights[x] - (snowLine + terms[0][0])) * 0.6) + 1;
        p.rect(x, top, 1, depth, shaded ? C.snowShade : C.snow);
      }
    }
    // Etek: yatay atmosfer bandı
    const hazeTop = H - 10;
    for (let x = 0; x < W; x++) {
      const top = Math.round(H - heights[x]);
      const from = Math.max(top, hazeTop);
      p.rect(x, from, 1, H - from, shade);
    }
    return c;
  }

  _drawCloud(p, cx, cy, size, rng) {
    const C = this.C;
    const puffs = [];
    const n = 3 + Math.floor(size / 6);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const r = Math.round(size * (0.35 + Math.sin(t * Math.PI) * 0.45) + rng.range(-1, 1));
      puffs.push({ x: Math.round(cx - size + t * size * 2), y: Math.round(cy - r * 0.4), r });
    }
    for (const f of puffs) p.circle(f.x, f.y + 2, f.r, C.cloudDeep);
    for (const f of puffs) p.circle(f.x, f.y, f.r, C.cloudShade);
    for (const f of puffs) p.circle(f.x - 1, f.y - 2, Math.max(1, f.r - 2), C.cloud);
    p.rect(cx - size - 2, cy + 1, size * 2 + 4, 3, C.cloudDeep);
    p.rect(cx - size, cy, size * 2, 2, C.cloudShade);
  }

  _buildClouds(rng, W, H, count) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    const night = this.theme === 'castle';
    for (let i = 0; i < count; i++) {
      const size = night ? rng.int(8, 14) : rng.int(10, 22);
      const x = Math.round((i + rng.range(0.1, 0.9)) * (W / count));
      const y = rng.int(20, H - 20);
      if (night) {
        // Gece: yalnızca ince, yatay bulut şeritleri (ayı örtmeyen)
        const len = size * 4;
        for (const ox of [0, -W, W]) {
          p.rect(x + ox - len / 2, y, len, 2, this.C.cloudShade);
          p.rect(x + ox - len / 2 + 6, y - 2, len - 12, 2, this.C.cloud);
          p.rect(x + ox - len / 2 + 4, y + 2, len - 8, 1, this.C.cloudDeep);
        }
        continue;
      }
      this._drawCloud(p, x, y, size, new RNG(i * 97 + 1));
      if (x + size * 2 > W) this._drawCloud(p, x - W, y, size, new RNG(i * 97 + 1));
      if (x - size * 2 < 0) this._drawCloud(p, x + W, y, size, new RNG(i * 97 + 1));
    }
    return c;
  }

  // ---------------- Köy katmanları ----------------

  _drawTree(p, x, base, h, kind) {
    const C = this.C;
    p.rect(x - 1, base - 4, 2, 4, PAL.trunk);
    if (kind === 0) {
      for (let i = 0; i < 3; i++) {
        const w = 4 + i * 3;
        const y = base - h + i * Math.round(h / 4);
        p.triUp(x - Math.floor(w / 2), y, w, Math.round(h / 2.2), i === 2 ? C.treeDark : C.tree);
      }
      p.px(x, base - h, C.treeLight);
    } else {
      const r = Math.round(h / 3);
      p.circle(x, base - 4 - r, r, C.treeDark);
      p.circle(x - 1, base - 5 - r, r - 1, C.tree);
      p.circle(x - 2, base - 6 - r, Math.max(1, r - 3), C.treeLight);
    }
  }

  _buildHills(rng, W, H) {
    const C = this.C;
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    const heights = periodicHeights(W, rng, 30, [[10, 2], [6, 5], [2, 13]]);
    for (let x = 0; x < W; x++) {
      const top = Math.round(H - heights[x]);
      const slope = heights[(x + 3) % W] - heights[(x + W - 3) % W];
      p.rect(x, top, 1, H - top, C.hill);
      if (slope < -0.5) p.rect(x, top, 1, Math.min(H - top, 4), C.hillShade);
      else if (slope > 0.5) p.px(x, top, C.treeLight);
    }
    for (let x = 6; x < W; x += rng.int(10, 22)) {
      const top = Math.round(H - heights[x]);
      const h = rng.int(10, 18);
      const kind = rng.chance(0.55) ? 0 : 1;
      this._drawTree(p, x, top + 2, h, kind);
      if (x < 12) this._drawTree(p, x + W, top + 2, h, kind);
      if (x > W - 12) this._drawTree(p, x - W, top + 2, h, kind);
    }
    return c;
  }

  _drawHouse(p, rng, x, base, w, h) {
    const wallTop = base - h;
    p.rect(x, wallTop, w, h, PAL.houseWall);
    p.rect(x + w - 3, wallTop, 3, h, PAL.houseWallShade);
    p.rect(x, wallTop, w, 1, PAL.houseWood);
    p.rect(x, wallTop, 1, h, PAL.houseWood);
    p.rect(x + w - 1, wallTop, 1, h, PAL.houseWood);
    p.rect(x + Math.floor(w / 2), wallTop, 1, h, PAL.houseWood);
    const roofH = Math.round(w * 0.55);
    p.triUp(x - 3, wallTop - roofH, w + 6, roofH, PAL.roof);
    p.rect(x - 3, wallTop - 1, w + 6, 2, PAL.roofDark);
    for (let i = 2; i < roofH; i += 3) {
      const rw = Math.round(((w + 6) * (i + 1)) / roofH);
      p.rect(x - 3 + Math.floor((w + 6 - rw) / 2), wallTop - roofH + i, rw, 1, PAL.roofShade);
    }
    if (rng.chance(0.7)) {
      const chx = x + Math.round(w * 0.7);
      p.rect(chx, wallTop - roofH + 2, 3, Math.round(roofH * 0.6), PAL.roofDark);
      p.rect(chx - 1, wallTop - roofH + 1, 5, 1, PAL.houseWood);
      p.circle(chx + 1, wallTop - roofH - 3, 2, PAL.smoke);
      p.circle(chx + 3, wallTop - roofH - 7, 1, PAL.smoke);
    }
    const winY = wallTop + 4;
    const lit = (a) => (a ? PAL.window : PAL.windowDark);
    p.rect(x + 3, winY, 3, 3, lit(rng.chance(this.C.litChance)));
    p.rect(x + w - 7, winY, 3, 3, lit(rng.chance(this.C.litChance)));
    p.px(x + 4, winY, PAL.houseWood);
    p.px(x + w - 6, winY, PAL.houseWood);
    const dx = x + Math.floor(w / 2) - 2;
    p.rect(dx, base - 6, 4, 6, PAL.houseWood);
    p.px(dx + 3, base - 3, PAL.window);
  }

  _buildVillage(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    const base = H - 4;
    p.rect(0, base, W, H - base, this.C.hillShade);
    for (let x = 0; x < W; x += 4) p.rect(x, base - 4, 1, 4, PAL.fence);
    p.rect(0, base - 3, W, 1, PAL.fence);
    let x = 8;
    while (x < W - 40) {
      const w = rng.int(18, 28);
      const h = rng.int(14, 22);
      this._drawHouse(p, rng, x, base, w, h);
      if (rng.chance(0.5)) this._drawTree(p, x + w + 8, base, rng.int(12, 18), 1);
      x += w + rng.int(22, 46);
    }
    return c;
  }

  // ---------------- Kale katmanları ----------------

  /** Mazgallı (diş diş) üst kenar çizer. */
  _battlements(p, x, y, w, color, tooth = 4, gap = 3) {
    for (let bx = x; bx < x + w; bx += tooth + gap) p.rect(bx, y - 4, Math.min(tooth, x + w - bx), 4, color);
  }

  _buildTowers(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    const base = H;
    // Alçak sur bandı
    p.rect(0, base - 28, W, 28, PAL.castleFar);
    this._battlements(p, 0, base - 28, W, PAL.castleFar, 5, 4);
    let x = 10;
    while (x < W - 30) {
      const w = rng.int(18, 30);
      const h = rng.int(60, 110);
      const top = base - h;
      p.rect(x, top, w, h, PAL.castleFar);
      p.rect(x + w - 4, top, 4, h, PAL.castleFarShade);
      this._battlements(p, x - 2, top, w + 4, PAL.castleFar, 4, 3);
      // Sivri çatılı kule (bazıları)
      if (rng.chance(0.45)) {
        p.triUp(x - 2, top - 22, w + 4, 22, PAL.castleFarShade);
        p.rect(x + Math.floor(w / 2), top - 28, 1, 6, PAL.castleFarShade);
        p.rect(x + Math.floor(w / 2) + 1, top - 28, 4, 3, PAL.banner);
      }
      // Işıklı pencereler
      for (let wy = top + 10; wy < base - 34; wy += rng.int(14, 20)) {
        if (rng.chance(0.55)) {
          const wx = x + rng.int(4, Math.max(5, w - 8));
          p.rect(wx, wy, 2, 4, PAL.castleWin);
          p.px(wx, wy, mix(PAL.castleWin, '#ffffff', 0.4));
        }
      }
      x += w + rng.int(30, 70);
    }
    return c;
  }

  /**
   * Yakın sur duvarı: mazgallar, kemerli nişler, zincir ve sancaklar.
   * Meşale konumları kaydedilir; alevler draw() içinde her kare çizilir (animasyon).
   */
  _buildRampart(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    const top = 22;
    p.rect(0, top, W, H - top, PAL.castleMid);
    // Tuğla dokusu (seyrek yatay derzler)
    for (let y = top + 8; y < H; y += 8) {
      p.rect(0, y, W, 1, PAL.castleMidShade);
      const off = ((y - top) / 8) % 2 === 0 ? 0 : 8;
      for (let x = off; x < W; x += 16) p.rect(x, y - 7, 1, 7, PAL.castleMidShade);
    }
    // Mazgallar + üst parlak kenar
    this._battlements(p, 0, top, W, PAL.castleMid, 10, 6);
    p.rect(0, top, W, 1, PAL.castleMidLight);
    for (let x = 0; x < W; x += 16) p.rect(x, top - 4, 10, 1, PAL.castleMidLight);

    const torches = [];
    const N = 4;
    const seg = W / N;
    for (let i = 0; i < N; i++) {
      const ax = Math.round(i * seg + seg / 2);
      // Kemerli niş (koyu iç + dekoratif kilit taşı)
      const aw = 22;
      const ay = top + 22;
      p.rect(ax - aw / 2, ay, aw, H - ay, PAL.castleMidShade);
      p.rect(ax - aw / 2 + 3, ay - 4, aw - 6, 4, PAL.castleMidShade);
      p.rect(ax - aw / 2 + 6, ay - 7, aw - 12, 3, PAL.castleMidShade);
      p.rect(ax - 2, ay - 10, 4, 4, PAL.castleMidLight);
      p.rect(ax - aw / 2 - 1, ay, 1, H - ay, PAL.castleMidLight);
      // Niş içinde asılı zincir
      for (let cy = ay - 4; cy < ay + 26; cy += 4) {
        p.rect(ax - 1, cy, 2, 3, PAL.ironDark);
        p.px(ax - 1, cy, PAL.iron);
      }
      p.rect(ax - 3, ay + 26, 6, 3, PAL.ironDark);
      // Sancak (her ikinci nişin yanında)
      if (i % 2 === 0) {
        const bx = ax + Math.round(seg / 2) - 6;
        p.rect(bx, top + 6, 12, 2, PAL.woodDark);
        p.rect(bx + 1, top + 8, 10, 30, PAL.bannerDark);
        p.rect(bx + 1, top + 8, 2, 30, PAL.banner);
        p.rect(bx + 4, top + 16, 4, 5, PAL.goldDark);
        for (let k = 0; k < 4; k++) {
          p.rect(bx + 1 + k, top + 38 + k, 4 - k, 1, PAL.bannerDark);
          p.rect(bx + 7, top + 38 + k, 4 - k, 1, PAL.bannerDark);
        }
      }
      // Meşale braketi (alevi animasyonlu çizilecek)
      const tx = ax + Math.round(seg / 4);
      const ty = top + 34;
      p.rect(tx - 1, ty, 3, 8, PAL.ironDark);
      p.rect(tx - 3, ty - 2, 7, 2, PAL.iron);
      torches.push({ x: tx, y: ty - 3 });
    }
    return { img: c, fx: 0.45, fy: 0.5, lift: 0, drift: 0, torches };
  }

  // ---------------- Kanalizasyon katmanları ----------------

  _buildSewerSky(rng) {
    const W = this.viewW;
    const H = this.viewH;
    const c = makeCanvas(W, H);
    this._skyBands(c.getContext('2d'), W, H, PAL.sewerSky);
    const p = new Pen(c.getContext('2d'));
    // Tavandan sızan soluk ışık huzmeleri (rögar ızgaraları)
    for (let i = 0; i < 4; i++) {
      const x = rng.int(20, W - 40);
      p.rect(x, 0, 8, 3, PAL.sewerArchLight);
      for (let y = 3; y < 90; y += 2) p.px(x + 2 + ((y >> 2) % 4), y, mix(PAL.sewerSky[2], PAL.fog, 0.25));
    }
    return c;
  }

  /** Tonoz kemerli tünel duvarı: koyu kemer açıklıkları, tuğla derzleri. */
  _buildSewerArches(rng, W, H, color, shade, near) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    const top = near ? 20 : 8;
    p.rect(0, top, W, H - top, color);
    for (let y = top + 6; y < H; y += 6) p.rect(0, y, W, 1, shade);
    const span = near ? 128 : 96;
    for (let x = 0; x < W; x += span) {
      const aw = span - (near ? 34 : 26);
      const ax = x + Math.floor((span - aw) / 2);
      const ay = top + (near ? 30 : 22);
      // Yarım daire kemer + dikdörtgen gövde (koyu açıklık)
      p.circle(ax + aw / 2, ay, aw / 2, shade);
      p.rect(ax, ay, aw, H - ay, shade);
      p.circle(ax + aw / 2, ay + 2, aw / 2 - 3, PAL.sewerSky[0]);
      p.rect(ax + 3, ay + 2, aw - 6, H - ay - 2, PAL.sewerSky[0]);
      // Kilit taşı
      p.rect(ax + aw / 2 - 3, ay - aw / 2 - 2, 6, 5, near ? PAL.sewerBrickLight : PAL.sewerArchLight);
      // Kemer içinde akan balçık izi
      if (rng.chance(0.6)) p.rect(ax + rng.int(4, aw - 6), ay + 8, 2, H - ay - 8, PAL.slimeDark);
    }
    return c;
  }

  _buildPipes(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    // Yatay ana borular
    for (const [y, t] of [[30, 8], [70, 6]]) {
      p.rect(0, y, W, t, PAL.pipeDark);
      p.rect(0, y + 1, W, t - 3, PAL.pipe);
      p.rect(0, y + 1, W, 1, PAL.pipeLight);
      for (let x = rng.int(10, 40); x < W; x += rng.int(60, 110)) {
        p.rect(x, y - 2, 6, t + 4, PAL.pipeDark);              // kelepçe
        p.rect(x + 1, y - 1, 4, 1, PAL.pipeLight);
      }
    }
    // Dikey borular ve vanalar
    for (let x = 20; x < W - 10; x += rng.int(70, 130)) {
      const w = rng.int(6, 10);
      p.rect(x, 0, w, H, PAL.pipeDark);
      p.rect(x + 1, 0, w - 3, H, PAL.pipe);
      p.rect(x + 1, 0, 1, H, PAL.pipeLight);
      const vy = rng.int(90, H - 20);
      p.circle(x + Math.floor(w / 2), vy, 5, '#8e2436');
      p.rect(x + Math.floor(w / 2) - 1, vy - 5, 2, 10, PAL.bannerLight);
      // Sızıntı
      p.rect(x + w - 1, vy + 6, 2, rng.int(8, 20), PAL.slime);
    }
    return c;
  }

  /** Alt kanal: akan bulanık su şeridi (drift ile akar). */
  _buildChannel(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, 0, W, H, PAL.water);
    p.rect(0, 0, W, 2, PAL.sewerFloorDark);
    for (let i = 0; i < 26; i++) {
      const x = rng.int(0, W - 10);
      const y = rng.int(4, H - 3);
      p.rect(x, y, rng.int(4, 10), 1, i % 3 ? PAL.waterLight : PAL.slime);
    }
    return c;
  }

  // ---------------- Orman katmanları ----------------

  /** Gradyanlı düz gökyüzü (güneşsiz, sisli). */
  _buildSkyPlain() {
    const c = makeCanvas(this.viewW, this.viewH);
    this._skyBands(c.getContext('2d'), this.viewW, this.viewH, this.C.sky);
    return c;
  }

  _drawPine(p, x, base, h, color, shade) {
    p.rect(x - 1, base - 6, 3, 6, shade);
    const tiers = 4;
    for (let i = 0; i < tiers; i++) {
      const w = Math.round(h * 0.25 + i * h * 0.12);
      const y = base - h + Math.round(i * h * 0.2);
      p.triUp(x - Math.floor(w / 2), y, w, Math.round(h * 0.32), color);
      p.rect(x + 1, y + Math.round(h * 0.18), Math.floor(w / 2) - 1, 2, shade);
    }
  }

  _buildPines(rng, W, H, color, shade, density, maxH) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    const heights = periodicHeights(W, rng, 16, [[6, 2], [3, 5]]);
    for (let x = 0; x < W; x++) p.rect(x, Math.round(H - heights[x]), 1, Math.round(heights[x]), color);
    const step = Math.round(14 / density);
    for (let x = 4; x < W; x += rng.int(step - 4, step + 4)) {
      const base = Math.round(H - heights[x]) + 4;
      const h = rng.int(Math.round(maxH * 0.6), maxH) + Math.round(maxH * 1.2);
      this._drawPine(p, x, base, h, color, shade);
      if (x < 20) this._drawPine(p, x + W, base, h, color, shade);
      if (x > W - 20) this._drawPine(p, x - W, base, h, color, shade);
    }
    return c;
  }

  /** Yarı saydam sis bandı: dalgalı üst kenar, kendi hızında süzülür. */
  _buildFog(rng, W, H, alpha) {
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    const p = new Pen(ctx);
    const heights = periodicHeights(W, rng, H * 0.55, [[5, 3], [3, 7]]);
    ctx.globalAlpha = alpha;
    for (let x = 0; x < W; x++) {
      const top = Math.round(H - heights[x]);
      p.rect(x, top, 1, H - top, PAL.fog);
      p.rect(x, top, 1, 2, '#d4e0d4');
    }
    ctx.globalAlpha = 1;
    return c;
  }

  // ---------------- Tren katmanları ----------------

  _buildMesas(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    let x = 0;
    while (x < W) {
      const w = rng.int(40, 90);
      const h = rng.int(30, H - 10);
      const top = H - h;
      p.rect(x + 6, top, w - 12, h, PAL.desertMid);
      p.triUp(x, top + 4, 14, h - 4, PAL.desertMid);
      p.triUp(x + w - 14, top + 4, 14, h - 4, PAL.desertMidShade);
      p.rect(x + 6, top, w - 12, 2, PAL.sand);
      for (let y = top + 8; y < H; y += 9) p.rect(x + 8, y, w - 16, 1, PAL.desertMidShade);
      x += w + rng.int(10, 50);
    }
    return c;
  }

  /** Yakın çöl: telgraf direkleri ve kaktüsler (hızlı akar). */
  _buildDesertNear(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, H - 8, W, 8, PAL.sandDark);
    p.rect(0, H - 8, W, 1, PAL.sand);
    // Telgraf direkleri + teller
    for (let x = 20; x < W; x += 128) {
      p.rect(x, 4, 3, H - 10, PAL.pole);
      p.rect(x - 6, 8, 15, 2, PAL.pole);
      p.px(x - 5, 7, PAL.rivet);
      p.px(x + 7, 7, PAL.rivet);
    }
    for (let x = 0; x < W; x++) {
      const k = (x % 128) / 128;
      const sag = Math.round(Math.sin(k * Math.PI) * 5);
      p.px(x, 8 + sag, PAL.pole);
    }
    // Kaktüsler
    for (let x = rng.int(50, 70); x < W - 10; x += rng.int(80, 150)) {
      const h = rng.int(14, 24);
      p.rect(x, H - 8 - h, 4, h, PAL.leaf);
      p.rect(x + 1, H - 8 - h, 1, h, PAL.leafLight);
      p.rect(x - 4, H - 8 - h + 6, 4, 3, PAL.leaf);
      p.rect(x - 4, H - 8 - h + 1, 3, 6, PAL.leaf);
      p.rect(x + 4, H - 8 - h + 9, 4, 3, PAL.leaf);
      p.rect(x + 5, H - 8 - h + 4, 3, 6, PAL.leaf);
    }
    return c;
  }

  /** Raylar ve traversler (çok hızlı akar — hız hissi). */
  _buildRails(W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, 0, W, H, PAL.sandDark);
    for (let x = 0; x < W; x += 16) p.rect(x, 8, 9, 6, PAL.sleeper);
    p.rect(0, 6, W, 3, PAL.rail);
    p.rect(0, 6, W, 1, '#c8c8d0');
    p.rect(0, 9, W, 1, PAL.railDark);
    p.rect(0, 16, W, H - 16, PAL.desertMidShade);
    for (let x = 4; x < W; x += 23) p.px(x, 18 + (x % 5), PAL.sand);
    return c;
  }

  // ---------------- Paket B: Demir Fabrika ----------------

  /** Uzak bacalar: ince yüksek silüetler, tepelerinde duman topakları ve kırmızı ikaz ışığı. */
  _buildStacks(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, H - 20, W, 20, PAL.fBuildShade);
    for (let x = 10; x < W - 12; x += rng.int(36, 70)) {
      const w = rng.int(6, 10);
      const h = rng.int(70, H - 10);
      p.rect(x, H - h, w, h, PAL.fBuildShade);
      p.rect(x - 1, H - h, w + 2, 3, PAL.fBuild);
      for (let y = H - h + 10; y < H - 20; y += 14) p.rect(x, y, w, 1, PAL.fBuild);
      p.px(x + Math.floor(w / 2), H - h - 1, PAL.bandana);
      for (let i = 0; i < 4; i++) {
        p.circle(x + w / 2 + i * 4, H - h - 6 - i * 6, 3 + i, mix(PAL.smogShade, PAL.factorySky[1], 0.3));
      }
    }
    return c;
  }

  /** Fabrika halleri: testere dişli çatılar, ışıklı pencere bantları. */
  _buildHalls(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    let x = 0;
    while (x < W) {
      const w = rng.int(50, 90);
      const h = rng.int(40, H - 20);
      const top = H - h;
      p.rect(x, top, w, h, PAL.fBuild);
      p.rect(x + w - 4, top, 4, h, PAL.fBuildShade);
      // Testere dişi çatı
      for (let sx = x; sx < x + w - 10; sx += 12) {
        for (let i = 0; i < 10; i++) p.rect(sx + i, top - 10 + i, 1, 10 - i, PAL.fBuild);
        p.rect(sx + 10, top - 10, 2, 10, PAL.fBuildLight);
      }
      // Pencere bandı
      for (let wy = top + 8; wy < H - 10; wy += 16) {
        for (let wx = x + 4; wx < x + w - 8; wx += 7) {
          p.rect(wx, wy, 4, 5, rng.chance(0.7) ? PAL.fWin : PAL.fBuildShade);
        }
      }
      x += w + rng.int(4, 20);
    }
    return c;
  }

  /** Yakın vinç kirişleri ve borular (kafes desenli). */
  _buildGantries(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    // Üst yatay kiriş (kafes)
    const by = 26;
    p.rect(0, by, W, 3, PAL.steelDeep);
    p.rect(0, by + 12, W, 3, PAL.steelDeep);
    for (let x = 0; x < W; x += 12) {
      p.line(x, by + 2, x + 6, by + 13, PAL.steelDeep);
      p.line(x + 6, by + 13, x + 12, by + 2, PAL.steelDeep);
    }
    // Dikey destekler + kanca
    for (let x = 30; x < W; x += 128) {
      p.rect(x, by, 6, H - by, PAL.steelDeep);
      p.rect(x + 1, by, 1, H - by, PAL.steelDark);
      p.rect(x + 40, by + 15, 1, 30, PAL.steelDark);
      p.rect(x + 37, by + 45, 7, 3, PAL.steelDark);
      p.rect(x + 37, by + 48, 2, 4, PAL.steelDark);
    }
    // Alt boru hattı
    p.rect(0, H - 22, W, 8, PAL.steelDeep);
    p.rect(0, H - 21, W, 2, PAL.steelDark);
    for (let x = rng.int(8, 30); x < W; x += rng.int(50, 90)) {
      p.rect(x, H - 24, 5, 12, PAL.fBuildShade);
      p.px(x + 2, H - 23, PAL.fWin);
    }
    return c;
  }

  /** Akan lav nehri (drift ile akar; çizimde üstünde nabız gibi atan parıltı). */
  _buildLavaRiver(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, 0, W, H, PAL.lavaDark);
    p.rect(0, 0, W, 2, PAL.lava);
    p.rect(0, 0, W, 1, PAL.lavaLight);
    for (let i = 0; i < 30; i++) {
      p.rect(rng.int(0, W - 10), rng.int(3, H - 2), rng.int(3, 10), 1, i % 3 ? PAL.lava : PAL.lavaDeep);
    }
    return c;
  }

  // ---------------- Paket B: Gökyüzü Kulesi ----------------

  /** Fırtınalı gök: koyu bantlar + üstte yoğun bulut tavanı. */
  _buildStormSky(rng) {
    const W = this.viewW;
    const H = this.viewH;
    const c = makeCanvas(W, H);
    this._skyBands(c.getContext('2d'), W, H, PAL.skyStorm);
    const p = new Pen(c.getContext('2d'));
    const heights = periodicHeights(W, rng, 24, [[6, 2], [4, 5], [2, 11]]);
    for (let x = 0; x < W; x++) {
      p.rect(x, 0, 1, Math.round(heights[x]), PAL.spireShade);
      p.px(x, Math.round(heights[x]), PAL.spire);
    }
    for (let i = 0; i < 20; i++) p.px(rng.int(0, W - 1), rng.int(40, 100), PAL.skyStorm[4]);
    return c;
  }

  /** Uzak kule sivrileri (bulut denizinden yükselir). */
  _buildSpires(rng, W, H, color, shade) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    let x = rng.int(0, 30);
    while (x < W - 16) {
      const w = rng.int(10, 20);
      const h = rng.int(60, H - 20);
      const top = H - h;
      p.rect(x, top, w, h, color);
      p.rect(x + w - 3, top, 3, h, shade);
      p.triUp(x - 2, top - 18, w + 4, 18, color);
      p.rect(x + Math.floor(w / 2), top - 26, 1, 8, shade);
      for (let y = top + 8; y < H - 10; y += rng.int(12, 18)) {
        if (rng.chance(0.5)) p.rect(x + 3, y, 2, 3, PAL.boltGlow);
      }
      x += w + rng.int(30, 90);
    }
    return c;
  }

  /** Bulut denizi: dalgalı üst kenar, kendi hızıyla akar. */
  _buildCloudSea(rng, W, H, body, top) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    const heights = periodicHeights(W, rng, H * 0.6, [[6, 3], [4, 7], [2, 13]]);
    for (let x = 0; x < W; x++) {
      const y = Math.round(H - heights[x]);
      p.rect(x, y, 1, H - y, body);
      p.rect(x, y, 1, 2, top);
    }
    return c;
  }

  /** Şimşek: deterministik aralıklarla gökte zikzak çakar, ekran hafifçe aydınlanır. */
  _drawLightning(r, time) {
    const PERIOD = 4.6;
    const idx = Math.floor(time / PERIOD);
    const local = time - idx * PERIOD;
    if (local > 0.24) return;
    const on = local < 0.07 || (local > 0.12 && local < 0.19);
    if (!on) return;
    const h = ihash(idx + 17);
    r.setAlpha(0.12);
    r.rect(0, 0, this.viewW, this.viewH, PAL.boltGlow);
    r.setAlpha(1);
    let x = 30 + (h % (this.viewW - 60));
    let y = 18;
    let k = h;
    while (y < 120) {
      k = ihash(k);
      const nx = x + ((k % 13) - 6);
      const ny = y + 6 + (k % 6);
      r.rect(Math.min(x, nx), y, Math.abs(nx - x) + 2, ny - y, PAL.bolt);
      if (k % 5 === 0) r.rect(nx, ny, 6 * ((k & 1) ? 1 : -1), 1, PAL.boltGlow);
      x = nx;
      y = ny;
    }
  }

  // ---------------- Paket B: İmparatorluk Kalesi ----------------

  _buildCitadelSpires(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, H - 30, W, 30, PAL.citFarShade);
    this._battlements(p, 0, H - 30, W, PAL.citFarShade, 5, 4);
    let x = 14;
    while (x < W - 30) {
      const w = rng.int(16, 26);
      const h = rng.int(70, H - 10);
      const top = H - h;
      p.rect(x, top, w, h, PAL.citFarShade);
      p.triUp(x - 3, top - 24, w + 6, 24, PAL.citFarShade);
      p.rect(x + Math.floor(w / 2), top - 32, 1, 8, PAL.impGoldDark);
      p.rect(x + Math.floor(w / 2) - 2, top - 30, 5, 1, PAL.impGoldDark);
      for (let wy = top + 10; wy < H - 36; wy += rng.int(14, 22)) {
        if (rng.chance(0.6)) p.rect(x + rng.int(3, w - 6), wy, 2, 4, PAL.bloodSun);
      }
      x += w + rng.int(30, 60);
    }
    return c;
  }

  /** Altın/siyah sütunlu revak: sütun aralarında kızıl sancaklar ve meşaleler. */
  _buildColonnade(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    const top = 20;
    // Saçak (arşitrav)
    p.rect(0, top, W, 10, PAL.obsidian);
    p.rect(0, top, W, 2, PAL.impGold);
    p.rect(0, top + 8, W, 2, PAL.impGoldDark);
    for (let x = 0; x < W; x += 8) p.rect(x, top + 3, 4, 4, PAL.obsidianLight);
    const torches = [];
    const N = 4;
    const seg = W / N;
    for (let i = 0; i < N; i++) {
      const cx = Math.round(i * seg + 10);
      // Sütun: siyah gövde, altın başlık ve kaide, yivler
      p.rect(cx, top + 10, 18, H - top - 10, PAL.obsidian);
      p.rect(cx + 2, top + 10, 2, H - top - 10, PAL.obsidianLight);
      for (let k = 6; k < 16; k += 4) p.rect(cx + k, top + 14, 1, H - top - 20, PAL.obsidianDark);
      p.rect(cx - 3, top + 10, 24, 5, PAL.impGold);
      p.rect(cx - 3, top + 10, 24, 1, PAL.impGoldLight);
      p.rect(cx - 3, H - 8, 24, 8, PAL.impGoldDark);
      p.rect(cx - 3, H - 8, 24, 1, PAL.impGold);
      // Sütunlar arası sancak
      const bx = cx + Math.round(seg / 2) + 2;
      p.rect(bx - 1, top + 12, 16, 2, PAL.impGoldDark);
      p.rect(bx, top + 14, 14, 44, PAL.carpetDark);
      p.rect(bx, top + 14, 3, 44, PAL.carpet);
      p.rect(bx + 5, top + 24, 4, 4, PAL.impGold);
      p.px(bx + 6, top + 23, PAL.impGoldLight);
      for (let k = 0; k < 5; k++) {
        p.rect(bx + k, top + 58 + k, 5 - k, 1, PAL.carpetDark);
        p.rect(bx + 9, top + 58 + k, 5 - k, 1, PAL.carpetDark);
      }
      // Meşale braketi (alev draw() içinde animasyonlu)
      const tx = cx + 24;
      const ty = top + 70;
      p.rect(tx - 1, ty, 3, 8, PAL.impGoldDark);
      p.rect(tx - 3, ty - 2, 7, 2, PAL.impGold);
      torches.push({ x: tx, y: ty - 3 });
    }
    return { img: c, fx: 0.42, fy: 0.45, lift: 0, drift: 0, torches };
  }

  // ---------------- Paket C: Çöl Harabeleri, Gece Limanı, Buzul Zirvesi, Neon Çatılar ----------------

  _buildPyramids(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    const dunes = periodicHeights(W, rng, 34, [[10, 2], [5, 5]]);
    for (let x = 0; x < W; x++) {
      const top = Math.round(H - dunes[x]);
      p.rect(x, top, 1, H - top, PAL.duneFar);
      p.px(x, top, PAL.sandstoneLight);
    }
    for (const [px, pw, ph] of [[70, 96, 68], [260, 124, 86], [470, 84, 58]]) {
      const top = H - 24 - ph;
      p.triUp(px, top, pw, ph, PAL.duneFar);
      for (let i = 0; i < ph; i++) {
        const hw = Math.max(1, Math.round(((pw / 2) * (i + 1)) / ph));
        p.rect(px + Math.floor(pw / 2), top + i, hw, 1, PAL.duneFarShade);
      }
      p.triUp(px + Math.floor(pw * 0.36), top, Math.max(8, Math.round(pw * 0.28)), Math.round(ph * 0.28), PAL.impGold);
    }
    return c;
  }

  _buildDesertRuins(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, H - 14, W, 14, PAL.duneNearShade);
    p.rect(0, H - 14, W, 2, PAL.sandstone);
    for (let x = 24; x < W - 24; x += rng.int(72, 110)) {
      const h = rng.int(44, H - 22);
      const top = H - 14 - h;
      p.rect(x, top, 14, h, PAL.sandstoneDark);
      p.rect(x + 1, top, 3, h, PAL.sandstone);
      p.rect(x - 3, top, 20, 4, PAL.sandstone);
      p.rect(x - 2, H - 18, 18, 4, PAL.sandstoneDark);
      for (let y = top + 10; y < H - 22; y += 8) p.rect(x + 4, y, 6, 2, PAL.sandstoneDeep);
    }
    return c;
  }

  _buildHarborCranes(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, H - 26, W, 26, PAL.harborFarShade);
    for (let x = 18; x < W - 30; x += rng.int(90, 140)) {
      const top = rng.int(22, 48);
      // Kafes vinç ayakları + yatay kol
      p.line(x, H - 26, x + 8, top, PAL.harborFar, 2);
      p.line(x + 22, H - 26, x + 14, top, PAL.harborFar, 2);
      p.rect(x - 16, top, 66, 3, PAL.harborFar);
      p.line(x + 11, top - 10, x + 46, top, PAL.harborFar);
      p.line(x + 11, top - 10, x - 14, top, PAL.harborFar);
      p.rect(x + 10, top - 12, 3, 12, PAL.harborFar);
      p.px(x + 48, top - 1, PAL.bandana);
      p.vline(x + 36, top + 3, 28, PAL.harborFar);
    }
    return c;
  }

  _buildContainerYard(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, H - 14, W, 14, PAL.pierDeep);
    p.rect(0, H - 14, W, 2, PAL.pierDark);
    const cols = [PAL.contBlueDark, PAL.contRedDark, PAL.contAmber, PAL.pierDark];
    let x = 8;
    while (x < W - 36) {
      const stacks = rng.int(1, 3);
      for (let s = 0; s < stacks; s++) {
        const y = H - 14 - (s + 1) * 16;
        const col = rng.pick(cols);
        p.rect(x, y, 32, 15, col);
        p.rect(x, y, 32, 1, PAL.pierLight);
        for (let rx = x + 3; rx < x + 30; rx += 4) p.vline(rx, y + 2, 12, PAL.harborFarShade);
      }
      // Liman sokak lambası
      if (rng.chance(0.5)) {
        p.rect(x + 36, H - 56, 2, 42, PAL.pierDark);
        p.rect(x + 33, H - 57, 6, 2, PAL.pierLight);
        p.rect(x + 34, H - 55, 3, 2, PAL.yellow);
      }
      x += rng.int(44, 72);
    }
    return c;
  }

  _buildHarborSea(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, 0, W, H, PAL.harborWater);
    p.rect(0, 0, W, 2, PAL.harborWaterLight);
    p.rect(0, 0, W, 1, PAL.harborWaterFoam);
    for (let i = 0; i < 28; i++) {
      p.rect(rng.int(0, W - 10), rng.int(3, H - 3), rng.int(4, 12), 1, i % 3 === 0 ? PAL.harborWaterFoam : PAL.harborWaterLight);
    }
    return c;
  }

  _buildAuroraSky(rng) {
    const W = this.viewW;
    const H = this.viewH;
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    this._skyBands(ctx, W, H, PAL.glacierSky);
    const p = new Pen(ctx);
    for (let i = 0; i < 36; i++) p.px(rng.int(0, W - 1), rng.int(4, 88), PAL.white);
    // Kuzey ışıkları (aurora şeritleri)
    ctx.globalAlpha = 0.28;
    for (let x = 0; x < W; x++) {
      const y1 = Math.round(28 + Math.sin((x / W) * Math.PI * 4) * 9 + Math.sin((x / W) * Math.PI * 10) * 3);
      p.rect(x, y1, 1, 14, PAL.auroraGreen);
      p.rect(x, y1 + 4, 1, 8, PAL.auroraCyan);
    }
    ctx.globalAlpha = 1;
    return c;
  }

  _buildIceCliffs(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    let x = 0;
    while (x < W) {
      const w = rng.int(22, 48);
      const h = rng.int(34, H - 12);
      p.triUp(x, H - h, w, h, PAL.iceDark);
      p.triUp(x + 3, H - h + 4, Math.max(4, w - 10), h - 4, PAL.iceMid);
      p.vline(x + Math.floor(w / 2), H - h + 2, h - 2, PAL.iceLight);
      x += w - rng.int(4, 10);
    }
    return c;
  }

  _buildNeonTowers(rng, W, H, bodyCol, shadeCol, signs) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, H - 20, W, 20, shadeCol);
    const winCols = [PAL.neonCyan, PAL.neonPink, PAL.neonAmber, PAL.neonPurple];
    let x = 4;
    while (x < W - 24) {
      const w = rng.int(24, 48);
      const h = rng.int(58, H - 12);
      const top = H - h;
      p.rect(x, top, w, h, bodyCol);
      p.rect(x + w - 4, top, 4, h, shadeCol);
      p.rect(x, top, w, 1, rng.chance(0.5) ? PAL.neonCyan : PAL.neonPink);
      p.rect(x + Math.floor(w / 2), top - 10, 1, 10, shadeCol);
      p.px(x + Math.floor(w / 2), top - 11, PAL.neonPink);
      for (let wy = top + 6; wy < H - 14; wy += 6) {
        for (let wx = x + 3; wx < x + w - 6; wx += 5) {
          if (rng.chance(0.55)) p.rect(wx, wy, 2, 3, rng.pick(winCols));
        }
      }
      if (signs && rng.chance(0.6)) {
        const sc = rng.chance(0.5) ? PAL.neonCyan : PAL.neonPink;
        p.rect(x - 3, top + 14, 3, 22, sc);
        p.vline(x - 2, top + 16, 18, PAL.white);
      }
      x += w + rng.int(6, 18);
    }
    return c;
  }

  _buildNeonRoofs(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    let x = 0;
    while (x < W) {
      const w = rng.int(44, 82);
      const h = rng.int(26, 56);
      const top = H - h;
      p.rect(x, top, w, h, PAL.neonBack);
      p.rect(x, top, w, 2, PAL.neonPurple);
      p.rect(x + 8, top - 8, 12, 8, PAL.neonWall);
      p.rect(x + w - 14, top - 16, 2, 16, PAL.neonWallLight);
      p.px(x + w - 14, top - 17, PAL.neonCyan);
      x += w + rng.int(10, 26);
    }
    return c;
  }

  // ---------------- Paket D: Volkanik Maden, Biyo-Laboratuvar, Uzay İstasyonu, Omega Reaktör ----------------

  _buildVolcanoPeaks(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, H - 24, W, 24, PAL.basaltDeep);
    for (const [vx, vw, vh] of [[40, 150, 96], [250, 180, 114], [470, 140, 88]]) {
      const top = H - 20 - vh;
      p.triUp(vx, top, vw, vh, PAL.basaltDark);
      // Krater ağzı ve akan lav damarları
      const cw = Math.round(vw * 0.22);
      const cx = vx + Math.floor((vw - cw) / 2);
      p.rect(cx, top, cw, 5, PAL.magmaVein);
      p.rect(cx + 3, top, Math.max(2, cw - 6), 2, PAL.magmaGlow);
      p.line(cx + 4, top + 4, cx - 10, H - 24, PAL.magmaVein, 2);
      p.line(cx + cw - 4, top + 4, cx + cw + 12, H - 24, PAL.lavaDark, 2);
    }
    return c;
  }

  _buildMineShafts(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, 16, W, 5, PAL.mineWoodDark);
    p.rect(0, 16, W, 1, PAL.mineWood);
    for (let x = 20; x < W; x += 96) {
      p.rect(x, 18, 8, H - 18, PAL.mineWoodDark);
      p.rect(x + 1, 18, 2, H - 18, PAL.mineWood);
      p.line(x + 8, 34, x + 22, 20, PAL.mineWoodDark, 2);
      p.line(x, 34, x - 14, 20, PAL.mineWoodDark, 2);
      // Maden feneri
      p.rect(x + 12, 22, 1, 8, PAL.ironDark);
      p.rect(x + 10, 30, 5, 6, PAL.magmaVein);
      p.rect(x + 11, 31, 3, 4, PAL.magmaGlow);
    }
    return c;
  }

  _buildBioPipes(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    for (let y of [28, 64, 108]) {
      p.rect(0, y, W, 6, PAL.labDeep);
      p.rect(0, y + 1, W, 2, PAL.bioGlass);
    }
    for (let x = 24; x < W; x += 80) {
      p.rect(x, 12, 10, H - 12, PAL.labDeep);
      p.vline(x + 2, 12, H - 12, PAL.labDark);
      p.vline(x + 7, 12, H - 12, PAL.bioGreenDark);
    }
    return c;
  }

  _buildBioTanks(rng, W, H, scale) {
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    ctx.globalAlpha = scale < 1 ? 0.7 : 1;
    const p = new Pen(ctx);
    const step = scale < 1 ? 80 : 128;
    for (let x = 18; x < W - 30; x += step) {
      const tw = scale < 1 ? 22 : 30;
      const th = scale < 1 ? 54 : 72;
      const top = H - 14 - th;
      // Steril metal kapaklar + yeşil cam kapsül
      p.rect(x - 2, top - 5, tw + 4, 6, PAL.labDark);
      p.rect(x - 1, top - 5, tw + 2, 2, PAL.labWhite);
      p.rect(x, top, tw, th, PAL.bioGlass);
      p.rect(x + 3, top + 2, tw - 6, th - 4, PAL.bioGreenDark);
      p.rect(x + 5, top + 4, 4, th - 8, PAL.bioGreen);
      p.vline(x + 2, top + 2, th - 4, PAL.bioGlassLight);
      // Kapsül içi silüet + kabarcıklar
      p.rect(x + Math.floor(tw / 2) - 3, top + Math.floor(th * 0.35), 6, 16, PAL.labBack);
      for (let b = 0; b < 4; b++) {
        p.rect(x + rng.int(4, tw - 6), top + rng.int(6, th - 8), 2, 2, PAL.bioGreenLight);
      }
      p.rect(x - 2, H - 14, tw + 4, 14, PAL.labDark);
      p.rect(x - 2, H - 14, tw + 4, 2, PAL.labWhite);
    }
    ctx.globalAlpha = 1;
    return c;
  }

  _buildSpaceSky(rng) {
    const W = this.viewW;
    const H = this.viewH;
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    this._skyBands(ctx, W, H, PAL.spaceSky);
    const p = new Pen(ctx);
    // Yıldız tarlası
    for (let i = 0; i < 65; i++) {
      const col = i % 5 === 0 ? PAL.stationLed : i % 7 === 0 ? PAL.neonPink : PAL.white;
      p.px(rng.int(0, W - 1), rng.int(2, H - 20), col);
    }
    // Halkalı dev gezegen silüeti
    const px = Math.round(W * 0.74);
    const py = 74;
    p.circle(px, py, 28, PAL.planetShade);
    p.circle(px - 3, py - 2, 24, PAL.planetBody);
    p.rect(px - 24, py - 8, 44, 3, PAL.planetBand);
    p.rect(px - 22, py + 4, 40, 2, PAL.planetBand);
    p.line(px - 42, py + 12, px + 42, py - 10, PAL.planetRing, 2);
    p.line(px - 38, py + 13, px + 38, py - 9, PAL.white, 1);
    return c;
  }

  _buildSolarArrays(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    for (let x = 28; x < W - 40; x += 160) {
      const y = rng.int(24, 52);
      p.rect(x, y + 14, 72, 2, PAL.hullTitaniumDark);
      for (let k = 0; k < 4; k++) {
        const bx = x + k * 18;
        p.rect(bx, y, 15, 12, PAL.planetShade);
        p.rect(bx, y, 15, 1, PAL.stationLed);
        p.rect(bx, y + 18, 15, 12, PAL.planetShade);
        p.rect(bx, y + 29, 15, 1, PAL.stationLed);
      }
    }
    return c;
  }

  _buildStationCorridor(rng, W, H) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    p.rect(0, 12, W, 8, PAL.hullTitaniumDeep);
    p.rect(0, 19, W, 1, PAL.stationLed);
    for (let x = 16; x < W; x += 96) {
      p.rect(x, 20, 12, H - 20, PAL.hullTitaniumDeep);
      p.rect(x + 2, 20, 2, H - 20, PAL.hullTitaniumDark);
      // Gözlem penceresi çerçevesi
      p.rect(x + 22, 34, 52, 2, PAL.hullTitaniumDark);
      p.rect(x + 22, 74, 52, 2, PAL.hullTitaniumDark);
      p.px(x + 6, 30, PAL.stationLed);
    }
    return c;
  }

  _buildOmegaSky(rng) {
    const W = this.viewW;
    const H = this.viewH;
    const c = makeCanvas(W, H);
    const ctx = c.getContext('2d');
    this._skyBands(ctx, W, H, PAL.omegaSky);
    const p = new Pen(ctx);
    // Uzak reaktör çekirdek halkaları
    const cx = Math.round(W * 0.5);
    const cy = 86;
    ctx.globalAlpha = 0.25;
    p.circle(cx, cy, 52, PAL.omegaPurple);
    p.circle(cx, cy, 36, PAL.omegaRed);
    ctx.globalAlpha = 0.45;
    p.circle(cx, cy, 18, PAL.omegaCoreLight);
    ctx.globalAlpha = 1;
    for (let i = 0; i < 24; i++) p.px(rng.int(0, W - 1), rng.int(8, H - 30), PAL.omegaPurple);
    return c;
  }

  _buildReactorColumns(rng, W, H, far) {
    const c = makeCanvas(W, H);
    const p = new Pen(c.getContext('2d'));
    const step = far ? 96 : 128;
    const body = far ? PAL.reactorDark : PAL.reactorMetal;
    const glow = far ? PAL.omegaPurple : PAL.omegaRed;
    for (let x = 14; x < W; x += step) {
      const w = far ? 14 : 20;
      p.rect(x, 0, w, H, body);
      p.vline(x + 2, 0, H, PAL.reactorLight);
      p.rect(x + Math.floor(w / 2) - 1, 0, 3, H, glow);
      if (!far) p.vline(x + Math.floor(w / 2), 0, H, PAL.omegaCoreLight);
      // Asılı enerji kabloları
      for (let kx = 0; kx < step - w; kx++) {
        const sag = Math.round(Math.sin((kx / (step - w)) * Math.PI) * (far ? 10 : 16));
        p.px(x + w + kx, 26 + sag, PAL.reactorDark);
        if (!far && kx % 8 === 0) p.px(x + w + kx, 26 + sag, PAL.omegaPurple);
      }
    }
    return c;
  }

  // ---------------- Güncelleme ve çizim ----------------

  update(dt) {
    this.prevTime = this.time;
    // F3: `speed` bölüm betiğiyle değişebilir (tren fren yapınca manzara yavaşlayıp durur)
    this.time += dt * (this.speed ?? 1);
  }

  /** Paralaks meşale alevi: 3 katmanlı titrek dil + ışık halesi. */
  _drawFlame(r, x, y, t, k) {
    const f = Math.sin(t * 13 + k * 1.7) + Math.sin(t * 21 + k * 0.6) * 0.6;
    const h = 6 + Math.round(f * 1.2);
    const sway = Math.round(Math.sin(t * 9 + k) * 0.8);
    r.setAlpha(0.18 + 0.05 * f);
    r.circle(x + 0.5, y - 2, 9, PAL.torchFlame);
    r.setAlpha(1);
    r.rect(x - 2, y - h + 2, 5, h - 1, PAL.torchOuter);
    r.rect(x - 1 + sway, y - h, 3, h - 1, PAL.torchFlame);
    r.rect(x + sway, y - h + 3, 1, h - 4, PAL.torchCore);
  }

  /**
   * @param {import('./Renderer.js').Renderer} r
   * @param {number} camX  interpolasyonlu kamera X (yuvarlanmamış)
   * @param {number} camY  interpolasyonlu kamera Y (yuvarlanmamış)
   * @param {number} alpha sabit adım interpolasyonu (bulut kayması / alev için)
   */
  draw(r, camX, camY, shakeX = 0, shakeY = 0, alpha = 1) {
    const ctx = r.ctx;
    ctx.drawImage(this.sky, 0, 0);
    const prev = this.prevTime ?? this.time;
    const time = prev + (this.time - prev) * alpha;
    if (this.theme === 'sky_tower') this._drawLightning(r, time);
    const camRel = camY - this.camRef;
    for (const L of this.layers) {
      const img = L.img;
      const W = img.width;
      const scroll = camX * L.fx + time * L.drift;
      const ox = r.snap(-(((scroll % W) + W) % W) + shakeX * L.fx);
      const baseScreen = this.groundY - L.lift - camRel * L.fy + shakeY * L.fy;
      const y = r.snap(baseScreen - img.height);
      if (y > this.viewH || y + img.height < 0) continue;
      if (L.glow) {
        // Lav parıltısı: katmanın üstünde nabız gibi atan sıcak hale
        const k = 0.14 + 0.06 * Math.sin(time * 2.6);
        r.setAlpha(k);
        r.rect(0, y - 14, this.viewW, 14, L.glow);
        r.setAlpha(k * 0.6);
        r.rect(0, y - 26, this.viewW, 12, L.glow);
        r.setAlpha(1);
      }
      for (let x = ox; x < this.viewW; x += W) {
        ctx.drawImage(img, x, y);
        if (L.torches) {
          L.torches.forEach((tc, k) => this._drawFlame(r, x + tc.x, y + tc.y, time, k));
        }
      }
    }
  }
}
