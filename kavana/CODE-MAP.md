# Kavana units in the studio code

Made by reading at commit 6c64ca5 (main), 22 Dec 2026, by Opus 5.5, after the rewrites listed in `REVERSE-MAP-LOG.md`.
Updated the same day for round 2 (step 7 of the log) by a Sonnet worker: the code is the same code (commit 6c64ca5), the source changed.
This is not the Kavana tool's mapping. That one is `kavana/app/kavana-map.json`, and only `kavana record` (or `kavana next`)
writes it, after a build of code inside the output folder. No build can run for `@html @static @css`
(see `HANDOFF-REVERSE-MAP.md`).

The source describes the browser version only (Ariel, step 7 of the log: "current version should be pure html css js, all client side").
The page calls openrouter.ai itself, with the key saved in this browser, and keeps what it saves in this browser.
`server.js` is kept in the repository but is not part of the current version, and no unit describes it.
Video of a move is not part of this version either: its Export menu item is always asleep, so VideoDialog left the source, and its
code (`app/js/ui/dialog-video.js`, `app/js/video.js`) is listed below with the code no unit describes.
The page still holds the code of its server mode too: the server branch of `app/js/nb3/api.js` (`call`, app/js/nb3/api.js:17-52),
the server lines of the key dialog (app/js/ui/dialog-key.js:7-7 and app/js/ui/dialog-key.js:9-9) and the server foot of the call log
(app/js/ui/dialogs.js:181-181). The source does not describe that code either.

Scope: `app/index.html`, `app/css/*.css`, `app/js/*.js`, `app/js/*/*.js`, `server.js`, 51 files.
Not mapped: `app/dev/`, `app/vendor/`, `app/fonts/`, `app/samples/`, `app/demo/`, `app/package.json`.

How to read it. Unit is the Kavana address (`kavana units` prints the same names). Kav is the file that declares the unit.
There is no line number, because `kavana review apply` rewrites short descriptions as three lines and moves every unit's line.
Code is up to four places in the studio code, each written as `path:first-last` and a name or text found inside that range.
Confidence: exact means the place is the unit's own code; likely means the code does the unit's work without a matching
structure (the place is a judgment). Evidence is one line of code, quoted exactly as it stands in that file.

## Units

