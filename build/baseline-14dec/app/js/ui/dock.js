// dock.js — the float at the bottom of the stage: the Stretch slider, views, spin, fit, options.
import { h, onPress, setDisabled } from './dom.js';
import { icon } from './icons.js';
import { openPopover, openMenu, renderItems, isPopoverOpen, closePopover } from './menus.js';
import { createScrub } from './scrub.js';
import { createSlider } from './slider.js';
import { createSeg, createSwitch } from './widgets.js';

const ONE_LAYER = 'One layer so far. Split the picture to pull it apart.';
/** Popovers over the dock: the buttons sit 13 px inside its top edge, so 21 px leaves 8 px of air above the dock. */
const DOCK_GAP = 21;
const VIEWS = [
  { label: 'Front', preset: 'front', key: '1' },
  { label: 'Three-quarter', preset: 'threeQuarter', key: '2' },
  { label: 'Side', preset: 'right', key: '3' },
  { label: 'Top', preset: 'top', key: '4' },
  { label: 'Back', preset: 'back', key: '5' },
];

/**
 * Builds the dock and keeps it in step with `store.state.view`.
 * @param {object} args
 * @param {HTMLElement} args.root the #dock element.
 * @param {{store: object, actions: object}} args.ctx the shell context.
 * @returns {{refresh: Function}} handle.
 */
