"""The main roads under the way to the reservoir: a few places read off way.webp by eye, the cheapest pale grey line between them, smoothed.
Writes public/land/roads.json: for each road whole metres along the way and to its left (the strip's own axes). Which roads are wide is judgement."""
import json, sys, heapq, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d
A = np.asarray(Image.open('v2/public/land/way.webp').convert('RGB')).astype(float) / 255
L = A.mean(2); sat = A.max(2) - A.min(2)
ridge = gaussian_filter(L, .6) - gaussian_filter(L, 3.5)
cost = .25 + np.clip(sat * 4, 0, 1.2) + np.clip(.5 - ridge * 9, 0, 1.6)
# kind: 2 highway, 1 country road
R = [
 (2, [(0,430),(50,465),(103,520),(150,545),(250,565),(330,590),(400,598),(500,620),(590,645),(660,660),(750,675),(800,702),(850,735),(900,760),(960,810),(1000,838),(1050,862),(1100,890),(1150,925),(1200,970),(1260,1030),(1300,1085),(1335,1130),(1350,1170),(1370,1215),(1400,1275)]),
 (2, [(1345,1157),(1400,1161),(1500,1164),(1600,1168),(1700,1170),(1800,1178),(1850,1186),(1930,1203),(1970,1215),(2000,1205),(2050,1200),(2100,1210),(2155,1192),(2253,1162),(2386,1152),(2498,1172),(2662,1198),(2744,1213),(2867,1224),(3072,1249),(3225,1270)]),
 (1, [(990,640),(1050,680),(1100,705),(1160,740),(1200,770),(1250,800),(1300,840),(1365,872)]),
 (1, [(1480,975),(1560,980),(1640,990),(1740,1000),(1790,1020),(1830,1035),(1900,1028),(1960,1025),(2080,1025),(2153,1015)]),
 (2, [(2447,2),(2442,133),(2401,307),(2371,440),(2355,558),(2294,614),(2222,696),(2181,788),(2150,880),(2145,930),(2150,980),(2155,1020),(2155,1100),(2160,1160),(2150,1200),(2120,1278)]),
 (1, [(2693,717),(2703,901),(2714,1024),(2729,1205)]),
 (1, [(3231,451),(3210,573),(3185,717),(3174,819),(3205,952),(3226,1044),(3261,1157),(3272,1239)]),
 (1, [(3174,707),(2939,717),(2765,763),(2652,788),(2509,891),(2447,983)]),
 (1, [(1100,890),(1040,985),(1020,1020),(1000,1090),(985,1140),(975,1190)]),
]
def go(a, b):
    m = 14; x0, x1 = max(0, min(a[0], b[0]) - m), min(4095, max(a[0], b[0]) + m); y0, y1 = max(0, min(a[1], b[1]) - m), min(1279, max(a[1], b[1]) + m)
    best = {a: 0.}; prev = {}; q = [(0., a)]
    while q:
        d, p = heapq.heappop(q)
        if p == b: break
        if d > best[p]: continue
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                n = (p[0] + dx, p[1] + dy)
                if (dx or dy) and x0 <= n[0] <= x1 and y0 <= n[1] <= y1:
                    e = d + np.hypot(dx, dy) * (cost[n[1], n[0]] + cost[p[1], p[0]]) / 2
                    if e < best.get(n, 1e9): best[n] = e; prev[n] = p; heapq.heappush(q, (e, n))
    o = [b]
    while o[-1] != a: o.append(prev[o[-1]])
    return o[::-1]
def snap(p): # onto the cheapest dot near by
    x, y = p; return min(((x + i, y + j) for i in range(-3, 4) for j in range(-3, 4) if 0 <= x + i < 4096 and 0 <= y + j < 1280), key=lambda q: cost[q[1], q[0]] + .05 * np.hypot(q[0] - x, q[1] - y))
def rdp(P, e):
    d = P[-1] - P[0]; n = np.hypot(*d); k = np.abs(d[0] * (P[:, 1] - P[0, 1]) - d[1] * (P[:, 0] - P[0, 0])) / max(n, 1e-6); i = int(k.argmax())
    return [P[0], P[-1]] if k[i] < e else rdp(P[:i + 1], e)[:-1] + rdp(P[i:], e)
out = []
for kind, pts in R:
    pts = [snap(p) for p in pts]; path = [pts[0]]
    for a, b in zip(pts, pts[1:]): path += go(a, b)[1:]
    P = np.array(path, float); P = np.stack([gaussian_filter1d(P[:, i], 9, mode='nearest') for i in (0, 1)], 1)
    Q = np.array(rdp(P, .22)); out.append({'k': kind, 'p': [[round((x + .5) * 12.5), round(8000 - (y + .5) * 12.5)] for x, y in Q]})
json.dump(out, open('v2/public/land/roads.json', 'w'), separators=(',', ':')); print([(len(o['p'])) for o in out])
if len(sys.argv) > 1:
    from PIL import ImageDraw
    im = Image.open('v2/public/land/way.webp').convert('RGB'); im = im.resize((im.width * 2, im.height * 2)); d = ImageDraw.Draw(im)
    for o in out: d.line([(s / 12.5 * 2, (8000 - t) / 12.5 * 2) for s, t in o['p']], fill='red')
    im.crop((1300, 1100, 2800, 2560)).save(sys.argv[1] + '1.png'); im.crop((2700, 1500, 4700, 2560)).save(sys.argv[1] + '2.png'); im.crop((4200, 0, 6600, 2560)).resize((1200, 1280)).save(sys.argv[1] + '3.png')
