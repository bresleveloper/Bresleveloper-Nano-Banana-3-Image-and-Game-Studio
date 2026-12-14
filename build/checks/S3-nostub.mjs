// S3: the harness page must refuse to run without ?stub=1, so no test can reach a real server.
// run from the nb3-studio folder: node build/checks/S3-nostub.mjs
import { launch } from '../tools/cdp.mjs';

const b = await launch({ width: 900, height: 500 });
try {
  await b.goto('http://127.0.0.1:4578/dev/io-test.html?run=1', { waitFor: 'document.body.dataset.ready === "1"', timeout: 20000 });
  console.log('summary:', await b.eval('document.getElementById("summary").textContent'));
  console.log('results:', await b.eval('document.body.dataset.results'));
  console.log('api requests made by the page:', await b.eval('performance.getEntriesByType("resource").filter((e) => e.name.includes("/api/")).length'));
  console.log('page errors:', JSON.stringify(b.errors));
} finally {
  await b.close();
}
