// NB3 studio server, v2 (H1 build). Spec: docs/NB3.md section 2. Node built-ins only.
// Blocks marked "copied from _v1" are copies of _v1/server.js; the changed lines in them are
// UPSTREAM_LOG_PATH and the two failure sentences in readBody (docs/NB3.md lists what the user
// sees). Everything else in this file is new for v2.
// Run directly (node server.js) it starts listening; require()d it only exports upstreamFailure.

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');

const PORT = Number(process.env.NB3_PORT) || 4577;
const IMAGE_MODEL = 'google/gemini-nano-banana-3';
const DETECT_MODEL = 'google/gemini-3.5-flash-lite';
const ASPECTS = ['1:1', '1:4', '1:8', '2:3', '3:2', '3:4', '4:1', '4:3', '4:5', '5:4', '8:1', '9:16', '16:9', '21:9'];
const STUDIO_DIR = path.join(__dirname, 'nano-banana-studio');
const APP_DIR = path.join(STUDIO_DIR, 'image-studio'); // '/' is the image studio
const MOUNT = '/nano-banana-studio'; // the whole folder, at the same path as on the published site
const EXPORTS_DIR = path.join(__dirname, 'exports');
const LOG_DIR = path.join(__dirname, 'logs');
const BACKGROUNDS = ['auto', 'transparent', 'opaque'];
const PICTURE_SIZES = ['1K', '2K', '4K'];
const PURPOSES = ['generate', 'cutout', 'plate', 'rebuild'];

const UPSTREAM_TIMEOUT_MS = 330000;
const BODY_LIMIT = 64 * 1024 * 1024;
const FRAME_LIMIT = 48 * 1024 * 1024;
const GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions';
// Test-only hook (docs/NB3.md): NB3_OPENROUTER_BASE replaces https://openrouter.ai/api/v1, read once at start. Only a
// loopback address is accepted, so a typo or a stray variable can never send the key to another host.
const DEFAULT_OPENROUTER_BASE = 'https://openrouter.ai/api/v1';
const OPENROUTER_BASE = (() => {
  const asked = String(process.env.NB3_OPENROUTER_BASE || '').trim().replace(/\/+$/, '');
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(asked) ? asked : DEFAULT_OPENROUTER_BASE;
})();
const IMAGES_URL = OPENROUTER_BASE + '/images';
const CHAT_URL = OPENROUTER_BASE + '/chat/completions';
const KEY_URL = OPENROUTER_BASE + '/key';
const KEY_HEADER = 'X-OpenRouter-Key';
const KEY_SHAPE_RE = /^[\x21-\x7e]{20,300}$/;
const KEY_TIMEOUT_MS = 10000;
const NO_OPENROUTER_KEY = 'No OpenRouter key. Add yours with the Key button in the top bar.';
const BAD_KEY_HEADER = 'That OpenRouter key does not look right. Paste it again.';
const TOO_LARGE = 'That is too large to send. Try a smaller picture.';
const CUT_OFF = 'The request was cut off. Try again.';
const WHO_IMAGE = 'Nano Banana 3';
const WHO_DETECT = 'The part finder';
const DATA_URL_RE = /^data:image\/[A-Za-z0-9.+-]+;base64,/;
const FFMPEG_OK = spawnSync('ffmpeg', ['-version'], { windowsHide: true }).status === 0;
const VIDEO_JOBS = new Map();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
};

// what each log route is called in /api/log
const LOG_WHAT = {
  '/api/image:generate': 'Picture',
  '/api/image:cutout': 'Cut-out',
  '/api/image:plate': 'Background',
  '/api/image:rebuild': 'Rebuild',
  '/api/detect': 'Find parts',
  '/api/svg-layers': 'SVG layers',
};

// --- call log (copied from _v1; only UPSTREAM_LOG_PATH changed) ---
// Test-only hook: NB3_LOG_FILE replaces logs/calls.jsonl (read once at start; docs/NB3.md).
const UPSTREAM_LOG_PATH = process.env.NB3_LOG_FILE ? path.resolve(process.env.NB3_LOG_FILE) : path.join(__dirname, 'logs', 'calls.jsonl');
const BASE64_KEY_RE = /^(data|b64|b64_json|inline_data|inlineData)$/i;

