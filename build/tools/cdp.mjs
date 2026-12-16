// A tiny headless-Chrome driver over the DevTools protocol. No dependencies (Node 22+).
// Real clock, real animation frames, real mouse / wheel / keyboard input, no visible window.
//   import { launch } from './cdp.mjs';
//   const b = await launch({ width: 1440, height: 900 });
//   await b.goto(url, { waitFor: 'document.body.dataset.ready === "1"' });
//   await b.drag(400, 300, 700, 300);  await b.screenshot('out.png');  await b.close();
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const candidates = [
  process.env.NB3_BROWSER,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome',
].filter(Boolean);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BTN = { none: 0, left: 1, right: 2, middle: 4 };
const KEYS = {
  Escape: ['Escape', 27], Enter: ['Enter', 13], Delete: ['Delete', 46], Backspace: ['Backspace', 8], Tab: ['Tab', 9],
  ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40],
  Home: ['Home', 36], End: ['End', 35], F2: ['F2', 113], ' ': ['Space', 32],
  ',': ['Comma', 188], '.': ['Period', 190], '[': ['BracketLeft', 219], ']': ['BracketRight', 221],
  '?': ['Slash', 191], '/': ['Slash', 191],
};

function keyInfo(k) {
  if (KEYS[k]) return { key: k, code: KEYS[k][0], vk: KEYS[k][1], text: k.length === 1 ? k : (k === 'Enter' ? '\r' : undefined) };
  if (/^[a-z]$/i.test(k)) return { key: k.toLowerCase(), code: 'Key' + k.toUpperCase(), vk: k.toUpperCase().charCodeAt(0), text: k.toLowerCase() };
  if (/^[0-9]$/.test(k)) return { key: k, code: 'Digit' + k, vk: k.charCodeAt(0), text: k };
  throw new Error('cdp: unknown key ' + k);
}

const mods = (o = {}) => (o.alt ? 1 : 0) | (o.ctrl ? 2 : 0) | (o.meta ? 4 : 0) | (o.shift ? 8 : 0);

