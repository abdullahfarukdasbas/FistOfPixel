// Tile haritasını 256×256'lık chunk canvas'larına bir kez önceden çizer;
// oyun sırasında yalnızca görünür chunk'lar drawImage ile basılır (çok hızlı).
// Gizli duvar (SECRET) tile'ları ayrı bir ön plan katmanında, oyuncu içerideyken
// saydamlaşacak şekilde her kare çizilir.

import { T, B, isSolid } from '../world/Tiles.js';
import { makeCanvas } from './SpriteFactory.js';
import { TILE } from './sprites/tileSprites.js';

/** Paket A temalarının tile eşlemesi (sprite adları tileSprites.js'de). */
const THEME_TILES = {
  sewer: {
    groundTop: ['sewer_floorTop'], groundBody: ['sewer_floor0', 'sewer_floor1'],
    stoneTop: 'sewer_brickTop', stoneBody: ['sewer_brick0', 'sewer_brick1'],
    secretHint: 'sewer_fake', oneway: 'sewer_grate', back: 'sewer_back',
  },
  forest: {
    groundTop: ['forest_grass0', 'forest_grass1'], groundBody: ['forest_soil0', 'forest_soil1'],
    stoneTop: 'forest_barkTop', stoneBody: ['forest_bark0', 'forest_bark1'],
    secretTop: 'forest_leaves', secretBody: ['forest_leaves'], secretHint: 'forest_leaves',
    oneway: 'forest_branch', back: 'forest_back',
  },
  train: {
    groundTop: ['train_deckTop'], groundBody: ['train_frame'],
    stoneTop: 'train_roof', stoneBody: ['train_hull0', 'train_hull1'],
    secretHint: 'train_hull1', oneway: 'sewer_grate', back: 'train_back',
  },
  // Paket B
  factory: {
    groundTop: ['factory_floorTop'], groundBody: ['factory_floor0', 'factory_floor1'],
    stoneTop: 'factory_brickTop', stoneBody: ['factory_brick0', 'factory_brick1'],
    secretHint: 'factory_fake', oneway: 'factory_grate', back: 'factory_back',
  },
  sky_tower: {
    groundTop: ['sky_floorTop'], groundBody: ['sky_floor0', 'sky_floor1'],
    stoneTop: 'sky_stoneTop', stoneBody: ['sky_stone0', 'sky_stone1'],
    secretHint: 'sky_fake', oneway: 'sky_gantry', back: 'sky_back',
  },
  imperial_citadel: {
    groundTop: ['cit_floorTop'], groundBody: ['cit_floor0', 'cit_floor1'],
    stoneTop: 'cit_blockTop', stoneBody: ['cit_block0', 'cit_block1'],
    secretHint: 'cit_fake', oneway: 'cit_ledge', back: 'cit_back',
  },
  // Paket C
  desert: {
    groundTop: ['desert_floorTop'], groundBody: ['desert_floor0', 'desert_floor1'],
    stoneTop: 'desert_stoneTop', stoneBody: ['desert_stone0', 'desert_stone1'],
    secretHint: 'desert_fake', oneway: 'desert_plank', back: 'desert_back',
  },
  harbor: {
    groundTop: ['harbor_floorTop'], groundBody: ['harbor_floor0', 'harbor_floor1'],
    stoneTop: 'harbor_contTop', stoneBody: ['harbor_cont0', 'harbor_cont1'],
    secretHint: 'harbor_fake', oneway: 'harbor_catwalk', back: 'harbor_back',
  },
  glacier: {
    groundTop: ['glacier_floorTop'], groundBody: ['glacier_floor0', 'glacier_floor1'],
    stoneTop: 'glacier_stoneTop', stoneBody: ['glacier_stone0', 'glacier_stone1'],
    secretHint: 'glacier_fake', oneway: 'glacier_ledge', back: 'glacier_back',
  },
  neon_city: {
    groundTop: ['neon_floorTop'], groundBody: ['neon_floor0', 'neon_floor1'],
    stoneTop: 'neon_wallTop', stoneBody: ['neon_wall0', 'neon_wall1'],
    secretHint: 'neon_fake', oneway: 'neon_catwalk', back: 'neon_back',
  },
  // Paket D
  volcano: {
    groundTop: ['volc_floorTop'], groundBody: ['volc_floor0', 'volc_floor1'],
    stoneTop: 'volc_stoneTop', stoneBody: ['volc_stone0', 'volc_stone1'],
    secretHint: 'volc_fake', oneway: 'volc_rail', back: 'volc_back',
  },
  biolab: {
    groundTop: ['bio_floorTop'], groundBody: ['bio_floor0', 'bio_floor1'],
    stoneTop: 'bio_wallTop', stoneBody: ['bio_wall0', 'bio_wall1'],
    secretHint: 'bio_fake', oneway: 'bio_grate', back: 'bio_back',
  },
  space_station: {
    groundTop: ['space_floorTop'], groundBody: ['space_floor0', 'space_floor1'],
    stoneTop: 'space_wallTop', stoneBody: ['space_wall0', 'space_wall1'],
    secretHint: 'space_fake', oneway: 'space_catwalk', back: 'space_back',
  },
  omega_reactor: {
    groundTop: ['omega_floorTop'], groundBody: ['omega_floor0', 'omega_floor1'],
    stoneTop: 'omega_wallTop', stoneBody: ['omega_wall0', 'omega_wall1'],
    secretHint: 'omega_fake', oneway: 'omega_grate', back: 'omega_back',
  },
};

