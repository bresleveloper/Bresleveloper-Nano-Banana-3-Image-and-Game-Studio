# U3 — the Key button and the OpenRouter key dialog (Sonnet, interface side; runs after U2)

Read `build/jobs/LINUX.md`, `build/jobs/COMMON.md`, then **`docs/KEY.md` sections 1, 5 and 6 (the law for this job)**, then
`docs/DESIGN.md` (look, words, dialogs) and the reports `build/reports/U1.md`, `U2.md`, `KEY-S.md`.
Look at how an existing dialog is built (`ui/dialog-rebuild.js`, `ui/modal.js`, `ui/shell.js`) and copy its pattern.

## Files that are yours
`app/js/ui/dialog-key.js` (new), `app/js/ui/topbar.js`, `app/js/ui/overlays.js`, `app/js/ui/shell.js`, `app/js/ui/icons.js`,
`app/css/app.css`, `app/css/tokens.css` (only if needed), `app/index.html` (only if needed), `app/dev/ui-test.js` and the other
`app/dev/*` pages the S2 checks drive, every `build/checks/S2-*.mjs`, `docs/DESIGN.md`.
NOT `app/js/main.js`, `app/js/store.js`, `app/js/nb3/*`, S3/S5/H1/K1 checks (another worker, L4, builds the real actions now).

## The contract (build to exactly this; `docs/KEY.md` §5)
`actions.showKey()`, `actions.keyInfo()` → `{ stored, envKey, direct }` (sync), `actions.saveKey(key)` → Promise `{ stored }` or rejects
with a sentence, `actions.forgetKey()`, `actions.checkKey(key?)` → Promise `{ ok, source, label, limit, limitRemaining, usage, isFreeTier }`
or rejects with a sentence. `store.state.caps` has `openrouter`, `envKey`, `browserKey`, `direct` (read them on the `caps` event).
`mountShell` returns `dialogs.key` with `open()` and `close()`. The mock actions of `app/dev/ui-test.js` implement all of this
(a mock key check that answers after a short delay, and one that fails, chosen by a URL word such as `keycheck=fail`).

## Do
1. Everything in `docs/KEY.md` §6 and the empty-state button and tips of §1.
2. Proofs in `S2-behaviour.mjs` (mock actions): the Key button is primary with no key and plain with one; it opens the dialog;
   first focus on the field; Enter saves (mock `saveKey` receives the typed value), the dialog closes and the caps update; a bad key
   shows the sentence in the dialog and does not close it; `Check the key` shows the success line and, with `keycheck=fail`, the
   error sentence; `Forget the key` calls the mock and the masked key line goes away; the env line shows only when `envKey`; the
   no-server line shows when `direct`; the field is `type="password"` until `Show`; Escape closes; nothing leaves the dialog at
   1280×720; the empty-state button shows only while no key is usable; Generate's tip is the new sentence while no key.
   `S2-strings` knows every new sentence. Every existing proof stays green; update an expected figure only when your feature
   changed it (old → new in the report).
3. Look at: the top bar with no key and with a key (1440×900 and 1280×720), the dialog empty, with a saved key, after a good check,
   after a failed check (`build/checks/U3-*.png`), and say what you saw.

## Checks (take the lock; release it when done)
`node build/tools/syntax-check.mjs`, then one at a time `S2-behaviour`, `S2-real`, `S2-strings`, `S2-classes`, `S2-contrast`,
`S2-yellow`. Numbers at or above `build/reports/U2.md`'s, 0 failures, plus your proofs. `S2-real` uses the real app: if it fails only
because the real `actions.showKey` etc. do not exist yet (L4 is building them), say so with the exact line.
