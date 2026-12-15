# NB3 Studio
A picture from Nano Banana 3 is split into layers that stand in 3D as glass sheets.
Stretch the sheets apart, turn them, edit any layer, then rebuild the picture with Nano Banana 3.
To start, double-click start-studio.bat, or run `node server.js` in this folder and open http://localhost:4577.
To stop, close the minimized window called NB3 Studio server.
Or open the web copy, no install: https://bresleveloper.github.io/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/
(the `gh-pages` branch; GitHub Pages must be switched on once: Settings → Pages → Deploy from a branch → `gh-pages`, root).
There the page calls openrouter.ai itself; video export needs `node server.js`.
To play for free: **Open ▾ → Samples…** (six layered pictures in `app/samples/`). Paid calls need a key: the **Key** button.
- `app/`: the studio itself, its scripts and its vendor files.
- `logs/calls.jsonl`: every paid call, with its time, what it was, model, cost, and whether it worked.
- `exports/`: the videos saved from the studio.
- `docs/`: the build specs; `docs/NB3.md` is the server spec.
- `_v1/`: the first studio, kept untouched.
- The key: the **Key** button in the top bar saves an OpenRouter key in this browser (for testing; `docs/KEY.md`); the page sends it only to the studio server, or straight to openrouter.ai when no server answers (a static copy of `app/`). It wins over the `.env` key. Without it the server reads `Claude Movies\.env` (line `OPENROUTER_API_KEY`): the first `.env` in this folder, one folder up, or in `..\Claude Movies\`. No key reaches a log or an error sentence.
- The server only reads `app/` and writes `logs/` and `exports/`.
