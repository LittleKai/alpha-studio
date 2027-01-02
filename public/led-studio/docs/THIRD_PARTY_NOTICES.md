# Third-Party Notices & Clean-Room Architecture Provenance

ALPHA Creative LED Studio operates 100% locally/offline without remote telemetry or external runtime CDN dependencies. Vendor license files and pinned bundle hashes are maintained in `js/vendor/NOTICE.md` and `js/vendor/*-LICENSE.txt`.

## Clean-Room Technique & Mathematical Reference Statement (V20 Stage Upgrade)

During the 2026-11-14 architectural audit (`docs/_archive/scout-reports/plans/2026-11-14-master-stage-studio-upgrade-plan.md`), two local reference archives were statically inspected under a strict **Clean-Room boundary (`extraction_set = []`)**:

- **`saltline_project`** (`manifest sha256:e9facfb0fa6056f8332f24f0fa741fef7ca0eb363442bf7bd7484a3560a43d18`) — static architectural inspection only; **0 bytes of source code, shaders, CSS, or assets were copied**.
- **`lanternfall`** (`manifest sha256:ef50a958da7a6cc6ba3bb51e5c3f30b084bf5db976a1fa491ad98a626b8468db`, MIT License) — static architectural inspection only; **0 bytes of source code, shaders, audio, or assets were copied**.

All stage rendering, procedural GPU material baking (`js/modules/v20-stage-pbr-baker.js`), SFX instancing, choreography IK, Web Audio DSP, and compact CAD UI features in ALPHA Creative LED Studio were written from scratch in native WebGL2 (`GLSL ES 3.00`), 32-byte `pos+normal+uv` VBOs, V0.4 metric stage coordinates, and classic `<script src>` (`window.STUDIO`) modules, drawing on standard published graphics, robotics, and signal-processing literature:

1. **Oblique Near-Plane Clipping for Planar Reflections:** Eric Lengyel, *"Oblique View Frustum Depth Projection and Clipping"*, Journal of Game Development, Vol. 1, Issue 2, 2005.
2. **Contact-Hardening Soft Shadows (PCSS), Vogel Disk Sampling & Receiver-Plane Depth Bias:** Randima Fernando, *"Percentage-Closer Soft Shadows"*, ACM SIGGRAPH Sketches, 2005; Zachary Wartell et al. / Andrew Lauritzen, *"Sample Distribution Shadow Maps"*, 2011.
3. **Tangent-Free Surface Gradient Bump Mapping:** Morten S. Mikkelsen, *"Bump Mapping Unparametrized Surfaces on the GPU"*, 2010; *"Surface Gradient-Based Bump Mapping Framework"*, JCGT, 2020.
4. **Normal-Variance Specular Anti-Aliasing:** Michael Toksvig, *"Mipmapping Normal Maps"*, Journal of Graphics Tools, 2005; Anton Kaplanyan et al., *"Filtering Distributions of Normals for Shading Antialiasing"*, HPG 2016.
5. **Closed-Form Analytical Point-Light Airlight & Exponential Height Fog:** Bo Sun, Ravi Ramamoorthi, Srinivasa G. Narasimhan, Shree K. Nayar, *"A Practical Analytic Single Scattering Model for Real Time Rendering"*, ACM TOG (SIGGRAPH), 2005; Inigo Quilez, analytic height-fog integrals.
6. **AgX Display Rendering Transform & Karis HDR Downsample Filter:** Troy Sobotka, AgX color transform (MIT); Brian Karis, *"Next Generation Post Processing in Call of Duty: Advanced Warfare"*, SIGGRAPH Advances in Real-Time Rendering, 2014.
7. **Centripetal Catmull-Rom Splines ($\alpha = 0.5$):** Cem Yuksel, Scott Schaefer, John Keyser, *"Parameterization and Applications of Catmull-Rom Curves"*, CAD, 2011.
8. **Equal-Power Crossfade & 2nd-Order Butterworth Bi-Quad Filtering:** Julius O. Smith III, *Introduction to Digital Filters with Audio Applications*, CCRMA, Stanford University.

## Bundled & Selective-Port Third-Party Notices

