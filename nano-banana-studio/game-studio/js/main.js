// main.js: the Game Studio (docs/v0.2/DESIGN.md section 2; hooks of PLAN.md 3.4 and 3.5). The top bar, the routes
// #/ and #/p/<id>, and the wiring of the screens. Nothing here sends a note anywhere or makes a paid call.
import { h, replace } from '../../image-studio/js/ui/dom.js';
import { initTips, hideTip } from '../../image-studio/js/ui/tips.js';
import { createToast } from '../../image-studio/js/ui/toast.js';
import { logoMark } from '../../image-studio/js/ui/icons.js';
import { getKey, KEY_STORE } from '../../image-studio/js/nb3/key.js';
import * as projects from './projects.js';
import { confirmRemove, gsIcon, projectScreen, projectsScreen } from './screens.js';
import { createChat } from './chat.js';
import { createPreview } from './preview.js';
import { createAssets } from './assets.js';
import { createKeyDialog } from './key.js';

const NOT_KEPT = 'This browser does not keep data. The project lasts until you close the page.';

const main = document.getElementById('gsMain');
const toast = createToast(document.getElementById('toasts'));
const keys = createKeyDialog({ toast, onChange: paintKey });
initTips();

// ------------------------------------------------------------------------------------------------ top bar

const home = h('a', { id: 'gsHome', class: 'gs-home', href: '../', 'aria-label': 'NB3 Studio, back to the start', tip: 'Back to the start' },
  h('span', { class: 'gs-home__chev', html: gsIcon('back') }),
  h('span', { class: 'brand__mark', html: logoMark(22) }),
  h('span', { class: 'brand__name' }, 'NB3 Studio'));
const title = h('a', { id: 'gsTitle', class: 'gs-title', href: '#/' }, 'Game Studio');
const back = h('a', { id: 'gsBack', class: 'btn btn--ghost gs-back', href: '#/', 'aria-label': 'Projects' },
  h('span', { class: 'gs-back__chev', html: gsIcon('back') }),
  h('span', { class: 'gs-back__label' }, 'Projects'));
const nameSlot = h('div', { class: 'gs-nameslot' });
const extra = h('div', { class: 'gs-extra' }); // Full screen under 900 px
const keyLabel = h('span', { class: 'gs-key__label' });
const keyButton = h('button', { id: 'keyBtn', class: 'btn gs-key', type: 'button', 'aria-haspopup': 'dialog' },
  h('span', { class: 'gs-key__ico btn__ico', html: gsIcon('key') }),
  h('span', { class: 'gs-key__dot' }),
  keyLabel);
keyButton.addEventListener('click', () => {
  hideTip();
  keys.open();
});

document.getElementById('gsTop').append(
  home, h('span', { class: 'tb-vr' }), title, h('span', { class: 'tb-vr gs-vr2' }), back, nameSlot,
  h('div', { class: 'tb-spacer' }), extra, keyButton);

/** The button is changed in place, never rebuilt: the key dialog gives the focus back to it. */
function paintKey() {
  const saved = Boolean(getKey());
  keyButton.dataset.state = saved ? 'saved' : 'none';
  keyButton.classList.toggle('btn--primary', !saved);
  keyLabel.textContent = saved ? 'Key saved' : 'Key';
  keyButton.setAttribute('aria-label', keyLabel.textContent);
}

// ------------------------------------------------------------------------------------------------ storage

let toldNotKept = false;

/** Once per page load, at the first new project or note that the browser does not keep. */
function tellIfNotKept() {
  if (toldNotKept || projects.kept()) return;
  toldNotKept = true;
  toast(NOT_KEPT, { kind: 'error' });
}

// ------------------------------------------------------------------------------------------------ screens

let view = null;          // { route, refresh(), destroy() }
let focusChatFor = null;  // the id of a project just made: its chat box takes the focus

function setTitle(name) {
  document.title = `${name} - Game Studio`;
}

/** Makes a project and opens it. The idea written over the grid, when there is one, is its first note. */
function newProject(text = '') {
  const project = projects.create();
  projects.addNote(project.id, text); // a blank one is not kept
  focusChatFor = project.id;
  tellIfNotKept();
  location.hash = '#/p/' + project.id;
}

