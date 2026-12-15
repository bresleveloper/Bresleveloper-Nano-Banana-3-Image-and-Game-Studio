// key.js — the OpenRouter key typed in the page (docs/KEY.md section 3). No imports.
// The key lives in this browser's localStorage and nowhere else; api.js sends it to the studio server
// (server mode) or straight to openrouter.ai (no-server mode, direct.js).

export const KEY_STORE = 'nb3.openrouterKey';

const SHAPE = /^[\x21-\x7e]{20,300}$/;

/** The stored key, or '' when there is none. Never throws (storage may be missing or blocked). */
export function getKey() {
  try {
    const v = globalThis.localStorage.getItem(KEY_STORE);
    return typeof v === 'string' ? v : '';
  } catch {
    return '';
  }
}

/** Stores the trimmed key; an empty value forgets it. Returns the stored string. */
export function setKey(key) {
  const k = typeof key === 'string' ? key.trim() : '';
  if (!k) {
    clearKey();
    return '';
  }
  try { globalThis.localStorage.setItem(KEY_STORE, k); } catch { /* storage unavailable: the key lives only until the page closes */ }
  return k;
}

/** Forgets the stored key. */
export function clearKey() {
  try { globalThis.localStorage.removeItem(KEY_STORE); } catch { /* nothing to remove */ }
}

/** True when the trimmed value is 20 to 300 printable ASCII characters with no spaces. */
export function looksLikeKey(key) {
  return typeof key === 'string' && SHAPE.test(key.trim());
}

/** 'sk-or-v1-…a1b2': the first 9 characters, an ellipsis, the last 4. '' for none. */
export function maskKey(key) {
  const k = typeof key === 'string' ? key.trim() : '';
  if (!k) return '';
  if (k.length <= 13) return k.slice(0, 3) + '…' + k.slice(-2);
  return k.slice(0, 9) + '…' + k.slice(-4);
}