function redactBase64(value, key) {
  if (typeof value === "string") {
    if (/^data:[^;,]+;base64,/.test(value)) return "<base64, " + value.length + " chars>";
    if (key && BASE64_KEY_RE.test(key) && value.length > 256 && /^[A-Za-z0-9+/=]+$/.test(value)) {
      return "<base64, " + value.length + " chars>";
    }
    if (value.length > 4096 && /^[A-Za-z0-9+/=]+$/.test(value)) {
      return "<base64, " + value.length + " chars>";
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => redactBase64(v, key));
  if (value && typeof value === "object") {
    const out = {};
    for (const k of Object.keys(value)) out[k] = redactBase64(value[k], k);
    return out;
  }
  return value;
}

function appendCallLog(entry) {
  try {
    fs.mkdirSync(path.dirname(UPSTREAM_LOG_PATH), { recursive: true });
    fs.appendFileSync(UPSTREAM_LOG_PATH, JSON.stringify(entry) + "\n");
  } catch (err) {
    // logging must never break the route response
  }
}

function logEntry(route, provider, payload, started, httpStatus, usage, cost, responseForLog) {
  return {
    ts: new Date(started).toISOString(),
    route: route,
    provider: provider,
    model: payload.model,
    httpStatus: httpStatus,
    ms: Date.now() - started,
    usage: usage,
    cost: cost,
    request: redactBase64(payload),
    response: redactBase64(responseForLog),
  };
}

// --- .env (copied from _v1) ---
// The key file is the first of these that exists: inside the studio folder; one folder above it (where it sat while the
// studio lived inside Claude Movies); the Claude Movies folder next to the studio (since the move of 14 Dec 2026).
function envFilePath() {
  const places = [
    path.join(__dirname, ".env"),
    path.join(__dirname, "..", ".env"),
    path.join(__dirname, "..", "Claude Movies", ".env"),
  ];
  return places.find((f) => fs.existsSync(f)) || places[1];
}
function readKeys() {
  const keys = {};
  let text = null;
  try {
    text = fs.readFileSync(envFilePath(), "utf8");
  } catch (err) {
    return keys; // missing .env -> no keys; routes answer 503, server itself still runs
  }
  text = String(text).replace(/^﻿/, ""); // strip BOM if present
  const lineRe = /^\s*([A-Z_]+)\s*=\s*(.*)\s*$/;
  for (const line of text.split(/\r?\n/)) {
    const m = lineRe.exec(line);
    if (m) keys[m[1]] = m[2];
  }
  return keys;
}

// --- small helpers (copied from _v1) ---
function fail(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > BODY_LIMIT) {
        reject(fail(413, TOO_LARGE));
        return; // stop buffering; drain the rest, don't hold it in memory
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", () => reject(fail(400, CUT_OFF)));
  });
}

function stripDataUrl(dataURL) {
  const s = String(dataURL);
  const i = s.indexOf("base64,");
  return i >= 0 ? s.slice(i + 7) : s;
}

function isAbortError(err) {
  return Boolean(err && (err.name === "AbortError" || err.name === "TimeoutError" || err.code === "ABORT_ERR"));
}

// The documented image part carries base64; tolerate plain SVG text just in case.
function svgPartText(data) {
  if (typeof data !== "string") return null;
  if (data.slice(0, 256).trimStart().startsWith("<")) return data;
  return Buffer.from(data, "base64").toString("utf8");
}

function extractUsage(json) {
  if (!json || typeof json !== "object") return null;
  return (json.usage && typeof json.usage === "object") ? json.usage : null;
}

function extractCost(usage) {
  return (usage && usage.cost != null) ? usage.cost : null;
}

// --- Gemini svg_layering (copied from _v1, unchanged) ---
async function geminiSvgLayering(keys, route, prompt, size, aspect, imageDataURL) {
  if (!keys.GEMINI_API_KEY) throw fail(503, "no GEMINI_API_KEY in .env");

  const input = [];
  if (imageDataURL !== null && imageDataURL !== undefined) {
    input.push({ type: "image", mime_type: "image/png", data: stripDataUrl(imageDataURL) });
  }
  input.push({ type: "text", text: prompt });

  const payload = {
    model: "gemini-nano-banana-3",
    input: input,
    response_modalities: ["text", "image"],
    generation_config: {
      image_config: { task: "svg_layering" },
      thinking_level: "medium",
    },
    response_format: { type: "image", aspect_ratio: aspect, image_size: size },
  };

  const started = Date.now();
  let httpStatus = null;
  let usage = null;
  let cost = null;
  let responseForLog = null;

  try {
    let res;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
      try {
        res = await fetch(GEMINI_URL, {
          method: "POST",
          headers: {
            "x-goog-api-key": keys.GEMINI_API_KEY,
            "Content-Type": "application/json",
            "Api-Revision": "2026-05-20",
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      const wrapped = isAbortError(err)
        ? fail(504, "gemini: timed out after 330000 ms")
        : fail(502, "gemini request failed: " + (err && err.message ? err.message : String(err)));
      responseForLog = { error: wrapped.message }; // no upstream response existed
      throw wrapped;
    }

    httpStatus = res.status;
    const rawBody = await res.text();
    let json = null;
    try { json = JSON.parse(rawBody); } catch (e) { json = null; }
    responseForLog = json !== null ? json : rawBody.slice(0, 4000);

    if (!res.ok) {
      const detail = (json ? JSON.stringify(json) : String(rawBody)).slice(0, 300).replace(/\s+/g, " ").trim();
      throw fail(502, "gemini " + res.status + ": " + detail);
    }
    if (!json) throw fail(502, "gemini: response was not JSON");

    usage = extractUsage(json);
    cost = extractCost(usage);

    let svg = null;
    let preview = null;
    let previewType = null;
    const steps = Array.isArray(json.steps) ? json.steps : [];
    for (const step of steps) {
      if (!step || step.type !== "model_output") continue;
      const content = Array.isArray(step.content) ? step.content : [];
      for (const part of content) {
        if (!part || part.type !== "image") continue;
        const mime = String(part.mime_type || "");
        if (!svg && /svg/i.test(mime)) svg = svgPartText(part.data);
        else if (!preview && /png/i.test(mime) && typeof part.data === "string") {
          previewType = mime; // amendment v3: preview prefix follows the part's own mime_type
          preview = "data:" + mime + ";base64," + part.data;
        }
      }
    }
    if (!svg && !preview) throw fail(502, "gemini: response had no image part");

    return { svg: svg, preview: preview, previewType: previewType, cost: cost, usage: usage }; // svg=null + preview set -> PNG-only fallback, HTTP 200
  } finally {
    appendCallLog(logEntry(route, "gemini", payload, started, httpStatus, usage, cost, responseForLog));
  }
}

// --- request helpers (new) ----------------------------------------------------

function parseJson(buf) {
  if (!buf.length) return {};
  let value = null;
  try {
    value = JSON.parse(buf.toString('utf8'));
  } catch (err) {
    throw fail(400, 'The body is not valid JSON.');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw fail(400, 'The body must be a JSON object.');
  }
  return value;
}

// Raw body for the video frames (PNG bytes), with its own limit.
function readRawBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooBig = false;
    req.on('data', (chunk) => {
      if (tooBig) return;
      size += chunk.length;
      if (size > limit) {
        tooBig = true;
        reject(fail(413, TOO_LARGE));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!tooBig) resolve(Buffer.concat(chunks));
    });
    req.on('error', () => reject(fail(400, CUT_OFF)));
  });
}

