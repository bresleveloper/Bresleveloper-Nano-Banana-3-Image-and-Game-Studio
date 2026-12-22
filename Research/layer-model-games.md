# What games can a layer-aware image model make?

Model: Nano Banana 3 (`gemini-nano-banana-3`). Labels: **Fact** = linked source or measured in this project.
**Opinion** = our judgement. Costs and scores of the game ideas are opinion.

## 1. What the model really gives

### Facts from [Google's image generation documentation](https://aistudio.google.com/docs/image-generation.md.txt)
| Ability | Detail | Limit |
|---|---|---|
| Layer decomposition | One picture into **3 to 6** full-size PNG layers in one request; the hidden background is painted in | Untouched background pixels can shift. Complex splits can take minutes |
| Object segmentation | Cuts one or more objects out to transparent PNG | |
| True transparency | Creates and edits transparent PNG | PNG only |
| Layered SVG | One editable SVG plus a flat preview | One turn only. No layer count is stated |
| Mask editing | Changes only the white part of a mask | |
| Perception maps | Object masks, depth and surface direction, aligned to the picture | |
| References | Up to 14 pictures; likeness of up to 4 characters, fidelity of up to 10 objects | |
| Number of pictures | | May not return the exact number asked for |

Layer decomposition, true transparency, perception maps and mask editing are documented on Google's own `v1beta` API. **Do not assume they all work through OpenRouter.**

### Measured in this project (see [docs/NB3.md](../docs/NB3.md) and [HANDOFF.md](../HANDOFF.md))
- Through OpenRouter: one picture per call, about $0.04 at 1K, 8 to 12 s.
- Real transparency worked in 4 of 4 tries, and cut-outs landed at 0 px offset.

