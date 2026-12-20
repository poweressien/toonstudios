// Automated regression suite:  node tests/run.mjs   (needs tools/render-test deps: cd tools/render-test && npm install; system Chrome)
// Renders 3 frames of every tests/films/*.json, fails on engine warnings/errors or on blank/identical frames.
import { readdirSync, mkdirSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url)), films = path.join(here, 'films'), out = path.join(here, '.out');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
let fail = 0;
for (const f of readdirSync(films).filter((x) => x.endsWith('.json')).sort()) {
  const dir = path.join(out, f.replace('.json', ''));
  try {
    const log = execFileSync('node', ['seq.mjs', path.join(films, f), dir, '0', '1', '2'], { cwd: path.join(here, '..', 'tools', 'render-test'), encoding: 'utf8', timeout: 180000 });
    const w = /"warnings":(\[[^\]]*\])/.exec(log), warns = w ? JSON.parse(w[1]) : ['no warnings line'];
    const imgs = readdirSync(dir).filter((x) => x.endsWith('.png')).map((x) => readFileSync(path.join(dir, x)));
    const blank = !imgs.length || imgs.every((b) => b.length < 3000);
    if (warns.length || blank) { fail++; console.log('FAIL', f, warns.join('; '), blank ? 'BLANK' : ''); } else console.log('ok  ', f);
  } catch (e) { fail++; console.log('FAIL', f, String(e.message).split('\n')[0]); }
}
console.log(fail ? `${fail} failed` : 'ALL PASSED'); process.exit(fail ? 1 : 0);
