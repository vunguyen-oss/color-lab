/* Color Lab — Module 4: Spaces & Gamuts */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var COLORS = CL.Chromaticity.SPACE_COLORS;

  var ORDER = ['rec709', 'p3', 'ap1', 'ap0'];
  var SHORT = { rec709: 'Rec.709', p3: 'P3', ap1: 'AP1', ap0: 'AP0' };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmt(v) { return Number(v).toFixed(4); }

  function rgbCss(srgb) {
    return 'rgb(' + srgb.map(function (v) {
      return Math.round(C.clamp(v, 0, 1) * 255);
    }).join(', ') + ')';
  }

  CL.widgets.spaces = {
    mount: function (view, mod) {
      var c = CL.lessons.content.spaces;

      var demo = [
        '<div class="demo panel spaces-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive · Gamut vs. Color Space</div><h2>Four gamut triangles, one human observer</h2></div>',
        '    <div class="space-legend" id="space-legend"></div>',
        '  </div>',
        '  <div class="cie-layout">',
        '    <div class="diagram-wrap"><canvas id="gamut-canvas"></canvas></div>',
        '    <div class="readout-panel">',
        '      <div class="readout-title">RGB coordinates</div>',
        '      <div class="swatch swatch-tall" id="gamut-swatch"></div>',
        '      <div class="table-wrap"><table class="data-table gamut-table" id="gamut-table"></table></div>',
        '      <div class="preset-row" id="gamut-presets"></div>',
        '      <p class="readout-note">Negative RGB values mean that color lies outside that space’s triangle (gamut): you would need negative light to mix it. Values above <code>1.0</code> simply mean the color is brighter than that space’s white reference—not out of gamut.</p>',
        '    </div>',
        '  </div>',
        '  <div class="demo-note">A <b>gamut</b> is only the RGB color triangle shown above (e.g. <b>AP1</b>); a full <b>color space</b> pairs that gamut with a transfer curve—which is why linear <b>ACEScg</b> and log <b>ACEScct</b> share the exact same <b>AP1</b> gamut yet are different color spaces. Notice ACES AP1 and AP0 use mathematical reference primaries rather than physical LEDs: AP0’s green (<code>y = 1.0</code>) and blue (<code>y = −0.077</code>) sit outside the horseshoe so AP0 can store every real color without negative numbers.</div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var canvas = view.querySelector('#gamut-canvas');
      var swatchEl = view.querySelector('#gamut-swatch');
      var tableEl = view.querySelector('#gamut-table');
      var presetsEl = view.querySelector('#gamut-presets');
      var legendEl = view.querySelector('#space-legend');

      var active = { rec709: true, p3: true, ap1: true, ap0: true };
      var current = { x: 0.3127, y: 0.3290 };

      var diagram = new CL.Chromaticity(canvas, {
        triangles: ORDER.filter(function (id) { return active[id]; }),
        onPick: function (x, y) { update(x, y); }
      });

      function update(x, y) {
        current = { x: x, y: y };
        var xyz = C.xyToXYZ(x, y, 1);
        var srgbLinear = C.xyzToRgb(xyz, 'rec709');
        var mapped = C.gamutMapSRGB(srgbLinear);
        var srgb = mapped.rgb.map(function (v) { return C.srgb.encode(C.clamp(v, 0, 1)); });
        swatchEl.style.background = rgbCss(srgb);

        var rows = ORDER.map(function (id) {
          var rgb = C.xyzToRgb(xyz, id);
          var neg = rgb.some(function (v) { return v < -1e-6; });
          var cells = rgb.map(function (v) {
            return '<td class="num' + (v < -1e-6 ? ' neg' : '') + '">' + fmt(v) + '</td>';
          }).join('');
          return '<tr><td><i class="row-swatch" style="background:' + COLORS[id] + '"></i>' + SHORT[id] + '</td>' +
            cells + '<td>' + (neg ? '<span class="badge warn">out</span>' : '<span class="badge ok">in</span>') + '</td></tr>';
        }).join('');

        tableEl.innerHTML =
          '<thead><tr><th>Space</th><th class="num">R</th><th class="num">G</th><th class="num">B</th><th></th></tr></thead>' +
          '<tbody>' + rows + '</tbody>';

        diagram.pointOut = mapped.clipped;
        diagram.setPoint(x, y, mapped.clipped);
      }

      ORDER.forEach(function (id) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'space-chip on';
        b.dataset.id = id;
        b.setAttribute('aria-pressed', 'true');
        b.innerHTML = '<i style="background:' + COLORS[id] + '"></i>' + SHORT[id];
        b.addEventListener('click', function () {
          active[id] = !active[id];
          b.classList.toggle('on', active[id]);
          b.setAttribute('aria-pressed', active[id] ? 'true' : 'false');
          diagram.setTriangles(ORDER.filter(function (k) { return active[k]; }));
        });
        legendEl.appendChild(b);
      });

      var presets = [
        { label: 'D65 white', x: 0.3127, y: 0.3290 },
        { label: 'D60 white', x: 0.3217, y: 0.3377 },
        { label: 'AP1 red', x: 0.713, y: 0.293 },
        { label: '520 nm', x: 0.0743, y: 0.8338 },
        { label: 'skin', x: 0.40, y: 0.35 }
      ];
      presets.forEach(function (p) {
        var b = document.createElement('button');
        b.className = 'btn btn-small';
        b.textContent = p.label;
        b.addEventListener('click', function () {
          diagram.setPoint(p.x, p.y, C.gamutMapSRGB(C.xyzToRgb(C.xyToXYZ(p.x, p.y, 1), 'rec709')).clipped);
          update(p.x, p.y);
        });
        presetsEl.appendChild(b);
      });

      diagram.setPoint(0.3127, 0.3290, false);
      update(0.3127, 0.3290);

      return function cleanup() { diagram.destroy(); };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
