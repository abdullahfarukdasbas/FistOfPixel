// Düşman sprite'ları — parametrik insansı çizici + tip başına görünüm (palet, kafa,
// gövde stili, silah) ile üretilir. Her tipin silüeti ve rengi uzaktan ayırt edilebilir:
//   Haydut   (24×32): kel kafa, mor yelek, çıplak kollar, iri yumruklar
//   Nişancı  (24×32): çelik miğfer, yeşil üniforma, uzun tüfek
//   İri Yarı (32×36): boynuzlu demir miğfer, deri zırh, dev demir kalkan
//   Ninja    (24×30): lacivert maske + kırmızı bant/atkı, katana
// Koordinatlar sağa bakan karakter içindir; çapa ayak ortasıdır.

import { PAL, ENEMY_PAL } from '../Palette.js';
import { buildSprite, makeCanvas, rotateCanvas, spriteFromCanvas } from '../SpriteFactory.js';

/** Varsayılan çelik miğfer renkleri (bölgesel varyantlar kendi `helm` rengini getirir). */
const HELM_STEEL = { main: PAL.metal, dark: PAL.metalDark, light: PAL.metalLight, deep: PAL.metalDeep };

// ------------------------------- Geometri -------------------------------

const GEO = {
  standard: { W: 24, H: 32, cx: 12, torsoW: 8, torsoH: 8, torsoTop: 12, headS: 8, legT: 3, armT: 2, k: 1 },
  ninja: { W: 24, H: 30, cx: 12, torsoW: 7, torsoH: 7, torsoTop: 11, headS: 7, legT: 3, armT: 2, k: 1 },
  brute: { W: 32, H: 36, cx: 15, torsoW: 13, torsoH: 10, torsoTop: 12, headS: 9, legT: 4, armT: 3, k: 1.2 },
  // Paket A ara boss: Büyük Kalkanlı Şampiyon (iri yarı pozları, %50 daha uzun uzuvlar)
  champion: { W: 52, H: 46, cx: 20, torsoW: 16, torsoH: 13, torsoTop: 16, headS: 10, legT: 5, armT: 4, k: 1.5 },
};

/** Uzuv vektörlerini ölçekler (iri yarı için daha uzun bacak/kol). */
function scalePose(pose, k) {
  if (k === 1) return pose;
  const s = (seg) => seg && seg.map(([x, y]) => [Math.round(x * k), Math.round(y * k)]);
  return { ...pose, aF: s(pose.aF), aB: s(pose.aB), lF: s(pose.lF), lB: s(pose.lB) };
}

// ------------------------------- Görünümler -------------------------------

const LOOKS = {
  thug: {
    skin: '#e8a47c', skinShade: '#b8704e', skinDark: '#7e4630',
    shirt: '#7a3b8f', shirtShade: '#552868', shirtLight: '#9c5ab0',
    pants: '#5a5a6e', pantsShade: '#3e3e50', boot: '#3a2a22', bootShade: '#1e1410',
    belt: '#2a1a14', buckle: '#c0cbdc', head: 'bald', torso: 'vest', weapon: 'fists',
  },
  gunner: {
    skin: '#f0b890', skinShade: '#c48060', skinDark: '#8a5038',
    shirt: '#3f7a5a', shirtShade: '#2c5a42', shirtLight: '#5a9a74',
    pants: '#2e3f5a', pantsShade: '#202c42', boot: '#22222c', bootShade: '#121218',
    belt: '#4a3420', buckle: '#feae34', head: 'helmet', torso: 'uniform', weapon: 'rifle',
  },
  brute: {
    skin: '#c98a5f', skinShade: '#9a603e', skinDark: '#6a3e26',
    shirt: '#9a5a2a', shirtShade: '#6e3e1a', shirtLight: '#c0783e',
    pants: '#4a3a2a', pantsShade: '#33281c', boot: '#2a1e16', bootShade: '#160e0a',
    belt: '#2a1a10', buckle: '#c0cbdc', head: 'horned', torso: 'leather', weapon: 'shield',
  },
  champion: {
    skin: '#c98a5f', skinShade: '#9a603e', skinDark: '#6a3e26',
    shirt: '#8e2436', shirtShade: '#5c1626', shirtLight: '#b83a4c',
    pants: '#3a2e4a', pantsShade: '#261e34', boot: '#2a1e16', bootShade: '#160e0a',
    belt: '#c28a1e', buckle: '#f7d354', head: 'crowned', torso: 'leather', weapon: 'towerShield',
  },
  ninja: {
    skin: '#f2b48c', skinShade: '#c9805f', skinDark: '#9c5a3c',
    shirt: '#2a2a48', shirtShade: '#1a1a30', shirtLight: '#3e3e66',
    pants: '#2a2a48', pantsShade: '#1a1a30', boot: '#14141e', bootShade: '#0a0a10',
    belt: '#c8283c', buckle: '#c8283c', head: 'mask', torso: 'wrap', weapon: 'katana',
  },
  bomber: {
    skin: '#eab088', skinShade: '#be7c56', skinDark: '#864e32',
    shirt: '#b85c28', shirtShade: '#7e3a18', shirtLight: '#de823c',
    pants: '#383a48', pantsShade: '#262834', boot: '#281e18', bootShade: '#140e0c',
    belt: '#2a1c14', buckle: '#feae34', head: 'goggles', torso: 'bomberVest', weapon: 'bomb',
  },
};

// ------------------------------- Çizim -------------------------------

