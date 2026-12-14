// build/tools/lock.mjs
// One check lock for all workers: the folder build/.checklock holding owner.txt ("<who> <ISO time>").
//   take <who> [--no-wait]   exit 0 taken | 3 held (--no-wait) | 2 still held after 9 min
//   beat <who>               rewrite owner.txt with a new time (only if it is yours); exit 4 if not
//   release <who>            remove the folder if it is yours; exit 4 (NOT YOURS) otherwise
//   status                   FREE | HELD by <owner> since <time>
// A lock whose owner.txt is older than 45 minutes is stale and is removed by take.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const LOCK = path.join(root, 'build', '.checklock');
const OWNER = path.join(LOCK, 'owner.txt');
const STALE_MS = 45 * 60 * 1000;
const POLL_MS = 15 * 1000;
const WAIT_MS = 9 * 60 * 1000;

const [cmd, who, flag] = process.argv.slice(2);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Returns { owner, time, mtimeMs } for a held lock, or null when the lock folder is absent.
function readLock() {
  try {
    if (!fs.existsSync(LOCK)) return null;
  } catch {
    return null;
  }
  try {
    const text = fs.readFileSync(OWNER, 'utf8').trim();
    const mtimeMs = fs.statSync(OWNER).mtimeMs;
    const i = text.lastIndexOf(' ');
    if (!text || i < 0) return { owner: text || 'unknown', time: '', mtimeMs };
    return { owner: text.slice(0, i), time: text.slice(i + 1), mtimeMs };
  } catch {
    // folder made but owner.txt not written (yet): use the folder time
    try {
      const mtimeMs = fs.statSync(LOCK).mtimeMs;
      return { owner: 'unknown', time: new Date(mtimeMs).toISOString(), mtimeMs };
    } catch {
      return null;
    }
  }
}

function writeOwner(name) {
  fs.writeFileSync(OWNER, `${name} ${new Date().toISOString()}`, 'utf8');
}

function tryMakeLock(name) {
  try {
    fs.mkdirSync(LOCK);
  } catch (e) {
    if (e.code === 'EEXIST') return false;
    throw e;
  }
  writeOwner(name);
  return true;
}

function removeLock() {
  fs.rmSync(LOCK, { recursive: true, force: true });
}

async function take(name, noWait) {
  const deadline = Date.now() + WAIT_MS;
  let announced = false;
  for (;;) {
    if (tryMakeLock(name)) {
      console.log(`LOCK TAKEN by ${name}`);
      return 0;
    }
    const cur = readLock();
    if (!cur) continue; // the folder vanished in between: try again at once
    if (Date.now() - cur.mtimeMs > STALE_MS) {
      removeLock();
      console.log(`STALE LOCK of ${cur.owner} REMOVED`);
      continue;
    }
    if (!announced) {
      console.log(`LOCK HELD by ${cur.owner} since ${cur.time}`);
      announced = true;
    }
    if (noWait) return 3;
    if (Date.now() >= deadline) {
      console.log('STILL HELD');
      return 2;
    }
    await sleep(POLL_MS);
  }
}

function beat(name) {
  const cur = readLock();
  if (!cur || cur.owner !== name) {
    console.log('NOT YOURS');
    return 4;
  }
  writeOwner(name);
  console.log(`BEAT by ${name}`);
  return 0;
}

function release(name) {
  const cur = readLock();
  if (!cur || cur.owner !== name) {
    console.log('NOT YOURS');
    return 4;
  }
  removeLock();
  console.log('LOCK RELEASED');
  return 0;
}

function status() {
  const cur = readLock();
  if (!cur) {
    console.log('FREE');
    return 0;
  }
  console.log(`HELD by ${cur.owner} since ${cur.time}`);
  return 0;
}

function usage() {
  console.log('usage: node build/tools/lock.mjs take|beat|release <who> [--no-wait]  |  status');
  return 1;
}

async function main() {
  switch (cmd) {
    case 'take':
      return who ? take(who, flag === '--no-wait') : usage();
    case 'beat':
      return who ? beat(who) : usage();
    case 'release':
      return who ? release(who) : usage();
    case 'status':
      return status();
    default:
      return usage();
  }
}

process.exitCode = await main();
