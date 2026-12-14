/* NB3 studio — W2 build. Vanilla JS, no libraries. */
"use strict";

const PCT_THRESHOLD = 0.85;   // bbox >= 85% of viewBox area => kind "bg"
const SNAP_MAX = 2048;        // snapshot / per-item raster max side, px
const NS_SVG = "http://www.w3.org/2000/svg";
const NON_ITEM = /^(defs|metadata|desc|title|style|script|filter|clipPath|mask|symbol|marker|pattern)$/i;
const REBUILD_TMPL =
  "Rebuild this scene as a self-contained editable layered SVG. Same items, same style. " +
  "Apply exactly these proportional changes; everything else stays identical. Re-render " +
  "shadows and lighting to match the new placement. Separate the image into an inpainted " +
  "background layer, movable foreground object layers (up to 16), and live editable text.\n" +
  "Changes (frame % = percent of the picture):\n";
const MAKE_ADD =
  "Separate the image into an inpainted background layer, movable foreground object layers " +
  "(up to 16), and live editable text.";
const REBUILD_BUSY = "NB3 is rebuilding (1–4 minutes)…";
const WHEEL_SPIN_DEG = 5;      // wheel spin rate per notch, deg
const WHEEL_SCALE_STEP = 1.05; // ctrl+wheel scale factor per notch
/* phase 3d constants live below the pane/fan constants (TURN_*, SHEAR_FACTOR, DEPTH_*, ORBIT_*) */
const KEY_DEFAULT = "#ff00ff"; // chroma key default (local keying; the SPLIT prompt stays literal #FF00FF)
const PRESET_DIR = "sample/presets/";
const PRESET_FILES = {
  poster: PRESET_DIR + "poster.png",
  posterSax: PRESET_DIR + "sax-cutout.png",
  splitSax: PRESET_DIR + "split-sax.png",
  rebuildStar: PRESET_DIR + "rebuild-star.png",
  posterBerlin: PRESET_DIR + "poster-berlin.png",
};
const REBUILD_TMPL_OR = REBUILD_TMPL.replace(
  "as a self-contained editable layered SVG",
  "as this exact picture"
);
function splitPrompt(line){
  return "Isolate exactly one element from this image: " + line +
    ". Output the same full-frame composition where that element is unchanged and " +
    "every other pixel is plain solid #FF00FF magenta. Nothing else changes.";
}

function $(id){ return document.getElementById(id); }
const canvas = $("stage");
const ctx = canvas.getContext("2d");
const el = {
  prompt: $("prompt"), aspect: $("aspect"), makeBtn: $("makeBtn"), quickBtn: $("quickBtn"),
  loadSampleBtn: $("loadSampleBtn"), itemList: $("itemList"), status: $("status"),
  spread: $("spread"), spreadVal: $("spreadVal"), snapBtn: $("snapBtn"),
  saveSvgBtn: $("saveSvgBtn"), rebuildBtn: $("rebuildBtn"), busyBanner: $("busyBanner"),
  histList: $("histList"), snapPrev: $("snapPrev"), snapPrevWrap: $("snapPrevWrap"),
  quickPrev: $("quickPrev"), quickPrevWrap: $("quickPrevWrap"),
  splitBtn: $("splitBtn"), splitList: $("splitList"), splitKey: $("splitKey"),
  splitTol: $("splitTol"), tolVal: $("tolVal"), orOnly: $("orOnly"),
  lean: $("lean"), leanVal: $("leanVal"),
  presetPoster: $("presetPoster"), presetPosterSax: $("presetPosterSax"),
  presetSplitSax: $("presetSplitSax"), presetRebuildStar: $("presetRebuildStar"),
  presetPosterBerlin: $("presetPosterBerlin"),
  loadImageBtn: $("loadImageBtn"), loadImageFile: $("loadImageFile"),
};

/* state: rounds[] = {items, svgText, viewBox, cost|null} */
let rounds = [];
let cur = -1;
let spread = 1;
let orbit = 0;               // whole-deck orbit, degrees (phase 3d)
let lean = 7;                // fan tilt slider, degrees (phase 3e; default = FAN_LEAN_DEFAULT)
let mode = "openrouter";     // "openrouter" (default) | "svg"
let busyFlag = false;
let snapDataURL = null;
const stage = { scale: 1 };   // canvas px per viewBox unit

const fmt = (v) => String(Math.round(v * 100) / 100);
const r3  = (v) => String(Math.round(v * 1000) / 1000);
const pctStr = (v) => fmt(v) + "%";

/* hidden measurement svg for getBBox() of parsed nodes */
const measSvg = document.createElementNS(NS_SVG, "svg");
measSvg.setAttribute("width", "10");
measSvg.setAttribute("height", "10");
measSvg.style.cssText = "position:absolute;left:-9999px;top:-9999px;opacity:0";
document.body.appendChild(measSvg);

/* ---------- parse ---------- */
function readViewBox(root){
  const raw = root.getAttribute("viewBox");
  if (raw){
    const p = raw.trim().split(/[\s,]+/).map(Number);
    if (p.length === 4 && p.every(Number.isFinite)) return { x:p[0], y:p[1], w:p[2], h:p[3] };
  }
  const w = parseFloat(root.getAttribute("width"));
  const h = parseFloat(root.getAttribute("height"));
  if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) return { x:0, y:0, w, h };
  return { x:0, y:0, w:1024, h:1024 };
}

function measureNode(parsedDoc, child, vb){
  measSvg.setAttribute("viewBox", vb.x + " " + vb.y + " " + vb.w + " " + vb.h);
  let clone = null;
  try { clone = document.importNode(child, true); measSvg.appendChild(clone); } catch(e){ return null; }
  let bb = null;
  try { bb = clone.getBBox(); } catch(e){ bb = null; }
  measSvg.removeChild(clone);
  return bb;
}

function classifyNode(parsedDoc, child, vb){
  const isText = !!(child.localName && child.localName.indexOf("text") === 0);
  const bb = measureNode(parsedDoc, child, vb);   // text measured too — browser lays it out here
  if (isText) return { kind:"text", bb };
  let kind = (child.localName === "g") ? "group" : "image";
  if (bb && vb.w > 0 && vb.h > 0){
    const ratio = (bb.width * bb.height) / (vb.w * vb.h);
    if (ratio >= PCT_THRESHOLD) kind = "bg";
  }
  return { kind, bb };
}

