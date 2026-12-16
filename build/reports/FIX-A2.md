# FIX-A2 report (Sonnet builder, 15 Dec 2026, Linux). D2R gate: n/a (Linux). Lock taken for runs and released. Nothing started is left running. calls.jsonl: 14 lines.
Each "before" is the check run against the source with that fix removed (fixed files saved, unfixed copies run, fixed files restored).

## 1. Files changed
api.js: relative status probe, one retry on localhost (A1, A3). direct.js: own fetch controller, log on Stop (A6). server.js: scrub before slice, scrub logged request (A4, A5).
main.js: looksLikeKey for browserKey (2 places), openSample busy guard (A9, A8). dialog-key.js: new no-server line (A2). dialog-samples.js, overlays.js, topbar.js: disabled while busy (A8).
Checks: H1-check, K1-key, K2-subpath (new), S2-behaviour, S5-run (new section 19, 17.10 text), SA-samples. Docs: KEY.md (§3, §6), SAMPLES.md, DESIGN.md §8.
ui-test.js, S2-strings, S5-lib, S2-real, key.js: no change needed (strings are read from DESIGN.md; S5-lib matches `pathname === '/api/status'`, which fits both forms).

## 2. Per fix: check, before -> after
- A1: K1 #9 (Node, fake page at user.github.io/Repo/app/: probe URL) FAIL ["/api/status"] -> ok. K2 #4 (probe hit /<repo>/app/api/status, not /api/status) FAIL -> ok; K2 #12 (host root answering {version:2} does not flip the page) FAIL {direct:false} -> ok; K2 #13 console filter anchored to the 404 of that probe FAIL -> ok.
- A2: S2-behaviour K24 and S5 17.10 (new sentence) FAIL -> PASS. S2-strings reads DESIGN §8: the new sentence is found (still the same 20 NOT FOUND as in KEY-UI.md).
- A3: K1 #7 (first /api/status fails on 127.0.0.1 through CDP; 2 asks, gap >= 750 ms, stays server mode) FAIL asks=1 direct=true -> ok. K1 #8 (off localhost one ask, no wait) ok.
- A4: H1 "A4" (non-JSON 500 body, key across the 4000 cut) FAIL leaked:true -> ok. A5: H1 "A5" (key typed in prompt; upstream still gets it, the log line has none) FAIL leaked:true -> ok.
- A6: K1 "A6 Stop cancels the pending request at once" (AbortSignal.any deleted in the page; held request cancelled in < 5 s): before, the call hung until the 330 s timeout (the K1 run took about 5.5 min), after: ok in about 0.3 s. K1 "A6 one log entry ok:false" FAIL {before:3, after:3} -> ok.
- A8: S2-behaviour K36, K36b, K37, K37b, K38, K38b (mock busy=1: menu item, dialog cards, empty-state button disabled and clicks do nothing) 6 FAIL -> PASS; K39 (enabled again when not busy) ok. S5 19.2 (real app, slow faked Generate, openSample: doc unchanged, info toast "Wait for the running job to finish.") FAIL (document replaced by Lighthouse bay, busy chip gone) -> PASS; 19.3 (cards disabled, click opens nothing) FAIL -> PASS.
- A9: S5 19.1 (malformed value written to localStorage before boot: browserKey/openrouter false, three paid buttons off, Key primary) FAIL {openrouter:true, buttons on} -> PASS.
- A11: SA-samples filter now `/status of 404 .*127\.0\.0\.1:4578\/api\/status$/` (like S5-run). No before/after: it narrows a filter; the run printed "no console errors", 37 passed.

## 3. Numbers after the fixes (baseline from KEY-S / KEY-UI / SAMPLES reports)
- syntax-check: 54 files, failures: 0.
- H1-check 145 passed, 0 failed (baseline 143; +2 = A4, A5): MATCH.
- K1-key 26 passed, 0 failed (baseline 21; +5: A3 x2, A1, A6 x2): MATCH.
- K2-subpath 14 passed, 0 failed (new).
- SA-samples 37 passed, 0 failed (baseline 37): MATCH.
- S2-behaviour all 265 checks passed (baseline 258; +7 = K36..K39): MATCH.
- S2-strings exit 0, 20 NOT FOUND (same count as KEY-UI.md baseline): MATCH.
- S2-real all 8 checks passed.
- S5-run RESULT 329 passed, 0 failed (baseline 325; +4 = 19.1, 19.2, 19.3 and the 19.x section); run once at the end, after the last code change (H1 was edited after, check file only; code unchanged).
- Updated figures: none lowered. 17.10 and K24 expected text old -> new sentence (A2).

## 4. Rulings
- Ruling: the A3 retry is skipped once the page is already in server mode (a later failure still throws the server-down sentence at once) — keeps the existing "stays server" behaviour and avoids an 800 ms stall on every later getStatus — if wrong: a dropped request after boot is not retried.
- Ruling: the A3 off-localhost proof runs api.js in Node with a fake `location`/`document`/`fetch` inside K1 — no hostname other than localhost/127.0.0.1 can reach the studio server (host guard) — if wrong: it proves the module, not a browser.
- Ruling: the Samples dialog sets its cards disabled when it opens (not live while open) — the dialog is modal and a job cannot start behind it — if wrong: a job started elsewhere while it is open is caught only by the busy guard in openSample (toast, nothing opened).
- Ruling: the H1 A4 check looks for the first 10 key characters and the start of `[key rem` (the 4000 cut falls inside the replacement text) — exact.

## 5. Needs from the owner of other files
- app/dev/io-test.js (not mine): its fetch stub matches `url.pathname.startsWith('/api/')`; from /dev/io-test.html the relative probe is now /dev/api/status, which the stub no longer catches, so `getStatus shape` there would go to no-server mode. Not run (not in the list). Fix: in the stub, also match `/dev/api/` (strip the `/dev` prefix) or treat pathname.endsWith('/api/status').

## 6. Not done / failed
- Nothing failed in the final runs. Own earlier slips (fixed before the final runs): K37 expected 6 cards (mock has 2); H1 A4 first looked for 12 key chars (only 10 are before the cut).
