"""The strip from the field to the Chimqo'rg'on reservoir, sharper than the land round it: 51.2 km long, 16 km wide, 12.5 m to the dot. Needs geo/n.npy (sat.py n)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, rasterio, sat
from concurrent.futures import ThreadPoolExecutor
from rasterio.vrt import WarpedVRT
from rasterio.transform import Affine
from rasterio.enums import Resampling
S = ["S2C_41SQD_20260411_0_L2A", "S2C_41SQC_20260411_0_L2A"] + sys.argv[1:]
a = np.array([41000., 13400.]); a /= np.hypot(*a); b = np.array([-a[1], a[0]]); M = 12.5; W, H = 4096, 1280
# dot (i, j) -> metres east, north; row 0 is the left (northern) side
o = b * (H / 2 * M); T = Affine(a[0] * M, -b[0] * M, o[0], a[1] * M, -b[1] * M, o[1])
def one(k):
    out = np.zeros((H, W), np.uint16)
    for s in S:
        if (out == 0).mean() < .0002: break
        t, d = s.split('_')[1], s.split('_')[2]
        try:
            with rasterio.open(f"{sat.B}sentinel-s2-l2a-cogs/{t[:2]}/{t[2]}/{t[3:]}/{d[:4]}/{int(d[4:6])}/{s}/{k}.tif") as f, WarpedVRT(f, crs=sat.CRS, transform=T, width=W, height=H, resampling=Resampling.cubic, src_nodata=0, nodata=0) as v: q = v.read(1)
        except Exception as e: print(s, k, e); continue
        out = np.where(out == 0, q, out)
    return out
with ThreadPoolExecutor(4) as e: r = np.stack(list(e.map(one, ["B04", "B03", "B02", "B08"])))
np.save('way.npy', r); print(r.shape, (r[0] == 0).mean(0)[::256])
# ---- pictures for the game, and a map of what the ground is: red water, green houses, blue growth
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom, binary_opening, label
OUT = os.environ.get('OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/land')
enc = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055)
def put(im, f, q): Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/{f}.webp', quality=q, method=6); print(f, os.path.getsize(f'{OUT}/{f}.webp') // 1024, 'KB')
def kinds(q, m, dry=None):
    q = q.astype(np.float32); wet = (q[1] - q[3]) / (q[1] + q[3] + 1); w = (wet > .03) & (q[:3].mean(0) < 1500); l, n = label(w); big = np.bincount(l.ravel()) * m * m > 9000; big[0] = False; w = big[l]
    if dry is not None: w &= ~dry
    br = q[:3].mean(0); k = 10 / m; var = np.sqrt(np.maximum(0, gaussian_filter(br ** 2, 2.5 * k) - gaussian_filter(br, 2.5 * k) ** 2)); nd = (q[3] - q[0]) / (q[3] + q[0] + 1)
    raw = ((var > 230) & (gaussian_filter(nd, 2 * k) < .55)).astype(np.float32); town = np.clip(gaussian_filter(raw, 4 * k) * 1.6 - .5, 0, 1) * (gaussian_filter(raw, 9 * k) > .45); town[w] = 0
    return np.stack([gaussian_filter(w.astype(np.float32), .6), gaussian_filter(town, 1.5), np.clip((nd - .1) / .72, 0, 1)], 2)
p = enc(np.clip(r[:3].astype(np.float32) / 10000 * 1.35, 0, 1)).transpose(1, 2, 0); bl = np.stack([gaussian_filter(p[..., c], 1.3) for c in range(3)], 2); put(p + .45 * (p - bl), 'way', 76)
K = kinds(r, 12.5); K = K[::2, ::2] * .25 + K[1::2, ::2] * .25 + K[::2, 1::2] * .25 + K[1::2, 1::2] * .25
n = np.load('geo/n.npy'); yy, xx = np.mgrid[0:1024, 0:1024]; ex, no = (xx + .5 - 512) * 10, (512 - yy - .5) * 10; u, v = ex * .973 + no * .2315, -ex * .2315 + no * .973; own = (abs(u) < 1950) & (v > -900) & (v < 850); N = kinds(n, 10, own); N[..., 1] *= ~own
A = np.zeros((1664, 2048, 3)); A[:1024, :1024] = N; A[1024:] = K; put(A, 'kinds', 70) # both on one sheet: the ground's shader has no room for another picture
# ---- houses and trees along the way in, beyond the square of 10 km that things.bin covers
n = r; br = n[:3].mean(0).astype(float); nd = (n[3] - n[0].astype(float)) / (n[3] + n[0] + 1); var = np.sqrt(np.maximum(0, gaussian_filter(br ** 2, 2) - gaussian_filter(br, 2) ** 2)); raw = ((var > 210) & (gaussian_filter(nd, 1.6) < .55)).astype(float); town = gaussian_filter(raw, 2) * (gaussian_filter(raw, 6.4) > .45); rng = np.random.default_rng(3)
j, i = np.mgrid[0:H, 0:W]; s_, t_ = (i + .5) * M, (H / 2 - j - .5) * M; ex, no = a[0] * s_ + b[0] * t_, a[1] * s_ + b[1] * t_; here = (np.maximum(abs(ex), abs(no)) > 5130) & (s_ < 17000) & (abs(t_) < 4200)
pk = (br == np.maximum.reduce([np.roll(np.roll(br, q, 0), w, 1) for q in (-1, 0, 1) for w in (-1, 0, 1)])) & (town > .42) & (br > 1000) & here; tr = (((town > .3) & (nd > .38) & (br < 1000)) & (rng.random(nd.shape) < .4) | ((nd > .5) & (br < 620) & (rng.random(nd.shape) < .03))) & here
Q = [(ex[y, x] + rng.uniform(-4, 4), no[y, x] + rng.uniform(-4, 4)) for y, x in zip(*np.nonzero(pk))]; R_ = [(ex[y, x] + rng.uniform(-6, 6), no[y, x] + rng.uniform(-6, 6)) for y, x in zip(*np.nonzero(tr))]; print('found', len(Q), len(R_))
if len(Q) > 6000: Q = [Q[k] for k in rng.choice(len(Q), 6000, False)]
if len(R_) > 6000: R_ = [R_[k] for k in rng.choice(len(R_), 6000, False)]
d = np.concatenate([[len(Q), len(R_)], np.array(Q).ravel(), np.array(R_).ravel()]).round().astype('<i2').tobytes() + bytes(150 for _ in range(len(Q) * 2)); open(f'{OUT}/things-way.bin', 'wb').write(d); print(len(d) // 1024, 'KB')
