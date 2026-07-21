/* ===== DMRI Rooftop Operation — game logic v3 =====
   Phase 1 starts INSIDE the top-floor room: observe the ceiling leak
   points, then climb the stairwell to the roof for the application
   procedure. Realistic tool actions: 45° drill tilt + dust mounds,
   ratchet-cranked packer seating, injection with backflow beads.       */
(function () {
  'use strict';
  if (typeof THREE === 'undefined' || !window.DMRIWorld || !window.DMRIRoom) return;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // ---------- renderer / scene ----------
  var canvas = document.getElementById('game');
  // touch devices: lower DPR cap + hard PCF shadows — mid-range phones
  // can't sustain full-res soft shadows at dpr 2
  var COARSE = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, COARSE ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = COARSE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 400);
  camera.layers.enable(1);
  var world = DMRIWorld.build(renderer, scene, camera);
  var room = DMRIRoom.build(renderer, scene, world.SCANS, world.LC);
  var RC = room.consts;

  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  // ---------- audio (synthesized, construction-flavored) ----------
  var AC = null, master = null, drillNodes = null, hissNodes = null, ambOn = false, muted = false;
  function ac() {
    if (!AC) {
      try {
        AC = new (window.AudioContext || window.webkitAudioContext)();
        master = AC.createGain();
        master.gain.value = 0.9;
        master.connect(AC.destination);
      } catch (e) {}
    }
    if (AC && AC.state === 'suspended') AC.resume();
    return AC;
  }
  var _noise = null;
  function noiseBuffer(a) {
    if (_noise) return _noise;
    _noise = a.createBuffer(1, (a.sampleRate * 1.2) | 0, a.sampleRate);
    var d = _noise.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return _noise;
  }
  function burst(dur, type, freq, vol, q, rate) {
    var a = ac(); if (!a) return;
    var src = a.createBufferSource(); src.buffer = noiseBuffer(a); src.loop = true;
    src.playbackRate.value = rate || (0.8 + Math.random() * 0.4);
    var f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q || 1;
    var g = a.createGain();
    g.gain.setValueAtTime(vol, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(); src.stop(a.currentTime + dur + 0.02);
  }
  function beep(f, dur, vol) {
    var a = ac(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.frequency.value = f; o.type = 'sine';
    g.gain.setValueAtTime(vol || 0.06, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + (dur || 0.08));
    o.connect(g); g.connect(master);
    o.start(); o.stop(a.currentTime + (dur || 0.08));
  }
  function chime() { beep(660, 0.12, 0.05); setTimeout(function () { beep(880, 0.22, 0.05); }, 110); }
  function stinger() {
    [[523, 0], [659, 120], [784, 240], [1046, 380]].forEach(function (n) {
      setTimeout(function () { beep(n[0], 0.28, 0.05); }, n[1]);
    });
  }
  function switchSound() {
    burst(0.05, 'bandpass', 2600, 0.07, 4);
    setTimeout(function () { burst(0.06, 'bandpass', 1700, 0.08, 4); }, 75);
  }
  function footstep() { burst(0.1, 'bandpass', 280 + Math.random() * 180, 0.09, 1.2); }
  function ratchetTick() { burst(0.03, 'bandpass', 3200, 0.06, 5); }
  function scrapeTick() { burst(0.18, 'lowpass', 850, 0.05, 1); }
  function plink() {
    var a = ac(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1250 + Math.random() * 200, a.currentTime);
    o.frequency.exponentialRampToValueAtTime(560, a.currentTime + 0.09);
    g.gain.setValueAtTime(0.04, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.13);
    o.connect(g); g.connect(master);
    o.start(); o.stop(a.currentTime + 0.14);
  }
  function doorSound() {
    burst(0.22, 'lowpass', 320, 0.1, 1);
    setTimeout(function () { burst(0.12, 'bandpass', 900, 0.05, 3); }, 160);
  }
  function ambientStart() {
    var a = ac(); if (!a || ambOn) return;
    ambOn = true;
    var src = a.createBufferSource(); src.buffer = noiseBuffer(a); src.loop = true;
    var lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
    var g = a.createGain(); g.gain.value = 0.05;
    var lfo = a.createOscillator(); lfo.frequency.value = 0.09;
    var lg = a.createGain(); lg.gain.value = 0.026;
    lfo.connect(lg); lg.connect(g.gain);
    src.connect(lp); lp.connect(g); g.connect(master);
    var hum = a.createOscillator(); hum.type = 'triangle'; hum.frequency.value = 52;
    var hg = a.createGain(); hg.gain.value = 0.006;
    hum.connect(hg); hg.connect(master);
    src.start(); lfo.start(); hum.start();
  }
  function drillStart() {
    var a = ac(); if (!a || drillNodes) return;
    var src = a.createBufferSource(); src.buffer = noiseBuffer(a); src.loop = true;
    var bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1250; bp.Q.value = 0.7;
    var o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 92;
    var og = a.createGain(); og.gain.value = 0.028;
    var g = a.createGain(); g.gain.value = 0.065;
    var lfo = a.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 23;
    var lg = a.createGain(); lg.gain.value = 0.034;
    lfo.connect(lg); lg.connect(g.gain);
    src.connect(bp); bp.connect(g); o.connect(og); og.connect(g); g.connect(master);
    src.start(); o.start(); lfo.start();
    drillNodes = { stop: function () { try { src.stop(); o.stop(); lfo.stop(); } catch (e) {} } };
  }
  function drillStop() { if (drillNodes) { drillNodes.stop(); drillNodes = null; } }
  function hissStart() {
    var a = ac(); if (!a || hissNodes) return;
    var src = a.createBufferSource(); src.buffer = noiseBuffer(a); src.loop = true;
    var lp = a.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    var g = a.createGain(); g.gain.value = 0.03;
    var o = a.createOscillator(); o.type = 'triangle'; o.frequency.value = 58;
    var og = a.createGain(); og.gain.value = 0.012;
    var lfo = a.createOscillator(); lfo.frequency.value = 3.1;
    var lg = a.createGain(); lg.gain.value = 0.01;
    lfo.connect(lg); lg.connect(og.gain);
    src.connect(lp); lp.connect(g); g.connect(master);
    o.connect(og); og.connect(master);
    src.start(); o.start(); lfo.start();
    hissNodes = { stop: function () { try { src.stop(); o.stop(); lfo.stop(); } catch (e) {} } };
  }
  function hissStop() { if (hissNodes) { hissNodes.stop(); hissNodes = null; } }

  // ---------- HUD elements ----------
  var el = {};
  ['objStep', 'objText', 'objCount', 'timer', 'score', 'prompt', 'feed', 'inv', 'gauge', 'needle',
   'gaugeVal', 'meterRead', 'resinCt', 'packerCt', 'xhair', 'ring', 'briefing', 'pause', 'complete',
   'startBtn', 'resumeBtn', 'restartBtn', 'againBtn', 'stTime', 'stScore', 'stBest', 'rankName', 'fade']
    .forEach(function (id) { el[id] = document.getElementById(id); });
  var ringFg = el.ring.querySelector('.fg');
  var meterVal = el.meterRead.querySelector('.v');

  // translation helper — language is resolved by dmri-i18n.js from ?lang= / localStorage
  var GT = (window.GI18N && window.GI18N.t) || function (k) { return k; };

  var TOOLS = [
    { key: '1', name: GT('tool.meter') },
    { key: '2', name: GT('tool.marker') },
    { key: '3', name: GT('tool.drill') },
    { key: '4', name: GT('tool.packer') },
    { key: '5', name: GT('tool.gun') },
    { key: '6', name: GT('tool.trowel') }
  ];
  TOOLS.forEach(function (t, i) {
    var d = document.createElement('div');
    d.className = 'slot';
    d.innerHTML = '<div class="k">' + t.key + '</div><div class="n">' + t.name + '</div>';
    d.addEventListener('click', function () { equip(i); });
    el.inv.appendChild(d);
  });
  var slots = [].slice.call(el.inv.children);

  function feed(msg, pts) {
    var d = document.createElement('div');
    d.innerHTML = msg + (pts ? '<span>+' + pts + '</span>' : '');
    el.feed.appendChild(d);
    while (el.feed.children.length > 5) el.feed.removeChild(el.feed.firstChild);
    setTimeout(function () { d.style.opacity = '0'; }, 3600);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 4400);
  }

  // ---------- game state ----------
  var N = world.MARKS.length;
  var STEPS = [
    null,
    { tool: 0, label: GT('ph.observe'), text: GT('txt.observe'), count: function () { return GT('cnt.observe', { n: obs.filter(Boolean).length }); } },
    { tool: 0, label: GT('ph.survey'), text: GT('txt.survey'), count: function () { return GT('cnt.survey', { n: scans.filter(Boolean).length }); } },
    { tool: 1, label: GT('ph.mark'), text: GT('txt.mark', { N: N }), count: function () { return GT('cnt.mark', { n: marks.length, N: N }); } },
    { tool: 2, label: GT('ph.drill'), text: GT('txt.drill'), count: function () { return GT('cnt.drill', { n: holes.length, N: N }); } },
    { tool: 3, label: GT('ph.packers'), text: GT('txt.packers'), count: function () { return GT('cnt.packers', { n: seated.length, N: N }); } },
    { tool: 4, label: GT('ph.inject'), text: GT('txt.inject'), count: function () { return GT('cnt.inject', { n: fills.filter(function (f) { return f >= 1; }).length, N: N }); } },
    { tool: 3, label: GT('ph.remove'), text: GT('txt.remove'), count: function () { return GT('cnt.remove', { r: removed.length, c: caps.length, N: N }); } }
  ];
  var step = 0, tool = 0;
  var area = 'lower';                                  // 'lower' (room+stairs) or 'roof'
  var obs = [false, false, false];                     // ceiling leak points logged
  var scans = [false, false, false];
  var marks = [], holes = [], seated = [], caps = [], removed = [];
  var fills = world.MARKS.map(function () { return 0; });
  var beadShown = world.MARKS.map(function () { return false; });
  var progress = {};
  var score = 0, t0 = 0, elapsed = 0, finished = false;
  var wet = 1, wetTarget = 1;
  var decalDirty = true, decalTick = 0;
  var risers = [], sinkers = [];
  // nearest-neighbour mark (for backflow beads)
  var neighbors = world.MARKS.map(function (p, i) {
    var best = -1, bd = 1e9;
    world.MARKS.forEach(function (q, j) {
      if (i === j) return;
      var d = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (d < bd) { bd = d; best = j; }
    });
    return best;
  });

  function obsAll() { return obs.every(Boolean); }
  function setScore(s) { score = s; el.score.textContent = GT('ui.score') + ' ' + s; }
  function fmt(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }

  function equip(i) {
    tool = i;
    world.vms.tools.forEach(function (g, k) { g.visible = k === i; });
    slots.forEach(function (s, k) { s.classList.toggle('active', k === i); });
    el.gauge.classList.toggle('show', i === 4);
    el.meterRead.classList.toggle('show', i === 0);
    switchSound();
  }
  function setStep(n) {
    step = n;
    decalDirty = true;
    var s = STEPS[n];
    if (!s) return;
    el.objStep.textContent = s.label;
    el.objText.textContent = s.text;
    refreshCount();
    equip(s.tool);
  }
  function refreshCount() {
    var s = STEPS[step];
    if (s) el.objCount.textContent = s.count();
  }

  // ---------- player ----------
  var px = 1.0, pz = 1.2, yaw = 2.6, pitch = 0.35;
  var vx = 0, vz = 0, bobPhase = 0;
  var keys = {};
  addEventListener('keydown', function (e) {
    keys[e.code] = true;
    var n = parseInt(e.key, 10);
    if (n >= 1 && n <= 6) equip(n - 1);
    if (e.code === 'KeyM') {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.9;
      feed(GT(muted ? 'fd.audioMuted' : 'fd.audioOn'));
    }
    if (e.code === 'Escape' && !locked && started && !finished && !paused) {
      doPause();
    }
  });
  addEventListener('keyup', function (e) { keys[e.code] = false; });

  var locked = false, paused = true, noLock = false, started = false;
  // central pause: freezes the run, remembers when, and silences audio.
  // pausedAt lets resume shift t0 so paused time never counts against the score.
  var pausedAt = 0;
  function doPause() {
    if (paused || !started || finished) return;
    paused = true;
    pausedAt = performance.now();
    el.pause.classList.add('show');
    try { if (AC && AC.state === 'running') AC.suspend(); } catch (e) {}
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) doPause();   // app switch / screen lock on mobile
  });
  function enterFallback() {
    if (noLock || isTouch) return;
    noLock = true;
  }
  function lock() {
    if (isTouch || noLock || !canvas.requestPointerLock) return;
    try {
      var p = canvas.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(function () { enterFallback(); });
    } catch (e) { enterFallback(); }
  }
  document.addEventListener('pointerlockerror', enterFallback);
  document.addEventListener('pointerlockchange', function () {
    locked = document.pointerLockElement === canvas;
    if (!locked && !finished && started && !isTouch && !noLock) {
      doPause();
    }
  });

  // free look: pointer lock when available; otherwise mouse deltas + edge turn
  var mouseNX = 0, mouseNY = 0;
  document.addEventListener('mousemove', function (e) {
    if (locked) {
      yaw -= e.movementX * 0.0021;
      pitch = clamp(pitch - e.movementY * 0.0021, -1.45, 1.45);
      return;
    }
    if (isTouch || !started || paused || finished) { mouseNX = 0; mouseNY = 0; return; }
    yaw -= e.movementX * 0.0024;
    pitch = clamp(pitch - e.movementY * 0.0024, -1.45, 1.45);
    mouseNX = (e.clientX / innerWidth) * 2 - 1;
    mouseNY = (e.clientY / innerHeight) * 2 - 1;
  });

  var holding = false;
  canvas.addEventListener('mousedown', function (e) {
    if (e.button === 0 && started && !paused && !finished) holding = true;
  });
  addEventListener('mouseup', function (e) { if (e.button === 0) holding = false; });

  // ---------- touch fallback ----------
  var isTouch = matchMedia('(pointer: coarse)').matches && 'ontouchstart' in window;
  if (isTouch) document.body.classList.add('touch');
  var stickVec = [0, 0];
  if (isTouch) {
    var stick = document.getElementById('stick'), knob = document.getElementById('stickKnob');
    var sid = null;
    function stickAt(e) {
      var r = stick.getBoundingClientRect(), cx = r.width / 2, cy = r.height / 2;
      var dx = (e.clientX - r.left - cx) / cx, dy = (e.clientY - r.top - cy) / cy;
      var m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
      stickVec = [dx, dy];
      knob.style.transform = 'translate(' + dx * cx * 0.52 + 'px,' + dy * cy * 0.52 + 'px)';
    }
    stick.addEventListener('pointerdown', function (e) { sid = e.pointerId; stick.setPointerCapture(sid); stickAt(e); });
    stick.addEventListener('pointermove', function (e) {
      if (e.pointerId !== sid) return;
      stickAt(e);
    });
    ['pointerup', 'pointercancel'].forEach(function (ev) {
      stick.addEventListener(ev, function () { sid = null; stickVec = [0, 0]; knob.style.transform = ''; });
    });
    var lookId = null, llx = 0, lly = 0;
    canvas.addEventListener('pointerdown', function (e) {
      if (e.clientX < innerWidth / 2) return;   // left half belongs to the move stick — a stray left thumb must not yank the camera
      lookId = e.pointerId; llx = e.clientX; lly = e.clientY;
    });
    canvas.addEventListener('pointermove', function (e) {
      if (e.pointerId !== lookId) return;
      yaw -= (e.clientX - llx) * 0.004;
      pitch = clamp(pitch - (e.clientY - lly) * 0.004, -1.45, 1.45);
      llx = e.clientX; lly = e.clientY;
    });
    ['pointerup', 'pointercancel'].forEach(function (ev) {
      canvas.addEventListener(ev, function (e) { if (e.pointerId === lookId) lookId = null; });
    });
    var act = document.getElementById('actBtn');
    act.addEventListener('pointerdown', function (e) { e.preventDefault(); if (started && !paused && !finished) holding = true; });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
      act.addEventListener(ev, function () { holding = false; });
    });
    document.getElementById('pauseBtn').addEventListener('click', function () {
      doPause();
    });
    slots.forEach(function (s, k) {
      s.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (started && !paused && !finished) equip(k);
      });
    });
  }

  // ---------- overlays ----------
  el.startBtn.addEventListener('click', function () {
    el.briefing.classList.remove('show');
    el.briefing.style.display = 'none';
    paused = false;
    started = true;
    if (!t0) t0 = performance.now();
    ac();
    ambientStart();
    setStep(1);
    if (!isTouch) lock();
  });
  el.resumeBtn.addEventListener('click', function () {
    el.pause.classList.remove('show');
    if (pausedAt) { t0 += performance.now() - pausedAt; pausedAt = 0; }   // paused time doesn't count
    try { if (AC && AC.state === 'suspended') AC.resume(); } catch (e) {}
    paused = false;
    if (!isTouch) lock();
  });
  function restart() { location.reload(); }
  el.restartBtn.addEventListener('click', restart);
  el.againBtn.addEventListener('click', restart);

  // ---------- stair-door transition ----------
  var transitioning = false;
  function goToRoof() {
    if (transitioning) return;
    transitioning = true;
    holding = false;
    doorSound();
    el.fade.classList.add('on');
    setTimeout(function () {
      area = 'roof';
      px = -10.2; pz = 4.1; yaw = -1.15; pitch = -0.05;
      vx = 0; vz = 0;
      setStep(2);
      feed(GT('fd.onRoof'));
      setTimeout(function () { el.fade.classList.remove('on'); transitioning = false; }, 250);
    }, 450);
  }

  // ---------- interaction ----------
  var ray = new THREE.Raycaster();
  ray.layers.enableAll();
  var center = new THREE.Vector2(0, 0);
  var REACH = 3.4;
  var DUR = { 1: 0.9, 2: 1.2, 4: 2.2, 5: 1.1, 6: 2.6, '7a': 1.0, '7b': 1.5 };

  function eligible(idx) {
    if (step === 3) return marks.indexOf(idx) < 0;
    if (step === 4) return marks.indexOf(idx) >= 0 && holes.indexOf(idx) < 0;
    if (step === 5) return holes.indexOf(idx) >= 0 && seated.indexOf(idx) < 0;
    if (step === 6) return seated.indexOf(idx) >= 0 && fills[idx] < 1;
    if (step === 7) return fills[idx] >= 1 && caps.indexOf(idx) < 0;
    return false;
  }
  function currentTarget() {
    if (step < 1 || step > 7) return null;
    ray.setFromCamera(center, camera);
    var pool = step === 1 ? room.ceilTargets : (step === 2 ? world.scanTargets : world.targets);
    var hits = ray.intersectObjects(pool, false);
    for (var i = 0; i < hits.length; i++) {
      if (hits[i].distance > REACH) continue;
      var idx = hits[i].object.userData.idx;
      if (step === 1 ? !obs[idx] : (step === 2 ? !scans[idx] : eligible(idx))) return { idx: idx, dist: hits[i].distance };
    }
    return null;
  }
  function doorInSight() {
    if (area !== 'lower' || !obsAll() || transitioning) return false;
    ray.setFromCamera(center, camera);
    var hits = ray.intersectObject(room.doorTarget, false);
    return hits.length > 0 && hits[0].distance < 2.8;
  }
  var PROMPTS = {
    1: GT('pr.1'),
    2: GT('pr.2'),
    3: GT('pr.3'),
    4: GT('pr.4'),
    5: GT('pr.5'),
    6: GT('pr.6'),
    '7a': GT('pr.7a'),
    '7b': GT('pr.7b')
  };

  function completeAction(idx) {
    if (step === 1) {
      obs[idx] = true;
      feed(GT('fd.leakLogged'), 25); setScore(score + 25); beep(820, 0.1, 0.05);
      if (obsAll()) {
        chime();
        feed(GT('fd.leakPattern'));
        el.objText.textContent = GT('obj.allLogged');
        el.objCount.textContent = GT('cnt.exitRoof');
      }
    } else if (step === 2) {
      scans[idx] = true;
      feed(GT('fd.dampConfirmed'), 30); setScore(score + 30); beep(880, 0.1, 0.05);
      if (scans.every(Boolean)) {
        feed(GT('fd.leakProjected'));
        chime(); setStep(3);
      }
    } else if (step === 3) {
      marks.push(idx); decalDirty = true;
      world.ghosts[idx].material.opacity = 0;
      world.ghosts[idx].visible = false;
      feed(GT('fd.markPoint'), 20); setScore(score + 20); beep(640, 0.07, 0.04);
      if (marks.length === N) { chime(); setStep(4); }
    } else if (step === 4) {
      holes.push(idx); decalDirty = true;
      var p = world.MARKS[idx];
      world.particles.spawn(new THREE.Vector3(p[0], 0.05, p[1]), 26, 0xcfc8b8, 1.4, 1.2);
      feed(GT('fd.holeDrilled'), 50); setScore(score + 50);
      if (holes.length === N) { chime(); setStep(5); }
    } else if (step === 5) {
      seated.push(idx);
      risers.push({ idx: idx, t: 0 });
      world.packers[idx].visible = true;
      el.packerCt.textContent = N - seated.length;
      feed(GT('fd.packerSeated'), 40); setScore(score + 40); beep(300, 0.09, 0.06);
      if (seated.length === N) { chime(); setStep(6); }
    } else if (step === 6) {
      el.resinCt.textContent = N - fills.filter(function (f) { return f >= 1; }).length;
      feed(GT('fd.backpressure'), 80); setScore(score + 80); beep(740, 0.12, 0.05);
      if (fills.every(function (f) { return f >= 1; })) {
        chime(); wetTarget = 0; setStep(7);
        feed(GT('fd.saturated'));
      }
    } else if (step === 7) {
      if (removed.indexOf(idx) < 0) {
        removed.push(idx);
        sinkers.push({ idx: idx, t: 0 });
        world.beads[idx].visible = false;
        decalDirty = true;
        feed(GT('fd.packerOut'), 20); setScore(score + 20); beep(360, 0.08, 0.05);
      } else {
        caps.push(idx);
        decalDirty = true;
        feed(GT('fd.holeFilled'), 30); setScore(score + 30); beep(520, 0.07, 0.04);
        if (caps.length === N) finish();
      }
    }
    refreshCount();
  }

  function finish() {
    finished = true;
    elapsed = (performance.now() - t0) / 1000;
    var bonus = Math.max(0, Math.round(700 - elapsed));
    setScore(score + bonus);
    feed(GT('fd.timeBonus'), bonus);
    chime();
    stinger();
    var bestKey = 'dmri-game-best';
    var best = null;
    try {
      best = parseFloat(localStorage.getItem(bestKey));
      if (isNaN(best) || elapsed < best) { best = elapsed; localStorage.setItem(bestKey, String(elapsed)); }
    } catch (e) {}
    setTimeout(function () {
      el.stTime.textContent = fmt(elapsed);
      el.stScore.textContent = score;
      el.stBest.textContent = best ? fmt(best) : fmt(elapsed);
      el.rankName.textContent = elapsed < 200 ? GT('rk.specialist') : (elapsed < 330 ? GT('rk.certified') : GT('rk.apprentice'));
      el.complete.classList.add('show');
      if (document.pointerLockElement) document.exitPointerLock();
    }, 2400);
  }

  // ---------- movement helpers ----------
  function inRect(x, z, r) { return x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1; }
  function lowerRects() {
    var rects = [{ x0: RC.RX0 + 0.28, x1: RC.RX1 - 0.28, z0: RC.RZ0 + 0.28, z1: RC.RZ1 - 0.28 }];
    if (obsAll()) rects.push({ x0: RC.SX0 + 0.32, x1: RC.RX0 + 0.4, z0: RC.SZ0 + 0.24, z1: RC.SZ1 - 0.24 });
    return rects;
  }
  function groundY() {
    if (area === 'roof') return 0;
    return room.floorY(px);
  }

  // ---------- main loop ----------
  var last = null;
  var shake = 0, stepAcc = 0, tickT = 0, dripT = 0, drillAnim = 0;
  var hintT = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (last === null) last = ts;
    var dt = Math.min((ts - last) / 1000, 0.08);
    last = ts;
    var time = ts / 1000;

    if (!paused && !finished && t0) el.timer.textContent = fmt((performance.now() - t0) / 1000);

    // movement input
    var mvF = 0, mvR = 0;
    if (!paused && !transitioning) {
      if (keys.KeyW || keys.ArrowUp) mvF += 1;
      if (keys.KeyS || keys.ArrowDown) mvF -= 1;
      if (keys.KeyD || keys.ArrowRight) mvR += 1;
      if (keys.KeyA || keys.ArrowLeft) mvR -= 1;
      mvF -= stickVec[1]; mvR += stickVec[0];
    }
    var run = (keys.ShiftLeft || keys.ShiftRight || Math.hypot(stickVec[0], stickVec[1]) > 0.94) ? 5.6 : 3.4;
    if (area === 'lower') run *= 0.8;
    var fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    var rx = Math.cos(yaw), rz = -Math.sin(yaw);
    var ax = (fx * mvF + rx * mvR), az = (fz * mvF + rz * mvR);
    var am = Math.hypot(ax, az); if (am > 1) { ax /= am; az /= am; }
    vx += (ax * run - vx) * Math.min(1, dt * 10);
    vz += (az * run - vz) * Math.min(1, dt * 10);
    var nx = px + vx * dt, nz = pz + vz * dt;
    if (area === 'roof') {
      nx = clamp(nx, -11.4, 11.4); nz = clamp(nz, -7.4, 7.4);
      world.colliders.forEach(function (c) {
        var dx = nx - c.x, dz = nz - c.z;
        var d = Math.hypot(dx, dz), min = c.r + 0.3;
        if (d < min && d > 0.001) { nx = c.x + dx / d * min; nz = c.z + dz / d * min; }
      });
      px = nx; pz = nz;
    } else {
      var rects = lowerRects();
      function ok(x, z) { return rects.some(function (r) { return inRect(x, z, r); }); }
      if (ok(nx, nz)) { px = nx; pz = nz; }
      else if (ok(nx, pz)) { px = nx; vz = 0; }
      else if (ok(px, nz)) { pz = nz; vx = 0; }
      else { vx = 0; vz = 0; }
      // furniture collision (push out of circles)
      (room.colliders || []).forEach(function (c) {
        var dx = px - c.x, dz = pz - c.z;
        var d = Math.hypot(dx, dz), min = c.r + 0.26;
        if (d < min && d > 0.001) {
          var qx = c.x + dx / d * min, qz = c.z + dz / d * min;
          if (ok(qx, qz)) { px = qx; pz = qz; }
        }
      });
      // hint when bumping the stair doorway before logging all points
      if (!obsAll() && px < RC.RX0 + 0.6 && pz > RC.DOOR_Z0 && pz < RC.DOOR_Z1) {
        hintT += dt;
        if (hintT > 1.4) { hintT = -4; feed(GT('fd.logFirst')); }
      }
    }

    var speed = Math.hypot(vx, vz);
    stepAcc += speed * dt;
    if (stepAcc > 2.0) { stepAcc = 0; if (speed > 1.0 && !paused) footstep(); }
    bobPhase += dt * (4 + speed * 1.6);
    var bob = Math.min(speed / 3.4, 1) * 0.022;
    var gy = groundY();
    camera.position.set(
      px + (Math.random() - 0.5) * shake,
      gy + 1.62 + Math.sin(bobPhase) * bob + (Math.random() - 0.5) * shake,
      pz);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;

    // edge-of-screen auto-turn (free-look mode)
    if (!locked && !isTouch && started && !paused && !finished) {
      var exv = Math.max(0, Math.abs(mouseNX) - 0.68) / 0.32;
      if (exv > 0) yaw -= (mouseNX > 0 ? 1 : -1) * exv * exv * dt * 2.6;
      var eyv = Math.max(0, Math.abs(mouseNY) - 0.72) / 0.28;
      if (eyv > 0) pitch = clamp(pitch - (mouseNY > 0 ? 1 : -1) * eyv * eyv * dt * 1.6, -1.45, 1.45);
    }

    // viewmodel sway
    var vroot = world.vms.root;
    vroot.position.x = 0.26 + Math.sin(bobPhase * 0.5) * bob * 0.4;
    vroot.position.y = -0.24 + Math.abs(Math.sin(bobPhase)) * bob * 0.55;
    vroot.rotation.z = Math.sin(bobPhase * 0.5) * bob * 0.5;

    // ceiling drips + plink in the room
    if (area === 'lower' && !paused) {
      dripT += dt;
      if (dripT > 0.55) {
        dripT = 0;
        var dp = room.dripPoints[(Math.random() * 3) | 0];
        world.particles.spawn(dp, 1, 0xa9d8ec, 0.02, -1.3, room.consts.FY + 0.03);
        if (Math.random() < 0.6) setTimeout(plink, 380 + Math.random() * 160);
      }
    }

    // ghost pulse
    if (step >= 3) {
      world.ghosts.forEach(function (g, i) {
        if (!g.visible || marks.indexOf(i) >= 0) return;
        g.material.opacity = 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(time * 3 + i));
      });
    }

    // interaction
    var tgt = (!paused && !finished && !transitioning) ? currentTarget() : null;
    var door = (!paused && !finished) ? doorInSight() : false;
    var stage7 = (step === 7 && tgt) ? (removed.indexOf(tgt.idx) >= 0 ? '7b' : '7a') : null;
    var needTool = STEPS[step] ? STEPS[step].tool : -1;
    if (stage7 === '7b') needTool = 5;
    var toolOk = tool === needTool;
    el.xhair.classList.toggle('hot', (!!tgt && toolOk) || door);
    if (door) {
      el.prompt.innerHTML = GT('pr.door');
      el.prompt.style.opacity = 1;
      if (holding) goToRoof();
    } else if (tgt && !toolOk) {
      el.prompt.innerHTML = GT('pr.equip', { tool: TOOLS[needTool].name, n: needTool + 1 });
      el.prompt.style.opacity = 1;
    } else if (tgt) {
      el.prompt.innerHTML = PROMPTS[stage7 || step] || '';
      el.prompt.style.opacity = 1;
    } else {
      el.prompt.style.opacity = 0;
    }

    var acting = false;
    shake *= Math.pow(0.001, dt);
    if (tgt && toolOk && holding && !paused && !finished && !transitioning) {
      if (step === 3) {
        completeAction(tgt.idx);
        holding = false;
      } else {
        acting = true;
        var durKey = stage7 || step;
        var k = durKey + ':' + tgt.idx;
        progress[k] = (progress[k] || 0) + dt / DUR[durKey];
        var p = progress[k];
        var mp = step === 1 ? world.SCANS[tgt.idx] : (step === 2 ? world.SCANS[tgt.idx] : world.MARKS[tgt.idx]);
        if (step === 4) {
          drillStart();
          shake = 0.006;
          world.vms.drillBit.rotation.y += dt * 60;
          world.mounds[tgt.idx].scale.set(p, p, p);
          if (Math.random() < 0.7) world.particles.spawn(new THREE.Vector3(mp[0], 0.04, mp[1]), 2, 0xcfc8b8, 0.8, 0.9);
        } else if (step === 6) {
          hissStart();
          fills[tgt.idx] = Math.min(p, 1);
          decalDirty = true;
          world.vms.gunDial.draw(Math.min(p, 1));
          el.needle.style.transform = 'rotate(' + (-80 + Math.min(p, 1) * 160) + 'deg)';
          el.gaugeVal.textContent = (Math.min(p, 1) * 2.4).toFixed(1) + ' bar';
          if (Math.random() < 0.25) world.particles.spawn(new THREE.Vector3(mp[0], 0.16, mp[1]), 1, 0xE2B23A, 0.3, 0.4);
          // resin backflow at the nearest adjacent packer
          if (p > 0.8) {
            var nb = neighbors[tgt.idx];
            var bk = clamp((p - 0.8) / 0.2, 0, 1);
            var bead = world.beads[nb];
            bead.visible = true;
            bead.scale.set(bk, bk * 0.8, bk);
            if (!beadShown[tgt.idx] && bk > 0.5) {
              beadShown[tgt.idx] = true;
              feed(GT('fd.backflow'));
            }
          }
        } else if (step === 1 || step === 2) {
          var v = 0.25 + p * 0.7;
          meterVal.textContent = Math.round(v * 100) + '%';
          world.vms.meterScreen.draw(v, true);
          if (Math.random() < dt * (2 + p * 9)) beep(500 + p * 500, 0.04, 0.03);
        } else if (step === 5 || step === 7) {
          tickT += dt;
          if (tickT > (stage7 === '7b' ? 0.26 : 0.13)) {
            tickT = 0;
            if (stage7 === '7b') scrapeTick(); else ratchetTick();
          }
        }
        if (p >= 1) {
          progress[k] = 0;
          completeAction(tgt.idx);
          if (step !== 6) holding = false;
        }
        ringFg.style.strokeDashoffset = 163.4 * (1 - Math.min(p, 1));
        el.ring.style.opacity = 1;
      }
    }
    if (!acting) {
      el.ring.style.opacity = 0;
      drillStop(); hissStop();
      if (tool === 0) {
        var near = 1e9;
        var pts = area === 'lower' ? world.SCANS : world.SCANS;
        pts.forEach(function (s) { near = Math.min(near, Math.hypot(px - s[0], pz - s[1])); });
        var idle = clamp(0.35 - near * 0.05, 0.04, 0.30) * (wet > 0.5 ? 1 : 0.3);
        meterVal.textContent = Math.round(idle * 100) + '%';
        world.vms.meterScreen.draw(idle, false);
      }
      if (tool === 4) world.vms.gunDial.draw(0);
    }

    // tool action animations
    var dTgt = (acting && step === 4) ? 1 : 0;
    drillAnim += (dTgt - drillAnim) * Math.min(1, dt * 8);
    if (world.vms.drill) {
      // hold the drill plumb: bit vertical in WORLD space (90° to the floor)
      world.vms.drill.rotation.x = drillAnim * (-(Math.PI / 2) - pitch);
      world.vms.drill.position.z = -0.06 * drillAnim;
      world.vms.drill.position.y = -0.05 * drillAnim;
      // percussive bounce while the hammer action runs
      if (acting && step === 4) world.vms.drill.position.y += Math.sin(time * 55) * 0.0035;
    }
    if (world.vms.packWrench) {
      world.vms.packWrench.rotation.y = (acting && step === 5) ? Math.sin(time * 9) * 0.7 : world.vms.packWrench.rotation.y * Math.pow(0.05, dt);
    }
    if (world.vms.trowel) {
      // spreading strokes while filling with mortar
      world.vms.trowel.rotation.z = (acting && stage7 === '7b') ? Math.sin(time * 6) * 0.3 : world.vms.trowel.rotation.z * Math.pow(0.05, dt);
      world.vms.trowel.position.x = (acting && stage7 === '7b') ? Math.sin(time * 3) * 0.02 : 0;
    }

    // packer rise / sink animations
    for (var i = risers.length - 1; i >= 0; i--) {
      var r = risers[i]; r.t += dt * 1.6;
      var pk = world.packers[r.idx];
      var e = 1 - Math.pow(1 - Math.min(r.t, 1), 3);
      pk.position.y = -0.25 + e * 0.25;
      pk.rotation.y = e * 9;
      if (r.t >= 1) risers.splice(i, 1);
    }
    for (i = sinkers.length - 1; i >= 0; i--) {
      var s = sinkers[i]; s.t += dt * 1.8;
      var pk2 = world.packers[s.idx];
      pk2.position.y = -Math.min(s.t, 1) * 0.45;
      pk2.rotation.y -= dt * 8;
      if (s.t >= 1) { pk2.visible = false; sinkers.splice(i, 1); }
    }

    // drying after injection
    if (wet !== wetTarget) {
      wet = Math.max(wetTarget, wet - dt * 0.25);
      (world.puddles || [world.puddle]).forEach(function (pd) {
        pd.material.opacity = (pd.userData.baseO || 0.45) * wet;
      });
      decalDirty = true;
    }

    // decal redraw (throttled)
    decalTick += dt;
    if (decalDirty && decalTick > 0.09) {
      decalTick = 0; decalDirty = false;
      world.decal.update({ marks: marks, holes: holes, fills: fills, caps: caps, wet: wet, surveyed: step >= 3 });
    }

    world.particles.update(dt);
    world.fan.rotation.y += dt * 4;

    renderer.render(scene, camera);
  }
  el.briefing.classList.add('show');
  equip(0);
  el.packerCt.textContent = N;
  el.resinCt.textContent = N;
  world.decal.update({ marks: marks, holes: holes, fills: fills, caps: caps, wet: wet, surveyed: false });
  requestAnimationFrame(loop);
})();
