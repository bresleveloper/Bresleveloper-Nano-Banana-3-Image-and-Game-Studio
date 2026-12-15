// direct.js — no-server mode (docs/KEY.md section 4): the page talks to openrouter.ai itself, with the key from key.js.
// Used by api.js when /api/status does not answer (GitHub Pages, build/tools/static.mjs). Every payload, prompt and
// sentence below is a copy of server.js; the comment on each names the server function it mirrors. Keep them in step.
// Whether openrouter.ai accepts calls from a web page (CORS) was not verified when this was written.
import { getKey, looksLikeKey } from './key.js';

const BASE = 'https://openrouter.ai/api/v1';
const IMAGE_MODEL = 'google/gemini-nano-banana-3'; // server.js IMAGE_MODEL
const DETECT_MODEL = 'google/gemini-3.5-flash-lite'; // server.js DETECT_MODEL
const ASPECTS = ['1:1', '1:4', '1:8', '2:3', '3:2', '3:4', '4:1', '4:3', '4:5', '5:4', '8:1', '9:16', '16:9', '21:9']; // server.js ASPECTS
const BACKGROUNDS = ['auto', 'transparent', 'opaque']; // server.js BACKGROUNDS
const PICTURE_SIZES = ['1K', '2K', '4K']; // server.js PICTURE_SIZES
const PURPOSES = ['generate', 'cutout', 'plate', 'rebuild']; // server.js PURPOSES
const DATA_URL_RE = /^data:image\/[A-Za-z0-9.+-]+;base64,/; // server.js DATA_URL_RE
const UPSTREAM_TIMEOUT_MS = 330000; // server.js UPSTREAM_TIMEOUT_MS
const LOG_STORE = 'nb3.directLog';
const LOG_KEEP = 200;

export const NO_KEY = 'No OpenRouter key. Add yours with the Key button in the top bar.'; // server.js NO_OPENROUTER_KEY
export const BAD_KEY = 'That OpenRouter key does not look right. Paste it again.'; // server.js BAD_KEY_HEADER
export const COULD_NOT_REACH = 'The browser could not reach openrouter.ai. Check your connection. If it keeps failing, OpenRouter may not accept calls from a web page: run the studio on your computer with node server.js.';
export const NO_SVG = 'Layered SVG straight from Google needs the studio server.';
const WHO_IMAGE = 'Nano Banana 3'; // server.js WHO_IMAGE
const WHO_DETECT = 'The part finder'; // server.js WHO_DETECT
const LOG_WHAT = { generate: 'Picture', cutout: 'Cut-out', plate: 'Background', rebuild: 'Rebuild', detect: 'Find parts' }; // server.js LOG_WHAT

function fail(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

// mirrors server.js upstreamFailure (401 sentence as in docs/KEY.md section 2)
function upstreamFailure(status, who, detail) {
  const more = String(detail || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const tail = more ? ' ' + more : '';
  if (status === 401) return { status: 401, message: 'OpenRouter refused the key (401). Check it with the Key button.' };
  if (status === 402) return { status: 402, message: 'OpenRouter says the balance is too low for this call (402).' };
  if (status === 403) return { status: 403, message: who + ' refused this request (403).' + tail };
  if (status === 429) return { status: 429, message: who + ' is busy (429). Wait a moment and try again.' };
  return { status: 502, message: who + ' did not answer (' + status + ').' + tail };
}

// mirrors server.js scrubKeys: the key is blanked from any upstream message
function scrub(text, key) {
  const out = String(text);
  return key && out.includes(key) ? out.split(key).join('[key removed]') : out;
}

// mirrors server.js readPartsJson
function readPartsJson(text) {
  if (typeof text !== 'string') return null;
  try { return JSON.parse(text); } catch { /* not plain JSON: try the braces below */ }
  const at = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (at < 0 || end <= at) return null;
  try { return JSON.parse(text.slice(at, end + 1)); } catch { return null; }
}

// mirrors server.js detectPrompt
function detectPrompt(max) {
  return [
    'You are preparing a picture for a multiplane (parallax) animation. List the separate things in it that should each become their own layer, nearest to the viewer first.',
    'Rules: 3 to ' + max + ' items. Each item is one visually distinct thing or one tight group (a person, a tree, a building, a title). Do not list the far background (sky, wall, backdrop, floor): it stays behind as the background.',
    'For each item give "name": 1 to 3 plain words, unique; and "description": one short phrase that pins it down by look and place (colour, what it is, where in the frame).',
    'Also give "background": one short phrase for what remains behind everything.',
    'Answer with JSON only: {"parts":[{"name":"...","description":"..."}],"background":"..."}',
  ].join('\n');
}

function theKey() {
  const key = getKey().trim();
  if (!key) throw fail(503, NO_KEY);
  if (!looksLikeKey(key)) throw fail(400, BAD_KEY);
  return key;
}

function stopped(signal) {
  return !!(signal && signal.aborted);
}

// mirrors server.js callOpenRouter: one POST, failures mapped to the server's sentences and statuses
async function post(url, payload, who, key, signal) {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), UPSTREAM_TIMEOUT_MS);
  const fetchControl = new AbortController(); // aborts when the timeout fires or the caller's signal aborts (no AbortSignal.any needed)
  const abortFetch = () => fetchControl.abort();
  timeout.signal.addEventListener('abort', abortFetch);
  if (signal) signal.addEventListener('abort', abortFetch);
  let res;
  let raw = '';
  try {
    if (stopped(signal)) throw new Error('Stopped.');
    res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'X-Title': 'NB3 Studio' },
      body: JSON.stringify(payload),
      signal: fetchControl.signal,
    });
    raw = await res.text();
  } catch (err) {
    if (stopped(signal) || (err && err.message === 'Stopped.')) throw new Error('Stopped.');
    if (timeout.signal.aborted) throw fail(504, who + ' took longer than 5 minutes. Try again.');
    throw fail(0, COULD_NOT_REACH);
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', abortFetch);
  }
  let json = null;
  try { json = JSON.parse(raw); } catch { json = null; }
  if (!res.ok) {
    const upstream = json && json.error && typeof json.error.message === 'string' ? json.error.message : raw;
    const answer = upstreamFailure(res.status, who, scrub(upstream, key));
    const failure = fail(answer.status, answer.message);
    failure.upstreamStatus = res.status;
    throw failure;
  }
  const usage = json && json.usage && typeof json.usage === 'object' ? json.usage : null; // server.js extractUsage
  const cost = usage && usage.cost != null ? usage.cost : null; // server.js extractCost
  return { json, usage, cost };
}

