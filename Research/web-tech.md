# Web tech for Sample 01: Three.js r160, phone, sound, tests

Researched 22 Dec 2026. `app/vendor/three` is **r160**. Its only addon is `TransformControls` and `vendor/` stays
unchanged, so everything else below is core three.js or the game's own code. "(r160)" means read in that file.

**In short:** orthographic camera tilted about 30 degrees; extruded rounded tiles with unlit materials; HTML buttons over
the canvas for input; a small tween of our own; draw only when something moves; turn the board on portrait phones;
synthesised sound; seeded tests with a read-only hook.

## 1. Camera

**Facts:** an [OrthographicCamera](https://threejs.org/docs/#api/en/cameras/OrthographicCamera) keeps size independent of
distance; a perspective camera shrinks far rows.

**Recommendation:** orthographic, board flat on XZ, camera tilted 25 to 35 degrees from straight down. All tiles stay the
same size, each projects to an exact rectangle, and slab sides plus standing sprites still read as 2.5D. To fit: project
the 8 corners of the content box (board, start and goal pads, sprite heights) with `camera.matrixWorldInverse`, take
min and max, widen to the canvas aspect, set `left/right/top/bottom`, call `updateProjectionMatrix()`. Art must match:
tiles painted straight from above, squirrel and tree from the side and slightly above.

## 2. Rounded tiles with textured tops

**Facts (r160):** [ExtrudeGeometry](https://threejs.org/docs/#api/en/geometries/ExtrudeGeometry) puts the two caps in
material group 0 and walls plus bevel in group 1; default cap UVs are the shape's own x and y.

**Recommendation:** one shared geometry, materials `[top, side]`, no lights (`MeshBasicMaterial`, sides a darker colour),
no shadow maps (a soft gradient picture under board and sprites).

```js
const s = 1, h = s / 2, r = 0.08, sh = new THREE.Shape();
sh.moveTo(-h + r, -h).lineTo(h - r, -h).quadraticCurveTo(h, -h, h, -h + r).lineTo(h, h - r)
  .quadraticCurveTo(h, h, h - r, h).lineTo(-h + r, h).quadraticCurveTo(-h, h, -h, h - r)
  .lineTo(-h, -h + r).quadraticCurveTo(-h, -h, -h + r, -h);
const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 6 });
const pos = geo.attributes.position, uv = geo.attributes.uv, cap = geo.groups[0];
for (let i = cap.start; i < cap.start + cap.count; i++) uv.setXY(i, pos.getX(i) / s + 0.5, pos.getY(i) / s + 0.5);
geo.rotateX(-Math.PI / 2); // lies flat, top face up, picture upright
```

A turning square is wider on its diagonal (1.41 sides): while it turns, lift it by more than its thickness so it does not
cut into its neighbours.

## 3. Picking

**Recommendation:** a transparent HTML button over each tile, placed from the projected corners after every fit. Mouse,
touch, keyboard, screen reader and Playwright then share one path. Set
[`touch-action: manipulation`](https://developer.mozilla.org/en-US/docs/Web/CSS/touch-action) to avoid double-tap zoom.

**Alternative:** `Raycaster.setFromCamera`, then `ray.intersectPlane` with the plane of the tile tops and floor to column
and row. Steadier than intersecting meshes while tiles move.

## 4. Tweening without a library

```js
const tweens = new Set();
const ease = { outCubic: (k) => 1 - (1 - k) ** 3, outBack: (k) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2 };
function tween(ms, fn, apply) { tweens.add({ t0: performance.now(), ms, fn, apply }); requestRender(); }
function step(now) { for (const t of tweens) { const k = t.ms ? Math.min(1, Math.max(0, (now - t.t0) / t.ms)) : 1; t.apply(t.fn(k)); if (k === 1) tweens.delete(t); } }
```

**Recommendation** (more curves: [easings.net](https://easings.net)):

- Take progress from timestamps, not from summed and capped frame steps. The present stage caps a step at 0.1 s
  (`app/js/stage/stage.js`), so its animations crawl at low frame rates.
- Tile turn: keep a turn count, target angle `-count * PI / 2`, never reduced, so it never unwinds. A tap during a turn
  retargets from the current angle. About 180 ms with a slight overshoot.
- Squirrel: walk the same geometry the art shows (straight segment, or quarter circle of half a tile), by distance at
  constant speed, hopping with `abs(sin)`.
- Win test on openings (a 4-bit mask that rotates with the tile), not on angles: a straight tile looks the same after 180.

## 5. Billboard sprites with alpha

**Facts (r160)**

- `SpriteMaterial` is transparent by default; `sprite.center` sets the anchor.
- The sprite shader takes the length of the matrix columns as scale, so **`scale.x = -1` does not mirror a Sprite**.
- Transparent objects are drawn by `renderOrder`, then back to front.

**Recommendation:** `THREE.Sprite` with `center.set(0.5, 0)` (feet), `alphaTest: 16 / 255` (drops the faint alpha dust of
the model's PNGs), `depthWrite: false`. Mirror with a cloned texture, `repeat.x = -1`, `offset.x = 1`. Only if dark
fringes appear: `texture.premultiplyAlpha = true` with custom blending `One, OneMinusSrcAlpha` (do not also set
`material.premultipliedAlpha`, which multiplies a second time).

## 6. Particles

**Recommendation:** one reused `THREE.Points` of about 80 points with a small canvas-drawn leaf or star, gravity in JS,
gone after 1.2 s. With an orthographic camera `size` is in screen (CSS) pixels, and r160 multiplies it by the pixel ratio
itself; keep the product under about 64, since devices cap point size. No particles with reduced motion.

## 7. Frame rate and software WebGL

**Facts**

- Chrome is removing the automatic SwiftShader fallback: context creation fails instead
  ([Chromium docs](https://chromium.googlesource.com/chromium/src/+/main/docs/gpu/swiftshader.md),
  [Chrome 138](https://developer.chrome.com/blog/chrome-138-beta)). A machine without a usable GPU may get no WebGL;
  r160 then throws `Error creating WebGL context`.
- The studio's own stage has been seen at 1.5 to 6 fps in software WebGL.

**Recommendation**

- [Render on demand](https://threejs.org/manual/#en/rendering-on-demand): a `requestRender()` flag, a loop only while
  tweens or particles live, one frame on resize and on texture load. Idle then costs nothing.
- Wrap `new THREE.WebGLRenderer()` in `try/catch` and show a plain message; handle `webglcontextlost`.
- If frames take over 40 ms: pixel ratio 1, fewer particles, no idle motion. `antialias` is fixed at creation.
- Keep the scene tiny: no lights, shadows or post-processing.

## 8. Textures, colour, pixel ratio, resize

**Recommendation**

- Tiles 512x512, sprites up to 512 tall, backdrop up to 1024. Cut sheets into separate canvases (an atlas bleeds across
  cells in mipmaps). Power-of-two sizes are safe everywhere.
- Set `texture.colorSpace = THREE.SRGBColorSpace` on every colour texture, canvas textures included; leave tone mapping
  off. Unlit materials then show the art's own colours
  ([colour management](https://threejs.org/docs/#manual/en/introduction/Color-management)).
- `anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())` on tile tops; 1 in low quality.
- `setPixelRatio(Math.min(devicePixelRatio, 2))`. A `ResizeObserver` on the stage box calls
  `renderer.setSize(w, h, false)`, refits, redraws. Use `100dvh`, `viewport-fit=cover` and `env(safe-area-inset-*)`
  ([responsive](https://threejs.org/manual/#en/responsive)).

## 9. A 5x3 board on a 390x844 portrait phone

Rough sizes, with about 200 px kept for the header and buttons and one extra pad at each end of the path:

| option | tile side | judgement |
|---|---|---|
| A. keep it wide, fit the width (7 across) | about 53 px | simple; small art, most of the height empty |
| B. turn the board 90 degrees (3 across, 7 down) | about 105 px | about 4 times the tile area; same logic |
| C. ask to rotate the phone | wide-screen size | friction; [`orientation.lock`](https://developer.mozilla.org/en-US/docs/Web/API/ScreenOrientation/lock) does not work in Safari |
| D. pan or zoom | any | a puzzle must be seen whole |

**Recommendation:** B, chosen by arithmetic rather than by device: compute the tile side both ways from the stage box and
take the larger. The logic stays 5x3; only the board group turns (start at the bottom, tree on top, so the squirrel
climbs to it). Sprites stay upright, and arrow keys follow the screen. The usual touch target is 44 px
([WCAG](https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html),
[Apple](https://developer.apple.com/design/human-interface-guidelines/accessibility)): A only just clears it, B has room
to spare.

## 10. Sound, with no audio files

**Facts**

- An `AudioContext` made before a user gesture starts suspended
  ([Chrome](https://developer.chrome.com/blog/autoplay)).
- Gestures that count: `keydown` (not Esc), `mousedown`, `pointerdown` with a mouse only, `pointerup` with touch or pen,
  `touchend` ([HTML](https://html.spec.whatwg.org/multipage/interaction.html#tracking-user-activation)). So unlock on
  `click` or `pointerup`, not on a touch `pointerdown`.
- iOS: the silent switch mutes Web Audio by default.
  [`navigator.audioSession.type = 'playback'`](https://developer.mozilla.org/en-US/docs/Web/API/AudioSession)
  (experimental) overrides it, and can stop other apps' music. After a call or app switch a context can stay
  `interrupted` ([spec issue](https://github.com/WebAudio/web-audio-api/issues/2585)).

**Recommendation:** create or resume on the first click or key, and again on any later gesture while the state is not
`running`; suspend when the page is hidden; respect the silent switch; master gain with effect and music buses; a mute
button remembered in `localStorage`; music off until the player turns it on. Exponential ramps cannot reach 0: ramp to
0.0001.

| sound | synthesis |
|---|---|
| tile turn | triangle 300 to 500 Hz in 70 ms plus a 20 ms noise tick |
| Ding | sine C6 then E6, each with a partial at 2.76 times its pitch (bell), 1.2 s decay |
| squirrel chatter | 8 square chirps of 30 ms, 1.2 to 2.2 kHz, band-passed |
| nut grab | 3 short high-passed noise bursts |
| music loop | 8 bars, C pentatonic, soft marimba-like sine, about 90 bpm |

Schedule music 100 ms ahead from a 25 ms timer
([a tale of two clocks](https://web.dev/articles/audio-scheduling)).

## 11. prefers-reduced-motion

**Recommendation:** read
[`matchMedia('(prefers-reduced-motion: reduce)')`](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)
and listen for changes. Reduced means: turn in 80 ms or less with no overshoot or lift, no particles, no camera moves,
the squirrel slides without hops, no idle motion. Keep the sound and a still "Ding!"
([WCAG 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions.html)).

## 12. Keyboard

**Recommendation:** the tile buttons form a grid with one tab stop
([ARIA grid pattern](https://www.w3.org/WAI/ARIA/apg/patterns/grid/)): arrows move, Enter or Space turns clockwise,
Shift+Enter turns back, R restarts, M mutes. A visible focus ring, labels such as "row 2, column 3, path left to bottom",
and an `aria-live` line that announces the win.

## 13. Testing with Playwright

**Facts:** [`page.clock.install()`](https://playwright.dev/docs/clock) (1.45 and later) fakes `requestAnimationFrame`,
timers, `Date` and `performance`; `runFor` fires animation frames. Canvas pixels read back reliably only right after a
draw or with `preserveDrawingBuffer`.

**Recommendation**

- URL switches: `?seed=7` (scramble from a seeded generator such as
  [mulberry32](https://github.com/bryc/code/blob/master/jshash/PRNGs.md), never `Math.random` in game logic), `?anim=0`
  (tweens finish at once, no particles), `?mute=1`.
- A read-only hook:
  `Object.defineProperty(window, '__game', { value: Object.freeze({ state: () => structuredClone(snapshot()) }) })` with
  `seed, turns, openings, solved, busy, audio, frames`.
- Play through real input (click or tap the tile buttons), work out the needed turns from the state, assert "not solved"
  one tap before the end, then solved and squirrel at the tree. Wait on `busy === false`, not on time. Any console error
  fails.
- Run at 1440x900 with a mouse and 390x844 with `hasTouch` and `isMobile`; once with
  `emulateMedia({ reducedMotion: 'reduce' })`; once with `--disable-3d-apis` to see the no-WebGL message.
- Without a GPU launch with `--use-angle=swiftshader --enable-unsafe-swiftshader`, and prefer `?anim=0` to `runFor`,
  which draws every 16 ms step. Animate for real in one test only.
- Screenshots are for looking at; do not compare pixels between machines.
