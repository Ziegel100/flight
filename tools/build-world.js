// Erzeugt js/world.js aus world-atlas (Natural Earth, public domain).
// Aufruf: node tools/build-world.js <pfad/countries-50m.json> <pfad/topojson-client.js>
const fs = require('fs'), path = require('path');
const topo = JSON.parse(fs.readFileSync(process.argv[2]));
const tj = require(path.resolve(process.argv[3]));
const TOL = 0.045;
function simplify(p) { // Douglas-Peucker, iterativ
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
  const st = [[0, p.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let m = 0, mi = -1;
    const [x1, y1] = p[a], [x2, y2] = p[b], dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const t = L ? Math.max(0, Math.min(1, ((p[i][0] - x1) * dx + (p[i][1] - y1) * dy) / L)) : 0;
      const d = Math.hypot(p[i][0] - x1 - t * dx, p[i][1] - y1 - t * dy);
      if (d > m) { m = d; mi = i; }
    }
    if (m > TOL) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return p.filter((_, i) => keep[i]);
}
const enc = pts => { // Delta-Kodierung in 1/100 Grad
  let px = 0, py = 0; const out = [];
  for (const [x, y] of pts) { const X = Math.round(x * 100), Y = Math.round(y * 100); out.push(X - px, Y - py); px = X; py = Y; }
  return out;
};
// Ringe über die Datumsgrenze hinweg fortlaufend machen (Längen dürfen 180° überschreiten)
const unwrap = r => { const o = [[...r[0]]]; for (let i = 1; i < r.length; i++) { let x = r[i][0]; const p = o[i - 1][0]; while (x - p > 180) x -= 360; while (x - p < -180) x += 360; o.push([x, r[i][1]]); } return o; };
const land = [];
for (const poly of tj.feature(topo, topo.objects.land).features?.flatMap(f => f.geometry.coordinates) ?? tj.feature(topo, topo.objects.land).geometry.coordinates)
  for (const raw of poly) {
    const ring = unwrap(raw);
    const ys = ring.map(p => p[1]), xs = ring.map(p => p[0]);
    if (Math.max(...ys) < -60) continue;
    if (Math.max(...ys) - Math.min(...ys) < 0.12 && Math.max(...xs) - Math.min(...xs) < 0.12) continue;
    const s = simplify(ring); if (s.length > 3) land.push(enc(s));
  }
const borders = tj.mesh(topo, topo.objects.countries, (a, b) => a !== b).coordinates.map(l => enc(simplify(unwrap(l))));
fs.writeFileSync(path.join(__dirname, '../js/world.js'),
  '// Generiert von tools/build-world.js – Natural Earth 1:50m (public domain), delta-kodiert in 1/100 Grad.\n' +
  `const WORLD = {\nland: ${JSON.stringify(land)},\nborders: ${JSON.stringify(borders)}\n};\nif (typeof module !== 'undefined') module.exports = WORLD;\n`);
console.log(land.length, 'Ringe', borders.length, 'Grenzen');
