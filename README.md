# Color Lab

An offline, interactive companion to `../color_science_tonemapping.md`.
The goal is simple: every concept gets a toy you can move.

**Open it by double-clicking `index.html`.** No server, no build step, no network.
It uses classic `<script>` tags on purpose so `file://` works in Edge, Chrome and Firefox.

---

## Status: all 12 modules ready

| | |
|---|---|
| Modules | **The Pipeline**, **Light & Color**, **Human Vision & CIE**, **Transfer Functions**, **Spaces & Gamuts**, **The Two Axes**, **Color Management**, **Tone Mapping**, **Grading & Look**, **Sensors**, **Compression**, **Recap** |
| Math core | 7 transfer functions, RGB↔XYZ matrices, Bradford adaptation, Hill RRT+ODT fit, AgX, five tone operators, ASC CDL, ARRI Wide Gamut 3, CIE 1931 spectral integration, metamer solving, hue-preserving gamut mapping, Bayer/demosaic, ISO/DR model, YCbCr subsampling, 8×8 DCT |
| Quality gate | **105 math assertions** (`node tools/verify.js`) + **38 content checks** in `#/selftest` |
| Recap | **33 questions** (3 per layer), instant explanations, per-module results, best score saved |
| Dashboard | module completion + quiz best/last + per-module quiz accuracy, all in `#/recap` |
| Depth | **37 optional "Go deeper" cards** across the 11 teaching modules: math, failure modes and on-set practice, 8 canvas figures, per-card self-checks |

The sidebar and progress tracker now light up all twelve modules.

---

## What is in the box

```
color-lab/
  index.html              shell + script order
  css/lab.css             dark studio UI, responsive
  js/color.js               single source of truth for color math
  js/cie-data.js            CIE 1931 2° CMFs at 5 nm (380–780) + spectral locus
  js/spectral.js            SPD integration, Gaussian spectra, metamer solving
  js/chromaticity.js        reusable CIE xy diagram (fill, locus, gamut triangles)
  js/scenes.js              synthetic AP1 plates: OCIO chart and HDR frame
  js/sensor.js              Bayer CFA, demosaic, ISO/DR model
  js/compression.js         quantise/dither, YCbCr, chroma subsampling, DCT
  js/plot.js                tiny canvas plotting helper
  js/app.js                 router, sidebar, progress, shared lesson UI
  js/deep.js                "Go deeper" cards: renderer, open-state, canvas figures
  js/pipeline3d.js          Module 0 3D pipeline diorama (one literal model per stage)
  js/vendor/three.bundle.js vendored three.js for the diorama (offline, no CDN)
  js/widgets/pipeline.js    Module 0 interactive
  js/widgets/transfer.js    Module 3 lab: curves, probe, ramps, HDR tab
  js/widgets/light.js       Module 1 SPD mixer + metamer
  js/widgets/vision.js      Module 2 chromaticity picker
  js/widgets/spaces.js      Module 4 gamut triangles + RGB readout
  js/widgets/twoaxes.js     Module 5 raw/proper 2×2 container grid
  js/widgets/ocio.js        Module 6 config simulator + reference chain
  js/widgets/tonemap.js     Module 7 A/B tone map + hue probe
  js/widgets/grade.js       Module 8 ACEScct CDL vs post-RRT CDL
  js/widgets/sensor.js      Module 9 Bayer lab + ISO/DR lab
  js/widgets/compress.js    Module 10 bit depth, chroma, DCT, codecs
  js/widgets/recap.js       Module 11 quiz + progress dashboard
  js/widgets/selftest.js    the quality gate (105 math + 38 content assertions)
  data/lessons.js           course map + lesson copy
  tools/verify.js           headless math verification (Node)
  tools/cdp.js              optional Edge/CDP QA helper
```

### Deep links

- `index.html#/pipeline`
- `index.html#/light`
- `index.html#/vision`
- `index.html#/transfer`
- `index.html#/spaces`
- `index.html#/two-axes`
- `index.html#/ocio`
- `index.html#/tonemap`
- `index.html#/grade`
- `index.html#/sensor`
- `index.html#/compress`
- `index.html#/recap`
- `index.html?tab=hdr#/transfer` — opens the HDR tab directly
- `index.html#/selftest`

