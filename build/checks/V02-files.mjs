// V02-files.mjs: the pictures, the words around the product and the secrets (docs/v0.2/ACCEPTANCE.md: ART 1 to 4 and
// 10, DOC 1 to 7, SAFE 7; DESIGN.md section 4). No browser; ART 4 decodes the sprites with ffmpeg.
//
//   node build/checks/V02-files.mjs
//   KAVANA_TOOL=<path to the Kavana tool's kavana.mjs> node build/checks/V02-files.mjs    (for DOC 7)
//
// It only reads the checkout (DOC 7 runs the Kavana tool on a copy). No .env file is ever opened. Found secrets are
// printed shortened. ART 5 is the art job's measurement and ART 6 to 9 are LOOK points. Exit: FAIL 1, NOT RUN 2, else 0.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, fromRoot, has, read, git, walk, suite } from './v02-lib.mjs';

const V01 = '027d1f9'; // the commit of V0.1
const NBS = 'nano-banana-studio';
const S1 = `${NBS}/game-studio/samples/sample-01`;
const ART = `${S1}/art`;
const CUBE = `${NBS}/art`;
const CARD = `${NBS}/game-studio/art/card-sample-01.webp`;
const PICTURE = /\.(webp|png|jpe?g|gif|svg)$/i;

const s = suite('V02-files', {
  ids: {
    'ART 1': 'every picture DESIGN 4 names exists at its size, or its fallback of 4.4 is written in the manifest or the art table',
    'ART 2': 'manifest.json has the agreed shape, lists every picture of its folder once, sizes match the files',
    'ART 3': "the sample's art/ is under 4 MB; tiles are 512x512",
    'ART 4': 'sprites have real transparency: all four corners clear',
    'ART 10': 'the Sample 01 card is there, 960x600',
    'DOC 1': 'README: titled V0.2; links to the chooser, the tutorial and Sample 01; every relative link leads to a file',
    'DOC 2': 'README roadmap: the four phases in order',
    'DOC 3': 'it says honestly what the Game Studio does not do yet',
    'DOC 4': 'the version is 0.2 wherever it is named as current; no 0.2.1, no 0.3',
    'DOC 5': 'Research/ is there, in English: the seven files',
    'DOC 6': 'the docs that name app/ as the studio folder are renewed; history files are left alone',
    'DOC 7': 'Kavana: 0 errors, the review passed, the source changed before the code',
    'SAFE 7': 'no key, private path, mail address or machine name in any file changed in v0.2',
  },
});

// ------------------------------------------------------------------------------------------------ pictures

