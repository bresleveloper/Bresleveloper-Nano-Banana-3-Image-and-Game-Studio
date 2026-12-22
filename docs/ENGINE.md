# ENGINE — the 3D stage (S1)

Files: `nano-banana-studio/image-studio/js/stage/{stage,rig,sheets,gizmo,navcube,labels}.js`, harness
`nano-banana-studio/image-studio/dev/stage-test.html` + `nano-banana-studio/image-studio/dev/stage-test.js`. Read `CONTRACT.md` first (data shapes §4,
store §6, Stage API §7.1, checks §10).

The stage is the product. A layered picture stands in space as a deck of glass sheets. It
must feel like a physical object on a light table: immediate, smooth, exact.

## 1. Renderer and colour — pinned

```js
import * as THREE from 'three';
THREE.ColorManagement.enabled = false;            // BEFORE any Color/material is created
renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true,
                                     powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;   // raw passthrough: screen colour == picture colour
renderer.setClearColor(0x000000, 0);              // the stage background is CSS behind the canvas
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.sortObjects = true;                      // we set renderOrder ourselves, every frame
```

No lights, no tone mapping, no shadows, no fog, no post-processing. Flat from the front,
the 3D picture must match the 2D picture pixel for pixel in colour.

Layer texture (from `layer.bitmap`, a canvas):

```js
tex = new THREE.CanvasTexture(layer.bitmap);
tex.colorSpace = THREE.NoColorSpace;  tex.premultiplyAlpha = true;
tex.generateMipmaps = true;  tex.minFilter = THREE.LinearMipmapLinearFilter;  tex.magFilter = THREE.LinearFilter;
tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
```

Layer material — premultiplied blending, so cut-out edges have no dark or white fringe:

```js
new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: true,
  side: THREE.DoubleSide, toneMapped: false, premultipliedAlpha: false,     // the TEXTURE is premultiplied
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
// opacity o:  material.opacity = o;  material.color.setScalar(o);          // rgb AND alpha scale together
```

Every other drawn thing (pane lines) outputs premultiplied colour with the same blend setup.
Seen from behind a sheet shows its picture mirrored — correct for glass, keep it.

## 2. Units and scene graph

`U = max(frame.w, frame.h)`; world unit = frame px / U; `fw = frame.w/U`, `fh = frame.h/U`.
World: x right, y up, z toward the viewer. The camera never rotates; the deck does.

```
scene
 ├─ deck (Group)                 quaternion = rig.Q
 │   └─ sheet[i] (Group)         position = layout position (§4), smoothed
 │        ├─ pane (Mesh)         the glass outline, size fw·PANE_K × fh·PANE_K (stays home)
 │        └─ pivot (Group)       the layer's own transform (§3)
 │             ├─ image (Mesh)   PlaneGeometry(box.w/U, box.h/U), the layer material
 │             └─ boxLine (Mesh) content outline, only while selected
 └─ gizmo (TransformControls)
camera (PerspectiveCamera), looking down −Z
```

Constants: `PANE_K = 1.08`, pane corner radius `0.055 · min(paneW, paneH)`,
`FAN_END = 0.6`, `GAP_FAN = 0.55`, `GAP_EPS = 0.0006`, `ORBIT_SPEED = 0.0055` rad/px,
`SPIN_DEG_PER_S = 20`, `SMOOTH = 12` (1/s), `FIT_MARGIN = 1.06`, zoom range 0.2–20, fov range 8–80.

## 3. Layer transform ↔ pivot

```js
cx =  (box.x + box.w/2 - frame.w/2) / U;      cy = -(box.y + box.h/2 - frame.h/2) / U;
pivot.position.set(cx + t.x/U, cy - t.y/U, t.z/U);
pivot.rotation.set(-rad(t.rx), rad(t.ry), -rad(t.rz), 'XYZ');     // artwork space is y-down: x and z flip sign
pivot.scale.set(t.sx, t.sy, 1);
```

Back (after a gizmo or drag edit):

