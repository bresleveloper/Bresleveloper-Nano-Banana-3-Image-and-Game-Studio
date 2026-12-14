// SMOKE-report-check2.mjs - screenshots of the report at the section anchors (own hidden Chrome).
import { launch } from '../tools/cdp.mjs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const HERE = dirname(fileURLToPath(import.meta.url));
const ids = process.argv.slice(2);
const b = await launch({ width: 1300, height: 900 });
try {
  await b.goto(pathToFileURL(join(HERE, 'SMOKE-report.html')).href, { waitFor: `document.readyState === 'complete'`, timeout: 60000 });
  await new Promise((r) => setTimeout(r, 1200));
  for (const spec of ids) {
    const [id, off] = spec.split('+');
    await b.eval(`(() => { const e = document.getElementById(${JSON.stringify(id)}); window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 10 + ${Number(off || 0)}); })()`);
    await new Promise((r) => setTimeout(r, 300));
    const f = join(HERE, 'SMOKE-work', 'report-shots', `a-${id}${off ? '+' + off : ''}.png`);
    await b.screenshot(f);
    console.log(f);
  }
} finally {
  await b.close();
}
