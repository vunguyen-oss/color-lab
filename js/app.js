/* Color Lab — shell, router, progress, shared UI */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  var modules = CL.lessons.modules;
  var groups = CL.lessons.groups;

  var STORAGE_KEY = 'colorlab.progress.v1';
  var memoryProgress = {};
  var storageOK = true;

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function getProgress() {
    if (!storageOK) return Object.assign({}, memoryProgress);
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
    } catch (e) {
      storageOK = false;
      return Object.assign({}, memoryProgress);
    }
  }

  function setProgress(p) {
    memoryProgress = Object.assign({}, p);
    if (!storageOK) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    } catch (e) {
      storageOK = false;
    }
  }

  // -------------------------------------------------------------------------
  // Shared UI
  // -------------------------------------------------------------------------
  CL.ui = {
    moduleShell: function (mod, content, demoHTML) {
      return [
        '<article class="module" data-module="' + mod.id + '">',
        '  <header class="module-head">',
        '    <div class="kicker">' + esc(content.kicker || mod.kicker) + '</div>',
        '    <h1>' + esc(content.title || mod.title) + '</h1>',
        '    <p class="lede">' + esc(content.lede) + '</p>',
        '  </header>',
        '  <div class="callout">',
        '    <div class="callout-label">Core takeaway (plain English)</div>',
        '    <p>' + esc(content.oneSentence) + '</p>',
        '  </div>',
        demoHTML,
        '  <section class="extras">',
        CL.ui.tryThis(content.tryThis),
        CL.ui.quiz(content.quiz),
        CL.ui.deeper(content, mod.id),
        '  </section>',
        '  <div class="module-foot">',
        '    <button class="btn btn-complete" data-complete="' + mod.id + '">Mark complete</button>',
        '    <a class="btn btn-ghost" href="#/pipeline">Back to the pipeline</a>',
        '  </div>',
        '</article>'
      ].join('\n');
    },

    tryThis: function (items) {
      if (!items || !items.length) return '';
      return [
        '<section class="block try-block">',
        '  <div class="block-head"><span class="block-num">01</span><h2>Experiment & observe</h2></div>',
        '  <ol class="try-list">',
        items.map(function (t) { return '    <li>' + t + '</li>'; }).join('\n'),
        '  </ol>',
        '</section>'
      ].join('\n');
    },

    quiz: function (items) {
      if (!items || !items.length) return '';
      return [
        '<section class="block quiz-block">',
        '  <div class="block-head"><span class="block-num">02</span><h2>Quick self-check</h2></div>',
        '  <div class="quiz-grid">',
        items.map(function (q, i) {
          return '    <details class="quiz-card"><summary><span class="q-num">Q' + (i + 1) + '</span>' +
            esc(q.q) + '</summary><p>' + esc(q.a) + '</p></details>';
        }).join('\n'),
        '  </div>',
        '</section>'
      ].join('\n');
    },

    deeper: function (content, modId) {
      if (!content) return '';
      if (CL.deep && CL.deep.render) return CL.deep.render(content, modId);
      if (!content.deeper) return '';
      return [
        '<section class="block deeper-block">',
        '  <div class="block-head"><span class="block-num">03</span><h2>Go deeper (technical terms &amp; math)</h2></div>',
        '  <p>' + esc(content.deeper) + '</p>',
        '</section>'
      ].join('\n');
    },

    glossary: function (items, title) {
      if (!items || !items.length) return '';
      var rows = items.map(function (it) {
        var dot = it.color
          ? '<i class="pg-dot' + (it.dash ? ' is-dash' : '') + '" style="' +
            (it.dash ? 'border-color:' + esc(it.color) : 'background:' + esc(it.color)) + '"></i>'
          : '';
        return '<div class="pg-item">' +
          '<div class="pg-term">' + dot + '<b>' + esc(it.term) + '</b></div>' +
          '<p>' + esc(it.desc) + '</p>' +
          '</div>';
      }).join('');
      return '<div class="plot-glossary">' +
        (title ? '<div class="pg-title">' + esc(title) + '</div>' : '') +
        '<div class="pg-grid">' + rows + '</div>' +
        '</div>';
    }
  };

  // -------------------------------------------------------------------------
  // Navigation
  // -------------------------------------------------------------------------
  function renderNav() {
    var progress = getProgress();
    var nav = document.getElementById('nav');
    var html = '';
    groups.forEach(function (group) {
      html += '<div class="nav-group"><div class="nav-group-label">' + esc(group.label) + '</div>';
      group.ids.forEach(function (id) {
        var m = CL.lessons.byId(id);
        var done = progress[id];
        var soon = m.status === 'soon';
        html += '<a class="nav-item' + (done ? ' done' : '') + (soon ? ' soon' : '') + '" href="#/' + m.id + '" data-route="' + m.id + '">' +
          '<span class="nav-num">' + esc(m.numLabel || String(m.num).padStart(2, '0')) + '</span>' +
          '<span class="nav-title">' + esc(m.title) + '</span>' +
          '<span class="nav-status">' + (done ? '✓' : soon ? 'soon' : '') + '</span>' +
          '</a>';
      });
      html += '</div>';
    });
    nav.innerHTML = html;
  }

  function updateProgressPill() {
    var progress = getProgress();
    var courseMods = modules.filter(function (m) { return !m.isRef; });
    var done = courseMods.filter(function (m) { return progress[m.id]; }).length;
    document.getElementById('progress-pill').innerHTML =
      '<span class="pill-dot"></span>' + done + ' / ' + courseMods.length + ' modules';
  }

  function setActiveNav(route) {
    Array.prototype.forEach.call(document.querySelectorAll('.nav-item'), function (a) {
      a.classList.toggle('active', a.getAttribute('data-route') === route);
    });
  }

  function bindComplete(mod) {
    var btn = document.querySelector('[data-complete="' + mod.id + '"]');
    if (!btn) return;
    var progress = getProgress();
    var apply = function (on) {
      btn.textContent = on ? 'Completed ✓' : 'Mark complete';
      btn.classList.toggle('is-done', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    };
    apply(!!progress[mod.id]);
    btn.addEventListener('click', function () {
      var p = getProgress();
      if (p[mod.id]) delete p[mod.id]; else p[mod.id] = true;
      setProgress(p);
      apply(!!p[mod.id]);
      renderNav();
      setActiveNav(mod.id);
      updateProgressPill();
      document.dispatchEvent(new CustomEvent('colorlab:progress'));
    });
  }

  // -------------------------------------------------------------------------
  // Placeholder
  // -------------------------------------------------------------------------
  var SHIP = {};

  function placeholder(mod) {
    var ship = SHIP[mod.id] || 'M2';
    return [
      '<article class="module placeholder-page">',
      '  <header class="module-head">',
      '    <div class="kicker">' + esc(mod.kicker) + '</div>',
      '    <h1>' + esc(mod.title) + '</h1>',
      '    <p class="lede">' + esc(mod.teaser) + '</p>',
      '  </header>',
      '  <div class="placeholder-card">',
      '    <div class="placeholder-badge">' + ship + '</div>',
      '    <h2>Widget not loaded</h2>',
      '    <p>All twelve modules are built. If you see this page, the widget for this route failed to mount; open the pipeline or the self-test and check the console.</p>',
      '    <div class="milestone-row">',
      '      <span class="milestone">Fallback page</span>',
      '    </div>',
      '    <a class="btn btn-accent" href="#/pipeline">Back to the pipeline</a>',
      '  </div>',
      '</article>'
    ].join('\n');
  }

  // -------------------------------------------------------------------------
  // Router
  // -------------------------------------------------------------------------
  function currentRoute() {
    var h = location.hash.replace(/^#\/?/, '');
    return h || 'pipeline';
  }

  function render() {
    if (CL.app.cleanup) {
      try { CL.app.cleanup(); } catch (e) { /* noop */ }
      CL.app.cleanup = null;
    }

    var route = currentRoute();
    var view = document.getElementById('view');
    var breadcrumb = document.getElementById('breadcrumb');
    setActiveNav(route);
    document.body.classList.remove('nav-open');

    if (route === 'selftest') {
      breadcrumb.textContent = 'Quality gate / Self-test';
      view.innerHTML = '';
      CL.widgets.selftest.mount(view);
      window.scrollTo(0, 0);
      return;
    }

    var mod = CL.lessons.byId(route);
    if (!mod) {
      location.hash = '#/pipeline';
      return;
    }

    breadcrumb.textContent = mod.isRef
      ? ('Reference / ' + mod.title)
      : ('Module ' + String(mod.num).padStart(2, '0') + ' / ' + mod.title);
    view.innerHTML = '';

    if (mod.status === 'ready' && CL.widgets[mod.id]) {
      CL.app.cleanup = CL.widgets[mod.id].mount(view, mod);
      bindComplete(mod);
      if (CL.deep) CL.deep.paint(view);
    } else {
      view.innerHTML = placeholder(mod);
    }

    window.scrollTo(0, 0);
  }

  // -------------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------------
  CL.app = { cleanup: null, getProgress: getProgress };

  document.getElementById('menu-toggle').addEventListener('click', function () {
    document.body.classList.toggle('nav-open');
  });

  document.getElementById('nav-scrim').addEventListener('click', function () {
    document.body.classList.remove('nav-open');
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') document.body.classList.remove('nav-open');
  });

  document.getElementById('reset-progress').addEventListener('click', function () {
    if (!window.confirm('Reset all module progress?')) return;
    memoryProgress = {};
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* noop */ }
    renderNav();
    updateProgressPill();
    render();
  });

  renderNav();
  updateProgressPill();
  window.addEventListener('hashchange', render);
  render();

  if ('serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () { /* noop */ });
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