function drawHead(p, L, hx, hy, s, pose) {
  switch (L.head) {
    case 'bald': {
      p.rect(hx, hy, s, s, L.skin);
      p.rect(hx + 1, hy, s - 2, 1, '#f8c8a4');               // kafa parlaması
      p.rect(hx, hy + 1, 1, s - 2, L.skinShade);
      p.rect(hx + 1, hy + s - 2, s - 2, 2, L.skinDark);       // sakal gölgesi
      p.rect(hx + 5, hy + 3, 2, 1, PAL.outline);              // çatık kaş
      p.px(hx + 6, hy + 4, PAL.outline);                      // göz
      p.px(hx + 3, hy + 4, L.skinShade);                      // kulak
      p.px(hx + s, hy + 5, L.skin);                           // burun
      p.px(hx + 6, hy + s - 2, '#d05050');                     // yara izi / ağız
      p.px(hx + 2, hy + 2, L.skinShade);
      if (L.hat) drawHat(p, L, hx, hy, s);
      break;
    }
    case 'helmet': {
      const hm = L.helm || HELM_STEEL;
      p.rect(hx, hy + 2, s, s - 2, L.skin);
      p.rect(hx, hy + 3, 1, s - 4, L.skinShade);
      p.px(hx + 6, hy + 5, PAL.outline);
      p.px(hx + s, hy + 5, L.skin);
      p.rect(hx + 1, hy + s - 1, s - 2, 1, L.skinShade);
      // Çelik miğfer + siper
      p.rect(hx - 1, hy - 1, s + 2, 4, hm.dark);
      p.rect(hx, hy - 2, s, 2, hm.main);
      p.rect(hx + 1, hy - 2, s - 3, 1, hm.light);
      p.rect(hx + 2, hy + 3, s + 1, 1, hm.deep);              // ön siper
      p.rect(hx + 2, hy + 4, 1, s - 4, PAL.belt);              // çene kayışı
      p.px(hx + s - 2, hy, '#c8283c');                          // rütbe işareti
      break;
    }
    case 'horned': {
      const hm = L.helm || HELM_STEEL;
      p.rect(hx, hy, s, s, L.skin);
      p.rect(hx + 1, hy + s - 3, s - 2, 3, L.skinDark);         // gür sakal
      p.rect(hx + 2, hy + s - 2, s - 4, 1, '#4a2a1a');
      // Demir miğfer
      p.rect(hx - 1, hy - 1, s + 2, 5, hm.dark);
      p.rect(hx, hy - 2, s, 2, hm.main);
      p.rect(hx + 1, hy - 2, s - 2, 1, hm.light);
      p.rect(hx + 5, hy + 4, 1, 3, hm.dark);                    // burun koruması
      p.rect(hx + 6, hy + 4, 2, 1, '#ff4d4d');                   // öfkeli göz
      // Boynuzlar
      p.rect(hx - 3, hy - 3, 2, 2, '#e8dcc8');
      p.px(hx - 4, hy - 5, '#e8dcc8');
      p.px(hx - 3, hy - 4, '#e8dcc8');
      p.rect(hx + s + 1, hy - 3, 2, 2, '#e8dcc8');
      p.px(hx + s + 3, hy - 5, '#e8dcc8');
      p.px(hx + s + 2, hy - 4, '#e8dcc8');
      break;
    }
    case 'crowned': {
      // Şampiyon: altın miğfer + kırmızı sorguç, kalın sakal
      p.rect(hx, hy, s, s, L.skin);
      p.rect(hx + 1, hy + s - 4, s - 2, 4, L.skinDark);
      p.rect(hx + 2, hy + s - 2, s - 4, 1, '#4a2a1a');
      p.rect(hx - 1, hy - 1, s + 2, 5, PAL.goldDark);
      p.rect(hx, hy - 2, s, 2, PAL.gold);
      p.rect(hx + 1, hy - 2, s - 3, 1, '#fff2b0');
      p.rect(hx + 5, hy + 4, 2, 3, PAL.goldDark);              // burun koruması
      p.rect(hx + 7, hy + 4, 2, 1, '#ff4d4d');                 // öfkeli göz
      // Sorguç (arkaya doğru)
      p.rect(hx - 3, hy - 5, 7, 3, PAL.banner);
      p.rect(hx - 5, hy - 3, 3, 3, PAL.bannerDark);
      p.rect(hx - 2, hy - 5, 4, 1, PAL.bannerLight);
      break;
    }
    case 'mask': {
      p.rect(hx, hy, s, s, L.shirt);
      p.rect(hx, hy, 1, s, L.shirtShade);
      p.rect(hx + 2, hy + 3, s - 1, 2, L.skin);                  // göz bandı açıklığı
      p.px(hx + 5, hy + 3, PAL.outline);
      p.px(hx + 5, hy + 4, PAL.white);
      p.rect(hx, hy + 1, s, 1, '#c8283c');                       // kırmızı alın bandı
      const t = pose.tail || 0;
      p.rect(hx - 3, hy + 1 + t, 3, 1, '#c8283c');
      p.rect(hx - 5, hy + 2 + t, 2, 1, '#8e1a2a');
      break;
    }
    case 'goggles': {
      // Bombacı: koyu bere + turuncu/camgöbeği koruyucu gözlük + ağız maskesi
      p.rect(hx, hy + 2, s, s - 2, L.skin);
      p.rect(hx, hy - 1, s, 4, '#2c2e3c');
      p.rect(hx + 1, hy - 1, s - 2, 1, '#4a4e64');
      p.rect(hx + 1, hy + 2, s, 3, PAL.metalDeep);
      p.rect(hx + 4, hy + 2, 3, 2, '#2ce8f5');
      p.px(hx + 5, hy + 2, PAL.white);
      p.rect(hx + 1, hy + 5, s - 1, 3, '#5c1626');
      p.rect(hx + 2, hy + 5, s - 2, 1, '#8e2436');
      break;
    }
    case 'visor': {
      // Zırhlı Kalkancı: kapalı çelik miğfer + cam siper + alın şeridi
      const E = ENEMY_PAL.shieldbearer;
      p.rect(hx, hy + 3, s, s - 3, L.skin);
      p.rect(hx - 1, hy - 2, s + 2, s, E.plateDark);
      p.rect(hx, hy - 3, s, 2, E.plate);
      p.rect(hx + 1, hy - 3, s - 3, 1, E.plateLight);
      p.rect(hx + 2, hy + 2, s - 1, 3, E.plateDeep);          // siper yuvası
      p.rect(hx + 3, hy + 3, s - 3, 1, E.glass);
      p.px(hx + s - 2, hy + 3, ENEMY_PAL.shieldbearer.waveCore);
      p.rect(hx + 1, hy + s - 2, s - 2, 2, E.plateDark);      // çene koruması
      p.rect(hx, hy - 1, s, 1, E.hazard);                      // sarı alın şeridi
      break;
    }
    case 'wild': {
      // Patlayan: dağınık turuncu saç, sarı camlı gözlük, çılgın sırıtış
      const E = ENEMY_PAL.volatile;
      p.rect(hx, hy + 2, s, s - 2, L.skin);
      p.rect(hx, hy + 3, 1, s - 4, L.skinShade);
      p.rect(hx - 1, hy - 2, s + 1, 4, E.hair);
      for (let i = 0; i < s; i += 2) p.rect(hx + i, hy - 4 + ((i / 2) % 2), 1, 3, i % 4 === 0 ? E.hairLight : E.hair);
      p.rect(hx + 2, hy + 3, s - 1, 3, E.goggle);
      p.rect(hx + 3, hy + 4, 2, 1, E.lens);
      p.rect(hx + 6, hy + 4, 2, 1, E.lens);
      p.rect(hx + 3, hy + s - 2, s - 3, 1, PAL.outline);       // sırıtış
      p.px(hx + 4, hy + s - 2, PAL.white);
      p.px(hx + 6, hy + s - 2, PAL.white);
      break;
    }
    case 'medcap': {
      // Şifacı: beyaz bone + kırmızı haç, yüz maskesi
      const E = ENEMY_PAL.medic;
      p.rect(hx, hy + 1, s, s - 1, L.skin);
      p.rect(hx, hy + 2, 1, s - 3, L.skinShade);
      p.px(hx + 6, hy + 4, PAL.outline);                        // göz
      p.px(hx + s, hy + 4, L.skin);
      p.rect(hx + 2, hy + 5, s - 1, 3, E.cap);                   // cerrah maskesi
      p.rect(hx + 2, hy + 7, s - 1, 1, E.capShade);
      p.rect(hx - 1, hy - 2, s + 2, 4, E.cap);                   // bone
      p.rect(hx - 1, hy + 1, s + 2, 1, E.capShade);
      p.rect(hx + 3, hy - 2, 1, 3, E.cross);                     // haç
      p.rect(hx + 2, hy - 1, 3, 1, E.cross);
      break;
    }
    case 'hood': {
      // Kancacı: koyu kukuleta, gölgeli yüz, parlayan kırmızı göz
      const E = ENEMY_PAL.hooker;
      p.rect(hx - 1, hy - 2, s + 2, s + 1, E.hood);
      p.rect(hx - 2, hy + 1, 2, s - 1, E.hoodShade);           // sırt tarafına dökülen kumaş
      p.rect(hx, hy - 3, s, 2, E.hoodLight);
      p.rect(hx + 2, hy + 2, s - 1, s - 3, E.hoodShade);       // yüz gölgesi
      p.rect(hx + 5, hy + 4, 2, 1, E.eye);
      p.px(hx + s, hy + 5, E.skin);
      p.rect(hx + 3, hy + s - 2, s - 2, 1, E.skinShade);
      break;
    }
    default:
      p.rect(hx, hy, s, s, L.skin);
  }
}

