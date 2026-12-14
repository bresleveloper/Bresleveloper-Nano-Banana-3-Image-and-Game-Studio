# NB3 Studio
A picture from Nano Banana 3 is split into layers that stand in 3D as glass sheets.
Stretch the sheets apart, turn them, edit any layer, then rebuild the picture with Nano Banana 3.
To start, double-click start-studio.bat, or run `node server.js` in this folder and open http://localhost:4577.
To stop, close the minimized window called NB3 Studio server.
- `app/`: the studio itself, its scripts and its vendor files.
- `logs/calls.jsonl`: every paid call, with its time, what it was, model, cost, and whether it worked.
- `exports/`: the videos saved from the studio.
- `docs/`: the build specs; `docs/NB3.md` is the server spec.
- `_v1/`: the first studio, kept untouched.
- The key is read from `Claude Movies\.env` (line `OPENROUTER_API_KEY`): the server uses the first `.env` it finds in this folder, one folder up, or in `..\Claude Movies\`. It never reaches the browser or a log.
- The server only reads `app/` and writes `logs/` and `exports/`.
