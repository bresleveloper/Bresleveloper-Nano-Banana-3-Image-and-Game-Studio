// V02-site.mjs: folders, addresses, old links, the moved Image Studio and the two local servers
// (docs/v0.2/ACCEPTANCE.md, groups SITE, IMG and SRV).
//
//   node build/checks/V02-site.mjs                (take the team's browser lock first)
//   node build/checks/V02-site.mjs --no-browser   (the browser points are then NOT RUN)
//
// Writes nothing into the checkout: server.js, H1 and the publish script run on copies in the system's temporary folder.
// The publish script runs against a local bare repository, so nothing leaves this machine. No paid call: server.js gets
// no key, an unreachable upstream and a temporary call log. Exit code: FAIL 1, NOT RUN 2, else 0.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {
  ROOT, fromRoot, has, read, git, walk, sleep, suite, serveSite, openPage, stageSite, press,
} from './v02-lib.mjs';

const V01 = '027d1f9'; // the commit of V0.1 (PLAN 5.1)
const NBS = 'nano-banana-studio';
const IS = `${NBS}/image-studio`;
const GS = `${NBS}/game-studio`;
const S1 = `${GS}/samples/sample-01`;
const PAGES = [`${NBS}/index.html`, `${IS}/index.html`, `${GS}/index.html`];
const CARD = `${GS}/art/card-sample-01.webp`; // taken when the game is finished (PLAN decision 8); ART 10 reports it
const KEY = 'sk-or-v1-' + 'check'.repeat(5) + '-V02site-0042'; // a made-up key: 20 to 300 printable characters
const MASK = KEY.slice(0, 9) + '…' + KEY.slice(-4);
const NO_BROWSER = process.argv.includes('--no-browser');

const s = suite('V02-site', {
  ids: {
    'SITE 1': 'nano-banana-studio/ holds the chooser and both studios; app/ holds only index.html and tutorial.html',
    'SITE 2': 'the root index.html leads to nano-banana-studio/',
    'SITE 3': 'old app/ links land in the image studio with query and hash unchanged; Back does not trap',
    'SITE 4': 'everything works under the sub-path /repo/; no request goes outside it',
    'SITE 5': 'from the chooser one click reaches each studio, and each boots without a console error',
    'SITE 6': 'the publish script publishes index.html, app/, nano-banana-studio/ only and refuses without the three pages; the staged copy is the same',
    'SITE 8': 'no build step and no new library: the new pages load only repository files; vendor/ and fonts/ as in V0.1',
    'SITE 9': 'syntax-check covers the image studio, chooser, game studio, sample and server.js, with 0 failures',
    'IMG 1': "every file of V0.1's app/ is in image-studio/ byte for byte, except samples.js (one entry less) and the two lighthouse-flat pictures",
    'IMG 2': 'the image studio boots, shows the Paper theatre on a first visit, body data-ready 1',
    'IMG 3': 'the Samples dialog: six cards in order, opening with 13, 4, 11, 11, 11 and 1 layers',
    'IMG 4': 'work and key saved in V0.1 are still there; database and storage keys keep their names',
    'IMG 5': 'the existing checks, paths renewed, give the V0.1 results',
    'SRV 1': 'server.js: / is still the image studio, /nano-banana-studio/ the chooser, both studios below it',
    'SRV 2': 'a folder address without its slash answers 301, query kept',
    'SRV 3': 'tries to leave the folder answer 404 and never a file outside nano-banana-studio/',
    'SRV 4': '/api/* behaves as before (the old server check H1 passes)',
    'SRV 5': 'static.mjs serves the image studio at /, and with nano-banana-studio the chooser at /',
    'SRV 6': "the server prints the chooser's address and the Windows starter opens it",
  },
});