function queryOf(rawUrl) {
  const at = rawUrl.indexOf('?');
  return new URLSearchParams(at < 0 ? '' : rawUrl.slice(at + 1));
}

// Which OpenRouter key a request uses (docs/KEY.md section 2): the page's header first, then .env, else none.
// Returns { key, source } with source 'page', 'env' or null. A header that is present but malformed is a 400.
function pickKey(req, keys) {
  const raw = req && req.headers ? req.headers[KEY_HEADER.toLowerCase()] : undefined;
  const header = typeof raw === 'string' ? raw.trim() : '';
  if (header) {
    if (!KEY_SHAPE_RE.test(header)) throw fail(400, BAD_KEY_HEADER);
    return { key: header, source: 'page' };
  }
  const env = keys && typeof keys.OPENROUTER_API_KEY === 'string' ? keys.OPENROUTER_API_KEY : '';
  if (env) return { key: env, source: 'env' };
  return { key: '', source: null };
}

// The keys a call carries: OPENROUTER_API_KEY is the one picked for this request; ENV_KEY keeps the .env one so both are scrubbed.
function keysFor(req, keys) {
  const pick = pickKey(req, keys);
  if (!pick.key) throw fail(503, NO_OPENROUTER_KEY);
  return Object.assign({}, keys, { OPENROUTER_API_KEY: pick.key, ENV_KEY: keys.OPENROUTER_API_KEY || '', KEY_SOURCE: pick.source });
}

// Keys never reach the browser: any copy of one inside an upstream message is blanked (the page's key and the .env keys).
function scrubKeys(text, keys) {
  let out = String(text);
  for (const key of [keys.OPENROUTER_API_KEY, keys.ENV_KEY, keys.GEMINI_API_KEY]) {
    if (key && out.includes(key)) out = out.split(key).join('[key removed]');
  }
  return out;
}

// The same blanking for a whole logged value (strings anywhere inside it): the call log never holds a key.
function scrubDeep(value, keys) {
  if (typeof value === 'string') return scrubKeys(value, keys);
  if (Array.isArray(value)) return value.map((v) => scrubDeep(v, keys));
  if (value && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value)) out[k] = scrubDeep(value[k], keys);
    return out;
  }
  return value;
}

// The planner's answer should be JSON; if not, take the text from the first { to the last }.
function readPartsJson(text) {
  if (typeof text !== 'string') return null;
  try {
    return JSON.parse(text);
  } catch (err) {
    // not plain JSON: try the braces below
  }
  const at = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (at < 0 || end <= at) return null;
  try {
    return JSON.parse(text.slice(at, end + 1));
  } catch (err) {
    return null;
  }
}

function detectPrompt(max) {
  return [
    'You are preparing a picture for a multiplane (parallax) animation. List the separate things in it that should each become their own layer, nearest to the viewer first.',
    'Rules: 3 to ' + max + ' items. Each item is one visually distinct thing or one tight group (a person, a tree, a building, a title). Do not list the far background (sky, wall, backdrop, floor): it stays behind as the background.',
    'For each item give "name": 1 to 3 plain words, unique; and "description": one short phrase that pins it down by look and place (colour, what it is, where in the frame).',
    'Also give "background": one short phrase for what remains behind everything.',
    'Answer with JSON only: {"parts":[{"name":"...","description":"..."}],"background":"..."}',
  ].join('\n');
}

