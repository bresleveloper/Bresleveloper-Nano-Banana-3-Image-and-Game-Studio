# Art spike: can Nano Banana 3 paint a 5x3 path sheet that lines up?

## Verdict

**Yes, in this test.** Three painted sheets out of three had all 60 tile sides right (30 open, 30 closed) and every
opening within 2.3% of a cell from the middle of its side (11 px on a 480 px tile). The painting can be used as it
comes, behind an automatic check. Redrawing the trail edge in code is not needed and looks worse. Real transparency
works for sprites.

Three sheets in one style are a good sign, not a failure rate. Keep the check and the retry.

## Setup

- Model `google/gemini-nano-banana-3`, OpenRouter images endpoint.
- Level sheets: `resolution: "2K"`, `aspect_ratio: "16:9"`, one `input_references` picture (the template), no other
  field. Sprite: `resolution: "1K"`, `aspect_ratio: "1:1"`, `background: "transparent"`, no reference.
- Template: flat green rgb(76,124,58), flat tan rgb(228,192,132), trail 144 px wide (30% of a 480 px cell), straight
  pieces and quarter circles from side middle to side middle, running out to the left and right picture edges. No
  grid lines. v1 canvas 2752x1536; v2 and v3 canvas 2720x1530 (the size the model really returns), grid from (160,45).
- Trails (column, row; row 0 on top), all from bottom-left to top-right:
  - v1: `02 12 11 01 00 10 20 21 22 32 42 41 31 30 40`
  - v2: `02 01 00 10 11 12 22 21 20 30 31 32 42 41 40`
  - v3: `02 01 00 10 11 12 22 32 42 41 31 21 20 30 40`

**Thin cell borders: they would hurt, so they were left out.** The trail itself already fixes every position, and the
game draws its own gaps. A painted line has to be trimmed off every tile side, which loses the ground right at the cut
and breaks even the solved board; a line painted a few pixels off leaves a sliver on the neighbouring tile. This is
reasoning: a template with lines was not tried. It differs from the template proposed in `nano-banana.md` (thin white
lines, cut 1% inside them).

## Prompts, exactly as sent

Level sheet v3 (the one to use):

```text
The attached image is the exact layout plan of a game map, seen from straight above. Repaint it as a finished, beautiful picture and keep the layout exactly.

The trail: the tan band is a sandy dirt trail. Paint the trail exactly where the tan band is, with the same centre line, the same width everywhere, the same curves and straight parts, meeting the left edge and the right edge of the picture at the same heights. Do not move, bend, straighten, widen, narrow, shorten, extend or branch it. Do not add any other path, track or patch of bare earth. The sand is warm and pale, clearly lighter than everything around it, with fine grain and a few tiny pebbles, and no footprints or wheel tracks. Both sides of the trail look exactly alike: a clean edge with a very thin soft fringe of short grass, and no darker band, bank, rim or shadow along either side.

The ground: everything green is a forest floor: soft moss, short grass, fallen leaves, tiny pebbles, little twigs and small flat blossoms, all lying flat and seen exactly from above. Keep every object small and spread evenly over the whole picture. No big rocks, logs, stumps, bushes or tree crowns.

View and light: a strict top-down view, as in a photo taken from straight above: no perspective, no horizon, nothing drawn from the side. Completely flat, even light: no cast shadows, no light direction, no vignette; the corners and borders are as bright as the middle. The picture will be cut into square pieces that get turned around, so nothing may show which way is up.

Style: hand-painted storybook game art, rich, warm and calm.

No grid, no lines, no borders, no frame, no text, no numbers, no people, no animals, no buildings.
```

v2 is v3 with two differences: it has no `, and no footprints or wheel tracks`, and its ground sentence reads
`... short grass, fallen leaves, small pebbles, little twigs, and here and there a few small mushroom caps and little
blossoms, all seen exactly from above (round caps and flat blossoms, no visible stems, nothing standing up).`

Level sheet v1 (the first try):