function parseScene(svgText){
  const doc = new DOMParser().parseFromString(svgText, "image/svg+xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("The SVG could not be parsed.");
  const root = doc.documentElement;
  const vb = readViewBox(root);
  const items = [];
  const defsParts = [];
  let layerN = 0;
  for (const child of Array.from(root.children)){
    if (child.localName === "defs"){
      defsParts.push(new XMLSerializer().serializeToString(child));
      continue;
    }
    if (!child.localName || NON_ITEM.test(child.localName)) continue;
    const info = classifyNode(doc, child, vb);
    const bb = info.bb || { x:0, y:0, width:0, height:0 };
    const name = child.getAttribute("id") || child.getAttribute("data-name") || ("Layer " + (++layerN));
    const cxPct = (vb.w > 0 && bb.width > 0) ? ((bb.x + bb.width / 2 - vb.x) / vb.w) * 100 : 50;
    const cyPct = (vb.h > 0 && bb.height > 0) ? ((bb.y + bb.height / 2 - vb.y) / vb.h) * 100 : 50;
    items.push({
      name: String(name),
      kind: info.kind,                                  // "group"|"text"|"image"|"bg"
      z: items.length,
      orig: { cxPct, cyPct, rotZ: 0, scale: 1 },
      manual: { dx:0, dy:0, rotZ:0, rotX:0, rotY:0, depth:0, scale:1 },
      hidden: info.kind === "bg",
      origHidden: info.kind === "bg",
      moveWithSpread: false,                            // bg only: "move background"
      markup: new XMLSerializer().serializeToString(child),
      bb: { x:bb.x, y:bb.y, w:bb.width, h:bb.height },
      raster: null, rasterFailed: false,
    });
  }
  return { items, vb, rootTag: isolatedStartTag(root), defsMarkup: defsParts.join("") };
}

function isolatedStartTag(root){
  let tag = new XMLSerializer().serializeToString(root.cloneNode(false));
  if (tag.slice(-2) === "/>") tag = tag.slice(0, -2) + ">";
  return tag;
}

/* ---------- rasterization ---------- */
function loadImage(url){
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("SVG layer raster failed"));
    img.src = url;
  });
}

async function rasterizeItem(rootTag, defsMarkup, item, vb){
  if (!(vb.w > 0) || !(vb.h > 0) || !(item.bb.w > 0) || !(item.bb.h > 0)){
    item.rasterFailed = true;
    return;
  }
  let rs = 2 * stage.scale;                 // offscreen at 2x display size
  const maxSide = Math.max(item.bb.w, item.bb.h) * rs;
  if (maxSide > SNAP_MAX) rs = SNAP_MAX / Math.max(item.bb.w, item.bb.h);
  if (rs < 1) rs = 1;
  const cw = Math.max(1, Math.ceil(item.bb.w * rs));
  const ch = Math.max(1, Math.ceil(item.bb.h * rs));
  const docText = rootTag + defsMarkup + item.markup + "</svg>";
  const url = URL.createObjectURL(new Blob([docText], { type:"image/svg+xml;charset=utf-8" }));
  try {
    const img = await loadImage(url);
    const c = document.createElement("canvas");
    c.width = cw; c.height = ch;
    const cc = c.getContext("2d");
    cc.drawImage(img, -item.bb.x * rs, -item.bb.y * rs, vb.w * rs, vb.h * rs);
    item.raster = c;
  } catch(e){
    item.rasterFailed = true;
  } finally {
    URL.revokeObjectURL(url);
  }
}
/* ---------- rounds / raster driver ---------- */
function viewBoxOfCurrent(){
  const r = rounds[cur];
  if (r) return r.viewBox;
  return { x:0, y:0, w:1024, h:1024 };
}

async function newRound(svgText, cost){
  let parsed;
  try { parsed = parseScene(svgText); }
  catch(e){ setStatus(errText(e), true); return null; }
  const r = { items: parsed.items, svgText, viewBox: parsed.vb, cost: cost == null ? null : cost,
              rootTag: parsed.rootTag, defsMarkup: parsed.defsMarkup,
              rasterDone: false, rasterRunning: false };
  rounds.push(r);
  cur = rounds.length - 1;
  buildHistory(); buildItemList(); render();
  await ensureRaster(r);
  return r;
}

async function ensureRaster(r){
  if (!r || r.rasterDone || r.rasterRunning) return;
  r.rasterRunning = true;
  try {
    for (let i = 0; i < r.items.length; i++){
      if (r.items[i].raster || r.items[i].rasterFailed) continue;
      setStatus("Rasterizing layers " + (i + 1) + "/" + r.items.length + "…");
      await rasterizeItem(r.rootTag, r.defsMarkup, r.items[i], r.viewBox);
    }
    r.rasterDone = true;
  } finally {
    r.rasterRunning = false;
  }
  render();
  setStatus("Round " + (cur + 1) + " on stage — " + r.items.length + " items.");
}

/* ---------- OpenRouter composite rounds ---------- */
function loadImageForComposite(png){
  return loadImage(png);
}

async function newCompositeRound(png, cost, carriedItems){
  const img = await loadImageForComposite(png);
  const W = img.naturalWidth || 1024;
  const H = img.naturalHeight || 1024;
  const vb = { x:0, y:0, w:W, h:H };
  const bgCanvas = document.createElement("canvas");
  bgCanvas.width = W; bgCanvas.height = H;
  bgCanvas.getContext("2d").drawImage(img, 0, 0);
  const bgItem = {
    name: "composite", kind: "bg", z: 0,
    orig: { cxPct:50, cyPct:50, rotZ:0, scale:1 },
    manual: { dx:0, dy:0, rotZ:0, rotX:0, rotY:0, depth:0, scale:1 },
    hidden: false, origHidden: false, moveWithSpread: false,
    markup: "", bb: { x:0, y:0, w:W, h:H },
    raster: bgCanvas, rasterFailed: false,
  };
  const carried = (carriedItems || []).map((it) => Object.assign({}, it, {
    manual: Object.assign({}, it.manual),
    orig: Object.assign({}, it.orig),
    bb: Object.assign({}, it.bb),
  }));
  carried.forEach((it, i) => { it.z = i + 1; });
  const r = {
    items: [bgItem].concat(carried), svgText: null, viewBox: vb,
    cost: cost == null ? null : cost,
    png, composite: true, rasterDone: true, rasterRunning: false,
    rootTag: "", defsMarkup: "",
  };
  rounds.push(r);
  cur = rounds.length - 1;
  buildHistory(); buildItemList(); render();
  return r;
}

