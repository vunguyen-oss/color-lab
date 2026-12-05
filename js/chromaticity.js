/* Color Lab — reusable CIE 1931 xy diagram (colour fill, locus, gamut triangles). */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};
  var C = CL.color;
  var CI = CL.cie;

  var MONO = '10px "Cascadia Code", "SFMono-Regular", Consolas, monospace';
  var MONO_SMALL = '9px "Cascadia Code", "SFMono-Regular", Consolas, monospace';

  var SPACE_COLORS = {
    rec709: '#57d9a3',
    p3: '#ffb454',
    ap1: '#4cc2ff',
    ap0: '#c792ea'
  };

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function pointInPolygon(x, y, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], yi = poly[i][1];
      var xj = poly[j][0], yj = poly[j][1];
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function triangleArea(a, b, c) {
    return Math.abs((a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])) / 2);
  }

  function Chromaticity(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = Object.assign({
      margin: { l: 46, r: 18, t: 18, b: 42 },
      xMin: 0.0, xMax: 0.8,
      yMin: 0.0, yMax: 0.9,
      showFill: true,
      showLocus: true,
      showWhite: true,
      triangles: [],
      point: null,
      pointOut: false,
      onPick: null
    }, opts || {});
    this.triangles = (this.opts.triangles || []).slice();
    // Largest first, so the small sRGB triangle stays visible on top.
    var self = this;
    this.triangles.sort(function (a, b) {
      return self.triangleAreaOf(b) - self.triangleAreaOf(a);
    });
    this.point = this.opts.point;
    this.pointOut = !!this.opts.pointOut;
    this.dragging = false;
    this.fillCanvas = document.createElement('canvas');
    this.resize();
    this.attach();
    this._resize = function () { self.resize(); self.draw(); };
    root.addEventListener('resize', this._resize);
  }

  Chromaticity.prototype.triangleAreaOf = function (id) {
    var p = C.primaries[id];
    if (!p) return 0;
    return triangleArea(p.r, p.g, p.b);
  };

  Chromaticity.prototype.tx = function (x) {
    var m = this.opts.margin;
    return m.l + ((x - this.opts.xMin) / (this.opts.xMax - this.opts.xMin)) * this.plotW;
  };

  Chromaticity.prototype.ty = function (y) {
    var m = this.opts.margin;
    return m.t + (1 - (y - this.opts.yMin) / (this.opts.yMax - this.opts.yMin)) * this.plotH;
  };

  Chromaticity.prototype.xFromPx = function (px) {
    var m = this.opts.margin;
    return this.opts.xMin + ((px - m.l) / this.plotW) * (this.opts.xMax - this.opts.xMin);
  };

  Chromaticity.prototype.yFromPx = function (py) {
    var m = this.opts.margin;
    return this.opts.yMin + (1 - (py - m.t) / this.plotH) * (this.opts.yMax - this.opts.yMin);
  };

  Chromaticity.prototype.insideLocus = function (x, y) {
    return pointInPolygon(x, y, CI.locus);
  };

  Chromaticity.prototype.resize = function () {
    var parent = this.canvas.parentElement;
    var w = Math.max(280, Math.floor(parent.getBoundingClientRect().width));
    var m = this.opts.margin;
    var plotW = Math.max(100, w - m.l - m.r);
    var dataAspect = (this.opts.yMax - this.opts.yMin) / (this.opts.xMax - this.opts.xMin);
    var plotH = Math.round(plotW * dataAspect);
    var h = plotH + m.t + m.b;
    var dpr = Math.min(root.devicePixelRatio || 1, 2);

    this.w = w;
    this.h = h;
    this.plotW = plotW;
    this.plotH = plotH;
    this.dpr = dpr;

    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.buildFill();
  };

  Chromaticity.prototype.buildFill = function () {
    var fw = Math.max(120, Math.round(this.plotW / 2));
    var fh = Math.max(120, Math.round(this.plotH / 2));
    this.fillCanvas.width = fw;
    this.fillCanvas.height = fh;
    var fctx = this.fillCanvas.getContext('2d');
    var img = fctx.createImageData(fw, fh);
    var data = img.data;
    var xMin = this.opts.xMin, xMax = this.opts.xMax;
    var yMin = this.opts.yMin, yMax = this.opts.yMax;

    for (var py = 0; py < fh; py++) {
      var y = yMax - ((py + 0.5) / fh) * (yMax - yMin);
      for (var px = 0; px < fw; px++) {
        var x = xMin + ((px + 0.5) / fw) * (xMax - xMin);
        var idx = (py * fw + px) * 4;
        if (!this.insideLocus(x, y)) continue;
        var xyz = C.xyToXYZ(x, y, 1);
        var rgb = C.xyzToRgb(xyz, 'rec709');
        var mapped = C.gamutMapSRGB(rgb);
        var srgb = [
          C.srgb.encode(clamp(mapped.rgb[0], 0, 1)),
          C.srgb.encode(clamp(mapped.rgb[1], 0, 1)),
          C.srgb.encode(clamp(mapped.rgb[2], 0, 1))
        ];
        data[idx] = Math.round(srgb[0] * 255);
        data[idx + 1] = Math.round(srgb[1] * 255);
        data[idx + 2] = Math.round(srgb[2] * 255);
        data[idx + 3] = 255;
      }
    }
    fctx.putImageData(img, 0, 0);
  };

  Chromaticity.prototype.drawGrid = function () {
    var ctx = this.ctx;
    var m = this.opts.margin;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.055)';
    ctx.lineWidth = 1;
    ctx.font = MONO_SMALL;
    ctx.fillStyle = 'rgba(143,162,179,0.55)';

    for (var x = 0; x <= 0.8001; x += 0.1) {
      var px = this.tx(x);
      ctx.beginPath();
      ctx.moveTo(Math.round(px) + 0.5, m.t);
      ctx.lineTo(Math.round(px) + 0.5, m.t + this.plotH);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(x.toFixed(1), px, m.t + this.plotH + 7);
    }
    for (var y = 0; y <= 0.9001; y += 0.1) {
      var py = this.ty(y);
      ctx.beginPath();
      ctx.moveTo(m.l, Math.round(py) + 0.5);
      ctx.lineTo(m.l + this.plotW, Math.round(py) + 0.5);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(y.toFixed(1), m.l - 7, py);
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.strokeRect(m.l + 0.5, m.t + 0.5, this.plotW - 1, this.plotH - 1);

    ctx.font = MONO;
    ctx.fillStyle = 'rgba(143,162,179,0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('CIE x', m.l + this.plotW / 2, this.h - 2);

    ctx.save();
    ctx.translate(11, m.t + this.plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CIE y', 0, 0);
    ctx.restore();
    ctx.restore();
  };

  Chromaticity.prototype.drawTriangle = function (id) {
    var p = C.primaries[id];
    if (!p) return;
    var color = SPACE_COLORS[id] || '#ffffff';
    var ctx = this.ctx;
    var pts = [p.r, p.g, p.b].map(function (xy) {
      return [this.tx(xy[0]), this.ty(xy[1])];
    }, this);

    ctx.save();
    ctx.beginPath();
    ctx.rect(this.opts.margin.l, this.opts.margin.t, this.plotW, this.plotH);
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.closePath();
    // hex → rgba with low alpha
    var r = parseInt(color.slice(1, 3), 16);
    var g = parseInt(color.slice(3, 5), 16);
    var b = parseInt(color.slice(5, 7), 16);
    ctx.fillStyle = 'rgba(' + r + ',' + g + ',' + b + ',0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(7,10,13,0.72)';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(' + r + ',' + g + ',' + b + ',0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  };

  Chromaticity.prototype.drawLocus = function () {
    var ctx = this.ctx;
    var m = this.opts.margin;
    ctx.save();
    ctx.beginPath();
    ctx.rect(m.l, m.t, this.plotW, this.plotH);
    ctx.clip();

    ctx.beginPath();
    for (var i = 0; i < CI.locus.length; i++) {
      var p = CI.locus[i];
      var px = this.tx(p[0]);
      var py = this.ty(p[1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = 'rgba(235,244,250,0.82)';
    ctx.lineWidth = 1.5;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // line of purples
    ctx.beginPath();
    var last = CI.locus[CI.locus.length - 1];
    var first = CI.locus[0];
    ctx.moveTo(this.tx(last[0]), this.ty(last[1]));
    ctx.lineTo(this.tx(first[0]), this.ty(first[1]));
    ctx.strokeStyle = 'rgba(235,244,250,0.28)';
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);

    var labels = [460, 500, 540, 580, 620, 680];
    ctx.font = MONO_SMALL;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var j = 0; j < labels.length; j++) {
      var nm = labels[j];
      var idx = Math.round((nm - 380) / 5);
      var q = CI.locus[idx];
      if (!q) continue;
      var qx = this.tx(q[0]);
      var qy = this.ty(q[1]);
      var dx = q[0] - 0.33;
      var dy = q[1] - 0.33;
      var len = Math.hypot(dx, dy) || 1;
      var lx = qx + (dx / len) * 13;
      var ly = qy - (dy / len) * 13;
      ctx.strokeStyle = 'rgba(7,10,13,0.85)';
      ctx.lineWidth = 3;
      ctx.strokeText(String(nm), lx, ly);
      ctx.fillStyle = 'rgba(235,244,250,0.62)';
      ctx.fillText(String(nm), lx, ly);
    }
    ctx.restore();
  };

  Chromaticity.prototype.drawWhite = function () {
    if (!this.opts.showWhite) return;
    var ctx = this.ctx;
    var pts = [
      { label: 'D65', xyz: C.white.D65, dx: 10, dy: -17 },
      { label: 'D60', xyz: C.white.D60, dx: -10, dy: 18 }
    ];
    ctx.save();
    ctx.font = MONO_SMALL;
    for (var i = 0; i < pts.length; i++) {
      var xy = C.xyzToXy(pts[i].xyz);
      var px = this.tx(xy[0]);
      var py = this.ty(xy[1]);
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = '#e9f1f8';
      ctx.fill();
      ctx.strokeStyle = 'rgba(7,10,13,0.9)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.textAlign = pts[i].dx < 0 ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      ctx.strokeStyle = 'rgba(7,10,13,0.85)';
      ctx.lineWidth = 3;
      ctx.strokeText(pts[i].label, px + pts[i].dx, py + pts[i].dy);
      ctx.fillStyle = 'rgba(235,244,250,0.72)';
      ctx.fillText(pts[i].label, px + pts[i].dx, py + pts[i].dy);
    }
    ctx.restore();
  };

  Chromaticity.prototype.drawPoint = function () {
    if (!this.point) return;
    var ctx = this.ctx;
    var px = this.tx(this.point.x);
    var py = this.ty(this.point.y);

    if (this.pointOut) {
      var w = C.xyzToXy(C.white.D65);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(this.tx(w[0]), this.ty(w[1]));
      ctx.lineTo(px, py);
      ctx.strokeStyle = 'rgba(255,180,84,0.55)';
      ctx.setLineDash([3, 4]);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx.strokeStyle = this.pointOut ? '#ffb454' : '#ffffff';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, 2, 0, Math.PI * 2);
    ctx.fillStyle = this.pointOut ? '#ffb454' : '#ffffff';
    ctx.fill();
    ctx.restore();
  };

  Chromaticity.prototype.draw = function () {
    var ctx = this.ctx;
    var m = this.opts.margin;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);

    ctx.fillStyle = '#080c10';
    ctx.fillRect(m.l, m.t, this.plotW, this.plotH);

    if (this.opts.showFill) {
      ctx.save();
      ctx.globalAlpha = 0.84;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.fillCanvas, m.l, m.t, this.plotW, this.plotH);
      ctx.restore();
    }

    this.drawGrid();

    for (var i = 0; i < this.triangles.length; i++) this.drawTriangle(this.triangles[i]);
    if (this.opts.showLocus) this.drawLocus();
    this.drawWhite();
    this.drawPoint();

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.strokeRect(m.l + 0.5, m.t + 0.5, this.plotW - 1, this.plotH - 1);
    ctx.restore();
  };

  Chromaticity.prototype.setPoint = function (x, y, out) {
    this.point = { x: x, y: y };
    this.pointOut = !!out;
    this.draw();
  };

  Chromaticity.prototype.setTriangles = function (ids) {
    this.triangles = ids.slice().sort(function (a, b) {
      return this.triangleAreaOf(b) - this.triangleAreaOf(a);
    }.bind(this));
    this.draw();
  };

  Chromaticity.prototype.pick = function (evt) {
    var r = this.canvas.getBoundingClientRect();
    var px = evt.clientX - r.left;
    var py = evt.clientY - r.top;
    var m = this.opts.margin;
    if (px < m.l || px > m.l + this.plotW || py < m.t || py > m.t + this.plotH) return;
    var x = clamp(this.xFromPx(px), this.opts.xMin, this.opts.xMax);
    var y = clamp(this.yFromPx(py), this.opts.yMin, this.opts.yMax);
    this.point = { x: x, y: y };
    this.pointOut = !this.insideLocus(x, y);
    this.draw();
    if (this.opts.onPick) this.opts.onPick(x, y, { insideLocus: !this.pointOut });
  };

  Chromaticity.prototype.attach = function () {
    var self = this;
    this.canvas.style.cursor = 'crosshair';
    this._down = function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      self.dragging = true;
      try { self.canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      self.pick(e);
    };
    this._move = function (e) {
      if (self.dragging) self.pick(e);
    };
    this._up = function (e) {
      self.dragging = false;
      try { self.canvas.releasePointerCapture(e.pointerId); } catch (err) { /* noop */ }
    };
    this.canvas.addEventListener('pointerdown', this._down);
    this.canvas.addEventListener('pointermove', this._move);
    this.canvas.addEventListener('pointerup', this._up);
    this.canvas.addEventListener('pointercancel', this._up);
  };

  Chromaticity.prototype.destroy = function () {
    root.removeEventListener('resize', this._resize);
    this.canvas.removeEventListener('pointerdown', this._down);
    this.canvas.removeEventListener('pointermove', this._move);
    this.canvas.removeEventListener('pointerup', this._up);
    this.canvas.removeEventListener('pointercancel', this._up);
  };

  Chromaticity.SPACE_COLORS = SPACE_COLORS;
  CL.Chromaticity = Chromaticity;
})(typeof globalThis !== 'undefined' ? globalThis : this);
