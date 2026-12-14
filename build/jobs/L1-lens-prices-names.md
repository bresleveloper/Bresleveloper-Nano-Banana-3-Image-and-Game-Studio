# L1 — lens 16°, real prices, tidy names, one store default (Haiku: transcribe, run, report)

First read `build/jobs/COMMON.md` (rules, the lock, the report format), then `docs/PLAN.md` section 3, features **A**, **D**
and **E**. The code for E is in the plan; the two helpers below are given here. You decide nothing: where this file says
"exactly", copy it.

## Files that are yours (edit only these)
- `app/js/store.js`
- `app/js/nb3/pipeline.js`: only the `PRICE` line, `generateDoc`, `detectParts`, and the new functions named below.
  Another worker will edit other parts of this file later, never at the same time as you.
- `app/js/main.js` and `app/js/ui/dock.js`: only if they hold a lens default of 30 (see A).
- `build/checks/F0-store.test.mjs`, `build/checks/S3-run.mjs`, `build/checks/S5-run.mjs`, `build/checks/S5-lib.mjs`,
  `build/checks/S5-sizes.mjs`, and any other `build/checks/S1-*`, `S6-*`, `P1-*` script (15 Dec: NOT `H1-check.mjs`, now owned by job KEY-S) whose expected figure changes
  because of A or D. NOT the `S2-*` scripts and NOT `app/dev/*`: another worker owns those and updates them.

## Do, in this order
**A. Lens 16°.**
1. `app/js/store.js`: the default `fov: 30` (about line 37) becomes `fov: 16`.
2. `grep` `app/js` for any other place that treats 30 as the lens default (a reset in `ui/dock.js`, a fallback in `main.js`):
   make it 16. Do NOT touch `app/dev/*` pages, and do not change a saved session's own lens.
3. Add to `build/checks/F0-store.test.mjs` one test in its own style: a new store's `state.view.fov` is 16.

**G0 (the store half of feature G).** `app/js/store.js` default `caps` (about line 45):
`caps: { openrouter: false, gemini: false, ffmpeg: false }` becomes
`caps: { openrouter: false, gemini: false, ffmpeg: false, previous: null }`. Add to `F0-store.test.mjs` one test:
a new store's `state.caps.previous` is `null`, and after `setCaps({ previous: 'x' })` it is `'x'`.

**D. Prices.** `app/js/nb3/pipeline.js` line 15, exactly:
`export const PRICE = { '1K': 0.05, '2K': 0.07, '4K': 0.135, detect: 0.002 };`
Then find every figure that a script in your list expects from the old prices (0.045, 0.065, 0.13, and sums of them, for example
a 3-part split at 1K was `$0.18` and now reads `$0.20`) and update it to the new figure. List each one old → new in the report.

**E. Tidy names.** In `app/js/nb3/pipeline.js`:
1. Add, exactly as in `docs/PLAN.md` feature E, the constant `JOINING` and the function `nameFromPrompt` (exported).
2. Add this exported helper right after it:
```js
/** Tidy the part names the model gave: single spaces, capital first Latin letter, at most 40 characters cut at a word, unique in the list. */
export function tidyPartNames(names) {
  const used = new Set();
  return names.map((raw) => {
    let name = tidy(raw);
    if (name.length > 40) { name = name.slice(0, 40); const cut = name.lastIndexOf(' '); if (cut > 0) name = name.slice(0, cut); }
    if (/^[a-z]/.test(name)) name = name.charAt(0).toUpperCase() + name.slice(1);
    if (!name) name = 'Part';
    let out = name;
    let k = 1;
    while (used.has(out.toLowerCase())) { k += 1; out = `${name} ${k}`; }
    used.add(out.toLowerCase());
    return out;
  });
}
```
3. `generateDoc`: `docFromImageDataURL(res.image, firstWords(prompt, 5) || 'Picture')` becomes
   `docFromImageDataURL(res.image, nameFromPrompt(prompt))`. If `firstWords` is then used nowhere, delete it.
4. `detectParts` becomes exactly:
```js
export async function detectParts(pictureCanvas) {
  const res = await requestDetect({ image: toSendable(pictureCanvas, 1024, true) });
  const list = Array.isArray(res.parts) ? res.parts : [];
  const names = tidyPartNames(list.map((p) => p && p.name));
  return { parts: list.map((p, i) => ({ ...p, name: names[i] })), background: res.background, cost: res.cost || 0 };
}
```
5. In `build/checks/S3-run.mjs` add, in its own style (read how its tests stub the server first):
   - a test that `nameFromPrompt` gives this table:
     `A flat paper-cut illustration: a lighthouse` → `A flat paper-cut illustration` · `red boat` → `Red boat` ·
     `A cat, sitting on the` → `A cat` · `Sun.` → `Sun` · `` (empty) → `Picture` · `סירה אדומה בים` → `סירה אדומה בים`;
   - a test that `detectParts` with a stubbed detect answer whose part names are `red sailboat`, `cloud`, `cloud` returns the names
     `Red sailboat`, `Cloud`, `Cloud 2`, and keeps each part's `description`;
   - a test that `generateDoc` names the document with the table's rule (stubbed image answer): prompt
     `A flat paper-cut illustration: a lighthouse` → `doc.name` (or the field the document keeps its name in) is
     `A flat paper-cut illustration`.

## Checks (take the lock first; release it when done)
Run one at a time and compare with the baseline in `build/reports/J00-baseline.md`:
`node build/tools/syntax-check.mjs`, F0-store, S5-store, H1-check, S3-run, S1-assert, S1-real, S1-edgeon, S6-run, S6-app,
P1-import, S5-sizes, then **S5-run once** (about 6 minutes, in the background) at the end. Every number must be at or above its
baseline with 0 failures, except the ones you added (report the new totals). If a script fails because of a price or lens
figure it expects, update the figure in the script (that is your job); if it fails for any other reason, do not fix it: report it.
Shoot one picture: the demo as it opens, 1440×900, no saved session, with `build/tools/shot.mjs`, saved as
`build/checks/L1-demo-open.png` (a Sonnet looks at it later; you do not judge it). Stop what you started and release the lock.
