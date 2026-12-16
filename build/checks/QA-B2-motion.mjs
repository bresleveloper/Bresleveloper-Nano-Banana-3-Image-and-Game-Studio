// QA-B2-motion.mjs — PLAN.md §7 item 2: motion as frame strips at 12 fps (1280×720, software rendering).
// Real time: Page.startScreencast frames, resampled to a 12 fps grid (a repeated frame = the page gave no new frame).
// Deterministic: the slider swept in instant mode, 0 → 100 % in 1/24 steps, and 50 → 70 % in 1 % steps (the 60 % hand-over).
import { launch, startServer, log, sleep, BASE, callLogLines, contactSheet, frame } from './QA-B2-lib.mjs';

const before = callLogLines();
const srv = await startServer();
const b = await launch(1280, 720);
let frames = [];
b.on('Page.screencastFrame', (p) => {
  frames.push({ t: p.metadata.timestamp, data: p.data });
  b.send('Page.screencastFrameAck', { sessionId: p.sessionId }).catch(() => {});
});
const startCast = async () => { frames = []; await b.send('Page.startScreencast', { format: 'jpeg', quality: 65, maxWidth: 448, maxHeight: 252, everyNthFrame: 1 }); };
const stopCast = async () => { await b.send('Page.stopScreencast'); await sleep(100); return frames.slice(); };

/** Resample to 12 fps: at each tick the newest frame not after it. */
function at12(list, maxFrames = 36) {
  if (!list.length) return { picks: [], stats: 'no frames' };
  const t0 = list[0].t;
  const end = list[list.length - 1].t;
  const picks = [];
  const labels = [];
  for (let k = 0; t0 + k / 12 <= end + 1e-6 && picks.length < maxFrames; k++) {
    const tk = t0 + k / 12;
    let f = list[0];
    for (const x of list) if (x.t <= tk + 1e-6) f = x;
    picks.push(f.data);
    labels.push((k / 12).toFixed(2) + 's' + (picks.length > 1 && picks[picks.length - 2] === f.data ? ' =' : ''));
  }
  const gaps = list.slice(1).map((x, i) => (x.t - list[i].t) * 1000).sort((a, z) => a - z);
  const stats = `${list.length} frames in ${((end - t0) * 1000).toFixed(0)} ms; gap median ${gaps.length ? gaps[gaps.length >> 1].toFixed(0) : '-'} ms, worst ${gaps.length ? gaps[gaps.length - 1].toFixed(0) : '-'} ms`;
  return { picks, labels, stats };
}

try {
  // 1. the opening, as a first visit sees it
  await b.goto('about:blank');
  await startCast();
  await b.send('Page.navigate', { url: BASE + '/?fresh=1' });
  await b.waitFor('document.body && document.body.dataset.ready === "1"', 25000);
  await sleep(1200);
  let r = at12(await stopCast());
  log('M-opening', r.stats, contactSheet('M-01-opening-12fps', r.picks, { cols: 6, labels: r.labels, title: 'The opening, 12 fps grid (= : no new frame since the last tick)' }));

  // 2. Flat → All the way (the dock's end word), real time
  await b.clickOn('#dock [data-act="flat"]');
  await sleep(2500);
  await startCast();
  await sleep(150);
  await b.clickOn('#dock [data-act="all"]');
  await sleep(3000);
  r = at12(await stopCast());
  log('M-slider', r.stats, contactSheet('M-02-flat-to-all-the-way-12fps', r.picks, { cols: 6, labels: r.labels, title: 'Flat -> All the way (button), 12 fps grid' }));

  // 3. each view preset from the three-quarter view, at 40 %
  const presets = [['1', 'front'], ['3', 'side'], ['4', 'top'], ['5', 'back'], ['2', 'three-quarter']];
  await b.eval(`window.__nb3.store.setView({ stretch: 0.4 }, { source: 'dock' })`);
  await b.key('2');
  await sleep(2000);
  const all = [];
  const labs = [];
  for (const [k, name] of presets) {
    await startCast();
    await sleep(150);
    await b.key(k);
    await sleep(1800);
    r = at12(await stopCast(), 12);
    log('M-preset ' + name, r.stats, 'rot', await b.eval('JSON.stringify(window.__nb3.store.state.view.rot)'));
    r.picks.forEach((p, i) => { all.push(p); labs.push(name + ' ' + r.labels[i]); });
  }
  log('M-presets', contactSheet('M-03-view-presets-12fps', all, { cols: 12, labels: labs, title: 'Views 1, 3, 4, 5, 2 from three-quarter at 40 %, 12 frames (1 s) each' }));

  // 4. deterministic sweep of the slider, three-quarter view
  await b.eval('window.__nb3.stage.setInstant(true)');
  const sweep = [];
  const sl = [];
  for (let i = 0; i <= 24; i++) {
    await b.eval(`(window.__nb3.store.setView({ stretch: ${i / 24} }, { source: 'dock' }), window.__nb3.stage.renderNow())`);
    await sleep(120);
    sweep.push(await frame(b, 0.35));
    sl.push(Math.round((i / 24) * 100) + '%');
  }
  log('M-sweep', contactSheet('M-04-slider-sweep-0-100', sweep, { cols: 5, labels: sl, title: 'Slider 0 -> 100 % in 1/24 steps (instant mode), three-quarter view' }));
  const fine = [];
  const fl = [];
  for (let v = 50; v <= 70; v += 1) {
    await b.eval(`(window.__nb3.store.setView({ stretch: ${v / 100} }, { source: 'dock' }), window.__nb3.stage.renderNow())`);
    await sleep(120);
    fine.push(await frame(b, 0.35));
    fl.push(v + '%');
    if (v === 59 || v === 60 || v === 61) {
      const d = await b.eval('JSON.stringify(window.__nb3.stage.debugState().sheets.map((s) => s.pos.map((x) => +x.toFixed(3))))');
      log('M-handover ' + v + '% sheet positions', d);
    }
  }
  log('M-handover', contactSheet('M-05-slider-50-70-handover', fine, { cols: 7, labels: fl, title: 'Slider 50 -> 70 % in 1 % steps: the 60 % hand-over' }));
  log('page errors', b.errors.slice(0, 5));
} finally {
  await b.close();
  await srv.stop();
  log('motion: calls.jsonl lines', callLogLines(), '(before', before + ')');
}
