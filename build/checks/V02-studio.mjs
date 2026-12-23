// V02-studio.mjs: the Game Studio's screens, its key, chat, projects and assets (docs/v0.2/ACCEPTANCE.md, groups GS,
// KEY, CHAT, PRJ, AST; DESIGN.md section 2; hooks of PLAN.md 3.4 and 3.5).
//
//   node build/checks/V02-studio.mjs              GS 6, 8 and 9 run the real Sample 01 in the frame; the other points use
//                                                 the small stand-in, to stay fast (about one game load is 10 s here)
//   node build/checks/V02-studio.mjs --stub-game  a small stand-in answers samples/sample-01/index.html (no game needed)
//
// Take the team's browser lock first. Real mouse, keys and touch. openrouter.ai is caught in the browser: the key check
// is answered here and nothing is sent out. GS 7 always uses a stand-in (a game cannot be told to stay silent).
// Expected words are typed here from DESIGN.md, never read from the product. Exit code: FAIL 1, NOT RUN 2, else 0.
import {
  has, read, sleep, suite, serveSite, openPage, tap, tapAt, rectOf, rectInFrame,
} from './v02-lib.mjs';

const STUB = process.argv.includes('--stub-game');
const GS = 'nano-banana-studio/game-studio/';
const S1 = GS + 'samples/sample-01/';
const GAME_WAIT = STUB ? 10000 : 90000; // until the game in the frame reports
// the card is taken when the game is finished (PLAN decision 8): until then its 404 is left out, and GS 12 is NOT RUN
const CARD_MISSING = !has(GS + 'art/card-sample-01.webp');
const cardError = (e) => CARD_MISSING && /card-sample-01\.webp/.test(e);
const KEY1 = 'sk-or-v1-' + 'check'.repeat(6) + '1234'; // made up; they only exist in this browser profile
const KEY2 = 'sk-or-v1-' + 'other'.repeat(6) + '5678';
const mask = (k) => k.slice(0, 9) + '…' + k.slice(-4);

const W = { // DESIGN.md 2.1 to 2.5
  ownFirst: 'Building games from chat is not ready yet. Write your idea here and it stays with this project, in this browser. Or play Sample 01 to see where this is going.',
  chips: ['A frog crosses a pond on lily pads', 'Find the owl hidden in the forest', 'Sort apples and pears into baskets'],
  sampleFirst: 'Michael the squirrel wants the nuts on his tree. Turn the tiles until the trail is whole.',
  sampleSecond: 'Nano Banana 3 painted the tiles, Michael, the tree and the forest. The game is HTML, CSS, JavaScript and Three.js.',
  describe: 'Describe your game idea...',
  saved: 'Saved to this project. Nothing was sent or charged.',
  noGameLine: 'Building from chat is not ready yet. Sample 01 shows a finished game.',
  none: 'None yet. Projects you start are kept in this browser.',
  blocked: 'This browser does not keep data. The project lasts until you close the page.',
  keyLine1: 'The Game Studio makes no paid calls yet. The Image Studio uses this same key.',
  keyLine2: 'Tip: give the key a spending limit on openrouter.ai.',
  groups: ['Michael', 'Things', 'Forest', 'Tiles'],
  idea: 'What do you want to play?',
  ideaStart: 'Start project',
  ideaNote: 'Building from chat is not ready yet. Your idea is saved in this browser.',
};

const s = suite('V02-studio' + (STUB ? ' --stub-game' : ''), {
  ids: {
    'GS 1': 'routes work by link, reload, Back and Forward; an unknown id goes to #/; browser titles',
    'GS 2': 'top bar: NB3 Studio to the chooser, Game Studio to the projects, Projects and the name in a project, Key at the right',
    'GS 3': 'project page, wide: chat column 320 to 420 px at the left, the rest Preview and Assets',
    'GS 4': 'own project: No game yet, its line, and Play Sample 01, which opens the sample',
    'GS 5': 'no control pretends: nothing builds, spends or sends; Not built yet, Nothing is sent or charged.',
    'GS 6': 'Sample 01 runs in the frame; the loading words leave when the game reports ready',
    'GS 7': 'failed, or 20 s of silence, gives The game could not start. and Try again, which works',
    'GS 8': 'Assets and back does not reload the game: same level and turns, paused meanwhile, sound included',
    'GS 9': 'Start again reloads the frame; Full screen only where the browser allows it',
    'GS 10': 'under 900 px: one pane, tab bar, own opens on Chat, the sample on Preview, targets 44 px, no sideways scroll',
    'GS 11': 'keyboard: everything reachable, tabs by arrows, focus ring, the dialog holds the focus and gives it back',
    'GS 12': 'no console error on any screen; no request outside the site',
    'KEY 1': 'no key: the Key button is yellow; nothing asks for a key by itself',
    'KEY 2': "the Image Studio's dialog opens, with the two added lines",
    'KEY 3': 'save, reload: Key saved with a green dot; the two studios share the key',
    'KEY 4': 'Forget removes it in both; a saved key is shown only shortened',
    'KEY 5': 'Check the key makes one free GET to /api/v1/key and shows its answer or error as a sentence',
    'KEY 6': 'opening, saving, chatting and playing make no call to openrouter.ai',
    'KEY 7': 'the key is never in the address, a project, a message to the game or the console',
    'CHAT 1': 'first messages, idea chips and labels word for word; a chip fills the box and does not send',
    'CHAT 2': 'Enter sends, Shift+Enter breaks a line, Send sleeps while empty; first note answered, later ones Saved',
    'CHAT 3': 'notes stay with their project after a reload, the sample too, and show as plain text',
    'CHAT 4': 'a Hebrew note runs right to left',
    'PRJ 1': 'first visit: Sample 01, then New project, and the None yet line',
    'PRJ 2': 'New project opens at once as Untitled game, focus in the chat box; then Untitled game 2',
    'PRJ 3': 'renaming saves on Enter and on leaving, at most 60 characters; empty becomes Untitled game',
    'PRJ 4': 'Remove asks first; Cancel keeps; Remove deletes only that project; Sample 01 has none',
    'PRJ 5': 'storage blocked or broken: the page works, and says so when blocked',
    'PRJ 6': 'the idea box: its words; Start asleep while empty; a chip fills only; Start makes a project with the idea as its first note; New project has none; the sample card two columns wide, one on a phone; on a phone the chips in one sliding row and Play whole',
    'AST 1': 'own project: No assets yet and its line',
    'AST 2': "Sample 01: every item of the manifest once, in its group, and every picture loads; a Forest card is two Tiles cards wide",
    'AST 3': 'a click opens name, size, Painted by Nano Banana 3 and the prompt; code-made say Drawn in code',
  },
});

// ------------------------------------------------------------------------------------------------ page helpers

const norm = (t) => String(t ?? '').replace(/…/g, '...').replace(/\s+/g, ' ').trim();
const Q = (v) => JSON.stringify(v);
const VIS = `(sel) => { const e = typeof sel === 'string' ? document.querySelector(sel) : sel; if (!e) return false;
  const boxed = (x) => { const r = x.getBoundingClientRect(); return (r.width > 0 || r.height > 0) || (getComputedStyle(x).display === 'contents' && [...x.children].some(boxed)); };
  if (!boxed(e)) return false;
  for (let p = e; p && p.nodeType === 1; p = p.parentElement) { const c = getComputedStyle(p); if (c.display === 'none' || c.visibility === 'hidden' || c.opacity === '0') return false; }
  return true; }`;
const vis = (b, sel) => b.eval(`(${VIS})(${Q(sel)})`);
const text = async (b, sel) => norm(await b.eval(`(document.querySelector(${Q(sel)})?.innerText ?? '')`));
const until = async (b, expr, ms = 5000) => { try { await b.waitFor(expr, ms); return true; } catch { return false; } };
const untilVis = (b, sel, ms) => until(b, `(${VIS})(${Q(sel)})`, ms);
const untilGone = (b, sel, ms) => until(b, `!(${VIS})(${Q(sel)})`, ms);
const hash = (b) => b.eval('location.hash');
const screen = (b) => b.eval('document.body.dataset.screen ?? ""');
const title = (b) => b.eval('document.title');
const untilTitle = async (b, want) => { await until(b, `document.title === ${Q(want)}`, 2500); return title(b); };

async function open(b, site, h = '') {
  await b.visit(site.at(GS) + h, { timeout: 30000 });
  await b.waitFor('document.body.dataset.ready === "1"', 10000);
}
/** Marks the first visible button, link or tab under root whose words match re, and clicks it. */
async function clickText(b, root, re) {
  const found = await b.eval(`(() => {
    document.querySelectorAll('[data-v02]').forEach((x) => x.removeAttribute('data-v02'));
    const scope = document.querySelector(${Q(root)});
    const e = scope && [...scope.querySelectorAll('button, a, [role=button], [role=tab]')].find((x) => (${VIS})(x) &&
      new RegExp(${Q(re)}, 'i').test((x.innerText.trim() || x.getAttribute('aria-label') || '').replace(/\\s+/g, ' ')));
    if (!e) return false; e.setAttribute('data-v02', '1'); return true; })()`);
  if (!found) throw new Error(`no visible control /${re}/ under ${root}`);
  await tap(b, '[data-v02="1"]');
}
const card = (id) => `.pcard[data-id="${id}"]`;
const openerOf = (b, id) => b.eval(`document.querySelector(${Q(card(id) + ' .pcard__open')}) ? ${Q(card(id) + ' .pcard__open')} : ${Q(card(id))}`);

async function newProject(b) {
  await tap(b, await openerOf(b, 'new'));
  await b.waitFor('document.body.dataset.screen === "project" && /^#\\/p\\/p[a-z0-9]{8}$/.test(location.hash)', 5000);
  return (await hash(b)).slice(4);
}
async function openSample(b) {
  await tap(b, await openerOf(b, 'sample-01'));
  await b.waitFor('location.hash === "#/p/sample-01" && document.body.dataset.screen === "project"', 5000);
}
/** A fresh own project, from the projects page. */
async function fresh(b, site) { await open(b, site); return newProject(b); }

const BOX = `(document.querySelector('#chatBox')?.matches('textarea') ? document.querySelector('#chatBox') : document.querySelector('#chatBox textarea'))`;
const boxValue = (b) => b.eval(`${BOX}?.value ?? null`);
const rows = (b, from) => b.eval(`[...document.querySelectorAll('#chatLog .msg-row[data-from="${from}"]')].map((r) => r.innerText.replace(/\\s+/g, ' ').trim())`);
const sendOff = (b) => b.eval(`(() => { const e = document.querySelector('#chatSend'); return e.disabled || e.getAttribute('aria-disabled') === 'true'; })()`);
async function note(b, words) {
  await tap(b, '#chatBox');
  await b.type(words);
  await b.key('Enter');
  await sleep(250);
}
const clearBox = async (b) => { await b.eval(`${BOX}.focus(); ${BOX}.select()`); await b.key('Backspace'); };

