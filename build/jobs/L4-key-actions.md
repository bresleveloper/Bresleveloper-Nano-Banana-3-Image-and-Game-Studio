# L4 — the key actions and caps in main.js and the store, and the integration proofs (Sonnet, logic side; runs after L3)

Read `build/jobs/LINUX.md`, `build/jobs/COMMON.md`, then **`docs/KEY.md` (whole; §5 is your part)**, then the reports
`build/reports/KEY-S.md`, `L3.md`, and `U3.md` if it exists (U3 builds the dialog in parallel with you).

## Files that are yours
`app/js/main.js`, `app/js/store.js`, `build/checks/S5-run.mjs`, `build/checks/S5-lib.mjs`, `build/checks/F0-store.test.mjs`,
`docs/MAIN.md`, `docs/CONTRACT.md`. You may make a one-line fix in a UI file for a mismatch with `docs/KEY.md` §5 (list it).

## Do
1. `docs/KEY.md` §5 exactly: the three new caps (store default + an `F0-store` test), the boot sequence (no error toast in
   no-server mode), `actions.showKey`, `keyInfo`, `saveKey`, `forgetKey`, `checkKey`, using `app/js/nb3/key.js` and `api.js` as built
   by KEY-S (read them; do not edit them — anything missing goes to "Needs from the owner of ...").
2. Proofs in `S5-run.mjs` (real server without `.env`, in-page fake of the paid routes as the file already does; read `S5-lib.mjs`):
   - a fresh start: `caps.openrouter` false, Generate disabled with the new tip, the Key button primary;
   - through the dialog when U3's dialog exists (else through the actions, and say so): save a well-formed fake key → `caps.openrouter`
     true, Generate enabled, and the fake of `/api/image` sees the header `X-OpenRouter-Key` with that key on a Generate;
   - the key survives a reload (localStorage) and `forgetKey` disables Generate again;
   - a malformed key is refused with the sentence and nothing is stored;
   - `checkKey` against the real server with no key → rejects with the no-key sentence (no upstream call: no key means no call).
   - no-server mode: the studio opened from `build/tools/static.mjs` boots with `caps.direct === true` and shows no error toast.
3. Update `docs/MAIN.md` / `docs/CONTRACT.md` lines for the new actions and caps.

## Checks (take the lock; release it when done)
`node build/tools/syntax-check.mjs`, then the whole table of `docs/PLAN.md` section 2 in order plus `K1-key`, each at or above the
latest reported totals (L3.md, U2.md/U3.md, KEY-S.md) with 0 failures; `S5-run` at the end, once more if you changed anything after it.
