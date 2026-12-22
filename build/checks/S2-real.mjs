// S2-real.mjs - the real studio (server.js, started hidden on my own port 4584, stopped at the end) at the four moments
// of round 3: first screen, "all the way" front view, 1280x720 with a layer selected, and the empty state. One
// screenshot each, plus the facts that decide whether the round-3 changes work in the real thing.
// The first three moments need the 13-layer paper theatre: openFixture (fixture-lib.mjs) puts it on the table, flat and
// with no intro, and the first screen then plays the open-up itself.
// It clicks only the dock's "All the way" button and one row of the layers list. It never touches Generate, Split,
// Rebuild or "Find the parts for me", never reads a .env file, and proves that no paid call was made: the call log
// (logs/calls.jsonl) must have the same number of lines before and after.
//   node build/checks/S2-real.mjs        transcript in build/checks/S2-real.txt
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tools/cdp.mjs';
import { openFixture } from './fixture-lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, '..', '..');
const PORT = 4584;
const BASE = 'http://127.0.0.1:' + PORT;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const near = (a, c, tol) => Math.abs(a - c) <= tol;
const out = [];
let failed = 0;
let total = 0;
const say = (s) => { console.log(s); out.push(s); };
function ok(cond, name, detail = '') {
  total += 1;
  if (!cond) failed += 1;
  say((cond ? 'PASS ' : 'FAIL ') + name + (detail ? '  [' + detail + ']' : ''));
}

/** Lines in the server's call log: the proof that no paid call was made. */
function callLines() {
  let n = 0;
  for (const f of [join(ROOT, 'logs', 'calls.jsonl'), join(ROOT, 'build', 'logs', 'calls.jsonl')]) {
    if (existsSync(f)) n += readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).length;
  }
  return n;
}

const portBusy = (port) => new Promise((res) => {
  const s = createConnection({ host: '127.0.0.1', port });
  s.once('connect', () => { s.destroy(); res(true); });
  s.once('error', () => res(false));
});

if (await portBusy(PORT)) {
  console.log('S2-real: port ' + PORT + ' is already taken; not starting a second server');
  process.exit(2);
}

const callsBefore = callLines();
const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, NB3_PORT: String(PORT) }, windowsHide: true, stdio: 'ignore' });
let exited = false;
child.once('exit', () => { exited = true; });
const stop = async () => {
  if (exited) return;
  child.kill();
  for (let i = 0; i < 50 && !exited; i++) await sleep(100);
  if (!exited) { try { process.kill(child.pid, 'SIGKILL'); } catch { /* gone */ } }
};
process.once('exit', () => { try { child.kill(); } catch { /* gone */ } });

