/* Color Lab — Module 0: The Pipeline */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  CL.widgets = CL.widgets || {};

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  CL.widgets.pipeline = {
    mount: function (view, mod) {
      var c = CL.lessons.content.pipeline;

      var demo = [
        '<div class="demo panel pipeline-demo">',
        '  <div class="demo-head">',
        '    <div>',
        '      <div class="label">Interactive</div>',
        '      <h2>Follow a photon</h2>',
        '    </div>',
        '    <div class="demo-controls">',
        '      <button class="btn btn-icon" id="pipe-prev" aria-label="Previous stage">←</button>',
        '      <button class="btn btn-accent" id="pipe-play" aria-pressed="false">Play</button>',
        '      <button class="btn btn-icon" id="pipe-next" aria-label="Next stage">→</button>',
        '    </div>',
        '  </div>',
        '  <div class="pipeline-legend">',
        '    <span><i class="dot scene"></i> scene-referred</span>',
        '    <span><i class="dot storage"></i> storage / transport</span>',
        '    <span><i class="dot display"></i> display-referred</span>',
        '    <span class="legend-hint">Click a stage, or use ← →</span>',
        '  </div>',
        '  <div class="pipeline-scroll" id="pipe-scroll">',
        '    <div class="pipeline" id="pipe-track"></div>',
        '  </div>',
        '  <div class="stage-detail" id="pipe-detail"></div>',
        '</div>'
      ].join('\n');

      view.innerHTML = CL.ui.moduleShell(mod, c, demo);

      var track = view.querySelector('#pipe-track');
      var detail = view.querySelector('#pipe-detail');
      var playBtn = view.querySelector('#pipe-play');
      var prevBtn = view.querySelector('#pipe-prev');
      var nextBtn = view.querySelector('#pipe-next');
      var buttons = [];
      var current = 0;
      var timer = null;

      c.stages.forEach(function (stage, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'stage side-' + stage.side;
        b.setAttribute('aria-label', stage.name + ' — ' + stage.short);
        b.innerHTML = '<span class="stage-num">' + String(i + 1).padStart(2, '0') + '</span>' +
                      '<span class="stage-name">' + esc(stage.name) + '</span>' +
                      '<span class="stage-short">' + esc(stage.short) + '</span>';
        b.addEventListener('click', function () {
          stop();
          select(i, true);
        });
        track.appendChild(b);
        buttons.push(b);
        if (i < c.stages.length - 1) {
          var arrow = document.createElement('span');
          arrow.className = 'pipe-arrow';
          arrow.setAttribute('aria-hidden', 'true');
          arrow.textContent = '→';
          track.appendChild(arrow);
        }
      });

      function select(i, scroll) {
        current = (i + c.stages.length) % c.stages.length;
        buttons.forEach(function (b, j) {
          b.classList.toggle('active', j === current);
          b.setAttribute('aria-current', j === current ? 'step' : 'false');
        });
        var s = c.stages[current];
        var sideLabel = s.side === 'scene' ? 'scene-referred' :
                        s.side === 'storage' ? 'storage / transport' : 'display-referred';
        detail.innerHTML = [
          '<div class="stage-detail-head">',
          '  <div class="stage-index">' + String(current + 1).padStart(2, '0') + '</div>',
          '  <div class="stage-detail-title">',
          '    <div class="stage-side side-' + s.side + '">' + sideLabel + '</div>',
          '    <h3>' + esc(s.name) + '</h3>',
          '    <div class="stage-values">' + esc(s.values) + '</div>',
          '  </div>',
          '</div>',
          '<p>' + esc(s.body) + '</p>',
          '<div class="why"><span>Why it matters</span>' + esc(s.why) + '</div>'
        ].join('\n');
        if (scroll) {
          var scroll = view.querySelector('#pipe-scroll');
          if (scroll) {
            var left = buttons[current].offsetLeft - scroll.clientWidth / 2 + buttons[current].offsetWidth / 2;
            scroll.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
          }
        }
        prevBtn.disabled = false;
        nextBtn.disabled = false;
      }

      function stop() {
        if (timer) {
          clearInterval(timer);
          timer = null;
        }
        playBtn.textContent = 'Play';
        playBtn.setAttribute('aria-pressed', 'false');
      }

      function play() {
        if (timer) { stop(); return; }
        playBtn.textContent = 'Pause';
        playBtn.setAttribute('aria-pressed', 'true');
        timer = setInterval(function () {
          if (current >= c.stages.length - 1) {
            stop();
            return;
          }
          select(current + 1, true);
        }, 1100);
      }

      playBtn.addEventListener('click', play);
      prevBtn.addEventListener('click', function () { stop(); select(current - 1, true); });
      nextBtn.addEventListener('click', function () { stop(); select(current + 1, true); });

      function onKey(e) {
        if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
        if (e.key === 'ArrowLeft') { stop(); select(current - 1, true); }
        if (e.key === 'ArrowRight') { stop(); select(current + 1, true); }
      }
      view.addEventListener('keydown', onKey);
      view.setAttribute('tabindex', '-1');

      select(0, false);
      return function cleanup() {
        stop();
        view.removeEventListener('keydown', onKey);
      };
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
