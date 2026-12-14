// QA-B2-probe.mjs — small probes behind QA-B2 findings: slider drag back from 100 %, a slow orbit drag, picking a part.
import { launch, startServer, log, sleep, BASE } from './QA-B2-lib.mjs';
const srv = await startServer();
const b = await launch(1440, 900);
const E = (s) => b.eval(s);
try {
  await b.goto(BASE + '/?fresh=1&nointro=1', { waitFor: 'document.body.dataset.ready === "1"', timeout: 20000 });
  await sleep(500);
  const st = () => E('window.__nb3.store.state.view.stretch');
  let thumb = await b.rect('#dock .slider__thumb'); const track = await b.rect('#dock .slider__track'); const sl = await b.rect('#dock .slider');
  log('slider', sl, 'track', track, 'thumb', thumb);
  await b.drag(thumb.cx, thumb.cy, track.x + track.w + 4, thumb.cy, { steps: 20 }); await sleep(800);
  log('after drag right', await st());
  thumb = await b.rect('#dock .slider__thumb');
  await b.drag(thumb.cx, thumb.cy, track.x + track.w * 0.5, thumb.cy, { steps: 20 }); await sleep(800);
  log('after drag thumb to middle', await st(), 'thumb was', thumb);
  await b.drag(track.x + track.w, thumb.cy, track.x + track.w * 0.3, thumb.cy, { steps: 20 }); await sleep(800);
  log('after drag from track end to 30%', await st());
  // what is under the stage centre?
  const s = await b.rect('#stage');
  const cx = s.x + s.w * 0.5, cy = s.y + s.h * 0.45;
  log('element at centre', await E(`(() => { const e = document.elementFromPoint(${cx}, ${cy}); return e.tagName + '#' + e.id + '.' + e.className; })()`));
  const rot = () => E('JSON.stringify(window.__nb3.store.state.view.rot)');
  log('rot0', await rot());
  await b.drag(cx - 100, cy, cx + 100, cy, { steps: 40, pause: 30 }); await sleep(1500);
  log('rot after slow 200px horizontal drag', await rot());
  await b.drag(cx - 100, cy, cx + 100, cy, { steps: 12, pause: 12 }); await sleep(1500);
  log('rot after fast 200px horizontal drag', await rot());
  // pick: grid scan for the boat
  const hits = await E(`(() => { const st = window.__nb3.stage; const c = document.querySelector('#stageMount canvas').getBoundingClientRect(); const out = {};
    for (let y = 0; y < c.height; y += 4) for (let x = 0; x < c.width; x += 4) { const id = st._pickAt(x, y); if (id) { const n = window.__nb3.store.layer(id).name; (out[n] = out[n] || []).push([x + c.x, y + c.y]); } }
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.length])); })()`);
  log('pick counts flat', hits);
  await E(`window.__nb3.store.setView({ stretch: 0.27 }, { source: 'dock' })`); await b.key('2'); await sleep(1500);
  const h2 = await E(`(() => { const st = window.__nb3.stage; const c = document.querySelector('#stageMount canvas').getBoundingClientRect(); const out = {};
    for (let y = 0; y < c.height; y += 4) for (let x = 0; x < c.width; x += 4) { const id = st._pickAt(x, y); if (id) { const n = window.__nb3.store.layer(id).name; (out[n] = out[n] || []).push([x + c.x, y + c.y]); } }
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [v.length, v[v.length >> 1]]])); })()`);
  log('pick counts fan', h2);
  const boatBox = await E(`(() => { const l = window.__nb3.store.layers().find((x) => x.name === 'Boat'); return { box: l.box, t: l.t, kind: l.kind }; })()`);
  log('boat', boatBox);
} finally { await b.close(); await srv.stop(); }
