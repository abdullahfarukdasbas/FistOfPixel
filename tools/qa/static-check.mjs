// Statik QA: js/ altındaki her .js için `node --check`, import yolları + adları, console.log taraması.
// _backups taranmaz (yalnız ROOT/js). Kullanım: node tools/qa/static-check.mjs "<ROOT>"
import { readdirSync, readFileSync, statSync, existsSync, copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const root = process.argv[2];
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } })(join(root, 'js'));

const tmp = mkdtempSync(join(tmpdir(), 'fopchk-'));
let bad = 0;
const exportsOf = new Map();
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const names = new Set();
  for (const m of src.matchAll(/^export\s+(?:class|const|let|function)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  exportsOf.set(resolve(f), names);
}
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  // sözdizimi: modül olarak kontrol (.mjs kopyası)
  if (!f.endsWith('bundle.js')) {
    const t = join(tmp, 'x.mjs');
    copyFileSync(f, t);
    const r = spawnSync(process.execPath, ['--check', t], { encoding: 'utf8' });
    if (r.status !== 0) { bad++; console.log('SOZDIZIMI', f.replace(root, ''), (r.stderr || '').split('\n').slice(0, 4).join(' | ')); }
  }
  for (const m of src.matchAll(/^import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/gm)) {
    const target = resolve(dirname(f), m[2]);
    if (!existsSync(target)) { bad++; console.log('YOL YOK', f.replace(root, ''), m[2]); continue; }
    const ex = exportsOf.get(target) || new Set();
    for (let n of m[1].split(',')) {
      n = n.trim().split(/\s+as\s+/)[0].trim();
      if (n && !ex.has(n)) { bad++; console.log('AD YOK', f.replace(root, ''), n, 'in', m[2]); }
    }
  }
  if (!f.endsWith('bundle.js')) {
    src.split(/\r?\n/).forEach((l, i) => { if (/console\.(log|debug)\(/.test(l) && !/^\s*\/\//.test(l)) console.log('LOG', f.replace(root, '') + ':' + (i + 1), l.trim().slice(0, 90)); });
  }
}
rmSync(tmp, { recursive: true, force: true });
console.log(bad ? `${bad} sorun` : `STATIK KONTROL TEMIZ (${files.length} dosya)`);
process.exit(bad ? 1 : 0);
