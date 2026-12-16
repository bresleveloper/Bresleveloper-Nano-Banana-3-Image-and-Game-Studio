// QA-B2-look.mjs — PLAN.md §7 items 3, 4 and 6 at 1440×900: Hebrew names and prompts, white parts on the white stage
// (contrast measured), and the studio side by side with reference/nb3-layers-featured.jpg (read only).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, startServer, shot, clipShot, log, sleep, BASE, callLogLines, py, ROOT, OUT } from './QA-B2-lib.mjs';

const before = callLogLines();
const srv = await startServer();
const b = await launch(1440, 900);
const E = (s) => b.eval(s);
const png = async (clip) => (await b.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) })).data;
const L = (n) => `window.__nb3.store.layers().find((l) => l.name.toLowerCase() === ${JSON.stringify(n.toLowerCase())})`;

async function renameRow(oldName, newName) {
  const r = await E(`(() => { const id = ${L(oldName)}?.id; const row = id && document.querySelector('.lrow[data-id="' + id + '"] .lrow__name'); if (!row) return null; row.scrollIntoView({ block: 'nearest' }); const q = row.getBoundingClientRect(); return [q.x + 20, q.y + q.height / 2]; })()`);
  if (!r) return false;
  await b.click(r[0], r[1], { count: 2 });
  await sleep(250);
  await E(`(() => { const i = document.querySelector('.lrow__rename'); if (i) i.select(); })()`);
  await b.type(newName);
  await b.key('Enter');
  await sleep(250);
  return true;
}

// contrast of a part against what is behind it: two shots, the part at opacity 1 and 0, same layout
const CONTRAST = `
import sys, json, base64, io
import numpy as np
from PIL import Image
d = json.load(sys.stdin)
a = np.asarray(Image.open(io.BytesIO(base64.b64decode(d['with']))).convert('RGB')).astype(float)
b = np.asarray(Image.open(io.BytesIO(base64.b64decode(d['without']))).convert('RGB')).astype(float)
diff = np.abs(a - b).sum(axis=2)
m = diff > 6
def lum(x):
    c = x / 255.0
    c = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    return 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]
la, lb = lum(a[m]), lum(b[m])
ratio = (np.maximum(la, lb) + 0.05) / (np.minimum(la, lb) + 0.05)
de = np.sqrt(((a[m] - b[m]) ** 2).sum(axis=1))
out = {'pixels': int(m.sum())}
if m.sum():
    out.update({'part_rgb_median': [int(v) for v in np.median(a[m], axis=0)], 'behind_rgb_median': [int(v) for v in np.median(b[m], axis=0)],
      'contrast_median': round(float(np.median(ratio)), 3), 'contrast_p90': round(float(np.percentile(ratio, 90)), 3),
      'share_below_1.1': round(float((ratio < 1.1).mean()), 3), 'rgb_distance_median': round(float(np.median(de)), 1)})
print(json.dumps(out))
`;
async function measure(name, layerExpr) {
  const st = await b.rect('#stage');
  const clip = { x: st.x, y: st.y, width: st.w, height: st.h };
  await E(`window.__nb3.store.updateLayer(${layerExpr}.id, { t: { opacity: 1 } }, { label: 'qa' }); window.__nb3.stage.renderNow()`);
  await sleep(400);
  const withP = await png(clip);
  await E(`window.__nb3.store.updateLayer(${layerExpr}.id, { t: { opacity: 0 } }, { label: 'qa' }); window.__nb3.stage.renderNow()`);
  await sleep(400);
  const without = await png(clip);
  await E(`window.__nb3.store.updateLayer(${layerExpr}.id, { t: { opacity: 1 } }, { label: 'qa' }); window.__nb3.stage.renderNow()`);
  await sleep(300);
  const res = py(CONTRAST, { with: withP, without });
  log('W ' + name, res);
  return res;
}

