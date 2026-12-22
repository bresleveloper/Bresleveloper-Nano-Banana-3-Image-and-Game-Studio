# Reverse map log: the Kavana source made to describe the studio code

The log of one job, written so that the Kavana team can repeat it. Its owner is the Opus 5.5 subagent that did steps 1, 2,
5 (the writing) and 6. Entries for the steps that other agents run (3, 4, and the checks of 5) are written here when
their results come back. Until then they say "not run".

Repository: `<repo>`, branch main, commit 6c64ca5. Windows 11, Git Bash and PowerShell 5.1.
Kavana plugin used for every citation: `<kavana-plugin>` (`tool/kavana.mjs`,
`skills/kavana/reference/*.md`). Its line numbers match `<kavana-work>`.

## Step 0. The task, the rules and the permissions

Time: 2026-12-22, morning (no clock was read before 09:06). Model: Opus 5.5 (subagent of the main session).

- Goal, from Ariel through the main session: the studio code (`app/`, `server.js`) is the source of truth. The Kavana
  source `kavana/src/*.kav` must describe it, and every unit must be mapped to its code in `kavana/CODE-MAP.md`.
- Ariel's permissions, quoted from the main session's messages:
  - "The human lines are not his words. An AI wrote the .kav files from the source code. So the human lines may be
    rewritten to match the code. Keep the three-line format and each description's shape."
  - "The Kavana review may write intent lines into the .kav files."
  - Overwrite anything inside `kavana/`, including the settings in `kavana/kavana.json`. Change a setting only when the
    plan needs it, and log the old and new values and why.
  - The studio code may change too, but it stays the truth. Change it only when the plan needs it, and then only
    through the Kavana steps of `CLAUDE.md`.
- Rules that shaped the job (`CLAUDE.md` of the repository):
  - "A worker never starts other agents." So this subagent did not start the reviewer agent or a Haiku agent.
  - "A Haiku agent executes every job and runs its checks." So no Kavana command and no check was run here.
  - "A check that could not run is 'not run', never 'passed'."
  - No paid call, no `.env` file, no commit, no process left running, never `kavana next`.
- Why this matters to Kavana: the language says that an agent never changes a human line on its own
  (`reference/language.md` line 144). Here the human lines were never human: an AI wrote them from the code. The user
  allowed them to be rewritten from the code. Kavana has no way to record that a human line came from code.

## Step 1. Audit: every unit held against the code

Time: 2026-12-22, before 09:06. Model: Opus 5.5. Tools: Read, Grep and Glob only (read-only), plus one PowerShell
`Get-ChildItem` listing of the root and `app/` file sizes early on (its exact text was not kept; it changed nothing).

Method:
1. Listed the units with the same regular expression that check 1 of step 5 uses:
   `^\s*(website|page|webpart|interface|data)\s+[A-Za-z_]|^var\s` over `kavana/src/*.kav`. Result: 40 units in 8 files.
2. For every unit, read the human line sentence by sentence and found each claim in the code: the module that mounts
   the webpart (from `app/js/ui/shell.js` `mountShell`, lines 27-74), its strings, its numbers, and its CSS.
3. A claim was "matching" when the code says it, "wrong" when the code does something else, and "missing" when the
   code does something important that the line does not say.

Result: 40 units. 19 match the code. 21 match only in part. None describes something that is not in the code.
13 of the 51 scope files hold code that no unit describes (listed in `CODE-MAP.md`, the largest is `server.js`).

The 19 that match: `site`, `page:Studio`, `interface:I_StageCommands`, Toasts, GlobalKeys, Topbar, OpenButton,
UndoRedoPair, KeyButton, SpendButton, CallLogPanel, HelpButton, SheetNameTags, ToolRail, InspectorPanel, KeyDialog,
SamplesDialog, VideoDialog, ShortcutsDialog.

The 21 that match only in part, and what differed (code places are `file:line` at commit 6c64ca5):
- StageSurface: it fills the area left of the side panel, not the whole studio (`app/css/app.css` 217-221); the rail and
  dock are hidden while no picture is open (app.css 236); the ring is a 1 px dark line around the edge (app.css 223).