// What the studio answers, and with which HTTP status, when OpenRouter answers with an error
// (docs/NB3.md section 2, "Error sentences"). Pure: no network, no file, so it can be tested alone.
// 401, 402, 403 and 429 keep their own status, because the browser stops a many-call job at once
// on 401, 402 and 403; every other upstream failure is a 502. `who` names what failed ("Nano Banana 3"
// for the image route, "The part finder" for detect). `detail` is the upstream message, already
// cleared of keys by the caller; only its first 200 characters are used.
function upstreamFailure(status, who, detail) {
  const more = String(detail || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const tail = more ? ' ' + more : '';
  if (status === 401) {
    return { status: 401, message: 'OpenRouter refused the key (401). Check it with the Key button.' };
  }
  if (status === 402) {
    return { status: 402, message: 'OpenRouter says the balance is too low for this call (402).' };
  }
  if (status === 403) return { status: 403, message: who + ' refused this request (403).' + tail };
  if (status === 429) return { status: 429, message: who + ' is busy (429). Wait a moment and try again.' };
  return { status: 502, message: who + ' did not answer (' + status + ').' + tail };
}

// --- upstream: one OpenRouter call (new). Every call, failed or not, writes one log line. ---
// `who` is the name the user sees in a failure sentence. `url` is always one of the two constants.

async function callOpenRouter(keys, route, url, payload, who) {
  const started = Date.now();
  let httpStatus = null;
  let usage = null;
  let cost = null;
  let responseForLog = null;
  try {
    let res = null;
    let rawBody = '';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + keys.OPENROUTER_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      httpStatus = res.status;
      rawBody = await res.text();
    } catch (err) {
      const wrapped = isAbortError(err)
        ? fail(504, who + ' took longer than 5 minutes. Try again.')
        : fail(502, who + ' could not be reached. Try again.');
      responseForLog = { error: wrapped.message };
      throw wrapped;
    } finally {
      clearTimeout(timer);
    }
    let json = null;
    try {
      json = JSON.parse(rawBody);
    } catch (err) {
      json = null;
    }
    responseForLog = json !== null ? json : scrubKeys(rawBody, keys).slice(0, 4000);
    if (!res.ok) {
      const upstream = json && json.error && typeof json.error.message === 'string' ? json.error.message : rawBody;
      const answer = upstreamFailure(res.status, who, scrubKeys(upstream, keys));
      const failure = fail(answer.status, answer.message);
      failure.upstreamStatus = res.status;
      throw failure;
    }
    usage = extractUsage(json);
    cost = extractCost(usage);
    return { json: json, usage: usage, cost: cost };
  } finally {
    appendCallLog(logEntry(route, 'openrouter', scrubDeep(payload, keys), started, httpStatus, usage, cost, scrubDeep(responseForLog, keys)));
  }
}

// --- routes: status and log -----------------------------------------------------

function routeStatus(req, res) {
  const keys = readKeys();
  sendJson(res, 200, {
    ok: true,
    version: 2,
    openrouter: Boolean(keys.OPENROUTER_API_KEY),
    openrouterEnv: Boolean(keys.OPENROUTER_API_KEY),
    keyHeader: KEY_HEADER,
    gemini: Boolean(keys.GEMINI_API_KEY),
    ffmpeg: FFMPEG_OK,
    imageModel: IMAGE_MODEL,
    detectModel: DETECT_MODEL,
  });
}

function routeLog(req, res, rawUrl) {
  let tail = Number.parseInt(queryOf(rawUrl).get('tail'), 10);
  if (!Number.isFinite(tail) || tail < 1) tail = 30;
  if (tail > 200) tail = 200;
  let text = '';
  try {
    text = fs.readFileSync(UPSTREAM_LOG_PATH, 'utf8');
  } catch (err) {
    text = '';
  }
  const rows = [];
  let total = 0;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let entry = null;
    try {
      entry = JSON.parse(line);
    } catch (err) {
      entry = null;
    }
    if (!entry || typeof entry !== 'object') continue;
    if (typeof entry.cost === 'number' && Number.isFinite(entry.cost)) total += entry.cost;
    rows.push(entry);
  }
  const entries = rows.slice(-tail).reverse().map((e) => ({
    ts: e.ts === undefined ? null : e.ts,
    what: Object.prototype.hasOwnProperty.call(LOG_WHAT, e.route) ? LOG_WHAT[e.route] : 'Picture',
    model: e.model === undefined ? null : e.model,
    ms: e.ms === undefined ? null : e.ms,
    cost: typeof e.cost === 'number' ? e.cost : null,
    ok: typeof e.httpStatus === 'number' && e.httpStatus >= 200 && e.httpStatus <= 299,
  }));
  sendJson(res, 200, { entries: entries, total: total });
}

// --- routes: pictures -----------------------------------------------------------

