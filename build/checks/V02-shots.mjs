// V02-shots.mjs: the LOOK pictures of docs/v0.2/ACCEPTANCE.md, taken in the Playwright test space from the staged site.
// It proves nothing by itself: a person or a checker opens every picture and answers the question of its row.
//
//   NB3_PW=<the test space's pw.mjs> node build/checks/V02-shots.mjs              all of LOOK 1 to 12
//   NB3_PW=<...> node build/checks/V02-shots.mjs LOOK4 LOOK5                     only these
//
// Take the team's browser lock first. The pictures go to NB3_SHOTS or a temporary folder, never into the repository.
// LOOK 12 also deploys V0.1's app/ (commit 027d1f9) as v01/, for the side-by-side. No paid call: nothing has a key.
// Exit code: 2 when the test space cannot be used, 1 when a picture could not be taken, else 0.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, stageSite, shotsDir, sleep } from './v02-lib.mjs';

const PW = process.env.NB3_PW;
const ALL = ['LOOK1', 'LOOK2', 'LOOK3', 'LOOK4', 'LOOK5', 'LOOK6', 'LOOK7', 'LOOK8', 'LOOK9', 'LOOK10', 'LOOK11', 'LOOK12'];
const picked = process.argv.slice(2).map((a) => a.toUpperCase().replace(/[^A-Z0-9]/g, ''));
const want = picked.length ? ALL.filter((l) => picked.includes(l)) : ALL;
if (!PW || !fs.existsSync(PW)) {
  console.log('NOT RUN V02-shots: set NB3_PW to the pw.mjs of the Playwright test space');
  process.exit(2);
}
if (!want.length) {
  console.log('usage: node V02-shots.mjs [LOOK1 ... LOOK12]');
  process.exit(2);
}

// --------------------------------------------------------------------------------------------- stage and deploy

const stage = stageSite();
if (want.includes('LOOK12')) {
  try {
    const out = path.join(stage, 'v01');
    fs.mkdirSync(out);
    const tar = execFileSync('git', ['-C', ROOT, 'archive', '--format=tar', '027d1f9', 'app'], { maxBuffer: 256 * 1024 * 1024 });
    execFileSync('tar', ['-x', '-C', out, '--strip-components=1'], { input: tar });
  } catch (e) {
    console.log('LOOK12: V0.1 could not be taken from git: ' + String(e.message).split('\n')[0]);
  }
}
const dep = spawnSync(process.execPath, [PW, 'deploy', stage], { encoding: 'utf8', timeout: 180000 });
fs.rmSync(stage, { recursive: true, force: true });
if (dep.status !== 0) {
  console.log('NOT RUN V02-shots: the deploy failed: ' + (dep.stderr || dep.stdout).trim().slice(0, 300));
  process.exit(2);
}
const { connect, SITE } = await import(pathToFileURL(PW).href);
const NBS = SITE + '/nano-banana-studio';
const GS = NBS + '/game-studio/index.html';
const S1 = NBS + '/game-studio/samples/sample-01/index.html';

// --------------------------------------------------------------------------------------------- helpers

const WIDE = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const LOW = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true };
const dir = shotsDir();
const taken = [];
const missed = [];
const errors = [];
const browser = await connect();

