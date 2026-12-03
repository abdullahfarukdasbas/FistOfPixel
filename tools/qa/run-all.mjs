// Tüm testleri (test1..testN) sırayla çalıştırır ve her birinin son özet satırını yazar.
// Kullanım: node tools/qa/run-all.mjs "<ROOT>"   (yalnız tools/qa altındaki testN.mjs dosyaları; _backups taranmaz)
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
const root = process.argv[2] || join(here, '..', '..');
const tests = readdirSync(here)
  .filter((f) => /^test\d+\.mjs$/.test(f))
  .sort((a, b) => parseInt(a.slice(4), 10) - parseInt(b.slice(4), 10));

let bad = 0;
for (const t of tests) {
  const r = spawnSync(process.execPath, [join(here, t), root], { encoding: 'utf8', timeout: 600000 });
  const out = ((r.stdout || '') + (r.stderr || '')).trim().split(/\r?\n/);
  const fails = out.filter((l) => /FAIL|✗|Error/.test(l)).slice(0, 8);
  const last = out.slice(-1)[0] || '';
  const ok = r.status === 0;
  if (!ok) bad++;
  console.log(`${ok ? 'OK  ' : 'HATA'} ${t}: ${last}`);
  if (!ok) for (const f of fails) console.log('      ' + f);
}
console.log(bad ? `${bad} test dosyasi basarisiz` : 'TUM TESTLER GECTI');
process.exit(bad ? 1 : 0);
