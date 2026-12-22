// Erzeugt js/world.js aus world-atlas (Natural Earth, public domain).
// Aufruf: node tools/build-world.js <countries-50m.json> <topojson-client.js> <ordner mit ne_*.json>
// Der Ordner enthält die Natural-Earth-Dateien Seen, Flüsse, Länder (110m) und Meere als GeoJSON.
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
const ne = n => JSON.parse(fs.readFileSync(path.join(process.argv[4], n + '.json'))).features;
const parts = g => g.type.startsWith('Multi') ? g.coordinates : [g.coordinates];
const lakes = ne('ne_50m_lakes').filter(f => f.properties.scalerank <= 3).flatMap(f => parts(f.geometry).flat()).map(r => simplify(unwrap(r))).filter(r => r.length > 4).map(enc);
const rivers = ne('ne_50m_rivers_lake_centerlines').filter(f => f.geometry && f.properties.scalerank <= 5).flatMap(f => parts(f.geometry)).map(r => simplify(unwrap(r))).filter(r => r.length > 2).map(enc);
// Beschriftung: [Name, Länge, Breite, Rang]; kleiner Rang = wichtiger
const r1 = v => Math.round(v * 10) / 10;
const countries = ne('ne_110m_admin_0_countries').filter(f => f.properties.NAME_DE && f.properties.LABEL_Y > -56).map(({ properties: p }) => [p.NAME_DE, r1(p.LABEL_X), r1(p.LABEL_Y), p.LABELRANK]);
const seas = ne('ne_50m_geography_marine_polys').filter(f => f.properties.name_de && f.properties.scalerank <= 3).map(f => {
  const big = parts(f.geometry).map(q => q[0]).sort((a, b) => b.length - a.length)[0], x = big.map(q => q[0]), y = big.map(q => q[1]);
  return [f.properties.name_de, r1((Math.min(...x) + Math.max(...x)) / 2), r1((Math.min(...y) + Math.max(...y)) / 2), f.properties.scalerank];
}).filter(l => l[2] > -52 && l[2] < 80);
const SHORT = { 'Volksrepublik China': 'China', 'Republik China': 'Taiwan', 'Vereinigtes Königreich': 'Großbritannien', 'Vereinigte Staaten': 'USA', 'Vereinigte Arabische Emirate': 'VAE' };
for (const c of countries) c[0] = SHORT[c[0]] || c[0];
fs.writeFileSync(path.join(__dirname, '../js/world.js'),
  '// Generiert von tools/build-world.js – Natural Earth 1:50m (public domain), delta-kodiert in 1/100 Grad.\n' +
  `const WORLD = {\nland: ${JSON.stringify(land)},\nborders: ${JSON.stringify(borders)},\nlakes: ${JSON.stringify(lakes)},\nrivers: ${JSON.stringify(rivers)},\ncountries: ${JSON.stringify(countries)},\nseas: ${JSON.stringify(seas)}\n};\nif (typeof module !== 'undefined') module.exports = WORLD;\n`);
console.log(land.length, 'Ringe', borders.length, 'Grenzen', lakes.length, 'Seen', rivers.length, 'Flüsse'); console.log(seas.map(x => x.join(' ')).join('; '));
