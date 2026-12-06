/* Color Lab — Module 1: Light & Color */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var S = CL.spectral;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmt(v, n) {
    if (!isFinite(v)) return '—';
    return Number(v).toFixed(n == null ? 3 : n);
  }

  function rgbCss(srgb) {
    return 'rgb(' + srgb.map(function (v) {
      return Math.round(C.clamp(v, 0, 1) * 255);
    }).join(', ') + ')';
  }

  function hexCss(srgb) {
    return '#' + srgb.map(function (v) {
      var h = Math.round(C.clamp(v, 0, 1) * 255).toString(16);
      return h.length === 1 ? '0' + h : h;
    }).join('');
  }

  var PRESETS = {
    daylight: [
      { mu: 450, sigma: 40, amp: 1.0, color: '#4cc2ff' },
      { mu: 540, sigma: 55, amp: 0.55, color: '#57d9a3' },
      { mu: 630, sigma: 70, amp: 1.0, color: '#ff6b6b' }
    ],
    tungsten: [
      { mu: 460, sigma: 50, amp: 0.15, color: '#4cc2ff' },
      { mu: 540, sigma: 60, amp: 0.35, color: '#57d9a3' },
      { mu: 610, sigma: 70, amp: 1.0, color: '#ff6b6b' }
    ],
    led: [
      { mu: 450, sigma: 12, amp: 0.9, color: '#4cc2ff' },
      { mu: 530, sigma: 12, amp: 0.8, color: '#57d9a3' },
      { mu: 610, sigma: 12, amp: 0.7, color: '#ff6b6b' }
    ]
  };

  CL.widgets.light = {
    mount: function (view, mod) {
      var c = CL.lessons.content.light;

      var demo = [
        '<div class="demo panel light-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive · Spectrum Mixer</div><h2>Build a light spectrum, then match it</h2></div>',
        '    <div class="demo-controls"><button class="btn" id="spd-reset">Reset</button><button class="btn btn-accent" id="spd-metamer">Solve metamer</button></div>',
        '  </div>',
        '  <div class="spd-layout">',
        '    <div class="spd-main">',
        '      <div class="canvas-wrap"><canvas id="spd-plot"></canvas></div>',
        '      <div class="spd-hint">Drag the three peak handles left/right (wavelength in nm) or up/down (brightness). The white curve is the combined Spectral Power Distribution (SPD); click "Solve metamer" to generate a completely different spiky spectrum that looks identical to human eyes.</div>',
        '      <div id="spd-glossary"></div>',
        '    </div>',
        '    <div class="spd-side">',
        '      <div class="swatch-card">',
        '        <div class="swatch-label">Your spectrum</div>',
        '        <div class="swatch" id="spd-swatch"></div>',
        '        <div class="swatch-readout" id="spd-readout"></div>',
        '      </div>',
        '      <div class="swatch-card" id="spd-metamer-card" hidden>',
        '        <div class="swatch-label">Metamer · same XYZ</div>',
        '        <div class="swatch" id="spd-metamer-swatch"></div>',
        '        <div class="swatch-readout" id="spd-metamer-readout"></div>',
        '      </div>',
        '      <div class="preset-row" id="spd-presets"></div>',
        '    </div>',
        '  </div>',
        '  <div class="demo-note">Human eyes blend every light spectrum through only three cone receptors (standardized as CIE XYZ). Because 81 wavelengths collapse into 3 numbers, completely different spectrums can look identical—that is called metamerism.</div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var canvas = view.querySelector('#spd-plot');
      var swatchEl = view.querySelector('#spd-swatch');
      var readoutEl = view.querySelector('#spd-readout');
      var metamerCard = view.querySelector('#spd-metamer-card');
      var metamerSwatch = view.querySelector('#spd-metamer-swatch');
      var metamerReadout = view.querySelector('#spd-metamer-readout');
      var presetsEl = view.querySelector('#spd-presets');
      var resetBtn = view.querySelector('#spd-reset');
      var metamerBtn = view.querySelector('#spd-metamer');
      var plot = new CL.Plot(canvas, { aspect: 0.48, margin: { l: 54, r: 18, t: 16, b: 42 } });

      var peaks = PRESETS.daylight.map(function (p) { return Object.assign({}, p); });
      var metamer = null;
      var dragging = -1;
      var dirty = false;
      var raf = null;
      var resizeRaf = null;

      function spdFn() { return S.peaksToSPD(peaks); }

      function targetXYZ() { return S.spdToXYZ(spdFn()); }

      function colorInfo(xyz) {
        return S.swatchFromXYZ(xyz);
      }

      function draw() {
        if (!canvas.isConnected) return;
        var targetPeak = 0;
        for (var ww = 380; ww <= 780; ww += 5) targetPeak = Math.max(targetPeak, spdFn()(ww));
        var metaScale = 1;
        if (metamer && metamer.ok) {
          var metaPeak = 0;
          for (var mm = 380; mm <= 780; mm += 5) metaPeak = Math.max(metaPeak, metamer.spd(mm));
          if (metaPeak > 0) metaScale = targetPeak / metaPeak;
        }
        var m = Math.max(2.0, Math.max.apply(null, peaks.map(function (p) { return p.amp; })) * 1.8);
        plot.clear();
        plot.setScales({ xMin: 380, xMax: 780, yMin: 0, yMax: m });
        plot.grid({
          xTicks: [400, 450, 500, 550, 600, 650, 700, 750],
          yTicks: [0, m / 4, m / 2, (m * 3) / 4, m],
          xFormat: function (v) { return String(v); },
          yFormat: function (v) { return v.toFixed(2); },
          xLabel: 'wavelength (nm)',
          yLabel: 'relative power'
        });

        if (metamer && metamer.ok) {
          metamer.bands.forEach(function (b) {
            plot.line(S.line(function (w) {
              return S.gaussian(w, b.mu, b.sigma, b.amp) * metaScale;
            }, 220), { color: 'rgba(76,194,255,0.34)', width: 1, dash: [2, 3] });
          });
          plot.line(S.line(function (w) {
            return metamer.spd(w) * metaScale;
          }, 260), { color: 'rgba(230,237,243,0.65)', width: 1.6, dash: [4, 4] });
        }

        peaks.forEach(function (p, i) {
          plot.line(S.line(function (w) {
            return S.gaussian(w, p.mu, p.sigma, p.amp);
          }, 220), { color: p.color, width: 1.35, alpha: 0.9 });
        });

        plot.line(S.line(spdFn(), 260), { color: '#f2f7fb', width: 2.3 });

        peaks.forEach(function (p) {
          plot.dot(p.mu, p.amp, { color: p.color, r: 6, ring: 'rgba(8,12,16,0.95)' });
        });
        plot.label('Visible human eye range: 380–780 nm', plot.opts.margin.l + plot.plotW - 8, plot.opts.margin.t + 10,
          { align: 'right', color: 'rgba(143,162,179,0.75)' });

        plot.border();
      }

      view.querySelector('#spd-glossary').innerHTML = CL.ui.glossary([
        { term: 'Combined SPD (White)', color: '#f2f7fb', desc: 'Sum of all three bands at every wavelength; total physical energy entering the camera lens or eye.' },
        { term: 'R / G / B Handles', color: '#4cc2ff', desc: 'Draggable Gaussian peaks sliding left/right across wavelength (nm) and up/down for emission power.' },
        { term: 'Metamer Match (Dashed)', color: '#e9f1f8', dash: true, desc: 'Appears only after clicking Solve Metamer: completely different spikes producing identical CIE XYZ color.' }
      ], 'Reading the spectrum plot');

      function scheduleDraw() {
        if (dirty) return;
        dirty = true;
        raf = requestAnimationFrame(function () {
          dirty = false;
          draw();
        });
      }

      function updateSwatches() {
        var xyz = targetXYZ();
        var info = colorInfo(xyz);
        swatchEl.style.background = rgbCss(info.srgb);
        readoutEl.innerHTML =
          'xy <b>' + fmt(info.xy[0], 4) + ', ' + fmt(info.xy[1], 4) + '</b><br>' +
          'XYZ ' + fmt(info.xyz[0], 2) + ', ' + fmt(info.xyz[1], 2) + ', ' + fmt(info.xyz[2], 2) + '<br>' +
          'sRGB ' + hexCss(info.srgb) +
          (info.clipped ? '<br><span class="badge warn">outside sRGB — mapped</span>' : '');

        if (metamer && metamer.ok) {
          var mi = colorInfo(metamer.xyz);
          metamerSwatch.style.background = rgbCss(mi.srgb);
          var dxy = Math.hypot(info.xy[0] - mi.xy[0], info.xy[1] - mi.xy[1]);
          metamerReadout.innerHTML =
            'xy <b>' + fmt(mi.xy[0], 4) + ', ' + fmt(mi.xy[1], 4) + '</b><br>' +
            'Δxy <b>' + fmt(dxy, 5) + '</b> · bands ' + metamer.wavelengths.join(' / ') + ' nm<br>' +
            'XYZ error ' + metamer.error.toExponential(1);
        }
      }

      function render() {
        scheduleDraw();
        updateSwatches();
      }

      function setPreset(name) {
        peaks = PRESETS[name].map(function (p) { return Object.assign({}, p); });
        metamer = null;
        metamerCard.hidden = true;
        render();
      }

      Object.keys(PRESETS).forEach(function (name) {
        var b = document.createElement('button');
        b.className = 'btn btn-small';
        b.textContent = name.charAt(0).toUpperCase() + name.slice(1);
        b.addEventListener('click', function () { setPreset(name); });
        presetsEl.appendChild(b);
      });

      resetBtn.addEventListener('click', function () { setPreset('daylight'); });

      metamerBtn.addEventListener('click', function () {
        var m = S.metamer(targetXYZ(), { sigma: 14 });
        metamer = m;
        if (m.ok) {
          metamerCard.hidden = false;
          updateSwatches();
          scheduleDraw();
        } else {
          metamerCard.hidden = false;
          metamerSwatch.style.background = '#0b1015';
          metamerReadout.innerHTML = '<span class="badge warn">No positive 3-band metamer</span><br>Try a target closer to the middle of the locus.';
          scheduleDraw();
        }
      });

      function nearestHandle(d) {
        var best = -1;
        var bestDist = 20;
        peaks.forEach(function (p, i) {
          var px = plot.xToPx(p.mu);
          var py = plot.yToPx(p.amp);
          var dist = Math.hypot(d.px - px, d.py - py);
          if (dist < bestDist) { bestDist = dist; best = i; }
        });
        return best;
      }

      canvas.addEventListener('pointerdown', function (e) {
        var d = plot.eventToData(e);
        var i = nearestHandle(d);
        if (i < 0) return;
        dragging = i;
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
        e.preventDefault();
      });

      canvas.addEventListener('pointermove', function (e) {
        if (dragging < 0) return;
        var d = plot.eventToData(e);
        var p = peaks[dragging];
        p.mu = C.clamp(d.x, 380, 780);
        var yMax = Math.max(2.0, Math.max.apply(null, peaks.map(function (q) { return q.amp; })) * 1.8);
        p.amp = C.clamp(d.y, 0.02, yMax);
        metamer = null;
        metamerCard.hidden = true;
        render();
        e.preventDefault();
      });

      function endDrag(e) {
        if (dragging < 0) return;
        dragging = -1;
        try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
      }
      canvas.addEventListener('pointerup', endDrag);
      canvas.addEventListener('pointercancel', endDrag);

      function onResize() {
        if (resizeRaf) return;
        resizeRaf = requestAnimationFrame(function () {
          resizeRaf = null;
          plot.resize();
          draw();
        });
      }
      window.addEventListener('resize', onResize);

      render();
      return function cleanup() {
        window.removeEventListener('resize', onResize);
        if (raf) cancelAnimationFrame(raf);
        if (resizeRaf) cancelAnimationFrame(resizeRaf);
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