/** Bölgesel başlık (yalnız kel kafalı tipler): kürk şapka, sarık, denizci şapkası, mohawk, kuka, kukuleta. */
function drawHat(p, L, hx, hy, s) {
  const c = L.hatC;
  switch (L.hat) {
    case 'ushanka':
      p.rect(hx - 1, hy - 3, s + 2, 4, c.main);
      p.rect(hx, hy - 4, s, 1, c.light);
      p.rect(hx - 2, hy, 2, 5, c.dark);                         // arka kulaklık
      p.rect(hx + s - 1, hy + 1, 2, 3, c.dark);                 // ön kulaklık
      p.px(hx + 3, hy - 2, c.trim);
      break;
    case 'turban':
      p.rect(hx - 1, hy - 3, s + 2, 5, c.main);
      p.rect(hx - 1, hy - 1, s + 2, 1, c.dark);
      p.rect(hx, hy - 4, s - 1, 1, c.light);
      p.rect(hx - 3, hy, 2, 5, c.main);                         // sarık kuyruğu
      p.px(hx + s - 2, hy - 1, c.trim);
      break;
    case 'cap':
      p.rect(hx - 1, hy - 2, s + 2, 3, c.main);
      p.rect(hx, hy - 3, s - 1, 1, c.light);
      p.rect(hx - 1, hy, s + 2, 1, c.trim);
      p.rect(hx + s - 2, hy, 4, 1, c.dark);                     // siper
      break;
    case 'mohawk':
      p.rect(hx + 1, hy - 1, s - 2, 1, c.main);
      for (let i = 0; i < s - 1; i += 2) p.rect(hx + 1 + i, hy - 5 + (i % 4 === 0 ? 0 : 1), 1, 4, i % 4 === 0 ? c.main : c.light);
      p.px(hx - 1, hy + 3, c.light);                             // neon küpe
      break;
    case 'soot':
      p.rect(hx - 1, hy - 1, s + 2, 3, c.main);
      p.rect(hx - 1, hy, s + 2, 1, c.trim);
      p.rect(hx - 4, hy, 3, 2, c.main);                          // bandana ucu
      p.rect(hx + 1, hy + s - 3, s - 3, 2, c.dark);              // is lekesi
      break;
    case 'hood':
      p.rect(hx - 1, hy - 2, s + 2, s - 1, c.main);
      p.rect(hx - 2, hy, 2, s - 2, c.dark);
      p.rect(hx + 2, hy + 2, s - 1, 3, c.light);                 // cam siper
      p.px(hx + s - 2, hy + 2, PAL.white);
      p.rect(hx + 3, hy + 6, 3, 2, c.trim);                      // filtre
      break;
    default:
      break;
  }
}

function drawTorso(p, L, tx, ty, tw, th) {
  p.rect(tx, ty, tw, th, L.shirt);
  p.rect(tx, ty + 1, 1, th - 1, L.shirtShade);
  p.rect(tx + 1, ty + th - 2, tw - 2, 2, L.shirtShade);
  switch (L.torso) {
    case 'vest':
      // Açık yelek: ortada çıplak göğüs şeridi
      p.rect(tx + Math.floor(tw / 2) - 1, ty, 3, th - 1, L.skin);
      p.rect(tx + Math.floor(tw / 2), ty + 2, 1, th - 4, L.skinShade);
      p.rect(tx + 1, ty, 1, th - 2, L.shirtLight);
      break;
    case 'uniform':
      p.rect(tx + 2, ty, tw - 3, 1, L.shirtLight);               // yaka
      for (let y = ty + 2; y < ty + th - 1; y += 2) p.px(tx + tw - 3, y, PAL.gold); // düğmeler
      p.line(tx + 1, ty + 1, tx + tw - 2, ty + th - 2, L.belt);  // fişek kayışı
      break;
    case 'leather':
      p.line(tx + 1, ty, tx + tw - 2, ty + th - 1, PAL.woodDeep, 2);
      for (let i = 0; i < 3; i++) p.px(tx + 3 + i * 3, ty + 1 + i * 2, PAL.metal); // çiviler
      p.rect(tx + 1, ty, tw - 2, 1, L.shirtLight);
      break;
    case 'wrap':
      p.line(tx, ty, tx + tw - 1, ty + th - 2, L.shirtLight);
      p.rect(tx, ty, tw, 2, '#c8283c');                          // kırmızı atkı
      p.rect(tx - 2, ty + 1, 2, 3, '#c8283c');
      break;
    case 'bomberVest':
      p.rect(tx + 1, ty, tw - 2, 1, L.shirtLight);
      p.line(tx + 1, ty + 1, tx + tw - 2, ty + th - 1, '#2a1c14', 2);
      // Fişeklikteki mini bombalar
      p.rect(tx + 2, ty + 2, 2, 2, PAL.metalDark);
      p.rect(tx + 4, ty + 4, 2, 2, PAL.metalDark);
      p.px(tx + 2, ty + 1, PAL.yellow);
      break;
    case 'plate': {
      // Zırhlı Kalkancı: çelik göğüs plakası + sarı-siyah uyarı kuşağı
      const E = ENEMY_PAL.shieldbearer;
      p.rect(tx, ty, tw, th, E.plate);
      p.rect(tx, ty + 1, 1, th - 1, E.plateDark);
      p.rect(tx + 1, ty, tw - 2, 1, E.plateLight);
      p.rect(tx + 2, ty + th - 3, tw - 4, 1, E.plateDark);
      for (let i = 0; i < tw - 1; i += 2) {
        p.rect(tx + i, ty + th - 2, 1, 2, E.hazard);
        p.rect(tx + i + 1, ty + th - 2, 1, 2, E.hazardDark);
      }
      p.px(tx + 2, ty + 2, E.rivet);
      p.px(tx + tw - 3, ty + 2, E.rivet);
      break;
    }
    case 'volVest': {
      // Patlayan: ön yüzünde kırmızı kutular + canister + yanan fitil kablosu
      const E = ENEMY_PAL.volatile;
      p.rect(tx + 1, ty, tw - 2, 1, L.shirtLight);
      p.rect(tx + 1, ty + 2, 2, 4, E.canister);
      p.rect(tx + 4, ty + 2, 2, 4, E.canister);
      p.rect(tx + 1, ty + 5, 5, 1, E.canisterDark);
      p.px(tx + 1, ty + 2, E.glowLight);
      p.px(tx + 4, ty + 2, E.fuse);
      p.line(tx, ty + th - 1, tx + tw - 2, ty, E.fuse);
      break;
    }
    case 'coat': {
      // Şifacı önlüğü: göğüste kırmızı haç, yaka, cep
      const E = ENEMY_PAL.medic;
      p.rect(tx + 1, ty, tw - 2, 1, L.shirtLight);
      p.rect(tx + Math.floor(tw / 2), ty, 1, th, L.shirtShade);  // önlük düğme hattı
      p.rect(tx + 2, ty + 2, 1, 3, E.cross);
      p.rect(tx + 1, ty + 3, 3, 1, E.cross);
      p.rect(tx + tw - 3, ty + th - 4, 2, 2, L.shirtShade);      // cep
      break;
    }
    case 'chains': {
      // Kancacı: çapraz zincir bandolyeri
      const E = ENEMY_PAL.hooker;
      p.line(tx, ty, tx + tw - 1, ty + th - 1, E.chain);
      p.line(tx + tw - 1, ty, tx, ty + th - 1, E.chainDark);
      for (let i = 0; i < tw; i += 2) p.px(tx + i, ty + Math.floor((i * (th - 1)) / (tw - 1)), PAL.white);
      p.rect(tx + 1, ty, tw - 2, 1, L.shirtLight);
      break;
    }
    default:
      break;
  }
  if (L.collar) p.rect(tx - 1, ty - 1, tw + 2, 2, L.collar);   // bölgesel yaka (kürk)
  if (L.stripe) p.rect(tx + 1, ty + Math.floor(th / 2), tw - 2, 1, L.stripe);  // bölgesel şerit
  p.rect(tx, ty + th, tw, 1, L.belt);
  p.px(tx + tw - 3, ty + th, L.buckle);
}

