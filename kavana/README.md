# NB3 Studio in Kavana

`src/` describes the studio in Kavana: the page Studio in `../nano-banana-studio/image-studio/` with its 34 webparts,
the stage commands (`I_StageCommands`), the six samples, the tutorial page, the two old addresses under `../app/` that
send old links on to the new ones, and the optional local server, `../server.js`. The project is `@static`, so the
language has no place for a server: a `service` or a `function` would need one. `server.js` is therefore described as
two webparts that no page shows (`src/local-server.kav`).
`CODE-MAP.md` maps the units and the `when` and `on` clauses to the studio code, by reading (22 Dec 2026). It was made
before this change: its paths are the old `../app/` ones, it has no row for the old addresses, and it still lists
`server.js` as a file that no unit describes. `REVERSE-MAP-LOG.md` says how it was made, and `HANDOFF-REVERSE-MAP.md`
is the note for the Kavana team.

[<kbd> Open the Kavana IDE </kbd>](https://htmlpreview.github.io/?https://github.com/bresleveloper/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/blob/kavana/kavana-ide-nb3.html)

The IDE here, `kavana-ide-nb3.html`, is the same file as the one on the `kavana` branch: a snapshot of this source at commit 5bf0662.

- Technology line `@html @static @css @lang("en")`: plain HTML, CSS and JavaScript, no server. Kavana checks and
  reviews a project like this but cannot build it (its only technology guide is Vue, Python and Tailwind), so the
  code is written by hand from the reviewed source. See `../CLAUDE.md`, "Every code change goes through Kavana".
- Check the source with the Kavana tool: `kavana check --dir kavana` (the `kavana:kavana` skill has the command).
- `kavana.json` names `"output": "app"`, a folder inside this one that is never built. Kavana deletes files in its
  output folder, so never point it at real code.
