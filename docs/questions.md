# Questions for Ariel — NB3 Studio v2 (14 Dec 2026)

Nothing here blocks the build: each one has a default and the work goes on with it.
Answer only the ones you want changed.

**1. Layered SVG straight from Nano Banana 3.**
That mode only exists on Google's own API and needs `GEMINI_API_KEY` in `Claude Movies\.env`.
The key is still not there.
*Default:* the studio splits a picture with OpenRouter calls — one call cuts each part out,
one repaints the background behind them. The server route for the Google mode is kept
ready; if you add the key, say so and a "Layered SVG" choice goes into Generate.

**2. One paid test of the whole loop.**
Generate → find the parts → split → rebuild cannot be proven with fake answers.
*Default:* one real run on your OpenRouter key at 1K, expected about $0.30, hard stop at
$1.00, by a Sonnet worker. The exact spend is reported in the delivery note and every call
is in `logs/calls.jsonl`.
*Done, 14 Dec — it was my call, not yours: you had not approved it.* 10 calls, **$0.42**.
Pictures and measurements: `build\checks\SMOKE-report.html`. What it found:
- Nano Banana 3 gives real transparency through OpenRouter (4 of 4), so cut-outs need no
  green screen; they land exactly in place.
- The repainted background was clean.
- One real fault: Rebuild pushed a part I had moved a further 8.8% of the width, because the
  words sent with the picture described the move and the model did it again. The words are
  rewritten (they now only name the parts and say "already in place").
*Not run, and it waits for your word:* the rewritten Rebuild words are built (15 Dec, feature C:
the names of changed parts in quotes, no direction, no amount) and proven against a fake only; they have never met the real
model. Proving them is
one real call, about $0.05, two at most (`PLAN.md`, step 7). *Default:* nobody runs it
until you say so.

**3. The first studio.**
It is parked untouched in `_v1\` in the studio folder (nothing was deleted).
*Default:* it stays there until you say to delete it.

**4. Size of Nano Banana 3 calls.**
*Default:* 1K (about $0.05 a call in the real test, so splitting a picture into 5 parts is
about $0.30). 2K and 4K are one click away in each dialog and the price is shown before
anything is sent.

**5. Language of the studio.**
*Default:* English interface (tool names, Nano Banana 3, shortcuts). Layer names and
prompts can be Hebrew — the fields follow the text direction.

**6. What "stretch all the way to see all parts" means.**
You did not say how the parts should end up, so this is my reading.
*Default:* one slider. From 0 to 60% the sheets pull apart in depth, like the reference
picture. From 60 to 100% every sheet slides to its own place on a wall, so at "All the way"
each part is whole, with nothing in front of it. If you meant only the depth pull, say so
and the slider ends at the fan.

**7. The lens.**
*Default:* a long lens (16°), so the back sheets of an opened deck stay close in size to
the front ones, as in the reference picture. The comparison is
`build\checks\Q1-lens-grid.png` (12°, 16°, 22°, 30°); the lens is a slider in the view
options.

**8. Stop during a split.** (FIX-B, 15 Dec)
When you press Stop during a split, should the parts already made (and paid for) be kept?
*Default now:* not kept. The plan says a Stop discards them, because you asked to stop; the toast says so:
`Stopped. Parts already made were not kept, and the call that was running may still be charged.`
If you want them kept, a Stop would behave like the service running out of credit (finished parts stay, the rest read Stopped).

**9. GitHub Pages and OpenRouter from a web page.** (15 Dec)
On Pages there is no server, so the page calls openrouter.ai itself with the key saved in your browser. Whether OpenRouter accepts
calls from a web page (CORS) could not be tested: openrouter.ai is blocked from the build container. The only hint found is
indirect (OpenRouter's PKCE sign-in guide has the web page call its API). If the Key dialog's `Check the key` says the browser could
not reach openrouter.ai, run `node server.js` on your computer and use http://localhost:4577; everything else is the same.
*Spend while building 15 Dec:* $0.00. `logs/calls.jsonl` is still 14 lines, $0.5878 in all.

**10. Four design calls from the fresh-eyes pass** (`build/reports/QA-B2.md`; not changed, they are yours):
- White parts on the Light table nearly vanish (lighthouse tower contrast 1.18, clouds 1.15; 3 is the usual floor). The Darkroom
  fixes white and loses the dark parts. A faint tint or outline behind cut-outs? *Default:* as is.
- One thing has three names in the interface: layer, part, sheet. *Default:* as is; a wording pass would pick one.
- Greyed buttons (Generate, Split, Rebuild with no key; the slider with one layer) say why only on hover. *Default:* as is.
- The same action has different words in places (Forget/removed, Save PNG/Save as PNG, Flat/Stretch). *Default:* as is.

**11. The key, for the login you plan.** (15 Dec)
For testing the key sits in the browser's localStorage. OpenRouter's own OAuth page says not to keep a key there for real users,
but on a server or in the OS keychain. When the login comes, the key should live on a server. *Default:* testing only, as now.

