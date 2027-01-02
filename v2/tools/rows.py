"""Where rows of trees stand between the fields: straight borders between two fields, found on near.webp (5 m) and way.webp (12.5 m). That a border carries trees at all is made up in life.ts.
Writes public/land/rows.bin: int16 quadruples, both ends of each border in steps of two metres along the way and to its left (the strip's own axes). python v2/tools/rows.py geo/m12.png"""
import numpy as np, sys
from PIL import Image
from scipy.ndimage import gaussian_filter, label, find_objects
C, S = .95053 / np.hypot(.95053, .31066), .31066 / np.hypot(.95053, .31066)
K = np.asarray(Image.open('v2/public/land/kinds.webp').convert('RGB')).astype(float) / 255
def find(f, px, least, sig, pc):
    A = np.asarray(Image.open(f).convert('RGB')).astype(float) / 255; A = np.sqrt(A); gx = np.zeros(A.shape[:2]); gy = gx.copy()
    best = gx.copy()
    for c in (A[..., 1], A[..., 0] - A[..., 1], A[..., 2]):
        x, y = gaussian_filter(c, sig, (0, 1)), gaussian_filter(c, sig, (1, 0)); m = np.hypot(x, y); w = m > best; gx[w], gy[w], best[w] = x[w], y[w], m[w]
    a = np.arctan2(gy, gx) % np.pi; i = np.arange(best.shape[1]); th = np.percentile(best, pc); o = []
    for k in range(16):
        d = np.abs((a - k * np.pi / 16 + np.pi / 2) % np.pi - np.pi / 2); l, n = label((d < np.pi / 14) & (best > th), np.ones((3, 3)))
        for j, sl in enumerate(find_objects(l)):
            y, x = np.nonzero(l[sl] == j + 1)
            if len(x) < least / px: continue
            x = x + sl[1].start; y = y + sl[0].start; w = best[y, x]; cx, cy = np.average(x, weights=w), np.average(y, weights=w); q = np.cov(np.stack([x, y]), aweights=w); e, v = np.linalg.eigh(q); u = v[:, 1]; s = (x - cx) * u[0] + (y - cy) * u[1]
            if np.sqrt(max(e[0], 0)) > 1.35: continue
            s0, s1 = np.percentile(s, 2), np.percentile(s, 98)
            if (s1 - s0) * px < least: continue
            o.append((w.mean() * (s1 - s0), cx + u[0] * s0, cy + u[1] * s0, cx + u[0] * s1, cy + u[1] * s1))
    return o
def clean(L, far): # the same border is found in neighbouring directions, and on both its sides
    L.sort(reverse=True); cell = {}; out = []
    for _, *p in L:
        p = np.array(p); n = max(2, int(np.hypot(p[2] - p[0], p[3] - p[1]) / 20)); pts = [p[:2] + (p[2:] - p[:2]) * i / n for i in range(n + 1)]; d = (p[2:] - p[:2]) / np.hypot(*(p[2:] - p[:2])); hit = 0
        for q in pts:
            g = (int(q[0] // far), int(q[1] // far)); hit += any(np.hypot(*(q - r)) < far and abs(d @ e) > .8 for a in (-1, 0, 1) for b in (-1, 0, 1) for r, e in cell.get((g[0] + a, g[1] + b), []))
        if hit > .3 * len(pts): continue
        for q in pts: cell.setdefault((int(q[0] // far), int(q[1] // far)), []).append((q, d))
        out.append(p)
    return out
way = [(w, (a + .5) * 12.5, 8000 - (b + .5) * 12.5, (c + .5) * 12.5, 8000 - (d + .5) * 12.5) for w, a, b, c, d in find('v2/public/land/way.webp', 12.5, 210, .8, 64)]
def st(x, z): return x * C - z * S, -x * S - z * C
near = []
for w, a, b, c, d in find('v2/public/land/near.webp', 5, 130, 1.3, 72):
    a, b, c, d = [(v + .5) * 5 - 5120 for v in (a, b, c, d)]; near.append((w * 9, *st(a, b), *st(c, d)))
def inside(s, t): x, z = s * C - t * S, -s * S - t * C; return max(abs(x), abs(z)) < 4900
way = [l for l in way if not inside(l[1], l[2]) and not inside(l[3], l[4]) and l[1] > 2600]
out = clean(near + way, 45.)
if len(sys.argv) > 1: # the picture square.py leaves: the land to both sides of the strip
    T = (255 - np.asarray(Image.open('v2/public/land/mid.webp'))[..., 3].astype(float)) / 126
    def off(s, t): x, z = s * C - t * S, -s * S - t * C; return max(abs(x), abs(z)) > 4950 and max(abs(x), abs(z)) < 23400 and not (s > 2300 and abs(t) < 7600) and T[int((z + 25600) / 25), int((x + 25600) / 25)] < .1
    side = []
    for w, a, b, c, d in find(sys.argv[1], 12.5, 260, .8, 70):
        p = [*st((a + .5) * 12.5 - 25600, (b + .5) * 12.5 - 25600), *st((c + .5) * 12.5 - 25600, (d + .5) * 12.5 - 25600)]
        if all(off(p[0] + (p[2] - p[0]) * k, p[1] + (p[3] - p[1]) * k) for k in (0, .25, .5, .75, 1)): side.append((w, *p))
    side = clean(side, 45.)
else: side = []
def built(s, t):
    i, j = int(s / 25), int((8000 - t) / 25); return not (0 <= i < 2048 and 0 <= j < 640) or K[1024 + j, i, 1] > .12 or K[1024 + j, i, 0] > .2
def built2(s, t):
    x, z = s * C - t * S, -s * S - t * C; i, j = int((x / 10240 + .5) * 1024), int((z / 10240 + .5) * 1024); return not (0 <= i < 1024 and 0 <= j < 1024) or K[j, i, 1] > .12 or K[j, i, 0] > .2
def field(s, t): # the airfield and what lies under the last of the approach stay free
    x, z = s * C - t * S, -s * S - t * C; u, v = (x + 6) * .973 - (z + 49) * .2315, -(x + 6) * .2315 - (z + 49) * .973; return -2400 < u < 3600 and abs(v) < (900 if abs(u) < 1900 else 260)
keep = [p for p in out if not any(field(*(p[:2] + (p[2:] - p[:2]) * k)) for k in np.linspace(0, 1, 9)) and not any((built2 if inside(*(p[:2] + (p[2:] - p[:2]) * k)) else built)(*(p[:2] + (p[2:] - p[:2]) * k)) for k in (0, .25, .5, .75, 1))]
print('beside the strip', len(side)); keep += side
B = np.round(np.array(keep) / 2).astype('<i2'); B.tofile('v2/public/land/rows.bin'); print(len(near), len(way), len(out), len(B), round(np.hypot(B[:, 2] - B[:, 0], B[:, 3] - B[:, 1].astype(float)).sum() / 500), 'km', B.nbytes)
