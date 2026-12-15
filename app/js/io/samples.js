// samples.js — free pictures to play with (docs/SAMPLES.md). A sample is a file the studio opens like a dropped file.
// Stub written by the orchestrator (15 Dec): the demo only. The SAMPLES job fills in the rest.

/** @type {{id: string, name: string, note: string, file: string, thumb: string|null}[]} */
export const SAMPLES = [
  { id: 'paper-theatre', name: 'Paper theatre', note: '13 layers', file: './demo/paper-theatre.svg', thumb: null },
];

const TYPES = { svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', json: 'application/json' };

/**
 * Fetches one sample as a File, ready for actions.openFiles.
 * @param {string} id one of SAMPLES' ids.
 * @returns {Promise<File>} the file.
 */
export async function fetchSample(id) {
  const s = SAMPLES.find((x) => x.id === id);
  if (!s) throw new Error('That sample could not be loaded.');
  let blob;
  try {
    const res = await fetch(s.file);
    if (!res.ok) throw new Error(String(res.status));
    blob = await res.blob();
  } catch {
    throw new Error('That sample could not be loaded.');
  }
  const name = s.file.split('/').pop();
  const ext = (name.split('.').pop() || '').toLowerCase();
  return new File([blob], name, { type: TYPES[ext] || blob.type || 'application/octet-stream' });
}
