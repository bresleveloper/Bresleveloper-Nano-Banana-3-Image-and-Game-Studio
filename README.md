# NB3 Studio in Kavana

The NB3 Studio app of the `gh-pages` branch, translated into Kavana source.

**Open the project in the Kavana IDE** — one file, runs in your browser, nothing to install:

https://htmlpreview.github.io/?https://github.com/bresleveloper/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/blob/kavana/kavana-ide-nb3.html

## What is here

- `kavana/` — the Kavana project: `kavana.json` holds its settings, `kavana/src/` holds the `.kav` files. Eight files: the site, the stage and its tools, the panels, the dialogs, the top bar, the shell, the `I_StageCommands` interface, and the samples data.
- 40 units in all: one page (`Studio` at "/"), 35 webparts, one interface, one data shape with the six built-in samples.
- Technology line `@html @static @css @lang("en")` — the app is serverless vanilla JavaScript, so the source declares no server. Kavana checks and reviews a project like this; it does not build one yet, because this stack has no build guide.
- `kavana check` on this source: 0 errors, 0 warnings. The review (stage 2) has not run: 61 descriptions wait for their intent lines.

## Where the app lives

The studio app itself (the built HTML, JS, samples and vendor files) is on the `gh-pages` branch. The Kavana source here describes it as it stands there, from commit `ed2cd28`.