```text
The attached image is the exact layout plan of a game map, seen from straight above. Repaint it as a finished, beautiful picture and keep the layout exactly.

The trail: the tan band is a sandy dirt trail. Paint the trail exactly where the tan band is, with the same centre line, the same width everywhere, the same curves and straight parts, meeting the left edge and the right edge of the picture at the same heights. Do not move, bend, straighten, widen, narrow, shorten, extend or branch it. Do not add any other path, track or patch of bare earth. The sand is warm and pale, clearly lighter than everything around it, with fine grain and a few tiny pebbles. Its two edges are clean and easy to see, with only a very thin soft fringe of short grass.

The ground: everything green is a forest floor: soft moss, short grass, fallen leaves, small pebbles, little twigs, tiny mushrooms and small flowers, all seen from directly above. Keep every object small and spread evenly over the whole picture. No big rocks, logs, stumps, bushes or tree crowns.

View and light: a strict top-down view, no perspective, no horizon, nothing drawn from the side. Soft, even, diffuse light from straight above: no cast shadows, no light direction, no vignette, no darker or lighter corners. The picture will be cut into square pieces that get turned around, so nothing may depend on which way is up.

Style: hand-painted storybook game art, rich, warm and calm.

No grid, no lines, no borders, no frame, no text, no numbers, no people, no animals, no buildings.
```

Squirrel:

```text
A cute cartoon squirrel for a gentle children's game: side view, facing right, the whole body visible from the tips of the ears to the end of its big fluffy tail, standing on its feet, friendly face, bright eyes, warm reddish-brown fur with a cream belly. Hand-painted storybook style with a clean soft outline and gentle even shading, warm colours. The squirrel is the only thing in the picture: no ground, no grass, no shadow, no other objects, no text. Fully transparent background.
```

## Calls and cost

| call | asked | came back | cost $ | time | thinking tokens |
|---|---|---|---|---|---|
| level v1 | 2K 16:9 | 2720x1530 JPEG, 3.8 MB | 0.0729 | 21 s | 2,703 |
| level v2 | 2K 16:9 | 2720x1530 JPEG, 2.7 MB | 0.0671 | 18 s | 1,930 |
| squirrel | 1K 1:1, transparent | 1024x1024 RGBA PNG, 2.0 MB | 0.0400 | 11 s | 834 |
| level v3 | 2K 16:9 | 2720x1530 JPEG, 2.7 MB | 0.0729 | 21 s | 2,703 |

Total: **$0.2529** (the job allowed $0.35). Image tokens: 1,680 for a 2K sheet, 1,120 for the 1K sprite.

## How it was measured

- The answer is mapped onto the template by fractions of the frame.
- Every pixel is classed trail or ground by two colour distributions learnt from the picture itself, where the template
  says trail and ground (Lab colour, 2 px blur, pebble-sized holes filled).
- Each side of each cell is read along the cut line. An open side must hold one stretch of trail covering the middle; a
  closed side none longer than 6% of the cell.
- Offset: centre of that stretch minus the middle of the side. Drift: sideways distance of the painted trail from the
  template's centre line, sampled every 6 px. All in percent of one cell.

## Measured

| | v1 | v2 | v3 |
|---|---|---|---|
| wrong tile sides, of 60 | 0 | 0 | 0 |
| tiles with exactly the right openings, of 15 | 15 | 15 | 15 |
| opening offset, mean / max | 0.60 / 2.29 | 0.53 / 1.46 | 0.45 / 1.25 |
| width at openings, min / mean / max (asked 30) | 25.4 / 28.2 / 30.0 | 25.6 / 27.7 / 29.0 | 25.4 / 27.9 / 29.8 |
| centre drift, mean / 95th / max | 0.76 / 2.19 / 3.54 | 0.69 / 1.67 / 2.71 | 0.66 / 1.77 / 2.71 |
| trail found on a closed side | none | none | none |
| best-fit grid shift x, y (px) | 1.3, 2.5 | -0.1, 4.8 | -0.3, 2.0 |
| trail's top edge darker than the other edges (of 255) | 15 | 7 | 9 |
| ground brightness, lightest tile / darkest | 1.14 | 1.11 | 1.11 |

The best-fit grid scale is within 0.3% of 1 on all three: no zoom, no crop. v1's 2752x1536 template was simply
stretched to 2720x1530, but draw at 2720x1530 anyway.

## Looking at the pictures

- **Beauty:** good. Hand-painted storybook ground, warm sand, soft grass fringe, one family of style across runs. It
  reads more as a sunny meadow than a forest floor; a darker leaf-litter mood would need other words (not tried).