function drawWeapon(p, L, hand, pose, G) {
  switch (L.weapon) {
    case 'rifle': {
      const y = hand.y - 1;
      p.rect(hand.x - 7, y, 5, 3, PAL.woodDark);                 // dipçik
      p.rect(hand.x - 3, y, 6, 2, PAL.wood);
      p.rect(hand.x + 2, y, 9, 2, PAL.metalDeep);                 // namlu
      p.rect(hand.x + 2, y, 9, 1, PAL.metalDark);
      p.px(hand.x + 10, y - 1, PAL.metalDark);                    // arpacık
      break;
    }
    case 'shield': {
      const mode = pose.shield || 'up';
      let sx = hand.x - 1;
      let sy = hand.y - 9;
      let sh = 19;
      if (mode === 'down') { sy = hand.y - 4; sh = 15; sx = hand.x - 3; }
      p.rect(sx, sy, 6, sh, PAL.metalDark);
      p.rect(sx + 1, sy + 1, 4, sh - 2, PAL.metal);
      p.rect(sx + 1, sy + 1, 1, sh - 2, PAL.metalLight);
      p.rect(sx + 2, sy + Math.floor(sh / 2) - 1, 3, 3, PAL.gold); // kalkan göbeği
      p.px(sx + 3, sy + Math.floor(sh / 2), PAL.goldDark);
      p.rect(sx, sy + 3, 6, 1, PAL.rust);
      p.rect(sx, sy + sh - 4, 6, 1, PAL.rust);
      break;
    }
    case 'towerShield': {
      // Şampiyonun dev altın kule kalkanı
      const mode = pose.shield || 'up';
      let sx = hand.x - 2;
      let sy = hand.y - 14;
      let sh = 28;
      if (mode === 'down') { sy = hand.y - 6; sh = 22; sx = hand.x - 4; }
      p.rect(sx, sy, 9, sh, PAL.goldDark);
      p.rect(sx + 1, sy + 1, 7, sh - 2, PAL.gold);
      p.rect(sx + 1, sy + 1, 2, sh - 2, '#fff2b0');
      p.rect(sx + 6, sy + 1, 2, sh - 2, PAL.goldDark);
      // Arma: kırmızı haç
      const my = sy + Math.floor(sh / 2);
      p.rect(sx + 3, my - 5, 3, 10, PAL.banner);
      p.rect(sx + 2, my - 2, 5, 3, PAL.banner);
      p.px(sx + 4, my - 1, PAL.bannerLight);
      p.rect(sx, sy + 3, 9, 1, PAL.metalDark);
      p.rect(sx, sy + sh - 4, 9, 1, PAL.metalDark);
      break;
    }
    case 'riotShield': {
      // Zırhlı Kalkancı'nın boydan boya çelik kalkanı: 'up' önde dik · 'raised' başın üstünde · 'down' yere çakılı
      const E = ENEMY_PAL.shieldbearer;
      const mode = pose.shield || 'up';
      if (mode === 'raised') {
        p.rect(hand.x - 7, hand.y - 6, 14, 5, E.plateDark);
        p.rect(hand.x - 6, hand.y - 5, 12, 3, E.plate);
        p.rect(hand.x - 6, hand.y - 5, 12, 1, E.plateLight);
        for (let i = -6; i < 6; i += 2) p.rect(hand.x + i, hand.y - 3, 1, 1, E.hazard);
        break;
      }
      let sx = hand.x - 1;
      let sy = hand.y - 12;
      let sh = 24;
      if (mode === 'down') { sx = hand.x + 2; sy = hand.y - 6; sh = 20; }
      p.rect(sx, sy, 7, sh, E.plateDark);
      p.rect(sx + 1, sy + 1, 5, sh - 2, E.plate);
      p.rect(sx + 1, sy + 1, 1, sh - 2, E.plateLight);
      p.rect(sx + 2, sy + 3, 3, 2, E.glass);                     // gözlem yarığı
      p.px(sx + 2, sy + 3, PAL.white);
      for (let y = sy + sh - 6; y < sy + sh - 1; y += 2) {       // alt uyarı şeridi
        p.rect(sx + 1, y, 5, 1, E.hazard);
      }
      p.px(sx + 1, sy + 7, E.rivet);
      p.px(sx + 5, sy + 7, E.rivet);
      p.px(sx + 1, sy + Math.floor(sh / 2), E.rivet);
      p.px(sx + 5, sy + Math.floor(sh / 2), E.rivet);
      break;
    }
    case 'syringe': {
      // Şifacı: dev şırınga (yeşil ilaç); `syr` pozun şırınga yönü [dx, dy] (iğne ucu)
      const E = ENEMY_PAL.medic;
      const [ux, uy] = pose.syr || [6, -1];
      const len = Math.hypot(ux, uy) || 1;
      const nx = ux / len;
      const ny = uy / len;
      const bx = hand.x - Math.round(nx * 3);
      const by = hand.y - Math.round(ny * 3);
      const ex = hand.x + Math.round(nx * 5);
      const ey = hand.y + Math.round(ny * 5);
      p.line(bx, by, ex, ey, E.glass, 3);                        // gövde
      p.line(bx, by, hand.x + Math.round(nx * 2), hand.y + Math.round(ny * 2), E.fluid, 1);
      p.line(ex, ey, ex + Math.round(nx * 4), ey + Math.round(ny * 4), E.needle, 1);   // iğne
      p.line(bx - Math.round(nx * 2), by - Math.round(ny * 2), bx, by, PAL.metalDark, 1); // piston
      break;
    }
    case 'hook': {
      // Kancacı: elde zincir bobini ve çengel; savurma pozunda çengel öne uzanır
      const E = ENEMY_PAL.hooker;
      const [bx, by] = pose.hookEnd || [3, 2];
      p.line(hand.x, hand.y, hand.x + bx, hand.y + by, E.chain);
      p.rect(hand.x + bx - 1, hand.y + by - 1, 3, 3, E.hookMetal);
      p.px(hand.x + bx + 1, hand.y + by + 1, E.hookDark);
      p.px(hand.x + bx + 1, hand.y + by + 2, E.hookDark);
      p.circle(hand.x - 2, hand.y + 3, 2, E.chainDark);          // bel bobini
      p.px(hand.x - 3, hand.y + 2, E.chain);
      break;
    }
    case 'katana': {
      const [bx, by] = pose.blade || [8, -3];
      p.rect(hand.x - 1, hand.y - 1, 2, 2, '#c8283c');           // kabza
      p.line(hand.x, hand.y, hand.x + bx, hand.y + by, PAL.metalLight);
      p.line(hand.x + Math.sign(bx), hand.y + 1, hand.x + bx, hand.y + by + 1, PAL.metalDark);
      break;
    }
    case 'bomb': {
      if (pose.noBomb) break;
      const bx = hand.x + 1;
      const by = hand.y - 2;
      p.circle(bx, by, 2, PAL.metalDeep);
      p.px(bx - 1, by - 1, PAL.metal);
      p.px(bx + 1, by - 3, PAL.yellow);
      break;
    }
    default:
      break;
  }
}

