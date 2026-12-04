// Ceviri araci: kodda t('..') / T('..') ile sarilmis Turkce metinlerden Ingilizce sozlukte karsiligi OLMAYANLARI listeler.
// Ek olarak sabit veri dosyalarindaki (config, bolumler, hikaye, basarimlar...) ekrana cikan duz metinler de anahtar sayilir
// (bunlar ekranda t(veri.metin) ile cevrilir).
//
// Kullanim:
//   node tools/i18n_missing.mjs                 tum alanlar (ui, story, levels) ozet + eksik anahtarlar
//   node tools/i18n_missing.mjs story           yalniz bir alan (ui | story | levels)
//   node tools/i18n_missing.mjs --unwrapped     t()/T() ile SARILMAMIS, Turkce metne benzeyen yazilari listele (kontrol icin)
//   node tools/i18n_missing.mjs --stats         alan / dosya bazinda toplam anahtar ve karakter sayisi (eksik + ceviri var)
//   node tools/i18n_missing.mjs --unused        sozlukte olup kodda hic gecmeyen (olu) anahtarlar
//
// Alan = sozluk dosyasi: ui -> js/i18n/en_ui.js, story -> en_story.js, levels -> en_levels.js.
// Bir anahtarin ceviri girdisi HERHANGI bir sozlukte varsa "eksik" sayilmaz. Cikis kodu: eksik varsa 1 (--stats / --unwrapped haric 0).

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const AREAS = ['ui', 'story', 'levels'];

/** Dosya yolu -> sozluk alani (phase 2 paketlerinin dosya sinirlari). */
export function areaOf(rel) {
  if (/^js\/story\//.test(rel) || /CutsceneScene\.js$/.test(rel)) return 'story';
  if (/^js\/world\/levels\//.test(rel)) return 'levels';
  return 'ui';
}

/** Duz veri tablolari: bu dosyalardaki metin-benzeri tum duz yazilar anahtar sayilir. */
const DATA_FILES = [
  /^js\/config\.js$/, /^js\/save\/Achievements\.js$/, /^js\/skills\/SkillDefs\.js$/, /^js\/world\/Challenges\.js$/,
  /^js\/world\/LevelList\.js$/, /^js\/story\//, /^js\/world\/levels\//, /^js\/combat\/Weapons\.js$/,
  /^js\/world\/Level\.js$/, /^js\/world\/LevelFeatures\.js$/, /^js\/world\/PowerUps\.js$/, /^js\/entities\/enemies\//,
  /^js\/world\/modes\/BossRushMode\.js$/, /^js\/world\/modes\/SurvivalMode\.js$/, /^js\/save\/SaveSystem\.js$/,
];
DATA_FILES.push(/^js\/ui\/ControlsScreen\.js$/, /^js\/ui\/TouchControls\.js$/, /^js\/ui\/ShopMenu\.js$/);
/** Kodda t(a || 'HEDEF') gibi dolayli cevrilen ek anahtarlar. */
const EXTRA_KEYS = ['HEDEF'];
/** Hata ayiklama dosyalari: ceviri gerekmez. */
const SKIP_FILES = [/^js\/entities\/Player\.js$/, /^js\/core\/Game\.js$/];
/** Yalniz tus adi / simgeden olusan yazilar ceviri gerektirmez. */
const KEYISH = new Set(['A', 'D', 'W', 'S', 'J', 'K', 'L', 'X', 'C', 'V', 'P', 'Z', 'SPACE', 'ENTER', 'ESC', 'SHIFT', 'START', 'LB', 'RB', 'II', 'GO', 'TURKCE', 'ENGLISH', 'OK', 'YP', 'HP', 'XP']);
const isKeyish = (s) => s.replace(/\$\{[^}]*\}/g, '').split(/[^A-Z]+/).filter(Boolean).every((w) => KEYISH.has(w));
/** Veri dosyalarinda yok sayilacak (ekrana cikmayan) yazilar. */
const IGNORE = new Set(['FIST OF PIXEL']);

const isTextLike = (s) =>
  /^[A-Z0-9 .,:;!?'\-/()%+*<>=[\]{}^~&#$|]*$/.test(s.replace(/\$\{[^}]*\}/g, '0')) && /[A-Z]{2,}/.test(s.replace(/\$\{[^}]*\}/g, ''));

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.js') && !p.endsWith('bundle.js')) out.push(p);
  }
  return out;
}

