"""Finds the villages beyond the 49 km of the finer satellite picture, and lays the map of build_ground.py into a wider one.

Usage: python find_villages.py <land.webp of build_ground.py, 1024 dots> <heights>
<heights>: 1024 x 1024 x (height, slope, 1 on a lake) as float32 over 102,400 m, from groundHeight and onLake.
Writes public/land.webp: 2134 dots of 48 m, the inner 1024 as they were. The 50 m picture cannot show houses, so a small
classifier learns from the inner part what a village looks like in it. Needs scipy and scikit-learn.
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as soft, label
from sklearn.ensemble import HistGradientBoostingClassifier

n, N = 2134, 1024
o = (n - N) // 2
old = np.asarray(Image.open(sys.argv[1]).convert('L')).astype(np.float32) / 255
assert old.shape == (N, N), 'the map of build_ground.py is wanted, not the wider one'
high, slope, lake = np.moveaxis(np.fromfile(sys.argv[2], np.float32).reshape(1024, 1024, 3), 2, 0)
up = lambda a: np.asarray(Image.fromarray(np.float32(a)).resize((n, n), Image.BILINEAR))
im = np.asarray(Image.open('public/ground-far.webp').convert('RGB')).astype(np.float32)
lum = im.mean(-1); sat = (im.max(-1) - im.min(-1)) / (im.max(-1) + 1)
rough = np.sqrt(np.maximum(soft(lum ** 2, 1.5) - soft(lum, 1.5) ** 2, 0))
rg, gb = im[..., 0] - im[..., 1], im[..., 1] - im[..., 2]
seen = [lum, sat, rough, soft(lum, 2), soft(sat, 2), soft(rough, 2.5), soft(lum, 6), soft(sat, 6), soft(rough, 6), rg, gb, soft(rg, 3), soft(gb, 3)]
X = np.stack([up(a) for a in seen], -1)
dry = (up(slope) < .06) & (up(lake) < .3)
inner = np.zeros((n, n), bool); inner[o:o + N, o:o + N] = True
known = np.zeros((n, n), np.float32); known[inner] = old.ravel()
taught = HistGradientBoostingClassifier(max_iter=120, random_state=1).fit(X[inner & dry], (soft(known, .7) > .3)[inner & dry])
P = np.zeros((n, n), np.float32); P[dry] = taught.predict_proba(X[dry])[:, 1]
T = np.clip((soft(P, .9) * np.clip((.07 - up(slope)) / .03, 0, 1) * (up(high) < 1400) - .11) / .27, 0, 1)
# Nothing smaller than a hundred paces each way
spots, _ = label(T > .28); T[(np.bincount(spots.ravel())[spots] < 5) & (spots > 0)] = 0
T[inner] = old.ravel()
print('village share outside', (T[~inner] > .3).mean(), 'inside', (old > .3).mean())
Image.fromarray(np.uint8(T * 255)).convert('RGB').save('public/land.webp', quality=82, method=6)
