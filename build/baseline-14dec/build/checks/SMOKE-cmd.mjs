// SMOKE-cmd.mjs - sends one command to the running SMOKE-run.mjs and prints its answer.
//   node build/checks/SMOKE-cmd.mjs <name> ['{"json":"args"}'] [timeoutSeconds]
// The runner owns the hidden studio server and the hidden Chrome; this only drops a file into SMOKE-inbox/ and waits
// for the matching file in SMOKE-outbox/.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const INBOX = join(HERE, 'SMOKE-inbox');
const OUTBOX = join(HERE, 'SMOKE-outbox');
mkdirSync(INBOX, { recursive: true });
mkdirSync(OUTBOX, { recursive: true });

const name = process.argv[2];
if (!name) { console.error('usage: SMOKE-cmd.mjs <name> [json] [timeoutSeconds]'); process.exit(2); }
let args = {};
if (process.argv[3]) {
  try { args = JSON.parse(process.argv[3]); } catch (e) { console.error('bad JSON args: ' + e.message); process.exit(2); }
}
const timeout = Number(process.argv[4] || 300) * 1000;
const id = Date.now() + '-' + name;
writeFileSync(join(INBOX, id + '.json'), JSON.stringify({ name, args }));
const out = join(OUTBOX, id + '.json');
const t0 = Date.now();
while (!existsSync(out)) {
  if (Date.now() - t0 > timeout) { console.error('timed out waiting for the runner (' + id + ')'); process.exit(3); }
  await new Promise((r) => setTimeout(r, 300));
}
await new Promise((r) => setTimeout(r, 150));
const text = readFileSync(out, 'utf8');
rmSync(out, { force: true });
console.log(text);
