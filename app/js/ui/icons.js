// icons.js — one icon family: 18×18 grid, stroke 1.6, round caps and joins, no fill (DESIGN.md §4).

const PATHS = {
  orbit: '<circle cx="9" cy="9" r="2.1"/><ellipse cx="9" cy="9" rx="7.5" ry="3.2" transform="rotate(-32 9 9)"/>',
  move: '<path d="M9 2.4v13.2M2.4 9h13.2"/><path d="M6.7 4.7 9 2.4l2.3 2.3M6.7 13.3 9 15.6l2.3-2.3M4.7 6.7 2.4 9l2.3 2.3M13.3 6.7 15.6 9l-2.3 2.3"/>',
  rotate: '<path d="M15.75 9a6.75 6.75 0 1 1-6.75-6.75c1.89 0 3.7.75 5.06 2.06L15.75 6"/><path d="M15.75 2.25V6H12"/>',
  scale: '<path d="M11.25 2.25h4.5v4.5M15.75 2.25l-5.25 5.25M6.75 15.75h-4.5v-4.5M2.25 15.75l5.25-5.25"/>',
  undo: '<path d="M6.75 10.5 3 6.75 6.75 3"/><path d="M3 6.75h7.9a4.1 4.1 0 0 1 0 8.2H8.25"/>',
  redo: '<path d="M11.25 10.5 15 6.75 11.25 3"/><path d="M15 6.75H7.1a4.1 4.1 0 0 0 0 8.2h2.65"/>',
  eye: '<path d="M1.7 9s2.9-5 7.3-5 7.3 5 7.3 5-2.9 5-7.3 5-7.3-5-7.3-5Z"/><circle cx="9" cy="9" r="2.1"/>',
  eyeOff: '<path d="M1.7 9s2.9-5 7.3-5 7.3 5 7.3 5-2.9 5-7.3 5-7.3-5-7.3-5Z"/><circle cx="9" cy="9" r="2.1"/><path d="M3 15 15 3"/>',
  lock: '<rect x="3.6" y="8" width="10.8" height="7.4" rx="2"/><path d="M6.2 8V6a2.8 2.8 0 0 1 5.6 0v2"/>',
  unlock: '<rect x="3.6" y="8" width="10.8" height="7.4" rx="2"/><path d="M6.2 8V6a2.8 2.8 0 0 1 5.4-1"/>',
  more: '<path d="M3.9 9h.01M9 9h.01M14.1 9h.01" stroke-width="2.4"/>',
  plus: '<path d="M9 3.6v10.8M3.6 9h10.8"/>',
  close: '<path d="m4.6 4.6 8.8 8.8M13.4 4.6l-8.8 8.8"/>',
  check: '<path d="m3.8 9.6 3.4 3.4 7-7.6"/>',
  chevronDown: '<path d="m4.6 7 4.4 4.4L13.4 7"/>',
  spin: '<path d="M15.4 9.6c0 1.9-2.9 3.4-6.4 3.4S2.6 11.5 2.6 9.6 5.5 6.2 9 6.2c1.2 0 2.3.2 3.3.6"/><path d="m10.4 3.5 2.2 3.1-3.2 1.1"/>',
  frame: '<path d="M3 6V4.6A1.6 1.6 0 0 1 4.6 3H6M12 3h1.4A1.6 1.6 0 0 1 15 4.6V6M15 12v1.4a1.6 1.6 0 0 1-1.6 1.6H12M6 15H4.6A1.6 1.6 0 0 1 3 13.4V12"/><rect x="6.6" y="6.6" width="4.8" height="4.8" rx="1"/>',
  options: '<path d="M2.8 5.2h5.3M11.9 5.2h3.3M2.8 9h2.5M9.1 9h6.1M2.8 12.8h6.9M13.5 12.8h1.7"/><circle cx="10" cy="5.2" r="1.9"/><circle cx="7.2" cy="9" r="1.9"/><circle cx="11.6" cy="12.8" r="1.9"/>',
  help: '<circle cx="9" cy="9" r="7"/><path d="M6.9 7.1a2.2 2.2 0 1 1 3.2 2c-.7.4-1.1.8-1.1 1.6"/><path d="M9 12.9h.01" stroke-width="2"/>',
  link: '<path d="M6.75 9.75a3.75 3.75 0 0 0 5.65.4l2.25-2.25a3.75 3.75 0 0 0-5.3-5.3L8.1 3.5"/><path d="M11.25 8.25a3.75 3.75 0 0 0-5.65-.4L3.35 10.1a3.75 3.75 0 0 0 5.3 5.3l1.25-1.25"/>',
  unlink: '<path d="M8.5 5.4 9.6 4.3a3.4 3.4 0 0 1 4.8 4.8l-1.1 1.1M9.5 12.6l-1.1 1.1a3.4 3.4 0 0 1-4.8-4.8l1.1-1.1"/><path d="m6.2 2.6.5 1.6M2.6 6.2l1.6.5M11.8 15.4l-.5-1.6M15.4 11.8l-1.6-.5"/>',
  reset: '<path d="M2.25 9a6.75 6.75 0 1 0 6.75-6.75c-1.89 0-3.7.75-5.06 2.06L2.25 6"/><path d="M2.25 2.25V6H6"/>',
  grip: '<path d="M6.6 4.2h.01M11.4 4.2h.01M6.6 9h.01M11.4 9h.01M6.6 13.8h.01M11.4 13.8h.01" stroke-width="2.2"/>',
  download: '<path d="M9 2.8v8.4M5.6 7.9 9 11.3l3.4-3.4M3.4 14.6h11.2"/>',
  warning: '<path d="M8.1 3.3 2.5 13a1.1 1.1 0 0 0 .9 1.7h11.2a1.1 1.1 0 0 0 .9-1.7L9.9 3.3a1.1 1.1 0 0 0-1.8 0Z"/><path d="M9 7.3v2.9"/><path d="M9 12.5h.01" stroke-width="2"/>',
  // A counter-clockwise arrow around a small picture frame: "bring back the last picture" (DESIGN.md §8, 14 Dec).
  wayBack: '<path d="M2.25 9a6.75 6.75 0 1 0 6.75-6.75c-1.89 0-3.7.75-5.06 2.06L2.25 6"/><path d="M2.25 2.25V6H6"/><rect x="6.3" y="6.6" width="5.4" height="4.8" rx="1"/>',
  sheets: '<path d="M9 2.6 2.4 6 9 9.4 15.6 6 9 2.6Z"/><path d="m2.4 9 6.6 3.4L15.6 9"/><path d="m2.4 12 6.6 3.4 6.6-3.4"/>',
};