| # | Unit | Kav | Code | Confidence | Evidence |
|---|---|---|---|---|---|
| 1 | site | site.kav | app/index.html:7-7 `<title>NB3 Studio</title>`; app/css/tokens.css:11-22 `--c-accent: #FFD23F`; app/js/main.js:979-1023 `async function boot()` | exact | app/css/tokens.css:14-14 `--c-accent: #FFD23F` |
| 2 | page:Studio | site.kav | app/index.html:14-23 `<header id="topbar"></header>`; app/js/ui/shell.js:27-74 `mountShell` | exact | app/js/ui/shell.js:34-34 `mountTopbar({ root: need('topbar'), ctx, dialogs, toast });` |
| 3 | interface:I_StageCommands | contracts.kav | app/js/store.js:212-212 `select(id)`; app/js/store.js:234-234 `setTool(tool)`; app/js/store.js:246-246 `setView(`; app/js/store.js:175-175 `setDoc(doc)` | likely | app/js/store.js:212-212 `select(id) {` |
| 4 | webpart:StageSurface | shell.kav | app/css/app.css:221-237 `#stage {`; app/css/tokens.css:17-18 `--stage-light: radial-gradient(`; app/js/ui/shell.js:45-48 `paintStage` | exact | app/css/app.css:236-236 `#stage.is-empty #toolRail, #stage.is-empty #dock` |
| 5 | webpart:BusyChip | shell.kav | app/js/ui/overlays.js:51-75 `mountBusy`; app/js/main.js:115-129 `beginBusy` | exact | app/js/main.js:115-115 `a newer job takes the chip over` |
| 6 | webpart:Toasts | shell.kav | app/js/ui/toast.js:5-6 `MAX_VISIBLE = 3`; app/js/ui/toast.js:14-61 `createToast`; app/css/app.css:310-311 `.toast--ok .toast__dot` | exact | app/js/ui/toast.js:6-6 `const TIMES = { info: 4000, ok: 4000, error: 8000 };` |
| 7 | webpart:EmptyState | shell.kav | app/js/ui/overlays.js:12-42 `mountEmpty`; app/js/ui/icons.js:62-66 `bigMark` | exact | app/js/ui/overlays.js:36-36 `if (noKey) gen.dataset.tip = 'Add your OpenRouter key first: the Key button in the top bar.';` |
| 8 | webpart:SessionKeeper | shell.kav | app/js/main.js:269-308 `installAutosave`; app/js/io/persist.js:62-91 `saveSession`; app/js/main.js:889-929 `openFirstDocument`; app/js/main.js:95-103 `openStretch` | exact | app/js/io/persist.js:63-63 `const record = { doc: serializeDoc(doc), view: JSON.parse(JSON.stringify(view ?? {})), savedAt: Date.now() };` |
| 9 | webpart:DropVeil | shell.kav | app/js/ui/overlays.js:86-135 `mountDropVeil`; app/js/io/import.js:426-440 `docFromFiles`; app/js/io/import.js:398-419 `docFromPictures`; app/js/io/import.js:499-501 `docFromProjectObject` | exact | app/js/io/import.js:501-501 `This project was saved by a newer NB3 Studio. Update the studio to open it.` |
| 10 | webpart:GlobalKeys | shell.kav | app/js/main.js:767-782 `keyOf`; app/js/main.js:788-798 `nudge`; app/js/main.js:800-846 `onKeyDown`; app/js/main.js:26-27 `TOOL_KEYS` | exact | app/js/main.js:838-838 `if (sel && !sel.locked) store.removeLayer(sel.id);` |
| 11 | webpart:Topbar | topbar.kav | app/js/ui/topbar.js:20-221 `mountTopbar`; app/css/app.css:8-8 `grid-template-rows: 48px 1fr`; app/css/app.css:191-191 `#topbar {` | exact | app/js/ui/topbar.js:67-67 `btnGenerate, btnSplit, btnRebuild, btnExport` |
| 12 | webpart:BrandMark | topbar.kav | app/js/ui/icons.js:51-56 `logoMark`; app/js/ui/topbar.js:63-63 `'NB3 Studio'`; app/css/app.css:192-196 `.brand__mark .mark__front` | exact | app/css/app.css:195-195 `.brand__mark .mark__front { fill: var(--c-accent); }` |
| 13 | webpart:PictureNameBox | topbar.kav | app/js/ui/topbar.js:23-31 `docName`; app/js/ui/topbar.js:76-120 `startRename`; app/js/main.js:702-709 `renameDoc`; app/js/main.js:206-216 `bringBack` | exact | app/js/main.js:705-705 `.slice(0, 60)` |
| 14 | webpart:OpenButton | topbar.kav | app/js/ui/topbar.js:32-36 `btnOpen`; app/js/ui/topbar.js:124-139 `openMenu`; app/js/main.js:335-341 `openFiles`; app/js/io/import.js:499-503 `docFromProjectObject` | exact | app/js/io/import.js:500-500 `obj.app !== 'nb3-studio'` |
| 15 | webpart:GenerateButton | topbar.kav | app/js/ui/topbar.js:37-37 `btnGenerate`; app/js/ui/topbar.js:142-142 `actions.showGenerate()`; app/js/ui/topbar.js:189-199 `refresh`; app/js/main.js:311-313 `syncKeyCaps` | exact | app/js/main.js:312-312 `const browserKey = looksLikeKey(getKey());` |
| 16 | webpart:SplitIntoLayersButton | topbar.kav | app/js/ui/topbar.js:38-38 `btnSplit`; app/js/ui/topbar.js:182-187 `primaryKind`; app/js/ui/topbar.js:196-202 `btnSplit`; app/js/main.js:311-313 `syncKeyCaps` | exact | app/js/main.js:312-312 `const browserKey = looksLikeKey(getKey());` |
| 17 | webpart:RebuildButton | topbar.kav | app/js/ui/topbar.js:39-39 `btnRebuild`; app/js/ui/topbar.js:182-187 `primaryKind`; app/js/ui/topbar.js:197-203 `btnRebuild`; app/js/main.js:311-313 `syncKeyCaps` | exact | app/js/main.js:312-312 `const browserKey = looksLikeKey(getKey());` |
| 18 | webpart:ExportMenu | topbar.kav | app/js/ui/topbar.js:152-173 `btnExport`; app/js/main.js:595-625 `exportView`; app/js/io/export.js:97-126 `layeredSvgText`; app/js/io/export.js:137-139 `projectText` | exact | app/js/io/export.js:138-138 `return JSON.stringify(serializeDoc(doc));` |
| 19 | webpart:UndoRedoPair | topbar.kav | app/js/ui/topbar.js:43-48 `btnUndo`; app/js/store.js:5-5 `UNDO_DEPTH`; app/js/store.js:419-452 `undo()` | exact | app/js/store.js:5-5 `const UNDO_DEPTH = 100;` |
| 20 | webpart:KeyButton | topbar.kav | app/js/ui/topbar.js:49-51 `btnKey`; app/js/ui/topbar.js:200-200 `btnKey.classList.toggle` | exact | app/js/ui/topbar.js:50-50 `tip: 'OpenRouter key'` |
| 21 | webpart:SpendButton | topbar.kav | app/js/ui/topbar.js:52-56 `btnSpend`; app/js/ui/topbar.js:148-151 `dialogs.log.open()`; app/js/ui/topbar.js:206-207 `money(spend)` | exact | app/js/ui/topbar.js:55-55 `tip: 'Spent on Nano Banana 3 this session. Click for the calls.',` |
| 22 | webpart:CallLogPanel | topbar.kav | app/js/ui/dialogs.js:162-206 `createLog`; app/js/main.js:670-672 `requestLog(30)`; app/js/nb3/direct.js:123-144 `directLog`; app/js/nb3/direct.js:16-17 `LOG_KEEP` | exact | app/js/ui/dialogs.js:181-181 `Calls made from this page are kept in this browser (the last 200).` |
| 23 | webpart:HelpButton | topbar.kav | app/js/ui/topbar.js:57-59 `btnHelp`; app/js/ui/topbar.js:147-147 `actions.showShortcuts()` | exact | app/js/ui/topbar.js:58-58 `tip: 'Shortcuts (?)'` |
| 24 | webpart:StageView | stage.kav | app/js/stage/stage.js:27-120 `class Stage`; app/js/stage/stage.js:820-1005 `_onPointerDown(e)`; app/js/stage/sheets.js:81-112 `computeLayout`; app/js/stage/rig.js:8-29 `SPIN_DEG_PER_S` | exact | app/js/stage/stage.js:848-848 `} else if (e.altKey) g.mode = 'orbit';` |
| 25 | webpart:ToolGizmo | stage.kav | app/js/stage/gizmo.js:6-22 `SNAP_DEG`; app/js/stage/gizmo.js:175-175 `class Gizmo`; app/js/stage/gizmo.js:241-241 `!rec.layer.locked`; app/js/stage/gizmo.js:264-266 `setCtrl(on)` | exact | app/js/stage/gizmo.js:12-12 `const SNAP_DEG = 15;` |
| 26 | webpart:SheetNameTags | stage.kav | app/js/stage/labels.js:21-21 `class Labels`; app/js/stage/stage.js:675-690 `showLabels` | exact | app/js/stage/labels.js:60-60 `tag.title = l.name;` |
| 27 | webpart:ToolRail | stage.kav | app/js/ui/toolrail.js:5-55 `TOOLS` | exact | app/js/ui/toolrail.js:7-7 `Drag a part or an arrow to move it. Drag empty space to turn the picture.` |
| 28 | webpart:ViewDock | stage.kav | app/js/ui/dock.js:27-198 `mountDock`; app/css/app.css:243-246 `#dock {` | exact | app/js/ui/dock.js:38-38 `ticks: 11, mark: 60` |
| 29 | webpart:ViewPanel | panels.kav | app/js/ui/viewpanel.js:56-115 `mountViewPanel`; app/js/ui/orient.js:13-13 `Drag to turn. Click an axis to look down it.`; app/js/stage/navcube.js:6-18 `class NavCube`; app/css/app.css:217-219 `minmax(0, 1fr) 304px` | exact | app/js/ui/viewpanel.js:79-79 `tip: 'Straight on (1)'` |
| 30 | webpart:LayersPanel | panels.kav | app/js/ui/layers.js:43-288 `mountLayers`; app/js/ui/sortable.js:21-110 `enableSortable`; app/css/app.css:345-348 `.lrow__thumb` | exact | app/js/ui/layers.js:197-197 `{ label: 'Delete', danger: true, disabled: layer.locked` |
| 31 | webpart:InspectorPanel | panels.kav | app/js/ui/inspector.js:22-133 `mountInspector` | exact | app/js/ui/inspector.js:28-28 `'Locked. Unlock it in the layers list to edit.'` |
| 32 | webpart:GenerateDialog | dialogs.kav | app/js/ui/dialogs.js:50-147 `createGenerate`; app/js/ui/size.js:46-54 `createSizeSeg`; app/js/main.js:432-437 `generate`; app/js/nb3/pipeline.js:330-337 `generateDoc` | exact | app/js/ui/dialogs.js:99-99 `const cost = money(actions.estimate('generate', { size: st.size }));` |
| 33 | webpart:SplitDialog | dialogs.kav | app/js/ui/dialog-split.js:25-397 `createSplit`; app/js/nb3/pipeline.js:15-20 `PARALLEL`; app/js/nb3/pipeline.js:344-349 `detectParts`; app/js/nb3/keying.js:48-48 `pickKey` | exact | app/js/ui/dialog-split.js:168-168 `money(actions.estimate('split', { size: st.size, parts }))` |
| 34 | webpart:RebuildDialog | dialogs.kav | app/js/ui/dialog-rebuild.js:12-171 `createRebuild`; app/js/nb3/pipeline.js:192-198 `changeSheet`; app/js/nb3/pipeline.js:212-225 `promptSheet`; app/js/main.js:585-594 `rebuild` | exact | app/js/ui/dialog-rebuild.js:86-86 `money(actions.estimate('rebuild', { size: st.size }))` |
| 35 | webpart:KeyDialog | dialogs.kav | app/js/ui/dialog-key.js:31-171 `createKey`; app/js/ui/dialog-key.js:8-11 `DIRECT_LINE`; app/js/nb3/key.js:36-45 `looksLikeKey`; app/js/main.js:371-383 `saveKey` | exact | app/js/ui/dialog-key.js:8-8 `For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.` |
| 36 | webpart:SamplesDialog | dialogs.kav | app/js/ui/dialog-samples.js:10-34 `createSamples`; app/js/io/samples.js:20-34 `fetchSample`; app/js/main.js:342-352 `openSample` | exact | app/js/ui/dialog-samples.js:28-28 `'Free: samples open on this computer, no call to Nano Banana 3.'` |
| 37 | webpart:ShortcutsDialog | dialogs.kav | app/js/ui/dialogs.js:23-45 `SHORTCUTS`; app/js/ui/dialogs.js:149-160 `createShortcuts`; app/css/app.css:451-451 `.shortcuts { columns: 2;` | exact | app/js/ui/dialogs.js:153-153 `title: 'Shortcuts', width: 540` |
| 38 | data:StudioSample | studio-sample.kav | app/js/io/samples.js:3-3 `@type` | exact | app/js/io/samples.js:3-3 `{id: string, name: string, note: string, file: string` |
| 39 | var:samples | studio-sample.kav | app/js/io/samples.js:4-11 `SAMPLES` | exact | app/js/io/samples.js:5-5 `note: '13 layers'` |
| 40 | data:CallPrice | studio-sample.kav | app/js/nb3/pipeline.js:15-15 `PRICE`; app/js/nb3/pipeline.js:90-91 `PRICE.detect` | likely | app/js/nb3/pipeline.js:90-90 `const p = PRICE[size] ?? PRICE['1K'];` |
| 41 | var:imageModel | studio-sample.kav | app/js/nb3/direct.js:8-8 `IMAGE_MODEL`; app/js/nb3/direct.js:160-160 `model: IMAGE_MODEL` | exact | app/js/nb3/direct.js:8-8 `const IMAGE_MODEL = 'google/gemini-nano-banana-3';` |
| 42 | var:detectModel | studio-sample.kav | app/js/nb3/direct.js:9-9 `DETECT_MODEL`; app/js/nb3/direct.js:192-192 `model: DETECT_MODEL` | exact | app/js/nb3/direct.js:9-9 `const DETECT_MODEL = 'google/gemini-3.5-flash-lite';` |
| 43 | var:prices | studio-sample.kav | app/js/nb3/pipeline.js:15-15 `PRICE`; app/js/nb3/pipeline.js:89-93 `estimate` | exact | app/js/nb3/pipeline.js:15-15 `export const PRICE = { '1K': 0.05, '2K': 0.07, '4K': 0.135, detect: 0.002 };` |
| 44 | data:SavedProject | studio-sample.kav | app/js/model.js:73-96 `serializeDoc`; app/js/io/export.js:137-139 `projectText`; app/js/io/persist.js:63-63 `serializeDoc(doc)`; app/js/io/import.js:499-503 `docFromProjectObject` | exact | app/js/model.js:76-76 `{ app, version: 2, name, frame, meta, layers }` |
| 45 | data:PictureFrame | studio-sample.kav | app/js/model.js:83-83 `frame`; app/js/model.js:54-54 `frame: { w: frame.w, h: frame.h }`; app/js/io/import.js:502-503 `obj.frame` | exact | app/js/model.js:83-83 `frame: { w: doc.frame.w, h: doc.frame.h },` |
| 46 | data:ProjectMeta | studio-sample.kav | app/js/model.js:56-56 `createdAt`; app/js/io/import.js:416-416 `meta: { source: 'image' }`; app/js/nb3/pipeline.js:334-335 `doc.meta.prompt`; app/js/main.js:229-237 `doc.meta.baseIds` | likely | app/js/model.js:56-56 `meta: { createdAt: Date.now(), ...meta },` |
| 47 | data:SavedLayer | studio-sample.kav | app/js/model.js:85-94 `doc.layers.map`; app/js/model.js:25-38 `makeLayer`; app/js/io/import.js:505-526 `obj.layers.map` | exact | app/js/model.js:85-85 `layers: doc.layers.map((l) => ({` |
| 48 | data:LayerBox | studio-sample.kav | app/js/model.js:32-32 `box`; app/js/model.js:91-91 `box: { ...l.box }`; app/js/io/import.js:511-511 `[b.x, b.y, b.w, b.h]` | exact | app/js/model.js:32-32 `box: { x: 0, y: 0, w: 0, h: 0, ...(p.box ?? {}) },` |
| 49 | data:LayerPlacement | studio-sample.kav | app/js/model.js:5-5 `T0`; app/js/model.js:93-93 `t: { ...l.t }`; app/js/io/import.js:483-491 `cleanTransform` | exact | app/js/model.js:5-5 `export const T0 = Object.freeze({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, opacity: 1 });` |

