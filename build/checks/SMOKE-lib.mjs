// SMOKE-lib.mjs - what the paid smoke test shares: paths, our own hidden server on port 4585, the call ledger
// (logs/calls.jsonl) and a few byte-level readers for the pictures the model sends back.
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, '..', '..');
export const PORT = 4585;
export const BASE = 'http://127.0.0.1:' + PORT;
export const LEDGER = join(ROOT, 'logs', 'calls.jsonl');
export const PICS = join(HERE, 'SMOKE-pics');
export const SHOTS = join(HERE, 'SMOKE-shots');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const d of [PICS, SHOTS]) mkdirSync(d, { recursive: true });

// ---------------------------------------------------------------- the ledger

/** Every non-empty line of logs/calls.jsonl. */
export function ledgerLines() {
  if (!existsSync(LEDGER)) return [];
  return readFileSync(LEDGER, 'utf8').split(/\r?\n/).filter((l) => l.trim());
}

/** The ledger lines added after the first `n` lines, parsed, without the answer pictures. */
export function ledgerSince(n) {
  return ledgerLines().slice(n).map((line, i) => {
    let o = null;
    try { o = JSON.parse(line); } catch { o = null; }
    if (!o) return { index: n + i, unparsable: line.slice(0, 80) };
    const r = o.request || {};
    const resp = o.response || {};
    const first = resp && Array.isArray(resp.data) ? resp.data[0] : null;
    return {
      index: n + i, ts: o.ts, route: o.route, model: o.model, httpStatus: o.httpStatus, ms: o.ms, cost: o.cost,
      resolution: r.resolution || null, aspect_ratio: r.aspect_ratio || null, background: r.background || null,
      promptHead: typeof r.prompt === 'string' ? r.prompt.slice(0, 60) : null,
      refs: Array.isArray(r.input_references) ? r.input_references.length : 0,
      media_type: first && first.media_type ? first.media_type : null,
      tokens: o.usage ? { prompt: o.usage.prompt_tokens, completion: o.usage.completion_tokens, image: o.usage.completion_tokens_details && o.usage.completion_tokens_details.image_tokens, reasoning: o.usage.completion_tokens_details && o.usage.completion_tokens_details.reasoning_tokens } : null,
      error: resp && resp.error ? (typeof resp.error === 'string' ? resp.error.slice(0, 200) : JSON.stringify(resp.error).slice(0, 200)) : null,
    };
  });
}

/** The money spent after the first `n` ledger lines: the sum of `cost`. */
export function spentSince(n) {
  return Math.round(ledgerSince(n).reduce((a, r) => a + (typeof r.cost === 'number' ? r.cost : 0), 0) * 1e6) / 1e6;
}

// ---------------------------------------------------------------- our own studio server

function portBusy(port) {
  return new Promise((res) => {
    const s = createConnection({ host: '127.0.0.1', port });
    s.once('connect', () => { s.destroy(); res(true); });
    s.once('error', () => res(false));
  });
}

/**
 * Starts server.js hidden on port 4585 and waits for /api/status.
 * @returns {Promise<{pid: number, status: object, stop: () => Promise<void>}>}
 */
export async function startServer() {
  if (await portBusy(PORT)) throw new Error('SMOKE: port ' + PORT + ' is already in use; not touching it');
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT, env: { ...process.env, NB3_PORT: String(PORT) }, windowsHide: true, stdio: 'ignore',
  });
  let exited = false;
  child.once('exit', () => { exited = true; });
  let status = null;
  for (let i = 0; i < 100 && !status; i++) {
    if (exited) throw new Error('SMOKE: the studio server exited at start');
    try {
      const r = await fetch(BASE + '/api/status');
      if (r.ok) status = await r.json();
    } catch { /* not up yet */ }
    if (!status) await sleep(100);
  }
  if (!status) { child.kill(); throw new Error('SMOKE: the studio server did not answer'); }
  const stop = async () => {
    if (exited) return;
    child.kill();
    for (let i = 0; i < 50 && !exited; i++) await sleep(100);
    if (!exited) { try { process.kill(child.pid, 'SIGKILL'); } catch { /* gone */ } }
  };
  process.once('exit', () => { try { child.kill(); } catch { /* gone */ } });
  return { pid: child.pid, status, stop };
}

// ---------------------------------------------------------------- picture bytes

/** Splits a data URL into media type and bytes. */
export function parseDataURL(url) {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(url || '');
  if (!m) return null;
  return { mediaType: m[1], bytes: m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3])) };
}

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

/** What is in the first bytes of a picture file: format, size, colour type, PNG chunks. Never reads pixels. */
export function imageInfo(buf) {
  const info = { bytes: buf.length, format: 'unknown' };
  if (buf.length > 33 && buf.readUInt32BE(0) === 0x89504e47) {
    info.format = 'png';
    info.w = buf.readUInt32BE(16);
    info.h = buf.readUInt32BE(20);
    info.bitDepth = buf[24];
    info.colorType = buf[25];
    info.colorTypeName = { 0: 'gray', 2: 'RGB', 3: 'palette', 4: 'gray+alpha', 6: 'RGBA' }[buf[25]] || String(buf[25]);
    const chunks = [];
    for (let p = 8; p + 8 <= buf.length;) {
      const len = buf.readUInt32BE(p);
      const type = buf.toString('ascii', p + 4, p + 8);
      chunks.push(type);
      if (type === 'IEND') break;
      p += 12 + len;
    }
    info.chunks = [...new Set(chunks)];
    info.hasAlphaChannel = buf[25] === 4 || buf[25] === 6 || chunks.includes('tRNS');
    return info;
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    info.format = 'jpeg';
    for (let p = 2; p + 9 < buf.length;) {
      if (buf[p] !== 0xff) { p++; continue; }
      const marker = buf[p + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        info.h = buf.readUInt16BE(p + 5);
        info.w = buf.readUInt16BE(p + 7);
        info.components = buf[p + 9];
        info.progressive = [0xc2, 0xc6, 0xca, 0xce].includes(marker);
        break;
      }
      p += 2 + buf.readUInt16BE(p + 2);
    }
    info.hasAlphaChannel = false;
    return info;
  }
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    info.format = 'webp';
    info.fourcc = buf.toString('ascii', 12, 16);
    if (info.fourcc === 'VP8X') {
      info.hasAlphaChannel = Boolean(buf[20] & 0x10);
      info.w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      info.h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    }
    return info;
  }
  return info;
}

/** Writes a data URL to PICS/<name>.<ext by media type>; returns the file, media type and what the bytes are. */
export function saveDataURL(url, name, dir = PICS) {
  const p = parseDataURL(url);
  if (!p) throw new Error('SMOKE: not a data URL for ' + name);
  const ext = EXT[p.mediaType] || 'bin';
  const file = join(dir, name + '.' + ext);
  writeFileSync(file, p.bytes);
  return { file, mediaType: p.mediaType, info: imageInfo(p.bytes) };
}

export function writeJson(file, obj) {
  writeFileSync(file, JSON.stringify(obj, null, 2));
}

export function readJson(file, fallback = null) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; }
}