function hexToRgb(hex){
  const s = String(hex || KEY_DEFAULT).replace("#", "");
  const full = s.length === 3 ? s.split("").map((ch) => ch + ch).join("") : s;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/* chroma-key a full-frame split result into a cropped transparent cutout item */
async function chromaKeyCutout(pngURL, keyHex, tol, line, round){
  const img = await loadImage(pngURL);
  const W = img.naturalWidth || round.viewBox.w || 1024;
  const H = img.naturalHeight || round.viewBox.h || 1024;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const cc = c.getContext("2d");
  cc.drawImage(img, 0, 0);
  const data = cc.getImageData(0, 0, W, H);
  const p = data.data;
  const k = hexToRgb(keyHex);
  const kr = k.r, kg = k.g, kb = k.b;
  const thr = (tol / 100) * 441.67;              // 0..100 tolerance vs max RGB distance
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let i = 0; i < p.length; i += 4){
    if (p[i + 3] === 0) continue;
    const r0 = p[i], g0 = p[i + 1], b0 = p[i + 2];
    const dist = Math.sqrt((r0 - kr) * (r0 - kr) + (g0 - kg) * (g0 - kg) + (b0 - kb) * (b0 - kb));
    if (dist <= thr){ p[i + 3] = 0; continue; }   // keyed out
    const a = Math.min(255, Math.round(255 * (dist - thr) / (0.5 * thr + 1)));  // soft edge
    const m = (r0 + b0) / 2;                       // basic despill (magenta key):
    if (m > g0){                                   // pull red/blue toward green
      const e = (m - g0) * 0.5;
      p[i] = Math.max(0, r0 - e);
      p[i + 2] = Math.max(0, b0 - e);
    }
    p[i + 3] = a;
    if (a >= 128){                                  // opaque-pixel bbox
      const x = (i / 4) % W, y = Math.floor(i / 4 / W);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  cc.putImageData(data, 0, 0);
  if (maxX < 0) return null;                       // nothing kept
  const pad = 1;
  const bx = Math.max(0, minX - pad), by = Math.max(0, minY - pad);
  const bw = Math.min(W, maxX + 1 + pad) - bx, bh = Math.min(H, maxY + 1 + pad) - by;
  const cut = document.createElement("canvas");
  cut.width = Math.max(1, bw); cut.height = Math.max(1, bh);
  cut.getContext("2d").drawImage(c, bx, by, bw, bh, 0, 0, bw, bh);
  const cutURL = cut.toDataURL("image/png");
  const vb = round.viewBox;
  return {
    name: line, kind: "cutout", z: round.items.length,
    orig: { cxPct: ((bx + bw / 2) / vb.w) * 100, cyPct: ((by + bh / 2) / vb.h) * 100, rotZ:0, scale:1 },
    manual: { dx:0, dy:0, rotZ:0, rotX:0, rotY:0, depth:0, scale:1 },
    hidden: false, origHidden: false, moveWithSpread: false,
    markup: "", bb: { x:bx, y:by, w:bw, h:bh },
    raster: cut, rasterFailed: false, cutoutURL: cutURL,
  };
}

/* ---------- LOAD section (local presets + file picker, zero API calls) ---------- */
async function localImageData(src){
  let url = src, revoke = false;
  if (!/^data:/i.test(src)){
    const res = await fetch(src);
    if (!res.ok) throw new Error("Preset fetch failed: HTTP " + res.status + " for " + src);
    const blob = await res.blob();
    url = URL.createObjectURL(blob);
    revoke = true;
  }
  try {
    const img = await loadImage(url);
    const c = document.createElement("canvas");
    const w = img.naturalWidth || 1024, h = img.naturalHeight || 1024;
    c.width = w; c.height = h;
    c.getContext("2d").drawImage(img, 0, 0);
    return { png: c.toDataURL("image/png"), w, h };
  } finally {
    if (revoke) URL.revokeObjectURL(url);
  }
}

/* full-frame placement of a transparent cutout PNG over the composite frame, then the
   same opaque-pixel bbox + crop + item shape the chroma-key path produces */
async function cutoutItemFromAlpha(cutURL, frameW, frameH, name){
  const img = await loadImage(cutURL);
  const c = document.createElement("canvas");
  c.width = frameW; c.height = frameH;
  const cc = c.getContext("2d");
  cc.drawImage(img, 0, 0, frameW, frameH);
  const p = cc.getImageData(0, 0, frameW, frameH).data;
  let minX = frameW, minY = frameH, maxX = -1, maxY = -1;
  for (let i = 0; i < p.length; i += 4){
    if (p[i + 3] < 128) continue;
    const x = (i / 4) % frameW, y = Math.floor(i / 4 / frameW);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (maxX < 0) return null;
  const pad = 1;
  const bx = Math.max(0, minX - pad), by = Math.max(0, minY - pad);
  const bw = Math.min(frameW, maxX + 1 + pad) - bx, bh = Math.min(frameH, maxY + 1 + pad) - by;
  const cut = document.createElement("canvas");
  cut.width = Math.max(1, bw); cut.height = Math.max(1, bh);
  cut.getContext("2d").drawImage(c, bx, by, bw, bh, 0, 0, bw, bh);
  const z = 1; // newCompositeRound's carried map renumbers anyway
  return {
    name: String(name), kind: "cutout", z,
    orig: { cxPct: ((bx + bw / 2) / frameW) * 100, cyPct: ((by + bh / 2) / frameH) * 100, rotZ:0, scale:1 },
    manual: { dx:0, dy:0, rotZ:0, rotX:0, rotY:0, depth:0, scale:1 },
    hidden: false, origHidden: false, moveWithSpread: false,
    markup: "", bb: { x:bx, y:by, w:bw, h:bh },
    raster: cut, rasterFailed: false, cutoutURL: cut.toDataURL("image/png"),
  };
}

async function presetComposite(src, label){
  setBusy(true, "Loading " + label + " (local)…");
  try {
    const data = await localImageData(src);
    const r = await newCompositeRound(data.png, null, []);
    setStatus(label + " loaded · " + r.items.length + " item(s) · no API call.");
  } catch(e){
    setStatus(errText(e), true);
  } finally {
    setBusy(false, null);
  }
}

async function presetPosterSax(){
  setBusy(true, "Loading preset Poster + sax cutout (local)…");
  try {
    const poster = await localImageData(PRESET_FILES.poster);
    const cut = await localImageData(PRESET_FILES.posterSax);
    const sax = await cutoutItemFromAlpha(cut.png, poster.w, poster.h, "sax");
    if (!sax) setStatus("The sax cutout PNG has no opaque pixels — composite loaded without it.", true);
    const r = await newCompositeRound(poster.png, null, sax ? [sax] : []);
    setStatus("Poster + sax cutout loaded · " + r.items.length + " item(s) · no API call.");
  } catch(e){
    setStatus(errText(e), true);
  } finally {
    setBusy(false, null);
  }
}

async function loadImageFile(file){
  setBusy(true, "Loading " + file.name + " (local)…");
  try {
    const dataURL = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.onerror = () => reject(new Error("Could not read the file."));
      fr.readAsDataURL(file);
    });
    const r = await newCompositeRound(dataURL, null, []);
    setStatus(file.name + " loaded as composite · " + r.items.length + " item(s) · no API call.");
  } catch(e){
    setStatus(errText(e), true);
  } finally {
    setBusy(false, null);
  }
}

async function split(){
  const r = rounds[cur];
  if (!r || !r.composite){
    setStatus('SPLIT needs an OpenRouter composite round — press MAKE (OpenRouter mode) first.', true);
    return;
  }
  const lines = el.splitList.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (!lines.length){ setStatus("The item list is empty.", true); return; }
  let tol = parseFloat(el.splitTol.value);
  if (!Number.isFinite(tol)) tol = 30;
  tol = Math.min(100, Math.max(0, tol));
  const keyHex = el.splitKey.value || KEY_DEFAULT;
  setBusy(true, "SPLIT is working (≈ $0.05 per item)…");
  try {
    let added = 0, total = 0, anyCost = false;
    for (let i = 0; i < lines.length; i++){
      const line = lines[i];
      setStatus('SPLIT ' + (i + 1) + '/' + lines.length + ' "' + line + '" — calling OpenRouter…');
      const data = await postJSON("/api/quick", {
        prompt: splitPrompt(line),
        aspect: aspectFromViewBox(r.viewBox),
        imageDataURL: r.png,
      }, "quick");
      if (!data || !data.png) throw new Error('SPLIT call for "' + line + '" returned no image.');
      if (data.cost != null){ total += Number(data.cost); anyCost = true; }
      const withCost = data.cost != null ? ' · cost ' + fmt(data.cost) : '';
      setStatus('SPLIT ' + (i + 1) + '/' + lines.length + ' "' + line + '" — chroma-keying' + withCost);
      const item = await chromaKeyCutout(data.png, keyHex, tol, line, r);
      if (item){
        r.items.push(item);
        added++;
        render(); buildItemList();
      } else {
        setStatus('"' + line + '": no opaque pixels kept after keying — skipped.', true);
      }
    }
    if (anyCost) r.cost = (r.cost == null ? 0 : r.cost) + total;
    buildHistory();
    setStatus('SPLIT done — ' + added + ' cutout item(s)' + (anyCost ? ' · total cost ' + fmt(total) : '') + '.');
  } catch(e){
    setStatus(errText(e), true);
  } finally {
    setBusy(false, null);
  }
}


/* ---------- stage + render math ---------- */
function fitStage(){
  const vb = viewBoxOfCurrent();
  const wrap = $("stagewrap");
  const availW = Math.max(64, wrap.clientWidth - 28);
  const availH = Math.max(64, wrap.clientHeight - 28);
  const dpr = window.devicePixelRatio || 1;
  let k = Math.min(availW / vb.w, availH / vb.h);
  if (!(k > 0)) k = 1;
  canvas.width = Math.max(32, Math.round(vb.w * k * dpr));
  canvas.height = Math.max(32, Math.round(vb.h * k * dpr));
  canvas.style.width = Math.round(vb.w * k) + "px";
  canvas.style.height = Math.round(vb.h * k) + "px";
  stage.scale = (canvas.width / vb.w) || 1;
}

const FAN_STEP_W = 0.0533;     // +frame per rank at s=1 (point 3)
const FAN_STEP_H = 0.0278;     // -frame per rank at s=1
const FAN_LEAN_DEFAULT = 7;    // phase 3e: default of the LEAN (fan tilt) slider, degrees
const FAN_WIDTH_STEP = 0.015;  // deeper pane width ×(1+0.015k), height unchanged (point 6)
const PANE_PAD_W = 0.04;       // pane = bbox + 4% frame padding per side (point 5)
const PANE_PAD_H = 0.04;
const PANE_RADIUS = 0.07;      // corner radius = 7% of pane height
const PANE_STROKE = "#C8C8CE";
const PANE_STROKE_W = 1.8;
/* phase 3d — full 3D turn + space movement (all named for later tuning) */
const TURN_DEG_PER_PX = 0.5;   // alt+drag degrees per pixel (pin 2)
const TURN_CLAMP = 89.9;       // never a true zero-width line (pin 2)
const SCALE_FLOOR = 0.03;      // floor for scaleX/scaleY cosines (pin 3)
const SHEAR_FACTOR = 0.25;     // rotY shear along Y = 0.25 × sin(rotY) (pin 3)
const DEPTH_STEP = 0.25;       // shift+wheel depth per notch (pin 4)
const DEPTH_CLAMP = 3;         // manual.depth clamp ±3 (pin 4)
const ORBIT_MAX = 45;          // whole-deck orbit clamp, degrees (pin 5)
const ORBIT_DEG_PER_PX = 0.5;  // orbit degrees per pixel (pin 5)
const ORBIT_SHEAR = 0.35;      // orbit shear coefficient × orbit-rad × depth falloff (pin 5)

/* phase 3c: dense depth ranks over visible items, topmost = nearest (k=0),
   composite/background deepest (largest k); re-derived every frame so add/hide stay dense */
function assignFanRanks(r){
  if (!r) return;
  for (const it of r.items){ it.fanK = null; it._ke = null; }
  const visible = r.items.filter((it) => !it.hidden);
  visible.sort((a, b) => b.z - a.z);
  visible.forEach((it, i) => { it.fanK = i; it._ke = i + (it.manual.depth || 0); });
  r._maxKe = visible.length ? Math.max.apply(null, visible.map((it) => it._ke)) : 0;
}

/* pane geometry in viewBox units: full frame for the composite/background,
   otherwise bbox + 4% frame padding per side; deeper sheets wider, centered;
   width/depth growth driven by k_eff (phase 3d) */
function paneDimsFor(it, vb){
  const full = it.kind === "bg";
  const k = it._ke != null ? it._ke : (it.fanK || 0);
  let w = full ? it.bb.w : it.bb.w + 2 * PANE_PAD_W * vb.w;
  let h = full ? it.bb.h : it.bb.h + 2 * PANE_PAD_H * vb.h;
  w *= (1 + FAN_WIDTH_STEP * k);
  return { w, h, rx: PANE_RADIUS * h };
}

function drawPane(it, unitPx, vb){
  const d = paneDimsFor(it, vb);
  ctx.strokeStyle = PANE_STROKE;
  ctx.lineWidth = PANE_STROKE_W;
  roundRectPath(ctx, -(d.w * unitPx) / 2, -(d.h * unitPx) / 2, d.w * unitPx, d.h * unitPx, d.rx * unitPx);
  ctx.stroke();   // empty glass: fill stays transparent
}

function roundRectPath(c, x, y, w, h, r){
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function paneRectSvgString(d){
  return '<rect x="' + r3(-d.w / 2) + '" y="' + r3(-d.h / 2) + '" width="' + r3(d.w) +
    '" height="' + r3(d.h) + '" rx="' + r3(d.rx) + '" fill="none" stroke="' +
    PANE_STROKE + '" stroke-width="' + PANE_STROKE_W + '"/>';
}

function paneRectSvgElement(doc, d){
  const rect = doc.createElementNS(NS_SVG, "rect");
  rect.setAttribute("x", r3(-d.w / 2)); rect.setAttribute("y", r3(-d.h / 2));
  rect.setAttribute("width", r3(d.w)); rect.setAttribute("height", r3(d.h));
  rect.setAttribute("rx", r3(d.rx));
  rect.setAttribute("fill", "none");
  rect.setAttribute("stroke", PANE_STROKE);
  rect.setAttribute("stroke-width", String(PANE_STROKE_W));
  return rect;
}

/* phase 3c render math: assembled center + manual + fan offset (2D push removed) */
/* phase 3c/3d render math: assembled center + manual + fan offset driven by
   k_eff = rank + manual.depth (2D push removed) */
function itemPos(it, ax, ay, cw, ch){
  const ke = it._ke != null ? it._ke
    : (it.fanK != null ? it.fanK + (it.manual.depth || 0) : null);
  const x = (it.orig.cxPct / 100) * cw + (it.manual.dx / 100) * cw;
  const y = (it.orig.cyPct / 100) * ch + (it.manual.dy / 100) * ch;
  let fx = 0, fy = 0;
  if (spread > 0 && ke != null){
    fx = (FAN_STEP_W * ke * spread) * cw;
    fy = -(FAN_STEP_H * ke * spread) * ch;
  }
  return { x: x + fx, y: y + fy };
}

function render(){
  fitStage();
  ctx.fillStyle = "#FFFFFF";            // point 7: stage bg #FFFFFF
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const r = rounds[cur];
  const ax = canvas.width / 2, ay = canvas.height / 2;
  if (!r){
    ctx.fillStyle = "#525b73";
    ctx.font = "16px system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("NB3 STUDIO — MAKE, QUICK or DEV: LOAD SAMPLE", ax, ay);
    return;
  }
  assignFanRanks(r);
  const s = stage.scale;
  const fanOn = spread > 0;             // s=0: assembled — no fan offsets, no lean, no panes
  const rad = Math.PI / 180;
  for (const it of r.items){            // array order = z ascending = deepest drawn first (point 7)
    if (it.hidden) continue;
    const p = itemPos(it, ax, ay, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(p.x, p.y);
    if (fanOn && lean !== 0) ctx.transform(1, Math.tan((lean * Math.min(1, spread)) * rad), 0, 1, 0, 0);    if (fanOn && orbit !== 0){          // pin 5: whole-deck orbit shear, deepest panes least
      const c = ORBIT_SHEAR * (orbit * rad) * (1 - it._ke / (r._maxKe + 1));
      if (c) ctx.transform(1, 0, c, 1, 0, 0);
    }
    const rY = it.manual.rotY || 0, rX = it.manual.rotX || 0;
    if (rY){                            // pin 3: turn Y — squeeze + near-edge slide
      ctx.transform(Math.max(SCALE_FLOOR, Math.cos(rY * rad)), SHEAR_FACTOR * Math.sin(rY * rad), 0, 1, 0, 0);
    }
    if (rX){                            // pin 3: turn X — squash + skewY (old tilt behaviour)
      ctx.transform(1, Math.tan(rX * rad), 0, Math.max(SCALE_FLOOR, Math.cos(rX * rad)), 0, 0);
    }
    const sc = it.orig.scale * it.manual.scale;
    if (sc !== 1) ctx.scale(sc, sc);
    if (it.manual.rotZ) ctx.rotate(it.manual.rotZ * rad);   // pin 3: flat spin applied last
    if (fanOn) drawPane(it, s, r.viewBox);         // glass pane behind every item's raster
    const w = it.bb.w * s, h = it.bb.h * s;
    if (it.raster){
      ctx.drawImage(it.raster, -w / 2, -h / 2, w, h);
    } else if (it.rasterFailed || !(w > 0)){
      ctx.strokeStyle = "#ff5d5d"; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.strokeRect(-w / 2 || -20, -h / 2 || -20, w || 40, h || 40);
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = "#525b73"; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.strokeRect(-w / 2 || -20, -h / 2 || -20, w || 40, h || 40);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

/* ---------- snapshot ---------- */
function snapshotData(){
  if (!rounds[cur]) return null;
  const w = canvas.width, h = canvas.height;
  const k = Math.min(1, SNAP_MAX / Math.max(w, h));   // up to 2048 px max side
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  const cc = c.getContext("2d");
  cc.drawImage(canvas, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

/* ---------- change sheet ---------- */
function manualChanged(it){
  const m = it.manual;
  return m.dx !== 0 || m.dy !== 0 || m.rotZ !== 0 || m.rotX !== 0 || m.rotY !== 0 ||
    m.depth !== 0 || m.scale !== 1;
}

function changeSheet(){
  const r = rounds[cur];
  if (!r) return "";
  const lines = [];
  for (const it of r.items){
    if (!manualChanged(it) && it.hidden === it.origHidden) continue;
    const nx = it.orig.cxPct + it.manual.dx;
    const ny = it.orig.cyPct + it.manual.dy;
    const ns = it.orig.scale * it.manual.scale;
    const nrot = it.orig.rotZ + it.manual.rotZ;
    const rY = it.manual.rotY || 0, rX = it.manual.rotX || 0;
    const turn = (Math.abs(rY) + Math.abs(rX)) > 2
      ? ", turn Y " + fmt(rY) + "deg X " + fmt(rX) + "deg" : "";
    lines.push(
      '- item "' + it.name + '": pos ' +
      pctStr(it.orig.cxPct) + "," + pctStr(it.orig.cyPct) + " -> " + pctStr(nx) + "," + pctStr(ny) +
      " (frame %), rot " + fmt(it.orig.rotZ) + " -> " + fmt(nrot) + "deg" + turn + ", scale " +
      fmt(it.orig.scale) + " -> " + fmt(ns) + ", z " + it.z + " -> " + it.z +
      ", hidden " + (it.hidden ? 1 : 0)
    );
  }
  return lines.join("\n");
}

/* ---------- baked SVG ---------- */
function bakeTransformListFor(it, vb, sp, maxKe){
  const ox = vb.x + (it.orig.cxPct / 100) * vb.w;
  const oy = vb.y + (it.orig.cyPct / 100) * vb.h;
  const ke = it._ke != null ? it._ke : 0;
  let cx = ox + (it.manual.dx / 100) * vb.w;
  let cy = oy + (it.manual.dy / 100) * vb.h;
  if (sp > 0 && it.fanK != null){
    cx += (FAN_STEP_W * ke * sp) * vb.w;
    cy -= (FAN_STEP_H * ke * sp) * vb.h;
  }
  const rad = Math.PI / 180;
  const list = ["translate(" + r3(cx) + "," + r3(cy) + ")"];
  if (sp > 0 && lean !== 0) list.push("skewY(" + r3(lean * Math.min(1, sp)) + ")");
  if (sp > 0 && orbit !== 0){
    list.push("matrix(1,0," + r3(ORBIT_SHEAR * (orbit * rad) * (1 - ke / (maxKe + 1))) + ",1,0,0)");
  }
  const rY = it.manual.rotY || 0;
  if (rY) list.push("matrix(" + r3(Math.max(SCALE_FLOOR, Math.cos(rY * rad))) + "," +
    r3(SHEAR_FACTOR * Math.sin(rY * rad)) + ",0,1,0,0)");
  const rX = it.manual.rotX || 0;
  if (rX) list.push("matrix(1," + r3(Math.tan(rX * rad)) + ",0," +
    r3(Math.max(SCALE_FLOOR, Math.cos(rX * rad))) + ",0,0)");
  const sc = it.orig.scale * it.manual.scale;
  if (sc !== 1) list.push("scale(" + r3(sc) + "," + r3(sc) + ")");
  if (it.manual.rotZ) list.push("rotate(" + r3(it.manual.rotZ) + ")");
  list.push("translate(" + r3(-ox) + "," + r3(-oy) + ")");
  return list.join(" ");
}

function bakedSvgText(){
  const r = rounds[cur];
  if (!r) return null;
  let doc;
  try { doc = new DOMParser().parseFromString(r.svgText, "image/svg+xml"); }
  catch(e){ return r.svgText; }
  if (doc.getElementsByTagName("parsererror").length) return r.svgText;
  const root = doc.documentElement;
  const vb = r.viewBox;
  assignFanRanks(r);
  const fanOn = spread > 0;
  let idx = 0;
  for (const child of Array.from(root.children)){
    if (!child.localName || NON_ITEM.test(child.localName)) continue;
    const it = r.items[idx++];
    if (!it) break;
    if (it.hidden){ child.setAttribute("display", "none"); continue; }
    if (!fanOn && !manualChanged(it)) continue;   // s=0: legacy bake behavior
    const wrap = doc.createElementNS(NS_SVG, "g");
    wrap.setAttribute("transform", bakeTransformListFor(it, vb, spread, r._maxKe));
    if (fanOn) wrap.appendChild(paneRectSvgElement(doc, paneDimsFor(it, vb)));
    child.parentNode.insertBefore(wrap, child);
    wrap.appendChild(child);
  }
  try { return new XMLSerializer().serializeToString(root); }
  catch(e){ return r.svgText; }
}

/* baked composite SVG (OpenRouter mode): layers embedded as <image> with the same math */
function itemRasterURL(it){
  try { return it.raster ? it.raster.toDataURL("image/png") : null; }
  catch(e){ return null; }
}

function bakedCompositeSvg(r){
  const vb = r.viewBox;
  assignFanRanks(r);
  const fanOn = spread > 0;
  const parts = [];
  for (const it of r.items){
    const url = (it.cutoutURL || (it.kind === "bg" ? (r.png || null) : null) || itemRasterURL(it));
    if (!url) continue;
    const attrs = 'x="' + r3(it.bb.x) + '" y="' + r3(it.bb.y) +
      '" width="' + r3(it.bb.w) + '" height="' + r3(it.bb.h) + '"';
    if (it.hidden){
      parts.push('<image ' + attrs + ' href="' + url + '" display="none"/>');
      continue;
    }
    let inner = "";
    if (fanOn) inner += paneRectSvgString(paneDimsFor(it, vb));
    inner += '<image ' + attrs + ' href="' + url + '"/>';
    if (fanOn || manualChanged(it)){
      parts.push('<g transform="' + bakeTransformListFor(it, vb, spread, r._maxKe) + '">' + inner + '</g>');
    } else {
      parts.push(inner);
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb.x + " " + vb.y + " " +
    vb.w + " " + vb.h + '" width="' + Math.round(vb.w) + '" height="' + Math.round(vb.h) +
    '">' + parts.join("") + '</svg>';
}
/* ---------- API ---------- */
function errText(e){
  return (e && e.message) ? e.message : String(e);
}

function apiMessage(status, raw, tag){
  if (status === 503 && /no GEMINI_API_KEY in \.env/.test(raw || "") && tag !== "quick"){
    return "no GEMINI_API_KEY in .env — SVG step needs the AI Studio key (OpenRouter quick preview still works)";
  }
  const msg = (raw || "").trim().slice(0, 300);
  return msg || ("HTTP " + status);
}

async function postJSON(url, body, tag){
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch(e){
    throw new Error("Network error: " + (e && e.message ? e.message : e));
  }
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch(e){ /* non-JSON body */ }
  if (!res.ok || (data && typeof data.error === "string")){
    const err = new Error(apiMessage(res.status, (data && data.error) || text, tag));
    err.status = res.status;
    throw err;
  }
  return data;
}

function aspectFromViewBox(vb){
  const ratio = (vb.w > 0 && vb.h > 0) ? vb.w / vb.h : 1;
  const opts = [["1:1", 1], ["3:4", 0.75], ["4:3", 4 / 3], ["16:9", 16 / 9]];
  let best = opts[0], d = Infinity;
  for (const o of opts){
    const dd = Math.abs(Math.log(ratio / o[1]));
    if (dd < d){ d = dd; best = o; }
  }
  return best[0];
}

/* ---------- actions ---------- */
function setBusy(on, msg){
  busyFlag = on;
  for (const b of document.querySelectorAll("button")) b.disabled = on;
  for (const i of document.querySelectorAll(
    "#itemList input, #itemList button, #modeRow input, #orOnly input, #orOnly textarea")) {
    i.disabled = on;
  }
  el.busyBanner.hidden = !on;
  if (on) el.busyBanner.textContent = msg || REBUILD_BUSY;
  if (on && msg) setStatus(msg);
}

function setStatus(text, isErr){
  el.status.textContent = text;
  el.status.classList.toggle("err", !!isErr);
}

function download(href, name){
  const a = document.createElement("a");
  a.href = href; a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

async function make(){
  const prompt = el.prompt.value.trim();
  if (!prompt){ setStatus("Type a prompt first.", true); return; }
  if (mode === "svg") return makeSvg(prompt);
  return makeOr(prompt);
}

async function makeSvg(prompt){
  setBusy(true, "MAKE is working (can take a few minutes)…");
  try {
    const data = await postJSON("/api/svg-make", {
      prompt: prompt + "\n" + MAKE_ADD,
      size: "2K",
      aspect: el.aspect.value,
      image: null,
    }, "make");
    if (!data || !data.svg){
      previewPng(el.snapPrev, el.snapPrevWrap, data && data.preview);
      setStatus("NB3 returned only a flat picture, without SVG layers. Try MAKE again, or use QUICK.", true);
      return;
    }
    const r = await newRound(data.svg, data.cost == null ? null : data.cost);
    if (r) setStatus("Round " + (cur + 1) + " made · " + r.items.length + " items" +
      (data.cost != null ? " · cost " + fmt(data.cost) : "") + ".");
  } catch(e){
    setStatus(errText(e), true);
  } finally {
    setBusy(false, null);
  }
}

async function makeOr(prompt){
  setBusy(true, "MAKE is working (OpenRouter)…");
  try {
    const data = await postJSON("/api/quick", {
      prompt,
      aspect: el.aspect.value,
      imageDataURL: null,
    }, "quick");
    if (!data || !data.png) throw new Error("MAKE returned no image.");
    const r = await newCompositeRound(data.png, data.cost == null ? null : data.cost, []);
    setStatus("Round " + (cur + 1) + " made (composite)" +
      (r.cost != null ? " · cost " + fmt(r.cost) : "") + " — SPLIT to cut items.");
  } catch(e){
    setStatus(errText(e), true);
  } finally {
    setBusy(false, null);
  }
}

/* phase 3c point 8 + 3d pin 7: REBUILD auto-collapses the fan slider AND the orbit
   (per-item 3D turns stay — they are part of the picture); SNAP keeps everything */
function collapseFanForRebuild(){
  const was = spread !== 0 || orbit !== 0;
  if (spread !== 0){
    spread = 0;
    el.spread.value = "0";
    el.spreadVal.textContent = "0";
  }
  if (orbit !== 0) orbit = 0;
  if (was){
    render();
    return true;
  }
  return false;
}

async function rebuild(){
  const r = rounds[cur];
  if (!r){ setStatus("Nothing on stage to rebuild — MAKE or DEV: LOAD SAMPLE first.", true); return; }
  const collapsed = collapseFanForRebuild();
  setBusy(true, REBUILD_BUSY);
  if (collapsed) setStatus("fan collapsed to 0 for rebuild");
  try {
    const snap = snapshotData();
    if (!snap){ setStatus("Snapshot failed — nothing to send.", true); return; }
    snapDataURL = snap;
    previewPng(el.snapPrev, el.snapPrevWrap, snap);
    const sheet = changeSheet();       // assembled+manual positions (post-collapse), point 9
    if (mode === "svg"){
      const data = await postJSON("/api/rebuild", {
        prompt: REBUILD_TMPL + sheet,
        size: "2K",
        aspect: aspectFromViewBox(r.viewBox),
        image: snap,
      }, "rebuild");
      if (!data || !data.svg){
        previewPng(el.snapPrev, el.snapPrevWrap, data && data.preview);
        setStatus("REBUILD returned only a flat picture (no SVG layers). Try again or use QUICK.", true);
        return;
      }
      const nr = await newRound(data.svg, data.cost == null ? null : data.cost);
      if (nr) setStatus("Round " + (cur + 1) + " rebuilt · " + nr.items.length + " items" +
        (nr.cost != null ? " · cost " + fmt(nr.cost) : "") + ".");
    } else {
      const data = await postJSON("/api/quick", {
        prompt: REBUILD_TMPL_OR + sheet,
        aspect: aspectFromViewBox(r.viewBox),
        imageDataURL: snap,
      }, "quick");
      if (!data || !data.png) throw new Error("REBUILD returned no image.");
      const carried = r.items.filter((it) => it.kind === "cutout");
      const nr = await newCompositeRound(data.png, data.cost == null ? null : data.cost, carried);
      setStatus("Round " + (cur + 1) + " rebuilt (composite) · " + (nr.items.length - 1) +
        " cutout item(s) carried" + (nr.cost != null ? " · cost " + fmt(nr.cost) : "") +
        ". No re-split unless you run SPLIT again.");
    }
  } catch(e){
    setStatus(errText(e), true);
  } finally {
    setBusy(false, null);
  }
}

async function quick(){
  const prompt = el.prompt.value.trim();
  if (!prompt){ setStatus("Type a prompt first.", true); return; }
  const image = rounds[cur] ? snapshotData() : null;
  setBusy(true, "QUICK is working…");
  try {
    const data = await postJSON("/api/quick", {
      prompt,
      aspect: el.aspect.value,
      imageDataURL: image,
    }, "quick");
    if (!data || !data.png) throw new Error("QUICK returned no image.");
    el.quickPrev.src = data.png;
    el.quickPrevWrap.hidden = false;
    setStatus("QUICK preview ready" + (data.cost != null ? " · cost " + fmt(data.cost) : "") +
      " — click the thumb to save.");
  } catch(e){
    setStatus(errText(e), true);
  } finally {
    setBusy(false, null);
  }
}

function previewPng(imgEl, wrapEl, dataURL){
  if (!dataURL) return;
  imgEl.src = dataURL;
  wrapEl.hidden = false;
}

async function loadSample(){
  setBusy(true, "Loading sample scene…");
  try {
    const res = await fetch("sample/scene.svg");
    if (!res.ok) throw new Error("sample/scene.svg fetch failed: HTTP " + res.status);
    const text = await res.text();
    const r = await newRound(text, null);
    if (r) setStatus("Sample scene loaded · " + r.items.length + " items.");
  } catch(e){
    setStatus(errText(e), true);
  } finally {
    setBusy(false, null);
  }
}

function snapPng(){
  if (!rounds[cur]){ setStatus("Nothing to snap — MAKE or DEV: LOAD SAMPLE first.", true); return; }
  const url = snapshotData();
  snapDataURL = url;
  previewPng(el.snapPrev, el.snapPrevWrap, url);
  download(url, "nb3-snap.png");
  setStatus("Snapshot saved as nb3-snap.png and kept as the REBUILD image.");
}

function saveSvg(){
  const r = rounds[cur];
  if (!r){ setStatus("Nothing to save — MAKE or DEV: LOAD SAMPLE first.", true); return; }
  const isSvg = mode === "svg" && r.svgText != null;
  const text = isSvg ? bakedSvgText() : bakedCompositeSvg(r);
  const name = "nb3-round-" + (cur + 1) + (isSvg ? "-baked.svg" : "-baked-composite.svg");
  const url = URL.createObjectURL(new Blob([text], { type:"image/svg+xml" }));
  download(url, name);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  setStatus("Baked " + (isSvg ? "SVG" : "composite SVG") + " saved as " + name + ".");
}
/* ---------- item list ---------- */
function buildItemList(){
  el.itemList.textContent = "";
  const r = rounds[cur];
  if (!r){
    const p = document.createElement("div");
    p.className = "status";
    p.textContent = "No scene on stage yet.";
    el.itemList.appendChild(p);
    return;
  }
  r.items.forEach((it) => {
    const row = document.createElement("div");
    row.className = "item-row";

    const chk = document.createElement("input");
    chk.type = "checkbox"; chk.checked = !it.hidden; chk.disabled = busyFlag;
    chk.title = "show / hide item";
    chk.addEventListener("change", () => { it.hidden = !chk.checked; render(); });

    const nm = document.createElement("span");
    nm.className = "it-name"; nm.textContent = it.name; nm.title = it.name;

    const chip = document.createElement("span");
    chip.className = "chip" + (it.kind === "bg" ? " bg" : (it.kind === "cutout" ? " cutout" : ""));
    chip.textContent = it.kind;

    row.appendChild(chk); row.appendChild(nm); row.appendChild(chip);

    const rst = document.createElement("button");
    rst.className = "mini"; rst.textContent = "RESET"; rst.disabled = busyFlag;
    rst.title = "reset this item (position, spin, turn, scale, depth, visibility)";
    rst.addEventListener("click", () => {
      it.manual = { dx:0, dy:0, rotZ:0, rotX:0, rotY:0, depth:0, scale:1 };
      it.hidden = it.origHidden;
      render(); buildItemList();
    });
    row.appendChild(rst);

    el.itemList.appendChild(row);
  });
}

/* ---------- history strip ---------- */
function buildHistory(){
  el.histList.textContent = "";
  rounds.forEach((r, i) => {
    const row = document.createElement("div");
    row.className = "hist-row" + (i === cur ? " cur" : "");

    const idx = document.createElement("span");
    idx.textContent = "#" + (i + 1);
    const cost = document.createElement("span");
    cost.className = "hist-cost";
    cost.textContent = "cost " + (r.cost == null ? "—" : fmt(r.cost));
    idx.appendChild(cost);

    const load = document.createElement("button");
    load.className = "mini"; load.textContent = "LOAD"; load.disabled = busyFlag || i === cur;
    load.addEventListener("click", async () => {
      cur = i; snapDataURL = null;
      buildHistory(); buildItemList(); render();
      setStatus("Round " + (i + 1) + " loaded.");
      await ensureRaster(r);
      setStatus("Round " + (i + 1) + " loaded · " + r.items.length + " items.");
    });

    const svg = document.createElement("button");
    svg.className = "mini"; svg.textContent = "SVG"; svg.disabled = busyFlag;
    svg.addEventListener("click", () => {
      const isSvg = r.svgText != null;
      const text = isSvg ? r.svgText : bakedCompositeSvg(r);
      const url = URL.createObjectURL(new Blob([text], { type:"image/svg+xml" }));
      download(url, "nb3-round-" + (i + 1) + (isSvg ? ".svg" : "-baked-composite.svg"));
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    });

    row.appendChild(idx); row.appendChild(load); row.appendChild(svg);
    el.histList.appendChild(row);
  });
}

/* ---------- drag / select / controls ---------- */
let drag = null;   // {mode:"move"|"turn"|"orbit", it, ...}
let sel = null;    // item remembered by pointerdown or wheel for the next control
let statusTimer = null;

function armNeutral(){
  if (statusTimer) clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    statusTimer = null;
    if (!busyFlag) setStatus("Ready.");
  }, 1200);
}

canvas.addEventListener("wheel", (e) => {
  if (busyFlag || !rounds[cur]) return;
  const it = hitTest(canvasPoint(e)) || sel;
  if (!it) return;
  e.preventDefault();
  sel = it;
  if (e.shiftKey){
    it.manual.depth = Math.max(-DEPTH_CLAMP, Math.min(DEPTH_CLAMP,
      it.manual.depth + (e.deltaY > 0 ? DEPTH_STEP : -DEPTH_STEP)));
    setStatus('Moving "' + it.name + '" into depth ' + fmt(it.manual.depth) +
      " — shift+wheel = depth");
  } else if (e.ctrlKey){
    it.manual.scale = it.manual.scale * (e.deltaY < 0 ? WHEEL_SCALE_STEP : 1 / WHEEL_SCALE_STEP);
    setStatus('Scaling "' + it.name + '" — scale ' + fmt(it.orig.scale * it.manual.scale) +
      " (ctrl+wheel scales)");
  } else {
    it.manual.rotZ += (e.deltaY < 0 ? WHEEL_SPIN_DEG : -WHEEL_SPIN_DEG);
    setStatus('Rotating "' + it.name + '" — rot ' + fmt(it.orig.rotZ + it.manual.rotZ) +
      "deg (wheel spins)");
  }
  render();
  armNeutral();
}, { passive: false });

function canvasPoint(e){
  const rect = canvas.getBoundingClientRect();
  const kx = (canvas.width / rect.width) || 1;
  const ky = (canvas.height / rect.height) || 1;
  return { x: (e.clientX - rect.left) * kx, y: (e.clientY - rect.top) * ky };
}

function hitTest(pt){
  const r = rounds[cur];
  if (!r) return null;
  assignFanRanks(r);
  const cw = canvas.width, ch = canvas.height, s = stage.scale;
  const ax = cw / 2, ay = ch / 2;
  for (let i = r.items.length - 1; i >= 0; i--){
    const it = r.items[i];
    if (it.hidden) continue;
    const p = itemPos(it, ax, ay, cw, ch);
    const sc = it.orig.scale * it.manual.scale;
    const d = paneDimsFor(it, r.viewBox);   // hit test = pane bbox incl. fan offset (pin 1)
    const hw = Math.max(4, Math.abs((d.w * s * sc) / 2));
    const hh = Math.max(4, Math.abs((d.h * s * sc) / 2));
    if (pt.x >= p.x - hw && pt.x <= p.x + hw && pt.y >= p.y - hh && pt.y <= p.y + hh) return it;
  }
  return null;
}

canvas.addEventListener("pointerdown", (e) => {
  if (busyFlag || !rounds[cur]) return;
  const rect = canvas.getBoundingClientRect();
  if (e.button === 2){
    drag = { mode: "orbit", x0: e.clientX, orbit0: orbit };   // right-drag = orbit (help line)
  } else {
    const hit = hitTest(canvasPoint(e));
    if (!hit){
      drag = { mode: "orbit", x0: e.clientX, orbit0: orbit }; // empty-stage drag orbits (pin 5)
    } else {
      sel = hit;
      if (e.altKey){
        e.preventDefault();
        drag = { mode: "turn", it: hit, x0: e.clientX, y0: e.clientY,
                 rotY0: hit.manual.rotY, rotX0: hit.manual.rotX };
      } else {
        drag = { mode: "move", it: hit, x0: e.clientX, y0: e.clientY,
                 dx0: hit.manual.dx, dy0: hit.manual.dy,
                 rectW: rect.width || 1, rectH: rect.height || 1 };
      }
    }
  }
  try { canvas.setPointerCapture(e.pointerId); } catch(err){ /* ignore */ }
});

canvas.addEventListener("pointermove", (e) => {
  if (!drag) return;
  if (drag.mode === "turn"){
    const it = drag.it;
    it.manual.rotY = Math.max(-TURN_CLAMP, Math.min(TURN_CLAMP,
      drag.rotY0 + (e.clientX - drag.x0) * TURN_DEG_PER_PX));
    it.manual.rotX = Math.max(-TURN_CLAMP, Math.min(TURN_CLAMP,
      drag.rotX0 + (e.clientY - drag.y0) * TURN_DEG_PER_PX));
    setStatus('Turning "' + it.name + '" — Y ' + fmt(it.manual.rotY) + "deg X " +
      fmt(it.manual.rotX) + "deg (alt+drag = turn 3D)");
  } else if (drag.mode === "orbit"){
    orbit = Math.max(-ORBIT_MAX, Math.min(ORBIT_MAX,
      drag.orbit0 + (e.clientX - drag.x0) * ORBIT_DEG_PER_PX));
    setStatus("Orbiting " + fmt(orbit) + "deg — release to set");
  } else {
    const it = drag.it;
    it.manual.dx = drag.dx0 + ((e.clientX - drag.x0) / drag.rectW) * 100;
    it.manual.dy = drag.dy0 + ((e.clientY - drag.y0) / drag.rectH) * 100;
    setStatus('Moving "' + it.name + '" — pos ' + pctStr(it.orig.cxPct + it.manual.dx) + "," +
      pctStr(it.orig.cyPct + it.manual.dy) + " (release to set)");
  }
  render();
});

function endDrag(){
  if (!drag) return;
  drag = null;
  render(); buildItemList();
  setStatus("Ready.");
}
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

/* pin 5: double-click on empty stage resets the orbit; right-drag = orbit needs this */
canvas.addEventListener("dblclick", (e) => {
  if (busyFlag || !rounds[cur]) return;
  if (hitTest(canvasPoint(e))) return;
  if (orbit !== 0){
    orbit = 0;
    render();
    setStatus("Orbit reset to 0.");
  }
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

/* ---------- mode ---------- */
function applyModeUI(){
  const isOpenRouter = mode === "openrouter";
  el.splitBtn.hidden = !isOpenRouter;
  el.orOnly.hidden = !isOpenRouter;
  el.saveSvgBtn.textContent = isOpenRouter ? "SVG (baked)" : "SAVE SVG";
}

function setMode(m){
  if (m !== "openrouter" && m !== "svg") return;
  mode = m;
  applyModeUI();
  setStatus(m === "svg"
    ? "SVG mode — MAKE/REBUILD use the AI Studio key."
    : "OpenRouter mode — MAKE and SPLIT use OpenRouter.");
}

/* ---------- events / init ---------- */
el.spread.addEventListener("input", () => {
  spread = parseFloat(el.spread.value) || 0;
  el.spreadVal.textContent = fmt(spread);
  render();
});
el.lean.addEventListener("input", () => {
  lean = parseFloat(el.lean.value);
  if (!Number.isFinite(lean)) lean = FAN_LEAN_DEFAULT;
  lean = Math.min(89.9, Math.max(0, lean));
  el.leanVal.textContent = fmt(lean);
  render();
});
window.addEventListener("resize", render);
el.makeBtn.addEventListener("click", make);
el.quickBtn.addEventListener("click", quick);
el.rebuildBtn.addEventListener("click", rebuild);
el.snapBtn.addEventListener("click", snapPng);
el.saveSvgBtn.addEventListener("click", saveSvg);
el.loadSampleBtn.addEventListener("click", loadSample);
el.splitBtn.addEventListener("click", split);
el.splitTol.addEventListener("input", () => { el.tolVal.textContent = el.splitTol.value; });
el.presetPoster.addEventListener("click", () => presetComposite(PRESET_FILES.poster, "Poster"));
el.presetPosterSax.addEventListener("click", presetPosterSax);
el.presetSplitSax.addEventListener("click", () => presetComposite(PRESET_FILES.splitSax, "Split (magenta)"));
el.presetRebuildStar.addEventListener("click", () => presetComposite(PRESET_FILES.rebuildStar, "Rebuild (star)"));
el.presetPosterBerlin.addEventListener("click", () => presetComposite(PRESET_FILES.posterBerlin, "Berlin poster"));
el.loadImageBtn.addEventListener("click", () => el.loadImageFile.click());
el.loadImageFile.addEventListener("change", () => {
  const f = el.loadImageFile.files && el.loadImageFile.files[0];
  if (f) loadImageFile(f);
  el.loadImageFile.value = "";
});
for (const radio of document.querySelectorAll('input[name="mode"]')){
  radio.addEventListener("change", () => { if (radio.checked) setMode(radio.value); });
}
el.snapPrev.addEventListener("click", () => {
  if (el.snapPrev.src) download(el.snapPrev.src, "nb3-snap.png");
});
el.quickPrev.addEventListener("click", () => {
  if (el.quickPrev.src) download(el.quickPrev.src, "nb3-quick.png");
});

render(); buildItemList(); buildHistory();
applyModeUI();
setStatus("Ready. MAKE, QUICK or DEV: LOAD SAMPLE.");
/* ---- end of app.js ---- */



