/* Color Lab — Module 5: The Two Axes */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var W = 320;
  var H = 180;

  var TF = { linear: C.linear, logc4: C.tf.logc4 };
  var CELLS = [
    {
      tf: 'linear', space: 'rec709', label: 'Linear × Rec.709',
      idtTag: 'Nuke Read IDT: Linear Rec.709',
      axis1: 'None (already Linear)',
      axis2: 'Rec.709 (D65) → AP1 (D60)'
    },
    {
      tf: 'linear', space: 'ap1', label: 'Linear × AP1',
      idtTag: 'Nuke Read IDT: ACES - ACEScg',
      axis1: 'None (already Linear)',
      axis2: 'None (already AP1)'
    },
    {
      tf: 'logc4', space: 'rec709', label: 'LogC4 × Rec.709',
      idtTag: 'Log curve in narrow Rec.709',
      axis1: 'LogC4 → Linear',
      axis2: 'Rec.709 (D65) → AP1 (D60)'
    },
    {
      tf: 'logc4', space: 'ap1', label: 'LogC4 × AP1',
      idtTag: 'ARRI LogC4 · Wide Gamut (IDT)',
      axis1: 'LogC4 → Linear',
      axis2: 'Already AP1 (camera gamut)'
    }
  ];

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function smoothstep(a, b, x) {
    var t = C.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function srgbToAP1(c) {
    return C.convert([
      C.srgb.decode(c[0]),
      C.srgb.decode(c[1]),
      C.srgb.decode(c[2])
    ], 'rec709', 'ap1');
  }

  // -------------------------------------------------------------------------
  // Scenes (AP1 scene-linear)
  // -------------------------------------------------------------------------
  function makeChart(w, h) {
    var data = new Float32Array(w * h * 3);
    var palette = [
      [0.45, 0.32, 0.27], [0.76, 0.58, 0.49], [0.36, 0.48, 0.61], [0.35, 0.42, 0.26],
      [0.51, 0.48, 0.65], [0.39, 0.74, 0.67], [0.85, 0.48, 0.20], [0.29, 0.36, 0.64],
      [0.76, 0.33, 0.37], [0.36, 0.24, 0.42], [0.62, 0.73, 0.25], [0.90, 0.64, 0.19],
      [0.20, 0.25, 0.30], [0.50, 0.50, 0.50], [0.70, 0.70, 0.70], [0.85, 0.85, 0.85],
      [0.25, 0.55, 0.45], [0.55, 0.30, 0.55], [0.80, 0.40, 0.55], [0.30, 0.55, 0.80],
      [0.65, 0.55, 0.35], [0.40, 0.65, 0.35], [0.55, 0.35, 0.25], [0.75, 0.75, 0.65]
    ].map(srgbToAP1);

    var bg = [0.015, 0.018, 0.022];
    var gap = [0.006, 0.007, 0.009];
    var x0 = 0.06 * w, x1 = 0.94 * w;
    var y0 = 0.10 * h, y1 = 0.70 * h;
    var cw = (x1 - x0) / 6, ch = (y1 - y0) / 4;

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var ap1 = bg;
        if (x >= x0 && x < x1 && y >= y0 && y < y1) {
          var col = Math.floor((x - x0) / cw);
          var row = Math.floor((y - y0) / ch);
          var lx = (x - x0) - col * cw;
          var ly = (y - y0) - row * ch;
          ap1 = (lx < 2 || lx > cw - 2 || ly < 2 || ly > ch - 2)
            ? gap
            : palette[(row * 6 + col) % palette.length];
        } else if (y > 0.80 * h && y < 0.92 * h && x > x0 && x < x1) {
          var t = (x - x0) / (x1 - x0);
          var v = 0.02 + 0.80 * t;
          ap1 = [v, v, v];
        }
        var i = (y * w + x) * 3;
        data[i] = ap1[0];
        data[i + 1] = ap1[1];
        data[i + 2] = ap1[2];
      }
    }
    return data;
  }

  function makeEmitter(w, h) {
    var data = new Float32Array(w * h * 3);
    var patchColors = [
      { x: 0.07, y: 0.16, w: 0.12, h: 0.16, srgb: [0.45, 0.45, 0.45] },
      { x: 0.23, y: 0.16, w: 0.12, h: 0.16, srgb: [0.70, 0.45, 0.35] },
      { x: 0.07, y: 0.38, w: 0.12, h: 0.16, srgb: [0.20, 0.55, 0.25] },
      { x: 0.23, y: 0.38, w: 0.12, h: 0.16, srgb: [0.20, 0.35, 0.65] }
    ].map(function (p) {
      return { x: p.x, y: p.y, w: p.w, h: p.h, ap1: srgbToAP1(p.srgb) };
    });

    var cx = 0.66 * w;
    var cy = 0.42 * h;
    var r = 0.17 * h;

    for (var y = 0; y < h; y++) {
      var ny = y / h;
      for (var x = 0; x < w; x++) {
        var nx = x / w;
        var bg = [
          0.010 + 0.018 * ny,
          0.014 + 0.022 * ny,
          0.024 + 0.035 * ny
        ];
        var ap1 = bg;

        for (var p = 0; p < patchColors.length; p++) {
          var q = patchColors[p];
          var px0 = q.x * w, px1 = (q.x + q.w) * w;
          var py0 = q.y * h, py1 = (q.y + q.h) * h;
          if (x >= px0 + 2 && x < px1 - 2 && y >= py0 + 2 && y < py1 - 2) {
            ap1 = q.ap1;
            break;
          }
        }

        if (ny > 0.80 && ny < 0.90 && nx > 0.06 && nx < 0.94) {
          var t = (nx - 0.06) / 0.88;
          var v = 0.02 + 0.98 * t;
          ap1 = [v, v, v];
        }

        var dx = (x - cx) / r;
        var dy = (y - cy) / r;
        var d = Math.hypot(dx, dy);
        if (d < 1) {
          var edge = smoothstep(0.82, 1.0, d);
          ap1 = [
            1 * (1 - edge) + ap1[0] * edge,
            0 * (1 - edge) + ap1[1] * edge,
            0 * (1 - edge) + ap1[2] * edge
          ];
        }

        var i = (y * w + x) * 3;
        data[i] = ap1[0];
        data[i + 1] = ap1[1];
        data[i + 2] = ap1[2];
      }
    }
    return data;
  }

  // -------------------------------------------------------------------------
  // Container encode / decode
  // -------------------------------------------------------------------------
  function encodeScene(scene, tf, spaceId) {
    var n = W * H;
    var codes = new Float32Array(n * 3);
    var maxScene = tf.decode(1);
    var gamutCount = 0;
    var codeCount = 0;
    var maxErr = 0;

    for (var i = 0; i < n; i++) {
      var ap1 = [scene[i * 3], scene[i * 3 + 1], scene[i * 3 + 2]];
      var target = C.convert(ap1, 'ap1', spaceId);
      var gamut = false;
      var codeCut = false;
      for (var k = 0; k < 3; k++) {
        if (target[k] < -1e-7) gamut = true;
        if (target[k] > maxScene + 1e-7) codeCut = true;
      }
      if (gamut) gamutCount++;
      if (codeCut) codeCount++;

      var clipped = [
        C.clamp(target[0], 0, maxScene),
        C.clamp(target[1], 0, maxScene),
        C.clamp(target[2], 0, maxScene)
      ];
      var code = [
        C.clamp(tf.encode(clipped[0]), 0, 1),
        C.clamp(tf.encode(clipped[1]), 0, 1),
        C.clamp(tf.encode(clipped[2]), 0, 1)
      ];
      codes[i * 3] = code[0];
      codes[i * 3 + 1] = code[1];
      codes[i * 3 + 2] = code[2];

      var back = C.convert([
        tf.decode(code[0]),
        tf.decode(code[1]),
        tf.decode(code[2])
      ], spaceId, 'ap1');
      var err = Math.max(
        Math.abs(back[0] - ap1[0]),
        Math.abs(back[1] - ap1[1]),
        Math.abs(back[2] - ap1[2])
      );
      if (err > maxErr) maxErr = err;
    }

    return {
      codes: codes,
      gamutPct: (gamutCount / n) * 100,
      codePct: (codeCount / n) * 100,
      maxErr: maxErr
    };
  }

  // -------------------------------------------------------------------------
  // Widget
  // -------------------------------------------------------------------------
  CL.widgets['two-axes'] = {
    mount: function (view, mod) {
      var c = CL.lessons.content['two-axes'];

      var demo = [
        '<div class="demo panel twoaxes-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive</div><h2>Same scene, four containers</h2></div>',
        '    <div class="demo-controls">',
        '      <div class="segmented" id="axes-scene" role="tablist" aria-label="Source scene">',
        '        <button class="seg active" data-scene="chart" role="tab" aria-selected="true">In-gamut chart</button>',
        '        <button class="seg" data-scene="emitter" role="tab" aria-selected="false">Saturated emitter</button>',
        '      </div>',
        '      <div class="segmented" id="axes-view" role="tablist" aria-label="Viewport mode">',
        '        <button class="seg active" data-view="raw" role="tab" aria-selected="true">Raw buffer</button>',
        '        <button class="seg" data-view="proper" role="tab" aria-selected="false">Apply display transform</button>',
        '      </div>',
        '      <label class="mini-select" id="axes-transform-wrap" hidden>View <select id="axes-transform"><option value="none">Colorimetric</option><option value="aces">ACES Hill</option></select></label>',
        '    </div>',
        '  </div>',
        '  <div class="axes-status warn" id="axes-status"></div>',
        '  <div class="axis-grid" id="axis-grid"></div>',
        '  <div class="axis-caption">Left-to-right changes the gamut triangle (Rec.709 vs. wide AP1). Top-to-bottom changes the brightness curve (Linear vs. LogC4). Together, these two axes define every OCIO / Nuke Read IDT.</div>',
        '  <div class="axis-detail" id="axis-detail"></div>',
        '  <div class="demo-note"><b>Bridge to Module 06 (IDT):</b> Every container has two axes, so an OCIO / Nuke <b>Read IDT</b> simply undoes both axes (<b>Axis 1: Transfer curve → Linear</b> + <b>Axis 2: Gamut matrix → ACEScg</b>). Notice the top row (<code>Linear × Rec.709</code> &amp; <code>Linear × AP1</code>) has <b>no Log curve</b>—not every IDT starts from Log! Meanwhile, the glowing emitter uses vivid AP1 red: storing it in narrow Rec.709 clips negative channels to zero before decoding.</div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var grid = view.querySelector('#axis-grid');
      var sceneButtons = Array.prototype.slice.call(view.querySelectorAll('#axes-scene .seg'));
      var viewButtons = Array.prototype.slice.call(view.querySelectorAll('#axes-view .seg'));
      var transformWrap = view.querySelector('#axes-transform-wrap');
      var transformEl = view.querySelector('#axes-transform');
      var statusEl = view.querySelector('#axes-status');
      var detailEl = view.querySelector('#axis-detail');

      var sceneMode = 'chart';
      var viewMode = 'raw';
      var viewTransform = 'none';
      var selected = 3;
      var cache = {};
      var images = [];

      CELLS.forEach(function (cell, i) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'axis-cell' + (i === selected ? ' selected' : '');
        btn.dataset.cell = i;
        btn.innerHTML = '<div class="axis-cell-canvas"><canvas></canvas></div>' +
          '<div class="axis-cell-label"><span>' + esc(cell.label) + '</span>' +
          '<span class="badge" id="axis-badge-' + i + '"></span></div>';
        var canvas = btn.querySelector('canvas');
        canvas.width = W;
        canvas.height = H;
        var ctx = canvas.getContext('2d');
        images[i] = { canvas: canvas, ctx: ctx, img: ctx.createImageData(W, H) };
        btn.addEventListener('click', function () {
          selected = i;
          updateSelection();
          updateDetail();
        });
        grid.appendChild(btn);
      });

      function getEncoded(name) {
        if (!cache[name]) {
          var scene = name === 'chart' ? makeChart(W, H) : makeEmitter(W, H);
          cache[name] = CELLS.map(function (cell) {
            return encodeScene(scene, TF[cell.tf], cell.space);
          });
        }
        return cache[name];
      }

      function renderCell(i) {
        var cell = CELLS[i];
        var enc = getEncoded(sceneMode)[i];
        var img = images[i].img;
        var data = img.data;
        var n = W * H;

        if (viewMode === 'raw') {
          for (var p = 0; p < n; p++) {
            data[p * 4] = Math.round(C.clamp(enc.codes[p * 3], 0, 1) * 255);
            data[p * 4 + 1] = Math.round(C.clamp(enc.codes[p * 3 + 1], 0, 1) * 255);
            data[p * 4 + 2] = Math.round(C.clamp(enc.codes[p * 3 + 2], 0, 1) * 255);
            data[p * 4 + 3] = 255;
          }
        } else {
          var tf = TF[cell.tf];
          for (var q = 0; q < n; q++) {
            var target = [
              tf.decode(enc.codes[q * 3]),
              tf.decode(enc.codes[q * 3 + 1]),
              tf.decode(enc.codes[q * 3 + 2])
            ];
            var ap1 = C.convert(target, cell.space, 'ap1');
            var display;
            if (viewTransform === 'aces') {
              display = C.gamutMapSRGBImage(C.hill.aces(ap1, true)).rgb;
            } else {
              display = C.gamutMapSRGBImage(C.convert(ap1, 'ap1', 'rec709')).rgb;
            }
            data[q * 4] = Math.round(C.srgb.encode(C.clamp(display[0], 0, 1)) * 255);
            data[q * 4 + 1] = Math.round(C.srgb.encode(C.clamp(display[1], 0, 1)) * 255);
            data[q * 4 + 2] = Math.round(C.srgb.encode(C.clamp(display[2], 0, 1)) * 255);
            data[q * 4 + 3] = 255;
          }
        }
        images[i].ctx.putImageData(img, 0, 0);
      }

      function updateBadges() {
        var enc = getEncoded(sceneMode);
        CELLS.forEach(function (cell, i) {
          var clip = Math.max(enc[i].gamutPct, enc[i].codePct);
          var badge = view.querySelector('#axis-badge-' + i);
          badge.textContent = clip > 0.05 ? 'clip ' + clip.toFixed(0) + '%' : 'clean';
          badge.className = 'badge ' + (clip > 0.05 ? 'warn' : 'ok');
        });
      }

      function updateSelection() {
        Array.prototype.forEach.call(grid.querySelectorAll('.axis-cell'), function (btn, i) {
          btn.classList.toggle('selected', i === selected);
        });
      }

      function updateStatus() {
        var enc = getEncoded(sceneMode);
        if (viewMode === 'raw') {
          statusEl.className = 'axes-status warn';
          statusEl.innerHTML = '<b>RAW BUFFER (NO CONVERSION)</b> · file numbers go straight to your sRGB screen without decoding their transfer curve or primaries.';
          return;
        }
        var maxErr = Math.max.apply(null, enc.map(function (e) { return e.maxErr; }));
        var maxClip = Math.max.apply(null, enc.map(function (e) { return Math.max(e.gamutPct, e.codePct); }));
        if (sceneMode === 'chart') {
          statusEl.className = 'axes-status ok';
          statusEl.innerHTML = '<b>COLOR-MANAGED VIEW</b> · all four containers decode back to the exact same scene (max difference ' + maxErr.toExponential(1) + ').';
        } else {
          statusEl.className = 'axes-status ' + (maxClip > 0.05 ? 'warn' : 'ok');
          statusEl.innerHTML = '<b>COLOR-MANAGED VIEW</b> · ' +
            (maxClip > 0.05
              ? 'narrow Rec.709 clipped ' + maxClip.toFixed(1) + '% of the vivid emitter; wide AP1 preserved it.'
              : 'all containers preserved the emitter.');
        }
      }

      function updateDetail() {
        var cell = CELLS[selected];
        var enc = getEncoded(sceneMode)[selected];
        var clip = Math.max(enc.gamutPct, enc.codePct);
        var chain = viewMode === 'raw'
          ? '<span class="chain-chip warn">code values</span><span class="chain-arrow">→</span><span class="chain-chip">sRGB display</span><span class="chain-chip warn">IDT skipped (no decode · no matrix)</span>'
          : '<span class="chain-chip">IDT 1 · ' + esc(cell.axis1) + '</span>' +
            '<span class="chain-arrow">→</span><span class="chain-chip">IDT 2 · ' + esc(cell.axis2) + '</span>' +
            '<span class="chain-arrow">→</span><span class="chain-chip">' +
            (viewTransform === 'aces' ? 'View · Hill RRT+ODT' : 'View · sRGB gamut map + encode') + '</span>';

        var msg;
        if (viewMode === 'raw') {
          msg = esc(cell.idtTag) + ' — in Raw mode no IDT runs, so the exact same scene looks totally different in each box depending on which curve & gamut hold the pixels.';
        } else if (sceneMode === 'chart') {
          msg = esc(cell.idtTag) + ' — decoding both axes (the <b>IDT</b> job in Module 06) lands all four boxes on the exact same ACEScg (AP1) scene. Notice the top Linear boxes skip Log un-bending completely.';
        } else {
          msg = clip > 0.05
            ? esc(cell.idtTag) + ' — the IDT decodes accurately, yet this container already clipped vivid emitters because Rec.709 cannot hold AP1 red without negative channels.'
            : esc(cell.idtTag) + ' — wide AP1 primaries keep the vivid emitter intact before the IDT unwinds ' + (cell.tf === 'logc4' ? 'LogC4' : 'linear') + ' back into working space.';
        }

        detailEl.innerHTML =
          '<div class="axis-detail-head"><div class="chain">' + chain + '</div>' +
          '<span class="badge ' + (clip > 0.05 ? 'warn' : 'ok') + '">' + (clip > 0.05 ? 'clipped' : 'clean') + '</span></div>' +
          '<div class="axis-stats">' +
          '<div class="metric"><span>gamut clip</span><b>' + enc.gamutPct.toFixed(2) + '%</b></div>' +
          '<div class="metric"><span>code clip</span><b>' + enc.codePct.toFixed(2) + '%</b></div>' +
          '<div class="metric"><span>decoded AP1 error</span><b>' + enc.maxErr.toExponential(1) + '</b></div>' +
          '</div><p>' + msg + '</p>';
      }

      function renderAll() {
        CELLS.forEach(function (cell, i) { renderCell(i); });
        updateBadges();
        updateSelection();
        updateStatus();
        updateDetail();
      }

      sceneButtons.forEach(function (b) {
        b.addEventListener('click', function () {
          sceneMode = b.dataset.scene;
          sceneButtons.forEach(function (x) {
            var on = x === b;
            x.classList.toggle('active', on);
            x.setAttribute('aria-selected', on ? 'true' : 'false');
          });
          renderAll();
        });
      });

      viewButtons.forEach(function (b) {
        b.addEventListener('click', function () {
          viewMode = b.dataset.view;
          viewButtons.forEach(function (x) {
            var on = x === b;
            x.classList.toggle('active', on);
            x.setAttribute('aria-selected', on ? 'true' : 'false');
          });
          transformWrap.hidden = viewMode !== 'proper';
          renderAll();
        });
      });

      transformEl.addEventListener('change', function () {
        viewTransform = transformEl.value;
        if (viewMode === 'proper') renderAll();
      });

      renderAll();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
