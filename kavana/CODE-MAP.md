# Kavana units in the studio code

Made by reading at commit 6c64ca5 (main), 22 Dec 2026, by Opus 5.5, after the rewrites listed in `REVERSE-MAP-LOG.md`.
Updated the same day for round 2 (step 7 of the log) by a Sonnet worker: the code is the same code (commit 6c64ca5), the source changed.
Updated the same day for V0.1 (step 8 of the log, job J11) by a Sonnet worker: the source and the code both changed. The line
numbers are those of the V0.1 working tree on branch v0.1-handoff, not committed when this was written (base commit 9400483).
This is not the Kavana tool's mapping. That one is `kavana/app/kavana-map.json`, and only `kavana record` (or `kavana next`)
writes it, after a build of code inside the output folder. No build can run for `@html @static @css`
(see `HANDOFF-REVERSE-MAP.md`).

The source describes the browser version only (Ariel, step 7 of the log: "current version should be pure html css js, all client side").
The page calls openrouter.ai itself, with the key saved in this browser, and keeps what it saves in this browser.
`server.js` is kept in the repository but is not part of the current version, and no unit describes it.
V0.1 took two things out of the page's code. Video of a move is gone: `app/js/video.js` and `app/js/ui/dialog-video.js` are
deleted, with the Export menu's Video item. The page's server mode is gone too: `app/js/nb3/api.js` now passes every call to
`app/js/nb3/direct.js`.

Scope: `app/index.html`, `app/tutorial.html`, `app/css/*.css`, `app/js/*.js`, `app/js/*/*.js`, `server.js`, 51 files.
Not mapped: `app/dev/`, `app/vendor/`, `app/fonts/`, `app/samples/`, `app/demo/`, `app/package.json`.

How to read it. Unit is the Kavana address (`kavana units` prints the same names). Kav is the file that declares the unit.
There is no line number, because `kavana review apply` rewrites short descriptions as three lines and moves every unit's line.
Code is up to four places in the studio code, each written as `path:first-last` and a name or text found inside that range.
Confidence: exact means the place is the unit's own code; likely means the code does the unit's work without a matching
structure (the place is a judgment). Evidence is one line of code, quoted exactly as it stands in that file.

## Units