function drawHumanoid(p, rawPose, L, G) {
  const pose = scalePose(rawPose, G.k);
  const by = pose.by || 0;
  const lean = pose.lean || 0;
  const tw = G.torsoW;
  const th = G.torsoH;
  const tx = G.cx - Math.floor(tw / 2) + lean;
  const ty = G.torsoTop + by;
  const hs = G.headS;
  const hx = tx + Math.floor((tw - hs) / 2) + 1 + (pose.hx || 0);
  const hy = ty - hs - 1 + (pose.hy || 0);
  const shF = { x: tx + tw - 3, y: ty + 1 };
  const shB = { x: tx + 2, y: ty + 1 };
  const hipY = ty + th + 1;
  const hipF = { x: G.cx + 1 + Math.round(lean / 2), y: hipY };
  const hipB = { x: G.cx - 2 + Math.round(lean / 2), y: hipY };

  const limb = (o, seg, thick, c) => {
    const kx = o.x + seg[0][0];
    const ky = o.y + seg[0][1];
    const ex = o.x + seg[1][0];
    const ey = o.y + seg[1][1];
    p.line(o.x, o.y, kx, ky, c, thick);
    p.line(kx, ky, ex, ey, c, thick);
    return { x: ex, y: ey, kx, ky };
  };
  const boot = (f, shade) => {
    const bw = G.legT + 1;
    p.rect(f.x - 1, f.y - 1, bw, 2, shade ? L.bootShade : L.boot);
    p.px(f.x + bw - 2, f.y, shade ? PAL.outline : L.bootShade);
  };
  const fist = (h, shade) => {
    const s = G.armT + 1;
    p.rect(h.x - 1, h.y - 1, s, s, shade ? L.skinShade : L.skin);
    p.px(h.x - 1, h.y + s - 2, shade ? L.skinDark : L.skinShade);
  };
  // Ninjanın kolları kıyafet renginde
  const sleeved = L.torso === 'wrap' || L.torso === 'uniform' || L.torso === 'plate' || L.torso === 'chains' || L.torso === 'coat';
  const armC = sleeved ? L.shirt : L.skin;
  const armCB = sleeved ? L.shirtShade : L.skinShade;

  const handB = limb(shB, pose.aB, G.armT, armCB);
  fist(handB, true);
  const footB = limb(hipB, pose.lB, G.legT, L.pantsShade);
  boot(footB, true);
  p.rect(tx, ty + th + 1, tw, 2, L.pants);
  const footF = limb(hipF, pose.lF, G.legT, L.pants);
  boot(footF, false);
  drawTorso(p, L, tx, ty, tw, th);
  p.rect(hx + Math.floor(hs / 2) - 1, hy + hs, 2, 1, L.skinShade); // boyun
  drawHead(p, L, hx, hy, hs, pose);
  // Kalkan ön kolun ARKASINDA değil önünde durur; tüfek/katana elde
  const handF = limb(shF, pose.aF, G.armT, armC);
  fist(handF, false);
  drawWeapon(p, L, handF, pose, G);
}

// ------------------------------- Pozlar -------------------------------

const BASE_POSES = {
  idle0: { by: 0, aF: [[2, 4], [5, 2]], aB: [[1, 4], [4, 1]], lF: [[1, 5], [2, 10]], lB: [[-1, 5], [-2, 10]], tail: 0 },
  idle1: { by: 1, aF: [[2, 4], [5, 3]], aB: [[1, 4], [4, 2]], lF: [[2, 4], [2, 9]], lB: [[-1, 4], [-2, 9]], tail: 1 },
  walk0: { by: 0, lean: 1, aF: [[-1, 4], [1, 6]], aB: [[2, 3], [4, 2]], lF: [[3, 4], [5, 9]], lB: [[-2, 4], [-4, 9]], tail: 1 },
  walk1: { by: -1, aF: [[1, 4], [3, 5]], aB: [[1, 4], [3, 5]], lF: [[2, 5], [1, 11]], lB: [[0, 4], [-2, 8]], tail: 0 },
  walk2: { by: 0, lean: 1, aF: [[2, 3], [4, 2]], aB: [[-1, 4], [1, 6]], lF: [[-2, 4], [-4, 9]], lB: [[3, 4], [5, 9]], tail: 1 },
  walk3: { by: -1, aF: [[1, 4], [3, 5]], aB: [[1, 4], [3, 5]], lF: [[0, 4], [-2, 8]], lB: [[2, 5], [1, 11]], tail: 0 },
  windup: { by: 1, lean: -1, aF: [[-2, 3], [-5, 1]], aB: [[2, 3], [5, 1]], lF: [[3, 4], [5, 9]], lB: [[-2, 4], [-4, 9]], tail: 0 },
  attack: { by: 1, lean: 2, aF: [[4, 0], [8, 0]], aB: [[0, 4], [2, 1]], lF: [[3, 4], [6, 9]], lB: [[-3, 4], [-5, 9]], tail: 1 },
  hurt: { by: 1, lean: -1, hx: -1, aF: [[-2, 2], [-4, -1]], aB: [[-3, 1], [-5, -2]], lF: [[2, 5], [3, 9]], lB: [[-1, 5], [-1, 9]], tail: 1 },
  air: { by: 2, lean: -2, hx: -1, hy: 1, aF: [[-2, -2], [-4, -5]], aB: [[-3, -1], [-6, -3]], lF: [[3, -1], [7, 0]], lB: [[2, 2], [5, 4]], tail: 1 },
};

const GUNNER_POSES = {
  ...BASE_POSES,
  idle0: { ...BASE_POSES.idle0, aF: [[2, 4], [4, 5]], aB: [[2, 4], [3, 6]] },
  idle1: { ...BASE_POSES.idle1, aF: [[2, 4], [4, 6]], aB: [[2, 4], [3, 7]] },
  walk0: { ...BASE_POSES.walk0, aF: [[2, 4], [4, 5]] },
  walk1: { ...BASE_POSES.walk1, aF: [[2, 4], [4, 5]] },
  walk2: { ...BASE_POSES.walk2, aF: [[2, 4], [4, 5]] },
  walk3: { ...BASE_POSES.walk3, aF: [[2, 4], [4, 5]] },
  windup: { by: 0, lean: 0, aF: [[3, 1], [6, 1]], aB: [[3, 2], [6, 2]], lF: [[3, 4], [5, 9]], lB: [[-2, 4], [-4, 9]], tail: 0 },
  attack: { by: 0, lean: -1, aF: [[3, 0], [5, 0]], aB: [[2, 2], [4, 1]], lF: [[3, 4], [5, 9]], lB: [[-2, 4], [-4, 9]], tail: 1 },
};

