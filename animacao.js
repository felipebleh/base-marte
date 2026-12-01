(function (global) {
  'use strict';

  const LOGICAL_W = 960;
  const LOGICAL_H = 540;
  const SURFACE_Y = 300;
  const BEDROCK_Y = 355;

  // Deterministic PRNG (Mulberry32) so terrain, stars, and architecture never flicker
  function createRng(seed) {
    let s = seed >>> 0;
    return function () {
      s += 0x6d2b79f5;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    const u = 1 - clamp(t, 0, 1);
    return 1 - u * u * u;
  }

  function easeInOutCubic(t) {
    const x = clamp(t, 0, 1);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  function lerpRGB(c1, c2, t) {
    const k = clamp(t, 0, 1);
    return [
      Math.round(lerp(c1[0], c2[0], k)),
      Math.round(lerp(c1[1], c2[1], k)),
      Math.round(lerp(c1[2], c2[2], k))
    ];
  }

  function rgbStr(rgb, a) {
    if (a === undefined || a >= 1) {
      return 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
    }
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + clamp(a, 0, 1).toFixed(3) + ')';
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  // Color palettes for smooth Day / Sunset / Night transitions
  const TIME_PALETTES = {
    day: {
      skyTop: [54, 24, 18],
      skyMid: [158, 76, 46],
      skyLow: [228, 138, 86],
      sunX: 740,
      sunY: 72,
      sunAlpha: 1,
      blueHalo: 0.0,
      starAlpha: 0.0,
      mtnFar: [122, 54, 34],
      mtnNear: [148, 65, 39],
      surfaceLight: [198, 92, 52],
      surfaceDark: [128, 50, 26],
      ambientDark: 0.0,
      lightsOn: 0.08
    },
    sunset: {
      skyTop: [18, 22, 46],
      skyMid: [104, 48, 44],
      skyLow: [178, 94, 62],
      sunX: 165,
      sunY: 248,
      sunAlpha: 0.95,
      blueHalo: 1.0, // Real Martian Mie-scattering blue sunset!
      starAlpha: 0.42,
      mtnFar: [58, 32, 40],
      mtnNear: [82, 38, 34],
      surfaceLight: [148, 68, 44],
      surfaceDark: [84, 34, 22],
      ambientDark: 0.28,
      lightsOn: 0.72
    },
    night: {
      skyTop: [4, 7, 18],
      skyMid: [11, 18, 38],
      skyLow: [28, 22, 36],
      sunX: 120,
      sunY: 360,
      sunAlpha: 0.0,
      blueHalo: 0.08,
      starAlpha: 1.0,
      mtnFar: [22, 18, 30],
      mtnNear: [34, 20, 26],
      surfaceLight: [64, 32, 26],
      surfaceDark: [34, 16, 14],
      ambientDark: 0.62,
      lightsOn: 1.0
    }
  };

  class MarsAnimator {
    constructor(canvas, callbacks) {
      this.canvas = canvas || null;
      this.ctx = this.canvas && typeof this.canvas.getContext === 'function'
        ? this.canvas.getContext('2d')
        : null;
      this.callbacks = callbacks || {};

      // Viewport transform (HiDPI logical 960x540 mapping)
      this.dpr = 1;
      this.cssWidth = LOGICAL_W;
      this.cssHeight = LOGICAL_H;
      this.viewScale = 1;
      this.viewOffsetX = 0;
      this.viewOffsetY = 0;

      // Simulation state
      this.running = false;
      this.rafId = null;
      this.lastFrameTime = 0;
      this.time = 0;

      this.period = 1;
      // Construction progress per period (index 1..6)
      this.stageProgress = [1, 1, 0, 0, 0, 0, 0];
      // Landing trigger clock for Starship dramatic descent
      this.starshipLandingT = 1;
      this.starshipDustBurst = 0;

      // Time of day smooth interpolation
      this.timeMode = 'day';
      this.timeState = this._clonePalette(TIME_PALETTES.day);

      // Environmental & visual modes
      this.dustStormEnabled = false;
      this.dustIntensity = 0;
      this.xrayEnabled = false;
      this.xrayIntensity = 0;

      // Hotspots
      this.hotspots = [];
      this.hoveredHotspotId = null;
      this.selectedHotspotId = null;

      // Pre-generated procedural world data & particle pools
      this._initWorldData();

      // Bindings
      this._onFrame = this._onFrame.bind(this);
      this._onPointerMove = this._onPointerMove.bind(this);
      this._onPointerLeave = this._onPointerLeave.bind(this);
      this._onClick = this._onClick.bind(this);
      this._onTouchEnd = this._onTouchEnd.bind(this);
      this._lastTouchTime = 0;

      if (this.canvas && typeof this.canvas.addEventListener === 'function') {
        this.canvas.addEventListener('mousemove', this._onPointerMove);
        this.canvas.addEventListener('mouseleave', this._onPointerLeave);
        this.canvas.addEventListener('click', this._onClick);
        this.canvas.addEventListener('touchend', this._onTouchEnd, { passive: true });
      }

      this.resize();
    }

    _clonePalette(p) {
      return {
        skyTop: p.skyTop.slice(),
        skyMid: p.skyMid.slice(),
        skyLow: p.skyLow.slice(),
        sunX: p.sunX,
        sunY: p.sunY,
        sunAlpha: p.sunAlpha,
        blueHalo: p.blueHalo,
        starAlpha: p.starAlpha,
        mtnFar: p.mtnFar.slice(),
        mtnNear: p.mtnNear.slice(),
        surfaceLight: p.surfaceLight.slice(),
        surfaceDark: p.surfaceDark.slice(),
        ambientDark: p.ambientDark,
        lightsOn: p.lightsOn
      };
    }

    _initWorldData() {
      const rng = createRng(20840519);

      // Stars
      this.stars = [];
      for (let i = 0; i < 150; i++) {
        this.stars.push({
          x: rng() * LOGICAL_W,
          y: rng() * 255,
          r: 0.5 + rng() * 1.4,
          phase: rng() * Math.PI * 2,
          speed: 1.2 + rng() * 2.5,
          tint: rng() > 0.8 ? '#cfe8ff' : rng() > 0.6 ? '#ffe6c7' : '#ffffff'
        });
      }

      // Shooting star state
      this.shootingStar = { active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, cooldown: 4 };

      // Far mountain ridge & crater rim profiles (framing x=260 and x=820 naturally)
      this.farRidge = [];
      this.nearRidge = [];
      for (let x = -80; x <= LOGICAL_W + 80; x += 24) {
        const craterDip = Math.exp(-Math.pow((x - 540) / 260, 2)) * 28;
        const rimBoost =
          Math.exp(-Math.pow((x - 210) / 90, 2)) * 42 +
          Math.exp(-Math.pow((x - 865) / 110, 2)) * 38;
        const olympus = Math.exp(-Math.pow((x - 360) / 130, 2)) * 32;
        const farY = 248 - rimBoost * 0.7 - olympus + craterDip * 0.5 + (rng() - 0.5) * 14;
        const nearY = 272 - rimBoost * 0.55 + craterDip * 0.35 + (rng() - 0.5) * 10;
        this.farRidge.push({ x, y: clamp(farY, 175, 286) });
        this.nearRidge.push({ x, y: clamp(nearY, 210, 294) });
      }

      // Surface boulders & pebbles
      this.surfaceRocks = [];
      for (let i = 0; i < 42; i++) {
        const x = 15 + rng() * (LOGICAL_W - 30);
        this.surfaceRocks.push({
          x,
          y: SURFACE_Y + 3 + rng() * 28,
          rx: 2 + rng() * 6.5,
          ry: 1.2 + rng() * 3.2,
          shade: rng()
        });
      }

      // Subsurface geological strata veins & embedded stones
      this.strataStones = [];
      for (let i = 0; i < 55; i++) {
        this.strataStones.push({
          x: rng() * LOGICAL_W,
          y: BEDROCK_Y + 10 + rng() * (LOGICAL_H - BEDROCK_Y - 18),
          rx: 3 + rng() * 10,
          ry: 1.5 + rng() * 4,
          rot: (rng() - 0.5) * 0.5,
          alpha: 0.14 + rng() * 0.18
        });
      }

      // Ice glacier crystalline facets around (150, 425)
      this.glacierFacets = [
        { pts: [[68, 412], [116, 384], [156, 405], [112, 434]], color: '#9ee8ff' },
        { pts: [[116, 384], [186, 380], [214, 404], [156, 405]], color: '#c8f5ff' },
        { pts: [[186, 380], [248, 402], [254, 438], [214, 404]], color: '#7dd3fc' },
        { pts: [[68, 412], [112, 434], [94, 466], [56, 444]], color: '#5bbbe8' },
        { pts: [[112, 434], [156, 405], [206, 438], [152, 474]], color: '#a5ecff' },
        { pts: [[156, 405], [214, 404], [254, 438], [206, 438]], color: '#67c8f5' },
        { pts: [[94, 466], [112, 434], [152, 474], [128, 484]], color: '#3898cf' },
        { pts: [[152, 474], [206, 438], [244, 468], [192, 486]], color: '#45a7dc' },
        { pts: [[206, 438], [254, 438], [244, 468]], color: '#2b7cb3' }
      ];

      // Lava tube stalactite crags along vaulted ceiling (x: 340..920)
      this.lavaTubeCrags = [];
      for (let i = 0; i < 24; i++) {
        const u = i / 23;
        const x = 352 + u * 552;
        const archY = this._lavaTubeCeilingY(x);
        this.lavaTubeCrags.push({
          x,
          y: archY,
          w: 6 + rng() * 11,
          h: 6 + rng() * 14
        });
      }

      // Cosmic rays pool
      this.cosmicRays = [];
      for (let i = 0; i < 14; i++) {
        this.cosmicRays.push(this._makeCosmicRay(rng, true));
      }
      this.shieldRipples = [];

      // 3D printing sparks pool
      this.printSparks = [];

      // Starship landing exhaust & dust shockwave particles
      this.landingDust = [];

      // RodWell melted glacier water bubbles
      this.waterBubbles = [];
      for (let i = 0; i < 22; i++) {
        this.waterBubbles.push({
          x: 195 + (rng() - 0.5) * 32,
          y: 418 + rng() * 34,
          r: 1.2 + rng() * 2.4,
          vy: 14 + rng() * 22,
          phase: rng() * Math.PI * 2
        });
      }

      // Biodome O2 bubbles
      this.o2Bubbles = [];
      for (let i = 0; i < 24; i++) {
        this.o2Bubbles.push({
          x: 635 + (rng() - 0.5) * 95,
          y: 262 + rng() * 34,
          r: 1.3 + rng() * 2.2,
          vy: 10 + rng() * 16,
          phase: rng() * Math.PI * 2
        });
      }

      // Dust storm particles & streaks
      this.dustParticles = [];
      for (let i = 0; i < 110; i++) {
        this.dustParticles.push({
          x: rng() * (LOGICAL_W + 120) - 60,
          y: rng() * (SURFACE_Y + 45),
          len: 14 + rng() * 55,
          r: 1 + rng() * 2.8,
          speed: 180 + rng() * 310,
          yDrift: (rng() - 0.42) * 36,
          alpha: 0.16 + rng() * 0.42,
          layer: rng() > 0.45 ? 1 : 0
        });
      }

      // Dust cloud puffs
      this.dustClouds = [];
      for (let i = 0; i < 16; i++) {
        this.dustClouds.push({
          x: rng() * (LOGICAL_W + 300) - 150,
          y: 45 + rng() * 245,
          rx: 80 + rng() * 130,
          ry: 24 + rng() * 44,
          speed: 45 + rng() * 85,
          alpha: 0.1 + rng() * 0.16
        });
      }

      // Surface rover state (Period 2+)
      this.rover = { x: 300, dir: 1, wheelAngle: 0, scanPhase: 0 };

      // Surface astronauts (Period 4+)
      this.astronauts = [
        { x: 525, minX: 492, maxX: 568, speed: 12, dir: 1, phase: 0.2 },
        { x: 735, minX: 706, maxX: 792, speed: 10, dir: -1, phase: 2.1 }
      ];

      // Lava tube subterranean buildings (Period 5+)
      this.subBuildings = [
        { x: 462, w: 34, h: 66, type: 'tower', cols: 3, rows: 6 },
        { x: 502, w: 42, h: 52, type: 'farm', cols: 2, rows: 4 },
        { x: 552, w: 38, h: 74, type: 'tower', cols: 3, rows: 7 },
        { x: 598, w: 48, h: 58, type: 'farm', cols: 3, rows: 4 },
        { x: 654, w: 36, h: 78, type: 'tower', cols: 3, rows: 7 },
        { x: 698, w: 44, h: 62, type: 'tower', cols: 4, rows: 5 },
        { x: 750, w: 46, h: 54, type: 'farm', cols: 3, rows: 4 },
        { x: 804, w: 34, h: 64, type: 'tower', cols: 3, rows: 6 },
        { x: 844, w: 28, h: 46, type: 'tower', cols: 2, rows: 4 }
      ];
      // Window states for subterranean buildings
      this.subBuildings.forEach(function (b) {
        b.winSeed = [];
        for (let i = 0; i < b.cols * b.rows; i++) {
          b.winSeed.push(rng());
        }
      });

      // Underground citizens (Period 5+)
      this.subCitizens = [];
      for (let i = 0; i < 12; i++) {
        this.subCitizens.push({
          x: 455 + rng() * 410,
          speed: 8 + rng() * 10,
          dir: rng() > 0.5 ? 1 : -1,
          phase: rng() * Math.PI * 2
        });
      }

      // Maglev train state (Period 5+)
      this.maglev = { x: 430, dir: 1, speed: 155, pause: 0 };

      // Period 6 Crater Dome arcology towers
      this.craterTowers = [
        { x: 312, w: 24, h: 62, spire: 14, curved: true },
        { x: 346, w: 30, h: 92, spire: 20, curved: true },
        { x: 492, w: 28, h: 108, spire: 24, curved: true },
        { x: 530, w: 34, h: 126, spire: 28, curved: true },
        { x: 572, w: 24, h: 86, spire: 16, curved: false },
        { x: 706, w: 30, h: 98, spire: 22, curved: true },
        { x: 744, w: 24, h: 66, spire: 14, curved: false }
      ];

      // Period 6 trees inside crater dome
      this.craterTrees = [
        { x: 294, s: 0.85 }, { x: 334, s: 1.0 }, { x: 382, s: 0.9 },
        { x: 486, s: 0.88 }, { x: 594, s: 0.95 }, { x: 698, s: 0.92 },
        { x: 734, s: 1.05 }, { x: 774, s: 0.86 }, { x: 792, s: 0.75 }
      ];

      // Period 6 strolling citizens inside crater dome
      this.domeCitizens = [];
      for (let i = 0; i < 14; i++) {
        this.domeCitizens.push({
          x: 295 + rng() * 485,
          speed: 7 + rng() * 9,
          dir: rng() > 0.5 ? 1 : -1,
          phase: rng() * Math.PI * 2,
          color: ['#f8fafc', '#fde68a', '#bae6fd', '#fbcfe8', '#bbf7d0'][i % 5]
        });
      }

      // Period 6 clouds & birds inside Crater Dome
      this.domeClouds = [
        { x: 420, y: 150, s: 1.0, speed: 6 },
        { x: 560, y: 132, s: 1.15, speed: 4.5 },
        { x: 670, y: 164, s: 0.85, speed: 5.5 }
      ];
      this.domeBirds = [];
      for (let i = 0; i < 6; i++) {
        this.domeBirds.push({
          x: 380 + rng() * 320,
          y: 138 + rng() * 58,
          speed: 18 + rng() * 14,
          phase: rng() * Math.PI * 2,
          dir: rng() > 0.5 ? 1 : -1
        });
      }
      this.domeMotes = [];
      for (let i = 0; i < 32; i++) {
        this.domeMotes.push({
          x: 290 + rng() * 500,
          y: 120 + rng() * 170,
          r: 1 + rng() * 1.8,
          speed: 6 + rng() * 10,
          phase: rng() * Math.PI * 2
        });
      }
    }

    _makeCosmicRay(rng, randomY) {
      const x = 60 + rng() * (LOGICAL_W - 100);
      return {
        x,
        y: randomY ? rng() * 280 : -20 - rng() * 140,
        vx: -28 - rng() * 32,
        vy: 145 + rng() * 115,
        len: 16 + rng() * 20,
        deflected: false,
        life: 1
      };
    }

    _lavaTubeCeilingY(x) {
      // Smooth arch spanning x: 340..920, top around y=378, sides curving down to y=506
      const cx = 630;
      const rx = 290;
      const u = clamp((x - cx) / rx, -1, 1);
      const arch = Math.sqrt(Math.max(0, 1 - u * u));
      return 488 - arch * 110;
    }

    // ==================== PUBLIC API ====================

    start() {
      if (this.running) return;
      this.running = true;
      this.lastFrameTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (typeof requestAnimationFrame === 'function') {
        this.rafId = requestAnimationFrame(this._onFrame);
      }
    }

    stop() {
      this.running = false;
      if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    }

    resize() {
      if (!this.canvas) return;
      let rectW = LOGICAL_W;
      let rectH = LOGICAL_H;
      if (typeof this.canvas.getBoundingClientRect === 'function') {
        const rect = this.canvas.getBoundingClientRect();
        if (rect && rect.width > 10 && rect.height > 10) {
          rectW = rect.width;
          rectH = rect.height;
        } else if (this.canvas.parentElement) {
          rectW = this.canvas.parentElement.clientWidth || LOGICAL_W;
          rectH = this.canvas.parentElement.clientHeight || LOGICAL_H;
        }
      }
      const rawDpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;
      this.dpr = clamp(rawDpr, 1, 2.5);
      this.cssWidth = rectW;
      this.cssHeight = rectH;

      const targetW = Math.max(1, Math.round(rectW * this.dpr));
      const targetH = Math.max(1, Math.round(rectH * this.dpr));
      if (this.canvas.width !== targetW) this.canvas.width = targetW;
      if (this.canvas.height !== targetH) this.canvas.height = targetH;

      this.viewScale = Math.min(rectW / LOGICAL_W, rectH / LOGICAL_H);
      this.viewOffsetX = (rectW - LOGICAL_W * this.viewScale) * 0.5;
      this.viewOffsetY = (rectH - LOGICAL_H * this.viewScale) * 0.5;

      if (!this.running && this.ctx) {
        this._render();
      }
    }

    setPeriod(periodId) {
      const next = clamp(parseInt(periodId, 10) || 1, 1, 6);
      const prev = this.period;
      this.period = next;

      // Trigger fresh build animation for the newly entered period when advancing
      if (next > prev) {
        for (let p = prev + 1; p <= next; p++) {
          this.stageProgress[p] = p === next ? 0 : 1;
        }
        if (next === 2) {
          this._triggerStarshipLanding();
        }
      } else if (next === prev && next >= 2) {
        // Keep current state
      }
      // Clear selection if selected hotspot is no longer active
      if (this.selectedHotspotId) {
        const active = this._getActiveHotspots().some((h) => h.id === this.selectedHotspotId);
        if (!active) {
          this.selectedHotspotId = null;
        }
      }
    }

    replayBuild() {
      const p = this.period;
      if (p === 1) {
        // Refresh cosmic rays & shimmer wave on Period 1
        this.shieldRipples.push({ x: 480, y: 300, r: 10, maxR: 220, alpha: 0.65, color: '#ff8a4c' });
        return;
      }
      this.stageProgress[p] = 0;
      if (p === 2) {
        this._triggerStarshipLanding();
      }
      if (p === 3) {
        this.printSparks.length = 0;
      }
    }

    _triggerStarshipLanding() {
      this.starshipLandingT = 0;
      this.starshipDustBurst = 0;
      this.landingDust.length = 0;
    }

    setTimeOfDay(mode) {
      if (mode === 'day' || mode === 'sunset' || mode === 'night') {
        this.timeMode = mode;
      }
    }

    setDustStorm(enabled) {
      this.dustStormEnabled = Boolean(enabled);
    }

    setXray(enabled) {
      this.xrayEnabled = Boolean(enabled);
    }

    setHotspots(hotspotsArray) {
      this.hotspots = Array.isArray(hotspotsArray) ? hotspotsArray.slice() : [];
    }

    setSelectedHotspot(id) {
      this.selectedHotspotId = id || null;
    }

    // ==================== INPUT / HIT TESTING ====================

    _clientToLogical(clientX, clientY) {
      if (!this.canvas || typeof this.canvas.getBoundingClientRect !== 'function') {
        return { x: -999, y: -999 };
      }
      const rect = this.canvas.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) {
        return { x: -999, y: -999 };
      }
      // Keep transform synced if CSS box changed without explicit resize()
      if (Math.abs(rect.width - this.cssWidth) > 2 || Math.abs(rect.height - this.cssHeight) > 2) {
        this.resize();
      }
      const cssX = clientX - rect.left;
      const cssY = clientY - rect.top;
      return {
        x: (cssX - this.viewOffsetX) / this.viewScale,
        y: (cssY - this.viewOffsetY) / this.viewScale
      };
    }

    _getActiveHotspots() {
      const p = this.period;
      return this.hotspots.filter(function (h) {
        if (!h) return false;
        const minP = h.minPeriod !== undefined ? h.minPeriod : 1;
        const maxP = h.maxPeriod !== undefined ? h.maxPeriod : 6;
        return p >= minP && p <= maxP;
      });
    }

    _hitTestHotspot(lx, ly) {
      const active = this._getActiveHotspots();
      let best = null;
      let bestDist = Infinity;
      for (let i = 0; i < active.length; i++) {
        const h = active[i];
        const dx = lx - h.x;
        const dy = ly - h.y;
        const dist = Math.hypot(dx, dy);
        const hitR = Math.max(h.r || 36, 28);
        if (dist <= hitR && dist < bestDist) {
          best = h;
          bestDist = dist;
        }
      }
      return best;
    }

    _onPointerMove(e) {
      const pt = this._clientToLogical(e.clientX, e.clientY);
      const hit = this._hitTestHotspot(pt.x, pt.y);
      const nextId = hit ? hit.id : null;
      if (this.canvas) {
        this.canvas.style.cursor = hit ? 'pointer' : 'crosshair';
      }
      if (nextId !== this.hoveredHotspotId) {
        this.hoveredHotspotId = nextId;
        if (typeof this.callbacks.onHoverHotspot === 'function') {
          this.callbacks.onHoverHotspot(hit || null);
        }
      }
    }

    _onPointerLeave() {
      if (this.hoveredHotspotId !== null) {
        this.hoveredHotspotId = null;
        if (typeof this.callbacks.onHoverHotspot === 'function') {
          this.callbacks.onHoverHotspot(null);
        }
      }
    }

    _onClick(e) {
      if (Date.now() - this._lastTouchTime < 400) return;
      const pt = this._clientToLogical(e.clientX, e.clientY);
      const hit = this._hitTestHotspot(pt.x, pt.y);
      this.selectedHotspotId = hit ? hit.id : null;
      if (typeof this.callbacks.onSelectHotspot === 'function') {
        this.callbacks.onSelectHotspot(hit || null);
      }
    }

    _onTouchEnd(e) {
      if (!e.changedTouches || !e.changedTouches.length) return;
      this._lastTouchTime = Date.now();
      const touch = e.changedTouches[0];
      const pt = this._clientToLogical(touch.clientX, touch.clientY);
      const hit = this._hitTestHotspot(pt.x, pt.y);
      this.selectedHotspotId = hit ? hit.id : null;
      if (typeof this.callbacks.onSelectHotspot === 'function') {
        this.callbacks.onSelectHotspot(hit || null);
      }
    }

    // ==================== MAIN LOOP & UPDATE ====================

    _onFrame(now) {
      if (!this.running) return;
      const dt = clamp((now - this.lastFrameTime) / 1000, 0.001, 0.05);
      this.lastFrameTime = now;

      this._update(dt);
      this._render();

      if (typeof requestAnimationFrame === 'function') {
        this.rafId = requestAnimationFrame(this._onFrame);
      }
    }

    _update(dt) {
      this.time += dt;

      // 1. Smooth time-of-day interpolation
      const targetPal = TIME_PALETTES[this.timeMode] || TIME_PALETTES.day;
      const palRate = clamp(dt * 3.0, 0, 1);
      const ts = this.timeState;
      ts.skyTop = lerpRGB(ts.skyTop, targetPal.skyTop, palRate);
      ts.skyMid = lerpRGB(ts.skyMid, targetPal.skyMid, palRate);
      ts.skyLow = lerpRGB(ts.skyLow, targetPal.skyLow, palRate);
      ts.mtnFar = lerpRGB(ts.mtnFar, targetPal.mtnFar, palRate);
      ts.mtnNear = lerpRGB(ts.mtnNear, targetPal.mtnNear, palRate);
      ts.surfaceLight = lerpRGB(ts.surfaceLight, targetPal.surfaceLight, palRate);
      ts.surfaceDark = lerpRGB(ts.surfaceDark, targetPal.surfaceDark, palRate);
      ts.sunX = lerp(ts.sunX, targetPal.sunX, palRate);
      ts.sunY = lerp(ts.sunY, targetPal.sunY, palRate);
      ts.sunAlpha = lerp(ts.sunAlpha, targetPal.sunAlpha, palRate);
      ts.blueHalo = lerp(ts.blueHalo, targetPal.blueHalo, palRate);
      ts.starAlpha = lerp(ts.starAlpha, targetPal.starAlpha, palRate);
      ts.ambientDark = lerp(ts.ambientDark, targetPal.ambientDark, palRate);
      ts.lightsOn = lerp(ts.lightsOn, targetPal.lightsOn, palRate);

      // 2. Smooth Dust Storm & X-Ray transitions
      const dustTarget = this.dustStormEnabled ? 1 : 0;
      this.dustIntensity += (dustTarget - this.dustIntensity) * clamp(dt * 2.6, 0, 1);
      if (Math.abs(dustTarget - this.dustIntensity) < 0.002) this.dustIntensity = dustTarget;

      const xrayTarget = this.xrayEnabled ? 1 : 0;
      this.xrayIntensity += (xrayTarget - this.xrayIntensity) * clamp(dt * 4.0, 0, 1);
      if (Math.abs(xrayTarget - this.xrayIntensity) < 0.002) this.xrayIntensity = xrayTarget;

      // 3. Stage construction progress morphing
      const buildSpeeds = [0, 1, 0.34, 0.27, 0.36, 0.34, 0.28];
      for (let p = 1; p <= 6; p++) {
        const goal = p <= this.period ? 1 : 0;
        const speed = goal > this.stageProgress[p] ? buildSpeeds[p] : 1.35;
        if (this.stageProgress[p] < goal) {
          this.stageProgress[p] = Math.min(goal, this.stageProgress[p] + dt * speed);
        } else if (this.stageProgress[p] > goal) {
          this.stageProgress[p] = Math.max(goal, this.stageProgress[p] - dt * speed);
        }
      }

      // 4. Starship propulsive landing progression
      if (this.period >= 2) {
        if (this.starshipLandingT < 1) {
          this.starshipLandingT = Math.min(1, this.starshipLandingT + dt * 0.33);
          // Spawn ground dust shockwaves as rocket gets close to pad
          if (this.starshipLandingT > 0.45 && this.starshipLandingT < 0.99) {
            const intensity = clamp((this.starshipLandingT - 0.45) / 0.45, 0, 1);
            if (Math.random() < 0.85) {
              const side = Math.random() > 0.5 ? 1 : -1;
              this.landingDust.push({
                x: 865 + side * (4 + Math.random() * 14),
                y: SURFACE_Y - 1 - Math.random() * 4,
                vx: side * (55 + Math.random() * 130) * intensity,
                vy: -(8 + Math.random() * 28) * intensity,
                r: 5 + Math.random() * 10,
                life: 1
              });
            }
          }
        }
      } else {
        this.starshipLandingT = 0;
      }

      // Update landing dust particles
      for (let i = this.landingDust.length - 1; i >= 0; i--) {
        const d = this.landingDust[i];
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx *= 0.96;
        d.vy *= 0.94;
        d.r += dt * 16;
        d.life -= dt * 0.95;
        if (d.life <= 0) this.landingDust.splice(i, 1);
      }

      // 5. Shooting star at night
      if (ts.starAlpha > 0.5) {
        if (!this.shootingStar.active) {
          this.shootingStar.cooldown -= dt;
          if (this.shootingStar.cooldown <= 0) {
            this.shootingStar.active = true;
            this.shootingStar.x = 120 + Math.random() * 720;
            this.shootingStar.y = 18 + Math.random() * 70;
            this.shootingStar.vx = 240 + Math.random() * 160;
            this.shootingStar.vy = 75 + Math.random() * 55;
            this.shootingStar.life = 1;
            this.shootingStar.cooldown = 4.5 + Math.random() * 6;
          }
        } else {
          this.shootingStar.x += this.shootingStar.vx * dt;
          this.shootingStar.y += this.shootingStar.vy * dt;
          this.shootingStar.life -= dt * 1.4;
          if (this.shootingStar.life <= 0) this.shootingStar.active = false;
        }
      }

      // 6. Cosmic rays & deflection physics
      this._updateCosmicRays(dt);

      // 7. 3D Printer sparks during Period 3 construction
      const p3 = this.stageProgress[3];
      if (p3 > 0.16 && p3 < 0.93) {
        const layerRatio = clamp((p3 - 0.16) / 0.77, 0, 1);
        const printY = SURFACE_Y - layerRatio * 74;
        const halfW = 55 * Math.sqrt(Math.max(0.05, 1 - Math.pow(layerRatio * 0.94, 2)));
        const nozzleX = 430 + Math.sin(this.time * 5.2) * halfW;
        for (let k = 0; k < 2; k++) {
          if (Math.random() < 0.75) {
            this.printSparks.push({
              x: nozzleX,
              y: printY,
              vx: (Math.random() - 0.5) * 90,
              vy: -35 - Math.random() * 55,
              life: 0.45 + Math.random() * 0.45
            });
          }
        }
      }
      for (let i = this.printSparks.length - 1; i >= 0; i--) {
        const sp = this.printSparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 170 * dt;
        sp.life -= dt;
        if (sp.life <= 0 || sp.y > SURFACE_Y + 4) {
          this.printSparks.splice(i, 1);
        }
      }

      // 8. Water bubbles (RodWell) & O2 bubbles (Biodome)
      for (let i = 0; i < this.waterBubbles.length; i++) {
        const b = this.waterBubbles[i];
        b.y -= b.vy * dt;
        if (b.y < 308) {
          b.y = 434 + Math.random() * 20;
          b.x = 195 + (Math.random() - 0.5) * 26;
        }
      }
      for (let i = 0; i < this.o2Bubbles.length; i++) {
        const b = this.o2Bubbles[i];
        b.y -= b.vy * dt;
        if (b.y < 244) {
          b.y = 294;
          b.x = 635 + (Math.random() - 0.5) * 84;
        }
      }

      // 9. Surface Rover patrol (Period 2+)
      if (this.stageProgress[2] > 0.5) {
        const rMin = this.period >= 5 ? 350 : 286;
        const rMax = this.period >= 3 ? 372 : 520;
        const speed = (1 - this.dustIntensity * 0.55) * 18;
        this.rover.x += this.rover.dir * speed * dt;
        this.rover.wheelAngle += this.rover.dir * speed * dt * 0.25;
        if (this.rover.x < rMin) {
          this.rover.x = rMin;
          this.rover.dir = 1;
        } else if (this.rover.x > rMax) {
          this.rover.x = rMax;
          this.rover.dir = -1;
        }
      }

      // 10. Surface Astronauts (Period 4+)
      if (this.stageProgress[4] > 0.4) {
        const slow = 1 - this.dustIntensity * 0.65;
        for (let i = 0; i < this.astronauts.length; i++) {
          const a = this.astronauts[i];
          a.x += a.dir * a.speed * slow * dt;
          a.phase += dt * 5.5 * slow;
          if (a.x < a.minX) {
            a.x = a.minX;
            a.dir = 1;
          } else if (a.x > a.maxX) {
            a.x = a.maxX;
            a.dir = -1;
          }
        }
      }

      // 11. Maglev Train & Underground Citizens (Period 5+)
      if (this.stageProgress[5] > 0.4) {
        const m = this.maglev;
        if (m.pause > 0) {
          m.pause -= dt;
        } else {
          m.x += m.dir * m.speed * dt;
          if (m.x > 840) {
            m.x = 840;
            m.dir = -1;
            m.pause = 0.75;
          } else if (m.x < 405) {
            m.x = 405;
            m.dir = 1;
            m.pause = 0.75;
          }
        }
        for (let i = 0; i < this.subCitizens.length; i++) {
          const c = this.subCitizens[i];
          c.x += c.dir * c.speed * dt;
          c.phase += dt * 6;
          if (c.x < 445) { c.x = 445; c.dir = 1; }
          if (c.x > 872) { c.x = 872; c.dir = -1; }
        }
      }

      // 12. Period 6 Crater Dome clouds, birds, citizens, O2 motes
      if (this.stageProgress[6] > 0.3) {
        for (let i = 0; i < this.domeClouds.length; i++) {
          const cl = this.domeClouds[i];
          cl.x += cl.speed * dt;
          if (cl.x > 730) cl.x = 350;
        }
        for (let i = 0; i < this.domeBirds.length; i++) {
          const bd = this.domeBirds[i];
          bd.x += bd.dir * bd.speed * dt;
          bd.phase += dt * 9;
          if (bd.x > 740) bd.dir = -1;
          if (bd.x < 340) bd.dir = 1;
        }
        for (let i = 0; i < this.domeCitizens.length; i++) {
          const c = this.domeCitizens[i];
          c.x += c.dir * c.speed * dt;
          c.phase += dt * 6.5;
          if (c.x < 290) { c.x = 290; c.dir = 1; }
          if (c.x > 790) { c.x = 790; c.dir = -1; }
        }
        for (let i = 0; i < this.domeMotes.length; i++) {
          const mt = this.domeMotes[i];
          mt.y -= mt.speed * dt;
          if (mt.y < 105) mt.y = 290;
        }
      }

      // 13. Dust storm particles & clouds
      if (this.dustIntensity > 0.01) {
        const mult = 0.4 + this.dustIntensity * 1.1;
        for (let i = 0; i < this.dustParticles.length; i++) {
          const p = this.dustParticles[i];
          p.x += p.speed * mult * dt;
          p.y += p.yDrift * dt;
          if (p.x > LOGICAL_W + 90) {
            p.x = -70 - Math.random() * 40;
            p.y = Math.random() * (SURFACE_Y + 40);
          }
          if (p.y > SURFACE_Y + 45) p.y = 10;
          if (p.y < -10) p.y = SURFACE_Y;
        }
        for (let i = 0; i < this.dustClouds.length; i++) {
          const c = this.dustClouds[i];
          c.x += c.speed * mult * dt;
          if (c.x - c.rx > LOGICAL_W + 80) {
            c.x = -c.rx - 40;
          }
        }
      }
    }

    _updateCosmicRays(dt) {
      const p3 = this.stageProgress[3];
      const p4 = this.stageProgress[4];
      const p6 = this.stageProgress[6];

      for (let i = 0; i < this.cosmicRays.length; i++) {
        const r = this.cosmicRays[i];
        r.x += r.vx * dt;
        r.y += r.vy * dt;

        if (!r.deflected) {
          // Check Crater Dome shield deflection (Period 6: ellipse center 540,300 rx=280 ry=215)
          if (p6 > 0.65 && r.y < SURFACE_Y) {
            const nx = (r.x - 540) / 280;
            const ny = (r.y - SURFACE_Y) / 215;
            if (nx * nx + ny * ny <= 1.0 && ny < -0.05) {
              this._deflectRay(r, nx, ny, '#38bdf8');
              continue;
            }
          }
          // Check Habitat 3D shield deflection (Period 3+: center 430,300 rx=62 ry=82)
          if (p3 > 0.55 && r.y < SURFACE_Y) {
            const nx = (r.x - 430) / 62;
            const ny = (r.y - SURFACE_Y) / 82;
            if (nx * nx + ny * ny <= 1.0 && ny < 0) {
              this._deflectRay(r, nx, ny, '#fbbf24');
              continue;
            }
          }
          // Check Biodome aerogel deflection (Period 4+: center 635,300 r=68)
          if (p4 > 0.55 && r.y < SURFACE_Y) {
            const nx = (r.x - 635) / 68;
            const ny = (r.y - SURFACE_Y) / 66;
            if (nx * nx + ny * ny <= 1.0 && ny < 0) {
              this._deflectRay(r, nx, ny, '#34d399');
              continue;
            }
          }
        } else {
          r.life -= dt * 1.9;
        }

        // Hit barren Martian ground
        if (r.y >= SURFACE_Y || r.life <= 0 || r.x < -50 || r.x > LOGICAL_W + 50 || r.y < -200) {
          if (!r.deflected && r.y >= SURFACE_Y && p6 < 0.5) {
            this.shieldRipples.push({
              x: r.x,
              y: SURFACE_Y,
              r: 2,
              maxR: 13,
              alpha: 0.45,
              color: '#f87171'
            });
          }
          r.x = 70 + Math.random() * (LOGICAL_W - 80);
          r.y = -20 - Math.random() * 140;
          r.vx = -28 - Math.random() * 32;
          r.vy = 145 + Math.random() * 115;
          r.deflected = false;
          r.life = 1;
        }
      }

      for (let i = this.shieldRipples.length - 1; i >= 0; i--) {
        const rp = this.shieldRipples[i];
        rp.r += dt * 42;
        rp.alpha -= dt * 1.35;
        if (rp.alpha <= 0 || rp.r >= rp.maxR) {
          this.shieldRipples.splice(i, 1);
        }
      }
    }

    _deflectRay(ray, nx, ny, color) {
      const len = Math.hypot(nx, ny) || 1;
      const ux = nx / len;
      const uy = ny / len;
      const dot = ray.vx * ux + ray.vy * uy;
      ray.vx = (ray.vx - 2 * dot * ux) * 0.9;
      ray.vy = -Math.abs(ray.vy - 2 * dot * uy) * 0.85;
      ray.deflected = true;
      ray.life = 0.65;
      this.shieldRipples.push({
        x: ray.x,
        y: ray.y,
        r: 3,
        maxR: 26,
        alpha: 0.92,
        color
      });
    }

    // ==================== MASTER RENDER PIPELINE ====================

    _render() {
      if (!this.ctx || !this.canvas) return;
      const ctx = this.ctx;
      const W = this.canvas.width;
      const H = this.canvas.height;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);

      // Apply HiDPI + aspect-preserving logical 960x540 transform
      const totalScale = this.viewScale * this.dpr;
      const ox = this.viewOffsetX * this.dpr;
      const oy = this.viewOffsetY * this.dpr;
      ctx.setTransform(totalScale, 0, 0, totalScale, ox, oy);

      // Bleed bounds so letterboxing areas seamlessly match sky and subsurface rock
      const bleedL = -this.viewOffsetX / this.viewScale - 2;
      const bleedR = LOGICAL_W + this.viewOffsetX / this.viewScale + 2;
      const bleedT = -this.viewOffsetY / this.viewScale - 2;
      const bleedB = LOGICAL_H + this.viewOffsetY / this.viewScale + 2;

      // 1. Sky, Stars, Moons, Sun, Mountains
      this._drawSkyAndCelestials(ctx, bleedL, bleedR, bleedT);
      this._drawMountains(ctx, bleedL, bleedR);

      // 2. Period 6 Crater Dome Interior Sky & Far Futuristic Skyline (behind surface foreground structures)
      if (this.stageProgress[6] > 0.01) {
        this._drawCraterDomeInteriorBack(ctx, this.stageProgress[6]);
      }

      // 3. Cosmic rays & deflection ripples in upper atmosphere
      this._drawCosmicRays(ctx);

      // 4. Deep Subsurface Cutaway Rock, Ice Glacier, Lava Tube Cavern
      this._drawSubsurfaceTerrain(ctx, bleedL, bleedR, bleedB);
      this._drawIceGlacier(ctx);
      this._drawLavaTube(ctx);

      // 5. Subterranean RodWell Drill Pipe & Elevator Shaft (spanning subsurface)
      if (this.stageProgress[2] > 0.01) {
        this._drawRodWellSubsurface(ctx, this.stageProgress[2]);
      }
      if (this.stageProgress[5] > 0.01) {
        this._drawElevatorShaft(ctx, this.stageProgress[5]);
      }

      // 6. X-Ray Geological Overlay & Animated Underground Utility Pipelines
      if (this.xrayIntensity > 0.01) {
        this._drawXrayOverlay(ctx, this.xrayIntensity);
      }

      // 7. Surface Martian Regolith Crust & Foreground Boulders
      this._drawSurfaceCrust(ctx, bleedL, bleedR);

      // 8. Period 2+: Kilopower + Solar Farm, RodWell + Sabatier, Rover, Starship
      if (this.stageProgress[2] > 0.01) {
        this._drawKilopowerAndSolar(ctx, this.stageProgress[2]);
        this._drawRodWellAndSabatier(ctx, this.stageProgress[2]);
        this._drawRover(ctx, this.stageProgress[2]);
        this._drawStarshipAndPad(ctx, this.stageProgress[2]);
      }

      // 9. Period 5+: Surface Iron-Oxide Smelter/Foundry Module
      if (this.stageProgress[5] > 0.01) {
        this._drawIronSmelter(ctx, this.stageProgress[5]);
      }

      // 10. Period 3+: 3D-Printed Regolith Habitat + Gantry Arm + Sparks
      if (this.stageProgress[3] > 0.01) {
        this._drawHabitat3D(ctx, this.stageProgress[3]);
      }

      // 11. Period 4+: Airlock Tunnel, Geodesic Biodome, Surface Astronauts
      if (this.stageProgress[4] > 0.01) {
        this._drawBiodomeAndTunnel(ctx, this.stageProgress[4]);
        this._drawAstronauts(ctx, this.stageProgress[4]);
      }

      // 12. Period 6: Crater Dome Foreground Trees, Reflective Lake, Citizens, Geodesic Glass Arch
      if (this.stageProgress[6] > 0.01) {
        this._drawCraterDomeForegroundAndShell(ctx, this.stageProgress[6]);
      }

      // 13. Dust Storm (swirling outside domes & cavern while interiors stay calm/bright!)
      if (this.dustIntensity > 0.01) {
        this._drawDustStorm(ctx, this.dustIntensity, bleedL, bleedR, bleedT);
      }

      // 14. Depth scale ticks & X-Ray pipeline legend
      this._drawGeologicalScale(ctx);

      // 15. Interactive Hotspots (pulsing radar rings & non-overlapping labels)
      this._drawHotspots(ctx);

      ctx.restore();
    }

    // ==================== 1. SKY & CELESTIALS ====================

    _drawSkyAndCelestials(ctx, bleedL, bleedR, bleedT) {
      const ts = this.timeState;
      const xray = this.xrayIntensity;
      const skyW = bleedR - bleedL;
      const skyH = SURFACE_Y - bleedT + 4;

      const grad = ctx.createLinearGradient(0, bleedT, 0, SURFACE_Y);
      const topC = lerpRGB(ts.skyTop, [7, 16, 30], xray * 0.65);
      const midC = lerpRGB(ts.skyMid, [12, 34, 58], xray * 0.65);
      const lowC = lerpRGB(ts.skyLow, [18, 52, 82], xray * 0.65);
      grad.addColorStop(0, rgbStr(topC));
      grad.addColorStop(0.58, rgbStr(midC));
      grad.addColorStop(1, rgbStr(lowC));
      ctx.fillStyle = grad;
      ctx.fillRect(bleedL, bleedT, skyW, skyH);

      // Faint diagonal Milky Way band at night
      if (ts.starAlpha > 0.15) {
        ctx.save();
        ctx.translate(480, 110);
        ctx.rotate(-0.34);
        const mw = ctx.createLinearGradient(0, -65, 0, 65);
        mw.addColorStop(0, 'rgba(130, 170, 255, 0)');
        mw.addColorStop(0.5, 'rgba(148, 185, 255, ' + (0.11 * ts.starAlpha).toFixed(3) + ')');
        mw.addColorStop(1, 'rgba(130, 170, 255, 0)');
        ctx.fillStyle = mw;
        ctx.fillRect(-560, -65, 1120, 130);
        ctx.restore();
      }

      // Twinkling stars
      if (ts.starAlpha > 0.02) {
        for (let i = 0; i < this.stars.length; i++) {
          const st = this.stars[i];
          const twinkle = 0.55 + 0.45 * Math.sin(this.time * st.speed + st.phase);
          const a = ts.starAlpha * twinkle * (1 - this.dustIntensity * 0.75);
          if (a < 0.02) continue;
          ctx.fillStyle = st.tint;
          ctx.globalAlpha = a;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Shooting star
      if (this.shootingStar.active && ts.starAlpha > 0.35) {
        const s = this.shootingStar;
        ctx.save();
        const sg = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.16, s.y - s.vy * 0.16);
        sg.addColorStop(0, 'rgba(255,255,255,' + (s.life * ts.starAlpha).toFixed(3) + ')');
        sg.addColorStop(1, 'rgba(120,200,255,0)');
        ctx.strokeStyle = sg;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 0.16, s.y - s.vy * 0.16);
        ctx.stroke();
        ctx.restore();
      }

      // Phobos & Deimos orbiting in sunset/night sky
      if (ts.starAlpha > 0.2) {
        const moonAlpha = clamp((ts.starAlpha - 0.15) / 0.85, 0, 1) * (1 - this.dustIntensity * 0.7);
        // Phobos (lumpy potato moon, larger & faster)
        const phobosX = ((this.time * 9 + 210) % (LOGICAL_W + 120)) - 60;
        const phobosY = 64 + Math.sin(phobosX * 0.004) * 26;
        ctx.save();
        ctx.globalAlpha = moonAlpha;
        ctx.translate(phobosX, phobosY);
        ctx.rotate(this.time * 0.08);
        ctx.fillStyle = '#c8bfb8';
        ctx.beginPath();
        ctx.moveTo(-10, -3);
        ctx.quadraticCurveTo(-8, -9, 2, -7);
        ctx.quadraticCurveTo(11, -5, 9, 3);
        ctx.quadraticCurveTo(5, 8, -4, 6);
        ctx.quadraticCurveTo(-11, 5, -10, -3);
        ctx.fill();
        // Stickney crater
        ctx.fillStyle = 'rgba(50,42,40,0.45)';
        ctx.beginPath();
        ctx.arc(-3, -1, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Deimos (smaller distant moon)
        const deimosX = ((LOGICAL_W - (this.time * 3.5 + 160) % (LOGICAL_W + 100)) + 50);
        const deimosY = 44 + Math.cos(deimosX * 0.003) * 18;
        ctx.save();
        ctx.globalAlpha = moonAlpha * 0.9;
        ctx.fillStyle = '#e5dfd8';
        ctx.beginPath();
        ctx.arc(deimosX, deimosY, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Real Martian blue-tinted twilight sunset halo!
      if (ts.blueHalo > 0.02) {
        const halo = ctx.createRadialGradient(ts.sunX, ts.sunY, 8, ts.sunX, ts.sunY, 260);
        halo.addColorStop(0, 'rgba(215, 244, 255, ' + (0.68 * ts.blueHalo).toFixed(3) + ')');
        halo.addColorStop(0.26, 'rgba(110, 198, 255, ' + (0.42 * ts.blueHalo).toFixed(3) + ')');
        halo.addColorStop(0.6, 'rgba(84, 130, 196, ' + (0.16 * ts.blueHalo).toFixed(3) + ')');
        halo.addColorStop(1, 'rgba(84, 130, 196, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(bleedL, bleedT, skyW, skyH);
      }

      // Sun disk & volumetric rays
      if (ts.sunAlpha > 0.02 && ts.sunY < SURFACE_Y + 25) {
        const dim = 1 - this.dustIntensity * 0.65;
        const sunGlow = ctx.createRadialGradient(ts.sunX, ts.sunY, 4, ts.sunX, ts.sunY, 135);
        if (ts.blueHalo > 0.4) {
          sunGlow.addColorStop(0, 'rgba(235, 250, 255, ' + (0.95 * ts.sunAlpha * dim).toFixed(3) + ')');
          sunGlow.addColorStop(0.3, 'rgba(148, 218, 255, ' + (0.42 * ts.sunAlpha * dim).toFixed(3) + ')');
          sunGlow.addColorStop(1, 'rgba(148, 218, 255, 0)');
        } else {
          sunGlow.addColorStop(0, 'rgba(255, 244, 220, ' + (0.92 * ts.sunAlpha * dim).toFixed(3) + ')');
          sunGlow.addColorStop(0.32, 'rgba(255, 186, 128, ' + (0.35 * ts.sunAlpha * dim).toFixed(3) + ')');
          sunGlow.addColorStop(1, 'rgba(255, 160, 96, 0)');
        }
        ctx.fillStyle = sunGlow;
        ctx.beginPath();
        ctx.arc(ts.sunX, ts.sunY, 135, 0, Math.PI * 2);
        ctx.fill();

        // Crisp Martian Sun (slightly smaller than from Earth!)
        ctx.fillStyle = ts.blueHalo > 0.4 ? '#e8f9ff' : '#fff8e8';
        ctx.globalAlpha = ts.sunAlpha * dim;
        ctx.beginPath();
        ctx.arc(ts.sunX, ts.sunY, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Soft volumetric god-rays in daytime
        if (ts.blueHalo < 0.5 && dim > 0.25) {
          ctx.save();
          ctx.globalAlpha = 0.06 * ts.sunAlpha * dim * (1 - xray * 0.8);
          ctx.fillStyle = '#ffd9b3';
          for (let r = 0; r < 4; r++) {
            const ang = 2.0 + r * 0.22 + Math.sin(this.time * 0.25 + r) * 0.03;
            ctx.beginPath();
            ctx.moveTo(ts.sunX, ts.sunY);
            ctx.lineTo(ts.sunX + Math.cos(ang - 0.05) * 420, ts.sunY + Math.sin(ang - 0.05) * 420);
            ctx.lineTo(ts.sunX + Math.cos(ang + 0.05) * 420, ts.sunY + Math.sin(ang + 0.05) * 420);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // Period 6 distant orbital traffic streak in upper sky
      if (this.stageProgress[6] > 0.7) {
        const tx = ((this.time * 38) % (LOGICAL_W + 260)) - 130;
        const ty = 42 + Math.sin(tx * 0.003) * 14;
        ctx.save();
        ctx.globalAlpha = 0.65 * this.stageProgress[6];
        const tr = ctx.createLinearGradient(tx - 48, ty + 4, tx, ty);
        tr.addColorStop(0, 'rgba(186,230,253,0)');
        tr.addColorStop(1, 'rgba(224,242,254,0.85)');
        ctx.strokeStyle = tr;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(tx - 48, ty + 4);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(tx, ty, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawMountains(ctx, bleedL, bleedR) {
      const ts = this.timeState;
      const xray = this.xrayIntensity;
      const farC = lerpRGB(ts.mtnFar, [16, 48, 76], xray * 0.7);
      const nearC = lerpRGB(ts.mtnNear, [22, 64, 96], xray * 0.7);

      // Far ridge
      ctx.beginPath();
      ctx.moveTo(bleedL, SURFACE_Y + 4);
      for (let i = 0; i < this.farRidge.length; i++) {
        ctx.lineTo(this.farRidge[i].x, this.farRidge[i].y);
      }
      ctx.lineTo(bleedR, SURFACE_Y + 4);
      ctx.closePath();
      ctx.fillStyle = rgbStr(farC);
      ctx.fill();

      // Near crater rim ridge
      ctx.beginPath();
      ctx.moveTo(bleedL, SURFACE_Y + 4);
      for (let i = 0; i < this.nearRidge.length; i++) {
        ctx.lineTo(this.nearRidge[i].x, this.nearRidge[i].y);
      }
      ctx.lineTo(bleedR, SURFACE_Y + 4);
      ctx.closePath();
      ctx.fillStyle = rgbStr(nearC);
      ctx.fill();

      // Subtle atmospheric horizon haze
      const haze = ctx.createLinearGradient(0, 245, 0, SURFACE_Y + 4);
      haze.addColorStop(0, 'rgba(225, 130, 82, 0)');
      haze.addColorStop(1, rgbStr(lerpRGB(ts.skyLow, [36, 120, 170], xray * 0.7), 0.34));
      ctx.fillStyle = haze;
      ctx.fillRect(bleedL, 245, bleedR - bleedL, 60);
    }

    // ==================== 2. COSMIC RAYS ====================

    _drawCosmicRays(ctx) {
      ctx.save();
      for (let i = 0; i < this.cosmicRays.length; i++) {
        const r = this.cosmicRays[i];
        const mag = Math.hypot(r.vx, r.vy) || 1;
        const dx = (r.vx / mag) * r.len;
        const dy = (r.vy / mag) * r.len;
        const col = r.deflected ? 'rgba(56, 189, 248, ' : 'rgba(251, 146, 60, ';
        const alpha = (r.deflected ? 0.85 : 0.45) * r.life * (1 - this.dustIntensity * 0.5);
        const g = ctx.createLinearGradient(r.x - dx, r.y - dy, r.x, r.y);
        g.addColorStop(0, col + '0)');
        g.addColorStop(1, col + alpha.toFixed(3) + ')');
        ctx.strokeStyle = g;
        ctx.lineWidth = r.deflected ? 2.0 : 1.3;
        ctx.beginPath();
        ctx.moveTo(r.x - dx, r.y - dy);
        ctx.lineTo(r.x, r.y);
        ctx.stroke();

        ctx.fillStyle = r.deflected ? '#e0f2fe' : '#fed7aa';
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.deflected ? 1.9 : 1.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      // Shield deflection ripple arcs
      for (let i = 0; i < this.shieldRipples.length; i++) {
        const rp = this.shieldRipples[i];
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = clamp(rp.alpha, 0, 1);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ==================== 3. SUBSURFACE TERRAIN, GLACIER & LAVA TUBE ====================

    _drawSubsurfaceTerrain(ctx, bleedL, bleedR, bleedB) {
      const xray = this.xrayIntensity;
      const w = bleedR - bleedL;

      // Upper regolith transition (300..355)
      const regG = ctx.createLinearGradient(0, SURFACE_Y, 0, BEDROCK_Y);
      regG.addColorStop(0, rgbStr(lerpRGB([132, 50, 26], [14, 38, 62], xray * 0.88)));
      regG.addColorStop(1, rgbStr(lerpRGB([86, 32, 20], [10, 28, 48], xray * 0.88)));
      ctx.fillStyle = regG;
      ctx.fillRect(bleedL, SURFACE_Y, w, BEDROCK_Y - SURFACE_Y + 2);

      // Deep geological basalt cutaway (355..540)
      const rockG = ctx.createLinearGradient(0, BEDROCK_Y, 0, bleedB);
      rockG.addColorStop(0, rgbStr(lerpRGB([66, 26, 20], [8, 22, 42], xray * 0.9)));
      rockG.addColorStop(0.5, rgbStr(lerpRGB([44, 18, 17], [6, 17, 34], xray * 0.9)));
      rockG.addColorStop(1, rgbStr(lerpRGB([24, 10, 12], [4, 11, 24], xray * 0.9)));
      ctx.fillStyle = rockG;
      ctx.fillRect(bleedL, BEDROCK_Y, w, bleedB - BEDROCK_Y);

      // Geological strata bands
      const strataYs = [332, 355, 392, 434, 478, 518];
      ctx.save();
      for (let i = 0; i < strataYs.length; i++) {
        const baseY = strataYs[i];
        ctx.beginPath();
        for (let x = bleedL; x <= bleedR; x += 40) {
          const wy = baseY + Math.sin(x * 0.014 + i * 1.9) * 5;
          if (x === bleedL) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.strokeStyle = xray > 0.2
          ? 'rgba(56, 189, 248, ' + (0.14 + xray * 0.25).toFixed(3) + ')'
          : 'rgba(215, 118, 72, 0.14)';
        ctx.lineWidth = i === 1 ? 1.8 : 1.1;
        ctx.stroke();
      }

      // Embedded sedimentary stones
      for (let i = 0; i < this.strataStones.length; i++) {
        const st = this.strataStones[i];
        // Skip inside lava tube or glacier
        if (st.x > 345 && st.x < 915 && st.y > 382 && st.y < 512) continue;
        if (st.x > 60 && st.x < 255 && st.y > 378 && st.y < 484) continue;
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.rotate(st.rot);
        ctx.fillStyle = xray > 0.5
          ? 'rgba(56, 189, 248, 0.12)'
          : 'rgba(18, 8, 8, ' + st.alpha.toFixed(2) + ')';
        ctx.beginPath();
        ctx.ellipse(0, 0, st.rx, st.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    _drawIceGlacier(ctx) {
      const xray = this.xrayIntensity;
      ctx.save();

      // Permafrost ambient aura
      const aura = ctx.createRadialGradient(150, 428, 25, 150, 428, 130);
      aura.addColorStop(0, 'rgba(56, 189, 248, ' + (0.28 + xray * 0.3).toFixed(3) + ')');
      aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(150, 428, 128, 72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Crystalline ice facets around (150, 425)
      for (let i = 0; i < this.glacierFacets.length; i++) {
        const f = this.glacierFacets[i];
        ctx.beginPath();
        ctx.moveTo(f.pts[0][0], f.pts[0][1]);
        for (let j = 1; j < f.pts.length; j++) {
          ctx.lineTo(f.pts[j][0], f.pts[j][1]);
        }
        ctx.closePath();
        ctx.fillStyle = f.color;
        ctx.globalAlpha = 0.78 + 0.12 * Math.sin(this.time * 1.4 + i * 0.9);
        ctx.fill();
        ctx.strokeStyle = 'rgba(224, 248, 255, 0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Shimmering specular ice glint sweeping across glacier
      const shimmerX = 75 + ((this.time * 36) % 180);
      const sg = ctx.createLinearGradient(shimmerX - 24, 380, shimmerX + 24, 480);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.34)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(156, 430, 96, 48, 0, 0, Math.PI * 2);
      ctx.fill();

      // X-Ray luminous aquifer contour outline
      if (xray > 0.05) {
        ctx.strokeStyle = 'rgba(34, 211, 238, ' + (0.85 * xray).toFixed(3) + ')';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.ellipse(156, 432, 106, 56, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.restore();
    }

    _drawLavaTube(ctx) {
      const p5 = this.stageProgress[5];
      const xray = this.xrayIntensity;
      ctx.save();

      // Define vaulted basalt cavern clip path (x: 340..920, y: 375..515)
      const buildCavernPath = () => {
        ctx.beginPath();
        ctx.moveTo(344, 508);
        for (let x = 344; x <= 916; x += 14) {
          ctx.lineTo(x, this._lavaTubeCeilingY(x));
        }
        ctx.lineTo(916, 508);
        ctx.quadraticCurveTo(630, 518, 344, 508);
        ctx.closePath();
      };

      buildCavernPath();
      // Cavern interior background (dark volcanic basalt in P1-4 -> warmly lit metropolis in P5+)
      const cavG = ctx.createLinearGradient(0, 378, 0, 515);
      cavG.addColorStop(0, rgbStr(lerpRGB([14, 7, 10], [22, 34, 56], p5)));
      cavG.addColorStop(0.65, rgbStr(lerpRGB([24, 11, 13], [30, 42, 62], p5)));
      cavG.addColorStop(1, rgbStr(lerpRGB([36, 16, 15], [38, 44, 58], p5)));
      ctx.fillStyle = cavG;
      ctx.fill();

      // Clip interior details inside the basalt cavern
      ctx.save();
      buildCavernPath();
      ctx.clip();

      // Volcanic basalt depth shadow ribs
      for (let x = 385; x <= 880; x += 62) {
        ctx.strokeStyle = p5 > 0.2
          ? 'rgba(100, 160, 210, ' + (0.14 + p5 * 0.22).toFixed(3) + ')'
          : 'rgba(120, 58, 42, 0.16)';
        ctx.lineWidth = p5 > 0.2 ? 4 : 6;
        ctx.beginPath();
        ctx.moveTo(x, 375);
        ctx.quadraticCurveTo(x - 10, 445, x, 515);
        ctx.stroke();
      }

      // Ceiling volcanic stalactite crags (reduced slightly as P5 reinforces arch)
      ctx.fillStyle = rgbStr(lerpRGB([44, 19, 17], [30, 28, 36], p5));
      for (let i = 0; i < this.lavaTubeCrags.length; i++) {
        const c = this.lavaTubeCrags[i];
        const ch = c.h * (1 - p5 * 0.55);
        ctx.beginPath();
        ctx.moveTo(c.x - c.w * 0.5, c.y - 2);
        ctx.lineTo(c.x, c.y + ch);
        ctx.lineTo(c.x + c.w * 0.5, c.y - 2);
        ctx.closePath();
        ctx.fill();
      }

      // Period 5+ Subterranean City inside the Lava Tube!
      if (p5 > 0.01) {
        this._drawSubterraneanCity(ctx, p5);
      } else {
        // Primordial subtle floor dust & basalt boulders in P1-4
        ctx.fillStyle = 'rgba(84, 38, 28, 0.45)';
        ctx.fillRect(340, 496, 580, 24);
      }

      ctx.restore(); // end cavern clip

      // Cavern basalt arch rim border
      buildCavernPath();
      ctx.strokeStyle = xray > 0.15
        ? 'rgba(56, 189, 248, ' + (0.4 + xray * 0.55).toFixed(3) + ')'
        : p5 > 0.3
          ? 'rgba(148, 163, 184, 0.45)'
          : 'rgba(125, 52, 34, 0.65)';
      ctx.lineWidth = xray > 0.15 ? 2.2 : 2.5;
      ctx.stroke();

      ctx.restore();
    }

    _drawSubterraneanCity(ctx, progress) {
      const ease = easeOutCubic(progress);
      const floorY = 496;

      // Overhead daylight-simulating LED ceiling strips along cavern arch
      ctx.save();
      ctx.globalAlpha = ease;
      for (let x = 405; x <= 860; x += 56) {
        const cy = this._lavaTubeCeilingY(x) + 6;
        const glow = ctx.createRadialGradient(x, cy, 2, x, cy + 28, 52);
        glow.addColorStop(0, 'rgba(224, 242, 254, 0.45)');
        glow.addColorStop(1, 'rgba(224, 242, 254, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(x - 52, cy - 6, 104, 85);

        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(x - 14, cy, 28, 3);
      }

      // Multi-story illuminated buildings & vertical LED farms
      for (let i = 0; i < this.subBuildings.length; i++) {
        const b = this.subBuildings[i];
        const bh = b.h * ease;
        const by = floorY - bh;

        if (b.type === 'farm') {
          // Vertical LED Hydroponic Farm Tower
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(b.x, by, b.w, bh);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1;
          ctx.strokeRect(b.x, by, b.w, bh);

          const rows = Math.max(1, Math.floor(b.rows * ease));
          const rowH = (bh - 8) / b.rows;
          for (let r = 0; r < rows; r++) {
            const ry = by + 4 + r * rowH;
            // Magenta/violet grow light strip
            ctx.fillStyle = 'rgba(232, 121, 249, 0.85)';
            ctx.fillRect(b.x + 3, ry, b.w - 6, 2);
            // Lush green hydroponic crops
            ctx.fillStyle = '#22c55e';
            ctx.fillRect(b.x + 4, ry + 3, b.w - 8, Math.max(2, rowH - 6));
          }
        } else {
          // Sleek subterranean residential / research tower
          const bg = ctx.createLinearGradient(b.x, by, b.x + b.w, by);
          bg.addColorStop(0, '#334155');
          bg.addColorStop(0.5, '#475569');
          bg.addColorStop(1, '#1e293b');
          ctx.fillStyle = bg;
          ctx.fillRect(b.x, by, b.w, bh);

          // Glowing warm & cyan apartment windows
          const padX = 4;
          const padY = 5;
          const cw = (b.w - padX * 2) / b.cols;
          const ch = (b.h - padY * 2) / b.rows;
          for (let r = 0; r < b.rows; r++) {
            const wy = by + padY + r * ch;
            if (wy + ch > floorY - 3) continue;
            for (let c = 0; c < b.cols; c++) {
              const seed = b.winSeed[r * b.cols + c];
              if (seed < 0.22) continue;
              ctx.fillStyle = seed > 0.72 ? '#7dd3fc' : '#fde68a';
              ctx.fillRect(b.x + padX + c * cw + 1, wy, cw - 3, Math.max(2, ch - 3.5));
            }
          }
          // Roof trim
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(b.x - 1, by, b.w + 2, 2.5);
        }
      }

      // Promenade floor deck
      ctx.fillStyle = '#334155';
      ctx.fillRect(348, floorY, 560, 18);

      // Warm street lights along promenade
      for (let lx = 450; lx <= 865; lx += 58) {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(lx, floorY);
        ctx.lineTo(lx, floorY - 14);
        ctx.stroke();

        const lg = ctx.createRadialGradient(lx, floorY - 14, 1, lx, floorY - 10, 18);
        lg.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
        lg.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, floorY - 12, 18, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(lx, floorY - 14, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Tiny underground strolling citizens
      for (let i = 0; i < this.subCitizens.length; i++) {
        const c = this.subCitizens[i];
        const bob = Math.abs(Math.sin(c.phase)) * 1.1;
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(c.x - 1.2, floorY - 6 - bob, 2.4, 4.5);
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(c.x, floorY - 7.5 - bob, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Maglev Track & Glowing Levitation Rail (y=503)
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(352, 502, 554, 6);
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(356, 504);
      ctx.lineTo(902, 504);
      ctx.stroke();

      // Sleek Underground Maglev Train streaking across cavern
      if (progress > 0.35) {
        const m = this.maglev;
        const trainW = 68;
        const trainH = 11;
        const tx = m.x - trainW * 0.5;
        const ty = 491;

        // Neon speed light trail behind train
        const trailStart = m.dir > 0 ? tx : tx + trainW;
        const trailEnd = m.dir > 0 ? tx - 72 : tx + trainW + 72;
        const tg = ctx.createLinearGradient(trailStart, ty + 6, trailEnd, ty + 6);
        tg.addColorStop(0, 'rgba(34, 211, 238, 0.7)');
        tg.addColorStop(1, 'rgba(34, 211, 238, 0)');
        ctx.fillStyle = tg;
        ctx.fillRect(Math.min(trailStart, trailEnd), ty + 4, Math.abs(trailEnd - trailStart), 5);

        // Glowing headlight cone ahead of train
        const headX = m.dir > 0 ? tx + trainW : tx;
        const coneEnd = m.dir > 0 ? headX + 66 : headX - 66;
        const hg = ctx.createLinearGradient(headX, ty + 5, coneEnd, ty + 5);
        hg.addColorStop(0, 'rgba(224, 242, 254, 0.65)');
        hg.addColorStop(1, 'rgba(224, 242, 254, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.moveTo(headX, ty + 3);
        ctx.lineTo(coneEnd, ty - 6);
        ctx.lineTo(coneEnd, ty + 14);
        ctx.lineTo(headX, ty + 8);
        ctx.closePath();
        ctx.fill();

        // Aerodynamic white-silver train body
        drawRoundedRect(ctx, tx, ty, trainW, trainH, 5);
        ctx.fillStyle = '#f1f5f9';
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Illuminated cyan passenger windows strip
        ctx.fillStyle = '#0ea5e9';
        for (let wx = tx + 8; wx < tx + trainW - 10; wx += 9) {
          ctx.fillRect(wx, ty + 2.5, 6, 3.5);
        }
        // Underbody levitation glow
        ctx.fillStyle = '#67e8f9';
        ctx.fillRect(tx + 6, ty + trainH, trainW - 12, 2);
      }

      ctx.restore();
    }

    // ==================== 4. RODWELL DRILL & ELEVATOR SHAFT ====================

    _drawRodWellSubsurface(ctx, progress) {
      const drillEase = easeOutCubic(clamp(progress / 0.65, 0, 1));
      const drillBottom = lerp(SURFACE_Y, 438, drillEase);

      ctx.save();
      // Melted heated water cavern inside the ice glacier at (195, 435)
      if (drillEase > 0.72) {
        const meltAlpha = clamp((drillEase - 0.72) / 0.28, 0, 1);
        const meltR = Math.max(0.5, 34 * meltAlpha);
        const pulse = 0.85 + 0.15 * Math.sin(this.time * 3.5);
        const wg = ctx.createRadialGradient(195, 435, Math.min(4, meltR * 0.4), 195, 435, meltR);
        wg.addColorStop(0, 'rgba(56, 232, 255, ' + (0.9 * meltAlpha * pulse).toFixed(3) + ')');
        wg.addColorStop(0.55, 'rgba(14, 165, 233, ' + (0.72 * meltAlpha).toFixed(3) + ')');
        wg.addColorStop(1, 'rgba(2, 132, 199, 0)');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.ellipse(195, 435, meltR, Math.max(0.5, 22 * meltAlpha), 0, 0, Math.PI * 2);
        ctx.fill();

        // Liquid water shimmer ring
        ctx.strokeStyle = 'rgba(186, 244, 255, ' + (0.75 * meltAlpha).toFixed(3) + ')';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(195, 435, Math.max(0.5, 22 * meltAlpha), Math.max(0.5, 14 * meltAlpha), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Vertical insulated thermal drill casing
      ctx.fillStyle = '#475569';
      ctx.fillRect(190, SURFACE_Y, 10, drillBottom - SURFACE_Y);
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(193, SURFACE_Y, 4, drillBottom - SURFACE_Y);

      // Glowing thermal coil tip
      if (drillEase > 0.2) {
        const tipGlow = ctx.createRadialGradient(195, drillBottom, 1, 195, drillBottom, 14);
        tipGlow.addColorStop(0, '#fef08a');
        tipGlow.addColorStop(0.5, 'rgba(249, 115, 22, 0.7)');
        tipGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = tipGlow;
        ctx.beginPath();
        ctx.arc(195, drillBottom, 14, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rising extracted H2O bubbles traveling up the RodWell pipe
      if (drillEase > 0.8) {
        ctx.fillStyle = '#bae6fd';
        for (let i = 0; i < this.waterBubbles.length; i++) {
          const b = this.waterBubbles[i];
          const bx = b.y < 415 ? 195 + Math.sin(this.time * 5 + b.phase) * 2.2 : b.x;
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.arc(bx, b.y, b.r * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    _drawElevatorShaft(ctx, progress) {
      const ease = easeOutCubic(clamp(progress / 0.55, 0, 1));
      const shaftTop = SURFACE_Y;
      const shaftBottom = lerp(SURFACE_Y, 496, ease);
      const sx = 430;

      ctx.save();
      // Outer reinforced pressurized concrete/steel shaft
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(sx - 11, shaftTop, 22, shaftBottom - shaftTop);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx - 11, shaftTop, 22, shaftBottom - shaftTop);

      // Inner glowing guide rails
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx - 5, shaftTop + 4);
      ctx.lineTo(sx - 5, shaftBottom - 2);
      ctx.moveTo(sx + 5, shaftTop + 4);
      ctx.lineTo(sx + 5, shaftBottom - 2);
      ctx.stroke();

      // Shaft station light ticks
      for (let y = shaftTop + 18; y < shaftBottom - 8; y += 22) {
        ctx.fillStyle = 'rgba(148, 163, 184, 0.5)';
        ctx.fillRect(sx - 9, y, 2, 4);
        ctx.fillRect(sx + 7, y, 2, 4);
      }

      // Animated lit elevator cabin smoothly moving between habitat_3d (308) and lava_tube (480)
      if (ease > 0.75) {
        const cycle = (Math.sin(this.time * 0.75) + 1) * 0.5;
        const cabY = lerp(314, 476, easeInOutCubic(cycle));
        const cg = ctx.createRadialGradient(sx, cabY + 7, 2, sx, cabY + 7, 22);
        cg.addColorStop(0, 'rgba(253, 224, 71, 0.55)');
        cg.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(sx, cabY + 7, 22, 0, Math.PI * 2);
        ctx.fill();

        drawRoundedRect(ctx, sx - 7, cabY, 14, 15, 3);
        ctx.fillStyle = '#e2e8f0';
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(sx - 4.5, cabY + 3, 9, 7);
      }

      ctx.restore();
    }

    // ==================== 5. X-RAY GEOLOGICAL SCANNER & PIPELINES ====================

    _drawXrayOverlay(ctx, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;

      // Blueprint scanner grid across subsurface
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 1;
      for (let x = 0; x <= LOGICAL_W; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, SURFACE_Y);
        ctx.lineTo(x, LOGICAL_H);
        ctx.stroke();
      }
      for (let y = SURFACE_Y; y <= LOGICAL_H; y += 24) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(LOGICAL_W, y);
        ctx.stroke();
      }

      // Animated horizontal LiDAR scanline sweeping vertically
      const scanY = SURFACE_Y + ((this.time * 68) % (LOGICAL_H - SURFACE_Y));
      const sg = ctx.createLinearGradient(0, scanY - 14, 0, scanY + 4);
      sg.addColorStop(0, 'rgba(34, 211, 238, 0)');
      sg.addColorStop(1, 'rgba(34, 211, 238, 0.35)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, scanY - 14, LOGICAL_W, 18);

      // Helper to draw an animated pulsing pipeline polyline
      const drawPipe = (pts, color, dashOffset) => {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Outer glow
        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha * 0.35;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();

        // Crisp core line
        ctx.globalAlpha = alpha * 0.92;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Animated flow beads
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([4, 14]);
        ctx.lineDashOffset = -dashOffset;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      };

      const flow = this.time * 42;

      // 1. YELLOW: Electricity bus from Kilopower (Period 2+)
      if (this.stageProgress[2] > 0.3) {
        const endX = this.period >= 4 ? 865 : this.period >= 3 ? 865 : 865;
        drawPipe([[68, 298], [68, 326], [195, 326], [430, 326], [endX, 326], [endX, 302]], '#facc15', flow * 1.2);
        if (this.stageProgress[5] > 0.3) {
          drawPipe([[430, 326], [430, 412], [640, 412]], '#facc15', flow * 1.2);
        }
      }

      // 2. CYAN: H2O water network from Ice Glacier -> RodWell -> Habitat -> Biodome -> Lava Tube
      if (this.stageProgress[2] > 0.3) {
        drawPipe([[195, 435], [195, 314], [240, 314], [240, 296]], '#22d3ee', flow);
        if (this.stageProgress[3] > 0.3) {
          drawPipe([[195, 314], [430, 314], [430, 296]], '#22d3ee', flow);
        }
        if (this.stageProgress[4] > 0.3) {
          drawPipe([[430, 314], [635, 314], [635, 296]], '#22d3ee', flow);
        }
        if (this.stageProgress[5] > 0.3) {
          drawPipe([[430, 314], [430, 438], [520, 438], [620, 438]], '#22d3ee', flow);
        }
      }

      // 3. ORANGE: CH4 / LOX cryogenic propellant duct from Sabatier -> Starship pad (Period 2+)
      if (this.stageProgress[2] > 0.3) {
        drawPipe([[252, 296], [252, 342], [865, 342], [865, 302]], '#fb923c', flow * 0.9);
      }

      // 4. EMERALD GREEN: O2 / Air life-support circulation (Period 4+)
      if (this.stageProgress[4] > 0.3) {
        drawPipe([[635, 298], [635, 308], [430, 308], [430, 296]], '#34d399', flow * 0.85);
        if (this.stageProgress[5] > 0.3) {
          drawPipe([[430, 308], [430, 456], [700, 456]], '#34d399', flow * 0.85);
        }
        if (this.stageProgress[6] > 0.4) {
          drawPipe([[635, 308], [540, 308], [540, 286]], '#34d399', flow * 0.85);
        }
      }

      // Compact X-Ray Legend Pill at bottom-left
      const lx = 14;
      const ly = 508;
      drawRoundedRect(ctx, lx, ly, 318, 22, 6);
      ctx.fillStyle = 'rgba(6, 18, 36, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const items = [
        { col: '#22d3ee', txt: 'H₂O' },
        { col: '#facc15', txt: 'Energia' },
        { col: '#fb923c', txt: 'CH₄/LOX' },
        { col: '#34d399', txt: 'O₂/Ar' }
      ];
      ctx.font = 'bold 10.5px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      let cx = lx + 12;
      for (let i = 0; i < items.length; i++) {
        ctx.fillStyle = items[i].col;
        ctx.beginPath();
        ctx.arc(cx, ly + 11, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText(items[i].txt, cx + 8, ly + 11.5);
        cx += 76;
      }

      ctx.restore();
    }

    // ==================== 6. SURFACE CRUST ====================

    _drawSurfaceCrust(ctx, bleedL, bleedR) {
      const ts = this.timeState;
      const xray = this.xrayIntensity;
      const surfLight = lerpRGB(ts.surfaceLight, [36, 118, 165], xray * 0.78);
      const surfDark = lerpRGB(ts.surfaceDark, [14, 48, 76], xray * 0.82);

      // Slight undulation along y=300 (flat under build pads!)
      ctx.beginPath();
      ctx.moveTo(bleedL, SURFACE_Y + 26);
      ctx.lineTo(bleedL, SURFACE_Y);
      for (let x = 0; x <= LOGICAL_W; x += 24) {
        // Flatten near pads/structures
        const bump = (x > 35 && x < 915) ? Math.sin(x * 0.03) * 1.4 : Math.sin(x * 0.05) * 3;
        ctx.lineTo(x, SURFACE_Y + bump);
      }
      ctx.lineTo(bleedR, SURFACE_Y);
      ctx.lineTo(bleedR, SURFACE_Y + 26);
      ctx.closePath();

      const g = ctx.createLinearGradient(0, SURFACE_Y - 2, 0, SURFACE_Y + 26);
      g.addColorStop(0, rgbStr(surfLight));
      g.addColorStop(1, rgbStr(surfDark));
      ctx.fillStyle = g;
      ctx.fill();

      // Subtle sunlit rim highlight along ground line
      ctx.strokeStyle = xray > 0.3
        ? 'rgba(56, 189, 248, 0.75)'
        : 'rgba(255, 198, 148, ' + (0.42 * (1 - ts.ambientDark * 0.7)).toFixed(2) + ')';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bleedL, SURFACE_Y);
      ctx.lineTo(bleedR, SURFACE_Y);
      ctx.stroke();

      // Scattered Martian basalt rocks on surface
      for (let i = 0; i < this.surfaceRocks.length; i++) {
        const rk = this.surfaceRocks[i];
        ctx.fillStyle = xray > 0.5
          ? 'rgba(56, 189, 248, 0.22)'
          : rgbStr(lerpRGB(surfDark, [48, 18, 12], 0.4 + rk.shade * 0.4), 0.75);
        ctx.beginPath();
        ctx.ellipse(rk.x, rk.y, rk.rx, rk.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // ==================== 7. PERIOD 2: KILOPOWER, SOLAR, RODWELL/SABATIER, ROVER, STARSHIP ====================

    _drawKilopowerAndSolar(ctx, progress) {
      const ease = easeOutCubic(clamp(progress / 0.55, 0, 1));
      const dustBoost = this.dustIntensity; // Nuclear reactor pulses brighter during dust storms!
      const pulse = 0.72 + 0.28 * Math.sin(this.time * (3.2 + dustBoost * 4.5));

      ctx.save();
      ctx.globalAlpha = ease;

      // --- Kilopower Nuclear Reactor at x=54, y=300 (hotspot center x=68, y=270) ---
      const kx = 54;
      const ky = SURFACE_Y;
      ctx.save();
      ctx.translate(kx, ky);
      ctx.scale(1, ease);

      // Reactor thermal/Cherenkov ambient aura
      const glowR = 26 + dustBoost * 18;
      const kg = ctx.createRadialGradient(0, -24, 2, 0, -24, glowR);
      kg.addColorStop(0, dustBoost > 0.3
        ? 'rgba(253, 224, 71, ' + (0.65 * pulse).toFixed(3) + ')'
        : 'rgba(56, 189, 248, ' + (0.45 * pulse).toFixed(3) + ')');
      kg.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = kg;
      ctx.beginPath();
      ctx.arc(0, -24, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Base shielding cylinder
      ctx.fillStyle = '#475569';
      ctx.fillRect(-10, -14, 20, 14);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-7, -28, 14, 14);

      // Glowing reactor core slit
      ctx.fillStyle = dustBoost > 0.35 ? '#fde047' : '#38bdf8';
      ctx.globalAlpha = ease * (0.75 + 0.25 * pulse);
      ctx.fillRect(-4, -25, 8, 8);
      ctx.globalAlpha = ease;

      // Support mast
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-2.5, -42, 5, 14);

      // Iconic Kilopower umbrella radiator disc
      ctx.beginPath();
      ctx.moveTo(-22, -38);
      ctx.quadraticCurveTo(0, -47, 22, -38);
      ctx.lineTo(18, -34);
      ctx.quadraticCurveTo(0, -40, -18, -34);
      ctx.closePath();
      const radG = ctx.createLinearGradient(-22, -44, 22, -36);
      radG.addColorStop(0, '#94a3b8');
      radG.addColorStop(0.5, dustBoost > 0.35 ? '#fed7aa' : '#e2e8f0');
      radG.addColorStop(1, '#64748b');
      ctx.fillStyle = radG;
      ctx.fill();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Top beacon light
      ctx.fillStyle = dustBoost > 0.35 ? '#f59e0b' : '#22d3ee';
      ctx.beginPath();
      ctx.arc(0, -45, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // --- Photovoltaic Solar Farm at x=84..138, y=276..300 ---
      const solarDim = 1 - dustBoost * 0.6;
      const panels = [92, 118];
      for (let i = 0; i < panels.length; i++) {
        const px = panels[i];
        // Pedestal
        ctx.fillStyle = '#64748b';
        ctx.fillRect(px - 2, SURFACE_Y - 12 * ease, 4, 12 * ease);

        // Tilted photovoltaic wing
        ctx.save();
        ctx.translate(px, SURFACE_Y - 14 * ease);
        ctx.rotate(-0.26);
        const pw = 24 * ease;
        const ph = 11;
        ctx.fillStyle = rgbStr(lerpRGB([28, 56, 112], [112, 74, 48], dustBoost * 0.65));
        ctx.fillRect(-pw * 0.5, -ph * 0.5, pw, ph);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1;
        ctx.strokeRect(-pw * 0.5, -ph * 0.5, pw, ph);

        // Solar cell gridlines
        ctx.strokeStyle = 'rgba(186, 230, 253, ' + (0.45 * solarDim).toFixed(2) + ')';
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(-pw * 0.5, 0);
        ctx.lineTo(pw * 0.5, 0);
        ctx.moveTo(0, -ph * 0.5);
        ctx.lineTo(0, ph * 0.5);
        ctx.stroke();

        // Electrostatic dust-cleaning sheen sweeping across panels!
        const sweep = ((this.time * 0.55 + i * 0.4) % 2.4);
        if (sweep < 1.0) {
          const sx = -pw * 0.5 + sweep * pw;
          ctx.fillStyle = 'rgba(125, 211, 252, ' + (0.65 * (1 - Math.abs(sweep - 0.5) * 2)).toFixed(2) + ')';
          ctx.fillRect(sx - 2, -ph * 0.5, 4, ph);
        }
        ctx.restore();
      }

      ctx.restore();
    }

    _drawRodWellAndSabatier(ctx, progress) {
      const ease = easeOutCubic(clamp(progress / 0.6, 0, 1));
      ctx.save();
      ctx.globalAlpha = ease;

      // --- RodWell Drill Tower at x=195, y=300 ---
      const rx = 195;
      const ry = SURFACE_Y;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.scale(1, ease);

      // Derrick A-frame truss
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(-4, -46);
      ctx.lineTo(4, -46);
      ctx.lineTo(13, 0);
      ctx.moveTo(-9, -16);
      ctx.lineTo(9, -16);
      ctx.moveTo(-6, -32);
      ctx.lineTo(6, -32);
      ctx.stroke();

      // Central pump head & rotating indicator
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(-3.5, -42, 7, 42);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-6, -50, 12, 6);

      // Pipe feeding Sabatier plant to the right
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(4, -18);
      ctx.lineTo(28, -18);
      ctx.stroke();
      // Animated cyan pulse dot along feed pipe
      const dotX = 4 + ((this.time * 24) % 24);
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(dotX, -18, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // --- Sabatier Chemical Reactor & Cryogenic O2/CH4 Spherical Tanks (x=220..272) ---
      ctx.save();
      ctx.translate(232, SURFACE_Y);
      ctx.scale(1, ease);

      // Sabatier Catalytic Unit box
      drawRoundedRect(ctx, -12, -32, 24, 32, 4);
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Reactor catalytic window glow
      const rPulse = 0.65 + 0.35 * Math.sin(this.time * 4.2);
      ctx.fillStyle = 'rgba(56, 189, 248, ' + rPulse.toFixed(2) + ')';
      ctx.fillRect(-7, -24, 14, 7);
      ctx.fillStyle = 'rgba(251, 146, 60, ' + (1.1 - rPulse * 0.4).toFixed(2) + ')';
      ctx.fillRect(-7, -14, 14, 5);

      // Spherical Cryogenic Tank 1: O2 (cyan band)
      this._drawCryoTank(ctx, 22, -16, 11, '#38bdf8', 'O₂');
      // Spherical Cryogenic Tank 2: CH4 (orange band)
      this._drawCryoTank(ctx, 43, -15, 10, '#fb923c', 'CH₄');

      // Connecting manifold pipe
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, -16);
      ctx.lineTo(35, -16);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    _drawCryoTank(ctx, x, y, r, accent, label) {
      // Legs
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.6, y + r * 0.6);
      ctx.lineTo(x - r * 0.7, 0);
      ctx.moveTo(x + r * 0.6, y + r * 0.6);
      ctx.lineTo(x + r * 0.7, 0);
      ctx.stroke();

      // Metallic sphere
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 1.5, x, y, r);
      g.addColorStop(0, '#f8fafc');
      g.addColorStop(0.55, '#cbd5e1');
      g.addColorStop(1, '#475569');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      // Color band
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x - r + 1.5, y);
      ctx.lineTo(x + r - 1.5, y);
      ctx.stroke();

      // Tiny crisp label
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 6.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, y - 4.5);
    }

    _drawRover(ctx, progress) {
      const ease = easeOutCubic(clamp((progress - 0.35) / 0.5, 0, 1));
      if (ease <= 0.01) return;
      const rv = this.rover;
      const x = rv.x;
      const y = SURFACE_Y;

      ctx.save();
      ctx.globalAlpha = ease;
      ctx.translate(x, y);
      ctx.scale(rv.dir, 1);

      // Headlight beam at sunset / night / dust storm
      const lightAlpha = Math.max(this.timeState.lightsOn, this.dustIntensity * 0.7);
      if (lightAlpha > 0.15) {
        const beam = ctx.createLinearGradient(12, -13, 68, -4);
        beam.addColorStop(0, 'rgba(254, 249, 195, ' + (0.6 * lightAlpha).toFixed(3) + ')');
        beam.addColorStop(1, 'rgba(254, 249, 195, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(11, -14);
        ctx.lineTo(68, -22);
        ctx.lineTo(68, 2);
        ctx.lineTo(11, -9);
        ctx.closePath();
        ctx.fill();
      }

      // Rocker-bogie suspension struts
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-10, -3);
      ctx.lineTo(-4, -9);
      ctx.lineTo(0, -3);
      ctx.lineTo(5, -9);
      ctx.lineTo(10, -3);
      ctx.stroke();

      // 3 visible wheels (6-wheel rover profile)
      const wheels = [-10, 0, 10];
      for (let i = 0; i < wheels.length; i++) {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(wheels[i], -3.2, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(wheels[i], -3.2, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rover chassis
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(-11, -13, 22, 6);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-10, -11, 6, 3);

      // Mastcam neck & head
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(6, -13);
      ctx.lineTo(8, -21);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(5, -24, 8, 4.5);
      // Camera lens cyan eye
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(12, -21.8, 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    _drawStarshipAndPad(ctx, progress) {
      const padEase = easeOutCubic(clamp(progress / 0.4, 0, 1));
      const sx = 865;
      const padY = SURFACE_Y;

      ctx.save();

      // --- Vitrified Sintered Landing Pad at (865, 300) ---
      ctx.globalAlpha = padEase;
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(sx - 50, padY + 4);
      ctx.lineTo(sx - 44, padY - 2);
      ctx.lineTo(sx + 44, padY - 2);
      ctx.lineTo(sx + 50, padY + 4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#64748b';
      ctx.fillRect(sx - 38, padY - 2, 76, 3);

      // Blinking amber approach beacons on pad corners
      const blink = Math.sin(this.time * 5.2) > 0 ? 1 : 0.25;
      ctx.fillStyle = 'rgba(251, 146, 60, ' + blink + ')';
      ctx.beginPath();
      ctx.arc(sx - 42, padY - 3, 2.3, 0, Math.PI * 2);
      ctx.arc(sx + 42, padY - 3, 2.3, 0, Math.PI * 2);
      ctx.fill();

      // Refueling umbilical tower on right of pad
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx + 34, padY - 2);
      ctx.lineTo(sx + 34, padY - 62 * padEase);
      ctx.lineTo(sx + 39, padY - 62 * padEase);
      ctx.lineTo(sx + 39, padY - 2);
      ctx.stroke();

      // --- Starship Rocket (dramatic propulsive descent!) ---
      const landT = clamp(this.starshipLandingT, 0, 1);
      // Smooth propulsive deceleration (hover-slam!)
      const descEase = 1 - Math.pow(1 - landT, 3.2);
      const altitude = (1 - descEase) * 290;
      const baseY = padY - 3 - altitude;
      const sway = landT < 0.96 ? Math.sin(this.time * 8) * (1 - landT) * 2.5 : 0;
      const tilt = landT < 0.96 ? Math.sin(this.time * 4.5) * (1 - landT) * 0.045 : 0;

      // Billowing landing dust shockwave clouds
      for (let i = 0; i < this.landingDust.length; i++) {
        const d = this.landingDust[i];
        ctx.fillStyle = 'rgba(218, 128, 76, ' + (d.life * 0.48).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw Rocket Body
      ctx.save();
      ctx.translate(sx + sway, baseY);
      ctx.rotate(tilt);

      // Raptor Exhaust Plume & Mach Diamonds during descent!
      if (landT < 0.995) {
        const throttle = landT < 0.85 ? 1 : clamp((1 - landT) / 0.15, 0, 1);
        const plumeLen = Math.max(1, (58 + Math.sin(this.time * 55) * 10) * throttle);
        const plumeOuterR = Math.max(1, plumeLen * 0.85);

        // Outer orange-amber heat glow
        const pg = ctx.createRadialGradient(0, plumeLen * 0.35, Math.min(3, plumeOuterR * 0.4), 0, plumeLen * 0.35, plumeOuterR);
        pg.addColorStop(0, 'rgba(255, 210, 130, ' + (0.75 * throttle).toFixed(2) + ')');
        pg.addColorStop(0.5, 'rgba(249, 115, 22, ' + (0.45 * throttle).toFixed(2) + ')');
        pg.addColorStop(1, 'rgba(249, 115, 22, 0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(0, plumeLen * 0.45, Math.max(0.5, 22 * throttle), Math.max(0.5, plumeLen * 0.75), 0, 0, Math.PI * 2);
        ctx.fill();

        // Inner blue-violet methalox Raptor core cone
        const coreG = ctx.createLinearGradient(0, 0, 0, plumeLen);
        coreG.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
        coreG.addColorStop(0.35, 'rgba(96, 165, 250, 0.88)');
        coreG.addColorStop(0.75, 'rgba(251, 146, 60, 0.75)');
        coreG.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.fillStyle = coreG;
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(10, 0);
        ctx.lineTo(3, plumeLen);
        ctx.lineTo(-3, plumeLen);
        ctx.closePath();
        ctx.fill();

        // Crisp Mach shock diamonds
        ctx.fillStyle = '#ffffff';
        for (let m = 1; m <= 3; m++) {
          const my = m * (plumeLen * 0.24);
          const mr = Math.max(1.5, 4.5 - m * 0.9) * throttle;
          ctx.beginPath();
          ctx.moveTo(0, my - mr * 1.3);
          ctx.lineTo(mr, my);
          ctx.lineTo(0, my + mr * 1.3);
          ctx.lineTo(-mr, my);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Landing legs deployed near touchdown
      const legDeploy = clamp((landT - 0.5) / 0.35, 0, 1);
      if (legDeploy > 0.02) {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-12, -14);
        ctx.lineTo(-12 - 9 * legDeploy, 2);
        ctx.moveTo(12, -14);
        ctx.lineTo(12 + 9 * legDeploy, 2);
        ctx.stroke();
      }

      // Aft delta flaps
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(-13, -38);
      ctx.lineTo(-24, -14);
      ctx.lineTo(-22, -4);
      ctx.lineTo(-13, -4);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(13, -38);
      ctx.lineTo(24, -14);
      ctx.lineTo(22, -4);
      ctx.lineTo(13, -4);
      ctx.closePath();
      ctx.fill();

      // Forward aerodynamic canards
      ctx.beginPath();
      ctx.moveTo(-11, -104);
      ctx.lineTo(-20, -90);
      ctx.lineTo(-12, -88);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(11, -104);
      ctx.lineTo(20, -90);
      ctx.lineTo(12, -88);
      ctx.closePath();
      ctx.fill();

      // Stainless-steel cylindrical hull + ogive nosecone
      const hullG = ctx.createLinearGradient(-13, 0, 13, 0);
      hullG.addColorStop(0, '#475569');
      hullG.addColorStop(0.28, '#e2e8f0');
      hullG.addColorStop(0.55, '#ffffff');
      hullG.addColorStop(0.8, '#94a3b8');
      hullG.addColorStop(1, '#1e293b'); // Dark ceramic heat shield side
      ctx.fillStyle = hullG;

      ctx.beginPath();
      ctx.moveTo(-13, -4);
      ctx.lineTo(-13, -94);
      ctx.quadraticCurveTo(-13, -120, 0, -134);
      ctx.quadraticCurveTo(13, -120, 13, -94);
      ctx.lineTo(13, -4);
      ctx.closePath();
      ctx.fill();

      // Subtle steel weld rings
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
      ctx.lineWidth = 0.8;
      for (let ry = -22; ry >= -86; ry -= 16) {
        ctx.beginPath();
        ctx.moveTo(-13, ry);
        ctx.lineTo(13, ry);
        ctx.stroke();
      }

      // Illuminated crew deck windows near upper nose
      ctx.fillStyle = this.timeState.lightsOn > 0.3 ? '#fef08a' : '#38bdf8';
      ctx.fillRect(-7, -102, 11, 3.5);
      ctx.fillRect(-5, -96, 8, 2.5);

      // Accent stripe
      ctx.fillStyle = '#f97316';
      ctx.fillRect(-13, -72, 26, 2.5);

      // Raptor engine nozzles
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-9, -4, 5, 4);
      ctx.fillRect(-2.5, -4, 5, 4);
      ctx.fillRect(4, -4, 5, 4);

      // Gentle cryogenic LOX vapor venting once landed
      if (landT >= 0.98) {
        for (let v = 0; v < 3; v++) {
          const vt = (this.time * 0.7 + v * 0.33) % 1;
          ctx.fillStyle = 'rgba(224, 242, 254, ' + ((1 - vt) * 0.36).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(-14 - vt * 18, -56 - vt * 8, 2.5 + vt * 5, 0, Math.PI * 2);
          ctx.fill();
        }
        // Connect umbilical arm
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(13, -52);
        ctx.lineTo(34, -52);
        ctx.stroke();
      }

      ctx.restore();
      ctx.restore();
    }

    // ==================== 8. PERIOD 5 SURFACE IRON SMELTER ====================

    _drawIronSmelter(ctx, progress) {
      const ease = easeOutCubic(clamp(progress / 0.55, 0, 1));
      const sx = 316;
      const sy = SURFACE_Y;

      ctx.save();
      ctx.globalAlpha = ease;
      ctx.translate(sx, sy);
      ctx.scale(1, ease);

      // Furnace base housing
      drawRoundedRect(ctx, -20, -24, 40, 24, 4);
      ctx.fillStyle = '#334155';
      ctx.fill();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Smelter exhaust stack & radiator fins
      ctx.fillStyle = '#475569';
      ctx.fillRect(8, -42, 8, 18);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(6, -38, 12, 2);
      ctx.fillRect(6, -33, 12, 2);

      // Glowing molten iron-oxide viewport
      const glow = 0.7 + 0.3 * Math.sin(this.time * 4.5);
      const fg = ctx.createRadialGradient(-4, -12, 2, -4, -12, 18);
      fg.addColorStop(0, 'rgba(255, 237, 160, ' + glow.toFixed(2) + ')');
      fg.addColorStop(0.5, 'rgba(249, 115, 22, 0.75)');
      fg.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(-4, -12, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fb923c';
      drawRoundedRect(ctx, -12, -16, 15, 8, 2);
      ctx.fill();

      // Subtle rising heat vapor puffs
      for (let i = 0; i < 3; i++) {
        const vt = (this.time * 0.65 + i * 0.33) % 1;
        ctx.fillStyle = 'rgba(254, 215, 170, ' + ((1 - vt) * 0.32).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(12 + Math.sin(vt * 5) * 3, -44 - vt * 22, 2.5 + vt * 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // ==================== 9. PERIOD 3: 3D-PRINTED HABITAT + GANTRY ARM ====================

    _drawHabitat3D(ctx, progress) {
      const hx = 430;
      const hy = SURFACE_Y;
      const rx = 58;
      const ry = 76;

      // Phase A (0..0.22): Vectran inflatable core expands
      const inflate = easeOutCubic(clamp(progress / 0.22, 0, 1));
      // Phase B (0.16..0.93): 3D-printed Martian regolith shell grows layer-by-layer!
      const printRatio = clamp((progress - 0.16) / 0.77, 0, 1);

      ctx.save();

      // 1. Pressurized Vectran/Kevlar Inflatable Core
      if (inflate > 0.01) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(hx, hy, 48 * inflate, 64 * inflate, 0, Math.PI, 0);
        ctx.closePath();
        const vg = ctx.createLinearGradient(hx - 48, hy - 64, hx + 48, hy);
        vg.addColorStop(0, '#cbd5e1');
        vg.addColorStop(0.45, '#f8fafc');
        vg.addColorStop(1, '#64748b');
        ctx.fillStyle = vg;
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Inflatable Kevlar vertical ribs
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
        for (let r = -28; r <= 28; r += 14) {
          ctx.beginPath();
          ctx.ellipse(hx, hy, Math.abs(r) * inflate + 2, 64 * inflate, 0, Math.PI, 0);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Thick Layered 3D-Printed Martian Regolith Radiation Shell
      if (printRatio > 0.01) {
        const printedTopY = hy - printRatio * ry;
        ctx.save();
        // Clip to dome arch AND below active print layer height
        ctx.beginPath();
        ctx.rect(hx - rx - 4, printedTopY, rx * 2 + 8, hy - printedTopY + 2);
        ctx.clip();

        ctx.beginPath();
        ctx.ellipse(hx, hy, rx, ry, 0, Math.PI, 0);
        ctx.closePath();
        const sg = ctx.createLinearGradient(hx - rx, hy - ry, hx + rx, hy);
        sg.addColorStop(0, '#c66d48');
        sg.addColorStop(0.42, '#a75032');
        sg.addColorStop(1, '#682c1c');
        ctx.fillStyle = sg;
        ctx.fill();

        // Horizontal 3D-printed sintered regolith layer grooves
        ctx.strokeStyle = 'rgba(255, 192, 148, 0.28)';
        ctx.lineWidth = 1.2;
        for (let ly = hy - 4; ly >= printedTopY; ly -= 5.2) {
          ctx.beginPath();
          ctx.moveTo(hx - rx, ly);
          ctx.lineTo(hx + rx, ly);
          ctx.stroke();
        }

        // Recessed armored glowing viewport windows
        const winGlow = 0.55 + this.timeState.lightsOn * 0.45;
        const winColor = 'rgba(254, 240, 138, ' + winGlow.toFixed(2) + ')';
        const windows = [
          { x: hx - 24, y: hy - 34, w: 14, h: 10 },
          { x: hx, y: hy - 46, w: 16, h: 11 },
          { x: hx + 24, y: hy - 34, w: 14, h: 10 }
        ];
        for (let i = 0; i < windows.length; i++) {
          const w = windows[i];
          if (w.y < printedTopY + 5) continue;
          drawRoundedRect(ctx, w.x - w.w / 2 - 2, w.y - w.h / 2 - 2, w.w + 4, w.h + 4, 4);
          ctx.fillStyle = '#334155';
          ctx.fill();
          drawRoundedRect(ctx, w.x - w.w / 2, w.y - w.h / 2, w.w, w.h, 3);
          ctx.fillStyle = winColor;
          ctx.fill();
        }

        // Pressurized airlock front hatch
        drawRoundedRect(ctx, hx - 11, hy - 22, 22, 22, 5);
        ctx.fillStyle = '#334155';
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(hx, hy - 12, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // Dome outer contour
        if (printRatio > 0.95) {
          ctx.strokeStyle = 'rgba(244, 162, 118, 0.45)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.ellipse(hx, hy, rx, ry, 0, Math.PI, 0);
          ctx.stroke();

          // Rooftop comms antenna & red safety beacon
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(hx, hy - ry);
          ctx.lineTo(hx, hy - ry - 16);
          ctx.stroke();
          ctx.fillStyle = Math.sin(this.time * 4) > 0 ? '#ef4444' : '#7f1d1d';
          ctx.beginPath();
          ctx.arc(hx, hy - ry - 17, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Articulated Robotic 3D-Printing Gantry Arm (actively firing laser/microwave beam!)
      const gantryAlpha = progress < 0.94 ? easeOutCubic(clamp(progress / 0.14, 0, 1)) : clamp((1 - progress) / 0.06, 0, 1);
      if (gantryAlpha > 0.02) {
        const activeY = hy - printRatio * ry;
        const halfSpan = rx * Math.sqrt(Math.max(0.05, 1 - Math.pow(printRatio * 0.95, 2)));
        const nozzleX = hx + Math.sin(this.time * 5.2) * halfSpan;
        const nozzleY = activeY - 12;

        ctx.save();
        ctx.globalAlpha = gantryAlpha;

        // Heavy robotic base crawler on left of habitat
        const baseX = hx - rx - 18;
        ctx.fillStyle = '#475569';
        drawRoundedRect(ctx, baseX - 10, hy - 14, 20, 14, 3);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(baseX - 8, hy - 11, 16, 4);

        // Articulated 2-segment crane arm reaching over the dome
        const elbowX = lerp(baseX, nozzleX, 0.42) - 10;
        const elbowY = Math.min(hy - 58, nozzleY - 34);
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(baseX, hy - 12);
        ctx.lineTo(elbowX, elbowY);
        ctx.lineTo(nozzleX, nozzleY);
        ctx.stroke();

        // Robotic joints
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(baseX, hy - 12, 4, 0, Math.PI * 2);
        ctx.arc(elbowX, elbowY, 3.8, 0, Math.PI * 2);
        ctx.arc(nozzleX, nozzleY, 3.2, 0, Math.PI * 2);
        ctx.fill();

        // Glowing microwave/laser sintering beam + molten regolith hot-spot!
        if (printRatio > 0.01 && printRatio < 0.99) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(nozzleX, nozzleY + 2);
          ctx.lineTo(nozzleX, activeY);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(nozzleX, nozzleY + 2);
          ctx.lineTo(nozzleX, activeY);
          ctx.stroke();

          // Molten orange-white sintering puddle glow
          const mg = ctx.createRadialGradient(nozzleX, activeY, 1, nozzleX, activeY, 15);
          mg.addColorStop(0, '#ffffff');
          mg.addColorStop(0.35, 'rgba(251, 146, 60, 0.95)');
          mg.addColorStop(1, 'rgba(239, 68, 68, 0)');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.arc(nozzleX, activeY, 15, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. Flying 3D-printing physics sparks
      for (let i = 0; i < this.printSparks.length; i++) {
        const sp = this.printSparks[i];
        ctx.fillStyle = sp.life > 0.35 ? '#fef08a' : '#fb923c';
        ctx.globalAlpha = clamp(sp.life * 1.4, 0, 1);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.restore();
    }

    // ==================== 10. PERIOD 4: BIODOME, AIRLOCK TUNNEL & ASTRONAUTS ====================

    _drawBiodomeAndTunnel(ctx, progress) {
      const tunnelEase = easeOutCubic(clamp(progress / 0.35, 0, 1));
      const domeEase = easeOutCubic(clamp((progress - 0.15) / 0.7, 0, 1));
      const plantEase = easeOutCubic(clamp((progress - 0.45) / 0.55, 0, 1));

      const bx = 635;
      const by = SURFACE_Y;
      const br = 64 * domeEase;

      ctx.save();

      // 1. Pressurized Airlock Tunnel connecting habitat_3d (484) to biodome (574)
      if (tunnelEase > 0.01) {
        const tx = 484;
        const tw = 90 * tunnelEase;
        const ty = SURFACE_Y - 17;
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(tx, ty, tw, 15);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(tx, ty + 12, tw, 3);
        // Corrugated expansion rings
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.2;
        for (let rx = tx + 8; rx < tx + tw - 4; rx += 10) {
          ctx.beginPath();
          ctx.moveTo(rx, ty);
          ctx.lineTo(rx, ty + 15);
          ctx.stroke();
        }
        // Tiny glowing tunnel portholes
        ctx.fillStyle = this.timeState.lightsOn > 0.3 ? '#fef08a' : '#7dd3fc';
        for (let px = tx + 13; px < tx + tw - 8; px += 20) {
          ctx.beginPath();
          ctx.arc(px, ty + 6.5, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (domeEase <= 0.01) {
        ctx.restore();
        return;
      }

      // 2. Biodome Interior (calm & glowing even in dust storms / night!)
      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, by, br, Math.PI, 0);
      ctx.closePath();

      // Interior microclimate sky & grow-light ambience
      const ledPower = clamp(Math.max(this.timeState.lightsOn, this.dustIntensity * 0.85), 0.18, 1);
      const ig = ctx.createRadialGradient(bx, by - br * 0.45, Math.min(6, br * 0.4), bx, by - br * 0.2, Math.max(1, br));
      if (ledPower > 0.45) {
        ig.addColorStop(0, 'rgba(232, 121, 249, ' + (0.42 * ledPower).toFixed(3) + ')');
        ig.addColorStop(0.55, 'rgba(16, 185, 129, ' + (0.34 * ledPower).toFixed(3) + ')');
        ig.addColorStop(1, 'rgba(15, 23, 42, 0.72)');
      } else {
        ig.addColorStop(0, 'rgba(186, 244, 255, 0.32)');
        ig.addColorStop(0.65, 'rgba(52, 211, 153, 0.22)');
        ig.addColorStop(1, 'rgba(14, 116, 144, 0.35)');
      }
      ctx.fillStyle = ig;
      ctx.fill();

      ctx.clip();

      // Hydroponic trays & lush swaying plants
      if (plantEase > 0.02) {
        // Raised white hydroponic planter benches
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(bx - 52, by - 9, 104, 9);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(bx - 42, by - 26, 84, 4);

        // Magenta / emerald LED grow-light bar under dome arch
        if (ledPower > 0.25 && br > 10) {
          ctx.strokeStyle = 'rgba(240, 171, 252, ' + (0.85 * ledPower).toFixed(2) + ')';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(bx, by, br - 9, Math.PI + 0.35, -0.35);
          ctx.stroke();
        }

        // Swaying hydroponic leafy plants (2 tiers)
        const drawLeafCluster = (px, py, scale, hueShift) => {
          const sway = Math.sin(this.time * 2.2 + px * 0.12) * 2.5;
          const h = 15 * scale * plantEase;
          ctx.fillStyle = hueShift ? '#10b981' : '#22c55e';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.quadraticCurveTo(px - 6 * scale + sway, py - h * 0.65, px + sway, py - h);
          ctx.quadraticCurveTo(px + 6 * scale + sway, py - h * 0.65, px, py);
          ctx.fill();

          ctx.fillStyle = '#4ade80';
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.quadraticCurveTo(px - 9 * scale + sway * 0.6, py - h * 0.4, px - 5 * scale + sway, py - h * 0.72);
          ctx.quadraticCurveTo(px - 1, py - h * 0.35, px, py);
          ctx.fill();
        };

        for (let px = bx - 44; px <= bx + 44; px += 11) {
          drawLeafCluster(px, by - 9, 1.0, (px % 22 === 0));
        }
        for (let px = bx - 33; px <= bx + 33; px += 13) {
          drawLeafCluster(px, by - 26, 0.85, (px % 26 === 0));
        }

        // Rising glowing O2 bubbles
        ctx.fillStyle = '#a7f3d0';
        for (let i = 0; i < this.o2Bubbles.length; i++) {
          const b = this.o2Bubbles[i];
          const ox = b.x + Math.sin(this.time * 2.5 + b.phase) * 3;
          ctx.globalAlpha = 0.72 * plantEase;
          ctx.beginPath();
          ctx.arc(ox, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      ctx.restore(); // end biodome clip

      // 3. Geodesic Aerogel Struts & Glass Specular Sheen
      ctx.save();
      ctx.strokeStyle = 'rgba(203, 213, 225, 0.78)';
      ctx.lineWidth = 1.4;
      // Outer dome arch
      ctx.beginPath();
      ctx.arc(bx, by, br, Math.PI, 0);
      ctx.stroke();

      // Horizontal geodesic rings
      const rings = [0.33, 0.66];
      for (let i = 0; i < rings.length; i++) {
        const ry = by - br * rings[i];
        const halfW = Math.sqrt(Math.max(0, br * br - Math.pow(br * rings[i], 2)));
        ctx.beginPath();
        ctx.moveTo(bx - halfW, ry);
        ctx.lineTo(bx + halfW, ry);
        ctx.stroke();
      }
      // Curved meridian struts
      for (let m = -2; m <= 2; m++) {
        ctx.beginPath();
        ctx.ellipse(bx, by, Math.abs(m) * br * 0.34 + 0.5, br, 0, Math.PI, 0);
        ctx.stroke();
      }

      // Glossy glass reflection arc
      if (br > 5) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(bx, by, br - 4, Math.PI + 0.25, Math.PI + 1.05);
        ctx.stroke();
      }

      // Base foundation collar
      ctx.fillStyle = '#475569';
      ctx.fillRect(bx - br - 3, by - 4, (br + 3) * 2, 5);
      ctx.restore();

      ctx.restore();
    }

    _drawAstronauts(ctx, progress) {
      const ease = easeOutCubic(clamp((progress - 0.3) / 0.4, 0, 1));
      if (ease <= 0.01) return;
      // In Period 6 inside the crater dome, astronauts switch to normal strolling citizens; keep 1 astronaut outside near Starship!
      const count = this.period >= 6 ? 1 : this.astronauts.length;

      ctx.save();
      ctx.globalAlpha = ease;
      for (let i = 0; i < count; i++) {
        const a = this.astronauts[this.period >= 6 ? 1 : i];
        const x = this.period >= 6 ? 832 + Math.sin(this.time * 0.5) * 14 : a.x;
        const y = SURFACE_Y;
        const stride = Math.sin(a.phase) * 3.2;
        const bob = Math.abs(Math.cos(a.phase)) * 1.4;

        ctx.save();
        ctx.translate(x, y - bob);
        ctx.scale(a.dir, 1);

        // PLSS life-support backpack
        ctx.fillStyle = '#cbd5e1';
        drawRoundedRect(ctx, -5.5, -14.5, 4.5, 7.5, 1.2);
        ctx.fill();

        // Articulated legs
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-1, -7);
        ctx.lineTo(-1 + stride, 0);
        ctx.moveTo(1, -7);
        ctx.lineTo(1 - stride, 0);
        ctx.stroke();

        // White spacesuit torso
        ctx.fillStyle = '#f8fafc';
        drawRoundedRect(ctx, -3.2, -15, 6.4, 8.5, 2);
        ctx.fill();
        ctx.fillStyle = '#f97316';
        ctx.fillRect(-2.6, -12, 5.2, 2);

        // Articulated arm swinging
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(0, -13);
        ctx.lineTo(stride * 0.8 + 2, -8.5);
        ctx.stroke();

        // Helmet & reflective gold visor
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, -18.5, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.ellipse(1.5, -18.5, 2.2, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
      ctx.restore();
    }

    // ==================== 11. PERIOD 6: PARATERRAFORMING CRATER DOME ====================

    _clipCraterDome(ctx, scale) {
      const cx = 540;
      const rx = 280 * scale;
      const ry = 215 * scale;
      ctx.beginPath();
      ctx.ellipse(cx, SURFACE_Y, rx, ry, 0, Math.PI, 0);
      ctx.closePath();
    }

    _drawCraterDomeInteriorBack(ctx, progress) {
      const domeEase = easeOutCubic(clamp(progress / 0.55, 0, 1));
      const skyFill = easeInOutCubic(clamp((progress - 0.35) / 0.65, 0, 1));
      const towerEase = easeOutCubic(clamp((progress - 0.25) / 0.65, 0, 1));

      if (domeEase <= 0.01) return;

      ctx.save();
      this._clipCraterDome(ctx, domeEase);
      ctx.clip();

      // 1. Breathable Earth-like blue microclimate sky inside the Crater Dome!
      const isNight = this.timeState.lightsOn;
      const skyG = ctx.createLinearGradient(0, 85, 0, SURFACE_Y);
      const topC = lerpRGB([56, 152, 232], [14, 34, 72], isNight * 0.85);
      const midC = lerpRGB([125, 206, 250], [26, 60, 110], isNight * 0.82);
      const botC = lerpRGB([212, 242, 255], [44, 78, 128], isNight * 0.78);
      skyG.addColorStop(0, rgbStr(topC, 0.88 * skyFill));
      skyG.addColorStop(0.55, rgbStr(midC, 0.86 * skyFill));
      skyG.addColorStop(1, rgbStr(botC, 0.9 * skyFill));
      ctx.fillStyle = skyG;
      ctx.fillRect(260, 85, 560, 216);

      // 2. Soft sunlit interior clouds
      if (skyFill > 0.25) {
        ctx.fillStyle = rgbStr(lerpRGB([255, 255, 255], [148, 178, 220], isNight * 0.75), 0.72 * skyFill);
        for (let i = 0; i < this.domeClouds.length; i++) {
          const cl = this.domeClouds[i];
          ctx.beginPath();
          ctx.arc(cl.x, cl.y, 13 * cl.s, 0, Math.PI * 2);
          ctx.arc(cl.x + 14 * cl.s, cl.y - 4 * cl.s, 16 * cl.s, 0, Math.PI * 2);
          ctx.arc(cl.x + 29 * cl.s, cl.y, 12 * cl.s, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Tall sleek white futuristic arcology towers rising inside the dome
      if (towerEase > 0.02) {
        for (let i = 0; i < this.craterTowers.length; i++) {
          const t = this.craterTowers[i];
          const th = t.h * towerEase;
          const ty = SURFACE_Y - th;

          // Sleek white-silver tapering tower silhouette
          const tg = ctx.createLinearGradient(t.x, ty, t.x + t.w, ty);
          tg.addColorStop(0, rgbStr(lerpRGB([248, 250, 252], [115, 138, 170], isNight * 0.65)));
          tg.addColorStop(0.55, rgbStr(lerpRGB([226, 232, 240], [82, 104, 138], isNight * 0.65)));
          tg.addColorStop(1, rgbStr(lerpRGB([148, 163, 184], [48, 66, 98], isNight * 0.65)));
          ctx.fillStyle = tg;

          ctx.beginPath();
          ctx.moveTo(t.x, SURFACE_Y);
          if (t.curved) {
            ctx.quadraticCurveTo(t.x + 2, ty + th * 0.3, t.x + 5, ty);
            ctx.lineTo(t.x + t.w - 5, ty);
            ctx.quadraticCurveTo(t.x + t.w - 2, ty + th * 0.3, t.x + t.w, SURFACE_Y);
          } else {
            ctx.lineTo(t.x + 3, ty);
            ctx.lineTo(t.x + t.w - 3, ty);
            ctx.lineTo(t.x + t.w, SURFACE_Y);
          }
          ctx.closePath();
          ctx.fill();

          // Glowing cyan/warm glass curtain strips
          const winCol = isNight > 0.45 ? 'rgba(254, 240, 138, 0.85)' : 'rgba(56, 189, 248, 0.72)';
          ctx.fillStyle = winCol;
          for (let wy = ty + 8; wy < SURFACE_Y - 12; wy += 9) {
            ctx.fillRect(t.x + 6, wy, t.w - 12, 3.2);
          }

          // Sky-garden green balcony terrace
          ctx.fillStyle = '#22c55e';
          ctx.fillRect(t.x + 5, ty + th * 0.42, t.w - 10, 3);

          // Spire needle + blinking aviation beacon
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(t.x + t.w * 0.5, ty);
          ctx.lineTo(t.x + t.w * 0.5, ty - t.spire * towerEase);
          ctx.stroke();

          if (towerEase > 0.8) {
            ctx.fillStyle = Math.sin(this.time * 3.5 + i) > 0 ? '#38bdf8' : '#0284c7';
            ctx.beginPath();
            ctx.arc(t.x + t.w * 0.5, ty - t.spire * towerEase, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 4. Tiny soaring birds & floating O2 motes inside canopy
      if (skyFill > 0.45) {
        ctx.strokeStyle = isNight > 0.6 ? '#cbd5e1' : '#1e3a5f';
        ctx.lineWidth = 1.3;
        for (let i = 0; i < this.domeBirds.length; i++) {
          const b = this.domeBirds[i];
          const flap = Math.sin(b.phase) * 3;
          ctx.beginPath();
          ctx.moveTo(b.x - 4, b.y + flap);
          ctx.quadraticCurveTo(b.x - 1.5, b.y - 2, b.x, b.y);
          ctx.quadraticCurveTo(b.x + 1.5, b.y - 2, b.x + 4, b.y + flap);
          ctx.stroke();
        }

        ctx.fillStyle = '#e0f2fe';
        for (let i = 0; i < this.domeMotes.length; i++) {
          const mt = this.domeMotes[i];
          ctx.globalAlpha = (0.35 + 0.35 * Math.sin(this.time * 2 + mt.phase)) * skyFill;
          ctx.beginPath();
          ctx.arc(mt.x + Math.sin(this.time + mt.phase) * 4, mt.y, mt.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    _drawCraterDomeForegroundAndShell(ctx, progress) {
      const domeEase = easeOutCubic(clamp(progress / 0.55, 0, 1));
      const ecoEase = easeOutCubic(clamp((progress - 0.4) / 0.6, 0, 1));

      if (domeEase <= 0.01) return;

      const cx = 540;
      const rx = 280 * domeEase;
      const ry = 215 * domeEase;

      ctx.save();

      // 1. Verdant green park strip & sparkling reflective blue lake at ground level inside dome
      if (ecoEase > 0.02) {
        // Lush green park grass rim
        ctx.fillStyle = 'rgba(34, 197, 94, ' + (0.85 * ecoEase).toFixed(2) + ')';
        ctx.beginPath();
        ctx.ellipse(540, SURFACE_Y + 1, 266 * ecoEase, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Sparkling Reflective Blue Lake (x: 492..588, y: 297..307)
        const lakeW = 54 * ecoEase;
        const lg = ctx.createLinearGradient(540 - lakeW, SURFACE_Y - 2, 540 + lakeW, SURFACE_Y + 8);
        lg.addColorStop(0, '#0284c7');
        lg.addColorStop(0.5, '#38bdf8');
        lg.addColorStop(1, '#0369a1');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.ellipse(540, SURFACE_Y + 1, lakeW, 6.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // Animated water sparkles on lake
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.lineWidth = 1;
        for (let s = -2; s <= 2; s++) {
          const sx = 540 + s * 16 + Math.sin(this.time * 2.4 + s * 1.7) * 5;
          ctx.beginPath();
          ctx.moveTo(sx - 5, SURFACE_Y + 1 + (s % 2));
          ctx.lineTo(sx + 5, SURFACE_Y + 1 + (s % 2));
          ctx.stroke();
        }

        // Swaying green trees lining the crater metropolis
        for (let i = 0; i < this.craterTrees.length; i++) {
          const tr = this.craterTrees[i];
          const ts = tr.s * ecoEase;
          const sway = Math.sin(this.time * 1.8 + tr.x * 0.05) * 1.8;
          // Trunk
          ctx.fillStyle = '#78350f';
          ctx.fillRect(tr.x - 1.5 * ts, SURFACE_Y - 12 * ts, 3 * ts, 12 * ts);
          // Foliage crown
          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.arc(tr.x + sway, SURFACE_Y - 16 * ts, 8.5 * ts, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.arc(tr.x - 3 * ts + sway, SURFACE_Y - 18 * ts, 6 * ts, 0, Math.PI * 2);
          ctx.arc(tr.x + 4 * ts + sway, SURFACE_Y - 15 * ts, 5.5 * ts, 0, Math.PI * 2);
          ctx.fill();
        }

        // Tiny citizens strolling indoors (no spacesuits!)
        for (let i = 0; i < this.domeCitizens.length; i++) {
          const c = this.domeCitizens[i];
          const bob = Math.abs(Math.sin(c.phase)) * 1.1;
          ctx.fillStyle = c.color;
          ctx.fillRect(c.x - 1.3, SURFACE_Y - 6.5 - bob, 2.6, 5);
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.arc(c.x, SURFACE_Y - 8 - bob, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2. Monumental Transparent Geodesic Paraterraforming Dome Shell (x=260..820, apex y=85)
      // Translucent glass edge tint
      this._clipCraterDome(ctx, domeEase);
      const shellG = ctx.createRadialGradient(cx, SURFACE_Y - ry * 0.25, ry * 0.55, cx, SURFACE_Y, rx);
      shellG.addColorStop(0, 'rgba(255, 255, 255, 0)');
      shellG.addColorStop(0.84, 'rgba(186, 230, 253, 0.08)');
      shellG.addColorStop(1, 'rgba(125, 211, 252, 0.34)');
      ctx.fillStyle = shellG;
      ctx.fill();

      // Geodesic structural meridian ribs
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.44)';
      ctx.lineWidth = 1.25;
      for (let m = -3; m <= 3; m++) {
        ctx.beginPath();
        ctx.ellipse(cx, SURFACE_Y, Math.abs(m) * (rx / 3.4) + 1, ry, 0, Math.PI, 0);
        ctx.stroke();
      }

      // Geodesic horizontal latitude rings
      const latLevels = [0.28, 0.54, 0.78];
      for (let i = 0; i < latLevels.length; i++) {
        const y = SURFACE_Y - ry * latLevels[i];
        const halfW = rx * Math.sqrt(Math.max(0, 1 - latLevels[i] * latLevels[i]));
        ctx.beginPath();
        ctx.moveTo(cx - halfW, y);
        ctx.lineTo(cx + halfW, y);
        ctx.stroke();
      }

      // Outer luminous geodesic rim arch
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.82)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(cx, SURFACE_Y, rx, ry, 0, Math.PI, 0);
      ctx.stroke();

      // Specular glass highlight arc along upper left curve
      if (rx > 6 && ry > 6) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(cx, SURFACE_Y, rx - 5, ry - 5, 0, Math.PI + 0.22, Math.PI + 0.95);
        ctx.stroke();
      }

      // Reinforced crater rim anchor foundations at x=260 and x=820
      ctx.fillStyle = '#475569';
      ctx.fillRect(cx - rx - 8, SURFACE_Y - 8, 16, 10);
      ctx.fillRect(cx + rx - 8, SURFACE_Y - 8, 16, 10);

      ctx.restore();
    }

    // ==================== 12. DUST STORM (EXTERIOR ONLY!) ====================

    _drawDustStorm(ctx, intensity, bleedL, bleedR, bleedT) {
      ctx.save();

      // Atmospheric dusty amber veil over sky & exterior surface
      // Carve out calm clarity inside Period 6 Crater Dome or Period 4 Biodome using even-odd clip?
      // Even cleaner: draw exterior veil clipped to OUTSIDE the domes & above bedrock!
      ctx.beginPath();
      ctx.rect(bleedL, bleedT, bleedR - bleedL, SURFACE_Y - bleedT + 38);

      // Cut out calm interior of Crater Dome (Period 6) or Biodome (Period 4-5)
      if (this.stageProgress[6] > 0.6) {
        ctx.ellipse(540, SURFACE_Y, 276 * this.stageProgress[6], 211 * this.stageProgress[6], 0, 0, Math.PI, true);
      } else if (this.stageProgress[4] > 0.6) {
        ctx.arc(635, SURFACE_Y, 61 * this.stageProgress[4], 0, Math.PI, true);
      }

      ctx.save();
      ctx.clip('evenodd');

      // Swirling Martian ochre haze
      const hazeG = ctx.createLinearGradient(0, bleedT, 0, SURFACE_Y + 30);
      hazeG.addColorStop(0, 'rgba(166, 78, 36, ' + (0.32 * intensity).toFixed(3) + ')');
      hazeG.addColorStop(0.65, 'rgba(214, 114, 54, ' + (0.48 * intensity).toFixed(3) + ')');
      hazeG.addColorStop(1, 'rgba(182, 82, 34, ' + (0.42 * intensity).toFixed(3) + ')');
      ctx.fillStyle = hazeG;
      ctx.fillRect(bleedL, bleedT, bleedR - bleedL, SURFACE_Y - bleedT + 38);

      // Rolling dust cloud billows
      for (let i = 0; i < this.dustClouds.length; i++) {
        const c = this.dustClouds[i];
        const cg = ctx.createRadialGradient(c.x, c.y, 10, c.x, c.y, c.rx);
        cg.addColorStop(0, 'rgba(232, 140, 78, ' + (c.alpha * intensity).toFixed(3) + ')');
        cg.addColorStop(1, 'rgba(232, 140, 78, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, c.rx, c.ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fast blowing wind streaks & sand grains
      ctx.lineCap = 'round';
      for (let i = 0; i < this.dustParticles.length; i++) {
        const p = this.dustParticles[i];
        ctx.strokeStyle = p.layer === 1
          ? 'rgba(255, 206, 158, ' + (p.alpha * intensity).toFixed(3) + ')'
          : 'rgba(217, 119, 54, ' + (p.alpha * intensity).toFixed(3) + ')';
        ctx.lineWidth = p.layer === 1 ? 1.8 : 1.1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.len, p.y - p.yDrift * 0.08);
        ctx.stroke();
      }

      ctx.restore(); // end evenodd exterior clip

      // Subtle light blowing wisps passing in front of dome glass (very translucent so interior stays clear!)
      ctx.strokeStyle = 'rgba(246, 174, 118, ' + (0.14 * intensity).toFixed(3) + ')';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 16; i++) {
        const p = this.dustParticles[i * 5];
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.len * 0.8, p.y - 2);
        ctx.stroke();
      }

      ctx.restore();
    }

    // ==================== 13. GEOLOGICAL DEPTH SCALE ====================

    _drawGeologicalScale(ctx) {
      ctx.save();
      ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const ticks = [
        { y: SURFACE_Y, lbl: '0m' },
        { y: 375, lbl: '-10m' },
        { y: 450, lbl: '-20m' },
        { y: 525, lbl: '-30m' }
      ];
      for (let i = 0; i < ticks.length; i++) {
        const t = ticks[i];
        ctx.fillStyle = this.xrayIntensity > 0.3 ? 'rgba(125, 211, 252, 0.85)' : 'rgba(255, 224, 198, 0.5)';
        ctx.fillRect(LOGICAL_W - 10, t.y, 8, 1);
        ctx.fillText(t.lbl, LOGICAL_W - 14, t.y);
      }
      ctx.restore();
    }

    // ==================== 14. INTERACTIVE HOTSPOTS ====================

    _drawHotspots(ctx) {
      const active = this._getActiveHotspots();
      if (!active.length) return;

      ctx.save();
      ctx.font = '600 11px system-ui, -apple-system, sans-serif';

      // Pre-compute label boxes with smart offset & non-overlapping nudge pass
      const placedBoxes = [];
      const entries = [];

      for (let i = 0; i < active.length; i++) {
        const h = active[i];
        const isHovered = h.id === this.hoveredHotspotId;
        const isSelected = h.id === this.selectedHotspotId;
        const label = h.label || h.id;
        const textW = ctx.measureText(label).width;
        const pillW = textW + 16;
        const pillH = 20;

        // Smart default vertical offset (staggered slightly for adjacent surface elements)
        let dy = -26;
        if (h.id === 'kilopower') dy = -48;
        else if (h.id === 'rodwell_sabatier') dy = -30;
        else if (h.id === 'crater_dome') dy = -24;
        else if (h.id === 'ice_glacier' || h.id === 'lava_tube') dy = 24;

        let lx = clamp(h.x - pillW * 0.5, 10, LOGICAL_W - pillW - 10);
        let ly = clamp(h.y + dy - pillH * 0.5, 10, LOGICAL_H - pillH - 10);

        // Collision avoidance against previously placed pills
        for (let attempt = 0; attempt < 4; attempt++) {
          let collided = false;
          for (let j = 0; j < placedBoxes.length; j++) {
            const b = placedBoxes[j];
            if (lx < b.x + b.w + 4 && lx + pillW + 4 > b.x && ly < b.y + b.h + 4 && ly + pillH + 4 > b.y) {
              collided = true;
              ly = b.y - pillH - 5;
              if (ly < 10) ly = b.y + b.h + 5;
              break;
            }
          }
          if (!collided) break;
        }

        placedBoxes.push({ x: lx, y: ly, w: pillW, h: pillH });
        entries.push({ h, isHovered, isSelected, label, lx, ly, pillW, pillH });
      }

      // Draw radar rings first, then labels (focused label on top)
      for (let i = 0; i < entries.length; i++) {
        const { h, isHovered, isSelected } = entries[i];
        const focus = isHovered || isSelected;
        const pulse = (this.time * 0.9 + i * 0.27) % 1;
        const accent = isSelected ? '#38bdf8' : isHovered ? '#fde047' : '#fb923c';

        // Expanding sonar pulse ring
        const ringR = 8 + pulse * (focus ? 24 : 17);
        ctx.strokeStyle = accent;
        ctx.globalAlpha = (1 - pulse) * (focus ? 0.92 : 0.65);
        ctx.lineWidth = focus ? 2.2 : 1.5;
        ctx.beginPath();
        ctx.arc(h.x, h.y, ringR, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp static target ring
        ctx.globalAlpha = focus ? 0.95 : 0.72;
        ctx.lineWidth = focus ? 2 : 1.3;
        ctx.beginPath();
        ctx.arc(h.x, h.y, focus ? 12 : 8.5, 0, Math.PI * 2);
        ctx.stroke();

        // Corner targeting brackets on hover/select
        if (focus) {
          const br = 17;
          ctx.strokeStyle = isSelected ? '#7dd3fc' : '#fef08a';
          ctx.lineWidth = 2;
          for (let q = 0; q < 4; q++) {
            const ang = q * Math.PI * 0.5 + Math.PI * 0.25;
            ctx.beginPath();
            ctx.arc(h.x, h.y, br, ang - 0.25, ang + 0.25);
            ctx.stroke();
          }
        }

        // Luminous center beacon dot
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(h.x, h.y, focus ? 4.2 : 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(h.x, h.y, focus ? 2.5 : 1.9, 0, Math.PI * 2);
        ctx.fill();
      }

      // Draw clean pill labels (focused ones drawn last so always topmost)
      entries.sort(function (a, b) {
        return (a.isHovered || a.isSelected ? 1 : 0) - (b.isHovered || b.isSelected ? 1 : 0);
      });

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < entries.length; i++) {
        const { isHovered, isSelected, label, lx, ly, pillW, pillH } = entries[i];
        const focus = isHovered || isSelected;

        drawRoundedRect(ctx, lx, ly, pillW, pillH, 10);
        ctx.fillStyle = isSelected
          ? 'rgba(14, 116, 144, 0.94)'
          : isHovered
            ? 'rgba(180, 83, 9, 0.94)'
            : 'rgba(10, 15, 28, 0.74)';
        ctx.fill();

        ctx.strokeStyle = isSelected
          ? '#7dd3fc'
          : isHovered
            ? '#fde047'
            : 'rgba(251, 146, 60, 0.52)';
        ctx.lineWidth = focus ? 1.5 : 1;
        ctx.stroke();

        ctx.fillStyle = focus ? '#ffffff' : 'rgba(241, 245, 249, 0.92)';
        ctx.fillText(label, lx + pillW * 0.5, ly + pillH * 0.5 + 0.5);
      }

      ctx.restore();
    }
  }

  global.MarsAnimator = MarsAnimator;
})(typeof window !== 'undefined' ? window : globalThis);
