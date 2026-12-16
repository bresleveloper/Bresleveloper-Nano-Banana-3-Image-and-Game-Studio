// QA-A: does the stage behind an open dialog still take the mouse wheel? (QA-A-keys2 K9 said yes, QA-A-keys3 K9b said no.)
// Opens the Generate dialog both ways (its button, and actions.showGenerate), then for a grid of points over the stage records
// what elementFromPoint finds and whether a wheel there changes the zoom. Also tries a drag and the Escape.
//   node build/checks/QA-A-dialogwheel.mjs
import { ensureServer, openPage, openOut, say, j, installOpenHelper, SHOTS, join, round, sleep, stopIfStarted } from './QA-A-lib.mjs';

openOut('dialogwheel');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await installOpenHelper(page);
const results = [];
const verdict = (name, pass, detail) => { results.push({ name, pass }); say(`${pass ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); };
async function fresh() {
  await b.eval(`(async () => { await window.__qaOpen({ n: 4, w: 1200, h: 675, name: 'wheel' }); const { store, stage } = window.__nb3; store.setView({ stretch: 0.6, rot: { x: 0, y: 0, z: 0 }, zoom: 1, pan: { x: 0, y: 0 }, spin: false }, { source: 'qa' }); stage.rig.cancelMotion(); store.setTool('orbit'); return true; })()`);
  await sleep(400);
}
for (const how of ['button', 'actions.showGenerate']) {
  say(`\n== Generate dialog opened by ${how}`);
  await fresh();
  if (how === 'button') { const g = await b.rect('[data-act="generate"]'); await b.click(g.cx, g.cy); } else await b.eval('window.__nb3.actions.showGenerate(); true');
  await sleep(500);
  const modal = await b.eval(`document.body.classList.contains('has-modal')`);
  const box = await b.eval(`(() => { const d = document.querySelector('#modalRoot .dialog, #modalRoot [role="dialog"], [role="dialog"]'); const r = d && d.getBoundingClientRect(); return r ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null; })()`);
  const cr = await b.rect('#stageMount canvas');
  say(`  has-modal ${modal}; dialog box ${j(box)}; canvas ${j([cr.x, cr.y, cr.w, cr.h])}`);
  const grid = [];
  for (const fy of [0.15, 0.5, 0.85]) for (const fx of [0.08, 0.2, 0.5, 0.8, 0.95]) {
    const x = Math.round(cr.x + cr.w * fx), y = Math.round(cr.y + cr.h * fy);
    const el = await b.eval(`(() => { const e = document.elementFromPoint(${x}, ${y}); return e ? e.tagName + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ')[0] : '') : null; })()`);
    const z0 = await b.eval('window.__nb3.store.state.view.zoom');
    await b.wheel(x, y, -400);
    await sleep(250);
    const z1 = await b.eval('window.__nb3.store.state.view.zoom');
    grid.push({ x, y, el, zoomed: Math.abs(z1 - z0) > 1e-6, z0: round(z0, 3), z1: round(z1, 3) });
  }
  for (const g of grid) say(`  (${g.x},${g.y}) top element ${g.el}; wheel changed zoom ${g.zoomed} (${g.z0} -> ${g.z1})`);
  const rot0 = await b.eval('JSON.stringify(window.__nb3.store.state.view.rot)');
  await b.drag(cr.x + cr.w * 0.2, cr.y + cr.h * 0.5, cr.x + cr.w * 0.2 + 200, cr.y + cr.h * 0.5 + 40);
  await sleep(250);
  const rot1 = await b.eval('JSON.stringify(window.__nb3.store.state.view.rot)');
  const still = await b.eval(`document.body.classList.contains('has-modal')`);
  const zoomedAt = grid.filter((g) => g.zoomed);
  if (zoomedAt.length) await b.screenshot(join(SHOTS, `QA-A-dialogwheel-${how === 'button' ? 'button' : 'action'}.png`));
  verdict(`wheel over the stage behind the Generate dialog (opened by ${how}) does nothing`, modal && zoomedAt.length === 0, `${zoomedAt.length} of ${grid.length} points zoomed the stage: ${j(zoomedAt.map((g) => [g.x, g.y, g.el]))}; drag rot ${rot0} -> ${rot1}; dialog still open ${still}`);
  await b.key('Escape');
  await sleep(300);
}
say('\nconsole errors: ' + j(b.errors.slice(0, 8)));
await page.close();
say(`\nRESULT dialogwheel: ${results.filter((r) => r.pass).length} pass, ${results.filter((r) => !r.pass).length} fail, of ${results.length}`);
stopIfStarted();