function addLog(what, model, ms, cost, ok) {
  try {
    let list = [];
    try { list = JSON.parse(globalThis.localStorage.getItem(LOG_STORE) || '[]'); } catch { list = []; }
    if (!Array.isArray(list)) list = [];
    list.push({ ts: new Date(Date.now() - ms).toISOString(), what, model, ms, cost: typeof cost === 'number' ? cost : null, ok });
    globalThis.localStorage.setItem(LOG_STORE, JSON.stringify(list.slice(-LOG_KEEP)));
  } catch { /* the log is a convenience: never break the call */ }
}

/** The call log of this browser, in the server's shape: newest first. */
export function directLog(tail = 30) {
  let list = [];
  try { list = JSON.parse(globalThis.localStorage.getItem(LOG_STORE) || '[]'); } catch { list = []; }
  if (!Array.isArray(list)) list = [];
  let total = 0;
  for (const e of list) if (e && typeof e.cost === 'number' && Number.isFinite(e.cost)) total += e.cost;
  let n = Number.parseInt(tail, 10);
  if (!Number.isFinite(n) || n < 1) n = 30;
  if (n > 200) n = 200;
  return { entries: list.slice(-n).reverse(), total };
}

/** mirrors server.js routeImage */
export async function directImage({ prompt, aspect, size, images, background, purpose, signal } = {}) {
  if (typeof prompt !== 'string' || prompt.trim() === '') throw fail(400, 'Write a prompt first.');
  const sz = size === undefined || size === null || size === '' ? '1K' : size;
  if (!PICTURE_SIZES.includes(sz)) throw fail(400, 'Size must be 1K, 2K or 4K.');
  const asp = aspect === undefined || aspect === null || aspect === '' ? '1:1' : aspect;
  if (!ASPECTS.includes(asp)) throw fail(400, 'That shape is not supported.');
  const imgs = images === undefined || images === null ? [] : images;
  if (!Array.isArray(imgs) || imgs.some((u) => typeof u !== 'string' || !DATA_URL_RE.test(u))) throw fail(400, 'The pictures must be data URLs.');
  const why = purpose === undefined || purpose === null || purpose === '' ? 'generate' : purpose;
  if (!PURPOSES.includes(why)) throw fail(400, 'Unknown purpose.');
  const hasBackground = background !== undefined && background !== null && background !== '';
  if (hasBackground && !BACKGROUNDS.includes(background)) throw fail(400, 'Unknown background.');
  const key = theKey();
  const payload = { model: IMAGE_MODEL, prompt, resolution: sz, aspect_ratio: asp };
  if (imgs.length) payload.input_references = imgs.slice(0, 4).map((url) => ({ type: 'image_url', image_url: { url } }));
  if (hasBackground) payload.background = background;
  const started = Date.now();
  let out = null;
  try {
    out = await post(BASE + '/images', payload, WHO_IMAGE, key, signal);
  } catch (err) {
    if (err) addLog(LOG_WHAT[why], IMAGE_MODEL, Date.now() - started, null, false);
    // OpenRouter's 400 on a request that carried a background value is answered as 422 (as the server does).
    if (err && err.upstreamStatus === 400 && hasBackground) throw fail(422, err.message);
    throw err;
  }
  const first = out.json && Array.isArray(out.json.data) ? out.json.data[0] : null;
  const b64 = first && typeof first.b64_json === 'string' ? first.b64_json : '';
  const ms = Date.now() - started;
  if (!b64) {
    addLog(LOG_WHAT[why], IMAGE_MODEL, ms, out.cost, false);
    throw fail(502, 'Nano Banana 3 answered without a picture. Try again.');
  }
  const mediaType = first && typeof first.media_type === 'string' && first.media_type ? first.media_type : 'image/png';
  addLog(LOG_WHAT[why], IMAGE_MODEL, ms, out.cost, true);
  return { image: 'data:' + mediaType + ';base64,' + b64, mediaType, cost: out.cost, usage: out.usage, ms };
}

