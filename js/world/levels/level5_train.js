// BÖLÜM 5 — ZIRHLI TREN (F3 yeniden tasarım: KOVALAMACA, kısa)
// Hedef: lokomotife ulaş, FREN KOLUNU çek → tren durur, kabin kapısı açılır. Kilitli arena yok.
//   W1) Platform vagon (başlangıç)
//   W2) Kargo vagonu: içeriden geçilir — DAR ALAN pusu (alçak tavan); rafta Kristal 1
//   W3) Zırhlı vagon: çatıda Milo'nun seyyar dükkânı → hemen ardından ALARM
//   *** KOPAN VAGONLAR (unutulmaz an): arka vagonlar patlayarak kopar, patlama cephesi ekranı ileri iter ***
//   W4) AÇIK YÜK VAGONU + VAGON ATLAYIŞI: çatıdan alçak vagona in, sandık basamaklarına çık, 3 tile'lık
//       boşluğu zıpla (altın izi yayı izler); boşluğun üstünde Kristal 2 (basamak tepesinden ÇİFT ZIPLA) → zırhlı vagonda tek haydut
//   W5) Zırhlı vagon: çatı kulelerinde nişancılar (koşarken dövüş)
//   W6) Lokomotif: fren kolu (hedef) · kazanın tepesinde Kristal 3 · kabin kapısı (çıkış)
// Harita 100×16 tile. Vagonlar arası boşluk (W3→W4, W4→W5) çukurdur.

import { CONFIG } from '../../config.js';
import { Level } from '../Level.js';
import { T, B } from '../Tiles.js';

const TS = CONFIG.PHYSICS.TILE;
const ROOF = 9;      // zırhlı vagon çatısı
const DECK = 11;     // platform vagon / kargo tabanı

function wheels(L, x0, x1) {
  L.addDecor('wheel', x0 + 1, 13);
  L.addDecor('wheel', x0 + 3, 13);
  L.addDecor('wheel', x1 - 4, 13);
  L.addDecor('wheel', x1 - 2, 13);
}

function armoredCar(L, x0, x1) {
  L.fill(x0, ROOF, x1, 13, T.STONE);
  wheels(L, x0, x1);
}

