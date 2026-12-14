// run from the nb3-studio folder: node build/checks/CDP-selfcheck.mjs
import { launch } from '../tools/cdp.mjs';

const b = await launch({ width: 800, height: 600 });
try {
  await b.goto('http://127.0.0.1:4578/dev/webgl-probe.html');
  await b.waitFor('document.body.dataset.webgl !== undefined', 8000).catch(() => {});
  console.log('webgl', await b.eval('document.body.dataset.webgl || "missing"'), await b.eval('document.body.dataset.gl || ""'));
  console.log('frames-in-500ms', await b.eval('new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 500) r(n); else requestAnimationFrame(f); }; requestAnimationFrame(f); })'));
  console.log('size', JSON.stringify(await b.eval('({ w: innerWidth, h: innerHeight, dpr: devicePixelRatio })')));
  await b.eval('window.__ev = []; for (const t of ["pointerdown", "pointermove", "pointerup", "wheel", "keydown", "contextmenu", "dblclick"]) window.addEventListener(t, (e) => window.__ev.push([t, Math.round(e.clientX || 0), Math.round(e.clientY || 0), e.button === undefined ? "" : e.button, e.shiftKey, e.ctrlKey, e.key || ""].join(":")), true); true');
  await b.drag(100, 100, 300, 200, { steps: 4, shift: true });
  await b.wheel(200, 200, -120);
  await b.key('o');
  await b.key('z', { ctrl: true });
  await b.key('z', { ctrl: true, shift: true });
  await b.key('Delete');
  await b.key('?', { shift: true });
  await b.click(50, 50, { button: 'right' });
  await b.click(400, 300, { count: 2 });
  await b.sleep(100);
  const ev = await b.eval('window.__ev');
  for (const line of ev) console.log('  ' + line);
  console.log('event-count', ev.length);
  console.log(await b.screenshot('build/checks/CDP-probe.png'));
  console.log('errors', JSON.stringify(b.errors));
} finally {
  await b.close();
}
console.log('CDP_SELFCHECK_DONE');
