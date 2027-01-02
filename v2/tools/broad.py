"""broad.webp: the picture and town map of mid.webp over 102.4 km instead of 51.2, 25 m to the dot; phones load a smaller one (broad-s.webp). The inner square keeps mid.webp's own town map (square.py, city.py).
Run in a folder with geo/w00.npy, w10, w01, w11: the four quarters (west-north, east-north, west-south, east-south) at 12.5 m, 4096 dots a side, from `python broad.py get <0|1> <0|1>`. Sentinel-2, 11 April 2026 (two gaps: 13 April)."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from concurrent.futures import ThreadPoolExecutor
W = 51200; N = 4096
def get(qx, qz):
    import rasterio, sat
    from rasterio.vrt import WarpedVRT
    from rasterio.transform import from_bounds
    from rasterio.enums import Resampling
    S = [f'S2C_{t}_20260411_0_L2A' for t in '41SQD 41SQC 41SPD 41SPC 41TQE 41TPE 42STJ 42STH 42TTK 41SNC 41SND'.split()] + ['S2B_42STH_20260413_0_L2A', 'S2B_42STJ_20260413_0_L2A', 'S2B_41SQC_20260413_0_L2A']; x0 = -W + qx * W; top = W - qz * W
    def one(b):
        out = np.zeros((N, N), np.uint16)
        for s in S:
            if (out == 0).mean() < 1e-4: break
            t, d = s.split('_')[1:3]
            with rasterio.open(f'{sat.B}sentinel-s2-l2a-cogs/{t[:2]}/{t[2]}/{t[3:]}/{d[:4]}/{int(d[4:6])}/{s}/{b}.tif') as f, WarpedVRT(f, crs=sat.CRS, transform=from_bounds(x0, top - W, x0 + W, top, N, N), width=N, height=N, resampling=Resampling.cubic, src_nodata=0, nodata=0) as v: a = v.read(1)
            out = np.where(out == 0, a, out)
        return out
    with ThreadPoolExecutor(4) as e: np.save(f'geo/w{qx}{qz}.npy', np.stack(list(e.map(one, ['B04', 'B03', 'B02', 'B08']))))
def pack():
    from PIL import Image
    from scipy.ndimage import gaussian_filter, label
    from towns import D, villages
    enc = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055); mean = lambda t: sum(t[..., a::2, b::2] for a in (0, 1) for b in (0, 1)) / 4
    r = np.concatenate([np.concatenate([np.load(f'geo/w{i}{j}.npy', mmap_mode='r') for i in (0, 1)], 2) for j in (0, 1)], 1); M = 256; A = np.zeros((N, N), np.float32)
    def quarter(k):
        i, j = k; y0, x0 = j * N, i * N; a, b, c, d = max(0, y0 - M), min(2 * N, y0 + N + M), max(0, x0 - M), min(2 * N, x0 + N + M); q = r[:, a:b, c:d].astype(np.float32)
        p = enc(np.clip(q[:3] / 10000 * 1.35, 0, 1)).transpose(1, 2, 0); p = np.clip(p + .45 * (p - np.stack([gaussian_filter(p[..., c], 1.3) for c in range(3)], 2)), 0, 1)
        w = ((q[1] - q[3]) / (q[1] + q[3] + 1) > .03) & (q[:3].mean(0) < 1500); l, n = label(w); big = np.bincount(l.ravel()) * 156 > 9000; big[0] = False
        t = villages(p, gaussian_filter(big[l].astype(np.float32), .6)); A[y0 // 2:(y0 + N) // 2, x0 // 2:(x0 + N) // 2] = mean(t[y0 - a:y0 - a + N, x0 - c:x0 - c + N])
    with ThreadPoolExecutor(2) as e: list(e.map(quarter, ((0, 0), (1, 0), (0, 1), (1, 1)))) # about a minute
    # gullies of the foothills look like houses: none on a slope, and no lone farmstead far from a village
    import gzip; from scipy.ndimage import map_coordinates
    b = np.frombuffer(gzip.decompress(open(f'{D}/hf.bin', 'rb').read()), np.uint8).astype(np.int32); n = 1025; h = ((np.cumsum((b[:n * n] | b[n * n:] << 8).astype(np.uint16).astype(np.int16).reshape(n, n), 1) - 8000) / 4).astype(np.float32); gy, gx = np.gradient(h, 220000 / 1024); hill = gaussian_filter(np.hypot(gx, gy), 1.5)
    lo, hi = (110000 - W) / 220000 * 1024, (110000 + W) / 220000 * 1024; u = np.linspace(lo, hi, N); hill = map_coordinates(hill, np.meshgrid(u, u, indexing='ij'), order=1); small = A < .5; near = gaussian_filter((gaussian_filter((~small).astype(np.float32), 6) > .6).astype(np.float32), 50) > .08
    A *= np.clip((.03 - hill) / .008, 0, 1) * (near | ~small); print('slope', np.percentile(hill, [10, 50, 90, 98]).round(4))
    m = enc(np.clip(mean(r[:3].astype(np.float32)) / 10000 * 1.35, 0, 1)).transpose(1, 2, 0); a = 255 - np.round(np.clip(gaussian_filter(A, 1.), 0, 1) * 9) * 14; old = np.asarray(Image.open(f'{D}/mid.webp')); print('houses on', (A > .28).mean(), 'inner colour differs by', np.abs(m[1024:3072, 1024:3072] * 255 - old[..., :3]).mean())
    a[1024:3072, 1024:3072] = old[..., 3]; Image.fromarray(np.dstack([(m * 255 + .5).astype('u1'), a.astype('u1')])).save(f'{D}/broad.webp', quality=70, method=4, exact=True); print(os.path.getsize(f'{D}/broad.webp') // 1024, 'KB'); small()
def small():
    """The same for phones, 33 m to the dot."""
    from PIL import Image
    from towns import D
    i = Image.open(f'{D}/broad.webp'); n = 3072; a = np.asarray(i.getchannel('A').resize((n, n), Image.BILINEAR)).astype(int); a = 255 - np.round((255 - a) / 14) * 14; Image.fromarray(np.dstack([np.asarray(i.convert('RGB').resize((n, n), Image.LANCZOS)), a.astype('u1')])).save(f'{D}/broad-s.webp', quality=66, method=4, exact=True); print(os.path.getsize(f'{D}/broad-s.webp') // 1024, 'KB for phones')
if __name__ == '__main__': small() if sys.argv[1:2] == ['small'] else get(int(sys.argv[2]), int(sys.argv[3])) if sys.argv[1:2] == ['get'] else pack()
