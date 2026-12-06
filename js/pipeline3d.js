/* Color Lab — 3D Physical-to-Digital Pipeline Diorama (Look-Dev & Lighting Pass) */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};

  // Tightened X-layout [-9.7 .. +10.55] across 3 physical studio zones:
  //   Zone 1 (On Set & Inside Camera: 01 Set, 02 Sensor, 03 Log ISP, 04 File card): slots 0..3
  //   Zone 2 (Inside the Computer / Post-Production: 05 IDT .. 09 ODT): slots 4..8
  //   Zone 3 (Grading Suite Monitor): slot 9
  var SLOT_POSITIONS = [
    [-9.70, -0.55,  0.24], // 0: 01 Scene light (On Set)
    [-6.80, -0.45,  0.12], // 1: 02 Sensor (Inside Camera: lens + silicon Bayer die)
    [-4.40, -0.68, -0.06], // 2: 03 Log encode (Inside Camera: internal ISP chip)
    [-2.40, -0.68, -0.10], // 3: 04 File (Inside Camera: CFexpress / memory card)
    [ 0.45, -0.58,  0.08], // 4: 05 IDT (Inside Computer: ingest / matrix prism gate)
    [ 2.35, -0.48,  0.28], // 5: 06 ACEScg (Inside Computer: 3D RGB gamut lattice)
    [ 4.25, -0.58,  0.34], // 6: 07 Comp / grade (Inside Computer: trackballs + ACEScct)
    [ 6.05, -0.62,  0.00], // 7: 08 RRT (Inside Computer: 3D S-curve chute)
    [ 7.95, -0.65, -0.18], // 8: 09 ODT (Inside Computer: 3-way display splitter)
    [10.55, -0.42, -0.05]  // 9: 10 Display (Studio reference monitor)
  ];

  // Tailored close-up framing per stage (offset from object center + look offset)
  var STAGE_CAMERA = {
    scene:   { offset: [-0.65, 1.35, 3.65], look: [ 0.05,  0.12,  0.00] },
    sensor:  { offset: [-0.35, 1.05, 3.10], look: [-0.05,  0.05,  0.00] },
    log:     { offset: [ 0.20, 1.05, 2.35], look: [ 0.00, -0.12,  0.00] },
    file:    { offset: [ 0.45, 1.20, 2.65], look: [ 0.00,  0.04,  0.00] },
    idt:     { offset: [ 0.15, 0.95, 2.30], look: [ 0.00, -0.36,  0.00] },
    working: { offset: [ 0.55, 1.15, 2.55], look: [ 0.05, -0.22,  0.00] },
    grade:   { offset: [ 0.30, 1.15, 2.45], look: [ 0.00, -0.22,  0.00] },
    rrt:     { offset: [ 0.20, 1.05, 2.35], look: [ 0.00, -0.20,  0.00] },
    odt:     { offset: [ 0.40, 1.05, 2.60], look: [ 0.10, -0.38,  0.00] },
    display: { offset: [-1.05, 0.52, 2.55], look: [ 0.00,  0.16,  0.00] }
  };

  var CAMERA_PRESETS = {
    full:    { pos: [-1.2, 3.85, 17.8], target: [0.45, -0.78, 0.0] },
    scene:   { pos: [-5.6, 2.75,  9.6], target: [-5.8, -0.50, 0.05] },
    display: { pos: [ 8.1, 2.15,  7.0], target: [ 9.2, -0.50, -0.1] }
  };

  var SIDE_COLORS = {
    scene:   0x57d9a3,
    storage: 0xffb454,
    display: 0x4cc2ff,
    empty:   0x2e4556,
    warn:    0xff6b6b,
    select:  0xe9f1f8
  };

  var DECK_TOP_Y = -1.40;

  function makeGlowTexture(THREE) {
    var canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    var ctx = canvas.getContext('2d');
    var g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.26, 'rgba(255, 255, 255, 0.72)');
    g.addColorStop(0.62, 'rgba(255, 255, 255, 0.16)');
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function makeContactShadowTexture(THREE) {
    var canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    var ctx = canvas.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(0, 0, 0, 0.78)');
    g.addColorStop(0.42, 'rgba(0, 0, 0, 0.42)');
    g.addColorStop(0.78, 'rgba(0, 0, 0, 0.12)');
    g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function makeConeAlphaTexture(THREE, mode) {
    var canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 128;
    var ctx = canvas.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, 128);
    if (mode === 'focus') {
      // Soft feather at front lens (y=0) -> richer core -> soft feather onto Bayer die (y=128)
      g.addColorStop(0.0, '#101010');
      g.addColorStop(0.18, '#a0a0a0');
      g.addColorStop(0.78, '#d8d8d8');
      g.addColorStop(1.0, '#181818');
    } else {
      // Key-light volumetric cone: brightest near bulb (v=1 / y=0), fading cleanly to 0 at wide end
      g.addColorStop(0.0, '#ffffff');
      g.addColorStop(0.28, '#909090');
      g.addColorStop(0.68, '#2c2c2c');
      g.addColorStop(1.0, '#000000');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function makeBackdropTexture(THREE) {
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, '#06090d');
    g.addColorStop(0.46, '#0b121a');
    g.addColorStop(0.56, '#121e2b');
    g.addColorStop(0.72, '#090e14');
    g.addColorStop(1.0, '#06090d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    var tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function makeColorCheckerTexture(THREE) {
    var canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 64;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#14181d';
    ctx.fillRect(0, 0, 96, 64);
    var patches = [
      '#735244', '#c29682', '#627a9d', '#576c43', '#8580b1', '#67bdaa',
      '#d67e2c', '#505ba6', '#c15a63', '#5e3c6c', '#9dbc40', '#e0a32e',
      '#383d96', '#469449', '#af363c', '#e7c71f', '#bb5695', '#0885a1',
      '#f3f3f2', '#c8c8c8', '#a0a0a0', '#7a7a79', '#555555', '#343434'
    ];
    var pw = 14, ph = 14, gap = 2;
    for (var r = 0; r < 4; r++) {
      for (var c = 0; c < 6; c++) {
        ctx.fillStyle = patches[r * 6 + c];
        ctx.fillRect(2 + c * (pw + gap), 2 + r * (ph + gap), pw, ph);
      }
    }
    var tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function makeBayerTexture(THREE) {
    var canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    var ctx = canvas.getContext('2d');
    var cell = 8;
    for (var y = 0; y < 8; y++) {
      for (var x = 0; x < 8; x++) {
        var r = (x % 2 === 0 && y % 2 === 0);
        var b = (x % 2 === 1 && y % 2 === 1);
        ctx.fillStyle = r ? '#ff4a4a' : b ? '#4aa3ff' : '#4be38a';
        ctx.fillRect(x * cell, y * cell, cell - 1, cell - 1);
        ctx.fillStyle = '#090e13';
        ctx.fillRect(x * cell + cell - 1, y * cell, 1, cell);
        ctx.fillRect(x * cell, y * cell + cell - 1, cell, 1);
      }
    }
    var tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function makeDriveDecalTexture(THREE) {
    var canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 64;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#18212a';
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = '#ffb454';
    ctx.fillRect(0, 0, 128, 11);
    ctx.fillStyle = '#0b1015';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('CFexpress · LOGC3', 6, 8);
    ctx.fillStyle = '#c4d4e2';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('10-BIT RAW', 10, 34);
    ctx.fillStyle = '#6f8496';
    ctx.font = '9px monospace';
    ctx.fillText('0..1023 CODE', 10, 50);
    var tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  function buildStudioIBL(THREE, renderer) {
    var envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x090e14);

    function softbox(x, y, z, w, h, color) {
      var mat = new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide });
      var mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
    }

    // 3 overhead/side softboxes + cool cyan studio rim strip
    softbox(0, 11, 2, 16, 7, new THREE.Color(4.2, 4.5, 5.0));
    softbox(-12, 4.5, 9, 9, 5.5, new THREE.Color(2.0, 2.8, 3.6));
    softbox(12, 4.0, 8, 8, 5.0, new THREE.Color(2.8, 2.2, 1.5));
    softbox(0, 5.5, -12, 24, 2.4, new THREE.Color(1.4, 3.9, 5.6));

    // Subtle dark floor bounce
    var floorMat = new THREE.MeshBasicMaterial({ color: 0x0c131b, side: THREE.DoubleSide });
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(28, 28), floorMat);
    floor.position.set(0, -6, 0);
    floor.rotation.x = -Math.PI / 2;
    envScene.add(floor);

    var pmrem = new THREE.PMREMGenerator(renderer);
    var envRT = pmrem.fromScene(envScene, 0.035);
    envScene.traverse(function (obj) {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    pmrem.dispose();
    return envRT;
  }

  function rgbToPreviewColor(THREE, rgb, tf) {
    var C = CL.color;
    var r = rgb[0], g = rgb[1], b = rgb[2];
    if (tf === 'linear') {
      var m = Math.max(r, g, b, 0);
      var scale = m > 1 ? (1 + Math.log1p(m - 1) * 0.25) / m : 1;
      r = C.srgb.encode(C.clamp(r * scale, 0, 1));
      g = C.srgb.encode(C.clamp(g * scale, 0, 1));
      b = C.srgb.encode(C.clamp(b * scale, 0, 1));
    } else {
      r = C.clamp(r, 0, 1);
      g = C.clamp(g, 0, 1);
      b = C.clamp(b, 0, 1);
    }
    return new THREE.Color(r, g, b);
  }

  // Builds the atmospheric dome, studio floor, and 3 obsidian zone decks
  function buildStudioZones(THREE, scene, backdropTex) {
    var dome = new THREE.Mesh(
      new THREE.SphereGeometry(48, 32, 20),
      new THREE.MeshBasicMaterial({ map: backdropTex, side: THREE.BackSide, depthWrite: false })
    );
    dome.position.set(0.5, 0, 0);
    scene.add(dome);

    // Matte dark studio floor
    var floorGeo = new THREE.PlaneGeometry(54, 30);
    floorGeo.rotateX(-Math.PI / 2);
    var floorMat = new THREE.MeshStandardMaterial({
      color: 0x070b10,
      roughness: 0.85,
      metalness: 0.12,
      envMapIntensity: 0.35
    });
    var floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0.5, -1.65, 0);
    scene.add(floor);

    function makeDeck(x, z, w, d, rimHex) {
      var g = new THREE.Group();
      g.position.set(x, -1.52, z);
      var slabGeo = new THREE.BoxGeometry(w, 0.24, d);
      var slabMat = new THREE.MeshStandardMaterial({
        color: 0x0b1016,
        roughness: 0.28,
        metalness: 0.35,
        envMapIntensity: 0.8
      });
      g.add(new THREE.Mesh(slabGeo, slabMat));

      // Thin perimeter-only accent border (no solid top cover)
      var edgesGeo = new THREE.EdgesGeometry(slabGeo);
      var edgesMat = new THREE.LineBasicMaterial({
        color: rimHex,
        transparent: true,
        opacity: 0.52
      });
      g.add(new THREE.LineSegments(edgesGeo, edgesMat));
      return g;
    }

    // Zone 1: On Set & Inside the Camera (01 Set, 02 Sensor, 03 Log ISP, 04 File Card)
    var zone1 = makeDeck(-6.2, 0.06, 9.6, 4.4, 0x57d9a3);
    var markMat = new THREE.MeshBasicMaterial({ color: 0x26443d, transparent: true, opacity: 0.55 });
    var mark1 = new THREE.Mesh(new THREE.RingGeometry(0.88, 0.94, 32), markMat);
    mark1.rotation.x = -Math.PI / 2;
    mark1.position.set(-3.5, 0.125, 0.18);
    zone1.add(mark1);

    // Subtle amber enclosure on Zone 1 visually grouping 02 Sensor + 03 Log ISP + 04 Memory Card inside Camera
    var camBoxPts = [
      new THREE.Vector3(-1.70, 0.126, -1.05), new THREE.Vector3( 4.45, 0.126, -1.05),
      new THREE.Vector3( 4.45, 0.126, -1.05), new THREE.Vector3( 4.45, 0.126,  1.05),
      new THREE.Vector3( 4.45, 0.126,  1.05), new THREE.Vector3(-1.70, 0.126,  1.05),
      new THREE.Vector3(-1.70, 0.126,  1.05), new THREE.Vector3(-1.70, 0.126, -1.05)
    ];
    zone1.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(camBoxPts),
      new THREE.LineBasicMaterial({ color: 0xffb454, transparent: true, opacity: 0.34 })
    ));
    scene.add(zone1);

    // Zone 2: Studio Computer / Post-Production Compute Bay (05 IDT -> 09 ODT)
    var zone2 = makeDeck(4.30, -0.02, 9.5, 4.6, 0x3b6d8c);
    var tracePts = [
      new THREE.Vector3(-3.85, 0.124,  0.10), new THREE.Vector3(-1.95, 0.124,  0.30),
      new THREE.Vector3(-1.95, 0.124,  0.30), new THREE.Vector3(-0.05, 0.124,  0.36),
      new THREE.Vector3(-0.05, 0.124,  0.36), new THREE.Vector3( 1.75, 0.124,  0.02),
      new THREE.Vector3( 1.75, 0.124,  0.02), new THREE.Vector3( 3.65, 0.124, -0.16),
      new THREE.Vector3(-4.35, 0.124,  1.15), new THREE.Vector3( 4.20, 0.124,  1.15),
      new THREE.Vector3(-4.35, 0.124, -1.30), new THREE.Vector3( 4.20, 0.124, -1.30)
    ];
    zone2.add(new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(tracePts),
      new THREE.LineBasicMaterial({ color: 0x244254, transparent: true, opacity: 0.7 })
    ));
    scene.add(zone2);

    // Zone 3: Grading Suite Monitor Desk
    var zone3 = makeDeck(10.65, -0.05, 2.9, 3.8, 0x4cc2ff);
    scene.add(zone3);
  }

  // ---- decal textures used by the stage models ----------------------------
  // A small card with a ramp + caption: used for the IDT's file in / scene out.
  function makeCardTexture(THREE, title, sub, ramp) {
    var C = CL.color;
    var canvas = document.createElement('canvas');
    canvas.width = 160; canvas.height = 208;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b1118';
    ctx.fillRect(0, 0, 160, 208);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.strokeRect(1.5, 1.5, 157, 205);
    for (var x = 0; x < 128; x++) {
      var t = x / 127;
      var v = ramp === 'log' ? C.logc3.encode(t) : t;
      var g = Math.round(C.clamp(v, 0, 1) * 255);
      ctx.fillStyle = 'rgb(' + g + ',' + g + ',' + g + ')';
      ctx.fillRect(16 + x, 22, 1, 86);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.strokeRect(15.5, 21.5, 129, 87);
    ctx.fillStyle = '#e9f1f8';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(title, 16, 138);
    ctx.fillStyle = '#8fa2b3';
    ctx.font = '12px monospace';
    ctx.fillText(sub, 16, 160);
    ctx.fillStyle = '#5c6f80';
    ctx.font = '10px monospace';
    ctx.fillText(ramp === 'log' ? 'log-encoded code' : 'scene-linear', 16, 184);
    var tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // A grid board with axes and the identity diagonal; the live curve is a 3D line.
  function makeGraphTexture(THREE, xLabel, yLabel, title) {
    var canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 240;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0a1016';
    ctx.fillRect(0, 0, 320, 240);
    var x0 = 32, y0 = 24, w = 256, h = 192;
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    for (var i = 0; i <= 4; i++) {
      var gx = x0 + (w * i) / 4;
      var gy = y0 + (h * i) / 4;
      ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y0 + h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x0 + w, gy); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(x0, y0 + h); ctx.lineTo(x0 + w, y0); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#e9f1f8';
    ctx.font = 'bold 13px monospace';
    ctx.fillText(title, x0, 16);
    ctx.fillStyle = '#8fa2b3';
    ctx.font = '11px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(xLabel, x0 + w, y0 + h + 18);
    ctx.textAlign = 'left';
    ctx.save();
    ctx.translate(14, y0 + h);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(yLabel, 0, 0);
    ctx.restore();
    var tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // A display target card: gamut triangle + peak-luminance bar + caption.
  function makeTargetTexture(THREE, tri, strokeCss, label, nits) {
    var canvas = document.createElement('canvas');
    canvas.width = 160; canvas.height = 224;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b1118';
    ctx.fillRect(0, 0, 160, 224);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.strokeRect(1.5, 1.5, 157, 221);
    ctx.fillStyle = '#e9f1f8';
    ctx.font = 'bold 17px monospace';
    ctx.fillText(label, 12, 26);
    ctx.beginPath();
    tri.forEach(function (p, i) {
      var px = 12 + (p[0] / 0.8) * 96;
      var py = 152 - (p[1] / 0.9) * 122;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = strokeCss.replace('1)', '0.20)');
    ctx.fill();
    ctx.strokeStyle = strokeCss;
    ctx.lineWidth = 2;
    ctx.stroke();
    var barH = (0.20 + 0.28 * Math.log10(nits / 30)) * 122;
    ctx.fillStyle = strokeCss;
    ctx.fillRect(124, 152 - barH, 16, barH);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.strokeRect(123.5, 152.5 - barH, 17, barH);
    ctx.fillStyle = '#8fa2b3';
    ctx.font = '11px monospace';
    ctx.fillText(nits + ' nits', 12, 178);
    ctx.fillStyle = '#5c6f80';
    ctx.font = '10px monospace';
    ctx.fillText('gamut · peak', 12, 198);
    var tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // The working-space plate: a chromaticity diagram with the AP1 and Rec.709 triangles.
  function makeChromaticityTexture(THREE) {
    var C = CL.color;
    var CI = CL.cie;
    var size = 256;
    var canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size;
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(size, size);
    var locus = CI.locus;

    function inside(x, y) {
      var c = false;
      for (var i = 0, j = locus.length - 1; i < locus.length; j = i++) {
        var xi = locus[i][0], yi = locus[i][1];
        var xj = locus[j][0], yj = locus[j][1];
        if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) c = !c;
      }
      return c;
    }

    for (var py = 0; py < size; py++) {
      var y = (1 - (py + 0.5) / size) * 0.9;
      for (var px = 0; px < size; px++) {
        var x = ((px + 0.5) / size) * 0.8;
        var idx = (py * size + px) * 4;
        if (!inside(x, y)) {
          img.data[idx] = 10; img.data[idx + 1] = 16; img.data[idx + 2] = 22; img.data[idx + 3] = 255;
          continue;
        }
        var rgb = C.xyzToRgb(C.xyToXYZ(x, y, 1), 'rec709');
        var m = C.gamutMapSRGB(rgb);
        img.data[idx] = Math.round(C.srgb.encode(C.clamp(m.rgb[0], 0, 1)) * 200);
        img.data[idx + 1] = Math.round(C.srgb.encode(C.clamp(m.rgb[1], 0, 1)) * 200);
        img.data[idx + 2] = Math.round(C.srgb.encode(C.clamp(m.rgb[2], 0, 1)) * 200);
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    function X(v) { return (v / 0.8) * size; }
    function Y(v) { return (1 - v / 0.9) * size; }

    ctx.beginPath();
    locus.forEach(function (p, i) {
      if (i === 0) ctx.moveTo(X(p[0]), Y(p[1])); else ctx.lineTo(X(p[0]), Y(p[1]));
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(235,244,250,0.75)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    var rec = C.primaries.rec709;
    ctx.beginPath();
    [rec.r, rec.g, rec.b].forEach(function (p, i) {
      if (i === 0) ctx.moveTo(X(p[0]), Y(p[1])); else ctx.lineTo(X(p[0]), Y(p[1]));
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    var ap1 = C.primaries.ap1;
    ctx.beginPath();
    [ap1.r, ap1.g, ap1.b].forEach(function (p, i) {
      if (i === 0) ctx.moveTo(X(p[0]), Y(p[1])); else ctx.lineTo(X(p[0]), Y(p[1]));
    });
    ctx.closePath();
    ctx.strokeStyle = '#57d9a3';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    var d65 = C.xyzToXy(C.white.D65);
    ctx.beginPath();
    ctx.arc(X(d65[0]), Y(d65[1]), 3, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.font = 'bold 14px monospace';
    ctx.fillStyle = '#57d9a3';
    ctx.fillText('AP1', X(0.42), Y(0.47));
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = '11px monospace';
    ctx.fillText('709', X(0.24), Y(0.30));

    ctx.textAlign = 'left';
    ctx.font = 'bold 13px monospace';
    ctx.fillStyle = '#e9f1f8';
    ctx.fillText('CIE 1931 xy', 8, 18);
    ctx.textAlign = 'right';
    ctx.font = 'bold 14px monospace';
    ctx.fillStyle = '#57d9a3';
    ctx.fillText('ACEScg working space', size - 8, size - 10);
    ctx.textAlign = 'left';

    var tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // The grade card: the actual CDL values the pipeline applies, drawn as sliders.
  function makeGradeTexture(THREE) {
    var C = CL.color;
    var gp = (C.pipeline && C.pipeline.gradeParams) || { slope: 1, offset: 0, power: 1, sat: 1 };
    var canvas = document.createElement('canvas');
    canvas.width = 224; canvas.height = 168;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b1118';
    ctx.fillRect(0, 0, 224, 168);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.strokeRect(1.5, 1.5, 221, 165);
    ctx.fillStyle = '#e9f1f8';
    ctx.font = 'bold 17px monospace';
    ctx.fillText('CDL grade', 12, 24);
    [
      ['slope', gp.slope, 2.0],
      ['offset', gp.offset, 0.1],
      ['power', gp.power, 2.0],
      ['sat', gp.sat, 2.0]
    ].forEach(function (r, i) {
      var y = 48 + i * 23;
      ctx.fillStyle = '#8fa2b3';
      ctx.font = '11px monospace';
      ctx.fillText(r[0], 12, y + 4);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(64, y - 4, 100, 8);
      ctx.fillStyle = '#c792ea';
      ctx.fillRect(64, y - 4, 100 * C.clamp(r[1] / r[2], 0, 1), 8);
      ctx.fillStyle = '#e9f1f8';
      ctx.fillText(String(r[1]), 172, y + 4);
    });
    ctx.fillStyle = '#5c6f80';
    ctx.font = '10px monospace';
    ctx.fillText('round-tripped in ACEScct', 12, 152);
    var tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // The IDT's 3x3 matrix plate: header + faint cell grid (the lit cells are 3D meshes on top).
  function makeMatrixTexture(THREE, title, sub) {
    var canvas = document.createElement('canvas');
    canvas.width = 192; canvas.height = 224;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b1118';
    ctx.fillRect(0, 0, 192, 224);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.strokeRect(1.5, 1.5, 189, 221);
    ctx.fillStyle = '#e9f1f8';
    ctx.font = 'bold 20px monospace';
    ctx.fillText(title, 14, 30);
    ctx.fillStyle = '#8fa2b3';
    ctx.font = '12px monospace';
    ctx.fillText(sub, 14, 50);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    for (var i = 0; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(24 + i * 48, 62); ctx.lineTo(24 + i * 48, 206); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(24, 62 + i * 48); ctx.lineTo(168, 62 + i * 48); ctx.stroke();
    }
    var tex = new THREE.CanvasTexture(canvas);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Bespoke 3D model factory for each of the 10 stages
  function createStageModel(THREE, stageId, shared, isHolo) {
    var rootGroup = new THREE.Group();
    var dynamic = {};

    function matStd(opts) {
      if (isHolo) {
        return new THREE.MeshBasicMaterial({
          color: 0x4cc2ff,
          wireframe: true,
          transparent: true,
          opacity: 0.18,
          depthWrite: false
        });
      }
      var merged = Object.assign({ envMapIntensity: 0.9 }, opts);
      return new THREE.MeshStandardMaterial(merged);
    }

    function matTrans(opts) {
      if (isHolo) {
        return new THREE.MeshBasicMaterial({
          color: 0x3b637c,
          wireframe: true,
          transparent: true,
          opacity: 0.12,
          depthWrite: false
        });
      }
      var merged = Object.assign({ envMapIntensity: 1.0 }, opts);
      return new THREE.MeshStandardMaterial(merged);
    }

    var darkMetal = matStd({ color: 0x18212b, roughness: 0.30, metalness: 0.80, envMapIntensity: 1.15 });
    var midMetal = matStd({ color: 0x273543, roughness: 0.28, metalness: 0.82, envMapIntensity: 1.25 });

    // ---- shared decal / panel helpers (textures are cached on `shared`) ----
    function sharedTex(key, make) {
      if (isHolo) return null;
      var cache = shared._texCache || (shared._texCache = {});
      if (!cache[key]) cache[key] = make();
      return cache[key];
    }

    function texMat(tex, extra) {
      if (isHolo || !tex) return matStd();
      // Slightly self-lit so the printed graph/label stays readable under any studio light.
      return new THREE.MeshStandardMaterial(Object.assign({
        map: tex,
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: 0.34,
        roughness: 0.46,
        metalness: 0.06,
        envMapIntensity: 0.55
      }, extra || {}));
    }

    // An upright readable panel: metal backing + textured face, leaning back by rot[0].
    function panel(tex, w, h, pos, rot) {
      var g = new THREE.Group();
      g.position.set(pos[0], pos[1], pos[2]);
      g.rotation.set(rot[0] || 0, rot[1] || 0, 0);
      var back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, h + 0.05, 0.04), midMetal);
      back.position.z = -0.022;
      g.add(back);
      var face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), texMat(tex));
      face.position.z = 0.002;
      g.add(face);
      rootGroup.add(g);
      return g;
    }

    // Map a normalized (u, v) plot coordinate onto a makeGraphTexture() board of size W x H.
    function graphXY(u, v, W, H) {
      var cu = CL.color.clamp(u, 0, 1);
      var cv = CL.color.clamp(v, 0, 1);
      return [((32 + cu * 256) / 320 - 0.5) * W, (0.5 - (24 + (1 - cv) * 192) / 240) * H];
    }

    // A glowing 3D curve drawn just in front of a graph board.
    function curveTube(points, color, emissive) {
      var curve = new THREE.CatmullRomCurve3(points);
      var mat = isHolo ? matTrans() : new THREE.MeshStandardMaterial({
        color: color,
        emissive: emissive,
        emissiveIntensity: 0.78,
        roughness: 0.25,
        metalness: 0.2
      });
      return new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.017, 8, false), mat);
    }

    function post(x, yBottom, yTop, z) {
      var m = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, yTop - yBottom, 10), midMetal);
      m.position.set(x, (yBottom + yTop) / 2, z);
      rootGroup.add(m);
      return m;
    }

    if (stageId === 'scene') {
      // 01 Scene Light: Studio key-light + lens flare sprite + soft alpha volumetric cone + dark cyc + subject
      if (!isHolo) {
        var cycGeo = new THREE.CylinderGeometry(1.08, 1.08, 1.22, 24, 1, true, Math.PI * 0.72, Math.PI * 0.72);
        var cycMat = new THREE.MeshStandardMaterial({
          color: 0x121820,
          roughness: 0.92,
          metalness: 0.05,
          envMapIntensity: 0.2,
          side: THREE.DoubleSide
        });
        var cyc = new THREE.Mesh(cycGeo, cycMat);
        cyc.position.set(0.18, -0.24, -0.18);
        rootGroup.add(cyc);
      }

      var lightRig = new THREE.Group();
      lightRig.position.set(-0.78, 1.22, -0.48);
      lightRig.lookAt(0.28, -0.22, 0.2);

      var lampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.27, 0.34, 18), darkMetal);
      lampHousing.rotation.x = Math.PI / 2;
      lightRig.add(lampHousing);

      var keyBulbMat = isHolo ? matTrans() : new THREE.MeshBasicMaterial({ color: 0xfff2d6 });
      var keyBulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 16), keyBulbMat);
      keyBulb.position.z = 0.17;
      lightRig.add(keyBulb);

      if (!isHolo) {
        var flareMat = new THREE.SpriteMaterial({
          map: shared.glowTex,
          color: 0xffe4b2,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        var flare = new THREE.Sprite(flareMat);
        flare.scale.set(0.82, 0.82, 1);
        flare.position.z = 0.22;
        lightRig.add(flare);
        dynamic.flareMat = flareMat;

        var coneMat = new THREE.MeshBasicMaterial({
          color: 0xffdf9e,
          transparent: true,
          opacity: 0.30,
          alphaMap: shared.coneAlphaTex,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        var coneGeo = new THREE.ConeGeometry(0.92, 2.20, 32, 1, true);
        coneGeo.translate(0, -1.10, 0);
        coneGeo.rotateX(-Math.PI / 2);
        var cone = new THREE.Mesh(coneGeo, coneMat);
        cone.position.z = 0.18;
        lightRig.add(cone);
        dynamic.coneMat = coneMat;
        dynamic.bulbMat = keyBulbMat;
      }
      rootGroup.add(lightRig);

      // Calibration stand + 18% gray sphere
      var stand = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.18, 0.44, 16), darkMetal);
      stand.position.set(0.22, -0.60, 0.22);
      rootGroup.add(stand);

      var graySphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.30, 28, 28),
        matStd({ color: 0x7a7d80, roughness: 0.48, metalness: 0.08, envMapIntensity: 0.9 })
      );
      graySphere.position.set(0.22, -0.15, 0.22);
      rootGroup.add(graySphere);

      // ColorChecker card
      var cardMat = isHolo ? matStd() : new THREE.MeshStandardMaterial({
        map: shared.checkerTex,
        roughness: 0.52,
        metalness: 0.06,
        envMapIntensity: 0.55
      });
      var card = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.04), cardMat);
      card.position.set(0.54, -0.46, -0.22);
      card.rotation.y = -0.38;
      card.rotation.x = -0.14;
      rootGroup.add(card);

      // Practical bright window frame
      var winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.64, 0.48), darkMetal);
      winFrame.position.set(-0.22, -0.24, -0.68);
      winFrame.rotation.y = 0.35;
      var winGlowMat = isHolo ? matTrans() : new THREE.MeshBasicMaterial({ color: 0xffe8bf });
      var winPane = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.50, 0.36), winGlowMat);
      winFrame.add(winPane);
      rootGroup.add(winFrame);
      dynamic.winGlowMat = winGlowMat;

    } else if (stageId === 'sensor') {
      // 02 Sensor: Chunky dark anodized cutaway cinema camera + 3 curved physical glass lenses + Bayer die
      var anodized = matStd({ color: 0x161f28, roughness: 0.28, metalness: 0.85, envMapIntensity: 1.35 });
      var chromeRing = matStd({ color: 0x3b4d5f, roughness: 0.22, metalness: 0.90, envMapIntensity: 1.4 });

      // Machined tripod bridge / dovetail base resting cleanly on Zone 1 deck
      var bridge = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.22, 0.72), anodized);
      bridge.position.set(-0.02, -0.84, 0);
      rootGroup.add(bridge);

      var railTop = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.85, 12), chromeRing);
      railTop.rotation.z = Math.PI / 2;
      railTop.position.set(-0.10, -0.62, 0.45);
      rootGroup.add(railTop);
      var railBot = railTop.clone();
      railBot.position.z = -0.45;
      rootGroup.add(railBot);

      // Chunky cutaway matte-box front hood + barrel spine behind optical path
      var frontHood = new THREE.Mesh(new THREE.TorusGeometry(0.50, 0.055, 12, 28, Math.PI * 1.4), anodized);
      frontHood.rotation.y = Math.PI / 2;
      frontHood.rotation.x = Math.PI * 0.22;
      frontHood.position.x = -0.88;
      rootGroup.add(frontHood);

      // Upper & lower cutaway barrel arches
      [-0.42, 0.02].forEach(function (lx, idx) {
        var arch = new THREE.Mesh(
          new THREE.TorusGeometry(0.45 - idx * 0.03, 0.048, 12, 28, Math.PI * 1.35),
          anodized
        );
        arch.rotation.y = Math.PI / 2;
        arch.rotation.x = Math.PI * 0.24;
        arch.position.x = lx;
        rootGroup.add(arch);
      });

      // Rear camera body cutaway block with cooling ribs
      var camBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.06, 1.12), anodized);
      camBody.position.set(0.68, -0.10, 0);
      rootGroup.add(camBody);

      var topHandle = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.08, 0.16), chromeRing);
      topHandle.position.set(0.60, 0.56, 0);
      rootGroup.add(topHandle);
      var handlePost = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.16, 0.14), anodized);
      handlePost.position.set(0.74, 0.45, 0);
      rootGroup.add(handlePost);

      // 3 Curved Optical Glass Lens Elements (LatheGeometry)
      var glassMat = isHolo ? matTrans() : new THREE.MeshPhysicalMaterial({
        color: 0x76d6ff,
        emissive: 0x0c344a,
        emissiveIntensity: 0.22,
        roughness: 0.06,
        metalness: 0.04,
        transparent: true,
        opacity: 0.48,
        transmission: 0.35,
        ior: 1.52,
        reflectivity: 0.9,
        envMapIntensity: 1.75
      });
      [-0.84, -0.40, 0.04].forEach(function (lx, idx) {
        var r = 0.40 - idx * 0.035;
        var pts = [];
        for (var k = 0; k <= 12; k++) {
          var t = (k / 12) * Math.PI - Math.PI / 2;
          pts.push(new THREE.Vector2(Math.cos(t) * r, Math.sin(t) * 0.072));
        }
        var lensGeo = new THREE.LatheGeometry(pts, 28);
        lensGeo.rotateZ(Math.PI / 2);
        var lens = new THREE.Mesh(lensGeo, glassMat);
        lens.position.x = lx;
        rootGroup.add(lens);
      });

      // Soft feathered converging focus ray cone inside barrel
      if (!isHolo) {
        var focusConeGeo = new THREE.CylinderGeometry(0.38, 0.13, 1.32, 28, 1, true);
        focusConeGeo.rotateZ(Math.PI / 2);
        var focusMat = new THREE.MeshBasicMaterial({
          color: 0xffe29a,
          transparent: true,
          opacity: 0.24,
          alphaMap: shared.focusAlphaTex,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        var focusCone = new THREE.Mesh(focusConeGeo, focusMat);
        focusCone.position.x = -0.20;
        rootGroup.add(focusCone);
        dynamic.focusMat = focusMat;
      }

      // Silicon wafer + glowing RGGB Bayer mosaic
      var wafer = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.72, 0.76),
        matStd({ color: 0x1b2733, roughness: 0.18, metalness: 0.88, envMapIntensity: 1.4 })
      );
      wafer.position.set(0.45, -0.04, 0);
      rootGroup.add(wafer);

      var bayerMat = isHolo ? matStd() : new THREE.MeshStandardMaterial({
        map: shared.bayerTex,
        emissive: 0x1b2b38,
        emissiveMap: shared.bayerTex,
        emissiveIntensity: 0.65,
        roughness: 0.22,
        metalness: 0.35,
        envMapIntensity: 1.1
      });
      var bayerMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.54), bayerMat);
      bayerMesh.rotation.y = -Math.PI / 2;
      bayerMesh.position.set(0.415, -0.04, 0);
      rootGroup.add(bayerMesh);

    } else if (stageId === 'log') {
      // 03 Log Encode: ISP package carrying a literal LogC3 transfer-curve graph + linear-in / log-out bars
      var chip = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.16, 0.98), darkMetal);
      chip.position.y = -0.62;
      rootGroup.add(chip);

      var pinMat = matStd({ color: 0xe6a84c, roughness: 0.25, metalness: 0.95, envMapIntensity: 1.4 });
      for (var p = -2; p <= 2; p++) {
        var pinF = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.12), pinMat);
        pinF.position.set(p * 0.20, -0.66, 0.54);
        rootGroup.add(pinF);
        var pinB = pinF.clone();
        pinB.position.z = -0.54;
        rootGroup.add(pinB);
      }

      // The graph is the stage: scene-linear in (x) -> LogC3 code out (y)
      var logBoard = panel(
        sharedTex('logGraph', function () {
          return makeGraphTexture(THREE, 'scene-linear in', 'LogC3 code', 'LogC3 encode');
        }),
        1.0, 0.75, [0, -0.04, -0.22], [-0.16, 0, 0]
      );
      post(-0.36, -0.54, -0.36, -0.25);
      post(0.36, -0.54, -0.36, -0.25);

      var logPts = [];
      for (var k = 0; k <= 20; k++) {
        var lt = k / 20;
        var lxy = graphXY(lt, CL.color.logc3.encode(lt * 16.0), 1.0, 0.75);
        logPts.push(new THREE.Vector3(lxy[0], lxy[1], 0.03));
      }
      var logCurve = curveTube(logPts, 0xffb454, 0xff9b2f);
      logBoard.add(logCurve);
      dynamic.accentMat = logCurve.material;

      // Compression bars: three tall scene-linear values in, three short log codes out
      var barMat = matStd({ color: 0x57d9a3, emissive: 0x57d9a3, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.2 });
      [0.20, 0.42, 0.62].forEach(function (h, i) {
        var inBar = new THREE.Mesh(new THREE.BoxGeometry(0.075, h, 0.075), barMat);
        inBar.position.set(-0.44 + i * 0.11, -0.54 + h * 0.5, 0.32);
        rootGroup.add(inBar);
      });
      var outBarMat = matStd({ color: 0xffb454, emissive: 0xffb454, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.2 });
      [0.22, 0.29, 0.35].forEach(function (h, i) {
        var outBar = new THREE.Mesh(new THREE.BoxGeometry(0.075, h, 0.075), outBarMat);
        outBar.position.set(0.22 + i * 0.11, -0.54 + h * 0.5, 0.32);
        rootGroup.add(outBar);
      });

    } else if (stageId === 'file') {
      // 04 File: CFexpress/SSD drive module + gold pins + status LED + 10-bit data packets
      var bay = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.15, 0.98), darkMetal);
      bay.position.y = -0.65;
      rootGroup.add(bay);

      var ssdBody = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.20, 0.68), midMetal);
      ssdBody.position.set(0, -0.47, 0);
      rootGroup.add(ssdBody);

      var labelMat = isHolo ? matStd() : new THREE.MeshStandardMaterial({
        map: shared.driveTex,
        roughness: 0.35,
        metalness: 0.35,
        envMapIntensity: 1.0
      });
      var driveTop = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.48), labelMat);
      driveTop.rotation.x = -Math.PI / 2;
      driveTop.position.set(0, -0.365, 0);
      rootGroup.add(driveTop);

      var goldMat = matStd({ color: 0xffc857, roughness: 0.22, metalness: 0.95, envMapIntensity: 1.4 });
      for (var c = -2; c <= 2; c++) {
        var contact = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.065), goldMat);
        contact.position.set(-0.47, -0.49, c * 0.105);
        rootGroup.add(contact);
      }

      var ledMat = isHolo ? matTrans() : new THREE.MeshBasicMaterial({ color: 0xffb454 });
      var led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), ledMat);
      led.position.set(0.36, -0.365, 0.26);
      rootGroup.add(led);
      dynamic.ledMat = ledMat;

      if (!isHolo) {
        var packetMat = new THREE.MeshStandardMaterial({
          color: 0xffb454,
          emissive: 0xff9b2f,
          emissiveIntensity: 0.62,
          roughness: 0.25,
          metalness: 0.3
        });
        for (var b = 0; b < 3; b++) {
          var pkt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.15), packetMat);
          pkt.position.set(-0.20 + b * 0.20, -0.24 + b * 0.065, -0.16);
          rootGroup.add(pkt);
        }
        dynamic.accentMat = packetMat;
      }

    } else if (stageId === 'idt') {
      // 05 IDT: camera file card in -> 3x3 matrix plate -> ACES scene-linear card out
      var plinth = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.14, 0.92), darkMetal);
      plinth.position.y = -0.75;
      rootGroup.add(plinth);

      // Input: the log-encoded camera file (LogC3 code values, AWG3 primaries)
      panel(
        sharedTex('idtIn', function () {
          return makeCardTexture(THREE, 'LogC3', 'AWG3 camera', 'log');
        }),
        0.40, 0.52, [-0.46, -0.36, -0.04], [-0.14, 0.32, 0]
      );

      // Output: decoded + re-primaried ACES scene-linear (AP1)
      panel(
        sharedTex('idtOut', function () {
          return makeCardTexture(THREE, 'ACEScg', 'AP1 linear', 'linear');
        }),
        0.40, 0.52, [0.46, -0.36, -0.04], [-0.14, -0.32, 0]
      );

      // The transform itself: a 3x3 matrix of lit cells
      var matrixBoard = panel(
        sharedTex('idtMatrix', function () {
          return makeMatrixTexture(THREE, 'IDT', '3x3 matrix');
        }),
        0.48, 0.56, [0, -0.34, 0.06], [-0.12, 0, 0]
      );
      var cellMat = isHolo ? matTrans() : new THREE.MeshStandardMaterial({
        color: 0x6ef0b8,
        emissive: 0x1b6d4d,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.2
      });
      var cellWeights = [
        [0.95, 0.30, 0.18],
        [0.22, 0.90, 0.26],
        [0.16, 0.34, 0.88]
      ];
      for (var row = 0; row < 3; row++) {
        for (var col = 0; col < 3; col++) {
          var cell = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.092, 0.02), cellMat);
          cell.position.set((col - 1) * 0.12, 0.065 - row * 0.12, 0.014);
          if (!isHolo) cell.scale.setScalar(0.45 + cellWeights[row][col] * 0.55);
          matrixBoard.add(cell);
        }
      }
      dynamic.accentMat = cellMat;

    } else if (stageId === 'working') {
      // 06 ACEScg: the working-space gamut plate (CIE xy + AP1 triangle) + live RGB probe cube
      var socket = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.86, 0.14, 32), darkMetal);
      socket.position.y = -0.85;
      rootGroup.add(socket);

      panel(
        sharedTex('ap1Plate', function () { return makeChromaticityTexture(THREE); }),
        0.98, 0.98, [-0.18, -0.16, -0.20], [-0.18, 0.10, 0]
      );
      post(-0.44, -0.78, -0.62, -0.22);
      post(0.08, -0.78, -0.62, -0.24);

      // Live RGB probe: where the current packet sits inside the AP1 working volume
      var cubeGroup = new THREE.Group();
      cubeGroup.position.set(0.42, -0.48, 0.34);
      cubeGroup.rotation.set(0.22, -0.45, 0.12);
      cubeGroup.scale.setScalar(0.56);

      var boxGeo = new THREE.BoxGeometry(0.82, 0.82, 0.82);
      var wireMat = new THREE.LineBasicMaterial({
        color: isHolo ? 0x4cc2ff : 0x57d9a3,
        transparent: true,
        opacity: isHolo ? 0.24 : 0.78
      });
      cubeGroup.add(new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), wireMat));
      dynamic.wireMat = wireMat;

      if (!isHolo) {
        cubeGroup.add(new THREE.Mesh(boxGeo, new THREE.MeshPhysicalMaterial({
          color: 0x57d9a3,
          transparent: true,
          opacity: 0.16,
          roughness: 0.1,
          depthWrite: false,
          envMapIntensity: 1.2
        })));

        var origin = new THREE.Vector3(-0.41, -0.41, -0.41);
        [
          { end: new THREE.Vector3(0.50, -0.41, -0.41), col: 0xff5a5a },
          { end: new THREE.Vector3(-0.41, 0.50, -0.41), col: 0x57e39c },
          { end: new THREE.Vector3(-0.41, -0.41, 0.50), col: 0x4cc2ff }
        ].forEach(function (ax) {
          cubeGroup.add(new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([origin, ax.end]),
            new THREE.LineBasicMaterial({ color: ax.col })
          ));
        });

        var sampleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        var sampleSphere = new THREE.Mesh(new THREE.SphereGeometry(0.10, 16, 16), sampleMat);
        cubeGroup.add(sampleSphere);
        dynamic.sampleSphere = sampleSphere;
        dynamic.sampleMat = sampleMat;
      }

      rootGroup.add(cubeGroup);
      dynamic.cubeGroup = cubeGroup;

    } else if (stageId === 'grade') {
      // 07 Comp / grade: Brushed console deck + 3 glossy Lift/Gamma/Gain trackballs + ACEScct purple loop
      var deck = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.16, 0.86), darkMetal);
      deck.position.y = -0.58;
      deck.rotation.x = 0.24;
      rootGroup.add(deck);

      var ringColors = [0x4cc2ff, 0xd8e6f3, 0xffb454];
      [-0.39, 0.0, 0.39].forEach(function (bx, idx) {
        var well = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.024, 10, 24), midMetal);
        well.rotation.x = -Math.PI / 2 + 0.24;
        well.position.set(bx, -0.47, 0.05);
        rootGroup.add(well);

        var ballMat = isHolo ? matTrans() : new THREE.MeshStandardMaterial({
          color: ringColors[idx],
          emissive: ringColors[idx],
          emissiveIntensity: 0.22,
          roughness: 0.12,
          metalness: 0.55,
          envMapIntensity: 1.5
        });
        var ball = new THREE.Mesh(new THREE.SphereGeometry(0.108, 20, 20), ballMat);
        ball.position.set(bx, -0.43, 0.04);
        rootGroup.add(ball);
      });

      var cctMat = matStd({
        color: 0xc792ea,
        emissive: 0xc792ea,
        emissiveIntensity: 0.55,
        roughness: 0.22,
        metalness: 0.35
      });
      // The stage's actual job: a CDL card (slope / offset / power / sat) applied in ACEScct
      panel(
        sharedTex('gradeCard', function () { return makeGradeTexture(THREE); }),
        0.62, 0.465, [0, -0.02, -0.24], [-0.20, 0, 0]
      );
      post(-0.22, -0.52, -0.24, -0.27);
      post(0.22, -0.52, -0.24, -0.27);
      var cctRail = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.035, 0.035), cctMat);
      cctRail.position.set(0, -0.30, -0.20);
      rootGroup.add(cctRail);
      dynamic.accentMat = cctMat;

    } else if (stageId === 'rrt') {
      // 08 RRT: the tone curve itself — scene-linear in (x) -> display-referred out (y)
      var base = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.14, 0.86), darkMetal);
      base.position.y = -0.71;
      rootGroup.add(base);

      var rrtBoard = panel(
        sharedTex('rrtGraph', function () {
          return makeGraphTexture(THREE, 'scene-linear in', 'display out', 'RRT tone curve');
        }),
        1.04, 0.78, [0, -0.10, -0.18], [-0.16, 0, 0]
      );
      post(-0.38, -0.64, -0.44, -0.21);
      post(0.38, -0.64, -0.44, -0.21);

      var sPts = [];
      for (var s = 0; s <= 20; s++) {
        var u = s / 20;
        var lin = u * 8.0;
        var fit = CL.color.hill.fit([lin, lin, lin])[0];
        var sxy = graphXY(u, fit, 1.04, 0.78);
        sPts.push(new THREE.Vector3(sxy[0], sxy[1], 0.03));
      }
      var sCurve = curveTube(sPts, 0x4cc2ff, 0x2692cf);
      rrtBoard.add(sCurve);
      dynamic.accentMat = sCurve.material;

      if (!isHolo) {
        // HDR scene value in (tall) vs display-referred value out (rolled off)
        var inSpike = new THREE.Mesh(
          new THREE.BoxGeometry(0.085, 0.62, 0.085),
          new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb454, emissiveIntensity: 0.55, roughness: 0.25 })
        );
        inSpike.position.set(-0.50, -0.33, 0.30);
        rootGroup.add(inSpike);

        var outRoll = new THREE.Mesh(
          new THREE.BoxGeometry(0.085, 0.30, 0.085),
          new THREE.MeshStandardMaterial({ color: 0x4cc2ff, emissive: 0x4cc2ff, emissiveIntensity: 0.55, roughness: 0.25 })
        );
        outRoll.position.set(0.50, -0.49, 0.30);
        rootGroup.add(outRoll);
      }

    } else if (stageId === 'odt') {
      // 09 ODT: the display-target choice — one target card per output (gamut triangle + peak nits)
      var baseManifold = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.14, 0.98), darkMetal);
      baseManifold.position.y = -0.68;
      rootGroup.add(baseManifold);

      var hubMat = matStd({
        color: 0x4cc2ff,
        emissive: 0x1d75a6,
        emissiveIntensity: 0.45,
        roughness: 0.18,
        metalness: 0.55,
        envMapIntensity: 1.3
      });
      var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.20, 20), hubMat);
      hub.position.set(0, -0.51, 0.26);
      rootGroup.add(hub);
      dynamic.accentMat = hubMat;

      var REC709 = [[0.64, 0.33], [0.30, 0.60], [0.15, 0.06]];
      var P3 = [[0.680, 0.320], [0.265, 0.690], [0.150, 0.060]];
      var REC2020 = [[0.708, 0.292], [0.170, 0.797], [0.131, 0.046]];
      [
        { key: 'odt709', tri: REC709, css: 'rgba(76,194,255,1)', label: 'Rec.709', nits: 100, pos: [-0.44, -0.34, 0.02], ry: 0.34 },
        { key: 'odtP3', tri: P3, css: 'rgba(199,146,234,1)', label: 'DCI-P3', nits: 500, pos: [0.0, -0.33, -0.20], ry: 0 },
        { key: 'odt2020', tri: REC2020, css: 'rgba(154,208,255,1)', label: 'Rec.2020', nits: 1000, pos: [0.44, -0.34, 0.02], ry: -0.34 }
      ].forEach(function (t) {
        panel(
          sharedTex(t.key, function () {
            return makeTargetTexture(THREE, t.tri, t.css, t.label, t.nits);
          }),
          0.36, 0.504, t.pos, [-0.14, t.ry, 0]
        );
      });

    } else if (stageId === 'display') {
      // 10 Display: Studio reference monitor on weighted stand + bezel + LIVE CanvasTexture screen
      var monGroup = new THREE.Group();
      monGroup.rotation.y = -0.38;

      var standBase = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.60), darkMetal);
      standBase.position.y = -0.92;
      monGroup.add(standBase);

      var neck = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.66, 0.11), midMetal);
      neck.position.set(0, -0.55, -0.10);
      monGroup.add(neck);

      var bezel = new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.10, 0.09), darkMetal);
      bezel.position.set(0, 0.05, 0);
      monGroup.add(bezel);

      var hoodTop = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.04, 0.20), midMetal);
      hoodTop.position.set(0, 0.59, 0.05);
      monGroup.add(hoodTop);

      var tallyMat = isHolo ? matTrans() : new THREE.MeshBasicMaterial({ color: 0x57d9a3 });
      var tally = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.028, 0.03), tallyMat);
      tally.position.set(0.74, -0.47, 0.05);
      monGroup.add(tally);
      dynamic.tallyMat = tallyMat;

      var screenMat = isHolo ? matTrans() : new THREE.MeshBasicMaterial({
        map: shared.monitorTex || null,
        color: 0xffffff
      });
      var screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.96), screenMat);
      screenMesh.position.set(0, 0.05, 0.05);
      monGroup.add(screenMesh);
      dynamic.screenMat = screenMat;

      rootGroup.add(monGroup);
    }

    return { group: rootGroup, dynamic: dynamic };
  }

  function Pipeline3D(container, opts) {
    this.container = container;
    this.opts = opts || {};
    this.stagesById = {};
    (this.opts.stages || []).forEach(function (s) {
      this.stagesById[s.id] = s;
    }, this);

    this.reducedMotion = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.disposed = false;
    this.webglReady = false;
    this.selectedSlot = 0;
    this.hoveredSlot = -1;
    this.targetSlot = -1;
    this.hintSlot = -1;
    this.playing = false;
    this.lastFrameTime = performance.now();

    this.slots = CL.color.pipeline.order.slice();
    this.evalResult = null;
    this.showDisplaySplits = true;
    this.currentPreset = 'full';

    this._anim = null;
    this._fly = null;
    this._envRT = null;
    this._slotWrappers = [];
    this._solidAssemblies = {};
    this._holoAssemblies = [];
    this._labelEls = [];
    this._tubeMeshes = [];
    this._splitGroup = null;
    this._branchAnchors = [];
    this._masterCurve = null;
    this._streamPackets = [];
    this._heroPacket = null;

    this._init();
  }

  Pipeline3D.prototype._init = function () {
    var THREE = root.THREE;
    if (!THREE) {
      this._fail('Three.js bundle not loaded.');
      return;
    }

    this.container.innerHTML = '';
    var canvasWrap = document.createElement('div');
    canvasWrap.className = 'p3d-canvas-wrap';
    var labelsWrap = document.createElement('div');
    labelsWrap.className = 'p3d-labels';
    this.container.appendChild(canvasWrap);
    this.container.appendChild(labelsWrap);
    this.labelsWrap = labelsWrap;

    var renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance'
      });
      if (!renderer.getContext()) throw new Error('WebGL context unavailable');
    } catch (err) {
      this._fail(err && err.message ? err.message : 'WebGL initialization failed');
      return;
    }

    this.THREE = THREE;
    this.renderer = renderer;
    this.webglReady = true;

    var width = Math.max(this.container.clientWidth || 720, 260);
    var height = Math.max(this.container.clientHeight || 460, 280);
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping || THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.12;
    canvasWrap.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x080c11);
    scene.fog = new THREE.FogExp2(0x080c11, 0.020);
    this.scene = scene;

    // Procedural studio softbox IBL (zero network calls)
    try {
      this._envRT = buildStudioIBL(THREE, renderer);
      scene.environment = this._envRT.texture;
    } catch (e) { /* graceful fallback without IBL */ }

    var camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 140);
    this.camera = camera;

    var controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !this.reducedMotion;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.8;
    controls.maxDistance = 38;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minPolarAngle = 0.14;
    this.controls = controls;

    var self = this;
    controls.addEventListener('start', function () {
      self._fly = null;
    });

    // Studio key / rim / practical lights
    scene.add(new THREE.AmbientLight(0xcde2f2, 0.55));
    scene.add(new THREE.HemisphereLight(0x88ccee, 0x0b1118, 0.90));

    var keyLight = new THREE.DirectionalLight(0xf6f9ff, 1.85);
    keyLight.position.set(6, 15, 11);
    scene.add(keyLight);

    var rimLight = new THREE.DirectionalLight(0x4cc2ff, 1.15);
    rimLight.position.set(-11, 6, -11);
    scene.add(rimLight);

    var setLight = new THREE.PointLight(0xffe0a3, 1.8, 10);
    setLight.position.set(-9.5, 1.1, 0.3);
    scene.add(setLight);

    var biasLight = new THREE.PointLight(0x4cc2ff, 1.4, 8);
    biasLight.position.set(11.4, -0.2, -1.0);
    scene.add(biasLight);

    // Shared textures
    var offMonitor = document.createElement('canvas');
    offMonitor.width = 200;
    offMonitor.height = 112;
    var monitorTex = new THREE.CanvasTexture(offMonitor);
    if (THREE.SRGBColorSpace) monitorTex.colorSpace = THREE.SRGBColorSpace;
    this._monitorCanvas = offMonitor;
    this._monitorTex = monitorTex;

    this._shared = {
      glowTex: makeGlowTexture(THREE),
      shadowTex: makeContactShadowTexture(THREE),
      coneAlphaTex: makeConeAlphaTexture(THREE, 'cone'),
      focusAlphaTex: makeConeAlphaTexture(THREE, 'focus'),
      backdropTex: makeBackdropTexture(THREE),
      checkerTex: makeColorCheckerTexture(THREE),
      bayerTex: makeBayerTexture(THREE),
      driveTex: makeDriveDecalTexture(THREE),
      monitorTex: monitorTex
    };

    buildStudioZones(THREE, scene, this._shared.backdropTex);
    this._buildSlotBasesAndModels();
    this._buildDisplayBranches();
    this._buildPackets();
    this._bindInteractions();
    this.setCameraPreset('full', true);

    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(function () { self._resize(); });
      this._ro.observe(this.container);
    } else {
      this._onResize = function () { self._resize(); };
      root.addEventListener('resize', this._onResize);
    }

    if (this.opts.onReady) this.opts.onReady(true);
    this._loop();
  };

  Pipeline3D.prototype._fail = function (reason) {
    this.webglReady = false;
    this.container.innerHTML =
      '<div class="p3d-fallback">' +
      '  <div class="badge warn">3D WebGL unavailable</div>' +
      '  <p>WebGL could not initialize (' + String(reason).replace(/</g, '&lt;') + '). Use the interactive slot strip below to explore and reconstruct the pipeline.</p>' +
      '</div>';
    if (this.opts.onReady) this.opts.onReady(false, reason);
  };

  Pipeline3D.prototype._buildSlotBasesAndModels = function () {
    var THREE = this.THREE;
    var self = this;
    var ringGeo = new THREE.RingGeometry(0.72, 0.84, 36);
    ringGeo.rotateX(-Math.PI / 2);
    var shadowGeo = new THREE.PlaneGeometry(1.95, 1.65);
    shadowGeo.rotateX(-Math.PI / 2);
    var hitGeo = new THREE.BoxGeometry(1.65, 1.55, 1.40);
    var hitMat = new THREE.MeshBasicMaterial({ visible: false });

    SLOT_POSITIONS.forEach(function (pos, i) {
      var wrapper = new THREE.Group();
      wrapper.position.set(pos[0], pos[1], pos[2]);

      // Grounded soft contact shadow resting cleanly at deck surface (DECK_TOP_Y + 0.008)
      var shadowMat = new THREE.MeshBasicMaterial({
        map: self._shared.shadowTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false
      });
      var shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
      shadowMesh.position.y = (DECK_TOP_Y + 0.008) - pos[1];
      wrapper.add(shadowMesh);

      var hitBox = new THREE.Mesh(hitGeo, hitMat);
      hitBox.position.y = -0.15;
      hitBox.userData = { slotIndex: i };
      wrapper.add(hitBox);

      var ringMat = new THREE.MeshBasicMaterial({
        color: SIDE_COLORS.select,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      var ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.y = (DECK_TOP_Y + 0.015) - pos[1];
      wrapper.add(ringMesh);

      var stageId = CL.color.pipeline.order[i];
      var holo = createStageModel(THREE, stageId, self._shared, true);
      holo.group.visible = false;
      wrapper.add(holo.group);
      self._holoAssemblies.push(holo.group);

      self.scene.add(wrapper);
      self._slotWrappers.push({
        slotIndex: i,
        wrapper: wrapper,
        hitBox: hitBox,
        ringMat: ringMat,
        basePos: new THREE.Vector3(pos[0], pos[1], pos[2])
      });

      var solid = createStageModel(THREE, stageId, self._shared, false);
      solid.group.visible = false;
      self.scene.add(solid.group);
      self._solidAssemblies[stageId] = solid;

      var lbl = document.createElement('button');
      lbl.type = 'button';
      lbl.className = 'p3d-label';
      lbl.setAttribute('data-slot', String(i));
      lbl.innerHTML =
        '<span class="p3d-num">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span class="p3d-name"></span>' +
        '<span class="p3d-meta"></span>';
      lbl.addEventListener('click', function () {
        if (self.opts.onSelectSlot) self.opts.onSelectSlot(i);
      });
      self.labelsWrap.appendChild(lbl);
      self._labelEls.push(lbl);
    });
  };

  Pipeline3D.prototype._buildDisplayBranches = function () {
    var THREE = this.THREE;
    var split = new THREE.Group();
    var odtPos = new THREE.Vector3(SLOT_POSITIONS[8][0], DECK_TOP_Y + 0.25, SLOT_POSITIONS[8][2]);
    this._branchAnchors = [];

    var targets = [
      { pos: new THREE.Vector3(9.6,  0.42, -1.65), color: 0xc792ea, label: 'DCI-P3' },
      { pos: new THREE.Vector3(9.6, -0.96,  1.35), color: 0x9ad0ff, label: 'Rec.2020 PQ' }
    ];

    var self = this;
    targets.forEach(function (t) {
      var mid = odtPos.clone().lerp(t.pos, 0.5);
      mid.y += 0.12;
      var curve = new THREE.CatmullRomCurve3([odtPos, mid, t.pos]);
      split.add(new THREE.Mesh(
        new THREE.TubeGeometry(curve, 18, 0.014, 8, false),
        new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.65 })
      ));
      split.add(new THREE.Mesh(
        new THREE.TubeGeometry(curve, 18, 0.036, 8, false),
        new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false })
      ));

      var miniScreen = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.30, 0.50),
        new THREE.MeshStandardMaterial({
          color: 0x16222c,
          emissive: t.color,
          emissiveIntensity: 0.38,
          roughness: 0.25,
          metalness: 0.6
        })
      );
      miniScreen.position.copy(t.pos);
      miniScreen.rotation.y = -0.35;
      split.add(miniScreen);

      var bLbl = document.createElement('span');
      bLbl.className = 'p3d-branch-label';
      bLbl.textContent = t.label;
      self.labelsWrap.appendChild(bLbl);
      self._branchAnchors.push({ pos: t.pos.clone(), el: bLbl });
    });

    this.scene.add(split);
    this._splitGroup = split;
  };

  Pipeline3D.prototype._buildPackets = function () {
    var THREE = this.THREE;
    var sphereGeo = new THREE.SphereGeometry(0.055, 12, 12);
    var heroGeo = new THREE.SphereGeometry(0.095, 16, 16);

    for (var i = 0; i < 4; i++) {
      var mat = new THREE.MeshBasicMaterial({ color: 0xb0ecff });
      var mesh = new THREE.Mesh(sphereGeo, mat);
      var spriteMat = new THREE.SpriteMaterial({
        map: this._shared.glowTex,
        color: 0x4cc2ff,
        transparent: true,
        opacity: 0.82,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      var sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(0.48, 0.48, 1);
      mesh.add(sprite);
      mesh.visible = false;
      this.scene.add(mesh);
      this._streamPackets.push({ mesh: mesh, mat: mat, spriteMat: spriteMat, offset: i * 0.25 });
    }

    var heroMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    var hero = new THREE.Mesh(heroGeo, heroMat);
    var heroSpriteMat = new THREE.SpriteMaterial({
      map: this._shared.glowTex,
      color: 0xffd27a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var heroSprite = new THREE.Sprite(heroSpriteMat);
    heroSprite.scale.set(0.88, 0.88, 1);
    hero.add(heroSprite);
    hero.visible = false;
    this.scene.add(hero);
    this._heroPacket = { mesh: hero, mat: heroMat, spriteMat: heroSpriteMat, sprite: heroSprite };
  };

  Pipeline3D.prototype._bindInteractions = function () {
    var THREE = this.THREE;
    var dom = this.renderer.domElement;
    var raycaster = new THREE.Raycaster();
    var downPos = null;
    var self = this;

    function pickSlot(e) {
      var rect = dom.getBoundingClientRect();
      var ndc = {
        x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
        y: -((e.clientY - rect.top) / rect.height) * 2 + 1
      };
      raycaster.setFromCamera(ndc, self.camera);
      var targets = self._slotWrappers.map(function (w) { return w.hitBox; });
      var hits = raycaster.intersectObjects(targets, false);
      return hits.length ? hits[0].object.userData.slotIndex : -1;
    }

    this._onPointerDown = function (e) {
      downPos = { x: e.clientX, y: e.clientY };
    };
    this._onPointerUp = function (e) {
      if (!downPos) return;
      var dx = e.clientX - downPos.x;
      var dy = e.clientY - downPos.y;
      downPos = null;
      if (dx * dx + dy * dy > 25) return;
      var slot = pickSlot(e);
      if (slot >= 0 && self.opts.onSelectSlot) {
        self.opts.onSelectSlot(slot);
      }
    };
    this._onPointerMove = function (e) {
      var slot = pickSlot(e);
      if (slot !== self.hoveredSlot) {
        self.hoveredSlot = slot;
        dom.style.cursor = slot >= 0 ? 'pointer' : 'grab';
      }
    };

    dom.addEventListener('pointerdown', this._onPointerDown);
    dom.addEventListener('pointerup', this._onPointerUp);
    dom.addEventListener('pointermove', this._onPointerMove);
    dom.style.cursor = 'grab';
  };

  Pipeline3D.prototype.setMonitorCanvas = function (srcCanvas) {
    if (!this.webglReady || !this._monitorCanvas || !srcCanvas) return;
    var ctx = this._monitorCanvas.getContext('2d');
    ctx.drawImage(srcCanvas, 0, 0, this._monitorCanvas.width, this._monitorCanvas.height);
    this._monitorTex.needsUpdate = true;
  };

  Pipeline3D.prototype.setCameraPreset = function (presetKey, immediate) {
    this.currentPreset = presetKey;
    var preset = CAMERA_PRESETS[presetKey] || CAMERA_PRESETS.full;
    var aspect = this.camera ? this.camera.aspect : 1.7;
    var targetVec = new this.THREE.Vector3(preset.target[0], preset.target[1], preset.target[2]);
    var offset = new this.THREE.Vector3(
      preset.pos[0] - preset.target[0],
      preset.pos[1] - preset.target[1],
      preset.pos[2] - preset.target[2]
    );

    if (presetKey === 'full' && this.camera && this.THREE) {
      var vFov = this.THREE.MathUtils.degToRad(this.camera.fov);
      var hTan = Math.tan(vFov / 2) * Math.max(aspect, 0.5);
      // Fit ~22.6 world-unit diorama cleanly (~78-85% viewport width on desktop, full width on mobile)
      var neededDist = (aspect < 1.5 ? 12.6 : 11.4) / hTan;
      var currentDist = offset.length();
      if (neededDist > currentDist) {
        offset.multiplyScalar(neededDist / currentDist);
      }
    }
    var posVec = targetVec.clone().add(offset);

    if (immediate || this.reducedMotion || !this.webglReady) {
      this._fly = null;
      if (this.camera && this.controls) {
        this.camera.position.copy(posVec);
        this.controls.target.copy(targetVec);
        this.controls.update();
      }
      return;
    }

    this._fly = {
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos: posVec,
      endTarget: targetVec,
      t: 0,
      dur: 0.55
    };
  };

  Pipeline3D.prototype.focusSlot = function (slotIndex, immediate) {
    if (!this.webglReady || slotIndex < 0 || slotIndex >= this._slotWrappers.length) return;
    this.currentPreset = 'slot';
    var stageId = this.slots[slotIndex] || CL.color.pipeline.order[slotIndex];
    var camCfg = STAGE_CAMERA[stageId] || { offset: [0.4, 1.30, 3.0], look: [0, 0.1, 0] };
    var base = this._slotWrappers[slotIndex].basePos;

    var aspect = this.camera ? this.camera.aspect : 1.7;
    var narrowScale = aspect < 1.3 ? 1.28 : 1.0;

    var endTarget = new this.THREE.Vector3(
      base.x + camCfg.look[0],
      base.y + camCfg.look[1],
      base.z + camCfg.look[2]
    );
    var endPos = new this.THREE.Vector3(
      endTarget.x + camCfg.offset[0] * narrowScale,
      endTarget.y + camCfg.offset[1] * narrowScale,
      endTarget.z + camCfg.offset[2] * narrowScale
    );

    if (immediate || this.reducedMotion) {
      this._fly = null;
      this.camera.position.copy(endPos);
      this.controls.target.copy(endTarget);
      this.controls.update();
      return;
    }

    this._fly = {
      startPos: this.camera.position.clone(),
      startTarget: this.controls.target.clone(),
      endPos: endPos,
      endTarget: endTarget,
      t: 0,
      dur: 0.52
    };
  };

  // Compute clean port anchor coordinates for sleek fiber-optic signal routing
  function getStagePorts(THREE, stageId, basePos) {
    var busY = DECK_TOP_Y + 0.14; // Sleek floor-skimming fiber conduit above Zone 2 traces
    if (stageId === 'scene') {
      return {
        inPos: new THREE.Vector3(basePos.x, busY, basePos.z),
        outPos: new THREE.Vector3(basePos.x + 0.72, basePos.y - 0.34, basePos.z + 0.14)
      };
    }
    if (stageId === 'sensor') {
      return {
        inPos: new THREE.Vector3(basePos.x - 0.92, basePos.y - 0.04, basePos.z),
        outPos: new THREE.Vector3(basePos.x + 0.92, busY, basePos.z)
      };
    }
    if (stageId === 'display') {
      return {
        inPos: new THREE.Vector3(basePos.x - 0.62, busY + 0.08, basePos.z + 0.24),
        outPos: new THREE.Vector3(basePos.x - 0.62, busY + 0.08, basePos.z + 0.24)
      };
    }
    return {
      inPos: new THREE.Vector3(basePos.x - 0.45, busY, basePos.z),
      outPos: new THREE.Vector3(basePos.x + 0.45, busY, basePos.z)
    };
  }

  Pipeline3D.prototype.updatePipeline = function (slots, evalResult, opts) {
    this.slots = slots ? slots.slice() : [];
    this.evalResult = evalResult || null;
    if (opts) {
      if (opts.selectedSlot !== undefined) this.selectedSlot = opts.selectedSlot;
      if (opts.targetSlot !== undefined) this.targetSlot = opts.targetSlot;
      if (opts.hintSlot !== undefined) this.hintSlot = opts.hintSlot;
      if (opts.showDisplaySplits !== undefined) this.showDisplaySplits = !!opts.showDisplaySplits;
    }
    if (!this.webglReady) return;

    var self = this;
    Object.keys(this._solidAssemblies).forEach(function (id) {
      self._solidAssemblies[id].group.visible = false;
    });

    var activePoints = [];
    var activeSegments = [];
    var prevActiveIdx = -1;
    var prevPorts = null;

    for (var i = 0; i < this._slotWrappers.length; i++) {
      var wrap = this._slotWrappers[i];
      var stageId = this.slots[i] || null;
      var stageMeta = stageId ? this.stagesById[stageId] : null;
      var res = evalResult && evalResult.slots ? evalResult.slots[i] : null;
      var lbl = this._labelEls[i];
      var holo = this._holoAssemblies[i];

      if (!stageMeta) {
        holo.visible = true;
        lbl.className = 'p3d-label is-empty' +
          (i === this.selectedSlot ? ' is-active' : '') +
          (i === this.targetSlot ? ' is-target' : '') +
          (i === this.hintSlot ? ' is-hint' : '');
        lbl.querySelector('.p3d-name').textContent = 'Empty slot';
        lbl.querySelector('.p3d-meta').textContent = '';
      } else {
        holo.visible = false;
        var solid = this._solidAssemblies[stageId];
        if (solid) {
          solid.group.visible = true;
          solid.group.position.copy(wrap.basePos);
          this._updateStageDynamic(stageId, solid.dynamic, res);
        }

        var hasWarn = res && !res.ok;
        lbl.className = 'p3d-label side-' + stageMeta.side +
          (hasWarn ? ' has-warn' : '') +
          (i === this.selectedSlot ? ' is-active' : '') +
          (i === this.targetSlot ? ' is-target' : '') +
          (i === this.hintSlot ? ' is-hint' : '');
        lbl.querySelector('.p3d-name').textContent = stageMeta.name;
        lbl.querySelector('.p3d-meta').textContent = res && res.outState
          ? (hasWarn ? '⚠ ' : '') + res.outState.tf + ' · ' + res.outState.gamut
          : '';

        var ports = getStagePorts(this.THREE, stageId, wrap.basePos);
        var centerBus = ports.inPos.clone().lerp(ports.outPos, 0.5);
        activePoints.push({
          slotIndex: i,
          pos: stageId === 'scene' ? ports.outPos : stageId === 'display' ? ports.inPos : centerBus,
          ok: !hasWarn,
          sideHex: SIDE_COLORS[stageMeta.side] || SIDE_COLORS.scene
        });

        if (prevActiveIdx >= 0 && prevPorts) {
          var prevWarn = evalResult && evalResult.slots[prevActiveIdx] && !evalResult.slots[prevActiveIdx].ok;
          activeSegments.push({
            fromPos: prevPorts.outPos,
            toPos: ports.inPos,
            skippedGap: (i - prevActiveIdx) > 1,
            ok: !hasWarn && !prevWarn,
            colorHex: SIDE_COLORS[stageMeta.side] || SIDE_COLORS.scene
          });
        }
        prevActiveIdx = i;
        prevPorts = ports;
      }
    }

    if (this._splitGroup) {
      this._splitGroup.visible = this.showDisplaySplits && this.slots[8] === 'odt';
    }

    this._rebuildTubes(activePoints, activeSegments);
  };

  Pipeline3D.prototype._updateStageDynamic = function (stageId, dyn, res) {
    if (!dyn || !res || !res.outState) return;
    var THREE = this.THREE;
    var hasWarn = !res.ok;
    var out = res.outState;
    var col = rgbToPreviewColor(THREE, out.rgb, out.tf);

    if (stageId === 'scene') {
      if (dyn.bulbMat) dyn.bulbMat.color.copy(col);
      if (dyn.coneMat) dyn.coneMat.color.copy(col);
      if (dyn.flareMat) dyn.flareMat.color.copy(col);
      if (dyn.winGlowMat) dyn.winGlowMat.color.copy(col);
    } else if (stageId === 'sensor' && dyn.focusMat) {
      dyn.focusMat.color.copy(col);
    } else if (stageId === 'file' && dyn.ledMat) {
      dyn.ledMat.color.setHex(hasWarn || res.clipped ? SIDE_COLORS.warn : SIDE_COLORS.storage);
    } else if (stageId === 'working' && dyn.sampleSphere && dyn.sampleMat) {
      dyn.sampleMat.color.copy(col);
      var mapAxis = function (v) {
        if (v <= 1) return -0.37 + CL.color.clamp(v, 0, 1) * 0.74;
        return 0.37 + Math.min(0.26, Math.log1p(v - 1) * 0.085);
      };
      dyn.sampleSphere.position.set(mapAxis(out.rgb[0]), mapAxis(out.rgb[1]), mapAxis(out.rgb[2]));
    } else if (stageId === 'display' && dyn.tallyMat) {
      dyn.tallyMat.color.setHex(hasWarn ? SIDE_COLORS.warn : SIDE_COLORS.scene);
    }

    if (dyn.accentMat && dyn.accentMat.emissive) {
      if (hasWarn) dyn.accentMat.emissive.setHex(SIDE_COLORS.warn);
      else if (stageId === 'grade') dyn.accentMat.emissive.setHex(0xc792ea);
      else if (stageId === 'idt') dyn.accentMat.emissive.setHex(0x1b6d4d);
      else if (stageId === 'log' || stageId === 'file') dyn.accentMat.emissive.setHex(0xff9b2f);
      else dyn.accentMat.emissive.setHex(0x2692cf);
    }
  };

  Pipeline3D.prototype._rebuildTubes = function (activePoints, activeSegments) {
    var THREE = this.THREE;
    var self = this;

    this._tubeMeshes.forEach(function (m) {
      self.scene.remove(m);
      if (m.geometry) m.geometry.dispose();
      if (m.material) m.material.dispose();
    });
    this._tubeMeshes = [];

    // Sleek dual-layer fiber-optic beam: luminous 0.016 core + 0.045 additive outer sheath
    activeSegments.forEach(function (seg) {
      var mid = seg.fromPos.clone().lerp(seg.toPos, 0.5);
      mid.y += seg.skippedGap ? 0.65 : 0.04;
      var curve = new THREE.CatmullRomCurve3([seg.fromPos, mid, seg.toPos]);
      var col = (seg.skippedGap || !seg.ok) ? SIDE_COLORS.warn : seg.colorHex;

      var coreGeo = new THREE.TubeGeometry(curve, 22, 0.016, 8, false);
      var coreMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: seg.skippedGap ? 0.85 : 0.95
      });
      var coreMesh = new THREE.Mesh(coreGeo, coreMat);
      self.scene.add(coreMesh);
      self._tubeMeshes.push(coreMesh);

      var haloGeo = new THREE.TubeGeometry(curve, 22, 0.045, 8, false);
      var haloMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: seg.skippedGap ? 0.24 : 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      var haloMesh = new THREE.Mesh(haloGeo, haloMat);
      self.scene.add(haloMesh);
      self._tubeMeshes.push(haloMesh);
    });

    if (activePoints.length >= 2) {
      this._masterCurve = new THREE.CatmullRomCurve3(activePoints.map(function (p) { return p.pos; }));
      this._activePoints = activePoints;
      this._streamPackets.forEach(function (pk) { pk.mesh.visible = !self.reducedMotion; });
      this._heroPacket.mesh.visible = true;
    } else {
      this._masterCurve = null;
      this._activePoints = activePoints;
      this._streamPackets.forEach(function (pk) { pk.mesh.visible = false; });
      this._heroPacket.mesh.visible = activePoints.length === 1;
      if (activePoints.length === 1) {
        this._heroPacket.mesh.position.copy(activePoints[0].pos);
      }
    }
  };

  Pipeline3D.prototype.setPlaying = function (on) {
    this.playing = !!on;
  };

  Pipeline3D.prototype.setSelectedSlot = function (slotIndex) {
    this.selectedSlot = slotIndex;
    for (var i = 0; i < this._labelEls.length; i++) {
      this._labelEls[i].classList.toggle('is-active', i === slotIndex);
    }
  };

  Pipeline3D.prototype._resize = function () {
    if (!this.webglReady || this.disposed) return;
    var w = Math.max(this.container.clientWidth || 720, 260);
    var h = Math.max(this.container.clientHeight || 460, 280);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  Pipeline3D.prototype._projectLabels = function () {
    var w = this.container.clientWidth || 720;
    var h = this.container.clientHeight || 460;
    var tmp = new this.THREE.Vector3();

    for (var i = 0; i < this._slotWrappers.length; i++) {
      var wrap = this._slotWrappers[i];
      var lbl = this._labelEls[i];
      var isExpanded = (i === this.selectedSlot || i === this.hoveredSlot || i === this.hintSlot);
      lbl.classList.toggle('is-hovered', i === this.hoveredSlot && i !== this.selectedSlot);

      tmp.copy(wrap.basePos);
      tmp.y += (i === 0 ? 1.12 : 0.88);
      tmp.project(this.camera);

      var sx = (tmp.x * 0.5 + 0.5) * w;
      var sy = (-tmp.y * 0.5 + 0.5) * h;
      var padX = isExpanded ? 66 : 20;

      if (tmp.z > 1 || tmp.z < -1 || sx < padX || sx > w - padX || sy < 24 || sy > h - 14) {
        lbl.hidden = true;
      } else {
        lbl.hidden = false;
        lbl.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0) translate(-50%,-100%)';
      }
    }

    if (this._branchAnchors && this._splitGroup) {
      var showBranches = this._splitGroup.visible &&
        (this.selectedSlot === 8 || this.selectedSlot === 9 || this.currentPreset === 'display');
      for (var j = 0; j < this._branchAnchors.length; j++) {
        var ba = this._branchAnchors[j];
        if (!showBranches) {
          ba.el.hidden = true;
          continue;
        }
        tmp.copy(ba.pos);
        tmp.y += 0.32;
        tmp.project(this.camera);
        var bx = (tmp.x * 0.5 + 0.5) * w;
        var by = (-tmp.y * 0.5 + 0.5) * h;
        if (tmp.z > 1 || tmp.z < -1 || bx < 42 || bx > w - 42 || by < 20 || by > h - 14) {
          ba.el.hidden = true;
        } else {
          ba.el.hidden = false;
          ba.el.style.transform = 'translate3d(' + bx.toFixed(1) + 'px,' + by.toFixed(1) + 'px,0) translate(-50%,-100%)';
        }
      }
    }
  };

  Pipeline3D.prototype._loop = function () {
    if (this.disposed) return;
    var self = this;
    this._anim = root.requestAnimationFrame(function () { self._loop(); });

    var now = performance.now();
    var dt = Math.min((now - this.lastFrameTime) * 0.001, 0.05);
    this.lastFrameTime = now;
    var tSec = now * 0.001;

    if (this._fly) {
      this._fly.t = Math.min(1, this._fly.t + dt / this._fly.dur);
      var k = 1 - Math.pow(1 - this._fly.t, 3);
      this.camera.position.lerpVectors(this._fly.startPos, this._fly.endPos, k);
      this.controls.target.lerpVectors(this._fly.startTarget, this._fly.endTarget, k);
      if (this._fly.t >= 1) this._fly = null;
    }

    this.controls.update();

    var acescgDyn = this._solidAssemblies.working ? this._solidAssemblies.working.dynamic : null;
    if (acescgDyn && acescgDyn.cubeGroup && !this.reducedMotion) {
      acescgDyn.cubeGroup.rotation.y = -0.45 + tSec * 0.25;
    }

    for (var i = 0; i < this._slotWrappers.length; i++) {
      var w = this._slotWrappers[i];
      var isSel = i === this.selectedSlot;
      var isHov = i === this.hoveredSlot;
      var isHint = i === this.hintSlot;
      var isTarget = i === this.targetSlot;

      if (isHint) {
        w.ringMat.color.setHex(SIDE_COLORS.storage);
        w.ringMat.opacity = this.reducedMotion ? 0.85 : (0.52 + 0.38 * Math.sin(tSec * 5));
      } else if (isSel || isTarget) {
        w.ringMat.color.setHex(isTarget ? SIDE_COLORS.display : SIDE_COLORS.select);
        w.ringMat.opacity = 0.78;
      } else if (isHov) {
        w.ringMat.color.setHex(SIDE_COLORS.display);
        w.ringMat.opacity = 0.42;
      } else {
        w.ringMat.opacity = 0;
      }
    }

    if (this._masterCurve && this._activePoints && this._activePoints.length >= 2) {
      if (!this.reducedMotion) {
        for (var s = 0; s < this._streamPackets.length; s++) {
          var pk = this._streamPackets[s];
          var u = (tSec * 0.13 + pk.offset) % 1;
          this._masterCurve.getPointAt(u, pk.mesh.position);
        }
      }

      var activeIdx = -1;
      for (var a = 0; a < this._activePoints.length; a++) {
        if (this._activePoints[a].slotIndex === this.selectedSlot) {
          activeIdx = a;
          break;
        }
      }
      var heroU = activeIdx >= 0 ? activeIdx / (this._activePoints.length - 1) : 0;
      var heroPos = this._masterCurve.getPointAt(CL.color.clamp(heroU, 0, 1));
      if (this.reducedMotion) {
        this._heroPacket.mesh.position.copy(heroPos);
      } else {
        this._heroPacket.mesh.position.lerp(heroPos, Math.min(1, dt * 10));
        var pulse = 0.82 + 0.16 * Math.sin(tSec * 4.2);
        this._heroPacket.sprite.scale.set(pulse, pulse, 1);
      }
      if (this.evalResult && this.evalResult.slots[this.selectedSlot]) {
        var sr = this.evalResult.slots[this.selectedSlot];
        var hCol = rgbToPreviewColor(this.THREE, sr.outState.rgb, sr.outState.tf);
        this._heroPacket.spriteMat.color.copy(hCol);
      }
    }

    this._projectLabels();
    this.renderer.render(this.scene, this.camera);
  };

  Pipeline3D.prototype.dispose = function () {
    this.disposed = true;
    if (this._anim) root.cancelAnimationFrame(this._anim);
    if (this._ro) this._ro.disconnect();
    if (this._onResize) root.removeEventListener('resize', this._onResize);

    if (this.renderer && this.renderer.domElement) {
      var dom = this.renderer.domElement;
      if (this._onPointerDown) dom.removeEventListener('pointerdown', this._onPointerDown);
      if (this._onPointerUp) dom.removeEventListener('pointerup', this._onPointerUp);
      if (this._onPointerMove) dom.removeEventListener('pointermove', this._onPointerMove);
    }
    if (this.controls) this.controls.dispose();
    if (this.scene) {
      this.scene.traverse(function (obj) {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach(function (m) { m.dispose(); });
          else obj.material.dispose();
        }
      });
    }
    if (this._envRT) this._envRT.dispose();
    if (this._shared) {
      Object.keys(this._shared).forEach(function (k) {
        if (this._shared[k] && this._shared[k].dispose) this._shared[k].dispose();
      }, this);
      if (this._shared._texCache) {
        Object.keys(this._shared._texCache).forEach(function (k) {
          var t = this._shared._texCache[k];
          if (t && t.dispose) t.dispose();
        }, this);
      }
    }
    if (this.renderer) this.renderer.dispose();
    this.container.innerHTML = '';
  };

  CL.Pipeline3D = Pipeline3D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
