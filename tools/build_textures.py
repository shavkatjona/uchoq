"""Renders the cloud sheet, the tree sheet and the tiling ground detail.

Clouds are ray-marched through a noise volume with light from above, so on screen they are
photographs of a volume and cost no more than a flat picture.
Usage: python build_textures.py <output dir>
"""
import sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, map_coordinates

OUT = sys.argv[1]


def tile_noise(shape, octaves, rng, gain=.5, billow=False):
    out, amp, total = np.zeros(shape, np.float32), 1., 0.
    for o in octaves:
        g = rng.random([o] * len(shape)).astype(np.float32)
        idx = np.meshgrid(*[np.arange(s) / s * o for s in shape], indexing='ij')
        n = map_coordinates(g, idx, order=1 if len(shape) == 3 and o > 24 else 3, mode='grid-wrap')
        if billow:
            n = 1 - abs(n * 2 - 1)
        out += n * amp
        total += amp
        amp *= gain
    return out / total


CW, CH, DEPTH = 512, 256, 128


def cloud(args):
    i, vol = args
    r = np.random.default_rng(300 + i)
    y, x, z = np.meshgrid(np.linspace(1, 0, CH, dtype=np.float32), np.linspace(-1, 1, CW, dtype=np.float32),
                          np.linspace(-.6, .6, DEPTH, dtype=np.float32), indexing='ij')
    # The lobes are smooth, so a grid four times coarser holds them.
    y4, x4, z4 = (g[::4, ::4, ::4] for g in (y, x, z))
    body = np.full_like(x4, -9)
    wide = r.uniform(.6, .8)
    # A cumulus: a wide flat base under a low dome, and on it several towers of round lobes, the big ones low, small ones on top
    towers = [(r.uniform(-.8, .8) * wide, r.uniform(.24, .5) if k else r.uniform(.42, .62)) for k in range(r.integers(4, 8))]
    for _ in range(150):
        cx, cz = r.uniform(-wide, wide), r.uniform(-.34, .34)
        dome = .24 * np.sqrt(1 - (cx / wide) ** 2)
        top = max([.10 + dome] + [t * np.exp(-((cx - c) / .15) ** 2) for c, t in towers])
        h = .09 + (top - .09) * r.uniform(0, 1) ** .8
        rad = r.uniform(.06, .15) * (1.15 - .5 * h / max(top, .2)) * (1.1 - .3 * abs(cx) / wide)
        body = np.maximum(body, 1 - np.sqrt((x4 - cx) ** 2 + (y4 - h) ** 2 + (z4 - cz) ** 2) / rad)
    body = map_coordinates(body, np.meshgrid(*(np.arange(k, dtype=np.float32) / 4 for k in x.shape), indexing='ij'), order=1, mode='nearest')
    o = r.uniform(0, 192, 3)
    look = lambda k, q: map_coordinates(vol, [(y * k + o[0] + q) % 192, (x * k + o[1]) % 192, (z * k + o[2]) % 192], order=1, mode='grid-wrap')
    n = look(105, 0) * .62 + look(290, 50) * .38
    den = np.clip((body + (n - .5) * 2.1 + .1) * 1.7, 0, 1) * np.clip((y - .03 - .07 * n - .07 * (x / wide) ** 4) * 15, 0, 1)
    den *= np.clip((1 - abs(x)) * 14, 0, 1) * np.clip((1 - y) * 12, 0, 1)
    # Sunlight walks down through the cloud, from the upper right and from behind the viewer.
    acc = np.zeros((CW, DEPTH), np.float32)
    grid = np.meshgrid(np.arange(CW) + .8, np.arange(DEPTH) - .5, indexing='ij')
    sun = np.empty_like(den)
    for j in range(CH):
        acc = .985 * map_coordinates(acc, grid, order=1) + den[j]
        sun[j] = acc
    light = .7 * np.exp(-sun * .11) + .3 * np.exp(-sun * .022)
    step = np.exp(-den * .2)
    front = np.cumprod(step, -1)
    front = np.concatenate([np.ones_like(front[..., :1]), front[..., :-1]], -1)
    w = front * (1 - step)
    a = w.sum(-1)
    lit = (w * light).sum(-1) / np.maximum(a, 1e-4)
    # Creases between the lobes are darker.
    crease = a * 0 + lit
    lit = np.clip(lit + .5 * (lit - gaussian_filter(crease, 7)), 0, 1)
    amb = .5 + .5 * y[..., 0] + .25 * (gaussian_filter(lit, 3) - gaussian_filter(lit, 14))
    px = np.stack([lit, np.clip(amb, 0, 1), np.zeros_like(a), np.clip(a * 1.03, 0, 1)], -1)
    return Image.fromarray((px * 255).astype(np.uint8))