---

## Verification

### Math suite

```bat
node tools/verify.js
```

Exit code 0 means all 105 assertions pass; exit code 1 prints the failures.
The same suite is rendered in the app at `#/selftest`.

The recap quiz is separate from the math gate: 33 questions, 3 per content layer,
with instant explanations and per-module breakdowns. The best score and last attempt
are stored in `localStorage` under `colorlab.quiz.v1`; module completion is stored in
`colorlab.progress.v1`.

Tolerances:

- vectors and white points: `±1e-4`
- inverse and matrix round-trips: `±1e-5`
- Hill/ACES tone-map neutrality: `±1e-5` (the published fit matrices are rounded to 5 decimals)
- Hill full-chain vs AP1 shortcut: `±1e-10`
- container identity (M2): `±1e-5`
- equal-energy chromaticity: `±1e-3`
- metamer reconstruction: `±1e-6`
- AgX neutrality/monotonicity: `±1e-9`
- AWG3 and LogC3/AWG3 round-trips: `±1e-5`
- ISO DR/clip/floor: `±1e-3`
- demosaic flat-field: `±1e-9`
- DCT round-trip: `±1e-9`
- YCbCr round-trip: `±1e-12`

### Interactive QA (optional)

`tools/cdp.js` drives headless Edge through the DevTools protocol:

```bat
node tools/cdp.js inspect <url> [width] [height]
node tools/cdp.js check   <url> [width] [height]
node tools/cdp.js shot    <url> <width> <height> <out.png> [clickSelector]
node tools/cdp.js eval    <url> "<expression>" [width] [height]
node tools/cdp.js persist <url> [width] [height]
```

`inspect` lists elements extending past the viewport; `check` cycles all routes and
reports console errors; `persist` verifies the progress survives a reload.
It expects Edge at the default Windows path.

---

## How the math is organized

`js/color.js` is the only place formulas live. Widgets call it; they never re-implement a curve.

- **LogC3 / LogC4** implement OCIO's `LogCameraTransform` parameters as shipped in the
  ACES studio config, including the tangent linear toe below the break. The black and
  18% values are not hardcoded; they fall out of the transform.
- **Matrices** are derived at load time from primaries + standard white XYZ triples.
  That avoids hand-typed matrix constants and makes the white-point tests meaningful.
- **Bradford** adaptation is applied at every white-point crossing. The full
  `AP0 → XYZ → AP1 → Rec.709 → AP0` round-trip is a test, not a comment.
- **Hill RRT+ODT** stores the published BakingLab matrices row-major (the GLSL
  constructor is column-major). Both the literal full chain and the AP1 shortcut are
  implemented and compared.
- **PQ** takes normalized nits (`0.01 = 100 nits`), not scene-linear. The function
  name and the tests say so.
- **Spectral integration** (`js/spectral.js`) multiplies an SPD by the baked CIE 1931
  2° CMFs at 5 nm. Metamers are solved as three positive Gaussian bands whose
  integrated XYZ matches the target; the solver tries candidate wavelength triples and
  rejects negative amplitudes.
- **Gamut mapping** has two variants: the swatch version (`gamutMapSRGB`) normalises
  max(R,G,B) to 1 for a consistent patch, while the image version
  (`gamutMapSRGBImage`) leaves in-gamut pixels untouched. Both move toward D65 along
  the chromaticity line; the tests check that property.
- **The Two Axes** encodes an AP1 scene into four containers, records gamut/code
  clipping, decodes back to AP1 and reports the maximum round-trip error. That is why
  the in-gamut chart converges to 1 LSB while the Rec.709 emitter cannot.
- **AgX** uses the compact inset-matrix → log2 → polynomial sigmoid → outset-matrix
  port, including its final `pow(2.2)`; the exact sRGB OETF is applied at display time.
  The inset/outset matrices are stored row-major (the GLSL constructor is column-major).
- **Tone maps** all return display-linear sRGB. Clip/Reinhard/Hable operate on linear
  Rec.709; ACES Hill operates on AP1; AgX converts AP1 → linear sRGB first.
