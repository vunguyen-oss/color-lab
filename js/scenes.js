/* Color Lab — synthetic AP1 scenes shared by the M3 modules. */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  var C = CL.color;

  function lerp3(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  function smoothstep(a, b, x) {
    var t = C.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function srgbToAP1(c) {
    return C.convert([
      C.srgb.decode(c[0]), C.srgb.decode(c[1]), C.srgb.decode(c[2])
    ], 'rec709', 'ap1');
  }

  var PALETTE = [
    [0.45, 0.32, 0.27], [0.76, 0.58, 0.49], [0.36, 0.48, 0.61], [0.35, 0.42, 0.26],
    [0.51, 0.48, 0.65], [0.39, 0.74, 0.67], [0.85, 0.48, 0.20], [0.29, 0.36, 0.64],
    [0.76, 0.33, 0.37], [0.36, 0.24, 0.42], [0.62, 0.73, 0.25], [0.90, 0.64, 0.19],
    [0.20, 0.25, 0.30], [0.50, 0.50, 0.50], [0.70, 0.70, 0.70], [0.85, 0.85, 0.85],
    [0.25, 0.55, 0.45], [0.55, 0.30, 0.55], [0.80, 0.40, 0.55], [0.30, 0.55, 0.80],
    [0.65, 0.55, 0.35], [0.40, 0.65, 0.35], [0.55, 0.35, 0.25], [0.75, 0.75, 0.65]
  ].map(srgbToAP1);

  function put(data, w, x, y, rgb) {
    var i = (y * w + x) * 3;
    data[i] = rgb[0];
    data[i + 1] = rgb[1];
    data[i + 2] = rgb[2];
  }

  // Camera plate for the OCIO / grading modules: a chart, a hot window,
  // a saturated practical and a wide gray ramp. Encoded as LogC3/AWG3 later.
  function ocio(w, h) {
    var data = new Float32Array(w * h * 3);
    var x0 = 0.05 * w, x1 = 0.55 * w, y0 = 0.14 * h, y1 = 0.74 * h;
    var cw = (x1 - x0) / 6, ch = (y1 - y0) / 4;
    var emitter = srgbToAP1([0.95, 0.04, 0.04]);
    var emitterX = 0.78 * w, emitterY = 0.63 * h, emitterR = 0.075 * h;

    for (var y = 0; y < h; y++) {
      var ny = y / h;
      for (var x = 0; x < w; x++) {
        var nx = x / w;
        var ap1 = [
          0.006 + 0.006 * ny,
          0.008 + 0.008 * ny,
          0.012 + 0.012 * ny
        ];

        if (x >= x0 && x < x1 && y >= y0 && y < y1) {
          var col = Math.floor((x - x0) / cw);
          var row = Math.floor((y - y0) / ch);
          var lx = (x - x0) - col * cw;
          var ly = (y - y0) - row * ch;
          if (lx > 2 && lx < cw - 2 && ly > 2 && ly < ch - 2) {
            ap1 = PALETTE[(row * 6 + col) % PALETTE.length];
          } else {
            ap1 = [0.006, 0.007, 0.009];
          }
        }

        // hot window with a dark frame
        if (nx > 0.655 && nx < 0.925 && ny > 0.13 && ny < 0.45) {
          var frame = nx < 0.665 || nx > 0.915 || ny < 0.14 || ny > 0.44;
          if (frame) {
            ap1 = [0.018, 0.018, 0.022];
          } else {
            var wx = (nx - 0.79) / 0.13;
            var wy = (ny - 0.29) / 0.15;
            var wd = Math.hypot(wx, wy);
            var v = 6.5 * Math.exp(-wd * wd * 1.6) + 0.6;
            ap1 = [v, v * 0.78, v * 0.52];
            if (wd < 0.28) ap1 = [24, 19, 13];
          }
        }

        // saturated practical
        var ed = Math.hypot((x - emitterX) / emitterR, (y - emitterY) / emitterR);
        if (ed < 1) {
          var ee = smoothstep(0.72, 1.0, ed);
          ap1 = lerp3(emitter, ap1, ee);
        }

        // wide gray ramp
        if (ny > 0.82 && ny < 0.91 && nx > 0.05 && nx < 0.95) {
          var t = (nx - 0.05) / 0.90;
          var gv = Math.pow(10, -3 + 4 * t);
          ap1 = [gv, gv, gv];
        }

        put(data, w, x, y, ap1);
      }
    }
    return data;
  }

  // HDR frame for tone mapping: bright sun, three saturated emitters,
  // a wide gray ramp and a couple of practical patches.
  function hdr(w, h) {
    var data = new Float32Array(w * h * 3);
    // The sun sits on the default 50% split so both operators render half of it.
    var sunX = 0.50 * w, sunY = 0.24 * h, sunR = 0.06 * h;
    var skyTop = [0.004, 0.007, 0.018];
    var skyHorizon = [0.09, 0.05, 0.028];
    var ground = [0.004, 0.004, 0.003];
    var colors = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];
    var emitters = [0.16, 0.27, 0.38, 0.62, 0.73, 0.84].map(function (nx, i) {
      return { x: nx * w, y: 0.73 * h, c: colors[i % 3] };
    });
    var emitterR = 0.05 * h;
    var skin = srgbToAP1([0.72, 0.50, 0.40]);
    var foliage = srgbToAP1([0.22, 0.42, 0.16]);
    var patches = [
      { x: 0.07, y: 0.56, w: 0.07, h: 0.08, c: skin },
      { x: 0.16, y: 0.56, w: 0.07, h: 0.08, c: foliage },
      { x: 0.55, y: 0.56, w: 0.07, h: 0.08, c: skin },
      { x: 0.64, y: 0.56, w: 0.07, h: 0.08, c: foliage }
    ];
    var ramps = [[0.06, 0.44], [0.56, 0.94]];

    for (var y = 0; y < h; y++) {
      var ny = y / h;
      for (var x = 0; x < w; x++) {
        var nx = x / w;
        var ap1;

        if (ny < 0.55) {
          ap1 = lerp3(skyTop, skyHorizon, ny / 0.55);
          var gd = Math.hypot((x - sunX) / (0.13 * w), (y - sunY) / (0.13 * h));
          var glow = Math.exp(-gd * gd * 3);
          ap1 = [
            ap1[0] + glow * 18,
            ap1[1] + glow * 13,
            ap1[2] + glow * 7
          ];
          var sd = Math.hypot((x - sunX) / sunR, (y - sunY) / sunR);
          if (sd < 1) {
            var se = smoothstep(0.72, 1.0, sd);
            ap1 = lerp3([220, 170, 100], ap1, se);
          }
        } else {
          var gt = (ny - 0.55) / 0.45;
          ap1 = lerp3([0.018, 0.014, 0.010], ground, gt);
        }

        for (var e = 0; e < emitters.length; e++) {
          var em = emitters[e];
          var ed = Math.hypot((x - em.x) / emitterR, (y - em.y) / emitterR);
          if (ed < 1) {
            var ee = smoothstep(0.70, 1.0, ed);
            ap1 = lerp3(em.c, ap1, ee);
          }
        }

        for (var r = 0; r < ramps.length; r++) {
          if (ny > 0.80 && ny < 0.90 && nx > ramps[r][0] && nx < ramps[r][1]) {
            var t = (nx - ramps[r][0]) / (ramps[r][1] - ramps[r][0]);
            var gv = Math.pow(10, -3 + 4 * t);
            ap1 = [gv, gv, gv];
          }
        }

        for (var q = 0; q < patches.length; q++) {
          var pt = patches[q];
          if (nx > pt.x && nx < pt.x + pt.w && ny > pt.y && ny < pt.y + pt.h) {
            ap1 = pt.c;
          }
        }

        put(data, w, x, y, ap1);
      }
    }
    return data;
  }

  CL.scenes = {
    palette: PALETTE,
    srgbToAP1: srgbToAP1,
    ocio: ocio,
    hdr: hdr
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
