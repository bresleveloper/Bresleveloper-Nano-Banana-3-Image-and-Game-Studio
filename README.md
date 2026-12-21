# NB3 Studio

A picture from Nano Banana 3 is split into layers that stand in 3D as glass sheets.
Stretch the sheets apart, turn them, move or edit any layer, then rebuild the picture with Nano Banana 3,
or save it as PNG, layered SVG, a project file or a video.

[<kbd> Open the studio in the browser </kbd>](https://bresleveloper.github.io/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/app/)

Free to try: **Open ▾ → Samples…** opens six layered pictures, and every tool works on them.
New pictures need an OpenRouter key: paste your own with the **Key** button. It stays in your browser
and goes only to openrouter.ai. A few things need the studio on your computer: video export, and layered SVG
straight from Google (see `docs/KEY.md`).

## Kavana

The studio's page is also written in Kavana, in plain sentences: [`kavana/`](kavana/).
Every change to the studio is made there first, then in the code (see `CLAUDE.md`).

[<kbd> Open the Kavana IDE </kbd>](https://htmlpreview.github.io/?https://github.com/bresleveloper/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/blob/kavana/kavana-ide-nb3.html)

## Run it on your computer

Needs Node.js. There is no install and no build step. Video export also needs ffmpeg.

1. Double-click `start-studio.bat`, or run `node server.js` in this folder and open http://localhost:4577.
2. The key: copy `.env.example` to `.env` and write your key after `OPENROUTER_API_KEY=`, or use the **Key** button.
3. To stop, close the minimized window called NB3 Studio server.

## What is where

- `app/`: the studio, plain HTML, CSS and JavaScript, with three.js in `app/vendor/`.
- `server.js`: the local server, Node built-ins only.
- `kavana/`: the studio described in Kavana.
- `docs/`: the design specs.
- `build/`: the checks, reports and tools.
- `logs/calls.jsonl`: every paid call.

## Road map

1. make it so that i can move items with mouse
2. turn to saas (user account, login, credits, earn money!!)
3. upgrade to a game studio for BN3 based games