- **The ARRI Wide Gamut 3** matrix is lifted directly from the ACES OCIO studio config.
  It is used only for the OCIO camera-file path, and its round-trip is tested.
- **The CDL** is the ASC form `(in·slope + offset)^power`, then saturation around
  Rec.709 luma. The grading module applies it in ACEScct (standard) and in
  display-linear (demonstration).
- **Bayer/demosaic** uses an RGGB CFA and two reconstructions: bilinear (the normal
  estimate) and nearest (the blocky one). Both are tested on a flat field, where they
  must return the original color exactly.
- **The ISO model** is deliberately simple: fixed shutter/aperture, ISO as gain,
  full well 50,000 e⁻, read noise 4 e⁻. The widget shows the clip point moving with
  gain and the noise floor moving when the shutter compensates. It is a teaching
  model, not a camera simulation.
- **Compression** uses Rec.709 YCbCr, 2×1 / 2×2 chroma averaging, and an orthonormal
  8×8 DCT with the standard JPEG zigzag. The DCT round-trip and the constant-block
  (DC-only) case are tested.

---

## Assumptions and limits

- The page assumes an **sRGB display**. Canvas output is not color-managed beyond sRGB.
- The Hill fit is an **approximation** of the ACES 1.x RRT+ODT, not a reference renderer.
- The transfer-lab ramps show **raw encoded code values**, deliberately, so LogC3 looks
  washed out. They are not a color-managed preview.
- Module 3's PQ and HLG x-axes are different physical quantities; the UI says so.
- The CIE diagram fill is gamut-mapped to sRGB; it is an illustration, not a spectral
  measurement. The triangles and the locus are exact.
- The lab ships no external assets, fonts, CDNs or network calls.

---

## Final audit

- **105 / 105** math assertions pass in Node, plus **38 content assertions** in the
  in-app gate (37 deep-dive cards across 11 modules, figure ids, checks and copy).
- **33 / 33** quiz questions render and score; best/last persist; the dashboard
  reflects module completion and per-module quiz accuracy.
- All 13 routes (12 modules plus `selftest`) load with zero console errors.
- Desktop and 430 px mobile layouts checked for every module.
- No placeholder modules remain; the fallback page only appears if a widget fails to
  mount.

---

## Adding a module

1. Add metadata and content in `data/lessons.js`.
2. Add `js/widgets/<id>.js` exposing `CL.widgets.<id>.mount(view, mod)`.
   Return a cleanup function if you add timers or window listeners.
3. Add the script tag to `index.html` before `js/app.js`.
4. Set `status: 'ready'` on the module.
5. Use `CL.ui.moduleShell(mod, content, demoHTML)` so the page keeps the shared
   header, callout, try-this, quiz and deeper sections.
6. If the module needs new math, add it to `js/color.js` **and** a vector to
   `tools/verify.js` **and** the selftest widget. The gate must stay green.

---

## Sources

- sRGB: IEC 61966-2-1
- Rec.709: ITU-R BT.709 OETF
- LogC3 / LogC4: ARRI LogCameraTransform parameters in the ACES OCIO studio config
  (`studio-config-v2.2.0_aces-v1.3_ocio-v2.3.ocio`)
- ACEScct: S-2016-001
- PQ: SMPTE ST 2084
- HLG: ITU-R BT.2100
- Matrices: primaries + white points, Bradford adaptation
- ACES fit: Stephen Hill / BakingLab RRT+ODT approximation
- AgX: compact inset/sigmoid/outset port (Troy Sobotka / bwrensch minimal GLSL)
- AWG3 matrix: ACES OCIO studio config (v2.2.0)
- ASC CDL: American Society of Cinematographers CDL specification
- Bayer CFA / demosaic: RGGB model, bilinear and nearest reconstructions
- ISO/DR: simplified fixed-exposure sensor model (50,000 e⁻ full well, 4 e⁻ read noise)
- Compression: Rec.709 YCbCr, 4:2:2 / 4:2:0 chroma averaging, orthonormal 8×8 DCT
- CIE 1931 2° CMFs: CIE / colour-science dataset, 5 nm, 380–780
