// api.js — the calls to Nano Banana 3 and the call log (NB3.md §2). The page talks to openrouter.ai itself through
// direct.js, with the key saved in this browser (key.js, docs/KEY.md §3, §4). There is no server mode: the page
// never calls the studio server.
import { directImage, directDetect, directKey, directLog } from './direct.js';

const STOPPED = 'Stopped.';

function stoppedError() {
  return new Error(STOPPED); // no status: the caller tells "stopped by the user" from a failure by the missing status
}

/**
 * Asks OpenRouter about a key: GET https://openrouter.ai/api/v1/key, through direct.js.
 * It is free: it makes no picture. Rejects with an Error whose message is a sentence.
 * @param {string} [key] the key to check; the stored one when omitted.
 * @returns {Promise<{ok: boolean, source: string, label: string|null, limit: number|null, limitRemaining: number|null, usage: number|null, isFreeTier: boolean|null}>} what OpenRouter says.
 */
export async function checkKey(key) {
  const given = typeof key === 'string' && key.trim() ? key.trim() : undefined;
  return directKey(given);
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
  const j = await directImage({ prompt, aspect, size, images, background, purpose, signal });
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
  const j = await directDetect({ image, max, signal });
  return { parts: Array.isArray(j.parts) ? j.parts : [], background: j.background || '', cost: typeof j.cost === 'number' ? j.cost : null };
}

/**
 * Reads this browser's list of past calls and what they cost (direct.js keeps the last 200).
 * @param {number} [tail=30] how many of the newest entries to return.
 * @returns {Promise<{entries: {ts: string, what: string, model: string, ms: number, cost: number|null, ok: boolean}[], total: number}>} the log.
 */
export async function requestLog(tail = 30) {
  return directLog(tail);
}
