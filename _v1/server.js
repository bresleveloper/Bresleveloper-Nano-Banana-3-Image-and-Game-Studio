// NB3 studio server — W1 build, contract: nb3-studio/build/CONTRACT.md ("server.js — W1")
// + amendment v2 (11 Dec 2026): upstream `usage` in route responses, one JSONL log line per
// upstream call to build/logs/calls.jsonl (base64 redacted, keys/headers never logged).
// + amendment v3 (11 Dec 2026): wrapped-image data URLs take their prefix from the upstream
// media_type (fallback image/png); quick responses carry "mediaType", svg-make previews
// carry "previewType".
// + amendment v5 (11 Dec 2026): /sample/<file.ext> and /sample/<dir>/<file.ext> serve
// images from disk under sample\ (one subdir level, extensions png/jpeg/webp/svg only);
// /sample/scene.svg keeps the pinned route; anything outside sample\ stays 404 (build\ is
// never served).
// Node built-ins only: http, fs, path (+ global fetch, Buffer). No npm, no external libs.

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 4577;
const UPSTREAM_TIMEOUT_MS = 330000; // contract-pinned for the Gemini call; same value reused for OpenRouter
const BODY_LIMIT = 64 * 1024 * 1024;

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/images";

const STATIC_ROUTES = [
  { route: "/", file: "index.html", type: "text/html" },
  { route: "/app.js", file: "app.js", type: "text/javascript" },
  { route: "/style.css", file: "style.css", type: "text/css" },
  { route: "/sample/scene.svg", file: path.join("sample", "scene.svg"), type: "image/svg+xml" },
];

// Amendment v5: dynamic /sample/ statics. One optional subdir level under sample\, strict
// name charset (no dots/slashes outside the extension separator -> no traversal), four
// allowlisted extensions only. /sample/scene.svg stays on the pinned route above.
const SAMPLE_EXT_MIME = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
};
const SAMPLE_ROUTE_RE = /^\/sample\/(?:([A-Za-z0-9_-]+)\/)?([A-Za-z0-9_-]+)\.(png|jpeg|webp|svg)$/i;

// --- call log (amendment v2) -------------------------------------------------
// One JSONL line per UPSTREAM call to build/logs/calls.jsonl. The 503 missing-key
// short-circuit is not an upstream call and logs nothing. Keys, Authorization values and
// request headers are never part of a log entry (headers are never built into the entry);
// base64 data strings inside request/response are replaced by "<base64, N chars>".

const UPSTREAM_LOG_PATH = path.join(__dirname, "build", "logs", "calls.jsonl");
const BASE64_KEY_RE = /^(data|b64|b64_json|inline_data|inlineData)$/i;

function redactBase64(value, key) {
  if (typeof value === "string") {
    if (/^data:[^;,]+;base64,/.test(value)) return "<base64, " + value.length + " chars>";
    if (key && BASE64_KEY_RE.test(key) && value.length > 256 && /^[A-Za-z0-9+/=]+$/.test(value)) {
      return "<base64, " + value.length + " chars>";
    }
    if (value.length > 4096 && /^[A-Za-z0-9+/=]+$/.test(value)) {
      return "<base64, " + value.length + " chars>";
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => redactBase64(v, key));
  if (value && typeof value === "object") {
    const out = {};
    for (const k of Object.keys(value)) out[k] = redactBase64(value[k], k);
    return out;
  }
  return value;
}

function appendCallLog(entry) {
  try {
    fs.mkdirSync(path.dirname(UPSTREAM_LOG_PATH), { recursive: true });
    fs.appendFileSync(UPSTREAM_LOG_PATH, JSON.stringify(entry) + "\n");
  } catch (err) {
    // logging must never break the route response
  }
}

function logEntry(route, provider, payload, started, httpStatus, usage, cost, responseForLog) {
  return {
    ts: new Date(started).toISOString(),
    route: route,
    provider: provider,
    model: payload.model,
    httpStatus: httpStatus,
    ms: Date.now() - started,
    usage: usage,
    cost: cost,
    request: redactBase64(payload),
    response: redactBase64(responseForLog),
  };
}

// --- .env -------------------------------------------------------------------

function readKeys() {
  const keys = {};
  let text = null;
  try {
    text = fs.readFileSync(path.join(__dirname, "..", ".env"), "utf8");
  } catch (err) {
    return keys; // missing .env -> no keys; routes answer 503, server itself still runs
  }
  text = String(text).replace(/^﻿/, ""); // strip BOM if present
  const lineRe = /^\s*([A-Z_]+)\s*=\s*(.*)\s*$/;
  for (const line of text.split(/\r?\n/)) {
    const m = lineRe.exec(line);
    if (m) keys[m[1]] = m[2];
  }
  return keys;
}

// --- small helpers ----------------------------------------------------------

function fail(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > BODY_LIMIT) {
        reject(fail(413, "body too large"));
        return; // stop buffering; drain the rest, don't hold it in memory
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", () => reject(fail(400, "request stream error")));
  });
}

