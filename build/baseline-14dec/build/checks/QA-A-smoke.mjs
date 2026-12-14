// Smoke test of the QA-A harness: server up, page up, guard in, a built document, a debugState, a screenshot.
import { ensureServer, openPage, openOut, say, j, installOpenHelper, SHOTS, join, urlInventory, round, serverPid } from './QA-A-lib.mjs';

openOut('smoke');
const srv = await ensureServer();
say('server ' + j({ base: srv.base, pid: srv.pid, reused: srv.reused, status: srv.status }));
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await installOpenHelper(page);
const probe = await b.eval(`({ ready: document.body.dataset.ready, nb3: Boolean(window.__nb3), qa: window.__qa, fake: Boolean(window.__fake), n: window.__nb3.stage.debugState().n, url: location.href })`);
say('probe ' + j(probe));
const n = await b.eval(`window.__qaOpen({ n: 8, w: 1200, h: 675, name: 'smoke doc' })`);
await b.eval(`window.__nb3.stage.setInstant(true); window.__nb3.store.setView({ stretch: 1, rot: { x: 0, y: 0, z: 0 } }, { source: 'qa' }); window.__nb3.stage.renderNow(); true`);
const d = await b.eval(`(() => { const d = window.__nb3.stage.debugState(); return { n: d.n, stretch: d.stretch, rot: d.rot, size: d.size, insets: d.insets, corners: d.sheets.map((s) => s.corners && s.corners.map((c) => [Math.round(c.x), Math.round(c.y)])), pos: d.sheets.map((s) => s.pos.map((v) => Math.round(v * 1000) / 1000)), target: d.sheets.map((s) => s.target.map((v) => Math.round(v * 1000) / 1000)) }; })()`);
say('built ' + n + ' layers; debugState ' + j(d).slice(0, 1500));
await b.screenshot(join(SHOTS, 'QA-A-smoke.png'));
const inv = urlInventory(page);
say('urls ' + j(inv));
const t = await page.close();
say('guard tally ' + j(t));
say('server pid ' + serverPid());
