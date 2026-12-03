// FIST OF PIXEL — tek dosya derleyici (harici bağımlılık yok, yalnızca Node.js).
//
// Neden: index.html çift tıklanıp file:// ile açılınca tarayıcılar ES modüllerini
// (type="module") güvenlik nedeniyle engeller. Bu betik js/main.js'ten başlayarak tüm
// modülleri bağımlılık sırasına dizer ve her birini kendi fonksiyon kapsamında tek bir
// klasik script'e (js/bundle.js) yazar. index.html file:// altında bu dosyayı yükler;
// sunucu (http://) üzerinden açıldığında doğrudan modüller kullanılır.
//
// Kullanım (proje kökünde):  node tools/build-bundle.mjs
// js/ altındaki herhangi bir dosya değişince yeniden çalıştırılmalıdır.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENTRY = join(ROOT, 'js', 'main.js');
const OUT = join(ROOT, 'js', 'bundle.js');

const IMPORT_RE = /^import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?\s*$/gm;
const EXPORT_RE = /^export\s+(class|const|let|function)\s+([A-Za-z_$][\w$]*)/gm;

const modules = new Map(); // abs path → { id, deps, code }
const order = [];
const visiting = new Set();

const idOf = (abs) => relative(ROOT, abs).split('\\').join('/');

// Döngüsel importlar (ör. Level.js ↔ levels/*.js) yalnızca fonksiyon içinde kullanıldığı için
// "geç bağlama" ile çözülür: bağımlı modülde `let` olarak bildirilir, hedef modül çalışıp
// bittiği anda değerleri atanır (ES modüllerindeki canlı bağlamanın karşılığı).
function load(abs) {
  if (modules.has(abs)) return 'done';
  if (visiting.has(abs)) return 'cycle';
  visiting.add(abs);
  const src = readFileSync(abs, 'utf8');
  const imports = [];
  let m;
  const found = [];
  IMPORT_RE.lastIndex = 0;
  while ((m = IMPORT_RE.exec(src))) found.push([m[1], m[2]]);
  for (const [list, spec] of found) {
    const dep = resolve(dirname(abs), spec);
    const names = list.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
      const [orig, alias] = s.split(/\s+as\s+/);
      return alias ? `${orig.trim()}: ${alias.trim()}` : orig.trim();
    });
    const state = load(dep);
    imports.push({ dep, names, late: state === 'cycle' });
  }
  if (/^\s*(import|export)\b/m.test(src.replace(IMPORT_RE, '').replace(EXPORT_RE, '$1 $2'))) {
    throw new Error(`${idOf(abs)}: desteklenmeyen import/export biçimi`);
  }
  const exportsList = [];
  EXPORT_RE.lastIndex = 0;
  while ((m = EXPORT_RE.exec(src))) exportsList.push(m[2]);
  let body = src.replace(IMPORT_RE, '').replace(EXPORT_RE, '$1 $2');
  const head = imports.map((i) => {
    const key = JSON.stringify(idOf(i.dep));
    if (!i.late) return `  const { ${i.names.join(', ')} } = __M[${key}];`;
    const locals = i.names.map((n) => n.split(':').pop().trim());
    return `  let ${locals.join(', ')};\n  (__late[${key}] = __late[${key}] || []).push(() => { ({ ${i.names.join(', ')} } = __M[${key}]); });`;
  }).join('\n');
  const id = JSON.stringify(idOf(abs));
  const code = `// ---- ${idOf(abs)} ----\n__M[${id}] = (function () {\n${head}\n${body}\nreturn { ${exportsList.join(', ')} };\n})();\nif (__late[${id}]) for (const f of __late[${id}]) f();\n`;
  visiting.delete(abs);
  modules.set(abs, { code });
  order.push(abs);
  return 'done';
}

load(ENTRY);
const out = [
  '// OTOMATİK ÜRETİLDİ — elle düzenlemeyin. Kaynak: js/**/*.js · Komut: node tools/build-bundle.mjs',
  '// file:// ile açılışta kullanılan tek dosya sürümü (ES modülleri file:// altında engellenir).',
  '(function () {',
  "'use strict';",
  'const __M = {};',
  'const __late = {};',
  ...order.map((abs) => modules.get(abs).code),
  '})();',
  '',
].join('\n');
writeFileSync(OUT, out, 'utf8');
process.stdout.write(`js/bundle.js yazıldı: ${order.length} modül, ${(out.length / 1024).toFixed(1)} KB\n`);