```js
t.x = (pivot.position.x - cx) * U;  t.y = -(pivot.position.y - cy) * U;  t.z = pivot.position.z * U;
e = new THREE.Euler().setFromQuaternion(pivot.quaternion, 'XYZ');
t.rx = -deg(e.x);  t.ry = deg(e.y);  t.rz = -deg(e.z);  t.sx = pivot.scale.x;  t.sy = pivot.scale.y;
```

Round on write: positions 0.1 px, angles 0.1°, scale 0.001. The deck's view rotation uses the
same mapping: `Q = quaternion(Euler(-rad(rot.x), rad(rot.y), -rad(rot.z), 'XYZ'))` and back.

## 4. Layout — where each sheet stands

Pure function of `(visible layers back→front, view.stretch s, view.arrangement, viewport aspect)`.
`n` = number of visible layers, `k` = 0 (back) … n−1 (front).

**AMENDED 14 Dec — one continuous stretch (this is `arrangement: 'depth'`, the default and
the only one with a control).** Measured on the first build: a deck separated only in depth
needs a row n sheets long, so at full stretch eight sheets came out 55–75 px wide. Seeing
"all parts" must not mean seeing them tiny. So the one slider does two things in a row:
first the deck pulls apart in depth (the fan), then — all the way — every sheet slides out
to its own place side by side, where each part is seen whole and none hides another.

```
FAN_END = 0.6 ; GAP_FAN = 0.55 ; GAP_EPS = 0.0006
d   = min(1, s / FAN_END)                          // slider 0 → 0.6: pull apart in depth
t   = max(0, (s - FAN_END) / (1 - FAN_END))        // slider 0.6 → 1: lay out side by side
g   = pow(t, 1.25)
gap = GAP_EPS + GAP_FAN · pow(d, 1.7)
z_k = (k - (n-1)/2) · (GAP_EPS + (gap - GAP_EPS)·(1 - g))
(gx, gy) = this sheet's grid cell, exactly as in "grid" below with e = 1
target_k = (gx·g, gy·g, z_k)
hw = fw·PANE_K/2, hh = fh·PANE_K/2
```

At `s = 0.6` the deck is a pure fan (0.55 picture-lengths between neighbours); at `s = 1` it
is a flat wall of sheets, front layer top-left, every one whole. `GAP_MAX` is gone.

**grid** (`arrangement: 'grid'` — the pure side-by-side layout at any stretch; kept for the
`arr=grid` debug parameter, no control in the interface):

```
e = 1 - pow(1 - s, 3)
cellW = fw·PANE_K·1.10 ; cellH = fh·PANE_K·1.16
cols  = the c in 1..n that minimises |log((c·cellW) / (ceil(n/c)·cellH) / viewportAspect)| ; rows = ceil(n/cols)
j     = n-1-k                                  // reading order: the FRONT layer is top-left
col = j % cols ; row = floor(j / cols) ; inRow = (row < rows-1) ? cols : n - cols·(rows-1)
gx = (col - (inRow-1)/2)·cellW ; gy = ((rows-1)/2 - row)·cellH
target = (gx·e, gy·e, (k - (n-1)/2)·GAP_EPS)
R = sqrt((e·(cols-1)/2·cellW + hw)² + (e·(rows-1)/2·cellH + hh)²)
```

Hidden layers: `sheet.visible = false`, excluded from `n`.

Smoothing, every frame: `a = 1 - exp(-dt·SMOOTH)`; `sheet.position.lerp(target, a)`;
`Rs += (R - Rs)·a`. So a slider move, a reorder, a hide, an arrangement switch all glide.
In **instant mode** (`setInstant(true)`, `prefers-reduced-motion`, `renderStill`) `a = 1`.

## 5. Camera and auto-framing

The whole deck always fits **as large as it can**, however far it is stretched and whichever
way it is turned; zoom is the user's factor on top. (Amended 14 Dec: a bounding-sphere fit
wasted most of the stage once the deck was pulled long — a 13-layer deck came out with
sheets 160 px wide. The fit is now exact for the deck's box.)