Full provenance, commit pins, SHA-256 checksums, and license texts (MIT, BSD-3-Clause, ISC, Apache-2.0, MPL-2.0) for **Mediabunny 1.65.0**, **Lucide 1.68.0**, **Fluent UI System Color Icons (MIT — 13 inline `<symbol id="i-tb-*">` icons in `index.html`)**, **MediaPipe Tasks Vision 0.10.14**, **Meshopt Decoder**, **Mocapy** (MIT), **video-to-3d-mocap** (MIT), **toyxyz_RGBMocap** (MIT), **instanthmr** (Apache-2.0), **waveform-playlist** (MIT), **wavesurfer.js** (BSD-3-Clause), **3d-director-desk** (MIT), **WebAV** (MIT), and **maxrects-packer** (MIT) are documented in `js/vendor/NOTICE.md` alongside their respective `js/vendor/*-LICENSE.txt` files.

## Auto-to-Music Show Generation Provenance & Clean-Room References

1. **`Destinhue/dsh-better-ears`** (`https://github.com/Destinhue/dsh-better-ears@faa33351583f0740990cf401a9ce8d16cb9e0887`, `MIT` License) — algorithmic reference and pure-JS DSP adaptation for log-mel spectral flux onset detection, parabolic sub-frame interpolation, octave-rivalry coherence, Ellis DP beat tracking, dual Kick/Chroma mod-4 downbeat selection, and 300–3500 Hz vocal-band share gating (`js/core/04-sequencer-director.js`, `js/core/05-lighting-desk.js`).
2. **`JohnBreault/xlights-mcp-server`** (`https://github.com/JohnBreault/xlights-mcp-server@6cc8d03c6a7c501e403cd15f8f424c38611265f7`, `MIT` License) — algorithmic reference for `O(T)` prefix-sum checkerboard novelty segmentation, downbeat snapping, multi-scale `0.25s/2s/8s` energy slopes, `2/3/4` meter inference, and 3-layer role-based multi-system show orchestration (`Bed`, `Motion`, `Drop-Accent`, anti-repeat memory, palette cycling, vocal suppression).
3. **`audiojs/beat`** (`https://github.com/audiojs/beat@ba1a223805421e248a7a7ea87b41d9dfde1ba08a`, `MIT` License) — algorithmic reference for raised-cosine `±10%` `gridPhase` alignment, Davies & Plumbley half-tempo octave disambiguation (`>130 BPM`), and synthetic multi-genre regression test patterns (`tests/bvh-tempo.test.mjs`, `tests/auto-music-show.test.mjs`).
4. **Clean-Room Signal-Processing & Control Reference (`LedFx/LedFx@28ad9d514501fc5b52178565e2c84f748543ff08`, `GPL-3.0`, strict `extraction_set = []`)** — `0` bytes of GPL source code or assets were copied. Standard mathematical formulations for dual-slope asymmetric exponential smoothing (`ExpFilter` rise/decay), adaptive peak normalization, transient delta, `200ms` strobe cooldown, and priority frequency-band hysteresis (`switch_time`) were authored cleanly from scratch in vanilla JavaScript (`js/core/04-sequencer-director.js`, `js/modules/v13-timecode-laser-mount.js`, `js/modules/v14-fx-timecode.js`, `js/modules/matrix/matrix143.js`).

## V22 Lighting Console Interop, GDTF/MVR & SMPTE LTC Provenance

1. **MIT / Apache-2.0 Algorithmic & Protocol References (Clean Vanilla-JS Ports):**
   - `ma2-tc-cut` (`MIT`) — XML `<Timecode>` span cutting and ripple shifting patterns (`js/modules/v18-pro-exporters-local.js::cutMaTimecodeXml`).
   - `grandma2-hub`, `gma2-plugins` (`MIT`), `dj-lights` (`MIT`), and `grandma2-mcp` (`MIT`/`Apache-2.0`) — grandMA2 `3.9.60` `FixtureLayer` 1-based `<Address>`, `xsi:schemaLocation`, split `<Macro>` (`Delete Dmx /nc`, `Assign Fixture At Dmx`, `Move3D`, `page.id`), REAPER `.rpp` marker extraction, Type-1 SMF `.mid` (`480 PPQ`), 100-block fixture audits, pre-export lint checks (`js/modules/v18-pro-exporters-local.js`, `js/modules/v22-show-linter.js`), and preview-only moving-head `MotorSim22` velocity/accel inertia + `snapdark` slewing dimmer (`js/core/05-lighting-desk.js`, distinct from advisory/eye-hazard telemetry).