function openProjects() {
  let dialog = null;
  const screen = projectsScreen({
    onNew: () => newProject(), // not newProject itself: the card's click event would become the first note
    onStart: newProject,
    onRemove(project) {
      dialog = confirmRemove(() => {
        projects.remove(project.id);
        screen.paint(projects.list());
        screen.focusNew(); // the card that had the focus is gone
      });
    },
  });
  replace(main, screen.el);
  screen.paint(projects.list());
  setTitle('Projects');
  return {
    refresh: () => screen.paint(projects.list()),
    destroy: () => dialog?.close(),
  };
}

/** The project's name in the top bar: Sample 01's is shown, an own one is edited in place. */
function nameField(id, isSample) {
  if (isSample) {
    replace(nameSlot, h('span', { id: 'gsName', class: 'gs-name gs-name--fixed' }, projects.SAMPLE_NAME));
    setTitle(projects.SAMPLE_NAME);
    return { commit() {}, show() {} };
  }
  const input = h('input', {
    id: 'gsName', type: 'text', size: '1', maxlength: String(projects.NAME_MAX), 'aria-label': 'Project name',
    dir: 'auto', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done',
  });
  const wrap = h('span', { class: 'gs-name' }, input);
  let saved = '';
  const show = (name) => {
    saved = name;
    input.value = name;
    wrap.dataset.value = name;
    setTitle(name);
  };
  const commit = () => {
    if (input.value === saved) return;
    const name = projects.rename(id, input.value);
    if (name === null) location.replace('#/'); // removed meanwhile
    else show(name);
  };
  input.addEventListener('input', () => { wrap.dataset.value = input.value; });
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    if (e.key === 'Enter') input.blur();
    else if (e.key === 'Escape') {
      show(saved);
      input.blur();
    }
  });
  replace(nameSlot, wrap);
  show(projects.get(id).name);
  return { commit, show: () => { if (document.activeElement !== input) show(projects.get(id)?.name ?? saved); } };
}

function openProject(id) {
  const isSample = id === projects.SAMPLE_ID;
  const screen = projectScreen({ isSample });
  replace(main, screen.el);
  const name = nameField(id, isSample);
  const chat = createChat(screen.chatPane, { id, isSample, onWrite: tellIfNotKept });
  let preview = null;
  let assets = null;
  let chatSeen = false;
  screen.start((shown) => {
    // the game's frame is made on the first showing of Preview and stays until the project is left
    if (shown.preview && !preview) preview = createPreview(screen.previewPane, { isSample, actions: screen.actions, top: extra, phone: screen.phone });
    preview?.show(shown.preview);
    if (shown.assets && !assets) assets = createAssets(screen.assetsPane, { isSample });
    if (shown.chat && !chatSeen) chat.shown();
    chatSeen = shown.chat;
  });
  if (focusChatFor === id) chat.focus();
  focusChatFor = null;
  return {
    refresh() {
      if (!isSample && !projects.get(id)) {
        location.replace('#/');
        return;
      }
      name.show();
      chat.refresh();
    },
    destroy() {
      name.commit();
      screen.destroy();
      preview?.destroy();
      assets?.destroy();
      replace(nameSlot);
    },
  };
}

// ------------------------------------------------------------------------------------------------ routes

/** @returns {string|null} 'projects', a project's id, or null for an address that leads nowhere. */
function routeOf(hash) {
  if (hash === '' || hash === '#' || hash === '#/') return 'projects';
  const id = /^#\/p\/([^/]+)$/.exec(hash)?.[1];
  if (!id) return null;
  return id === projects.SAMPLE_ID || projects.get(id) ? id : null;
}

function route() {
  const to = routeOf(location.hash);
  if (to === null) {
    location.replace('#/'); // replaced, so that Back does not come here again
    return;
  }
  if (view?.route === to) return;
  hideTip();
  keys.close();
  view?.destroy();
  const screen = to === 'projects' ? 'projects' : 'project';
  document.body.dataset.screen = screen;
  view = { route: to, ...(to === 'projects' ? openProjects() : openProject(to)) };
  document.body.dataset.ready = '1';
}

window.addEventListener('hashchange', route);
window.addEventListener('storage', (e) => {
  if (e.key === KEY_STORE || e.key === null) paintKey(); // another tab, or the Image Studio
  if (e.key === projects.STORE || e.key === null) view?.refresh();
});
window.addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  paintKey();
  view?.refresh();
});

paintKey();
route();
