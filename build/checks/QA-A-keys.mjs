// QA-A dig 3, part 1: shortcuts while a text field has focus, while a dialog or a menu is open, and on a Hebrew keyboard layout.
// Every probe compares a before/after snapshot of tool, selection, layers (order, names, visible, locked, transforms), view and the document name.
import { ensureServer, openPage, openOut, say, j, installOpenHelper, SHOTS, join, round, sleep, stopIfStarted } from './QA-A-lib.mjs';

openOut('keys');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await installOpenHelper(page);
await b.eval(`(async () => { await window.__qaOpen({ n: 6, w: 1200, h: 675, name: 'keys' }); const { store, stage } = window.__nb3; store.setView({ stretch: 0.6, rot: { x: 0, y: 0, z: 0 }, spin: false }, { source: 'qa' }); stage.rig.cancelMotion(); const L = store.layers(); store.select(L[2].id); store.setTool('orbit'); return true; })()`);
await sleep(600);

const SNAP = `(() => { const { store, stage } = window.__nb3; const s = store.state; return JSON.stringify({ tool: s.tool, sel: s.selection, doc: s.doc && s.doc.name, layers: store.layers().map((l) => [l.id, l.name, l.visible, l.locked, l.t]), view: { stretch: s.view.stretch, rot: s.view.rot, spin: s.view.spin, zoom: s.view.zoom }, modal: document.body.classList.contains('has-modal'), pop: document.body.classList.contains('has-pop'), downloads: (window.__downloads || []).length, pickers: (window.__pickers || []).length }); })()`;
const snap = async () => JSON.parse(await b.eval(SNAP));
const diff = (a, c) => {
  const out = [];
  for (const k of Object.keys(a)) if (JSON.stringify(a[k]) !== JSON.stringify(c[k])) out.push(k + ': ' + JSON.stringify(a[k]).slice(0, 90) + ' -> ' + JSON.stringify(c[k]).slice(0, 90));
  return out;
};
// Review fix (step 4): reselect() did not undo what an earlier probe left behind (layer 2 hidden by the H probe of K2), so the
// Hebrew H probe of K5 started from a hidden layer and 'failed'. It now also shows and unlocks every layer.
const reselect = () => b.eval(`(() => { const { store } = window.__nb3; for (const l of store.layers()) if (!l.visible || l.locked) store.updateLayer(l.id, { visible: true, locked: false }, { label: 'qa' }); store.select(store.layers()[2].id); store.setTool('orbit'); store.setView({ stretch: 0.6, rot: { x: 0, y: 0, z: 0 }, spin: false }, { source: 'qa' }); window.__nb3.stage.rig.cancelMotion(); return true; })()`);
const KEYS_ALL = ['o', 'm', 'r', 's', 'f', 't', 'h', 'l', '1', '2', '3', '4', '5', ',', '.', '[', ']', '?', 'Delete', 'Backspace', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Escape'];

// ---- K1: typing a layer name
say('== K1: typing in the layer-name field (F2 on the selected layer)');
{
  await reselect();
  const before = await snap();
  // F2 with the focus on the body
  await b.key('F2');
  await sleep(150);
  const editing = await b.eval(`Boolean(document.querySelector('.lrow__rename'))`);
  say('  F2 opens the rename field: ' + editing);
  for (const k of KEYS_ALL.filter((x) => x !== 'Escape')) await b.key(k);
  await b.key('z', { ctrl: true }); // an undo inside the field
  await b.key('d', { ctrl: true });
  await b.key('s', { ctrl: true });
  const typed = await b.eval(`document.querySelector('.lrow__rename') ? document.querySelector('.lrow__rename').value : null`);
  await b.key('Enter');
  await sleep(150);
  const after = await snap();
  const d = diff(before, after).filter((x) => !x.startsWith('layers'));
  const nameNow = after.layers[2][1];
  say(`  field text after the keys: ${j(typed)}; committed name: ${j(nameNow)}`);
  say('  snapshot differences other than the layers: ' + (d.length ? j(d) : 'none'));
  const layerDiff = before.layers.map((l, i) => (JSON.stringify(l) !== JSON.stringify(after.layers[i]) ? i : -1)).filter((i) => i >= 0);
  say('  layers that changed: ' + j(layerDiff) + ' (only index 2, its name, is expected); layer count ' + before.layers.length + ' -> ' + after.layers.length);
  say('  downloads started by Ctrl+S inside the field: ' + (after.downloads - before.downloads));
}

// ---- K2: Escape in the rename field, then a key
say('\n== K2: rename, Escape, then a shortcut');
{
  await reselect();
  await b.key('F2');
  await sleep(100);
  await b.key('x');
  await b.key('Escape');
  await sleep(120);
  const mid = await snap();
  await b.key('h');
  await sleep(120);
  const after = await snap();
  say(`  after Esc the selection is ${mid.sel === (await snap()).sel ? 'kept' : 'lost'}; pressing H then hides layer 2: ${after.layers[2][2] === false}; name unchanged: ${after.layers[2][1] === mid.layers[2][1]}`);
}

// ---- K3: a dialog is open (focus on its button, then in its textarea)
say('\n== K3: Generate dialog open');
{
  await reselect();
  const before = await snap();
  await b.eval('window.__nb3.actions.showGenerate(); true');
  await sleep(300);
  const modal = await snap();
  say('  has-modal: ' + modal.modal + '; active element: ' + (await b.eval('document.activeElement.tagName + "." + (document.activeElement.className || "")')));
  // focus a button, not a field
  await b.eval(`(() => { const c = [...document.querySelectorAll('#modalRoot button')].find((x) => /cancel/i.test(x.textContent)); c.focus(); return true; })()`);
  for (const k of KEYS_ALL.filter((x) => x !== 'Escape')) await b.key(k);
  await b.key('z', { ctrl: true });
  await b.key('d', { ctrl: true });
  await b.key('o', { ctrl: true });
  const afterBtn = await snap();
  say('  focus on Cancel, all keys + Ctrl+Z/D/O: differences ' + j(diff(modal, afterBtn)));
  // in the textarea
  await b.eval(`(() => { const t = document.querySelector('#modalRoot textarea'); t.focus(); return true; })()`);
  for (const k of ['o', 'm', 'h', 'Delete', '1', ',', '[', 't']) await b.key(k);
  await b.key('z', { ctrl: true });
  const afterTa = await snap();
  say('  focus in the textarea: differences ' + j(diff(afterBtn, afterTa)) + '; text typed: ' + j(await b.eval(`document.querySelector('#modalRoot textarea').value`)));
  // body focus (click the backdrop corner? no: blur everything) then keys
  await b.eval('document.activeElement && document.activeElement.blur(); true');
  for (const k of ['o', 'h', 'Delete', '3', '.']) await b.key(k);
  const afterBody = await snap();
  say('  focus on the body behind the dialog: differences ' + j(diff(afterTa, afterBody)));
  await b.key('Escape');
  await sleep(250);
  const closed = await snap();
  say('  Escape closes the dialog: ' + (closed.modal === false) + '; selection after Escape: ' + (closed.sel === before.sel ? 'kept' : 'CLEARED') + '; layer count ' + closed.layers.length);
}

// ---- K4: a menu is open
say('\n== K4: Export menu open');
{
  await reselect();
  const before = await snap();
  await b.clickOn('[data-act="export"]');
  await sleep(250);
  const open = await snap();
  say('  has-pop: ' + open.pop);
  for (const k of ['h', 'l', 'Delete', 'o', 'm', '1', ',', 'ArrowLeft']) await b.key(k);
  const mid = await snap();
  say('  keys with the menu open: differences ' + j(diff(open, mid)));
  await b.key('Escape');
  await sleep(200);
  const closed = await snap();
  say('  Escape closes the menu: ' + (closed.pop === false) + '; selection ' + (closed.sel === before.sel ? 'kept' : 'CLEARED'));
}

// ---- K5: Hebrew layout. key = the Hebrew letter, code = the physical key.
say('\n== K5: Hebrew keyboard layout (key is a Hebrew letter, code is the physical key)');
const HEB = { o: ['ם', 'KeyO', 79], m: ['צ', 'KeyM', 77], r: ['ר', 'KeyR', 82], s: ['ד', 'KeyS', 83], f: ['כ', 'KeyF', 70], t: ['א', 'KeyT', 84], h: ['י', 'KeyH', 72], l: ['ך', 'KeyL', 76], z: ['ז', 'KeyZ', 90], y: ['ט', 'KeyY', 89], d: ['ג', 'KeyD', 68], e: ['ק', 'KeyE', 69] };
async function heb(letter, { ctrl = false, shift = false } = {}) {
  const [key, code, vk] = HEB[letter];
  const modifiers = (ctrl ? 2 : 0) | (shift ? 8 : 0);
  await b.send('Input.dispatchKeyEvent', { type: ctrl ? 'rawKeyDown' : 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers, ...(ctrl ? {} : { text: key }) });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
  await sleep(60);
}
async function physical(key, code, vk, { shift = false } = {}) {
  const modifiers = shift ? 8 : 0;
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers, text: key });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
  await sleep(60);
}
{
  await reselect();
  const results = [];
  const probe = async (label, run, expect) => {
    await reselect();
    const before = await snap();
    await run();
    const after = await snap();
    const ok = expect(before, after);
    results.push([label, ok]);
    say(`  ${ok ? 'ok  ' : 'FAIL'} ${label}`);
  };
  await probe('Hebrew mem (physical O) -> orbit tool', async () => { await b.eval(`window.__nb3.store.setTool('move')`); await heb('o'); }, (a, c) => c.tool === 'orbit');
  await probe('Hebrew tsadi (physical M) -> move tool', () => heb('m'), (a, c) => c.tool === 'move');
  await probe('Hebrew resh (physical R) -> rotate tool', () => heb('r'), (a, c) => c.tool === 'rotate');
  await probe('Hebrew dalet (physical S) -> scale tool', () => heb('s'), (a, c) => c.tool === 'scale');
  await probe('Hebrew alef (physical T) -> spin on', () => heb('t'), (a, c) => c.view.spin === true);
  await b.eval(`window.__nb3.store.setView({ spin: false }, { source: 'qa' })`);
  await probe('Hebrew yod (physical H) -> hides the selected layer', () => heb('h'), (a, c) => c.layers[2][2] === false);
  await probe('Hebrew lamed-final (physical L) -> locks the selected layer', () => heb('l'), (a, c) => c.layers[2][3] === true);
  // Review fix (step 4): this probe passed whatever happened (expect returned true). It now zooms and pans first and
  // expects F to bring zoom back to 1 and pan to 0 (frame() glides, so it waits).
  await probe('Hebrew kaf (physical F) -> frame', async () => { await b.eval(`window.__nb3.store.setView({ zoom: 2.5, pan: { x: 0.3, y: -0.2 } }, { source: 'qa' }); true`); await sleep(200); await heb('f'); await sleep(1500); }, (a, c) => Math.abs(c.view.zoom - 1) < 0.01);
  await probe('Hebrew zayin + Ctrl (physical Z) -> undo', async () => { await b.eval(`(() => { const { store } = window.__nb3; store.updateLayer(store.layers()[2].id, { t: { x: 55 } }, { label: 'qa' }); return true; })()`); await heb('z', { ctrl: true }); }, (a, c) => c.layers[2][4].x === 0);
  await probe('Hebrew zayin + Ctrl + Shift -> redo', async () => { await b.eval(`(() => { const { store } = window.__nb3; store.updateLayer(store.layers()[2].id, { t: { x: 55 } }, { label: 'qa' }); store.undo(); return true; })()`); await heb('z', { ctrl: true, shift: true }); }, (a, c) => c.layers[2][4].x === 55);
  await probe('Hebrew tet + Ctrl (physical Y) -> redo', async () => { await b.eval(`(() => { const { store } = window.__nb3; store.updateLayer(store.layers()[2].id, { t: { x: 66 } }, { label: 'qa' }); store.undo(); return true; })()`); await heb('y', { ctrl: true }); }, (a, c) => c.layers[2][4].x === 66);
  await probe('Hebrew gimel + Ctrl (physical D) -> duplicate', () => heb('d', { ctrl: true }), (a, c) => c.layers.length === a.layers.length + 1);
  await probe('Hebrew dalet + Ctrl (physical S) -> project file download', () => heb('s', { ctrl: true }), (a, c) => c.downloads === a.downloads + 1);
  await probe('Hebrew qof + Ctrl (physical E) -> PNG download', async () => { await heb('e', { ctrl: true }); await sleep(900); }, (a, c) => c.downloads === a.downloads + 1);
  await probe('Hebrew mem-final + Ctrl (physical O) -> opens the file picker', () => heb('o', { ctrl: true }), (a, c) => c.pickers === a.pickers + 1);
  // the physical comma key types a Hebrew tav; the physical apostrophe key types a comma
  await probe('physical Comma key (types tav) -> stretch down', () => physical('ת', 'Comma', 188), (a, c) => c.view.stretch < a.view.stretch);
  await probe('physical Quote key (types ,) -> stretch down', () => physical(',', 'Quote', 222), (a, c) => c.view.stretch < a.view.stretch);
  await probe('physical Period key (types final tsadi) -> stretch up', () => physical('ץ', 'Period', 190), (a, c) => c.view.stretch > a.view.stretch);
  await probe('physical Slash key (types .) -> stretch up', () => physical('.', 'Slash', 191), (a, c) => c.view.stretch > a.view.stretch);
  // Review fix (step 4): '|| true' made this probe pass always. It now waits for the glide and expects Y = -90.
  await probe('digits on the Hebrew layout: 3 -> Right view', async () => { await physical('3', 'Digit3', 51); await sleep(1500); }, (a, c) => Math.abs(c.view.rot.y + 90) < 1 && Math.abs(c.view.rot.x) < 1 && Math.abs(c.view.rot.z) < 1);
  say(`  ${results.filter((r) => r[1]).length} of ${results.length} probes behaved as on a Latin layout`);
}
await b.screenshot(join(SHOTS, 'QA-A-keys-end.png'));
say('\nconsole errors: ' + j(b.errors));
const t = await page.close();
say('guard tally ' + j(t));
stopIfStarted();
