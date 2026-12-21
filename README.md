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



# Ariel notes (the human)

## current braches claude made:
1. main - initial poc by glm 5.3 flash... was really not good
2. claude/vigilant-babbage-1kkqak - when i asked fable to make it good. it became real good.
3. nb3-v2-finish-14dec - not sure, i think its a branch the duet made for himself at 1 point
4. gh-pages - a latest version for running the thing [try it](https://bresleveloper.github.io/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/app/)

## road map

1. make it so that i can move items with mouse
2. turn to saas (user account, login, credits, earn money!!)
3. upgrade to a game studio for BN3 based games




