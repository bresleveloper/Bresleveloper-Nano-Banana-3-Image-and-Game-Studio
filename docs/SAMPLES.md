# SAMPLES — pictures to play with, free (15 Dec 2026, orchestrator)

Ariel, 15 Dec: "you have some initial images for me to play with". Samples cost nothing: they are files in `app/samples/` that the
studio opens through the same path as a dropped file (`actions.openFiles`). No model call.

## 1. What ships (owner: SAMPLES)
| id | name | what | from |
|---|---|---|---|
| `paper-theatre` | Paper theatre | the demo, 13 layers | `app/demo/paper-theatre.svg` (existing; not copied) |
| `lighthouse-layers` | Lighthouse bay, split by Nano Banana 3 | a real split: repainted background + sailboat, lighthouse, clouds as separate layers, each in its place | `build/checks/SMOKE-pics/04-split-answer-04-plate.*`, `04-split-answer-05/06/07-*-transparent.png` (real answers of the paid test of 14 Dec) |
| `lighthouse-flat` | Lighthouse bay, one picture | the same picture flat, one layer, ready for Split | `build/checks/SMOKE-pics/01-generate.jpg` |
| 2 or 3 new scenes | (names chosen by the worker) | layered SVG scenes drawn for the studio, 6–12 layers each, in the demo's flat paper-cut style, each layer a separate group the SVG importer turns into a layer, with clear depth (sky → far → near) | written by the worker |

- Formats: only what the importer already opens (layered SVG, PNG/JPG/WebP, `.nb3.json` project). The real split ships as a project
  file or a layered SVG with embedded pictures, whichever the importer reads with every layer in its right place (prove it).
- Size: all of `app/samples/` together under 4 MB. Pictures as WebP or JPG where there is no transparency, cut-outs cropped to their
  content (with their offset kept). One thumbnail per sample, `app/samples/thumbs/<id>.webp` (or .jpg), about 320 px wide.
- No image from `reference/` (not ours to publish) and nothing downloaded from the internet.

## 2. Code
`app/js/io/samples.js` (owner: SAMPLES):
```js
export const SAMPLES = [ { id, name, note /* one short line: "13 layers" */, file /* './samples/x.svg' or './demo/…' */, thumb } ];
export async function fetchSample(id)   // → File (name from the path, type from the extension); rejects 'That sample could not be loaded.'
```
`app/js/ui/dialog-samples.js` (owner: SAMPLES): `export function createSamples({ ctx })` → `{ open(), close() }`, built like the other
dialogs (`modal.js`). Title `Samples`. A grid of cards: thumbnail, name, note. A card is a button: `actions.openSample(id)`, then close.
Under the grid in `--c-text-3`: `Free: samples open on this computer, no call to Nano Banana 3.`

Wiring (owner: KEY-UI, who owns these files now):
- `ui/dialogs.js`: `createDialogs` also returns `samples: createSamples({ ctx })` (and `key`, docs/KEY.md).
- `main.js`: `actions.showSamples()` → `dialogs.samples.open()`; `actions.listSamples()` → `SAMPLES`;
  `actions.openSample(id)` → `fetchSample(id)` then exactly what `actions.openFiles([file])` does (busy label `Opening the sample…`).
  While `store.state.busy` is set it does nothing but toast `Wait for the running job to finish.` (kind info); the Samples cards, the
  empty-state `Open a sample` button and the top bar's `Samples…` item are disabled then (FIX-A2 A8).
- `ui/overlays.js`: the empty state gets a button `Open a sample`.
- `ui/topbar.js`: the Open button becomes a split control or gets a small menu with `Open a file…` and `Samples…` (follow DESIGN.md;
  the simplest that fits the top bar). Keyboard and existing proofs of the Open button must keep working.

The two files exist from the start as stubs written by the orchestrator (the demo only), so the wiring can be built at the same time.
