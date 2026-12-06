/* Color Lab — Module 2: Human Vision & CIE */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmt(v, n) { return Number(v).toFixed(n == null ? 4 : n); }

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

  function clampedSRGB(linear) {
    var cl = linear.map(function (v) { return C.clamp(v, 0, 1); });
    var max = Math.max(cl[0], cl[1], cl[2]);
    if (max > 0) cl = cl.map(function (v) { return v / max; });
    return cl;
  }

  CL.widgets.vision = {
    mount: function (view, mod) {
      var c = CL.lessons.content.vision;

      var demo = [
        '<div class="demo panel cie-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive</div><h2>The chromaticity diagram</h2></div>',
        '    <div class="segmented" id="cie-mode" role="tablist" aria-label="Out-of-gamut handling">',
        '      <button class="seg active" data-mode="desat" role="tab" aria-selected="true">Desaturate</button>',
        '      <button class="seg" data-mode="clamp" role="tab" aria-selected="false">Clamp</button>',
        '    </div>',
        '  </div>',
        '  <div class="cie-layout">',
        '    <div class="diagram-wrap"><canvas id="cie-canvas"></canvas></div>',
        '    <div class="readout-panel">',
        '      <div class="readout-title">Selected chromaticity</div>',
        '      <div class="swatch swatch-tall" id="cie-swatch"></div>',
        '      <div class="readout-grid" id="cie-readout"></div>',
        '      <div class="preset-row" id="cie-presets"></div>',
        '      <p class="readout-note">Chromaticity coordinates <code>(x, y)</code> measure hue and saturation only, ignoring brightness. Here we lock brightness <code>Y = 1</code> and scale the swatch so the brightest channel hits 1.0—showing pure color quality rather than exposure.</p>',
        '    </div>',
        '  </div>',
        '  <div class="demo-note">The horseshoe border ("spectral locus") plots pure single-wavelength light (380–700 nm); the dashed bottom line ("line of purples") connects violet and red mixtures. The triangle marks the subset of colors an sRGB monitor can actually display.</div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var canvas = view.querySelector('#cie-canvas');
      var swatchEl = view.querySelector('#cie-swatch');
      var readoutEl = view.querySelector('#cie-readout');
      var presetsEl = view.querySelector('#cie-presets');
      var modeButtons = Array.prototype.slice.call(view.querySelectorAll('#cie-mode .seg'));

      var mode = 'desat';
      var current = { x: 0.3127, y: 0.3290 };

      var diagram = new CL.Chromaticity(canvas, {
        triangles: ['rec709'],
        onPick: function (x, y, info) { update(x, y, info.insideLocus); }
      });

      function update(x, y, insideLocus) {
        current = { x: x, y: y };
        var xyz = C.xyToXYZ(x, y, 1);
        var linear = C.xyzToRgb(xyz, 'rec709');
        var linearRaw = linear.slice();

        var mapped, status, swatchRgb, desatPct = 0;
        if (mode === 'desat') {
          var m = C.gamutMapSRGB(linear);
          mapped = m.rgb;
          desatPct = m.desaturated ? (1 - m.t) * 100 : 0;
          status = m.clipped
            ? '<span class="badge warn">out of sRGB — desaturated ' + desatPct.toFixed(1) + '%</span>'
            : '<span class="badge ok">in sRGB gamut</span>';
        } else {
          mapped = clampedSRGB(linear);
          var clipped = linear.some(function (v) { return v < -1e-9; });
          desatPct = 0;
          status = clipped
            ? '<span class="badge warn">clamped — hue shifted</span>'
            : '<span class="badge ok">in sRGB gamut</span>';
        }

        swatchRgb = mapped.map(function (v) { return C.srgb.encode(C.clamp(v, 0, 1)); });
        swatchEl.style.background = rgbCss(swatchRgb);

        var near = insideLocus ? '' : '<div class="metric-note warn-text">Outside the human vision horseshoe (spectral locus) — no physical light can create this point.</div>';
        var row = function (label, value, cls) {
          return '<div class="metric"><span>' + label + '</span><b class="' + (cls || '') + '">' + value + '</b></div>';
        };
        readoutEl.innerHTML =
          row('x', fmt(x, 4)) + row('y', fmt(y, 4)) +
          row('X', fmt(xyz[0], 3)) + row('Y (fixed)', fmt(xyz[1], 3)) + row('Z', fmt(xyz[2], 3)) +
          row('linear R', fmt(linearRaw[0], 4), linearRaw[0] < 0 ? 'neg' : '') +
          row('linear G', fmt(linearRaw[1], 4), linearRaw[1] < 0 ? 'neg' : '') +
          row('linear B', fmt(linearRaw[2], 4), linearRaw[2] < 0 ? 'neg' : '') +
          row('sRGB', hexCss(swatchRgb)) +
          row('8-bit', swatchRgb.map(function (v) { return Math.round(v * 255); }).join(' / ')) +
          '<div class="metric wide"><span>status</span><b>' + status + '</b></div>' + near;

        diagram.pointOut = !insideLocus || (mode === 'desat'
          ? C.gamutMapSRGB(linear).clipped
          : linear.some(function (v) { return v < -1e-9; }));
        diagram.setPoint(x, y, diagram.pointOut);
      }

      modeButtons.forEach(function (b) {
        b.addEventListener('click', function () {
          mode = b.dataset.mode;
          modeButtons.forEach(function (x) {
            var on = x === b;
            x.classList.toggle('active', on);
            x.setAttribute('aria-selected', on ? 'true' : 'false');
          });
          update(current.x, current.y, diagram.insideLocus(current.x, current.y));
        });
      });

      var presets = [
        { label: 'D65', x: 0.3127, y: 0.3290 },
        { label: 'sRGB red', x: 0.64, y: 0.33 },
        { label: '520 nm', x: 0.0743, y: 0.8338 },
        { label: 'AP1 red', x: 0.713, y: 0.293 },
        { label: 'skin', x: 0.40, y: 0.35 }
      ];
      presets.forEach(function (p) {
        var b = document.createElement('button');
        b.className = 'btn btn-small';
        b.textContent = p.label;
        b.addEventListener('click', function () {
          var inside = diagram.insideLocus(p.x, p.y);
          diagram.setPoint(p.x, p.y, !inside);
          update(p.x, p.y, inside);
        });
        presetsEl.appendChild(b);
      });

      diagram.setPoint(0.3127, 0.3290, false);
      update(0.3127, 0.3290, true);

      return function cleanup() { diagram.destroy(); };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