/** Asit tile'ı bu temalarda lav olarak çizilir. */
const LAVA_THEMES = new Set(['factory', 'imperial_citadel', 'volcano', 'omega_reactor']);
/** Çim dekoru (çiçek/ot) çizilmeyen temalar. */
const NO_GRASS = new Set([
  'castle', 'sewer', 'train', 'factory', 'sky_tower', 'imperial_citadel',
  'desert', 'harbor', 'glacier', 'neon_city',
  'volcano', 'biolab', 'space_station', 'omega_reactor',
]);

const CHUNK = 256;
const CHUNK_TILES = CHUNK / TILE;

/** Deterministik tile hash'i (varyant seçimi için). */
function hash(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
}

export class TileRenderer {
  /**
   * @param {import('../world/Level.js').Level} level
   * @param {import('./SpriteFactory.js').SpriteBank} bank
   */
  constructor(level, bank) {
    this.level = level;
    this.bank = bank;
    this.chunks = [];
    this.cols = Math.ceil(level.cols / CHUNK_TILES);
    this.rows = Math.ceil(level.rows / CHUNK_TILES);
    this.build();
  }

  /** Bir tile değişirse (ör. kırılan duvar) ilgili chunk yeniden çizilir. */
  rebuildAt(tx, ty) {
    const cx = Math.floor(tx / CHUNK_TILES);
    const cy = Math.floor(ty / CHUNK_TILES);
    this._renderChunk(cx, cy);
  }

  build() {
    this.chunks = [];
    for (let cy = 0; cy < this.rows; cy++) {
      for (let cx = 0; cx < this.cols; cx++) {
        this.chunks.push({ cx, cy, canvas: makeCanvas(CHUNK, CHUNK) });
        this._renderChunk(cx, cy);
      }
    }
  }

