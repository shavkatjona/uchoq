"""Four puffs of cumulus for src/world/clouds.ts: python3 cloud.py out.webp [preview.png]
Each is a heap of lumps on lumps with a frayed edge. Red, green: which way its face looks (x right, y up); blue: how open to the sky it lies; alpha: how dense."""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, zoom

N = 384


def noise(r, n, octaves=4, first=6):
    out, a = np.zeros((n, n, n), np.float32), 1.
    for o in range(octaves):
        k = first << o
        g = r.random((k + 1,) * 3).astype(np.float32)
        z = zoom(g, n / (k + 1), order=1)[:n, :n, :n]
        out += (z - .5) * a
        a *= .55
    return out


def puff(seed):
    r = np.random.default_rng(seed)
    n = N // 2
    ax = (np.arange(n) + .5) / n * 2 - 1
    f = np.full((n, n, n), -1., np.float32)  # z (to the eye), y (up), x

    def ball(c, q):
        lo = [max(0, int((v - q - .25 + 1) / 2 * n)) for v in c]
        hi = [min(n, int((v + q + .25 + 1) / 2 * n) + 1) for v in c]
        X, Y, Z = ax[lo[0]:hi[0]], ax[lo[1]:hi[1]], ax[lo[2]:hi[2]]
        d = q - np.sqrt((Z[:, None, None] - c[2]) ** 2 + (Y[None, :, None] - c[1]) ** 2 + (X[None, None, :] - c[0]) ** 2)
        s = f[lo[2]:hi[2], lo[1]:hi[1], lo[0]:hi[0]]
        k = .045
        h = np.clip(.5 + .5 * (d - s) / k, 0, 1)
        s[:] = s + (d - s) * h + k * h * (1 - h)

    def unit():
        v = r.normal(size=3)
        return v / np.linalg.norm(v)
    first = []
    for _ in range(5):
        c, q = unit() * r.uniform(.08, .36), r.uniform(.32, .45)
        first.append((c, q))
        ball(c, q)
    second = []
    for _ in range(80):
        c, q = first[r.integers(len(first))]
        p, w = c + unit() * q * .95, r.uniform(.10, .20)
        if np.linalg.norm(p) + w < .9:
            second.append((p, w))
            ball(p, w)
    for _ in range(700):
        c, q = second[r.integers(len(second))]
        p, w = c + unit() * q * .95, r.uniform(.03, .075)
        if np.linalg.norm(p) + w < .93:
            ball(p, w)
    nz = noise(r, n, 4, 9)
    dens = np.clip((f + nz * .13) / .08 + .15, 0, 1)
    dens *= np.clip((.97 - np.sqrt(ax[:, None, None] ** 2 + ax[None, :, None] ** 2 + ax[None, None, :] ** 2)) / .1, 0, 1)
    soft = gaussian_filter(dens, 1.3)
    wide = gaussian_filter(dens, 9)
    gz, gy, gx = np.gradient(soft)
    step = 2 / n * 17
    T = np.ones((n, n), np.float32)
    acc = np.zeros((4, n, n), np.float32)
    for k in range(n - 1, -1, -1):  # from the eye inwards
        a = 1 - np.exp(-dens[k] * step)
        w = T * a
        acc[0] -= gx[k] * w
        acc[1] -= gy[k] * w
        acc[2] -= gz[k] * w
        acc[3] += w * (1 - wide[k])
        T *= 1 - a
    al = 1 - T
    nn = acc[:3] / np.maximum(np.sqrt((acc[:3] ** 2).sum(0)), 1e-6)
    open_ = acc[3] / np.maximum(al, 1e-4)
    o = np.stack([nn[0] * .5 + .5, nn[1] * .5 + .5, np.clip((open_ - .25) / .6, 0, 1), al], -1)
    o = zoom(o, (2, 2, 1), order=1)
    return np.clip(o[::-1], 0, 1)  # top row first


t = [puff(s) for s in (3, 8, 21, 34)]
sheet = np.concatenate([np.concatenate(t[:2], 1), np.concatenate(t[2:], 1)], 0)
Image.fromarray((sheet * 255 + .5).astype(np.uint8), 'RGBA').save(sys.argv[1], quality=82, method=6, exact=True, alpha_quality=90)
if len(sys.argv) > 2:
    n = np.concatenate([sheet[..., :2] * 2 - 1], -1)
    nz = np.sqrt(np.clip(1 - (n ** 2).sum(-1), 0, 1))
    l = np.clip(n[..., 0] * .5 + n[..., 1] * .6 + nz * .5, 0, 1) * .6 + sheet[..., 2] * .4
    bg = np.array([.25, .45, .75])
    Image.fromarray(((bg * (1 - sheet[..., 3:]) + l[..., None] * sheet[..., 3:]).clip(0, 1) * 255).astype(np.uint8)).save(sys.argv[2])
