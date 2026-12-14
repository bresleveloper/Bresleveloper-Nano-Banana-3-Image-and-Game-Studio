# W3 job — free browser check (no money)

Owner: nothing (read-only on all source). You write only `nb3-studio\build\checks\W3.md`.

You check the built studio by hand in a real browser. NO API buttons are clicked
(they cost money or lack a key): never click MAKE, QUICK or REBUILD.

Steps, exactly:
1. Start the server: from `nb3-studio\`, `node server.js` in the background (one console,
   no storm). Wait for it to answer.
2. Open a browser at `http://localhost:4577`. Confirm the page renders (one screenshot).
3. Click `DEV: LOAD SAMPLE`. Confirm: item list shows the 5 contract items
   (`bg-plate`, `sun`, `card`, `arrow`, `title`), correct kinds; the stage draws all of
   them.
4. Move: click `sun`, drag it +120 px right. Confirm it moves and only it.
5. SPREAD: set the range to 2 and back to 1. Confirm at 2 the items spread apart from the
   center (read two items' screen positions, give numbers), at 1 layout restores, and the
   manually-moved item keeps its manual offset.
6. Spin: select `card`, turn it (wheel) ~30 deg; tilt with alt-drag if that's how the UI
   does it (report what the UI uses).
7. `SNAP PNG`: confirm a PNG downloads without any network call (DevTools network tab
   quiet) and `SAVE SVG` downloads an SVG.
8. Kill the server. Report: what you saw, per-step pass/fail, the three screenshots,
   exact numbers from step 5 — to `build\checks\W3.md` AND in your reply.
No opinions. If a step fails: describe exactly what happened, console errors verbatim,
and STOP (don't fix, don't re-source).