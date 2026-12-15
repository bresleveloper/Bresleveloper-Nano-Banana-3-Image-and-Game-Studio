# QA-B2 — fresh eyes (Sonnet; read-only; runs after FIX-C, alone)

Read `build/jobs/LINUX.md`, `build/jobs/COMMON.md`, `build/jobs/QA.md` (the QA rules: you change no product file, you write only
`build/checks/QA-B2-*.mjs`, pictures `build/checks/QA-B2-assets/…`, and `build/reports/QA-B2.md`), and `docs/PLAN.md` section 7.
Do PLAN §7 items 1–6, with these additions and changes (orchestrator, 15 Dec):

- **Where Ariel will test first:** GitHub Pages, i.e. the studio served as static files under a sub-path with no `server.js`
  (no-server mode, `docs/KEY.md` §4 and §7). Do item 1 (the storyboard) **twice**: once served that way (a static server on
  `/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/` with the gh-pages layout: the repo's `index.html` at the root redirecting
  to `app/`; copy how `build/checks/K2-subpath.mjs` does it) and once from `node server.js` on your own port (`NB3_PORT=4587`).
  1920×1080 and 1440×900 for the first; 1440×900 only for the second.
- **Add to the storyboard** the moments built on 15 Dec: the first screen with no key (the empty state's "Open a sample" and
  "Add your OpenRouter key"), the Key dialog (empty, with a made-up key typed but **not** checked against openrouter.ai: the Check
  button must not be pressed in the server mode; in no-server mode the browser cannot reach openrouter.ai from this container, so
  press it there once and record the sentence it shows), the Samples dialog and opening each of the 6 samples (one screenshot
  each), the Open split button's menu, the Stop buttons in Generate and Rebuild (opened, not sent), the way-back button state, and
  the Split dialog's list. "Unclear what to do next" notes are the point of item 1.
- **No paid call, ever:** a page guard that fails any POST to `/api/image`, `/api/detect`, `/api/svg-layers` and any request to
  `openrouter.ai` other than the one Check press above (which the container's proxy refuses anyway). Report the guard's tally.
- Item 2 (motion strips): the opening, the slider 0→100% (the 60% hand-over), each view preset. 12 fps strips as one image each.
- Item 6: `reference/nb3-layers-featured.jpg` (read it, never edit `reference/`).
- Look at every picture yourself (Read tool) before you write about it. Every finding:
  `id · blocker | should fix | taste · what · exact steps · the picture path or number`.

Take the lock per numbered item (`node build/tools/lock.mjs take QA-B2`), `beat` it every 10 minutes, release between items.
Stop every server and browser you start, by PID. `logs/calls.jsonl` must still have 14 lines at the end.