2. **Strict Clean-Room Specification & Architectural References (`extraction_set = []`, `0` bytes copied):**
   - **`ASLS-org/studio`** (`78d32ccac08e02e8489c0b8a7bc6a73e5e8feea5`, `GPL-3.0`, strict `extraction_set = []`) — `0` bytes of GPL code copied. Clean-room ES2022 re-implementation of bounded GDTF 1.2 ZIP/XML parsing, O(1) `Int16Array(256)` capability LUTs, CIE `xyY` → sRGB conversion, `GDTFStore22`, multi-cell DMX encoding, non-destructive pan/tilt calibration, and Y-up 8-tool rig placement + non-enumerable symmetry (`js/modules/v22-fixture-profile-ir.js`, `js/modules/v22-show-linter.js`, `js/core/02-mapping-spatial.js`, `js/modules/v18-lumistage-commercial.js::cellDmx22`).
   - **V22 Phase 3 clean-room UI, choreography & WebGL2 beam optics (`ASLS-org/studio` architectural reference & published graphics/control math, strict `extraction_set = []`)** — `0` bytes of GPL code copied. Clean-room implementations of 29 standard cubic-Bezier easing curves (`CURVE_PRESETS_22`, `solveCubicBezier9`), 17 pan/tilt shapes (`PT_SHAPES_22`), 13 color palettes (`COLOR_PRESETS_22`), `waveDir`/`mirrorHalf`/`pwmWidth`/`equalizeDeg`, centroid/transient-driven Auto-Music planning + ILDA Laser timeline blackout/gate/ray choreography, Canvas 2D `scopes22`, and `BEAM_TEXELS_22=13` `RGBA32F` beam state + `beamRolloff22` (`1 - exp(-peak)`) + mip-LOD `TEXTURE_2D_ARRAY` gobo sampling (`textureLod`) + `<= 16`-facet prism (`js/core/05-lighting-desk.js`, `js/modules/v12-fixture-desk.js`, `js/modules/v13-timecode-laser-mount.js`, `js/modules/v14-fx-timecode.js`, `js/modules/v18-lumistage-commercial.js`, `js/modules/recovery142.js`, `js/core/01-math-webgl.js`, `js/core/06-rundown-choreo-boot.js`).
   - **`nightfall-lightdesk`** (`MPL-2.0`, strict `extraction_set = []`) — `0` bytes of MPL code copied. Standard **DIN SPEC 15801 (MVR 1.6)** `C^T · R_yup · C` basis rotation conjugation, multi-entry MVR+GDTF ZIP closure (`js/modules/v18-pro-exporters-local.js::exportLightingMvr18`), bounded local MVR 1.6 ZIP/XML importer with `R_yup` inverse conversion (`js/modules/v22-fixture-profile-ir.js::parseMvrBounded`), ANSI **E1.31 (sACN)** `Stream_Terminated` (`0x40` x3) and Art-Net 4 `OpSync`/`OpPoll`/`OpPollReply` (`scripts/dmx-udp-bridge.mjs`).
   - **SMPTE ST 12M-1 / Published Standard (`libltc` `LGPL` architectural reference only, `extraction_set = []`)** — `0` bytes of LGPL code copied. Zero-dependency SMPTE 12M 80-bit biphase-mark WAV encoder (mono, stereo Y-cable, batch ZIP) and clean-room JavaScript `LtcDecoder` + `TimecodeFollower` (`js/modules/v22-ltc-timecode.js`).
   - **`QLC+` (`GPL-2.0`):** Explicitly deferred / not integrated.

## V23 grandMA2 FixtureType XML, Extended OFL & Bi-Directional Art-Net/sACN DMX IN Provenance