```
insets = { top:16, right:16, bottom:96, left:64 }      // px kept clear for overlays; setSafeInsets() changes them
safeW = w - insets.left - insets.right ; safeH = h - insets.top - insets.bottom
tv = tan(rad(fov)/2)                                   // vertical half-angle tangent for the full height h
th = tv·safeW/h ; ts = tv·safeH/h                      // half-angle tangents of the safe area

B = the deck's half-extents in its own space, from the layout TARGETS (not the smoothed positions):
    B.x = max_k |target_k.x| + hw ; B.y = max_k |target_k.y| + hh ; B.z = max_k |target_k.z|

// exact framing (second amendment, 14 Dec): the smallest distance at which the box fits the
// safe area, AND the sideways camera offset that centres its picture there. In perspective the
// near end of a turned deck is bigger than the far end, so centring on the deck's own centre
// wasted about a quarter of the stage.
for the 8 corners c = (±B.x, ±B.y, ±B.z), p = Qx·c :
    Ap = max(p.z + p.x/th) ; Am = max(p.z - p.x/th) ; Bp = max(p.z + p.y/ts) ; Bm = max(p.z - p.y/ts)
need(Qx) = max((Ap + Am)/2, (Bp + Bm)/2)
off(Qx)  = ( th·(Ap - Am)/2 , ts·(Bp - Bm)/2 )         // where the camera axis must sit, in world x, y
fitTarget = FIT_MARGIN · need(Q) ; offTarget = off(Q)
            // while view.spin is on, or a still asks for fit:'turn': take Ap, Am, Bp, Bm as maxima over
            // Q·qY(k·10°), k = 0…35 too — a turntable keeps one steady distance and centre
fitD += (fitTarget - fitD)·a ; fitOff += (offTarget - fitOff)·a      // the §4 smoothing; instant mode: a = 1
D   = fitD / view.zoom
wpp = 2·D·tv / h                                       // world units per CSS px at the deck centre
camera.position.set(view.pan.x + fitOff.x - (insets.left - insets.right)/2·wpp,
                    view.pan.y + fitOff.y + (insets.top - insets.bottom)/2·wpp, D)
camera.near = max(0.001, D·0.02) ; camera.far = D·3 + 4·|B| + 10
```

`FIT_MARGIN = 1.06`. `Rs` and the sphere radius `R` of §4 are no longer used for framing
(`debugState().radius` = `|B|`). `renderStill` and the captures use insets 0.

**As built (S1 rounds 2–3; `rig.js` `fitFor` is the truth, the block above is its skeleton):**
- The margin acts on the **extent**, not the distance: the limiting side fills exactly
  1/1.06 = 0.9434 of the safe area in every state (288-state sweep: 0.9434 … 0.9434, centre
  0.00 px off). Multiplying the distance left straight-on decks of 7–13 layers at 84–90%.
- The fit uses the **4 pane corners of every sheet**, not the 8 box corners (the box reached
  only 0.884 with the centre 23.5 px off for 8 layers at stretch 1), and the closed-form
  offset is refined by bisection at the distance actually used (alone it was up to 57 px off).
- The safe area is applied as a **lens shift** (`camera.setViewOffset`), not a sideways camera
  move: the move is exact only at z = 0 and was ~20 px wrong for the near sheets of a fan.
- A view SET from numbers (preset, `setView({rot})`, typed field) reports exactly those
  numbers when its glide ends; the nearest-equivalent rule applies only to hand turns.

## 6. Rig — turning, rolling, zooming, panning