export async function launch({ width = 1440, height = 900, scale = 1, timeout = 20000 } = {}) {
  const exe = candidates.find((p) => existsSync(p));
  if (!exe) throw new Error('cdp: no Chrome or Edge found');
  const profile = mkdtempSync(join(tmpdir(), 'nb3-cdp-'));
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--remote-allow-origins=*', ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--mute-audio',
    '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--force-device-scale-factor=1',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
    `--window-size=${width},${height}`, `--user-data-dir=${profile}`, 'about:blank'],
  { windowsHide: true, stdio: 'ignore' });

  const cleanup = async () => {
    try { proc.kill(); } catch {}
    await sleep(400);
    try { rmSync(profile, { recursive: true, force: true }); } catch {}
  };

  try {
    const portFile = join(profile, 'DevToolsActivePort');
    const t0 = Date.now();
    while (!existsSync(portFile)) {
      if (Date.now() - t0 > timeout) throw new Error('cdp: the browser did not start');
      await sleep(100);
    }
    await sleep(150);
    const port = Number(readFileSync(portFile, 'utf8').split('\n')[0]);
    let target = null;
    for (let i = 0; i < 60 && !target; i++) {
      const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).catch(() => []);
      target = list.find((t) => t.type === 'page');
      if (!target) await sleep(100);
    }
    if (!target) throw new Error('cdp: no page target');

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
      ws.addEventListener('open', res, { once: true });
      ws.addEventListener('error', () => rej(new Error('cdp: the socket failed')), { once: true });
    });

    let seq = 0;
    const pending = new Map();
    const listeners = new Map(); // CDP event name -> handlers (b.on)
    const errors = [];
    const logs = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) p.rej(new Error('cdp: ' + m.error.message)); else p.res(m.result);
        return;
      }
      if (m.method && listeners.has(m.method)) for (const fn of [...listeners.get(m.method)]) { try { fn(m.params); } catch {} }
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        errors.push((d.exception && d.exception.description) || d.text || 'exception');
      } else if (m.method === 'Runtime.consoleAPICalled') {
        const text = m.params.args.map((a) => (a.value !== undefined ? String(a.value) : (a.description || a.type))).join(' ');
        (m.params.type === 'error' ? errors : logs).push(text);
      } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
        errors.push(m.params.entry.text + (m.params.entry.url ? ' ' + m.params.entry.url : ''));
      }
    });
    const send = (method, params = {}) => new Promise((res, rej) => {
      const id = ++seq;
      pending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    });

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });

    const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: 'none', buttons: 0, ...extra });

    const b = {
      /** Console errors and uncaught exceptions seen so far. */
      errors,
      /** Other console output seen so far. */
      logs,
      send,
      /** Subscribes to a raw CDP event, e.g. b.on('Fetch.requestPaused', fn). Returns a function that unsubscribes. */
      on(method, fn) {
        if (!listeners.has(method)) listeners.set(method, new Set());
        listeners.get(method).add(fn);
        return () => listeners.get(method).delete(fn);
      },
      sleep,
      async goto(url, { waitFor = null, timeout: t = 15000 } = {}) {
        await send('Page.navigate', { url });
        await b.waitFor('document.readyState === "complete"', t);
        if (waitFor) await b.waitFor(waitFor, t);
      },
      async eval(expression) {
        const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) {
          const d = r.exceptionDetails;
          throw new Error('cdp eval: ' + ((d.exception && d.exception.description) || d.text));
        }
        return r.result.value;
      },
      async waitFor(expression, t = 10000, every = 50) {
        const start = Date.now();
        for (;;) {
          let v = false;
          try { v = await b.eval(`Boolean(${expression})`); } catch { v = false; }
          if (v) return true;
          if (Date.now() - start > t) throw new Error('cdp: timed out waiting for ' + expression);
          await sleep(every);
        }
      },
      async move(x, y, o = {}) { await mouse('mouseMoved', x, y, { modifiers: mods(o) }); },
      async click(x, y, o = {}) {
        const button = o.button || 'left';
        const m = mods(o);
        await mouse('mouseMoved', x, y, { modifiers: m });
        for (let i = 1; i <= (o.count || 1); i++) {
          await mouse('mousePressed', x, y, { button, buttons: BTN[button], clickCount: i, modifiers: m });
          await mouse('mouseReleased', x, y, { button, buttons: 0, clickCount: i, modifiers: m });
        }
      },
      /** Press at the first point, move through the others, release at the last. points = [[x, y], ...] */
      async path(points, o = {}) {
        const button = o.button || 'left';
        const m = mods(o);
        const pause = o.pause === undefined ? 12 : o.pause;
        const [x0, y0] = points[0];
        await mouse('mouseMoved', x0, y0, { modifiers: m });
        await mouse('mousePressed', x0, y0, { button, buttons: BTN[button], clickCount: 1, modifiers: m });
        for (let i = 1; i < points.length; i++) {
          await mouse('mouseMoved', points[i][0], points[i][1], { button, buttons: BTN[button], modifiers: m });
          if (pause) await sleep(pause);
        }
        if (o.hold) await sleep(o.hold);
        const [x1, y1] = points[points.length - 1];
        await mouse('mouseReleased', x1, y1, { button, buttons: 0, clickCount: 1, modifiers: m });
      },
      async drag(x0, y0, x1, y1, o = {}) {
        const steps = o.steps || 12;
        const points = [[x0, y0]];
        for (let i = 1; i <= steps; i++) points.push([x0 + (x1 - x0) * (i / steps), y0 + (y1 - y0) * (i / steps)]);
        await b.path(points, o);
      },
      async wheel(x, y, deltaY, o = {}) { await mouse('mouseWheel', x, y, { deltaX: 0, deltaY, modifiers: mods(o) }); },
      async keyDown(k, o = {}) {
        const i = keyInfo(k);
        const plain = !(o.ctrl || o.alt || o.meta);
        const key = o.shift && /^[a-z]$/.test(i.key) ? i.key.toUpperCase() : i.key;
        const base = { key, code: i.code, windowsVirtualKeyCode: i.vk, nativeVirtualKeyCode: i.vk, modifiers: mods(o) };
        const text = plain && i.text ? (o.shift && /^[a-z]$/.test(i.text) ? i.text.toUpperCase() : i.text) : null;
        await send('Input.dispatchKeyEvent', text ? { type: 'keyDown', ...base, text } : { type: 'rawKeyDown', ...base });
      },
      async keyUp(k, o = {}) {
        const i = keyInfo(k);
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: i.key, code: i.code, windowsVirtualKeyCode: i.vk, nativeVirtualKeyCode: i.vk, modifiers: mods(o) });
      },
      async key(k, o = {}) { await b.keyDown(k, o); await b.keyUp(k, o); },
      /** Types into the focused field. */
      async type(text) { await send('Input.insertText', { text }); },
      async screenshot(file) {
        const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        writeFileSync(resolve(file), Buffer.from(r.data, 'base64'));
        return resolve(file);
      },
      /** { x, y, w, h, cx, cy } of the first element matching the selector, or null. */
      async rect(selector) {
        return b.eval(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
      },
      async clickOn(selector, o = {}) {
        const r = await b.rect(selector);
        if (!r) throw new Error('cdp: no element ' + selector);
        await b.click(r.cx, r.cy, o);
        return r;
      },
      async close() {
        try { ws.close(); } catch {}
        await cleanup();
      },
    };
    return b;
  } catch (e) {
    await cleanup();
    throw e;
  }
}