1. **MIT Dataset Attribution:**
   - **`OpenLightingProject/open-fixture-library`** (`https://github.com/OpenLightingProject/open-fixture-library@d4cc0dd6dc58eddb5edcca2186292b421dc8bf92`, `MIT`) — curated offline stage fixture definitions, physical DMX channel footprints, `ShutterStrobe` capability bands, ColorWheel color tables, and multi-cell matrix layouts (`js/data/ofl-fixtures.js`).
2. **Clean-Room Technique & Protocol References (`extraction_set = []`, `0` foreign code bytes copied):**
   - **`chienchuanw/gma2-mcp`** (`https://github.com/chienchuanw/gma2-mcp@a906bce9c813ae737d40bba82ae8ecda58c077c0`, `Apache-2.0`, `extraction_set = []`) — architectural reference for grandMA2 FixtureType XML `<Modules><ChannelType><ChannelFunction><ChannelSet>` & `<Instances>` resolution and `_SHUTTER_SCOPED` query disambiguation (`js/modules/v22-fixture-profile-ir.js`, `js/modules/v18-pro-exporters-local.js`).
   - **`margau/dmxnet`** (`https://github.com/margau/dmxnet@fe5280fccabd59aa45fca8a47d62c23cb14ac460`, `MIT`, `extraction_set = []`) — Art-Net 4 RX `ArtDmx` strict BE `Length` / 15-bit `Port-Address` validation and 239-byte `ArtPollReply` auto-discovery (`scripts/dmx-udp-bridge.mjs`).
   - **`InanisOmnia/sACN`** (`https://github.com/InanisOmnia/sACN@fbda3cda905db0295a201191025ad145a6f7393b`, `Apache-2.0`, `extraction_set = []`) — ANSI E1.31 RX multi-console priority/HTP/LTP universe merging, mod-256 sequence continuity check, and `Stream_Terminated` source eviction (`scripts/dmx-udp-bridge.mjs`).

### MIT License Reference Text (Applicable to MIT-Licensed Upstream Algorithmic References)

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## V26 Architectural Hall & Venue Builder Provenance

1. **MIT Port Attribution (`js/modules/v26-hall-venue-builder.js`):**
   - **`laanlabs/openPlan3D`** (`https://github.com/laanlabs/openPlan3D@a20649eb96e0217fb88a606c7916bee538ddaf6b`, `MIT`, Copyright (c) 2026 theLodgeStudio) — Selective TypeScript-to-JavaScript port adapted to Y-up metres (`cm -> m`) and pure WebGL2 `Float32Array` buffers (`makeMesh`) for wall T-junction/crossing splitting (`splitWallsAtJunctions26`), planar room/hole detection (`detectRooms26`, `roomHoles26`, `roomInteriorPoint26`), sloped wall profile spans around openings (`wallProfileSpans26`, `openingFrameBoxes26` with `0.005 m` anti-Z-fight reveal, `createSlopedBoxMesh26`), interior scanline area (`interiorRoomArea26`), and 2D CAD wall outlines (`planWallOutlines26`). Zero Three.js dependencies copied.
   - **`Bakar404/venue-planner`** (`https://github.com/Bakar404/venue-planner@f73f556916ed8169523f767d8069f90b8f391f61`, `MIT`, Copyright (c) 2026 Ahmed Abdelsalam) — Selective port converted from feet to metres (`FT2_TO_M2 = 0.09290304`, `M_PER_FT = 0.3048`) for inward wall offsets (`insetPolygon26`), polygon overlap collision (`polygonsOverlap26`), usable floor area & circulation capacity rating (`analyzeHall26`), exit/overflow conflict checks, spiral placement (`findFreeSpot26`), and `esc`-escaped architectural SVG output (`exportHallSvg26`).
