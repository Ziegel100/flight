"""Erzeugt assets/land.jpg, assets/sea.jpg und assets/lights.jpg (Mercator, 83.5°N bis 58°S).

Quellen: NASA Blue Marble, NASA Black Marble und Topografie (aus dem npm-Paket three-globe,
example/img) sowie Natural-Earth-Tiefenpolygone (ne_10m_bathymetry_*.geojson).
Aufruf: python3 tools/build-terrain.py <ordner-mit-earth-bildern> <ordner-mit-ne-dateien>
"""
import json, math, sys, pathlib
import numpy as np
from PIL import Image, ImageDraw
img, ne = map(pathlib.Path, sys.argv[1:3])
out = pathlib.Path(__file__).parent.parent / 'assets'
W = 4096
wy = lambda lat: .5 - math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) / (2 * math.pi)
Y0, Y1 = wy(83.5), wy(-58)

def mercator(a, w):  # Zeilen von Plattkarte auf Mercator umrechnen
    h = round((Y1 - Y0) * w); y = Y0 + (Y1 - Y0) * (np.arange(h) + .5) / h
    lat = np.degrees(2 * np.arctan(np.exp((.5 - y) * 2 * np.pi)) - np.pi / 2)
    r = np.clip((90 - lat) / 180 * a.shape[0] - .5, 0, a.shape[0] - 1.001); i = r.astype(int); f = (r - i).reshape(-1, *[1] * (a.ndim - 1))
    return a[i] * (1 - f) + a[i + 1] * f
load = lambda n, mode, w: np.asarray(Image.open(img / n).convert(mode).resize((w, w // 2), Image.LANCZOS), dtype=np.float32) / 255
def blur(a, r):  # zweifacher Boxfilter, waagerecht umlaufend
    a = np.atleast_3d(a).astype(np.float32)
    for _ in range(2):
        for ax in (0, 1):
            pad = [(0, 0)] * 3; pad[ax] = (r + 1, r)
            c = np.cumsum(np.pad(a, pad, mode='wrap' if ax else 'edge'), axis=ax, dtype=np.float64); n = a.shape[ax]
            a = ((np.take(c, range(2 * r + 1, 2 * r + 1 + n), ax) - np.take(c, range(n), ax)) / (2 * r + 1)).astype(np.float32)
    return a

# Land: Satellitenfarbe aufgehellt, Relief als Schattierung (Licht von Nordwest)
rgb, topo = load('earth-blue-marble.jpg', 'RGB', W), load('earth-topology.png', 'L', W)
topo = blur(topo, 1)[..., 0]
water = np.asarray(Image.open(img / 'earth-water.png').convert('L').resize((W, W // 2), Image.LANCZOS), dtype=np.float32) / 255
if water[W // 4, 60] < .5: water = 1 - water            # Pazifik muss 1 sein
land = (blur(water, 1) < .06).astype(np.float32)          # ohne Mischpixel an der Küste
col = rgb ** .78
grey = col.mean(2, keepdims=True); col = np.clip(grey + (col - grey) * 1.35, 0, 1)
col = np.clip(col * 1.12 - .02, 0, 1) * .93 + np.array([.96, .93, .80]) * .07
for r in (2, 6, 20):                                     # Landfarbe über die Küste hinaus fortsetzen
    m = blur(land, r); fill = blur(col * land, r) / np.maximum(m, 1e-3); ok = (m > .02).astype(np.float32)
    col = col * land + (1 - land) * (fill * ok + col * (1 - ok)); land = np.maximum(land, ok)
col = col * land + (1 - land) * np.array([.75, .72, .6])       # restlicher Ozean wird nie gezeigt
gy, gx = np.gradient(topo); shade = np.clip(1 + (gx + gy) * 16, .45, 1.5)[..., None]
out.mkdir(exist_ok=True)
save = lambda a, n, q: Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(out / n, quality=q, optimize=True, progressive=True)
save(mercator(col * shade, W), 'land.jpg', 80)

# Meer: Tiefenstufen als weiche Farbtreppe
S = 2048; H = round((Y1 - Y0) * S)
sea = np.ones((H, S, 3), np.float32) * np.array([0x4d, 0x9d, 0xcf]) / 255   # Schelf
steps = [('K_200', '3886bc'), ('J_1000', '2d76ab'), ('I_2000', '26699b'), ('H_3000', '215e8d'), ('G_4000', '1c5480'), ('F_5000', '184a72'), ('E_6000', '144064')]
for name, hexc in steps:
    m = Image.new('L', (S, H), 0); d = ImageDraw.Draw(m)
    for f in json.load(open(ne / f'ne_10m_bathymetry_{name}.json'))['features']:
        g = f['geometry']
        for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
            for i, ring in enumerate(poly):
                p = [((x + 180) / 360 * S, (wy(max(-84, min(84, y))) - Y0) * S) for x, y, *_ in ring]
                if len(p) > 2: d.polygon(p, fill=0 if i else 255)
    a = blur(np.asarray(m, dtype=np.float32) / 255, 1 if name == 'K_200' else 3); c = np.array([int(hexc[i:i + 2], 16) for i in (0, 2, 4)]) / 255
    sea = sea * (1 - a) + c * a
save(sea, 'sea.jpg', 84)

# Stadtlichter: nur helle Pixel, warm getönt
n = load('earth-night.jpg', 'RGB', S)[..., 0]
l = np.clip((n - .085) / .2, 0, 1)[..., None] ** .8
save(mercator(l * np.array([1, .80, .46]), S), 'lights.jpg', 78)