/** One picture session: a fresh context (fresh storage); fn(page, shot) takes its pictures. */
async function session(name, device, fn) {
  const context = await browser.newContext({ ...device, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${name}: ${String(e)}`));
  const shot = async (suffix) => {
    const file = path.join(dir, `${name}${suffix ? '-' + suffix : ''}.png`);
    await page.screenshot({ path: file, timeout: 120000 });
    taken.push(file);
  };
  try {
    await fn(page, shot);
  } catch (e) {
    missed.push(`${name}: ${String(e.message || e).split('\n')[0].slice(0, 200)}`);
    await shot('failed').catch(() => {});
  } finally {
    await context.close();
  }
}

async function go(page, url, ready, timeout = 60000) {
  const res = await page.goto(url, { waitUntil: 'load', timeout });
  if (res && res.status() >= 400) throw new Error(`${res.status()} ${url.slice(SITE.length)}`);
  if (ready) await page.waitForFunction(ready, null, { timeout });
}
const DATA_READY = () => document.body.dataset.ready === '1';
const press = (page, target, device) => (device.hasTouch ? target.tap() : target.click());

/** The game's frame (in the studio) or the page itself (the sample alone); waits until the game has its picture. */
async function game(page, inStudio, params = '') {
  let f = page.mainFrame();
  if (inStudio) {
    await go(page, GS + '#/p/sample-01', DATA_READY);
    const el = await page.waitForSelector('#gameFrame', { timeout: 30000 });
    f = await el.contentFrame();
    if (params) await f.goto(S1 + params, { waitUntil: 'load', timeout: 120000 });
  } else await go(page, S1 + params);
  await f.waitForFunction(() => window.__game && !['loading'].includes(window.__game.state().phase), null, { timeout: 120000 });
  if (await f.evaluate(() => window.__game.state().phase === 'failed')) throw new Error('the game says failed');
  await sleep(1500);
  return f;
}
const state = (f) => f.evaluate(() => window.__game.state());
// a finished turn, or the win has begun (busy stays true through the win)
const idle = (f) => f.waitForFunction(() => { const s = window.__game.state(); return !s.busy || s.phase === 'win' || s.phase === 'card'; }, null, { timeout: 60000 });
/** Presses Hint twice (show, then turn) until done(state); gives up after 80 turns. */
async function hints(page, f, device, done) {
  for (let i = 0; i < 80; i++) {
    const st = await state(f);
    if (done(st)) return st;
    if (st.phase === 'intro') await press(page, f.locator('#tiles button.tile').first(), device);
    else if (st.phase !== 'play') { await sleep(500); continue; }
    else {
      await press(page, f.locator('#btnHint'), device);
      await idle(f);
      await press(page, f.locator('#btnHint'), device);
    }
    await idle(f).catch(() => {});
  }
  return state(f);
}
const card = (f) => f.waitForFunction(() => window.__game.state().phase === 'card', null, { timeout: 120000 });

// --------------------------------------------------------------------------------------------- the pictures

const SHOTS = {
  async LOOK1() {
    await session('LOOK1-chooser-wide-rest', WIDE, async (page, shot) => {
      await go(page, NBS + '/index.html', DATA_READY);
      await page.waitForFunction(() => document.body.dataset.preview === 'done', null, { timeout: 15000 }).catch(() => {});
      await page.mouse.move(8, 8);
      await sleep(1500);
      await shot('');
    });
  },
  async LOOK2() {
    await session('LOOK2-chooser-wide', WIDE, async (page, shot) => {
      await go(page, NBS + '/index.html', DATA_READY);
      await page.waitForFunction(() => document.body.dataset.preview === 'done', null, { timeout: 15000 }).catch(() => {});
      await page.hover('a.card[data-studio="game"] .cube__room');
      await sleep(2500);
      await shot('game-hovered');
      await page.mouse.move(8, 8);
      await sleep(1500);
      await page.keyboard.press('Tab');
      await sleep(2500);
      await shot('image-focused');
    });
  },
  async LOOK3() {
    for (const [size, device] of [['phone', PHONE], ['low', LOW]]) {
      await session('LOOK3-chooser-' + size, device, async (page, shot) => {
        await go(page, NBS + '/index.html', DATA_READY);
        await page.waitForFunction(() => document.body.dataset.preview === 'done', null, { timeout: 15000 }).catch(() => {});
        await sleep(1500);
        await shot('');
      });
    }
  },
  async LOOK4() {
    for (const [size, device] of [['wide', WIDE], ['phone', PHONE]]) {
      await session('LOOK4-title-in-studio-' + size, device, async (page, shot) => {
        await game(page, true);
        await sleep(2000);
        await shot('');
      });
    }
  },
  async LOOK5() {
    await session('LOOK5-level3-half-wide-in-studio', WIDE, async (page, shot) => {
      const f = await game(page, true, '?level=3&mute=1');
      const st = await hints(page, f, WIDE, (x) => x.turns >= 9);
      await sleep(1500);
      console.log(`LOOK5: level ${st.level}, ${st.turns} turns, trail ${st.trail?.tiles?.length} tiles`);
      await shot('');
    });
  },
  async LOOK6() {
    await session('LOOK6-level5-start-wide', WIDE, async (page, shot) => {
      await game(page, false, '?level=5&mute=1');
      await sleep(1500);
      await shot('');
    });
  },
  async LOOK7() {
    await session('LOOK7-level4-won-wide', WIDE, async (page, shot) => {
      const f = await game(page, false, '?level=4&mute=1');
      await hints(page, f, WIDE, (x) => x.phase === 'win' || x.phase === 'card');
      await f.waitForFunction(() => window.__game.state().marks?.arrive, null, { timeout: 180000 });
      await sleep(400);
      await shot('nuts-falling');
      await card(f);
      await sleep(1500);
      await shot('card');
    });
  },
  async LOOK8() {
    for (const n of [6, 7, 8]) {
      await session(`LOOK8-level${n}-start-wide`, WIDE, async (page, shot) => {
        await game(page, false, `?level=${n}&mute=1`);
        await sleep(1500);
        await shot('');
      });
    }
  },
  async LOOK9() {
    await session('LOOK9-level5-phone-in-studio', PHONE, async (page, shot) => {
      await game(page, true, '?level=5&mute=1');
      await sleep(1500);
      await shot('');
    });
  },
  async LOOK10() {
    for (const [size, device] of [['phone', PHONE], ['low', LOW]]) {
      await session('LOOK10-card-' + size, device, async (page, shot) => {
        const f = await game(page, false, '?level=2&anim=0&mute=1');
        await hints(page, f, device, (x) => x.phase === 'win' || x.phase === 'card');
        await card(f);
        await sleep(1500);
        await shot('');
      });
    }
    for (const [size, device] of [['wide', WIDE], ['phone', PHONE]]) {
      await session('LOOK10-map-' + size, device, async (page, shot) => {
        const f = await game(page, false, '?level=2&anim=0&mute=1');
        await hints(page, f, device, (x) => x.phase === 'win' || x.phase === 'card');
        await card(f);
        await go(page, S1 + '?mute=1');
        await page.waitForFunction(() => window.__game?.state().phase === 'title', null, { timeout: 120000 });
        await press(page, page.locator('#btnLevels'), device);
        await page.waitForFunction(() => window.__game.state().phase === 'map', null, { timeout: 30000 });
        await sleep(1500);
        await shot('');
      });
    }
    await session('LOOK10-ending-wide', WIDE, async (page, shot) => {
      await go(page, S1 + '?mute=1');
      await page.evaluate(() => localStorage.setItem('nb3.game.sample-01', JSON.stringify({ v: 1, stars: [3, 3, 3, 3, 3, 3, 3, 0], last: 8, sfx: true, music: true, wind: true })));
      const f = await game(page, false, '?level=8&anim=0&mute=1');
      await hints(page, f, WIDE, (x) => x.phase === 'win' || x.phase === 'card');
      await card(f);
      await page.locator('#btnNext').click();
      await page.waitForFunction(() => window.__game.state().phase === 'end', null, { timeout: 30000 });
      await sleep(1500);
      await shot('');
    });
  },
  async LOOK11() {
    for (const [size, device] of [['wide', WIDE], ['phone', PHONE]]) {
      await session('LOOK11-studio-' + size, device, async (page, shot) => {
        await go(page, GS, DATA_READY);
        await sleep(800);
        await shot('1-projects');
        await press(page, page.locator('.pcard[data-id="new"]'), device);
        await page.waitForFunction(() => document.body.dataset.screen === 'project');
        await sleep(800);
        await shot('2-own-project');
        await go(page, GS + '#/p/sample-01', DATA_READY);
        await page.waitForFunction(() => { const e = document.querySelector('#gameLoading'); return !e || !e.getClientRects().length; }, null, { timeout: 120000 }).catch(() => {});
        await sleep(1500);
        await shot('3-sample');
        await press(page, page.locator(device.hasTouch ? '#barAssets' : '#tabAssets'), device);
        await sleep(2500);
        await shot('4-assets');
        await press(page, page.locator('#keyBtn'), device);
        await page.waitForSelector('#modalRoot [role="dialog"], #modalRoot dialog');
        await sleep(800);
        await shot('5-key-dialog');
      });
    }
  },
  async LOOK12() {
    for (const [which, url] of [['v01', SITE + '/v01/index.html'], ['v02', NBS + '/image-studio/index.html']]) {
      await session('LOOK12-image-studio-' + which, WIDE, async (page, shot) => {
        await go(page, url, DATA_READY, 180000);
        await sleep(3000);
        await shot('1-first');
        await page.locator('[data-act="open-menu"]').click();
        await page.getByText(/^Samples/).first().click();
        await page.waitForSelector('.samples__card');
        await sleep(1500);
        await shot('3-samples-dialog');
        await page.locator('.samples__card[data-sample="night-city"]').click();
        await page.waitForFunction(() => window.__nb3?.store.state.doc?.name === 'Night city' && !window.__nb3.store.state.busy, null, { timeout: 180000 });
        await sleep(3000);
        await shot('2-sample');
      });
    }
  },
};

try {
  for (const look of want) await SHOTS[look]();
} finally {
  await browser.close();
}
console.log('pictures:');
for (const f of taken) console.log('  ' + f);
console.log(`console errors: ${errors.length}`);
for (const e of [...new Set(errors)].slice(0, 30)) console.log('  ' + e.slice(0, 300));
if (missed.length) {
  console.log('not taken:');
  for (const m of missed) console.log('  ' + m);
}
console.log(`RESULT V02-shots: ${taken.filter((f) => !f.endsWith('-failed.png')).length} pictures, ${missed.length} sessions failed (${want.join(' ')})`);
process.exitCode = missed.length ? 1 : 0;
