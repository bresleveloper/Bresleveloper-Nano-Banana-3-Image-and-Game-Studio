// shell.js — mountShell(ctx): builds every panel into the containers of index.html (CONTRACT.md §7.2).
import { initTips } from './tips.js';
import { createToast } from './toast.js';
import { createDialogs } from './dialogs.js';
import { mountTopbar } from './topbar.js';
import { mountToolRail } from './toolrail.js';
import { mountViewPanel } from './viewpanel.js';
import { mountDock } from './dock.js';
import { mountLayers } from './layers.js';
import { mountInspector } from './inspector.js';
import { mountEmpty, mountBusy, mountDropVeil } from './overlays.js';

function need(id) {
  const el = document.getElementById(id);
  if (!el) throw new Error('NB3 Studio: the page has no #' + id + ' element.');
  return el;
}

/**
 * Builds the whole interface around the stage and wires it to the store and to `ctx.actions`.
 * @param {{store: object, actions: object, stage: object|null}} ctx the shared context; `stage` is null while mounting.
 * @returns {{stageMount: HTMLElement, navCanvas: HTMLCanvasElement, labelsEl: HTMLElement,
 *   dialogs: {generate: object, split: object, rebuild: object, video: object, shortcuts: object, log: object, key: object, samples: object},
 *   toast: Function, openMenu: Function}} where the stage goes, what it draws into, the dialogs (each `{ open(), close() }`),
 *   toast(), and openMenu(name) for the debug parameter `menu=` (CONTRACT section 9).
 */
export function mountShell(ctx) {
  const { store } = ctx;
  const stageEl = need('stage');
  initTips({ host: need('popRoot') });
  const toast = createToast(need('toasts'));
  const dialogs = createDialogs(ctx, { toast });

  mountTopbar({ root: need('topbar'), ctx, dialogs, toast });
  mountToolRail({ root: need('toolRail'), ctx });
  // The cube tile (#orient) lives in the View panel: the panel places it, so its canvas comes from there.
  const { navCanvas } = mountViewPanel({ root: need('viewPanel'), ctx });
  mountDock({ root: need('dock'), ctx });
  mountLayers({ root: need('layersPanel'), ctx });
  mountInspector({ root: need('inspector'), ctx });
  mountEmpty({ root: need('empty'), ctx });
  mountBusy({ root: need('busy'), ctx });
  mountDropVeil({ root: need('dropVeil'), layersPanel: need('layersPanel'), ctx });

  function paintStage() {
    stageEl.dataset.theme = store.state.view.stageTheme === 'dark' ? 'dark' : 'light';
    stageEl.classList.toggle('is-empty', !store.state.doc);
  }
  store.on('view', ({ patch }) => {
    if (patch.stageTheme !== undefined) paintStage();
  });
  store.on('doc', paintStage);
  paintStage();

  /**
   * Opens one of the menus as if its button were pressed, for debug links and checks.
   * @param {string} name 'export', 'views', 'options', 'more', 'open' (the chevron beside Open), 'log' (the spend button) or 'layer' (the selected row's menu).
   * @returns {boolean} true when the menu is open afterwards; false when there is no such menu or its button is off.
   */
  function openMenu(name) {
    let button = null;
    if (name === 'log') button = document.getElementById('spendBtn');
    else if (name === 'open') button = document.querySelector('[data-act="open-menu"]');
    else if (name === 'layer') {
      const row = document.querySelector('.lrow.is-selected') || document.querySelector('.lrow');
      button = row ? row.querySelector('.lrow__more') : null;
    } else if (['export', 'views', 'options', 'more'].includes(name)) button = document.querySelector('[data-act="' + name + '"]');
    if (!button || button.getAttribute('aria-disabled') === 'true') return false;
    if (button.getAttribute('aria-expanded') !== 'true') button.click();
    return button.getAttribute('aria-expanded') === 'true' || document.body.classList.contains('has-pop');
  }

  return { stageMount: need('stageMount'), navCanvas, labelsEl: need('labels'), dialogs, toast, openMenu };
}
