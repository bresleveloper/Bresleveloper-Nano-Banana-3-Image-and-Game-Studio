/* W3 quick-look #2 builder: captures from build/checks → ONE self-contained HTML
   (all images base64) at build/quicklook/turn-quicklook.html. */
"use strict";
const fs = require("fs");
const path = require("path");

const CHECKS = path.join(__dirname, "..", "checks");
const OUTDIR = path.join(__dirname, "..", "quicklook");
const OUT = path.join(OUTDIR, "turn-quicklook.html");

const rows = [
  {
    h: "Row T — alt+drag turns the sax (DEPTH 0 · Y axis · X locked at 0)",
    files: [
      { label: "turn Y 0°", file: "Q3-turnY-0.png" },
      { label: "turn Y 30°", file: "Q3-turnY-30.png" },
      { label: "turn Y 60°", file: "Q3-turnY-60.png" },
      { label: "turn Y 89°", file: "Q3-turnY-89.png" },
    ],
  },
  {
    h: "Row O — orbit (right-drag on stage, clamp 45°)",
    files: [
      { label: "orbit 20°", file: "Q4-orbit-20.png" },
      { label: "orbit 45° (clamp)", file: "Q4-orbit-45.png" },
    ],
  },
  {
    h: "Row L — LEAN slider (fan tilt · DEPTH 1 · turn 0)",
    files: [
      { label: "LEAN 7° (default)", file: "Q5-lean-7.png" },
      { label: "LEAN 30°", file: "Q5-lean-30.png" },
      { label: "LEAN 70°", file: "Q5-lean-70.png" },
      { label: "LEAN 89°", file: "Q5-lean-89.png" },
    ],
  },
  {
    h: "Row D — shift+wheel nudges the item through space (DEPTH 1 · lean 7°)",
    files: [
      { label: "depth 0", file: "Q6-depth-0.png" },
      { label: "depth 1", file: "Q6-depth-1.png" },
      { label: "depth 2", file: "Q6-depth-2.png" },
      { label: "depth 3 (clamp)", file: "Q6-depth-3.png" },
    ],
  },
];

function fig(f) {
  return '<figure><img src="data:image/png;base64,' +
    fs.readFileSync(path.join(CHECKS, f.file)).toString("base64") +
    '" alt="' + f.label + '"><figcaption><span class="t">' + f.label +
    '</span></figcaption></figure>';
}

const html = "<!doctype html>\n" +
'<html lang="en">\n<head>\n<meta charset="utf-8">\n' +
'<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
"<title>NB3 Studio — TURN / ORBIT / LEAN / DEPTH quick look</title>\n" +
"<style>\n" +
":root{--bg:#0d0f14;--panel:#141824;--line:#232a3d;--text:#e6e9f4;--dim:#8b93ab;--accent:#5b8cff;--accent2:#ff7a59}\n" +
"*{box-sizing:border-box}\n" +
"body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 'Segoe UI',system-ui,sans-serif;padding:28px 34px 60px}\n" +
"h1{font-size:22px;letter-spacing:.4px;margin:0 0 6px}\nh1 .accent{color:var(--accent)}\n" +
".pickline{color:var(--accent2);font-size:14px;margin:0 0 24px;font-weight:600}\n" +
".sub{color:var(--dim);font-size:13px;margin:0 0 28px}\n" +
"section{margin-bottom:40px}\n" +
"h2{font-size:15px;letter-spacing:.5px;color:var(--accent);margin:0 0 12px}\n" +
".row{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}\n" +
"section.two .row{grid-template-columns:repeat(2,1fr);max-width:1150px}\n" +
"figure{margin:0;background:var(--panel);border:1px solid var(--line);border-radius:10px;overflow:hidden;min-width:0}\n" +
"img{width:100%;display:block}\n" +
"figcaption{padding:8px 10px;font-size:13px;border-top:1px solid var(--line)}\n" +
".t{color:var(--text)}\n" +
".foot{color:var(--dim);font-size:12px;border-top:1px solid var(--line);padding-top:14px}\n" +
".foot b{color:var(--text)}\n" +
"@media (max-width:900px){.row{grid-template-columns:repeat(2,1fr)}}\n" +
"@media (max-width:520px){.row{grid-template-columns:1fr}}\n" +
"</style>\n</head>\n<body>\n" +
"<h1>NB3 Studio — <span class='accent'>TURN · ORBIT · LEAN · DEPTH</span> quick look</h1>\n" +
'<p class="pickline">pick the feel — constants: TURN_DEG_PER_PX, SHEAR_FACTOR 0.25, ORBIT_SHEAR 0.35, LEAN default 7°</p>\n' +
'<p class="sub">Live stage crops from the studio. Gestures: alt+drag = turn (Y/X) · right- or empty-drag = orbit (clamp 45°, double-click resets) · shift+wheel = item depth (clamp 3) · LEAN slider = fan tilt.</p>\n' +
rows.map((r, i) =>
  '<section' + (i === 1 ? ' class="two"' : '') + '><h2>' + r.h + '</h2>\n<div class="row">\n' +
  r.files.map(fig).join("\n") + '\n</div>\n</section>').join("\n") +
"\n" +
'<p class="foot"><b>Capture:</b> stage-only crops (canvas element bounds) from http://localhost:4577 — preset "Poster + sax cutout". Status verbatim captured per gesture. DEPTH 0 for row T, 1 for rows O/L/D. LEAN default 7 outside row L. No /api calls, nothing spent.</p>\n' +
"</body>\n</html>\n";

fs.mkdirSync(OUTDIR, { recursive: true });
fs.writeFileSync(OUT, html);
console.log("written " + OUT + " (" + (fs.statSync(OUT).size / 1048576).toFixed(2) + " MB)");
