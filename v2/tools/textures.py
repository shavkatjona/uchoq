"""Seamless ground and building textures, all made from noise. Colour in RGB, height in A (kept apart as -h)."""
import numpy as np, os
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/tex'); os.makedirs(OUT, exist_ok=True); N = 1024; R = np.random.default_rng(4)
def noise(beta, lo=1, hi=400, seed=0):
    r = np.random.default_rng(seed); f = np.fft.fft2(r.standard_normal((N, N))); k = np.hypot(*np.meshgrid(np.fft.fftfreq(N) * N, np.fft.fftfreq(N) * N)); k[0, 0] = 1
    a = np.fft.ifft2(f * np.where((k >= lo) & (k <= hi), k ** (-beta / 2), 0)).real; a -= a.mean(); return a / a.std()
def g(a, s): return gaussian_filter(a, s, mode='wrap')
def normal(h, st): gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * st; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * st; n = np.stack([-gx, gy, np.ones_like(h)], 2); return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5
def save(a, f, q=82, size=N): i = Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')); i = i.resize((size, size), 3) if size != N else i; i.save(f'{OUT}/{f}.webp', quality=q, method=6); print(f, os.path.getsize(f'{OUT}/{f}.webp') // 1024)
c3 = lambda v, c: v[..., None] * np.array(c)
# concrete, 4 m square: aggregate, stains, hairline cracks
b = noise(1.8, 1, 60, 1); f = noise(.3, 40, 512, 2); m = noise(1.2, 4, 200, 3); cr = np.abs(noise(2.4, 2, 90, 4)); crack = np.clip(1 - cr / .018, 0, 1) * (g(noise(2, 1, 6, 5), 3) > .9)
h = .5 * f + .3 * m - 2.5 * crack; v = .80 + .035 * b + .03 * f + .03 * m - .25 * crack; save(c3(v, (1, .985, .95)), 'concrete'); save(normal(h, .35), 'concrete-n', 78)
# grass from above: thousands of blades
im = Image.new('RGB', (N, N), (70, 78, 46)); hh = Image.new('F', (N, N), 0); d = ImageDraw.Draw(im); dh = ImageDraw.Draw(hh); cl = noise(1.6, 2, 40, 7)
for i in range(52000):
    x, y = R.uniform(0, N, 2); a = R.uniform(0, 6.28); l = R.uniform(6, 22); t = i / 52000; dry = R.random() < .22 + .16 * cl[int(y), int(x)]; s = (.45 + .75 * t) * R.uniform(.8, 1.15); c = (np.array((150, 138, 82)) if dry else np.array((88, 118, 48)) + R.uniform(-14, 14, 3)) * s; c = tuple(int(k) for k in np.clip(c, 0, 255))
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            p = (x + ox, y + oy, x + ox + l * np.cos(a), y + oy + l * np.sin(a))
            if max(p[0], p[2]) < 0 or min(p[0], p[2]) > N or max(p[1], p[3]) < 0 or min(p[1], p[3]) > N: continue
            d.line(p, c, 2); dh.line(p, t, 2)
a = np.asarray(im) / 255; save(a, 'grass', 76); save(normal(g(np.asarray(hh), .8), 2.2), 'grass-n', 72)
# bare earth with clods and small stones
b = noise(1.5, 2, 300, 11); cl = np.maximum(0, noise(.9, 20, 200, 12)); st = g((R.random((N, N)) > .9985).astype(float), 2.2); st = np.clip(st * 30, 0, 1); h = .5 * b + .8 * cl + 2 * st; v = .58 + .05 * b + .05 * cl; save(c3(v, (1, .84, .64)) * (1 - st[..., None]) + st[..., None] * .62, 'soil', 78); save(normal(h, .5), 'soil-n', 72)
# worn floor of the hangar: sealed concrete, 8 m: cloudy wear, fine scratches, faint tyre arcs, a few small drips
b = noise(2, 1, 30, 21); f = noise(.6, 30, 400, 22); wear = noise(1.5, 3, 120, 24); q = np.random.default_rng(31); S = 2; lines = Image.new('F', (N * S, N * S), 0); tyre = Image.new('F', (N, N), 0); drip = np.zeros((N, N)); dl = ImageDraw.Draw(lines); dt = ImageDraw.Draw(tyre)
for i in range(420):
    x, y = q.uniform(0, N * S, 2); a = q.normal(0, .5) + (1.57 if q.random() < .3 else 0); l = q.uniform(30, 420); t = q.uniform(.15, .8)
    for ox in (-N * S, 0, N * S):
        for oy in (-N * S, 0, N * S): dl.line((x + ox, y + oy, x + ox + l * np.cos(a), y + oy + l * np.sin(a)), t, 2)
for x, y, r, a, e in ((180, 300, 620, 10, 62), (214, 300, 620, 12, 58), (700, 900, 900, 200, 228), (738, 900, 900, 202, 231)):
    for ox in (-N, 0, N):
        for oy in (-N, 0, N): dt.arc((x - r + ox, y - r + oy, x + r + ox, y + r + oy), a, e, 1, 15)
yy, xx = np.mgrid[0:N, 0:N]
for i in range(16):
    x, y = q.uniform(0, N, 2); s = q.uniform(2, 7) * (1.6 if i < 2 else 1); dx = (xx - x + N / 2) % N - N / 2; dy = (yy - y + N / 2) % N - N / 2; drip = np.maximum(drip, q.uniform(.35, .9) * np.clip(1.3 - np.hypot(dx, dy) / s + .18 * wear, 0, 1))
lines = np.asarray(lines.resize((N, N), 2)); tyre = g(np.asarray(tyre), 2.5) * np.clip(.55 + .35 * wear, 0, 1); oil = g(drip, .8)
v = .60 + .022 * b + .016 * wear + .014 * f + .05 * lines - .07 * tyre - .17 * oil; save(c3(v, (.99, 1, .98)), 'floor'); save(np.stack([np.ones((N, N)), np.clip(.32 + .05 * b + .03 * wear + .03 * f + .10 * lines + .08 * tyre - .16 * oil, .05, 1), np.zeros((N, N))], 2), 'floor-r', 78, 512)
# corrugated sheet: 1 m
x = np.linspace(0, 1, N, endpoint=False); pro = np.clip(np.sin(x * 2 * np.pi * 4) * 2.2, -1, 1); h = np.tile(pro, (N, 1)); save(normal(h, 2.2), 'sheet-n', 80, 512); rust = np.clip(noise(1.7, 2, 200, 31) - 1.7, 0, 1); save(c3(.78 + .03 * noise(1.5, 1, 100, 32) - .06 * (h < 0), (1, 1, 1)) * (1 - rust[..., None] * .5) + c3(rust * .5, (.45, .28, .16)), 'sheet', 78, 512)
