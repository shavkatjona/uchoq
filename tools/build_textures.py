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


CW, CH, DEPTH = 512, 256, 160


def cloud(args):
    i, vol = args
    r = np.random.default_rng(700 + i)
    ys, xs, zs = np.linspace(1, 0, CH, dtype=np.float32), np.linspace(-1, 1, CW, dtype=np.float32), np.linspace(-.62, .62, DEPTH, dtype=np.float32)
    # A cumulus grows from a level base: a few heaps, each with smaller heads on its upper side, and those with smaller ones again.
    wide = r.uniform(.62, .82); balls = []
    for k in range(r.integers(5, 9)):
        cx = r.uniform(-1, 1) * wide * .86; near = 1 - (cx / wide) ** 2
        rad = r.uniform(.10, .15) + .10 * near * r.uniform(.4, 1)
        tall = r.uniform(.15, .22) + (.34 if k < 2 else .16) * near * r.uniform(.3, 1)
        cz = r.uniform(-.25, .25) * near
        for h in np.arange(.09, tall + .01, rad * .55): balls.append((cx + r.normal(0, .02), h, cz + r.normal(0, .02), rad * (1 - .38 * (h - .09) / max(tall, .1))))
    for _ in range(26): cx = r.uniform(-1, 1) * wide; balls.append((cx, .09, r.uniform(-.3, .3), r.uniform(.06, .11)))
    grown = list(balls)
    for share, count in ((.50, 9), (.42, 6)):
        next_ = []
        for bx, by, bz, rad in grown:
            for _ in range(count):
                v = r.normal(size=3); v /= np.linalg.norm(v); v[1] = abs(v[1]) * 1.1 - .15
                q = rad * share * r.uniform(.6, 1.15)
                next_.append((bx + v[0] * rad * .86, by + v[1] * rad * .86, bz + v[2] * rad * .86, q))
        balls += next_; grown = next_
    body = np.full((CH, CW, DEPTH), -4, np.float32)
    for bx, by, bz, rad in balls:
        if by < .02: continue
        far = rad + .13; I = [np.searchsorted(-ys, [-(by + far), -(by - far)]), np.searchsorted(xs, [bx - far, bx + far]), np.searchsorted(zs, [bz - far, bz + far])]
        a, b, c = (slice(*q) for q in I)
        d = 1 - np.sqrt((ys[a, None, None] - by) ** 2 + (xs[None, b, None] - bx) ** 2 + (zs[None, None, c] - bz) ** 2) / rad
        # in units of size, so that small heads have sharp edges
        body[a, b, c] = np.maximum(body[a, b, c], d * rad / .10)
    y, x, z = np.meshgrid(ys, xs, zs, indexing='ij'); o = r.uniform(0, 192, 3)
    look = lambda k, q: map_coordinates(vol, [(y * k + o[0] + q) % 192, (x * k + o[1]) % 192, (z * k + o[2]) % 192], order=1, mode='grid-wrap')
    n = look(120, 0) * .55 + look(330, 50) * .45
    den = np.clip((body + (n - .52) * 2.3) * 3.2, 0, 1) * np.clip((y - .035 - .05 * n - .05 * (x / wide) ** 4) * 22, 0, 1)
    # Wisps at the feet and the lee side, thin and torn
    den = np.maximum(den, .07 * np.clip((body + .30 + (n - .5) * 3.4) * 1.4, 0, 1) * np.clip((y - .04) * 14, 0, 1) * np.clip((.30 - y) * 6, 0, 1))
    den *= np.clip((1 - abs(x)) * 14, 0, 1) * np.clip((1 - y) * 12, 0, 1)
    acc = np.zeros((CW, DEPTH), np.float32); grid = np.meshgrid(np.arange(CW) + .95, np.arange(DEPTH) - .75, indexing='ij'); sun = np.empty_like(den)
    for j in range(CH): acc = map_coordinates(acc, grid, order=1) + den[j]; sun[j] = acc
    # Straight light, and light scattered many times, which goes deeper
    light = .66 * np.exp(-sun * .15) + .26 * np.exp(-sun * .035) + .08 * np.exp(-sun * .008)
    # Hollows see less of the sky
    open_ = np.exp(-1.7 * np.clip(gaussian_filter(den[::2, ::2, ::2], 4), 0, 1)); open_ = open_.repeat(2, 0).repeat(2, 1).repeat(2, 2)
    step = np.exp(-den * .34); front = np.cumprod(step, -1); front = np.concatenate([np.ones_like(front[..., :1]), front[..., :-1]], -1); w = front * (1 - step); a = w.sum(-1)
    m = lambda q: (w * q).sum(-1) / np.maximum(a, 1e-4)
    lit, amb = m(light), m(open_) * (.62 + .55 * np.clip(y[..., 0], 0, .7))
    lit = np.clip(lit * 1.05 + .5 * (lit - gaussian_filter(lit, 5)), 0, 1)
    px = np.stack([lit, np.clip(amb * 1.3, 0, 1), np.zeros_like(a), np.clip(a * 1.03, 0, 1)], -1)
    return Image.fromarray((px * 255).astype(np.uint8))


def clouds():
    vol = tile_noise((192, 192, 192), [8, 16, 32, 64], np.random.default_rng(5), .55)
    vol = (vol - vol.min()) / (vol.max() - vol.min())
    sheet = Image.new('RGBA', (2048, 512))
    with ProcessPoolExecutor(3) as p:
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
