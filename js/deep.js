/* Color Lab — "Go deeper": optional depth cards + tiny canvas figures.
 * Classic script, no dependencies. Content lives in data/lessons.js (`deep`),
 * figures are drawn on demand from CL.color / CL.cie so nothing is hard-coded
 * that the maths already knows.
 */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};

  var STORE_KEY = 'colorlab.deep.v1';

  var COL = {
    bg: '#0b0d18',
    ink: '#edf2ff',
    muted: '#a1acc8',
    faint: '#6c7794',
    grid: 'rgba(170,195,255,0.08)',
    line: 'rgba(170,195,255,0.18)',
    green: '#57e8a9',
    amber: '#ffbe55',
    blue: '#5ad7ff',
    purple: '#c792ff',
    red: '#ff6e6e',
    white: '#ffffff'
  };

  var TAG_CLASS = {
    'Math': 'math',
    'Failure mode': 'fail',
    'On set': 'set',
    'Practice': 'set'
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---- open/closed memory (separate from module progress) -------------------
  function readStore() {
    try { return JSON.parse(root.localStorage.getItem(STORE_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }

  function writeStore(obj) {
    try { root.localStorage.setItem(STORE_KEY, JSON.stringify(obj)); } catch (e) { /* file:// may block */ }
  }

  function remember(modId, idx, open) {
    var s = readStore();
    var arr = s[modId] || [];
    var at = arr.indexOf(idx);
    if (open && at === -1) arr.push(idx);
    if (!open && at !== -1) arr.splice(at, 1);
    s[modId] = arr;
    writeStore(s);
  }

  // ---- markup --------------------------------------------------------------
  function paragraphs(body) {
    if (!body) return '';
    var list = typeof body === 'string' ? body.split(/\n\s*\n/) : body;
    return list.filter(function (p) { return String(p).trim().length; }).map(function (p) {
      return '<p>' + esc(String(p).trim()) + '</p>';
    }).join('');
  }

  function bullets(items) {
    if (!items || !items.length) return '';
    return '<ul class="deep-list">' + items.map(function (t) {
      return '<li>' + esc(t) + '</li>';
    }).join('') + '</ul>';
  }

  function figureBlock(fig) {
    if (!fig) return '';
    var id = typeof fig === 'string' ? fig : fig.id;
    var caption = typeof fig === 'string' ? '' : (fig.caption || '');
    if (!id || !FIGS[id]) return '';
    return '<figure class="deep-fig">' +
      '<canvas data-fig="' + esc(id) + '" width="900" height="360" role="img" aria-label="' +
      esc(caption || id) + '"></canvas>' +
      (caption ? '<figcaption>' + esc(caption) + '</figcaption>' : '') +
      '</figure>';
  }

  function checkBlock(check) {
    if (!check || !check.q) return '';
    return '<details class="deep-check"><summary>Check yourself</summary>' +
      '<p class="deep-q">' + esc(check.q) + '</p>' +
      '<p class="deep-a">' + esc(check.a || '') + '</p></details>';
  }

  function actionBlock(action, modId) {
    if (!action || !action.id) return '';
    return '<div class="deep-actions"><button type="button" class="btn btn-small deep-load-btn"' +
      ' data-deep-mod="' + esc(modId) + '" data-deep-action="' + esc(action.id) + '">' +
      esc(action.label || 'Load in lab ↑') + '</button></div>';
  }

  function render(content, modId) {
    var blocks = content && content.deep;
    if (!blocks || !blocks.length) {
      // Legacy single-paragraph fallback (older lesson files).
      if (content && content.deeper) {
        return '<section class="block deeper-block">' +
          '<div class="block-head"><span class="block-num">03</span><h2>Go deeper</h2></div>' +
          '<p>' + esc(content.deeper) + '</p></section>';
      }
      return '';
    }

    var openIdx = readStore()[modId] || [];
    var cards = blocks.map(function (b, i) {
      var tag = TAG_CLASS[b.tag] || 'math';
      var open = openIdx.indexOf(i) !== -1;
      return [
        '<details class="deep-card' + (open ? ' is-open' : '') + '"' +
          ' data-deep="' + esc(modId) + '" data-deep-idx="' + i + '"' +
          (open ? ' open' : '') + '>',
        '  <summary>',
        '    <span class="deep-tag tag-' + tag + '">' + esc(b.tag || 'Math') + '</span>',
        '    <span class="deep-title">' + esc(b.title) + '</span>',
        '    <span class="deep-mark" aria-hidden="true"></span>',
        '  </summary>',
        '  <div class="deep-body">',
        paragraphs(b.body),
        bullets(b.bullets),
        figureBlock(b.figure),
        actionBlock(b.action, modId),
        checkBlock(b.check),
        '  </div>',
        '</details>'
      ].join('\n');
    }).join('\n');

    return [
      '<section class="block deeper-block">',
      '  <div class="block-head"><span class="block-num">03</span><h2>Go deeper (industry terms &amp; math)</h2>' +
        '<span class="deep-count">' + blocks.length + ' cards</span></div>',
      '  <p class="deep-intro">Optional deep-dive cards. Open any card for step-by-step math, edge cases, and plain-English definitions of industry jargon.</p>',
      cards,
      '</section>'
    ].join('\n');
  }

  // ---- painting ------------------------------------------------------------
  function paint(scope) {
    if (!scope || !scope.querySelectorAll) return;

    Array.prototype.forEach.call(scope.querySelectorAll('canvas[data-fig]'), function (c) {
      if (c.getAttribute('data-drawn')) return;
      var fn = FIGS[c.getAttribute('data-fig')];
      if (!fn) return;
      var ctx = c.getContext('2d');
      if (!ctx) return;
      try {
        ctx.clearRect(0, 0, c.width, c.height);
        fn(ctx, c.width, c.height);
        c.setAttribute('data-drawn', '1');
      } catch (e) {
        // A broken figure must never take the lesson down.
        c.setAttribute('data-failed', '1');
      }
    });

    Array.prototype.forEach.call(scope.querySelectorAll('.deep-card[data-deep]'), function (el) {
      if (el.getAttribute('data-bound')) return;
      el.setAttribute('data-bound', '1');
      el.addEventListener('toggle', function () {
        el.classList.toggle('is-open', el.open);
        remember(el.getAttribute('data-deep'), +el.getAttribute('data-deep-idx'), el.open);
      });
    });

    Array.prototype.forEach.call(scope.querySelectorAll('.deep-load-btn[data-deep-action]'), function (btn) {
      if (btn.getAttribute('data-bound')) return;
      btn.setAttribute('data-bound', '1');
      btn.addEventListener('click', function () {
        btn.dispatchEvent(new CustomEvent('colorlab:deep-load', {
          bubbles: true,
          detail: {
            modId: btn.getAttribute('data-deep-mod'),
            actionId: btn.getAttribute('data-deep-action')
          }
        }));
      });
    });
  }

  // ---- canvas helpers ------------------------------------------------------
  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function frame(ctx, w, h, title) {
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.strokeRect(12.5, 12.5, w - 25, h - 25);
    if (title) {
      ctx.fillStyle = COL.ink;
      ctx.font = 'bold 21px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(title, 30, 46);
    }
  }

  function axisLabel(ctx, text, x, y, color) {
    ctx.fillStyle = color || COL.faint;
    ctx.font = '11px monospace';
    ctx.fillText(text, x, y);
  }

  function text(ctx, str, x, y, color, font) {
    ctx.fillStyle = color || COL.muted;
    ctx.font = font || '12px monospace';
    ctx.fillText(str, x, y);
  }

  function polyline(ctx, pts, color, width, dash) {
    if (!pts.length) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 2;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Figures
  // ---------------------------------------------------------------------------
  var FIGS = {};

  // 1. Domain x encoding: the two axes
  FIGS.axes = function (ctx, W, H) {
    frame(ctx, W, H, 'A color space is two axes: domain × encoding');
    var cw = 330, ch = 104, x0 = 172, y0 = 98, gx = 16, gy = 26;

    var cols = ['linear', 'encoded'];
    var rows = ['scene-\nreferred', 'display-\nreferred'];
    for (var c = 0; c < 2; c++) {
      ctx.fillStyle = COL.muted;
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(cols[c], x0 + c * (cw + gx) + cw / 2, 82);
    }
    ctx.textAlign = 'right';
    for (var r = 0; r < 2; r++) {
      ctx.fillStyle = COL.muted;
      ctx.font = '12px monospace';
      var lines = rows[r].split('\n');
      for (var l = 0; l < lines.length; l++) {
        ctx.fillText(lines[l], x0 - 14, y0 + r * (ch + gy) + 52 + l * 15);
      }
    }
    ctx.textAlign = 'left';

    var cells = [
      { r: 0, c: 0, color: COL.green, title: 'Scene-linear', sub: 'ACEScg · AP1', note: 'the maths lives here' },
      { r: 0, c: 1, color: COL.amber, title: 'Scene + log', sub: 'camera file · LogC3 / AWG3', note: 'storage, not a look' },
      { r: 1, c: 0, color: COL.blue, title: 'Display-linear', sub: 'RRT output, before the ODT', note: '0 … 1, but no gamut yet' },
      { r: 1, c: 1, color: COL.blue, title: 'Display + encoded', sub: 'sRGB codes · 0 … 255', note: 'what the viewer sees' }
    ];

    cells.forEach(function (cell) {
      var x = x0 + cell.c * (cw + gx);
      var y = y0 + cell.r * (ch + gy);
      ctx.fillStyle = hexA(cell.color, 0.07);
      roundRect(ctx, x, y, cw, ch, 10);
      ctx.fill();
      ctx.strokeStyle = hexA(cell.color, 0.5);
      ctx.lineWidth = 1.4;
      roundRect(ctx, x, y, cw, ch, 10);
      ctx.stroke();
      text(ctx, cell.title, x + 16, y + 30, COL.ink, 'bold 18px monospace');
      text(ctx, cell.sub, x + 16, y + 52, COL.muted, '12px monospace');
      text(ctx, cell.note, x + 16, y + 78, cell.color, '12px monospace');
    });
  };

  // 2. Quantisation step vs scene light
  FIGS.logQuant = function (ctx, W, H) {
    var C = CL.color;
    frame(ctx, W, H, 'One code value, measured in stops');
    var L = 72, R = 602, T = 96, B = 310;

    function X(s) { return L + (s + 10) / 14 * (R - L); }
    function Y(d) {
      var lo = Math.log10(0.0014), hi = Math.log10(4);
      return B - (Math.log10(Math.min(4, Math.max(d, 0.0014))) - lo) / (hi - lo) * (B - T);
    }

    ctx.strokeStyle = COL.grid;
    ctx.lineWidth = 1;
    for (var s = -10; s <= 4; s += 2) {
      ctx.beginPath();
      ctx.moveTo(X(s), T);
      ctx.lineTo(X(s), B);
      ctx.stroke();
      axisLabel(ctx, (s > 0 ? '+' : '') + s, X(s) - 8, B + 18);
    }
    [0.003, 0.01, 0.03, 0.1, 0.3, 1, 3].forEach(function (v) {
      ctx.beginPath();
      ctx.moveTo(L, Y(v));
      ctx.lineTo(R, Y(v));
      ctx.stroke();
      axisLabel(ctx, String(v), L - 46, Y(v) + 4);
    });
    ctx.strokeStyle = COL.line;
    ctx.strokeRect(L + 0.5, T + 0.5, R - L, B - T);

    // Useful landmarks: 18% gray (-2.47 st) and linear clip ceiling (0 st = 1.0)
    [
      { stop: Math.log2(0.18), label: '18% gray', color: COL.faint },
      { stop: 0, label: 'linear clips >1.0', color: hexA(COL.amber, 0.55) }
    ].forEach(function (m) {
      ctx.save();
      ctx.strokeStyle = m.color;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(X(m.stop), T);
      ctx.lineTo(X(m.stop), B);
      ctx.stroke();
      ctx.restore();
      axisLabel(ctx, m.label, X(m.stop) + 4, T + 13, m.color);
    });

    axisLabel(ctx, 'scene stops · 0 = 1.0 diffuse white', L, B + 38, COL.muted);
    axisLabel(ctx, 'stops per code', L, T - 12, COL.muted);
    axisLabel(ctx, 'less banding ↓', L + 108, T - 12, COL.faint);

    // 8-bit linear: code 1 sits at 1/255 (-7.99 st); darker shadows crush to 0; clips > 1.0 (0 st)
    var lin8 = [];
    for (var a = Math.log2(1 / 255); a <= 0.0001; a += 0.08) {
      var lv8 = Math.min(254 / 255, Math.pow(2, a));
      lin8.push([X(a), Y(Math.log2((lv8 + 1 / 255) / lv8))]);
    }
    polyline(ctx, lin8, COL.amber, 2.4);
    ctx.fillStyle = COL.amber;
    ctx.beginPath();
    ctx.arc(lin8[0][0], lin8[0][1], 3.5, 0, Math.PI * 2);
    ctx.fill();
    axisLabel(ctx, 'code 1', lin8[0][0] + 6, lin8[0][1] - 6, COL.amber);

    // 10-bit linear (dashed): same 1,024-code budget as LogC3, still starves shadows & clips > 1.0
    var lin10 = [];
    for (var a10 = Math.log2(1 / 1023); a10 <= 0.0001; a10 += 0.08) {
      var lv10 = Math.min(1022 / 1023, Math.pow(2, a10));
      lin10.push([X(a10), Y(Math.log2((lv10 + 1 / 1023) / lv10))]);
    }
    polyline(ctx, lin10, COL.amber, 1.5, [5, 4]);

    // 10-bit LogC3: smooth continuous differential step width across -10 to +4 stops
    var lg = [];
    for (var b = -10; b <= 4.001; b += 0.08) {
      var v0 = Math.pow(2, b);
      var v1 = C.logc3.decode(Math.min(1, C.logc3.encode(v0) + 1 / 1023));
      if (v1 > v0) lg.push([X(b), Y(Math.log2(v1 / v0))]);
    }
    polyline(ctx, lg, COL.blue, 2.5);

    // legend (fits cleanly inside 624..880 px)
    var lx = 626;
    text(ctx, '8-bit linear (solid)', lx, 108, COL.amber, 'bold 12px monospace');
    text(ctx, '1 code = 1/255 · ends at -8 st', lx, 125, COL.muted, '11px monospace');
    text(ctx, 'darker shadows crush to 0', lx, 141, COL.faint, '11px monospace');

    text(ctx, '10-bit linear (dashed)', lx, 174, COL.amber, 'bold 12px monospace');
    text(ctx, '1 code = 1/1023 · same bits as Log', lx, 191, COL.muted, '11px monospace');
    text(ctx, 'half its steps wasted -1..0; clips >1', lx, 207, COL.faint, '11px monospace');

    text(ctx, '10-bit LogC3 (solid blue)', lx, 240, COL.blue, 'bold 12px monospace');
    text(ctx, '~0.013 stops/code (-4 to +5.8 st)', lx, 257, COL.muted, '11px monospace');
    text(ctx, 'linear toe bends near -6.6 st,', lx, 273, COL.faint, '11px monospace');
    text(ctx, 'keeping gradients past -10 st smooth', lx, 289, COL.faint, '11px monospace');
  };

  // 3. Gamut triangles on the locus
  FIGS.triangles = function (ctx, W, H) {
    frame(ctx, W, H, 'Gamut is geometry, not a feeling');
    var C = CL.color, CI = CL.cie;
    var X = function (x) { return 60 + x / 0.8 * 540; };
    var Y = function (y) { return 320 - y / 0.9 * 230; };

    var locus = CI.locus;
    ctx.beginPath();
    locus.forEach(function (p, i) { if (i === 0) ctx.moveTo(X(p[0]), Y(p[1])); else ctx.lineTo(X(p[0]), Y(p[1])); });
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    var sets = [
      { p: C.primaries.rec709, color: 'rgba(255,255,255,0.55)', label: 'Rec.709', dash: null },
      { p: C.primaries.p3, color: COL.purple, label: 'DCI-P3', dash: null },
      { p: C.primaries.ap1, color: COL.green, label: 'ACES AP1', dash: null },
      { p: { r: [0.708, 0.292], g: [0.170, 0.797], b: [0.131, 0.046] }, color: COL.blue, label: 'Rec.2020', dash: [6, 5] }
    ];

    sets.forEach(function (set) {
      ctx.save();
      ctx.beginPath();
      [set.p.r, set.p.g, set.p.b].forEach(function (pt, i) {
        if (i === 0) ctx.moveTo(X(pt[0]), Y(pt[1])); else ctx.lineTo(X(pt[0]), Y(pt[1]));
      });
      ctx.closePath();
      ctx.strokeStyle = set.color;
      ctx.lineWidth = 2;
      if (set.dash) ctx.setLineDash(set.dash);
      ctx.stroke();
      ctx.restore();
    });

    var d65 = C.xyzToXy(C.white.D65);
    ctx.beginPath();
    ctx.arc(X(d65[0]), Y(d65[1]), 3.5, 0, Math.PI * 2);
    ctx.fillStyle = COL.white;
    ctx.fill();

    var lx = 640;
    text(ctx, 'Primaries + white point', lx, 110, COL.ink, 'bold 13px monospace');
    text(ctx, 'define the matrix, not the image.', lx, 128, COL.muted, '11px monospace');
    sets.forEach(function (set, i) {
      ctx.strokeStyle = set.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(lx, 158 + i * 34);
      ctx.lineTo(lx + 26, 158 + i * 34);
      ctx.stroke();
      text(ctx, set.label, lx + 36, 163 + i * 34, COL.ink, '12px monospace');
    });
    text(ctx, 'AP1 is wide but real;', lx, 312, COL.green, '11px monospace');
    text(ctx, 'AP0 reaches outside the locus.', lx, 328, COL.green, '11px monospace');
  };

  // 4. CDL: slope, offset, power
  FIGS.cdl = function (ctx, W, H) {
    frame(ctx, W, H, 'CDL: slope → offset → power');
    var C = CL.color;
    var gp = (C.pipeline && C.pipeline.gradeParams) || { slope: 1.12, offset: 0.015, power: 1.08 };
    var L = 72, R = 560, T = 96, B = 306;
    var X = function (v) { return L + v * (R - L); };
    var Y = function (v) { return B - v / 1.2 * (B - T); };

    ctx.strokeStyle = COL.grid;
    for (var i = 0; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(L + i * (R - L) / 5, T);
      ctx.lineTo(L + i * (R - L) / 5, B);
      ctx.stroke();
      axisLabel(ctx, (i / 5).toFixed(1), L + i * (R - L) / 5 - 8, B + 18);
    }
    [0, 0.3, 0.6, 0.9, 1.2].forEach(function (v) {
      ctx.beginPath();
      ctx.moveTo(L, Y(v));
      ctx.lineTo(R, Y(v));
      ctx.stroke();
      axisLabel(ctx, v.toFixed(1), L - 34, Y(v) + 4);
    });
    ctx.strokeStyle = COL.line;
    ctx.strokeRect(L + 0.5, T + 0.5, R - L, B - T);
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = hexA(COL.red, 0.5);
    ctx.beginPath();
    ctx.moveTo(L, Y(1));
    ctx.lineTo(R, Y(1));
    ctx.stroke();
    ctx.setLineDash([]);
    axisLabel(ctx, '1.0 clip ceiling', R - 102, Y(1) - 6, hexA(COL.red, 0.85));

    var identity = [[X(0), Y(0)], [X(1), Y(1)]];
    polyline(ctx, identity, 'rgba(255,255,255,0.25)', 1.2, [4, 4]);
    axisLabel(ctx, 'y = x (identity)', X(0.70), Y(0.64), COL.faint);

    function sample(fn, max) {
      var pts = [];
      for (var k = 0; k <= 100; k++) {
        var v = k / 100;
        var o = fn(v);
        if (o > max) break;
        pts.push([X(v), Y(Math.max(0, o))]);
      }
      return pts;
    }

    polyline(ctx, sample(function (v) { return v * gp.slope; }, 1.2), COL.amber, 1.7);
    polyline(ctx, sample(function (v) { return v + gp.offset; }, 1.2), COL.blue, 1.7);
    polyline(ctx, sample(function (v) { return Math.pow(v, gp.power); }, 1.2), COL.purple, 1.7);
    polyline(ctx, sample(function (v) {
      return Math.pow(v * gp.slope + gp.offset, gp.power);
    }, 1.2), COL.green, 2.7);

    var lx = 590;
    text(ctx, 'Curve legend · 1 pixel step-by-step', lx, 112, COL.ink, 'bold 12px monospace');
    var vin = 0.4;
    var steps = [
      ['input', vin, COL.faint],
      ['× slope', vin * gp.slope, COL.amber],
      ['+ offset', vin * gp.slope + gp.offset, COL.blue],
      ['^ power', Math.pow(vin * gp.slope + gp.offset, gp.power), COL.purple],
      ['full CDL', Math.pow(vin * gp.slope + gp.offset, gp.power), COL.green]
    ];
    steps.forEach(function (st, i) {
      var y = 138 + i * 26;
      ctx.fillStyle = st[2];
      ctx.fillRect(lx, y - 4, 8, 8);
      text(ctx, st[0], lx + 14, y + 4, COL.muted, '11px monospace');
      text(ctx, st[1].toFixed(3), lx + 80, y + 4, st[2], '11px monospace');
      ctx.fillStyle = hexA(st[2], 0.30);
      ctx.fillRect(lx + 130, y - 5, Math.min(1, st[1]) * 110, 9);
    });
    text(ctx, 'Order matters: offset inside', lx, 286, COL.faint, '10.5px monospace');
    text(ctx, 'power behaves very differently.', lx, 300, COL.faint, '10.5px monospace');
    text(ctx, 'slope ' + gp.slope + ' · offset ' + gp.offset + ' · power ' + gp.power, lx, 322, COL.faint, '10px monospace');
  };

  // 5. The RRT curve
  FIGS.hill = function (ctx, W, H) {
    var C = CL.color;
    frame(ctx, W, H, 'The RRT S-curve: Toe, 18% Gray, 1.0 Ref & Shoulder');
    var L = 72, R = 560, T = 96, B = 306;
    var X = function (s) { return L + (s + 8) / 12 * (R - L); };
    var Y = function (v) { return B - v * (B - T); };

    // Shaded Toe (-8..-4.2) and Shoulder (0..+4) bands
    ctx.fillStyle = hexA(COL.purple, 0.08);
    ctx.fillRect(X(-8), T, X(-4.2) - X(-8), B - T);
    ctx.fillStyle = hexA(COL.amber, 0.08);
    ctx.fillRect(X(0), T, X(4) - X(0), B - T);

    ctx.strokeStyle = COL.grid;
    for (var s = -8; s <= 4; s += 2) {
      ctx.beginPath();
      ctx.moveTo(X(s), T);
      ctx.lineTo(X(s), B);
      ctx.stroke();
      axisLabel(ctx, (s > 0 ? '+' : '') + s, X(s) - 8, B + 18);
    }
    [0, 0.25, 0.5, 0.75, 1].forEach(function (v) {
      ctx.beginPath();
      ctx.moveTo(L, Y(v));
      ctx.lineTo(R, Y(v));
      ctx.stroke();
      axisLabel(ctx, v.toFixed(2), L - 38, Y(v) + 4);
    });
    ctx.strokeStyle = COL.line;
    ctx.strokeRect(L + 0.5, T + 0.5, R - L, B - T);
    axisLabel(ctx, 'scene stops · 0 = 1.0 diffuse white', L, B + 38, COL.muted);
    axisLabel(ctx, 'display signal (0–1)', L, T - 12, COL.muted);

    // Linear clip comparison (dashed red)
    var clipPts = [];
    for (var kc = 0; kc <= 180; kc++) {
      var stc = -8 + kc / 180 * 12;
      clipPts.push([X(stc), Y(Math.min(1, Math.pow(2, stc)))]);
    }
    polyline(ctx, clipPts, hexA(COL.red, 0.75), 1.6, [5, 4]);

    // Smooth ACES RRT curve
    var curve = [];
    for (var k = 0; k <= 240; k++) {
      var st = -8 + k / 240 * 12;
      var v = Math.pow(2, st);
      curve.push([X(st), Y(C.hill.fit([v, v, v])[0])]);
    }
    polyline(ctx, curve, COL.blue, 2.8);

    // Landmarks: 18% gray & 1.0 diffuse white
    var g = Math.log2(0.18);
    var y18 = C.hill.fit([0.18, 0.18, 0.18])[0];
    var y1 = C.hill.fit([1, 1, 1])[0];

    ctx.strokeStyle = hexA(COL.amber, 0.65);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(X(g), B); ctx.lineTo(X(g), Y(y18)); ctx.lineTo(L, Y(y18)); ctx.stroke();
    ctx.strokeStyle = hexA(COL.green, 0.65);
    ctx.beginPath(); ctx.moveTo(X(0), B); ctx.lineTo(X(0), Y(y1)); ctx.lineTo(L, Y(y1)); ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath(); ctx.arc(X(g), Y(y18), 4.2, 0, Math.PI * 2); ctx.fillStyle = COL.amber; ctx.fill();
    ctx.beginPath(); ctx.arc(X(0), Y(y1), 4.2, 0, Math.PI * 2); ctx.fillStyle = COL.green; ctx.fill();

    // Headroom bracket at 0 stops (0.62 -> 1.00)
    ctx.strokeStyle = COL.green;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(X(0) + 10, Y(1)); ctx.lineTo(X(0) + 10, Y(y1)); ctx.stroke();
    text(ctx, '18% (' + y18.toFixed(2) + ')', X(g) + 8, Y(y18) + 14, COL.amber, '11px monospace');
    text(ctx, '1.0 white (' + y1.toFixed(2) + ' lin)', X(0) - 134, Y(y1) - 8, COL.green, '11px monospace');

    text(ctx, 'TOE', X(-7.6), T + 16, COL.purple, 'bold 11px monospace');
    text(ctx, 'SHOULDER (>1.0)', X(0.35), B - 12, COL.amber, 'bold 11px monospace');
    text(ctx, 'linear clip', X(0.45), Y(0.94), hexA(COL.red, 0.9), '10.5px monospace');

    // Glossary legend on the right (586..880)
    var lx = 588;
    text(ctx, 'Anatomy of the RRT Curve', lx, 108, COL.ink, 'bold 12px monospace');
    var terms = [
      { col: COL.purple, name: 'Toe (blacks)', line: 'Bottom bend shaping deep shadow snap' },
      { col: COL.amber, name: '18% Gray anchor', line: 'Middle gray (-2.5 st) held stable' },
      { col: COL.green, name: '1.0 White → 0.62 lin', line: 'Squeezed below 1.0 (~0.81 sRGB) for highlights' },
      { col: COL.blue, name: 'Shoulder (HDR roll)', line: 'Flattens +1..+8 st softly toward 1.0' },
      { col: COL.red, name: 'Linear Clip (dash)', line: 'Chops >1.0 highlights flat white' }
    ];
    terms.forEach(function (t, i) {
      var ty = 136 + i * 38;
      ctx.fillStyle = t.col;
      ctx.fillRect(lx, ty - 7, 8, 8);
      text(ctx, t.name, lx + 14, ty, COL.ink, 'bold 11px monospace');
      text(ctx, t.line, lx + 14, ty + 15, COL.muted, '10px monospace');
    });
  };

  // 6. Bayer mosaic
  FIGS.bayer = function (ctx, W, H) {
    frame(ctx, W, H, 'Bayer: one colour per photosite');
    var ox = 64, oy = 84, cell = 32, n = 8;

    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        var isR = r % 2 === 0 && c % 2 === 0;
        var isB = r % 2 === 1 && c % 2 === 1;
        var col = isR ? COL.red : isB ? COL.blue : COL.green;
        var x = ox + c * cell, y = oy + r * cell;
        ctx.fillStyle = hexA(col, 0.16);
        ctx.fillRect(x, y, cell - 2, cell - 2);
        ctx.strokeStyle = hexA(col, 0.4);
        ctx.strokeRect(x + 0.5, y + 0.5, cell - 3, cell - 3);
        text(ctx, isR ? 'R' : isB ? 'B' : 'G', x + 10, y + 22, col, 'bold 13px monospace');
      }
    }

    // per-pixel channels: sampled vs invented
    var px = 420;
    text(ctx, 'At one pixel', px, 110, COL.ink, 'bold 13px monospace');
    [['R', COL.red, false], ['G', COL.green, true], ['B', COL.blue, false]].forEach(function (ch, i) {
      var y = 140 + i * 36;
      ctx.strokeStyle = hexA(ch[1], ch[2] ? 0.9 : 0.35);
      ctx.fillStyle = hexA(ch[1], ch[2] ? 0.22 : 0.04);
      ctx.lineWidth = 1.5;
      ctx.fillRect(px, y, 26, 26);
      ctx.strokeRect(px + 0.5, y + 0.5, 25, 25);
      text(ctx, ch[0], px + 9, y + 19, ch[1], 'bold 12px monospace');
      text(ctx, ch[2] ? 'sampled' : 'invented by demosaic', px + 40, y + 18,
        ch[2] ? COL.muted : COL.faint, '12px monospace');
    });

    text(ctx, 'Half the photosites are green:', px, 286, COL.green, '12px monospace');
    text(ctx, 'luma detail matters more than', px, 304, COL.muted, '11px monospace');
    text(ctx, 'chroma, so green gets the extra.', px, 320, COL.muted, '11px monospace');
  };

  // 7. DCT basis
  FIGS.dct = function (ctx, W, H) {
    frame(ctx, W, H, 'DCT: low frequencies survive, high frequencies go');
    var ox = 64, oy = 80, tile = 30, gap = 3;

    for (var v = 0; v < 8; v++) {
      for (var u = 0; u < 8; u++) {
        var x0 = ox + u * (tile + gap);
        var y0 = oy + v * (tile + gap);
        for (var y = 0; y < 8; y++) {
          for (var x = 0; x < 8; x++) {
            var val = Math.cos((2 * x + 1) * u * Math.PI / 16) *
                      Math.cos((2 * y + 1) * v * Math.PI / 16);
            var g = Math.round((0.5 + 0.5 * val) * 210 + 20);
            ctx.fillStyle = 'rgb(' + g + ',' + g + ',' + g + ')';
            ctx.fillRect(x0 + x * (tile / 8), y0 + y * (tile / 8), tile / 8, tile / 8);
          }
        }
        ctx.strokeStyle = (u === 0 && v === 0) ? COL.green : 'rgba(255,255,255,0.12)';
        ctx.lineWidth = (u === 0 && v === 0) ? 2 : 1;
        ctx.strokeRect(x0 + 0.5, y0 + 0.5, tile - 1, tile - 1);
      }
    }

    var px = 410;
    text(ctx, '8×8 block → 64 coefficients', px, 108, COL.ink, 'bold 13px monospace');
    text(ctx, 'Top-left is DC: the block average.', px, 132, COL.muted, '11px monospace');
    text(ctx, 'Moving right/down raises frequency.', px, 148, COL.muted, '11px monospace');
    text(ctx, 'JPEG quantises each coefficient —', px, 186, COL.faint, '11px monospace');
    text(ctx, 'high frequencies are divided hard,', px, 202, COL.faint, '11px monospace');
    text(ctx, 'often to zero.', px, 218, COL.faint, '11px monospace');
    text(ctx, 'That is why edges ring and', px, 256, COL.faint, '11px monospace');
    text(ctx, 'flat areas go blocky first.', px, 272, COL.faint, '11px monospace');
    text(ctx, 'The basis is fixed; only the', px, 304, COL.faint, '11px monospace');
    text(ctx, 'quantisation table changes.', px, 320, COL.faint, '11px monospace');
  };

  // 8. OCIO chain
  FIGS.ocio = function (ctx, W, H) {
    frame(ctx, W, H, 'One config, explicit handoffs');
    var boxes = [
      { label: 'File', sub: 'LogC3 / AWG3', role: 'raw · data', color: COL.amber },
      { label: 'IDT', sub: 'decode camera', role: 'scene_linear in', color: COL.green },
      { label: 'ACEScg', sub: 'AP1 · scene-linear', role: 'scene_linear', color: COL.green },
      { label: 'View', sub: 'RRT + ODT', role: 'displays / views', color: COL.blue },
      { label: 'Display', sub: 'sRGB · 100 nits', role: 'display', color: COL.blue }
    ];
    var bw = 148, bh = 74, gap = 20, x0 = 52, y = 118;

    boxes.forEach(function (b, i) {
      var x = x0 + i * (bw + gap);
      ctx.fillStyle = hexA(b.color, 0.08);
      roundRect(ctx, x, y, bw, bh, 10);
      ctx.fill();
      ctx.strokeStyle = hexA(b.color, 0.55);
      ctx.lineWidth = 1.5;
      roundRect(ctx, x, y, bw, bh, 10);
      ctx.stroke();
      text(ctx, b.label, x + 14, y + 30, COL.ink, 'bold 17px monospace');
      text(ctx, b.sub, x + 14, y + 50, COL.muted, '11px monospace');
      text(ctx, b.role, x + 14, y + 96, b.color, '10px monospace');

      if (i < boxes.length - 1) {
        var ax = x + bw + 4;
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ax, y + bh / 2);
        ctx.lineTo(ax + gap - 10, y + bh / 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ax + gap - 10, y + bh / 2);
        ctx.lineTo(ax + gap - 16, y + bh / 2 - 4);
        ctx.moveTo(ax + gap - 10, y + bh / 2);
        ctx.lineTo(ax + gap - 16, y + bh / 2 + 4);
        ctx.stroke();
      }
    });

    // optional LMT
    var lmtX = x0 + 2 * (bw + gap) + 20;
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = hexA(COL.purple, 0.6);
    roundRect(ctx, lmtX, 236, 128, 36, 8);
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, 'LMT (optional look)', lmtX + 10, 259, COL.purple, '11px monospace');

    text(ctx, 'The config names every space and every path; the Read node picks the input;', 52, 316, COL.faint, '11px monospace');
    text(ctx, 'the display/view pair picks the output. No implicit conversions.', 52, 332, COL.faint, '11px monospace');
  };

  // 9. One RRT -> many hardware ODTs
  FIGS.odt = function (ctx, W, H) {
    var C = CL.color;
    frame(ctx, W, H, 'One device-independent RRT → multiple hardware ODTs');
    var sample = [16, 12, 8];
    var rrt = C.rrt(sample, 'aces');

    // Left: Master + RRT box
    var sx = 48, sy = 122, sw = 188, sh = 104;
    ctx.fillStyle = hexA(COL.green, 0.08);
    roundRect(ctx, sx, sy, sw, sh, 10); ctx.fill();
    ctx.strokeStyle = hexA(COL.green, 0.55); ctx.lineWidth = 1.5;
    roundRect(ctx, sx, sy, sw, sh, 10); ctx.stroke();
    text(ctx, 'ACEScg + RRT', sx + 14, sy + 28, COL.ink, 'bold 14px monospace');
    text(ctx, 'In [16, 12, 8]', sx + 14, sy + 50, COL.muted, '11px monospace');
    text(ctx, 'RRT [' + rrt.map(function (v) { return v.toFixed(2); }).join(', ') + ']', sx + 14, sy + 70, COL.blue, '11px monospace');
    text(ctx, 'AP1 display-linear', sx + 14, sy + 90, COL.faint, '10px monospace');

    // Right: 4 target ODT boxes using real C.odt.apply math
    var targets = [
      { id: 'srgb', name: 'sRGB Monitor', sub: 'Rec.709 · sRGB · 100 nit', col: COL.blue },
      { id: 'rec709_24', name: 'Rec.709 TV', sub: 'BT.709 · Gamma 2.4 sys', col: COL.green },
      { id: 'p3_cinema', name: 'DCI-P3 Cinema', sub: 'P3 primaries · Gamma 2.6', col: COL.purple },
      { id: 'pq_hdr', name: 'HDR10 / PQ', sub: 'Rec.2020 · PQ · 1,000 nit', col: COL.amber }
    ];
    var tx = 360, tw = 492, th = 46, gap = 12, ty0 = 72;
    targets.forEach(function (t, i) {
      var y = ty0 + i * (th + gap);
      var out = C.odt.apply(rrt, t.id).rgb;
      var css = 'rgb(' + out.map(function (v) { return Math.round(C.clamp(v, 0, 1) * 255); }).join(',') + ')';

      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(sx + sw + 4, sy + sh / 2);
      ctx.lineTo(tx - 8, y + th / 2);
      ctx.stroke();

      ctx.fillStyle = hexA(t.col, 0.08);
      roundRect(ctx, tx, y, tw, th, 8); ctx.fill();
      ctx.strokeStyle = hexA(t.col, 0.5);
      roundRect(ctx, tx, y, tw, th, 8); ctx.stroke();

      ctx.fillStyle = css;
      roundRect(ctx, tx + 10, y + 10, 26, 26, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      roundRect(ctx, tx + 10, y + 10, 26, 26, 5); ctx.stroke();

      text(ctx, t.name, tx + 48, y + 20, COL.ink, 'bold 12px monospace');
      text(ctx, t.sub, tx + 48, y + 36, COL.faint, '10px monospace');
      text(ctx, '[' + out.map(function (v) { return v.toFixed(3); }).join(', ') + ']', tx + 324, y + 27, t.col, '11px monospace');
    });

    text(ctx, 'Notice the RRT only runs ONCE; each ODT adapts that rendered image for its physical monitor.', 48, 326, COL.faint, '11px monospace');
  };

  // 10. Log Shaper Sandwich inside a linear Nuke comp
  FIGS.shaper = function (ctx, W, H) {
    frame(ctx, W, H, 'Why Log-wrapped LMTs do NOT ruin scene-linear compositing');

    // Outer dashed container for the single OCIOLookTransform / IP sandwich node
    ctx.save();
    ctx.strokeStyle = hexA(COL.amber, 0.5);
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.4;
    roundRect(ctx, 212, 76, 476, 174, 12);
    ctx.stroke();
    ctx.restore();
    text(ctx, 'INSIDE ONE LMT / LOOK NODE (SHAPER SANDWICH)', 230, 96, COL.amber, 'bold 11px monospace');

    var boxes = [
      { x: 34, y: 120, w: 146, h: 98, col: COL.blue, title: 'Nuke Comp', sub: 'Linear ACEScg', v1: 'Blur / Merge /', v2: 'Defocus [16,12,8]' },
      { x: 228, y: 116, w: 132, h: 106, col: COL.amber, title: '1. Log In', sub: 'ACEScct shaper', v1: 'Squeezes HDR', v2: '[16] → [0.78]' },
      { x: 384, y: 116, w: 132, h: 106, col: COL.purple, title: '2. 3D .cube', sub: 'DOMAIN [0..1]', v1: 'Reads grid safely', v2: 'Zero clip!' },
      { x: 540, y: 116, w: 132, h: 106, col: COL.amber, title: '3. Log Out', sub: 'Back to ACEScg', v1: 'Restores HDR', v2: '[0.78] → [~16]' },
      { x: 720, y: 120, w: 146, h: 98, col: COL.green, title: 'Out / Viewer', sub: 'STILL ACEScg!', v1: 'HDR intact →', v2: 'Viewer RRT+ODT' }
    ];

    boxes.forEach(function (b, idx) {
      ctx.fillStyle = hexA(b.col, 0.09);
      roundRect(ctx, b.x, b.y, b.w, b.h, 8); ctx.fill();
      ctx.strokeStyle = hexA(b.col, 0.6); ctx.lineWidth = 1.4;
      roundRect(ctx, b.x, b.y, b.w, b.h, 8); ctx.stroke();

      text(ctx, b.title, b.x + 12, b.y + 24, COL.ink, 'bold 12px monospace');
      text(ctx, b.sub, b.x + 12, b.y + 42, b.col, '10.5px monospace');
      text(ctx, b.v1, b.x + 12, b.y + 66, COL.muted, '10.5px monospace');
      text(ctx, b.v2, b.x + 12, b.y + 84, COL.ink, '10.5px monospace');

      if (idx < boxes.length - 1) {
        var nx = boxes[idx + 1].x;
        var ax1 = b.x + b.w + 4;
        var ax2 = nx - 6;
        var ay = b.y + b.h / 2;
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ax1, ay);
        ctx.lineTo(ax2, ay);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath();
        ctx.moveTo(ax2 + 4, ay);
        ctx.lineTo(ax2 - 4, ay - 4);
        ctx.lineTo(ax2 - 4, ay + 4);
        ctx.closePath();
        ctx.fill();
      }
    });

    text(ctx, 'Rule: Comping happens strictly outside the sandwich (or Viewer IP runs it preview-only so EXRs stay un-baked).', 34, 294, COL.faint, '11px monospace');
    text(ctx, 'Pixels leave step 3 back in unbounded linear light—Blur, Glow, and HDR highlight stops stay intact.', 34, 314, COL.faint, '11px monospace');
  };

  CL.deep = {
    render: render,
    paint: paint,
    figures: FIGS
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