### About "16 layers"
We found no official statement of 16 layers. The documented number for raster layers is 3 to 6. Sixteen parts can still be reached:
1. **One sheet, cut by code.** Ask for a 4 x 4 or 5 x 3 sheet and cut along the grid. One call. Best for tiles and small objects.
2. **One call per part.** The studio already does this. Best for parts that must keep their place in a scene.
3. **Layered SVG.** Flat, graphic styles only. [A provider's guide](https://runware.ai/docs/models/google-gemini-nano-banana-3/guides/svg-output.md) says photographic texture is only approximated and some shapes may come back as bitmaps.

### Division of work (opinion)
- **Model:** looks, matching style, the hidden background, variants of the same picture.
- **Code:** rules, positions, hit areas, winning, levels, animation, light.
- Never let the model decide a rule. Measure what it painted (transparent area, box, openings) and reject it when wrong.
- Generate while **building** the game. Calls during play are slow, cost the player's money, and can fail.

## 2. Ranking

Build: 1 easy, 5 hard. Fun and fit with layers: 5 is best. The order weighs all three.

| Rank | Game | Build | Fun | Fit | Picture calls (rough) |
|---|---|---|---|---|---|
| 1 | Line up the layers | 2 | 4 | 5 | 6 to 8 per level |
| 2 | Living hide-and-find | 2 | 4 | 5 | 8 to 16 per scene |
| 3 | Trail turning (Sample 01) | 2 | 4 | 4 | 3 to 8 in all |
| 4 | Put it back | 2 | 4 | 5 | 8 to 14 per scene |
| 5 | What changed? | 1 | 3 | 5 | 2 to 6 per scene |
| 6 | Wake the winter | 2 | 3 | 5 | 2 per scene |
| 7 | Sliding maze | 3 | 4 | 3 | 3 to 6 in all |
| 8 | Creature mixer | 2 | 3 | 4 | 4 to 8 |
| 9 | Pop-up book adventure | 4 | 5 | 5 | 8 to 15 per page |
| 10 | Layered runner | 3 | 3 | 4 | 6 to 10 |
| 11 | Shadow theatre | 4 | 4 | 3 | 4 to 8 per level |
| 12 | Picture inside a picture | 5 | 5 | 4 | 15 or more |
| 13 | Paint director | 3 | 3 | 5 | 1 for every try |

## 3. The concepts

### 1. Line up the layers
- **Loop:** a scene hangs in space as separate sheets and looks like nonsense. Turn the view until everything falls into place: click, the picture comes alive.
- **Model:** one scene, its parts cut out, the filled background.
- **Code:** spreads the sheets in depth, scales each so that it fits from one secret angle, measures how near the view is, snaps at the end.
- **Difficulty:** low. The Image Studio already shows layers in 3D.
- **Fun:** a real "aha". Harder levels: two pictures from two angles, or sheets that also slide.
- **Watch for:** the secret angle must not be the opening view. Needs a nearness cue in light or sound.

### 2. Living hide-and-find
- **Loop:** find the hedgehog. Move the bush, open the log, lift the leaf; things react and hide other things.
- **Model:** a rich scene, movable covers, small animals, the background behind.
- **Code:** drag or tap, tests on the visible pixels, find list, small reactions, sounds.
- **Difficulty:** low; the content takes the time.
- **Fun:** high for children. [Hidden Folks](https://gamedeveloper.com/design/building-thousands-of-tiny-interactions-into-i-hidden-folks-i-) shows that small interactions and cheap sounds carry such a game, and that players then expect everything to react.
- **Watch for:** hidden things must be separate layers, never painted in, so the code knows where they are.

### 3. Trail turning (Sample 01)
- **Loop:** turn tiles until the trail joins; the animal runs.
- **Model:** a tile sheet from a template, character, goal, background.
- **Code:** all rules. See [game-design.md](game-design.md).
- **Difficulty:** low. **Fun:** depends on game feel and new ideas per level.
- **Reskins:** water to a flower, rails for a train, a river for a paper boat.

### 4. Put it back
- **Loop:** the wind blew a forest home apart. Drag each thing to where it belongs; it snaps in with a sound.
- **Model:** the finished scene, each object cut out, the empty scene.
- **Code:** knows each original place and size from the cut; scatter, snap, order.
- **Difficulty:** low, because the answer comes free from the cut.
- **Fun:** the pleasure of tidying. The makers of [A Little to the Left](https://www.gamedeveloper.com/design/the-methodical-catharsis-of-tidying-in-a-little-to-the-left) found that players got frustrated when they did not know where things belong, and used snapping to guide them.
- **Watch for:** accept any sensible place for things that look alike.

### 5. What changed?
- **Loop:** two pictures, five differences.
- **Model:** the scene, and a small edit in each of five known regions.
- **Code:** pastes each edited region onto the original, so everything else is identical; tap test by region.
- **Difficulty:** very low. **Fun:** familiar, medium.
- **Watch for:** never compare two whole generated pictures. The model may change things nobody planned.

### 6. Wake the winter
- **Loop:** rub the snow away and spring appears underneath; free the sleeping animals in the right order.
- **Model:** a scene, then the same scene repainted in another season.
- **Code:** two aligned pictures and a brush mask; goals and living details.
- **Difficulty:** low. **Fun:** strong first minute; needs goals to last.
- **Watch for:** misalignment shows at the edge of the brush. Use a soft edge and check the outlines.

### 7. Sliding maze
- **Loop:** push a row; the paths change; the mouse walks as far as it can.
- **Model:** tiles, characters, treasures.
- **Code:** row pushing, reachability, computer opponent or puzzle levels.
- **Difficulty:** medium. **Fun:** proven by [Labyrinth](https://en.wikipedia.org/wiki/Labyrinth_(board_game)); make our own rules, name and look.
- **Bonus:** reuses the tile sheet and path code of Sample 01.

### 8. Creature mixer
- **Loop:** combine a head, body, tail and feet; the new animal walks and makes its sound. Optional goal: "one that can swim".
- **Model:** animals in one fixed pose from a template, cut into matching parts.
- **Code:** joins at fixed points, simple movement, sound mix, album.
- **Difficulty:** low in code, medium in art. **Fun:** short but funny; a toy.
- **Watch for:** joints must match. The template must fix them.

### 9. Pop-up book adventure
- **Loop:** pull tabs and fold sheets to clear a way for the hero; each page is a puzzle.
- **Model:** paper-style layers per page, both states of moving parts.
- **Code:** folding sheets, page states, path for the hero.
- **Difficulty:** high: every page is hand designed. **Fun:** very high.
- **Reference:** Tengami is [described as a book where every action conceals and reveals](https://www.killscreen.com/uncovering-secrets-tengamis-folded-world.md).

### 10. Layered runner
- **Loop:** one tap to jump; collect nuts; the forest passes at several depths.
- **Model:** 4 to 6 background bands, obstacles, a few poses.
- **Code:** movement, collisions, repeating bands, difficulty.
- **Difficulty:** medium. **Fun:** depends on tuning, not on the model.
- **Watch for:** band ends must join; poses drift between pictures. Move one cut-out by code instead of asking for many frames.

### 11. Shadow theatre
- **Loop:** move cut-outs before a lamp until their joint shadow matches a shape.
- **Model:** the objects and the revealed scene.
- **Code:** projection from the outlines, match score, target shapes made from a known solution.
- **Difficulty:** medium to high; the score must feel fair. **Fun:** strong "aha".
- **Watch for:** make targets from the real outlines, not from a second picture.

### 12. Picture inside a picture
- **Loop:** move and stack framed scenes; a path in one continues in the next.
- **Model:** scenes that share a line at an agreed place.
- **Code:** panels, zoom, connections.
- **Difficulty:** very high: puzzle writing. **Fun:** very high.
- **Reference:** [Gorogoa](https://www.gamedeveloper.com/design/how-rigid-design-limitations-improved-i-gorogoa-i-s-puzzles), where puzzles rest on links between tiles, not inside one.

### 13. Paint director
- **Loop:** a task card says "make it a stormy night with three owls". Move layers, ask the model to repaint, get stars.
- **Model:** repaints during play.
- **Code:** task cards, before and after, checking.
- **Difficulty:** the interface is easy; fair judging is hard. **Fun:** closest to what makes this model special.
- **Watch for:** each try costs money and about ten seconds. Keep it as an optional mode with the player's own key and a clear price.

## 4. What to build next (opinion)

1. **Line up the layers** as Sample 02: it reuses the 3D sheets and shows best what "layers" mean.
2. **Put it back** or **Living hide-and-find** as Sample 03: both use the same drag, hit-test and snap code.
3. **Sliding maze** as a cheap second game from Sample 01's tiles.

## 5. What this means for the Game Studio (opinion)

Five templates would cover most of the list:

| Template | Games |
|---|---|
| Grid of tiles | trail, sliding maze, memory, sliding picture |
| Movable cut-outs on a scene | hide-and-find, put it back, creature mixer |
| Two aligned pictures | what changed, wake the winter |
| Sheets in depth | line up the layers, shadow theatre, pop-up book |
| Scrolling bands | runner |

The chat should first choose a template, then fill in theme, art and levels. The asset record of each picture should keep: prompt, template used, box in the scene, depth order, type (tile, cut-out, background, variant) and the result of its automatic check.

### Checks every generated asset needs
- Transparent where it should be; box not empty and not cut off.
- Place and size within a few pixels of the source scene.
- Tiles: openings at the side midpoints, in the right number.
- Variants: unchanged areas really unchanged, or restored by code from the original.
- One look by a person for style and for the content rule: animals, nature and objects only.

## 6. Not verified

- None of these ideas was prototyped or generated for this document.
- Picture-call numbers are estimates and leave out failed tries.
- Whether Google's one-request layer decomposition can be reached through OpenRouter. A small paid test would settle it.
- That moved objects get correct new shadows was not tested here. The documentation shows an object layer keeping its own contact shadow, which is a different thing.
