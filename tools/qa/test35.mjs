// Turkce karakter destegi: katlama yardimcisi, iki fontta olcu esitligi, gercek glifler, cizim hatasizligi.
process.env.QS = '';
import { pathToFileURL } from 'node:url';
const H = await import('./harness.mjs');
const { boot, run, errors } = H;
const ROOT = process.argv[2];
let fail = 0;
const assert = (c, m) => { if (!c) { console.log('FAIL:', m); fail++; } else console.log('ok  ', m); };
const imp = (p) => import(pathToFileURL(ROOT + '/' + p).href);

const game = await boot(ROOT);
await run(10);
const { foldChar, foldText } = await imp('js/gfx/textFold.js');
const { Renderer } = await imp('js/gfx/Renderer.js');
const PF = await imp('js/ui/PixelFont.js');

const map = { 'Ç': 'C', 'Ş': 'S', 'Ğ': 'G', 'Ö': 'O', 'Ü': 'U', 'İ': 'I', 'ı': 'I', 'ç': 'c', 'ş': 's', 'ğ': 'g', 'ö': 'o', 'ü': 'u' };
for (const [a, b] of Object.entries(map)) assert(foldChar(a) === b, `fold ${a} -> ${b}`);
assert(foldChar('A') === 'A' && foldText('ŞİMDİ KÖY') === 'SIMDI KOY', 'foldText');

assert(Renderer.measureText('ŞİMDİ').w === Renderer.measureText('SIMDI').w, 'Renderer genislik ŞİMDİ == SIMDI');
assert(PF.PixelFont.measure('ŞİMDİ').w === PF.PixelFont.measure('SIMDI').w, 'PixelFont genislik ŞİMDİ == SIMDI');
assert(PF.PixelFont.measure('ŞİMDİ\nKÖY', 2).h === PF.PixelFont.measure('SIMDI\nKOY', 2).h, 'PixelFont yukseklik esit');

const r = game.renderer;
const atlas = r._fontAtlas('#ffffff');
for (const ch of ['Ç', 'Ş', 'Ğ', 'Ö', 'Ü', 'İ']) {
  assert(atlas.index.has(ch), `3x5 fontta gercek glif: ${ch}`);
  assert(PF.hasGlyph(ch), `5x7 fontta gercek glif: ${ch}`);
}
const before = errors.length;
const s = 'ŞİMDİ TEŞEKKÜRLER, KÖYÜN ÇOCUĞU! çşğöüı İÖÜ\nİKİNCİ SATIR';
r.text(s, 10, 10, '#fff');
r.text(s, 10, 10, '#fff', { align: 'center', shadow: '#000', scale: 2 });
PF.PixelFont.draw(r, s, 10, 40, '#fff', { align: 'right', shadow: '#000', outline: '#000', scale: 2 });
PF.PixelFont.draw(r, s, 10, 40, '#fff');
await run(5);
assert(errors.length === before, 'Turkce metin cizimi hatasiz');
assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(fail === 0 ? 'ALL PASSED (test35)' : `${fail} FAILED (test35)`);
process.exit(fail === 0 ? 0 : 1);
