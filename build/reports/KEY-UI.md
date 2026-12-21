# KEY-UI report (Sonnet builder, 15 Dec 2026). D2R gate: n/a (Linux). No .env opened; no paid call; logs/calls.jsonl 14 lines before and after.
## 1. Files changed
- app/js/ui/dialog-key.js (new): OpenRouter key dialog. ui/dialogs.js: createDialogs adds `key`, `samples`. ui/shell.js: doc lines, `menu=open`.
- ui/topbar.js: Key button (primary while !caps.openrouter), Open split control (chevron menu: Open a file… / Samples…), new no-key tip; Split/Rebuild lose
  the primary look while no key (Key is then the only primary). ui/overlays.js: `Open a sample`, `Add your OpenRouter key` (hidden while a key is usable), new tip. ui/icons.js: `key`.
- app/css/app.css: split-btn, key dialog, .msg--ok, and the samples block of build/reports/SAMPLES-css.txt (thumb fixed 134 px high, see Rulings).
- app/js/store.js: caps `envKey, browserKey, direct` (false). app/js/main.js: boot caps per KEY.md §5; actions showKey, keyInfo, saveKey, forgetKey, checkKey, showSamples, listSamples, openSample.
- app/dev/ui-test.js: mock key + sample actions (URL: haskey, envkey, direct, keycheck=fail|nolimit, dialog=key|samples).
- build/checks: S2-behaviour (group K), S2-shots (+6 shots), S5-run (sections 17, 18; 11.1), S5-lib (statusKey true/'none', keyHeader logged), F0-store (+1 test).
- docs/DESIGN.md (§6, §8 words), docs/MAIN.md, docs/CONTRACT.md. Pictures: build/checks/KEY-UI-*.png, S5-40..43-*.png.
## 2. Checks (lock held for runs, released; syntax-check: files checked 54, failures 0)
| check | got | baseline | |
| F0-store | 13 passed | 12 | MATCH (+1 new test) |
| S5-store 2 of 2; H1 143 passed 0 failed (KEY-S added checks; baseline 101); S3 18 of 18 | | | MATCH / H1 above baseline |
| S1-assert, S1-real, S1-edgeon | FAILURES: 0 each | 0 | MATCH |
| S2-behaviour | 258 of 258 | 217 | MATCH (+41 new checks, group K) |
| S2-real | 8 of 8 | 8 | MATCH |
| S2-strings / classes / contrast / yellow | exit 0 each | exit 0 | MATCH (strings: 20 NOT FOUND, same count as baseline) |
| S2-shots | 47 ok lines; one finding (samples sheet half pixel) fixed, the samples shot re-run: no findings (full run not repeated) | 40 captures, no findings | new shots added |
| S6-app 0 failures; P1-import 13 passed | | | MATCH |
| S6-run | NOT RUN to the end: timed out at 900 s (exit 124); each video takes ~2 min in this container (software rendering); the ones that ran passed | FAILURES 0 | not run (files not mine) |
| S5-run | 325 passed, 0 failed | 308 | MATCH (+17 new: sections 17, 18) |
| S5-sizes | 109 passed, 0 failed | 109 | MATCH |
| K1-key (KEY-S) | 21 passed, 0 failed | n/a | pass |
S5-run proofs: fresh start (caps false, 3 buttons off with new tip, Key primary); malformed key refused, nothing stored; good key via dialog stores it, caps true, buttons on;
Generate sends `X-OpenRouter-Key` with that key; reload keeps it; Forget disables Generate again; checkKey with no key rejects with the no-key sentence;
no-server mode (static.mjs on 4585): caps.direct true, no error toast. Samples (S5 18.4), id=layers: paper-theatre=13, lighthouse-layers=4, lighthouse-flat=1,
night-city=11, under-the-sea=11, desert-caravan=11; no error toast; card of paper-theatre -> 13 layers.
## 3. Figures updated (old -> new)
- S5-run 11.1: empty state "three ways in", 3 buttons -> "four ways in", 4 visible buttons (Open a sample added; the Key button is hidden while a key is usable).
- S2-behaviour 217 -> 258, S5-run 308 -> 325, F0 12 -> 13, S2-shots: 6 new shot entries, none removed or loosened.
## 4. Rulings
- Ruling: empty-state order is Open a file, Load the demo, Open a sample, Generate, Key — S2-behaviour F16 clicks `.btn:nth-of-type(2)` (the demo) — a different order would change that check — none.
- Ruling: S5 17 removes exactly two console lines from b.errors (503 on /api/key from the no-key probe; 404 on the static host's /api/status): browsers log failed requests as errors; any other error still fails — if wrong: a real 503/404 on those URLs would hide.
- Ruling: samples thumb has a fixed 134 px height (selector `.samples .samples__thumb`) because aspect-ratio 16/10 gave a half-pixel sheet height (S2-shots FRACTIONAL-Y) — if wrong: thumbs crop a little differently.
- Ruling: Open stays one click (opens the file picker) with a small chevron button for the menu, not a single menu button — keeps Ctrl+O/Open proofs — adds ~24 px to the top bar (1280 px: no overflow).
- Ruling: "Key works · label · no limit" (no "left") when the limit is null; Split/Rebuild primary look is off while no key.
- Ruling: S5 17.7 runs only when the real server has no .env key (here none); otherwise it prints NOT RUN.
## 5. Needs from the owner of ...
- app/js/ui/dialog-samples.js (SAMPLES): delete SAMPLES_CSS and ensureCss() — the block is now in app/css/app.css (the injected copy still loads later and is harmless).
## 6. Anything that failed / mistakes
- S6-run timeout above; its leftover exports/s6-*.mp4 (7 files, mine) were deleted.
- My first S2-behaviour k run started while SAMPLES held the lock (a chained command did not stop at "LOCK HELD"): ran about 2 minutes unlocked on 4578 with my own static server, killed (pid 1889); no failure seen on their side. After that every run held the lock.
