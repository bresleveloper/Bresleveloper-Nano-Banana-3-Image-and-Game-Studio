// api.js — the studio's own server (NB3.md §2). Relative URLs only. In server mode nothing leaves the machine
// except through that server; the page's OpenRouter key (key.js) travels in the X-OpenRouter-Key header.
// With no server (a static host) the page talks to openrouter.ai itself through direct.js (docs/KEY.md §3, §4).
import { getKey } from './key.js';
import { directImage, directDetect, directSvgLayers, directKey, directLog } from './direct.js';

const DOWN = 'The studio server is not answering. Start it with start-studio.bat.';
const STOPPED = 'Stopped.';
const KEY_HEADER = 'X-OpenRouter-Key';

let MODE = 'unknown'; // 'server' | 'direct' | 'unknown' until getStatus has answered

function stoppedError() {
  return new Error(STOPPED); // no status: the caller tells "stopped by the user" from a failure by the missing status
}

async function call(method, url, body, { signal, key } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const k = key !== undefined ? key : getKey();
  if (k) headers[KEY_HEADER] = k;
  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch {
    if (signal && signal.aborted) throw stoppedError();
    const err = new Error(DOWN);
    err.status = 0;
    throw err;
  }
  let json = null;
  try { json = await res.json(); } catch {
    if (signal && signal.aborted) throw stoppedError();
    /* an answer that is not JSON is handled below */
  }
  if (!res.ok) {
    const err = new Error((json && typeof json.error === 'string' && json.error) || `The studio server answered with an error (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  if (json === null || typeof json !== 'object') {
    const err = new Error('The studio server sent an answer the studio cannot read. Try again.');
    err.status = res.status;
    throw err;
  }
  return json;
}

function compact(o) {
  const out = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null) out[k] = v;
  return out;
}

const DIRECT_STATUS = Object.freeze({
  openrouter: false, openrouterEnv: false, gemini: false, ffmpeg: false, imageModel: '', detectModel: '', direct: true,
});

const RETRY_MS = 800;

function isStudio(j) {
  return Boolean(j) && typeof j === 'object' && j.version === 2;
}

/** One GET of api/status, relative to the page (under /Repo/app/ it asks /Repo/app/api/status). null when it did not answer JSON. */
async function probeStatus() {
  try {
    const res = await fetch(new URL('api/status', document.baseURI).href);
    return await res.json();
  } catch { return null; }
}

/** 'server' when /api/status answered as a v2 studio server, 'direct' when it did not, 'unknown' before getStatus ran. */
export function mode() {
  return MODE;
}

/**
 * Asks the server what it can do, and decides the mode: server mode when GET /api/status answers JSON with version 2,
 * otherwise no-server mode (direct: true, everything off). Never throws for a missing server. Once the page is in
 * no-server mode it stays there; once in server mode a later failure to answer is thrown as the server-down sentence.
 * @returns {Promise<{openrouter: boolean, openrouterEnv: boolean, gemini: boolean, ffmpeg: boolean, imageModel: string, detectModel: string, direct: boolean}>} the answer.
 */
export async function getStatus() {
  if (MODE === 'direct') return { ...DIRECT_STATUS };
  const host = String(globalThis.location && globalThis.location.hostname || '');
  const local = host === 'localhost' || host === '127.0.0.1';
  let j = await probeStatus();
  if (!isStudio(j) && local && MODE !== 'server') { // a slow start or one dropped request on this computer: ask once more
    await new Promise((r) => setTimeout(r, RETRY_MS));
    j = await probeStatus();
  }
  if (!isStudio(j)) {
    if (MODE === 'server') {
      const err = new Error(DOWN);
      err.status = 0;
      throw err;
    }
    MODE = 'direct';
    return { ...DIRECT_STATUS };
  }
  MODE = 'server';
  return {
    openrouter: !!j.openrouter,
    openrouterEnv: j.openrouterEnv === undefined ? !!j.openrouter : !!j.openrouterEnv,
    gemini: !!j.gemini,
    ffmpeg: !!j.ffmpeg,
    imageModel: j.imageModel || '',
    detectModel: j.detectModel || '',
    direct: false,
  };
}

async function ensureMode() {
  if (MODE === 'unknown') await getStatus();
  return MODE;
}

/**
 * Asks OpenRouter about a key. It is free: it makes no picture. Server mode: GET /api/key with the key in the header;
 * no-server mode: GET https://openrouter.ai/api/v1/key. Rejects with an Error whose message is a sentence.
 * @param {string} [key] the key to check; the stored one when omitted.
 * @returns {Promise<{ok: boolean, source: string, label: string|null, limit: number|null, limitRemaining: number|null, usage: number|null, isFreeTier: boolean|null}>} what OpenRouter says.
 */
export async function checkKey(key) {
  const given = typeof key === 'string' && key.trim() ? key.trim() : undefined;
  if ((await ensureMode()) === 'direct') return directKey(given);
  const j = await call('GET', '/api/key', undefined, { key: given });
  return {
    ok: j.ok !== false,
    source: j.source || 'page',
    label: j.label === undefined ? null : j.label,
    limit: typeof j.limit === 'number' ? j.limit : null,
    limitRemaining: typeof j.limitRemaining === 'number' ? j.limitRemaining : null,
    usage: typeof j.usage === 'number' ? j.usage : null,
    isFreeTier: typeof j.isFreeTier === 'boolean' ? j.isFreeTier : null,
  };
}

/**
 * Asks Nano Banana 3 for one picture (this spends money).
 * @param {object} args
 * @param {string} args.prompt what to draw or change.
 * @param {string} [args.aspect] one of the 14 aspect ratios.
 * @param {string} [args.size] '1K', '2K' or '4K'.
 * @param {string[]} [args.images] pictures to edit, as data URLs.
 * @param {string} [args.background] 'auto', 'transparent' or 'opaque'.
 * @param {string} [args.purpose] 'generate', 'cutout', 'plate' or 'rebuild' (only for the call log).
 * @param {AbortSignal} [args.signal] aborting it rejects with Error('Stopped.') (no status) and drops the call.
 * @returns {Promise<{image: string, mediaType: string, cost: number|null, usage: object, ms: number}>} the picture as a data URL.
 */
export async function requestImage({ prompt, aspect, size, images, background, purpose, signal }) {
  if (signal && signal.aborted) throw stoppedError();
  const j = (await ensureMode()) === 'direct'
    ? await directImage({ prompt, aspect, size, images, background, purpose, signal })
    : await call('POST', '/api/image', compact({ prompt, aspect, size, images, background, purpose }), { signal });
  return { image: j.image, mediaType: j.mediaType, cost: typeof j.cost === 'number' ? j.cost : null, usage: j.usage, ms: j.ms };
}

/**
 * Asks which separate things a picture holds.
 * @param {object} args
 * @param {string} args.image the picture as a data URL.
 * @param {number} [args.max] how many parts at most (3–10).
 * @param {AbortSignal} [args.signal] aborting it rejects with Error('Stopped.') (no status).
 * @returns {Promise<{parts: {name: string, description: string}[], background: string, cost: number|null}>} the list.
 */
export async function requestDetect({ image, max, signal }) {
  if (signal && signal.aborted) throw stoppedError();
  const j = (await ensureMode()) === 'direct'
    ? await directDetect({ image, max, signal })
    : await call('POST', '/api/detect', compact({ image, max }), { signal });
  return { parts: Array.isArray(j.parts) ? j.parts : [], background: j.background || '', cost: typeof j.cost === 'number' ? j.cost : null };
}

/**
 * Asks Google's own API for a layered SVG (needs a Gemini key on the server).
 * @param {object} args
 * @param {string} args.prompt what to draw.
 * @param {string} [args.image] a picture to start from, as a data URL.
 * @param {string} [args.aspect] an aspect ratio.
 * @param {string} [args.size] '1K', '2K' or '4K'.
 * @returns {Promise<{svg: string, preview: string, cost: number|null}>} the layered SVG and a preview picture.
 */
export async function requestSvgLayers({ prompt, image, aspect, size, signal }) {
  if (signal && signal.aborted) throw stoppedError();
  if ((await ensureMode()) === 'direct') await directSvgLayers();
  const j = await call('POST', '/api/svg-layers', compact({ prompt, image, aspect, size }), { signal });
  return { svg: j.svg, preview: j.preview, cost: typeof j.cost === 'number' ? j.cost : null };
}

/**
 * Reads the server's list of past calls and what they cost.
 * @param {number} [tail=30] how many of the newest entries to return.
 * @returns {Promise<{entries: {ts: string, what: string, model: string, ms: number, cost: number|null, ok: boolean}[], total: number}>} the log.
 */
export async function requestLog(tail = 30) {
  if ((await ensureMode()) === 'direct') return directLog(tail);
  const j = await call('GET', `/api/log?tail=${encodeURIComponent(tail)}`);
  return { entries: Array.isArray(j.entries) ? j.entries : [], total: typeof j.total === 'number' ? j.total : 0 };
}
