/* Color Lab — course map and lesson copy.
 * M1 ships Modules 0 and 3; everything else is a labelled placeholder.
 */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};

  var modules = [
    { id: 'pipeline', num: 0, title: 'The Pipeline', kicker: 'Orientation', status: 'ready',
      teaser: 'Follow one packet of light from the set to your monitor.' },
    { id: 'light', num: 1, title: 'Light & Color', kicker: 'Layer 1', status: 'ready',
      teaser: 'Radiance, luminance, SPDs and metamerism — the physics under the pixels.' },
    { id: 'vision', num: 2, title: 'Human Vision & CIE', kicker: 'Layer 2', status: 'ready',
      teaser: 'Why three numbers can stand in for a whole spectrum, and how to read a chromaticity diagram.' },
    { id: 'transfer', num: 3, title: 'Transfer Functions', kicker: 'Layer 3 · Encoding', status: 'ready',
      teaser: 'Seven rulers for the same light: sRGB, Rec.709, LogC3/4, ACEScct, PQ and HLG.' },
    { id: 'spaces', num: 4, title: 'Spaces & Gamuts', kicker: 'Layer 4', status: 'ready',
      teaser: 'Primaries, white points and the triangles that decide what a display can show.' },
    { id: 'two-axes', num: 5, title: 'The Two Axes', kicker: 'ACEScg', status: 'ready',
      teaser: 'Scene-linear and wide-gamut are independent properties. Pick any pair and see the raw buffer.' },
    { id: 'ocio', num: 6, title: 'Color Management', kicker: 'Layer 5 · OCIO', status: 'ready',
      teaser: 'Configs, working spaces and display/view transforms — the plumbing that connects everything.' },
    { id: 'tonemap', num: 7, title: 'Tone Mapping', kicker: 'Layer 6', status: 'ready',
      teaser: 'Clip, Reinhard, Hable, Hill ACES and AgX — same HDR frame, five different highlight stories.' },
    { id: 'grade', num: 8, title: 'Grading & Look', kicker: 'Layer 7', status: 'ready',
      teaser: 'CDL in ACEScct, and what happens when you grade after the RRT instead.' },
    { id: 'sensor', num: 9, title: 'Sensors', kicker: 'Layer 8', status: 'ready',
      teaser: 'Bayer mosaics, demosaicing, ISO and dynamic range — where the image is actually made.' },
    { id: 'compress', num: 10, title: 'Compression', kicker: 'Layer 9', status: 'ready',
      teaser: 'Bit depth, chroma subsampling and DCT: what you throw away and how to recognize it.' },
    { id: 'recap', num: 11, title: 'Recap', kicker: 'Review · Quiz', status: 'ready',
      teaser: 'A visual quiz across all nine layers, with explanations.' }
  ];

  var groups = [
    { label: 'Start', ids: ['pipeline'] },
    { label: 'Foundations', ids: ['light', 'vision', 'transfer', 'spaces'] },
    { label: 'The ACES pipeline', ids: ['two-axes', 'ocio', 'tonemap', 'grade'] },
    { label: 'Capture & delivery', ids: ['sensor', 'compress'] },
    { label: 'Review', ids: ['recap'] }
  ];

  var content = {
    pipeline: {
      title: 'The Pipeline',
      kicker: 'Orientation',
      lede: 'Every color question in VFX is really a question about where you are in this chain. Follow one packet of light from the set to your monitor.',
      oneSentence: 'Color management is the set of handoffs between scene-referred light and display-referred pixels — and every handoff has a color space attached.',
      stages: [
        {
          id: 'scene', name: 'Scene light', short: 'radiance · ∞ stops', side: 'scene',
          values: '0 → 100,000+ cd/m²',
          body: 'Light leaves a practical, bounces off a face, and reaches the lens. The scene has no code values — it has radiance, and the ratio between the brightest highlight and the darkest shadow can be enormous.',
          why: 'Scene-referred data is relative to the light itself, not to a display. This is the world you want to preserve.'
        },
        {
          id: 'sensor', name: 'Sensor', short: 'linear electrons', side: 'scene',
          values: 'linear · Bayer CFA · clipping',
          body: 'The sensor counts photons. Each photosite produces a linear charge, filtered through a red, green or blue filter. The result is a mosaic, not an RGB image yet.',
          why: 'Sensor data is linear in light, but it is camera-specific and carries noise, clipping and demosaic artifacts.'
        },
        {
          id: 'log', name: 'Log encode', short: 'storage curve', side: 'storage',
          values: 'LogC3 / LogC4 / S-Log3',
          body: 'The camera maps linear sensor values through a log curve so a wide dynamic range fits into 10 or 12 bits. This is a storage decision, not a look.',
          why: 'Log is for transport. The moment footage enters your DCC, an IDT decodes it back to scene-linear.'
        },
        {
          id: 'file', name: 'File', short: 'code values + metadata', side: 'storage',
          values: '0–1023 · tagged or untagged',
          body: 'The file contains code values and, if you are lucky, metadata that says which curve and primaries they belong to. Without the tag, the numbers are ambiguous.',
          why: 'A code value of 400 means nothing until you know the encoding. That is why tagging is not optional.'
        },
        {
          id: 'idt', name: 'IDT', short: 'decode to ACES', side: 'scene',
          values: 'LogC3/AWG3 → ACES2065-1',
          body: 'The Input Device Transform undoes the camera’s log curve and primaries, converting the file into the ACES scene-referred reference space.',
          why: 'The IDT is where camera color becomes pipeline color. Get it wrong and every later decision inherits the error.'
        },
        {
          id: 'working', name: 'ACEScg', short: 'AP1 · scene-linear', side: 'scene',
          values: '1.0 ≠ white · unbounded',
          body: 'Compositing happens in ACEScg: AP1 primaries, scene-linear. Doubling a value doubles the light, so merges, blurs and glows behave physically.',
          why: 'This is the only place you should do math. 1.0 is a reference level, not a maximum; highlights can go far above it.'
        },
        {
          id: 'grade', name: 'Comp / grade', short: 'CDL · LMT', side: 'scene',
          values: 'ACEScct for looks',
          body: 'Looks and grades are authored in ACEScct — a log encoding — so the controls feel like a grading suite, then converted back to ACEScg for the pipeline.',
          why: 'Grading in linear makes Offset behave like flare and Power behave strangely. The log round-trip gives predictable controls.'
        },
        {
          id: 'rrt', name: 'RRT', short: 'scene → display', side: 'display',
          values: 'filmic S-curve',
          body: 'The Reference Rendering Transform maps unlimited scene-linear light into a display-referred image with a filmic roll-off. It is the look half of the view transform.',
          why: 'The RRT does not know your monitor. It produces an idealized display-referred image; the ODT adapts that to real hardware.'
        },
        {
          id: 'odt', name: 'ODT', short: 'display gamut + peak', side: 'display',
          values: 'sRGB · P3 · Rec.2020 PQ',
          body: 'The Output Device Transform squeezes the idealized image into a specific display’s gamut and peak luminance — sRGB at 100 nits, P3 in a cinema, Rec.2020 PQ on an HDR TV.',
          why: 'This is where the same grade becomes an SDR master or an HDR master. The ODT is the hardware-specific half.'
        },
        {
          id: 'display', name: 'Display', short: 'sRGB code values', side: 'display',
          values: '0–255 · 100 nits SDR',
          body: 'The display receives display-referred code values and emits light. Your monitor’s sRGB EOTF is the last transfer function in the chain.',
          why: 'The viewer never sees your scene-linear values. They see the output of this final encode.'
        }
      ],
      tryThis: [
        'Click <strong>File</strong>. Why can’t the code values alone tell you what color they represent?',
        'Step to <strong>RRT</strong>. What changes at this boundary — the data, or the way it is interpreted?',
        'Find the two places a transfer function appears. Why are they at the ends?'
      ],
      quiz: [
        {
          q: 'Where does the IDT sit?',
          a: 'Between the camera file and the working space. It decodes the camera’s log curve and primaries into ACES scene-referred data.'
        },
        {
          q: 'Which part of the chain is scene-linear?',
          a: 'The working space (ACEScg) is scene-linear. The scene itself is light; the file and display are encoded.'
        },
        {
          q: 'What does the ODT know that the RRT doesn’t?',
          a: 'The specific display: its gamut, peak luminance and viewing environment.'
        }
      ],
      deeper: 'Color Science & Tone Mapping Reference → Pipeline Flow · Key Relationships'
    },

    transfer: {
      title: 'Transfer Functions',
      kicker: 'Layer 3 · Encoding',
      lede: 'A transfer function is a ruler for light. Change the ruler and the same scene becomes a different set of numbers — without changing the scene.',
      oneSentence: 'Transfer functions exist to fit a huge range of light into a small number of code values; they are storage and transport, not a look.',
      tryThis: [
        'Put the probe at <strong>0 stops</strong> (18% gray). Which curve gives the highest code value? Which gives the lowest?',
        'Switch to the <strong>log x-axis</strong> and find where sRGB reaches 1.0. How many stops above 18% is that? Now try LogC3.',
        'In the <strong>HDR</strong> tab, compare PQ at 100 and 1,000 nits. Why is the code value not proportional to nits?'
      ],
      quiz: [
        {
          q: 'Which curve is absolute (nits) rather than relative?',
          a: 'PQ. Its input is normalized luminance, 0–10,000 nits. HLG is relative scene light.'
        },
        {
          q: 'What does the 1/12 point in HLG mark?',
          a: 'The breakpoint between the square-root segment and the log segment.'
        },
        {
          q: 'Why does LogC3 have a linear segment near black?',
          a: 'A pure log curve has infinite slope at zero. The linear toe gives a finite, well-behaved encoding for shadows and noise.'
        }
      ],
      deeper: 'Color Science & Tone Mapping Reference → Layer 3: Encoding & Transfer Functions · The Three Transfer Function Directions'
    },

    light: {
      title: 'Light & Color',
      kicker: 'Layer 1 · Physics',
      lede: 'A spectrum is a physical fact. A color is a three-number summary made by your cones. Once you separate the two, metamerism stops being a trick.',
      oneSentence: 'Many different spectra produce the same XYZ — a color is a summary, not a fingerprint.',
      tryThis: [
        'Start on the <strong>Daylight</strong> preset. Drag the red peak up and watch the swatch warm up.',
        'Click <strong>Solve metamer</strong>. Compare the dashed spectrum with your solid one. They look different; the swatch does not.',
        'Pull a peak toward the edge of the visible range and solve again. Why does the metamer become harder?'
      ],
      quiz: [
        {
          q: 'What is the difference between radiance and luminance?',
          a: 'Radiance is physical power per area per solid angle; luminance is radiance weighted by human sensitivity. Radiance is the scene; luminance is what the eye sees.'
        },
        {
          q: 'Why can two different SPDs look identical?',
          a: 'The eye integrates each SPD through three cone response curves. If the three integrals match, the color matches, even if the spectra differ.'
        },
        {
          q: 'Can you recover the spectrum from an XYZ color?',
          a: 'No. XYZ is three numbers; the spectrum has 81 samples here. Many spectra map to the same XYZ — that is metamerism.'
        }
      ],
      deeper: 'Color Science & Tone Mapping Reference → Layer 1: Light & Physics · Layer 2: Human Vision'
    },

    vision: {
      title: 'Human Vision & CIE',
      kicker: 'Layer 2 · Perception',
      lede: 'The CIE 1931 diagram is a map of every chromaticity a human observer can see. It is a projection of XYZ, not a color wheel.',
      oneSentence: 'Chromaticity is two numbers — where in the diagram, not how bright.',
      tryThis: [
        'Click the spectral locus at <strong>520 nm</strong>. Then click D65. What changes besides the swatch?',
        'Click <strong>AP1 red</strong>, outside the spectral locus, then switch between <strong>Desaturate</strong> and <strong>Clamp</strong>. Which one preserves hue?',
        'Click <strong>520 nm</strong> and look at the linear sRGB values. Why does the green channel go negative in some regions?'
      ],
      quiz: [
        {
          q: 'Why is the diagram horseshoe-shaped?',
          a: 'It is the projection of the spectral locus and the line of purples. The straight edge is not a wavelength; it is the mixtures of the two ends.'
        },
        {
          q: 'What does Y add that x and y do not?',
          a: 'Luminance. xy fixes chromaticity; Y fixes brightness.'
        },
        {
          q: 'Why doesn’t the sRGB triangle cover the horseshoe?',
          a: 'Three primaries can only mix colors inside their triangle. Real spectra and wide-gamut primaries lie outside it.'
        }
      ],
      deeper: 'Color Science & Tone Mapping Reference → Layer 2: Human Vision · Layer 4: Color Spaces & Gamuts'
    },

    spaces: {
      title: 'Spaces & Gamuts',
      kicker: 'Layer 4 · Geometry',
      lede: 'A gamut is not a color space. It is the triangle three primaries draw inside the diagram — and everything outside it needs a negative coordinate.',
      oneSentence: 'A color outside a gamut is still a color; it is just a color that space cannot make with positive amounts of its primaries.',
      tryThis: [
        'Click <strong>AP1 red</strong>. Read the Rec.709 row: which channels go negative? Why?',
        'Click <strong>520 nm</strong>. Compare the four rows. Which space can hold it?',
        'Toggle <strong>AP0</strong> on and off. Why does its triangle leave the visible horseshoe?'
      ],
      quiz: [
        {
          q: 'What defines a gamut?',
          a: 'The three primaries and the white point. The triangle is the set of chromaticities those primaries can mix.'
        },
        {
          q: 'What does a negative RGB coordinate mean?',
          a: 'The color lies outside that space’s gamut; you would need a negative amount of one primary to reach it.'
        },
        {
          q: 'Why does ACEScg use AP1 rather than Rec.709?',
          a: 'AP1 is wide enough to hold saturated practical lights and LEDs without negative channels, while still being smaller than AP0’s imaginary primaries.'
        }
      ],
      deeper: 'Color Science & Tone Mapping Reference → Layer 4: Color Spaces & Gamuts · Why ACEScg Is Both Scene-Linear and Wide Gamut'
    },

    'two-axes': {
      title: 'The Two Axes',
      kicker: 'ACEScg · Container',
      lede: 'Scene-linear and wide-gamut are independent properties. The 2×2 grid isolates them: the top row changes the gamut, the left column changes the transfer function.',
      oneSentence: 'A color space is a transfer function plus a set of primaries; changing either one changes the container, not the scene.',
      tryThis: [
        'Stay in <strong>Raw buffer</strong> and switch from the chart to the emitter. Which cells look washed out? Which look hue-shifted?',
        'Switch to <strong>Apply display transform</strong>. Why do the four chart cells converge, but the Rec.709 emitter cells don’t?',
        'Select <strong>LogC4 × AP1</strong> and compare its clipping badge with <strong>Linear × Rec.709</strong>.'
      ],
      quiz: [
        {
          q: 'Why do the chart cells converge under a proper display transform?',
          a: 'The chart is in-gamut for every container, so encode/decode is lossless and the same AP1 scene reaches the display.'
        },
        {
          q: 'Why can’t Rec.709 recover the AP1 red emitter?',
          a: 'Encoding to Rec.709 produces negative green/blue, which the container clips. Decoding cannot invent the lost values.'
        },
        {
          q: 'Which axis does LogC4 change?',
          a: 'The transfer function. The gamut is still AP1. The two axes are independent.'
        }
      ],
      deeper: 'Color Science & Tone Mapping Reference → Why ACEScg Is Both Scene-Linear and Wide Gamut · Layer 4 · Layer 3'
    },

    ocio: {
      title: 'Color Management',
      kicker: 'Layer 5 · OCIO',
      lede: 'OCIO is a dictionary of color spaces and the transforms between them. The config decides which spaces exist; the Read node says which one the file is; the display/view says how to show it.',
      oneSentence: 'A color-managed pipeline is a chain of explicit conversions; every implicit conversion is a bug waiting to happen.',
      tryThis: [
        'Switch the config to <strong>CG</strong>. Why does the LogC3 file stop decoding correctly?',
        'Switch the working space between <strong>AP1</strong> and <strong>AP0</strong>. Does the image change? Why not?',
        'Switch the view to <strong>Raw</strong>. What happens to the window and the highlights?'
      ],
      quiz: [
        {
          q: 'What does an OCIO config actually contain?',
          a: 'Color spaces, the transforms between them, displays and views, and the roles the pipeline uses (scene_linear, data, color_picking, and so on).'
        },
        {
          q: 'Why does the working space not change the final image?',
          a: 'It changes the coordinates used for the math, but the scene is the same; a correct chain converts through it without altering the color.'
        },
        {
          q: 'What does a wrong Read tag do?',
          a: 'It decodes the file with the wrong curve and primaries. The pipeline is then consistently wrong: every later transform inherits the error.'
        },
        {
          q: 'What is the difference between a display and a view?',
          a: 'The display is the device/gamut; the view is the look/transform applied for that display — for example ACES 1.0 SDR-video versus Raw.'
        }
      ],
      deeper: 'Color Science & Tone Mapping Reference → Layer 5: Color Management · Understanding OCIO v2 Terminology · Pipeline Flow'
    },

    tonemap: {
      title: 'Tone Mapping',
      kicker: 'Layer 6 · Display',
      lede: 'A tone map is a negotiated peace between scene light and display light. All of them compress highlights; they differ in what they do to hue, contrast and the toe.',
      oneSentence: 'The tone curve is the look; the hue is the collateral.',
      tryThis: [
        'Set A to <strong>Clip</strong> and B to <strong>ACES 1.x Hill</strong>. Move the exposure until the sun clips. What does Clip throw away?',
        'Put A on <strong>ACES</strong> and B on <strong>AgX</strong>. Compare the red, green and blue emitters. Which one moves the hue less?',
        'Drag the split. Watch the histogram: which part of the scene is being compressed?'
      ],
      quiz: [
        {
          q: 'Why is a tone map not a transfer function?',
          a: 'A transfer function encodes or decodes a signal; a tone map changes scene-referred light into display-referred light. It is a look, not a reversible encoding.'
        },
        {
          q: 'Which operator is designed to reduce hue skew on saturated emitters?',
          a: 'AgX. ACES 1.x is the filmic reference and shows more hue movement on saturated blues and greens; the hue probe shows the difference.'
        },
        {
          q: 'What does the histogram tell you?',
          a: 'Where the scene’s luminance sits. Exposure shifts it; the tone curve determines which part gets compressed.'
        },
        {
          q: 'Why does Clip lose highlight detail?',
          a: 'Everything above 1.0 becomes 1.0. There is no roll-off, so the shape of the highlight is gone.'
        }
      ],
      deeper: 'Color Science & Tone Mapping Reference → Layer 6: Tone Mapping · Understanding RRT and ODT · Layer 7: Grading'
    },

    grade: {
      title: 'Grading & Look',
      kicker: 'Layer 7 · Look',
      lede: 'A grade is not a color space, but where you apply it changes what the controls mean. ACES looks live in ACEScct for a reason.',
      oneSentence: 'The same CDL numbers are a lift in log and a flare in linear; placement is part of the look.',
      tryThis: [
        'Move <strong>Offset</strong> up. Compare the shadows in the two panels. Which one lifts like a grade, which one looks like flare?',
        'Move <strong>Power</strong> above 1.0. Watch the highlights in the after-RRT panel clip before the ACEScct panel.',
        'Move <strong>Saturation</strong> to 1.5. Which panel breaks first?'
      ],
      quiz: [
        {
          q: 'Why does ACES use ACEScct for looks?',
          a: 'It is a log encoding with a defined toe; grading controls behave predictably and the full scene range stays available.'
        },
        {
          q: 'What does Offset do in ACEScct versus display-linear?',
          a: 'In ACEScct it is a lift in log space; in display-linear it is a flare or exposure added to the display signal.'
        },
        {
          q: 'Why is grading after the RRT a problem?',
          a: 'The RRT has already compressed the highlights into display range. A grade there can clip or crush values that were still recoverable in scene-linear.'
        },
        {
          q: 'Where does an ACES LMT sit?',
          a: 'Between the working space and the RRT: the look is applied in ACEScct, then converted back to ACEScg for the view transform.'
        }
      ],
      deeper: 'Color Science & Tone Mapping Reference → Layer 5/6/7 · ACEScct · ASC CDL · Grading & Look'
    },

    sensor: {
      title: 'Sensors',
      kicker: 'Layer 8 · Capture',
      lede: 'Before the pipeline, there is a silicon grid counting photons. Everything downstream inherits its noise, its clipping and its single-color pixels.',
      oneSentence: 'A sensor does not record RGB; it records one channel per photosite and infers the rest.',
      tryThis: [
        'Look at the <strong>Bayer raw</strong> view at the star. Why is there no full color at any pixel?',
        'Switch the demosaic to <strong>Nearest</strong>. Where do the zipper artifacts get worse?',
        'Raise ISO, then lower the shutter to compensate. The brightness returns; what doesn’t?'
      ],
      quiz: [
        {
          q: 'Why are half the pixels green in a Bayer CFA?',
          a: 'Human vision is most sensitive to green, and luminance detail matters most; the extra green samples improve the reconstructed luma.'
        },
        {
          q: 'What does demosaicing actually do?',
          a: 'It interpolates the two missing channels at every pixel from neighboring samples of those colors. It invents information.'
        },
        {
          q: 'Is ISO sensitivity?',
          a: 'No. It is amplification of the sensor signal. Higher ISO can brighten the image, but it also amplifies noise and reduces the usable highlight range.'
        },
        {
          q: 'What does the dynamic-range ruler show?',
          a: 'The scene range between the noise floor and clipping. Raising ISO with a fixed exposure moves the clip point; compensating with the shutter moves the noise floor up.'
        }
      ],
      deeper: 'Color Science & Tone Mapping Reference → Layer 8: Camera Sensors & Image Formation · Bayer · ISO · Dynamic Range'
    },

    compress: {
      title: 'Compression',
      kicker: 'Layer 9 · Delivery',
      lede: 'Compression is a decision about what the next operation needs. Bit depth, chroma resolution and the DCT each throw away a different kind of information.',
      oneSentence: 'Every codec is a trade: bits, color detail, spatial detail or time.',
      tryThis: [
        'Drop the bit-depth slider to <strong>5 bits</strong>. Toggle dither. Which artifact would you rather have?',
        'Compare <strong>4:4:4</strong> and <strong>4:2:0</strong> on the colored text. What survives, and what smears?',
        'Lower the DCT quality. Why does the edge ring before the flat area changes?',
        'Choose the <strong>VFX plate</strong> job in the codec card. Why is H.264 the wrong answer?'
      ],
      quiz: [
        {
          q: 'What does 10-bit buy over 8-bit?',
          a: 'Two more bits per channel: four times the code values, smoother gradients and more headroom for grading. It does not automatically mean more dynamic range in the scene.'
        },
        {
          q: 'Why can 4:2:0 look fine on a normal video?',
          a: 'Human vision resolves luminance detail much better than chroma detail. Dropping chroma resolution is cheap perceptually, expensive for keys and graphics.'
        },
        {
          q: 'What does the DCT let JPEG throw away?',
          a: 'High-frequency coefficients. The low frequencies carry the broad shape; the high frequencies carry edges and fine texture, where the artifacts show.'
        },
        {
          q: 'Intra vs inter?',
          a: 'Intra codes each frame independently (ProRes, DNxHR, JPEG); inter predicts across frames (H.264/H.265), which is smaller but harder to seek and re-encode.'
        },
        {
          q: 'Which codec for a VFX plate?',
          a: 'ProRes 4444 XQ or EXR: 4:4:4, high bit depth, minimal compression. H.264 would starve the key and the grade.'
        }
      ],
      deeper: 'Color Science & Tone Mapping Reference → Layer 9: Image Compression · Bit Depth · Chroma Subsampling · DCT · Codecs'
    },

    recap: {
      title: 'Recap',
      kicker: 'Review · Quiz',
      lede: 'Thirty-three questions across the pipeline, the physics, the spaces, the looks, the sensor and the codec. No timer; an explanation after every answer.',
      oneSentence: 'If you can name the translation and say why it exists, you can debug the pipeline.'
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
