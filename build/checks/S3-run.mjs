// run from the nb3-studio folder: node build/checks/S3-run.mjs
// Runs the S3 harness in headless Chrome (real clock), prints every result and saves screenshots.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { launch } from '../tools/cdp.mjs';

const url = 'http://127.0.0.1:4578/dev/io-test.html?run=1&stub=1';
const b = await launch({ width: 1440, height: 1100 });
let failed = 0;
try {
  await b.goto(url, { waitFor: 'document.body.dataset.ready === "1"', timeout: 180000 });
  const results = JSON.parse(await b.eval('document.body.dataset.results || "[]"'));
  for (const r of results) {
    console.log((r.pass ? 'ok   ' : 'FAIL ') + r.name + `  [${r.checks} checks]`);
    if (!r.pass) {
      failed++;
      console.log('       got  ' + JSON.stringify(r.got));
      console.log('       want ' + JSON.stringify(r.want));
      if (r.failedChecks && r.failedChecks.length) console.log('       failed checks: ' + r.failedChecks.join(' | '));
    }
    if (r.info) for (const line of r.info.split(' | ')) for (const l of line.split('\n')) console.log('       ' + l);
  }
  console.log(`${results.filter((r) => r.pass).length} of ${results.length} pass; the first 13 are the required tests`);
  console.log('summary line:', await b.eval('document.getElementById("summary").textContent'));
  console.log('page errors', JSON.stringify(b.errors));
  const dataError = await b.eval('document.body.dataset.error || ""');
  console.log('data-error', JSON.stringify(dataError));

  const full = await b.eval('Math.min(9000, document.documentElement.scrollHeight)');
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: full, deviceScaleFactor: 1, mobile: false });
  await b.sleep(300);
  console.log(await b.screenshot('build/checks/S3-results.png'));
  for (const [id, file] of [['card-1', 'S3-svg-five.png'], ['card-2', 'S3-svg-wrappers.png'], ['card-7', 'S3-keying.png'], ['card-12', 'S3-split.png'], ['card-14', 'S3-bleed.png']]) {
    const r = await b.rect('#' + id);
    if (!r) continue;
    const shot = await b.send('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: true,
      clip: { x: Math.max(0, r.x - 6), y: Math.max(0, r.y - 6), width: r.w + 12, height: r.h + 12, scale: 1 },
    });
    writeFileSync(resolve('build/checks/' + file), Buffer.from(shot.data, 'base64'));
    console.log(resolve('build/checks/' + file));
  }
} finally {
  await b.close();
}
process.exitCode = failed ? 1 : 0;
