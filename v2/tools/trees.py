"""Four trees seen from the side (poplar, mulberry, elm, apricot), drawn leaf by leaf."""
import numpy as np, os
from PIL import Image, ImageDraw, ImageFilter
R = np.random.default_rng(3); S = 1024; im = Image.new('RGBA', (S * 4, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
for t, (w, y0, y1, c, n) in enumerate(((.16, .03, .9, (74, 98, 44), 9000), (.40, .05, .72, (66, 92, 38), 13000), (.42, .03, .75, (82, 104, 48), 13000), (.38, .12, .74, (92, 112, 58), 9000))):
    cx = S * (t + .5)
    for k in range(26 if t else 14):  # trunk and boughs
        a = R.normal(0, .5 if t else .12); y = R.uniform(.45 if t else .2, .8); l = R.uniform(.15, .35) * S; d.line((cx, S * .99 if k == 0 else S * y, cx if k == 0 else cx + np.sin(a) * l, S * (.3 if k == 0 else y) - (0 if k == 0 else np.cos(a) * l)), (70, 58, 46, 255), 22 if k == 0 else 7)
    lumps = [(cx + R.normal(0, w * .5) * S * (1 if t else .55), R.uniform(y0, y1) * S, R.uniform(.05, .13) * S * (1 if t else .55)) for _ in range(34)]
    L = []
    for i in range(n):
        x, y, r = lumps[R.integers(len(lumps))]; a = R.uniform(0, 6.28); q = r * R.uniform(0, 1) ** .5; px, py = x + np.cos(a) * q, y + np.sin(a) * q * .8
        prof = np.sqrt(max(0, 1 - ((py / S - (y0 + y1) / 2) / ((y1 - y0) / 2 + .05)) ** 2)); 
        if abs(px - cx) > w * S * 1.15 * prof: continue
        lit = .55 + .55 * np.clip(.5 - np.sin(a) * q / r * .5, 0, 1) * (1.25 - .55 * py / S); L.append((R.random() + lit * .8, px, py, lit))
    for _, px, py, lit in sorted(L): s = R.uniform(4, 9); k = lit * R.uniform(.8, 1.2); d.ellipse((px - s, py - s * .7, px + s, py + s * .7), (*[int(min(255, v * k * 1.15)) for v in c], 255))
im = im.resize((1024, 256), 3); a = np.asarray(im).astype(float); bg = np.array([70, 90, 44.]); k = a[..., 3:] / 255; a[..., :3] = a[..., :3] * k + bg * (1 - k) if 0 else np.where(k > .02, a[..., :3], bg)
o = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/tex/trees.webp'); Image.fromarray(a.astype('u1')).save(o, quality=85, exact=True); print(os.path.getsize(o) // 1024)
