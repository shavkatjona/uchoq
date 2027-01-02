"""Four puffs of cumulus for src/world/clouds.ts: python3 cloud.py out.webp [preview.png]
Each is a real volume: lumps on lumps, eaten away at the rim into wisps. Light is sent through it from five sides and looked at from the front.
Red, green: from where the light reaches it (right less left, top less bottom); blue: how much reaches it at all; alpha: how much it hides."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates, zoom
from scipy.spatial import cKDTree
n, CELL = 208, 512
ax = (np.arange(n) + .5) / n * 2 - 1
Z, Y, X = np.meshgrid(ax, ax, ax, indexing='ij')  # z to the eye, y up, x right
PTS = np.stack([Z, Y, X], -1).reshape(-1, 3).astype('f4')


def lumps(r, cells):
    """1 in the middle of each lump, 0 in the folds between."""
    g = np.stack(np.meshgrid(*[np.arange(-cells, cells)] * 3, indexing='ij'), -1).reshape(-1, 3)
    d, _ = cKDTree((g + r.random(g.shape)) / cells).query(PTS, workers=-1)
    return np.clip(1 - d * cells, 0, 1).reshape(n, n, n).astype('f4')


def soft(r, k):
    return zoom(r.random((k + 3,) * 3).astype('f4'), n / (k + 3), order=3)[:n, :n, :n] - .5


def puff(seed):
    r = np.random.default_rng(seed)
    R = np.sqrt((X * r.uniform(.92, 1.08)) ** 2 + (Y * r.uniform(1.02, 1.2)) ** 2 + Z ** 2)
    f = .60 - R + .34 * soft(r, 4) + .16 * soft(r, 9)
    f += .30 * (lumps(r, 3) - .45) + .15 * (lumps(r, 7) - .45) + .075 * (lumps(r, 15) - .45) + .035 * (lumps(r, 32) - .45)
    f += .05 * soft(r, 46)
    d = np.clip(f / .30, 0, 1) ** 1.25  # thin at the rim, thick within
    d *= np.clip((.96 - np.sqrt(X * X + Y * Y + Z * Z)) / .14, 0, 1)
    s = d * (2 / n)

    def through(axis, back, k):
        a = np.cumsum(s, axis=axis) if not back else np.flip(np.cumsum(np.flip(s, axis), axis=axis), axis)
        a = np.exp(-k * a)
        return gaussian_filter(a, 1.2)
    see = through(0, True, 15.)
    w = see * d * (15. * 2 / n)
    got = lambda v: (w * v).sum(0)
    al = np.clip(w.sum(0), 0, 1)
    L = [got(through(2, True, 5.)), got(through(2, False, 5.)), got(through(1, True, 5.)), got(through(1, False, 5.)), got(through(0, True, 5.))]
    m = np.maximum(al, .004)
    right, left, top, low, front = [v / m for v in L]
    return np.stack([right - left, top - low, (right + left + top + low + 2 * front) / 6, al], -1)[::-1]


if __name__ == '__main__':
    out = np.zeros((2 * CELL, 2 * CELL, 4), 'f4')
    for i in range(4):
        p = puff(11 + i)
        q = np.stack([np.array(Image.fromarray(p[..., k].astype('f4')).resize((CELL, CELL), Image.BICUBIC)) for k in range(4)], -1)
        print(i, 'mean', q[..., 2][q[..., 3] > .5].mean().round(3), 'cover', (q[..., 3] > .5).mean().round(3), 'span', np.percentile(q[..., 0][q[..., 3] > .5], [5, 95]).round(2), np.percentile(q[..., 1][q[..., 3] > .5], [5, 95]).round(2), flush=True)
        q[..., :2] = q[..., :2] * .6 + .5
        y, x = (i // 2) * CELL, (i % 2) * CELL
        out[y:y + CELL, x:x + CELL] = q
    im = Image.fromarray((np.clip(out, 0, 1) * 255).astype('u1'), 'RGBA')
    im.save(sys.argv[1], quality=86, alpha_quality=92, method=6, exact=True)
    if len(sys.argv) > 2:
        r, g, b, a = [out[..., k] for k in range(4)]
        lit = np.clip(b * .8 + .8 * ((r - .5) * .5 + (g - .5) * .8), 0, 1.2)[..., None] * np.array([1, .97, .93]) + .12 * np.array([.6, .75, 1])
        bg = np.array([.16, .30, .52])
        Image.fromarray((np.clip(lit * a[..., None] + bg * (1 - a[..., None]), 0, 1) ** (1 / 2.2) * 255).astype('u1')).save(sys.argv[2])
