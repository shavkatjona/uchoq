"""Karshi, the city west of the field: its avenues, blocks of flats, shop fronts and halls, read off Sentinel-2 at 10 m. Needs geo/q.npy (see band()); run it after square.py and roads.py.
Writes city.bin (int16: x, z, turn in 1/100 rad, length, width, height in 1/4 m, kind, red, green, blue of the roof, linear in thousandths) and adds the avenues to roads.json (kind 3).
Places, lengths and roofs are the picture's, as far as 10 m tell them; heights, walls and windows are judgement."""
import os, sys, json, heapq; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter, gaussian_filter1d, label, find_objects, maximum_filter
from scipy.signal import fftconvolve
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/land'); X0, Z0, M, N = -17000, -6500, 5., 2000
def band(b): # how geo/q.npy was made: np.stack([band(b) for b in ("B04", "B03", "B02", "B08")])
    import rasterio, sat
    from rasterio.vrt import WarpedVRT
    from rasterio.transform import from_bounds
    from rasterio.enums import Resampling
    out = None
    for s in ["S2C_41SQD_20260411_0_L2A", "S2C_41SQC_20260411_0_L2A"]:
        t, d = s.split('_')[1], s.split('_')[2]
        with rasterio.open(f"{sat.B}sentinel-s2-l2a-cogs/{t[:2]}/{t[2]}/{t[3:]}/{d[:4]}/{int(d[4:6])}/{s}/{b}.tif") as f, WarpedVRT(f, crs=sat.CRS, transform=from_bounds(X0, -Z0 - N * M, X0 + N * M, -Z0, N, N), width=N, height=N, resampling=Resampling.cubic, src_nodata=0, nodata=0) as v: a = v.read(1)
        out = a if out is None else np.where(out == 0, a, out)
    return out
r = np.load('geo/q.npy').astype(np.float32); lin = np.clip(r[:3] / 10000 * 1.35, 0, 1); l = lin.mean(0); nd = (r[3] - r[0]) / (r[3] + r[0] + 1)
A = lambda *p: [(-13200 + x * 2.5, -2600 + y * 2.5) for x, y in p] # places read off a picture of the middle, 2.5 m to the dot
B = lambda *p: [(-15500 + x * 5., -5000 + y * 5.) for x, y in p] # and off one of the whole city, 5 m
dot = lambda p: (int((p[0] - X0) / M), int((p[1] - Z0) / M))
def area(L):
    im = Image.new('1', (N, N)); d = ImageDraw.Draw(im)
    for p in L: d.polygon([dot(q) for q in p], fill=1)
    return np.asarray(im)
# ---- avenues
WAYS = [A((0, 1115), (150, 1010), (300, 915), (440, 825), (560, 785), (670, 780), (885, 815), (1050, 840), (1330, 885), (1500, 912), (1735, 945)), A((470, 0), (460, 110), (440, 250), (405, 390), (408, 500), (420, 650), (438, 825), (460, 960), (490, 1100), (545, 1230), (615, 1310), (640, 1480)),
    A((895, 0), (915, 100), (950, 220), (980, 330), (970, 420), (935, 510), (910, 660), (885, 815), (860, 1000), (838, 1145)), A((838, 1145), (700, 1240), (615, 1310), (480, 1400), (330, 1505)), A((838, 1145), (1000, 1160), (1290, 1185), (1420, 1180), (1600, 1150), (1720, 1125), (1915, 1095)),
    A((1410, 105), (1425, 200), (1405, 330), (1390, 480), (1370, 640), (1345, 780), (1330, 885), (1310, 1040), (1290, 1185), (1280, 1300), (1265, 1420)), A((1690, 0), (1710, 150), (1725, 300), (1725, 450), (1730, 650), (1735, 800), (1735, 945), (1720, 1125), (1715, 1260)),
    A((0, 468), (130, 445), (270, 420), (400, 395), (480, 415), (600, 435), (800, 440), (935, 475)), A((460, 110), (620, 115), (780, 115), (915, 100), (1040, 50), (1100, 10)), A((1180, 160), (1290, 120), (1410, 105), (1560, 80), (1690, 55)),
    B((1110, 0), (1110, 80), (1075, 155), (1020, 220), (985, 300), (950, 370), (920, 450), (915, 520)), B((1075, 155), (1160, 215), (1280, 300), (1400, 350), (1495, 390)), B((1250, 0), (1265, 130), (1280, 300), (1295, 420), (1315, 560)), B((1020, 160), (890, 265), (780, 345), (560, 400), (330, 425), (205, 440)), B((915, 520), (1040, 455), (1180, 380), (1280, 310)),
    B((445, 1040), (330, 1065), (180, 1085), (0, 1105)), B((765, 1140), (800, 1230), (880, 1320), (960, 1400))]
