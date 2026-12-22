# NB3 — server, Nano Banana 3 pipeline, import/export (H1 server · S3 client)

Read `CONTRACT.md` first. The upstream call shapes below were proven with real paid calls
on 11 Dec 2026 (`_v1/build/reports/W4.md`, `W5.md`); do not change them.

## 1. Facts (measured or documented — see §7 for the research record)

- Image model: `google/gemini-nano-banana-3` at `POST https://openrouter.ai/api/v1/images`.
  One picture per call (`n` is fixed at 1). 1K ≈ $0.040–0.045, 8–12 s. With nothing said
  about transparency the answer is **JPEG** — no alpha.
- Two ways to a cut-out (§3.2 uses both): **real alpha** — `background: 'transparent'` is a
  documented parameter for this model ("forces a transparent RGBA PNG background") but was
  never proven end to end; and the **key colour** — ask for a flat screen colour and key it
  out locally, proven on 11 Dec. The pipeline tries alpha first and falls back by itself.
- Detect model (lists the parts of a picture, JSON out): `google/gemini-3.5-flash-lite`
  ($0.30 in / $2.50 out per 1M tokens — about a fifth of a cent per call).
- The key: the page may send its own in the header `X-OpenRouter-Key` (docs/KEY.md; `pickKey` in `server.js`; the page's key wins), else the one in `Claude Movies\.env` (`OPENROUTER_API_KEY`). The server uses the first `.env` it
  finds in the studio folder, one folder above it, or in `..\Claude Movies\` (the studio has sat next
  to that folder since 14 Dec 2026). It never reaches the browser, a log line, or stdout.
- `GEMINI_API_KEY` is absent. The layered-SVG route stays in the server but nothing in the
  interface depends on it.

## 2. `server.js` (H1) — Node built-ins only, port 4577, 127.0.0.1

Start from `_v1/server.js`: its `.env` reader, `redactBase64`, `appendCallLog`, `logEntry`,
`readBody`, the fetch-with-timeout shape and `geminiSvgLayering` are proven — **copy those
functions unchanged** and build the rest around them. Log file: `logs/calls.jsonl`
(`path.join(__dirname, 'logs', 'calls.jsonl')`), same entry shape as v1.

Start-up: `server.listen(4577, '127.0.0.1')`, print `NB3 Studio on http://localhost:4577/nano-banana-studio/`.
On `EADDRINUSE` print `NB3 Studio is already running on http://localhost:4577/nano-banana-studio/` and exit 0.

**Static** (GET/HEAD): serve `nano-banana-studio/image-studio/**` at `/` and `nano-banana-studio/**`
at `/nano-banana-studio/` (a folder without its slash: 301 to the one with it, the query kept) with this MIME map — `.html .js .mjs .css .json .svg
.png .jpg .jpeg .webp .ttf .woff2 .txt .ico .mp4` — `/` → the image studio's `index.html`; headers
`Cache-Control: no-store`. Resolve with `path.normalize(path.join(root, decodeURIComponent(pathname)))`
and refuse (404 JSON) anything not inside the root. `GET /exports/<file>` serves
`exports/<file>` the same way (`.mp4`, `.png` only; support `Range` requests for mp4 so the
`<video>` can seek: answer 206 with `Content-Range` when a `Range: bytes=a-b` header comes).

**API** — JSON in and out; every error is `{ "error": "<one plain sentence>" }` with a 4xx/5xx
status, never HTML. Request body limit 64 MB.

**Guard** (every `/api/` route, before anything else — a web page on another site must never
be able to spend money through this server):
- `Host` header must be `localhost:<port>` or `127.0.0.1:<port>` → else 403 `This address is not allowed.`
- an `Origin` header, when present, must be `http://localhost:<port>` or `http://127.0.0.1:<port>` → else 403 `This page is not allowed to use the studio.`
- POST routes with a JSON body need `Content-Type` starting `application/json` → else 415 `Send JSON.`
  (`/api/video/frame` needs `image/png` → else 415 `Send a PNG.`)
- No `Access-Control-*` header is ever sent.

| route | body | answer |
|---|---|---|
| `GET /api/status` | — | `{ ok:true, version:2, openrouter:bool, openrouterEnv:bool, keyHeader:'X-OpenRouter-Key', gemini:bool, ffmpeg:bool, imageModel, detectModel }` (`openrouter` = `openrouterEnv`: a `.env` key exists) |
| `GET /api/key` | header `X-OpenRouter-Key` or `.env` | `{ ok:true, source:'page'\|'env', label, limit, limitRemaining, usage, isFreeTier }` (free; not logged; docs/KEY.md §2) |
| `POST /api/image` | `{ prompt, aspect?, size?, images?, background?, purpose? }` | `{ image, mediaType, cost, usage, ms }` |
| `POST /api/detect` | `{ image, max? }` | `{ parts:[{name, description}], background, cost, usage, ms }` |
| `POST /api/svg-layers` | `{ prompt, image?, aspect?, size? }` | `{ svg, preview, previewType, cost, usage, ms }` (v1's Gemini call, unchanged) |
| `GET /api/log?tail=30` | — | `{ entries:[{ts, what, model, ms, cost, ok}], total }` |
| `POST /api/video/start` | `{ fps, width, height, frames, name }` | `{ id }` |
| `POST /api/video/frame?id=…&n=…` | raw `image/png` bytes | `{ ok:true }` |
| `POST /api/video/finish` | `{ id }` | `{ file, url, bytes }` |
| `POST /api/video/cancel` | `{ id }` | `{ ok:true }` |

`/api/image` → OpenRouter images:

```js
payload = { model: IMAGE_MODEL, prompt, resolution: size || '1K', aspect_ratio: aspect || '1:1' };
if (images && images.length) payload.input_references = images.slice(0, 4).map((url) => ({ type: 'image_url', image_url: { url } }));
if (background) payload.background = background;
// headers: Authorization: Bearer <key>, Content-Type: application/json ; timeout 330000 ms
// answer:  json.data[0].b64_json  +  json.data[0].media_type (fallback 'image/png')  +  json.usage (usage.cost)
// respond: { image: `data:${mediaType};base64,${b64}`, mediaType, cost: usage?.cost ?? null, usage, ms }
```

Validate: `prompt` non-empty string; `size` ∈ `1K 2K 4K`; `aspect` ∈ the §3 list; `images`
an array of `data:image/…;base64,` strings; `purpose` ∈ `generate cutout plate rebuild`
(default `generate`); `background` ∈ `auto transparent opaque` (→ 400 `Unknown background.`).
The log line's route is `'/api/image:' + purpose`. When OpenRouter answers 400 to a call
that carried `background`, pass it on as **422** with the same sentence shape — the
pipeline reads 422 as "this model would not take that option" and falls back.

`/api/detect` → OpenRouter chat (`https://openrouter.ai/api/v1/chat/completions`):

```js
payload = { model: DETECT_MODEL, temperature: 0.2, max_tokens: 900, usage: { include: true },
  response_format: { type: 'json_object' },
  messages: [{ role: 'user', content: [ { type: 'text', text: detectPrompt(max) },
                                        { type: 'image_url', image_url: { url: image } } ] }] };
// answer: json.choices[0].message.content (a JSON string) + json.usage
```

Parse the content with `JSON.parse`; if that fails take the text from the first `{` to the
last `}` and parse that; if it still fails → 502 `Could not read the list of parts. Try again.`
Keep at most `max` (default 8, range 3–10) parts; each `name` trimmed to 40 chars,
`description` to 200; drop parts without a name. `detectPrompt(max)` (exact):

```
You are preparing a picture for a multiplane (parallax) animation. List the separate things in it that should each become their own layer, nearest to the viewer first.
Rules: 3 to {max} items. Each item is one visually distinct thing or one tight group (a person, a tree, a building, a title). Do not list the far background (sky, wall, backdrop, floor): it stays behind as the background.
For each item give "name": 1 to 3 plain words, unique; and "description": one short phrase that pins it down by look and place (colour, what it is, where in the frame).
Also give "background": one short phrase for what remains behind everything.
Answer with JSON only: {"parts":[{"name":"...","description":"..."}],"background":"..."}
```

Every upstream call (image, detect, svg-layers) appends one line to `logs/calls.jsonl` via
the v1 `logEntry` (keys never logged, base64 redacted), also when it fails.

Error sentences (exact). `{who}` = `Nano Banana 3` for `/api/image`, `The part finder` for
`/api/detect`. The answer's own HTTP status is the upstream one for 401, 402, 403 and 429 —
the studio stops a many-call job at once on 401 / 402 / 403 (`isFatal` in `pipeline.js`) —
and 502 for every other upstream failure:
- no key (no header, no `.env`) → 503 `No OpenRouter key. Add yours with the Key button in the top bar.`
- malformed `X-OpenRouter-Key` header → 400 `That OpenRouter key does not look right. Paste it again.`
- upstream 401 → 401 `OpenRouter refused the key (401). Check it with the Key button.`
- `/api/key`: upstream 401/403 → 401 `OpenRouter refused this key.`; unreachable → 502 `OpenRouter could not be reached. Try again.`; 10 s → 504
- upstream 402 → 402 `OpenRouter says the balance is too low for this call (402).`
- upstream 403 → 403 `{who} refused this request (403). {first 200 chars of its message}`
- upstream 429 → 429 `{who} is busy (429). Wait a moment and try again.`
- upstream not ok, any other status → 502 `{who} did not answer ({status}). {first 200 chars of its message}`
  (a 400 on a request that carried `background` is still answered as 422 with this sentence)
- no picture in the answer → 502 `Nano Banana 3 answered without a picture. Try again.`
- cannot connect → 502 `{who} could not be reached. Try again.`
- timeout → 504 `{who} took longer than 5 minutes. Try again.`
- body over the limit → 413 `That is too large to send. Try a smaller picture.`
- request cut off → 400 `The request was cut off. Try again.`
- bad input → 400 with what is wrong, e.g. `Write a prompt first.`

`/api/log`: read `logs/calls.jsonl` (missing → empty), skip unparsable lines; `entries` = the
last `tail` (default 30, max 200) lines, newest first; `total` = the sum of every numeric
`cost` in the whole file. Each entry: `ts`, `model`, `ms`, `cost` (number or `null`) straight
from the line; `ok` = `httpStatus` is 200–299; `what` = by the line's `route`:
`/api/image:generate` → `Picture` · `/api/image:cutout` → `Cut-out` · `/api/image:plate` →
`Background` · `/api/image:rebuild` → `Rebuild` · `/api/detect` → `Find parts` ·
`/api/svg-layers` → `SVG layers` · anything else (the four lines from the first studio) → `Picture`.
Never send a line's `request` or `response` to the browser.

**Video** (ffmpeg is installed: 8.0.1). `ffmpeg` availability = `spawnSync('ffmpeg', ['-version'], { windowsHide: true })`
status 0, checked once at start.
- `start`: validate `fps` 1–60, `width`/`height` 16–4096, `frames` 1–3600, `name` → keep
  `[a-z0-9-]`, max 40, default `move`. Make `os.tmpdir()/nb3-video-<id>/`; remember the job in memory.
- `frame`: body = PNG bytes (limit 48 MB) → `f_00001.png` … (`n` is 1-based).
- `finish`: every frame 1…frames must exist, else 400 `Frame {n} never arrived.` Then
  `spawn('ffmpeg', args, { windowsHide: true })` with
  `-y -hide_banner -loglevel error -framerate {fps} -i {dir}/f_%05d.png -vf scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv -c:v libx264 -preset slow -crf 15 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -movflags +faststart {exports}/{name}-{yyyymmdd-hhmmss}.mp4`.
  (`setparams` is what writes the primaries and transfer tags: without it ffprobe read both
  as `unknown` on ffmpeg 8.0.1 — S6's finding.) If that file name already exists, add `-2`,
  `-3` … before `.mp4`, so two recordings in one second never overwrite each other.
  Exit 0 → `{ file: <absolute path>, url: '/exports/<filename>', bytes }` and delete the temp
  folder; otherwise 500 `ffmpeg could not make the video. {last 200 chars of stderr}`.
- `cancel`: delete the temp folder, forget the job.
- No ffmpeg → every video route answers 503 `ffmpeg was not found on this PC, so video is off.`

Also H1: `start-studio.bat` (below) and a 12-line `README.md` (what it is, how to start,
where things are: `nano-banana-studio/`, `app/` (old links), `logs/calls.jsonl`, `exports/`, `docs/`, `_v1/`).

```bat
@echo off
cd /d "%~dp0"
start "NB3 Studio server" /min cmd /c "node server.js"
timeout /t 1 /nobreak >nul
start "" http://localhost:4577/nano-banana-studio/
```

H1 checks (one batched script `build/checks/H1-check.mjs`, started server on a spare port
via an env override `NB3_PORT`, default 4577): `node --check server.js` · `/` 200 html ·
`/js/store.js` 200 `text/javascript` · `/vendor/three/three.module.js` 200 · `/../server.js`
and `/%2e%2e/server.js` and `/..%5cserver.js` → 404 JSON, never the file · `/api/status`
shape and booleans · `/api/log?tail=3` shape with `total` > 0 · `POST /api/image` with `{}` →
400 JSON · `POST /api/image` with an unknown `size` → 400 · `POST /api/video/start` valid →
id; two tiny PNG frames; finish → an mp4 exists in `exports/` and plays for the right
frame count (`ffprobe -v error -count_frames -show_entries stream=nb_read_frames,pix_fmt,color_space`);
then delete that test mp4 · unknown route → 404 JSON. **No paid call**: never POST a valid
prompt to `/api/image` or `/api/detect`.

## 3. Pipeline — `js/nb3/pipeline.js` (S3)

```js
export const ASPECTS = ['1:1', '1:4', '1:8', '2:3', '3:2', '3:4', '4:1', '4:3', '4:5', '5:4', '8:1', '9:16', '16:9', '21:9'];
export const PRICE = { '1K': 0.05, '2K': 0.07, '4K': 0.135, detect: 0.002 };   // $ per call, for estimates only
export const AUTO_TRIES_ALPHA = true;                                // 'auto' cut-out asks for real transparency first
export function closestAspect(w, h)             // nearest ASPECTS entry in log-ratio
export function estimate(kind, { size = '1K', parts = 0 } = {})   // generate|rebuild: PRICE[size]; split: (parts+1)·PRICE[size]; detect: PRICE.detect
export function changeSheet(doc)                // §3.3 amendment: [{ id, name, what }], for the user's eyes only
export function promptSheet(doc)                // §3.3 amendment: names only, for the model
export function rebuildPrompt(doc, extra)       // §3.3 amendment
export async function generateDoc({ prompt, aspect, size, signal })       // → { doc, cost }
export async function detectParts(pictureCanvas)                           // → { parts, background, cost }
export async function splitPicture(pictureCanvas, frame, { parts, size = '1K', cutout = 'auto', onProgress, signal, only })
                                                                           // → { layers, pieces, cost, failed, failedIdx, plateFailed, mode, stopped }  (§3.2 items 9–13)
export async function rebuildPicture(flatCanvas, { doc, extra = '', size = '1K', signal })   // → { image, cost }
```

(These signatures replace the looser ones in CONTRACT §7.3: the pipeline works on canvases
that `main.js` hands it, never on the stage.)

### 3.1 Sending a picture

`toSendable(canvas, maxSide = 2048)` → a data URL: scale down if the long side is over
`maxSide`; PNG, unless that is over 6 MB, then JPEG quality 0.92. For `detectParts`:
`maxSide = 1024`, always JPEG 0.85.

Aspect: `a = closestAspect(w, h)`. If the picture's own ratio differs from `a` by more than
1.5%, centre it on a white canvas of ratio `a` (the smallest that contains it) before
sending, and crop the same margins (as fractions) off every answer. NB3 may answer at a
different pixel size — always map by fractions of the frame, never by pixels.

### 3.2 Split

1. `key = cutout === 'auto' ? pickKey(picture) : KEYS[cutout]`.
   `mode = (cutout === 'auto' && AUTO_TRIES_ALPHA) ? 'alpha' : 'key'` — one shared variable for the run.
2. Parts run three at a time, nearest first; the background plate runs alongside.
   For each: `onProgress({ part, state: 'working' })` → `requestImage({ prompt, aspect, size, images: [sendable], purpose, background })`
   (`purpose`: `'cutout'` for a part, `'plate'` for the background; `'rebuild'` and `'generate'` in §3.3)
   → on a thrown error or an empty cut-out, **one** automatic second try → then
   `'done'` or `'failed'` (with `error`).
   - `mode === 'alpha'`: `prompt = alphaPrompt(part)`, `background: 'transparent'`. The answer
     counts only if `hasRealAlpha(answer)` **and** at least 5% of its pixels are transparent
     **and** at least 0.02% are opaque. If the server answers 422, or the answer fails that
     test: set `mode = 'key'` for the rest of the run (parts already in flight finish as they
     are) and redo this part with the key colour at once — that redo is not the part's
     "second try". So a model that will not give alpha costs at most a few wasted calls, once.
   - `mode === 'key'`: `prompt = isolatePrompt(part, key)`, no `background`.
3. A part's answer → canvas → margins cropped → real alpha as it is, or `keyOut(c, key)` →
   `alphaBox(rgba, 16)`; no box, or its area under 0.02% of the picture → failed
   (`Nothing was cut out.`). Crop to the box. Layer: `kind:'cutout'`, `name: part.name`,
   `box` = the box scaled into frame px, `src: { type:'bitmap', dataURL: <png of the crop> }`, hydrated.
   The result also says how it was made: `splitPicture` resolves `{ layers, cost, failed, mode }`.
4. The plate's answer → canvas → margins cropped → layer `kind:'background'`,
   `name:'Background'`, `locked: true`, `box` = the whole frame. If the plate fails twice, the
   original picture becomes the background (and `'background'` reports `'failed'`).
5. Result order: `[background, …cut-outs with the FARTHEST first and the nearest last]`.
6. Every part failed → throw `Nano Banana 3 could not cut the parts out. Try again, or describe them differently.`
7. `signal` aborted → start no new call; reject with `Stopped.` — and still report the
   money already spent through `onProgress({ spent })` before rejecting.
8. `cost` = the sum of every call's `cost` (failed tries included when they were charged).

**Amendment, 14 Dec — a split never throws away paid work, and a failed piece is retried
alone.** (Found in review: three parts in flight each wasted a call when transparency was
ignored; one failed part could only be had by paying for the whole split again; a 402 in the
middle discarded three finished, paid cut-outs.)

9. **One probe before the crowd.** When `mode` starts as `'alpha'` and there is more than one
   part, part 0 runs alone first (the plate still runs alongside); the other parts start once
   it has settled `mode`. In `'key'` mode nothing changes: three at a time from the start.
10. **`only`.** `splitPicture(picture, frame, { parts, …, only })` with
    `only = { parts: [indexes into parts], plate: true | false }` makes just those pieces:
    the listed parts (same prompts and keying; progress events carry the ORIGINAL index) and
    the plate if asked. `platePrompt` always names every entry of `parts`, also in a retry.
    Without `only`, every piece is made, as before.
11. **The result is by piece:**
    `{ pieces: { plate: layer | null, cuts: [layer | null, …] }, layers, cost, failed: [names],
       failedIdx: [indexes of `parts` not made — the dialog and `splitRetry` use these, never the names; two parts can share a name], plateFailed: boolean, mode, stopped: sentence | null }` — `cuts` has one slot per entry
    of `parts`. `layers` is what it was (`[background, …cut-outs farthest first]`; the
    background is the plate, or the original picture when the plate failed or never
    finished) and is meant for a full run. In an `only` run `pieces.plate` is a layer only if
    a plate was asked for and made (no fall-back to the original picture there).
12. **A fatal answer** (`isFatal`: no connection, 401, 402, 403, 503) stops the run — no new
    call starts. If at least one cut-out of this run is finished (in an `only` run: at least
    one piece), the run RESOLVES with what it has and `stopped` = the fatal sentence; every
    unfinished piece counts as failed (`failed` / `plateFailed`) and its last progress event
    is `{ state: 'stopped' }`, not `'failed'`. If nothing is finished it rejects with the
    fatal error, as before. The user's own Stop (`signal`) still rejects with `Stopped.` and
    discards — they asked for that.
13. Rule 6 stands for a full run (every part failed → throw). In an `only` run with nothing
    made, resolve with the failures listed (the picture on the stage is still valid).

Prompts (exact):

```
isolatePrompt(part, key) =
Edit this picture. Keep only one thing: {name} ({description}).
Show it exactly where it is now, at the same size, in the same colours and style, and paint in any piece of it that other things were hiding.
Replace everything else with one flat, even {key.words} colour ({key.hex}): no shadows, no reflections, no gradients, no texture, no outline, no other objects, no text.

alphaPrompt(part) =
Edit this picture. Keep only one thing: {name} ({description}).
Show it exactly where it is now, at the same size, in the same colours and style, and paint in any piece of it that other things were hiding.
Remove everything else, so that it stands isolated on a fully transparent background: no shadows, no reflections, no outline, no other objects, no text.

platePrompt(parts) =
Edit this picture. Remove these things completely: {name (description); name (description); …}.
Paint what would be behind them so the background continues naturally, as if they were never there.
Change nothing else: same framing, same style, same colours, same light. Add nothing new.
```

### 3.3 Rebuild

(The first half of this section, up to "Amendment, 14 Dec, after the real test", is the OLD wording and is replaced by that amendment: `changeSheet` returns an array, `rebuildPrompt(doc, extra)` sends names only.)

`changeSheet(doc)` — one line per changed layer, in plain words, thresholds: move under
0.5% of the frame, turn under 1°, scale within ±1%, opacity ≥ 0.98 are "unchanged".

```
The picture shows the new layout. Changes made by hand:
- {name}: moved {a}% of the picture width to the {right|left} and {b}% of its height {up|down}; rotated {n}° {clockwise|anticlockwise}; scaled to {p}%; faded to {q}%; tilted in 3D ({rx}° around the horizontal axis, {ry}° around the vertical axis).
- {name}: hidden (remove it and fill in what was behind).
Unchanged parts stay exactly as they are.
```

Only the phrases that apply appear, joined by `; `. No changed layer → the single line
`Nothing was moved.`

```
rebuildPrompt(sheet, extra) =
Redraw this picture as one clean finished image. Keep its style, its colours and every part exactly where it is placed now.
Blend the moved parts in naturally: repaint the areas they left, and fix edges, shadows and lighting so nothing looks cut out or pasted. Do not move, add or remove anything else.
{sheet}
{extra}
```

`rebuildPicture` sends `toSendable(flatCanvas)` with `aspect = closestAspect(...)` and returns
the answer's data URL.

**Amendment, 14 Dec, after the real test (`build/reports/SMOKE.md`) — the wording above is
WRONG for the model and is replaced.** It listed each edit with direction and amount under
"Changes made by hand:". The model read that as a to-do list and applied the move AGAIN: a
boat placed 15% to the right came back 101 px (8.8% of the width) further right. The
picture is the truth; the words sent to the model must contain nothing that can be applied.
So there are two texts now:

- `changeSheet(doc)` — for the user's eyes only (the Rebuild dialog's "What changed"), never
  sent. It returns an ARRAY, one entry per changed layer, front layer first:
  `[{ id, name, what }]`, where `what` is the phrases that apply joined with `; ` — the same
  phrases and thresholds as above (`moved 15% of the picture width to the right`,
  `rotated 12° clockwise`, `scaled to 80%`, `faded to 40%`, `tilted in 3D (…)`), or just
  `hidden`, or `added` for a layer added after the picture was opened
  (a layer whose id is not in `doc.meta.baseIds` — `PLAN.md` feature K; an added
  layer that was also moved reads `added`). No header line, no footer line. Nothing changed
  → `[]`.
- `promptSheet(doc)` — for the model: names only, no directions, no amounts. Each line
  appears only if it has names; nothing changed → an empty string. Every name is printed in double quotes
  (`"Left tree"`): line breaks and tabs become spaces, inner double quotes become single quotes, trimmed,
  cut to 60 characters; a layer whose name is empty after that is left out of its line, and a line with no
  name left is not written (FIX-B, B3: a name such as `Moved 15%` or `Boat, 10% right` stays inside its quotes).

```
Parts placed by hand — they are already at their final place, size and angle; leave them exactly there and only blend them in: "{name}", "{name}".
Parts added by hand — they belong in the picture exactly where they are; blend them in: "{name}".
Parts taken out — they are already gone; do not bring them back: "{name}".
Parts made partly see-through on purpose — keep them see-through: "{name}".
```

  "Placed" = moved, rotated, scaled or tilted beyond the thresholds above. "Taken out" =
  hidden. A hidden layer is in no other line.

```
rebuildPrompt(doc, extra) =
Edit this picture. It is a finished composition: keep every part exactly where it is now, at the same size and angle, in the same colours and style. Do not move, resize, turn, add or remove anything.
Some parts were placed by hand, so they can look cut out or pasted on, and the places they came from can look patched. Fix only that: blend their edges into the scene, give them the shadows and light of the scene, and repaint patched areas so the background continues naturally.
{promptSheet(doc)}
Also: {extra}            ← only when the user wrote something in "Anything else?"
```

(It opens with `Edit this picture.` and "exactly where it is now, at the same size" on
purpose: the cut-out and plate prompts open that way, and in the real test their answers
sat at 0 px offset and scale 1.000. The old prompt opened with `Redraw this picture`, which
invites a new composition.)

`rebuildPicture(flatCanvas, { doc, extra, size, signal })` builds the prompt itself from
`doc`; a `sheet` argument, if still passed, is ignored.

**Stop (14 Dec).** `requestImage` takes a `signal` and passes it to `fetch`; `generateDoc`,
`rebuildPicture` and every call inside `splitPicture` hand theirs on, so Stop frees the user
at once (rejecting with `Stopped.`). The server finishes the upstream call anyway and logs
its cost, so after any Stop the studio says: `Stopped. The call that was running may still be charged.`
A Stop during Split (and the retry) also drops the parts already made (rule 7), so its toast is
`Stopped. Parts already made were not kept, and the call that was running may still be charged.` (FIX-B, B4).

**Prices after the real test:** `PRICE = { '1K': 0.05, '2K': 0.07, '4K': 0.135, detect: 0.002 }`.
Eight real 1K calls cost $0.041–0.046, one cost $0.069 (the model thought for 43 s); their
mean was $0.047, and a 4-call split billed $0.196 against the old estimate of $0.18.

`generateDoc` → `requestImage({ prompt, aspect, size, signal })` → `docFromImageDataURL(image, nameFromPrompt(prompt))`
with `meta.source = 'nb3'`, `meta.prompt = prompt`. `nameFromPrompt` (14 Dec — "first five
words" gave names that stop mid-phrase, like `A flat paper-cut illustration: a`): take the
text before the first of `. : ; , ! ? —` or a line break if that is 2–6 words, otherwise
the first 5 words; drop trailing joining words (`a an the of on in at with and to for by
under over from`); cut to 40 characters at a word boundary; upper-case the first letter.
A prompt with no usable words → `Picture`.

## 4. Keying — `js/nb3/keying.js` (S3)

```js
export const KEYS = { green:   { name:'green',   hex:'#00FF00', rgb:[0,255,0],   words:'pure green' },
                      magenta: { name:'magenta', hex:'#FF00FF', rgb:[255,0,255], words:'pure magenta' },
                      blue:    { name:'blue',    hex:'#0000FF', rgb:[0,0,255],   words:'pure blue' } };
```

- `pickKey(canvas)`: on a ≤ 96 px copy, for each key take the 2nd-percentile chroma distance
  (Cb/Cr, BT.601 full range) between the picture's pixels and the key; choose the key whose
  value is largest — the colour the picture uses least.
- `hasRealAlpha(canvas)`: on a ≤ 256 px sample grid, true when at least 1% of the samples
  have alpha under 250.
- `keyOut(canvas, key, { low = 30, high = 85 } = {})` → a new RGBA canvas:
  1. Measure the real backdrop: the median R, G, B of the pixels in a 2 px border plus all
     pixels within chroma distance 60 of the nominal key (fewer than 0.5% qualify → use the
     nominal key). The model's "flat" colour is never exactly the hex.
  2. Per pixel `d = sqrt(dCb² + dCr² + 0.25·dY²)` to that backdrop; `alpha = smoothstep(low, high, d)`.
  3. Pull the fringe in: `alpha = min(alpha, min(4 neighbours' alpha) + 0.35)`.
  4. Despill where alpha > 0 — green: `g = min(g, max(r, b))`; blue: `b = min(b, max(r, g))`;
     magenta: `m = min(r, b) - g; if (m > 0) { r -= 0.8·m; b -= 0.8·m; }`.
  5. `alpha < 0.06 → 0`, `alpha > 0.94 → 1`.
  6. Clear specks: connected regions (alpha ≥ 0.5, 4-connected) smaller than 0.01% of the
     picture.
  Plain loops over `ImageData`; a 2048² picture must key in under 1.5 s.

## 5. Import and export — `js/io/*` (S3)

**SVG → Doc** (`docFromSvgText`):
1. `DOMParser` (`image/svg+xml`); a `parsererror` → `This SVG could not be read.`
2. `viewBox` → frame `{w,h}`; else `width`/`height` numbers; else 1024×1024.
3. `shared` = the serialized root children named `defs style linearGradient radialGradient
   pattern clipPath mask filter symbol marker`. Skip `metadata title desc script` and
   namespaced editor nodes.
4. Candidates = the other root element children, in document order (= back → front). While
   there is exactly one candidate and it is a `<g>` with two or more element children,
   descend: its children become the candidates, each wrapped in a clone of that `<g>`'s
   open/close tags (so inherited transforms and styles survive).
5. For each candidate build an isolated document
   `<svg xmlns=… xmlns:xlink=… viewBox=… width=W height=H>{shared}{markup}</svg>` and rasterize
   it twice: (A) measure at long side 768 → `alphaBox` (threshold 8) → `box` in frame px,
   grown by one measured pixel and clamped; nothing visible → drop the candidate; (B) the
   texture at `k = min(4, TEX_MAX / max(frame.w, frame.h))` px per frame px, cropped to the
   box → `layer.bitmap`.
6. `name`: `id` → `data-name` → `inkscape:label` → `aria-label` → a child `<title>` → `Layer N`;
   prettified (`-`/`_` → space, first letter upper-case).
7. `kind`: `text` when the element is `<text>`; `background` when it is the first candidate,
   its box covers ≥ 92% of the frame and its centre and at least three corners (2% inset)
   are opaque — background layers start `locked: true`; `picture` for `<image>`; else `vector`.
   An element with `display="none"` or `visibility="hidden"` → `visible: false` (rasterize it
   with that attribute removed).
8. `src = { type:'svg', markup, shared, viewBox:[x,y,w,h] }`.

**Pictures → Doc** (`docFromFiles`, `docFromImageDataURL`): decode (long side capped at
4096). One picture → frame = its size, one layer: `picture`, unlocked, `box` = its
`alphaBox` (the whole frame when opaque). Several pictures → frame = the largest by area;
each becomes a layer: same aspect as the frame (±1%) → scaled to fill the frame; otherwise
natural size, centred; an opaque frame-filling picture goes to the back as `background`
(locked); the rest follow by file name (natural sort). Bitmap `src.dataURL`: the original
data URL when nothing was cropped or resized, else a PNG of the layer's bitmap.
`.nb3.json` / `.json` → `docFromProjectText` (`app !== 'nb3-studio'` → `This is not an NB3 Studio project.`).
Unknown type → `This file could not be read as a picture, an SVG or a project.`
`layersFromFiles(files, frame)`: the same picture rules against an existing frame; kind
`picture` (or `cutout` when it has transparency).

**Export**:
- `layeredSvgText(doc)`: `<svg xmlns xmlns:xlink viewBox="0 0 W H" width height>`; `shared`
  blocks of svg layers once in a top `<defs>`-level position; per layer, back → front:
  `<g id="{slug}" data-name="{name}" opacity="{t.opacity}" [display="none"]
  transform="translate({cx+t.x} {cy+t.y}) rotate({t.rz}) scale({t.sx} {t.sy}) translate({-cx} {-cy})">`
  with `cx, cy` = the box centre; inside: the svg layer's markup, or
  `<image x y width height href="{dataURL}" preserveAspectRatio="none"/>`. Unique ids
  (`slug`, `slug-2`, …). 3D tilt and depth cannot be written in SVG and are left out.
- `projectText(doc)` = `JSON.stringify(serializeDoc(doc))`.
- `layerPngBlob(layer)` = the layer's bitmap as PNG.

**Session** (`persist.js`): `saveSession(doc, view)` stores `{ doc: serializeDoc(doc), view, savedAt }`;
`loadSession()` returns `{ doc: <hydrated>, view }` or `null` (also on any error — a broken
session must never block the app).

## 6. S3 harness — `dev/io-test.html`

No stage, no shell. With `?run=1` it runs these and writes
`document.body.dataset.results = JSON.stringify([{name, pass, got, want}])`, then
`dataset.ready = '1'` from a `setTimeout`; it also shows each result with small canvases so
a screenshot is readable:

1. SVG import: a built-in 5-layer test SVG (full-frame rect background, two overlapping
   groups, an `<image>` with an embedded data URL, a `<text>`) → 5 layers, right order,
   names from ids, kinds `background vector vector picture text`, background locked, every
   box within 2 px of the known geometry, every bitmap non-empty.
2. Single wrapper `<g>` → its children become the layers.
3. Picture import: an opaque generated PNG → one `picture` layer, box = frame.
   A PNG with a transparent margin → box = the opaque area (±1 px).
4. Several pictures: an opaque one + two transparent ones → background first and locked.
5. Project round trip: `projectText` → `docFromProjectText` → same names, boxes, `t`, kinds;
   bitmaps equal in size.
6. `layeredSvgText` → parses as SVG, one `<g>` per layer with the right ids and a transform
   for a moved layer; re-importing it gives the same layer count.
7. Keying: draw a known shape (a ring, a star and 3 px lines) over each key colour,
   re-encode as JPEG 0.85, `keyOut` → against the true mask: IoU ≥ 0.985, no kept pixel in
   the far backdrop, no key-coloured fringe (mean edge-pixel chroma distance to the key > 60).
   Repeat with the backdrop colour shifted by (+12, −10, +9) from the nominal key.
8. `pickKey`: a mostly-green picture → not green; a magenta-heavy one → not magenta.
9. `hasRealAlpha`: opaque → false; with a transparent hole → true.
10. `closestAspect`: 1600×1000 → `16:9` or `4:3` per §3 (state which and why), 864×1152 → `3:4`, 1080×1920 → `9:16`.
11. `changeSheet`: a doc with one moved, one hidden, one tilted, one untouched layer → the
    exact §3.3 array entries; `rebuildPrompt(doc, '')` starts with `Edit this picture.`, holds
    no `%` and no direction word, names each changed layer in its line and no unchanged one.
12. `splitPicture` with `requestImage` stubbed (`?stub=1` swaps `fetch` for a local fake that
    answers each prompt with a canvas-drawn cut-out on the asked key colour, and the plate
    with a clean background): 3 parts → 4 layers in the right order, boxes right ±3 px,
    costs summed, progress events in order, one forced failure retried once, abort works.
13. Session: `saveSession` → `loadSession` → equal; a corrupted record → `null`, no throw.

## 7. Research record (14 Dec 2026 — public OpenRouter and Google pages, no call made)

- `google/gemini-nano-banana-3` on `/api/v1/images`: `aspect_ratio` = the 14 values in
  `ASPECTS`; `resolution` = 1K, 2K, 4K, 8K (the studio offers the first three — textures
  stop at 4096 px); `input_references` ≤ 14; `n` = 1; `background` = `auto | transparent |
  opaque`. `output_format` is **not** among this model's parameters, so PNG cannot be forced.
- Price: output image tokens at $30 per 1M — 1K 1,120 tokens = $0.034, 2K 1,680 = $0.050,
  4K 3,780 = $0.113 — plus input ($1.50/M) and text/thinking output ($7.50/M); measured
  1K total on 11 Dec: $0.040–0.045. `PRICE` rounds these up a little.
- Transparency: Google documents "forces a transparent RGBA PNG background", and that
  transparent + JPEG answers 400. Nobody has shown it working through OpenRouter's
  `/images` yet — hence the alpha-first, key-colour-fallback rule in §3.2. The paid smoke
  test settles it; if alpha never arrives, set `AUTO_TRIES_ALPHA = false`.
- Limits: no request cap on paid calls; a low prepaid balance can answer 402 when several
  calls are in flight; 4K "can take several minutes" (the 330 s timeout stays).
- Layers: OpenRouter exposes no layered or SVG output for this model (its passthrough list
  is empty). Google's own API does (`svg_layering`, and prompt-driven raster layers) — that
  needs `GEMINI_API_KEY`, see `questions.md` 1.
- Detect: cheapest Gemini chat models with image in and JSON out — `gemini-2.5-flash-lite`
  $0.10/$0.40 (older generation, access caveats), `gemini-3.5-flash-lite` $0.30/$2.50
  (current, chosen).

## Test-only environment variables (server.js, read once at start; added 15 Dec 2026 by KEY-S)
- `NB3_OPENROUTER_BASE`: replaces `https://openrouter.ai/api/v1` (the images, chat and key URLs are built from it). Only an
  `http://127.0.0.1…` or `http://localhost…` address is accepted; anything else is ignored. For a check's fake upstream. Not for use.
- `NB3_LOG_FILE`: replaces `logs/calls.jsonl` as the call log. For a check that must not touch the real log. Not for use.
- `NB3_PORT` (already there): the port.
`require('./server.js')` now exports `{ upstreamFailure, pickKey }`.
