// One-off fixer: rewrite W4-A1-res.json / W4-A2-res.json with base64 blobs truncated.
// Prints only the blob lengths; never prints key or base64 content.
"use strict";
const fs = require("fs");
const CHECKS = "C:/Users/Ariel/source/GENERAL/Claude Movies/nb3-studio/build/checks";
function truncStrings(node) {
  if (typeof node === "string") {
    const i = node.indexOf("base64,");
    if (node.startsWith("data:image/") && i >= 0) {
      const n = node.length - (i + 7);
      return node.slice(0, i + 7) + `<base64, ${n} chars>`;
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
for (const name of ["W4-A1-res.json", "W4-A2-res.json"]) {
  const p = CHECKS + "/" + name;
  const before = fs.statSync(p).size;
  const j = JSON.parse(fs.readFileSync(p, "utf8"));
  const b64n = typeof j.png === "string" ? j.png.length - (j.png.indexOf("base64,") + 7) : -1;
  const truncated = truncStrings(j);
  fs.writeFileSync(p, JSON.stringify(truncated, null, 2) + "\n", "utf8");
  console.log(JSON.stringify({ file: name, bytesBefore: before, bytesAfter: fs.statSync(p).size, pngB64Chars: b64n, cost: j.cost, keys: Object.keys(j) }));
}