- **Seams:** the solved board is the painting itself, so it has none. Scrambled, the openings meet well and the tiles
  look like one set. Small objects are cut at tile sides; the gaps hide it.
- **Width and drift:** the edge is organic, so width wanders between about 25% and 31%. Neither is visible without
  the overlay.
- **"No right way up" was only partly obeyed:** a darker rim along the top edge of the trail (weaker after the words
  changed, not gone); mushrooms drawn with stems in v1 and in v2, although v2 asked for caps without stems; a few stemmed
  flowers in v3, which has no mushrooms. Each is a faint hint of the right turn, not a blocker.
- **One case to know:** a straight tile turned 180 degrees still connects, but its offset is mirrored. The worst pair
  on v1 shows a step of 4% of a cell (19 px) at the cut.

## The alternative: code redraws the trail

Both were built from v1, the worst sheet, with no paid call.

| variant | largest opening offset | look |
|---|---|---|
| as painted | 2.29% | best |
| B, snap the openings: warp the painting only near each cell side (largest move 18 px, 3.8% of a cell) | 0.10% | cannot be told from the painting; removes the step at turned straight tiles |
| A, exact template mask: the painting used only as texture | 0.10% | clearly worse: hard vector edge, grass fringe cut away, loose blades left behind, smudges where texture was mirrored in |

**B (or the painting as it is) beats A.** A buys accuracy nobody can see and loses the hand-painted edge. As a last
resort after failed retries it keeps a level playable, but another try for $0.07 is the better answer.

## Sprite transparency

`background: "transparent"` gave a real alpha channel: all four corners alpha 0, 60.4% of pixels fully transparent,
38.1% fully opaque, 1.0% soft edge. No halo on magenta or on a dark ground; whiskers kept. There were 15 tiny stray
blobs (0.01% of the opaque area) to remove in code. The key-colour fallback was not needed, so it was not tested here.

## Recommended production pipeline

**Level sheet**

1. Code draws the template: 2720x1530, 15 square cells of 480 px from (160,45), flat green and tan, trail 30% of a cell
   (it comes out about 28%; 32% in the template should give 30%, not tried), no grid lines.
2. One call: 2K, 16:9, the template as the only reference, prompt v3. About $0.07 and 20 s.
3. Check in code: all 60 sides right and no opening more than 3% off. If not, paint again, at most twice.
4. Optional and free: snap the openings (variant B).
5. Cut 15 squares by fractions of the frame and ship as WebP (the whole sheet at quality 85 is about 530 KB).
6. In the game: a tile is right when its openings match, not its angle (a straight tile fits two ways). On the win,
   turn any 180-degree straight tiles back, so the last picture is exactly the painting. The game draws gaps and frames.

**Sprites**

1. 1K, 1:1, `background: "transparent"`, words saying it is the only thing in the picture. About $0.04 and 11 s.
2. Check in code: corners alpha 0 and at least 5% transparent; drop blobs under 0.1% of the picture; trim; scale to
   512 px (about 47 KB as WebP).
3. If no alpha comes back: a flat key colour and the studio's own keying.
4. For more poses, pass the first sprite back as a reference (not tried here).

## Not tested, and one limit for the level design

- Only templates where one trail fills all 15 cells. Dead ends, decoy pieces, blank tiles, crossings, other grid sizes
  and 1K sheets: not tried.
- **Only 8 such trails exist** from bottom-left to top-right on 5x3. Levels that get harder and stay varied need
  something more: decoy tiles, shorter trails, other start and goal cells, or a bigger grid.
- The check exists in Python only; the page version is not written. It relies on the trail being clearly lighter than
  the ground, so a night or snow theme would need it retuned.
- Nothing was run in a game or a browser. The judgement is from still pictures.

## Files (team folder `art/spike/`, not in the repo)

`gen/level-v1.jpg` to `level-v3.jpg`, `gen/squirrel-alpha.png`; `out/v3/overlay.jpg` (grid and offsets),
`out/v2/shuffled.jpg` (tiles turned at random), `out/v1-fix/compare.jpg` (painted, B, A),
`out/v1-fix/worst-seam.png`, `out/squirrel-on.jpg`. Scripts: `make_template.py`, `measure.py`, `compose.py`,
`evenness.py`, `turned.py`, `lib.py`.
