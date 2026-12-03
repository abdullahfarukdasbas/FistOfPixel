// Yetenek Ağacı tanımları: her karakterin 3 dallı × 3 kademeli (9 düğüm) ağacı.
//   Dal 0 — OZEL VURUSLAR : Hücum Yumruğu (yerde SHIFT) → Süpürme Tekmesi (S+J) → Kombo Finali (J-J-J-J)
//   Dal 1 — GUC           : Demir Yumruk (+%15 hasar) → Savaş Ruhu (yenilen düşman +3 can) → Çelik Deri (-%15 hasar)
//   Dal 2 — USTALIK       : karaktere özel ULTI (E / I) → karaktere özel imza yetenek → Öfke Ustası
// Kademe n, aynı dalın n-1. kademesi açılmadan açılamaz. Maliyet: CONFIG.SKILLS.TIER_COST (1 / 2 / 3 YP).
// Düğüm kimlikleri karakterler arasında ortaktır; Player.hasSkill(id) yalnızca kimliğe bakar.

import { CONFIG } from '../config.js';

const SK = CONFIG.SKILLS;

export const BRANCHES = Object.freeze([
  { id: 'moves', name: 'OZEL VURUSLAR', color: '#feae34' },
  { id: 'power', name: 'GUC', color: '#e43b44' },
  { id: 'mastery', name: 'USTALIK', color: '#2ce8f5' },
]);

const SHARED = {
  dashPunch: {
    name: 'HUCUM YUMRUGU', icon: 'dash', input: 'YERDE SHIFT (GAMEPAD LB)',
    desc: ['ILERI ATILIP KALKAN KIRAN', 'GUCLU BIR YUMRUK INDIRIR'],
  },
  sweep: {
    name: 'SUPURME TEKMESI', icon: 'sweep', input: 'EGILIRKEN J  (S + J)',
    desc: ['IKI YANA ALCAK DONEN TEKME:', 'DUSMANLARI HAVAYA SAVURUR'],
  },
  power: {
    name: 'DEMIR YUMRUK', icon: 'fist', input: 'PASIF',
    desc: ['YAKIN DOVUS HASARI', `+%${Math.round((SK.POWER_MULT - 1) * 100)}`],
  },
  vamp: {
    name: 'SAVAS RUHU', icon: 'heart', input: 'PASIF',
    desc: ['YENDIGIN HER DUSMAN', `+${SK.VAMP_HEAL} CAN YENILER`],
  },
  ironSkin: {
    name: 'CELIK DERI', icon: 'shield', input: 'PASIF',
    desc: ['ALINAN TUM HASAR', `-%${Math.round((1 - SK.IRON_SKIN) * 100)}`],
  },
  rageMaster: {
    name: 'OFKE USTASI', icon: 'flame', input: 'PASIF',
    desc: [`OFKE BARI %${Math.round((SK.RAGE_MASTER_GAIN - 1) * 100)} HIZLI DOLAR`, `ULTI HASARI +%${Math.round((SK.RAGE_MASTER_DMG - 1) * 100)}`],
  },
};

/** Karaktere özel düğümler (finisher adı, ULTI, imza yetenek). */
const PER_CHAR = {
  rook: {
    finisher: { name: 'EJDERHA YUMRUGU', icon: 'rise', input: 'J-J-J SONRASI J',
      desc: ['3 VURUSLUK KOMBONUN SONUNA', 'YUKSELEN DEV APARKAT EKLER'] },
    ultimate: { name: 'PIKSEL FIRTINASI', icon: 'star', input: 'OFKE DOLU: E / I (RB)',
      desc: ['6 HIZLI YUMRUK + DEV APARKAT.', 'SALDIRI BOYUNCA HASAR ALMAZSIN'] },
    signature: { id: 'tripleJump', name: 'UCLU ZIPLAMA', icon: 'wing', input: 'HAVADA SPACE (3. KEZ)',
      desc: ['HAVADA BIR KEZ DAHA', 'ZIPLAYABILIRSIN'] },
  },
  kira: {
    finisher: { name: 'GOLGE KESIGI', icon: 'blade', input: 'J-J-J SONRASI J',
      desc: ['KOMBO SONUNDA ILERI FIRLAYAN', 'KESIN KRITIK BIR KESIK'] },
    ultimate: { name: 'GOLGE DANSI', icon: 'star', input: 'OFKE DOLU: E / I (RB)',
      desc: ['YAKINDAKI 5 HEDEFE GOLGE GIBI', 'ISINLANIP KESER. HASAR ALMAZSIN'] },
    signature: { id: 'dashStrike', name: 'KESKIN ATILMA', icon: 'dash', input: 'HAVA ATILMASI (SHIFT)',
      desc: ['HAVA ATILMASI YOLUNDAKI', 'DUSMANLARA HASAR VERIR'] },
  },
  titan: {
    finisher: { name: 'DEV CEKIC', icon: 'hammer', input: 'J-J-J SONRASI J',
      desc: ['IKI ELLE YERE VURUP IKI YANA', 'SOK DALGASI YAYAR'] },
    ultimate: { name: 'DEPREM', icon: 'star', input: 'OFKE DOLU: E / I (RB)',
      desc: ['EKRAN BOYU YER SARSINTISI:', 'YAKINDAKI HERKESI SAVURUR'] },
    signature: { id: 'superArmor', name: 'SUPER ZIRH', icon: 'shield', input: 'PASIF (SALDIRIRKEN)',
      desc: ['SALDIRI SIRASINDA VURULUNCA', 'SENDELEMEZ, SALDIRI KESILMEZ'] },
  },
};

const treeCache = {};

/**
 * Karakterin 9 düğümlük ağacı: [{ id, branch, tier, cost, name, icon, input, desc, requires }]
 * @param {'rook'|'kira'|'titan'} charId
 */
export function skillTree(charId) {
  const id = PER_CHAR[charId] ? charId : 'rook';
  if (treeCache[id]) return treeCache[id];
  const pc = PER_CHAR[id];
  const rows = [
    ['dashPunch', SHARED.dashPunch], ['sweep', SHARED.sweep], ['finisher', pc.finisher],
    ['power', SHARED.power], ['vamp', SHARED.vamp], ['ironSkin', SHARED.ironSkin],
    ['ultimate', pc.ultimate], [pc.signature.id, pc.signature], ['rageMaster', SHARED.rageMaster],
  ];
  const nodes = rows.map(([nid, d], i) => {
    const branch = Math.floor(i / 3);
    const tier = i % 3;
    return Object.freeze({
      id: nid,
      branch,
      tier,
      cost: SK.TIER_COST[tier],
      name: d.name,
      icon: d.icon,
      input: d.input,
      desc: d.desc,
      requires: tier > 0 ? rows[i - 1][0] : null,
    });
  });
  treeCache[id] = Object.freeze(nodes);
  return treeCache[id];
}

export function skillNode(charId, nodeId) {
  return skillTree(charId).find((n) => n.id === nodeId) || null;
}

/** Seviye `level`'dan bir sonrakine geçmek için gereken XP. */
export function xpToNext(level) {
  return SK.XP_BASE + SK.XP_STEP * (level - 1);
}

/** Toplam kazanılmış YP (seviye 1'de 0). */
export function earnedPoints(level) {
  return Math.max(0, Math.min(SK.MAX_LEVEL, level) - 1);
}

/** Açılmış düğümlerin toplam maliyeti. */
export function spentPoints(charId, nodes) {
  let s = 0;
  for (const id of nodes) {
    const n = skillNode(charId, id);
    if (n) s += n.cost;
  }
  return s;
}