const NINJA_POSES = {
  ...BASE_POSES,
  idle0: { ...BASE_POSES.idle0, by: 1, lean: 1, aF: [[3, 3], [5, 5]], blade: [7, -5], lF: [[3, 4], [4, 9]], lB: [[-2, 4], [-4, 9]] },
  idle1: { ...BASE_POSES.idle1, by: 2, lean: 1, aF: [[3, 3], [5, 5]], blade: [7, -4], lF: [[3, 3], [4, 8]], lB: [[-2, 3], [-4, 8]] },
  walk0: { ...BASE_POSES.walk0, lean: 2, blade: [-7, 2] },
  walk1: { ...BASE_POSES.walk1, lean: 2, blade: [-7, 2] },
  walk2: { ...BASE_POSES.walk2, lean: 2, blade: [-7, 2] },
  walk3: { ...BASE_POSES.walk3, lean: 2, blade: [-7, 2] },
  windup: { by: 3, lean: -1, aF: [[-2, 2], [-4, 0]], aB: [[2, 3], [4, 4]], blade: [-6, -5], lF: [[4, 2], [5, 7]], lB: [[-3, 2], [-5, 7]], tail: 1 },
  attack: { by: 1, lean: 3, aF: [[4, 1], [8, 2]], aB: [[-2, 2], [-5, 2]], blade: [8, 1], lF: [[4, 3], [8, 9]], lB: [[-4, 3], [-7, 9]], tail: 0 },
  leap: { by: 2, lean: 1, aF: [[3, -2], [5, -5]], aB: [[-2, 2], [-4, 4]], blade: [3, -8], lF: [[4, -1], [3, 4]], lB: [[2, 1], [0, 5]], tail: 1 },
  slash: { by: 1, lean: 2, aF: [[3, 2], [6, 5]], aB: [[-3, 1], [-5, -1]], blade: [8, 4], lF: [[4, 0], [6, 5]], lB: [[1, 3], [-2, 7]], tail: 0 },
};

const BRUTE_POSES = {
  ...BASE_POSES,
  idle0: { ...BASE_POSES.idle0, aF: [[2, 3], [4, 2]], shield: 'up' },
  idle1: { ...BASE_POSES.idle1, aF: [[2, 3], [4, 3]], shield: 'up' },
  walk0: { ...BASE_POSES.walk0, aF: [[2, 3], [4, 2]], shield: 'up' },
  walk1: { ...BASE_POSES.walk1, aF: [[2, 3], [4, 2]], shield: 'up' },
  walk2: { ...BASE_POSES.walk2, aF: [[2, 3], [4, 2]], shield: 'up' },
  walk3: { ...BASE_POSES.walk3, aF: [[2, 3], [4, 2]], shield: 'up' },
  block: { by: 1, lean: 1, aF: [[3, 2], [5, 0]], aB: [[1, 4], [3, 2]], lF: [[3, 4], [5, 9]], lB: [[-3, 4], [-5, 9]], shield: 'up' },
  windup: { by: 1, lean: -1, aF: [[2, 3], [3, 2]], aB: [[-2, 2], [-5, 0]], lF: [[3, 4], [5, 9]], lB: [[-2, 4], [-4, 9]], shield: 'up' },
  attack: { by: 1, lean: 2, aF: [[1, 4], [2, 6]], aB: [[5, 0], [9, 0]], lF: [[3, 4], [6, 9]], lB: [[-3, 4], [-5, 9]], shield: 'down' },
  charge: { by: 2, lean: 3, aF: [[4, 1], [6, 0]], aB: [[0, 4], [-2, 6]], lF: [[4, 3], [7, 8]], lB: [[-3, 4], [-6, 8]], shield: 'up' },
  stagger: { by: 2, lean: -2, hx: -1, aF: [[1, 4], [1, 7]], aB: [[-3, 2], [-5, 0]], lF: [[2, 5], [3, 9]], lB: [[-1, 5], [-2, 9]], shield: 'down' },
  hurt: { ...BASE_POSES.hurt, shield: 'down' },
  air: { ...BASE_POSES.air, shield: 'down' },
};

// Şampiyon: kalkan ön koldadır; yumruk kalkanın arkasında kaybolmasın diye vuruş "kalkan darbesi" olarak çizilir
// (kol öne uzanır, kalkan öne çıkar). Hazırlıkta gövde geri yatar, kalkanlı kol geri çekilir.
const CHAMPION_POSES = {
  ...BRUTE_POSES,
  windup: { by: 1, lean: -2, aF: [[2, 3], [4, 3]], aB: [[-2, 2], [-5, 0]], lF: [[3, 4], [5, 9]], lB: [[-3, 4], [-5, 9]], shield: 'up' },
  // Vurulma / havada: kalkanli kol asagida kalir (eskiden geriye savrulup kalkan yuzu kapatiyordu), bos kol savrulur
  hurt: { by: 1, lean: -1, hx: -1, aF: [[2, 4], [3, 6]], aB: [[-3, 1], [-5, -2]], lF: [[2, 5], [3, 9]], lB: [[-1, 5], [-1, 9]], shield: 'down' },
  air: { by: 2, lean: -2, hx: -1, hy: 1, aF: [[2, 4], [3, 6]], aB: [[-3, -1], [-6, -3]], lF: [[3, -1], [7, 0]], lB: [[2, 2], [5, 4]], shield: 'down' },
  attack: { by: 1, lean: 3, aF: [[4, 1], [8, 0]], aB: [[0, 4], [2, 5]], lF: [[3, 4], [7, 9]], lB: [[-3, 4], [-6, 9]], shield: 'up' },
};

/** Yere serilmiş (ölü/yerde) kare: hasar pozunu 90° yatırır. */
function makeDown(sprite, W, H) {
  const pad = makeCanvas(Math.max(W, H), Math.max(W, H));
  const off = Math.floor((pad.width - W) / 2);
  pad.getContext('2d').drawImage(sprite.img, off, pad.height - H);
  const rot = rotateCanvas(pad, 3, pad.width / 2, pad.height / 2);
  // Döndürülmüş gövdeyi tuvalin altına hizala
  const out = makeCanvas(pad.width, pad.height);
  const ctx = out.getContext('2d');
  const shift = Math.floor(pad.height / 2) - 6;
  ctx.drawImage(rot, 0, shift);
  return spriteFromCanvas(out, Math.floor(pad.width / 2), pad.height - 1);
}

function buildSet(prefix, poses, look, G) {
  const out = {};
  for (const [name, pose] of Object.entries(poses)) {
    out[`${prefix}_${name}`] = buildSprite(G.W, G.H, (p) => drawHumanoid(p, pose, look, G), { ox: G.cx, oy: G.H - 1 });
  }
  out[`${prefix}_down`] = makeDown(out[`${prefix}_hurt`], G.W, G.H);
  return out;
}

// ------------------------------- Mermiler -------------------------------

function drawEBullet(p) {
  // 7×5 parlayan turuncu düşman mermisi
  p.rect(1, 1, 5, 3, '#ff7a30');
  p.rect(0, 2, 7, 1, '#ff7a30');
  p.rect(2, 0, 3, 5, '#ff7a30');
  p.rect(2, 1, 3, 3, PAL.yellow);
  p.px(3, 2, PAL.white);
}

function drawRocket(p) {
  // 8×16 aşağı bakan roket
  p.rect(2, 0, 4, 3, '#ff6b2b');                 // alev (üstte, aşağı uçtuğu için)
  p.px(3, 0, PAL.yellow);
  p.px(4, 1, PAL.yellow);
  p.rect(0, 3, 8, 2, PAL.metalDark);             // kanatçıklar
  p.rect(2, 3, 4, 10, PAL.metal);
  p.rect(2, 3, 1, 10, PAL.metalLight);
  p.rect(5, 3, 1, 10, PAL.metalDark);
  p.rect(2, 7, 4, 1, PAL.bandana);
  p.rect(3, 13, 2, 2, PAL.bandana);              // burun
  p.px(3, 15, PAL.bandanaShade);
}

