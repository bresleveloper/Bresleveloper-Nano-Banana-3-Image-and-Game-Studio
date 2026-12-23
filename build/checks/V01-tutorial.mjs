// V01-tutorial.mjs - N7, decision 7 (rule R9): the tutorial page, the controls its steps name, and the README link.
//   node build/checks/V01-tutorial.mjs
// Points 2 to 8 start build/tools/static.mjs on port 4578 and one hidden Chrome (build/tools/cdp.mjs), and stop both
// at the end; the other points read the files. Shots: build/checks/V01-tutorial-390.png and V01-tutorial-1440.png.
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createConnection } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tools/cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PORT = 4578;
const BASE = `http://127.0.0.1:${PORT}`;
const URL_TUTORIAL = `${BASE}/tutorial.html`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const TITLE = 'NB3 Studio tutorial';
/** The six headings and step texts of the plan (J8c). */
const STEPS = [
  ['Open the studio', 'The first visit shows the Paper theatre demo, and later visits bring back what this browser kept.'],
  ['Add your key', 'The Key button in the top bar (yellow while no usable key is saved), paste the OpenRouter key, Check the key (free), Save. The key stays in this browser.'],
  ['Open an example', 'Open ▾, then Samples…, then a card. It opens as a new project, and a one-layer picture is ready for Split.'],
  ['Move the view', 'Drag to turn, the wheel to zoom, Ctrl + drag to slide left, right, up and down.'],
  ['Reset and Centre', 'At the bottom of the side panel: Centre takes the view back to how it stood when you opened the picture. Reset does that too, and puts back the layers you moved, turned, resized, faded or hid.'],
  ['Export', 'Export ▾ saves the view or the flat picture as PNG, the layers as one SVG, or the whole project as a file. Everything is a download to this computer, and the project file keeps your work outside this browser.'],
];
const CREDITS = ['Kavana', 'Claude', 'Anthropic', 'Built with'];
/** A link to the page in Markdown: inline, reference style, an href or a bare address. */
const README_LINK = /\]\(\s*<?[^)\s>]*image-studio\/tutorial\.html|^\s*\[[^\]]+\]:\s*<?\S*image-studio\/tutorial\.html|href\s*=\s*["'][^"']*image-studio\/tutorial\.html|https?:\/\/[^\s)<>"'`]*image-studio\/tutorial\.html/m;

const POINTS = [
  'tutorial.html and tutorial.css have LF line ends and no BOM; the page starts with the doctype and holds no script',
  'the title and the heading read "NB3 Studio tutorial"',
  'there are exactly six numbered steps, each with its heading and its text',
  'the only two links go to the studio: one in the header, one as the heading of step 1',
  'every request goes to the page\'s own origin, and the console shows no error',
  'the page carries no builder credit',
  'at 390 x 844 (mobile) there is no sideways scroll and the column is at most 720 px',
  'at 1440 x 900 there is no sideways scroll and the column is at most 720 px',
  'the top bar has the controls the steps name: Key, Open, Samples…, Export',
  'the key dialog has the controls the steps name: Check the key, Save',
  'the inspector has the controls the steps name: Ctrl + drag, Reset, Centre',
  'every variable of tutorial.css is a token, and it uses no viewport unit',
  'the README links nano-banana-studio/image-studio/tutorial.html',
  'no studio file links the tutorial',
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

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');

/** Every file under a folder of the repository with this ending, as repository paths. */
function filesIn(dir, ext) {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((f) => {
    const rel = dir + '/' + f.name;
    if (f.isDirectory()) return filesIn(rel, ext);
    return f.name.endsWith(ext) ? [rel] : [];
  });
}

/** Passes when the file holds every one of these strings, in single quotes. */
function holds(rel, labels) {
  const text = read(rel);
  const missing = labels.filter((l) => !text.includes(`'${l}'`));
  return [missing.length === 0, { file: rel, missing }];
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
  const problems = [];
  for (const rel of ['nano-banana-studio/image-studio/tutorial.html', 'nano-banana-studio/image-studio/css/tutorial.css']) {
    const bytes = readFileSync(path.join(ROOT, rel));
    if (bytes.includes(13)) problems.push(rel + ': has CR');
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) problems.push(rel + ': has a BOM');
  }
  const html = read('nano-banana-studio/image-studio/tutorial.html');
  if (!html.startsWith('<!doctype html>')) problems.push('does not start with <!doctype html>');
  if (/<script/i.test(html)) problems.push('holds <script');
  return [problems.length === 0, problems];
});

let server = null;
let b = null;
try {
  server = await startStatic();
  b = await launch({ width: 1440, height: 900 });

  /** A new load of the page, waited for (b.goto can take the page being left for the loaded one). */
  const open = async () => {
    await b.eval('window.__stale = true');
    await b.send('Page.navigate', { url: URL_TUTORIAL });
    await b.waitFor('!window.__stale && document.readyState === "complete"', 20000);
    await b.eval('document.fonts.ready.then(() => true)');
  };
  /** Loads the page at this size, takes a shot, and passes when nothing sticks out sideways. */
  const fits = async (width, height, mobile) => {
    await b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await open();
    const m = await b.eval(`({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth, column: document.querySelector('.tut').getBoundingClientRect().width })`);
    await b.screenshot(path.join(HERE, `V01-tutorial-${width}.png`));
    return [m.scroll <= m.inner && m.scroll <= width && m.column > 0 && m.column <= 720, m];
  };

  const requests = [];
  await b.send('Network.enable');
  b.on('Network.requestWillBeSent', (e) => requests.push(e.request.url));
  await open();
  await b.sleep(500);
  const loadRequests = [...requests];
  const loadErrors = [...b.errors];

  await point(2, async () => {
    const got = await b.eval(`({ title: document.title, h1: (document.querySelector('h1.tut__title') || {}).textContent })`);
    return [got.title === TITLE && String(got.h1).trim() === TITLE, got];
  });

  await point(3, async () => {
    const got = await b.eval(`[...document.querySelectorAll('ol.tut__steps > li')].map((li) => ['h2', 'p'].map((tag) => ((li.querySelector(tag) || {}).textContent || '').replace(/\\s+/g, ' ').trim()))`);
    const wrong = STEPS.map((s, i) => (JSON.stringify(got[i]) === JSON.stringify(s) ? null : { step: i + 1, found: got[i] })).filter(Boolean);
    return [got.length === 6 && wrong.length === 0, { steps: got.length, wrong }];
  });

  await point(4, async () => {
    const got = await b.eval(`[...document.querySelectorAll('a')].map((a) => ({ href: a.getAttribute('href'), text: a.textContent.trim(),
      inHeader: Boolean(a.closest('header')), inFirstHeading: Boolean(a.closest('h2')) && a.closest('li') === document.querySelector('ol.tut__steps > li') }))`);
    const good = got.length === 2 && got.every((a) => a.href === './' && a.text === 'Open the studio')
      && got.filter((a) => a.inHeader).length === 1 && got.filter((a) => a.inFirstHeading).length === 1;
    return [good, got];
  });

  await point(5, async () => {
    // a data: address (the inline icon) goes nowhere
    const outside = loadRequests.filter((u) => !u.startsWith('data:') && !u.startsWith(BASE + '/'));
    return [loadRequests.includes(URL_TUTORIAL) && outside.length === 0 && loadErrors.length === 0, { requests: loadRequests.length, outside, errors: loadErrors }];
  });

  await point(6, async () => {
    const text = String(await b.eval('document.documentElement.textContent')).toLowerCase();
    const found = CREDITS.filter((w) => text.includes(w.toLowerCase()));
    return [text.length > 0 && found.length === 0, { found }];
  });

  await point(7, () => fits(390, 844, true));
  await point(8, () => fits(1440, 900, false));
} catch (e) {
  failed++;
  console.log('FAIL the check ran to the end :: got ' + JSON.stringify(String((e && e.stack) || e).slice(0, 600)));
} finally {
  if (b) await b.close().catch(() => {});
  await stopStatic(server);
}

// points 2 to 8 that got no verdict (the server or the browser did not start)
for (let n = 2; n <= 8; n++) {
  if (seen.has(n)) continue;
  seen.add(n);
  notRun++;
  console.log(`NOT RUN ${n}. ${POINTS[n - 1]}`);
}

await point(9, async () => holds('nano-banana-studio/image-studio/js/ui/topbar.js', ['Key', 'Open', 'Samples…', 'Export']));
await point(10, async () => holds('nano-banana-studio/image-studio/js/ui/dialog-key.js', ['Check the key', 'Save']));
await point(11, async () => holds('nano-banana-studio/image-studio/js/ui/inspector.js', ['Ctrl + drag:', 'Reset', 'Centre']));

await point(12, async () => {
  const css = read('nano-banana-studio/image-studio/css/tutorial.css');
  const tokens = new Set([...read('nano-banana-studio/image-studio/css/tokens.css').matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  const used = [...css.matchAll(/var\(\s*(--[\w-]+)/g)].map((m) => m[1]);
  const unknown = used.filter((name) => !tokens.has(name));
  const units = css.match(/\d(?:dvh|svh|lvh|vh|vw)\b/gi) || [];
  return [used.length > 0 && unknown.length === 0 && units.length === 0, { used: used.length, unknown, units }];
});

await point(13, async () => [README_LINK.test(read('README.md')), 'no such link in README.md']);

await point(14, async () => {
  const linking = ['nano-banana-studio/image-studio/index.html', ...filesIn('nano-banana-studio/image-studio/js', '.js')].filter((rel) => read(rel).includes('tutorial.html'));
  return [linking.length === 0, linking];
});

console.log(`RESULT: ${passed} passed, ${failed} failed${notRun ? `, ${notRun} not run` : ''}`);
process.exit(failed ? 1 : 0);