function parseJsonBody(buf) {
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString("utf8"));
  } catch (err) {
    throw fail(400, "invalid JSON body");
  }
}

function stripDataUrl(dataURL) {
  const s = String(dataURL);
  const i = s.indexOf("base64,");
  return i >= 0 ? s.slice(i + 7) : s;
}

function isAbortError(err) {
  return Boolean(err && (err.name === "AbortError" || err.name === "TimeoutError" || err.code === "ABORT_ERR"));
}

// The documented image part carries base64; tolerate plain SVG text just in case.
function svgPartText(data) {
  if (typeof data !== "string") return null;
  if (data.slice(0, 256).trimStart().startsWith("<")) return data;
  return Buffer.from(data, "base64").toString("utf8");
}

function extractUsage(json) {
  if (!json || typeof json !== "object") return null;
  return (json.usage && typeof json.usage === "object") ? json.usage : null;
}

function extractCost(usage) {
  return (usage && usage.cost != null) ? usage.cost : null;
}

// --- route 1 + 2 core: Gemini svg_layering ----------------------------------

async function geminiSvgLayering(keys, route, prompt, size, aspect, imageDataURL) {
  if (!keys.GEMINI_API_KEY) throw fail(503, "no GEMINI_API_KEY in .env");

  const input = [];
  if (imageDataURL !== null && imageDataURL !== undefined) {
    input.push({ type: "image", mime_type: "image/png", data: stripDataUrl(imageDataURL) });
  }
  input.push({ type: "text", text: prompt });

  const payload = {
    model: "gemini-nano-banana-3",
    input: input,
    response_modalities: ["text", "image"],
    generation_config: {
      image_config: { task: "svg_layering" },
      thinking_level: "medium",
    },
    response_format: { type: "image", aspect_ratio: aspect, image_size: size },
  };

  const started = Date.now();
  let httpStatus = null;
  let usage = null;
  let cost = null;
  let responseForLog = null;

  try {
    let res;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
      try {
        res = await fetch(GEMINI_URL, {
          method: "POST",
          headers: {
            "x-goog-api-key": keys.GEMINI_API_KEY,
            "Content-Type": "application/json",
            "Api-Revision": "2026-05-20",
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      const wrapped = isAbortError(err)
        ? fail(504, "gemini: timed out after 330000 ms")
        : fail(502, "gemini request failed: " + (err && err.message ? err.message : String(err)));
      responseForLog = { error: wrapped.message }; // no upstream response existed
      throw wrapped;
    }

    httpStatus = res.status;
    const rawBody = await res.text();
    let json = null;
    try { json = JSON.parse(rawBody); } catch (e) { json = null; }
    responseForLog = json !== null ? json : rawBody.slice(0, 4000);

    if (!res.ok) {
      const detail = (json ? JSON.stringify(json) : String(rawBody)).slice(0, 300).replace(/\s+/g, " ").trim();
      throw fail(502, "gemini " + res.status + ": " + detail);
    }
    if (!json) throw fail(502, "gemini: response was not JSON");

    usage = extractUsage(json);
    cost = extractCost(usage);

    let svg = null;
    let preview = null;
    let previewType = null;
    const steps = Array.isArray(json.steps) ? json.steps : [];
    for (const step of steps) {
      if (!step || step.type !== "model_output") continue;
      const content = Array.isArray(step.content) ? step.content : [];
      for (const part of content) {
        if (!part || part.type !== "image") continue;
        const mime = String(part.mime_type || "");
        if (!svg && /svg/i.test(mime)) svg = svgPartText(part.data);
        else if (!preview && /png/i.test(mime) && typeof part.data === "string") {
          previewType = mime; // amendment v3: preview prefix follows the part's own mime_type
          preview = "data:" + mime + ";base64," + part.data;
        }
      }
    }
    if (!svg && !preview) throw fail(502, "gemini: response had no image part");

    return { svg: svg, preview: preview, previewType: previewType, cost: cost, usage: usage }; // svg=null + preview set -> PNG-only fallback, HTTP 200
  } finally {
    appendCallLog(logEntry(route, "gemini", payload, started, httpStatus, usage, cost, responseForLog));
  }
}

// --- route 3: OpenRouter raster quick preview --------------------------------

async function openrouterQuickImage(keys, route, prompt, aspect, imageDataURL) {
  if (!keys.OPENROUTER_API_KEY) throw fail(503, "no OPENROUTER_API_KEY in .env");

  const payload = {
    model: "google/gemini-nano-banana-3",
    prompt: prompt,
    resolution: "1K",
    aspect_ratio: aspect,
  };
  if (imageDataURL !== null && imageDataURL !== undefined) {
    payload.input_references = [{ type: "image_url", image_url: { url: imageDataURL } }];
  }

  const started = Date.now();
  let httpStatus = null;
  let usage = null;
  let cost = null;
  let responseForLog = null;

  try {
    let res;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
      try {
        res = await fetch(OPENROUTER_URL, {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + keys.OPENROUTER_API_KEY,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      const wrapped = isAbortError(err)
        ? fail(504, "openrouter: timed out after 330000 ms")
        : fail(502, "openrouter request failed: " + (err && err.message ? err.message : String(err)));
      responseForLog = { error: wrapped.message }; // no upstream response existed
      throw wrapped;
    }

    httpStatus = res.status;
    const rawBody = await res.text();
    let json = null;
    try { json = JSON.parse(rawBody); } catch (e) { json = null; }
    responseForLog = json !== null ? json : rawBody.slice(0, 4000);

    if (!res.ok) {
      const detail = (json ? JSON.stringify(json) : String(rawBody)).slice(0, 300).replace(/\s+/g, " ").trim();
      throw fail(502, "openrouter " + res.status + ": " + detail);
    }
    if (!json) throw fail(502, "openrouter: response was not JSON");

    usage = extractUsage(json);
    cost = extractCost(usage);

    const list = Array.isArray(json.data) ? json.data : [];
    const first = list[0] || null;
    const b64 = first && typeof first.b64_json === "string" ? first.b64_json
      : first && typeof first.b64 === "string" ? first.b64
      : null;
    if (!b64) throw fail(502, "openrouter: response had no image part");
    // amendment v3: the wrapped data-URL prefix follows upstream data[0].media_type
    // (fallback "image/png" when absent)
    const mediaType = (first && typeof first.media_type === "string" && first.media_type)
      ? first.media_type
      : "image/png";

    return { png: "data:" + mediaType + ";base64," + b64, mediaType: mediaType, cost: cost, usage: usage };
  } finally {
    appendCallLog(logEntry(route, "openrouter", payload, started, httpStatus, usage, cost, responseForLog));
  }
}

// --- API dispatch -------------------------------------------------------------

async function handleApiPost(req, res, route) {
  const raw = await readBody(req);
  const body = parseJsonBody(raw);
  const keys = readKeys();

  if (route === "/api/svg-make" || route === "/api/rebuild") {
    if (typeof body.prompt !== "string" || body.prompt.length === 0) throw fail(400, "missing prompt");
    const size = typeof body.size === "string" ? body.size : "2K";
    const aspect = typeof body.aspect === "string" ? body.aspect : "1:1";
    const image = body.image == null ? null : body.image;
    if (image !== null && typeof image !== "string") throw fail(400, "image must be a data URL string");
    const out = await geminiSvgLayering(keys, route, body.prompt, size, aspect, image);
    sendJson(res, 200, out);
    return;
  }

  if (route === "/api/quick") {
    if (typeof body.prompt !== "string" || body.prompt.length === 0) throw fail(400, "missing prompt");
    const aspect = typeof body.aspect === "string" ? body.aspect : "1:1";
    const imageDataURL = body.imageDataURL == null ? null : body.imageDataURL;
    if (imageDataURL !== null && typeof imageDataURL !== "string") {
      throw fail(400, "imageDataURL must be a data URL string");
    }
    const out = await openrouterQuickImage(keys, route, body.prompt, aspect, imageDataURL);
    sendJson(res, 200, out);
    return;
  }

  throw fail(404, "not found: " + route);
}

// --- request routing ----------------------------------------------------------

async function handle(req, res) {
  const route = String(req.url || "/").split("?")[0];
  try {
    if (route.startsWith("/api/")) {
      if (req.method !== "POST") {
        sendJson(res, 405, { error: "POST only for " + route });
        return;
      }
      await handleApiPost(req, res, route);
      return;
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      sendJson(res, 405, { error: "GET only for this route" });
      return;
    }
    const st = STATIC_ROUTES.find((s) => s.route === route);
    if (!st) {
      // amendment v5: dynamic sample statics (sample\<file.ext> or sample\<dir>\<file.ext>)
      const sm = SAMPLE_ROUTE_RE.exec(route);
      if (sm) {
        const dir = sm[1] ? sm[1] : "";
        const ext = sm[3].toLowerCase();
        const file = path.join(__dirname, "sample", dir, sm[2] + "." + sm[3]);
        let data = null;
        try {
          data = fs.readFileSync(file);
        } catch (err) {
          const rel = (dir ? dir + "/" : "") + sm[2] + "." + sm[3];
          sendJson(res, 404, { error: "not found: " + route + " (missing file: sample/" + rel + ")" });
          return;
        }
        res.writeHead(200, { "Content-Type": SAMPLE_EXT_MIME[ext], "Content-Length": data.length });
        res.end(req.method === "HEAD" ? undefined : data);
        return;
      }
      sendJson(res, 404, { error: "not found: " + route });
      return;
    }
    let data = null;
    try {
      data = fs.readFileSync(path.join(__dirname, st.file));
    } catch (err) {
      sendJson(res, 404, { error: "not found: " + route + " (missing file: " + st.file.replace(/\\/g, "/") + ")" });
      return;
    }
    res.writeHead(200, { "Content-Type": st.type, "Content-Length": data.length });
    res.end(req.method === "HEAD" ? undefined : data);
  } catch (err) {
    const status = err && err.status ? err.status : 500;
    const message = err && err.message ? err.message : "internal error";
    if (!res.headersSent) sendJson(res, status, { error: message });
    else res.end();
  }
}

// --- server -------------------------------------------------------------------

const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    const status = err && err.status ? err.status : 500;
    const message = err && err.message ? err.message : "internal error";
    if (!res.headersSent) sendJson(res, status, { error: message });
    else res.end();
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("NB3 studio on http://localhost:4577");
});
