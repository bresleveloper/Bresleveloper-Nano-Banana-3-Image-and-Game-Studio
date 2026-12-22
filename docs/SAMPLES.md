# SAMPLES — pictures to play with, free (22 Dec 2026)

A sample is a file the studio opens like a dropped file: a layered SVG, a saved project or a flat picture. Opening one
makes no model call. V0.1 first cut the list to two flat pictures; after his test the owner asked for the others back
("should have multiple test images"), and "Lighthouse bay, one picture" was taken out again in V0.2, so there are six.

## 1. What ships

| id | name | note | file | where it came from |
|---|---|---|---|---|
| `paper-theatre` | Paper theatre | 13 layers | `nano-banana-studio/image-studio/demo/paper-theatre.svg` | drawn for the studio (`docs/DEMO-ART.md`) |
| `lighthouse-layers` | Lighthouse bay, split by Nano Banana 3 | 4 layers, a real split | `nano-banana-studio/image-studio/samples/lighthouse-layers.nb3.json` | the real answers of the paid test of 14 Dec |
| `night-city` | Night city | 11 layers | `nano-banana-studio/image-studio/samples/night-city.svg` | drawn by `build/tools/make-samples.mjs` |
| `under-the-sea` | Under the sea | 11 layers | `nano-banana-studio/image-studio/samples/under-the-sea.svg` | the same script |
| `desert-caravan` | Desert caravan | 11 layers | `nano-banana-studio/image-studio/samples/desert-caravan.svg` | the same script |
| `example-2` | Jazz poster with a saxophone | A saxophone, the Eiffel Tower and the title Paris Jazz 2026; one layer, ready for Split | `nano-banana-studio/image-studio/samples/example-2.jpg` | copied from `_v1/sample/presets/poster.png`, bytes unchanged |

The first entry is the demo: the first visit opens it, and its layers then fan apart. The checks use the same file.

## 2. The list and the code

The list lives in `nano-banana-studio/image-studio/js/io/samples.js` (`SAMPLES`) and in `kavana/src/studio-sample.kav` (`var samples`), and the two
stay the same. The script names a file `./samples/…` and the Kavana source names it `nano-banana-studio/image-studio/samples/…`.

- `SAMPLES`: `{ id, name, note, file, thumb }` for each sample.
- `fetchSample(id)`: the sample as a `File` named after its entry. It rejects with `That sample could not be loaded.`
- `nano-banana-studio/image-studio/js/ui/dialog-samples.js`: the Samples dialog, three columns of cards, each with its thumbnail, name and note.
- `actions.showSamples()` opens the dialog, `actions.listSamples()` gives the list and `actions.openSample(id)` opens
  one as a new project under its name in the list. While a job runs, `openSample` only says
  `Wait for the running job to finish.`

## 3. Rules

- Each sample has a thumbnail, `nano-banana-studio/image-studio/samples/thumbs/<id>.webp`. The Jazz poster's card shows the picture itself.
- All of `nano-banana-studio/image-studio/samples/` together stays under 4 MB.
- A picture is copied, never re-encoded.
- A new Nano Banana 3 picture is a paid call and needs Ariel's word.