State: quaternion `Q` (the deck's orientation). Nothing is clamped, ever.

- **Orbit** (drag, `dx, dy` in CSS px): `Q = qY(dx·ORBIT_SPEED) · qX(dy·ORBIT_SPEED) · Q`
  (pre-multiply: turns about the fixed screen axes; drag right → the near face moves right,
  drag down → it moves down). Normalise.
- **Roll** (Shift+drag): with `c` = canvas centre, `Δ = angle(p1 - c) - angle(p0 - c)` (screen
  angles, wrapped to ±π): `Q = qZ(-Δ) · Q` (drag clockwise → turns clockwise).
- **Zoom** (wheel): `zoom *= exp(-deltaY · 0.0015)` (`ctrlKey` pinch: `0.01`), clamped, and the
  point under the cursor stays put: with `o` = the cursor's world offset from the camera axis
  at the deck-centre plane, `pan += o · (1 - D_new/D_old)`.
- **Pan** (right-drag, middle-drag, or Space+drag): `pan.x -= dx·wpp ; pan.y += dy·wpp`.
- **Inertia**: on release, if the pointer moved in the last 80 ms and the speed is over
  0.6 rad/s, keep turning with that angular velocity, decaying `w *= exp(-dt·5)`, stop under
  0.02 rad/s. Any pointer down, wheel or preset cancels it. Off in instant mode.
- **Spin** (`view.spin`): `Q = Q · qY(rad(SPIN_DEG_PER_S)·dt)` — post-multiply, about the deck's
  own vertical axis, so the viewing height stays fixed (a real turntable). Pauses while a
  pointer is down.
- **Presets** (angles in the UI convention): front `0,0,0` · back `0,180,0` · right `0,-90,0` ·
  left `0,90,0` · top `-90,0,0` · bottom `90,0,0` · threeQuarter `-14,-38,0`. Animate with
  `Q.slerp(target, 1 - exp(-dt·10))` until the angle is under 0.0005 rad; instant mode jumps.
- **frame()**: pan → 0,0 and zoom → 1 with the same exponential glide.
- Double-click on empty stage = `frame()`.

Store sync: after every change to `Q`, zoom or pan the stage calls
`store.setView({ rot, zoom, pan }, { source: 'stage' })` (rot rounded to 0.1°). On a `view`
event from any other source it applies the patch: `rot` → `Q` at once (and cancels inertia and
presets), `zoom`, `pan`, `fov`, `stretch`, `arrangement`, `spin`, `showSheets`, `showLabels`,
`stageTheme`.

## 7. Draw order — exact for parallel sheets

Sheets do not write depth; order is ours. Every frame, after matrices are current:

```js
camLocal = deck.worldToLocal(camera.position.clone());
key_i    = Math.abs(camLocal.z - (sheet_i.position.z + pivot_i.position.z));   // distance to that layer's plane
// draw the farthest plane first; equal keys → by layer index, ascending when camLocal.z >= 0, else descending
rank r = 0…n-1 →  pane.renderOrder = 10r, image.renderOrder = 10r + 1, boxLine.renderOrder = 10r + 2
```

The gizmo draws last (its materials already ignore depth).

## 8. The pane (glass outline) — one small shader, reused for the content outline

Geometry: `PlaneGeometry(size.x + 0.06, size.y + 0.06)` (room for the line), `vP = position.xy`.

```glsl
uniform vec2 uSize; uniform float uRadius; uniform float uWidth;      // uWidth in DEVICE px
uniform vec4 uColor; uniform vec4 uCasing; uniform vec4 uFill;        // straight rgba
varying vec2 vP;
float sdRoundBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main(){
  float d  = sdRoundBox(vP, uSize * 0.5, uRadius);
  float px = max(length(vec2(dFdx(d), dFdy(d))), 1e-6);               // world units per device px
  float dist = abs(d) / px;
  float line   = (1.0 - smoothstep(uWidth*0.5 - 0.6, uWidth*0.5 + 0.6, dist)) * uColor.a;
  float casing = (1.0 - smoothstep(uWidth*0.5 + 0.9, uWidth*0.5 + 2.1, dist)) * uCasing.a;
  float inside = 1.0 - smoothstep(-0.6, 0.6, d / px);
  vec4 c = vec4(uFill.rgb * uFill.a, uFill.a) * inside;               // premultiplied from here on
  c = c * (1.0 - casing) + vec4(uCasing.rgb, 1.0) * casing;
  c = c * (1.0 - line)   + vec4(uColor.rgb, 1.0) * line;
  if (c.a < 0.003) discard;
  gl_FragColor = c;
}
```

`ShaderMaterial`, `transparent`, `depthWrite:false`, `DoubleSide`, the §1 blending. The line
keeps a constant width on screen at any angle and zoom; `uWidth` = CSS px × pixel ratio.

**As built (S1 round 3; `sheets.js` is the truth):** the shader above is the first version.
Its `dFdx/dFdy` normalisation blew up when a pane was nearly edge-on: the line then painted
the whole quad, up to 30.9 px outside the pane, and flickered in a turntable. The built
shader measures the distance to the pane's **projected contour in screen px**, keeps the
quad margin in screen px (14), and fades line and casing smoothly from about 86.6° to
nothing at exactly 90°. Stills scale line, casing and margin by `still height / 800`, so a
recording never depends on the size of the studio window. Check: `build/checks/S1-edgeon.mjs`.

| state | uColor | uWidth (CSS px) | uCasing | uFill |
|---|---|---|---|---|
| pane, light stage | `#C8C8CE` a1 | 1.6 | a0 | a0 |
| pane, dark stage | `#5B606B` a1 | 1.6 | a0 | a0 |
| pane, hovered | light `#8F93A0` / dark `#A7ADBA` | 2.0 | a0 | white a0.02 |
| pane, selected | `#FFD23F` a1 | 2.4 | light `#16171A` a0.85 / dark `#000000` a0.85 | `#FFD23F` a0.04 |
| boxLine (selected layer's content box, radius 0) | `#FFD23F` a0.9 | 1.2 | `#16171A` a0.6 | a0 |

`view.showSheets = false` hides every pane except the selected one. Captures and stills draw
all panes in the plain state (no hover, no selection, no boxLine, no gizmo).

## 9. Pointer behaviour on the canvas

Picking: raycast the image meshes of visible, **unlocked** layers; walk the hits from the
highest `renderOrder` down; take the first whose alpha mask at the hit UV is over 24
(`row = floor((1 - uv.y)·mask.h)`); transparent glass is click-through. Locked layers are
only selectable from the layers panel.

- Move with no button: `store.setHover(pick)`.
- Left down:
  - the gizmo has a handle under the pointer (`gizmo.axis !== null`) → the gizmo owns the drag;
  - Space held → pan drag;  Shift held → roll drag;  Alt held → orbit drag;
  - tool `move` and the pick is a layer → select it and start an **in-plane drag**;
  - otherwise → orbit drag.
- Up with under 4 px of travel = a click: `store.select(pick)` (empty → `null`).
- Right or middle down → pan drag. `contextmenu` is prevented.
- In-plane drag: plane = through the sheet's world position, normal = the deck's world Z.
  `hit0` at down, `hit` now (skip when `|ray·n| < 0.05`); `d = deck.worldToLocal(hit) - deck.worldToLocal(hit0)`;
  `t.x = x0 + d.x·U ; t.y = y0 - d.y·U` (Shift = lock to the dominant axis) →
  `store.updateLayer(id, {t:{x,y}}, {live:true})`; on up one `{live:false, label:'Move layer'}`.
- Cursor: `grab` / `grabbing`; over a layer with the move tool `move`.
- `setPointerCapture` inside try/catch (synthetic test events have no real pointer).
- Register the stage's pointer listeners AFTER creating TransformControls.

## 10. Gizmo — full X, Y, Z on the selected layer

`TransformControls(camera, renderer.domElement)`, added to the scene, `setSpace('local')`,
`setSize(0.9)`. Shown only when a layer is selected, unlocked, visible, and the tool is
`move` (`'translate'`), `rotate` (`'rotate'`) or `scale` (`'scale'`, `showZ = false`). Attach
to that layer's `pivot`.

- `objectChange` → read the pivot (§3) → `store.updateLayer(id, {t}, {live:true})`.
- `dragging-changed` → while true the stage's own drags are off and it must NOT write that
  layer's `t` back onto the pivot; on false → `store.updateLayer(id, {t}, {live:false, label})`
  with label `'Move layer'|'Rotate layer'|'Scale layer'`.
- Ctrl held while rotating → `setRotationSnap(rad(15))`, otherwise `null`.
- Rotation is unbounded: turning a ring through several full turns must just keep turning.

## 11. Captures

All three: save the live state, apply the spec with instant layout, hide gizmo / hover /
selection / boxLine, `renderer.setPixelRatio(1); renderer.setSize(W, H, false)`, render,
copy into a new 2D canvas (fill the background first unless transparent; `'stage'` = flat
`#FFFFFF` light / `#101114` dark), then restore everything. Clamp W, H to
`min(8192, gl MAX_RENDERBUFFER_SIZE)`.

- `captureView({scale, background})` — the current view at `scale ×` the CSS size.
- `captureFlat({maxSide, background})` — straight on, assembled (stretch 0), no panes, an
  **OrthographicCamera** that frames exactly the picture (`±fw/2, ±fh/2`), output
  `frame.w : frame.h` with its long side = `maxSide`; draw order = layer index. This is the
  picture sent back to Nano Banana 3 — it must contain the layers exactly as moved.
- `renderStill({ width, height, stretch, arrangement, quat /* [x,y,z,w] */, zoom, pan, fov, background, showSheets, fit, fitD })`
  — one deterministic frame for video; unspecified fields = the live value. `fit: 'turn'`
  uses the steady turntable distance of §5; a number in `fitD` overrides the fit distance
  outright (a recorder passes its own eased value so a move has no jumps). Returns the
  canvas, and sets `canvas.fitD` to the fit distance it used. Also provide `getQuat()` →
  `[x,y,z,w]` and `fitDistance({ stretch, arrangement, quat, fov, width, height, fit })` → the
  number §5 gives for that state with insets 0 (pure; nothing is drawn).

## 12. Housekeeping

- Render on demand: a `needsRender` flag set by every change; keep rendering while anything
  is still gliding (layout, preset, frame, inertia, spin, stretch tween). `renderNow()` draws
  synchronously.
- `ResizeObserver` on the container → size + aspect + redraw.
- Rebuild on `doc`; reconcile on `layers` (add / remove / reorder / show / hide / new bitmap
  identity → new texture); apply `t` on `layer`; highlights on `selection` / `hover`; gizmo on
  `tool`. Dispose geometries, materials and textures you drop.
- Space key (for pan) is tracked by the stage itself; ignore it while focus is in an input.
- `playOpen` / `animateStretch`: tween `view.stretch` with easeInOutCubic through
  `store.setView({stretch}, {source:'stage'})` each frame (the slider follows); `playOpen`
  also starts the preset glide. A pointer down, a wheel, or a `view` stretch from another
  source cancels the tween.
- `debugState()` returns plain data:
  `{ ready, n, stretch, arrangement, rot, quat, zoom, pan, fov, distance, radius, size:{w,h}, selection, hover, tool,
     gizmo:{visible, mode}, sheets:[{ id, name, index, visible, pos:[x,y,z], target:[x,y,z], rank,
     centre:{x,y}, corners:[{x,y},{x,y},{x,y},{x,y}] }] }` — `centre` and `corners` are the pane's
  centre and four corners in CSS px on the canvas.

## 13. Nav cube and labels

**navcube.js** — draws into the given `navCanvas` (84×84 CSS px, DPR aware) every time `Q`
changes: the deck's local axes from the centre, far ones first. Positive ends: a filled
disc r=9 with the letter (X `#F2555A`, Y `#6FCF5A`, Z `#4C8DF6`; letter `#16171A`, 10 px, weight 700);
negative ends: a ring r=5 of the same colour; shafts 2 px. Click a disc/ring → the preset that
looks down that axis (+X right, −X left, +Y top, −Y bottom, +Z front, −Z back). Dragging on
the cube orbits exactly like the stage. Hovered end grows 15%.

**labels.js** — one `<button class="sheet-tag">` per visible layer inside `labelsEl`, text =
the layer name, anchored with its bottom-left corner at the projected top-left pane corner
(moved with `transform: translate3d`). Opacity = `showLabels ? smoothstep(0.06, 0.18, stretch) : 0`;
hidden when the corner is behind the camera or off-canvas. `aria-pressed` + class
`is-selected` on the selected one; class `is-hover` on the hovered one. Click → select.
Styling belongs to S2 (`.sheet-tag` in `app.css`); set no inline colours.

## 14. Harness and self-checks (S1 owns)

`dev/stage-test.html` + `.js`: no io/ui modules. Uses the real `../js/store.js` and
`../js/model.js` (F0 writes them at the same time as you — if they are not there yet, wait
and re-check every 60 s for up to 15 min, building against CONTRACT §5–6 meanwhile). It
draws a synthetic document itself: frame 1200×800, eight layers — an opaque gradient
background, then seven cut-outs with real transparency at different places and sizes
(discs, a ring, a star, a rounded bar, big text, a thin diagonal stroke, a small item in a
corner), each with its `alphaMask` and `box` computed from its pixels. Accepts the CONTRACT §9
params that apply (`stretch arr rot zoom fov select tool theme sheets labels`) plus
`t=<x,y,z,rx,ry,rz,sx,sy>` for the selected layer and `selftest=1`.

Headless facts (measured on this PC): the screenshot tool runs on a virtual clock where
`requestAnimationFrame` may fire only once. So when any debug param is present: instant
mode on, apply everything, `renderNow()`, then in a `setTimeout(…, 0)` set
`document.body.dataset.ready = '1'` and `document.body.dataset.debug = JSON.stringify(stage.debugState())`.
Never depend on animation frames to reach the ready state.

`selftest=1` drives the stage with synthetic `PointerEvent`/`WheelEvent`s and writes
`document.body.dataset.selftest = JSON.stringify(results)`; each result `{name, pass, got, want}`:

1. orbit: drag +200 px in x → `Q` equals `qY(200·ORBIT_SPEED)·Q0` (angle error < 0.001 rad).
2. no clamp: twelve such drags in a row, then nine in y → `Q` equals the product (well over 360°).
3. roll: Shift+drag a quarter circle around the centre → 90° about Z.
4. zoom: wheel −400 → zoom = `exp(0.6)`; the world point under the cursor moved < 1 px.
5. pan: right-drag 100,50 → pan changed by `(-100·wpp, +50·wpp)`.
6. click selects: click the on-screen centre of layer 3's content → `selection` = its id; click
   empty stage → `null`.
7. click-through: a click on a transparent pixel of a front layer selects the layer behind.
8. move tool: drag a layer 80,40 px at stretch 0, front view → `t.x`, `t.y` change by the same
   picture pixels (±1), and undo restores them in one step.
9. layout: stretch 0 → neighbours' z gap = `GAP_EPS`; 0.6 → `GAP_EPS + GAP_FAN` with every
   target x = y = 0; 1 → every target is its grid cell and the z gap = `GAP_EPS`.
10. all parts visible: stretch 1 at front, threeQuarter and `rot=20,200,35` → every pane
    corner is inside the canvas and no two panes' on-screen quads overlap.
11. draw order: front view → rank rises with layer index; back view → it falls.
12. captureFlat: an untouched document → the result's size is the frame ratio; the centre
    pixel equals the background's centre pixel (±2 per channel).

Screenshots to make and LOOK at (1440×900): flat front; threeQuarter at stretch 0.4;
threeQuarter at 1.0; side `rot=0,-90,0` at 0.6; top; `rot=20,200,35` at 0.5; back at 0.3;
grid at 1.0; a selected layer with the rotate tool; a selected layer with
`t=120,-60,0,30,40,15,1.3,1.3` and the move tool; dark theme; labels on. Save as
`build/checks/S1-*.png`. Edges must be clean (no fringes, no jaggies, no z-fighting
flicker patterns), lines even, nothing clipped.
