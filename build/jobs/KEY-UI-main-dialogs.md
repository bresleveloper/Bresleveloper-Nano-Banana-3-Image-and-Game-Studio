# KEY-UI — the key actions, the Key button and dialog, and the samples wiring (Sonnet; one owner for main.js + the UI it touches)

15 Dec: this job joins `U3-key-dialog.md` and `L4-key-actions.md` into one worker (Ariel wants to test soon; one owner avoids a
round trip between the halves). Read `build/jobs/LINUX.md`, `build/jobs/COMMON.md`, then **`docs/KEY.md` (whole)** and
**`docs/SAMPLES.md` (whole)**, then both job files `U3-key-dialog.md` and `L4-key-actions.md`: do everything they say, with the
changes below. Then `docs/DESIGN.md` for the look and the words.

## Runs in parallel with
- **KEY-S** (`KEY-S-server-api-direct.md`): owns `server.js`, `app/js/nb3/api.js`, `key.js`, `direct.js`, H1, K1. You import its exports
  exactly as `docs/KEY.md` §3 names them. Until they exist, `key.js` may be missing: do not create it, and do not import a name that is
  not there yet; check `ls app/js/nb3/` and read the file before you wire. If KEY-S is not done when you are ready to run checks, wait
  for it (poll `ls build/reports/KEY-S.md` every 5 minutes, at most 60 minutes), then run.
- **SAMPLES** (`SAMPLES-art.md`): owns `app/samples/*`, `app/js/io/samples.js`, `app/js/ui/dialog-samples.js`. Both JS files exist as
  stubs now with the final export names. You wire them; you do not edit them.

## Files that are yours
`app/js/main.js`, `app/js/store.js`, `app/js/ui/dialog-key.js` (new), `app/js/ui/dialogs.js`, `app/js/ui/topbar.js`,
`app/js/ui/overlays.js`, `app/js/ui/shell.js`, `app/js/ui/icons.js`, `app/css/app.css`, `app/css/tokens.css` (if needed),
`app/index.html` (if needed), `app/dev/*`, every `build/checks/S2-*.mjs`, `build/checks/S5-run.mjs`, `build/checks/S5-lib.mjs`,
`build/checks/F0-store.test.mjs`, `docs/DESIGN.md`, `docs/MAIN.md`, `docs/CONTRACT.md`.
NOT `app/js/nb3/*`, `server.js`, `app/js/io/samples.js`, `app/js/ui/dialog-samples.js`, `app/samples/*`.

## Changes to the two job files
- `dialogs.key` and `dialogs.samples` are created in `createDialogs` (`ui/dialogs.js`), next to the other dialogs.
- The samples wiring of `docs/SAMPLES.md` §2 is yours: `actions.showSamples`, `listSamples`, `openSample`, the empty-state button
  `Open a sample`, and the Open control in the top bar with `Open a file…` and `Samples…`. Proofs: in `S2-behaviour` (mock actions)
  the Samples dialog opens from the top bar and from the empty state and a card calls `openSample` with its id; in `S5-run` (real app)
  opening the sample `paper-theatre` through the dialog puts a 13-layer document on the table, and every sample listed in
  `SAMPLES` at the time you run opens with at least one layer and no error toast (list each id and its layer count in the report).
- Do not run the "whole table" of L4 twice: once at the end is enough (`S5-run` once more only if you changed code after it).
- Features A–K of `docs/PLAN.md` are NOT yours: other jobs build them after you. Do not start them.
