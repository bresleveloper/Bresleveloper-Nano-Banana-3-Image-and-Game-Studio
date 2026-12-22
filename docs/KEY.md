# KEY — the OpenRouter key typed in the page (testing phase) and the no-server mode

Decided 15 Dec 2026 by the orchestrator, from Ariel's message of 14 Dec: "serve me the thing, enable me for testing phase in the HTML
itself to put the openrouter api key … when it will work we will do login and everything".
This file is the law for the feature. Where another doc disagrees about the key, this file wins.

## 1. What the user gets
- A **Key** button in the top bar opens the **OpenRouter key** dialog. In it, the user pastes a key, can check it for free, saves it,
  or forgets it. The key is kept in this browser only (`localStorage`), and is sent only to the studio's own server (server mode)
  or straight to `openrouter.ai` (no-server mode, §4).
- While no key is usable anywhere, the Key button is the top bar's primary button (accent), and the tip of Generate, Split and
  Rebuild is `Add your OpenRouter key first: the Key button in the top bar.` (replaces `No OpenRouter key in .env`).
  The empty state shows a fourth button `Add your OpenRouter key` while no key is usable.
- Later (Ariel: "login and everything") a real sign-in replaces this. Nothing here should make that harder: all key handling sits in
  `nano-banana-studio/image-studio/js/nb3/key.js`, `nano-banana-studio/image-studio/js/nb3/api.js` and the server's `pickKey`.

## 2. Server (`server.js`; owner: KEY-S)
- `pickKey(req, keys)`: the header `X-OpenRouter-Key`, trimmed, if present and not empty; else `keys.OPENROUTER_API_KEY` from `.env`; else
  none. A header value that is not 20–300 characters of printable ASCII without spaces (`/^[\x21-\x7e]{20,300}$/`) is refused:
  400 `That OpenRouter key does not look right. Paste it again.` The page key wins over `.env` (Ariel tests with his own key).
- `/api/image` and `/api/detect` use `pickKey`. No key at all: 503 with the new sentence
  `No OpenRouter key. Add yours with the Key button in the top bar.`
- `scrubKeys` removes the page key too, from every answer and log line. The key is never written to `logs/calls.jsonl`,
  never echoed, never put in an error sentence. 401 from OpenRouter: `OpenRouter refused the key (401). Check it with the Key button.`
- `GET /api/status` adds `openrouterEnv: <bool>` (a `.env` key exists) and `keyHeader: 'X-OpenRouter-Key'`, and keeps `openrouter`
  = `openrouterEnv` (old clients keep working). `version` stays 2.
- New route `GET /api/key` (free: OpenRouter's `GET https://openrouter.ai/api/v1/key` costs nothing; it is NOT a paid route and is not
  written to `calls.jsonl`): uses `pickKey`; no key → 503 as above; answers
  `{ ok: true, source: 'page'|'env', label, limit, limitRemaining, usage, isFreeTier }` from OpenRouter's `data`
  (`label`, `limit`, `limit_remaining`, `usage`, `is_free_tier`; any missing value → `null`). Upstream 401/403 → 401
  `OpenRouter refused this key.`; unreachable → 502 `OpenRouter could not be reached. Try again.`; 10-second timeout → 504.
- The Host/Origin guard is unchanged: only `localhost:PORT` / `127.0.0.1:PORT` pages may send the key.

