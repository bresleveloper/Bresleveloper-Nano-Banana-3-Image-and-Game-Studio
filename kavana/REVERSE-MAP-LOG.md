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

Check 6 expects the three lines that were there before the job (`?? .deployai/`, `?? AGENTS.md`, `?? DEPLOYAI.md`),
plus ` M` for `kavana/README.md` and for the `.kav` files changed in step 2 (after the review, also `site.kav`, but not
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
?? .deployai/
?? AGENTS.md
?? DEPLOYAI.md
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

No local path, no personal detail and no word of DeployAI. Left out:
- the old "Run it on your computer" and "What is where" sections, which are not among the sections asked for (the
  server is not part of the current version);
- video, which answer 5 removes.

`kavana/README.md` was not changed: its one link is right. Two facts in it are stale ("35 webparts", and `server.js`
"is not described yet"). The handoff lists them under Open items.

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
