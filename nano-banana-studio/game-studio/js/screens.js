// screens.js: the screens of the Game Studio (docs/v0.2/DESIGN.md 2.2, 2.3, 2.5): the projects page, the Remove
// dialog, and one project's layout with its panes, tabs and phone tab bar. Also the icons the Image Studio's set lacks.
import { h, replace } from '../../image-studio/js/ui/dom.js';
import { icon } from '../../image-studio/js/ui/icons.js';
import { showModal } from '../../image-studio/js/ui/modal.js';
import { button } from '../../image-studio/js/ui/kit.js';
import { IDEA_LABEL, IDEAS, SAMPLE_ID, SAMPLE_NAME } from './projects.js';

export const PHONE = '(max-width: 899.98px)';

const CARD_PICTURE = new URL('../art/card-sample-01.webp', import.meta.url).href;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// drawn like the Image Studio's icons: 18 x 18, stroke 1.6, round caps and joins
const OWN = {
  back: '<path d="M11.2 3.8 6 9l5.2 5.2"/>',
  play: '<path d="M6 4.2v9.6L13.8 9z" fill="currentColor"/>',
  chat: '<path d="M3 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5.4a2 2 0 0 1-2 2H8.2L4.8 15.3v-2.9A2 2 0 0 1 3 10.4Z"/><path d="M6.4 6.6h5.2M6.4 9.2h3.2"/>',
  preview: '<rect x="2.3" y="3.3" width="13.4" height="11.4" rx="2.4"/><path d="M7.5 6.6v4.8L11.6 9z" fill="currentColor"/>',
  assets: '<rect x="2.8" y="2.8" width="5.2" height="5.2" rx="1.4"/><rect x="10" y="2.8" width="5.2" height="5.2" rx="1.4"/><rect x="2.8" y="10" width="5.2" height="5.2" rx="1.4"/><rect x="10" y="10" width="5.2" height="5.2" rx="1.4"/>',
  full: '<path d="M2.9 6.6V4.4a1.5 1.5 0 0 1 1.5-1.5h2.2M11.4 2.9h2.2a1.5 1.5 0 0 1 1.5 1.5v2.2M15.1 11.4v2.2a1.5 1.5 0 0 1-1.5 1.5h-2.2M6.6 15.1H4.4a1.5 1.5 0 0 1-1.5-1.5v-2.2"/>',
};

/** An icon by name: ours, else the Image Studio's ('' for an unknown one). */
export function gsIcon(name) {
  if (!OWN[name]) return icon(name);
  return '<svg class="ico" viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" '
    + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + OWN[name] + '</svg>';
}

const BIG_PLUS = '<svg viewBox="0 0 40 40" width="40" height="40" fill="none" stroke="currentColor" stroke-width="3" '
  + 'stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M20 8v24M8 20h24"/></svg>';

/** Fifteen empty squares, five by three: the drawing of a game that is not made yet. */
export const emptyBoard = (cls) => h('span', { class: cls, 'aria-hidden': 'true' }, Array.from({ length: 15 }, () => h('i')));

