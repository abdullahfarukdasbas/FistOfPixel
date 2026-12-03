import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
const root = process.argv[2];
const files = [];
(function walk(d) { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p); } })(join(root, 'js'));
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const re = /import\s*\{([^}]+)\}\s*from/g;
  let m;
  while ((m = re.exec(src))) {
    for (let name of m[1].split(',')) {
      name = name.trim().split(/\s+as\s+/).pop().trim();
      if (!name) continue;
      const count = (src.match(new RegExp(`\\b${name}\\b`, 'g')) || []).length;
      if (count < 2) console.log(f.replace(root, ''), 'unused import:', name);
    }
  }
  // unused top-level consts
  const cre = /^const\s+([A-Z_][A-Z0-9_]*)\s*=/gm;
  while ((m = cre.exec(src))) {
    const count = (src.match(new RegExp(`\\b${m[1]}\\b`, 'g')) || []).length;
    if (count < 2) console.log(f.replace(root, ''), 'unused const:', m[1]);
  }
}
