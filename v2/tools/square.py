"""The land round the field, 51.2 km square, outside the sharp strip: writes mid.webp again with, in its alpha, how closely houses stand (255: none), found on the same Sentinel-2 picture at 12.5 m (mid.webp itself has 25 m).
Needs geo/m12.npy (sat.mosaic(Q, 25600, 4096, cubic)). Also leaves that picture as geo/m12.png for rows.py. Run it after geo.py, which writes mid.webp without alpha."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, label
from towns import D, villages
r = np.load('geo/m12.npy').astype(np.float32); enc = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055)
p = enc(np.clip(r[:3] / 10000 * 1.35, 0, 1)).transpose(1, 2, 0); p = np.clip(p + .45 * (p - np.stack([gaussian_filter(p[..., c], 1.3) for c in range(3)], 2)), 0, 1); Image.fromarray((p * 255 + .5).astype('u1')).save('geo/m12.png')
w = ((r[1] - r[3]) / (r[1] + r[3] + 1) > .03) & (r[:3].mean(0) < 1500); l, n = label(w); big = np.bincount(l.ravel()) * 156 > 9000; big[0] = False; t = villages(p, gaussian_filter(big[l].astype(np.float32), .6))
t = sum(t[a::2, b::2] for a in (0, 1) for b in (0, 1)) / 4; print('houses on', (t > .28).mean().round(4))
m = enc(np.clip(sum(r[:3, a::2, b::2] for a in (0, 1) for b in (0, 1)) / 4 / 10000 * 1.35, 0, 1)).transpose(1, 2, 0) # the same as geo.py makes
a = 255 - np.round(np.clip(gaussian_filter(t, 1.), 0, 1) * 9) * 14 # few steps pack well, and none below 126: a browser's canvas then keeps them
Image.fromarray(np.dstack([(m * 255 + .5).astype('u1'), a.astype('u1')])).save(f'{D}/mid.webp', quality=74, method=6, exact=True); print(os.path.getsize(f'{D}/mid.webp') // 1024, 'KB')
