// S1-assert.mjs — runs the stage harness self-tests in headless Chrome and prints every result, then
// loads every screenshot state and reports console errors and the ready marker.
//   node build/checks/S1-assert.mjs            self-tests plus every screenshot state
//   node build/checks/S1-assert.mjs --tests    self-tests only
// Exit code = number of failures.
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SHOTS, url } from './S1-urls.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const shot = resolve(join(here, '..', 'tools', 'shot.mjs'));
const testsOnly = process.argv.includes('--tests');

const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

function dom(address, budget = 12000) {
  const r = spawnSync(process.execPath, [shot, 'dom', address, String(budget)], { windowsHide: true, encoding: 'utf8', timeout: 180000, maxBuffer: 128 * 1024 * 1024 });
  const html = r.stdout || '';
  const m = /<body\b((?:[^>"']|"[^"]*"|'[^']*')*)>/.exec(html);
  const attrs = {};
  if (m) for (const a of m[1].matchAll(/([\w-]+)="([^"]*)"/g)) attrs[a[1]] = decode(a[2]);
  return { attrs, html, err: r.stderr || '' };
}

let failures = 0;

const t = dom(url('selftest=1'), 30000);
const results = t.attrs['data-selftest'] ? JSON.parse(t.attrs['data-selftest']) : null;
console.log('SELFTEST page: ready=' + t.attrs['data-ready'] + ' error=' + JSON.stringify(t.attrs['data-error'] || ''));
if (!results) {
  console.log('NO SELFTEST RESULTS');
  failures++;
} else {
  for (const r of results) {
    console.log((r.pass ? 'PASS ' : 'FAIL ') + r.name);
    console.log('     got:  ' + (typeof r.got === 'string' ? r.got : JSON.stringify(r.got)));
    console.log('     want: ' + (typeof r.want === 'string' ? r.want : JSON.stringify(r.want)));
    if (!r.pass) failures++;
  }
  console.log('SELFTEST SUMMARY: ' + results.filter((r) => r.pass).length + '/' + results.length + ' pass');
}
if (t.attrs['data-error']) failures++;

if (!testsOnly) {
  console.log('');
  for (const s of SHOTS) {
    const d = dom(url(s.query), 8000);
    const dbg = d.attrs['data-debug'] ? JSON.parse(d.attrs['data-debug']) : null;
    const ok = d.attrs['data-ready'] === '1' && !d.attrs['data-error'] && dbg && dbg.ready;
    if (!ok) failures++;
    console.log((ok ? 'OK   ' : 'FAIL ') + s.name + ' ready=' + d.attrs['data-ready'] + ' error=' + JSON.stringify(d.attrs['data-error'] || '')
      + (dbg ? ' n=' + dbg.n + ' stretch=' + dbg.stretch + ' rot=' + JSON.stringify(dbg.rot) + ' fitD=' + dbg.fitD.toFixed(4) + ' gizmo=' + JSON.stringify(dbg.gizmo) : ''));
  }
}
console.log('\nFAILURES: ' + failures);
process.exit(failures);
