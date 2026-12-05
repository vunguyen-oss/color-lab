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
    cdl: cdl,
    awg3: AWG3
  };
});
