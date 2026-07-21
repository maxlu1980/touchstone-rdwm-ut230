/* ===== DMRI Rooftop Operation — world builder v2 =====
   - Injection layout: 6 drill points on a Ø3 m ring around the projected
     ceiling-leak centre (real RDWM practice), guide ring decal after survey
   - Matrix-style rooftop environment: overcast green-grey grade, surrounding
     rooftops with water tanks / AC clutter, on-roof water tower and vents
   - Higher-detail floor, dirt overlay, richer props
   Exposed as window.DMRIWorld.build(renderer, scene, camera).            */
window.DMRIWorld = (function () {
  'use strict';

  var COARSE = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  var _seed = 13;
  function rnd() { _seed = (_seed * 16807) % 2147483647; return (_seed - 1) / 2147483646; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // ---------- canvas texture helpers ----------
  function makeCanvas(s, h) { var c = document.createElement('canvas'); c.width = s; c.height = h || s; return c; }
  function canvasTex(c, srgb) {
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = COARSE ? 4 : 8;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function normalFromHeight(hc, strength) {
    var s = hc.width;
    var src = hc.getContext('2d').getImageData(0, 0, s, s).data;
    var out = makeCanvas(s), og = out.getContext('2d');
    var im = og.createImageData(s, s), d = im.data;
    for (var y = 0; y < s; y++) {
      var ym = ((y - 1 + s) % s) * s, yp = ((y + 1) % s) * s, yr = y * s;
      for (var x = 0; x < s; x++) {
        var xl = src[(yr + ((x - 1 + s) % s)) * 4], xr = src[(yr + ((x + 1) % s)) * 4];
        var yu = src[(ym + x) * 4], yd = src[(yp + x) * 4];
        var dx = (xr - xl) / 255 * strength, dy = (yd - yu) / 255 * strength;
        var inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        var o = (yr + x) * 4;
        d[o] = ((-dx * inv * 0.5 + 0.5) * 255) | 0;
        d[o + 1] = ((-dy * inv * 0.5 + 0.5) * 255) | 0;
        d[o + 2] = ((inv * 0.5 + 0.5) * 255) | 0;
        d[o + 3] = 255;
      }
    }
    og.putImageData(im, 0, 0);
    return out;
  }
  function grain(g, s, n, aMax) {
    for (var i = 0; i < n; i++) {
      var v = (rnd() * 255) | 0;
      g.fillStyle = 'rgba(' + v + ',' + v + ',' + ((v * 0.95) | 0) + ',' + (0.02 + rnd() * aMax).toFixed(3) + ')';
      g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
    }
  }
  function mottle(g, s, n, tones, rMin, rMax, aMin, aMax) {
    for (var i = 0; i < n; i++) {
      var r = rMin + rnd() * (rMax - rMin), x = rnd() * s, y = rnd() * s;
      var tone = tones[(rnd() * tones.length) | 0];
      var gd = g.createRadialGradient(x, y, 0, x, y, r);
      var a = aMin + rnd() * (aMax - aMin);
      gd.addColorStop(0, 'rgba(' + tone + ',' + a.toFixed(3) + ')');
      gd.addColorStop(1, 'rgba(' + tone + ',0)');
      g.fillStyle = gd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }

  // ---------- textures ----------
  function genTileFloor() {
    var s = 1024, ac = makeCanvas(s), hc = makeCanvas(s);
    var a = ac.getContext('2d'), h = hc.getContext('2d');
    a.fillStyle = '#63605a'; a.fillRect(0, 0, s, s);
    h.fillStyle = '#404040'; h.fillRect(0, 0, s, s);
    // 4x4 tiles per texture
    for (var ty = 0; ty < 4; ty++) for (var tx = 0; tx < 4; tx++) {
      var x0 = tx * 256 + 5, y0 = ty * 256 + 5, w = 246;
      var tone = 168 + (rnd() * 22 | 0);
      a.fillStyle = 'rgb(' + tone + ',' + (tone - 8) + ',' + (tone - 22) + ')';
      a.fillRect(x0, y0, w, w);
      h.fillStyle = '#909090'; h.fillRect(x0, y0, w, w);
      a.save(); a.beginPath(); a.rect(x0, y0, w, w); a.clip();
      a.translate(x0, y0);
      mottle(a, w, 9, ['222,212,194', '104,96,82', '180,172,156'], 24, 86, 0.05, 0.12);
      a.translate(-x0, -y0);
      a.restore();
      // edge bevel hint
      a.strokeStyle = 'rgba(40,36,30,0.28)'; a.lineWidth = 2;
      a.strokeRect(x0 + 1, y0 + 1, w - 2, w - 2);
      // micro pits
      for (var p2 = 0; p2 < 26; p2++) {
        var px2 = x0 + rnd() * w, py2 = y0 + rnd() * w, r2 = 0.5 + rnd() * 1.4;
        a.fillStyle = 'rgba(30,26,20,' + (0.2 + rnd() * 0.3).toFixed(2) + ')';
        a.beginPath(); a.arc(px2, py2, r2, 0, 7); a.fill();
        h.fillStyle = 'rgba(0,0,0,0.4)';
        h.beginPath(); h.arc(px2, py2, r2, 0, 7); h.fill();
      }
    }
    grain(a, s, 9000, 0.07);
    grain(h, s, 5200, 0.08);
    return { map: canvasTex(ac, true), nrm: canvasTex(normalFromHeight(hc, 1.8)) };
  }
  function genConcrete(base) {
    var s = 512, ac = makeCanvas(s), hc = makeCanvas(s);
    var a = ac.getContext('2d'), h = hc.getContext('2d');
    a.fillStyle = base; a.fillRect(0, 0, s, s);
    h.fillStyle = '#808080'; h.fillRect(0, 0, s, s);
    mottle(a, s, 22, ['226,222,212', '104,100,90', '160,156,146'], 36, 130, 0.05, 0.13);
    // weather streaks
    for (var i = 0; i < 10; i++) {
      var x = rnd() * s, w = 6 + rnd() * 26;
      var gd = a.createLinearGradient(x, 0, x + w, 0);
      gd.addColorStop(0, 'rgba(56,54,46,0)'); gd.addColorStop(0.5, 'rgba(56,54,46,0.10)'); gd.addColorStop(1, 'rgba(56,54,46,0)');
      a.fillStyle = gd; a.fillRect(x, 0, w, s);
    }
    grain(a, s, 5600, 0.08);
    grain(h, s, 4200, 0.10);
    for (i = 0; i < 170; i++) {
      var x2 = rnd() * s, y2 = rnd() * s, r = 0.6 + rnd() * 2.2;
      a.fillStyle = 'rgba(26,22,16,' + (0.3 + rnd() * 0.4).toFixed(2) + ')';
      a.beginPath(); a.arc(x2, y2, r, 0, 7); a.fill();
      h.fillStyle = 'rgba(0,0,0,0.5)';
      h.beginPath(); h.arc(x2, y2, r, 0, 7); h.fill();
    }
    return { map: canvasTex(ac, true), nrm: canvasTex(normalFromHeight(hc, 1.7)) };
  }
  function genWindows(dark) {
    var s = 128, c = makeCanvas(s), g = c.getContext('2d');
    // sunlit glass curtain wall: light mullion grid + sky-blue reflective panes
    g.fillStyle = dark ? '#7f93a6' : '#9fb7cb'; g.fillRect(0, 0, s, s);
    for (var y = 6; y < s; y += 16) for (var x = 6; x < s; x += 12) {
      var r = rnd();
      if (r < 0.10) g.fillStyle = 'rgba(245,232,188,0.92)';          // lit / warm reflection
      else if (r < 0.45) g.fillStyle = 'rgba(' + (150 + rnd() * 60 | 0) + ',' + (185 + rnd() * 50 | 0) + ',' + (215 + rnd() * 40 | 0) + ',0.95)'; // bright sky-blue pane
      else g.fillStyle = 'rgba(' + (110 + rnd() * 50 | 0) + ',' + (140 + rnd() * 50 | 0) + ',' + (170 + rnd() * 50 | 0) + ',0.92)'; // mid sky pane
      g.fillRect(x, y, 7, 10);
    }
    grain(g, s, 600, 0.07);
    return canvasTex(c, true);
  }
  function genBrick() {
    var s = 256, c = makeCanvas(s), g = c.getContext('2d');
    g.fillStyle = '#4c443a'; g.fillRect(0, 0, s, s);
    for (var y = 0; y < s; y += 16) {
      for (var x = (y / 16) % 2 ? -16 : 0; x < s; x += 32) {
        var tone = 70 + (rnd() * 30 | 0);
        g.fillStyle = 'rgb(' + tone + ',' + (tone - 12 | 0) + ',' + (tone - 24 | 0) + ')';
        g.fillRect(x + 1, y + 1, 30, 14);
      }
    }
    grain(g, s, 2600, 0.12);
    return canvasTex(c, true);
  }
  function genPlanks() {
    var s = 256, c = makeCanvas(s), g = c.getContext('2d');
    g.fillStyle = '#5e4730'; g.fillRect(0, 0, s, s);
    for (var x = 0; x < s; x += 20) {
      var tone = 86 + (rnd() * 26 | 0);
      g.fillStyle = 'rgb(' + tone + ',' + (tone * 0.74 | 0) + ',' + (tone * 0.5 | 0) + ')';
      g.fillRect(x + 1, 0, 18, s);
      g.fillStyle = 'rgba(30,20,10,0.5)';
      g.fillRect(x, 0, 1, s);
    }
    grain(g, s, 2200, 0.13);
    return canvasTex(c, true);
  }

  // ---------- leak geometry: ceiling leak centre projected to roof ----------
  var LC = [2.4, -1.2];                 // leak centre
  var RING_R = 1.5;                     // Ø3 m treatment zone
  // checkerboard injection grid: 0.75 m staggered spacing across the Ø3 m
  // zone — centre hole, 4 diagonals, 4 cardinals on the perimeter
  var GRID = [[0, 0], [-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75], [-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5]];
  var MARKS = [], SCANS = [];
  GRID.forEach(function (o) { MARKS.push([LC[0] + o[0], LC[1] + o[1]]); });
  SCANS = [[LC[0] + 0.15, LC[1] + 0.1], [LC[0] - 0.95, LC[1] + 0.75], [LC[0] + 0.85, LC[1] - 0.85]];

  // ---------- floor decal system ----------
  var DEC = { x0: -2.6, z0: -5.8, w: 10.4, h: 10.4, px: COARSE ? 512 : 1024 };
  var PXM = DEC.px / DEC.w;             // pixels per metre
  function w2c(x, z) { return [(x - DEC.x0) * PXM, (z - DEC.z0) / DEC.h * DEC.px]; }
  function buildDecal(scene) {
    var c = makeCanvas(DEC.px), g = c.getContext('2d');
    var tex = canvasTex(c, true);
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    var m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    var plane = new THREE.Mesh(new THREE.PlaneGeometry(DEC.w, DEC.h), m);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(DEC.x0 + DEC.w / 2, 0.012, DEC.z0 + DEC.h / 2);
    plane.renderOrder = 2;
    scene.add(plane);

    var lc = w2c(LC[0], LC[1]);
    var ringPx = RING_R * PXM;

    function update(st) {
      g.clearRect(0, 0, DEC.px, DEC.px);
      // damp staining radiating from the leak centre — the only surface
      // evidence; the membrane failure itself is invisible from above
      if (st.wet > 0.01) {
        [[0, 0, 1.9], [0.6, 0.4, 1.1], [-0.7, 0.5, 1.0], [0.3, -0.8, 0.9], [-0.3, -0.4, 1.3]].forEach(function (o) {
          var p = w2c(LC[0] + o[0], LC[1] + o[1]);
          var r = o[2] * PXM;
          var gd = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
          gd.addColorStop(0, 'rgba(46,50,48,' + (0.34 * st.wet).toFixed(3) + ')');
          gd.addColorStop(0.7, 'rgba(46,50,48,' + (0.18 * st.wet).toFixed(3) + ')');
          gd.addColorStop(1, 'rgba(46,50,48,0)');
          g.fillStyle = gd; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill();
        });
        // efflorescence halo at the drying edge of the damp patch
        g.save();
        g.strokeStyle = 'rgba(228,226,214,' + (0.16 * st.wet).toFixed(3) + ')';
        g.lineWidth = 9;
        g.beginPath(); g.arc(lc[0], lc[1], 1.95 * PXM, 0, Math.PI * 2); g.stroke();
        g.restore();
      }
      // survey guide: Ø3 m zone + checkerboard grid, projected from ceiling readings
      if (st.surveyed) {
        g.save();
        g.strokeStyle = 'rgba(254,218,72,0.55)';
        g.lineWidth = 3;
        g.setLineDash([14, 10]);
        g.beginPath(); g.arc(lc[0], lc[1], ringPx, 0, Math.PI * 2); g.stroke();
        // staggered grid construction lines
        g.lineWidth = 1.5;
        g.setLineDash([6, 8]);
        g.strokeStyle = 'rgba(254,218,72,0.32)';
        [-1.5, -0.75, 0, 0.75, 1.5].forEach(function (o) {
          var px2 = o * PXM;
          g.beginPath(); g.moveTo(lc[0] + px2, lc[1] - ringPx); g.lineTo(lc[0] + px2, lc[1] + ringPx); g.stroke();
          g.beginPath(); g.moveTo(lc[0] - ringPx, lc[1] + px2); g.lineTo(lc[0] + ringPx, lc[1] + px2); g.stroke();
        });
        g.setLineDash([]);
        g.lineWidth = 2.5;
        g.strokeStyle = 'rgba(254,218,72,0.55)';
        g.beginPath(); g.moveTo(lc[0] - 14, lc[1]); g.lineTo(lc[0] + 14, lc[1]); g.stroke();
        g.beginPath(); g.moveTo(lc[0], lc[1] - 14); g.lineTo(lc[0], lc[1] + 14); g.stroke();
        g.font = '700 22px Georgia';
        g.fillStyle = 'rgba(254,218,72,0.6)';
        g.textAlign = 'center';
        g.fillText('\u00d8 3 m', lc[0], lc[1] - ringPx - 12);
        g.restore();
      }
      // resin: amber blobs growing from each packer, merging across the grid
      var avg = 0;
      st.fills.forEach(function (f) { avg += f / st.fills.length; });
      st.fills.forEach(function (f, i) {
        if (f <= 0) return;
        var mp = w2c(MARKS[i][0], MARKS[i][1]);
        var r = (0.2 + f * 0.72) * PXM;
        var gd = g.createRadialGradient(mp[0], mp[1], 0, mp[0], mp[1], r);
        gd.addColorStop(0, 'rgba(226,178,58,' + (0.8 * f).toFixed(2) + ')');
        gd.addColorStop(0.6, 'rgba(226,178,58,' + (0.5 * f).toFixed(2) + ')');
        gd.addColorStop(1, 'rgba(226,178,58,0)');
        g.fillStyle = gd; g.beginPath(); g.arc(mp[0], mp[1], r, 0, 7); g.fill();
      });
      // saturation pool spreading inward to cover the leak centre
      if (avg > 0.15) {
        var rr = (avg - 0.15) / 0.85 * (RING_R + 0.5) * PXM;
        var gd2 = g.createRadialGradient(lc[0], lc[1], 0, lc[0], lc[1], Math.max(rr, 1));
        gd2.addColorStop(0, 'rgba(226,178,58,' + (0.65 * avg).toFixed(2) + ')');
        gd2.addColorStop(1, 'rgba(226,178,58,0)');
        g.fillStyle = gd2; g.beginPath(); g.arc(lc[0], lc[1], Math.max(rr, 1), 0, 7); g.fill();
      }
      // marks
      st.marks.forEach(function (i) {
        if (st.caps.indexOf(i) >= 0) return;
        var p = w2c(MARKS[i][0], MARKS[i][1]);
        g.strokeStyle = 'rgba(254,218,72,0.95)';
        g.lineWidth = 5; g.lineCap = 'round';
        var r = 12;
        g.beginPath(); g.moveTo(p[0] - r, p[1] - r); g.lineTo(p[0] + r, p[1] + r); g.stroke();
        g.beginPath(); g.moveTo(p[0] + r, p[1] - r); g.lineTo(p[0] - r, p[1] + r); g.stroke();
      });
      // holes
      st.holes.forEach(function (i) {
        var p = w2c(MARKS[i][0], MARKS[i][1]);
        var gd3 = g.createRadialGradient(p[0], p[1], 0, p[0], p[1], 16);
        gd3.addColorStop(0, 'rgba(190,184,170,0.5)'); gd3.addColorStop(1, 'rgba(190,184,170,0)');
        g.fillStyle = gd3; g.beginPath(); g.arc(p[0], p[1], 16, 0, 7); g.fill();
        g.fillStyle = 'rgba(12,10,8,0.95)';
        g.beginPath(); g.arc(p[0], p[1], 6.5, 0, 7); g.fill();
      });
      // mortar caps
      st.caps.forEach(function (i) {
        var p = w2c(MARKS[i][0], MARKS[i][1]);
        g.fillStyle = 'rgba(168,160,146,0.95)';
        g.beginPath(); g.arc(p[0], p[1], 9, 0, 7); g.fill();
        g.fillStyle = 'rgba(120,112,98,0.5)';
        g.beginPath(); g.arc(p[0] + 1.5, p[1] + 1.5, 6, 0, 7); g.fill();
      });
      tex.needsUpdate = true;
    }
    return { update: update, plane: plane };
  }

  // ---------- sky / city (bright sunny rooftop cityscape) ----------
  // Deep azure zenith fading to a pale, slightly warm horizon haze — the
  // Osaka-skyline look from the reference: clean blue, crisp white cumulus.
  function buildSky(scene) {
    var c = makeCanvas(64, 512), g = c.getContext('2d');
    var gd = g.createLinearGradient(0, 0, 0, 512);
    gd.addColorStop(0.00, '#1f6fc4');   // zenith — deep azure
    gd.addColorStop(0.34, '#2f86d6');
    gd.addColorStop(0.60, '#69b0e6');   // mid sky
    gd.addColorStop(0.82, '#bcdcf2');   // approaching horizon
    gd.addColorStop(1.00, '#e9f1f4');   // horizon haze (pale, slightly warm)
    g.fillStyle = gd; g.fillRect(0, 0, 64, 512);
    var tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })));

    // --- realistic cumulus cloud sprite: bright sunlit tops, soft grey base ---
    function makeCumulus() {
      var s = 256, cc = makeCanvas(s, s), cg = cc.getContext('2d');
      // build a flat-bottomed, rounded-top cluster of overlapping puffs
      var cx = s / 2, baseY = s * 0.62, puffs = 9 + (rnd() * 5 | 0);
      var blobs = [];
      for (var p = 0; p < puffs; p++) {
        var t = p / (puffs - 1);
        var px = cx + (t - 0.5) * s * 0.72 + (rnd() - 0.5) * s * 0.1;
        var lift = Math.sin(t * Math.PI) * s * 0.2;        // dome the tops up
        var py = baseY - lift - rnd() * s * 0.06;
        var pr = (s * 0.13) + Math.sin(t * Math.PI) * s * 0.11 + rnd() * s * 0.04;
        blobs.push([px, py, pr]);
      }
      // soft grey undersides first
      blobs.forEach(function (b) {
        var gr = cg.createRadialGradient(b[0], b[1] + b[2] * 0.35, b[2] * 0.2, b[0], b[1] + b[2] * 0.35, b[2] * 1.25);
        gr.addColorStop(0, 'rgba(176,192,206,0.55)');
        gr.addColorStop(1, 'rgba(176,192,206,0)');
        cg.fillStyle = gr; cg.beginPath(); cg.arc(b[0], b[1] + b[2] * 0.3, b[2] * 1.25, 0, 7); cg.fill();
      });
      // bright sunlit bodies on top
      blobs.forEach(function (b) {
        var gr = cg.createRadialGradient(b[0], b[1] - b[2] * 0.3, b[2] * 0.1, b[0], b[1], b[2] * 1.1);
        gr.addColorStop(0, 'rgba(255,255,255,0.98)');
        gr.addColorStop(0.6, 'rgba(250,252,255,0.9)');
        gr.addColorStop(1, 'rgba(245,248,252,0)');
        cg.fillStyle = gr; cg.beginPath(); cg.arc(b[0], b[1], b[2], 0, 7); cg.fill();
      });
      var t2 = new THREE.CanvasTexture(cc); t2.encoding = THREE.sRGBEncoding;
      return t2;
    }
    var cloudTexA = makeCumulus(), cloudTexB = makeCumulus(), cloudTexC = makeCumulus();
    var texes = [cloudTexA, cloudTexB, cloudTexC];
    // scatter cumulus across the upper sky dome
    for (var i = 0; i < 16; i++) {
      var ang = i / 16 * Math.PI * 2 + rnd() * 0.5;
      var rad = 180 + rnd() * 70;
      var sz = 70 + rnd() * 90;
      var cl = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz * 0.6),
        new THREE.MeshBasicMaterial({ map: texes[i % 3], transparent: true, opacity: 0.86 + rnd() * 0.14, depthWrite: false, fog: false }));
      cl.position.set(Math.cos(ang) * rad, 70 + rnd() * 95, Math.sin(ang) * rad);
      cl.lookAt(0, 30, 0);
      scene.add(cl);
    }
  }
  function buildCity(scene) {
    var winTex = genWindows(false), winDark = genWindows(true), brick = genBrick(), planks = genPlanks();
    var g = new THREE.Group();
    function waterTank(parent, x, y, z, s) {
      var tk = new THREE.Group();
      var planksM = new THREE.MeshStandardMaterial({ map: planks, roughness: 0.85, envMapIntensity: 0.5 });
      var body = new THREE.Mesh(new THREE.CylinderGeometry(1.4 * s, 1.4 * s, 2.2 * s, 20), planksM);
      body.position.y = 2.4 * s; tk.add(body);
      var roofc = new THREE.Mesh(new THREE.ConeGeometry(1.6 * s, 0.9 * s, 20),
        new THREE.MeshStandardMaterial({ color: 0x3a3633, roughness: 0.78, metalness: 0.25, envMapIntensity: 0.55 }));
      roofc.position.y = 3.95 * s; tk.add(roofc);
      for (var l = 0; l < 4; l++) {
        var a2 = l / 4 * Math.PI * 2 + 0.4;
        var leg = new THREE.Mesh(new THREE.BoxGeometry(0.12 * s, 1.4 * s, 0.12 * s),
          new THREE.MeshStandardMaterial({ color: 0x2e2c28, roughness: 0.6, metalness: 0.6, envMapIntensity: 0.6 }));
        leg.position.set(Math.cos(a2) * 1.0 * s, 0.7 * s, Math.sin(a2) * 1.0 * s);
        tk.add(leg);
      }
      tk.position.set(x, y, z);
      parent.add(tk);
    }
    // near ring: detailed rooftops with parapets and clutter
    for (var i = 0; i < 16; i++) {
      var ang = i / 16 * Math.PI * 2 + rnd() * 0.25;
      var rad = 38 + rnd() * 32;
      var w = 11 + rnd() * 9, h = 6 + rnd() * 22, dpt = 11 + rnd() * 8;
      var useBrick = rnd() < 0.45;
      var t = (useBrick ? brick : (rnd() < 0.5 ? winTex : winDark)).clone(); t.needsUpdate = true;
      t.repeat.set(Math.max(1, Math.round(w / (useBrick ? 4 : 6))), Math.max(1, Math.round(h / (useBrick ? 4 : 6))));
      var bx = Math.cos(ang) * rad, bz = Math.sin(ang) * rad;
      var b = new THREE.Mesh(new THREE.BoxGeometry(w, h, dpt), new THREE.MeshStandardMaterial({ map: t, roughness: useBrick ? 0.82 : 0.42, metalness: useBrick ? 0.0 : 0.35, envMapIntensity: useBrick ? 0.7 : 1.15 }));
      b.position.set(bx, h / 2 - 16, bz);
      g.add(b);
      var topY = h - 16;
      // parapet lip
      var lip = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.7, dpt + 0.5),
        new THREE.MeshStandardMaterial({ color: 0xc9c4ba, roughness: 0.85, envMapIntensity: 0.7 }));
      lip.position.set(bx, topY + 0.35, bz);
      g.add(lip);
      // rooftop clutter
      if (rnd() < 0.55) waterTank(g, bx + (rnd() - 0.5) * w * 0.4, topY + 0.6, bz + (rnd() - 0.5) * dpt * 0.4, 0.9 + rnd() * 0.5);
      var nAC = 1 + (rnd() * 3 | 0);
      for (var k = 0; k < nAC; k++) {
        var acb = new THREE.Mesh(new THREE.BoxGeometry(1.4 + rnd(), 0.9, 1 + rnd() * 0.6),
          new THREE.MeshStandardMaterial({ color: rnd() < 0.5 ? 0x8b8f90 : 0x6e7270, roughness: 0.5, metalness: 0.4, envMapIntensity: 0.75 }));
        acb.position.set(bx + (rnd() - 0.5) * w * 0.55, topY + 1.05, bz + (rnd() - 0.5) * dpt * 0.55);
        g.add(acb);
      }
    }
    // far ring: silhouettes in haze
    for (i = 0; i < 26; i++) {
      var ang2 = i / 26 * Math.PI * 2 + rnd() * 0.2;
      var rad2 = 80 + rnd() * 80;
      var w2 = 12 + rnd() * 18, h2 = 14 + rnd() * 42, d2 = 12 + rnd() * 14;
      var t2 = winDark.clone(); t2.needsUpdate = true;
      t2.repeat.set(Math.max(1, Math.round(w2 / 6)), Math.max(1, Math.round(h2 / 6)));
      var b2 = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2),
        new THREE.MeshStandardMaterial({ map: t2, roughness: 0.55, metalness: 0.3, envMapIntensity: 0.9 }));
      b2.position.set(Math.cos(ang2) * rad2, h2 / 2 - 20, Math.sin(ang2) * rad2);
      g.add(b2);
    }
    scene.add(g);
    return { planks: planks };
  }
  function buildEnvMap(renderer, scene) {
    var pmrem = new THREE.PMREMGenerator(renderer);
    var env = new THREE.Scene();
    // blue-sky environment so glass towers & metal reflect a sunny sky
    env.background = new THREE.Color(0x4e92d4);
    function panel(hex, mult, w, h, pos, rx, ry) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(mult), side: THREE.DoubleSide }));
      m.position.set(pos[0], pos[1], pos[2]); m.rotation.set(rx || 0, ry || 0, 0);
      env.add(m);
    }
    panel(0xfff6e2, 6.0, 14, 8, [5, 12, 2], -Math.PI / 2.2, Math.PI / 7);  // sun + bright cloud
    panel(0xbfe0f6, 3.0, 18, 12, [-10, 6, -4], 0, Math.PI / 2.5);          // blue sky wall
    panel(0x8fc4ee, 2.2, 20, 9, [8, 4, -8], 0, -Math.PI / 3);              // blue sky wall
    panel(0x9a8f78, 1.0, 16, 5, [0, -7, 8], Math.PI / 3, 0);               // warm ground bounce
    var rt = pmrem.fromScene(env, 0.03);
    scene.environment = rt.texture;
    pmrem.dispose();
  }

  // ---------- roof + props ----------
  function buildRoof(scene, mats, planksTex) {
    var colliders = [];
    var tiles = genTileFloor();
    tiles.map.repeat.set(6, 4); tiles.nrm.repeat.set(6, 4);
    var floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 16),
      new THREE.MeshStandardMaterial({ map: tiles.map, normalMap: tiles.nrm, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.55, envMapIntensity: 0.65 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // non-repeating dirt / weathering overlay
    var dirtC = makeCanvas(1024), dg2 = dirtC.getContext('2d');
    mottle(dg2, 1024, 16, ['52,48,40', '70,66,56'], 60, 220, 0.05, 0.11);
    // grime collected along parapet edges
    [[0, 0, 1024, 46], [0, 978, 1024, 46], [0, 0, 46, 1024], [978, 0, 46, 1024]].forEach(function (r) {
      var gd = r[2] > r[3]
        ? dg2.createLinearGradient(0, r[1] + (r[1] ? r[3] : 0), 0, r[1] + (r[1] ? 0 : r[3]))
        : dg2.createLinearGradient(r[0] + (r[0] ? r[2] : 0), 0, r[0] + (r[0] ? 0 : r[2]), 0);
      gd.addColorStop(0, 'rgba(48,44,36,0.22)'); gd.addColorStop(1, 'rgba(48,44,36,0)');
      dg2.fillStyle = gd; dg2.fillRect(r[0], r[1], r[2], r[3]);
    });
    var dirt = new THREE.Mesh(new THREE.PlaneGeometry(24, 16),
      new THREE.MeshBasicMaterial({ map: canvasTex(dirtC, true), transparent: true, depthWrite: false }));
    dirt.rotation.x = -Math.PI / 2;
    dirt.position.y = 0.006;
    dirt.renderOrder = 1;
    scene.add(dirt);

    var conc = genConcrete('#a8a69c');
    function concMat(rx, ry) {
      var map = conc.map.clone(); map.needsUpdate = true; map.repeat.set(rx, ry);
      var nrm = conc.nrm.clone(); nrm.needsUpdate = true; nrm.repeat.set(rx, ry);
      return new THREE.MeshStandardMaterial({ map: map, normalMap: nrm, normalScale: new THREE.Vector2(0.85, 0.85), roughness: 0.9, envMapIntensity: 0.45 });
    }
    [[0, -8.15, 24.6, 0.3, 0], [0, 8.15, 24.6, 0.3, 0], [-12.15, 0, 0.3, 16, 0], [12.15, 0, 0.3, 16, 0]].forEach(function (p) {
      var wall = new THREE.Mesh(new THREE.BoxGeometry(p[2], 1.15, p[3]), concMat(Math.max(p[2], p[3]) / 2, 0.6));
      wall.position.set(p[0], 0.575, p[1]);
      wall.castShadow = true; wall.receiveShadow = true;
      scene.add(wall);
      var cop = new THREE.Mesh(new THREE.BoxGeometry(p[2] + 0.12, 0.08, p[3] + 0.12), concMat(Math.max(p[2], p[3]) / 2, 0.3));
      cop.position.set(p[0], 1.19, p[1]);
      cop.castShadow = true;
      scene.add(cop);
    });

    // stair bulkhead with door (spawn point)
    var bk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 2.2), concMat(2, 1.4));
    bk.position.set(-10.2, 1.3, 6.6);
    bk.castShadow = true; bk.receiveShadow = true;
    scene.add(bk);
    colliders.push({ x: -10.2, z: 6.6, r: 2.1 });
    var doorC = makeCanvas(128, 256), dg = doorC.getContext('2d');
    dg.fillStyle = '#2a2c2e'; dg.fillRect(0, 0, 128, 256);
    dg.strokeStyle = '#46484a'; dg.lineWidth = 6; dg.strokeRect(8, 8, 112, 240);
    dg.fillStyle = '#c9ccd0'; dg.fillRect(96, 124, 16, 5);
    var door = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.1),
      new THREE.MeshStandardMaterial({ map: canvasTex(doorC, true), roughness: 0.6, metalness: 0.3 }));
    door.position.set(-10.2, 1.05, 5.49);
    scene.add(door);

    // on-roof water tower (rooftop landmark)
    var wt = new THREE.Group();
    var planksM = new THREE.MeshStandardMaterial({ map: planksTex, roughness: 0.85, envMapIntensity: 0.4 });
    var tank = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.7, 16), planksM);
    tank.position.y = 2.5; tank.castShadow = true; wt.add(tank);
    [2.0, 2.55, 3.1].forEach(function (by) {
      var band = new THREE.Mesh(new THREE.TorusGeometry(1.07, 0.025, 8, 24), mats.steelDark);
      band.rotation.x = Math.PI / 2; band.position.y = by; wt.add(band);
    });
    var wroof = new THREE.Mesh(new THREE.ConeGeometry(1.25, 0.7, 16),
      new THREE.MeshStandardMaterial({ color: 0x3a3633, roughness: 0.8 }));
    wroof.position.y = 3.7; wroof.castShadow = true; wt.add(wroof);
    for (var l = 0; l < 4; l++) {
      var a2 = l / 4 * Math.PI * 2 + 0.4;
      var leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.7, 0.1),
        new THREE.MeshStandardMaterial({ color: 0x2e2c28, roughness: 0.7, metalness: 0.5 }));
      leg.position.set(Math.cos(a2) * 0.8, 0.85, Math.sin(a2) * 0.8);
      leg.castShadow = true;
      wt.add(leg);
    }
    wt.position.set(9.3, 0, -5.4);
    scene.add(wt);
    colliders.push({ x: 9.3, z: -5.4, r: 1.45 });

    // mushroom vents
    [[-2.2, -7.0], [7.6, 6.6]].forEach(function (vp) {
      var v = new THREE.Group();
      var pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.55, 14), concMat(0.6, 0.4));
      pipe.position.y = 0.27; pipe.castShadow = true; v.add(pipe);
      var capm = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.22, 14),
        new THREE.MeshStandardMaterial({ color: 0x76726a, roughness: 0.6, metalness: 0.4 }));
      capm.position.y = 0.62; capm.castShadow = true; v.add(capm);
      v.position.set(vp[0], 0, vp[1]);
      scene.add(v);
      colliders.push({ x: vp[0], z: vp[1], r: 0.4 });
    });

    // AC unit
    var ac = new THREE.Group();
    var acBody = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 1.0),
      new THREE.MeshStandardMaterial({ color: 0xa9adab, roughness: 0.5, metalness: 0.4, envMapIntensity: 0.8 }));
    acBody.position.y = 0.55; acBody.castShadow = true; acBody.receiveShadow = true;
    ac.add(acBody);
    var fan = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.7, metalness: 0.3 }));
    fan.position.set(-0.3, 1.05, 0); ac.add(fan);
    ac.position.set(-5.5, 0, -5.2);
    scene.add(ac);
    colliders.push({ x: -5.5, z: -5.2, r: 1.25 });

    // supply crate
    var crateC = makeCanvas(256), cg = crateC.getContext('2d');
    cg.fillStyle = '#3E2D01'; cg.fillRect(0, 0, 256, 256);
    cg.strokeStyle = 'rgba(236,176,0,0.6)'; cg.lineWidth = 4; cg.strokeRect(10, 10, 236, 236);
    cg.fillStyle = '#ECB000'; cg.font = '700 30px Georgia'; cg.textAlign = 'center';
    cg.fillText('TOUCHSTONE', 128, 118);
    cg.font = '400 16px Helvetica';
    cg.fillStyle = '#FEDA48';
    cg.fillText('UT-230 / 2K PU RESIN', 128, 150);
    var crate = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.8, 0.8),
      new THREE.MeshStandardMaterial({ map: canvasTex(crateC, true), roughness: 0.8 }));
    crate.position.set(-8.0, 0.4, 3.4);
    crate.rotation.y = 0.35;
    crate.castShadow = true; crate.receiveShadow = true;
    scene.add(crate);
    colliders.push({ x: -8.0, z: 3.4, r: 0.95 });

    // injection pump station — 2K piston pump on an aluminium frame
    var pump = new THREE.Group();
    var alu = new THREE.MeshStandardMaterial({ color: 0xc6cacf, roughness: 0.3, metalness: 0.85, envMapIntensity: 1.1 });
    var pumpBlack = new THREE.MeshStandardMaterial({ color: 0x232527, roughness: 0.55, metalness: 0.3, envMapIntensity: 0.7 });
    var pumpWhite = new THREE.MeshStandardMaterial({ color: 0xeceee9, roughness: 0.45, metalness: 0.05, envMapIntensity: 0.7 });
    function pPart(geo, m, p, r) {
      var ms = new THREE.Mesh(geo, m);
      ms.position.set(p[0], p[1], p[2]);
      if (r) ms.rotation.set(r[0], r[1], r[2]);
      ms.castShadow = true;
      pump.add(ms); return ms;
    }
    // frame legs + feet + deck
    [[0.3, 0.21], [-0.3, 0.21], [0.3, -0.21], [-0.3, -0.21]].forEach(function (lp) {
      pPart(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 12), alu, [lp[0], 0.36, lp[1]]);
      pPart(new THREE.CylinderGeometry(0.035, 0.045, 0.02, 12), pumpBlack, [lp[0], 0.01, lp[1]]);
    });
    pPart(new THREE.BoxGeometry(0.72, 0.035, 0.5), alu, [0, 0.74, 0]);
    pPart(new THREE.BoxGeometry(0.66, 0.03, 0.03), alu, [0, 0.2, 0.21]);
    pPart(new THREE.BoxGeometry(0.66, 0.03, 0.03), alu, [0, 0.2, -0.21]);
    // vertical piston pump body with clamp ring
    pPart(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 22), alu, [-0.08, 0.95, 0]);
    pPart(new THREE.TorusGeometry(0.078, 0.012, 10, 24), pumpBlack, [-0.08, 0.86, 0], [Math.PI / 2, 0, 0]);
    pPart(new THREE.TorusGeometry(0.078, 0.012, 10, 24), pumpBlack, [-0.08, 1.05, 0], [Math.PI / 2, 0, 0]);
    // electric motor with cooling fins + end cap
    pPart(new THREE.CylinderGeometry(0.082, 0.082, 0.24, 22), pumpBlack, [0.18, 0.92, 0], [0, 0, Math.PI / 2]);
    for (var fi = 0; fi < 5; fi++) {
      pPart(new THREE.TorusGeometry(0.085, 0.006, 8, 24), pumpBlack, [0.1 + fi * 0.04, 0.92, 0], [0, Math.PI / 2, 0]);
    }
    pPart(new THREE.CylinderGeometry(0.05, 0.07, 0.05, 18), alu, [0.32, 0.92, 0], [0, 0, Math.PI / 2]);
    // material hopper with rolled rim + lid knob
    pPart(new THREE.CylinderGeometry(0.17, 0.13, 0.36, 22), pumpWhite, [-0.08, 1.32, 0]);
    pPart(new THREE.TorusGeometry(0.17, 0.012, 10, 26), pumpWhite, [-0.08, 1.49, 0], [Math.PI / 2, 0, 0]);
    pPart(new THREE.CylinderGeometry(0.175, 0.175, 0.02, 22), pumpWhite, [-0.08, 1.51, 0]);
    pPart(new THREE.SphereGeometry(0.022, 12, 8), pumpBlack, [-0.08, 1.535, 0]);
    // pressure gauge with face
    var pgC = makeCanvas(64), pgG = pgC.getContext('2d');
    pgG.fillStyle = '#f4f2ec'; pgG.beginPath(); pgG.arc(32, 32, 32, 0, 7); pgG.fill();
    pgG.strokeStyle = '#8e8e88'; pgG.lineWidth = 2;
    for (var ga = -2.2; ga <= 0.6; ga += 0.31) {
      pgG.beginPath();
      pgG.moveTo(32 + Math.cos(ga) * 23, 32 + Math.sin(ga) * 23);
      pgG.lineTo(32 + Math.cos(ga) * 28, 32 + Math.sin(ga) * 28);
      pgG.stroke();
    }
    pgG.strokeStyle = '#c0392b'; pgG.lineWidth = 3;
    pgG.beginPath(); pgG.moveTo(32, 32); pgG.lineTo(32 + Math.cos(-1.9) * 24, 32 + Math.sin(-1.9) * 24); pgG.stroke();
    var pgTex = new THREE.CanvasTexture(pgC); pgTex.encoding = THREE.sRGBEncoding;
    pPart(new THREE.CylinderGeometry(0.055, 0.055, 0.03, 20), alu, [-0.08, 1.13, 0.22], [Math.PI / 2, 0, 0]);
    var pgFace = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), new THREE.MeshBasicMaterial({ map: pgTex }));
    pgFace.position.set(-0.08, 1.13, 0.236); pump.add(pgFace);
    pPart(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 10), alu, [-0.08, 1.08, 0.16], [Math.PI / 3, 0, 0]);
    // outlet manifold + ball valve with lever
    pPart(new THREE.BoxGeometry(0.07, 0.06, 0.07), alu, [-0.08, 0.76, 0.12]);
    pPart(new THREE.CylinderGeometry(0.022, 0.022, 0.1, 12), alu, [-0.08, 0.76, 0.2], [Math.PI / 2, 0, 0]);
    pPart(new THREE.BoxGeometry(0.012, 0.07, 0.014), new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.5 }), [-0.08, 0.81, 0.22]);
    // power cord
    var cordPts = [new THREE.Vector3(0.33, 0.88, 0.02), new THREE.Vector3(0.46, 0.4, 0.12), new THREE.Vector3(0.55, 0.03, 0.3), new THREE.Vector3(0.4, 0.025, 0.7)];
    var cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cordPts), 24, 0.011, 8), pumpBlack);
    cord.castShadow = true; pump.add(cord);
    pump.position.set(6.4, 0, -2.9);
    pump.rotation.y = -0.5;
    scene.add(pump);
    colliders.push({ x: 6.4, z: -2.9, r: 0.85 });
    // delivery hose: coiled at the pump, then running to the work zone
    var coilPts = [];
    for (var ci = 0; ci <= 30; ci++) {
      var ca = ci / 30 * Math.PI * 5;
      coilPts.push(new THREE.Vector3(6.0 - ci * 0.004, 0.05 + 0.035 * (ci % 2 ? 1 : 0.4), -2.45 + Math.sin(ca) * 0.14 + ci * 0.004));
    }
    coilPts.push(new THREE.Vector3(5.3, 0.035, -2.0));
    coilPts.push(new THREE.Vector3(4.6, 0.035, -1.5));
    coilPts.push(new THREE.Vector3(4.2, 0.035, -1.1));
    var hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPts), 64, 0.02, 10),
      new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.7 }));
    hose.castShadow = true;
    scene.add(hose);

    // safety cones
    [[0.4, -4.2], [4.8, 1.8]].forEach(function (cp) {
      var cone = new THREE.Group();
      var cbase = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.34),
        new THREE.MeshStandardMaterial({ color: 0xc94f1e, roughness: 0.7 }));
      cbase.position.y = 0.02; cone.add(cbase);
      var cbody = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.5, 16),
        new THREE.MeshStandardMaterial({ color: 0xd9581f, roughness: 0.6 }));
      cbody.position.y = 0.28; cbody.castShadow = true; cone.add(cbody);
      var band2 = new THREE.Mesh(new THREE.ConeGeometry(0.098, 0.12, 16),
        new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.5 }));
      band2.position.y = 0.32; cone.add(band2);
      cone.position.set(cp[0], 0, cp[1]);
      scene.add(cone);
      colliders.push({ x: cp[0], z: cp[1], r: 0.3 });
    });

    // standing water at the leak centre — the visible symptom on the roof
    var puddles = [];
    [[LC[0] + 0.2, LC[1] + 0.15, 1.15, 0.45], [LC[0] - 0.8, LC[1] + 0.65, 0.55, 0.38], [LC[0] + 0.75, LC[1] - 0.7, 0.45, 0.35]].forEach(function (pp) {
      var pd = new THREE.Mesh(new THREE.CircleGeometry(pp[2], 36),
        new THREE.MeshStandardMaterial({ color: 0x3c444a, roughness: 0.06, metalness: 0, envMapIntensity: 1.4, transparent: true, opacity: pp[3] }));
      pd.rotation.x = -Math.PI / 2;
      pd.position.set(pp[0], 0.008, pp[1]);
      pd.renderOrder = 1;
      pd.userData.baseO = pp[3];
      scene.add(pd);
      puddles.push(pd);
    });
    var puddle = puddles[0];

    return { colliders: colliders, puddle: puddle, puddles: puddles, fan: fan };
  }

  // ---------- packer model ----------
  function makePacker(mats) {
    var g = new THREE.Group();
    function part(geo, m, y) {
      var p = new THREE.Mesh(geo, m);
      p.position.y = y; p.castShadow = true;
      g.add(p); return p;
    }
    part(new THREE.SphereGeometry(0.016, 14, 10), mats.steel, 0.205);
    part(new THREE.CylinderGeometry(0.009, 0.012, 0.024, 10), mats.steel, 0.185);
    part(new THREE.CylinderGeometry(0.024, 0.024, 0.1, 6), mats.steel, 0.115);
    part(new THREE.CylinderGeometry(0.017, 0.017, 0.016, 12), mats.steelDark, 0.058);
    part(new THREE.CylinderGeometry(0.024, 0.024, 0.085, 6), mats.steel, 0.012);
    part(new THREE.CylinderGeometry(0.03, 0.03, 0.018, 14), mats.steelDark, -0.035);
    return g;
  }

  // ---------- ghost X marks ----------
  function buildGhosts(scene) {
    var c = makeCanvas(64), g = c.getContext('2d');
    g.strokeStyle = '#FEDA48'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(14, 14); g.lineTo(50, 50); g.stroke();
    g.beginPath(); g.moveTo(50, 14); g.lineTo(14, 50); g.stroke();
    var tex = canvasTex(c, true);
    var ghosts = [];
    MARKS.forEach(function (p) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.set(p[0], 0.02, p[1]);
      m.renderOrder = 3;
      scene.add(m);
      ghosts.push(m);
    });
    return ghosts;
  }

  // ---------- particles ----------
  function buildParticles(scene) {
    var MAX = 360;
    var pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3);
    var vel = [], life = new Float32Array(MAX), flr = new Float32Array(MAX);
    for (var i = 0; i < MAX; i++) { vel.push([0, 0, 0]); life[i] = 0; flr[i] = 0.01; pos[i * 3 + 1] = -100; }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var sp = makeCanvas(32), sg = sp.getContext('2d');
    var gd = sg.createRadialGradient(16, 16, 0, 16, 16, 16);
    gd.addColorStop(0, 'rgba(255,255,255,1)'); gd.addColorStop(1, 'rgba(255,255,255,0)');
    sg.fillStyle = gd; sg.fillRect(0, 0, 32, 32);
    var mat = new THREE.PointsMaterial({ size: 0.05, map: new THREE.CanvasTexture(sp), transparent: true, opacity: 0.85, vertexColors: true, depthWrite: false });
    var pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    var head = 0;
    function spawn(p, n, color, spread, up, floorAt) {
      var cc = new THREE.Color(color);
      for (var k = 0; k < n; k++) {
        var i2 = head; head = (head + 1) % MAX;
        pos[i2 * 3] = p.x + (Math.random() - 0.5) * 0.06;
        pos[i2 * 3 + 1] = p.y + Math.random() * 0.03;
        pos[i2 * 3 + 2] = p.z + (Math.random() - 0.5) * 0.06;
        col[i2 * 3] = cc.r; col[i2 * 3 + 1] = cc.g; col[i2 * 3 + 2] = cc.b;
        vel[i2] = [(Math.random() - 0.5) * spread, up * (0.5 + Math.random() * 0.8), (Math.random() - 0.5) * spread];
        life[i2] = 0.5 + Math.random() * 0.5;
        flr[i2] = floorAt === undefined ? 0.01 : floorAt;
      }
    }
    function update(dt) {
      var dirty = false;
      for (var i2 = 0; i2 < MAX; i2++) {
        if (life[i2] <= 0) continue;
        dirty = true;
        life[i2] -= dt;
        vel[i2][1] -= 2.4 * dt;
        pos[i2 * 3] += vel[i2][0] * dt;
        pos[i2 * 3 + 1] += vel[i2][1] * dt;
        pos[i2 * 3 + 2] += vel[i2][2] * dt;
        if (pos[i2 * 3 + 1] < flr[i2]) { pos[i2 * 3 + 1] = flr[i2]; vel[i2][1] = 0; vel[i2][0] *= 0.8; vel[i2][2] *= 0.8; }
        if (life[i2] <= 0) pos[i2 * 3 + 1] = -100;
      }
      if (dirty) geo.attributes.position.needsUpdate = true;
    }
    return { spawn: spawn, update: update };
  }

  // ---------- viewmodels ----------
  function buildViewmodels(camera, mats) {
    var root = new THREE.Group();
    camera.add(root);
    root.position.set(0.26, -0.24, -0.5);
    var refs = { root: root };
    function vm() {
      var g = new THREE.Group();
      g.visible = false;
      root.add(g);
      return g;
    }
    function box(g, w, h, d, m, p, r) {
      var b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(p[0], p[1], p[2]);
      if (r) b.rotation.set(r[0], r[1], r[2]);
      g.add(b); return b;
    }
    function cyl(g, r1, r2, h, seg, m, p, rot) {
      var b = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
      b.position.set(p[0], p[1], p[2]);
      if (rot) b.rotation.set(rot[0], rot[1], rot[2]);
      g.add(b); return b;
    }
    var dark = new THREE.MeshStandardMaterial({ color: 0x222426, roughness: 0.6, metalness: 0.2, envMapIntensity: 0.7 });
    var rubber = new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.85, metalness: 0.05, envMapIntensity: 0.5 });
    var yellow = new THREE.MeshStandardMaterial({ color: 0xECB000, roughness: 0.45, envMapIntensity: 0.9 });

    // 1 — moisture meter
    var meter = vm();
    box(meter, 0.075, 0.15, 0.035, dark, [0, 0, 0]);
    var scrC = makeCanvas(64, 64), scrG = scrC.getContext('2d');
    var scrTex = new THREE.CanvasTexture(scrC); scrTex.encoding = THREE.sRGBEncoding;
    var screen = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.05),
      new THREE.MeshBasicMaterial({ map: scrTex }));
    screen.position.set(0, 0.03, 0.0185); screen.rotation.x = -0.12;
    meter.add(screen);
    cyl(meter, 0.006, 0.004, 0.07, 8, mats.steel, [0, 0.105, -0.005]);
    meter.rotation.set(-0.5, 0.15, 0);
    refs.meterScreen = {
      draw: function (v, active) {
        scrG.fillStyle = '#101c12'; scrG.fillRect(0, 0, 64, 64);
        scrG.fillStyle = active ? '#7CFC9A' : '#3f6b4c';
        scrG.font = '700 24px monospace'; scrG.textAlign = 'center';
        scrG.fillText(Math.round(v * 100) + '%', 32, 30);
        var bars = Math.round(v * 8);
        for (var b2 = 0; b2 < 8; b2++) {
          scrG.fillStyle = b2 < bars ? '#7CFC9A' : '#23402c';
          scrG.fillRect(6 + b2 * 7, 44, 5, 12);
        }
        scrTex.needsUpdate = true;
      }
    };

    // 2 — paint marker
    var marker = vm();
    cyl(marker, 0.014, 0.014, 0.13, 12, yellow, [0, 0, 0]);
    cyl(marker, 0.006, 0.013, 0.025, 12, dark, [0, -0.077, 0]);
    cyl(marker, 0.0148, 0.0148, 0.02, 12, dark, [0, 0.07, 0]);
    marker.rotation.set(-1.0, 0, 0.2);

    // 3 — SDS rotary hammer drill
    var drill = vm();
    var dGreen = new THREE.MeshStandardMaterial({ color: 0x1f5c46, roughness: 0.45, metalness: 0.1, envMapIntensity: 0.9 });
    var dRubber = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.85, metalness: 0.05, envMapIntensity: 0.5 });
    // motor housing (rear) + end cap + vents
    cyl(drill, 0.034, 0.034, 0.15, 20, dGreen, [0, 0.02, 0.06], [Math.PI / 2, 0, 0]);
    cyl(drill, 0.028, 0.034, 0.028, 20, dRubber, [0, 0.02, 0.148], [Math.PI / 2, 0, 0]);
    box(drill, 0.062, 0.012, 0.05, dRubber, [0, 0.045, 0.06]);
    // gear housing (front, fatter) + taper neck
    cyl(drill, 0.04, 0.036, 0.075, 20, dRubber, [0, 0.02, -0.045], [Math.PI / 2, 0, 0]);
    cyl(drill, 0.027, 0.04, 0.032, 20, dGreen, [0, 0.02, -0.098], [Math.PI / 2, 0, 0]);
    // SDS chuck with rubber boot + steel collar
    cyl(drill, 0.019, 0.022, 0.055, 16, dRubber, [0, 0.02, -0.14], [Math.PI / 2, 0, 0]);
    var collar = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.006, 8, 18), mats.steelDark);
    collar.position.set(0, 0.02, -0.168); drill.add(collar);
    // bit + carbide tip
    var bit = cyl(drill, 0.0055, 0.0055, 0.22, 10, mats.steelDark, [0, 0.02, -0.285], [Math.PI / 2, 0, 0]);
    var tip = new THREE.Mesh(new THREE.ConeGeometry(0.0075, 0.018, 10), mats.steel);
    tip.rotation.x = -Math.PI / 2; tip.position.set(0, 0.02, -0.4); drill.add(tip);
    // pistol grip + trigger + battery pack
    box(drill, 0.034, 0.115, 0.05, dGreen, [0, -0.045, 0.115], [0.2, 0, 0]);
    box(drill, 0.026, 0.04, 0.045, dRubber, [0, -0.05, 0.117], [0.2, 0, 0]);
    box(drill, 0.013, 0.028, 0.016, mats.steelDark, [0, -0.022, 0.082], [0.3, 0, 0]);
    box(drill, 0.052, 0.038, 0.085, dRubber, [0, -0.118, 0.13]);
    // auxiliary side handle: clamp ring + bar + knob
    var clampRing = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.009, 8, 20), dRubber);
    clampRing.position.set(0, 0.02, -0.075); drill.add(clampRing);
    cyl(drill, 0.011, 0.011, 0.1, 12, dRubber, [-0.075, -0.01, -0.075], [0, 0, 1.05]);
    var knob = new THREE.Mesh(new THREE.SphereGeometry(0.015, 12, 8), dRubber);
    knob.position.set(-0.115, -0.035, -0.075); drill.add(knob);
    // depth-stop rod
    cyl(drill, 0.0035, 0.0035, 0.13, 8, mats.steel, [0.032, 0.048, -0.12], [Math.PI / 2, 0, 0]);
    drill.rotation.set(0, 0.06, 0);
    refs.drillBit = bit;
    refs.drill = drill;

    // 4 — packer + ratchet wrench (wrench cranks during seating)
    var packTool = vm();
    var held = makePacker(mats);
    held.scale.set(1.4, 1.4, 1.4);
    held.rotation.set(0.9, 0, 0.4);
    held.position.set(0, -0.02, 0);
    packTool.add(held);
    var wrench = new THREE.Group();
    var wHead = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 12), mats.steelDark);
    wHead.position.set(0, 0, 0); wrench.add(wHead);
    var wNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.02, 8), mats.steelDark);
    wNeck.position.set(0.013, 0.012, 0); wNeck.rotation.z = -1.2; wrench.add(wNeck);
    var wHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.0075, 0.0095, 0.13, 10), mats.steel);
    wHandle.position.set(0.085, 0.018, 0); wHandle.rotation.z = -1.45; wrench.add(wHandle);
    var wGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.05, 10), rubber);
    wGrip.position.set(0.145, 0.025, 0); wGrip.rotation.z = -1.45; wrench.add(wGrip);
    wrench.position.set(0.045, 0.075, -0.01);
    packTool.add(wrench);
    refs.packWrench = wrench;

    // 5 — 2K injection gun (grease-gun style with zerk coupler)
    var gun = vm();
    // barrel + machined front cap
    cyl(gun, 0.023, 0.023, 0.22, 18, mats.steel, [0, 0.012, -0.035], [Math.PI / 2, 0, 0]);
    cyl(gun, 0.0245, 0.0245, 0.018, 18, mats.steelDark, [0, 0.012, -0.148], [Math.PI / 2, 0, 0]);
    // high-pressure whip + coupler jaw
    cyl(gun, 0.006, 0.006, 0.075, 10, mats.steelDark, [0, 0.012, -0.195], [Math.PI / 2, 0, 0]);
    cyl(gun, 0.0095, 0.0095, 0.022, 10, mats.steel, [0, 0.012, -0.24], [Math.PI / 2, 0, 0]);
    cyl(gun, 0.012, 0.009, 0.014, 10, mats.steelDark, [0, 0.012, -0.256], [Math.PI / 2, 0, 0]);
    // rear cap + T-handle plunger
    cyl(gun, 0.0245, 0.0245, 0.016, 18, mats.steelDark, [0, 0.012, 0.078], [Math.PI / 2, 0, 0]);
    cyl(gun, 0.005, 0.005, 0.05, 8, mats.steel, [0, 0.012, 0.11], [Math.PI / 2, 0, 0]);
    cyl(gun, 0.006, 0.006, 0.07, 8, mats.steel, [0, 0.012, 0.135], [0, 0, Math.PI / 2]);
    var tCap1 = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), rubber);
    tCap1.position.set(0.035, 0.012, 0.135); gun.add(tCap1);
    var tCap2 = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), rubber);
    tCap2.position.set(-0.035, 0.012, 0.135); gun.add(tCap2);
    // grip + trigger lever
    box(gun, 0.03, 0.095, 0.042, dark, [0, -0.05, 0.045], [0.28, 0, 0]);
    box(gun, 0.011, 0.062, 0.014, mats.steelDark, [0, -0.032, 0.0], [0.42, 0, 0]);
    // line gauge on a tee block
    box(gun, 0.022, 0.024, 0.024, mats.steelDark, [0, 0.043, -0.09]);
    var dialC = makeCanvas(64), dialG = dialC.getContext('2d');
    var dialTex = new THREE.CanvasTexture(dialC); dialTex.encoding = THREE.sRGBEncoding;
    var dialFace = new THREE.Mesh(new THREE.CircleGeometry(0.02, 20), new THREE.MeshBasicMaterial({ map: dialTex }));
    dialFace.position.set(0, 0.068, -0.09); dialFace.rotation.x = -Math.PI / 2 + 0.35;
    gun.add(dialFace);
    cyl(gun, 0.022, 0.022, 0.012, 20, mats.steelDark, [0, 0.062, -0.09], [0.35, 0, 0]);
    refs.gunDial = {
      draw: function (v) {
        dialG.fillStyle = '#f4f2ec'; dialG.beginPath(); dialG.arc(32, 32, 32, 0, 7); dialG.fill();
        dialG.strokeStyle = '#9a9a94'; dialG.lineWidth = 2;
        for (var a2 = -2.2; a2 <= 0.6; a2 += 0.35) {
          dialG.beginPath();
          dialG.moveTo(32 + Math.cos(a2) * 24, 32 + Math.sin(a2) * 24);
          dialG.lineTo(32 + Math.cos(a2) * 28, 32 + Math.sin(a2) * 28);
          dialG.stroke();
        }
        var na = -2.2 + v * 2.8;
        dialG.strokeStyle = '#c0392b'; dialG.lineWidth = 3;
        dialG.beginPath(); dialG.moveTo(32, 32);
        dialG.lineTo(32 + Math.cos(na) * 25, 32 + Math.sin(na) * 25);
        dialG.stroke();
        dialTex.needsUpdate = true;
      }
    };
    var hosePts = [new THREE.Vector3(0, 0.015, 0.06), new THREE.Vector3(0.03, -0.08, 0.12), new THREE.Vector3(0.1, -0.3, 0.2)];
    var hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hosePts), 12, 0.012, 8),
      new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.7 }));
    gun.add(hose);

    // 6 — mortar trowel with loaded mortar
    var trowel = vm();
    var tBlade = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.006, 0.13), mats.steel);
    tBlade.position.set(0, -0.02, -0.05);
    trowel.add(tBlade);
    var tMortar = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0x8d867a, roughness: 1 }));
    tMortar.scale.set(1, 0.5, 1.2);
    tMortar.position.set(0, -0.005, -0.05);
    trowel.add(tMortar);
    cyl(trowel, 0.006, 0.006, 0.045, 8, mats.steelDark, [0, 0.005, 0.035], [0.7, 0, 0]);
    var tHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.09, 10),
      new THREE.MeshStandardMaterial({ color: 0x6b4e30, roughness: 0.6 }));
    tHandle.position.set(0, 0.035, 0.075);
    tHandle.rotation.x = 1.25;
    trowel.add(tHandle);
    trowel.rotation.set(-0.4, 0.1, 0);
    refs.trowel = trowel;

    refs.tools = [meter, marker, drill, packTool, gun, trowel];
    return refs;
  }

  // ---------- build everything ----------
  function build(renderer, scene, camera) {
    scene.fog = new THREE.Fog(0xd7e7f1, 70, 250);   // pale-blue atmospheric haze
    buildEnvMap(renderer, scene);
    buildSky(scene);
    var city = buildCity(scene);

    // sky-blue fill from above, warm pale bounce from below
    scene.add(new THREE.HemisphereLight(0x9cc6ee, 0x6a6354, 0.85));
    var sun = new THREE.DirectionalLight(0xfff2dc, 1.55);   // warm midday sun
    sun.position.set(26, 36, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(COARSE ? 1024 : 2048, COARSE ? 1024 : 2048);
    sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
    sun.shadow.camera.far = 90;
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
    scene.add(sun);

    var mats = {
      steel: new THREE.MeshStandardMaterial({ color: 0xd8dbdf, roughness: 0.22, metalness: 1.0, envMapIntensity: 1.2 }),
      steelDark: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.38, metalness: 0.95, envMapIntensity: 1.0 })
    };

    var roof = buildRoof(scene, mats, city.planks);
    var decal = buildDecal(scene);
    var ghosts = buildGhosts(scene);
    var particles = buildParticles(scene);
    var vms = buildViewmodels(camera, mats);
    scene.add(camera);

    var targets = [];
    MARKS.forEach(function (p, i) {
      var t = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6),
        new THREE.MeshBasicMaterial({ visible: false }));
      t.position.set(p[0], 0.12, p[1]);
      t.userData.idx = i;
      scene.add(t);
      targets.push(t);
    });
    var scanTargets = [];
    SCANS.forEach(function (p, i) {
      var t = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 6),
        new THREE.MeshBasicMaterial({ visible: false }));
      t.position.set(p[0], 0.1, p[1]);
      t.userData.idx = i;
      scene.add(t);
      scanTargets.push(t);
    });

    var packers = MARKS.map(function (p) {
      var pk = makePacker(mats);
      pk.position.set(p[0], -0.4, p[1]);
      pk.visible = false;
      scene.add(pk);
      return pk;
    });

    // drill-dust mounds (grow while drilling) + resin backflow beads
    var moundMat = new THREE.MeshStandardMaterial({ color: 0xbab3a3, roughness: 1 });
    var mounds = MARKS.map(function (p) {
      var m2 = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.035, 12), moundMat);
      m2.position.set(p[0] + 0.055, 0.012, p[1] + 0.04);
      m2.scale.set(0.001, 0.001, 0.001);
      m2.castShadow = true;
      scene.add(m2);
      return m2;
    });
    var beadMat = new THREE.MeshPhysicalMaterial({ color: 0xD9A510, emissive: 0x6a4c00, emissiveIntensity: 0.35, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.15, envMapIntensity: 1.1 });
    var beads = MARKS.map(function (p) {
      var b2 = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), beadMat.clone());
      b2.position.set(p[0], 0.02, p[1]);
      b2.scale.set(0.001, 0.001, 0.001);
      scene.add(b2);
      return b2;
    });

    return {
      colliders: roof.colliders,
      puddle: roof.puddle,
      puddles: roof.puddles,
      fan: roof.fan,
      decal: decal,
      ghosts: ghosts,
      particles: particles,
      vms: vms,
      targets: targets,
      scanTargets: scanTargets,
      packers: packers,
      mounds: mounds,
      beads: beads,
      MARKS: MARKS,
      SCANS: SCANS,
      LC: LC
    };
  }

  return { build: build };
})();
