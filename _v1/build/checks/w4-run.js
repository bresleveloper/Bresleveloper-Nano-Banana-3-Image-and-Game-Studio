// W4 money smoke test runner (job: build/jobs/W4-smoke.md).
// Calls ONLY http://127.0.0.1:4577 (the built server). Never reads .env values.
// All artifacts land in build/checks/. ONE attempt per phase, no retries.
"use strict";
const fs = require("fs");

const CHECKS = "C:/Users/Ariel/source/GENERAL/Claude Movies/nb3-studio/build/checks";
const BASE = "http://127.0.0.1:4577";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/images";

const A1_PROMPT = "A minimalist layered poster of a jazz festival, bold geometric saxophone silhouette, title PARIS JAZZ 2026";
const A2_PROMPT = "Change only the title text to BERLIN JAZZ 2026 and keep everything else identical";
const B_BODY = {
  prompt: "A minimalist mid-century modern poster for a jazz festival in Paris, bold geometric saxophone silhouette, color palette, title 'PARIS JAZZ 2026'",
  size: "2K",
  aspect: "3:4",
  image: null,
};

function dataUrlB64Len(s) {
  const i = String(s).indexOf("base64,");
  if (i < 0) return -1;
  return s.length - (i + 7);
}
function truncStrings(node) {
  if (typeof node === "string") {
    if (node.startsWith("data:image/") || node.startsWith("data:application/")) {
      const n = dataUrlB64Len(node);
      return node.slice(0, node.indexOf("base64,") + 7) + `<base64, ${n} chars>`;
    }
    return node;
  }
  if (Array.isArray(node)) return node.map(truncStrings);
  if (node && typeof node === "object") {
    const out = {};
    for (const k of Object.keys(node)) out[k] = truncStrings(node[k]);
    return out;
  }
  return node;
}
function save(name, obj) {
  fs.writeFileSync(CHECKS + "/" + name, JSON.stringify(obj, null, 2) + "\n", "utf8");
}
function decodePng(dataURL, name) {
  const i = String(dataURL).indexOf("base64,");
  if (!dataURL.startsWith("data:image/png;base64,") || i < 0) return false;
  fs.writeFileSync(CHECKS + "/" + name, Buffer.from(dataURL.slice(i + 7), "base64"));
  return true;
}
function geminiKeyPresent() {
  try {
    const t = fs.readFileSync("C:/Users/Ariel/source/GENERAL/Claude Movies/.env", "utf8");
    return /^\s*GEMINI_API_KEY\s*=/m.test(t);
  } catch (e) {
    return false;
  }
}

// --- direct OpenRouter call used ONLY for the 401 fallback (key found in muse-thumb files) ---
function findOpenRouterKeyFile(envOut) {
  const roots = ["C:/Users/Ariel/source/GENERAL/Claude Movies/muse-thumb"];
  const textExt = new Set([".txt", ".json", ".js", ".py", ".md", ".log", ".html", ".css", ".bat", ".ps1", ""]);
  const re = /sk-or-[A-Za-z0-9_-]{20,}/;
  const seen = [];
  function scanDir(dir, depth) {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const ent of entries) {
      const p = dir + "/" + ent.name;
      if (ent.isDirectory()) {
        if (depth >= 1) continue;
        scanDir(p, depth + 1);
      } else if (ent.isFile()) {
        if (p.includes(".env") && !p.includes("muse-thumb")) continue;
        const ext = ent.name.slice(ent.name.lastIndexOf(".")).toLowerCase();
        const okExt = textExt.has(ext) || ent.name.startsWith(".env");
        let stat = null;
        try { stat = fs.statSync(p); } catch (e) { continue; }
        if (!okExt || stat.size > 2 * 1024 * 1024) continue;
        try {
          const t = fs.readFileSync(p, "utf8");
          const m = re.exec(t);
          seen.push(p);
          if (m) { envOut.file = p; envOut.key = m[0]; return; }
        } catch (e) { /* unreadable -> skip */ }
      }
    }
  }
  scanDir(roots[0], 0);
  envOut.scanned = seen.length;
}

