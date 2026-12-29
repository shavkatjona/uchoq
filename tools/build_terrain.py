"""Builds the flying area from open data: the Shahrisabz valley, Uzbekistan.

Imagery: Copernicus Sentinel-2 L2A true colour, 3 May 2025 (sentinel-cogs on AWS Open Data).
Relief:  Terrain Tiles on AWS Open Data.
Usage:   python build_terrain.py <cache dir> <output dir>
         pip install rasterio numpy scipy pillow pyproj opencv-python-headless
"""
import base64, io, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import cv2, numpy as np, rasterio
from affine import Affine
from PIL import Image
from pyproj import Transformer
from rasterio.warp import Resampling, reproject
from scipy.ndimage import gaussian_filter, map_coordinates

CACHE, OUT = sys.argv[1], sys.argv[2]
os.environ['GDAL_DISABLE_READDIR_ON_OPEN'] = 'EMPTY_DIR'

# Runway centre in UTM 42N and its bearing. Local axes: -z along the runway, +x to its right.
E0, N0, BEARING = 318000, 4323000, np.radians(120)
F = np.array([np.sin(BEARING), np.cos(BEARING)])
R = np.array([np.cos(BEARING), -np.sin(BEARING)])
SCENE = '/vsicurl/https://s3.us-west-2.amazonaws.com/sentinel-cogs/sentinel-s2-l2a-cogs/42/S/{t}/{y}/{m}/{s}_42S{t}_{d}_0_L2A/TCI.tif'
LAYERS = [('near', 20480), ('mid', 49152), ('far', 102400)]
SIZE = 2048


def imagery(span, date, sat, tiles=('TH', 'TJ', 'UH', 'UJ')):
    px = span / SIZE
    # column -> +x, row -> +z
    o = np.array([E0, N0]) - R * span / 2 + F * span / 2
    t = Affine(R[0] * px, -F[0] * px, o[0], R[1] * px, -F[1] * px, o[1])

    def one(tile):
        a = np.zeros((3, SIZE, SIZE), np.uint8)
        with rasterio.open(SCENE.format(t=tile, y=date[:4], m=int(date[4:6]), s=sat, d=date)) as d:
            reproject(rasterio.band(d, [1, 2, 3]), a, dst_transform=t, dst_crs='EPSG:32642',
                      resampling=Resampling.cubic if px <= 12 else Resampling.average)
        return a
    out = np.zeros((3, SIZE, SIZE), np.uint8)
    with ThreadPoolExecutor(4) as p:
        for a in p.map(one, tiles):
            m = (a.max(0) > 0) & (out.max(0) == 0)
            out[:, m] = a[:, m]
    return out.transpose(1, 2, 0)


def cached(name, fn):
    path = os.path.join(CACHE, name + '.npy')
    if not os.path.exists(path):
        np.save(path, fn())
    return np.load(path)


def relief(span, n, zoom):
    a = np.linspace(-span / 2, span / 2, n)
    x, z = np.meshgrid(a, a)
    e, nn = E0 + x * R[0] - z * F[0], N0 + x * R[1] - z * F[1]
    mx, my = Transformer.from_crs(32642, 3857, always_xy=True).transform(e, nn)
    W = 20037508.342789244
    px, py = (mx + W) / (2 * W) * 256 * 2 ** zoom - .5, (W - my) / (2 * W) * 256 * 2 ** zoom - .5
    x0, x1, y0, y1 = [int(v) // 256 for v in (px.min() - 2, px.max() + 2, py.min() - 2, py.max() + 2)]

    def get(t):
        u = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{t[0]}/{t[1]}.png'
        im = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(u, timeout=30).read())).convert('RGB')).astype(float)
        return t, im[..., 0] * 256 + im[..., 1] + im[..., 2] / 256 - 32768
    big = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))
    with ThreadPoolExecutor(24) as p:
        for (i, j), h in p.map(get, [(i, j) for i in range(x0, x1 + 1) for j in range(y0, y1 + 1)]):
            big[(j - y0) * 256:(j - y0 + 1) * 256, (i - x0) * 256:(i - x0 + 1) * 256] = h
    big = gaussian_filter(big, span / n / (156543 * .776 / 2 ** zoom) * .35)
    return map_coordinates(big, [py - y0 * 256, px - x0 * 256], order=1), x, z


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def pack(h, step):
    """Row-wise differences as zigzag varints, in base64."""
    q = np.round(h / step).astype(int)
    d = np.diff(q, axis=1, prepend=0)
    d[1:, 0] = np.diff(q[:, 0])
    out = bytearray()
    for v in d.ravel().tolist():
        u = v * 2 if v >= 0 else -v * 2 - 1
        while u > 127:
            out.append(u & 127 | 128)
            u >>= 7
        out.append(u)
    return base64.b64encode(bytes(out)).decode()