const BOMBER_POSES = {
  ...BASE_POSES,
  idle0: { ...BASE_POSES.idle0, aF: [[2, 3], [5, 1]] },
  idle1: { ...BASE_POSES.idle1, aF: [[2, 3], [5, 2]] },
  windup: { by: 1, lean: -2, aF: [[-3, -2], [-5, -5]], aB: [[2, 3], [5, 2]], lF: [[3, 4], [5, 9]], lB: [[-2, 4], [-4, 9]] },
  attack: { by: 0, lean: 2, aF: [[4, -2], [8, -3]], aB: [[-1, 3], [-3, 5]], lF: [[3, 4], [6, 9]], lB: [[-3, 4], [-5, 9]], noBomb: true },
};

function drawBombProj(p) {
  // 8×8 yuvarlak el bombası + fitil
  p.circle(4, 5, 3, PAL.metalDeep);
  p.rect(3, 3, 2, 2, PAL.metalDark);
  p.px(3, 3, PAL.metalLight);
  p.rect(3, 1, 2, 1, PAL.goldDark);
  p.px(5, 0, PAL.yellow);
  p.rect(2, 5, 4, 1, PAL.bandana);
}

/** 24×20 uçan dron: çift rotorlu metal gövde + parlayan optik göz + alt namlu. */
function drawDrone(p, mode, spin) {
  const tilt = mode === 'walk' ? 1 : mode === 'hurt' ? -2 : 0;
  const charge = mode === 'windup' || mode === 'attack';
  // Rotor kolları
  p.rect(2, 5 - tilt, 20, 2, PAL.metalDark);
  p.rect(3, 3 - tilt, 2, 3, PAL.metal);
  p.rect(19, 3 + tilt, 2, 3, PAL.metal);
  // Dönen pervaneler
  const rw = spin ? 7 : 4;
  p.rect(4 - Math.floor(rw / 2), 2 - tilt, rw, 1, PAL.metalLight);
  p.rect(20 - Math.floor(rw / 2), 2 + tilt, rw, 1, PAL.metalLight);
  // Ana zırhlı kapsül
  p.rect(6, 5, 12, 8, PAL.steelDark);
  p.rect(5, 6, 14, 6, PAL.steel);
  p.rect(6, 5, 12, 2, PAL.steelLight);
  p.rect(6, 12, 12, 2, PAL.steelDeep);
  // Ön optik sensör (sağa bakar)
  const eyeCol = charge ? '#ff2a6a' : '#2ce8f5';
  p.rect(13, 7, 5, 4, PAL.outline);
  p.rect(14, 8, 3, 2, eyeCol);
  p.px(15, 8, PAL.white);
  // Alt çapraz lazer namlusu
  p.rect(11, 13, 5, 3, PAL.metalDeep);
  p.rect(14, 15, 3, 2, charge ? '#ff2a6a' : PAL.metalDark);
  if (mode === 'attack') p.rect(16, 16, 2, 2, PAL.white);
  // Yan ikaz ışığı
  p.px(7, 8, charge ? PAL.yellow : PAL.bandana);
}

function buildDroneSet() {
  const S = (fn) => buildSprite(24, 20, fn, { ox: 12, oy: 18 });
  const out = {
    drone_idle0: S((p) => drawDrone(p, 'idle', true)),
    drone_idle1: S((p) => drawDrone(p, 'idle', false)),
    drone_walk0: S((p) => drawDrone(p, 'walk', true)),
    drone_walk1: S((p) => drawDrone(p, 'walk', false)),
    drone_walk2: S((p) => drawDrone(p, 'walk', true)),
    drone_walk3: S((p) => drawDrone(p, 'walk', false)),
    drone_windup: S((p) => drawDrone(p, 'windup', true)),
    drone_attack: S((p) => drawDrone(p, 'attack', false)),
    drone_hurt: S((p) => drawDrone(p, 'hurt', false)),
    drone_air: S((p) => drawDrone(p, 'hurt', false)),
  };
  out.drone_down = makeDown(out.drone_hurt, 24, 20);
  return out;
}

// ------------------------------- Yeni düşmanlar -------------------------------

const NEW_LOOKS = {
  shieldbearer: { ...ENEMY_PAL.shieldbearer, head: 'visor', torso: 'plate', weapon: 'riotShield' },
  volatile: { ...ENEMY_PAL.volatile, head: 'wild', torso: 'volVest', weapon: 'none' },
  hooker: { ...ENEMY_PAL.hooker, head: 'hood', torso: 'chains', weapon: 'hook' },
  medic: { ...ENEMY_PAL.medic, head: 'medcap', torso: 'coat', weapon: 'syringe' },
};

// Şifacı: şırınga elde; iyileştirmede (windup) şırıngayı havaya kaldırır, saldırıda öne saplar
const MEDIC_POSES = {
  ...BASE_POSES,
  idle0: { ...BASE_POSES.idle0, aF: [[2, 4], [4, 4]], syr: [6, -2] },
  idle1: { ...BASE_POSES.idle1, aF: [[2, 4], [4, 5]], syr: [6, -2] },
  walk0: { ...BASE_POSES.walk0, aF: [[2, 4], [4, 4]], syr: [6, -2] },
  walk1: { ...BASE_POSES.walk1, aF: [[2, 4], [4, 4]], syr: [6, -2] },
  walk2: { ...BASE_POSES.walk2, aF: [[2, 4], [4, 4]], syr: [6, -2] },
  walk3: { ...BASE_POSES.walk3, aF: [[2, 4], [4, 4]], syr: [6, -2] },
  windup: { by: 0, lean: -1, aF: [[3, -2], [6, -6]], aB: [[-1, -2], [-3, -6]], lF: [[2, 5], [3, 10]], lB: [[-1, 5], [-2, 10]], syr: [2, -6] },
  attack: { by: 1, lean: 3, aF: [[4, 0], [8, 0]], aB: [[0, 4], [2, 6]], lF: [[3, 4], [6, 9]], lB: [[-3, 4], [-5, 9]], syr: [6, 0] },
  hurt: { ...BASE_POSES.hurt, aF: [[1, 4], [2, 7]], syr: [2, 5] },
  air: { ...BASE_POSES.air, aF: [[1, 3], [3, 6]], syr: [3, 4] },
};

const SHIELD_POSES = {
  ...BASE_POSES,
  idle0: { ...BASE_POSES.idle0, aF: [[2, 3], [4, 2]], shield: 'up' },
  idle1: { ...BASE_POSES.idle1, aF: [[2, 3], [4, 3]], shield: 'up' },
  walk0: { ...BASE_POSES.walk0, aF: [[2, 3], [4, 2]], shield: 'up' },
  walk1: { ...BASE_POSES.walk1, aF: [[2, 3], [4, 2]], shield: 'up' },
  walk2: { ...BASE_POSES.walk2, aF: [[2, 3], [4, 2]], shield: 'up' },
  walk3: { ...BASE_POSES.walk3, aF: [[2, 3], [4, 2]], shield: 'up' },
  block: { by: 1, lean: 1, aF: [[3, 2], [5, 0]], aB: [[1, 4], [3, 2]], lF: [[3, 4], [5, 9]], lB: [[-3, 4], [-5, 9]], shield: 'up' },
  windup: { by: 0, lean: -1, aF: [[1, -2], [2, -5]], aB: [[-1, -2], [-2, -4]], lF: [[3, 4], [5, 9]], lB: [[-2, 4], [-4, 9]], shield: 'raised' },
  attack: { by: 2, lean: 3, aF: [[3, 3], [5, 6]], aB: [[0, 4], [2, 6]], lF: [[3, 4], [6, 9]], lB: [[-3, 4], [-5, 9]], shield: 'down' },
  stagger: { by: 2, lean: -2, hx: -1, aF: [[1, 4], [1, 7]], aB: [[-3, 2], [-5, 0]], lF: [[2, 5], [3, 9]], lB: [[-1, 5], [-2, 9]], shield: 'down' },
  hurt: { ...BASE_POSES.hurt, shield: 'down' },
  air: { ...BASE_POSES.air, shield: 'down' },
};