## 3. Page (`nano-banana-studio/image-studio/js/nb3/key.js`, `nano-banana-studio/image-studio/js/nb3/api.js`; owner: KEY-S)
`nano-banana-studio/image-studio/js/nb3/key.js` (new, no imports):
```js
export const KEY_STORE = 'nb3.openrouterKey';
export function getKey()            // → string ('' when none); never throws (storage may be missing)
export function setKey(key)         // trims; '' → clearKey(); returns the stored string
export function clearKey()
export function looksLikeKey(key)   // /^[\x21-\x7e]{20,300}$/ on the trimmed value
export function maskKey(key)        // 'sk-or-v1-…a1b2' : first 9 + '…' + last 4; '' for none
```
`nano-banana-studio/image-studio/js/nb3/api.js`:
- Every call to the studio server adds the header `X-OpenRouter-Key: getKey()` when a key is stored.
- `requestImage({ …, signal })` passes `signal` to `fetch` (feature F of PLAN.md); when the fetch fails and `signal.aborted` is true it
  throws `new Error('Stopped.')` with no `status`. The same in no-server mode, where `direct.js` aborts its own fetch controller when
  the caller's `signal` aborts (no `AbortSignal.any`) and a stopped call writes a log entry with `ok: false` (A6).
- `getStatus()` → `{ openrouter, openrouterEnv, gemini, ffmpeg, imageModel, detectModel, direct }`. It decides the **mode** once:
  server mode when `GET /api/status` answers JSON with `version === 2`; otherwise no-server mode (`direct: true`, `openrouter: false`,
  `openrouterEnv: false`, `gemini: false`, `ffmpeg: false`). It never throws for a missing server.
  The probe URL is relative to the page (`new URL('api/status', document.baseURI)`): under `https://user.github.io/Repo/nano-banana-studio/image-studio/` it asks
  `/Repo/nano-banana-studio/image-studio/api/status`, never the host root (A1, proved by `K2-subpath.mjs`). On a page whose host is `localhost` or `127.0.0.1`
  a failed first probe is repeated once after 800 ms before no-server mode is chosen; elsewhere there is one probe (A3).
- New `checkKey(key?)` → `{ ok, source, label, limit, limitRemaining, usage, isFreeTier }`: server mode → `GET /api/key` with the given
  key (or the stored one) in the header; no-server mode → `GET https://openrouter.ai/api/v1/key` with `Authorization: Bearer <key>`.
  Rejects with an `Error` whose message is a sentence.
- New `export function mode()` → `'server' | 'direct' | 'unknown'` (unknown until `getStatus` has answered).

## 4. No-server mode (`nano-banana-studio/image-studio/js/nb3/direct.js`; owner: KEY-S)
For a copy of `nano-banana-studio/image-studio/` served by any static host (GitHub Pages, `build/tools/static.mjs`), where `/api/*` does not exist.
- `api.js` routes `requestImage` and `requestDetect` to `direct.js` in this mode. `direct.js` builds exactly the payloads `server.js`
  builds today (`routeImage`, `routeDetect`, `detectPrompt`, `readPartsJson`: same model ids, same fields, same prompt text — copy them
  with a comment naming the server function each one mirrors) and posts them to `https://openrouter.ai/api/v1/images` and
  `/chat/completions` with `Authorization: Bearer <key>`, `Content-Type: application/json`, `X-Title: NB3 Studio`.
  It maps failures with the same sentences as the server's `upstreamFailure`. Its answers have the same shapes as the server's.
- A fetch that throws (network or CORS) → `The browser could not reach openrouter.ai. Check your connection. If it keeps failing, OpenRouter may not accept calls from a web page: run the studio on your computer with node server.js.`
- No key → `No OpenRouter key. Add yours with the Key button in the top bar.` and NO network call.
- `requestSvgLayers` in this mode rejects `Layered SVG straight from Google needs the studio server.`; video export is off
  (`ffmpeg: false`, as when ffmpeg is missing).
- Call log: each call appends `{ ts, what, model, ms, cost, ok }` to `localStorage['nb3.directLog']` (newest 200 kept);
  `requestLog(tail)` reads it and answers the server's shape `{ entries (newest first), total }`.
- Whether OpenRouter accepts calls from a web page (CORS) was NOT verified (the container cannot reach openrouter.ai). The sentence
  above is what the user sees if it does not.

## 5. Store, actions (`nano-banana-studio/image-studio/js/main.js`, `nano-banana-studio/image-studio/js/store.js`; owner: L4)
- `store.state.caps` gains `envKey: false, browserKey: false, direct: false`. `caps.openrouter` = `envKey || browserKey` (what every
  button already reads). `setCaps` is unchanged.
