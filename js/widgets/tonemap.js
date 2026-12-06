/* Color Lab — Module 7: Tone Mapping */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var W = 480, H = 270;
  var OPS = C.tonemapList;

  function srgbBytes(linear) {
    var mapped = C.gamutMapSRGBImage(linear).rgb;
    return mapped.map(function (v) {
      return Math.round(C.srgb.encode(C.clamp(v, 0, 1)) * 255);
    });
  }

  function rgbCss(bytes) {
    return 'rgb(' + bytes.join(', ') + ')';
  }

  function hsvHue(bytes) {
    var r = bytes[0] / 255, g = bytes[1] / 255, b = bytes[2] / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var d = max - min;
    if (d === 0) return 0;
    var h;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    return (h + 360) % 360;
  }

  function angleDiff(a, b) {
    var d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  }

  CL.widgets.tonemap = {
    mount: function (view, mod) {
      var c = CL.lessons.content.tonemap;

      var options = OPS.map(function (op) {
        return '<option value="' + op.id + '">' + op.label + '</option>';
      }).join('');

      var demo = [
        '<div class="demo panel tonemap-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive · Layer 6A (RRT &amp; Tone Mapping)</div><h2>How five tone-mapping curves (including ACES RRT) compress highlights</h2></div>',
        '    <div class="demo-controls"><button class="btn" id="tm-reset">Reset</button></div>',
        '  </div>',
        '  <div class="tm-controls">',
        '    <label class="select-label">A<select id="tm-a">' + options + '</select></label>',
        '    <label class="select-label">B<select id="tm-b">' + options + '</select></label>',
        '    <label class="slider-label">Exposure<input type="range" id="tm-exp" min="-6" max="6" step="0.1" value="0"><span id="tm-exp-val">0.0 stops</span></label>',
        '    <label class="slider-label">Split<input type="range" id="tm-split" min="0.1" max="0.9" step="0.01" value="0.5"><span id="tm-split-val">50%</span></label>',
        '  </div>',
        '  <div class="ab-head" id="tm-ab-head"></div>',
        '  <div class="canvas-wrap ab-wrap"><canvas id="tm-canvas"></canvas></div>',
        '  <div class="tm-bottom">',
        '    <div class="tm-curve-wrap">',
        '      <div class="panel-subtitle">Tone-mapping curves vs. scene brightness histogram</div>',
        '      <div class="canvas-wrap"><canvas id="tm-curve"></canvas></div>',
        '      <div class="tm-legend" id="tm-legend"></div>',
        '      <div id="tm-glossary"></div>',
        '    </div>',
        '    <div class="tm-hue">',
        '      <div class="panel-subtitle">Bright primary hue shift (HSV Δh)</div>',
        '      <div class="hue-grid" id="tm-hue"></div>',
        '      <p class="readout-note">Hue angle after each operator runs at the current exposure. A large Δh shows <b>hue skew</b>—for example, bright red bending toward yellow/orange when channels clip independently.</p>',
        '    </div>',
        '  </div>',
        '  <div class="demo-note">All five operators start from the same <b>scene-referred AP1</b> (ACEScg) image. Technically, only <b>ACES 1.x</b> calls its tone mapper an <b>RRT</b>; in OCIO/Nuke, a <b>View Transform</b> bundles one of these tone mappers + an <b>ODT</b> (Module 08). So many curves exist because squeezing 20 stops into a 100-nit screen forces trade-offs: <b>Reinhard</b> locks hues cleanly yet looks milky; <b>Hable</b> &amp; <b>ACES 1.x</b> add filmic snap yet skew bright primaries; <b>AgX</b> balances contrast by desaturating lights toward white; <b>Clip</b> simply cuts off above 1.0.</div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var canvas = view.querySelector('#tm-canvas');
      var ctx = canvas.getContext('2d');
      canvas.width = W; canvas.height = H;
      var img = ctx.createImageData(W, H);

      var aSel = view.querySelector('#tm-a');
      var bSel = view.querySelector('#tm-b');
      var expEl = view.querySelector('#tm-exp');
      var splitEl = view.querySelector('#tm-split');
      var expVal = view.querySelector('#tm-exp-val');
      var splitVal = view.querySelector('#tm-split-val');
      var abHead = view.querySelector('#tm-ab-head');
      var legendEl = view.querySelector('#tm-legend');
      var hueEl = view.querySelector('#tm-hue');
      var curveCanvas = view.querySelector('#tm-curve');
      var curvePlot = new CL.Plot(curveCanvas, { aspect: 0.42, margin: { l: 54, r: 18, t: 22, b: 42 } });

      var scene = CL.scenes.hdr(W, H);
      var opA = 'aces';
      var opB = 'agx';
      var exposure = 0;
      var split = 0.5;
      var dirty = false;
      var raf = null;
      var resizeRaf = null;

      aSel.value = opA;
      bSel.value = opB;

      // Histogram of scene luminance (log2), computed once.
      var BINS = 64;
      var hist = new Float64Array(BINS);
      var histMax = 1;
      (function buildHist() {
        for (var p = 0; p < W * H; p++) {
          var L = 0.2126 * scene[p * 3] + 0.7152 * scene[p * 3 + 1] + 0.0722 * scene[p * 3 + 2];
          if (L <= 0) continue;
          var lg = Math.log2(L);
          var bin = Math.floor(((lg + 8) / 16) * BINS);
          if (bin >= 0 && bin < BINS) hist[bin]++;
        }
        for (var i = 0; i < BINS; i++) histMax = Math.max(histMax, hist[i]);
      })();

      function currentOp(id) {
        for (var i = 0; i < OPS.length; i++) if (OPS[i].id === id) return OPS[i];
        return OPS[0];
      }

      function updateHead() {
        var a = currentOp(opA), b = currentOp(opB);
        abHead.innerHTML =
          '<div class="ab-title"><i style="background:' + a.color + '"></i><b>A</b> ' + a.label + '</div>' +
          '<div class="ab-title right"><b>B</b> ' + b.label + '<i style="background:' + b.color + '"></i></div>';
      }

      function renderAB() {
        var e = Math.pow(2, exposure);
        var splitX = Math.round(split * W);
        var data = img.data;
        for (var p = 0; p < W * H; p++) {
          var x = p % W;
          var ap1 = [scene[p * 3] * e, scene[p * 3 + 1] * e, scene[p * 3 + 2] * e];
          var bytes = srgbBytes(C.toneMap(ap1, x < splitX ? opA : opB));
          data[p * 4] = bytes[0];
          data[p * 4 + 1] = bytes[1];
          data[p * 4 + 2] = bytes[2];
          data[p * 4 + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(splitX, 0, 1, H);
      }

      function drawCurves() {
        var p = curvePlot;
        p.clear();
        p.setScales({ xMin: -8, xMax: 8, yMin: 0, yMax: 1, xLog: false, yLog: false });
        p.grid({
          xTicks: [-8, -6, -4, -2, 0, 2, 4, 6, 8],
          yTicks: [0, 0.25, 0.5, 0.75, 1],
          xFormat: function (v) { return v > 0 ? '+' + v : String(v); },
          yFormat: function (v) { return v.toFixed(2); },
          xLabel: 'scene stops (0 = 1.0 diffuse white)',
          yLabel: 'display signal'
        });

        // Zones: Toe (deep shadows) and Shoulder (HDR highlight compression)
        p.band(-8, -4.2, { color: 'rgba(199,146,234,0.06)', label: 'TOE', labelColor: 'rgba(199,146,234,0.75)', align: 'left' });
        p.band(0, 8, { color: 'rgba(255,180,84,0.06)', label: 'SHOULDER (>1.0)', labelColor: 'rgba(255,180,84,0.85)', align: 'right', bottom: true });

        // Histogram, shifted by exposure.
        var ctx2 = p.ctx;
        var m = p.opts.margin;
        ctx2.save();
        ctx2.beginPath();
        ctx2.rect(m.l, m.t, p.plotW, p.plotH);
        ctx2.clip();
        ctx2.fillStyle = 'rgba(255,255,255,0.075)';
        for (var i = 0; i < BINS; i++) {
          var x0 = -8 + (i / BINS) * 16 + exposure;
          var x1 = -8 + ((i + 1) / BINS) * 16 + exposure;
          if (x1 < -8 || x0 > 8) continue;
          var hgt = (hist[i] / histMax) * 0.24;
          var px = p.xToPx(Math.max(-8, x0));
          var pw = Math.max(1, p.xToPx(Math.min(8, x1)) - px);
          var py = p.yToPx(hgt);
          ctx2.fillRect(px, py, pw, m.t + p.plotH - py);
        }
        ctx2.restore();

        // Screen ceiling & scene landmarks
        p.hline(1, { color: 'rgba(255,107,107,0.45)', dash: [3, 4] });
        if (p.plotW >= 360) {
          p.label('1.0 max clip', m.l + p.plotW - 6, p.yToPx(1) + 9, { align: 'right', color: 'rgba(255,107,107,0.82)' });
        }
        p.vline(Math.log2(0.18), { color: 'rgba(230,237,243,0.30)', dash: [3, 3], label: '18%' });
        p.vline(0, { color: 'rgba(87,217,163,0.32)', dash: [3, 3], label: '1.0', labelColor: 'rgba(87,217,163,0.85)' });

        // Curves
        OPS.forEach(function (op) {
          var pts = [];
          for (var j = 0; j <= 320; j++) {
            var lg = -8 + (16 * j) / 320;
            var v = Math.pow(2, lg);
            var out = C.toneMap([v, v, v], op.id);
            pts.push([lg, out[1]]);
          }
          var active = op.id === opA || op.id === opB;
          p.line(pts, {
            color: op.color,
            width: active ? 2.4 : 1.1,
            alpha: active ? 1 : 0.4
          });
        });

        // Annotated landmarks directly on Curve A
        var aSpec = currentOp(opA);
        var x18 = Math.log2(0.18);
        var y18 = C.toneMap([0.18, 0.18, 0.18], opA)[1];
        var y1 = C.toneMap([1, 1, 1], opA)[1];
        var v4 = Math.pow(2, 4);
        var y4 = C.toneMap([v4, v4, v4], opA)[1];
        p.pointCallout(x18, y18, 'A 18%→' + y18.toFixed(2), { color: aSpec.color, dx: -16, dy: -16 });
        p.pointCallout(0, y1, '1.0→' + y1.toFixed(2), { color: '#57d9a3', dx: 8, dy: 14 });
        p.pointCallout(4, y4, opA === 'clip' ? 'CLIP = 1.0' : '+4st→' + y4.toFixed(2),
          { color: opA === 'clip' ? '#ff6b6b' : '#ffb454', dx: -68, dy: 20 });
        p.border();
      }

      function renderLegend() {
        legendEl.innerHTML = OPS.map(function (op) {
          var active = op.id === opA ? ' A' : op.id === opB ? ' B' : '';
          return '<span class="tm-legend-item' + (active ? ' on' : '') + '"><i style="background:' + op.color + '"></i>' +
            op.label + (active ? '<b>' + active + '</b>' : '') + '</span>';
        }).join('');
      }

      view.querySelector('#tm-glossary').innerHTML = CL.ui.glossary([
        { term: 'Toe (−8 to −4 st)', color: '#c792ea', desc: 'Lower bend near zero black; shapes shadow depth instead of letting darks go flat.' },
        { term: '18% Gray (−2.5 st)', color: '#e9f1f8', dash: true, desc: 'Anchored midtone card (0.18 scene → ~0.11 display-linear / ~0.36 sRGB) keeping exposure natural.' },
        { term: '1.0 White (0 stops)', color: '#57d9a3', dash: true, desc: 'Diffuse white paper (1.0) maps to ~0.62 display-linear (~0.81 after sRGB encode), leaving upper headroom.' },
        { term: 'Shoulder (0 to +8 st)', color: '#ffb454', desc: 'Top flattening bend that squeezes blinding +1..+8 stops smoothly toward 1.0 instead of clipping.' },
        { term: 'Clip Ceiling (y = 1.0)', color: '#ff6b6b', dash: true, desc: 'Monitor max brightness; Clip slams straight across this roof while filmic curves roll under it.' },
        { term: 'Scene Histogram', color: '#8fa2b3', desc: 'Faint gray bars showing how many image pixels live at each stop (slides as you drag Exposure).' }
      ], 'Reading this tone-mapping graph (every term explained)');

      function renderHue() {
        var e = Math.pow(2, exposure);
        var primaries = [
          { name: 'Red', ap1: [1, 0, 0] },
          { name: 'Green', ap1: [0, 1, 0] },
          { name: 'Blue', ap1: [0, 0, 1] }
        ];
        hueEl.innerHTML = primaries.map(function (p) {
          var a = srgbBytes(C.toneMap([p.ap1[0] * e, p.ap1[1] * e, p.ap1[2] * e], opA));
          var b = srgbBytes(C.toneMap([p.ap1[0] * e, p.ap1[1] * e, p.ap1[2] * e], opB));
          var dh = angleDiff(hsvHue(a), hsvHue(b));
          return '<div class="hue-group">' +
            '<div class="hue-name">' + p.name + '</div>' +
            '<div class="hue-swatches">' +
            '<div class="hue-swatch" style="background:' + rgbCss(a) + '"><span>A</span></div>' +
            '<div class="hue-swatch" style="background:' + rgbCss(b) + '"><span>B</span></div>' +
            '</div><div class="hue-delta">Δh ' + dh.toFixed(0) + '°</div></div>';
        }).join('');
      }

      function renderAll() {
        updateHead();
        renderAB();
        drawCurves();
        renderLegend();
        renderHue();
      }

      function scheduleRender() {
        if (dirty) return;
        dirty = true;
        raf = requestAnimationFrame(function () {
          dirty = false;
          renderAll();
        });
      }

      aSel.addEventListener('change', function () { opA = aSel.value; renderAll(); });
      bSel.addEventListener('change', function () { opB = bSel.value; renderAll(); });
      expEl.addEventListener('input', function () {
        exposure = parseFloat(expEl.value);
        expVal.textContent = (exposure >= 0 ? '+' : '') + exposure.toFixed(1) + ' stops';
        scheduleRender();
      });
      splitEl.addEventListener('input', function () {
        split = parseFloat(splitEl.value);
        splitVal.textContent = Math.round(split * 100) + '%';
        scheduleRender();
      });

      view.querySelector('#tm-reset').addEventListener('click', function () {
        opA = 'aces'; opB = 'agx'; exposure = 0; split = 0.5;
        aSel.value = opA; bSel.value = opB;
        expEl.value = 0; splitEl.value = 0.5;
        expVal.textContent = '0.0 stops';
        splitVal.textContent = '50%';
        renderAll();
      });

      function onDeepLoad(e) {
        var d = e && e.detail;
        if (!d || d.modId !== 'tonemap') return;
        if (d.actionId === 'toe-shoulder') {
          opA = 'aces'; opB = 'clip'; exposure = 2.0; split = 0.5;
        } else if (d.actionId === 'hue-skew') {
          opA = 'aces'; opB = 'agx'; exposure = 2.5; split = 0.5;
        } else if (d.actionId === 'tradeoff') {
          opA = 'reinhard'; opB = 'hable'; exposure = 1.5; split = 0.5;
        } else {
          return;
        }
        aSel.value = opA; bSel.value = opB;
        expEl.value = exposure; splitEl.value = split;
        expVal.textContent = (exposure >= 0 ? '+' : '') + exposure.toFixed(1) + ' stops';
        splitVal.textContent = Math.round(split * 100) + '%';
        renderAll();
        var topCard = view.querySelector('.tonemap-demo');
        if (topCard && topCard.scrollIntoView) topCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

      view.addEventListener('colorlab:deep-load', onDeepLoad);

      function onResize() {
        if (resizeRaf) return;
        resizeRaf = requestAnimationFrame(function () {
          resizeRaf = null;
          curvePlot.resize();
          drawCurves();
        });
      }
      window.addEventListener('resize', onResize);

      expVal.textContent = '0.0 stops';
      splitVal.textContent = '50%';
      renderAll();

      return function cleanup() {
        view.removeEventListener('colorlab:deep-load', onDeepLoad);
        window.removeEventListener('resize', onResize);
        if (raf) cancelAnimationFrame(raf);
        if (resizeRaf) cancelAnimationFrame(resizeRaf);
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