const VOLATILE_POSES = {
  ...BASE_POSES,
  walk0: { ...BASE_POSES.walk0, lean: 2 },
  walk1: { ...BASE_POSES.walk1, lean: 2 },
  walk2: { ...BASE_POSES.walk2, lean: 2 },
  walk3: { ...BASE_POSES.walk3, lean: 2 },
  windup: { by: 1, lean: -1, aF: [[1, -2], [3, -6]], aB: [[0, -2], [-2, -6]], lF: [[3, 4], [5, 9]], lB: [[-2, 4], [-4, 9]], tail: 0 },
  attack: { by: 1, lean: 3, aF: [[4, 0], [8, 1]], aB: [[3, 2], [6, 3]], lF: [[3, 4], [6, 9]], lB: [[-3, 4], [-5, 9]], tail: 1 },
};

const HOOKER_POSES = {
  ...BASE_POSES,
  idle0: { ...BASE_POSES.idle0, aF: [[2, 4], [3, 6]], hookEnd: [2, 3] },
  idle1: { ...BASE_POSES.idle1, aF: [[2, 4], [3, 7]], hookEnd: [2, 3] },
  walk0: { ...BASE_POSES.walk0, aF: [[2, 4], [3, 6]], hookEnd: [2, 3] },
  walk1: { ...BASE_POSES.walk1, aF: [[2, 4], [3, 6]], hookEnd: [2, 3] },
  walk2: { ...BASE_POSES.walk2, aF: [[2, 4], [3, 6]], hookEnd: [2, 3] },
  walk3: { ...BASE_POSES.walk3, aF: [[2, 4], [3, 6]], hookEnd: [2, 3] },
  windup: { by: 1, lean: -2, aF: [[-2, 2], [-5, -1]], aB: [[2, 3], [4, 5]], lF: [[3, 4], [5, 9]], lB: [[-2, 4], [-4, 9]], hookEnd: [-4, -3] },
  attack: { by: 0, lean: 2, aF: [[4, 0], [8, -1]], aB: [[0, 4], [2, 6]], lF: [[3, 4], [6, 9]], lB: [[-3, 4], [-5, 9]], hookEnd: [4, 0] },
  hurt: { ...BASE_POSES.hurt, hookEnd: [-2, 2] },
  air: { ...BASE_POSES.air, hookEnd: [-2, 2] },
};

// ------------------------------- Bölgesel varyantlar -------------------------------

/** Varyantı olan mevcut tipler (yalnız görünüm değişir; oynanış aynı). */
const VARIANT_BASES = {
  thug: { poses: BASE_POSES, look: LOOKS.thug, geo: GEO.standard },
  gunner: { poses: GUNNER_POSES, look: LOOKS.gunner, geo: GEO.standard },
  brute: { poses: BRUTE_POSES, look: LOOKS.brute, geo: GEO.brute },
  ninja: { poses: NINJA_POSES, look: LOOKS.ninja, geo: GEO.ninja },
  bomber: { poses: BOMBER_POSES, look: LOOKS.bomber, geo: GEO.standard },
};

/** Bölüm kimliği → görünüm bölgesi (eşlenmeyen bölümler özgün sprite'ı kullanır). */
export const REGION_OF_LEVEL = Object.freeze({
  desert: 'desert', harbor: 'harbor', glacier: 'glacier', neoncity: 'neoncity', volcano: 'volcano', biolab: 'biolab',
});

const COLOR_KEYS = ['shirt', 'shirtShade', 'shirtLight', 'pants', 'pantsShade', 'boot', 'bootShade', 'belt', 'buckle'];

function regionLook(type, region) {
  const base = VARIANT_BASES[type].look;
  const reg = ENEMY_PAL.regions[region];
  const out = { ...base };
  for (const k of COLOR_KEYS) {
    // Ninja kırmızı kuşağını ve bombacı kemerini korur (silüet tanınırlığı)
    if ((type === 'ninja' || type === 'bomber') && (k === 'belt' || k === 'buckle')) continue;
    out[k] = reg[k];
  }
  if (reg.collar) out.collar = reg.collar;
  if (reg.stripe) out.stripe = reg.stripe;
  out.helm = reg.helm;
  if (type === 'thug') {
    out.hat = reg.hat;
    out.hatC = reg.hatC;
  }
  return out;
}

/** Varyant sprite öneki ('thug@glacier') ya da bu tip/bölüm için varyant yoksa null. */
export function enemyVariantKey(type, levelId) {
  const region = REGION_OF_LEVEL[levelId];
  return region && VARIANT_BASES[type] ? `${type}@${region}` : null;
}

/** Varyant setini ilk gereksinimde üretip bankaya ekler (yükleme süresi / bellek: yalnız oynanan bölgeler). */
export function ensureEnemyVariant(bank, type, levelId) {
  const key = enemyVariantKey(type, levelId);
  if (!key) return null;
  if (!bank.has(`${key}_idle0`)) {
    const base = VARIANT_BASES[type];
    bank.addAll(buildSet(key, base.poses, regionLook(type, REGION_OF_LEVEL[levelId]), base.geo));
  }
  return key;
}

export function buildEnemySprites() {
  return {
    ...buildSet('shieldbearer', SHIELD_POSES, NEW_LOOKS.shieldbearer, GEO.brute),
    ...buildSet('volatile', VOLATILE_POSES, NEW_LOOKS.volatile, GEO.standard),
    ...buildSet('hooker', HOOKER_POSES, NEW_LOOKS.hooker, GEO.standard),
    ...buildSet('medic', MEDIC_POSES, NEW_LOOKS.medic, GEO.standard),
    ...buildSet('thug', BASE_POSES, LOOKS.thug, GEO.standard),
    ...buildSet('gunner', GUNNER_POSES, LOOKS.gunner, GEO.standard),
    ...buildSet('ninja', NINJA_POSES, LOOKS.ninja, GEO.ninja),
    ...buildSet('brute', BRUTE_POSES, LOOKS.brute, GEO.brute),
    ...buildSet('champion', CHAMPION_POSES, LOOKS.champion, GEO.champion),
    ...buildSet('bomber', BOMBER_POSES, LOOKS.bomber, GEO.standard),
    ...buildDroneSet(),
    proj_ebullet: buildSprite(9, 7, (p) => { p.ctx.translate(1, 1); drawEBullet(p); }, { outline: PAL.outline }),
    proj_rocket: buildSprite(10, 18, (p) => { p.ctx.translate(1, 1); drawRocket(p); }, { outline: PAL.outline }),
    proj_bomb: buildSprite(10, 10, (p) => { p.ctx.translate(1, 1); drawBombProj(p); }, { outline: PAL.outline }),
  };
}
