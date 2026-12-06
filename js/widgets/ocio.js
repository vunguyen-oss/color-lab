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
      label: 'ARRI LogC3 · AWG3 (Cam Log)', short: 'LogC3', gamut: 'AWG3',
      decode: function (code) {
        return C.awg3.toAp1(code.map(function (v) { return C.tf.logc3.decode(v); }));
      }
    },
    logc4: {
      label: 'ARRI LogC4 · AWG3 (Cam Log)', short: 'LogC4', gamut: 'AWG3',
      decode: function (code) {
        return C.awg3.toAp1(code.map(function (v) { return C.tf.logc4.decode(v); }));
      }
    },
    acescct: {
      label: 'ACEScct · AP1 (Grade Log)', short: 'ACEScct', gamut: 'AP1',
      decode: function (code) {
        return code.map(function (v) { return C.tf.acescct.decode(v); });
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
      label: 'Linear Rec.709', short: 'Lin 709', gamut: 'Rec.709',
      decode: function (code) { return C.convert(code, 'rec709', 'ap1'); }
    },
    linp3: {
      label: 'Linear Display P3', short: 'Lin P3', gamut: 'DCI-P3',
      decode: function (code) { return C.convert(code, 'p3', 'ap1'); }
    },
    srgb: {
      label: 'sRGB · Display (Texture)', short: 'sRGB', gamut: 'Rec.709',
      decode: function (code) {
        return C.convert(code.map(function (v) { return C.srgb.decode(v); }), 'rec709', 'ap1');
      }
    },
    rec709_g24: {
      label: 'Rec.709 · Gamma 2.4 Video', short: 'Rec.709 2.4', gamut: 'Rec.709',
      decode: function (code) {
        return C.convert(code.map(function (v) { return Math.pow(C.clamp(v, 0, 1), 2.4); }), 'rec709', 'ap1');
      }
    },
    raw: {
      label: 'Raw / Data (Utility linear)', short: 'Raw / Data', gamut: 'None',
      decode: function (code) { return code.slice(); }
    }
  };

  var WORKING = {
    ap1: { label: 'ACEScg (AP1 linear)', short: 'ACEScg (AP1)' },
    ap0: { label: 'ACES2065-1 (AP0 linear)', short: 'ACES2065-1 (AP0)' },
    p3:  { label: 'Linear Display P3', short: 'Linear P3' },
    rec709: { label: 'Linear Rec.709', short: 'Linear Rec.709' }
  };

  var VIEWS = {
    aces: { label: 'ACES 1.0 SDR-video (RRT+ODT)', short: 'ACES 1.0 SDR' },
    agx: { label: 'AgX (Hue-preserving)', short: 'AgX' },
    hable: { label: 'Filmic Hable (CG / Game)', short: 'Filmic Hable' },
    reinhard: { label: 'Reinhard (Soft roll-off)', short: 'Reinhard' },
    clip: { label: 'Un-tone-mapped (sRGB OETF)', short: 'sRGB (No TM)' },
    raw: { label: 'Raw (Bypass · No curve)', short: 'Raw (Bypass)' }
  };

  var CONFIGS = {
    studio: {
      label: 'ACES Studio v2.2.0',
      sources: ['logc3', 'logc4', 'acescct', 'acescg', 'ap0', 'lin709', 'linp3', 'srgb', 'rec709_g24', 'raw'],
      working: ['ap1', 'ap0', 'p3', 'rec709'],
      views: ['aces', 'agx', 'hable', 'reinhard', 'clip', 'raw'],
      defaultWorking: 'ap1',
      defaultView: 'aces',
      roles: {
        scene_linear: 'ACEScg (AP1)',
        color_timing: 'ACEScct (AP1 log)',
        color_picking: 'Output - sRGB',
        data: 'Raw / Utility'
      },
      note: 'Full studio config: includes camera-log IDTs, ACES spaces, and multiple Display/Views.'
    },
    cg: {
      label: 'ACES CG v2.1.0',
      sources: ['acescct', 'acescg', 'ap0', 'lin709', 'linp3', 'srgb', 'rec709_g24', 'raw'],
      working: ['ap1', 'ap0', 'rec709'],
      views: ['aces', 'clip', 'raw'],
      defaultWorking: 'ap1',
      defaultView: 'aces',
      roles: {
        scene_linear: 'ACEScg (AP1)',
        color_timing: 'ACEScct (AP1 log)',
        color_picking: 'sRGB / Rec.709',
        data: 'Raw / Utility'
      },
      note: 'Lean 3D render config — intentionally drops camera-log IDTs (no LogC3/LogC4).'
    },
    agx: {
      label: 'Blender / AgX v1.0',
      sources: ['acescg', 'ap0', 'lin709', 'linp3', 'srgb', 'rec709_g24', 'raw'],
      working: ['rec709', 'p3', 'ap1'],
      views: ['agx', 'hable', 'clip', 'raw'],
      defaultWorking: 'rec709',
      defaultView: 'agx',
      roles: {
        scene_linear: 'Linear Rec.709',
        color_timing: 'AgX Base / Log',
        color_picking: 'sRGB',
        data: 'Non-Color / Raw'
      },
      note: '3D Lookdev / Blender-style config defaulting to Linear Rec.709 + AgX view transform.'
    }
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
        '      <button class="seg active" data-config="studio">ACES Studio</button>',
        '      <button class="seg" data-config="cg">ACES CG</button>',
        '      <button class="seg" data-config="agx">Blender / AgX</button>',
        '    </div>',
        '    <label class="select-label">Input tag (IDT)<select id="ocio-source"></select></label>',
        '    <label class="select-label">Working space<select id="ocio-working"></select></label>',
        '    <label class="select-label">View transform<select id="ocio-view"></select></label>',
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
        '  <div class="demo-note">The <b>Working space</b> hosts 3D lighting and compositing math—switching between linear working spaces (<b>ACEScg</b>, <b>ACES2065-1</b>, <b>Linear P3</b>, <b>Linear Rec.709</b>) in floating-point converts coordinates identically so the finished image stays identical (unless an app clamps out-of-gamut negatives). The <b>View transform</b> (such as <b>ACES 1.0</b>, <b>AgX</b>, or <b>Filmic Hable</b>) shapes HDR highlights for your screen; <b>Un-tone-mapped</b> clips above <code>1.0</code>, and <b>Raw (Bypass)</b> sends un-encoded numbers directly to your monitor.</div>',
        '</div>',
        '<div class="demo panel meta-demo">',
        '  <div class="demo-head">',
        '    <div><div class="label">Interactive · File metadata headers</div><h2>What color tags actually look like inside real files</h2></div>',
        '    <label class="switch"><input type="checkbox" id="meta-broken"><span class="switch-track"></span><span>Simulate missing / wrong tag</span></label>',
        '  </div>',
        '  <div class="meta-controls">',
        '    <div class="segmented" id="meta-format" role="tablist">',
        '      <button class="seg active" data-fmt="mp4_sdr" role="tab" aria-selected="true">MP4 SDR (1-1-1)</button>',
        '      <button class="seg" data-fmt="mp4_hdr" role="tab" aria-selected="false">MP4 HDR10 (9-16-9)</button>',
        '      <button class="seg" data-fmt="mxf_arri" role="tab" aria-selected="false">ARRI MXF (LogC3)</button>',
        '      <button class="seg" data-fmt="exr_aces" role="tab" aria-selected="false">OpenEXR (ACEScg)</button>',
        '      <button class="seg" data-fmt="png_icc" role="tab" aria-selected="false">PNG / JPEG (P3 ICC)</button>',
        '    </div>',
        '  </div>',
        '  <div class="meta-banner" id="meta-banner"></div>',
        '  <div class="meta-layout">',
        '    <div class="meta-header-box" id="meta-header"></div>',
        '    <div class="meta-side">',
        '      <div class="panel-subtitle">Same pixel bytes · how apps display them</div>',
        '      <div class="meta-plates">',
        '        <div class="pipe-plate-card">',
        '          <div class="pipe-plate-head"><span>Actual scene</span><span class="badge ok">Truth</span></div>',
        '          <div class="canvas-wrap"><canvas id="meta-truth"></canvas></div>',
        '        </div>',
        '        <div class="pipe-plate-card">',
        '          <div class="pipe-plate-head"><span>Player output</span><span class="badge ok" id="meta-read-badge">Matched</span></div>',
        '          <div class="canvas-wrap"><canvas id="meta-read"></canvas></div>',
        '        </div>',
        '      </div>',
        '      <p class="meta-explain" id="meta-explain"></p>',
        '    </div>',
        '  </div>',
        '  <div class="demo-note">Pixel data is only an array of numbers—nothing inside the pixels enforces units. A <b>metadata tag</b> is a short label attached to the file wrapper (3 CICP integers in MP4, camera header keys in MXF, CIE coordinates in OpenEXR, or an ICC profile in PNG/JPEG). If that tag is missing or lies, the player decodes the exact same numbers under the wrong curve or gamut.</div>',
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
        var work = working === 'ap1' ? ap1 : C.convert(ap1, 'ap1', working);
        var viewAp1 = working === 'ap1' ? work : C.convert(work, working, 'ap1');
        if (viewId === 'raw') {
          // Raw bypass: send linear working values directly to screen bytes without tone map or sRGB OETF
          return C.convert(viewAp1, 'ap1', 'rec709');
        }
        return C.toneMap(viewAp1, viewId);
      }

      function renderMain() {
        var data = mainImg.data;
        for (var p = 0; p < W * H; p++) {
          var code = [FILE[p * 3], FILE[p * 3 + 1], FILE[p * 3 + 2]];
          var ap1 = decodeWith(sourceId, code);
          var outLin = chainToDisplay(ap1);
          var bytes = viewId === 'raw'
            ? outLin.map(function (v) { return Math.round(C.clamp(v, 0, 1) * 255); })
            : srgbBytes(outLin);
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
          banner.innerHTML = '<b>Input tag matches the file (ARRI LogC3 / AWG3).</b> ' +
            esc(CONFIGS[configId].label) + ' decodes LogC3 accurately into ' + esc(WORKING[working].short) +
            ' and previews it through ' + esc(VIEWS[viewId].short) + '.';
        } else if (!hasLog) {
          banner.className = 'ocio-banner warn';
          banner.innerHTML = '<b>This OCIO config has no ARRI LogC3 IDT.</b> ' + esc(CONFIGS[configId].label) +
            ' lacks camera-log inputs, so the LogC3 footage is being misread as ' +
            esc(SOURCES[sourceId].label) + '. Switch back to ACES Studio to restore ARRI LogC3.';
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
          '<span class="chain-chip">' + esc(WORKING[working].short) + '</span>',
          '<span class="chain-arrow">→</span>',
          '<span class="chain-chip">' + esc(VIEWS[viewId].short) + '</span>',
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
        var rolesHtml = Object.keys(cfg.roles).map(function (role) {
          return '<span>' + esc(role) + '</span><b>' + esc(cfg.roles[role]) + '</b>';
        }).join('');
        configListEl.innerHTML =
          '<div class="config-line"><b>' + esc(cfg.label) + '</b></div>' +
          '<div class="config-chips">' + chips + '</div>' +
          '<div class="config-line muted">' + esc(cfg.note) + '</div>' +
          '<div class="config-line muted">' + cfg.working.length + ' working spaces · ' + cfg.views.length + ' display views · OCIO Roles:</div>' +
          '<div class="config-roles">' + rolesHtml + '</div>';
      }

      function refreshSelects() {
        var cfg = CONFIGS[configId];
        sourceSel.innerHTML = cfg.sources.map(function (id) {
          return '<option value="' + id + '">' + esc(SOURCES[id].label) + '</option>';
        }).join('');
        if (cfg.sources.indexOf(sourceId) < 0) sourceId = cfg.sources[0];
        sourceSel.value = sourceId;

        workingSel.innerHTML = cfg.working.map(function (id) {
          return '<option value="' + id + '">' + esc(WORKING[id].label) + '</option>';
        }).join('');
        if (cfg.working.indexOf(working) < 0) working = cfg.defaultWorking;
        workingSel.value = working;

        viewSel.innerHTML = cfg.views.map(function (id) {
          return '<option value="' + id + '">' + esc(VIEWS[id].label) + '</option>';
        }).join('');
        if (cfg.views.indexOf(viewId) < 0) viewId = cfg.defaultView;
        viewSel.value = viewId;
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
          refreshSelects();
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
        refreshSelects();
        updateAll();
      });

      refreshSelects();
      renderReference();
      updateAll();

      // ---- File Metadata Header Explorer ----------------------------------
      var REC2020_SPACE = {
        toXYZ: C.rgbToXYZMatrix({ r: [0.708, 0.292], g: [0.170, 0.797], b: [0.131, 0.046] }, C.white.D65)
      };
      REC2020_SPACE.fromXYZ = C.mat3Inv(REC2020_SPACE.toXYZ);
      function rec709ToRec2020(rgb) {
        var xyz65 = C.rgbToXYZ(rgb, 'rec709');
        return C.mat3Apply(REC2020_SPACE.fromXYZ, xyz65);
      }

      var META_SPECS = {
        mp4_sdr: {
          file: 'web_delivery.mp4',
          kind: 'MP4 · H.264 YCbCr 4:2:0 · 8-bit [16–235]',
          payload: 'Pixel payload: Compressed 8-bit YCbCr frames squeezed into narrow TV levels (black = 16, white = 235).',
          okBanner: '<b>Healthy CICP (“1-1-1”) + tv range tag.</b> Every player stretches 16–235 to full 0–255, decodes BT.709 gamma, and displays Rec.709 colors accurately.',
          badBanner: '<b>Unspecified (“2-2-2”) + wrong full-range flag.</b> Real players miss the 16–235 stretch, apply QuickTime ~1.96 gamma lift, and risk SD BT.601 color matrix shift.',
          explainOk: 'All four CICP tags inside the MP4 “colr” atom match what the encoder actually wrote, so Safari, Chrome, and Resolve display the exact same black point and contrast.',
          explainBad: 'Notice none of the pixel bytes changed—only the 4 header numbers broke. Skipping the 16–235 stretch turns black (16) into dark gray and dims white (235), while unspecified gamma washes shadows milky.',
          rows: [
            { key: 'colr.primaries', ok: '1 (bt709)', bad: '2 (unspecified)', warn: true, note: 'Names the Red, Green, and Blue gamut triangle corners.' },
            { key: 'colr.transfer', ok: '1 (bt709)', bad: '2 (unspecified)', warn: true, note: 'Tells the video player which display gamma curve to undo.' },
            { key: 'colr.matrix', ok: '1 (bt709)', bad: '2 (unspecified)', warn: true, note: 'Math weights converting luma/chroma (YCbCr) back to RGB.' },
            { key: 'colr.full_range', ok: '0 (tv · 16–235)', bad: '1 (pc · 0–255)', warn: true, note: 'Declares whether black sits at code 16 (TV video) or 0 (PC full).' }
          ]
        },
        mp4_hdr: {
          file: 'hdr10_master.mp4',
          kind: 'MP4 / MOV · HEVC 10-bit · Rec.2020 PQ',
          payload: 'Pixel payload: 10-bit integers encoded with SMPTE ST 2084 (PQ) absolute brightness (up to 1,000 nits) inside wide Rec.2020 gamut.',
          okBanner: '<b>Healthy HDR10 (“9-16-9”) + mastering metadata.</b> PQ curve decodes absolute nits accurately and maps wide Rec.2020 colors.',
          badBanner: '<b>HDR video mislabeled as SDR (“1-1-1”).</b> Opening steep PQ numbers through a flat BT.709 SDR curve produces the infamous washed-out gray HDR-in-SDR look.',
          explainOk: 'Code 9 picks Rec.2020 primaries and code 16 triggers the PQ HDR curve so deep dark tones and bright 1,000-nit peaks map properly.',
          explainBad: 'PQ parks mid-gray around code 0.35–0.51 for bright HDR headroom. When stripped or tagged as BT.709 (code 1), SDR apps show those high PQ numbers raw—crushing contrast into flat pale gray.',
          rows: [
            { key: 'colr.primaries', ok: '9 (bt2020)', bad: '1 (bt709)', warn: true, note: 'Which RGB gamut triangle defines the file’s color coordinates.' },
            { key: 'colr.transfer', ok: '16 (smpte2084 · PQ)', bad: '1 (bt709)', warn: true, note: 'Which transfer curve decodes pixel brightness back to light / nits.' },
            { key: 'colr.matrix', ok: '9 (bt2020nc)', bad: '1 (bt709)', warn: true, note: 'Math weights converting luma/chroma (YCbCr) back to RGB.' },
            { key: 'MDCV / MaxCLL', ok: '1000 nits peak', bad: 'stripped (none)', warn: true, note: 'Mastering display peak brightness guiding HDR TV tone-mapping.' }
          ]
        },
        mxf_arri: {
          file: 'A004C012_log.mxf',
          kind: 'MXF Camera Clip · ProRes 4444 · 12-bit Log',
          payload: 'Pixel payload: 12-bit integers compressed with ARRI LogC3 inside ARRI Wide Gamut 3 (black floor ~0.093, 18% gray ~0.391).',
          okBanner: '<b>Header matches OCIO Studio config.</b> TransferCharacteristics tells the Read node to run the ARRI LogC3 IDT into scene-linear ACEScg.',
          badBanner: '<b>Log metadata ignored / read as sRGB.</b> Without the LogC3 IDT, the flat milky camera file goes straight through as if it were display contrast.',
          explainOk: 'Software reads LogC3 + AWG3 from the MXF clip header, unwinds the flat log shadows back down to linear light, and expands skin/emitter hues cleanly.',
          explainBad: 'Even though every highlight is intact inside the file, reading LogC3 pixels under an assumed sRGB tag leaves shadows milky gray (0.093 never hits 0) and washes out colors.',
          rows: [
            { key: 'TransferChar', ok: 'ARRI LogC3 (EI 800)', bad: 'missing -> sRGB', warn: true, note: 'Which camera log curve packed physical scene stops into integers.' },
            { key: 'ColorPrimaries', ok: 'ARRI Wide Gamut 3', bad: 'assumed Rec.709', warn: true, note: 'Camera color space before converting into ACEScg (AP1).' },
            { key: 'ExposureIndex', ok: 'EI 800', bad: 'ignored', warn: true, note: 'ISO rating anchoring where 18% middle gray sits in LogC3.' },
            { key: 'WhiteBalance', ok: '5600K (+0.0 tint)', bad: 'unspecified', warn: false, note: 'On-set illuminant metadata stored with the take.' }
          ]
        },
        exr_aces: {
          file: 'shot010_comp.exr',
          kind: 'OpenEXR · 16-bit Half Float · Scene-Linear',
          payload: 'Pixel payload: Uncompressed scene-linear floating-point decimals (18% gray = 0.18, bright highlights > 1.0 preserved without clipping).',
          okBanner: '<b>EXR chromaticities point to AP1 + View Transform active.</b> ACEScg primaries and RRT+ODT display light properly.',
          badBanner: '<b>Chromaticities omitted + viewed raw (no tone map/sRGB).</b> Many EXRs omit primaries or lack a View transform—making linear floats look dark and harsh.',
          explainOk: 'The 8 numbers in “chromaticities” record the exact CIE (x, y) primaries for ACEScg AP1 (D60 white), and OCIO applies the RRT+ODT view for your monitor.',
          explainBad: 'In linear EXR, 18% gray is literally 0.18—NOT 0.46 sRGB. Sending linear numbers directly to screen without a View transform crushes midtones black and clips everything above 1.0 hard.',
          rows: [
            { key: 'channels', ok: 'R, G, B (HALF 16f)', bad: 'R, G, B (HALF 16f)', warn: false, note: '16-bit half floats store scene values above 1.0 without clipping.' },
            { key: 'chromaticities', ok: 'r(.713,.293) g(.165,.830) b(.128,.044) w(.322,.338)', bad: 'omitted (defaults to Rec.709)', warn: true, note: 'Optional OpenEXR attribute listing the 4 CIE (x,y) points of the gamut.' },
            { key: 'compression', ok: 'PIZ (lossless)', bad: 'PIZ (lossless)', warn: false, note: 'Lossless float compression keeping every original linear decimal.' },
            { key: 'view / OCIO role', ok: 'ACEScg + RRT+ODT View', bad: 'Raw (un-encoded)', warn: true, note: 'EXRs are linear data and always need a View transform for monitor display.' }
          ]
        },
        png_icc: {
          file: 'ui_hero_p3.png',
          kind: 'PNG / JPEG · 8-bit · Display P3 ICC Profile',
          payload: 'Pixel payload: 8-bit RGB numbers authored inside a wide Display P3 gamut (e.g., vibrant Apple Display P3 web artwork).',
          okBanner: '<b>iCCP “Display P3” profile intact.</b> The browser reads the ICC matrix and translates saturated P3 reds and greens accurately for your screen.',
          badBanner: '<b>iCCP profile stripped by compression tool.</b> Without the embedded Display P3 ICC chunk, browsers assume narrow sRGB—visibly dulling vivid colors.',
          explainOk: 'EXIF ColorSpace 65535 tells browsers to follow the embedded iCCP “Display P3” chunk so wide-gamut artwork matches across displays.',
          explainBad: 'Web optimizers often strip ICC chunks to save a few kilobytes. Your PNG still holds the exact same RGB numbers, but browsers feed Display P3 coordinates straight into sRGB—shrinking saturated reds and greens.',
          rows: [
            { key: 'IHDR chunk', ok: '1920 x 1080 · 8-bit RGBA', bad: '1920 x 1080 · 8-bit RGBA', warn: false, note: 'Basic PNG image dimensions and bit depth.' },
            { key: 'iCCP chunk', ok: 'Display P3 (ICC v4 blob)', bad: 'STRIPPED (deleted!)', warn: true, note: 'Embedded LUT/matrix telling viewers what wide primaries the bytes mean.' },
            { key: 'EXIF ColorSpace', ok: '65535 (Uncalibrated · read ICC)', bad: '1 (assumed sRGB)', warn: true, note: 'Flag telling apps whether to trust ICC (65535) or assume sRGB (1).' },
            { key: 'cHRM / gAMA', ok: 'P3 CIE coords + ~2.2', bad: 'none', warn: true, note: 'Lightweight fallback chromaticity/gamma PNG chunks if ICC is absent.' }
          ]
        }
      };

      var metaTruthCanvas = view.querySelector('#meta-truth');
      var metaReadCanvas = view.querySelector('#meta-read');
      var metaTruthCtx = metaTruthCanvas.getContext('2d');
      var metaReadCtx = metaReadCanvas.getContext('2d');
      metaTruthCanvas.width = RW; metaTruthCanvas.height = RH;
      metaReadCanvas.width = RW; metaReadCanvas.height = RH;
      var metaTruthImg = metaTruthCtx.createImageData(RW, RH);
      var metaReadImg = metaReadCtx.createImageData(RW, RH);

      var smallScene = new Float32Array(RW * RH * 3);
      var smallFile = new Float32Array(RW * RH * 3);
      for (var my = 0; my < RH; my++) {
        for (var mx = 0; mx < RW; mx++) {
          var msx = Math.floor((mx / RW) * W);
          var msy = Math.floor((my / RH) * H);
          var mpSrc = msy * W + msx;
          var mpDst = my * RW + mx;
          smallScene[mpDst * 3]     = scene[mpSrc * 3];
          smallScene[mpDst * 3 + 1] = scene[mpSrc * 3 + 1];
          smallScene[mpDst * 3 + 2] = scene[mpSrc * 3 + 2];
          smallFile[mpDst * 3]     = FILE[mpSrc * 3];
          smallFile[mpDst * 3 + 1] = FILE[mpSrc * 3 + 1];
          smallFile[mpDst * 3 + 2] = FILE[mpSrc * 3 + 2];
        }
      }

      var metaFmtBtns = Array.prototype.slice.call(view.querySelectorAll('#meta-format .seg'));
      var metaBrokenEl = view.querySelector('#meta-broken');
      var metaBannerEl = view.querySelector('#meta-banner');
      var metaHeaderEl = view.querySelector('#meta-header');
      var metaReadBadgeEl = view.querySelector('#meta-read-badge');
      var metaExplainEl = view.querySelector('#meta-explain');

      var metaFmt = 'mp4_sdr';
      var metaBroken = false;

      function renderMetaView() {
        var spec = META_SPECS[metaFmt];

        metaBannerEl.className = 'meta-banner ' + (metaBroken ? 'warn' : 'ok');
        metaBannerEl.innerHTML = metaBroken ? spec.badBanner : spec.okBanner;

        metaReadBadgeEl.className = 'badge ' + (metaBroken ? 'warn' : 'ok');
        metaReadBadgeEl.textContent = metaBroken ? 'Broken tag' : 'Matched';
        metaExplainEl.textContent = metaBroken ? spec.explainBad : spec.explainOk;

        var rowsHtml = spec.rows.map(function (r) {
          var isWarn = metaBroken && r.warn;
          return '<div class="meta-row' + (isWarn ? ' is-warn' : '') + '">' +
            '<div class="meta-key">' + esc(r.key) + '</div>' +
            '<div class="meta-val">' + esc(metaBroken ? r.bad : r.ok) + '</div>' +
            '<div class="meta-meaning">' + esc(r.note) + '</div>' +
          '</div>';
        }).join('');

        metaHeaderEl.innerHTML =
          '<div class="meta-file-bar">' +
          '  <span>' + esc(spec.file) + '</span>' +
          '  <span class="meta-file-kind">' + esc(spec.kind) + '</span>' +
          '</div>' +
          '<div class="meta-rows">' + rowsHtml + '</div>' +
          '<div class="meta-payload-note">' + esc(spec.payload) + '</div>';

        var tData = metaTruthImg.data;
        var rData = metaReadImg.data;

        for (var i = 0; i < RW * RH; i++) {
          var ap1 = [smallScene[i * 3], smallScene[i * 3 + 1], smallScene[i * 3 + 2]];
          var trueOut;
          var readOut;

          if (metaFmt === 'png_icc') {
            var baseRec = C.toneMap(ap1, 'aces');
            var p3Base = C.convert(baseRec, 'rec709', 'p3');
            var p3Luma = 0.229 * p3Base[0] + 0.692 * p3Base[1] + 0.079 * p3Base[2];
            var p3Clamped = p3Base.map(function (ch) {
              return C.clamp(p3Luma + (ch - p3Luma) * 1.45, 0, 1);
            });
            trueOut = srgbBytes(C.convert(p3Clamped, 'p3', 'rec709'));
            if (!metaBroken) {
              readOut = trueOut;
            } else {
              // Stripped P3 ICC profile: P3 encoded bytes shown directly as narrow sRGB.
              readOut = p3Clamped.map(function (v) { return Math.round(C.srgb.encode(v) * 255); });
            }
          } else {
            var acesSdr = C.toneMap(ap1, 'aces');
            trueOut = srgbBytes(acesSdr);

            if (!metaBroken) {
              readOut = trueOut;
            } else if (metaFmt === 'mp4_sdr') {
              // Unstretched TV 16–235 levels + ~1.96 QuickTime gamma lift + slight BT.601 tint shift.
              var r0 = trueOut[0] / 255, g0 = trueOut[1] / 255, b0 = trueOut[2] / 255;
              var lift = function (v) { return 0.0627 + Math.pow(C.clamp(v, 0, 1), 1.96 / 2.2) * 0.8588; };
              readOut = [
                Math.round(C.clamp(lift(r0) * 0.98 + lift(g0) * 0.02, 0, 1) * 255),
                Math.round(C.clamp(lift(g0) * 0.97 + lift(b0) * 0.03, 0, 1) * 255),
                Math.round(C.clamp(lift(b0) * 0.96, 0, 1) * 255)
              ];
            } else if (metaFmt === 'mp4_hdr') {
              // HDR PQ encoded values (1000-nit mastering) displayed directly as SDR BT.709 without PQ decode.
              var hdr2020 = rec709ToRec2020(acesSdr);
              var pqBytes = hdr2020.map(function (v) {
                var nitsNorm = C.clamp(v, 0, 1) * 0.1; // up to 1,000 nits / 10,000 nits
                return Math.round(C.clamp(C.pq.encode(nitsNorm), 0, 1) * 255);
              });
              readOut = pqBytes;
            } else if (metaFmt === 'mxf_arri') {
              var code = [smallFile[i * 3], smallFile[i * 3 + 1], smallFile[i * 3 + 2]];
              readOut = srgbBytes(C.toneMap(SOURCES.srgb.decode(code), 'aces'));
            } else {
              // exr_aces broken: linear AP1 values shown raw as Rec.709 without tone map or sRGB OETF.
              readOut = [
                Math.round(C.clamp(ap1[0], 0, 1) * 255),
                Math.round(C.clamp(ap1[1], 0, 1) * 255),
                Math.round(C.clamp(ap1[2], 0, 1) * 255)
              ];
            }
          }

          tData[i * 4] = trueOut[0];
          tData[i * 4 + 1] = trueOut[1];
          tData[i * 4 + 2] = trueOut[2];
          tData[i * 4 + 3] = 255;

          rData[i * 4] = readOut[0];
          rData[i * 4 + 1] = readOut[1];
          rData[i * 4 + 2] = readOut[2];
          rData[i * 4 + 3] = 255;
        }

        metaTruthCtx.putImageData(metaTruthImg, 0, 0);
        metaReadCtx.putImageData(metaReadImg, 0, 0);
      }

      metaFmtBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          metaFmt = b.dataset.fmt;
          metaFmtBtns.forEach(function (x) {
            var on = x === b;
            x.classList.toggle('active', on);
            x.setAttribute('aria-selected', on ? 'true' : 'false');
          });
          renderMetaView();
        });
      });
      metaBrokenEl.addEventListener('change', function () {
        metaBroken = metaBrokenEl.checked;
        renderMetaView();
      });
      renderMetaView();
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