  _spriteFor(tx, ty, t) {
    const L = this.level;
    const h = hash(tx, ty);
    if (t === T.ACID) {
      const deep = L.get(tx, ty - 1) === T.ACID;
      if (LAVA_THEMES.has(L.theme)) return this.bank.get(deep ? 'tile_lava' : 'tile_lavaTop');
      return this.bank.get(deep ? 'tile_acid' : 'tile_acidTop');
    }
    if (t === T.QUICKSAND) {
      const deep = L.get(tx, ty - 1) === T.QUICKSAND;
      return this.bank.get(deep ? 'tile_quicksand' : 'tile_quicksandTop');
    }
    if (t === T.ICE) {
      const covered = isSolid(L.get(tx, ty - 1)) || L.get(tx, ty - 1) === T.SECRET;
      return this.bank.get(covered ? 'tile_ice' : 'tile_iceTop');
    }
    if (L.theme === 'castle') return this._castleSprite(tx, ty, t, h);
    if (THEME_TILES[L.theme]) return this._themeSprite(tx, ty, t, h, THEME_TILES[L.theme]);
    switch (t) {
      case T.CRACKED:
        return this.bank.get('tile_cracked');
      case T.GROUND: {
        const above = L.get(tx, ty - 1);
        const covered = above === T.GROUND || above === T.STONE || above === T.SECRET;
        if (!covered) return this.bank.get(h & 1 ? 'tile_grass1' : 'tile_grass0');
        return this.bank.get(`tile_dirt${h % 3}`);
      }
      case T.STONE:
      case T.SECRET: {
        const above = L.get(tx, ty - 1);
        const covered = above === T.GROUND || above === T.STONE || above === T.SECRET;
        if (!covered) return this.bank.get('tile_stoneTop');
        return this.bank.get(h & 1 ? 'tile_stone1' : 'tile_stone0');
      }
      case T.ONEWAY:
        return this.bank.get('tile_oneway');
      case T.SPIKE:
        return this.bank.get('tile_spikes');
      default:
        return null;
    }
  }

  /** Kale teması: döşeme, iri tuğla, sahte duvar ipucu. */
  _castleSprite(tx, ty, t, h) {
    const L = this.level;
    const above = L.get(tx, ty - 1);
    const covered = above === T.GROUND || above === T.STONE || above === T.SECRET || above === T.CRACKED;
    switch (t) {
      case T.GROUND:
        if (!covered) return this.bank.get('castle_floorTop');
        return this.bank.get(h & 1 ? 'castle_floor1' : 'castle_floor0');
      case T.STONE:
        if (!covered) return this.bank.get('castle_brickTop');
        return this.bank.get(h & 1 ? 'castle_brick1' : 'castle_brick0');
      case T.SECRET:
        if (!covered) return this.bank.get('castle_brickTop');
        return this.bank.get(h % 3 === 0 ? 'castle_fake' : h & 1 ? 'castle_brick1' : 'castle_brick0');
      case T.CRACKED:
        return this.bank.get('castle_cracked');
      case T.ONEWAY:
        return this.bank.get('tile_oneway');
      case T.SPIKE:
        return this.bank.get('tile_spikes');
      default:
        return null;
    }
  }

  /** Paket A temaları: tablo tabanlı eşleme (üstü açık / kapalı + iki varyant). */
  _themeSprite(tx, ty, t, h, M) {
    const L = this.level;
    const above = L.get(tx, ty - 1);
    const covered = above === T.GROUND || above === T.STONE || above === T.SECRET || above === T.CRACKED;
    const pick = (arr) => this.bank.get(arr[h % arr.length]);
    switch (t) {
      case T.GROUND:
        return this.bank.get(covered ? M.groundBody[h % M.groundBody.length] : M.groundTop[h % M.groundTop.length]);
      case T.STONE:
        return covered ? pick(M.stoneBody) : this.bank.get(M.stoneTop);
      case T.SECRET:
        if (!covered) return this.bank.get(M.secretTop || M.stoneTop);
        return h % 3 === 0 ? this.bank.get(M.secretHint) : pick(M.secretBody || M.stoneBody);
      case T.CRACKED:
        return this.bank.get('tile_cracked');
      case T.ONEWAY:
        return this.bank.get(M.oneway);
      case T.SPIKE:
        return this.bank.get('tile_spikes');
      default:
        return null;
    }
  }

