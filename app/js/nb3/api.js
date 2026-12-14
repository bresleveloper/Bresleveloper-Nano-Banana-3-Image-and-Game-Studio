// api.js — the studio's own server (NB3.md §2). Relative URLs only; nothing leaves the machine
// except through that server, which holds the key.

const DOWN = 'The studio server is not answering. Start it with start-studio.bat.';

const STOPPED = 'Stopped.';

async function call(method, url, body, signal) {
  if (signal && signal.aborted) throw new Error(STOPPED);
  let res;
  try {
    res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal || undefined,
    });
  } catch {
    if (signal && signal.aborted) throw new Error(STOPPED); // the user's Stop: no status, not a server fault
    const err = new Error(DOWN);
    err.status = 0;
    throw err;
  }
  let json = null;
  try { json = await res.json(); } catch { /* an answer that is not JSON is handled below */ }
  if (signal && signal.aborted) {
    // stopped while the answer was read: the call was made and paid for, so its cost goes with the error
    const err = new Error(STOPPED);
    if (res.ok && json && Number.isFinite(json.cost) && json.cost > 0) err.cost = json.cost;
    throw err;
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

/**
 * Asks the server what it can do.
 * @returns {Promise<{openrouter: boolean, gemini: boolean, ffmpeg: boolean, imageModel: string, detectModel: string}>} the server's answer.
 */
export async function getStatus() {
  const j = await call('GET', '/api/status');
  return {
    openrouter: !!j.openrouter,
    gemini: !!j.gemini,
    ffmpeg: !!j.ffmpeg,
    imageModel: j.imageModel || '',
    detectModel: j.detectModel || '',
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
 * @param {AbortSignal} [args.signal] the dialog's Stop: the fetch is aborted and this rejects with `Stopped.` (no `status`).
 *   The server finishes the upstream call anyway, so that call may still be charged.
 * @returns {Promise<{image: string, mediaType: string, cost: number|null, usage: object, ms: number}>} the picture as a data URL.
 */
export async function requestImage({ prompt, aspect, size, images, background, purpose, signal }) {
  const j = await call('POST', '/api/image', compact({ prompt, aspect, size, images, background, purpose }), signal);
  return { image: j.image, mediaType: j.mediaType, cost: typeof j.cost === 'number' ? j.cost : null, usage: j.usage, ms: j.ms };
}

/**
 * Asks which separate things a picture holds.
 * @param {object} args
 * @param {string} args.image the picture as a data URL.
 * @param {number} [args.max] how many parts at most (3–10).
 * @returns {Promise<{parts: {name: string, description: string}[], background: string, cost: number|null}>} the list.
 */
export async function requestDetect({ image, max }) {
  const j = await call('POST', '/api/detect', compact({ image, max }));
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
export async function requestSvgLayers({ prompt, image, aspect, size }) {
  const j = await call('POST', '/api/svg-layers', compact({ prompt, image, aspect, size }));
  return { svg: j.svg, preview: j.preview, cost: typeof j.cost === 'number' ? j.cost : null };
}

/**
 * Reads the server's list of past calls and what they cost.
 * @param {number} [tail=30] how many of the newest entries to return.
 * @returns {Promise<{entries: {ts: string, what: string, model: string, ms: number, cost: number|null, ok: boolean}[], total: number}>} the log.
 */
export async function requestLog(tail = 30) {
  const j = await call('GET', `/api/log?tail=${encodeURIComponent(tail)}`);
  return { entries: Array.isArray(j.entries) ? j.entries : [], total: typeof j.total === 'number' ? j.total : 0 };
}
