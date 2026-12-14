# Third-party provenance

Runtime dependencies are Mediabunny and an inline subset of Lucide icons, loaded locally on demand for offline export. No installer, build script, CDN, telemetry or remote media source is used by the exporter.

- **Mediabunny 1.66.7**, https://github.com/Vanilagy/mediabunny, MPL-2.0, browser IIFE bundle built via upstream `scripts/bundle.ts` esbuild settings from pinned commit `442beea7968d1068628b87dab23f15f18b21c699` (`mediabunny-1.66.7.js`, lazy-loaded via `STUDIO.loadMediabunny()` for `atlas-export.js` and `v32-video-optimizer.js`). Copyright and MPL-2.0 notice remain inline in the bundle; full license: `Mediabunny-LICENSE.txt`. Covered source: https://github.com/Vanilagy/mediabunny/tree/442beea7968d1068628b87dab23f15f18b21c699 . Bundle SHA-256: `630e7ab768ec2114f86ed171be7b478bbee165883b1f596886b91980de12914e`.
- **WebAV**, https://github.com/WebAV-Tech/WebAV/tree/42dd6fd65ccbda39c729265c14aab56ac4d28235, MIT, Copyright (c) 2023 风痕. The `ready / tick(time in microseconds) / destroy` boundary in `packages/av-cliper/src/clips/iclip.ts` informed the independently implemented local video adapter. No WebAV runtime is bundled. License: `WebAV-LICENSE.txt`.
- **maxrects-packer**, https://github.com/soimy/maxrects-packer/tree/86046856faaca67532c1841e2e8ce8c2017ffdbd, MIT, Copyright (c) 2017 Shen Yiming. Efficiency and user-data-boundary tests informed atlas conservation, padding and immutable-input checks. The existing packing algorithm is retained; no maxrects runtime is bundled. License: `maxrects-packer-LICENSE.txt`.

Research source pin for Mediabunny was `aa5923124db643ff865c756a1558c2d1d37ae9bd`; the released bundle above has its own explicit gitHead. Audit scope, incomplete automatic scans and the user's authorized manual-review exception are recorded in `docs/superpowers/plans/2026-11-03-three-repo-integration.md`.

- **Lucide 1.68.0** (`lucide-static`), https://lucide.dev, ISC. 54 unmodified icon paths are inlined as `<symbol>` elements in `index.html` (`#iconSprite`) and referenced with `icon(name)` from `js/core/02-mapping-spatial.js`. No font, script or network request. License: `lucide-LICENSE.txt`.
- **Fluent UI System Icons (Color & Filled subset)** (`@fluentui/svg-icons` via Iconify `fluent-color` & `fluent`), https://github.com/microsoft/fluentui-system-icons, MIT. 13 icon paths are inlined as `<symbol id="i-tb-*">` elements in `index.html` (`#iconSprite`) for row-1 `.topbar` controls (`#newProject`, `#workspace24ProjectsBtn`, `#undoBtn`, `#redoBtn`, `#toolbar18-more`, `#importStagePackBtn19`, `#aiChat18Toggle`, `#account18Chip`, `#manualBtn30`, `#helpBtn`, `#uiSettingsBtn16`). No font, script or network request. License: `fluentui-system-icons-LICENSE.txt`.
- **MediaPipe Tasks Vision 0.10.14** (`@mediapipe/tasks-vision@0.10.14`), https://github.com/google-ai-edge/mediapipe, Apache-2.0, Copyright 2023 The MediaPipe Authors. Local offline runtime and model tasks stored in `js/vendor/mediapipe/`:
  - `js/vendor/mediapipe/vision_bundle.mjs` — SHA-256: `e77f281f9619150d937023c355bae170e9120e3b9e43f1e23a2a7bee07197669`
  - `js/vendor/mediapipe/wasm/vision_wasm_internal.js` — SHA-256: `9440cf0cc0cea21800e31581ec32aeedcc5fbf9df4509796bbc7d3f99e52ab9c`
  - `js/vendor/mediapipe/wasm/vision_wasm_internal.wasm` — SHA-256: `f82a8e6c05e08a44cc9f9e7ec5f845935bcbb1b1500ebe8c2f4812fb4e2917dc`
  - `js/vendor/mediapipe/pose_landmarker_lite.task` — SHA-256: `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`
  - `js/vendor/mediapipe/hand_landmarker.task` — SHA-256: `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`
  Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0).
