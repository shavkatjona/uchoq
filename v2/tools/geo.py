"""Packs the land round Karshi-Khanabad (Sentinel-2 of 11 April 2026, Terrain Tiles relief) for the game. Input: geo/*.npy from sat.py, far.py, dem.py."""
import numpy as np, gzip, os, sys
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, zoom
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/land'); os.makedirs(OUT, exist_ok=True)
enc = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.maximum(a, 1e-9) ** (1 / 2.4) - .055)
def pic(a): return enc(np.clip(a[:3].astype(np.float32) / 10000 * 1.35, 0, 1)).transpose(1, 2, 0)
def save(im, f, q): Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype('u1')).save(f'{OUT}/{f}.webp', quality=q, method=6); print(f, os.path.getsize(f'{OUT}/{f}.webp') // 1024, 'KB')
n, m, f = (np.load(f'geo/{k}.npy') for k in 'nmf')
bad = distance_transform_edt(f[0] == 0) ; i = distance_transform_edt((f[0] == 0) | (distance_transform_edt(f[0] != 0) < 3), return_distances=False, return_indices=True); F = f[:, i[0], i[1]]; F = np.stack([np.where(bad > 0, gaussian_filter(c.astype(np.float32), 12), c) for c in F])
N = pic(n)
up = np.stack([zoom(N[..., c], 2, order=3) for c in range(3)], 2); bl = np.stack([gaussian_filter(up[..., c], 2.2) for c in range(3)], 2)
save(up + .5 * (up - bl), 'near', 78); save(pic(m), 'mid', 74); save(pic(F), 'far', 74)
# relief in quarter metres above the runway, flat under the airfield
hm, hf = np.load('geo/hm.npy'), np.load('geo/hf.npy'); g = np.linspace(-25600, 25600, 1025); X, Y = np.meshgrid(g, -g)
d = np.array([.973, .2315]); u = X * d[0] + Y * d[1]; v = -X * d[1] + Y * d[0]; E0 = float(np.median(hm[(np.abs(u) < 1300) & (np.abs(v) < 300)])); print('field', E0)
q = np.maximum(np.abs(u + 150) - 1900, np.abs(v - 150) - 800); k = np.clip(q / 1800, 0, 1); k = k * k * (3 - 2 * k); hs = gaussian_filter(hm, 1.2); hm = (hs - E0) * k
hf = hf - E0
for h, name in ((hm, 'hm'), (hf, 'hf')):
    a = np.round(h * 4).astype(np.int32) + 8000; assert a.min() > 0 and a.max() < 65536, (a.min(), a.max())
    dlt = np.diff(a, axis=1, prepend=0).astype(np.int16); lo = (dlt & 255).astype('u1'); hi = ((dlt >> 8) & 255).astype('u1'); z = gzip.compress(lo.tobytes() + hi.tobytes(), 9); open(f'{OUT}/{name}.bin', 'wb').write(z); print(name, len(z) // 1024, 'KB', h.min(), h.max())
# what stands on the land: houses where it is bright and broken up, trees where it is dark green
nd = (n[3] - n[0].astype(float)) / (n[3] + n[0] + 1); br = n[:3].mean(0).astype(float); var = np.sqrt(np.maximum(0, gaussian_filter(br ** 2, 2.5) - gaussian_filter(br, 2.5) ** 2))
raw = ((var > 230) & (gaussian_filter(nd, 2) < .55)).astype(float); town = gaussian_filter(raw, 2.5) * (gaussian_filter(raw, 8) > .5); rng = np.random.default_rng(2); H, Tn = [], []
yy, xx = np.mgrid[0:1024, 0:1024]; ex = (xx + .5 - 512) * 10; no = (512 - yy - .5) * 10; fu = ex * d[0] + no * d[1]; fv = -ex * d[1] + no * d[0]; own = (fu > -2000) & (fu < 1750) & (fv > -850) & (fv < 1150) & ~((fv > 850) & (fu > -350))
pk = (br == np.maximum.reduce([np.roll(np.roll(br, a, 0), b, 1) for a in (-1, 0, 1) for b in (-1, 0, 1)])) & (town > .45) & (br > 1050) & ~own
for y, x in zip(*np.nonzero(pk)): H.append((ex[y, x] + rng.uniform(-3, 3), no[y, x] + rng.uniform(-3, 3), int(np.clip(n[0, y, x] / 12, 0, 255)), int(np.clip(n[2, y, x] / 12, 0, 255))))
tr = (town > .35) & (nd > .38) & (br < 1000) & ~own & (rng.random(nd.shape) < .35)
for y, x in zip(*np.nonzero(tr)): Tn.append((ex[y, x] + rng.uniform(-5, 5), no[y, x] + rng.uniform(-5, 5)))
if len(H) > 9000: H = [H[i] for i in rng.choice(len(H), 9000, False)]
if len(Tn) > 9000: Tn = [Tn[i] for i in rng.choice(len(Tn), 9000, False)]
b = np.concatenate([[len(H), len(Tn)], np.array([h[:2] for h in H]).ravel(), np.array(Tn).ravel()]).round().astype('<i2').tobytes() + bytes(c for h in H for c in h[2:]); open(f'{OUT}/things.bin', 'wb').write(b); print('houses', len(H), 'trees', len(Tn), len(b) // 1024, 'KB')
Image.fromarray((np.clip(np.stack([town, pk * 1., tr * 1.], 2), 0, 1) * 255).astype('u1')).save('/tmp/town.png')
