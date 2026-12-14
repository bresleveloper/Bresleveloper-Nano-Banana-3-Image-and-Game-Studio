// SMOKE-report-check.mjs - opens SMOKE-report.html in a hidden Chrome of its own, checks images and takes viewport screenshots.
import { launch } from '../tools/cdp.mjs';
import { pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const b = await launch({ width: 1300, height: 900 });
try {
  await b.goto(pathToFileURL(join(HERE, 'SMOKE-report.html')).href, { waitFor: `document.readyState === 'complete'`, timeout: 60000 });
  await new Promise((r) => setTimeout(r, 1500));
  const info = await b.eval(`(() => {
    const imgs = [...document.images];
    return { count: imgs.length, broken: imgs.filter((i) => !(i.complete && i.naturalWidth > 0)).length, height: document.documentElement.scrollHeight,
      external: imgs.filter((i) => !i.src.startsWith('data:')).length,
      links: [...document.querySelectorAll('link[href], script[src]')].length };
  })()`);
  console.log(JSON.stringify(info));
  const H = info.height;
  const step = 900;
  let n = 0;
  for (let y = 0; y < H && n < 40; y += step * 3) {
    await b.eval(`window.scrollTo(0, ${y})`);
    await new Promise((r) => setTimeout(r, 250));
    await b.screenshot(join(HERE, 'SMOKE-work', 'report-shots', 'r' + String(n).padStart(2, '0') + '.png'));
    n++;
  }
  console.log('screens', n, 'pageHeight', H);
} finally {
  await b.close();
}
