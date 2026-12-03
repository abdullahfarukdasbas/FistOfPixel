// Tile türleri ve özellikleri — fizik, render ve tehlike sistemi bu tabloyu paylaşır.
// Görsel karşılıkları bölüm temasına göre TileRenderer seçer.

export const T = Object.freeze({
  EMPTY: 0,
  GROUND: 1,     // köy: çim/toprak · kale: döşeme taşı (üstü boşsa yüzey karesi)
  STONE: 2,      // taş tuğla (temaya göre köy taşı / kale tuğlası)
  ONEWAY: 3,     // ahşap/metal tek yönlü platform (yalnızca üstten basılır)
  SPIKE: 4,      // diken (katı değil, temas hasar verir)
  SECRET: 5,     // gizli duvar: katı görünür ama içinden geçilir
  CRACKED: 6,    // çatlak duvar: katıdır, BreakableWall kırınca EMPTY olur
  ACID: 7,       // zehirli su / asit / lav havuzu (katı değil, temas hasar + geri sıçrama)
  QUICKSAND: 8,  // Paket C: batan kum (katı değil, yavaşlatır + yavaşça aşağı çeker; zıplayarak çıkılır)
  ICE: 9,        // Paket C: kaygan buz zemin (katı, sürtünmesi düşük — fren yapınca kaydırır)
});

/** Arka plan katmanı türleri (çarpışmasız). */
export const B = Object.freeze({
  EMPTY: 0,
  STONE: 1,    // koyu taş duvar (gizli oda iç yüzeyi / kale iç duvarı)
});

export const isSolid = (t) => t === T.GROUND || t === T.STONE || t === T.CRACKED || t === T.ICE;
export const isOneWay = (t) => t === T.ONEWAY;
export const isHazard = (t) => t === T.SPIKE || t === T.ACID || t === T.QUICKSAND;

/** Diken tile'ı içindeki gerçek tehlike kutusu (tile'a göre) — adil, sivri uç bölgesi. */
export const SPIKE_BOX = Object.freeze({ x: 2, y: 7, w: 12, h: 9 });

/** Asit tile'ı tehlike kutusu: yüzey çizgisinin 4px altından başlar (kenar teması affedilir). */
export const ACID_BOX = Object.freeze({ x: 1, y: 6, w: 14, h: 10 });
