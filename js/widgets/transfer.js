/* Color Lab — Module 3: Transfer Functions */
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

  function sceneAt(stops) { return 0.18 * Math.pow(2, stops); }
  function stopsAt(scene) { return Math.log2(scene / 0.18); }

  function fmtNum(v) {
    if (!isFinite(v)) return '—';
    if (v === 0) return '0';
    var a = Math.abs(v);
    if (a < 0.001) return v.toExponential(2);
    if (a < 1) return v.toFixed(4);
    if (a < 10) return v.toFixed(3);
    return v.toFixed(2);
  }

  function fmtSigned(v) {
    if (Math.abs(v) < 0.005) return '0.00';
    return (v > 0 ? '+' : '−') + Math.abs(v).toFixed(2);
  }

  CL.widgets.transfer = {
    mount: function (view, mod) {
      var c = CL.lessons.content.transfer;
      var sceneTFs = C.tfList.filter(function (t) { return t.domain === 'scene'; });

      var demo = [
        '<div class="demo panel transfer-demo">',
        '  <div class="demo-head">',
        '    <div>',
        '      <div class="label">Interactive · Brightness Curves</div>',
        '      <h2>Seven ways to encode the same light</h2>',
        '    </div>',
        '    <div class="segmented" id="tf-tabs" role="tablist" aria-label="Curve group">',
        '      <button class="seg active" data-tab="scene" role="tab" aria-selected="true">Scene-linear</button>',
        '      <button class="seg" data-tab="hdr" role="tab" aria-selected="false">HDR · PQ / HLG</button>',
        '    </div>',
        '  </div>',

        '  <div class="tf-tab" id="tf-scene">',
        '    <div class="tf-toolbar">',
        '      <div class="chips" id="tf-chips"></div>',
        '      <label class="switch"><input type="checkbox" id="tf-logx" checked><span class="switch-track"></span><span>Log x-axis (stops: each +1 doubles light)</span></label>',
        '    </div>',
        '    <div class="canvas-wrap">',
        '      <canvas id="tf-plot"></canvas>',
        '      <div class="plot-tip" id="tf-tip" hidden></div>',
        '    </div>',
        '    <div class="probe-row">',
        '      <div class="probe-label">Probe</div>',
        '      <input type="range" id="tf-probe" min="-8" max="5" step="0.05" value="0" aria-label="Probe position in stops from 18% gray">',
        '      <div class="probe-readout"><strong id="tf-probe-stops">0.00 stops</strong><span id="tf-probe-value">scene 0.1800</span></div>',
        '    </div>',
        '    <div class="ramps" id="tf-ramps"></div>',
        '    <div class="table-wrap" id="tf-table"></div>',
        '  </div>',

        '  <div class="tf-tab" id="tf-hdr" hidden>',
        '    <div class="hdr-grid">',
        '      <div class="hdr-panel">',
        '        <div class="panel-title">PQ · absolute luminance</div>',
        '        <div class="canvas-wrap"><canvas id="tf-pq"></canvas></div>',
        '      </div>',
        '      <div class="hdr-panel">',
        '        <div class="panel-title">HLG · relative scene light</div>',
        '        <div class="canvas-wrap"><canvas id="tf-hlg"></canvas></div>',
        '      </div>',
        '    </div>',
        '    <div class="table-wrap" id="tf-hdr-table"></div>',
        '  </div>',

        '  <div class="demo-note">The grayscale strips above display each curve’s raw stored code values directly on your sRGB monitor (with no viewing LUT). That is why LogC3 looks pale and flat—log curves are built to store wide brightness safely in files, not to look finished on screen.</div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var sceneTab = view.querySelector('#tf-scene');
      var hdrTab = view.querySelector('#tf-hdr');
      var tabButtons = Array.prototype.slice.call(view.querySelectorAll('#tf-tabs .seg'));
      var chipsEl = view.querySelector('#tf-chips');
      var logxEl = view.querySelector('#tf-logx');
      var probeEl = view.querySelector('#tf-probe');
      var probeStopsEl = view.querySelector('#tf-probe-stops');
      var probeValueEl = view.querySelector('#tf-probe-value');
      var rampsEl = view.querySelector('#tf-ramps');
      var tableEl = view.querySelector('#tf-table');
      var hdrTableEl = view.querySelector('#tf-hdr-table');
      var sceneCanvas = view.querySelector('#tf-plot');
      var tipEl = view.querySelector('#tf-tip');
      var hdrVisible = false;

      var scenePlot = new CL.Plot(sceneCanvas, { aspect: 0.52, margin: { l: 58, r: 22, t: 18, b: 44 } });
      var pqPlot = new CL.Plot(view.querySelector('#tf-pq'), { aspect: 0.68, margin: { l: 54, r: 18, t: 18, b: 44 } });
      var hlgPlot = new CL.Plot(view.querySelector('#tf-hlg'), { aspect: 0.68, margin: { l: 54, r: 18, t: 18, b: 44 } });

      var selected = { srgb: true, rec709: true, logc3: true, acescct: true };
      var mode = 'stops';
      var probeStops = 0;
      var hover = null;
      var drawQueued = false;
      var hoverRaf = null;
      var resizeRaf = null;

      // ---- chips -----------------------------------------------------------
      sceneTFs.forEach(function (tf) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (selected[tf.id] ? ' on' : '');
        b.dataset.id = tf.id;
        b.setAttribute('aria-pressed', selected[tf.id] ? 'true' : 'false');
        b.innerHTML = '<i style="background:' + tf.color + '"></i>' + esc(tf.label);
        b.addEventListener('click', function () {
          selected[tf.id] = !selected[tf.id];
          b.classList.toggle('on', selected[tf.id]);
          b.setAttribute('aria-pressed', selected[tf.id] ? 'true' : 'false');
          buildRamps();
          updateTable();
          scheduleDraw();
        });
        chipsEl.appendChild(b);
      });

      // ---- scene plot ------------------------------------------------------
      function curveFor(tf) {
        var pts = [];
        if (mode === 'stops') {
          for (var i = 0; i <= 480; i++) {
            var s = -8 + 13 * (i / 480);
            pts.push([s, tf.encode(sceneAt(s))]);
          }
        } else {
          for (var j = 0; j <= 480; j++) {
            var x = j / 480;
            pts.push([x, tf.encode(x)]);
          }
        }
        return pts;
      }

      function xTickFormat(v) {
        if (mode === 'stops') {
          if (Math.abs(v) < 1e-9) return '0';
          return (v > 0 ? '+' : '') + v;
        }
        if (v === 0) return '0';
        if (Math.abs(v - 0.18) < 1e-9) return '0.18';
        if (Math.abs(v - 0.5) < 1e-9) return '0.5';
        return v.toFixed(1);
      }

      function drawScene() {
        if (hdrVisible) return;
        var p = scenePlot;
        p.clear();
        p.setScales(mode === 'stops'
          ? { xMin: -8, xMax: 5, yMin: 0, yMax: 1, xLog: false, yLog: false }
          : { xMin: 0, xMax: 1, yMin: 0, yMax: 1, xLog: false, yLog: false });

        p.grid({
          xTicks: mode === 'stops' ? [-8, -6, -4, -2, 0, 2, 4] : [0, 0.18, 0.5, 1],
          yTicks: [0, 0.25, 0.5, 0.75, 1],
          xFormat: xTickFormat,
          yFormat: function (v) { return v.toFixed(2); },
          xLabel: mode === 'stops' ? 'stops from 18% gray (scene 0.18)' : 'scene-linear input (0–1)',
          yLabel: 'encoded signal'
        });

        p.hline(1, { color: 'rgba(255,107,107,0.32)', dash: [3, 4] });
        p.label('clip', p.opts.margin.l + p.plotW - 8, p.yToPx(1) - 8,
          { align: 'right', color: 'rgba(255,107,107,0.72)' });

        var any = false;
        sceneTFs.forEach(function (tf) {
          if (!selected[tf.id]) return;
          any = true;
          p.line(curveFor(tf), { color: tf.color, width: 2 });
        });

        if (!any) {
          p.label('No curves selected — pick one above.', p.opts.margin.l + p.plotW / 2, p.opts.margin.t + p.plotH / 2,
            { align: 'center', color: 'rgba(143,162,179,0.8)' });
        }

        if (mode === 'stops') {
          p.vline(0, { color: 'rgba(230,237,243,0.30)', dash: [3, 3], label: '18%', labelColor: 'rgba(230,237,243,0.72)' });
          p.vline(stopsAt(1), { color: 'rgba(230,237,243,0.18)', dash: [3, 3], label: 'scene 1.0' });
          p.vline(probeStops, { color: '#4cc2ff', width: 1.15, dash: [2, 3] });
        } else {
          p.vline(0.18, { color: 'rgba(230,237,243,0.30)', dash: [3, 3], label: '18%' });
          p.vline(1, { color: 'rgba(230,237,243,0.18)', dash: [3, 3], label: '1.0' });
          var pv = sceneAt(probeStops);
          if (pv >= 0 && pv <= 1) p.vline(pv, { color: '#4cc2ff', width: 1.15, dash: [2, 3] });
        }

        if (hover) {
          p.vline(hover.x, { color: 'rgba(255,255,255,0.32)', width: 1 });
          sceneTFs.forEach(function (tf) {
            if (!selected[tf.id]) return;
            var scene = mode === 'stops' ? sceneAt(hover.x) : hover.x;
            p.dot(hover.x, tf.encode(scene), { color: tf.color, r: 3, ring: 'rgba(8,11,14,0.9)' });
          });
        }
        p.border();
      }

      function scheduleDraw() {
        if (drawQueued) return;
        drawQueued = true;
        requestAnimationFrame(function () {
          drawQueued = false;
          drawScene();
        });
      }

      // ---- probe / table ---------------------------------------------------
      function updateProbe() {
        probeStopsEl.textContent = fmtSigned(probeStops) + ' stops';
        probeValueEl.textContent = 'scene ' + fmtNum(sceneAt(probeStops));
      }

      function updateTable() {
        var scene = sceneAt(probeStops);
        var srgbY = C.tf.srgb.encode(scene);
        var rows = sceneTFs.map(function (tf) {
          var y = tf.encode(scene);
          var c8 = (y >= 0 && y <= 1) ? Math.round(y * 255) : '—';
          var c10 = (y >= 0 && y <= 1) ? Math.round(y * 1023) : '—';
          var d = y - srgbY;
          var delta = Math.abs(d) < 0.00005 ? '0.000' : (d > 0 ? '+' : '−') + Math.abs(d).toFixed(3);
          return '<tr class="' + (selected[tf.id] ? 'on' : '') + '">' +
            '<td><i class="row-swatch" style="background:' + tf.color + '"></i>' + esc(tf.label) + '</td>' +
            '<td class="num">' + y.toFixed(4) + '</td>' +
            '<td class="num">' + delta + '</td>' +
            '<td class="num">' + c8 + '</td>' +
            '<td class="num">' + c10 + '</td></tr>';
        }).join('');

        tableEl.innerHTML =
          '<div class="table-caption"><b>' + fmtNum(scene) + '</b> scene-linear · <b>' +
          fmtSigned(probeStops) + '</b> stops from 18% gray</div>' +
          '<table class="data-table"><thead><tr><th>Curve</th><th class="num">Encoded</th><th class="num">vs sRGB</th><th class="num">8-bit</th><th class="num">10-bit</th></tr></thead>' +
          '<tbody>' + rows + '</tbody></table>';
      }

      function drawRamp(tf) {
        var canvas = rampsEl.querySelector('canvas[data-id="' + tf.id + '"]');
        if (!canvas) return;
        var ctx = canvas.getContext('2d');
        var w = canvas.width;
        var h = canvas.height;
        var img = ctx.createImageData(w, h);
        for (var x = 0; x < w; x++) {
          var scene = x / (w - 1);
          var y = C.clamp(tf.encode(scene), 0, 1);
          var v = Math.round(y * 255);
          for (var yy = 0; yy < h; yy++) {
            var idx = (yy * w + x) * 4;
            img.data[idx] = v;
            img.data[idx + 1] = v;
            img.data[idx + 2] = v;
            img.data[idx + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
        var mx = Math.round(0.18 * (w - 1));
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fillRect(mx, 0, 1, h);
      }

      function buildRamps() {
        var active = sceneTFs.filter(function (tf) { return selected[tf.id]; });
        if (!active.length) {
          rampsEl.innerHTML = '<div class="empty">No curves selected — pick at least one above.</div>';
          return;
        }
        rampsEl.innerHTML = active.map(function (tf) {
          return '<div class="ramp-row">' +
            '<div class="ramp-label"><i style="background:' + tf.color + '"></i><span>' + esc(tf.label) + '</span></div>' +
            '<div class="ramp-track"><canvas class="ramp-canvas" data-id="' + tf.id + '" width="600" height="30"></canvas>' +
            '<div class="ramp-ticks"><span class="tick-0">0</span><span class="tick-18">18%</span><span class="tick-100">1.0</span></div></div>' +
            '</div>';
        }).join('');
        active.forEach(drawRamp);
      }

      // ---- hover tooltip ---------------------------------------------------
      function showTip(d) {
        var scene = mode === 'stops' ? sceneAt(d.x) : d.x;
        var rows = sceneTFs.filter(function (tf) { return selected[tf.id]; }).map(function (tf) {
          var y = tf.encode(scene);
          var code = Math.round(y * 255);
          return '<div class="tip-row"><i style="background:' + tf.color + '"></i>' +
            '<span>' + esc(tf.short) + '</span><b>' + y.toFixed(4) + '</b><em>' + code + '</em></div>';
        }).join('');
        if (!rows) rows = '<div class="tip-empty">No curves selected</div>';
        tipEl.innerHTML = '<div class="tip-head">' +
          (mode === 'stops' ? fmtSigned(d.x) + ' stops' : 'scene ' + fmtNum(d.x)) +
          ' <span>· scene ' + fmtNum(scene) + '</span></div>' + rows;
        tipEl.hidden = false;

        var wrap = tipEl.parentElement;
        var left = d.px + 16;
        var top = d.py + 16;
        var tw = tipEl.offsetWidth;
        var th = tipEl.offsetHeight;
        if (left + tw > wrap.clientWidth - 4) left = d.px - tw - 14;
        if (top + th > wrap.clientHeight - 4) top = d.py - th - 14;
        tipEl.style.left = Math.max(4, left) + 'px';
        tipEl.style.top = Math.max(4, top) + 'px';
      }

      sceneCanvas.addEventListener('mousemove', function (e) {
        var d = scenePlot.eventToData(e);
        if (!d.inside) {
          hover = null;
          tipEl.hidden = true;
          scheduleDraw();
          return;
        }
        hover = { x: d.x };
        showTip(d);
        if (hoverRaf) return;
        hoverRaf = requestAnimationFrame(function () {
          hoverRaf = null;
          drawScene();
        });
      });

      sceneCanvas.addEventListener('mouseleave', function () {
        hover = null;
        tipEl.hidden = true;
        scheduleDraw();
      });

      // ---- probe events ----------------------------------------------------
      probeEl.addEventListener('input', function () {
        probeStops = parseFloat(probeEl.value);
        updateProbe();
        updateTable();
        scheduleDraw();
      });

      logxEl.addEventListener('change', function () {
        mode = logxEl.checked ? 'stops' : 'linear';
        hover = null;
        tipEl.hidden = true;
        scheduleDraw();
      });

      // ---- HDR tab ---------------------------------------------------------
      function drawPQ() {
        var p = pqPlot;
        p.clear();
        p.setScales({ xMin: 1, xMax: 10000, yMin: 0, yMax: 1, xLog: true, yLog: false });
        p.grid({
          xTicks: [1, 10, 100, 1000, 10000],
          yTicks: [0, 0.25, 0.5, 0.75, 1],
          xFormat: function (v) { return v >= 1000 ? (v / 1000) + 'k' : String(v); },
          yFormat: function (v) { return v.toFixed(2); },
          xLabel: 'luminance (nits, log scale)',
          yLabel: 'PQ signal'
        });
        var pts = [];
        for (var i = 0; i <= 400; i++) {
          var nits = Math.pow(10, 4 * (i / 400));
          pts.push([nits, C.pq.encode(nits / 10000)]);
        }
        p.line(pts, { color: '#ff6b9d', width: 2 });
        p.vline(100, { color: 'rgba(255,255,255,0.30)', dash: [3, 3], label: '100' });
        p.vline(1000, { color: 'rgba(255,255,255,0.30)', dash: [3, 3], label: '1k' });
        p.border();
      }

      function drawHLG() {
        var p = hlgPlot;
        p.clear();
        p.setScales({ xMin: 0, xMax: 1, yMin: 0, yMax: 1, xLog: false, yLog: false });
        p.grid({
          xTicks: [0, 1 / 12, 0.18, 0.5, 1],
          yTicks: [0, 0.25, 0.5, 0.75, 1],
          xFormat: function (v) {
            if (v === 0) return '0';
            if (Math.abs(v - 1 / 12) < 1e-9) return '1/12';
            if (Math.abs(v - 0.18) < 1e-9) return '18%';
            if (Math.abs(v - 0.5) < 1e-9) return '0.5';
            return '1';
          },
          yFormat: function (v) { return v.toFixed(2); },
          xLabel: 'relative scene light (0–1)',
          yLabel: 'HLG signal'
        });
        var pts = [];
        for (var i = 0; i <= 400; i++) {
          var x = i / 400;
          pts.push([x, C.hlg.encode(x)]);
        }
        p.line(pts, { color: '#9ad0ff', width: 2 });
        p.vline(1 / 12, { color: 'rgba(255,255,255,0.30)', dash: [3, 3], label: '1/12' });
        p.vline(0.18, { color: 'rgba(255,255,255,0.25)', dash: [3, 3], label: '18%' });
        p.border();
      }

      function updateHDRTable() {
        var rows = [
          ['PQ', 'absolute', '100 nits', C.pq.encode(100 / 10000)],
          ['PQ', 'absolute', '1,000 nits', C.pq.encode(1000 / 10000)],
          ['PQ', 'absolute', '10,000 nits', C.pq.encode(1)],
          ['HLG', 'relative', '1/12 (break)', C.hlg.encode(1 / 12)],
          ['HLG', 'relative', '18%', C.hlg.encode(0.18)],
          ['HLG', 'relative', '1.00', C.hlg.encode(1)]
        ].map(function (r) {
          var y = r[3];
          return '<tr><td>' + r[0] + '</td><td class="muted">' + r[1] + '</td><td>' + r[2] + '</td>' +
            '<td class="num">' + y.toFixed(4) + '</td><td class="num">' + Math.round(y * 255) + '</td>' +
            '<td class="num">' + Math.round(y * 1023) + '</td></tr>';
        }).join('');
        hdrTableEl.innerHTML =
          '<div class="table-caption">PQ is absolute luminance; HLG is relative scene light. The x-axes are not the same.</div>' +
          '<table class="data-table"><thead><tr><th>Curve</th><th>Domain</th><th>Input</th><th class="num">Encoded</th><th class="num">8-bit</th><th class="num">10-bit</th></tr></thead>' +
          '<tbody>' + rows + '</tbody></table>';
      }

      function drawHDR() {
        if (!hdrVisible) return;
        drawPQ();
        drawHLG();
      }

      function setTab(name) {
        hdrVisible = name === 'hdr';
        sceneTab.hidden = hdrVisible;
        hdrTab.hidden = !hdrVisible;
        tabButtons.forEach(function (b) {
          var on = b.dataset.tab === name;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        if (hdrVisible) {
          requestAnimationFrame(function () {
            pqPlot.resize();
            hlgPlot.resize();
            drawHDR();
          });
        } else {
          requestAnimationFrame(function () {
            scenePlot.resize();
            drawScene();
          });
        }
      }

      tabButtons.forEach(function (b) {
        b.addEventListener('click', function () { setTab(b.dataset.tab); });
      });

      // ---- resize ----------------------------------------------------------
      function onResize() {
        if (resizeRaf) return;
        resizeRaf = requestAnimationFrame(function () {
          resizeRaf = null;
          if (hdrVisible) {
            pqPlot.resize();
            hlgPlot.resize();
            drawHDR();
          } else {
            scenePlot.resize();
            drawScene();
          }
        });
      }
      window.addEventListener('resize', onResize);

      // ---- boot ------------------------------------------------------------
      updateProbe();
      updateTable();
      buildRamps();
      updateHDRTable();
      drawScene();
      drawPQ();
      drawHLG();
      if (new URLSearchParams(location.search).get('tab') === 'hdr') setTab('hdr');

      return function cleanup() {
        window.removeEventListener('resize', onResize);
        if (hoverRaf) cancelAnimationFrame(hoverRaf);
        if (resizeRaf) cancelAnimationFrame(resizeRaf);
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
