/* W3 quick-look builder: reads the captured stills + reference image, writes ONE
   self-contained HTML (all images base64) to nb3-studio\build\quicklook\. */
"use strict";
const fs = require("fs");
const path = require("path");

const CHECKS = path.join(__dirname, "..", "checks");
const REF = path.join(__dirname, "..", "..", "reference", "nb3-layers-featured.jpg");
const OUTDIR = path.join(__dirname, "..", "quicklook");
const OUT = path.join(OUTDIR, "depth-quicklook.html");

function b64(file, mime) {
  return "data:" + mime + ";base64," + fs.readFileSync(path.join(CHECKS, file)).toString("base64");
}
function b64abs(file, mime) {
  return "data:" + mime + ";base64," + fs.readFileSync(file).toString("base64");
}

const row1 = [
  { label: "0 — assembled", file: "Q1-depth-0.png" },
  { label: "0.75", file: "Q1-depth-075.png" },
  { label: "1.5", file: "Q1-depth-15.png" },
  { label: "3", file: "Q1-depth-3.png" },
];
const row2 = [
  { label: "0 — assembled", file: "Q2-sample-0.png" },
  { label: "0.75", file: "Q2-sample-075.png" },
  { label: "1.5", file: "Q2-sample-15.png" },
  { label: "3", file: "Q2-sample-3.png" },
];

function figures(list, prefix, mime) {
  return list.map((f, i) =>
    '<figure><img src="' + b64(f.file, mime) + '" alt="' + prefix + " DEPTH " + f.label + '">' +
    '<figcaption><span class="d">DEPTH</span> ' + f.label + '</figcaption></figure>').join("\n");
}

const html = "<!doctype html>\n" +
'<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
'<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
"<title>NB3 Studio — DEPTH (3D fan) quick look</title>\n" +
"<style>\n" +
":root{--bg:#0d0f14;--panel:#141824;--line:#232a3d;--text:#e6e9f4;--dim:#8b93ab;--accent:#5b8cff;--accent2:#ff7a59}\n" +
"*{box-sizing:border-box}\n" +
"body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 'Segoe UI',system-ui,sans-serif;padding:28px 34px 60px;display:flex;flex-direction:column;gap:0}\n" +
"h1{font-size:22px;letter-spacing:.4px;margin:0 0 6px;color:var(--text)}\n" +
"h1 .accent{color:var(--accent)}\n" +
".pickline{color:var(--accent2);font-size:14px;margin:0 0 10px;font-weight:600}\n" +
".sub{color:var(--dim);font-size:13px;margin:0 0 26px}\n" +
".ref{display:flex;align-items:flex-end;gap:16px;margin:0 0 34px;padding:14px 16px;background:var(--panel);border:1px solid var(--line);border-radius:10px;max-width:560px}\n" +
".ref img{width:320px;border-radius:6px;display:block}\n" +
".ref .cap{color:var(--dim);font-size:12px;line-height:1.5}\n" +
".ref .cap b{color:var(--text);display:block;margin-bottom:4px}\n" +
"section{margin-bottom:38px}\n" +
"h2{font-size:15px;letter-spacing:.5px;color:var(--accent);margin:0 0 12px}\n" +
".row{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}\n" +
"figure{margin:0;background:var(--panel);border:1px solid var(--line);border-radius:10px;overflow:hidden;min-width:0}\n" +
"img{width:100%;display:block}\n" +
"figcaption{padding:8px 10px;font-size:13px;color:var(--text);border-top:1px solid var(--line)}\n" +
"figcaption .d{color:var(--dim);font-size:11px;letter-spacing:1px;margin-right:6px}\n" +
".foot{color:var(--dim);font-size:12px;border-top:1px solid var(--line);padding-top:14px}\n" +
".foot b{color:var(--text)}\n" +
"@media (max-width:900px){.row{grid-template-columns:repeat(2,1fr)}.ref{max-width:none}}\n" +
"@media (max-width:520px){.row{grid-template-columns:1fr}}\n" +
"</style>\n</head>\n<body>\n" +
"<h1>NB3 Studio — <span class='accent'>DEPTH (3D fan)</span> quick look</h1>\n" +
'<p class="pickline">pick the feel — numbers feed the constants (lean 7°, step 5.33%/2.78%, growth 1.5%/step)</p>\n' +
'<p class="sub">Two rows, four DEPTH stops each (0 · 0.75 · 1.5 · 3), captured live from the studio stage. NEAREST sheet = topmost item.</p>\n' +
'<div class="ref"><img src="' + b64abs(REF, "image/jpeg") + '" alt="nb3-layers-featured reference">\n' +
'<div class="cap"><b>Reference — nb3-layers-featured</b>the target feel this fan is tuning toward (scaled 320 px).</div></div>\n' +
'<section><h2>Row 1 — Poster + sax cutout (composite · sax cutout nearest)</h2>\n' +
'<div class="row">\n' + figures(row1, "row1", "image/png") + "\n</div>\n</section>\n" +
'<section><h2>Row 2 — DEV sample as five cards (bg plate · sun · card · arrow · title nearest)</h2>\n' +
'<div class="row">\n' + figures(row2, "row2", "image/png") + "\n</div>\n</section>\n" +
'<p class="foot"><b>Capture:</b> stage-only crops (canvas element bounds) from http://localhost:4577 — row 1 preset "Poster + sax cutout", row 2 DEV: LOAD SAMPLE with the bg plate shown. DEPTH stops 0 / 0.75 / 1.5 / 3. No /api calls, nothing spent.</p>\n' +
"</body>\n</html>\n";

fs.mkdirSync(OUTDIR, { recursive: true });
fs.writeFileSync(OUT, html);
console.log("written " + OUT + " (" + (fs.statSync(OUT).size / 1048576).toFixed(2) + " MB)");