| # | Unit | Kav | Code | Confidence | Evidence |
|---|---|---|---|---|---|
| 1 | site | site.kav | app/index.html:7-7 `<title>NB3 Studio</title>`; app/css/tokens.css:11-22 `--c-accent: #FFD23F`; app/js/main.js:1004-1040 `async function boot()`; app/tutorial.html:9-9 `./css/tokens.css` | exact | app/css/tokens.css:14-14 `--c-accent: #FFD23F` |
| 2 | page:Studio | site.kav | app/index.html:14-23 `<header id="topbar"></header>`; app/js/ui/shell.js:27-74 `mountShell` | exact | app/js/ui/shell.js:34-34 `mountTopbar({ root: need('topbar'), ctx, dialogs, toast });` |
| 3 | interface:I_StageCommands | contracts.kav | app/js/store.js:212-212 `select(id)`; app/js/store.js:234-246 `setTool(tool)`; app/js/store.js:175-175 `setDoc(doc)`; app/js/main.js:689-709 `centre()` | likely | app/js/store.js:212-212 `select(id) {` |
| 4 | webpart:StageSurface | shell.kav | app/css/app.css:221-237 `#stage {`; app/css/tokens.css:17-18 `--stage-light: radial-gradient(`; app/js/ui/shell.js:45-48 `paintStage` | exact | app/css/app.css:236-236 `#stage.is-empty #toolRail, #stage.is-empty #dock` |
| 5 | webpart:BusyChip | shell.kav | app/js/ui/overlays.js:51-75 `mountBusy`; app/js/main.js:115-129 `beginBusy` | exact | app/js/main.js:115-115 `a newer job takes the chip over` |
| 6 | webpart:Toasts | shell.kav | app/js/ui/toast.js:5-6 `MAX_VISIBLE = 3`; app/js/ui/toast.js:14-61 `createToast`; app/css/app.css:310-311 `.toast--ok .toast__dot` | exact | app/js/ui/toast.js:6-6 `const TIMES = { info: 4000, ok: 4000, error: 8000 };` |
| 7 | webpart:EmptyState | shell.kav | app/js/ui/overlays.js:12-42 `mountEmpty`; app/js/ui/icons.js:62-66 `bigMark`; app/js/main.js:18-19 `const DEMO = SAMPLES[0];` | exact | app/js/ui/overlays.js:36-36 `if (noKey) gen.dataset.tip = 'Add your OpenRouter key first: the Key button in the top bar.';` |
| 8 | webpart:SessionKeeper | shell.kav | app/js/main.js:299-338 `installAutosave`; app/js/io/persist.js:62-91 `saveSession`; app/js/main.js:911-933 `openFirstDocument`; app/js/main.js:282-292 `fetchDemo` | exact | app/js/io/persist.js:63-63 `const record = { doc: serializeDoc(doc), view: JSON.parse(JSON.stringify(view ?? {})), savedAt: Date.now() };` |
| 9 | webpart:DropVeil | shell.kav | app/js/ui/overlays.js:86-135 `mountDropVeil`; app/js/io/import.js:426-440 `docFromFiles`; app/js/io/import.js:398-419 `docFromPictures`; app/js/io/import.js:499-501 `docFromProjectObject` | exact | app/js/io/import.js:501-501 `This project was saved by a newer NB3 Studio. Update the studio to open it.` |
| 10 | webpart:GlobalKeys | shell.kav | app/js/main.js:789-804 `keyOf`; app/js/main.js:810-820 `nudge`; app/js/main.js:822-868 `onKeyDown`; app/js/main.js:26-27 `TOOL_KEYS` | exact | app/js/main.js:860-860 `if (sel && !sel.locked) store.removeLayer(sel.id);` |
| 11 | webpart:Topbar | topbar.kav | app/js/ui/topbar.js:18-216 `mountTopbar`; app/css/app.css:8-8 `grid-template-rows: 48px 1fr`; app/css/app.css:191-191 `#topbar {` | exact | app/js/ui/topbar.js:65-65 `btnGenerate, btnSplit, btnRebuild, btnExport` |
| 12 | webpart:BrandMark | topbar.kav | app/js/ui/icons.js:51-56 `logoMark`; app/js/ui/topbar.js:61-61 `'NB3 Studio'`; app/css/app.css:192-196 `.brand__mark .mark__front` | exact | app/css/app.css:195-195 `.brand__mark .mark__front { fill: var(--c-accent); }` |
| 13 | webpart:PictureNameBox | topbar.kav | app/js/ui/topbar.js:21-29 `docName`; app/js/ui/topbar.js:74-118 `startRename`; app/js/main.js:724-731 `renameDoc`; app/js/main.js:207-217 `bringBack` | exact | app/js/main.js:727-727 `.slice(0, 60)` |
| 14 | webpart:OpenButton | topbar.kav | app/js/ui/topbar.js:30-34 `btnOpen`; app/js/ui/topbar.js:122-137 `openMenu`; app/js/main.js:365-370 `openFiles`; app/js/io/import.js:499-503 `docFromProjectObject` | exact | app/js/io/import.js:500-500 `obj.app !== 'nb3-studio'` |
| 15 | webpart:GenerateButton | topbar.kav | app/js/ui/topbar.js:35-35 `btnGenerate`; app/js/ui/topbar.js:140-140 `actions.showGenerate()`; app/js/ui/topbar.js:184-194 `refresh`; app/js/main.js:341-344 `syncKeyCaps` | exact | app/js/main.js:342-342 `const browserKey = looksLikeKey(getKey());` |
| 16 | webpart:SplitIntoLayersButton | topbar.kav | app/js/ui/topbar.js:36-36 `btnSplit`; app/js/ui/topbar.js:177-182 `primaryKind`; app/js/ui/topbar.js:191-197 `btnSplit`; app/js/main.js:341-344 `syncKeyCaps` | exact | app/js/main.js:342-342 `const browserKey = looksLikeKey(getKey());` |
| 17 | webpart:RebuildButton | topbar.kav | app/js/ui/topbar.js:37-37 `btnRebuild`; app/js/ui/topbar.js:177-182 `primaryKind`; app/js/ui/topbar.js:192-198 `btnRebuild`; app/js/main.js:341-344 `syncKeyCaps` | exact | app/js/model.js:68-68 `if (!(Math.abs(t[k] - T0[k]) <= 1e-6)) return false;` |
| 18 | webpart:ExportMenu | topbar.kav | app/js/ui/topbar.js:150-168 `btnExport`; app/js/main.js:623-652 `exportView`; app/js/io/export.js:97-126 `layeredSvgText`; app/js/io/export.js:137-139 `projectText` | exact | app/js/io/export.js:138-138 `return JSON.stringify(serializeDoc(doc));` |
| 19 | webpart:UndoRedoPair | topbar.kav | app/js/ui/topbar.js:41-46 `btnUndo`; app/js/store.js:5-5 `UNDO_DEPTH`; app/js/store.js:419-452 `undo()` | exact | app/js/store.js:5-5 `const UNDO_DEPTH = 100;` |
| 20 | webpart:KeyButton | topbar.kav | app/js/ui/topbar.js:47-49 `btnKey`; app/js/ui/topbar.js:195-195 `btnKey.classList.toggle` | exact | app/js/ui/topbar.js:48-48 `tip: 'OpenRouter key'` |
| 21 | webpart:SpendButton | topbar.kav | app/js/ui/topbar.js:50-54 `btnSpend`; app/js/ui/topbar.js:146-149 `dialogs.log.open()`; app/js/ui/topbar.js:201-202 `money(spend)` | exact | app/js/ui/topbar.js:53-53 `tip: 'Spent on Nano Banana 3 this session. Click for the calls.',` |
| 22 | webpart:CallLogPanel | topbar.kav | app/js/ui/dialogs.js:161-205 `createLog`; app/js/main.js:670-672 `requestLog(30)`; app/js/nb3/direct.js:122-143 `directLog`; app/js/nb3/direct.js:16-17 `LOG_KEEP` | exact | app/js/ui/dialogs.js:180-180 `Calls made from this page are kept in this browser (the last 200).` |
| 23 | webpart:HelpButton | topbar.kav | app/js/ui/topbar.js:55-57 `btnHelp`; app/js/ui/topbar.js:145-145 `actions.showShortcuts()` | exact | app/js/ui/topbar.js:56-56 `tip: 'Shortcuts (?)'` |
| 24 | webpart:StageView | stage.kav | app/js/stage/stage.js:27-120 `class Stage`; app/js/stage/stage.js:832-1021 `_onPointerDown(e)`; app/js/stage/sheets.js:81-112 `computeLayout`; app/js/stage/rig.js:8-29 `SPIN_DEG_PER_S` | exact | app/js/stage/stage.js:858-858 `g.mode = 'pan'; // decision 1: Ctrl + drag slides the picture` |
| 25 | webpart:ToolGizmo | stage.kav | app/js/stage/gizmo.js:6-22 `SNAP_DEG`; app/js/stage/gizmo.js:175-175 `class Gizmo`; app/js/stage/gizmo.js:241-241 `!rec.layer.locked`; app/js/stage/gizmo.js:264-266 `setCtrl(on)` | exact | app/js/stage/gizmo.js:12-12 `const SNAP_DEG = 15;` |
| 26 | webpart:SheetNameTags | stage.kav | app/js/stage/labels.js:21-21 `class Labels`; app/js/stage/stage.js:686-702 `showLabels` | exact | app/js/stage/labels.js:60-60 `tag.title = l.name;` |
| 27 | webpart:ToolRail | stage.kav | app/js/ui/toolrail.js:5-55 `TOOLS` | exact | app/js/ui/toolrail.js:7-7 `Drag a part or an arrow to move it. Drag empty space to turn the picture.` |
| 28 | webpart:ViewDock | stage.kav | app/js/ui/dock.js:27-198 `mountDock`; app/css/app.css:243-246 `#dock {` | exact | app/js/ui/dock.js:38-38 `ticks: 11, mark: 60` |
| 29 | webpart:ViewPanel | panels.kav | app/js/ui/viewpanel.js:56-115 `mountViewPanel`; app/js/ui/orient.js:13-13 `Drag to turn. Click an axis to look down it.`; app/js/stage/navcube.js:6-18 `class NavCube`; app/css/app.css:217-219 `minmax(0, 1fr) 304px` | exact | app/js/ui/viewpanel.js:79-79 `tip: 'Straight on (1)'` |
| 30 | webpart:LayersPanel | panels.kav | app/js/ui/layers.js:43-288 `mountLayers`; app/js/ui/sortable.js:21-110 `enableSortable`; app/css/app.css:345-348 `.lrow__thumb` | exact | app/js/ui/layers.js:197-197 `{ label: 'Delete', danger: true, disabled: layer.locked` |
| 31 | webpart:InspectorPanel | panels.kav | app/js/ui/inspector.js:22-151 `mountInspector`; app/js/ui/inspector.js:6-13 `HINTS`; app/js/ui/inspector.js:88-96 `btnReset`; app/css/app.css:382-383 `.insp-actions` | exact | app/js/ui/inspector.js:89-89 `tip: 'Back to the start: the view and the layers'` |
| 32 | webpart:GenerateDialog | dialogs.kav | app/js/ui/dialogs.js:49-146 `createGenerate`; app/js/ui/size.js:46-54 `createSizeSeg`; app/js/main.js:458-463 `generate`; app/js/nb3/pipeline.js:330-337 `generateDoc` | exact | app/js/ui/dialogs.js:98-98 `const cost = money(actions.estimate('generate', { size: st.size }));` |
| 33 | webpart:SplitDialog | dialogs.kav | app/js/ui/dialog-split.js:25-397 `createSplit`; app/js/nb3/pipeline.js:15-20 `PARALLEL`; app/js/nb3/pipeline.js:344-349 `detectParts`; app/js/nb3/keying.js:48-48 `pickKey` | exact | app/js/ui/dialog-split.js:168-168 `money(actions.estimate('split', { size: st.size, parts }))` |
| 34 | webpart:RebuildDialog | dialogs.kav | app/js/ui/dialog-rebuild.js:12-171 `createRebuild`; app/js/nb3/pipeline.js:192-198 `changeSheet`; app/js/nb3/pipeline.js:212-225 `promptSheet`; app/js/main.js:613-621 `rebuild` | exact | app/js/ui/dialog-rebuild.js:86-86 `money(actions.estimate('rebuild', { size: st.size }))` |
| 35 | webpart:KeyDialog | dialogs.kav | app/js/ui/dialog-key.js:29-173 `createKey`; app/js/ui/dialog-key.js:7-9 `DIRECT_LINE`; app/js/nb3/key.js:36-45 `looksLikeKey`; app/js/main.js:400-412 `saveKey` | exact | app/js/ui/dialog-key.js:7-7 `For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.` |
| 36 | webpart:SamplesDialog | dialogs.kav | app/js/ui/dialog-samples.js:10-34 `createSamples`; app/js/io/samples.js:21-35 `fetchSample`; app/js/main.js:372-382 `openSample`; app/css/app.css:425-437 `.samples` | exact | app/js/ui/dialog-samples.js:15-15 `src: s.thumb` |
| 37 | webpart:ShortcutsDialog | dialogs.kav | app/js/ui/dialogs.js:22-44 `SHORTCUTS`; app/js/ui/dialogs.js:148-159 `createShortcuts`; app/css/app.css:452-452 `.shortcuts { columns: 2;` | exact | app/js/ui/dialogs.js:152-152 `title: 'Shortcuts', width: 540` |
| 38 | data:StudioSample | studio-sample.kav | app/js/io/samples.js:3-3 `@type` | exact | app/js/io/samples.js:3-3 `{id: string, name: string, note: string, file: string` |
| 39 | var:samples | studio-sample.kav | app/js/io/samples.js:4-12 `SAMPLES` | exact | app/js/io/samples.js:5-5 `note: '13 layers'` |
| 40 | data:CallPrices | studio-sample.kav | app/js/nb3/pipeline.js:15-15 `PRICE`; app/js/nb3/pipeline.js:90-91 `PRICE.detect` | exact | app/js/nb3/pipeline.js:15-15 `export const PRICE = { '1K': 0.05, '2K': 0.07, '4K': 0.135, detect: 0.002 };` |
| 41 | var:imageModel | studio-sample.kav | app/js/nb3/direct.js:8-8 `IMAGE_MODEL`; app/js/nb3/direct.js:159-159 `model: IMAGE_MODEL` | exact | app/js/nb3/direct.js:8-8 `const IMAGE_MODEL = 'google/gemini-nano-banana-3';` |
| 42 | var:detectModel | studio-sample.kav | app/js/nb3/direct.js:9-9 `DETECT_MODEL`; app/js/nb3/direct.js:191-191 `model: DETECT_MODEL` | exact | app/js/nb3/direct.js:9-9 `const DETECT_MODEL = 'google/gemini-3.5-flash-lite';` |
| 43 | var:prices | studio-sample.kav | app/js/nb3/pipeline.js:15-15 `PRICE`; app/js/nb3/pipeline.js:89-93 `estimate` | exact | app/js/nb3/pipeline.js:15-15 `export const PRICE = { '1K': 0.05, '2K': 0.07, '4K': 0.135, detect: 0.002 };` |
| 44 | data:SavedProject | studio-sample.kav | app/js/model.js:73-96 `serializeDoc`; app/js/io/export.js:137-139 `projectText`; app/js/io/persist.js:63-63 `serializeDoc(doc)`; app/js/io/import.js:499-503 `docFromProjectObject` | exact | app/js/model.js:76-76 `{ app, version: 2, name, frame, meta, layers }` |
| 45 | data:PictureFrame | studio-sample.kav | app/js/model.js:83-83 `frame`; app/js/model.js:54-54 `frame: { w: frame.w, h: frame.h }`; app/js/io/import.js:502-503 `obj.frame` | exact | app/js/model.js:83-83 `frame: { w: doc.frame.w, h: doc.frame.h },` |
| 46 | data:ProjectMeta | studio-sample.kav | app/js/model.js:56-56 `createdAt`; app/js/io/import.js:416-416 `meta: { source: 'image' }`; app/js/nb3/pipeline.js:334-335 `doc.meta.prompt`; app/js/main.js:230-239 `doc.meta.baseIds` | likely | app/js/model.js:56-56 `meta: { createdAt: Date.now(), ...meta },` |
| 47 | data:SavedLayer | studio-sample.kav | app/js/model.js:85-94 `doc.layers.map`; app/js/model.js:25-38 `makeLayer`; app/js/io/import.js:505-526 `obj.layers.map` | exact | app/js/model.js:85-85 `layers: doc.layers.map((l) => ({` |
| 48 | data:LayerBox | studio-sample.kav | app/js/model.js:32-32 `box`; app/js/model.js:91-91 `box: { ...l.box }`; app/js/io/import.js:511-511 `[b.x, b.y, b.w, b.h]` | exact | app/js/model.js:32-32 `box: { x: 0, y: 0, w: 0, h: 0, ...(p.box ?? {}) },` |
| 49 | data:LayerPlacement | studio-sample.kav | app/js/model.js:5-5 `T0`; app/js/model.js:93-93 `t: { ...l.t }`; app/js/io/import.js:483-491 `cleanTransform` | exact | app/js/model.js:5-5 `export const T0 = Object.freeze({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, opacity: 1 });` |
| 50 | page:Tutorial | site.kav | app/tutorial.html:7-7 `<title>NB3 Studio tutorial</title>`; app/tutorial.html:9-10 `./css/tutorial.css`; app/tutorial.html:12-45 `<main class="tut">` | exact | app/tutorial.html:7-7 `<title>NB3 Studio tutorial</title>` |
| 51 | webpart:TutorialSteps | tutorial.kav | app/tutorial.html:13-44 `<ol class="tut__steps">`; app/css/tutorial.css:1-16 `max-width: 720px` | exact | app/tutorial.html:33-33 `Ctrl + drag to slide left, right, up and down.` |
| 52 | data:LayerSource | studio-sample.kav | app/js/io/import.js:331-331 `type: 'svg'`; app/js/io/import.js:393-393 `type: 'bitmap'`; app/js/nb3/pipeline.js:426-498 `type: 'bitmap'`; app/js/io/import.js:507-512 `goodSrc` | exact | app/js/io/import.js:331-331 `src: { type: 'svg', markup: item.markup, shared, viewBox: viewBox.slice() },` |