/** Names of every icon, in the order they are drawn on the harness icon sheet. */
export const iconNames = Object.keys(PATHS);

/**
 * Returns an icon as an SVG string: 18×18 viewBox, currentColor stroke 1.6, round caps and joins, no fill.
 * @param {string} name one of iconNames.
 * @returns {string} SVG markup ('' for an unknown name).
 */
export const icon = (name) => PATHS[name]
  ? '<svg class="ico" viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + PATHS[name] + '</svg>'
  : '';

/**
 * The logo mark: three rounded sheets stepping up and to the right; the back two stroked, the front one yellow.
 * @param {number} [size=22] width and height in px.
 * @returns {string} SVG markup.
 */
export function logoMark(size = 22) {
  return '<svg class="mark" viewBox="0 0 22 22" width="' + size + '" height="' + size + '" fill="none" aria-hidden="true" focusable="false">'
    + '<rect class="mark__back" x="8.75" y="2.25" width="11" height="11" rx="2.6" stroke-width="1.5"/>'
    + '<rect class="mark__back" x="5.25" y="5.75" width="11" height="11" rx="2.6" stroke-width="1.5"/>'
    + '<rect class="mark__front" x="1.75" y="9.25" width="11" height="11" rx="2.6"/></svg>';
}

/**
 * The large mark for the empty stage: the same three sheets, 120×96, drawn as glass with an outline.
 * @returns {string} SVG markup; colours come from `.mark-big` in app.css.
 */
export function bigMark() {
  return '<svg class="mark-big" viewBox="0 0 120 96" width="120" height="96" fill="none" aria-hidden="true" focusable="false">'
    + '<rect class="mark-big__sheet" x="55" y="2" width="58" height="58" rx="11"/>'
    + '<rect class="mark-big__sheet" x="31" y="18" width="58" height="58" rx="11"/>'
    + '<rect class="mark-big__front" x="7" y="34" width="58" height="58" rx="11"/></svg>';
}
