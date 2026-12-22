// Selbst geflogene Landung: Halten zieht die Nase hoch, Loslassen lässt das Flugzeug sinken.
const Landing = (() => {
  const RUN = 2600, AIM = 300, SLOPE = Math.tan(3 * Math.PI / 180);
  const create = (wx, seed = Math.random() * 100) => ({ x: 2300, h: (2300 + AIM) * SLOPE, vs: -3.6, v: 70, pitch: 2, t: 0, wx: wx ? 1 : 0, seed, state: 'fly', score: 0, roll: 0 });
  function step(g, up, dt) {
    g.t += dt;
    if (g.state === 'fly') {
      const gust = (Math.sin(g.t * 1.3 + g.seed) + Math.sin(g.t * 2.9 + g.seed * 2) * 0.6) * (0.25 + g.wx * 0.8);
      g.v = Sim.clamp(g.v + (up ? -1.7 : 1.1) * dt, 52, 80);
      g.vs = Sim.clamp(g.vs + ((up ? 3 : -1.5) + gust - (g.v < 58 ? 5 : 0) + (g.h < 14 ? 0.5 : 0)) * dt, -8.5, 3);
      g.pitch += ((up ? 8 : 0) - g.pitch) * dt * 2.2; g.x -= g.v * dt; g.h += g.vs * dt;
      if (g.h <= 0) { g.h = 0; g.touch = { vs: g.vs, x: -g.x }; const r = rate(g.touch); g.score = r.score; g.text = r.text; g.state = r.score ? 'roll' : 'done'; }
      else if (-g.x > RUN) { g.state = 'done'; g.text = 'Durchgestartet: Du warst zu lange in der Luft.'; }
    } else if (g.state === 'roll') { g.v = Math.max(0, g.v - 17 * dt); g.pitch += (0 - g.pitch) * dt * 2; g.x -= g.v * dt; if (g.v <= 0.5) g.state = 'done'; }
  }
  function rate({ vs, x }) { // 60 Punkte für sanftes Aufsetzen, 40 für die Aufsetzzone
    if (x < 0) return { score: 0, text: 'Vor der Landebahn aufgesetzt.' };
    if (vs < -6) return { score: 0, text: 'Viel zu hart aufgesetzt.' };
    const soft = Sim.clamp((vs + 6) / 4.6, 0, 1), zone = Sim.clamp(1 - Math.max(0, Math.abs(x - AIM) - 120) / 1100, 0, 1), score = Math.max(1, Math.round(soft * 60 + zone * 40));
    return { score, text: score >= 90 ? 'Butterweich, genau im Ziel.' : score >= 70 ? 'Saubere Landung.' : soft < 0.5 ? 'Etwas hart, aber sicher.' : 'Sanft, aber nicht in der Aufsetzzone.' };
  }
  const glide = g => (g.h - (g.x + AIM) * SLOPE) / Math.max(60, g.x + AIM) * 57.3; // Abweichung vom Gleitweg in Grad
  function draw(c, S, T, g, code) {
    const [k, W, H] = Scene.fit(c), A = Sim.ap(code), e = { alt: Math.min(0.13, g.h / 1200), lat: A.lat, lon: A.lon, t: S.t, sun: Sim.sunAlt(S.t, A.lat, A.lon), land: true, wx: g.wx ? Sim.weatherAt(S, A.lat, A.lon) || { kind: 'storm' } : null, city: A.size / 12, clock: g.t, scroll: (2300 - g.x) * 0.7, still: false };
    const b = Scene.backdrop(k, W, H, e), gy = H * 0.88, mx = W / 1000, px = W * 0.27, X = d => px + (g.x + d) * mx, ky = H * 0.6 / 140; // d: Meter hinter der Schwelle
    k.fillStyle = b.dim('#6f9a55'); k.fillRect(0, gy, W, H - gy);
    k.fillStyle = b.dim('#525d64'); k.fillRect(X(0), gy - 1, RUN * mx, H * 0.06);
    k.fillStyle = b.dim('#f4f5f3'); for (let i = 0; i < 6; i++) k.fillRect(X(12) + i * 0, gy + 3 + i * H * 0.0085, 30 * mx, H * 0.004); for (let d = 90; d < RUN; d += 60) k.fillRect(X(d), gy + H * 0.026, 30 * mx, 2.5);
    k.fillStyle = '#ffcb05'; k.fillRect(X(AIM - 120), gy + H * 0.012, 240 * mx, H * 0.012);
    for (let d = -900; d < 0; d += 60) { k.fillStyle = 'rgba(255,240,190,.95)'; k.beginPath(); k.arc(X(d), gy + 1, 2.6, 0, 7); k.fill(); }
    if (g.state === 'fly') { k.setLineDash([7, 9]); k.strokeStyle = 'rgba(255,203,5,.75)'; k.lineWidth = 2; k.beginPath(); k.moveTo(X(-2500), gy - (2500 + AIM) * SLOPE * ky); k.lineTo(X(AIM), gy); k.stroke(); k.setLineDash([]); }
    const s = Math.min(W * 0.3 / T.len, H * 0.3 / (T.dia * 2.9)), gap = (T.dia / 2 + Scene.groundGap(T)) * s, y = gy + H * 0.02 - gap - g.h * ky;
    k.fillStyle = `rgba(0,0,0,${0.32 - Math.min(0.24, g.h / 400)})`; k.beginPath(); k.ellipse(px, gy + H * 0.02, T.len * s * 0.45, 4, 0, 0, 7); k.fill();
    if (g.state !== 'fly' && g.touch && g.t - (g.tt ??= g.t) < 0.9 && g.touch.x > 0) { k.fillStyle = `rgba(235,235,235,${0.7 - (g.t - g.tt) * 0.75})`; for (let i = 0; i < 4; i++) { k.beginPath(); k.arc(px - 14 - i * 13 - (g.t - g.tt) * 60, gy + H * 0.012 - i * 2, 6 + (g.t - g.tt) * 13, 0, 7); k.fill(); } }
    k.save(); k.translate(px, y); k.rotate(-g.pitch * Math.PI / 180); k.scale(s, s); Scene.plane(k, T, S.color, { name: S.name, dark: b.dark, gear: true, spin: g.t * 23, blink: g.t % 1.2 < 0.15 }); k.restore(); b.front();
    // PAPI: zwei weiß, zwei rot heißt genau auf dem Gleitweg
    const a = glide(g), white = a > 0.9 ? 4 : a > 0.3 ? 3 : a > -0.3 ? 2 : a > -0.9 ? 1 : 0;
    k.fillStyle = 'rgba(11,15,16,.8)'; k.beginPath(); k.roundRect(12, 12, 118, 34, 8); k.fill(); for (let i = 0; i < 4; i++) { k.fillStyle = i < white ? '#fff' : '#ff3b30'; k.beginPath(); k.arc(31 + i * 27, 29, 9, 0, 7); k.fill(); }
  }
  return { create, step, rate, draw, glide };
})();
if (typeof module !== 'undefined') module.exports = Landing;
