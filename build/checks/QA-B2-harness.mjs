// QA-B2-harness.mjs — the dialog states that need a failure or many rows, through app/dev/ui-test.html (mock actions,
// nothing is sent anywhere), plus the empty state of the real studio.
import { launch, startServer, shot, log, sleep, BASE, callLogLines } from './QA-B2-lib.mjs';

const before = callLogLines();
const srv = await startServer();
const cases = [
  [1440, 900, 'dialog=split&phase=partial', 'X-01-split-partial'],
  [1440, 900, 'dialog=split&phase=stopped', 'X-02-split-stopped-402'],
  [1440, 900, 'dialog=split&phase=plate', 'X-03-split-plate-failed'],
  [1280, 720, 'dialog=rebuild&changes=9', 'X-04-rebuild-9-rows-1280'],
  [1440, 900, 'dialog=rebuild&changes=he', 'X-05-rebuild-hebrew'],
  [1440, 900, 'dialog=rebuild&changes=0', 'X-06-rebuild-nothing-moved'],
  [1440, 900, 'state=empty&previous=Paper%20theatre', 'X-07-empty-with-way-back'],
  [1040, 700, 'select=3&previous=Paper%20theatre', 'X-08-1040-selected'],
];
try {
  for (const [w, h, q, name] of cases) {
    const b = await launch(w, h, { statusKey: false });
    try {
      await b.goto(BASE + '/dev/ui-test.html?' + q, { timeout: 20000 });
      await b.waitFor('document.body.dataset.ready === "1" || document.documentElement.dataset.ready === "1"', 15000).catch(() => {});
      await sleep(1500);
      const info = await b.eval(`(() => { const m = document.querySelector('.modal'); return m ? m.innerText.replace(/\\n+/g, ' / ') : document.title; })()`);
      log(name, await shot(b, name), info, 'errors', b.errors.slice(0, 3));
    } finally {
      await b.close();
    }
  }
  // the real studio's empty state (the demo fails to load: #nodemo makes the fake answer 404)
  const b = await launch(1440, 900);
  try {
    await b.goto(BASE + '/?fresh=1#nodemo', { waitFor: 'document.body.dataset.ready === "1"', timeout: 20000 });
    await sleep(1200);
    log('X-09', await shot(b, 'X-09-real-empty-state'));
  } finally {
    await b.close();
  }
} finally {
  await srv.stop();
  log('harness: calls.jsonl lines', callLogLines(), '(before', before + ')');
}