/** { w, h, alpha } from the file's own header. */
function info(file) {
  const d = fs.readFileSync(file);
  if (d.toString('latin1', 0, 4) === 'RIFF' && d.toString('latin1', 8, 12) === 'WEBP') {
    const kind = d.toString('latin1', 12, 16);
    if (kind === 'VP8 ') return { w: d.readUInt16LE(26) & 0x3fff, h: d.readUInt16LE(28) & 0x3fff, alpha: false };
    if (kind === 'VP8L') { const v = d.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >>> 14) & 0x3fff) + 1, alpha: Boolean((v >>> 28) & 1) }; }
    if (kind === 'VP8X') return { w: d.readUIntLE(24, 3) + 1, h: d.readUIntLE(27, 3) + 1, alpha: Boolean(d[20] & 0x10) };
    return null;
  }
  if (d.readUInt32BE(0) === 0x89504e47) return { w: d.readUInt32BE(16), h: d.readUInt32BE(20), alpha: d[25] === 4 || d[25] === 6 };
  if (d.toString('latin1', 0, 3) === 'GIF') return { w: d.readUInt16LE(6), h: d.readUInt16LE(8), alpha: true };
  if (d[0] === 0xff && d[1] === 0xd8) {
    for (let i = 2; i + 9 < d.length;) {
      if (d[i] !== 0xff) { i++; continue; }
      const m = d[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: d.readUInt16BE(i + 7), h: d.readUInt16BE(i + 5), alpha: false };
      i += 2 + (m === 0xd8 || (m >= 0xd0 && m <= 0xd9) ? 0 : d.readUInt16BE(i + 2));
    }
    return null;
  }
  const text = d.toString('utf8', 0, 2000);
  if (text.includes('<svg')) {
    const box = /viewBox\s*=\s*["']\s*[\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(text);
    const w = /<svg[^>]*\swidth\s*=\s*["']([\d.]+)/.exec(text);
    const h = /<svg[^>]*\sheight\s*=\s*["']([\d.]+)/.exec(text);
    return { w: Number(w?.[1] ?? box?.[1]), h: Number(h?.[1] ?? box?.[2]), alpha: true };
  }
  return null;
}
const sizeOf = (rel) => (has(rel) ? info(fromRoot(rel)) : null);
const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
const tileSet = (theme, ls) => [...range(7).map((i) => `${theme}-i${i}.webp`), ...range(ls).map((i) => `${theme}-l${i}.webp`)];
const POSES = ['michael-run-a.webp', 'michael-run-b.webp', 'michael-cheer.webp', 'michael-eager.webp'];

function art1() {
  const table = [ART, `${S1}/js/art.js`, `${ART}/manifest.json`];
  const written = [table[1], table[2]].filter(has).map(read).join('\n');
  const has4 = (re) => re.test(written);
  const problems = [];
  const fallbacks = [];
  const want = (rel, ok, wanted, fallback) => {
    const at = sizeOf(rel);
    if (!at) {
      if (fallback && fallback.written) fallbacks.push(`${rel} (${fallback.name})`);
      else problems.push(`${rel} missing${fallback ? `; its fallback (${fallback.name}) is not written in js/art.js or the manifest` : ''}`);
    } else if (!ok(at)) problems.push(`${rel} is ${at.w}x${at.h}, wanted ${wanted}`);
  };
  const exactly = (w, h) => [(a) => a.w === w && a.h === h, `${w}x${h}`];
  const tint = (colour) => ({ name: 'tint ' + colour, written: has4(new RegExp(colour.slice(1), 'i')) });

  for (const f of [...tileSet('meadow', 11), ...range(4).map((i) => `meadow-g${i}.webp`)]) want(`${ART}/${f}`, ...exactly(512, 512));
  want(`${ART}/sheet-meadow.webp`, ...exactly(1360, 765));
  want(`${ART}/michael-sit.webp`, (a) => a.h === 512, '512 high');
  const sitOnly = { name: 'sit alone, hopping', written: has4(/michael-sit/) };
  // LEDGER G7: the five pictures share one pixel scale, so `eager`, standing tall, may be up to 560 high; the others 512
  for (const f of POSES) {
    const high = f === 'michael-eager.webp' ? 560 : 512;
    want(`${ART}/${f}`, (a) => a.h <= high, `up to ${high} high`, sitOnly);
  }
  want(`${ART}/tree.webp`, (a) => a.h === 768, '768 high');
  for (const f of ['acorn.webp', 'hazelnut.webp', 'roots.webp']) want(`${ART}/${f}`, (a) => Math.max(a.w, a.h) === 256, '256 on the long side');
  want(`${ART}/bridge.webp`, ...exactly(512, 205), { name: '9 planks drawn in code', written: has4(/bridge/i) && has4(/code/i) });
  want(`${ART}/bg-meadow.webp`, (a) => a.w === 2048, '2048 wide', { name: '#5E8A3C with the ground tile', written: has4(/5E8A3C/i) });
  for (const [theme, colour] of [['autumn', '#FFD9A0'], ['night', '#7F96D6']]) {
    const fb = tint(colour);
    const full = tileSet(theme, 8).every((f) => has(`${ART}/${f}`));
    if (full) for (const f of tileSet(theme, 8)) want(`${ART}/${f}`, ...exactly(512, 512));
    else if (fb.written) fallbacks.push(`${theme} tiles (${fb.name})`);
    else problems.push(`${theme} tiles incomplete and the tint ${colour} is not written in js/art.js or the manifest`);
    want(`${ART}/sheet-${theme}.webp`, (a) => Math.abs(a.w / a.h - 16 / 9) < 0.01, '16:9', full ? null : fb);
    want(`${ART}/bg-${theme}.webp`, (a) => Math.abs(a.w / a.h - 1.5) < 0.01, '3:2', fb);
  }
  want(`${CUBE}/box-back.webp`, ...exactly(864, 864));
  for (const f of ['box-clouds.webp', 'box-lighthouse.webp', 'box-boat.webp']) want(`${CUBE}/${f}`, () => true, 'there');
  for (const f of ['cube-i1.webp', 'cube-i2.webp', 'cube-l1.webp', 'cube-l2.webp', 'cube-l3.webp', 'cube-ground-a.webp']) want(`${CUBE}/${f}`, ...exactly(256, 256));
  want(`${CUBE}/cube-ground.webp`, ...exactly(512, 512));
  want(`${CUBE}/cube-squirrel.webp`, (a) => a.h === 360, '360 high');
  want(`${CUBE}/cube-tree.webp`, (a) => a.h === 520, '520 high');
  // a table that points at a file that is not there is not a fallback in force
  if (has(`${S1}/js/art.js`)) {
    const named = [...new Set(read(`${S1}/js/art.js`).match(/[\w-]+\.webp/g) || [])];
    const gone = named.filter((f) => !has(`${ART}/${f}`) && !has(`${CUBE}/${f}`));
    if (gone.length) problems.push('js/art.js names missing files: ' + gone.join(', '));
  }
  if (!has(CARD)) s.notRun('ART 1', 'the card picture', 'card-sample-01.webp is taken when the game is finished (PLAN decision 8)');
  s.ok('ART 1', 'every file at its size or its fallback written', !problems.length, problems.slice(0, 12));
  if (fallbacks.length) s.note('ART 1: fallbacks in force: ' + fallbacks.join('; '));
}

function art2and3() {
  const files = walk(fromRoot(ART));
  const pictures = files.filter((f) => PICTURE.test(f));
  const manifest = `${ART}/manifest.json`;
  if (!has(manifest)) s.ok('ART 2', 'manifest.json is there', false, 'missing: ' + manifest);
  else {
    let m = null;
    try { m = JSON.parse(read(manifest)); } catch (e) { s.ok('ART 2', 'manifest.json is valid JSON', false, String(e.message)); }
    if (m) {
      const items = Array.isArray(m.items) ? m.items : [];
      s.ok('ART 2', 'shape {v: 1, items: [...]}', m.v === 1 && items.length > 0, { v: m.v, items: items.length });
      const keys = JSON.stringify(['file', 'group', 'height', 'made', 'name', 'prompt', 'width']);
      const bad = [];
      for (const i of items) {
        const why = [];
        if (JSON.stringify(Object.keys(i || {}).sort()) !== keys) why.push('keys ' + Object.keys(i || {}).join(','));
        if (typeof i?.name !== 'string' || !i.name.trim()) why.push('name');
        if (!['Tiles', 'Michael', 'Things', 'Forest'].includes(i?.group)) why.push('group ' + i?.group);
        if (!['nano-banana-3', 'code'].includes(i?.made)) why.push('made ' + i?.made);
        if (i?.made === 'nano-banana-3' && !(typeof i.prompt === 'string' && i.prompt.trim())) why.push('no prompt');
        if (i?.made === 'code' && i.prompt !== null) why.push('a code-made piece with a prompt');
        if (typeof i?.file !== 'string' || /[\\/]/.test(i.file)) why.push('file must be a plain file name');
        else {
          const at = sizeOf(`${ART}/${i.file}`);
          if (!at) why.push('no such picture');
          else if (at.w !== i.width || at.h !== i.height) why.push(`says ${i.width}x${i.height}, is ${at.w}x${at.h}`);
        }
        // each value as it is (not as JSON, where a line break after a colon would look like a drive letter)
        if (Object.values(i || {}).some((v) => typeof v === 'string' && /\$\s?\d|\b[A-Za-z]:\\(?=\w)|\/home\/|\/tmp\//.test(v))) why.push('a cost or a path of the machine');
        if (why.length) bad.push(`${i?.file}: ${why.join(', ')}`);
      }
      s.ok('ART 2', 'every item: the seven fields, a known group and maker, prompt, true size', !bad.length, bad.slice(0, 8));
      const listed = items.map((i) => i?.file);
      const lacking = pictures.filter((f) => !listed.includes(f));
      const twice = [...new Set(listed.filter((f, k) => listed.indexOf(f) !== k))];
      s.ok('ART 2', `every picture of the folder listed once (${pictures.length} files)`, !lacking.length && !twice.length, { lacking: lacking.slice(0, 8), count: lacking.length, twice });
    }
  }
  if (!pictures.length) { s.ok('ART 3', "the sample's art/ has pictures", false, 'missing: ' + ART); return; }
  const total = files.reduce((n, f) => n + fs.statSync(fromRoot(ART, f)).size, 0);
  s.ok('ART 3', `art/ is under 4 MB (now ${(total / 1048576).toFixed(2)} MiB)`, total < 4 * 1048576, total);
  const tiles = pictures.filter((f) => /^(meadow|autumn|night)-[ilg]\d+\./.test(f));
  const wrong = tiles.filter((f) => { const a = sizeOf(`${ART}/${f}`); return !a || a.w !== 512 || a.h !== 512; });
  s.ok('ART 3', `all ${tiles.length} tiles are 512x512`, tiles.length > 0 && !wrong.length, wrong.slice(0, 8));
}

function art4() {
  const sprites = [
    ...['michael-sit.webp', ...POSES, 'tree.webp', 'acorn.webp', 'hazelnut.webp', 'roots.webp', 'bridge.webp'].map((f) => `${ART}/${f}`),
    ...['box-clouds.webp', 'box-lighthouse.webp', 'box-boat.webp', 'cube-squirrel.webp', 'cube-tree.webp'].map((f) => `${CUBE}/${f}`),
  ];
  const present = sprites.filter(has);
  if (!present.length) { s.ok('ART 4', 'the sprites are there', false, 'no sprite file yet'); return; }
  if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status !== 0) { s.notRun('ART 4', 'corners', 'ffmpeg is not on this machine'); return; }
  const bad = [];
  for (const rel of present) {
    const at = sizeOf(rel);
    const r = spawnSync('ffmpeg', ['-v', 'error', '-i', fromRoot(rel), '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 256 * 1024 * 1024 });
    const raw = r.stdout;
    if (!at || r.status !== 0 || raw.length !== at.w * at.h * 4) { bad.push(`${rel}: could not be decoded`); continue; }
    const alpha = (x, y) => raw[(y * at.w + x) * 4 + 3];
    const corners = [alpha(0, 0), alpha(at.w - 1, 0), alpha(0, at.h - 1), alpha(at.w - 1, at.h - 1)];
    if (corners.some((c) => c >= 16)) bad.push(`${rel}: corner alpha ${corners.join(', ')}`);
  }
  s.ok('ART 4', `the four corners of all ${present.length} sprites are clear`, !bad.length, bad);
  const lacking = sprites.filter((f) => !has(f));
  if (lacking.length) s.note(`ART 4: not there, so not looked at (ART 1 judges them): ${lacking.join(', ')}`);
}

function art10() {
  if (!has(CARD)) { s.notRun('ART 10', 'the card', 'card-sample-01.webp is taken when the game is finished (PLAN decision 8)'); return; }
  const a = sizeOf(CARD);
  s.ok('ART 10', 'the card is 960x600', Boolean(a) && a.w === 960 && a.h === 600, a);
}

// ------------------------------------------------------------------------------------------------ words

const readme = () => (has('README.md') ? read('README.md') : '');
const links = (md) => {
  const out = [];
  for (const m of md.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) out.push(m[1]);
  for (const m of md.matchAll(/<(?:a|img)\b[^>]*?\b(?:href|src)\s*=\s*["']([^"']+)["']/gi)) out.push(m[1]);
  for (const m of md.matchAll(/^\s*\[[^\]]+\]:\s*<?([^\s>]+)>?/gm)) out.push(m[1]);
  return out;
};

function doc1() {
  const md = readme();
  if (!md) { s.ok('DOC 1', 'README.md is there', false, 'missing'); return; }
  const heading = /^#\s+(.*)$/m.exec(md)?.[1] ?? /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(md)?.[1] ?? '';
  s.ok('DOC 1', 'the title says V0.2', /\bV?0\.2\b/i.test(heading) && !/\b0\.2\.\d/.test(heading), heading.trim());
  const all = links(md);
  const path_ = (u) => u.split(/[?#]/)[0];
  s.ok('DOC 1', 'a link to the chooser', all.some((u) => /(^|\/)nano-banana-studio\/?(index\.html)?$/.test(path_(u))), all.slice(0, 12));
  s.ok('DOC 1', "a link to the Image Studio's tutorial", all.some((u) => /image-studio\/tutorial\.html/.test(u)), all.slice(0, 12));
  s.ok('DOC 1', 'a link to Sample 01', all.some((u) => /game-studio\/(#\/p\/sample-01|samples\/sample-01\/?(index\.html)?)/.test(u)), all.slice(0, 12));
  let repo = '';
  try { repo = git(['remote', 'get-url', 'origin']).trim().replace(/\.git$/, '').split(/[/:]/).pop(); } catch { /* none */ }
  const dead = [];
  const folders = [];
  for (const u of all) {
    let rel = null;
    if (/^(https?:)?\/\//i.test(u)) {
      const m = /^https?:\/\/[^/]+\.github\.io\/([^/?#]+)\/?(.*)$/i.exec(u);
      if (m && repo && m[1].toLowerCase() === repo.toLowerCase()) rel = m[2].split(/[?#]/)[0];
      else continue;
      if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    } else if (/^[a-z][\w+.-]*:|^#/i.test(u)) continue;
    else rel = decodeURIComponent(path_(u)).replace(/^\.\//, '');
    if (!rel) continue;
    const full = fromRoot(rel);
    if (!full.startsWith(ROOT) || !fs.existsSync(full)) dead.push(u);
    else if (fs.statSync(full).isDirectory()) folders.push(u);
  }
  s.ok('DOC 1', 'every relative link leads to a file', all.length > 0 && !dead.length, dead);
  if (folders.length) s.note('DOC 1: links to folders (they exist): ' + folders.join(', '));
}

function doc2() {
  const md = readme();
  const start = /^(#{1,4})\s+.*road\s?map.*$/im.exec(md);
  if (!start) { s.ok('DOC 2', 'the README has a Roadmap heading', false, 'none'); return; }
  const rest = md.slice(start.index + start[0].length);
  const end = new RegExp(`^#{1,${start[1].length}}\\s`, 'm').exec(rest);
  const section = end ? rest.slice(0, end.index) : rest;
  const blocks = [];
  for (const line of section.split(/\r?\n/)) {
    if (/^\s{0,3}(\d+[.)]|[-*+])\s|^\|/.test(line) || /^#{2,6}\s/.test(line)) blocks.push(line);
    else if (blocks.length && line.trim()) blocks[blocks.length - 1] += ' ' + line.trim();
  }
  const phases = [
    ['1 Image Studio, done', (t) => /image studio/i.test(t) && /\bdone\b|complete|finished|✓|✅/i.test(t)],
    ['2 Game Studio, now', (t) => /game studio/i.test(t) && /\bnow\b|current|in progress|this version|\b0\.2\b|ongoing/i.test(t)],
    ['3 a server with a login, not on GitHub', (t) => /server/i.test(t) && /log[ -]?in|sign[ -]?in|account/i.test(t) && /(not|n't|off)\b[^.]{0,60}github|github[^.]{0,30}(not|no longer)/i.test(t)],
    ['4 a paid service (SaaS) in a separate private repository', (t) => /saas|paid service/i.test(t) && /private/i.test(t) && /repositor/i.test(t)],
  ];
  let from = 0;
  for (const [name, is] of phases) {
    const k = blocks.findIndex((t, i) => i >= from && is(t));
    s.ok('DOC 2', `phase ${name}, after the one before`, k >= 0, blocks.map((b) => b.slice(0, 90)));
    if (k >= 0) from = k + 1;
  }
}

function doc3() {
  const md = readme();
  const sentences = md.split(/(?<=[.!?])\s+|\n\s*\n|\n(?=\s*[-*|#])/).map((t) => t.replace(/\s+/g, ' ').trim());
  const honest = sentences.filter((t) => /(\bnot\b|n't\b)[^.]{0,80}\b(yet|ready|built)\b|\bnot ready\b|\bcomes? later\b|\bcoming later\b|\bcome next\b/i.test(t) &&
    /chat|build|mak(e|ing)\b|generat|your own game/i.test(t));
  s.ok('DOC 3', 'the README says that building games from chat is not there yet', /game studio/i.test(md) && honest.length > 0, md ? 'no such sentence' : 'no README');
  if (honest.length) s.note('DOC 3: found: ' + honest[0].slice(0, 160));
}

function textFiles() {
  const list = ['README.md', 'index.html', 'server.js', 'start-studio.bat', 'package.json'].filter(has);
  for (const dir of ['app', NBS]) for (const f of walk(fromRoot(dir))) {
    const rel = `${dir}/${f}`;
    if (/(^|\/)(vendor|fonts)\//.test(rel) || !/\.(md|html|js|mjs|json|css|txt)$/.test(rel)) continue;
    list.push(rel);
  }
  for (const f of walk(fromRoot('docs'))) if (f.endsWith('.md') && !f.startsWith('v0.2/') && f !== 'PLAN.md') list.push('docs/' + f);
  for (const f of walk(fromRoot('kavana'))) if (/^([^/]+\.md|src\/[^/]+\.kav)$/.test(f) && !/LOG|HANDOFF/i.test(f)) list.push('kavana/' + f);
  return list;
}

function doc4() {
  const found = [];
  for (const rel of textFiles()) {
    const prose = /\.(md|kav)$/.test(rel);
    read(rel).split(/\r?\n/).forEach((line, i) => {
      const hit = /\b[vV]0\.2\.[1-9]\d*\b|\b[vV]0\.3(\.\d+)?\b|\bversion\b[^\n]{0,20}?\b0\.(2\.[1-9]\d*|3(\.\d+)?)\b/i.test(line) ||
        (prose && /(^|[\s(*_`])0\.2\.[1-9]\d*\b/.test(line)) || /\bcurrent(ly)?\b[^\n]{0,40}\b[vV]0\.1\b/i.test(line) ||
        (rel.endsWith('package.json') && /"version"\s*:\s*"(?!0\.2(\.0)?")/.test(line));
      if (hit) found.push(`${rel}:${i + 1} ${line.trim().slice(0, 100)}`);
    });
  }
  s.ok('DOC 4', 'no other version number named as current', !found.length, found.slice(0, 8));
}

function doc5() {
  const names = ['game-design', 'layer-model-games', 'nano-banana', 'studio-ui', 'web-tech', 'art-spike', 'spend-log'];
  const bad = [];
  for (const n of names) {
    const rel = `Research/${n}.md`;
    if (!has(rel)) { bad.push(rel + ' missing'); continue; }
    const t = read(rel);
    if (t.trim().length < 200) bad.push(rel + ' nearly empty');
    if (/[֐-׿]/.test(t)) bad.push(rel + ' has Hebrew text');
  }
  s.ok('DOC 5', 'the seven research files, with words, in English', !bad.length, bad);
}

function doc6() {
  const docs = [...['NB3', 'KEY', 'SAMPLES', 'CONTRACT', 'DEMO-ART', 'DESIGN', 'ENGINE', 'MAIN'].map((n) => `docs/${n}.md`), 'kavana/README.md', 'kavana/CODE-MAP.md'];
  const old = [];
  const counts = {};
  for (const rel of docs) {
    if (!has(rel)) { old.push(rel + ' missing'); continue; }
    read(rel).split(/\r?\n/).forEach((line, i) => {
      // app/ at the root: not another folder's app/ such as kavana/app/
      const path_ = /(?<![\w-])(?<![\w-][\\/])app[\\/]/.test(line) && !/redirect|old (link|address|page|place)|moved|formerly|\bwas\b|V0\.1|before 0\.2/i.test(line);
      const samples = (/\b(seven|7)[ -]samples?\b/i.test(line) || /lighthouse-flat/i.test(line)) && !/remov|gone|dropped|V0\.1|before 0\.2/i.test(line);
      if (path_ || samples) {
        counts[rel] = (counts[rel] || 0) + 1;
        if (counts[rel] <= 2) old.push(`${rel}:${i + 1} ${line.trim().slice(0, 90)}`);
      }
    });
  }
  s.ok('DOC 6', 'no app/ as the studio folder, no seventh sample, in the docs that describe today', !old.length, { lines: counts, first: old.slice(0, 8) });
}

function doc7() {
  const tool = process.env.KAVANA_TOOL;
  if (!tool || !fs.existsSync(tool)) { s.notRun('DOC 7', 'Kavana', "set KAVANA_TOOL to the Kavana tool's kavana.mjs, or the lead checks it by hand"); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nb3-kav-'));
  try {
    fs.cpSync(fromRoot('kavana'), dir, { recursive: true });
    const run = (...a) => { const r = spawnSync(process.execPath, [tool, ...a, '--dir', dir], { encoding: 'utf8', timeout: 180000 }); return { code: r.status, out: `${r.stdout}${r.stderr}` }; };
    const check = run('check');
    s.ok('DOC 7', 'check: 0 errors, nothing waiting for review', check.code === 0 && /\b0 errors\b/.test(check.out) && /\b0 waiting for review\b/.test(check.out), check.out.trim().split('\n').slice(-3));
    const review = run('review', 'status');
    const stages = review.out.split('\n').filter((l) => /^stage \d+:/.test(l));
    s.ok('DOC 7', 'review status: every stage passed', stages.length > 0 && stages.every((l) => /\bpassed\b/.test(l)), stages.length ? stages : review.out.slice(0, 200));
    for (const u of ['chooser', 'game-studio', 'sample-01']) s.ok('DOC 7', `there is a source for the new unit ${u}`, has(`kavana/src/${u}.kav`), 'missing: kavana/src/' + u + '.kav');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  // the order, as far as git can show it: the commit that added the source comes before the commit that added the code
  const added = (rel) => git(['log', '--diff-filter=A', '--format=%H', '--', rel]).trim().split('\n').filter(Boolean).pop() || null;
  const before = (a, b) => { try { git(['merge-base', '--is-ancestor', a, b]); return true; } catch { return false; } };
  const units = {
    chooser: [`${NBS}/index.html`, `${NBS}/js/chooser.js`, `${NBS}/css/chooser.css`],
    'game-studio': [`${NBS}/game-studio/index.html`, `${NBS}/game-studio/js/main.js`, `${NBS}/game-studio/css/studio.css`],
    'sample-01': [`${S1}/index.html`, `${S1}/js/main.js`, `${S1}/js/rules.js`],
  };
  for (const [unit, code] of Object.entries(units)) {
    const source = `kavana/src/${unit}.kav`;
    const written = code.filter(has);
    if (!has(source) || !written.length) { s.notRun('DOC 7', `order for ${unit}`, `${unit}: no code or no source yet`); continue; }
    const src = added(source);
    const codes = written.map((f) => [f, added(f)]);
    if (!src || codes.some(([, c]) => !c)) { s.notRun('DOC 7', `order for ${unit}`, `${unit}: not all committed yet, so git cannot show the order`); continue; }
    if (codes.some(([, c]) => c === src)) { s.notRun('DOC 7', `order for ${unit}`, `${unit}: source and code came in one commit, git cannot show the order`); continue; }
    const early = codes.filter(([, c]) => !before(src, c)).map(([f]) => f);
    s.ok('DOC 7', `${unit}: the source was committed before the code`, !early.length, early);
  }
}

// ------------------------------------------------------------------------------------------------ secrets

function changedFiles() {
  const parts = git(['diff', '-z', '--name-status', '-M', V01]).split('\0').filter(Boolean);
  const files = [];
  for (let i = 0; i < parts.length;) {
    const status = parts[i++];
    if (/^[RC]/.test(status)) {
      const to = parts[i + 1];
      i += 2;
      if (status !== 'R100') files.push(to); // moved without a change: not a changed file
    } else {
      const f = parts[i++];
      if (status !== 'D') files.push(f);
    }
  }
  files.push(...git(['ls-files', '-z', '--others', '--exclude-standard']).split('\0').filter(Boolean));
  return [...new Set(files)].filter((f) => has(f) && fs.statSync(fromRoot(f)).isFile());
}

function safe7() {
  let files;
  try { files = changedFiles(); } catch (e) { s.notRun('SAFE 7', 'the changed files', `commit ${V01} cannot be read`); return; }
  const host = os.hostname().split('.')[0];
  const mine = Object.values(os.networkInterfaces()).flat().filter((a) => a && !a.internal && a.family === 'IPv4').map((a) => a.address);
  const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const always = [
    ['key', /sk-or-v1-[0-9a-f]{32,}|\bsk-(proj-|ant-)[A-Za-z0-9_-]{32,}|\bsk-[A-Za-z0-9]{40,}|\bAIza[0-9A-Za-z_-]{35}|\bgh[pousr]_[A-Za-z0-9]{36,}|\bxox[abprs]-[0-9A-Za-z-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
    ['private path', new RegExp([String.raw`(?<![\w.-])/(home|Users)/[A-Za-z0-9_][\w .-]*/`, String.raw`\b[A-Za-z]:\\{1,2}Users\\{1,2}[\w .-]+`, String.raw`(?<![\w.-])/(root)/`,
      esc(['', 'tmp', 'claude-'].join('/')), esc(ROOT), esc(os.homedir() + '/')].join('|'), 'g')],
  ];
  const inText = [
    ['mail address', /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/g,
      (v) => !/@(example\.(com|org|net)|users\.noreply\.github\.com)$|\.(invalid|test|example|png|jpe?g|webp|svg|gif|css|js)$|^noreply@anthropic\.com$/i.test(v)],
    ['machine name or address', new RegExp([host.length >= 4 && host !== 'localhost' ? `\\b${esc(host)}\\b` : null, ...mine.map(esc),
      String.raw`(?<![\d.])(10|192\.168|172\.(1[6-9]|2\d|3[01]))(\.\d{1,3}){2,3}(?![\d.])`].filter(Boolean).join('|'), 'gi')],
  ];
  let before = new Map();
  const wasThere = (value) => {
    if (!before.has(value)) {
      let there = false;
      try { git(['grep', '-q', '-F', '-e', value, V01]); there = true; } catch { /* not in V0.1 */ }
      before.set(value, there);
    }
    return before.get(value);
  };
  const found = [];
  let scanned = 0;
  for (const rel of files) {
    if (/(^|\/)\.env(\.(?!example$)[\w-]+)?$|\.env\//i.test(rel)) { found.push(`${rel}: an .env file is among the changed files (not opened)`); continue; }
    if (/(^|\/)\.env\.example$/i.test(rel)) continue;
    const buf = fs.readFileSync(fromRoot(rel));
    if (buf.length > 30 * 1048576) { s.note(`SAFE 7: ${rel} is over 30 MB, not read`); continue; }
    scanned++;
    const binary = buf.subarray(0, 8000).includes(0);
    const text = buf.toString(binary ? 'latin1' : 'utf8');
    const rules = binary || /\.svg$/i.test(rel) ? always : [...always, ...inText];
    for (const [kind, re, keep] of rules) {
      for (const m of text.matchAll(re)) {
        if (keep && !keep(m[0])) continue;
        const line = text.slice(0, m.index).split('\n').length;
        found.push(`${rel}:${binary ? '(binary)' : line} ${kind} ${m[0].slice(0, 6)}...${wasThere(m[0]) ? ' (also in V0.1)' : ''}`);
        if (found.length > 40) break;
      }
    }
  }
  s.ok('SAFE 7', `${scanned} changed files hold none`, scanned > 0 && !found.length, { count: found.length, first: found.slice(0, 12) });
}

// ------------------------------------------------------------------------------------------------ run

for (const [id, fn] of [['ART 1', art1], ['ART 2', art2and3], ['ART 4', art4], ['ART 10', art10], ['DOC 1', doc1], ['DOC 2', doc2], ['DOC 3', doc3],
  ['DOC 4', doc4], ['DOC 5', doc5], ['DOC 6', doc6], ['DOC 7', doc7], ['SAFE 7', safe7]]) {
  try { fn(); } catch (e) { s.ok(id, 'its steps ran', false, String((e && e.stack) || e).slice(0, 400)); }
}
s.finish();