  _renderChunk(cx, cy) {
    const chunk = this.chunks.find((c) => c.cx === cx && c.cy === cy);
    if (!chunk) return;
    const ctx = chunk.canvas.getContext('2d');
    ctx.clearRect(0, 0, CHUNK, CHUNK);
    const L = this.level;
    const tx0 = cx * CHUNK_TILES;
    const ty0 = cy * CHUNK_TILES;

    // 1) Arka plan katmanı
    const backKey = L.theme === 'castle' ? 'castle_back' : THEME_TILES[L.theme] ? THEME_TILES[L.theme].back : 'tile_backStone';
    for (let y = 0; y < CHUNK_TILES; y++) {
      for (let x = 0; x < CHUNK_TILES; x++) {
        const tx = tx0 + x;
        const ty = ty0 + y;
        if (L.getBack(tx, ty) === B.STONE) {
          ctx.drawImage(this.bank.get(backKey).img, x * TILE, y * TILE);
        }
      }
    }

    // 2) Ana katman (SECRET hariç: ön planda ayrı çizilir)
    for (let y = 0; y < CHUNK_TILES; y++) {
      for (let x = 0; x < CHUNK_TILES; x++) {
        const tx = tx0 + x;
        const ty = ty0 + y;
        const t = L.get(tx, ty);
        if (t === T.EMPTY || t === T.SECRET) continue;
        const s = this._spriteFor(tx, ty, t);
        if (s) ctx.drawImage(s.img, x * TILE, y * TILE);
      }
    }

    // 3) Dekor: çimli tile'ların üstüne çiçek / ot öbeği (kale, kanalizasyon ve trende çim yok)
    if (NO_GRASS.has(L.theme)) return;
    const forest = L.theme === 'forest';
    for (let y = 0; y < CHUNK_TILES; y++) {
      for (let x = 0; x < CHUNK_TILES; x++) {
        const tx = tx0 + x;
        const ty = ty0 + y;
        if (L.get(tx, ty) !== T.GROUND || L.get(tx, ty - 1) !== T.EMPTY) continue;
        if (L.getBack(tx, ty - 1) !== B.EMPTY) continue;
        const h = hash(tx * 3, ty * 7);
        const roll = h % 7;
        let deco = null;
        if (forest) {
          if (roll === 0) deco = 'deco_mushroom';
          else if (roll === 1 || roll === 2 || roll === 3) deco = 'deco_fern';
        } else if (roll === 0) deco = 'deco_flowerRed';
        else if (roll === 1) deco = 'deco_flowerWhite';
        else if (roll === 2 || roll === 3) deco = 'deco_tuft';
        if (!deco) continue;
        const s = this.bank.get(deco);
        const ox = 2 + ((h >>> 4) % (TILE - s.w - 3));
        ctx.drawImage(s.img, x * TILE + ox, y * TILE - s.h + 1);
      }
    }
  }

  /** Görünür chunk'ları çizer (dünya dönüşümü içinde çağrılır). */
  draw(r, camX, camY) {
    const ctx = r.ctx;
    const x0 = Math.floor(camX / CHUNK);
    const x1 = Math.floor((camX + r.width) / CHUNK);
    const y0 = Math.floor(camY / CHUNK);
    const y1 = Math.floor((camY + r.height) / CHUNK);
    for (const c of this.chunks) {
      if (c.cx < x0 || c.cx > x1 || c.cy < y0 || c.cy > y1) continue;
      ctx.drawImage(c.canvas, c.cx * CHUNK, c.cy * CHUNK);
    }
  }

  /** Gizli duvarları ön planda çizer; içeride olunca saydamlaşır. */
  drawSecrets(r, camX, camY) {
    const ctx = r.ctx;
    const L = this.level;
    for (const s of L.secrets) {
      const alpha = 1 - s.reveal;
      if (alpha <= 0.01) continue;
      const px = s.tx * TILE;
      const py = s.ty * TILE;
      if (px + s.tw * TILE < camX || px > camX + r.width || py + s.th * TILE < camY || py > camY + r.height) continue;
      ctx.globalAlpha = alpha;
      for (let y = s.ty; y < s.ty + s.th; y++) {
        for (let x = s.tx; x < s.tx + s.tw; x++) {
          const t = L.get(x, y);
          if (t !== T.SECRET) continue;
          const sp = this._spriteFor(x, y, t);
          if (sp) ctx.drawImage(sp.img, x * TILE, y * TILE);
        }
      }
      ctx.globalAlpha = 1;
    }
  }
}
