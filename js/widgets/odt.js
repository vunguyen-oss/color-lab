/* Color Lab — Module 8: Display Output (ODT) */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var W = 480, H = 270;

  var PROBES = [
    { id: 'gray18', label: '18% Gray', rgb: [0.18, 0.18, 0.18], desc: 'Diffuse middle gray card' },
    { id: 'window', label: 'Hot Window [16, 12, 8]', rgb: [16.0, 12.0, 8.0], desc: 'Bright interior daylight highlight (+6.5 stops)' },
    { id: 'blue_led', label: 'Saturated Blue LED', rgb: [0.02, 0.08, 1.3], desc: 'Deep AP1 blue practical emitter' }
  ];

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtRgb(rgb) {
    return '[' + rgb.map(function (v) {
      return Math.abs(v) >= 10 ? v.toFixed(2) : v.toFixed(3);
    }).join(', ') + ']';
  }

  function clampCss(rgb) {
    return 'rgb(' + rgb.map(function (v) {
      return Math.round(C.clamp(v, 0, 1) * 255);
    }).join(', ') + ')';
  }

  function buildOdtScene(w, h) {
    var data = CL.scenes.ocio(w, h);
    // Add a vivid AP1 Blue LED practical orb [0.02, 0.08, 1.3] so all 3 probes exist on screen
    var bx = 0.64 * w, by = 0.63 * h, br = 0.075 * h;
    var blueLed = [0.02, 0.08, 1.3];
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var d = Math.hypot((x - bx) / br, (y - by) / br);
        if (d < 1) {
          var t = C.clamp((d - 0.72) / 0.28, 0, 1);
          var ee = t * t * (3 - 2 * t);
          var p = (y * w + x) * 3;
          data[p]     = blueLed[0] * (1 - ee) + data[p] * ee;
          data[p + 1] = blueLed[1] * (1 - ee) + data[p + 1] * ee;
          data[p + 2] = blueLed[2] * (1 - ee) + data[p + 2] * ee;
        }
      }
    }
    return data;
  }

  CL.widgets.odt = {
    mount: function (view, mod) {
      var c = CL.lessons.content.odt;
      var targets = C.odt.list;
      var scene = buildOdtScene(W, H);

      var demo = [
        '<div class="demo panel odt-demo" id="odt-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive · Layer 6B (One RRT → Many Screens)</div><h2>Same RRT look, adapted to six display targets</h2></div>',
        '    <div class="demo-controls"><button class="btn" id="odt-reset">Reset</button></div>',
        '  </div>',
        '  <div class="odt-controls">',
        '    <div class="odt-step-group">',
        '      <span class="label">Step 1 · Hold RRT</span>',
        '      <div class="segmented" id="odt-rrt" role="tablist" aria-label="RRT transform">',
        '        <button class="seg active" data-rrt="aces" role="tab" aria-selected="true">ACES Filmic (RRT)</button>',
        '        <button class="seg" data-rrt="bypass" role="tab" aria-selected="false">Bypass (Linear Clip)</button>',
        '      </div>',
        '    </div>',
        '    <label class="slider-label">Exposure<input type="range" id="odt-exp" min="-4" max="4" step="0.1" value="0"><span id="odt-exp-val">0.0 stops</span></label>',
        '  </div>',
        '  <div class="odt-target-wrap">',
        '    <span class="label">Step 2 · Swap Target ODT Hardware</span>',
        '    <div class="odt-targets" id="odt-target" role="tablist"></div>',
        '  </div>',
        '  <div class="odt-honest" id="odt-honest"></div>',
        '  <div class="canvas-wrap"><canvas id="odt-canvas"></canvas></div>',
        '  <div class="odt-probe-head">',
        '    <span class="label">3-Stage Live Pixel Readout</span>',
        '    <div class="chips" id="odt-probes"></div>',
        '  </div>',
        '  <div class="odt-stages" id="odt-stages"></div>',
        '  <div class="demo-note">The RRT (<b>Step 1</b>) runs once in device-independent ACES AP1 to compress scene highlights into an idealized 0–1 image. The ODT (<b>Step 2</b>) then adapts that exact rendered image to physical hardware—converting gamut primaries, white point (<b>D60 → D65</b> vs. unadapted <b>D60 Sim.</b>), display gamma curve, and peak nits. Notice how <b>PQ 1,000 nit</b> uses the analytic SDR filmic curve scaled cleanly to display nits (0–1,000) before Rec.2020 + ST 2084 PQ encoding.</div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var canvas = view.querySelector('#odt-canvas');
      var ctx = canvas.getContext('2d');
      canvas.width = W; canvas.height = H;
      var img = ctx.createImageData(W, H);

      var rrtBtns = Array.prototype.slice.call(view.querySelectorAll('#odt-rrt .seg'));
      var expEl = view.querySelector('#odt-exp');
      var expVal = view.querySelector('#odt-exp-val');
      var targetEl = view.querySelector('#odt-target');
      var honestEl = view.querySelector('#odt-honest');
      var probesEl = view.querySelector('#odt-probes');
      var stagesEl = view.querySelector('#odt-stages');

      var rrtMode = 'aces';
      var odtId = 'srgb';
      var probeId = 'window';
      var exposure = 0;
      var raf = null;

      targetEl.innerHTML = targets.map(function (t) {
        return '<button type="button" class="odt-target-btn' + (t.id === odtId ? ' on' : '') + '" data-odt="' + t.id + '">' +
          '<b>' + esc(t.label) + '</b>' +
          '<span>' + esc(t.gamut + ' · ' + t.curve) + '</span>' +
        '</button>';
      }).join('');
      var targetBtns = Array.prototype.slice.call(targetEl.querySelectorAll('button[data-odt]'));

      probesEl.innerHTML = PROBES.map(function (p) {
        return '<button type="button" class="chip' + (p.id === probeId ? ' on' : '') + '" data-probe="' + p.id + '">' +
          esc(p.label) + '</button>';
      }).join('');
      var probeBtns = Array.prototype.slice.call(probesEl.querySelectorAll('button[data-probe]'));

      function currentProbe() {
        for (var i = 0; i < PROBES.length; i++) if (PROBES[i].id === probeId) return PROBES[i];
        return PROBES[0];
      }

      function renderCanvas() {
        var data = img.data;
        var gain = Math.pow(2, exposure);
        for (var p = 0; p < W * H; p++) {
          var ap1 = [scene[p * 3] * gain, scene[p * 3 + 1] * gain, scene[p * 3 + 2] * gain];
          var rrt = C.rrt(ap1, rrtMode);
          var out = C.odt.apply(rrt, odtId).rgb;
          data[p * 4]     = Math.round(C.clamp(out[0], 0, 1) * 255);
          data[p * 4 + 1] = Math.round(C.clamp(out[1], 0, 1) * 255);
          data[p * 4 + 2] = Math.round(C.clamp(out[2], 0, 1) * 255);
          data[p * 4 + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
      }

      function renderHonestBadge() {
        var spec = C.odt.byId(odtId);
        var nukeLabel = rrtMode === 'bypass' ? spec.nukeV2Bypass : spec.nukeV2;
        var badge = odtId === 'srgb'
          ? '<span class="badge ok">Calibrated on sRGB display</span>'
          : odtId === 'srgb_d60'
            ? '<span class="badge ok">D60 white simulation on D65 screen</span>'
            : '<span class="badge warn">Raw ODT code values viewed on your sRGB screen</span>';
        honestEl.className = 'odt-honest ' + (spec.rawOnSdr ? 'warn' : 'ok');
        honestEl.innerHTML = badge +
          '<p>' + esc(spec.note) +
          (rrtMode === 'bypass' ? ' <b>(RRT bypassed — >1.0 scene highlights clip hard!)</b>' : '') +
          '<br><span class="odt-nuke-v2">Nuke OCIO v2 Viewer: <code>' + esc(nukeLabel) + '</code></span></p>';
        if (CL.ui && CL.ui.colorizeTerms) CL.ui.colorizeTerms(honestEl);
      }

      function renderStages() {
        var probe = currentProbe();
        var res = C.odt.eval(probe.rgb, { rrtMode: rrtMode, odtId: odtId, exposure: exposure });
        var spec = res.odt.target;

        // Swatch 1 displays exposed linear via sRGB preview only for reference, while reading exact numeric values
        var refSw = C.srgb.encode(C.clamp(res.scene[0], 0, 1));
        var sceneSw = clampCss([
          C.srgb.encode(C.clamp(res.scene[0], 0, 1)),
          C.srgb.encode(C.clamp(res.scene[1], 0, 1)),
          C.srgb.encode(C.clamp(res.scene[2], 0, 1))
        ]);
        var rrtSw = clampCss(res.rrt);
        var odtSw = clampCss(res.odt.rgb);

        stagesEl.innerHTML = [
          '<div class="odt-stage-card">',
          '  <div class="odt-stage-head"><span>1 · Scene Linear</span><span class="badge">ACEScg (AP1)</span></div>',
          '  <div class="odt-stage-body">',
          '    <i class="odt-swatch" style="background:' + sceneSw + '" title="' + esc(refSw.toFixed(2)) + '"></i>',
          '    <div><code>' + esc(fmtRgb(res.scene)) + '</code><small>' + esc(probe.desc) + ' (1.0 ≠ max)</small></div>',
          '  </div>',
          '</div>',
          '<div class="odt-arrow">→</div>',
          '<div class="odt-stage-card">',
          '  <div class="odt-stage-head"><span>2 · After RRT</span><span class="badge">' + (rrtMode === 'bypass' ? 'Clipped' : 'Still linear') + '</span></div>',
          '  <div class="odt-stage-body">',
          '    <i class="odt-swatch" style="background:' + rrtSw + '"></i>',
          '    <div><code>' + esc(fmtRgb(res.rrt)) + '</code><small>' + (rrtMode === 'bypass' ? 'Hard clipped 0–1 (no shoulder)' : 'Range compressed 0–1, linear AP1') + '</small></div>',
          '  </div>',
          '</div>',
          '<div class="odt-arrow">→</div>',
          '<div class="odt-stage-card' + (spec.id === 'missing' ? ' is-warn' : '') + '">',
          '  <div class="odt-stage-head"><span>3 · After ODT</span><span class="badge ' + (spec.id === 'missing' ? 'warn' : 'ok') + '">' + esc(spec.short) + '</span></div>',
          '  <div class="odt-stage-body">',
          '    <i class="odt-swatch" style="background:' + odtSw + '"></i>',
          '    <div><code>' + esc(fmtRgb(res.odt.rgb)) + '</code><small>' + esc(spec.gamut + ' · ' + spec.curve) + '</small></div>',
          '  </div>',
          '</div>'
        ].join('\n');
      }

      function syncControls() {
        rrtBtns.forEach(function (b) {
          var on = b.dataset.rrt === rrtMode;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        targetBtns.forEach(function (b) {
          var on = b.dataset.odt === odtId;
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        probeBtns.forEach(function (b) {
          b.classList.toggle('on', b.dataset.probe === probeId);
        });
        expEl.value = exposure;
        expVal.textContent = (exposure >= 0 ? '+' : '') + exposure.toFixed(1) + ' stops';
      }

      function renderAll(canvasToo) {
        syncControls();
        renderHonestBadge();
        renderStages();
        if (canvasToo !== false) renderCanvas();
      }

      rrtBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          rrtMode = b.dataset.rrt;
          renderAll(true);
        });
      });
      targetBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          odtId = b.dataset.odt;
          renderAll(true);
        });
      });
      probeBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          probeId = b.dataset.probe;
          renderAll(false);
        });
      });
      expEl.addEventListener('input', function () {
        exposure = parseFloat(expEl.value);
        expVal.textContent = (exposure >= 0 ? '+' : '') + exposure.toFixed(1) + ' stops';
        renderStages();
        if (!raf) {
          raf = requestAnimationFrame(function () {
            raf = null;
            renderCanvas();
          });
        }
      });

      view.querySelector('#odt-reset').addEventListener('click', function () {
        rrtMode = 'aces';
        odtId = 'srgb';
        probeId = 'window';
        exposure = 0;
        renderAll(true);
      });

      function onDeepLoad(e) {
        var d = e && e.detail;
        if (!d || d.modId !== 'odt') return;
        if (d.actionId === 'split-master') {
          rrtMode = 'aces'; odtId = 'pq_hdr'; probeId = 'window'; exposure = 0;
        } else if (d.actionId === 'd60-sim') {
          rrtMode = 'aces'; odtId = 'srgb_d60'; probeId = 'gray18'; exposure = 0;
        } else if (d.actionId === 'missing-odt') {
          rrtMode = 'bypass'; odtId = 'missing'; probeId = 'blue_led'; exposure = 0;
        } else {
          return;
        }
        renderAll(true);
        var topDemo = view.querySelector('#odt-demo');
        if (topDemo && topDemo.scrollIntoView) topDemo.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      view.addEventListener('colorlab:deep-load', onDeepLoad);

      renderAll(true);

      return function cleanup() {
        view.removeEventListener('colorlab:deep-load', onDeepLoad);
        if (raf) cancelAnimationFrame(raf);
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
