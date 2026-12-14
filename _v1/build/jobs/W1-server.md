# W1 job — server.js

Owner file: `nb3-studio/server.js` (nothing else — read-only: `build/CONTRACT.md`,
`PLAN.md`).

Read `nb3-studio/build/CONTRACT.md` § server.js first. Build exactly to it.
Then run: `node --check server.js`; start server, curl `/` (expect 200 SVG-capable HTML),
POST stub `{prompt:"x",size:"2K",aspect:"3:4"}` to `/api/svg-make` (missing key → JSON 503),
kill the server.
Write your facts to `nb3-studio/build/reports/W1.md` and return the same in your reply.
No opinions, no decisions — deviations from the contract go in the report, not in code.
Never print any key value.