sat_ = (lin.max(0) - lin.min(0)) / (l + .02); blur = gaussian_filter(l, 1.); cost = .2 + np.clip(sat_ * 2.2, 0, 1.4) + np.clip(np.abs(blur - .165) * 9, 0, 1.2) + np.clip(nd * 2.5, 0, 1.)
def go(a, b):
    m = 16; x0, x1 = max(0, min(a[0], b[0]) - m), min(N - 1, max(a[0], b[0]) + m); y0, y1 = max(0, min(a[1], b[1]) - m), min(N - 1, max(a[1], b[1]) + m); best = {a: 0.}; prev = {}; q = [(0., a)]
    while q:
        d, p = heapq.heappop(q)
        if p == b: break
        if d > best[p]: continue
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1), (2, 1), (1, 2), (-2, 1), (-1, 2), (2, -1), (1, -2), (-2, -1), (-1, -2)):
            n = (p[0] + dx, p[1] + dy)
            if x0 <= n[0] <= x1 and y0 <= n[1] <= y1:
                e = d + np.hypot(dx, dy) * (cost[n[1], n[0]] + cost[p[1], p[0]]) / 2
                if e < best.get(n, 1e9): best[n] = e; prev[n] = p; heapq.heappush(q, (e, n))
    o = [b]
    while o[-1] != a: o.append(prev[o[-1]])
    return o[::-1]
C, S = .95053 / np.hypot(.95053, .31066), .31066 / np.hypot(.95053, .31066); roads = [q for q in json.load(open(f'{D}/roads.json')) if q['k'] != 3]; paths = []
for w in WAYS:
    P = [dot(w[0])]
    for p in w[1:]: P += go(P[-1], dot(p))[1:]
    P = np.array(P, float); e = np.pad(P, ((6, 6), (0, 0)), 'reflect', reflect_type='odd'); P = np.stack([gaussian_filter1d(e[:, i], 3.) for i in (0, 1)], 1)[6:-6]; P = P[np.r_[0:len(P) - 1:6, len(P) - 1]]; W = np.stack([X0 + (P[:, 0] + .5) * M, Z0 + (P[:, 1] + .5) * M], 1); paths.append(W)
    roads.append({'k': 3, 'p': [[int(round(x * C - z * S)), int(round(-x * S - z * C))] for x, z in W]})
im = Image.new('1', (N, N)); d = ImageDraw.Draw(im)
for W in paths: d.line([dot(p) for p in W], fill=1, width=5)
street = np.asarray(im)
# ---- blocks of flats: long light roofs, darker on both sides
FLATS = [A((470, 850), (860, 830), (835, 1130), (640, 1250), (560, 1200), (500, 1060)), A((890, 840), (1310, 900), (1285, 1170), (860, 1135)), A((560, 225), (930, 230), (950, 400), (640, 420)), A((1000, 560), (1365, 540), (1325, 860), (910, 790), (930, 600)), A((300, 900), (440, 860), (470, 1060), (510, 1180), (280, 1160), (290, 1000)), A((1335, 920), (1720, 965), (1700, 1110), (1310, 1160)), A((690, 690), (880, 690), (880, 790), (690, 760)), A((265, 500), (390, 500), (400, 720), (180, 700), (180, 540)), A((20, 780), (150, 780), (160, 950), (30, 950)), A((1210, 420), (1380, 430), (1365, 540), (1180, 540))]
OPEN = [A((440, 480), (880, 480), (880, 690), (690, 760), (440, 760)), A((1400, 680), (1560, 690), (1725, 780), (1725, 930), (1360, 870))] # the park, the stadium: no yards
flat = area(FLATS); free = area(OPEN); lot = []; used = street.copy()
def kernel(L, W, a, side):
    n = 23; y, x = np.mgrid[-n:n + 1, -n:n + 1] * M; u = x * np.cos(a) + y * np.sin(a); v = -x * np.sin(a) + y * np.cos(a); s = lambda q, h: np.clip((h - np.abs(q)) / M + .5, 0, 1); k = s(u, L / 2) * s(v, W / 2); o = s(u, L / 2) * s(np.abs(v) - W / 2 - side / 2 - 2, side / 2); return k / k.sum() - o / o.sum()