2. **Clean-Room Independent Implementations (`extraction_set = []`, `0` foreign code bytes copied):**
   - **`ISHAN2JADHAV/interactive-floor-planner`** (`https://github.com/ISHAN2JADHAV/interactive-floor-planner@d828344328ceac211e9d5a5f7ff82a1e6f96cbd5`, `MIT`, Copyright (c) 2026 FloorPlan Studio Pro Contributors) — Clean-Room mathematical concept reference for perimeter seat distribution (`getSeatPositions26`) and offline regex prompt-to-hall synthesis (`generateHallFromPrompt26`) with strict HTML escaping and polygon collision.
   - **`aalavandhaann/blueprint-js`** (`https://github.com/aalavandhaann/blueprint-js@f9ab104ead0d7e2d58a919e5d709f428a0c4e789`, `MIT`, substantive commit 2023) — Clean-Room geometric half-space camera cutaway concept (`updateCameraWallCutaway26`, dot product > 0.05) computed directly from `StageEngine` spherical orbit camera vectors.
   - **`earcutPolygon26` (`js/modules/v26-hall-venue-builder.js`)** — Independent Clean-Room ear-clipping triangulator written from scratch for horizontal floor/ceiling slabs and concave polygon decomposition (zero third-party `earcut` or Three.js packages).

---

## V27 Stage Lighting Optics & Calibrated Photometry Provenance

All V27 stage lighting photometry, LM-63 `.ies` parsing, spectral gel transmission, EV100/auto-exposure, unified instanced volumetric beam rendering (`Tier A` + `Tier B` BackSide 4-sample `1/u²` + `BeamHalo`), and pure-JS timeline/DMX/motor kinematics (`js/modules/v27-lighting-optics.js`, `js/modules/v27-beam-renderer.js`, `js/core/01-math-webgl.js`, `js/core/02-mapping-spatial.js`, `js/core/04-sequencer-director.js`, `js/core/05-lighting-desk.js`, `js/modules/v14-fx-timecode.js`, `js/modules/v18-lumistage-commercial.js`) were authored cleanly from scratch under a strict **Clean-Room license boundary (`extraction_set = []`, `0` bytes copied from any GPL-3.0 or proprietary codebase)**, derived exclusively from published standards and permissive literature:

1. **IESNA LM-63 Photometric File Standard (`parseIesLm6327`, `buildDefaultIesBank27`):** ANSI/IES LM-63-02 / LM-63-1995 standard file layout (`TILT=NONE`/`TILT=INCLUDE`, vertical/horizontal candela tables, Type C photometry).
2. **Physically-Based Camera Exposure (EV100) & Windowed Distance Attenuation (`computeExposureFromEv10027`, `stepAutoExposure27`, `FS`):** Sébastien Lagarde & Charles de Rousiers, *"Moving Frostbite to Physically Based Rendering 3.0"*, SIGGRAPH 2014; Google Filament PBR documentation (Apache-2.0) for windowed inverse-square attenuation $(1 - (d/r)^4)^2 / \max(d^2, 10^{-4})$ and standard $EV_{100} = \log_2(L \cdot S / K)$ with $1 / (1.2 \cdot 2^{EV_{100}})$.
3. **Subtractive Gel/CMY Spectral Transmission & CIE Luminous Efficacy (`computeSpectralColorGain27`):** CIE 1931 / Rec.709 luminous efficiency weighting $(0.2126, 0.7152, 0.0722)$ and Beer-Lambert subtractive filter transmittance for dichromatic/gel theatrical fixtures.
4. **IEEE 754 Bit-Level NaN/Inf Firewall (`finiteOrZero27`):** IEEE 754 binary32 exponent mask (`0x7f800000u`) via GLSL ES 3.00 `floatBitsToUint`.
5. **Analytic Truncated-Cone Ray Span & `1/u²` Inverse-CDF Volumetric Importance Sampling (`buildBeamBasisYUp27`, `solveConeSpanYUp27`, `integrateInverseSq4Tap27`, `TIER_B_FS_27`):** Standard quadratic ray-cone intersection in right-handed Y-up local space without normalizing `localDir` (preserving world-space meters `t`), exact antiderivative $\int du / u^2 = -1/u$ importance CDF, Beer-Lambert dual-leg extinction, and Henyey-Greenstein phase function (1941).
6. **Soft-PLL Rate Locking, Phase-Anchor Continuity, Analytic Shuttered Strobe & Multi-Turn Yoke IK (`computeSoftPllVideoRate27`, `rebasePhaseAnchor27`, `evalShutteredStrobe27`, `createDmxPeakHoldBuffer27`, `solveMultiTurnPanTilt27`, `evalLampThermalAndWarmDim27`):** Classical proportional phase-locked loop, exact periodic square-wave antiderivative over exposure interval $[t, t + \Delta t]$, selective channel peak-hold envelope, and spherical moving-head yoke flip equivalence $(p \pm 180^\circ, -\theta)$.
7. **Package 2 Photorealistic Stage Passes (`v27-beam-renderer.js`, `v27-shadow-gobo.js`):** Clean-room 3D tilted multi-prism facet splitting (`PRISM_TRANSMISSION = 0.88 / facets`), Vogel disk 9-tap depth-occluded aperture glare with bloom energy budget attenuation, native WebGL2 `DEPTH_COMPONENT16` `sampler2DShadow` hardware-PCF dirty-hashed 256-tile shadow atlas + FNV-1a wait-aged scheduler, separable 3-sigma Gaussian RGB gobo baking + analytic 8-blade framing shutter half-planes, Ware & Cowan (1983) Helmholtz-Kohlrausch chromatic lightness lift for 24-LED aperture rings, and turning-angle galvo-dwell laser projection.
8. **Package 3 Bounce, Live IMAG, Safety Linter & Anti-Moiré/LOD (`v27-lighting-optics.js`, `v27-shadow-gobo.js`, `v22-show-linter.js`, `01..03`):** Clean-room Lambertian disk-to-point diffuse LED wall form-factor bounce (`P10-lite`, inserted prior to emissive/planar reflection), gated `12×4×12` world-space light cluster diagnostic (`P9`), p95-adaptive ping-pong Live IMAG virtual camera with strict self-feedback exclusion (`A4`), swept-volume moving-head tilt clearance & floating fixture safety linter (`A3`), 48/58 FPS anti-oscillation hysteresis + detached-canvas `webglcontextlost` recovery (`A7b`), and `fwidth` Nyquist anti-moiré LED cabinet seams, screen-space-error `<=1px` auto-LOD & 8-slot hysteresis 2D HUD labels (`A8`).