export function buildTrain() {
  const L = new Level(100, 16, 'train');
  L.title = 'BOLUM 5: ZIRHLI TREN';
  L.theme = 'train';
  L.next = 'factory';
  L.objectiveLabel = 'FREN';
  L.exitLocked = true;
  const O = T.ONEWAY;
  const S = T.STONE;

  // ---------------- W1) Platform vagon (0-11) + bağlantı ----------------
  L.fill(0, DECK, 11, 13, T.GROUND);
  wheels(L, 0, 11);
  L.place('crate', 7, DECK);
  L.fill(12, DECK, 13, DECK, O);             // bağlantı geçidi
  L.addDecor('coupling', 12, 12);

  // ---------------- W2) Kargo vagonu: içeriden geçilir (14-31) ----------------
  L.fill(14, 6, 31, 6, S);                   // tavan
  L.fill(14, 7, 14, 8, S);                   // sol duvar (kapı satır 9-10)
  L.fill(31, 7, 31, 8, S);                   // sağ duvar
  L.fill(14, DECK, 31, 13, S);               // taban
  L.fillBack(15, 7, 30, 10, B.STONE);
  wheels(L, 14, 31);
  L.fill(26, 8, 29, 8, O);                   // raf (Kristal 1)
  L.addCrystal(28, 8);
  L.place('crate', 18, DECK);
  L.place('barrel', 24, DECK);
  L.place('crate', 29, DECK);
  L.place('pickup:ammo_pistol', 21, DECK);
  L.addAmbush('cargoAmbush', 17, { x: 15 * TS, y: 0, w: 16 * TS, h: 14 * TS }, [
    [
      { type: 'thug', side: 'right' },
      { type: 'thug', side: 'left', delay: 0.5 },
    ],
    [
      { type: 'brute', side: 'right', delay: 0.2 },
      { type: 'thug', side: 'left', delay: 0.6 },
    ],
  ], { groundY: DECK * TS });
  L.fill(32, DECK, 33, DECK, O);
  L.addDecor('coupling', 32, 12);

  // ---------------- W3) Zırhlı vagon + çatı dükkânı (34-49) ----------------
  armoredCar(L, 34, 49);
  L.addShop(41, ROOF);
  L.place('pot', 36, ROOF);
  // Alarm: arka vagonlar patlar, cephe ileri ilerler (Titan bile yetişebilir: 64→82 px/sn)
  L.setChase('blast', 47, 20, 85, {
    ...CONFIG.LEVEL_TUNING.CHASE.train,
    banner: 'ARKA VAGONLAR PATLIYOR! KOS!', endBanner: 'FRENE ULAS!',
  });

  // ---------------- W4) Açık yük vagonu + vagon atlayışı (52-69) ----------------
  // Vagon A (52-58): alçak, üstü açık; zemini DECK (W3 çatısından iki tile aşağı → çukurdan inilir)
  L.fill(52, DECK, 58, 13, S);
  L.addDecor('wheel', 53, 13);
  L.addDecor('wheel', 56, 13);
  L.fill(55, DECK - 1, 55, DECK - 1, S);     // sandık basamağı 1 (1 tile)
  L.fill(56, DECK - 2, 56, DECK - 1, S);     // sandık basamağı 2 (2 tile)
  L.fill(57, DECK - 3, 58, DECK - 1, S);     // sandık yığını (3 tile; tepesi vagon B çatısının 1 tile üstü → atlayış biraz alçalır)
  // 59-61: 3 tile'lık gerçek boşluk (çukur). Kristal 2 boşluğun ortasında, çift zıplamayla alınır.
  // (yığın tepesi y=128: tek zıplamada kafa en çok y≈53'e çıkar, çift zıplamada y≈27-36: kristal kutusu 26-42 → yalnız çift zıplama alır)
  L.addCrystal(60, 2.75);
  // Altın izi: yığının tepesinden boşluğun üstünden vagon B'ye tek zıplama yayını izler (havada asılı, düşmez)
  L.placeCoinTrail([
    { x: 950, y: 124 },
    { x: 959, y: 106 },
    { x: 968, y: 96 },
    { x: 977, y: 106 },
    { x: 986, y: 124 },
  ]);
  // Vagon B (62-69): zırhlı vagon; inince tek haydut atlar (pusu, kilitsiz)
  armoredCar(L, 62, 69);
  L.addAmbush('wagonAmbush', 62, { x: 62 * TS, y: 0, w: 8 * TS, h: 14 * TS }, [
    [{ type: 'thug', side: 'right' }],
  ], { groundY: ROOF * TS });

  // ---------------- W5) Zırhlı vagon: çatıda nişancılar (72-86) ----------------
  armoredCar(L, 72, 86);
  L.fill(76, 7, 77, 8, S);
  L.fill(81, 7, 82, 8, S);
  L.addAmbush('roofGunners', 73, { x: 70 * TS, y: 0, w: 18 * TS, h: 14 * TS }, [
    [
      { type: 'gunner', side: 'fixed', x: 77 * TS, y: 7 * TS },
      { type: 'gunner', side: 'fixed', x: 82 * TS, y: 7 * TS, delay: 0.3 },
      { type: 'ninja', side: 'right', delay: 0.6 },
    ],
  ], { groundY: ROOF * TS });
  L.place('pickup:chicken', 85, ROOF);

  // ---------------- W6) Lokomotif (87-99) ----------------
  L.fill(87, DECK, 88, 13, T.GROUND);        // kömür vagonu güvertesi
  L.fill(87, 8, 88, 8, O);                   // sinyal direği basamağı
  L.fill(89, 5, 99, 13, S);                  // kazan + kabin
  L.fill(96, 2, 97, 4, S);                   // baca
  wheels(L, 89, 98);
  L.fill(89, DECK - 3, 91, DECK - 1, T.EMPTY);
  L.addDecor('cabRecess', 89, DECK - 3, { w: 3, h: 3 });
  L.setExit(90, DECK);
  L.addObjective('brake', 88, DECK, { event: 'brake', say: 'FREN ÇEKİLDİ! KABİNE GİR!' });
  L.addCrystal(94, 5);
  L.featureEvents.brake = { banner: 'TREN DURUYOR!', trauma: 1, ring: false };

  L.spawn = { x: 2 * TS, y: DECK * TS - 26 };
  L.groundY = 14 * TS;

  // Fren çekilince manzara yavaşlayıp durur
  L.script = {
    update(scene, dt) {
      const done = scene.features.objectivesDone;
      const sp = scene.parallax.speed ?? 1;
      if (done && sp > 0) scene.parallax.speed = Math.max(0, sp - dt * 0.4);
    },
  };

  L.signs = [
    { x: 6 * TS, y: 6 * TS, text: 'ZIRHLI TRENE ATLADIN!' },
    { x: 6 * TS, y: 6 * TS + 8, text: 'GOREV: FRENI CEK' },
    { x: 22 * TS, y: 5 * TS - 2, text: 'KARGO VAGONU: ICERIDEN GEC' },
    { x: 51 * TS, y: 6 * TS, text: '<- SEYYAR DUKKAN (W)' },
    { x: 54 * TS, y: 8 * TS, text: 'ATLA! ->' },
    { x: 85 * TS, y: 5 * TS, text: 'FREN KOLU ->' },
  ];
  return L;
}
