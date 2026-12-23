// S1-edgeon.mjs — the edge-on outline checks of round 3, from stills (renderStill, so no window size is involved) and
// from the live canvas for the selection outline. Headless Chrome over build/tools/cdp.mjs, measurements made in the
// page by the harness (nano-banana-studio/image-studio/dev/stage-test.js: edgeSeries, edgeSelected, edgeSheet).
//   node build/checks/S1-edgeon.mjs
// For one pane and for the 8-layer wall, about Y and about X, at 84, 87, 88.5, 89.5, 90, 90.5 and 93 degrees, at
// 640x360 and 1920x1080: every pixel an outline painted (the stills drawn with and without outlines are compared)
// lies within 1.5 px of the pane's projected quad (scaled with the line weight above 800 px of height), the amount of
// paint never grows toward 90 from either side, and nothing is drawn at exactly 90. Plus a sweep in 0.25 degree steps
// (no jump between neighbouring frames), the selected pane's outline (casing included) in the live view, and the crop
// sheet build/checks/S1-edgeon-crops.png (4x nearest-neighbour crops of the 88.5 and 89.5 degree stills).
// Exit code = number of failures.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tools/cdp.mjs';
import { BASE } from './S1-urls.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let failures = 0;
const check = (name, pass, got, want) => {
  if (!pass) failures++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + '\n     got:  ' + got + '\n     want: ' + want);
};
const ANGLES = [84, 87, 88.5, 89.5, 90, 90.5, 93];
const fmt = (rows) => rows.map((r) => r.angle + ': ' + r.count + ' px, paint ' + r.mass + ', farthest ' + r.maxOut + ' px out').join(' | ');

const b = await launch({ width: 1440, height: 900 });
const E = (js) => b.eval(js);

try {
  await b.goto(BASE, { waitFor: 'document.body.dataset.ready === "1"' });

  for (const [width, height] of [[640, 360], [1920, 1080]]) {
    for (const subject of ['one', 'wall']) {
      for (const axis of ['y', 'x']) {
        const rows = await E(`nb3.edgeSeries(${JSON.stringify({ subject, axis, width, height, angles: ANGLES })})`);
        const by = Object.fromEntries(rows.map((r) => [r.angle, r]));
        const toward = (list) => list.every((a, i) => i === 0 || by[a].mass <= by[list[i - 1]].mass * 1.05 + 0.5);
        const mono = toward([84, 87, 88.5, 89.5, 90]) && toward([93, 90.5, 90]);
        const clean = rows.every((r) => r.nOut === 0);
        const tol = rows[0].tol;
        check('E1 ' + (subject === 'one' ? 'one pane' : 'wall of 8') + ' about ' + axis.toUpperCase() + ', ' + width + 'x' + height,
          mono && clean && by[90].count === 0 && by[90].mass === 0,
          fmt(rows) + '; pixels farther than ' + tol + ' px: ' + rows.reduce((n, r) => n + r.nOut, 0),
          'nothing painted farther than ' + tol + ' px from the pane quad, paint never grows toward 90 from either side (5% + 0.5 allowed), exactly 0 at 90');
      }
    }
  }

  // neighbouring frames of a turntable differ gradually: 0.25 degree steps from 86.5 to 93.5
  {
    const steps = [];
    for (let a = 86.5; a <= 93.5 + 1e-9; a += 0.25) steps.push(Math.round(a * 100) / 100);
    for (const subject of ['one', 'wall']) {
      const rows = await E(`nb3.edgeSeries(${JSON.stringify({ subject, axis: 'y', width: 640, height: 360, angles: steps })})`);
      const peak = Math.max(...rows.map((r) => r.mass));
      let worst = 0;
      let at = '';
      for (let i = 1; i < rows.length; i++) {
        const d = Math.abs(rows[i].mass - rows[i - 1].mass) / peak;
        if (d > worst) {
          worst = d;
          at = rows[i - 1].angle + ' -> ' + rows[i].angle;
        }
      }
      check('E2 ' + (subject === 'one' ? 'one pane' : 'wall of 8') + ' turning through 90 in 0.25 degree steps, 640x360', worst <= 0.25 && rows.every((r) => r.nOut === 0),
        'peak paint ' + peak + ', largest change between neighbouring steps ' + (Math.round(worst * 1000) / 1000) + ' of the peak (' + at + '); paint: ' + rows.map((r) => r.mass).join(' '),
        'no step changes the paint by more than a quarter of the peak; nothing outside the quad');
    }
  }

  // the selected pane (live canvas, selection on vs off): line, casing, fill and the content box, no streaks
  for (const subject of ['one', 'wall']) {
    const out = [];
    let ok = true;
    for (const axis of ['y', 'x']) {
      const rows = [];
      for (const angle of ANGLES) rows.push({ angle, ...(await E(`nb3.edgeSelected(${JSON.stringify({ subject, axis, angle })})`)) });
      const by = Object.fromEntries(rows.map((r) => [r.angle, r]));
      const toward = (list) => list.every((a, i) => i === 0 || by[a].mass <= by[list[i - 1]].mass * 1.1 + 0.5);
      const pass = rows.every((r) => r.nOut === 0) && toward([84, 87, 88.5, 89.5, 90]) && toward([93, 90.5, 90]) && by[90].mass <= 1;
      ok = ok && pass;
      out.push('about ' + axis.toUpperCase() + ' (' + rows[0].tol + ' px reach): ' + fmt(rows));
    }
    check('E3 selected ' + (subject === 'one' ? 'single pane' : 'pane of the wall') + ' outline in the live view, 1440x900', ok, out.join(' || '),
      'selection line + casing + fill stay within 3.8 px of the pane quad, never grow toward 90 (from either side), are gone (paint <= 1) at 90');
  }

  // crop sheets
  {
    const url = await E(`nb3.edgeSheet(${JSON.stringify({ axis: 'y', angles: [84, 88.5, 89.5], width: 640, height: 360 })})`);
    writeFileSync(join(here, 'S1-edgeon-crops.png'), Buffer.from(url.split(',')[1], 'base64'));
    const urlX = await E(`nb3.edgeSheet(${JSON.stringify({ axis: 'x', angles: [88.5, 89.5], width: 640, height: 360 })})`);
    writeFileSync(join(here, 'S1-edgeon-crops-x.png'), Buffer.from(urlX.split(',')[1], 'base64'));
    const url1080 = await E(`nb3.edgeSheet(${JSON.stringify({ axis: 'y', angles: [88.5, 89.5], width: 1920, height: 1080, crop: { w: 120, h: 68 } })})`);
    writeFileSync(join(here, 'S1-edgeon-crops-1080.png'), Buffer.from(url1080.split(',')[1], 'base64'));
    console.log('CROPS S1-edgeon-crops.png (about Y: 84, 88.5, 89.5), S1-edgeon-crops-x.png (about X: 88.5, 89.5), S1-edgeon-crops-1080.png (1920x1080 stills, about Y: 88.5, 89.5)');
  }

  const errs = b.errors.slice();
  check('E4 no console errors', errs.length === 0, errs.length ? errs.join(' | ').slice(0, 600) : 'none', 'none');
} catch (e) {
  failures++;
  console.log('SCRIPT ERROR ' + (e && e.stack ? e.stack : e));
} finally {
  await b.close();
}
console.log('\nFAILURES: ' + failures);
process.exit(failures);
