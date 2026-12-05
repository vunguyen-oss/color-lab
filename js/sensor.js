/* Color Lab — sensor algorithms: Bayer CFA, demosaic, ISO/dynamic-range model. */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  // RGGB: even row R G / odd row G B.
  function channelAt(x, y) {
    if ((y & 1) === 0) return (x & 1) === 0 ? 0 : 1;
    return (x & 1) === 0 ? 1 : 2;
  }

  function mosaic(rgb, w, h) {
    var out = new Float32Array(w * h * 3);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var c = channelAt(x, y);
        out[(y * w + x) * 3 + c] = rgb[(y * w + x) * 3 + c];
      }
    }
    return out;
  }

  function sample(mos, w, h, x, y, c) {
    if (x < 0 || y < 0 || x >= w || y >= h) return null;
    if (channelAt(x, y) !== c) return null;
    return mos[(y * w + x) * 3 + c];
  }

  function average(list) {
    var sum = 0, n = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i] != null) { sum += list[i]; n++; }
    }
    return n ? sum / n : 0;
  }

  function demosaicBilinear(mos, w, h) {
    var out = new Float32Array(w * h * 3);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var c = channelAt(x, y);
        var raw = mos[(y * w + x) * 3 + c];
        var R, G, B;
        if (c === 0) { // R
          R = raw;
          G = average([
            sample(mos, w, h, x - 1, y, 1), sample(mos, w, h, x + 1, y, 1),
            sample(mos, w, h, x, y - 1, 1), sample(mos, w, h, x, y + 1, 1)
          ]);
          B = average([
            sample(mos, w, h, x - 1, y - 1, 2), sample(mos, w, h, x + 1, y - 1, 2),
            sample(mos, w, h, x - 1, y + 1, 2), sample(mos, w, h, x + 1, y + 1, 2)
          ]);
        } else if (c === 2) { // B
          B = raw;
          G = average([
            sample(mos, w, h, x - 1, y, 1), sample(mos, w, h, x + 1, y, 1),
            sample(mos, w, h, x, y - 1, 1), sample(mos, w, h, x, y + 1, 1)
          ]);
          R = average([
            sample(mos, w, h, x - 1, y - 1, 0), sample(mos, w, h, x + 1, y - 1, 0),
            sample(mos, w, h, x - 1, y + 1, 0), sample(mos, w, h, x + 1, y + 1, 0)
          ]);
        } else { // G
          G = raw;
          if ((y & 1) === 0) {
            R = average([sample(mos, w, h, x - 1, y, 0), sample(mos, w, h, x + 1, y, 0)]);
            B = average([sample(mos, w, h, x, y - 1, 2), sample(mos, w, h, x, y + 1, 2)]);
          } else {
            R = average([sample(mos, w, h, x, y - 1, 0), sample(mos, w, h, x, y + 1, 0)]);
            B = average([sample(mos, w, h, x - 1, y, 2), sample(mos, w, h, x + 1, y, 2)]);
          }
        }
        var i = (y * w + x) * 3;
        out[i] = R;
        out[i + 1] = G;
        out[i + 2] = B;
      }
    }
    return out;
  }

  function demosaicNearest(mos, w, h) {
    var out = new Float32Array(w * h * 3);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        for (var c = 0; c < 3; c++) {
          if (channelAt(x, y) === c) {
            out[(y * w + x) * 3 + c] = mos[(y * w + x) * 3 + c];
            continue;
          }
          var best = null, bestD = Infinity;
          for (var dy = -3; dy <= 3; dy++) {
            for (var dx = -3; dx <= 3; dx++) {
              var v = sample(mos, w, h, x + dx, y + dy, c);
              if (v == null) continue;
              var d = dx * dx + dy * dy;
              if (d < bestD) { bestD = d; best = v; }
            }
          }
          out[(y * w + x) * 3 + c] = best == null ? 0 : best;
        }
      }
    }
    return out;
  }

  // ISO model: fixed shutter/aperture, ISO is gain. Scene luminance L is
  // relative to the sensor full well (L=1 is full scale).
  var FW = 50000;
  var READ = 4;

  var iso = {
    fullWell: FW,
    readNoise: READ,
    gain: function (isoValue) { return isoValue / 100; },
    signalCode: function (L, isoValue, shutterStops) {
      return L * Math.pow(2, shutterStops) * (isoValue / 100);
    },
    noiseSigma: function (L, isoValue, shutterStops) {
      var e = Math.max(L * FW * Math.pow(2, shutterStops), 0);
      var g = isoValue / 100;
      var shot = Math.sqrt(e) * g / FW;
      var read = READ * g / FW;
      return Math.sqrt(shot * shot + read * read);
    },
    midGrayCode: function (isoValue, shutterStops) {
      return 0.18 * (isoValue / 100) * Math.pow(2, shutterStops);
    },
    clipStops: function (isoValue, shutterStops) {
      var s = (isoValue / 100) * Math.pow(2, shutterStops);
      return Math.log2(1 / (s * 0.18));
    },
    floorStops: function (isoValue, shutterStops) {
      var e = READ / (FW * Math.pow(2, shutterStops));
      return Math.log2(e / 0.18);
    },
    drStops: function (isoValue) {
      return Math.log2(FW / (READ * (isoValue / 100)));
    }
  };

  CL.sensor = {
    channelAt: channelAt,
    mosaic: mosaic,
    demosaicBilinear: demosaicBilinear,
    demosaicNearest: demosaicNearest,
    iso: iso,
    clamp: clamp
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
