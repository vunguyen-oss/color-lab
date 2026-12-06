/* Color Lab — tiny canvas plotting helper (no dependencies). */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};

  var MONO = '11px "Cascadia Code", "SFMono-Regular", Consolas, monospace';
  var MONO_SMALL = '10px "Cascadia Code", "SFMono-Regular", Consolas, monospace';

  function Plot(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = Object.assign({
      aspect: 0.56,
      margin: { l: 58, r: 20, t: 18, b: 44 }
    }, opts || {});
    this.scales = { xMin: 0, xMax: 1, yMin: 0, yMax: 1, xLog: false, yLog: false };
    this.w = 0;
    this.h = 0;
    this.plotW = 0;
    this.plotH = 0;
    this.dpr = 1;
    this.resize();
  }

  Plot.prototype.resize = function () {
    var parent = this.canvas.parentElement;
    var rect = parent.getBoundingClientRect();
    var w = Math.max(300, Math.floor(rect.width));
    var h = Math.round(w * this.opts.aspect);
    var dpr = Math.min(root.devicePixelRatio || 1, 2);
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var m = this.opts.margin;
    this.plotW = w - m.l - m.r;
    this.plotH = h - m.t - m.b;
  };

  Plot.prototype.setScales = function (opts) {
    Object.assign(this.scales, opts);
    return this;
  };

  Plot.prototype._tx = function (x) {
    var s = this.scales;
    var t;
    if (s.xLog) {
      t = (Math.log10(x) - Math.log10(s.xMin)) / (Math.log10(s.xMax) - Math.log10(s.xMin));
    } else {
      t = (x - s.xMin) / (s.xMax - s.xMin);
    }
    return this.opts.margin.l + t * this.plotW;
  };

  Plot.prototype._ty = function (y) {
    var s = this.scales;
    var t;
    if (s.yLog) {
      t = (Math.log10(y) - Math.log10(s.yMin)) / (Math.log10(s.yMax) - Math.log10(s.yMin));
    } else {
      t = (y - s.yMin) / (s.yMax - s.yMin);
    }
    return this.opts.margin.t + (1 - t) * this.plotH;
  };

  Plot.prototype.xToPx = function (x) { return this._tx(x); };
  Plot.prototype.yToPx = function (y) { return this._ty(y); };

  Plot.prototype.xFromPx = function (px) {
    var s = this.scales;
    var t = (px - this.opts.margin.l) / this.plotW;
    if (s.xLog) {
      return Math.pow(10, Math.log10(s.xMin) + t * (Math.log10(s.xMax) - Math.log10(s.xMin)));
    }
    return s.xMin + t * (s.xMax - s.xMin);
  };

  Plot.prototype.yFromPx = function (py) {
    var s = this.scales;
    var t = 1 - (py - this.opts.margin.t) / this.plotH;
    if (s.yLog) {
      return Math.pow(10, Math.log10(s.yMin) + t * (Math.log10(s.yMax) - Math.log10(s.yMin)));
    }
    return s.yMin + t * (s.yMax - s.yMin);
  };

  Plot.prototype.eventToData = function (evt) {
    var r = this.canvas.getBoundingClientRect();
    var px = evt.clientX - r.left;
    var py = evt.clientY - r.top;
    return {
      px: px,
      py: py,
      x: this.xFromPx(px),
      y: this.yFromPx(py),
      inside: px >= this.opts.margin.l && px <= this.opts.margin.l + this.plotW &&
              py >= this.opts.margin.t && py <= this.opts.margin.t + this.plotH
    };
  };

  Plot.prototype.clear = function () {
    var ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    // faint plot-area wash
    var m = this.opts.margin;
    var g = ctx.createLinearGradient(0, m.t, 0, m.t + this.plotH);
    g.addColorStop(0, 'rgba(76,194,255,0.035)');
    g.addColorStop(1, 'rgba(76,194,255,0.005)');
    ctx.fillStyle = g;
    ctx.fillRect(m.l, m.t, this.plotW, this.plotH);
    ctx.restore();
  };

  Plot.prototype.clipToPlot = function (fn) {
    var ctx = this.ctx;
    var m = this.opts.margin;
    ctx.save();
    ctx.beginPath();
    ctx.rect(m.l, m.t, this.plotW, this.plotH);
    ctx.clip();
    fn();
    ctx.restore();
  };

  Plot.prototype.border = function () {
    var ctx = this.ctx;
    var m = this.opts.margin;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(m.l + 0.5, m.t + 0.5, this.plotW - 1, this.plotH - 1);
    ctx.restore();
  };

  Plot.prototype.grid = function (opts) {
    opts = opts || {};
    var ctx = this.ctx;
    var m = this.opts.margin;
    var xTicks = opts.xTicks || [];
    var yTicks = opts.yTicks || [];
    var xFmt = opts.xFormat || function (v) { return String(v); };
    var yFmt = opts.yFormat || function (v) { return String(v); };

    ctx.save();
    ctx.font = MONO_SMALL;
    ctx.fillStyle = 'rgba(143,162,179,0.72)';
    ctx.strokeStyle = 'rgba(255,255,255,0.065)';
    ctx.lineWidth = 1;

    for (var i = 0; i < yTicks.length; i++) {
      var y = this._ty(yTicks[i]);
      if (y < m.t - 0.5 || y > m.t + this.plotH + 0.5) continue;
      ctx.beginPath();
      ctx.moveTo(m.l, Math.round(y) + 0.5);
      ctx.lineTo(m.l + this.plotW, Math.round(y) + 0.5);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(yFmt(yTicks[i]), m.l - 8, y);
    }

    for (var j = 0; j < xTicks.length; j++) {
      var x = this._tx(xTicks[j]);
      if (x < m.l - 0.5 || x > m.l + this.plotW + 0.5) continue;
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, m.t);
      ctx.lineTo(Math.round(x) + 0.5, m.t + this.plotH);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(xFmt(xTicks[j]), x, m.t + this.plotH + 8);
    }

    if (opts.xLabel) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.font = MONO;
      ctx.fillStyle = 'rgba(143,162,179,0.9)';
      ctx.fillText(opts.xLabel, m.l + this.plotW / 2, this.h - 2);
    }
    if (opts.yLabel) {
      ctx.save();
      ctx.translate(12, m.t + this.plotH / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = MONO;
      ctx.fillStyle = 'rgba(143,162,179,0.9)';
      ctx.fillText(opts.yLabel, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  };

  Plot.prototype.line = function (points, opts) {
    opts = opts || {};
    if (!points || points.length < 2) return;
    var ctx = this.ctx;
    var self = this;
    this.clipToPlot(function () {
      ctx.beginPath();
      var started = false;
      for (var i = 0; i < points.length; i++) {
        var p = points[i];
        if (!isFinite(p[0]) || !isFinite(p[1])) { started = false; continue; }
        var x = self._tx(p[0]);
        var y = self._ty(p[1]);
        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = opts.color || '#4cc2ff';
      ctx.lineWidth = opts.width || 1.75;
      ctx.globalAlpha = opts.alpha == null ? 1 : opts.alpha;
      if (opts.dash) ctx.setLineDash(opts.dash);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    });
  };

  Plot.prototype.vline = function (x, opts) {
    opts = opts || {};
    var ctx = this.ctx;
    var m = this.opts.margin;
    var px = this._tx(x);
    if (px < m.l || px > m.l + this.plotW) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(Math.round(px) + 0.5, m.t);
    ctx.lineTo(Math.round(px) + 0.5, m.t + this.plotH);
    ctx.strokeStyle = opts.color || 'rgba(255,255,255,0.25)';
    ctx.lineWidth = opts.width || 1;
    if (opts.dash) ctx.setLineDash(opts.dash);
    ctx.stroke();
    ctx.setLineDash([]);
    if (opts.label) {
      ctx.font = MONO_SMALL;
      ctx.fillStyle = opts.labelColor || opts.color || 'rgba(143,162,179,0.9)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(opts.label, px + 5, m.t + 4);
    }
    ctx.restore();
  };

  Plot.prototype.hline = function (y, opts) {
    opts = opts || {};
    var ctx = this.ctx;
    var m = this.opts.margin;
    var py = this._ty(y);
    if (py < m.t || py > m.t + this.plotH) return;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(m.l, Math.round(py) + 0.5);
    ctx.lineTo(m.l + this.plotW, Math.round(py) + 0.5);
    ctx.strokeStyle = opts.color || 'rgba(255,255,255,0.25)';
    ctx.lineWidth = opts.width || 1;
    if (opts.dash) ctx.setLineDash(opts.dash);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  };

  Plot.prototype.dot = function (x, y, opts) {
    opts = opts || {};
    var ctx = this.ctx;
    var px = this._tx(x);
    var py = this._ty(y);
    var m = this.opts.margin;
    if (px < m.l || px > m.l + this.plotW || py < m.t || py > m.t + this.plotH) return;
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, opts.r || 3.2, 0, Math.PI * 2);
    ctx.fillStyle = opts.color || '#4cc2ff';
    ctx.fill();
    if (opts.ring) {
      ctx.strokeStyle = opts.ring;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  };

  Plot.prototype.label = function (text, x, y, opts) {
    opts = opts || {};
    var ctx = this.ctx;
    ctx.save();
    ctx.font = opts.font || MONO_SMALL;
    ctx.fillStyle = opts.color || 'rgba(220,232,242,0.9)';
    ctx.textAlign = opts.align || 'left';
    ctx.textBaseline = opts.baseline || 'middle';
    ctx.fillText(text, x, y);
    ctx.restore();
  };

  Plot.prototype.band = function (x0, x1, opts) {
    opts = opts || {};
    var ctx = this.ctx;
    var m = this.opts.margin;
    var px0 = Math.max(m.l, Math.min(m.l + this.plotW, this._tx(x0)));
    var px1 = Math.max(m.l, Math.min(m.l + this.plotW, this._tx(x1)));
    var left = Math.min(px0, px1);
    var width = Math.abs(px1 - px0);
    if (width < 2) return;
    ctx.save();
    ctx.fillStyle = opts.color || 'rgba(76,194,255,0.06)';
    ctx.fillRect(left, m.t, width, this.plotH);
    if (opts.label) {
      ctx.font = MONO_SMALL;
      ctx.fillStyle = opts.labelColor || 'rgba(143,162,179,0.8)';
      ctx.textAlign = opts.align || 'center';
      ctx.textBaseline = opts.bottom ? 'bottom' : 'top';
      var lx = opts.align === 'left' ? left + 6 : opts.align === 'right' ? left + width - 6 : left + width / 2;
      var ly = opts.bottom ? m.t + this.plotH - 5 : m.t + 5;
      ctx.fillText(opts.label, lx, ly);
    }
    ctx.restore();
  };

  Plot.prototype.pointCallout = function (x, y, text, opts) {
    opts = opts || {};
    var ctx = this.ctx;
    var m = this.opts.margin;
    var px = this._tx(x);
    var py = this._ty(y);
    if (px < m.l - 1 || px > m.l + this.plotW + 1 || py < m.t - 1 || py > m.t + this.plotH + 1) return;
    var color = opts.color || '#4cc2ff';

    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, opts.r || 3.6, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = opts.ring || '#070a0d';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (text) {
      ctx.font = opts.font || MONO_SMALL;
      var tw = ctx.measureText(text).width;
      var padX = 5, hBox = 16;
      var dx = opts.dx != null ? opts.dx : 7;
      var dy = opts.dy != null ? opts.dy : -10;
      var tx = px + dx;
      var ty = py + dy;
      if (tx + tw + padX * 2 > m.l + this.plotW - 2) tx = px - tw - padX * 2 - Math.abs(dx);
      if (tx < m.l + 2) tx = m.l + 2;
      if (ty - hBox / 2 < m.t + 2) ty = py + Math.abs(dy) + 4;
      if (ty + hBox / 2 > m.t + this.plotH - 2) ty = m.t + this.plotH - hBox / 2 - 2;

      ctx.fillStyle = 'rgba(7,10,13,0.86)';
      ctx.strokeStyle = opts.border || 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.rect(tx, ty - hBox / 2, tw + padX * 2, hBox);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = opts.textColor || color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, tx + padX, ty + 0.5);
    }
    ctx.restore();
  };

  CL.Plot = Plot;

  // Convenience: walk a transfer function into plot points.
  CL.curvePoints = function (fn, xMin, xMax, count, transform) {
    var pts = [];
    for (var i = 0; i <= count; i++) {
      var t = i / count;
      var x = xMin + (xMax - xMin) * t;
      var y = fn(x);
      if (transform) {
        var p = transform(x, y);
        x = p[0]; y = p[1];
      }
      pts.push([x, y]);
    }
    return pts;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
