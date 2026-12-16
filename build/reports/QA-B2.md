# QA-B2 — fresh eyes (15 Dec 2026, Linux container, read-only)

D2R gate: n/a (Linux). No product file changed. Scripts: `build/checks/QA-B2-lib.mjs`, `QA-B2-1-story.mjs` … `QA-B2-6-reference.mjs`, `QA-B2-4-measure.py`.
Pictures: `build/checks/QA-B2-assets/shots/` (single shots, frame strips), `…/sheets/` (contact sheets I looked at), per-run text with the DOM
snapshot of every moment: `build/checks/QA-B2-assets/QA-B2-*.txt`. Sentence list: `QA-B2-assets/strings.txt`.

## Guard tally (`QA-B2-assets/guard-tally.jsonl`)
Every page: POST /api/image, /api/detect, /api/svg-layers and any openrouter.ai request failed by the page guard and by the browser Fetch domain.
- Paid POSTs that left the page: **0** in all runs. openrouter.ai: **1** request, the Key dialog "Check the key" in no-server mode (pages-1440 and pages-1920, one each; the proxy refused it: `net::ERR_TUNNEL_CONNECTION_FAILED`). Never pressed in server mode.
- To look at the Stop buttons the page itself held the Generate / Split / Rebuild request in a promise that never left the page (4 per storyboard run: 1 Generate, 2 Split rows at start, 1 Rebuild; in no-server mode these were openrouter.ai `/api/v1/images` calls, in server mode `/api/image`). Network-level: nothing sent. A made-up key was saved in the test browser's local storage only (needed to enable Generate/Split/Rebuild).
- `logs/calls.jsonl`: 14 lines before and after every run. Servers: my studio server on 4587 started and stopped by pid (9556 in the storyboard, one more in item 5, both stopped by pid); static GitHub-Pages server (port 4584) lives inside each script and is closed at the end. No leftovers (`ps` clean), lock released.
- Chromium itself tried `redirector.gvt1.com` (refused by the proxy); not the app.

