/* ===== MECHANISM 3D v3 — photoreal pass =====
   Realism upgrades to match reference photography:
   - PMREM image-based environment lighting (soft overcast key + warm bounce)
   - Canvas height-maps -> computed tangent-space normal maps for every surface
   - Formed concrete with air pores vs exposed-aggregate CUT faces (per-face
     material arrays on the cutaway boxes)
   - Rusty cut rebar stubs protruding from the slab section faces
   - Machined steel packer (hex flats, turned groove, zerk nipple) with real
     metal reflections; knurled rubber sleeves
   - Glossy amber resin: MeshPhysicalMaterial w/ clearcoat, irregular pool
     edge, hanging cured drips under the membrane seam
   Timeline / UI / camera path / i18n logic unchanged from v2. */
function mech3dInit() {
  'use strict';
  if (typeof THREE === 'undefined') return;
  var host = document.getElementById('mech3d');
  if (!host) return;
  // quality tier: phones get half-res shadows, hard PCF and a lower DPR cap
  var lowGPU = window.innerWidth < 760;
  var maxDpr = lowGPU ? 1.5 : 2;

  var DUR = 30;
  var STEP_T = [0.44, 0.57, 0.69, 0.80];
  var SEAL_T = 0.90;
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var LS_KEY = 'ut230-mech3d-t';

  var CAPS = {
    intro:  { en: 'Protected membrane build-up', zh: '保護防水構造', ja: '保護防水の構成', vi: 'Cấu tạo màng được bảo vệ', ms: 'Binaan membran terlindung' },
    leak:   { en: 'Water finds the gap — leak below', zh: '水沿縫隙下滲 — 樓下漏水', ja: '水が隙間を伝い階下へ漏水', vi: 'Nước len qua khe — rò rỉ bên dưới', ms: 'Air menembusi celah — bocor di bawah' },
    drill:  { en: 'Power-drill the injection port', zh: '電鑽鑽出注入孔', ja: '電動ドリルで注入孔を穿孔', vi: 'Khoan lỗ bơm keo', ms: 'Gerudi lubang suntikan' },
    duster: { en: 'Blow the drilling dust clear', zh: '吹淨孔內鑽屑粉塵', ja: 'エアダスターで切粉を除去', vi: 'Thổi sạch bụi khoan', ms: 'Tiup keluar habuk gerudi' },
    packer: { en: 'Set the injection packer', zh: '安裝注入止水針', ja: '注入パッカーを設置', vi: 'Lắp packer bơm keo', ms: 'Pasang packer suntikan' },
    sealed: { en: 'Sealed & dried — continuous barrier restored', zh: '封堵完成 — 連續防水層恢復', ja: '封止完了 — 連続防水層を回復', vi: 'Đã bịt kín — phục hồi lớp chắn liên tục', ms: 'Tertutup & kering — halangan dipulihkan' }
  };
  function lang() { return (window.curLang || 'en'); }
  function cap(key) { var c = CAPS[key]; return c[lang()] || c.en; }
  function stepTitle(i) {
    var el = document.querySelector('.how-step[data-idx="' + i + '"] h4');
    return el ? el.textContent : '';
  }

  // ---------- helpers ----------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function seg(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function crom(times, vals, t) {
    var n = times.length;
    if (t <= times[0]) return vals[0];
    if (t >= times[n - 1]) return vals[n - 1];
    var i = 0; while (i < n - 2 && t > times[i + 1]) i++;
    var t1 = times[i], t2 = times[i + 1], p1 = vals[i], p2 = vals[i + 1];
    var p0 = vals[Math.max(i - 1, 0)], p3 = vals[Math.min(i + 2, n - 1)];
    var t0 = times[Math.max(i - 1, 0)], t3 = times[Math.min(i + 2, n - 1)];
    var dt = t2 - t1;
    var m1 = (t2 - t0) > 0 ? (p2 - p0) / (t2 - t0) * dt : 0;
    var m2 = (t3 - t1) > 0 ? (p3 - p1) / (t3 - t1) * dt : 0;
    var s = (t - t1) / dt, s2 = s * s, s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * p1 + (s3 - 2 * s2 + s) * m1 + (-2 * s3 + 3 * s2) * p2 + (s3 - s2) * m2;
  }
  // deterministic pseudo-random so textures are stable across reloads
  var _seed = 7;
  function rnd() { _seed = (_seed * 16807) % 2147483647; return (_seed - 1) / 2147483646; }

  // ---------- texture factory: albedo + height -> normal ----------
  function makeCanvas(s) { var c = document.createElement('canvas'); c.width = c.height = s; return c; }
  function canvasTex(c, srgb) {
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function normalFromHeight(hc, strength) {
    var s = hc.width;
    var src = hc.getContext('2d').getImageData(0, 0, s, s).data;
    var out = makeCanvas(s), og = out.getContext('2d');
    var im = og.createImageData(s, s);
    var d = im.data;
    for (var y = 0; y < s; y++) {
      var ym = ((y - 1 + s) % s) * s, yp = ((y + 1) % s) * s, yr = y * s;
      for (var x = 0; x < s; x++) {
        var xl = src[(yr + ((x - 1 + s) % s)) * 4];
        var xr = src[(yr + ((x + 1) % s)) * 4];
        var yu = src[(ym + x) * 4];
        var yd = src[(yp + x) * 4];
        var dx = (xr - xl) / 255 * strength;
        var dy = (yd - yu) / 255 * strength;
        var inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        var o = (yr + x) * 4;
        d[o]     = Math.round((-dx * inv * 0.5 + 0.5) * 255);
        d[o + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
        d[o + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        d[o + 3] = 255;
      }
    }
    og.putImageData(im, 0, 0);
    return out;
  }
  function mottle(g, s, n, tones, rMin, rMax, aMin, aMax) {
    for (var i = 0; i < n; i++) {
      var r = rMin + rnd() * (rMax - rMin);
      var x = rnd() * s, y = rnd() * s;
      var tone = tones[(rnd() * tones.length) | 0];
      var gd = g.createRadialGradient(x, y, 0, x, y, r);
      var a = aMin + rnd() * (aMax - aMin);
      gd.addColorStop(0, 'rgba(' + tone + ',' + a.toFixed(3) + ')');
      gd.addColorStop(1, 'rgba(' + tone + ',0)');
      g.fillStyle = gd;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }
  function grain(g, s, n, aMax) {
    for (var i = 0; i < n; i++) {
      var v = (rnd() * 255) | 0;
      g.fillStyle = 'rgba(' + v + ',' + v + ',' + ((v * 0.94) | 0) + ',' + (0.02 + rnd() * aMax).toFixed(3) + ')';
      g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
    }
  }
  function pores(albG, hG, s, n, rMin, rMax) {
    for (var i = 0; i < n; i++) {
      var x = rnd() * s, y = rnd() * s;
      var r = rMin + rnd() * (rMax - rMin);
      var rot = rnd() * Math.PI, sq = 0.55 + rnd() * 0.45;
      var a = 0.35 + rnd() * 0.45;
      [albG, hG].forEach(function (g, gi) {
        g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, sq);
        g.fillStyle = gi === 0 ? 'rgba(26,22,16,' + a.toFixed(3) + ')' : 'rgba(0,0,0,' + (a * 0.9).toFixed(3) + ')';
        g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
        // tiny lip highlight on albedo
        if (gi === 0) {
          g.fillStyle = 'rgba(255,252,240,' + (a * 0.22).toFixed(3) + ')';
          g.beginPath(); g.arc(-r * 0.35, -r * 0.55, r * 0.45, 0, 7); g.fill();
        }
        g.restore();
      });
    }
  }
  // formed (shuttered) concrete: smooth-ish, mottled, air pores — like the
  // pale faces in the reference photo
  function genFormedConcrete(base, warm) {
    var s = 512;
    var ac = makeCanvas(s), hc = makeCanvas(s);
    var a = ac.getContext('2d'), h = hc.getContext('2d');
    a.fillStyle = base; a.fillRect(0, 0, s, s);
    h.fillStyle = '#7f7f7f'; h.fillRect(0, 0, s, s);
    mottle(a, s, 26, warm ? ['224,216,198', '120,110,92', '180,170,150'] : ['228,226,218', '110,108,100', '170,168,160'], 50, 170, 0.05, 0.14);
    mottle(h, s, 18, ['255,255,255', '0,0,0'], 60, 160, 0.03, 0.08);
    // faint vertical formwork streaks
    for (var i = 0; i < 9; i++) {
      var x = rnd() * s, w = 8 + rnd() * 30;
      var gd = a.createLinearGradient(x, 0, x + w, 0);
      var t2 = rnd() > 0.5 ? '255,253,246' : '60,56,46';
      gd.addColorStop(0, 'rgba(' + t2 + ',0)'); gd.addColorStop(0.5, 'rgba(' + t2 + ',0.05)'); gd.addColorStop(1, 'rgba(' + t2 + ',0)');
      a.fillStyle = gd; a.fillRect(x, 0, w, s);
    }
    grain(a, s, 6500, 0.07);
    grain(h, s, 5000, 0.10);
    pores(a, h, s, 230, 0.7, 2.6);
    pores(a, h, s, 26, 2.6, 5.5);
    return { map: canvasTex(ac, true), nrm: canvasTex(normalFromHeight(hc, 1.7)), ns: 0.85 };
  }
  // exposed-aggregate broken concrete (the cut/spalled faces in photo 1)
  function genAggregate() {
    var s = 512;
    var ac = makeCanvas(s), hc = makeCanvas(s);
    var a = ac.getContext('2d'), h = hc.getContext('2d');
    a.fillStyle = '#a39d90'; a.fillRect(0, 0, s, s);
    h.fillStyle = '#6a6a6a'; h.fillRect(0, 0, s, s);
    mottle(a, s, 20, ['214,208,194', '96,90,78'], 50, 150, 0.06, 0.13);
    mottle(h, s, 30, ['255,255,255', '0,0,0'], 18, 70, 0.10, 0.22);
    var stones = ['#84878b', '#74777a', '#94928a', '#666a6d', '#9c9c95', '#7e7a72', '#8b8d92'];
    for (var i = 0; i < 110; i++) {
      var cx = rnd() * s, cy = rnd() * s;
      var r = 5 + rnd() * 13, nv = 5 + (rnd() * 4 | 0);
      var col = stones[(rnd() * stones.length) | 0];
      var pts = [];
      for (var v = 0; v < nv; v++) {
        var ang = v / nv * Math.PI * 2;
        var rr = r * (0.65 + rnd() * 0.5);
        pts.push([cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr]);
      }
      [['#3a362e', 2.5], [col, 0]].forEach(function (pass) {
        a.save();
        a.beginPath();
        pts.forEach(function (p, pi) { pi ? a.lineTo(p[0] + pass[1], p[1] + pass[1]) : a.moveTo(p[0] + pass[1], p[1] + pass[1]); });
        a.closePath(); a.fillStyle = pass[0];
        a.globalAlpha = pass[1] ? 0.45 : 1;
        a.fill(); a.restore();
      });
      // highlight facet
      a.save(); a.globalAlpha = 0.22; a.fillStyle = '#e8e6df';
      a.beginPath();
      pts.slice(0, Math.ceil(nv / 2)).forEach(function (p, pi) { pi ? a.lineTo(p[0] - 1.5, p[1] - 1.5) : a.moveTo(p[0] - 1.5, p[1] - 1.5); });
      a.closePath(); a.fill(); a.restore();
      // height: stones protrude
      h.save();
      h.beginPath();
      pts.forEach(function (p, pi) { pi ? h.lineTo(p[0], p[1]) : h.moveTo(p[0], p[1]); });
      h.closePath();
      h.fillStyle = 'rgba(255,255,255,' + (0.35 + rnd() * 0.35).toFixed(2) + ')';
      h.fill(); h.restore();
    }
    grain(a, s, 5200, 0.09);
    grain(h, s, 4200, 0.14);
    pores(a, h, s, 120, 0.8, 3);
    return { map: canvasTex(ac, true), nrm: canvasTex(normalFromHeight(hc, 2.6)), ns: 1.25 };
  }
  // dark mortar / tile adhesive with trowel comb ridges
  function genMortar(comb) {
    var s = 256;
    var ac = makeCanvas(s), hc = makeCanvas(s);
    var a = ac.getContext('2d'), h = hc.getContext('2d');
    a.fillStyle = '#564d3f'; a.fillRect(0, 0, s, s);
    h.fillStyle = '#808080'; h.fillRect(0, 0, s, s);
    mottle(a, s, 16, ['120,108,86', '30,26,18'], 24, 90, 0.08, 0.16);
    if (comb) {
      for (var y = 6; y < s; y += 13) {
        h.fillStyle = 'rgba(255,255,255,0.5)'; h.fillRect(0, y, s, 4);
        h.fillStyle = 'rgba(0,0,0,0.5)'; h.fillRect(0, y + 6, s, 4);
        a.fillStyle = 'rgba(0,0,0,0.12)'; a.fillRect(0, y + 6, s, 4);
      }
    }
    grain(a, s, 3000, 0.10);
    grain(h, s, 2600, 0.12);
    pores(a, h, s, 60, 0.6, 2);
    return { map: canvasTex(ac, true), nrm: canvasTex(normalFromHeight(hc, 1.6)), ns: 0.8 };
  }
  // grey cement tile adhesive with notched-trowel comb ridges (reference photo)
  function genTileAdhesive() {
    var s = 256;
    var ac = makeCanvas(s), hc = makeCanvas(s);
    var a = ac.getContext('2d'), h = hc.getContext('2d');
    // clean cool cement grey (counteracts the warm key light so it reads grey, not olive).
    // A cut cross-section of tile adhesive is solid grey mortar — NO periodic banding, so the
    // section face never reads as a striped "multilayer".
    a.fillStyle = '#9a9e99'; a.fillRect(0, 0, s, s);
    h.fillStyle = '#808080'; h.fillRect(0, 0, s, s);
    mottle(a, s, 22, ['180,184,180', '116,120,116', '150,154,150'], 26, 120, 0.05, 0.11);
    mottle(h, s, 16, ['255,255,255', '0,0,0'], 40, 130, 0.03, 0.07);
    grain(a, s, 4200, 0.08);
    grain(h, s, 3400, 0.10);
    pores(a, h, s, 70, 0.6, 2.4);
    return { map: canvasTex(ac, true), nrm: canvasTex(normalFromHeight(hc, 1.6)), ns: 0.8 };
  }
  // cementitious joint mortar (item 21) packed between the tiles and levelled near the tile
  // surface — a fine, light warm-grey grout, distinct from the cooler grey bond coat
  function genJointMortar() {
    var s = 256;
    var ac = makeCanvas(s), hc = makeCanvas(s);
    var a = ac.getContext('2d'), h = hc.getContext('2d');
    a.fillStyle = '#bcb9b0'; a.fillRect(0, 0, s, s);
    h.fillStyle = '#808080'; h.fillRect(0, 0, s, s);
    mottle(a, s, 20, ['208,205,196', '150,147,138', '178,175,166'], 22, 90, 0.04, 0.09);
    mottle(h, s, 14, ['255,255,255', '0,0,0'], 30, 110, 0.03, 0.06);
    grain(a, s, 5200, 0.07);
    grain(h, s, 4200, 0.09);
    pores(a, h, s, 90, 0.5, 1.8);
    return { map: canvasTex(ac, true), nrm: canvasTex(normalFromHeight(hc, 1.3)), ns: 0.7 };
  }
  // blue sheet membrane with wrinkles + weld seams (reference model's blue ply)
  function genMembrane() {
    var s = 512;
    var ac = makeCanvas(s), hc = makeCanvas(s);
    var a = ac.getContext('2d'), h = hc.getContext('2d');
    a.fillStyle = '#2c6c99'; a.fillRect(0, 0, s, s);
    h.fillStyle = '#808080'; h.fillRect(0, 0, s, s);
    mottle(a, s, 16, ['140,190,220', '14,44,70'], 50, 170, 0.05, 0.12);
    // long soft wrinkles
    for (var i = 0; i < 26; i++) {
      var y = rnd() * s, amp = 3 + rnd() * 9, lw = 2 + rnd() * 7;
      var light = rnd() > 0.5;
      h.strokeStyle = light ? 'rgba(255,255,255,0.30)' : 'rgba(0,0,0,0.30)';
      h.lineWidth = lw;
      h.beginPath();
      for (var x = 0; x <= s; x += 16) {
        var yy = y + Math.sin(x * 0.02 + i) * amp;
        x === 0 ? h.moveTo(x, yy) : h.lineTo(x, yy);
      }
      h.stroke();
      a.strokeStyle = light ? 'rgba(190,225,245,0.10)' : 'rgba(8,30,50,0.12)';
      a.lineWidth = lw;
      a.beginPath();
      for (x = 0; x <= s; x += 16) {
        yy = y + Math.sin(x * 0.02 + i) * amp;
        x === 0 ? a.moveTo(x, yy) : a.lineTo(x, yy);
      }
      a.stroke();
    }
    // weld seam lines
    for (i = 1; i < 4; i++) {
      var sy = i * s / 4 + (rnd() - 0.5) * 20;
      a.fillStyle = 'rgba(200,230,245,0.20)'; a.fillRect(0, sy, s, 3);
      h.fillStyle = 'rgba(255,255,255,0.55)'; h.fillRect(0, sy, s, 3);
    }
    // ---- heavy degradation: crazing crack network, UV-faded chalky patches,
    //      dark water-ingress blooms, peeling blisters (an old, failing membrane) ----
    for (i = 0; i < 24; i++) {
      var ccx = rnd() * s, ccy = rnd() * s, cang = rnd() * 6.28, cseg = 5 + (rnd() * 6 | 0);
      var clw = 0.7 + rnd() * 1.8;
      a.strokeStyle = 'rgba(6,20,34,' + (0.20 + rnd() * 0.30).toFixed(2) + ')'; a.lineWidth = clw;
      h.strokeStyle = 'rgba(0,0,0,0.55)'; h.lineWidth = clw;
      a.beginPath(); h.beginPath(); a.moveTo(ccx, ccy); h.moveTo(ccx, ccy);
      for (var ck = 0; ck < cseg; ck++) {
        cang += (rnd() - 0.5) * 1.5;
        ccx += Math.cos(cang) * (6 + rnd() * 20); ccy += Math.sin(cang) * (6 + rnd() * 20);
        a.lineTo(ccx, ccy); h.lineTo(ccx, ccy);
      }
      a.stroke(); h.stroke();
    }
    for (i = 0; i < 13; i++) {
      var bx = rnd() * s, by = rnd() * s, br = 26 + rnd() * 82, pale = rnd() > 0.45;
      var bg = a.createRadialGradient(bx, by, 0, bx, by, br);
      if (pale) { bg.addColorStop(0, 'rgba(156,174,188,0.34)'); bg.addColorStop(1, 'rgba(156,174,188,0)'); }
      else { bg.addColorStop(0, 'rgba(8,28,46,0.36)'); bg.addColorStop(1, 'rgba(8,28,46,0)'); }
      a.fillStyle = bg; a.beginPath(); a.arc(bx, by, br, 0, 7); a.fill();
    }
    for (i = 0; i < 16; i++) {
      var px2 = rnd() * s, py2 = rnd() * s, pr = 5 + rnd() * 15;
      var hg = h.createRadialGradient(px2, py2, 0, px2, py2, pr);
      hg.addColorStop(0, 'rgba(255,255,255,0.6)'); hg.addColorStop(0.65, 'rgba(255,255,255,0.12)'); hg.addColorStop(1, 'rgba(0,0,0,0.3)');
      h.fillStyle = hg; h.beginPath(); h.arc(px2, py2, pr, 0, 7); h.fill();
    }
    grain(a, s, 2200, 0.05);
    return { map: canvasTex(ac, true), nrm: canvasTex(normalFromHeight(hc, 2.2)), ns: 0.9 };
  }
  // warm porcelain paver (reference photos 3/4)
  function genTile() {
    var s = 256;
    var ac = makeCanvas(s), hc = makeCanvas(s);
    var a = ac.getContext('2d'), h = hc.getContext('2d');
    // weathered red-brown quarry/terracotta tile, dampened by rain
    a.fillStyle = '#7c3b27'; a.fillRect(0, 0, s, s);
    h.fillStyle = '#808080'; h.fillRect(0, 0, s, s);
    // fired-clay tone variation — warm rust to deep oxblood, uneven as old terracotta
    mottle(a, s, 8, ['142,74,48', '92,42,28', '120,58,38'], 70, 160, 0.10, 0.20);
    mottle(a, s, 22, ['150,82,54', '74,34,22'], 22, 80, 0.08, 0.16);
    // grey-brown grime / dirt film, heavier toward edges and in drifts
    a.save();
    for (var d = 0; d < 30; d++) {
      var dx = rnd() * s, dy = rnd() * s, dr = 14 + rnd() * 46;
      var dg = a.createRadialGradient(dx, dy, 0, dx, dy, dr);
      dg.addColorStop(0, 'rgba(58,50,40,' + (0.05 + rnd() * 0.10).toFixed(3) + ')');
      dg.addColorStop(1, 'rgba(58,50,40,0)');
      a.fillStyle = dg; a.beginPath(); a.arc(dx, dy, dr, 0, 7); a.fill();
    }
    a.restore();
    // dark damp patches where rain has soaked in (saturates + darkens the clay)
    a.save();
    for (var w = 0; w < 7; w++) {
      var wx = rnd() * s, wy = rnd() * s, wr = 30 + rnd() * 70;
      var wg = a.createRadialGradient(wx, wy, 0, wx, wy, wr);
      wg.addColorStop(0, 'rgba(28,14,8,' + (0.16 + rnd() * 0.16).toFixed(3) + ')');
      wg.addColorStop(0.7, 'rgba(28,14,8,0.06)');
      wg.addColorStop(1, 'rgba(28,14,8,0)');
      a.fillStyle = wg; a.beginPath(); a.arc(wx, wy, wr, 0, 7); a.fill();
      // those wet patches read smoother (lower roughness) in the spec/rough map
      var sg = h.createRadialGradient(wx, wy, 0, wx, wy, wr);
      sg.addColorStop(0, 'rgba(255,255,255,0.5)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      h.fillStyle = sg; h.beginPath(); h.arc(wx, wy, wr, 0, 7); h.fill();
    }
    a.restore();
    grain(a, s, 5200, 0.07);
    grain(h, s, 2800, 0.05);
    pores(a, h, s, 50, 0.5, 1.4);
    // darker grimy edge (dirt collects at the tile margins / grout line)
    var gd = a.createLinearGradient(0, 0, 0, 14);
    gd.addColorStop(0, 'rgba(24,14,8,0.42)'); gd.addColorStop(1, 'rgba(24,14,8,0)');
    [0, 1, 2, 3].forEach(function (side) {
      a.save();
      a.translate(s / 2, s / 2); a.rotate(side * Math.PI / 2); a.translate(-s / 2, -s / 2);
      a.fillStyle = gd; a.fillRect(0, 0, s, 14); a.restore();
    });
    return { map: canvasTex(ac, true), nrm: canvasTex(normalFromHeight(hc, 1.1)), ns: 0.6 };
  }
  // painted ceiling plaster
  function genCeiling() {
    var s = 256;
    var ac = makeCanvas(s), hc = makeCanvas(s);
    var a = ac.getContext('2d'), h = hc.getContext('2d');
    a.fillStyle = '#cfc8ba'; a.fillRect(0, 0, s, s);
    h.fillStyle = '#808080'; h.fillRect(0, 0, s, s);
    mottle(a, s, 14, ['240,236,226', '150,140,124'], 40, 120, 0.04, 0.09);
    grain(a, s, 2400, 0.05);
    grain(h, s, 2000, 0.06);
    return { map: canvasTex(ac, true), nrm: canvasTex(normalFromHeight(hc, 1.1)), ns: 0.5 };
  }
  // corroded rebar
  function genRust() {
    var s = 128;
    var ac = makeCanvas(s), hc = makeCanvas(s);
    var a = ac.getContext('2d'), h = hc.getContext('2d');
    a.fillStyle = '#6e4520'; a.fillRect(0, 0, s, s);
    h.fillStyle = '#808080'; h.fillRect(0, 0, s, s);
    mottle(a, s, 30, ['170,98,38', '60,34,16', '200,130,52', '90,58,30'], 8, 40, 0.18, 0.40);
    grain(a, s, 1600, 0.16);
    grain(h, s, 1400, 0.22);
    pores(a, h, s, 30, 0.5, 1.6);
    // rebar ribs
    for (var y = 4; y < s; y += 12) {
      h.fillStyle = 'rgba(255,255,255,0.65)'; h.fillRect(0, y, s, 3);
      a.fillStyle = 'rgba(40,22,8,0.30)'; a.fillRect(0, y + 3, s, 2);
    }
    return { map: canvasTex(ac, true), nrm: canvasTex(normalFromHeight(hc, 2.2)), ns: 1.0 };
  }
  var texKnurl = (function () {
    var s = 128;
    var hc = makeCanvas(s);
    var h = hc.getContext('2d');
    h.fillStyle = '#808080'; h.fillRect(0, 0, s, s);
    for (var i = 0; i <= 16; i++) {
      var p = i * s / 16;
      h.strokeStyle = 'rgba(0,0,0,0.85)'; h.lineWidth = 3;
      h.beginPath(); h.moveTo(p, 0); h.lineTo(p, s); h.stroke();
      h.beginPath(); h.moveTo(0, p); h.lineTo(s, p); h.stroke();
      h.strokeStyle = 'rgba(255,255,255,0.5)'; h.lineWidth = 1;
      h.beginPath(); h.moveTo(p + 3, 0); h.lineTo(p + 3, s); h.stroke();
    }
    return canvasTex(normalFromHeight(hc, 2.4));
  })();

  var kitFormed   = genFormedConcrete('#b6b2a7', false);
  var kitSlab     = genFormedConcrete('#aea893', true);
  var kitAgg      = genAggregate();
  var kitMortar   = genTileAdhesive();
  var kitGrout    = genMortar(false);
  var kitJoint    = genJointMortar();
  var kitMembrane = genMembrane();
  var kitTile     = genTile();
  var kitCeil     = genCeiling();
  var kitRust     = genRust();

  // ---------- renderer / scene ----------
  var canvas = host.querySelector('canvas');
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
  } catch (err) {
    // Chrome rate-limits new GL contexts after heavy churn ("context could not be created /
    // blocked"). Don't abort the script — retry init when a context slot likely frees up so the
    // scene self-heals. (We bail before any event listeners are bound, so no double-bind.)
    var tries = (host.__glTries = (host.__glTries || 0) + 1);
    if (tries <= 12) setTimeout(mech3dInit, 900);
    if (tries === 1) {
      var reinit = function () { if (!host.__glOK) mech3dInit(); };
      document.addEventListener('visibilitychange', reinit);
      window.addEventListener('focus', reinit);
    }
    return;
  }
  host.__glOK = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = lowGPU ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.localClippingEnabled = true;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 60);

  // --- image-based environment (soft studio: warm key, cool sky fill) ---
  function buildEnv() {
    var pmrem = new THREE.PMREMGenerator(renderer);
    var env = new THREE.Scene();
    env.background = new THREE.Color(0x23201a);
    function panel(hex, mult, w, h2, pos, rotX, rotY) {
      var m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h2),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(mult), side: THREE.DoubleSide })
      );
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.set(rotX || 0, rotY || 0, 0);
      env.add(m);
    }
    panel(0xfff1d8, 7.0, 12, 7, [5, 9, 5], -Math.PI / 2.4, Math.PI / 5);   // big warm softbox
    panel(0xbfd2e8, 2.4, 14, 9, [-9, 4, -3], 0, Math.PI / 2.4);            // cool sky fill
    panel(0xffe6b8, 1.6, 10, 3, [0, -5, 8], Math.PI / 3, 0);               // warm floor bounce
    panel(0xffffff, 3.2, 1.2, 6, [8, 3, -6], 0, -Math.PI / 2.6);           // thin specular strip
    var rt = pmrem.fromScene(env, 0.035);
    scene.environment = rt.texture;
    pmrem.dispose();
  }
  buildEnv();

  // --- WebGL context loss/restore: heavy multi-canvas pages can lose the GL context
  // (tab backgrounded, browser context limit). Recover instead of going white. ---
  var ctxLost = false;
  var loseExt = renderer.getContext().getExtension('WEBGL_lose_context');
  canvas.addEventListener('webglcontextlost', function (e) {
    e.preventDefault();           // allow the context to be restored
    ctxLost = true;
    // actively request restoration — some browsers won't auto-restore a backgrounded canvas
    setTimeout(function () { try { if (ctxLost && loseExt) loseExt.restoreContext(); } catch (err) {} }, 250);
  }, false);
  canvas.addEventListener('webglcontextrestored', function () {
    try {
      ctxLost = false;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      buildEnv();
      scene.traverse(function (o) {
        if (!o.material) return;
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function (m) {
          m.needsUpdate = true;
          ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'envMap', 'clearcoatNormalMap'].forEach(function (k) {
            if (m[k] && m[k].isTexture) m[k].needsUpdate = true;
          });
        });
      });
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
    } catch (err) { /* swallow — next rAF frame will re-render */ }
  }, false);

  scene.add(new THREE.HemisphereLight(0xcfc4ae, 0x2a2218, 0.30));
  scene.add(new THREE.AmbientLight(0x4a4238, 0.30));
  var key = new THREE.SpotLight(0xffd9a0, 1.35, 0, Math.PI / 4.6, 0.5, 1);
  key.position.set(7, 9, 7); key.castShadow = true;
  key.shadow.mapSize.set(lowGPU ? 1024 : 2048, lowGPU ? 1024 : 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
  scene.add(key);
  var rim = new THREE.DirectionalLight(0x8aa0c0, 0.40);
  rim.position.set(-6, 4, -5);
  scene.add(rim);
  var resinGlow = new THREE.PointLight(0xE8A800, 0, 4.5, 2);
  resinGlow.position.set(1.4, 0.25, 0.9);
  scene.add(resinGlow);

  // ---------- materials ----------
  function pbr(opts) {
    return new THREE.MeshStandardMaterial(Object.assign({
      roughness: 0.9, metalness: 0, transparent: true, opacity: 0, envMapIntensity: 0.55
    }, opts));
  }
  function surf(kit, rx, ry, extra) {
    var map = kit.map.clone(); map.needsUpdate = true; map.repeat.set(rx, ry);
    var nrm = kit.nrm.clone(); nrm.needsUpdate = true; nrm.repeat.set(rx, ry);
    return pbr(Object.assign({
      map: map, normalMap: nrm,
      normalScale: new THREE.Vector2(kit.ns, kit.ns)
    }, extra || {}));
  }
  function eachMat(node, fn) {
    if (!node.isMesh) return;
    var m = node.material;
    if (Array.isArray(m)) m.forEach(fn); else fn(m);
  }

  // ---------- L-shaped layer stack with quarter cutaway ----------
  // Footprint x ∈ [-3,3], z ∈ [-2,2]; notch removed at x>0.5 && z>0.
  var stack = new THREE.Group(); scene.add(stack);
  var layersList = [];
  // box with per-face materials: faces order [+x,-x,+y,-y,+z,-z]
  function faceBox(w, h, d, faces) {
    var b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), faces);
    b.castShadow = true; b.receiveShadow = true;
    return b;
  }
  // outerKit on formed faces, cutKit (aggregate) on the two notch faces
  function addLayer(yTop, yBot, outerM, opts) {
    opts = opts || {};
    var g = new THREE.Group();
    var h = yTop - yBot, cy = (yTop + yBot) / 2;
    if (opts.full) {
      var b = faceBox(6, h, 4, outerM);
      b.position.set(0, cy, 0);
      g.add(b);
    } else {
      var cut = opts.cut || outerM;
      // b1: back slab — +z face is the notch cut (visible where x>0.5)
      var b1 = faceBox(6, h, 2, [outerM, outerM, outerM, outerM, cut, outerM]);
      b1.position.set(0, cy, -1);
      // b2: front-left — +x face is the notch cut
      var b2 = faceBox(3.5, h, 2.06, [cut, outerM, outerM, outerM, outerM, outerM]);
      b2.position.set(-1.25, cy, 0.97);
      g.add(b1); g.add(b2);
    }
    stack.add(g); layersList.push({ group: g });
    return g;
  }

  var Y = { tileT: 1.20, tileB: 1.05, adhB: 0.97, concB: 0.17, memB: 0.09, slabB: -1.11, ceilB: -1.21 };

  var mGrout = surf(kitJoint, 3, 0.6);
  var mGroutCut = surf(kitJoint, 2.0, 0.5);
  var mAdh   = surf(kitMortar, 4, 0.6, { roughness: 0.95 });
  var mAdhCut = surf(kitMortar, 2.0, 0.5, { roughness: 0.95 });
  var mConc  = surf(kitFormed, 2.0, 0.9, { roughness: 0.92 });
  var mConcCut = surf(kitAgg, 1.6, 0.7, { roughness: 0.97, envMapIntensity: 0.4 });
  // ghost the protective concrete so the embedded galvanized reinforcing mesh reads through it
  mConc.userData.maxOpacity = 0.66; mConcCut.userData.maxOpacity = 0.66;
  var mMem   = surf(kitMembrane, 2.4, 1, { roughness: 0.42, envMapIntensity: 0.9 });
  var mSlab  = surf(kitSlab, 2.0, 1.1, { roughness: 0.92 });
  mSlab.transparent = true; mSlab.userData.maxOpacity = 0.66;   // semi-transparent like the protective concrete, so the embedded rebar + through-crack read through
  var mCeil  = surf(kitCeil, 2.4, 1, { roughness: 0.85 });

  // tiles — porcelain pavers, slight per-tile tone variation, none overhanging the notch
  var tileLayer = new THREE.Group(); stack.add(tileLayer);
  layersList.push({ group: tileLayer });
  var tileBase = surf(kitTile, 1, 1, { roughness: 0.45, envMapIntensity: 1.25 });
  // real porcelain-tile geometry: square paver with a small eased (chamfered) top+bottom edge,
  // planar-mapped from above so the face texture reads cleanly.
  function makeTileGeo(size, thick, bev) {
    var hh = size / 2 - bev;
    var sh = new THREE.Shape();
    sh.moveTo(-hh, -hh); sh.lineTo(hh, -hh); sh.lineTo(hh, hh); sh.lineTo(-hh, hh); sh.closePath();
    var geo = new THREE.ExtrudeGeometry(sh, {
      depth: thick - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev,
      bevelSegments: 2, steps: 1, curveSegments: 1
    });
    geo.rotateX(-Math.PI / 2); geo.center();
    var pos = geo.attributes.position, uv = [];
    for (var i = 0; i < pos.count; i++) uv.push(pos.getX(i) / size + 0.5, pos.getZ(i) / size + 0.5);
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    return geo;
  }
  var tileGeo = makeTileGeo(0.94, 0.13, 0.013);
  for (var tx = 0; tx < 6; tx++) for (var tz = 0; tz < 4; tz++) {
    var cx = -3 + 0.5 + tx * 1.0, cz = -2 + 0.5 + tz * 1.0;
    if (cx + 0.48 > 0.5 && cz + 0.48 > 0) continue;       // never overhang the cutaway
    var tmat = tileBase.clone();
    tmat.color.offsetHSL((rnd() - 0.5) * 0.012, (rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.05);
    tmat.roughness = 0.34 + rnd() * 0.16;            // damp clay: wetter spots gleam, dry/dirty stay matte
    var tm = new THREE.Mesh(tileGeo, tmat);
    tm.position.set(cx, (Y.tileT + Y.tileB) / 2 + 0.01, cz);
    tm.castShadow = true; tm.receiveShadow = true;
    tileLayer.add(tm);
  }
  // joint mortar (item 21): fills ONLY the gaps between adjacent tiles, levelled to just under
  // the tile surface. No full slab → no white band on the section face; joints read from above
  // and the tiles sit directly on the wavy adhesive.
  (function buildJoints() {
    var present = function (cx, cz) {
      if (cx < -3 || cx > 3 || cz < -2 || cz > 2) return false;
      return !(cx + 0.48 > 0.5 && cz + 0.48 > 0);
    };
    var JT = 1.19, JB = 1.07, GAP = 0.075;           // joint span (height) and width — thin grout line
    for (var tx = 0; tx < 6; tx++) for (var tz = 0; tz < 4; tz++) {
      var cx = -3 + 0.5 + tx * 1.0, cz = -2 + 0.5 + tz * 1.0;
      if (!present(cx, cz)) continue;
      if (present(cx + 1, cz)) {                      // joint to the +x neighbour (runs along z)
        var jx = new THREE.Mesh(new THREE.BoxGeometry(GAP, JT - JB, 1.0), mGrout.clone());
        jx.position.set(cx + 0.5, (JT + JB) / 2, cz); jx.receiveShadow = true; tileLayer.add(jx);
      }
      if (present(cx, cz + 1)) {                      // joint to the +z neighbour (runs along x)
        var jz = new THREE.Mesh(new THREE.BoxGeometry(1.0, JT - JB, GAP), mGrout.clone());
        jz.position.set(cx, (JT + JB) / 2, cz + 0.5); jz.receiveShadow = true; tileLayer.add(jz);
      }
    }
  })();
  // thin (~5 mm) tile-adhesive bond coat (item 24) with notched-trowel comb ridges — the
  // "wave" the tiles are bedded into: a thin flat bed on the concrete topped by parallel
  // half-round ridges (crest at the tile underside, valleys at the bed) so every section
  // face shows the comb-wave profile of troweled thin-set.
  var adhBed = addLayer(1.02, Y.adhB, mAdh, { cut: mAdhCut });
  (function buildCombRidges() {
    var RID_R = 0.05, RID_PITCH = 0.135, RID_CY = 1.02;   // crest ≈ 1.07 (tile underside)
    var geoFull = new THREE.CylinderGeometry(RID_R, RID_R, 4.0, 14, 1);   // full depth z ∈ [-2,2]
    var geoBack = new THREE.CylinderGeometry(RID_R, RID_R, 2.0, 14, 1);   // notch row z ∈ [-2,0]
    for (var rx = -3 + RID_PITCH / 2; rx <= 3; rx += RID_PITCH) {
      var frontL = rx <= 0.5;
      var r = new THREE.Mesh(frontL ? geoFull : geoBack, mAdh.clone());
      r.rotation.x = Math.PI / 2;                 // axis along z → section faces show the wave
      r.position.set(rx, RID_CY, frontL ? 0 : -1);   // group origin is 0,0,0 → world coords
      r.castShadow = true; r.receiveShadow = true;
      adhBed.add(r);                              // ride the bed layer's reveal (opacity + rise)
    }
  })();
  var concLayer = addLayer(Y.adhB, Y.concB, mConc, { cut: mConcCut });
  // galvanized welded wire mesh embedded mid-depth in the protective concrete (ref: Pavitec)
  (function buildWireMesh() {
    var MY = (Y.adhB + Y.concB) / 2;                 // mid-thickness of the protective concrete
    var galv = new THREE.MeshStandardMaterial({
      color: 0xeef3f6, metalness: 1.0, roughness: 0.15, envMapIntensity: 1.7,
      emissive: 0x7e8a92, emissiveIntensity: 0.10         // bright shiny silver, reads through the concrete
    });
    var WR = 0.018;                                  // wire radius
    function wire(len, mat) { return new THREE.Mesh(new THREE.CylinderGeometry(WR, WR, len, 8), mat); }
    var STEP = 0.25;                                 // tight square grid (ref: reinforcing screed mesh)
    // longitudinal wires running along X (constant z), clipped to the L footprint
    for (var z = -2; z <= 2.0001; z += STEP) {
      var xMax = z > 0.001 ? 0.5 : 3;                // notch removes x>0.5 where z>0
      var len = xMax + 3, w = wire(len, galv.clone());
      w.rotation.z = Math.PI / 2;                    // axis → X
      w.position.set((-3 + xMax) / 2, MY - 0.011, z);
      w.castShadow = true; concLayer.add(w);
    }
    // transverse wires running along Z (constant x), clipped to the L footprint
    for (var x = -3; x <= 3.0001; x += STEP) {
      var zMax = x > 0.501 ? 0 : 2;
      var len2 = zMax + 2, w2 = wire(len2, galv.clone());
      w2.rotation.x = Math.PI / 2;                   // axis → Z
      w2.position.set(x, MY + 0.011, (-2 + zMax) / 2);
      w2.castShadow = true; concLayer.add(w2);
    }
  })();
  addLayer(Y.concB, Y.memB, mMem, { full: true });   // heavily degraded waterproofing membrane (continuous)
  addLayer(Y.memB, Y.slabB, mSlab, { full: true });  // structural slab
  addLayer(Y.slabB, Y.ceilB, mCeil, { full: true }); // ceiling

  // ---------- cut rebar: rusty stubs protruding from slab section faces ----------
  var rustM = surf(kitRust, 1, 1, { roughness: 0.78, metalness: 0.35, envMapIntensity: 0.7 });
  rustM.side = THREE.DoubleSide;   // ensure the end caps render so cut/protruding bars look solid, not hollow
  // keep the rebar opaque + lightly self-lit so the FULL grid stays clearly visible through the
  // now semi-transparent concrete (the transparent slab no longer washes the bars out)
  rustM.transparent = false; rustM.emissive = new THREE.Color(0x6e3a1c); rustM.emissiveIntensity = 0.3;
  var rebarEndM = pbr({ color: 0x55534e, roughness: 0.35, metalness: 0.9, envMapIntensity: 1.1 });
  var rebarG = new THREE.Group(); scene.add(rebarG);
  // deformed-bar geometry matching the reference photos: a core rod whose surface carries
  // periodic angled transverse rib deformations plus two opposed longitudinal ribs (the seam).
  // Axis along Y, centred, so the existing stub-orientation rotations are unchanged.
  function buildRebarGeo(len, R) {
    var ribCount = Math.max(2, Math.round(len / 0.07));   // transverse rib pitch (scaled to bar length)
    var NL = Math.max(24, ribCount * 2);                  // axial segments track the rib count
    var NS = 22;
    var pos = [], idx = [];
    for (var i = 0; i <= NL; i++) {
      var t = i / NL, y = (t - 0.5) * len;
      for (var j = 0; j < NS; j++) {
        var th = j / NS * Math.PI * 2;
        // angled transverse ribs (slight helical lean like real rolled bar)
        var ring = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * t * ribCount - th * 1.4), 3);
        // two opposed longitudinal ribs running the full length
        var lon = Math.pow(Math.max(0, Math.cos(th)), 8) + Math.pow(Math.max(0, Math.cos(th - Math.PI)), 8);
        var r = R * (1 + 0.20 * ring + 0.12 * lon);
        pos.push(Math.cos(th) * r, y, Math.sin(th) * r);
      }
    }
    for (var i2 = 0; i2 < NL; i2++) for (var j2 = 0; j2 < NS; j2++) {
      var jn = (j2 + 1) % NS;
      var a0 = i2 * NS + j2, a1 = i2 * NS + jn, b0 = (i2 + 1) * NS + j2, b1 = (i2 + 1) * NS + jn;
      idx.push(a0, b0, a1, a1, b0, b1);
    }
    // solid end caps so a cut/protruding bar shows a filled steel cross-section (not a hollow tube)
    var cBot = pos.length / 3; pos.push(0, -len / 2, 0);          // bottom centre
    for (var jb = 0; jb < NS; jb++) { var jbn = (jb + 1) % NS; idx.push(cBot, jbn, jb); }
    var cTop = pos.length / 3; pos.push(0, len / 2, 0);           // top centre
    var ringTop = NL * NS;
    for (var jt = 0; jt < NS; jt++) { var jtn = (jt + 1) % NS; idx.push(cTop, ringTop + jt, ringTop + jtn); }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  var rebarGeo = buildRebarGeo(0.09, 0.04);
  function rebarStub(x, y, z, alongX) {
    var g = new THREE.Group();
    var bar = new THREE.Mesh(rebarGeo, rustM.clone());
    bar.rotation.x = alongX ? 0 : Math.PI / 2;
    if (alongX) bar.rotation.z = Math.PI / 2;
    var end = new THREE.Mesh(new THREE.CircleGeometry(0.042, 14), rebarEndM.clone());
    if (alongX) { end.rotation.y = Math.PI / 2; end.position.x = 0.046; }
    else end.position.z = 0.046;
    bar.castShadow = true;
    g.add(bar); g.add(end);
    g.position.set(x, y, z);
    rebarG.add(g);
  }
  // full-length deformed bar lying along X or Z, with a solid bright-steel domed cut-end at each
  // tip so the cross-section always reads as solid metal (never a dark hollow ring), regardless
  // of viewing/lighting angle.
  var endCapGeo = new THREE.SphereGeometry(0.044, 18, 12);
  var endSteelM = pbr({ color: 0x9a958c, roughness: 0.34, metalness: 0.95, envMapIntensity: 1.2 });
  function barEndCap(alongX, px, py, pz) {
    var c = new THREE.Mesh(endCapGeo, endSteelM);
    c.position.set(px, py, pz);
    if (alongX) c.scale.x = 0.42; else c.scale.z = 0.42;   // flatten along the bar axis -> domed cut face
    c.castShadow = true;
    rebarG.add(c);
  }
  function longBar(alongX, yy, fixed, from, to) {
    var len = Math.abs(to - from), mid = (from + to) / 2;
    var bar = new THREE.Mesh(buildRebarGeo(len, 0.04), rustM.clone());
    if (alongX) { bar.rotation.z = Math.PI / 2; bar.position.set(mid, yy, fixed); }
    else        { bar.rotation.x = Math.PI / 2; bar.position.set(fixed, yy, mid); }
    bar.castShadow = true;
    rebarG.add(bar);
    if (alongX) { barEndCap(true, from, yy, fixed); barEndCap(true, to, yy, fixed); }
    else        { barEndCap(false, fixed, yy, from); barEndCap(false, fixed, yy, to); }
  }
  // Complete reinforcement grid as actually installed: a full orthogonal mat of crossing bars
  // (not just a perimeter frame), at two depths (bottom + top mat). The two directions are
  // STACKED — the transverse layer rests ON TOP of the longitudinal layer, offset by one bar
  // diameter so they tie together rather than merge through each other. The bar ends RUN PAST
  // the concrete faces (starter bars) so the grid is plainly visible protruding from outside.
  var BAR_D = 0.085;   // bar-diameter stack offset between the two crossing layers
  var REB_OUT = 0.16;  // how far the bar ends exceed the concrete faces
  [-0.86, -0.30].forEach(function (yB) {
    for (var z = -1.8; z <= 1.8; z += 0.6) longBar(true,  yB,         z, -3.0 - REB_OUT, 3.0 + REB_OUT);   // longitudinal layer (runs X), ends out past x=±3
    for (var x = -2.7; x <= 2.7; x += 0.6) longBar(false, yB + BAR_D, x, -2.0 - REB_OUT, 2.0 + REB_OUT);   // transverse layer on top (runs Z), ends out past z=±2
  });
  // Drop the rebar grid BEFORE the protective concrete (which carries the galvanized
  // wire mesh), so in the build-up the reinforcement settles first, then the mesh.
  (function () {
    var ci = layersList.findIndex(function (L) { return L.group === concLayer; });
    if (ci < 0) ci = layersList.length;
    layersList.splice(ci, 0, { group: rebarG });
  })();

  // ---------- section-face details ----------
  var FACE_Z = 0.012;
  // irregular fissure path: tapered at the tips, jagged through the middle (multi-frequency)
  function crackPath(x0, y0, y1, n, amp, drift, fz) {
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var f = i / n;
      var yy = lerp(y0, y1, f);
      var env = Math.sin(Math.PI * f);   // 0 at the tips, 1 in the middle
      var wob = (i === 0 || i === n) ? 0 :
        (Math.sin(i * 2.3 + x0 * 5.0) * 0.62 + Math.sin(i * 5.7 + 1.1) * 0.38) * amp * (0.32 + 0.68 * env);
      pts.push(new THREE.Vector3(x0 + drift * f + wob, yy, fz));
    }
    return pts;
  }
  // run of boxes along a fissure path, tapered thin toward the tips (a cleft, not a bar)
  function segmentBar(pts, m, w, d) {
    var g = new THREE.Group();
    var nseg = pts.length - 1;
    for (var i = 0; i < nseg; i++) {
      var a = pts[i], b = pts[i + 1];
      var len = a.distanceTo(b);
      var env = Math.sin(Math.PI * (i + 0.5) / nseg);
      var ww = (w || 0.05) * (0.38 + 0.62 * env);
      var box = new THREE.Mesh(new THREE.BoxGeometry(ww, len * 1.12, d || 0.04), m.clone());
      box.position.copy(a).add(b).multiplyScalar(0.5);
      box.rotation.z = Math.atan2(b.x - a.x, b.y - a.y) * -1;
      g.add(box);
    }
    return g;
  }
  var mCrackDark = new THREE.MeshStandardMaterial({ color: 0x0b0805, roughness: 1, transparent: true, opacity: 0, depthWrite: false });
  function resinMat(extra) {
    return new THREE.MeshPhysicalMaterial(Object.assign({
      color: 0xF3C23A, emissive: 0xE3A823, emissiveIntensity: 0.18,
      roughness: 0.12, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.06,
      transmission: 0, ior: 1.45, reflectivity: 0.5,
      envMapIntensity: 1.2, transparent: true, opacity: 0
    }, extra || {}));
  }

  // Protective-concrete fissure sits embedded in the NOTCH WALL (z≈0), where the screed
  // concrete actually exists — not floating in the cut-away void. Membrane + slab fissures
  // are embedded flush in the front cut face. Thin, tapered, jagged clefts in the concrete.
  // Cracks run through the WHOLE depth of each concrete piece (visible through the now
  // semi-transparent concrete), and the resin fills the entire crack volume.
  // fz = piece centre, crack-box depth = piece z-extent.
  var concCrackPts = crackPath(1.55, Y.adhB, Y.concB, 8, 0.028, 0.10, -1.0);            // protective concrete — back block z∈[-2,0]
  var memCrackPts  = crackPath(2.30, Y.concB, Y.memB, 4, 0.014, -0.02, 0.0);            // cracked membrane (full block z∈[-2,2])
  var slabCrackPts = crackPath(2.30, Y.memB, Y.slabB - 0.02, 12, 0.03, -0.16, 0.0);     // reinforced concrete (full block z∈[-2,2])
  var concCrackDark = segmentBar(concCrackPts, mCrackDark, 0.026, 2.0);  scene.add(concCrackDark);
  var memCrackDark  = segmentBar(memCrackPts,  mCrackDark, 0.05,  4.0);  scene.add(memCrackDark);
  var slabCrackDark = segmentBar(slabCrackPts, mCrackDark, 0.028, 4.0);  scene.add(slabCrackDark);
  var concCrackGold = segmentBar(concCrackPts, resinMat(), 0.034, 2.04); scene.add(concCrackGold);
  var memCrackGold  = segmentBar(memCrackPts,  resinMat(), 0.058, 4.04); scene.add(memCrackGold);
  var slabCrackGold = segmentBar(slabCrackPts, resinMat(), 0.038, 4.04); scene.add(slabCrackGold);
  // cracks are semi-transparent and never occlude what sits behind them (rebar, mesh, layers)
  [concCrackGold, memCrackGold, slabCrackGold].forEach(function (g) {
    g.children.forEach(function (m) { m.material.transparent = true; m.material.depthWrite = false; m.renderOrder = 4; });
  });
  [concCrackDark, memCrackDark, slabCrackDark].forEach(function (g) {
    g.children.forEach(function (m) { m.renderOrder = 3; });
  });

  // ---- step 1: liquid resin pool spreading radially across the WHOLE membrane ----
  var PACKER_X = 1.2, PACKER_Z = 0.05;
  var fpClips = [
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), 3.006),
    new THREE.Plane(new THREE.Vector3(1, 0, 0), 2.985),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), 2.006),
    new THREE.Plane(new THREE.Vector3(0, 0, 1), 1.985)
  ];
  var poolMat = new THREE.MeshPhysicalMaterial({
    color: 0xF3C23A, emissive: 0xE3A823, emissiveIntensity: 0.18,
    roughness: 0.10, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05,
    transmission: 0, ior: 1.45, reflectivity: 0.5,
    envMapIntensity: 1.05, transparent: true, opacity: 0,
    clippingPlanes: fpClips, side: THREE.DoubleSide
  });
  // irregular liquid edge (like resin self-levelling outward) — given real vertical
  // thickness so the front-cut cross-section reads as a FILLED body on the membrane,
  // not a hairline skin floating above a hollow gap.
  var poolGeo = (function () {
    var shp = new THREE.Shape();
    var N = 48;
    for (var i = 0; i <= N; i++) {
      var a = i / N * Math.PI * 2;
      var r = 1 + 0.06 * Math.sin(a * 3 + 1.7) + 0.045 * Math.sin(a * 7 + 0.4) + 0.03 * Math.sin(a * 11);
      var px = Math.cos(a) * r, py = Math.sin(a) * r;
      i === 0 ? shp.moveTo(px, py) : shp.lineTo(px, py);
    }
    var g = new THREE.ExtrudeGeometry(shp, { depth: 0.085, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.02, bevelSegments: 2, curveSegments: 48 });
    g.rotateX(Math.PI / 2);
    return g;
  })();
  var POOL_H = 0.097;   // total vertical thickness of the pool body (depth + 2×bevel)
  var pool = new THREE.Mesh(poolGeo, poolMat);
  pool.position.set(PACKER_X, Y.concB + POOL_H / 2, PACKER_Z);   // filled body sitting flush ON the membrane top
  pool.scale.set(0.001, 1, 0.001);
  scene.add(pool);
  var POOL_RMAX = 5.5;

  // resin spreading UNDER the membrane — a SECOND liquid sheet mirroring the pool above,
  // hugging the membrane underside. Same irregular self-levelling edge; overhangs the cut
  // faces slightly so its filled cross-section reads as one continuous liquid layer
  // (a spreading body of resin, not strips drawn around the membrane).
  var poolUnderMat = poolMat.clone();
  poolUnderMat.clippingPlanes = fpClips;
  var poolUnder = new THREE.Mesh(poolGeo, poolUnderMat);
  poolUnder.position.set(PACKER_X, Y.memB - POOL_H / 2, PACKER_Z);   // filled body flush UNDER the membrane bottom
  poolUnder.scale.set(0.001, 1, 0.001);
  scene.add(poolUnder);

  // ---- cut-face CAPS: clipping planes slice the spreading disc open but do NOT cap the
  //      cross-section, so once the pool overshoots the cut faces you see into its hollow
  //      interior. These filled gold quads sit exactly at the two cut planes and grow with
  //      the spread, giving a solid filled cross-section flush on the membrane. ----
  var capGeo = new THREE.PlaneGeometry(1, POOL_H);
  function mkCapMat(clips) { var m = poolMat.clone(); m.clippingPlanes = clips; m.opacity = 0; return m; }
  var clipX = [fpClips[0], fpClips[1]];   // keep within x-extent (for front/back caps)
  var clipZ = [fpClips[2], fpClips[3]];   // keep within z-extent (for side caps)
  // ABOVE-membrane caps
  var capAF = new THREE.Mesh(capGeo, mkCapMat(clipX));                 // front cut (z = 2.006)
  capAF.position.set(PACKER_X, Y.concB + POOL_H / 2, 2.006);
  var capAR = new THREE.Mesh(capGeo, mkCapMat(clipZ));                 // right cut (x = 3.006)
  capAR.position.set(3.006, Y.concB + POOL_H / 2, PACKER_Z); capAR.rotation.y = Math.PI / 2;
  // UNDER-membrane caps
  var capUF = new THREE.Mesh(capGeo, mkCapMat(clipX));
  capUF.position.set(PACKER_X, Y.memB - POOL_H / 2, 2.006);
  var capUR = new THREE.Mesh(capGeo, mkCapMat(clipZ));
  capUR.position.set(3.006, Y.memB - POOL_H / 2, PACKER_Z); capUR.rotation.y = Math.PI / 2;
  [capAF, capAR, capUF, capUR].forEach(function (c) { c.material.side = THREE.DoubleSide; scene.add(c); });
  var CAP_DZ_FRONT = 2.006 - PACKER_Z;   // distance from injection centre to the front cut
  var CAP_DX_RIGHT = 3.006 - PACKER_X;   // distance to the right cut
  function updateCap(meshFront, meshRight, R, op) {
    var hwF = R > CAP_DZ_FRONT ? Math.sqrt(Math.max(R * R - CAP_DZ_FRONT * CAP_DZ_FRONT, 0)) : 0;
    meshFront.scale.x = Math.max(2 * hwF, 0.001);
    meshFront.material.opacity = (op > 0.001 && hwF > 0.01) ? op : 0;
    var hdR = R > CAP_DX_RIGHT ? Math.sqrt(Math.max(R * R - CAP_DX_RIGHT * CAP_DX_RIGHT, 0)) : 0;
    meshRight.scale.x = Math.max(2 * hdR, 0.001);
    meshRight.material.opacity = (op > 0.001 && hdR > 0.01) ? op : 0;
  }

  // ---- single cured resin bead emerging where the sealed fissure exits the slab face ----
  //      (one bead at the crack mouth — not a line of drips along a seam)
  var resinDrips = [];
  [[2.14, 0.0]].forEach(function (cfg) {
    var m = resinMat({ emissiveIntensity: 0.35 });
    var dr = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 14), m);
    dr.position.set(cfg[0], Y.slabB + 0.02, 2.012);
    dr.scale.set(0.001, 0.001, 0.001);
    scene.add(dr);
    resinDrips.push({ mesh: dr, stagger: cfg[1] });
  });

  // ---------- injection packer (machined steel + knurled rubber, per photo) ----------
  var packer = new THREE.Group(); scene.add(packer);
  var steel = new THREE.MeshStandardMaterial({ color: 0xd8dbdf, roughness: 0.22, metalness: 1.0, envMapIntensity: 1.25, transparent: true, opacity: 0 });
  var steelDark = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.38, metalness: 0.95, envMapIntensity: 1.1, transparent: true, opacity: 0 });
  var rubber = new THREE.MeshStandardMaterial({
    color: 0x161618, roughness: 0.82, metalness: 0.05, envMapIntensity: 0.5, transparent: true, opacity: 0,
    normalMap: texKnurl, normalScale: new THREE.Vector2(0.9, 0.9)
  });
  rubber.normalMap.repeat.set(4, 2);
  function addPart(geo, m, y) {
    var p = new THREE.Mesh(geo, m);
    p.position.y = y; p.castShadow = true;
    packer.add(p); return p;
  }
  var topY = Y.tileT;
  addPart(new THREE.SphereGeometry(0.032, 20, 16), steel, topY + 0.43);                 // grease nipple ball
  addPart(new THREE.CylinderGeometry(0.018, 0.024, 0.045, 16), steel, topY + 0.395);    // nipple neck
  addPart(new THREE.CylinderGeometry(0.034, 0.034, 0.022, 16), steelDark, topY + 0.366);// nipple hex base
  addPart(new THREE.CylinderGeometry(0.05, 0.05, 0.185, 6), steel, topY + 0.255);       // hex section A
  addPart(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 18), steelDark, topY + 0.148); // turned groove
  addPart(new THREE.CylinderGeometry(0.05, 0.05, 0.185, 6), steel, topY + 0.04);        // hex section B
  addPart(new THREE.CylinderGeometry(0.057, 0.057, 0.028, 24), steelDark, topY - 0.065);// collar at surface
  addPart(new THREE.CylinderGeometry(0.072, 0.072, 0.15, 28), rubber, topY - 0.15);     // knurled sleeve (tile/adhesive)
  addPart(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 28), steelDark, topY - 0.235); // steel band
  addPart(new THREE.CylinderGeometry(0.072, 0.072, 0.17, 28), rubber, topY - 0.33);     // knurled sleeve (concrete)
  addPart(new THREE.CylinderGeometry(0.05, 0.04, 0.03, 18), steelDark, topY - 0.43);    // rounded tip
  packer.position.set(PACKER_X, 0, FACE_Z + 0.08);
  var packerMats = [steel, steelDark, rubber];

  var shaftLen = Y.tileT - (Y.concB + 0.02);
  var shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, shaftLen, 14), resinMat({ emissiveIntensity: 0.4 }));
  shaft.position.set(PACKER_X, Y.tileT - shaftLen / 2, FACE_Z + 0.05);
  scene.add(shaft);

  // ===== PRE-INJECTION TOOLING: power drill, then gas duster (play before the packer) =====
  var INJ_Z = FACE_Z + 0.05;          // injection column z (matches the resin shaft)
  var TOOL_Z = FACE_Z + 0.06;
  function groupOpacity(g, o) {
    g.visible = o > 0.001;
    g.traverse(function (n) {
      if (!n.material) return;
      (Array.isArray(n.material) ? n.material : [n.material]).forEach(function (m) { m.transparent = true; m.opacity = o; });
    });
  }

  // drilled bore-hole: a real masonry-drilled channel matching the SEM reference photos —
  // a near-cylindrical bore whose wall carries a smooth helical drill-swirl relief plus fine
  // machined chatter rings, in pale dusty-concrete grey, closing to a rounded drilled bottom.
  // Built as one high-poly BufferGeometry, centred at origin so the existing drill/fill
  // animation (scale.y from 0, position.y, material.opacity) is untouched.
  var boreTop = Y.tileT, boreLen = Y.tileT - (Y.concB + 0.02);
  var boreGeo = (function () {
    var NS = 120, NR = 220;                // angular / axial resolution (high-poly)
    var H = boreLen, rTop = 0.053, rBot = 0.045;
    function n2(a, b) { var s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return (s - Math.floor(s)) - 0.5; }
    var pos = [], idx = [];
    for (var i = 0; i <= NR; i++) {
      var fy = i / NR;                     // 0 = top (mouth), 1 = bottom
      var y = H / 2 - fy * H;
      var baseR = rTop + (rBot - rTop) * fy;
      // round the drilled bottom into a dome over the last 9%
      if (fy > 0.91) { var b = (fy - 0.91) / 0.09; baseR *= Math.sqrt(Math.max(1 - b * b, 0)); }
      // a faint spalled flare at the very mouth (top 4%)
      if (fy < 0.04) baseR += (0.04 - fy) / 0.04 * 0.004;
      for (var j = 0; j < NS; j++) {
        var th = j / NS * Math.PI * 2;
        var r = baseR
          + 0.0009 * Math.sin(22 * th + 1.2 * Math.PI * 2 * fy)   // fine swept axial striations, slight helical lean
          + 0.0006 * Math.sin(2 * th + 4 * Math.PI * 2 * fy)      // broad helical drill swirl
          + 0.00018 * Math.sin(fy * Math.PI * 70)                  // faint machined chatter
          + 0.00045 * n2(Math.floor(th * 9) / 9, Math.floor(fy * 120) / 120); // concrete pitting
        pos.push(Math.cos(th) * r, y, Math.sin(th) * r);
      }
    }
    for (var i2 = 0; i2 < NR; i2++) for (var j2 = 0; j2 < NS; j2++) {
      var jn = (j2 + 1) % NS;
      var a0 = i2 * NS + j2, a1 = i2 * NS + jn, b0 = (i2 + 1) * NS + j2, b1 = (i2 + 1) * NS + jn;
      idx.push(a0, b0, a1, a1, b0, b1);
    }
    // close the rounded bottom with a centre apex
    var apex = pos.length / 3; pos.push(0, -H / 2, 0);
    for (var j3 = 0; j3 < NS; j3++) { var jn3 = (j3 + 1) % NS; idx.push(NR * NS + j3, apex, NR * NS + jn3); }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  })();
  var bore = new THREE.Mesh(boreGeo,
    new THREE.MeshStandardMaterial({ color: 0x837d72, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0 }));
  bore.position.set(PACKER_X, boreTop - boreLen / 2, INJ_Z);
  scene.add(bore);

  // power drill — realistic cordless drill: contoured motor housing + pistol grip + battery
  // (static), with a knurled keyless chuck and twist bit on a spinning sub-group.
  var drillTool = new THREE.Group(); scene.add(drillTool);
  var drillSpin = new THREE.Group(); drillTool.add(drillSpin);
  (function () {
    // yellow/black cordless drill matching the reference photo:
    // dark twist bit -> chrome chuck nose -> black knurled chuck + yellow torque ring ->
    // yellow motor housing w/ black side-vent grille -> black grip -> clip-in battery pack.
    var bitM   = new THREE.MeshStandardMaterial({ color: 0xcdd3da, roughness: 0.29, metalness: 1.0, envMapIntensity: 1.25 });
    var chromeM = new THREE.MeshStandardMaterial({ color: 0xc6cad0, roughness: 0.2, metalness: 1.0, envMapIntensity: 1.35 });
    var chuckBkM = new THREE.MeshStandardMaterial({ color: 0x161619, roughness: 0.46, metalness: 0.55, envMapIntensity: 0.6 });
    var yellowM = new THREE.MeshStandardMaterial({ color: 0xf2c20a, roughness: 0.45, metalness: 0.18, envMapIntensity: 0.7 });
    var yellowDk = new THREE.MeshStandardMaterial({ color: 0xcf9f06, roughness: 0.5, metalness: 0.18, envMapIntensity: 0.55 });
    var blackM  = new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.78, metalness: 0.12, envMapIntensity: 0.3 });
    var rubberM = new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.22 });

    // --- spinning assembly: a true HSS twist drill matching the reference photo ---
    // Plain round shank (top) -> helically-fluted body (2 flutes, real lands + scoops,
    // swept as a twisted extrusion) -> fluted conical cutting point. Built as one
    // BufferGeometry so the flutes are genuine helical surfaces, not flat decals.
    (function buildTwistBit() {
      var R = 0.026;          // nominal radius (margin / outer diameter)
      var rCore = 0.40 * R;   // flute-valley (web) radius
      var tipY = -0.022;      // very point of the drill
      var pointTop = 0.06;    // where the conical point meets the full-diameter body
      var bodyTop = 0.345;    // top of the fluted section (disappears into the shank)
      var turns = 2.25;       // helical twists across point+body (≈30° helix look)
      var NS = 120;           // cross-section segments
      var NR = 150;           // rings along the axis
      // 2-flute cross-section radius for a local frame angle a (period = PI):
      //   margin land (full R) -> sharp rake drop -> scooped flute valley -> heel climb
      function prof(a) {
        var u = (a % Math.PI) / Math.PI;          // 0..1 within one flute
        if (u < 0) u += 1;
        var land = 0.10, rake = 0.205, valEnd = 0.58;
        if (u < land) return R;                                   // leading margin
        if (u < rake) { var k = (u - land) / (rake - land); return R + (rCore - R) * (0.5 - 0.5 * Math.cos(k * Math.PI)); } // rake face
        if (u < valEnd) { var k2 = (u - rake) / (valEnd - rake); return rCore - 0.07 * R * Math.sin(k2 * Math.PI); }          // flute scoop
        var k3 = (u - valEnd) / (1 - valEnd); return rCore + (R - rCore) * (0.5 - 0.5 * Math.cos(k3 * Math.PI));              // trailing heel
      }
      var pos = [], idx = [];
      var span = bodyTop - tipY;
      for (var i = 0; i <= NR; i++) {
        var fy = i / NR;
        var y = tipY + fy * span;
        var scale = y >= pointTop ? 1 : Math.max(0, (y - tipY) / (pointTop - tipY)); // cone taper over the point
        var phase = turns * Math.PI * 2 * fy;     // helix rotation
        for (var j = 0; j < NS; j++) {
          var a = j / NS * Math.PI * 2;
          var r = prof(a) * scale;
          pos.push(Math.cos(a + phase) * r, y, Math.sin(a + phase) * r);
        }
      }
      for (var i2 = 0; i2 < NR; i2++) {
        for (var j2 = 0; j2 < NS; j2++) {
          var jn = (j2 + 1) % NS;
          var a0 = i2 * NS + j2, a1 = i2 * NS + jn, b0 = (i2 + 1) * NS + j2, b1 = (i2 + 1) * NS + jn;
          idx.push(a0, b0, a1, a1, b0, b1);
        }
      }
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      var bit = new THREE.Mesh(geo, bitM); drillSpin.add(bit);
      // plain round shank above the flutes (overlaps the body top, hides into the chuck)
      var shank = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.30, 26), bitM);
      shank.position.y = bodyTop - 0.01 + 0.15; drillSpin.add(shank);
    })();
    // chrome chuck nose (bright tapered cone the bit emerges from)
    var nose = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.028, 0.50), new THREE.Vector2(0.055, 0.535), new THREE.Vector2(0.078, 0.575), new THREE.Vector2(0.086, 0.61)
    ], 30), chromeM); drillSpin.add(nose);
    // black knurled chuck barrel (fine vertical ribs)
    var chuckBody = new THREE.Mesh(new THREE.CylinderGeometry(0.094, 0.088, 0.17, 32), chuckBkM); chuckBody.position.y = 0.695; drillSpin.add(chuckBody);
    for (var kn = 0; kn < 28; kn++) {
      var rib = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.16, 0.01), chuckBkM);
      var ka = kn / 28 * Math.PI * 2;
      rib.position.set(Math.cos(ka) * 0.094, 0.695, Math.sin(ka) * 0.094); rib.rotation.y = -ka; drillSpin.add(rib);
    }

    // --- static body: yellow torque ring + yellow housing, side vents, grip, battery ---
    // yellow clutch/torque ring with small dark number ticks (the "1·3·5·7·15·17" collar)
    var ring = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.104, 0.11, 36), yellowM); ring.position.y = 0.835; drillTool.add(ring);
    for (var nt = 0; nt < 16; nt++) {
      var na = nt / 16 * Math.PI * 2;
      var numTick = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.045, 0.006), blackM);
      numTick.position.set(Math.cos(na) * 0.106, 0.835, Math.sin(na) * 0.106); numTick.rotation.y = -na; drillTool.add(numTick);
    }
    var ringEdge = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.094, 0.04, 36), yellowDk); ringEdge.position.y = 0.905; drillTool.add(ringEdge);
    // yellow motor housing (contoured barrel, rounded back)
    var housing = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.0, 0.925), new THREE.Vector2(0.092, 0.925), new THREE.Vector2(0.116, 0.965),
      new THREE.Vector2(0.124, 1.05), new THREE.Vector2(0.124, 1.2), new THREE.Vector2(0.112, 1.27),
      new THREE.Vector2(0.07, 1.315), new THREE.Vector2(0.0, 1.325)
    ], 36), yellowM); drillTool.add(housing);
    var endCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 22, 16), yellowDk); endCap.position.y = 1.325; drillTool.add(endCap);
    // black side-vent grille: a recessed dark panel with horizontal slats on the +x flank
    var ventPanel = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.14), blackM); ventPanel.position.set(0.12, 1.12, 0); drillTool.add(ventPanel);
    for (var vs = 0; vs < 5; vs++) {
      var slat = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.13), yellowDk);
      slat.position.set(0.122, 1.05 + vs * 0.034, 0); drillTool.add(slat);
    }
    // black trigger + small dark forward/reverse selector on the housing flank
    var selector = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.055), blackM); selector.position.set(0.11, 0.95, 0.0); drillTool.add(selector);

    // pistol grip — HORIZONTAL, at 90° to the (vertical) bit, like the reference photo.
    // The bit points straight down to bore; the grip extends back along -z so the bit and
    // handle form a clean right angle (L-shape). Black overmold + black trigger.
    var neck = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.12, 0.16), rubberM); neck.position.set(0, 0.93, -0.08); drillTool.add(neck);
    var grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.066, 0.4, 8, 16), rubberM);
    grip.position.set(0, 0.93, -0.27); grip.rotation.x = Math.PI / 2; drillTool.add(grip);   // horizontal handle (⟂ to bit)
    var trigger = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 0.05), blackM); trigger.position.set(0, 0.99, -0.05); drillTool.add(trigger);
    // clip-in battery pack at the FAR end of the horizontal grip (cordless): black box + yellow trim
    var batt = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.2), blackM); batt.position.set(0, 0.92, -0.53); drillTool.add(batt);
    var battTop = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.14), rubberM); battTop.position.set(0, 0.93, -0.44); drillTool.add(battTop);
    var battTrim = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.022, 0.205), yellowDk); battTrim.position.set(0, 0.85, -0.53); drillTool.add(battTrim);
    var battClip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), blackM); battClip.position.set(0, 0.92, -0.635); drillTool.add(battClip);
  })();
  drillTool.visible = false;

  // gas duster — Dust-Off style: SHORT STOUT aerosol can, silver/grey label body, a large
  // black molded trigger actuator on top and a long red extension straw aimed into the hole.
  // (straw tip at local y≈0 pointing down; black head low near the hole, can body above)
  var duster = new THREE.Group(); scene.add(duster);
  (function () {
    var canM   = new THREE.MeshStandardMaterial({ color: 0xeef0f1, roughness: 0.38, metalness: 0.18, envMapIntensity: 0.8 });   // white can shell
    var labelM = new THREE.MeshStandardMaterial({ color: 0x202227, roughness: 0.66, metalness: 0.06, envMapIntensity: 0.4 });  // near-black label
    var capM   = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.5, metalness: 0.24, envMapIntensity: 0.55 });  // black molded top
    var redM   = new THREE.MeshStandardMaterial({ color: 0xc4202a, roughness: 0.42, metalness: 0.1, envMapIntensity: 0.45 });
    var strawM = new THREE.MeshStandardMaterial({ color: 0xd83a2e, roughness: 0.4, metalness: 0.08, envMapIntensity: 0.4 });
    var crimpM = new THREE.MeshStandardMaterial({ color: 0xbfc3c7, roughness: 0.3, metalness: 0.9, envMapIntensity: 1.0 });
    var triM   = new THREE.MeshStandardMaterial({ color: 0xc62232, roughness: 0.45, metalness: 0.05, envMapIntensity: 0.4 });
    // long thin red extension straw (tip at local y≈0, pointing straight down into the hole)
    var straw = new THREE.Mesh(new THREE.CylinderGeometry(0.0072, 0.0092, 0.34, 18), strawM); straw.position.y = 0.17; duster.add(straw);
    // black valve nozzle the straw plugs into
    var nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.055, 20), capM); nozzle.position.y = 0.345; duster.add(nozzle);
    // black molded trigger cap (working end pointing DOWN; clips over the can rim above)
    var cap = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.020, 0.30), new THREE.Vector2(0.05, 0.315), new THREE.Vector2(0.085, 0.345),
      new THREE.Vector2(0.12, 0.385), new THREE.Vector2(0.146, 0.43), new THREE.Vector2(0.153, 0.49),
      new THREE.Vector2(0.154, 0.56), new THREE.Vector2(0.150, 0.605), new THREE.Vector2(0.142, 0.63)
    ], 48), capM); duster.add(cap);
    // molded trigger paddle on the front (+z) flank of the cap
    var lever = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.12, 0.045), capM); lever.position.set(0, 0.47, 0.135); lever.rotation.x = 0.32; duster.add(lever);
    var leverTop = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.06), capM); leverTop.position.set(0, 0.535, 0.12); leverTop.rotation.x = 0.32; duster.add(leverTop);
    // aluminium crimp ring where the cap meets the can
    var crimp = new THREE.Mesh(new THREE.CylinderGeometry(0.150, 0.150, 0.03, 48), crimpM); crimp.position.y = 0.645; duster.add(crimp);
    // tall slim white can body (domed base pointing UP), nozzle shoulder at the cap end
    var can = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.0, 0.605), new THREE.Vector2(0.08, 0.61), new THREE.Vector2(0.125, 0.63),
      new THREE.Vector2(0.146, 0.665), new THREE.Vector2(0.150, 0.71), new THREE.Vector2(0.150, 1.52),
      new THREE.Vector2(0.146, 1.575), new THREE.Vector2(0.122, 1.625), new THREE.Vector2(0.07, 1.652),
      new THREE.Vector2(0.0, 1.658)
    ], 48), canM); duster.add(can);
    // dark wraparound label over the lower body + a red logo triangle on the front
    var label = new THREE.Mesh(new THREE.CylinderGeometry(0.1515, 0.1515, 0.7, 48, 1, true), labelM); label.position.y = 1.0; duster.add(label);
    var tri = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.10, 3), triM); tri.position.set(0, 1.22, 0.151); tri.rotation.set(Math.PI / 2, 0, Math.PI); duster.add(tri);
    duster.rotation.z = -0.07;
  })();
  duster.visible = false;

  // dust / debris particles — real 3D polygon grit (shared by drilling spoil + duster blow-out).
  // Each is a low-poly polyhedron with a ballistic trajectory: launched from the hole mouth with
  // an up+outward velocity and pulled back by gravity, so the blow-out erupts as a 3D fountain.
  var HOLE = new THREE.Vector3(PACKER_X, Y.tileT + 0.01, INJ_Z);
  var dustGeos = [
    new THREE.TetrahedronGeometry(1),
    new THREE.OctahedronGeometry(0.85),
    new THREE.DodecahedronGeometry(0.7),
    new THREE.BoxGeometry(1.3, 0.8, 1.0)
  ];
  var dustCols = [0xcabf99, 0xb9ac80, 0xd8cda8, 0xa89a72, 0xe2d8ba];
  var flecks = [];
  for (var fi = 0; fi < 90; fi++) {
    var g = dustGeos[fi % dustGeos.length];
    var fm = new THREE.Mesh(g,
      new THREE.MeshStandardMaterial({ color: dustCols[fi % dustCols.length], roughness: 1, metalness: 0, transparent: true, opacity: 0, flatShading: true }));
    fm.position.copy(HOLE); fm.scale.setScalar(0.001); fm.visible = false; scene.add(fm);
    var az = Math.random() * Math.PI * 2;
    var el = 0.62 + Math.random() * 0.78;            // launch elevation (mostly upward)
    var sp = 0.9 + Math.random() * 1.7;              // launch speed
    flecks.push({
      mesh: fm, ph: Math.random(),
      // unit launch direction (radial-out + up)
      vx: Math.cos(az) * Math.cos(el), vz: Math.sin(az) * Math.cos(el), vy: Math.sin(el),
      sp: sp, sz: 0.012 + Math.random() * 0.03,      // particle radius
      ax: Math.random() * 6.28, ay: Math.random() * 6.28, az2: Math.random() * 6.28,
      sx: (Math.random() - 0.5) * 14, sy: (Math.random() - 0.5) * 14, sz2: (Math.random() - 0.5) * 14 // tumble rates
    });
  }
  function animFlecks(wc, mode, amp) {
    if (amp <= 0.001) { for (var i = 0; i < flecks.length; i++) { flecks[i].mesh.visible = false; flecks[i].mesh.material.opacity = 0; } return; }
    var blow = mode === 'blow';
    var G = blow ? 3.0 : 2.2;                          // gravity pulling debris back down
    var speedScale = blow ? 1.0 : 0.42;
    var rate = blow ? 0.95 : 0.5;                      // how fast each particle cycles its arc
    flecks.forEach(function (f) {
      var tt = ((wc * rate + f.ph) % 1) * (blow ? 1.05 : 1.4);   // trajectory time
      var v = f.sp * speedScale;
      var px = HOLE.x + f.vx * v * tt;
      var pz = HOLE.z + f.vz * v * tt;
      var py = HOLE.y + 0.02 + (f.vy * v * tt - 0.5 * G * tt * tt);
      if (py < HOLE.y - 0.01) py = HOLE.y - 0.01;       // rest on the surface once it lands
      f.mesh.position.set(px, py, pz);
      f.mesh.rotation.set(f.ax + f.sx * tt, f.ay + f.sy * tt, f.az2 + f.sz2 * tt);
      f.mesh.scale.setScalar(f.sz * (blow ? 1.0 : 0.85));
      var life = Math.sin(Math.min(tt, 1) * Math.PI);  // fade in on launch, out on landing
      var o = amp * life * (blow ? 1.0 : 0.7);
      f.mesh.visible = o > 0.02;
      f.mesh.material.opacity = o;
    });
  }

  // ---------- water ----------
  var dripMat = new THREE.MeshStandardMaterial({
    color: 0xbfe2f2, emissive: 0x1e5a7e, emissiveIntensity: 0.35,
    roughness: 0.04, metalness: 0, envMapIntensity: 1.6, transparent: true, opacity: 0
  });
  var drips = [];
  for (var d = 0; d < 3; d++) {
    var dr = new THREE.Mesh(new THREE.SphereGeometry(0.062 - d * 0.012, 16, 12), dripMat.clone());
    dr.scale.set(1, 1.4, 1);
    dr.position.set(2.25, Y.ceilB - 0.2, 1.55);
    scene.add(dr); drips.push(dr);
  }
  var wet = new THREE.Mesh(new THREE.CircleGeometry(0.34, 28),
    new THREE.MeshStandardMaterial({ color: 0x46647a, roughness: 0.18, envMapIntensity: 1.1, transparent: true, opacity: 0 }));
  wet.rotation.x = Math.PI / 2; wet.position.set(2.25, Y.ceilB - 0.006, 1.55);
  scene.add(wet);

  var ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.32 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = Y.ceilB - 1.6;
  ground.receiveShadow = true;
  scene.add(ground);

  // ========================================================================
  //  PRE-STEP-01 WEATHER: rain falling onto standing water pooled on the tiles
  //  (high-fidelity water: transmissive MeshPhysical sheet, animated ripple
  //   normals, expanding raindrop-impact rings, falling streaks + splashes).
  //  Narrative: rain pools on the surface, then "finds the gap" and drains as
  //  the leak begins — so it fades out before the drilling close-up.
  // ========================================================================
  var rainSys = new THREE.Group(); scene.add(rainSys);
  var WATER_Y = Y.tileT + 0.05;                 // shallow standing water just above the tile faces
  // --- L-shaped tile footprint (notch removed at x>0.5 && z>0) ---
  function tileFootprintShape() {
    var sh = new THREE.Shape();
    sh.moveTo(-3, -2); sh.lineTo(3, -2); sh.lineTo(3, 0);
    sh.lineTo(0.5, 0); sh.lineTo(0.5, 2); sh.lineTo(-3, 2); sh.closePath();
    return sh;
  }
  // --- animated ripple normal map kept for the impact rings' subtle shimmer ---
  // (the opaque standing-water sheet was removed — it read as an unwanted dark slab over
  //  the tiles; the rain streaks, surface impact rings and splashes carry the wet effect.)

  // --- falling rain streaks (instanced thin elongated drops) ---
  var RAIN_N = 460;
  var rainGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.34, 5, 1, true);
  var rainMat2 = new THREE.MeshStandardMaterial({
    color: 0xcdddea, transparent: true, opacity: 0.55,
    roughness: 0.2, metalness: 0, emissive: 0x9fb6c8, emissiveIntensity: 0.35,
    depthWrite: false
  });
  var rain = new THREE.InstancedMesh(rainGeo, rainMat2, RAIN_N);
  rain.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  var rainState = [];
  for (var ri = 0; ri < RAIN_N; ri++) {
    rainState.push({
      x: -3.6 + rnd() * 7.2,
      z: -2.6 + rnd() * 5.2,
      y0: WATER_Y + 1.4 + rnd() * 4.2,        // start height (staggered)
      spd: 7.5 + rnd() * 5.5,                  // fall speed (units/s)
      len: 0.7 + rnd() * 0.9                   // streak length scale
    });
  }
  rainSys.add(rain);

  // --- raindrop-impact ripple rings on the water surface ---
  var RING_N = 22;
  var ringGeo = new THREE.RingGeometry(0.4, 0.5, 40);
  ringGeo.rotateX(-Math.PI / 2);
  var rings = [];
  for (var rg = 0; rg < RING_N; rg++) {
    var rmat = new THREE.MeshBasicMaterial({
      color: 0xbfd6e6, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false
    });
    var rm = new THREE.Mesh(ringGeo, rmat);
    rm.position.y = WATER_Y + 0.002;
    rm.renderOrder = 4;
    rings.push({ mesh: rm, mat: rmat, t0: rnd() * 3, period: 0.9 + rnd() * 0.8, x: 0, z: 0, placed: false });
    rainSys.add(rm);
  }
  // pick an impact point inside the L footprint
  function ringPlace(r) {
    var x, z;
    do { x = -3 + rnd() * 6; z = -2 + rnd() * 4; } while (x > 0.5 && z > 0);
    r.x = x; r.z = z; r.mesh.position.set(x, WATER_Y + 0.002, z);
  }
  rings.forEach(ringPlace);

  // --- small splash bursts (tiny instanced specks kicked up at impacts) ---
  var SPLASH_N = 90;
  var splashGeo = new THREE.SphereGeometry(0.012, 6, 5);
  var splash = new THREE.InstancedMesh(splashGeo, rainMat2.clone(), SPLASH_N);
  splash.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  splash.material.opacity = 0.8; splash.material.emissiveIntensity = 0.5;
  var splashState = [];
  for (var si = 0; si < SPLASH_N; si++) {
    var sx, sz; do { sx = -3 + rnd() * 6; sz = -2 + rnd() * 4; } while (sx > 0.5 && sz > 0);
    splashState.push({
      x: sx, z: sz, phase: rnd(), life: 0.4 + rnd() * 0.5,
      vx: (rnd() - 0.5) * 0.6, vz: (rnd() - 0.5) * 0.6, vy: 1.2 + rnd() * 1.4
    });
  }
  rainSys.add(splash);

  var _m4 = new THREE.Matrix4(), _q0 = new THREE.Quaternion(), _sc = new THREE.Vector3();


  // ---------- camera: Catmull-Rom through keyframes ----------
  var CAM = [
    { t: 0.00, r: 11.0, az: 0.90, el: 0.55, tgt: [0, 0.4, 0] },
    { t: 0.12, r: 8.0,  az: 0.66, el: 0.40, tgt: [0.4, 0.6, 0] },
    { t: 0.18, r: 4.8,  az: 0.52, el: 0.30, tgt: [1.2, 0.62, 0.12] },   // drilling close-up
    { t: 0.32, r: 4.9,  az: 0.46, el: 0.27, tgt: [1.2, 0.56, 0.16] },   // dust blow-out
    { t: 0.44, r: 5.3,  az: 0.44, el: 0.24, tgt: [1.4, 0.32, 0.26] },   // packer + pool
    { t: 0.57, r: 5.4,  az: 0.42, el: 0.16, tgt: [1.55, 0.16, 0.5] },   // pool / screed crack
    { t: 0.69, r: 5.2,  az: 0.40, el: 0.06, tgt: [1.7, -0.05, 1.0] },   // membrane
    { t: 0.80, r: 5.8,  az: 0.46, el: 0.00, tgt: [2.1, -0.5, 1.1] },    // slab
    { t: 0.90, r: 7.2,  az: 0.66, el: 0.20, tgt: [1.4, -0.5, 0.6] },    // pull back
    { t: 1.00, r: 10.5, az: 1.05, el: 0.50, tgt: [0, 0.2, 0] }
  ];
  var KT = CAM.map(function (k) { return k.t; });
  var KR = CAM.map(function (k) { return k.r; });
  var KA = CAM.map(function (k) { return k.az; });
  var KE = CAM.map(function (k) { return k.el; });
  var KX = CAM.map(function (k) { return k.tgt[0]; });
  var KY = CAM.map(function (k) { return k.tgt[1]; });
  var KZ = CAM.map(function (k) { return k.tgt[2]; });
  var dragYaw = 0, dragPitch = 0;
  function applyCamera(t, wallclock) {
    var r = crom(KT, KR, t);
    var az = crom(KT, KA, t) + 0.03 * Math.sin(wallclock * 0.25) + dragYaw;
    var el = clamp(crom(KT, KE, t) + 0.012 * Math.sin(wallclock * 0.19 + 1.7) + dragPitch, -0.25, 1.2);
    var tgt = new THREE.Vector3(crom(KT, KX, t), crom(KT, KY, t), crom(KT, KZ, t));
    camera.position.set(
      tgt.x + r * Math.sin(az) * Math.cos(el),
      tgt.y + r * Math.sin(el),
      tgt.z + r * Math.cos(az) * Math.cos(el));
    camera.lookAt(tgt);
  }

  // ---------- timeline application ----------
  function setGroupOpacity(entry, o) {
    entry.group.traverse(function (n) { eachMat(n, function (m) {
      var mx = (m.userData && m.userData.maxOpacity != null) ? m.userData.maxOpacity : 1;
      m.opacity = o * mx;
    }); });
  }
  function fillSegments(group, k, fromEnd) {
    // Smooth, flowing fill: instead of snapping each segment fully on/off, the
    // leading segment fades in continuously as the resin front advances through it,
    // so the penetration reads as a continuous liquid front rather than stepping.
    var n = group.children.length;
    var front = k * n;                                  // fractional segment the front has reached
    group.children.forEach(function (m, i) {
      var order = fromEnd ? (n - 1 - i) : i;
      var local = front - order;                        // <0 not yet, 0..1 filling, >1 full
      var fill = local <= 0 ? 0 : (local >= 1 ? 1 : smooth(local));
      m.material.opacity = 0.85 * fill;                 // semi-transparent resin so it doesn't block items behind
    });
  }
  function apply(t, wallclock) {
    layersList.forEach(function (L, i) {
      var k = easeOut(seg(t, 0.005 + i * 0.015, 0.07 + i * 0.015));
      L.group.position.y = (1 - k) * 2.6;
      setGroupOpacity(L, k);
    });
    var built = seg(t, 0.10, 0.13);
    // dark crack is semi-transparent and fades out as the resin fills, so a filled crack reads as solid resin
    var dConc = built * 0.5 * (1 - smooth(seg(t, 0.57, 0.69)));
    var dMem  = built * 0.5 * (1 - smooth(seg(t, 0.69, 0.80)));
    var dSlab = built * 0.5 * (1 - smooth(seg(t, 0.80, 0.90)));
    concCrackDark.children.forEach(function (m) { m.material.opacity = dConc; });
    memCrackDark.children.forEach(function (m) { m.material.opacity = dMem; });
    slabCrackDark.children.forEach(function (m) { m.material.opacity = dSlab; });

    // ---- pre-injection tooling: power drill bores the port, gas duster clears it ----
    var drillIn   = easeOut(seg(t, 0.155, 0.185));
    var drillBore = smooth(seg(t, 0.185, 0.25));
    var drillOut  = easeOut(seg(t, 0.25, 0.275));
    var drillVis  = clamp(seg(t, 0.15, 0.17), 0, 1) * (1 - clamp(seg(t, 0.27, 0.29), 0, 1));
    drillTool.position.set(PACKER_X, Y.tileT + 0.07 + (1 - drillIn) * 1.4 - 0.42 * drillBore + drillOut * 1.7, TOOL_Z);
    drillSpin.rotation.y = wallclock * 20;
    groupOpacity(drillTool, drillVis);
    var drillDust = clamp(drillVis, 0, 1) * Math.sin(clamp(seg(t, 0.19, 0.25), 0, 1) * Math.PI);

    // bore-hole: deepens as it is drilled, persists, then is filled by the resin shaft
    var boreD = smooth(seg(t, 0.185, 0.25));
    bore.scale.y = Math.max(boreD, 0.001);
    bore.position.y = boreTop - (boreLen * boreD) / 2;

    // gas duster descends, blasts the hole clear, retracts
    var dustIn  = easeOut(seg(t, 0.275, 0.305));
    var blowP   = smooth(seg(t, 0.305, 0.355));
    var dustOut = easeOut(seg(t, 0.355, 0.385));
    var dusterVis = clamp(seg(t, 0.27, 0.29), 0, 1) * (1 - clamp(seg(t, 0.38, 0.40), 0, 1));
    duster.position.set(PACKER_X, Y.tileT + 0.03 + (1 - dustIn) * 1.4 + dustOut * 1.7, TOOL_Z);
    groupOpacity(duster, dusterVis);
    var blowAmp = Math.sin(blowP * Math.PI) * dusterVis;

    // air-blast cone removed — the blow-out reads through the erupting debris particles alone

    // dust flecks (drilling spoil, then blown out by the duster)
    var fAmp = Math.max(drillDust, blowAmp);
    animFlecks(wallclock, drillDust >= blowAmp ? 'drill' : 'blow', fAmp);

    // packer drop + resin shaft
    var pk = easeOut(seg(t, 0.38, 0.42));
    packer.position.y = (1 - pk) * 1.6;
    packerMats.forEach(function (m) { m.opacity = pk; });
    var shaftFill = easeOut(seg(t, 0.41, 0.44));
    shaft.scale.y = Math.max(shaftFill, 0.0001);
    shaft.position.y = Y.tileT - (shaftLen * shaftFill) / 2;
    shaft.material.opacity = shaftFill;
    bore.material.opacity = clamp(seg(t, 0.185, 0.21), 0, 1) * (1 - shaftFill * 0.9);

    // step 1: liquid resin pool spreads radially across the WHOLE membrane
    var s1 = smooth(seg(t, 0.44, 0.57));
    var R = Math.max(s1 * POOL_RMAX, 0.001);
    pool.scale.set(R, 1, R);
    poolMat.opacity = s1 > 0.001 ? 0.7 : 0;
    updateCap(capAF, capAR, R, s1 > 0.001 ? 0.7 : 0);

    // step 2: protective-concrete fissure fills bottom-up (resin drawn up from the pool)
    fillSegments(concCrackGold, smooth(seg(t, 0.57, 0.69)), true);

    // step 3: resin penetrates the cracked membrane (fissure fills top-down through it)
    var s3 = smooth(seg(t, 0.69, 0.80));
    fillSegments(memCrackGold, s3, false);
    // ...and spreads UNDER the membrane as a second liquid sheet, mirroring the pool above
    var sUnder = smooth(seg(t, 0.69, 0.84));
    var RU = Math.max(sUnder * POOL_RMAX, 0.001);
    poolUnder.scale.set(RU, 1, RU);
    poolUnderMat.opacity = sUnder > 0.001 ? 0.7 : 0;
    updateCap(capUF, capUR, RU, sUnder > 0.001 ? 0.7 : 0);

    // step 4: reinforced-concrete fissure seals top-down; a cured bead forms at the exit
    fillSegments(slabCrackGold, smooth(seg(t, 0.80, 0.90)), false);
    resinDrips.forEach(function (cfg) {
      var k = smooth(seg(t, 0.86, 0.95));
      cfg.mesh.scale.set(Math.max(0.9 * k, 0.001), Math.max(1.6 * k, 0.001), Math.max(0.9 * k, 0.001));
      cfg.mesh.position.y = Y.slabB + 0.02 - 0.06 * k;
      cfg.mesh.material.opacity = k > 0.02 ? 1 : 0;
    });

    // water
    var leakOn = seg(t, 0.115, 0.14) * (1 - smooth(seg(t, 0.80, 0.90)));
    var simT = t * DUR;
    drips.forEach(function (dr, i) {
      var cyc = (simT / 1.15 + i * 0.33) % 1;
      dr.position.y = Y.ceilB - 0.12 - cyc * 1.25;
      dr.material.opacity = leakOn * (1 - cyc) * 0.95;
    });
    wet.material.opacity = leakOn * 0.5 * (0.7 + 0.3 * Math.sin(simT * 2));

    // resin glow light follows the active fill front
    var glowK = seg(t, 0.44, 0.57) + seg(t, 0.57, 0.69) + seg(t, 0.69, 0.80) + seg(t, 0.80, 0.90);
    resinGlow.intensity = clamp(glowK, 0, 1) * 0.7 * (0.85 + 0.15 * Math.sin(wallclock * 3));
    resinGlow.position.y = lerp(0.25, -0.6, seg(t, 0.69, 0.9));

    // sealed pulse (subtle, professional)
    var sealedK = seg(t, SEAL_T, 1);
    var pulse = 0.18 + sealedK * 0.08 * (0.5 + 0.5 * Math.sin(wallclock * 2.0));
    shaft.material.emissiveIntensity = pulse + 0.05;
    poolMat.emissiveIntensity = pulse;
    poolUnderMat.emissiveIntensity = pulse;
    concCrackGold.children.concat(slabCrackGold.children, memCrackGold.children).forEach(function (m) { m.material.emissiveIntensity = pulse; });

    updateRain(t, wallclock);
    applyCamera(t, wallclock);
  }

  // ---- pre-step-01 rain + standing-water animation ----
  function updateRain(t, wallclock) {
    var rainK  = smooth(seg(t, 0.0, 0.03)) * (1 - smooth(seg(t, 0.10, 0.155)));
    var waterK = smooth(seg(t, 0.0, 0.035)) * (1 - smooth(seg(t, 0.115, 0.165)));
    var drain  = smooth(seg(t, 0.115, 0.165));
    var on = (rainK + waterK) > 0.002;
    rainSys.visible = on;
    if (!on) return;

    // (standing-water sheet removed) — rain streaks, impact rings and splashes only

    // falling rain streaks
    rainMat2.opacity = 0.55 * rainK;
    for (var i = 0; i < RAIN_N; i++) {
      var p = rainState[i];
      var span = p.y0 - WATER_Y;
      var yy = WATER_Y + span - ((wallclock * p.spd + i * 0.37) % span);
      _q0.identity(); _sc.set(1, p.len, 1);
      _m4.compose(new THREE.Vector3(p.x, yy, p.z), _q0, _sc);
      rain.setMatrixAt(i, _m4);
    }
    rain.instanceMatrix.needsUpdate = true;
    rain.visible = rainK > 0.002;

    // expanding raindrop-impact ripple rings on the surface
    for (var r = 0; r < RING_N; r++) {
      var rr = rings[r];
      var lp = ((wallclock + rr.t0) % rr.period) / rr.period;   // 0→1 each cycle
      if (lp < rr.lastLp) ringPlace(rr);                        // wrapped → new impact point
      rr.lastLp = lp;
      var rad = 0.04 + lp * 0.62;
      rr.mesh.scale.set(rad / 0.45, 1, rad / 0.45);
      rr.mat.opacity = rainK * Math.pow(1 - lp, 1.6) * 0.55;
    }

    // splash specks kicked up at impacts (ballistic)
    splash.material.opacity = 0.8 * rainK;
    for (var sI = 0; sI < SPLASH_N; sI++) {
      var sp = splashState[sI];
      var lt = (wallclock * 1.5 + sp.phase * 4) % sp.life;
      if (lt < sp.lastLt) { var nx, nz; do { nx = -3 + rnd() * 6; nz = -2 + rnd() * 4; } while (nx > 0.5 && nz > 0); sp.x = nx; sp.z = nz; }
      sp.lastLt = lt;
      var sy = WATER_Y + Math.max(0, sp.vy * lt - 3.6 * lt * lt);
      _q0.identity(); _sc.set(1, 1, 1);
      _m4.compose(new THREE.Vector3(sp.x + sp.vx * lt, sy, sp.z + sp.vz * lt), _q0, _sc);
      splash.setMatrixAt(sI, _m4);
    }
    splash.instanceMatrix.needsUpdate = true;
    splash.visible = rainK > 0.002;
  }

  // ---------- caption + step sync ----------
  var capNum = host.querySelector('.mech3d-cap-num');
  var capTitle = host.querySelector('.mech3d-cap-title');
  var lastCapKey = '';
  function phaseOf(t) {
    if (t < 0.12) return { key: 'intro', num: '—' };
    if (t < 0.16) return { key: 'leak', num: '—' };
    if (t < 0.27) return { key: 'drill', num: '—' };
    if (t < 0.38) return { key: 'duster', num: '—' };
    if (t < STEP_T[0]) return { key: 'packer', num: '—' };
    if (t < STEP_T[1]) return { key: 'step0', num: '01' };
    if (t < STEP_T[2]) return { key: 'step1', num: '02' };
    if (t < STEP_T[3]) return { key: 'step2', num: '03' };
    if (t < SEAL_T) return { key: 'step3', num: '04' };
    return { key: 'sealed', num: '✓' };
  }
  var suppressCardSeek = false;
  function updateCaption(t) {
    var p = phaseOf(t);
    var k = p.key + '|' + lang();
    if (k === lastCapKey) return;
    lastCapKey = k;
    capNum.textContent = p.num;
    capTitle.textContent = p.key.indexOf('step') === 0 ? stepTitle(+p.key.slice(4)) : cap(p.key);
    if (p.key.indexOf('step') === 0) {
      var idx = +p.key.slice(4);
      var active = document.querySelector('.how-step.active');
      if (!active || +active.dataset.idx !== idx) {
        suppressCardSeek = true;
        document.querySelectorAll('.how-step').forEach(function (e) { e.classList.remove('active'); });
        var el = document.querySelector('.how-step[data-idx="' + idx + '"]');
        if (el) el.classList.add('active');
        if (typeof refreshFills === 'function') refreshFills();
        suppressCardSeek = false;
      }
    }
  }
  document.querySelectorAll('.how-step').forEach(function (el) {
    el.addEventListener('click', function () {
      if (suppressCardSeek) return;
      seek(STEP_T[+el.dataset.idx] + 0.001);
    });
  });

  // ---------- playback ----------
  var T = 0, playing = false, lastFrame = null, visible = false, started = false;
  try { var saved = parseFloat(localStorage.getItem(LS_KEY)); if (!isNaN(saved)) T = clamp(saved, 0, 1); } catch (e) {}
  if (reduced) { T = 1; }

  var playBtn = host.querySelector('.mech3d-play');
  var scrub = host.querySelector('.mech3d-scrub');
  var timeEl = host.querySelector('.mech3d-time');
  function fmt(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function save() { try { localStorage.setItem(LS_KEY, T.toFixed(4)); } catch (e) {} }
  function setPlaying(p) {
    playing = p;
    playBtn.textContent = p ? '❚❚' : '▶';
    playBtn.setAttribute('aria-label', p ? 'Pause' : 'Play');
    if (!p) save();
  }
  function seek(t) {
    T = clamp(t, 0, 1);
    scrub.value = Math.round(T * 1000);
    save();
  }
  playBtn.addEventListener('click', function () {
    if (!playing && T >= 0.999) T = 0;
    setPlaying(!playing);
  });
  scrub.addEventListener('input', function () { T = scrub.value / 1000; save(); });
  host.querySelectorAll('.mech3d-mark').forEach(function (m) {
    m.addEventListener('click', function () { seek(parseFloat(m.dataset.t) + 0.001); });
  });
  host.querySelector('.mech3d-replay').addEventListener('click', function () { seek(0); setPlaying(true); });

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      visible = en.isIntersecting;
      if (visible && !started && !reduced) {
        started = true;
        if (T < 0.02 || T >= 0.999) { T = 0; setPlaying(true); }
      }
      if (!visible && playing) setPlaying(false);
    });
  }, { threshold: 0.45 });
  io.observe(host);

  var dragging = false, lx = 0, ly = 0;
  canvas.addEventListener('pointerdown', function (e) { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    dragYaw = clamp(dragYaw + (e.clientX - lx) * 0.005, -1.2, 1.2);
    dragPitch = clamp(dragPitch + (e.clientY - ly) * 0.003, -0.5, 0.6);
    lx = e.clientX; ly = e.clientY;
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
    canvas.addEventListener(ev, function () { dragging = false; });
  });

  function resize() {
    var w = host.clientWidth;
    var h = clamp(Math.round(w * 0.52), 380, 560);
    canvas.style.height = h + 'px';
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(host);
  resize();
  // prime one frame so the canvas is never blank while scrolling into view
  // (also warms shader compilation during load instead of on first scroll)
  apply(T, 0);
  renderer.render(scene, camera);

  var saveTick = 0, lastSecond = -1;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (lastFrame === null) lastFrame = ts;
    var dt = Math.min((ts - lastFrame) / 1000, 0.1);
    lastFrame = ts;
    if (!visible) return;   // fully idle while the section is off screen
    if (playing) {
      T += dt / DUR;
      dragYaw *= Math.pow(0.2, dt); dragPitch *= Math.pow(0.2, dt);
      if (T >= 1) { T = 1; setPlaying(false); }
      scrub.value = Math.round(T * 1000);
      saveTick += dt; if (saveTick > 0.8) { saveTick = 0; save(); }
    }
    timeEl.textContent = fmt(T * DUR) + ' / ' + fmt(DUR);
    var sec = Math.floor(T * DUR);
    if (sec !== lastSecond) {
      lastSecond = sec;
      host.setAttribute('data-screen-label', 'Mechanism 3D t=' + sec + 's');
    }
    updateCaption(T);
    if (ctxLost || renderer.getContext().isContextLost()) return;  // skip drawing on a dead context
    apply(T, ts / 1000);
    renderer.render(scene, camera);
  }
  scrub.value = Math.round(T * 1000);
  requestAnimationFrame(loop);
}

// Build the scene only when the user approaches the section — the procedural
// texture/normal-map generation is heavy main-thread work best kept off page load.
(function () {
  var host = document.getElementById('mech3d');
  if (!host) return;
  if (!('IntersectionObserver' in window)) { mech3dInit(); return; }
  var io = new IntersectionObserver(function (en) {
    if (en[0].isIntersecting) { io.disconnect(); mech3dInit(); }
  }, { rootMargin: '800px 0px' });
  io.observe(host);
})();
