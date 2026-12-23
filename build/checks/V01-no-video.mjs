// V01-no-video.mjs - N4, decision 4 (rule R6): video is gone from the studio (no file, no code, no menu item, no action).
//   node build/checks/V01-no-video.mjs
// Points 1 and 2 read the files. Points 3 to 5 start build/tools/static.mjs on port 4578 and one hidden Chrome
// (build/tools/cdp.mjs), and stop both at the end.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createConnection } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tools/cdp.mjs';
import { openFixture, navigateFresh } from './fixture-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = 4578;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const GONE_FILES = ['nano-banana-studio/image-studio/js/video.js', 'nano-banana-studio/image-studio/js/ui/dialog-video.js'];
const GONE_WORDS = ['showVideo', 'exportVideo', 'createVideo', 'dialog-video', 'video.js', 'VIDEO_MISSING', 'NO_FFMPEG', 'NO_VIDEO_WEB',
  'Video of a move', 'Recording…', '.vid-wrap', '.saved__path', '.radio__dot', '.bar__fill'];
const EXPORT_ITEMS = ['View as PNG', 'View as PNG, no background', 'Flat picture as PNG', 'Layered SVG', 'Project file'];

const POINTS = [
  'nano-banana-studio/image-studio/js/video.js and nano-banana-studio/image-studio/js/ui/dialog-video.js do not exist',
  'no page, style or script of the app names anything of the video feature',
  'the Export menu holds its five items and no video item',
  'shell.dialogs.video, actions.showVideo and actions.exportVideo are undefined',
  '?dialog=video opens no dialog and logs no console error',
];

// ---------------------------------------------------------------- report

let passed = 0;
let failed = 0;
let notRun = 0;
const seen = new Set();

function report(n, pass, got) {
  seen.add(n);
  if (pass) passed++;
  else failed++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}. ${POINTS[n - 1]}${pass ? '' : ' :: got ' + JSON.stringify(got)}`);
}

/** Runs one point. `fn` returns [pass, what was found]; a throw is that point's FAIL and the next point still runs. */
async function point(n, fn) {
  try {
    const [pass, got] = await fn();
    report(n, pass, got);
  } catch (e) {
    report(n, false, String((e && e.message) || e));
  }
}

// ---------------------------------------------------------------- the files

/** Every file under a folder of the repository with this ending, as repository paths. */
function filesIn(dir, ext) {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((f) => {
    const rel = dir + '/' + f.name;
    if (f.isDirectory()) return filesIn(rel, ext);
    return f.name.endsWith(ext) ? [rel] : [];
  });
}

// ---------------------------------------------------------------- the static server (ours, hidden, stopped at the end)

function portBusy(port) {
  return new Promise((resolve) => {
    const s = createConnection({ host: '127.0.0.1', port });
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('error', () => resolve(false));
  });
}

async function startStatic() {
  if (await portBusy(PORT)) throw new Error(`port ${PORT} is busy`);
  const child = spawn(process.execPath, ['build/tools/static.mjs', String(PORT)], { cwd: ROOT, windowsHide: true, stdio: 'ignore' });
  process.once('exit', () => { try { child.kill(); } catch { /* gone */ } });
  for (let i = 0; i < 80 && child.exitCode === null; i++) {
    try {
      if ((await fetch(`${BASE}/index.html`)).ok) return child;
    } catch { /* not up yet */ }
    await sleep(100);
  }
  child.kill();
  throw new Error('the static server did not start');
}

async function stopStatic(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const gone = new Promise((resolve) => child.once('exit', resolve));
  child.kill();
  await Promise.race([gone, sleep(3000)]);
}

// ---------------------------------------------------------------- the points

await point(1, async () => {
  const left = GONE_FILES.filter((f) => existsSync(path.join(ROOT, f)));
  const folders = GONE_FILES.map((f) => path.dirname(f)).filter((d) => !existsSync(path.join(ROOT, d))); // a wrong path proves nothing
  return [left.length === 0 && folders.length === 0, { stillThere: left, noSuchFolder: folders }];
});

await point(2, async () => {
  const files = ['nano-banana-studio/image-studio/index.html', 'nano-banana-studio/image-studio/tutorial.html', ...filesIn('nano-banana-studio/image-studio/css', '.css'), ...filesIn('nano-banana-studio/image-studio/js', '.js')];
  const hits = [];
  for (const f of files) {
    if (!existsSync(path.join(ROOT, f))) {
      hits.push(f + ' is missing');
      continue;
    }
    const text = readFileSync(path.join(ROOT, f), 'utf8');
    for (const word of GONE_WORDS) if (text.includes(word)) hits.push(f + ': ' + word);
  }
  return [hits.length === 0, hits];
});

let server = null;
let b = null;
try {
  server = await startStatic();
  b = await launch({ width: 1440, height: 900 });
  await openFixture(b, `${BASE}/?nointro=1`);

  await point(3, async () => {
    await b.clickOn('#topbar [data-act="export"]');
    await b.waitFor(`document.querySelector('#popRoot .menu__label')`, 5000);
    const labels = await b.eval(`[...document.querySelectorAll('#popRoot .menu__label')].map((e) => e.textContent.trim())`);
    await b.key('Escape');
    return [JSON.stringify(labels) === JSON.stringify(EXPORT_ITEMS), labels];
  });

  await point(4, async () => {
    const got = await b.eval(`(() => { const { shell, actions } = window.__nb3; return { dialog: typeof shell.dialogs.video, showVideo: typeof actions.showVideo, exportVideo: typeof actions.exportVideo }; })()`);
    return [Object.values(got).every((v) => v === 'undefined'), got];
  });

  await point(5, async () => {
    const before = b.errors.length;
    await navigateFresh(b, `${BASE}/?nointro=1&dialog=video`);
    await b.sleep(500);
    const dialogs = await b.eval(`document.querySelectorAll('.modal__sheet[role="dialog"]').length`);
    const errors = b.errors.slice(before);
    return [dialogs === 0 && errors.length === 0, { dialogs, errors }];
  });
} catch (e) {
  failed++;
  console.log('FAIL the check ran to the end :: got ' + JSON.stringify(String((e && e.stack) || e).slice(0, 600)));
} finally {
  if (b) await b.close().catch(() => {});
  await stopStatic(server);
}

POINTS.forEach((name, i) => {
  if (seen.has(i + 1)) return;
  notRun++;
  console.log(`NOT RUN ${i + 1}. ${name}`);
});
console.log(`RESULT: ${passed} passed, ${failed} failed${notRun ? `, ${notRun} not run` : ''}`);
process.exit(failed ? 1 : 0);