## Item 1 — storyboard (43 moments pages-1440, 43 pages-1920, 41 server-1440)
Pictures: `shots/story-pages-1440-NN-*.png`, `story-pages-1920-NN-*`, `story-server-1440-NN-*` (NN in the .txt). Notes per moment in `QA-B2-1-story-*.txt`.
Plain visit (no params) lands on the demo with the opening move, not on the empty state; I reached the empty state with `store.setDoc(null)`. A real first-time user therefore never sees "Open a sample / Add your OpenRouter key" unless a load fails.
Pages vs server vs 1920 vs 1440: same layout, no clipping, no overlap seen. Differences: Key dialog text (direct vs server line); Export > "Video of a move…" disabled in pages mode; Check sentence.
Check sentence in no-server mode (container has no route to openrouter.ai): "The browser could not reach OpenRouter. Run the studio with node server.js and open http://localhost:4577." (pages-1440 #19, pages-1920 #19).

## Findings
- B2-01 · should fix · No-server Check sentence blames the wrong thing. On GitHub Pages a failed Check (offline, VPN, ad blocker) says to run node server.js on localhost, which is not the fix and not available to someone who only has the Pages link. Steps: Pages URL, Key, type any key, "Check the key" with no route to openrouter.ai. Picture: `story-pages-1440-19-key-dialog-check-result.png`.
- B2-02 · should fix · "Video of a move…" (Export menu) is greyed in no-server mode and its tip reads "ffmpeg was not found on this PC, so video is off." Jargon, and "this PC" is wrong on a web page; there is no way to see why without hovering. Steps: Pages URL, Export, hover the item. Picture: `shots/sent-video-tip-pages.png` (sheet `sent-a.png`).
- B2-03 · should fix · The Spent popover says "Full records: Nano Banana 3 Studio\logs\calls.jsonl" in every mode, a Windows path; in no-server mode there is no such file. Steps: Spent ($0.00) button. Picture: `shots/sent-spend-pages.png`.
- B2-04 · should fix · Move tool: dragging the part itself (not an arrow handle) turns the whole deck instead; nothing says "drag an arrow". A first-timer selects Boat, picks Move, drags the boat: the Position fields stay 0 px and the view rotates (rot -20,30,0 → -16.4,69.5,19). Steps: demo, click "Boat" row, Move tool (M), drag from the part's centre. Pictures: `story-pages-1440-10-layer-selected.png`, `…-11-part-moved.png`. The right-hand hint ("Drag: turn the deck") does not change when a tool is active.
- B2-05 · should fix · "Bring back the last picture" is a toggle with a fixed name. After pressing it the toast says "Brought back Under the sea · Bring back the last picture", and the new action brings back the picture you just left. Steps: open two samples, press the back icon next to the picture name, read the toast. Pictures: `story-pages-1440-30-way-back-pressed.png`, `…-31-key-saved.png`. The icon beside the name has no text; its tip appears at the top-left outside the button (`…-29-way-back-hover.png`).
- B2-06 · should fix · Greyed controls do not say why until hover: Generate / Split into layers / Rebuild with no key (tip only on hover: "Add your OpenRouter key first…"), the slider greyed on a one-layer picture (0 %, Flat only), the empty state's "Generate a picture". The only visible cue to the key is the yellow Key button. Pictures: `story-pages-1440-03-generate-disabled-hover.png`, `…-15-empty-state-no-key.png`, `…-23-sample-lighthouse-flat.png`.
- B2-07 · taste · The View panel shows stale angles (X -16.5, Y 69.8, Z 19.3) next to the empty state, dimmed. `story-pages-1440-15-empty-state-no-key.png`.
- B2-08 · taste · "$0.00" in the top bar has no label; meaning only via tip ("Spent on Nano Banana 3 this session…"). `story-pages-1440-02-demo-settled.png`.
- B2-09 · taste · After saving a key the Key button just turns grey with the same "Key" label; nothing in the bar says a key is set (toast only). `story-pages-1440-31-key-saved.png`.
- B2-10 · taste · The one-layer picture opens with the dock slider and X/Y/Z fields dimmed and 0 %, no hint that Split into layers (yellow) is the next step; the yellow button is the only cue. `story-pages-1440-23-sample-lighthouse-flat.png`.
- B2-11 · taste · Split dialog list: before parts exist only two buttons ("Find the parts for me", "Add a part") sit under "Parts, nearest first" with no empty row; "Add at least one part." is in small print below. `story-pages-1440-36-split-dialog.png`. After adding, the list reads fine (`…-37-split-parts-list.png`).
Working as intended, no note: Stop in Generate (`…-34`), Split (`…-38`) and Rebuild (`…-41`) shows the footer with Stop and the stopped toasts; Open split menu (`…-27`); Samples dialog and all six samples open (layers 13, 4, 1, 11, 11, 11).

## Item 2 — motion strips, 12 fps, stepped by hand (`stage.advance(1/12)`), 1440x900, Pages mode
Strips: `shots/motion-01-opening.png` (22 frames, 1.8 s), `motion-02-slider-0-100.png` (26 frames, 4 % a frame), `motion-03-handover-50-70.png` (1 % a frame), `motion-04-preset-1-front … 6-front.png` (14 frames each), numbers per frame in `QA-B2-2-motion.txt`.
- The opening has an ease-in: frames 0–4 (330 ms) hardly move (stretch 0 → 0.028), the stack opens in frames 5–12 and settles by frame 14 (1.2 s); the last 8 frames are identical.
- Slider 0 → 100 %: through the 60 % hand-over (frames 14–17 of strip 02, stretch 0.56–0.68, and strip 03) the sheets move continuously, no pop, no jump in position between neighbouring frames.
- B2-12 · taste · Around 50–70 % the deck is at its smallest on stage: about half the stage width and a quarter of its height, wide empty space above and below, then it grows again towards the wall (strip 02 frames 13–25). Looks like the camera fits the stack's depth, not what is visible. `motion-02-slider-0-100.png`, `motion-03-handover-50-70.png`.
- Presets glide in about 0.5 s (exponential: about 56 % of the way in the first frame, landed by frame 6–7). Side (y -90) and Top (x -90) show the sheets edge-on, very thin, tags crowded; Back shows only the Sky sheet and its frame. No glitches in the glides. Note: a page opened with debug URL words stays in `stage.instant` mode (presets then jump with no glide); only a debug-URL matter, not a user path.

## Item 3 — Hebrew (`shots/hebrew-01 … 09`, `QA-B2-3-hebrew.txt`)
Renamed by double click + real typing: "ציפורים", "דקלים ושקיעה", "חתול Cat 2", "Sun שמש (2025)", a 64-character Hebrew name.
- Rendering is correct: panel rows, stage tags, inspector header, Generate textarea (dir=auto, right-aligned), mixed prompt, Split part name/description fields.
- B2-13 · should fix · A long Hebrew name is cut at the wrong end in its stage tag: the tag shows "…נס בשורה אחת של הפאנל" (the tail, with the ellipsis on the left) while the Layers row shows the head "סירה קטנה מאוד עם שם…". The part that identifies the layer is the part lost. Steps: rename a layer to a very long Hebrew name; compare tag and row. `hebrew-01-panel-and-tags.png`.
- B2-14 · taste · In the Layers panel an RTL name is right-aligned inside its cell, floating far from the thumbnail ("דקלים ושקיעה"), while English names sit left next to it; mixed names flip to the right too. Reads as misaligned in a list. `hebrew-02-layers-panel.png`.

## Item 4 — white on white (`shots/white-*.png`, numbers `QA-B2-4-measure.txt`; WCAG ratio of content pixels vs the most common colour in the layer's sheet quad)
Light table, wall layout, straight on. The demo has no white part (its clouds are pink: median ratio 1.63, 19 % of its pixels under 1.1). Real picture with white parts: Lighthouse bay layers.
- Clouds: min 1.02, median 1.15, 100 % of pixels under 1.5. Lighthouse (white tower): median 1.18, 29 % under 1.1 with sheets on; Sheets off: median 1.26, 15 % under 1.1. WCAG asks 3 for graphics. Caveat: the quad includes the sheet's outline pixels; the contrast figures are for the picture area minus 4 px.
- B2-15 · should fix · A white part on the Light table is readable only through its faint grey shading; the lighthouse tower on its own sheet (`white-lh-wall-light.png`) is nearly gone, only the red lamp room stands out; clouds are visible but pale. With Sheets off the same (`white-lh-wall-light-nosheets.png`). Steps: Samples > Lighthouse bay, split by Nano Banana 3; slider to All the way; look at the Lighthouse and Clouds sheets. At 60 % three-quarter they read well because the blue background sits behind (`white-lh-3q-light.png`).
- Darkroom stage: the white parts are plainly visible (`white-lh-wall-dark.png`), but now dark parts (the demo's Cat, Wall, Birds) almost vanish (`white-demo-wall-dark.png`). Light/dark solves one half each. My dark-stage ratios in the .txt are unreliable (outline pixels counted); judged by eye.

## Item 5 — every sentence
Full list: `QA-B2-assets/strings.txt` (323 source strings) plus the screens in item 1. Sentence case holds throughout (Light table, Darkroom, Split into layers, Parts, nearest first). Findings:
- B2-16 · should fix · One thing, three names: layer (panel, menus), part (Split dialog, "Click a part: select its layer") and sheet (View options > "Sheets" toggle, which only switches the outlines). "Sheets" and "Names" are unexplained to a newcomer. `story-pages-1440-02-demo-settled.png` (right panel), Dock > View options.
- B2-17 · taste · Same action, different verbs: Key dialog "Forget the key" vs toast "Key removed from this browser."; "Save PNG" / "Save as PNG" / "View as PNG" / "Flat picture as PNG"; the dock slider is "Flat … All the way" while its field and aria-label say "Stretch"; "Open" button but "Bring back" for the way back.
- B2-18 · taste · Server-only wording in a web context: "The studio server is not answering. Start it with start-studio.bat." (Windows); "Video recording is not installed yet." (installed by whom?).
- B2-19 · taste · The yellow primary button reads "Split into 3 layers" only after parts exist; before, the greyed button already says "Split into layers" while its note says "Add at least one part." (fine), but the top bar's yellow "Split into layers" and the dialog title are the same words three times in a row. Minor.

## Item 6 — side by side with `reference/nb3-layers-featured.jpg` (read only)
Pictures: `sheets/ref-compare.png` (reference top-left, our demo names off, Under the sea, demo names on), `shots/ref-*.png`. Pose used: rot -6,-32,0 at 45 %.
What still differs:
1. Scale: the reference deck fills about 85 % of the frame width and 75 % of its height; ours fills about 70 % by 40 % and sits in the upper part with a large empty band above the dock.
2. Sheet outlines: the reference has crisp 1 px mid-grey outlines on clear sheets with generous corner radius and a clear step between sheets; ours are paler, with a faint white fill that tints what is behind, and 11–13 sheets are packed tighter, so the front sheets overlap the art.
3. Art: the reference parts are painted, fill their sheets and have soft watercolour edges; ours are flat vectors with large empty sheets (the demo's front sheets are almost empty), so the depth reads less.
4. Camera: the reference looks from a lower, closer eye with stronger perspective (wider apparent depth); ours is flatter and the stack is steeper-angled.
5. Interface: reference has none; ours adds tags (optional), tool rail, dock; tags crowd the top-left edge with 13 layers (`ref-demo-names-on.png`).
6. Reference shows a stray small bird on the front sheet and the sheets differ in size (art-sized); ours are all the frame's size.
- B2-20 · taste · The three-quarter default pose leaves the deck small with empty space; fitting the camera to the visible deck (or a larger default Fit margin) would match the reference's weight. `ref-demo-names-off.png`.

## Needs from owners
- `app/js/ui/dialogs.js` / spend popover text, `app/js/ui/dialog-key.js` (check sentence), `app/js/ui/topbar.js` (video tip), `app/js/ui/layers.js` / `app/js/stage/labels.js` (RTL truncation): see B2-01, 02, 03, 13.
- Not run: reading the real server's no-key refusal sentence on a Generate press (forbidden: a paid route). Key Check in server mode (forbidden).

## Rulings
- Ruling: the empty state was reached with `store.setDoc(null)` — a plain visit opens the demo — costs: a real path to it may exist that I did not find.
- Ruling: Stop states were shown by holding the request inside the page — nothing leaves the page, costs: Stop's behaviour against a real slow server is not tested.
- Ruling: motion strips stepped by hand at exactly 1/12 s — costs: real-time hitches on slow machines are not seen (software rendering here).