grids = []
base = None
for span, n, zoom, step in [(20480, 513, 12, .5), (102400, 513, 11, 2)]:
    h, x, z = cached(f'dem{span}_{n}', lambda: np.stack(relief(span, n, zoom)))
    base = h[n // 2, n // 2] if base is None else base
    # The ground is levelled around the runway and blends into the real relief further out.
    d = np.hypot(np.maximum(abs(x) - 700, 0), np.maximum(abs(z) - 2200, 0))
    h = (h - base) * smooth(0, 4500, d)
    grids.append({'span': span, 'n': n, 'step': step, 'data': pack(h, step)})
    print(span, 'height', h.min(), h.max(), 'base', base, len(grids[-1]['data']))

images = {}
for name, span in LAYERS:
    im = cached(f'tci_{name}', lambda: imagery(span, '20250503', 'S2C')).astype(np.float32)
    if name != 'near':
        # Clouds photographed over the southern hills are replaced from another cloudless day.
        other = cached(f'alt_{name}', lambda: imagery(span, '20240602', 'S2B')).astype(np.float32)
        a = np.linspace(-span / 2, span / 2, SIZE)
        gx, gz = np.meshgrid(a, a)
        north = gx * R[1] - gz * F[1]
        east = gx * R[0] - gz * F[0]
        zone = (north < -20000) & (north > -34000) & (east > -8000) & (east < 26000)
        k = 24.0 / (span / SIZE)
        cloud = zone & (im.min(-1) > 175)
        m = cv2.dilate(cloud.astype(np.uint8), np.ones((int(50 * k) | 1,) * 2, np.uint8)).astype(np.float32)
        m = gaussian_filter(m, 10 * k)[..., None]
        clean = (1 - np.minimum(m * 4, 1))
        s = 60 * k
        blur = lambda q: np.stack([gaussian_filter(q[..., c], s) for c in range(3)], -1)
        gain = blur(im * clean) / (blur(other * clean) + 1)
        im = im * (1 - m) + np.clip(other * np.clip(gain, .6, 1.6), 0, 255) * m
    images[name] = im
    lum = im.mean(-1, keepdims=True)
    # Take off the blue veil of the air, which the game adds back by distance.
    out = np.clip((lum + (im - lum) * 1.06 - 6) * 1.02, 0, 255).astype(np.uint8)
    Image.fromarray(out).save(f'{OUT}/ground-{name}.webp', quality=80 if name == 'near' else 76, method=6)

# Trees and houses stand where the picture shows them.
im = images['near']
px = LAYERS[0][1] / SIZE
r, g, b = im[..., 0], im[..., 1], im[..., 2]
lum = im.mean(-1)
a = (np.arange(SIZE) + .5) * px - LAYERS[0][1] / 2
gx, gz = np.meshgrid(a, a)
rough = np.sqrt(np.maximum(gaussian_filter(lum ** 2, 2.5) - gaussian_filter(lum, 2.5) ** 2, 0))
sat = (im.max(-1) - im.min(-1)) / (im.max(-1) + 1)
green = g - (r + b) / 2
dist = np.hypot(gx, gz * .75)
clear = (abs(gx) > 520) | (abs(gz) > 3400)
rng = np.random.default_rng(4)
near = np.exp(-dist / 3600)
built = gaussian_filter(((sat < .22) & (lum > 85) & (rough > 9)).astype(np.float32), 2)
p_house = np.where(clear & (built > .35) & (dist < 9000), built * near, 0)
p_tree = np.where(clear & (dist < 9000), (np.clip((green - 4) / 14, 0, 1) * np.clip((85 - lum) / 35, 0, 1) * (rough > 5) + .35 * (built > .3)) * near, 0)


def pick(p, count):
    i = rng.choice(p.size, count, replace=False, p=(p / p.sum()).ravel())
    j, k = np.unravel_index(i, p.shape)
    x = a[k] + rng.uniform(-5, 5, count)
    z = a[j] + rng.uniform(-5, 5, count)
    return [v for q in zip(x, z, im[j, k]) for v in (round(q[0]), round(q[1]), int(q[2][0]) << 16 | int(q[2][1]) << 8 | int(q[2][2]))]


json.dump({'bearing': 120, 'elevation': round(float(base)), 'grids': grids, 'trees': pick(p_tree, 9000), 'houses': pick(p_house, 2600)},
          open(f'{OUT}/terrain.json', 'w'), separators=(',', ':'))
cv2.imwrite(CACHE + '/near.jpg', cv2.cvtColor(cv2.resize(images['near'].astype(np.uint8), (900, 900), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2BGR))
cv2.imwrite(CACHE + '/mid.jpg', cv2.cvtColor(cv2.resize(images['mid'].astype(np.uint8), (900, 900), interpolation=cv2.INTER_AREA), cv2.COLOR_RGB2BGR))
