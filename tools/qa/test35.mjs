// i18n QA: Ingilizceye gecis, UI metinleri, {n} sablonu, eksik anahtarin Turkceye dusmesi, ayarin kalicilasmasi, menulerin hatasiz cizimi.
process.env.QS = '';
const H = await import('./harness.mjs');
const { boot, run, errors } = H;
const ROOT = process.argv[2];
let fail = 0;
const assert = (c, m) => {
  if (!c) { console.log('FAIL:', m); fail++; } else console.log('ok  ', m);
};
const { pathToFileURL } = await import('node:url');
const I = await import(pathToFileURL(ROOT + '/js/core/i18n.js').href);
const game = await boot(ROOT);
await run(30);

assert(I.getLang() === 'tr', 'testler Turkce basliyor');
assert(I.t('DEVAM ET') === 'DEVAM ET', 'tr: metin aynen doner');

game.toggleLang();
assert(I.getLang() === 'en', 'toggleLang -> en');
assert(game.settings.lang === 'en', 'ayar settings.lang = en olarak saklandi');
assert(I.t('DEVAM ET') === 'CONTINUE', 'en: DEVAM ET -> CONTINUE');
assert(I.t('BOLUM {n}', { n: 3 }) === 'LEVEL 3', 'en: sablon {n} doldurulur');
assert(I.t('DIL: {lang}', { lang: 'ENGLISH' }) === 'LANGUAGE: ENGLISH', 'en: DIL satiri');
assert(I.t('OLMAYAN ANAHTAR XYZ') === 'OLMAYAN ANAHTAR XYZ', 'eksik anahtar Turkceye duser');
assert(I.t('OLMAYAN {n}', { n: 2 }) === 'OLMAYAN 2', 'eksik anahtar sablonu yine dolar');

// Ingilizce menuler hatasiz cizilir
await run(40);
game.scenes.set('level', { level: 'village' });
await run(40);
game.scenes.top._showBanner('BOLUM TAMAMLANDI!', 1);
await run(20);
game.scenes.top._drawHud && game.scenes.top._drawHud(game.renderer);
assert(game.scenes.top.banner && game.scenes.top.banner.text === 'LEVEL COMPLETE!', 'afis Ingilizce');

game.toggleLang();
assert(I.getLang() === 'tr' && game.settings.lang === 'tr', 'toggleLang -> tr geri');
assert(I.t('DEVAM ET') === 'DEVAM ET', 'tr geri: Turkce');
// Ic ice ana menu: ust seviye, AYARLAR alt menusu, DIL degisimi, ESC ile donus
game.scenes.set('menu', {});
await run(30);
const mm = game.scenes.top;
assert(mm.items.map((i) => i.id).filter((id) => id !== 'continue').join(',') === 'play,modes,skills,achievements,settings', 'ust seviye satirlari');
mm.index = mm.items.findIndex((i) => i.id === 'settings');
await H.tap('Enter');
assert(mm.sub === 'settings' && mm.index === 0 && mm.items[mm.items.length - 1].id === 'back', 'AYARLAR alt menuyu acar, GERI en sonda');
mm.index = mm.items.findIndex((i) => i.id === 'lang');
await H.tap('Enter');
assert(I.getLang() === 'en' && mm._label(mm.items[mm.index]) === 'LANGUAGE: ENGLISH', 'alt menude DIL degisir');
mm.render(game.renderer);
assert(I.t('AYARLAR') === 'SETTINGS' && I.t('GERI') === 'BACK', 'en: AYARLAR/GERI cevirisi');
await H.tap('Enter');
assert(I.getLang() === 'tr', 'DIL tekrar tr');
await H.tap('Escape');
assert(mm.sub === null && mm.items[mm.index].id === 'settings', 'ESC ust seviyeye doner, imlec AYARLAR satirinda');

assert(errors.length === 0, 'zero runtime errors (' + errors.length + ')');
console.log(fail === 0 ? 'ALL PASSED (test35)' : `${fail} FAILED (test35)`);
process.exit(fail === 0 ? 0 : 1);
