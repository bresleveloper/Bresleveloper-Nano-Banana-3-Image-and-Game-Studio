// Downloads pinned third-party files into nano-banana-studio/image-studio/. Node 18+ (global fetch). No npm.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..'); // nb3-studio/
const files = [
  { to: 'nano-banana-studio/image-studio/vendor/three/three.module.js',
    urls: ['https://unpkg.com/three@0.160.0/build/three.module.js',
           'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js'] },
  { to: 'nano-banana-studio/image-studio/vendor/three/addons/controls/TransformControls.js',
    urls: ['https://unpkg.com/three@0.160.0/examples/jsm/controls/TransformControls.js',
           'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/TransformControls.js'] },
  { to: 'nano-banana-studio/image-studio/vendor/three/LICENSE',
    urls: ['https://unpkg.com/three@0.160.0/LICENSE',
           'https://cdn.jsdelivr.net/npm/three@0.160.0/LICENSE'] },
  { to: 'nano-banana-studio/image-studio/fonts/Archivo-Variable.ttf',
    urls: ['https://raw.githubusercontent.com/google/fonts/main/ofl/archivo/Archivo%5Bwdth%2Cwght%5D.ttf',
           'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/archivo/Archivo%5Bwdth%2Cwght%5D.ttf'] },
  { to: 'nano-banana-studio/image-studio/fonts/OFL.txt',
    urls: ['https://raw.githubusercontent.com/google/fonts/main/ofl/archivo/OFL.txt',
           'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/archivo/OFL.txt'] },
];
for (const f of files) {
  let done = false;
  for (const url of f.urls) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) { console.log(`FAIL ${res.status} ${url}`); continue; }
      const buf = Buffer.from(await res.arrayBuffer());
      const dest = join(root, f.to);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, buf);
      console.log(`OK ${f.to} ${buf.length} bytes <- ${url}`);
      done = true; break;
    } catch (e) { console.log(`ERR ${url} ${e.message}`); }
  }
  if (!done) console.log(`MISSING ${f.to}`);
}
