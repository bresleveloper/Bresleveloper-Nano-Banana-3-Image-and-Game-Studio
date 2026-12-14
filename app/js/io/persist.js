// persist.js — the session in the browser's own storage (IndexedDB 'nb3-studio' / store 'kv').
// A broken record must never block the app: loadSession answers null instead of throwing.
import { serializeDoc } from '../model.js';
import { docFromProjectObject } from './import.js';

const DB_NAME = 'nb3-studio';
const STORE = 'kv';
let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('This browser cannot keep the session between visits.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); dbPromise = null; };
      resolve(db);
    };
    req.onerror = () => reject(new Error('This browser cannot keep the session between visits.'));
    req.onblocked = () => reject(new Error('The session storage is busy. Close the other NB3 Studio tab and try again.'));
  }).catch((e) => {
    dbPromise = null;
    throw e;
  });
  return dbPromise;
}

async function request(mode, run, failure) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(STORE, mode);
    } catch {
      dbPromise = null;
      reject(new Error(failure));
      return;
    }
    const req = run(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req ? req.result : undefined);
    tx.onerror = () => reject(new Error(tx.error && tx.error.name === 'QuotaExceededError'
      ? 'The browser storage is full, so the session could not be saved.' : failure));
    tx.onabort = () => reject(new Error(tx.error && tx.error.name === 'QuotaExceededError'
      ? 'The browser storage is full, so the session could not be saved.' : failure));
  });
}

/**
 * Saves the document and the view.
 * @param {object} doc the Doc to keep.
 * @param {object} view the store's `view` state.
 * @param {string} [slot='session'] the key it is kept under.
 * @returns {Promise<void>} resolves when the browser has stored it.
 */
export async function saveSession(doc, view, slot = 'session') {
  const record = { doc: serializeDoc(doc), view: JSON.parse(JSON.stringify(view ?? {})), savedAt: Date.now() };
  await request('readwrite', (store) => store.put(record, slot), 'The session could not be saved.');
}

/**
 * Loads a saved session, with its layers drawn again and ready to use.
 * @param {string} [slot='session'] the key it was saved under.
 * @returns {Promise<{doc: object, view: object}|null>} the session, or null when there is none or it cannot be read.
 */
export async function loadSession(slot = 'session') {
  try {
    const rec = await request('readonly', (store) => store.get(slot), 'The session could not be read.');
    if (!rec || typeof rec !== 'object' || !rec.doc || typeof rec.doc !== 'object') return null;
    const doc = await docFromProjectObject(rec.doc, { keepMeta: true });
    const view = rec.view && typeof rec.view === 'object' ? rec.view : {};
    return { doc, view };
  } catch {
    return null;
  }
}

/**
 * Forgets a saved session.
 * @param {string} [slot='session'] the key to delete.
 * @returns {Promise<void>} resolves when it is gone.
 */
export async function clearSession(slot = 'session') {
  await request('readwrite', (store) => store.delete(slot), 'The session could not be cleared.');
}

/**
 * The name of the picture kept under a slot, without drawing its layers again (cheap: used for `caps.previous`).
 * @param {string} [slot='previous'] the key.
 * @returns {Promise<string|null>} the name, or null when nothing readable is kept there.
 */
export async function sessionName(slot = 'previous') {
  try {
    const rec = await request('readonly', (store) => store.get(slot), 'The session could not be read.');
    if (!rec || typeof rec !== 'object' || !rec.doc || typeof rec.doc !== 'object') return null;
    const name = typeof rec.doc.name === 'string' ? rec.doc.name.trim() : '';
    return name || 'Picture';
  } catch {
    return null;
  }
}