## Units with no code

None. Every unit above has code in the studio.

## Clauses

The `when` clauses (a webpart asks the stage) and the `on` clauses (the stage answers), named as `kavana units` names them.
The other clauses (signature, composition, the descriptions) are covered by the unit rows above.

| # | Clause | Kav | Code | Confidence | Evidence |
|---|---|---|---|---|---|
| C1 | webpart:Topbar/when:stage.opened | topbar.kav | app/js/main.js:365-370 `openFiles`; app/js/main.js:372-382 `openSample`; app/js/main.js:432-436 `loadDemo`; app/js/main.js:273-280 `showDocument` | likely | app/js/main.js:434-434 `await showDocument(await fetchDemo(), 'Opened ' + DEMO_NAME);` |
| C2 | webpart:GlobalKeys/when:stage.setTool | shell.kav | app/js/main.js:842-843 `store.setTool(TOOL_KEYS[key]);` | exact | app/js/main.js:843-843 `store.setTool(TOOL_KEYS[key]);` |
| C3 | webpart:GlobalKeys/when:stage.moveCamera | shell.kav | app/js/main.js:844-845 `stage.setViewPreset(PRESET_KEYS[key]);` | exact | app/js/main.js:845-845 `stage.setViewPreset(PRESET_KEYS[key]);` |
| C4 | webpart:GlobalKeys/when:stage.fit | shell.kav | app/js/main.js:846-847 `actions.frame();` | exact | app/js/main.js:847-847 `actions.frame();` |
| C5 | webpart:GlobalKeys/when:stage.setSpinning | shell.kav | app/js/main.js:848-849 `actions.toggleSpin();` | exact | app/js/main.js:849-849 `actions.toggleSpin();` |
| C6 | webpart:GlobalKeys/when:stage.spread | shell.kav | app/js/main.js:850-852 `store.setView({ stretch: next }, { source: 'key' });` | exact | app/js/main.js:852-852 `store.setView({ stretch: next }, { source: 'key' });` |
| C7 | webpart:StageView/on:pick | stage.kav | app/js/stage/stage.js:521-524 `_onSelection()`; app/js/store.js:212-212 `select(id)` | exact | app/js/stage/stage.js:423-423 `s.on('selection', () => this._onSelection()),` |
| C8 | webpart:StageView/on:dropSelection | stage.kav | app/js/stage/stage.js:521-524 `_onSelection()`; app/js/main.js:865-866 `store.select(null);` | likely | app/js/main.js:866-866 `store.select(null);` |
| C9 | webpart:StageView/on:setTool | stage.kav | app/js/stage/stage.js:530-533 `_onTool()` | exact | app/js/stage/stage.js:425-425 `s.on('tool', () => this._onTool()),` |
| C10 | webpart:StageView/on:spread | stage.kav | app/js/stage/stage.js:549-552 `patch.stretch`; app/js/stage/sheets.js:81-112 `computeLayout` | exact | app/js/stage/sheets.js:68-68 `so at 1 the deck is a flat wall of` |
| C11 | webpart:StageView/on:moveCamera | stage.kav | app/js/stage/stage.js:142-144 `setViewPreset(name)` | exact | app/js/stage/stage.js:143-143 `this.rig.toPreset(name, this.instant)` |
| C12 | webpart:StageView/on:fit | stage.kav | app/js/stage/stage.js:120-124 `frame()` | exact | app/js/stage/stage.js:120-120 `Animates pan to 0,0 and zoom to 1.` |
| C13 | webpart:StageView/on:setSpinning | stage.kav | app/js/stage/stage.js:548-548 `rig.spin = Boolean(patch.spin);`; app/js/stage/rig.js:9-9 `SPIN_DEG_PER_S` | exact | app/js/stage/rig.js:9-9 `export const SPIN_DEG_PER_S = 20;` |
| C14 | webpart:StageView/on:turnTo | stage.kav | app/js/stage/stage.js:538-538 `rig.setRot(patch.rot)` | exact | app/js/stage/stage.js:538-538 `if (patch.rot) rig.setRot(patch.rot);` |
| C15 | webpart:StageView/on:opened | stage.kav | app/js/stage/stage.js:496-504 `_onDoc()`; app/js/main.js:187-205 `replaceDocument`; app/js/main.js:273-280 `showDocument`; app/js/main.js:95-103 `openStretch` | exact | app/js/main.js:278-278 `stage.playOpen({ stretch: openStretch(n) }).catch(() => {});` |
| C16 | webpart:ToolRail/when:stage.setTool | stage.kav | app/js/ui/toolrail.js:30-30 `store.setTool(t.id)`; app/js/ui/toolrail.js:34-43 `store.setTool(next);` | exact | app/js/ui/toolrail.js:30-30 `b.addEventListener('click', () => store.setTool(t.id));` |
| C17 | webpart:ViewDock/when:stage.spread | stage.kav | app/js/ui/dock.js:37-54 `createSlider` | exact | app/js/ui/dock.js:53-53 `onPress(btnFlat, () => actions.animateStretch(0));` |
| C18 | webpart:ViewDock/when:stage.moveCamera | stage.kav | app/js/ui/dock.js:81-81 `actions.setViewPreset(v.preset)` | exact | app/js/ui/dock.js:81-81 `onSelect: () => actions.setViewPreset(v.preset)` |
| C19 | webpart:ViewDock/when:stage.setSpinning | stage.kav | app/js/ui/dock.js:87-87 `actions.toggleSpin()` | exact | app/js/ui/dock.js:87-87 `onPress(btnSpin, () => actions.toggleSpin());` |
| C20 | webpart:ViewDock/when:stage.fit | stage.kav | app/js/ui/dock.js:88-88 `actions.frame()` | exact | app/js/ui/dock.js:88-88 `onPress(btnFit, () => actions.frame());` |
| C21 | webpart:ViewPanel/when:stage.moveCamera | panels.kav | app/js/ui/viewpanel.js:78-81 `resetBtn` | exact | app/js/ui/viewpanel.js:81-81 `onPress(resetBtn, () => actions.setViewPreset('front'));` |
| C22 | webpart:ViewPanel/when:stage.turnTo | panels.kav | app/js/ui/viewpanel.js:61-66 `write(axis, v)` | exact | app/js/ui/viewpanel.js:65-65 `store.setView({ rot: { ...shown } }, { source: 'orient' });` |
| C23 | webpart:LayersPanel/when:stage.pick | panels.kav | app/js/ui/layers.js:204-222 `list.addEventListener('click'` | exact | app/js/ui/layers.js:219-219 `store.select(id);` |
| C24 | webpart:GenerateDialog/when:stage.opened | dialogs.kav | app/js/ui/dialogs.js:105-129 `async function run()`; app/js/main.js:458-463 `generate` | exact | app/js/main.js:462-462 `await replaceDocument(doc, 'Picture ready` |
| C25 | webpart:RebuildDialog/when:stage.opened | dialogs.kav | app/js/ui/dialog-rebuild.js:161-166 `Open the result`; app/js/main.js:438-438 `newFromDataURL` | exact | app/js/ui/dialog-rebuild.js:164-164 `actions.newFromDataURL(res.after, docName + ' rebuilt');` |
| C26 | webpart:StageView/on:centre | stage.kav | app/js/main.js:689-693 `centre()`; app/js/stage/stage.js:131-136 `glideTo(v)`; app/js/stage/rig.js:551-563 `toRot(rot, instant)`; app/js/stage/rig.js:570-580 `frame(instant, goal = HOME)` | exact | app/js/main.js:691-691 `if (store.state.view.spin) store.setView({ spin: false });` |
| C27 | webpart:StageView/on:reset | stage.kav | app/js/main.js:695-709 `reset()`; app/js/main.js:258-262 `takeStart`; app/js/main.js:264-270 `addStart`; app/js/stage/stage.js:131-136 `glideTo(v)` | exact | app/js/main.js:706-706 `const opts = i === back.length - 1 ? { label: 'Reset' } : { live: true };` |
| C28 | webpart:InspectorPanel/when:stage.reset | panels.kav | app/js/ui/inspector.js:93-93 `actions.reset()` | exact | app/js/ui/inspector.js:93-93 `onPress(btnReset, () => actions.reset());` |
| C29 | webpart:InspectorPanel/when:stage.centre | panels.kav | app/js/ui/inspector.js:94-94 `actions.centre()` | exact | app/js/ui/inspector.js:94-94 `onPress(btnCentre, () => actions.centre());` |