- At boot: `getStatus()` → `setCaps({ envKey: s.openrouterEnv, browserKey: !!getKey(), direct: s.direct, openrouter: s.openrouterEnv || !!getKey(), gemini, ffmpeg })`.
  No error toast in no-server mode (it is a mode, not a fault).
- `actions.showKey()` → `dialogs.key.open()`.
- `actions.keyInfo()` → `{ stored: maskKey(getKey()), envKey, direct }` (sync).
- `actions.saveKey(key)` → validates with `looksLikeKey` (else rejects `That OpenRouter key does not look right. Paste it again.`),
  stores it, updates caps, toasts `Key saved in this browser.` (kind `ok`), resolves `{ stored: maskKey(key) }`.
- `actions.forgetKey()` → clears it, updates caps, toasts `Key removed from this browser.`.
- `actions.checkKey(key?)` → `api.checkKey(key)`; resolves its answer; does not store anything and does not toast.

## 6. Interface (`nano-banana-studio/image-studio/js/ui/dialog-key.js` new, `ui/topbar.js`, `ui/overlays.js`, `ui/shell.js`, `ui/icons.js`, `nano-banana-studio/image-studio/css/app.css`; owner: U3)
- Top bar: a `Key` button (key icon + the word `Key`) at the right end, before the spend button. Tip `OpenRouter key`. Primary
  (accent) while `!caps.openrouter`, plain otherwise. Calls `actions.showKey()`.
- `mountShell` returns `dialogs.key` (`{ open(), close() }`), built like the other dialogs (`modal.js`).
- The dialog, title `OpenRouter key`:
  - One line in `--c-text-2`: server mode `For testing. The key stays in this browser and goes only to the studio server on this computer.`;
    no-server mode `For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.`
  - When a key is stored: `Saved key: <masked>` and a `Forget the key` button (ghost). When `.env` also has one (server mode):
    `The studio server also has a key in .env. The key saved here is used first.`
  - A password field labelled `Paste a key` (`type="password"`, `autocomplete="off"`, `spellcheck="false"`, `dir="ltr"`), a `Show` toggle.
  - Buttons: `Check the key` (calls `actions.checkKey(value || undefined)`; shows `Key works · <label> · <limitRemaining as $0.00 or "no limit"> left`
    or the error sentence in the dialog's banner; it says under itself `Free: it asks OpenRouter about the key, it makes no picture.`),
    and primary `Save` (calls `actions.saveKey(value)`, then closes).
  - A link-styled line: `Get a key at openrouter.ai/keys` → `https://openrouter.ai/keys` (`target="_blank"`, `rel="noopener"`).
  - Enter in the field = Save. Escape closes. First focus on the field.
- Words the S2-strings check knows: every sentence above.

## 7. Static hosting (owner: KEY-S)
- `index.html` at the repository root: a small page that sends the browser to `nano-banana-studio/`, the chooser of the two studios
  (`<meta http-equiv="refresh" content="0; url=nano-banana-studio/">` and a link for no-JS). The two pages left
  under `app/` (`index.html`, `tutorial.html`) send old links on to `nano-banana-studio/image-studio/` with their query and
  hash. `.nojekyll` at the root (empty) so GitHub Pages serves every file as it is.
- Nothing in `nano-banana-studio/image-studio/` may use an absolute path (`/js/...`): every URL relative, so `nano-banana-studio/image-studio/` works under any sub-path. The one exception is
  the studio server's own routes (`/api/*`, `/exports/*`): on a static host `/api/status` simply does not answer, which is how
  `getStatus` finds no-server mode. (Checked 15 Dec: `nano-banana-studio/image-studio/index.html`, `nano-banana-studio/image-studio/css`, `nano-banana-studio/image-studio/js` hold no other absolute URL.)