const DIALOG = `[...document.querySelectorAll('#modalRoot [role="dialog"], #modalRoot dialog[open]')].some((d) => d.getClientRects().length > 0)`;
const dialogOpen = (b) => b.eval(DIALOG);
const untilDialog = async (b, on = true) => {
  const ok = await until(b, on ? DIALOG : `!(${DIALOG})`, 5000);
  if (on && ok) await sleep(300);
  return ok;
};
const KEYFIELD = '#modalRoot input[aria-label="Paste a key"], #modalRoot input[type=password]';
async function openKey(b, button = '#keyBtn') {
  await tap(b, button);
  if (!(await untilDialog(b))) throw new Error('the key dialog did not open');
  await sleep(300);
}
async function typeKey(b, k) {
  await b.eval(`document.querySelector(${Q(KEYFIELD)}).focus()`);
  await b.type(k);
}
const closeDialog = async (b) => { if (await dialogOpen(b)) { await b.key('Escape'); await untilDialog(b, false); } };
const storedKey = (b) => b.eval('localStorage.getItem("nb3.openrouterKey")');
const projectsData = (b) => b.eval('(() => { try { return JSON.parse(localStorage.getItem("nb3.game.projects")); } catch { return null; } })()');
const storedName = async (b, id) => (await projectsData(b))?.items?.find((x) => x.id === id)?.name ?? null;

const FRAME = 'document.getElementById("gameFrame")?.contentWindow';
const stubState = (b) => b.eval(`(() => { const s = ${FRAME}?.__stub; return s ? JSON.parse(JSON.stringify(s)) : null; })()`);
const gameState = (b) => b.eval(`(() => { const g = ${FRAME}?.__game; return g ? g.state() : null; })()`);
async function tapInFrame(b, selector) {
  const r = await rectInFrame(b, '#gameFrame', selector);
  if (!r || !r.w) throw new Error('nothing to tap in the game at ' + selector);
  await tapAt(b, r.cx, r.cy);
}

// ------------------------------------------------------------------------------------------------ the stand-in game

const standIn = { mode: 'ready', delay: 300 };
const standInPage = () => `<!doctype html><meta charset="utf-8"><title>stand-in game</title><link rel="icon" href="data:,">
<body style="margin:0;background:#24361B;color:#fff"><button id="turn" style="margin:40px;width:140px;height:60px">turn</button>
<script>
window.__stub = { boot: Math.random().toString(36).slice(2), messages: [], turns: 0, paused: false };
addEventListener('message', (e) => {
  window.__stub.messages.push({ data: JSON.stringify(e.data), origin: e.origin, fromParent: e.source === window.parent });
  if (e.source === window.parent && e.origin === location.origin && e.data && e.data.type === 'nb3-studio') window.__stub.paused = e.data.do === 'pause';
});
document.getElementById('turn').onclick = () => { window.__stub.turns++; };
const say = (state, more) => window.parent.postMessage({ type: 'nb3-game', state, ...more }, location.origin);
if (${Q(standIn.mode)} === 'ready') setTimeout(() => say('ready'), ${standIn.delay});
if (${Q(standIn.mode)} === 'failed') setTimeout(() => say('failed', { why: 'webgl' }), ${standIn.delay});
</script>`;
const useStandIn = (site) => site.override(S1 + 'index.html', () => ({ body: standInPage() }));
let standInOff = null; // takes away the stand-in that answers for the whole run

const bootMark = (b) => b.eval(`(() => { const w = ${FRAME}; if (!w) return null; return (w.__v02boot ||= Math.random().toString(36).slice(2)); })()`);

// ------------------------------------------------------------------------------------------------ run