try {
  let up = false;
  for (let i = 0; i < 100 && !up; i++) {
    if (exited) throw new Error('the studio server exited at start');
    try { up = (await fetch(BASE + '/api/status')).ok; } catch { /* not up yet */ }
    if (!up) await sleep(100);
  }
  if (!up) throw new Error('the studio server did not answer');
  say('server up on ' + BASE + ' (started hidden by this script)');

  const b = await launch({ width: 1440, height: 900 });
  try {
    const E = (expr) => b.eval(expr);
    const NB = (expr) => E(`(() => { const { store, stage, actions, shell } = window.__nb3; return (${expr}); })()`);
    const sig = () => NB(`(() => { const d = stage.debugState(); const q = (v) => Math.round(v * 1000) / 1000; return JSON.stringify([d.rot, q(d.zoom), q(d.pan.x), q(d.pan.y), q(d.stretch)]); })()`);
    async function settle(maxMs = 9000) {
      const t0 = Date.now();
      let last = null;
      let still = 0;
      while (Date.now() - t0 < maxMs) {
        const s = await sig();
        if (s === last) { if (++still >= 4) return true; } else { still = 0; last = s; }
        await sleep(90);
      }
      return false;
    }
    const waitFor = (expr, ms) => b.waitFor(expr, ms);
    const rect = async (sel) => {
      const r = await E(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; })()`);
      return r;
    };
    const pctText = () => E("document.querySelector('#dock .scrub--pct .scrub__value').textContent");
    const shot = async (name) => {
      const file = join(here, 'S2-real-' + name + '.png');
      await b.screenshot(file);
      say('     screenshot S2-real-' + name + '.png');
    };
    const rowsFacts = () => E(`(() => {
      const list = document.querySelector('#layersPanel .layers-list');
      const lr = list.getBoundingClientRect();
      const rows = [...list.querySelectorAll('.lrow')];
      const whole = rows.filter((r) => { const q = r.getBoundingClientRect(); return q.top >= lr.top - 0.5 && q.bottom <= lr.bottom + 0.5; }).length;
      const hOf = (id) => Math.round(document.getElementById(id).getBoundingClientRect().height * 10) / 10;
      return { listH: Math.round(lr.height * 10) / 10, rowH: rows[0] ? rows[0].getBoundingClientRect().height : 0, whole, total: rows.length, view: hOf('viewPanel'), layersPanel: hOf('layersPanel'), inspector: hOf('inspector'), side: hOf('side'), top: hOf('topbar') };
    })()`);
    const tileFacts = () => E(`(() => {
      const r = (s) => { const e = document.querySelector(s); if (!e) return null; const q = e.getBoundingClientRect(); return { x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10, w: Math.round(q.width * 10) / 10, h: Math.round(q.height * 10) / 10 }; };
      return { tile: r('#orient'), canvas: r('#navCanvas'), fields: ['1', '2', '3'].map((i) => r('#viewPanel .scrub:nth-child(' + i + ')')), inPanel: !!document.querySelector('#viewPanel #orient #navCanvas'), onStage: !!document.querySelector('#stage #orient, #stage #navCanvas'), error: document.body.dataset.error || '' };
    })()`);

    // ---- 1. first screen, 1440 x 900 ----
    await openFixture(b, BASE + '/?fresh=1');
    await NB('(actions.playOpen(), 1)');
    await waitFor('window.__nb3 && window.__nb3.stage.debugState().stretch > 0.1', 10000).catch(() => {});
    await settle();
    const first = await tileFacts();
    const pct1 = await pctText();
    const stretch1 = await NB('store.state.view.stretch');
    const insets = await NB('stage.debugState().insets');
    ok(first.inPanel && !first.onStage && first.tile && near(first.tile.w, 96, 0.5) && near(first.tile.h, 96, 0.5) && first.canvas.w === 84 && first.canvas.h === 84 && !first.error,
      'R1 first screen 1440x900: the real studio has the cube tile (96 x 96, canvas 84 x 84) in the View panel and nothing of it on the stage', JSON.stringify(first));
    ok(first.fields.every((f) => f && near(f.h, 28, 0.5)) && near(first.fields[1].y - (first.fields[0].y + 28), 6, 0.5) && near(first.tile.y, first.fields[0].y, 0.5),
      'R1b and the three fields are stacked beside it, 28 px high, 6 px apart, level with the tile top', JSON.stringify(first.fields));
    ok(/^\d+$/.test(pct1) && Math.round(stretch1 * 100) === Number(pct1),
      'R2 after the opening move the dock percent is a whole number, never "27.0"', 'dock shows "' + pct1 + '" for stretch ' + stretch1);
    ok(insets && insets.top === 16 && insets.right === 16, 'R2b the stage still gets 16 px top and right insets (nothing floats at the top right now)', JSON.stringify(insets));
    await shot('01-first-screen');

    // ---- 2. "all the way", front view ----
    await b.clickOn('#dock [data-act="all"]');
    await waitFor('window.__nb3.store.state.view.stretch > 0.999', 6000);
    await settle();
    await b.key('1');
    await settle();
    const allWay = { pct: await pctText(), text: await E("document.querySelector('#dock .scrub--pct').getAttribute('aria-valuetext')"), rot: await NB('stage.debugState().rot'), n: await NB('stage.debugState().n') };
    ok(allWay.pct === '100' && allWay.text === '100%' && near(allWay.rot.x, 0, 0.05) && near(allWay.rot.y, 0, 0.05), 'R3 all the way, front: the dock reads 100, the view is straight on', JSON.stringify(allWay));
    await shot('02-all-the-way-front');

    // ---- 3. 1280 x 720 with a layer selected ----
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await openFixture(b, BASE + '/?fresh=1&nointro=1');
    await settle();
    const row3 = await E(`(() => { const r = document.querySelectorAll('#layersPanel .lrow')[2].querySelector('.lrow__name').getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
    await b.click(row3.cx, row3.cy);
    await sleep(500);
    await settle();
    const sel = await NB('store.state.selection');
    const rows = await rowsFacts();
    ok(Boolean(sel) && rows.whole >= 4, 'R4 1280x720, a layer selected: the layers list shows at least 4 whole rows above the inspector',
      'list ' + rows.listH + ' px = ' + rows.whole + ' whole rows of ' + rows.rowH + ' px (' + rows.total + ' rows in all); view panel ' + rows.view + ', layers panel ' + rows.layersPanel + ', inspector ' + rows.inspector + ', side ' + rows.side + ', top bar ' + rows.top);
    await shot('03-1280x720-selected');

    // ---- 4. the empty state ----
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await b.goto(BASE + '/?fresh=1&nointro=1', { waitFor: 'document.body.dataset.ready === "1"', timeout: 30000 });
    await settle();
    await NB('(store.setDoc(null), 1)');
    await sleep(700);
    const empty = await E(`(() => {
      const p = document.getElementById('viewPanel');
      const body = p.querySelector('.view-body');
      const hidden = (id) => { const c = getComputedStyle(document.getElementById(id)); return c.visibility === 'hidden' && c.pointerEvents === 'none'; };
      return { flag: p.classList.contains('is-empty'), inert: body.inert, opacity: Number(getComputedStyle(body).opacity), rail: hidden('toolRail'), dock: hidden('dock'), headline: (document.getElementById('empty').textContent || '').slice(0, 60) };
    })()`);
    ok(empty.flag && empty.inert && near(empty.opacity, 0.45, 0.02) && empty.rail && empty.dock, 'R5 empty state: the rail and the dock are hidden, the View block (cube and fields) stays, dimmed to 45 % and inert', JSON.stringify(empty));
    await shot('04-empty');
  } finally {
    await b.close();
  }

  const callsAfter = callLines();
  ok(callsAfter === callsBefore, 'R6 no paid call was made: the call log has the same number of lines before and after', callsBefore + ' -> ' + callsAfter);
} finally {
  await stop();
  say('server stopped; port ' + PORT + ' is ' + ((await portBusy(PORT)) ? 'STILL BUSY' : 'free'));
}

const summary = failed ? failed + ' of ' + total + ' checks FAILED' : 'all ' + total + ' checks passed';
say(summary);
writeFileSync(join(here, 'S2-real.txt'), out.join('\n') + '\n');
process.exitCode = failed ? 1 : 0;
