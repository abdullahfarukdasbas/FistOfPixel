// GECICI: Turkce harfler icin henuz glif cizilmedi; glifi olmayan Turkce harf ASCII karsiligina
// katlanir (Ç->C Ş->S Ğ->G Ö->O Ü->U İ->I ı->I). Eslesme 1'e 1 oldugundan metin genisligi/satir
// kirma degismez. Gercek glif eklenirse (font tablosunda varsa) glif kazanir: bu yardimci yalnizca
// glifi olmayan karakter icin cagrilmalidir.
export const TR_FOLD = {
  'Ç': 'C', 'Ş': 'S', 'Ğ': 'G', 'Ö': 'O', 'Ü': 'U', 'İ': 'I', 'ı': 'I',
  'ç': 'c', 'ş': 's', 'ğ': 'g', 'ö': 'o', 'ü': 'u',
};

/** Tek karakteri katla (Turkce degilse aynen dondurur). */
export function foldChar(ch) {
  return TR_FOLD[ch] || ch;
}

/** Tum metni katla. */
export function foldText(str) {
  return String(str).replace(/[ÇŞĞÖÜİıçşğöü]/g, (c) => TR_FOLD[c]);
}