## Units with no code

None. Every unit above has code in the studio.

## Clauses

The `when` clauses (a webpart asks the stage) and the `on` clauses (the stage answers), named as `kavana units` names them.
The other clauses (signature, composition, the descriptions) are covered by the unit rows above.

| # | Clause | Kav | Code | Confidence | Evidence |
|---|---|---|---|---|---|
| C1 | webpart:Topbar/when:stage.opened | topbar.kav | app/js/main.js:335-341 `openFiles`; app/js/main.js:342-352 `openSample`; app/js/main.js:403-408 `loadDemo`; app/js/main.js:244-248 `showDocument` | likely | app/js/main.js:405-405 `await showDocument(await fetchDemo(), 'Opened ' + DEMO_NAME);` |
| C2 | webpart:GlobalKeys/when:stage.setTool | shell.kav | app/js/main.js:820-821 `store.setTool(TOOL_KEYS[key]);` | exact | app/js/main.js:821-821 `store.setTool(TOOL_KEYS[key]);` |
| C3 | webpart:GlobalKeys/when:stage.moveCamera | shell.kav | app/js/main.js:822-823 `stage.setViewPreset(PRESET_KEYS[key]);` | exact | app/js/main.js:823-823 `stage.setViewPreset(PRESET_KEYS[key]);` |
| C4 | webpart:GlobalKeys/when:stage.fit | shell.kav | app/js/main.js:824-825 `actions.frame();` | exact | app/js/main.js:825-825 `actions.frame();` |
| C5 | webpart:GlobalKeys/when:stage.setSpinning | shell.kav | app/js/main.js:826-827 `actions.toggleSpin();` | exact | app/js/main.js:827-827 `actions.toggleSpin();` |
| C6 | webpart:GlobalKeys/when:stage.spread | shell.kav | app/js/main.js:828-830 `store.setView({ stretch: next }, { source: 'key' });` | exact | app/js/main.js:830-830 `store.setView({ stretch: next }, { source: 'key' });` |
| C7 | webpart:StageView/on:pick | stage.kav | app/js/stage/stage.js:509-512 `_onSelection()`; app/js/store.js:212-212 `select(id)` | exact | app/js/stage/stage.js:411-411 `s.on('selection', () => this._onSelection()),` |
| C8 | webpart:StageView/on:dropSelection | stage.kav | app/js/stage/stage.js:509-512 `_onSelection()`; app/js/main.js:843-844 `store.select(null);` | likely | app/js/main.js:844-844 `store.select(null);` |
| C9 | webpart:StageView/on:setTool | stage.kav | app/js/stage/stage.js:518-521 `_onTool()` | exact | app/js/stage/stage.js:413-413 `s.on('tool', () => this._onTool()),` |
| C10 | webpart:StageView/on:spread | stage.kav | app/js/stage/stage.js:537-540 `patch.stretch`; app/js/stage/sheets.js:81-112 `computeLayout` | exact | app/js/stage/sheets.js:68-68 `so at 1 the deck is a flat wall of` |
| C11 | webpart:StageView/on:moveCamera | stage.kav | app/js/stage/stage.js:130-132 `setViewPreset(name)` | exact | app/js/stage/stage.js:131-131 `this.rig.toPreset(name, this.instant)` |
| C12 | webpart:StageView/on:fit | stage.kav | app/js/stage/stage.js:120-124 `frame()` | exact | app/js/stage/stage.js:120-120 `Animates pan to 0,0 and zoom to 1.` |
| C13 | webpart:StageView/on:setSpinning | stage.kav | app/js/stage/stage.js:536-536 `rig.spin = Boolean(patch.spin);`; app/js/stage/rig.js:9-9 `SPIN_DEG_PER_S` | exact | app/js/stage/rig.js:9-9 `export const SPIN_DEG_PER_S = 20;` |
| C14 | webpart:StageView/on:turnTo | stage.kav | app/js/stage/stage.js:526-526 `rig.setRot(patch.rot)` | exact | app/js/stage/stage.js:526-526 `if (patch.rot) rig.setRot(patch.rot);` |
| C15 | webpart:StageView/on:opened | stage.kav | app/js/stage/stage.js:484-492 `_onDoc()`; app/js/main.js:187-204 `replaceDocument`; app/js/main.js:244-248 `showDocument` | exact | app/js/main.js:247-247 `if (n >= 2) stage.playOpen({ stretch: openStretch(n) }).catch(() => {});` |
| C16 | webpart:ToolRail/when:stage.setTool | stage.kav | app/js/ui/toolrail.js:30-30 `store.setTool(t.id)`; app/js/ui/toolrail.js:34-43 `store.setTool(next);` | exact | app/js/ui/toolrail.js:30-30 `b.addEventListener('click', () => store.setTool(t.id));` |
| C17 | webpart:ViewDock/when:stage.spread | stage.kav | app/js/ui/dock.js:37-54 `createSlider` | exact | app/js/ui/dock.js:53-53 `onPress(btnFlat, () => actions.animateStretch(0));` |
| C18 | webpart:ViewDock/when:stage.moveCamera | stage.kav | app/js/ui/dock.js:81-81 `actions.setViewPreset(v.preset)` | exact | app/js/ui/dock.js:81-81 `onSelect: () => actions.setViewPreset(v.preset)` |
| C19 | webpart:ViewDock/when:stage.setSpinning | stage.kav | app/js/ui/dock.js:87-87 `actions.toggleSpin()` | exact | app/js/ui/dock.js:87-87 `onPress(btnSpin, () => actions.toggleSpin());` |
| C20 | webpart:ViewDock/when:stage.fit | stage.kav | app/js/ui/dock.js:88-88 `actions.frame()` | exact | app/js/ui/dock.js:88-88 `onPress(btnFit, () => actions.frame());` |
| C21 | webpart:ViewPanel/when:stage.moveCamera | panels.kav | app/js/ui/viewpanel.js:78-81 `resetBtn` | exact | app/js/ui/viewpanel.js:81-81 `onPress(resetBtn, () => actions.setViewPreset('front'));` |
| C22 | webpart:ViewPanel/when:stage.turnTo | panels.kav | app/js/ui/viewpanel.js:61-66 `write(axis, v)` | exact | app/js/ui/viewpanel.js:65-65 `store.setView({ rot: { ...shown } }, { source: 'orient' });` |
| C23 | webpart:LayersPanel/when:stage.pick | panels.kav | app/js/ui/layers.js:204-222 `list.addEventListener('click'` | exact | app/js/ui/layers.js:219-219 `store.select(id);` |
| C24 | webpart:GenerateDialog/when:stage.opened | dialogs.kav | app/js/ui/dialogs.js:106-130 `async function run()`; app/js/main.js:432-437 `generate` | exact | app/js/main.js:436-436 `await replaceDocument(doc, 'Picture ready` |
| C25 | webpart:RebuildDialog/when:stage.opened | dialogs.kav | app/js/ui/dialog-rebuild.js:161-166 `Open the result`; app/js/main.js:409-409 `newFromDataURL` | exact | app/js/ui/dialog-rebuild.js:164-164 `actions.newFromDataURL(res.after, docName + ' rebuilt');` |