- **Mocapy**, https://github.com/justinjohn0306/Mocapy/tree/c249615db6663c8490d50280b8e46c37caf065e2, MIT License, Copyright (c) 2026 Justin John. Selective algorithm port in `js/modules/v19-video-dance-mocap.js` (`detect_browser.html`, `pipeline.py`, `solve/wrist.py`, `solve/legs.py`, `solve/root.py`, `solve/fingers.py`, `export/bvh.py`).
- **video-to-3d-mocap**, https://github.com/cg960/video-to-3d-mocap/tree/cb52a6991090aeeace827af99f8574b218be7b7d, MIT License, Copyright (c) 2026 cg960. Selective algorithm port in `js/modules/v19-video-dance-mocap.js` (`mocap/skeleton.py`, `mocap/temporal.py`, `mocap/exporters.py`, `mocap/backends/__init__.py`, `blender_scripts/retarget_in_blender.py`, `mocap/tracking.py::postprocess_tracks`).
- **toyxyz_RGBMocap**, https://github.com/toyxyz/toyxyz_RGBMocap/tree/9617daed16ebc943cd00b358d29329deba4529d8, MIT License, Copyright (c) 2026 toyxyz. Selective algorithm port in `js/core/01-math-webgl.js` and `js/modules/v19-video-dance-mocap.js` (`mocap/pear/foot_lock.py`, `mocap/pear/temporal_filter.py`, `mocap/contact_trajectory.py`, `mocap/multilevel_contacts.py`, `mocap/hand_lock.py`, `mocap/palm_contact.py`, `mocap/anatomical_ik.py`, `mocap/mixamo_rig.py`, `mocap/source_bvh.py`, `mocap/biped_bvh.py`, `mocap/export_options.py`, `mocap/bvh_bind.py`, `mocap/bone_overlay.py`, `mocap/foot_contacts.py`, `mocap/footlock_editor.py`).
- **instanthmr**, https://github.com/naturalpad-studio/instanthmr/tree/eac9ca7c2cca3e02461636d88206a251ee613c5e, Apache-2.0 License, Copyright 2026 NaturalPad Studio. Selective algorithm port in `js/modules/v19-video-dance-mocap.js` (`instanthmr/smoothing.py::_Tracks`, `instanthmr/pipeline.py::keypoint_box`, `tools/build_contact_floor.py::fit_floor`).

---

## waveform-playlist (Audio Peaks, Fade Curves, Musical Ticks & Linked Annotation Boundary Math)

- **Source**: `https://github.com/naomiaro/waveform-playlist/tree/d620a1d202b8033ec038b8c87cd307c3d7d2557b` (`packages/webaudio-peaks/src/index.ts`, `packages/core/src/utils/peaksGenerator.ts`, `packages/dawcore/src/utils/peak-rendering.ts`, `packages/core/src/fades.ts`, `packages/core/src/utils/musicalTicks.ts`, `packages/core/src/utils/beatsAndBars.ts`, `packages/core/src/utils/meterDetection.ts`, `packages/core/src/annotations/boundaries.ts`, `packages/dawcore/src/utils/annotation-playing.ts`, `packages/core/src/clipTimeHelpers.ts`)
- **Target**: `js/core/04-sequencer-director.js`, `js/core/06-rundown-choreo-boot.js`, `js/modules/v13-timecode-laser-mount.js`
- **License**: MIT License — Copyright (c) 2015 Naomi. Full license text in `js/vendor/waveform-playlist-LICENSE.txt`.

---

## wavesurfer.js (Spatially Indexed Column-Grid Marker Stacking & Pointer-Anchored Zoom)

- **Source**: `https://github.com/katspaugh/wavesurfer.js/tree/66742bade56d51c43ce881dfdc1c107ba6acaaeb` (`src/label-stacking.ts`, `src/renderer-utils.ts`, and zoom/minimap UI interaction patterns in `src/plugins/zoom.ts` & `src/plugins/minimap.ts`)
- **Target**: `js/core/04-sequencer-director.js`, `js/modules/v13-timecode-laser-mount.js`
- **License**: BSD-3-Clause License — Copyright (c) 2012-2023, katspaugh and contributors. Full license text and disclaimer in `js/vendor/wavesurfer-LICENSE.txt`.

---

## 3d-director-desk (Cubic-Bezier Route Easing, Hold Windows & Constant-Speed Arc-Length Timing)

- **Source**: `https://github.com/xiaozangao/3d-director-desk/tree/a6c931cd36d8263d986706f74ab4efe9d5151959` (fork of `jiguang132/storyai-3d-director-desk`, `src/editor/schema/routeTiming.ts`, `src/editor/motion/routeCustomEasingPresets.ts`, `src/editor/motion/ObjectMotionTransport.tsx`)
- **Target**: `js/core/06-rundown-choreo-boot.js`
- **License**: MIT License — Copyright (c) 2026 YZ. Full license text in `js/vendor/3d-director-desk-LICENSE.txt`.

---

## meshoptimizer (`MeshoptSimplifier` & `MeshoptEncoder` Client-Side WASM Runtime)

