/* Color Lab — Module 12: Recap quiz + progress dashboard */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var S = CL.spectral;
  var SEN = CL.sensor;
  var COMP = CL.compression;
  var QUIZ_KEY = 'colorlab.quiz.v1';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function rgbCss(srgb) {
    return 'rgb(' + srgb.map(function (v) {
      return Math.round(C.clamp(v, 0, 1) * 255);
    }).join(', ') + ')';
  }

  function srgbByte(v) {
    return Math.round(C.srgb.encode(C.clamp(v, 0, 1)) * 255);
  }

  function canvasIn(container, w, h) {
    container.innerHTML = '';
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    container.appendChild(c);
    return c.getContext('2d');
  }

  function bg(ctx, w, h) {
    ctx.fillStyle = '#091014';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1);
  }

  function mono(ctx, size, color) {
    ctx.font = size + 'px "Cascadia Code", Consolas, monospace';
    ctx.fillStyle = color || 'rgba(143,162,179,0.85)';
  }

  // -------------------------------------------------------------------------
  // Visuals
  // -------------------------------------------------------------------------
  function drawPipeline(el) {
    var stages = ['Camera file', 'IDT', 'ACEScg', 'RRT', 'ODT', 'Display'];
    el.innerHTML = '<div class="quiz-chain">' + stages.map(function (s) {
      return '<span class="qc">' + s + '</span>';
    }).join('<span class="qarrow">→</span>') + '</div>';
  }

  function drawSPD(el) {
    el.innerHTML = '';
    var c = document.createElement('canvas');
    c.width = 440; c.height = 150;
    el.appendChild(c);
    var ctx = c.getContext('2d');
    bg(ctx, 440, 150);

    var peaks = [
      { mu: 450, sigma: 40, amp: 1.0 },
      { mu: 540, sigma: 55, amp: 0.55 },
      { mu: 630, sigma: 70, amp: 1.0 }
    ];
    var spd = S.peaksToSPD(peaks);
    var xyz = S.spdToXYZ(spd);
    var meta = S.metamer(xyz, { sigma: 14 });
    var targetPeak = 0;
    for (var w = 380; w <= 780; w += 5) targetPeak = Math.max(targetPeak, spd(w));
    var metaScale = 1;
    if (meta.ok) {
      var metaPeak = 0;
      for (var mw = 380; mw <= 780; mw += 5) metaPeak = Math.max(metaPeak, meta.spd(mw));
      if (metaPeak > 0) metaScale = targetPeak / metaPeak;
    }

    var m = { l: 36, r: 12, t: 12, b: 24 };
    var pw = 440 - m.l - m.r, ph = 150 - m.t - m.b;
    var maxY = Math.max(1, targetPeak * 1.15);
    function tx(v) { return m.l + ((v - 380) / 400) * pw; }
    function ty(v) { return m.t + (1 - v / maxY) * ph; }

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    for (var gx = 400; gx <= 750; gx += 50) {
      ctx.beginPath(); ctx.moveTo(tx(gx), m.t); ctx.lineTo(tx(gx), m.t + ph); ctx.stroke();
    }
    mono(ctx, 8, 'rgba(143,162,179,0.6)');
    ctx.textAlign = 'center';
    ctx.fillText('400', tx(400), 146);
    ctx.fillText('700', tx(700), 146);

    ctx.beginPath();
    for (var i = 0; i <= 240; i++) {
      var wl = 380 + (400 * i) / 240;
      var x = tx(wl), y = ty(spd(wl));
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#e9f1f8'; ctx.lineWidth = 2; ctx.stroke();

    if (meta.ok) {
      ctx.beginPath();
      for (var j = 0; j <= 240; j++) {
        var wl2 = 380 + (400 * j) / 240;
        var x2 = tx(wl2), y2 = ty(meta.spd(wl2) * metaScale);
        if (j === 0) ctx.moveTo(x2, y2); else ctx.lineTo(x2, y2);
      }
      ctx.strokeStyle = '#4cc2ff'; ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
    }

    var target = S.swatchFromXYZ(xyz);
    var mate = meta.ok ? S.swatchFromXYZ(meta.xyz) : target;
    var pair = document.createElement('div');
    pair.className = 'quiz-swatch-pair';
    pair.innerHTML =
      '<div class="quiz-swatch" style="background:' + rgbCss(target.srgb) + '"><span>Spectrum 1</span></div>' +
      '<div class="quiz-swatch" style="background:' + rgbCss(mate.srgb) + '"><span>Spectrum 2</span></div>';
    el.appendChild(pair);
  }

  function drawCIE(el, opts) {
    var ctx = canvasIn(el, 380, 300);
    bg(ctx, 380, 300);
    var m = { l: 34, r: 10, t: 10, b: 28 };
    var pw = 380 - m.l - m.r, ph = 300 - m.t - m.b;
    var xMin = 0, xMax = 0.8, yMin = 0, yMax = 0.9;
    function tx(x) { return m.l + ((x - xMin) / (xMax - xMin)) * pw; }
    function ty(y) { return m.t + (1 - (y - yMin) / (yMax - yMin)) * ph; }

    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    for (var gx = 0; gx <= 0.8; gx += 0.1) {
      ctx.beginPath(); ctx.moveTo(tx(gx), m.t); ctx.lineTo(tx(gx), m.t + ph); ctx.stroke();
    }
    for (var gy = 0; gy <= 0.9; gy += 0.1) {
      ctx.beginPath(); ctx.moveTo(m.l, ty(gy)); ctx.lineTo(m.l + pw, ty(gy)); ctx.stroke();
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(m.l, m.t, pw, ph);
    ctx.clip();

    ['rec709', 'p3', 'ap1', 'ap0'].forEach(function (id) {
      var p = C.primaries[id];
      ctx.beginPath();
      [p.r, p.g, p.b].forEach(function (xy, i) {
        if (i === 0) ctx.moveTo(tx(xy[0]), ty(xy[1]));
        else ctx.lineTo(tx(xy[0]), ty(xy[1]));
      });
      ctx.closePath();
      ctx.strokeStyle = id === opts.space ? '#4cc2ff' : 'rgba(255,255,255,0.10)';
      ctx.lineWidth = id === opts.space ? 2 : 1;
      ctx.stroke();
      if (id === opts.space) {
        ctx.fillStyle = 'rgba(76,194,255,0.07)';
        ctx.fill();
      }
    });

    ctx.beginPath();
    CL.cie.locus.forEach(function (p, i) {
      if (i === 0) ctx.moveTo(tx(p[0]), ty(p[1]));
      else ctx.lineTo(tx(p[0]), ty(p[1]));
    });
    ctx.strokeStyle = 'rgba(235,244,250,0.8)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    var last = CL.cie.locus[CL.cie.locus.length - 1];
    var first = CL.cie.locus[0];
    ctx.beginPath();
    ctx.moveTo(tx(last[0]), ty(last[1]));
    ctx.lineTo(tx(first[0]), ty(first[1]));
    ctx.strokeStyle = 'rgba(235,244,250,0.3)';
    ctx.setLineDash([3, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    var d65 = C.xyzToXy(C.white.D65);
    ctx.beginPath();
    ctx.arc(tx(d65[0]), ty(d65[1]), 2.4, 0, Math.PI * 2);
    ctx.fillStyle = '#e9f1f8'; ctx.fill();

    if (opts.point) {
      ctx.beginPath();
      ctx.arc(tx(opts.point[0]), ty(opts.point[1]), 5.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffb454'; ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath();
      ctx.arc(tx(opts.point[0]), ty(opts.point[1]), 2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffb454'; ctx.fill();
    }

    ctx.restore();

    mono(ctx, 8, 'rgba(143,162,179,0.6)');
    ctx.textAlign = 'center';
    ctx.fillText('CIE x', m.l + pw / 2, 296);
    ctx.save();
    ctx.translate(9, m.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('CIE y', 0, 0);
    ctx.restore();
  }

  function drawCurves(el, ids) {
    var ctx = canvasIn(el, 440, 180);
    bg(ctx, 440, 180);
    var m = { l: 36, r: 44, t: 12, b: 26 };
    var pw = 440 - m.l - m.r, ph = 180 - m.t - m.b;
    function tx(x) { return m.l + x * pw; }
    function ty(y) { return m.t + (1 - y) * ph; }
    var shades = ['#e9f1f8', '#8fa2b3', '#5c6f80'];

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    for (var gx = 0; gx <= 1; gx += 0.25) {
      ctx.beginPath(); ctx.moveTo(tx(gx), m.t); ctx.lineTo(tx(gx), m.t + ph); ctx.stroke();
    }
    for (var gy = 0; gy <= 1; gy += 0.25) {
      ctx.beginPath(); ctx.moveTo(m.l, ty(gy)); ctx.lineTo(m.l + pw, ty(gy)); ctx.stroke();
    }

    ids.forEach(function (id, i) {
      ctx.beginPath();
      for (var j = 0; j <= 220; j++) {
        var x = j / 220;
        var y = C.tf[id].encode(x);
        if (j === 0) ctx.moveTo(tx(x), ty(y)); else ctx.lineTo(tx(x), ty(y));
      }
      ctx.strokeStyle = shades[i];
      ctx.lineWidth = 2;
      ctx.stroke();
      mono(ctx, 11, shades[i]);
      ctx.textAlign = 'left';
      ctx.fillText(String.fromCharCode(65 + i), m.l + pw + 10, ty(C.tf[id].encode(1)) + 4);
    });

    mono(ctx, 8, 'rgba(143,162,179,0.6)');
    ctx.textAlign = 'center';
    ctx.fillText('scene-linear input', m.l + pw / 2, 176);
    ctx.save();
    ctx.translate(9, m.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('encoded', 0, 0);
    ctx.restore();
  }

  function drawTone(el) {
    var ctx = canvasIn(el, 440, 180);
    bg(ctx, 440, 180);
    var m = { l: 36, r: 44, t: 12, b: 26 };
    var pw = 440 - m.l - m.r, ph = 180 - m.t - m.b;
    function tx(v) { return m.l + ((v + 6) / 10) * pw; }
    function ty(v) { return m.t + (1 - v) * ph; }
    var shades = ['#e9f1f8', '#8fa2b3', '#5c6f80'];
    var ids = ['clip', 'aces', 'agx'];

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    for (var gx = -6; gx <= 4; gx += 2) {
      ctx.beginPath(); ctx.moveTo(tx(gx), m.t); ctx.lineTo(tx(gx), m.t + ph); ctx.stroke();
    }
    for (var gy = 0; gy <= 1; gy += 0.25) {
      ctx.beginPath(); ctx.moveTo(m.l, ty(gy)); ctx.lineTo(m.l + pw, ty(gy)); ctx.stroke();
    }

    ids.forEach(function (id, i) {
      ctx.beginPath();
      for (var j = 0; j <= 220; j++) {
        var lg = -6 + (10 * j) / 220;
        var v = Math.pow(2, lg);
        var out = C.toneMap([v, v, v], id)[1];
        if (j === 0) ctx.moveTo(tx(lg), ty(out)); else ctx.lineTo(tx(lg), ty(out));
      }
      ctx.strokeStyle = shades[i];
      ctx.lineWidth = 2;
      ctx.stroke();
      mono(ctx, 11, shades[i]);
      ctx.textAlign = 'left';
      ctx.fillText(String.fromCharCode(65 + i), m.l + pw + 10, m.t + 16 + i * 18);
    });

    mono(ctx, 8, 'rgba(143,162,179,0.6)');
    ctx.textAlign = 'center';
    ctx.fillText('scene luminance (stops)', m.l + pw / 2, 176);
    ctx.save();
    ctx.translate(9, m.t + ph / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('display output', 0, 0);
    ctx.restore();
  }

  function drawTwoAxes(el) {
    var ctx = canvasIn(el, 480, 160);
    bg(ctx, 480, 160);
    var colors = CL.scenes.palette.slice(0, 12);
    for (var panel = 0; panel < 2; panel++) {
      var x0 = panel * 240;
      ctx.fillStyle = '#06090c';
      ctx.fillRect(x0 + 10, 26, 220, 118);
      for (var row = 0; row < 3; row++) {
        for (var col = 0; col < 4; col++) {
          var c = colors[row * 4 + col];
          var bytes;
          if (panel === 0) {
            bytes = c.map(function (v) { return Math.round(C.srgb.decode(v) * 255); });
          } else {
            bytes = c.map(function (v) { return Math.round(v * 255); });
          }
          ctx.fillStyle = 'rgb(' + bytes.join(',') + ')';
          ctx.fillRect(x0 + 18 + col * 52, 34 + row * 35, 46, 29);
        }
      }
      mono(ctx, 12, panel === 0 ? '#ffb454' : '#57d9a3');
      ctx.textAlign = 'center';
      ctx.fillText(panel === 0 ? 'A' : 'B', x0 + 120, 16);
    }
  }

  function drawOCIO(el) {
    el.innerHTML =
      '<div class="quiz-chain"><b>A</b><span class="qc">Read: LogC3</span><span class="qarrow">→</span><span class="qc">Working: ACEScg</span><span class="qarrow">→</span><span class="qc">View: ACES SDR</span></div>' +
      '<div class="quiz-chain"><b>B</b><span class="qc">Read: sRGB</span><span class="qarrow">→</span><span class="qc">Working: ACEScg</span><span class="qarrow">→</span><span class="qc">View: ACES SDR</span></div>' +
      '<div class="quiz-file">File truth: ARRI LogC3 (EI800) / AWG3</div>';
  }

  function drawBayer(el) {
    var ctx = canvasIn(el, 480, 150);
    bg(ctx, 480, 150);
    var w = 64, h = 48;
    var scene = new Float32Array(w * h * 3);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var r, g, b;
        if (y < 24) {
          if (x < 16) { r = 0.7; g = 0.02; b = 0.02; }
          else if (x < 32) { r = 0.02; g = 0.6; b = 0.04; }
          else if (x < 48) { r = 0.02; g = 0.05; b = 0.7; }
          else { r = g = b = 0.65; }
        } else {
          var s = ((x + y) & 4) ? 0.7 : 0.02;
          r = g = b = s;
        }
        var i = (y * w + x) * 3;
        scene[i] = r; scene[i + 1] = g; scene[i + 2] = b;
      }
    }
    var mos = SEN.mosaic(scene, w, h);
    var dem = SEN.demosaicBilinear(mos, w, h);
    var panels = [scene, mos, dem];
    for (var p = 0; p < 3; p++) {
      var off = document.createElement('canvas');
      off.width = w; off.height = h;
      var octx = off.getContext('2d');
      var img = octx.createImageData(w, h);
      for (var q = 0; q < w * h; q++) {
        img.data[q * 4] = srgbByte(panels[p][q * 3]);
        img.data[q * 4 + 1] = srgbByte(panels[p][q * 3 + 1]);
        img.data[q * 4 + 2] = srgbByte(panels[p][q * 3 + 2]);
        img.data[q * 4 + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 10 + p * 157, 30, 140, 105);
      mono(ctx, 12, 'rgba(235,244,250,0.8)');
      ctx.textAlign = 'center';
      ctx.fillText(String.fromCharCode(65 + p), 80 + p * 157, 20);
    }
  }

  function drawChroma(el) {
    var ctx = canvasIn(el, 480, 150);
    bg(ctx, 480, 150);
    var w = 120, h = 70;
    var srcCanvas = document.createElement('canvas');
    srcCanvas.width = w; srcCanvas.height = h;
    var sctx = srcCanvas.getContext('2d');
    sctx.fillStyle = 'rgb(120,120,120)';
    sctx.fillRect(0, 0, w, h);
    var bars = ['#e02020', '#20c040', '#2040d0', '#20c0c0', '#d020c0', '#e0d020'];
    for (var i = 0; i < bars.length; i++) {
      sctx.fillStyle = bars[i];
      sctx.fillRect(i * (w / 6), 0, w / 6, 22);
    }
    for (var y = 28; y < h; y += 7) {
      for (var x = 0; x < w; x += 7) {
        sctx.fillStyle = ((x + y) & 8) ? '#e02020' : '#2040d0';
        sctx.fillRect(x, y, 7, 7);
      }
    }
    var src = sctx.getImageData(0, 0, w, h).data;
    var Y = new Float32Array(w * h), Cb = new Float32Array(w * h), Cr = new Float32Array(w * h);
    for (var q = 0; q < w * h; q++) {
      var ycc = COMP.rgbToYCbCr([src[q * 4] / 255, src[q * 4 + 1] / 255, src[q * 4 + 2] / 255]);
      Y[q] = ycc[0]; Cb[q] = ycc[1]; Cr[q] = ycc[2];
    }
    ['444', '420'].forEach(function (mode, p) {
      var sub = COMP.subsample(Y, Cb, Cr, w, h, mode);
      var off = document.createElement('canvas');
      off.width = w; off.height = h;
      var octx = off.getContext('2d');
      var img = octx.createImageData(w, h);
      for (var r = 0; r < w * h; r++) {
        var rgb = COMP.yCbCrToRgb(sub.Y[r], sub.Cb[r], sub.Cr[r]);
        img.data[r * 4] = Math.round(C.clamp(rgb[0], 0, 1) * 255);
        img.data[r * 4 + 1] = Math.round(C.clamp(rgb[1], 0, 1) * 255);
        img.data[r * 4 + 2] = Math.round(C.clamp(rgb[2], 0, 1) * 255);
        img.data[r * 4 + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(off, 14 + p * 235, 30, 220, 108);
      mono(ctx, 12, 'rgba(235,244,250,0.8)');
      ctx.textAlign = 'center';
      ctx.fillText(p === 0 ? 'A' : 'B', 124 + p * 235, 20);
    });
  }

  // -------------------------------------------------------------------------
  // Questions
  // -------------------------------------------------------------------------
  var QUESTIONS = [
    {
      module: 'pipeline',
      q: 'Which pipeline stage converts camera log footage into scene-linear ACEScg?',
      choices: [
        'The IDT (Input Device Transform)',
        'The RRT (Reference Rendering Transform)',
        'The ODT (Output Device Transform)',
        'The display screen itself'
      ],
      answer: 0,
      why: 'The IDT (Input Device Transform) undoes the camera’s logarithmic tone curve and maps its sensor gamut into the shared scene-linear ACES working space.',
      visual: drawPipeline
    },
    {
      module: 'pipeline',
      q: 'In a standard ACES pipeline, where are pixel values strictly scene-linear (doubling light doubles numbers)?',
      choices: [
        'Inside the camera log file',
        'Inside the working space (ACEScg)',
        'After the ODT (display encoding)',
        'Inside an 8-bit JPEG monitor buffer'
      ],
      answer: 1,
      why: 'The working space (ACEScg) keeps values proportional to physical light rays (scene-linear) so compositing, motion blur, and 3D lighting math add physically. Camera files use log encoding; displays use gamma or PQ.',
    },
    {
      module: 'pipeline',
      q: 'What is the job of the RRT (Reference Rendering Transform)?',
      choices: [
        'Decoding the camera log curve',
        'Compressing unbounded scene-linear light into an idealized display-referred image',
        'Converting 8-bit integers to sRGB voltage',
        'Saving EXR metadata headers'
      ],
      answer: 1,
      why: 'The RRT applies the filmic S-curve tone map—rolling off bright HDR highlights gently into an idealized cinema look—before the ODT adapts that look to a specific screen (like sRGB or Rec.2020 PQ).'
    },
    {
      module: 'light',
      q: 'Two lights have completely different Spectral Power Distributions (SPDs), yet match identically in CIE XYZ. What is that phenomenon?',
      choices: ['Shot noise', 'Metamerism', 'Highlight clipping', 'White balance drift'],
      answer: 1,
      why: 'Human eyes integrate each full wavelength spectrum through just three cone responses (summarized by CIE XYZ). Because infinitely many spectra can sum to the same three cone integrals, different spectra can look identical—a match called metamerism.'
    },
    {
      module: 'light',
      q: 'Which light measurement is purely physical energy per area per solid angle, before human eye sensitivity is applied?',
      choices: [
        'Luminance (eye-weighted glow)',
        'Illuminance (light falling on a surface)',
        'Radiance (raw physical ray power)',
        'Exposure value (EV)'
      ],
      answer: 2,
      why: 'Radiance measures pure physical electromagnetic power along a ray. Luminance weights radiance by the eye’s V(λ) sensitivity curve (peaking in green), while illuminance measures total light arriving onto a surface.'
    },
    {
      module: 'light',
      q: 'What do the solid and dashed curves in this spectrum comparison prove?',
      choices: [
        'The same perceived color produced by two completely different spectra (metamers)',
        'The exact same light source captured at two exposures',
        'A matrix conversion between sRGB and ACEScg',
        'Electronic sensor read noise'
      ],
      answer: 0,
      why: 'Solid and dashed are metamers: completely different physical distributions across 380–700 nm wavelengths that land on the exact same CIE XYZ triplet—appearing identical to the eye, though camera filters may see them slightly differently.',
      visual: drawSPD
    },
    {
      module: 'vision',
      q: 'The marker sits outside the dashed sRGB triangle on the CIE xy chromaticity diagram. What does that mean?',
      choices: [
        'It lies outside the sRGB color gamut (an sRGB screen cannot physically mix it)',
        'It is simply brighter than monitor white',
        'It lies outside real visible wavelengths (imaginary color)',
        'It has zero luminance (pitch black)'
      ],
      answer: 0,
      why: 'On the CIE xy horseshoe, a display gamut triangle encloses every hue-saturation mix its three LED primaries can build positively. Outside that triangle requires a negative primary amount, so a standard display must clip or gamut-map it toward the border.',
      visual: function (el) { drawCIE(el, { space: 'rec709', point: [0.55, 0.48] }); }
    },
    {
      module: 'vision',
      q: 'In the full CIE xyY coordinate system, what crucial missing dimension does Y supply that (x, y) lack?',
      choices: ['Hue angle', 'Purity / saturation', 'Luminance (perceived brightness)', 'Correlated color temperature'],
      answer: 2,
      why: 'The chromaticity coordinates (x, y) strip away brightness so every shade lies flat on the horseshoe map; Y restores luminance. Two shades at identical (x, y) with Y = 0.05 vs Y = 0.8 look like dark olive vs bright lime.'
    },
    {
      module: 'vision',
      q: 'On the CIE horseshoe diagram, what is the straight diagonal bottom edge connecting deep red to deep violet?',
      choices: [
        'The line of purples (non-spectral mixtures of red + violet)',
        'Monochromatic green lasers around 520 nm',
        'The D65 daylight white locus',
        'The limit of the sRGB triangle'
      ],
      answer: 0,
      why: 'No single wavelength produces magenta or purple. The straight bottom border—the line of purples—is formed only by mixing the two opposite extremes of the visible spectrum (blue-violet ~380 nm and deep red ~700 nm).'
    },
    {
      module: 'transfer',
      q: 'In this plot of OETFs (Optical-to-Electrical Transfer Functions), which curve is ARRI LogC4?',
      choices: ['A', 'B', 'C'],
      answer: 2,
      why: 'LogC4 allocates more upper code room for extreme HDR highlight stops, so it maps 18% middle gray lowest of the three (~0.278). LogC3 places 18% gray around ~0.391, while display-referred sRGB places it highest at ~0.461.',
      visual: function (el) { drawCurves(el, ['srgb', 'logc3', 'logc4']); }
    },
    {
      module: 'transfer',
      q: 'At 18% scene middle gray (0.18 linear), which transfer curve outputs the lowest code value?',
      choices: ['sRGB', 'Rec.709', 'LogC3', 'LogC4'],
      answer: 3,
      why: 'Because LogC4 spans the widest highlight headroom in scene stops, it parks 18% middle gray lowest (~0.278), leaving roughly 72% of the code range above middle gray for highlights—compared to LogC3 (~0.391), Rec.709 (~0.409), and sRGB (~0.461).'
    },
    {
      module: 'transfer',
      q: 'Unlike relative camera logs, what does the HDR PQ (Perceptual Quantizer) transfer curve take as its input?',
      choices: [
        'Relative scene-linear 0–1 values scaled to white paper',
        'Normalized absolute display luminance (0 to 10,000 nits)',
        'Arbitrary uncalibrated exposure stops',
        'ACEScct grading log values'
      ],
      answer: 1,
      why: 'PQ is an absolute HDR curve tied to physical screen nits (candela per square meter): an input of 0.01 represents exactly 100 nits (SDR paper white), and 1.0 represents 10,000 nits.'
    },
    {
      module: 'spaces',
      q: 'Which RGB color-space triangle is highlighted on this CIE xy diagram?',
      choices: ['Rec.709 (sRGB)', 'DCI-P3', 'ACEScg (AP1)', 'ACES2065-1 (AP0)'],
      answer: 2,
      why: 'The highlighted triangle noticeably exceeds both Rec.709 and DCI-P3 while keeping its primaries practical for rendering math—identifying AP1, the gamut used by the ACEScg compositing space.',
      visual: function (el) { drawCIE(el, { space: 'ap1' }); }
    },
    {
      module: 'spaces',
      q: 'Converting an ultra-saturated cyan-green produces G = 0.85, B = 0.40, and R = -0.18 in Rec.709. What does that negative channel mean?',
      choices: [
        'The pixel exceeds monitor peak white brightness',
        'The color lies outside the Rec.709 gamut triangle',
        'The D65 white point was omitted',
        'It contains invisible infrared light'
      ],
      answer: 1,
      why: 'Any chromaticity outside an RGB gamut triangle requires subtracting one of the three primaries—producing a negative RGB channel. Narrow displays cannot emit negative light, so that color must be gamut-mapped inward.'
    },
    {
      module: 'spaces',
      q: 'Why do VFX and 3D render engines compute lighting in ACEScg (AP1) instead of Rec.709?',
      choices: [
        'To hold deeply saturated LEDs and neon lights without negative RGB channels',
        'To automatically bake in a filmic highlight roll-off',
        'To halve file sizes on disk',
        'To avoid white-point adaptation'
      ],
      answer: 0,
      why: 'Multiplying negative RGB channels in shaders or blurs creates mathematical artifacts. AP1 is wide enough to hold most real-world neon and laser saturation inside positive numbers, while avoiding AP0’s needlessly extreme imaginary primaries.'
    },
    {
      module: 'two-axes',
      q: '“Linear vs. Log” (transfer curve) and “Rec.709 vs. AP1” (gamut primaries) describe…',
      choices: [
        'Two names for the exact same setting',
        'Two completely independent axes (either can change alone)',
        'Two synonyms for ACEScct',
        'Settings used only inside LCD panels'
      ],
      answer: 1,
      why: 'A color space always has two independent pieces: the transfer function (how stops of brightness map to code numbers) and the gamut primaries (where Red, Green, and Blue sit on the CIE map). Either axis can vary independently.'
    },
    {
      module: 'two-axes',
      q: 'One panel draws raw scene-linear numbers directly to an sRGB screen; the other encodes for sRGB. Which shows the calibrated chart?',
      choices: ['A', 'B'],
      answer: 1,
      why: 'Linear values shown raw without an sRGB OETF (Opto-Electronic Transfer Function) look crushed and overly dark in midtones because the monitor expects a gamma-curved signal. Panel B is properly encoded for display.',
      visual: drawTwoAxes
    },
    {
      module: 'two-axes',
      q: 'An intense ACEScg (AP1) red emitter is saved directly into a clamped integer Rec.709 image. Why can’t decoding restore its original hue?',
      choices: [
        'Any negative green/blue channels required outside Rec.709 were clipped to zero at save time',
        'The H.264 bitstream always deletes red wavelengths',
        'Monitor luminance cannot exceed 100 nits',
        'The D50 white point shifted it'
      ],
      answer: 0,
      why: 'Encoding a wide-gamut color into a clamped 0–1 narrow gamut clips off the negative channel coordinates at the gamut wall. Once discarded at integer quantization/clamping, an inverse matrix cannot reconstruct the lost distance.'
    },
    {
      module: 'ocio',
      q: 'The camera file on disk is ARRI LogC3 / AWG3. Which OCIO Read-node chain decodes it accurately?',
      choices: ['Chain A', 'Chain B'],
      answer: 0,
      why: 'In OpenColorIO (OCIO), the Read node’s Input tag is a promise specifying which IDT (Input Device Transform) decodes the file. Selecting ARRI LogC3 in the Studio config restores neutral exposure and skin tones; tagging it as sRGB breaks contrast and hue.',
      visual: drawOCIO
    },
    {
      module: 'ocio',
      q: 'When every Read tag and View transform stay matched, why does switching working space between ACEScg (AP1) and ACES2065-1 (AP0) leave the final image identical?',
      choices: [
        'OCIO converts between AP1 and AP0 as exact linear coordinates of the same underlying light',
        'The working space selector is ignored by OCIO',
        'Monitors clamp AP0 down to AP1 automatically',
        'The RRT cancels working-space primaries'
      ],
      answer: 0,
      why: 'AP1 and AP0 are just two sets of RGB basis vectors describing the exact same CIE XYZ scene light. Converting in, doing linear scaling, and converting out through matched View transforms produces the exact same display pixels.'
    },
    {
      module: 'ocio',
      q: 'What critical pipeline ingredient is intentionally omitted from the lightweight ACES CG OCIO config?',
      choices: [
        'Camera-log Input Device Transforms (IDTs such as ARRI LogC3)',
        'The ACEScg (AP1) working space',
        'An ACES View transform for monitors',
        'A linear matrix for sRGB textures'
      ],
      answer: 0,
      why: 'A CG-only OCIO config omits camera-log manufacturer IDTs to stay lean for 3D renderers—so attempting to open raw camera footage under it leaves no matching ARRI LogC3 tag.'
    },
    {
      module: 'tonemap',
      q: 'Comparing tone mappers across scene exposure stops, which curve is AgX?',
      choices: ['A', 'B', 'C'],
      answer: 2,
      why: 'Curve C shows AgX lifting cleanly through the midtones while desaturating extreme emitters smoothly toward white to preserve hue—unlike Clip (A, flat ceiling cutoff) or classic ACES 1.x (B, stronger midtone toe/shoulder).',
      visual: drawTone
    },
    {
      module: 'tonemap',
      q: 'Why is a tone mapper fundamentally different from an OETF/EOTF transfer function?',
      choices: [
        'It is an artistic, lossy rendering from unbounded scene light to bounded display light—not an exact mathematical inverse',
        'It only operates inside HDR10 televisions',
        'It consists purely of a 3×3 color matrix',
        'It is embedded inside every RAW file header'
      ],
      answer: 0,
      why: 'A transfer function (like LogC3 or sRGB) is strictly invertible between two forms of the same signal. A tone mapper solves a creative look problem—compressing infinite highlights into 0–1 screen light—which cannot be undone cleanly.'
    },
    {
      module: 'tonemap',
      q: 'In the tone-mapping graph, what does the shaded gray histogram underneath the curves visualize?',
      choices: [
        'How many scene pixels fall at each brightness stop as exposure changes',
        'The size of the sRGB vs. AP1 triangles',
        'The camera’s white-point Kelvin value',
        'Video compression bitrate spikes'
      ],
      answer: 0,
      why: 'The histogram plots the distribution of scene luminance in stops. Sliding exposure shifts all those pixel values left or right under the curve so you can see whether bright pixels sit on the shoulder roll-off or hit the hard clip ceiling.'
    },
    {
      module: 'odt',
      q: 'Why does skipping the ODT and sending raw linear RRT pixels straight to a standard monitor make shadows crush dark and colors shift?',
      choices: [
        'The RRT output is still linear AP1 with no sRGB/gamma encoding curve and no primary adaptation matrix for your monitor hardware',
        'The ODT is responsible for adding exposure gain above 1.0',
        'Raw RRT pixels revert back into LogC3 integers',
        'Monitors require 4:2:0 chroma subsampling before illuminating pixels'
      ],
      answer: 0,
      why: 'The RRT only compresses dynamic range into an idealized device-independent linear image (in AP1). Without the ODT to adapt primaries (AP1 → Rec.709 D65) and apply the display OETF (sRGB/Gamma/PQ), shadows fall too dark on a computer monitor and hues shift.'
    },
    {
      module: 'odt',
      q: 'Comparing two Nuke Viewer ODTs on a standard D65 computer display, what makes Rec.709 Broadcast TV and sRGB (D60 Sim.) look different from standard sRGB (ACES)?',
      choices: [
        'Rec.709 Broadcast uses a deeper shadow toe (4.5× vs. sRGB’s 12.92×) giving punchier shadows, while sRGB (D60 Sim.) leaves ACES D60 white unadapted so whites look warm/creamy',
        'Rec.709 Broadcast disables the RRT highlight shoulder, while sRGB (D60 Sim.) switches to PQ 1,000 nits',
        'Both run different creative Show LUTs after the ODT',
        'Only Rec.709 Broadcast converts into AP1 working space'
      ],
      answer: 0,
      why: 'Each ODT mixes gamut adaptation, white-point adaptation (Bradford D60→D65 vs. leaving D60 unadapted for warm cinema paper white), transfer curve (sRGB vs. BT.709 / Gamma 2.4 vs. PQ), and peak nits for the target hardware.'
    },
    {
      module: 'odt',
      q: 'When viewing a raw HDR10 / PQ (1,000 nit) ODT file directly on a regular SDR laptop monitor without HDR tone-mapping, why does the image look flat and washed out?',
      choices: [
        'PQ encodes absolute nits up to 10,000 nits (placing 100-nit white around 0.508 and 1,000-nit peaks near 0.752), which an SDR sRGB monitor treats as dim gray midtones',
        'PQ clips every bright highlight directly at code 1.0',
        'HDR10 files discard green chroma channels before encoding',
        'PQ converts scene light into linear negative values'
      ],
      answer: 0,
      why: 'ST 2084 PQ is an absolute HDR transfer curve anchored to 10,000 nits, so an HDR10 signal puts dark shadows and midtones far higher up the 0–1 code range than sRGB while capping a 1,000-nit highlight around 0.752—making raw PQ codes look gray and washed out on an SDR screen.'
    },
    {
      module: 'grade',
      q: 'In an ACES color-managed pipeline, where should a creative CDL look or LMT (Look Modification Transform) be applied?',
      choices: [
        'Before the RRT (tone mapper), inside logarithmic ACEScct grading space',
        'After the ODT on final 8-bit sRGB frames',
        'Inside the OLED monitor hardware LUT only',
        'Before demosaicing the raw Bayer sensor pattern'
      ],
      answer: 0,
      why: 'Colorists grade in ACEScct (a logarithmic grading curve) before the RRT/ODT view transform. Keeping the look upstream preserves linear highlight headroom and lets the same creative grade drive HDR and SDR deliveries cleanly.'
    },
    {
      module: 'grade',
      q: 'In logarithmic ACEScct space, what does adjusting the CDL Offset slider primarily act like?',
      choices: [
        'A smooth overall shadow lift across dark stops without milky display flare',
        'Rotating primary hues around D65 white',
        'Changing the camera’s white balance filter',
        'Enabling 4:2:0 chroma subsampling'
      ],
      answer: 0,
      why: 'Because ACEScct spreads shadow stops evenly on a log scale, adding a constant Offset lifts blacks gently like traditional printer lights/lift—whereas adding that same constant in display-linear after RRT washes out the whole image like lens flare.'
    },
    {
      module: 'grade',
      q: 'Why does pushing a CDL grade after the RRT (in display-linear space) break highlights so quickly?',
      choices: [
        'The RRT already compressed all highlights tightly beneath 1.0, so boosting contrast slams them into flat clipping',
        'Post-RRT frames revert back to unbounded scene-linear light',
        'OCIO removes all primary matrices after the RRT',
        'It switches the monitor gamut from sRGB to AP0'
      ],
      answer: 0,
      why: 'Once the RRT compresses 10+ stops of highlight headroom down into the narrow top slice below 1.0, any post-RRT Slope or Power push destroys highlight separation instead of recovering detail from scene-referred space.'
    },
    {
      module: 'sensor',
      q: 'Which of these three panes shows the raw single-channel Bayer CFA (Color Filter Array) sensor readout before demosaicing?',
      choices: ['A', 'B', 'C'],
      answer: 1,
      why: 'Each silicon photosite only records one color filter (Red, Green, or Blue in a 2×2 RGGB mosaic). Pane B shows that checkerboard raw signal; A is the true optical image hitting the lens, and C is the full-color demosaiced reconstruction.',
      visual: drawBayer
    },
    {
      module: 'sensor',
      q: 'Why does a standard RGGB Bayer mosaic devote 50% of its photosites to green and only 25% each to red and blue?',
      choices: [
        'Human vision relies primarily on green wavelengths for perceived brightness (luminance) and fine edge sharpness',
        'Red and blue silicon diodes cost twice as much to manufacture',
        'To reduce raw camera file bit depth',
        'To skip white-balance multipliers in post'
      ],
      answer: 0,
      why: 'Our eyes’ V(λ) luminance response peaks in the green middle of the spectrum and carries nearly all spatial sharpness. Sampling green twice as densely gives demosaicing algorithms sharp luminance detail.'
    },
    {
      module: 'sensor',
      q: 'With aperture locked, you speed up the shutter by 2 stops (cutting light to ¼) and raise ISO from 100 to 400 (+2 stops gain) to compensate. What actually happens?',
      choices: [
        'Midtone brightness matches again, but fewer photons hit the sensor—raising noise and shrinking highlight headroom',
        'The final image is completely identical to shooting at ISO 100',
        'Highlight dynamic range expands by 2 extra stops',
        'The silicon photosites become physically 4× more sensitive to photons'
      ],
      answer: 0,
      why: 'ISO is electronic voltage gain applied after photons are caught, not higher physical light sensitivity. Boosting ISO restores midtone brightness on screen, but fewer photons means worse photon shot noise and a 2-stop lower sensor clipping ceiling.'
    },
    {
      module: 'compress',
      q: 'Which zoomed crop demonstrates 4:2:0 chroma subsampling?',
      choices: ['A', 'B'],
      answer: 1,
      why: 'In 4:2:0 video, full-resolution brightness (luma Y) is kept for every pixel, while blue/red color difference (Cb/Cr) is averaged across each 2×2 square of pixels—visibly smearing the sharp colored edges in Panel B while brightness stays crisp.',
      visual: drawChroma
    },
    {
      module: 'compress',
      q: 'What does recording 10-bit video buy you over 8-bit video in the same transfer curve?',
      choices: [
        'Four times as many discrete brightness steps per channel (1,024 vs. 256) to prevent sky banding during grading',
        'Two extra stops of bright highlight dynamic range in the lens',
        'A wider triangle of RGB gamut primaries',
        'Zero-cost lossless compression'
      ],
      answer: 0,
      why: 'Each added bit doubles the discrete integer steps per channel, so going from 8-bit (256 steps) to 10-bit (1,024 steps) quarters rounding step size—keeping smooth gradients free of contour stripes under color grading.'
    },
    {
      module: 'compress',
      q: 'You are delivering a VFX plate for green-screen keying, optical glow, and heavy color grading. Which format matches the job?',
      choices: [
        'ProRes 4444 XQ or OpenEXR',
        '8-bit 4:2:0 H.264',
        '8-bit 4:2:0 H.265',
        'Standard JPEG sequence'
      ],
      answer: 0,
      why: 'Keying needs clean un-smeared 4:4:4 chroma edges, and VFX glows/grading need 12-bit or floating-point EXR highlight headroom. Delivery formats like 8-bit 4:2:0 H.264/H.265 discard chroma resolution and headroom to shrink streaming bitrates.'
    }
  ];

  var TOTAL = QUESTIONS.length;

  function readQuiz() {
    try { return JSON.parse(localStorage.getItem(QUIZ_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }

  function writeQuiz(v) {
    try { localStorage.setItem(QUIZ_KEY, JSON.stringify(v)); } catch (e) { /* noop */ }
  }

  function byModule(answers) {
    var out = {};
    QUESTIONS.forEach(function (q, i) {
      if (!out[q.module]) out[q.module] = { correct: 0, total: 0 };
      out[q.module].total++;
      if (answers[i] === q.answer) out[q.module].correct++;
    });
    return out;
  }

  CL.widgets.recap = {
    mount: function (view, mod) {
      var content = CL.lessons.content.recap;

      view.innerHTML = [
        '<article class="module recap-page">',
        '  <header class="module-head">',
        '    <div class="kicker">' + esc(content.kicker) + '</div>',
        '    <h1>' + esc(content.title) + '</h1>',
        '    <p class="lede">' + esc(content.lede) + '</p>',
        '  </header>',
        '  <div class="callout"><div class="callout-label">Core takeaway (plain English)</div><p>' + esc(content.oneSentence) + '</p></div>',
        '  <section class="recap-dashboard" id="recap-dashboard"></section>',
        '  <section class="recap-quiz" id="recap-quiz"></section>',
        '  <div class="module-foot">',
        '    <button class="btn btn-complete" data-complete="recap">Mark complete</button>',
        '    <a class="btn btn-ghost" href="#/pipeline">Back to the pipeline</a>',
        '  </div>',
        '</article>'
      ].join('\n');

      var dashEl = view.querySelector('#recap-dashboard');
      var quizEl = view.querySelector('#recap-quiz');

      var state = {
        started: false,
        finished: false,
        index: 0,
        answers: new Array(TOTAL).fill(-1)
      };

      function score() {
        var n = 0;
        for (var i = 0; i < TOTAL; i++) if (state.answers[i] === QUESTIONS[i].answer) n++;
        return n;
      }

      function renderDashboard() {
        var progress = CL.app && CL.app.getProgress ? CL.app.getProgress() : {};
        var quiz = readQuiz();
        var modules = CL.lessons.modules.filter(function (m) { return !m.isRef; });
        var done = modules.filter(function (m) { return progress[m.id]; }).length;
        var best = quiz.best || 0;
        var last = quiz.last || null;
        var lastBy = last ? last.byModule || {} : {};

        var cards = [
          ['Modules complete', done + ' / ' + modules.length, Math.round((done / modules.length) * 100)],
          ['Quiz best', best + ' / ' + TOTAL, Math.round((best / TOTAL) * 100)],
          ['Last attempt', last ? last.score + ' / ' + TOTAL : '—', last ? Math.round((last.score / TOTAL) * 100) : 0],
          ['Questions', String(TOTAL), 100]
        ].map(function (c) {
          return '<div class="dash-card"><div class="dash-card-label">' + c[0] + '</div>' +
            '<div class="dash-card-value">' + c[1] + '</div>' +
            '<div class="dash-bar"><i style="width:' + c[2] + '%"></i></div></div>';
        }).join('');

        var grid = modules.map(function (m) {
          var isDone = !!progress[m.id];
          var acc = lastBy[m.id];
          return '<a class="dash-module' + (isDone ? ' done' : '') + '" href="#/' + m.id + '">' +
            '<span class="dm-num">' + String(m.num).padStart(2, '0') + '</span>' +
            '<span class="dm-title">' + esc(m.title) + '</span>' +
            (acc ? '<em>' + acc.correct + '/' + acc.total + '</em>' : '') +
            (isDone ? '<b>✓</b>' : '') +
            '</a>';
        }).join('');

        dashEl.innerHTML = '<div class="dash-cards">' + cards + '</div>' +
          '<div class="dash-modules">' + grid + '</div>';
      }

      function renderQuiz() {
        if (!state.started) {
          var quiz = readQuiz();
          quizEl.innerHTML = '<div class="quiz-start panel">' +
            '<div class="quiz-start-num">' + TOTAL + '</div>' +
            '<div class="quiz-start-copy"><h2>Final knowledge check: 3 questions per module</h2>' +
            '<p>Untimed review across every layer from physical light rays to final video compression. After each pick, read the plain-English breakdown before continuing. Shortcuts: keys <b>1–4</b> to answer, <b>Enter</b> for next.</p>' +
            (quiz.best ? '<p class="quiz-best">Best ' + quiz.best + ' / ' + TOTAL + '</p>' : '') +
            '</div><button class="btn btn-accent" id="recap-start">Start the recap</button></div>';
          view.querySelector('#recap-start').addEventListener('click', function () {
            state = { started: true, finished: false, index: 0, answers: new Array(TOTAL).fill(-1) };
            renderQuiz();
          });
          return;
        }

        if (state.finished) {
          renderResults();
          return;
        }

        var q = QUESTIONS[state.index];
        var m = CL.lessons.byId(q.module);
        var selected = state.answers[state.index];
        var s = score();

        quizEl.innerHTML = '<div class="quiz-card panel">' +
          '<div class="quiz-top"><div class="quiz-bar"><i style="width:' + ((state.index + 1) / TOTAL * 100) + '%"></i></div>' +
          '<span>Q ' + (state.index + 1) + ' / ' + TOTAL + '</span><span>score ' + s + '</span></div>' +
          '<div class="quiz-meta"><a class="quiz-module" href="#/' + q.module + '">Module ' +
          String(m.num).padStart(2, '0') + ' · ' + esc(m.title) + '</a></div>' +
          '<div class="quiz-visual" id="quiz-visual"></div>' +
          '<h2 class="quiz-q">' + esc(q.q) + '</h2>' +
          '<div class="quiz-choices" id="quiz-choices"></div>' +
          '<div class="quiz-feedback" id="quiz-feedback" hidden></div>' +
          '<div class="quiz-actions"><button class="btn btn-accent" id="quiz-next" disabled>' +
          (state.index === TOTAL - 1 ? 'See results' : 'Next') + '</button></div>' +
          '</div>';

        if (q.visual) q.visual(view.querySelector('#quiz-visual'));

        var choicesEl = view.querySelector('#quiz-choices');
        q.choices.forEach(function (choice, i) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'quiz-choice';
          b.dataset.i = i;
          b.innerHTML = '<span class="choice-letter">' + String.fromCharCode(65 + i) + '</span><span>' + esc(choice) + '</span>';
          if (selected >= 0) {
            b.disabled = true;
            b.classList.add('dim');
            if (i === q.answer) b.classList.add('correct');
            if (i === selected && selected !== q.answer) b.classList.add('wrong');
          } else {
            b.addEventListener('click', function () { choose(i); });
          }
          choicesEl.appendChild(b);
        });

        var next = view.querySelector('#quiz-next');
        if (selected >= 0) {
          next.disabled = false;
          next.addEventListener('click', nextQuestion);
          var fb = view.querySelector('#quiz-feedback');
          var ok = selected === q.answer;
          fb.hidden = false;
          fb.className = 'quiz-feedback ' + (ok ? 'ok' : 'bad');
          fb.innerHTML = '<b>' + (ok ? 'Correct' : 'Not quite') + '</b><p>' + esc(q.why) + '</p>' +
            '<a href="#/' + q.module + '">Review ' + esc(m.title) + ' →</a>';
        }
      }

      function choose(i) {
        if (state.answers[state.index] >= 0) return;
        state.answers[state.index] = i;
        renderQuiz();
      }

      function nextQuestion() {
        if (state.answers[state.index] < 0) return;
        if (state.index === TOTAL - 1) {
          finish();
        } else {
          state.index++;
          renderQuiz();
        }
      }

      function finish() {
        state.finished = true;
        var s = score();
        var by = byModule(state.answers);
        var prev = readQuiz();
        var best = Math.max(prev.best || 0, s);
        writeQuiz({
          best: best,
          last: {
            score: s,
            total: TOTAL,
            byModule: by,
            when: new Date().toISOString()
          }
        });
        renderResults();
        renderDashboard();
      }

      function renderResults() {
        var s = score();
        var pct = Math.round((s / TOTAL) * 100);
        var by = byModule(state.answers);
        var message = pct >= 90 ? 'Strong command of the full pipeline—from physical spectra through ACES to final delivery.'
          : pct >= 70 ? 'Solid foundation. Review the missed breakdowns below to lock down any shaky terms.'
          : pct >= 50 ? 'Good start—a few pipeline layers need a quick revisit in their interactive modules.'
          : 'Great warm-up: jump back into the modules behind any misses below, then give the recap another pass.';

        var rows = CL.lessons.modules.filter(function (m) { return by[m.id]; }).map(function (m) {
          var d = by[m.id];
          var p = Math.round((d.correct / d.total) * 100);
          return '<a class="result-row" href="#/' + m.id + '"><span>' + String(m.num).padStart(2, '0') + ' · ' + esc(m.title) +
            '</span><b>' + d.correct + ' / ' + d.total + '</b><i><em style="width:' + p + '%"></em></i></a>';
        }).join('');

        var review = QUESTIONS.map(function (q, i) {
          var ok = state.answers[i] === q.answer;
          var your = state.answers[i] >= 0 ? String.fromCharCode(65 + state.answers[i]) : '—';
          var correct = String.fromCharCode(65 + q.answer);
          return '<details class="review-item ' + (ok ? 'ok' : 'bad') + '">' +
            '<summary><span>Q' + (i + 1) + '</span> ' + esc(q.q) + '<b>' + (ok ? '✓' : '✗') + '</b></summary>' +
            '<p>Your answer: <b>' + your + '</b> · Correct: <b>' + correct + '</b></p>' +
            '<p>' + esc(q.why) + '</p></details>';
        }).join('');

        quizEl.innerHTML = '<div class="quiz-results panel">' +
          '<div class="result-head"><div class="result-score">' + s + '<span>/' + TOTAL + '</span></div>' +
          '<div><h2>' + esc(message) + '</h2><p>' + pct + '% · best ' + readQuiz().best + ' / ' + TOTAL + '</p></div>' +
          '<button class="btn btn-accent" id="recap-retry">Retry</button></div>' +
          '<div class="result-modules">' + rows + '</div>' +
          '<div class="result-review">' + review + '</div>' +
          '</div>';

        view.querySelector('#recap-retry').addEventListener('click', function () {
          state = { started: true, finished: false, index: 0, answers: new Array(TOTAL).fill(-1) };
          renderQuiz();
        });
      }

      function onKey(e) {
        if (!state.started || state.finished) return;
        if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
        if (/^[1-4]$/.test(e.key)) {
          var i = parseInt(e.key, 10) - 1;
          if (i < QUESTIONS[state.index].choices.length) {
            e.preventDefault();
            choose(i);
          }
        } else if (e.key === 'Enter' && state.answers[state.index] >= 0) {
          if (e.target && e.target.tagName === 'BUTTON') return;
          e.preventDefault();
          nextQuestion();
        }
      }

      function onProgress() { renderDashboard(); }

      document.addEventListener('keydown', onKey);
      document.addEventListener('colorlab:progress', onProgress);

      renderDashboard();
      renderQuiz();

      return function cleanup() {
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('colorlab:progress', onProgress);
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
