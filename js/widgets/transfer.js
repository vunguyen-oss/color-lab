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
        '<div class="tf-overview">',
        '  <div class="panel tf-family">',
        '    <div class="tf-family-tag">1 · Display &amp; Web (Gamma / sRGB)</div>',
        '    <h3>sRGB · Gamma 2.2 · Rec.709 (2.4)</h3>',
        '    <p><b>What it is:</b> Power-law brightness curves built around CRT physics and human perception (darks get boosted by <code>~1/2.2</code> in the file; screens darken by <code>~2.2</code> or <code>2.4</code> on playback).</p>',
        '    <div class="tf-family-use"><b>When used:</b> JPEG/PNG color textures, web video (.mp4), monitor calibration (<b>2.2</b> office vs <b>2.4</b> dark suite). Never used to hold HDR highlights above <code>1.0</code>.</div>',
        '  </div>',
        '  <div class="panel tf-family is-log">',
        '    <div class="tf-family-tag">2 · Camera &amp; Grading (Log Curves)</div>',
        '    <h3>LogC3 · LogC4 · ACEScct</h3>',
        '    <p><b>What it is:</b> Logarithmic curves engineered for cinema sensors and grading wheels. Each stop of brightness gets roughly equal bit steps from shadow noise far above white (<code>1.0</code>).</p>',
        '    <div class="tf-family-use"><b>When used:</b> Recording on set (<code>.mxf</code> ProRes) and driving color wheels (<code>ACEScct</code>). Always decoded back to <b>Linear 1.0</b> inside VFX/3D apps.</div>',
        '  </div>',
        '  <div class="panel tf-family is-hdr">',
        '    <div class="tf-family-tag">3 · HDR TV Delivery (Absolute / Broadcast)</div>',
        '    <h3>PQ (ST 2084) · HLG</h3>',
        '    <p><b>What it is:</b> Next-gen display curves built for OLED and HDR TVs. <b>PQ</b> locks every number to exact physical nits (<code>0–10,000</code>); <b>HLG</b> stays backwards-compatible with SDR sets.</p>',
        '    <div class="tf-family-use"><b>When used:</b> Final HDR10 / Dolby Vision streaming deliverables. Applied strictly at final output (ODT), never for compositing or rendering math.</div>',
        '  </div>',
        '</div>',
        '<div class="demo panel transfer-demo">',
        '  <div class="demo-head">',
        '    <div>',
        '      <div class="label">Interactive · All Three Transfer Curve Families</div>',
        '      <h2>Comparing Log, sRGB (~Gamma 1/2.2), and HDR curves on the same light</h2>',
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
        '    <div id="tf-glossary"></div>',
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
        '    <div id="tf-hdr-glossary"></div>',
        '    <div class="table-wrap" id="tf-hdr-table"></div>',
        '  </div>',

        '  <div class="demo-note">Notice that <b>sRGB</b> sits almost identically on top of a pure <b>1 / 2.2 gamma power curve</b>—Gamma 2.2 is simply the clean power-formula ancestor of sRGB! The grayscale strips above display each curve’s raw code numbers directly on your sRGB monitor (with no viewing LUT), which is why camera Log curves look pale and flat before an IDT decodes them back to Linear 1.0.</div>',
        '</div>',
        '<div class="demo panel gamma-demo">',
        '  <div class="demo-head">',
        '    <div>',
        '      <div class="label">Interactive · Why “Gamma 2.2 / 2.4” Exists &amp; How It Is Used</div>',
        '      <h2>Gamma is the power-law member of the transfer-curve family</h2>',
        '    </div>',
        '    <div class="demo-controls"><button class="btn" id="gm-reset">Reset</button></div>',
        '  </div>',
        '  <div class="gm-scenarios" id="gm-scenarios">',
        '    <span class="gm-scenarios-label">Practical cases:</span>',
        '    <button class="btn btn-small" type="button" data-scn="tex">1. Importing PNG/JPG texture (Encode 1/2.2)</button>',
        '    <button class="btn btn-small" type="button" data-scn="tv">2. Dark Grading Suite (Monitor Gamma 2.4)</button>',
        '    <button class="btn btn-small" type="button" data-scn="bug">3. “Double Gamma” bug (2.2 applied twice)</button>',
        '  </div>',
        '  <div class="gamma-controls">',
        '    <div class="segmented" id="gm-presets" role="tablist" aria-label="Gamma presets">',
        '      <button class="seg" data-g="1.0" role="tab" aria-selected="false">1.0 (Linear)</button>',
        '      <button class="seg" data-g="1.96" role="tab" aria-selected="false">1.96 (Old Mac)</button>',
        '      <button class="seg" data-g="2.0" role="tab" aria-selected="false">2.0 (Square)</button>',
        '      <button class="seg active" data-g="2.2" role="tab" aria-selected="true">2.2 (Web / sRGB)</button>',
        '      <button class="seg" data-g="2.4" role="tab" aria-selected="false">2.4 (TV / Dark Room)</button>',
        '    </div>',
        '    <label class="slider-label">Gamma γ <input type="range" id="gm-gamma" min="0.5" max="3.0" step="0.02" value="2.2"><span id="gm-gamma-val">2.20</span></label>',
        '  </div>',
        '  <div class="gamma-subbar">',
        '    <div class="segmented" id="gm-dir" role="tablist" aria-label="Gamma direction">',
        '      <button class="seg active" data-dir="encode" role="tab" aria-selected="true">Encode (x ^ 1/γ) · lift darks</button>',
        '      <button class="seg" data-dir="decode" role="tab" aria-selected="false">Decode (x ^ γ) · darken / screen</button>',
        '      <button class="seg" data-dir="round" role="tab" aria-selected="false">Round-trip (1/γ then γ) · match 1.0</button>',
        '    </div>',
        '  </div>',
        '  <div class="gamma-layout">',
        '    <div class="canvas-wrap"><canvas id="gm-plot"></canvas></div>',
        '    <div class="gamma-side">',
        '      <div class="gamma-formula">',
        '        <div class="gamma-eq" id="gm-eq"></div>',
        '        <div class="gamma-nums" id="gm-nums"></div>',
        '      </div>',
        '      <div class="gamma-plates">',
        '        <div class="pipe-plate-card">',
        '          <div class="pipe-plate-head"><span>Original image</span><span class="badge ok">1.0 ref</span></div>',
        '          <div class="canvas-wrap"><canvas id="gm-orig"></canvas></div>',
        '        </div>',
        '        <div class="pipe-plate-card">',
        '          <div class="pipe-plate-head"><span>With gamma applied</span><span class="badge warn" id="gm-badge">1/2.2</span></div>',
        '          <div class="canvas-wrap"><canvas id="gm-out"></canvas></div>',
        '        </div>',
        '      </div>',
        '      <p class="gamma-explain" id="gm-explain"></p>',
        '    </div>',
        '  </div>',
        '  <div id="gm-glossary"></div>',
        '  <div class="demo-note">The <b>gamma number</b> (such as <b>2.2</b> or <b>2.4</b>) is simply a power exponent. Cameras/files encode with the inverse power (<code>x ^ (1/2.2) ≈ x ^ 0.455</code>) to push shadow tones up so bits are not wasted; your monitor’s hardware applies the matching positive power (<code>x ^ 2.2</code> or <code>2.4</code>) back down so the image reaches your eyes accurately. Most “gamma bugs” come from running one half twice without the other.</div>',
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
        p.label('clip ceiling (1.0 max)', p.opts.margin.l + p.plotW - 8, p.yToPx(1) + 9,
          { align: 'right', color: 'rgba(255,107,107,0.82)' });
        if (mode === 'stops') {
          p.band(-8, -5.8, { color: 'rgba(255,180,84,0.05)', label: 'LOG LINEAR TOE', labelColor: 'rgba(255,180,84,0.75)', align: 'left' });
          p.band(stopsAt(1), 5, { color: 'rgba(199,146,234,0.06)', label: 'HDR > 1.0 (sRGB clips)', labelColor: 'rgba(199,146,234,0.8)', align: 'right' });
        }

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
          p.vline(stopsAt(1), { color: 'rgba(87,217,163,0.35)', dash: [3, 3], label: 'scene 1.0', labelColor: 'rgba(87,217,163,0.85)' });
          p.vline(probeStops, { color: '#4cc2ff', width: 1.15, dash: [2, 3] });
          if (selected.srgb) p.pointCallout(0, C.tf.srgb.encode(0.18), 'sRGB 18%→0.46', { color: '#4cc2ff', dx: -102, dy: -14 });
          if (selected.logc3) p.pointCallout(0, C.tf.logc3.encode(0.18), 'LogC3 18%→0.39', { color: '#ffb454', dx: 10, dy: 14 });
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
        p.vline(100, { color: 'rgba(255,255,255,0.30)', dash: [3, 3], label: '100 nit' });
        p.vline(1000, { color: 'rgba(255,255,255,0.30)', dash: [3, 3], label: '1k nit' });
        p.pointCallout(100, C.pq.encode(100 / 10000), '100 nit (SDR) = 0.51', { color: '#ff6b9d', dx: 8, dy: 14 });
        p.pointCallout(1000, C.pq.encode(1000 / 10000), '1,000 nit HDR = 0.75', { color: '#ffb454', dx: -128, dy: -16 });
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
        p.band(0, 1 / 12, { color: 'rgba(87,217,163,0.08)', label: 'Γ', labelColor: '#57d9a3', bottom: true });
        p.band(1 / 12, 1, { color: 'rgba(154,208,255,0.04)', label: 'LOG SEGMENT (HDR)', labelColor: 'rgba(154,208,255,0.8)', align: 'right', bottom: true });
        var pts = [];
        for (var i = 0; i <= 400; i++) {
          var x = i / 400;
          pts.push([x, C.hlg.encode(x)]);
        }
        p.line(pts, { color: '#9ad0ff', width: 2 });
        p.vline(1 / 12, { color: 'rgba(255,255,255,0.30)', dash: [3, 3], label: '1/12' });
        p.vline(0.18, { color: 'rgba(255,255,255,0.25)', dash: [3, 3], label: '18%' });
        p.pointCallout(1 / 12, C.hlg.encode(1 / 12), '1/12 join = 0.50 (SDR)', { color: '#57d9a3', dx: 10, dy: 14 });
        p.pointCallout(0.18, C.hlg.encode(0.18), '18% = 0.67', { color: '#9ad0ff', dx: 10, dy: -12 });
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
          gmPlot.resize();
          drawGammaPlot();
        });
      }
      window.addEventListener('resize', onResize);

      // ---- Gamma Lab -------------------------------------------------------
      var GW = 220, GH = 124;
      var gmScene = CL.scenes.ocio(GW, GH);
      var gmOrigCanvas = view.querySelector('#gm-orig');
      var gmOutCanvas = view.querySelector('#gm-out');
      var gmOrigCtx = gmOrigCanvas.getContext('2d');
      var gmOutCtx = gmOutCanvas.getContext('2d');
      gmOrigCanvas.width = GW; gmOrigCanvas.height = GH;
      gmOutCanvas.width = GW; gmOutCanvas.height = GH;
      var gmOrigImg = gmOrigCtx.createImageData(GW, GH);
      var gmOutImg = gmOutCtx.createImageData(GW, GH);

      var gmBaseSrgb = new Uint8Array(GW * GH * 3);
      for (var gi = 0; gi < GW * GH; gi++) {
        var gmSdr = C.toneMap([gmScene[gi * 3], gmScene[gi * 3 + 1], gmScene[gi * 3 + 2]], 'aces');
        var gmMapped = C.gamutMapSRGBImage(gmSdr).rgb;
        var gR = Math.round(C.srgb.encode(C.clamp(gmMapped[0], 0, 1)) * 255);
        var gG = Math.round(C.srgb.encode(C.clamp(gmMapped[1], 0, 1)) * 255);
        var gB = Math.round(C.srgb.encode(C.clamp(gmMapped[2], 0, 1)) * 255);
        gmBaseSrgb[gi * 3] = gR;
        gmBaseSrgb[gi * 3 + 1] = gG;
        gmBaseSrgb[gi * 3 + 2] = gB;
        gmOrigImg.data[gi * 4] = gR;
        gmOrigImg.data[gi * 4 + 1] = gG;
        gmOrigImg.data[gi * 4 + 2] = gB;
        gmOrigImg.data[gi * 4 + 3] = 255;
      }
      gmOrigCtx.putImageData(gmOrigImg, 0, 0);

      var gmPlot = new CL.Plot(view.querySelector('#gm-plot'), { aspect: 0.72, margin: { l: 50, r: 18, t: 18, b: 42 } });
      var gmPresetBtns = Array.prototype.slice.call(view.querySelectorAll('#gm-presets .seg'));
      var gmDirBtns = Array.prototype.slice.call(view.querySelectorAll('#gm-dir .seg'));
      var gmSlider = view.querySelector('#gm-gamma');
      var gmValEl = view.querySelector('#gm-gamma-val');
      var gmEqEl = view.querySelector('#gm-eq');
      var gmNumsEl = view.querySelector('#gm-nums');
      var gmBadgeEl = view.querySelector('#gm-badge');
      var gmExplainEl = view.querySelector('#gm-explain');
      var gmResetBtn = view.querySelector('#gm-reset');

      var gmVal = 2.2;
      var gmDir = 'encode';

      function gmExp() {
        if (gmDir === 'round') return 1;
        return gmDir === 'encode' ? 1 / gmVal : gmVal;
      }

      function drawGammaPlot() {
        var p = gmPlot;
        p.clear();
        p.setScales({ xMin: 0, xMax: 1, yMin: 0, yMax: 1, xLog: false, yLog: false });
        p.grid({
          xTicks: [0, 0.18, 0.5, 1],
          yTicks: [0, 0.25, 0.5, 0.75, 1],
          xFormat: function (v) { return v === 0 ? '0' : v === 0.18 ? '0.18' : v === 0.5 ? '0.5' : '1'; },
          yFormat: function (v) { return v === 0 ? '0' : v === 1 ? '1' : v.toFixed(2); },
          xLabel: 'input signal (0 – 1)',
          yLabel: 'output = input ^ power'
        });

        p.line([[0, 0], [1, 1]], { color: 'rgba(233,241,248,0.22)', width: 1.2, dash: [4, 4] });
        p.vline(0.18, { color: 'rgba(233,241,248,0.18)', dash: [2, 3], label: '18%' });

        var makeCurve = function (exp) {
          var pts = [];
          for (var j = 0; j <= 160; j++) {
            var x = j / 160;
            pts.push([x, Math.pow(x, exp)]);
          }
          return pts;
        };

        if (gmDir === 'round') {
          p.line(makeCurve(1 / gmVal), { color: '#ffb454', width: 1.3, alpha: 0.45, dash: [4, 3] });
          p.line(makeCurve(gmVal), { color: '#c792ea', width: 1.3, alpha: 0.45, dash: [4, 3] });
          p.line([[0, 0], [1, 1]], { color: '#57d9a3', width: 2.8 });
          p.pointCallout(0.18, 0.18, 'Round-trip 18%→0.18', { color: '#57d9a3', dx: 10, dy: 14 });
        } else {
          var partner = gmDir === 'encode' ? gmVal : 1 / gmVal;
          var mainExp = gmExp();
          var col = gmDir === 'encode' ? '#ffb454' : '#c792ea';
          p.line(makeCurve(partner), { color: 'rgba(233,241,248,0.2)', width: 1.2, dash: [3, 4] });
          p.line(makeCurve(mainExp), { color: col, width: 2.8 });
          var y18 = Math.pow(0.18, mainExp);
          var lbl = gmDir === 'encode'
            ? ('Encode 1/' + gmVal.toFixed(2) + ' → ' + y18.toFixed(2))
            : ('Decode ^' + gmVal.toFixed(2) + ' → ' + y18.toFixed(2));
          p.pointCallout(0.18, y18, lbl, { color: col, dx: 10, dy: gmDir === 'encode' ? -14 : 14 });
        }
        p.border();
      }

      view.querySelector('#tf-glossary').innerHTML = CL.ui.glossary([
        { term: 'Stops (0 = 18% Gray)', color: '#e9f1f8', dash: true, desc: 'Each +1 stop doubles physical light; 0 stops is a mid-gray card (0.18) and +2.47 stops is white (1.0).' },
        { term: 'Log Linear Toe', color: '#ffb454', desc: 'Straight segment near black (LogC3/ACEScct) preventing negative log math and keeping shadow steps smooth.' },
        { term: 'HDR > 1.0 Region', color: '#c792ea', desc: 'Above scene 1.0, sRGB/Rec.709 clip past 1.0; Log curves fit +4..+7 stops safely underneath 1.0.' },
        { term: 'Vertical Probe', color: '#4cc2ff', dash: true, desc: 'Tracks exact encoded float, 8-bit (0–255), and 10-bit (0–1023) integers at any exposure.' }
      ], 'Reading the transfer curves');

      view.querySelector('#tf-hdr-glossary').innerHTML = CL.ui.glossary([
        { term: 'PQ (Absolute Nits)', color: '#ff6b9d', desc: 'Locks every code value to physical monitor brightness (0.51 = 100 nits SDR, 0.75 = 1,000 nits, 1.0 = 10,000 nits).' },
        { term: 'HLG Gamma Toe (0→1/12)', color: '#57d9a3', desc: 'Bottom half uses a square-root power curve so broadcast HLG stays backward-compatible on older SDR TVs.' },
        { term: 'HLG Log Top (1/12→1.0)', color: '#9ad0ff', desc: 'Switches smoothly above 0.50 into a log curve to carry HDR highlights cleanly without metadata.' }
      ], 'Reading PQ & HLG HDR curves');

      view.querySelector('#gm-glossary').innerHTML = CL.ui.glossary([
        { term: 'Encode (x ^ 1/γ)', color: '#ffb454', desc: 'Lifts dark midtones upward (e.g. 0.18 → 0.46) when saving into 8-bit/10-bit files so shadows keep steps.' },
        { term: 'Decode (x ^ γ)', color: '#c792ea', desc: 'What monitors (or IDT decoders) apply: pushes midtones back down so light reaches your eye linearly.' },
        { term: 'Round-Trip & Diagonal', color: '#57d9a3', desc: 'Encode × Decode cancels to the diagonal y = x line—meaning linear light in equals linear light out.' },
        { term: '18% Reference & Partner', color: '#e9f1f8', dash: true, desc: 'Dashed gray marks 0.18 gray and the inverse partner curve so you see both halves symmetry.' }
      ], 'Gamma curve guide');

      function renderGammaAll() {
        var exp = gmExp();
        gmValEl.textContent = gmVal.toFixed(2);
        gmSlider.value = gmVal;

        gmPresetBtns.forEach(function (b) {
          var match = Math.abs(parseFloat(b.dataset.g) - gmVal) < 0.015;
          b.classList.toggle('active', match);
          b.setAttribute('aria-selected', match ? 'true' : 'false');
        });
        gmDirBtns.forEach(function (b) {
          var on = b.dataset.dir === gmDir;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });

        var y18 = Math.pow(0.18, exp);
        if (gmDir === 'round') {
          gmEqEl.textContent = 'out = (in ^ 1/' + gmVal.toFixed(2) + ') ^ ' + gmVal.toFixed(2) + ' = in';
          gmNumsEl.textContent = '18% light (0.180) → file ' + Math.pow(0.18, 1 / gmVal).toFixed(3) + ' → display 0.180 (matched)';
          gmBadgeEl.className = 'badge ok';
          gmBadgeEl.textContent = 'Matches 1.0';
          gmExplainEl.textContent = 'Encode lifts dark values upward (1/' + gmVal.toFixed(2) + ' = ' + (1 / gmVal).toFixed(3) + '), and your monitor pushes them right back down by ^' + gmVal.toFixed(2) + '. Because they are exact opposites, they cancel cleanly back to linear truth.';
        } else if (gmDir === 'encode') {
          gmEqEl.textContent = 'out = in ^ (1 / ' + gmVal.toFixed(2) + ') = in ^ ' + exp.toFixed(3);
          gmNumsEl.textContent = '18% light (0.180) lifted → ' + y18.toFixed(3) + ' stored';
          gmBadgeEl.className = Math.abs(gmVal - 1) < 0.02 ? 'badge ok' : 'badge warn';
          gmBadgeEl.textContent = 'x ^ ' + exp.toFixed(2);
          gmExplainEl.textContent = Math.abs(gmVal - 1) < 0.02
            ? 'Gamma 1.0 (linear): exponent is 1.0, so input equals output unchanged.'
            : (gmVal > 1
              ? 'An encoding gamma curve raises values to a power below 1 (' + exp.toFixed(3) + '). The curve bows UP—lifting dark shadow details so fewer bits band in an 8-bit file. Applied onto an already bright image, it washes midtones pale.'
              : 'When γ < 1, inverting it gives exponent > 1, bowing DOWN and darkening midtones.');
        } else {
          gmEqEl.textContent = 'out = in ^ ' + gmVal.toFixed(2);
          gmNumsEl.textContent = '0.459 (file gray) ^ ' + gmVal.toFixed(2) + ' = ' + Math.pow(0.459, gmVal).toFixed(3) + '  |  0.180 ^ ' + gmVal.toFixed(2) + ' = ' + y18.toFixed(3);
          gmBadgeEl.className = Math.abs(gmVal - 1) < 0.02 ? 'badge ok' : 'badge warn';
          gmBadgeEl.textContent = 'x ^ ' + gmVal.toFixed(2);
          gmExplainEl.textContent = Math.abs(gmVal - 2.4) < 0.05
            ? 'Gamma 2.4 is the dark-room broadcast TV monitor standard (BT.1886): slightly steeper shadow crunch than 2.2 so blacks look rich in a dim grading theater.'
            : (Math.abs(gmVal - 2.2) < 0.05
              ? 'Gamma 2.2 is the standard web/desktop display power curve (EOTF): it bends signal values DOWN to restore physical light—and explains why accidentally applying “gamma 2.2” twice crushes images dark.'
              : 'Decoding gamma bends numbers DOWN (x ^ ' + gmVal.toFixed(2) + '). Higher gamma numbers create darker midtones and deeper shadow contrast.');
        }

        var dOut = gmOutImg.data;
        for (var p = 0; p < GW * GH; p++) {
          dOut[p * 4]     = Math.round(Math.pow(gmBaseSrgb[p * 3] / 255, exp) * 255);
          dOut[p * 4 + 1] = Math.round(Math.pow(gmBaseSrgb[p * 3 + 1] / 255, exp) * 255);
          dOut[p * 4 + 2] = Math.round(Math.pow(gmBaseSrgb[p * 3 + 2] / 255, exp) * 255);
          dOut[p * 4 + 3] = 255;
        }
        gmOutCtx.putImageData(gmOutImg, 0, 0);
        drawGammaPlot();
      }

      var gmScenarioBtns = Array.prototype.slice.call(view.querySelectorAll('#gm-scenarios button[data-scn]'));
      function clearScenarioActive() {
        gmScenarioBtns.forEach(function (x) { x.classList.remove('active'); });
      }

      gmPresetBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          clearScenarioActive();
          gmVal = parseFloat(b.dataset.g);
          renderGammaAll();
        });
      });
      gmDirBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          clearScenarioActive();
          gmDir = b.dataset.dir;
          renderGammaAll();
        });
      });
      gmSlider.addEventListener('input', function () {
        clearScenarioActive();
        gmVal = parseFloat(gmSlider.value);
        renderGammaAll();
      });
      gmResetBtn.addEventListener('click', function () {
        clearScenarioActive();
        gmVal = 2.2;
        gmDir = 'encode';
        renderGammaAll();
      });

      gmScenarioBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          var scn = b.dataset.scn;
          gmScenarioBtns.forEach(function (x) { x.classList.toggle('active', x === b); });
          if (scn === 'tex') {
            gmVal = 2.2; gmDir = 'encode';
            renderGammaAll();
            gmExplainEl.textContent = 'Practical case 1 (Texture / File Save): JPEGs and PNGs store pixels lifted by ~1/2.2 (0.455) so 8-bit darks do not band. In 3D/Comp, set Color textures to “sRGB” (undoes ^2.2 to Linear 1.0); keep Normal/Roughness data maps at “Raw (1.0)”.';
          } else if (scn === 'tv') {
            gmVal = 2.4; gmDir = 'decode';
            renderGammaAll();
            gmExplainEl.textContent = 'Practical case 2 (Monitor Calibration): A bright office web display targets Gamma 2.2, while a dimly lit broadcast grading suite uses Rec.709 Gamma 2.4 (BT.1886)—giving slightly deeper shadow contrast in dark rooms.';
          } else if (scn === 'bug') {
            gmVal = 2.2; gmDir = 'decode';
            renderGammaAll();
            gmExplainEl.textContent = 'Practical case 3 (“Double Gamma” Mistake): If your software removes gamma twice (^ 2.2 on linear light) or forgets to apply the viewer display transform, mid-gray 0.18 plunges to 0.023—turning the whole render pitch dark!';
          }
        });
      });

      // ---- boot ------------------------------------------------------------
      updateProbe();
      updateTable();
      buildRamps();
      updateHDRTable();
      drawScene();
      drawPQ();
      drawHLG();
      renderGammaAll();
      if (new URLSearchParams(location.search).get('tab') === 'hdr') setTab('hdr');

      return function cleanup() {
        window.removeEventListener('resize', onResize);
        if (hoverRaf) cancelAnimationFrame(hoverRaf);
        if (resizeRaf) cancelAnimationFrame(resizeRaf);
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
