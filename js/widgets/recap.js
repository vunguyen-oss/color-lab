/* Color Lab — Module 11: Recap quiz + progress dashboard */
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
      q: 'Which stage sits between the camera file and ACEScg?',
      choices: ['The IDT', 'The RRT', 'The ODT', 'The display'],
      answer: 0,
      why: 'The Input Device Transform decodes the camera’s log curve and primaries into the scene-referred ACES working space.',
      visual: drawPipeline
    },
    {
      module: 'pipeline',
      q: 'Which stage is scene-linear in a standard ACES pipeline?',
      choices: ['The camera file', 'The working space (ACEScg)', 'The ODT', 'The display'],
      answer: 1,
      why: 'The working space is where compositing math happens in scene-linear light; the file and the display are encoded.'
    },
    {
      module: 'pipeline',
      q: 'What does the RRT do?',
      choices: ['Decodes the camera file', 'Maps scene-linear light to display-referred', 'Encodes sRGB for the monitor', 'Stores the grade'],
      answer: 1,
      why: 'The RRT applies the filmic tone mapping and produces an idealized display-referred image; the ODT adapts that for a specific display.'
    },
    {
      module: 'light',
      q: 'Two different spectra produce the same XYZ. What is that called?',
      choices: ['Noise', 'Metamerism', 'Clipping', 'Chromatic adaptation'],
      answer: 1,
      why: 'The eye integrates each spectrum through three cone responses. If the three integrals match, the color matches even when the spectra differ.'
    },
    {
      module: 'light',
      q: 'Which quantity is physical power per area per solid angle?',
      choices: ['Luminance', 'Illuminance', 'Radiance', 'Exposure'],
      answer: 2,
      why: 'Radiance is the physical measure. Luminance is radiance weighted by human sensitivity; illuminance is flux arriving on a surface.'
    },
    {
      module: 'light',
      q: 'What do the two spectra demonstrate?',
      choices: ['The same color from different spectra', 'The same spectrum at different exposures', 'A color-space transform', 'Sensor noise'],
      answer: 0,
      why: 'The solid and dashed spectra are metamers: different physical distributions that produce the same XYZ and therefore the same color.',
      visual: drawSPD
    },
    {
      module: 'vision',
      q: 'The marker sits outside the sRGB triangle. What does that mean?',
      choices: ['It is outside the sRGB gamut', 'It is brighter than white', 'It is outside the spectral locus', 'It has no luminance'],
      answer: 0,
      why: 'A chromaticity outside the triangle needs a negative amount of one primary. A display must gamut-map it to show something.',
      visual: function (el) { drawCIE(el, { space: 'rec709', point: [0.55, 0.48] }); }
    },
    {
      module: 'vision',
      q: 'What does Y add to x and y?',
      choices: ['Hue', 'Saturation', 'Luminance', 'White point'],
      answer: 2,
      why: 'x and y fix the chromaticity; Y fixes brightness. The same xy at a different Y is the same color at a different luminance.'
    },
    {
      module: 'vision',
      q: 'What is the straight edge of the horseshoe?',
      choices: ['The line of purples', 'The 520 nm locus', 'The D65 white point', 'The sRGB gamut'],
      answer: 0,
      why: 'The straight edge is not a wavelength. It is the set of mixtures of the two spectral extremes — the line of purples.'
    },
    {
      module: 'transfer',
      q: 'Which curve is LogC4?',
      choices: ['A', 'B', 'C'],
      answer: 2,
      why: 'LogC4 encodes 18% gray at about 0.278, the lowest of these three. LogC3 is around 0.391 and sRGB around 0.461.',
      visual: function (el) { drawCurves(el, ['srgb', 'logc3', 'logc4']); }
    },
    {
      module: 'transfer',
      q: 'At 18% scene gray, which curve gives the lowest code value?',
      choices: ['sRGB', 'Rec.709', 'LogC3', 'LogC4'],
      answer: 3,
      why: 'The 18% code values are roughly sRGB 0.461, Rec.709 0.409, LogC3 0.391 and LogC4 0.278.'
    },
    {
      module: 'transfer',
      q: 'PQ’s input is…',
      choices: ['scene-linear 0–1', 'normalized absolute luminance (0–10,000 nits)', 'relative scene light', 'ACEScct'],
      answer: 1,
      why: 'PQ is an absolute HDR curve: its input is normalized luminance, where 0.01 means 100 nits and 1.0 means 10,000 nits.'
    },
    {
      module: 'spaces',
      q: 'Which gamut is highlighted?',
      choices: ['Rec.709', 'DCI-P3', 'ACEScg (AP1)', 'ACES2065-1 (AP0)'],
      answer: 2,
      why: 'The highlighted triangle is wider than Rec.709 and P3, and sits inside the locus. That is AP1, the ACEScg gamut.',
      visual: function (el) { drawCIE(el, { space: 'ap1' }); }
    },
    {
      module: 'spaces',
      q: 'A color produces a negative green in Rec.709. What does that mean?',
      choices: ['It is brighter than white', 'It is outside the Rec.709 gamut', 'The white point is wrong', 'It is infrared'],
      answer: 1,
      why: 'The color needs a negative amount of the green primary. It lies outside the Rec.709 triangle and must be gamut-mapped.'
    },
    {
      module: 'spaces',
      q: 'Why does ACEScg use AP1 rather than Rec.709?',
      choices: ['To hold saturated practicals without negative channels', 'To make the image look filmic', 'To reduce bit depth', 'To avoid white point adaptation'],
      answer: 0,
      why: 'AP1 is wide enough for saturated LEDs and practicals, so the compositing math stays positive, while remaining smaller than AP0’s imaginary primaries.'
    },
    {
      module: 'two-axes',
      q: 'Scene-linear and wide-gamut are…',
      choices: ['The same property', 'Independent properties', 'Two names for ACEScct', 'Only relevant to displays'],
      answer: 1,
      why: 'The transfer function and the primaries are independent axes. ACEScg happens to be linear and wide, but either can change without the other.'
    },
    {
      module: 'two-axes',
      q: 'Which panel is the properly displayed in-gamut chart?',
      choices: ['A', 'B'],
      answer: 1,
      why: 'The raw buffer interprets linear code values as sRGB, so it looks dark. The proper display decodes the tag and encodes for the display.',
      visual: drawTwoAxes
    },
    {
      module: 'two-axes',
      q: 'An AP1 red emitter is encoded to Rec.709. Why can’t it be recovered?',
      choices: ['The negative green/blue were clipped at encode', 'The file was compressed with H.264', 'The display is too bright', 'The white point was D50'],
      answer: 0,
      why: 'Rec.709 cannot represent the color: the encoder clips the negative channels. Decoding cannot invent the values that were thrown away.'
    },
    {
      module: 'ocio',
      q: 'Which chain is correctly tagged for the LogC3/AWG3 file?',
      choices: ['Chain A', 'Chain B'],
      answer: 0,
      why: 'The Read tag must match the file. The Studio config contains the ARRI LogC3 input; reading the LogC3 file as sRGB is a wrong promise.',
      visual: drawOCIO
    },
    {
      module: 'ocio',
      q: 'Why does switching the working space not change the final image?',
      choices: ['It re-expresses the same scene through a correct chain', 'The working space is ignored', 'The display clamps everything', 'The view transform cancels it'],
      answer: 0,
      why: 'AP1 and AP0 are different coordinates for the same scene. A correct chain converts through the working space without changing the color.'
    },
    {
      module: 'ocio',
      q: 'What does the ACES CG config lack?',
      choices: ['Camera-log input transforms', 'ACEScg', 'A display transform', 'A working space'],
      answer: 0,
      why: 'The CG config is built for renders, not camera footage. It has sRGB, ACEScg, ACES2065-1 and Linear Rec.709, but no ARRI LogC3.'
    },
    {
      module: 'tonemap',
      q: 'Which curve is AgX?',
      choices: ['A', 'B', 'C'],
      answer: 2,
      why: 'AgX sits highest in the midtones of these three. ACES is the filmic reference; Clip has the hard corner and no roll-off.',
      visual: drawTone
    },
    {
      module: 'tonemap',
      q: 'Why is a tone map not a transfer function?',
      choices: ['It is not reversible; it changes scene light into display light', 'It only works on HDR', 'It is a matrix', 'It is part of the file'],
      answer: 0,
      why: 'A transfer function encodes or decodes a signal. A tone map is a look: it compresses scene-referred light into a display-referred image and cannot be undone exactly.'
    },
    {
      module: 'tonemap',
      q: 'What does the histogram show?',
      choices: ['The distribution of scene luminance', 'The gamut triangles', 'The white point', 'The codec bitrate'],
      answer: 0,
      why: 'The histogram shows where the scene’s luminance sits. Exposure shifts it; the tone curve decides which part gets compressed.'
    },
    {
      module: 'grade',
      q: 'Where does an ACES look/LMT sit?',
      choices: ['Before the RRT, applied in ACEScct', 'After the ODT', 'In the display', 'In the camera file'],
      answer: 0,
      why: 'The look is authored in log (ACEScct), converted back to ACEScg, then passed through the RRT and ODT.'
    },
    {
      module: 'grade',
      q: 'Offset in ACEScct behaves like…',
      choices: ['A lift in log space', 'A matrix rotation', 'A white point change', 'A codec'],
      answer: 0,
      why: 'In log, Offset lifts the shadows predictably. In display-linear it acts like flare or exposure added to the display signal.'
    },
    {
      module: 'grade',
      q: 'Why is grading after the RRT a problem?',
      choices: ['Highlights are already compressed; the grade can clip or crush them', 'The image is scene-linear', 'The colors are not tagged', 'The LUT is missing'],
      answer: 0,
      why: 'The RRT has already squeezed the highlights into display range. A post-RRT grade can clip values that were still recoverable in scene-linear.'
    },
    {
      module: 'sensor',
      q: 'Which panel is the Bayer raw buffer?',
      choices: ['A', 'B', 'C'],
      answer: 1,
      why: 'Each photosite samples one channel. Panel B shows the raw mosaic; A is the original scene and C is the demosaiced reconstruction.',
      visual: drawBayer
    },
    {
      module: 'sensor',
      q: 'Why are 50% of Bayer photosites green?',
      choices: ['Green carries most of the luminance detail', 'The sensor has more green LEDs', 'To reduce file size', 'To avoid white balance'],
      answer: 0,
      why: 'Human vision is most sensitive to green, and luminance detail matters most. The extra green samples improve the reconstructed luma.'
    },
    {
      module: 'sensor',
      q: 'Raise ISO and compensate with the shutter. What happens?',
      choices: ['Brightness returns, noise increases, dynamic range shrinks', 'Everything returns to ISO 100', 'The highlights expand', 'The sensor becomes more sensitive'],
      answer: 0,
      why: 'You traded light for gain. The signal comes back to the same level, but fewer photons reached the sensor, so the noise is worse and the usable range is smaller.'
    },
    {
      module: 'compress',
      q: 'Which panel is 4:2:0?',
      choices: ['A', 'B'],
      answer: 1,
      why: '4:2:0 keeps a quarter of the chroma samples. Panel B’s colored checkerboard is averaged; luma stays full resolution.',
      visual: drawChroma
    },
    {
      module: 'compress',
      q: 'What does 10-bit buy over 8-bit?',
      choices: ['Four times the code values and smoother gradients', 'More dynamic range in the scene', 'A wider gamut', 'A free codec'],
      answer: 0,
      why: 'Two more bits per channel mean four times the code values: smoother gradients and more headroom for grading, not more scene dynamic range by itself.'
    },
    {
      module: 'compress',
      q: 'Which codec for a VFX plate?',
      choices: ['ProRes 4444 XQ or EXR', 'H.264', 'H.265', 'JPEG'],
      answer: 0,
      why: 'A plate needs 4:4:4 color, high bit depth and minimal compression. H.264/H.265 would starve the key and the grade.'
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
        '  <div class="callout"><div class="callout-label">In one sentence</div><p>' + esc(content.oneSentence) + '</p></div>',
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
        var modules = CL.lessons.modules;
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
            '<div class="quiz-start-copy"><h2>Three questions per layer</h2>' +
            '<p>No timer. Answer, read the why, then move on. Use <b>1–4</b> to answer and <b>Enter</b> for next.</p>' +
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
        var message = pct >= 90 ? 'The pipeline is yours.'
          : pct >= 70 ? 'Solid. Revisit the misses below.'
          : pct >= 50 ? 'A good map. A few layers need a second pass.'
          : 'Start with the modules behind the misses; then retry.';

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
