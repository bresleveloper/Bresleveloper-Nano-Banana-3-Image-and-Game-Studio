// W5 paid verification runner (coordinator message, 11 Dec 2026).
// Reuses the RUNNING server on 4577 — never starts or kills a server.
// 2 paid calls, one attempt each, stop on any non-200. Budget gate: call 2 only if call1 cost <= 0.075.
// Chroma-key is mechanical, exactly as pinned: target (255,0,255), tolerance 60,
// distance = max per-channel deviation (Chebyshev), alpha 0 for d<=60, 1 for d>=120, linear between.
"use strict";
const fs = require("fs");
const zlib = require("zlib");
const { spawnSync } = require("child_process");

const CHECKS = "C:/Users/Ariel/source/GENERAL/Claude Movies/nb3-studio/build/checks";
const LOGPATH = "C:/Users/Ariel/source/GENERAL/Claude Movies/nb3-studio/build/logs/calls.jsonl";
const BASE = "http://localhost:4577";

const FIXTURE = CHECKS + "/W4-A1-new.png";
const P1_PROMPT = "Isolate exactly one element from this image: the bold geometric saxophone silhouette. Output the same full-frame composition where that element is unchanged and every other pixel is plain solid #FF00FF magenta. Nothing else changes.";
const P2_PROMPT = "Rebuild this exact picture, same items same style, only change: add a small blue star in the lower left corner.";
const BUDGET_GATE_MAX_CALL1 = 0.075;

function save(name, obj) { fs.writeFileSync(CHECKS + "/" + name, JSON.stringify(obj, null, 2) + "\n", "utf8"); }
function dataUrlB64Len(s) { const i = String(s).indexOf("base64,"); return i < 0 ? -1 : s.length - (i + 7); }
function truncStrings(node) {
  if (typeof node === "string") {
    const i = node.indexOf("base64,");
    if (node.startsWith("data:image/") && i >= 0) return node.slice(0, i + 7) + `<base64, ${dataUrlB64Len(node)} chars>`;
    return node;
  }
  if (Array.isArray(node)) return node.map(truncStrings);
  if (node && typeof node === "object") { const o = {}; for (const k of Object.keys(node)) o[k] = truncStrings(node[k]); return o; }
  return node;
}
function decodeDataUrl(dataURL, file) {
  const i = String(dataURL).indexOf("base64,");
  if (i < 0) return false;
  fs.writeFileSync(CHECKS + "/" + file, Buffer.from(dataURL.slice(i + 7), "base64"));
  return true;
}
const LINES = [];
function noteLine(o) { LINES.push(JSON.stringify(o)); console.log(JSON.stringify(o)); }

async function quickCall(tag, prompt, fixtureDataURL) {
  const body = { prompt: prompt, aspect: "3:4", imageDataURL: fixtureDataURL };
  save(`W5-${tag}-req.json`, {
    endpoint: "/api/quick",
    body_as_sent: truncStrings(body),
    note: "Authorization header added server-side from root .env; body contains no secrets; dataURL blob truncated here (real size in W5-calls.jsonl)."
  });
  const t0 = Date.now();
  let res;
  try {
    res = await fetch(BASE + "/api/quick", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch (e) {
    noteLine({ tag, ok: false, error: "fetch to server failed: " + e.message });
    return null;
  }
  const ms = Date.now() - t0;
  const raw = await res.text();
  let json = null; try { json = JSON.parse(raw); } catch (e) { json = { _unparsed: raw.slice(0, 300) }; }
  save(`W5-${tag}-res.json`, truncStrings(json));
  const out = {
    tag, status: res.status, ms, ok: res.status === 200,
    cost: json && json.cost != null ? json.cost : null,
    usageTokens: json && json.usage ? { prompt_tokens: json.usage.prompt_tokens, completion_tokens: json.usage.completion_tokens, total_tokens: json.usage.total_tokens, reasoning_tokens: json.usage.completion_tokens_details ? json.usage.completion_tokens_details.reasoning_tokens : null, image_tokens: json.usage.completion_tokens_details ? json.usage.completion_tokens_details.image_tokens : null } : null,
    topKeys: json && typeof json === "object" ? Object.keys(json) : null,
    serverHadUsage: Boolean(json && json.usage),
    reqDataUrlB64Len: dataUrlB64Len(fixtureDataURL),
    error: json && json.error ? json.error : null,
  };
  noteLine(out);
  if (out.ok && json && json.png) decodeDataUrl(json.png, `W5-${tag === "call1" ? "split-sax" : "rebuild"}.png`);
  return out;
}

// --- mechanical chroma-key (pinned params) -----------------------------------
function crc32(buf) {
  let t = crc32.table;
  if (!t) {
    t = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = t[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0); out.write(type, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), data])), 8 + data.length);
  return out;
}
function writePngRGBA(file, w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (stride + 1)] = 0; rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride); }
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw, { level: 6 })), chunk("IEND", Buffer.alloc(0))]);
  fs.writeFileSync(file, png);
}
function parsePpm(pathName) {
  const fd = fs.openSync(pathName, "r");
  const head = Buffer.alloc(64); fs.readSync(fd, head, 0, 64, 0);
  const m = /^P6\s+(\d+)\s+(\d+)\s+(\d+)\s/.exec(head.toString("latin1"));
  if (!m) { fs.closeSync(fd); throw new Error("not a P6 ppm header"); }
  const headerEnd = m[0].length;
  const w = +m[1], h = +m[2];
  const rgb = Buffer.alloc(w * h * 3);
  fs.readSync(fd, rgb, 0, rgb.length, headerEnd);
  fs.closeSync(fd);
  return { w, h, rgb };
}
function chromaKey(srcPng, outPng) {
  const ppm = CHECKS + "/w5-tmp.ppm";
  const r = spawnSync("ffmpeg", ["-y", "-i", srcPng, ppm], { stdio: ["ignore", "ignore", "ignore"] });
  if (r.status !== 0) throw new Error("ffmpeg ppm decode failed (status " + r.status + ")");
  const { w, h, rgb } = parsePpm(ppm);
  const rgba = Buffer.alloc(w * h * 4);
  const TR = [255, 0, 255];
  let keyed = 0, ramped = 0;
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    const dr = Math.abs(rgb[i * 3] - TR[0]), dg = Math.abs(rgb[i * 3 + 1] - TR[1]), db = Math.abs(rgb[i * 3 + 2] - TR[2]);
    const d = Math.max(dr, dg, db);
    let a;
    if (d <= 60) { a = 0; keyed++; }
    else if (d >= 120) { a = 255; }
    else { a = Math.round(((d - 60) / 60) * 255); ramped++; }
    rgba[j] = rgb[i * 3]; rgba[j + 1] = rgb[i * 3 + 1]; rgba[j + 2] = rgb[i * 3 + 2]; rgba[j + 3] = a;
  }
  writePngRGBA(outPng, w, h, rgba);
  fs.unlinkSync(ppm);
  return { w, h, transparentPx: keyed, rampPx: ramped, totalPx: w * h };
}

