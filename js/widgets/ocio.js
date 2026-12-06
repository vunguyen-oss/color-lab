/* Color Lab — Module 6: Color Management / OCIO */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var W = 480, H = 270;
  var RW = 240, RH = 135;

  var SOURCES = {
    logc3: {
      label: 'ARRI LogC3 · AWG3', short: 'LogC3', gamut: 'AWG3',
      decode: function (code) {
        return C.awg3.toAp1(code.map(function (v) { return C.tf.logc3.decode(v); }));
      }
    },
    srgb: {
      label: 'sRGB · display 709', short: 'sRGB', gamut: 'Rec.709',
      decode: function (code) {
        return C.convert(code.map(function (v) { return C.srgb.decode(v); }), 'rec709', 'ap1');
      }
    },
    acescg: {
      label: 'ACEScg · AP1 linear', short: 'ACEScg', gamut: 'AP1',
      decode: function (code) { return code.slice(); }
    },
    ap0: {
      label: 'ACES2065-1 · AP0 linear', short: 'AP0', gamut: 'AP0',
      decode: function (code) { return C.convert(code, 'ap0', 'ap1'); }
    },
    lin709: {
      label: 'Linear Rec.709', short: 'Linear 709', gamut: 'Rec.709',
      decode: function (code) { return C.convert(code, 'rec709', 'ap1'); }
    }
  };

  var CONFIGS = {
    studio: {
      label: 'ACES Studio v2.2.0',
      sources: ['logc3', 'srgb', 'acescg', 'ap0', 'lin709'],
      note: 'Includes camera-log IDT (Input Device Transform) profiles.'
    },
    cg: {
      label: 'ACES CG v2.1.0',
      sources: ['srgb', 'acescg', 'ap0', 'lin709'],
      note: 'Built for 3D renders only — lacks camera-log IDTs.'
    }
  };

  var WORKING = {
    ap1: { label: 'ACEScg (AP1 working gamut)' },
    ap0: { label: 'ACES2065-1 (AP0 archive gamut)' }
  };

  var VIEWS = {
    aces: { label: 'ACES 1.0 SDR-video (RRT+ODT)' },
    raw: { label: 'Raw (no view transform)' }
  };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function srgbBytes(linear) {
    var mapped = C.gamutMapSRGBImage(linear).rgb;
    return mapped.map(function (v) {
      return Math.round(C.srgb.encode(C.clamp(v, 0, 1)) * 255);
    });
  }

  CL.widgets.ocio = {
    mount: function (view, mod) {
      var c = CL.lessons.content.ocio;

      // The "camera file" is fixed: ARRI LogC3 / AWG3. Build it only when
      // this module is actually opened, not on every page load.
      var scene = CL.scenes.ocio(W, H);
      var maxLog = C.tf.logc3.decode(1);
      var FILE = new Float32Array(W * H * 3);
      for (var fi = 0; fi < W * H; fi++) {
        var awg3 = C.awg3.fromAp1([scene[fi * 3], scene[fi * 3 + 1], scene[fi * 3 + 2]]);
        for (var fc = 0; fc < 3; fc++) {
          var fv = C.clamp(awg3[fc], 0, maxLog);
          FILE[fi * 3 + fc] = C.clamp(C.tf.logc3.encode(fv), 0, 1);
        }
      }

      var demo = [
        '<div class="demo panel ocio-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive · OCIO (OpenColorIO)</div><h2>The Read node tag is a promise to the pipeline</h2></div>',
        '    <div class="demo-controls"><button class="btn" id="ocio-reset">Reset</button></div>',
        '  </div>',
        '  <div class="ocio-controls">',
        '    <div class="segmented" id="ocio-config">',
        '      <button class="seg active" data-config="studio">Studio</button>',
        '      <button class="seg" data-config="cg">CG</button>',
        '    </div>',
        '    <label class="select-label">Input tag (IDT)<select id="ocio-source"></select></label>',
        '    <label class="select-label">Working space<select id="ocio-working"><option value="ap1">ACEScg (AP1)</option><option value="ap0">ACES2065-1 (AP0)</option></select></label>',
        '    <label class="select-label">View transform<select id="ocio-view"><option value="aces">ACES 1.0 SDR-video</option><option value="raw">Raw (no view)</option></select></label>',
        '  </div>',
        '  <div class="ocio-banner" id="ocio-banner"></div>',
        '  <div class="ocio-layout">',
        '    <div class="ocio-main">',
        '      <div class="canvas-wrap"><canvas id="ocio-canvas"></canvas></div>',
        '      <div class="ocio-chain" id="ocio-chain"></div>',
        '    </div>',
        '    <div class="ocio-side">',
        '      <div class="panel-subtitle">What the camera file actually is</div>',
        '      <div class="file-truth"><span class="badge warn">LogC3 / AWG3</span><p>Shot in <b>ARRI LogC3</b> (camera log curve at EI 800) with <b>AWG3</b> (ARRI Wide Gamut 3) primaries. Raw media rarely enforces its own color space—the Read node’s <b>Input tag</b> tells OpenColorIO which IDT (Input Device Transform) to apply.</p></div>',
        '      <div class="panel-subtitle">Reference · correctly tagged chain</div>',
        '      <div class="canvas-wrap"><canvas id="ocio-ref"></canvas></div>',
        '      <div class="config-list" id="ocio-config-list"></div>',
        '    </div>',
        '  </div>',
        '  <div class="demo-note">The <b>Working space</b> is where compositing and lighting math run: switching between <b>ACEScg (AP1)</b> and <b>ACES2065-1 (AP0)</b> converts the coordinates identically, so the finished picture should look unchanged. The <b>View transform</b> (RRT + ODT) turns scene values into monitor pixels; choosing <b>Raw</b> skips tone mapping so bright scene values clip to flat white.</div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var canvas = view.querySelector('#ocio-canvas');
      var refCanvas = view.querySelector('#ocio-ref');
      var banner = view.querySelector('#ocio-banner');
      var chainEl = view.querySelector('#ocio-chain');
      var configListEl = view.querySelector('#ocio-config-list');
      var sourceSel = view.querySelector('#ocio-source');
      var workingSel = view.querySelector('#ocio-working');
      var viewSel = view.querySelector('#ocio-view');
      var configButtons = Array.prototype.slice.call(view.querySelectorAll('#ocio-config .seg'));
      var resetBtn = view.querySelector('#ocio-reset');

      var ctx = canvas.getContext('2d');
      var refCtx = refCanvas.getContext('2d');
      canvas.width = W; canvas.height = H;
      refCanvas.width = RW; refCanvas.height = RH;
      var mainImg = ctx.createImageData(W, H);
      var refImg = refCtx.createImageData(RW, RH);

      var configId = 'studio';
      var sourceId = 'logc3';
      var working = 'ap1';
      var viewId = 'aces';
      // True when the current tag was forced by the config (not chosen by the user).
      var autoFallback = false;

      function decodeWith(source, code) {
        return SOURCES[source].decode(code);
      }

      function chainToDisplay(ap1) {
        var work = working === 'ap0' ? C.convert(ap1, 'ap1', 'ap0') : ap1;
        var viewAp1 = working === 'ap0' ? C.convert(work, 'ap0', 'ap1') : work;
        if (viewId === 'aces') return C.toneMap(viewAp1, 'aces');
        return C.convert(viewAp1, 'ap1', 'rec709');
      }

      function renderMain() {
        var data = mainImg.data;
        for (var p = 0; p < W * H; p++) {
          var code = [FILE[p * 3], FILE[p * 3 + 1], FILE[p * 3 + 2]];
          var ap1 = decodeWith(sourceId, code);
          var bytes = srgbBytes(chainToDisplay(ap1));
          data[p * 4] = bytes[0];
          data[p * 4 + 1] = bytes[1];
          data[p * 4 + 2] = bytes[2];
          data[p * 4 + 3] = 255;
        }
        ctx.putImageData(mainImg, 0, 0);
      }

      function renderReference() {
        var data = refImg.data;
        for (var y = 0; y < RH; y++) {
          for (var x = 0; x < RW; x++) {
            var sx = Math.floor((x / RW) * W);
            var sy = Math.floor((y / RH) * H);
            var p = sy * W + sx;
            var code = [FILE[p * 3], FILE[p * 3 + 1], FILE[p * 3 + 2]];
            var ap1 = SOURCES.logc3.decode(code);
            var bytes = srgbBytes(C.toneMap(ap1, 'aces'));
            var i = (y * RW + x) * 4;
            data[i] = bytes[0];
            data[i + 1] = bytes[1];
            data[i + 2] = bytes[2];
            data[i + 3] = 255;
          }
        }
        refCtx.putImageData(refImg, 0, 0);
      }

      function isCorrect() {
        return sourceId === 'logc3' && CONFIGS[configId].sources.indexOf('logc3') >= 0;
      }

      function updateBanner() {
        var hasLog = CONFIGS[configId].sources.indexOf('logc3') >= 0;
        if (isCorrect()) {
          banner.className = 'ocio-banner ok';
          banner.innerHTML = '<b>Input tag matches the file.</b> The Studio OCIO config includes the ARRI LogC3 IDT (Input Device Transform), and the Read node is inverting it accurately into linear working space.';
        } else if (!hasLog) {
          banner.className = 'ocio-banner warn';
          banner.innerHTML = '<b>This OCIO config has no ARRI LogC3 IDT.</b> The CG-only config stripped camera-log inputs, so the LogC3 footage is being misread as ' +
            esc(SOURCES[sourceId].label) + '. Switch back to the Studio config to restore the correct ARRI LogC3 tag.';
        } else {
          banner.className = 'ocio-banner warn';
          banner.innerHTML = '<b>Input tag mismatch.</b> The camera file is actually ARRI LogC3 / AWG3, but the Read node tells OCIO it is ' +
            esc(SOURCES[sourceId].label) + '. Applying the wrong IDT produces broken contrast and shifted color—not a creative look.';
        }
      }

      function updateChain() {
        var chips = [
          '<span class="chain-chip ' + (isCorrect() ? '' : 'warn') + '">Read: ' + esc(SOURCES[sourceId].short) + '</span>',
          '<span class="chain-arrow">→</span>',
          '<span class="chain-chip">' + esc(WORKING[working].label) + '</span>',
          '<span class="chain-arrow">→</span>',
          '<span class="chain-chip">' + esc(VIEWS[viewId].label) + '</span>',
          '<span class="chain-arrow">→</span>',
          '<span class="chain-chip">sRGB display</span>'
        ];
        chainEl.innerHTML = chips.join('');
      }

      function updateConfigList() {
        var cfg = CONFIGS[configId];
        var chips = cfg.sources.map(function (id) {
          return '<span class="mini-chip ' + (id === sourceId ? 'on' : '') + '">' + esc(SOURCES[id].short) + '</span>';
        }).join('');
        configListEl.innerHTML =
          '<div class="config-line"><b>' + esc(cfg.label) + '</b></div>' +
          '<div class="config-chips">' + chips + '</div>' +
          '<div class="config-line muted">' + esc(cfg.note) + '</div>' +
          '<div class="config-line muted">Working: AP1 / AP0 · Display: sRGB · 2 views</div>';
      }

      function refreshSourceOptions() {
        var list = CONFIGS[configId].sources;
        sourceSel.innerHTML = list.map(function (id) {
          return '<option value="' + id + '">' + esc(SOURCES[id].label) + '</option>';
        }).join('');
        if (list.indexOf(sourceId) < 0) sourceId = list[0];
        sourceSel.value = sourceId;
      }

      function updateAll() {
        updateBanner();
        updateChain();
        updateConfigList();
        renderMain();
      }

      configButtons.forEach(function (b) {
        b.addEventListener('click', function () {
          configId = b.dataset.config;
          var list = CONFIGS[configId].sources;
          var keepsSource = list.indexOf(sourceId) >= 0;
          if (!keepsSource) {
            autoFallback = true;
            sourceId = list[0];
          } else if (autoFallback && list.indexOf('logc3') >= 0) {
            // Returning to a config that supports camera logs restores the true tag.
            sourceId = 'logc3';
            autoFallback = false;
          }
          configButtons.forEach(function (x) {
            var on = x === b;
            x.classList.toggle('active', on);
            x.setAttribute('aria-selected', on ? 'true' : 'false');
          });
          refreshSourceOptions();
          updateAll();
        });
      });

      sourceSel.addEventListener('change', function () {
        sourceId = sourceSel.value;
        autoFallback = false;
        updateAll();
      });
      workingSel.addEventListener('change', function () {
        working = workingSel.value;
        updateAll();
      });
      viewSel.addEventListener('change', function () {
        viewId = viewSel.value;
        updateAll();
      });

      resetBtn.addEventListener('click', function () {
        configId = 'studio';
        sourceId = 'logc3';
        working = 'ap1';
        viewId = 'aces';
        autoFallback = false;
        configButtons.forEach(function (x) {
          var on = x.dataset.config === 'studio';
          x.classList.toggle('active', on);
          x.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        refreshSourceOptions();
        workingSel.value = working;
        viewSel.value = viewId;
        updateAll();
      });

      refreshSourceOptions();
      renderReference();
      updateAll();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
