/* Color Lab — 3D Interactive Pipeline Viewport (Three.js + OrbitControls) */
(function (root) {
  'use strict';
  var CL = root.CL = root.CL || {};

  // Fixed spatial layout across 3 domain tiers:
  //   Scene-referred (green, elevated y ~ +0.85..+1.55)
  //   Storage / transport dip (amber, recessed y = -1.35)
  //   Display-referred (cyan, output deck y = -0.35..-1.05)
  var SLOT_POSITIONS = [
    [-9.9,  1.45,  1.10], // 0: Scene light
    [-7.7,  1.25,  0.65], // 1: Sensor
    [-5.4, -1.35, -1.45], // 2: Log encode (storage dip)
    [-3.1, -1.35, -1.55], // 3: File (storage dip)
    [-0.8,  0.85, -0.35], // 4: IDT (climb back up)
    [ 1.5,  1.55,  0.45], // 5: ACEScg (working plateau)
    [ 3.8,  1.45,  1.05], // 6: Comp / grade
    [ 6.1, -0.35,  0.15], // 7: RRT (scene -> display drop)
    [ 8.4, -1.05, -0.55], // 8: ODT
    [10.7, -1.05, -1.10]  // 9: Display
  ];

  var SIDE_COLORS = {
    scene:   0x57d9a3,
    storage: 0xffb454,
    display: 0x4cc2ff,
    empty:   0x2b4050,
    warn:    0xff6b6b,
    select:  0xe9f1f8
  };

  var CAMERA_PRESETS = {
    full:    { pos: [0.35, 5.1, 13.6], target: [0.35, 0.05, -0.1] },
    scene:   { pos: [-2.8, 4.0, 10.2], target: [-2.6, 0.25, -0.1] },
    display: { pos: [7.6, 2.7, 8.6],   target: [8.0, -0.75, -0.45] }
  };

  function makeGlowTexture(THREE) {
    var canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    var ctx = canvas.getContext('2d');
    var g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.25, 'rgba(255, 255, 255, 0.72)');
    g.addColorStop(0.6, 'rgba(255, 255, 255, 0.18)');
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    var tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function rgbToPreviewColor(THREE, rgb, domain, tf) {
    var C = CL.color;
    var r = rgb[0], g = rgb[1], b = rgb[2];
    if (tf === 'linear') {
      // Visualise linear intensity on an sRGB screen with gentle highlight compression
      var m = Math.max(r, g, b, 0);
      var scale = m > 1 ? (1 + Math.log1p(m - 1) * 0.22) / m : 1;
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

  function createTierDeck(THREE, x, y, z, w, d, colorHex) {
    var group = new THREE.Group();
    group.position.set(x, y, z);

    var slabGeo = new THREE.BoxGeometry(w, 0.08, d);
    var slabMat = new THREE.MeshStandardMaterial({
      color: 0x0b1117,
      roughness: 0.7,
      metalness: 0.2,
      transparent: true,
      opacity: 0.72
    });
    var slab = new THREE.Mesh(slabGeo, slabMat);
    group.add(slab);

    var edgeGeo = new THREE.EdgesGeometry(slabGeo);
    var edgeMat = new THREE.LineBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.36
    });
    group.add(new THREE.LineSegments(edgeGeo, edgeMat));

    // Subtle deck grid lines
    var pts = [];
    var step = 0.75;
    var hw = w * 0.5, hd = d * 0.5;
    for (var gx = -hw + step; gx < hw - 0.01; gx += step) {
      pts.push(new THREE.Vector3(gx, 0.045, -hd), new THREE.Vector3(gx, 0.045, hd));
    }
    for (var gz = -hd + step; gz < hd - 0.01; gz += step) {
      pts.push(new THREE.Vector3(-hw, 0.045, gz), new THREE.Vector3(hw, 0.045, gz));
    }
    if (pts.length) {
      var gridGeo = new THREE.BufferGeometry().setFromPoints(pts);
      var gridMat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.11
      });
      group.add(new THREE.LineSegments(gridGeo, gridMat));
    }

    return group;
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
    this.playProgress = 0; // 0..activeCount-1
    this.lastFrameTime = performance.now();

    this.slots = CL.color.pipeline.order.slice();
    this.evalResult = null;
    this.showDisplaySplits = true;

    this._anim = null;
    this._fly = null;
    this._stationNodes = [];
    this._labelEls = [];
    this._tubeMeshes = [];
    this._splitGroup = null;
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
      var gl = renderer.getContext();
      if (!gl) throw new Error('WebGL context unavailable');
    } catch (err) {
      this._fail(err && err.message ? err.message : 'WebGL initialization failed');
      return;
    }

    this.THREE = THREE;
    this.renderer = renderer;
    this.webglReady = true;

    var width = Math.max(this.container.clientWidth || 720, 260);
    var height = Math.max(this.container.clientHeight || 420, 280);
    renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping || THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.05;
    canvasWrap.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070a0d);
    scene.fog = new THREE.FogExp2(0x070a0d, 0.021);
    this.scene = scene;

    var camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    this.camera = camera;

    var controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !this.reducedMotion;
    controls.dampingFactor = 0.08;
    controls.minDistance = 4.5;
    controls.maxDistance = 36;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.minPolarAngle = 0.14;
    this.controls = controls;

    var self = this;
    controls.addEventListener('start', function () {
      self._fly = null;
    });

    // Studio lighting
    scene.add(new THREE.AmbientLight(0xd4e6f5, 0.85));
    scene.add(new THREE.HemisphereLight(0x7cc8f0, 0x0b1118, 1.05));

    var keyLight = new THREE.DirectionalLight(0xf3f8ff, 2.1);
    keyLight.position.set(7, 15, 11);
    scene.add(keyLight);

    var rimLight = new THREE.DirectionalLight(0x4cc2ff, 1.05);
    rimLight.position.set(-10, 6, -11);
    scene.add(rimLight);

    var storageLight = new THREE.PointLight(0xffb454, 1.6, 16);
    storageLight.position.set(-4.2, 0.5, -1.5);
    scene.add(storageLight);

    // Subtle studio floor grid + 3 tier decks
    var baseGrid = new THREE.GridHelper(34, 34, 0x16222c, 0x0f1820);
    baseGrid.position.set(0.4, -2.55, 0);
    scene.add(baseGrid);

    scene.add(createTierDeck(THREE, -8.8, 0.38, 0.88, 4.9, 2.8, SIDE_COLORS.scene));
    scene.add(createTierDeck(THREE, -4.25, -2.18, -1.50, 4.9, 2.8, SIDE_COLORS.storage));
    scene.add(createTierDeck(THREE, 1.5, 0.38, 0.38, 7.1, 3.3, SIDE_COLORS.scene));
    scene.add(createTierDeck(THREE, 8.4, -1.85, -0.52, 7.1, 3.1, SIDE_COLORS.display));

    // Shared geometries/textures
    this._glowTex = makeGlowTexture(THREE);
    this._buildStations();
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

  Pipeline3D.prototype._buildStations = function () {
    var THREE = this.THREE;
    var self = this;

    var baseGeo = new THREE.BoxGeometry(1.24, 0.22, 1.24);
    var glassGeo = new THREE.BoxGeometry(1.04, 0.96, 1.04);
    var edgeGeo = new THREE.EdgesGeometry(glassGeo);
    var coreGeo = new THREE.BoxGeometry(0.46, 0.66, 0.46);
    var ringGeo = new THREE.RingGeometry(0.76, 0.88, 32);
    ringGeo.rotateX(-Math.PI / 2);

    var gamutRingGeo = new THREE.TorusGeometry(0.76, 0.022, 8, 32);
    var cctArcGeo = new THREE.TorusGeometry(0.56, 0.02, 8, 28, Math.PI * 1.45);

    SLOT_POSITIONS.forEach(function (pos, i) {
      var group = new THREE.Group();
      group.position.set(pos[0], pos[1], pos[2]);

      var baseMat = new THREE.MeshStandardMaterial({
        color: 0x101820,
        roughness: 0.35,
        metalness: 0.72
      });
      var baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.position.y = -0.52;
      baseMesh.userData = { slotIndex: i };
      group.add(baseMesh);

      var glassMat = new THREE.MeshStandardMaterial({
        color: 0x162430,
        emissive: 0x09131c,
        emissiveIntensity: 0.45,
        roughness: 0.18,
        metalness: 0.15,
        transparent: true,
        opacity: 0.28,
        depthWrite: false
      });
      var glassMesh = new THREE.Mesh(glassGeo, glassMat);
      glassMesh.userData = { slotIndex: i };
      group.add(glassMesh);

      var rimMat = new THREE.LineBasicMaterial({
        color: SIDE_COLORS.scene,
        transparent: true,
        opacity: 0.82
      });
      var rimLines = new THREE.LineSegments(edgeGeo, rimMat);
      group.add(rimLines);

      var coreMat = new THREE.MeshStandardMaterial({
        color: 0x4cc2ff,
        emissive: 0x4cc2ff,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.1
      });
      var coreMesh = new THREE.Mesh(coreGeo, coreMat);
      coreMesh.position.y = -0.05;
      coreMesh.userData = { slotIndex: i };
      group.add(coreMesh);

      var ringMat = new THREE.MeshBasicMaterial({
        color: SIDE_COLORS.select,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      var ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.y = -0.62;
      group.add(ringMesh);

      // Subtle architectural detail for ACEScg (gamut halo) and Grade (ACEScct loop)
      var extraRing = new THREE.Mesh(
        gamutRingGeo,
        new THREE.MeshBasicMaterial({ color: 0x57d9a3, transparent: true, opacity: 0.35 })
      );
      extraRing.rotation.x = Math.PI * 0.35;
      extraRing.rotation.y = 0.4;
      extraRing.visible = false;
      group.add(extraRing);

      var extraArc = new THREE.Mesh(
        cctArcGeo,
        new THREE.MeshBasicMaterial({ color: 0xc792ea, transparent: true, opacity: 0.55 })
      );
      extraArc.position.y = 0.62;
      extraArc.rotation.z = -Math.PI * 0.22;
      extraArc.visible = false;
      group.add(extraArc);

      self.scene.add(group);
      self._stationNodes.push({
        slotIndex: i,
        group: group,
        baseMesh: baseMesh,
        glassMesh: glassMesh,
        glassMat: glassMat,
        rimMat: rimMat,
        coreMesh: coreMesh,
        coreMat: coreMat,
        ringMesh: ringMesh,
        ringMat: ringMat,
        extraRing: extraRing,
        extraArc: extraArc,
        basePos: new THREE.Vector3(pos[0], pos[1], pos[2])
      });

      // Projected HTML label
      var lbl = document.createElement('button');
      lbl.type = 'button';
      lbl.className = 'p3d-label';
      lbl.setAttribute('data-slot', String(i));
      lbl.innerHTML = '<span class="p3d-num">' + String(i + 1).padStart(2, '0') + '</span><span class="p3d-name"></span>';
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
    var odtPos = new THREE.Vector3(SLOT_POSITIONS[8][0], SLOT_POSITIONS[8][1], SLOT_POSITIONS[8][2]);
    this._branchAnchors = [];

    var targets = [
      { pos: new THREE.Vector3(10.8, -0.25, -2.35), color: 0xc792ea, label: 'DCI-P3' },
      { pos: new THREE.Vector3(10.8, -1.75,  0.35), color: 0x9ad0ff, label: 'Rec.2020 PQ' }
    ];

    var self = this;
    targets.forEach(function (t) {
      var mid = odtPos.clone().lerp(t.pos, 0.5);
      mid.y += 0.18;
      var curve = new THREE.CatmullRomCurve3([odtPos, mid, t.pos]);
      var pts = curve.getPoints(18);
      var geo = new THREE.BufferGeometry().setFromPoints(pts);
      var mat = new THREE.LineDashedMaterial({
        color: t.color,
        dashSize: 0.22,
        gapSize: 0.14,
        transparent: true,
        opacity: 0.42
      });
      var line = new THREE.Line(geo, mat);
      line.computeLineDistances();
      split.add(line);

      var tip = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.32, 0.32),
        new THREE.MeshBasicMaterial({ color: t.color, wireframe: true, transparent: true, opacity: 0.5 })
      );
      tip.position.copy(t.pos);
      split.add(tip);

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
    var sphereGeo = new THREE.SphereGeometry(0.085, 14, 14);
    var heroGeo = new THREE.SphereGeometry(0.135, 16, 16);

    for (var i = 0; i < 4; i++) {
      var mat = new THREE.MeshBasicMaterial({ color: 0x7ed8ff });
      var mesh = new THREE.Mesh(sphereGeo, mat);
      var spriteMat = new THREE.SpriteMaterial({
        map: this._glowTex,
        color: 0x4cc2ff,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      var sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(0.65, 0.65, 1);
      mesh.add(sprite);
      mesh.visible = false;
      this.scene.add(mesh);
      this._streamPackets.push({ mesh: mesh, mat: mat, spriteMat: spriteMat, offset: i * 0.25 });
    }

    var heroMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    var hero = new THREE.Mesh(heroGeo, heroMat);
    var heroSpriteMat = new THREE.SpriteMaterial({
      map: this._glowTex,
      color: 0xffd27a,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var heroSprite = new THREE.Sprite(heroSpriteMat);
    heroSprite.scale.set(1.15, 1.15, 1);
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

    function pointerNdc(e) {
      var rect = dom.getBoundingClientRect();
      return {
        x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
        y: -((e.clientY - rect.top) / rect.height) * 2 + 1
      };
    }

    function pickSlot(e) {
      var ndc = pointerNdc(e);
      raycaster.setFromCamera(ndc, self.camera);
      var targets = [];
      self._stationNodes.forEach(function (n) {
        targets.push(n.glassMesh, n.baseMesh, n.coreMesh);
      });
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
      if (dx * dx + dy * dy > 25) return; // dragged to orbit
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

  Pipeline3D.prototype.setCameraPreset = function (presetKey, immediate) {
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
      var neededDist = (aspect < 1.5 ? 13.4 : 11.8) / hTan;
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
      dur: 0.48
    };
  };

  Pipeline3D.prototype.focusSlot = function (slotIndex, immediate) {
    if (!this.webglReady || slotIndex < 0 || slotIndex >= this._stationNodes.length) return;
    var p = this._stationNodes[slotIndex].basePos;
    var endTarget = p.clone();
    var endPos = new this.THREE.Vector3(p.x + 0.6, p.y + 2.55, p.z + 6.4);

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
      dur: 0.45
    };
  };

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

    var THREE = this.THREE;
    var activePoints = [];
    var activeSegments = [];
    var prevActiveIdx = -1;

    for (var i = 0; i < this._stationNodes.length; i++) {
      var node = this._stationNodes[i];
      var stageId = this.slots[i] || null;
      var stageMeta = stageId ? this.stagesById[stageId] : null;
      var res = evalResult && evalResult.slots ? evalResult.slots[i] : null;
      var lbl = this._labelEls[i];

      if (!stageMeta) {
        node.glassMat.color.setHex(0x16222c);
        node.glassMat.emissive.setHex(0x05090d);
        node.glassMat.opacity = 0.11;
        node.rimMat.color.setHex(SIDE_COLORS.empty);
        node.rimMat.opacity = 0.5;
        node.coreMesh.visible = false;
        node.extraRing.visible = false;
        node.extraArc.visible = false;

        lbl.className = 'p3d-label is-empty' +
          (i === this.selectedSlot ? ' is-selected' : '') +
          (i === this.targetSlot ? ' is-target' : '') +
          (i === this.hintSlot ? ' is-hint' : '');
        lbl.querySelector('.p3d-name').textContent = 'Empty slot';
      } else {
        var sideHex = SIDE_COLORS[stageMeta.side] || SIDE_COLORS.scene;
        var hasWarn = res && !res.ok;
        node.glassMat.color.setHex(hasWarn ? 0x2b161b : 0x152532);
        node.glassMat.emissive.setHex(hasWarn ? 0x3b1216 : sideHex);
        node.glassMat.emissiveIntensity = hasWarn ? 0.35 : 0.18;
        node.glassMat.opacity = 0.28;
        node.rimMat.color.setHex(hasWarn ? SIDE_COLORS.warn : sideHex);
        node.rimMat.opacity = 0.92;

        node.coreMesh.visible = true;
        if (res && res.outState) {
          var cCol = rgbToPreviewColor(THREE, res.outState.rgb, res.outState.domain, res.outState.tf);
          node.coreMat.color.copy(cCol);
          node.coreMat.emissive.copy(cCol);
          var peak = Math.max(res.outState.rgb[0], res.outState.rgb[1], res.outState.rgb[2], 0.04);
          var hScale = res.outState.tf === 'linear'
            ? CL.color.clamp(0.32 + Math.log1p(peak) * 0.36, 0.25, 1.38)
            : CL.color.clamp(0.28 + peak * 0.72, 0.25, 1.05);
          node.coreMesh.scale.set(1, hScale, 1);
          node.coreMesh.position.y = -0.38 + hScale * 0.33;
        }

        node.extraRing.visible = stageId === 'working';
        node.extraArc.visible = stageId === 'grade';

        lbl.className = 'p3d-label side-' + stageMeta.side +
          (hasWarn ? ' has-warn' : '') +
          (i === this.selectedSlot ? ' is-selected' : '') +
          (i === this.targetSlot ? ' is-target' : '') +
          (i === this.hintSlot ? ' is-hint' : '');
        lbl.querySelector('.p3d-name').textContent = stageMeta.name;

        var wp = node.basePos.clone();
        activePoints.push({ slotIndex: i, pos: wp, ok: !hasWarn, sideHex: sideHex });
        if (prevActiveIdx >= 0) {
          activeSegments.push({
            fromIdx: prevActiveIdx,
            toIdx: i,
            fromPos: this._stationNodes[prevActiveIdx].basePos,
            toPos: wp,
            skippedGap: (i - prevActiveIdx) > 1,
            ok: !hasWarn && !(evalResult && evalResult.slots[prevActiveIdx] && !evalResult.slots[prevActiveIdx].ok),
            colorHex: sideHex
          });
        }
        prevActiveIdx = i;
      }
    }

    if (this._splitGroup) {
      this._splitGroup.visible = this.showDisplaySplits && this.slots[8] === 'odt';
    }

    this._rebuildTubes(activePoints, activeSegments);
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

    activeSegments.forEach(function (seg) {
      var mid = seg.fromPos.clone().lerp(seg.toPos, 0.5);
      if (seg.skippedGap) mid.y += 0.65;
      else mid.y += 0.14;
      var curve = new THREE.CatmullRomCurve3([seg.fromPos, mid, seg.toPos]);
      var col = (seg.skippedGap || !seg.ok) ? SIDE_COLORS.warn : seg.colorHex;
      var tubeGeo = new THREE.TubeGeometry(curve, 22, seg.skippedGap ? 0.036 : 0.052, 8, false);
      var tubeMat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: seg.skippedGap ? 0.65 : 0.5,
        roughness: 0.3,
        metalness: 0.2,
        transparent: true,
        opacity: seg.skippedGap ? 0.6 : 0.88
      });
      var mesh = new THREE.Mesh(tubeGeo, tubeMat);
      self.scene.add(mesh);
      self._tubeMeshes.push(mesh);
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
      this._labelEls[i].classList.toggle('is-selected', i === slotIndex);
    }
  };

  Pipeline3D.prototype._resize = function () {
    if (!this.webglReady || this.disposed) return;
    var w = Math.max(this.container.clientWidth || 720, 260);
    var h = Math.max(this.container.clientHeight || 420, 280);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  Pipeline3D.prototype._projectLabels = function () {
    var w = this.container.clientWidth || 720;
    var h = this.container.clientHeight || 420;
    var tmp = new this.THREE.Vector3();

    for (var i = 0; i < this._stationNodes.length; i++) {
      var node = this._stationNodes[i];
      var lbl = this._labelEls[i];
      tmp.copy(node.group.position);
      tmp.y += 0.92;
      tmp.project(this.camera);

      var sx = (tmp.x * 0.5 + 0.5) * w;
      var sy = (-tmp.y * 0.5 + 0.5) * h;

      if (tmp.z > 1 || tmp.z < -1 || sx < 44 || sx > w - 44 || sy < 26 || sy > h - 10) {
        lbl.hidden = true;
      } else {
        lbl.hidden = false;
        lbl.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0) translate(-50%,-100%)';
      }
    }

    if (this._branchAnchors && this._splitGroup) {
      var showBranches = this._splitGroup.visible;
      for (var j = 0; j < this._branchAnchors.length; j++) {
        var ba = this._branchAnchors[j];
        if (!showBranches) {
          ba.el.hidden = true;
          continue;
        }
        tmp.copy(ba.pos);
        tmp.y += 0.34;
        tmp.project(this.camera);
        var bx = (tmp.x * 0.5 + 0.5) * w;
        var by = (-tmp.y * 0.5 + 0.5) * h;
        if (tmp.z > 1 || tmp.z < -1 || bx < 36 || bx > w - 36 || by < 20 || by > h - 12) {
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

    // Camera fly-to
    if (this._fly) {
      this._fly.t = Math.min(1, this._fly.t + dt / this._fly.dur);
      var k = 1 - Math.pow(1 - this._fly.t, 3);
      this.camera.position.lerpVectors(this._fly.startPos, this._fly.endPos, k);
      this.controls.target.lerpVectors(this._fly.startTarget, this._fly.endTarget, k);
      if (this._fly.t >= 1) this._fly = null;
    }

    this.controls.update();

    // Node subtle hover/select/hint rings & idle motion
    for (var i = 0; i < this._stationNodes.length; i++) {
      var n = this._stationNodes[i];
      var isSel = i === this.selectedSlot;
      var isHov = i === this.hoveredSlot;
      var isHint = i === this.hintSlot;
      var isTarget = i === this.targetSlot;

      if (!this.reducedMotion) {
        n.group.position.y = n.basePos.y + Math.sin(tSec * 1.4 + i * 0.65) * (isSel ? 0.06 : 0.025);
        if (n.extraRing.visible) n.extraRing.rotation.z = tSec * 0.45;
      } else {
        n.group.position.y = n.basePos.y;
      }

      if (isHint) {
        n.ringMat.color.setHex(SIDE_COLORS.storage);
        n.ringMat.opacity = this.reducedMotion ? 0.8 : (0.55 + 0.35 * Math.sin(tSec * 5));
      } else if (isSel || isTarget) {
        n.ringMat.color.setHex(isTarget ? SIDE_COLORS.display : SIDE_COLORS.select);
        n.ringMat.opacity = 0.85;
      } else if (isHov) {
        n.ringMat.color.setHex(SIDE_COLORS.display);
        n.ringMat.opacity = 0.45;
      } else {
        n.ringMat.opacity = 0;
      }
    }

    // Photon packet animation
    if (this._masterCurve && this._activePoints && this._activePoints.length >= 2) {
      if (!this.reducedMotion) {
        for (var s = 0; s < this._streamPackets.length; s++) {
          var pk = this._streamPackets[s];
          var u = (tSec * 0.14 + pk.offset) % 1;
          this._masterCurve.getPointAt(u, pk.mesh.position);
        }
      }

      // Hero photon packet snaps/glides to inspected slot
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
        var pulse = 1.05 + 0.22 * Math.sin(tSec * 4.2);
        this._heroPacket.sprite.scale.set(pulse, pulse, 1);
      }
      if (this.evalResult && this.evalResult.slots[this.selectedSlot]) {
        var sr = this.evalResult.slots[this.selectedSlot];
        var hCol = rgbToPreviewColor(this.THREE, sr.outState.rgb, sr.outState.domain, sr.outState.tf);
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
    if (this._glowTex) this._glowTex.dispose();
    if (this.renderer) this.renderer.dispose();
    this.container.innerHTML = '';
  };

  CL.Pipeline3D = Pipeline3D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
