"""town.webp: near.webp with a second square below it, 12,288 m of Karshi at 6 m to the dot (the satellite's own dots are 10 m), centre -11050, -1100. Loaded after the garage in the place of near.webp, so the land needs no further texture.
Run in a folder with geo/. Sentinel-2, 11 April 2026, the days and light of the other pictures."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
from scipy.ndimage import gaussian_filter
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/land'); X, Z, R, N = -11050, -1100, 6144, 2048
def band(b):
    import rasterio, sat
    from rasterio.vrt import WarpedVRT
    from rasterio.transform import from_bounds
    from rasterio.enums import Resampling
    out = None
    for s in ['S2C_41SQD_20260411_0_L2A', 'S2C_41SQC_20260411_0_L2A']:
        t, d = s.split('_')[1:3]
        with rasterio.open(f'{sat.B}sentinel-s2-l2a-cogs/{t[:2]}/{t[2]}/{t[3:]}/{d[:4]}/{int(d[4:6])}/{s}/{b}.tif') as f, WarpedVRT(f, crs=sat.CRS, transform=from_bounds(X - R, -Z - R, X + R, -Z + R, N, N), width=N, height=N, resampling=Resampling.cubic, src_nodata=0, nodata=0) as v: a = v.read(1)
        out = a if out is None else np.where(out == 0, a, out)
    return out
if not os.path.exists('geo/town.npy'):
    with ThreadPoolExecutor(3) as e: np.save('geo/town.npy', np.stack(list(e.map(band, ['B04', 'B03', 'B02']))))
r = np.load('geo/town.npy').astype(np.float32); print('empty', (r == 0).mean())
a = np.clip(r / 10000 * 1.35, 0, 1); p = np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055).transpose(1, 2, 0)
p = np.clip(p + .5 * (p - np.stack([gaussian_filter(p[..., c], 1.6) for c in range(3)], 2)), 0, 1)
# the picture that is there already, for the same colours on both sides
mid = np.asarray(Image.open(f'{D}/broad.webp').convert('RGB')).astype(np.float32) / 255; k = lambda v: int((v + 51200) / 25); m = mid[k(Z - R):k(Z + R), k(X - R):k(X + R)]; print('mean here', p.mean((0, 1)).round(3), 'there', m.mean((0, 1)).round(3))
near = np.asarray(Image.open(f'{D}/near.webp').convert('RGB')); Image.fromarray(np.concatenate([near, (p * 255 + .5).astype('u1')])).save(f'{D}/town.webp', quality=72, method=6); print(os.path.getsize(f'{D}/town.webp') // 1000, 'kB')