jj, ii = np.nonzero(flat); j0, j1, i0, i1 = jj.min() - 30, jj.max() + 30, ii.min() - 30, ii.max() + 30; box = (slice(j0, j1), slice(i0, i1)); lum = np.sqrt(l)[box]; best = []
F = {(L, i): fftconvolve(lum, kernel(L, 13, i * np.pi / 18, 9)[::-1, ::-1], 'same') * (L / 52) ** .35 for L in (38, 52, 68) for i in range(18)}
turn = sum(np.maximum(F[52, i], 0) ** 4 * np.exp(4j * i * np.pi / 18) for i in range(18)); turn = np.angle(gaussian_filter(turn.real, 22) + 1j * gaussian_filter(turn.imag, 22)) # blocks of one quarter stand along the same two directions
for (L, i), f in F.items():
    f = f * (.72 + .28 * np.cos(4 * i * np.pi / 18 - turn)); f[~flat[box]] = 0; y, x = np.nonzero((f > .05) & (f == maximum_filter(f, 3))); v = f[y, x]; best += list(zip(v, x + i0, y + j0, np.full(len(x), L), np.full(len(x), i * np.pi / 18)))
best.sort(key=lambda q: -q[0])
def cells(x, z, a, L, W): # dots of the picture under a rectangle
    u, v = np.meshgrid(np.arange(-L / 2, L / 2 + .1, 3.5), np.arange(-W / 2, W / 2 + .1, 3.5)); i = ((x + u * np.cos(a) - v * np.sin(a) - X0) / M).astype(int); j = ((z + u * np.sin(a) + v * np.cos(a) - Z0) / M).astype(int); return np.clip(j, 0, N - 1), np.clip(i, 0, N - 1)
def put(x, z, a, L, W, h, kind, room=5):
    j, i = cells(x, z, a, L + room, W + room)
    if used[j, i].mean() > .04: return False
    j, i = cells(x, z, a, L, W); used[j, i] = True; c = np.median(lin[:, j, i].reshape(3, -1), 1); lot.append((x, z, a * 100, L * 4, W * 4, h * 4, kind, *(c * 1000))); return True
rng = np.random.default_rng(5); at = lambda x, y: (X0 + (x + .5) * M, Z0 + (y + .5) * M)
# ---- painted roofs along the avenues and halls: single spots of one colour
red = lin[0] / (lin[1] + .01) > 1.45; blue = lin[2] / (lin[0] + .01) > 1.25; white = l > .36
for mask, kind, least in ((red & (l > .07), 1, 18), (blue & (l > .07), 1, 18), (white, 2, 30)):
    g, n = label(mask, np.ones((3, 3)))
    for k, sl in enumerate(find_objects(g)):
        y, x = np.nonzero(g[sl] == k + 1)
        if len(x) < least: continue
        x = x + sl[1].start; y = y + sl[0].start; e, v = np.linalg.eigh(np.cov(np.stack([x, y])) + np.eye(2) * .05); L, W = np.sqrt(e[::-1] * 12) * M; a = np.arctan2(v[1, 1], v[0, 1]); cx, cz = at(x.mean(), y.mean())
        if len(x) * 25 < .5 * L * W or nd[y, x].mean() > .3: continue
        if kind == 1: W = min(max(W - 3, 9), 16)
        n_ = max(1, round(L / 70)) # a long front is a row of houses
        for q in range(n_): u = (q + .5) / n_ * L - L / 2; put(cx + u * np.cos(a), cz + u * np.sin(a), a, L / n_ - (3 if n_ > 1 else 0), W, (rng.choice([7, 10, 10, 13]) if kind == 1 else 8 + min(6, W / 12)), kind, 0)
