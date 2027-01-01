"""Fills the gaps in the towns of land.webp: build_ground.py left out the brightest quarters as if they were bare soil, so a city
seen from high up turned into fields from low down. What marks a town is grey and pale in specks: soil is orange and even, rivers even.

Usage: python fill_towns.py <land.webp of find_villages.py>   (writes public/land.webp; only adds, the inner 49 km only)
"""
import re, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as soft, label

n, N = 2134, 1024
o = (n - N) // 2
land = np.asarray(Image.open(sys.argv[1]).convert('L')).astype(np.float32) / 255
im = np.asarray(Image.open('public/ground-mid.webp').convert('RGB')).astype(np.float32)
assert im.shape == (2048, 2048, 3) and land.shape == (n, n)
lum = im.mean(-1)
rough = np.sqrt(np.maximum(soft(lum ** 2, 1.6) - soft(lum, 1.6) ** 2, 0))  # specks of house and yard, 24 m apart
wide = np.stack([soft(im[..., i], 3) for i in range(3)], -1)
grey = (wide[..., 0] - wide[..., 2]) / (wide.mean(-1) + 1)                   # soil and dry hills: 0.5 and more
mean = wide.mean(-1)
seen = (soft(rough, 2.5) > 17) & (grey < .42) & (mean > 88) & (mean < 205)
T = np.clip((soft(seen.astype(np.float32), 2) - .35) / .35, 0, 1).reshape(N, 2, N, 2).mean((1, 3))
# The gravel of the rivers is grey as well: nothing is added within 90 m of their beds.
bed = Image.new('L', (N, N)); pen = ImageDraw.Draw(bed)
for row in re.findall(r'^\s*\[([-\d,]+)\]', open('src/sim/rivers.ts').read(), re.M):
    r = [float(a) for a in row.split(',')]; at = [((x / 48) + N / 2, (z / 48) + N / 2) for x, z in zip(r[2::2], r[3::2])]
    pen.line(at, fill=255, width=round(2 * (max(r[:2]) + 90) / 48), joint='curve')
T[np.asarray(bed) > 0] = 0
spots, _ = label(T > .28)
T[(np.bincount(spots.ravel())[spots] < 12) & (spots > 0)] = 0
was = land[o:o + N, o:o + N].copy()
land[o:o + N, o:o + N] = np.maximum(was, T)
print('town share inside', (was > .3).mean().round(4), 'now', (land[o:o + N, o:o + N] > .3).mean().round(4))
Image.fromarray(np.uint8(land * 255)).convert('RGB').save('public/land.webp', quality=50, method=6)  # it loads before the menu: 47 KB less, 1 dot in 1000 changes
