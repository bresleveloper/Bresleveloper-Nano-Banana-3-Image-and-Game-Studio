// size.js — the one Nano Banana 3 picture size that Generate, Split and Rebuild share: 1K, 2K or 4K.
// The choice is kept under localStorage `nb3.size`, so the next dialog and the next visit open on it.
// The default is the cheapest size (1K, $0.045 a call). Anything else stored, or a storage that throws, means 1K.
import { createSeg } from './widgets.js';

const KEY = 'nb3.size';

/** The three sizes, cheapest first. */
export const SIZES = ['1K', '2K', '4K'];

/** The size every dialog opens on until the user picks another one. */
export const DEFAULT_SIZE = '1K';

/**
 * The remembered size, read fresh from storage every time a dialog opens.
 * @returns {string} '1K', '2K' or '4K'; '1K' when nothing was stored, the stored text is anything else, or storage fails.
 */
export function getSize() {
  try {
    const v = window.localStorage.getItem(KEY);
    return SIZES.includes(v) ? v : DEFAULT_SIZE;
  } catch {
    return DEFAULT_SIZE;
  }
}

/**
 * Remembers a size for the next dialog and the next visit.
 * @param {string} size '1K', '2K' or '4K'; anything else is ignored.
 * @returns {void}
 */
export function setSize(size) {
  if (!SIZES.includes(size)) return;
  try {
    window.localStorage.setItem(KEY, size);
  } catch { /* storage is blocked or full: the pick then holds for the open dialog only */ }
}

/**
 * Builds the Size control the three picture dialogs share: a 1K / 2K / 4K segmented control. A pick is remembered
 * first (`setSize`), then `onChange` runs, so the dialog's own state and the stored choice never differ.
 * @param {string} value the selected size.
 * @param {(size: string) => void} onChange fires when the user picks another size.
 * @returns {{el: HTMLElement, set: (v: string) => void, get: () => string, setDisabled: (b: boolean) => void}} the control.
 */
export function createSizeSeg(value, onChange) {
  return createSeg({
    items: SIZES.map((s) => ({ value: s, label: s })), value, ariaLabel: 'Size',
    onChange: (v) => {
      setSize(v);
      onChange(v);
    },
  });
}