- BusyChip: the job name Opening the demo… was missing (`app/js/main.js` 404).
- EmptyState: the intro is not part of the empty state. It runs in `boot` for the demo when no session came back
  (main.js 1014-1017, `playIntro` 911-929). "To three quarters" read as a stretch of 75 percent: the stretch is
  `openStretch`, a fan about 1.7 pictures deep (main.js 95-103; 0.27 for the demo's 13 layers), and the view goes to the
  three-quarter preset. The key button hides once any usable key is at hand, the sample button sleeps while busy
  (`app/js/ui/overlays.js` 32-37).
- SessionKeeper: an unreadable session is skipped without a word and the demo opens (`app/js/io/persist.js` 72-82).
  The newer-studio refusal belongs to opened project files (`app/js/io/import.js` 501), so it moved to DropVeil.
  The intro moved here from EmptyState. "Worth keeping" is two or more layers, or a layer moved or hidden (main.js 171-173).
- DropVeil: several pictures do not become one picture side by side. They become the layers of one picture the size of
  the largest, in file-name order, with an opaque one that fills the frame as the locked background (import.js 398-419).
  Files join as layers only when dropped on the Layers panel; elsewhere they replace the picture, and the old one waits for
  Bring back (overlays.js 79, 92, 128-132; main.js 187-204). An SVG is split by its top shapes and groups, and neighbours
  are joined to stay at 64 layers or fewer (import.js 218-221, 297).
- BrandMark: the mark has three squares, not two (`app/js/ui/icons.js` 51-56; app.css 194-195).
- PictureNameBox: the Bring back button stands beside the name, not in its place, and its tip names the kept picture
  (`app/js/ui/topbar.js` 27-31, 65, 208-214). Enter and leaving the field keep the name, Esc keeps the old one (110-120).
- GenerateButton: the line did not say when the button sleeps (topbar.js 195, 199).
- SplitIntoLayersButton, RebuildButton: they are primary only while a key is at hand; they sleep while busy, with no
  picture, or with no key, then with the no-key tip (topbar.js 196-203).
- ExportMenu: the menu sleeps with no picture (topbar.js 198). The video item has two tips: no studio server, or no
  ffmpeg (topbar.js 8-9, 170).
- StageView: a drag turns the deck wherever it starts, not only on empty space; with the Move tool a drag that starts on a
  sheet moves the layer, and Shift keeps that move on one axis (`app/js/stage/stage.js` 838-852, 920-936). Ctrl makes the
  wheel faster (967-987). A click on empty space drops the choice (953-955). The spin is 20 degrees a second, not a fifth
  of a turn (`app/js/stage/rig.js` 9). A new picture lands straight on and flat, then opens up to the three-quarter view
  when two or more layers show (main.js 176-178, 244-248; stage.js 139-144).
- ToolGizmo: the gizmo has no Shift lock (that is the stage's Move drag, stage.js 929-932). The handles never stand on a
  locked or hidden layer (`app/js/stage/gizmo.js` 241). A scale keeps 1 to 1000 percent (gizmo.js 10-11, 306).
- ViewDock: Flat and All the way glide (`app/js/ui/dock.js` 53-54); the slider has a mark at 60 percent (dock.js 33-38).
  The Sheets switch shows or hides the glass outlines, not the pictures, and the chosen sheet keeps its outline
  (`app/js/stage/sheets.js` 501).
- ViewPanel: the side panel is 304, 320 or 264 pixels wide by window width (app.css 217-219); the angle fields stand
  beside the cube, not under it; with no picture the block is dimmed and inert (`app/js/ui/viewpanel.js` 44-46, 85, 100-106).
- LayersPanel: a layer name has no 60-character limit; only the picture name has one (main.js 705; `app/js/ui/layers.js`
  165). Reset position keeps the opacity (layers.js 182). Save as PNG stays awake on a locked layer; Reset position and
  Delete sleep (layers.js 194-197).
- GenerateDialog: the browser's key goes first, the studio server's own key otherwise (`app/js/ui/dialog-key.js` 9).
- SplitDialog: Find the parts for me asks for at most eight parts, not ten: the page sends no number
  (`app/js/nb3/pipeline.js` 345) and both `server.js` (631-632) and `app/js/nb3/direct.js` (189) default to 8, from 3 to 10.
- RebuildDialog: the preview is made once when the dialog opens (`app/js/ui/dialog-rebuild.js` 136-141). The list shows
  each changed layer with what was done to it (dialog-rebuild.js 47-49; pipeline.js 152-170, 192-198). The four groups of
  the old line (placed by hand, added, taken out, made see-through) are what is sent to the model (pipeline.js 212-225).
- `data:StudioSample` and `var:samples`: the code calls the field `note`, not `about`, has an `id`, and two notes differ
  (`app/js/io/samples.js` 3-11).

Read but not traced line by line: the inspector's Centre button, every kind of change that undo records, the exact drawing
of the axis ends in the orientation cube, the key shape check, and the video frame planning. Their lines were kept.

Files changed in step 1: none.

## Step 2. Rewrites

Time: 2026-12-22, before 09:06. Model: Opus 5.5. The plan named a Sonnet worker for this step. It was done by the same
Opus subagent that did the audit, because the main session handed both steps to it.

Rules kept: one human line per description, short form `webpart("...")` (the review makes the three lines), no double
quotes, no `{ }` (they name values), no new backslash, every description still on its own one line. In the rewrites,
"sleeps" means the control is disabled, as the existing lines already used it.

Every changed line, old and new. The line numbers are from before the review: `kavana review apply` will move them.

1. `shell.kav:2` StageSurface.
   - Old: `the rounded light table that fills the studio under the top bar: a soft radial glow, or a dark darkroom, as the Stage switch in the dock options chooses; the rail floats on its left middle and the dock on its bottom centre, and its corner is ringed like a physical surface`
   - New: `the rounded light table that fills the studio under the top bar, left of the side panel: a soft radial glow, or a dark darkroom, as the Stage switch in the dock options chooses; the rail floats on its left middle and the dock on its bottom centre, both hidden while no picture is open, and its edge is ringed by a thin dark line like a physical surface`
2. `shell.kav:6` BusyChip. Only this part changed:
   - Old: `with names like Opening…, Opening the sample…, Adding layers…,`
   - New: `with names like Opening…, Opening the sample…, Opening the demo…, Adding layers…,`
3. `shell.kav:14` EmptyState.
   - Old: `the welcome over the empty stage: the studio's big mark, the title Drop a picture or a layered SVG, the line PNG, JPG, WebP, SVG or a saved project., and the buttons Open a file, Load the demo, Open a sample and Generate a picture, with Add your OpenRouter key hidden once a key is saved; while no usable key is saved the Generate a picture button is honest with the tip Add your OpenRouter key first: the Key button in the top bar.; the first visit ends with the demo's flat stack fanning itself apart to three quarters`
   - New: `the welcome over the empty stage while no picture is open: the studio's big mark, the title Drop a picture or a layered SVG, the line PNG, JPG, WebP, SVG or a saved project., and the buttons Open a file, Load the demo, Open a sample and Generate a picture, with Add your OpenRouter key hidden once a usable key is at hand; while no usable key is at hand the Generate a picture button sleeps with the tip Add your OpenRouter key first: the Key button in the top bar., and while a job runs Generate a picture and Open a sample sleep`
4. `shell.kav:18` SessionKeeper. Only the part after "its view with it," changed:
   - Old: `and when nothing is saved opens the Paper theatre demo; a replaced picture worth keeping waits in its own slot for the Bring back button, and a saved project from a newer studio is refused with the words that say so`
   - New: `and when nothing is saved, or the saved session cannot be read, opens the Paper theatre demo, whose flat stack then opens up by itself: the view glides to three-quarter while the sheets fan apart in depth, a fan about 1.7 pictures deep whatever the layer count, at once when the system asks for reduced motion; a replaced picture worth keeping, one with two or more layers or a layer moved or hidden, waits in its own slot for the Bring back button`
5. `shell.kav:22` DropVeil.
   - Old: `the whole window receives dropped files: dragging raises the veil Drop to open over the stage, letting go opens them — a saved project wins over everything else, one layered SVG becomes many layers by its top groups with their names, capped at 64 layers, one picture becomes a picture, several pictures become one picture beside each other, and nothing beyond 4096 pixels on the long side arrives bigger — and with a picture already open the dropped pictures join as new layers instead; while a dialog is open, drops are refused`
   - New: `the whole window receives dropped files: dragging raises the veil Drop to open over the stage, and letting go opens them as the new picture — a saved project wins over everything else, and one saved by a newer studio is refused with the words that say so, one layered SVG becomes many layers by its top shapes and groups with their names, neighbours joined so that there are at most 64 layers, one picture becomes a one-layer picture, several pictures become the layers of one picture the size of the largest, in file-name order, the first opaque one that fills the frame becoming the locked background, and nothing beyond 4096 pixels on the long side arrives bigger — while the picture it replaces, if worth keeping, waits for Bring back; with a picture open, files dragged over the Layers panel light the panel instead of the veil, and dropped there the pictures and SVGs join the picture as new layers; while a dialog is open, drops are refused`
6. `topbar.kav:19` BrandMark.
   - Old: `the studio's mark: two small squares with a yellow front one, beside the name NB3 Studio`
   - New: `the studio's mark: three small rounded squares stacked like sheets, the front one yellow and the two behind it outlined, beside the name NB3 Studio`
7. `topbar.kav:23` PictureNameBox.
   - Old: `the picture's name as a button in the top bar: pressing it opens the name for editing, at most 60 characters, and the Bring back the last picture button shows in its place while a replaced picture worth keeping waits, handing the kept picture back to the stage and keeping the current one for the next press`
   - New: `the picture's name as a button in the top bar: pressing it opens the name for editing, Enter or leaving the field keeps the new name, at most 60 characters, and Esc keeps the old one; beside it a small Bring back button shows while a replaced picture worth keeping waits, its tip naming that picture, handing the kept picture back to the stage and keeping the current one for the next press`
8. `topbar.kav:31` GenerateButton.
   - Old: `the Generate button in the top bar; it opens the Generate dialog`
   - New: `the Generate button in the top bar; it opens the Generate dialog; it sleeps while a job runs, and while no usable key is at hand it sleeps with the tip Add your OpenRouter key first: the Key button in the top bar.`
9. `topbar.kav:35` SplitIntoLayersButton.
   - Old: `the Split into layers button in the top bar; it opens the Split dialog, and while the picture has exactly one layer it is the primary button, because splitting is the next thing to do`
   - New: `the Split into layers button in the top bar; it opens the Split dialog; it sleeps while a job runs or no picture is open, and while no usable key is at hand it sleeps with the tip Add your OpenRouter key first: the Key button in the top bar.; while the picture has exactly one layer and a key is at hand it is the primary button, because splitting is the next thing to do`
10. `topbar.kav:39` RebuildButton.
    - Old: `the Rebuild button in the top bar; it opens the Rebuild dialog, and from two layers on, once a layer is hidden or moved off its first place, it becomes the primary button, because rebuilding is the next thing to do`
    - New: `the Rebuild button in the top bar; it opens the Rebuild dialog; it sleeps while a job runs or no picture is open, and while no usable key is at hand it sleeps with the tip Add your OpenRouter key first: the Key button in the top bar.; from two layers on, once a layer is hidden or moved off its first place and a key is at hand, it becomes the primary button, because rebuilding is the next thing to do`
11. `topbar.kav:43` ExportMenu. Two parts changed:
    - Old: `the Export ▾ menu in the top bar: View as PNG with Ctrl+E,`
    - New: `the Export ▾ menu in the top bar, asleep while no picture is open: View as PNG with Ctrl+E,`
    - Old: `and Video of a move… opens the record dialog; while the studio server is not at work the video item sleeps with the tip that video needs the studio on this computer`
    - New: `and Video of a move… opens the record dialog; the video item sleeps while the studio server is not at work, with the tip that video needs the studio running on this computer, and while the server finds no ffmpeg, with the tip that says so`
12. `stage.kav:2` StageView. The part between "from every angle;" and "sheets glide" changed:
    - Old: `the camera orbits by dragging empty space, rolls with Shift, pans with a middle or right drag or with Space held, zooms with the wheel around the pointer, and double-click on empty space frames the view again; a quick flick keeps the turn going with inertia until prefers-reduced-motion makes every move instant; a click picks the sheet under the pointer through its clear pixels, never a locked, hidden or see-through one, and Alt turns any drag into an orbit;`
    - New: `a drag turns the deck, Shift and a drag rolls it, a middle or right drag or a drag with Space held slides the view, the wheel zooms around the pointer, faster with Ctrl, and a double-click on empty space frames the view again; with the Move tool a drag that starts on a sheet moves that layer in its own plane instead, Shift keeping the move to the axis it has moved most along, and Alt turns any drag back into a turn; a quick flick keeps the turn going with inertia, unless the system asks for reduced motion, which makes every move instant; a click picks the sheet under the pointer through its clear pixels, never a locked, hidden or fully faded one, and a click on empty space drops the choice;`
13. `stage.kav:18` StageView, `on setSpinning`.
    - Old: `the deck turns on its own about its vertical axis, about a fifth of a turn each second, or stands still`
    - New: `the deck turns on its own about its vertical axis, 20 degrees each second, one turn in 18 seconds, or stands still`
14. `stage.kav:22` StageView, `on opened`.
    - Old: `the deck is cleared and the finished picture lands flat, each piece of it one or ten or thirteen layers standing in depth, and then the flat stack fans itself apart`
    - New: `the deck is cleared and the new picture lands at once, straight on and flat, with no glide in from the old stretch; when it has two or more visible layers it then opens up: the view glides to three-quarter while the sheets fan apart in depth`
15. `stage.kav:27` ToolGizmo.
    - Old: `the handles that stand on the chosen sheet while the move, rotate or scale tool is awake: red X, green Y and blue Z arrows with plane handles between them for moving, rings for turning, one grey ring for turning any way, and only X and Y handles for scaling; every handle lights yellow under the pointer and guide lines show while it drags, Ctrl snaps a turn to every 15 degrees, Shift locks a move to the flatter axis, and the sheet keeps to 1 percent or more of its size`
    - New: `the handles that stand on the chosen sheet while the move, rotate or scale tool is awake, never on a locked or hidden layer: red X, green Y and blue Z arrows with plane handles between them for moving, rings for turning, grey rings for turning any way, and only X and Y handles for scaling; every handle lights yellow under the pointer and guide lines show while it drags, Ctrl snaps a turn to every 15 degrees, and a scale keeps the sheet between 1 and 1000 percent of its size`
16. `stage.kav:41` ViewDock. Two parts changed:
    - Old: `a Flat button that tightens the stretch to 0, a Stretch slider from 0 to 100 percent in steps of 1 with eleven ticks and its value printed as percent, an All the way button that spreads it to 1,`
    - New: `a Flat button that glides the stretch to 0, a Stretch slider from 0 to 100 percent in steps of 1 with eleven ticks and a quiet mark at 60 percent, where the fan in depth ends and the sheets start to slide out side by side, its value printed as percent, an All the way button that glides it to 1,`
    - Old: `a Sheets switch for the sheet pictures and a Names switch for the name tags;`
    - New: `a Sheets switch for the glass outlines, the chosen sheet keeping its own, and a Names switch for the name tags;`
17. `panels.kav:2` ViewPanel. Two parts changed:
    - Old: `the View panel at the top of the side panel, 304 pixels wide with the panel: the header View with a Straight on button that resets the turn and carries the tip Straight on (1), and under it the orientation cube,`
    - New: `the View panel at the top of the side panel, which is 304 pixels wide, 320 on wide windows and 264 on narrow ones: the header View with a Straight on button that turns the deck back to the front view and carries the tip Straight on (1), and under it the orientation cube,`
    - Old: `; under the cube the three scrub fields X, Y and Z in degrees, red, green and blue, that wrap at 180 and step by 1 and return to 0 when their label is double-clicked`
    - New: `; beside the cube the three scrub fields X, Y and Z in degrees, red, green and blue, that wrap at 180 and step by 1 and return to 0 when their label is double-clicked; while no picture is open the whole block is dimmed and out of reach`
18. `panels.kav:9` LayersPanel. Only this part changed:
    - Old: `the layer's name that a double-click or F2 opens for renaming at most 60 characters, a lock, and a More menu with Rename, Duplicate, Reset position, which puts the layer back to its first place, Save as PNG, and Delete in red, the last two asleep while the layer is locked;`
    - New: `the layer's name that a double-click or F2 opens for renaming, a lock, and a More menu with Rename, Duplicate, Reset position, which puts the layer back to its first place and keeps its opacity, Save as PNG, and Delete in red, Reset position and Delete asleep while the layer is locked;`
19. `dialogs.kav:2` GenerateDialog. Only this part changed:
    - Old: `Generate sends the words through OpenRouter with the key saved in this browser, and Cancel closes;`
    - New: `Generate sends the words through OpenRouter, with the key saved in this browser or else the studio server's own key, and Cancel closes;`
20. `dialogs.kav:8` SplitDialog. Only this part changed:
    - Old: `nearest first, at most ten, with what stays behind named apart`
    - New: `nearest first, at most eight, with what stays behind named apart`
21. `dialogs.kav:12` RebuildDialog. The part from "What it will see" to "and the extra wishes," changed:
    - Old: `What it will see, a live flat preview of the picture as it stands; What changed, the list naming every hand change — placed by hand, added, taken out, made see-through — with the layer it touched, or the line Nothing has moved yet. Rebuild will only redraw the picture., and with it the line telling that Nano Banana 3 gets this picture and must keep every part where it is; Anything else? as a free field for extra wishes, for example make it evening; a Size row of 1K, 2K and 4K; the note that the one call costs about the price of its size and that the result opens as a new picture; Rebuild sends the flat picture and the changes through OpenRouter,`
    - New: `What it will see, a flat preview of the picture as it stands when the dialog opens; What changed, the list of the layers changed by hand, each with what was done to it — moved, rotated, scaled, flipped, faded, tilted in 3D, hidden or added —, or the line Nothing has moved yet. Rebuild will only redraw the picture., and with it the line telling that Nano Banana 3 gets this picture and must keep every part where it is; Anything else? as a free field for extra wishes, for example make it evening, where Enter sends; a Size row of 1K, 2K and 4K; the note that the one call costs about the price of its size and that the result opens as a new picture; Rebuild sends the flat picture through OpenRouter with the names of the layers placed by hand, added, taken out or made see-through, and the extra wishes,`
22. `studio-sample.kav:1-7` `data StudioSample`. The fields now follow the code's record (`app/js/io/samples.js` 3):
    - Old: `name: text`, `thumb: image`, `file: text`, `about: text`
    - New: `id: text`, `name: text`, `note: text`, `file: text`, `thumb: image`
23. `studio-sample.kav:9-16` `var samples` (the `var` line moved from 8 to 9). Each entry gained its `id` from the code,
    `about` became `note`, and the fields follow the new order. Two notes changed to the code's words:
    - Old: `about: "13 layers to turn and pull apart"` (Paper theatre). New: `note: "13 layers"`.
    - Old: `about: "one layer, ready for Split"` (Lighthouse bay, one picture). New: `note: "1 layer, ready for Split"`.
    - The ids: `paper-theatre`, `lighthouse-layers`, `lighthouse-flat`, `night-city`, `under-the-sea`, `desert-caravan`.
    - Kept: the paths count from the repository root (`app/demo/...`, `app/samples/...`). The code counts them from
      `app/` (`./demo/...`). They name the same files, and a repository-root path reads clearly from `kavana/`.

So 21 of the 40 units changed: 21 description lines in 19 webparts, plus the data shape and the values of the samples.
The `when` lines, the interface and every other unit are as they were.

Decisions and why:
- The intro moved from EmptyState to SessionKeeper, because the code plays it on the path that opens the demo when
  no session came back (main.js 1014-1017), and the empty state never shows then.
- The newer-studio refusal moved from SessionKeeper to DropVeil: a session that cannot be read is skipped without
  a word (persist.js 79-81).
- GenerateButton was not wrong, only silent about when it sleeps. It was completed, because Split and Rebuild needed the
  same words and the three buttons share the rule (topbar.js 195-199).
- The data field `about` was renamed `note` and `id` was added, so that the shape is the code's shape.

Failure and fix: the Write tool saved `studio-sample.kav` with LF line ends, while every other `.kav` file here uses CRLF.
It was turned back to CRLF without a byte order mark by this PowerShell command:
`$p = '<repo>\kavana\src\studio-sample.kav'; $t = [System.IO.File]::ReadAllText($p); $t = $t -replace "`r`n", "`n" -replace "`n", "`r`n"; [System.IO.File]::WriteAllText($p, $t, (New-Object System.Text.UTF8Encoding $false)); $b = [System.IO.File]::ReadAllBytes($p); "bytes=$($b.Length) first=$($b[0]) crlf=$(([regex]::Matches($t, "`r`n")).Count)"`
Result line: `bytes=1180 first=100 crlf=16` (16 lines, all CRLF; the first byte is the letter d, so no BOM).

Files changed in step 2: `kavana/src/shell.kav`, `kavana/src/topbar.kav`, `kavana/src/stage.kav`, `kavana/src/panels.kav`,
`kavana/src/dialogs.kav`, `kavana/src/studio-sample.kav`. Not changed: `site.kav`, `contracts.kav`.

## Settings and product code

Time: 2026-12-22 09:08. Model: Opus 5.5.

- `kavana/kavana.json`: no setting changed. The plan did not need one. Values as they stay:
  `"kavana": "0.1"`, `"source": "src"`, `"output": "app"`, `"repository": "everything"`, `"compare": "content"`.
  `output` names `kavana/app`, a folder that is never built. Pointing it at the studio's own `app/` would let a build
  delete hand-written code. It also would not give a mapping, because nothing is built (next section).
- Product code (`app/`, `server.js`): nothing changed. The code is the truth, and the source was brought to it, so the
  plan needed no product change.

## The limit: why there is no kavana-map.json

The tool's own unit-to-code mapping is `<project>/<output>/kavana-map.json`, here `kavana/app/kavana-map.json`
(`tool/kavana.mjs` 9529 `MAP_FILE`, path built at 10702). Only `recordBuild` writes it (11027-11050, the write at 11039).
`kavana record` calls `recordBuild` (11332), and so does `kavana next` (12184). `record` refuses when the gate fails
(11315), when a unit has no code in the output folder (11319-11326), and when verify finds problems (11327-11330).
Verify reads only the output folder (`verifyProject` 10949-10956) and says
`nothing was built yet: there is no code in app/` when it is empty (11301). With no technology guide it reads only the tags
(11307). There is no technology guide for `@html @static @css` (`reference/stages.md` 103), so no build can run, and no
code ever reaches `kavana/app/`. So the tool cannot write the mapping for this project.

A mapping written by hand is unsafe. Every command except init, help and version loads the project (`main` 12340, the
`loadProject` call at 12356). A mapping that is not valid JSON, or is not in the tool's shape, stops every command,
`kavana check` included, with "... is not a mapping as the tool writes it ... Nothing was done." (10672, 10701-10709).
Its entries also carry fingerprints that only the tool computes from code it built (FNV-1a `hash32` 1409-1413;
4385-4387; 8606). That is why the map is a markdown file, `kavana/CODE-MAP.md`, that no Kavana command reads.

The main session's answer "the tool's mapping is app/kavana-map.json, written by kavana record after a build" is right,
with three corrections: the folder is the Kavana project's output (`kavana/app/`), not the studio's `app/`; `kavana next`
writes it too; and `record` refuses units whose code is not in the output folder.

## Step 3. kavana check, map, units

Status: run on 2026-12-22 by an agent that the main session started, not by this subagent. The commands below are the
ones the plan gave. The result is at the end of this step.

From the repository root, in Git Bash:

```bash
cd "<repo>"
K="<kavana-tool>"
node "$K" check --dir kavana
node "$K" map --dir kavana
node "$K" units --dir kavana
```

Pass: `check` reports 0 errors. `map` and `units` print, and their output is kept for this log. If `check` reports
errors, nothing goes further: the errors come back to the writer of step 2.

Result, written by this subagent from the main session's report. The exact command lines and the full output did not
come back to this log.
- `check`: passed with 0 errors, 40 units, 61 waiting for review. The 40 units are the 40 of the audit.
- `map` and `units`: no output came back to this log. They are "not reported" here, not "passed".

## Step 4. The review (CLAUDE.md step 3)

Status: run on 2026-12-22 by the main session and the agents it started, not by this subagent, which may not start the
reviewer. The result is at the end of this step.

1. Haiku: `mkdir -p kavana/.kavana && node "$K" review request --dir kavana > kavana/.kavana/review-request.md`
2. Main session: start the plugin's `kavana:kavana-reviewer` agent (Opus) on `kavana/.kavana/review-request.md`. It
   writes its answer to `kavana/.kavana/review-answer.json`. Ariel allowed the review to write intent lines.
3. Haiku: `node "$K" review apply kavana/.kavana/review-answer.json --dir kavana`
4. Haiku: `node "$K" review status --dir kavana`. Pass: it prints `passed`.

What to expect: this is the project's first review (there is no `kavana/.kavana/review.json`). So every description gets
its intent line and its agent lines, written as three lines. Every unit's line number moves, which is why `CODE-MAP.md`
names files without line numbers. `kavana/.gitignore` keeps `review.json` and ignores the request and the answer files.
If a finding is a blocker, the status is `blocked`, and only Ariel can answer it (`reference/stages.md` 206-212).
Nobody else answers findings, and nobody writes intent lines by hand.

### Result

Time: 2026-12-22, after 09:08. No clock was read for this entry, because the main session asked that nothing be run.
Model: Opus 5.5 (this subagent) wrote this entry from the main session's report and from the three files the review left
in `kavana/.kavana/`, which it read with Read and Grep only. The main session ran the review, through agents it started.
The exact command lines did not come back to this log.

1. `review request` wrote `kavana/.kavana/review-request.md`, 498 lines. The check before it is in step 3.
2. The plugin's `kavana:kavana-reviewer` agent (Opus) finished and wrote `kavana/.kavana/review-answer.json`,
   28305 bytes. Its verdict is `blocked` (`review-answer.json` line 3). Its summary, word for word (`review.json` line 5):
   "Blocked by three gaps: the page relies on a studio server that a @static site cannot have, and the source declares no model ids, no call prices and no saved-project format. All 61 waiting descriptions now have intent lines, so the build can go ahead once these three answers are in the source."
3. `review apply` printed, word for word: `61 description(s) written into the source · 3 finding(s) · verdict: blocked`.
   Exit code 2. Stage 2 stops on the 3 blockers.
   The apply wrote the 61 intent lines into the source before it stopped on the blockers. Ariel allowed this: "The
   Kavana review may write intent lines into the .kav files." (step 0). This subagent wrote no intent line.
   `kavana/.kavana/review.json` now exists, where there was none before the review. It holds the verdict, the summary,
   the effort levels of the units, the three findings, and the fingerprints of what the review saw.
4. Not run, because they wait for Ariel's answers: `review status` after the answers, the check after the apply, and
   `git diff --stat`.

### The three findings, word for word

The main session's message gave these in shorter words. The text below is copied from the tool's record,
`kavana/.kavana/review.json` lines 128-156, and the reviewer's `review-answer.json` has the same sentences (lines 69-71).
A mark is the fingerprint of the clause as the review saw it: f1's mark is the one under `seen`, `site`, `stack`
(`review.json` line 164). Only Ariel answers the findings, with `kavana review reply <id> "<answer>"`
(`reference/stages.md` 206-212).

- f1, at `site/stack`. Kind `missing`, level `blocker`, mark `99efc2dd`.
  - Message: "The site is @static, so it can have no server, function or service. Yet seven descriptions depend on a studio server on this computer that the project never declares: its own OpenRouter key (GenerateDialog, and the same calls in SplitDialog, RebuildDialog and the key check of KeyDialog), the MP4 assembly and the ffmpeg check (VideoDialog, ExportMenu), and its call log (CallLogPanel). Nothing says how the page finds that server or what it asks of it, so each builder would invent it."
  - Question: "Should the project describe the studio server (take out @static and declare its functions, with a service for OpenRouter)? Or should these parts work without a server, calling openrouter.ai with the key saved in this browser and leaving out video and the server's log?"
- f2, at `webpart:GenerateDialog/webpart:1`. Kind `missing`, level `blocker`, mark `54df0fef`.
  - Message: "The source declares no OpenRouter model for Nano Banana 3, no model for Find the parts in SplitDialog, and no price for one call at 1K, 2K and 4K. The cost note here, the dollar lines in SplitDialog and RebuildDialog, and the spend figures would all rest on invented numbers."
  - Question: "What are the two model ids, and what does one call cost at each size? Write them into the source, for example as a var next to {samples}, and name it in braces in these descriptions."
- f3, at `webpart:ExportMenu/webpart:1`. Kind `missing`, level `blocker`, mark `dcc87932`.
  - Message: "A saved project is written here (Project file), opened by OpenButton, DropVeil and SamplesDialog, and refused by DropVeil when a newer studio saved it. One already exists as a sample (lighthouse-layers.nb3.json in {samples}). But its shape is declared nowhere. Each unit is built separately, so each would invent its own format, and the sample would not open."
  - Question: "Can you declare the shape of a saved project as data, for example data SavedProject with its version, the picture's name and size, the view, and for each layer its name, image, position, depth, rotation, scale, opacity, hidden and locked? Then name it in braces in these descriptions."

### What the code holds on each question

Facts from the code at commit 6c64ca5, for Ariel. They are not answers, and nothing was sent with `review reply`.
- f1: the code works both ways. It has the studio server, `server.js`. With no server (a static host) the page talks
  to openrouter.ai itself (`app/js/nb3/api.js` 3, `app/js/nb3/direct.js` 1), and video is off, with the tip
  `Video needs the studio running on your computer (node server.js).` (`app/js/ui/topbar.js` 9).
- f2: the models are `google/gemini-nano-banana-3` and `google/gemini-3.5-flash-lite` (`server.js` 15-16, the same in
  `app/js/nb3/direct.js` 8-9). The prices are `{ '1K': 0.05, '2K': 0.07, '4K': 0.135, detect: 0.002 }`
  (`app/js/nb3/pipeline.js` 15).
- f3: the code writes a saved project with `serializeDoc` (`app/js/model.js` 78-96): `app: 'nb3-studio'`, `version: 2`,
  `name`, `frame` with `w` and `h`, `meta`, and `layers`, each with `id`, `name`, `kind`, `visible`, `locked`, `box`,
  `src` and `t`. Opening refuses a file whose `app` is not `nb3-studio`, one with a version above 2, and one whose frame
  or layers are missing or broken (`app/js/io/import.js` 500-503).

For the Kavana team: in this reverse map, f2 and f3 ask the human for facts that the code already holds, and f1 offers
two choices while the code does both.

## Step 5. CODE-MAP.md and its checks

Time: 2026-12-22, 09:06 to 09:08. Model: Opus 5.5. Written: `kavana/CODE-MAP.md`.

Format: a `Units` table (40 rows: number, Kavana address, `.kav` file, up to four code places, confidence, one line of
evidence quoted from the code), an empty `Units with no code` part, a `Clauses` table (C1 to C25: every `when` and `on`
clause), and `Code no unit describes` (13 files). In the Units table 39 rows are exact and 1 is likely:
`interface:I_StageCommands`, whose asks are played by the store's methods. In the Clauses table 23 are exact and 2 likely:
C1, the opening that the source puts in Topbar and the code runs in `main.js`, and C8, which shares the stage's selection
handler with C7.

Decisions and why:
- The Kav column names the file only, with no line number. `kavana review apply` turns every short description into
  three lines, so the line numbers move with each review, while the unit address stays the same. This was planned as
  `file:line` earlier. The change came before any check ran, and the checks below test it.
- No evidence text holds a `|`, because the checks split rows on it.
- `server.js` and twelve shared helpers are listed as code that no unit describes. `server.js` is not described in
  Kavana yet, and the helpers are support code shared by many units.

Checks: not run here. A Haiku agent runs them after step 4, from the repository root, in Git Bash. Checks 1 to 5 must
print nothing.

```bash
cd "<repo>"
M=kavana/CODE-MAP.md; L='(app/[A-Za-z0-9_./-]+|server\.js):[0-9]+-[0-9]+'
# 1. every unit once, with its address and its file
diff <(grep -nE '^\s*(website|page|webpart|interface|data)\s+[A-Za-z_]|^var\s' kavana/src/*.kav | sed -E 's#^kavana/src/([^:]+):[0-9]+:\s*(\w+)\s+(\w+).*#\1 \2:\3#; s# website:\w+$# site#' | sort) <(awk -F'|' '/^\| [0-9]+ \|/{gsub(/ /,"",$3); gsub(/ /,"",$4); print $4" "$3}' $M | sort)
# 2. every place exists: the file, the range inside it, the quoted text inside the range
grep -oE "$L"'( `[^`]+`)?' $M | sort -u | while read -r x s; do f=${x%%:*}; r=${x#*:}; a=${r%-*}; b=${r#*-}; [ -f "$f" ] && [ $a -ge 1 ] && [ $a -le $b ] && [ $b -le $(awk 'END{print NR}' "$f") ] || echo "BAD $x"; [ -z "$s" ] || sed -n "$a,${b}p" "$f" | grep -qF -- "${s:1:-1}" || echo "NOTFOUND $x $s"; done
# 3. every exact row has its evidence
awk -F'|' '/^\| C?[0-9]+ \|/ && $6~/exact/ && $7!~/:[0-9]+-[0-9]+ `/{print "NOEVIDENCE row"$2}' $M
# 4. every scope file is named in a Code cell or listed as code no unit describes, never both, and nothing else is listed
scope(){ printf '%s\n' app/index.html app/css/*.css app/js/*.js app/js/*/*.js server.js | sort; }
named(){ awk -F'|' '/^\| C?[0-9]+ \|/{print $5}' $M | grep -oE "$L" | cut -d: -f1 | sort -u; }
listed(){ awk -F'|' '/^\| (app\/|server\.js)/{print $2}' $M | tr -d ' ' | sort; }
comm -23 <(scope) <(sort -u <(named) <(listed)); comm -12 <(named) <(listed); comm -13 <(scope) <(listed)
# 5. every when and on clause once, with its file
diff <(awk 'FNR==1{u=""; f=FILENAME; sub(/.*\//,"",f)} /^(website|webpart|interface|data) [A-Za-z_]/{split($0,p,/[ (]/); u=(p[1]=="website"?"site":p[1]":"p[2])} /=>[ \t]*[A-Za-z_]+\.[A-Za-z_]+\(/{t=$0; sub(/.*=>[ \t]*/,"",t); sub(/\(.*/,"",t); print f" "u"/when:"t} /^[ \t]+on [A-Za-z_]+\(/{t=$0; sub(/^[ \t]+on /,"",t); sub(/\(.*/,"",t); print f" "u"/on:"t}' kavana/src/*.kav | sort) <(awk -F'|' '/^\| C[0-9]+ \|/{gsub(/ /,"",$3); gsub(/ /,"",$4); print $4" "$3}' $M | sort)
# 6. the working tree: compare with the list below
git status --short
```

Check 6 expects ` M` for `kavana/README.md` and for the `.kav` files changed in step 2 (after the review, also `site.kav`, but not
`contracts.kav`: see the correction below), plus `?? kavana/.kavana/` after the review, plus `??` for `kavana/CODE-MAP.md`,
`kavana/REVERSE-MAP-LOG.md` and `kavana/HANDOFF-REVERSE-MAP.md`. Nothing in `app/`, `server.js` or anywhere else.

Check 6 as literal lines. This was written after job 8, at the main session's request: the list above is prose, so job
8 could compare it only by reading. From the repository root in Git Bash, this prints nothing when the working tree is
as expected:

```bash
diff <(git status --short) - <<'EOF'
 M README.md
 M kavana/README.md
 M kavana/src/dialogs.kav
 M kavana/src/panels.kav
 M kavana/src/shell.kav
 M kavana/src/site.kav
 M kavana/src/stage.kav
 M kavana/src/studio-sample.kav
 M kavana/src/topbar.kav
?? kavana/.kavana/
?? kavana/CODE-MAP.md
?? kavana/HANDOFF-REVERSE-MAP.md
?? kavana/REVERSE-MAP-LOG.md
EOF
```

- `git status --short` prints the changed tracked files first and then the untracked ones, each part sorted by path,
  so the order above is the order it prints.
- The list is the tree after the README rewrite of 22 Dec and before the commit. Job 8 ran before that rewrite, so
  ` M README.md` was not in its tree. Its other 15 lines are the lines job 8 matched.
- After the commit, the committed files leave the list, and the list is written again.

Note after the review (2026-12-22, written by this subagent; nothing was run):
- These checks have still not run. They wait for Ariel's answers and the review after them, so that they test the
  source as it will stay. (They ran later, in job 8: see its result in step 7.)
- The `.kav` files changed after the checks were written: `review apply` turned 61 short descriptions into three lines.
  The checks read unit lines and `when` and `on` lines, not description lines, and the Kav column names files only. So
  they should still hold, but that stays unproven until they run.
- Correction to the forecast of check 6, made before it ran. It said that after the review every `.kav` file would show
  as changed, `contracts.kav` too. But `contracts.kav` holds no description: its interface carries plain sentences
  (`contracts.kav` 1-19), so a review does not change it. The git status taken after the apply agrees: it shows
  `contracts.kav` unchanged (this subagent was given that status with its session and did not run git). The forecast
  above now says so. This makes the check stricter, not looser: a change to `contracts.kav` would now show as a difference.

Result: in step 7, the job 8 result. Checks 1 to 5 passed, and check 6 was matched by reading.

## Step 6. The handoff

Time: 2026-12-22, after 09:08. Model: Opus 5.5. Written: `kavana/HANDOFF-REVERSE-MAP.md`, from this log.
Also changed: `kavana/README.md` gained one line that points to the three new files.

## Step 7. Ariel's answers, and the plan of round 2

Time: 2026-12-22, after 09:08 (no clock was read). Model: Opus 5.5 (this subagent), planning only. Read with Read, Grep
and Glob: the eight `.kav` files as the apply left them, `tool/kavana.mjs`, `reference/language.md`, `reference/stages.md`,
and the code cited below. Nothing was run. This subagent wrote no `.kav` text: the main session asked that Sonnet write it.

Ariel's answers, word for word, as the main session quoted them:
- f1: "current version should be pure html css js, all client side"
- f2: "current browser version, if user put openrouter key, it users nano banana 3 fixed"
- f3: "all saved data to local host only"

The main session's reading: the source describes the browser version only (no server, no video, no call log), and the
browser calls openrouter.ai with the key saved in that browser. `server.js` is not part of the current version. It stays
in the repository, and `CODE-MAP.md` and the handoff say so. Nano Banana 3 is fixed, and the code's model ids and prices
become declared vars next to `{samples}`, named in braces. Saved data stays on the user's own computer and nothing is
sent anywhere, and the saved shape is declared from `serializeDoc` as `data SavedProject`.

### What the tool allows (read in the plugin)

- `review reply <id> "<answer>"` saves the answer whatever the state of the finding (`kavana.mjs` 11247-11253), and
  `--dir` is taken out of the words before that (`main` 12341-12347). The next `review request` takes every answered
  finding back to the reviewer (`reviewScope` 5686-5695; `stages.md` 206-208). So the order edit, check, reply, request
  works, although the edits change the places of f2 and f3.
- A top-level `var` may hold a single value: `var name: Type = value` (`parseVar` 1121-1128). The types are text, number,
  bool, color, image, url, email, date, money and ms (`SCALARS` 27-38). `T[]?` is a valid type (`parseType` 686-687).
- Braces may name any declaration except a webpart, an interface or the website, so `{SavedProject}` resolves
  (`lookup` 3067-3083, `checkPlaceholders` 3229-3230). `language.md` line 170 lists only values, settings, top-level vars
  and tables, but the tool accepts data shapes. A name in braces that resolves to nothing is the warning K300 (line 303).
- `@static` stays. Ariel chose the browser version, and "`@static` means there is no server" (`language.md` 49). No
  service can be declared under it, so the calls to openrouter.ai are told in the descriptions, as in the reviewer's own
  second option.

### Two places where the code differs from the main session's reading

1. The call log. The browser version has one: with no server, the page keeps its calls in this browser, the last 200
   (`app/js/nb3/direct.js` 16-17, 123-142). The popover's foot then says
   `Calls made from this page are kept in this browser (the last 200).` (`app/js/ui/dialogs.js` 180-181). The reviewer's
   second option left out "the server's log", not this one. The plan keeps CallLogPanel and describes only the browser's
   log. Removing it would be a product change.
2. Video. The browser version still shows Video of a move… in the Export menu, always asleep, with the tip
   `Video needs the studio running on your computer (node server.js).` (`app/js/ui/topbar.js` 9, 170). With no server,
   `ffmpeg` is false (`app/js/nb3/api.js` 61). So the video dialog never opens, and VideoDialog leaves the source, but
   ExportMenu describes the sleeping item and its tip. Removing the item would be a product change.

Both follow the rule of this job: the code is the truth. The plan changes no product code, no setting in
`kavana/kavana.json`, and not `contracts.kav`, `stage.kav` or `panels.kav`.

### The shared names, written before the workers start

New declarations in `studio-sample.kav`, after `var samples`, in this order:

| Name | Kind | Type, or fields and their types | Value | Code |
|---|---|---|---|---|
| `CallPrice` | data | `call: text`, `dollars: money` | | `app/js/nb3/pipeline.js` 15 |
| `imageModel` | var | `text` | `google/gemini-nano-banana-3` | `app/js/nb3/direct.js` 8 (the same in `server.js` 15) |
| `detectModel` | var | `text` | `google/gemini-3.5-flash-lite` | `app/js/nb3/direct.js` 9 (the same in `server.js` 16) |
| `prices` | var | `CallPrice[]` | four entries in this order: call `1K` 0.05, `2K` 0.07, `4K` 0.135, `detect` 0.002 | `app/js/nb3/pipeline.js` 15 |
| `SavedProject` | data | `app: text`, `version: number`, `name: text`, `frame: PictureFrame`, `meta: ProjectMeta`, `layers: SavedLayer[]` | | `app/js/model.js` 78-96 |
| `PictureFrame` | data | `w: number`, `h: number` | | `app/js/model.js` 83 |
| `ProjectMeta` | data | `createdAt: number?`, `source: text?`, `prompt: text?`, `baseIds: text[]?` | | `app/js/model.js` 56, 84; `app/js/main.js` 229-237; `app/js/io/import.js` 336, 416; `app/js/nb3/pipeline.js` 334-335 |
| `SavedLayer` | data | `id: text`, `name: text`, `kind: text`, `visible: bool`, `locked: bool`, `box: LayerBox`, `src: image?`, `t: LayerPlacement` | | `app/js/model.js` 85-94 |
| `LayerBox` | data | `x`, `y`, `w`, `h`, each `number` | | `app/js/model.js` 32 |
| `LayerPlacement` | data | `x`, `y`, `z`, `rx`, `ry`, `rz`, `sx`, `sy`, `opacity`, each `number` | | `app/js/model.js` 5 |

The same saved shape is the project file (`app/js/io/export.js` 138) and the session kept in this browser
(`app/js/io/persist.js` 63, with the view beside it).

### Job 1 (Sonnet): the change list

Owner, for this job only, of `kavana/src/site.kav`, `dialogs.kav`, `topbar.kav`, `shell.kav` and `studio-sample.kav`.
It says each item in its own words. The facts and the code places are fixed here.

1. `site.kav`: take the line `VideoDialog()` out of `page Studio`. The decorators `@html @static @css` stay.
2. `dialogs.kav`: delete the whole `webpart VideoDialog() { ... }` block, with its intent and agent lines. In the browser
   version it never opens (`topbar.js` 170; `api.js` 61).
3. GenerateDialog, human line: the words go from this browser straight to openrouter.ai, to `{imageModel}`, with the key
   saved in this browser. Drop "or else the studio server's own key". The cost note is the price of the chosen size in
   `{prices}` (`direct.js` 1, 7-8; `api.js` 157-161; `pipeline.js` 15, 90-91).
4. SplitDialog, human line: Find the parts for me asks `{detectModel}`. Each cut-out and the background are calls to
   `{imageModel}`, sent from this browser straight to openrouter.ai with the key saved in it. The info line counts the
   calls and their dollars from `{prices}`: one call per part plus one for the background, at the chosen size
   (`direct.js` 8-9, 189; `pipeline.js` 15, 90-91).
5. RebuildDialog, human line: Rebuild sends the flat picture from this browser straight to openrouter.ai, to
   `{imageModel}`, with the key saved in this browser. The price note names `{prices}` (`direct.js` 8; `pipeline.js` 15).
6. KeyDialog, human line: the intro is the browser line
   `For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.`
   (`dialog-key.js` 8). Drop the studio-server part. Check the key is a free call from this browser to openrouter.ai
   (`api.js` 124-132; `dialog-key.js` 10). Before quoting the free line, find in `dialog-key.js` where it shows.
7. OpenButton, human line: the project file it opens is a `{SavedProject}` file from this computer (`import.js` 499-503).
8. to 10. GenerateButton, SplitIntoLayersButton and RebuildButton, human lines: "no usable key is at hand" becomes no
   usable key saved in this browser, and "a key is at hand" becomes a key saved in this browser. With no server there is
   no other key (`main.js` 311-313; `api.js` 61).
11. ExportMenu, human line: Project file with Ctrl+S downloads the whole picture to this computer as a `{SavedProject}`
    file (`export.js` 138). Every export is a download to this computer, and nothing is sent anywhere. Video of a move…
    always sleeps in this version, with the tip
    `Video needs the studio running on your computer (node server.js).` (`topbar.js` 9, 170). Drop "opens the record
    dialog", the studio server and ffmpeg.
12. CallLogPanel, human line: the foot sums all time in dollars and says
    `Calls made from this page are kept in this browser (the last 200).` Drop "or the studio's own log beside it"
    (`dialogs.js` 180-181; `direct.js` 16-17, 123-142).
13. BusyChip, human line: drop Recording… from the job names. Only the video dialog starts that job (`main.js` 651).
14. Toasts, human line: drop "when a video is not installed". Only the video dialog reaches it (`main.js` 22, 642-650).
15. EmptyState, human line: "at hand" becomes saved in this browser, as in items 8 to 10 (`overlays.js` 32-37).
16. SessionKeeper, human line: what it keeps stays in this browser, on this computer, and is sent nowhere. The picture is
    kept as a `{SavedProject}` with its view (`persist.js` 63). The rest stays.
17. DropVeil, human line: the saved project that wins is a `{SavedProject}` file. One saved by a newer studio, with a
    version above 2, is refused with the code's words
    `This project was saved by a newer NB3 Studio. Update the studio to open it.` (`import.js` 501).
18. `studio-sample.kav`: after `var samples`, add the declarations of the table above, in its order, with its values.

Rules of job 1:
- Change only `human:` lines, besides items 1, 2 and 18. Never write or change an `intent:` or `agent:` line: the review
  rewrites them.
- A human line stays on one line, with no double quote and no new backslash. Braces go only around declared names: the
  ones already there, and `{imageModel}`, `{detectModel}`, `{prices}` and `{SavedProject}`.
- In a changed line, every word that the item does not name stays as it is.
- Check every UI text it quotes against the code place named.
- Keep the CRLF line ends and add no byte order mark.
- Run nothing: no kavana and no git command.
- Report: the old and the new text of every changed human line, in full; the declarations as written; the deleted block
  and line as they were; anything it could not verify.

### Jobs 2 to 9

2. Haiku: the line ends, then check, map, units, and the status for the record. Pass: every `.kav` file CRLF, with no
   `efbbbf`; `check` exits 0 with 0 errors and no K300; `units` counts 49. The status is expected to say blocked
   (exit 2), with f2 and f3 marked as edited since the review. If check has errors, nothing goes further, and the errors
   go back to job 1. Corrected after the job:
   - The awk line-end test of the plan (`lf_only`) was wrong on this machine and is dropped. The line ends were tested
     with `git ls-files --eol` and a count of CR bytes with `tr` instead (see the job 2 result).
   - The PowerShell conversion offered with the plan was not run, because no conversion was needed.
   - The plan also expected 15 descriptions waiting. That was wrong (see the job 2 result).
3. Haiku: keep round 1's request and answer, then the three replies with Ariel's words exactly, then the status. Pass:
   each reply prints `answer saved for fN. It goes to the agent with the next review request.`
4. Haiku: `review request` into `kavana/.kavana/review-request.md`, then grep each answer in it. Pass: each is found once
   or more. (`hang`, `kavana.mjs` 1319-1322, breaks no line by width.)
5. Main session: start `kavana:kavana-reviewer` (Opus) on that file. It writes `kavana/.kavana/review-answer.json`.
6. Haiku: `review apply`, `review status` (pass: passed, exit 0), `check` (0 errors, 0 waiting), `map`, `units`,
   `git diff --stat`, `git status --short`. If the status is blocked, stop. The new findings go word for word to the main
   session, for Ariel. Nobody else replies.
6a. This subagent (Opus), once the status says passed: the approval of `CLAUDE.md` step 3. It holds the Kavana change
    against the code, file by file, and either approves it with the checks that prove it or sends it back. No commands.
    (Added at the main session's request after job 1.)
7. This subagent: update `CODE-MAP.md`. (After job 6, the main session gave this job to a Sonnet agent, which owns
   `CODE-MAP.md` for it.)
   - The Units rows lose VideoDialog and gain the 10 new units.
   - The evidence of the changed units follows the code places of job 1.
   - `app/js/ui/dialog-video.js` and `app/js/video.js` join "Code no unit describes".
   - `app/js/nb3/direct.js` and `app/js/model.js` leave that list once a row names them.
   - The header says that the source describes the browser version only, and that `server.js` is kept but is not part
     of the current version.
   - The forecast of check 6 is updated.
8. Haiku: CODE-MAP checks 1 to 6 of step 5, as written. Pass: 1 to 5 print nothing, and 6 matches the forecast.
9. This subagent: the handoff update (the review outcome, Ariel's words, the browser-only scope, `server.js` kept but not
   part of the current version, and the lesson that f2 and f3 asked for facts the code holds), and the last log entries.

Expected numbers: 49 units (40, minus VideoDialog, plus 10); 15 descriptions waiting after job 1 (wrong: see the job 2
result); 0 after job 6.

### Job 1 result

Time: 2026-12-22 (no clock was read). Done by a Sonnet agent (ab8784ca9c58b721b) that the main session started.
Written here by this subagent from the main session's report, and from its own reads of the five files after the job
(Read only). The old texts below come from this subagent's reads of the same files before job 1, made while planning.
The tool has checked nothing yet: job 2 is running.

Files changed: `site.kav`, `dialogs.kav`, `topbar.kav`, `shell.kav`, `studio-sample.kav`. Not changed: `contracts.kav`,
`panels.kav`, `stage.kav`.

1. `site.kav`: the line `VideoDialog()` left `page Studio`, where it stood between `SamplesDialog()` and
   `ShortcutsDialog()`. The file went from 51 lines to 50.
2. `dialogs.kav`: the block `webpart VideoDialog() { ... }` left, with its intent and agent lines and one blank line.
   The file went from 72 lines to 64.

Items 3 to 17 changed only the human line of each description. The changed parts, old then new:

3. `dialogs.kav:3` GenerateDialog.
   - Old: `costs at that size; Generate sends the words through OpenRouter, with the key saved in this browser or else the studio server's own key, and Cancel closes`
   - New: `costs at that size, the price of that size in {prices}; Generate sends the words from this browser straight to openrouter.ai, to {imageModel}, with the key saved in this browser, and Cancel closes`
4. `dialogs.kav:18` SplitDialog. Three parts:
   - Old: `which asks a small text-and-vision model to list`
   - New: `which asks {detectModel}, a small text-and-vision model, to list`
   - Old: `counts the calls and their dollars, and a send button`
   - New: `counts the calls and their dollars from {prices}, one call per part plus one for the background at the chosen size, and a send button`
   - Old: `in its own call to Nano Banana 3 and the background is repainted in one more, three calls running side by side;`
   - New: `in its own call to Nano Banana 3 ({imageModel}) and the background is repainted in one more, three calls running side by side, each call sent from this browser straight to openrouter.ai with the key saved in this browser;`
5. `dialogs.kav:28` RebuildDialog. Two parts:
   - Old: `the price of its size and that`
   - New: `the price of its size in {prices} and that`
   - Old: `Rebuild sends the flat picture through OpenRouter with the names`
   - New: `Rebuild sends the flat picture from this browser straight to openrouter.ai, to {imageModel}, with the key saved in this browser and with the names`
6. `dialogs.kav:43` KeyDialog. Two parts:
   - Old: `— it stays in this browser and, in the studio at work, goes only to the studio server on this computer, while from a shared address such as github.io it goes straight to openrouter.ai and other pages of the same site can read it —`
   - New: `— For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it. —`
   - Old: `the Check the key button whose free call answers`
   - New: `the Check the key button, with the note Free: it asks OpenRouter about the key, it makes no picture. under it, whose free call from this browser to openrouter.ai answers`
7. `topbar.kav:44` OpenButton.
   - Old: `a project file, a layered SVG`
   - New: `a project file (a {SavedProject} file from this computer), a layered SVG`
8. `topbar.kav:52` GenerateButton.
   - Old: `no usable key is at hand`
   - New: `no usable key is saved in this browser`
9. `topbar.kav:60` SplitIntoLayersButton. The change of item 8, and:
   - Old: `and a key is at hand it is the primary button`
   - New: `and a key is saved in this browser it is the primary button`
10. `topbar.kav:68` RebuildButton. The change of item 8, and:
    - Old: `and a key is at hand, it becomes`
    - New: `and a key is saved in this browser, it becomes`
11. `topbar.kav:76` ExportMenu, from "then Project file" to the end:
    - Old: `then Project file with Ctrl+S writes the whole picture as a saved project, and Video of a move… opens the record dialog; the video item sleeps while the studio server is not at work, with the tip that video needs the studio running on this computer, and while the server finds no ffmpeg, with the tip that says so`
    - New: `then Project file with Ctrl+S downloads the whole picture to this computer as a {SavedProject} file, and Video of a move… always sleeps in this version, with the tip Video needs the studio running on your computer (node server.js).; every export is a download to this computer, and nothing is sent anywhere`
12. `topbar.kav:111` CallLogPanel.
    - Old: `says where the records live — in this browser, the last 200, when the page calls straight to openrouter.ai, or the studio's own log beside it`
    - New: `says Calls made from this page are kept in this browser (the last 200).`
13. `shell.kav:11` BusyChip.
    - Old: `Rebuilding the picture…, Recording… and Looking for the parts…`
    - New: `Rebuilding the picture… and Looking for the parts…`
14. `shell.kav:20` Toasts.
    - Old: `when a key is saved or forgotten, when a video is not installed, when nothing is open`
    - New: `when a key is saved or forgotten, when nothing is open`
15. `shell.kav:28` EmptyState. Twice:
    - Old: `a usable key is at hand`
    - New: `a usable key is saved in this browser`
16. `shell.kav:37` SessionKeeper.
    - Old: `inside this browser: every change`
    - New: `inside this browser, on this computer, and sends none of it anywhere: the picture is kept as a {SavedProject} with its view, and every change`
17. `shell.kav:46` DropVeil.
    - Old: `a saved project wins over everything else, and one saved by a newer studio is refused with the words that say so,`
    - New: `a saved project, a {SavedProject} file, wins over everything else, and one saved by a newer studio, with a version above 2, is refused with the words This project was saved by a newer NB3 Studio. Update the studio to open it.,`

18. `studio-sample.kav`, lines 17 to 82: the ten declarations of the table above. This subagent compared them with the
    table: the order, names, types and values match. `src` is `image?` and `baseIds` is `text[]?`, as planned.

Line ends: Sonnet says every `.kav` file keeps CRLF and has no byte order mark, from its own grep. Job 2 checks it.

What Sonnet checked against the code:
- Quoted UI texts: `dialog-key.js` 8 and 10, `topbar.js` 7 and 9, `overlays.js` 36, `dialogs.js` 180-181, `import.js` 501.
- Code facts: `direct.js` 8-9, 16-17 and 123-142, `pipeline.js` 15 and 89-93, `api.js` 61, `main.js` 311-313,
  `export.js` 137-139, `persist.js` 62-65.

This subagent checked the one layout claim of item 6, that the free line stands under the Check the key button. It
does: both sit in one `.keycheck` block (`dialog-key.js` 165), which is a column (`app/css/app.css` 443).

Intent lines: this subagent read the intent lines of all 15 changed descriptions after the job. Seven contradict their
new human lines or keep the old wording. That matches Sonnet's list:
- `dialogs.kav` 4, GenerateDialog: the studio server's key.
- `topbar.kav` 61 and 69, the Split and Rebuild buttons: "at hand".
- `topbar.kav` 77, ExportMenu: the record dialog, the studio server and ffmpeg.
- `topbar.kav` 112, CallLogPanel: the studio's own log.
- `shell.kav` 21, Toasts: video not installed.
- `shell.kav` 29, EmptyState: "at hand".

The other eight (`dialogs.kav` 19, 29 and 44; `topbar.kav` 45 and 53; `shell.kav` 12, 38 and 47) do not contradict
their human lines, but they say less: none names the new braces. The review rewrites intent lines. Nobody writes them by
hand.

### Decisions of the main session, recorded as its decisions

1. No intent or agent line was touched. The skill's correction flow leaves the intent line, and the review reads the
   edited human line and rewrites the intent if the meaning changed. The reviewer is to be asked to check every changed
   description, not only the seven above.
2. Answer 3, "all saved data to local host only", is read as this computer, with nothing sent anywhere, and not as a
   server on localhost, which would conflict with answer 1. This is the main session's reading, not Ariel's words.
3. Ariel did not answer the two points that the plan asked to confirm. The main session went ahead with the code's
   behaviour: the call log stays (the browser's log, the last 200), and Video of a move… stays in the Export menu,
   asleep, with its tip. Both stay open.
4. `kavana/kavana-ide-nb3.html` still mentions VideoDialog (Sonnet's grep). It is the IDE page, not a `.kav` file. It is
   not changed here, and it is an open item for the handoff.

### Job 2 result

Time: 2026-12-22 (no clock was read). Run by a Haiku agent that the main session started (the main session calls it job
2b). Written here from the main session's report. This subagent ran nothing.

- Line ends:
  - `git ls-files --eol` shows all eight `.kav` files and `kavana.json` as `i/lf w/crlf`: LF in the index and CRLF in
    the working tree, with `core.autocrlf=true`.
  - In every `.kav` file, the number of CR bytes, counted with `tr`, equals the number of lines.
  - So no conversion was needed, and none was run.
- Two counts made with grep gave 0 CR, and the awk test of the plan was wrong on this machine. Neither is relied on. A
  likely cause, not verified here: on Windows, GNU grep drops the CR of a text file unless it is given `-U`, and gawk
  reads in text mode unless `BINMODE` is set. For the Kavana team: on Windows, test line ends with `git ls-files --eol`
  or by counting bytes, not with grep or awk.
- `check`: 49 units, 0 errors, 0 warnings, 0 waiting for review, exit 0. There is no K300, so the four new names in
  braces resolve.
- `map`: the pages and webparts are listed, and VideoDialog is not among them.
- `units`: 49.
- `review status`: exit 2, stage 2 blocked, "1 finding stops the build".
  - f1 is a blocker, and its place has not changed.
  - f2 and f3 are listed as blockers, marked "[place edited since the review]".
  - Only f1 stops the build, because a finding whose place was edited no longer blocks (`stages.md` 206).
- Git:
  - `git status` is the same as at the start of the session.
  - `git diff --stat kavana/src`: 7 files, 390 insertions, 73 deletions, against commit 6c64ca5. That covers the step 2
    rewrites, the round 1 apply and job 1.
  - `contracts.kav` does not appear: it is unchanged, and under `core.autocrlf` its CRLF line ends are not a change.
- Correction to the plan. The plan expected 15 descriptions waiting after job 1, and that was wrong:
  - The tool counts as waiting only a description that has no intent line.
  - An edited human line instead makes its place one that changed since the review.
  - So the seven stale intent lines reach the reviewer only if the next review request carries those changed places.
    This subagent checks that in the request after job 4.

### Job 3 result

Time: 2026-12-22, about 10:55 (the time stamp of the copies). Run by a Haiku agent that the main session started.
Written here from the main session's report. This subagent ran nothing.

- Round 1 is kept: `kavana/.kavana/review-request-round1.md` (65896 bytes) and
  `kavana/.kavana/review-answer-round1.json` (28305 bytes, the size reported for the answer in step 4). Both are time
  stamped 10:55. They are ignored by git, like the request and the answer.
- `review reply f1`, `f2` and `f3` each printed `answer saved for fN. It goes to the agent with the next review request.`
  and exited 0. The answers saved, which are Ariel's words except for one stray space before a comma that was left out:
  - f1: "current version should be pure html css js, all client side"
  - f2: "current browser version, if user put openrouter key, it users nano banana 3 fixed"
  - f3: "all saved data to local host only"
- `review status`: exit 2, still blocked by f1. Each finding now shows `answered:` with its reply. f2 and f3 are still
  marked "[place edited since the review]".
- `git status`: unchanged from the start of the session.

### Job 4 result

Run by a Haiku agent that the main session started. The size and the grep counts are from the main session's report.
This subagent read the request itself (Read and Grep only) before the reviewer started.

- `kavana/.kavana/review-request.md`: 851 lines, 90232 bytes. Round 1 was 498 lines and 65896 bytes. Each of Ariel's
  three answers appears in it once.
- `CHANGED SINCE THE LAST REVIEW (55)`, lines 84-139. That is `page:Studio/composition`, the 15 edited descriptions, the
  38 new places of the ten new declarations (the fields and values), and `webpart:VideoDialog`, removed.
- `WAITING (0)`.
- `REVIEWED (15)`, lines 144-224. All 15 descriptions of job 1 are there, each marked
  "edited since the last review: the human line" and printed with its human line and its old intent line. The seven
  stale intent lines are all there: e1 GenerateDialog, e53 SplitIntoLayersButton, e54 RebuildButton, e55 ExportMenu,
  e59 CallLogPanel, e17 Toasts and e18 EmptyState. The other eight are e3, e4, e6, e16, e19, e20, e51 and e52. None is
  missing.
- The request tells the reviewer to give a new intent line wherever an edit changes the meaning (line 13).
- `YOUR EARLIER FINDINGS, AND WHAT THE HUMAN ANSWERED`, lines 226-236. It lists f1 ("that place now: is as you saw
  it") and f2 and f3 ("was edited since your review"), each with Ariel's answer.

### Job 5 and job 6 result

Job 5: the main session started `kavana:kavana-reviewer` (Opus) on the request. Job 6 was run by a Haiku agent
(a8037238834abb623). Written here from the main session's report and from `kavana/.kavana/review.json` and the `.kav`
files, read by this subagent.

- `review apply` printed `11 description(s) written into the source · 1 finding(s) · verdict: ready` and
  `This review was about 55 place(s) that changed · 0 earlier finding(s) stand as they were.` It exited 0.
- New intent lines were written for GenerateDialog, SplitDialog, RebuildDialog, KeyDialog, Toasts, EmptyState,
  GenerateButton, SplitIntoLayersButton, RebuildButton, ExportMenu and CallLogPanel. All seven stale ones are among
  them. The intent lines of OpenButton, BusyChip, SessionKeeper and DropVeil were left as they were.
- f1, f2 and f3 were settled and dropped.
- The reviewer's summary, word for word (`review.json` line 5): "The studio is now all client side: Generate, Split, Rebuild and the key check call openrouter.ai from this browser with the saved key and the declared models and prices, video and the server's log are gone, and a saved project has a declared shape, so the three earlier blockers are settled. Eleven intent lines that still spoke of the studio server, its key or video are rewritten to match the edited human lines, and one question remains: SamplesDialog does not name the saved-project shape yet."
- `review status`: "stage 2: passed, 1 open question".
- The question, word for word (`review.json` lines 157-163): f4, at `webpart:ExportMenu/webpart:1`, kind `missing`,
  level `question`, mark `51b8f7c7`.
  - Message: "The saved-project shape is now declared and named where a project is written, kept, dropped and opened from a file, which settles the earlier blocker but for one reader: SamplesDialog opens the sample lighthouse-layers.nb3.json, a saved project, and its line does not name {SavedProject}. If nobody answers, SamplesDialog stays as it is declared, and a rebuild of it is not given the shape of that sample."
  - Question: "Can you write in the human line of SamplesDialog: 'pressing a card closes the dialog and opens that sample, a picture, a layered SVG or a {SavedProject} file, as the picture on the stage'?"
  - Ariel has not answered it.
- `check`: 49 units, 0 errors, 0 warnings, 0 waiting, exit 0. `map`: no line names VideoDialog. `units`: 49.
- `git status` and the diff stat are as they were at the start of this round.

### Approval (job 6a, `CLAUDE.md` step 3)

Time: 2026-12-22 (no clock was read). Model: Opus 5.5 (this subagent). Done on the source after job 6, with f4 still
open. Read and Grep only, no commands. Verdict: **approved**. No product code changes: the source was brought to the
code, and `app/` and `server.js` stay as they are.

File by file, each claim of round 2 against the code:

- `site.kav`: `VideoDialog()` left `page Studio`. In the browser version the video dialog never opens:
  - the only caller of `showVideo` in the product is the Video item (`topbar.js` 170);
  - that item is disabled while `caps.ffmpeg` is false;
  - with no server, `caps.ffmpeg` is always false (`api.js` 61, `main.js` 989).

  `@html @static @css` stay, as "all client side" asks.
- `dialogs.kav`:
  - GenerateDialog (lines 3-4): the browser sends to openrouter.ai, to `{imageModel}`, with the browser's key, at the
    price in `{prices}` (`direct.js` 1, 7-8; `api.js` 157-161; `pipeline.js` 15, 90-91; `main.js` 986-989).
  - SplitDialog (18-19): `{detectModel}` and `{imageModel}` (`direct.js` 8-9). Parts plus one, at the size's price
    (`pipeline.js` 90-91). The same browser route (`api.js` 157-161, 173-178).
  - RebuildDialog (28-29): the same route, `{imageModel}`, and `{prices}`.
  - KeyDialog (43-44): the intro is `DIRECT_LINE` (`dialog-key.js` 8), which shows with no server (69). The free line
    stands under the button (165; `app.css` 443). The check is a free call from the browser (`api.js` 124-132).
  - VideoDialog left the file, for the reason given under `site.kav`.
- `topbar.kav`:
  - OpenButton (44): a project file is the saved shape (`import.js` 499-503; `export.js` 138).
  - GenerateButton, SplitIntoLayersButton and RebuildButton (52-53, 60-61, 68-69): "a usable key saved in this browser"
    (`topbar.js` 192-203; `main.js` 311-313, 986-989). With no server, `envKey` is false.
  - ExportMenu (76-77): Project file writes `serializeDoc` (`main.js` 619-623; `export.js` 138). Every export goes
    through `saveBlob` or `download`, a local download through an object URL (`main.js` 264-266, 595-640;
    `export.js` 26-34). The Video item is always asleep, with `NO_VIDEO_WEB` (`topbar.js` 9, 170).
  - CallLogPanel (111-112): the foot (`dialogs.js` 180-181); the browser's log (`direct.js` 16-17, 123-142).
- `shell.kav`:
  - BusyChip (11): `Recording…` (`main.js` 651) runs only inside `exportVideo`, and only the video dialog calls that
    (`dialog-video.js` 148).
  - Toasts (20-21): `VIDEO_MISSING` (`main.js` 22, 648-650) is on the same path.
  - EmptyState (28-29): the same key rule as the buttons.
  - SessionKeeper (37): the session is `{ doc: serializeDoc(doc), view, savedAt }` in this browser's IndexedDB
    (`persist.js` 1, 6, 63).
  - DropVeil (46): the newer-version words (`import.js` 501).
- `studio-sample.kav`: the values and the shapes (`direct.js` 8-9; `pipeline.js` 15, 334-335; `model.js` 5, 32, 56,
  78-96; `main.js` 229-237; `import.js` 336, 416).
- `contracts.kav`, `panels.kav` and `stage.kav` are unchanged.

The four intent lines that the review left as they were. Each agrees with its new human line and contradicts nothing,
but says less, and the human line binds the build (`THE THREE LINES`, request line 12):
- OpenButton (45): "the chosen project file, layered SVG or picture opens". It does not name `{SavedProject}` or "from
  this computer".
- BusyChip (12): its examples are Opening…, Generating the picture… and Cutting out…. It never named `Recording…`.
- SessionKeeper (38): "Keeps the work in this browser with no server". It does not name `{SavedProject}` or "sends none
  of it anywhere".
- DropVeil (47): "a saved project wins (refused with a message when a newer studio saved it)". It does not name the
  version or the words.

Notes. None of them blocks the approval.
- f4 is open. The sentence the reviewer proposes is true to the code: the six samples are a picture, SVGs and one saved
  project (`var samples`). If Ariel answers, only SamplesDialog is approved again.
- A small gap from before this round, outside this change: RebuildButton's human line says "hidden or moved off its
  first place", but the code also counts a faded layer, because `isIdentity` compares opacity too (`topbar.js` 185;
  `model.js` 5, 65-71). It is for a later round.
- `app/dev/ui-test.js` can open the video dialog. It is a test harness outside the 51 files of the scope, not the
  product page.

The checks that prove the approval, for a Haiku, from the repository root in Git Bash. They must print nothing:

```bash
cd "<repo>"
chk(){ sed -n "$2,$3p" "$1" | grep -qF -- "$4" || echo "MISSING $1:$2-$3 $4"; }
chk app/js/nb3/direct.js 8 8 "google/gemini-nano-banana-3"
chk app/js/nb3/direct.js 9 9 "google/gemini-3.5-flash-lite"
chk app/js/nb3/pipeline.js 15 15 "export const PRICE = { '1K': 0.05, '2K': 0.07, '4K': 0.135, detect: 0.002 };"
chk app/js/nb3/api.js 61 61 "ffmpeg: false"
chk app/js/nb3/api.js 61 61 "openrouterEnv: false"
chk app/js/main.js 986 989 "openrouter: Boolean(s.openrouterEnv) || browserKey"
chk app/js/ui/dialog-key.js 8 8 "For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it."
chk app/js/ui/dialog-key.js 10 10 "Free: it asks OpenRouter about the key, it makes no picture."
chk app/js/ui/dialog-key.js 165 165 "check, h('p', { class: 'note' }, FREE_LINE)"
chk app/css/app.css 443 443 ".keycheck { display: flex; flex-direction: column;"
chk app/js/ui/topbar.js 9 9 "Video needs the studio running on your computer (node server.js)."
chk app/js/ui/topbar.js 170 170 "disabled: !ffmpeg"
chk app/js/ui/dialogs.js 181 181 "Calls made from this page are kept in this browser (the last 200)."
chk app/js/nb3/direct.js 16 17 "LOG_KEEP = 200"
chk app/js/io/import.js 501 501 "This project was saved by a newer NB3 Studio. Update the studio to open it."
chk app/js/io/export.js 138 138 "return JSON.stringify(serializeDoc(doc));"
chk app/js/io/persist.js 63 63 "const record = { doc: serializeDoc(doc), view:"
chk app/js/model.js 5 5 "x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, opacity: 1"
chk app/js/model.js 32 32 "box: { x: 0, y: 0, w: 0, h: 0"
chk app/js/model.js 56 56 "meta: { createdAt: Date.now()"
chk app/js/model.js 80 81 "version: 2"
chk app/js/model.js 83 83 "frame: { w: doc.frame.w, h: doc.frame.h }"
chk app/js/model.js 86 93 "src: l.src"
chk app/js/nb3/pipeline.js 334 335 "doc.meta.prompt = prompt;"
chk app/js/main.js 230 230 "doc.meta.baseIds"
chk app/js/main.js 264 266 "download(blob, filename);"
[ "$(grep -rlF 'actions.showVideo()' app/js | sort | tr '\n' ' ')" = "app/js/ui/topbar.js " ] || echo "showVideo has another caller"
[ "$(grep -rlF 'actions.exportVideo(' app/js | sort | tr '\n' ' ')" = "app/js/ui/dialog-video.js " ] || echo "exportVideo has another caller"
[ "$(grep -rlF 'Recording…' app/js | tr '\n' ' ')" = "app/js/main.js " ] || echo "Recording… is used elsewhere"
node "<kavana-tool>" check --dir kavana >/dev/null || echo "check failed"
```

Result: **passed**. From the main session's report of Haiku job a7a7f97b4983fdbc0, 22 Dec 2026; this subagent ran
nothing. Every one of the 30 checks printed nothing, so none failed. Each command also echoed `exit=0`. The block ran
on its own, before job 8, and not together with it as planned above.

How to read that result:
- Each check prints only when it fails. Every line ends in `|| echo`, so its exit code is always 0. Only the printed
  text carries the result, and the `exit=0` lines say nothing either way.
- A silent check is a positive answer, not a missing one.
  - A `chk` line is silent only when `grep -qF` finds the text inside the range.
  - The three caller checks compare the whole list of files that grep found with one file name. So a silent one means
    that grep found exactly that file, and a grep that found nothing (a broken `…`, for example) would have printed.
- The Kavana line throws its output away, so its silence says only that `kavana check` exited 0. `check` exits 1 for
  a fault in the agents' settings and for any error other than K310, an "unclear" mark, which the summary line counts
  apart (`tool/kavana.mjs` 11193-11207; the count at 5710). So this run proves 0 errors on the source as it is now.
  The other counts come from the run after the apply in job 6, whose output was read: 49 units, 0 errors, 0 warnings,
  0 waiting, no unclear marks, exit 0. The source has not changed since then (the main session: job 7 edits only
  `CODE-MAP.md`).

**Correction, after job 7** (22 Dec 2026). Sonnet (aa126b1e28e332d29), in its update of `CODE-MAP.md`, found a
mismatch that this approval missed. This subagent read the places and confirms it:
- The source declares `SavedLayer.src` as `image?` (`studio-sample.kav` 61).
- The code saves the layer's source object as it is (`model.js` 92, `src: l.src`). That object is
  `{ type: 'bitmap', dataURL }` (`import.js` 393; `pipeline.js` 426, 482, 498) or
  `{ type: 'svg', markup, shared, viewBox }` (`import.js` 331).
- Opening a project refuses a layer whose source is neither a bitmap with a `data:` URL nor an SVG with markup
  (`import.js` 507-512). So the field is a shape, not one picture, and it is required, not optional.

Why it was missed: the approval held the field names of `serializeDoc` against the declaration. Its check
`chk app/js/model.js 86 93 "src: l.src"` tests a name, not what `l.src` holds.

**The approval stands, with this gap listed** (handoff, Known gaps, f).
- What it approved has not changed: the round-2 change of the source, with no change of the product code. No code is
  written from the source before the next round, since there is no technology guide.
- Unlike the RebuildButton gap, this one was made in this round, so the next Kavana round fixes it first. The fix is a
  declared shape for the layer's source: its `type`, and `dataURL`, or `markup` with the SVG's other fields. `src`
  then takes that shape and is not optional.
- A check for that round prints when the old type is still there:
  `grep -qE '^\s+src:\s+image' kavana/src/studio-sample.kav && echo "SavedLayer.src is still declared as image"`.
- If the commit must carry no mismatch made in this round, that fix comes before the commit and needs one more review
  of the changed places. That is the main session's call.

### Job 7 result

Run by Sonnet (aa126b1e28e332d29), which the main session started. From the main session's report: it changed only
`CODE-MAP.md`. Its six checks (step 5) run in a Haiku job, not here. Read by this subagent with Grep, without editing
the file:
- Lines 9 and 11 say that the source describes the browser version only, and that `server.js` is kept but is not part
  of the current version.
- The rows of "Code no unit describes", counted with the row pattern of check 4: 13. That agrees with the plan: 13
  before, plus `dialog-video.js` and `video.js`, minus `direct.js` and `model.js`.

The places of the known gaps that the main session relayed (handoff, Known gaps, a to f) were read here, and each holds
what it is said to hold.

### Job 8 result

Run by a Haiku agent (a2723050ed7f2d1c3) that the main session started: the six checks of step 5, on the `CODE-MAP.md`
of job 7. Written here from the main session's report. This subagent ran nothing.
- Checks 1 to 5 printed nothing: **passed**.
- Check 6, the working tree, was **matched by reading**, not passed by comparison.
  - Its expected list was prose (step 5), so the Haiku held `git status --short` against it by reading.
  - The list is now literal lines, with a `diff` that prints nothing when the tree is as expected (step 5). So the next
    run compares mechanically.
- The Haiku also ran four read-only grep counts as a sanity check. They show that the checks compared real data:
  - 79 code-place lines;
  - 49 unit rows;
  - 25 clause rows (C1 to C25);
  - 71 lines that contain "exact".

### Open items

- Ariel's word on the call log and on the sleeping Video item (decision 3). Settled since by his answers 4 (keep the
  call log, in this browser) and 5 (remove the Video item, in the next round). See the handoff.
- The main session's reading of answer 3 (decision 2), for Ariel to confirm. Settled since by his answer 6: "i meant
  browser's local storage".
- `kavana/kavana-ide-nb3.html` still shows VideoDialog and the descriptions as they were (decision 4). Now known gap e.
- f4, a question, not a blocker: should SamplesDialog's human line name `{SavedProject}`? Ariel answered it (answer 1:
  a few pictures made by Nano Banana 3), and the main session saves that with `review reply f4` (Haiku job
  a3cf78b522fb70a26). It reaches the reviewer with the next review request.
- RebuildButton's human line leaves out faded layers, which the code counts (approval notes). This is from before this
  round. Now known gap d.
- The known gaps a to f of the handoff are fixed in the next Kavana round, with the product changes Ariel asked for.

### The handoff, brought up to date

On the main session's request, after the approval, `HANDOFF-REVERSE-MAP.md` now tells:
- both review rounds;
- the open items;
- the line-end fact: test with `git ls-files --eol` or a count of CR bytes, never with awk or grep;
- Ariel's open decisions;
- what is still pending.

Read and Grep only, no commands. Reasons that will matter later:
- "His eleven questions" (the main session's words) were first read as the eleven of `docs/questions.md` (14 and
  15 Dec), which the repository's `HANDOFF.md` (line 177) names as the open questions for Ariel. That was wrong.
  - The main session corrected it the same day: they are the eleven it asked Ariel in its chat, and he has answered
    them.
  - The handoff now gives his answers word for word, with the main session's readings marked as its readings.
  - It records that the product changes (Ctrl-drag pan, Reset, Centre, removing Video, the samples) need a later Kavana
    round and are not part of this commit.
  - It lists `docs/questions.md` apart, left as it is, with this subagent's view that its eleven are still open.
  - Of the six decisions this job had opened, A, B, C and E are settled by his answers, and D and F stay open.
  - The archive folder is named relative to the repository, not by its full path, so that no folder of his computer
    stands in a file that may be pushed. For the same reason the handoff's Windows note now reads
    `<repo>`.
- Question 9 of `docs/questions.md` (whether openrouter.ai answers a web page, CORS) matters more since his answer to
  f1. The browser version is now the whole current version, and its only fallback, `node server.js`, is not part of
  it.
  - `app/js/nb3/direct.js` line 4 and `HANDOFF.md` lines 14 and 47 still say that CORS is not verified.
  - `server.js` 214, 684 and 958 show that question 1's Layered SVG mode is a server route, `/api/svg-layers`, which
    needs `GEMINI_API_KEY`.
- Open question 3 of the handoff (does `review apply` keep CRLF, and does the tool accept a byte order mark) is
  answered by the tool's code, read now:
  - `review apply` writes through `writeSource` (`tool/kavana.mjs` 11222). The lines it writes end as most lines of
    the file end (`lineEndOf` 1286-1292; `planWrites` 10762-10767). The part copied from the file, the human line, is
    left as it is.
  - A file that starts with the mark is read without it (`readText` 10386-10402) and written back with it (10735).

  The line ends measured in job 2 (every `.kav` file `w/crlf`, with as many CR bytes as lines) agree with this. The
  mark was not tried on a file.
- The fixture's 25 `when` and `on` clauses still hold without VideoDialog. A Grep count with the two patterns of check
  5 found 25 in five files. That is a count, not check 5, which waits for job 8.

### The root README (Ariel's answers 7 and 8)

At the main session's request, 22 Dec 2026, this subagent rewrote the root `README.md`. Read, Grep and Glob only, no
commands. The sections are in the order asked: Tutorial, the Kavana IDE not reviewed, the Kavana IDE reviewed, Docs,
Roadmap. The roadmap is in Ariel's words, under "In the author's own words", so that his name, a personal detail,
stays out.

Searched: every `.html` file in this folder, and the worktrees of the `gh-pages` and `kavana` branches (their folders
are named in `.git/worktrees/*/gitdir`).
- **Tutorial page: none.** The pages here are `_v1\`, the test pages in `app/dev/`, the studio itself, two reports in
  `build/checks/`, the root `index.html` (it only sends the browser on to `app/`) and the IDE page. The README says that
  there is no tutorial page yet, and gives first steps in its place.
- **The IDE, not reviewed: found.** `kavana-ide-nb3.html` at the root of the `kavana` branch (5bf0662, the same commit
  as `origin/kavana`). That is the file that the README's link opens, through htmlpreview. The same snapshot is
  `kavana/kavana-ide-nb3.html` here (`kavana/README.md` line 10).
  - Its NB3 source has one-line descriptions only, for example `webpart("the studio's mark: two …`. So it is the
    source before step 2 and before any review.
  - Its 28 `intent: "` lines belong to a snippet and to a built-in example project about a banana, not to NB3.
- **The IDE, reviewed: not found**, in this folder or on either branch. The README says that it is not published yet,
  and points to `kavana/src/`.
- **Not searched:** the remote branches `claude/vigilant-babbage-1kkqak` and `nb3-v2-finish-14dec`, and the stash.
  Reading them needs git commands, for example `git ls-tree -r --name-only origin/claude/vigilant-babbage-1kkqak`.

The first steps were checked against the reviewed source and the code:
- Open ▾ and Samples… (OpenButton), and the free line of SamplesDialog;
- a drag turns, the wheel zooms (StageView);
- Stretch, Flat and All the way (ViewDock);
- the Move tool and M (ToolRail);
- the key's lines (`dialog-key.js` 8, 11);
- the cost shown before sending (`dialogs.kav` 3, 18), and 5 cents at 1K (`pipeline.js` 15);
- the three kinds of export (ExportMenu);
- the work staying in this browser (SessionKeeper).

The links in the README:
- the GitHub Pages button, as it was;
- the Kavana repository;
- `openrouter.ai/keys`, the code's own address (`dialog-key.js` 11);
- the IDE link, as it was;
- relative links to files in this repository.

No local path and no personal detail. Left out:
- the old "Run it on your computer" and "What is where" sections, which are not among the sections asked for (the
  server is not part of the current version);
- video, which answer 5 removes.

`kavana/README.md` was not changed: its one link is right. Two facts in it are stale ("35 webparts", and `server.js`
"is not described yet"). The handoff lists them under Open items.

## Step 8. Round 3 (V0.1): the plan

Time: 2026-12-22 (no clock was read). Model: Opus 5.5 (this subagent). This is planning only: Read, Grep and Glob, with
no commands. `logs/calls.jsonl` was only grepped for the time and route of each line, and nothing was written to it.
This subagent wrote no `.kav` text and no code.

**The release is V0.1** (Ariel's version decision, 22 Dec 2026, given during J7): "we are still on v0.1". The messages
of 22 Dec called this round V0.2, so every release label in this log and in `HANDOFF-REVERSE-MAP.md` now reads V0.1,
and the new checks are named `V01-*.mjs`. The CSS comment "v0.2: agent chip, …" in `kavana/kavana-ide-nb3.html` is
the Kavana IDE's own version history, not the studio's release, and it stays.

Sources are the main session's three messages of 22 Dec, which replace every earlier request for this round where they
differ:
- "FINAL DECISIONS FROM ARIEL", V0.1, items 1 to 13;
- "UPDATE FOR THE V0.1 PLAN (samples)";
- "SAMPLE CORRECTION", decisions 1 to 7, which replaces the samples update where they differ.

Ariel asked the main session to decide everything alone, so this plan asks Ariel nothing. Where this subagent had to
read a decision, the reading is gathered in 8.11. The main session accepted all ten on 22 Dec 2026, so each is marked
**decided** where it is used.

### 8.1 The decisions, in short

| # | Decision (the main session's words, shortened) |
|---|---|
| 1 | Ctrl + drag slides the picture left, right, up and down without turning it. A normal drag keeps what it does now. |
| 2 | Reset: the view (zoom, angle, position), and each layer's position, rotation, size, opacity and visibility, go back to how the project was when it opened in this session. Layers added after opening keep their place. Locks do not change. |
| 3 | Centre: the view (zoom, angle, position) goes back to the start. No layer moves. |
| 4 | Video: the Video item leaves the Export menu, with the browser code that only it uses. |
| 5 | Browser only: every server-mode branch leaves the browser code (the key read from the server, the server branch of the API calls, the server part of the call log's footer, and anything enabled because the server is there). `server.js` stays, unchanged, and still serves the page on localhost, but the app never calls its API. A feature that exists only in server mode is removed, and the plan lists it. |
| 6 | Samples: four flat Nano Banana 3 pictures, and nothing else. `lighthouse-flat.jpg` stays as it is. Three more are decoded once from the JPEG lines of `logs/calls.jsonl` into `app/samples/example-2.jpg`, `example-3.jpg` and `example-4.jpg`, by a script in `build/tools/`, and the log is read only. Removed: `lighthouse-layers.nb3.json`, the three vector drawings, `app/demo/paper-theatre.svg` (once it is checked that nothing else uses it), the paper-theatre entry, and all six `.webp` thumbnails. The first load opens the lighthouse picture. Choosing an example opens it as a new project with the picture as its one layer. |
| 7 | Tutorial: `app/tutorial.html`, six short steps, naming only controls that exist. The README's Tutorial section links to it. |
| 8 | README: the V0.1 name and the tutorial link. The structure stays, the reviewed IDE stays "not published yet", and the roadmap stays word for word. |
| 9 | The unreviewed Kavana IDE page loses its video mentions where they are only text, and nothing else changes in it. |
| 10 | Known gaps, fixed in the Kavana source only: `SavedLayer.src` (an object in the code); `prices` (a keyed object in the code); faded layers in RebuildButton, as an agent line, not in the human line; f4, Ariel's samples answer in SamplesDialog's human line, in his words. |
| 11 | There is no new dependency, the pictures ship as files in the site's own folder, no key goes in the source, and nothing is written to disk at run time. |
| 12 | Every existing check whose expectation changes is listed, with its reason, and none is deleted or loosened. New checks prove items 1 to 7, and that no server call is made. Each check prints its own result. |
| 13 | There is no paid call of any kind, and no `.env` file is opened. |

### 8.2 The rules of the round, and how checks are treated

The order (the main session's):
1. this plan;
2. Sonnet writes the Kavana change;
3. Haiku runs check, map and units;
4. the Opus reviewer answers `review request`, `review apply` runs, and `review status` must say passed;
5. this subagent's approval, as a plan file by file with exact checks;
6. Sonnet writes the code, one owner per file (Ariel asked for Sonnet here, not Haiku, which `CLAUDE.md` step 4 names);
7. Haiku runs the checks: the D2R gate first, `build\tools\stop-all.ps1` after.

Other rules:
- One command-heavy job runs at a time.
- Processes are hidden, through `build/tools/cdp.mjs`.
- `logs/calls.jsonl` is read only.

`app/dev/*` holds test pages. They lie outside the Kavana scope (`CODE-MAP.md` check 4 scopes `app/index.html`,
`app/css`, `app/js` and `server.js`), so changes there follow the check rules below, not the Kavana steps.

How existing checks are treated. None is deleted, and none is loosened.
- **P1.** A check whose subject still exists keeps its expectation. Only the part that a decision changes is changed,
  and each such change is listed in 8.7.
- **P2.** A check of a removed feature becomes a check that the feature is gone, where that can be tested: no menu item,
  no action, no file, no request.
- **P3.** A check that can run only with removed code stays in the repository, unchanged or with a printed
  `NOT RUN: removed in V0.1 (decision N)` line in place of its verdict. Its result is reported as **not run**, never as
  passed. Retiring such a check later needs Ariel's word.

### 8.3 The exact rules of the product changes

**R1. Ctrl + drag (decision 1).** On a left-button press, the stage chooses what the drag does, in this order:
1. on a tool handle: that handle, as today, with Ctrl snapping a turn to 15 degrees;
2. Space or Ctrl held: a slide;
3. Shift: a roll;
4. Alt: a turn;
5. the Move tool, on a sheet: the layer moves;
6. otherwise: a turn.

The rest of R1:
- A slide moves the picture with the pointer, left, right, up and down, and does not turn it. It is the same slide as a
  middle or right drag today (`stage.js` 840-844, 908-911).
- A click with Ctrl held and no drag still picks the sheet under the pointer, as it does today. Today Ctrl falls through
  to a turn or a layer move, and a click in either picks (`stage.js` 953).
- A middle or right drag, Space, Shift, Alt and the wheel do what they do today. Ctrl still makes the wheel faster.
- Cmd on a Mac is not added: the decision names Ctrl.

**R2. The start (decisions 2 and 3).** The start is taken each time a picture is opened in this visit of the page. These
count as an opening:
- the one opening path, `replaceDocument` and `showDocument` in `main.js`, which serves a file, a sample, the
  first-load picture, Generate's result, Rebuild's Open the result and the way-back button;
- the work that this browser brings back at page load (`openFirstDocument`).

The start view is the angle, the zoom and the slide (`view.rot`, `view.zoom`, `view.pan`):
- after an opening with two or more visible layers: the three-quarter angle that the open-up ends on (-14, -38, 0),
  zoom 1, no slide;
- after an opening with one visible layer: straight on, zoom 1, no slide;
- after the page brings work back: the angle, zoom and slide that came back with it.

The start view never holds the stretch, the lens, the spin or the switches. It is taken from the values the opening
aims at, not from the moment. So an open-up that a drag interrupts still has the same start.

The start layers are, for every layer of the picture as it lands, its placement `t` (x, y, depth z, the turns rx, ry,
rz, the scale sx, sy, and opacity) and whether it is shown (`visible`).
- **Decided** (8.11, reading 1): the layers that a split makes get their start when they land, and so do the layers
  that "Try again" adds. The studio's own word for "added" (Feature K, `main.js` 228-238) leaves split layers out,
  because a split is not a layer added by hand.
- A layer added by hand (the Add button, a drop, Duplicate) gets no start.

**R3. Centre (decision 3).**
- It stops inertia and a running spin, and the Spin toggle shows off. Then the view glides back to the start view, or
  jumps there under reduced motion.
- No layer changes.
- It is not an undo step, because views are not undone in this studio.

**R4. Reset (decision 2).** Reset does what Centre does. Then, in one undo step named `Reset`, every layer that has a
start and still exists gets back its start `t` and its start `visible`.
- A layer without a start keeps its place.
- Locks, names, the order and the choice do not change.
- A deleted layer does not come back. Undo is the way back for that.
- **Decided** (8.11, reading 3): a locked layer is put back too. Decision 2 says "each layer" and "Locks do not
  change", so the lock flag stays as it is and the layer itself goes back.
- **Decided** (8.11, reading 2): "position" includes depth (z), so the whole placement goes back.

**R5. Where Reset and Centre are.**
- They stay where they are today, in the inspector at the bottom of the side panel. Their row now shows under either
  heading, Picture (no layer chosen) and Layer. Today it shows only with a layer chosen (`inspector.js` 88-115).
- They are awake whenever a picture is open, also while a locked layer is chosen, and asleep while no picture is open.
- Tips: Reset, `Back to the start: the view and the layers`; Centre, `Back to the start view`.
- The old per-layer meanings go:
  - Reset no longer sets the chosen layer to `T0`. The layers menu keeps **Reset position** for that, and keeps opacity.
  - Centre no longer stands the chosen layer in the middle of the picture. **That per-layer centring is removed**
    (8.10, the removed list).
- **Decided** (8.11, reading 5): the same place is kept, because the buttons keep their names and the inspector
  already holds them.

**R6. Video (decision 4).** Removed:
- the Export item `Video of a move…`, with `NO_FFMPEG`, `NO_VIDEO_WEB` and the `ffmpeg` flag (`topbar.js` 8-9, 157, 170);
- `app/js/video.js` and `app/js/ui/dialog-video.js` (deleted);
- `createVideo` and `video:` in `dialogs.js` (11, 221) and its comments (1-2, 212);
- `showVideo`, `exportVideo`, `VIDEO_MISSING` and `Recording…` in `main.js` (22, 425-427, 642-668);
- the `video:` key in the comment of `shell.js` (23).

Kept:
- `stage.renderStill` (decided, 8.11 reading 6). The stage tests use it too (`stage-test.js` 542, 1030, 1175, 1326),
  so video was not its only user;
- `raster.js` 38-39 (`videoWidth`), a general image helper;
- the server's `/api/video/*` routes, because `server.js` does not change.

**R7. Browser only (decision 5).** Removed from the browser code:
- `api.js`:
  - the server mode: `MODE`, `call()`, `getStatus()` and its probe of `api/status`, `mode()` and `ensureMode()`;
  - `DOWN`, `KEY_HEADER` (`X-OpenRouter-Key`) and `DIRECT_STATUS`;
  - the server branches of `checkKey`, `requestImage`, `requestDetect` and `requestLog`.

  These four functions stay, as calls to `direct.js`.
- `requestSvgLayers` (`api.js` 190-195) with `directSvgLayers` and `NO_SVG` (`direct.js` 22, 235-238). Layered SVG from
  Google needed a Gemini key on the server, and no button calls it. **Removed as a server-only feature.**
- `main.js`:
  - the `getStatus()` call at boot (984-992), which becomes the key flags read from this browser;
  - `envKey` in `syncKeyCaps` (310-314) and in `keyInfo` (366-369);
  - the `gemini`, `ffmpeg`, `envKey` and `direct` caps (988-989).
- `store.js` 45 and 503. The caps become `{ openrouter, browserKey, previous }`, and `openrouter` means a usable key
  saved in this browser.
- `dialog-key.js`: `SERVER_LINE` and `ENV_LINE` (7, 9), and the `envKey` and `direct` state (40-41, 69-71). The intro
  is always `DIRECT_LINE`.
- `dialogs.js` 180-181: the footer always ends `. Calls made from this page are kept in this browser (the last 200).`
  The code holds the 200 (`direct.js` 17, `LOG_KEEP = 200`). The server part,
  `. Full records: logs/calls.jsonl in the studio folder.`, goes.
- `direct.js` 21 `COULD_NOT_REACH` loses its server advice and becomes
  `The browser could not reach openrouter.ai. Check your connection.` Its comments 1-3 say it is the only route.
- `key.js` 2-3: the comment only.

Removed as features, for the list Ariel sees:
- using the server's `.env` key from the page;
- the server's call log in the page;
- video (server ffmpeg);
- layered SVG through Google.

Not changed: `server.js`, `start-studio.bat` and the root `index.html`. On localhost the page now behaves as on GitHub
Pages: the user saves his own key in the browser, and the calls go from the browser to openrouter.ai.

**R8. Samples and the first load (decision 6, sample correction 1 to 7, and the J0 revision a to i).**
- The sample code is generic. The list in `samples.js` holds one or more entries, each `{ id, name, note, file }`, with
  no `thumb`. Kavana describes the list, not a count.

  | Slot | id | File | Source |
  |---|---|---|---|
  | 1 | `lighthouse-flat` | `app/samples/lighthouse-flat.jpg`, kept as it is (600,074 bytes; 1152 × 864 in `build/checks/SA-samples.mjs` 18) | same size as `build/checks/SMOKE-pics/01-generate.jpg`. Same size, not yet same bytes: J1b hashes both |
  | 2 to 4 | `example-2`, `example-3`, `example-4` | `app/samples/example-2.jpg`, `example-3.jpg`, `example-4.jpg` | only if J1b finds JPEG candidates: picked by Sonnet in J2, then copied, not rewritten |

- **The calls log holds no pictures** (found in J0). `server.js` 83-103 (`redactBase64`) writes `<base64, N chars>` in
  place of every `b64_json` before the line is written. The placeholder keeps only the original length, which is why the
  earlier reading showed lengths. So nothing can be decoded from the log, and J1 is cancelled.
- The four pictures of 11 December (log lines 1 to 4, `/api/quick`) would be files of these twelve sizes, three for each
  because of the base64 padding: 565,312 to 565,314; 609,265 to 609,267; 415,816 to 415,818; and 617,248 to 617,250
  bytes. J1b (Haiku, read only) searches the user's folders for files of those sizes and reports the matches only.
- For each match J1b reports the JPEG start check (the first bytes `FF D8 FF`). Only a JPEG that passes it is a
  candidate. A PNG match is not used: a cut-out PNG is not a scene, and a `.jpg` name would be wrong. So
  `_v1/build/checks/W5-split-sax.png` (415,816 bytes) is out. J2 and J8 use only JPEG candidates.
- If J1b finds JPEG candidates, Sonnet looks at each one in J2 with the image reader, and picks up to three that differ
  from each other and from slot 1, with no personal content. They are copied, not rewritten, into `app/samples/` as
  `example-2.jpg`, `example-3.jpg` and `example-4.jpg`. The copy is part of the code job (J8), after the approval.
- If J1b finds no JPEG candidate, the list holds slot 1 alone. No new picture is made, because that is a paid call.
- Names and notes are plain English, from what each picture shows. The note says what is in it and ends
  `one layer, ready for Split`. Sonnet writes them in J2. The job result records them here, and the `samples` var
  carries them. For slot 1 the names in `build/checks/SMOKE-pics` suggest a white lighthouse, a red sailboat and clouds;
  Sonnet confirms that by looking.
- Removed:
  - `app/samples/lighthouse-layers.nb3.json`, `night-city.svg`, `under-the-sea.svg` and `desert-caravan.svg`;
  - `app/samples/thumbs/` with all six `.webp` files;
  - `app/demo/paper-theatre.svg`, with the `app/demo/` folder, which holds nothing else (Glob).

  The check that "nothing else uses the demo file" found:
  - in the product, only `DEMO_URL` (`main.js` 17) and the samples entry use it, and both change;
  - the dev page `app/dev/demo-sheet.html` (line 75) and about 30 check files use it as their fixture (8.7, group C2).

  So the product file goes, and the checks keep it under **M-fixture** (8.7 C2), decided in 8.11, reading 7.
- The first load: `DEMO_URL` becomes `./samples/lighthouse-flat.jpg`, and `DEMO_NAME` becomes the slot-1 name.
  - `fetchDemo` (`main.js` 250-262) reads text into `docFromSvgText`, so it cannot take a `.jpg`. It takes the sample
    path instead: `fetchSample('lighthouse-flat')`, then `docFromFiles([file])`, then `doc.meta.source = 'demo'`.
  - With one layer `playIntro` does nothing (`main.js` 914). So the first load shows one flat picture, straight on, and
    Split is the primary button once a key is saved (topbar rule).
- The Samples dialog shows one card for each entry of the list, in a layout that works for one card and for more.
  - Each card shows the picture itself, scaled by CSS (`object-fit`, from `s.file`), with its name and note.
  - `dialog-samples.js` 15 drops `s.thumb`.
  - A card opens the picture as a new project with one layer, as `openSample` does now (`main.js` 342-352).
- The 4 MB rule of `docs/SAMPLES.md`: the sample pictures together stay under 4 MB, which is expected at 241 to 600 KB
  each. No re-encoding is planned. (This point stood in 8.6 until that section was removed.)

**R9. The tutorial page (decision 7).** `app/tutorial.html`, with its own small `app/css/tutorial.css`.
- The page uses no script. `app.css` cannot serve it: its `body` has `overflow: hidden` (line 7).
- It uses the studio's inline icon (`index.html` 8), the studio's font files, at most 720 pixels a column, and no
  `100vh`.
- It carries no builder credit. It links back to the studio (`./`).
- The six steps, each naming only controls that the code has:
  1. **Open the studio**: the link; the first visit shows a flat Nano Banana 3 picture, and later visits bring back what
     this browser kept.
  2. **Add your key**: the Key button in the top bar (yellow while no usable key is saved), paste the OpenRouter key,
     Check the key (free), Save. The key stays in this browser.
  3. **Open an example**: Open ▾, then Samples…, then a card. It opens as a new project with one layer, ready for Split.
  4. **Move the view**: drag to turn, the wheel to zoom, Ctrl + drag to slide left, right, up and down.
  5. **Reset and Centre**, at the bottom of the side panel: Centre takes the view back to how it stood when you opened
     the picture. Reset does that too, and puts back the layers you moved, turned, resized, faded or hid.
  6. **Export**: Export ▾ saves the view or the flat picture as PNG, the layers as one SVG, or the whole project as a
     file. Everything is a download to this computer, and the project file keeps your work outside this browser.

**R10. The unreviewed IDE page (decision 9).** These lines are in `kavana/kavana-ide-nb3.html`, and the same edit is
made to the copy at the root of the `kavana` branch's worktree, which the README links. Every one is text in the
embedded NB3 source:
- 6426 `VideoDialog()`: the line is deleted;
- 6510, ExportMenu: the clause from `, and Video of a move… opens the record dialog;` to the end of its tip
  (`…needs the studio on this computer`) is deleted;
- 6588, BusyChip: `Recording… and` is deleted, and the list keeps its `and`;
- 6592, Toasts: `when a video is not installed,` is deleted;
- 6658-6660, the whole `webpart VideoDialog() {…}` block and the blank line after it are deleted.

Left as they are: 582, 835-837 and 6205. They belong to the IDE's own ready-made `Video` webpart (its library and
preview code), not to NB3. **Decided** (8.11, reading 8): that webpart is a Kavana building block, not part of NB3, so
it stays.

**R11. The README (decision 8).** It is written by this subagent, after the tutorial page exists:
- the title gains V0.1: `NB3 Studio V0.1`;
- the Tutorial section holds one sentence and the link
  `https://bresleveloper.github.io/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/app/tutorial.html`, which is live
  once `gh-pages` is updated after Ariel's approval. The six steps live in the page;
- the reviewed IDE stays "Not published yet", and the roadmap stays word for word;
- video is not mentioned. There is no local path and no personal detail.

### 8.4 The Kavana source change (job J2, Sonnet), file by file

Rules of J2:
- Human lines and new short-form descriptions (`webpart("…")`, `on x() => "…"`, `when "…" => …`) only.
- No intent line by hand.
- The only agent lines written by hand are the four named below (RebuildButton, EmptyState, SessionKeeper, opened),
  each at most 120 characters. Sonnet writes them (decided, 8.11 reading 9). The tool shows them to the reviewer as
  "edited since the last review: the agent lines" (`kavana.mjs` 5862-5864).
- Each human line stays on one line, with no double quote and CRLF kept.
- Every UI text that a line quotes is checked against the code place named.
- J2 runs nothing.

1. **`contracts.kav`**, `I_StageCommands`: add two commands after `opened`:
   - `centre()` with the sentence
     `Glide the view back to the start: the zoom, the angle and the slide it had when the picture was opened in this visit. No layer moves.`
   - `reset()` with the sentence
     `Glide the view back to the start as centre does, and put every layer that has a start back to the place, depth, turn, size, opacity and visibility it had then. A layer added by hand since then stays as it is, and no lock changes.`
2. **`stage.kav`**:
   - StageView, human line, replace:
     - `a middle or right drag or a drag with Space held slides the view` with
       `a middle or right drag, a drag with Space held or a drag with Ctrl held slides the picture left, right, up and down without turning it`;
     - `and Alt turns any drag back into a turn` with
       `Alt turns any drag back into a turn and Ctrl into a slide, a drag that starts on a tool handle still works that handle, and a click with Ctrl held and no drag still picks`.
   - The `on opened` human line ends with:
     `; the view it comes to rest on and every layer as it lands are kept as the start that Centre and Reset go back to, and so are the view and the layers that this browser brings back when the page loads`
   - Its agent line `…as the demo does.` becomes `The open-up fans the sheets about 1.7 pictures deep in all.`
   - Add after `on opened`:
     - `on centre() => "the view glides back to the start: the same zoom, the same angle and the same slide as when the picture was opened in this visit, with inertia and a running spin stopped; no layer moves, and the stretch, the lens and the switches stay as they are"`
     - `on reset() => "the view glides back to the start as with centre, and every layer that has a start goes back to the place, depth, turn, size, opacity and visibility it had then, all in one undo step named Reset; the layers a split makes have their start from the moment they land, a layer added by hand afterwards stays where it is, no lock changes, and no deleted layer comes back"`
3. **`panels.kav`**, InspectorPanel: the header becomes `webpart InspectorPanel(stage: I_StageCommands)` with
   `var panel = new webpart({…})` and `return panel`, as ViewPanel does. In the human line, replace:
   - `above five hints — Drag: turn the deck, Shift + drag: roll it, Right-drag: slide the view, Scroll: zoom, Click a part: select its layer`
     with
     `above six hints — Drag: turn the deck, Shift + drag: roll it, Right-drag: slide the view, Ctrl + drag: slide the view, Scroll: zoom, Click a part: select its layer`;
   - `the buttons Reset, which puts the layer back to its first place, and Centre, which stands it in the middle of the picture; a locked layer shows the note Locked. Unlock it in the layers list to edit. with every field and button asleep`
     with
     `a locked layer shows the note Locked. Unlock it in the layers list to edit. with every field asleep; under either heading stand the buttons Reset, with the tip Back to the start: the view and the layers, and Centre, with the tip Back to the start view, awake whenever a picture is open, also while a locked layer is chosen`.

   Add `when "Reset is pressed" => stage.reset()` and `when "Centre is pressed" => stage.centre()`.
4. **`site.kav`**: `InspectorPanel()` becomes `InspectorPanel(stage: deck)`. After `page Studio`, add:
   `@title("NB3 Studio tutorial")`, then `page Tutorial at "/tutorial.html" { TutorialSteps() }`. An address must start
   with `/` (K050). Two pages may not share one.
5. **`tutorial.kav`** (new file): `webpart TutorialSteps() { webpart("…") }`. Its human line describes the page of R9:
   - one dark column of at most 720 pixels, with no script;
   - the title NB3 Studio tutorial and the link Open the studio;
   - the six numbered steps, each a heading and one or two sentences, with the words of R9;
   - no builder credit.
6. **`topbar.kav`**:
   - ExportMenu, human line: delete
     `, and Video of a move… always sleeps in this version, with the tip Video needs the studio running on your computer (node server.js).`
     The line then reads `…as a {SavedProject} file; every export is a download to this computer, and nothing is sent anywhere`.
   - RebuildButton: the empty agent line becomes
     `agent:  "A layer faded below full opacity counts as moved off its first place."` (`topbar.js` 185; `model.js` 5,
     65-71). The human line is not changed.
7. **`dialogs.kav`**, SamplesDialog, the new human line (f4, decision 10, sample correction 7, J0 revision f):
   `the Samples dialog, 760 pixels wide, over a dimmed page: the title Samples and a grid of the studio's examples, {samples}, one card for each, laid out to suit one card or more, each a flat picture made by Nano Banana 3 on a card that shows the picture itself scaled to fit, with its name and its note; only pictures made by Nano Banana 3 are samples, in the owner's words: project should have few nb3 generated images as examples for user to start play with. thats it. anything the user does is his, and is currently saved in local storage, which in his words means the browser's local storage, this browser's own storage on this computer; the cards sleep while a job runs, and under them stands the line Free: samples open on this computer, no call to Nano Banana 3.; pressing a card closes the dialog and opens that picture as a new project, with the picture as its one layer`

   The owner's words are kept as he wrote them. His name stays out of the source, because the repository is public.
   The agent line `The cards stand in three columns of two rows.` states a count, so J2 deletes it and writes none in
   its place. The four agent lines of reading 9 stay the only ones written by hand. The review may give SamplesDialog an
   agent line anew (`reference/stages.md` 152).
8. **`shell.kav`**:
   - SessionKeeper, human line: replace
     `opens the Paper theatre demo, whose flat stack then opens up by itself: the view glides to three-quarter while the sheets fan apart in depth, a fan about 1.7 pictures deep whatever the layer count, at once when the system asks for reduced motion`
     with
     `opens the demo, the first example of {samples}, a picture made by Nano Banana 3: one flat layer, straight on, ready for Split`.
   - Its agent line `The demo is the Paper theatre sample of {samples}.` becomes
     `The demo is lighthouse-flat, the first example of {samples}.`
   - EmptyState, agent line: `Load the demo opens the Paper theatre sample of {samples}; Open a sample opens the Samples dialog.`
     becomes `Load the demo opens lighthouse-flat of {samples}; Open a sample opens the Samples dialog.`
9. **`studio-sample.kav`**:
   - `data StudioSample` drops `thumb: image`;
   - `var samples` gets the entries of R8: slot 1, and the examples that J2 picks from J1b's JPEG candidates, if any,
     with the J2 names and notes and the files `app/samples/…jpg`. Its text names no count;
   - `data CallPrice` is deleted, and in its place:
     - `data CallPrices { size1K: money "one picture at 1K; the code's key is 1K"  size2K: money "…2K…"  size4K: money "…4K…"  detect: money "one Find the parts call" }`;
     - `var prices: CallPrices = { size1K: 0.05, size2K: 0.07, size4K: 0.135, detect: 0.002 }`.

     An object key must be a name (`parseObject`, `kavana.mjs` 640-656), so `'1K'` cannot be one, and each field's
     sentence maps it to the code's key (`pipeline.js` 15). If check objects to field sentences in a `data`, J2 drops
     them and reports it.
   - New `data LayerSource { type: text "svg for one part of an SVG file, bitmap for a picture"  markup: text? "svg: the part's own markup"  shared: text? "svg: the definitions the parts share, as SVG text"  viewBox: number[]? "svg: the file's viewBox, four numbers"  dataURL: image? "bitmap: the picture itself, as a data: address" }`
     (`import.js` 307, 331, 393; `pipeline.js` 426, 482, 498).
   - `SavedLayer.src: image?` becomes `src: LayerSource`, which is required (`import.js` 507-512).

Expected after J2: `check` reports 0 errors.
- Units: 49 + LayerSource + TutorialSteps + `page Tutorial` = **52**. `CallPrices` takes `CallPrice`'s place.
- Clauses: 25 + 2 `on` + 2 `when` = **29**.
- Waiting: the new short forms and new commands, until the review.

### 8.5 The code that follows

This is a draft. The approval (J7) gives the exact plan, file by file.

Changed:
- `stage.js` and `rig.js`: R1. Also a glide to a given view (angle, zoom and slide), for R3 and R4.
- `main.js`:
  - the start, with `actions.centre()` and `actions.reset()` (one `replaceLayers` step labelled `Reset`, keeping the
    choice);
  - R6 and R7;
  - the first load (R8).
- `inspector.js`: R5, and the sixth hint.
- `topbar.js`, `dialogs.js`, `shell.js`: R6, R7.
- `api.js`, `direct.js`, `key.js`, `store.js`, `dialog-key.js`: R7.
- `samples.js`, `dialog-samples.js`, `app.css`: R8.

New:
- `app/tutorial.html` and `app/css/tutorial.css` (R9);
- up to three pictures in `app/samples/`, only if J1b finds JPEG candidates and J2 picks them, copied, not rewritten
  (R8).

Not used: `build/tools/decode-examples.mjs`. J0 wrote it and did not run it, and the log holds no pictures (R8). It is
untracked, and J2 deletes it.

Deleted:
- `video.js` and `dialog-video.js`;
- the samples files and the thumbnails of R8;
- `app/demo/paper-theatre.svg`. Under M-fixture it is moved (`git mv`) to `build/checks/fixtures/paper-theatre.svg`.

Docs: `docs/SAMPLES.md` is written again for the samples of the list (Sonnet, in the samples job).

The IDE page: both copies (R10).

Not changed: `server.js`.

### 8.6 (removed)

This section was removed on 22 Dec 2026, at Ariel's word. The sections after it keep their numbers. Its 4 MB point
now stands in R8, and its list of removed features is the one in 8.10.

### 8.7 Existing checks whose expectation changes

Paths are from the repository root. A line number is where the expectation stands today.

**A. Video (decision 4)**

| Check | What it expects today | Change (rule) |
|---|---|---|
| `build/checks/K2-subpath.mjs` 84-90 (D2) | the sleeping `Video of a move…` item with the web tip | no Export item starts with `Video` (P2) |
| `build/checks/S2-behaviour.mjs` 1830-1842 (O1, O1b, O2) | the video tips by mode | no Video item, with `direct=1&noffmpeg=1` and with `noffmpeg=1` (P2) |
| `build/checks/S5-run.mjs` 1481-1515, 2491 (13.1-13.5) | a real MP4 from the dialog | 13.1: no Video item (P2); 13.2-13.5: not run (P3) |
| `build/checks/S5-sizes.mjs` 395-399 | the item's box and the video dialog's fit | not run (P3); the rest unchanged |
| `build/checks/S6-app.mjs` | `exportVideo` through the real page | `actions.exportVideo` and `actions.showVideo` are undefined, and `js/video.js` answers 404 (P2) |
| `build/checks/S6-run.mjs`, `build/checks/S6-peek.mjs`, `app/dev/video-test.html`, `app/dev/video-test.js` | they import `js/video.js` | kept unchanged; not run (P3) |
| `build/checks/S2-shots.mjs` 38-40, `build/checks/S2-yellow.mjs` 29 | shots and the yellow count of the video dialog | not run (P3) |
| `build/checks/QA-B2-5-sentences.mjs` 16-22 | records the item's tip (no verdict) | records that the item is absent |
| `app/dev/ui-test.js` 5-7, 73-95, 201, 303-313, 417 | video stubs, `dialog=video` | the harness keeps them; `dialog=video` then opens nothing (listed) |
| Round-2 approval checks (step 7): `topbar.js` 9 and 170, and the three caller checks | the item and its callers | superseded by the round-3 approval; the block stays in this log as the record of 22 Dec |

**B. Browser only (decision 5)**

| Check | What it expects today | Change |
|---|---|---|
| `build/checks/F0-store.test.mjs` 127, 129 | caps with `gemini`, `ffmpeg`, `envKey`, `direct` | caps `{ openrouter, browserKey, previous }` |
| `build/checks/K1-key.mjs` 85-147 (server boot, A1, A3), 21, 22, 221 | server mode found through `api/status`; the old unreachable sentence; `requestSvgLayers` rejects | served by `server.js`, the page makes no request to any `api/` path and talks only to the fake OpenRouter; the new `COULD_NOT_REACH`; `requestSvgLayers` is not exported. The direct checks 193-218 are unchanged |
| `build/checks/K2-subpath.mjs` 70-71 | `caps.direct` true; the probe went to `/<repo>/app/api/status` | no `direct` flag; no request to any `api/` path, under the sub-path or at the host root |
| `build/checks/QA-A-nosrv.mjs` 38 (V1) | `caps.direct === true` | no `direct` flag; V3 unchanged |
| `build/checks/S2-behaviour.mjs` 1286, 1364-1372 (K23), 1844-1853 | the server intro; the `.env` line; the footer by mode | the browser intro always; no `.env` line; the browser footer always. Line 699 uses the removed server sentence as sample toast text: harmless, listed |
| `build/checks/S5-lib.mjs` 1-3, 272-462 | an in-page fake of `/api/image`, `/api/detect`, `/api/svg-layers`, `/api/status` | the fake answers `https://openrouter.ai/api/v1/images`, `/chat/completions` and `/key` in OpenRouter's shapes, and a made-up key is saved first. The sentences expected stay, because `direct.js` mirrors the server's |
| `build/checks/S5-run.mjs` 17.1 (1970), 17.2 (1995), 17.4 (1998-2007), 2031, 17.9 (2057-2058), 2074-2077, and the failure rules with route `/api/image` or `/api/detect` (1301, 1790-1933, 2291, 2354) | caps, the `X-OpenRouter-Key` header to `/api/image`, the expected 503 and 404 console lines | caps without `envKey` and `direct`; `Authorization: Bearer` to openrouter.ai; no such console lines; routes renamed. 10.19 and the final `logs/calls.jsonl` check still hold |
| `app/dev/io-test.js` 2, 282-298, 1400, 1405 | `stub=1` answers `/api/*`; the server-down sentence | the stub answers the openrouter.ai addresses; the new `COULD_NOT_REACH` |
| `build/checks/QA-A-lib.mjs` 4, 95; `build/checks/QA-B2-lib.mjs` 4, 32 | guards on the paid server paths | the old paths stay guarded, and `https://openrouter.ai/*` is added (stricter) |
| `build/checks/S2-real.mjs`, `build/checks/Q1-lens.mjs` | the page through `server.js`, maybe with its `.env` key | without a browser key, Generate, Split and Rebuild sleep with the key tip; to re-read in J7 |
| `build/checks/SMOKE-run.mjs`, `SMOKE-lib.mjs`, `SMOKE-hook.js`, `SMOKE-cmd.mjs` | the paid smoke test through `/api/image` | not run (paid; needs Ariel's word); the page no longer uses that route |
| `build/checks/S3-nostub.mjs` 10 | prints the count of `/api/` requests | prints 0 (no verdict) |

Unchanged: `build/checks/H1-check.mjs` and `build/checks/QA-A-server.mjs`. They test `server.js` itself, which does not
change.

**C1. Samples (decision 6, J0 revision g)**

The dialog lists the entries of the list. Every expected count below is the list's count (`SAMPLES.length`, one or
more), not a fixed six or four.

| Check | Today | Change |
|---|---|---|
| `build/checks/SA-samples.mjs` 3-73, 109 | six ids, the demo first, layer counts and sizes, thumbnails (38) | the ids of the list, `lighthouse-flat` first, one layer each, each picture's own size, no thumbnail |
| `build/checks/K2-subpath.mjs` 17, 73-80, 85 | six cards and their counts; opens paper-theatre and night-city | one card for each entry of the list, one layer each; opens the first entry, and the last one too when the list holds more than one |
| `build/checks/QA-A-nosrv.mjs` 3, 41-64 (V2, V2b clicks Night city) | six samples | the entries of the list; V2b clicks the last card |
| `build/checks/QA-B2-1-story.mjs` 104-105, 138 | six ids | the ids of the list |
| `build/checks/QA-B2-4-white.mjs` 29 | opens `lighthouse-layers` | the fixture of C2 |
| `build/checks/QA-B2-6-reference.mjs` 18 | opens `under-the-sea` | the fixture of C2, or an example |
| `build/checks/S5-run.mjs` 18.2, 18.3, 2142, 2152 | ids ≥ 4; the paper-theatre card gives 13 layers; `lighthouse-layers` | 18.2: the cards equal the entries of the list, one or more (the fixed 4 goes, by decision g); 18.3: a sample card gives 1 layer; 2142 and 2152: the fixture of C2 |
| `build/checks/QA-A-files.mjs` 61, N4 | paper-theatre; every sample | the fixture of C2; N4 iterates over the entries of the list |
| `app/dev/ui-test.js` 156-157 | a stub list of two | the stub list of two stays, without `thumb` (harness); the dialog takes any count |

**C2. The first-load picture.** About 30 checks load the 13-layer paper theatre as their fixture, through the first
load (`nointro`, `?demo`) or by name. It goes, so their starting picture changes. They are:
- `build/checks/`: `K1-key`, `Q1-lens`, `QA-A-alive`, `QA-A-dbg1`, `QA-A-files`, `QA-A-files2`, `QA-A-files3`,
  `QA-A-keys`, `QA-A-keys2`, `QA-A-keys3`, `QA-A-lib`, `QA-A-nosrv`, `QA-A-rot`, `QA-A-rot2`, `QA-A-smoke`,
  `QA-B2-2-motion`, `QA-B2-3-hebrew`, `S2-real`, `S4-gen`, `S5-lib`, `S5-run` (39 places, among them 1.x, the open-up,
  and 2.3, no intro), `S5-sizes` (`Town`), `SMOKE-run`, `P1-contrast`, `P1-import` and `P1-shots`;
- `app/dev/demo-sheet.html`.

`app/dev/ui-test-art.js` draws its own paper theatre and is not affected.

**M-fixture, decided** (8.11, reading 7). `git mv app/demo/paper-theatre.svg build/checks/fixtures/paper-theatre.svg`.
The checks use it from there, and the product does not ship it, so the checks keep their 13 layers.
- A shared helper in `build/tools/cdp.mjs` (or in each check library) puts it on the table through the product's own
  action: `actions.openFiles([new File([text], 'paper-theatre.svg', { type: 'image/svg+xml' })])`, with the text read
  from disk by Node. No test-only seam is added to the product.
- Expectations that change with it:
  - the name `paper-theatre` instead of `Paper theatre`;
  - `meta.source` `file`;
  - the open-up glide after opening.
- The checks that test the first load itself (S5-run 1.x and 2.3, K1 and K2 boot, QA-A-alive) get the new first load:
  one flat layer, no open-up, the demo name of slot 1.

This is the largest job of the round: about 30 files. The cheaper alternative, keeping the paper theatre as the first
load for now, would go against decision 6, item 4, and was not chosen.

**D. Reset, Centre and Ctrl (decisions 1 to 3)**
- `build/checks/S5-sizes.mjs` 332 measures every inspector button, by the name "fields, Reset, Centre". It still holds,
  because the buttons stay in the inspector, and it is listed because the row now also shows under Picture.
- No existing check drives a Ctrl drag, the inspector's Reset or its Centre. A Grep for `reset-layer`, `centre-layer`,
  `Reset`, `Centre` and Ctrl pointer drags found only S5-sizes 332. So no other check changes.

**E. Kavana and `CODE-MAP.md`**
- `CODE-MAP.md` checks 1, 2, 3 and 5 (step 5): their logic is unchanged, and they run on the new `CODE-MAP.md`, with 52
  units and 29 clauses.
- Check 4: the deleted video files leave its scope by themselves. The scope gains `app/tutorial.html` and
  `app/css/tutorial.css`, the latter through `app/css/*.css` already. That makes it stricter.
- Check 6: new literal lines, written after the round.
- The approval correction's check `grep -qE '^\s+src:\s+image' kavana/src/studio-sample.kav && echo …` must then print
  nothing. It proves gap f closed.

### 8.8 New checks

Each prints one `ok` or `FAIL` line per point and a last line `RESULT: n passed, m failed`, and exits 1 on any FAIL. A
point that cannot run prints `NOT RUN` and counts as not passed. The graphics checks run in hidden Chrome
(`build/tools/cdp.mjs`) after the D2R gate. Each check runs against the static server (`build/tools/static.mjs`), and
N5 also runs through `server.js` on its own port. Names are proposed.

- **N1** `build/checks/V01-ctrl-pan.mjs` (decision 1):
  - Ctrl + drag (CDP mouse events, modifiers 2) moves `view.pan` the way the pointer went, and leaves `view.rot` and
    `view.zoom` the same;
  - a plain drag still changes `view.rot` and not the pan;
  - with the Rotate tool, Ctrl + drag on a ring still turns the layer in 15-degree steps;
  - a Ctrl click on a sheet with no drag picks it.
- **N2 and N3** `build/checks/V01-centre-reset.mjs` (decisions 2 and 3). Open a picture of three or more layers, and
  record the start. Then:
  - move one layer, turn one, scale one, fade one, hide one, lock one, add one by hand, zoom, turn and Ctrl-slide;
  - **Centre**: the view equals the start, and every layer equals its state just before Centre;
  - change again, then **Reset**:
    - the view equals the start;
    - every start layer's `t` and `visible` equal the start;
    - the locked layer is still locked;
    - the added layer keeps its place;
    - the undo stack grew by one, labelled `Reset`, and one Undo brings back the state before Reset;
  - with no picture open both buttons sleep, and with a locked layer chosen they are awake.
- **N4** `build/checks/V01-no-video.mjs` (decision 4):
  - no Export item starts with `Video`;
  - `actions.showVideo` and `actions.exportVideo` are undefined;
  - `app/js/video.js` and `app/js/ui/dialog-video.js` do not exist;
  - a search of `app/js` for `dialog-video`, `video.js`, `Recording…`, `NO_VIDEO_WEB`, `NO_FFMPEG` and `VIDEO_MISSING`
    finds nothing.
- **N5** `build/checks/V01-browser-only.mjs` (decision 5, no server call):
  - the static part: `app/js` holds no `/api/` except `https://openrouter.ai/api/v1`, and none of `X-OpenRouter-Key`,
    `getStatus`, `envKey`, `openrouterEnv`, `gemini`, `ffmpeg`, `SERVER_LINE`, `ENV_LINE`, `calls.jsonl`,
    `start-studio`, `node server.js`;
  - the run: on the static server and through `server.js`, with CDP Fetch catching every request:
    - boot, open the key dialog, Check the key with a made-up key, open the call log, open a sample, and Generate with
      a fake answer;
    - zero requests go to any `api/` path of the page's own origin;
    - every Nano Banana 3 request goes to `https://openrouter.ai/…`, answered by the fake, never by the network;
    - the key dialog shows `DIRECT_LINE`, and the footer is the browser one;
    - the caps are `{ openrouter, browserKey, previous }`;
    - the line count of `logs/calls.jsonl` is unchanged, counted and never edited.
- **N6** `build/checks/V01-samples.mjs` (decision 6):
  - `SAMPLES` has one or more entries, each a `.jpg` in `app/samples/` that starts with the JPEG bytes `FF D8 FF`;
  - each opens as a new project with one layer, at its picture's size;
  - the dialog shows one card for each entry of `SAMPLES`, as many cards as entries, each an image of its own file;
  - `app/samples/thumbs/`, the removed files and `app/demo/` are gone;
  - `app/samples/` is under 4 MB;
  - the sha256 of `lighthouse-flat.jpg` is unchanged;
  - the first load shows one flat layer named for slot 1, with no open-up;
  - with a made-up key saved, Split is the primary button;
  - no request leaves the origin while a sample opens.
- **N7** `build/checks/V01-tutorial.mjs` (decision 7, and README):
  - `app/tutorial.html` loads with no console error, no script and no outside address;
  - it holds exactly six numbered steps;
  - every control a step names is found in the code: `Key`, `Check the key`, `Save`, `Samples…`, `Ctrl`, `Reset`,
    `Centre`, `Export`;
  - it links to the studio;
  - there are screenshots at 390 × 844 and 1440 × 900, with no sideways scroll;
  - the README links `app/tutorial.html`.
- **N8**, Kavana (shell lines, no browser):
  - `check --dir kavana` reports 0 errors, and `units` counts 52;
  - `src: image` is gone;
  - `var prices: CallPrices = {` is present;
  - RebuildButton's agent line names faded layers;
  - the SamplesDialog human line holds the owner's words exactly.
- **N9**, the IDE page:
  - `grep -n -i video kavana/kavana-ide-nb3.html` prints only the five library lines of R10;
  - the diff of the file deletes only video text;
  - the two copies are identical (`cmp`).
- **N10**, the copied examples (it replaces the decode check, and no check is deleted):
  - the sha256 of each file that J8 copied into `app/samples/` equals the sha256 of its source file found by J1b;
  - if no file was copied, N10 prints `NOT RUN: no candidates`, which counts as not run, never as passed.

### 8.9 Jobs

| Job | Who | What |
|---|---|---|
| J0 | Sonnet | Done: wrote `build/tools/decode-examples.mjs`, did not run it, and found that the log holds no pictures (R8). |
| J1 | Haiku | **Cancelled**: the log holds no pictures, so there is nothing to decode. |
| J1b | Haiku, read only | Search the user's folders for files of the twelve sizes of R8, and report the matches only. For each match, the JPEG start check (`FF D8 FF`): only a JPEG that passes is a candidate. Then the sha256 of `app/samples/lighthouse-flat.jpg` and of `build/checks/SMOKE-pics/01-generate.jpg`: same bytes or not. Nothing is copied or changed. |
| J2 | Sonnet | Delete `build/tools/decode-examples.mjs` (untracked). Look at slot 1 and confirm it. If J1b found JPEG candidates, look at each one with the image reader and pick up to three (R8). Write the name and note of every entry; then the Kavana change of 8.4. Report the old and new text of every changed line. Nothing is copied into `app/` in this job. |
| J3 | Haiku | Line ends (CRLF, no BOM), then `check`, `map`, `units`. Pass: 0 errors, 52 units. |
| J4 | Haiku | `review request` into `kavana/.kavana/review-request.md`. The f4 reply (Haiku a3cf78b522fb70a26) goes with it if saved. |
| J5 | main session | Start `kavana:kavana-reviewer` (Opus) on it. |
| J6 | Haiku | `review apply`, `review status` (pass: passed), `check` (0 errors, 0 waiting), `map`, `units`, `git status --short`. A blocked status stops the round. |
| J7 | this subagent | The approval: the exact code plan, file by file, the exact edits of the checks in 8.7, and the exact new checks in 8.8. |
| J8 | Sonnet, one owner per file | The code of 8.5, in about four jobs: stage, rig, main and inspector; API, key, store, dialogs, topbar and shell with the deletions; samples, the tutorial, CSS, the pictures that J2 picked, if any (copied, not rewritten, from where J1b found them) and `docs/SAMPLES.md`; the IDE page copies. |
| J9 | Sonnet, one owner per file | The check edits of 8.7 (with M-fixture), and N1 to N10. |
| J10 | Haiku | The D2R gate, then the checks one at a time, then `build\tools\stop-all.ps1`. |
| J11 and J12 | Sonnet, then Haiku | `CODE-MAP.md` brought to the new source, then its checks 1 to 6. |
| J13 | this subagent | The README (R11), the results here, and the handoff. |

There is no commit and no push in any job. The commit is the main session's call, and the push and `gh-pages` wait for
Ariel.

### 8.10 The features, in plain words (the test list)

1. Hold Ctrl and drag on the picture: it slides left, right, up and down, and it does not turn. A plain drag still turns
   it.
2. Centre, at the bottom of the side panel: the view goes back to how it was when you opened the picture, with the same
   zoom, angle and position. The layers stay where they are.
3. Reset, beside it: the view goes back as with Centre, and every layer goes back to how it was when you opened the
   picture: its place, turn, size, see-through and shown or hidden.
   - A layer made by Split goes back to where Split placed it.
   - A layer you added by hand keeps its place.
   - A locked layer also moves back, and only its lock stays on.
   - One Undo brings it all back.
4. The Export menu has no Video item.
5. The studio works in the browser only. It never talks to the studio server, also when you run it on your computer.
   You always add your own OpenRouter key, and the list of calls is the one kept in this browser.
6. Samples are Nano Banana 3 pictures: N for now (N is known after J1b and J2). Choosing one opens it as a new picture
   with one layer, ready for Split. The first visit shows the lighthouse picture.
   - A paid run for more samples needs Ariel's word, with the count and the size.
7. A tutorial page with six short steps: open the studio, add the key, open an example, move the view, Reset and Centre,
   export. The README links to it.
8. The README is called NB3 Studio V0.1.
9. The old Kavana IDE page no longer mentions the studio's video. The Kavana Video building block stays, because it
   belongs to Kavana.

Removed, for Ariel to see:
- video;
- the server mode of the page, with the use of the server's `.env` key, the server's call list and layered SVG through
  Google;
- the per-layer Centre;
- the inspector's per-layer Reset, which remains as Reset position in the layers menu;
- the samples Paper theatre, Lighthouse bay split, Night city, Under the sea and Desert caravan, with their thumbnails;
- the paper-theatre first load.

### 8.11 The readings, decided by the main session (22 Dec 2026)

The main session accepted all ten. Its words, with the place each one governs:
1. **Accepted.** Layers made by a split, and by "Try again", get their start when they land. Layers added by hand get
   no start (R2). Read literally, the studio's word "added" (Feature K) would have left split layers out, and Reset after
   a split would have put back no layer.
2. **Accepted.** Position includes depth (R4).
3. **Accepted.** A locked layer is put back too. Its lock stays (R4).
4. **Accepted.** Centre and Reset stop a running spin (R3).
5. **Accepted.** Reset and Centre stay in the inspector under both headings, with the tips of R5.
6. **Accepted.** `stage.renderStill` stays (R6).
7. **Accepted: M-fixture** (8.7, C2). The paper theatre file moves with `git mv` to
   `build/checks/fixtures/paper-theatre.svg`. The checks use it from there, and the product does not ship it.
8. **Accepted.** The IDE page's own Video webpart stays (R10). It is a Kavana building block, not part of NB3.
9. **Accepted.** Sonnet writes the four agent lines by hand (8.4).
10. **Accepted.** No builder credit on the tutorial (R9). Tutorial step 6 says the project file keeps the work (R9),
    because a browser can clear what it keeps: iPhone Safari does after 7 days. This reading also dropped the `100vh`
    fallbacks in `app.css`; that change came only from the rule of the removed 8.6, so it was withdrawn with it on
    22 Dec 2026, and `app.css` 7 and 396 stay as they are.

The same message corrected 8.10, items 3 and 9, and the 4 MB point (now in R8). Those corrections are written in place.

### 8.12 The approval (J7)

Time: 2026-12-22 (no clock was read). Model: Opus 5.5 (this subagent). Read, Grep and Glob only: no command, no check,
no `.env` file and no paid call. This section changes no other file.

**Approved.** The Kavana source is final for V0.1:
- the Stage 2 review says passed, with 2 open questions (f5 and f6, below);
- `check` reports 52 units, 0 errors and 0 waiting;
- every line of the nine `kavana/src` files ends in CRLF.

Taken in from the main session, 22 Dec 2026:
- **f5, Bring back.** It is an opening like Open: it calls `showDocument`, so it takes its own start, with no special
  case. The finding stays open for Ariel.
- **f6, the tutorial.** The studio has no link to the tutorial. The README and the Pages site link to it. The finding
  stays open for Ariel.
- **The slot-1 note** becomes `one layer, ready for Split` (today `1 layer, ready for Split`, `samples.js` 7).
- **Example 2.** `_v1/sample/presets/poster.png` is copied to `app/samples/example-2.jpg` with its bytes unchanged:
  565,314 bytes, sha256 `428606300852B5B2D7988DD1E8F49FE6C3D7323DC1CBA2FEADCEFDDE301333EC`. It is a JPEG (`FF D8 FF`)
  under a `.png` name. It gets no thumbnail, and no other picture is copied.
- **The tutorial** is `app/tutorial.html` with `app/css/tutorial.css` (R9, `tutorial.kav`).
- **The UI texts the code adds:** the sixth hint `Ctrl + drag:` `slide the view`; the tips
  `Back to the start: the view and the layers` and `Back to the start view`; the undo step `Reset`; the tutorial's
  texts (J8c).

**Ariel's word of 22 Dec 2026**, given during J7, removed 8.6 and every step that came from it (see 8.6 above). One
change of the plan came only from that section's rules: dropping the `100vh` fallbacks in `app.css` 7 and 396, with
`docs/DESIGN.md` 82 (8.11, reading 10). It is withdrawn: `app.css` 7 and 396 and `docs/DESIGN.md` stay as they are.
The tutorial uses no viewport unit at all.

Where this approval corrects the drafts of 8.5, 8.7 and 8.8, after reading the code:
1. **M-fixture.** 8.7 C2 opened the fixture with `actions.openFiles` and expected the name `paper-theatre` and the
   source `file`. The code gives the name `Paper theatre` (`import.js` 29-32 and 434-435) and the source `svg`. So a
   check that only needs the 13 layers on the table gets them as the work this browser brings back (**M4**: seed the
   session, then load). M4 builds the document as the old first load did: `docFromSvgText(text, 'Paper theatre')`,
   then `meta.source = 'demo'` (`main.js` 250-262). Where an opening itself is tested, the check opens the fixture
   with `actions.openFiles` (**M-open**). No test-only seam is added to the product.
2. **C1, S5-run 2142 and 2152.** `openSample` needs a sample id, so they use `example-2`, not the fixture.
3. **Reset's undo step.** 8.5 named one `replaceLayers` step. The approval uses the store's gesture form: `updateLayer`
   with `live: true` for each layer but the last, and a last call labelled `Reset` (`store.js` 264-289). It keeps the
   layer objects, the order and the choice, and the store pushes one undo entry that holds the state from before.
4. **N5's words.** `gemini` alone would match the model names in `direct.js` 8-9, so the words are `gemini:` and
   `caps.gemini`. A comment may not say `/api/` either, so the new `api.js` header and `direct.js` 240 avoid it.
5. **The name of an opened sample.** `topbar.kav`, the agent line of `opened`: "a sample gives its name in {samples}".
   Today `fetchSample` names the File after its file (`samples.js` 31), which gives `Lighthouse flat`. The File is
   named after the entry instead, so the picture and its layer take the entry's name.
6. **The harness's sample stubs** (`app/dev/ui-test.js` 155-158) point at the two real pictures, because a card now
   shows `s.file`, and a missing file would be a console error.
7. **The IDE page's second copy.** No git worktree is registered now: `.git/worktrees` does not exist (Glob, 22 Dec).
   The `kavana` branch's copy, which the README's IDE link shows, changes only by a commit on that branch. So J8d
   edits only `kavana/kavana-ide-nb3.html`. When the main session commits, after Ariel approves, it puts the same bytes
   in `kavana-ide-nb3.html` on the `kavana` branch. N9 proves that one edit serves both copies.

#### Part 1. The code, file by file (J8)

There are four Sonnet jobs, with one owner for each file. A job runs no command except the `git`, `cp`, `mkdir` and
`rmdir` lines given to it. Line numbers are today's, counted before any edit of the same file. Quoted text is exact.
Each file keeps its own line ends:
- CRLF: `app.css`, `main.js`, `inspector.js`, `samples.js`, `dialog-samples.js`, `api.js`, `direct.js`, `key.js`,
  `store.js`, `dialog-key.js`, `dialogs.js`, `topbar.js` and `shell.js`;
- LF: `stage.js` and `rig.js`;
- the two new files: LF, with no BOM.

**J8a (Sonnet): `app/js/stage/rig.js`, `app/js/stage/stage.js`, `app/js/main.js` and `app/js/ui/inspector.js`.**

`app/js/stage/rig.js` (R3 and R4: a glide to a given view):
- Before 364 (the JSDoc of `class Rig`), insert these two lines and a blank line:
  ```js
  /** Where the framing glide lands when no goal is given: pan 0,0 and zoom 1. */
  const HOME = Object.freeze({ zoom: 1, x: 0, y: 0 });
  ```
- 375 becomes `    this.framing = false; // pan and zoom glide to this.goal while true`. After it, insert
  `    this.goal = { ...HOME }; // where the framing glide lands (frame)`.
- After 540 (the end of `toPreset`), insert a blank line and:
  ```js
    /**
     * Glides (or jumps) to UI angles, as toPreset does for a preset; `landed` then holds exactly these angles.
     * @param {{x: number, y: number, z: number}} rot angles in degrees.
     * @param {boolean} instant true = jump.
     */
    toRot(rot, instant) {
      this.wx = 0;
      this.wy = 0;
      this.target = null;
      this.timed = null;
      this.asked = { x: rot.x, y: rot.y, z: rot.z };
      this.landed = null;
      const q = uiToQuat(this.asked, new THREE.Quaternion());
      if (instant) {
        this.Q.copy(q);
        this.landed = this.asked;
      } else this.target = q;
    }
  ```
- 542-555 (`frame`) become:
  ```js
    /**
     * Glides (or jumps) pan and zoom to a goal: by default pan 0,0 and zoom 1.
     * @param {boolean} instant true = jump.
     * @param {{zoom: number, x: number, y: number}} [goal] the zoom and the pan to land on.
     */
    frame(instant, goal = HOME) {
      this.goal = { zoom: clamp(goal.zoom, ZOOM_MIN, ZOOM_MAX), x: goal.x, y: goal.y };
      if (instant) {
        this.pan.x = this.goal.x;
        this.pan.y = this.goal.y;
        this.zoom = this.goal.zoom;
        this.framing = false;
      } else {
        this.framing = true;
      }
    }
  ```
- 604-616 (the framing step) become:
  ```js
      if (this.framing) {
        const G = this.goal;
        const a = instant ? 1 : 1 - Math.exp(-dt * 10);
        this.pan.x += (G.x - this.pan.x) * a;
        this.pan.y += (G.y - this.pan.y) * a;
        this.zoom = G.zoom * Math.exp(Math.log(this.zoom / G.zoom) * (1 - a));
        const near = Math.abs(this.pan.x - G.x) < 1e-5 && Math.abs(this.pan.y - G.y) < 1e-5
          && Math.abs(Math.log(this.zoom / G.zoom)) < 1e-4;
        if (instant || near) {
          this.pan.x = G.x;
          this.pan.y = G.y;
          this.zoom = G.zoom;
          this.framing = false;
        }
        changed = true;
      }
  ```
  With the default goal every number is today's, bit for bit, because `x - 0`, `x / 1` and `1 * x` are exact.

`app/js/stage/stage.js` (R1 and R3):
- After 124 (the end of `frame()`), insert a blank line and:
  ```js
    /**
     * Glides the view to an angle, a zoom and a slide, or jumps there under reduced motion (Centre and Reset).
     * Inertia and every glide stop first; the stretch, the lens and the switches stay as they are.
     * @param {{rot: {x: number, y: number, z: number}, zoom: number, pan: {x: number, y: number}}} v the view.
     */
    glideTo(v) {
      this.rig.cancelMotion();
      this.rig.toRot(v.rot, this.instant);
      this.rig.frame(this.instant, { zoom: v.zoom, x: v.pan.x, y: v.pan.y });
      this._rigChanged();
    }
  ```
- 194: `One deterministic frame for video.` becomes `One deterministic still frame (the stage tests use it).` The rest
  of the line stays.
- 836 becomes `      moved: false, pick: null, t0: now, ctrlClick: false,`.
- 844-845 (`      if (this._space) g.mode = 'pan';` and `      else if (e.shiftKey) {`) become:
  ```js
        if (this._space) g.mode = 'pan';
        else if (e.ctrlKey) {
          g.mode = 'pan'; // decision 1: Ctrl + drag slides the picture
          g.ctrlClick = true; // and a Ctrl click with no drag still picks, where the drag ends
        } else if (e.shiftKey) {
  ```
- 953: `(g.mode === 'orbit' || g.mode === 'layer')` becomes `(g.mode === 'orbit' || g.mode === 'layer' || g.ctrlClick)`.

`app/js/main.js` (R2 to R8):
- After 7, insert `import { PRESETS } from './stage/rig.js';`.
- 9 becomes `import { docFromFiles, docFromImageDataURL, layersFromFiles } from './io/import.js';`.
- 12 becomes `import { requestLog, checkKey } from './nb3/api.js';`.
- 17-18 become:
  ```js
  const DEMO = SAMPLES[0]; // the demo is the first example of the samples (shell.kav, SessionKeeper)
  const DEMO_NAME = DEMO.name;
  ```
- 22 (`VIDEO_MISSING`) is deleted.
- After 202 (`  store.setDoc(doc);`), insert
  `  takeStart(doc, FLAT_START); // R2: an opening comes to rest straight on; showDocument sets the open-up's view`.
- After 241 (`let lastSplit = null;`), insert a blank line and:
  ```js
  // ---------------------------------------------------------------- the start (Centre and Reset, R2)

  /** The view and the layers of the picture as it was opened in this visit: Centre and Reset go back to them. */
  const start = { view: null, layers: new Map() };

  /** Where an opening with one visible layer comes to rest (flatView): straight on, zoom 1, no slide. */
  const FLAT_START = Object.freeze({ rot: { x: 0, y: 0, z: 0 }, zoom: 1, pan: { x: 0, y: 0 } });

  /** Where the open-up comes to rest (stage.playOpen): the three-quarter angle, zoom 1, no slide. */
  function openedView() {
    const [x, y, z] = PRESETS.threeQuarter;
    return { rot: { x, y, z }, zoom: 1, pan: { x: 0, y: 0 } };
  }

  /** The start of a picture that has just taken the table: the view it aims at, and every layer as it lands. */
  function takeStart(doc, view) {
    start.view = { rot: { ...view.rot }, zoom: view.zoom, pan: { ...view.pan } };
    start.layers = new Map(doc.layers.map((l) => [l.id, { t: { ...l.t }, visible: l.visible }]));
  }

  /** Gives a start to the layers a split or a retry makes, as they land; a layer that has one keeps it. */
  function addStart(ids) {
    for (const id of ids) {
      const l = store.layer(id);
      if (l && !start.layers.has(id)) start.layers.set(id, { t: { ...l.t }, visible: l.visible });
    }
  }
  ```
- 244-248 (`showDocument`) become:
  ```js
  async function showDocument(doc, message, kind, opts) {
    await replaceDocument(doc, message, kind, opts);
    const n = visibleCount();
    if (n >= 2) {
      start.view = openedView(); // R2: the open-up comes to rest at three-quarter
      stage.playOpen({ stretch: openStretch(n) }).catch(() => {});
    }
  }
  ```
- 250-262 (`fetchDemo`) become:
  ```js
  async function fetchDemo() {
    let file;
    try {
      file = await fetchSample(DEMO.id);
    } catch {
      throw new Error('The demo picture could not be loaded.');
    }
    const doc = await docFromFiles([file]);
    doc.meta.source = 'demo';
    return doc;
  }
  ```
- 310-314 become:
  ```js
  /** Recomputes the key flags of the capabilities: `openrouter` is true when this browser holds a usable key. */
  function syncKeyCaps() {
    const browserKey = looksLikeKey(getKey());
    store.setCaps({ browserKey, openrouter: browserKey });
  }
  ```
- 366-369 become the three lines `  keyInfo() {`, `    return { stored: maskKey(getKey()) };` and `  },`.
- 425-427 (`showVideo`) are deleted.
- After 477 (`      addBase(doc, result.layers.map((l) => l.id));`), insert
  `      addStart(result.layers.map((l) => l.id)); // the layers a split makes get their start as they land`.
- After 556 (`        addBase(doc, newIds);`), insert `        addStart(newIds);`.
- 642-668 (`exportVideo`) are deleted, with the blank line after them.
- After 687 (the end of the `frame()` action), insert:
  ```js
    /** Centre (R3): the view glides back to the start; no layer moves, and it is no undo step. */
    centre() {
      if (!store.state.doc || !start.view) return;
      if (store.state.view.spin) store.setView({ spin: false });
      stage.glideTo(start.view);
    },
    /** Reset (R4): Centre, then every layer that has a start goes back to it, in one undo step named Reset. */
    reset() {
      const doc = store.state.doc;
      if (!doc || !start.view) return;
      endNudge();
      actions.centre();
      const back = doc.layers.filter((l) => {
        const s = start.layers.get(l.id);
        return s && (l.visible !== s.visible || Object.keys(s.t).some((k) => l.t[k] !== s.t[k]));
      });
      back.forEach((l, i) => {
        const s = start.layers.get(l.id);
        const opts = i === back.length - 1 ? { label: 'Reset' } : { live: true };
        store.updateLayer(l.id, { t: { ...s.t }, visible: s.visible }, opts);
      });
    },
  ```
- After 897 (`      store.setDoc(session.doc);`), insert
  `      takeStart(session.doc, store.state.view); // R2: the work this browser brings back starts as it came back`.
- After 904 (`    store.setDoc(demo);`), insert `    takeStart(demo, FLAT_START);`.
- After 914 (`  if (!doc || visibleCount() < 2) return;`), insert
  `  start.view = openedView(); // R2: the intro's open-up is where this picture comes to rest`.
- 984-992 (the `getStatus()` block) become one line:
  `  syncKeyCaps(); // browser only (decision 5): the key flags come from this browser`.

`app/js/ui/inspector.js` (R5 and the sixth hint):
- 5 (`import { T0 } from '../model.js';`) is deleted. `roundTo` stays imported (47, 62).
- After 10 (`  ['Right-drag:', 'slide the view'],`), insert `  ['Ctrl + drag:', 'slide the view'],`. The order is
  the order of `panels.kav`, InspectorPanel.
- 19 becomes ` * @param {{store: object, actions: object}} args.ctx the shell context.`, and 23 becomes
  `  const { store, actions } = ctx;`.
- 88-105 become:
  ```js
    const btnReset = h('button', {
      class: 'btn', type: 'button', 'data-act': 'reset', tip: 'Back to the start: the view and the layers',
    }, 'Reset');
    const btnCentre = h('button', { class: 'btn', type: 'button', 'data-act': 'centre', tip: 'Back to the start view' },
      'Centre');
    onPress(btnReset, () => actions.reset());
    onPress(btnCentre, () => actions.centre());
    // Reset and Centre stand under either heading (R5): refresh() moves this row into the body that is shown
    const actionsRow = h('div', { class: 'insp-actions' }, btnReset, btnCentre);
  ```
- 114-115 become one line, `    irow('Opacity', 'irow__fields--one', fields.opacity.el));`.
- After 132 (`    pictureBody.hidden = Boolean(layer);`), insert:
  ```js
      const host = layer ? layerBody : pictureBody;
      if (actionsRow.parentNode !== host) host.append(actionsRow);
      setDisabled(btnReset, !doc);
      setDisabled(btnCentre, !doc);
  ```
- 147-148 (`setDisabled(btnReset, locked);` and `setDisabled(btnCentre, locked);`) are deleted.
- `app.css` 382-383 (`.insp-actions`) has no scope, so the row looks the same under Picture. No CSS change.

**J8b (Sonnet): `app/js/nb3/api.js`, `app/js/nb3/direct.js`, `app/js/nb3/key.js`, `app/js/store.js`,
`app/js/ui/dialog-key.js`, `app/js/ui/dialogs.js`, `app/js/ui/topbar.js` and `app/js/ui/shell.js`, and it deletes
`app/js/video.js` and `app/js/ui/dialog-video.js`.**

`app/js/nb3/api.js` (R7):
- 1-3 become:
  ```js
  // api.js — the calls to Nano Banana 3 and the call log (NB3.md §2). The page talks to openrouter.ai itself through
  // direct.js, with the key saved in this browser (key.js, docs/KEY.md §3, §4). There is no server mode: the page
  // never calls the studio server.
  ```
- 4 (`import { getKey } …`) is deleted. 5 becomes
  `import { directImage, directDetect, directKey, directLog } from './direct.js';`.
- 7 (`DOWN`), 9 (`KEY_HEADER`) and 11 (`MODE`) are deleted, with one of the blank lines around 11. 8 (`STOPPED`) and
  13-15 (`stoppedError`) stay.
- 17-122 are deleted: `call`, `compact`, `DIRECT_STATUS`, `RETRY_MS`, `isStudio`, `probeStatus`, `mode`, `getStatus`
  and `ensureMode`. One blank line stays between `stoppedError` and the JSDoc of `checkKey`.
- `checkKey`: 125-126 of its JSDoc become these two lines, and its body (131-142) becomes the two lines after them:
  ```js
   * Asks OpenRouter about a key: GET https://openrouter.ai/api/v1/key, through direct.js.
   * It is free: it makes no picture. Rejects with an Error whose message is a sentence.
  ```
  ```js
    const given = typeof key === 'string' && key.trim() ? key.trim() : undefined;
    return directKey(given);
  ```
- `requestImage`: 159-161 become one line,
  `  const j = await directImage({ prompt, aspect, size, images, background, purpose, signal });`.
  Its other lines stay, the aborted test and the return shape (158, 162) among them.
- `requestDetect`: 175-177 become `  const j = await directDetect({ image, max, signal });`. 174 and 178 stay.
- 181-196 (`requestSvgLayers` with its JSDoc and the blank line after it) are deleted.
- `requestLog`: 198 becomes
  ` * Reads this browser's list of past calls and what they cost (direct.js keeps the last 200).`,
  and 203-205 become `  return directLog(tail);`.
- Every other JSDoc line stays as it is.

`app/js/nb3/direct.js` (R7):
- 1-3 become:
  ```js
  // direct.js — the page talks to openrouter.ai itself, with the key from key.js (docs/KEY.md section 4). It is the
  // only route: the page has no server mode. Every payload, prompt and sentence below is a copy of server.js, which
  // still serves the page; the comment on each names the server function it mirrors. Keep them in step.
  ```
  4 (the CORS line) stays.
- 21 becomes `export const COULD_NOT_REACH = 'The browser could not reach openrouter.ai. Check your connection.';`.
- 22 (`NO_SVG`) is deleted.
- 235-238 (`directSvgLayers` with its comment) are deleted, with the blank line after them.
- 240 becomes:
  ```js
  /**
   * GET /key on OpenRouter (free). Answers { ok, source, label, limit, limitRemaining, usage, isFreeTier }, the shape
   * that checkKey returns; `key` defaults to the stored one.
   */
  ```

`app/js/nb3/key.js` (R7, the comment only): 2-3 become:
```js
// The key lives in this browser's localStorage and nowhere else; direct.js sends it straight to openrouter.ai, in
// the Authorization header of each call.
```

`app/js/store.js` (R7):
- 45 becomes `    caps: { openrouter: false, browserKey: false, previous: null },`.
- 503 becomes
  `     * @param {{openrouter?: boolean, browserKey?: boolean, previous?: string|null}} patch flags to set.`.

`app/js/ui/dialog-key.js` (R7):
- 7 (`SERVER_LINE`) and 9 (`ENV_LINE`) are deleted.
- 40 becomes `    const info = typeof actions.keyInfo === 'function' ? actions.keyInfo() : { stored: '' };`.
- 41 becomes `    const st = { stored: info.stored || '', value: '', busy: '', error: '', good: '' };`.
- 69 becomes `        h('p', { class: 'dlg-intro' }, DIRECT_LINE),`, and 71 (the `.env` note) is deleted.

`app/js/ui/dialogs.js` (R6 and R7):
- In 1, `video, ` is deleted from the list `{ generate, split, rebuild, video, shortcuts, log, key, samples }`.
- 2 becomes `// Generate, Shortcuts and the call log live here; Split, Rebuild, Key and Samples have their own files.`.
- 11 (`import { createVideo } …`) is deleted.
- 180-181 become:
  ```js
        h('p', { class: 'log__foot' }, 'All time ' + money(data ? data.total : 0)
          + '. Calls made from this page are kept in this browser (the last 200).'),
  ```
- In 212 (the `@returns` type), `video: object, ` is deleted.
- 221 (`    video: createVideo(e),`) is deleted.

`app/js/ui/topbar.js` (R6): 8 (`NO_FFMPEG`), 9 (`NO_VIDEO_WEB`), 157 (`const ffmpeg = …`), 169 (the separator) and 170
(the Video item) are deleted. `Project file` is then the last item of the Export menu.

`app/js/ui/shell.js` (R6): in 23 (the `dialogs:` type), `video: object, ` is deleted.

Deleted, from `<repo>` in Git Bash: `git rm -q app/js/video.js app/js/ui/dialog-video.js`. If `git rm` refuses,
J8b stops and reports. Nothing else in `app/js` imports them: `main.js` 646 goes in J8a, and `dialogs.js` 11 in this
job. The dev pages and the checks that still import `video.js` are P3 (8.7 A).

**J8c (Sonnet): `app/js/io/samples.js`, `app/js/ui/dialog-samples.js`, `app/css/app.css`, `app/tutorial.html` (new),
`app/css/tutorial.css` (new) and `docs/SAMPLES.md`, and the files of `app/samples/` and `app/demo/`.**

First its commands, from `<repo>` in Git Bash, in this order:
```bash
cp _v1/sample/presets/poster.png app/samples/example-2.jpg
git rm -q app/samples/lighthouse-layers.nb3.json app/samples/night-city.svg app/samples/under-the-sea.svg \
  app/samples/desert-caravan.svg
git rm -q -r app/samples/thumbs
mkdir -p build/checks/fixtures
git mv app/demo/paper-theatre.svg build/checks/fixtures/paper-theatre.svg
rmdir app/demo 2>/dev/null; test -e app/demo && echo "app/demo still there" || echo "app/demo gone"
```
The last line must print `app/demo gone`. If a `git` line refuses, J8c stops and reports. `cp` keeps the bytes, and N10
proves it. `build/tools/make-samples.mjs` is not run.

`app/js/io/samples.js` (R8, the slot-1 note, example 2, correction 5):
- 3 becomes `/** @type {{id: string, name: string, note: string, file: string}[]} */`.
- 5-10 become the two entries of `studio-sample.kav` 9-10:
  ```js
    {
      id: 'lighthouse-flat', name: 'Lighthouse bay, one picture', note: 'one layer, ready for Split',
      file: './samples/lighthouse-flat.jpg',
    },
    {
      id: 'example-2', name: 'Jazz poster with a saxophone',
      note: 'A saxophone, the Eiffel Tower and the title Paris Jazz 2026; one layer, ready for Split',
      file: './samples/example-2.jpg',
    },
  ```
- 31-33 become:
  ```js
    const ext = (s.file.split('.').pop() || '').toLowerCase();
    // the File is named after the entry, so the picture and its layer take the entry's name (topbar.kav, opened)
    return new File([blob], s.name + '.' + ext, { type: TYPES[ext] || blob.type || 'application/octet-stream' });
  ```
  `import.js` 25-32 turn `Lighthouse bay, one picture.jpg` back into `Lighthouse bay, one picture`.

`app/js/ui/dialog-samples.js` (R8): 15 becomes
`    const thumb = h('img', { class: 'samples__thumb', src: s.file, alt: '', loading: 'lazy', draggable: 'false' });`.

`app/css/app.css` (R6 and R8):
- 425-426 become these four lines:
  ```css
  /* samples dialog (ui/dialog-samples.js, docs/SAMPLES.md): one card for each sample, laid out to suit one card or
     more; the card shows the picture itself, scaled to fit, at a whole-pixel height */
  .samples { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 340px)); justify-content: center;
    gap: 12px; }
  ```
- In 431, `height: 134px;` becomes `height: 180px;`, and `object-fit: cover;` becomes `object-fit: contain;`.
- 435-436 (the two `@media` rules of `.samples`) are deleted.
- 497-513 (the classes that only `dialog-video.js` uses: `.radios`, `.radio*`, `.frames`, `.bar`, `.bar__fill`,
  `.vid-wrap`, `.vid`, `.saved*`) are deleted, with the blank line 514. One blank line stays before `.pop--log`.
- 7 and 396 do not change (the withdrawn point above).

`app/tutorial.html` (new; R9, `tutorial.kav`). UTF-8, LF, no BOM, no script and no outside address:
```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>NB3 Studio tutorial</title>
LINE 8 OF app/index.html, COPIED BYTE FOR BYTE (the inline icon)
<link rel="stylesheet" href="./css/tokens.css">
<link rel="stylesheet" href="./css/tutorial.css">
</head>
<body>
<main class="tut">
  <header class="tut__head">
    <h1 class="tut__title">NB3 Studio tutorial</h1>
    <a href="./">Open the studio</a>
  </header>
  <ol class="tut__steps">
    <li class="tut__step">
      <h2><a href="./">Open the studio</a></h2>
      <p>STEP TEXT 1</p>
    </li>
    (steps 2 to 6 the same, each with its heading as plain text)
  </ol>
</main>
</body>
</html>
```
The six headings and step texts:

| Step | `h2` | `p` |
|---|---|---|
| 1 | `Open the studio` (the link `./`) | `The first visit shows a flat Nano Banana 3 picture, and later visits bring back what this browser kept.` |
| 2 | `Add your key` | `The Key button in the top bar (yellow while no usable key is saved), paste the OpenRouter key, Check the key (free), Save. The key stays in this browser.` |
| 3 | `Open an example` | `Open ▾, then Samples…, then a card. It opens as a new project with one layer, ready for Split.` |
| 4 | `Move the view` | `Drag to turn, the wheel to zoom, Ctrl + drag to slide left, right, up and down.` |
| 5 | `Reset and Centre` | `At the bottom of the side panel: Centre takes the view back to how it stood when you opened the picture. Reset does that too, and puts back the layers you moved, turned, resized, faded or hid.` |
| 6 | `Export` | `Export ▾ saves the view or the flat picture as PNG, the layers as one SVG, or the whole project as a file. Everything is a download to this computer, and the project file keeps your work outside this browser.` |

The page has no footer and no credit: no Kavana, no Claude and no "Built with".

`app/css/tutorial.css` (new; LF, no BOM). Only tokens of `tokens.css`, and no viewport unit:
```css
/* tutorial.css: the tutorial page (tutorial.html), one dark column in the studio's tokens. */
*, *::before, *::after { box-sizing: border-box; }
html, body { margin: 0; background: var(--c-bg); color: var(--c-text); }
body { font: 430 15px/24px var(--font); }
.tut { max-width: 720px; margin: 0 auto; padding: 40px 20px 56px; }
.tut__head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between;
  gap: 8px 24px; padding-bottom: 20px; border-bottom: 1px solid var(--c-line); }
.tut__title { margin: 0; font-size: 26px; line-height: 32px; font-weight: 700; }
.tut a { color: var(--c-accent); text-decoration: underline; text-underline-offset: 3px; }
.tut a:hover { color: var(--c-accent-press); }
.tut a:focus-visible { outline: 2px solid var(--c-accent); outline-offset: 2px; border-radius: 2px; }
.tut__steps { margin: 28px 0 0; padding-left: 28px; }
.tut__step { margin-top: 24px; padding-left: 6px; }
.tut__step::marker { color: var(--c-accent); font-weight: 700; }
.tut__step h2 { margin: 0; font-size: 17px; line-height: 28px; font-weight: 650; }
.tut__step p { margin: 4px 0 0; color: var(--c-text-2); }
```

`docs/SAMPLES.md` is written again (plain English, no local path):
- a sample is a flat picture made by Nano Banana 3: a JPEG in `app/samples/` that opens as a new project with one layer;
- the list lives in `app/js/io/samples.js` and in `kavana/src/studio-sample.kav` (`var samples`), and the two stay the
  same; the first entry is the demo, which the first visit opens;
- a table of the two entries: id, name, note, file, bytes, and where the picture came from (`lighthouse-flat.jpg` as it
  was; `example-2.jpg` copied from `_v1/sample/presets/poster.png`);
- the rules: no thumbnails (a card shows the picture scaled to fit); all pictures together under 4 MB; a picture is
  copied, never re-encoded; a new picture is a paid call and needs Ariel's word;
- removed on 22 Dec 2026: the five other samples and the six thumbnails. The paper theatre now lives at
  `build/checks/fixtures/paper-theatre.svg`, for the checks only.

**J8d (Sonnet): `kavana/kavana-ide-nb3.html` only** (R10, correction 7). Its five edits, by today's lines:
- 6426 (`VideoDialog()`) is deleted;
- in 6510 (ExportMenu), the clause from `, and Video of a move… opens the record dialog;` to the end of its tip
  (`…needs the studio on this computer`) is deleted;
- in 6588 (BusyChip), `Recording… and` is deleted, and the list keeps its `and`;
- in 6592 (Toasts), `when a video is not installed,` is deleted;
- 6658-6660 (the `webpart VideoDialog() {…}` block) are deleted, with the blank line 6661.

582, 835-837 and 6205 stay: they are the IDE's own Video building block (8.11, reading 8). The CSS comment
"v0.2: agent chip, …" stays too. The file keeps its line ends. The `kavana` branch's copy is the main session's step at
the commit (correction 7).

#### Part 2. The check edits and the new checks (J9)

There are four Sonnet jobs, with one owner for each file. Each job reads every file before it edits it, and reports
each changed line, old and new. A check is never deleted or loosened. P1, P2 and P3 are the rules of 8.2. An edited
check that has P3 points ends with `RESULT: n passed, m failed, k not run`, and a `NOT RUN` point never counts as
passed. Each job also reports, for every check it edits, its number of points before and after.

The shared names come first. J9a writes them, and the other jobs import them as written here.

`build/checks/fixture-lib.mjs` (new, J9a; it imports no product code):
- `FIXTURE_PATH`: `build/checks/fixtures/paper-theatre.svg`, found from `import.meta.url`;
- `FIXTURE_NAME = 'Paper theatre'`, and `FIXTURE_TEXT`, the file read once with `fs.readFileSync(FIXTURE_PATH, 'utf8')`;
- `FLAT_VIEW = { stretch: 0, rot: { x: 0, y: 0, z: 0 }, zoom: 1, pan: { x: 0, y: 0 } }`;
- `fixtureUrl(url)`: the same URL without its `fresh` and `demo` parameters;
- `navigateFresh(b, url, timeout = 20000)`: the steps of `navigate` in S5-run 77-88, so that a check never reads the
  page it is leaving. When the page is already at that address (the hash aside), it goes to `about:blank` first; it
  sets `window.__stale = true`, sends `Page.navigate`, waits for `!window.__stale && document.readyState ===
  "complete"`, then for `document.body.dataset.ready === "1"`. (`b.goto` of `cdp.mjs` does not do this, so the fixture
  helpers never use it.)
- `seedFixture(b, url, view = FLAT_VIEW)` (M4):
  1. `navigateFresh` to the same path with the query `?fresh=1&stretch=0` and no hash. That page is in debug mode
     (`stretch` is a state parameter, `main.js` 25 and 46), so it never saves (`main.js` 274-285);
  2. in the page, import `js/io/import.js` and `js/io/persist.js` with `new URL(…, document.baseURI)`;
  3. build `docFromSvgText(FIXTURE_TEXT, 'Paper theatre')` and set `meta.source = 'demo'`;
  4. save it with `saveSession(doc, { ...store.state.view, ...view, spin: false })`;
  5. throw `fixture: expected 13 layers, got N` unless the document has 13 layers;
- `openFixture(b, url)`: `seedFixture(b, url)`, then `navigateFresh(b, fixtureUrl(url))`, then throw unless 13 layers
  are on the table. The page brings the fixture back as saved work, flat, with no intro (`main.js` 890-899, 1016);
- `openFixtureFile(b, { wait = true } = {})` (M-open): in the page, `actions.openFiles([new File([FIXTURE_TEXT],
  'paper-theatre.svg', { type: 'image/svg+xml' })])`. With `wait: true` it awaits the call and throws unless 13 layers
  are then on the table; with `wait: false` it starts the call and returns at once, for a check that samples the
  open-up while it runs (S5-run 1.3 to 1.7b). The open-up starts by itself (`showDocument`);
- `injectFixture(b)`: `Page.addScriptToEvaluateOnNewDocument` with `window.__FIXTURE_SVG = <FIXTURE_TEXT as JSON>;`,
  for the pages that read the fixture themselves.

**J9a (Sonnet): `build/checks/fixture-lib.mjs` (new), `build/checks/S5-lib.mjs`, `build/checks/S5-run.mjs`,
`build/checks/S5-sizes.mjs` and `build/checks/V01-centre-reset.mjs` (new, N2 and N3).**

`build/checks/S5-lib.mjs`, the in-page fake (8.7 B):
- It answers what the page now calls, in OpenRouter's shapes, and never lets those requests reach the network:
  - POST `https://openrouter.ai/api/v1/images` answers
    `{ data: [{ b64_json, media_type: 'image/png' }], usage: { cost } }`, with the picture that `answerImage` draws
    today and its cost;
  - POST `https://openrouter.ai/api/v1/chat/completions` answers `{ choices: [{ message: { content } }],
    usage: { cost: 0.002 } }`, where `content` is the JSON text of `{ parts: PARTS, background: 'sky and hills' }`;
  - GET `https://openrouter.ai/api/v1/key` answers
    `{ data: { label: 'S5 fake key', limit: null, limit_remaining: null, usage: 0, is_free_tier: false } }`;
  - any other `https://openrouter.ai/` request, and a POST to `/api/image`, `/api/detect` or `/api/svg-layers` on the
    page's origin, answers 500 `The check refuses this route.` and is listed in `window.__fake.refused`.
- The body is read the new way: the images are `input_references[].image_url.url`, the aspect is `aspect_ratio`, the
  size is `resolution`, and the background is `background`.
- `direct.js` sends no purpose, so the fake infers it: no images means `generate`; a prompt holding
  `Keep only one thing: ` means `cutout`; a prompt holding `Remove these things completely: ` means `plate`
  (`pipeline.js` 110, 121, 132); any other means `rebuild`. The part comes from the prompt as today (`partOf`).
- The log and `calls` keep their fields. `route` stays `/api/image` or `/api/detect` as the name of the call's kind
  (P1). `keyHeader` holds the Bearer value of the `Authorization` header, and a new field `url` holds the address.
- A rule answers by its status in OpenRouter's error shape `{ error: { message } }`. `direct.js` 34-42 then makes the
  same sentences that the server made:

  | Rule status | The fake answers | Upstream message |
  |---|---|---|
  | 401 | 401 | empty |
  | 402 | 402 | empty |
  | 403 | 403 | `This model is not available for the account.` |
  | 429 | 429 | empty |
  | 502 | 500 | `Provider returned error` |

- The demo-failure rule (453) matches `/\/samples\/lighthouse-flat\.jpg$/` in place of the paper theatre.
- The `/api/status` fake (456-463) goes. In its place, `Storage.prototype.getItem` is wrapped once, and lazily: for the
  key `nb3.openrouterKey` it returns `FAKE_KEY` only while `window.__fake.opts.statusKey === true` and nothing is
  stored. Then a section that installs `statusKey: 'none'` or `false` later still gets no key.
- `export const FAKE_KEY = 'sk-or-v1-S5FAKEKEY0123456789abcdef0123';`.
- 1-3 and 500-503 (its comments) say what it fakes now. 76 (Node reads the server's `/api/status`) stays.

`build/checks/S5-run.mjs`:
- `load(query = 'fresh=1&nointro=1')` (94-98) becomes `openFixture(b, base + '/?' + query)`, then `settle()` (M4).
  Every caller keeps its query.
- s1 (274-319) becomes two parts on one page:
  - Part A, `/?fresh=1` as today. 1.1 is unchanged. 1.2 becomes
    `st.n === 1 && st.name === 'Lighthouse bay, one picture'`. A new 1.2b: for 2 s after ready, every sample has
    stretch 0 and rot 0,0,0, and `doc.meta.source === 'demo'`. 1.8 to 1.12 are unchanged. Then shot
    `01-first-screen`.
  - Part B: `openFixtureFile(b, { wait: false })`, then the same sampler as today until the open-up has ended. 1.3 to
    1.7b and 1.13 are unchanged, timed from that call. Then shot `01b-open-up`.
- s2 (321-353) is unchanged: the autosave keeps the fixture that Part B opened.
- 1065: `dropFiles([FIXTURE_PATH], 500, 400)`. 1150: `load('fresh=1&nointro=1&demo=1')` stays.
- s11: 11.1 and 11.2 are unchanged. 11.7 becomes
  `stD.n === 1 && stD.name === 'Lighthouse bay, one picture' && stD.stretch === 0`. 11.8 is unchanged.
- s13: 13.1 becomes "no Export item starts with `Video`" (P2). 13.2 to 13.5 print
  `NOT RUN: removed in V0.1 (decision 4)` (P3), and their code stays.
- s14: 14.10 expects 1 layer named `Lighthouse bay, one picture`, `meta.source === 'demo'`, and the layer visible.
  14.11 becomes two points:
  - 14.11a: the first load under reduced motion is 1 layer with stretch 0 and rot 0,0,0;
  - 14.11b: `openFixtureFile` under reduced motion has, after two frames, the stretch `openStretchRef(13)` and rot
    -14,-38,0.
- s17:
  - 17.0, 17.3 and 17.9 expect `Object.keys(caps).sort()` to equal `['browserKey', 'openrouter', 'previous']`, with
    `openrouter` and `browserKey` as each point expects today;
  - 17.4 expects the logged call to have `url === 'https://openrouter.ai/api/v1/images'`, `route === '/api/image'` and
    `keyHeader === KEY_GOOD`;
  - 17.7 always runs, with its `NOT RUN` branch (2031-2036) gone;
  - 17.10 is unchanged;
  - the two allowed console patterns (2073-2078) are deleted (stricter).
- s18: 18.2 expects `ids.length >= 1`, and the card ids to equal the ids of `listSamples()`. 2098 clicks
  `[data-sample="lighthouse-flat"]`. 18.3 expects 1 layer. 18.4 is unchanged.
- s19: 2142 calls `openSample('example-2')`. 2152 clicks `[data-sample="example-2"]`. 19.3 expects
  `cardsOff.length === listSamples().length`.
- The other failure rules (1301, 1790-1933, 2291, 2354) keep their route, purpose, part, status, sentence and delay.
- The name of 10.17 says "this browser's records". The titles at 2479, 2491, 2495 and 2496 drop the removed things.
  2507 becomes `hooks.statusKey = true;`.
- Expected: `RESULT: 374 passed, 0 failed, 4 not run` (376, plus 1.2b and 14.11b, less the four of 13.2 to 13.5).

`build/checks/S5-sizes.mjs`:
- 287: `openFixture(b, base + '/?fresh=1')`, then `actions.playOpen()`, then wait until `stage.rig.busy` is false. 291
  is unchanged.
- 391: `openFixture(b, base + '/?fresh=1&nointro=1')`.
- 393-401 (the Video dialog) print `NOT RUN: removed in V0.1 (decision 4)` in place of the one `dialogFit` point
  (P3). That point runs once for each of the two sizes (18), so 2 points are not run.
- 418: `installHooks(b, { statusKey: true })`. 437 adds `, k not run`.
- Expected: `RESULT (sizes): 107 passed, 0 failed, 2 not run`.

`build/checks/V01-centre-reset.mjs` (new; N2 and N3). Static server 4578, hidden Chrome. Each point prints `ok` or
`FAIL`:
1. `#inspector [data-act="reset"]` reads `Reset` with `data-tip` `Back to the start: the view and the layers`;
   `#inspector [data-act="centre"]` reads `Centre` with `data-tip` `Back to the start view`; and no
   `[data-act="reset-layer"]` or `[data-act="centre-layer"]` is left.
2. The `.insp-actions` row is inside the shown body, with a box larger than zero, both with no layer chosen (Picture)
   and with a layer chosen (Layer).
3. The hints read, in order: `Drag: turn the deck`, `Shift + drag: roll it`, `Right-drag: slide the view`,
   `Ctrl + drag: slide the view`, `Scroll: zoom`, `Click a part: select its layer`.
4. After `store.setDoc(null)`, both buttons have `aria-disabled="true"`. With a picture, neither has it, and neither
   has it while a locked layer is chosen.
5. Centre after an opening of 13 layers: `openFixture(b, BASE + '/?nointro=1')`, then `openFixtureFile(b)`, and wait
   for the open-up. Then change the view with a real Ctrl drag, a wheel zoom and a plain drag, and turn Spin on. Click
   Centre and wait until `stage.rig.busy` is false. Then the view is rot -14,-38,0, zoom 1 and pan 0,0, exactly;
   Spin is off; the stretch, every layer's `t` and `visible`, and the undo label are as before the click.
6. Centre after a one-layer opening (`actions.openSample(actions.listSamples()[0].id)`), after a view change: rot
   0,0,0, zoom 1, pan 0,0.
7. Centre after the page brings work back: `seedFixture` with the view rot 10,20,0, zoom 1.5 and pan 12,-8, then
   `navigateFresh` to `/?nointro=1`, then change the view and click Centre: the view is that saved view again.
8. Reset after `openFixtureFile`, with the start recorded once the open-up has settled:
   - layer 1 moved (`t.x + 40`, `t.z + 5`), layer 2 turned (`t.ry = 20`) and scaled (`sx = sy = 1.3`), layer 3 faded
     (`opacity 0.5`), layer 4 hidden, and layer 5 moved (`t.y + 30`) and then locked;
   - one layer added by hand (`actions.addLayerFiles` with a 16 × 16 PNG made in the page) and moved (`t.x + 15`);
   - the view changed, and layer 2 chosen;
   - then Reset: the view is the start; layers 1 to 5 have their start `t` and `visible`; layer 5 is still locked; the
     added layer keeps its moved place; layer 2 is still chosen.
9. The last `history` payload after Reset has `undoLabel === 'Reset'`. After one `actions.undo()`, it holds the label
   it had before Reset.
10. That one Undo puts layers 1 to 5 and the added layer back as they were just before Reset (`t`, `visible`,
    `locked`), and the view stays where Reset left it.
11. A split's layers get their start (8.11, reading 1). With `installHooks(b, { statusKey: true })` (S5-lib), open
    `lighthouse-flat`, and run `actions.split({ parts, size: '1K', cutout: 'auto' })` with the three parts of S5-run
    2452. Move one cut-out (`t.x + 30`), then Reset: the cut-out is where the split placed it, and the view is rot
    0,0,0 (the opening had one layer).
12. Bring back takes its own start (f5). `openFixtureFile`, move layer 1 (`t.x + 50`), then
    `openSample(actions.listSamples()[0].id)`, which puts the fixture aside (`main.js` 190-197). Click
    `#topbar [data-act="bring-back"]` and wait for the open-up. Move layer 1 again (`t.x + 20`), change the view,
    and Reset: layer 1 is at its place as it came back (start x + 50), and the view is rot -14,-38,0.
13. Under reduced motion (`Emulation.setEmulatedMedia` with `prefers-reduced-motion: reduce`, set before the load),
    `store.state.view` is the start in the same `eval` as `actions.centre()`, with no frame waited.

Expected: `RESULT: 13 passed, 0 failed`.

**J9b (Sonnet): `build/checks/K1-key.mjs`, `build/checks/K2-subpath.mjs`, `build/checks/SA-samples.mjs`,
`build/checks/F0-store.test.mjs`, `app/dev/io-test.js`, `build/checks/S6-app.mjs`, `build/checks/V01-browser-only.mjs`
(new, N5) and `build/checks/V01-samples.mjs` (new, N6).**

`build/checks/K1-key.mjs` keeps its 26 points:
- The CDP handler (152-172, pattern `https://openrouter.ai/*`) is installed before the first page. In phase 1 it
  answers with the values of the old Node fake (37-54): the key `{ label: 'k1 test key', limit: 5,
  limit_remaining: 4.25, usage: 0.75, is_free_tier: false }`, and the picture `QUJD` at cost 0.04. So items 2 to 6
  keep their expectations.
- Item 1 is P2. The page that `server.js` serves on 4582 has no `getStatus` and no `mode` export in `api.js`, makes no
  request to `http://127.0.0.1:4582/` under `api/`, and the Node fake upstream sees 0 requests.
- Items 2 to 6 run through openrouter.ai. The path is `/api/v1/images` or `/api/v1/key`, the header
  `Authorization: Bearer <key>`, and item 6 uses the handler's hold mode.
- Item 7 is P2: no request for `api/status` in 2 s.
- Item 8 is P2: the Node import of `api.js` calls `fetch` 0 times and exports no `getStatus`.
- Item 9 is P2: the text of `api.js` holds no `api/status`.
- Item 10 is P2: the caps keys are exactly `browserKey`, `openrouter` and `previous`, and no error toast shows.
- Item 19 is P2: `requestSvgLayers` is not exported by `api.js`, and `directSvgLayers` not by `direct.js`.
- Item 20 expects the new `COULD_NOT_REACH`: `UNREACHABLE` (21) is that text. `NO_SVG` (22) is deleted.
- Items 11 to 18 and 21 to 26 are unchanged.
- Expected: `RESULT: 26 passed, 0 failed`.

`build/checks/K2-subpath.mjs`, with 15 points for the two samples:
- `EXPECT` (17) gives way to `listSamples()`, read in the page.
- 3 (70): the caps keys are exactly `browserKey`, `openrouter` and `previous`.
- 4 (71): no request path holds `/api/`, under the sub-path or at the host root.
- 5 (73): the cards equal the entries: ids, names, notes, and an `img` whose `src` ends with the entry's file.
- 6 and on: one point for each entry, which opens with 1 layer.
- D2 (84-90) is P2: no Export item starts with `Video`. `VIDEO_WEB` goes.
- 85: it opens the first entry and the last entry.
- D3 (95) is unchanged.
- D4 (99-118): open the first entry, and move its layer (`t.x + 10`) so that it is worth keeping; then open the last
  entry. Its three checks keep their expectations.
- Phase 2 (121-126): no request path holds `/api/` at all.
- The console filter (130-131) allows only the favicon.
- Expected: `RESULT: 15 passed, 0 failed`.

`build/checks/SA-samples.mjs`, with 14 points and 3 not run for the two samples:
- `EXPECT` becomes `{ 'lighthouse-flat': { layers: 1, w: 1152, h: 864 }, 'example-2': { layers: 1 } }`.
- 73: the ids equal the keys of `EXPECT`, with `lighthouse-flat` first.
- 77: 1 layer, and a frame equal to the picture's own size, decoded in the page with `createImageBitmap` from
  `fetch(s.file)`. Where `EXPECT` gives `w` and `h`, the frame equals them too.
- 79 is P2: the entry has no `thumb` field (`Object.hasOwn(s, 'thumb') === false`). The `PAGE` fetch of
  `s.thumb || '/nope'` (38-39) goes.
- 85, 86 and 88 (the placement of `lighthouse-layers`) print `NOT RUN: removed in V0.1 (decision 6)`.
- 108: the filter allows only the favicon.
- Expected: `RESULT: 14 passed, 0 failed, 3 not run`.

`build/checks/F0-store.test.mjs`:
- 122: `assert.equal(store.state.caps.gemini, false)` becomes `assert.equal('gemini' in store.state.caps, false)`.
- 127 expects `{ openrouter: false, browserKey: false, previous: null }`.
- 129 becomes `assert.equal(store.state.caps.browserKey, true); assert.equal('envKey' in store.state.caps, false);`
  `assert.equal('direct' in store.state.caps, false);`.
- Expected: `15 passed`.

`app/dev/io-test.js`, run by S3-run:
- 2 and 282-298: `stub=1` answers the openrouter.ai addresses in OpenRouter's shapes, as S5-lib does, in place of
  `/api/*`.
- 1359-1364 and 1398 are P2: `API.getStatus` and `API.requestSvgLayers` are undefined.
- 1400 and 1405 expect the new `COULD_NOT_REACH`.
- Expected for S3-run: `20 of 20 pass`, with the 13 required tests 13 of 13.

`build/checks/S6-app.mjs` is P2:
- 38 and 75 use `openFixture` with their own queries;
- its video checks become: `actions.exportVideo` and `actions.showVideo` are undefined, and `js/video.js` answers 404.
- Expected: `FAILURES: 0`.

`build/checks/V01-browser-only.mjs` (new; N5, decision 5):
1-18. The text of `app/index.html`, `app/tutorial.html`, `app/css/*.css` and `app/js/**/*.js` (never `app/vendor/`)
   holds none of these words, one point each:
   - `/api/` (a match inside `https://openrouter.ai/api/v1` is allowed);
   - `api/status`, `X-OpenRouter-Key`, `getStatus`, `envKey`, `openrouterEnv`, `gemini:`, `caps.gemini` and `ffmpeg`;
   - `SERVER_LINE`, `ENV_LINE`, `calls.jsonl`, `start-studio`, `node server.js` and `caps.direct`;
   - `requestSvgLayers`, `directSvgLayers` and `NO_SVG`.
19. The exports of `app/js/nb3/api.js` are exactly `checkKey`, `requestDetect`, `requestImage` and `requestLog`.

20-25. On the static server, 4578. A CDP Fetch handler like K1's catches `https://openrouter.ai/*`, and every
   answer carries the CORS headers. OPTIONS gets 204. GET `/api/v1/key` gets `{ data: { label: 'v01 fake',
   limit: null, limit_remaining: null, usage: 0, is_free_tier: false } }`. POST `/api/v1/images` gets
   `{ data: [{ b64_json, media_type: 'image/png' }], usage: { cost: 0.05 } }`, where `b64_json` is a valid 1 × 1 PNG.
   Anything else gets 500 and fails point 22. CDP Network records every request. The steps:
   - boot `/?fresh=1&nointro=1` and open the Key dialog with the Key button;
   - type the made-up key `sk-or-v1-V01FAKEKEY0123456789abcdef0123`, press Check the key, and wait for its answer;
   - press Save (the dialog closes);
   - open the call log, open `example-2` from a Samples card, and run
     `actions.generate({ prompt: 'a test', aspect: '1:1', size: '1K' })`.

   The six points:
   - 20: the caps keys are exactly `browserKey`, `openrouter` and `previous`;
   - 21: no request path on the page's origin holds `/api/`;
   - 22: every request outside the origin is a caught openrouter.ai one;
   - 23: Check the key sends one GET to `https://openrouter.ai/api/v1/key` with `Authorization: Bearer` and the
     made-up key, and the dialog shows `Key works · v01 fake · no limit`;
   - 24: the Key dialog's intro is `DIRECT_LINE`, and the log's footer ends
     `. Calls made from this page are kept in this browser (the last 200).`;
   - 25: Generate sends one POST to `https://openrouter.ai/api/v1/images` with that header, and its picture opens.

26-31. The same six points through `server.js` on 4589, started hidden as S2-real does and stopped at the end.

32. `logs/calls.jsonl` has as many lines at the end as at the start. It is counted and never edited.

Expected: `RESULT: 32 passed, 0 failed`.

`build/checks/V01-samples.mjs` (new; N6, decision 6). It counts the samples from the list: 10 points, and 2 more for
each entry.
1. `SAMPLES`, imported in the page, equals the entries of `var samples` in `kavana/src/studio-sample.kav`, in order and
   field for field, with `app/` read as `./`. No entry has any other field.
2. `SAMPLES[0].id === 'lighthouse-flat'`, and its note is exactly `one layer, ready for Split`.
3. For each entry: its file is `./samples/<id>.jpg`, and that file in `app/samples/` starts with the bytes
   `FF D8 FF`.
4. For each entry: `actions.openSample(id)` gives 1 layer. The frame equals the picture's own size, decoded in the
   page, and the document and its layer are both named the entry's name.
5. The Samples dialog shows one card for each entry, in order. Each card's `img.samples__thumb` src ends with its
   file, and its name and note are the entry's.
6. These are gone: `app/samples/lighthouse-layers.nb3.json`, `night-city.svg`, `under-the-sea.svg`,
   `desert-caravan.svg`, `app/samples/thumbs/` and `app/demo/`. And `build/checks/fixtures/paper-theatre.svg` is there.
7. The files of `app/samples/` together are under 4 MB.
8. The sha256 of `app/samples/lighthouse-flat.jpg` equals that of `git show HEAD:app/samples/lighthouse-flat.jpg`, run
   with `execFileSync` and `windowsHide: true`.
9. The first load (`/?fresh=1`, no debug) shows 1 layer named `Lighthouse bay, one picture`, with
   `meta.source === 'demo'`. For 2 s the stretch stays 0 and rot 0,0,0: there is no open-up.
10. With the made-up key saved (`actions.saveKey`), Split has `btn--primary` and Key does not. After
    `actions.forgetKey()`, Key has it.
11. No request leaves the origin during points 4, 5 and 9 (CDP Network).
12. There is no console error, except the favicon.

With the two entries, that is 14 points. Expected: `RESULT: 14 passed, 0 failed`.

**J9c (Sonnet): `build/checks/S2-behaviour.mjs`, `app/dev/ui-test.js`, `build/checks/S2-yellow.mjs`,
`build/checks/S2-shots.mjs`, `build/checks/S2-real.mjs`, `build/checks/Q1-lens.mjs`, `build/checks/P1-import.mjs`,
`build/checks/P1-shots.mjs`, `build/checks/P1-contrast.mjs`, `app/dev/demo-sheet.html`, `build/checks/S4-gen.mjs`,
and the new `build/checks/V01-ctrl-pan.mjs` (N1), `build/checks/V01-no-video.mjs` (N4) and
`build/checks/V01-tutorial.mjs` (N7).**

`build/checks/S2-behaviour.mjs` keeps 347 points:
- K7 (1286-1288) expects the intro `DIRECT_LINE` (`dialog-key.js` 8): `For testing. The key stays in this browser and
  goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.` Its
  other two conditions stay, and its name says `K7 default (browser only, no stored key): the browser line only, no
  "Saved key", no .env line`.
- K23 (1364-1366) is P2: with `haskey=1&envkey=1`, the Key dialog holds no text
  `The studio server also has a key in .env. The key saved here is used first.`, and its one `.note` is the free line
  `Free: it asks OpenRouter about the key, it makes no picture.` (`dialog-key.js` 165).
- K24 is unchanged.
- O1, O1b and O2 (1831-1842) are P2: under each of their queries, no Export item starts with `Video`.
- O3 (1850-1851) expects `All time $1.14. Calls made from this page are kept in this browser (the last 200).`.
- O4 and O4b are unchanged.
- 699 (a test toast whose text is the old server-down sentence) only tests how an error toast stays, and stays.
- Expected: `all 347 checks passed`.

`app/dev/ui-test.js` (the harness):
- 153: `keyMode` keeps only `stored`.
- 154: `openrouter` follows the stored key only.
- 155-158: the two stubs keep their ids, names and notes, lose `thumb: null`, and their files become
  `../samples/lighthouse-flat.jpg` and `../samples/example-2.jpg`.
- 162: `keyInfo: () => ({ stored: mask(keyMode.stored) })`.
- After 322 (the `frame` stub), insert `    centre: rec('centre', () => {}),` and `    reset: rec('reset', () => {}),`:
  a press of the inspector's Centre or Reset in the harness is recorded and throws no error.
- 337-340: the `setCaps` call loses the keys `gemini`, `ffmpeg`, `envKey` and `direct`. Its `openrouter` and
  `browserKey` stay as they are.
- 5-7: the parameter notes say that `envkey`, `direct` and `noffmpeg` are still accepted and change nothing.
- The video stubs stay, and `dialog=video` opens nothing (392-418, unchanged).

`build/checks/S2-yellow.mjs`: the row whose query starts with `dialog=video` (29) prints
`--- <its title>: NOT RUN: removed in V0.1 (decision 4)`, and the row stays. Expected: exit 0.

`build/checks/S2-shots.mjs`: the video rows (38-40) print the same `NOT RUN` line in place of a shot. 30, 31 and 43 are
unchanged, and their shots now show the browser state.

`build/checks/S2-real.mjs` keeps 8 points:
- 114-115: `openFixture(b, BASE + '/?fresh=1')`, then `actions.playOpen()`, then the wait for `stretch > 0.1` as
  today (R1, R1b, R2, R2b).
- 142: `openFixture(b, BASE + '/?fresh=1&nointro=1')` (R4 needs at least 4 rows).
- 156 (R5, the empty state) is unchanged.
- It asserts nothing about keys, so 8.7's "to re-read" point needs nothing more. Q1-lens asserts nothing either.
- Expected: `all 8 checks passed`.

`build/checks/Q1-lens.mjs` (35): ``openFixture(b, `${BASE}/?demo=1&${q}&fov=${fov}`)``. It is a quick look, not
run.

`build/checks/P1-import.mjs`: 15 reads `FIXTURE_PATH`; 4 names it; `injectFixture(b)` runs before 58. Expected:
`13 passed, 0 failed`.

`build/checks/P1-shots.mjs`: `injectFixture(b)` runs before 44 and 47. 51 goes to `pathToFileURL(FIXTURE_PATH).href`.

`build/checks/P1-contrast.mjs`: `injectFixture(b)` runs before 18. 21 reads `window.__FIXTURE_SVG` in place of the
fetch.

`app/dev/demo-sheet.html`: 75 reads `window.__FIXTURE_SVG`, in place of fetching `../demo/paper-theatre.svg`. With no
fixture it fails as a failed fetch does today. 7 says where the fixture comes from.

`build/checks/S4-gen.mjs`: `OUT` (4) becomes `path.join(HERE, 'fixtures', 'paper-theatre.svg')`, with `HERE` from
`import.meta.url`, so it holds no local path. 1 names it. It is not run.

`build/checks/V01-ctrl-pan.mjs` (new; N1, decision 1). `openFixture(b, BASE + '/?nointro=1&stretch=0')`: a debug page,
so motion is instant with no inertia. Before each drag the view is set to rot -14,-38,0, zoom 1 and pan 0,0.
1. A Ctrl + left drag (`b.drag(700, 450, 820, 510, { ctrl: true })`) changes `view.pan`, and leaves `view.rot` and
   `view.zoom` exactly as they were. With Ctrl it does not matter whether the drag starts on a sheet.
2. A right drag along the same path gives the same `view.pan`, within 1e-6.
3. A plain left drag along the same path changes `view.rot`, and leaves `view.pan` at 0,0.
4. With the Move tool, a Ctrl drag that starts on a sheet slides the view, and the layer's `t` does not change.
5. A Ctrl click picks as a plain click does. At the screen point of layer 3's frame point 330,230
   (`stage.framePointToScreen`): `store.select(null)`, a plain click, and the choice is read; then `store.select(null)`
   and a Ctrl click there. Both choices are the same layer, not null, and the Ctrl click leaves the view as it was.
6. With the Rotate tool and layer 3 chosen, the Y ring is found as `stage-test.js` 408-422 finds it, by synthetic
   pointer moves in the page. A Ctrl drag of it, 140 px, leaves `t.ry` a multiple of 15 other than 0, with `t.rx` and
   `t.rz` at 0, and `view.rot` unchanged.

Expected: `RESULT: 6 passed, 0 failed`.

`build/checks/V01-no-video.mjs` (new; N4, decision 4):
1. `app/js/video.js` and `app/js/ui/dialog-video.js` do not exist.
2. The text of `app/index.html`, `app/tutorial.html`, `app/css/*.css` and `app/js/**/*.js` (never `app/vendor/`)
   holds none of: `showVideo`, `exportVideo`, `createVideo`, `dialog-video`, `video.js`, `VIDEO_MISSING`, `NO_FFMPEG`,
   `NO_VIDEO_WEB`, `Video of a move`, `Recording…`, `.vid-wrap`, `.saved__path`, `.radio__dot` or `.bar__fill`.
3. With the fixture open (`openFixture`), the Export menu's `.menu__label` texts are, in order: `View as PNG`,
   `View as PNG, no background`, `Flat picture as PNG`, `Layered SVG`, `Project file`.
4. `shell.dialogs.video`, `actions.showVideo` and `actions.exportVideo` are undefined.
5. `/?nointro=1&dialog=video` opens no `.modal__sheet[role="dialog"]`, and logs no console error.

Expected: `RESULT: 5 passed, 0 failed`.

`build/checks/V01-tutorial.mjs` (new; N7, decision 7):
1. `app/tutorial.html` and `app/css/tutorial.css` have LF line ends only and no BOM. The page starts with
   `<!doctype html>` and holds no `<script` (any case).
2. The title, and the text of `h1.tut__title`, are both `NB3 Studio tutorial`.
3. There are exactly six `ol.tut__steps > li`, and each one's `h2` and `p` texts are those of the J8c table.
4. The page has exactly two `a` elements, both `href="./"` and both reading `Open the studio`: one in the header, and
   one as the heading of step 1.
5. While it loads, every request goes to the page's own origin (CDP Network), and the console shows no error.
6. The page text holds none of `Kavana`, `Claude`, `Anthropic` or `Built with` (any case).
7. At 390 × 844 (mobile) there is no sideways scroll (`scrollWidth <= innerWidth`), and `.tut` is at most 720 px
   wide. Shot `build/checks/V01-tutorial-390.png`.
8. The same at 1440 × 900. Shot `build/checks/V01-tutorial-1440.png`.
9. `app/js/ui/topbar.js` holds the labels `'Key'`, `'Open'`, `'Samples…'` and `'Export'`.
10. `app/js/ui/dialog-key.js` holds `'Check the key'` and `'Save'`.
11. `app/js/ui/inspector.js` holds `'Ctrl + drag:'`, `'Reset'` and `'Centre'`.
12. Every `var(--…)` of `tutorial.css` is defined in `tokens.css`, and the file holds no viewport unit (no number
    followed by `vh`, `vw`, `dvh`, `svh` or `lvh`).
13. The README links `app/tutorial.html`: `NOT RUN: the README link is written in J13`.
14. No studio file links the tutorial (f6): `app/index.html` and `app/js/**/*.js` hold no `tutorial.html`.

Expected before J13: `RESULT: 13 passed, 0 failed, 1 not run`.

**J9d (Sonnet): the QA record scripts.** These are `build/checks/QA-A-lib`, `QA-B2-lib`, `QA-A-nosrv`, `QA-A-files`,
`QA-A-files2`, `QA-A-files3`, `QA-A-alive`, `QA-A-dbg1`, `QA-A-keys`, `QA-A-keys2`, `QA-A-keys3`, `QA-A-rot`,
`QA-A-rot2`, `QA-A-smoke`, `QA-B2-1-story`, `QA-B2-2-motion`, `QA-B2-3-hebrew`, `QA-B2-4-white`, `QA-B2-5-sentences` and
`QA-B2-6-reference` (`.mjs`). They are edited, not run (Part 5).
- `QA-A-lib` 142 (`openPage`): a path with `fresh` or `demo` opens through `openFixture`. Its `statusKey = true` means
  the made-up browser key of S5-lib (`FAKE_KEY`, through the same lazy `getItem` wrapper).
- `QA-A-lib` 4 and 95, `QA-B2-lib` 4 and 32: the guards also refuse any request to `https://openrouter.ai/*` that
  their fake does not answer (stricter).
- `QA-A-nosrv`: V1 (38) checks that the caps keys are exactly `browserKey`, `openrouter` and `previous`. V2 and V2b
  (3, 41-64) use the entries of the list, and V2b clicks the last card.
- `QA-A-files` 61 opens `window.__FIXTURE_SVG` (with `injectFixture`), and its N4 goes over the entries of the list.
- `QA-B2-1-story` 104-105 and 138 use the ids of `listSamples()`.
- `QA-B2-4-white` 29 and `QA-B2-6-reference` 18 open the fixture with `openFixtureFile`.
- `QA-B2-5-sentences` 16-22 record that the Video item is absent.
- The others use `openFixture` where they loaded the first picture.

Unchanged:
- `H1-check` and `QA-A-server` (they test `server.js`);
- `S5-store.test`, `S1-assert`, `S1-real`, `S1-edgeon`, `S1-shots` and `S1-urls` (they use the dev stage page);
- `S2-classes`, `S2-contrast`, `S2-strings` (a listing), `S3-run` (its page is `io-test.js`), `S3-nostub`,
  `S3-probe-canvas` and `S3-probe-edge`;
- `QA-A-edit`, `QA-A-geom`, `QA-A-geom2`, `QA-A-rot3` and `QA-A-shots1`: they open the page only through
  `QA-A-lib`'s `openPage`, which J9d changes;
- `S2-zoom` (the harness page), `CDP-selfcheck`, `P1-lab` and `P1-flatdiff` (files given to them), and
  `SMOKE-report-check` and `SMOKE-report-check2` (a saved report);
- `S6-run`, `S6-peek` and `app/dev/video-test.*` (P3);
- `SMOKE-run`, `SMOKE-lib`, `SMOKE-cmd` and `SMOKE-hook.js` (paid; Part 5).

#### Part 3. The run (J10, Haiku)

One job, run in Git Bash with hidden processes only. `<repo>` is the repository folder, `<scratch>` the session's
scratch folder, and `<kavana-tool>` the tool of the installed `kavana` plugin. Steps 1 to 3 run from `<repo>`. Steps 4
to 17 run in `<scratch>/v01-copy`: the job starts each of their blocks with `cd "<scratch>/v01-copy"`, because the
shell does not keep it. Steps 11 to 13 and 15 are the checks: one that fails does not stop the run, every check runs,
and each one's output is reported. Any other step that does not match stops the job, which then runs step 17 (and
step 16 once the lock is taken) and reports.

1. The D2R gate. Expected: it prints nothing.
   ```bash
   tasklist | MSYS_NO_PATHCONV=1 findstr /i D2R
   ```
2. The ports of the checks are free. Expected: it prints nothing.
   ```bash
   netstat -ano | grep -E ':(457[7-9]|458[0-9]|4590) ' | grep -i LISTENING
   ```
3. The keyless copy, with its `.git`, `logs` and `build`; no `.env` file is copied. Expected: `exit 0` to `exit 7`
   (robocopy's codes for success).
   ```bash
   MSYS_NO_PATHCONV=1 robocopy "<repo>" "<scratch>\v01-copy" /E /XF .env .env.* /NFL /NDL /NJH /NJS /NP
   echo "exit $?"
   ```
4. No key can be found from the copy. It tests existence only and opens no file. Expected: `clean`, and no `PRESENT`
   line.
   ```bash
   cd "<scratch>/v01-copy"
   for f in .env ../.env "../Claude Movies/.env"; do test -e "$f" && echo "PRESENT $f"; done
   test -z "$OPENROUTER_API_KEY" && echo clean
   ```
5. N0, the call log before the run. Expected: `14`.
   ```bash
   grep -c . logs/calls.jsonl
   ```
6. The lock. Expected: exit 0.
   ```bash
   node build/tools/lock.mjs take V01
   ```
7. The changed files, before any commit. Expected: exactly the 36 lines given after this list.
   ```bash
   LC_ALL=C git status --short -- app docs/SAMPLES.md kavana/kavana-ide-nb3.html build/checks/fixtures | LC_ALL=C sort
   ```
8. No tracked file of the page has mixed line ends. Expected: `0`.
   ```bash
   git ls-files --eol -- app/index.html app/css app/js | grep -c 'w/mixed'
   ```
9. Each changed file kept its line ends. Expected: `13`, then `2`.
   ```bash
   git ls-files --eol -- app/css/app.css app/js/main.js app/js/io/samples.js app/js/ui/inspector.js \
     app/js/nb3/api.js app/js/nb3/direct.js app/js/nb3/key.js app/js/store.js app/js/ui/dialog-key.js \
     app/js/ui/dialog-samples.js app/js/ui/dialogs.js app/js/ui/shell.js app/js/ui/topbar.js | grep -c 'w/crlf'
   git ls-files --eol -- app/js/stage/stage.js app/js/stage/rig.js | grep -c 'w/lf'
   ```
10. The syntax check. Expected: `files checked: 52, failures: 0` (54 today, less the two deleted files).
    ```bash
    node build/tools/syntax-check.mjs
    ```
11. N8, the Kavana source. Expected, in order: 0 errors and 0 waiting; 52 units; passed; then `0`, `1`, `1` and `1`.
    ```bash
    node "<kavana-tool>" check --dir kavana
    node "<kavana-tool>" units --dir kavana
    node "<kavana-tool>" review status --dir kavana
    grep -cE '^\s+src:\s+image' kavana/src/studio-sample.kav
    grep -c 'var prices: CallPrices = {' kavana/src/studio-sample.kav
    grep -c 'A layer faded below full opacity counts as moved off its first place.' kavana/src/topbar.kav
    grep -c 'project should have few nb3 generated images as examples for user to start play with. thats it.' \
      kavana/src/dialogs.kav
    ```
12. N9, the IDE page. Expected: two equal hashes; `3`, a tab, `8`, a tab and `kavana/kavana-ide-nb3.html`;
    `582 835 836 837 6205 `; and a diff that removes only the video text of R10, which J10 prints in full.
    ```bash
    git rev-parse HEAD:kavana/kavana-ide-nb3.html kavana:kavana-ide-nb3.html
    git diff --numstat HEAD -- kavana/kavana-ide-nb3.html
    grep -n -i video kavana/kavana-ide-nb3.html | cut -d: -f1 | tr '\n' ' '; echo
    git diff HEAD -- kavana/kavana-ide-nb3.html
    ```
13. N10, the copied picture. Expected: the hash `428606300852b5b2d7988dd1e8f49fe6c3d7323dc1cba2feadcefdde301333ec`
    on both lines, then `565314`.
    ```bash
    sha256sum app/samples/example-2.jpg _v1/sample/presets/poster.png
    stat -c %s app/samples/example-2.jpg
    ```
14. The D2R gate again, then the static server, started in the background, then its answer. Expected: nothing; then
    `200`.
    ```bash
    tasklist | MSYS_NO_PATHCONV=1 findstr /i D2R
    node build/tools/static.mjs 4578
    curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:4578/index.html
    ```
15. The checks of the table below, one at a time and in its order, each as `node build/checks/<name>`. S5-run runs in
    the background, and the job waits for it to end. After each check the job runs
    `node build/tools/lock.mjs beat V01` (expected: `BEAT by V01`), so that the lock never looks stale.
16. N0 again, then the lock. Expected: `14`; then `LOCK RELEASED`.
    ```bash
    grep -c . logs/calls.jsonl
    node build/tools/lock.mjs release V01
    ```
17. Last, stop everything. Expected: listeners 0 after, hidden Chromes 0, `logs\calls.jsonl: 14 lines, total $0.5878`,
    `exports\: 0 files`.
    ```bash
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "build\tools\stop-all.ps1"
    ```

The copy stays after the run, because the shots of the checks are read there. The main session removes it once it
has read the report.

The 36 lines of step 7, as `LC_ALL=C sort` sorts them:
```text
 M app/css/app.css
 M app/dev/demo-sheet.html
 M app/dev/io-test.js
 M app/dev/ui-test.js
 M app/js/io/samples.js
 M app/js/main.js
 M app/js/nb3/api.js
 M app/js/nb3/direct.js
 M app/js/nb3/key.js
 M app/js/stage/rig.js
 M app/js/stage/stage.js
 M app/js/store.js
 M app/js/ui/dialog-key.js
 M app/js/ui/dialog-samples.js
 M app/js/ui/dialogs.js
 M app/js/ui/inspector.js
 M app/js/ui/shell.js
 M app/js/ui/topbar.js
 M docs/SAMPLES.md
 M kavana/kavana-ide-nb3.html
?? app/css/tutorial.css
?? app/samples/example-2.jpg
?? app/tutorial.html
D  app/js/ui/dialog-video.js
D  app/js/video.js
D  app/samples/desert-caravan.svg
D  app/samples/lighthouse-layers.nb3.json
D  app/samples/night-city.svg
D  app/samples/thumbs/desert-caravan.webp
D  app/samples/thumbs/lighthouse-flat.webp
D  app/samples/thumbs/lighthouse-layers.webp
D  app/samples/thumbs/night-city.webp
D  app/samples/thumbs/paper-theatre.webp
D  app/samples/thumbs/under-the-sea.webp
D  app/samples/under-the-sea.svg
R  app/demo/paper-theatre.svg -> build/checks/fixtures/paper-theatre.svg
```

The checks of step 15:

| Check | Expected (the last line, or the line named) |
|---|---|
| `F0-store.test.mjs` | `15 passed` |
| `S5-store.test.mjs` | `2 of 2 passed` |
| `H1-check.mjs` | `145 passed, 0 failed` |
| `S3-run.mjs` | `summary line: 20 of 20 pass (the 13 required tests: 13 of 13) …` |
| `S1-assert.mjs`, `S1-real.mjs`, `S1-edgeon.mjs` | `FAILURES: 0` each |
| `S2-behaviour.mjs` | `all 347 checks passed` |
| `S2-real.mjs` | `all 8 checks passed` |
| `S2-strings.mjs` | exit 0; J10 copies the `NOT FOUND` count and list (REG-W: 13) |
| `S2-classes.mjs` | exit 0; `required files missing: none` |
| `S2-contrast.mjs` | exit 0 |
| `S2-yellow.mjs` | exit 0, with one `NOT RUN: removed in V0.1 (decision 4)` line |
| `S6-app.mjs` | `FAILURES: 0` |
| `P1-import.mjs` | `13 passed, 0 failed` |
| `S5-sizes.mjs` | `RESULT (sizes): 107 passed, 0 failed, 2 not run` |
| `K1-key.mjs` | `RESULT: 26 passed, 0 failed` |
| `K2-subpath.mjs` | `RESULT: 15 passed, 0 failed` |
| `SA-samples.mjs` | `RESULT: 14 passed, 0 failed, 3 not run` |
| `S5-run.mjs` (background) | `RESULT: 374 passed, 0 failed, 4 not run` |
| `S6-run.mjs` | not started; reported `NOT RUN: removed in V0.1 (decision 4)` |
| `V01-ctrl-pan.mjs` (N1) | `RESULT: 6 passed, 0 failed` |
| `V01-centre-reset.mjs` (N2, N3) | `RESULT: 13 passed, 0 failed` |
| `V01-no-video.mjs` (N4) | `RESULT: 5 passed, 0 failed` |
| `V01-browser-only.mjs` (N5) | `RESULT: 32 passed, 0 failed` |
| `V01-samples.mjs` (N6) | `RESULT: 14 passed, 0 failed` |
| `V01-tutorial.mjs` (N7) | `RESULT: 13 passed, 0 failed, 1 not run` |

#### Part 4. The test list, in plain words (it replaces 8.10)

1. Hold Ctrl and drag on the picture: it slides left, right, up and down, and does not turn. A plain drag still turns
   it. A Ctrl click on a part still chooses its layer.
2. **Centre**, at the bottom of the side panel, now under both headings, Picture and Layer: the view goes back to how
   it was when you opened the picture, with the same zoom, angle and position. The layers stay where they are, and a
   running Spin stops.
3. **Reset**, beside it: the view goes back as with Centre, and every layer goes back to how it was when you opened the
   picture: its place (depth too), turn, size, see-through, and shown or hidden.
   - A layer made by Split goes back to where Split placed it.
   - A layer you added by hand keeps its place.
   - A locked layer moves back too, and its lock stays on.
   - One Undo brings it all back. The undo step is called Reset.
   - Bring back counts as opening: the picture you bring back starts again from how it came back.
4. The Export menu has no Video item.
5. The studio works in the browser only. It never talks to the studio server, also when you run it on your computer.
   You always add your own OpenRouter key with the Key button. The list of calls is the one kept in this browser (the
   last 200).
6. Samples are two Nano Banana 3 pictures:
   - `Lighthouse bay, one picture`, with the note `one layer, ready for Split`. The note changed: it said
     `1 layer, ready for Split`;
   - `Jazz poster with a saxophone`, with the note
     `A saxophone, the Eiffel Tower and the title Paris Jazz 2026; one layer, ready for Split`.

   Choosing one opens it as a new picture with one layer, ready for Split, named as in the list. The first visit shows
   the lighthouse picture, flat and straight on. A paid run for more samples needs Ariel's word, with the count and the
   size.
7. A tutorial page, `app/tutorial.html`, with six short steps: open the studio, add your key, open an example, move
   the view, Reset and Centre, export. It links back to the studio. The README will link to it (J13). The studio has
   no link to it (f6, still open).
8. The README is called NB3 Studio V0.1.
9. The old Kavana IDE page no longer mentions the studio's video. The Kavana Video building block stays, because it
   belongs to Kavana.

Removed, for Ariel to see:
- video: the Export item, the recording and its dialog;
- the server mode of the page: the use of the server's `.env` key, the server's call list, and layered SVG through
  Google;
- the per-layer Centre;
- the inspector's per-layer Reset (the layer menu's Reset position still takes one layer's place, turn and size back
  to none, keeping its see-through);
- the samples `Paper theatre`, `Lighthouse bay, split by Nano Banana 3`, `Night city`, `Under the sea` and
  `Desert caravan`, and all six thumbnails;
- the paper-theatre first load. The paper theatre stays only as a test picture of the checks.

Not changed: `server.js` still serves the page on this computer.

#### Part 5. What the code cannot decide, and the check that settles it

1. **The exact counts of the edited checks.** S5-run 374 + 4, S5-sizes 107 + 2, K2 15 and SA 14 + 3 follow from this
   plan. J9 reports the points of each check before and after, and J10's lines settle them. A count that differs is
   explained, or the check goes back to J9; it is never accepted as it is.
2. **Whether the `kavana` branch holds the same IDE page as this folder.** N9's `git rev-parse` (step 12) settles it.
   If the two hashes differ, the branch copy is not touched, and the main session decides.
3. **Whether openrouter.ai accepts calls from a web page (CORS, `direct.js` 4).** No free check here can settle it
   without a real key, and the checks only ever answer the calls themselves. Only Ariel's own free "Check the key" in
   the browser, on the Pages site or on this computer, settles it. Until then the browser-only studio is unproven
   against the real OpenRouter.
4. **M4 in place of C2's `openFiles`** was decided from the code (correction 1). The main session may overrule it.
5. **The `100vh` withdrawal** follows from the removal of 8.6. If the main session wants the fallbacks dropped for
   their own sake, it says so, and the edit goes back into J8c.
6. **The QA record scripts** (J9d) are edited but not run in J10: they record, and give no verdict. Running them is the
   main session's call.
7. **SMOKE** (paid) is neither edited nor run. Before any paid run it needs a rewrite, because it watches `/api/image`,
   which the page no longer calls. That waits for Ariel's word.
8. **The side panel at 1280 × 720**, with the Reset and Centre row now under Picture too: S2-real R4, S5-sizes 332 and
   N2/N3 point 2 settle it.
9. **The S2-strings listing.** `docs/DESIGN.md` section 8 still quotes texts that this round removes, so its
   `NOT FOUND` count grows. Each new entry must be a text of the removed list in Part 4. J10 lists them, and the main
   session reads them.

### 8.13 The results (J8 to J13)

Time: 2026-12-22. Model: Sonnet 5.6 (this subagent, job J13). Written from J10's report (`build/reports/V01-J10.md`)
and the main session's report of what came after it. This subagent read files and git, and ran no check, server or
browser.

**J8 and J9** (the code and the checks) were done on 22 Dec. Nothing is committed or pushed.

**J10** ran on a 2-core Linux VPS without a GPU, under a CPU cap: 20 checks matched their expected line, and 6 did not.
S6-run was not run (removed in V0.1). `review status` was not run either: the review files are per machine. No paid
call (`logs/calls.jsonl` had 14 lines before and after).

**The diagnoses found no product bug.** K1-key matched in J10, and is here for its restored assertion.

| Check | Cause | Change | Now |
|---|---|---|---|
| `V01-ctrl-pan` | it clicked frame point 330,230, where only the locked Sky is (the plan's own point, 8.12 Part 2) | point moved to 1255,345 | 6 passed |
| `V01-centre-reset` | the 15 s wait was too short here | 60 s | 13 passed |
| `V01-tutorial` | no point failed. The copy's README already linked the tutorial, by J13's uncommitted edit (not by `c4c4a2c`, as J10's report says) | none | 14 passed |
| `K1-key` | the static-host assertion "openrouter false" had been dropped | restored | 26 passed |
| `S5-run` | timing, at points 8.2, 8.3, 10.9 and 12.6, then 4.12 and 21.10 | waits and held toasts; no assertion, expected value or tolerance changed | 374 passed, 0 failed, 4 not run |
| `S1-assert` | the 120 s limit of `build/tools/shot.mjs` is too short on this machine | none in the tool | 27/27 pass with the limit raised in a scratch copy |
| `S1-real` | slowness: the same five points fail on the code before V0.1 under the same cap | none | as in J10 |

final S5-run: 374 passed, 0 failed, 4 not run (the removed recording points). 4.12 now waits for the glide to end
before `settle()`. 21.10 keeps its read at its original place, and each "Added" toast is held (`pointerenter`) so that
it cannot expire; 10.9 gets the same if it needs it. That full run came before this last form of 21.10: the rerun of
sections 10 and 21 is not reported here.

**J11 and J12.** `CODE-MAP.md` is brought to V0.1. Its checks 1 to 6 pass, with one difference from the plan: seven QA
scripts that the plan listed (`QA-A-dbg1`, `keys`, `keys2`, `keys3`, `rot`, `rot2` and `smoke`) needed no edit, so 33
existing check files were edited, not 40.

**Screenshots.** On a desktop screen all is good. At phone width (390x844) the page is unusable, as before V0.1. The
cards of the Samples dialog sit slightly inset (new in V0.1).

**The tutorial review.** Two sentences that the plan dictated are worth a second look:
- the key step does not name openrouter.ai or give the shared-address warning (the Key dialog does both);
- the Centre sentence does not say that Stretch stays. Centre does not restore it, by design.

**J13.** The README has the title `NB3 Studio V0.1` and the tutorial button. `HANDOFF-V0.1.md` is brought up to date.

**Open.** A copy (`app/` only) is served for Ariel's final test before any push, and his approval is still open. The git
end state he asked for is in the handoff, section 5; it waits for his "go".

### 8.14 The samples come back: the approval and the plan (22 Dec 2026)

Time: 2026-12-22. Model: Opus 5.6 (this subagent). It read files and git, ran the Kavana tool, and wrote this section
and one intent line (through `review apply`). It ran no check, server or browser, and changed no code.

The owner tested V0.1 and asked for the removed sample pictures back: "should have multiple test images", layered ones.
This replaces decision 6 of round 3 for the samples and the first load. Every other V0.1 change stays.

**The Kavana review.** Verdict: ready, no findings. One description waited, the Samples dialog; its intent line is
written and its agent line (three columns) kept. `review status`: passed (the review files stay on the machine that ran it; git ignores them). `check`: 52 units, 0 errors, 0 warnings, 0
waiting. `map` and `units` ran without an error.

**The approval: approved,** with the plan below. Held against the code:

1. The six earlier samples are files of commit `9400483`. They come back byte for byte, with their thumbnails.
2. `main.js` takes the demo from `SAMPLES[0]`, so the Paper theatre is the first load as soon as it is first in the list.
   The intro (`playIntro`), its start for Centre and Reset, and **Load the demo** need no edit: with 13 layers they open up.
3. One real gap. `topbar.kav` (`opened`) says a sample gives its name in the list. A saved project brings its own name, so
   `lighthouse-layers` would open as `Lighthouse bay`. One line in `openSample` closes it (job S1, step 6).
4. The paper theatre has one copy, in `app/demo/`. The checks' fixture points there, and
   `build/checks/fixtures/paper-theatre.svg` (the same bytes) goes. Two copies could drift apart.
5. The checks that load the 13 layers through `fixture-lib.mjs` stay as they are: they are right with any first load.
6. The note of `lighthouse-flat` is `1 layer, ready for Split` again, as the Kavana source has it.

**Rules for every job.** Edit only the files the job owns. `git show <commit>:<path> > <path>` and plain `rm` are the only
restores: no `git checkout`, `restore`, `reset`, `stash`, `add` or `commit`. Replace exactly the text quoted; if it is not
there exactly once, stop and report. The code blocks below are indented by their list; in the file, the indentation of the
place counts. No assertion is dropped or widened beyond what is written here. The index still
holds V0.1's staged deletions and one staged rename; whoever commits later, on the owner's word, uses `git add -A`.

S1 runs first. S2 and S3 may then run side by side, then S4, then S5.

#### Job S1 (Haiku): the product

Owns: `app/demo/`, `app/samples/`, `app/js/io/samples.js`, `app/js/ui/dialog-samples.js`, `app/css/app.css`,
`app/js/main.js`, `app/tutorial.html`.

1. From the repository root:
   ```bash
   mkdir -p app/demo app/samples/thumbs
   for f in app/demo/paper-theatre.svg app/samples/lighthouse-layers.nb3.json app/samples/night-city.svg \
     app/samples/under-the-sea.svg app/samples/desert-caravan.svg app/samples/thumbs/paper-theatre.webp \
     app/samples/thumbs/lighthouse-layers.webp app/samples/thumbs/lighthouse-flat.webp app/samples/thumbs/night-city.webp \
     app/samples/thumbs/under-the-sea.webp app/samples/thumbs/desert-caravan.webp app/js/ui/dialog-samples.js; do
     git show "9400483:$f" > "$f"
   done
   ```
   `lighthouse-flat.jpg` and `example-2.jpg` are in place and are not touched. `dialog-samples.js` differs from
   `9400483` in one line only (the thumbnail), so the whole file is restored.
2. `app/js/io/samples.js`: replace from the line `/** @type` to the `];` of the list with the lines below. `TYPES` and
   `fetchSample` stay.
   ```js
   /** @type {{id: string, name: string, note: string, file: string, thumb: string}[]} */
   export const SAMPLES = [
     { id: 'paper-theatre', name: 'Paper theatre', note: '13 layers', file: './demo/paper-theatre.svg', thumb: './samples/thumbs/paper-theatre.webp' },
     { id: 'lighthouse-layers', name: 'Lighthouse bay, split by Nano Banana 3', note: '4 layers, a real split', file: './samples/lighthouse-layers.nb3.json', thumb: './samples/thumbs/lighthouse-layers.webp' },
     { id: 'lighthouse-flat', name: 'Lighthouse bay, one picture', note: '1 layer, ready for Split', file: './samples/lighthouse-flat.jpg', thumb: './samples/thumbs/lighthouse-flat.webp' },
     { id: 'night-city', name: 'Night city', note: '11 layers', file: './samples/night-city.svg', thumb: './samples/thumbs/night-city.webp' },
     { id: 'under-the-sea', name: 'Under the sea', note: '11 layers', file: './samples/under-the-sea.svg', thumb: './samples/thumbs/under-the-sea.webp' },
     { id: 'desert-caravan', name: 'Desert caravan', note: '11 layers', file: './samples/desert-caravan.svg', thumb: './samples/thumbs/desert-caravan.webp' },
     { id: 'example-2', name: 'Jazz poster with a saxophone', note: 'A saxophone, the Eiffel Tower and the title Paris Jazz 2026; one layer, ready for Split', file: './samples/example-2.jpg', thumb: './samples/example-2.jpg' },
   ];
   ```
3. `app/css/app.css`, the samples block only (lines 425 to 436). Its comment and its `.samples` rule (four lines) become:
   ```css
   /* samples dialog (ui/dialog-samples.js, docs/SAMPLES.md); the thumbnail has a whole-pixel height so the sheet stays on whole pixels */
   .samples { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
   ```
4. In the same block, in `.samples .samples__thumb`: `height: 180px` becomes `height: 134px`, and `object-fit: contain`
   becomes `object-fit: cover`. After the line `.samples__free { … }` add:
   ```css
   @media (max-width: 760px) { .samples { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
   @media (max-width: 520px) { .samples { grid-template-columns: minmax(0, 1fr); } }
   ```
   The block is then the one of `9400483`.

   Step 4b, added after the approval: directly after the `(max-width: 520px)` line, one new line, comment included:
   ```css
   .samples .samples__card[data-sample="example-2"] .samples__thumb { object-fit: contain; } /* the upright poster, shown whole */
   ```
   The Jazz poster is upright (864 x 1152) and its card would show only its middle. The rule is approved: Kavana has it as an
   agent line of the Samples dialog, written first with `kavana decide`. After it: `review status` passed, `review request`
   lists nothing changed or waiting, `check` 0 errors. The lines of `app.css` after this one move down by one.
5. `app/js/main.js`, line 18, the comment only:
   `// the demo is the first example of the samples (shell.kav, SessionKeeper)` becomes
   `// the demo is the Paper theatre, the first of the samples (shell.kav, SessionKeeper)`.
6. `app/js/main.js`, in `openSample`, two lines become two lines, so nothing below moves:
   ```js
         const file = await fetchSample(id);
         const doc = await docFromFiles([file]);
   ```
   becomes
   ```js
         const doc = await docFromFiles([await fetchSample(id)]);
         doc.name = SAMPLES.find((s) => s.id === id).name; // as in the list: a saved project brings a name of its own
   ```
7. `app/tutorial.html`, two texts:
   - `The first visit shows a flat Nano Banana 3 picture, and later visits bring back what this browser kept.` becomes
     `The first visit shows the Paper theatre demo, and later visits bring back what this browser kept.`
   - `It opens as a new project with one layer, ready for Split.` becomes
     `It opens as a new project, and a one-layer picture is ready for Split.`

Proof, from the root. Expected: `same` only, then one added line (`> .samples .samples__card[data-sample="example-2"] …`) and the last
line of the range pushed out (`< …`), then `52` files and 0 failures.
```bash
for f in $(git ls-tree -r --name-only 9400483 app/demo app/samples) app/js/ui/dialog-samples.js; do
  git show "9400483:$f" | cmp -s - "$f" && echo same || echo "DIFFERENT $f"; done | sort -u
diff <(git show 9400483:app/css/app.css | sed -n 420,440p) <(sed -n 420,440p app/css/app.css)
node build/tools/syntax-check.mjs
```

#### Job S2 (Haiku): the fixture, S5, K2 and the harness

Owns: `build/checks/fixture-lib.mjs`, `build/checks/fixtures/`, `build/checks/S4-gen.mjs`, `build/checks/P1-import.mjs`,
`build/checks/QA-A-files.mjs`, `build/checks/QA-A-nosrv.mjs`, `build/checks/K2-subpath.mjs`, `build/checks/S5-lib.mjs`,
`build/checks/S5-run.mjs`, `app/dev/demo-sheet.html`, `app/dev/ui-test.js`.

1. `cmp app/demo/paper-theatre.svg build/checks/fixtures/paper-theatre.svg && rm -r build/checks/fixtures`. If `cmp`
   finds a difference, stop.
2. `fixture-lib.mjs`: `new URL('./fixtures/paper-theatre.svg', import.meta.url)` becomes
   `new URL('../../app/demo/paper-theatre.svg', import.meta.url)`. The first two comment lines become:
   ```js
   // fixture-lib.mjs — the paper theatre of the checks: the 13-layer picture they work on, whatever the first load is. It is
   // the product's own demo file, app/demo/paper-theatre.svg. It imports no product code: the pages do that themselves.
   ```
3. `S4-gen.mjs`: `join(HERE, 'fixtures', 'paper-theatre.svg')` becomes
   `join(HERE, '..', '..', 'app', 'demo', 'paper-theatre.svg')`. In its first comment line, and in the comments of
   `P1-import.mjs`, `QA-A-files.mjs` and `demo-sheet.html`, `build/checks/fixtures/paper-theatre.svg` becomes
   `app/demo/paper-theatre.svg`. Comments only; nothing else in those files changes. `S4-gen.mjs` is not run.
4. `app/dev/ui-test.js`, the stub list (two entries, as the 347 points of S2-behaviour expect):
   ```js
       { id: 'paper-theatre', name: 'Paper theatre', note: '13 layers', file: '../demo/paper-theatre.svg', thumb: '../samples/thumbs/paper-theatre.webp' },
       { id: 'lighthouse-layers', name: 'Lighthouse bay, split by Nano Banana 3', note: '4 layers', file: '../samples/lighthouse-layers.nb3.json', thumb: '../samples/thumbs/lighthouse-layers.webp' },
   ```
5. `S5-lib.mjs`: `/\/samples\/lighthouse-flat\.jpg$/` becomes `/\/demo\/paper-theatre\.svg$/` (the demo that `#nodemo` hides).
6. `K2-subpath.mjs`:
   - after `const REPO = …` (or beside the other constants at the top) add
     `const EXPECT = { 'paper-theatre': 13, 'lighthouse-layers': 4, 'lighthouse-flat': 1, 'night-city': 11, 'under-the-sea': 11, 'desert-caravan': 11, 'example-2': 1 };`
   - in the line `const entries = …`, `file: s.file }` becomes `file: s.file, thumb: s.thumb }`;
   - before the point of the cards add
     `check('the list holds the seven samples, in order', JSON.stringify(entries.map((s) => s.id)) === JSON.stringify(Object.keys(EXPECT)), entries.map((s) => s.id));`
   - in the point of the cards, `a picture of its file` becomes `its thumbnail`, and `s.file.replace(` becomes `s.thumb.replace(`;
   - in the loop, the comment line about `"fresh"` becomes
     `// "fresh": another picture took the table, so a failed open cannot pass on the count of the one before it.`;
     the check becomes
     ``check(`sample ${s.id} opens with ${EXPECT[s.id]} layer(s) under the sub-path`, got.fresh && got.layers === EXPECT[s.id], got);``
7. `QA-A-nosrv.mjs`: in V1, `boot.doc === 1` becomes `boot.doc === 13`. In the header, `(the first sample, one layer)`
   becomes `(the first sample, 13 layers)`.
8. `S5-run.mjs`. Section 1 tests the first load again, and what V0.1 tested on an opened file is on it. Replace the
   whole of `async function s1() { … }` with:
   ```js
   async function s1() {
     await navigate(base + '/?fresh=1');
     const t0 = Date.now();
     const series = await sampleOpening(t0, (s) => s.ready);
     const last = series[series.length - 1];
     check('1.1 the page reached ready', Boolean(last && last.ready), J(last), 'ready: true (' + (Date.now() - t0) + ' ms)');
     await b.waitFor('!window.__nb3.stage.rig.busy', 60000); // ready comes after 6 s at most: a slow machine is still opening up
     await settle();
     const st = await state();
     const d = await dbg();
     check('1.2 the demo is open', st.n === 13 && st.name === 'Paper theatre', st.n + ' layers, "' + st.name + '"', '13 layers, "Paper theatre"');
     const source = await NB('store.state.doc.meta.source');
     check('1.2b the picture on the table is the demo', source === 'demo', String(source), 'source demo');
     const want = openStretchRef(13);
   ```
   and then, unchanged from `9400483`, everything from its point 1.3 to the end of its `s1`. To print it:
   ```bash
   git show 9400483:build/checks/S5-run.mjs | sed -n '/^async function s1()/,/^}/p' | sed -n "/check('1.3 /,\$p"
   ```
   `sampleOpening` stays as it is. The shot `01b-open-up` goes, because `01-first-screen` shows the same thing again.
9. `S5-run.mjs`, back to the assertions of `9400483`. Each line is copied from
   `git show 9400483:build/checks/S5-run.mjs`, found by its number:
   - 11.7: the whole `check('11.7 …')` line. Just before it, above `const stD`, `await settle();` becomes
     `await b.waitFor('!window.__nb3.stage.rig.busy', 60000);` and `await settle();` on two lines.
   - 14.10: the two lines `const untouched = …` and `const demo = …` become the line `const birds = …`, and the
     `check('14.10 …')` line is copied.
   - 14.11a: replaced by the `check('14.11 …')` line, with `14.11 ` written `14.11a `. It reads the same `rm`. 14.11b
     stays. The comment above becomes
     `// ---- reduced motion: the first load, and then an opened file, appear opened up at once (no tween)`.
   - 18.2: the whole line (at least 4 cards).
   - 18.3: the click on `[data-sample="lighthouse-flat"]` in section 18 becomes `[data-sample="paper-theatre"]`; the
     lines `const n1 = …` and `check('18.3 …')` become the `const n13 = …` and `check('18.3 …')` lines.
   - Section 19: `openSample('example-2')` and `[data-sample="example-2"]` become `lighthouse-layers`, whose card is in
     the first row, so the click of 19.3 lands on it. The assertion of 19.3 stays V0.1's: one card per listed sample.
   - The title of section 1 in the list `sections` becomes `'Fresh start (?fresh=1)'`.

Proof: `node --check` on each `.mjs` file it owns; `grep -rn "checks/fixtures\|'fixtures'\|\./fixtures" build/checks/*.mjs app/dev | grep -v V01-samples`
(job S3 edits that one) and `grep -n "Lighthouse bay, one picture" build/checks/S5-run.mjs` print nothing.

#### Job S3 (Haiku): the V01 checks, SA and the QA-B2 records

Owns: `build/checks/V01-samples.mjs`, `V01-centre-reset.mjs`, `V01-tutorial.mjs`, `V01-browser-only.mjs`,
`SA-samples.mjs`, `QA-B2-1-story.mjs`, `QA-B2-2-motion.mjs`, `QA-B2-3-hebrew.mjs`, `QA-B2-4-white.mjs` and
`QA-B2-6-reference.mjs`, all in `build/checks/`.

1. The five QA-B2 records. V0.1 changed them only because the first load had become flat, so they go back:
   ```bash
   for f in 1-story 2-motion 3-hebrew 4-white 6-reference; do
     git show "9400483:build/checks/QA-B2-$f.mjs" > "build/checks/QA-B2-$f.mjs"; done
   ```
   Then in `QA-B2-1-story.mjs`: the line `const SAMPLES = [ … ];` becomes
   `const SAMPLES = await ev('window.__nb3.actions.listSamples().map((s) => s.id)');`, and `after opening six pictures`
   becomes `after opening seven pictures`.
2. `V01-tutorial.mjs`: the texts of steps 1 and 3 in `STEPS` become the two new texts of job S1, step 7 (step 3 whole:
   `Open ▾, then Samples…, then a card. It opens as a new project, and a one-layer picture is ready for Split.`).
3. `V01-browser-only.mjs`: before `await b.clickOn('[data-sample="example-2"]');` add
   `await b.eval(`document.querySelector('[data-sample="example-2"]').scrollIntoView({ block: 'nearest' })`);`
   The card is now in the third row.
4. `V01-centre-reset.mjs`:
   - `const FIRST_SAMPLE = 'actions.listSamples()[0].id';` becomes
     `const ONE_LAYER_SAMPLE = J('lighthouse-flat'); // points 6 and 12 need a one-layer opening`, and the two uses of
     `FIRST_SAMPLE` follow.
   - `NAMES` gains a 14th entry: `'the first load opens up by itself, and Reset goes back to where it came to rest',`
   - at the end of `startPoints`, after point 13:
     ```js
       await point(14, async () => {
         await navigateFresh(b, BASE + '/?fresh=1');
         const opened = await idle();
         const start = await table();
         const first = start.layers[1];
         await move(first.id, 'x', 40);
         await changeView();
         const before = await table();
         await press(RESET);
         const settled = await idle();
         const after = await table();
         const back = byId(after, first.id);
         const ok = opened && start.layers.length === 13 && sameView(start.view, OPENED) && changedFrom(before.view, OPENED)
           && !sameT(byId(before, first.id).t, first.t) && settled && sameView(after.view, OPENED) && sameT(back.t, first.t);
         return { ok, got: { opened, layers: start.layers.length, start: start.view, before: before.view, settled, after: after.view, layer: [first.t, back.t] } };
       });
     ```
   In V0.1 no first load ever opened up, so this path of `playIntro` was never checked.
5. `SA-samples.mjs`. Start from the current file:
   - The header sentence about `1 layer`, the `thumb` field and the NOT RUN placement becomes: `builds a document with the
     expected layer count and frame, every layer has a picture, and the entry has its thumbnail. The real split is
     flattened in the page and compared with 01-generate.jpg.`
   - `EXPECT` becomes, in this order:
     ```js
     const EXPECT = {
       'paper-theatre': { layers: 13, w: 1600, h: 1000 },
       'lighthouse-layers': { layers: 4, w: 1152, h: 864 },
       'lighthouse-flat': { layers: 1, w: 1152, h: 864 },
       'night-city': { layers: 11, w: 1600, h: 1000 },
       'under-the-sea': { layers: 11, w: 1600, h: 1000 },
       'desert-caravan': { layers: 11, w: 1600, h: 1000 },
       'example-2': { layers: 1, w: 864, h: 1152, ownThumb: true }, // its card shows the picture itself
     };
     ```
   - In `PAGE`: the lines `const res = …` and `const bmp = …` become
     `const thumb = await fetch(s.thumb || '/nope');` and `const thumbBytes = thumb.ok ? (await thumb.blob()).size : 0;`;
     the line `own: … thumbField: …` becomes `thumbBytes, thumbIsFile: s.thumb === s.file,`.
   - The first check goes back to `r.ids[0] === 'paper-theatre'`, named `'SAMPLES lists the seven ids, the demo first'`.
   - The lines `const sized = …` and the check after it become
     ``check(s.layers.length === e.layers && s.frame.w === e.w && s.frame.h === e.h, `${id}: ${e.layers} layer(s) at ${e.w}x${e.h}`, `${s.layers.length} layers, ${s.frame.w}x${s.frame.h}`);``
   - The `thumbField` check becomes
     ``check(e.ownThumb ? s.thumbIsFile && s.thumbBytes === s.bytes : !s.thumbIsFile && s.thumbBytes > 1000 && s.thumbBytes < 60000, `${id}: thumbnail present (${s.thumbBytes} bytes)`);``
   - The placement: `if (p) {` and its `} else { … }` go, and the three points always run, as in `9400483`. The helper
     `skip`, the counter `notRun` and `, ${notRun} not run` in the last line go with them.
   - The check of a failed open (`store.state.doc !== before`) stays; its comment ends at `took the table`.
6. `V01-samples.mjs`:
   - The first two comment lines say: `the seven samples: each opens with its own layers and its name in the list, the first
     visit opens the first of them, the Paper theatre, and the six earlier ones are the files they were.`
   - `SLOT1`, `FIELDS` and `GONE` become:
     ```js
     const BEFORE = '9400483'; // the commit before V0.1's code; the six earlier samples are its files
     const FIELDS = ['file', 'id', 'name', 'note', 'thumb'];
     const EXPECT = {
       'paper-theatre': { layers: 13, w: 1600, h: 1000 },
       'lighthouse-layers': { layers: 4, w: 1152, h: 864 },
       'lighthouse-flat': { layers: 1, w: 1152, h: 864 },
       'night-city': { layers: 11, w: 1600, h: 1000 },
       'under-the-sea': { layers: 11, w: 1600, h: 1000 },
       'desert-caravan': { layers: 11, w: 1600, h: 1000 },
       'example-2': { layers: 1, w: 864, h: 1152 },
     };
     const appPath = (address) => path.join(APP, address.replace(/^\.\//, ''));
     /** What a file is, by its content: 'jpg', 'webp', 'svg', 'json' (a saved project) or null. */
     function kindOf(bytes) {
       if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
       if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'webp';
       const text = bytes.toString('utf8');
       if (/<svg[\s>]/.test(text)) return 'svg';
       try { return JSON.parse(text).app === 'nb3-studio' ? 'json' : null; } catch { return null; }
     }
     ```
   - In `kavanaSamples`, the line `if (entry.file) …` becomes
     `for (const k of ['file', 'thumb']) if (entry[k]) entry[k] = entry[k].replace(/^app\//, './');`
   - The step `first load`:
     ```js
       // 9: the first load, once its open-up is over
       await step('first load', async () => {
         await b.goto(ORIGIN + '/?fresh=1', { waitFor: ready, timeout: 30000 });
         await b.waitFor('!window.__nb3.stage.rig.busy && !window.__nb3.stage._tween', 60000);
         facts.first = await E('(() => { const { store, stage } = window.__nb3; const d = store.state.doc; return { layers: d.layers.length, name: d.name, source: d.meta.source, stretch: store.state.view.stretch, rot: stage.debugState().rot }; })()');
       });
     ```
   - The step `the key` starts with `await E(`window.__nb3.actions.openSample('lighthouse-flat')`);`: Split is the primary
     button only for a one-layer picture, and the first load has 13.
   - The step `open`: the lines `const entry = …` and `const bitmap = …` go, and so does `picture: …,` in the result.
   - The step `the dialog`: each card's result also gets `x: Math.round(c.getBoundingClientRect().x),`.
   - Point 2: `'the list is the seven samples in order, the Paper theatre first'`, for
     `j(entries.map((s) => s.id)) === j(Object.keys(EXPECT))`, got `entries.map((s) => s.id)`. The same name goes in its
     NOT RUN line.
   - Point 3, one line for each sample:
     ```js
     for (const s of list) {
       filePoint(3, `${s.id}: its file and its thumbnail are there, each of the kind its name says`, () => {
         const kind = (address) => kindOf(fs.readFileSync(appPath(address)));
         const says = (address) => address.split('.').pop();
         return [kind(s.file) === says(s.file) && kind(s.thumb) === says(s.thumb), { file: [s.file, kind(s.file)], thumb: [s.thumb, kind(s.thumb)] }];
       });
     }
     ```
   - Point 4, one line for each sample:
     ```js
     for (const s of list) {
       const e = EXPECT[s.id] || {};
       const name = `${s.id}: opens as a new project with ${e.layers} layer(s) at ${e.w}x${e.h}, named "${s.name}"`;
       const o = facts.opened[s.id];
       if (!o) point(4, name, 'NOT RUN', why);
       else point(4, name, o.fresh && o.layers === e.layers && o.frame.w === e.w && o.frame.h === e.h && o.name === s.name && (e.layers > 1 || o.layer === s.name), o);
     }
     ```
   - Point 5: `its own picture` becomes `its thumbnail`, and `String(c.src).endsWith(entries[i].file)` becomes
     `c.src === entries[i].thumb`.
   - Point 6: `'the paper theatre has one copy, app/demo/paper-theatre.svg'`, which passes when that file exists and
     `build/checks/fixtures` does not.
   - Point 8, in place of the one for `lighthouse-flat.jpg`:
     ```js
     filePoint(8, `the files of the six earlier samples are the ones of ${BEFORE} (sha256)`, () => {
       const git = (...args) => execFileSync('git', args, { cwd: ROOT, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
       const files = git('ls-tree', '-r', '--name-only', BEFORE, 'app/demo', 'app/samples').toString().split('\n').filter(Boolean);
       // a text file may have CRLF line ends in a Windows checkout
       const sha = (f, bytes) => createHash('sha256').update(/\.(svg|json)$/.test(f) ? bytes.toString('utf8').replace(/\r\n/g, '\n') : bytes).digest('hex');
       const wrong = files.filter((f) => !fs.existsSync(path.join(ROOT, f)) || sha(f, fs.readFileSync(path.join(ROOT, f))) !== sha(f, git('show', `${BEFORE}:${f}`)));
       return [files.length === 12 && wrong.length === 0, { files: files.length, wrong }];
     });
     ```
   - Point 9: `'the first load is the Paper theatre, 13 layers, opened up by itself to three-quarter'`; it passes when
     `f.layers === 13 && f.name === 'Paper theatre' && f.source === 'demo' && Math.abs(f.stretch - 0.27016) < 0.002 &&
     Math.abs(f.rot.x + 14) < 0.05 && Math.abs(f.rot.y + 38) < 0.05 && Math.abs(f.rot.z) < 0.05`, got `f`.
   - Point 10's name starts `on a one-layer picture, with a key saved, …`. Points 1, 7, 11 and 12 stay.
   - A new point 14, `'every thumbnail fills its frame, and the upright Jazz poster is shown whole'`: each card's result also
     gets `fit: img && getComputedStyle(img).objectFit,`, and the point passes when
     `facts.cards.length === entries.length && facts.cards.every((c) => c.fit === (c.id === 'example-2' ? 'contain' : 'cover'))`,
     got `facts.cards.map((c) => [c.id, c.fit])`; NOT RUN with `why` when there are no cards.
   - A new point 13, `'at 1440 px the cards stand in three columns'`: `new Set(facts.cards.map((c) => c.x)).size === 3`, or
     NOT RUN with `why` when there are no cards.

Proof: `node --check` on each file it owns.

#### Job S4 (Haiku): the documents

Owns: `docs/SAMPLES.md`, `HANDOFF-V0.1.md`, `kavana/CODE-MAP.md`, `kavana/README.md`. It starts when S1 is done. The root
`README.md` names no sample and no first picture, so it does not change. `docs/CONTRACT.md` 212, `docs/PLAN.md` 53 and
`docs/DEMO-ART.md` are right again as they stand. `kavana-ide-nb3.html` is a dated snapshot and stays.

1. `docs/SAMPLES.md` becomes:
   ```markdown
   # SAMPLES — pictures to play with, free (22 Dec 2026)

   A sample is a file the studio opens like a dropped file: a layered SVG, a saved project or a flat picture. Opening one
   makes no model call. V0.1 first cut the list to two flat pictures; after his test the owner asked for the others back
   ("should have multiple test images"), so there are seven.

   ## 1. What ships

   | id | name | note | file | where it came from |
   |---|---|---|---|---|
   | `paper-theatre` | Paper theatre | 13 layers | `app/demo/paper-theatre.svg` | drawn for the studio (`docs/DEMO-ART.md`) |
   | `lighthouse-layers` | Lighthouse bay, split by Nano Banana 3 | 4 layers, a real split | `app/samples/lighthouse-layers.nb3.json` | the real answers of the paid test of 14 Dec |
   | `lighthouse-flat` | Lighthouse bay, one picture | 1 layer, ready for Split | `app/samples/lighthouse-flat.jpg` | the same picture before the split |
   | `night-city` | Night city | 11 layers | `app/samples/night-city.svg` | drawn by `build/tools/make-samples.mjs` |
   | `under-the-sea` | Under the sea | 11 layers | `app/samples/under-the-sea.svg` | the same script |
   | `desert-caravan` | Desert caravan | 11 layers | `app/samples/desert-caravan.svg` | the same script |
   | `example-2` | Jazz poster with a saxophone | A saxophone, the Eiffel Tower and the title Paris Jazz 2026; one layer, ready for Split | `app/samples/example-2.jpg` | copied from `_v1/sample/presets/poster.png`, bytes unchanged |

   The first entry is the demo: the first visit opens it, and its layers then fan apart. The checks use the same file.

   ## 2. The list and the code

   The list lives in `app/js/io/samples.js` (`SAMPLES`) and in `kavana/src/studio-sample.kav` (`var samples`), and the two
   stay the same. The script names a file `./samples/…` and the Kavana source names it `app/samples/…`.

   - `SAMPLES`: `{ id, name, note, file, thumb }` for each sample.
   - `fetchSample(id)`: the sample as a `File` named after its entry. It rejects with `That sample could not be loaded.`
   - `app/js/ui/dialog-samples.js`: the Samples dialog, three columns of cards, each with its thumbnail, name and note.
   - `actions.showSamples()` opens the dialog, `actions.listSamples()` gives the list and `actions.openSample(id)` opens
     one as a new project under its name in the list. While a job runs, `openSample` only says
     `Wait for the running job to finish.`

   ## 3. Rules

   - Each sample has a thumbnail, `app/samples/thumbs/<id>.webp`. The Jazz poster's card shows the picture itself.
   - All of `app/samples/` together stays under 4 MB.
   - A picture is copied, never re-encoded.
   - A new Nano Banana 3 picture is a paid call and needs Ariel's word.
   ```
2. `HANDOFF-V0.1.md`:
   - Section 0, a new bullet after **The run**: `- **After Ariel's test (22 Dec):** the five removed samples and the paper-theatre first load are back, beside the Jazz poster (log 8.14).`
   - Section 1: `The studio ships two Nano Banana 3 pictures to start from.` becomes
     `The studio ships seven samples to start from, five of them layered.`
   - Section 2, a new first bullet of the dated list:
     `- **22 Dec 2026, after testing V0.1:** "should have multiple test images". The removed samples come back (log 8.14).`
   - Section 3: item 3 becomes `3. **The note of the flat lighthouse:** "1 layer, ready for Split", as it was before V0.1.`
     In item 4, `**Examples:** two pictures.` becomes `**Nano Banana 3 pictures among the samples:** the lighthouse bay (flat, and split into layers) and the Jazz poster.`,
     and `Slot 1 is` becomes `The flat one is`. Item 8 becomes `8. **The samples in S5-run** are the ones it used before V0.1 (log 8.14).`
     Item 11 becomes `11. **The paper theatre** is the demo again, in app/demo/. The checks' fixture is that same file.`
   - Section 4, a new row after `The run (J10)`: `| The samples restored (log 8.14) | See that section for the result. | app/demo/, app/samples/ |`
   - Section 7, item 6 becomes the text of item 6 in **For the owner's test** below. In **Removed**, the two lines about
     the samples and the paper-theatre first load go.
   - Section 8, question 19 becomes `19. **Samples dialog:** closed. The three-column grid from before V0.1 is back.`
   - Section 10: the `app/samples/` line becomes `- app/demo/, app/samples/: the seven samples and their thumbnails (docs/SAMPLES.md).`
3. `kavana/README.md`: `the six samples` becomes `the seven samples`.
4. `kavana/CODE-MAP.md`:
   - line 19: after `app/samples/` in backticks add `app/demo/` in backticks;
   - row 36: `app/js/io/samples.js:23-37` becomes `app/js/io/samples.js:21-35`; the evidence becomes
     app/js/ui/dialog-samples.js:15-15 with the quote `src: s.thumb`;
   - row 39: `app/js/io/samples.js:4-14` becomes `app/js/io/samples.js:4-12`; the evidence becomes
     app/js/io/samples.js:5-5 with the quote `note: '13 layers'`;
   - row 36 also: `app/css/app.css:425-436` becomes `app/css/app.css:425-437`; row 37: `app/css/app.css:451-451` becomes
     `app/css/app.css:452-452` (S1, step 4b, adds one line);
   - rows 7, 8, 38 and C1 hold, because S1 moves no line of `main.js`.

Proof: checks 1 to 5 of step 5 print nothing.

#### Job S5 (Haiku): the run

As J10 ran (8.12 Part 3, with the changes its report lists): a keyless copy with `.git`, one check at a time, hidden, no
paid call. The commit `9400483` must be in the copy. The step-14 static server serves SA-samples and P1-import, and is
stopped before the `V01-*` checks. Every check runs; one that fails is reported, not fixed. `logs/calls.jsonl` has 14
lines before and after. The report is `build/reports/V01-S5.md`.

| Check | Expected |
|---|---|
| `kavana check`, `units` | 52 units, 0 errors, 0 waiting |
| `build/tools/syntax-check.mjs` | `files checked: 52, failures: 0` |
| `SA-samples.mjs` | `RESULT: 42 passed, 0 failed` |
| `P1-import.mjs` | `13 passed, 0 failed` |
| `S2-behaviour.mjs` | `all 347 checks passed` |
| `S2-classes.mjs` | exit 0; `required files missing: none` |
| `S6-app.mjs` | `FAILURES: 0` |
| `S5-sizes.mjs` | `107 passed, 0 failed, 2 not run` |
| `K1-key.mjs` | `26 passed, 0 failed` |
| `K2-subpath.mjs` | `21 passed, 0 failed` |
| `S5-run.mjs` (background) | `374 passed, 0 failed, 4 not run` |
| `V01-samples.mjs` | `26 passed, 0 failed` |
| `V01-centre-reset.mjs` | `14 passed, 0 failed` |
| `V01-tutorial.mjs` | `14 passed, 0 failed` |
| `V01-browser-only.mjs` | `32 passed, 0 failed` |
| `V01-no-video.mjs` | `5 passed, 0 failed` |

The counts follow from this plan: SA is 1 + 7 × 3 + 1 + 3 + 1 + 14 + 1; K2 is 15 + 5 samples + 1; V01-samples is 12 + 7 × 2.
A count that differs is explained, never accepted as it is. `S1-*`, `F0`, `H1` and `S3` test code this round does not touch.
The QA scripts record and are not run, as in J10.

After the run the main session looks at screenshots of the first load, of the Samples dialog and of each opened sample,
and then serves the final page for the owner's test. Nothing is pushed before it.

#### For the owner's test (item 6 of the test list)

6. **Open ▾ → Samples…** shows seven cards in three columns: `Paper theatre` (13 layers), `Lighthouse bay, split by Nano
   Banana 3` (4 layers), `Lighthouse bay, one picture` (1 layer), `Night city`, `Under the sea` and `Desert caravan` (11
   layers each) and `Jazz poster with a saxophone` (one layer). A layered one opens flat and then fans apart. A one-layer
   one stays flat, ready for Split. Each is named as on its card. The first visit shows the Paper theatre, which opens up
   by itself. A browser that already has saved work shows that work instead: use a private window to see the first visit.

### 8.15 The results of the run after the samples came back (22 Dec 2026)

Time: 2026-12-22. Written by the main session from the run's reports. No browser, server or check was run for this
section, and nothing was committed.

After the sample pictures were restored (8.14), the run of 22 Dec gave:

| Check | Result |
|---|---|
| `kavana check` | 52 units, 0 errors |
| syntax-check | 52 files, 0 failures |
| SA-samples | 42 passed, 0 failed |
| P1-import | 13 passed, 0 failed |
| S2-behaviour | all 347 passed (after fixing a race in the check: the stand-in Generate finished before Stop could be pressed) |
| S2-classes | ok |
| S6-app | 0 failures |
| S5-sizes | 107 passed, 0 failed, 2 not run |
| K1-key | 26 passed, 0 failed |
| K2-subpath | 21 passed, 0 failed |
| V01-samples | 26 passed, 0 failed (needs a copy with git history) |
| V01-centre-reset | 14 passed, 0 failed |
| V01-tutorial | 14 passed, 0 failed |
| V01-browser-only | 32 passed, 0 failed |
| V01-no-video | 5 passed, 0 failed |

**S5-run.** The check faulted at 1.6, 4.8c, 16.5d and 19.3, where it read too early or too late. Each was fixed by
moving the read or the wait; no limit, expected value or assertion was changed. Point 1.8 (ready within 9 s) still
fails on this slow, CPU-capped machine: it takes 10 to 20 s. The pre-V0.1 code took 12 s under the same cap and 7 s
without it. It is left failing. The last whole run gave 372 passed, 2 failed, 4 not run, before the 4.8c fix. Section 4
then passed 41/0.

**S1-real and S1-assert:** as before (machine speed only).

**Visual pass.** A visual pass in a Playwright container found no console errors, and all seven samples opened.

**Release.** The owner tested and approved. V0.1 is released on 22 Dec 2026: branch `v0.1` is kept as history, `main`
is updated to it, the public site is published, and the older branches are tagged under `archive/` and removed. The
v0.2 work (the Game Studio) is being built on branch `v0.2-game-studio`; removing the one-layer lighthouse sample is
part of it.

## Not done in this job, and why

- No Kavana command and no check was run: a Haiku agent runs them (`CLAUDE.md`).
- No reviewer and no other agent was started: "A worker never starts other agents."
- `kavana next` was never run, and no build was tried: there is no technology guide for this stack.
- No commit, no paid call, no `.env` file opened, and no process left running. The only processes were the PowerShell
  commands quoted above, and each ended at once.
- `kavana/kavana-ide-nb3.html` was not updated. It is a snapshot of the source at commit 5bf0662 (README), so it shows
  the descriptions as they were before this job.
- `server.js` was not described in Kavana. That is a new unit, not a rewrite, and the plan did not ask for it.
- The three findings of the review were not answered here, and no intent line was written by hand. Only Ariel answers
  findings (`reference/stages.md` 206-212).
- `HANDOFF-REVERSE-MAP.md` was written before the review. It was brought up to date through job 8, the known gaps,
  Ariel's answers and the README. What still waits is marked pending there.