/** mirrors server.js routeDetect */
export async function directDetect({ image, max, signal } = {}) {
  if (typeof image !== 'string' || !image.startsWith('data:image/')) throw fail(400, 'Send a picture first.');
  const maxAsked = max === undefined || max === null ? 8 : Number(max);
  const m = Number.isFinite(maxAsked) ? Math.min(10, Math.max(3, Math.round(maxAsked))) : 8;
  const key = theKey();
  const payload = {
    model: DETECT_MODEL,
    temperature: 0.2,
    max_tokens: 900,
    usage: { include: true },
    response_format: { type: 'json_object' },
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: detectPrompt(m) },
        { type: 'image_url', image_url: { url: image } },
      ],
    }],
  };
  const started = Date.now();
  let out = null;
  try {
    out = await post(BASE + '/chat/completions', payload, WHO_DETECT, key, signal);
  } catch (err) {
    if (err) addLog(LOG_WHAT.detect, DETECT_MODEL, Date.now() - started, null, false);
    throw err;
  }
  const ms = Date.now() - started;
  const choice = out.json && Array.isArray(out.json.choices) ? out.json.choices[0] : null;
  const content = choice && choice.message ? choice.message.content : null;
  const parsed = readPartsJson(content);
  if (!parsed || !Array.isArray(parsed.parts)) {
    addLog(LOG_WHAT.detect, DETECT_MODEL, ms, out.cost, false);
    throw fail(502, 'Could not read the list of parts. Try again.');
  }
  const parts = [];
  for (const item of parsed.parts) {
    if (parts.length >= m) break;
    if (!item || typeof item !== 'object' || typeof item.name !== 'string') continue;
    const name = item.name.trim().slice(0, 40);
    if (!name) continue;
    const description = typeof item.description === 'string' ? item.description.trim().slice(0, 200) : '';
    parts.push({ name, description });
  }
  const background = typeof parsed.background === 'string' ? parsed.background.trim() : '';
  addLog(LOG_WHAT.detect, DETECT_MODEL, ms, out.cost, true);
  return { parts, background, cost: out.cost, usage: out.usage, ms };
}

/** Layered SVG needs Google's own API and a server-side key: not available here. */
export async function directSvgLayers() {
  throw fail(503, NO_SVG);
}

/** GET /key on OpenRouter (free). Answers the shape of the server's GET /api/key; `key` defaults to the stored one. */
export async function directKey(key) {
  const k = typeof key === 'string' && key.trim() ? key.trim() : getKey().trim();
  if (!k) throw fail(503, NO_KEY);
  if (!looksLikeKey(k)) throw fail(400, BAD_KEY);
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), 10000);
  let res;
  let raw = '';
  try {
    res = await fetch(BASE + '/key', { method: 'GET', headers: { Authorization: 'Bearer ' + k }, signal: timeout.signal });
    raw = await res.text();
  } catch {
    if (timeout.signal.aborted) throw fail(504, 'OpenRouter took longer than 10 seconds. Try again.');
    throw fail(0, COULD_NOT_REACH);
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 401 || res.status === 403) throw fail(401, 'OpenRouter refused this key.');
  if (!res.ok) throw fail(502, 'OpenRouter did not answer (' + res.status + ').');
  let json = null;
  try { json = JSON.parse(raw); } catch { json = null; }
  const data = json && json.data && typeof json.data === 'object' ? json.data : null;
  if (!data) throw fail(502, 'OpenRouter sent an answer the studio cannot read. Try again.');
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const label = typeof data.label === 'string' && data.label ? scrub(data.label, k) : null;
  return {
    ok: true,
    source: 'page',
    label,
    limit: num(data.limit),
    limitRemaining: num(data.limit_remaining),
    usage: num(data.usage),
    isFreeTier: typeof data.is_free_tier === 'boolean' ? data.is_free_tier : null,
  };
}
