// build/tools/syntax-check.mjs
// `node --check` on every app script: app/js (recursive, skipping any vendor folder),
// app/dev (this folder only), and server.js (CommonJS, checked in place).
// Each app file is copied to a temp folder as f<N>.mjs so that ES module syntax parses.
// Usage: node build/tools/syntax-check.mjs    (exit 1 when any file fails, else 0)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');

function listJs(dir, recursive, out) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === 'vendor') continue;
      if (recursive) listJs(full, recursive, out);
      continue;
    }
    if (ent.isFile() && ent.name.endsWith('.js')) out.push(full);
  }
  return out;
}

function report(file, stderr) {
  console.log(`FAIL ${path.relative(root, file)}`);
  for (const line of String(stderr || '').split(/\r?\n/).slice(0, 6)) console.log(line);
}

const appFiles = [
  ...listJs(path.join(root, 'app', 'js'), true, []),
  ...listJs(path.join(root, 'app', 'dev'), false, []),
].sort();

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nb3-syntax-'));
let checked = 0;
let failures = 0;
try {
  for (const file of appFiles) {
    checked++;
    const copy = path.join(tmp, `f${checked}.mjs`);
    fs.copyFileSync(file, copy);
    const r = spawnSync(process.execPath, ['--check', copy], { windowsHide: true, encoding: 'utf8' });
    if (r.status !== 0) {
      failures++;
      report(file, r.stderr);
    }
  }
  checked++;
  const server = path.join(root, 'server.js');
  const rs = spawnSync(process.execPath, ['--check', server], { windowsHide: true, encoding: 'utf8' });
  if (rs.status !== 0) {
    failures++;
    report(server, rs.stderr);
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`files checked: ${checked}, failures: ${failures}`);
process.exitCode = failures > 0 ? 1 : 0;
