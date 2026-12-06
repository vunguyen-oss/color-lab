/* Color Lab — color mathematics
 * Classic script: attaches to globalThis.CL.color.
 * Also exports via module.exports so Node can run the verification suite.
 *
 * Sources:
 *   sRGB       IEC 61966-2-1
 *   Rec.709    ITU-R BT.709 OETF
 *   LogC3/4    ARRI LogCameraTransform parameters as shipped in the
 *              ACES OCIO studio config (v2.2.0, aces 1.3, ocio 2.3)
 *   ACEScct    S-2016-001
 *   PQ         SMPTE ST 2084
 *   HLG        ITU-R BT.2100
 *   Matrices   derived from primaries + white points (Bradford adaptation)
 *   ACES fit   Stephen Hill / BakingLab RRT+ODT approximation
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  root.CL = root.CL || {};
  root.CL.color = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Small matrix helpers (row-major 3x3, plain arrays)
  // ---------------------------------------------------------------------------

  function clamp(x, lo, hi) {
    return x < lo ? lo : x > hi ? hi : x;
  }

  function mat3Apply(m, v) {
    return [
      m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
      m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
      m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]
    ];
  }

  function mat3Mul(a, b) {
    var out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (var r = 0; r < 3; r++) {
      for (var c = 0; c < 3; c++) {
        out[r][c] = a[r][0] * b[0][c] + a[r][1] * b[1][c] + a[r][2] * b[2][c];
      }
    }
    return out;
  }

  function mat3Inv(m) {
    var a = m[0][0], b = m[0][1], c = m[0][2];
    var d = m[1][0], e = m[1][1], f = m[1][2];
    var g = m[2][0], h = m[2][1], i = m[2][2];
    var A = e * i - f * h;
    var B = f * g - d * i;
    var C = d * h - e * g;
    var det = a * A + b * B + c * C;
    if (Math.abs(det) < 1e-15) throw new Error('Singular matrix');
    var s = 1 / det;
    return [
      [A * s, (c * h - b * i) * s, (b * f - c * e) * s],
      [B * s, (a * i - c * g) * s, (c * d - a * f) * s],
      [C * s, (b * g - a * h) * s, (a * e - b * d) * s]
    ];
  }

  // ---------------------------------------------------------------------------
  // Transfer functions
  // ---------------------------------------------------------------------------

  var sRGB = {
    encode: function (x) {
      if (x <= 0.0031308) return 12.92 * x;
      return 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
    },
    decode: function (y) {
      if (y <= 0.04045) return y / 12.92;
      return Math.pow((y + 0.055) / 1.055, 2.4);
    }
  };

  var Rec709 = {
    encode: function (x) {
      if (x < 0.018) return 4.5 * x;
      return 1.099 * Math.pow(x, 0.45) - 0.099;
    },
    decode: function (y) {
      if (y < 0.081) return y / 4.5;
      return Math.pow((y + 0.099) / 1.099, 1 / 0.45);
    }
  };

  // OCIO LogCameraTransform: y = logSlope * log_base(linSlope*x + linOffset) + logOffset
  // for x > break; a tangent linear segment below the break keeps the curve continuous.
  function makeLogCamera(p) {
    var lnBase = Math.log(p.base);
    var atBreak = p.linSlope * p.break + p.linOffset;
    var logBreak = p.logSlope * Math.log(atBreak) / lnBase + p.logOffset;
    var linearSlope = p.logSlope * p.linSlope / (atBreak * lnBase);
    var linearOffset = logBreak - linearSlope * p.break;

    var tf = {
      params: {
        base: p.base,
        logSlope: p.logSlope,
        logOffset: p.logOffset,
        linSlope: p.linSlope,
        linOffset: p.linOffset,
        break: p.break,
        linearSlope: linearSlope,
        linearOffset: linearOffset,
        logBreak: logBreak
      },
      encode: function (x) {
        if (x > p.break) {
          return p.logSlope * Math.log(p.linSlope * x + p.linOffset) / lnBase + p.logOffset;
        }
        return linearSlope * x + linearOffset;
      },
      decode: function (y) {
        if (y > logBreak) {
          return (Math.pow(p.base, (y - p.logOffset) / p.logSlope) - p.linOffset) / p.linSlope;
        }
        return (y - linearOffset) / linearSlope;
      }
    };
    return tf;
  }

  // EI 800. Values from the ACES OCIO studio config’s ARRI LogCameraTransform.
  var LogC3 = makeLogCamera({
    base: 10,
    logSlope: 0.247189638318671,
    logOffset: 0.385536998692443,
    linSlope: 5.55555555555556,
    linOffset: 0.0522722750251688,
    break: 0.0105909904954696
  });

  // LogC4. OCIO LogCameraTransform with default base 2.
  var LogC4 = makeLogCamera({
    base: 2,
    logSlope: 0.0647954196341293,
    logOffset: -0.295908392682586,
    linSlope: 2231.82630906769,
    linOffset: 64,
    break: -0.0180569961199113
  });

  var ACEScct = {
    encode: function (x) {
      if (x <= 0.0078125) return 10.5402377416545 * x + 0.0729055341958355;
      return (Math.log2(x) + 9.72) / 17.52;
    },
    decode: function (y) {
      if (y <= 0.155251141552511) return (y - 0.0729055341958355) / 10.5402377416545;
      return Math.pow(2, y * 17.52 - 9.72);
    }
  };

  var PQ = (function () {
    var m1 = 2610 / 16384;
    var m2 = (2523 / 4096) * 128;
    var c1 = 3424 / 4096;
    var c2 = (2413 / 4096) * 32;
    var c3 = (2392 / 4096) * 32;
    return {
      // nitsNormalized: 0..1 == 0..10000 cd/m²
      encode: function (nitsNormalized) {
        var x = Math.max(nitsNormalized, 0);
        var y = Math.pow(x, m1);
        return Math.pow((c1 + c2 * y) / (1 + c3 * y), m2);
      },
      decode: function (signal) {
        var n = Math.pow(Math.max(signal, 0), 1 / m2);
        var num = Math.max(n - c1, 0);
        var den = c2 - c3 * n;
        if (den <= 0) return 0;
        return Math.pow(num / den, 1 / m1);
      }
    };
  })();

  var HLG = (function () {
    var a = 0.17883277;
    var b = 0.28466892;
    var c = 0.55991073;
    return {
      // scene light 0..1, relative
      encode: function (x) {
        if (x <= 1 / 12) return Math.sqrt(3 * x);
        return a * Math.log(12 * x - b) + c;
      },
      decode: function (y) {
        if (y <= 0.5) return (y * y) / 3;
        return (Math.exp((y - c) / a) + b) / 12;
      }
    };
  })();

  // ---------------------------------------------------------------------------
  // White points, primaries and matrices
  // ---------------------------------------------------------------------------

  // Standard XYZ values for the white points used by the spaces below.
  // (Using the canonical XYZ triples makes the matrix tests unambiguous.)
  var WHITE = {
    D65: [0.95047, 1.0, 1.08883],
    D60: [0.95265, 1.0, 1.00883]
  };

  var PRIMARIES = {
    rec709: {
      label: 'Rec.709', white: 'D65',
      r: [0.64, 0.33], g: [0.30, 0.60], b: [0.15, 0.06]
    },
    p3: {
      label: 'DCI-P3 (D65)', white: 'D65',
      r: [0.680, 0.320], g: [0.265, 0.690], b: [0.150, 0.060]
    },
    ap1: {
      label: 'ACEScg (AP1)', white: 'D60',
      r: [0.713, 0.293], g: [0.165, 0.830], b: [0.128, 0.044]
    },
    ap0: {
      label: 'ACES2065-1 (AP0)', white: 'D60',
      r: [0.7347, 0.2653], g: [0.0, 1.0], b: [0.0001, -0.0770]
    },
    rec2020: {
      label: 'Rec.2020 (UHD / HDR)', white: 'D65',
      r: [0.708, 0.292], g: [0.170, 0.797], b: [0.131, 0.046]
    }
  };

  // Build the RGB→XYZ matrix from primaries and a white XYZ triple.
  function rgbToXYZMatrix(p, white) {
    var cols = [p.r, p.g, p.b].map(function (xy) {
      var x = xy[0], y = xy[1];
      return [x / y, 1, (1 - x - y) / y];
    });
    var M = [
      [cols[0][0], cols[1][0], cols[2][0]],
      [cols[0][1], cols[1][1], cols[2][1]],
      [cols[0][2], cols[1][2], cols[2][2]]
    ];
    var S = mat3Apply(mat3Inv(M), white);
    return [
      [M[0][0] * S[0], M[0][1] * S[1], M[0][2] * S[2]],
      [M[1][0] * S[0], M[1][1] * S[1], M[1][2] * S[2]],
      [M[2][0] * S[0], M[2][1] * S[1], M[2][2] * S[2]]
    ];
  }

  var SPACES = {};
  Object.keys(PRIMARIES).forEach(function (id) {
    var p = PRIMARIES[id];
    var toXYZ = rgbToXYZMatrix(p, WHITE[p.white]);
    SPACES[id] = {
      id: id,
      label: p.label,
      white: p.white,
      primaries: p,
      toXYZ: toXYZ,
      fromXYZ: mat3Inv(toXYZ)
    };
  });

  var BRADFORD = [
    [0.8951, 0.2664, -0.1614],
    [-0.7502, 1.7135, 0.0367],
    [0.0389, -0.0685, 1.0296]
  ];

  function adaptationMatrix(srcWhiteXYZ, dstWhiteXYZ) {
    var src = mat3Apply(BRADFORD, srcWhiteXYZ);
    var dst = mat3Apply(BRADFORD, dstWhiteXYZ);
    var D = [
      [dst[0] / src[0], 0, 0],
      [0, dst[1] / src[1], 0],
      [0, 0, dst[2] / src[2]]
    ];
    return mat3Mul(mat3Inv(BRADFORD), mat3Mul(D, BRADFORD));
  }

  var ADAPT_CACHE = {};
  function adaptXYZ(xyz, fromWhite, toWhite) {
    if (fromWhite === toWhite) return xyz.slice();
    var key = fromWhite + '>' + toWhite;
    if (!ADAPT_CACHE[key]) {
      ADAPT_CACHE[key] = adaptationMatrix(WHITE[fromWhite], WHITE[toWhite]);
    }
    return mat3Apply(ADAPT_CACHE[key], xyz);
  }

  function convert(rgb, fromId, toId) {
    var from = SPACES[fromId];
    var to = SPACES[toId];
    if (!from || !to) throw new Error('Unknown space: ' + fromId + ' / ' + toId);
    var xyz = mat3Apply(from.toXYZ, rgb);
    xyz = adaptXYZ(xyz, from.white, to.white);
    return mat3Apply(to.fromXYZ, xyz);
  }

  function xyzToXy(XYZ) {
    var s = XYZ[0] + XYZ[1] + XYZ[2];
    if (Math.abs(s) < 1e-15) return [0, 0];
    return [XYZ[0] / s, XYZ[1] / s];
  }

  function xyToXYZ(x, y, Y) {
    if (Y === undefined) Y = 1;
    if (Math.abs(y) < 1e-15) return [0, Y, 0];
    return [(x * Y) / y, Y, ((1 - x - y) * Y) / y];
  }

  function rgbToXYZ(rgb, spaceId) {
    var s = SPACES[spaceId];
    if (!s) throw new Error('Unknown space: ' + spaceId);
    return mat3Apply(s.toXYZ, rgb);
  }

  function xyzToRgb(xyz, spaceId) {
    var s = SPACES[spaceId];
    if (!s) throw new Error('Unknown space: ' + spaceId);
    return mat3Apply(s.fromXYZ, xyz);
  }

  // Hue-preserving sRGB gamut mapping for a swatch: move along the line toward
  // D65 white until every channel is non-negative, then normalise max(R,G,B) to 1.
  // Returns t = fraction of the original colour that survives (1 = no change).
  function gamutMapSRGB(rgb) {
    var min = Math.min(rgb[0], rgb[1], rgb[2]);
    var t = 1;
    var out;
    if (min >= 0) {
      out = [rgb[0], rgb[1], rgb[2]];
    } else {
      var sMax = 1;
      for (var i = 0; i < 3; i++) {
        if (rgb[i] < 0) sMax = Math.min(sMax, 1 / (1 - rgb[i]));
      }
      t = sMax;
      out = [
        1 + sMax * (rgb[0] - 1),
        1 + sMax * (rgb[1] - 1),
        1 + sMax * (rgb[2] - 1)
      ];
    }
    var max = Math.max(out[0], out[1], out[2]);
    if (max > 0) out = [out[0] / max, out[1] / max, out[2] / max];
    return {
      rgb: out,
      t: t,
      desaturated: t < 1 - 1e-12,
      clipped: min < -1e-12
    };
  }

  // Same hue-preserving move toward white, but for image pixels: it does NOT
  // brighten in-gamut colours. Only an out-of-range maximum is scaled down.
  function gamutMapSRGBImage(rgb) {
    var min = Math.min(rgb[0], rgb[1], rgb[2]);
    var t = 1;
    var out;
    if (min >= 0) {
      out = [rgb[0], rgb[1], rgb[2]];
    } else {
      var sMax = 1;
      for (var i = 0; i < 3; i++) {
        if (rgb[i] < 0) sMax = Math.min(sMax, 1 / (1 - rgb[i]));
      }
      t = sMax;
      out = [
        1 + sMax * (rgb[0] - 1),
        1 + sMax * (rgb[1] - 1),
        1 + sMax * (rgb[2] - 1)
      ];
    }
    var max = Math.max(out[0], out[1], out[2]);
    if (max > 1) out = [out[0] / max, out[1] / max, out[2] / max];
    return {
      rgb: out,
      t: t,
      desaturated: t < 1 - 1e-12,
      clipped: min < -1e-12
    };
  }

  // ---------------------------------------------------------------------------
  // ACES 1.x RRT+ODT approximation (Stephen Hill / BakingLab)
  // ---------------------------------------------------------------------------
  // The published GLSL mat3 constructor takes columns; these are stored
  // row-major, i.e. the transpose of the literal GLSL argument order.

  var HILL_INPUT = [
    [0.59719, 0.35458, 0.04823],
    [0.07600, 0.90834, 0.01566],
    [0.02840, 0.13383, 0.83777]
  ];
  var HILL_OUTPUT = [
    [1.60475, -0.53108, -0.07367],
    [-0.10208, 1.10813, -0.00605],
    [-0.00327, -0.07276, 1.07602]
  ];
  var HILL_INPUT_INV = mat3Inv(HILL_INPUT);

  function rrtOdtFit(v) {
    return v.map(function (x) {
      var a = x * (x + 0.0245786) - 0.000090537;
      var b = x * (0.983729 * x + 0.432951) + 0.238081;
      return a / b;
    });
  }

  // fullChain=true reproduces the literal BakingLab path:
  //   sRGB -> AP1 -> fit -> sRGB
  // Starting from AP1, that means AP1 -> sRGB -> AP1 first. No clamping.
  function hillACES(ap1, fullChain) {
    var v = ap1.slice();
    if (fullChain !== false) {
      v = mat3Apply(HILL_INPUT, mat3Apply(HILL_INPUT_INV, v));
    }
    return mat3Apply(HILL_OUTPUT, rrtOdtFit(v));
  }

  // ---------------------------------------------------------------------------
  // AgX (compact inset + sigmoid + outset)
  // ---------------------------------------------------------------------------
  // Matrices stored row-major (the published GLSL mat3 constructor is column-major).
  var AGX_INSET = [
    [0.856627153315983, 0.0951212405381588, 0.0482516061458583],
    [0.137318972929847, 0.761241990602591, 0.101439036467562],
    [0.11189821299995, 0.0767994186031903, 0.811302368396859]
  ];
  var AGX_OUTSET = [
    [1.1271005818144368, -0.11060664309660323, -0.016493938717834573],
    [-0.1413297634984383, 1.157823702216272, -0.016493938717834257],
    [-0.14132976349843826, -0.11060664309660294, 1.2519364065950405]
  ];
  var AGX_MIN_EV = -12.47393;
  var AGX_MAX_EV = 4.026069;

  function agxContrast(x) {
    var x2 = x * x;
    var x4 = x2 * x2;
    return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 -
           6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
  }

  // Input: linear sRGB. Output: display-linear sRGB. The final pow(2.2) is part
  // of the compact AgX port (it is not the display encode); the UI then applies
  // the exact sRGB OETF.
  function agx(linearSRGB) {
    var v = mat3Apply(AGX_INSET, linearSRGB);
    for (var i = 0; i < 3; i++) {
      v[i] = Math.max(v[i], 1e-10);
      v[i] = Math.log2(v[i]);
      v[i] = clamp((v[i] - AGX_MIN_EV) / (AGX_MAX_EV - AGX_MIN_EV), 0, 1);
      v[i] = agxContrast(v[i]);
    }
    v = mat3Apply(AGX_OUTSET, v);
    for (i = 0; i < 3; i++) v[i] = Math.pow(Math.max(v[i], 0), 2.2);
    return v;
  }

  // ---------------------------------------------------------------------------
  // Tone-map operators (all return display-linear sRGB)
  // ---------------------------------------------------------------------------
  function hableCurve(x) {
    var A = 0.15, B = 0.50, C = 0.10, D = 0.20, E = 0.02, F = 0.30;
    var v = Math.max(0, x - 0.004);
    return (v * (A * v + C * B) + D * E) / (v * (A * v + B) + D * F) - E / F;
  }
  var HABLE_WHITE = 1 / hableCurve(11.2);

  var TONEMAP = {
    clip: {
      id: 'clip', label: 'Clip', color: '#ff6b6b',
      mapLinear: function (rgb) {
        return [clamp(rgb[0], 0, 1), clamp(rgb[1], 0, 1), clamp(rgb[2], 0, 1)];
      }
    },
    reinhard: {
      id: 'reinhard', label: 'Reinhard', color: '#ffb454',
      mapLinear: function (rgb) {
        var L = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
        if (L <= 0) return [0, 0, 0];
        var Ld = L / (1 + L);
        return [rgb[0] * (Ld / L), rgb[1] * (Ld / L), rgb[2] * (Ld / L)];
      }
    },
    hable: {
      id: 'hable', label: 'Hable', color: '#57d9a3',
      mapLinear: function (rgb) {
        return rgb.map(function (v) { return hableCurve(Math.max(v, 0)) * HABLE_WHITE; });
      }
    },
    aces: {
      id: 'aces', label: 'ACES 1.x Hill', color: '#4cc2ff',
      mapAP1: function (ap1) { return hillACES(ap1, true); }
    },
    agx: {
      id: 'agx', label: 'AgX', color: '#c792ea',
      mapAP1: function (ap1) { return agx(convert(ap1, 'ap1', 'rec709')); }
    }
  };

  var TONEMAP_LIST = [
    TONEMAP.clip, TONEMAP.reinhard, TONEMAP.hable, TONEMAP.aces, TONEMAP.agx
  ];

  function toneMap(ap1, opId) {
    var op = TONEMAP[opId];
    if (!op) throw new Error('Unknown tone map: ' + opId);
    if (op.mapAP1) return op.mapAP1(ap1);
    return op.mapLinear(convert(ap1, 'ap1', 'rec709'));
  }

  // ---------------------------------------------------------------------------
  // ASC CDL
  // ---------------------------------------------------------------------------
  function cdl(rgb, slope, offset, power, sat) {
    var out = rgb.map(function (v) {
      var a = Math.max(v * slope + offset, 0);
      return Math.pow(a, power);
    });
    var luma = 0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2];
    return out.map(function (v) { return luma + sat * (v - luma); });
  }

  // ---------------------------------------------------------------------------
  // ARRI Wide Gamut 3 → ACES2065-1, straight from the ACES OCIO studio config.
  // ---------------------------------------------------------------------------
  var AWG3_TO_AP0 = [
    [0.680205505106279, 0.236136601606481, 0.0836578932872398],
    [0.0854149797421404, 1.01747087860704, -0.102885858349182],
    [0.00205652166929683, -0.0625625003847921, 1.06050597871549]
  ];
  var AP0_TO_AWG3 = mat3Inv(AWG3_TO_AP0);

  var AWG3 = {
    toAp0: function (rgb) { return mat3Apply(AWG3_TO_AP0, rgb); },
    fromAp0: function (rgb) { return mat3Apply(AP0_TO_AWG3, rgb); },
    fromAp1: function (ap1) { return mat3Apply(AP0_TO_AWG3, convert(ap1, 'ap1', 'ap0')); },
    toAp1: function (awg3) { return convert(mat3Apply(AWG3_TO_AP0, awg3), 'ap0', 'ap1'); },
    matrix: AWG3_TO_AP0
  };

  // ---------------------------------------------------------------------------
  // Interactive Pipeline Evaluator (Module 0)
  // ---------------------------------------------------------------------------
  var PIPELINE_ORDER = [
    'scene', 'sensor', 'log', 'file', 'idt',
    'working', 'grade', 'rrt', 'odt', 'display'
  ];

  var PIPELINE_PROBES = [
    { id: 'gray18', label: '18% Middle Gray', rgb: [0.18, 0.18, 0.18], desc: 'Standard middle-gray card (reflects 18% of light in scene-linear space)' },
    { id: 'window', label: 'Bright Window [24, 19, 13]', rgb: [24.0, 19.0, 13.0], desc: 'Sunlit window (+7 stops brighter than middle gray — far above screen 1.0)' },
    { id: 'emitter', label: 'Vivid Neon Red', rgb: [1.35, 0.04, 0.02], desc: 'Saturated wide-gamut AP1 light (outside a standard sRGB monitor triangle)' }
  ];

  var PIPELINE_DEBUG_PRESETS = [
    {
      id: 'missing-idt',
      label: '1. Missing IDT',
      slots: ['scene', 'sensor', 'log', 'file', null, 'working', 'grade', 'rrt', 'odt', 'display'],
      summary: 'Camera file skips the IDT (Input Device Transform) straight into ACEScg — LogC3 storage codes are treated as linear light.'
    },
    {
      id: 'grade-after-rrt',
      label: '2. Grade after RRT',
      slots: ['scene', 'sensor', 'log', 'file', 'idt', 'working', 'rrt', 'grade', 'odt', 'display'],
      summary: 'Color grade (CDL) sits after RRT tone mapping in display space — shadow lifts create milky haze and highlights clip.'
    },
    {
      id: 'log-to-display',
      label: '3. Log → Display',
      slots: ['scene', 'sensor', 'log', 'file', null, null, null, null, null, 'display'],
      summary: 'LogC3 storage file goes straight to the sRGB monitor with no IDT decode or tone mapping — image looks flat and pale.'
    },
    {
      id: 'missing-odt',
      label: '4. Missing ODT',
      slots: ['scene', 'sensor', 'log', 'file', 'idt', 'working', 'grade', 'rrt', null, 'display'],
      summary: 'Tone-mapped RRT output (still linear AP1) hits the sRGB monitor with no ODT — shadows crush dark and colors shift.'
    }
  ];

  var PIPELINE_GRADE = { slope: 1.12, offset: 0.015, power: 1.08, sat: 1.05 };
  var SENSOR_MAX_LIN = LogC3.decode(1);

  function convertAny(rgb, fromId, toId) {
    if (fromId === toId) return rgb.slice();
    var ap1 = fromId === 'awg3' ? AWG3.toAp1(rgb)
            : fromId === 'ap1' ? rgb.slice()
            : convert(rgb, fromId, 'ap1');
    if (toId === 'ap1') return ap1;
    if (toId === 'awg3') return AWG3.fromAp1(ap1);
    return convert(ap1, 'ap1', toId);
  }

  function safeRrtFit(v) {
    return v.map(function (x) {
      var a = x * (x + 0.0245786) - 0.000090537;
      var b = x * (0.983729 * x + 0.432951) + 0.238081;
      return Math.abs(b) < 1e-6 ? 0 : a / b;
    });
  }

  function stepPipelineStage(stageId, state, stepIdx, collectDiag) {
    var rgb = state.rgb;
    var domain = state.domain;
    var tf = state.tf;
    var gamut = state.gamut;
    var warnings = collectDiag ? [] : null;
    var clipped = false;
    var outRgb = rgb.slice();
    var outDomain = domain;
    var outTf = tf;
    var outGamut = gamut;

    if (stageId === 'scene') {
      if (collectDiag && (stepIdx > 0 || domain !== 'scene' || tf !== 'linear')) {
        warnings.push('Scene light belongs at the very start of the chain (physical light before any camera or file).');
      }
      outDomain = 'scene';
      outTf = 'linear';
      outGamut = 'ap1';
    } else if (stageId === 'sensor') {
      if (collectDiag) {
        if (domain !== 'scene') warnings.push('Sensor expects real-world scene light, not ' + domain + '-referred numbers.');
        if (tf !== 'linear') warnings.push('Sensor counts linear photons, not ' + tf + '-encoded values.');
      }
      var awg = convertAny(rgb, gamut, 'awg3');
      for (var si = 0; si < 3; si++) {
        if (awg[si] < 0 || awg[si] > SENSOR_MAX_LIN) clipped = true;
        outRgb[si] = clamp(awg[si], 0, SENSOR_MAX_LIN);
      }
      outDomain = 'scene';
      outTf = 'linear';
      outGamut = 'awg3';
    } else if (stageId === 'log') {
      if (collectDiag) {
        if (tf !== 'linear') warnings.push('Double encoding: Log encode expects linear light, but received ' + tf + ' values.');
        if (domain === 'display') warnings.push('Applying Log encode to display-referred pixels squeezes an already tone-mapped image.');
      }
      for (var li = 0; li < 3; li++) {
        outRgb[li] = LogC3.encode(Math.max(rgb[li], 0));
      }
      outDomain = 'storage';
      outTf = 'logc3';
    } else if (stageId === 'file') {
      if (collectDiag) {
        if (tf === 'linear') warnings.push('Highlight clip: 10-bit integer files store 0.0–1.0 only, so un-logged HDR values above 1.0 are cut off!');
        if (domain === 'display') warnings.push('Camera file expects log-encoded storage values, not display-referred pixels.');
      }
      for (var fi = 0; fi < 3; fi++) {
        if (rgb[fi] < -1e-6 || rgb[fi] > 1 + 1e-6) clipped = true;
        outRgb[fi] = Math.round(clamp(rgb[fi], 0, 1) * 1023) / 1023;
      }
      outDomain = domain === 'display' ? 'display' : 'storage';
    } else if (stageId === 'idt') {
      if (collectDiag) {
        if (tf !== 'logc3') warnings.push('IDT expects LogC3 camera storage numbers, but received ' + tf + ' — decoding anyway distorts contrast.');
        if (gamut !== 'awg3') warnings.push('IDT expects ARRI Wide Gamut 3 (AWG3) camera colors, but received ' + gamut + '.');
        if (domain === 'display') warnings.push('Applying a camera IDT to display-referred pixels invents fake highlights and bends midtones.');
      }
      var linCam = [LogC3.decode(rgb[0]), LogC3.decode(rgb[1]), LogC3.decode(rgb[2])];
      outRgb = AWG3.toAp1(linCam);
      outDomain = 'scene';
      outTf = 'linear';
      outGamut = 'ap1';
    } else if (stageId === 'working') {
      if (collectDiag) {
        if (tf !== 'linear') warnings.push('ACEScg working space received ' + tf + ' values instead of linear light — missing IDT breaks blurs, glows, and merges.');
        if (domain === 'display') warnings.push('ACEScg working space received display-referred pixels instead of scene-referred light.');
        if (gamut !== 'ap1' && gamut !== 'ap0') warnings.push('Colors are still in ' + gamut + ' instead of ACES AP1 — missing IDT primary conversion.');
      }
      if (gamut === 'ap0') {
        outRgb = convert(rgb, 'ap0', 'ap1');
        outGamut = 'ap1';
      }
      if (domain !== 'display') outDomain = 'scene';
    } else if (stageId === 'grade') {
      if (domain === 'display') {
        if (collectDiag) {
          warnings.push('Grade placed after RRT! Adjusting shadows and gain on display-referred pixels lifts black into haze and clips highlights.');
        }
        outRgb = cdl(rgb, PIPELINE_GRADE.slope, PIPELINE_GRADE.offset, PIPELINE_GRADE.power, PIPELINE_GRADE.sat);
      } else if (tf !== 'linear') {
        if (collectDiag) {
          warnings.push('Grading received ' + tf + ' instead of scene-linear ACEScg (likely missing IDT).');
        }
        outRgb = cdl(rgb, PIPELINE_GRADE.slope, PIPELINE_GRADE.offset, PIPELINE_GRADE.power, PIPELINE_GRADE.sat);
      } else {
        var cct = [ACEScct.encode(rgb[0]), ACEScct.encode(rgb[1]), ACEScct.encode(rgb[2])];
        var graded = cdl(cct, PIPELINE_GRADE.slope, PIPELINE_GRADE.offset, PIPELINE_GRADE.power, PIPELINE_GRADE.sat);
        outRgb = [ACEScct.decode(graded[0]), ACEScct.decode(graded[1]), ACEScct.decode(graded[2])];
      }
    } else if (stageId === 'rrt') {
      if (collectDiag) {
        if (domain === 'display') warnings.push('Double tone mapping: RRT received values that were already display-referred.');
        if (tf !== 'linear') warnings.push('RRT expects straight scene-linear light, but received ' + tf + ' — lifted log shadows turn milky.');
        if (gamut !== 'ap1') warnings.push('RRT expects ACES AP1 primaries, but received ' + gamut + ' — colors will shift.');
      }
      outRgb = safeRrtFit(rgb);
      outDomain = 'display';
      outTf = 'linear';
    } else if (stageId === 'odt') {
      if (collectDiag) {
        if (domain !== 'display') warnings.push('ODT placed before RRT! Scene highlights above 1.0 clip flat because the RRT S-curve has not rolled them off yet.');
        if (tf !== 'linear') warnings.push('ODT expects display-linear numbers from the RRT, but received ' + tf + ' — double curve applied.');
      }
      var lin709 = gamut === 'ap1' ? mat3Apply(HILL_OUTPUT, rgb) : convertAny(rgb, gamut, 'rec709');
      var gm = gamutMapSRGBImage(lin709);
      if (gm.clipped || Math.max(gm.rgb[0], gm.rgb[1], gm.rgb[2]) > 1 + 1e-6) clipped = true;
      outRgb = [
        sRGB.encode(clamp(gm.rgb[0], 0, 1)),
        sRGB.encode(clamp(gm.rgb[1], 0, 1)),
        sRGB.encode(clamp(gm.rgb[2], 0, 1))
      ];
      outDomain = 'display';
      outTf = 'srgb';
      outGamut = 'rec709';
    } else if (stageId === 'display') {
      if (collectDiag) {
        if (domain !== 'display' && tf === 'logc3') {
          warnings.push('Log sent straight to Monitor! The screen expects sRGB numbers, not LogC3 — image looks pale, gray, and washed out.');
        } else if (domain !== 'display') {
          warnings.push('Monitor received raw ' + domain + ' (' + tf + ') numbers — skipping RRT and ODT makes midtones dark and clips bright highlights.');
        } else if (tf !== 'srgb') {
          warnings.push('Missing ODT! Monitor received raw linear ' + gamut + ' from RRT without sRGB encoding — shadows crush too dark and colors shift.');
        } else if (gamut !== 'rec709') {
          warnings.push('Monitor gamut mismatch: expected Rec.709 / sRGB primaries, but received ' + gamut + '.');
        }
      }
      for (var di = 0; di < 3; di++) {
        if (rgb[di] < -1e-6 || rgb[di] > 1 + 1e-6) clipped = true;
        outRgb[di] = Math.round(clamp(rgb[di], 0, 1) * 255) / 255;
      }
      outDomain = 'display';
      outTf = 'srgb';
      outGamut = 'rec709';
    }

    return {
      rgb: outRgb,
      domain: outDomain,
      tf: outTf,
      gamut: outGamut,
      clipped: clipped,
      warnings: warnings,
      ok: warnings ? warnings.length === 0 : true
    };
  }

  function evalPipeline(slots, rgbIn) {
    var cur = {
      rgb: rgbIn.slice(),
      domain: 'scene',
      tf: 'linear',
      gamut: 'ap1',
      clipped: false
    };
    var slotResults = [];
    var allWarnings = [];
    var activeCount = 0;

    for (var i = 0; i < slots.length; i++) {
      var id = slots[i];
      if (!id) {
        slotResults.push({
          slotIndex: i,
          stageId: null,
          active: false,
          inState: { rgb: cur.rgb.slice(), domain: cur.domain, tf: cur.tf, gamut: cur.gamut },
          outState: { rgb: cur.rgb.slice(), domain: cur.domain, tf: cur.tf, gamut: cur.gamut },
          clipped: false,
          warnings: [],
          ok: true
        });
        continue;
      }
      var inCopy = { rgb: cur.rgb.slice(), domain: cur.domain, tf: cur.tf, gamut: cur.gamut };
      var next = stepPipelineStage(id, cur, activeCount, true);
      activeCount++;
      next.warnings.forEach(function (w) {
        allWarnings.push({ slotIndex: i, stageId: id, message: w });
      });
      slotResults.push({
        slotIndex: i,
        stageId: id,
        active: true,
        inState: inCopy,
        outState: { rgb: next.rgb.slice(), domain: next.domain, tf: next.tf, gamut: next.gamut },
        clipped: next.clipped,
        warnings: next.warnings,
        ok: next.ok
      });
      cur = next;
    }

    var exactMatches = 0;
    for (var k = 0; k < PIPELINE_ORDER.length; k++) {
      if (slots[k] === PIPELINE_ORDER[k]) exactMatches++;
    }
    var structuralOk = slots.length === PIPELINE_ORDER.length && exactMatches === PIPELINE_ORDER.length;

    return {
      slots: slotResults,
      final: {
        rgb: cur.rgb.slice(),
        domain: cur.domain,
        tf: cur.tf,
        gamut: cur.gamut,
        emittedNits: [
          sRGB.decode(clamp(cur.rgb[0], 0, 1)) * 100,
          sRGB.decode(clamp(cur.rgb[1], 0, 1)) * 100,
          sRGB.decode(clamp(cur.rgb[2], 0, 1)) * 100
        ]
      },
      warnings: allWarnings,
      exactMatches: exactMatches,
      structuralOk: structuralOk,
      healthy: structuralOk && allWarnings.length === 0
    };
  }

  function evalPipelinePixel(stageIds, rgbIn, stopIndex) {
    var cur = { rgb: rgbIn.slice(), domain: 'scene', tf: 'linear', gamut: 'ap1' };
    var limit = stopIndex === undefined ? stageIds.length - 1 : stopIndex;
    var stepIdx = 0;
    for (var i = 0; i <= limit && i < stageIds.length; i++) {
      var id = stageIds[i];
      if (!id) continue;
      cur = stepPipelineStage(id, cur, stepIdx, false);
      stepIdx++;
    }
    return cur;
  }

  // ---------------------------------------------------------------------------
  // Display Output (ODT) targets & 2-stage RRT -> ODT evaluator (Modules 7 & 8)
  // ---------------------------------------------------------------------------
  var D60_UNADAPTED_RAW = mat3Mul(SPACES.rec709.fromXYZ, SPACES.ap1.toXYZ);
  var D60_WHITE_IN_709 = mat3Apply(D60_UNADAPTED_RAW, [1, 1, 1]);
  var D60_SCALE = 1 / Math.max(D60_WHITE_IN_709[0], D60_WHITE_IN_709[1], D60_WHITE_IN_709[2]);
  var D60_UNADAPTED_TO_709 = D60_UNADAPTED_RAW.map(function (row) {
    return [row[0] * D60_SCALE, row[1] * D60_SCALE, row[2] * D60_SCALE];
  });

  var ODT_TARGETS = [
    {
      id: 'missing',
      label: 'Missing ODT (Raw Linear RRT)',
      short: 'Missing ODT',
      nukeV2: 'None built-in (RRT without ODT)',
      nukeV2Bypass: 'Raw (no RRT, no ODT)',
      gamut: 'AP1 (no matrix)',
      white: 'D60 (unadapted)',
      curve: 'Linear (no EOTF)',
      peakNits: 100,
      rawOnSdr: true,
      note: 'No hardware matrix and no display gamma: raw linear RRT numbers go straight to the monitor, leaving shadows dark and colors shifted.'
    },
    {
      id: 'srgb',
      label: 'sRGB Computer Monitor',
      short: 'sRGB (100 nit)',
      nukeV2: 'ACES 1.0 - SDR Video (sRGB - Display)',
      nukeV2Bypass: 'Un-tone-mapped (sRGB - Display)',
      gamut: 'Rec.709',
      white: 'D65 (Bradford adapted)',
      curve: 'sRGB (~2.2 piecewise)',
      peakNits: 100,
      rawOnSdr: false,
      note: 'Standard computer monitor ODT: converts ACES D60 -> Rec.709 D65 and applies the sRGB encoding curve.'
    },
    {
      id: 'rec709_24',
      label: 'Rec.709 Broadcast TV',
      short: 'Rec.709 (Broadcast)',
      nukeV2: 'ACES 1.0 - SDR Video (Rec.1886 Rec.709 - Display)',
      nukeV2Bypass: 'Un-tone-mapped (Rec.1886 Rec.709 - Display)',
      gamut: 'Rec.709',
      white: 'D65 (Bradford adapted)',
      curve: 'BT.709 / Gamma 2.4 system',
      peakNits: 100,
      rawOnSdr: true,
      note: 'Encodes for a dim-room Gamma 2.4 broadcast TV (4.5x shadow toe vs sRGB 12.92x), making shadows visibly punchier than bright-room sRGB.'
    },
    {
      id: 'srgb_d60',
      label: 'sRGB (D60 Sim.)',
      short: 'sRGB (D60 Sim.)',
      nukeV2: 'ACES 1.0 - SDR Video (D60 sim on D65) (sRGB - Display)',
      nukeV2Bypass: 'Un-tone-mapped (sRGB - Display)',
      gamut: 'Rec.709',
      white: 'D60 simulated on D65',
      curve: 'sRGB (~2.2 piecewise)',
      peakNits: 100,
      rawOnSdr: false,
      note: 'Skips Bradford D60->D65 white-point adaptation so ACES neutral D60 white stays warm/creamy on a D65 monitor.'
    },
    {
      id: 'p3_cinema',
      label: 'DCI-P3 Cinema',
      short: 'DCI-P3 (Gamma 2.6)',
      nukeV2: 'ACES 1.0 - SDR Cinema (P3-D65 - Display)',
      nukeV2Bypass: 'Un-tone-mapped (P3-D65 - Display)',
      gamut: 'DCI-P3',
      white: 'D65 (P3 primaries)',
      curve: 'Power 1 / 2.6 (Theater)',
      peakNits: 48,
      rawOnSdr: true,
      note: 'Maps into wider DCI-P3 primaries with a Gamma 2.6 projector curve; raw codes look slightly lifted & shifted on a 2.2 sRGB screen.'
    },
    {
      id: 'pq_hdr',
      label: 'HDR10 / PQ (1,000 nit)',
      short: 'PQ HDR10 (1,000 nit)',
      nukeV2: 'ACES 1.1 - HDR Video (1000 nits _Rec.2020 lim) (Rec.2100-PQ - Display)',
      nukeV2Bypass: 'Un-tone-mapped (Rec.2100-PQ - Display)',
      gamut: 'Rec.2020',
      white: 'D65 (Rec.2020)',
      curve: 'SMPTE ST 2084 (PQ)',
      peakNits: 1000,
      rawOnSdr: true,
      note: 'Uses the analytic SDR filmic RRT curve scaled to 1,000 display nits before Rec.2020 + ST 2084 PQ encoding; raw PQ codes look flat/washed on SDR.'
    }
  ];

  var ODT_MAP = {};
  ODT_TARGETS.forEach(function (t) { ODT_MAP[t.id] = t; });

  function rrtOnly(ap1, mode) {
    if (mode === 'bypass') {
      return [clamp(ap1[0], 0, 1), clamp(ap1[1], 0, 1), clamp(ap1[2], 0, 1)];
    }
    var r = safeRrtFit(ap1);
    return [Math.max(0, r[0]), Math.max(0, r[1]), Math.max(0, r[2])];
  }

  function applyODT(rrtAp1, targetId) {
    var spec = ODT_MAP[targetId] || ODT_MAP.srgb;
    var rrt = rrtAp1.slice();
    if (spec.id === 'missing') {
      return {
        rgb: [clamp(rrt[0], 0, 1), clamp(rrt[1], 0, 1), clamp(rrt[2], 0, 1)],
        target: spec
      };
    }
    var linTarget;
    if (spec.id === 'srgb' || spec.id === 'rec709_24') {
      linTarget = mat3Apply(HILL_OUTPUT, rrt);
    } else if (spec.id === 'srgb_d60') {
      linTarget = mat3Apply(D60_UNADAPTED_TO_709, rrt);
    } else if (spec.id === 'p3_cinema') {
      linTarget = convert(rrt, 'ap1', 'p3');
    } else { // pq_hdr
      linTarget = convert(rrt, 'ap1', 'rec2020');
    }

    var gm = gamutMapSRGBImage(linTarget);
    var c = gm.rgb;
    var encoded;
    if (spec.id === 'rec709_24') {
      encoded = c.map(function (v) { return Rec709.encode(clamp(v, 0, 1)); });
    } else if (spec.id === 'p3_cinema') {
      encoded = c.map(function (v) { return Math.pow(clamp(v, 0, 1), 1 / 2.6); });
    } else if (spec.id === 'pq_hdr') {
      // Scale 0..1 RRT output cleanly to 0..1,000 nits (0.10 of 10,000-nit PQ ceiling)
      encoded = c.map(function (v) { return PQ.encode(clamp(v, 0, 1) * 0.1); });
    } else {
      encoded = c.map(function (v) { return sRGB.encode(clamp(v, 0, 1)); });
    }
    return {
      rgb: encoded,
      clipped: gm.clipped,
      desaturated: gm.desaturated,
      target: spec
    };
  }

  function evalDisplayChain(ap1, opts) {
    var o = opts || {};
    var gain = o.exposure ? Math.pow(2, o.exposure) : 1;
    var scene = [ap1[0] * gain, ap1[1] * gain, ap1[2] * gain];
    var rrt = rrtOnly(scene, o.rrtMode || 'aces');
    var odt = applyODT(rrt, o.odtId || 'srgb');
    return {
      scene: scene,
      rrt: rrt,
      odt: odt
    };
  }

  // ---------------------------------------------------------------------------
  // Transfer function registry
  // ---------------------------------------------------------------------------

  var TF_LIST = [
    { id: 'srgb', label: 'sRGB', short: 'sRGB', color: '#4cc2ff', domain: 'scene', encode: sRGB.encode, decode: sRGB.decode },
    { id: 'rec709', label: 'Rec.709', short: '709', color: '#57d9a3', domain: 'scene', encode: Rec709.encode, decode: Rec709.decode },
    { id: 'logc3', label: 'LogC3 (EI800)', short: 'LogC3', color: '#ffb454', domain: 'scene', encode: LogC3.encode, decode: LogC3.decode },
    { id: 'logc4', label: 'LogC4', short: 'LogC4', color: '#ff8a5c', domain: 'scene', encode: LogC4.encode, decode: LogC4.decode },
    { id: 'acescct', label: 'ACEScct', short: 'ACEScct', color: '#c792ea', domain: 'scene', encode: ACEScct.encode, decode: ACEScct.decode },
    { id: 'pq', label: 'PQ (ST 2084)', short: 'PQ', color: '#ff6b9d', domain: 'nits', encode: PQ.encode, decode: PQ.decode },
    { id: 'hlg', label: 'HLG (BT.2100)', short: 'HLG', color: '#9ad0ff', domain: 'relative', encode: HLG.encode, decode: HLG.decode }
  ];

  var TF = {};
  TF_LIST.forEach(function (t) { TF[t.id] = t; });

  // The identity transform is deliberately not part of the seven-curve
  // teaching set, but the Two Axes module needs it as a container.
  var LINEAR = {
    id: 'linear', label: 'Linear', short: 'Linear', color: '#e9f1f8',
    domain: 'scene',
    encode: function (x) { return x; },
    decode: function (y) { return y; }
  };

  // -------------------------------------------------------------------------
  // Look-Up Tables (1D / 3D .cube presets & Log Shaper Sandwich)
  // -------------------------------------------------------------------------
  function build1DLut(fn, size) {
    var n = size || 33;
    var arr = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      var u = i / (n - 1);
      var out = fn([u, u, u]);
      arr[i * 3] = out[0];
      arr[i * 3 + 1] = out[1];
      arr[i * 3 + 2] = out[2];
    }
    return { size: n, data: arr };
  }

  function sample1DLut(lut, rgb) {
    var n = lut.size;
    var d = lut.data;
    var out = [0, 0, 0];
    for (var ch = 0; ch < 3; ch++) {
      var x = clamp(rgb[ch], 0, 1) * (n - 1);
      var i0 = Math.floor(x);
      var i1 = Math.min(n - 1, i0 + 1);
      var t = x - i0;
      var v0 = d[i0 * 3 + ch];
      var v1 = d[i1 * 3 + ch];
      out[ch] = v0 + (v1 - v0) * t;
    }
    return out;
  }

  function build3DLut(fn, size) {
    var n = size || 17;
    var arr = new Float32Array(n * n * n * 3);
    var idx = 0;
    // Standard .cube order: R varies fastest, then G, then B
    for (var b = 0; b < n; b++) {
      var fb = b / (n - 1);
      for (var g = 0; g < n; g++) {
        var fg = g / (n - 1);
        for (var r = 0; r < n; r++) {
          var fr = r / (n - 1);
          var out = fn([fr, fg, fb]);
          arr[idx++] = out[0];
          arr[idx++] = out[1];
          arr[idx++] = out[2];
        }
      }
    }
    return { size: n, data: arr };
  }

  function sample3DLut(lut, rgb) {
    var n = lut.size;
    var d = lut.data;
    var rx = clamp(rgb[0], 0, 1) * (n - 1);
    var gx = clamp(rgb[1], 0, 1) * (n - 1);
    var bx = clamp(rgb[2], 0, 1) * (n - 1);
    var r0 = Math.floor(rx), r1 = Math.min(n - 1, r0 + 1), fr = rx - r0;
    var g0 = Math.floor(gx), g1 = Math.min(n - 1, g0 + 1), fg = gx - g0;
    var b0 = Math.floor(bx), b1 = Math.min(n - 1, b0 + 1), fb = bx - b0;

    function at(r, g, b) {
      return ((b * n + g) * n + r) * 3;
    }
    var i000 = at(r0, g0, b0), i100 = at(r1, g0, b0);
    var i010 = at(r0, g1, b0), i110 = at(r1, g1, b0);
    var i001 = at(r0, g0, b1), i101 = at(r1, g0, b1);
    var i011 = at(r0, g1, b1), i111 = at(r1, g1, b1);

    var out = [0, 0, 0];
    for (var ch = 0; ch < 3; ch++) {
      var c00 = d[i000 + ch] + (d[i100 + ch] - d[i000 + ch]) * fr;
      var c10 = d[i010 + ch] + (d[i110 + ch] - d[i010 + ch]) * fr;
      var c01 = d[i001 + ch] + (d[i101 + ch] - d[i001 + ch]) * fr;
      var c11 = d[i011 + ch] + (d[i111 + ch] - d[i011 + ch]) * fr;
      var c0 = c00 + (c10 - c00) * fg;
      var c1 = c01 + (c11 - c01) * fg;
      out[ch] = c0 + (c1 - c0) * fb;
    }
    return out;
  }

  function sContrastAroundGray(v, strength) {
    var x = clamp(v, 0, 1);
    var p = 0.4136; // ACEScct(0.18)
    var norm = x <= p ? (x / p) : ((x - p) / (1 - p));
    return x <= p
      ? p * Math.pow(norm, strength)
      : p + (1 - p) * (1 - Math.pow(1 - norm, strength));
  }

  var LUT_PRESETS = [
    {
      id: 'oned_contrast',
      dim: 1,
      displayBaked: false,
      label: '1D S-Contrast (.cube)',
      short: '1D Curve (33×1)',
      cubeHeader: 'LUT_1D_SIZE 33',
      nukeNode: 'ACEScg → ACEScct → OCIOFileTransform (1D .cube) → ACEScg',
      note: 'Bends brightness along one shared curve per R, G, B channel. Never shifts hues or mixes channels, so it cannot do split-toning.'
    },
    {
      id: 'lmt_show',
      dim: 3,
      displayBaked: false,
      label: '3D Show Look · LMT (.cube)',
      short: '3D LMT (17×17×17)',
      cubeHeader: 'LUT_3D_SIZE 17',
      nukeNode: 'ACEScg → ACEScct → OCIOFileTransform (3D LMT .cube) → ACEScg',
      note: 'True 3D cube: cools shadows teal-slate and warms sunlit highlights golden while staying anchored at mid-gray—impossible in any 1D LUT.'
    },
    {
      id: 'kodak_2383',
      dim: 3,
      displayBaked: true,
      label: '3D Show Print LUT · 2383-Style',
      short: '3D Display LUT (2383)',
      cubeHeader: 'LUT_3D_SIZE 17  # Look + S-curve + Rec.709 ODT',
      nukeNode: 'Log / ACEScct [0..1] → OCIOFileTransform (2383 .cube) → Monitor',
      note: 'Classic pre-ACES Display LUT: bundles creative print palette + film shoulder (RRT) + Rec.709 screen gamma into one 0..1 cube (output is display-referred!).'
    }
  ];

  var LUT_PRESET_MAP = {};
  LUT_PRESETS.forEach(function (p) { LUT_PRESET_MAP[p.id] = p; });

  var LUT_CACHES = null;
  function ensureLutTables() {
    if (LUT_CACHES) return LUT_CACHES;
    var l1 = build1DLut(function (rgb) {
      return rgb.map(function (v) { return sContrastAroundGray(v, 1.32); });
    }, 33);
    var lShow = build3DLut(function (rgb) {
      var c0 = sContrastAroundGray(rgb[0], 1.16);
      var c1 = sContrastAroundGray(rgb[1], 1.16);
      var c2 = sContrastAroundGray(rgb[2], 1.16);
      var y = 0.2722 * c0 + 0.6741 * c1 + 0.0537 * c2;
      var sh = y < 0.38 ? Math.pow((0.38 - y) / 0.38, 1.45) : 0;
      var hi = y > 0.56 ? Math.pow((y - 0.56) / 0.44, 1.25) : 0;
      // Split-tone cool cyan shadows, warm golden highlights, richer foliage greens
      var grn = Math.max(0, c1 - Math.max(c0, c2));
      var r = c0 - 0.038 * sh + 0.042 * hi - 0.045 * grn;
      var g = c1 + 0.010 * sh + 0.012 * hi;
      var b = c2 + 0.050 * sh - 0.048 * hi + 0.032 * grn;
      return [clamp(r, 0, 1), clamp(g, 0, 1), clamp(b, 0, 1)];
    }, 17);
    var l2383 = build3DLut(function (rgb) {
      // Treat [0..1] input as ACEScct log, tint mid/shadows filmic, then bake RRT + ODT
      var ap1 = [
        ACEScct.decode(rgb[0]),
        ACEScct.decode(rgb[1]),
        ACEScct.decode(rgb[2])
      ];
      // Classic print emulsion crosstalk (richer reds, cooler shadows, clean blues)
      var mx = [
        ap1[0] * 1.05 - ap1[1] * 0.03 + ap1[2] * 0.01,
        ap1[1] * 1.01 - ap1[0] * 0.02 + ap1[2] * 0.02,
        ap1[2] * 1.02 - ap1[0] * 0.04 + ap1[1] * 0.02
      ];
      mx = [Math.max(0, mx[0]), Math.max(0, mx[1]), Math.max(0, mx[2])];
      var rrt = safeRrtFit(mx);
      var rec = mat3Apply(HILL_OUTPUT, rrt);
      var y = 0.2126 * rec[0] + 0.7152 * rec[1] + 0.0722 * rec[2];
      var toe = y < 0.08 ? (0.08 - y) / 0.08 : 0;
      rec[0] = clamp(rec[0] * 0.99 - 0.008 * toe, 0, 1);
      rec[1] = clamp(rec[1] * 1.00 - 0.002 * toe, 0, 1);
      rec[2] = clamp(rec[2] * 0.97 + 0.014 * toe, 0, 1);
      return [
        sRGB.encode(rec[0]),
        sRGB.encode(rec[1]),
        sRGB.encode(rec[2])
      ];
    }, 17);
    LUT_CACHES = { oned_contrast: l1, lmt_show: lShow, kodak_2383: l2383 };
    return LUT_CACHES;
  }

  function sampleLutPreset(presetId, rgb01) {
    var tables = ensureLutTables();
    var p = LUT_PRESET_MAP[presetId] || LUT_PRESET_MAP.lmt_show;
    var tab = tables[p.id];
    return p.dim === 1 ? sample1DLut(tab, rgb01) : sample3DLut(tab, rgb01);
  }

  function evalLutChain(ap1Rgb, opts) {
    opts = opts || {};
    var p = LUT_PRESET_MAP[opts.presetId] || LUT_PRESET_MAP.lmt_show;
    var wrap = opts.wrapMode === 'clip' ? 'clip' : 'shaper';
    var gain = Math.pow(2, opts.exposure || 0);
    var compIn = [ap1Rgb[0] * gain, ap1Rgb[1] * gain, ap1Rgb[2] * gain];

    var rawIn = wrap === 'shaper'
      ? [ACEScct.encode(compIn[0]), ACEScct.encode(compIn[1]), ACEScct.encode(compIn[2])]
      : compIn.slice();

    var clipped = rawIn[0] > 1.0001 || rawIn[1] > 1.0001 || rawIn[2] > 1.0001 ||
                  rawIn[0] < -0.0001 || rawIn[1] < -0.0001 || rawIn[2] < -0.0001;
    var lutIn = [clamp(rawIn[0], 0, 1), clamp(rawIn[1], 0, 1), clamp(rawIn[2], 0, 1)];
    var lutOut = sampleLutPreset(p.id, lutIn);

    var compOut, viewerOut;
    if (p.displayBaked) {
      // 2383-style LUT already outputs Rec.709/sRGB display code values [0..1]
      compOut = lutOut.slice();
      viewerOut = lutOut.slice();
    } else if (wrap === 'shaper') {
      // Full Shaper Sandwich: ACEScg -> ACEScct -> .cube -> back to linear ACEScg!
      compOut = [
        ACEScct.decode(lutOut[0]),
        ACEScct.decode(lutOut[1]),
        ACEScct.decode(lutOut[2])
      ];
      viewerOut = applyODT(rrtOnly(compOut, 'aces'), 'srgb').rgb;
    } else {
      // Buggy direct linear feed into a 0..1 LUT without un-log shaper
      compOut = lutOut.slice();
      viewerOut = applyODT(rrtOnly(compOut, 'aces'), 'srgb').rgb;
    }

    return {
      preset: p,
      wrapMode: wrap,
      compIn: compIn,
      rawIn: rawIn,
      lutIn: lutIn,
      lutOut: lutOut,
      compOut: compOut,
      viewerOut: viewerOut,
      clipped: clipped
    };
  }

  return {
    // math helpers
    clamp: clamp,
    mat3Apply: mat3Apply,
    mat3Mul: mat3Mul,
    mat3Inv: mat3Inv,

    // transfer functions
    tf: TF,
    tfList: TF_LIST,
    srgb: sRGB,
    rec709: Rec709,
    logc3: LogC3,
    logc4: LogC4,
    acescct: ACEScct,
    pq: PQ,
    hlg: HLG,

    // color spaces
    white: WHITE,
    primaries: PRIMARIES,
    spaces: SPACES,
    linear: LINEAR,
    rgbToXYZMatrix: rgbToXYZMatrix,
    bradford: adaptationMatrix,
    adaptXYZ: adaptXYZ,
    convert: convert,
    xyzToXy: xyzToXy,
    xyToXYZ: xyToXYZ,
    rgbToXYZ: rgbToXYZ,
    xyzToRgb: xyzToRgb,
    gamutMapSRGB: gamutMapSRGB,
    gamutMapSRGBImage: gamutMapSRGBImage,

    // tone mapping
    hill: {
      input: HILL_INPUT,
      output: HILL_OUTPUT,
      inputInv: HILL_INPUT_INV,
      fit: rrtOdtFit,
      aces: hillACES
    },
    agx: {
      inset: AGX_INSET,
      outset: AGX_OUTSET,
      contrast: agxContrast,
      transform: agx
    },
    tonemap: TONEMAP,
    tonemapList: TONEMAP_LIST,
    toneMap: toneMap,
    rrt: rrtOnly,
    odt: {
      list: ODT_TARGETS,
      byId: function (id) { return ODT_MAP[id] || ODT_MAP.srgb; },
      apply: applyODT,
      eval: evalDisplayChain
    },
    cdl: cdl,
    awg3: AWG3,
    lut: {
      list: LUT_PRESETS,
      byId: function (id) { return LUT_PRESET_MAP[id] || LUT_PRESET_MAP.lmt_show; },
      table: function (id) { return ensureLutTables()[id]; },
      sample: sampleLutPreset,
      eval: evalLutChain
    },
    pipeline: {
      order: PIPELINE_ORDER,
      probes: PIPELINE_PROBES,
      debugPresets: PIPELINE_DEBUG_PRESETS,
      gradeParams: PIPELINE_GRADE,
      convertAny: convertAny,
      eval: evalPipeline,
      evalPixel: evalPipelinePixel
    }
  };
});
