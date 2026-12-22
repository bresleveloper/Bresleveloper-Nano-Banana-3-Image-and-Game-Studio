# NB3 Studio V0.1: handoff

Written 22 Dec 2026, at Ariel's word: "write bulki handoff and stop. push everything to git in another branch with the handoff. we will contines in another machines. include v2 and its sound track."

Read this file first, on this machine or on another one. Then `CLAUDE.md`, then section 8.12 of `kavana/REVERSE-MAP-LOG.md`, which is the approved plan for V0.1. The older v2 files `HANDOFF.md` and `build/jobs/LEDGER.md` (14-15 Dec) now point here.

## 0. The short version

- **Stopped on purpose.** The work stopped after planning and clean-up. Nothing in `app/` or `server.js` has changed since `main` at commit `c4c4a2c`. No server is running. No paid call was made. No check has run since the clean-up.
- **Done:** the Kavana source for V0.1 (nine `.kav` files in `kavana/src/`). Its review passed with two open questions. Its check: 52 units, 0 errors, 0 waiting. The round 3 plan and its approval are in `kavana/REVERSE-MAP-LOG.md`, section 8.12. The clean-up you asked for is done (section 9). This handoff is written.
- **Next:** the code round in section 8.12: J8 (code), J9 (checks), J10 (run), J11 and J12 (CODE-MAP.md and its checks), J13 (README title, results, handoff). Section 5 gives the order and the gates.
- **Where the work is:** branch `v0.1-handoff`, one commit on top of `main` at `c4c4a2c`. `main` is unchanged. Section 9 says how to check the push.
- **Not yet:** nothing goes to `main`, to `gh-pages`, to the public copies, or to the pull requests until Ariel approves the test list (section 7).

