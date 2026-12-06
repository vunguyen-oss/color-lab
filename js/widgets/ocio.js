/* Color Lab — Module 6: Color Management / OCIO + Linked File Metadata Inspector */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var W = 480, H = 270;
  var RW = 240, RH = 135;

  var REC2020_SPACE = {
    toXYZ: C.rgbToXYZMatrix({ r: [0.708, 0.292], g: [0.170, 0.797], b: [0.131, 0.046] }, C.white.D65)
  };
  REC2020_SPACE.fromXYZ = C.mat3Inv(REC2020_SPACE.toXYZ);

  function ap1ToRec2020(rgb) {
    var xyz60 = C.rgbToXYZ(rgb, 'ap1');
    var xyz65 = C.adaptXYZ(xyz60, 'D60', 'D65');
    return C.mat3Apply(REC2020_SPACE.fromXYZ, xyz65);
  }
  function rec2020ToAp1(rgb) {
    var xyz65 = C.mat3Apply(REC2020_SPACE.toXYZ, rgb);
    var xyz60 = C.adaptXYZ(xyz65, 'D65', 'D60');
    return C.xyzToRgb(xyz60, 'ap1');
  }

  var SOURCES = {
    logc3: {
      label: 'ARRI LogC3 · AWG3 (Cam Log)', short: 'LogC3', gamut: 'AWG3',
      decode: function (code) {
        return C.awg3.toAp1(code.map(function (v) { return C.tf.logc3.decode(v); }));
      }
    },
    logc4: {
      label: 'ARRI LogC4 · AWG3 (Cam Log)', short: 'LogC4', gamut: 'AWG3',
      decode: function (code) {
        return C.awg3.toAp1(code.map(function (v) { return C.tf.logc4.decode(v); }));
      }
    },
    pq2020: {
      label: 'PQ ST 2084 · Rec.2020 (HDR10)', short: 'PQ 2020', gamut: 'Rec.2020',
      decode: function (code) {
        // 100 nits (PQ normalize 0.01) maps to 1.0 linear reference white
        return rec2020ToAp1(code.map(function (v) { return C.tf.pq.decode(v) * 100; }));
      }
    },
    acescct: {
      label: 'ACEScct · AP1 (Grade Log)', short: 'ACEScct', gamut: 'AP1',
      decode: function (code) {
        return code.map(function (v) { return C.tf.acescct.decode(v); });
      }
    },
    acescg: {
      label: 'ACEScg · AP1 linear', short: 'ACEScg', gamut: 'AP1',
      decode: function (code) { return code.slice(); }
    },
    ap0: {
      label: 'ACES2065-1 · AP0 linear', short: 'AP0', gamut: 'AP0',
      decode: function (code) { return C.convert(code, 'ap0', 'ap1'); }
    },
    lin709: {
      label: 'Linear Rec.709', short: 'Lin 709', gamut: 'Rec.709',
      decode: function (code) { return C.convert(code, 'rec709', 'ap1'); }
    },
    linp3: {
      label: 'Linear Display P3', short: 'Lin P3', gamut: 'DCI-P3',
      decode: function (code) { return C.convert(code, 'p3', 'ap1'); }
    },
    srgb_p3: {
      label: 'Display P3 · sRGB ICC', short: 'Display P3', gamut: 'DCI-P3',
      decode: function (code) {
        return C.convert(code.map(function (v) { return C.srgb.decode(v); }), 'p3', 'ap1');
      }
    },
    srgb: {
      label: 'sRGB · Full 0–255 (Web)', short: 'sRGB', gamut: 'Rec.709',
      decode: function (code) {
        return C.convert(code.map(function (v) { return C.srgb.decode(v); }), 'rec709', 'ap1');
      }
    },
    srgb_tv: {
      label: 'Rec.709 Video · 16–235 TV', short: '709 TV (16–235)', gamut: 'Rec.709',
      decode: function (code) {
        return C.convert(code.map(function (v) {
          return C.srgb.decode(C.clamp((v - 16 / 255) / (219 / 255), 0, 1));
        }), 'rec709', 'ap1');
      }
    },
    rec709_g24: {
      label: 'Rec.709 · Gamma 2.4 Video', short: 'Rec.709 2.4', gamut: 'Rec.709',
      decode: function (code) {
        return C.convert(code.map(function (v) { return Math.pow(C.clamp(v, 0, 1), 2.4); }), 'rec709', 'ap1');
      }
    },
    raw: {
      label: 'Raw / Data (Utility linear)', short: 'Raw / Data', gamut: 'None',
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
      sources: ['logc3', 'logc4', 'pq2020', 'acescct', 'acescg', 'ap0', 'lin709', 'linp3', 'srgb_p3', 'srgb', 'srgb_tv', 'rec709_g24', 'raw'],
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
      note: 'Full studio config: includes camera-log & HDR IDTs, ACES spaces, and 6 Display/Views.'
    },
    cg: {
      label: 'ACES CG v2.1.0',
      sources: ['acescct', 'acescg', 'ap0', 'lin709', 'linp3', 'srgb_p3', 'srgb', 'srgb_tv', 'rec709_g24', 'raw'],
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
        }
      };

      var FILE_ORDER = ['mxf_arri', 'exr_aces', 'mp4_sdr', 'mp4_hdr', 'png_icc'];

      // Active file pixel payload buffers rebuilt whenever user switches active file format
      var ACTIVE_FILE = new Float32Array(W * H * 3);
      var ACTIVE_REF_BYTES = new Uint8Array(RW * RH * 3);

      function encodeFileBuffers(fmt) {
        var maxLog = C.tf.logc3.decode(1);
        for (var i = 0; i < W * H; i++) {
          var ap1 = [scene[i * 3], scene[i * 3 + 1], scene[i * 3 + 2]];
          var c0, c1, c2;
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
          } else { // png_icc
            var baseRec = C.toneMap(ap1, 'aces');
            var p3Base = C.convert(baseRec, 'rec709', 'p3');
            var p3Luma = 0.229 * p3Base[0] + 0.692 * p3Base[1] + 0.079 * p3Base[2];
            c0 = C.srgb.encode(C.clamp(p3Luma + (p3Base[0] - p3Luma) * 1.45, 0, 1));
            c1 = C.srgb.encode(C.clamp(p3Luma + (p3Base[1] - p3Luma) * 1.45, 0, 1));
            c2 = C.srgb.encode(C.clamp(p3Luma + (p3Base[2] - p3Luma) * 1.45, 0, 1));
          }
          ACTIVE_FILE[i * 3] = c0;
          ACTIVE_FILE[i * 3 + 1] = c1;
          ACTIVE_FILE[i * 3 + 2] = c2;
        }

        // Precompute crisp Reference truth for ACTIVE_FILE at RW x RH
        var spec = META_SPECS[fmt];
        for (var y = 0; y < RH; y++) {
          for (var x = 0; x < RW; x++) {
            var p = Math.floor((y / RH) * H) * W + Math.floor((x / RW) * W);
            var ap1Ref = SOURCES[spec.trueSource].decode([
              ACTIVE_FILE[p * 3], ACTIVE_FILE[p * 3 + 1], ACTIVE_FILE[p * 3 + 2]
            ]);
            var refLin = spec.displayReferred
              ? C.convert(ap1Ref, 'ap1', 'rec709')
              : C.toneMap(ap1Ref, 'aces');
            var bytes = srgbBytes(refLin);
            var q = y * RW + x;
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
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var canvas = view.querySelector('#ocio-canvas');
      var refCanvas = view.querySelector('#ocio-ref');
      var banner = view.querySelector('#ocio-banner');
      var chainEl = view.querySelector('#ocio-chain');
      var filePillsEl = view.querySelector('#ocio-file-pills');
      var fileTruthEl = view.querySelector('#ocio-file-truth');
      var configListEl = view.querySelector('#ocio-config-list');
      var sourceSel = view.querySelector('#ocio-source');
      var workingSel = view.querySelector('#ocio-working');
      var viewSel = view.querySelector('#ocio-view');
      var configButtons = Array.prototype.slice.call(view.querySelectorAll('#ocio-config .seg'));
      var resetBtn = view.querySelector('#ocio-reset');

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
      canvas.width = W; canvas.height = H;
      refCanvas.width = RW; refCanvas.height = RH;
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

      filePillsEl.innerHTML = FILE_ORDER.map(function (id) {
        return '<button type="button" class="mini-chip' + (id === metaFmt ? ' on' : '') +
          '" data-fmt="' + id + '">' + esc(META_SPECS[id].pill) + '</button>';
      }).join('');
      var topFilePills = Array.prototype.slice.call(filePillsEl.querySelectorAll('button[data-fmt]'));

      function decodeWith(source, code) {
        return SOURCES[source].decode(code);
      }

      function chainToDisplay(ap1) {
        var work = working === 'ap1' ? ap1 : C.convert(ap1, 'ap1', working);
        var viewAp1 = working === 'ap1' ? work : C.convert(work, working, 'ap1');
        if (viewId === 'raw') return C.convert(viewAp1, 'ap1', 'rec709');
        return C.toneMap(viewAp1, viewId);
      }

      function renderMain() {
        var data = mainImg.data;
        for (var p = 0; p < W * H; p++) {
          var code = [ACTIVE_FILE[p * 3], ACTIVE_FILE[p * 3 + 1], ACTIVE_FILE[p * 3 + 2]];
          var ap1 = decodeWith(sourceId, code);
          var outLin = chainToDisplay(ap1);
          var bytes = viewId === 'raw'
            ? outLin.map(function (v) { return Math.round(C.clamp(v, 0, 1) * 255); })
            : srgbBytes(outLin);
          data[p * 4] = bytes[0];
          data[p * 4 + 1] = bytes[1];
          data[p * 4 + 2] = bytes[2];
          data[p * 4 + 3] = 255;
        }
        ctx.putImageData(mainImg, 0, 0);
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

      function updateAll() {
        updateBanner();
        updateFileTruth();
        updateChain();
        updateConfigList();
        renderReference();
        renderMain();
        renderMetaView();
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

      resetBtn.addEventListener('click', function () {
        configId = 'studio';
        metaFmt = 'mxf_arri';
        metaBroken = false;
        metaBrokenEl.checked = false;
        working = 'ap1';
        viewId = 'aces';
        manualOverride = false;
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