m = len(lot)
for s, x, y, L, a in best: put(*at(x, y), a, L, 12.5, rng.choice([12.6, 15.4, 15.4, 15.4, 15.4, 27.]) if L < 60 else 15.4, 0, 18)
STADIUMS = [(-9387, -560, 105, 130), (-12019, -1261, 72, 122)]; PITCHES = [(-9356, -777, 78, 58)] # middle, half of its width, half of its length; world/city.ts builds the first two, the others are for training
lot = [o for o in lot if not any(abs(o[0] - x) < w and abs(o[1] - z) < h for x, z, w, h in STADIUMS)]; m = sum(o[6] > 0 for o in lot)
print('fronts and halls', m, 'flats', len(lot) - m, 'ways', len(WAYS), sum(np.hypot(*np.diff(w, axis=0).T).sum() for w in paths) // 1000, 'km')
np.round(np.array(lot)).astype('<i2').tofile(f'{D}/city.bin'); json.dump(roads, open(f'{D}/roads.json', 'w'), separators=(',', ':'))
# ---- no yards among the flats, in the park, at the stadium
I = Image.open(f'{D}/mid.webp'); q = np.asarray(I).copy(); no = (flat | free).reshape(400, 5, 400, 5).mean((1, 3)) > .5; i0, j0 = (X0 + 25600) // 25, (Z0 + 25600) // 25; w = q[j0:j0 + 400, i0:i0 + 400, 3]; w[no] = 255; Image.fromarray(q).save(f'{D}/mid.webp', quality=78, method=6, exact=True); print(os.path.getsize(f'{D}/mid.webp') // 1024, os.path.getsize(f'{D}/city.bin'), os.path.getsize(f'{D}/roads.json'))
# ---- the park and the stadiums keep the picture itself, and trees stand where it is darkest green; among the flats too
bx, by = dot((-13200 + 425 * 2.5, -2600 + 465 * 2.5)), dot((-13200 + 1745 * 2.5, -2600 + 945 * 2.5)); W = (slice(bx[1], by[1]), slice(bx[0], by[0])); soft = gaussian_filter(free.astype(np.float32), 1.6)[W]; soft = np.clip(soft * 2 - .6, 0, 1)
im = Image.fromarray(np.dstack([(np.clip(lin[:, W[0], W[1]].transpose(1, 2, 0), 0, 1) ** (1 / 2.2) * 255), soft * 255]).astype('u1'), 'RGBA'); im = im.resize((im.width * 2, im.height * 2), 3); im.save(f'{D}/heart.webp', quality=82, method=6, exact=True); print('heart', im.size, 'from', X0 + bx[0] * M, Z0 + bx[1] * M, 'to', X0 + by[0] * M, Z0 + by[1] * M, os.path.getsize(f'{D}/heart.webp') // 1024, 'KB')
R = np.random.default_rng(4); bare = np.zeros((N, N), bool)
for x, z, a, L, B_, *_ in lot: c = cells(x, z, a / 100, L / 4 + 7, B_ / 4 + 7); bare[c[1], c[0]] = True
for x, z, w, h in STADIUMS + PITCHES: i, j = dot((x, z)); bare[j - int(h / M) - 1:j + int(h / M) + 2, i - int(w / M) - 1:i + int(w / M) + 2] = True
park = free & ~bare & (nd > .42) & (l < .085); among = flat & ~bare & ~street & (nd > .34) & (l < .11); tree = []; seen = {}
c = np.argwhere(park | among); R.shuffle(c)
for j, i in c:
    for _ in range(2 if park[j, i] else 1):
        x, z = X0 + (i + R.random()) * M, Z0 + (j + R.random()) * M; k = (int(x // 7), int(z // 7)); gap = 6.5 if park[j, i] else 8.5
        if any((x - u) ** 2 + (z - v) ** 2 < gap * gap for a in (-1, 0, 1, 2, -2) for b in (-1, 0, 1, 2, -2) for u, v in seen.get((k[0] + a, k[1] + b), ())): continue
        seen.setdefault(k, []).append((x, z)); tree.append((x, z))
np.round(np.array(tree)).astype('<i2').tofile(f'{D}/groves.bin'); print('trees', len(tree), 'of them in the park', sum(park[int((z - Z0) / M), int((x - X0) / M)] for x, z in tree), 'light', np.percentile(l[free], (5, 25, 50, 75)))
if len(sys.argv) > 1:
    p = (np.sqrt(np.clip(lin, 0, 1)).transpose(1, 2, 0) * 255).astype('u1'); im = Image.fromarray(p).resize((N * 2, N * 2)); d = ImageDraw.Draw(im)
    for x, z, a, L, W, h, k, *_ in lot: a /= 100; c, s = np.cos(a), np.sin(a); d.polygon([(((x + u * L / 8 * c - v * W / 8 * s) - X0) / M * 2, ((z + u * L / 8 * s + v * W / 8 * c) - Z0) / M * 2) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))], outline=[(255, 255, 0), (0, 255, 255), (255, 0, 255)][int(k)])
    for x, z in tree: d.point(((x - X0) / M * 2, (z - Z0) / M * 2), fill=(120, 255, 0))
    for w in paths: d.line([((x - X0) / M * 2, (z - Z0) / M * 2) for x, z in w], fill=(0, 255, 0), width=2)
    im.crop((1520, 1560, 3440, 3080)).save(sys.argv[1]); im.resize((1600, 1600)).save(sys.argv[1].replace('.png', '-all.png'))