## Code no unit describes

Every scope file that no Code cell above names. These are shared helpers, the local server (kept, but not part of the current
version), and the video recorder with its dialog (which the browser version never reaches).

| File | What it holds |
|---|---|
| server.js | The local Node server (port 4577, `node server.js`), kept in the repository but not part of the current version: the browser version needs no server. It serves `app/`, answers /api/status, /api/log and /api/key, makes the paid calls /api/image, /api/detect and /api/svg-layers through OpenRouter (the browser's key first, then its own key in .env), writes logs/calls.jsonl, and turns PNG frames into an MP4 with ffmpeg in exports/. Its model ids (server.js:15-16) are the values of the units imageModel and detectModel. Its detect call asks for 8 parts unless told otherwise, from 3 to 10 (server.js:631-632), as the page's own copy does (app/js/nb3/direct.js:188-189): that is the at most eight of SplitDialog. No Kavana unit describes it. |
| app/js/video.js | The recorder behind the Export menu's Video item: it draws a camera move frame by frame (`planMove`, `prepareRecording`, `recordVideo`, with `stage.renderStill`), sends every PNG frame to the studio server (/api/video/start, /api/video/frame, /api/video/finish) and asks it for the MP4. It needs `server.js`, so the browser version never reaches it. VideoDialog left the source for that reason. |
| app/js/ui/dialog-video.js | The Record a move dialog (`createVideo`): a move (turntable, open up, open up then turn), a length of 4, 6, 8 or 12 seconds and a size, then Record, with a frame count and Stop; it calls `actions.exportVideo` (app/js/main.js:642-668) and plays the result in the dialog. Its only door is the Export menu's Video item, which is asleep without ffmpeg (app/js/ui/topbar.js:170-170), and with no server ffmpeg is false (app/js/nb3/api.js:61-61), so the dialog never opens in the browser version. |
| app/js/io/raster.js | Canvas and picture helpers: decoding with a size cap, `alphaBox`, `cropCanvas`, `bleedEdges`, `encodeBitmapURL`. |
| app/js/nb3/api.js | The calls from the page to the studio server (`getStatus`, `requestImage`, `requestDetect`, `requestLog`, `checkKey`), or to nb3/direct.js when there is no server, which is the case in the browser version (the units imageModel, detectModel and CallLogPanel name direct.js). |
| app/js/ui/tips.js | The tooltip layer (`initTips`) that shows every `tip` of the page. |
| app/js/ui/widgets.js | Small controls: `createSeg` (segmented rows), `createSwitch`, `kbd`. |
| app/js/ui/kit.js | Dialog building blocks: `statusLine`, `errorLine`, `field`, `button`, `shapeGlyph`. |
| app/js/ui/menus.js | Menus and popovers: `openMenu`, `openPopover`, `renderItems`, `closePopover`. |
| app/js/ui/dom.js | DOM helpers: `h`, `onPress`, `setDisabled`, `money`, `sentence`. |
| app/js/ui/modal.js | The modal frame of every dialog (`showModal`): the dimmed page, the title, focus, Esc. |
| app/js/ui/slider.js | The slider widget (`createSlider`) of the dock's Stretch and Lens. |
| app/js/ui/scrub.js | The scrub field widget (`createScrub`) of the View panel, the dock's percent field and the inspector: drag or type, wrap at 180, double-click the label to reset. |
