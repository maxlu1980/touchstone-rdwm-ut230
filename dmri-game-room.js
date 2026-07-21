/* ===== DMRI Rooftop Operation — top-floor LIVING ROOM + stairwell v2 =====
   Lived-in living room under the leak: warm painted walls, oak plank
   floor, windows with daylight, sofa / rug / coffee table / TV / shelf,
   ordinary plaster ceiling with water-stain rings, buckets catching
   drips. Generous doorway and stair dimensions.
   window.DMRIRoom.build(scene, SCANS, LC) -> refs                       */
window.DMRIRoom = (function () {
  'use strict';

  var COARSE = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  // geometry constants
  var FY = -4.2;          // room floor
  var CY = -1.35;         // room ceiling (underside of roof slab)
  var RX0 = -1.5, RX1 = 6.5, RZ0 = -4.5, RZ1 = 2.5;   // room rect
  var SX0 = -7.6, SX1 = -1.5, SZ0 = -0.2, SZ1 = 1.8;  // stair corridor (2.0 m wide)
  var RISE = 2.3, RUN = 5.1;                          // stair rise / run
  var DOOR_Z0 = 0.1, DOOR_Z1 = 1.5;                   // doorway opening (1.4 m clear)
  var DOOR_H = 2.15;                                  // header height

  function floorY(x) {
    if (x >= RX0) return FY;
    return FY + Math.min((RX0 - x) / RUN, 1) * RISE;
  }

  function makeCanvas(s, h) { var c = document.createElement('canvas'); c.width = s; c.height = h || s; return c; }
  function tex(c) {
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = COARSE ? 4 : 8;
    t.encoding = THREE.sRGBEncoding;
    return t;
  }
  // linear-encoded texture (for normal / roughness maps — must NOT be sRGB)
  function texLin(c) {
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = COARSE ? 4 : 8;
    return t;
  }
  // grey-scale height canvas -> tangent-space normal map (matches the rooftop world's pipeline)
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
  // dedicated INTERIOR image-based-lighting probe — warm walls + one cool daylit
  // window wall — so metals, glass and the TV get believable reflections without the
  // rooftop sky (scene.environment) washing the room out white.
  function buildInteriorEnv(renderer) {
    var pmrem = new THREE.PMREMGenerator(renderer);
    var env = new THREE.Scene();
    env.background = new THREE.Color(0x8f8674);
    function panel(hex, mult, w, h, pos, rx, ry) {
      var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(mult), side: THREE.DoubleSide }));
      m.position.set(pos[0], pos[1], pos[2]); m.rotation.set(rx || 0, ry || 0, 0);
      env.add(m);
    }
    panel(0xdfe8ea, 3.2, 7, 4.5, [0, 1.6, -6], 0, 0);        // cool window daylight
    panel(0xcdbfa6, 1.0, 12, 7, [6, 1, 0], 0, -Math.PI / 2);  // warm side wall
    panel(0xcdbfa6, 0.9, 12, 7, [-6, 1, 0], 0, Math.PI / 2);  // warm side wall
    panel(0xe6e2d8, 0.85, 12, 8, [0, 5, 0], Math.PI / 2, 0);  // ceiling fill
    panel(0x5e421f, 0.55, 12, 8, [0, -3, 0], -Math.PI / 2, 0); // warm oak floor bounce
    var rt = pmrem.fromScene(env, 0.04);
    pmrem.dispose();
    return rt.texture;
  }

  function build(renderer, scene, SCANS, LC) {
    var g = new THREE.Group();
    var colliders = [];

    // ---------- textures ----------
    // warm painted wall
    var wallC = makeCanvas(256), wg = wallC.getContext('2d');
    wg.fillStyle = '#c9bda8'; wg.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 700; i++) {
      var v = 178 + (Math.random() * 30 | 0);
      wg.fillStyle = 'rgba(' + v + ',' + (v - 10) + ',' + (v - 28) + ',' + (0.03 + Math.random() * 0.06).toFixed(2) + ')';
      wg.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    var mWall = new THREE.MeshStandardMaterial({ map: tex(wallC), roughness: 0.95 });
    // subtle plaster relief (orange-peel) — gives the painted walls real surface
    var wallH = makeCanvas(256), whg = wallH.getContext('2d');
    whg.fillStyle = '#808080'; whg.fillRect(0, 0, 256, 256);
    for (var wu = 0; wu < 50; wu++) {
      var wx = Math.random() * 256, wy2 = Math.random() * 256, wr = 16 + Math.random() * 56;
      var wt = Math.random() < 0.5 ? '150,150,150' : '64,64,64';
      var wgd = whg.createRadialGradient(wx, wy2, 0, wx, wy2, wr);
      wgd.addColorStop(0, 'rgba(' + wt + ',' + (0.05 + Math.random() * 0.07).toFixed(3) + ')');
      wgd.addColorStop(1, 'rgba(' + wt + ',0)');
      whg.fillStyle = wgd; whg.beginPath(); whg.arc(wx, wy2, wr, 0, 7); whg.fill();
    }
    for (var wu2 = 0; wu2 < 3400; wu2++) {
      var wv = 128 + (Math.random() * 56 - 28 | 0);
      whg.fillStyle = 'rgba(' + wv + ',' + wv + ',' + wv + ',0.16)';
      whg.fillRect(Math.random() * 256, Math.random() * 256, 1.4, 1.4);
    }
    var wallNrm = texLin(normalFromHeight(wallH, 0.8));
    mWall.map.repeat.set(2.4, 2.4); wallNrm.repeat.set(2.4, 2.4);
    mWall.normalMap = wallNrm; mWall.normalScale = new THREE.Vector2(0.3, 0.3);
    // oak plank floor
    var oakC = makeCanvas(512), og = oakC.getContext('2d');
    og.fillStyle = '#8a6740'; og.fillRect(0, 0, 512, 512);
    for (var row = 0; row < 8; row++) {
      var off = (row % 2) * 128;
      for (var px2 = -128; px2 < 512; px2 += 256) {
        var tone = 120 + (Math.random() * 42 | 0);
        og.fillStyle = 'rgb(' + tone + ',' + (tone * 0.72 | 0) + ',' + (tone * 0.46 | 0) + ')';
        og.fillRect(px2 + off + 2, row * 64 + 2, 252, 60);
        // grain streaks
        for (var s2 = 0; s2 < 7; s2++) {
          og.strokeStyle = 'rgba(60,40,22,' + (0.07 + Math.random() * 0.12).toFixed(2) + ')';
          og.lineWidth = 1 + Math.random() * 1.5;
          var gy = row * 64 + 6 + Math.random() * 52;
          og.beginPath();
          og.moveTo(px2 + off + 4, gy);
          og.bezierCurveTo(px2 + off + 80, gy + (Math.random() - 0.5) * 7, px2 + off + 170, gy + (Math.random() - 0.5) * 7, px2 + off + 250, gy);
          og.stroke();
        }
      }
    }
    og.fillStyle = 'rgba(30,18,8,0.55)';
    for (row = 0; row <= 8; row++) og.fillRect(0, row * 64 - 1, 512, 2);
    var oakTex = tex(oakC); oakTex.repeat.set(3, 3);
    // oak relief: deep plank gaps + end-joints + grain grooves
    var oakH = makeCanvas(512), ohg = oakH.getContext('2d');
    ohg.fillStyle = '#9a9a9a'; ohg.fillRect(0, 0, 512, 512);
    ohg.fillStyle = 'rgba(0,0,0,0.9)';
    for (var hr = 0; hr <= 8; hr++) ohg.fillRect(0, hr * 64 - 1, 512, 3);            // plank gaps
    for (var hr2 = 0; hr2 < 8; hr2++) {                                              // staggered end-joints
      var hoff = (hr2 % 2) * 128;
      for (var hpx = -128; hpx < 512; hpx += 256) ohg.fillRect(hpx + hoff, hr2 * 64, 2, 64);
    }
    for (var hg = 0; hg < 1500; hg++) {                                              // grain micro-grooves
      ohg.fillStyle = 'rgba(70,70,70,0.10)';
      ohg.fillRect(Math.random() * 512, Math.random() * 512, 1, 2 + Math.random() * 4);
    }
    var oakNrm = texLin(normalFromHeight(oakH, 1.5)); oakNrm.repeat.set(3, 3);
    var mFloor = new THREE.MeshStandardMaterial({ map: oakTex, normalMap: oakNrm, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.42, envMapIntensity: 0.5 });
    var mConc = new THREE.MeshStandardMaterial({ color: 0xa8a49a, roughness: 0.95 });
    var mZinc = new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.4, metalness: 0.8 });
    var mWood = new THREE.MeshStandardMaterial({ color: 0x6b4e30, roughness: 0.55 });
    var mWoodDark = new THREE.MeshStandardMaterial({ color: 0x42301c, roughness: 0.6 });
    var mFabric = new THREE.MeshStandardMaterial({ color: 0x5c6e63, roughness: 0.95 });
    var mFabricLight = new THREE.MeshStandardMaterial({ color: 0x76887b, roughness: 0.95 });

    function box(w, h, d, m, x, y, z, ry) {
      var b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z);
      if (ry) b.rotation.y = ry;
      g.add(b); return b;
    }

    // ---------- room shell ----------
    var rw = RX1 - RX0, rd = RZ1 - RZ0, rcx = (RX0 + RX1) / 2, rcz = (RZ0 + RZ1) / 2;
    var rFloor = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd), mFloor);
    rFloor.rotation.x = -Math.PI / 2;
    rFloor.position.set(rcx, FY, rcz);
    g.add(rFloor);
    // ordinary plaster ceiling with leak stains
    var ceilC = makeCanvas(512), cg = ceilC.getContext('2d');
    cg.fillStyle = '#e4e1d8'; cg.fillRect(0, 0, 512, 512);
    for (i = 0; i < 500; i++) {
      var cv = 215 + (Math.random() * 22 | 0);
      cg.fillStyle = 'rgba(' + cv + ',' + (cv - 4) + ',' + (cv - 12) + ',' + (0.04 + Math.random() * 0.05).toFixed(2) + ')';
      cg.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    function c2px(x, z) { return [(x - RX0) / rw * 512, (RZ1 - z) / rd * 512]; }
    SCANS.forEach(function (p, si) {
      var px = c2px(p[0], p[1]);
      for (var r = 56 - si * 8; r > 8; r -= 9) {
        cg.strokeStyle = 'rgba(124,96,58,' + (0.16 + (56 - r) * 0.004).toFixed(3) + ')';
        cg.lineWidth = 5;
        cg.beginPath();
        cg.arc(px[0] + (Math.random() - 0.5) * 4, px[1] + (Math.random() - 0.5) * 4, r, 0, Math.PI * 2);
        cg.stroke();
      }
      var gd = cg.createRadialGradient(px[0], px[1], 0, px[0], px[1], 30);
      gd.addColorStop(0, 'rgba(96,72,40,0.55)'); gd.addColorStop(1, 'rgba(96,72,40,0)');
      cg.fillStyle = gd; cg.beginPath(); cg.arc(px[0], px[1], 30, 0, 7); cg.fill();
    });
    var ceilNrm = texLin(normalFromHeight((function () {
      var ch = makeCanvas(512), chg = ch.getContext('2d');
      chg.fillStyle = '#808080'; chg.fillRect(0, 0, 512, 512);
      for (var cu = 0; cu < 5000; cu++) {
        var cv2 = 128 + (Math.random() * 44 - 22 | 0);
        chg.fillStyle = 'rgba(' + cv2 + ',' + cv2 + ',' + cv2 + ',0.18)';
        chg.fillRect(Math.random() * 512, Math.random() * 512, 1.6, 1.6);
      }
      return ch;
    })(), 0.5));
    ceilNrm.repeat.set(2, 2);
    var ceil = new THREE.Mesh(new THREE.PlaneGeometry(rw, rd),
      new THREE.MeshStandardMaterial({ map: tex(ceilC), normalMap: ceilNrm, normalScale: new THREE.Vector2(0.25, 0.25), roughness: 0.92 }));
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(rcx, CY, rcz);
    g.add(ceil);
    // cornice strip
    [[rcx, RZ0 + 0.04, rw, 0], [rcx, RZ1 - 0.04, rw, 0]].forEach(function (cn) {
      box(cn[2], 0.07, 0.07, new THREE.MeshStandardMaterial({ color: 0xeeebe2, roughness: 0.9 }), cn[0], CY - 0.035, cn[1]);
    });

    // walls (west wall split around the stair doorway)
    var wh = CY - FY, wy = (CY + FY) / 2;
    var wallN = box(rw + 0.3, wh, 0.15, mWall, rcx, wy, RZ0 - 0.075);
    box(rw + 0.3, wh, 0.15, mWall, rcx, wy, RZ1 + 0.075);
    box(0.15, wh, rd + 0.3, mWall, RX1 + 0.075, wy, rcz);
    box(0.15, wh, DOOR_Z0 - RZ0, mWall, RX0 - 0.075, wy, (RZ0 + DOOR_Z0) / 2);
    box(0.15, wh, RZ1 - DOOR_Z1, mWall, RX0 - 0.075, wy, (DOOR_Z1 + RZ1) / 2);
    box(0.15, wh - DOOR_H, DOOR_Z1 - DOOR_Z0, mWall, RX0 - 0.075, FY + DOOR_H + (wh - DOOR_H) / 2, (DOOR_Z0 + DOOR_Z1) / 2);
    // skirting boards
    [[rcx, RZ0 + 0.06, rw, 0], [rcx, RZ1 - 0.06, rw, 0]].forEach(function (sk) {
      box(sk[2], 0.12, 0.04, mWoodDark, sk[0], FY + 0.06, sk[1]);
    });
    box(0.04, 0.12, rd, mWoodDark, RX1 - 0.06, FY + 0.06, rcz);
    // door frame + open door leaf (1.4 m clear, 2.15 m high)
    box(0.08, DOOR_H, 0.08, mWoodDark, RX0 - 0.05, FY + DOOR_H / 2, DOOR_Z0 - 0.03);
    box(0.08, DOOR_H, 0.08, mWoodDark, RX0 - 0.05, FY + DOOR_H / 2, DOOR_Z1 + 0.03);
    box(0.08, 0.08, DOOR_Z1 - DOOR_Z0 + 0.14, mWoodDark, RX0 - 0.05, FY + DOOR_H + 0.04, (DOOR_Z0 + DOOR_Z1) / 2);
    var leaf = box(0.05, DOOR_H - 0.08, 1.3, mWood, RX0 - 0.5, FY + (DOOR_H - 0.08) / 2, DOOR_Z0 + 0.28, 1.05);
    var handle = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), mZinc);
    handle.position.set(RX0 - 0.78, FY + 1.05, DOOR_Z0 + 0.75);
    g.add(handle);

    // ---------- windows with daylight ----------
    // pane texture: overcast sky + soft hazy city silhouette (atmospheric, not hard bars)
    var skyC = makeCanvas(256, 256), sg2 = skyC.getContext('2d');
    var sgd = sg2.createLinearGradient(0, 0, 0, 256);
    sgd.addColorStop(0, '#b7c6bd'); sgd.addColorStop(0.55, '#cdd6cc'); sgd.addColorStop(1, '#dde2da');
    sg2.fillStyle = sgd; sg2.fillRect(0, 0, 256, 256);
    // distant skyline — two depth bands, muted and haze-faded toward the horizon
    function skyline(baseY, tint, alpha, maxH) {
      var bx2 = -10;
      while (bx2 < 266) {
        var bw2 = 16 + Math.random() * 34, bh2 = 26 + Math.random() * maxH;
        sg2.fillStyle = 'rgba(' + tint + ',' + alpha.toFixed(2) + ')';
        sg2.fillRect(bx2, baseY - bh2, bw2 - 3, bh2);
        // faint lit windows
        if (Math.random() < 0.5) {
          sg2.fillStyle = 'rgba(228,222,180,' + (alpha * 0.5).toFixed(2) + ')';
          for (var wy3 = baseY - bh2 + 6; wy3 < baseY - 6; wy3 += 9)
            for (var wx3 = bx2 + 3; wx3 < bx2 + bw2 - 6; wx3 += 7)
              if (Math.random() < 0.3) sg2.fillRect(wx3, wy3, 3, 4);
        }
        bx2 += bw2 - 2;
      }
    }
    skyline(212, '150,160,158', 0.40, 70);   // far band, hazy
    skyline(232, '104,116,112', 0.72, 86);   // near band
    // overall atmospheric haze toward the horizon
    var haze = sg2.createLinearGradient(0, 120, 0, 256);
    haze.addColorStop(0, 'rgba(205,213,205,0)'); haze.addColorStop(1, 'rgba(205,213,205,0.5)');
    sg2.fillStyle = haze; sg2.fillRect(0, 120, 256, 136);
    var paneTex = tex(skyC);
    function windowAt(x, z, ry, wide) {
      var W = wide ? 2.2 : 1.4, H = 1.5, sillY = FY + 0.95;
      var grp = new THREE.Group();
      // bright pane (emissive — reads as daylight)
      var pane = new THREE.Mesh(new THREE.PlaneGeometry(W, H),
        new THREE.MeshBasicMaterial({ map: paneTex }));
      pane.position.set(0, sillY + H / 2 - FY, 0);
      grp.add(pane);
      // glass sheet just in front — picks up interior reflections, faint tint
      var glass = new THREE.Mesh(new THREE.PlaneGeometry(W, H),
        new THREE.MeshPhysicalMaterial({ color: 0xdfe8e6, roughness: 0.04, metalness: 0, transmission: 0.0, transparent: true, opacity: 0.16, envMapIntensity: 1.0, clearcoat: 1, clearcoatRoughness: 0.06 }));
      glass.position.set(0, sillY + H / 2 - FY, 0.012);
      grp.add(glass);
      // frame
      var fm = new THREE.MeshStandardMaterial({ color: 0xe8e4da, roughness: 0.6 });
      [[0, sillY + H + 0.04 - FY, W + 0.16, 0.08], [0, sillY - 0.04 - FY, W + 0.16, 0.08]].forEach(function (fr) {
        var b = new THREE.Mesh(new THREE.BoxGeometry(fr[2], fr[3], 0.1), fm);
        b.position.set(fr[0], fr[1], 0.01); grp.add(b);
      });
      [-W / 2 - 0.04, 0, W / 2 + 0.04].forEach(function (fx) {
        var b = new THREE.Mesh(new THREE.BoxGeometry(0.08, H + 0.08, 0.1), fm);
        b.position.set(fx, sillY + H / 2 - FY, 0.01); grp.add(b);
      });
      // sill
      var sill = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.05, 0.18), fm);
      sill.position.set(0, sillY - 0.085 - FY, 0.07); grp.add(sill);
      // daylight source
      var L = new THREE.PointLight(0xdfe8e2, 0.85, 9, 1.7);
      L.position.set(0, sillY + H / 2 - FY, 0.7);
      L.layers.set(1);
      grp.add(L);
      grp.position.set(x, FY, z);
      grp.rotation.y = ry;
      g.add(grp);
    }
    windowAt(2.5, RZ0 + 0.01, 0, true);        // north wall, wide window
    windowAt(RX1 - 0.01, -2.2, -Math.PI / 2, false); // east wall

    // ---------- furniture ----------
    function collide(x, z, r) { colliders.push({ x: x, z: z, r: r }); }
    // rug
    var rugC = makeCanvas(256), rg = rugC.getContext('2d');
    rg.fillStyle = '#7a4a3a'; rg.fillRect(0, 0, 256, 256);
    rg.strokeStyle = '#c9a06a'; rg.lineWidth = 6; rg.strokeRect(14, 14, 228, 228);
    rg.strokeStyle = '#a06a4a'; rg.lineWidth = 3; rg.strokeRect(30, 30, 196, 196);
    for (i = 0; i < 40; i++) {
      rg.fillStyle = 'rgba(' + (160 + Math.random() * 60 | 0) + ',' + (120 + Math.random() * 40 | 0) + ',90,0.25)';
      rg.fillRect(40 + Math.random() * 176, 40 + Math.random() * 176, 8, 8);
    }
    var rug = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.9),
      new THREE.MeshStandardMaterial({ map: tex(rugC), roughness: 1 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0.7, FY + 0.006, 0.6);
    g.add(rug);
    // sofa along south wall (z+), facing the room
    var sofa = new THREE.Group();
    function sofaPart(w, h, d, m, x, y, z) {
      var b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, z); sofa.add(b); return b;
    }
    sofaPart(2.2, 0.32, 0.95, mFabric, 0, 0.34, 0);                 // base
    sofaPart(2.2, 0.62, 0.22, mFabric, 0, 0.72, 0.38);              // back
    sofaPart(0.24, 0.5, 0.95, mFabric, -1.1 + 0.12, 0.62, 0);       // arm L
    sofaPart(0.24, 0.5, 0.95, mFabric, 1.1 - 0.12, 0.62, 0);        // arm R
    sofaPart(0.86, 0.14, 0.8, mFabricLight, -0.46, 0.57, -0.04);    // cushion L
    sofaPart(0.86, 0.14, 0.8, mFabricLight, 0.46, 0.57, -0.04);     // cushion R
    sofaPart(0.5, 0.4, 0.12, mFabricLight, -0.5, 0.92, 0.3);        // pillow
    [[-1.0, -0.4], [1.0, -0.4], [-1.0, 0.4], [1.0, 0.4]].forEach(function (lp) {
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.18, 10), mWoodDark);
      leg.position.set(lp[0], 0.09, lp[1]); sofa.add(leg);
    });
    sofa.position.set(0.7, FY, 1.85);
    sofa.rotation.y = Math.PI;
    g.add(sofa);
    collide(0.7, 1.85, 1.3);
    // coffee table on the rug
    var ct = new THREE.Group();
    var ctTop = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.6), mWood);
    ctTop.position.y = 0.42; ct.add(ctTop);
    [[-0.48, -0.24], [0.48, -0.24], [-0.48, 0.24], [0.48, 0.24]].forEach(function (lp) {
      var leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.42, 8), mWoodDark);
      leg.position.set(lp[0], 0.21, lp[1]); ct.add(leg);
    });
    // mug + magazine on the table
    var mug = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.09, 12),
      new THREE.MeshStandardMaterial({ color: 0xb84a3a, roughness: 0.4 }));
    mug.position.set(0.3, 0.49, 0.1); ct.add(mug);
    var mag = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.012, 0.21),
      new THREE.MeshStandardMaterial({ color: 0xd8d2c2, roughness: 0.7 }));
    mag.position.set(-0.2, 0.45, -0.05); mag.rotation.y = 0.3; ct.add(mag);
    ct.position.set(0.7, FY, 0.45);
    g.add(ct);
    collide(0.7, 0.45, 0.7);
    // TV cabinet + TV along north wall
    var tvc = new THREE.Group();
    var cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 0.45), mWood);
    cab.position.y = 0.28; tvc.add(cab);
    var tv = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.78, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.25, metalness: 0.3, envMapIntensity: 1.0 }));
    tv.position.y = 0.95; tvc.add(tv);
    var tvStand = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.25), mWoodDark);
    tvStand.position.y = 0.53; tvc.add(tvStand);
    tvc.position.set(0.4, FY, RZ0 + 0.35);
    g.add(tvc);
    collide(0.4, RZ0 + 0.35, 1.0);
    // bookshelf on east wall
    var shelf = new THREE.Group();
    var shFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.9, 1.1), mWood);
    shFrame.position.y = 0.95; shelf.add(shFrame);
    var bookC = makeCanvas(128, 256), bg = bookC.getContext('2d');
    bg.fillStyle = '#2e2218'; bg.fillRect(0, 0, 128, 256);
    for (var sRow = 0; sRow < 4; sRow++) {
      var bx3 = 4;
      while (bx3 < 120) {
        var bw3 = 7 + Math.random() * 12;
        var hues = ['#8a4a3a', '#3a5a6a', '#6a7a4a', '#a08a4a', '#5a4a6a', '#7a6252'];
        bg.fillStyle = hues[(Math.random() * hues.length) | 0];
        var bh3 = 42 + Math.random() * 12;
        bg.fillRect(bx3, sRow * 64 + 60 - bh3, bw3 - 2, bh3);
        bx3 += bw3;
      }
      bg.fillStyle = '#1c130c'; bg.fillRect(0, sRow * 64 + 60, 128, 5);
    }
    var books = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 1.8),
      new THREE.MeshStandardMaterial({ map: tex(bookC), roughness: 0.85 }));
    books.rotation.y = -Math.PI / 2;
    books.position.set(-0.17, 0.95, 0);
    shelf.add(books);
    shelf.position.set(RX1 - 0.22, FY, 0.8);
    g.add(shelf);
    collide(RX1 - 0.22, 0.8, 0.75);
    // potted plant in the corner
    var plant = new THREE.Group();
    var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.28, 14),
      new THREE.MeshStandardMaterial({ color: 0x9a5a3a, roughness: 0.7 }));
    pot.position.y = 0.14; plant.add(pot);
    for (i = 0; i < 7; i++) {
      var leafM = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.5 + Math.random() * 0.3, 6),
        new THREE.MeshStandardMaterial({ color: 0x3a6a3a, roughness: 0.8 }));
      var la = i / 7 * Math.PI * 2;
      leafM.position.set(Math.cos(la) * 0.08, 0.5, Math.sin(la) * 0.08);
      leafM.rotation.set(Math.sin(la) * 0.5, 0, -Math.cos(la) * 0.5);
      plant.add(leafM);
    }
    plant.position.set(RX1 - 0.45, FY, RZ0 + 0.5);
    g.add(plant);
    collide(RX1 - 0.45, RZ0 + 0.5, 0.4);
    // floor lamp by the sofa
    var lampG = new THREE.Group();
    var lpBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.03, 14), mZinc);
    lpBase.position.y = 0.015; lampG.add(lpBase);
    var lpPole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.4, 8), mZinc);
    lpPole.position.y = 0.7; lampG.add(lpPole);
    var lpShade = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.18, 0.24, 14, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xe8dcc2, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x6a5a38, emissiveIntensity: 0.5 }));
    lpShade.position.y = 1.45; lampG.add(lpShade);
    var lpLight = new THREE.PointLight(0xffe2b0, 0.6, 6, 1.8);
    lpLight.position.y = 1.4;
    lpLight.layers.set(1);
    lampG.add(lpLight);
    lampG.position.set(-0.85, FY, 1.9);
    g.add(lampG);
    collide(-0.85, 1.9, 0.32);

    // ---------- leak evidence: buckets, water, sign ----------
    [SCANS[0], SCANS[1]].forEach(function (p) {
      var bucket = new THREE.Group();
      var side = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.3, 18, 1, true), mZinc);
      side.position.y = 0.15; bucket.add(side);
      var bot = new THREE.Mesh(new THREE.CircleGeometry(0.13, 18), mZinc);
      bot.rotation.x = -Math.PI / 2; bot.position.y = 0.005; bucket.add(bot);
      var water = new THREE.Mesh(new THREE.CircleGeometry(0.145, 18),
        new THREE.MeshStandardMaterial({ color: 0x35424a, roughness: 0.05, envMapIntensity: 1.2 }));
      water.rotation.x = -Math.PI / 2; water.position.y = 0.22; bucket.add(water);
      bucket.position.set(p[0], FY, p[1]);
      g.add(bucket);
      collide(p[0], p[1], 0.28);
    });
    // wet patch on the wood floor under third drip (towel beside it)
    var wetF = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24),
      new THREE.MeshStandardMaterial({ color: 0x3a322a, roughness: 0.08, transparent: true, opacity: 0.55, envMapIntensity: 1.2 }));
    wetF.rotation.x = -Math.PI / 2;
    wetF.position.set(SCANS[2][0], FY + 0.008, SCANS[2][1]);
    g.add(wetF);
    var towel = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.025, 0.35),
      new THREE.MeshStandardMaterial({ color: 0xc2cad2, roughness: 1 }));
    towel.position.set(SCANS[2][0] + 0.6, FY + 0.013, SCANS[2][1] + 0.2);
    towel.rotation.y = 0.4;
    g.add(towel);
    // ---------- wet-floor A-frame caution sign (folding plastic: CAUTION / SLIPPERY WHEN WET) ----------
    var signC = makeCanvas(256, 512), sg = signC.getContext('2d');
    sg.fillStyle = '#F4C200'; sg.fillRect(0, 0, 256, 512);                 // plastic yellow body
    sg.strokeStyle = 'rgba(255,255,255,0.22)'; sg.lineWidth = 6; sg.strokeRect(16, 96, 224, 372);  // molded face border
    sg.strokeStyle = 'rgba(120,86,0,0.22)'; sg.lineWidth = 2; sg.strokeRect(20, 100, 216, 364);
    // handle slot near the top
    sg.fillStyle = 'rgba(18,14,4,0.8)';
    (function () { var x = 78, y = 44, w = 100, h = 30, r = 15; sg.beginPath(); sg.moveTo(x + r, y); sg.arcTo(x + w, y, x + w, y + h, r); sg.arcTo(x + w, y + h, x, y + h, r); sg.arcTo(x, y + h, x, y, r); sg.arcTo(x, y, x + w, y, r); sg.closePath(); sg.fill(); })();
    // CAUTION black header
    sg.fillStyle = '#121212'; sg.fillRect(40, 118, 176, 52);
    sg.fillStyle = '#F4C200'; sg.font = '800 33px Helvetica, Arial, sans-serif'; sg.textAlign = 'center'; sg.textBaseline = 'middle';
    sg.fillText('CAUTION', 128, 145);
    // red warning circle + slip-and-fall pictogram
    sg.strokeStyle = '#D8201F'; sg.lineWidth = 9; sg.beginPath(); sg.arc(128, 288, 64, 0, 7); sg.stroke();
    sg.strokeStyle = '#121212'; sg.lineCap = 'round';
    sg.lineWidth = 7;
    sg.beginPath(); sg.moveTo(96, 326); sg.lineTo(170, 326); sg.stroke();   // floor line
    sg.beginPath(); sg.moveTo(150, 304); sg.lineTo(178, 296); sg.stroke();  // skid
    sg.fillStyle = '#121212'; sg.beginPath(); sg.arc(116, 250, 11, 0, 7); sg.fill();  // head
    sg.lineWidth = 12; sg.beginPath(); sg.moveTo(118, 262); sg.lineTo(140, 298); sg.stroke();  // torso
    sg.lineWidth = 8;
    sg.beginPath(); sg.moveTo(122, 270); sg.lineTo(100, 250); sg.stroke();  // raised arm
    sg.beginPath(); sg.moveTo(130, 282); sg.lineTo(156, 268); sg.stroke();  // arm
    sg.beginPath(); sg.moveTo(140, 298); sg.lineTo(168, 308); sg.stroke();  // slipping leg
    sg.beginPath(); sg.moveTo(140, 298); sg.lineTo(130, 320); sg.stroke();  // trailing leg
    // SLIPPERY WHEN WET
    sg.fillStyle = '#121212'; sg.font = '800 30px Helvetica, Arial, sans-serif';
    sg.fillText('SLIPPERY', 128, 400); sg.fillText('WHEN WET', 128, 436);
    var signT = tex(signC);

    var signFace = new THREE.MeshStandardMaterial({ map: signT, roughness: 0.4, metalness: 0.0 });
    var signPlastic = new THREE.MeshStandardMaterial({ color: 0xE3B600, roughness: 0.42, metalness: 0.0 });
    var sign = new THREE.Group();
    var HINGE = 0.61, PANW = 0.30, PANH = 0.6, PANT = 0.016, SPLAY = 0.2;
    function signPanel(dir) {
      var pv = new THREE.Group();
      // box face order [+x,-x,+y,-y,+z,-z]: graphic on the two broad faces, plastic on edges
      var mats = [signPlastic, signPlastic, signPlastic, signPlastic, signFace, signFace];
      var mesh = new THREE.Mesh(new THREE.BoxGeometry(PANW, PANH, PANT), mats);
      mesh.position.y = -PANH / 2; mesh.castShadow = true; mesh.receiveShadow = true;
      pv.add(mesh);
      [-PANW / 2 + 0.045, PANW / 2 - 0.045].forEach(function (fx) {       // molded feet
        var foot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.09), signPlastic);
        foot.position.set(fx, -PANH + 0.02, dir * 0.03); foot.castShadow = true;
        pv.add(foot);
      });
      pv.position.y = HINGE; pv.rotation.x = dir * SPLAY;
      sign.add(pv);
    }
    signPanel(1); signPanel(-1);
    var hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, PANW + 0.01, 14), signPlastic);
    hinge.rotation.z = Math.PI / 2; hinge.position.y = HINGE; hinge.castShadow = true; sign.add(hinge);
    sign.position.set(SCANS[2][0] + 0.7, FY, SCANS[2][1] - 0.35);
    sign.rotation.y = -0.6;
    g.add(sign);
    collide(SCANS[2][0] + 0.7, SCANS[2][1] - 0.35, 0.32);

    // ---------- stairwell (2.0 m wide, 2.3 m headroom) ----------
    var steps = 14, stepRun = RUN / steps, stepRise = RISE / steps;
    for (i = 0; i < steps; i++) {
      var sx = RX0 - (i + 0.5) * stepRun;
      var sy = FY + (i + 1) * stepRise;
      box(stepRun + 0.02, stepRise + 0.02, SZ1 - SZ0, mConc, sx, sy - stepRise / 2, (SZ0 + SZ1) / 2);
    }
    // handrail on the south side
    var railM = mZinc;
    var railA = new THREE.Vector3(RX0 - 0.3, FY + 1.0, SZ0 + 0.12);
    var railB = new THREE.Vector3(RX0 - RUN + 0.3, FY + RISE + 1.0, SZ0 + 0.12);
    var railLen = railA.distanceTo(railB);
    var rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, railLen, 10), railM);
    rail.position.copy(railA).add(railB).multiplyScalar(0.5);
    rail.rotation.z = Math.PI / 2 - Math.atan2(railB.y - railA.y, railA.x - railB.x);
    g.add(rail);
    [0.25, 0.5, 0.75].forEach(function (f) {
      var pX = railA.x + (railB.x - railA.x) * f;
      var post = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.95, 8), railM);
      post.position.set(pX, floorY(pX) - FY + FY + 0.5, SZ0 + 0.12);
      g.add(post);
    });
    // landing
    box(SX1 - SX0 - RUN + 0.2, 0.12, SZ1 - SZ0, mConc, SX0 + (SX1 - SX0 - RUN) / 2, FY + RISE - 0.06, (SZ0 + SZ1) / 2);
    // stair walls
    var slabLen = Math.sqrt(RISE * RISE + RUN * RUN) + 1.2;
    var ang = Math.atan2(RISE, RUN);
    [SZ0 - 0.075, SZ1 + 0.075].forEach(function (wz) {
      var wall = new THREE.Mesh(new THREE.BoxGeometry(slabLen, 4.0, 0.15), mWall);
      wall.position.set(RX0 - RUN / 2, FY + RISE / 2 + 1.0, wz);
      g.add(wall);
      var wall2 = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3.6, 0.15), mWall);
      wall2.position.set(SX0 + 0.65, FY + RISE + 0.9, wz);
      g.add(wall2);
    });
    // sloped ceiling (2.3 m headroom) + flat landing ceiling
    var slope = new THREE.Mesh(new THREE.BoxGeometry(slabLen, 0.12, SZ1 - SZ0 + 0.3), mWall);
    slope.position.set(RX0 - RUN / 2, FY + RISE / 2 + 2.3 + 0.06, (SZ0 + SZ1) / 2);
    slope.rotation.z = -ang;
    g.add(slope);
    box(SX1 - SX0 - RUN + 0.6, 0.12, SZ1 - SZ0 + 0.3, mWall, SX0 + 0.5, FY + RISE + 2.3, (SZ0 + SZ1) / 2);
    // end wall with roof-access door (1.1 × 2.1)
    box(0.15, 3.4, SZ1 - SZ0 + 0.3, mWall, SX0 - 0.075, FY + RISE + 0.75, (SZ0 + SZ1) / 2);
    var doorC = makeCanvas(128, 256), dg = doorC.getContext('2d');
    dg.fillStyle = '#37536b'; dg.fillRect(0, 0, 128, 256);
    dg.strokeStyle = '#52708a'; dg.lineWidth = 6; dg.strokeRect(8, 8, 112, 240);
    dg.fillStyle = '#d8dde2'; dg.fillRect(92, 122, 20, 6);
    dg.fillStyle = '#c9d2da'; dg.font = '700 13px Helvetica'; dg.textAlign = 'center';
    dg.fillText('ROOF ACCESS', 64, 50);
    var roofDoor = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.1),
      new THREE.MeshStandardMaterial({ map: tex(doorC), roughness: 0.55, metalness: 0.3 }));
    roofDoor.rotation.y = Math.PI / 2;
    roofDoor.position.set(SX0 + 0.01, FY + RISE + 1.05, (SZ0 + SZ1) / 2);
    g.add(roofDoor);
    // EXIT sign
    var exC = makeCanvas(128, 48), eg = exC.getContext('2d');
    eg.fillStyle = '#0c2e18'; eg.fillRect(0, 0, 128, 48);
    eg.fillStyle = '#52e07c'; eg.font = '700 28px Helvetica'; eg.textAlign = 'center';
    eg.fillText('EXIT', 64, 34);
    var exit = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.16),
      new THREE.MeshBasicMaterial({ map: tex(exC) }));
    exit.rotation.y = Math.PI / 2;
    exit.position.set(SX0 + 0.02, FY + RISE + 2.22, (SZ0 + SZ1) / 2);
    g.add(exit);

    // ---------- interior lighting (layer 1 only) ----------
    function lamp(x, y, z, intensity, dist) {
      var L = new THREE.PointLight(0xfff0d8, intensity, dist, 1.6);
      L.position.set(x, y, z);
      L.layers.set(1);
      g.add(L);
      var fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 14),
        new THREE.MeshBasicMaterial({ color: 0xfff6e0 }));
      fixture.position.set(x, y + 0.1, z);
      g.add(fixture);
    }
    lamp(2.5, CY - 0.15, -1.0, 0.5, 8);
    lamp(RX0 - 2.6, floorY(RX0 - 2.6) + 1.9, 0.8, 0.45, 6);
    lamp(SX0 + 0.7, FY + RISE + 1.6, 0.8, 0.4, 5);
    var ambIn = new THREE.AmbientLight(0x6a655a, 0.22);
    ambIn.layers.set(1);
    g.add(ambIn);

    // everything renders/lights on layer 1. Give the interior its OWN reflection
    // probe so metals, glass, the TV and the wet floor reflect a warm room — not the
    // rooftop sky. Matte surfaces take a soft fill; shiny/metallic ones reflect strongly.
    var interiorEnv = buildInteriorEnv(renderer);
    g.traverse(function (n) {
      n.layers.set(1);
      if (n.isMesh && n.material) {
        var ms = Array.isArray(n.material) ? n.material : [n.material];
        ms.forEach(function (m) {
          if (!m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial) return;
          m.envMap = interiorEnv;
          var shiny = (m.metalness || 0) > 0.5 || (m.roughness != null && m.roughness < 0.16);
          if (m.envMapIntensity == null || m.envMapIntensity === 1) m.envMapIntensity = shiny ? 0.95 : 0.32;
          m.needsUpdate = true;
        });
      }
    });
    scene.add(g);

    // ---------- interaction targets ----------
    var ceilTargets = SCANS.map(function (p, i2) {
      var t = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6),
        new THREE.MeshBasicMaterial({ visible: false }));
      t.position.set(p[0], CY - 0.1, p[1]);
      t.userData.idx = i2;
      t.layers.set(1);
      scene.add(t);
      return t;
    });
    var doorTarget = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6),
      new THREE.MeshBasicMaterial({ visible: false }));
    doorTarget.position.set(SX0 + 0.3, FY + RISE + 1.0, (SZ0 + SZ1) / 2);
    doorTarget.layers.set(1);
    scene.add(doorTarget);

    return {
      group: g,
      ceilTargets: ceilTargets,
      doorTarget: doorTarget,
      floorY: floorY,
      colliders: colliders,
      consts: { FY: FY, CY: CY, RX0: RX0, RX1: RX1, RZ0: RZ0, RZ1: RZ1, SX0: SX0, SX1: SX1, SZ0: SZ0, SZ1: SZ1, DOOR_Z0: DOOR_Z0, DOOR_Z1: DOOR_Z1 },
      dripPoints: SCANS.map(function (p) { return new THREE.Vector3(p[0], CY - 0.06, p[1]); })
    };
  }

  return { build: build };
})();