---

## V28 Concert Auto-Director, Pro Console & Stage Workflow Provenance

All V28 modules (`js/modules/v28-concert-director.js`, `js/modules/v28-console-patch-pro.js`, `js/modules/v28-stage-workflow-pro.js`, `css/07-v28-pro-workflow.css`) were authored cleanly from scratch under a strict **Clean-Room license boundary (`extraction_set = []`, `0` foreign code bytes copied)** using public standards and standard mathematical formulas:

1. **Planckian Blackbody CCT (`kelvinToHex28`):** Standard Tanner Helland piecewise logarithmic blackbody approximation (`1800K–12000K`).
2. **LEE Filters Standard Theatrical Gel Table (`LEE_GELS_28`):** Published industry gel catalog codes (`L101–L205`) and nominal sRGB/transmission reference values.
3. **DMX512-A Patching, Spatial Row Numbering & Video Processor Sizing (`buildUniverseHeatmap28`, `computeSpatialRigNumbers28`, `computeLedWallBom28`):** ANSI E1.11 DMX512-A 512-channel universe grid rules and standard 500×1000mm / 500×500mm P3.91 LED cabinet engineering math.

---

## V29-P0 Engineering, Shaped LED & CAD Measure Provenance

1. **Bundled Permissive OSS (`ISC`):**
   - **`mapbox/earcut`** (`https://github.com/mapbox/earcut@934e54d8bed85387330b7acaa5d2f5ba30a460a3`, `ISC`, Copyright (c) 2026, Mapbox) — bundled as `js/vendor/earcut.js` (license: `js/vendor/earcut-LICENSE.txt`, SHA-256 pinned in `js/vendor/NOTICE.md`) for polygon + hole triangulation of CNC Fomex bezels around shaped LED walls (`js/modules/v29-led-shaped-wiring.js`).
