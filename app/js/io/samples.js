// samples.js — free pictures to play with (docs/SAMPLES.md). A sample is a file the studio opens like a dropped file.

/** @type {{id: string, name: string, note: string, file: string, thumb: string}[]} */
export const SAMPLES = [
  { id: 'paper-theatre', name: 'Paper theatre', note: '13 layers', file: './demo/paper-theatre.svg', thumb: './samples/thumbs/paper-theatre.webp' },
  { id: 'lighthouse-layers', name: 'Lighthouse bay, split by Nano Banana 3', note: '4 layers, a real split', file: './samples/lighthouse-layers.nb3.json', thumb: './samples/thumbs/lighthouse-layers.webp' },
  { id: 'lighthouse-flat', name: 'Lighthouse bay, one picture', note: '1 layer, ready for Split', file: './samples/lighthouse-flat.jpg', thumb: './samples/thumbs/lighthouse-flat.webp' },
  { id: 'night-city', name: 'Night city', note: '11 layers', file: './samples/night-city.svg', thumb: './samples/thumbs/night-city.webp' },
  { id: 'under-the-sea', name: 'Under the sea', note: '11 layers', file: './samples/under-the-sea.svg', thumb: './samples/thumbs/under-the-sea.webp' },
  { id: 'desert-caravan', name: 'Desert caravan', note: '11 layers', file: './samples/desert-caravan.svg', thumb: './samples/thumbs/desert-caravan.webp' },
  { id: 'example-2', name: 'Jazz poster with a saxophone', note: 'A saxophone, the Eiffel Tower and the title Paris Jazz 2026; one layer, ready for Split', file: './samples/example-2.jpg', thumb: './samples/example-2.jpg' },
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
  const ext = (s.file.split('.').pop() || '').toLowerCase();
  // the File is named after the entry, so the picture and its layer take the entry's name (topbar.kav, opened)
  return new File([blob], s.name + '.' + ext, { type: TYPES[ext] || blob.type || 'application/octet-stream' });
}