/** Kaynaktaki dize sabitlerini bulur: { value, line, expr, call } (call: hemen oncesinde t( / T( var mi). */
export function lexStrings(src) {
  const out = [];
  let i = 0;
  let line = 1;
  const n = src.length;
  const scan = (stopAtBrace) => {
    let depth = 0;
    while (i < n) {
      const c = src[i];
      if (c === '\n') { line++; i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
      if (c === '/' && src[i + 1] === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; } i += 2; continue; }
      if (c === "'" || c === '"') {
        const start = i; const l0 = line; i++;
        let v = '';
        while (i < n && src[i] !== c && src[i] !== '\n') { if (src[i] === '\\') { v += src[i + 1]; i += 2; } else v += src[i++]; }
        i++;
        out.push({ value: v, line: l0, expr: false, call: /\b[tT]\(\s*$/.test(src.slice(Math.max(0, start - 8), start)) });
        continue;
      }
      if (c === '`') {
        const start = i; const l0 = line; i++;
        let v = ''; let expr = false;
        while (i < n && src[i] !== '`') {
          if (src[i] === '\\') { v += src[i + 1]; i += 2; continue; }
          if (src[i] === '$' && src[i + 1] === '{') { expr = true; v += '${}'; i += 2; scan(true); continue; }
          if (src[i] === '\n') line++;
          v += src[i++];
        }
        i++;
        out.push({ value: v, line: l0, expr, call: /\b[tT]\(\s*$/.test(src.slice(Math.max(0, start - 8), start)) });
        continue;
      }
      if (stopAtBrace) {
        if (c === '{') depth++;
        else if (c === '}') { if (depth === 0) { i++; return; } depth--; }
      }
      i++;
    }
  };
  scan(false);
  return out;
}

async function loadDicts() {
  const have = new Map();   // anahtar -> alan
  const perArea = {};
  for (const a of AREAS) {
    const mod = await import(pathToFileURL(join(ROOT, 'js', 'i18n', `en_${a}.js`)).href);
    const d = mod[`EN_${a.toUpperCase()}`] || {};
    perArea[a] = d;
    for (const k of Object.keys(d)) have.set(k, a);
  }
  return { have, perArea };
}

/** Tum anahtarlar: Map<anahtar, { area, files:Set, wrapped:boolean }>; unwrapped: sarilmamis adaylar. */
export function collect() {
  const keys = new Map();
  const unwrapped = [];
  for (const f of walk(join(ROOT, 'js'))) {
    const rel = relative(ROOT, f).replace(/\\/g, '/');
    if (/^js\/(i18n\/|core\/i18n\.js)/.test(rel)) continue;
    if (SKIP_FILES.some((re) => re.test(rel))) continue;
    const isData = DATA_FILES.some((re) => re.test(rel));
    for (const s of lexStrings(readFileSync(f, 'utf8'))) {
      const v = s.value;
      if (isKeyish(v)) continue;
      if (s.call) {
        if (!v.trim() || !/[A-Z]/.test(v)) continue;
        add(keys, v, areaOf(rel), rel);
      } else if (isTextLike(v) && !s.expr && !IGNORE.has(v)) {
        if (isData) add(keys, v, areaOf(rel), rel);
        else unwrapped.push({ rel, line: s.line, v });
      } else if (isTextLike(v) && s.expr && !isData) {
        unwrapped.push({ rel, line: s.line, v });
      }
    }
  }
  for (const k of EXTRA_KEYS) add(keys, k, 'ui', 'js/scenes/LevelScene.js');
  return { keys, unwrapped: unwrapped.filter((u) => !(u.rel === 'js/scenes/LevelScene.js' && u.line > 2180) && !EXTRA_KEYS.includes(u.v)) };
}

function add(keys, v, area, rel) {
  let e = keys.get(v);
  if (!e) keys.set(v, (e = { area, files: new Set() }));
  e.files.add(rel);
}

async function main() {
  const args = process.argv.slice(2);
  const { keys, unwrapped } = collect();
  const { have, perArea } = await loadDicts();

  if (args.includes('--unwrapped')) {
    for (const u of unwrapped) console.log(`${u.rel}:${u.line}: ${u.v}`);
    console.log(`${unwrapped.length} sarilmamis aday`);
    return;
  }
  if (args.includes('--unused')) {
    let n = 0;
    for (const [k, a] of have) if (!keys.has(k)) { console.log(`[${a}] ${k}`); n++; }
    console.log(`${n} kullanilmayan sozluk anahtari`);
    return;
  }
  const only = args.find((a) => AREAS.includes(a));
  const rows = [...keys.entries()].map(([k, e]) => ({ k, ...e, done: have.has(k) }));
  if (args.includes('--stats')) {
    for (const a of AREAS) {
      const byFile = new Map();
      for (const r of rows.filter((x) => x.area === a)) {
        const f = [...r.files][0];
        const e = byFile.get(f) || { n: 0, miss: 0, chars: 0 };
        e.n++; e.chars += r.k.length; if (!r.done) e.miss++;
        byFile.set(f, e);
      }
      let tn = 0; let tm = 0; let tc = 0;
      console.log(`## ${a}`);
      for (const [f, e] of [...byFile].sort()) { console.log(`  ${f}: ${e.n} anahtar, ${e.miss} eksik, ${e.chars} karakter`); tn += e.n; tm += e.miss; tc += e.chars; }
      console.log(`  TOPLAM ${a}: ${tn} anahtar, ${tm} eksik, ${tc} karakter`);
    }
    return;
  }
  let total = 0;
  for (const a of only ? [only] : AREAS) {
    const miss = rows.filter((r) => r.area === a && !r.done);
    const all = rows.filter((r) => r.area === a);
    console.log(`## ${a} (en_${a}.js): ${all.length - miss.length}/${all.length} cevrildi, ${miss.length} eksik`);
    const byFile = new Map();
    for (const r of miss) {
      const f = [...r.files][0];
      if (!byFile.has(f)) byFile.set(f, []);
      byFile.get(f).push(r.k);
    }
    for (const [f, list] of [...byFile].sort()) {
      console.log(`# ${f} (${list.length})`);
      for (const k of list) console.log(`  ${JSON.stringify(k)}: '',`);
    }
    total += miss.length;
  }
  // Ingilizce metinde {yer} tutucularinin Turkce ile ayni oldugunu denetle
  for (const a of AREAS) {
    for (const [k, v] of Object.entries(perArea[a])) {
      const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join(',');
      if (ph(k) !== ph(v)) { console.log(`UYARI: yer tutucu uyumsuz [${a}] ${JSON.stringify(k)}`); total++; }
    }
  }
  console.log(total ? `${total} sorun / eksik` : 'Eksik ceviri yok');
  process.exitCode = total ? 1 : 0;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