export function mountDock({ root, ctx }) {
  const { store, actions } = ctx;
  const view = () => store.state.view;

  // ---- the stretch group ----

  // One slider does both jobs (ENGINE.md section 4): 0 to 60 % pulls the deck apart in depth, 60 to 100 % lays the sheets out side by side.
  // Its tick at 60 % is the quiet mark between the two.
  const btnFlat = h('button', { class: 'stretch-end', type: 'button', 'data-act': 'flat' }, 'Flat');
  const btnAll = h('button', { class: 'stretch-end', type: 'button', 'data-act': 'all' }, 'All the way');
  const slider = createSlider({
    min: 0, max: 100, step: 1, value: view().stretch * 100, variant: 'stretch', ticks: 11, mark: 60, ariaLabel: 'Stretch',
    valueText: (v) => Math.round(v) + '%',
    onInput: (v) => {
      store.setView({ stretch: v / 100 }, { source: 'dock' });
      percent.set(v);
    },
  });
  const percent = createScrub({
    value: view().stretch * 100, min: 0, max: 100, step: 1, decimals: 0, whole: true, unit: '%', ariaLabel: 'Stretch in percent',
    onInput: (v) => {
      store.setView({ stretch: v / 100 }, { source: 'dock' });
      slider.set(v);
    },
  });
  percent.el.classList.add('scrub--pct');
  onPress(btnFlat, () => actions.animateStretch(0));
  onPress(btnAll, () => actions.animateStretch(1));
  const stretchGroup = h('div', { class: 'dock__stretch' }, btnFlat, slider.el, btnAll, percent.el);

  // ---- views, spin, fit, options ----

  const btnViews = h('button', {
    class: 'btn btn--ghost btn--views', type: 'button', 'data-act': 'views', 'aria-haspopup': 'menu', 'aria-expanded': 'false',
  }, 'Views', h('span', { class: 'btn__chev', html: icon('chevronDown'), 'aria-hidden': 'true' }));
  const btnSpin = h('button', {
    class: 'iconbtn', type: 'button', 'data-act': 'spin', 'aria-label': 'Spin', 'aria-pressed': 'false', tip: 'Spin (T)', html: icon('spin'),
  });
  const btnFit = h('button', {
    class: 'iconbtn', type: 'button', 'data-act': 'fit', 'aria-label': 'Fit to the stage', tip: 'Fit to the stage (F)', html: icon('frame'),
  });
  const btnOptions = h('button', {
    class: 'iconbtn', type: 'button', 'data-act': 'options', 'aria-label': 'View options', 'aria-haspopup': 'dialog',
    'aria-expanded': 'false', tip: 'View options', html: icon('options'),
  });
  const btnMore = h('button', {
    class: 'btn btn--ghost btn--more', type: 'button', 'data-act': 'more', 'aria-haspopup': 'dialog', 'aria-expanded': 'false',
  }, 'More', h('span', { class: 'btn__chev', html: icon('chevronDown'), 'aria-hidden': 'true' }));
  const tools = h('div', { class: 'dock__tools' }, btnViews, btnSpin, btnFit, btnOptions);

  root.replaceChildren(stretchGroup, h('span', { class: 'dock__vr', 'aria-hidden': 'true' }), tools, btnMore);
  root.setAttribute('role', 'toolbar');
  root.setAttribute('aria-label', 'View controls');

  const viewItems = () => VIEWS.map((v) => ({ label: v.label, shortcut: v.key, onSelect: () => actions.setViewPreset(v.preset) }));

  onPress(btnViews, () => {
    if (isPopoverOpen(btnViews)) closePopover('toggle');
    else openMenu({ anchor: btnViews, placement: 'top-start', offset: DOCK_GAP, items: viewItems(), label: 'Views' });
  });
  onPress(btnSpin, () => actions.toggleSpin());
  onPress(btnFit, () => actions.frame());

  /** The options block: Lens, Stage, Sheets, Names. Returns the element and a function that stops its store listener. */
  function buildOptions() {
    const lens = createSlider({
      min: 8, max: 80, step: 1, value: view().fov, variant: 'quiet', ariaLabel: 'Lens',
      valueText: (v) => 'Lens ' + Math.round(v) + ' degrees',
      onInput: (v) => store.setView({ fov: v }, { source: 'dock' }),
    });
    const stage = createSeg({
      items: [{ value: 'light', label: 'Light table' }, { value: 'dark', label: 'Darkroom' }],
      value: view().stageTheme, ariaLabel: 'Stage', className: 'seg--opt',
      onChange: (v) => store.setView({ stageTheme: v }, { source: 'dock' }),
    });
    const sheets = createSwitch({
      checked: view().showSheets, ariaLabel: 'Sheets', onChange: (on) => store.setView({ showSheets: on }, { source: 'dock' }),
    });
    const names = createSwitch({
      checked: view().showLabels, ariaLabel: 'Names', onChange: (on) => store.setView({ showLabels: on }, { source: 'dock' }),
    });
    const row = (label, control) => h('div', { class: 'opts__row' }, h('span', { class: 'opts__label' }, label), control);
    const el = h('div', { class: 'opts' },
      h('div', { class: 'opts__lens' },
        h('div', { class: 'opts__row' }, h('span', { class: 'opts__label' }, 'Lens')),
        lens.el,
        h('div', { class: 'opts__ends' }, h('span', null, 'Flat'), h('span', null, 'Wide'))),
      row('Stage', stage.el),
      row('Sheets', sheets.el),
      row('Names', names.el));
    const off = store.on('view', ({ patch, source }) => {
      if (source === 'dock') return;
      if (patch.fov !== undefined) lens.set(patch.fov);
      if (patch.stageTheme !== undefined) stage.set(patch.stageTheme);
      if (patch.showSheets !== undefined) sheets.set(patch.showSheets);
      if (patch.showLabels !== undefined) names.set(patch.showLabels);
    });
    return { el, destroy: off };
  }

  onPress(btnOptions, () => {
    if (isPopoverOpen(btnOptions)) {
      closePopover('toggle');
      return;
    }
    const block = buildOptions();
    openPopover({
      anchor: btnOptions, placement: 'top-end', offset: DOCK_GAP, className: 'pop--options', label: 'View options',
      content: block.el, onClose: block.destroy,
    });
  });

  onPress(btnMore, () => {
    if (isPopoverOpen(btnMore)) {
      closePopover('toggle');
      return;
    }
    const block = buildOptions();
    openPopover({
      anchor: btnMore, placement: 'top-end', offset: DOCK_GAP, className: 'pop--more', label: 'More', arrows: true,
      onClose: block.destroy,
      content: (close) => [
        ...renderItems([{ heading: 'Views' }, ...viewItems()], close, { plain: true }),
        h('div', { class: 'menu__sep', role: 'separator' }),
        ...renderItems([
          { label: 'Spin', shortcut: 'T', checked: view().spin, onSelect: () => actions.toggleSpin() },
          { label: 'Fit to the stage', shortcut: 'F', onSelect: () => actions.frame() },
        ], close, { plain: true }),
        h('div', { class: 'menu__sep', role: 'separator' }),
        block.el,
      ],
    });
  });

  // ---- state ----

  function showStretch(stretch) {
    slider.set(stretch * 100);
    percent.set(stretch * 100);
  }

  function refreshGroup() {
    const visible = store.layers().filter((l) => l.visible).length;
    const off = visible < 2;
    stretchGroup.classList.toggle('is-off', off);
    if (off) stretchGroup.dataset.tip = ONE_LAYER;
    else delete stretchGroup.dataset.tip;
    slider.setDisabled(off);
    percent.setDisabled(off);
    setDisabled(btnFlat, off);
    setDisabled(btnAll, off);
  }

  function refreshView() {
    const v = view();
    showStretch(v.stretch);
    btnSpin.classList.toggle('is-on', v.spin);
    btnSpin.setAttribute('aria-pressed', String(v.spin));
  }

  store.on('view', ({ patch, source }) => {
    if (patch.stretch !== undefined && source !== 'dock') showStretch(patch.stretch);
    if (patch.spin !== undefined) {
      btnSpin.classList.toggle('is-on', patch.spin);
      btnSpin.setAttribute('aria-pressed', String(patch.spin));
    }
  });
  for (const ev of ['doc', 'layers']) store.on(ev, refreshGroup);
  refreshView();
  refreshGroup();
  return { refresh: () => { refreshView(); refreshGroup(); } };
}
