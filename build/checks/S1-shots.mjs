// S1-shots.mjs — the static screenshots of ENGINE.md §14 (1440x900) into build/checks/S1-<name>.png.
//   node build/checks/S1-shots.mjs [name ...]     (no names = all)
import { spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHOTS, url } from './S1-urls.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const shot = resolve(join(here, '..', 'tools', 'shot.mjs'));
const want = process.argv.slice(2);

let bad = 0;
for (const s of SHOTS) {
  if (want.length && !want.includes(s.name)) continue;
  const out = join(here, 'S1-' + s.name + '.png');
  const r = spawnSync(process.execPath, [shot, 'png', url(s.query), out, '1440', '900', '8000'], { windowsHide: true, encoding: 'utf8', timeout: 180000 });
  const ok = existsSync(out) && statSync(out).size > 5000;
  if (!ok) bad++;
  console.log((ok ? 'SHOT ' : 'FAIL ') + s.name + ' ' + (r.stdout || '').trim().split('\n').pop() + (ok ? ' ' + statSync(out).size + ' bytes' : ''));
}
process.exit(bad);
