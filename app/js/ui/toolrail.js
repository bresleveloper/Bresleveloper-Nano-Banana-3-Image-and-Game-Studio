// toolrail.js — Orbit, Move, Rotate, Scale on the left of the stage (DESIGN.md §5 "Tool rail").
import { h } from './dom.js';
import { icon } from './icons.js';

const TOOLS = [
  { id: 'orbit', icon: 'orbit', tip: 'Turn the view (O)', label: 'Turn the view' },
  { id: 'move', icon: 'move', tip: 'Move a layer (M). Drag a part or an arrow to move it. Drag empty space to turn the picture.', label: 'Move a layer' },
  { id: 'rotate', icon: 'rotate', tip: 'Rotate a layer (R)', label: 'Rotate a layer' },
  { id: 'scale', icon: 'scale', tip: 'Scale a layer (S)', label: 'Scale a layer' },
];

/**
 * Builds the tool rail and keeps the active tool in step with `store.state.tool`.
 * @param {object} args
 * @param {HTMLElement} args.root the #toolRail element.
 * @param {{store: object}} args.ctx the shell context.
 * @returns {{refresh: Function}} handle.
 */
export function mountToolRail({ root, ctx }) {
  const { store } = ctx;
  root.setAttribute('role', 'toolbar');
  root.setAttribute('aria-label', 'Tools');
  root.setAttribute('aria-orientation', 'vertical');
  const buttons = new Map();
  for (const t of TOOLS) {
    const b = h('button', {
      class: 'iconbtn iconbtn--rail', type: 'button', 'data-tool': t.id, 'aria-label': t.label, 'aria-pressed': 'false',
      tip: t.tip, tipSide: 'right', html: icon(t.icon),
    });
    b.addEventListener('click', () => store.setTool(t.id));
    buttons.set(t.id, b);
    root.append(b);
  }
  root.addEventListener('keydown', (e) => {
    const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    e.stopPropagation();
    const ids = TOOLS.map((t) => t.id);
    const next = ids[(ids.indexOf(store.state.tool) + dir + ids.length) % ids.length];
    store.setTool(next);
    buttons.get(next).focus();
  });

  function refresh() {
    for (const [id, b] of buttons) {
      const on = id === store.state.tool;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }
  }
  store.on('tool', refresh);
  refresh();
  return { refresh };
}
