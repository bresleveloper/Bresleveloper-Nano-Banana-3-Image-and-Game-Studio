# PHASE-B — what changed since the job files L1, U1, L2, U2, L3 were written (read this right after COMMON.md and LINUX.md)

Phase A (15 Dec) added the key typed in the page, a no-server mode and samples (`docs/KEY.md`, `docs/SAMPLES.md`). The old job files
are still the work; these lines override them where they disagree.

- **Baselines** are no longer J00's: use `build/reports/REG-A.md` (the full table after phase A). The table now also holds
  `K1-key.mjs`, `K2-subpath.mjs` and `SA-samples.mjs`: every worker who runs "the whole table" runs these three too.
- **Files phase A changed** (do not undo any of it): `server.js` (pickKey, `/api/key`, scrubbing), `app/js/nb3/api.js` (header,
  `signal` + `Stopped.`, mode decision, `checkKey`), `key.js`, `direct.js` (new), `main.js` (key and sample actions, `syncKeyCaps`,
  busy guard), `store.js` (caps `envKey`, `browserKey`, `direct`), `ui/dialogs.js` (`key`, `samples`), `ui/topbar.js` (the Key button at
  the right end; Open is a split control with a chevron menu `Open a file…` / `Samples…`), `ui/overlays.js` (empty state: `Open a sample`
  and `Add your OpenRouter key` buttons), `ui/icons.js` (`key`), `app/css/app.css`, `app/dev/ui-test.js` (mock key and sample actions),
  `S2-behaviour` (groups K), `S5-run` (sections 17–19), `S5-lib`, `F0-store` (13 tests), `H1-check`.
- **Feature F's api half is done** (`requestImage({ …, signal })` rejects `Stopped.` with no `status`, in server and no-server mode).
  L2 no longer owns `api.js`; if L2 needs anything more there, the orchestrator decides.
- **No-server mode must keep working** for every feature you build: Generate, Split, Rebuild go through `api.js`, which routes to
  `direct.js` on a static host. Do not call `fetch('/api/…')` from anywhere else.
- **G (way back)**: the top bar now has, left to right after the title area, the existing buttons, the Key button and the spend figure.
  Put the way-back button right after the document title as the plan says; check nothing overflows at 1280×720 with the Key button and
  the Open chevron present.
- **Store `caps`** today: `{ openrouter, gemini, ffmpeg, envKey, browserKey, direct }`. L1 adds `previous: null` (G0).
- Rebuild's known fault (the model moves a moved part again) is fixed by feature C. It is the most important P1 item: Ariel will test
  Rebuild with his own key on GitHub Pages.