// GET /api/key: free (OpenRouter's key-info call costs nothing), not a paid route, never written to the call log.
async function routeKey(req, res) {
  const keys = keysFor(req, readKeys());
  let up = null;
  let text = '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), KEY_TIMEOUT_MS);
  try {
    up = await fetch(KEY_URL, { method: 'GET', headers: { Authorization: 'Bearer ' + keys.OPENROUTER_API_KEY }, signal: controller.signal });
    text = await up.text();
  } catch (err) {
    if (isAbortError(err)) throw fail(504, 'OpenRouter took longer than 10 seconds. Try again.');
    throw fail(502, 'OpenRouter could not be reached. Try again.');
  } finally {
    clearTimeout(timer);
  }
  if (up.status === 401 || up.status === 403) throw fail(401, 'OpenRouter refused this key.');
  if (!up.ok) throw fail(502, 'OpenRouter did not answer (' + up.status + ').');
  let json = null;
  try { json = JSON.parse(text); } catch (err) { json = null; }
  const data = json && json.data && typeof json.data === 'object' ? json.data : null;
  if (!data) throw fail(502, 'OpenRouter sent an answer the studio cannot read. Try again.');
  const pickStr = (v) => (typeof v === 'string' ? v : null);
  const pickNum = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  sendJson(res, 200, {
    ok: true,
    source: keys.KEY_SOURCE,
    label: pickStr(scrubKeys(data.label === undefined || data.label === null ? '' : data.label, keys)) || null,
    limit: pickNum(data.limit),
    limitRemaining: pickNum(data.limit_remaining),
    usage: pickNum(data.usage),
    isFreeTier: typeof data.is_free_tier === 'boolean' ? data.is_free_tier : null,
  });
}

async function routeImage(req, res) {
  const body = parseJson(await readBody(req));
  const prompt = body.prompt;
  if (typeof prompt !== 'string' || prompt.trim() === '') throw fail(400, 'Write a prompt first.');
  const size = body.size === undefined || body.size === null || body.size === '' ? '1K' : body.size;
  if (!PICTURE_SIZES.includes(size)) throw fail(400, 'Size must be 1K, 2K or 4K.');
  const aspect = body.aspect === undefined || body.aspect === null || body.aspect === '' ? '1:1' : body.aspect;
  if (!ASPECTS.includes(aspect)) throw fail(400, 'That shape is not supported.');
  const images = body.images === undefined || body.images === null ? [] : body.images;
  if (!Array.isArray(images) || images.some((u) => typeof u !== 'string' || !DATA_URL_RE.test(u))) {
    throw fail(400, 'The pictures must be data URLs.');
  }
  const purpose = body.purpose === undefined || body.purpose === null || body.purpose === '' ? 'generate' : body.purpose;
  if (!PURPOSES.includes(purpose)) throw fail(400, 'Unknown purpose.');
  const hasBackground = body.background !== undefined && body.background !== null && body.background !== '';
  if (hasBackground && !BACKGROUNDS.includes(body.background)) throw fail(400, 'Unknown background.');
  const keys = keysFor(req, readKeys());
  const payload = { model: IMAGE_MODEL, prompt: prompt, resolution: size, aspect_ratio: aspect };
  if (images.length) {
    payload.input_references = images.slice(0, 4).map((url) => ({ type: 'image_url', image_url: { url: url } }));
  }
  if (hasBackground) payload.background = body.background;
  const started = Date.now();
  let out = null;
  try {
    out = await callOpenRouter(keys, '/api/image:' + purpose, IMAGES_URL, payload, WHO_IMAGE);
  } catch (err) {
    // OpenRouter's 400 on a request that carried a background value is answered as 422.
    if (err && err.upstreamStatus === 400 && hasBackground) throw fail(422, err.message);
    throw err;
  }
  const first = out.json && Array.isArray(out.json.data) ? out.json.data[0] : null;
  const b64 = first && typeof first.b64_json === 'string' ? first.b64_json : '';
  if (!b64) throw fail(502, 'Nano Banana 3 answered without a picture. Try again.');
  const mediaType = first && typeof first.media_type === 'string' && first.media_type ? first.media_type : 'image/png';
  sendJson(res, 200, {
    image: 'data:' + mediaType + ';base64,' + b64,
    mediaType: mediaType,
    cost: out.cost,
    usage: out.usage,
    ms: Date.now() - started,
  });
}

async function routeDetect(req, res) {
  const body = parseJson(await readBody(req));
  const image = body.image;
  if (typeof image !== 'string' || !image.startsWith('data:image/')) throw fail(400, 'Send a picture first.');
  const maxAsked = body.max === undefined || body.max === null ? 8 : Number(body.max);
  const max = Number.isFinite(maxAsked) ? Math.min(10, Math.max(3, Math.round(maxAsked))) : 8;
  const keys = keysFor(req, readKeys());
  const payload = {
    model: DETECT_MODEL,
    temperature: 0.2,
    max_tokens: 900,
    usage: { include: true },
    response_format: { type: 'json_object' },
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: detectPrompt(max) },
        { type: 'image_url', image_url: { url: image } },
      ],
    }],
  };
  const started = Date.now();
  const out = await callOpenRouter(keys, '/api/detect', CHAT_URL, payload, WHO_DETECT);
  const choice = out.json && Array.isArray(out.json.choices) ? out.json.choices[0] : null;
  const content = choice && choice.message ? choice.message.content : null;
  const parsed = readPartsJson(content);
  if (!parsed || !Array.isArray(parsed.parts)) throw fail(502, 'Could not read the list of parts. Try again.');
  const parts = [];
  for (const item of parsed.parts) {
    if (parts.length >= max) break;
    if (!item || typeof item !== 'object' || typeof item.name !== 'string') continue;
    const name = item.name.trim().slice(0, 40);
    if (!name) continue;
    const description = typeof item.description === 'string' ? item.description.trim().slice(0, 200) : '';
    parts.push({ name: name, description: description });
  }
  const background = typeof parsed.background === 'string' ? parsed.background.trim() : '';
  sendJson(res, 200, {
    parts: parts,
    background: background,
    cost: out.cost,
    usage: out.usage,
    ms: Date.now() - started,
  });
}

