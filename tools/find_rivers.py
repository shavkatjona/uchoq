"""Follows the gravel rivers of the satellite picture (public/ground-mid.webp) between points set by hand and writes src/sim/rivers.ts.
Run from the repository: python3 tools/find_rivers.py  (numpy, scipy, pillow)"""
from PIL import Image, ImageDraw; import numpy as np
from scipy import ndimage as N
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
W, n = 49152, 1024
# Points on a picture of 1400 x 1400; how wide the bed is at the two ends, metres
RIVERS = [
  (55, 40, [(430,135),(440,170),(470,230),(500,290),(522,350),(525,400),(515,450),(495,490),(487,540),(496,590),(490,635),(475,670),(465,740),(480,790),(510,850),(520,890),(560,960),(600,1010),(620,1060),(660,1095),(710,1110)]),
  (35, 25, [(613,8),(610,120),(630,230),(660,310),(690,390),(705,460),(712,540),(722,600),(750,640),(753,662)]),
  (35, 30, [(985,8),(940,60),(880,140),(872,200),(875,290),(920,360),(940,430),(975,510),(1000,570),(1050,612),(1015,700),(995,760),(960,820),(925,870)]),
  (28, 45, [(8,410),(60,490),(120,570),(180,680),(190,730),(270,770),(330,820),(380,860),(430,880)]),
]
im = Image.open('public/ground-mid.webp').convert('RGB'); a = np.asarray(im.resize((n, n), Image.BOX)).astype(float) / 255
lum = a @ [.3, .6, .1]; sand = np.clip((lum - N.gaussian_filter(lum, 9)) * 3 + .35, .03, 1); cost = 1 / sand ** 1.5
def path(p, q):
    lo = np.maximum(np.minimum(p, q) - 14, 0); hi = np.minimum(np.maximum(p, q) + 15, n); c = cost[lo[1]:hi[1], lo[0]:hi[0]]; h, w = c.shape; i = np.arange(h * w).reshape(h, w); R, C, V = [], [], []
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        s = (slice(0, h - dy), slice(max(-dx, 0), w - max(dx, 0))); t = (slice(dy, h), slice(max(dx, 0), w - max(-dx, 0)))
        R.append(i[s].ravel()); C.append(i[t].ravel()); V.append(((c[s] + c[t]) / 2 * np.hypot(dx, dy)).ravel())
    g = coo_matrix((np.concatenate(V), (np.concatenate(R), np.concatenate(C))), (h * w, h * w)).tocsr()
    at = lambda v: (v[1] - lo[1]) * w + v[0] - lo[0]
    pre = dijkstra(g, directed=False, indices=at(p), return_predecessors=True)[1]; k = at(q); o = []
    while k >= 0: o.append((k % w + lo[0], k // w + lo[1])); k = pre[k]
    return o[::-1]
def simpler(p, tol):
    if len(p) < 3: return p
    a, b = p[0], p[-1]; d = b - a; f = np.abs(d[0] * (p[:, 1] - a[1]) - d[1] * (p[:, 0] - a[0])) / max(np.hypot(*d), 1e-6); k = int(f.argmax())
    return np.vstack([simpler(p[:k + 1], tol)[:-1], simpler(p[k:], tol)]) if f[k] > tol else np.array([a, b])
out = []; show = im.resize((1400, 1400)); pen = ImageDraw.Draw(show)
for w0, w1, pts in RIVERS:
    P = [np.clip(np.round(np.array(p) * n / 1400).astype(int), 0, n - 1) for p in pts]
    # The points set by hand are drawn to the brightest place close by
    for i, p in enumerate(P):
        s = sand[p[1] - 3:p[1] + 4, p[0] - 3:p[0] + 4]
        if s.shape == (7, 7): j, k = np.unravel_index(s.argmax(), s.shape); P[i] = p + [k - 3, j - 3]
    o = [q for i in range(len(P) - 1) for q in path(P[i], P[i + 1])[i > 0:]]
    o = np.array(o, float); m = np.stack([N.gaussian_filter1d(o[:, k], 1.6, mode='nearest') for k in (0, 1)], 1); m = simpler((m + .5) / n * W - W / 2, 14)
    out.append([w0, w1] + [int(round(v)) for v in m.ravel()]); pen.line([tuple((v / W + .5) * 1400) for v in m], fill=(255, 0, 255), width=1); print(len(m), 'points')
show.save('/tmp/s/r3.png')
open('src/sim/rivers.ts', 'w').write(f'''/** The gravel rivers of the satellite picture, written by tools/find_rivers.py: half the width of the bed at the upper and the lower end, then the points x, z down the stream. */
export const RIVERS = [
{"".join("  [" + ",".join(map(str, r)) + "]," + chr(10) for r in out)}];
''')
