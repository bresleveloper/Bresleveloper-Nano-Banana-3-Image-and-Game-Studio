// chat.js: the chat column (docs/v0.2/DESIGN.md 2.3). Nothing is connected to it: a note is kept with its project in
// this browser and nothing is sent anywhere. Notes are always put on the page as text, never as HTML.
import { h, replace, reducedMotion } from '../../image-studio/js/ui/dom.js';
import { logoMark } from '../../image-studio/js/ui/icons.js';
import * as projects from './projects.js';
import { gsIcon } from './screens.js';

const OWN_FIRST = 'Building games from chat is not ready yet. Write your idea here and it stays with this project, in this browser. Or play Sample\u00a001 to see where this is going.';
const SAMPLE_FIRST = 'Michael the squirrel wants the nuts on his tree. Turn the tiles until the trail is whole.';
const SAMPLE_SECOND = 'Nano Banana 3 painted the tiles, Michael, the tree and the forest. The game is HTML, CSS, JavaScript and Three.js.';
const ANSWER = 'Saved to this project. Nothing was sent or charged.';
const MAX_LINES = 6;

/** A message of the studio's: its mark and name, the bubble, and anything that belongs under it. */
const fromStudio = (text, ...under) => h('div', { class: 'msg-row', 'data-from': 'studio' },
  h('div', { class: 'msg-who' }, h('span', { class: 'brand__mark', html: logoMark(14) }), 'NB3 Studio'),
  h('div', { class: 'bubble' }, text),
  under);

/** A note of one's own; every one after the first says it was saved (the first is answered instead). */
const mine = (text, index) => h('div', { class: 'msg-row', 'data-from': 'me' },
  h('div', { class: 'bubble', dir: 'auto' }, text),
  index > 0 ? h('div', { class: 'msg-saved' }, h('span', { html: gsIcon('check') }), 'Saved') : null);

/**
 * @param {HTMLElement} host #paneChat.
 * @param {{id: string, isSample: boolean, onWrite: () => void}} opts onWrite runs after a note is kept.
 * @returns {{shown: () => void, focus: () => void, refresh: () => void}} the column.
 */
export function createChat(host, { id, isSample, onWrite }) {
  const log = h('div', { id: 'chatLog', class: 'chat__log', role: 'log', 'aria-label': 'Messages' });
  const box = h('textarea', {
    id: 'chatBox', class: 'textarea composer__box', rows: '3', dir: 'auto',
    'aria-label': projects.IDEA_LABEL, placeholder: projects.IDEA_LABEL,
    enterkeyhint: 'send', maxlength: '10000',
  });
  const send = h('button', { id: 'chatSend', class: 'btn composer__send', type: 'submit', disabled: true }, 'Send');
  const form = h('form', { class: 'composer' },
    box,
    h('div', { class: 'composer__foot' }, h('p', { class: 'composer__note' }, 'Nothing is sent or charged.'), send));

  host.append(h('div', { id: 'chat', class: 'chat' },
    h('header', { class: 'chat__head' }, h('h2', { class: 'panel-title' }, 'Chat'), h('span', { class: 'tag' }, 'Not built yet')),
    log,
    form));

  function ideas() {
    return [
      h('div', { class: 'chips' }, projects.IDEAS.map((idea) => {
        const chip = h('button', { class: 'chip', type: 'button' }, idea);
        chip.addEventListener('click', () => {
          box.value = idea;
          changed();
          box.focus();
        });
        return chip;
      })),
      h('a', { class: 'chat__play', href: '#/p/' + projects.SAMPLE_ID }, h('span', { html: gsIcon('play') }), 'Play Sample 01'),
    ];
  }

  const toEnd = () => { log.scrollTop = log.scrollHeight; };

  /** Draws the whole conversation from what is kept. */
  function refresh() {
    const notes = projects.get(id)?.notes ?? [];
    const rows = isSample ? [fromStudio(SAMPLE_FIRST), fromStudio(SAMPLE_SECOND)] : [fromStudio(OWN_FIRST, ideas())];
    notes.forEach((note, i) => {
      rows.push(mine(note.text, i));
      if (i === 0) rows.push(fromStudio(ANSWER));
    });
    replace(log, rows);
    if (notes.length) toEnd();
  }

  /** The box grows with its words, from three lines to six. */
  function grow() {
    box.style.height = '';
    if (!box.value || !box.scrollHeight) return;
    const style = getComputedStyle(box);
    const edges = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
    const most = parseFloat(style.lineHeight) * MAX_LINES + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + edges;
    box.style.height = Math.min(box.scrollHeight + edges, most) + 'px';
  }

  function changed() {
    send.disabled = !box.value.trim();
    grow();
  }

  function submit() {
    const note = projects.addNote(id, box.value);
    if (!note) return;
    const index = (projects.get(id)?.notes.length ?? 1) - 1;
    const rows = [mine(note.text, index)];
    if (index === 0) rows.push(fromStudio(ANSWER));
    if (!reducedMotion()) for (const row of rows) row.classList.add('is-new');
    log.append(...rows);
    box.value = '';
    changed();
    box.focus();
    toEnd();
    onWrite();
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submit();
  });
  box.addEventListener('input', changed);
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    submit();
  });

  refresh();

  return {
    /** The column became visible: a hidden one has no size to scroll or measure. */
    shown() {
      grow();
      if (log.querySelector('[data-from="me"]')) toEnd();
    },
    focus: () => box.focus(),
    refresh,
  };
}
