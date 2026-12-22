# NB3 Studio in Kavana

`src/` describes the whole site in Kavana:

- the root address, which forwards to the chooser, and the chooser of the two studios in `../nano-banana-studio/`
  (`src/chooser.kav`);
- the page Studio, the Image Studio in `../nano-banana-studio/image-studio/`, with its 34 webparts, the stage commands
  (`I_StageCommands`), the six samples and the tutorial page;
- the Game Studio in `../nano-banana-studio/game-studio/`: projects, chat notes, the frame that holds a game, the assets
  and the key dialog (`src/game-studio.kav`);
- Sample 01, the puzzle Nuts for Michael, in `../nano-banana-studio/game-studio/samples/sample-01/`, with its eight
  levels as data (`src/sample-01.kav`);
- the two old addresses under `../app/` that send old links on to the new ones;
- the optional local server, `../server.js`. The project is `@static`, so the language has no place for a server: a
  `service` or a `function` would need one. `server.js` is therefore described as two webparts that no page shows
  (`src/local-server.kav`).

`CODE-MAP.md` maps the units and the `when` and `on` clauses to the Image Studio's code, by reading (22 Dec 2026). It
was made before these changes: its paths are the old `../app/` ones, it has no rows for the chooser, the Game Studio,
Sample 01 or the old addresses, and it still lists `server.js` as a file that no unit describes. `REVERSE-MAP-LOG.md`
says how it was made, and `HANDOFF-REVERSE-MAP.md` is the note for the Kavana team.

[<kbd> Open the Kavana IDE </kbd>](https://htmlpreview.github.io/?https://github.com/bresleveloper/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/blob/main/kavana/kavana-ide-nb3.html)

The IDE here, `kavana-ide-nb3.html`, is the same file as the one on the `kavana` branch: a snapshot of this source at commit 5bf0662.

- Technology line `@html @static @css @lang("en")`: plain HTML, CSS and JavaScript, no server. Kavana checks and
  reviews a project like this but cannot build it (its only technology guide is Vue, Python and Tailwind), so the
  code is written by hand from the reviewed source. See `../CLAUDE.md`, "Every code change goes through Kavana".
- Check the source with the Kavana tool: `kavana check --dir kavana` (the `kavana:kavana` skill has the command).
- `kavana.json` names `"output": "app"`, a folder inside this one that is never built. Kavana deletes files in its
  output folder, so never point it at real code.
