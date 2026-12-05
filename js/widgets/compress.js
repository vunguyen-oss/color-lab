/* Color Lab — Module 10: Compression */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var Z = CL.compression;

  var BW = 640, BH = 240;
  var CW = 480, CH = 270;
  var DW = 640, DH = 360;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function makeGradient(w, h) {
    var data = new Uint8ClampedArray(w * h * 3);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var nx = x / w, ny = y / h;
        var t = 0.55 * nx + 0.45 * ny;
        var d = Math.hypot((nx - 0.72) * 1.4, (ny - 0.30));
        var glow = Math.exp(-d * d * 4) * 18;
        var i = (y * w + x) * 3;
        data[i] = Math.max(0, Math.min(255, 18 + 200 * t + glow));
        data[i + 1] = Math.max(0, Math.min(255, 26 + 158 * t * t + glow * 0.7));
        data[i + 2] = Math.max(0, Math.min(255, 48 + 130 * (1 - t) + glow * 0.4));
      }
    }
    return data;
  }

  function makeChromaSource(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    ctx.fillStyle = 'rgb(120,120,120)';
    ctx.fillRect(0, 0, w, h);

    var bars = ['#e02020', '#20c040', '#2040d0', '#20c0c0', '#d020c0', '#e0d020'];
    for (var i = 0; i < bars.length; i++) {
      ctx.fillStyle = bars[i];
      ctx.fillRect(i * (w / 6), 0, w / 6, 62);
    }

    for (var y = 72; y < 170; y += 8) {
      for (var x = 0; x < w; x += 8) {
        ctx.fillStyle = ((x / 8 + y / 8) | 0) % 2 ? '#e02020' : '#2040d0';
        ctx.fillRect(x, y, 8, 8);
      }
    }

    ctx.fillStyle = 'rgb(120,120,120)';
    ctx.fillRect(0, 178, w, h - 178);
    ctx.fillStyle = '#e02020';
    ctx.font = 'bold 54px "Segoe UI", sans-serif';
    ctx.fillText('CHROMA', 24, 248);
    ctx.fillStyle = '#2040d0';
    ctx.fillText('4:2:0', 300, 248);

    return ctx.getImageData(0, 0, w, h);
  }

  function blockEdge() {
    var b = new Float64Array(64);
    for (var y = 0; y < 8; y++) {
      for (var x = 0; x < 8; x++) {
        b[y * 8 + x] = x * 0.9 + y * 1.1 > 8.2 ? 0.9 : 0.1;
      }
    }
    return b;
  }

  function blockChecker() {
    var b = new Float64Array(64);
    for (var y = 0; y < 8; y++) {
      for (var x = 0; x < 8; x++) {
        b[y * 8 + x] = ((x + y) & 1) ? 0.85 : 0.15;
      }
    }
    return b;
  }

  var CODECS = {
    delivery: {
      job: 'Web / broadcast delivery',
      codec: 'H.264 / H.265',
      chroma: '4:2:0',
      bits: '8–10 bit',
      note: 'Small and everywhere. Great for viewing, bad for another round of grading or keying.'
    },
    intermediate: {
      job: 'Editorial intermediate',
      codec: 'ProRes 422 HQ / DNxHR HQX',
      chroma: '4:2:2',
      bits: '10 bit',
      note: 'Fast to decode, modest size, enough headroom for cuts and a mild grade.'
    },
    vfx: {
      job: 'VFX / compositing plate',
      codec: 'ProRes 4444 XQ / EXR',
      chroma: '4:4:4',
      bits: '12–16 bit',
      note: 'Keeps the color detail and the highlight headroom a key or a glow needs.'
    },
    archive: {
      job: 'Archive / master',
      codec: 'EXR (ZIP/PIZ) / FFV1',
      chroma: '4:4:4',
      bits: '16–32 bit',
      note: 'Lossless or near-lossless. The cost is storage and decode time, not image quality.'
    }
  };

  CL.widgets.compress = {
    mount: function (view, mod) {
      var c = CL.lessons.content.compress;

      var demo = [
        '<div class="demo panel comp-bit">',
        '  <div class="demo-head"><div><div class="label">Interactive · Bit depth</div><h2>Bit depth is a budget</h2></div><button class="btn" id="bit-reset">Reset</button></div>',
        '  <div class="comp-controls">',
        '    <label class="slider-label">Bits <input type="range" id="bit-bits" min="4" max="12" step="1" value="8"><span id="bit-bits-val">8</span></label>',
        '    <label class="switch"><input type="checkbox" id="bit-dither"><span class="switch-track"></span><span>Dither</span></label>',
        '  </div>',
        '  <div class="canvas-wrap"><canvas id="bit-canvas"></canvas></div>',
        '  <div class="comp-note" id="bit-note"></div>',
        '</div>',
        '<div class="demo panel comp-chroma">',
        '  <div class="demo-head"><div><div class="label">Interactive · Chroma</div><h2>Chroma is cheaper than luma</h2></div>',
        '    <div class="segmented" id="chr-mode">',
        '      <button class="seg active" data-mode="444">4:4:4</button>',
        '      <button class="seg" data-mode="422">4:2:2</button>',
        '      <button class="seg" data-mode="420">4:2:0</button>',
        '    </div>',
        '  </div>',
        '  <div class="comp-controls">',
        '    <label class="slider-label">Zoom <input type="range" id="chr-zoom" min="1" max="3" step="1" value="1"><span id="chr-zoom-val">1×</span></label>',
        '    <label class="switch"><input type="checkbox" id="chr-luma"><span class="switch-track"></span><span>Luma only</span></label>',
        '  </div>',
        '  <div class="canvas-wrap"><canvas id="chr-canvas"></canvas></div>',
        '  <div class="comp-note" id="chr-note"></div>',
        '</div>',
        '<div class="demo panel comp-dct">',
        '  <div class="demo-head"><div><div class="label">Interactive · DCT</div><h2>One 8×8 block, 64 numbers</h2></div>',
        '    <label class="select-label">Block <select id="dct-block"><option value="edge">Diagonal edge</option><option value="checker">Checkerboard</option></select></label>',
        '  </div>',
        '  <div class="comp-controls">',
        '    <label class="slider-label">Quality <input type="range" id="dct-quality" min="5" max="100" step="1" value="30"><span id="dct-quality-val">30</span></label>',
        '    <span class="dct-keep" id="dct-keep"></span>',
        '  </div>',
        '  <div class="dct-grid">',
        '    <div class="dct-panel"><div class="panel-subtitle">Original</div><canvas id="dct-original"></canvas></div>',
        '    <div class="dct-panel"><div class="panel-subtitle">Reconstructed</div><canvas id="dct-recon"></canvas></div>',
        '    <div class="dct-panel"><div class="panel-subtitle">Coefficients</div><canvas id="dct-coef"></canvas></div>',
        '  </div>',
        '  <div class="comp-note" id="dct-note"></div>',
        '</div>',
        '<div class="demo panel comp-codec">',
        '  <div class="demo-head"><div><div class="label">Interactive · Codec</div><h2>Pick the job, not the codec</h2></div>',
        '    <label class="select-label">Job <select id="codec-job"><option value="delivery">Web / broadcast delivery</option><option value="intermediate">Editorial intermediate</option><option value="vfx">VFX / compositing plate</option><option value="archive">Archive / master</option></select></label>',
        '  </div>',
        '  <div class="codec-card" id="codec-card"></div>',
        '  <div class="comp-note">A codec is a set of trade-offs, not a quality ranking. Match it to the next operation the file has to survive.</div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      // ---- Bit depth --------------------------------------------------------
      var bitCanvas = view.querySelector('#bit-canvas');
      var bitCtx = bitCanvas.getContext('2d');
      bitCanvas.width = BW; bitCanvas.height = BH;
      var bitImg = bitCtx.createImageData(BW, BH);
      var gradient = makeGradient(BW, BH);
      var bitEl = view.querySelector('#bit-bits');
      var bitVal = view.querySelector('#bit-bits-val');
      var ditherEl = view.querySelector('#bit-dither');
      var bitNote = view.querySelector('#bit-note');

      function drawBits() {
        var bits = parseInt(bitEl.value, 10);
        var dither = ditherEl.checked;
        var levels = Math.pow(2, bits) - 1;
        var data = bitImg.data;
        for (var y = 0; y < BH; y++) {
          for (var x = 0; x < BW; x++) {
            var i = (y * BW + x) * 3;
            for (var c = 0; c < 3; c++) {
              var v = gradient[i + c] / 255;
              if (dither) v += (Z.hash(x, y, c) - 0.5) / levels;
              var q = Math.round(C.clamp(v, 0, 1) * levels) / levels;
              data[(y * BW + x) * 4 + c] = Math.round(q * 255);
            }
            data[(y * BW + x) * 4 + 3] = 255;
          }
        }
        bitCtx.putImageData(bitImg, 0, 0);
        bitVal.textContent = String(bits);
        bitNote.textContent = bits <= 5
          ? 'Severe banding: ' + (levels + 1) + ' levels per channel. The sky is now a set of stripes.'
          : (bits <= 7
            ? 'Visible banding: ' + (levels + 1) + ' levels. Dither trades the stripes for fine noise.'
            : (bits <= 9
              ? 'Typical delivery range: ' + (levels + 1) + ' levels. Smooth gradients still need care.'
              : 'Plenty of levels (' + (levels + 1) + '). Banding is unlikely to be the limit here.'));
      }

      bitEl.addEventListener('input', drawBits);
      ditherEl.addEventListener('change', drawBits);
      view.querySelector('#bit-reset').addEventListener('click', function () {
        bitEl.value = 8; ditherEl.checked = false; drawBits();
      });

      // ---- Chroma -----------------------------------------------------------
      var chrCanvas = view.querySelector('#chr-canvas');
      var chrCtx = chrCanvas.getContext('2d');
      chrCanvas.width = DW; chrCanvas.height = DH;
      var chrOff = document.createElement('canvas');
      chrOff.width = CW; chrOff.height = CH;
      var chrOffCtx = chrOff.getContext('2d');

      var sourceImg = makeChromaSource(CW, CH);
      var src = sourceImg.data;
      var Y = new Float32Array(CW * CH);
      var Cb = new Float32Array(CW * CH);
      var Cr = new Float32Array(CW * CH);
      for (var p = 0; p < CW * CH; p++) {
        var ycc = Z.rgbToYCbCr([src[p * 4] / 255, src[p * 4 + 1] / 255, src[p * 4 + 2] / 255]);
        Y[p] = ycc[0]; Cb[p] = ycc[1]; Cr[p] = ycc[2];
      }

      var chrData = {};
      var chrMode = '444';
      var chrZoom = 1;
      var chrButtons = Array.prototype.slice.call(view.querySelectorAll('#chr-mode .seg'));
      var chrZoomEl = view.querySelector('#chr-zoom');
      var chrZoomVal = view.querySelector('#chr-zoom-val');
      var chrLuma = view.querySelector('#chr-luma');
      var chrNote = view.querySelector('#chr-note');

      function drawChroma() {
        var img = chrData[chrMode];
        chrOffCtx.putImageData(img, 0, 0);
        var scale = (DW / CW) * chrZoom;
        var sw = DW / scale;
        var sh = DH / scale;
        var sx = (CW - sw) / 2;
        var sy = (CH - sh) / 2;
        chrCtx.imageSmoothingEnabled = false;
        chrCtx.clearRect(0, 0, DW, DH);
        chrCtx.drawImage(chrOff, sx, sy, sw, sh, 0, 0, DW, DH);
        chrZoomVal.textContent = chrZoom + '×';
        var bits = { '444': '4:4:4', '422': '4:2:2', '420': '4:2:0' }[chrMode];
        chrNote.textContent = chrMode === '444'
          ? '4:4:4: full chroma resolution. Every pixel has its own Cb and Cr.'
          : (chrMode === '422'
            ? '4:2:2: half the horizontal chroma. The colored text starts to smear sideways.'
            : '4:2:0: a quarter of the chroma. Luma stays sharp; the color edges do not.');
      }

      function rebuildChroma() {
        ['444', '422', '420'].forEach(function (mode) {
          var sub = Z.subsample(Y, Cb, Cr, CW, CH, mode);
          var img = new ImageData(CW, CH);
          for (var q = 0; q < CW * CH; q++) {
            if (chrLuma.checked) {
              var g = Math.round(C.clamp(sub.Y[q], 0, 1) * 255);
              img.data[q * 4] = g; img.data[q * 4 + 1] = g; img.data[q * 4 + 2] = g;
            } else {
              var rgb = Z.yCbCrToRgb(sub.Y[q], sub.Cb[q], sub.Cr[q]);
              img.data[q * 4] = Math.round(C.clamp(rgb[0], 0, 1) * 255);
              img.data[q * 4 + 1] = Math.round(C.clamp(rgb[1], 0, 1) * 255);
              img.data[q * 4 + 2] = Math.round(C.clamp(rgb[2], 0, 1) * 255);
            }
            img.data[q * 4 + 3] = 255;
          }
          chrData[mode] = img;
        });
        drawChroma();
      }

      chrButtons.forEach(function (b) {
        b.addEventListener('click', function () {
          chrMode = b.dataset.mode;
          chrButtons.forEach(function (x) { x.classList.toggle('active', x === b); });
          drawChroma();
        });
      });
      chrZoomEl.addEventListener('input', function () {
        chrZoom = parseInt(chrZoomEl.value, 10);
        drawChroma();
      });
      chrLuma.addEventListener('change', rebuildChroma);

      // ---- DCT --------------------------------------------------------------
      var origCanvas = view.querySelector('#dct-original');
      var reconCanvas = view.querySelector('#dct-recon');
      var coefCanvas = view.querySelector('#dct-coef');
      var origCtx = origCanvas.getContext('2d');
      var reconCtx = reconCanvas.getContext('2d');
      var coefCtx = coefCanvas.getContext('2d');
      origCanvas.width = 160; origCanvas.height = 160;
      reconCanvas.width = 160; reconCanvas.height = 160;
      coefCanvas.width = 240; coefCanvas.height = 240;
      var blockEl = view.querySelector('#dct-block');
      var qualityEl = view.querySelector('#dct-quality');
      var qualityVal = view.querySelector('#dct-quality-val');
      var keepEl = view.querySelector('#dct-keep');
      var dctNote = view.querySelector('#dct-note');

      function drawBlock(canvasCtx, values, cell) {
        for (var y = 0; y < 8; y++) {
          for (var x = 0; x < 8; x++) {
            var v = Math.round(C.clamp(values[y * 8 + x], 0, 1) * 255);
            canvasCtx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
            canvasCtx.fillRect(x * cell + 1, y * cell + 1, cell - 2, cell - 2);
          }
        }
      }

      function drawDct() {
        var block = blockEl.value === 'edge' ? blockEdge() : blockChecker();
        var quality = parseInt(qualityEl.value, 10);
        var keep = Math.round(1 + (quality / 100) * 63);
        var result = Z.reconstructBlock(block, keep);

        origCtx.clearRect(0, 0, 160, 160);
        reconCtx.clearRect(0, 0, 160, 160);
        drawBlock(origCtx, block, 20);
        drawBlock(reconCtx, result.block, 20);

        coefCtx.clearRect(0, 0, 240, 240);
        var maxAbs = 0;
        for (var i = 0; i < 64; i++) maxAbs = Math.max(maxAbs, Math.abs(result.coef[i]));
        var retained = {};
        for (var k = 0; k < keep; k++) retained[Z.zigzag[k]] = true;
        for (var v = 0; v < 8; v++) {
          for (var u = 0; u < 8; u++) {
            var idx = v * 8 + u;
            var mag = maxAbs > 0 ? Math.log1p(Math.abs(result.coef[idx])) / Math.log1p(maxAbs) : 0;
            var base = retained[idx] ? Math.round(40 + 170 * mag) : 6;
            coefCtx.fillStyle = retained[idx]
              ? 'rgb(' + Math.round(base * 0.35) + ',' + Math.round(base * 0.8) + ',' + Math.round(base * 0.65) + ')'
              : 'rgba(255,255,255,0.025)';
            coefCtx.fillRect(u * 30 + 1, v * 30 + 1, 28, 28);
            if (retained[idx]) {
              coefCtx.strokeStyle = 'rgba(76,194,255,0.55)';
              coefCtx.strokeRect(u * 30 + 1.5, v * 30 + 1.5, 27, 27);
            }
          }
        }

        qualityVal.textContent = String(quality);
        keepEl.textContent = 'keep ' + keep + ' / 64 coefficients';
        dctNote.textContent = quality >= 100
          ? 'All 64 coefficients kept: the block is reconstructed exactly.'
          : 'JPEG-style compression keeps the low frequencies first. The edge rings and the checkerboard softens as the high frequencies go.';
      }

      blockEl.addEventListener('change', drawDct);
      qualityEl.addEventListener('input', drawDct);

      // ---- Codec ------------------------------------------------------------
      var codecJob = view.querySelector('#codec-job');
      var codecCard = view.querySelector('#codec-card');
      function drawCodec() {
        var cdata = CODECS[codecJob.value];
        codecCard.innerHTML =
          '<div class="codec-row"><span>Job</span><b>' + esc(cdata.job) + '</b></div>' +
          '<div class="codec-row"><span>Codec</span><b>' + esc(cdata.codec) + '</b></div>' +
          '<div class="codec-row"><span>Chroma</span><b>' + esc(cdata.chroma) + '</b></div>' +
          '<div class="codec-row"><span>Bit depth</span><b>' + esc(cdata.bits) + '</b></div>' +
          '<p>' + esc(cdata.note) + '</p>';
      }
      codecJob.addEventListener('change', drawCodec);

      // ---- boot -------------------------------------------------------------
      drawBits();
      rebuildChroma();
      drawDct();
      drawCodec();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
