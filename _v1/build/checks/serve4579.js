// Disposable static server for the quick-look render check (port 4579).
const http = require("http");
const fs = require("fs");
const f = "C:/Users/Ariel/source/GENERAL/Claude Movies/nb3-studio/build/quicklook/turn-quicklook.html";
http.createServer((q, s) => {
  fs.readFile(f, (e, d) => {
    if (e) { s.writeHead(500); s.end(); return; }
    s.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    s.end(d);
  });
}).listen(4579, "127.0.0.1", () => console.log("serving on 4579"));