**Do not, without Ariel's own word in his own message:**
- make a paid call (a POST to `/api/image`, `/api/detect` or `/api/svg-layers` on a real server), buy credits, or run step 7 of `docs/PLAN.md` (the paid Rebuild call);
- push `main` or `origin/gh-pages`, change the public copies, close pull requests, delete remote branches, push the local tags, or rewrite history;
- open, print or copy any `.env` file, or create an empty `.env` in this folder (it shadows the real key, and paid routes answer 503);
- touch `_v1\`, `reference\`, `app\vendor\`, `app\fonts\`, `logs\calls.jsonl`, `build\baseline-14dec\`, the Kavana plugin folder, or the `Claude Movies` folder.

## 1. What V0.1 is

NB3 Studio is a layered-picture studio. A picture is broken into layers (parts you can move, turn, hide and split), and Nano Banana 3 makes new pictures through OpenRouter.

V0.1 is a **100% browser-based product for this version**:
- The page is plain HTML, CSS and JavaScript, with no build step. three.js is vendored in `app/vendor/`.
- The page calls OpenRouter straight from the browser. The user types their own OpenRouter key into the Key dialog, and it stays in the browser.
- The page never talks to the studio's server, also when it is run on this computer.
- The user's work is saved in the browser's local storage, and it belongs to the user.
- The studio ships two Nano Banana 3 pictures to start from. The export menu has no video item. A tutorial page has six short steps.
- `server.js` is not changed. It still serves the page on this computer at http://localhost:4577.

Section 7 lists what Ariel should test, and what was removed.

## 2. Ariel's words and decisions

Dated where the date is known. Quoted text is his; the rest is paraphrase.

- **22 Dec 2026:** "update decision - we are still on v 0.1." The release is **V0.1**. The labels V0.2 and V1.1 are superseded. The Kavana IDE page has its own version history, which mentions v0.2 in a CSS comment; that stays.
- **22 Dec 2026:** "write bulki handoff and stop. push everything to git in another branch with the handoff. we will contines in another machines. include v2 and its sound track." This file; the branch `v0.1-handoff`; the folder `docs/v0.2` with its sound track.
- **22 Dec 2026:** the old hosting setup is no longer used. Remove every mention of it from the repo. Done in the working tree. Older commits still hold it (section 9).
- **22 Dec 2026:** delete the old check report `REG-K1`. Done.
- **22 Dec 2026:** the old folders. The Kavana worktree is gone, and its branch `kavana` is kept. The archive folder was removed after its 20 heads were checked to be in this repo. The old studio folder under `Claude Movies` was already gone. The Kavana plugin folder: "plugin is not about you, dont touch."
- **22 Dec 2026:** "Claude Code chat history - none of ur business." Not touched.
- **Earlier:** "We do a 100% browser-based product for now, for this version."
- **Earlier:** "project should have few nb3 generated images as examples for user to start play with. thats it. anything the user does is his, and is currently saved in local storage." And: "i meant browser's local storage."
- **Earlier:** bring the picture back ("put back") and "back to start" stay; local storage stays; the video goes ("remove").
- **Earlier:** a friendlier README, and a link to the Kavana repository, https://github.com/bresleveloper/Kavana.
- **Earlier:** "dont push anything yet until i approve this commit." Still the rule for `main`. The branch push is his explicit word, 22 Dec.
- **Earlier:** "So you decide alone about all these questions." And: "I have not found any of your questions meaningful." Decide, list the choices, and say what he can change. Do not ask him what the plan can answer.
- **Earlier:** "I want to see a working Studio ... list them to me so I can remember what to test. So we can finally approve and push it." Section 7 is that list.

## 3. Decisions the main session made

These are not Ariel's words. He can change any of them; each default holds until he does.

1. **Bring back (finding f5):** it takes its own start, like Open, because it lands the picture the same way. Open question for Ariel (section 8).
2. **Tutorial link (finding f6):** the studio has no link to the tutorial in V0.1. The README and the public Pages site link to it. Open question for Ariel (section 8).
3. **Slot 1 note:** "one layer, ready for Split" (it was "1 layer, ready for Split").
4. **Examples:** two pictures.
   - Slot 1 is `app/samples/lighthouse-flat.jpg` (600,074 bytes, sha256 0980B45596A4CBBF00BBD453184A7BA26E0820558C5876DCC43CF42A25C1C3E1), titled "Lighthouse bay, one picture". It is already in the repo.
   - The second is "Jazz poster with a saxophone", copied from `_v1/sample/presets/poster.png` to `app/samples/example-2.jpg` with its bytes unchanged (565,314 bytes, sha256 428606300852B5B2D7988DD1E8F49FE6C3D7323DC1CBA2FEADCEFDDE301333EC). That file is JPEG data under a `.png` name. Keep the bytes as they are.
   - Of the candidates under `_v1`, the poster was chosen. Two others were near-duplicates of it, and a magenta saxophone picture was not chosen.
5. **Opening a sample** names the picture after the sample's entry, not after its file.
6. **Test seeding (correction M4):** the checks load the 13-layer test picture as the user's saved work, instead of opening the file, because opening it gives a different name and source. Where an opening is what is being tested, the check opens the fixture with `actions.openFiles`. No test-only code goes into the product.
7. **Reset** is one undo step, labelled "Reset". It uses the store's gesture form (`store.js` 264-289), and keeps the layers, their order and their choices.
8. **Checks that used the paper-theatre sample** (S5-run 2142 and 2152) use `example-2` instead, because opening a sample needs an id.
9. **The 100vh fallbacks** in `app/css/app.css` (lines 7 and 396) and `docs/DESIGN.md` line 82 stay as they are. The plan had dropped them under a step that Ariel removed; that withdrawal is final.
10. **The IDE page:** there is no git worktree for the `kavana` branch any more. `kavana/kavana-ide-nb3.html` is edited in J8d. The `kavana` branch gets the same bytes by a commit after approval. Check N9 proves that one edit serves both copies.
11. **The paper theatre** (the old first load) is removed from the product. It stays only as a test fixture under `build/checks/fixtures/`.
12. **Kavana output:** `kavana/kavana.json` names `app` as its output folder. That folder is relative to the Kavana project, so it means `kavana/app/`, not the studio's `app/`. Nothing is written there now.

## 4. Status

| Part | State | Where |
|---|---|---|
| Kavana source for V0.1 (8 edited `.kav` files, plus `tutorial.kav`) | Done. Check: 52 units, 0 errors, 0 waiting. Review passed, with two open findings (f5, f6). | `kavana/src/` |
| Round 3 plan (8.1 to 8.11) and its approval (8.12) | Done. The approval, by the planner (an Opus subagent), is the source of J8 to J13. | `kavana/REVERSE-MAP-LOG.md` |
| Kavana handoff (the planner's) | Done, updated for the review. | `kavana/HANDOFF-REVERSE-MAP.md` |
| Product code (`app/`, `server.js`) | Not started. Unchanged since `c4c4a2c`. | `app/` |
| Sample pictures, the tutorial page, `docs/SAMPLES.md` | Not started. | `app/samples/`, `app/tutorial.html` |
| Check edits, new checks N1 to N10 | Not started. | `build/checks/` |
| The run (J10) | Not started. | - |
| `kavana/CODE-MAP.md` (J11, J12) | Not started. | - |
| README: title `NB3 Studio V0.1`, tutorial link (J13) | Not started. The README body is already rewritten (`c4c4a2c`). | `README.md` |
| Clean-up of the old hosting setup | Done in the working tree. | section 9 |
| Old check report `REG-K1` | Deleted (in the branch's commit). | - |
| Local worktrees | Only the main folder. The Kavana worktree and the gh-pages worktree are removed; the branches stay. | - |
| Stash | Dropped. | - |
| Archive folder | Removed after its heads were checked in this repo. The seven local tags are kept. | section 9 |

## 5. Next steps, in order

Follow the steps in order. Each job's exact text is in `kavana/REVERSE-MAP-LOG.md`, section 8.12. Every step keeps one owner per file, one command-heavy job at a time, and hidden processes only.

**Step 1: J8, code (Sonnet, four jobs).** Part 1 of 8.12 has the exact text of each change.
- **J8a:** `app/js/stage/rig.js`, `app/js/stage/stage.js`, `app/js/main.js`, `app/js/ui/inspector.js`.
- **J8b:** `app/js/nb3/api.js`, `app/js/nb3/direct.js`, `app/js/nb3/key.js`, `app/js/store.js`, `app/js/ui/dialog-key.js`, `app/js/ui/dialogs.js`, `app/js/ui/topbar.js`, `app/js/ui/shell.js`. Delete `app/js/video.js` and `app/js/ui/dialog-video.js`.
- **J8c:** `app/js/io/samples.js`, `app/js/ui/dialog-samples.js`, `app/css/app.css`, `docs/SAMPLES.md`, and the new `app/tutorial.html` and `app/css/tutorial.css`. Copy `example-2.jpg`. Remove the four old sample files and the six thumbnails, and the other files that Part 1 lists under `app/samples/` and `app/demo/`. Move the paper-theatre fixture to `build/checks/fixtures/`.
- **J8d:** `kavana/kavana-ide-nb3.html` only (five edits).
- Line endings are fixed per file: CRLF for `app.css`, `main.js`, `inspector.js`, `samples.js`, `dialog-samples.js`, `api.js`, `direct.js`, `key.js`, `store.js`, `dialog-key.js`, `dialogs.js`, `topbar.js` and `shell.js`; LF for `stage.js` and `rig.js`; LF with no BOM for the two new files.

**Step 2: J9, checks (Sonnet, four jobs).** Part 2 of 8.12. Forty existing check files are edited; 20 of them are QA record scripts. New: `build/checks/fixture-lib.mjs`, six `V01-*.mjs` checks (N1 to N7), and N8 to N10 as shell lines (N10 checks the sha256 of `example-2.jpg`). Nothing is deleted or loosened. A count that moves is explained, or the check goes back to J9.

**Step 3: J10, the run (Haiku).** Part 3 of 8.12: seventeen steps. It runs in a copy of the folder that has no key. The D2R gate comes first: `tasklist | findstr /i D2R` must print nothing. Then the checks, one at a time. `build\tools\stop-all.ps1` runs last. A failing check does not stop the run. A check that cannot run is "not run", never "passed". S6-run is reported as not run.

**Step 4: J11 and J12.** Sonnet writes `kavana/CODE-MAP.md`. Haiku runs its checks 1 to 6. **Check 6 is stale.** Its list of expected `git status` lines was written at job 8, before this push. Re-derive it from the tree at J12's time before it runs. Do not copy the old list.

**Step 5: J13 (Opus).** The README title `NB3 Studio V0.1`, and a link from the README to the tutorial. Then the results, and this handoff updated.

**Step 6: show Ariel.** Start the studio hidden (`start-studio.bat` or `node server.js`, with `windowsHide`) so he can see it on localhost. Send him section 7 and the list of changed checks. Wait for his word.

**Step 7: only after his approval.** Bring the branch into `main` (fast-forward or merge, his choice), push `main`, close PRs #1 and #2 with a note, delete the two remote branches named in section 9, and tag `v0.1` if he wants. Step 7 of `docs/PLAN.md` (the paid call) stays with his word.

## 6. Checks

- **The set:** `build/checks/*.mjs` and the shell lines in 8.12. Names include F0, H1, S3, S1, S2-behaviour, S2-real, S2-yellow, S6-app, P1, S5-sizes, K1-key, K2-subpath, SA-samples, S5-run, S6-run, SMOKE, the QA scripts and the REG runs.
- **Last recorded results:** REG-K1 (the K1-key check on Windows, after the path fix): 26 passed, 0 failed. `build/reports/REG-B.md` (15 Dec, v2): 21 of 21 scripts matched, 0 failures. `build/reports/REG-W.md` is the later Windows run on the merged main (commit `750a14c`); read its result there.
- **Forecast after V0.1** (the planner's numbers; J10 settles them): S5-run 374, plus 4 not run; S5-sizes 107, plus 2; K2-subpath 15; SA 14, plus 3.
- **Not run, and why:**
  - SMOKE: paid, and it still watches `/api/image`, which the page no longer calls. It needs a rewrite and Ariel's word.
  - S6-run: reported as not run in J10.
  - The real-graphics steps (step 5 of the earlier plan): they need Ariel's Windows machine, with the D2R gate.
  - CORS: whether openrouter.ai answers a web page. Only Ariel's own free "Check the key" in a browser can settle it.
  - The QA record scripts: edited, not run. Running them is his call.

## 7. The test list for Ariel

Use this list to test V0.1 on localhost:

1. Hold Ctrl and drag on the picture: it slides left, right, up and down, and does not turn. A plain drag still turns it. A Ctrl click on a part still chooses its layer.
2. **Centre**, at the bottom of the side panel, now under both headings, Picture and Layer: the view goes back to how it was when you opened the picture, with the same zoom, angle and position. The layers stay where they are, and a running Spin stops.
3. **Reset**, beside it: the view goes back as with Centre, and every layer goes back to how it was when you opened the picture: its place (depth too), turn, size, see-through, and shown or hidden.
   - A layer made by Split goes back to where Split placed it.
   - A layer you added by hand keeps its place.
   - A locked layer moves back too, and its lock stays on.
   - One Undo brings it all back. The undo step is called Reset.
   - Bring back counts as opening: the picture you bring back starts again from how it came back.
4. The Export menu has no Video item.
5. The studio works in the browser only. It never talks to the studio server, also when you run it on your computer. You always add your own OpenRouter key with the Key button. The list of calls is the one kept in this browser (the last 200).
6. Samples are two Nano Banana 3 pictures:
   - `Lighthouse bay, one picture`, with the note `one layer, ready for Split`. The note changed: it said `1 layer, ready for Split`;
   - `Jazz poster with a saxophone`, with the note `A saxophone, the Eiffel Tower and the title Paris Jazz 2026; one layer, ready for Split`.

   Choosing one opens it as a new picture with one layer, ready for Split, named as in the list. The first visit shows the lighthouse picture, flat and straight on. A paid run for more samples needs Ariel's word, with the count and the size.
7. A tutorial page, `app/tutorial.html`, with six short steps: open the studio, add your key, open an example, move the view, Reset and Centre, export. It links back to the studio. The README will link to it (J13). The studio has no link to it (f6, still open).
8. The README is called NB3 Studio V0.1.
9. The old Kavana IDE page no longer mentions the studio's video. The Kavana Video building block stays, because it belongs to Kavana.

**Removed, for Ariel to see:**
- Video: the Export item, the recording and its dialog.
- The server mode of the page: the use of the server's `.env` key, the server's call list, and layered SVG through Google.
- The per-layer Centre.
- The inspector's per-layer Reset. The layer menu's Reset position still takes one layer's place, turn and size back to none, keeping its see-through.
- The samples `Paper theatre`, `Lighthouse bay, split by Nano Banana 3`, `Night city`, `Under the sea` and `Desert caravan`, and all six thumbnails.
- The paper-theatre first load. The paper theatre stays only as a test picture for the checks.

**Not changed:** `server.js` still serves the page on this computer.

## 8. Open questions

Each one has the default that is already in place. Ariel's answer changes it.

1. **f5, Bring back:** its own start, as Open. Does he agree? [in place]
2. **f6, tutorial link:** no link from the studio in V0.1; the README and the Pages site link to it. Does he agree? [in place]
3. **`docs/v0.2`:** kept under this name. Rename it to `docs/v0.1`? [kept]
4. **The public copy at nano-banana-3-studio.freesite.click:** it is still live, and it has not been touched. Take it down? [left up]
5. **The seven local tags** (`archive/...`, `backup/...`): push them to GitHub? [not pushed; origin has no tags]
6. **Agent transcripts:** copy them into the repo, in a folder he names? [not copied; they stay on this machine]
7. **Old history:** three files in older commits on `main` still contain the old hosting setup's name (the `REG-K1` report, and two Kavana files). Rewriting history would remove them. That is destructive. [not done]
8. **CORS:** does openrouter.ai answer a web page? [unproven]
9. **Test seeding (M4):** the main session's choice; he may overrule it. [in place]
10. **QA record scripts:** run them or not? [not run]
11. **SMOKE:** rewrite it before any paid run, and only on his word. [not edited, not run]
12. **Landing on `main`:** fast-forward, merge, or a pull request from `v0.1-handoff`? [not decided]
13. **`kavana.json` output `app`:** keep it? It means `kavana/app/`. [kept]
14. **The Windows v2 finish commit:** `nb3-v2-finish-14dec` (`a1cc287`, "NB3 Studio v2: amendments A-I and K, QA passes, step 8 fixes") is on GitHub but not in local `main`, so the new branch does not carry it. Add it to the new branch? [not added]

## 9. Git

- **Repository:** `origin` is `bresleveloper/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio` on GitHub. The repository is **public**, so the branch, the logs and the audio are public once pushed.
- **Pages site:** https://bresleveloper.github.io/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/ (Pages is switched on by hand). Its branch is `gh-pages`: local `ed2cd28`, `origin/gh-pages` `77d52ac`. Do not push it. Its local worktree was removed; the branch stays.
- **`main`:** local `c4c4a2c`. `origin/main` was at `895853e` when last checked (22 Dec). Local `main` has 55 commits that `origin/main` does not have. The new branch starts from local `main`, so those commits reach GitHub with this push, though not `main`. Local `main` contains the v2 line of the Linux container work (`claude/vigilant-babbage-1kkqak`, head `d529775`).
- **`v0.1-handoff`:** new, one commit on top of local `main` (`c4c4a2c`). The commit holds: the Kavana source for V0.1, and the round 3 plan with its approval; the `.gitignore` block for the Kavana working files; the deletion of `build/reports/REG-K1.md`; the `docs/v0.2` folder with the sound track `NB3 game studio.m4a`; and this handoff, with its pointers in `HANDOFF.md` and `build/jobs/LEDGER.md`. To check the push: `git ls-remote --heads origin v0.1-handoff`.
- **`kavana` branch:** kept. It has five commits that are not in `main` (among them `5bf0662` and `abc81b0`). The README's IDE link opens its copy of the IDE page through htmlpreview.
- **Remote branches (checked 22 Dec, `git ls-remote --heads origin`):** `main` `895853e`; `claude/vigilant-babbage-1kkqak` `d529775` (PR #1, the Linux container's v2 line, contained in local `main`); `nb3-v2-finish-14dec` `a1cc287` (PR #2), one commit, "NB3 Studio v2: amendments A-I and K, QA passes, step 8 fixes", on top of `cbe6e4a`, **not contained in local `main`**; `gh-pages` `77d52ac`; `kavana` `5bf0662`.
- **Local tags (seven):** `archive/nb3-v2-finish-14dec`, `backup/gh-pages-ed2cd28`, `backup/kavana-5bf0662`, `backup/main-cbe6e4a`, `backup/origin-gh-pages-77d52ac`, `backup/origin-main-895853e`, `backup/vigilant-d529775`. Origin has no tags (checked 22 Dec).
- **Pull requests (open):** #1 from `claude/vigilant-babbage-1kkqak` to `main`; #2 from `nb3-v2-finish-14dec`. On approval, close both with a note, and delete those two remote branches (his word).
- **Clean-up done on 22 Dec:** the Kavana worktree (`NB3-kavana`) removed, with its branch kept; the archive folder removed after its 20 heads were checked in this repo; the gh-pages worktree removed, with the branch kept; the one stash dropped; the old check report deleted; the old hosting files and settings removed from the working tree and from the user's profile.
- **Older history:** three files on `main`, in older commits, still contain the old hosting setup's name. Section 8, question 7.
- **Identity:** the local git identity is set in this repo's `.git/config`, which is not pushed. On another machine, set the identity Ariel uses.

## 10. Where things are

- `README.md`: the public README. Its title changes to V0.1 in J13.
- `HANDOFF-V0.1.md`: this file.
- `HANDOFF.md`: the v2 handoff of 14-15 Dec (older; points here).
- `CLAUDE.md`: the project rules.
- `docs/PLAN.md`: the v2 plan (older). Its step 7 is the paid call.
- `docs/DESIGN.md`: the design. Section 8 quotes texts that V0.1 removes, so the `S2-strings` check's NOT FOUND count will grow.
- `docs/KEY.md`: the contract for the key in the page.
- `docs/SAMPLES.md`: rewritten in J8c.
- `docs/v0.2/`: the v2 folder, with `NB3 game studio.m4a` (the sound track).
- `app/`: the studio (plain JavaScript; vendored three.js in `app/vendor/`; fonts in `app/fonts/`).
- `app/samples/`: `lighthouse-flat.jpg`; `example-2.jpg` after J8c.
- `server.js`: the local server. Not changed.
- `kavana/`: the Kavana project. `kavana.json`, `src/*.kav`, `REVERSE-MAP-LOG.md` (the plan, section 8.12), `HANDOFF-REVERSE-MAP.md` (the Kavana handoff), `kavana-ide-nb3.html` (the IDE page), `.claude/settings.json`. The folder `kavana/.kavana/` holds this machine's review files, and git ignores it.
- `build/checks/`: the checks.
- `build/tools/`: `cdp.mjs` (hidden Chrome), `lock.mjs` (the check lock), `stop-all.ps1`, `publish-ghpages.sh`.
- `build/reports/`: the reports. `REG-B.md` is the last full v2 regression; `REG-W.md` is the later Windows run.
- `build/jobs/`: the v2 job files and `LEDGER.md` (older).
- `logs/calls.jsonl`: the server's call log. Public by Ariel's choice. Pictures are redacted. Never edit it.
- `_v1/`: the old version. Never edit.
- `reference/`: never edit.
- `build/baseline-14dec/`: never edit.

## 11. For the next machine

1. Get the branch: `git fetch origin`, then `git switch v0.1-handoff`. On a fresh clone: `git switch -c v0.1-handoff --track origin/v0.1-handoff`.
2. Set the git identity Ariel uses for commits on that machine. Do not put his email in any file.
3. On Windows, keep `core.autocrlf` true, as on this machine. The CRLF rules for the `.kav` files and the checks depend on it.
4. Install Node (the checks are `.mjs` scripts; the server uses Node built-ins) and Chrome. The checks drive a hidden Chrome through `build/tools/cdp.mjs`; check the browser path there.
5. Install the Kavana plugin the same way as on this machine. On this machine it sits in the work folder, outside the repo; do not change it. Run its check with `node <plugin>/tool/kavana.mjs check --dir kavana`.
6. The repo has no `.env`, and must not get one. On this machine the server finds the shared key in `..\Claude Movies\.env`, a sibling folder shared with other work. On another machine, the page's Key dialog holds the key in the browser.
7. Claude Code's memory is per machine and not in git. The rules that matter are in `CLAUDE.md` and in this file.
8. The Kavana review files (`kavana/.kavana/`) are not in git. Their decisions are already written into the `.kav` source.

## 12. Rules (from `CLAUDE.md`, condensed)

- **Orchestration.** The main session plans and chooses; it runs no build, copy, check or measurement itself. Haiku runs jobs and checks, from exact commands. Sonnet does code and judgment. Opus plans and approves. One owner per file. One command-heavy job at a time. A worker never starts other agents. Hidden processes only (`windowsHide`, hidden Chrome); no visible browser unless Ariel asks.
- **Kavana first.** Every product-code change goes through Kavana: source in `kavana/src/`, then `check`, `map` and `units`, then the Opus reviewer (`review request`, `review apply`, and `review status` must say passed), then the Opus approval, then the code. The Kavana build (`kavana next`) cannot build this stack, so it stops; the code is written by agents from the approved plan. `server.js` has no Kavana description yet; it gets one the first time it changes.
- **Money.** No paid call (a POST to `/api/image`, `/api/detect` or `/api/svg-layers` on a real server) without Ariel's word in his own message, with the count and the size. "continue" is not that word. Never buy credits.
- **Secrets.** Never open, print or copy any `.env` file.
- **Never edit:** `_v1\`, `reference\`, `app/vendor/`, `app/fonts/`, `logs\calls.jsonl`, `build/baseline-14dec/`.
- **Checks.** A check is never deleted or loosened to make it pass. "not run" is never "passed".
- **Stop what you start.** `build\tools\stop-all.ps1`. Before a graphics job, `tasklist | findstr /i D2R` must print nothing.
- **State files.** They hold reasoning and Ariel's verdicts, not a journal of routine work.
- **Git.** Nothing goes to `main` before Ariel approves. Commit messages end with the `Co-Authored-By` line the session uses.

## 13. Known gaps and risks

- **CORS is unproven** (section 8, question 8). The V0.1 design is browser-only. If openrouter.ai refuses browser calls, that design does not work as planned, and the server mode that V0.1 removes from the page would be needed again. Ariel's free "Check the key" test settles it, so it should come early.
- **Check 6 is stale** (section 5, step 4).
- **The planner's counts are forecasts** until J10 runs.
- **SMOKE needs a rewrite** before any paid run.
- **`S2-strings`** will show more NOT FOUND entries (`docs/DESIGN.md` section 8). J10 lists them for Ariel to read.
- **`kavana/README.md`** has two stale facts: "35 webparts", and `server.js` "is not described yet". They are listed under open items in `kavana/HANDOFF-REVERSE-MAP.md`.
- **Known limits carried from v2** (`HANDOFF.md` and `build/jobs/LEDGER.md`, R16). The V0.1 plan does not fix them: white parts are faint on the Light table; layer, part and sheet naming; greyed buttons explain only on hover; SVG layers go 0.2/255 off after a round trip; an edit under 800 ms before a reload can be lost; a cut PNG opens silently; tags overlap at 30 layers; a Stop during Split discards finished parts (and says so).
- **The repository is public.** The branch, the logs and the audio are public once pushed.
- **The Kavana plugin folder** is outside the repo. Do not change it.

## 14. Logs, and where the agent transcripts are

- **Agent transcripts:** one file per agent, in this user's Claude Code temp folder (`AppData\Local\Temp\claude\...\tasks\<agent id>.output`). They are on this machine only, not in git, and the temp folder can be cleared. Ids of the main jobs: the Kavana source jobs J2 `afe3492e4a1380722`, J2b `ab4e546537b34ede3`, J3 `a326948cc13efb0f0`, J4 `a2d2b314954300262`; the reviewer `a6b33eedaa04a1386`; J6 `a27bc74ebf9cc1ad7`; the planner (8.12) `a29474110da4b81db`; the clean-up jobs C1 `ad233eb65a6dc15f4`, C2 `afbe467c23041ae06`, C3 `afaac76314717f031`, D1 `ad6bc6a076f84bc9c`, D2 `a505cb7662036a15b`, D3 `a96de648be600dba3`, E1 `acd1250b3f3fcd05b`.
- **Kavana review files:** `kavana/.kavana/` (ignored; this machine only).
- **Server call log:** `logs/calls.jsonl` (in git; Ariel chose to publish it; pictures are redacted).
- **Build reports:** `build/reports/` (in git).
- **Claude Code chat history:** not ours, not in the repo, not touched.

## 15. How Ariel works with us

- He wants decisions, not questions the plan can answer. Decide, list your choices, and say what he can change.
- He wants to see the studio running on localhost, with a list of what to test.
- He stops things when he says stop. A "stop" means stop and write the handoff.
- He is strict about: no paid call without his word; no check weakened; no mention of the old hosting setup; no touching folders outside the project.
