/* Color Lab — Module 8: Grading & Look */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var W = 480, H = 270;

  function srgbBytes(linear) {
    var mapped = C.gamutMapSRGBImage(linear).rgb;
    return mapped.map(function (v) {
      return Math.round(C.srgb.encode(C.clamp(v, 0, 1)) * 255);
    });
  }

  CL.widgets.grade = {
    mount: function (view, mod) {
      var c = CL.lessons.content.grade;

      var demo = [
        '<div class="demo panel grade-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive</div><h2>Same color grade, placed before vs. after the view transform</h2></div>',
        '    <div class="demo-controls"><button class="btn" id="grade-reset">Reset grade</button></div>',
        '  </div>',
        '  <div class="grade-controls">',
        '    <label class="slider-label">Slope<input type="range" id="grade-slope" min="0.5" max="1.5" step="0.01" value="1.12"><span id="grade-slope-val">1.12</span></label>',
        '    <label class="slider-label">Offset<input type="range" id="grade-offset" min="-0.1" max="0.1" step="0.005" value="0.015"><span id="grade-offset-val">0.015</span></label>',
        '    <label class="slider-label">Power<input type="range" id="grade-power" min="0.5" max="2" step="0.01" value="1.08"><span id="grade-power-val">1.08</span></label>',
        '    <label class="slider-label">Saturation<input type="range" id="grade-sat" min="0" max="2" step="0.01" value="1.05"><span id="grade-sat-val">1.05</span></label>',
        '  </div>',
        '  <div class="grade-grid">',
        '    <div class="grade-panel">',
        '      <div class="grade-head"><span class="badge ok">ACEScct · before RRT (tone mapper)</span><span class="grade-sub">standard LMT (Look Modification Transform)</span></div>',
        '      <div class="canvas-wrap"><canvas id="grade-a"></canvas></div>',
        '      <div class="grade-stats" id="grade-a-stats"></div>',
        '    </div>',
        '    <div class="grade-panel">',
        '      <div class="grade-head"><span class="badge warn">Display-linear · after RRT</span><span class="grade-sub">broken comparison only</span></div>',
        '      <div class="canvas-wrap"><canvas id="grade-b"></canvas></div>',
        '      <div class="grade-stats" id="grade-b-stats"></div>',
        '    </div>',
        '  </div>',
        '  <div class="grade-bottom">',
        '    <div class="grade-curve-wrap">',
        '      <div class="panel-subtitle">CDL (Color Decision List) controls · Slope, Offset, Power</div>',
        '      <div class="canvas-wrap"><canvas id="grade-curve"></canvas></div>',
        '      <div id="grade-glossary"></div>',
        '    </div>',
        '    <div class="grade-note">',
        '      <p><b>Slope</b> scales brightness linearly (like exposure), <b>Offset</b> shifts values up or down, and <b>Power</b> bends midtones (like gamma). In logarithmic <b>ACEScct</b> (color-grading space), Offset lifts shadows smoothly and Power reshapes contrast without breaking highlights. In <b>display-linear</b> after the <b>RRT</b> (Reference Rendering Transform), those same numbers push an already tone-mapped image—turning Offset into milky haze and Power into harsh highlight clipping.</p>',
        '    </div>',
        '  </div>',
        '  <div class="demo-note">Both panels start from the exact same scene: wide-gamut linear (<b>ACEScg</b>) → grading log (<b>ACEScct</b>) → <b>CDL</b> (Slope/Offset/Power) → back to ACEScg → <b>RRT + ODT</b> (view transform) → <b>sRGB</b> screen. The right panel grades <em>after</em> the view transform, demonstrating why creative looks belong in scene-referred space before tone mapping.</div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var aCanvas = view.querySelector('#grade-a');
      var bCanvas = view.querySelector('#grade-b');
      var aCtx = aCanvas.getContext('2d');
      var bCtx = bCanvas.getContext('2d');
      aCanvas.width = W; aCanvas.height = H;
      bCanvas.width = W; bCanvas.height = H;
      var aImg = aCtx.createImageData(W, H);
      var bImg = bCtx.createImageData(W, H);

      var slopeEl = view.querySelector('#grade-slope');
      var offsetEl = view.querySelector('#grade-offset');
      var powerEl = view.querySelector('#grade-power');
      var satEl = view.querySelector('#grade-sat');
      var slopeVal = view.querySelector('#grade-slope-val');
      var offsetVal = view.querySelector('#grade-offset-val');
      var powerVal = view.querySelector('#grade-power-val');
      var satVal = view.querySelector('#grade-sat-val');
      var aStats = view.querySelector('#grade-a-stats');
      var bStats = view.querySelector('#grade-b-stats');
      var curveCanvas = view.querySelector('#grade-curve');
      var curvePlot = new CL.Plot(curveCanvas, { aspect: 0.42, margin: { l: 54, r: 18, t: 22, b: 42 } });

      var scene = CL.scenes.ocio(W, H);
      var slope = 1.12;
      var offset = 0.015;
      var power = 1.08;
      var sat = 1.05;
      var dirty = false;
      var raf = null;
      var resizeRaf = null;

      function gradeValues() {
        return { slope: slope, offset: offset, power: power, sat: sat };
      }

      function renderA() {
        var data = aImg.data;
        var clipped = 0;
        for (var p = 0; p < W * H; p++) {
          var ap1 = [scene[p * 3], scene[p * 3 + 1], scene[p * 3 + 2]];
          var cct = [
            C.tf.acescct.encode(ap1[0]),
            C.tf.acescct.encode(ap1[1]),
            C.tf.acescct.encode(ap1[2])
          ];
          var g = C.cdl(cct, slope, offset, power, sat);
          var ap1g = [
            C.tf.acescct.decode(g[0]),
            C.tf.acescct.decode(g[1]),
            C.tf.acescct.decode(g[2])
          ];
          var display = C.toneMap(ap1g, 'aces');
          if (display.some(function (v) { return v > 1.0001 || v < -0.0001; })) clipped++;
          var bytes = srgbBytes(display);
          data[p * 4] = bytes[0];
          data[p * 4 + 1] = bytes[1];
          data[p * 4 + 2] = bytes[2];
          data[p * 4 + 3] = 255;
        }
        aCtx.putImageData(aImg, 0, 0);
        aStats.innerHTML = '<span>clipped highlights</span><b>' + ((clipped / (W * H)) * 100).toFixed(2) + '%</b>';
      }

      function renderB() {
        var data = bImg.data;
        var clipped = 0;
        for (var p = 0; p < W * H; p++) {
          var ap1 = [scene[p * 3], scene[p * 3 + 1], scene[p * 3 + 2]];
          var display = C.toneMap(ap1, 'aces');
          var g = C.cdl(display, slope, offset, power, sat);
          if (g.some(function (v) { return v > 1.0001 || v < -0.0001; })) clipped++;
          var bytes = srgbBytes(g);
          data[p * 4] = bytes[0];
          data[p * 4 + 1] = bytes[1];
          data[p * 4 + 2] = bytes[2];
          data[p * 4 + 3] = 255;
        }
        bCtx.putImageData(bImg, 0, 0);
        bStats.innerHTML = '<span>clipped highlights</span><b>' + ((clipped / (W * H)) * 100).toFixed(2) + '%</b>';
      }

      function drawCurve() {
        var p = curvePlot;
        p.clear();
        p.setScales({ xMin: -8, xMax: 5, yMin: 0, yMax: 1, xLog: false, yLog: false });
        p.grid({
          xTicks: [-8, -6, -4, -2, 0, 2, 4],
          yTicks: [0, 0.25, 0.5, 0.75, 1],
          xFormat: function (v) { return v > 0 ? '+' + v : String(v); },
          yFormat: function (v) { return v.toFixed(2); },
          xLabel: 'scene stops (0 = 1.0 ref white)',
          yLabel: 'display signal'
        });
        p.band(-8, -4.2, { color: 'rgba(199,146,234,0.05)', label: 'TOE', labelColor: 'rgba(199,146,234,0.75)', align: 'left' });
        p.band(0, 5, { color: 'rgba(255,180,84,0.06)', label: 'SHOULDER HEADROOM', labelColor: 'rgba(255,180,84,0.85)', align: 'right', bottom: true });
        p.hline(1, { color: 'rgba(255,107,107,0.45)', dash: [3, 4] });
        if (p.plotW >= 360) {
          p.label('1.0 clip wall', p.opts.margin.l + p.plotW - 6, p.yToPx(1) + 9, { align: 'right', color: 'rgba(255,107,107,0.82)' });
        }
        p.vline(Math.log2(0.18), { color: 'rgba(230,237,243,0.30)', dash: [3, 3], label: '18%' });
        p.vline(0, { color: 'rgba(87,217,163,0.28)', dash: [3, 3], label: '1.0', labelColor: 'rgba(87,217,163,0.85)' });

        var aPts = [];
        var bPts = [];
        for (var i = 0; i <= 320; i++) {
          var lg = -8 + (13 * i) / 320;
          var s = Math.pow(2, lg);
          var cct = C.tf.acescct.encode(s);
          var g = C.cdl([cct, cct, cct], slope, offset, power, sat);
          var ap1g = [C.tf.acescct.decode(g[0]), C.tf.acescct.decode(g[1]), C.tf.acescct.decode(g[2])];
          var dispA = C.toneMap(ap1g, 'aces');
          var dispBase = C.toneMap([s, s, s], 'aces');
          var dispB = C.cdl(dispBase, slope, offset, power, sat);
          aPts.push([lg, dispA[1]]);
          bPts.push([lg, dispB[1]]);
        }
        p.line(aPts, { color: '#4cc2ff', width: 2.3 });
        p.line(bPts, { color: '#ffb454', width: 2.3 });

        var shS = Math.pow(2, 2.5);
        var shCct = C.tf.acescct.encode(shS);
        var shG = C.cdl([shCct, shCct, shCct], slope, offset, power, sat);
        var shA = C.toneMap([C.tf.acescct.decode(shG[0]), C.tf.acescct.decode(shG[1]), C.tf.acescct.decode(shG[2])], 'aces')[1];
        var shB = C.cdl(C.toneMap([shS, shS, shS], 'aces'), slope, offset, power, sat)[1];
        p.pointCallout(2.5, Math.min(1, shA), 'ACEScct: ' + shA.toFixed(2), { color: '#4cc2ff', dx: -8, dy: 24 });
        if (shB >= 0.995) {
          p.pointCallout(2.5, 1.0, 'Post-RRT CLIPS!', { color: '#ff6b6b', dx: -112, dy: 12 });
        } else {
          p.pointCallout(2.5, Math.max(0, shB), 'Post-RRT: ' + shB.toFixed(2), { color: '#ffb454', dx: -105, dy: 20 });
        }
        p.border();
      }

      view.querySelector('#grade-glossary').innerHTML = CL.ui.glossary([
        { term: 'ACEScct → CDL → View', color: '#4cc2ff', desc: 'Blue curve: grading upstream in Log before RRT keeps +1..+5 stop highlights smoothly rolled inside the shoulder.' },
        { term: 'View → CDL (after RRT)', color: '#ffb454', desc: 'Amber curve: grading already-rendered display values pushes Offset into flat shadow haze and clips highlights past 1.0.' },
        { term: '18% Gray & 1.0 White', color: '#57d9a3', dash: true, desc: 'Vertical markers at mid-gray (-2.5 st) and diffuse white (0 st) so you see shadows lift vs. highlights clip.' },
        { term: 'Clip Ceiling (y = 1.0)', color: '#ff6b6b', dash: true, desc: 'Display top wall; anything pushed above 1.0 flat-lines permanently.' }
      ], 'Curve legend & grading landmarks');

      function updateValues() {
        slopeVal.textContent = slope.toFixed(2);
        offsetVal.textContent = offset.toFixed(3);
        powerVal.textContent = power.toFixed(2);
        satVal.textContent = sat.toFixed(2);
      }

      function renderAll() {
        updateValues();
        renderA();
        renderB();
        drawCurve();
      }

      function scheduleRender() {
        if (dirty) return;
        dirty = true;
        raf = requestAnimationFrame(function () {
          dirty = false;
          renderAll();
        });
      }

      slopeEl.addEventListener('input', function () { slope = parseFloat(slopeEl.value); scheduleRender(); });
      offsetEl.addEventListener('input', function () { offset = parseFloat(offsetEl.value); scheduleRender(); });
      powerEl.addEventListener('input', function () { power = parseFloat(powerEl.value); scheduleRender(); });
      satEl.addEventListener('input', function () { sat = parseFloat(satEl.value); scheduleRender(); });

      view.querySelector('#grade-reset').addEventListener('click', function () {
        slope = 1.12; offset = 0.015; power = 1.08; sat = 1.05;
        slopeEl.value = slope; offsetEl.value = offset; powerEl.value = power; satEl.value = sat;
        renderAll();
      });

      function onResize() {
        if (resizeRaf) return;
        resizeRaf = requestAnimationFrame(function () {
          resizeRaf = null;
          curvePlot.resize();
          drawCurve();
        });
      }
      window.addEventListener('resize', onResize);

      renderAll();

      return function cleanup() {
        window.removeEventListener('resize', onResize);
        if (raf) cancelAnimationFrame(raf);
        if (resizeRaf) cancelAnimationFrame(resizeRaf);
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
