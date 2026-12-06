/* Color Lab — Module 9: Sensors */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var S = CL.sensor;
  var Z = CL.compression;

  var BW = 160, BH = 120;
  var IW = 480, IH = 270;
  var CW = 640, CH = 480;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function srgbByte(v) {
    return Math.round(C.srgb.encode(C.clamp(v, 0, 1)) * 255);
  }

  function makeBayerScene() {
    var data = new Float32Array(BW * BH * 3);
    var bars = [
      [0.9, 0.06, 0.06], [0.05, 0.8, 0.15], [0.06, 0.2, 0.9], [0.05, 0.8, 0.85],
      [0.85, 0.1, 0.8], [0.9, 0.85, 0.08], [0.92, 0.92, 0.92], [0.03, 0.03, 0.03]
    ].map(function (c) {
      return [C.srgb.decode(c[0]), C.srgb.decode(c[1]), C.srgb.decode(c[2])];
    });
    var red = C.srgb.decode(0.9), blue = C.srgb.decode(0.05);
    for (var y = 0; y < BH; y++) {
      for (var x = 0; x < BW; x++) {
        var nx = x / BW, ny = y / BH;
        var r = 0.025 + 0.24 * nx;
        var g = 0.030 + 0.19 * ny;
        var b = 0.040 + 0.15 * (1 - nx);
        var i = (y * BW + x) * 3;

        if (y < 16 || y > BH - 16) {
          var bar = Math.min(7, Math.floor(nx * 8));
          r = bars[bar][0]; g = bars[bar][1]; b = bars[bar][2];
        }

        var dx = x - 80, dy = y - 60;
        var rr = Math.hypot(dx, dy);
        if (rr < 40) {
          var v = Math.sin(Math.atan2(dy, dx) * 18) > 0 ? 0.82 : 0.004;
          r = g = b = v;
        }

        if (x > 116 && x < 140 && y > 20 && y < 100) {
          r = x < 128 ? red : blue;
          g = 0.004;
          b = x < 128 ? blue : red;
        }

        if (x > 18 && x < 58 && y > 88 && y < 110) {
          var s = ((x + y) % 4) < 2 ? 0.82 : 0.002;
          r = g = b = s;
        }

        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
    }
    return data;
  }

  function makeIsoScene() {
    var data = new Float32Array(IW * IH * 3);
    var palette = [
      [0.45, 0.32, 0.27], [0.70, 0.50, 0.40], [0.36, 0.48, 0.61], [0.35, 0.42, 0.26],
      [0.50, 0.48, 0.65], [0.39, 0.64, 0.57], [0.75, 0.44, 0.20], [0.29, 0.36, 0.60],
      [0.70, 0.33, 0.37], [0.36, 0.24, 0.42], [0.58, 0.68, 0.25], [0.80, 0.58, 0.20]
    ].map(function (c) {
      return [C.srgb.decode(c[0]), C.srgb.decode(c[1]), C.srgb.decode(c[2])];
    });

    var x0 = 0.05 * IW, x1 = 0.55 * IW, y0 = 0.14 * IH, y1 = 0.64 * IH;
    var cw = (x1 - x0) / 4, ch = (y1 - y0) / 3;

    for (var y = 0; y < IH; y++) {
      for (var x = 0; x < IW; x++) {
        var nx = x / IW, ny = y / IH;
        var L = 0.018 + 0.05 * ny;
        var r = L, g = L * 1.02, b = L * 1.08;

        if (x >= x0 && x < x1 && y >= y0 && y < y1) {
          var col = Math.floor((x - x0) / cw);
          var row = Math.floor((y - y0) / ch);
          var lx = (x - x0) - col * cw;
          var ly = (y - y0) - row * ch;
          if (lx > 2 && lx < cw - 2 && ly > 2 && ly < ch - 2) {
            var p = palette[(row * 4 + col) % palette.length];
            r = p[0] * 0.9; g = p[1] * 0.9; b = p[2] * 0.9;
          } else {
            r = g = b = 0.006;
          }
        }

        // bright window / highlight crop
        if (nx > 0.72 && nx < 0.92 && ny > 0.13 && ny < 0.38) {
          var frame = nx < 0.73 || nx > 0.91 || ny < 0.14 || ny > 0.37;
          if (frame) { r = g = b = 0.01; }
          else {
            var glow = 0.82 - 0.12 * Math.hypot((nx - 0.82) / 0.10, (ny - 0.255) / 0.13);
            r = glow * 1.0; g = glow * 0.94; b = glow * 0.82;
          }
        }

        // dark shadow patch / shadow crop
        if (nx > 0.80 && nx < 0.94 && ny > 0.64 && ny < 0.76) {
          r = 0.0018; g = 0.0016; b = 0.0020;
          if (((x + y) & 7) === 0) { r *= 1.6; g *= 1.6; b *= 1.6; }
        }

        // wide gray ramp, linear 0.0005..1.0
        if (ny > 0.82 && ny < 0.91 && nx > 0.05 && nx < 0.55) {
          var t = (nx - 0.05) / 0.50;
          var v = Math.pow(10, -3.3 + 3.3 * t);
          r = g = b = v;
        }

        var i = (y * IW + x) * 3;
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
      }
    }
    return data;
  }

  CL.widgets.sensor = {
    mount: function (view, mod) {
      var c = CL.lessons.content.sensor;

      var demo = [
        '<div class="demo panel sensor-bayer">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive · Bayer CFA</div><h2>How a Bayer sensor captures color (one channel per photosite)</h2></div>',
        '    <div class="segmented" id="bayer-view">',
        '      <button class="seg active" data-view="scene">Scene</button>',
        '      <button class="seg" data-view="mosaic">Bayer raw</button>',
        '      <button class="seg" data-view="demosaic">Demosaic</button>',
        '    </div>',
        '  </div>',
        '  <div class="sensor-layout">',
        '    <div class="canvas-wrap bayer-wrap"><canvas id="bayer-canvas"></canvas></div>',
        '    <div class="sensor-side">',
        '      <div class="panel-subtitle">RGGB Bayer CFA (Color Filter Array) mosaic</div>',
        '      <div class="cfa-grid"><span class="cfa r">R</span><span class="cfa g">G</span><span class="cfa g">G</span><span class="cfa b">B</span></div>',
        '      <div class="readout-note">Each light-sensing bucket (<b>photosite</b>) only counts raw photons; a microscopic color filter above it lets through just one channel in a repeating 2×2 <b>RGGB</b> grid (50% green, matching human luminance acuity, plus 25% red and 25% blue). <b>Demosaicing</b> interpolates the two missing color channels for every pixel from its neighbors.</div>',
        '      <label class="slider-label">Zoom <input type="range" id="bayer-zoom" min="1" max="4" step="1" value="1"><span id="bayer-zoom-val">1×</span></label>',
        '      <label class="select-label">Demosaic <select id="bayer-method"><option value="bilinear">Bilinear</option><option value="nearest">Nearest</option></select></label>',
        '      <div class="sensor-stat" id="bayer-stat"></div>',
        '    </div>',
        '  </div>',
        '</div>',
        '<div class="demo panel sensor-iso">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive · Exposure</div><h2>ISO is amplification gain, not higher sensor sensitivity</h2></div>',
        '    <button class="btn" id="iso-reset">Reset</button>',
        '  </div>',
        '  <div class="iso-controls">',
        '    <label class="slider-label">ISO <input type="range" id="iso-iso" min="0" max="7" step="1" value="0"><span id="iso-iso-val">100</span></label>',
        '    <label class="slider-label">Shutter <input type="range" id="iso-shutter" min="-7" max="0" step="0.5" value="0"><span id="iso-shutter-val">0.0 st</span></label>',
        '    <div class="iso-metrics" id="iso-metrics"></div>',
        '  </div>',
        '  <div class="iso-layout">',
        '    <div class="iso-main"><div class="canvas-wrap"><canvas id="iso-canvas"></canvas></div></div>',
        '    <div class="iso-crops">',
        '      <div class="crop"><div class="panel-subtitle">Shadow crop · 4×</div><canvas id="iso-shadow"></canvas></div>',
        '      <div class="crop"><div class="panel-subtitle">Highlight crop · 4×</div><canvas id="iso-highlight"></canvas></div>',
        '    </div>',
        '  </div>',
        '  <div class="canvas-wrap iso-ruler-wrap"><canvas id="iso-ruler"></canvas></div>',
        '  <div class="iso-note" id="iso-note"></div>',
        '  <div class="demo-note">With lens aperture fixed, raising <b>ISO</b> only applies electronic <b>gain</b> (amplification) to the sensor signal—it does not capture more photons. If you underexpose via faster shutter speed and raise ISO to match brightness, fewer photons arrive so photon <b>shot noise</b> worsens. The ruler shows usable <b>dynamic range</b> (in stops) between the noisy shadow <b>noise floor</b> and bright highlight <b>clipping</b>.</div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      // ---- Bayer ------------------------------------------------------------
      var bayerCanvas = view.querySelector('#bayer-canvas');
      var bayerCtx = bayerCanvas.getContext('2d');
      bayerCanvas.width = CW; bayerCanvas.height = CH;
      var bayerOff = document.createElement('canvas');
      bayerOff.width = BW; bayerOff.height = BH;
      var bayerOffCtx = bayerOff.getContext('2d');

      var scene = makeBayerScene();
      var mosaic = S.mosaic(scene, BW, BH);
      var bilinear = S.demosaicBilinear(mosaic, BW, BH);
      var nearest = S.demosaicNearest(mosaic, BW, BH);
      var bayerView = 'scene';
      var bayerMethod = 'bilinear';
      var bayerZoom = 1;

      var bayerButtons = Array.prototype.slice.call(view.querySelectorAll('#bayer-view .seg'));
      var bayerZoomEl = view.querySelector('#bayer-zoom');
      var bayerZoomVal = view.querySelector('#bayer-zoom-val');
      var bayerMethodEl = view.querySelector('#bayer-method');
      var bayerStat = view.querySelector('#bayer-stat');

      function bayerImageData() {
        if (bayerView === 'scene') return scene;
        if (bayerView === 'mosaic') return mosaic;
        return bayerMethod === 'bilinear' ? bilinear : nearest;
      }

      function drawBayer() {
        var data = bayerImageData();
        var img = bayerOffCtx.createImageData(BW, BH);
        for (var i = 0; i < BW * BH; i++) {
          img.data[i * 4] = srgbByte(data[i * 3]);
          img.data[i * 4 + 1] = srgbByte(data[i * 3 + 1]);
          img.data[i * 4 + 2] = srgbByte(data[i * 3 + 2]);
          img.data[i * 4 + 3] = 255;
        }
        bayerOffCtx.putImageData(img, 0, 0);

        var scale = 4 * bayerZoom;
        var sw = CW / scale;
        var sh = CH / scale;
        var sx = (BW - sw) / 2;
        var sy = (BH - sh) / 2;
        bayerCtx.imageSmoothingEnabled = false;
        bayerCtx.clearRect(0, 0, CW, CH);
        bayerCtx.drawImage(bayerOff, sx, sy, sw, sh, 0, 0, CW, CH);
        bayerZoomVal.textContent = bayerZoom + '×';
        bayerStat.innerHTML = '<span>160 × 120 photosites</span><b>RGGB</b>' +
          '<span>' + (bayerView === 'demosaic' ? (bayerMethod === 'bilinear' ? 'bilinear' : 'nearest') : bayerView) + '</span>';
      }

      bayerButtons.forEach(function (b) {
        b.addEventListener('click', function () {
          bayerView = b.dataset.view;
          bayerButtons.forEach(function (x) { x.classList.toggle('active', x === b); });
          drawBayer();
        });
      });
      bayerZoomEl.addEventListener('input', function () {
        bayerZoom = parseInt(bayerZoomEl.value, 10);
        drawBayer();
      });
      bayerMethodEl.addEventListener('change', function () {
        bayerMethod = bayerMethodEl.value;
        drawBayer();
      });

      // ---- ISO --------------------------------------------------------------
      var isoCanvas = view.querySelector('#iso-canvas');
      var isoCtx = isoCanvas.getContext('2d');
      isoCanvas.width = IW; isoCanvas.height = IH;
      var isoImg = isoCtx.createImageData(IW, IH);
      var isoScene = makeIsoScene();
      var isoValues = [100, 200, 400, 800, 1600, 3200, 6400, 12800];

      var shadowCtx = view.querySelector('#iso-shadow').getContext('2d');
      var highlightCtx = view.querySelector('#iso-highlight').getContext('2d');
      var shadowCanvas = view.querySelector('#iso-shadow');
      var highlightCanvas = view.querySelector('#iso-highlight');
      shadowCanvas.width = 160; shadowCanvas.height = 120;
      highlightCanvas.width = 160; highlightCanvas.height = 120;

      var ruler = view.querySelector('#iso-ruler');
      var rulerCtx = ruler.getContext('2d');
      ruler.width = 640; ruler.height = 90;

      var isoIndex = 0;
      var shutterStops = 0;
      var isoEl = view.querySelector('#iso-iso');
      var shutterEl = view.querySelector('#iso-shutter');
      var isoVal = view.querySelector('#iso-iso-val');
      var shutterVal = view.querySelector('#iso-shutter-val');
      var metricsEl = view.querySelector('#iso-metrics');
      var noteEl = view.querySelector('#iso-note');
      var isoDirty = false;
      var isoRaf = null;

      function randn(x, y, c) {
        var u1 = Math.max(1e-6, Z.hash(x, y, c * 2 + 1));
        var u2 = Z.hash(x, y, c * 2 + 2);
        return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      }

      function drawIso() {
        var isoValue = isoValues[isoIndex];
        var data = isoImg.data;
        for (var p = 0; p < IW * IH; p++) {
          var x = p % IW, y = Math.floor(p / IW);
          for (var c = 0; c < 3; c++) {
            var L = isoScene[p * 3 + c];
            var sig = S.iso.signalCode(L, isoValue, shutterStops);
            var sigma = S.iso.noiseSigma(L, isoValue, shutterStops);
            var code = C.clamp(sig + randn(x, y, c) * sigma, 0, 1);
            data[p * 4 + c] = srgbByte(code);
          }
          data[p * 4 + 3] = 255;
        }
        isoCtx.putImageData(isoImg, 0, 0);

        shadowCtx.imageSmoothingEnabled = false;
        shadowCtx.drawImage(isoCanvas, 0.82 * IW, 0.66 * IH, 40, 30, 0, 0, 160, 120);
        highlightCtx.imageSmoothingEnabled = false;
        highlightCtx.drawImage(isoCanvas, 0.78 * IW, 0.17 * IH, 40, 30, 0, 0, 160, 120);

        var clip = S.iso.clipStops(isoValue, shutterStops);
        var floor = S.iso.floorStops(isoValue, shutterStops);
        var dr = S.iso.drStops(isoValue);
        var mid = S.iso.midGrayCode(isoValue, shutterStops);

        metricsEl.innerHTML =
          '<span>gain <b>' + (isoValue / 100).toFixed(0) + '×</b></span>' +
          '<span>DR <b>' + dr.toFixed(1) + ' st</b></span>' +
          '<span>clip <b>' + (clip >= 0 ? '+' : '') + clip.toFixed(1) + ' st</b></span>' +
          '<span>floor <b>' + floor.toFixed(1) + ' st</b></span>';

        noteEl.innerHTML = mid > 1
          ? '<span class="badge warn">18% middle gray clips at this gain</span> Even neutral gray hits the white ceiling. Reduce ISO or speed up the shutter to keep tones inside the sensor range.'
          : (isoValue > 100 && shutterStops < 0
            ? 'You traded real light (shutter stops) for electronic ISO gain: brightness returned, but fewer photons hit the sensor so the shadow noise floor stayed elevated.'
            : (isoValue === 100 ? 'Base ISO (1× native gain): captures the cleanest shadows and maximum highlight headroom per photosite.' : 'Electronic gain is raised: the preview brightens, while bright-end highlight headroom above middle gray compresses and clips sooner.'));

        drawRuler(clip, floor, dr, isoValue, shutterStops);
        isoVal.textContent = String(isoValue);
        shutterVal.textContent = shutterStops.toFixed(1) + ' st';
      }

      function drawRuler(clip, floor, dr, isoValue, shutterStops) {
        var x0 = 30, x1 = 610, y = 54;
        var minS = -14, maxS = 4;
        function sx(s) { return x0 + ((C.clamp(s, minS, maxS) - minS) / (maxS - minS)) * (x1 - x0); }

        rulerCtx.clearRect(0, 0, 640, 90);
        rulerCtx.fillStyle = 'rgba(255,255,255,0.02)';
        rulerCtx.fillRect(0, 0, 640, 90);
        rulerCtx.strokeStyle = 'rgba(255,255,255,0.08)';
        rulerCtx.strokeRect(0.5, 0.5, 639, 89);

        rulerCtx.font = '9px "Cascadia Code", Consolas, monospace';
        rulerCtx.fillStyle = 'rgba(143,162,179,0.8)';
        rulerCtx.textAlign = 'center';
        for (var s = -14; s <= 4; s += 2) {
          var px = sx(s);
          rulerCtx.fillText((s > 0 ? '+' : '') + s, px, 18);
          rulerCtx.strokeStyle = 'rgba(255,255,255,0.05)';
          rulerCtx.beginPath();
          rulerCtx.moveTo(px, 26); rulerCtx.lineTo(px, 66); rulerCtx.stroke();
        }

        var left = sx(Math.max(floor, minS));
        var right = sx(Math.min(clip, maxS));
        if (right > left) {
          rulerCtx.fillStyle = 'rgba(87,217,163,0.32)';
          rulerCtx.fillRect(left, y - 8, right - left, 16);
          rulerCtx.strokeStyle = 'rgba(87,217,163,0.8)';
          rulerCtx.strokeRect(left, y - 8, right - left, 16);
        }

        var zero = sx(0);
        rulerCtx.strokeStyle = 'rgba(76,194,255,0.8)';
        rulerCtx.setLineDash([2, 3]);
        rulerCtx.beginPath();
        rulerCtx.moveTo(zero, 30); rulerCtx.lineTo(zero, 70); rulerCtx.stroke();
        rulerCtx.setLineDash([]);
        rulerCtx.fillStyle = '#4cc2ff';
        rulerCtx.fillText('18%', zero, 82);

        rulerCtx.fillStyle = '#ffb454';
        rulerCtx.textAlign = 'left';
        rulerCtx.fillText('noise floor ' + floor.toFixed(1), left + 4, 36);
        rulerCtx.fillStyle = '#e9f1f8';
        rulerCtx.textAlign = 'right';
        rulerCtx.fillText('clip ' + (clip >= 0 ? '+' : '') + clip.toFixed(1), right - 4, 36);
        rulerCtx.textAlign = 'right';
        rulerCtx.fillStyle = 'rgba(143,162,179,0.8)';
        rulerCtx.fillText('DR ' + dr.toFixed(1) + ' stops', 625, 82);
      }

      function isoSchedule() {
        if (isoDirty) return;
        isoDirty = true;
        isoRaf = requestAnimationFrame(function () {
          isoDirty = false;
          drawIso();
        });
      }

      isoEl.addEventListener('input', function () {
        isoIndex = parseInt(isoEl.value, 10);
        isoVal.textContent = String(isoValues[isoIndex]);
        isoSchedule();
      });
      shutterEl.addEventListener('input', function () {
        shutterStops = parseFloat(shutterEl.value);
        shutterVal.textContent = shutterStops.toFixed(1) + ' st';
        isoSchedule();
      });
      view.querySelector('#iso-reset').addEventListener('click', function () {
        isoIndex = 0; shutterStops = 0;
        isoEl.value = 0; shutterEl.value = 0;
        isoVal.textContent = '100'; shutterVal.textContent = '0.0 st';
        drawIso();
      });

      drawBayer();
      drawIso();

      return function cleanup() {
        if (isoRaf) cancelAnimationFrame(isoRaf);
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
