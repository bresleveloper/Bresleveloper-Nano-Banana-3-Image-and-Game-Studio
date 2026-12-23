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

`CODE-MAP.md` maps every unit and every `when` and `on` clause to the code, by reading: the Image Studio, the chooser, the
Game Studio, Sample 01, the old addresses and the server. `REVERSE-MAP-LOG.md` says how the Image Studio's first map was
made, and `HANDOFF-REVERSE-MAP.md` is the note for the Kavana team.

[<kbd> Open the Kavana IDE </kbd>](https://htmlpreview.github.io/?https://github.com/bresleveloper/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/blob/main/kavana/kavana-ide-nb3.html)

The IDE here, `kavana-ide-nb3.html`, is a snapshot of the Image Studio's source from before 0.2, so it does not show the
chooser, the Game Studio or Sample 01.

- Technology line `@html @static @css @lang("en")`: plain HTML, CSS and JavaScript, no server. Kavana checks and
  reviews a project like this but cannot build it (its only technology guide is Vue, Python and Tailwind), so the
  code is written by hand from the reviewed source. See `../CLAUDE.md`, "Every code change goes through Kavana".
- Check the source with the Kavana tool: `kavana check --dir kavana` (the `kavana:kavana` skill has the command).
- `kavana.json` names `"output": "app"`, a folder inside this one that is never built. Kavana deletes files in its
  output folder, so never point it at real code.