async function routeSvgLayers(req, res) {
  const body = parseJson(await readBody(req));
  if (typeof body.prompt !== 'string' || body.prompt.trim() === '') throw fail(400, 'Write a prompt first.');
  const size = typeof body.size === 'string' ? body.size : '2K';
  const aspect = typeof body.aspect === 'string' ? body.aspect : '1:1';
  const image = body.image === undefined || body.image === null ? null : body.image;
  if (image !== null && (typeof image !== 'string' || !image.startsWith('data:image/'))) {
    throw fail(400, 'The pictures must be data URLs.');
  }
  const keys = readKeys();
  const started = Date.now();
  const out = await geminiSvgLayering(keys, '/api/svg-layers', body.prompt, size, aspect, image);
  sendJson(res, 200, {
    svg: out.svg,
    preview: out.preview,
    previewType: out.previewType,
    cost: out.cost,
    usage: out.usage,
    ms: Date.now() - started,
  });
}

// --- routes: video (ffmpeg makes the mp4 from the PNG frames) -----------------------

function requireFfmpeg() {
  if (!FFMPEG_OK) throw fail(503, 'ffmpeg was not found on this PC, so video is off.');
}

function isWhole(value, low, high) {
  return typeof value === 'number' && Number.isInteger(value) && value >= low && value <= high;
}

function frameName(n) {
  return 'f_' + String(n).padStart(5, '0') + '.png';
}

function stampNow() {
  const d = new Date();
  const two = (x) => String(x).padStart(2, '0');
  return d.getFullYear() + two(d.getMonth() + 1) + two(d.getDate()) + '-' +
    two(d.getHours()) + two(d.getMinutes()) + two(d.getSeconds());
}

function jobFromBody(body) {
  const job = typeof body.id === 'string' ? VIDEO_JOBS.get(body.id) : undefined;
  if (!job) throw fail(400, 'Unknown video job.');
  return job;
}

function forgetJob(job) {
  try {
    fs.rmSync(job.dir, { recursive: true, force: true });
  } catch (err) {
    // best effort: the folder lives in the temp directory
  }
  VIDEO_JOBS.delete(job.id);
}

function runFfmpeg(args) {
  return new Promise((resolve) => {
    let stderr = '';
    let child = null;
    try {
      child = spawn('ffmpeg', args, { windowsHide: true });
    } catch (err) {
      resolve({ code: 1, stderr: String(err && err.message) });
      return;
    }
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-4000);
    });
    child.on('error', (err) => resolve({ code: 1, stderr: stderr + String(err && err.message) }));
    child.on('close', (code) => resolve({ code: code, stderr: stderr }));
  });
}

async function routeVideoStart(req, res) {
  requireFfmpeg();
  const body = parseJson(await readBody(req));
  if (!isWhole(body.fps, 1, 60)) throw fail(400, 'The frame rate must be from 1 to 60.');
  if (!isWhole(body.width, 16, 4096) || !isWhole(body.height, 16, 4096)) {
    throw fail(400, 'The width and height must be from 16 to 4096 pixels.');
  }
  if (!isWhole(body.frames, 1, 3600)) throw fail(400, 'The frame count must be from 1 to 3600.');
  let name = typeof body.name === 'string' ? body.name.replace(/[^a-z0-9-]/g, '').slice(0, 40) : '';
  if (!name) name = 'move';
  const id = crypto.randomBytes(8).toString('hex');
  const dir = path.join(os.tmpdir(), 'nb3-video-' + id);
  fs.mkdirSync(dir, { recursive: true });
  VIDEO_JOBS.set(id, {
    id: id,
    fps: body.fps,
    width: body.width,
    height: body.height,
    frames: body.frames,
    name: name,
    dir: dir,
  });
  sendJson(res, 200, { id: id });
}

async function routeVideoFrame(req, res, rawUrl) {
  requireFfmpeg();
  const query = queryOf(rawUrl);
  const job = VIDEO_JOBS.get(query.get('id') || '');
  if (!job) throw fail(400, 'Unknown video job.');
  const n = Number(query.get('n'));
  if (!Number.isInteger(n) || n < 1 || n > job.frames) throw fail(400, 'Bad frame number.');
  const picture = await readRawBody(req, FRAME_LIMIT);
  fs.writeFileSync(path.join(job.dir, frameName(n)), picture);
  sendJson(res, 200, { ok: true });
}

