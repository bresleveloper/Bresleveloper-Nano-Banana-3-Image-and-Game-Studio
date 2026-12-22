# Handoff to the Kavana team: mapping existing code to a Kavana source

From the NB3 Studio repository, 22 Dec 2026. Updated the same day, after two review rounds. Written from
`REVERSE-MAP-LOG.md`, which has every command, every changed line and every reason. The map itself is `CODE-MAP.md`.
What still waits for a result is marked **pending**. What nobody has settled yet is marked **open**.

## The case

NB3 Studio is a hand-written page: plain HTML, CSS and JavaScript with three.js, and a small Node server. The code
came first. Its Kavana source, `kavana/src/*.kav`, was written afterwards **by an AI, from the code**. At the start it
had 40 units: the site, the page Studio, 35 webparts, one interface, one data shape and one named value. So the "human"
lines in these files are not the user's words. The user, Ariel, said so and allowed them to be rewritten to match the
code. Kavana assumes the opposite: an agent never changes a human line on its own (`reference/language.md` line 144).
The language has no way to say that a human line came from code.

Ariel asked for two things: the source must describe the code as it is (the code is the truth), and every unit must be
mapped to the code that does its work.

Since the review, the source describes **the browser version only**: plain HTML, CSS and JavaScript, all client side
(Ariel's answer to f1, below). It now has 49 units: the site, the page Studio, 34 webparts, one interface, eight data
shapes and four named values.

`server.js` stays in the repository. It is not part of the current version, and no unit describes it. The page still
holds the code of its server mode (the server branch of `app/js/nb3/api.js`, the video dialog, the server lines of the
key dialog), and the source does not describe that code either. `CODE-MAP.md` now says so (lines 9 and 11), and its
checks ran (What we did, 4). These differences, and the others found, are listed under Known gaps.

## What we did

1. **Audit.** Every unit was read sentence by sentence against the code, read-only. 19 units matched and 21 matched in
   part. None described something that is not in the code. 13 of 51 code files hold code that no unit describes
   (`server.js` and twelve shared helpers).
2. **Rewrite.** 21 human lines in 19 webparts were rewritten from the code, and the sample data shape and values were
   aligned with the code's record. Each line is still one short description, and the review then wrote the intent and
   agent lines. Some examples of what was wrong:
   - the mark has three squares, not two;
   - the spin is 20 degrees a second, not a fifth of a turn;
   - Find the parts asks for eight parts, not ten;
   - dropped pictures become layers of one picture, not pictures side by side;
   - a layer name has no 60-character limit (only the picture name has one).
3. **Check, map, units, and the review.** `kavana check` reported 0 errors before each review. The review ran twice
   (next section) and passed on the second round, with one question open.
4. **The map**, `CODE-MAP.md`. It was first written with 40 unit rows and 25 clause rows (every `when` and `on`).
   - Each row gives up to four code places as `path:first-last` and a name found in that range, a confidence (exact or
     likely), and one line of evidence quoted from the code.
   - Six shell checks test it (in the log, step 5): every unit once, every place exists and holds its text, every exact
     row has evidence, every code file is either mapped or listed as undescribed, every clause once, and the working
     tree is clean apart from this job's files.
   - A Sonnet agent updated the map for round 2: VideoDialog out, the ten new declarations in, and the browser-only
     scope in its header.
   - Then a Haiku agent ran the six checks. Checks 1 to 5 printed nothing, so they passed.
   - Check 6, the working tree, was matched by reading, not by comparison, because its expected list was prose. The
     list is now literal lines with a `diff` (log, step 5), so the next run compares it mechanically.
   - Four grep counts showed that the checks read real data: 79 code places, 49 unit rows, 25 clause rows and 71 lines
     that contain "exact".
5. **The approval** of the repository's `CLAUDE.md` step 3. An Opus agent held the round-2 change against the code,
   file by file, and approved it with 30 checks (in the log, step 7). Each check prints only when it fails. They ran
   and printed nothing, so all 30 passed.
   - Later, the map's update found a mismatch that the approval and its checks had missed: the type of a layer's
     source in the saved shape (Known gaps, f).
   - The approval stands, with that gap listed, because it approved a change of the source with no change of the code.
6. Nothing in the studio code and no setting in `kavana.json` had to change.

## The review, in two rounds

**Round 1**, about the whole project. The request was 498 lines. The `kavana-reviewer` agent (Opus) answered, and
`review apply` printed `61 description(s) written into the source · 3 finding(s) · verdict: blocked` (exit 2). The 61
intent and agent lines went into the source before the block, as Ariel allowed. There were three blockers (word for word
in the log):

- f1, at `site/stack`: the site is `@static`, yet seven descriptions depended on a studio server that the project
  never declares. Describe the server, or make those parts work without one?
- f2, at `webpart:GenerateDialog/webpart:1`: there were no model ids for Nano Banana 3 and for Find the parts, and no
  price per call at 1K, 2K and 4K.
- f3, at `webpart:ExportMenu/webpart:1`: the shape of a saved project was declared nowhere.

Ariel answered each in his own words, saved with `kavana review reply`:

- f1: "current version should be pure html css js, all client side"
- f2: "current browser version, if user put openrouter key, it users nano banana 3 fixed"
- f3: "all saved data to local host only"

The source was then changed from the code. A Sonnet agent wrote the change, and only human lines changed.

- VideoDialog left the source: in the browser version its menu item is always asleep.
- 15 human lines now describe the browser version. The calls go from this browser straight to openrouter.ai with the key
  saved in this browser. The call log is the browser's own (the last 200). The work is kept in this browser, and files
  are opened from this computer and downloaded to it.
- Ten declarations were added next to `{samples}`, with the code's values:
  - `imageModel`, `detectModel` and `prices` (with `data CallPrice`);
  - `data SavedProject` with its five parts, from `serializeDoc`.

After the change, `kavana check` reported 49 units, 0 errors and 0 warnings.

**Round 2**, about only what changed. The request was 851 lines. It listed 55 changed places, the 15 edited
descriptions under REVIEWED with their old intent lines, and the three answered findings. `review apply` printed
`11 description(s) written into the source · 1 finding(s) · verdict: ready`.

The reviewer wrote 11 intent lines anew, among them all seven that still spoke of the studio server, its key or video.
f1, f2 and f3 were settled. `review status` said "stage 2: passed, 1 open question" (f4, under Open items).

What this shows for the Kavana team:

- In a reverse map, f2 and f3 asked the human for facts that the code already holds:
  - the models: `server.js` 15-16 and `app/js/nb3/direct.js` 8-9;
  - the prices: `app/js/nb3/pipeline.js` 15;
  - the saved shape: `app/js/model.js` 78-96.

  f1 offered two choices where the code does both. A review that reads the adopted code (the proposal below) would find
  these facts itself.
- `kavana check` does not count a description whose human line was edited as waiting: it showed 0 waiting after 15 such
  edits. The next review request lists them, under REVIEWED, marked "edited since the last review". A user who watches
  only `check` can miss that a review is due.
- `review reply` saves an answer whatever the state of the finding (`tool/kavana.mjs` 11247-11253), so editing the source
  before replying worked.

## Where the tool stopped (citations: `tool/kavana.mjs`)

- **The mapping is a build record.** `kavana-map.json` (9529) lives in the output folder (path built at 10702) and is written
  only by `recordBuild` (11027-11050, the write at 11039). `kavana record` (11332) and `kavana next` (12184) call it.
  `record` refuses units with no code in the output folder (11319-11326) and refuses when verify finds problems
  (11327-11330).
- **Verify reads only the output folder** (`verifyProject` 10949-10956): an empty one gives
  `nothing was built yet: there is no code in app/` (11301). Code that lives anywhere else cannot be verified or recorded.
- **No technology guide for `@html @static @css`** (`reference/stages.md` 103), so the build stops and never puts code in
  the output folder. A static page can be checked and reviewed in Kavana, but never mapped.
- **A hand-written mapping breaks every command.** All commands except init, help and version load the project (`main`
  12340, `loadProject` called at 12356). A `kavana-map.json` that is not valid JSON or not in the tool's shape stops even
  `kavana check`: "... is not a mapping as the tool writes it ... Nothing was done." (10672, 10701-10709). Its entries
  also need fingerprints that only the tool computes from code it built (`hash32` 1409-1413; 4385-4387; 8606).
- **The output folder is not safe for real code.** A build may delete files there (`kavana/README.md`; `stages.md` 22).
  So `output` cannot simply point at the existing `app/`.
- **Nothing records where a human line came from.** When a source is written from code, its human lines are an agent's
  words. Today the only way to change them is to treat the user's permission as the user's words.

## A proposal: adopt existing code

Three options were weighed:

- A. **An adopted map.** A file next to the review (`.kavana/adopted.json`), written by a command, that points units and
  clauses at code anywhere in the repository. The tool never writes into that code.
- B. **A foreign output folder.** `output` points at existing code with a mode that never deletes or rewrites. This is
  risky: one wrong setting and a build overwrites hand-written code.
- C. **Marks in existing code.** Comments such as `// kavana:unit webpart:Topbar` that verify reads outside the output
  folder. This is precise, but it edits product code, and the code's owners may not want marks in it.

We recommend **A, with C as an option**:

- `kavana adopt import CODE-MAP.md` (or a JSON file in the same columns) checks the table and stores it in
  `.kavana/adopted.json`. Each entry holds the address, the places `{file, from, to, anchor}`, a confidence, and a
  fingerprint of each range. The `anchor` is a line that must still be found inside the range (our Evidence column).
- `kavana adopt verify` re-reads the code and reports drift: a file that is gone, a range past the end of its file, an
  anchor that moved or vanished, or a fingerprint that changed. It changes nothing and exits non-zero when something
  drifted.
- `kavana explain app/js/ui/topbar.js:202` answers with the address (`webpart:SplitIntoLayersButton`), reading the
  adopted map the way it reads the source today.
- The review request carries the adopted places, so the reviewer can hold each human line against its code. This is the
  "code is the truth" mode we used by hand. A mismatch becomes a finding that points at both the source and the code.
  Round 1 showed the need: two of its three blockers asked for facts the code holds.
- A broken `adopted.json` is a warning of `check`, never a stop. It is not the build record, so the strict shape rule
  of `kavana-map.json` need not apply to it.
- A flag on a description, such as `@fromCode`, would tell the review and the agents that its human line was written
  from code, so that rewriting it from code is allowed and is not taken as the user's words.

## Acceptance tests

The fixture is this repository at the commit that carries this job: 49 units, 25 `when` and `on` clauses, and 51 code
files, 13 of them described by no unit (the updated `CODE-MAP.md`, whose checks passed).

1. `adopt import kavana/CODE-MAP.md` stores 49 unit entries and 25 clause entries. `kavana units` shows each one with its
   code places.
2. `adopt verify` on the unchanged fixture reports nothing and exits 0.
3. **Drift.** In a copy, change `const SNAP_DEG = 15;` in `app/js/stage/gizmo.js` to 20. `adopt verify` names
   `webpart:ToolGizmo` and its range, and exits non-zero.
4. **A hand edit that must be reported.**
   - In a copy, add 2000 to the end line of one place in `adopted.json`. `check` still runs and warns, and
     `adopt verify` reports that the range is past the end of the file.
   - In another copy, hand-edit `kavana/app/kavana-map.json` into an invalid shape. Today that stops every command
     (10701-10709). The test fixes whichever behaviour the team chooses, and at least the message names the file and
     the fault.
5. **Safety.** Hash every file in `app/` and `server.js` before and after `adopt import`, `adopt verify` and `explain`. The
   hashes are the same.
6. **Windows.** All of the above from a folder whose path has spaces (`<repo>`), with CRLF
   `.kav` files and backslashes in the arguments.
7. `explain app/js/main.js:821` gives `webpart:GlobalKeys/when:stage.setTool`.

## Windows notes

- **Our own check failed** because `import()` received a plain Windows path under Node. That was
  `build/checks/K1-key.mjs` line 143, fixed in commit 0fa501d by passing `pathToFileURL(...).href`. Any code of the tool
  that imports a file by path needs the same conversion on Windows.
- **Paths with spaces.** The repository lives in `<repo>`. Every command quotes it. Git Bash
  turns `/c/...` into a Windows path in arguments to `node`, but not inside scripts.
- **Line ends.**
  - The `.kav` files are CRLF in the working tree, and git keeps them as LF in the index (`core.autocrlf=true`;
    `git ls-files --eol` shows `i/lf w/crlf`).
  - Our writing tool once saved a file with LF, and we turned it back to CRLF.
  - `review apply` keeps the line ends of the file. It builds the three lines with `'\n'` (5399), but it writes them
    through `writeSource` (11222). That ends the written lines as most lines of the file end (`lineEndOf`
    1286-1292; `planWrites` 10762-10767). After round 1's apply and the edits that followed it, every `.kav` file had
    as many CR bytes as lines, which agrees. Round 2's apply was not measured.
- **How to test line ends: use `git ls-files --eol`, or count CR bytes.** On this machine the line-end tests made with
  awk and with grep gave wrong answers: the awk test misjudged the files, and two grep counts of CR gave 0. The two
  methods that gave right answers were `git ls-files --eol`, and a count of CR bytes (for example
  `tr -cd '\r' < file | wc -c`) compared with the number of lines. A likely cause, not verified: on Windows, GNU grep
  drops the CR of a text file unless it is given `-U`, and gawk reads in text mode unless `BINMODE` is set.
- **Byte order mark.** PowerShell 5.1 `Set-Content -Encoding utf8` writes one. We wrote with .NET
  `UTF8Encoding($false)` to avoid it. The tool's code accepts one: a file that starts with the mark is read without it
  (`readText` 10386-10402) and written back with it (10735). This was read in the code, not tried on a file.

## Open items

Each of these is **open**.

- **f4**, a question and not a blocker, at `webpart:ExportMenu/webpart:1`. SamplesDialog opens
  `lighthouse-layers.nb3.json`, a saved project, but its human line does not name `{SavedProject}`. The reviewer
  proposes: "pressing a card closes the dialog and opens that sample, a picture, a layered SVG or a {SavedProject} file,
  as the picture on the stage". That sentence is true to the code as it is.
  - Ariel answered on 22 Dec (answer 1 below): the samples should be a few pictures made by Nano Banana 3. The main
    session saves that with `review reply f4` (**pending**).
  - The finding stays open until the next review. The later round that changes the samples rewrites SamplesDialog,
    and only SamplesDialog then needs the approval again.
- **The four intent lines the review did not rewrite**: OpenButton, BusyChip, SessionKeeper and DropVeil. The Opus
  approval checked each against its new human line. None contradicts it, but each says less:
  - OpenButton's intent does not name `{SavedProject}` or "from this computer".
  - BusyChip's examples are Opening…, Generating the picture… and Cutting out…. It never named `Recording…`.
  - SessionKeeper's intent does not name `{SavedProject}` or "sends none of it anywhere".
  - DropVeil's intent does not name the version or the refusal's words.

  The human line binds the build, so nothing is wrong today. A later review may enrich them.
- **`kavana/README.md`** still says "35 webparts" (line 3), and the source now has 34, and that `server.js` "is not
  described yet" (line 4), where it is now outside the current version. Only a wrong link allowed a change to that file
  in the README job, and its one link is right, so it was not changed.
- The differences between the source and the code are under Known gaps, next.

## Known gaps between the source and the code

These are real differences between the description and the code. Each is **open**, and each has its place. The next
Kavana round fixes them, together with the product changes Ariel asked for (under Ariel's answers). Every place was
read against the code.

- **a. The server mode is still in the code.** The source describes the browser version only, but the page still holds
  its server mode:
  - the server branch of `app/js/nb3/api.js`: the call to the studio server (17-52) and the server's answer about
    itself (107-116);
  - `app/js/main.js` 313, where a key in the server's `.env` also enables the buttons;
  - the key dialog's server lines, `app/js/ui/dialog-key.js` 7 and 9;
  - the server foot of the call log, `app/js/ui/dialogs.js` 181;
  - `app/js/ui/topbar.js` 170, which enables the Video item when the server has ffmpeg.
- **b. The video dialog is still built.** The source has dropped it, but the code still builds it:
  - `app/js/ui/dialogs.js` 11 and 221;
  - `app/js/main.js` 425-427 (`showVideo`) and 642-668 (`exportVideo`);
  - `app/js/ui/dialog-video.js` and `app/js/video.js`.

  In the browser version it never opens, because the Video item is always asleep. `app/dev/ui-test.js` can open it,
  but it is a test harness outside the scope. Ariel's answer 5 removes the item and the code that only it uses.
- **c. `prices` has another form.** The source declares a list of `CallPrice` (`kavana/src/studio-sample.kav`). The code
  holds one keyed object, `PRICE` (`app/js/nb3/pipeline.js` 15). The values match: 0.05, 0.07, 0.135 and 0.002.
- **d. The Rebuild button and faded layers.** RebuildButton's human line says "hidden or moved off its first place". The
  code also counts a faded layer, because `isIdentity` compares opacity too (`app/js/ui/topbar.js` 185;
  `app/js/model.js` 5, 65-71). This gap is older than round 2.
- **e. The IDE page.** `kavana/kavana-ide-nb3.html` still shows VideoDialog and the source as it was before this job. It
  was not touched.
- **f. The type of a layer's source.**
  - The source declares `SavedLayer.src` as `image?` (`kavana/src/studio-sample.kav` 61).
  - The code saves the layer's source object as it is (`app/js/model.js` 92). That object is
    `{ type: 'bitmap', dataURL }` (`app/js/io/import.js` 393; `app/js/nb3/pipeline.js` 426, 482, 498) or
    `{ type: 'svg', markup, shared, viewBox }` (`app/js/io/import.js` 331).
  - Opening a project refuses a layer without a readable source (`app/js/io/import.js` 507-512), so the field is
    required.

  The approval missed this gap, and it stands with the gap listed (log, step 7). This gap was made in round 2, so the
  next round fixes it first.

## Round 3 (V0.1): planned, 22 Dec 2026

The release is V0.1: Ariel's version decision of 22 Dec 2026, "we are still on v0.1", replaces the V0.2 label that the
round's messages used.

The plan is `REVERSE-MAP-LOG.md`, Step 8. Ariel asked the main session to decide alone, and it sent its final decisions
(V0.1, items 1 to 13) and two sample messages. The plan follows them. The main session started J0 and J1 once the
readings were decided; their results are not in this note yet, and J2 to J13 are **pending**.

- **Product changes, Kavana first:**
  - Ctrl + drag slides the picture;
  - Centre and Reset go back to the start taken when the picture was opened in this visit (Centre the view only; Reset
    the view and the layers);
  - the Video item goes;
  - the page becomes browser-only: no server branch, and `server.js` is unchanged;
  - the only samples are one or more Nano Banana 3 pictures, as J1b and J2 decide, and the first load is the lighthouse
    picture;
  - a six-step `app/tutorial.html`.
- **Known gaps closed in the source:**
  - c, the prices as a keyed object (`CallPrices`);
  - d, faded layers as an agent line of RebuildButton;
  - f, `SavedLayer.src` as the shape `LayerSource`;
  - f4, Ariel's samples answer in SamplesDialog's human line.

  Gaps a and b close because the code they describe is removed (server mode, the video dialog). Gap e is narrowed: the
  unreviewed IDE page only loses its NB3 video text.
- **Expected numbers after the round:** 52 units (plus `LayerSource`, `TutorialSteps` and `page Tutorial`) and 29
  clauses (plus `on centre`, `on reset` and two `when` clauses in InspectorPanel).
- **Largest risk:** about 30 existing checks use the 13-layer paper theatre, which leaves the site, as their fixture.
  The plan keeps it as a test fixture outside the site (M-fixture, Step 8.7 C2), so that no check is deleted or
  loosened.
- **Readings:** Step 8.11, ten points, all accepted by the main session on 22 Dec 2026. Among them: split layers get
  their start when they land, a locked layer is put back too (its lock stays), and M-fixture.
- **For the Kavana team:** this round is the first one that changes the product through Kavana. Steps 3 and 4 of
  `CLAUDE.md` are still done by agents by hand, because `@html @static @css` has no technology guide, so `kavana next`
  stops.

## Pending

- Round 3 (V0.1), jobs J0 to J13 of `REVERSE-MAP-LOG.md` Step 8.9. Step 8.11 is decided; J0 and J1 were started.
- `review reply f4` with Ariel's answer 1 (Haiku job a3cf78b522fb70a26).
- Ariel's decision on the 127 output files (answer 11).
- The commit, which carries the log, this note and the root README. Nothing has been committed or pushed, and nothing
  is pushed until Ariel approves the commit (answer 9).

## Ariel's answers to the main session's eleven questions (22 Dec 2026)

The main session asked Ariel eleven questions in its chat, and he answered them. His words are quoted as he wrote them.
A reading marked as the main session's is its reading, not his words.

1. **Samples.** "project should have few nb3 generated images as examples for user to start play with. thats it.
   anything the user does is his, and is currently saved in local storage."
   - The main session saves this as the answer to f4 with `review reply` (Haiku job a3cf78b522fb70a26, **pending**). It
     reaches the reviewer with the next review request.
   - It asks for other samples than the six of today (a picture, SVGs and one saved project): a product change (below).
   - His "local storage" is this browser's storage. The code keeps the work in IndexedDB (`app/js/io/persist.js`), and
     the key and the call log in localStorage (`app/js/nb3/key.js` line 2; `app/js/nb3/direct.js` 16-17). "In this
     browser" is true of all three. A human line that put the work in "local storage" would not be.
2. **Reset.** "put back". The main session's reading: Reset also puts back the layers that the user moved by hand, as
   well as the view. A product change.
3. **Centre.** "back to start". The main session's reading: Centre puts the picture, its zoom and its angle back to the
   start, and the layers stay as they are. A product change.
4. **The call list.** "keep local storage". The call log stays, kept in this browser. The code and the source do that
   now, so nothing changes.
5. **The Video item.** "remove". The item goes, with the code that only it uses. A product change.
6. **"local host".** "i meant browser's local storage". The source already keeps everything in this browser: the work
   (SessionKeeper: "inside this browser, on this computer, and sends none of it anywhere"), the key ("saved in this
   browser") and the call log ("kept in this browser"). Files are opened from this computer and downloaded to it, as
   the code does. So no change of the source follows.
7. **The README.** Rewritten on 22 Dec as he asked.
   - It gives the purpose: the studio teaches what Nano Banana 3 can do, and it promotes Kavana.
   - Its sections come in order: Tutorial, the Kavana IDE not reviewed, the Kavana IDE reviewed, Docs, and Roadmap.
   - The roadmap is in his words.

   There is no tutorial page and no reviewed IDE page yet, so the README says so, links neither, and gives first
   steps in their place. It keeps the GitHub Pages button and holds no local path and no personal detail.
8. **The IDE link.** The Kavana promo line of the README points to https://github.com/bresleveloper/Kavana.
9. **GitHub steps.** "yes, but dont push anything yet until i approve this commit". Nothing is pushed until he approves
   the commit.
10. **Archive.** "yes, make a folder for it, so we have some archive". The folder is `NB3-archive-2026-12-22`, next to
    the repository's folder and outside the repository.
11. **The 127 output files.** He asked "what changes and why?". The main session explained it to him. The question is
    **open**, and his decision is **pending**.

**Product changes, for a later Kavana round.** Ctrl-drag pan, Reset (answer 2), Centre (answer 3), removing the Video
item (answer 5) and the new samples (answer 1) change the product. Each goes through the Kavana steps of `CLAUDE.md`:
the source first, then check, map and units, the review, the Opus approval, and only then the code. None of them is part
of this commit. The known gaps a to f are fixed in the same round.

What became of the six decisions that this job had opened (A to F in the earlier version of this note):

- A, the call log: settled by answer 4. It stays.
- B, the Video item: settled by answer 5. It goes, in the later round.
- C, "local host": settled by answer 6.
- D, the server-mode code in the page: **open** (Known gaps, a). Answer 5 removes only its video part. The rest stays,
  undescribed, unless Ariel says otherwise.
- E, f4: answered by answer 1, as above.
- F, the IDE page `kavana/kavana-ide-nb3.html`: **open** (Known gaps, e). It still shows the source as it was before
  this job. No IDE page of the reviewed source exists yet, in this folder or on the `kavana` and `gh-pages` branches.

## Still open in `docs/questions.md`

`docs/questions.md` (14 and 15 Dec 2026) is left as it is. This subagent thinks its eleven questions are still open:
- the file marks none of them answered;
- the repository's `HANDOFF.md` (lines 11-19) still gives items 2, 8, 9, 10 and 11 as waiting or as their defaults;
- Ariel's answers above do not name them.

One link cannot be judged from here: whether answer 10, the archive, is about question 3, `_v1\`. The main session knows
what it asked.

1. **Layered SVG straight from Nano Banana 3.** It needs `GEMINI_API_KEY`, and it is a route of the studio server
   (`/api/svg-layers`, `server.js` 684 and 958), which is not part of the current version. *Default:* split with
   OpenRouter calls.
2. **The paid proof of the rewritten Rebuild words.** One real call, about $0.05 and two at most (`docs/PLAN.md` step 7).
   *Default:* nobody runs it until he says so.
3. **The first studio, in `_v1\`.** Should it be deleted? *Default:* it stays.
4. **The size of Nano Banana 3 calls.** *Default:* 1K, about $0.05 a call. The source declares the prices: 0.05, 0.07
   and 0.135.
5. **The language of the studio.** *Default:* an English interface, with layer names and prompts allowed in Hebrew.
6. **What "stretch all the way" means.** *Default:* up to 60% the sheets fan apart in depth, and from 60 to 100% each
   slides to its own place on a wall.
7. **The lens.** *Default:* a long lens, 16°, with a slider.
8. **Stop during a split.** Should the parts already made and paid for be kept? *Default:* not kept.
9. **OpenRouter from a web page (CORS).** Not tested (`app/js/nb3/direct.js` line 4). *Default:* if the key check
   cannot reach openrouter.ai, run `node server.js`.
   - Since his answer to f1, this matters more. The browser version is now the whole current version, and its only
     fallback, the server, is outside it.
   - The free Check the key, run in the web copy, would give a first answer. It calls openrouter.ai from the page,
     though not the address that makes pictures.
10. **Four design calls** (`build/reports/QA-B2.md`). *Default:* as is.
11. **The key, for the planned login.** *Default:* testing only, with the key in this browser's localStorage.

## Open questions for the Kavana team

1. Will Kavana support code that already exists (adopt mode), or only code that it builds?
2. Should verify read marks in code outside the output folder, or only an adopted map?
3. Answered by the tool's own code since this note was first written: `review apply` keeps the line ends of a CRLF
   file, and a byte order mark is read and kept (Windows notes). It stays here so that the numbers of the other
   questions do not move.
4. How should a static page with a small local server be described? Is a `service` allowed under `@static`, and which
   technology line covers it? For this project Ariel chose the browser version only, so the server is out of the
   current version. The question stands for projects that keep both.
5. Should the language mark a human line as written from code (`@fromCode` or similar), so that its rewrite is allowed and
   recorded?
6. Is a technology guide for plain HTML, CSS and JavaScript planned? With one, this project could be built into
   `kavana/app/` and compared with the hand-written `app/`, and the tool's own mapping would then exist.
7. Should `kavana check` say that a review is due when human lines were edited since the last review? Today it reports
   0 waiting.