/** 'Today', 'Yesterday' or '12 Dec'; nothing without a date, or with one that no calendar has. */
function when(t, now = new Date()) {
  const d = new Date(t);
  if (!t || Number.isNaN(d.getTime())) return '';
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const ago = Math.round((day(now) - day(d)) / 86400000);
  if (ago <= 0) return 'Today';
  if (ago === 1) return 'Yesterday';
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** A card's own colour, taken from its id. */
function hue(id) {
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return String(n % 360);
}

// ------------------------------------------------------------------------------------------------ projects

function sampleCard() {
  const picture = h('img', { src: CARD_PICTURE, alt: '' });
  picture.addEventListener('error', () => { picture.hidden = true; }); // the plain green box stays
  return h('article', { class: 'pcard pcard--sample', 'data-id': SAMPLE_ID },
    h('a', { class: 'pcard__open', href: '#/p/' + SAMPLE_ID },
      h('span', { class: 'pcard__pic' }, picture),
      h('span', { class: 'pcard__body' },
        h('span', { class: 'pcard__row' }, h('span', { class: 'pcard__name' }, SAMPLE_NAME), h('span', { class: 'tag' }, 'Sample')),
        h('span', { class: 'pcard__line' }, 'Nuts for Michael: turn the tiles, open the trail.'),
        h('span', { class: 'pcard__foot' },
          h('span', { class: 'pcard__note' }, 'Free: no key, no calls.'),
          h('span', { class: 'btn btn--primary btn--lg pcard__play' }, h('span', { class: 'btn__ico', html: gsIcon('play') }), 'Play')))));
}

function newCard(onNew) {
  const open = h('button', { class: 'pcard__open', type: 'button' },
    h('span', { class: 'pcard__pic' }, emptyBoard('board'), h('span', { class: 'pcard__plus', html: BIG_PLUS })),
    h('span', { class: 'pcard__body' },
      h('span', { class: 'pcard__row' }, h('span', { class: 'pcard__name' }, 'New project')),
      h('span', { class: 'pcard__line' }, 'Start with an empty game.')));
  open.addEventListener('click', onNew);
  return h('article', { class: 'pcard pcard--new', 'data-id': 'new' }, open);
}

function ownCard(p, onRemove) {
  const remove = h('button', { class: 'btn btn--ghost pcard__remove', type: 'button', 'aria-label': `Remove ${p.name}` }, 'Remove');
  remove.addEventListener('click', () => onRemove(p));
  return h('article', { class: 'pcard pcard--own', 'data-id': p.id, style: { '--hue': hue(p.id) } },
    h('a', { class: 'pcard__open', href: '#/p/' + p.id },
      h('span', { class: 'pcard__pic' }, emptyBoard('board')),
      h('span', { class: 'pcard__body' }, h('span', { class: 'pcard__name', dir: 'auto' }, p.name))),
    h('div', { class: 'pcard__foot' }, h('span', { class: 'pcard__note' }, when(p.created)), remove));
}

/** The idea box over the grid: what is written there starts a project as its first note. Nothing is sent anywhere. */
function ideaSection(onStart) {
  const box = h('textarea', {
    id: 'ideaBox', class: 'textarea idea__box', rows: '3', dir: 'auto', 'aria-label': IDEA_LABEL, placeholder: IDEA_LABEL,
    maxlength: '10000',
  });
  const start = h('button', { id: 'ideaStart', class: 'btn btn--lg', type: 'button', disabled: true }, 'Start project');
  const wake = () => { start.disabled = !box.value.trim(); };
  box.addEventListener('input', wake);
  start.addEventListener('click', () => onStart(box.value));
  const chips = IDEAS.map((idea) => {
    const chip = h('button', { class: 'chip', type: 'button' }, idea);
    chip.addEventListener('click', () => {
      box.value = idea;
      wake();
      box.focus();
    });
    // on a phone the chips are one sliding row: the keyboard's focus brings its chip wholly into view
    chip.addEventListener('focus', () => {
      if (chip.matches(':focus-visible')) chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    return chip;
  });
  return h('section', { class: 'idea', 'aria-labelledby': 'ideaTitle' },
    h('h2', { id: 'ideaTitle', class: 'idea__title' }, 'What do you want to play?'),
    box,
    h('div', { class: 'chips' }, chips),
    start,
    h('p', { id: 'ideaNote', class: 'idea__note' }, 'Building from chat is not ready yet. Your idea is saved in this browser.'));
}

/**
 * The projects page: the idea box, then the grid. paint(projects) fills the grid only (Sample 01, New project, then
 * the own projects), so that a change in another tab leaves what is being written alone.
 * @param {{onNew: () => void, onStart: (idea: string) => void, onRemove: (project: object) => void}} on what a press does.
 */
export function projectsScreen({ onNew, onStart, onRemove }) {
  const sample = sampleCard();
  const fresh = newCard(onNew);
  const grid = h('div', { class: 'pgrid' });
  const none = h('section', { class: 'projects__none' },
    h('h2', null, 'Your projects'),
    h('p', { id: 'noneYet' }, 'None yet. Projects you start are kept in this browser.'));
  const el = h('div', { class: 'projects' },
    h('div', { class: 'projects__inner' },
      ideaSection(onStart), h('h1', { class: 'projects__title' }, 'Projects'), grid, none));
  return {
    el,
    paint(projects) {
      replace(grid, sample, fresh, projects.map((p) => ownCard(p, onRemove)));
      none.hidden = projects.length > 0;
    },
    focusNew: () => fresh.querySelector('.pcard__open').focus(),
  };
}

/** The dialog that asks before a project is removed. @returns {object} the modal. */
export function confirmRemove(onYes) {
  const modal = showModal({ title: 'Remove this project?', width: 420, className: 'gs-confirm' });
  modal.body.append(h('p', { class: 'dlg-intro' }, 'Its notes are deleted from this browser.'));
  const remove = button('Remove', { onClick: () => { modal.close(); onYes(); } });
  remove.classList.add('btn--danger');
  modal.footer.append(button('Cancel', { onClick: () => modal.close() }), remove);
  modal.focusFirst(); // Cancel: the safe one
  return modal;
}

// ------------------------------------------------------------------------------------------------ one project

/**
 * One project's layout. Wide: the chat at the left, Preview and Assets beside it. Under 900 px: one pane at a time,
 * chosen on the tab bar. start(fn) calls fn({ chat, preview, assets }) with what is visible, now and on each change.
 * @param {{isSample: boolean}} opts Sample 01 opens on Preview, a project of one's own on Chat.
 */
export function projectScreen({ isSample }) {
  const phone = window.matchMedia(PHONE);
  const chatPane = h('section', { id: 'paneChat', class: 'pane pane--chat', 'aria-label': 'Chat' });
  const previewPane = h('section', { id: 'panePreview', class: 'stage__pane', role: 'tabpanel', 'aria-labelledby': 'tabPreview' });
  const assetsPane = h('section', { id: 'paneAssets', class: 'stage__pane', role: 'tabpanel', 'aria-labelledby': 'tabAssets', hidden: true });

  const tab = (id, label, controls) => h('button', { id, class: 'seg__item', type: 'button', role: 'tab', 'aria-controls': controls }, label);
  const tabPreview = tab('tabPreview', 'Preview', 'panePreview');
  const tabAssets = tab('tabAssets', 'Assets', 'paneAssets');
  const tabs = h('div', { class: 'seg pane-tabs', role: 'tablist', 'aria-label': 'Preview or assets' }, tabPreview, tabAssets);
  const actions = h('div', { class: 'pane-actions' });
  const work = h('div', { class: 'pane pane--work' },
    h('div', { class: 'pane-bar' }, tabs, actions),
    h('div', { class: 'stage' }, previewPane, assetsPane));

  const barButton = (id, label, name, controls) => h('button', { id, class: 'gs-bar__btn', type: 'button', role: 'tab', 'aria-controls': controls },
    h('span', { class: 'gs-bar__ico', html: gsIcon(name) }), h('span', null, label));
  const barChat = barButton('barChat', 'Chat', 'chat', 'paneChat');
  const barPreview = barButton('barPreview', 'Preview', 'preview', 'panePreview');
  const barAssets = barButton('barAssets', 'Assets', 'assets', 'paneAssets');
  const bar = h('div', { class: 'gs-bar', role: 'tablist', 'aria-label': 'Panes' }, barChat, barPreview, barAssets);

  const el = h('div', { class: 'project' }, chatPane, work, bar);

  let right = 'preview';     // which of Preview and Assets the pane holds
  let chatFront = !isSample; // under 900 px: the chat covers it
  let listener = () => {};

  const select = (group, current) => {
    for (const b of group) {
      b.setAttribute('aria-selected', String(b === current));
      b.tabIndex = b === current ? 0 : -1;
    }
  };

  function apply() {
    const covered = phone.matches && chatFront;
    const shown = { chat: !phone.matches || chatFront, preview: !covered && right === 'preview', assets: !covered && right === 'assets' };
    chatPane.hidden = !shown.chat;
    work.hidden = covered;
    previewPane.hidden = right !== 'preview';
    assetsPane.hidden = right !== 'assets';
    select([tabPreview, tabAssets], right === 'preview' ? tabPreview : tabAssets);
    select([barChat, barPreview, barAssets], covered ? barChat : right === 'preview' ? barPreview : barAssets);
    listener(shown);
  }

  function show(what) {
    chatFront = what === 'chat';
    if (what !== 'chat') right = what;
    apply();
  }

  tabPreview.addEventListener('click', () => show('preview'));
  tabAssets.addEventListener('click', () => show('assets'));
  barChat.addEventListener('click', () => show('chat'));
  barPreview.addEventListener('click', () => show('preview'));
  barAssets.addEventListener('click', () => show('assets'));
  // wide, the chat is always seen: remember that it was used last, for when the window gets narrow
  chatPane.addEventListener('focusin', () => { if (!phone.matches) chatFront = true; });

  for (const group of [[tabPreview, tabAssets], [barChat, barPreview, barAssets]]) {
    group[0].parentElement.addEventListener('keydown', (e) => {
      const i = group.indexOf(e.target);
      const n = group.length;
      const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
      if (i < 0 || to === undefined) return;
      e.preventDefault();
      const next = group[(to + n) % n];
      next.click();
      next.focus();
    });
  }

  phone.addEventListener('change', apply);

  return {
    el,
    chatPane,
    previewPane,
    assetsPane,
    actions,
    phone,
    start(fn) { listener = fn; apply(); },
    destroy() { phone.removeEventListener('change', apply); listener = () => {}; },
  };
}