// Picks a free name in exports/ and claims it at once, so two recordings finished in the same
// second never share one: name-stamp.mp4, then name-stamp-2.mp4, name-stamp-3.mp4 ... The empty
// file made here is what ffmpeg then overwrites (-y); "wx" makes the claim atomic, also when two
// recordings finish at the same moment.
function claimExportFile(base) {
  fs.mkdirSync(EXPORTS_DIR, { recursive: true });
  for (let n = 1; ; n++) {
    const file = path.join(EXPORTS_DIR, base + (n === 1 ? '' : '-' + n) + '.mp4');
    try {
      fs.closeSync(fs.openSync(file, 'wx'));
      return file;
    } catch (err) {
      if (!err || err.code !== 'EEXIST') throw err;
    }
  }
}

async function routeVideoFinish(req, res) {
  requireFfmpeg();
  const job = jobFromBody(parseJson(await readBody(req)));
  for (let n = 1; n <= job.frames; n++) {
    if (!fs.existsSync(path.join(job.dir, frameName(n)))) throw fail(400, 'Frame ' + n + ' never arrived.');
  }
  const file = claimExportFile(job.name + '-' + stampNow());
  const filename = path.basename(file);
  // setparams is what writes the colour primaries and transfer tags: without it ffprobe reads both
  // as "unknown" on ffmpeg 8.0.1 (the -color_* options only reach the colour space).
  const args = [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-framerate', String(job.fps),
    '-i', path.join(job.dir, 'f_%05d.png'),
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p,' +
      'setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '15',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-movflags', '+faststart',
    file,
  ];
  const result = await runFfmpeg(args);
  if (result.code !== 0) {
    fs.rmSync(file, { force: true });
    throw fail(500, ('ffmpeg could not make the video. ' + result.stderr.trim().slice(-200)).trim());
  }
  const bytes = fs.statSync(file).size;
  forgetJob(job);
  sendJson(res, 200, { file: file, url: '/exports/' + filename, bytes: bytes });
}

async function routeVideoCancel(req, res) {
  requireFfmpeg();
  const job = jobFromBody(parseJson(await readBody(req)));
  forgetJob(job);
  sendJson(res, 200, { ok: true });
}

// --- static files (new) --------------------------------------------------------------

// Maps a raw URL path onto root. Returns null (so: 404) for anything that does not decode,
// holds a NUL character, or resolves outside root.
function staticTarget(root, pathname) {
  let decoded = null;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (err) {
    return null;
  }
  if (decoded.indexOf('\u0000') !== -1) return null;
  const full = path.normalize(path.join(root, decoded));
  if (!full.startsWith(root + path.sep)) return null;
  return full;
}

function streamTo(res, file, range) {
  const stream = range
    ? fs.createReadStream(file, { start: range.start, end: range.end })
    : fs.createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

function serveFile(req, res, file, ranges) {
  const mime = MIME[path.extname(file).toLowerCase()];
  if (!mime) throw fail(404, 'Not found.');
  let stat = null;
  try {
    stat = fs.statSync(file);
  } catch (err) {
    stat = null;
  }
  if (!stat || !stat.isFile()) throw fail(404, 'Not found.');
  const size = stat.size;
  const headOnly = req.method === 'HEAD';
  if (ranges) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || '').trim());
    if (match && (match[1] !== '' || match[2] !== '')) {
      let start;
      let end;
      if (match[1] === '') {
        start = Math.max(0, size - Number(match[2]));
        end = size - 1;
      } else {
        start = Number(match[1]);
        end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
      }
      if (start > end || start >= size) {
        res.writeHead(416, { 'Content-Type': 'application/json', 'Content-Range': 'bytes */' + size });
        res.end(JSON.stringify({ error: 'That range is not available.' }));
        return;
      }
      res.writeHead(206, {
        'Content-Type': mime,
        'Content-Range': 'bytes ' + start + '-' + end + '/' + size,
        'Content-Length': end - start + 1,
        'Accept-Ranges': 'bytes',
      });
      if (headOnly) {
        res.end();
        return;
      }
      streamTo(res, file, { start: start, end: end });
      return;
    }
  }
  const headers = { 'Content-Type': mime, 'Content-Length': size };
  if (ranges) headers['Accept-Ranges'] = 'bytes';
  res.writeHead(200, headers);
  if (headOnly) {
    res.end();
    return;
  }
  streamTo(res, file, null);
}

// The whole nano-banana-studio folder under MOUNT. A folder address without the slash is sent on to the one with it
// (relative links need it), the query kept; with the slash it answers the folder's index.html.
function serveStudio(req, res, rawUrl, rawPath) {
  const rest = rawPath.slice(MOUNT.length); // '' or '/...'
  const file = rest ? staticTarget(STUDIO_DIR, rest.endsWith('/') ? rest + 'index.html' : rest) : STUDIO_DIR;
  if (!file) throw fail(404, 'Not found.');
  let folder = false;
  try {
    folder = fs.statSync(file).isDirectory();
  } catch (err) {
    folder = false;
  }
  if (folder) {
    res.writeHead(301, { Location: rawPath + '/' + rawUrl.slice(rawPath.length) });
    res.end();
    return;
  }
  serveFile(req, res, file, false);
}