def clouds():
    vol = tile_noise((192, 192, 192), [5, 11, 23, 48], np.random.default_rng(12), .55, True)
    vol = np.clip(.5 + (vol - vol.mean()) / vol.std() * .2, 0, 1)
    sheet = Image.new('RGBA', (2048, 512))
    with ProcessPoolExecutor(4) as p:
        for i, im in enumerate(p.map(cloud, [(i, vol) for i in range(8)])):
            sheet.paste(im, ((i % 4) * CW, (i // 4) * CH))
    sheet.save(OUT + '/clouds.webp', quality=84, alpha_quality=88, method=6, exact=True)


def detail():
    rng = np.random.default_rng(5)
    n = 512
    fine = tile_noise((n, n), [48, 96, 192, 256], rng, .8)
    clump = tile_noise((n, n), [6, 13, 29, 61, 128], rng, .62)
    rock = tile_noise((n, n), [5, 11, 23, 47, 96, 190], rng, .6, True)
    norm = lambda q, k: np.clip(.5 + (q - q.mean()) / q.std() * k, 0, 1)
    px = np.stack([norm(fine, .17), norm(clump, .18), norm(rock, .19)], -1)
    Image.fromarray((px * 255).astype(np.uint8)).save(OUT + '/detail.webp', quality=82, method=6)


def trees():
    s = 256
    sheet = Image.new('RGBA', (s * 4, s))
    for t in range(4):
        r = np.random.default_rng(40 + t)
        im = Image.new('RGBA', (s * 2, s * 2), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        c = s
        poplar = t == 3
        d.polygon([(c - 9, 2 * s), (c + 9, 2 * s), (c + 4, s * .9), (c - 4, s * .9)], fill=(62, 52, 40, 255))
        lobes = []
        if poplar:
            for k in np.linspace(0, 1, 26):
                lobes.append((c + r.uniform(-14, 14), 470 - k * 430, 58 * (np.sin(np.pi * (k * .86 + .1)) ** .7) + 8))
        else:
            for _ in range(30):
                a, q = r.uniform(0, 6.28), np.sqrt(r.uniform(0, 1))
                lobes.append((c + np.cos(a) * q * r.uniform(110, 165), 215 + np.sin(a) * q * 135, r.uniform(38, 68)))
        for x, y, q in lobes:
            d.line([(c, 420), (x, y)], fill=(58, 50, 38, 255), width=4)
        leaves = []
        for x, y, q in lobes:
            for _ in range(int(q * 9)):
                a, k = r.uniform(0, 6.28), np.sqrt(r.uniform(0, 1))
                lx, ly = x + np.cos(a) * k * q, y + np.sin(a) * k * q
                shade = .34 + .42 * (1 - ly / 460) + .3 * (-np.sin(a) * k) + .12 * np.cos(a) * k + r.uniform(-.13, .13)
                leaves.append((shade + r.uniform(-.25, .25), lx, ly, shade))
        for _, lx, ly, sh in sorted(leaves):
            sh = float(np.clip(sh, .08, 1.1))
            q = r.uniform(3, 7.5)
            d.ellipse((lx - q, ly - q * .7, lx + q, ly + q * .7), fill=(int(128 * sh), int(150 * sh), int(74 * sh), 255))
        sheet.paste(im.resize((s, s), Image.LANCZOS), (t * s, 0))
    a = np.asarray(sheet).astype(np.float32)
    m = a[..., 3:] / 255
    bleed = np.stack([gaussian_filter(a[..., c] * m[..., 0], 6) / (gaussian_filter(m[..., 0], 6) + 1e-3) for c in range(3)], -1)
    a[..., :3] = a[..., :3] * m + np.clip(bleed, 0, 255) * (1 - m)
    Image.fromarray(a.astype(np.uint8)).save(OUT + '/trees.webp', quality=85, alpha_quality=90, method=6, exact=True)


if __name__ == '__main__':
    only = sys.argv[2:] or ['clouds', 'detail', 'trees']
    for name in only:
        globals()[name]()