(async () => {
  fs.mkdirSync(CHECKS, { recursive: true });
  const baselineLogLines = fs.readFileSync(LOGPATH, "utf8").trim().split(/\r?\n/).length;
  const fixtureB64 = fs.readFileSync(FIXTURE).toString("base64");
  const fixtureDataURL = "data:image/png;base64," + fixtureB64;

  const c1 = await quickCall("call1", P1_PROMPT, fixtureDataURL);
  if (!c1 || !c1.ok) {  // stop on any non-200 / transport failure
    noteLine({ stop: c1 && !c1.ok ? `call1 non-200: ${c1.status}` : "call1 transport failure" });
    finish(c1, null, baselineLogLines, null);
    return;
  }
  if (!(typeof c1.cost === "number" && c1.cost <= BUDGET_GATE_MAX_CALL1)) {
    noteLine({ stop: `budget gate: call1 cost ${c1.cost} > allowed ${BUDGET_GATE_MAX_CALL1}` });
    finish(c1, null, baselineLogLines, null);
    return;
  }

  // mechanical chroma-key of the isolation output
  let keyResult = null, keyError = null;
  try { keyResult = chromaKey(CHECKS + "/W5-split-sax.png", CHECKS + "/W5-cutout.png"); }
  catch (e) { keyError = e.message; }
  noteLine({ step: "chroma-key", ok: !keyError, error: keyError, params: "target(255,0,255) tol60 chebyshev alpha0<=60 1>=120 linear-between", result: keyResult, srcNote: "W5-split-sax.png holds JPEG-decoded pixels (see W4 fault line 1)" });

  const c2 = await quickCall("call2", P2_PROMPT, fixtureDataURL);
  if (!c2 || !c2.ok) noteLine({ stop: c2 ? `call2 non-200: ${c2.status}` : "call2 transport failure" });
  finish(c1, c2, baselineLogLines, true);
})();

async function finish(c1, c2, baselineLogLines, dummy) {
  // collect new server log lines (baseline was counted before call 1)
  let newLines = [];
  try {
    const all = fs.readFileSync(LOGPATH, "utf8").trim().split(/\r?\n/);
    newLines = all.slice(baselineLogLines);
  } catch (e) { newLines = ["<log read failed: " + e.message + ">"]; }
  fs.writeFileSync(CHECKS + "/W5-calls.jsonl", LINES.join("\n") + "\n", "utf8");
  const total = (c1 && c1.cost ? (c2 && c2.cost ? null : null) : null);
  const tot = (c1 && c1.cost ? c1.cost : 0) + (c2 && c2.cost ? c2.cost : 0);
  console.log("=== W5 NEW SERVER LOG LINES ===");
  for (const l of newLines) console.log(l);
  console.log("=== W5 SUMMARY ===");
  console.log(JSON.stringify({ call1: c1, call2: c2, totalCost: tot, newServerLogLineCount: newLines.length }, null, 2));
}
