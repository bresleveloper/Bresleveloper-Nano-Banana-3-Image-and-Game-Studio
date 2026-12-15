// topbar.js — logo, document name, the five actions, undo/redo, spend, help (DESIGN.md §5 "Top bar").
import { h, onPress, setDisabled, money, sentence } from './dom.js';
import { icon, logoMark } from './icons.js';
import { openMenu, isPopoverOpen, closePopover } from './menus.js';
import { isIdentity } from '../model.js';

const NO_KEY = 'Add your OpenRouter key first: the Key button in the top bar.';
const NO_FFMPEG = 'ffmpeg was not found on this PC, so video is off.';
const NO_VIDEO_WEB = 'Video needs the studio running on your computer (node server.js).'; // no-server mode: a web page cannot record video

/**
 * Builds the top bar into its container and keeps it in step with the store.
 * @param {object} args
 * @param {HTMLElement} args.root the #topbar element.
 * @param {{store: object, actions: object}} args.ctx the shell context.
 * @param {{log: {open: Function}}} args.dialogs the dialogs (the spend button opens the call log).
 * @param {Function} args.toast the toast function.
 * @returns {{refresh: Function}} handle.
 */
export function mountTopbar({ root, ctx, dialogs, toast }) {
  const { store, actions } = ctx;

  const docName = h('button', { class: 'docname', type: 'button', 'data-act': 'rename' });
  const nameInput = h('input', {
    class: 'docname__input', type: 'text', 'aria-label': 'Picture name', spellcheck: 'false', autocomplete: 'off', dir: 'auto',
  });
  const btnBack = h('button', {
    class: 'iconbtn iconbtn--back', type: 'button', 'data-act': 'bring-back', 'aria-label': 'Bring back the last picture',
    tip: 'Bring back the last picture', html: icon('bringBack'),
  });
  btnBack.hidden = true;
  const btnOpen = h('button', { class: 'btn btn--ghost', type: 'button', 'data-act': 'open' }, 'Open');
  const btnOpenMenu = h('button', {
    class: 'btn btn--ghost btn--chev', type: 'button', 'data-act': 'open-menu', 'aria-haspopup': 'menu', 'aria-expanded': 'false',
    'aria-label': 'Open a file or a sample', tip: 'Open a file or a sample', html: icon('chevronDown'),
  });
  const btnGenerate = h('button', { class: 'btn', type: 'button', 'data-act': 'generate' }, 'Generate');
  const btnSplit = h('button', { class: 'btn', type: 'button', 'data-act': 'split' }, 'Split into layers');
  const btnRebuild = h('button', { class: 'btn', type: 'button', 'data-act': 'rebuild' }, 'Rebuild');
  const btnExport = h('button', {
    class: 'btn', type: 'button', 'data-act': 'export', 'aria-haspopup': 'menu', 'aria-expanded': 'false',
  }, 'Export', h('span', { class: 'btn__chev', html: icon('chevronDown'), 'aria-hidden': 'true' }));
  const btnUndo = h('button', {
    class: 'iconbtn', type: 'button', 'data-act': 'undo', 'aria-label': 'Undo', tip: 'Undo (Ctrl+Z)', html: icon('undo'),
  });
  const btnRedo = h('button', {
    class: 'iconbtn', type: 'button', 'data-act': 'redo', 'aria-label': 'Redo', tip: 'Redo (Ctrl+Shift+Z)', html: icon('redo'),
  });
  const btnKey = h('button', {
    class: 'btn', type: 'button', 'data-act': 'key', 'aria-haspopup': 'dialog', 'aria-label': 'OpenRouter key', tip: 'OpenRouter key',
  }, h('span', { class: 'btn__ico', html: icon('key'), 'aria-hidden': 'true' }), 'Key');
  const btnSpend = h('button', {
    class: 'btn btn--ghost btn--spend', type: 'button', id: 'spendBtn', 'data-act': 'spend', 'aria-haspopup': 'dialog',
    'aria-expanded': 'false', 'aria-label': 'Spent on Nano Banana 3 this session. Click for the calls.',
    tip: 'Spent on Nano Banana 3 this session. Click for the calls.',
  }, '$0.00');
  const btnHelp = h('button', {
    class: 'iconbtn', type: 'button', 'data-act': 'help', 'aria-label': 'Shortcuts', tip: 'Shortcuts (?)', html: icon('help'),
  });

  const nameDivider = h('span', { class: 'tb-vr', 'aria-hidden': 'true' });
  root.replaceChildren(
    h('div', { class: 'brand' }, h('span', { class: 'brand__mark', html: logoMark(22) }), h('span', { class: 'brand__name' }, 'NB3 Studio')),
    nameDivider,
    h('div', { class: 'docname-wrap' }, docName, btnBack),
    h('span', { class: 'tb-spacer' }),
    h('div', { class: 'tb-group' }, h('div', { class: 'split-btn' }, btnOpen, btnOpenMenu), btnGenerate, btnSplit, btnRebuild, btnExport),
    h('span', { class: 'tb-vr', 'aria-hidden': 'true' }),
    h('div', { class: 'tb-group tb-group--tight' }, btnUndo, btnRedo),
    h('span', { class: 'tb-vr', 'aria-hidden': 'true' }),
    h('div', { class: 'tb-group tb-group--tight' }, btnKey, btnSpend, btnHelp),
  );

  // ---- document name: click to rename ----

  function showName() {
    const doc = store.state.doc;
    const text = doc ? doc.name : '';
    if (docName.textContent !== text) docName.textContent = text;
    docName.hidden = !doc;
    nameDivider.hidden = !doc;
    docName.setAttribute('aria-label', doc ? 'Rename ' + doc.name : '');
  }

  let renaming = false;
  function startRename() {
    const doc = store.state.doc;
    if (!doc || renaming) return;
    renaming = true;
    nameInput.value = doc.name;
    docName.replaceWith(nameInput);
    nameInput.focus();
    nameInput.select();
  }
  async function endRename(commit) {
    if (!renaming) return;
    renaming = false;
    const text = nameInput.value.trim();
    nameInput.replaceWith(docName);
    if (commit && text && store.state.doc && text !== store.state.doc.name) {
      try {
        await actions.renameDoc(text);
      } catch (err) {
        toast(sentence(err), { kind: 'error' });
      }
    }
    showName();
  }
  onPress(docName, startRename);
  nameInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      endRename(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      endRename(false);
    }
  });
  nameInput.addEventListener('blur', () => endRename(true));

  // ---- actions ----

  onPress(btnOpen, () => actions.openFilePicker());
  onPress(btnOpenMenu, () => {
    if (isPopoverOpen(btnOpenMenu)) {
      closePopover('toggle');
      return;
    }
    openMenu({
      anchor: btnOpenMenu,
      placement: 'bottom-start',
      label: 'Open',
      items: [
        { label: 'Open a file…', shortcut: 'Ctrl+O', onSelect: () => actions.openFilePicker() },
        { label: 'Samples…', disabled: Boolean(store.state.busy), onSelect: () => actions.showSamples() },
      ],
    });
  });
  onPress(btnBack, () => actions.bringBack());
  onPress(btnKey, () => actions.showKey());
  onPress(btnGenerate, () => actions.showGenerate());
  onPress(btnSplit, () => actions.showSplit());
  onPress(btnRebuild, () => actions.showRebuild());
  onPress(btnUndo, () => actions.undo());
  onPress(btnRedo, () => actions.redo());
  onPress(btnHelp, () => actions.showShortcuts());
  onPress(btnSpend, () => {
    if (isPopoverOpen(btnSpend)) closePopover('toggle');
    else dialogs.log.open();
  });
  onPress(btnExport, () => {
    if (isPopoverOpen(btnExport)) {
      closePopover('toggle');
      return;
    }
    const ffmpeg = store.state.caps.ffmpeg;
    openMenu({
      anchor: btnExport,
      placement: 'bottom-end',
      label: 'Export',
      items: [
        { label: 'View as PNG', shortcut: 'Ctrl+E', onSelect: () => actions.exportView({ scale: 2, transparent: false }) },
        { label: 'View as PNG, no background', onSelect: () => actions.exportView({ scale: 2, transparent: true }) },
        { label: 'Flat picture as PNG', onSelect: () => actions.exportFlat() },
        { separator: true },
        { label: 'Layered SVG', onSelect: () => actions.exportSvg() },
        { label: 'Project file', shortcut: 'Ctrl+S', onSelect: () => actions.exportProject() },
        { separator: true },
        { label: 'Video of a move…', disabled: !ffmpeg, tip: ffmpeg ? undefined : (store.state.caps.direct ? NO_VIDEO_WEB : NO_FFMPEG), onSelect: () => actions.showVideo() },
      ],
    });
  });

  // ---- state ----

  function setTip(el, text) {
    if (text) el.dataset.tip = text;
    else delete el.dataset.tip;
  }

  function primaryKind() {
    const layers = store.layers();
    if (layers.length === 1) return 'split';
    if (layers.length >= 2 && layers.some((l) => !l.visible || !isIdentity(l.t))) return 'rebuild';
    return null;
  }

  function refresh() {
    const { doc, busy, caps, spend } = store.state;
    const hasDoc = Boolean(doc);
    const noKey = !caps.openrouter;
    const lock = Boolean(busy);
    const primary = primaryKind();
    setDisabled(btnGenerate, lock || noKey);
    setDisabled(btnSplit, lock || noKey || !hasDoc);
    setDisabled(btnRebuild, lock || noKey || !hasDoc);
    setDisabled(btnExport, !hasDoc);
    for (const b of [btnGenerate, btnSplit, btnRebuild]) setTip(b, noKey ? NO_KEY : null);
    btnKey.classList.toggle('btn--primary', noKey);
    // While no key is usable the Key button is the one primary button: the next step is to add the key.
    btnSplit.classList.toggle('btn--primary', !noKey && primary === 'split');
    btnRebuild.classList.toggle('btn--primary', !noKey && primary === 'rebuild');
    setDisabled(btnUndo, !store.canUndo());
    setDisabled(btnRedo, !store.canRedo());
    const cost = money(spend);
    if (btnSpend.textContent !== cost) btnSpend.textContent = cost;
    const hasBack = typeof caps.previous === 'string' && caps.previous.length > 0;
    btnBack.hidden = !hasBack;
    if (hasBack) { // the tip names the picture it brings back; the name changes after each press
      const back = 'Bring back "' + caps.previous + '"';
      btnBack.dataset.tip = back;
      btnBack.setAttribute('aria-label', back);
    }
    showName();
  }

  for (const ev of ['doc', 'layers', 'layer', 'busy', 'caps', 'history', 'spend']) store.on(ev, refresh);
  refresh();
  return { refresh };
}
