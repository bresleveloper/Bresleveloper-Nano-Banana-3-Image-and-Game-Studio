// Scratch probe (S3): what does one row across an orange disc's edge look like after keying?
import { launch } from '../tools/cdp.mjs';
const b = await launch({ width: 900, height: 600 });
try {
  await b.goto('http://127.0.0.1:4578/dev/io-test.html', { waitFor: 'document.body.dataset.ready === "1"' });
  const rows = await b.eval(`(async () => {
    const R = await import('/js/io/raster.js');
    const K = await import('/js/nb3/keying.js');
    const mk = (w, h, f) => { const c = R.newCanvas(w, h); f(R.context2d(c)); return c; };
    const px = (c, x, y) => Array.from(R.context2d(c).getImageData(x, y, 1, 1).data);
    const cases = [['#d9482b', [12, 245, 9], 'green', 'orange on shifted green'], ['#3a2a20', [12, 245, 9], 'green', 'dark brown on shifted green'], ['#2a9d8f', [243, 10, 246], 'magenta', 'teal on shifted magenta']];
    const out = [];
    for (const [fill, bd, key, label] of cases) {
      const obj = mk(600, 600, (x) => { x.fillStyle = fill; x.beginPath(); x.arc(300, 300, 200, 0, Math.PI * 2); x.fill(); });
      const plate = mk(600, 600, (x) => { x.fillStyle = 'rgb(' + bd.join(',') + ')'; x.fillRect(0, 0, 600, 600); x.drawImage(obj, 0, 0); });
      const jpeg = await R.canvasFromDataURL(plate.toDataURL('image/jpeg', 0.85));
      const keyed = K.keyOut(jpeg, K.KEYS[key]);
      const bled = mk(600, 600, (x) => x.drawImage(keyed, 0, 0));
      R.bleedEdges(bled, 4);
      const rows = [];
      for (let x = 95; x <= 106; x++) rows.push({ x, truth: px(obj, x, 300), jpeg: px(jpeg, x, 300), keyed: px(keyed, x, 300), bled: px(bled, x, 300) });
      out.push({ label, rows });
    }
    return out;
  })()`);
  for (const c of rows) {
    console.log('\n' + c.label);
    console.log('  x   truth(rgba)        jpeg(rgb)       keyed(rgba)          keyed+bleed(rgba)');
    for (const r of c.rows) {
      const f = (a) => a.map((v) => String(v).padStart(3)).join(',');
      console.log(`  ${r.x}  ${f(r.truth)}   ${f(r.jpeg.slice(0, 3))}   ${f(r.keyed)}   ${f(r.bled)}`);
    }
  }
  console.log('errors', JSON.stringify(b.errors));
} finally {
  await b.close();
}
