// QA-B2-story.mjs — PLAN.md §7 item 1: a first-time user's storyboard, one screenshot per moment, at 1920×1080 and 1440×900.
// Usage: node build/checks/QA-B2-story.mjs   (env NB3_BROWSER). Own server on 4588, the in-page fake for the paid routes.
import { launch, startServer, shot, log, sleep, BASE, callLogLines, stageState, viewRot } from './QA-B2-lib.mjs';

const sizes = process.argv[2] ? [process.argv[2].split('x').map(Number)] : [[1920, 1080], [1440, 900]];
const before = callLogLines();
const srv = await startServer();
log('story: server pid', srv.pid, 'calls.jsonl lines', before);

async function canvasRect(b) { return b.rect('#stageMount canvas'); }
// A point on the part itself (not the sheet's centre, which may be transparent): a grid scan with the stage's own picking.
async function sheetCentre(b, name) {
  const p = await b.eval(`(() => { const st = window.__nb3.stage; const c = document.querySelector('#stageMount canvas').getBoundingClientRect(); const hits = [];
    for (let y = 0; y < c.height; y += 4) for (let x = 0; x < c.width; x += 4) { const id = st._pickAt(x, y); if (id && window.__nb3.store.layer(id).name.toLowerCase() === ${JSON.stringify(name.toLowerCase())}) hits.push([x + c.x, y + c.y]); }
    return hits.length ? hits[hits.length >> 1] : null; })()`);
  return p ? { x: p[0], y: p[1] } : null;
}
const text = (b, sel) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? e.innerText : null; })()`);

for (const [W, H] of sizes) {
  const tag = W + 'x' + H;
  const b = await launch(W, H);
  try {
    await b.send('Page.navigate', { url: BASE + '/?fresh=1' });
    await b.waitFor('document.readyState === "complete" && window.__nb3 && window.__nb3.store.state.doc', 15000);
    log(tag, '01', await shot(b, `S-${tag}-01-start`));
    await b.waitFor('document.body.dataset.ready === "1"', 20000);
    await sleep(800);
    log(tag, '02', await shot(b, `S-${tag}-02-demo-opened`), 'stretch', await b.eval('window.__nb3.store.state.view.stretch'), 'rot', await viewRot(b));

    // 03 slider all the way: drag the thumb to the end of the track
    const thumb = await b.rect('#dock .slider__thumb');
    const track = await b.rect('#dock .slider__track');
    await b.drag(thumb.cx, thumb.cy, track.x + track.w + 4, thumb.cy, { steps: 20 });
    await sleep(1500);
    log(tag, '03', await shot(b, `S-${tag}-03-slider-100`), 'stretch', await b.eval('window.__nb3.store.state.view.stretch'));
    if (W === 1920) {
      await b.key('1');
      await sleep(1500);
      log(tag, '03b', await shot(b, `S-${tag}-03b-slider-100-front`));
      await b.key('2');
      await sleep(1500);
    }

    // back to a fan to turn it: the slider to 50%
    const thumb2 = await b.rect('#dock .slider__thumb');
    await b.drag(thumb2.cx, thumb2.cy, track.x + track.w * 0.5, thumb2.cy, { steps: 20, pause: 25 });
    await sleep(1200);
    const st = await b.rect('#stage');
    const cx = st.x + st.w * 0.5;
    const cy = st.y + st.h * 0.45;
    await b.drag(cx - 100, cy, cx + 100, cy, { steps: 40, pause: 30 });
    await sleep(900);
    log(tag, '04', await shot(b, `S-${tag}-04-turn-y`), 'rot', await viewRot(b));
    await b.drag(cx, cy - 70, cx, cy + 70, { steps: 30, pause: 30 });
    await sleep(900);
    log(tag, '05', await shot(b, `S-${tag}-05-turn-x`), 'rot', await viewRot(b));
    await b.drag(cx - 100, cy, cx + 100, cy, { steps: 40, pause: 30, shift: true });
    await sleep(900);
    log(tag, '06', await shot(b, `S-${tag}-06-roll-z`), 'rot', await viewRot(b));

    // 07 type angles into the View fields
    const fields = await b.eval(`[...document.querySelectorAll('#viewPanel .scrub')].map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })`);
    const angles = ['-15', '-35', '0'];
    for (let i = 0; i < 3; i++) {
      await b.click(fields[i][0], fields[i][1]);
      await sleep(150);
      await b.type(angles[i]);
      await b.key('Enter');
      await sleep(300);
    }
    await sleep(900);
    log(tag, '07', await shot(b, `S-${tag}-07-typed-angles`), 'rot', await viewRot(b));

    // 08 select a part: click the boat sheet
    const boat = await sheetCentre(b, 'boat');
    if (boat) await b.click(boat.x, boat.y);
    await sleep(600);
    const sel = await b.eval('(() => { const s = window.__nb3.store.state.selection; const l = s && window.__nb3.store.layer(s); return l ? l.name : null; })()');
    log(tag, '08', await shot(b, `S-${tag}-08-selected`), 'clicked', boat, 'selected', sel);

    // 09 move it: Move tool (M), drag the selected sheet
    await b.key('m');
    await sleep(200);
    const t0 = await b.eval('JSON.stringify(window.__nb3.store.layer(window.__nb3.store.state.selection)?.t || null)');
    const c2 = sel ? await sheetCentre(b, sel) : null;
    if (c2) await b.drag(c2.x, c2.y, c2.x + 120, c2.y - 30, { steps: 30, pause: 25 });
    await sleep(700);
    const t1 = await b.eval('JSON.stringify(window.__nb3.store.layer(window.__nb3.store.state.selection)?.t || null)');
    log(tag, '09', await shot(b, `S-${tag}-09-moved`), 't before', t0, 'after', t1);

    // 10 Generate dialog, a prompt typed, not sent
    await b.clickOn('[data-act="generate"]');
    await sleep(500);
    await b.type('A paper-cut lighthouse on a cliff at dusk, boats in front, hills behind');
    await sleep(300);
    log(tag, '10', await shot(b, `S-${tag}-10-generate`));
    await b.key('Escape');
    await sleep(400);

    // 11 Split dialog as it opens, then after "Find the parts for me" (answered by the in-page fake)
    await b.clickOn('#topbar [data-act="split"]');
    await sleep(500);
    log(tag, '11', await shot(b, `S-${tag}-11-split-open`), 'focus', await b.eval('document.activeElement && (document.activeElement.className || document.activeElement.tagName)'));
    await b.clickOn('.modal [data-act="detect"]');
    await sleep(1500);
    log(tag, '11b', await shot(b, `S-${tag}-11b-split-found`));
    await b.key('Escape');
    await sleep(400);

    // 12 Rebuild dialog after the move
    await b.clickOn('#topbar [data-act="rebuild"]');
    await sleep(1500);
    log(tag, '12', await shot(b, `S-${tag}-12-rebuild`), 'list', await text(b, '.modal .changes, .modal .rebuild__nothing'),
      'focus', await b.eval('document.activeElement && (document.activeElement.className || document.activeElement.tagName)'));
    await b.key('Escape');
    await sleep(400);

    // 13 Export menu
    await b.clickOn('#topbar [data-act="export"]');
    await sleep(500);
    log(tag, '13', await shot(b, `S-${tag}-13-export`));
    await b.key('Escape');
    log(tag, 'page errors', b.errors.slice(0, 5));
    log(tag, 'fake calls', await b.eval('JSON.stringify(window.__fake.calls.map((c) => c.route + ":" + (c.purpose || "")))'));
  } finally {
    await b.close();
  }
}
await srv.stop();
log('story: calls.jsonl lines after', callLogLines(), '(before', before + ')');
