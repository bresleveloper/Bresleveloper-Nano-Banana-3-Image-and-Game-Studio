// orient.js — the orientation cube: the canvas the stage draws the axis cube into, on a tile in the View panel
// (DESIGN.md §5 "Orientation"). The tile is #orient; viewpanel.js places it and the X, Y, Z fields beside it.
import { h } from './dom.js';

/**
 * Fills the #orient tile with the cube canvas: canvas #navCanvas, 84 x 84, inside a 96 x 96 tile (6 px padding).
 * @param {object} args
 * @param {HTMLElement} args.root the #orient element.
 * @returns {{navCanvas: HTMLCanvasElement}} the canvas the stage draws into.
 */
export function mountOrient({ root }) {
  const navCanvas = h('canvas', { id: 'navCanvas', width: 84, height: 84, 'aria-label': 'Orientation cube' });
  root.replaceChildren(h('div', { class: 'orient__cube', tip: 'Drag to turn. Click an axis to look down it.' }, navCanvas));
  return { navCanvas };
}
