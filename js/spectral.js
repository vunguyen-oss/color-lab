/* Color Lab — spectral helpers: SPD integration, Gaussian spectra, metamer solving. */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  var C = CL.color;
  var CI = CL.cie;

  function cmfAt(w) {
    var idx = (w - 380) / 5;
    var i0 = Math.floor(idx);
    var f = idx - i0;
    if (i0 < 0 || i0 >= CI.cmf.length - 1) return [0, 0, 0];
    var a = CI.cmf[i0];
    var b = CI.cmf[i0 + 1];
    return [
      a[1] * (1 - f) + b[1] * f,
      a[2] * (1 - f) + b[2] * f,
      a[3] * (1 - f) + b[3] * f
    ];
  }

  function spdToXYZ(spdFn) {
    var X = 0, Y = 0, Z = 0;
    for (var w = 380; w <= 780; w += 5) {
      var v = spdFn(w);
      if (!isFinite(v) || v < 0) v = 0;
      var cmf = cmfAt(w);
      X += v * cmf[0];
      Y += v * cmf[1];
      Z += v * cmf[2];
    }
    var s = 5;
    return [X * s, Y * s, Z * s];
  }

  function gaussian(w, mu, sigma, amp) {
    var d = (w - mu) / sigma;
    return amp * Math.exp(-0.5 * d * d);
  }

  function peaksToSPD(peaks) {
    return function (w) {
      var v = 0;
      for (var i = 0; i < peaks.length; i++) {
        v += gaussian(w, peaks[i].mu, peaks[i].sigma || 24, peaks[i].amp);
      }
      return v;
    };
  }

  // Mid-spectrum first so a neutral target gets a sane metamer; the violet
  // ends are only reached when the target really is near the purple line.
  var CANDIDATES = [450, 470, 490, 510, 530, 550, 570, 590, 610, 630, 660, 700, 420, 380, 780];

  function bandXYZ(mu, sigma) {
    var X = 0, Y = 0, Z = 0;
    for (var w = 380; w <= 780; w += 5) {
      var g = Math.exp(-0.5 * Math.pow((w - mu) / sigma, 2));
      var cmf = cmfAt(w);
      X += g * cmf[0];
      Y += g * cmf[1];
      Z += g * cmf[2];
    }
    return [X * 5, Y * 5, Z * 5];
  }

  function sign(p, a, b) {
    return (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1]);
  }

  function pointInTriangle(p, a, b, c) {
    var d1 = sign(p, a, b);
    var d2 = sign(p, b, c);
    var d3 = sign(p, c, a);
    var hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
    var hasPos = d1 > 0 || d2 > 0 || d3 > 0;
    return !(hasNeg && hasPos);
  }

  function solve3(A, b) {
    var inv = C.mat3Inv(A);
    return C.mat3Apply(inv, b);
  }

  // Find three narrow Gaussian bands whose mixture matches targetXYZ.
  // Tries candidate wavelengths, keeps the first triple with positive amplitudes.
  function metamer(targetXYZ, opts) {
    opts = opts || {};
    var sigma = opts.sigma || 14;
    var targetXy = C.xyzToXy(targetXYZ);
    var tol = opts.tol || 1e-6;
    var cache = CANDIDATES.map(function (w) {
      var xyz = bandXYZ(w, sigma);
      return { w: w, xyz: xyz, xy: C.xyzToXy(xyz) };
    });
    var best = null;

    for (var i = 0; i < cache.length; i++) {
      for (var j = i + 1; j < cache.length; j++) {
        for (var k = j + 1; k < cache.length; k++) {
          var b = [cache[i], cache[j], cache[k]];
          if (!pointInTriangle(targetXy, b[0].xy, b[1].xy, b[2].xy)) continue;

          var A = [
            [b[0].xyz[0], b[1].xyz[0], b[2].xyz[0]],
            [b[0].xyz[1], b[1].xyz[1], b[2].xyz[1]],
            [b[0].xyz[2], b[1].xyz[2], b[2].xyz[2]]
          ];
          var amps;
          try { amps = solve3(A, targetXYZ); } catch (e) { continue; }
          if (amps.some(function (a) { return !isFinite(a) || a <= 1e-9; })) continue;

          var bands = b.map(function (band, n) {
            return { mu: band.w, sigma: sigma, amp: amps[n] };
          });
          var spd = peaksToSPD(bands);
          var xyz = spdToXYZ(spd);
          var error = Math.max(
            Math.abs(xyz[0] - targetXYZ[0]),
            Math.abs(xyz[1] - targetXYZ[1]),
            Math.abs(xyz[2] - targetXYZ[2])
          );
          var score = error + Math.max.apply(null, amps) * 1e-9;
          if (!best || score < best.score) {
            best = {
              ok: true, bands: bands, spd: spd, xyz: xyz, error: error,
              score: score, wavelengths: b.map(function (x) { return x.w; })
            };
          }
          if (error < tol && amps.every(function (a) { return a > 0.01; })) {
            return best;
          }
        }
      }
    }
    return best || { ok: false };
  }

  // Normalise XYZ to Y=1, convert to sRGB, gamut-map, encode for display.
  function swatchFromXYZ(xyz) {
    var Y = xyz[1] > 0 ? xyz[1] : 1;
    var n = [xyz[0] / Y, xyz[1] / Y, xyz[2] / Y];
    var linear = C.xyzToRgb(n, 'rec709');
    var mapped = C.gamutMapSRGB(linear);
    var srgb = mapped.rgb.map(function (v) { return C.srgb.encode(C.clamp(v, 0, 1)); });
    return {
      xyz: n,
      xy: C.xyzToXy(n),
      linear: linear,
      mapped: mapped.rgb,
      srgb: srgb,
      t: mapped.t,
      desaturated: mapped.desaturated,
      clipped: mapped.clipped
    };
  }

  function xyzOfSPD(spdFn) {
    return spdToXYZ(spdFn);
  }

  function line(spdFn, count) {
    count = count || 200;
    var out = [];
    for (var i = 0; i <= count; i++) {
      var w = 380 + (400 * i) / count;
      out.push([w, Math.max(0, spdFn(w))]);
    }
    return out;
  }

  CL.spectral = {
    cmfAt: cmfAt,
    spdToXYZ: spdToXYZ,
    xyzOfSPD: xyzOfSPD,
    gaussian: gaussian,
    peaksToSPD: peaksToSPD,
    bandXYZ: bandXYZ,
    metamer: metamer,
    swatchFromXYZ: swatchFromXYZ,
    line: line,
    candidates: CANDIDATES
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
