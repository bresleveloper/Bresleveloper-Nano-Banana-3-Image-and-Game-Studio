# DEMO-ART — `nano-banana-studio/image-studio/demo/paper-theatre.svg` (S4)

The first thing the owner sees when the studio opens: this picture lies flat on the light
table, then opens into a deck of thirteen glass sheets. It has to look good **flat** (one
composed picture) and **pulled apart** (every sheet interesting on its own, with things that
were hidden behind nearer sheets now visible).

**Amendment, 14 Dec:** the stage is pure white, so every layer must also read **alone on
`#FFFFFF`**. The first build checked the layers on a lavender checker and the cream title
vanished on the real stage. A light part (the title, a pale sail) gets an outline in the
picture's own darkest colour with `paint-order="stroke"`: it melts into the dark sky when
the picture is flat and carries the part when its sheet stands alone.

## The picture

A harbour town at dusk as a **cut-paper theatre**: bold flat shapes, confident curves, a
warm-to-indigo evening palette, no outlines, no fussy detail. Think layered paper in a
shadow box, not clip-art. `viewBox="0 0 1600 1000"`, `width="1600" height="1000"`.

Palette (use these; small tints between them are fine): indigo `#2B2F77`, violet `#7B4FA3`,
coral `#F28C6B`, peach `#FFD9A0`, sun cream `#FFE9B8`, cloud pink `#F7B7A3` / `#E58FA0`,
hill purple `#6A4C93` / `#7E5AA8`, sea `#3D5A9E` → `#27306B`, night `#2B2140` / `#1C1530` /
`#151022`, terracotta `#E76F51`, sand `#F4A261`, ochre `#E9C46A`, rose `#D98880`, cream
`#F2E8CF`, teal `#2A9D8F`, palm green `#1F6F5C`, window light `#FFE38A`, bougainvillea
`#E63973` / `#FF5C8A` / `#C2185B`, banana `#FFD23F`.

Thirteen top-level layers, in this document order (first = farthest back). Each is ONE
top-level element with the given `id`:

| # | id | what | notes |
|---|---|---|---|
| 1 | `sky` | `<g>`: a full-frame rect, vertical gradient indigo (top) → violet (45%) → coral (78%) → peach (bottom); a dozen tiny stars in the top third | must cover the whole frame, fully opaque |
| 2 | `sun` | `<g>`: a cream disc r≈150 centred near (1080, 610) with two soft halo discs (r≈260 at 25% opacity, r≈360 at 12%) | its lower half is hidden by the hills and the sea when flat |
| 3 | `clouds` | `<g>`: three long flat cloud bands built from rounded capsules, pinks, at y≈240–430, different lengths; one crosses the top of the sun | |
| 4 | `far-hills` | `<g>`: a distant headland silhouette right across the frame (top edge y≈560–640, gentle bumps, purple gradient), with a tiny lighthouse near x≈1380 (cream tower, coral band, a lit dot) | runs down to y≈700 so the sea overlaps it |
| 5 | `sea` | `<g>`: a band from y=650 to the bottom, sea gradient, with five or six horizontal peach light streaks under the sun (rounded bars, 60–220 wide, 50–80% opacity) | |
| 6 | `boat` | `<g>`: a small sailboat near (520, 700): dark hull, mast, two triangular sails (cream, light sand), a tiny banana-yellow flag, a faint squashed reflection | |
| 7 | `town` | `<g>`: six or seven flat houses on the right shore from x≈930 to 1600, bases at y≈820, heights 140–330, mixed widths, palette colours; flat roofs, one teal dome, one tower with arched windows; small rounded windows, some lit, some dark; a dark quay strip under them to y≈860 | the biggest shape group — make the skyline rhythm good |
| 8 | `palms` | `<g>`: two palm trees — a tall one at x≈250 (curved dark trunk, seven frond shapes in two greens), a smaller one at x≈900 overlapping the town's left edge | fronds are single leaf shapes, not strokes |
| 9 | `wall` | `<g>`: a foreground stone wall along the bottom, y≈840 to 1000, a gently wavy top edge, darkest tones, a few lighter stone joints | |
| 10 | `bougainvillea` | `<g>`: flowering vines spilling over the wall at the bottom-left and bottom-right corners: clusters of round blossoms in the three pinks with a few green leaves | |
| 11 | `cat` | `<g>`: a black cat sitting on the wall near x≈1180 (body, head, two ears, a curled tail), one banana-yellow eye dot | small but clearly a cat |
| 12 | `birds` | `<g>`: five gulls as open "m" strokes (stroke night, width 4, round caps, no fill), scattered across the upper left and middle | |
| 13 | `title` | `<text>`: `Dusk, layer by layer` at x=80 y=130, `font-family="Segoe UI, Arial, sans-serif"`, `font-size="64"`, `font-weight="700"`, fill cream `#FFF3E0` | real live text, not outlines |

## Hard rules

- Plain SVG 1.1: `rect circle ellipse path polygon line text`, `linearGradient` /
  `radialGradient` in one top-level `<defs>`. **No** `filter`, `mask`, `clipPath`, `pattern`,
  `style` element, `class`, `use`, external references, scripts, or embedded images.
  Presentation attributes only.
- Exactly these 13 element children of the root after `<defs>`, in this order, with these ids.
- Nothing may stick out of the 1600×1000 frame by more than a few pixels.
- Layers must overlap in depth the way the notes say — that is what makes the pull-apart
  worth watching.
- Keep the file under 60 KB; paths with one decimal at most.

## How to check your own work

The dev server already serves `nano-banana-studio/image-studio/` at `http://127.0.0.1:4578/`. No visible browser, no
Playwright.

1. The whole picture: `node build/tools/shot.mjs png http://127.0.0.1:4578/demo/paper-theatre.svg build/checks/S4-flat.png 1600 1000 2000`
2. Every layer alone: write `nano-banana-studio/image-studio/dev/demo-sheet.html` — it fetches the SVG, and for each of
   the 13 layers draws a small SVG (same viewBox, the shared `<defs>`, only that layer) on a
   light checkerboard with its id under it, in a 5-column grid; marker
   `document.body.dataset.ready='1'` from a `setTimeout`. Shoot it at 1800×1300 to
   `build/checks/S4-layers.png`.
3. OPEN both PNGs with the Read tool and judge them like an art director: is the flat
   picture balanced and readable at a glance? is each layer a clean, deliberate shape? any
   lumpy curve, cramped spot, muddy colour, element that reads as a blob? Fix and re-shoot.
   At least three look-and-fix rounds.
4. `node -e` XML sanity is not needed: the screenshot proves it parses. Do confirm in your
   report: the 13 ids in order, the file size.

Report (final reply and `build/reports/S4.md`): the file size, the 13 ids, the two PNG
paths with one honest sentence each, what you changed in each round, anything you are not
happy with.
