# Game design research: Sample 01, the squirrel trail

Turn the tiles until the trail joins the squirrel (left) to the nut tree (right). 5 columns x 3 rows.
Labels used below: **Fact** = from a linked source. **Computed** = enumerated by script for this document.
**Opinion** = our design judgement, not yet play-tested.

## 1. The short version (opinion)

1. Judge the win by connection, never by comparing angles with a stored answer.
2. Light the trail live from the squirrel outward, after every turn.
3. Make the squirrel react to every gain. He is the progress bar.
4. One new idea per level, and an easier level after a hard one.
5. The win is the best moment of the game: a short hold, the "Ding!", the run, the nuts.
6. No timer, no lives, no fail screen.

## 2. Path puzzles: what exists

| Game | Rule | Lesson for us |
|---|---|---|
| [Pipe Mania](https://en.wikipedia.org/wiki/Pipe_Mania) (1989) | Place pieces from a queue, no rotation, before the liquid arrives. Later: obstacles, one-way pipes, reservoirs, bonus pipes. Crossing your own pipe scores extra | A self-crossing is a treat. Special tiles give variety. Its pressure comes from the clock, which we do not want |
| [Net](https://www.chiark.greenend.org.uk/~sgtatham/puzzles/doc/net.html) | Turn every tile until all are one network with no loops. Tiles joined to the centre are highlighted. Tiles can be locked by the player. Barriers act as hints. One solution by default | Live highlight, locking and fixed hints are proven parts of the genre |
| [KNetwalk](https://docs.kde.org/trunk_kf6/en/knetwalk/knetwalk/rules-strategies-tips.html) | Same family; fewer clicks is a better score | Count turns, not seconds |
| [Infinity Loop](https://gamebrain.co/game/infinity-loop-relaxing-puzzle) | Turn tiles until no end is open; endless levels | Calm look and music carry it; sameness kills it |
| [Tsuro](https://en.wikipedia.org/wiki/Tsuro) | Place path tiles; your piece follows its path | Following a path with a character is fun in itself |
| [Labyrinth](https://en.wikipedia.org/wiki/Labyrinth_(board_game)) | Push a row of maze tiles, then walk to treasure | Things to collect give the path a purpose |

### What players enjoy (facts)
- Infinity Loop reviews collected by [Gamebrain](https://gamebrain.co/game/infinity-loop-relaxing-puzzle) praise simplicity, calm, music and clean visuals.
- [Tatham's notes on solving Net](https://www.chiark.greenend.org.uk/~sgtatham/quasiblog/net-solver/) show where the thinking is: local deductions are easy, whole-board rules are hard.

### What bores them (facts)
- One reviewer on the same Gamebrain page: fun for 13 levels, then "repetitive boredom". Others ask for more challenge. Ads are the top complaint.
- BioShock's pipe game: [PC Gamer writers](https://www.pcgamer.com/uk/best-minigames/) call the puzzles fine in moderation, but "arduous" because there are so many.

The evidence is user reviews and press comment, not controlled studies.

### Conclusion (opinion)
Rotation alone lasts about ten minutes. Eight different levels are better than fifty similar ones.
The main threat is thoughtless tapping: turning each tile in order until something lights up. Decoys, acorns, rooted tiles and linked tiles give a reason to look first.

## 3. Grid facts (computed)

Trail enters the left edge of column 1 and leaves the right edge of column 5. Rows: top, middle, bottom.

**Parity.** Colour the 15 cells like a chessboard: 8 of the corner colour, 7 of the other. A trail alternates colours, so a trail through all 15 must start and end on the corner colour. In columns 1 and 5 those are the top and bottom cells.

| Start row / end row | Longest trail | Trails through all 15 | All simple trails |
|---|---|---|---|
| top / top, bottom / bottom | 15 | 8 each | 126 each |
| top / bottom, bottom / top | 15 | 8 each | 125 each |
| middle / top or bottom, and the reverse | 14 | **0** | 109 each |
| middle / middle | 13 | **0** | 95 |

- So there are exactly 32 full trails. **If the squirrel or the tree stands at the middle row, a 15-tile trail is impossible.**
- For any two cells on this grid, a full trail exists exactly when both are the corner colour. This agrees with the published condition for rectangles ([restated here](https://arxiv.org/pdf/1107.1780), after Itai, Papadimitriou and Szwarcfiter).
- Simple trails with the same row parity have odd length (5, 7, 9...); a middle-to-corner trail has even length.
- A full trail has 5, 7, 9 or 11 straights; the rest are corners.

**Shortcuts.** Keep the tiles of a full trail and allow any turning: 22 of the 32 boards have only the 15-tile connection. The other 10 can also be joined with just 7 or 9 tiles. A board meant to use all 15 must come from the 22, or must reward the long way.

**Luck.** One random shuffle of a full board is already solved with a chance of at most 1 in 524,288. Still, check for it.

## 4. Winning rule

**Recommended (opinion):** trace from the squirrel. Enter a tile by one side, leave by the side it is joined to, go on. The level is won when the trace leaves through the tree's side.

Why not compare with stored angles:
- A straight looks right at two angles. Demanding one of them makes the game look broken.
- Decoy tiles have no right angle.
- Some boards have a second valid trail (section 3). Refusing it is unfair.

Keep the stored solution for hints, for the best turn count and for tests.

**Tile types**
| Tile | Distinct angles | Use |
|---|---|---|
| Straight | 2 | from level 1 |
| Corner | 4 | from level 2 |
| Bridge (two straights, one over the other) | 1 | level 7; the trail passes twice, no choice of way |
| Meadow (no trail) | does not turn | levels 1 and 2 only |
| T junction | 4 | not in this sample |

**T junctions (opinion):** they make the route branch, so the squirrel needs a rule for choosing, acorns on side branches become unclear, and the trace becomes a search. The bridge gives the same visual richness with one certain route. If T is added later: he takes the shortest route, and acorns count only on that route.

**Generation order:** choose the trail, place its tiles, fill the rest with decoys, count all solutions, then scramble. Reject a board if it starts solved, or has a solution you did not intend. For linked tiles, scramble with the same linked turns, so that it can always be undone.

## 5. Level mechanics compared (opinion)

| Mechanic | Adds | Risk | Verdict |
|---|---|---|---|
| Decoy tiles | Reading the board | None | Yes |
| Acorns on the way | A choice: short way or rich way | Must be seen at once | Yes, the best value |
| All 15 tiles | A grand picture | Long; avoid shortcuts | Yes, twice |
| Rooted tiles (cannot turn) | Fixed clues and obstacles | Must look different | Yes |
| Bridge | Surprise, crossing run | Art must read as over and under | Yes |
| Linked tiles (turn together) | Planning | Confusing if the link is subtle | One level, two pairs |
| Turn limit that fails you | Tension | Punishes trying | No |
| Clock | Tension | Stress, unfair to slow hands | No |

## 6. Recommended progression: 8 levels

Pattern: introduce, develop, twist, conclude. This four-step structure is [associated with Nintendo's Koichi Hayashida](https://www.engadget.com/2015/03/17/super-mario-3d-world-design/). A puzzle developer's [account of pacing](https://www.gamedeveloper.com/game-platforms/reflections-on-difficulty-pacing-in-i-puzzledorf-i-) supports easier levels after hard ones: a steady climb made players feel they were not improving.

| # | Name | New idea | Trail | Best turns | Feel |
|---|---|---|---|---|---|
| 1 | First steps | Tap turns a tile | 5 | 2 | Won in seconds |
| 2 | Over the hill | Corners | 7 | 11 | Easy |
| 3 | Lost in the leaves | Decoys: not every tile matters | 9 | 18 | First real thinking |
| 4 | Three acorns | Short way, or long way with acorns | 7 or 13 | 12 or 24 | Choice |
| 5 | The long snake | All 15 tiles, mostly straights | 15 | 20 | Easier, and grand |
| 6 | Old roots | Three tiles cannot turn | 11 | 18 | Deduction |
| 7 | The bridge | The trail crosses itself | 15 steps, 14 tiles | 21 | Surprise |
| 8 | Holding hands | Two linked pairs, all 15 tiles | 15 | 25 | Finale |

### Level data (computed: every board below was solved by exhaustive search)
Turns are quarter turns clockwise. Angle 0: straight = left-right; corner = top-right. Each +1 is one clockwise quarter turn, so a corner is 1 = right-bottom, 2 = bottom-left, 3 = left-top. Rows are listed top to bottom. `I` straight, `L` corner, `X` bridge, `.` meadow. Positions are (column,row) from 0. One linked turn counts once.

| # | Start row, end row | Tiles | Starting angles | Extra | Solutions |
|---|---|---|---|---|---|
| 1 | 1, 1 | `..... IIIII .....` | `00000 00110 00000` | | 1 |
| 2 | 1, 1 | `.LIL. IL.LI .....` | `00110 10011 00000` | | 1 |
| 3 | 0, 2 | `ILLLI LILLL LLLLI` | `13301 30232 22031` | | 1 |
| 4 | 0, 0 | `IILLI ILLLL LLIIL` | `11301 12110 12110` | acorns (2,0) (3,0) (1,1) | 2; 1 takes all acorns |
| 5 | 0, 2 | `IIIIL LIIIL LIIII` | `11110 21111 21111` | | 1 |
| 6 | 2, 0 | `LILLI ILIIL LILLL` | `31331 00101 01123` | rooted (1,1) (2,1) (4,1) | 1 |
| 7 | 0, 0 | `IILIL LIXLI LILLL` | `11113 21030 21122` | bridge (2,1) | 1 |
| 8 | 0, 2 | `LLLLL IIIII LLLLL` | `30330 00000 12111` | linked (1,0)+(1,2) and (3,0)+(3,2) | 1 |

"Solutions" counts different trails, not decoy angles. The builders should repeat this count in the level check.
The perceived difficulty is a guess until people play. If level 3 feels harder than 6, swap them.

## 7. Game feel

### What the research says (facts)
- [CHI 2024 study, 1,699 players](https://spiral.imperial.ac.uk/entities/publication/253c32f5-d124-4a23-88b5-9aaaf114608d): feedback tied to **success** raised every motive measured; simply **amplified** feedback lowered them. Curiosity predicted enjoyment best.
- A [survey of game feel](https://arxiv.org/pdf/2011.09201) reports from an earlier large study by Kao that high juiciness beat both extreme juiciness and none.
- Both concern action games, not puzzles. The direction is useful; the sizes may not transfer.
- [Peggle 2's audio team](https://www.audiogang.org/peggle2-sonic-joy/): each hit plays the next note of a rising scale in the current harmony, and the build-up is tuned to the winning hit.
- [Nielsen Norman Group on animation](https://www.nngroup.com/articles/animation-duration/): about 100 ms for simple feedback, 200 to 300 ms for larger changes, 500 ms starts to drag; ease-out for most entrances.
- [Hidden Folks](https://gamedeveloper.com/design/building-thousands-of-tiny-interactions-into-i-hidden-folks-i-): sound is much cheaper than animation. Once one thing reacts, players expect everything to react.

**Rule (opinion): small feedback for a turn, clear feedback for progress, big feedback only for the win.**

### Recipe (opinion; starting values to tune)
| Event | Picture | Sound |
|---|---|---|
| Press | Tile sinks to 96% at once | none |
| Turn | Lifts, 90 degrees in 180 ms, overshoots about 6 degrees, settles; further taps queue | Soft wooden click, pitch varied slightly |
| Trail grows | Light runs along the new part, 60 ms per tile; small leaves at the new end | One rising scale note per newly joined tile |
| Trail breaks | Light fades in 200 ms; no red, no shake | One soft low note |
| Rooted tile tapped | Small wobble | Dull knock |
| Linked pair | Both turn together, a vine glows between them | Click, doubled |
| Acorn joined | It pops up and glows; goes out if the trail leaves it | Small chime |

Keep input alive during every animation except the win. The state changes at the tap; the animation only follows. Fast players must never wait.

### The squirrel (opinion)
- Idle: breathing, blinking, tail flick, a look at the tree. Vary every 3 to 7 s.
- Watches the tile just turned. As the lit trail grows: sits, then stands, then hops.
- Trail breaks: ears down for half a second. Never sad for long, never scolding.
- Tap him: a hop and a chatter. A toy that costs almost nothing.
- One flat cut-out is enough if code moves it: squash, tilt, hop, flip. A second pose for running and one for holding nuts help most.

### The win moment (opinion; about 3 to 4 seconds)
1. 0.0 s: the last tile settles. Input locks. Hold 150 ms of quiet.
2. 0.15 s: "Ding!" The whole trail flashes once from left to right.
3. 0.4 s: he crouches, then runs. 120 to 160 ms per tile, so 15 tiles take about 2 s. He leans into corners; leaves fly; acorns are collected with rising notes.
4. He jumps to the tree. Nuts fall. Happy chatter.
5. Stars appear, then one large "next" button. A tap at any time skips to this step.

The run must follow the player's own trail through the tile centres and side midpoints. It is the proof that the player's work mattered.

## 8. Rewards, hints, undo

**Stars (opinion).** One for arriving. Two for at most twice the best number of turns + 2. Three for at most best + 2. In level 4, "best" is the way with all acorns (24). Show the best as a friendly goal after the win, not as a countdown during play. Acorns are counted separately. Replaying never lowers a result.

**Turn count.** Undo does not refund a turn in the star count, otherwise the stars mean nothing. Only the clockwise tap is counted; if a reverse turn is offered, recompute the best numbers in section 6, which assume clockwise only.

**Hints.**
- Fact: in [a study of 50,000 students](https://grail.cs.washington.edu/wp-content/uploads/2015/08/orourke2014hsm.pdf), all four hint designs did worse than no hints in an educational game. So hints should not push themselves in.
- Opinion: one hint button, two steps. First use: the first wrong tile on the way glows. Second use: it turns itself to the right angle. No cost, no shame. After about 40 s without progress the button may breathe once; nothing more.
- The hint must respect linked tiles and any valid trail the player is already building.

**Undo and restart.** Every turn can be undone by three more taps, so undo is a comfort. Restart is needed. Undo matters most with linked tiles.

## 9. Teaching without words

Facts, from [George Fan's ten tutorial tips](https://gamedeveloper.com/design/gdc-2012-10-tutorial-tips-from-i-plants-vs-zombies-i-creator-george-fan): let players do rather than read; often doing it once is enough; spread the teaching out; few words, about eight at most; help only those who go wrong; let looks explain function.

Applied (opinion):
- Level 1: only two tiles are wrong. After 2 s without a tap, a paw print taps on one of them. It stops for ever after the first turn.
- The lit trail stops at the bad tile, so the eye goes there.
- Tiles that turn have a raised edge. Meadow is flat. Rooted tiles have visible roots or stones over the edge. Linked tiles share a vine and a shape mark.
- Level 4: the squirrel looks at the acorns in turn before play starts.

## 10. Art rules that the game depends on (opinion)

- The trail must cross each tile side **at the exact midpoint, at the same width**. Otherwise only one arrangement looks joined.
- Ask for soft, even light from above. A baked side shadow points the wrong way after a turn. Let the code draw shadows and light.
- Small gaps or bevels between tiles hide small mismatches in the paint.
- Prefer a small set of painted tiles (straight, corner, bridge, meadow, two variants each) reused in all levels. One painted 15-tile picture serves only one level.
- Test each tile automatically: the trail colour at the side midpoints must match the tile's declared openings.

## 11. Feature list for one night (opinion)

**Must**
- Win by tracing; 8 levels as data; a check that solves each level
- Turn animation with a queue; live lit trail
- Squirrel: idle, looks, hop, run along the trail; tree with nuts
- "Ding!" and win sequence; next, restart, level choice
- Mute button; reduced motion; keyboard play; wide and tall screens
- Paw-print teaching in level 1

**Should**
- Rising notes as the trail grows; acorns; rooted, linked and bridge tiles
- Hint in two steps; stars; progress saved in the browser
- Leaves and dust; tap the squirrel

**Could**
- Undo; slow parallax of the background with the pointer
- Day, dusk and night looks by tinting; free play with generated boards
- A small celebration when all levels are done

**Not in this sample**
- Timer, lives, shop, online scores, T junctions, long story

If time runs out, cut from the bottom of "should". Ship 5 polished levels rather than 8 rough ones: keep 1, 2, 3, 4 and 5.

## 12. Accessibility and children

| Topic | Source (fact) | For this game (opinion) |
|---|---|---|
| Touch size | [NN/g](https://www.nngroup.com/articles/children-ux-physical-development/): 2 x 2 cm for ages 3 to 5. [WCAG](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html): 44 x 44 CSS px (level AAA) | The whole cell is the target, with no dead gaps. Buttons at least 56 px. A 360 px wide phone gives about 70 px per cell: above WCAG, below 2 cm. Wide mode is better for small children |
| Gesture | NN/g: tapping is among the first gestures learned; long, precise dragging is hard | Tap only. No drag, no double tap, no long press |
| Colour | [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/full-list/): no essential information by colour alone | Lit trail is also brighter, moving and edged. Linked pairs share a shape |
| Sound | Same source: nothing essential by sound alone; separate mutes | Every sound has a visible twin. Effects and music mute apart; remember the choice |
| Sound start | [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices): create or resume audio inside a user gesture | Start audio on the first tap; no error if blocked |
| Motion | [MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion): respect `prefers-reduced-motion`; scaling and panning large objects can trigger discomfort | No parallax, no overshoot, no camera movement; turn in 100 ms; the squirrel still travels, calmly |
| Flashing | Game Accessibility Guidelines: avoid flicker | One soft flash at the win |
| Failure | [Unpacking](https://www.gamedeveloper.com/design/unpacking-the-design-pillars-of-a-chill-puzzle-game): no scores and no fail states | No fail state |
| Keyboard | Game Accessibility Guidelines: support more than one input device | Arrows move, Space turns, visible focus. Name tiles for screen readers |

**Tall phones:** keep 5 x 3 across the full width. Put the squirrel above the start side and the tree by the end side; never turn the board, or level data and art stop matching.

## 13. Open points

- Nothing here has been play-tested. Watch two or three people play levels 1 to 4 without help, one of them a child.
- Measure: seconds to the first tap, turns compared with best, hint use, where they stop.
- Not found: solid data on how long players stay with rotation puzzles, or a controlled study of game feel in puzzle games.
