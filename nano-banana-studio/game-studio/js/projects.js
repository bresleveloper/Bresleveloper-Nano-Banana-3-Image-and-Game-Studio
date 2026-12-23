// projects.js: the projects kept in this browser (docs/v0.2/PLAN.md, section 3.4). Pure data, no DOM.
// One list under nb3.game.projects: { v: 1, items: [{ id, name, created, notes: [{ t, text }] }] }. Sample 01's notes
// live there as an item with id "sample-01", which is never listed as a project.
// Every change reads the store again first, so that two open tabs do not erase each other's notes. A browser that does
// not store (blocked or full) is worked from memory until the page closes.

export const STORE = 'nb3.game.projects';
export const SAMPLE_ID = 'sample-01';
export const SAMPLE_NAME = 'Sample 01';
export const NAME_MAX = 60;
/** The words of an idea box and the ideas offered under it: the projects page and the chat both have them. */
export const IDEA_LABEL = 'Describe your game idea...';
export const IDEAS = ['A frog crosses a pond on lily pads', 'Find the owl hidden in the forest', 'Sort apples and pears into baskets'];

const DEFAULT_NAME = 'Untitled game';
const OWN_ID = /^p[a-z0-9]{8}$/;
const ABC = 'abcdefghijklmnopqrstuvwxyz0123456789';

let items = [];       // the last list read or written
let inMemory = false; // true once the browser refused to read or write

const finite = (v) => typeof v === 'number' && Number.isFinite(v);

/** A name as it is kept: trimmed, at most 60 characters (never half of a pair), never empty. */
function cleanName(v) {
  let s = typeof v === 'string' ? v.trim().slice(0, NAME_MAX) : '';
  if (/[\uD800-\uDBFF]$/.test(s)) s = s.slice(0, -1);
  return s.trim() || DEFAULT_NAME;
}

/** Every stored item is checked by itself: a bad one is dropped, bad notes become an empty list. */
function clean(data) {
  const list = data && typeof data === 'object' && Array.isArray(data.items) ? data.items : [];
  const seen = new Set();
  const out = [];
  for (const it of list) {
    if (!it || typeof it !== 'object') continue;
    const { id } = it;
    if (typeof id !== 'string' || (id !== SAMPLE_ID && !OWN_ID.test(id)) || seen.has(id)) continue;
    seen.add(id);
    const notes = Array.isArray(it.notes) ? it.notes : [];
    out.push({
      id,
      name: id === SAMPLE_ID ? SAMPLE_NAME : cleanName(it.name),
      created: finite(it.created) ? it.created : 0,
      notes: notes.filter((n) => n && typeof n.text === 'string' && finite(n.t)).map((n) => ({ t: n.t, text: n.text })),
    });
  }
  return out;
}

function read() {
  if (inMemory) return items;
  let raw;
  try {
    raw = globalThis.localStorage.getItem(STORE);
  } catch {
    inMemory = true;
    return items;
  }
  let data = null;
  try { data = JSON.parse(raw); } catch { data = null; } // unreadable: start empty, the next change writes a good list
  items = clean(data);
  return items;
}

function write(list) {
  items = list;
  if (inMemory) return;
  try {
    globalThis.localStorage.setItem(STORE, JSON.stringify({ v: 1, items: list }));
  } catch {
    inMemory = true;
  }
}

function newId(all) {
  let id;
  do {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(8));
    id = 'p' + Array.from(bytes, (b) => ABC[b % ABC.length]).join('');
  } while (all.some((p) => p.id === id));
  return id;
}

const copy = (p) => ({ ...p, notes: p.notes.map((n) => ({ ...n })) });

/** @returns {object[]} the user's own projects, newest first. */
export function list() {
  return read().filter((p) => p.id !== SAMPLE_ID).reverse().sort((a, b) => b.created - a.created).map(copy);
}

/** @returns {object|null} the project with this id (Sample 01's item when it has notes), or null. */
export function get(id) {
  const p = read().find((x) => x.id === id);
  return p ? copy(p) : null;
}

/** Makes and keeps a new project named 'Untitled game', 'Untitled game 2', and so on. */
export function create() {
  const all = read();
  const names = new Set(all.filter((p) => p.id !== SAMPLE_ID).map((p) => p.name));
  let name = DEFAULT_NAME;
  for (let n = 2; names.has(name); n++) name = `${DEFAULT_NAME} ${n}`;
  const project = { id: newId(all), name, created: Date.now(), notes: [] };
  write([...all, project]);
  return copy(project);
}

/** @returns {string|null} the name as kept (trimmed, 60 at most, '' gives 'Untitled game'); null for an unknown id. */
export function rename(id, name) {
  const all = read();
  const p = all.find((x) => x.id === id && x.id !== SAMPLE_ID);
  if (!p) return null;
  p.name = cleanName(name);
  write(all);
  return p.name;
}

/** Removes one own project and its notes. Sample 01 cannot be removed. */
export function remove(id) {
  if (id === SAMPLE_ID) return;
  write(read().filter((p) => p.id !== id));
}

/** Keeps a note with its project, making Sample 01's item when needed. @returns {{t: number, text: string}|null} */
export function addNote(id, text) {
  const body = String(text ?? '').trim();
  if (!body) return null;
  const all = read();
  let p = all.find((x) => x.id === id);
  if (!p && id === SAMPLE_ID) {
    p = { id, name: SAMPLE_NAME, created: Date.now(), notes: [] };
    all.push(p);
  }
  if (!p) return null;
  const note = { t: Date.now(), text: body };
  p.notes.push(note);
  write(all);
  return { ...note };
}

/** @returns {boolean} false when the browser does not store; the page then works from memory. */
export function kept() {
  return !inMemory;
}
