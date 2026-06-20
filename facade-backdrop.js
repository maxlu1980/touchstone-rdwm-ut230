// ===== FACADE BACKDROP — two-point perspective, sunlit concrete corner =====
// A building corner photographed under sunshine: the right face is sunlit
// (warm), the left face is in open shade (cool). Both faces recede to their
// own vanishing points (true two-point perspective: verticals stay vertical,
// 1/scale is linear in screen x on each face — exact projective mapping).
// The pointer orbits the camera: horizontal movement swings the view around
// the corner, vertical movement raises/lowers the horizon and eases the
// viewing distance. Rendered into a plain 2D canvas — no CSS 3D — so the
// page's liquid-glass backdrop-filters sample a flat, cheap layer.
(function () {
  const canvas = document.querySelector('.facade-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: false });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 1.25);

  // ---- camera state (damped) ----
  const EASE = 0.05;
  let tx = 0, ty = 0;   // target, -0.5..0.5
  let nx = 0, ny = 0;   // current (lerped)
  let raf = null, ready = false;

  // ---- wall textures in wall space (one tile period wide, tall) ----
  let wallSun = null, wallShade = null, TILE_W = 0, OFF_W = 0;
  const OFF_H = 4400, V_HORIZON = 1800; // wall-space line that sits on the horizon

  const img = new Image();
  img.src = (window.__resources && window.__resources.concreteSunny) || 'assets/concrete-sunny.jpg'; // real board-formed fair-faced concrete, sun-dried
  img.onload = function () {
    buildWalls();
    sizeCanvas();
    ready = true;
    render();
  };

  function buildWalls() {
    // The photo is not a seamless tile, so build a 2×2 mirror block
    // (normal / h-flip / v-flip / hv-flip) — every edge then matches its
    // neighbour exactly and no repeat seams appear on the wall.
    const baseW = Math.round(1150 * DPR);
    const baseH = Math.round(baseW * img.height / img.width);
    TILE_W = baseW * 2;           // seamless period width
    const periodH = baseH * 2;    // seamless period height
    OFF_W = TILE_W + 32;
    function makeWall(tint) {
      const c = document.createElement('canvas');
      c.width = OFF_W; c.height = OFF_H;
      const g = c.getContext('2d', { alpha: false });
      for (let y = 0; y < OFF_H; y += periodH)
        for (let x = 0; x < OFF_W; x += TILE_W)
          for (let i = 0; i < 2; i++)
            for (let j = 0; j < 2; j++) {
              g.save();
              g.translate(x + (i ? baseW * 2 : 0), y + (j ? baseH * 2 : 0));
              g.scale(i ? -1 : 1, j ? -1 : 1);
              g.drawImage(img, 0, 0, baseW, baseH);
              g.restore();
            }
      tint(g, c.width, c.height);
      return c;
    }
    // sun-facing wall: the photo is already sun-dried and bright, so only a
    // light warm key + a touch of sky light — keep the real texture legible
    wallSun = makeWall(function (g, w, h) {
      g.globalCompositeOperation = 'overlay';
      g.fillStyle = 'rgba(255,214,140,0.12)'; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'screen';
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, 'rgba(255,242,210,0.16)');
      sky.addColorStop(0.55, 'rgba(255,242,210,0)');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    });
    // shade-facing wall: cooler, dimmer (open-shade ambient)
    wallShade = makeWall(function (g, w, h) {
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = 'rgb(204,207,217)'; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'overlay';
      g.fillStyle = 'rgba(86,96,122,0.14)'; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    });
  }

  function sizeCanvas() {
    const w = Math.round(canvas.clientWidth * DPR);
    const h = Math.round(canvas.clientHeight * DPR);
    if (w && h && (canvas.width !== w || canvas.height !== h)) {
      canvas.width = w; canvas.height = h;
    }
  }

  function drawStrip(src, u, x, dx, s, yH, H) {
    let srcY = V_HORIZON - yH / s;
    let srcH = H / s;
    if (srcY < 0) srcY = 0;
    if (srcY + srcH > OFF_H) srcY = Math.max(0, OFF_H - srcH);
    ctx.drawImage(src, u % TILE_W, srcY, Math.max(dx / s, 0.5), srcH, x, 0, dx, H);
  }

  function render() {
    if (!ready) return;
    const W = canvas.width, H = canvas.height;
    if (!W || !H) return;

    // camera: swing around the corner (nx), raise/lower horizon + distance (ny)
    const xc = Math.round(W * (0.46 - nx * 0.26));   // corner position on screen
    const yH = H * (0.40 - ny * 0.16);               // horizon height
    const sC = 0.97 + ny * 0.06;                     // scale at the corner (nearest point)
    const invC = 1 / sC;
    // foreshortening of each face: swinging right flattens the right face
    const fR = Math.min(Math.max(0.58 + nx * 0.30, 0.42), 0.78);
    const fL = Math.min(Math.max(0.58 - nx * 0.30, 0.42), 0.78);
    const invR = invC / fR, invL = invC / fL;
    const dx = 4;

    // right (sunlit) face
    let u = 0;
    for (let x = xc; x < W; x += dx) {
      const t = Math.min((x + dx / 2 - xc) / Math.max(W - xc, 1), 1);
      const inv = invC + (invR - invC) * t;
      drawStrip(wallSun, u, x, dx, 1 / inv, yH, H);
      u += dx * inv;
    }
    // left (shaded) face
    u = 0;
    for (let x = xc - dx; x > -dx; x -= dx) {
      const t = Math.min((xc - x - dx / 2) / Math.max(xc, 1), 1);
      const inv = invC + (invL - invC) * t;
      drawStrip(wallShade, u, x, dx, 1 / inv, yH, H);
      u += dx * inv;
    }

    // ---- atmosphere & light, repainted per frame ----
    let g;
    // shade face darkens as it approaches the corner (occlusion)
    const cw = W * 0.10;
    g = ctx.createLinearGradient(xc - cw, 0, xc, 0);
    g.addColorStop(0, 'rgba(38,38,44,0)'); g.addColorStop(1, 'rgba(38,38,44,0.24)');
    ctx.fillStyle = g; ctx.fillRect(xc - cw, 0, cw, H);
    // sunlit arris — the bright corner edge a real photo catches
    ctx.fillStyle = 'rgba(255,246,218,0.6)';
    ctx.fillRect(xc, 0, Math.max(1.5, W * 0.0009), H);
    // ---- distance fog: density grows ~quadratically with depth along each
    // face (multi-stop gradient approximates exp. extinction), so the wall
    // dissolves into atmosphere toward both vanishing points ----
    // right (sunlit) face — warm daylight haze
    g = ctx.createLinearGradient(xc, 0, W, 0);
    g.addColorStop(0, 'rgba(234,228,213,0)');
    g.addColorStop(0.35, 'rgba(234,228,213,0.07)');
    g.addColorStop(0.6, 'rgba(234,228,213,0.19)');
    g.addColorStop(0.8, 'rgba(234,228,213,0.34)');
    g.addColorStop(1, 'rgba(234,228,213,0.52)');
    ctx.fillStyle = g; ctx.fillRect(xc, 0, W - xc, H);
    // left (shaded) face — cooler, slightly denser haze
    g = ctx.createLinearGradient(xc, 0, 0, 0);
    g.addColorStop(0, 'rgba(210,214,223,0)');
    g.addColorStop(0.35, 'rgba(210,214,223,0.08)');
    g.addColorStop(0.6, 'rgba(210,214,223,0.22)');
    g.addColorStop(0.8, 'rgba(210,214,223,0.38)');
    g.addColorStop(1, 'rgba(210,214,223,0.56)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, xc, H);
    // horizon haze band — fog is densest where sightlines are longest
    const hb = Math.max(0.02, Math.min(0.98, yH / H));
    g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(Math.max(hb - 0.30, 0), 'rgba(226,223,214,0)');
    g.addColorStop(hb, 'rgba(226,223,214,0.26)');
    g.addColorStop(Math.min(hb + 0.38, 1), 'rgba(226,223,214,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // sky light above, ground shadow below
    g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(255,252,240,0.30)');
    g.addColorStop(0.22, 'rgba(255,252,240,0)');
    g.addColorStop(0.74, 'rgba(56,46,18,0)');
    g.addColorStop(1, 'rgba(56,46,18,0.20)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  // ---- damped animation loop: only runs while the camera is settling ----
  function frame() {
    nx += (tx - nx) * EASE;
    ny += (ty - ny) * EASE;
    render();
    if (Math.abs(tx - nx) > 0.0004 || Math.abs(ty - ny) > 0.0004) {
      raf = requestAnimationFrame(frame);
    } else { raf = null; }
  }
  function queue() { if (raf === null) raf = requestAnimationFrame(frame); }

  if (!reduceMotion) {
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      tx = e.clientX / window.innerWidth - 0.5;
      ty = e.clientY / window.innerHeight - 0.5;
      queue();
    }, { passive: true });
    document.addEventListener('pointerout', function (e) {
      if (!e.relatedTarget) { tx = 0; ty = 0; queue(); }
    }, { passive: true });
  }
  window.addEventListener('resize', function () { sizeCanvas(); render(); }, { passive: true });
})();
