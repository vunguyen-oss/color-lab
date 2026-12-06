/* Color Lab — Reference: LUTs (1D, 3D & Shaper Sandwich) */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var W = 480, H = 270;

  var PROBES = [
    { id: 'gray18', label: '18% Gray [0.18]', rgb: [0.18, 0.18, 0.18], desc: 'Middle gray card' },
    { id: 'window', label: 'Hot Window [16, 12, 8]', rgb: [16, 12, 8], desc: 'Bright sunlit window (+6.5 stops)' },
    { id: 'fire', label: 'Fire / Spark [12, 2.5, 0.2]', rgb: [12, 2.5, 0.2], desc: 'Saturated HDR flame' }
  ];

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtRgb(rgb) {
    return '[' + rgb.map(function (v) { return v.toFixed(2); }).join(', ') + ']';
  }

  function fmtTriplet(rgb) {
    return rgb.map(function (v) { return v.toFixed(4); }).join(' ');
  }

  function toCss(rgb) {
    return 'rgb(' + rgb.map(function (v) {
      return Math.round(C.clamp(v, 0, 1) * 255);
    }).join(',') + ')';
  }

  function toDisplayPreview(ap1) {
    var rrt = C.rrt(ap1, 'aces');
    return toCss(C.odt.apply(rrt, 'srgb').rgb);
  }

  CL.widgets.lut = {
    mount: function (view, mod) {
      var c = CL.lessons.content.lut;

      var demo = [
        '<div class="demo panel lut-demo" id="lut-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive · .cube Inspector &amp; Shaper Lab</div><h2>1D curve vs. 3D color cube — and why Log wraps stay scene-linear</h2></div>',
        '    <div class="demo-controls"><button class="btn" id="lut-reset">Reset</button></div>',
        '  </div>',
        '  <div class="lut-controls">',
        '    <div class="odt-ctrl-group">',
        '      <span class="odt-step-tag">LUT Type</span>',
        '      <div class="segmented" id="lut-type" role="tablist"></div>',
        '    </div>',
        '    <div class="odt-ctrl-group">',
        '      <span class="odt-step-tag">Domain Feed</span>',
        '      <div class="segmented" id="lut-wrap" role="tablist">',
        '        <button type="button" class="seg active" data-wrap="shaper" role="tab" aria-selected="true">Log Shaper (ACEScct → .cube → ACEScg)</button>',
        '        <button type="button" class="seg" data-wrap="clip" role="tab" aria-selected="false">Raw Linear Direct (Clips &gt; 1.0!)</button>',
        '      </div>',
        '    </div>',
        '    <label class="slider-label">Exposure<input type="range" id="lut-exp" min="-2" max="3" step="0.1" value="0"><span id="lut-exp-val">+0.0 stops</span></label>',
        '  </div>',
        '  <div class="odt-honest" id="lut-honest"></div>',
        '  <div class="lut-main-grid">',
        '    <div class="lut-pane">',
        '      <div class="lut-pane-head">',
        '        <div class="panel-subtitle">Scene preview (via sRGB display)</div>',
        '        <span class="badge" id="lut-scene-badge">HDR intact</span>',
        '      </div>',
        '      <div class="canvas-wrap"><canvas id="lut-scene"></canvas></div>',
        '    </div>',
        '    <div class="lut-pane">',
        '      <div class="lut-pane-head">',
        '        <div class="panel-subtitle" id="lut-cube-title">Inside the [0..1] .cube domain</div>',
        '        <label class="slider-label" id="lut-blue-wrap">B slice<input type="range" id="lut-blue" min="0" max="1" step="0.05" value="0.35"><span id="lut-blue-val">0.35</span></label>',
        '      </div>',
        '      <div class="canvas-wrap"><canvas id="lut-cube"></canvas></div>',
        '    </div>',
        '  </div>',
        '  <div class="odt-probe-head">',
        '    <div class="panel-subtitle">Shaper Sandwich Tracer — watch scene-linear enter, squeeze inside [0..1], and return linear</div>',
        '    <div class="odt-probes" id="lut-probes"></div>',
        '  </div>',
        '  <div class="lut-steps-4" id="lut-stages"></div>',
        '  <div class="lut-cube-box" id="lut-file"></div>',
        '  <div id="lut-glossary"></div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var typeEl = view.querySelector('#lut-type');
      var wrapBtns = Array.prototype.slice.call(view.querySelectorAll('#lut-wrap .seg'));
      var expEl = view.querySelector('#lut-exp');
      var expVal = view.querySelector('#lut-exp-val');
      var blueWrap = view.querySelector('#lut-blue-wrap');
      var blueEl = view.querySelector('#lut-blue');
      var blueVal = view.querySelector('#lut-blue-val');
      var honestEl = view.querySelector('#lut-honest');
      var sceneBadge = view.querySelector('#lut-scene-badge');
      var cubeTitle = view.querySelector('#lut-cube-title');
      var probesEl = view.querySelector('#lut-probes');
      var stagesEl = view.querySelector('#lut-stages');
      var fileEl = view.querySelector('#lut-file');

      var sceneCanvas = view.querySelector('#lut-scene');
      var sceneCtx = sceneCanvas.getContext('2d');
      sceneCanvas.width = W; sceneCanvas.height = H;
      var img = sceneCtx.createImageData(W, H);

      var cubeCanvas = view.querySelector('#lut-cube');
      var cubeCtx = cubeCanvas.getContext('2d');
      var CW = 440, CH = 310;
      cubeCanvas.width = CW; cubeCanvas.height = CH;

      var scene = CL.scenes.ocio(W, H);
      var presetId = 'lmt_show';
      var wrapMode = 'shaper';
      var probeId = 'window';
      var exposure = 0;
      var blueSlice = 0.35;
      var raf = null;

      typeEl.innerHTML = C.lut.list.map(function (p) {
        return '<button type="button" class="seg' + (p.id === presetId ? ' active' : '') +
          '" data-preset="' + p.id + '" role="tab" aria-selected="' +
          (p.id === presetId ? 'true' : 'false') + '">' + esc(p.short) + '</button>';
      }).join('');
      var typeBtns = Array.prototype.slice.call(typeEl.querySelectorAll('button[data-preset]'));

      probesEl.innerHTML = PROBES.map(function (p) {
        return '<button type="button" class="chip' + (p.id === probeId ? ' on' : '') +
          '" data-probe="' + p.id + '">' + esc(p.label) + '</button>';
      }).join('');
      var probeBtns = Array.prototype.slice.call(probesEl.querySelectorAll('button[data-probe]'));

      function currentProbe() {
        for (var i = 0; i < PROBES.length; i++) if (PROBES[i].id === probeId) return PROBES[i];
        return PROBES[0];
      }

      function renderScene() {
        var data = img.data;
        var clippedPx = 0;
        var opts = { presetId: presetId, wrapMode: wrapMode, exposure: exposure };
        for (var p = 0; p < W * H; p++) {
          var res = C.lut.eval([scene[p * 3], scene[p * 3 + 1], scene[p * 3 + 2]], opts);
          if (res.clipped) clippedPx++;
          data[p * 4]     = Math.round(C.clamp(res.viewerOut[0], 0, 1) * 255);
          data[p * 4 + 1] = Math.round(C.clamp(res.viewerOut[1], 0, 1) * 255);
          data[p * 4 + 2] = Math.round(C.clamp(res.viewerOut[2], 0, 1) * 255);
          data[p * 4 + 3] = 255;
        }
        sceneCtx.putImageData(img, 0, 0);
        var clipPct = (clippedPx / (W * H)) * 100;
        if (wrapMode === 'clip' && clipPct > 0.05) {
          sceneBadge.className = 'badge warn';
          sceneBadge.textContent = clipPct.toFixed(1) + '% pixels clipped > 1.0';
        } else if (C.lut.byId(presetId).displayBaked) {
          sceneBadge.className = 'badge warn';
          sceneBadge.textContent = 'Display-baked (.cube includes RRT+ODT)';
        } else {
          sceneBadge.className = 'badge ok';
          sceneBadge.textContent = 'HDR preserved · Comp stays linear';
        }
      }

      function drawDomainBox(ctx, bx, by, bw, bh, isClipped) {
        ctx.fillStyle = '#091014';
        ctx.fillRect(0, 0, CW, CH);
        // Safe [0..1] domain box
        ctx.fillStyle = 'rgba(76, 194, 255, 0.03)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = isClipped ? 'rgba(255, 107, 107, 0.7)' : 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(bx, by, bw, bh);

        // Domain clipped overflow zone to the right of x = 1.0
        ctx.fillStyle = isClipped ? 'rgba(255, 107, 107, 0.09)' : 'rgba(255, 255, 255, 0.02)';
        ctx.fillRect(bx + bw, by, CW - (bx + bw) - 10, bh);
        ctx.font = '10px "Cascadia Code", Consolas, monospace';
        ctx.fillStyle = isClipped ? '#ff6b6b' : '#5c6f80';
        ctx.textAlign = 'center';
        ctx.save();
        ctx.translate(bx + bw + (CW - (bx + bw) - 10) / 2, by + bh / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(isClipped ? 'CLIPPED WALL > 1.0' : 'DOMAIN_MAX = 1.0', 0, 4);
        ctx.restore();
      }

      function renderCubeViz() {
        var spec = C.lut.byId(presetId);
        var probe = currentProbe();
        var res = C.lut.eval(probe.rgb, { presetId: presetId, wrapMode: wrapMode, exposure: exposure });
        var ctx = cubeCtx;
        var bx = 46, by = 22, bw = 290, bh = 248;

        drawDomainBox(ctx, bx, by, bw, bh, res.clipped);

        if (spec.dim === 1) {
          // 1D curve visualization
          ctx.strokeStyle = 'rgba(255,255,255,0.18)';
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(bx, by + bh);
          ctx.lineTo(bx + bw, by);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.strokeStyle = '#4cc2ff';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          for (var i = 0; i <= 48; i++) {
            var u = i / 48;
            var o = C.lut.sample('oned_contrast', [u, u, u])[0];
            var px = bx + u * bw;
            var py = by + bh - o * bh;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();

          // Probe channel markers inside [0..1] (or slammed at right wall)
          var chCols = ['#ff6b6b', '#57d9a3', '#4cc2ff'];
          for (var cIdx = 0; cIdx < 3; cIdx++) {
            var ux = C.clamp(res.lutIn[cIdx], 0, 1);
            var uy = res.lutOut[cIdx];
            var mx = bx + ux * bw;
            var my = by + bh - uy * bh;
            ctx.fillStyle = res.rawIn[cIdx] > 1.0001 ? '#ff6b6b' : chCols[cIdx];
            ctx.beginPath();
            ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#091014';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }

          ctx.fillStyle = '#8fa2b3';
          ctx.font = '10px "Cascadia Code", Consolas, monospace';
          ctx.textAlign = 'left';
          ctx.fillText('1D: 1 shared curve per R/G/B (no color mix)', bx, CH - 12);
        } else {
          // 3D LUT slice lattice (R horizontal, G vertical bottom->top, at fixed B slice)
          var N = 8;
          // Dashed neutral reference grid
          ctx.strokeStyle = 'rgba(255,255,255,0.10)';
          ctx.setLineDash([3, 4]);
          ctx.lineWidth = 1;
          for (var k = 0; k <= N; k++) {
            var fk = k / N;
            ctx.beginPath();
            ctx.moveTo(bx + fk * bw, by); ctx.lineTo(bx + fk * bw, by + bh);
            ctx.moveTo(bx, by + bh - fk * bh); ctx.lineTo(bx + bw, by + bh - fk * bh);
            ctx.stroke();
          }
          ctx.setLineDash([]);

          // Warped lattice evaluated from the real 17^3 3D LUT
          var pts = [];
          for (var gy = 0; gy <= N; gy++) {
            var row = [];
            for (var rx = 0; rx <= N; rx++) {
              var out = C.lut.sample(presetId, [rx / N, gy / N, blueSlice]);
              row.push({
                x: bx + C.clamp(out[0], 0, 1) * bw,
                y: by + bh - C.clamp(out[1], 0, 1) * bh,
                rgb: out
              });
            }
            pts.push(row);
          }

          ctx.strokeStyle = 'rgba(76, 194, 255, 0.45)';
          ctx.lineWidth = 1.2;
          for (var r0 = 0; r0 <= N; r0++) {
            ctx.beginPath();
            for (var c0 = 0; c0 <= N; c0++) {
              var pt = pts[r0][c0];
              if (c0 === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
            }
            ctx.stroke();
          }
          for (var c1 = 0; c1 <= N; c1++) {
            ctx.beginPath();
            for (var r1 = 0; r1 <= N; r1++) {
              var pt2 = pts[r1][c1];
              if (r1 === 0) ctx.moveTo(pt2.x, pt2.y); else ctx.lineTo(pt2.x, pt2.y);
            }
            ctx.stroke();
          }
          for (var gy2 = 0; gy2 <= N; gy2 += 2) {
            for (var rx2 = 0; rx2 <= N; rx2 += 2) {
              var pDot = pts[gy2][rx2];
              var dotRgb = spec.displayBaked ? pDot.rgb : [
                C.srgb.encode(C.clamp(C.tf.acescct.decode(pDot.rgb[0]), 0, 1)),
                C.srgb.encode(C.clamp(C.tf.acescct.decode(pDot.rgb[1]), 0, 1)),
                C.srgb.encode(C.clamp(C.tf.acescct.decode(pDot.rgb[2]), 0, 1))
              ];
              ctx.fillStyle = toCss(dotRgb);
              ctx.beginPath();
              ctx.arc(pDot.x, pDot.y, 3.2, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Probe point IN -> OUT inside (R, G) cube slice
          var ix = bx + res.lutIn[0] * bw;
          var iy = by + bh - res.lutIn[1] * bh;
          var ox = bx + res.lutOut[0] * bw;
          var oy = by + bh - res.lutOut[1] * bh;
          ctx.strokeStyle = res.clipped ? '#ff6b6b' : '#ffb454';
          ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(ix, iy); ctx.lineTo(ox, oy); ctx.stroke();
          ctx.fillStyle = res.clipped ? '#ff6b6b' : '#ffb454';
          ctx.beginPath(); ctx.arc(ox, oy, 5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.3; ctx.stroke();

          ctx.fillStyle = '#8fa2b3';
          ctx.font = '10px "Cascadia Code", Consolas, monospace';
          ctx.textAlign = 'left';
          ctx.fillText('Dashed = identity · Solid = warped 3D R×G slice @ B=' + blueSlice.toFixed(2), bx, CH - 12);
        }

        // Axis titles & probe status tag inside Canvas 2
        ctx.fillStyle = res.clipped ? '#ff6b6b' : '#ffb454';
        ctx.font = 'bold 10px "Cascadia Code", Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(res.clipped ? 'Probe: CLIPPED at 1.0 wall!' : 'Probe IN→OUT inside [0..1]', bx + 6, by + 13);

        ctx.fillStyle = '#5c6f80';
        ctx.font = '9.5px "Cascadia Code", Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('0.0', bx, by + bh + 13);
        ctx.textAlign = 'center';
        ctx.fillText(spec.dim === 1 ? 'LUT INPUT [0..1]' : 'RED AXIS [0..1]', bx + bw / 2, by + bh + 13);
        ctx.textAlign = 'right';
        ctx.fillText('1.0', bx + bw, by + bh + 13);
        ctx.fillText('1.0', bx - 6, by + 9);
        ctx.fillText('0.0', bx - 6, by + bh);

        ctx.save();
        ctx.translate(14, by + bh / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center';
        ctx.fillText(spec.dim === 1 ? 'LUT OUT [0..1]' : 'GREEN AXIS [0..1]', 0, 0);
        ctx.restore();
      }

      function renderHonestAndTrace() {
        var spec = C.lut.byId(presetId);
        var probe = currentProbe();
        var res = C.lut.eval(probe.rgb, { presetId: presetId, wrapMode: wrapMode, exposure: exposure });

        var warn = wrapMode === 'clip' || spec.displayBaked;
        honestEl.className = 'odt-honest ' + (wrapMode === 'clip' ? 'warn' : (spec.displayBaked ? 'warn' : 'ok'));
        var badge = wrapMode === 'clip'
          ? '<span class="badge warn">CLAMPED > 1.0 (Missing Log Shaper!)</span>'
          : spec.displayBaked
            ? '<span class="badge warn">Display-Baked .cube (Viewer / .mov Dailies only — NOT EXR!)</span>'
            : '<span class="badge ok">Log Shaper Sandwich OK · Returns to Linear ACEScg</span>';
        var wrapHint = wrapMode === 'clip'
          ? 'Feeding raw linear values into a [0..1] .cube clips every channel > 1.0 flat against DOMAIN_MAX and darkens midtones built for Log!'
          : spec.note;
        honestEl.innerHTML = badge + '<p>' + esc(wrapHint) +
          '<br><span class="odt-nuke-v2">In Nuke: <code>' + esc(spec.nukeNode) + '</code></span></p>';
        if (CL.ui && CL.ui.colorizeTerms) CL.ui.colorizeTerms(honestEl);

        var sceneSw = toDisplayPreview(res.compIn);
        var lutSw = toCss(res.lutOut);
        var compOutSw = spec.displayBaked ? toCss(res.compOut) : toDisplayPreview(res.compOut);
        var viewSw = toCss(res.viewerOut);

        var step2Badge = res.clipped
          ? '<span class="badge warn">CLIPPED @ 1.0</span>'
          : (wrapMode === 'shaper' ? '<span class="badge ok">Inside [0..1]</span>' : '<span class="badge">Raw [0..1]</span>');
        var step3Badge = spec.displayBaked
          ? '<span class="badge warn">Display sRGB!</span>'
          : (wrapMode === 'shaper' ? '<span class="badge ok">STILL Linear AP1</span>' : '<span class="badge warn">Damaged!</span>');
        var step3Note = spec.displayBaked
          ? 'Already RRT+ODT encoded — skip ACES Viewer; never write to DI EXR'
          : (wrapMode === 'shaper'
            ? 'Un-logged back to ACEScg! Blur/Merge/Glow & DI EXR remain scene-linear'
            : 'Highlights clipped at 1.0; HDR headroom destroyed');

        stagesEl.innerHTML = [
          '<div class="odt-stage-card">',
          '  <div class="odt-stage-head"><span>1 · Comp IN</span><span class="badge">Linear ACEScg</span></div>',
          '  <div class="odt-stage-body"><i class="odt-swatch" style="background:' + sceneSw + '"></i>' +
          '    <div><code>' + esc(fmtRgb(res.compIn)) + '</code><small>' + esc(probe.desc) + ' (1.0 ≠ max)</small></div></div>',
          '</div>',
          '<div class="odt-arrow">→</div>',
          '<div class="odt-stage-card' + (res.clipped ? ' is-warn' : '') + '">',
          '  <div class="odt-stage-head"><span>2 · .cube Box IN</span>' + step2Badge + '</div>',
          '  <div class="odt-stage-body"><i class="odt-swatch" style="background:' + lutSw + '"></i>' +
          '    <div><code>' + esc(fmtRgb(res.lutIn)) + '</code><small>' +
          (wrapMode === 'shaper' ? 'Squeezed via ACEScct [0..1]' : 'Raw feed clamped at DOMAIN_MAX = 1.0') + '</small></div></div>',
          '</div>',
          '<div class="odt-arrow">→</div>',
          '<div class="odt-stage-card' + (warn ? ' is-warn' : '') + '">',
          '  <div class="odt-stage-head"><span>3 · Node OUT</span>' + step3Badge + '</div>',
          '  <div class="odt-stage-body"><i class="odt-swatch" style="background:' + compOutSw + '"></i>' +
          '    <div><code>' + esc(fmtRgb(res.compOut)) + '</code><small>' + esc(step3Note) + '</small></div></div>',
          '</div>',
          '<div class="odt-arrow">→</div>',
          '<div class="odt-stage-card">',
          '  <div class="odt-stage-head"><span>4 · Monitor</span><span class="badge">' + (spec.displayBaked ? 'Direct LUT' : 'RRT + sRGB') + '</span></div>',
          '  <div class="odt-stage-body"><i class="odt-swatch" style="background:' + viewSw + '"></i>' +
          '    <div><code>' + esc(fmtRgb(res.viewerOut)) + '</code><small>' +
          (spec.displayBaked ? '2383 LUT already holds screen curve' : 'Final Viewer display preview') + '</small></div></div>',
          '</div>'
        ].join('\n');

        // Live .cube file anatomy snippet read straight from CL.color.lut.table
        var tab = C.lut.table(presetId);
        var d = tab.data;
        var lines = [
          '<b># Real .cube text file structure (' + esc(spec.label) + ')</b>',
          'TITLE "' + esc(spec.id) + '"',
          'DOMAIN_MIN 0.0 0.0 0.0',
          'DOMAIN_MAX 1.0 1.0 1.0   <em># Notice! Values &gt; 1.0 cannot enter unless wrapped in Log first</em>',
          '<b>' + esc(spec.cubeHeader) + '</b>   # Total vertices: ' + (spec.dim === 1 ? tab.size : tab.size + '^3 = ' + (tab.size * tab.size * tab.size))
        ];
        if (spec.dim === 1) {
          [0, 8, 16, 24, 32].forEach(function (idx) {
            lines.push(fmtTriplet([d[idx * 3], d[idx * 3 + 1], d[idx * 3 + 2]]) + '   # vertex ' + idx + '/32 (in = ' + (idx / 32).toFixed(2) + ')');
          });
        } else {
          var bIdx = Math.round(blueSlice * (tab.size - 1));
          var samples = [
            { r: 0, g: 0, note: 'shadow vertex [0,0,' + bIdx + ']' },
            { r: 8, g: 8, note: 'mid vertex [8,8,' + bIdx + ']' },
            { r: 16, g: 16, note: 'ceiling vertex [16,16,' + bIdx + ']' }
          ];
          samples.forEach(function (s) {
            var base = ((bIdx * tab.size + s.g) * tab.size + s.r) * 3;
            lines.push(fmtTriplet([d[base], d[base + 1], d[base + 2]]) + '   # ' + s.note);
          });
        }
        fileEl.innerHTML = lines.join('\n');
      }

      function syncControls() {
        var spec = C.lut.byId(presetId);
        typeBtns.forEach(function (b) {
          var on = b.dataset.preset === presetId;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        wrapBtns.forEach(function (b) {
          var on = b.dataset.wrap === wrapMode;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        probeBtns.forEach(function (b) {
          b.classList.toggle('on', b.dataset.probe === probeId);
        });
        expEl.value = exposure;
        expVal.textContent = (exposure >= 0 ? '+' : '') + exposure.toFixed(1) + ' stops';
        blueEl.value = blueSlice;
        blueVal.textContent = blueSlice.toFixed(2);
        blueWrap.style.display = spec.dim === 3 ? '' : 'none';
        cubeTitle.textContent = spec.dim === 1
          ? '1D LUT curve inside [0..1] domain'
          : '3D LUT lattice warp (R × G slice at B = ' + blueSlice.toFixed(2) + ')';
      }

      function renderAll(sceneToo) {
        syncControls();
        renderHonestAndTrace();
        renderCubeViz();
        if (sceneToo !== false) renderScene();
      }

      typeBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          presetId = b.dataset.preset;
          renderAll(true);
        });
      });
      wrapBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          wrapMode = b.dataset.wrap;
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
        renderHonestAndTrace();
        renderCubeViz();
        if (!raf) {
          raf = requestAnimationFrame(function () {
            raf = null;
            renderScene();
          });
        }
      });
      blueEl.addEventListener('input', function () {
        blueSlice = parseFloat(blueEl.value);
        syncControls();
        renderHonestAndTrace();
        renderCubeViz();
      });

      view.querySelector('#lut-glossary').innerHTML = CL.ui.glossary([
        { term: 'DOMAIN [0.0 .. 1.0] Box', color: '#4cc2ff', desc: 'Every .cube LUT only stores values from 0.0 to 1.0; anything outside needs a Log Shaper first.' },
        { term: 'Dashed Grid / Identity', color: '#8fa2b3', dash: true, desc: 'Untouched neutral grid (output equals input). Farther warp = stronger creative color twist.' },
        { term: 'Probe Dot & Vector', color: '#ffb454', desc: 'Shows exactly where the active test pixel enters the box and bends (or hits the red >1.0 Clip Wall).' },
        { term: 'Red Overflow Wall (> 1.0)', color: '#ff6b6b', desc: 'Values above DOMAIN_MAX 1.0 slam here and lose all highlight detail unless wrapped in ACEScct log.' }
      ], 'Reading the .cube graph & lattice');

      view.querySelector('#lut-reset').addEventListener('click', function () {
        presetId = 'lmt_show';
        wrapMode = 'shaper';
        probeId = 'window';
        exposure = 0;
        blueSlice = 0.35;
        renderAll(true);
      });

      function onDeepLoad(e) {
        var d = e && e.detail;
        if (!d || d.modId !== 'lut') return;
        if (d.actionId === 'compare-1d-3d') {
          presetId = 'lmt_show'; wrapMode = 'shaper'; probeId = 'fire'; exposure = 0; blueSlice = 0.25;
        } else if (d.actionId === 'clip-vs-shaper') {
          presetId = 'lmt_show'; wrapMode = 'clip'; probeId = 'window'; exposure = 0.5; blueSlice = 0.35;
        } else if (d.actionId === 'show-2383') {
          presetId = 'kodak_2383'; wrapMode = 'shaper'; probeId = 'window'; exposure = 0; blueSlice = 0.35;
        } else {
          return;
        }
        renderAll(true);
        var topDemo = view.querySelector('#lut-demo');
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
