// viewpanel.js — the first section of the side panel: the orientation cube tile and, beside it, the deck's X, Y, Z
// angles, exact and always on screen (DESIGN.md §5 "View" and "Orientation"). The fields are bound to `view.rot`
// with source 'orient'.
import { h, onPress, setDisabled } from './dom.js';
import { icon } from './icons.js';
import { createScrub } from './scrub.js';
import { mountOrient } from './orient.js';

const rad = (d) => (d * Math.PI) / 180;

/**
 * The deck's quaternion for view angles, in the app's convention (ENGINE.md §3): three.js Euler 'XYZ' of (-x, y, -z).
 * @param {{x: number, y: number, z: number}} r angles in degrees.
 * @returns {number[]} [x, y, z, w].
 */
function quatOf(r) {
  const x = -rad(r.x) / 2;
  const y = rad(r.y) / 2;
  const z = -rad(r.z) / 2;
  const [c1, c2, c3] = [Math.cos(x), Math.cos(y), Math.cos(z)];
  const [s1, s2, s3] = [Math.sin(x), Math.sin(y), Math.sin(z)];
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ];
}

/**
 * True when two sets of view angles turn the deck to the same place (Euler angles are not unique past 90 degrees).
 * @param {{x: number, y: number, z: number}} a first angles.
 * @param {{x: number, y: number, z: number}} b second angles.
 * @returns {boolean} true when the orientations agree within about 0.06 degrees.
 */
export function sameOrientation(a, b) {
  const p = quatOf(a);
  const q = quatOf(b);
  const dot = p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3];
  return Math.abs(dot) > 1 - 1e-7;
}

/**
 * Builds the View panel: a header (`View` and the reset button), then two columns 96 px high: the cube tile `#orient`
 * (taken from the page, or made when the page has none) and the X, Y and Z fields stacked beside it. With no picture
 * open the whole block is dimmed and inert.
 * The panel keeps its own copy of the angles. While that copy is what the user typed or scrubbed, it adopts the store's
 * only when they turn the deck somewhere else, because the stage may read a typed turn past 90 degrees as other
 * numbers. Once the stage has moved the deck (a view preset, a drag, the spin), its numbers are shown as they come:
 * a preset that lands reports its own triple (Back is 0, 180, 0), and that triple is what the fields must read.
 * @param {object} args
 * @param {HTMLElement} args.root the #viewPanel element.
 * @param {{store: object, actions: object}} args.ctx the shell context.
 * @returns {{refresh: Function, navCanvas: HTMLCanvasElement}} handle, and the cube canvas the stage draws into.
 */
export function mountViewPanel({ root, ctx }) {
  const { store, actions } = ctx;
  let shown = { ...store.state.view.rot };
  let typed = false; // the numbers shown are the ones the user wrote into a field

  function write(axis, v) {
    if (shown[axis] === v) return;
    shown = { ...shown, [axis]: v };
    typed = true;
    store.setView({ rot: { ...shown } }, { source: 'orient' });
  }

  const axes = [['x', 'X', 'var(--c-x)'], ['y', 'Y', 'var(--c-y)'], ['z', 'Z', 'var(--c-z)']];
  const fields = {};
  for (const [axis, label, color] of axes) {
    fields[axis] = createScrub({
      label, unit: '°', value: shown[axis], step: 1, decimals: 0, wrap: true, color, reset: 0,
      ariaLabel: 'Turn the view around ' + label,
      onInput: (v) => write(axis, v),
      onChange: (v) => write(axis, v),
    });
  }
  const resetBtn = h('button', {
    class: 'iconbtn', type: 'button', 'data-act': 'straight', 'aria-label': 'Straight on', tip: 'Straight on (1)', html: icon('reset'),
  });
  onPress(resetBtn, () => actions.setViewPreset('front'));

  const tile = root.querySelector('#orient') || document.getElementById('orient') || h('div', { id: 'orient' });
  const { navCanvas } = mountOrient({ root: tile });
  const body = h('div', { class: 'view-body' }, tile, h('div', { class: 'view-fields' }, fields.x.el, fields.y.el, fields.z.el));
  root.replaceChildren(
    h('header', { class: 'panel-head' }, h('h2', { class: 'panel-title' }, 'View'), h('span', { class: 'tb-spacer' }), resetBtn),
    body,
  );

  /** Takes angles from the store unless they only restate what the fields already show. */
  function adopt(rot) {
    if (axes.every(([axis]) => Math.abs(rot[axis] - shown[axis]) < 0.05)) return; // the same numbers: nothing to repaint
    if (typed && sameOrientation(rot, shown)) return; // the typed numbers, read back as an equal turn: keep what was typed
    typed = false;
    shown = { x: rot.x, y: rot.y, z: rot.z };
    for (const [axis] of axes) fields[axis].set(shown[axis]);
  }

  /** No picture open: the block is dimmed (CSS), and `inert` takes the cube and the fields out of reach of mouse and keys. */
  function paintEmpty() {
    const empty = !store.state.doc;
    root.classList.toggle('is-empty', empty);
    body.inert = empty;
    setDisabled(resetBtn, empty);
  }

  store.on('view', ({ patch, source }) => {
    if (patch.rot && source !== 'orient') adopt(patch.rot);
  });
  store.on('doc', paintEmpty);
  paintEmpty();

  return { refresh: () => adopt(store.state.view.rot), navCanvas };
}
