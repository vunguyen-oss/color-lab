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
  // Spectral Term Color Coding (matches Prism UI domains)
  // -------------------------------------------------------------------------
  var TERM_GROUPS = [
    { cls: 'term-input', label: 'Camera / Input / Log', color: '#ff7eb3',
      terms: ['Input Device Transform', 'ARRIRAW', 'LogC4', 'LogC3', 'S-Log3', 'ACEScct', 'ACEScc', 'demosaicing', 'debayering', 'Bayer', 'IDT', 'RAW'] },
    { cls: 'term-tone', label: 'Tone Mapping / Highlight Roll-off', color: '#ffbe55',
      terms: ['Reference Rendering Transform', 'Tone Mapping', 'Tone Map', 'Display LUT', 'Show LUT', 'Kodak 2383', 'Shoulder', 'Toe', 'headroom', 'RRT'] },
    { cls: 'term-scene', label: 'Scene-Linear Physics / Light', color: '#57e8a9',
      terms: ['scene-referred', 'scene-linear', 'ACES2065-1', 'ACEScg', '18% gray', 'Bradford', 'Metamerism', 'Metamer', 'SPD', 'AP1', 'AP0', 'D60', 'D65'] },
    { cls: 'term-mgmt', label: 'OCIO / LUTs / Math', color: '#5ad7ff',
      terms: ['OpenColorIO', 'Shaper Sandwich', 'Transfer Function', 'CIE XYZ', 'OCIO', 'LUTs', 'LUT', '.cube', 'LMT', 'CDL', 'Gamut', 'Chroma', 'Luma', '4:2:0', '4:4:4', 'DCT', 'Gamma', 'Slope', 'Offset', 'Power'] },
    { cls: 'term-odt', label: 'Display / ODT Targets', color: '#c792ff',
      terms: ['Output Device Transform', 'View Transform', 'display-referred', 'Rec.2100', 'Rec.2020', 'Rec.709', 'DCI-P3', 'P3-D65', 'ST 2084', 'HDR10', 'sRGB', 'PQ', 'HLG', 'ODT', 'DSM', 'nits'] },
    { cls: 'term-warn', label: 'Clip / Traps', color: '#ff6e6e',
      terms: ['DOMAIN_MAX', 'Double Gamma', 'hue skew', 'clipping', 'clipped', 'banding'] }
  ];

  var TERM_META = {};
  var TERM_PATTERNS = [];
  TERM_GROUPS.forEach(function (g) {
    g.terms.forEach(function (t) {
      TERM_META[t.toLowerCase()] = g;
      var escRe = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
      if (t.charAt(0) === '.') {
        TERM_PATTERNS.push(escRe + '\\b');
      } else {
        TERM_PATTERNS.push('\\b' + escRe + '\\b');
      }
    });
  });
  TERM_PATTERNS.sort(function (a, b) { return b.length - a.length; });
  var TERM_RE = new RegExp('(' + TERM_PATTERNS.join('|') + ')', 'g');

  // Case-sensitive guard for short uppercase acronyms so common English words never misfire
  var EXACT_CASE_SET = {
    idt: 'IDT', rrt: 'RRT', odt: 'ODT', lmt: 'LMT', cdl: 'CDL', ocio: 'OCIO',
    lut: 'LUT', luts: 'LUTs', raw: 'RAW', spd: 'SPD', dct: 'DCT', pq: 'PQ',
    hlg: 'HLG', dsm: 'DSM', ap0: 'AP0', ap1: 'AP1', d60: 'D60', d65: 'D65',
    hdr10: 'HDR10', domain_max: 'DOMAIN_MAX'
  };

  function termSpecFor(match) {
    var key = match.replace(/\s+/g, ' ').toLowerCase();
    if (EXACT_CASE_SET[key] && match !== EXACT_CASE_SET[key]) return null;
    return TERM_META[key] || null;
  }

  function colorizeTextNode(node) {
    var val = node.nodeValue;
    if (!val || val.length < 2) return;
    TERM_RE.lastIndex = 0;
    var m;
    var last = 0;
    var frag = null;
    while ((m = TERM_RE.exec(val)) !== null) {
      var spec = termSpecFor(m[0]);
      if (!spec) continue;
      if (!frag) frag = document.createDocumentFragment();
      if (m.index > last) frag.appendChild(document.createTextNode(val.slice(last, m.index)));
      var span = document.createElement('span');
      span.className = 'term ' + spec.cls;
      span.title = spec.label;
      span.textContent = m[0];
      frag.appendChild(span);
      last = m.index + m[0].length;
    }
    if (frag) {
      if (last < val.length) frag.appendChild(document.createTextNode(val.slice(last)));
      node.parentNode.replaceChild(frag, node);
    }
  }

  function colorizeTerms(rootEl) {
    if (!rootEl || !rootEl.querySelectorAll || !document.createTreeWalker) return;
    var targets = rootEl.querySelectorAll(
      '.lede, .callout p, .try-list, .quiz-card summary, .quiz-card p, ' +
      '.deep-body p, .deep-list li, .deep-check p, .pg-item p, ' +
      '.demo-note, .readout-note, .spd-hint, .gamma-explain, ' +
      '.stage-detail p, .stage-detail .why, .odt-honest p, .nuke-cp-n'
    );
    var skipRe = /^(CODE|A|BUTTON|SCRIPT|STYLE|INPUT|SELECT|TEXTAREA)$/;
    for (var i = 0; i < targets.length; i++) {
      var el = targets[i];
      var walker = document.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */, null, false);
      var nodes = [];
      var n;
      while ((n = walker.nextNode())) {
        var cur = n.parentNode;
        var blocked = false;
        while (cur && cur !== el) {
          if (skipRe.test(cur.nodeName) || (cur.classList && (cur.classList.contains('term') || cur.classList.contains('q-num') || cur.classList.contains('badge')))) {
            blocked = true;
            break;
          }
          cur = cur.parentNode;
        }
        if (!blocked) nodes.push(n);
      }
      for (var j = 0; j < nodes.length; j++) colorizeTextNode(nodes[j]);
    }
  }

  // -------------------------------------------------------------------------
  // Shared UI
  // -------------------------------------------------------------------------
  CL.terms = { groups: TERM_GROUPS, lookup: termSpecFor };

  CL.ui = {
    prismKey: function () {
      return '<div class="prism-key"><span class="prism-key-lbl">Prism term colors</span>' +
        TERM_GROUPS.map(function (g) {
          return '<span class="pk"><i style="background:' + g.color + '"></i>' + esc(g.label) + '</span>';
        }).join('') +
        '</div>';
    },

    moduleShell: function (mod, content, demoHTML) {
      var hasExtras = !!(content.tryThis || content.quiz || content.deep || content.deeper);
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
        hasExtras ? CL.ui.prismKey() : '',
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
            '<span class="q-text">' + esc(q.q) + '</span></summary><p>' + esc(q.a) + '</p></details>';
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
    },

    colorizeTerms: colorizeTerms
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
      CL.ui.colorizeTerms(view);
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
