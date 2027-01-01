"""Paints what a satellite cannot see: streets, yards, roofs and crop rows, for flying low.

Usage: python build_ground.py <cache dir of build_terrain.py> <output dir>
Writes land.webp (where the towns are; run find_villages.py on it after this, which widens it), town.webp (256 m of a town, tiling),
field.webp (128 m of farmland, tiling: rows, clumps, soil) and town.json (the houses, yards and trees painted in town.webp).
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, zoom

CACHE, OUT = sys.argv[1], sys.argv[2]
rnd = np.random.default_rng(12)

# ---------------------------------------------------------------- where is what, from the 24 m picture and the 10 m one
def towns(im, soft):
    lum = im.mean(-1); sat = (im.max(-1) - im.min(-1)) / (im.max(-1) + 1)
    rough = np.sqrt(np.maximum(gaussian_filter(lum ** 2, 2.2) - gaussian_filter(lum, 2.2) ** 2, 0))
    built = gaussian_filter(((sat < .24) & (lum > 80) & (rough > 8) & (gaussian_filter(lum, 9) < 165)).astype(np.float32), soft)
    return np.clip((built - .17) / .16, 0, 1)


t = towns(np.load(f'{CACHE}/tci_mid.npy').astype(np.float32), 3)
tn = towns(np.load(f'{CACHE}/tci_near.npy').astype(np.float32), 6)
half = lambda a: a.reshape(1024, 2, 1024, 2).mean((1, 3))
T = half(t)
n = round(1024 * 20480 / 49152); o = (1024 - n) // 2
T[o:o + n, o:o + n] = np.asarray(Image.fromarray(tn.astype(np.float32)).resize((n, n), Image.BOX))
Image.fromarray((T * 255).round().astype(np.uint8)).convert('RGB').save(f'{OUT}/land.webp', quality=82, method=6)
print('town share', T.mean(), T[o:o + n, o:o + n].mean())

# ---------------------------------------------------------------- town
M, N = 256, 2048; K = N / M
im = Image.new('RGB', (N, N), (158, 146, 122)); d = ImageDraw.Draw(im)
A = .42; sx, sz = -.44, .90     # shadows fall this way in the world; the tile is turned by A
sh = np.array([np.cos(A) * sx - np.sin(A) * sz, np.sin(A) * sx + np.cos(A) * sz]) / np.hypot(sx, sz) * 1.15
box = lambda x, y, w, h, c: d.rectangle([x * K, y * K, (x + w) * K, (y + h) * K], fill=tuple(int(v) for v in c))
houses, trees, yards = [], [], []
ROOF = [((150, 150, 147), .42), ((128, 124, 118), .2), ((139, 84, 66), .16), ((186, 190, 193), .14), ((92, 116, 142), .08)]


def yard(x, y, w, h, face):
    yards.append((x, y, w, h, face))
    green = rnd.random() < .55
    box(x, y, w, h, np.array((86, 99, 58) if green else (168, 154, 128)) * rnd.uniform(.85, 1.12))
    if green:
        for r in np.arange(1, h - 1, 1.6): box(x + 1, y + r, w - 2, .6, (72, 86, 46))
    # The yard proper, swept earth or concrete beside the house
    hw, hd = min(w - 3, rnd.uniform(9, 14)), rnd.uniform(6.5, 9)
    hx = x + (1.2 if rnd.random() < .5 else w - hw - 1.2); hy = y + 1.2 if face < 0 else y + h - hd - 1.2
    box(x + .5, hy - (0 if face < 0 else 5), w - 1, hd + 5, np.array((176, 166, 146)) * rnd.uniform(.88, 1.08))
    for _ in range(rnd.integers(1, 5)): trees.append((x + rnd.uniform(2, w - 2), y + rnd.uniform(2, h - 2), rnd.uniform(1.3, 2.8)))
    c = np.array(ROOF[rnd.choice(5, p=[p for _, p in ROOF])][0]) * rnd.uniform(.88, 1.1)
    tall = rnd.uniform(4.2, 6)
    houses.append((hx + hw / 2, hy + hd / 2, hw, hd, tall, c))
    if rnd.random() < .6: houses.append((x + w / 2 + rnd.uniform(-2, 2), (y + h - 4 if face < 0 else y + 4), rnd.uniform(4, 8), 3.6, 2.8, np.array((148, 140, 128)) * rnd.uniform(.8, 1.1)))
    d.rectangle([x * K, y * K, (x + w) * K, (y + h) * K], outline=(196, 186, 164), width=3)


lanes = [0, 66, 130, 194, 256]
for a, b in zip(lanes, lanes[1:]):
    y0, y1 = a + 4, b - 4; mid = (y0 + y1) / 2 + rnd.uniform(-2, 2)
    for ya, yb, face in ((y0, mid, -1), (mid, y1, 1)):
        x = 6.
        while x < 250:
            w = min(rnd.uniform(14, 25), 250 - x)
            if w > 9: yard(x, ya, w, yb - ya, face)
            x += w
for y in lanes: box(0, y - 3, 256, 6, (128, 124, 117)); box(0, y - 1.9, 256, 3.8, (104, 103, 101))
for x in (0, 256): box(x - 6, 0, 12, 256, (140, 132, 118)); box(x - 4, 0, 8, 256, (88, 88, 89))
for k in np.arange(4, 256, 12): box(-.15, k, .3, 4, (215, 212, 200)); box(255.85, k, .15, 4, (215, 212, 200))
for k in np.arange(6, 252, 8): trees += [(6.8, k + rnd.uniform(-1, 1), rnd.uniform(1.4, 2.4)), (249.2, k + rnd.uniform(-1, 1), rnd.uniform(1.4, 2.4))]
dark = Image.new('L', (N, N), 0); D = ImageDraw.Draw(dark)
for hx, hy, w, l, tall, c in houses:
    for s in np.linspace(0, 1, 12):
        ox, oy = sh * tall * .75 * s; D.rectangle([(hx - w / 2 + ox) * K, (hy - l / 2 + oy) * K, (hx + w / 2 + ox) * K, (hy + l / 2 + oy) * K], fill=150)
for tx, ty, r in trees:
    ox, oy = sh * r * 1.1; D.ellipse([(tx - r + ox) * K, (ty - r + oy) * K, (tx + r + ox) * K, (ty + r + oy) * K], fill=130)
a = np.asarray(im, float) * (1 - np.asarray(dark, float) / 255)[..., None]
im = Image.fromarray(a.clip(0, 255).astype(np.uint8)); d = ImageDraw.Draw(im)
for hx, hy, w, l, tall, c in houses:
    lit = sh[1] > 0          # the slope that faces the sun is brighter
    box(hx - w / 2, hy - l / 2, w, l / 2, c * (1.12 if lit else .74)); box(hx - w / 2, hy, w, l / 2, c * (.74 if lit else 1.12))
for tx, ty, r in trees:
    for q in range(14):
        ex, ey = rnd.normal(0, r * .42, 2); s = r * rnd.uniform(.3, .55); v = rnd.uniform(.7, 1.25) - (ex * sh[0] + ey * sh[1]) / r * .3
        d.ellipse([(tx + ex - s) * K, (ty + ey - s) * K, (tx + ex + s) * K, (ty + ey + s) * K], fill=tuple(int(c * v) for c in (66, 84, 42)))
a = np.asarray(im, float) * (1 + gaussian_filter(rnd.standard_normal((N, N)), 1.2, mode='wrap') * .16)[..., None]
Image.fromarray(a.clip(0, 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS).save(f'{OUT}/town.webp', quality=74, method=6)
small = np.asarray(Image.open(f'{OUT}/town.webp'), float) / 255
print('mean light', (small ** 2.2).mean((0, 1)), len(houses), 'houses')
r1 = lambda *q: [round(float(v), 1) for v in q]
json.dump(dict(
    # middle, size, height to the ridge, colour of the roof
    houses=[v for h in houses for v in (*r1(*h[:5]), int(h[5].clip(0, 255)[0]) << 16 | int(h[5].clip(0, 255)[1]) << 8 | int(h[5].clip(0, 255)[2]))],
    # corner, size, and on which side the street is (-1: at the low edge)
    yards=[v for q in yards for v in (*r1(*q[:4]), q[4])],
    # middle and radius of every crown; the last ones of the list stand along the main street
    crowns=[v for q in trees for v in r1(*q)]),
    open('src/world/town.json', 'w'), separators=(',', ':'))

# ---------------------------------------------------------------- farmland, 128 m
N = 1024; x = np.arange(N) / N * 128
wob = lambda sy, sx: (lambda q: q / q.std())(gaussian_filter(rnd.standard_normal((N, N)), (sy, sx), mode='wrap'))
rows = .5 + .5 * np.sin(2 * np.pi * (x[None] + wob(60, 20) * .10) / 1.6)          # crop rows
rows = rows * (.75 + .25 * np.clip(wob(3, 1) + .5, -1, 1))
tram = np.minimum(np.abs(x % 16 - 7.2), np.abs(x % 16 - 8.8))                      # the tractor's wheel tracks
rows = np.clip(rows, 0, 1) * np.clip(tram[None] / .45, 0, 1)
clump = .5 + (wob(2.2, 2.2) * .5 + wob(6, 6) * .35 + wob(.8, .8) * .4) * .19
soil = .5 + (wob(1.0, 14) * .5 + wob(20, 20) * .3 + wob(.7, .7) * .5) * .17
Image.fromarray((np.stack([rows, clump, soil], -1).clip(0, 1) * 255).astype(np.uint8)).save(f'{OUT}/field.webp', quality=72, method=6)
