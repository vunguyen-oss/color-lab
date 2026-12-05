/* Color Lab — compression primitives: quantisation, YCbCr, chroma subsampling, 8×8 DCT. */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function quantize(v, bits) {
    var levels = Math.pow(2, bits) - 1;
    return Math.round(clamp(v, 0, 1) * levels) / levels;
  }

  function hash(x, y, c) {
    var h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(c, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }

  function dither(x, y, c) { return hash(x, y, c) - 0.5; }

  // Rec.709 YCbCr, Cb/Cr centred on zero.
  function rgbToYCbCr(rgb) {
    var r = rgb[0], g = rgb[1], b = rgb[2];
    var Y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return [Y, (b - Y) / 1.8556, (r - Y) / 1.5748];
  }

  function yCbCrToRgb(Y, Cb, Cr) {
    var r = Y + 1.5748 * Cr;
    var b = Y + 1.8556 * Cb;
    var g = (Y - 0.2126 * r - 0.0722 * b) / 0.7152;
    return [r, g, b];
  }

  // mode: '444' | '422' | '420'
  function subsample(Y, Cb, Cr, w, h, mode) {
    if (mode === '444') return { Y: Y, Cb: Cb, Cr: Cr };
    var Cb2 = new Float32Array(w * h);
    var Cr2 = new Float32Array(w * h);
    var bx = mode === '422' ? 2 : 2;
    var by = mode === '422' ? 1 : 2;
    for (var y = 0; y < h; y += by) {
      for (var x = 0; x < w; x += bx) {
        var sy = 0, scb = 0, scr = 0, n = 0;
        for (var yy = y; yy < Math.min(y + by, h); yy++) {
          for (var xx = x; xx < Math.min(x + bx, w); xx++) {
            var i = yy * w + xx;
            sy += Y[i]; scb += Cb[i]; scr += Cr[i]; n++;
          }
        }
        var yA = sy / n, cbA = scb / n, crA = scr / n;
        for (var yb = y; yb < Math.min(y + by, h); yb++) {
          for (var xb = x; xb < Math.min(x + bx, w); xb++) {
            var j = yb * w + xb;
            Cb2[j] = cbA; Cr2[j] = crA;
          }
        }
      }
    }
    return { Y: Y, Cb: Cb2, Cr: Cr2 };
  }

  function dct2(block) {
    var out = new Float64Array(64);
    for (var u = 0; u < 8; u++) {
      for (var v = 0; v < 8; v++) {
        var sum = 0;
        for (var y = 0; y < 8; y++) {
          for (var x = 0; x < 8; x++) {
            sum += block[y * 8 + x] *
              Math.cos(((2 * x + 1) * u * Math.PI) / 16) *
              Math.cos(((2 * y + 1) * v * Math.PI) / 16);
          }
        }
        var cu = u === 0 ? 1 / Math.SQRT2 : 1;
        var cv = v === 0 ? 1 / Math.SQRT2 : 1;
        out[v * 8 + u] = 0.25 * cu * cv * sum;
      }
    }
    return out;
  }

  function idct2(coef) {
    var out = new Float64Array(64);
    for (var y = 0; y < 8; y++) {
      for (var x = 0; x < 8; x++) {
        var sum = 0;
        for (var u = 0; u < 8; u++) {
          for (var v = 0; v < 8; v++) {
            var cu = u === 0 ? 1 / Math.SQRT2 : 1;
            var cv = v === 0 ? 1 / Math.SQRT2 : 1;
            sum += cu * cv * coef[v * 8 + u] *
              Math.cos(((2 * x + 1) * u * Math.PI) / 16) *
              Math.cos(((2 * y + 1) * v * Math.PI) / 16);
          }
        }
        out[y * 8 + x] = 0.25 * sum;
      }
    }
    return out;
  }

  var ZIGZAG = [
    0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5,
    12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28,
    35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51,
    58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63
  ];

  function keepCoefficients(coef, keep) {
    var out = new Float64Array(64);
    for (var i = 0; i < keep && i < 64; i++) out[ZIGZAG[i]] = coef[ZIGZAG[i]];
    return out;
  }

  function reconstructBlock(block, keep) {
    var coef = dct2(block);
    var kept = keepCoefficients(coef, keep);
    return { coef: coef, kept: kept, block: idct2(kept) };
  }

  CL.compression = {
    quantize: quantize,
    hash: hash,
    dither: dither,
    rgbToYCbCr: rgbToYCbCr,
    yCbCrToRgb: yCbCrToRgb,
    subsample: subsample,
    dct2: dct2,
    idct2: idct2,
    zigzag: ZIGZAG,
    keepCoefficients: keepCoefficients,
    reconstructBlock: reconstructBlock,
    clamp: clamp
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
