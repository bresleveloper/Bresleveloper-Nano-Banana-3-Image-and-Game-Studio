# NB3 Studio V0.2

Learn what Nano Banana 3 can do by playing with it. Nano Banana 3 is Google's picture model. There are two studios: the
Image Studio takes a picture apart into layers, and the young Game Studio has a first game made of painted pictures.

[<kbd> Open the studio </kbd>](https://bresleveloper.github.io/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/nano-banana-studio/)
[<kbd> Play Sample 01 </kbd>](https://bresleveloper.github.io/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/nano-banana-studio/game-studio/samples/sample-01/)
[<kbd> Open the tutorial </kbd>](https://bresleveloper.github.io/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/nano-banana-studio/image-studio/tutorial.html)

<p>
  <a href="https://bresleveloper.github.io/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/nano-banana-studio/"><img src="docs/v0.2/chooser.webp" width="49%" alt="The studio's first screen: two big cubes, Image Studio and Game Studio"></a>
  <a href="https://bresleveloper.github.io/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/nano-banana-studio/game-studio/samples/sample-01/"><img src="docs/v0.2/sample-01.webp" width="49%" alt="Sample 01, Nuts for Michael: a golden trail runs part way over painted tiles, from a squirrel toward his nut tree"></a>
</p>

Everything runs in your browser, and your work stays there too. Nothing is sent anywhere except the calls to OpenRouter
that you ask for.

## Image Studio

It cuts a picture into layers that stand in 3D like sheets of glass. Pull the sheets apart, turn them, move a layer, and
then let Nano Banana 3 paint the picture again from your changes. Six samples open for free. To generate, split or repaint
a picture you add your own OpenRouter key, which stays in your browser. It is made for a computer screen, and the tutorial
shows you around in six short steps, from opening the studio to saving your work.

## Game Studio

Start a project and write what you want to play, in a chat that sits beside the preview and the assets. Building games
from chat is **not ready yet**: your words are kept in your browser, and nothing is sent or charged.

One game can already be played: **Sample 01, Nuts for Michael**. Turn the painted tiles until the trail is whole, and
Michael the squirrel runs along it to the nuts on his tree. Its eight levels add new things on the way: acorns, rooted
tiles, a bridge and twin tiles. Nano Banana 3 painted the tiles, Michael, the tree and the forest. It is free: no key, no
calls.

## Built with Kavana

This is also a showcase for **[Kavana](https://github.com/bresleveloper/Kavana)**, a language for describing software in
plain sentences. The whole site, the game included, is described in Kavana, an AI reviewer checks those sentences, and
every change to the studio starts there.

## The Kavana IDE, not reviewed

The Kavana IDE is a page that opens a Kavana description in your browser, where you can read it and try changes. This
one shows the Image Studio as it was first written in Kavana: one plain sentence for each part of the page, before
Kavana's reviewer read it. Some of those sentences were corrected later to match the studio.

[<kbd> Open the Kavana IDE, not reviewed </kbd>](https://htmlpreview.github.io/?https://github.com/bresleveloper/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/blob/main/kavana/kavana-ide-nb3.html)

## The Kavana IDE, reviewed

Not published yet. The reviewed description is already in [`kavana/src/`](kavana/src/). Each part of the site now has
three lines: the plain sentence, what the reviewer understood from it, and notes for the builders.

## Docs

- [Research](Research/): game design, games for a layer-aware image model, Nano Banana 3, the studio screens, the web
  technique, the art test and what the art cost
- Version 0.2: [the plan](docs/v0.2/PLAN.md), [the design](docs/v0.2/DESIGN.md) and
  [the acceptance checks](docs/v0.2/ACCEPTANCE.md)
- [The free samples of the Image Studio](docs/SAMPLES.md)
- [The OpenRouter key, and the studio with no server](docs/KEY.md)
- [How the Image Studio looks and behaves](docs/DESIGN.md)
- [The Image Studio's earlier plan](docs/PLAN.md) and [its open questions](docs/questions.md)
- [The studio in Kavana](kavana/README.md), and
  [how its Kavana description was matched to the code](kavana/HANDOFF-REVERSE-MAP.md)
- [Handoff notes, for builders](HANDOFF.md)
- [All the design notes](docs/)

## Roadmap

1. **Image Studio:** done.
2. **Game Studio:** this version, 0.2, in progress. It stays 0.2 until the Game Studio is finished.
3. **A server and a login,** so the studio remembers you. It will not live on GitHub.
4. **A paid service (SaaS),** in a separate private repository based on this one.
