// QA-B2-2-motion.mjs — PLAN §7 item 2: motion as frame strips at 12 fps (one image per move).
// The page's own animation loop is stopped (requestAnimationFrame made a no-op) and the stage is stepped by hand,
// stage.advance(1/12) + renderNow() + one screenshot of the stage, so 12 fps is exact and nothing depends on this machine's speed.
// Served the GitHub-Pages way (static files under /<repo>/). 1440x900.
import { startPagesServer, openPage, openOut, sleep, SHOTS, ASSETS, strip, fs, path, callLines } from './QA-B2-lib.mjs';
const say = openOut('2-motion');
const before = callLines();
const srv = await startPagesServer();
const p = await openPage({ width: 1440, height: 900, name: 'motion' });
const b = p.b;
const FR = path.join(ASSETS, 'frames'); fs.rmSync(FR, { recursive: true, force: true }); fs.mkdirSync(FR, { recursive: true });
const DT = 1 / 12;
let stageRect = null;
async function frame(file) {
  const r = await b.send('Page.captureScreenshot', { format: 'png', clip: { x: stageRect.x, y: stageRect.y, width: stageRect.w, height: stageRect.h, scale: 1 } });
  fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
}
async function step() { await b.eval('(() => { const s = window.__nb3.stage; s.advance(1 / 12); s.renderNow(); return 1; })()'); await sleep(30); }
async function load(query) {
  await p.go(srv.base + 'nano-banana-studio/image-studio/index.html' + query);
  await sleep(800);
  stageRect = await b.rect('#stageMount');
  await b.eval('window.__nb3.stage.setInstant(false); window.__realRaf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0; true');
  await sleep(100);
}
async function unfreeze() { await b.eval('window.requestAnimationFrame = window.__realRaf; true'); }
const info = () => b.eval('JSON.stringify({ stretch: +window.__nb3.store.state.view.stretch.toFixed(3), rot: window.__nb3.store.state.view.rot })');
async function run(name, count, kick, perFrame, cols = 6, startRead = true) {
  const files = [], labels = [];
  say(`## ${name}`);
  if (startRead) { await step(); await step(); }
  await kick();
  for (let i = 0; i < count; i++) {
    const f = path.join(FR, `${name}-${String(i).padStart(2, '0')}.png`);
    if (perFrame) await perFrame(i);
    await step();
    await frame(f); files.push(f);
    const inf = JSON.parse(await info());
    labels.push(`#${i} ${(i * 83).toString()}ms s=${inf.stretch} y=${Math.round(inf.rot.y)}`);
    say(`   frame ${i}: ${JSON.stringify(inf)}`);
  }
  const out = path.join(SHOTS, `motion-${name}.png`);
  strip(files, labels, out, { cols, tile: '380x+2+2' });
  say('   strip: ' + out);
  return out;
}

try {
  // 1. the opening: flat -> three-quarter with the stretch opening (the intro move, stepped by hand)
  await load('?fresh=1&nointro=1');
  say('start: ' + await info());
  await run('01-opening', 22, async () => { await b.eval('window.__nb3.actions.playOpen(); true'); });
  say('end: ' + await info());
  // 2. slider 0 -> 100 %, from the flat front view (stretch written to the store the way the slider does, 4 % a frame)
  await load('?fresh=1&nointro=1&rot=-14,-38,0');
  say('slider start: ' + await info());
  await run('02-slider-0-100', 26, async () => {}, async (i) => { await b.eval(`window.__nb3.store.setView({ stretch: ${Math.min(1, i * 0.04)} }, { source: 'dock' }); true`); }, 7);
  // 3. the 60 % hand-over in detail: 50 % -> 70 % in 1 % steps, 2 frames per step is too slow to read; one frame per 1 %
  await load('?fresh=1&nointro=1&rot=-14,-38,0&stretch=0.5');
  await run('03-handover-50-70', 21, async () => {}, async (i) => { await b.eval(`window.__nb3.store.setView({ stretch: ${(0.5 + i * 0.01).toFixed(2)} }, { source: 'dock' }); true`); }, 7);
  // 4. each view preset, from the previous one (stretch 27 %, three-quarter start)
  await load('?fresh=1&nointro=1&stretch=0.27&rot=-14,-38,0');
  for (const [i, pre] of ['front', 'threeQuarter', 'right', 'top', 'back', 'front'].entries()) {
    await run(`04-preset-${i + 1}-${pre}`, 14, async () => { await b.eval(`window.__nb3.stage.setViewPreset(${JSON.stringify(pre)}); true`); }, null, 7);
  }
  await unfreeze();
} catch (e) { say('!! ' + (e.stack || e)); }
await p.sync();
say('console errors: ' + JSON.stringify(b.errors.filter((e) => !/404/.test(e))));
say('GUARD motion: ' + JSON.stringify(p.tally()));
await p.close(); await srv.close();
fs.rmSync(FR, { recursive: true, force: true });
say('calls.jsonl before ' + before + ' after ' + callLines());
process.exit(0);