## Code no unit describes

Every scope file that no Code cell above names. These are shared helpers and the local server (kept, but not part of the
current version).

| File | What it holds |
|---|---|
| server.js | The local Node server (port 4577, `node server.js`), kept in the repository but not part of the current version: the browser version needs no server. It serves `app/`, answers /api/status, /api/log and /api/key, makes the paid calls /api/image and /api/detect through OpenRouter (a key sent in the X-OpenRouter-Key header first, then its own key in .env; the page no longer sends one, because it no longer calls this server) and /api/svg-layers through Google's API with the server's Gemini key, writes logs/calls.jsonl, and turns PNG frames into an MP4 with ffmpeg in exports/. Its model ids (server.js:15-16) are the values of the units imageModel and detectModel. Its detect call asks for 8 parts unless told otherwise, from 3 to 10 (server.js:631-632), as the page's own copy does (app/js/nb3/direct.js:187-188): that is the at most eight of SplitDialog. No Kavana unit describes it. |
| app/js/io/raster.js | Canvas and picture helpers: decoding with a size cap, `alphaBox`, `cropCanvas`, `bleedEdges`, `encodeBitmapURL`. |
| app/js/nb3/api.js | The page's calls (`requestImage`, `requestDetect`, `requestLog`, `checkKey`), each handed to nb3/direct.js, which talks to openrouter.ai from this browser and keeps the call log here. There is no server mode any more (the units imageModel, detectModel and CallLogPanel name direct.js). |
| app/js/ui/tips.js | The tooltip layer (`initTips`) that shows every `tip` of the page. |
| app/js/ui/widgets.js | Small controls: `createSeg` (segmented rows), `createSwitch`, `kbd`. |
| app/js/ui/kit.js | Dialog building blocks: `statusLine`, `errorLine`, `field`, `button`, `shapeGlyph`. |
| app/js/ui/menus.js | Menus and popovers: `openMenu`, `openPopover`, `renderItems`, `closePopover`. |
| app/js/ui/dom.js | DOM helpers: `h`, `onPress`, `setDisabled`, `money`, `sentence`. |
| app/js/ui/modal.js | The modal frame of every dialog (`showModal`): the dimmed page, the title, focus, Esc. |
| app/js/ui/slider.js | The slider widget (`createSlider`) of the dock's Stretch and Lens. |
| app/js/ui/scrub.js | The scrub field widget (`createScrub`) of the View panel, the dock's percent field and the inspector: drag or type, wrap at 180, double-click the label to reset. |
