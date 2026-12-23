// QA-B2-6-reference.mjs — PLAN §7 item 6: our stage next to reference/nb3-layers-featured.jpg (read only) at a matching pose.
import { startPagesServer, openPage, openOut, sleep, SHOTS, fs, path, callLines, strip } from './QA-B2-lib.mjs';
const say = openOut('6-reference');
const before = callLines();
const srv = await startPagesServer();
const p = await openPage({ width: 1440, height: 900, name: 'ref', url: srv.base + 'nano-banana-studio/image-studio/index.html?fresh=1&nointro=1' });
const b = p.b; const ev = (s) => b.eval(s);
await ev('window.__nb3.stage.setInstant(true); true');
const r = await b.rect('#stageMount');
async function cap(name) { const d = await b.send('Page.captureScreenshot', { format: 'png', clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } }); const f = path.join(SHOTS, 'ref-' + name + '.png'); fs.writeFileSync(f, Buffer.from(d.data, 'base64')); say(name + ' ' + f); return f; }
const view = (v) => ev(`window.__nb3.store.setView(${JSON.stringify(v)}, { source: 'qa' }); window.__nb3.stage.renderNow(); true`);
const out = [];
try {
  await view({ stretch: 0.45, rot: { x: -6, y: -32, z: 0 }, showLabels: false }); await sleep(600);
  out.push(await cap('demo-names-off'));
  await view({ showLabels: true }); await sleep(400);
  out.push(await cap('demo-names-on'));
  await ev(`window.__nb3.actions.openSample('under-the-sea')`); await sleep(2200);
  await ev('window.__nb3.stage.setInstant(true); true');
  await view({ stretch: 0.45, rot: { x: -6, y: -32, z: 0 }, showLabels: false }); await sleep(600);
  out.push(await cap('sea-names-off'));
} catch (e) { say('!! ' + (e.stack || e)); }
await p.sync(); say('GUARD ref: ' + JSON.stringify(p.tally()));
await p.close(); await srv.close();
say('calls.jsonl before ' + before + ' after ' + callLines());
process.exit(0);
