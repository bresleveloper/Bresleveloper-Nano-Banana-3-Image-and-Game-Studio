# NB3 Studio

Learn what Nano Banana 3 can do by playing with it. Nano Banana 3 is Google's picture model. This studio cuts a picture
into layers that stand in 3D like sheets of glass. Pull the sheets apart, turn them, move a layer, and then let
Nano Banana 3 paint the picture again from your changes.

[<kbd> Open the studio in the browser </kbd>](https://bresleveloper.github.io/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/app/)

The studio runs in your browser, and your work stays there too. Nothing is sent anywhere except the calls to OpenRouter
that you ask for.

It is also a showcase for **[Kavana](https://github.com/bresleveloper/Kavana)**, a language for describing software in
plain sentences. This studio's page is described in Kavana, an AI reviewer checks those sentences, and every change to
the studio starts there.

## Tutorial

There is no tutorial page yet. Until there is one, these first steps show you around:

1. Press **Open the studio in the browser** above.
2. Choose **Open ▾ → Samples…** and press a card. Samples are free: no key and no cost.
3. Drag the picture to turn it, and use the mouse wheel to zoom. Move the **Stretch** slider at the bottom to pull the
   layers apart, or press **All the way**. **Flat** lays them flat again.
4. To move one layer, pick the **Move** tool on the left (or press M) and drag that layer.
5. To make pictures of your own, press **Key** and paste your own OpenRouter key (you can get one at
   [openrouter.ai/keys](https://openrouter.ai/keys)). Then:
   - **Generate** makes a picture from your words;
   - **Split into layers** cuts the picture into layers;
   - **Rebuild** paints the picture again from the layers as you have left them.

   Each call costs a few cents: 5 cents at the usual 1K size. The price is shown before anything is sent.
6. Save your work with **Export ▾**: a PNG picture, a layered SVG (a picture file that keeps its layers), or a project
   file that you can open again later.

Your key stays in your browser and goes only to openrouter.ai. It is meant for testing: on a shared address like
github.io, other pages of the same site can read it.

## The Kavana IDE, not reviewed

The Kavana IDE is a page that opens a Kavana description in your browser, where you can read it and try changes. This
one shows the studio as it was first written in Kavana: one plain sentence for each part of the page, before Kavana's
reviewer read it. Some of those sentences were corrected later to match the studio.

[<kbd> Open the Kavana IDE, not reviewed </kbd>](https://htmlpreview.github.io/?https://github.com/bresleveloper/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/blob/kavana/kavana-ide-nb3.html)

## The Kavana IDE, reviewed

Not published yet. The reviewed description is already in [`kavana/src/`](kavana/src/). Each part of the page now has
three lines: the plain sentence, what the reviewer understood from it, and notes for the builders.

## Docs

- [The free samples](docs/SAMPLES.md)
- [The OpenRouter key, and the studio with no server](docs/KEY.md)
- [How the studio looks and behaves](docs/DESIGN.md)
- [What is left to do](docs/PLAN.md)
- [Open questions](docs/questions.md)
- [The studio in Kavana](kavana/README.md), and
  [how its Kavana description was matched to the code](kavana/HANDOFF-REVERSE-MAP.md)
- [Where the work stands, for builders](HANDOFF.md)
- [All the design notes](docs/)

## Roadmap

In the author's own words:

1. improving this studio a bit
2. upgrade it to a game studio
3. make a real SaaS to make me real money
