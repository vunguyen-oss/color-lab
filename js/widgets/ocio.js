/* Color Lab — Module 6: Color Management / OCIO + Linked File Metadata Inspector */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var W = 480, H = 270;
  var RW = 240, RH = 135;

  function ap1ToRec2020(rgb) {
    return C.convert(rgb, 'ap1', 'rec2020');
  }
  function rec2020ToAp1(rgb) {
    return C.convert(rgb, 'rec2020', 'ap1');
  }

  // Exact quadratic inverse of C.hill.aces (ACES 1.x RRT+ODT fit):
  // maps display white sRGB [1,1,1] back to ~16.29 scene-linear AP1.
  var HILL_OUTPUT_INV = C.mat3Inv(C.hill.output);
  var HILL_MAX_Y = 0.990412;
  function rrtOdtFitInv(y) {
    var yc = C.clamp(y, -0.00038, HILL_MAX_Y);
    var A = 1 - 0.983729 * yc;
    var B = 0.0245786 - 0.432951 * yc;
    var K = -0.000090537 - 0.238081 * yc;
    var disc = Math.max(0, B * B - 4 * A * K);
    return Math.max(0, (-B + Math.sqrt(disc)) / (2 * A));
  }
  function invOutputSrgb(code) {
    var lin = code.map(function (v) { return C.srgb.decode(C.clamp(v, 0, 1)) * HILL_MAX_Y; });
    return C.mat3Apply(HILL_OUTPUT_INV, lin).map(rrtOdtFitInv);
  }

  // SMPTE S-2014-003 ACEScc log decode (pure log, no linear toe)
  var ACESCC_BREAK = (9.72 - 15) / 17.52;
  function decodeAcescc(y) {
    return y < ACESCC_BREAK ? 0 : Math.pow(2, y * 17.52 - 9.72);
  }

  // Academy S-2013-001 ADX10 printing-density film log approximation
  var ADX_DMIN = Math.pow(10, (95 - 685) * 0.002 / 0.6) * 0.9;
  function decodeAdx10(code) {
    var d = code.map(function (v) {
      var step = C.clamp(v, 0, 1) * 1023;
      return Math.max(0, Math.pow(10, (step - 685) * 0.002 / 0.6) * 0.9 - ADX_DMIN);
    });
    return [
      Math.max(0, d[0] * 1.05 - d[1] * 0.03),
      Math.max(0, d[1] * 0.96 + d[2] * 0.02),
      Math.max(0, d[2] * 0.88 + d[0] * 0.02)
    ];
  }

  var SOURCES = {
    logc3: {
      label: 'ARRI LogC3 · AWG3 (Cam Log)', short: 'LogC3', gamut: 'AWG3',
      axis1: 'ARRI LogC3 → Linear', axis2: 'AWG3 (D65)',
      decode: function (code) {
        return C.awg3.toAp1(code.map(function (v) { return C.tf.logc3.decode(v); }));
      }
    },
    logc4: {
      label: 'ARRI LogC4 · AWG3 (Cam Log)', short: 'LogC4', gamut: 'AWG3',
      axis1: 'ARRI LogC4 → Linear', axis2: 'AWG3 (D65)',
      decode: function (code) {
        return C.awg3.toAp1(code.map(function (v) { return C.tf.logc4.decode(v); }));
      }
    },
    pq2020: {
      label: 'PQ ST 2084 · Rec.2020 (HDR10)', short: 'PQ 2020', gamut: 'Rec.2020',
      axis1: 'PQ ST 2084 → Linear nits', axis2: 'Rec.2020 (D65)',
      decode: function (code) {
        // 100 nits (PQ normalize 0.01) maps to 1.0 linear reference white
        return rec2020ToAp1(code.map(function (v) { return C.tf.pq.decode(v) * 100; }));
      }
    },
    acescct: {
      label: 'ACEScct · AP1 (Grade Log)', short: 'ACEScct', gamut: 'AP1',
      axis1: 'ACEScct Log → Linear', axis2: 'AP1 (D60)',
      decode: function (code) {
        return code.map(function (v) { return C.tf.acescct.decode(v); });
      }
    },
    acescc: {
      label: 'ACEScc · AP1 Log (16-bit trap)', short: 'ACEScc', gamut: 'AP1',
      axis1: 'ACEScc Log (no toe) → Linear', axis2: 'AP1 (D60)',
      decode: function (code) { return code.map(decodeAcescc); }
    },
    adx10: {
      label: 'Input - ADX10 (Film Log trap)', short: 'ADX10', gamut: 'ADX',
      axis1: 'ADX10 Film Density → Linear', axis2: 'ADX Print Matrix',
      decode: decodeAdx10
    },
    acescg: {
      label: 'ACEScg · AP1 linear', short: 'ACEScg', gamut: 'AP1',
      axis1: 'None (already Linear!)', axis2: 'AP1 (D60)',
      decode: function (code) { return code.slice(); }
    },
    ap0: {
      label: 'ACES2065-1 · AP0 linear', short: 'AP0', gamut: 'AP0',
      axis1: 'None (already Linear!)', axis2: 'AP0 (D60)',
      decode: function (code) { return C.convert(code, 'ap0', 'ap1'); }
    },
    lin709: {
      label: 'Linear Rec.709', short: 'Lin 709', gamut: 'Rec.709',
      axis1: 'None (already Linear!)', axis2: 'Rec.709 (D65)',
      decode: function (code) { return C.convert(code, 'rec709', 'ap1'); }
    },
    linp3: {
      label: 'Linear Display P3', short: 'Lin P3', gamut: 'DCI-P3',
      axis1: 'None (already Linear!)', axis2: 'Display P3 (D65)',
      decode: function (code) { return C.convert(code, 'p3', 'ap1'); }
    },
    srgb_p3: {
      label: 'Display P3 · sRGB ICC', short: 'Display P3', gamut: 'DCI-P3',
      axis1: 'sRGB Gamma (~2.2) → Linear', axis2: 'Display P3 (D65)',
      decode: function (code) {
        return C.convert(code.map(function (v) { return C.srgb.decode(v); }), 'p3', 'ap1');
      }
    },
    srgb: {
      label: 'sRGB · Texture (Utility 0–255)', short: 'sRGB', gamut: 'Rec.709',
      axis1: 'sRGB Gamma (~2.2) → Linear', axis2: 'Rec.709 (D65)',
      decode: function (code) {
        return C.convert(code.map(function (v) { return C.srgb.decode(v); }), 'rec709', 'ap1');
      }
    },
    out_srgb: {
      label: 'Output - sRGB (Inverse RRT+ODT)', short: 'Out-sRGB', gamut: 'AP1 (Inv)',
      axis1: 'sRGB + Inv RRT Tone → Linear (16.29 white)', axis2: 'Rec.709 (D65)',
      decode: invOutputSrgb
    },
    srgb_tv: {
      label: 'Rec.709 Video · 16–235 TV', short: '709 TV (16–235)', gamut: 'Rec.709',
      axis1: 'TV 16–235 + sRGB → Linear', axis2: 'Rec.709 (D65)',
      decode: function (code) {
        return C.convert(code.map(function (v) {
          return C.srgb.decode(C.clamp((v - 16 / 255) / (219 / 255), 0, 1));
        }), 'rec709', 'ap1');
      }
    },
    rec709_g24: {
      label: 'Rec.709 · Gamma 2.4 Video', short: 'Rec.709 2.4', gamut: 'Rec.709',
      axis1: 'Power Gamma 2.4 → Linear', axis2: 'Rec.709 (D65)',
      decode: function (code) {
        return C.convert(code.map(function (v) { return Math.pow(C.clamp(v, 0, 1), 2.4); }), 'rec709', 'ap1');
      }
    },
    raw: {
      label: 'Raw / Data (Utility linear)', short: 'Raw / Data', gamut: 'None',
      axis1: 'Bypass (Data · no curve)', axis2: 'Bypass (No matrix)',
      decode: function (code) { return code.slice(); }
    }
  };

  var WORKING = {
    ap1: { label: 'ACEScg (AP1 linear)', short: 'ACEScg (AP1)' },
    ap0: { label: 'ACES2065-1 (AP0 linear)', short: 'ACES2065-1 (AP0)' },
    p3:  { label: 'Linear Display P3', short: 'Linear P3' },
    rec709: { label: 'Linear Rec.709', short: 'Linear Rec.709' }
  };

  var VIEWS = {
    aces: { label: 'ACES 1.0 SDR-video (RRT+ODT)', short: 'ACES 1.0 SDR' },
    agx: { label: 'AgX (Hue-preserving)', short: 'AgX' },
    hable: { label: 'Filmic Hable (CG / Game)', short: 'Filmic Hable' },
    reinhard: { label: 'Reinhard (Soft roll-off)', short: 'Reinhard' },
    clip: { label: 'Un-tone-mapped (sRGB OETF)', short: 'sRGB (No TM)' },
    raw: { label: 'Raw (Bypass · No curve)', short: 'Raw (Bypass)' }
  };

  var CONFIGS = {
    studio: {
      label: 'ACES Studio v2.2.0',
      sources: ['logc3', 'logc4', 'pq2020', 'adx10', 'acescct', 'acescc', 'acescg', 'ap0', 'lin709', 'linp3', 'srgb_p3', 'srgb', 'out_srgb', 'srgb_tv', 'rec709_g24', 'raw'],
      working: ['ap1', 'ap0', 'p3', 'rec709'],
      views: ['aces', 'agx', 'hable', 'reinhard', 'clip', 'raw'],
      defaultWorking: 'ap1',
      defaultView: 'aces',
      roles: {
        scene_linear: 'ACEScg (AP1)',
        color_timing: 'ACEScct (AP1 log)',
        color_picking: 'Output - sRGB',
        data: 'Raw / Utility'
      },
      note: 'Full studio config: includes camera-log, HDR & film IDTs, Output-sRGB inverse, ACES spaces, and 6 Display/Views.'
    },
    cg: {
      label: 'ACES CG v2.1.0',
      sources: ['acescct', 'acescc', 'acescg', 'ap0', 'lin709', 'linp3', 'srgb_p3', 'srgb', 'out_srgb', 'srgb_tv', 'rec709_g24', 'raw'],
      working: ['ap1', 'ap0', 'rec709'],
      views: ['aces', 'clip', 'raw'],
      defaultWorking: 'ap1',
      defaultView: 'aces',
      roles: {
        scene_linear: 'ACEScg (AP1)',
        color_timing: 'ACEScct (AP1 log)',
        color_picking: 'sRGB / Rec.709',
        data: 'Raw / Utility'
      },
      note: 'Lean 3D render config — intentionally drops camera-log & HDR IDTs (no LogC3/LogC4/PQ).'
    },
    agx: {
      label: 'Blender / AgX v1.0',
      sources: ['acescg', 'ap0', 'lin709', 'linp3', 'srgb_p3', 'srgb', 'srgb_tv', 'rec709_g24', 'raw'],
      working: ['rec709', 'p3', 'ap1'],
      views: ['agx', 'hable', 'clip', 'raw'],
      defaultWorking: 'rec709',
      defaultView: 'agx',
      roles: {
        scene_linear: 'Linear Rec.709',
        color_timing: 'AgX Base / Log',
        color_picking: 'sRGB',
        data: 'Non-Color / Raw'
      },
      note: '3D Lookdev / Blender-style config defaulting to Linear Rec.709 + AgX (no camera-log IDTs).'
    }
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function srgbBytes(linear) {
    var mapped = C.gamutMapSRGBImage(linear).rgb;
    return mapped.map(function (v) {
      return Math.round(C.srgb.encode(C.clamp(v, 0, 1)) * 255);
    });
  }

  CL.widgets.ocio = {
    mount: function (view, mod) {
      var c = CL.lessons.content.ocio;
      var scene = CL.scenes.ocio(W, H);
      var smallScene = new Float32Array(RW * RH * 3);
      for (var my = 0; my < RH; my++) {
        for (var mx = 0; mx < RW; mx++) {
          var mpSrc = Math.floor((my / RH) * H) * W + Math.floor((mx / RW) * W);
          var mpDst = my * RW + mx;
          smallScene[mpDst * 3]     = scene[mpSrc * 3];
          smallScene[mpDst * 3 + 1] = scene[mpSrc * 3 + 1];
          smallScene[mpDst * 3 + 2] = scene[mpSrc * 3 + 2];
        }
      }

      var META_SPECS = {
        mxf_arri: {
          pill: 'ARRI MXF (LogC3)',
          file: 'A004C012_log.mxf',
          badge: 'LogC3 / AWG3',
          truthDesc: 'Shot in <b>ARRI LogC3</b> (camera log curve at EI 800) inside <b>ARRI Wide Gamut 3</b>. Camera files rarely lock pixels to one meaning—either the MXF header or your Read node IDT must say LogC3.',
          trueSource: 'logc3',
          brokenGuess: 'srgb',
          preferredView: 'aces',
          displayReferred: false,
          kind: 'MXF Camera Clip · ProRes 4444 · 12-bit Log',
          payload: 'Pixel payload: 12-bit integers compressed with ARRI LogC3 inside ARRI Wide Gamut 3 (black floor ~0.093, 18% gray ~0.391).',
          okBanner: '<b>Header matches OCIO Studio config.</b> TransferCharacteristics tells the Read node to run the ARRI LogC3 IDT into scene-linear ACEScg.',
          badBanner: '<b>Log metadata ignored / missing.</b> Without the LogC3 header, apps guess sRGB and leave the flat camera log washed out until you override the Read tag above.',
          explainOk: 'Software reads LogC3 + AWG3 from the MXF clip header, unwinds the flat log shadows back down to linear light, and expands skin/emitter hues cleanly.',
          explainBad: 'Even though every highlight is intact inside the file, naive players guessing sRGB leave shadows milky gray (0.093) and wash out colors.',
          rows: [
            { key: 'TransferChar', ok: 'ARRI LogC3 (EI 800)', bad: 'missing -> sRGB', warn: true, note: 'Which camera log curve packed physical scene stops into integers.' },
            { key: 'ColorPrimaries', ok: 'ARRI Wide Gamut 3', bad: 'assumed Rec.709', warn: true, note: 'Camera color space before converting into ACEScg (AP1).' },
            { key: 'ExposureIndex', ok: 'EI 800', bad: 'ignored', warn: true, note: 'ISO rating anchoring where 18% middle gray sits in LogC3.' },
            { key: 'WhiteBalance', ok: '5600K (+0.0 tint)', bad: 'unspecified', warn: false, note: 'On-set illuminant metadata stored with the take.' }
          ]
        },
        exr_aces: {
          pill: 'OpenEXR (ACEScg)',
          file: 'shot010_comp.exr',
          badge: 'ACEScg · AP1 Float',
          truthDesc: '16-bit half-float EXR storing linear <b>ACEScg (AP1)</b> light (18% gray = 0.18; HDR window > 1.0 intact). Many EXRs omit <code>chromaticities</code>, so VFX artists still set the Read tag explicitly.',
          trueSource: 'acescg',
          brokenGuess: 'lin709',
          preferredView: 'aces',
          displayReferred: false,
          kind: 'OpenEXR · 16-bit Half Float · Scene-Linear',
          payload: 'Pixel payload: Uncompressed scene-linear floating-point decimals (18% gray = 0.18, bright highlights > 1.0 preserved without clipping).',
          okBanner: '<b>EXR chromaticities point to AP1 + View Transform active.</b> ACEScg primaries and RRT+ODT display light properly.',
          badBanner: '<b>Chromaticities omitted + viewed raw (no tone map/sRGB).</b> Untagged linear EXRs default to Rec.709 primaries—shifting hues—or look dark if viewed raw.',
          explainOk: 'The 8 numbers in “chromaticities” record the exact CIE (x, y) primaries for ACEScg AP1 (D60 white), and OCIO applies the View transform for your monitor.',
          explainBad: 'In linear EXR, 18% gray is literally 0.18—NOT 0.46 sRGB. Sending linear numbers straight to screen without a View transform crushes midtones black and clips highlights hard.',
          rows: [
            { key: 'channels', ok: 'R, G, B (HALF 16f)', bad: 'R, G, B (HALF 16f)', warn: false, note: '16-bit half floats store scene values above 1.0 without clipping.' },
            { key: 'chromaticities', ok: 'r(.713,.293) g(.165,.830) b(.128,.044) w(.322,.338)', bad: 'omitted (defaults to Rec.709)', warn: true, note: 'Optional OpenEXR attribute listing the 4 CIE (x,y) points of the gamut.' },
            { key: 'compression', ok: 'PIZ (lossless)', bad: 'PIZ (lossless)', warn: false, note: 'Lossless float compression keeping every original linear decimal.' },
            { key: 'view / OCIO role', ok: 'ACEScg + View Transform', bad: 'Raw (un-encoded)', warn: true, note: 'EXRs are linear data and always need a View transform for monitor display.' }
          ]
        },
        mp4_sdr: {
          pill: 'MP4 SDR (1-1-1)',
          file: 'web_delivery.mp4',
          badge: '1-1-1 · TV 16–235',
          truthDesc: 'Already graded into <b>Rec.709 / sRGB</b> display values squeezed inside studio <b>16–235 TV levels</b>. Notice we switch the View to <b>Un-tone-mapped sRGB</b> so OCIO does not double-tone-map an already finished video.',
          trueSource: 'srgb_tv',
          brokenGuess: 'srgb',
          preferredView: 'clip',
          displayReferred: true,
          kind: 'MP4 · H.264 YCbCr 4:2:0 · 8-bit [16–235]',
          payload: 'Pixel payload: Compressed 8-bit video squeezed into narrow TV levels (black = 16, white = 235).',
          okBanner: '<b>Healthy CICP (“1-1-1”) + tv range tag.</b> Every player stretches 16–235 to full 0–255, decodes BT.709/sRGB, and displays blacks accurately.',
          badBanner: '<b>Unspecified (“2-2-2”) + wrong full-range flag.</b> Skipping the 16–235 stretch turns black (16) milky gray—check Read tag above to stretch TV levels back.',
          explainOk: 'All four CICP tags inside the MP4 “colr” atom match what the encoder wrote, so Safari, Chrome, and Resolve stretch 16–235 identically.',
          explainBad: 'None of the pixel bytes changed—only the 4 header numbers broke. Skipping the 16–235 stretch lifts black (16) to dark gray and dims white (235).',
          rows: [
            { key: 'colr.primaries', ok: '1 (bt709)', bad: '2 (unspecified)', warn: true, note: 'Names the Red, Green, and Blue gamut triangle corners.' },
            { key: 'colr.transfer', ok: '1 (bt709)', bad: '2 (unspecified)', warn: true, note: 'Tells the video player which display gamma curve to undo.' },
            { key: 'colr.matrix', ok: '1 (bt709)', bad: '2 (unspecified)', warn: true, note: 'Math weights converting luma/chroma (YCbCr) back to RGB.' },
            { key: 'colr.full_range', ok: '0 (tv · 16–235)', bad: '1 (pc · 0–255)', warn: true, note: 'Declares whether black sits at code 16 (TV video) or 0 (PC full).' }
          ]
        },
        mp4_hdr: {
          pill: 'MP4 HDR10 (9-16-9)',
          file: 'hdr10_master.mp4',
          badge: '9-16-9 · PQ 2020',
          truthDesc: 'Encoded using <b>SMPTE ST 2084 (PQ)</b> absolute nits (<code>100 nits</code> paper white = <code>0.508</code>) inside wide <b>Rec.2020</b> primaries. In OCIO, picking the <b>PQ 2020</b> IDT decodes HDR light cleanly into linear space.',
          trueSource: 'pq2020',
          brokenGuess: 'srgb',
          preferredView: 'aces',
          displayReferred: false,
          kind: 'MP4 / MOV · HEVC 10-bit · Rec.2020 PQ',
          payload: 'Pixel payload: 10-bit integers encoded with SMPTE ST 2084 (PQ) absolute brightness (100 nits white = 0.508, bright window > 1,000 nits) inside Rec.2020.',
          okBanner: '<b>Healthy HDR10 (“9-16-9”) + mastering metadata.</b> PQ curve decodes absolute nits accurately and maps wide Rec.2020 colors.',
          badBanner: '<b>HDR video mislabeled as SDR (“1-1-1”).</b> Reading PQ bytes as SDR/sRGB creates washed-out flat contrast—override Input tag to PQ 2020 above to rescue it!',
          explainOk: 'Code 9 picks Rec.2020 primaries and code 16 triggers the PQ HDR curve so deep dark tones and bright 1,000-nit peaks map properly.',
          explainBad: 'PQ parks mid-gray high for HDR headroom. When tagged as BT.709/sRGB (code 1), SDR apps show high PQ codes raw—crushing contrast into flat pale gray.',
          rows: [
            { key: 'colr.primaries', ok: '9 (bt2020)', bad: '1 (bt709)', warn: true, note: 'Which RGB gamut triangle defines the file’s color coordinates.' },
            { key: 'colr.transfer', ok: '16 (smpte2084 · PQ)', bad: '1 (bt709)', warn: true, note: 'Which transfer curve decodes pixel brightness back to light / nits.' },
            { key: 'colr.matrix', ok: '9 (bt2020nc)', bad: '1 (bt709)', warn: true, note: 'Math weights converting luma/chroma (YCbCr) back to RGB.' },
            { key: 'MDCV / MaxCLL', ok: '1000 nits peak', bad: 'stripped (none)', warn: true, note: 'Mastering display peak brightness guiding HDR TV tone-mapping.' }
          ]
        },
        png_icc: {
          pill: 'PNG / JPEG (P3 ICC)',
          file: 'ui_hero_p3.png',
          badge: 'Display P3 ICC',
          truthDesc: '8-bit display artwork encoded inside wide <b>Display P3</b> with an attached ICC profile. Stripping the ICC chunk causes browsers/OCIO to read Display P3 coordinates as narrow <b>sRGB</b>, dulling rich hues.',
          trueSource: 'srgb_p3',
          brokenGuess: 'srgb',
          preferredView: 'clip',
          displayReferred: true,
          kind: 'PNG / JPEG · 8-bit · Display P3 ICC Profile',
          payload: 'Pixel payload: 8-bit RGB numbers authored inside a wide Display P3 gamut (e.g., vibrant Apple Display P3 artwork).',
          okBanner: '<b>iCCP “Display P3” profile intact.</b> Apps read the embedded ICC matrix and translate saturated P3 reds and greens accurately for your screen.',
          badBanner: '<b>iCCP profile stripped by compression tool.</b> Browsers assume narrow sRGB (dulling colors)—pick Display P3 in Read tag above to restore true saturation.',
          explainOk: 'EXIF ColorSpace 65535 tells browsers to follow the embedded iCCP “Display P3” chunk so wide-gamut artwork matches across displays.',
          explainBad: 'Web optimizers often strip ICC chunks to save kilobytes. Your PNG keeps the exact same RGB bytes, but browsers feed P3 numbers straight into narrow sRGB.',
          rows: [
            { key: 'IHDR chunk', ok: '1920 x 1080 · 8-bit RGBA', bad: '1920 x 1080 · 8-bit RGBA', warn: false, note: 'Basic PNG image dimensions and bit depth.' },
            { key: 'iCCP chunk', ok: 'Display P3 (ICC v4 blob)', bad: 'STRIPPED (deleted!)', warn: true, note: 'Embedded LUT/matrix telling viewers what wide primaries the bytes mean.' },
            { key: 'EXIF ColorSpace', ok: '65535 (Uncalibrated · read ICC)', bad: '1 (assumed sRGB)', warn: true, note: 'Flag telling apps whether to trust ICC (65535) or assume sRGB (1).' },
            { key: 'cHRM / gAMA', ok: 'P3 CIE coords + ~2.2', bad: 'none', warn: true, note: 'Lightweight fallback chromaticity/gamma PNG chunks if ICC is absent.' }
          ]
        },
        png_logo: {
          pill: 'PNG Logo (8-bit)',
          file: 'logo_clean.png',
          badge: '8-bit sRGB Graphic',
          truthDesc: 'Flat 8-bit PNG logo with pure white (<code>[1,1,1]</code>) on dark slate + bottom Blur test strip. Compare <b>Texture</b> (rolls white down to ~0.81) vs <b>Output - sRGB</b> (Inverse RRT pushes white to <b>~16.29</b> and blooms blurs!).',
          trueSource: 'out_srgb',
          brokenGuess: 'srgb',
          preferredView: 'aces',
          displayReferred: true,
          kind: 'PNG · 8-bit sRGB Graphic / DMP Card',
          payload: 'Pixel payload: 8-bit display-referred sRGB bytes (pure white = 1.0 / code 255).',
          okBanner: '<b>Graphic matches display intent (or albedo role).</b> Watch the bottom blur strip carefully when switching Texture vs Output - sRGB.',
          badBanner: '<b>Display white rolled off by ACES RRT.</b> Reading a finished PNG as Texture leaves white looking light gray (~0.81).',
          explainOk: 'Utility - sRGB - Texture keeps linear white at 1.0 (safe for 3D diffuse textures and blurs); Output - sRGB inverts RRT to restore white (~16.29 linear).',
          explainBad: 'Without Inverse RRT, ACES compresses linear 1.0 down to ~0.81 display sRGB—dimming finished logos and UI overlays.',
          rows: [
            { key: 'IHDR chunk', ok: '1920 x 1080 · 8-bit RGBA', bad: '1920 x 1080 · 8-bit RGBA', warn: false, note: 'Standard 8-bit integer PNG graphic (no HDR float headroom).' },
            { key: 'Read role/IDT', ok: 'Output - sRGB or Texture', bad: 'ACEScc (16-bit trap!)', warn: true, note: 'Deliberately choose Texture (safe blurs, dim white) or Output - sRGB (white 1.0, bloom risk).' },
            { key: 'White linear peak', ok: '16.29 (Inv RRT) / 1.00 (Tex)', bad: '222.86 (if read ACEScc)', warn: true, note: 'Inverse RRT launches 255 white up to ~16.29 in scene-linear AP1.' },
            { key: 'Comp blur risk', ok: 'Clamp/post-comp if Inv RRT', bad: 'Massive white halo bloom', warn: true, note: 'Blurring 16.29 next to dark 0.02 radiates blinding glow halos.' }
          ]
        },
        data_pass: {
          pill: 'Data AOV (Z + Normal)',
          file: 'shot010_AOV_Z_N.exr',
          badge: 'Raw Non-Color Data',
          truthDesc: 'Float32 utility pass carrying <b>Z-Depth (0.0→1.0)</b> on left and <b>World Normals (XYZ)</b> on right. Always check <b>raw data</b> / <b>Utility - Raw</b> so gamma & primary matrices leave the numbers untouched.',
          trueSource: 'raw',
          brokenGuess: 'srgb',
          preferredView: 'raw',
          rawData: true,
          displayReferred: true,
          kind: 'OpenEXR · 32-bit Float · Utility AOV (Z / N)',
          payload: 'Pixel payload: Physical distance (Z) & surface direction vectors (N)—NEVER visible light.',
          okBanner: '<b>Utility - Raw keeps exact numeric precision.</b> Midpoint Z = 0.500 stays 0.500 and World Normals keep true surface vectors.',
          badBanner: '<b>Color math corrupted Z-Depth & Normals!</b> Applying sRGB EOTF bends Z = 0.500 to 0.214 and twists Normal vectors off-axis.',
          explainOk: 'Raw / Utility bypasses transfer curves and matrix swaps so ZDefocus depth planes and relighting normals stay bit-exact.',
          explainBad: 'Even small gamma curves (^2.2) or AP1↔709 matrices shift focal depth and tilt shading normals in the wrong direction.',
          rows: [
            { key: 'Channels', ok: 'depth.Z, N.red/green/blue', bad: 'depth.Z, N.red/green/blue', warn: false, note: 'Non-color coordinates storing geometry distance and orientation.' },
            { key: 'Read colorspace', ok: 'Utility - Raw (raw data)', bad: 'sRGB / wrong working LUT', warn: true, note: 'Disables all OETF/EOTF and gamut matrix math on input.' },
            { key: 'Midpoint Z = 0.50', ok: '0.500 (exact)', bad: '0.214 (warped ^2.2!)', warn: true, note: 'Gamma curve bends your ZDefocus focal plane completely out of place.' },
            { key: 'Viewer process', ok: 'Raw (ACES) to inspect', bad: 'sRGB (ACES) fakes tones', warn: true, note: 'Inspect alpha, depth, and UV ramps under Raw so Viewer hides nothing.' }
          ]
        },
        exr_baked: {
          pill: 'Broken EXR (Baked ODT)',
          file: 'shot010_WRONG_baked.exr',
          badge: 'Double-Baked EXR!',
          truthDesc: 'Someone exported a VFX EXR with Nuke Write set to <b>Output - sRGB</b> instead of linear <code>ACES2065-1</code> / <code>ACEScg</code>. Now any OCIO pipeline reading it via <code>float files</code> double-tone-maps the shot!',
          trueSource: 'out_srgb',
          brokenGuess: 'acescg',
          preferredView: 'aces',
          displayReferred: true,
          kind: 'OpenEXR · MIS-EXPORTED with Baked Output - sRGB',
          payload: 'Pixel payload: Clip-capped 0–1 display sRGB bytes trapped inside an EXR wrapper!',
          okBanner: '<b>Rescued display-tone view via Output - sRGB—but HDR > 1.0 was clipped when baked!</b> Re-render from Nuke in linear ACES.',
          badBanner: '<b>Broken Delivery: Output - sRGB baked into EXR!</b> Reading a baked EXR as linear ACEScg applies ACES RRT+sRGB twice, crushing whites to ~0.81!',
          explainOk: 'Only QuickTime .mov / MP4 / JPEG review dailies should bake Output - sRGB. Never deliver EXRs with a display transform baked in.',
          explainBad: 'Two wrongs don’t fix an EXR: double-applying ACES RRT ruins highlight shape, shifts blacks, and breaks downstream DI compositing.',
          rows: [
            { key: 'File extension', ok: '.exr (should be linear!)', bad: '.exr (traps float LUT)', warn: true, note: 'EXR files auto-trigger Nuke’s float files role (ACEScg / ACES2065-1).' },
            { key: 'Write colorspace used', ok: 'ACES - ACES2065-1 / ACEScg', bad: 'Output - sRGB (WRONG!)', warn: true, note: 'Baking Output - sRGB clips scene highlights at 1.0 and burns RRT+gamma into floats.' },
            { key: 'Downstream Read', ok: 'Matches linear EXR clean', bad: 'Double RRT + double sRGB!', warn: true, note: 'Nuke/Resolve treats the baked pixels as linear light and tone-maps them a second time.' },
            { key: 'When Output-sRGB OK?', ok: 'Review .mov / .mp4 daily ONLY', bad: 'Never in EXR VFX plates', warn: true, note: 'QuickTime/Frame.io lacks OCIO, so .mov/.mp4 dailies DO need Output - sRGB baked.' }
          ]
        }
      };

      var FILE_ORDER = ['mxf_arri', 'exr_aces', 'mp4_sdr', 'mp4_hdr', 'png_icc'];

      // Active file pixel payload buffers rebuilt whenever user switches active file format
      var ACTIVE_FILE = new Float32Array(W * H * 3);
      var ACTIVE_REF_BYTES = new Uint8Array(RW * RH * 3);
      var BLUR_ROW_A = new Float32Array(W * 3);
      var BLUR_ROW_B = new Float32Array(W * 3);

      function encodeFileBuffers(fmt) {
        var maxLog = C.tf.logc3.decode(1);
        for (var y = 0; y < H; y++) {
          var ny = y / H;
          for (var x = 0; x < W; x++) {
            var nx = x / W;
            var i = y * W + x;
            var c0, c1, c2;
            if (fmt === 'png_logo') {
              // Display-referred 8-bit sRGB logo + brand chips + bottom Blur comparison reticle
              c0 = 0.10; c1 = 0.12; c2 = 0.15;
              if (nx > 0.06 && nx < 0.50 && ny > 0.09 && ny < 0.52) {
                c0 = 0.05; c1 = 0.06; c2 = 0.08;
                // Geometric white emblem ("CL" circle + bold N mark)
                var dx = (nx - 0.19) / 0.10;
                var dy = (ny - 0.305) / 0.16;
                var rd = Math.hypot(dx, dy);
                var ring = (rd > 0.54 && rd < 0.92);
                var barL = nx > 0.31 && nx < 0.35 && ny > 0.17 && ny < 0.44;
                var barR = nx > 0.42 && nx < 0.46 && ny > 0.17 && ny < 0.44;
                var diag = Math.abs((nx - 0.33) / 0.11 - (ny - 0.17) / 0.27) < 0.16 && nx > 0.32 && nx < 0.45 && ny > 0.17 && ny < 0.44;
                if (ring || barL || barR || diag) { c0 = 1.0; c1 = 1.0; c2 = 1.0; }
              } else if (nx > 0.54 && nx < 0.94 && ny > 0.09 && ny < 0.52) {
                if (ny < 0.30) {
                  if (nx < 0.67) { c0 = 1.0; c1 = 1.0; c2 = 1.0; }
                  else if (nx < 0.80) { c0 = 0.461; c1 = 0.461; c2 = 0.461; }
                  else { c0 = 0.06; c1 = 0.65; c2 = 1.0; }
                } else {
                  if (nx < 0.67) { c0 = 0.98; c1 = 0.14; c2 = 0.10; }
                  else if (nx < 0.80) { c0 = 1.0; c1 = 0.78; c2 = 0.08; }
                  else { c0 = 0.22; c1 = 0.82; c2 = 0.48; }
                }
              } else if (nx > 0.06 && nx < 0.94 && ny > 0.58 && ny < 0.89) {
                // Dark blur comparison strip with crisp pure-white thin lines & dots
                c0 = 0.04; c1 = 0.045; c2 = 0.055;
                var gx = (nx - 0.08) / 0.84;
                var dot1 = Math.hypot((nx - 0.18) / 0.032, (ny - 0.735) / 0.075) < 1;
                var dot2 = Math.hypot((nx - 0.34) / 0.022, (ny - 0.735) / 0.052) < 1;
                var stripLines = gx > 0.36 && gx < 0.98 && (Math.abs((gx * 16) % 1 - 0.5) < 0.08);
                if (dot1 || dot2 || stripLines) { c0 = 1.0; c1 = 1.0; c2 = 1.0; }
              }
            } else if (fmt === 'data_pass') {
              // Utility AOV: left Z-depth (0..1), right World Normals (XYZ), bottom Alpha ramp
              c0 = 0.02; c1 = 0.02; c2 = 0.02;
              if (nx < 0.48 && ny > 0.08 && ny < 0.76) {
                var u = C.clamp((nx - 0.04) / 0.42, 0, 1);
                var sx = (nx - 0.25) / 0.13;
                var sy = (ny - 0.42) / 0.23;
                var sd = sx * sx + sy * sy;
                var zVal = sd < 1 ? 0.15 + 0.35 * (1 - Math.sqrt(1 - sd)) : u;
                if (Math.abs(u - 0.5) < 0.012 && ny > 0.62) zVal = 0.5;
                c0 = zVal; c1 = zVal; c2 = zVal;
              } else if (nx >= 0.52 && ny > 0.08 && ny < 0.76) {
                var wx = (nx - 0.73) / 0.13;
                var wy = (0.42 - ny) / 0.23;
                var r2 = wx * wx + wy * wy;
                if (r2 < 1) {
                  var wz = Math.sqrt(1 - r2);
                  c0 = wx * 0.5 + 0.5;
                  c1 = wy * 0.5 + 0.5;
                  c2 = wz * 0.5 + 0.5;
                } else if (ny > 0.62 && nx > 0.55 && nx < 0.91) {
                  if (nx < 0.67) { c0 = 1; c1 = 0; c2 = 0; }
                  else if (nx < 0.79) { c0 = 0; c1 = 1; c2 = 0; }
                  else { c0 = 0; c1 = 0; c2 = 1; }
                } else {
                  c0 = 0.5; c1 = 0.5; c2 = 1.0; // flat surface facing Z-up
                }
              } else if (ny >= 0.82 && ny <= 0.92 && nx > 0.05 && nx < 0.95) {
                var av = (nx - 0.05) / 0.90;
                c0 = av; c1 = av; c2 = av;
              }
            } else {
              var ap1 = [scene[i * 3], scene[i * 3 + 1], scene[i * 3 + 2]];
              if (fmt === 'mxf_arri') {
                var awg3 = C.awg3.fromAp1(ap1);
                c0 = C.clamp(C.tf.logc3.encode(C.clamp(awg3[0], 0, maxLog)), 0, 1);
                c1 = C.clamp(C.tf.logc3.encode(C.clamp(awg3[1], 0, maxLog)), 0, 1);
                c2 = C.clamp(C.tf.logc3.encode(C.clamp(awg3[2], 0, maxLog)), 0, 1);
              } else if (fmt === 'exr_aces') {
                c0 = ap1[0]; c1 = ap1[1]; c2 = ap1[2];
              } else if (fmt === 'mp4_sdr') {
                var sdr = C.gamutMapSRGBImage(C.toneMap(ap1, 'aces')).rgb;
                var toTv = function (v) { return 16 / 255 + C.srgb.encode(C.clamp(v, 0, 1)) * (219 / 255); };
                c0 = toTv(sdr[0]); c1 = toTv(sdr[1]); c2 = toTv(sdr[2]);
              } else if (fmt === 'mp4_hdr') {
                var rec20 = ap1ToRec2020(ap1);
                c0 = C.clamp(C.tf.pq.encode(C.clamp(rec20[0] * 0.01, 0, 1)), 0, 1);
                c1 = C.clamp(C.tf.pq.encode(C.clamp(rec20[1] * 0.01, 0, 1)), 0, 1);
                c2 = C.clamp(C.tf.pq.encode(C.clamp(rec20[2] * 0.01, 0, 1)), 0, 1);
              } else if (fmt === 'exr_baked') {
                var baked = C.gamutMapSRGBImage(C.toneMap(ap1, 'aces')).rgb;
                c0 = C.srgb.encode(C.clamp(baked[0], 0, 1));
                c1 = C.srgb.encode(C.clamp(baked[1], 0, 1));
                c2 = C.srgb.encode(C.clamp(baked[2], 0, 1));
              } else { // png_icc
                var baseRec = C.toneMap(ap1, 'aces');
                var p3Base = C.convert(baseRec, 'rec709', 'p3');
                var p3Luma = 0.229 * p3Base[0] + 0.692 * p3Base[1] + 0.079 * p3Base[2];
                c0 = C.srgb.encode(C.clamp(p3Luma + (p3Base[0] - p3Luma) * 1.45, 0, 1));
                c1 = C.srgb.encode(C.clamp(p3Luma + (p3Base[1] - p3Luma) * 1.45, 0, 1));
                c2 = C.srgb.encode(C.clamp(p3Luma + (p3Base[2] - p3Luma) * 1.45, 0, 1));
              }
            }
            ACTIVE_FILE[i * 3] = c0;
            ACTIVE_FILE[i * 3 + 1] = c1;
            ACTIVE_FILE[i * 3 + 2] = c2;
          }
        }

        // Precompute crisp Reference truth for ACTIVE_FILE at RW x RH
        var spec = META_SPECS[fmt];
        for (var ry = 0; ry < RH; ry++) {
          for (var rx = 0; rx < RW; rx++) {
            var p = Math.floor((ry / RH) * H) * W + Math.floor((rx / RW) * W);
            var rawC = [ACTIVE_FILE[p * 3], ACTIVE_FILE[p * 3 + 1], ACTIVE_FILE[p * 3 + 2]];
            var bytes;
            if (spec.rawData) {
              bytes = rawC.map(function (v) { return Math.round(C.clamp(v, 0, 1) * 255); });
            } else if (fmt === 'png_logo' || fmt === 'exr_baked') {
              bytes = rawC.map(function (v) { return Math.round(C.clamp(v, 0, 1) * 255); });
            } else {
              var ap1Ref = SOURCES[spec.trueSource].decode(rawC);
              var refLin = spec.displayReferred
                ? C.convert(ap1Ref, 'ap1', 'rec709')
                : C.toneMap(ap1Ref, 'aces');
              bytes = srgbBytes(refLin);
            }
            var q = ry * RW + rx;
            ACTIVE_REF_BYTES[q * 3]     = bytes[0];
            ACTIVE_REF_BYTES[q * 3 + 1] = bytes[1];
            ACTIVE_REF_BYTES[q * 3 + 2] = bytes[2];
          }
        }
      }

      var demo = [
        '<div class="demo panel ocio-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive · OCIO (OpenColorIO)</div><h2>The Read node tag is a promise to the pipeline</h2></div>',
        '    <div class="demo-controls"><button class="btn" id="ocio-reset">Reset</button></div>',
        '  </div>',
        '  <div class="ocio-controls">',
        '    <div class="segmented" id="ocio-config">',
        '      <button class="seg active" data-config="studio">ACES Studio</button>',
        '      <button class="seg" data-config="cg">ACES CG</button>',
        '      <button class="seg" data-config="agx">Blender / AgX</button>',
        '    </div>',
        '    <label class="select-label">Input tag (IDT)<select id="ocio-source"></select></label>',
        '    <label class="select-label">Working space<select id="ocio-working"></select></label>',
        '    <label class="select-label">View transform<select id="ocio-view"></select></label>',
        '  </div>',
        '  <div class="ocio-banner" id="ocio-banner"></div>',
        '  <div class="ocio-layout">',
        '    <div class="ocio-main">',
        '      <div class="canvas-wrap"><canvas id="ocio-canvas"></canvas></div>',
        '      <div class="ocio-chain" id="ocio-chain"></div>',
        '      <div class="ocio-axes" id="ocio-axes"></div>',
        '    </div>',
        '    <div class="ocio-side">',
        '      <div class="panel-subtitle">Active file on disk (linked with headers below)</div>',
        '      <div class="ocio-file-pills" id="ocio-file-pills"></div>',
        '      <div class="file-truth" id="ocio-file-truth"></div>',
        '      <div class="panel-subtitle">Reference · true picture of this file</div>',
        '      <div class="canvas-wrap"><canvas id="ocio-ref"></canvas></div>',
        '      <div class="config-list" id="ocio-config-list"></div>',
        '    </div>',
        '  </div>',
        '  <div class="demo-note">Both panels share the same <b>Active file</b>. Normally, OCIO reads the file’s metadata header to pick the matching IDT; if a header is stripped or wrong below, OCIO guesses wrong until you override <b>Input tag (IDT)</b> manually above. Switching linear <b>Working spaces</b> in float leaves the image identical, while changing <b>View transform</b> swaps how highlights map to screen.</div>',
        '</div>',
        '<div class="demo panel meta-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive · Linked File Metadata Headers</div><h2>What the active file’s header tags look like on disk</h2></div>',
        '    <label class="switch"><input type="checkbox" id="meta-broken"><span class="switch-track"></span><span>Simulate missing / wrong tag</span></label>',
        '  </div>',
        '  <div class="meta-controls">',
        '    <div class="segmented" id="meta-format" role="tablist">',
        '      <button class="seg active" data-fmt="mxf_arri" role="tab" aria-selected="true">ARRI MXF (LogC3)</button>',
        '      <button class="seg" data-fmt="exr_aces" role="tab" aria-selected="false">OpenEXR (ACEScg)</button>',
        '      <button class="seg" data-fmt="mp4_sdr" role="tab" aria-selected="false">MP4 SDR (1-1-1)</button>',
        '      <button class="seg" data-fmt="mp4_hdr" role="tab" aria-selected="false">MP4 HDR10 (9-16-9)</button>',
        '      <button class="seg" data-fmt="png_icc" role="tab" aria-selected="false">PNG / JPEG (P3 ICC)</button>',
        '    </div>',
        '  </div>',
        '  <div class="meta-banner" id="meta-banner"></div>',
        '  <div class="meta-layout">',
        '    <div class="meta-header-box" id="meta-header"></div>',
        '    <div class="meta-side">',
        '      <div class="panel-subtitle">Same pixel bytes · how basic players display them</div>',
        '      <div class="meta-plates">',
        '        <div class="pipe-plate-card">',
        '          <div class="pipe-plate-head"><span>Actual scene</span><span class="badge ok">Truth</span></div>',
        '          <div class="canvas-wrap"><canvas id="meta-truth"></canvas></div>',
        '        </div>',
        '        <div class="pipe-plate-card">',
        '          <div class="pipe-plate-head"><span>Player output</span><span class="badge ok" id="meta-read-badge">Matched</span></div>',
        '          <div class="canvas-wrap"><canvas id="meta-read"></canvas></div>',
        '        </div>',
        '      </div>',
        '      <p class="meta-explain" id="meta-explain"></p>',
        '    </div>',
        '  </div>',
        '  <div class="demo-note">A <b>metadata tag</b> is just a small label attached to the file wrapper (3 CICP integers in MP4, camera header keys in MXF, CIE coordinates in OpenEXR, or an ICC profile in PNG/JPEG). Toggling <b>Simulate missing / wrong tag</b> shows what ordinary video players render—and automatically tests how OCIO above handles an untagged file until you override its Read tag manually.</div>',
        '</div>',
        '<div class="demo panel nuke-demo" id="nuke-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive · Apply in Nuke (Shot Recipes)</div><h2>From Color Lab concepts to real Nuke knobs</h2></div>',
        '    <div class="demo-controls">',
        '      <div class="segmented" id="nuke-ver" role="tablist">',
        '        <button class="seg active" data-ver="v1" role="tab" aria-selected="true">OCIO v1: aces_1.2</button>',
        '        <button class="seg" data-ver="v2" role="tab" aria-selected="false">OCIO v2: aces_1.3</button>',
        '      </div>',
        '    </div>',
        '  </div>',
        '  <div class="nuke-recipes" id="nuke-recipes" role="tablist"></div>',
        '  <div class="nuke-subrow" id="nuke-subrow"></div>',
        '  <div class="ocio-banner" id="nuke-banner"></div>',
        '  <div class="nuke-layout">',
        '    <div class="nuke-checkpoints" id="nuke-checkpoints"></div>',
        '    <div class="nuke-side">',
        '      <div class="nuke-side-head">',
        '        <span class="panel-subtitle">Synced with live OCIO canvas above</span>',
        '        <button type="button" class="mini-chip on" id="nuke-jump">Jump to top canvas ↑</button>',
        '      </div>',
        '      <div class="canvas-wrap"><canvas id="nuke-canvas"></canvas></div>',
        '      <div class="nuke-probe" id="nuke-probe"></div>',
        '    </div>',
        '  </div>',
        '</div>',
        '<div class="nuke-refs">',
        '  <details class="deep-card">',
        '    <summary><span class="deep-tag tag-set">Nuke Map</span><span class="deep-title">Nuke UI → Color Lab Map (Project Settings, Viewer, OCIOColorSpace)</span><span class="deep-mark"></span></summary>',
        '    <div class="deep-body">',
        '      <div class="nuke-ref-grid">',
        '        <div class="nuke-ref-item">',
        '          <div class="nuke-ref-k">Project Settings (S) → Color</div>',
        '          <p><code>working space</code> hosts all linear comp math. <b>ACES 1.2 quirk:</b> Nuke defaults <code>working space</code> to AP0 (<code>ACES - ACES2065-1</code>) while CG EXRs use AP1 (<code>ACES - ACEScg</code>). Most comp pipelines switch or standardize on <b>ACEScg (AP1)</b> for cleaner saturation math (Module 04). Meanwhile, <code>8-bit</code> / <code>16-bit</code> / <code>log</code> / <code>float files</code> are OCIO Role auto-guesses—and the bottom curve list (<code>SLog3</code>, <code>Cineon</code>, <code>sRGB</code>) belongs to Nuke’s legacy 1D LUT engine and is <b>ignored while OCIO is active</b>.</p>',
        '        </div>',
        '        <div class="nuke-ref-item">',
        '          <div class="nuke-ref-k">Viewer Dropdown &amp; IP Button</div>',
        '          <p>Never changes pixels in your script—it is only your monitor <b>View Transform</b>, bundling vetted <b>Tone Map (RRT) + ODT</b> pairs (<code>Display</code> + <code>View</code> in OCIO v2). Because monitors clip above 1.0, running RRT + ODT on your Viewer lets you judge HDR highlights, blurs, blooms, and edges inside DI’s film shoulder without baking into your scene-linear <code>.exr</code> for étalonage—only <b>review <code>.mov/.mp4</code> dailies</b> intentionally bake <code>CDL/LMT + RRT + ODT</code> for QuickTime/Frame.io. Pick <code>Raw</code> when inspecting data or custom <code>IP</code> looks, and <code>Log</code> for shadow/grain checks.</p>',
        '        </div>',
        '        <div class="nuke-ref-item">',
        '          <div class="nuke-ref-k">In-Graph Node Rule</div>',
        '          <p>Always convert between spaces with <b><code>OCIOColorSpace</code></b> (or <b><code>OCIOCDLTransform</code></b> inside an <code>ACEScct</code> sandwich)—<b>never Nuke’s legacy <code>Colorspace</code> node</b>, which uses older hardcoded tables that disagree with your active <code>.ocio</code> config.</p>',
        '        </div>',
        '      </div>',
        '    </div>',
        '  </details>',
        '  <details class="deep-card">',
        '    <summary><span class="deep-tag tag-fail">Decoder</span><span class="deep-title">ACES Dropdown Prefixes (v1 vs v2), Viewer Suffixes &amp; the Unpremult Halo Trap</span><span class="deep-mark"></span></summary>',
        '    <div class="deep-body">',
        '      <div class="nuke-ref-grid">',
        '        <div class="nuke-ref-item">',
        '          <div class="nuke-ref-k">v1 (aces_1.2) → v2 (aces_1.3) Names</div>',
        '          <ul class="deep-list">',
        '            <li><code>Input - ARRI - V3 LogC (EI800)...</code> → <code>ARRI LogC3 (EI800)</code> (Camera IDTs)</li>',
        '            <li><code>ACES - ACEScg</code> / <code>ACES2065-1</code> → <code>ACEScg</code> / <code>ACES2065-1</code> (Working &amp; archival EXRs)</li>',
        '            <li><code>Utility - sRGB - Texture</code> → <code>sRGB - Texture</code> (8-bit color photos, albedos)</li>',
        '            <li><code>Utility - Raw</code> → <code>Raw</code> (Non-color data passes: Z, N, UV, masks)</li>',
        '            <li><code>Output - sRGB</code> → <code>ACES 1.0 - SDR Video (sRGB - Display)</code> (Baked dailies or inverse ODT)</li>',
        '          </ul>',
        '        </div>',
        '        <div class="nuke-ref-item">',
        '          <div class="nuke-ref-k">View (Display) Brackets &amp; Edge Halo Trap</div>',
        '          <ul class="deep-list">',
        '            <li><b>Bracket anatomy:</b> The last <code>(... - Display)</code> bracket is the hardware <b>ODT</b> (e.g. <code>(sRGB - Display)</code>, <code>(Rec.1886 Rec.709 - Display)</code>, <code>(P3-D65 - Display)</code>, <code>(Rec.2100-PQ - Display)</code>). Everything before it is the <b>Tone Map (RRT)</b> (<code>ACES 1.0 - SDR Video</code>), or strips it (<code>Un-tone-mapped</code> = ODT only; <code>Raw (... - Display)</code> = bypass both).</li>',
        '            <li><b>Inner brackets = ODT modifiers:</b> <code>(D60 sim on D65)</code> / <code>(D60 sim on DCI)</code> keeps warm cinema D60 white; <code>(1000/2000/4000 nits)</code> sets HDR PQ peaks; <code>_Rec.2020 lim</code> / <code>_P3 lim</code> / <code>Rec.709 lim</code> limits gamut inside a wider display; <code>DCDM</code> = XYZ projector.</li>',
        '            <li><b>Unpremult + ACEScct (0 → 0.0729) warning:</b> In log <code>ACEScct</code>, true zero black sits at code <code>0.0729</code>, NOT <code>0.0</code>. Running <code>Unpremult</code> on soft edges divides <code>0.0729 / alpha</code> (e.g. <code>0.0729 / 0.1 = 0.729</code>), creating glowing halo fringes! Always <code>Unpremult</code>, <code>Blur</code>, <code>Merge</code>, and <code>Premult</code> in linear <code>ACEScg</code>.</li>',
        '          </ul>',
        '        </div>',
        '      </div>',
        '    </div>',
        '  </details>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var canvas = view.querySelector('#ocio-canvas');
      var refCanvas = view.querySelector('#ocio-ref');
      var nukeCanvas = view.querySelector('#nuke-canvas');
      var banner = view.querySelector('#ocio-banner');
      var chainEl = view.querySelector('#ocio-chain');
      var axesEl = view.querySelector('#ocio-axes');
      var filePillsEl = view.querySelector('#ocio-file-pills');
      var fileTruthEl = view.querySelector('#ocio-file-truth');
      var configListEl = view.querySelector('#ocio-config-list');
      var sourceSel = view.querySelector('#ocio-source');
      var workingSel = view.querySelector('#ocio-working');
      var viewSel = view.querySelector('#ocio-view');
      var configButtons = Array.prototype.slice.call(view.querySelectorAll('#ocio-config .seg'));
      var resetBtn = view.querySelector('#ocio-reset');

      var nukeVerBtns = Array.prototype.slice.call(view.querySelectorAll('#nuke-ver .seg'));
      var nukeRecipesEl = view.querySelector('#nuke-recipes');
      var nukeSubRowEl = view.querySelector('#nuke-subrow');
      var nukeBannerEl = view.querySelector('#nuke-banner');
      var nukeCheckpointsEl = view.querySelector('#nuke-checkpoints');
      var nukeProbeEl = view.querySelector('#nuke-probe');
      var nukeJumpBtn = view.querySelector('#nuke-jump');

      var metaTruthCanvas = view.querySelector('#meta-truth');
      var metaReadCanvas = view.querySelector('#meta-read');
      var metaFmtBtns = Array.prototype.slice.call(view.querySelectorAll('#meta-format .seg'));
      var metaBrokenEl = view.querySelector('#meta-broken');
      var metaBannerEl = view.querySelector('#meta-banner');
      var metaHeaderEl = view.querySelector('#meta-header');
      var metaReadBadgeEl = view.querySelector('#meta-read-badge');
      var metaExplainEl = view.querySelector('#meta-explain');

      var ctx = canvas.getContext('2d');
      var refCtx = refCanvas.getContext('2d');
      var nukeCtx = nukeCanvas.getContext('2d');
      canvas.width = W; canvas.height = H;
      refCanvas.width = RW; refCanvas.height = RH;
      nukeCanvas.width = W; nukeCanvas.height = H;
      var mainImg = ctx.createImageData(W, H);
      var refImg = refCtx.createImageData(RW, RH);

      var metaTruthCtx = metaTruthCanvas.getContext('2d');
      var metaReadCtx = metaReadCanvas.getContext('2d');
      metaTruthCanvas.width = RW; metaTruthCanvas.height = RH;
      metaReadCanvas.width = RW; metaReadCanvas.height = RH;
      var metaTruthImg = metaTruthCtx.createImageData(RW, RH);
      var metaReadImg = metaReadCtx.createImageData(RW, RH);

      var configId = 'studio';
      var metaFmt = 'mxf_arri';
      var metaBroken = false;
      var sourceId = 'logc3';
      var working = 'ap1';
      var viewId = 'aces';
      var manualOverride = false;
      var nukeVer = 'v1';
      var activeRecipe = 'arri_comp';
      var activeSub = 'default';

      filePillsEl.innerHTML = FILE_ORDER.map(function (id) {
        return '<button type="button" class="mini-chip' + (id === metaFmt ? ' on' : '') +
          '" data-fmt="' + id + '">' + esc(META_SPECS[id].pill) + '</button>';
      }).join('');
      var topFilePills = Array.prototype.slice.call(filePillsEl.querySelectorAll('button[data-fmt]'));

      function decodeWith(source, code) {
        return SOURCES[source].decode(code);
      }

      function chainToDisplay(ap1) {
        if (viewId === 'raw' && sourceId === 'raw') return ap1;
        var work = working === 'ap1' ? ap1 : C.convert(ap1, 'ap1', working);
        var viewAp1 = working === 'ap1' ? work : C.convert(work, working, 'ap1');
        if (viewId === 'raw') return C.convert(viewAp1, 'ap1', 'rec709');
        return C.toneMap(viewAp1, viewId);
      }

      function blurRowInPlace(src, dst, width, radius) {
        var inv = 1 / (2 * radius + 1);
        for (var x = 0; x < width; x++) {
          var s0 = 0, s1 = 0, s2 = 0;
          for (var dx = -radius; dx <= radius; dx++) {
            var sx = C.clamp(x + dx, 0, width - 1);
            s0 += src[sx * 3];
            s1 += src[sx * 3 + 1];
            s2 += src[sx * 3 + 2];
          }
          dst[x * 3] = s0 * inv;
          dst[x * 3 + 1] = s1 * inv;
          dst[x * 3 + 2] = s2 * inv;
        }
      }

      function renderMain() {
        var data = mainImg.data;
        var isLogoBlurStrip = (metaFmt === 'png_logo');
        for (var y = 0; y < H; y++) {
          var doBlur = isLogoBlurStrip && y >= 162 && y < 236;
          if (doBlur) {
            for (var bx = 0; bx < W; bx++) {
              var bp = y * W + bx;
              var bAp1 = decodeWith(sourceId, [ACTIVE_FILE[bp * 3], ACTIVE_FILE[bp * 3 + 1], ACTIVE_FILE[bp * 3 + 2]]);
              BLUR_ROW_A[bx * 3] = bAp1[0];
              BLUR_ROW_A[bx * 3 + 1] = bAp1[1];
              BLUR_ROW_A[bx * 3 + 2] = bAp1[2];
            }
            blurRowInPlace(BLUR_ROW_A, BLUR_ROW_B, W, 5);
            blurRowInPlace(BLUR_ROW_B, BLUR_ROW_A, W, 4);
          }
          for (var x = 0; x < W; x++) {
            var p = y * W + x;
            var ap1 = doBlur
              ? [BLUR_ROW_A[x * 3], BLUR_ROW_A[x * 3 + 1], BLUR_ROW_A[x * 3 + 2]]
              : decodeWith(sourceId, [ACTIVE_FILE[p * 3], ACTIVE_FILE[p * 3 + 1], ACTIVE_FILE[p * 3 + 2]]);
            var outLin = chainToDisplay(ap1);
            var bytes = viewId === 'raw'
              ? outLin.map(function (v) { return Math.round(C.clamp(v, 0, 1) * 255); })
              : srgbBytes(outLin);
            data[p * 4] = bytes[0];
            data[p * 4 + 1] = bytes[1];
            data[p * 4 + 2] = bytes[2];
            data[p * 4 + 3] = 255;
          }
        }
        ctx.putImageData(mainImg, 0, 0);
        nukeCtx.putImageData(mainImg, 0, 0);
      }

      function renderReference() {
        var data = refImg.data;
        for (var i = 0; i < RW * RH; i++) {
          data[i * 4]     = ACTIVE_REF_BYTES[i * 3];
          data[i * 4 + 1] = ACTIVE_REF_BYTES[i * 3 + 1];
          data[i * 4 + 2] = ACTIVE_REF_BYTES[i * 3 + 2];
          data[i * 4 + 3] = 255;
        }
        refCtx.putImageData(refImg, 0, 0);
      }

      function isCorrect() {
        var trueSrc = META_SPECS[metaFmt].trueSource;
        return sourceId === trueSrc && CONFIGS[configId].sources.indexOf(trueSrc) >= 0;
      }

      function updateBanner() {
        var spec = META_SPECS[metaFmt];
        var cfg = CONFIGS[configId];
        var hasTrue = cfg.sources.indexOf(spec.trueSource) >= 0;
        if (isCorrect()) {
          banner.className = 'ocio-banner ok';
          if (metaBroken) {
            banner.innerHTML = '<b>Read node override rescued the file!</b> Even though ' + esc(spec.file) +
              '’s header is broken/missing, manually picking <b>' + esc(SOURCES[sourceId].short) +
              '</b> as the Input tag decodes it accurately.';
          } else {
            banner.innerHTML = '<b>Input tag matches ' + esc(spec.file) + '.</b> ' +
              esc(cfg.label) + ' decodes ' + esc(SOURCES[sourceId].short) + ' into ' + esc(WORKING[working].short) +
              ' and renders via ' + esc(VIEWS[viewId].short) + '.';
          }
        } else if (!hasTrue) {
          banner.className = 'ocio-banner warn';
          banner.innerHTML = '<b>' + esc(cfg.label) + ' lacks ' + esc(SOURCES[spec.trueSource].short) + '.</b> ' +
            esc(spec.file) + ' is being misread as <b>' + esc(SOURCES[sourceId].label) +
            '</b>. Switch back to ACES Studio to restore the exact IDT.';
        } else if (metaBroken) {
          banner.className = 'ocio-banner warn';
          banner.innerHTML = '<b>Broken file header fooled OCIO!</b> ' + esc(spec.file) +
            '’s header was stripped/mislabeled, so OCIO defaulted to <b>' + esc(SOURCES[sourceId].label) +
            '</b>. Change Input tag (IDT) above to <b>' + esc(SOURCES[spec.trueSource].short) + '</b> (or fix the header below).';
        } else {
          banner.className = 'ocio-banner warn';
          banner.innerHTML = '<b>Input tag mismatch.</b> ' + esc(spec.file) + ' is actually ' +
            esc(SOURCES[spec.trueSource].short) + ', but the Read node promises <b>' +
            esc(SOURCES[sourceId].label) + '</b>. Applying the wrong IDT distorts contrast and color.';
        }
      }

      function updateFileTruth() {
        var spec = META_SPECS[metaFmt];
        fileTruthEl.innerHTML =
          '<span class="badge ' + (metaBroken ? 'warn' : 'ok') + '">' +
          esc(spec.file + ' · ' + (metaBroken ? 'header broken!' : spec.badge)) + '</span>' +
          '<p>' + spec.truthDesc + '</p>';
      }

      function updateChain() {
        var chips = [
          '<span class="chain-chip ' + (isCorrect() ? '' : 'warn') + '">Read: ' + esc(SOURCES[sourceId].short) + '</span>',
          '<span class="chain-arrow">→</span>',
          '<span class="chain-chip">' + esc(WORKING[working].short) + '</span>',
          '<span class="chain-arrow">→</span>',
          '<span class="chain-chip">' + esc(VIEWS[viewId].short) + '</span>',
          '<span class="chain-arrow">→</span>',
          '<span class="chain-chip">sRGB display</span>'
        ];
        chainEl.innerHTML = chips.join('');

        var src = SOURCES[sourceId];
        var workLabel = WORKING[working].short;
        var axis2Str = sourceId === 'raw'
          ? src.axis2
          : (src.gamut === 'AP1' && working === 'ap1') || (src.gamut === 'AP0' && working === 'ap0') || (src.gamut === 'Rec.709' && working === 'rec709') || (src.gamut === 'DCI-P3' && working === 'p3')
            ? 'None (already ' + workLabel + '!)'
            : src.axis2 + ' → ' + workLabel;
        axesEl.innerHTML =
          '<div><span>IDT Axis 1 · Transfer Curve</span><b>' + esc(src.axis1) + '</b></div>' +
          '<div><span>IDT Axis 2 · Gamut Matrix</span><b>' + esc(axis2Str) + '</b></div>';
      }

      function updateConfigList() {
        var cfg = CONFIGS[configId];
        var chips = cfg.sources.map(function (id) {
          return '<span class="mini-chip ' + (id === sourceId ? 'on' : '') + '">' + esc(SOURCES[id].short) + '</span>';
        }).join('');
        var rolesHtml = Object.keys(cfg.roles).map(function (role) {
          return '<span>' + esc(role) + '</span><b>' + esc(cfg.roles[role]) + '</b>';
        }).join('');
        configListEl.innerHTML =
          '<div class="config-line"><b>' + esc(cfg.label) + '</b></div>' +
          '<div class="config-chips">' + chips + '</div>' +
          '<div class="config-line muted">' + esc(cfg.note) + '</div>' +
          '<div class="config-line muted">' + cfg.working.length + ' working spaces · ' + cfg.views.length + ' display views · OCIO Roles:</div>' +
          '<div class="config-roles">' + rolesHtml + '</div>';
      }

      function syncSourceToFileAndConfig() {
        var spec = META_SPECS[metaFmt];
        var cfg = CONFIGS[configId];
        var target = metaBroken ? spec.brokenGuess : spec.trueSource;
        if (cfg.sources.indexOf(target) >= 0) {
          sourceId = target;
        } else {
          sourceId = cfg.sources.indexOf(spec.brokenGuess) >= 0 ? spec.brokenGuess : cfg.sources[0];
        }
        if (cfg.views.indexOf(spec.preferredView) >= 0) {
          viewId = spec.preferredView;
        } else {
          viewId = cfg.defaultView;
        }
      }

      function refreshSelects() {
        var cfg = CONFIGS[configId];
        sourceSel.innerHTML = cfg.sources.map(function (id) {
          return '<option value="' + id + '">' + esc(SOURCES[id].label) + '</option>';
        }).join('');
        if (cfg.sources.indexOf(sourceId) < 0) sourceId = cfg.sources[0];
        sourceSel.value = sourceId;

        workingSel.innerHTML = cfg.working.map(function (id) {
          return '<option value="' + id + '">' + esc(WORKING[id].label) + '</option>';
        }).join('');
        if (cfg.working.indexOf(working) < 0) working = cfg.defaultWorking;
        workingSel.value = working;

        viewSel.innerHTML = cfg.views.map(function (id) {
          return '<option value="' + id + '">' + esc(VIEWS[id].label) + '</option>';
        }).join('');
        if (cfg.views.indexOf(viewId) < 0) viewId = cfg.defaultView;
        viewSel.value = viewId;
      }

      function renderMetaView() {
        var spec = META_SPECS[metaFmt];

        metaBannerEl.className = 'meta-banner ' + (metaBroken ? 'warn' : 'ok');
        metaBannerEl.innerHTML = metaBroken ? spec.badBanner : spec.okBanner;

        metaReadBadgeEl.className = 'badge ' + (metaBroken ? 'warn' : 'ok');
        metaReadBadgeEl.textContent = metaBroken ? 'Broken tag' : 'Matched';
        metaExplainEl.textContent = metaBroken ? spec.explainBad : spec.explainOk;

        var rowsHtml = spec.rows.map(function (r) {
          var isWarn = metaBroken && r.warn;
          return '<div class="meta-row' + (isWarn ? ' is-warn' : '') + '">' +
            '<div class="meta-key">' + esc(r.key) + '</div>' +
            '<div class="meta-val">' + esc(metaBroken ? r.bad : r.ok) + '</div>' +
            '<div class="meta-meaning">' + esc(r.note) + '</div>' +
          '</div>';
        }).join('');

        metaHeaderEl.innerHTML =
          '<div class="meta-file-bar">' +
          '  <span>' + esc(spec.file) + '</span>' +
          '  <span class="meta-file-kind">' + esc(spec.kind) + '</span>' +
          '</div>' +
          '<div class="meta-rows">' + rowsHtml + '</div>' +
          '<div class="meta-payload-note">' + esc(spec.payload) + '</div>';

        var tData = metaTruthImg.data;
        var rData = metaReadImg.data;

        for (var i = 0; i < RW * RH; i++) {
          tData[i * 4]     = ACTIVE_REF_BYTES[i * 3];
          tData[i * 4 + 1] = ACTIVE_REF_BYTES[i * 3 + 1];
          tData[i * 4 + 2] = ACTIVE_REF_BYTES[i * 3 + 2];
          tData[i * 4 + 3] = 255;

          var readOut;
          if (!metaBroken) {
            readOut = [ACTIVE_REF_BYTES[i * 3], ACTIVE_REF_BYTES[i * 3 + 1], ACTIVE_REF_BYTES[i * 3 + 2]];
          } else {
            var p = Math.floor((Math.floor(i / RW) / RH) * H) * W + Math.floor(((i % RW) / RW) * W);
            var code = [ACTIVE_FILE[p * 3], ACTIVE_FILE[p * 3 + 1], ACTIVE_FILE[p * 3 + 2]];
            if (metaFmt === 'mp4_sdr') {
              var lift = function (v) { return Math.pow(C.clamp(v, 0, 1), 1.96 / 2.2); };
              readOut = [
                Math.round(C.clamp(lift(code[0]) * 0.98 + lift(code[1]) * 0.02, 0, 1) * 255),
                Math.round(C.clamp(lift(code[1]) * 0.97 + lift(code[2]) * 0.03, 0, 1) * 255),
                Math.round(C.clamp(lift(code[2]) * 0.96, 0, 1) * 255)
              ];
            } else if (metaFmt === 'mp4_hdr') {
              readOut = code.map(function (v) { return Math.round(C.clamp(v, 0, 1) * 255); });
            } else if (metaFmt === 'png_icc') {
              readOut = code.map(function (v) { return Math.round(C.clamp(v, 0, 1) * 255); });
            } else if (metaFmt === 'png_logo') {
              readOut = srgbBytes(C.toneMap(SOURCES.srgb.decode(code), 'aces'));
            } else if (metaFmt === 'data_pass') {
              readOut = code.map(function (v) { return Math.round(C.srgb.decode(C.clamp(v, 0, 1)) * 255); });
            } else if (metaFmt === 'exr_baked') {
              readOut = srgbBytes(C.toneMap(code, 'aces'));
            } else if (metaFmt === 'mxf_arri') {
              readOut = srgbBytes(C.toneMap(SOURCES.srgb.decode(code), 'aces'));
            } else {
              // exr_aces raw linear without chromaticities/view
              readOut = code.map(function (v) { return Math.round(C.clamp(v, 0, 1) * 255); });
            }
          }

          rData[i * 4] = readOut[0];
          rData[i * 4 + 1] = readOut[1];
          rData[i * 4 + 2] = readOut[2];
          rData[i * 4 + 3] = 255;
        }

        metaTruthCtx.putImageData(metaTruthImg, 0, 0);
        metaReadCtx.putImageData(metaReadImg, 0, 0);
      }

      function syncFilePillHighlight() {
        topFilePills.forEach(function (x) {
          x.classList.toggle('on', x.dataset.fmt === metaFmt);
        });
        metaFmtBtns.forEach(function (x) {
          var on = x.dataset.fmt === metaFmt;
          x.classList.toggle('active', on);
          x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
      }

      var NUKE_ORDER = ['arri_comp', 'png_logo', 'default_trap', 'data_pass', 'baked_exr'];
      var NUKE_RECIPES = {
        arri_comp: {
          pill: '1 · ARRI Plate + CG EXR',
          defaultSub: 'valid',
          subs: {
            valid: {
              label: 'Valid Studio Comp',
              fmt: 'mxf_arri', configId: 'studio', sourceId: 'logc3', working: 'ap1', viewId: 'aces', broken: false,
              ok: true,
              banner: '<b>Clean scene-linear ACES comp:</b> Both the ARRI camera plate (LogC3) and CG EXR renders (ACEScg) meet cleanly inside linear <b>ACEScg</b> before viewing via <b>sRGB (ACES)</b>.',
              steps: {
                v1: [
                  { k: 'Project Settings', val: 'OCIO · aces_1.2 · working: ACES - ACEScg', warn: false, note: 'Bundled aces_1.2 defaults working space to AP0 (ACES2065-1)—switch to ACEScg (AP1) for comp & CG math.' },
                  { k: 'Read > colorspace', val: 'Input - ARRI - V3 LogC (EI800) - Wide Gamut', warn: false, note: 'CG EXR passes use ACES - ACEScg; companion DI EXRs arrive in ACES - ACES2065-1.' },
                  { k: 'Viewer', val: 'sRGB (ACES)', warn: false, note: 'Applies ACES RRT+ODT preview to your computer monitor without altering comp pixels.' },
                  { k: 'Write > colorspace', val: 'ACES - ACES2065-1 (or ACES - ACEScg)', warn: false, note: 'Export half-float EXRs back to DI in AP0/AP1 linear. Save Output - sRGB only for .mov dailies.' }
                ],
                v2: [
                  { k: 'Project Settings', val: 'OCIO v2 · studio-v1.3 · working: ACEScg', warn: false, note: 'OCIO v2 configs name spaces directly without long Input/Utility prefixes.' },
                  { k: 'Read > colorspace', val: 'ARRI LogC3 (EI800) + ACEScg (EXRs)', warn: false, note: 'Explicit camera IDT un-logs AWG3 footage directly into ACEScg working space.' },
                  { k: 'Viewer', val: 'ACES 1.0 - SDR Video (sRGB - Display)', warn: false, note: 'In OCIO v2 View (Display) syntax: ACES 1.0 - SDR Video = Tone Map (RRT), (sRGB - Display) = hardware ODT.' },
                  { k: 'Write > colorspace', val: 'ACES2065-1 (Archive EXR) / ACEScg', warn: false, note: 'Keep EXRs scene-linear and uncompressed-tone; write Review .mov under sRGB - Display.' }
                ]
              }
            }
          }
        },
        png_logo: {
          pill: '2 · PNG Logo: Texture vs Out-sRGB',
          defaultSub: 'tex',
          subs: {
            tex: {
              label: 'Utility - sRGB - Texture (White → 0.81)',
              fmt: 'png_logo', configId: 'studio', sourceId: 'srgb', working: 'ap1', viewId: 'aces', broken: false,
              ok: false,
              banner: '<b>Utility - sRGB - Texture:</b> Linear white stays at <b>1.00</b>, so the bottom blur feather stays clean—but the ACES Viewer rolls 1.0 white down into light gray (<b>~0.81</b>).',
              steps: {
                v1: [
                  { k: 'Project Settings', val: 'OCIO · aces_1.2 · working: ACES - ACEScg', warn: false, note: '8-bit files role defaults to matte_paint (Utility - sRGB - Texture).' },
                  { k: 'Read > colorspace', val: 'Utility - sRGB - Texture', warn: true, note: 'Maps [1,1,1] sRGB white → 1.00 linear. Ideal for 3D diffuse textures & painted patches; too dark for bright UI titles.' },
                  { k: 'Viewer', val: 'sRGB (ACES)', warn: false, note: 'Filmic RRT compresses linear 1.0 down to display ~0.81 (206/255) on screen.' },
                  { k: 'Write > colorspace', val: 'ACES - ACES2065-1 (EXR) / Output - sRGB (.mov)', warn: false, note: 'Grade brightness up in comp (Multiply ~3–4×) if the white graphic should pop like a light source.' }
                ],
                v2: [
                  { k: 'Project Settings', val: 'OCIO v2 · studio-v1.3 · working: ACEScg', warn: false, note: 'Display-encoded textures map cleanly into scene-linear range [0..1].' },
                  { k: 'Read > colorspace', val: 'sRGB - Texture', warn: true, note: 'Applies inverse sRGB + Rec.709→AP1 matrix only (no Inverse RRT), landing white at 1.00 linear.' },
                  { k: 'Viewer', val: 'ACES 1.0 - SDR Video (sRGB - Display)', warn: false, note: 'Same ~0.81 roll-off; blurs & glowing edges remain mathematically mild (0..1).' },
                  { k: 'Write > colorspace', val: 'ACES2065-1 (EXR) / ACES 1.0 - SDR Video (.mov)', warn: false, note: 'Zero edge halo surprises because working white never exceeds 1.0.' }
                ]
              }
            },
            out: {
              label: 'Output - sRGB (White → 16.29 · Blur bloom!)',
              fmt: 'png_logo', configId: 'studio', sourceId: 'out_srgb', working: 'ap1', viewId: 'aces', broken: false,
              ok: true,
              banner: '<b>Output - sRGB (Inverse RRT+ODT):</b> Restores pure white (<b>~1.00</b> on screen), but rockets working white to <b>~16.29</b> linear! Look at the bottom blur reticle blooming fat.',
              steps: {
                v1: [
                  { k: 'Project Settings', val: 'OCIO · aces_1.2 · working: ACES - ACEScg', warn: false, note: 'Comp runs in scene-linear AP1 where 18% gray = 0.18 and SDR monitor white = ~16.29.' },
                  { k: 'Read > colorspace', val: 'Output - sRGB (Inverse RRT+ODT)', warn: true, note: 'Exact inverse match to screen—but NEVER Blur, Defocus, or Premult un-clamped 16.29 graphics without masking/clamping!' },
                  { k: 'Viewer', val: 'sRGB (ACES)', warn: false, note: 'Forward RRT cancels Inverse RRT cleanly back to ~1.00 white.' },
                  { k: 'Write > colorspace', val: 'Clamp highlights or composite pre-RRT carefully', warn: false, note: 'In production, logos are often graded cleanly via Texture + Grade/Gain, or held-out carefully.' }
                ],
                v2: [
                  { k: 'Project Settings', val: 'OCIO v2 · studio-v1.3 · working: ACEScg', warn: false, note: 'In OCIO v2, inverting a Display/View pair pulls display white to ~16.29.' },
                  { k: 'Read > colorspace', val: 'ACES 1.0 - SDR Video (sRGB - Display) (Inv)', warn: true, note: 'Matches graphic whites 1:1 on Viewer; avoid filtering/glowing 16.29 pixels next to blacks.' },
                  { k: 'Viewer', val: 'ACES 1.0 - SDR Video (sRGB - Display)', warn: false, note: 'Exact round-trip back to pure white (1.00) on flat crisp pixels.' },
                  { k: 'Write > colorspace', val: 'ACES2065-1 (EXR) / sRGB - Display (.mov)', warn: false, note: 'Compare the crisp emblem vs the blown-out blur strip right on the live canvas.' }
                ]
              }
            }
          }
        },
        default_trap: {
          pill: '3 · 16-bit / Log default Trap',
          defaultSub: 'adx',
          subs: {
            adx: {
              label: 'Log file → Input - ADX10 (Film trap)',
              fmt: 'mxf_arri', configId: 'studio', sourceId: 'adx10', working: 'ap1', viewId: 'aces', broken: true,
              ok: false,
              banner: '<b>Log default trap (`Input - ADX - ADX10`)!</b> Leaving an untagged log clip on <code>default</code> makes Nuke read ARRI LogC3 using Kodak film printing density—crunching blacks and skewing dye hues.',
              steps: {
                v1: [
                  { k: 'Project Settings', val: 'log files: compositing_log (Input - ADX - ADX10)', warn: true, note: 'aces_1.2 maps the log role to 10-bit Cineon/ADX film scans—wrong for ARRI/Sony/RED digital cameras!' },
                  { k: 'Read > colorspace', val: 'default (auto-picked Input - ADX - ADX10!)', warn: true, note: 'Applies film Dmin (95/1023) & 0.6 printing-density gamma to LogC3 integers.' },
                  { k: 'Viewer', val: 'sRGB (ACES)', warn: false, note: 'Viewer shows heavy contrast crush + yellow/warm shift baked by the wrong Read tag.' },
                  { k: 'Write > colorspace', val: 'BROKEN UPSTREAM — Fix Read IDT first!', warn: true, note: 'Switch Read > colorspace explicitly to Input - ARRI - V3 LogC (EI800) - Wide Gamut.' }
                ],
                v2: [
                  { k: 'Project Settings', val: 'compositing_log role → ADX10', warn: true, note: 'Untagged log assets can still silently trigger film ADX10 unless you override Read.' },
                  { k: 'Read > colorspace', val: 'default → ADX10 (WRONG for ARRI!)', warn: true, note: 'Digital camera logs (LogC3, LogC4, S-Log3) each need their exact camera IDT.' },
                  { k: 'Viewer', val: 'ACES 1.0 - SDR Video (sRGB - Display)', warn: false, note: 'Compare healthy ARRI plate on the Reference thumbnail vs corrupted main canvas.' },
                  { k: 'Write > colorspace', val: 'Override Read → ARRI LogC3 (EI800)', warn: true, note: 'Click the “Rescued: Honest LogC3” pill above to verify the instant fix.' }
                ]
              }
            },
            cc: {
              label: '16-bit PNG/TIF → ACEScc (Log trap)',
              fmt: 'png_logo', configId: 'studio', sourceId: 'acescc', working: 'ap1', viewId: 'aces', broken: true,
              ok: false,
              banner: '<b>16-bit default trap (`ACES - ACEScc`)!</b> Look at Nuke Screenshot 1: untagged <code>16-bit files</code> default to <code>texture_paint (ACES - ACEScc)</code>—blasting white 1.0 to <b>222.86</b> linear and crushing shadows!',
              steps: {
                v1: [
                  { k: 'Project Settings', val: '16-bit files: texture_paint (ACES - ACEScc)', warn: true, note: 'In Screenshot 1, aces_1.2 points 16-bit files to ACEScc log curve—trapping 16-bit sRGB PNG/TIFF assets!' },
                  { k: 'Read > colorspace', val: 'default (auto-picked ACES - ACEScc!)', warn: true, note: '2^(17.52 * 1.0 - 9.72) launches 16-bit white to 222.86 and crushes grays black.' },
                  { k: 'Viewer', val: 'sRGB (ACES)', warn: false, note: 'Logo shadows slam near black while midtones go hyper-contrasty.' },
                  { k: 'Write > colorspace', val: 'Change Read to Utility - sRGB - Texture', warn: true, note: 'Or set Project Settings → 16-bit files → Utility - sRGB - Texture if most 16-bit inputs are sRGB/Rec.709.' }
                ],
                v2: [
                  { k: 'Project Settings', val: 'texture_paint role → ACEScc / sRGB', warn: true, note: 'Always check what 16-bit TIFFs/PNGs land on inside your studio config.' },
                  { k: 'Read > colorspace', val: 'default → ACEScc (WRONG for sRGB TIF/PNG)', warn: true, note: 'Switch Read explicitly to sRGB - Texture (or Lin Rec.709 if rendered linear float).' },
                  { k: 'Viewer', val: 'ACES 1.0 - SDR Video (sRGB - Display)', warn: false, note: 'Unnatural log-curve crush reveals the 16-bit default bug at a glance.' },
                  { k: 'Write > colorspace', val: 'Explicitly tag Read on every 16-bit import', warn: true, note: 'Never leave 16-bit PNG/TIF files on default.' }
                ]
              }
            },
            fix: {
              label: 'Fixed: Explicit ARRI LogC3 IDT',
              fmt: 'mxf_arri', configId: 'studio', sourceId: 'logc3', working: 'ap1', viewId: 'aces', broken: false,
              ok: true,
              banner: '<b>Rescued by explicit Read IDT:</b> Ignoring Nuke’s <code>default</code> fallback and picking <b>Input - ARRI - V3 LogC</b> matches Reference 1:1.',
              steps: {
                v1: [
                  { k: 'Project Settings', val: 'OCIO · aces_1.2 · working: ACES - ACEScg', warn: false, note: 'Keep Project defaults predictable, then verify each Read node.' },
                  { k: 'Read > colorspace', val: 'Input - ARRI - V3 LogC (EI800) - Wide Gamut', warn: false, note: 'Replaces ADX10 fallback with exact AWG3 → AP1 matrix and LogC3 linearization.' },
                  { k: 'Viewer', val: 'sRGB (ACES)', warn: false, note: 'Skin, highlights, and deep shadows return cleanly to natural contrast.' },
                  { k: 'Write > colorspace', val: 'ACES - ACES2065-1 (EXR) / Output - sRGB (.mov)', warn: false, note: 'Pipeline math is accurate end to end.' }
                ],
                v2: [
                  { k: 'Project Settings', val: 'OCIO v2 · studio-v1.3 · working: ACEScg', warn: false, note: 'Working space ACEScg (AP1).' },
                  { k: 'Read > colorspace', val: 'ARRI LogC3 (EI800)', warn: false, note: 'Exact IDT overrides the default role safely.' },
                  { k: 'Viewer', val: 'ACES 1.0 - SDR Video (sRGB - Display)', warn: false, note: 'Zero contrast crunch or dye cast.' },
                  { k: 'Write > colorspace', val: 'ACES2065-1 / ACEScg', warn: false, note: 'Ready for downstream finishing.' }
                ]
              }
            }
          }
        },
        data_pass: {
          pill: '4 · Data Pass (Z / Normal) without Raw',
          defaultSub: 'broken',
          subs: {
            broken: {
              label: 'Broken: Color LUT (sRGB) on Z / Normal',
              fmt: 'data_pass', configId: 'studio', sourceId: 'srgb', working: 'ap1', viewId: 'aces', broken: true,
              ok: false,
              banner: '<b>Z-Depth &amp; Normals corrupted!</b> Without <code>Utility - Raw</code> (or <code>raw data</code>), gamma (^2.2) bends midpoint depth <b>0.500 → 0.214</b> and gamut matrices twist Normal XYZ directions!',
              steps: {
                v1: [
                  { k: 'Project Settings', val: 'OCIO · aces_1.2 · float: ACEScg / 8-bit: sRGB', warn: false, note: 'Never let depth, UV, normal, ID, or matte EXRs inherit color curves or matrices!' },
                  { k: 'Read > colorspace', val: 'Utility - sRGB - Texture (or ACEScg on AP0 comp)', warn: true, note: 'Applies ^2.2 EOTF + 709→AP1 matrix to non-color coordinates—shifting ZDefocus focal planes and relight normals.' },
                  { k: 'Viewer', val: 'sRGB (ACES)', warn: true, note: 'Viewing Z/Normals under ACES RRT hides clipping & bends apparent ramps.' },
                  { k: 'Write > colorspace', val: 'DATA CORRUPTED — Set Read to Utility - Raw!', warn: true, note: 'Flip the toggle above to “Fixed: Utility - Raw” and watch Z snap back from 0.214 → 0.500.' }
                ],
                v2: [
                  { k: 'Project Settings', val: 'OCIO v2 · data role → Raw', warn: false, note: 'Non-color AOVs must use the data / Raw role exclusively.' },
                  { k: 'Read > colorspace', val: 'sRGB - Texture / wrong gamut (BROKEN!)', warn: true, note: 'Any matrix conversion between Rec.709, AP1, and AP0 rotates (Nx, Ny, Nz) surface vectors!' },
                  { k: 'Viewer', val: 'ACES 1.0 - SDR Video (sRGB - Display) (BROKEN for QC)', warn: true, note: 'Use Raw (sRGB - Display) view when checking utility AOV numeric gradients.' },
                  { k: 'Write > colorspace', val: 'Switch Read → Raw (or raw data checkbox)', warn: true, note: 'Click the Fixed toggle above to restore bit-exact coordinates.' }
                ]
              }
            },
            raw: {
              label: 'Fixed: Utility - Raw + Raw Viewer',
              fmt: 'data_pass', configId: 'studio', sourceId: 'raw', working: 'ap1', viewId: 'raw', broken: false,
              ok: true,
              banner: '<b>Utility - Raw keeps exact numbers:</b> Z = <b>0.500</b> arrives at <b>0.500</b> and World Normal vectors pass straight through with zero gamma or primary rotation.',
              steps: {
                v1: [
                  { k: 'Project Settings', val: 'OCIO · aces_1.2 · data role: Utility - Raw', warn: false, note: 'Marks utility buffers exempt from working-space conversion.' },
                  { k: 'Read > colorspace', val: 'Utility - Raw (or check raw data box)', warn: false, note: 'Bit-exact pass-through: depth, motion vectors, UVs, and normals stay numerically pure.' },
                  { k: 'Viewer', val: 'Raw (ACES)', warn: false, note: 'Bypass Viewer tone curve and sRGB gamma when visually QCing linear alphas/depth.' },
                  { k: 'Write > colorspace', val: 'Utility - Raw (if exporting utility passes)', warn: false, note: 'Zero color math applied on Write.' }
                ],
                v2: [
                  { k: 'Project Settings', val: 'OCIO v2 · studio-v1.3 · data: Raw', warn: false, note: 'data role resolves cleanly to Raw.' },
                  { k: 'Read > colorspace', val: 'Raw (or raw data checkbox)', warn: false, note: 'Disables both transfer function and primary matrices on Read.' },
                  { k: 'Viewer', val: 'Raw (sRGB - Display)', warn: false, note: 'Bypasses both tone map and sRGB curve—shows raw numbers directly on screen.' },
                  { k: 'Write > colorspace', val: 'Raw (32-bit float EXR for Z / Vector)', warn: false, note: 'Always export Z-depth/UVs in 32-bit float, never 16-bit/8-bit.' }
                ]
              }
            }
          }
        },
        baked_exr: {
          pill: '5 · Baked Output-sRGB EXR vs MOV',
          defaultSub: 'broken',
          subs: {
            broken: {
              label: 'Broken EXR (Output - sRGB baked in EXR)',
              fmt: 'exr_baked', configId: 'studio', sourceId: 'acescg', working: 'ap1', viewId: 'aces', broken: true,
              ok: false,
              banner: '<b>Broken VFX EXR Delivery!</b> Someone set Write > <code>Output - sRGB</code> on an <code>.exr</code> export. Now every OCIO app reading it via <code>float files</code> (<code>ACEScg</code>) applies ACES RRT+sRGB <b>twice</b>, flattening whites down to <b>~0.81</b>!',
              steps: {
                v1: [
                  { k: 'Project Settings', val: 'float files: scene_linear (ACES - ACEScg)', warn: false, note: 'Every VFX studio expects .exr files to contain scene-linear AP1 or AP0 data.' },
                  { k: 'Read > colorspace', val: 'ACES - ACEScg (assumes linear EXR!)', warn: true, note: 'Because the EXR file already baked Output - sRGB, reading it as linear double-tone-maps the frame!' },
                  { k: 'Viewer', val: 'sRGB (ACES)', warn: false, note: 'White 1.0 compresses again down to ~0.81 gray, and HDR highlight details > 1.0 were destroyed forever.' },
                  { k: 'Write > colorspace (Fix)', val: 'ACES - ACES2065-1 (EXR) — NEVER Output - sRGB!', warn: true, note: 'Keep EXR deliveries scene-linear. Save Output - sRGB strictly for QuickTime .mov/.mp4 client dailies.' }
                ],
                v2: [
                  { k: 'Project Settings', val: 'float files → ACEScg / ACES2065-1', warn: false, note: 'OpenEXR always signals linear scene data across apps.' },
                  { k: 'Read > colorspace', val: 'ACEScg (reads double-baked EXR wrong)', warn: true, note: 'Double-RRT crushes blacks & highlights; linear compositing nodes (Blur/Defocus/Grade) break.' },
                  { k: 'Viewer', val: 'ACES 1.0 - SDR Video (sRGB - Display)', warn: false, note: 'Look at the clipped dull white window compared against the Reference preview.' },
                  { k: 'Write > colorspace (Fix)', val: 'ACES2065-1 (or ACEScg) for EXR plates', warn: true, note: 'Flip toggle above to compare valid QuickTime .mov daily export.' }
                ]
              }
            },
            mov: {
              label: 'Valid QuickTime .mov Daily (Output - sRGB)',
              fmt: 'mp4_sdr', configId: 'studio', sourceId: 'srgb_tv', working: 'ap1', viewId: 'clip', broken: false,
              ok: true,
              banner: '<b>Valid Daily Delivery:</b> QuickTime, Frame.io, and Slack don’t run ACES Viewers—so baking <b>Output - sRGB</b> (or Rec.709 1-1-1) on a <code>.mov/.mp4</code> daily makes clients see exactly what was in your Nuke Viewer!',
              steps: {
                v1: [
                  { k: 'Project Settings', val: 'OCIO · aces_1.2 · working: ACES - ACEScg', warn: false, note: 'Internal comp stays linear; only the outbound daily Write node bakes display tones.' },
                  { k: 'Read > colorspace', val: 'N/A (or Rec.709 / sRGB if QCing the .mov)', warn: false, note: 'Note: when reading your own rendered .mov back in Nuke under sRGB (ACES), use Output - sRGB (not Texture) to check 1:1 match!' },
                  { k: 'Viewer', val: 'Un-tone-mapped (for web player comparison)', warn: false, note: 'Video players show 1-1-1 Rec.709 / sRGB directly with no second ACES RRT.' },
                  { k: 'Write > colorspace', val: 'Output - sRGB (or Output - Rec.709 for .mov)', warn: false, note: 'Intentional display bake ONLY for review QuickTimes/MP4s—never for comp EXRs!' }
                ],
                v2: [
                  { k: 'Project Settings', val: 'OCIO v2 · studio-v1.3 · working: ACEScg', warn: false, note: 'Comp stays scene-referred ACEScg throughout all nodes.' },
                  { k: 'Read > colorspace', val: 'Rec.709 / sRGB Display (QC daily readback)', warn: false, note: 'Match quicktime players (1-1-1 CICP tags, TV range 16–235).' },
                  { k: 'Viewer', val: 'Un-tone-mapped (sRGB - Display) (matches QuickTime)', warn: false, note: 'Un-tone-mapped keeps the sRGB Display ODT while skipping a second tone map.' },
                  { k: 'Write > colorspace', val: 'sRGB - Display · View: ACES 1.0 - SDR Video', warn: false, note: 'OCIO v2 Write bakes Display+View cleanly into ProRes/H.264 review movies.' }
                ]
              }
            }
          }
        }
      };

      nukeRecipesEl.innerHTML = NUKE_ORDER.map(function (id) {
        return '<button type="button" class="mini-chip' + (id === activeRecipe ? ' on' : '') +
          '" data-recipe="' + id + '">' + esc(NUKE_RECIPES[id].pill) + '</button>';
      }).join('');
      var nukeRecipeBtns = Array.prototype.slice.call(nukeRecipesEl.querySelectorAll('button[data-recipe]'));

      function computeNukeProbe() {
        if (metaFmt === 'data_pass') {
          var zOut = decodeWith(sourceId, [0.5, 0.5, 0.5]);
          var nOut = decodeWith(sourceId, [0.5, 0.5, 1.0]);
          var zErr = Math.abs(zOut[0] - 0.5) > 0.005;
          return [
            '<div><span>Disk Z-Depth 0.500 → Working Z</span><b class="' + (zErr ? 'warn' : 'ok') + '">' + zOut[0].toFixed(3) + (zErr ? ' (warped!)' : ' (exact!)') + '</b></div>',
            '<div><span>Disk Normal (0.50, 0.50, 1.00) → Working</span><b class="' + (zErr ? 'warn' : 'ok') + '">(' + nOut.map(function (v) { return v.toFixed(2); }).join(', ') + ')</b></div>'
          ].join('');
        }
        var sampleDisk = metaFmt === 'png_logo' ? [1.0, 1.0, 1.0]
          : metaFmt === 'mxf_arri' ? [0.391, 0.391, 0.391]
          : [0.18, 0.18, 0.18];
        var label = metaFmt === 'png_logo' ? 'White [1.00]'
          : metaFmt === 'mxf_arri' ? 'LogC3 Gray [0.391]'
          : metaFmt === 'exr_baked' ? 'Baked White [1.00]'
          : 'Sample';
        var lin = decodeWith(sourceId, sampleDisk);
        var disp = chainToDisplay(lin);
        var vDisp = viewId === 'raw' ? disp[0] : C.srgb.encode(C.clamp(disp[0], 0, 1));
        return [
          '<div><span>Disk ' + esc(label) + ' → Linear AP1</span><b>' + lin.map(function (v) { return v.toFixed(2); }).join(', ') + '</b></div>',
          '<div><span>Viewer (' + esc(VIEWS[viewId].short) + ') sRGB</span><b>' + vDisp.toFixed(2) + ' (' + Math.round(C.clamp(vDisp, 0, 1) * 255) + '/255)</b></div>'
        ].join('');
      }

      function updateNukeUI() {
        nukeRecipeBtns.forEach(function (b) {
          b.classList.toggle('on', b.dataset.recipe === activeRecipe);
        });
        nukeVerBtns.forEach(function (b) {
          var on = b.dataset.ver === nukeVer;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });

        var rec = NUKE_RECIPES[activeRecipe];
        var subKeys = Object.keys(rec.subs);
        if (!rec.subs[activeSub]) activeSub = rec.defaultSub;
        var sub = rec.subs[activeSub];

        if (subKeys.length > 1) {
          nukeSubRowEl.style.display = 'flex';
          nukeSubRowEl.innerHTML = '<span class="nuke-sub-lbl">Compare state:</span>' +
            subKeys.map(function (k) {
              return '<button type="button" class="mini-chip' + (k === activeSub ? ' on' : '') +
                '" data-sub="' + k + '">' + esc(rec.subs[k].label) + '</button>';
            }).join('');
          Array.prototype.forEach.call(nukeSubRowEl.querySelectorAll('button[data-sub]'), function (b) {
            b.addEventListener('click', function () { applyNukeRecipe(activeRecipe, b.dataset.sub); });
          });
        } else {
          nukeSubRowEl.style.display = 'none';
          nukeSubRowEl.innerHTML = '';
        }

        nukeBannerEl.className = 'ocio-banner ' + (sub.ok ? 'ok' : 'warn');
        nukeBannerEl.innerHTML = sub.banner;

        var steps = sub.steps[nukeVer];
        nukeCheckpointsEl.innerHTML = steps.map(function (s, idx) {
          return '<div class="nuke-cp' + (s.warn ? ' is-warn' : '') + '">' +
            '<div class="nuke-cp-head">' +
              '<span class="nuke-cp-num">0' + (idx + 1) + '</span>' +
              '<span class="nuke-cp-k">' + esc(s.k) + '</span>' +
            '</div>' +
            '<div class="nuke-cp-v">' + esc(s.val) + '</div>' +
            '<div class="nuke-cp-n">' + esc(s.note) + '</div>' +
          '</div>';
        }).join('');

        nukeProbeEl.innerHTML = computeNukeProbe();
      }

      function applyNukeRecipe(recipeId, subId) {
        activeRecipe = recipeId;
        var rec = NUKE_RECIPES[recipeId];
        activeSub = (subId && rec.subs[subId]) ? subId : rec.defaultSub;
        var s = rec.subs[activeSub];

        configId = s.configId;
        metaFmt = s.fmt;
        metaBroken = s.broken;
        metaBrokenEl.checked = metaBroken;
        working = s.working;
        viewId = s.viewId;
        sourceId = s.sourceId;
        manualOverride = true;

        configButtons.forEach(function (x) {
          var on = x.dataset.config === configId;
          x.classList.toggle('active', on);
          x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        encodeFileBuffers(metaFmt);
        refreshSelects();
        syncFilePillHighlight();
        updateAll();
      }

      function syncNukeSubFromTopControls() {
        if (activeRecipe === 'png_logo' && metaFmt === 'png_logo') {
          if (sourceId === 'out_srgb') activeSub = 'out';
          else if (sourceId === 'srgb') activeSub = 'tex';
        } else if (activeRecipe === 'data_pass' && metaFmt === 'data_pass') {
          activeSub = (sourceId === 'raw') ? 'raw' : 'broken';
        } else if (activeRecipe === 'default_trap') {
          if (sourceId === 'logc3' && metaFmt === 'mxf_arri') activeSub = 'fix';
          else if (sourceId === 'adx10') activeSub = 'adx';
          else if (sourceId === 'acescc') activeSub = 'cc';
        }
      }

      function updateAll() {
        syncNukeSubFromTopControls();
        updateBanner();
        updateFileTruth();
        updateChain();
        updateConfigList();
        renderReference();
        renderMain();
        renderMetaView();
        updateNukeUI();
      }

      function selectActiveFile(fmt) {
        metaFmt = fmt;
        manualOverride = false;
        encodeFileBuffers(metaFmt);
        syncSourceToFileAndConfig();
        refreshSelects();
        syncFilePillHighlight();
        updateAll();
      }

      configButtons.forEach(function (b) {
        b.addEventListener('click', function () {
          configId = b.dataset.config;
          configButtons.forEach(function (x) {
            var on = x === b;
            x.classList.toggle('active', on);
            x.setAttribute('aria-selected', on ? 'true' : 'false');
          });
          if (!manualOverride) syncSourceToFileAndConfig();
          refreshSelects();
          updateAll();
        });
      });

      sourceSel.addEventListener('change', function () {
        sourceId = sourceSel.value;
        manualOverride = true;
        updateAll();
      });
      workingSel.addEventListener('change', function () {
        working = workingSel.value;
        updateAll();
      });
      viewSel.addEventListener('change', function () {
        viewId = viewSel.value;
        updateAll();
      });

      topFilePills.forEach(function (b) {
        b.addEventListener('click', function () { selectActiveFile(b.dataset.fmt); });
      });
      metaFmtBtns.forEach(function (b) {
        b.addEventListener('click', function () { selectActiveFile(b.dataset.fmt); });
      });
      metaBrokenEl.addEventListener('change', function () {
        metaBroken = metaBrokenEl.checked;
        manualOverride = false;
        syncSourceToFileAndConfig();
        refreshSelects();
        updateAll();
      });

      nukeVerBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          nukeVer = b.dataset.ver;
          updateNukeUI();
        });
      });
      nukeRecipeBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          applyNukeRecipe(b.dataset.recipe);
        });
      });
      nukeJumpBtn.addEventListener('click', function () {
        var topDemo = view.querySelector('.ocio-demo');
        if (topDemo && topDemo.scrollIntoView) topDemo.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });

      resetBtn.addEventListener('click', function () {
        configId = 'studio';
        metaFmt = 'mxf_arri';
        metaBroken = false;
        metaBrokenEl.checked = false;
        working = 'ap1';
        viewId = 'aces';
        manualOverride = false;
        nukeVer = 'v1';
        activeRecipe = 'arri_comp';
        activeSub = 'valid';
        configButtons.forEach(function (x) {
          var on = x.dataset.config === 'studio';
          x.classList.toggle('active', on);
          x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        encodeFileBuffers(metaFmt);
        syncSourceToFileAndConfig();
        refreshSelects();
        syncFilePillHighlight();
        updateAll();
      });

      encodeFileBuffers(metaFmt);
      syncSourceToFileAndConfig();
      refreshSelects();
      syncFilePillHighlight();
      updateAll();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
