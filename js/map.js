// Weltkarte: Mercator-Projektion auf Canvas mit Tag/Nacht, Wetter, Strecken und Flugzeugen.
const FlightMap = (() => {
  const U = 1000; // Welteinheiten für Path2D
  const wx = lon => (lon + 180) / 360;
  const wy = lat => { const r = Math.max(-84, Math.min(84, lat)) * Math.PI / 180; return 0.5 - Math.log(Math.tan(Math.PI / 4 + r / 2)) / (2 * Math.PI); };
  const latOf = y => (2 * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - Math.PI / 2) * 180 / Math.PI;
  const Y0 = wy(83.5), Y1 = wy(-58);

  // Küsten und Grenzen dekodieren
  const rings = [];
  const landPath = new Path2D(), borderPath = new Path2D();
  const decode = (d, path, close) => {
    let x = 0, y = 0; const pts = [];
    for (let i = 0; i < d.length; i += 2) {
      x += d[i]; y += d[i + 1]; pts.push(x / 100, y / 100);
      const X = wx(x / 100) * U, Y = wy(y / 100) * U;
      i ? path.lineTo(X, Y) : path.moveTo(X, Y);
    }
    if (close) path.closePath();
    return pts;
  };
  for (const r of WORLD.land) {
    const p = decode(r, landPath, true); let a = 999, b = -999, c = 999, d = -999;
    for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); b = Math.max(b, p[i]); c = Math.min(c, p[i + 1]); d = Math.max(d, p[i + 1]); }
    rings.push({ p, a, b, c, d });
  }
  for (const r of WORLD.borders) decode(r, borderPath, false);
  const lakePath = new Path2D(), riverPath = new Path2D();
  for (const r of WORLD.lakes) decode(r, lakePath, true);
  for (const r of WORLD.rivers) decode(r, riverPath, false);
  function isLand(lat, lon) {
    let inside = false;
    for (const { p, a, b, c, d } of rings) {
      if (lat < c || lat > d) continue;
      if (lon < a) lon += 360; else if (lon > b) lon -= 360;
      if (lon < a || lon > b) continue;
      for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
        if ((p[i + 1] > lat) !== (p[j + 1] > lat) && lon < (p[j] - p[i]) * (lat - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) inside = !inside;
    }
    return inside;
  }

  const lines = {};
  function line(a, b) { // Großkreis als fortlaufende Weltkoordinaten
    const k = a + b; if (lines[k]) return lines[k];
    const n = Math.max(12, Math.min(72, Math.round(Sim.dist(a, b) / 120))), out = []; let prev = null;
    for (let i = 0; i <= n; i++) {
      const g = Sim.greatCircle(a, b, i / n); let x = wx(g.lon);
      if (prev !== null) { while (x - prev > 0.5) x--; while (x - prev < -0.5) x++; }
      out.push([x, wy(g.lat)]); prev = x;
    }
    return lines[k] = out;
  }
  function along(pts, f) {
    const s = Math.max(0, Math.min(0.99999, f)) * (pts.length - 1), i = Math.floor(s), u = s - i, p = pts[i], q = pts[i + 1];
    return { x: p[0] + (q[0] - p[0]) * u, y: p[1] + (q[1] - p[1]) * u, ang: Math.atan2(q[1] - p[1], q[0] - p[0]), i, u };
  }

  // Flugzeug von oben, Nase nach rechts, Länge 2
  const icon = new Path2D('M1 0C1 -.08 .86 -.12 .68 -.12L.34 -.13L.02 -.5L.1 -.5C.13 -.5 .13 -.6 .1 -.6L-.07 -.6L-.36 -.96L-.5 -.96L-.24 -.13L-.62 -.09L-.84 -.38L-.97 -.38L-.87 0L-.97 .38L-.84 .38L-.62 .09L-.24 .13L-.5 .96L-.36 .96L-.07 .6L.1 .6C.13 .6 .13 .5 .1 .5L.02 .5L.34 .13L.68 .12C.86 .12 1 .08 1 0Z');

  function cloudSprite(kind) {
    const c = document.createElement('canvas'), n = 220; c.width = c.height = n;
    const g = c.getContext('2d'), col = { storm: '226,236,240', thunder: '92,104,120', fog: '214,220,216', snow: '255,255,255' }[kind];
    let s = 11; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    const puff = (x, y, R, a) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R); };
    if (kind === 'storm') for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 46; i++) { const a = arm * 2.094 + i * 0.085, d = 10 + i * 1.9; puff(n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d, 20 - i * 0.22, 0.34 - i * 0.004); }
    else for (let i = 0; i < 60; i++) { const a = r() * 6.28, d = r() ** 0.7 * 72; puff(n / 2 + Math.cos(a) * d, n / 2 + Math.sin(a) * d * 0.75, 18 + r() * 20, kind === 'fog' ? 0.13 : 0.24); }
    return c;
  }

  return function create(canvas, api) {
    const ctx = canvas.getContext('2d'), bg = document.createElement('canvas'), bctx = bg.getContext('2d');
    const night = document.createElement('canvas'); night.width = 200; night.height = 130; const nctx = night.getContext('2d');
    const sprites = {}; for (const k in Sim.WX) sprites[k] = cloudSprite(k);
    const cam = { x: wx(10), y: wy(47), s: 3000 };
    const layers = { night: true, weather: true, rivals: true, profit: false };
    const glow = document.createElement('canvas'), gctx = glow.getContext('2d'), tex = {}; let glowKey = '', land = null, zoom = null, slide = null;
    for (const n of ['land', 'sea', 'lights']) { const i = new Image(); i.onload = () => { tex[n] = i; bgKey = glowKey = ''; }; i.src = `assets/${n}.jpg`; } // fehlt ein Bild, bleibt der Farbverlauf
    let W = 0, H = 0, dpr = 1, bgKey = '', nightT = -1e9, target = null, hover = null, mouse = null, insetR = 0, insetB = 0;

    const minS = () => Math.max(H / (Y1 - Y0), W / 1.6, 420);
    function clampCam() {
      cam.s = Math.max(minS(), Math.min(26000, cam.s));
      const h = H / 2 / cam.s; cam.y = Math.max(Y0 + h, Math.min(Y1 - h, cam.y)); cam.x -= Math.floor(cam.x);
    }
    function resize() {
      const r = canvas.getBoundingClientRect(); if (!r.width) return;
      dpr = Math.min(2, window.devicePixelRatio || 1); W = r.width; H = r.height;
      canvas.width = bg.width = Math.round(W * dpr); canvas.height = bg.height = Math.round(H * dpr); bgKey = ''; clampCam();
    }
    const sx = x => (x - cam.x) * cam.s + W / 2, sy = y => (y - cam.y) * cam.s + H / 2;
    const copies = () => { const a = [], w = W / 2 / cam.s; for (let k = -2; k <= 2; k++) if (k + 1 > cam.x - w && k < cam.x + w) a.push(k); return a; };
    const near = x => { // nächstgelegene Weltkopie
      let d = x - cam.x; d -= Math.round(d); return cam.x + d; };

    function drawBg() {
      const key = [cam.x, cam.y, cam.s, W, H].join(); if (key === bgKey) return; bgKey = key;
      const g = bctx; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sea = g.createLinearGradient(0, sy(Y0), 0, sy(Y1));
      sea.addColorStop(0, '#3a86b8'); sea.addColorStop(0.5, '#2a6f9f'); sea.addColorStop(1, '#2f78a8');
      g.fillStyle = sea; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high';
      if (tex.sea) for (const k of copies()) g.drawImage(tex.sea, sx(k), sy(Y0), cam.s + 0.6, (Y1 - Y0) * cam.s);
      if (tex.land && !land) { land = g.createPattern(tex.land, 'repeat-x'); land.setTransform(new DOMMatrix([U / tex.land.width, 0, 0, (Y1 - Y0) * U / tex.land.height, 0, Y0 * U])); }
      for (const k of [copies()[0] - 1, ...copies(), copies().at(-1) + 1]) {
        const s = cam.s / U; g.setTransform(dpr * s, 0, 0, dpr * s, dpr * sx(k), dpr * sy(0));
        g.lineJoin = 'round'; g.strokeStyle = 'rgba(214,240,255,.14)'; for (const w of [16, 9, 4]) { g.lineWidth = w / s; g.stroke(landPath); }
        const l = g.createLinearGradient(0, wy(82) * U, 0, wy(-56) * U), at = lat => (wy(lat) - wy(82)) / (wy(-56) - wy(82));
        [[82, '#f1f5f2'], [70, '#dfe8dd'], [62, '#a9c3a0'], [50, '#a3c08c'], [40, '#b9c78c'], [31, '#dccf9b'], [18, '#d8c78d'], [8, '#8fb87c'], [-8, '#86b377'], [-22, '#c9c288'], [-35, '#b3c487'], [-56, '#cfdccb']].forEach(([a, c]) => l.addColorStop(Sim.clamp(at(a), 0, 1), c));
        g.fillStyle = land || l; g.fill(landPath, 'evenodd');
        g.strokeStyle = 'rgba(58,134,188,.8)'; g.lineWidth = Math.min(1.6, cam.s / 3500) / s; g.stroke(riverPath);
        g.fillStyle = '#4a9ad0'; g.fill(lakePath, 'evenodd');
        g.strokeStyle = 'rgba(18,54,80,.7)'; g.lineWidth = 1 / s; g.stroke(landPath);
        g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 2 / s; g.stroke(borderPath); g.strokeStyle = 'rgba(60,40,30,.5)'; g.lineWidth = 0.8 / s; g.stroke(borderPath);
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function drawNight(S) {
      if (Math.abs(S.t - nightT) > 4) {
        nightT = S.t; const w = night.width, h = night.height, im = nctx.createImageData(w, h), s = Sim.sun(S.t), R = Math.PI / 180;
        const sd = Math.sin(s.lat * R), cd = Math.cos(s.lat * R);
        for (let y = 0; y < h; y++) {
          const la = latOf(Y0 + (Y1 - Y0) * (y + 0.5) / h) * R, a = Math.sin(la) * sd, b = Math.cos(la) * cd;
          for (let x = 0; x < w; x++) {
            const v = a + b * Math.cos(((x + 0.5) / w * 360 - 180 - s.lon) * R), i = (y * w + x) * 4;
            im.data[i] = 5; im.data[i + 1] = 16; im.data[i + 2] = 40; im.data[i + 3] = 178 * Sim.clamp((0.08 - v) / 0.3, 0, 1);
          }
        }
        nctx.putImageData(im, 0, 0);
      }
      ctx.imageSmoothingEnabled = true;
      for (const k of copies()) { const a = Math.round(sx(k) * dpr) / dpr; ctx.drawImage(night, a, sy(Y0), Math.round(sx(k + 1) * dpr) / dpr - a, (Y1 - Y0) * cam.s); } // ganze Pixel, sonst Naht an der Datumsgrenze
      if (!tex.lights) return;
      const key = [cam.x, cam.y, cam.s, nightT, W, H].join(); // Stadtlichter nur dort, wo es dunkel ist
      if (key !== glowKey) {
        glowKey = key; if (glow.width !== Math.round(W) || glow.height !== Math.round(H)) { glow.width = Math.round(W); glow.height = Math.round(H); }
        gctx.globalCompositeOperation = 'source-over'; gctx.clearRect(0, 0, W, H); for (const k of copies()) gctx.drawImage(tex.lights, sx(k), sy(Y0), cam.s + 0.5, (Y1 - Y0) * cam.s);
        gctx.globalCompositeOperation = 'destination-in'; for (const k of copies()) gctx.drawImage(night, sx(k), sy(Y0), cam.s + 0.5, (Y1 - Y0) * cam.s);
      }
      ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(glow, 0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
    }
    function trace(pts, to = 1) {
      const e = to < 1 ? along(pts, to) : null;
      for (const k of [-1, 0, 1]) {
        const off = Math.round(cam.x - pts[0][0]) + k, a = sx(Math.min(pts[0][0], pts.at(-1)[0]) + off), b = sx(Math.max(pts[0][0], pts.at(-1)[0]) + off);
        if (b < -50 || a > W + 50) continue;
        const n = e ? e.i + 1 : pts.length;
        for (let i = 0; i < n; i++) i ? ctx.lineTo(sx(pts[i][0] + off), sy(pts[i][1])) : ctx.moveTo(sx(pts[i][0] + off), sy(pts[i][1]));
        if (e) ctx.lineTo(sx(e.x + off), sy(e.y));
      }
    }
    function plane(pts, f, size, color, edge) {
      const q = along(pts, f), x = sx(near(q.x)), y = sy(q.y);
      if (x < -30 || y < -30 || x > W + 30 || y > H + 30) return null;
      const put = (dx, dy, c) => { ctx.save(); ctx.translate(x + dx, y + dy); ctx.rotate(q.ang); ctx.scale(size, size); ctx.fillStyle = c; ctx.fill(icon); if (edge && !dx) { ctx.lineWidth = 0.12; ctx.strokeStyle = edge; ctx.stroke(icon); } ctx.restore(); };
      if (size > 6) put(size * 0.35, size * 0.5, 'rgba(0,25,30,.3)');
      put(0, 0, color); return [x, y];
    }
    // Flugplan der Konkurrenz ist eine reine Funktion der Zeit
    const rivalPos = (S, ri, i, r) => { const d = Sim.dist(r[0], r[1]), ft = d / 850 * 60 + 25, per = 2 * (ft + 70), t = (S.t + ri * 317 + i * 191) % per; return t < ft ? [t / ft, 0] : t < ft + 70 ? null : t < 2 * ft + 70 ? [(t - ft - 70) / ft, 1] : null; };

    let hits = { planes: [], airports: [], labels: [] };
    function draw(S, ui, dt) {
      if (!W) resize(); if (!W) return;
      if (target) {
        const k = 1 - Math.exp(-dt * 5), zoom = target.s ?? cam.s; cam.s += (zoom - cam.s) * k;
        const ox = insetR / 2 / cam.s, oy = insetB / 2 / cam.s; let dx = target.x + ox - cam.x; dx -= Math.round(dx);
        cam.x += dx * k; cam.y += (target.y + oy - cam.y) * k;
        if (!target.follow && Math.abs(dx) * cam.s < 0.5 && Math.abs(zoom - cam.s) < 1) target = null;
      }
      if (zoom) { // weiches Zoomen um den Mauspunkt
        const d = Math.log(zoom.s / cam.s), f = Math.abs(d) < 0.004 ? d : d * (1 - Math.exp(-dt * 14)); zoomNow(Math.exp(f), zoom.x, zoom.y); if (Math.abs(d) < 0.004) zoom = null;
      }
      if (slide) { cam.x -= slide.x * dt / cam.s; cam.y -= slide.y * dt / cam.s; const k = Math.exp(-dt * 5); slide.x *= k; slide.y *= k; if (Math.hypot(slide.x, slide.y) < 8) slide = null; }
      clampCam(); drawBg();
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bg, 0, 0); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (layers.night) drawNight(S);
      ctx.lineCap = ctx.lineJoin = 'round';
      if (layers.weather) for (const w of S.weather) {
        const x = sx(near(wx(w.lon))), y = sy(wy(w.lat)), r = w.r / 360 * cam.s / Math.cos(w.lat * Math.PI / 180) * 1.35;
        if (x < -r || x > W + r || y < -r || y > H + r) continue;
        ctx.save(); ctx.translate(x, y); if (w.kind === 'storm') ctx.rotate((w.lat > 0 ? -1 : 1) * S.t / 500);
        ctx.globalAlpha = 0.85 * Math.min(1, (S.t - w.t0) / 300 + 0.1, (w.t1 - S.t) / 300); ctx.drawImage(sprites[w.kind], -r, -r, 2 * r, 2 * r); ctx.restore();
        if (w.kind === 'thunder' && ui.anim && Math.random() < 0.03) { ctx.strokeStyle = '#fff7b0'; ctx.lineWidth = 2; ctx.beginPath(); const a = x + (Math.random() - 0.5) * r; ctx.moveTo(a, y - 10); ctx.lineTo(a - 5, y + 2); ctx.lineTo(a + 3, y + 2); ctx.lineTo(a - 3, y + 14); ctx.stroke(); }
      }
      const focus = ui.sel?.kind === 'rival' ? ui.sel.id : null;
      if (layers.rivals || focus) S.rivals.forEach((r, ri) => {
        if (focus && r.name !== focus) return; const al = Sim.ally(S, r);
        ctx.strokeStyle = r.color; ctx.globalAlpha = focus ? 0.9 : al ? 0.6 : 0.28; ctx.lineWidth = focus ? 2.2 : al ? 1.6 : 1; ctx.beginPath(); for (const q of r.routes) trace(line(q[0], q[1])); ctx.stroke(); ctx.globalAlpha = 0.9;
        r.routes.forEach((q, i) => { const p = rivalPos(S, ri, i, q); if (p) plane(p[1] ? line(q[1], q[0]) : line(q[0], q[1]), p[0], cam.s < 1800 ? 5 : 7, r.color, 'rgba(6,30,36,.8)'); }); ctx.globalAlpha = 1;
      });
      const used = {}; for (const r of S.routes) used[r.a] = used[r.b] = 1;
      for (const r of S.routes) {
        const sel = ui.sel?.kind === 'route' && ui.sel.id === r.id, n = S.fleet.filter(p => p.route === r.id).length;
        ctx.beginPath(); trace(line(r.a, r.b)); ctx.lineWidth = sel ? 7 : 4.5; ctx.strokeStyle = 'rgba(4,40,46,.4)'; ctx.stroke();
        ctx.lineWidth = sel ? 4 : 2; const y = r.hist.at(-1); ctx.strokeStyle = sel ? '#ffcb05' : layers.profit && y !== undefined ? (y < 0 ? '#ff6a5a' : '#6fd0ff') : '#fff'; ctx.setLineDash(n ? [] : [6, 6]); ctx.stroke(); ctx.setLineDash([]);
      }
      if (ui.plan?.a) {
        ctx.setLineDash([9, 7]); ctx.lineWidth = 3.5; ctx.strokeStyle = '#ffcb05'; ctx.beginPath();
        const b = ui.plan.b || (hover?.kind === 'airport' && hover.id !== ui.plan.a ? hover.id : null);
        if (b) trace(line(ui.plan.a, b));
        else if (mouse) { const A = Sim.ap(ui.plan.a); ctx.moveTo(sx(near(wx(A.lon))), sy(wy(A.lat))); ctx.lineTo(mouse.x, mouse.y); }
        ctx.stroke(); ctx.setLineDash([]);
      }
      // Flughäfen
      hits = { planes: [], airports: [], labels: [] };
      const shown = [], minSize = cam.s < 1500 ? 8 : cam.s < 2600 ? 7 : cam.s < 4200 ? 5 : cam.s < 7000 ? 3 : 1, boxes = [], small = cam.s < 2000;
      const imp = a => (a.code === S.hub ? 100 : 0) + (used[a.code] ? 50 : 0) + (ui.plan?.a === a.code || ui.plan?.b === a.code || (ui.sel?.kind === 'airport' && ui.sel.id === a.code) ? 200 : 0) + a.size;
      for (const a of [...DATA.airports].sort((p, q) => imp(q) - imp(p))) {
        const x = sx(near(wx(a.lon))), y = sy(wy(a.lat)); if (x < -40 || x > W + 40 || y < -20 || y > H + 20) continue;
        if (imp(a) < 50 && a.size < (cam.s < 1100 ? 8 : cam.s < 1700 ? 6 : cam.s < 2600 ? 4 : 1) && !api.picking()) continue;
        const I = imp(a), own = I >= 50, act = I >= 200, R = (own ? 5.5 : 2.4 + a.size * 0.22) * (small && !own ? 0.8 : 1);
        if (Sim.sunAlt(S.t, a.lat, a.lon) < -0.05 && layers.night) { const G = 5 + a.size * 1.8, g = ctx.createRadialGradient(x, y, 0, x, y, G); g.addColorStop(0, 'rgba(255,214,120,.6)'); g.addColorStop(1, 'rgba(255,200,90,0)'); ctx.fillStyle = g; ctx.fillRect(x - G, y - G, 2 * G, 2 * G); }
        ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fillStyle = own ? '#ffcb05' : '#fff'; ctx.fill(); ctx.lineWidth = own ? 2.2 : 1.4; ctx.strokeStyle = '#0c2a30'; ctx.stroke();
        if (S.events.some(e => e.ap === a.code)) { ctx.beginPath(); ctx.arc(x, y, R + 4 + (ui.anim ? Math.sin(performance.now() / 250) : 0), 0, 7); ctx.strokeStyle = S.events.find(e => e.ap === a.code).kind === 'strike' ? '#ff4b3a' : '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
        hits.airports.push([x, y, a.code]); shown.push([a, x, y, R, own, act]);
      }
      for (const [a, x, y, R, own, act] of shown) {
        if (!own && a.size < minSize && !(hover?.id === a.code)) continue;
        const txt = cam.s > 5200 || act || hover?.id === a.code ? `${a.code} ${a.city}` : a.code;
        ctx.font = `700 ${own ? 13 : 12}px Overpass, "Segoe UI", sans-serif`; const w = ctx.measureText(txt).width + 10, h = 18;
        const spot = [[x + R + 4, y - h / 2], [x - R - 4 - w, y - h / 2], [x - w / 2, y - R - h - 3], [x - w / 2, y + R + 3]].find(([X, Y]) => !boxes.some(b => X < b[0] + b[2] && X + w > b[0] && Y < b[1] + h && Y + h > b[1]));
        if (!spot) continue; boxes.push([spot[0], spot[1], w]); hits.labels.push([spot[0], spot[1], w, h, a.code]);
        ctx.fillStyle = own ? '#ffcb05' : 'rgba(9,42,48,.78)'; ctx.beginPath(); ctx.roundRect(spot[0], spot[1], w, h, 3); ctx.fill();
        ctx.fillStyle = own ? '#111' : '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(txt, spot[0] + 5, spot[1] + h / 2 + 1);
      }
      // Länder und Meere nur dort beschriften, wo Platz ist
      const lb = cam.s < 1500 ? 0 : cam.s < 2600 ? 1 : cam.s < 5000 ? 2 : 3; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      const write = (n, lon, lat, size, col, halo, style) => {
        const x = sx(near(wx(lon))), y = sy(wy(lat)); if (x < -80 || x > W + 80 || y < -20 || y > H + 20) return;
        ctx.font = `${style} ${size}px Overpass, "Segoe UI", sans-serif`; const w = ctx.measureText(n).width + 8, X = x - w / 2, Y = y - 9;
        if (boxes.some(b => X < b[0] + b[2] && X + w > b[0] && Y < b[1] + 18 && Y + 18 > b[1])) return; boxes.push([X, Y, w]);
        ctx.lineWidth = 3; ctx.strokeStyle = halo; ctx.strokeText(n, x, y); ctx.fillStyle = col; ctx.fillText(n, x, y);
      };
      const isNight = (lat, lon) => layers.night && Sim.sunAlt(S.t, lat, lon) < 0;
      if (cam.s > 1700) for (const [n, lon, lat, r] of WORLD.countries) if (r <= (cam.s < 2600 ? 2 : cam.s < 4200 ? 3 : 7)) { const q = isNight(lat, lon); write(n, lon, lat, r < 3 ? 15 : 13, q ? 'rgba(236,228,205,.72)' : 'rgba(48,30,18,.88)', q ? 'rgba(10,18,30,.55)' : 'rgba(255,250,232,.55)', '700'); }
      for (const [n, lon, lat, r] of WORLD.seas) if (r <= lb) write(n, lon, lat, r ? 13 : 17, `rgba(214,242,242,${isNight(lat, lon) ? 0.5 : 0.85})`, 'rgba(12,60,70,.35)', 'italic 600');
      ctx.textAlign = 'left';
      for (const p of S.fleet) {
        if (p.phase !== 'fly') continue;
        const f = Sim.progress(S, p), pts = line(p.from, p.to), sel = ui.sel?.kind === 'plane' && ui.sel.id === p.id;
        if (sel) { ctx.beginPath(); trace(pts, f); ctx.strokeStyle = '#ffcb05'; ctx.lineWidth = 4; ctx.stroke(); }
        else for (let i = 0; i < 6; i++) { // ausklingender Kondensstreifen
          const L = 34 / cam.s / Math.max(1e-6, Math.abs(pts.at(-1)[0] - pts[0][0]) + Math.abs(pts.at(-1)[1] - pts[0][1])), a = along(pts, f - L * i / 3), b = along(pts, f - L * (i + 1) / 3); if (f - L * (i + 1) / 3 < 0) break;
          ctx.globalAlpha = 0.55 * (1 - i / 6); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.4 - i * 0.3; ctx.beginPath(); ctx.moveTo(sx(near(a.x)), sy(a.y)); ctx.lineTo(sx(near(b.x)), sy(b.y)); ctx.stroke(); ctx.globalAlpha = 1;
        }
        const size = (7 + Sim.ty(p).len / 12) * Sim.clamp(cam.s / 3000, 0.85, 1.5) * (sel ? 1.25 : 1);
        const at = plane(pts, f, size, '#fff', S.color); if (at) {
          hits.planes.push([...at, p.id]);
          if (sel || (hover?.kind === 'plane' && hover.id === p.id)) { const t = `${p.reg}  ${p.from} → ${p.to}`; ctx.font = '700 13px Overpass, "Segoe UI", sans-serif'; const w = ctx.measureText(t).width + 14, X = Sim.clamp(at[0] - w / 2, 4, W - w - 4), Y = at[1] + size + 7; ctx.fillStyle = '#0b0f10'; ctx.beginPath(); ctx.roundRect(X, Y, w, 22, 4); ctx.fill(); ctx.fillStyle = '#ffcb05'; ctx.fillText(t, X + 7, Y + 12); }
        }
        if (sel && target?.follow) { const q = along(pts, f); target.x = q.x; target.y = q.y; }
      }
    }
    function hit(x, y, S) {
      const best = (l, r) => { let b = null, d = r; for (const h of l) { const e = Math.hypot(h[0] - x, h[1] - y); if (e < d) { d = e; b = h[2]; } } return b; };
      const ap = best(hits.airports, 11), pl = best(hits.planes, 17);
      if (pl && !(ap && api.picking())) return { kind: 'plane', id: pl };
      const lab = hits.labels.find(b => x >= b[0] && x <= b[0] + b[2] && y >= b[1] - 4 && y <= b[1] + b[3] + 4), a = ap || lab?.[4] || best(hits.airports, 20); if (a) return { kind: 'airport', id: a };
      for (const r of S.routes) { const pts = line(r.a, r.b); for (let i = 1; i < pts.length; i++) for (const k of [-1, 0, 1]) {
        const off = Math.round(cam.x - pts[0][0]) + k, x1 = sx(pts[i - 1][0] + off), y1 = sy(pts[i - 1][1]), dx = sx(pts[i][0] + off) - x1, dy = sy(pts[i][1]) - y1, t = Sim.clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        if (Math.hypot(x - x1 - t * dx, y - y1 - t * dy) < 8) return { kind: 'route', id: r.id };
      } }
      return null;
    }
    function zoomAt(f, x = W / 2, y = H / 2) { target = slide = null; zoom = { s: Sim.clamp((zoom?.s ?? cam.s) * f, minS(), 26000), x, y }; }
    function zoomNow(f, x, y) {
      const wX = cam.x + (x - W / 2) / cam.s, wY = cam.y + (y - H / 2) / cam.s;
      cam.s = Math.max(minS(), Math.min(26000, cam.s * f)); cam.x = wX - (x - W / 2) / cam.s; cam.y = wY - (y - H / 2) / cam.s; clampCam();
    }
    const ptr = new Map(); let moved = 0;
    const pos = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); slide = zoom = null; if (!ptr.size) moved = 0; ptr.set(e.pointerId, pos(e)); });
    canvas.addEventListener('pointermove', e => {
      const p = pos(e); mouse = p; const o = ptr.get(e.pointerId);
      if (!o) { hover = hit(p.x, p.y, api.state()); canvas.style.cursor = hover ? 'pointer' : api.picking() ? 'crosshair' : 'grab'; return; }
      if (ptr.size === 1) { const dx = p.x - o.x, dy = p.y - o.y; moved += Math.hypot(dx, dy); if (moved > 5) { target = null; cam.x -= dx / cam.s; cam.y -= dy / cam.s; clampCam(); const n = performance.now(), T = Math.max(8, n - (o.t || n - 16)); p.t = n; p.vx = (o.vx || 0) * 0.6 + dx / T * 400; p.vy = (o.vy || 0) * 0.6 + dy / T * 400; } }
      else { const q = [...ptr].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(o.x - q.x, o.y - q.y), d1 = Math.hypot(p.x - q.x, p.y - q.y); moved += 10; if (d0 > 5) zoomNow(d1 / d0, (p.x + q.x) / 2, (p.y + q.y) / 2); }
      ptr.set(e.pointerId, p);
    });
    canvas.addEventListener('pointerup', e => { const p = pos(e); if (ptr.size === 1 && moved <= 5) api.click(hit(p.x, p.y, api.state())); const o = ptr.get(e.pointerId); if (ptr.size === 1 && o?.t && performance.now() - o.t < 60) slide = { x: o.vx, y: o.vy }; ptr.delete(e.pointerId); if (e.pointerType !== 'mouse') { hover = mouse = null; } });
    canvas.addEventListener('pointercancel', e => ptr.delete(e.pointerId));
    canvas.addEventListener('pointerleave', () => { hover = mouse = null; });
    canvas.addEventListener('wheel', e => { e.preventDefault(); const p = pos(e); zoomAt(Math.exp(-Sim.clamp(e.deltaY, -120, 120) * 0.0022), p.x, p.y); }, { passive: false });
    new ResizeObserver(resize).observe(canvas);
    return {
      draw, layers, zoom: zoomAt, resize,
      setInset(r, b) { insetR = r; insetB = b; },
      focus(code, s) { zoom = slide = null; const a = Sim.ap(code); target = { x: wx(a.lon), y: wy(a.lat), s }; },
      jump(code, s) { const a = Sim.ap(code); cam.x = wx(a.lon); cam.y = wy(a.lat); cam.s = s; target = zoom = slide = null; clampCam(); },
      frame(a, b) { zoom = slide = null; const l = line(a, b), xs = l.map(p => p[0]), ys = l.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        target = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, s: Sim.clamp(Math.min((W - insetR) * 0.72 / (x1 - x0 + 1e-6), (H - insetB) * 0.66 / (y1 - y0 + 1e-6)), minS(), 9000) }; },
      follow(p) { zoom = slide = null; const q = along(line(p.from, p.to), 0.5); target = { x: q.x, y: q.y, follow: true }; },
      isLand,
    };
  };
})();