const seenErrors = [];
const seenOutside = [];
const ownCalls = []; // openrouter calls made by the Game Studio outside "Check the key"
const excluded = new Set(); // the calls of "Check the key" and of the Image Studio visits
const messagesToGame = [];
const addresses = [];
const logLines = [];
const requestUrls = [];
const keepFrom = (b) => {
  seenErrors.push(...b.siteErrors().filter((e) => !cardError(e)));
  seenOutside.push(...b.outside().filter((u) => !/^https:\/\/openrouter\.ai\//.test(u))); // KEY 5 and KEY 6 judge those
  logLines.push(...b.logs, ...b.errors);
  requestUrls.push(...b.requests.map((r) => r.url));
};

/** One point: a throw inside fails that point and the run goes on. */
async function point(id, fn) {
  try { await fn(); } catch (e) { s.ok(id, 'its steps ran', false, String((e && e.message) || e).slice(0, 300)); }
}

async function projects(b, site) {
  await point('PRJ 1', async () => {
    await open(b, site);
    await b.eval('localStorage.clear()');
    await open(b, site);
    const ids = await b.eval('[...document.querySelectorAll(".pcard")].map((c) => c.dataset.id)');
    s.ok('PRJ 1', 'two cards: Sample 01, then New project', Q(ids) === Q(['sample-01', 'new']), ids);
    const sample = await text(b, card('sample-01'));
    for (const w of ['Sample 01', 'Sample', 'Nuts for Michael: turn the tiles, open the trail.', 'Free: no key, no calls.', 'Play']) {
      s.ok('PRJ 1', `the sample card says "${w}"`, sample.includes(w), sample);
    }
    const make = await text(b, card('new'));
    s.ok('PRJ 1', 'the new card says New project, Start with an empty game.', make.includes('New project') && make.includes('Start with an empty game.'), make);
    const page = norm(await b.eval('document.body.innerText'));
    s.ok('PRJ 1', `Your projects and "${W.none}"`, page.includes('Your projects') && (await vis(b, '#noneYet')) && (await text(b, '#noneYet')).includes(W.none), await text(b, '#noneYet'));
    s.ok('PRJ 1', 'the browser title is "Projects - Game Studio"', (await untilTitle(b, 'Projects - Game Studio')) === 'Projects - Game Studio', await title(b));
  });

  let first;
  let second;
  await point('PRJ 2', async () => {
    await open(b, site);
    first = await newProject(b);
    const name = () => b.eval(`(() => { const n = document.querySelector('#gsName'); if (!n) return null; const i = n.matches('input, textarea') ? n : n.querySelector('input, textarea'); return i ? i.value : n.innerText.trim(); })()`);
    const focused = () => b.eval(`document.activeElement === ${BOX}`);
    s.ok('PRJ 2', 'it opens at once as "Untitled game"', (await name()) === 'Untitled game', await name());
    await sleep(300);
    s.ok('PRJ 2', 'the focus is in the chat box', await focused(), await b.eval('document.activeElement?.outerHTML.slice(0, 80)'));
    await tap(b, '#gsBack');
    await b.waitFor('document.body.dataset.screen === "projects"', 5000);
    second = await newProject(b);
    s.ok('PRJ 2', 'the next one is "Untitled game 2"', (await name()) === 'Untitled game 2' && second !== first, await name());
    await tap(b, '#gsBack');
    await b.waitFor('document.body.dataset.screen === "projects"', 5000);
    const own = await b.eval(`[...document.querySelectorAll('.pcard')].filter((c) => !['sample-01', 'new'].includes(c.dataset.id)).map((c) => ({ id: c.dataset.id, text: c.innerText.replace(/\\s+/g, ' ') }))`);
    s.ok('PRJ 2', 'both are listed, the newest first, with "Today" and a Remove button', own.length === 2 && own[0].id === second && own[1].id === first && own.every((c) => c.text.includes('Today')), own);
    s.ok('PRJ 2', 'the None yet line is gone', !(await vis(b, '#noneYet')), await text(b, '#noneYet'));
  });

  await point('PRJ 3', async () => {
    await open(b, site, '#/p/' + second);
    const shown = () => b.eval(`(() => { const n = document.querySelector('#gsName'); const i = n.matches('input, textarea') ? n : n.querySelector('input, textarea'); return i ? i.value : n.innerText.trim(); })()`);
    const edit = async () => {
      await tap(b, '#gsName');
      await sleep(200);
      await b.eval(`(() => { const n = document.querySelector('#gsName'); const i = n.matches('input, textarea') ? n : n.querySelector('input, textarea') || (document.activeElement.isContentEditable ? document.activeElement : n);
        i.focus(); if (i.select) i.select(); else getSelection().selectAllChildren(i); })()`);
    };
    await edit();
    await b.type('Frog pond');
    await b.key('Enter');
    await sleep(300);
    s.ok('PRJ 3', 'Enter saves the new name', (await storedName(b, second)) === 'Frog pond' && (await shown()) === 'Frog pond', { stored: await storedName(b, second), shown: await shown() });
    s.ok('PRJ 3', 'the browser title follows: "Frog pond - Game Studio"', (await untilTitle(b, 'Frog pond - Game Studio')) === 'Frog pond - Game Studio', await title(b));
    await edit();
    await b.type('Owl hunt');
    await tap(b, '#chatLog');
    await sleep(300);
    s.ok('PRJ 3', 'leaving the field saves too', (await storedName(b, second)) === 'Owl hunt', await storedName(b, second));
    await edit();
    await b.type('abcdefghij'.repeat(8));
    await b.key('Enter');
    await sleep(300);
    s.ok('PRJ 3', 'at most 60 characters are kept', (await storedName(b, second)) === 'abcdefghij'.repeat(6), await storedName(b, second));
    await edit();
    await b.key('Backspace');
    await b.key('Enter');
    await sleep(300);
    s.ok('PRJ 3', 'an empty name becomes "Untitled game"', (await storedName(b, second)) === 'Untitled game' && (await shown()) === 'Untitled game', { stored: await storedName(b, second), shown: await shown() });
    await open(b, site, '#/p/' + second);
    s.ok('PRJ 3', 'the name is still there after a reload', (await shown()) === 'Untitled game', await shown());
  });

  await point('PRJ 4', async () => {
    await open(b, site);
    s.ok('PRJ 4', 'Sample 01 has no Remove button', await b.eval(`!document.querySelector(${Q(card('sample-01') + ' .pcard__remove')})`), 'there is one');
    const remove = card(second) + ' .pcard__remove';
    await tap(b, remove);
    s.ok('PRJ 4', 'Remove asks first', await untilDialog(b), 'no dialog');
    const ask = await text(b, '#modalRoot');
    s.ok('PRJ 4', 'with the title, the text, Cancel and Remove', ['Remove this project?', 'Its notes are deleted from this browser.', 'Cancel', 'Remove'].every((w) => ask.includes(w)), ask);
    await clickText(b, '#modalRoot', '^Cancel$');
    await untilDialog(b, false);
    s.ok('PRJ 4', 'Cancel keeps it', await vis(b, card(second)) && Boolean(await storedName(b, second)), await storedName(b, second));
    await tap(b, remove);
    await untilDialog(b);
    await clickText(b, '#modalRoot', '^Remove$');
    await untilDialog(b, false);
    await sleep(300);
    s.ok('PRJ 4', 'Remove deletes it', !(await vis(b, card(second))) && (await storedName(b, second)) === null, { card: await vis(b, card(second)) });
    s.ok('PRJ 4', 'and only it', await vis(b, card(first)) && await vis(b, card('sample-01')) && await vis(b, card('new')) && Boolean(await storedName(b, first)), await projectsData(b));
  });

  await point('PRJ 6', async () => {
    await open(b, site);
    await b.eval('localStorage.clear()');
    await open(b, site);
    const value = () => b.eval('document.querySelector("#ideaBox")?.value ?? null');
    const asleep = () => b.eval(`(() => { const e = document.querySelector('#ideaStart'); return e.disabled || e.getAttribute('aria-disabled') === 'true'; })()`);
    const own = async () => ((await projectsData(b))?.items ?? []).filter((x) => x.id !== 'sample-01');

    const heads = await b.eval(`[...document.querySelectorAll('h1, h2')].map((h) => h.innerText.trim())`);
    s.ok('PRJ 6', `"${W.idea}" above the Projects heading`, heads.indexOf(W.idea) >= 0 && heads.indexOf('Projects') > heads.indexOf(W.idea), heads);
    const field = await b.eval(`(() => { const t = document.querySelector('#ideaBox'); if (!t) return null;
      return { tag: t.tagName, placeholder: t.placeholder, label: t.getAttribute('aria-label') || [...(t.labels || [])].map((l) => l.textContent).join(' '), dir: t.getAttribute('dir') }; })()`);
    s.ok('PRJ 6', `the box: a textarea, placeholder and label "${W.describe}", dir="auto"`, field?.tag === 'TEXTAREA' && norm(field.placeholder) === W.describe && norm(field.label) === W.describe && field.dir === 'auto', field);
    const chips = await b.eval(`[...document.querySelectorAll('.chip')].map((c) => c.innerText.trim())`);
    s.ok('PRJ 6', 'the three idea chips in order', Q(chips) === Q(W.chips), chips);
    s.ok('PRJ 6', `the button ${W.ideaStart}`, (await text(b, '#ideaStart')) === W.ideaStart, await text(b, '#ideaStart'));
    s.ok('PRJ 6', `the line "${W.ideaNote}"`, (await vis(b, '#ideaNote')) && (await text(b, '#ideaNote')) === W.ideaNote, await text(b, '#ideaNote'));

    s.ok('PRJ 6', 'Start project sleeps while the box is empty', await asleep(), 'awake');
    await tap(b, '#ideaBox');
    await b.type('   ');
    s.ok('PRJ 6', 'and with only spaces in it', (await asleep()) && (await value()) === '   ', { asleep: await asleep(), value: await value() });

    await b.eval(`[...document.querySelectorAll('.chip')][1].setAttribute('data-v02', '6')`);
    await tap(b, '.chip[data-v02="6"]');
    await sleep(500);
    s.ok('PRJ 6', 'a chip fills the box and wakes the button', (await value()) === W.chips[1] && !(await asleep()), { value: await value(), asleep: await asleep() });
    s.ok('PRJ 6', 'and does not start: still the projects, no project made', (await screen(b)) === 'projects' && !(await own()).length && /^(#\/?)?$/.test(await hash(b)), { screen: await screen(b), hash: await hash(b), made: (await own()).length });

    const idea = 'A hedgehog looks for its winter home';
    await b.eval('(() => { const t = document.querySelector("#ideaBox"); t.focus(); t.select(); })()');
    await b.type(idea);
    await tap(b, '#ideaStart');
    const opened = await until(b, 'document.body.dataset.screen === "project" && /^#\\/p\\/p[a-z0-9]{8}$/.test(location.hash)', 5000);
    s.ok('PRJ 6', 'Start project opens a new project', opened, { screen: await screen(b), hash: await hash(b) });
    const made = await own();
    s.ok('PRJ 6', 'it is "Untitled game"', made.length === 1 && made[0].name === 'Untitled game' && (await untilTitle(b, 'Untitled game - Game Studio')) === 'Untitled game - Game Studio', { made: made.map((x) => x.name), title: await title(b) });
    s.ok('PRJ 6', 'the idea is its first note, in the chat and in storage', (await rows(b, 'me'))[0]?.includes(idea) && made[0]?.notes?.[0]?.text === idea && made[0].notes.length === 1, { rows: await rows(b, 'me'), notes: made[0]?.notes });
    await until(b, `[...document.querySelectorAll('#chatLog .msg-row[data-from="studio"]')].some((r) => r.innerText.replace(/\\s+/g, ' ').includes(${Q(W.saved)}))`, 3000);
    s.ok('PRJ 6', `and it is answered: "${W.saved}"`, (await rows(b, 'studio')).filter((r) => norm(r).includes(W.saved)).length === 1, await rows(b, 'studio'));

    await open(b, site);
    const plain = await newProject(b);
    await sleep(500);
    const item = (await projectsData(b))?.items?.find((x) => x.id === plain);
    s.ok('PRJ 6', 'New project has no note', !(await rows(b, 'me')).length && Boolean(item) && !(item.notes ?? []).length, { rows: await rows(b, 'me'), notes: item?.notes });

    await open(b, site);
    const widths = () => b.eval(`(() => { const w = (id) => document.querySelector('.pcard[data-id="' + id + '"]').getBoundingClientRect().width; return { sample: w('sample-01'), new: w('new') }; })()`);
    const wide = await widths();
    s.ok('PRJ 6', "at 1440 the sample's card is two columns wide (gap 20 included)", Math.abs(wide.sample - (2 * wide.new + 20)) <= 2, wide);
    try {
      await b.resize(390, 844);
      await sleep(500);
      const narrow = await widths();
      s.ok('PRJ 6', 'at 390 it is one column wide, as New project is', Math.abs(narrow.sample - narrow.new) <= 2 && narrow.sample <= 390, narrow);
      await open(b, site);
      const first = await b.eval(`(() => {
        const box = (e) => e.getBoundingClientRect(), row = document.querySelector('.idea .chips'), chips = [...row.querySelectorAll('.chip')];
        const play = box(document.querySelector('.pcard[data-id="sample-01"] .pcard__play'));
        const at = chips.map((c) => { const r = box(c); return { x: r.left, right: r.right, y: r.top, h: r.height }; });
        const out = { scrolled: document.querySelector('.projects').scrollTop, play: [play.top, play.bottom], high: innerHeight, wide: innerWidth, at, overflow: getComputedStyle(row).overflowX,
          page: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth, document.querySelector('.projects').scrollWidth) };
        row.scrollLeft = 9999;
        const last = box(chips.at(-1));
        return { ...out, end: [last.left, last.right] };
      })()`);
      s.ok('PRJ 6', "at 390x844 the sample's Play is whole on the first screen", first.scrolled === 0 && first.play[0] >= 0 && first.play[1] <= first.high, { play: first.play, high: first.high });
      s.ok('PRJ 6', 'at 390 the chips stand in one row, 44 px high or more, the first one whole', first.at.length === 3 && first.at.every((c) => Math.abs(c.y - first.at[0].y) <= 1 && c.h >= 43.5) && first.at[0].x >= 0 && first.at[0].right <= first.wide, first.at);
      s.ok('PRJ 6', 'a chip is cut by the edge with 40 px or more showing, so more is seen to follow', first.at.some((c) => c.x <= first.wide - 40 && c.right > first.wide + 8), first.at);
      s.ok('PRJ 6', 'the row slides to its last chip, and the page does not slide sideways', first.overflow === 'auto' && first.end[0] >= 0 && first.end[1] <= first.wide && first.page <= first.wide, { end: first.end, page: first.page, overflow: first.overflow });
      await b.eval('document.querySelector("#ideaBox").focus()');
      const focused = [];
      for (let k = 0; k < 3; k++) {
        await b.key('Tab');
        await sleep(200);
        focused.push(await b.eval(`(() => { const e = document.activeElement, r = e.getBoundingClientRect(); return { chip: e.matches('.idea .chip'), text: e.innerText.trim(), x: r.left, right: r.right, wide: innerWidth }; })()`));
      }
      s.ok('PRJ 6', 'at 390 each chip that Tab reaches stands wholly in view, clear of the fade', Q(focused.map((f) => f.text)) === Q(W.chips) && focused.every((f) => f.chip && f.x >= 15 && f.right <= f.wide - 15), focused);
    } finally {
      await b.resize(1440, 900);
    }
  });
}

async function chat(b, site) {
  await point('CHAT 1', async () => {
    await fresh(b, site);
    const col = await text(b, '#chat');
    s.ok('CHAT 1', 'the column is headed Chat and tagged Not built yet', /\bChat\b/.test(col) && col.includes('Not built yet'), col.slice(0, 120));
    const studio = await rows(b, 'studio');
    s.ok('CHAT 1', 'the first message of an own project', norm(studio[0]).includes(W.ownFirst), studio[0]);
    const chips = await b.eval(`[...document.querySelectorAll('.chip')].map((c) => c.innerText.trim())`);
    s.ok('CHAT 1', 'three idea chips in order', Q(chips) === Q(W.chips), chips);
    s.ok('CHAT 1', 'a link button Play Sample 01', await b.eval(`[...document.querySelectorAll('#chat button, #chat a')].some((x) => x.innerText.trim() === 'Play Sample 01')`), col);
    const field = await b.eval(`(() => { const t = ${BOX}; if (!t) return null; return { placeholder: t.placeholder, label: t.getAttribute('aria-label') || [...(t.labels || [])].map((l) => l.textContent).join(' '), dir: t.getAttribute('dir'), rows: t.rows }; })()`);
    s.ok('CHAT 1', `the box: placeholder and label "${W.describe}"`, norm(field?.placeholder) === W.describe && norm(field?.label) === W.describe, field);
    s.ok('CHAT 1', 'the button Send and the line Nothing is sent or charged.', (await text(b, '#chatSend')) === 'Send' && col.includes('Nothing is sent or charged.'), await text(b, '#chatSend'));
    const before = (await rows(b, 'me')).length;
    await b.eval(`[...document.querySelectorAll('.chip')][1].setAttribute('data-v02', '2')`);
    await tap(b, '.chip[data-v02="2"]');
    await sleep(300);
    s.ok('CHAT 1', 'a chip fills the box', (await boxValue(b)) === W.chips[1], await boxValue(b));
    s.ok('CHAT 1', 'and does not send', (await rows(b, 'me')).length === before, await rows(b, 'me'));
    await open(b, site, '#/p/sample-01');
    const sample = (await rows(b, 'studio')).map(norm).join(' | ');
    const i = sample.indexOf(W.sampleFirst);
    const j = sample.indexOf(W.sampleSecond);
    s.ok('CHAT 1', "Sample 01's two messages, in order", i >= 0 && j > i, sample);
  });

  await point('CHAT 2', async () => {
    await fresh(b, site);
    s.ok('CHAT 2', 'Send sleeps while the box is empty', await sendOff(b), 'awake');
    await tap(b, '#chatBox');
    await b.type('first idea');
    await b.key('Enter', { shift: true });
    await b.type('second line');
    await sleep(200);
    s.ok('CHAT 2', 'Shift+Enter breaks a line and sends nothing', (await boxValue(b)) === 'first idea\nsecond line' && !(await rows(b, 'me')).length, await boxValue(b));
    s.ok('CHAT 2', 'Send is awake with words in the box', !(await sendOff(b)), 'asleep');
    await b.key('Enter');
    await sleep(500);
    const me = await rows(b, 'me');
    s.ok('CHAT 2', 'Enter sends the note, the box empties', me.length === 1 && me[0].includes('first idea') && me[0].includes('second line') && (await boxValue(b)) === '' && (await sendOff(b)), { me, box: await boxValue(b) });
    const answered = async () => (await rows(b, 'studio')).filter((r) => norm(r).includes(W.saved)).length;
    await until(b, `[...document.querySelectorAll('#chatLog .msg-row[data-from="studio"]')].some((r) => r.innerText.replace(/\\s+/g, ' ').includes(${Q(W.saved)}))`, 3000);
    s.ok('CHAT 2', `the first note is answered: "${W.saved}"`, (await answered()) === 1, await rows(b, 'studio'));
    await tap(b, '#chatBox');
    await b.type('third');
    await tap(b, '#chatSend');
    await sleep(500);
    const small = await b.eval(`(() => { const r = [...document.querySelectorAll('#chatLog .msg-row[data-from="me"]')].pop(); if (!r) return null;
      const own = r.innerText.replace(/\\s+/g, ' ').trim(); const next = (r.nextElementSibling?.innerText || '').trim(); return { own, next }; })()`);
    s.ok('CHAT 2', 'the Send button sends too', (await rows(b, 'me')).length === 2, await rows(b, 'me'));
    s.ok('CHAT 2', 'a later note gets a small Saved, no new answer', Boolean(small) && (/\bSaved\b/.test(small.own) || small.next === 'Saved') && (await answered()) === 1, small);
  });

  await point('CHAT 3', async () => {
    const id = await fresh(b, site);
    const raw = '<b>bold</b> <img src=x onerror="window.__pwned=1">';
    await note(b, raw);
    const plain = () => b.eval(`(() => { const r = [...document.querySelectorAll('#chatLog .msg-row[data-from="me"]')];
      return { text: r.map((x) => x.innerText).join('\\n'), tags: r.some((x) => x.querySelector('b, img, script')), pwned: window.__pwned !== undefined }; })()`);
    const now = await plain();
    s.ok('CHAT 3', 'a note with tags shows as typed', now.text.includes(raw) && !now.tags && !now.pwned, now);
    await open(b, site, '#/p/' + id);
    const after = await plain();
    s.ok('CHAT 3', 'it is still there after a reload, still plain', after.text.includes(raw) && !after.tags && !after.pwned, after);
    await open(b, site, '#/p/sample-01');
    await note(b, 'a note on the sample');
    await open(b, site, '#/p/sample-01');
    s.ok('CHAT 3', "Sample 01's notes are kept too", (await rows(b, 'me')).some((r) => r.includes('a note on the sample')), await rows(b, 'me'));
    s.ok('CHAT 3', 'and stay with it', !(await rows(b, 'me')).some((r) => r.includes('bold')), await rows(b, 'me'));
    const data = await projectsData(b);
    const item = data?.items?.find((x) => x.id === 'sample-01');
    s.ok('CHAT 3', 'kept in nb3.game.projects {v: 1, items} (PLAN 3.4)', data?.v === 1 && item?.notes?.some((n) => n.text === 'a note on the sample' && Number.isFinite(n.t)), data);
    await open(b, site);
    s.ok('CHAT 3', 'the sample is not listed as a project', (await b.eval('document.querySelectorAll(\'.pcard[data-id="sample-01"]\').length')) === 1, await b.eval('[...document.querySelectorAll(".pcard")].map((c) => c.dataset.id)'));
  });

  await point('CHAT 4', async () => {
    await fresh(b, site);
    const hebrew = 'משחק על צפרדע!'; // the closing mark lands at the left only in a right-to-left paragraph
    await tap(b, '#chatBox');
    await b.type(hebrew);
    s.ok('CHAT 4', 'the box takes its direction from the words (dir="auto")', await b.eval(`${BOX}.getAttribute('dir') === 'auto' && getComputedStyle(${BOX}).direction === 'rtl'`), await b.eval(`[${BOX}.getAttribute('dir'), getComputedStyle(${BOX}).direction]`));
    await b.key('Enter');
    await sleep(400);
    const way = await b.eval(`(() => {
      const row = [...document.querySelectorAll('#chatLog .msg-row[data-from="me"]')].pop(); if (!row) return null;
      const walk = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
      for (let t = walk.nextNode(); t; t = walk.nextNode()) {
        const i = t.data.indexOf(${Q(hebrew)}); if (i < 0) continue;
        const at = (k) => { const r = document.createRange(); r.setStart(t, k); r.setEnd(t, k + 1); const q = r.getBoundingClientRect(); return { x: q.x, y: q.y }; };
        return { first: at(i), last: at(i + ${hebrew.length} - 2), mark: at(i + ${hebrew.length} - 1) };
      }
      return null; })()`);
    s.ok('CHAT 4', 'the sent note runs right to left, its closing mark at the left end', Boolean(way) && way.first.x > way.last.x && way.mark.x < way.last.x && Math.abs(way.first.y - way.mark.y) < 4, way);
  });
}

async function screens(b, site) {
  await point('GS 1', async () => {
    await open(b, site);
    await b.eval('localStorage.clear()');
    await open(b, site);
    s.ok('GS 1','#/ shows the projects, titled "Projects - Game Studio"', (await screen(b)) === 'projects' && (await untilTitle(b, 'Projects - Game Studio')) === 'Projects - Game Studio', { screen: await screen(b), title: await title(b) });
    await openSample(b);
    s.ok('GS 1', 'a click opens #/p/sample-01, titled "Sample 01 - Game Studio"', (await untilTitle(b, 'Sample 01 - Game Studio')) === 'Sample 01 - Game Studio', await title(b));
    await b.reload({ waitFor: 'document.body.dataset.ready === "1"' });
    s.ok('GS 1', 'a reload stays on the sample', (await screen(b)) === 'project' && (await hash(b)) === '#/p/sample-01', { screen: await screen(b), hash: await hash(b) });
    await b.eval('history.back()');
    s.ok('GS 1', 'Back goes to the projects', await until(b, 'document.body.dataset.screen === "projects"', 5000), { hash: await hash(b), screen: await screen(b) });
    await b.eval('history.forward()');
    s.ok('GS 1', 'Forward comes back to the sample', await until(b, 'document.body.dataset.screen === "project" && location.hash === "#/p/sample-01"', 5000), { hash: await hash(b), screen: await screen(b) });
    await open(b, site);
    const id = await newProject(b);
    s.ok('GS 1', 'an own project is titled "<name> - Game Studio"', (await untilTitle(b, 'Untitled game - Game Studio')) === 'Untitled game - Game Studio', await title(b));
    await open(b, site, '#/p/' + id);
    s.ok('GS 1', 'a link to an own project opens it', (await screen(b)) === 'project' && (await hash(b)) === '#/p/' + id, await hash(b));
    await open(b, site, '#/p/sample-01');
    s.ok('GS 1', 'a link to the sample opens it', (await screen(b)) === 'project', await screen(b));
    await open(b, site, '#/p/p00000000');
    s.ok('GS 1', 'an unknown id goes to #/', await until(b, 'location.hash === "#/" && document.body.dataset.screen === "projects"', 4000), { hash: await hash(b), screen: await screen(b) });
  });

  await point('GS 2', async () => {
    await open(b, site);
    const bar = () => b.eval(`(() => { const get = (id) => { const e = document.getElementById(id); if (!e || !(${VIS})(e)) return null; const r = e.getBoundingClientRect();
      const field = e.matches('input, textarea') ? e : e.querySelector('input, textarea');
      return { text: (field ? field.value : e.innerText).replace(/\\s+/g, ' ').trim(), x: r.x, right: r.right, y: r.y, h: r.height, path: e.getAttribute('href') === null ? null : new URL(e.getAttribute('href'), location.href).pathname }; };
      return { home: get('gsHome'), title: get('gsTitle'), back: get('gsBack'), name: get('gsName'), key: get('keyBtn') }; })()`);
    const p = await bar();
    s.ok('GS 2', 'NB3 Studio is a link to the chooser', p.home?.text.includes('NB3 Studio') && /\/repo\/nano-banana-studio\/(index\.html)?$/.test(p.home?.path || ''), p.home);
    s.ok('GS 2', 'Game Studio comes after it', p.title?.text === 'Game Studio' && p.title.x > p.home?.x, p.title);
    s.ok('GS 2', 'Key is at the right', Boolean(p.key) && p.key.right > 1440 - 60 && /^Key\b/.test(p.key.text), p.key);
    s.ok('GS 2', 'no Projects button or name on the projects page', !p.back && !p.name, { back: p.back, name: p.name });
    await openSample(b);
    const q = await bar();
    s.ok('GS 2', 'in a project: a Projects button and the name', q.back?.text.includes('Projects') && (q.name?.text.includes('Sample 01') ?? false), { back: q.back, name: q.name });
    s.ok('GS 2', 'Key is still at the right', Boolean(q.key) && q.key.right > 1440 - 60, q.key);
    await tap(b, '#gsBack');
    s.ok('GS 2', 'Projects leads to #/', await until(b, 'document.body.dataset.screen === "projects"'), await hash(b));
    await openSample(b);
    await tap(b, '#gsTitle');
    s.ok('GS 2', 'Game Studio leads to #/', await until(b, 'document.body.dataset.screen === "projects"'), await hash(b));
    if (has('nano-banana-studio/index.html')) {
      const before = b.errors.length; // what the chooser prints is the chooser check's
      await tap(b, '#gsHome');
      s.ok('GS 2', 'NB3 Studio leads to the chooser', await until(b, '/\\/repo\\/nano-banana-studio\\/(index\\.html)?$/.test(location.pathname)', 8000), await b.eval('location.pathname'));
      await sleep(1000);
      b.errors.splice(before);
    } else s.ok('GS 2', 'the chooser page exists', false, 'missing: nano-banana-studio/index.html');
  });

  await point('GS 3', async () => {
    await fresh(b, site);
    const col = await rectOf(b, '#chat', { scroll: false });
    s.ok('GS 3', 'the chat column is 320 to 420 px at the left', Boolean(col) && col.x <= 1 && col.w >= 320 && col.w <= 420, col);
    s.ok('GS 3', 'tabs Preview and Assets are shown', await vis(b, '#tabPreview') && await vis(b, '#tabAssets') && /Preview/.test(await text(b, '#tabPreview')) && /Assets/.test(await text(b, '#tabAssets')),
      [await text(b, '#tabPreview'), await text(b, '#tabAssets')]);
    const pane = await rectOf(b, '#panePreview', { scroll: false });
    s.ok('GS 3', 'the pane takes the rest of the window', Boolean(pane) && Boolean(col) && pane.x >= col.x + col.w - 1 && pane.x + pane.w >= 1440 - 24 && pane.h > 600, pane);
  });

  await point('GS 4', async () => {
    await fresh(b, site);
    const pane = await text(b, '#panePreview');
    s.ok('GS 4', 'Preview says No game yet and its line', pane.includes('No game yet') && pane.includes(W.noGameLine), pane);
    await clickText(b, '#panePreview', '^Play Sample 01$');
    s.ok('GS 4', 'Play Sample 01 opens the sample', await until(b, 'location.hash === "#/p/sample-01"'), await hash(b));
  });

  await point('GS 5', async () => {
    await fresh(b, site);
    const col = await text(b, '#chat');
    s.ok('GS 5', 'the chat says Not built yet and Nothing is sent or charged.', col.includes('Not built yet') && col.includes('Nothing is sent or charged.'), col.slice(0, 160));
    const pretend = async () => b.eval(`[...document.querySelectorAll('button, [role=button], a[href], input[type=submit], input[type=button]')].filter((x) => (${VIS})(x))
      .map((x) => (x.innerText || x.value || x.getAttribute('aria-label') || '').trim()).filter((t) => /\\b(build|generate|make|publish|deploy|buy|pay|upgrade|subscribe|create)\\b/i.test(t))`);
    const found = await pretend();
    const before = b.requests.length;
    const calls = b.openrouter.length;
    await note(b, 'build me a game about a frog');
    await sleep(2000);
    found.push(...await pretend());
    await tap(b, '#tabAssets');
    found.push(...await pretend());
    s.ok('GS 5', 'no control offers to build, generate, buy or publish', !found.length, found);
    const sent = b.requests.slice(before).filter((r) => r.method !== 'GET' || /openrouter|\/api\//.test(r.url));
    s.ok('GS 5', 'sending a note sends nothing', !sent.length && b.openrouter.length === calls, sent);
  });
}

async function game(b, site) {
  const real = !STUB;
  if (real && !has(S1 + 'index.html')) {
    for (const id of ['GS 6', 'GS 8', 'GS 9']) s.ok(id, 'the sample page exists (or run with --stub-game)', false, 'missing: ' + S1 + 'index.html');
    return;
  }
  const undo = STUB ? useStandIn(site) : null;
  const readyLimit = GAME_WAIT;
  try {
    await point('GS 6', async () => {
      standIn.mode = 'ready';
      standIn.delay = 2500;
      await open(b, site);
      await openSample(b);
      const loading = await untilVis(b, '#gameLoading', 2000);
      const words = await text(b, '#gameLoading');
      if (STUB) s.ok('GS 6', 'the loading words show while the game has not reported', loading && words.includes('Opening the forest...'), { loading, words });
      else if (!loading) s.note('GS 6: the real game reported ready before the loading words could be seen');
      else s.ok('GS 6', 'the loading words', words.includes('Opening the forest...'), words);
      s.ok('GS 6', 'they leave when the game reports ready', await untilGone(b, '#gameLoading', readyLimit), await text(b, '#gameLoading'));
      s.ok('GS 6', 'no failure shows', !(await vis(b, '#gameFailed')), await text(b, '#gameFailed'));
      const frame = await b.eval(`(() => { const f = document.getElementById('gameFrame'); return { path: f.contentWindow.location.pathname, search: f.contentWindow.location.search,
        hash: f.contentWindow.location.hash, title: f.title, allow: f.allow }; })()`);
      s.ok('GS 6', 'the frame is samples/sample-01/index.html, nothing added', frame.path.endsWith('/game-studio/samples/sample-01/index.html') && !frame.search && !frame.hash, frame);
      s.ok('GS 6', 'titled "Nuts for Michael, the game", allowing fullscreen and autoplay', frame.title === 'Nuts for Michael, the game' && /fullscreen/.test(frame.allow) && /autoplay/.test(frame.allow), frame);
      if (real) {
        const st = await gameState(b);
        s.ok('GS 6', 'the game is at its title', st?.phase === 'title', st && st.phase);
      }
    });

    await point('GS 8', async () => {
      standIn.mode = 'ready';
      standIn.delay = 200;
      await open(b, site);
      await openSample(b);
      await untilGone(b, '#gameLoading', readyLimit);
      let before;
      if (STUB) {
        await tapInFrame(b, '#turn');
        await tapInFrame(b, '#turn');
        before = await stubState(b);
        s.ok('GS 8', 'the stand-in was played', before?.turns === 2, before && before.turns);
      } else {
        await tapInFrame(b, '#btnPlay');
        await b.waitFor(`['intro', 'play'].includes(${FRAME}?.__game.state().phase)`, 30000);
        if ((await gameState(b)).phase === 'intro') await tapInFrame(b, '#tiles button.tile[data-c="0"][data-r="0"]');
        await b.waitFor(`${FRAME}.__game.state().phase === 'play' && !${FRAME}.__game.state().busy`, 30000);
        await tapInFrame(b, '#tiles button.tile[data-c="2"][data-r="1"]');
        await b.waitFor(`${FRAME}.__game.state().turns >= 1 && !${FRAME}.__game.state().busy`, 20000);
        const st = await gameState(b);
        before = { level: st.level, turns: st.turns, audio: st.audio?.context };
      }
      const mark = await bootMark(b);
      await tap(b, '#tabAssets');
      s.ok('GS 8', 'Assets hides the preview but keeps the frame', await untilGone(b, '#panePreview', 3000) && await b.eval('!!document.getElementById("gameFrame")'), 'gone or still shown');
      if (STUB) {
        s.ok('GS 8', 'the game is told to pause', await until(b, `${FRAME}.__stub.paused === true`, 3000), (await stubState(b))?.messages);
      } else {
        const paused = await until(b, `${FRAME}.__game.state().paused === true`, 5000);
        const audio = await until(b, `['suspended', 'none'].includes(${FRAME}.__game.state().audio.context)`, 5000);
        const f0 = (await gameState(b)).frames;
        await sleep(1500);
        const st = await gameState(b);
        s.ok('GS 8', 'the game pauses: no frames, sound suspended', paused && audio && st.frames === f0, { paused: st.paused, audio: st.audio?.context, frames: st.frames - f0 });
      }
      await tap(b, '#tabPreview');
      await untilVis(b, '#gameFrame', 3000);
      s.ok('GS 8', 'the same page is still in the frame (no reload)', (await bootMark(b)) === mark, { before: mark, after: await bootMark(b) });
      if (STUB) {
        const resumed = await until(b, `${FRAME}.__stub.paused === false`, 3000);
        const after = await stubState(b);
        s.ok('GS 8', 'the game is told to resume, its turns are the same', resumed && after.turns === 2 && after.boot === before.boot, after);
        const msgs = after.messages.map((m) => ({ ...m, data: m.data }));
        messagesToGame.push(...msgs.map((m) => m.data));
        const studio = msgs.filter((m) => /nb3-studio/.test(m.data));
        s.ok('GS 8', 'messages: {type: nb3-studio, do: pause|resume} from the parent, same origin (PLAN 3.5)', studio.length >= 2 &&
          studio.every((m) => { const d = JSON.parse(m.data); return m.fromParent && m.origin === new URL(site.url).origin &&
            Object.keys(d ?? {}).sort().join() === 'do,type' && d.type === 'nb3-studio' && ['pause', 'resume'].includes(d.do); }), msgs.slice(0, 4));
      } else {
        await until(b, `${FRAME}.__game.state().paused === false`, 5000);
        const st = await gameState(b);
        s.ok('GS 8', 'back: same level and turns, running again', !st.paused && st.level === before.level && st.turns === before.turns && st.audio?.context === before.audio, { before, after: { level: st.level, turns: st.turns, audio: st.audio?.context, paused: st.paused } });
      }
    });

    await point('GS 9', async () => {
      standIn.mode = 'ready';
      standIn.delay = 200;
      await open(b, site);
      await openSample(b);
      await untilGone(b, '#gameLoading', readyLimit);
      const mark = await bootMark(b);
      s.ok('GS 9', 'there is a Start again button', await vis(b, '#gameRestart') && /Start again/i.test(await b.eval(`(() => { const e = document.getElementById('gameRestart'); return (e.getAttribute('aria-label') || '') + ' ' + (e.title || '') + ' ' + e.innerText; })()`)), 'none');
      await tap(b, '#gameRestart');
      s.ok('GS 9', 'it reloads the frame', await until(b, `!!${FRAME} && ${FRAME}.document.readyState === 'complete' && ${FRAME}.__v02boot !== ${Q(mark)}`, 15000), 'the same page');
      s.ok('GS 9', 'and the game reports ready again', await untilGone(b, '#gameLoading', readyLimit), await text(b, '#gameLoading'));
      const allowed = await b.eval('document.fullscreenEnabled');
      s.ok('GS 9', `Full screen is ${allowed ? 'there' : 'absent'} as the browser ${allowed ? 'allows' : 'forbids'} it`, (await vis(b, '#gameFull')) === allowed, await vis(b, '#gameFull'));
      const no = await b.send('Page.addScriptToEvaluateOnNewDocument', { source: "Object.defineProperty(Document.prototype, 'fullscreenEnabled', { configurable: true, get: () => false });" });
      try {
        await open(b, site, '#/p/sample-01');
        await untilGone(b, '#gameLoading', readyLimit);
        s.ok('GS 9', 'no Full screen where the browser forbids it', !(await vis(b, '#gameFull')), 'shown');
      } finally {
        await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: no.identifier });
      }
    });
  } finally {
    undo?.();
  }
}

async function broken(b, site) {
  await point('GS 7', async () => {
    const undo = useStandIn(site);
    try {
      standIn.mode = 'failed';
      standIn.delay = 300;
      await open(b, site);
      await openSample(b);
      const shown = await untilVis(b, '#gameFailed', 6000);
      s.ok('GS 7', 'failed: "The game could not start." and Try again', shown && (await text(b, '#gameFailed')).includes('The game could not start.') && await vis(b, '#gameRetry') && (await text(b, '#gameRetry')) === 'Try again',
        { failed: await text(b, '#gameFailed'), retry: await text(b, '#gameRetry') });
      s.ok('GS 7', 'the loading words are gone', !(await vis(b, '#gameLoading')), await text(b, '#gameLoading'));
      const first = (await stubState(b))?.boot;
      standIn.mode = 'ready';
      await tap(b, '#gameRetry');
      const again = await until(b, `${FRAME}?.__stub && ${FRAME}.__stub.boot !== ${Q(first)}`, 8000);
      s.ok('GS 7', 'Try again loads the game again and the failure leaves', again && await untilGone(b, '#gameFailed', 6000) && await untilGone(b, '#gameLoading', 6000), { again, failed: await vis(b, '#gameFailed') });
      standIn.mode = 'silent';
      await open(b, site);
      await openSample(b);
      await b.waitFor(`${FRAME}?.__stub`, 8000);
      const t0 = Date.now();
      await sleep(17000);
      s.ok('GS 7', 'silent for 17 s: still loading, no failure yet', !(await vis(b, '#gameFailed')) && await vis(b, '#gameLoading'), { failed: await vis(b, '#gameFailed'), loading: await vis(b, '#gameLoading') });
      const late = await untilVis(b, '#gameFailed', 7000);
      s.ok('GS 7', 'silent for 20 s: the failure shows', late, { seconds: Math.round((Date.now() - t0) / 100) / 10 });
      const boot = (await stubState(b))?.boot;
      standIn.mode = 'ready';
      await tap(b, '#gameRetry');
      s.ok('GS 7', 'Try again works after silence too', await until(b, `${FRAME}?.__stub && ${FRAME}.__stub.boot !== ${Q(boot)}`, 8000) && await untilGone(b, '#gameFailed', 6000), 'no new game');
    } finally {
      undo();
    }
  });
}

async function assets(b, site) {
  await point('AST 1', async () => {
    await fresh(b, site);
    await tap(b, '#tabAssets');
    const pane = await text(b, '#paneAssets');
    s.ok('AST 1', 'No assets yet. and Pictures made for this game will be listed here.', pane.includes('No assets yet.') && pane.includes('Pictures made for this game will be listed here.'), pane);
  });

  const manifestPath = S1 + 'art/manifest.json';
  let manifest = null;
  if (has(manifestPath)) { try { manifest = JSON.parse(read(manifestPath)); } catch { manifest = null; } }
  if (!manifest?.items?.length) {
    for (const id of ['AST 2', 'AST 3']) s.ok(id, 'the manifest exists', false, (has(manifestPath) ? 'unreadable: ' : 'missing: ') + manifestPath);
    return;
  }
  const items = manifest.items;
  const base = (f) => String(f).split('/').pop();
  const assetOf = (file) => `.asset[data-file$="${base(file)}"]`;

  await point('AST 2', async () => {
    await open(b, site, '#/p/sample-01');
    await tap(b, '#tabAssets');
    await b.waitFor('document.querySelector(".asset[data-file]")', 8000);
    const shown = await b.eval(`[...document.querySelectorAll('.asset[data-file]')].map((a) => ({ file: a.dataset.file.split('/').pop(), group: a.closest('.assets__group')?.dataset.group ?? null,
      text: a.innerText.replace(/\\s+/g, ' ').trim() }))`);
    const files = items.map((i) => base(i.file));
    const missing = files.filter((f) => shown.filter((x) => x.file === f).length !== 1);
    const extra = shown.filter((x) => !files.includes(x.file)).map((x) => x.file);
    s.ok('AST 2', `every one of the ${files.length} items once, nothing else`, !missing.length && !extra.length, { missing: missing.slice(0, 6), extra: extra.slice(0, 6) });
    const wrong = items.filter((i) => shown.find((x) => x.file === base(i.file))?.group !== i.group).map((i) => i.file);
    s.ok('AST 2', 'each in its group', !wrong.length, wrong.slice(0, 6));
    const groups = await b.eval(`[...document.querySelectorAll('.assets__group[data-group]')].map((g) => ({ g: g.dataset.group, head: g.innerText.trim().split('\\n')[0] }))`);
    const want = W.groups.filter((g) => items.some((i) => i.group === g));
    s.ok('AST 2', 'the groups Michael, Things, Forest, Tiles, in this order, with headings', Q(groups.map((g) => g.g)) === Q(want) && groups.every((g) => g.head.startsWith(g.g)), groups);
    // DESIGN 2.3: a Forest card takes two columns, so it is as wide as two Tiles cards and the gap between them
    const sizes = await b.eval(`(() => { const of = (g) => [...document.querySelectorAll('.assets__group[data-group="' + g + '"] .asset')].map((a) => a.getBoundingClientRect());
      const [one, two] = of('Tiles'); return { tile: one?.width ?? 0, gap: two && Math.abs(two.top - one.top) < 2 ? two.left - one.right : null, forest: of('Forest').map((r) => r.width) }; })()`);
    s.ok('AST 2', 'a Forest card is two Tiles cards wide, the gap included', sizes.tile > 0 && sizes.gap > 0 && sizes.forest.length > 0 && sizes.forest.every((w) => Math.abs(w - (2 * sizes.tile + sizes.gap)) <= 2), sizes);
    const names = items.filter((i) => { const t = norm(shown.find((x) => x.file === base(i.file))?.text); return !t.includes(i.name) || !t.includes(`${i.width} x ${i.height}`); }).map((i) => i.file);
    s.ok('AST 2', 'each card shows name and size', !names.length, names.slice(0, 6));
    const unloaded = await b.eval(`(async () => { const bad = [];
      for (const a of document.querySelectorAll('.asset[data-file]')) {
        a.scrollIntoView({ block: 'center' });
        let img = a.querySelector('img');
        if (!img) { const e = [a, ...a.querySelectorAll('*')].find((x) => /url\\(/.test(getComputedStyle(x).backgroundImage));
          if (e) { img = new Image(); img.src = /url\\(["']?([^"')]+)/.exec(getComputedStyle(e).backgroundImage)[1]; } }
        if (!img) { bad.push(a.dataset.file); continue; }
        img.loading = 'eager';
        await Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 8000))]);
        if (!(img.complete && img.naturalWidth)) bad.push(a.dataset.file);
      }
      return bad; })()`);
    s.ok('AST 2', 'every picture loads', !unloaded.length, unloaded.slice(0, 8));
  });

  await point('AST 3', async () => {
    const show = async (item) => {
      await open(b, site, '#/p/sample-01');
      await tap(b, '#tabAssets');
      await b.waitFor(`document.querySelector(${Q(assetOf(item.file))})`, 8000);
      await tap(b, assetOf(item.file));
      if (!(await untilDialog(b))) throw new Error('no dialog for ' + item.file);
      await sleep(400);
      return { text: await text(b, '#modalRoot'), height: await b.eval(`Math.max(0, ...[...document.querySelectorAll('#modalRoot img, #modalRoot canvas')].map((e) => e.getBoundingClientRect().height))`) };
    };
    const painted = items.find((i) => i.made === 'nano-banana-3' && i.prompt);
    if (!painted) s.ok('AST 3', 'the manifest has a painted item with its prompt', false, 'none');
    else {
      const d = await show(painted);
      s.ok('AST 3', 'name, size, Painted by Nano Banana 3, Prompt and the exact words',
        d.text.includes(painted.name) && d.text.includes(`${painted.width} x ${painted.height}`) && d.text.includes('Painted by Nano Banana 3') && d.text.includes('Prompt') && d.text.includes(norm(painted.prompt)),
        d.text.slice(0, 200));
      s.ok('AST 3', 'the picture is shown, at most 70% of the window height', d.height > 0 && d.height <= 0.7 * 900 + 2, d.height);
      await b.key('Escape');
      s.ok('AST 3', 'Escape closes it', await untilDialog(b, false), 'still open');
    }
    let code = items.find((i) => i.made === 'code');
    let undo = null;
    if (!code) {
      code = { ...items[0], made: 'code', prompt: null };
      const altered = { ...manifest, items: [code, ...items.slice(1)] };
      undo = site.override(manifestPath, () => ({ body: JSON.stringify(altered) }));
    }
    try {
      const d = await show(code);
      s.ok('AST 3', 'a code-made piece says Drawn in code, not Painted', d.text.includes('Drawn in code') && !d.text.includes('Painted by Nano Banana 3'), d.text.slice(0, 200));
    } finally {
      undo?.();
    }
  });
}

async function key(b, site) {
  const gs = (path = '') => site.at('nano-banana-studio/' + path);
  let answer = null;
  b.router((call) => (call.path === '/api/v1/key' && call.method === 'GET' && answer ? answer() : null));
  // the Image Studio's own calls and console lines are not the Game Studio's
  const inImageStudio = async (fn) => {
    const n = b.openrouter.length;
    const e = b.errors.length;
    try { await fn(); } finally { for (const c of b.openrouter.slice(n)) excluded.add(c); b.errors.splice(e); }
  };
  const keyLooks = () => b.eval(`(() => { const e = document.getElementById('keyBtn'); const c = getComputedStyle(e);
    const ok = getComputedStyle(document.documentElement).getPropertyValue('--c-ok').trim();
    const probe = document.createElement('i'); probe.style.color = ok; document.body.append(probe); const green = getComputedStyle(probe).color; probe.remove();
    const dot = [e, ...e.querySelectorAll('*')].some((x) => [null, '::before', '::after'].some((p) => { const q = getComputedStyle(x, p); return q.backgroundColor === green || (x !== e && (q.color === green || q.fill === green)); }));
    return { state: e.dataset.state, text: e.innerText.replace(/\\s+/g, ' ').trim(), bg: c.backgroundColor, dot }; })()`);
  const isYellow = (bg) => { const [r, g, bl] = (bg.match(/[\d.]+/g) || []).map(Number); return r > 200 && g > 170 && bl < 120; };
  const imageStudio = async () => {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await b.visit(gs('image-studio/'), { waitFor: 'document.body.dataset.ready === "1"', timeout: 120000 });
    await sleep(500);
  };
  const back = async () => { await b.send('Emulation.setEmulatedMedia', { features: [] }); };
  const imageKey = () => b.eval(`document.querySelector('[data-act="key"]').classList.contains('btn--primary')`);
  const ownFlows = async () => {
    await open(b, site);
    addresses.push(await b.eval('location.href'));
    const a = await dialogOpen(b);
    await openSample(b);
    await note(b, 'hello');
    const c = await dialogOpen(b);
    await open(b, site);
    await newProject(b);
    await note(b, 'an idea');
    await tap(b, '#tabAssets');
    const d = await dialogOpen(b);
    return a || c || d;
  };

  await point('KEY 1', async () => {
    await open(b, site);
    await b.eval('localStorage.removeItem("nb3.openrouterKey")');
    await open(b, site);
    const look = await keyLooks();
    s.ok('KEY 1', 'no key: data-state none, the button is yellow and says Key', look.state === 'none' && isYellow(look.bg) && look.text === 'Key', look);
    s.ok('KEY 1', 'no dialog opens by itself while using the studio', !(await ownFlows()), 'a dialog opened');
  });

  await point('KEY 2', async () => {
    await open(b, site);
    await openKey(b);
    const t = await text(b, '#modalRoot');
    const parts = await b.eval(`(() => { const note = document.querySelectorAll('#modalRoot [data-note="games"]'); const link = document.querySelector('#modalRoot .keylink');
      return { notes: note.length, text: note[0]?.innerText.replace(/\\s+/g, ' ').trim() ?? '', before: !!(note[0] && link && (note[0].compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING)),
        field: !!document.querySelector(${Q(KEYFIELD)}), buttons: [...document.querySelectorAll('#modalRoot button')].map((x) => x.innerText.trim()).filter(Boolean) }; })()`);
    s.ok('KEY 2', "the Image Studio's dialog: title, field, buttons, its own intro", t.includes('OpenRouter key') && parts.field && ['Show', 'Check the key', 'Cancel', 'Save'].every((w) => parts.buttons.includes(w)) && t.includes('goes straight to openrouter.ai'), { t: t.slice(0, 120), buttons: parts.buttons });
    s.ok('KEY 2', 'both added lines, in one [data-note="games"], before the key link', parts.notes === 1 && norm(parts.text).includes(W.keyLine1) && norm(parts.text).includes(W.keyLine2) && parts.before, parts);
    await closeDialog(b);
  });

  await point('KEY 3', async () => {
    await open(b, site);
    await openKey(b);
    await typeKey(b, KEY1);
    await clickText(b, '#modalRoot', '^Save$');
    await untilDialog(b, false);
    s.ok('KEY 3', 'saved under nb3.openrouterKey, with the toast', (await storedKey(b)) === KEY1 && await until(b, 'document.body.innerText.includes("Key saved in this browser.")', 3000), await storedKey(b) === KEY1);
    let look = await keyLooks();
    s.ok('KEY 3', 'the button says Key saved, with a green dot, not yellow', look.state === 'saved' && look.text === 'Key saved' && look.dot && !isYellow(look.bg), look);
    await open(b, site);
    look = await keyLooks();
    s.ok('KEY 3', 'still so after a reload', look.state === 'saved' && look.text === 'Key saved' && look.dot, look);
    await inImageStudio(async () => {
      await imageStudio();
      const primary = await imageKey();
      await openKey(b, '[data-act="key"]');
      const t = await text(b, '#modalRoot');
      s.ok('KEY 3', 'the Image Studio shows the same key as saved', !primary && t.includes(norm('Saved key: ' + mask(KEY1))), { primary, t: t.slice(0, 120) });
      await clickText(b, '#modalRoot', '^Forget the key$');
      await sleep(400);
      await typeKey(b, KEY2);
      await clickText(b, '#modalRoot', '^Save$');
      await untilDialog(b, false);
      await back();
    });
    await open(b, site);
    look = await keyLooks();
    await openKey(b);
    const t = await text(b, '#modalRoot');
    s.ok('KEY 3', 'a key saved in the Image Studio shows as saved here', look.state === 'saved' && t.includes(norm('Saved key: ' + mask(KEY2))), { look, t: t.slice(0, 120) });
    await closeDialog(b);
    await b.eval('localStorage.removeItem("nb3.openrouterKey"); dispatchEvent(new StorageEvent("storage", { key: "nb3.openrouterKey", storageArea: localStorage }))');
    s.ok('KEY 3', "the top bar repaints on the window's storage event (PLAN 3.2)", await until(b, 'document.getElementById("keyBtn").dataset.state === "none"', 2000), (await keyLooks()).state);
    await b.eval(`localStorage.setItem("nb3.openrouterKey", ${Q(KEY2)}); dispatchEvent(new StorageEvent("storage", { key: "nb3.openrouterKey", storageArea: localStorage }))`);
  });

  await point('KEY 4', async () => {
    await open(b, site);
    if ((await storedKey(b)) !== KEY2) await b.eval(`localStorage.setItem("nb3.openrouterKey", ${Q(KEY2)})`);
    await open(b, site);
    await openKey(b);
    const shown = await b.eval(`document.querySelector('#modalRoot').innerText + ' ' + [...document.querySelectorAll('#modalRoot input')].map((i) => i.value).join(' ')`);
    s.ok('KEY 4', 'the saved key is shown only shortened', shown.includes('Saved key: ' + mask(KEY2)) && !shown.includes(KEY2), norm(shown).slice(0, 160));
    await clickText(b, '#modalRoot', '^Forget the key$');
    const toast = await until(b, 'document.body.innerText.includes("Key removed from this browser.")', 3000);
    await closeDialog(b);
    const look = await keyLooks();
    s.ok('KEY 4', 'Forget removes it: toast, yellow Key button again', toast && (await storedKey(b)) === null && look.state === 'none' && isYellow(look.bg), { toast, look });
    await inImageStudio(async () => {
      await imageStudio();
      const primary = await imageKey();
      await openKey(b, '[data-act="key"]');
      const t = await text(b, '#modalRoot');
      s.ok('KEY 4', 'it is gone in the Image Studio too', primary && !t.includes('Saved key:'), { primary, t: t.slice(0, 120) });
      await closeDialog(b);
      await back();
    });
  });

  await point('KEY 5', async () => {
    await open(b, site);
    await openKey(b);
    await typeKey(b, KEY1);
    const check = async (reply, want) => {
      answer = reply;
      const n = b.openrouter.length;
      await clickText(b, '#modalRoot', '^Check the key$');
      await until(b, `document.querySelector('#modalRoot').innerText.includes(${Q(want)})`, 12000);
      await sleep(300);
      const calls = b.openrouter.slice(n);
      for (const c of calls) excluded.add(c);
      return { calls, t: await text(b, '#modalRoot') };
    };
    const good = await check(() => ({ body: { data: { label: 'check-key', limit: 10, limit_remaining: 4.25, usage: 5.75, is_free_tier: false } } }), '$4.25 left');
    const header = Object.entries(good.calls[0]?.headers || {}).find(([k]) => k.toLowerCase() === 'authorization')?.[1];
    s.ok('KEY 5', 'one GET https://openrouter.ai/api/v1/key with the key', good.calls.length === 1 && good.calls[0].method === 'GET' && good.calls[0].path === '/api/v1/key' && header === 'Bearer ' + KEY1,
      good.calls.map((c) => `${c.method} ${c.path}`));
    s.ok('KEY 5', 'its answer as a sentence: "Key works · check-key · $4.25 left"', good.t.includes('Key works · check-key · $4.25 left'), good.t.slice(0, 200));
    const bad = await check(() => ({ status: 401, body: { error: { message: 'no' } } }), 'OpenRouter refused this key.');
    s.ok('KEY 5', 'a refusal as a sentence: "OpenRouter refused this key."', bad.t.includes('OpenRouter refused this key.') && bad.calls.length === 1, bad.t.slice(0, 200));
    const gone = await check(null, 'could not reach openrouter.ai');
    s.ok('KEY 5', 'no answer as a sentence', gone.t.includes('could not reach openrouter.ai'), gone.t.slice(0, 200));
    await closeDialog(b);
    s.ok('KEY 5', 'checking saves nothing', (await storedKey(b)) !== KEY1, 'saved');
  });

  // KEY 7: with a key saved, use the studio again and look everywhere for it
  await point('KEY 7', async () => {
    await open(b, site);
    await openKey(b);
    await typeKey(b, KEY1);
    await clickText(b, '#modalRoot', '^Save$');
    await untilDialog(b, false);
    const undo = STUB || !has(S1 + 'index.html') ? useStandIn(site) : null;
    standIn.mode = 'ready';
    standIn.delay = 200;
    try {
      await ownFlows();
      await open(b, site, '#/p/sample-01');
      await untilGone(b, '#gameLoading', GAME_WAIT);
      await tap(b, '#tabAssets');
      await tap(b, '#tabPreview');
      await sleep(500);
      if (await b.eval(`!!${FRAME}?.__stub`)) messagesToGame.push(...(await stubState(b)).messages.map((m) => m.data));
      addresses.push(await b.eval('location.href'), await b.eval(`${FRAME}?.location.href ?? ''`));
    } finally {
      undo?.();
    }
    const stores = await b.eval(`(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k !== 'nb3.openrouterKey') o[k] = localStorage.getItem(k); }
      for (let i = 0; i < sessionStorage.length; i++) o['session:' + sessionStorage.key(i)] = sessionStorage.getItem(sessionStorage.key(i)); return JSON.stringify(o) + document.cookie; })()`);
    s.ok('KEY 7', 'not in a project or other storage', !stores.includes(KEY1) && !stores.includes(KEY2), 'found in storage');
    s.ok('KEY 7', 'not in an address', !addresses.some((a) => a.includes(KEY1) || a.includes(KEY2)) && !b.requests.some((r) => r.url.includes(KEY1) || r.url.includes(KEY2)) && !site.hits.some((h) => h.url.includes(KEY1) || h.url.includes(KEY2)), 'found in an address');
    s.ok('KEY 7', 'not in a message to the game', !messagesToGame.some((m) => m.includes(KEY1) || m.includes(KEY2)), 'found in a message');
    s.ok('KEY 7', 'not in the console', ![...b.logs, ...b.errors, ...logLines].some((l) => l.includes(KEY1) || l.includes(KEY2)), 'found in the console');
    await b.eval('localStorage.removeItem("nb3.openrouterKey")');
  });

}

async function keyboard(b, site) {
  await point('GS 11', async () => {
    const focusInfo = () => b.eval(`(() => { const e = document.activeElement; if (!e || e === document.body || e === document.documentElement) return null;
      const ring = (x) => { if (!x) return false; const c = getComputedStyle(x); return (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0) || c.boxShadow !== 'none'; };
      if (!e.dataset.v02id) e.dataset.v02id = String(Math.random()).slice(2);
      return { v: e.dataset.v02id, name: e.id || e.getAttribute('aria-label') || e.innerText.trim().slice(0, 30) || e.tagName, ring: ring(e) || ring(e.closest('.pcard, .chip, .seg')), inDialog: !!e.closest('#modalRoot') }; })()`);
    // every visible control that is not asleep; a tab left out of the Tab order (arrows reach it) is not required
    const required = () => b.eval(`[...document.querySelectorAll('button, a[href], input, textarea, select, [tabindex]')].filter((x) => (${VIS})(x) && !x.disabled &&
      x.getAttribute('aria-disabled') !== 'true' && !(x.getAttribute('role') === 'tab' && x.tabIndex < 0) && (x.matches('button, a[href], input, textarea, select') || x.tabIndex >= 0))
      .map((x) => { if (!x.dataset.v02id) x.dataset.v02id = String(Math.random()).slice(2); return { v: x.dataset.v02id, name: x.id || x.getAttribute('aria-label') || x.innerText.trim().slice(0, 30) || x.tagName }; })`);
    const walk = async (label) => {
      await b.eval('document.activeElement?.blur()');
      const want = await required();
      const got = [];
      for (let i = 0; i < want.length + 8; i++) {
        await b.key('Tab');
        const f = await focusInfo();
        if (f) got.push(f);
      }
      const seen = new Set(got.map((f) => f.v));
      const unreached = want.filter((w) => !seen.has(w.v));
      s.ok('GS 11', `${label}: every control is reached with Tab`, want.length > 0 && !unreached.length, unreached.map((u) => u.name).slice(0, 8));
      const bare = got.filter((f) => !f.ring);
      s.ok('GS 11', `${label}: the focused control has a ring`, got.length > 0 && !bare.length, [...new Set(bare.map((f) => f.name))].slice(0, 8));
    };
    await fresh(b, site);
    await open(b, site);
    await walk('projects');
    const id = await newProject(b);
    await b.type('words so that Send is awake');
    await walk('a project');
    await b.eval('document.querySelector("#tabPreview").focus()');
    await b.key('ArrowRight');
    await sleep(200);
    let at = await focusInfo();
    s.ok('GS 11', 'the right arrow moves from Preview to Assets', at?.name === 'tabAssets' && at.ring, at);
    if (await b.eval('document.querySelector("#tabAssets").getAttribute("aria-selected") !== "true"')) await b.key('Enter');
    await sleep(200);
    s.ok('GS 11', 'Assets is then selected', await b.eval('document.querySelector("#tabAssets").getAttribute("aria-selected") === "true"'), 'not selected');
    await b.key('ArrowLeft');
    await sleep(200);
    at = await focusInfo();
    s.ok('GS 11', 'the left arrow moves back to Preview', at?.name === 'tabPreview', at);

    const trap = async (label, opener) => {
      await b.eval(`document.querySelector(${Q(opener)}).focus()`);
      await b.key('Enter');
      if (!(await untilDialog(b))) { s.ok('GS 11', `${label}: Enter opens the dialog`, false, 'no dialog'); return; }
      await sleep(300);
      const inside = [];
      for (let i = 0; i < 14; i++) { await b.key('Tab', { shift: i >= 10 }); inside.push((await focusInfo())?.inDialog ?? false); }
      s.ok('GS 11', `${label}: the dialog holds the focus`, inside.every(Boolean), inside);
      await b.key('Escape');
      await untilDialog(b, false);
      await sleep(200);
      s.ok('GS 11', `${label}: Escape closes it and the focus returns`, await b.eval(`document.activeElement === document.querySelector(${Q(opener)})`), await focusInfo());
    };
    await trap('Key', '#keyBtn');
    await open(b, site);
    await trap('Remove', card(id) + ' .pcard__remove');
  });
}

async function storage(b, site) {
  await point('PRJ 5', async () => {
    const BLOCKED = "Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });";
    const FULL = "Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };";
    for (const [label, source] of [['storage blocked', BLOCKED], ['storage full', FULL]]) {
      await open(b, site);
      await b.eval('localStorage.clear()');
      const errorsBefore = b.errors.length;
      const added = await b.send('Page.addScriptToEvaluateOnNewDocument', { source });
      try {
        await open(b, site);
        const ids = await b.eval('[...document.querySelectorAll(".pcard")].map((c) => c.dataset.id)');
        s.ok('PRJ 5', `${label}: the projects page works`, ids.includes('sample-01') && ids.includes('new'), ids);
        const early = norm(await b.eval('document.body.innerText')).includes(W.blocked);
        await newProject(b);
        await note(b, 'kept in memory');
        const said = early || await until(b, `document.body.innerText.replace(/\\s+/g, ' ').includes(${Q(W.blocked)})`, 4000);
        s.ok('PRJ 5', `${label}: a project can be made and written in`, (await rows(b, 'me')).some((r) => r.includes('kept in memory')), await rows(b, 'me'));
        s.ok('PRJ 5', `${label}: it says "${W.blocked}"`, said, 'not said');
        const errors = b.errors.slice(errorsBefore).filter((e) => !cardError(e));
        s.ok('PRJ 5', `${label}: no console error`, !errors.length, errors.slice(0, 3));
      } catch (e) {
        s.ok('PRJ 5', `${label}: its steps ran`, false, String(e.message || e).slice(0, 200));
      } finally {
        await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: added.identifier });
      }
    }
    for (const bad of ['not json{', '{"v":1,"items":"x"}', '{"v":1,"items":[null,5,{"id":1},{"id":"pbroken00","name":7,"notes":{}}]}', 'null']) {
      await open(b, site);
      await b.eval(`localStorage.setItem('nb3.game.projects', ${Q(bad)})`);
      const errorsBefore = b.errors.length;
      let pass = false;
      let got = '';
      try {
        await open(b, site);
        await newProject(b);
        await note(b, 'after broken data');
        pass = (await rows(b, 'me')).some((r) => r.includes('after broken data'));
        got = await rows(b, 'me');
      } catch (e) { got = String(e.message); }
      const errors = b.errors.slice(errorsBefore).filter((e) => !cardError(e));
      s.ok('PRJ 5', `broken data ${bad.slice(0, 40)}: the page works, no error`, pass && !errors.length, { got, errors: errors.slice(0, 2) });
    }
    await b.eval('localStorage.clear()');
  });
}

async function phone(site) {
  const b = await openPage({ width: 390, height: 844, touch: true });
  const undo = STUB || !has(S1 + 'index.html') ? useStandIn(site) : null;
  standIn.mode = 'ready';
  standIn.delay = 200;
  try {
    await point('GS 10', async () => {
      const sideways = () => b.eval('[document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth]');
      const panes = () => b.eval(`['paneChat', 'panePreview', 'paneAssets'].filter((id) => (${VIS})('#' + id))`);
      const small = () => b.eval(`[...document.querySelectorAll('button, a[href], input, textarea, select, [role=button], [role=tab]')].filter((x) => (${VIS})(x) && !x.closest('.toast'))
        .map((x) => { const r = x.getBoundingClientRect(); return { n: x.id || x.getAttribute('aria-label') || x.innerText.trim().slice(0, 24) || x.tagName, w: Math.round(r.width), h: Math.round(r.height), x: r.x }; })
        .filter((r) => r.x > -2 && r.x < innerWidth && (r.w < 43.5 || r.h < 43.5)).map((r) => r.n + ' ' + r.w + 'x' + r.h)`);
      const clean = async (label) => {
        const wide = await sideways();
        s.ok('GS 10', `${label}: no sideways scrolling`, wide[0] <= 390 && wide[1] <= 390, wide);
        const t = await small();
        s.ok('GS 10', `${label}: targets 44 px or more`, !t.length, t.slice(0, 8));
      };
      await open(b, site);
      await clean('projects');
      await newProject(b);
      s.ok('GS 10', 'an own project opens on Chat, one pane', Q(await panes()) === '["paneChat"]', await panes());
      const bar = await b.eval(`['barChat', 'barPreview', 'barAssets'].map((id) => { const e = document.getElementById(id); if (!e || !(${VIS})(e)) return null; const r = e.getBoundingClientRect(); return { t: e.innerText.trim(), bottom: Math.round(r.bottom) }; })`);
      s.ok('GS 10', 'a tab bar Chat, Preview, Assets at the bottom', Q(bar.map((x) => x?.t)) === '["Chat","Preview","Assets"]' && bar.every((x) => x && x.bottom >= 836), bar);
      s.ok('GS 10', 'no wide tabs on the phone', !(await vis(b, '#tabPreview')) && !(await vis(b, '#tabAssets')), 'shown');
      await clean('own chat');
      await tap(b, '#barPreview');
      await sleep(300);
      s.ok('GS 10', 'the bar shows Preview alone', Q(await panes()) === '["panePreview"]', await panes());
      await clean('own preview');
      await tap(b, '#barAssets');
      await sleep(300);
      s.ok('GS 10', 'the bar shows Assets alone', Q(await panes()) === '["paneAssets"]', await panes());
      await tap(b, '#barChat');
      await sleep(300);
      s.ok('GS 10', 'and Chat again', Q(await panes()) === '["paneChat"]', await panes());
      await open(b, site);
      await openSample(b);
      await untilGone(b, '#gameLoading', GAME_WAIT);
      s.ok('GS 10', 'the sample opens on Preview', Q(await panes()) === '["panePreview"]', await panes());
      await clean('sample preview');
      await tap(b, '#barAssets');
      await sleep(500);
      await clean('sample assets');
      await tap(b, '#barChat');
      await sleep(300);
      await clean('sample chat');
      await openKey(b);
      const d = await b.eval(`(() => { const e = document.querySelector('#modalRoot [role=dialog], #modalRoot dialog'); const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })()`);
      if (!(d.w >= 370 && d.h >= 800)) s.note(`DESIGN 2.4 "full screen under 700 px": the key dialog is ${d.w}x${d.h} at 390x844 (no acceptance id holds this)`);
      await closeDialog(b);
      await b.resize(899, 900);
      await open(b, site);
      await openSample(b);
      s.ok('GS 10', 'at 899 px wide the phone layout holds', await vis(b, '#barPreview') && !(await vis(b, '#tabPreview')), { bar: await vis(b, '#barPreview'), tabs: await vis(b, '#tabPreview') });
      await b.resize(900, 900);
      await open(b, site);
      await openSample(b);
      s.ok('GS 10', 'at 900 px wide the split is back', !(await vis(b, '#barPreview')) && await vis(b, '#tabPreview') && await vis(b, '#paneChat'), { bar: await vis(b, '#barPreview'), tabs: await vis(b, '#tabPreview') });
    });
    keepFrom(b);
    ownCalls.push(...b.openrouter);
  } finally {
    undo?.();
    await b.close();
  }
}

async function noWebgl(site) {
  if (STUB || !has(S1 + 'index.html')) return;
  standInOff?.();
  standInOff = null;
  const b = await openPage({ width: 1440, height: 900, noWebgl: true });
  try {
    await point('GS 7', async () => {
      await open(b, site, '#/p/sample-01');
      const shown = await untilVis(b, '#gameFailed', 30000);
      s.ok('GS 7', 'the real game without WebGL reports failed, and the studio says so', shown && (await text(b, '#gameFailed')).includes('The game could not start.'), await text(b, '#gameFailed'));
    });
    keepFrom(b);
  } finally {
    await b.close();
  }
}

// a part that stops fails every point it judges: what did not run is never "ok"
const PARTS = { projects: ['PRJ 1', 'PRJ 2', 'PRJ 3', 'PRJ 4', 'PRJ 6'], chat: ['CHAT 1', 'CHAT 2', 'CHAT 3', 'CHAT 4'], screens: ['GS 1', 'GS 2', 'GS 3', 'GS 4', 'GS 5'],
  game: ['GS 6', 'GS 8', 'GS 9'], broken: ['GS 7'], assets: ['AST 1', 'AST 2', 'AST 3'], keyboard: ['GS 11'], storage: ['PRJ 5'],
  key: ['KEY 1', 'KEY 2', 'KEY 3', 'KEY 4', 'KEY 5', 'KEY 7'], phone: ['GS 10'], noWebgl: ['GS 7'] };
let stopped = false;
function partStopped(part, e) {
  stopped = true;
  for (const id of PARTS[part.name]) s.ok(id, `the ${part.name} steps ran to their end`, false, String(e.message || e).slice(0, 300));
}

async function main() {
  const site = await serveSite();
  // the stand-in answers for the frame; only the game points load the real Sample 01 (and none with --stub-game)
  standInOff = useStandIn(site);
  const timed = async (part, run) => {
    const t0 = Date.now();
    standIn.mode = 'ready';
    standIn.delay = 200;
    try { await run(); } catch (e) { partStopped(part, e); }
    process.stderr.write(`.. ${part.name} ${Math.round((Date.now() - t0) / 1000)} s\n`);
  };
  try {
    const b = await openPage({ width: 1440, height: 900 });
    try {
      for (const part of [projects, chat, screens, game, broken, assets, keyboard, storage, key]) {
        if (part === game && !STUB) { standInOff(); standInOff = null; }
        await timed(part, () => part(b, site));
        standInOff ||= useStandIn(site);
      }
      keepFrom(b);
      ownCalls.push(...b.openrouter.filter((c) => !excluded.has(c)));
    } finally {
      await b.close();
    }
    for (const part of [phone, noWebgl]) {
      await timed(part, () => part(site));
    }
    if (stopped) for (const id of ['GS 12', 'KEY 6']) s.notRun(id, 'every screen', 'some steps stopped, so not every screen was used');
    s.ok('KEY 6', 'no call to openrouter.ai but the key checks', !ownCalls.length, ownCalls.map((c) => `${c.method} ${c.path}`).slice(0, 5));
    s.ok('GS 12', 'no console error on any screen', !seenErrors.length, [...new Set(seenErrors)].slice(0, 6));
    if (CARD_MISSING) s.notRun('GS 12', 'the projects page with its card', 'card-sample-01.webp is not there yet (PLAN decision 8): its 404 is left out');
    const hits = site.hits.filter((h) => h.path && !h.path.startsWith('/repo/')).map((h) => h.path);
    s.ok('GS 12', 'no request outside the site', !seenOutside.length && !hits.length, { requests: seenOutside.slice(0, 5), hits: hits.slice(0, 5) });
  } finally {
    await site.close();
  }
}

if (!has(GS + 'index.html')) {
  for (const id of ['GS 1', 'GS 2', 'GS 3', 'GS 4', 'GS 5', 'GS 6', 'GS 7', 'GS 8', 'GS 9', 'GS 10', 'GS 11', 'GS 12',
    'KEY 1', 'KEY 2', 'KEY 3', 'KEY 4', 'KEY 5', 'KEY 6', 'KEY 7', 'CHAT 1', 'CHAT 2', 'CHAT 3', 'CHAT 4',
    'PRJ 1', 'PRJ 2', 'PRJ 3', 'PRJ 4', 'PRJ 5', 'PRJ 6', 'AST 1', 'AST 2', 'AST 3']) s.ok(id, 'the Game Studio page exists', false, 'missing: ' + GS + 'index.html');
  s.finish();
} else {
  try {
    await main();
  } catch (e) {
    s.crash(e);
  }
  s.finish();
}