2. **Strict Clean-Room Engineering Modules (`extraction_set = []`, `0` foreign GPL/proprietary bytes copied):**
   - **WebCodecs 4K60 Hardening (`js/modules/atlas-export.js`, `js/modules/export142.js`):** Standard BPP bitrate scaling, H.264 `DECLARED_RATES` level-cap probing, 2 GiB memory backlog guard, and AAC→Opus fallback.
   - **2D Direct-Stiffness FEM Truss/Tent Solver & Review Governance (`js/modules/v29-structural-fem.js`):** Classical 6-DOF Euler-Bernoulli 2D beam/frame direct-stiffness formulation, Perry-Robertson buckling curve (Eurocode 9 / Al 6082-T6), **TCVN 2737:2023** wind/load combinations, **EN 13814** 21m clear-span advisory, canonical sorted-key `reviewSignature`, and greedy stock truss `fitReport`.
   - **Shaped LED Cabinet Packing, Homerun/Manual Wiring & IEC Copper Cable Sizer (`js/modules/v29-led-shaped-wiring.js`, `js/core/02-mapping-spatial.js`, `js/core/03-live-atlas-audio.js`, `js/modules/v18-lumistage-commercial.js`):** Clean-room 7×7 sub-cell polygon packing, miter-clamped bevel offset, `evenodd` calibration mask, `homerun`/`manual`/`adaptive_snake` wiring + `P1-BK` redundancy labels, and IEC copper voltage-drop sizing (`ΔU% <= 3.0%`).
   - **CAD-Grade Persistent 3D Measure Tool (`js/modules/v29-measure-cad.js`, `js/modules/v16-asset-library.js`):** Clean-room 9-tier geometric snap hierarchy, live local-space object anchors, 3-point angle / fixture throw calculation, and 2D callout collision spreading.


---

## V30 In-App Guides, Spotlight Tour & Illustrated Handbook Provenance

1. **Bundled Permissive OSS (`MIT`):**
   - **`nilbuild/driver.js`** (`https://github.com/nilbuild/driver.js@7c442ae7e2722585de297ffe97b6e3e99e951b45`, `MIT`, v1.14.0) — bundled core runtime (`packages/driver/src/driver.ts` + core/overlay/popover/interaction/tour/dom renderer) as `js/vendor/driver.js.iife.js` (license: `js/vendor/driver.js-LICENSE.txt`, SHA-256 pinned in `js/vendor/NOTICE.md`), lazy-loaded on demand by `js/modules/v30-studio-guides.js` for interactive Dark UI Spotlight Tours over native `<dialog open>` and WebGL2 stage.
2. **Clean-Room Pattern Reference (`Apache-2.0`, `extraction_set = []`, `0` upstream code bytes copied):**
   - **`simonw/shot-scraper`** (`https://github.com/simonw/shot-scraper@f14311db6b2176f859205b4ff0adbf59f07bbc9f`, `Apache-2.0`, v1.12, Copyright Simon Willison) — architectural pattern reference for Pydantic `extra="forbid"` YAML shot schema, `--output`/`--no-clobber` filtering, union selector bounding-box + padding calculation, and Windows `Path.as_uri()` guard in `scripts/capture-guide-shots.py` (excluding `sh:`/`python:`/`server:` shell actions and `gh:` remote fetching).

---

## V38 Laser LED Mapping Provenance (Clean-Room Ports & Local Reuse)

All V38 upgrades inside `js/modules/keymoment/laser-led-mapping.js` were implemented as clean-room ES2022+/WebGL2 (`#version 300 es`) ports with zero new external runtime dependencies or vendor blobs (`extraction_set = []` for upstream repos):

1. **Local Bundled Reuse (`MPL-2.0`, already vendored in `js/vendor/mediabunny-1.66.7.js`):**
   - `deepScanWithMediabunny38` reuses `S.loadMediabunny()` (`CanvasSink.canvasesAtTimestamps`) from `js/modules/atlas-export.js` for sequential WebCodecs Deep Scan decoding (`300 MB` Blob guard, `finally` disposal, automatic `<video>` seek fallback).