const temps = [];
const temp = (prefix) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); temps.push(d); return d; };
const children = new Set();
const sameBytes = (a, file) => has(file) && Buffer.compare(a, fs.readFileSync(fromRoot(file))) === 0;
const copyInto = (rel, dir) => {
  if (!has(rel)) return false;
  const to = path.join(dir, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(fromRoot(rel), to, { recursive: true });
  return true;
};

// --------------------------------------------------------------------------------------------- files (no browser)

function site1() {
  for (const p of PAGES) s.ok('SITE 1', `${p} exists`, has(p), 'missing: ' + p);
  const app = walk(fromRoot('app'));
  s.ok('SITE 1', 'app/ holds index.html and tutorial.html only', JSON.stringify(app) === '["index.html","tutorial.html"]',
    app.length > 6 ? [...app.slice(0, 6), `... ${app.length} files`] : app);
}

function site6() {
  const repo = temp('nb3-pub-');
  const origin = temp('nb3-origin-');
  for (const p of ['index.html', 'app', NBS]) copyInto(p, repo);
  const missingPages = PAGES.filter((p) => !has(p));
  for (const p of missingPages) { fs.mkdirSync(path.dirname(path.join(repo, p)), { recursive: true }); fs.writeFileSync(path.join(repo, p), '<!doctype html>placeholder'); }
  s.ok('SITE 6', 'the three pages exist to be published', !missingPages.length, { missing: missingPages });
  copyInto('build/tools/publish-ghpages.sh', repo);
  copyInto('.gitignore', repo);
  const decoys = ['server.js', 'start-studio.bat', 'README.md', 'docs/decoy.md', 'build/checks/decoy.mjs', 'logs/calls.jsonl',
    '.env', 'app/.env', `${NBS}/.env`, `${NBS}/image-studio/.env.local`, `${NBS}/keys.env/inner.txt`];
  for (const d of decoys) {
    fs.mkdirSync(path.dirname(path.join(repo, d)), { recursive: true });
    if (!fs.existsSync(path.join(repo, d))) fs.writeFileSync(path.join(repo, d), 'decoy');
  }
  const who = 'v02-check';
  const env = { ...process.env, GIT_AUTHOR_NAME: who, GIT_AUTHOR_EMAIL: [who, 'example.invalid'].join('@'), GIT_COMMITTER_NAME: who, GIT_COMMITTER_EMAIL: [who, 'example.invalid'].join('@') };
  const g = (...a) => execFileSync('git', a, { cwd: repo, env, stdio: 'pipe' });
  g('init', '-q');
  g('add', '-A', '-f'); // the decoy .env files are tracked on purpose: the script's own filter must leave them out
  g('commit', '-qm', 'v02');
  execFileSync('git', ['init', '-q', '--bare', origin], { stdio: 'pipe' });
  g('remote', 'add', 'origin', origin);
  const run = () => spawnSync('bash', ['build/tools/publish-ghpages.sh', '--dry-run', '--working-tree'], { cwd: repo, env, encoding: 'utf8', timeout: 120000 });
  const envish = (f) => { const x = `/${f.toLowerCase()}/`; return x.includes('/.env') || x.includes('.env/'); };
  const junk = (f) => /(^|\/)(thumbs\.db|desktop\.ini|\.ds_store)$/i.test(f);
  const expected = ['index.html', ...['app', NBS].flatMap((p) => walk(path.join(repo, p)).map((f) => `${p}/${f}`))]
    .filter((f) => !envish(f) && !junk(f));
  expected.push('.nojekyll');
  expected.sort();
  const r = run();
  const listed = String(r.stdout || '').split('\n').filter((l) => l.startsWith('A\t')).map((l) => l.slice(2)).sort();
  s.ok('SITE 6', 'the dry run ends without an error', r.status === 0, String(r.stderr || r.stdout).slice(-300));
  const extra = listed.filter((f) => !expected.includes(f));
  const lacking = expected.filter((f) => !listed.includes(f));
  s.ok('SITE 6', 'it publishes exactly index.html, app/, nano-banana-studio/ and .nojekyll: no .env, no server file',
    r.status === 0 && !extra.length && !lacking.length, { extra: extra.slice(0, 6), extraCount: extra.length, lacking: lacking.slice(0, 6), lackingCount: lacking.length });
  for (const page of PAGES) {
    const file = path.join(repo, page);
    if (!fs.existsSync(file)) { s.ok('SITE 6', `refuses a build without ${page}`, false, 'the page is missing in the copy'); continue; }
    fs.renameSync(file, path.join(repo, 'v02-off')); // outside the published paths
    const no = run();
    fs.renameSync(path.join(repo, 'v02-off'), file);
    s.ok('SITE 6', `refuses a build without ${page}`, no.status !== 0, { exit: no.status, out: String(no.stderr || no.stdout).slice(-200) });
  }
  const stage = stageSite(path.join(temp('nb3-stage-'), 'site'));
  const staged = walk(stage);
  const want = expected.filter((f) => f !== '.nojekyll' && !missingPages.includes(f));
  const onlyStaged = staged.filter((f) => !want.includes(f));
  const onlyPublished = want.filter((f) => !staged.includes(f));
  s.ok('SITE 6', 'the staged test copy holds exactly the published paths', !onlyStaged.length && !onlyPublished.length,
    { onlyStaged: onlyStaged.slice(0, 6), onlyPublished: onlyPublished.slice(0, 6) });
  s.ok('SITE 6', 'the staged copy holds no .env and no server file', !staged.some((f) => envish(f) || /(^|\/)server\.js$/.test(f)),
    staged.filter((f) => envish(f) || /server\.js$/.test(f)));
}

function img1() {
  let tree;
  try {
    tree = git(['ls-tree', '-r', '-z', V01, '--', 'app']).split('\0').filter(Boolean)
      .map((l) => { const [meta, p] = l.split('\t'); return { hash: meta.split(' ')[2], path: p }; });
  } catch (e) {
    s.notRun('IMG 1', 'compare with V0.1', `commit ${V01} cannot be read: ${String(e.message).split('\n')[0]}`);
    return;
  }
  const removed = ['app/samples/lighthouse-flat.jpg', 'app/samples/thumbs/lighthouse-flat.webp'];
  const special = 'app/js/io/samples.js';
  const rest = tree.filter((t) => !removed.includes(t.path) && t.path !== special).map((t) => ({ ...t, to: IS + t.path.slice(3) }));
  const present = rest.filter((t) => has(t.to));
  const lacking = rest.filter((t) => !has(t.to)).map((t) => t.to);
  const hashes = present.length
    ? git(['hash-object', '--no-filters', '--stdin-paths'], { input: present.map((t) => t.to).join('\n') + '\n' }).split('\n')
    : [];
  const differ = present.filter((t, i) => hashes[i] !== t.hash).map((t) => t.to);
  s.ok('IMG 1', `all ${rest.length} other files of V0.1's app/ are there`, !lacking.length, { lacking: lacking.slice(0, 6), count: lacking.length });
  s.ok('IMG 1', 'their bytes are those of V0.1', present.length > 0 && !differ.length, { differ: differ.slice(0, 8), count: differ.length });
  if (has(`${IS}/js/io/samples.js`)) {
    const before = git(['show', `${V01}:${special}`]);
    const want = before.split('\n').filter((l) => !l.includes("id: 'lighthouse-flat'")).join('\n');
    const now = read(`${IS}/js/io/samples.js`);
    const a = want.split('\n');
    const b = now.split('\n');
    const k = a.findIndex((l, i) => l !== b[i]);
    s.ok('IMG 1', 'samples.js is V0.1\'s minus the lighthouse-flat entry', now === want, { line: k + 1, want: a[k], got: b[k] });
  } else s.ok('IMG 1', 'samples.js is V0.1\'s minus the lighthouse-flat entry', false, 'missing: ' + IS + '/js/io/samples.js');
  for (const p of removed) {
    const to = IS + p.slice(3);
    s.ok('IMG 1', `${to} is gone`, has(IS) && !has(to), has(IS) ? 'still there' : 'missing: ' + IS);
  }
  const known = new Set(tree.map((t) => t.path.slice(4)));
  const extras = walk(fromRoot(IS)).filter((f) => !known.has(f));
  if (extras.length) s.note(`IMG 1: files in image-studio/ that V0.1 did not have: ${extras.slice(0, 8).join(', ')}`);
}

function site8files() {
  if (!has(IS)) { s.ok('SITE 8', 'vendor/ and fonts/ in image-studio/ are those of V0.1', false, 'missing: ' + IS); return; }
  try {
    const tree = git(['ls-tree', '-r', '-z', V01, '--', 'app/vendor', 'app/fonts']).split('\0').filter(Boolean)
      .map((l) => { const [meta, p] = l.split('\t'); return { hash: meta.split(' ')[2], to: IS + p.slice(3) }; });
    const lacking = tree.filter((t) => !has(t.to)).map((t) => t.to);
    const present = tree.filter((t) => has(t.to));
    const hashes = git(['hash-object', '--no-filters', '--stdin-paths'], { input: present.map((t) => t.to).join('\n') + '\n' }).split('\n');
    const differ = present.filter((t, i) => hashes[i] !== t.hash).map((t) => t.to);
    const known = new Set(tree.map((t) => t.to));
    const extra = ['vendor', 'fonts'].flatMap((d) => walk(fromRoot(IS, d)).map((f) => `${IS}/${d}/${f}`)).filter((f) => !known.has(f));
    s.ok('SITE 8', 'vendor/ and fonts/ in image-studio/ are those of V0.1, byte for byte', !lacking.length && !differ.length && !extra.length,
      { lacking, differ, extra });
  } catch (e) {
    s.notRun('SITE 8', 'vendor/ and fonts/ as in V0.1', `commit ${V01} cannot be read`);
  }
  const files = walk(fromRoot(NBS));
  const libs = files.filter((f) => /(^|\/)(node_modules|vendor)\//.test(f) && !f.startsWith('image-studio/vendor/'));
  const build = files.filter((f) => /(^|\/)(vite|webpack|rollup|esbuild|babel)\.?[\w.]*\.(js|cjs|mjs|json)$|(^|\/)tsconfig[\w.]*\.json$|\.(ts|tsx|jsx|scss|sass|less)$/.test(f));
  const deps = files.filter((f) => /(^|\/)package\.json$/.test(f)).filter((f) => {
    try { const j = JSON.parse(read(`${NBS}/${f}`)); return j.dependencies || j.devDependencies || j.scripts; } catch { return true; }
  });
  s.ok('SITE 8', 'no other library folder, no build file, no package dependency under nano-banana-studio/',
    !libs.length && !build.length && !deps.length, { libs: libs.slice(0, 5), build: build.slice(0, 5), deps });
  const fresh = [`${NBS}/index.html`, `${GS}/index.html`, `${S1}/index.html`];
  const lacking = fresh.filter((p) => !has(p));
  s.ok('SITE 8', 'the new pages exist (chooser, game studio, sample)', !lacking.length, { missing: lacking });
  const loads = [
    /<(script|img|iframe|source|audio|video|embed|object|link)\b[^>]*?\b(src|href|data)\s*=\s*["']?\s*(https?:)?\/\//i,
    /url\(\s*["']?\s*(https?:)?\/\//i, /@import\s+(url\()?\s*["']?\s*(https?:)?\/\//i,
    /\bimport\s*(\(\s*|[\w*{}$\s,]*\bfrom\s*)?["'`]\s*(https?:)?\/\//, /\b(fetch|new\s+Worker|new\s+Image\b.*\.src\s*=)\s*\(?\s*["'`]\s*(https?:)?\/\//,
    /"[^"\n]+"\s*:\s*"https?:\/\//, // an import map entry
  ];
  const outside = [];
  for (const f of files.filter((x) => !x.startsWith('image-studio/') && /\.(html|css|js|mjs|json)$/.test(x) && !/art\/manifest\.json$/.test(x))) {
    read(`${NBS}/${f}`).split('\n').forEach((line, i) => {
      if (loads.some((re) => re.test(line))) outside.push(`${NBS}/${f}:${i + 1} ${line.trim().slice(0, 100)}`);
    });
  }
  s.ok('SITE 8', 'no file of the new pages loads anything from another address', !lacking.length && !outside.length, lacking.length ? 'pages missing' : outside.slice(0, 6));
}

function site9() {
  const real = spawnSync(process.execPath, ['build/tools/syntax-check.mjs'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  s.ok('SITE 9', 'syntax-check ends with 0 failures on the checkout', real.status === 0 && /failures: 0\b/.test(real.stdout),
    { exit: real.status, out: String(real.stdout).split('\n').filter((l) => /FAIL|failures/.test(l)).slice(0, 6) });
  const dir = temp('nb3-syn-');
  copyInto('build/tools/syntax-check.mjs', dir);
  copyInto('server.js', dir);
  copyInto(NBS, dir);
  const areas = [['image studio', `${IS}/js`, 'zz-v02-image.js'], ['chooser', `${NBS}/js`, 'zz-v02-chooser.js'],
    ['game studio', `${GS}/js`, 'zz-v02-studio.js'], ['sample', `${S1}/js`, 'zz-v02-sample.js']];
  for (const [name, rel, file] of areas) {
    if (has(rel)) fs.writeFileSync(path.join(dir, rel, file), 'export const = ;\n');
    else s.ok('SITE 9', `covers the ${name} (${rel}/)`, false, 'missing: ' + rel);
  }
  if (has('server.js')) fs.appendFileSync(path.join(dir, 'server.js'), '\nfunction (\n');
  const planted = spawnSync(process.execPath, ['build/tools/syntax-check.mjs'], { cwd: dir, encoding: 'utf8', timeout: 120000 });
  const out = String(planted.stdout);
  for (const [name, rel, file] of areas) {
    if (has(rel)) s.ok('SITE 9', `covers the ${name}: a broken file in ${rel}/ is reported`, out.includes(file), out.split('\n').filter((l) => l.startsWith('FAIL')));
  }
  s.ok('SITE 9', 'covers server.js: broken server.js is reported', /FAIL\s+\S*server\.js/.test(out) && planted.status !== 0,
    out.split('\n').filter((l) => l.startsWith('FAIL') || l.startsWith('files')));
}

// --------------------------------------------------------------------------------------------- the two servers

const freePort = () => new Promise((resolve) => { const t = net.createServer(); t.listen(0, '127.0.0.1', () => { const { port } = t.address(); t.close(() => resolve(port)); }); });
const portFree = (port) => new Promise((resolve) => { const t = net.createServer(); t.once('error', () => resolve(false)); t.listen(port, '127.0.0.1', () => t.close(() => resolve(true))); });

/** A raw GET: the path is sent exactly as written, redirects are not followed. */
function raw(port, p) {
  return new Promise((resolve) => {
    const req = http.request({ host: '127.0.0.1', port, path: p, method: 'GET', timeout: 15000 }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => resolve({ status: 0, headers: {}, body: Buffer.from(String(e.message)) }));
    req.end();
  });
}

function start(args, { cwd, env, marker }) {
  return new Promise((resolve) => {
    const c = spawn(process.execPath, args, { cwd, env, windowsHide: true });
    children.add(c);
    let out = '';
    const done = (ok) => { clearTimeout(timer); resolve({ child: c, out, ok }); };
    const timer = setTimeout(() => done(false), 20000);
    const take = (d) => { out += d; if (out.includes(marker)) done(true); };
    c.stdout.on('data', take);
    c.stderr.on('data', take);
    c.on('exit', () => done(false));
  });
}
const stop = (c) => new Promise((resolve) => {
  if (!c || c.exitCode !== null || c.signalCode !== null) return resolve();
  c.once('exit', () => resolve());
  c.kill();
  setTimeout(resolve, 5000).unref();
});

const cleanEnv = (more) => {
  const env = { ...process.env, ...more };
  for (const k of Object.keys(env)) if (/OPENROUTER_API_KEY|GEMINI|GOOGLE_API/.test(k)) delete env[k];
  return env;
};

const fileAt = (p) => (p.endsWith('/') ? p + 'index.html' : p);

async function servers() {
  const dir = temp('nb3-srv-');
  for (const p of ['server.js', 'app', NBS]) copyInto(p, dir);
  fs.writeFileSync(path.join(dir, 'package.json'), '{}'); // keeps a parent folder's "type": "module" away from server.js
  const secret = 'V02-SECRET-OUTSIDE-THE-STUDIO';
  fs.writeFileSync(path.join(dir, 'outside-v02.txt'), secret);
  const port = await freePort();
  const srv = await start(['server.js'], {
    cwd: dir, marker: 'NB3 Studio on',
    env: cleanEnv({ NB3_PORT: String(port), NB3_LOG_FILE: path.join(dir, 'calls.jsonl'), NB3_OPENROUTER_BASE: 'http://127.0.0.1:9' }),
  });
  if (!srv.ok) {
    for (const id of ['SRV 1', 'SRV 2', 'SRV 3', 'SRV 6']) s.ok(id, 'server.js starts', false, srv.out.slice(-300));
  } else {
    // SRV 1
    for (const [url, file] of [['/', `${IS}/index.html`], ['/js/main.js', `${IS}/js/main.js`], ['/nano-banana-studio/', `${NBS}/index.html`],
      ['/nano-banana-studio/image-studio/', `${IS}/index.html`], ['/nano-banana-studio/game-studio/', `${GS}/index.html`],
      ['/nano-banana-studio/game-studio/samples/sample-01/', `${S1}/index.html`], ['/nano-banana-studio/game-studio/js/main.js', `${GS}/js/main.js`]]) {
      const r = await raw(port, url);
      const type = String(r.headers['content-type'] || '');
      const typeOk = fileAt(url).endsWith('.js') ? type.startsWith('text/javascript') : type.startsWith('text/html');
      s.ok('SRV 1', `${url} answers ${file}`, r.status === 200 && typeOk && sameBytes(r.body, file),
        has(file) ? { status: r.status, type, sameBytes: sameBytes(r.body, file) } : 'missing: ' + file);
    }
    // SRV 2
    for (const url of ['/nano-banana-studio?x=1', '/nano-banana-studio/image-studio?x=1&y=2', '/nano-banana-studio/game-studio?x=1',
      '/nano-banana-studio/game-studio/samples/sample-01?level=3']) {
      const [p, q] = url.split('?');
      const r = await raw(port, url);
      let to = null;
      try { to = new URL(String(r.headers.location || ''), `http://127.0.0.1:${port}${url}`); } catch { /* none */ }
      s.ok('SRV 2', `${url} -> 301 to ${p}/?${q}`, r.status === 301 && Boolean(to) && to.pathname === p + '/' && to.search === '?' + q,
        has(p.slice(1)) ? { status: r.status, location: r.headers.location } : 'missing: ' + p.slice(1));
    }
    // SRV 3
    const absolute = path.join(dir, 'outside-v02.txt');
    const tries = [
      '/nano-banana-studio/../outside-v02.txt', '/nano-banana-studio/%2e%2e/outside-v02.txt', '/nano-banana-studio/%2E%2E/outside-v02.txt',
      '/nano-banana-studio/..%5coutside-v02.txt', '/nano-banana-studio/..%2foutside-v02.txt', '/nano-banana-studio/%2e%2e%2foutside-v02.txt',
      '/nano-banana-studio/image-studio/../../outside-v02.txt', '/nano-banana-studio/image-studio/..%2f..%2foutside-v02.txt',
      '/nano-banana-studio//../outside-v02.txt', '/nano-banana-studio/../server.js', '/nano-banana-studio/..%2fserver.js',
      '/nano-banana-studio/..%2fapp%2findex.html', '/nano-banana-studio/' + absolute, '/nano-banana-studio/%2F' + absolute.slice(1),
      '//' + absolute.slice(1), '/nano-banana-studio/%00', '/nano-banana-studio/..%5c..%5cserver.js',
    ];
    const bad = [];
    const outsideBodies = ['server.js', 'app/index.html'].filter(has).map((f) => fs.readFileSync(fromRoot(f)));
    for (const url of tries) {
      const r = await raw(port, url);
      const leak = r.body.includes(secret) || r.body.includes('IMAGE_MODEL') || outsideBodies.some((b) => Buffer.compare(b, r.body) === 0);
      if (r.status !== 404 || leak) bad.push({ url: url.replace(dir, '<dir>'), status: r.status, leak });
    }
    s.ok('SRV 3', `${tries.length} tries answer 404 and nothing outside`, has(NBS) && !bad.length, has(NBS) ? bad.slice(0, 6) : 'missing: ' + NBS);
    const still = await raw(port, '/');
    s.ok('SRV 3', 'the server still answers afterwards', still.status === 200, still.status);
    // SRV 6
    const line = `http://localhost:${port}/nano-banana-studio/`;
    s.ok('SRV 6', "the start line holds the chooser's address", srv.out.includes(line), srv.out.trim().slice(0, 200));
  }
  await stop(srv.child);
  const bat = has('start-studio.bat') ? read('start-studio.bat') : '';
  s.ok('SRV 6', 'start-studio.bat opens http://localhost:4577/nano-banana-studio/', bat.includes('http://localhost:4577/nano-banana-studio/'),
    bat.split(/\r?\n/).filter((l) => l.includes('localhost')));
}

async function srv5() {
  for (const [arg, wants] of [[null, [['/', `${IS}/index.html`], ['/js/main.js', `${IS}/js/main.js`]]],
    [NBS, [['/', `${NBS}/index.html`], ['/image-studio/', `${IS}/index.html`], ['/game-studio/', `${GS}/index.html`]]]]) {
    const port = await freePort();
    const st = await start(['build/tools/static.mjs', String(port), ...(arg ? [arg] : [])], { cwd: ROOT, env: process.env, marker: 'static on' });
    const label = `static.mjs <port>${arg ? ' ' + arg : ''}`;
    if (!st.ok) s.ok('SRV 5', `${label} starts`, false, st.out.slice(-200));
    else {
      for (const [url, file] of wants) {
        const r = await raw(port, url);
        s.ok('SRV 5', `${label}: ${url} answers ${file}`, r.status === 200 && sameBytes(r.body, file), has(file) ? r.status : 'missing: ' + file);
      }
    }
    await stop(st.child);
  }
}

async function srv4() {
  if (!has('build/checks/H1-check.mjs')) { s.notRun('SRV 4', 'H1', 'build/checks/H1-check.mjs is missing'); return; }
  if (!(await portFree(4579)) || !(await portFree(4581))) { s.notRun('SRV 4', 'H1', 'port 4579 or 4581 is in use on this machine'); return; }
  const dir = temp('nb3-h1-');
  for (const p of ['server.js', 'app', NBS, 'build/checks/H1-check.mjs', 'logs/calls.jsonl']) copyInto(p, dir);
  fs.writeFileSync(path.join(dir, 'package.json'), '{}');
  const r = spawnSync(process.execPath, ['build/checks/H1-check.mjs'], { cwd: dir, encoding: 'utf8', timeout: 400000, env: cleanEnv({}) });
  const out = String(r.stdout || '');
  const fails = out.split('\n').filter((l) => l.startsWith('FAIL'));
  const tail = out.split('\n').filter(Boolean).slice(-1)[0] || String(r.stderr).slice(-300);
  s.ok('SRV 4', 'H1-check passes (run on a copy of the checkout)', r.status === 0 && /\b0 failed\b/.test(tail) && !fails.length,
    fails.length ? { result: tail, fails: fails.map((l) => l.slice(0, 180)).slice(0, 5) } : { exit: r.status, last: tail });
}

// --------------------------------------------------------------------------------------------- the browser

const READY = 'document.body && document.body.dataset.ready === "1"';
const go = async (b, url, expr, ms) => { await b.visit(url, { timeout: ms }); if (expr) await b.waitFor(expr, ms); };
const pathname = (b) => b.eval('location.pathname');

// a part that stops fails every point it judges: what did not run is never "ok"
const PARTS = { site1: ['SITE 1'], img1: ['IMG 1'], site6: ['SITE 6'], site8files: ['SITE 8'], site9: ['SITE 9'],
  servers: ['SRV 1', 'SRV 2', 'SRV 3', 'SRV 6'], srv5: ['SRV 5'], srv4: ['SRV 4'],
  pages: ['SITE 2', 'SITE 3', 'SITE 4', 'SITE 5', 'SITE 8'], img2and3: ['IMG 2', 'IMG 3'], img4: ['IMG 4'] };
function partStopped(part, e) {
  for (const id of PARTS[part.name]) s.ok(id, `the ${part.name} steps ran to their end`, false, String(e.message || e).slice(0, 300));
}

// the card is taken when the game is finished (PLAN decision 8): until then its 404 is left out, and the point is NOT RUN
const cardMissing = () => !has(`${GS}/art/card-sample-01.webp`);
const cardError = (e) => cardMissing() && /card-sample-01\.webp/.test(e);
const CARD_WHY = 'card-sample-01.webp is not there yet (PLAN decision 8): its 404 is left out';

async function pages() {
  const site = await serveSite();
  const b = await openPage({ width: 1440, height: 900 });
  site.override('v02-start.html', () => ({ body: '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><title>start</title><p>start</p>' }));
  const seen = [];
  try {
    // SITE 2
    const root = has('index.html') ? read('index.html') : '';
    if (!root.includes('nano-banana-studio')) s.ok('SITE 2', 'the root page leads to nano-banana-studio/', false, root.match(/url=[^"']+/)?.[0] || 'index.html does not name it');
    else {
      await b.visit(site.url);
      let at = '';
      try { await b.waitFor('location.pathname.startsWith("/repo/nano-banana-studio/")', 8000); at = await pathname(b); } catch { at = await pathname(b); }
      s.ok('SITE 2', 'the root page leads to nano-banana-studio/', at === '/repo/nano-banana-studio/', at);
    }
    // SITE 3
    for (const [old, to] of [['app/?a=1#b', 'image-studio/'], ['app/index.html?a=1#b', 'image-studio/'], ['app/tutorial.html?a=1#b', 'image-studio/tutorial.html']]) {
      const file = old.split('?')[0].replace(/\/$/, '/index.html');
      if (!has(file) || !read(file).includes('image-studio')) { s.ok('SITE 3', `${old} lands in ${NBS}/${to}`, false, `${file} is not a redirect page yet`); continue; }
      await go(b, site.at('v02-start.html'));
      await b.eval(`location.assign(${JSON.stringify(site.at(old))})`);
      const want = `/repo/${NBS}/${to}`;
      const wants = to.endsWith('/') ? [want, want + 'index.html'] : [want];
      try { await b.waitFor(`${JSON.stringify(wants)}.includes(location.pathname)`, 15000); } catch { /* reported below */ }
      await sleep(300);
      const landed = await b.eval('({ path: location.pathname, search: location.search, hash: location.hash })');
      s.ok('SITE 3', `${old} lands in ${NBS}/${to} with ?a=1#b`, wants.includes(landed.path) && landed.search === '?a=1' && landed.hash === '#b', landed);
      await b.eval('history.back()');
      try { await b.waitFor('location.pathname === "/repo/v02-start.html"', 8000); } catch { /* reported below */ }
      await sleep(500);
      s.ok('SITE 3', `Back from ${old} returns to the page before it`, (await pathname(b)) === '/repo/v02-start.html', await b.eval('location.href'));
    }
    // SITE 5 and the pages for SITE 4 and SITE 8
    const chooser = `${NBS}/index.html`;
    for (const [studio, folder, limit] of [['image', 'image-studio', 90000], ['game', 'game-studio', 30000]]) {
      const label = `chooser -> ${folder} in one click, no console error`;
      if (!has(chooser) || !has(`${NBS}/${folder}/index.html`)) {
        s.ok('SITE 5', label, false, 'missing: ' + [chooser, `${NBS}/${folder}/index.html`].filter((p) => !has(p)).join(', '));
        continue;
      }
      await s.step('SITE 5', label, async () => {
        await go(b, site.at(`${NBS}/`), 'document.readyState === "complete" && (document.body.dataset.ready === "1" || document.querySelector("a.card"))', 15000);
        const before = b.siteErrors().length;
        await press(b, `a[data-studio="${studio}"], a[href="${folder}/"]`);
        await b.waitFor(`location.pathname === "/repo/${NBS}/${folder}/"`, 10000);
        await b.waitFor(READY, limit);
        await sleep(500);
        const all = b.siteErrors().slice(before);
        const errors = all.filter((e) => !cardError(e));
        if (errors.length < all.length) s.notRun('SITE 5', label, CARD_WHY);
        seen.push(folder);
        return [!errors.length, errors];
      });
    }
    // every page once more for SITE 4 (those not reached by the chooser)
    for (const [rel, expr, ms] of [[`${NBS}/`, 'document.body.dataset.ready === "1"', 15000],
      [`${IS}/`, READY, 90000], [`${IS}/tutorial.html`, 'document.readyState === "complete"', 15000],
      [`${GS}/`, READY, 30000], [`${GS}/#/p/sample-01`, 'document.body.dataset.screen === "project" && document.getElementById("gameFrame")', 30000],
      [`${S1}/`, 'window.__game && window.__game.state().phase === "title"', 90000]]) {
      const file = rel.replace(/#.*$/, '').replace(/\/$/, '/index.html');
      if (seen.includes(path.basename(rel.replace(/\/$/, ''))) && !rel.includes('#')) continue;
      if (!has(file)) { s.ok('SITE 4', `${rel} works under /repo/`, false, 'missing: ' + file); continue; }
      await s.step('SITE 4', `${rel} works under /repo/`, async () => {
        await go(b, site.at(rel), expr, ms);
        if (rel.includes('#/p/sample-01')) await b.waitFor('document.getElementById("gameFrame").contentWindow.__game', 60000);
        await sleep(1000);
        return true;
      });
    }
    const outsideHits = site.hits.filter((h) => h.path && !h.path.startsWith('/repo/'));
    const broken = site.hits.filter((h) => h.status >= 400 && h.path.startsWith('/repo/') && !(cardMissing() && h.path.endsWith('/card-sample-01.webp')));
    if (cardMissing() && site.hits.some((h) => h.path.endsWith('/card-sample-01.webp'))) s.notRun('SITE 4', 'the projects page with its card', CARD_WHY);
    const outside = b.outside();
    s.ok('SITE 4', 'no request outside /repo/ or to another host', !outsideHits.length && !outside.length,
      { hits: outsideHits.map((h) => h.path).slice(0, 6), requests: b.requests.filter((r) => outside.includes(r.url)).map((r) => `${r.url} asked by ${String(r.from).replace(site.origin, '')}`).slice(0, 6) });
    s.ok('SITE 4', 'no broken address under /repo/', !broken.length, broken.map((h) => `${h.status} ${h.path}`).slice(0, 8));
    s.ok('SITE 8', 'the browser loaded nothing from outside the site', has(`${NBS}/index.html`) && !outside.length, has(`${NBS}/index.html`) ? outside.slice(0, 6) : 'pages missing');
  } catch (e) {
    partStopped(pages, e);
  } finally {
    await b.close();
    await site.close();
  }
}

/** Opens the Samples dialog with real clicks: Open ▾, then Samples… */
async function openSamples(b) {
  await press(b, '[data-act="open-menu"]');
  await b.waitFor('[...document.querySelectorAll("#popRoot [role=menuitem], #popRoot button")].some((e) => e.textContent.trim().startsWith("Samples"))', 8000);
  await b.eval('[...document.querySelectorAll("#popRoot [role=menuitem], #popRoot button")].find((e) => e.textContent.trim().startsWith("Samples")).setAttribute("data-v02", "samples")');
  await press(b, '[data-v02="samples"]');
  await b.waitFor('document.querySelectorAll(".samples__card").length > 0', 8000);
}

async function openSample(b, id) {
  await openSamples(b);
  await b.eval('window.__v02doc = window.__nb3.store.state.doc');
  await press(b, `.samples__card[data-sample="${id}"]`);
  await b.waitFor('window.__nb3.store.state.doc && window.__nb3.store.state.doc !== window.__v02doc && !window.__nb3.store.state.busy', 90000);
  await sleep(300);
  return b.eval('({ name: window.__nb3.store.state.doc.name, layers: window.__nb3.store.layers().length })');
}

async function img2and3() {
  if (!has(`${IS}/index.html`)) { for (const id of ['IMG 2', 'IMG 3']) s.ok(id, 'the image studio page exists', false, `missing: ${IS}/index.html`); return; }
  const site = await serveSite();
  const b = await openPage({ width: 1440, height: 900 });
  try {
    const ready = await s.step('IMG 2', 'it boots: body data-ready is 1', async () => { await go(b, site.at(`${IS}/`), READY, 120000); return true; });
    if (!ready) { s.ok('IMG 3', 'the Samples dialog', false, 'the image studio did not boot'); return; }
    const first = await b.eval('({ doc: window.__nb3.store.state.doc && window.__nb3.store.state.doc.name, layers: window.__nb3.store.layers().length, title: (document.querySelector(".docname") || {}).textContent })');
    s.ok('IMG 2', 'a first visit shows the Paper theatre', first.title === 'Paper theatre' && first.layers === 13, first);
    s.ok('IMG 2', 'no console error on the way', !b.siteErrors().length, b.siteErrors().slice(0, 4));
    await s.step('IMG 3', 'six cards in the order of V0.1 without lighthouse-flat', async () => {
      await openSamples(b);
      const ids = await b.eval('[...document.querySelectorAll(".samples__card")].map((c) => c.dataset.sample)');
      await b.key('Escape');
      const want = ['paper-theatre', 'lighthouse-layers', 'night-city', 'under-the-sea', 'desert-caravan', 'example-2'];
      return [JSON.stringify(ids) === JSON.stringify(want), ids];
    });
    for (const [id, layers] of [['lighthouse-layers', 4], ['night-city', 11], ['under-the-sea', 11], ['desert-caravan', 11], ['example-2', 1], ['paper-theatre', 13]]) {
      await s.step('IMG 3', `${id} opens with ${layers} layer${layers > 1 ? 's' : ''}`, async () => {
        const got = await openSample(b, id);
        return [got.layers === layers, got];
      });
    }
    s.ok('IMG 3', 'no console error while the samples open', !b.siteErrors().length, b.siteErrors().slice(0, 4));
  } catch (e) {
    partStopped(img2and3, e);
  } finally {
    await b.close();
    await site.close();
  }
}

const SESSION = `new Promise((res) => { const q = indexedDB.open('nb3-studio'); q.onsuccess = () => { const db = q.result;
  if (!db.objectStoreNames.contains('kv')) { db.close(); return res(null); }
  const g = db.transaction('kv').objectStore('kv').get('session'); g.onsuccess = () => { db.close(); res(g.result ? g.result.doc && g.result.doc.name : null); }; g.onerror = () => res(null); }; q.onerror = () => res(null); })`;

async function img4() {
  if (!has(`${IS}/index.html`)) { s.ok('IMG 4', 'the moved image studio exists', false, `missing: ${IS}/index.html`); return; }
  const root = temp('nb3-v01-');
  try {
    const tar = execFileSync('git', ['-C', ROOT, 'archive', '--format=tar', V01, 'app'], { maxBuffer: 256 * 1024 * 1024 });
    execFileSync('tar', ['-x', '-C', root], { input: tar });
  } catch (e) {
    s.notRun('IMG 4', 'V0.1 beside the new tree', 'git archive of V0.1 failed: ' + String(e.message).split('\n')[0]);
    return;
  }
  fs.cpSync(fromRoot(NBS), path.join(root, NBS), { recursive: true });
  const site = await serveSite({ root }); // V0.1 at /repo/app/, the new studio at /repo/nano-banana-studio/: one origin
  const b = await openPage({ width: 1440, height: 900 });
  try {
    await go(b, site.at('app/'), READY, 120000);
    await press(b, '[data-act="key"]');
    await b.waitFor('document.querySelector("#modalRoot input[type=password]")', 8000);
    await b.eval('document.querySelector("#modalRoot input[type=password]").focus()');
    await b.type(KEY);
    await b.key('Enter');
    await b.waitFor(`localStorage.getItem('nb3.openrouterKey') === ${JSON.stringify(KEY)}`, 8000);
    const work = await openSample(b, 'night-city');
    let kept = null;
    for (let i = 0; i < 60 && kept !== 'Night city'; i++) { await sleep(250); kept = await b.eval(SESSION); }
    s.ok('IMG 4', 'V0.1 kept the key and the work (the starting point)', kept === 'Night city' && work.layers === 11, { kept, work });
    await go(b, site.at(`${IS}/`), READY, 120000);
    await sleep(500);
    const now = await b.eval(`({ doc: window.__nb3.store.state.doc && window.__nb3.store.state.doc.name, layers: window.__nb3.store.layers().length,
      key: localStorage.getItem('nb3.openrouterKey'), primary: document.querySelector('[data-act="key"]').classList.contains('btn--primary') })`);
    s.ok('IMG 4', 'the moved studio brings back the work (Night city, 11 layers)', now.doc === 'Night city' && now.layers === 11, now);
    s.ok('IMG 4', 'the Key button shows the stored key (not yellow)', now.key === KEY && now.primary === false, { primary: now.primary, stored: now.key === KEY });
    await press(b, '[data-act="key"]');
    await b.waitFor('document.querySelector("#modalRoot [role=dialog]")', 8000);
    const text = await b.eval('document.querySelector("#modalRoot").innerText');
    s.ok('IMG 4', 'the dialog shows it as the saved key, shortened', text.includes('Saved key: ' + MASK) && !text.includes(KEY), text.split('\n').slice(0, 6));
    const names = await b.eval('indexedDB.databases().then((d) => d.map((x) => x.name))');
    s.ok('IMG 4', 'the database is still nb3-studio, the key still nb3.openrouterKey', names.includes('nb3-studio') && now.key === KEY, names);
  } catch (e) {
    s.ok('IMG 4', 'the move from V0.1 to the new address ran', false, String(e.message || e));
  } finally {
    await b.close();
    await site.close();
  }
}

// --------------------------------------------------------------------------------------------- run

async function main() {
  for (const fn of [site1, img1, site6, site8files, site9]) {
    try { fn(); } catch (e) { partStopped(fn, e); }
  }
  for (const fn of [servers, srv5, srv4]) {
    try { await fn(); } catch (e) { partStopped(fn, e); }
  }
  s.notRun('IMG 5', 'the old checks', "not this file's: CHECKS-IN renews and runs the old checks one by one and compares with V0.1's results on this machine (PLAN 5.7)");
  if (NO_BROWSER) {
    for (const id of ['SITE 2', 'SITE 3', 'SITE 4', 'SITE 5', 'IMG 2', 'IMG 3', 'IMG 4']) s.notRun(id, 'browser', '--no-browser');
    s.notRun('SITE 8', 'the browser half', '--no-browser');
    return;
  }
  for (const fn of [pages, img2and3, img4]) {
    try { await fn(); } catch (e) { partStopped(fn, e); }
  }
}

try {
  await main();
} catch (e) {
  s.crash(e);
} finally {
  for (const c of children) if (c.exitCode === null && c.signalCode === null) c.kill();
  for (const d of temps) fs.rmSync(d, { recursive: true, force: true });
  s.finish();
}
