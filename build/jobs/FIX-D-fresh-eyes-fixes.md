# FIX-D — fixes from QA-B2 and FIX-C §6 (Sonnet; the only worker running)

Read `build/jobs/LINUX.md`, `build/jobs/COMMON.md`, `build/reports/QA-B2.md`, `build/reports/FIX-C.md` §6. **Each fix gets a check
that fails before and passes after** (S2-behaviour group O for the interface; K2-subpath for no-server wording; S3/io-test for
logic). Say for each: file, check, line before and after.

## Files that are yours
Everything under `app/js/` and `app/css/` that the fixes need, `app/dev/*`, `build/checks/S2-*.mjs`, `build/checks/K1-key.mjs`,
`build/checks/K2-subpath.mjs`, `build/checks/S3-run.mjs`, `build/checks/S5-run.mjs`, `docs/DESIGN.md`, `docs/MAIN.md`, `docs/KEY.md`
(only the sentences you change). Never `app/vendor/`, `app/fonts/`, `app/samples/`, `server.js`, `reference/`, `_v1/`.

## The fixes (decided by the orchestrator)
- **D1 (B2-01)** No-server mode, Check (or any call) fails before an answer: the sentence becomes
  `The browser could not reach openrouter.ai. Check your connection. If it keeps failing, OpenRouter may not accept calls from a web
  page: run the studio on your computer with node server.js.` Change it where it is made (`direct.js`) and in KEY.md, K1/K2, S2-strings
  if they quote it. The server-mode sentences do not change.
- **D2 (B2-02, B2-18)** In no-server mode no sentence the user can see may speak of "this PC", Windows paths or ffmpeg. The video item's
  tip there becomes `Video needs the studio running on your computer (node server.js).` Find every other sentence QA-B2 lists under
  B2-18 that shows in no-server mode and give it plain web wording; list each before/after. Server mode wording stays.
- **D3 (B2-03)** The Spent popover footer says where the records really are, from the code: in server mode
  `Full records: logs/calls.jsonl in the studio folder.`; in no-server mode say what `direct.js` actually keeps (read it; if nothing is
  kept beyond the page, `Calls made from this page are listed here until you close it.` — adjust to the truth and say what you found).
- **D4 (B2-05)** Way back: the button's tip is `Bring back "<name of the previous picture>"` (the name changes after each press); the
  toast after a press is `Brought back "<name>".` with the action `Undo`, which presses the way back again. Check: two samples, press,
  read tip and toast, press Undo, the first picture is back.
- **D5 (B2-13)** Stage tags (`labels.js`) get `dir="auto"`, so a long Hebrew name keeps its start and is cut at its own end, like the
  layers row. Check: a 200-character Hebrew name; the tag's visible text starts with the name's first word (compare with a range
  measure or the tag's `scrollLeft`/`dir`, say how).
- **D6 (FIX-C §6)** A toast never grows with its text: `.toast__msg` gets `min-width: 0; overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap;` (and `.toast` a max width that fits the window). Check: open a project named with 100000 characters; the toast's
  width is at most 640 px and at most the window width.
- **D7 (B2-04)** Read `docs/DESIGN.md` on the Move tool. If it says dragging the selected part's body moves the part, the current
  behaviour is a bug: fix it with a check. If it says only the arrows move it, change no behaviour: make the Move tool's tip (and the
  status/hint line if one exists) say `Drag an arrow to move the part. Drag anywhere else to turn the picture.`, with a check on the
  tip text. Say which case you found, with the DESIGN.md line.

## Not fixed (orchestrator; do not touch)
B2-06, B2-15, B2-16, B2-17 and the taste notes go to HANDOFF and `docs/questions.md` as known items (the orchestrator writes those).

## Checks (take the lock for runs; release when done)
`node build/tools/syntax-check.mjs`; `S3-run`, `S2-behaviour`, `S2-strings`, `S2-classes`, `S2-contrast`, `S2-real`, `K1-key`,
`K2-subpath`, `SA-samples`, `S6-app`, and `S5-run` (once at the end, background). Every number at or above FIX-C.md's (S2-behaviour 337,
S3 20, S5-run 376, K1 26, K2 14, SA 37), 0 failures, plus your proofs. No `S6-run`. No paid call; `logs/calls.jsonl` stays 14 lines.
Report in COMMON's format to `build/reports/FIX-D.md`.