2. **`Fil/lap-jv`** (`https://github.com/Fil/lap-jv@0e5dfea61149f6a4b2ff094484469e31cf48c797`, License: `NONE` — CAUTION: no root LICENSE file in upstream repo; clean-room mathematical re-implementation of Jonker-Volgenant 1987 shortest augmenting path algorithm) — `lapjvAssign38` typed-array bipartite assignment replacing greedy nearest-neighbor loops in `applyGalvoSmoothing38`.
3. **`casiez/OneEuroFilter`** (`https://github.com/casiez/OneEuroFilter@3e2b68b692be3465444057698819ac258ddcdc71`, `BSD-3-Clause` file header — CAUTION: no root LICENSE file in upstream repo; Copyright 2019 Inria / Gery Casiez) — `createOneEuroFilter38` & `stepOneEuro38` adaptive velocity-aware low-pass smoothing in `applyGalvoSmoothing38`.
4. **`DCtheTall/glsl-canny-edge-detection`** (`https://github.com/DCtheTall/glsl-canny-edge-detection@5259d5a1fbd118ca015802363bf3cbe8d9188845`, `MIT` License) — architectural reference for decomposed separable 3-tap blur, branchless 4-axis NMS, double-thresholding, and 2-pass 8-neighbor hysteresis in `extractFrameFeatures38` (avoiding upstream radial blur bug in `lib/intensity-gradient.glsl:30-34` and nested 1,215-tap fetch blowup).
5. **`wwwtyro/instanced-lines-demos`** (`https://github.com/wwwtyro/instanced-lines-demos@c1e57960b39cf1acce9bd27ded164e5e013fdb36`, `Unlicense`) — clean-room WebGL2 `#version 300 es` instanced 3D screen-extruded segment & round-cap/join geometry (`buildRoundCapJoinUnit38`, `ensureV38Gl`, `renderWebgl38`) rendered depth-tested into `StageEngine` `sceneFBO` prior to HDR bloom/tone-mapping (excluding pre-built `docs/*.min.js` bundles).
6. **`nannou-org/lasy`** (`https://github.com/nannou-org/lasy@a9e79a5ef104c81149286e66def3a9ac49dfa097`, `MIT OR Apache-2.0`) — clean-room Eulerian graph, odd-degree pairing, angle-biased Hierholzer circuit traversal, blanking settle delay, sharp-corner dwell, and fractional-error excess point distribution (`optimizeGalvoPaths38`).
7. **`brakoish/svg2ilda`** (`https://github.com/brakoish/svg2ilda@3c2031822a9063333fd7bf396560747f2c897d02`, License: `NONE` — CAUTION: no LICENSE file in upstream repo; clean-room ILDA Format 5 binary encoder & fixed 2-opt component ordering) — `encodeIldaFormat538` & `exportKmToIlda38` (adds strict `<= 65535` uint16 point-count guard, printable ASCII `0x20..0x7E` header sanitization, and inner `.reversed` flag flipping during 2-opt reversal).

### BSD-3-Clause Attribution Notice (`OneEuroFilter`, Inria / Gery Casiez)

Copyright 2019 Inria. Redistribution and use in source and binary forms, with or without modification, are permitted provided that the copyright notice, conditions, and disclaimer are retained; provided "AS IS" without warranty.

---

## V39 CC0-1.0 Stage SFX Pack Provenance

Eleven stereo MP3 stage sound effects (`assets/sfx/*.mp3`, plus offline `file://` `.pack.js` caches excluded from web deployment) are bundled with SHA-256 checksums recorded in `assets/sfx/manifest.json` and zero attribution obligation:

1. **`wyzowl/sfx-kit`** (`https://github.com/wyzowl/sfx-kit`, **`CC0-1.0`**) — curated via `Robj1925/free-sfx-library` (`co2_jet`, `pyro_boom`, `spark_crackle`, `metal_clank`, `chime_hit`, `sub_drop`, `rain_bed`, `crowd_applause`, `confetti_pop`).
2. **`soundza/soundkit`** (`https://github.com/soundza/soundkit`, **`CC0-1.0`** audio) — curated via `Robj1925/free-sfx-library` (`crowd_cheer`, `stage_riser`).

All clips were trimmed, peak/loudness normalized (`-16 LUFS`, `-1.5 dBTP`), faded out to prevent clicks, and re-encoded to 48 kHz stereo 128 kbps MP3 via `ffmpeg`.
