# Nano Banana 3 through OpenRouter, for the game art

Researched 22 Dec 2026. No paid call was made for this file. The model is two weeks old: expect the docs to move.

Marks: **[OR]** OpenRouter docs, **[G]** Google docs, **[M]** measured in this repo's own paid tests of 11 and 14 Dec
(`build/reports/SMOKE.md`, `_v1/build/reports/W4.md`), **[3P]** third party, **[O]** opinion.

## Recommendation in short [O]

- One endpoint, `POST /api/v1/images`, with the request shape already in `app/js/nb3/direct.js`.
- Tile sheet: code draws the 5x3 path layout, the model repaints it, code slices it and checks every tile edge.
- Character: all poses in one transparent 4:1 sheet. Single objects: `background: "transparent"`.
- Make the sample art once and commit it, so Sample 01 plays with no key and no cost.

## 1. The request

**Facts**

- `POST https://openrouter.ai/api/v1/images` (alias `/api/v1/images/generations`), `Authorization: Bearer <key>`, JSON
  body. [OR] [guide](https://openrouter.ai/docs/guides/overview/multimodal/image-generation),
  [reference](https://openrouter.ai/docs/api/api-reference/images/generate-an-image)
- What this model accepts, from the free
  [endpoint listing](https://openrouter.ai/api/v1/images/models/google/gemini-nano-banana-3/endpoints) (the same for both
  providers, Google Vertex and Google AI Studio):

| parameter | values |
|---|---|
| `model` | `google/gemini-nano-banana-3` |
| `prompt` | text |
| `resolution` | `1K`, `2K`, `4K`, `8K` |
| `aspect_ratio` | `1:1 1:4 1:8 2:3 3:2 3:4 4:1 4:3 4:5 5:4 8:1 9:16 16:9 21:9` (there is no `5:3`) |
| `background` | `auto`, `transparent`, `opaque` |
| `input_references` | 0 to 14 items `{ "type": "image_url", "image_url": { "url": "data:image/png;base64,..." } }` (https URLs too) |
| `n` | 1 only |

- Not listed for this model: `seed`, `output_format`, `quality`, `size`, and no thinking level. Google's own API answers
  400 to `seed` and `temperature`. [[G](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-nano-banana-3)]
  So a result cannot be reproduced.
- Of the Gemini image models on OpenRouter, only this one lists `background`
  ([model list](https://openrouter.ai/api/v1/images/models)).
- `HTTP-Referer` and `X-OpenRouter-Title` (old name `X-Title`, still accepted) are optional attribution headers.
  [[OR](https://openrouter.ai/docs/app-attribution)]
- `direct.js` sends at most 4 references; the model takes 14.

```json
{ "model": "google/gemini-nano-banana-3", "prompt": "...", "resolution": "2K", "aspect_ratio": "16:9",
  "background": "opaque",
  "input_references": [{ "type": "image_url", "image_url": { "url": "data:image/png;base64,..." } }] }
```

```json
{ "created": 0,
  "data": [{ "b64_json": "...", "media_type": "image/png" }],
  "usage": { "prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0, "cost": 0.0,
             "completion_tokens_details": { "reasoning_tokens": 0, "image_tokens": 1120 } } }
```

- Base64 is the default. `response_format: "url"` gives a signed link valid for 24 hours. [OR]
- [M] Opaque answers are JPEG (250 to 600 KB at 1K). Transparent answers are RGBA PNG (1.1 to 1.6 MB) carrying a `caBX`
  content-credentials chunk. Every image also has a SynthID watermark. [G]

## 2. Sizes and prices

| resolution | image tokens | image $ | 16:9 | 3:2 | 4:1 | 1:1 |
|---|---|---|---|---|---|---|
| 1K | 1,120 | 0.034 | 1344x756 | 1248x832 | 2048x512 | 1024x1024 |
| 2K | 1,680 | 0.050 | 2720x1530 | 2496x1664 | 4096x1024 | 2048x2048 |
| 4K | 3,780 | 0.113 | 5440x3060 | 4992x3328 | 8192x2048 | 4096x4096 |
| 8K | 11,340 | 0.340 | 10880x6120 | 9984x6656 | 16384x4096 | 8192x8192 |

[[G image guide](https://ai.google.dev/gemini-api/docs/image-generation)]

- Rates: $30 per 1M image output tokens, $7.50 per 1M text and thinking tokens, $1.50 per 1M input tokens (one reference
  picture is about 1,100 to 1,200 tokens). [[OR](https://openrouter.ai/google/gemini-nano-banana-3), G, and M agrees]
- [M] A 1K call costs $0.041 to $0.046, once $0.069 when the model thought long. 8 to 23 s usually, 43 s once.
- [3P] One 4K upscale came back smaller than the table
  ([write-up](https://rohitghumare.com/blog/nano-banana-3-in-practice/)). **Recommendation:** cut every answer by
  fractions of what arrived, never by fixed pixels.

## 3. Limits and errors

**Facts** [OR] ([guide](https://openrouter.ai/docs/guides/overview/multimodal/image-generation),
[limits](https://openrouter.ai/docs/api/reference/limits))

| status | meaning | the page should [O] |
|---|---|---|
| 400 | bad parameter, for example transparent with a JPEG output | show the message, no retry |
| 401 | key refused | ask for the key again |
| 402 | read `error.metadata.limit_source`: `openrouter_credits` (no balance) or `openrouter_in_flight_budget` (temporary) | no balance: stop. In flight: wait `Retry-After`, retry |
| 403 | `openrouter_key_limit`: the key's own spending cap is used up | say exactly that, stop |
| 413 | request too large | shrink the references |
| 429 | rate limit | wait `Retry-After` |
| 502, 524, 529 | provider failed, timed out, overloaded | offer a retry |

- A failed or cancelled generation is not billed. A call the page stopped waiting for may still finish and be charged
  (the studio already warns about this).
- Allow 300 s or more for big sizes [G]; the studio waits 330 s.

**Recommendation** [O]: `direct.js` and `server.js` read every 402 as "balance too low" and every 403 as "refused this
request". The Game Studio should read `limit_source` first.

## 4. Calls from the browser (CORS) and the key

**Facts**

- OpenRouter's docs say nothing about CORS. [3P] A check on 25 Sep 2026 got a preflight `204` with
  `access-control-allow-origin: *`, allowing `Authorization` and `Content-Type`
  ([issue](https://github.com/CorrelAid/formulaid/issues/31)); another project calls chat completions straight from a
  page ([wire-desk](https://github.com/haideriqbal/wire-desk)). Neither tested `/images`. **This repo has not verified
  it** (`docs/KEY.md`, `docs/questions.md`).
- OpenRouter advises a credit limit on every key, and keeping a key without one out of client-side code.
  [[OR](https://openrouter.ai/docs/api_reference/authentication)]
- A key in browser storage can be read by any script of the same origin. All project pages of one GitHub account share
  one origin.

**Recommendation** [O]: keep the direct route, and settle CORS first with the free "Check the key"
(`GET /api/v1/key`) from the published page. If a preflight fails, remove the `X-Title` header and try again. Tell users
to make a key with a limit. [OAuth PKCE](https://openrouter.ai/docs/guides/overview/auth/oauth) can replace pasting a
key later.

## 5. Prompting

**Rules for every prompt**

- [G] Say what you want rather than what you do not. For an edit, say what changes and what stays, and end with
  "Change nothing else". Give each reference a numbered role ("image 1 is the layout, image 2 is only the style").
  [[G prompting guide](https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-nano-banana)]
- [M] "Edit this picture ... exactly where it is now, at the same size" kept cut-outs within 0.5 px on a 1152 px picture.
- [M] A prompt that listed moves was carried out a second time (101 px drift). Never write moves, distances or anything
  that reads like a to-do list.
- [M] Hidden parts are invented, differently each time. Ask for whole objects.

### 5.1 Path tile sheet: 5x3, openings at the middle of each edge

**Recommendation** [O]: code owns the geometry, the model owns the paint.

1. Draw the template on a canvas of 2720x1530 (16:9 at 2K): 15 square cells of 510 px in the middle, 85 px plain side
   margins, thin white cell lines, flat green meadow, a flat tan band 0.34 of a cell wide from edge midpoint to edge
   midpoint (straight pieces and quarter circles).
2. Send it as the only reference, with `aspect_ratio: "16:9"`, `resolution: "2K"`, `background: "opaque"`.
3. Cut by fractions, about 1% inside each white line.
4. Check each tile: a small window at the middle of all four edges must show path where the template has an opening,
   meadow where it has none, and the path centred. On failure retry once, then paint the template's own path mask in
   code over textures taken from the answer.

Plan B if the precision disappoints: ask for two materials only (meadow, path) and draw all 15 tiles in code. Openings
are then exact by construction.

```text
Edit this picture. It is the layout of 15 square game tiles, 5 across and 3 down, seen straight from above:
green is meadow, tan is a dirt path, the thin white lines are tile borders.
Repaint it as a hand-painted storybook board game: short soft grass with a few tiny flowers on the green, packed sandy
earth with small flat pebbles on the tan, a slightly darker rim where the path meets the grass.
Keep the layout exactly. Every path stays where it is now, with the same width and curve, and reaches its tile border at
the same points. Every white line stays where it is. Add no path and remove none.
Soft, flat light from straight above and the same brightness in every tile, because each tile will be turned: only flat
ground details, nothing with a top or a bottom.
Same framing as the picture. No text, no numbers, no symbols, no people, no animals, no trees.
```

Not verified: restyling a flat template has not been tried with paid calls here. The [M] figures above are for edits
that keep the look.

### 5.2 One character in several poses

**Facts**

- The model keeps up to 4 characters and 10 objects consistent in one workflow [G]. Earlier results can be passed back
  as references, and a named character helps
  ([DeepMind guide](https://deepmind.google/models/nano-banana/prompt-guide/)).
- Google's [developer guide](https://aistudio.google.com/learn/nano-banana-3-developer-guide) passes a drawn alignment
  grid as a reference, asks to remove its lines, and gets a sprite sheet that can be sliced.
- [3P] Cells may not share a baseline and there is no reliable anchor
  ([Morphic](https://morphic.com/resources/how-to/game-art-sprites-nano-banana-3)).

**Recommendation** [O]: one call, one sheet: `aspect_ratio: "4:1"`, `1K` (four 512 px boxes),
`background: "transparent"`, image 1 a drawn guide of four boxes. Use two running poses and hop in code, not a long frame
cycle. Cut by box, trim at alpha 16, anchor at bottom centre, scale all poses by one factor, mirror in code to face left.
For a later pose pass this sheet back and say "the same squirrel as in image 1".

```text
Image 1 is only a layout guide: four equal boxes in one row. Draw the same small cartoon squirrel once in each box. It is
the same animal in all four: same face, same red-brown fur, cream belly, same size and proportions, same soft outline.
Hand-painted storybook style, seen from the side and slightly above, facing right.
From left to right: sitting and looking ahead; running with legs stretched out; running with legs tucked under; sitting
up, happily holding a hazelnut.
Feet on one common line, each pose centred with a generous margin. Remove the guide lines.
Transparent background, no ground, no drop shadow, no glow.
```

### 5.3 Single objects with real transparency

**Facts**

- `background: "transparent"` returns RGBA PNG [G]. [M] 4 of 4 calls gave real alpha, with clean soft edges of 1.2 to
  1.5 px and faint dust at alpha 1 to 15.
- [G] Do not write "checkerboard" or "white background" in the prompt. Treat alpha below 16 as empty. Check the lowest
  and highest alpha, since an RGBA PNG can be fully opaque. Describe partial transparency (glass, smoke) in words.

**Recommendation** [O]: use the API field; ask for no ground, shadow or glow and let the game draw the shadow. Keep the
colour key of `keying.js` as the fallback only ([M] it leaves a visible fringe).

```text
One whole hazel tree heavy with ripe hazelnut clusters, hand-painted storybook style, seen from the front and slightly
above, the trunk base visible, centred with a margin, soft even light.
Transparent background, no ground, no drop shadow, no glow. No people, no text.
```

### 5.4 Top-down textures without directional shadows

**Facts:** no official recipe was found. [3P] Texture guides agree on "top-down, flat lighting, no cast shadows, no
vignette".

**Recommendation** [O]: put it positively, leave out anything with an up direction (side-view plants, mushrooms,
footprints, arrows), and check in code: the mean brightness of the left and right strips, and of the top and bottom
strips, should match within a few percent.

```text
A ground texture for a board game, seen straight from above: short soft meadow grass with tiny flowers, hand-painted.
Soft light from everywhere, the same brightness in every part of the picture, only flat ground details, so it looks right
when turned in any direction. No cast shadows, no highlights from one side, no darkened corners.
```

## 6. Art for Sample 01: order and budget [O]

| picture | call | estimate |
|---|---|---|
| tile sheet | 16:9, 2K | $0.06 |
| squirrel sheet (tile sheet as style reference) | 4:1, 1K | $0.045 |
| nut tree (same style reference) | 3:4, 1K | $0.045 |
| backdrop, optional | 16:9, 2K | $0.06 |

With one retry each this stays under $0.45. Keep every answer that was paid for, and shrink the files (WebP or JPEG)
before committing them.