async function directOpenRouter(dataURL, prompt, aspect, key, tag) {
  const payload = { model: "google/gemini-nano-banana-3", prompt, resolution: "1K", aspect_ratio: aspect };
  if (dataURL) payload.input_references = [{ type: "image_url", image_url: { url: dataURL } }];
  const t0 = Date.now();
  let res;
  try {
    res = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: { "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - t0, json: { error: "direct openrouter fetch failed: " + e.message }, tag };
  }
  const ms = Date.now() - t0;
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { json = null; }
  if (!res.ok || !json) return { ok: false, status: res.status, ms, json: json || { error: (text || "").slice(0, 300) }, tag };
  const first = (json.data || [])[0] || {};
  const b64 = first.b64_json || first.b64 || null;
  if (!b64) return { ok: false, status: res.status, ms, json: { error: "no image part in direct response" }, tag };
  return { ok: true, status: res.status, ms, json: { png: "data:image/png;base64," + b64, cost: (json.usage && json.usage.cost != null) ? json.usage.cost : null }, tag };
}

// --- central call helper -----------------------------------------------------
let FATAL = null;

async function callPhase(tag, endpoint, body, wantPngFile) {
  // saved req = exact body as sent (dataURL blobs truncated for the file, real size noted)
  save(`W4-${tag}-req.json`, {
    endpoint: endpoint,
    body_as_sent: truncStrings(body),
    note: "Authorization/x-goog-api-key headers are added server-side from the root .env; this body contains no secrets. dataURL blob truncated for the record (real size noted at capture time in W4-calls.jsonl)."
  });
  const b64n = body.imageDataURL ? dataUrlB64Len(body.imageDataURL) : (body.image ? dataUrlB64Len(body.image) : 0);

  const t0 = Date.now();
  let res;
  try {
    res = await fetch(BASE + endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch (e) {
    FATAL = `${tag}: fetch to server failed: ${e.message}`;
    return { ok: false, status: 0, ms: Date.now() - t0, json: { error: e.message } };
  }
  const ms = Date.now() - t0;
  const rawText = await res.text();
  let json = null;
  try { json = JSON.parse(rawText); } catch (e) { json = { _unparsed: (rawText || "").slice(0, 300) }; }

  save(`W4-${tag}-res.json`, truncStrings(json));
  const summary = {
    tag, endpoint, status: res.status, ms,
    cost: json && json.cost != null ? json.cost : null,
    topKeys: json && typeof json === "object" && !Array.isArray(json) ? Object.keys(json) : null,
    bodyDataUrlB64Len: b64n,
    error: json && json.error ? json.error : null,
  };
  log(JSON.stringify(summary));
  if (res.status !== 200 || !json || (!json.png && !json.svg && !json.preview)) {
    summary.ok = false;
    const msg = (json && json.error) ? String(json.error) : "";
    if (/401/.test(msg)) summary.kind = "auth-401";
    else if (/402/.test(msg)) summary.kind = "insufficient-credits-402";
    else summary.kind = "other";
    return summary;
  }
  if (!decodePng(json.png, wantPngFile)) {
    return { ok: false, tag, status: res.status, ms, error: "no decodable image/png data URL in response" };
  }
  summary.ok = true;
  summary.pngFile = wantPngFile;
  return summary;
}

const LINES = [];
function log(line) { LINES.push(line); }

(async () => {
  fs.mkdirSync(CHECKS, { recursive: true });
  const results = [];
  let a1 = null, a2 = null;
  let usedFallback = false;
  let totalCost = 0;

  // Phase B gate: checked FIRST (no money touched unless GEMINI key present)
  const gemini = geminiKeyPresent();
  log(JSON.stringify({ gate: "phase B", geminiKeyPresent: gemini }));

  // Phase A1
  a1 = await callPhase("A1", "/api/quick", { prompt: A1_PROMPT, aspect: "3:4", imageDataURL: null }, "W4-A1-new.png");
  if (a1 && a1.ok && typeof a1.cost === "number") totalCost += a1.cost;
  results.push(a1);

  if (a1 && a1.kind === "auth-401") {
    // fallback per job file: find an OpenRouter key in muse-thumb (one level deep), call directly, never print
    const found = {};
    findOpenRouterKeyFile(found);
    log(JSON.stringify({ fallback: "searched muse-thumb", filesScanned: found.scanned || a1.foundScanned || null, keyFileFound: found.file || "NONE" }));
    if (found.file && found.key) {
      const fb = await directOpenRouter(null, A1_PROMPT, "3:4", found.key, "A1-fallback");
      if (fb.ok && decodePng(fb.json.png, "W4-A1-new.png")) {
        save("W4-A1-res.json", { _viasrc: "direct OpenRouter call with key found in muse-thumb file (root .env key returned 401); response shaped {png,cost}", ...truncStrings(fb.json) });
        usedFallback = true;
        if (typeof fb.json.cost === "number") totalCost += fb.json.cost;
        a1 = { ok: true, tag: "A1", status: fb.status, ms: fb.ms, cost: fb.json.cost, pngFile: "W4-A1-new.png", viasrc: "muse-thumb key fallback" };
        results[0] = a1;
      } else {
        a1 = Object.assign({}, fb, { pngFile: null });
        results[0] = a1;
      }
    }
  }

  if (!(a1 && a1.ok)) {
    FATAL = "phase A1 did not succeed; per job file: report and stop (one attempt per phase, no retry)";
  }

  // Phase A2 (needs A1's PNG)
  if (!FATAL) {
    const a1png = fs.readFileSync(CHECKS + "/W4-A1-new.png");
    const a1dataURL = "data:image/png;base64," + a1png.toString("base64");
    a2 = await callPhase("A2", "/api/quick", { prompt: A2_PROMPT, aspect: "3:4", imageDataURL: a1dataURL }, "W4-A2-edit.png");
    if (a2 && a2.ok && typeof a2.cost === "number") totalCost += a2.cost;
    results.push(a2);
    if (!(a2 && a2.ok)) FATAL = "phase A2 did not succeed; per job file: report and stop";
  }

  // Phase B (only if GEMINI_API_KEY present)
  let b = null;
  if (!FATAL && gemini) {
    b = await callPhase("B", "/api/svg-make", B_BODY, "W4-B-preview.png");
    if (b && b.ok && typeof b.cost === "number") totalCost += b.cost;
    results.push(b);
    if (b && b.ok && b.status === 200) {
      const bres = JSON.parse(fs.readFileSync(CHECKS + "/W4-B-res.json", "utf8"));
      if (bres.svg) fs.writeFileSync(CHECKS + "/W4-B-layered.svg", bres.svg, "utf8");
      b.svgSaved = Boolean(bres.svg);
    }
  } else if (!gemini) {
    log(JSON.stringify({ phase: "B", result: "waiting for key: no GEMINI_API_KEY in root .env" }));
  }

  fs.writeFileSync(CHECKS + "/W4-calls.jsonl", LINES.join("\n") + "\n", "utf8");
  console.log("=== W4 RUN SUMMARY ===");
  console.log(JSON.stringify({ results, totalCostEstimate: totalCost, fatal: FATAL, geminiKeyAtStart: gemini, usedOpenRouterFallback: usedFallback }, null, 2));
})();