- **Source**: `meshoptimizer@1.1.1` (matching `https://github.com/zeux/meshoptimizer` JS WASM APIs), local offline runtime loaded dynamically on demand by `js/modules/v25-mesh-optimizer.js`.
- **License**: MIT License — Copyright (C) 2016-2026 Arseny Kapoulkine (`arseny.kapoulkine@gmail.com`). Full license text in `js/vendor/meshoptimizer-LICENSE.txt`.
- **Adaptation Note**: Top 2 copyright comment lines annotated as `/*! @license MIT ... */` (preserving inline copyright under minified public bundle output) and ONLY the trailing ESM statement (`export { MeshoptSimplifier };` / `export { MeshoptEncoder };`) replaced with a 1-line UMD/`globalThis` attachment for classic `<script>` compatibility on `file://` and HTTP. All upstream WebAssembly and simplification/compression logic is unmodified.
- **Files & SHA-256 Digests**:
  - `js/vendor/meshopt-simplifier.js`: adapted SHA-256 `2f7fa7f43d404a95b643fde101e9cf12469baca8e098466321f7736a1620a65e` (upstream `meshopt_simplifier.js` SHA-256 `d2e80c60a84c700947f97ab4678cc222a5b9ab409a0745eef2dcaa79bb1ef922`)
  - `js/vendor/meshopt-encoder.js`: adapted SHA-256 `b11b563270d3a9540d226ab97a211d6f804bd955685ab4b0c3eb10f622b694e7` (upstream `meshopt_encoder.js` SHA-256 `1838ec71953c9008ad2eb06bb2ab34c588e3403ed7db2206420b72dcdef208cd`)


---

## earcut (`mapbox/earcut` Polygon Triangulation)

- **Source**: `https://github.com/mapbox/earcut` at commit `934e54d8bed85387330b7acaa5d2f5ba30a460a3` (`src/earcut.js`, `2026-10-22`), used by `js/modules/v29-led-shaped-wiring.js` for triangulating CNC Fomex bezel rings around shaped/polygon LED walls.
- **License**: ISC License — Copyright (c) 2026, Mapbox. Full license text in `js/vendor/earcut-LICENSE.txt`.
- **Adaptation Note**: Wrapped in an IIFE exposing `globalThis.earcut` (`earcut.deviation`, `earcut.flatten`, `earcut.refine`) with a top `/*! @license ISC ... */` banner for zero-bundler classic `<script>` compatibility; all triangulation logic is unmodified.
- **Files & SHA-256 Digests**:
  - `js/vendor/earcut.js`: adapted SHA-256 `e591229c9f479a3c6ffe278322ef80e71560b1cd90660cb82f3a7887eafb8380` (upstream `src/earcut.js` SHA-256 `ac5731052a49f961a66d58c4ce5254ae690745bdbb8f65b43d36d9694919ac1a`)

---

## driver.js (`nilbuild/driver.js` Core Spotlight Tour Engine)

- **Source**: `https://github.com/nilbuild/driver.js` at commit `7c442ae7e2722585de297ffe97b6e3e99e951b45` (`v1.14.0`, `2026-11-14`, `packages/driver/src/driver.ts`), lazy-loaded on demand by `js/modules/v30-studio-guides.js` for interactive Spotlight Tours.
- **License**: MIT License — Copyright (c) Kamran Ahmed. Full license text in `js/vendor/driver.js-LICENSE.txt`.
- **Adaptation Note**: Bundled via `esbuild` into a standalone IIFE exposing `window.driver.js` (`target: es2020`, 0 runtime deps, 0 telemetry) with CSS moved into `css/09-guides-tour.css` for Dark UI studio theming; all upstream tour/overlay/popover/interaction logic is unmodified.
- **Files & SHA-256 Digests**:
  - `js/vendor/driver.js.iife.js`: SHA-256 `091bb96dc8e5f00f5c87816e7325f16076836e040e3f6eefb7d2ad84d80d1bf4`
  - `js/vendor/driver.js-LICENSE.txt`: SHA-256 `f445c969223d27bccd71cb99cf5bc6bf09c44f1c263398961e0ee9f16bf53c2b`

---

## open-video-compressor (Target-MB Bitrate / Scale / FPS Planner & Overshoot Retry)

- **Source**: `https://github.com/ken-fs/open-video-compressor` at commit `ba4bf067fe09eca741b5f464eec3a9fbb5ee966a` (`v0.1.1`, `src/plan.ts`, `src/engine.ts`, `test/plan.test.ts`).
- **Target**: `js/modules/v32-video-optimizer.js`, `tests/video-import-guard.test.mjs`.
- **License**: MIT License — full license text in `js/vendor/open-video-compressor-LICENSE.txt`.

---

## browser-video-compression (WebCodecs Stall Watchdog, Software Fallback & Guardrails)

- **Source**: `https://github.com/karuha-m/browser-video-compression` at commit `18772f9ab057da91af8051fb405335b60568e446` (`v0.2.0`, `src/index.ts`).
- **Target**: `js/modules/v32-video-optimizer.js`, `tests/video-import-guard.test.mjs`.
- **License**: MIT License — full license text in `js/vendor/browser-video-compression-LICENSE.txt`.
