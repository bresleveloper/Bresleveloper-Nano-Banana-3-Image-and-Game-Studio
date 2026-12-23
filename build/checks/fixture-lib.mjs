// fixture-lib.mjs — the paper theatre of the checks: the 13-layer picture they work on, whatever the first load is. It is
// the product's own demo file, nano-banana-studio/image-studio/demo/paper-theatre.svg. It imports no product code: the pages do that themselves.
//   openFixture(b, url)     the fixture as work this browser brings back: flat, with no intro (a seeded session)
//   openFixtureFile(b)      the fixture opened by the page's own actions.openFiles, so that it opens up
//   injectFixture(b)        window.__FIXTURE_SVG, for the pages that read the SVG themselves
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const FIXTURE_PATH = fileURLToPath(new URL('../../nano-banana-studio/image-studio/demo/paper-theatre.svg', import.meta.url));
export const FIXTURE_NAME = 'Paper theatre';
export const FIXTURE_TEXT = readFileSync(FIXTURE_PATH, 'utf8');
export const FLAT_VIEW = { stretch: 0, rot: { x: 0, y: 0, z: 0 }, zoom: 1, pan: { x: 0, y: 0 } };

const LAYERS = 13;
const COUNT = 'window.__nb3.store.layers().length';
const wrongCount = (n) => new Error(`fixture: expected ${LAYERS} layers, got ${n}`);

/** The same address without its `fresh` and `demo` parameters. */
export function fixtureUrl(url) {
  const u = new URL(url);
  u.searchParams.delete('fresh');
  u.searchParams.delete('demo');
  return u.href;
}

/**
 * Loads an address of the studio and waits until that page is ready. A check never reads the page it is leaving.
 * @param {object} b a cdp.mjs browser.
 * @param {string} url the address.
 * @param {number} [timeout] ms for each wait.
 */
export async function navigateFresh(b, url, timeout = 20000) {
  let here = '';
  try { here = await b.eval('location.href'); } catch { /* nothing open yet */ }
  if (here && here.split('#')[0] === url.split('#')[0]) {
    // a change of the hash alone would be a same-document jump: go through a blank page so the studio really boots again
    await b.send('Page.navigate', { url: 'about:blank' });
    await b.waitFor('location.href === "about:blank" && document.readyState === "complete"', 10000);
  }
  try { await b.eval('window.__stale = true'); } catch { /* nothing open yet */ }
  await b.send('Page.navigate', { url });
  await b.waitFor('!window.__stale && document.readyState === "complete"', timeout);
  await b.waitFor('document.body.dataset.ready === "1"', timeout);
}

/**
 * Saves the fixture as this browser's session, so that a page of this address without `fresh` or `demo` brings it back.
 * It is done from a debug page (`stretch` is a state parameter), which never saves over it.
 * @param {object} b a cdp.mjs browser.
 * @param {string} url the address the check will open.
 * @param {object} [view] the view to save with it, over the debug page's own.
 */
export async function seedFixture(b, url, view = FLAT_VIEW) {
  const u = new URL(url);
  await navigateFresh(b, u.origin + u.pathname + '?fresh=1&stretch=0');
  const n = await b.eval(`(async () => {
    const { docFromSvgText } = await import(new URL('js/io/import.js', document.baseURI).href);
    const { saveSession } = await import(new URL('js/io/persist.js', document.baseURI).href);
    const doc = await docFromSvgText(${JSON.stringify(FIXTURE_TEXT)}, ${JSON.stringify(FIXTURE_NAME)});
    doc.meta.source = 'demo';
    await saveSession(doc, { ...window.__nb3.store.state.view, ...${JSON.stringify(view)}, spin: false });
    return doc.layers.length;
  })()`);
  if (n !== LAYERS) throw wrongCount(n);
}

/**
 * The fixture on the table as work brought back: flat, with no intro.
 * @param {object} b a cdp.mjs browser.
 * @param {string} url the address to open; its `fresh` and `demo` parameters are left out.
 */
export async function openFixture(b, url) {
  await seedFixture(b, url);
  await navigateFresh(b, fixtureUrl(url));
  const n = await b.eval(COUNT);
  if (n !== LAYERS) throw wrongCount(n);
}

/**
 * Opens the fixture as a file on the page that is loaded; the open-up starts by itself.
 * @param {object} b a cdp.mjs browser.
 * @param {{wait?: boolean}} [o] wait false: start the call and return at once, to sample the open-up while it runs.
 */
export async function openFixtureFile(b, { wait = true } = {}) {
  const open = `window.__nb3.actions.openFiles([new File([${JSON.stringify(FIXTURE_TEXT)}], 'paper-theatre.svg', { type: 'image/svg+xml' })])`;
  if (!wait) {
    await b.eval(`(() => { ${open}; return true; })()`);
    return;
  }
  // openFiles never rejects, so the count alone would pass a failed open over a table that already holds 13 layers
  const r = await b.eval(`(async () => { const before = window.__nb3.store.state.doc; await ${open}; return { replaced: window.__nb3.store.state.doc !== before, n: ${COUNT} }; })()`);
  if (!r.replaced) throw new Error('fixture: the file did not open, the table still holds the document from before');
  if (r.n !== LAYERS) throw wrongCount(r.n);
}

/** Every page loaded from here on holds the fixture's SVG text in window.__FIXTURE_SVG. */
export async function injectFixture(b) {
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__FIXTURE_SVG = ${JSON.stringify(FIXTURE_TEXT)};` });
}
