// Gezeichnete 2D-Ansichten: Flugzeug von der Seite, Außenansicht, Cockpit, Kabine, Vorfeld.
const Scene = (() => {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * Sim.clamp(t, 0, 1)).toString(16).padStart(2, '0')).join(''); };
  const noise = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
  const lerp = (a, b, t) => a + (b - a) * t;
  function fit(c) {
    const r = c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(r.height * d);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, r.width, r.height); return [g, r.width, r.height];
  }

  // ---------- Flugzeug ----------
  function plane(g, T, color, o = {}) { // Ursprung Rumpfmitte, Einheit Meter, Nase rechts
    const L = T.len, D = T.dia, x0 = -L / 2, x1 = L / 2, dark = o.dark || 0, prop = T.eng === 'prop', ttail = prop || T.eng === 'tail';
    const shade = c => mix(c, '#0b1a2c', dark * 0.55);
    const poly = (pts, c) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = c; g.fill(); };
    const rr = (x, y, w, h, r, c) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = c; g.fill(); };
    if (o.gear) {
      const wheel = (x, n, R) => { g.fillStyle = shade('#8a969c'); g.fillRect(x - 0.14, D * 0.4, 0.28, D * 0.62); for (let i = 0; i < n; i++) { g.beginPath(); g.arc(x + (i - (n - 1) / 2) * R * 2.1, D * 0.5 + groundGap(T) - R, R, 0, 7); g.fillStyle = '#1b2226'; g.fill(); g.beginPath(); g.arc(x + (i - (n - 1) / 2) * R * 2.1, D * 0.5 + groundGap(T) - R, R * 0.4, 0, 7); g.fillStyle = '#9aa6ab'; g.fill(); } };
      wheel(x1 - D * 1.45, 1, Math.min(0.62, D * 0.15)); wheel(-L * 0.045, T.seats > 300 ? 3 : 1, Math.min(0.72, D * 0.17));
    }
    // Leitwerk
    const fh = D * (T.deck ? 1.25 : prop ? 1.35 : 1.5);
    g.save(); g.beginPath(); g.moveTo(x0 + D * 2.5, -D * 0.46); g.quadraticCurveTo(x0 + D * 1.7, -D * 0.6, x0 + D * 0.72, -D / 2 - fh); g.lineTo(x0 - D * 0.02, -D / 2 - fh); g.lineTo(x0 + D * 0.4, -D * 0.2); g.closePath();
    g.fillStyle = shade(color); g.fill(); g.clip();
    g.fillStyle = shade(mix(color, '#ffffff', 0.35)); g.beginPath(); g.moveTo(x0 + D * 2.6, -D * 0.3); g.lineTo(x0 + D * 0.2, -D / 2 - fh * 0.62); g.lineTo(x0 - D, -D / 2 - fh * 0.62); g.lineTo(x0 + D * 1.7, -D * 0.1); g.fill();
    g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x0 - D * 0.1, -D / 2 - fh, D * 0.32, fh * 1.3); g.restore();
    if (ttail) poly([[x0 + D * 1.05, -D / 2 - fh], [x0 - D * 0.35, -D / 2 - fh - D * 0.05], [x0 - D * 0.3, -D / 2 - fh + D * 0.08], [x0 + D * 0.9, -D / 2 - fh + D * 0.1]], shade('#c3ced3'));
    // Rumpf
    const body = new Path2D();
    body.moveTo(x1, D * 0.12); body.bezierCurveTo(x1 - D * 0.12, -D * 0.12, x1 - D * 0.6, -D * 0.5, x1 - D * 1.45, -D / 2);
    if (T.hump) { body.lineTo(x1 - D * 1.25, -D * 0.5); body.bezierCurveTo(x1 - D * 1.7, -D * 0.78, x1 - D * 2, -D * 0.78, x1 - D * 2.4, -D * 0.78); body.lineTo(L * 0.1, -D * 0.78); body.quadraticCurveTo(L * 0.03, -D * 0.76, -L * 0.03, -D / 2); }
    body.lineTo(x0 + D * 2.6, -D / 2); body.quadraticCurveTo(x0 + D * 0.9, -D * 0.48, x0 - D * 0.08, -D * 0.2); body.lineTo(x0 - D * 0.05, -D * 0.04);
    body.bezierCurveTo(x0 + D * 1.2, D * 0.12, x0 + D * 2.3, D / 2, x0 + D * 3.6, D / 2); body.lineTo(x1 - D * 1.4, D / 2); body.bezierCurveTo(x1 - D * 0.45, D / 2, x1 - D * 0.02, D * 0.36, x1, D * 0.12); body.closePath();
    const gr = g.createLinearGradient(0, -D * 0.5, 0, D * 0.5); gr.addColorStop(0, shade('#ffffff')); gr.addColorStop(0.55, shade('#f2f5f6')); gr.addColorStop(1, shade('#a9b7bd'));
    g.fillStyle = gr; g.fill(body); g.save(); g.clip(body);
    g.fillStyle = shade(color); g.beginPath(); g.moveTo(x0 + D * 3.3, -D); g.lineTo(x0 + D * 1.6, D); g.lineTo(x0 - D, D); g.lineTo(x0 - D, -D); g.fill();
    g.fillStyle = shade(mix(color, '#ffffff', 0.45)); g.beginPath(); g.moveTo(x0 + D * 3.7, -D); g.lineTo(x0 + D * 2, D); g.lineTo(x0 + D * 1.8, D); g.lineTo(x0 + D * 3.5, -D); g.fill();
    g.fillStyle = 'rgba(20,45,60,.12)'; g.fillRect(x0, D * 0.24, L, D);
    g.restore();
    // Fenster und Türen
    const win = dark > 0.45 ? '#ffe39a' : '#2f4a58', rowsY = T.deck ? [-D * 0.27, D * 0.02] : [-D * 0.1], ws = Math.min(0.36, D * 0.1), step = L > 55 ? 1.15 : 0.95;
    g.fillStyle = win;
    if (!T.load) for (const y of rowsY) for (let x = x0 + D * (T.deck ? 2.6 : 3.4); x < x1 - D * (T.deck ? 1.15 : 1.9); x += step) if (Math.floor((x - x0) / step) % 13) { g.beginPath(); g.roundRect(x, y - ws * 0.65, ws, ws * 1.4, ws * 0.45); g.fill(); }
    if (T.hump && !T.load) for (let x = L * 0.12; x < x1 - D * 2.1; x += step) { g.beginPath(); g.roundRect(x, -D * 0.56, ws, ws * 1.4, ws * 0.45); g.fill(); }
    g.strokeStyle = 'rgba(40,60,70,.5)'; g.lineWidth = 0.09;
    for (const x of [x1 - D * 1.7, x0 + D * 3]) { g.beginPath(); g.roundRect(x, -D * 0.27, Math.min(0.9, D * 0.24), D * 0.5, 0.15); g.stroke(); }
    if (T.load) { g.lineWidth = 0.14; g.beginPath(); g.roundRect(L * 0.17, -D * 0.4, D * 0.95, D * 0.55, 0.2); g.stroke(); }
    const cy = T.hump ? -D * 0.3 : 0; poly([[x1 - D * 0.43, -D * 0.17 + cy], [x1 - D * 0.62, -D * 0.33 + cy], [x1 - D * 1.0, -D * 0.33 + cy], [x1 - D * 0.98, -D * 0.17 + cy]].map(p => T.hump ? [p[0] - D * 0.95, p[1]] : p), dark > 0.45 ? '#ffd98a' : '#1d3440');
    if (T.load && !o.mini) { g.fillStyle = shade(color); g.font = `800 ${D * 0.34}px Overpass, "Segoe UI", sans-serif`; g.textBaseline = 'middle'; g.fillText('CARGO', x0 + D * 4, -D * 0.12); }
    if (o.name && !o.mini) { g.fillStyle = shade(color); const fs = D * 0.25; g.font = `800 ${fs}px Overpass, "Segoe UI", sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'right'; g.fillText(o.name, x1 - D * (T.hump ? 2.6 : 2.0), T.deck ? -D * 0.13 : D * 0.14, L * 0.36); g.textAlign = 'left'; }
    // Triebwerke und Tragfläche
    const eng = (x, y, l, h) => { const q = g.createLinearGradient(0, y - h / 2, 0, y + h / 2); q.addColorStop(0, shade('#e9eef0')); q.addColorStop(1, shade('#8696a0')); poly([[x - l * 0.5, y - h * 0.24], [x - l * 0.72, y], [x - l * 0.5, y + h * 0.24]], shade('#5b6a72')); g.beginPath(); g.roundRect(x - l * 0.5, y - h / 2, l, h, [h * 0.35, h * 0.2, h * 0.2, h * 0.35]); g.fillStyle = q; g.fill(); rr(x + l * 0.36, y - h / 2, l * 0.14, h, h * 0.12, shade(color)); };
    if (T.eng === 'tail') eng(x0 + D * 3.5, -D * 0.2, D * 1.5, D * 0.56);
    if (prop) {
      poly([[L * 0.1, -D * 0.5], [L * 0.09, -D * 0.62], [-L * 0.05, -D * 0.58], [-L * 0.07, -D * 0.46]], shade('#b7c3c9'));
      eng(L * 0.09, -D * 0.32, L * 0.17, D * 0.36); const px = L * 0.185, R = D * 0.68;
      g.fillStyle = 'rgba(40,50,58,.22)'; g.beginPath(); g.ellipse(px, -D * 0.32, D * 0.07, R, 0, 0, 7); g.fill(); g.strokeStyle = shade('#39454b'); g.lineWidth = D * 0.05;
      const a = o.spin || 0.6; for (let i = 0; i < 3; i++) { const yy = Math.sin(a + i * 2.094) * R; g.beginPath(); g.moveTo(px, -D * 0.32); g.lineTo(px, -D * 0.32 + yy); g.stroke(); }
    } else {
      const eh = Math.min(D * 0.56, 3.3), el = T.eng === 'quad' ? L * 0.075 : L * 0.115;
      if (T.eng === 'quad') eng(L * 0.0, D * 0.5, el, eh * 0.85);
      if (T.eng !== 'tail') eng(L * 0.085, D * 0.52, el, eh);
      poly([[L * 0.1, D * 0.2], [-L * 0.14, D * 0.68], [-L * 0.19, D * 0.68], [-L * 0.135, D * 0.24]], shade('#9fafb7'));
      poly([[L * 0.1, D * 0.2], [-L * 0.14, D * 0.68], [-L * 0.155, D * 0.68], [L * 0.03, D * 0.22]], shade('#d5dee2'));
      poly([[-L * 0.14, D * 0.69], [-L * 0.19, D * 0.69], [-L * 0.215, D * 0.3], [-L * 0.195, D * 0.3]], shade(color));
    }
    if (!ttail) poly([[x0 + D * 1.65, -D * 0.16], [x0 + D * 0.1, D * 0.06], [x0 - D * 0.3, D * 0.06], [x0 + D * 0.55, -D * 0.14]], shade('#b4c1c7'));
    if (dark > 0.3 && o.blink) { g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(0, D * 0.55, 0.4, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x0 - D * 0.05, -D * 0.12, 0.3, 0, 7); g.fill(); }
  }
  const groundGap = T => T.eng === 'prop' ? T.dia * 0.32 : T.eng === 'tail' ? T.dia * 0.36 : Math.min(T.dia * 0.56, 3.1);
  function portrait(c, T, color, name) {
    const [g, W, H] = fit(c), s = Math.min(W * 0.92 / Math.max(34, T.len * 1.04), H * 0.88 / (T.dia * 3.1)); // kleine Typen wirken kleiner
    g.translate(W / 2, H * 0.64); g.scale(s, s); plane(g, T, color, { name, gear: true });
  }

  // ---------- Umgebung ----------
  function climate(lat, lon, t) {
    const m = Sim.date(t).getUTCMonth(), a = Math.abs(lat), winter = lat > 0 ? (m < 2 || m > 10) : (m > 4 && m < 8);
    if (a > 66 || (winter && a > 48)) return 'snow';
    if ((lat > 13 && lat < 33 && lon > -18 && lon < 74) || (lat > 24 && lat < 39 && lon > -120 && lon < -102) || (lat < -20 && lat > -31 && lon > 116 && lon < 142)) return 'desert';
    return a < 16 ? 'tropic' : 'temperate';
  }
  const LAND = { snow: ['#c5d6de', '#dfe9ec', '#f6fafb'], desert: ['#c99e6b', '#d9b27a', '#e8c88f'], tropic: ['#3f8a6a', '#3d9455', '#59a848'], temperate: ['#6c9a86', '#6fa564', '#8cb85c'] };
  function cloud(g, x, y, s, c) { g.fillStyle = c; g.beginPath(); for (const [a, b, r] of [[-1.1, 0, 0.42], [-0.5, -0.28, 0.58], [0.2, -0.38, 0.66], [0.85, -0.12, 0.5], [1.35, 0.06, 0.34]]) { g.moveTo(x + a * s + r * s, y + b * s); g.arc(x + a * s, y + b * s, r * s, 0, 7); } g.roundRect(x - 1.5 * s, y - 0.05 * s, 3.18 * s, 0.45 * s, 0.2 * s); g.fill(); }
  // e: {alt 0–1, sun (Sinus), lat, lon, t, land, wx, scroll, city 0–1}
  function sky(g, W, H, e) {
    const day = Sim.clamp((e.sun + 0.08) / 0.3, 0, 1), dusk = Math.max(0, 1 - Math.abs(e.sun - 0.02) / 0.17), grey = e.wx ? 0.6 : 0, hz = H * lerp(0.74, 0.88, e.alt);
    let top = mix('#070f24', mix('#3f97d6', '#1c62ad', e.alt), day), bot = mix('#1c2c4d', '#c4e5f2', day);
    top = mix(top, '#4a3f78', dusk * 0.5); bot = mix(bot, '#ff9d6b', dusk * 0.85);
    if (grey) { const k = mix('#1a222c', '#8f9ea8', day); top = mix(top, k, grey); bot = mix(bot, k, grey * 0.8); }
    const q = g.createLinearGradient(0, 0, 0, hz); q.addColorStop(0, top); q.addColorStop(1, bot); g.fillStyle = q; g.fillRect(0, 0, W, H);
    if (day < 0.5 && !e.wx) { g.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { g.globalAlpha = (0.5 - day) * 1.6 * (0.3 + noise(i + 7) * 0.7); g.fillRect(noise(i) * W, noise(i + 300) * hz * 0.85, 1.6, 1.6); } g.globalAlpha = 1; }
    if (!e.wx) {
      if (e.sun > -0.1) { const x = W * 0.76, y = hz - (e.sun + 0.08) * hz * 0.95, R = Math.min(W, H) * 0.045; const h = g.createRadialGradient(x, y, 0, x, y, R * 6); h.addColorStop(0, 'rgba(255,240,200,.75)'); h.addColorStop(1, 'rgba(255,230,180,0)'); g.fillStyle = h; g.fillRect(x - R * 6, y - R * 6, R * 12, R * 12); g.fillStyle = mix('#ffb25e', '#fffbe8', day); g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); }
      else { const x = W * 0.2, y = H * 0.18, R = Math.min(W, H) * 0.04; g.fillStyle = '#eef2f5'; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.fillStyle = '#cfd8de'; for (const [a, b, r] of [[-0.3, -0.2, 0.22], [0.3, 0.25, 0.28], [0.2, -0.4, 0.13]]) { g.beginPath(); g.arc(x + a * R, y + b * R, r * R, 0, 7); g.fill(); } }
    }
    return { day, dusk, hz, bot, dark: 1 - day };
  }
  function backdrop(g, W, H, e) {
    const k = sky(g, W, H, e), { hz, day, bot } = k, dim = c => mix(mix('#0a1626', c, 0.25 + 0.75 * day), bot, e.wx ? 0.25 : 0.05);
    const cc = mix(mix('#33435c', '#ffffff', day), e.wx ? '#66747f' : k.dusk > 0.3 ? '#ffc7a6' : '#ffffff', e.wx ? 0.65 : 0.35);
    const drift = (n, spd, y0, y1, s0, a) => { for (let i = 0; i < n; i++) { const span = W + 400, x = span - ((noise(i * 3.7 + spd) * span + e.scroll * spd) % span) - 200; g.globalAlpha = a; cloud(g, x, lerp(y0, y1, noise(i + 40 + spd)), s0 * (0.6 + noise(i + 9) * 0.8), cc); } g.globalAlpha = 1; };
    drift(e.wx ? 9 : 5, 0.12, hz * 0.18, hz * 0.62, H * 0.055, 0.55);
    if (e.land) {
      const pal = LAND[climate(e.lat, e.lon, e.t)], amp = lerp(1, 0.35, e.alt);
      [[0.10, 0.004, 0.15, 0], [0.055, 0.007, 0.32, 1]].forEach(([h, f, sp, i]) => { g.fillStyle = mix(dim(pal[i]), bot, i ? 0.22 : 0.5); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) { const u = (x + e.scroll * sp) * f; g.lineTo(x, hz - H * h * amp * (0.55 + 0.3 * Math.sin(u) + 0.22 * Math.sin(u * 2.3 + 1) + 0.12 * Math.sin(u * 5.1))); } g.lineTo(W, H); g.fill(); });
      if (e.city) for (let i = 0; i < 46; i++) { // Skyline
        const span = W + 120, x = span - ((noise(i + 60) * span + e.scroll * 0.4) % span) - 60, w = 12 + noise(i) * 20, h = H * (0.03 + noise(i + 5) ** 2 * 0.24) * e.city; if (i > e.city * 46) break;
        g.fillStyle = mix(dim('#7f98a8'), bot, 0.25 + noise(i + 2) * 0.25); g.fillRect(x, hz - h, w, h + 2);
        if (day < 0.5) { g.fillStyle = 'rgba(255,220,130,.75)'; for (let y = hz - h + 5; y < hz - 5; y += 7) for (let q = 3; q < w - 3; q += 6) if (noise(i * 31 + y * 3 + q) > 0.45) g.fillRect(x + q, y, 2.4, 3); }
      }
      const q = g.createLinearGradient(0, hz, 0, H); q.addColorStop(0, mix(dim(pal[1]), bot, 0.2)); q.addColorStop(1, dim(pal[2])); g.fillStyle = q; g.fillRect(0, hz - 1, W, H);
      if (e.alt > 0.15) { g.globalAlpha = 0.35; for (let i = 0; i < 26; i++) { const r = noise(i), y = lerp(hz + 3, H, r), sp = lerp(0.25, 0.7, r), w = 30 + 90 * r, span = W + 240, x = span - ((noise(i + 11) * span + e.scroll * sp) % span) - 120; g.fillStyle = dim(pal[i % 3]); g.beginPath(); g.ellipse(x, y, w, 3 + 9 * r, 0, 0, 7); g.fill(); } g.globalAlpha = 1; }
      else for (let i = 0; i < 22; i++) { const span = W + 80, x = span - ((noise(i + 21) * span + e.scroll * 0.6) % span) - 40, s = H * 0.022 * (0.7 + noise(i)); g.fillStyle = dim({ snow: '#6e8a86', desert: '#8f9a5a', tropic: '#2c7a45', temperate: '#4b8048' }[climate(e.lat, e.lon, e.t)]); g.beginPath(); g.ellipse(x, hz + 1 - s, s * 0.8, s * 1.3, 0, 0, 7); g.fill(); }
    } else {
      const q = g.createLinearGradient(0, hz, 0, H); q.addColorStop(0, mix(dim('#3b93a8'), bot, 0.45)); q.addColorStop(1, dim('#0f5f74')); g.fillStyle = q; g.fillRect(0, hz, W, H);
      g.fillStyle = `rgba(255,255,255,${0.12 + 0.25 * day})`; for (let i = 0; i < 60; i++) { const r = noise(i), span = W + 60, x = span - ((noise(i + 11) * span + e.scroll * lerp(0.2, 0.8, r)) % span) - 30; g.fillRect(x, lerp(hz + 3, H, r), 6 + 22 * r, 1 + r * 1.4); }
      const sx = W + 60 - ((e.scroll * 0.25 + 300) % (W + 900)); g.fillStyle = dim('#a53b30'); g.beginPath(); g.moveTo(sx - 26, hz + 5); g.lineTo(sx + 26, hz + 5); g.lineTo(sx + 21, hz + 13); g.lineTo(sx - 23, hz + 13); g.fill(); g.fillStyle = dim('#f3f3ee'); g.fillRect(sx - 20, hz - 3, 9, 8); g.fillStyle = dim('#e0b04a'); g.fillRect(sx - 8, hz, 24, 5);
    }
    if (e.alt > 0.55) { g.globalAlpha = (e.alt - 0.55) * 1.6; for (let i = 0; i < 9; i++) { const span = W + 500, x = span - ((i / 9 * span + noise(i) * 60 + e.scroll * 0.35) % span) - 250; cloud(g, x, hz + H * 0.02 + noise(i + 3) * H * 0.06, H * 0.075 * (0.8 + noise(i + 8) * 0.6), cc); } g.globalAlpha = 1; }
    k.front = () => {
      drift(e.wx ? 5 : 2, 1.6, H * 0.15, H * 0.8, H * 0.1, e.alt > 0.08 ? (e.wx ? 0.5 : 0.33) : 0);
      if (e.wx) {
        const snow = e.wx.kind === 'snow'; g.strokeStyle = `rgba(230,240,248,${e.wx.kind === 'fog' ? 0 : 0.5})`; g.fillStyle = '#fff'; g.lineWidth = 1.2; g.beginPath();
        for (let i = 0; i < 120; i++) { const y = (noise(i + 80) * H + e.clock * (snow ? 60 : 620)) % H, x = ((noise(i) * W - e.clock * (snow ? 50 : 160)) % W + W) % W; if (snow) g.fillRect(x, y, 2.6, 2.6); else { g.moveTo(x, y); g.lineTo(x - 5, y + 15); } } g.stroke();
        if (e.wx.kind === 'fog') { g.fillStyle = `rgba(200,210,214,${0.45 * (1 - e.alt) + 0.1})`; g.fillRect(0, 0, W, H); }
        if (e.wx.kind === 'thunder' && !e.still && noise(Math.floor(e.clock * 6)) > 0.965) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, W, H); }
      }
    };
    k.dim = dim; return k;
  }
  function tarmac(g, W, H, k, scroll, y) {
    g.fillStyle = k.dim('#56626a'); g.fillRect(0, y, W, H - y); g.fillStyle = k.dim('#66737b'); g.fillRect(0, y, W, 3);
    g.fillStyle = k.dim('#eef1f0'); for (let x = -((scroll * 1) % 90); x < W; x += 90) g.fillRect(x, y + (H - y) * 0.62, 46, 4);
    if (k.day < 0.6) for (let x = -((scroll * 1) % 60); x < W; x += 60) { g.fillStyle = 'rgba(255,225,140,.9)'; g.beginPath(); g.arc(x, y + 2, 2.4, 0, 7); g.fill(); }
  }
  const flightEnv = (S, p, clock, scroll, isLand, still) => {
    const f = Sim.progress(S, p), km = Sim.dist(p.from, p.to), fly = p.phase === 'fly', pos = fly ? Sim.greatCircle(p.from, p.to, f) : Sim.ap(p.at), alt = fly ? Sim.altitude(f, km) : 0;
    const A = f < 0.5 ? Sim.ap(p.from) : Sim.ap(p.to), nearC = fly ? 1 - alt : 1, land = alt < 0.12 || isLand(pos.lat, pos.lon);
    return { f, km, fly, alt, lat: pos.lat, lon: pos.lon, t: S.t, sun: Sim.sunAlt(S.t, pos.lat, pos.lon), land, wx: Sim.weatherAt(S, pos.lat, pos.lon), city: land && nearC > 0.4 ? (fly ? A : Sim.ap(p.at)).size / 10 * Sim.clamp(nearC * 1.6 - 0.6, 0, 1) : 0, clock, scroll, still };
  };
  const pitchOf = e => !e.fly ? 0 : e.f < 0.5 ? (e.alt < 1 ? Math.min(9, e.f * e.km / 4) : 0) : (e.alt < 1 ? -3 : 0);

  // ---------- Außenansicht ----------
  function exterior(c, S, p, env) {
    const [g, W, H] = fit(c), T = Sim.ty(p), e = env, k = backdrop(g, W, H, e), gy = H * 0.86 + H * 1.1 * Sim.clamp(e.alt * 5, 0, 1);
    if (!e.fly) terminal(g, W, H, k, Sim.ap(p.at));
    if (gy < H) tarmac(g, W, H, k, e.scroll, gy);
    const s = Math.min(W * 0.66 / T.len, H * 0.5 / (T.dia * 2.9)) * (0.72 + 0.28 * Math.min(1, T.len / 60)), wheels = (T.dia / 2 + groundGap(T)) * s, onG = H * 0.86 + H * 0.05 - wheels;
    const bump = e.still ? 0 : Math.sin(e.clock * 1.1) * 2 + (e.wx && e.alt > 0.05 ? Math.sin(e.clock * 17) * 1.6 + Math.sin(e.clock * 5.3) * 4 : 0);
    const y = lerp(onG, H * 0.46, Sim.clamp(e.alt * 2.5, 0, 1)) + (e.alt > 0.02 ? bump : 0);
    if (e.alt < 0.02) { g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(W / 2, H * 0.915, T.len * s * 0.47, H * 0.014, 0, 0, 7); g.fill(); }
    if (e.alt > 0.8 && !e.wx) for (const dy of [0.28, 0.42]) { const x = W / 2 - T.len * s * 0.45, q = g.createLinearGradient(x, 0, 0, 0); q.addColorStop(0, `rgba(255,255,255,${0.5 * (0.3 + 0.7 * k.day)})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, y + T.dia * s * dy, x, T.dia * s * 0.09); }
    g.save(); g.translate(W / 2, y); g.rotate(-pitchOf(e) * Math.PI / 180); g.scale(s, s);
    plane(g, T, S.color, { name: S.name, dark: k.dark, gear: e.alt < 0.14, spin: e.fly && !e.still ? e.clock * 23 : 0.6, blink: !e.still && e.clock % 1.2 < 0.15 }); g.restore();
    k.front();
  }
  function terminal(g, W, H, k, A) {
    const y = H * 0.86, h = H * (0.1 + A.size * 0.011), glass = k.day < 0.5 ? '#ffdf93' : k.dim('#8fc3d4'), w = W * (0.35 + A.size * 0.045);
    g.fillStyle = k.dim('#8fa0a8'); g.fillRect(W * 0.9, y - H * 0.42, W * 0.018 + 4, H * 0.42); g.fillStyle = k.dim('#dfe6e8'); g.beginPath(); g.moveTo(W * 0.885, y - H * 0.42); g.lineTo(W * 0.935 + 4, y - H * 0.42); g.lineTo(W * 0.945 + 4, y - H * 0.48); g.lineTo(W * 0.875, y - H * 0.48); g.fill(); g.fillStyle = glass; g.fillRect(W * 0.885, y - H * 0.47, W * 0.05 + 4, H * 0.035);
    g.fillStyle = k.dim('#e8edee'); g.beginPath(); g.moveTo(0, y - h); g.quadraticCurveTo(w * 0.55, y - h * 1.6, w, y - h * 0.9); g.lineTo(w, y); g.lineTo(0, y); g.fill();
    g.fillStyle = glass; for (let x = 8; x < w - 16; x += 22) g.fillRect(x, y - h * 0.78, 17, h * 0.5);
    g.fillStyle = '#ffcb05'; g.beginPath(); g.roundRect(14, y - h * 1.12 - 22, 62, 26, 4); g.fill(); g.fillStyle = '#111'; g.font = '800 17px Overpass, "Segoe UI", sans-serif'; g.textBaseline = 'middle'; g.fillText(A.code, 25, y - h * 1.12 - 8);
  }
  function airport(c, S, code, clock, isLand, still) {
    const [g, W, H] = fit(c), A = Sim.ap(code), e = { alt: 0, lat: A.lat, lon: A.lon, t: S.t, sun: Sim.sunAlt(S.t, A.lat, A.lon), land: true, wx: Sim.weatherAt(S, A.lat, A.lon), city: A.size / 10, clock, scroll: 0, still }, k = backdrop(g, W, H, e);
    terminal(g, W, H, k, A); tarmac(g, W, H, k, 0, H * 0.86);
    let list = S.fleet.filter(p => p.at === code && p.phase !== 'fly' && p.phase !== 'order').map(p => [Sim.ty(p), S.color, S.name]);
    if (!list.length) list = S.rivals.filter(r => r.routes.some(q => q.includes(code))).map((r, i) => [DATA.types[(i * 3 + 5) % 11], r.color, r.name]);
    list = list.slice(0, W < 560 ? 2 : 3); const s = Math.min(W * 0.85 / Math.max(60, list.reduce((n, l) => n + l[0].len * 1.08, 0)), H * 0.05);
    let x = W * 0.5 - list.reduce((n, l) => n + l[0].len * 1.08, 0) * s / 2;
    for (const [T, col, name] of list) { x += T.len * 0.54 * s; g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(x, H * 0.93, T.len * s * 0.46, 4, 0, 0, 7); g.fill(); g.save(); g.translate(x, H * 0.93 - (T.dia / 2 + groundGap(T)) * s); g.scale(s, s); plane(g, T, col, { name, gear: true, dark: k.dark }); g.restore(); x += T.len * 0.54 * s; }
    k.front();
  }

  // ---------- Cockpit ----------
  function cockpit(c, S, p, env) {
    const [g, W, H] = fit(c), T = Sim.ty(p), e = env, vh = H * 0.56, pitch = pitchOf(e), roll = e.fly && !e.still ? Math.sin(e.clock * 0.35) * 0.02 + (e.wx ? Math.sin(e.clock * 4) * 0.012 : 0) : 0;
    g.save(); g.beginPath(); g.rect(0, 0, W, vh + 20); g.clip(); const k = sky(g, W, vh, { ...e, alt: 0.2 }), hor = vh * (0.66 + pitch * 0.022 + e.alt * 0.1);
    g.translate(W / 2, hor); g.rotate(roll); const dim = x => mix('#0a1626', x, 0.25 + 0.75 * k.day), pal = LAND[climate(e.lat, e.lon, e.t)];
    const q = g.createLinearGradient(0, 0, 0, vh * 0.5); q.addColorStop(0, mix(dim(e.land ? pal[1] : '#3b93a8'), k.bot, 0.5)); q.addColorStop(1, dim(e.land ? pal[2] : '#0f5f74')); g.fillStyle = q; g.fillRect(-W, 0, 2 * W, vh);
    if (e.city) { for (let i = 0; i < 30; i++) { g.fillStyle = mix(dim('#7f98a8'), k.bot, 0.3); const x = (noise(i) - 0.5) * W, h = vh * 0.13 * e.city * noise(i + 5); g.fillRect(x, -h, 9 + noise(i + 2) * 12, h + 1); if (k.day < 0.5) { g.fillStyle = 'rgba(255,220,130,.8)'; g.fillRect(x + 3, -h * 0.7, 2, 2); g.fillRect(x + 7, -h * 0.4, 2, 2); } } }
    if (e.alt < 0.13) { // Landebahn in Perspektive
      const far = e.alt * 6, w = W * 0.34 / (1 + far * 6), l = vh * 0.62 / (1 + far * 2.6), t0 = 3 + far * 2;
      g.fillStyle = dim('#525d64'); g.beginPath(); g.moveTo(-3, t0); g.lineTo(3, t0); g.lineTo(w, l + t0); g.lineTo(-w, l + t0); g.fill();
      g.fillStyle = dim('#f1f3f2'); for (let i = 0; i < 9; i++) { const u = ((i / 9 + e.scroll * 0.0006) % 1) ** 2.2, y = t0 + u * l; g.fillRect(-w * u * 0.035, y, Math.max(1, w * u * 0.07), l * 0.07 * u + 1); }
      for (let i = 0; i < 12; i++) { const u = ((i / 12 + e.scroll * 0.0006) % 1) ** 2.2, y = t0 + u * l; g.fillStyle = k.day < 0.6 ? '#ffe28a' : '#fff'; for (const m of [-1, 1]) g.fillRect(m * (3 + w * u) - 1.5, y, 1.5 + 3 * u, 1.5 + 3 * u); }
    }
    if (e.alt > 0.05) for (let i = 0; i < 12; i++) { const z = (noise(i) + e.scroll * 0.00025) % 1, u = z ** 3, a = (noise(i + 9) - 0.5) * 2; g.globalAlpha = Math.min(0.75, z * 1.4) * (z > 0.93 ? (1 - z) / 0.07 : 1); cloud(g, a * W * (0.15 + u * 1.4), vh * (noise(i + 33) - 0.62) * (0.12 + u * 1.7), 6 + u * 90, mix(mix('#33435c', '#ffffff', k.day), e.wx ? '#5d6a74' : '#ffffff', 0.5)); } g.globalAlpha = 1;
    g.restore(); if (e.wx) { g.strokeStyle = 'rgba(230,240,248,.45)'; g.beginPath(); for (let i = 0; i < 50; i++) { const x = noise(i) * W, y = (noise(i + 4) * vh + e.clock * 200) % vh; g.moveTo(x, y); g.lineTo(x + (x - W / 2) * 0.03, y + 9); } g.stroke(); }
    // Rahmen
    g.fillStyle = '#20282d'; g.beginPath(); g.rect(0, 0, W, H); g.moveTo(W * 0.485, vh * 0.07); g.lineTo(W * 0.1, vh * 0.12); g.lineTo(W * 0.03, vh * 0.94); g.lineTo(W * 0.475, vh * 0.94); g.closePath(); g.moveTo(W * 0.515, vh * 0.07); g.lineTo(W * 0.525, vh * 0.94); g.lineTo(W * 0.97, vh * 0.94); g.lineTo(W * 0.9, vh * 0.12); g.closePath(); g.fill('evenodd');
    g.fillStyle = '#2d383e'; g.fillRect(0, vh, W, H - vh); g.fillStyle = '#3c4950'; g.fillRect(0, vh, W, 5);
    const n = W < 560 ? 2 : 3, gap = 12, pw = Math.min((W - gap * (n + 1)) / n, 330), ph = H - vh - 30, ox = (W - n * pw - (n - 1) * gap) / 2, py = vh + 18;
    const kmh = e.fly ? Math.round(lerp(260, T.speed, Math.min(1, e.alt * 1.2))) : 0, ft = Math.round(e.alt * (T.eng === 'prop' ? 24000 : 37000) / 100) * 100;
    for (let i = 0; i < n; i++) { g.save(); g.translate(ox + i * (pw + gap), py); g.beginPath(); g.roundRect(0, 0, pw, ph, 8); g.fillStyle = '#05090b'; g.fill(); g.clip(); [pfd, nd, eicas][i](pw, ph); g.restore(); }
    function txt(s, x, y, col = '#fff', al = 'left', sz = 13) { g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.font = `700 ${sz}px Overpass, "Segoe UI", sans-serif`; g.fillText(s, x, y); g.textAlign = 'left'; }
    function pfd(w, h) {
      const cx = w / 2, cy = h / 2, a = w * 0.24; g.save(); g.beginPath(); g.roundRect(cx - a, h * 0.1, 2 * a, h * 0.8, 12); g.clip(); g.translate(cx, cy + pitch * 4); g.rotate(roll * 3); g.fillStyle = '#2f8fd8'; g.fillRect(-w, -h * 2, 2 * w, h * 2); g.fillStyle = '#8a5a2b'; g.fillRect(-w, 0, 2 * w, h * 2); g.fillStyle = '#fff'; g.fillRect(-w, -1, 2 * w, 2);
      for (const d of [-20, -10, 10, 20]) { g.fillRect(-18, -d * 4, 36, 1.5); } g.restore();
      g.fillStyle = '#ffcb05'; g.fillRect(cx - a * 0.75, cy - 2, a * 0.4, 4); g.fillRect(cx + a * 0.35, cy - 2, a * 0.4, 4); g.fillRect(cx - 3, cy - 3, 6, 6);
      const tape = (x, tw, v, st, per) => { g.save(); g.beginPath(); g.rect(x, h * 0.1, tw, h * 0.8); g.clip(); g.fillStyle = '#263238'; g.fillRect(x, 0, tw, h); for (let i = Math.floor(v / st) - 4; i < v / st + 5; i++) if (i >= 0) txt(i * st, x + tw / 2, cy - (i * st - v) * per, '#cfd8dc', 'center', 12); g.fillStyle = '#05090b'; g.fillRect(x, cy - 12, tw, 24); g.strokeStyle = '#fff'; g.lineWidth = 1; g.strokeRect(x + 0.5, cy - 12, tw - 1, 24); txt(v, x + tw / 2, cy + 1, '#5dfc8a', 'center', 14); g.restore(); };
      tape(4, w * 0.2, kmh, 50, 0.6); tape(w * 0.78, w * 0.21, ft, 1000, 0.028); txt('km/h', 8, h * 0.05 + 2, '#9fb0b8', 'left', 12); txt('Fuß', w - 8, h * 0.05 + 2, '#9fb0b8', 'right', 12);
    }
    function nd(w, h) {
      const cx = w / 2, cy = h * 0.86; g.strokeStyle = '#455a64'; g.lineWidth = 1; for (const r of [0.35, 0.7]) { g.beginPath(); g.arc(cx, cy, h * r, Math.PI, 0); g.stroke(); }
      g.strokeStyle = '#ff5cf4'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(cx, cy); const rest = e.fly ? (1 - e.f) : 1, y1 = cy - h * 0.7 * Math.min(1, rest + 0.08); g.lineTo(cx + Math.sin(e.f * 9) * 5, y1); g.stroke();
      g.fillStyle = '#5dfc8a'; g.fillRect(cx - 4 + Math.sin(e.f * 9) * 5, y1 - 4, 8, 8); txt(e.fly ? p.to : p.at, cx + 14, y1, '#5dfc8a');
      if (e.wx) { g.fillStyle = 'rgba(255,190,0,.5)'; g.beginPath(); g.ellipse(cx + 20, cy - h * 0.3, w * 0.2, h * 0.12, 0.4, 0, 7); g.fill(); g.fillStyle = 'rgba(255,50,30,.6)'; g.beginPath(); g.ellipse(cx + 24, cy - h * 0.3, w * 0.09, h * 0.06, 0.4, 0, 7); g.fill(); }
      g.fillStyle = '#ffcb05'; g.save(); g.translate(cx, cy); g.beginPath(); g.moveTo(0, -9); g.lineTo(7, 7); g.lineTo(-7, 7); g.fill(); g.restore();
      txt(e.fly ? `${p.from} → ${p.to}` : `Am Boden ${p.at}`, 8, 13, '#fff', 'left', 13); if (e.fly) txt(`${Math.round(e.km * (1 - e.f)).toLocaleString('de-DE')} km`, w - 8, 13, '#ff9df8', 'right', 13);
    }
    function eicas(w, h) {
      const cnt = T.eng === 'quad' ? 4 : 2, th = !e.fly ? 0.2 : e.f < 0.5 && e.alt < 1 ? 0.95 : e.f > 0.5 && e.alt < 1 ? 0.42 : 0.82, r = Math.min(w / cnt * 0.36, h * 0.24);
      for (let i = 0; i < cnt; i++) { const x = w * (i + 0.5) / cnt, y = h * 0.36; g.lineWidth = 5; g.strokeStyle = '#37474f'; g.beginPath(); g.arc(x, y, r, 2.4, 7); g.stroke(); g.strokeStyle = '#5dfc8a'; g.beginPath(); g.arc(x, y, r, 2.4, 2.4 + 4.6 * th); g.stroke(); txt(Math.round(th * 100) + '%', x, y, '#fff', 'center', 13); }
      txt('Schub', 8, 12, '#9fb0b8', 'left', 12); txt(`Zustand ${Math.round(p.cond)} %`, 8, h * 0.76, p.cond < 60 ? '#ffb300' : '#5dfc8a'); txt(e.wx ? 'Turbulenz' : 'Ruhiger Flug', 8, h * 0.9, e.wx ? '#ffb300' : '#cfd8dc');
    }
  }

  // ---------- Kabine ----------
  function cabin(c, S, p, env, seats = p.seats) {
    const [g, W, H] = fit(c), T = Sim.ty(p), k = sky(g, W, H, { ...env, alt: 1, wx: null });
    if (T.load) return hold(g, W, H, T, p);
    const abreast = [T.ab, T.ab > 6 ? 4 : T.ab > 4 ? 4 : 2, T.ab > 6 ? 4 : 2], pitch = [1, 1.75, 2.4], decks = T.deck ? 2 : 1;
    const rows = seats.map((n, i) => Math.ceil(n / abreast[i] / decks)), units = rows.reduce((s, n, i) => s + n * pitch[i], 0) + 5;
    const bh = H * (decks > 1 ? 0.43 : 0.62), u = W * 0.84 / units, onb = p.phase === 'fly' ? p.pax : [0, 0, 0], col = ['#2f7f92', '#7a4fa3', '#c79a1b'];
    for (let d = 0; d < decks; d++) {
      const y0 = decks > 1 ? H * (0.045 + d * 0.48) : H * 0.19;
      g.beginPath(); g.moveTo(W * 0.985, y0); g.lineTo(W * 0.13, y0); g.bezierCurveTo(W * 0.05, y0, W * 0.012, y0 + bh * 0.28, W * 0.012, y0 + bh / 2); g.bezierCurveTo(W * 0.012, y0 + bh * 0.72, W * 0.05, y0 + bh, W * 0.13, y0 + bh); g.lineTo(W * 0.985, y0 + bh); g.closePath();
      g.fillStyle = '#f7f8f6'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#b9c6cb'; g.stroke(); g.fillStyle = '#d9e0e2'; g.fillRect(W * 0.115, y0 + 3, 3, bh - 6);
      let x = W * 0.13, id = d * 1000;
      for (const cl of [2, 1, 0]) {
        if (!seats[cl]) continue; const nA = abreast[cl], gaps = nA > 6 ? (nA === 8 ? [2, 6] : nA === 9 ? [3, 6] : [3, 7]) : cl && T.ab > 6 ? [1, 3] : [Math.floor(nA / 2)], cell = (bh - 18) / (nA + gaps.length * 0.7), sw = Math.min(u * pitch[cl] * 0.78, cell * (cl ? 1.7 : 1)), occ = onb[cl] / seats[cl];
        g.fillStyle = cl ? '#ece4f3' : '#e4eff1'; if (cl === 2) g.fillStyle = '#f6edcf'; g.fillRect(x, y0 + 3, rows[cl] * u * pitch[cl] + u * 0.6, bh - 6);
        for (let r = 0; r < rows[cl]; r++) for (let s = 0; s < nA; s++) {
          if (d * rows[cl] * nA + r * nA + s >= seats[cl]) break;
          const y = y0 + 9 + (s + gaps.filter(q => q <= s).length * 0.7) * cell, X = x + u * 0.3 + r * u * pitch[cl], full = noise(id++ * 1.7 + p.id + p.flights) < occ;
          g.fillStyle = full ? col[cl] : '#c3cdd1'; g.beginPath(); g.roundRect(X, y + cell * 0.1, sw, cell * 0.8, Math.min(3, cell * 0.25)); g.fill();
          if (full && cell > 6) { g.fillStyle = ['#f1c9a5', '#8d5a3b', '#d9a077', '#5a3a28'][Math.floor(noise(id) * 4)]; g.beginPath(); g.arc(X + sw * 0.55, y + cell / 2, Math.min(cell, sw) * 0.27, 0, 7); g.fill(); }
        }
        x += rows[cl] * u * pitch[cl] + u * 0.9;
      }
    }
  }
  function hold(g, W, H, T, p) { // Frachtraum mit Paletten
    const y0 = H * 0.19, bh = H * 0.62, n = Math.max(6, Math.round(T.load / 4.2)), rows = T.load > 40 ? 2 : 1, cols = Math.ceil(n / rows), cw = W * 0.82 / cols, fill = p.phase === 'fly' ? (p.tons || 0) / T.load : 0;
    g.beginPath(); g.moveTo(W * 0.985, y0); g.lineTo(W * 0.13, y0); g.bezierCurveTo(W * 0.05, y0, W * 0.012, y0 + bh * 0.28, W * 0.012, y0 + bh / 2); g.bezierCurveTo(W * 0.012, y0 + bh * 0.72, W * 0.05, y0 + bh, W * 0.13, y0 + bh); g.lineTo(W * 0.985, y0 + bh); g.closePath();
    g.fillStyle = '#dfe4e4'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#b9c6cb'; g.stroke();
    for (let i = 0; i < rows * cols; i++) {
      const x = W * 0.145 + Math.floor(i / rows) * cw, h = (bh - 24) / rows, y = y0 + 12 + (i % rows) * h; g.strokeStyle = '#9fb0b5'; g.lineWidth = 1.5; g.strokeRect(x + 2, y + 3, cw - 5, h - 6);
      if (i / (rows * cols) >= fill) continue; const c = ['#b9814a', '#c79a5e', '#5f8c98', '#a86d3a'][Math.floor(noise(i + p.id + p.flights) * 4)];
      g.fillStyle = c; g.beginPath(); g.roundRect(x + 5, y + 7, cw - 11, h - 14, 3); g.fill(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.beginPath(); for (let q = 1; q < 3; q++) { g.moveTo(x + 5 + (cw - 11) * q / 3, y + 7); g.lineTo(x + 5 + (cw - 11) * q / 3, y + h - 7); } g.moveTo(x + 5, y + h / 2); g.lineTo(x + cw - 6, y + h / 2); g.stroke();
    }
  }
  return { fit, backdrop, tarmac, terminal, groundGap, plane, portrait, flightEnv, exterior, cockpit, cabin, airport };
})();
