/* Color Lab — course map and lesson copy.
 * Every technical term is kept and explained in plain language where first introduced.
 */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};

  var modules = [
    { id: 'pipeline', num: 0, title: 'The Pipeline', kicker: 'Orientation', status: 'ready',
      teaser: 'Follow one beam of light from the film set, through the camera and computer, to your monitor.' },
    { id: 'light', num: 1, title: 'Light & Color', kicker: 'Layer 1', status: 'ready',
      teaser: 'Spectrums, physical light vs. human brightness, and why two different light mixes can look identical.' },
    { id: 'vision', num: 2, title: 'Human Vision & CIE', kicker: 'Layer 2', status: 'ready',
      teaser: 'Why three cone types turn a full spectrum into three numbers (XYZ), and how to read the horseshoe color map.' },
    { id: 'transfer', num: 3, title: 'Transfer Functions', kicker: 'Layer 3 · Encoding', status: 'ready',
      teaser: 'How cameras and screens stretch or squeeze brightness numbers (sRGB, Rec.709, LogC3/4, ACEScct, PQ, HLG) so files store light efficiently.' },
    { id: 'spaces', num: 4, title: 'Spaces & Gamuts', kicker: 'Layer 4', status: 'ready',
      teaser: 'How three primary colors and a white point draw a triangle of reachable colors—and what negative RGB numbers mean.' },
    { id: 'two-axes', num: 5, title: 'The Two Axes', kicker: 'ACEScg', status: 'ready',
      teaser: 'Why "linear brightness" and "wide color gamut" are two separate properties—and what breaks when you mix them up.' },
    { id: 'ocio', num: 6, title: 'Color Management', kicker: 'Layer 5 · OCIO', status: 'ready',
      teaser: 'How OpenColorIO (OCIO) configs tag files, convert them into one working space, and prepare them for your screen.' },
    { id: 'tonemap', num: 7, title: 'Tone Mapping (RRT)', kicker: 'Layer 6A · RRT', status: 'ready',
      teaser: 'How the Reference Rendering Transform (RRT) and tone mappers (Clip, Reinhard, Hable, ACES Hill, AgX) compress unbounded scene light into a filmic look.' },
    { id: 'odt', num: 8, title: 'Display Output (ODT)', kicker: 'Layer 6B · ODT', status: 'ready',
      teaser: 'How the Output Device Transform (ODT) adapts one rendered picture to sRGB monitors, Rec.709 TVs, D60 cinema, DCI-P3, and HDR10 PQ screens.' },
    { id: 'grade', num: 9, title: 'Grading & Look', kicker: 'Layer 7', status: 'ready',
      teaser: 'Why color grading uses CDL controls inside log space (ACEScct) before tone mapping, instead of after.' },
    { id: 'sensor', num: 10, title: 'Sensors', kicker: 'Layer 8', status: 'ready',
      teaser: 'How a digital sensor captures one color per pixel (Bayer mosaic), builds full RGB (demosaicing), and trades ISO gain for highlight room.' },
    { id: 'compress', num: 11, title: 'Compression', kicker: 'Layer 9', status: 'ready',
      teaser: 'What bit depth, color resolution (4:2:0 vs 4:4:4), and JPEG/video block math (DCT) discard to shrink files.' },
    { id: 'recap', num: 12, title: 'Recap', kicker: 'Review · Quiz', status: 'ready',
      teaser: '36 visual questions across every stage of the pipeline, with step-by-step explanations.' },
    { id: 'lut', num: 13, numLabel: 'LUT', isRef: true, title: 'LUTs (1D, 3D & Shapers)', kicker: 'Reference · Tools & Formats', status: 'ready',
      teaser: 'What 1D vs. 3D .cube files store, why Show LUTs feel like RRT+ODT, and how Log Shaper Sandwiches work inside linear Nuke comps.' }
  ];

  var groups = [
    { label: 'Start', ids: ['pipeline'] },
    { label: 'Foundations', ids: ['light', 'vision', 'transfer', 'spaces'] },
    { label: 'The ACES pipeline', ids: ['two-axes', 'ocio', 'tonemap', 'odt', 'grade'] },
    { label: 'Capture & delivery', ids: ['sensor', 'compress'] },
    { label: 'Reference', ids: ['lut'] },
    { label: 'Review', ids: ['recap'] }
  ];

  var content = {
    pipeline: {
      title: 'The Pipeline',
      kicker: 'Orientation',
      lede: 'Most color mistakes in VFX and grading happen because a number is treated as if it belongs to the wrong stage. Follow one beam of light from the film set to your monitor to see what each step actually changes.',
      oneSentence: 'Color management is simply keeping track of what your RGB numbers mean at every step—from physical light in front of the lens (scene-referred) to pixel values built for a screen (display-referred)—so every tool converts them correctly.',
      stages: [
        {
          id: 'scene', name: 'Scene light', short: 'real-world light', side: 'scene',
          values: '0 → 100,000+ cd/m² (unbounded)',
          body: 'Light leaves a set lamp or window (a "practical"), bounces off faces and props, and enters the camera lens. In the real world there are no pixel limits or 0–255 files—only physical light energy ("radiance"), where bright sun or lamps can be thousands of times stronger than deep shadows.',
          why: 'Data tied directly to real-world brightness is called "scene-referred" (meaning the numbers measure scene light, not screen brightness). Keeping this full range is what lets VFX glows, blurs, and lighting behave naturally.'
        },
        {
          id: 'sensor', name: 'Sensor', short: 'counts photons (linear)', side: 'scene',
          values: 'linear · Bayer grid · full-well clip',
          body: 'Inside the camera, microscopic light buckets ("photosites") count incoming photons and turn them into a linear electric charge—twice the light produces twice the signal. Each photosite sits under a single red, green, or blue filter in a 2×2 checkerboard called a "Bayer CFA" (Color Filter Array), so the raw sensor captures a mosaic rather than full RGB at every pixel.',
          why: 'Sensor values are already linear with light, but their color response belongs only to that camera model, and every sensor eventually fills up and clips highlights when photons overflow each bucket.'
        },
        {
          id: 'log', name: 'Log encode', short: 'packs light for storage', side: 'storage',
          values: 'LogC3 / LogC4 / S-Log3 (0.0–1.0)',
          body: 'Still inside the camera’s processor (right behind the sensor), linear light gets bent through a logarithmic curve ("log encoding") before saving to a memory card with limited bits (such as 10-bit 0–1023). Note: when shooting Cinema RAW (ARRIRAW / RED R3D), the camera skips baking log in-camera and stores sensor RAW directly on the card so software handles log/debayering later.',
          why: 'Log is purely a compact transport container inside the camera—so raw log footage looks pale and flat until an IDT in your computer reverses it back to linear light.'
        },
        {
          id: 'file', name: 'File', short: 'saved numbers + tag', side: 'storage',
          values: '0–1023 steps (10-bit) + color tag',
          body: 'Written onto the memory card inside the camera (and then carried to your workstation), a file stores grid integers—like 0 to 1023—plus metadata tags saying which camera log curve and gamut created them. Without that tag, a number like 400 could be dark linear light, mid-gray LogC3, or bright sRGB; the pixel numbers alone cannot tell you.',
          why: 'Once the memory card leaves the camera and enters the studio computer, the IDT relies on those metadata tags to decode the numbers accurately.'
        },
        {
          id: 'idt', name: 'IDT', short: 'camera → pipeline space', side: 'scene',
          values: 'LogC3 / AWG3 → ACES scene-linear',
          body: 'The Input Device Transform (IDT) is the doorway into your color pipeline. It reverses the camera’s specific log curve (putting 18% middle gray back at 0.18) and uses a 3×3 matrix to translate the camera’s sensor colors (like ARRI Wide Gamut 3 / AWG3) into the shared ACES reference space.',
          why: 'Every camera brand sees color slightly differently. The IDT standardizes footage from ARRI, RED, Sony, and CG renders into one common language—skip or pick the wrong IDT, and every tool after it works on distorted numbers.'
        },
        {
          id: 'working', name: 'ACEScg', short: 'math & VFX workspace', side: 'scene',
          values: 'AP1 gamut · scene-linear (1.0 ≠ max)',
          body: 'Compositing, 3D rendering, blurs, and lighting happen in ACEScg: a wide-gamut (AP1) "scene-linear" space. "Linear" means doubling a pixel value literally doubles the physical light; "unbounded" means 1.0 is just a white reference card, while flames or sun highlights can reach 10.0, 25.0, or higher without clipping.',
          why: 'Physical math—like motion blur, depth-of-field bokeh, lens glows, and transparent merges—only looks photorealistic when computed in a linear working space wide enough to hold bright saturated lights.'
        },
        {
          id: 'grade', name: 'Comp / grade', short: 'creative look (CDL)', side: 'scene',
          values: 'ACEScct log round-trip',
          body: 'Creative color adjustments (often saved as a CDL—Color Decision List with Slope, Offset, Power, and Saturation—or an LMT, Look Modification Transform) are temporarily converted into ACEScct (a grading-friendly log space), adjusted, and converted right back to linear ACEScg.',
          why: 'Lifting shadows ("Offset") in linear light adds flat haze across the image like lens flare. Wrapping the grade inside log ACEScct keeps colorist wheels smooth and natural while preserving all HDR highlights for later.'
        },
        {
          id: 'rrt', name: 'Tone Map (RRT)', short: 'tone mapping · highlight roll-off', side: 'display',
          values: 'scene-linear → idealized display (0–1)',
          body: 'The Tone Mapping stage—called the RRT (Reference Rendering Transform) in ACES—bridges unlimited scene light to a viewable picture. It applies a smooth filmic S-curve ("tone curve") that adds pleasing shadow contrast ("toe") and gently rolls bright highlights ("shoulder") down toward 1.0 instead of harsh digital clipping.',
          why: 'In ACES, the RRT tone mapper does not know what screen you own—it outputs an idealized picture meant for a theoretical perfect display. Keeping the tone-map look separate from hardware lets the same master target SDR, cinema, or HDR TVs.'
        },
        {
          id: 'odt', name: 'ODT', short: 'fit to real hardware', side: 'display',
          values: 'sRGB · DCI-P3 · Rec.2020 PQ',
          body: 'The Output Device Transform (ODT) adapts that idealized RRT picture to a specific physical screen. It converts primaries to the monitor’s color triangle (gamut), caps brightness to the screen’s limit (like 100 nits for sRGB or 1,000+ nits for HDR), and applies the final signal curve the screen expects.',
          why: 'Splitting RRT (creative filmic curve) from ODT (target hardware) lets you export an sRGB web preview, a DCI-P3 theater projector master, and an HDR TV delivery from the exact same graded work.'
        },
        {
          id: 'display', name: 'Display', short: 'monitor emits light', side: 'display',
          values: '0–255 steps (8-bit sRGB) → light',
          body: 'Your monitor receives display-referred code values (0–255 in standard sRGB), decodes them through its built-in screen curve (the display EOTF—Electro-Optical Transfer Function), and drives its pixels to emit physical light into your eyes.',
          why: 'Viewers never see raw scene-linear numbers—they only ever see what survives this final monitor decode. If anything upstream skipped an IDT, RRT, or ODT, this screen immediately exposes the mistake.'
        }
      ],
      tryThis: [
        'Click <strong>File</strong> in the 3D view. Look at the numbers: why can a saved value like <code>400</code> never tell you its true color without a metadata tag?',
        'Step to <strong>Tone Map (RRT)</strong> and switch the probe to <strong>Hot Window [24, 19, 13]</strong>. Watch how numbers far above <code>1.0</code> smoothly roll back inside <code>0–1</code>.',
        'Switch to <strong>Debug</strong> mode and test all four broken cases. Watch how the live 3D monitor screen reacts when you skip <strong>IDT</strong>, skip <strong>ODT</strong>, or move <strong>Comp / grade</strong> after <strong>RRT</strong>.'
      ],
      quiz: [
        {
          q: 'Where does the IDT (Input Device Transform) sit, and what does it fix?',
          a: 'Right between the camera file and the working space (ACEScg). It undoes the camera’s storage log curve and translates camera-specific colors into ACES scene-linear.'
        },
        {
          q: 'Which part of the pipeline is scene-linear (numbers directly proportional to light)?',
          a: 'The working space (ACEScg) and the raw sensor before log encoding. The camera file uses a log curve for storage, and the display uses a display curve (sRGB/PQ).'
        },
        {
          q: 'Why does ACES separate the RRT from the ODT?',
          a: 'The RRT handles the universal filmic tone curve ("the look"), while the ODT handles specific screen limits—gamut size, brightness (nits), and display encoding ("the hardware").'
        }
      ],
      deep: [
        {
          tag: 'Math', title: 'Every stage tracks three properties',
          body: 'Every node in a color pipeline passes RGB numbers along with three hidden rules that define what those numbers mean: (1) Domain—are we measuring unlimited real-world light (scene-referred) or screen brightness 0–1 (display-referred)? (2) Transfer function—are numbers straight linear light, or bent through a curve like LogC3 or sRGB? (3) Gamut—which three primary R/G/B colors do those numbers mix?\n\nA color bug happens whenever one stage outputs one set of rules, and the next stage assumes another.',
          bullets: [
            'Sensor: scene-referred, linear light, camera gamut (AWG3)',
            'Log encode: storage-domain, LogC3 curve, still camera gamut (AWG3)',
            'IDT: scene-referred, linear light, ACES working gamut (AP1)',
            'Display: display-referred, sRGB curve, monitor gamut (Rec.709)'
          ],
          check: { q: 'What is the only property that changes during Log encode?', a: 'The transfer function switches from linear to LogC3 (for storage). The camera color primaries (AWG3) stay untouched until the IDT converts them.' }
        },
        {
          tag: 'Math', title: 'The handoffs, in order',
          body: 'Before the IDT, your pixel values belong to the physical camera that shot them. Inside the IDT, camera quirks are translated into one universal scene-linear space (ACES). From ACEScg through grading, all renders, plates, and graphics share one physical language.\n\nFinally, the RRT + ODT act as the translator out to a screen. Once you learn which handoff translates which property, finding any broken color transform becomes straightforward detective work.',
          check: { q: 'At which exact stage does camera-specific color become universal pipeline color?', a: 'At the IDT (Input Device Transform). Before it, the colors depend on the camera brand; after it, everything shares ACES coordinates.' }
        },
        {
          tag: 'Failure mode', title: 'Four classic ways the chain breaks',
          body: 'Each preset in the Debug tab removes or swaps a single handoff so you can see the exact visual symptom it creates on both the 3D monitor and the RGB numbers:',
          bullets: [
            'Missing IDT: LogC3 storage numbers enter ACEScg directly as if they were linear light, turning shadows milky and washing out contrast.',
            'Grade after RRT: Lifting shadows after tone mapping adds flat haze (like lens flare) across blacks, and bright highlights clip instead of rolling off.',
            'Log straight to Display: Sending un-decoded LogC3 to an sRGB monitor yields a pale, gray, low-contrast image because no view transform ever ran.',
            'Missing ODT: Raw linear RRT values reach the screen without sRGB curve encoding or Rec.709 primary mapping, plunging midtones dark and shifting hues.'
          ],
          check: { q: 'Why does skipping the IDT make the picture look washed out and milky?', a: 'Because LogC3 lifts black to ~0.093 and mid-gray to ~0.391 for storage; feeding those lifted numbers straight into RRT treats shadows as glowing light.' }
        },
        {
          tag: 'On set', title: 'How to read the Live Color Inspector',
          body: 'Below the 3D scene, the inspector shows the exact state entering and leaving whichever stage you select: domain, transfer curve, gamut, RGB numbers, and any contract warnings. Compare the left preview ("At station") with the right preview ("Monitor output").\n\nRemember: a warning flag means a conversion contract was broken—even if a single test patch happens to look normal on your monitor.',
          bullets: [
            'Handoff valid: the incoming domain, curve, and primaries match what this stage expects.',
            'Clipped: a channel exceeded the container range (such as > 1.0 in a 10-bit integer file or 0–255 screen) and lost detail forever.',
            'The numeric readout tells the truth even when an 8-bit preview hides out-of-gamut colors.'
          ],
          check: { q: 'If the preview thumbnail looks okay at a quick glance, why do warnings still matter?', a: 'Different scenes (like bright HDR windows or neon lights) will clip or shift color wherever a curve or gamut mismatch exists.' }
        },
        {
          tag: 'On set', title: 'Before ACES: Why IDT, RRT, and ODT exist (and pre-ACES names)',
          body: 'The exact acronyms IDT, RRT, and ODT were created by the Academy (AMPAS) specifically for ACES. However, linear compositing workflows used the same physical pipeline long before ACES—just under looser names and with narrow Rec.709 primaries instead of managed wide-gamut matrices.\n\nACES took that classic VFX flow, standardized camera matrices so ARRI/Sony/RED/CGI agree physically, and formally separated the tone map (RRT) from monitor calibration (ODT).',
          bullets: [
            'Input decode — ACES: IDT | Legacy Nuke / pre-ACES: Log2Lin, Linearize, or Read 1D LUT (often assumed Rec.709 primaries).',
            'Working math — ACES: ACEScg (AP1) | Legacy Nuke: Linear Rec.709 ("scene-linear").',
            'Grade space — ACES: ACEScct | Legacy Nuke: Cineon Log (Lin2Log → Grade → Log2Lin).',
            'Output look & display — ACES: RRT + ODT | Legacy Nuke / Blender: a single baked Film Emulation / Show LUT (e.g., Kodak 2383 .cube) or plain sRGB Viewer gamma.'
          ],
          check: { q: 'What crucial guardrails did ACES add on top of classic pre-ACES linear compositing?', a: 'Standardized camera-to-ACES primary matrices (so wide camera gamuts don’t shift or clip in Rec.709) and modular RRT + ODT output targets across SDR, cinema, and HDR.' }
        }
      ]
    },

    transfer: {
      title: 'Transfer Functions',
      kicker: 'Layer 3 · Encoding',
      lede: 'All cameras and 3D renderers compute in flat Linear Light (Gamma 1.0), where doubling photons doubles numbers. Before saving into an 8/10-bit file or sending pixels to a monitor, every workflow runs a "transfer function" (also called a transfer curve, log curve, or gamma curve) to bend brightness numbers so dark details stay smooth and highlights fit.',
      oneSentence: 'Think of transfer functions as three real-world translators around your Linear (1.0) math core: (1) Gamma 2.2 / sRGB / 2.4 for web files and monitors, (2) Log curves like LogC3 for camera capture & grading, and (3) PQ / HLG for HDR TVs.',
      tryThis: [
        'Start with the 3-family map above, then look at <strong>sRGB</strong> vs <strong>LogC3</strong> in the curve chart at <strong>0.00 stops (0.18)</strong>: sRGB lifts mid-gray up to 0.461 for standard screens, while LogC3 leaves extra headroom above 1.0 for highlights.',
        'Keep <strong>Log x-axis (stops)</strong> checked and see where <strong>sRGB</strong> clips at <code>1.0</code>—that is why cameras record in <strong>Log</strong> instead of sRGB or Gamma 2.2.',
        'Open the <strong>HDR · PQ / HLG</strong> tab and compare <strong>PQ</strong> at 100 nits vs. 1,000 nits for final HDR TV delivery.',
        'In the <strong>Gamma Number (2.0, 2.2, 2.4)</strong> card below, click the three <strong>Practical cases</strong> buttons to see how Gamma 2.2/2.4 is actually used when loading textures, calibrating monitors, and avoiding "double gamma" mistakes.'
      ],
      quiz: [
        {
          q: 'Which HDR curve maps fixed physical brightness in nits rather than relative camera light?',
          a: 'PQ (Perceptual Quantizer, SMPTE ST 2084). Its input is absolute brightness scaled from 0 to 10,000 nits (0.01 = 100 nits). HLG is relative to scene light.'
        },
        {
          q: 'What does the 1/12 mark on the HLG curve represent?',
          a: 'The exact seam where HLG switches from a gentle square-root curve (compatible with regular SDR screens) to a logarithmic curve for bright HDR highlights.'
        },
        {
          q: 'Why does LogC3 switch to a straight linear segment near pure black?',
          a: 'A pure logarithm drops toward minus infinity at zero and explodes in steepness. A straight linear "toe" keeps deep shadows and sensor noise smooth and reversible.'
        }
      ],
      deep: [
        {
          tag: 'Math', title: 'Why log curves exist',
          body: 'A real-world camera captures 14 or more stops of light from shadow noise up to bright highlights (each "stop" doubles the light—14 stops is 16,384× range). A 10-bit file only has 1,024 integer steps (0–1023). If you space those 1,024 steps linearly, half of all codes get spent on just the single brightest stop, leaving shadows starved with only a handful of choppy steps.\n\nA log curve assigns roughly the same number of steps to every stop of light, giving shadows smooth gradients while still fitting bright highlights inside 0.0–1.0.',
          figure: { id: 'logQuant', caption: 'How many stops one digital code step spans: linear files waste half their steps on -1..0 stops, starve shadows, and clip above 1.0, while 10-bit LogC3 stays steady.' },
          check: { q: 'What problem does a log curve solve for camera files?', a: 'It redistributes a limited number of integer steps evenly per stop of light so shadows do not break into visible bands (banding).' }
        },
        {
          tag: 'Math', title: 'Same purpose, different formulas',
          body: 'LogC3, LogC4, S-Log3, and ACEScct all compress brightness logarithmically, but every brand uses different slope, offset, and shadow break-point constants. LogC3 breaks to linear around 0.0106; LogC4 reaches much higher highlights and even permits negative numbers; ACEScct is tuned specifically so colorist wheels feel balanced.\n\nBecause each curve has a unique shape, decoding footage with the wrong brand’s curve shifts black levels and midtone contrast.',
          check: { q: 'Why can you not decode LogC4 footage using a LogC3 IDT?', a: 'They encode 18% middle gray and shadows to completely different code values (0.278 vs 0.391), so applying the wrong inverse bends contrast incorrectly.' }
        },
        {
          tag: 'Math', title: 'Bit depth is step precision, not dynamic range',
          body: 'People often confuse bit depth (8-bit vs. 10-bit) with dynamic range (how bright/dark a sensor sees). Dynamic range comes from the camera sensor’s full well vs. noise floor. Bit depth only controls how many slices divide that range: 8-bit gives 256 steps per channel, while 10-bit gives 1,024.\n\nMore bits prevent visible stair-stepping ("banding") during color grading, without changing how many stops the sensor captured.',
          check: { q: 'Does switching from 8-bit to 10-bit automatically add 2 stops of highlight range?', a: 'No. It gives 4× finer steps (1,024 vs 256) to hold gradients smoothly without banding; the sensor and log curve determine highlight headroom.' }
        },
        {
          tag: 'Practice', title: 'Cheat sheet: when do you apply Log, Gamma 2.2 / 2.4, or Raw (1.0)?',
          body: 'In Nuke, Houdini, Blender, Unreal, or Resolve, all lighting and compositing math runs in Linear (Gamma 1.0). You only apply transfer functions at the boundaries—when reading a file in, calibrating a monitor, or exporting a final movie:',
          bullets: [
            'Color textures (.jpg/.png albedo, web UI): stored in sRGB (~Gamma 1/2.2). Set Input to sRGB so software decodes (^ 2.2) back to Linear 1.0 before shading.',
            'Data textures (normal maps, roughness, depth, alpha mattes): NOT colors! Keep at Raw / Linear (Gamma 1.0) or decoding will warp 3D surfaces and matte edges.',
            'Cinema camera footage (.mxf/.r3d): stored in Log (LogC3, LogC4, S-Log3). Set Read tag to that exact Log curve so the IDT unwinds it to Linear 1.0.',
            'Monitors & Exports: Web/office screens expect sRGB / Gamma 2.2; dim dark-room broadcast TVs expect Rec.709 Gamma 2.4 (BT.1886); HDR TVs expect PQ or HLG.'
          ],
          check: { q: 'If you bring a PNG color texture and a PNG roughness map into a 3D renderer, which gets decoded from sRGB (~Gamma 2.2) and which stays Linear/Raw (1.0)?', a: 'The color texture is decoded from sRGB/Gamma 2.2 into Linear 1.0 so colors shade accurately; the roughness/normal/alpha data map stays Raw/Linear (1.0) untouched.' }
        }
      ]
    },

    light: {
      title: 'Light & Color',
      kicker: 'Layer 1 · Physics',
      lede: 'In physics, light is a spectrum spanning wavelengths from violet to red. Inside your eye, three kinds of cone cells collapse that entire spectrum down to just three numbers—which is how completely different light mixes can look identical.',
      oneSentence: 'Two completely different light spectrums (SPDs) can trigger the exact same response in your three cones (matching XYZ)—a phenomenon called metamerism.',
      tryThis: [
        'Start on the <strong>Daylight</strong> preset. Drag the rightmost red handle upward and watch how raising long wavelengths warms the color swatch.',
        'Click <strong>Solve metamer</strong>. Notice how the new dashed spectrum has a completely different spiky shape from your smooth solid curve, yet both swatches match.',
        'Drag a handle near the far left (380 nm) or far right (750 nm) edge where human eyes barely respond, and click <strong>Solve metamer</strong> again.'
      ],
      quiz: [
        {
          q: 'How is physical radiance different from human luminance?',
          a: 'Radiance is raw physical light power traveling in a direction (including wavelengths your eyes barely see). Luminance weights that radiance by human eye sensitivity, measured in cd/m² (nits).'
        },
        {
          q: 'Why can two very different Spectral Power Distributions (SPDs) look like the exact same color?',
          a: 'Human eyes only have three color-cone types (S, M, L), not 80 wavelength sensors. If two different spectrums produce the same three cone totals, your brain perceives them as identical.'
        },
        {
          q: 'If you only know an RGB or XYZ color triple, can you mathematically rebuild its original light spectrum?',
          a: 'No. Compressing dozens of wavelengths down to three numbers loses information—infinite spectrums can produce that same XYZ triple (metamerism).'
        }
      ],
      deep: [
        {
          tag: 'Math', title: 'Radiance, luminance, and illuminance',
          body: 'Color science uses three distinct brightness words that measure different things: Radiance is raw physical light energy per area in a direction (what 3D path-tracers compute). Luminance weights radiance by how strongly human vision responds at each wavelength (measured in candelas per square meter, cd/m², commonly called "nits"). Illuminance is the total light falling onto a surface (measured in lux by an incident light meter).\n\nDisplays emit luminance toward your eye, whereas 3D renderers simulate radiance bouncing around a scene.',
          check: { q: 'When a monitor spec says "1,000 nits peak", which quantity is it quoting?', a: 'Luminance (cd/m²)—the human-weighted brightness emitted from the screen surface toward the viewer.' }
        },
        {
          tag: 'Math', title: 'Why a color is a summary, not a spectrum',
          body: 'In this lab, each Spectral Power Distribution (SPD) has 81 samples across 380–780 nm (nanometers of wavelength). Human eyes pass that spectrum through three overlapping sensitivity curves—standardized mathematically as CIE XYZ—turning 81 numbers into 3.\n\nBecause 81 → 3 is a many-to-one collapse, two lights (like daylight vs. a three-spike RGB LED monitor) can match perfectly to your eye ("metamers") yet look totally different to a camera sensor whose color filters differ from human cones.',
          check: { q: 'Why can a white LED wall match a tungsten lamp to your eye on set, yet photograph with a green or magenta cast?', a: 'They are metamers for human cones, not for the camera’s Bayer filters—so the camera integrates their different spiky spectrums differently.' }
        },
        {
          tag: 'On set', title: 'What 18% middle gray actually means',
          body: 'Human eyes judge brightness logarithmically: a surface that reflects only 18% of incoming light looks halfway between pure black and pure white to us. In scene-linear math, white diffuse reflector is 1.0 and 18% gray sits at 0.18 (about 2.5 stops below 1.0).\n\nWhen that linear 0.18 is encoded for an sRGB screen, the sRGB curve lifts it to ~0.46 (code 118 out of 255)—right near the middle of the screen’s slider.',
          bullets: [
            'Spot meter: measures light bouncing off a card or face (luminance).',
            'Incident meter: white dome pointed at the key light measures arriving light (illuminance).',
            'A gray card always reflects 18% of whatever light hits it—its scene-linear number depends on exposure.'
          ],
          check: { q: 'Why does scene-linear 0.18 turn into ~0.46 (about half of 255) on an sRGB monitor?', a: 'Because the sRGB transfer function compensates for human perception and display response, encoding linear 0.18 to ~0.461 so it appears mid-gray when the screen decodes it.' }
        }
      ]
    },

    vision: {
      title: 'Human Vision & CIE',
      kicker: 'Layer 2 · Perception',
      lede: 'The CIE 1931 chromaticity diagram is a 2D map of every pure hue and saturation humans can perceive—ignoring brightness so you can compare color reach across cameras and monitors.',
      oneSentence: 'Chromaticity coordinates (x, y) tell you what hue and saturation a color has on the horseshoe map; a separate number (Y) tells you how bright it is.',
      tryThis: [
        'Click the <strong>520 nm</strong> preset along the curved green edge (the "spectral locus" of pure single-wavelength light), then click <strong>D65 white</strong>. Notice how moving toward the center lowers saturation without changing brightness.',
        'Click <strong>AP1 red</strong> (outside the sRGB triangle) and toggle between <strong>Desaturate</strong> and <strong>Clamp</strong>. Notice how Clamp bends the hue toward orange/yellow, while Desaturate keeps the true red hue.',
        'Watch the <strong>linear R / G / B</strong> readout when picking saturated greens near 520 nm—negative numbers show why a standard monitor cannot mix that pure wavelength.'
      ],
      quiz: [
        {
          q: 'Why does the CIE diagram have a curved horseshoe boundary with a flat bottom edge?',
          a: 'The curved edge traces pure single wavelengths of visible light from 380 nm (violet) to 700+ nm (red)—called the spectral locus. The flat bottom edge ("line of purples") connects red and violet mixtures, which do not exist as single wavelengths.'
        },
        {
          q: 'In CIE xyY, what information does Y carry that x and y leave out?',
          a: 'Luminance (brightness). Two colors with the same x and y have the exact same hue and saturation, just at different brightness levels (Y).'
        },
        {
          q: 'Why can an sRGB monitor never display every color inside the human horseshoe?',
          a: 'Any three physical RGB lights can only mix colors inside the triangle drawn between them. Colors outside that triangle would require subtracting light (negative RGB), which screens cannot emit.'
        }
      ],
      deep: [
        {
          tag: 'Math', title: 'How CIE 1931 XYZ became our universal ruler',
          body: 'In 1931, the CIE (International Commission on Illumination) tested human volunteers matching colored lights across a narrow 2° central view. From those matches they defined three standard "color matching functions" (X, Y, Z) so any lab or app anywhere could convert a spectrum into three shared numbers.\n\nLater 10° tests showed peripheral vision sees slightly differently, proving XYZ is a brilliant shared standard—not an exact measurement of every individual eyeball.',
          check: { q: 'What is CIE XYZ used for in modern VFX pipelines?', a: 'It acts as the neutral, device-independent hub ("profile connection space") for converting colors accurately between cameras, ACES, and monitors.' }
        },
        {
          tag: 'Math', title: 'Chromaticity (xy) separates color from brightness (Y)',
          body: 'To draw a flat 2D map, CIE divides X and Y by the total (X + Y + Z), creating normalized coordinates x and y. Brightness cancels out! That lets us inspect hue (direction from white) and saturation (distance from white) cleanly on paper.\n\nWhenever you need brightness back, you pair (x, y) with Y—giving xyY.',
          check: { q: 'If two pixels have identical (x, y) but one has Y = 0.2 and the other has Y = 2.0, how do they differ?', a: 'They are the exact same hue and saturation, just 10× different in brightness.' }
        },
        {
          tag: 'Failure mode', title: 'Pure purple/magenta has no single wavelength',
          body: 'Follow the curved spectral locus from 380 nm violet up over 520 nm green down to 700 nm red: the two ends do not meet! The straight dashed line closing the bottom is the "line of purples"—colors your brain creates only when both short (blue) and long (red) cones fire together without green.\n\nThere is no single laser wavelength for magenta; it always takes at least two wavelengths mixed together.',
          check: { q: 'Can you isolate pure magenta using a single prism wavelength?', a: 'No. Magenta only exists along the line of purples by combining red and violet/blue wavelengths.' }
        }
      ]
    },

    spaces: {
      title: 'Spaces & Gamuts',
      kicker: 'Layer 4 · Geometry',
      lede: 'People often say "color space" and "gamut" as if they mean the same thing—which causes real pipeline bugs. A gamut is strictly the 2D triangle of reachable hues and saturation (three primary R, G, B lights + white point). A full color space pairs that gamut with a transfer curve (linear, log, or gamma).',
      oneSentence: 'An "out-of-gamut" color is still a real color—it just sits outside that space’s triangle, producing negative RGB coordinates.',
      tryThis: [
        'Click <strong>AP1 red</strong> in the presets. Look at the <strong>Rec.709</strong> row in the table: why do Green and Blue turn negative while AP1 stays cleanly positive?',
        'Click <strong>520 nm</strong> (pure green laser light). Compare all four spaces—notice that only <strong>AP0</strong> fully covers the entire visible horseshoe.',
        'Toggle the <strong>AP0</strong> triangle chip on and off. Notice how its corners sit outside the visible horseshoe—they are "imaginary" math primaries used strictly to hold every real color inside positive numbers.'
      ],
      quiz: [
        {
          q: 'What exact ingredients define a linear RGB color gamut?',
          a: 'Three primary colors (R, G, B chromaticities) plus a white point (such as D65 daylight or D60 ACES white) defining what balanced [1, 1, 1] looks like.'
        },
        {
          q: 'What does a negative number like R = -0.15 in Rec.709 tell you?',
          a: 'That color sits outside Rec.709’s triangle. To match it, you would have to subtract red light—impossible on a Rec.709 screen without gamut mapping.'
        },
        {
          q: 'Why does ACEScg use AP1 primaries instead of the even wider AP0 primaries?',
          a: 'AP1 is wide enough to hold bright LEDs and camera colors cleanly, while staying close enough to real primaries that blurs, grading, and multiplications behave naturally without extreme imaginary-color artifacts.'
        }
      ],
      deep: [
        {
          tag: 'Math', title: 'Gamut vs. Color Space (why ACEScg and ACEScct share AP1)',
          body: 'In casual conversation people swap "gamut" and "color space", but technically they are not the same. Eight numbers—(x, y) for Red, Green, Blue, and a white point (such as D65 daylight or D60 ACES white)—define a GAMUT triangle and build the 3×3 matrix converting RGB to CIE XYZ and back.\n\nA full COLOR SPACE requires both that Gamut (primaries + white point) AND a Transfer Curve (linear, log, or gamma). For example, ACEScg, ACEScct, and ACEScc are three different color spaces—yet all three share the exact same AP1 gamut! Likewise, sRGB and Linear Rec.709 share Rec.709’s gamut triangle.',
          figure: { id: 'triangles', caption: 'Four gamut triangles on the CIE horseshoe: Rec.709 (sRGB), DCI-P3, ACES AP1, and Rec.2020. Notice each triangle needs a transfer curve to become a complete color space.' },
          check: { q: 'Can two completely different color spaces share the exact same gamut triangle?', a: 'Yes! For example, ACEScg (linear) and ACEScct (log) share the exact same AP1 gamut, and sRGB (curved) and Linear Rec.709 share the Rec.709 gamut.' }
        },
        {
          tag: 'Math', title: 'AP0 (plate exchange & archive) vs. AP1 (working math)',
          body: 'In real feature film and VFX shows, almost every EXR folder coming from and going back to the DI color house is ACES2065-1 (AP0)—that is the official SMPTE interchange and archival standard. AP0 stretches outside the visible horseshoe so it can store any cinema camera color (ARRI, RED, Sony) on disk with zero negative numbers or gamut clipping.\n\nInside 3D lighting and compositing, however, apps usually read AP0 plates in as ACES2065-1, automatically work in ACEScg (AP1), and write back out as ACES2065-1 (AP0). Why? AP0’s green (0.0, 1.0) and blue (0.0001, −0.077) are extreme imaginary corners far outside real colors, making 3D shaders, RGB lights, saturation, and grading wheels act unnaturally—whereas AP1 hugs real primaries closely so color math behaves cleanly. (Some pure 2D VFX shows still stay in ACES2065-1 end-to-end to avoid extra conversions when client specs require it.)',
          check: { q: 'Why are studio VFX EXR plates often delivered in ACES2065-1 (AP0), while 3D rendering and comp work inside ACEScg (AP1)?', a: 'ACES2065-1 (AP0) is the universal, zero-clipping exchange and archive file format between DI and VFX; ACEScg (AP1) is used internally for 3D rendering, shaders, compositing, and grading before writing back out to ACES2065-1.' }
        },
        {
          tag: 'Failure mode', title: 'Gamut mapping: clipping vs. hue-preserving desaturation',
          body: 'When a wide-gamut AP1 color must fit on an sRGB monitor, negative RGB values have to go. Hard clamping negative numbers to zero is fast, but bends hues sharply (turning deep blues purple or reds orange). Moving the color along a line toward D65 white ("gamut mapping") sacrifices a touch of saturation while keeping the original hue intact.',
          bullets: [
            'Hard clip: keeps full edge brightness/saturation, but shifts hue unpredictably.',
            'Desaturate toward white: preserves true hue at the cost of softer saturation.',
            'Gamut compression: gently squeezes colors near the triangle edge before they ever hit a wall.'
          ],
          check: { q: 'When vivid AP1 red is converted to Rec.709, which channels become negative?', a: 'Green and Blue become negative because Rec.709’s red primary is less saturated than AP1’s red.' }
        }
      ]
    },

    'two-axes': {
      title: 'The Two Axes',
      kicker: 'ACEScg · Container & IDT',
      lede: 'People often confuse "scene-linear" with "wide-gamut". Every image file—and every OCIO/Nuke Input Transform (IDT)—handles two independent axes: the transfer curve (how brightness is encoded) and the gamut (which primary triangle it uses).',
      oneSentence: 'A color container combines Transfer Curve (Linear, sRGB, PQ, or Log) × Gamut Primaries (Rec.709, P3, AP1, AWG3); an OCIO/Nuke Read IDT simply undoes those two axes into your working space.',
      tryThis: [
        'Keep <strong>Raw buffer</strong> active and toggle between <strong>In-gamut chart</strong> and <strong>Saturated emitter</strong>. Notice how the raw buffer looks completely different in all four boxes even though it holds the same scene.',
        'Switch to <strong>Apply display transform</strong> and click each of the 4 boxes to read its <strong>IDT 1 (Curve) → IDT 2 (Gamut)</strong> chain below: notice the top <strong>Linear</strong> containers do <em>not</em> start from Log!',
        'Now select <strong>Saturated emitter</strong> with <strong>Apply display transform</strong>. Look at why the two <strong>Rec.709</strong> boxes lost the emitter’s pure color while the <strong>AP1</strong> boxes preserved it.'
      ],
      quiz: [
        {
          q: 'Why do all four chart containers converge to the exact same image once decoded properly?',
          a: 'Every color in the chart fits comfortably inside Rec.709 and 0–1, so neither the transfer curve nor the narrower triangle clipped any data during encoding.'
        },
        {
          q: 'Why does decoding a Rec.709-encoded AP1 red emitter still fail to restore its true color?',
          a: 'Converting AP1 red into Rec.709 created negative green/blue values that the container clipped to zero. Once clipped, decoding cannot invent the lost data back.'
        },
        {
          q: 'If you switch a render from Linear AP1 (ACEScg) to LogC4 AP1, which axis changed?',
          a: 'Only the transfer function axis changed (Linear → LogC4). The color gamut (AP1) stayed identical.'
        }
      ],
      deep: [
        {
          tag: 'Math', title: 'How this 2×2 grid maps straight to an OCIO / Nuke IDT',
          body: 'Once you separate "transfer curve" (Axis 1) from "gamut primaries" (Axis 2), you immediately understand what a Nuke/OCIO Read tag (IDT) actually does: it simply reverses both axes of whatever file is on disk.\n\nNotice also that NOT every IDT starts from camera Log! A CGI OpenEXR render (Linear × AP1 or Linear × Rec.709) has no log curve at all—its IDT only swaps primaries (or does nothing if already ACEScg). An 8-bit PNG texture (sRGB × Rec.709) undoes an sRGB gamma curve rather than Log, and a Utility AOV (Raw) skips both axes completely.',
          figure: { id: 'axes', caption: 'Domain (scene vs. display) and encoding (linear vs. curved) form two independent dimensions.' },
          check: { q: 'If you bring a Linear Rec.709 OpenEXR render into ACEScg Nuke, what does its Read IDT actually compute?', a: 'Axis 1 does nothing (the EXR is already linear!); Axis 2 multiplies by the 3×3 chromatic-adaptation matrix from Rec.709 (D65) into ACEScg (AP1, D60).' }
        },
        {
          tag: 'Failure mode', title: 'Four distinct ways a container goes wrong',
          body: 'Every cell in this lab lets you preview what breaks when a container is misread or too small:',
          bullets: [
            'Linear values viewed raw without sRGB encoding: midtones look way too dark and bright highlights clip hard.',
            'Log values viewed raw without decoding: blacks lift gray and contrast looks flat and milky.',
            'Narrow gamut (Rec.709) storing wide-gamut LEDs: vivid colors clip at the triangle boundary and shift hue.',
            'Display-referred footage treated as scene-linear: highlights are already baked flat and will not blur or light naturally.'
          ],
          check: { q: 'Why do wide-gamut emitters survive in LogC4 × AP1 even though LogC4 compresses brightness?', a: 'Because LogC4 only squeezes the brightness ruler—the AP1 primary triangle still encompasses the saturated red emitter without negative numbers.' }
        },
        {
          tag: 'On set', title: 'Diagnosing an untagged image file',
          body: 'When someone sends you a plate with missing metadata, look at three clues to guess what container it actually holds: the shadow floor, how highlights clip, and whether intense colors clip.',
          bullets: [
            'Lifted gray shadows + soft washed-out contrast: almost certainly a camera Log curve.',
            'Deep dark shadows + harsh clipped highlights + dark midtones: probably raw scene-linear viewed without a view transform.',
            'Neon lights turning blocky pink/orange: a narrow gamut (Rec.709) clipped out-of-gamut primaries.'
          ],
          check: { q: 'What is the fastest visual clue that an untagged plate is still in Log encoding?', a: 'Elevated, milky black levels (around 0.07–0.10 instead of 0.0) and compressed highlight contrast.' }
        }
      ]
    },

    ocio: {
      title: 'Color Management',
      kicker: 'Layer 5 · OCIO',
      lede: 'OpenColorIO (OCIO) is the rulebook that keeps Houdini, Nuke, Maya, and DaVinci Resolve speaking the exact same color language. One config file lists every known space and how to convert between them.',
      oneSentence: 'Color management turns hidden assumptions into explicit handoffs: a Read tag declares what the file is, the working space hosts all math, and the View transforms it for your screen.',
      tryThis: [
        'Pick any <strong>Active file on disk</strong> (such as <strong>ARRI MXF</strong>, <strong>OpenEXR</strong>, <strong>MP4 HDR10</strong>, or <strong>PNG P3</strong>)—both the OCIO Read Node above and the File Metadata Header inspector below stay locked to that same file.',
        'Toggle <strong>Simulate missing / wrong tag</strong> in the File Headers panel and watch OCIO’s Read node fall back to the wrong guess—then manually pick the honest <strong>Input tag (IDT)</strong> in OCIO above to rescue the shot.',
        'Scroll to <strong>Apply in Nuke (Shot Recipes)</strong>, flip between <strong>OCIO v1: aces_1.2</strong> and <strong>OCIO v2: aces_1.3</strong>, and click <strong>PNG Logo</strong> or <strong>Data Pass (Z / Normal)</strong> to load exact Nuke Read/Viewer/Write recipes straight into the live OCIO canvas.'
      ],
      quiz: [
        {
          q: 'What three things does an .ocio config file provide to every artist app?',
          a: 'A list of valid color spaces (with exact math transforms between them), pipeline roles (like which space is scene_linear), and Display/View transforms for monitors.'
        },
        {
          q: 'Why does changing the working space from AP1 to AP0 not change the final image?',
          a: 'Because a proper pipeline converts into the working space at input and back out at the view transform—both spaces describe the exact same scene light using different primary coordinates.'
        },
        {
          q: 'What goes wrong when you pick the wrong Read color space tag on footage?',
          a: 'The Read node applies the wrong inverse log curve and wrong primary matrix, injecting warped contrast and hue errors into every downstream node.'
        },
        {
          q: 'In OCIO, what is the difference between a Display and a View?',
          a: 'Display names the physical monitor standard (such as sRGB or Rec.2020), while View names the tone-mapping look applied for that display (such as ACES 1.0 SDR-video vs. Raw).'
        }
      ],
      deep: [
        {
          tag: 'Math', title: 'Inside an OCIO config file',
          body: 'An .ocio config acts like a phonebook for color transforms. Instead of artists typing 3×3 matrices by hand, software asks OCIO by role name—such as "scene_linear" for rendering, "color_picking" for UI sliders, and "data" for non-color masks/normals.\n\nThe Read node promises which space a file starts in; the viewer picks a Display and View; OCIO automatically chains the math in between.',
          figure: { id: 'ocio', caption: 'Explicit OCIO flow: File → Input Read Tag (IDT) → Working Space → View (RRT + ODT) → Display.' },
          check: { q: 'Why do modern pipelines ask OCIO for the "scene_linear" role instead of hardcoding a space name?', a: 'So tools always land in a physically linear working space regardless of whether the studio uses ACEScg, Linear Rec.709, or another config.' }
        },
        {
          tag: 'Math', title: 'IDT, LMT, RRT, and ODT in OCIO (and why not every IDT starts from Log)',
          body: 'Every Read IDT reverses the Two Axes from Module 05—(1) transfer curve → linear, (2) gamut + white point → ACES—before handing pixels into your pipeline: optional LMT (creative look in scene space), then Display/View (RRT tone map + ODT screen encoding).\n\nNot every input file was shot on a camera Log curve: CGI EXRs (ACEScg, Linear Rec.709) skip step 1 entirely because they are already linear; 8-bit sRGB graphics (Utility - sRGB - Texture) undo sRGB gamma (~2.2); client graphics (Output - sRGB) undo sRGB + an inverse RRT tone curve; HDR10 videos undo PQ + Rec.2020; and data passes (Utility - Raw) bypass both steps.',
          check: { q: 'Which two kinds of files do NOT unwind a camera Log curve in their Read IDT?', a: 'Linear EXRs (already linear—Axis 1 is identity), display-encoded sRGB/PQ graphics (undo sRGB gamma or PQ instead of Log), and Raw data passes (bypass both axes).' }
        },
        {
          tag: 'On set', title: 'Why VFX uses a Viewer RRT+ODT while outputting raw EXRs (plus Review Dailies)',
          body: 'Even though compositing always delivers un-tone-mapped scene-linear EXRs (ACES2065-1 / ACEScg) back to étalonage (DI color grading), artists still run a Show LUT (LMT) + RRT + ODT live on their Viewer. Because computer screens clip above 1.0 while scene-linear plates reach 10.0–50.0+, working without the Viewer’s tone curve makes HDR highlights look flat-clipped and prevents judging glows, defocus blooms, alpha edges, and black levels the way they will behave in DI.\n\nReview Dailies (.mov / .mp4) vs. Final EXRs: Directors, supervisors, and clients watch dailies in Frame.io, QuickTime, or Slack—players that do not run live ACES Viewers. So every comp outputs two parallel tracks: clean un-baked linear EXRs strictly for DI/étalonage, and display-baked .mov/.mp4 review dailies (running optional shot CDL + Show LMT + RRT + ODT via Output - sRGB or ACES 1.0 - SDR Video under sRGB - Display) so clients see the exact image you approved on your monitor.',
          bullets: [
            'Comp Viewer (preview only): Visualizes > 1.0 HDR highlights, glows, and black levels under DI’s film shoulder without touching disk pixels.',
            'Comp → DI / Étalonage (.exr): Strictly un-tone-mapped scene-linear EXR (no RRT, ODT, or viewing LUT baked in).',
            'Comp → Review Dailies (.mov / .mp4): Display-baked (CDL/LMT + RRT + ODT) so Frame.io and QuickTime match your Nuke Viewer 1:1.'
          ],
          check: { q: 'Why do compositors use an RRT + ODT Viewer when final DI EXRs stay linear—and when should an ODT actually be baked during comp?', a: 'The Viewer lets artists see > 1.0 scene light, blooms, and edges under DI’s filmic curve without altering pixels on disk; baking CDL/LMT + RRT + ODT is only intentional when rendering .mov/.mp4 review dailies for non-OCIO players like QuickTime or Frame.io.' }
        },
        {
          tag: 'Failure mode', title: 'Pin your OCIO / ACES version',
          body: 'ACES 1.0, 1.2, 1.3, and 2.0 do not render identical images—view curves, gamut handling, and available spaces evolve between releases (for instance, ACEScct was added in ACES 1.1, and ACES CG configs intentionally drop camera-log IDTs).\n\nIf Lookdev uses one config version and Comp uses another, shots shift subtly in contrast and saturation.',
          check: { q: 'How do two departments guarantee identical viewer colors across different apps?', a: 'Load the exact same pinned .ocio config file version across every department and app.' }
        }
      ]
    },

    tonemap: {
      title: 'Tone Mapping (RRT)',
      kicker: 'Layer 6A · RRT',
      lede: 'Real scenes easily reach 10× or 100× brighter than standard monitor white (1.0). The Reference Rendering Transform (RRT) compresses those unbounded HDR highlights down into a balanced filmic picture before any physical display is chosen.',
      oneSentence: 'The RRT is the film stock—it compresses unbounded scene light into a pleasing filmic curve without knowing what monitor you own.',
      tryThis: [
        'Set A to <strong>Clip</strong> and B to <strong>ACES 1.x Hill</strong>, then push <strong>Exposure</strong> upward. Watch how Clip flattens the bright sun into a solid white disc while ACES preserves a smooth glowing gradient.',
        'Compare <strong>ACES 1.x Hill</strong> (A) against <strong>AgX</strong> (B) on the saturated red, green, and blue lights at the bottom. Check the <strong>Hue shift (Δ)</strong> readout on the right to see which keeps colors truer.',
        'Slide the <strong>Split</strong> bar across the frame while watching the background luminance histogram to see which parts of the scene sit above 1.0.'
      ],
      quiz: [
        {
          q: 'How is an RRT tone mapper fundamentally different from a transfer function (like sRGB or LogC3)?',
          a: 'A transfer function is a lossless, reversible encoding ruler. The RRT is a creative/perceptual compression from unlimited HDR scene light into a rendered look—it cannot be reversed cleanly once highlights roll together.'
        },
        {
          q: 'Why does AgX preserve hue on bright neon/LED lights better than classic ACES 1.x?',
          a: 'Classic per-channel curves bend R, G, and B separately—causing bright reds to skew orange/yellow and blues toward cyan/purple. AgX desaturates gracefully toward white via an inset matrix before applying contrast, keeping hues steady.'
        },
        {
          q: 'What does the gray histogram behind the tone curves measure?',
          a: 'How many pixels in the scene fall at each brightness stop. Raising Exposure slides the histogram right into the highlight shoulder where tone mapping compresses it.'
        },
        {
          q: 'Does the RRT depend on which physical monitor you are using?',
          a: 'No! The RRT outputs an idealized device-independent picture; the ODT (Module 08) comes next to adapt that rendered image to sRGB, Rec.709, P3, or HDR PQ.'
        }
      ],
      deep: [
        {
          tag: 'Math', title: 'Toe, 18% Gray & Shoulder',
          body: 'A filmic RRT S-curve splits light into three zones: a gentle "toe" that adds pleasing contrast to deep shadows, a nearly straight middle anchoring 18% gray and skin tones accurately, and a smooth "shoulder" that compresses highlights (+2 to +7+ stops) asymptotically instead of slamming into a flat clip wall.\n\nNotice Stephen Hill’s analytic rational fit models this ACES 1.x S-curve directly in AP1, whereas the final Display ODT hardware conversion comes strictly afterward in Module 08.',
          figure: { id: 'hill', caption: 'The RRT filmic S-curve: shadow contrast at the toe, anchored 18% gray midtones, and smooth highlight shoulder.' },
          action: { id: 'toe-shoulder', label: 'Load +2 stop ACES vs. Clip in lab ↑' },
          check: { q: 'How do scene stops above 1.0 survive inside an RRT instead of turning into flat white cutouts?', a: 'The upper shoulder gently lowers the slope as intensity rises, compressing many scene stops smoothly below display ceiling 1.0.' }
        },
        {
          tag: 'Math', title: 'Highlight Desaturation & ACES 1.x vs. AgX / ACES 2.0',
          body: 'Real bright emitters look nearly white in their core. When a per-channel tone curve (ACES 1.x Hill) squeezes [16.0, 0.4, 0.2] independently, Red hits the shoulder ceiling while Green and Blue keep climbing—bending crimson toward yellow/orange or bright blue toward cyan.\n\nModern renderers like AgX (and ACES 2.0 CAM/inset paths) gently rotate/inset saturated primaries inward before applying contrast and back out afterward, so saturated lasers desaturate naturally straight toward white along clean hue lines.',
          action: { id: 'hue-skew', label: 'Load ACES vs. AgX at +2.5 stops in lab ↑' },
          check: { q: 'Why do ACES 1.x per-channel tone curves skew the hue of bright saturated fires and neon signs?', a: 'Each channel rides the S-curve independently: the brightest channel plateaus near 1.0 first while weaker channels catch up, altering the RGB hue ratio.' }
        },
        {
          tag: 'On set', title: 'View Transform vs. Tone Mapping vs. RRT (and why so many curves exist)',
          body: 'These three terms are nested steps, not identical synonyms: Tone Mapping is the general job (compressing unlimited scene brightness into 0–1 display values); RRT (Reference Rendering Transform) is strictly ACES’s own name for its filmic tone mapper; and an OCIO/Nuke View Transform (such as sRGB (ACES)) bundles BOTH the Tone Mapper (or RRT) plus the hardware ODT into one Viewer menu option.\n\nWhy do dozens of tone-mapping curves exist while transfer functions like LogC3 or sRGB have one strict formula? Because squeezing 20 stops of sunlight into a 100-nit screen has no "correct" physical answer—preserving exact hues (Reinhard) makes highlights milky, adding filmic contrast (Hable, ACES 1.x) bends bright primary hues, preserving product albedos (Khronos PBR Neutral) skips cinema drama, and AgX / ACES 2.0 pick a middle balance.',
          action: { id: 'tradeoff', label: 'Compare Hue-Lock (Reinhard) vs. Filmic (Hable) in lab ↑' },
          check: { q: 'In Nuke’s sRGB (ACES) View Transform, which two modules does it run under the hood?', a: 'First the ACES RRT tone mapper (Module 07), followed by the sRGB Display ODT (Module 08)—not two separate aliases for the same step.' }
        }
      ]
    },

    odt: {
      title: 'Display Output (ODT)',
      kicker: 'Layer 6B · ODT',
      lede: 'Once the RRT compresses unlimited scene light into a balanced filmic picture, it still has no idea what screen you own. The Output Device Transform (ODT) translates that rendered image into the exact gamut, white point, gamma curve, and nit range required by physical hardware.',
      oneSentence: 'The ODT is the hardware adapter—it takes one device-independent RRT image and translates its gamut, white point, gamma, and peak luminance for a specific screen.',
      tryThis: [
        'First switch to <strong>Missing ODT (Raw Linear RRT)</strong> and predict what goes wrong before clicking: why do shadows crush dark and saturated colors shift when raw linear AP1 goes straight to your screen?',
        'Flip between <strong>sRGB Computer Monitor</strong> and <strong>Rec.709 Broadcast TV</strong> while watching deep shadows—then pick <strong>sRGB (D60 Sim.)</strong> to see why unadapted ACES white turns warm and creamy on a D65 monitor.',
        'Pick <strong>HDR10 / PQ (1,000 nit)</strong> and inspect the <strong>Hot Window [16, 12, 8]</strong> readout below: notice raw PQ midtones (~0.51) look high while 1,000-nit peaks sit near ~0.75, making raw PQ look washed out on SDR.'
      ],
      quiz: [
        {
          q: 'If you send raw linear RRT pixels straight to a computer monitor without an ODT, what happens?',
          a: 'Midtones look far too dark (no sRGB EOTF encode) and colors shift weirdly (wide AP1 primaries fed directly to narrow Rec.709 monitor phosphors with no Bradford D60→D65 adaptation).'
        },
        {
          q: 'Why can Nuke offer 25+ Viewer entries (sRGB (ACES), Rec.709 (ACES), P3D65, Rec.2020 ST2084 1000 nits) from one single ACEScg comp?',
          a: 'Because the ACEScg comp and RRT stay device-independent; switching Viewer entries only swaps the final ODT targeting different gamuts, white points, transfer curves, and nit ceilings.'
        },
        {
          q: 'Why must a creative Show LUT (LMT / Nuke IP) sit before the RRT—never inside or after the ODT?',
          a: 'Placing the look upstream in scene-referred space preserves highlight headroom so the RRT + whichever ODT you target (SDR web, Cinema P3, HDR10) renders consistently without clipping.'
        }
      ],
      deep: [
        {
          tag: 'Math', title: 'Why RRT & ODT Are Split (1 Master → N Deliverables & Review Dailies)',
          body: 'Splitting the filmic look (RRT) from monitor calibration (ODT) keeps one scene-referred truth end to end. During compositing, RRT + ODT stay preview-only on your Viewer (and get baked only into review .mov/.mp4 dailies for Frame.io or QuickTime), while DI/étalonage receives un-tone-mapped scene-linear EXRs. Once grading finishes, studios archive one un-baked ACES2065-1 EXR Digital Source Master (DSM) and fan out final deliveries cleanly without re-grading: sRGB (100 nits) for web, Rec.709 (Broadcast) for TV, DCI-P3 for theaters, and Rec.2020 PQ (1,000 nits) for HDR streaming.',
          figure: { id: 'odt', caption: 'One scene-referred master + RRT fans out into four distinct hardware ODT deliverables.' },
          action: { id: 'split-master', label: 'Load PQ HDR10 (1,000 nit) in lab ↑' },
          check: { q: 'When delivering both a 100-nit web SDR cut and a 1,000-nit HDR10 cut, which part of the output pipeline swaps?', a: 'Primarily the ODT (target gamut Rec.709 vs Rec.2020, sRGB vs ST 2084 PQ encoding, and display peak nit scale), while upstream creative grading remains intact.' }
        },
        {
          tag: 'Math', title: 'The 4 Jobs Inside an ODT (and why Foundry bundles RRT + ODT)',
          body: 'Every long entry in Nuke’s Viewer menu simply names four ODT settings packed into one transform: (1) Target gamut matrix (AP1 → Rec.709, P3, or Rec.2020), (2) White-point adaptation (D60 → D65 Bradford vs D60 sim. leaving paper white creamy warm), (3) Surround transfer curve (sRGB ~2.2 web vs BT.709 4.5× toe for Gamma 2.4 broadcast TV vs theater Gamma 2.6 vs PQ), and (4) Peak luminance scaling (48, 100, or 1,000+ nits).\n\nIn OCIO v2 (Nuke 14+/15+ aces_1.3), entries follow a View (Display) bracket rule: the last (... - Display) bracket is the physical monitor ODT (e.g. (sRGB - Display), (Rec.1886 Rec.709 - Display), (P3-D65 - Display), (Rec.2100-PQ - Display)). Everything before it is the tone mapper (ACES 1.0 - SDR Video, or Un-tone-mapped / Raw when bypassing RRT). An extra inner bracket like (D60 sim on D65) or (1000 nits _Rec.2020 lim) is an ODT rendering modifier for white point, nit peak, or gamut limit.\n\nWhy does Foundry bundle RRT + ODT together in Viewer menus? Because in real ACES math, the highlight shoulder itself adapts slightly for target brightness (100-nit SDR vs 1,000-nit HDR). Bundling prevents accidentally pairing an SDR curve with an HDR PQ EOTF—and selecting Un-tone-mapped (Display) or Raw strips the tone map if you ever need manual IP node separation.',
          action: { id: 'd60-sim', label: 'Load sRGB (D60 Sim.) in lab ↑' },
          check: { q: 'Why does Foundry bundle RRT + ODT in View (Display) entries instead of two independent dropdowns, and what do the brackets mean?', a: 'Because true SDR vs. HDR shoulders tailor slightly to peak screen nits, so bundling vetted pairs prevents invalid mismatches. In View (Display), the last (... - Display) bracket and inner modifiers like (D60 sim on D65) name the ODT hardware output, while the prefix before it (ACES 1.0 - SDR Video vs. Un-tone-mapped) controls the tone map (RRT).' }
        },
        {
          tag: 'On set', title: 'Where Show LUTs (LMT / Nuke IP) Live',
          body: 'On set and in Nuke (IP Input Process), a creative show look (LMT / CDL) runs inside the scene-referred working pipeline strictly upstream of the RRT and ODT. Putting a look inside or after an sRGB ODT locks highlights to 100-nit SDR clipping and breaks whenever you switch the Viewer or deliverable to P3 or HDR.',
          action: { id: 'missing-odt', label: 'Test Missing ODT + Clip in lab ↑' },
          check: { q: 'In Nuke, where does the IP (Input Process) node apply relative to the Viewer’s sRGB (ACES) View transform?', a: 'It runs before the View transform (RRT + ODT), keeping creative look adjustments in linear scene-referred space while viewing through any ODT.' }
        }
      ]
    },

    grade: {
      title: 'Grading & Look',
      kicker: 'Layer 7 · Look',
      lede: 'Color grading math (like ASC CDL) is simple arithmetic—multiply, add, power, saturation—but where you place that math inside the pipeline completely transforms how the sliders feel and whether highlights survive.',
      oneSentence: 'Applying CDL controls in log space (ACEScct) before the RRT makes shadow Offset behave smoothly and protects highlights; applying the same numbers after the RRT turns Offset into milky flare and clips whites.',
      tryThis: [
        'Push <strong>Offset</strong> slightly positive and compare the dark frame border in both panels: notice how the right panel (after RRT) washes blacks out like lens flare.',
        'Raise <strong>Slope</strong> or <strong>Power</strong> and check the <strong>clipped highlights</strong> percentage under both images—grading after the RRT clips highlights that ACEScct rolls off cleanly.',
        'Look at the curve plot below: the blue curve stays smooth up to +4 stops, while the orange curve hits the 1.0 ceiling early and flat-lines.'
      ],
      quiz: [
        {
          q: 'Why does ACES temporarily convert from linear ACEScg into log ACEScct for grading?',
          a: 'Colorists expect controls like Lift/Offset to adjust shadows smoothly without washing out the whole frame, and Gain/Slope to feel evenly spaced in stops—which requires a log curve.'
        },
        {
          q: 'Why does adding a small Offset (+0.02) look so different in ACEScct vs. display-linear?',
          a: 'In log ACEScct, +0.02 shifts shadows up smoothly in stops (like a Lift wheel). In linear display space, adding +0.02 dumps flat brightness uniformly across black like optical haze or flare.'
        },
        {
          q: 'What goes wrong when a grade sits after the RRT instead of before it?',
          a: 'The RRT already compressed bright HDR highlights close to 1.0, so multiplying them upward pushes them past 1.0 where the display clips them flat.'
        },
        {
          q: 'How does an LMT (Look Modification Transform) round-trip cleanly in ACES?',
          a: 'Linear ACEScg → ACEScct (log) → apply CDL/look → back to linear ACEScg → then into RRT and ODT.'
        }
      ],
      deep: [
        {
          tag: 'Math', title: 'How ASC CDL math works in strict order',
          body: 'The American Society of Cinematographers Color Decision List (ASC CDL) standardizes four portable color controls across every app: out = (in × Slope + Offset) ^ Power, followed by Saturation around neutral gray. The order is fixed so Offset stays cleanly inside the Power curve.\n\nBecause CDL values are plain text numbers, the exact same CDL file gives two completely different pictures if one department runs it in ACEScct and another runs it in linear or sRGB.',
          figure: { id: 'cdl', caption: 'Visualizing Slope (multiply), Offset (add), and Power (gamma) combined in strict ASC CDL order.' },
          check: { q: 'What are the four parameters of an ASC CDL, in execution order?', a: 'Slope (multiply), Offset (add), Power (exponent), and Saturation.' }
        },
        {
          tag: 'Math', title: 'Why ACEScct has a linear toe at black',
          body: 'Earlier ACEScc used a pure log curve, which drops steeply toward negative infinity near zero and made dark shadow adjustments twitchy on grading panels. ACEScct added a smooth straight linear segment ("toe") below 0.0078125 so zero black maps to a fixed, stable code value (~0.0729), letting Lift controls behave just like classic film colorists expect.',
          check: { q: 'Why was ACEScct created as an upgrade over pure-log ACEScc?', a: 'Adding a small linear toe near black stabilizes shadows so Lift/Offset wheels behave gently and predictably near zero.' }
        },
        {
          tag: 'Failure mode', title: 'The trap of grading after the view transform',
          body: 'Once the RRT compresses a shot into 0–1 display range, you can no longer reach back into bright windows or explosions—they have already been squeezed close together near 1.0. Any post-RRT brightness boost clips highlights hard, and lowering highlights just turns clipped white into muddy gray.\n\nGrading upstream in ACEScct lets the RRT continuously protect highlight roll-off no matter how hard you push exposure or contrast.',
          check: { q: 'If you brighten an already-tone-mapped image and then lower its gain later, why do highlights look gray instead of detailed?', a: 'Once post-RRT values clip at 1.0, highlight texture is gone—pulling 1.0 down just turns a flat white patch into a flat gray patch.' }
        }
      ]
    },

    sensor: {
      title: 'Sensors',
      kicker: 'Layer 8 · Capture',
      lede: 'Before color spaces, logs, or tone maps exist, a camera sensor is simply a silicon grid counting incoming light photons. Noise, clipping, and color mosaic artifacts start right here.',
      oneSentence: 'A standard camera sensor only captures one color (Red, Green, or Blue) at each pixel location; full RGB images are mathematically guessed ("demosaiced") from neighboring pixels.',
      tryThis: [
        'In the <strong>Bayer</strong> lab, switch to <strong>Bayer raw</strong> and raise <strong>Zoom</strong> to <strong>4×</strong>. Notice the checkerboard—no single sensor photosite sees all three colors.',
        'Switch to <strong>Demosaic</strong> and toggle between <strong>Bilinear</strong> and <strong>Nearest</strong> on the spoke star. Watch jagged "zipper" steps and false rainbow shimmer appear on fine sharp edges.',
        'In the <strong>Exposure / ISO</strong> lab, slide <strong>ISO</strong> up to <strong>3200</strong>, then slide <strong>Shutter</strong> down to match exposure brightness. Look at the shadow crop and the green bar: brightness matches, but noise jumped and dynamic range shrank.'
      ],
      quiz: [
        {
          q: 'Why does a Bayer RGGB mosaic put twice as many green filters as red or blue?',
          a: 'Human eyes get most sharpness and brightness detail ("luminance") from green wavelengths. Extra green samples capture crisper edges with less blur.'
        },
        {
          q: 'What does demosaicing (debayering) actually compute?',
          a: 'Since each photosite only recorded one color, demosaicing blends values from neighboring R, G, and B photosites to estimate the two missing colors at every pixel.'
        },
        {
          q: 'Does raising ISO make the camera sensor physically more sensitive to light?',
          a: 'No! Sensor sensitivity (quantum efficiency) is fixed in silicon. ISO simply turns up signal amplification ("gain"), boosting both signal and read noise while lowering how bright a light clips.'
        },
        {
          q: 'What does the green Dynamic Range bar measure?',
          a: 'The span in stops between the noisy shadow floor (where noise buries detail) and the highlight clip ceiling (where sensor wells overflow).'
        }
      ],
      deep: [
        {
          tag: 'Math', title: 'Bayer CFA: 50% green, 25% red, 25% blue',
          body: 'Each microscopic photosite on a silicon sensor can only count total photons—it is color-blind on its own. Placing a repeating 2×2 RGGB Color Filter Array (Bayer CFA) over the grid lets each pixel sample one primary color: two green, one red, and one blue.\n\nBecause every pixel misses two-thirds of its color information, software must reconstruct full RGB through "demosaicing". That means every sharp single-pixel edge in raw camera footage has slightly softer true color resolution than brightness resolution.',
          figure: { id: 'bayer', caption: 'Every 2×2 Bayer cell captures 2 Greens, 1 Red, and 1 Blue—demosaicing invents the two missing channels at each pixel.' },
          check: { q: 'How many color channels does a single raw sensor photosite actually measure?', a: 'Just one (either Red, Green, or Blue). The other two channels are interpolated from neighbors.' }
        },
        {
          tag: 'Failure mode', title: 'Moire, zippering, and false color',
          body: 'When fine patterns—like pinstripe shirts, brick walls, or sharp CG test charts—shrink near the pixel grid size, neighboring R/G/B photosites catch wildly different light levels. Simple demosaicing mistakes those brightness changes for color changes, inventing rainbow fringes ("false color") or sawtooth edges ("zippering").\n\nDenoisers cannot cure demosaic artifacts because they are spatial sampling errors, not random noise.',
          check: { q: 'Why do fine black-and-white stripes sometimes show colored rainbow patterns on a Bayer sensor?', a: 'Because adjacent red, green, and blue photosites fall on different stripes, tricking the demosaic math into reading brightness shifts as color edges.' }
        },
        {
          tag: 'On set', title: 'ISO, full-well capacity, and Dual Native ISO',
          body: 'Each photosite has a physical bucket size ("full-well capacity", e.g., 50,000 electrons) and a tiny electrical baseline jitter ("read noise", e.g., 4 electrons). Base ISO fills that bucket neatly to 1.0. Raising digital/analog ISO multiplies the voltage earlier: midtones look brighter, so you close the lens or speed up the shutter—cutting actual photons hitting the sensor and leaving shadows noisier.\n\nCinema cameras with "Dual Native ISO" physically switch to a second, cleaner high-gain amplifier circuit on-chip, recovering a cleaner noise floor at a second base ISO.',
          check: { q: 'If you keep lens & shutter constant and raise ISO from 100 to 800 (+3 stops), what happens to highlight headroom?', a: 'You lose 3 stops of highlight headroom above middle gray because amplified midtones hit the digital ceiling much sooner.' }
        }
      ]
    },

    compress: {
      title: 'Compression',
      kicker: 'Layer 9 · Delivery',
      lede: 'Uncompressed 16-bit cinema frames are enormous. Every codec shrinks file sizes by deciding which details human eyes notice least—color sharpness, bit precision, smooth gradients, or frame independence.',
      oneSentence: 'Compression trades precision in bits (quantization), color resolution (chroma subsampling), sharp block detail (DCT), or across frames (inter-frame) to fit smaller storage.',
      tryThis: [
        'In <strong>Bit depth</strong>, drag <strong>Bits</strong> down to <strong>5</strong> to see smooth gradients break into stair-step stripes ("banding"). Toggle <strong>Dither</strong> to break those stripes up using fine random grain.',
        'In <strong>Chroma</strong>, zoom to <strong>3×</strong> and switch between <strong>4:4:4</strong> and <strong>4:2:0</strong>. Toggle <strong>Luma only</strong> to confirm black-and-white sharpness stays crystal clear while color edges smear.',
        'In <strong>DCT</strong>, lower <strong>Quality</strong> on the Diagonal edge and watch ripple halos ("ringing") appear when high-frequency squares drop out of the 8×8 grid.'
      ],
      quiz: [
        {
          q: 'What does 10-bit color give you compared to 8-bit?',
          a: '1,024 steps per channel instead of 256 (4× finer precision), keeping smooth skies and color grades free of visible banding.'
        },
        {
          q: 'Why does 4:2:0 video look sharp on normal footage yet ruin green-screen keys?',
          a: 'Human eyes focus sharpness on brightness (luma), so discarding 75% of color resolution (chroma) looks fine to viewers—but green-screen keyers rely on crisp pixel-level color borders.'
        },
        {
          q: 'Which visual details does JPEG / DCT compression throw away first as Quality drops?',
          a: 'High-frequency coefficients (sharp edges and fine texture), keeping broad low-frequency averages intact—which causes halos around sharp lines and blocky gradients.'
        },
        {
          q: 'What is the difference between intra-frame (ProRes) and inter-frame (H.264/H.265) compression?',
          a: 'Intra-frame compresses every frame on its own (fast scrubbing and clean edits); inter-frame compresses differences across multiple frames (tiny files, heavier decoding, tougher on VFX).'
        },
        {
          q: 'Which format belongs in a VFX compositing plate?',
          a: '16-bit EXR or ProRes 4444 XQ—full 4:4:4 color resolution, high bit precision, and scene-linear or log headroom without block artifacts.'
        }
      ],
      deep: [
        {
          tag: 'Math', title: 'Bit depth, banding, and dither',
          body: 'Quantization rounds smooth continuous light into fixed steps: 256 steps at 8-bit, 1,024 at 10-bit, 4,096 at 12-bit. Across dark gradients or subtle blue skies, human eyes easily spot each step as an ugly contour ("banding").\n\nDither adds microscopic random noise right before rounding, scattering the step edges so your eye averages them into a smooth gradient again—great for final screens, though unwanted before pulling a key.',
          check: { q: 'How does dither hide banding without increasing the file’s bit depth?', a: 'By adding sub-step random noise before rounding, breaking rigid contour lines into fine texture your eye blurs back into a smooth tone.' }
        },
        {
          tag: 'Math', title: 'Luma (Y) vs. Chroma (Cb, Cr) subsampling',
          body: 'Video codecs convert RGB into brightness (Y, luma) plus two color-difference channels (Cb blue-yellow and Cr red-cyan). Because human retinas have far sharper brightness resolution than color resolution, codecs keep Y at full 100% pixels while shrinking Cb/Cr:\n\n4:4:4 keeps full color everywhere; 4:2:2 halves horizontal color pixels; 4:2:0 halves color both horizontally and vertically (keeping just 1/4 of color samples).',
          check: { q: 'In 4:2:0 video, does black-and-white detail (luma) lose resolution?', a: 'No. Luma (Y) stays at 100% full resolution; only the Cb and Cr color channels drop to half width and half height (one quarter total samples).' }
        },
        {
          tag: 'Math', title: 'How 8×8 DCT blocks compress images',
          body: 'JPEG, ProRes, and H.264 slice images into 8×8 pixel blocks and run a Discrete Cosine Transform (DCT). Instead of storing 64 individual pixels, DCT describes each block as a blend of 64 wave patterns—from solid average brightness ("DC", top-left) down to rapid checkerboard ripples (high-frequency "AC", bottom-right).\n\nQuantization divides those wave weights and rounds tiny high-frequency waves to zero. Flat walls survive cleanly on just a few weights, while crisp edges ring and smear.',
          figure: { id: 'dct', caption: 'All 64 DCT wave patterns: broad block average at top-left (DC) down to fine pixel detail at bottom-right.' },
          check: { q: 'In an 8×8 DCT grid, what does the single top-left DC coefficient represent?', a: 'The overall average brightness of the entire 8×8 block; all 63 remaining coefficients add contrast and fine spatial detail.' }
        }
      ]
    },

    recap: {
      title: 'Recap',
      kicker: 'Review · Quiz',
      lede: 'Thirty-six visual questions across all twelve layers—from physical photons and camera sensors to OCIO, RRT tone mapping, ODT display adaptation, and delivery codecs. Every answer shows a plain-English explanation.',
      oneSentence: 'If you can name what a color number represents at any stage and why the next step converts it, you can diagnose any pipeline issue.'
    },

    lut: {
      title: 'LUTs (1D, 3D & Shapers)',
      kicker: 'Reference · Tools & Formats',
      lede: 'A Look-Up Table (LUT) is not a specific pipeline stage—it is a portable table format (.cube / .3dl) that can store a 1D curve, a creative 3D Show Look, or a full legacy display transform. Because .cube tables only accept 0.0 to 1.0 inputs, linear HDR VFX scenes need a Log Shaper Sandwich.',
      oneSentence: 'A LUT is just a [0..1] lookup table format: 1D bends brightness per channel, 3D twists hue/saturation cross-channels, and a temporary Log Shaper lets linear Nuke comps use a 3D LUT without clipping >1.0 highlights or leaving scene-linear space.',
      tryThis: [
        'Compare <strong>1D Curve (33×1)</strong> against <strong>3D LMT (17×17×17)</strong> in the right-hand cube graph: notice how 1D stays a single per-channel curve, while 3D warps the color lattice across Red, Green, and Blue (drag the <strong>B slice</strong> slider!).',
        'Select <strong>Hot Window [16, 12, 8]</strong> and toggle <strong>Domain Feed</strong> from <strong>Log Shaper (ACEScct)</strong> to <strong>Raw Linear Direct</strong>: watch the window slam against the red <code>DOMAIN_MAX = 1.0</code> wall and flatten white!',
        'Click <strong>3D Display LUT (2383)</strong> and check <strong>3 · Node OUT</strong>: notice a traditional Kodak 2383-style LUT already bakes RRT + ODT inside, turning pixels display-referred—unlike an ACES LMT which exits back to linear ACEScg.'
      ],
      quiz: [
        {
          q: 'Why can a 3D LUT apply teal-and-orange split toning or shift foliage greens toward emerald, while a 1D LUT cannot?',
          a: 'A 1D LUT processes R, G, and B channels independently along one curve. A 3D LUT indexes all three RGB values together in a 3D lattice, allowing cross-channel hue and saturation bends.'
        },
        {
          q: 'If Nuke composites in scene-linear ACEScg, why doesn’t wrapping an LMT .cube LUT in ACEScct log break linear compositing?',
          a: 'Because the Log Shaper is a tight temporary sandwich inside one node or the Viewer IP (ACEScg → ACEScct → 3D .cube → back to linear ACEScg). Pixels leave the node scene-linear again with HDR highlights intact, and compositing ops stay purely linear.'
        },
        {
          q: 'Why did classic on-set "Show LUTs" (like Kodak 2383 LUTs) feel identical to an ACES RRT + ODT?',
          a: 'Because pre-ACES Show LUTs baked creative look, highlight shoulder compression (RRT-like), and monitor gamma (ODT-like) together into one Log → Rec.709 .cube file.'
        }
      ],
      deep: [
        {
          tag: 'Math', title: '1D LUTs vs. 3D LUTs & Trilinear Interpolation',
          body: 'Open any .cube file in a text editor and you will see plain numbers between DOMAIN_MIN 0.0 and DOMAIN_MAX 1.0. A 1D LUT (e.g., LUT_1D_SIZE 1024) stores one list of outputs mapping brightness per channel—compact and razor-sharp for transfer curves like Log-to-Linear, but blind to interactions between channels.\n\nA 3D LUT (typically LUT_3D_SIZE 33, storing 33×33×33 = 35,937 RGB triplets) defines a full 3D color cube. Because a 3D grid only samples 33 steps along each axis, GPU and OCIO processors smoothly blend between the 8 surrounding lattice corners using trilinear (or tetrahedral) interpolation.',
          action: { id: 'compare-1d-3d', label: 'Explore 3D Lattice Slice in lab ↑' },
          check: { q: 'How many RGB triplets does a standard 33-point 3D .cube LUT store, and how are in-between colors computed?', a: '33 × 33 × 33 = 35,937 triplets; in-between RGB colors are smoothly blended between neighboring grid corners via trilinear or tetrahedral interpolation.' }
        },
        {
          tag: 'Math', title: 'Why a Log-Wrapped LMT Still Preserves Linear Compositing in Nuke',
          body: 'Artists often ask: if Nuke composites in scene-linear ACEScg, why do we wrap a 3D Show Look LUT in log (ACEScct)? Doesn’t that force compositing into log?\n\nNo! Every .cube file has a finite [0.0 .. 1.0] box—so feeding raw scene-linear window light [16, 12, 8] directly clips everything above 1.0 flat against DOMAIN_MAX. Instead, OCIO’s LookTransform / OCIOLookTransform runs a fast round-trip Shaper Sandwich inside one single operation: Linear ACEScg → ACEScct log (where [16] fits neatly at ~0.78) → 3D .cube → right back to Linear ACEScg!\n\nEven better: in VFX compositing you usually keep that Shaper Sandwich on your Viewer (Nuke IP / Viewing Process) or only on outbound .mov Review Dailies, leaving your Blurs, Glows, Merges, and DI .exr output 100% pure scene-linear ACEScg.',
          figure: { id: 'shaper', caption: 'Inside Nuke: the Log Shaper Sandwich enters and exits in unbounded linear ACEScg so Blurs, Merges, and HDR stops stay intact.' },
          action: { id: 'clip-vs-shaper', label: 'Test HDR Clip vs. Shaper in lab ↑' },
          check: { q: 'What happens if you plug a [0..1] 3D Look .cube straight into linear ACEScg in Nuke without a Log Shaper wrapper?', a: 'All scene highlights above 1.0 slam against DOMAIN_MAX = 1.0 and clip irreversibly, while mid-gray 0.18 falls too low in a table calibrated for log (~0.41).' }
        },
        {
          tag: 'On set', title: 'Why Legacy "Show LUTs" (2383) Felt Like RRT + ODT—and Where Modern LMTs Differ',
          body: 'Before ACES standardized IDT / RRT / ODT, colorists handed onset DITs and VFX teams a single monolithic .cube file (often modeling Kodak 2383 film print stock on Rec.709). Because that single file combined color grading, a filmic S-curve shoulder, and Rec.709 monitor gamma into one Log → Display bake, toggling "the LUT" on felt identical to turning on ACES RRT + ODT.\n\nThe trap of a monolithic Show LUT is that it locks you permanently into SDR Rec.709 display space. Modern ACES separates the Look (an LMT wrapped in a Log Shaper before the RRT) from the RRT + hardware ODT, so the exact same creative look automatically adapts to SDR web, P3 cinema, and 1,000-nit HDR10.',
          action: { id: 'show-2383', label: 'Load 3D Display LUT (2383) in lab ↑' },
          check: { q: 'Why should an artist never bake a Kodak 2383-style Display LUT into EXR plates heading to DI grading?', a: 'Because Display Print LUTs already bake tone compression (RRT) and Rec.709 display encoding into [0..1], destroying HDR scene headroom and locking DI out of clean grading.' }
        }
      ]
    }
  };

  CL.lessons = {
    modules: modules,
    groups: groups,
    content: content,
    byId: function (id) {
      for (var i = 0; i < modules.length; i++) if (modules[i].id === id) return modules[i];
      return null;
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
