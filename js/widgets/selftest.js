/* Color Lab — #/selftest: the M1 quality gate */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var S = CL.spectral;
  var SEN = CL.sensor;
  var COMP = CL.compression;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function maxErr(a, b) {
    if (a != null && b != null && typeof a.length === 'number' && typeof b.length === 'number') {
      var m = 0;
      for (var i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
      return m;
    }
    if (typeof a === 'boolean' || typeof b === 'boolean') return a === b ? 0 : 1;
    return Math.abs(a - b);
  }

  function fmtValue(v) {
    if (v != null && typeof v === 'object' && typeof v.length === 'number') {
      return '[' + Array.prototype.map.call(v, fmtValue).join(', ') + ']';
    }
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (typeof v === 'number') {
      if (Math.abs(v) !== 0 && Math.abs(v) < 0.0001) return v.toExponential(3);
      return v.toFixed(6);
    }
    return String(v);
  }

  function run() {
    var sections = [];
    var section = function (title, note) {
      var s = { title: title, note: note, rows: [] };
      sections.push(s);
      return s;
    };
    var add = function (s, name, actual, expected, tol) {
      var err = maxErr(actual, expected);
      s.rows.push({ name: name, actual: actual, expected: expected, tol: tol, err: err, pass: err <= tol });
    };

    var tf = section('Transfer functions', 'Linear → encoded, against published reference values.');
    var vectors = [
      ['sRGB', 0.18, 0.4614], ['sRGB', 0.50, 0.7354], ['sRGB', 1.00, 1.0000],
      ['Rec.709', 0.18, 0.4090], ['Rec.709', 1.00, 1.0000],
      ['LogC3 (EI800)', 0.00, 0.0928], ['LogC3 (EI800)', 0.18, 0.3910],
      ['LogC4', 0.00, 0.0929], ['LogC4', 0.18, 0.2784],
      ['ACEScct', 0.00, 0.0729], ['ACEScct', 0.18, 0.4136],
      ['PQ', 0.01, 0.5081], ['PQ', 0.10, 0.7518], ['PQ', 1.00, 1.0000],
      ['HLG', 1 / 12, 0.5000], ['HLG', 0.18, 0.6724], ['HLG', 1.00, 1.0000]
    ];
    var idMap = {
      'sRGB': 'srgb', 'Rec.709': 'rec709', 'LogC3 (EI800)': 'logc3', 'LogC4': 'logc4',
      'ACEScct': 'acescct', 'PQ': 'pq', 'HLG': 'hlg'
    };
    vectors.forEach(function (v) {
      add(tf, v[0] + ' encode(' + v[1] + ')', C.tf[idMap[v[0]]].encode(v[1]), v[2], 1e-4);
    });

    var rt = section('Inverse round-trips', 'decode(encode(x)) === x at the toe, mid-gray and shoulder. Catches piecewise-segment bugs.');
    Object.keys(C.tf).forEach(function (id) {
      [0.001, 0.18, 0.9].forEach(function (x) {
        add(rt, C.tf[id].label + ' · x=' + x, C.tf[id].decode(C.tf[id].encode(x)), x, 1e-5);
      });
    });

    var mat = section('Matrices, white points, Bradford', 'Primaries-derived matrices and the D65 ↔ D60 adaptation.');
    add(mat, 'Rec.709 white → XYZ (D65)',
      C.mat3Apply(C.spaces.rec709.toXYZ, [1, 1, 1]), [0.95047, 1.0, 1.08883], 1e-4);
    add(mat, 'ACEScg AP1 white → XYZ (D60)',
      C.mat3Apply(C.spaces.ap1.toXYZ, [1, 1, 1]), [0.95265, 1.0, 1.00883], 1e-4);
    add(mat, 'Bradford: Rec.709 white → ACEScg',
      C.convert([1, 1, 1], 'rec709', 'ap1'), [1, 1, 1], 1e-4);
    add(mat, 'AP1 red → Rec.709 has a negative channel',
      C.convert([1, 0, 0], 'ap1', 'rec709').some(function (v) { return v < 0; }), true, 0);

    var chain = section('Full matrix chain', 'AP0 → XYZ → AP1 → Rec.709 → AP0, with adaptation at every white-point crossing.');
    var chainIn = [0.18, 0.50, 0.80];
    var chainOut = C.convert(C.convert(C.convert(chainIn, 'ap0', 'ap1'), 'ap1', 'rec709'), 'rec709', 'ap0');
    add(chain, 'AP0 → AP1 → Rec.709 → AP0 round-trip', chainOut, chainIn, 1e-5);

    var hill = section('Hill RRT+ODT fit', 'Neutrality and the full BakingLab chain vs. the AP1 shortcut. The published matrices are rounded to 5 decimals.');
    [0.18, 0.5].forEach(function (v) {
      var out = C.hill.aces([v, v, v], true);
      add(hill, 'Neutral in → neutral out · ' + v, Math.max.apply(null, out) - Math.min.apply(null, out), 0, 1e-5);
    });
    [[0.18, 0.5, 1.2], [2, 1, 0.5], [0.05, 0.02, 0.01], [0, 0, 0]].forEach(function (v) {
      add(hill, 'Full chain === AP1 shortcut · [' + v.join(', ') + ']',
        C.hill.aces(v, true), C.hill.aces(v, false), 1e-10);
    });

    var spec = section('Spectra, gamut mapping, container identity', 'M2: SPD integration, metamer solving, hue-preserving gamut mapping, and lossless container round-trips.');

    var ee = S.spdToXYZ(function () { return 1; });
    add(spec, 'equal-energy spectrum xy', C.xyzToXy(ee), [1 / 3, 1 / 3], 1e-3);

    var meta = S.metamer(ee, { sigma: 14 });
    add(spec, 'metamer found', !!meta.ok, true, 0);
    if (meta.ok) {
      add(spec, 'metamer amplitudes positive',
        meta.bands.every(function (b) { return b.amp > 0; }), true, 0);
      add(spec, 'metamer XYZ error', meta.error, 0, 1e-6);
    } else {
      add(spec, 'metamer amplitudes positive', false, true, 0);
      add(spec, 'metamer XYZ error', 1, 0, 1e-6);
    }

    var ap1Red = [1, 0, 0];
    var srgbRed = C.convert(ap1Red, 'ap1', 'rec709');
    var mappedRed = C.gamutMapSRGB(srgbRed);
    add(spec, 'swatch gamut map min >= 0',
      Math.min.apply(null, mappedRed.rgb) >= 0 ? 1 : 0, 1, 0);
    add(spec, 'swatch gamut map max = 1',
      Math.max.apply(null, mappedRed.rgb), 1, 1e-9);
    add(spec, 'swatch gamut map reports desaturation', mappedRed.t < 1, true, 0);

    var xyOrig = C.xyzToXy(C.rgbToXYZ(srgbRed, 'rec709'));
    var xyMapped = C.xyzToXy(C.rgbToXYZ(mappedRed.rgb, 'rec709'));
    var xyWhite = C.xyzToXy(C.white.D65);
    var cross = (xyMapped[0] - xyWhite[0]) * (xyOrig[1] - xyWhite[1]) -
                (xyMapped[1] - xyWhite[1]) * (xyOrig[0] - xyWhite[0]);
    add(spec, 'swatch gamut map stays on the line to white', Math.abs(cross), 0, 1e-6);

    var imgIn = C.gamutMapSRGBImage([0.2, 0.3, 0.4]);
    add(spec, 'image gamut map preserves in-gamut color', imgIn.rgb, [0.2, 0.3, 0.4], 1e-12);
    var swatchIn = C.gamutMapSRGB([0.2, 0.3, 0.4]);
    add(spec, 'swatch gamut map normalises max', Math.max.apply(null, swatchIn.rgb), 1, 1e-12);
    var imgRed = C.gamutMapSRGBImage(srgbRed);
    add(spec, 'image gamut map AP1 red min >= 0',
      Math.min.apply(null, imgRed.rgb) >= 0 ? 1 : 0, 1, 0);
    add(spec, 'image gamut map AP1 red max <= 1',
      Math.max.apply(null, imgRed.rgb) <= 1 + 1e-12 ? 1 : 0, 1, 0);

    var chartAP1 = [
      [0.45, 0.32, 0.27], [0.76, 0.58, 0.49],
      [0.36, 0.48, 0.61], [0.35, 0.42, 0.26]
    ].map(function (c) {
      return C.convert(c.map(function (v) { return C.srgb.decode(v); }), 'rec709', 'ap1');
    });

    [['linear', 'rec709'], ['linear', 'ap1'], ['logc4', 'rec709'], ['logc4', 'ap1']].forEach(function (combo) {
      var tf2 = combo[0] === 'linear' ? C.linear : C.tf[combo[0]];
      var space = combo[1];
      var maxErr = 0;
      chartAP1.forEach(function (ap1) {
        var target = C.convert(ap1, 'ap1', space);
        var code = target.map(function (v) { return tf2.encode(v); });
        var back = C.convert(code.map(function (v) { return tf2.decode(v); }), space, 'ap1');
        maxErr = Math.max(maxErr, Math.max.apply(null, ap1.map(function (v, i) {
          return Math.abs(v - back[i]);
        })));
      });
      add(spec, 'container identity ' + combo[0] + ' × ' + space, maxErr, 0, 1e-5);
    });

    var clippedRed = srgbRed.map(function (v) { return C.clamp(v, 0, 1); });
    var backRed = C.convert(clippedRed, 'rec709', 'ap1');
    var redErr = Math.max.apply(null, backRed.map(function (v, i) {
      return Math.abs(v - ap1Red[i]);
    }));
    add(spec, 'AP1 red clipped through Rec.709 changes the color', redErr > 0.05, true, 0);

    add(spec, 'xy → XYZ → xy round-trip',
      C.xyzToXy(C.xyToXYZ(0.3, 0.4, 1)), [0.3, 0.4], 1e-12);

    var tm = section('Tone maps, CDL, OCIO chain', 'M3: AgX neutrality and monotonicity, the five tone operators, ASC CDL identity, and ARRI Wide Gamut 3 round-trips.');

    var agxNeutral = C.agx.transform([0.18, 0.18, 0.18]);
    add(tm, 'AgX neutral at 0.18',
      Math.max.apply(null, agxNeutral) - Math.min.apply(null, agxNeutral), 0, 1e-9);
    add(tm, 'AgX black', C.agx.transform([0, 0, 0]), [0, 0, 0], 1e-6);

    var agxMono = 0;
    var agxPrev = -1;
    for (var ai = 0; ai <= 100; ai++) {
      var ax = ai / 10;
      var ay = C.agx.transform([ax, ax, ax])[1];
      if (agxPrev >= 0) agxMono = Math.max(agxMono, agxPrev - ay);
      agxPrev = ay;
    }
    add(tm, 'AgX monotonic', agxMono, 0, 1e-9);

    ['clip', 'reinhard', 'hable', 'aces', 'agx'].forEach(function (id) {
      var out = C.toneMap([0.18, 0.18, 0.18], id);
      add(tm, 'tone map neutral ' + id,
        Math.max.apply(null, out) - Math.min.apply(null, out), 0, 1e-5);
    });

    add(tm, 'Clip highlights', C.toneMap([10, 10, 10], 'clip')[1], 1, 1e-9);
    add(tm, 'Reinhard highlights below 1',
      C.toneMap([10, 10, 10], 'reinhard')[1] < 1, true, 0);

    var acesMono = 0;
    var acesPrev = -1;
    for (var ci = 0; ci <= 100; ci++) {
      var cx = ci / 10;
      var cy = C.toneMap([cx, cx, cx], 'aces')[1];
      if (acesPrev >= 0) acesMono = Math.max(acesMono, acesPrev - cy);
      acesPrev = cy;
    }
    add(tm, 'ACES monotonic', acesMono, 0, 1e-9);

    add(tm, 'CDL identity', C.cdl([0.2, 0.4, 0.6], 1, 0, 1, 1), [0.2, 0.4, 0.6], 1e-12);

    var awgIn = [0.18, 0.4, 0.6];
    add(tm, 'AWG3 round-trip', C.awg3.toAp1(C.awg3.fromAp1(awgIn)), awgIn, 1e-5);
    var awgMax = C.tf.logc3.decode(1);
    var awgCodes = C.awg3.fromAp1(awgIn).map(function (v) {
      return C.tf.logc3.encode(C.clamp(v, 0, awgMax));
    });
    add(tm, 'LogC3/AWG3 round-trip',
      C.awg3.toAp1(awgCodes.map(function (v) { return C.tf.logc3.decode(v); })), awgIn, 1e-5);

    var m4 = section('Sensors & compression', 'M4: the Bayer CFA, bilinear/nearest demosaic, the ISO/dynamic-range model, YCbCr chroma subsampling and the 8×8 DCT.');

    add(m4, 'Bayer RGGB pattern',
      [SEN.channelAt(0, 0), SEN.channelAt(1, 0), SEN.channelAt(0, 1), SEN.channelAt(1, 1)],
      [0, 1, 1, 2], 0);

    var fw = 8, fh = 8;
    var flat = new Float32Array(fw * fh * 3);
    for (var fi = 0; fi < fw * fh; fi++) {
      flat[fi * 3] = 0.2; flat[fi * 3 + 1] = 0.4; flat[fi * 3 + 2] = 0.6;
    }
    var fmos = SEN.mosaic(flat, fw, fh);
    add(m4, 'flat demosaic bilinear', maxErr(SEN.demosaicBilinear(fmos, fw, fh), flat), 0, 1e-9);
    add(m4, 'flat demosaic nearest', maxErr(SEN.demosaicNearest(fmos, fw, fh), flat), 0, 1e-9);

    add(m4, 'ISO 100 clip', SEN.iso.clipStops(100, 0), 2.4739, 1e-3);
    add(m4, 'ISO 100 noise floor', SEN.iso.floorStops(100, 0), -11.1357, 1e-3);
    add(m4, 'ISO 100 dynamic range', SEN.iso.drStops(100), 13.6096, 1e-3);
    add(m4, 'ISO 6400 dynamic range', SEN.iso.drStops(6400), 7.6096, 1e-3);
    add(m4, 'ISO 6400 mid-gray after -6 st', SEN.iso.midGrayCode(6400, -6), 0.18, 1e-12);

    var dctBlock = new Float64Array(64);
    for (var di = 0; di < 64; di++) dctBlock[di] = ((di * 37) % 17) / 17;
    add(m4, 'DCT round-trip', maxErr(COMP.idct2(COMP.dct2(dctBlock)), dctBlock), 0, 1e-9);

    var constBlock = new Float64Array(64).fill(0.5);
    var constCoef = COMP.dct2(constBlock);
    var acMax = 0;
    for (var ai2 = 1; ai2 < 64; ai2++) acMax = Math.max(acMax, Math.abs(constCoef[ai2]));
    add(m4, 'DCT constant block has only DC', acMax, 0, 1e-9);

    var rgbv = [0.3, 0.5, 0.7];
    var ycc = COMP.rgbToYCbCr(rgbv);
    add(m4, 'YCbCr round-trip', COMP.yCbCrToRgb(ycc[0], ycc[1], ycc[2]), rgbv, 1e-12);

    var subY = new Float32Array(8), subCb = new Float32Array(8), subCr = new Float32Array(8);
    for (var si = 0; si < 8; si++) { subY[si] = 0.5; subCb[si] = 0.1; subCr[si] = -0.1; }
    var s444 = COMP.subsample(subY, subCb, subCr, 4, 2, '444');
    add(m4, '4:4:4 chroma unchanged',
      [maxErr(s444.Y, subY), maxErr(s444.Cb, subCb), maxErr(s444.Cr, subCr)],
      [0, 0, 0], 1e-12);

    var s420 = COMP.subsample(subY, subCb, subCr, 4, 2, '420');
    add(m4, '4:2:0 flat chroma unchanged',
      [maxErr(s420.Cb, subCb), maxErr(s420.Cr, subCr)], [0, 0], 1e-12);

    var zz = COMP.zigzag;
    var zzSet = {};
    for (var zi = 0; zi < zz.length; zi++) zzSet[zz[zi]] = true;
    add(m4, 'zigzag covers all 64 coefficients',
      Object.keys(zzSet).length === 64 && Math.min.apply(null, zz) === 0 &&
      Math.max.apply(null, zz) === 63 ? 1 : 0, 1, 0);
    add(m4, 'quantize 0.5 at 8-bit', COMP.quantize(0.5, 8), 128 / 255, 1e-12);

    var pSec = section('Pipeline evaluator', 'Canonical 10-stage chain, log/linear file clipping, RRT+ODT equivalence and all four broken debug chains.');
    var P = C.pipeline;
    var pipeValid = P.eval(P.order, [0.18, 0.18, 0.18]);
    add(pSec, 'Canonical pipeline is healthy', !!pipeValid.healthy, true, 0);
    add(pSec, 'Canonical pipeline has zero warnings', pipeValid.warnings.length, 0, 0);
    var pipeHot = P.eval(P.order, [24, 19, 13]);
    add(pSec, 'IDT recovers HDR window without clip', pipeHot.slots[4].outState.rgb[0] > 23.5, true, 0);
    var pipeNoLog = P.eval(['scene', 'sensor', 'file', 'idt', 'working', 'grade', 'rrt', 'odt', 'display'], [24, 19, 13]);
    add(pSec, 'Linear file without log clips highlights', !!pipeNoLog.slots[2].clipped, true, 0);
    P.debugPresets.forEach(function (preset) {
      var res = P.eval(preset.slots, [0.18, 0.18, 0.18]);
      add(pSec, 'Debug flags warning · ' + preset.id, !res.healthy && res.warnings.length > 0, true, 0);
    });
    var rrtOdtOut = P.eval(['rrt', 'odt'], [0.18, 0.5, 1.2]).final.rgb;
    var rrtOdtRef = C.gamutMapSRGBImage(C.toneMap([0.18, 0.5, 1.2], 'aces')).rgb.map(function (v) {
      return C.srgb.encode(C.clamp(v, 0, 1));
    });
    add(pSec, 'RRT + ODT matches Hill ACES + sRGB encode', rrtOdtOut, rrtOdtRef, 1e-6);

    var odtSec = section('Display Output (ODT · Module 8)', 'Rec.2020 gamut math, RRT bypass vs ACES fit, and all 6 display targets.');
    add(odtSec, 'Rec.2020 white -> XYZ D65', C.mat3Apply(C.spaces.rec2020.toXYZ, [1, 1, 1]), [0.95047, 1.0, 1.08883], 1e-4);
    add(odtSec, 'ODT sRGB matches Hill ACES + sRGB encode',
      C.odt.eval([0.18, 0.5, 1.2], { rrtMode: 'aces', odtId: 'srgb' }).odt.rgb, rrtOdtRef, 1e-6);
    add(odtSec, 'ODT Missing equals raw linear RRT',
      C.odt.eval([0.18, 0.18, 0.18], { rrtMode: 'aces', odtId: 'missing' }).odt.rgb,
      C.rrt([0.18, 0.18, 0.18], 'aces'), 1e-12);
    add(odtSec, 'ODT Rec.709 has punchier 18% shadows than sRGB',
      C.odt.eval([0.18, 0.18, 0.18], { rrtMode: 'aces', odtId: 'rec709_24' }).odt.rgb[0] <
      C.odt.eval([0.18, 0.18, 0.18], { rrtMode: 'aces', odtId: 'srgb' }).odt.rgb[0], true, 0);
    var d60W = C.odt.eval([1, 1, 1], { rrtMode: 'aces', odtId: 'srgb_d60' }).odt.rgb;
    add(odtSec, 'ODT D60 Sim keeps warm white R > G > B', d60W[0] > d60W[1] && d60W[1] > d60W[2], true, 0);
    var pqH = C.odt.eval([16, 12, 8], { rrtMode: 'aces', odtId: 'pq_hdr' }).odt.rgb[0];
    add(odtSec, 'ODT PQ 1,000 nit hot window in [0.74, 0.76]', pqH > 0.74 && pqH < 0.76, true, 0);
    add(odtSec, 'Bypass RRT clips HDR highlights at 1.0', C.rrt([16, 12, 8], 'bypass'), [1, 1, 1], 1e-12);

    var lutSec = section('LUTs (1D, 3D & Shaper Sandwich)', '1D channel independence, 3D cube trilinear interpolation, and log-shaper HDR preservation.');
    add(lutSec, '1D S-contrast anchors 18% gray in ACEScct round-trip',
      C.lut.eval([0.18, 0.18, 0.18], { presetId: 'oned_contrast', wrapMode: 'shaper' }).compOut,
      [0.18, 0.18, 0.18], 1e-3);
    var lmtS = C.lut.sample('lmt_show', [0.22, 0.22, 0.22]);
    add(lutSec, '3D Show Look cools shadows (B > R)', lmtS[2] > lmtS[0], true, 0);
    var lw = C.lut.eval([16, 12, 8], { presetId: 'lmt_show', wrapMode: 'shaper' });
    var lc = C.lut.eval([16, 12, 8], { presetId: 'lmt_show', wrapMode: 'clip' });
    add(lutSec, 'Log Shaper Sandwich returns unbounded HDR comp pixels', !lw.clipped && lw.compOut[0] > 8.0, true, 0);
    add(lutSec, 'Raw Linear Direct clips highlights at cube ceiling 1.0', lc.clipped && lc.lutIn[0] === 1.0, true, 0);
    add(lutSec, 'Prism term highlighter classifies ACEScg/RRT/ODT cleanly',
      CL.terms && CL.terms.lookup('ACEScg').cls === 'term-scene' &&
      CL.terms.lookup('RRT').cls === 'term-tone' &&
      CL.terms.lookup('ODT').cls === 'term-odt' &&
      CL.terms.lookup('raw') === null, true, 0);

    var deep = section('Go deeper cards', 'Every teaching module carries optional depth; figures, checks and copy resolve.');
    var teach = ['pipeline', 'light', 'vision', 'transfer', 'spaces', 'two-axes', 'ocio', 'tonemap', 'odt', 'grade', 'sensor', 'compress'];
    var figReg = (CL.deep && CL.deep.figures) || {};
    var deepTotal = 0;
    var checkTotal = 0;
    var figTotal = 0;
    teach.forEach(function (id) {
      var blocks = (CL.lessons.content[id] && CL.lessons.content[id].deep) || [];
      deepTotal += blocks.length;
      add(deep, id + ' · at least 3 cards', blocks.length >= 3, true, 0);

      var shapes = blocks.every(function (b) {
        if (!b || !b.title) return false;
        if (!b.body && !b.figure) return false;
        if (b.body && String(b.body).length < 40) return false;
        if (b.check && !(b.check.q && b.check.a)) return false;
        return true;
      });
      add(deep, id + ' · cards have title, content and complete checks', shapes, true, 0);

      var figs = blocks.filter(function (b) { return b && b.figure; }).map(function (b) {
        return typeof b.figure === 'string' ? b.figure : b.figure.id;
      });
      figTotal += figs.length;
      add(deep, id + ' · figure ids resolve', figs.every(function (f) { return !!figReg[f]; }), true, 0);

      blocks.forEach(function (b) { if (b.check) checkTotal++; });
    });
    add(deep, 'teaching modules with depth', teach.length, 12, 0);
    add(deep, 'total deep cards', deepTotal, 40, 0);
    add(deep, 'cards with a self-check', checkTotal, 40, 0);
    add(deep, 'figures wired to content', figTotal, 9, 0);
    add(deep, 'no local absolute paths in copy', JSON.stringify(CL.lessons.content).indexOf('3_Resources') === -1, true, 0);

    return sections;
  }

  function render(view) {
    var sections = run();
    var all = [];
    sections.forEach(function (s) { all = all.concat(s.rows); });
    var passed = all.filter(function (r) { return r.pass; }).length;
    var failed = all.length - passed;
    var maxError = all.reduce(function (m, r) { return Math.max(m, r.err); }, 0);
    var maxTol = all.reduce(function (m, r) { return Math.max(m, r.tol); }, 0);

    var banner = view.querySelector('#st-banner');
    banner.className = 'selftest-banner ' + (failed ? 'fail' : 'pass');
    banner.innerHTML = '<div class="st-big">' + (failed ? failed + ' FAILED' : 'ALL ' + passed + ' ASSERTIONS PASS') + '</div>' +
      '<div class="st-sub">' + (failed
        ? 'Do not build on this math until the failures are fixed.'
        : 'The M1–M4 gate is green. Modules 0–11 are using verified math.') + '</div>';

    view.querySelector('#st-summary').innerHTML = [
      ['Assertions', all.length, ''],
      ['Passed', passed, 'ok'],
      ['Failed', failed, failed ? 'bad' : 'ok'],
      ['Max error', maxError.toExponential(2), ''],
      ['Largest tolerance', maxTol.toExponential(0), '']
    ].map(function (x) {
      return '<div class="st-card"><div class="st-card-label">' + x[0] + '</div><div class="st-card-value ' + x[2] + '">' + x[1] + '</div></div>';
    }).join('');

    view.querySelector('#st-sections').innerHTML = sections.map(function (s) {
      var rows = s.rows.map(function (r) {
        return '<tr class="' + (r.pass ? 'ok' : 'bad') + '">' +
          '<td class="st-name">' + esc(r.name) + '</td>' +
          '<td class="num">' + fmtValue(r.actual) + '</td>' +
          '<td class="num">' + fmtValue(r.expected) + '</td>' +
          '<td class="num">' + r.err.toExponential(2) + '</td>' +
          '<td class="num">' + r.tol.toExponential(0) + '</td>' +
          '<td class="st-status">' + (r.pass ? '✓' : '✗') + '</td></tr>';
      }).join('');
      var failCount = s.rows.filter(function (r) { return !r.pass; }).length;
      return '<section class="st-section">' +
        '<div class="st-section-head"><h3>' + esc(s.title) + '</h3>' +
        '<span class="st-count ' + (failCount ? 'bad' : 'ok') + '">' +
        (s.rows.length - failCount) + ' / ' + s.rows.length + '</span></div>' +
        '<p class="st-note">' + esc(s.note) + '</p>' +
        '<div class="table-wrap"><table class="data-table st-table"><thead><tr>' +
        '<th>Test</th><th class="num">Actual</th><th class="num">Expected</th><th class="num">Error</th><th class="num">Tol</th><th></th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table></div></section>';
    }).join('');

    // Assignment, not addEventListener: render() runs again on every rerun,
    // and the button element itself is not replaced.
    view.querySelector('#st-rerun').onclick = function () { render(view); };
  }

  CL.widgets.selftest = {
    mount: function (view) {
      view.innerHTML = [
        '<article class="module selftest-page">',
        '  <header class="module-head">',
        '    <div class="kicker">Automated verification gate</div>',
        '    <h1>Self-test suite</h1>',
        '    <p class="lede">Every value below is calculated live by the exact math engines powering the labs (<code>js/color.js</code>, <code>js/spectral.js</code>, <code>js/scenes.js</code>, <code>js/sensor.js</code>, and <code>js/compression.js</code>), then verified against published industry standards (CIE, ACES, ARRI, SMPTE). All checks must pass so you can trust every graph and preview.</p>',
        '  </header>',
        '  <div class="selftest-actions"><button class="btn" id="st-rerun">Run again</button></div>',
        '  <div class="selftest-banner" id="st-banner"></div>',
        '  <div class="st-cards" id="st-summary"></div>',
        '  <div id="st-sections"></div>',
        '  <footer class="selftest-foot">',
        '    <h3>What this proves</h3>',
        '    <p>Tolerances: transfer-function vectors and white points ±1e-4, round-trips ±1e-5, Hill neutrality and ACES tone-map neutrality ±1e-5 (the published fit matrices are rounded), Hill chain equivalence ±1e-10, container identity ±1e-5. Float64 math is used for all assertions. The M2 block checks equal-energy white, metamer reconstruction, hue-preserving gamut mapping and the 2×2 container matrix; M3 checks AgX, the five tone operators, the CDL and the AWG3 chain; M4 checks the Bayer CFA, both demosaic methods, the ISO/DR model, YCbCr subsampling and the DCT.</p>',
        '    <h3>Sources</h3>',
        '    <p>sRGB: IEC 61966-2-1 · Rec.709: ITU-R BT.709 OETF · LogC3/LogC4: ARRI LogCameraTransform parameters in the ACES OCIO studio config · ACEScct: S-2016-001 · PQ: SMPTE ST 2084 · HLG: ITU-R BT.2100 · Matrices: primaries + white points with Bradford adaptation · ACES fit: Stephen Hill / BakingLab RRT+ODT approximation · CIE 1931 2° CMFs: CIE / colour-science dataset · AgX: compact inset/sigmoid/outset port · AWG3 matrix: ACES OCIO studio config · CDL: ASC CDL · Sensor ISO/DR: simplified fixed-exposure model · Compression: Rec.709 YCbCr and orthonormal 8×8 DCT.</p>',
        '  </footer>',
        '</article>'
      ].join('\n');
      render(view);
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
