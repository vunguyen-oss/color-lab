/* Color Lab — Module 0: The Pipeline (3D + Live Color Math + Reconstruct/Debug) */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  var C = CL.color;
  var P = C.pipeline;
  var PW = 200;
  var PH = 112;

  var HINT_CLUES = {
    scene:   'Start with Scene light: real-world light in front of the lens (no file limits or pixel caps yet).',
    sensor:  'Next is the Sensor: microscopic light buckets behind a red/green/blue Bayer mosaic turn light into linear camera signals (AWG3).',
    log:     'Add Log encode: bends bright highlights and dark shadows onto a log curve (LogC3) so 10-bit files keep smooth gradients.',
    file:    'Next comes the File: saves the log-encoded 10-bit code numbers (0–1023) along with a metadata tag naming the camera space.',
    idt:     'Place the IDT (Input Device Transform) right after the file: it undoes LogC3 and translates camera colors into ACES scene-linear.',
    working: 'Enter ACEScg (the working space): wide-gamut AP1 primaries in linear light so VFX blurs, glows, and lighting behave physically.',
    grade:   'Insert Comp / grade inside the working space: creative CDL color looks temporarily wrap into log ACEScct, then return to linear.',
    rrt:     'Add Tone Map (RRT): applies the filmic S-curve (ACES Reference Rendering Transform) to squeeze unlimited HDR highlights smoothly down into 0–1 display range.',
    odt:     'Next is ODT (Output Device Transform): fits that tone-mapped picture into a real screen’s gamut (Rec.709 / P3) and sRGB curve.',
    display: 'Finish at Display: your physical monitor decodes the 8-bit sRGB numbers (0–255) and emits real light to your eyes.'
  };

  function explainFormat(domain, tf, gamut) {
    var domText = domain === 'scene' ? 'Scene-referred (physical light)'
                : domain === 'storage' ? 'Storage (packed log file)'
                : 'Display-referred (for screen)';
    var tfText = tf === 'linear' ? 'Linear (proportional to light)'
               : tf === 'logc3' ? 'LogC3 (camera log curve)'
               : 'sRGB (monitor curve)';
    var gamText = gamut === 'ap1' ? 'AP1 (ACEScg wide gamut)'
                : gamut === 'awg3' ? 'AWG3 (ARRI camera gamut)'
                : gamut === 'ap0' ? 'AP0 (ACES archival gamut)'
                : 'Rec.709 (standard screen)';
    return { domain: domText, tf: tfText, gamut: gamText };
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtRgb(rgb) {
    return '[' + rgb.map(function (v) {
      var abs = Math.abs(v);
      return abs >= 10 ? v.toFixed(2) : v.toFixed(3);
    }).join(', ') + ']';
  }

  function swatchCss(rgb) {
    return 'rgb(' + rgb.map(function (v) {
      return Math.round(C.clamp(v, 0, 1) * 255);
    }).join(', ') + ')';
  }

  function shuffle(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = copy[i];
      copy[i] = copy[j];
      copy[j] = t;
    }
    // Avoid accidentally starting already solved
    if (copy.every(function (v, idx) { return v === arr[idx]; }) && copy.length > 1) {
      var tmp = copy[0]; copy[0] = copy[1]; copy[1] = tmp;
    }
    return copy;
  }

  CL.widgets.pipeline = {
    mount: function (view, mod) {
      var c = CL.lessons.content.pipeline;
      var stageMap = {};
      c.stages.forEach(function (s) { stageMap[s.id] = s; });

      var demo = [
        '<div class="demo panel pipeline-demo">',
        '  <div class="demo-head">',
        '    <div>',
        '      <div class="label">Interactive 3D Pipeline · Live Color Math</div>',
        '      <h2>Follow light from set to screen</h2>',
        '    </div>',
        '    <div class="demo-controls">',
        '      <div class="segmented" id="pipe-modes" role="tablist" aria-label="Pipeline mode">',
        '        <button class="seg active" data-mode="explore" role="tab" aria-selected="true">Explore</button>',
        '        <button class="seg" data-mode="reconstruct" role="tab" aria-selected="false">Rebuild</button>',
        '        <button class="seg" data-mode="debug" role="tab" aria-selected="false">Debug</button>',
        '      </div>',
        '      <div class="pipe-play-group">',
        '        <button class="btn btn-icon" id="pipe-prev" aria-label="Previous stage">←</button>',
        '        <button class="btn btn-accent" id="pipe-play" aria-pressed="false">Play</button>',
        '        <button class="btn btn-icon" id="pipe-next" aria-label="Next stage">→</button>',
        '      </div>',
        '    </div>',
        '  </div>',
        '',
        '  <div class="pipe-toolbar">',
        '    <div class="pipe-toolbar-group">',
        '      <span class="label">Test sample</span>',
        '      <div class="chips" id="pipe-probes"></div>',
        '    </div>',
        '    <div class="pipe-toolbar-group pipe-cam-group">',
        '      <span class="label">View</span>',
        '      <div class="preset-row" id="pipe-presets">',
        '        <button class="btn btn-small active" data-preset="full" type="button">Full Path</button>',
        '        <button class="btn btn-small" data-preset="scene" type="button">Set &amp; Camera</button>',
        '        <button class="btn btn-small" data-preset="display" type="button">Output → Screen</button>',
        '      </div>',
        '      <label class="switch" title="Smoothly fly the camera close to whichever stage you pick">',
        '        <input type="checkbox" id="pipe-follow" checked>',
        '        <span class="switch-track"></span>',
        '        <span>Auto-focus</span>',
        '      </label>',
        '    </div>',
        '  </div>',
        '',
        '  <div class="p3d-stage" id="p3d-stage">',
        '    <div class="p3d-viewport" id="p3d-viewport"></div>',
        '    <div class="p3d-hud">',
        '      <div class="pipeline-legend p3d-legend" title="Top colored strip shows pixel math/domain, not physical location">',
        '        <span><i class="dot scene"></i> Linear light (domain)</span>',
        '        <span><i class="dot storage"></i> Packed log file (storage)</span>',
        '        <span><i class="dot display"></i> Screen output (sRGB)</span>',
        '      </div>',
        '      <div class="p3d-orbit-hint">Drag to rotate · Scroll to zoom · Click any 3D object</div>',
        '    </div>',
        '  </div>',
        '',
        '  <div class="pipe-zones" aria-hidden="true">',
        '    <div class="pipe-zone-tag is-set">On set</div>',
        '    <div class="pipe-zone-tag is-cam">Inside camera · Sensor → Log ISP → Card</div>',
        '    <div class="pipe-zone-tag is-comp">Studio computer · IDT → ACEScg → Grade → View</div>',
        '    <div class="pipe-zone-tag is-disp">Screen</div>',
        '  </div>',
        '  <div class="pipe-slots" id="pipe-slots" role="list" aria-label="Pipeline slots"></div>',
        '',
        '  <div class="pipe-workbench" id="pipe-workbench" hidden>',
        '    <div class="pipe-debug-bar" id="pipe-debug-bar" hidden></div>',
        '    <div class="axes-status" id="pipe-status"></div>',
        '    <div class="pipe-dock-row">',
        '      <span class="label" id="pipe-dock-label">Stage blocks</span>',
        '      <div class="chips pipe-dock" id="pipe-dock"></div>',
        '      <div class="pipe-dock-actions">',
        '        <button class="btn btn-small" id="pipe-hint" type="button">Hint</button>',
        '        <button class="btn btn-small" id="pipe-reset" type="button">Scramble</button>',
        '      </div>',
        '    </div>',
        '  </div>',
        '',
        '  <div class="pipe-inspector">',
        '    <div class="stage-detail" id="pipe-detail"></div>',
        '    <div class="pipe-visuals panel" id="pipe-visuals">',
        '      <div class="readout-title">Live color preview (simulated image &amp; numbers)</div>',
        '      <div class="pipe-plates">',
        '        <div class="pipe-plate-card">',
        '          <div class="pipe-plate-head"><span id="plate-stage-title">Raw numbers here</span><span class="badge" id="plate-stage-badge"></span></div>',
        '          <div class="canvas-wrap"><canvas id="pipe-preview-stage"></canvas></div>',
        '        </div>',
        '        <div class="pipe-plate-card">',
        '          <div class="pipe-plate-head"><span>Final screen result</span><span class="badge" id="plate-out-badge"></span></div>',
        '          <div class="canvas-wrap"><canvas id="pipe-preview-out"></canvas></div>',
        '        </div>',
        '      </div>',
        '      <p class="readout-note" id="pipe-plate-note"></p>',
        '      <div class="pipe-swatches" id="pipe-swatches"></div>',
        '      <div class="readout-grid" id="pipe-metrics"></div>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      // DOM refs
      var modeBtns = Array.prototype.slice.call(view.querySelectorAll('#pipe-modes .seg'));
      var playBtn = view.querySelector('#pipe-play');
      var prevBtn = view.querySelector('#pipe-prev');
      var nextBtn = view.querySelector('#pipe-next');
      var probesEl = view.querySelector('#pipe-probes');
      var presetBtns = Array.prototype.slice.call(view.querySelectorAll('#pipe-presets [data-preset]'));
      var followEl = view.querySelector('#pipe-follow');
      var viewportEl = view.querySelector('#p3d-viewport');
      var slotsEl = view.querySelector('#pipe-slots');
      var workbenchEl = view.querySelector('#pipe-workbench');
      var debugBarEl = view.querySelector('#pipe-debug-bar');
      var statusEl = view.querySelector('#pipe-status');
      var dockLabelEl = view.querySelector('#pipe-dock-label');
      var dockEl = view.querySelector('#pipe-dock');
      var hintBtn = view.querySelector('#pipe-hint');
      var resetBtn = view.querySelector('#pipe-reset');
      var detailEl = view.querySelector('#pipe-detail');
      var stageTitleEl = view.querySelector('#plate-stage-title');
      var stageBadgeEl = view.querySelector('#plate-stage-badge');
      var outBadgeEl = view.querySelector('#plate-out-badge');
      var plateNoteEl = view.querySelector('#pipe-plate-note');
      var stageCanvas = view.querySelector('#pipe-preview-stage');
      var outCanvas = view.querySelector('#pipe-preview-out');
      var swatchesEl = view.querySelector('#pipe-swatches');
      var metricsEl = view.querySelector('#pipe-metrics');

      stageCanvas.width = PW; stageCanvas.height = PH;
      outCanvas.width = PW; outCanvas.height = PH;
      var stageCtx = stageCanvas.getContext('2d');
      var outCtx = outCanvas.getContext('2d');
      var stageImg = stageCtx.createImageData(PW, PH);
      var outImg = outCtx.createImageData(PW, PH);
      var baseScene = CL.scenes.ocio(PW, PH);

      // State
      var mode = 'explore';
      var probeId = P.probes[0].id;
      var debugId = P.debugPresets[0].id;
      var slots = P.order.slice();
      var dockIds = [];
      var selectedSlot = 0;
      var pickedChipId = null;
      var hintSlot = -1;
      var hintMessage = '';
      var timer = null;
      var followCamera = true;
      var lastOutSig = '';
      var lastStageSig = '';
      var evalResult = null;

      // 3D viewport
      var scene3d = new CL.Pipeline3D(viewportEl, {
        stages: c.stages,
        onSelectSlot: function (idx) {
          stop();
          handleSlotClick(idx, true);
        }
      });

      function currentProbe() {
        for (var i = 0; i < P.probes.length; i++) {
          if (P.probes[i].id === probeId) return P.probes[i];
        }
        return P.probes[0];
      }

      function computeDockFromSlots() {
        var used = {};
        slots.forEach(function (id) { if (id) used[id] = true; });
        var remaining = P.order.filter(function (id) { return !used[id]; });
        dockIds = mode === 'reconstruct' ? shuffle(remaining) : remaining;
      }

      function firstEmptySlot() {
        for (var i = 0; i < slots.length; i++) {
          if (!slots[i]) return i;
        }
        return -1;
      }

      function setMode(nextMode) {
        stop();
        mode = nextMode;
        pickedChipId = null;
        hintSlot = -1;
        hintMessage = '';

        modeBtns.forEach(function (b) {
          var on = b.getAttribute('data-mode') === mode;
          b.classList.toggle('active', on);
          b.setAttribute('aria-selected', on ? 'true' : 'false');
        });

        if (mode === 'explore') {
          slots = P.order.slice();
          dockIds = [];
          selectedSlot = 0;
          workbenchEl.hidden = true;
        } else if (mode === 'reconstruct') {
          slots = [null, null, null, null, null, null, null, null, null, null];
          computeDockFromSlots();
          selectedSlot = 0;
          workbenchEl.hidden = false;
          debugBarEl.hidden = true;
          dockLabelEl.textContent = 'Available stages (click or drag into dashed slots above)';
          resetBtn.textContent = 'Scramble';
        } else if (mode === 'debug') {
          loadDebugPreset(debugId);
          workbenchEl.hidden = false;
          debugBarEl.hidden = false;
          dockLabelEl.textContent = 'Missing stages (click or drag to fix)';
          resetBtn.textContent = 'Reset case';
        }

        presetBtns.forEach(function (x) { x.classList.toggle('active', x.getAttribute('data-preset') === 'full'); });
        scene3d.setCameraPreset('full', false);
        lastOutSig = '';
        lastStageSig = '';
        refresh();
      }

      function loadDebugPreset(id) {
        debugId = id;
        var preset = P.debugPresets[0];
        for (var i = 0; i < P.debugPresets.length; i++) {
          if (P.debugPresets[i].id === id) { preset = P.debugPresets[i]; break; }
        }
        slots = preset.slots.slice();
        computeDockFromSlots();
        pickedChipId = null;
        hintSlot = -1;
        hintMessage = '';

        // Select the first problematic slot so the user immediately sees the clue
        var firstEmpty = firstEmptySlot();
        if (firstEmpty >= 0) selectedSlot = firstEmpty;
        else {
          var res = P.eval(slots, currentProbe().rgb);
          selectedSlot = res.warnings.length ? res.warnings[0].slotIndex : 7;
        }
      }

      function placeStageInSlot(stageId, slotIdx) {
        if (mode === 'explore' || !stageId || slotIdx < 0 || slotIdx >= slots.length) return;
        var prevIdx = slots.indexOf(stageId);
        var displaced = slots[slotIdx];

        if (prevIdx >= 0) {
          // Moving a stage already on the track -> swap cleanly
          slots[prevIdx] = displaced;
          slots[slotIdx] = stageId;
        } else {
          // Placing from dock -> return displaced stage (if any) to dock
          slots[slotIdx] = stageId;
          dockIds = dockIds.filter(function (id) { return id !== stageId; });
          if (displaced) dockIds.push(displaced);
        }

        pickedChipId = null;
        hintSlot = -1;
        hintMessage = '';
        selectedSlot = slotIdx;

        // Auto-advance target highlight to next empty slot in reconstruct
        var nextEmpty = firstEmptySlot();
        if (mode === 'reconstruct' && nextEmpty >= 0 && !displaced) {
          selectedSlot = nextEmpty;
        }

        lastOutSig = '';
        lastStageSig = '';
        refresh();
      }

      function removeSlot(slotIdx) {
        if (mode === 'explore' || !slots[slotIdx]) return;
        var removed = slots[slotIdx];
        slots[slotIdx] = null;
        if (dockIds.indexOf(removed) < 0) dockIds.push(removed);
        pickedChipId = null;
        hintSlot = -1;
        hintMessage = '';
        selectedSlot = slotIdx;
        lastOutSig = '';
        lastStageSig = '';
        refresh();
      }

      function swapSlots(a, b) {
        if (mode === 'explore' || a === b || a < 0 || b < 0 || a >= slots.length || b >= slots.length) return;
        var tmp = slots[a];
        slots[a] = slots[b];
        slots[b] = tmp;
        pickedChipId = null;
        hintSlot = -1;
        hintMessage = '';
        selectedSlot = b;
        lastOutSig = '';
        lastStageSig = '';
        refresh();
      }

      function flyToSlotIfFollow(idx) {
        if (!followCamera) return;
        presetBtns.forEach(function (x) { x.classList.remove('active'); });
        scene3d.focusSlot(idx, false);
      }

      function handleSlotClick(idx) {
        if (mode !== 'explore' && pickedChipId) {
          placeStageInSlot(pickedChipId, idx);
          return;
        }
        selectedSlot = idx;
        flyToSlotIfFollow(idx);
        lastStageSig = '';
        refresh();
      }

      function triggerHint() {
        if (mode === 'explore') return;
        var mismatchIdx = -1;
        for (var i = 0; i < P.order.length; i++) {
          if (slots[i] !== P.order[i]) { mismatchIdx = i; break; }
        }
        if (mismatchIdx < 0) {
          hintSlot = -1;
          hintMessage = 'All 10 stages are already in the right positions!';
          refresh();
          return;
        }
        var expectedId = P.order[mismatchIdx];
        if (hintSlot === mismatchIdx) {
          // Second click on Hint for the same slot places the expected stage cleanly
          placeStageInSlot(expectedId, mismatchIdx);
          if (followCamera) scene3d.focusSlot(mismatchIdx, false);
          return;
        }
        hintSlot = mismatchIdx;
        selectedSlot = mismatchIdx;
        hintMessage = 'Slot ' + String(mismatchIdx + 1).padStart(2, '0') + ' (' + stageMap[expectedId].name + '): ' +
          HINT_CLUES[expectedId] + ' (Click Hint again to place it.)';
        presetBtns.forEach(function (x) { x.classList.remove('active'); });
        scene3d.focusSlot(mismatchIdx, false);
        refresh();
      }

      function renderProbes() {
        probesEl.innerHTML = '';
        P.probes.forEach(function (pr) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'chip' + (pr.id === probeId ? ' on' : '');
          b.setAttribute('data-probe', pr.id);
          b.setAttribute('aria-pressed', pr.id === probeId ? 'true' : 'false');
          b.innerHTML = '<i></i>' + esc(pr.label);
          b.addEventListener('click', function () {
            probeId = pr.id;
            refresh();
          });
          probesEl.appendChild(b);
        });
      }

      function renderDebugBar() {
        if (mode !== 'debug') return;
        debugBarEl.innerHTML = '<span class="label">Broken cases</span>';
        var wrap = document.createElement('div');
        wrap.className = 'chips';
        P.debugPresets.forEach(function (dp) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'chip' + (dp.id === debugId ? ' on' : '');
          b.setAttribute('data-debug', dp.id);
          b.setAttribute('aria-pressed', dp.id === debugId ? 'true' : 'false');
          b.textContent = dp.label;
          b.addEventListener('click', function () {
            loadDebugPreset(dp.id);
            lastOutSig = '';
            lastStageSig = '';
            refresh();
          });
          wrap.appendChild(b);
        });
        debugBarEl.appendChild(wrap);
      }

      function renderSlotsStrip() {
        slotsEl.innerHTML = '';
        for (var i = 0; i < P.order.length; i++) {
          (function (idx) {
            var stageId = slots[idx];
            var stageMeta = stageId ? stageMap[stageId] : null;
            var sr = evalResult.slots[idx];
            var isSel = idx === selectedSlot;
            var isHint = idx === hintSlot;
            var hasWarn = stageMeta && sr && !sr.ok;

            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pipe-slot' +
              (stageMeta ? ' side-' + stageMeta.side : ' is-empty') +
              (isSel ? ' active' : '') +
              (isHint ? ' is-hint' : '') +
              (hasWarn ? ' has-warn' : '');
            btn.setAttribute('role', 'listitem');
            btn.setAttribute('aria-current', isSel ? 'step' : 'false');
            btn.innerHTML =
              '<span class="pipe-slot-num">' + String(idx + 1).padStart(2, '0') + '</span>' +
              '<span class="pipe-slot-name">' + esc(stageMeta ? stageMeta.name : 'Empty slot') + '</span>' +
              (hasWarn ? '<span class="badge warn">!</span>' : '');

            if (mode !== 'explore') {
              if (stageMeta) {
                btn.draggable = true;
                btn.addEventListener('dragstart', function (e) {
                  e.dataTransfer.setData('text/plain', 'slot:' + idx);
                  e.dataTransfer.effectAllowed = 'move';
                });
              }
              btn.addEventListener('dragover', function (e) {
                e.preventDefault();
                btn.classList.add('drag-over');
              });
              btn.addEventListener('dragleave', function () {
                btn.classList.remove('drag-over');
              });
              btn.addEventListener('drop', function (e) {
                e.preventDefault();
                btn.classList.remove('drag-over');
                var payload = e.dataTransfer.getData('text/plain') || '';
                if (payload.indexOf('dock:') === 0) {
                  placeStageInSlot(payload.slice(5), idx);
                } else if (payload.indexOf('slot:') === 0) {
                  swapSlots(parseInt(payload.slice(5), 10), idx);
                }
              });
            }

            btn.addEventListener('click', function () {
              stop();
              handleSlotClick(idx, false);
            });
            slotsEl.appendChild(btn);
          })(i);
        }
      }

      function renderDock() {
        if (mode === 'explore') return;
        dockEl.innerHTML = '';

        if (!dockIds.length) {
          var doneNote = document.createElement('span');
          doneNote.className = 'muted';
          doneNote.textContent = evalResult.healthy
            ? 'All stages placed and healthy.'
            : 'All stages placed — inspect or swap highlighted nodes to fix order.';
          dockEl.appendChild(doneNote);
          return;
        }

        var expectedForHint = hintSlot >= 0 ? P.order[hintSlot] : null;
        dockIds.forEach(function (id) {
          var s = stageMap[id];
          var b = document.createElement('button');
          b.type = 'button';
          b.draggable = true;
          b.className = 'chip pipe-dock-chip side-' + s.side +
            (pickedChipId === id ? ' on' : '') +
            (expectedForHint === id ? ' is-hint' : '');
          b.setAttribute('aria-pressed', pickedChipId === id ? 'true' : 'false');
          b.innerHTML = '<i style="background:' +
            (s.side === 'scene' ? 'var(--green)' : s.side === 'storage' ? 'var(--amber)' : 'var(--accent)') +
            '"></i>' + esc(s.name);

          b.addEventListener('dragstart', function (e) {
            e.dataTransfer.setData('text/plain', 'dock:' + id);
            e.dataTransfer.effectAllowed = 'move';
          });
          b.addEventListener('click', function () {
            if (selectedSlot >= 0 && selectedSlot < slots.length && !slots[selectedSlot]) {
              placeStageInSlot(id, selectedSlot);
            } else if (pickedChipId === id) {
              pickedChipId = null;
              refresh();
            } else {
              pickedChipId = id;
              refresh();
            }
          });
          dockEl.appendChild(b);
        });
      }

      function renderStatusBanner() {
        if (mode === 'explore') return;
        var activeCount = slots.filter(Boolean).length;
        if (hintMessage) {
          statusEl.className = 'axes-status warn';
          statusEl.innerHTML = '<b>Hint</b> · ' + esc(hintMessage);
          return;
        }
        if (evalResult.healthy) {
          statusEl.className = 'axes-status ok';
          statusEl.innerHTML = '<b>Pipeline complete (10 / 10)</b> · Every conversion lines up cleanly from real-world light to the sRGB screen.';
          return;
        }
        if (evalResult.warnings.length) {
          statusEl.className = 'axes-status warn';
          statusEl.innerHTML = '<b>' + evalResult.warnings.length + ' handoff problem' + (evalResult.warnings.length > 1 ? 's' : '') +
            '</b> · ' + esc(evalResult.warnings[0].message);
          return;
        }
        statusEl.className = 'axes-status';
        statusEl.innerHTML = '<b>' + activeCount + ' / 10 placed</b> · ' +
          esc(pickedChipId ? ('Click any slot above to place ' + stageMap[pickedChipId].name + '.') : 'Click a dashed slot above, then pick a stage chip (or drag & drop).');
      }

      function renderDetail() {
        var stageId = slots[selectedSlot];
        var sr = evalResult.slots[selectedSlot];

        if (!stageId) {
          var editHint = mode === 'explore' ? '' :
            '<p>Pick a stage block from the dock above (or drag it here) to fill Slot ' + String(selectedSlot + 1).padStart(2, '0') + '.</p>';
          detailEl.innerHTML = [
            '<div class="stage-detail-head">',
            '  <div class="stage-index">' + String(selectedSlot + 1).padStart(2, '0') + '</div>',
            '  <div class="stage-detail-title">',
            '    <div class="stage-side">empty slot · skipped step</div>',
            '    <h3>Empty slot (wire passes straight through)</h3>',
            '    <div class="stage-values">Unconverted signal arriving: ' + esc(sr.inState.domain) + ' / ' + esc(sr.inState.tf) + ' / ' + esc(sr.inState.gamut) + '</div>',
            '  </div>',
            '</div>',
            editHint,
            '<div class="why"><span>What happens when a step is missing</span>' +
              'Pixel numbers pass across this empty gap unchanged, so the next stage reads them under the wrong color assumptions.' +
            '</div>'
          ].join('\n');
          return;
        }

        var s = stageMap[stageId];
        var placeNote = (stageId === 'scene') ? 'On set'
          : (stageId === 'sensor' || stageId === 'log' || stageId === 'file') ? 'Inside camera'
          : (stageId === 'display') ? 'Grading monitor'
          : 'Studio computer';
        var sideLabel = placeNote + ' · ' + (
          s.side === 'scene' ? 'scene-referred (linear light)' :
          s.side === 'storage' ? 'log / file storage domain' : 'display-referred (screen)'
        );

        var editControls = '';
        if (mode !== 'explore') {
          editControls = [
            '<div class="pipe-slot-actions">',
            '  <button class="btn btn-small" id="slot-move-left" type="button"' + (selectedSlot === 0 ? ' disabled' : '') + '>← Move</button>',
            '  <button class="btn btn-small" id="slot-remove" type="button">Remove</button>',
            '  <button class="btn btn-small" id="slot-move-right" type="button"' + (selectedSlot === slots.length - 1 ? ' disabled' : '') + '>Move →</button>',
            '</div>'
          ].join('');
        }

        var inExp = explainFormat(sr.inState.domain, sr.inState.tf, sr.inState.gamut);
        var diagHtml = '';
        if (sr.warnings && sr.warnings.length) {
          diagHtml = '<div class="pipe-diag warn"><span class="badge warn">Handoff mismatch</span> ' +
            esc(sr.warnings.join(' ')) + '</div>';
        } else {
          diagHtml = '<div class="pipe-diag ok"><span class="badge ok">Handoff valid</span> Receives ' +
            esc(inExp.domain + ' · ' + inExp.tf + ' · ' + inExp.gamut) + '</div>';
        }

        var fileExampleHtml = '';
        if (stageId === 'file') {
          fileExampleHtml = [
            '<div class="pipe-file-tags">',
            '  <div class="pipe-file-tags-head">',
            '    <span class="label">What file metadata tags actually look like</span>',
            '    <a class="btn btn-small" href="#/ocio">Inspect interactive file headers →</a>',
            '  </div>',
            '  <div class="pipe-file-examples">',
            '    <div class="pipe-tag-card">',
            '      <div class="pipe-tag-title">Camera (.mxf)</div>',
            '      <code class="pipe-tag-code">Transfer: LogC3 (EI 800)<br>Primaries: ARRI AWG3<br>WhiteBal: 5600K</code>',
            '    </div>',
            '    <div class="pipe-tag-card">',
            '      <div class="pipe-tag-title">Video (.mp4 colr)</div>',
            '      <code class="pipe-tag-code">primaries: 1 (bt709)<br>transfer: 1 (bt709) / 16 (PQ)<br>range: 0 (tv 16–235)</code>',
            '    </div>',
            '    <div class="pipe-tag-card">',
            '      <div class="pipe-tag-title">VFX (.exr header)</div>',
            '      <code class="pipe-tag-code">channels: R,G,B (16f)<br>chromaticities: AP1 D60<br>compression: piz</code>',
            '    </div>',
            '  </div>',
            '</div>'
          ].join('\n');
        }

        var stageRouteMap = {
          log: { href: '#/transfer', label: 'Explore 03 · Transfer Functions →' },
          idt: { href: '#/ocio', label: 'Inspect 06 · OCIO Read IDTs →' },
          working: { href: '#/two-axes', label: 'Explore 05 · The Two Axes →' },
          grade: { href: '#/grade', label: 'Open 09 · Grading & Look →' },
          rrt: { href: '#/tonemap', label: 'Open 07 · Tone Mapping (RRT) →' },
          odt: { href: '#/odt', label: 'Open 08 · Display Output (ODT) →' },
          sensor: { href: '#/sensor', label: 'Explore 10 · Sensors →' }
        };
        var stageJump = stageRouteMap[stageId]
          ? '<div class="pipe-jump-row"><a class="btn btn-small" href="' + stageRouteMap[stageId].href + '">' + esc(stageRouteMap[stageId].label) + '</a></div>'
          : '';

        detailEl.innerHTML = [
          '<div class="stage-detail-head">',
          '  <div class="stage-index">' + String(selectedSlot + 1).padStart(2, '0') + '</div>',
          '  <div class="stage-detail-title">',
          '    <div class="stage-side side-' + s.side + '">' + sideLabel + '</div>',
          '    <h3>' + esc(s.name) + '</h3>',
          '    <div class="stage-values">' + esc(s.values) + '</div>',
          '  </div>',
          editControls,
          '</div>',
          diagHtml,
          '<p>' + esc(s.body) + '</p>',
          stageJump,
          fileExampleHtml,
          '<div class="why"><span>Why it matters</span>' + esc(s.why) + '</div>'
        ].join('\n');
        if (CL.ui && CL.ui.colorizeTerms) CL.ui.colorizeTerms(detailEl.parentElement);

        if (mode !== 'explore') {
          var leftBtn = detailEl.querySelector('#slot-move-left');
          var remBtn = detailEl.querySelector('#slot-remove');
          var rightBtn = detailEl.querySelector('#slot-move-right');
          if (leftBtn) leftBtn.addEventListener('click', function () { swapSlots(selectedSlot, selectedSlot - 1); });
          if (remBtn) remBtn.addEventListener('click', function () { removeSlot(selectedSlot); });
          if (rightBtn) rightBtn.addEventListener('click', function () { swapSlots(selectedSlot, selectedSlot + 1); });
        }
      }

      function renderPlateToCanvas(img, ctx, stopIndex) {
        var data = img.data;
        var n = PW * PH;
        for (var p = 0; p < n; p++) {
          var ap1 = [baseScene[p * 3], baseScene[p * 3 + 1], baseScene[p * 3 + 2]];
          var out = P.evalPixel(slots, ap1, stopIndex);
          data[p * 4]     = Math.round(C.clamp(out.rgb[0], 0, 1) * 255);
          data[p * 4 + 1] = Math.round(C.clamp(out.rgb[1], 0, 1) * 255);
          data[p * 4 + 2] = Math.round(C.clamp(out.rgb[2], 0, 1) * 255);
          data[p * 4 + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
      }

      function renderVisuals() {
        var sr = evalResult.slots[selectedSlot];
        var stageId = slots[selectedSlot];
        var stageName = stageId ? stageMap[stageId].name : ('Slot ' + String(selectedSlot + 1).padStart(2, '0'));
        stageTitleEl.textContent = 'Raw numbers at ' + stageName;
        stageBadgeEl.className = 'badge' + (sr.outState.tf === 'srgb' && sr.outState.domain === 'display' ? ' ok' : ' warn');
        stageBadgeEl.textContent = sr.outState.tf + ' · ' + sr.outState.gamut;

        outBadgeEl.className = 'badge ' + (evalResult.healthy ? 'ok' : 'warn');
        outBadgeEl.textContent = evalResult.healthy ? 'sRGB OK' : (evalResult.warnings.length ? 'Broken chain' : 'Incomplete');

        var slotsSig = slots.map(function (id) { return id || '_'; }).join(',');
        var stageSig = slotsSig + '@' + selectedSlot;
        if (stageSig !== lastStageSig) {
          lastStageSig = stageSig;
          renderPlateToCanvas(stageImg, stageCtx, selectedSlot);
        }
        if (slotsSig !== lastOutSig) {
          lastOutSig = slotsSig;
          renderPlateToCanvas(outImg, outCtx, slots.length - 1);
          scene3d.setMonitorCanvas(outCanvas);
        }

        // Probe swatches + clear explanation of raw preview vs final screen
        var probe = currentProbe();
        var stagePeak = Math.max(sr.outState.rgb[0], sr.outState.rgb[1], sr.outState.rgb[2]);
        var outPeak = Math.max(evalResult.final.rgb[0], evalResult.final.rgb[1], evalResult.final.rgb[2]);

        var plateHelp = sr.outState.tf === 'linear' && sr.outState.domain === 'scene'
          ? 'Left shows raw linear numbers sent directly to an sRGB monitor without tone mapping—that is why shadows look dark and the bright window clips white. Right shows the final result at the end of your chain.'
          : sr.outState.tf === 'logc3'
            ? 'Left shows raw LogC3 storage codes sent straight to screen without decoding or tone mapping—notice the pale, washed-out gray look. Right shows the final output at the end of your chain.'
            : 'Left shows the image leaving this stage; right shows the final picture arriving at the studio monitor.';
        plateNoteEl.textContent = probe.desc + '. ' + plateHelp;

        swatchesEl.innerHTML = [
          '<div class="pipe-swatch-item">',
          '  <span class="pipe-swatch-box" style="background:' + swatchCss(sr.outState.rgb) + '"></span>',
          '  <div><div class="label">' + esc(probe.label) + ' leaving here</div><code>' + esc(fmtRgb(sr.outState.rgb)) + '</code>' +
            (stagePeak > 1.001 ? ' <span class="badge warn">HDR &gt; 1.0</span>' : '') + '</div>',
          '</div>',
          '<div class="pipe-swatch-item">',
          '  <span class="pipe-swatch-box" style="background:' + swatchCss(evalResult.final.rgb) + '"></span>',
          '  <div><div class="label">Final monitor pixel</div><code>' + esc(fmtRgb(evalResult.final.rgb)) + '</code>' +
            (outPeak > 1.001 ? ' <span class="badge warn">Clipped</span>' : '') + '</div>',
          '</div>'
        ].join('');

        // Telemetry metrics (using lab.css .readout-grid / .metric)
        var extraLabel = 'Code / brightness';
        var extraVal = '—';
        if (sr.outState.domain === 'storage') {
          extraLabel = '10-bit integer file (0–1023)';
          extraVal = sr.outState.rgb.map(function (v) { return Math.round(C.clamp(v, 0, 1) * 1023); }).join(' · ');
        } else if (stageId === 'display' || sr.outState.tf === 'srgb') {
          extraLabel = '8-bit screen · light emitted';
          var codes = sr.outState.rgb.map(function (v) { return Math.round(C.clamp(v, 0, 1) * 255); }).join(' · ');
          var nits = evalResult.final.emittedNits[1].toFixed(1) + ' nits';
          extraVal = codes + ' (' + nits + ')';
        } else {
          extraLabel = 'Brightness vs. 18% gray';
          extraVal = (stagePeak > 0 ? (Math.log2(stagePeak / 0.18) >= 0 ? '+' : '') + Math.log2(stagePeak / 0.18).toFixed(1) + ' stops' : '−∞ stops');
        }

        var outMeta = explainFormat(sr.outState.domain, sr.outState.tf, sr.outState.gamut);
        metricsEl.innerHTML = [
          '<div class="metric"><span>Arriving here</span><b>' + esc(sr.inState.domain + ' · ' + sr.inState.tf + ' · ' + sr.inState.gamut) + '</b></div>',
          '<div class="metric"><span>Leaving here</span><b>' + esc(sr.outState.domain + ' · ' + sr.outState.tf + ' · ' + sr.outState.gamut) + '</b></div>',
          '<div class="metric"><span>RGB values out</span><b>' + esc(fmtRgb(sr.outState.rgb)) + '</b></div>',
          '<div class="metric"><span>' + esc(extraLabel) + '</span><b>' + esc(extraVal) + '</b></div>',
          '<div class="metric wide"><span>What this output format means</span><b>' + esc(outMeta.domain + ' · ' + outMeta.tf + ' · ' + outMeta.gamut) + '</b></div>'
        ].join('');
      }

      function refresh() {
        evalResult = P.eval(slots, currentProbe().rgb);
        renderProbes();
        renderDebugBar();
        renderSlotsStrip();
        renderDock();
        renderStatusBanner();
        renderDetail();
        renderVisuals();
        scene3d.updatePipeline(slots, evalResult, {
          selectedSlot: selectedSlot,
          targetSlot: mode === 'explore' ? -1 : selectedSlot,
          hintSlot: hintSlot,
          showDisplaySplits: mode === 'explore'
        });
      }

      function stop() {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        scene3d.setPlaying(false);
        playBtn.textContent = 'Play';
        playBtn.setAttribute('aria-pressed', 'false');
      }

      function play() {
        if (timer) { stop(); return; }
        scene3d.setPlaying(true);
        playBtn.textContent = 'Pause';
        playBtn.setAttribute('aria-pressed', 'true');
        timer = setInterval(function () {
          if (selectedSlot >= slots.length - 1) {
            stop();
            return;
          }
          selectedSlot++;
          flyToSlotIfFollow(selectedSlot);
          refresh();
        }, 1250);
      }

      // Bindings
      modeBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          setMode(b.getAttribute('data-mode'));
        });
      });

      presetBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          var key = b.getAttribute('data-preset');
          presetBtns.forEach(function (x) { x.classList.toggle('active', x === b); });
          scene3d.setCameraPreset(key, false);
        });
      });

      followEl.addEventListener('change', function () {
        followCamera = !!followEl.checked;
        if (followCamera) flyToSlotIfFollow(selectedSlot);
      });

      playBtn.addEventListener('click', play);
      prevBtn.addEventListener('click', function () {
        stop();
        selectedSlot = (selectedSlot - 1 + slots.length) % slots.length;
        flyToSlotIfFollow(selectedSlot);
        refresh();
      });
      nextBtn.addEventListener('click', function () {
        stop();
        selectedSlot = (selectedSlot + 1) % slots.length;
        flyToSlotIfFollow(selectedSlot);
        refresh();
      });

      hintBtn.addEventListener('click', triggerHint);
      resetBtn.addEventListener('click', function () {
        if (mode === 'reconstruct') setMode('reconstruct');
        else if (mode === 'debug') {
          loadDebugPreset(debugId);
          lastOutSig = '';
          lastStageSig = '';
          refresh();
        }
      });

      // Allow dropping onto 3D viewport directly (places onto selected/first empty slot)
      viewportEl.addEventListener('dragover', function (e) {
        if (mode !== 'explore') e.preventDefault();
      });
      viewportEl.addEventListener('drop', function (e) {
        if (mode === 'explore') return;
        e.preventDefault();
        var payload = e.dataTransfer.getData('text/plain') || '';
        if (payload.indexOf('dock:') === 0) {
          var dst = slots[selectedSlot] ? firstEmptySlot() : selectedSlot;
          if (dst < 0) dst = selectedSlot;
          placeStageInSlot(payload.slice(5), dst);
        }
      });

      function onKey(e) {
        if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stop();
          selectedSlot = (selectedSlot - 1 + slots.length) % slots.length;
          flyToSlotIfFollow(selectedSlot);
          refresh();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          stop();
          selectedSlot = (selectedSlot + 1) % slots.length;
          flyToSlotIfFollow(selectedSlot);
          refresh();
        } else if (mode !== 'explore' && /^[0-9]$/.test(e.key)) {
          var num = e.key === '0' ? 9 : parseInt(e.key, 10) - 1;
          selectedSlot = num;
          flyToSlotIfFollow(selectedSlot);
          refresh();
        } else if (mode !== 'explore' && (e.key === 'Delete' || e.key === 'Backspace')) {
          if (slots[selectedSlot]) {
            e.preventDefault();
            removeSlot(selectedSlot);
          }
        } else if (mode !== 'explore' && (e.key === 'h' || e.key === 'H')) {
          triggerHint();
        }
      }

      view.addEventListener('keydown', onKey);
      view.setAttribute('tabindex', '-1');

      refresh();

      return function cleanup() {
        stop();
        view.removeEventListener('keydown', onKey);
        scene3d.dispose();
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
