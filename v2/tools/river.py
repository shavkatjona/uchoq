"""The river of the way, traced on public/land/way.webp: rough points by eye, then the cheapest way along water-coloured dots between them.
Writes public/land/river.json: lines of [s, t, half width] in metres (s along the way, t to its left), and burns it into the alpha of kinds.webp, the one channel
that is kept without loss at full size: 255 is dry land, 127 the shore, one step a third of a metre. Run: python tools/river.py <kinds.webp without a river> [check.png]"""
import heapq, json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as N
K = 2048 / 2000
W = np.asarray(Image.open('public/land/way.webp').convert('RGB')).astype(np.float32)
A = [(0,350),(55,395),(130,425),(118,480),(150,510),(240,525),(380,545),(490,520),(575,558),(650,568),(705,560),(715,600),(765,655),(830,648),(885,645),(935,710),(1000,760),(1100,780),(1115,825),(1200,840),(1220,870),(1190,905),(1205,930),(1250,900),(1280,905),(1262,945),(1330,980),(1395,985),(1440,1050),(1460,1085)]
B = [(1460,1085),(1500,1050),(1585,1045),(1640,1060),(1740,1100),(1800,1095),(1860,1065),(1920,1045),(1955,1080),(1975,1150),(2020,1110),(2045,1075),(2040,1030),(2100,990),(2165,1000),(2190,955),(2225,910),(2310,918),(2345,885),(2350,850),(2390,770),(2440,780),(2490,735),(2490,650),(2515,590),(2560,630),(2620,650),(2690,645),(2725,665),(2790,672),(2820,650),(2805,610),(2850,595),(2885,625),(2930,595),(3000,595),(3050,630),(3100,668)]
C = [(3555,480),(3575,455),(3620,455),(3670,490),(3680,545),(3715,530),(3740,475),(3760,435),(3800,440),(3830,425),(3820,395),(3870,380),(3905,340),(3905,290),(3950,260),(3998,225)]
def trace(pts, colour, far, W=W, K=K):
    h_, w_ = W.shape[:2]; cost = 1 + np.minimum(far, np.linalg.norm(N.gaussian_filter(W, (.7, .7, 0)) - np.array(colour), axis=2)) * .25; o = []
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        x0, y0, x1, y1 = [int(round(v * K)) for v in (x0, y0, x1, y1)]; lo = (max(0, min(x0, x1) - 25), max(0, min(y0, y1) - 25)); hi = (min(w_ - 1, max(x0, x1) + 25), min(h_ - 1, max(y0, y1) + 25))
        D = {(x0, y0): 0.}; P = {}; h = [(0., (x0, y0))]
        while h:
            d, n = heapq.heappop(h)
            if n == (x1, y1): break
            if d > D[n]: continue
            for a in (-1, 0, 1):
                for b in (-1, 0, 1):
                    m = (n[0] + a, n[1] + b)
                    if m == n or not (lo[0] <= m[0] <= hi[0] and lo[1] <= m[1] <= hi[1]): continue
                    e = d + cost[m[1], m[0]] * (1.414 if a and b else 1)
                    if e < D.get(m, 1e9): D[m] = e; P[m] = n; heapq.heappush(h, (e, m))
        l = [(x1, y1)]
        while l[-1] != (x0, y0): l.append(P[l[-1]])
        o += l[::-1][:-1]
    o.append((x1, y1)); q = np.array(o, np.float32) + .5; q = np.stack([N.gaussian_filter1d(q[:, i], 2.2, mode='nearest') for i in (0, 1)], 1)
    return q
NEAR = np.asarray(Image.open('public/land/near.webp').convert('RGB')).astype(np.float32)
E = [(50,10),(130,35),(185,70),(215,130),(265,168),(330,152),(400,142),(455,165),(490,215),(525,230),(595,243),(633,270),(690,300),(800,283),(825,295),(808,350),(820,400),(880,423),(970,412),(1060,405),(1110,375),(1200,360),(1330,350),(1399,285)]
def world(q): s, t = q[:, 0] * 12.5, 8000 - q[:, 1] * 12.5; return np.stack([.95053 * s - .31066 * t, -.31066 * s - .95053 * t], 1)
def burn(part, lines, metre):
    """lines: [points in dots of this part, half width]; the channel holds the distance to the shore"""
    from scipy.spatial import cKDTree
    h, w = part.shape[:2]; P, H = [], []
    for q, half in lines:
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]; u = np.arange(0, d[-1], .15); P.append(np.stack([np.interp(u, d, q[:, i]) for i in (0, 1)], 1)); m = u * metre; H.append(half * (1 + .15 * np.sin(m / 173) + .1 * np.sin(m / 61 + 1)))
    y, x = np.mgrid[0:h, 0:w]; d, i = cKDTree(np.concatenate(P)).query(np.stack([x.ravel() + .5, y.ravel() + .5], 1), distance_upper_bound=200 / metre); hit = np.isfinite(d); v = np.zeros(h * w); v[hit] = 128 + 3 * (np.concatenate(H)[i[hit]] - d[hit] * metre); far = np.where(hit, d * metre, 999).reshape(h, w)
    part[..., 3] = np.minimum(part[..., 3], 255 - np.clip(v, 0, 250).reshape(h, w)); part[..., 1] *= np.clip((far - 28) / 30, 0, 1)
if __name__ == '__main__':
    a, b, c = trace(A, (152, 126, 92), 60), trace(B, (112, 112, 92), 25), trace(C, (135, 118, 88), 60); e = trace(E, (152, 122, 84), 60, NEAR, 2048 / 1400)
    k = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32); k = np.dstack([k, np.full(k.shape[:2], 255, np.float32)]); near = k[:1024, :1024]; way = k[1024:]
    burn(near, [(e / 2, 15)], 10.); burn(way, [(a / 2, 17), (b / 2, 16), (c / 2, 15)], 25.)  # a dot of the way is 25 m: below some 15 m the ridge between two shores is lost; way[639:] = way[638:639] if way.shape[0] > 639 else way[639:]
    Image.fromarray(np.clip(k, 0, 255).astype(np.uint8)).save('public/land/kinds.webp', quality=86, method=6, exact=True)
    we = e * 5 - 5120; out = [we] + [world(q) for q in (a, b, c)]; out[1] = out[1][np.abs(out[1]).max(1) > 4900]  # the strip begins where the airfield's picture ends
    json.dump([[16 if i < 1 else 17, np.round(q[::2]).astype(int).ravel().tolist()] for i, q in enumerate(out)], open('public/land/river.json', 'w'), separators=(',', ':'))
    if len(sys.argv) > 2:
        im = NEAR.astype(np.uint8).copy()
        for x, y in np.round(e).astype(int): im[min(y, 2047), min(x, 2047)] = (255, 0, 0)
        Image.fromarray(im[:900]).save(sys.argv[2])