try {
  await b.goto(BASE + '/?fresh=1&nointro=1', { waitFor: 'document.body.dataset.ready === "1"', timeout: 20000 });
  await sleep(500);
  await E(`window.__nb3.store.setView({ stretch: 0.5 }, { source: 'dock' })`);
  await b.key('2');
  await sleep(1500);

  // ---- item 3: Hebrew
  await renameRow('boat', 'סירה');
  await renameRow('town', 'Town עיר 2');
  await renameRow('palms', 'דקלים ליד הים בערב');
  await renameRow('sun', 'שמש (Sun)');
  const nameBtn = await b.rect('#topbar .docname');
  await b.click(nameBtn.cx, nameBtn.cy);
  await sleep(250);
  await b.type('תיאטרון נייר – Paper theatre 2');
  await b.key('Enter');
  await sleep(600);
  log('H-01', await shot(b, 'H-01-hebrew-names-panel-and-tags'), 'names', await E('window.__nb3.store.layers().map((l) => l.name)'), 'doc', await E('window.__nb3.store.state.doc.name'));
  await E(`window.__nb3.store.select(${L('דקלים ליד הים בערב')}.id)`);
  await sleep(500);
  log('H-02', await shot(b, 'H-02-hebrew-selected'));
  await b.clickOn('#topbar [data-act="generate"]');
  await sleep(400);
  await b.type('מגדלור על צוק בשקיעה, סירות בחזית ו-hills behind, בסגנון paper-cut');
  await sleep(300);
  log('H-03', await shot(b, 'H-03-generate-hebrew-prompt'));
  await b.clickOn('.modal [data-act="submit"]');
  await b.waitFor(`!document.querySelector('.modal')`, 15000);
  await sleep(1200);
  log('H-04', await clipShot(b, 'H-04-hebrew-doc-title', { x: 0, y: 0, width: 760, height: 48 }, 2), 'doc', await E('window.__nb3.store.state.doc.name'), 'layer', await E('window.__nb3.store.layers()[0].name'));
  await b.clickOn('#topbar [data-act="split"]');
  await sleep(500);
  await b.clickOn('.modal [data-act="add-part"]');
  await sleep(200);
  await b.type('סירה אדומה');
  await b.key('Enter');
  await b.type('הסירה האדומה בצד שמאל, near the bottom');
  await sleep(300);
  log('H-05', await shot(b, 'H-05-split-hebrew-part'));
  await b.key('Escape');
  await sleep(500);

  // ---- item 4: white parts on the white stage
  await b.goto(BASE + '/?fresh=1&nointro=1', { waitFor: 'document.body.dataset.ready === "1"', timeout: 20000 });
  await sleep(500);
  // a white cut-out like one cut from a real picture: pure white with a faint grey shade and a soft edge
  await E(`(async () => {
    const c = document.createElement('canvas'); c.width = 900; c.height = 600; const g = c.getContext('2d');
    g.filter = 'blur(1.5px)';
    const blob = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
    g.fillStyle = '#FFFFFF'; [[300, 300, 110], [420, 250, 140], [560, 300, 120], [430, 340, 120]].forEach((a) => blob(...a));
    g.filter = 'none'; g.fillStyle = 'rgba(200,205,215,0.35)'; g.fillRect(230, 360, 440, 40);
    const file = new File([await new Promise((r) => c.toBlob(r, 'image/png'))], 'White cloud.png', { type: 'image/png' });
    await window.__nb3.actions.addLayerFiles([file]);
  })()`);
  await sleep(800);
  log('white layer', await E('window.__nb3.store.layers().map((l) => l.name)'));
  const cloudName = await E('window.__nb3.store.layers()[window.__nb3.store.layers().length - 1].name');
  for (const [label, stretch, key] of [['all-the-way-front', 1, '1'], ['fan-three-quarter', 0.4, '2']]) {
    await E(`window.__nb3.store.setView({ stretch: ${stretch} }, { source: 'dock' })`);
    await b.key(key);
    await sleep(1800);
    log('W-' + label, await shot(b, 'W-' + label));
    await measure(label + ' demo clouds', L('clouds'));
    await measure(label + ' demo sun', L('sun'));
    await measure(label + ' white cut-out', L(cloudName));
  }
  await E(`window.__nb3.store.setView({ stageTheme: 'dark' }, { source: 'dock' })`);
  await sleep(800);
  log('W-dark', await shot(b, 'W-fan-three-quarter-darkroom'));
  await measure('darkroom fan white cut-out', L(cloudName));
  await E(`window.__nb3.store.setView({ stageTheme: 'light' }, { source: 'dock' })`);

  // ---- item 6: side by side with the reference
  await b.goto(BASE + '/?fresh=1', { waitFor: 'document.body.dataset.ready === "1"', timeout: 25000 });
  await sleep(1500);
  const st = await b.rect('#stage');
  const clip = { x: st.x, y: st.y, width: st.w, height: st.h };
  const asOpened = await png(clip);
  log('R as opened view', await E('JSON.stringify(window.__nb3.store.state.view)'));
  await E(`window.__nb3.store.setView({ stretch: 0.6, showLabels: false }, { source: 'dock' })`);
  await b.key('2');
  await sleep(2000);
  const fan = await png(clip);
  const ref = readFileSync(join(ROOT, 'reference', 'nb3-layers-featured.jpg')).toString('base64');
  const SIDE = `
import sys, json, base64, io
from PIL import Image, ImageDraw
d = json.load(sys.stdin)
ims = [Image.open(io.BytesIO(base64.b64decode(x))).convert('RGB') for x in d['ims']]
H = 560
ims = [im.resize((round(im.width * H / im.height), H)) for im in ims]
W = sum(im.width for im in ims) + 8 * (len(ims) + 1)
out = Image.new('RGB', (W, H + 30), (40, 42, 48)); dr = ImageDraw.Draw(out); x = 8
for im, lab in zip(ims, d['labels']):
    out.paste(im, (x, 26)); dr.text((x, 6), lab, fill=(255, 210, 63)); x += im.width + 8
out.save(d['out'], optimize=True); print(json.dumps(out.size))
`;
  py(SIDE, { ims: [ref, asOpened], labels: ['reference/nb3-layers-featured.jpg', 'NB3 Studio: the demo as it opens (fresh start, 1440x900 stage)'], out: join(OUT, 'R-01-reference-vs-opened.png') });
  py(SIDE, { ims: [ref, fan], labels: ['reference/nb3-layers-featured.jpg', 'NB3 Studio: three-quarter (-14, -38, 0), 60 %, names off'], out: join(OUT, 'R-02-reference-vs-fan60.png') });
  log('R-01/R-02 written');
  log('page errors', b.errors.slice(0, 5));
} finally {
  await b.close();
  await srv.stop();
  log('look: calls.jsonl lines', callLogLines(), '(before', before + ')');
}