function serveExport(req, res, rawPath) {
  const name = rawPath.slice('/exports/'.length);
  if (!/^[A-Za-z0-9._-]+\.(mp4|png)$/.test(name)) throw fail(404, 'Not found.');
  const file = staticTarget(EXPORTS_DIR, '/' + name);
  if (!file) throw fail(404, 'Not found.');
  serveFile(req, res, file, true);
}

// --- guard and body type (new) ---------------------------------------------------------

function checkGuard(req) {
  const host = String(req.headers.host || '').toLowerCase();
  if (host !== 'localhost:' + PORT && host !== '127.0.0.1:' + PORT) {
    throw fail(403, 'This address is not allowed.');
  }
  const origin = req.headers.origin;
  if (origin !== undefined && origin !== 'http://localhost:' + PORT && origin !== 'http://127.0.0.1:' + PORT) {
    throw fail(403, 'This page is not allowed to use the studio.');
  }
}

function checkBodyType(req, route) {
  const type = String(req.headers['content-type'] || '').toLowerCase();
  if (route.body === 'png') {
    if (!type.startsWith('image/png')) throw fail(415, 'Send a PNG.');
    return;
  }
  if (!type.startsWith('application/json')) throw fail(415, 'Send JSON.');
}

// --- dispatch (new) -------------------------------------------------------------------

const API = [
  { method: 'GET', path: '/api/status', run: routeStatus, body: null },
  { method: 'GET', path: '/api/log', run: routeLog, body: null },
  { method: 'GET', path: '/api/key', run: routeKey, body: null },
  { method: 'POST', path: '/api/image', run: routeImage, body: 'json' },
  { method: 'POST', path: '/api/detect', run: routeDetect, body: 'json' },
  { method: 'POST', path: '/api/svg-layers', run: routeSvgLayers, body: 'json' },
  { method: 'POST', path: '/api/video/start', run: routeVideoStart, body: 'json' },
  { method: 'POST', path: '/api/video/frame', run: routeVideoFrame, body: 'png' },
  { method: 'POST', path: '/api/video/finish', run: routeVideoFinish, body: 'json' },
  { method: 'POST', path: '/api/video/cancel', run: routeVideoCancel, body: 'json' },
];

function sendError(res, err) {
  if (res.headersSent) {
    res.end();
    return;
  }
  if (err && typeof err.status === 'number') {
    sendJson(res, err.status, { error: err.message });
    return;
  }
  process.stderr.write('NB3 Studio: ' + (err && err.message ? err.message : 'unknown error') + '\n');
  sendJson(res, 500, { error: 'Something went wrong in the studio server.' });
}

async function handle(req, res) {
  try {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const rawUrl = String(req.url || '/');
    const rawPath = rawUrl.split('?')[0];
    const method = req.method;
    if (rawPath.startsWith('/api/')) {
      checkGuard(req);
      if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') {
        throw fail(405, 'This method is not allowed.');
      }
      const route = API.find((r) => r.path === rawPath);
      if (!route) throw fail(404, 'Not found.');
      const headOk = route.method === 'GET' && method === 'HEAD';
      if (method !== route.method && !headOk) throw fail(405, 'Use ' + route.method + ' for this route.');
      if (method === 'POST') checkBodyType(req, route);
      await route.run(req, res, rawUrl);
      return;
    }
    if (method !== 'GET' && method !== 'HEAD') throw fail(405, 'This method is not allowed.');
    if (rawPath.startsWith('/exports/')) {
      serveExport(req, res, rawPath);
      return;
    }
    if (rawPath === MOUNT || rawPath.startsWith(MOUNT + '/')) {
      serveStudio(req, res, rawUrl, rawPath);
      return;
    }
    const file = staticTarget(APP_DIR, rawPath === '/' ? '/index.html' : rawPath);
    if (!file) throw fail(404, 'Not found.');
    serveFile(req, res, file, false);
  } catch (err) {
    sendError(res, err);
  }
}

// --- start-up ----------------------------------------------------------------------------

function start() {
  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => sendError(res, err));
  });

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      console.log('NB3 Studio is already running on http://localhost:' + PORT + MOUNT + '/');
      process.exitCode = 0;
      return;
    }
    console.error('NB3 Studio could not start: ' + (err && err.message ? err.message : 'unknown error'));
    process.exitCode = 1;
  });

  fs.mkdirSync(LOG_DIR, { recursive: true });
  fs.mkdirSync(EXPORTS_DIR, { recursive: true });
  server.listen(PORT, '127.0.0.1', () => {
    console.log('NB3 Studio on http://localhost:' + PORT + MOUNT + '/');
  });
}

// Listen only when run directly (node server.js). A test can require() this file without a port
// being opened or a folder made; the one thing it gets back is the pure function below.
if (require.main === module) start();

module.exports = { upstreamFailure, pickKey };
