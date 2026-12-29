"""Builds the fighter: python tools/build_jet.py public

Shape, panel lines, paint and dirt are all made here from numbers, so nobody else's licence is
involved. The proportions are those of a light single-engine fighter: 15 m long, 9.6 m span.
Writes jet.json (mesh with named moving parts), jet-color.webp, jet-normal.webp, jet-orm.webp.

Coordinates while building: s = metres behind the nose, x = right, y = up from the wing plane.
"""
import base64, json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter, zoom

OUT, SIZE, CG = sys.argv[1], 2048, 8.0
rnd = np.random.default_rng(7)

# Atlas: name -> x, y, w, h in pixels
R = dict(body=(4, 4, 2040, 500), wingT=(4, 512, 640, 520), wingB=(652, 512, 640, 520), stab=(1300, 512, 360, 270),
         finR=(4, 1040, 700, 330), finL=(712, 1040, 700, 330), intake=(4, 1378, 1300, 260), nozzle=(1420, 1040, 420, 330),
         ventral=(1668, 512, 260, 130), brake=(1668, 650, 150, 90), base=(1312, 1378, 730, 100), store=(1312, 1486, 730, 60),
         duct=(1312, 1554, 500, 84))
SW = ['white', 'rubber', 'steel', 'dark', 'frame', 'seat', 'helmet', 'suit', 'chrome', 'doorIn']
for i, n in enumerate(SW): R[n] = (4 + i * 72, 1650, 64, 64)

parts = {}   # name -> dict(v, n, uv, f lists, pivot, axis)


def part(name, pivot=(0, 0, 8.0), axis=(1, 0, 0)):
    return parts.setdefault(name, dict(v=[], n=[], uv=[], f=[], c=0, pivot=pivot, axis=axis))


def rect(name, u, v):
    x, y, w, h = R[name]
    return np.stack([(x + np.clip(u, 0, 1) * w) / SIZE, (y + np.clip(v, 0, 1) * h) / SIZE], -1)


def grid_normals(P):
    du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1)
    n = np.cross(du, dv)
    l = np.linalg.norm(n, axis=-1, keepdims=True)
    # Collapsed rows (the tip of the nose) borrow the neighbour's normal.
    bad = l[..., 0] < 1e-10
    n = n / np.maximum(l, 1e-12)
    if bad.any():
        for i in np.argwhere(bad): n[tuple(i)] = n[min(i[0] + 1, P.shape[0] - 1), i[1]]
    return n


def add(name, P, uv, N=None, flip=False, **kw):
    """Adds a grid of points (n, m, 3) in s, x, y order given as x, y, s."""
    p = part(name, **kw)
    N = grid_normals(P) if N is None else N
    if flip: N = -N
    n, m = P.shape[:2]
    i = np.arange(n * m).reshape(n, m)
    a, b, c, d = i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]
    f = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
    if flip: f = f[:, ::-1]
    v = P.reshape(-1, 3)
    area = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1)
    f = f[area > 1e-9]
    p['v'].append(v); p['n'].append(N.reshape(-1, 3)); p['uv'].append(uv.reshape(-1, 2)); p['f'].append(f + p['c'])
    p['c'] += n * m


def curve(table):
    t = np.array(table, float)
    return [PchipInterpolator(t[:, 0], t[:, k]) for k in range(1, t.shape[1])]


# ---------------------------------------------------------------- fuselage
# s, half width, top, bottom, middle, chine half width, chine edge, chine root, blend
A, TOP, BOT, MID, WID, EDGE, ROOT, BLEND = curve([
    (0.00, .012, -.108, -.132, -.12, .013, .000, .00, .001),
    (0.10, .050, -.070, -.172, -.12, .051, .000, .00, .001),
    (0.40, .145, .025, -.255, -.115, .146, .000, .00, .002),
    (0.90, .265, .155, -.345, -.10, .266, .000, .00, .004),
    (1.70, .405, .305, -.425, -.07, .406, .000, .00, .006),
    (2.60, .500, .425, -.460, -.04, .502, .000, .00, .008),
    (3.60, .560, .490, -.470, -.01, .575, .004, .01, .02),
    (4.30, .590, .520, -.465, .00, .690, .010, .04, .05),
    (5.20, .610, .550, -.460, .00, .860, .012, .09, .08),
    (6.10, .630, .590, -.460, .00, 1.000, .016, .13, .11),
    (6.90, .660, .610, -.470, .00, 1.085, .030, .15, .13),
    (8.50, .720, .610, -.520, .00, 1.120, .055, .16, .14),
    (10.0, .740, .570, -.590, .00, 1.130, .060, .15, .13),
    (11.5, .710, .540, -.620, -.02, 1.140, .055, .10, .10),
    (12.8, .660, .530, -.610, -.03, 1.140, .050, .05, .06),
    (13.60, .625, .535, -.605, -.04, 1.100, .045, .02, .03),
    (13.70, .620, .535, -.603, -.04, .640, .010, .00, .01),
    (13.90, .600, .530, -.600, -.035, .602, .000, .00, .004)])
SPINE_W, SPINE_T = curve([(4.9, .30, .30), (5.25, .335, .62), (5.55, .345, 1.06), (6.0, .345, 1.10), (7.0, .335, 1.03),
                          (8.5, .31, .92), (10.0, .27, .80), (11.5, .22, .68), (13.0, .16, .50), (13.9, .1, .3)])


def smax(a, b, k): h = np.clip(.5 + .5 * (a - b) / k, 0, 1); return b + (a - b) * h + k * h * (1 - h)


def hump(x, w, top, mid, n=2.25):
    q = np.clip(x / w, 0, 1)
    return np.where(x < w, mid + (top - mid) * (1 - q ** n) ** (1 / n), mid - 6 * (x - w))


def section(s, m):
    w = float(WID(s)); x = w * np.sin(np.linspace(0, np.pi / 2, 900)); k = max(float(BLEND(s)), .001)
    mid = float(MID(s)); ch = float(EDGE(s)) + float(ROOT(s)) * (1 - x / w) ** 1.4
    t = smax(hump(x, float(A(s)), float(TOP(s)), mid), mid + ch, k)
    if s > 4.9: t = smax(t, hump(x, float(SPINE_W(s)), float(SPINE_T(s)), .2, 2.1), .09)
    b = -smax(-(2 * mid - hump(x, float(A(s)), 2 * mid - float(BOT(s)), mid, 2.5)), -(mid - ch), k)
    out = []
    for y in (t, b):
        d = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]
        # More points where the surface bends.
        q = np.interp(np.linspace(0, 1, m), d / d[-1], np.arange(len(x)))
        out.append(np.stack([np.interp(q, np.arange(len(x)), x), np.interp(q, np.arange(len(x)), y)], -1))
    return out


ST = np.unique(np.r_[0, .03, .1, .2, np.linspace(.4, 13.5, 74), 13.58, 13.62, 13.66, 13.7, 13.8, 13.9, 5.35, 5.45])
M = 26
sec = [section(s, M) for s in ST]
half = []
for k in (0, 1):
    P = np.array([[(x, y, s) for x, y in sc[k]] for s, sc in zip(ST, sec)])
    half.append((P, grid_normals(P) * (1 if k == 0 else -1)))
for k in (0, 1):
    n = half[k][1]
    n[:, 0, 0] = 0; n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    if n[40, 5, 1] * (1 if k == 0 else -1) < 0: n *= -1
tn, bn = half[0][1][:, -1], half[1][1][:, -1]
soft = np.sum(tn * bn, -1) > .1
avg = tn + bn; avg /= np.maximum(np.linalg.norm(avg, axis=-1, keepdims=True), 1e-9)
tn[soft] = avg[soft]; bn[soft] = avg[soft]
v = np.linspace(0, .5, M)
for k in (0, 1):
    P, N = half[k]
    uv = rect('body', np.repeat(ST[:, None] / 14, M, 1), np.repeat((v if k == 0 else 1 - v)[None], len(ST), 0))
    p0 = grid_normals(P)[40, 5, 1]
    want_up = k == 0
    fl = (p0 > 0) != want_up
    add('body', P, uv, -N if fl else N, flip=fl)


# ---------------------------------------------------------------- round lofts
def ring(stations, m, n=2.0, start=-90, end=90):
    """stations: s, half width, half height, centre y. Right half, from bottom to top."""
    a = np.radians(np.linspace(start, end, m)); c, sn = np.cos(a), np.sin(a)
    P = []
    for st in stations:
        s, w, h, y = st[:4]; e = st[4] if len(st) > 4 else n
        P.append(np.stack([np.abs(c) ** (2 / e) * w, y + np.sign(sn) * np.abs(sn) ** (2 / e) * h, np.full(m, s)], -1))
    return np.array(P)


def loft(name, chart, stations, m=20, steps=4, span=None, inward=False, shear=0, **kw):
    t = np.array(stations, float); q = np.arange(len(t))
    f = PchipInterpolator(q, t); fine = f(np.linspace(0, len(t) - 1, (len(t) - 1) * steps + 1))
    P = ring(fine, m)
    if shear:
        fade = np.clip(1 - (P[..., 2] - fine[0, 0]) / 1.2, 0, 1)
        P[..., 2] += shear * (P[:, :, 1] - fine[:, 3:4]) * fade
    s0, s1 = span or (fine[:, 0].min(), fine[:, 0].max())
    u = (P[..., 2] - s0) / (s1 - s0) if s1 > s0 else np.zeros(P.shape[:2])
    uv = rect(chart, u, np.repeat(np.linspace(1, 0, m)[None], len(P), 0))
    N = grid_normals(P)
    mid = len(P) // 2
    out = np.sum(N[mid, m // 2] * [1, 0, 0]) > 0
    N[:, 0, 0] = N[:, -1, 0] = 0; N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
    add(name, P, uv, N, flip=(out == inward), **kw)


# Air intake: a thin lip under the cockpit, its duct, and the belly behind it.
loft('body', 'intake', [(4.40, .700, .285, -.800, 2.7), (4.46, .735, .315, -.800, 2.7), (5.2, .765, .345, -.785, 2.8), (6.5, .780, .395, -.735, 2.8),
                        (8.2, .760, .430, -.640, 2.6), (10.0, .690, .400, -.500, 2.4), (11.6, .55, .30, -.36, 2.2), (12.6, .40, .18, -.28, 2)], 24, 5,
     span=(4.2, 12.7), shear=-.55)
loft('body', 'duct', [(4.40, .700, .285, -.800, 2.7), (4.55, .665, .255, -.800, 2.6), (5.4, .60, .27, -.77, 2.4), (6.6, .44, .30, -.70, 2), (6.62, .01, .01, -.70, 2)], 24, 3,
     span=(4.2, 6.7), inward=True, shear=-.55)
# Splitter between fuselage and intake
loft('body', 'dark', [(4.75, .30, .16, -.50), (5.4, .36, .2, -.5), (6.5, .36, .2, -.5)], 8, 1)
# Housing at the foot of the fin
loft('body', 'base', [(9.6, .02, .03, .80), (10.4, .11, .17, .74), (11.6, .15, .26, .68), (13.0, .15, .29, .68), (14.1, .13, .25, .70), (14.35, .08, .16, .71), (14.38, .01, .01, .71)], 14, 4, span=(9.6, 14.4))
# Pitot on the nose
loft('body', 'steel', [(-.62, .004, .004, -.12), (-.6, .009, .009, -.12), (-.25, .012, .012, -.12), (.04, .022, .022, -.12)], 6, 1)


# ---------------------------------------------------------------- wings, tails, fin
def thick(c, t): return 5 * t * (.2969 * np.sqrt(c) - .126 * c - .3516 * c ** 2 + .2843 * c ** 3 - .1015 * c ** 4) + .0012


def blade(name, plan, chart, t, s0, s1, c0, c1, place, ns=10, nc=14, camber=0.0, nose=True, two=None, **kw):
    """One closed piece of an aerofoil. plan(s) -> leading edge, chord; place(span, s, y) -> xyz."""
    sp = np.linspace(s0, s1, ns)
    q = np.linspace(0, 1, nc)
    c = c0 + (c1 - c0) * (q ** 2 if c0 == 0 else q)
    le, ch = plan(sp)
    S = le[:, None] + c[None] * ch[:, None]
    X = np.repeat(sp[:, None], nc, 1)
    H = thick(c, t)[None] * ch[:, None]
    C = camber * 4 * c * (1 - c) * ch[:, None]
    charts = two or (chart, chart)
    faces = []
    for sign, name2 in ((1, charts[0]), (-1, charts[1])):
        P = place(X, S, C + sign * H)
        uv = rect(name2, *CHART[chart](S, X))
        N = grid_normals(P)
        up = place(X * 0, S * 0, np.ones_like(S)) - place(X * 0, S * 0, np.zeros_like(S))
        good = np.sum(N * up, -1).mean() * sign > 0
        add(name, P, uv, flip=not good, **kw)
        faces.append(P)
    T, B = faces
    centre = (T.mean((0, 1)) + B.mean((0, 1))) / 2
    walls = [(T[0], B[0]), (T[-1], B[-1]), (T[:, -1], B[:, -1])] + ([(T[:, 0], B[:, 0])] if c0 > 0 else [])
    for a, b in walls:
        W = np.stack([a, b]); n = np.cross(a[-1] - a[0], b[len(b) // 2] - a[len(a) // 2]); l = np.linalg.norm(n)
        if l < 1e-9: continue
        n /= l
        if np.dot(n, W.mean((0, 1)) - centre) < 0: n = -n
        g = grid_normals(W).mean((0, 1))
        add(name, W, rect('frame', np.full(W.shape[:2], .5), np.full(W.shape[:2], .5)), np.broadcast_to(n, W.shape).copy() * (1 if np.dot(g, n) > 0 else -1), flip=np.dot(g, n) < 0, **kw)


CHART = dict(wingT=lambda s, x: ((s - 6.35) / 4.5, (x - .95) / 3.75), stab=lambda s, x: ((s - 11.9) / 2.8, (x - 1.0) / 2.0),
             finR=lambda s, y: ((s - 8.8) / 5.6, 1 - (y - .55) / 2.65), ventral=lambda s, y: ((s - 10.8) / 1.8, y / .65))
flat = lambda x, s, y: np.stack([x, y, s], -1)
wing = lambda x: (6.55 + (x - 1.05) * .839, 10.76 - (6.55 + (x - 1.05) * .839))
W = dict(plan=wing, chart='wingT', two=('wingT', 'wingB'), t=.042, place=flat, camber=.008)
TIP, FL0, FL1, HL = 4.62, 1.18, 3.45, .79
hinge = lambda x, c: np.array([x, 0, wing(x)[0] + c * wing(x)[1]])


def axis(a, b): d = b - a; return tuple(d / np.linalg.norm(d))


blade('body', s0=.95, s1=FL0, c0=0, c1=1, ns=3, nc=20, **W)
blade('body', s0=FL0, s1=FL1, c0=.14, c1=HL, ns=10, nc=12, **W)
blade('body', s0=FL1, s1=TIP, c0=.14, c1=1, ns=6, nc=14, **W)
blade('slatR', s0=FL0 + .01, s1=TIP, c0=0, c1=.137, ns=12, nc=8, pivot=tuple(hinge(FL0, .14)), axis=axis(hinge(FL0, .14), hinge(TIP, .14)), **W)
blade('flapR', s0=FL0 + .01, s1=FL1 - .01, c0=HL + .004, c1=1, ns=8, nc=5, pivot=tuple(hinge(FL0, HL)), axis=axis(hinge(FL0, HL), hinge(FL1, HL)), **W)

AN = np.radians(-9)
tail = lambda x, s, y: np.stack([1.12 + (x - 1.12) * np.cos(AN) - y * np.sin(AN), (x - 1.12) * np.sin(AN) + y * np.cos(AN) - .02, s], -1)


def stab(x):
    le = 12.05 + (x - 1.12) * .839; te = np.where(x > 2.62, 14.42 - (x - 2.62) * .85, 14.32 + (x - 1.12) * .067)
    return le, te - le


blade('stabR', stab, 'stab', .035, 1.16, 2.9, 0, 1, tail, 12, 14, pivot=(1.12, -.02, 13.45), axis=tuple(np.array([np.cos(AN), np.sin(AN), 0])))


def fin(y):
    le = 10.05 + (y - .75) * 1.09; te = 13.62 + (y - .75) * .17
    return le, te - le


up = lambda y, s, x: np.stack([x, y, s], -1)
F = dict(plan=fin, chart='finR', two=('finR', 'finL'), t=.045, place=up)
rud = lambda y: np.array([0, y, fin(y)[0] + .74 * fin(y)[1]])
# Fillet in front of the fin
blade('fin', lambda y: (9.0 + (y - .7) * 3.6, 1.9 - (y - .7) * 2.4), 'finR', .05, .7, 1.12, 0, 1, up, 4, 8, two=('finR', 'finL'))
blade('fin', s0=.6, s1=.98, c0=0, c1=1, ns=4, nc=16, **F)
blade('fin', s0=.98, s1=2.72, c0=0, c1=.735, ns=9, nc=14, **F)
blade('fin', s0=2.72, s1=3.12, c0=0, c1=1, ns=4, nc=16, **F)
blade('rudder', s0=.99, s1=2.71, c0=.742, c1=1, ns=6, nc=4, pivot=tuple(rud(.98)), axis=axis(rud(.98), rud(2.72)), **F)
SP = np.radians(17)
blade('body', lambda h: (10.95 + h * .55, 1.45 - h * .75), 'ventral', .04, 0, .6, 0, 1,
      lambda h, s, y: np.stack([.40 + h * np.sin(SP) + y * np.cos(SP), -.50 - h * np.cos(SP) + y * np.sin(SP), s], -1), 5, 8)

# Air brake: two leaves on each side of the tail pipe
for k, sg in (('U', 1), ('D', -1)):
    x, s = np.meshgrid(np.linspace(.70, 1.09, 5), np.linspace(12.72, 13.58, 6)); y0 = -.035
    top = np.stack([x, y0 + sg * (.075 + .02 * (1.09 - x) + 0 * s), s], -1); low = top - [0, sg * .035, 0]
    uv = rect('brake', (s - 12.72) / .86, (x - .7) / .39)
    add(f'brake{k}R', top, uv, flip=(grid_normals(top)[2, 2, 1] * sg < 0), pivot=(0, y0 + sg * .07, 12.72), axis=(1, 0, 0))
    add(f'brake{k}R', low, rect('doorIn', (s - 12.72) / .86, x * 0 + .5), flip=(grid_normals(low)[2, 2, 1] * sg > 0))

# ---------------------------------------------------------------- nozzle (scaled by the engine)
petals = 15 * 2 * 4   # points round half the pipe
a = np.radians(np.linspace(-90, 90, petals + 1)); zig = np.abs(((np.arange(petals + 1) / 4) % 2) - 1)
def pipe(st, name, flip):
    P = np.array([np.stack([np.cos(a) * (r - g * zig), -.035 + np.sin(a) * (r - g * zig), np.full(len(a), s)], -1) for s, r, g in st])
    L = np.linspace(0, 1, len(st))[:, None].repeat(len(a), 1)
    add('nozzle', P, rect(name, L, np.linspace(0, 1, len(a))[None].repeat(len(st), 0)), flip=(np.sum(grid_normals(P)[1, petals // 2] * [1, 0, 0]) > 0) == flip, pivot=(0, -.035, 13.8))
pipe([(13.72, .585, 0), (13.9, .592, .003), (14.15, .582, .008), (14.45, .548, .012), (14.72, .505, .014), (14.88, .472, .014)], 'nozzle', False)
pipe([(14.88, .472, .014), (14.87, .455, .014), (14.5, .47, .010), (14.1, .43, .004), (13.3, .50, 0)], 'dark', True)

# ---------------------------------------------------------------- small round things
def rod(name, chart, p0, p1, r0, r1=None, m=10, cap=True, **kw):
    p0, p1 = np.array(p0, float), np.array(p1, float); d = p1 - p0; L = np.linalg.norm(d); d /= L
    u = np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); w = np.cross(d, u)
    a = np.linspace(0, 2 * np.pi, m + 1); r1 = r0 if r1 is None else r1
    prof = ([(0, 0), (0, r0), (L, r1), (L, 0)] if cap else [(0, r0), (L, r1)])
    C = np.cos(a)[:, None] * u + np.sin(a)[:, None] * w
    for (l0, q0), (l1, q1) in zip(prof, prof[1:]):
        P = np.stack([p0 + d * l0 + C * q0, p0 + d * l1 + C * q1])
        N = grid_normals(P); ref = C if l1 > l0 else np.broadcast_to(d * (-1 if l0 == 0 else 1), C.shape)
        if l1 == l0: N = np.broadcast_to(ref, P.shape).copy()
        g = grid_normals(P[:, :2] + 0)[:, 0].sum(0); fl = np.dot(np.cross(P[1, 0] - P[0, 0] if l1 > l0 else (P[1, 0] - P[0, 0]), P[int(q0 < q1), 1] - P[int(q0 < q1), 0]), ref[0]) < 0
        N = N if np.sum(N[0, 0] * ref[0]) > 0 else -N
        add(name, P, rect(chart, np.array([[l0 / L], [l1 / L]]).repeat(m + 1, 1), (a / 2 / np.pi)[None].repeat(2, 0)), -N if fl else N, flip=fl, **kw)


def plate(name, chart, pts, t, **kw):
    """A thin flat quad from four corners."""
    p = np.array(pts, float); n = np.cross(p[1] - p[0], p[3] - p[0]); n /= np.linalg.norm(n)
    for sg in (1, -1):
        P = np.array([[p[0], p[3]], [p[1], p[2]]]) + n * t * sg / 2
        u, w = np.meshgrid([.05, .95], [.05, .95], indexing='ij')
        N = np.broadcast_to(n * sg, P.shape).copy(); fl = sg < 0
        add(name, P, rect(chart, u, w), -N if fl else N, flip=fl, **kw)


# Wing tip launcher with a slim training round
rod('body', 'frame', (4.66, 0, 9.05), (4.66, 0, 11.05), .045, m=6)
for l0, l1, r0, r1 in ((8.55, 8.72, .004, .045), (8.72, 8.9, .045, .064), (8.9, 11.3, .064, .064), (11.3, 11.38, .064, .05)):
    rod('body', 'store', (4.79, 0, l0), (4.79, 0, l1), r0, r1, 10, cap=l0 > 11)
for q in np.radians([45, 135, 225, 315]):
    d = np.array([np.cos(q), np.sin(q), 0])
    for s0, s1, h, sw in ((8.98, 9.22, .22, .16), (10.75, 11.28, .27, .3)):
        b = np.array([4.79, 0, 0])
        plate('body', 'frame', [b + d * .05 + [0, 0, s0], b + d * .05 + [0, 0, s1], b + d * h + [0, 0, s1], b + d * h + [0, 0, s0 + sw]], .012)
# Blade aerials
plate('body', 'frame', [(0, 1.04, 6.9), (0, 1.0, 7.35), (0, 1.26, 7.4), (0, 1.26, 7.2)], .03)
plate('body', 'frame', [(0, -1.12, 5.6), (0, -1.12, 6.0), (0, -1.33, 6.03), (0, -1.33, 5.85)], .03)

# Landing gear. Ground is at y = -2 with the legs at full length.
def wheel(name, x, s, r, w, **kw):
    for x0, x1, q0, q1 in ((-w, -w * .7, .80, .95), (-w * .7, -w * .35, .95, 1), (-w * .35, w * .35, 1, 1), (w * .35, w * .7, 1, .95), (w * .7, w, .95, .80)):
        rod(name, 'rubber', (x + x0, -2 + r, s), (x + x1, -2 + r, s), r * q0, r * q1, 22, cap=False, **kw)
    rod(name, 'rubber', (x - w * .97, -2 + r, s), (x + w * .97, -2 + r, s), r * .82, m=22, **kw)
    rod(name, 'white', (x - w * 1.04, -2 + r, s), (x + w * 1.04, -2 + r, s), r * .56, m=18, **kw)
    rod(name, 'steel', (x - w * 1.2, -2 + r, s), (x + w * 1.2, -2 + r, s), r * .2, m=8, **kw)
N0 = dict(pivot=(0, -1.0, 6.35), axis=(1, 0, 0))
rod('gearN', 'white', (0, -1.0, 6.35), (0, -1.45, 6.2), .062, **N0)
rod('gearN', 'chrome', (0, -1.45, 6.2), (0, -1.66, 6.13), .04)
rod('gearN', 'white', (0, -1.25, 6.27), (0, -1.05, 6.95), .03)
rod('gearN', 'white', (-.11, -1.5, 6.18), (.11, -1.5, 6.18), .04)
for x in (-.13, .13): rod('gearN', 'white', (x, -1.48, 6.18), (x, -1.74, 6.1), .025, m=8)
wheel('gearN', 0, 6.1, .255, .08)
rod('gearN', 'steel', (0, -1.22, 6.17), (0, -1.22, 6.08), .075, .085, m=14)
M0 = dict(pivot=(.55, -.92, 9.55), axis=(0, 0, 1))
rod('gearR', 'white', (.55, -.92, 9.55), (1.08, -1.60, 9.62), .068, **M0)
rod('gearR', 'chrome', (.70, -.80, 9.15), (1.05, -1.52, 9.58), .036)
rod('gearR', 'white', (.35, -.98, 9.9), (.98, -1.52, 9.66), .036)
wheel('gearR', 1.18, 9.62, .345, .11)
# Doors: hinged along the belly
plate('doorNR', 'intake', [(.22, -1.05, 5.75), (.22, -1.05, 7.2), (.27, -1.42, 7.1), (.27, -1.42, 5.85)], .025, pivot=(.22, -1.05, 6.5), axis=(0, 0, 1))
plate('doorR', 'intake', [(.72, -.72, 8.75), (.72, -.68, 10.3), (1.0, -1.05, 10.25), (1.0, -1.08, 8.85)], .025, pivot=(.72, -.7, 9.5), axis=(0, 0, 1))

# ---------------------------------------------------------------- cockpit
loft('glass', 'frame', [(2.32, .03, .04, .40), (2.55, .17, .22, .40), (3.05, .335, .55, .40), (3.65, .425, .82, .40), (4.25, .455, .93, .40), (4.85, .445, .91, .40), (5.45, .395, .80, .40), (6.02, .352, .705, .40)], 26, 5)
for s0, w, h in ((4.93, .4485, .908),):
    P = ring([(s0, w + .0, h, .40), (s0 + .005, w + .012, h + .012, .40), (s0 + .075, w + .010, h + .010, .40), (s0 + .08, w - .003, h - .003, .40)], 20, start=0)
    add('body', P, rect('frame', np.full(P.shape[:2], .5), np.full(P.shape[:2], .5)), flip=grid_normals(P)[1, 3, 0] < 0)
rod('body', 'seat', (0, .45, 5.0), (0, 1.02, 5.12), .19, .17, 8)
rod('body', 'seat', (0, .98, 5.06), (0, 1.17, 5.10), .15, .11, 8)
rod('body', 'suit', (0, .40, 4.72), (0, .78, 4.80), .23, .17, 12)
rod('body', 'suit', (.21, .72, 4.76), (.30, .42, 4.45), .075, .06, 8)
rod('body', 'dark', (0, .42, 3.35), (0, .66, 3.55), .30, .22, 10)
th, ph = np.meshgrid(np.linspace(0, np.pi, 12), np.linspace(0, np.pi, 12), indexing='ij')
P = np.stack([.135 * np.sin(th) * np.sin(ph), .955 + .15 * np.cos(th), 4.72 - .165 * np.sin(th) * np.cos(ph)], -1)
visor = (P[..., 2] < 4.68) & (P[..., 1] < 1.0)
uvh = np.where(visor[..., None], rect('dark', th * 0 + .5, th * 0 + .5), rect('helmet', th * 0 + .5, th * 0 + .5))
add('body', P, uvh, flip=grid_normals(P)[6, 6, 0] < 0)

# ================================================================ texture
print('mesh', sum(p['c'] for p in parts.values()), 'points on the right side')
for p in parts.values():
    for k in ('v', 'n', 'uv', 'f'): p[k] = np.concatenate(p[k])

pos = np.zeros((SIZE, SIZE, 3), np.float32); nor = np.zeros((SIZE, SIZE, 3), np.float32); hit = np.zeros((SIZE, SIZE), bool)
sw_top = R['white'][1]
for name, p in parts.items():
    if name == 'glass': continue
    T = p['uv'][p['f']] * SIZE
    for t, f in zip(T, p['f']):
        if t[:, 1].min() >= sw_top: continue
        x0, y0 = np.floor(t.min(0)).astype(int); x1, y1 = np.ceil(t.max(0)).astype(int) + 1
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        d = (t[1, 1] - t[2, 1]) * (t[0, 0] - t[2, 0]) + (t[2, 0] - t[1, 0]) * (t[0, 1] - t[2, 1])
        if abs(d) < 1e-9: continue
        a = ((t[1, 1] - t[2, 1]) * (X - t[2, 0]) + (t[2, 0] - t[1, 0]) * (Y - t[2, 1])) / d
        b = ((t[2, 1] - t[0, 1]) * (X - t[2, 0]) + (t[0, 0] - t[2, 0]) * (Y - t[2, 1])) / d
        c = 1 - a - b; ok = (a >= -.02) & (b >= -.02) & (c >= -.02)
        if not ok.any(): continue
        w = np.stack([a, b, c], -1)[ok]; yy, xx = Y[ok].astype(int), X[ok].astype(int)
        yy, xx = np.clip(yy, 0, SIZE - 1), np.clip(xx, 0, SIZE - 1)
        pos[yy, xx] = w @ p['v'][f]; nor[yy, xx] = w @ p['n'][f]; hit[yy, xx] = True


def both(names=None):
    V, Fc, o = [], [], 0
    for n, p in parts.items():
        if n == 'glass' or n.startswith(('gear', 'door')): continue
        V += [p['v'], p['v'] * [-1, 1, 1]]; Fc += [p['f'] + o, p['f'][:, ::-1] + o + len(p['v'])]; o += 2 * len(p['v'])
    return np.concatenate(V), np.concatenate(Fc)


# Contact shadow: how much of the sky each spot sees
import trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
V, Fc = both(); rays = RayMeshIntersector(trimesh.Trimesh(V, Fc, process=False))
Q = 4; hs = hit[2::Q, 2::Q]; ps, ns = pos[2::Q, 2::Q][hs], nor[2::Q, 2::Q][hs]
ns = ns / np.maximum(np.linalg.norm(ns, axis=1, keepdims=True), 1e-6)
seen = np.zeros(len(ps)); K = 72
for k in range(K):
    u1, u2 = (k + .5) / K, (k * .618034) % 1
    r, ph = np.sqrt(u1), 2 * np.pi * (u2 + rnd.random(len(ps)))
    t = np.cross(ns, np.where(np.abs(ns[:, 1:2]) < .9, [[0, 1, 0]], [[1, 0, 0]])); t /= np.linalg.norm(t, axis=1, keepdims=True); b = np.cross(ns, t)
    d = t * (r * np.cos(ph))[:, None] + b * (r * np.sin(ph))[:, None] + ns * np.sqrt(1 - u1)
    tri = rays.intersects_any(ps + ns * .012, d)
    seen += ~tri
ao = np.ones(hs.shape); ao[hs] = seen / K
i = distance_transform_edt(~hs, return_indices=True)[1]; ao = ao[i[0], i[1]]
ao = zoom(gaussian_filter(ao, .8), Q, order=1)
print('ao', ao[hit].mean().round(3))
i = distance_transform_edt(~hit, return_indices=True)[1]
pos, nor = pos[i[0], i[1]], nor[i[0], i[1]]
X, Y, S = pos[..., 0], pos[..., 1], pos[..., 2]

# Panel lines and rivets, drawn at double size in atlas pixels
Z = 2
line_im, rivet_im, tone_im = Image.new('L', (SIZE * Z,) * 2, 0), Image.new('L', (SIZE * Z,) * 2, 0), Image.new('L', (SIZE, SIZE), 128)
L, V_, T = ImageDraw.Draw(line_im), ImageDraw.Draw(rivet_im), ImageDraw.Draw(tone_im)


def px(chart, u, v): x, y, w, h = R[chart]; return x + u * w, y + v * h


def seam(chart, pts, rivets=True, w=2, val=255, step=5.2):
    q = [px(chart, *p) for p in pts]
    L.line([(x * Z, y * Z) for x, y in q], fill=val, width=w)
    if not rivets: return
    for (x0, y0), (x1, y1) in zip(q, q[1:]):
        d = np.hypot(x1 - x0, y1 - y0); nx, ny = -(y1 - y0) / max(d, 1e-6), (x1 - x0) / max(d, 1e-6)
        for k in np.arange(step / 2, d, step):
            for sg in (-1, 1):
                cx, cy = (x0 + (x1 - x0) * k / d + nx * 3.2 * sg) * Z, (y0 + (y1 - y0) * k / d + ny * 3.2 * sg) * Z
                V_.ellipse([cx - .9, cy - .9, cx + .9, cy + .9], fill=200)


def tile(chart, u0, v0, u1, v1, d): (x0, y0), (x1, y1) = px(chart, u0, v0), px(chart, u1, v1); T.rectangle([x0, y0, x1, y1], fill=int(128 + d))


def hatch(chart, u0, v0, u1, v1, rivets=True): seam(chart, [(u0, v0), (u1, v0), (u1, v1), (u0, v1), (u0, v0)], rivets, step=4)


s = lambda m: m / 14
frames = [1.72, 2.3, 3.0, 3.9, 4.75, 5.5, 6.3, 7.05, 7.8, 8.6, 9.4, 10.2, 11.0, 11.8, 12.6, 13.3]
rows = [0, .12, .22, .32, .42, .5, .58, .68, .78, .88, 1]
for a0, a1 in zip(frames, frames[1:]):
    for v0, v1 in zip(rows, rows[1:]): tile('body', s(a0), v0, s(a1), v1, rnd.normal(0, 9))
for f in frames: seam('body', [(s(f), 0), (s(f), 1)], f > 2)
for v0, a0, a1 in ((.12, 5.6, 13.3), (.22, 2.3, 9.4), (.32, 3.9, 13.3), (.42, 5.5, 12.6), (.58, 5.5, 12.6), (.68, 2.3, 8.6), (.78, 1.72, 13.3), (.88, 7.05, 13.3)):
    seam('body', [(s(a0), v0), (s(a1), v0)])
for u0, v0, w, h in ((2.45, .60, .42, .12), (3.15, .56, .55, .1), (2.45, .33, .4, .1), (6.45, .15, .5, .05), (7.2, .25, .4, .05), (8.0, .05, .4, .05), (8.75, .14, .5, .06), (9.6, .24, .4, .06),
                     (10.4, .05, .55, .05), (11.2, .15, .4, .06), (7.2, .62, .4, .05), (8.8, .71, .4, .05), (10.4, .81, .55, .06), (11.95, .6, .45, .06), (11.95, .25, .4, .05), (1.85, .2, .3, .1), (1.85, .7, .3, .12)):
    hatch('body', s(u0), v0, s(u0 + w), v0 + h); tile('body', s(u0), v0, s(u0 + w), v0 + h, rnd.normal(0, 7))
# Gun port side and refuelling door
hatch('body', s(4.9), .27, s(6.1), .31); hatch('body', s(7.0), .01, s(7.6), .07)
for chart in ('wingT', 'wingB'):
    uv = lambda x, c: CHART['wingT'](wing(x)[0] + c * wing(x)[1], x)
    ribs = [1.18, 1.75, 2.35, 2.95, 3.45, 4.05]; spars = [.14, .3, .46, .62, .79]
    for a0, a1 in zip(ribs, ribs[1:] + [TIP]):
        for c0, c1 in zip([0] + spars, spars + [1]):
            T.polygon([px(chart, *uv(q, c)) for q, c in ((a0, c0), (a1, c0), (a1, c1), (a0, c1))], fill=int(128 + rnd.normal(0, 8)))
    for x in ribs: seam(chart, [uv(x, .14), uv(x, 1 if x in (1.18, 3.45) else .79)])
    for c in spars: seam(chart, [uv(1.0, c), uv(TIP, c)], c not in (.14, .79), 3 if c in (.14, .79) else 2)
    for x, c in ((2.0, .5), (2.6, .36), (3.2, .52), (3.8, .4)):
        q = px(chart, *uv(x, c)); L.ellipse([(q[0] - 9) * Z, (q[1] - 7) * Z, (q[0] + 9) * Z, (q[1] + 7) * Z], outline=230, width=2)
for x in (1.5, 1.95, 2.4):
    seam('stab', [CHART['stab'](stab(np.float64(x))[0] + c * stab(np.float64(x))[1], x) for c in (.08, .95)])
for c in (.09, .45, .8): seam('stab', [CHART['stab'](stab(np.float64(x))[0] + c * stab(np.float64(x))[1], x) for x in (1.16, 2.62)])
for chart in ('finR', 'finL'):
    q = lambda y, c: CHART['finR'](fin(y)[0] + c * fin(y)[1], y)
    for y in (.98, 1.4, 1.85, 2.3, 2.72): seam(chart, [q(y, .03), q(y, .74)])
    for c in (.08, .4, .74): seam(chart, [q(.75, c), q(3.1, c)], c != .74, 3 if c == .74 else 2)
    for y in (1.0, 2.71): seam(chart, [q(y, .74), q(y, 1)], False)
for a0 in (4.9, 5.6, 6.4, 7.3, 8.3, 9.3, 10.3, 11.3):
    seam('intake', [((a0 - 4.2) / 8.5, 0), ((a0 - 4.2) / 8.5, 1)])
    for v0 in (0, .3, .6): tile('intake', (a0 - 4.2) / 8.5, v0, (a0 - 3.3) / 8.5, v0 + .3, rnd.normal(0, 8))
for v0 in (.3, .62, .84): seam('intake', [(.05, v0), (.85, v0)])
hatch('intake', .18, .86, .35, .998, False); hatch('intake', .54, .62, .72, .82, False)
for u0 in (.2, .45, .7, .9): seam('base', [(u0, 0), (u0, 1)])
hatch('brake', .04, .05, .96, .95)
for u0 in (.12, .3, .62, .8): seam('store', [(u0, 0), (u0, 1)], False)

line = np.asarray(line_im.resize((SIZE, SIZE), Image.BOX), float) / 255
rivet = np.asarray(rivet_im.resize((SIZE, SIZE), Image.BOX), float) / 255
tone = gaussian_filter((np.asarray(tone_im, float) - 128) / 128, .7)


def noise(sx, sy):
    n = gaussian_filter(rnd.standard_normal((SIZE, SIZE)), (sy, sx), mode='wrap'); return n / n.std()


def chart_mask(*names):
    m = np.zeros((SIZE, SIZE), bool)
    for n in names: x, y, w, h = R[n]; m[y - 3:y + h + 3, x - 3:x + w + 3] = True
    return m


lin = lambda c: (np.array(c) / 255.0) ** 2.2
step_ = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
wob = noise(38, 38) * .05
DARK, MIDG, LIGHT = lin((84, 90, 97)), lin((124, 131, 136)), lin((152, 160, 166))
col = np.empty((SIZE, SIZE, 3)); col[:] = MIDG
under = step_(.10, -.15, nor[..., 1] + wob)
under[chart_mask('wingB', 'intake')] = 1; under[chart_mask('wingT', 'stab', 'finR', 'finL', 'base', 'brake')] = 0
back = step_(5.1, 5.35, S + wob * 1.5) * step_(11.9, 11.6, S + wob * 1.5) * step_(2.95, 2.8, np.abs(X) + (S - 8.5) * .12 + wob) * (1 - under)
back[chart_mask('stab', 'finR', 'finL', 'nozzle', 'store')] = 0
back[chart_mask('base')] *= .0
col = col * (1 - back[..., None]) + DARK * back[..., None]
col = col * (1 - under[..., None]) + LIGHT * under[..., None]
radome = chart_mask('body') & (S < 1.72)
col[radome] = lin((112, 118, 123))
glare = chart_mask('body') & (S > 2.3) & (S < 5.35) & (nor[..., 1] > .1)
sill = glare & (np.abs(X) < np.interp(S, [2.32, 2.55, 3.05, 3.65, 4.25, 4.85, 5.45], [.03, .17, .335, .425, .455, .445, .395]) + .01)
col[sill] = lin((26, 27, 29))

rough = np.full((SIZE, SIZE), .56); metal = np.zeros((SIZE, SIZE))
col *= (1 + tone * .55 + noise(60, 60) * .025 + noise(3, 3) * .012 + noise(26, 1.2) * .03)[..., None]
# Dirt gathers in the seams and is dragged back by the wind.
trail = np.zeros_like(line); acc = np.zeros(SIZE)
seep = line * np.clip(noise(2, 5) - .7, 0, 2)
for x in range(SIZE): acc = np.maximum(acc * .965, seep[:, x]); trail[:, x] = acc
trail = gaussian_filter(trail, (1.0, 2))
grime = np.clip(gaussian_filter(line, 3.2) * 1.0 + trail * .55 + .10 * np.clip(noise(30, 14), 0, 3), 0, .75)
aft = step_(11.2, 14.2, S) * .28 * chart_mask('body', 'stab', 'finR', 'finL', 'base', 'brake')
grime = np.clip(grime + aft, 0, .8) * (~chart_mask('nozzle', 'store', 'duct'))
col = col * (1 - grime[..., None] * .55) + lin((46, 43, 39)) * grime[..., None] * .16
# Bare edges where rain and dust hit first
for chart, edge in (('wingT', wing), ('wingB', wing)):
    m = chart_mask(chart); le, ch = edge(np.clip(X, 1.05, 4.62)); q = (S - le) / ch
    e = m * step_(.022, .004, q + np.clip(noise(4, 4), -1, 2) * .004); col = col * (1 - e[..., None] * .5) + lin((178, 182, 186)) * e[..., None] * .5; metal = np.maximum(metal, e * .4)
col *= (1 - line * .62 - rivet * .22)[..., None]
col *= (.55 + .45 * ao)[..., None]

# Hot metal: blue, straw and grey bands along the petals
m = chart_mask('nozzle'); x, y, w, h = R['nozzle']; u = np.clip((np.arange(SIZE) - x) / w, 0, 1)
band = np.stack([np.interp(u, [0, .12, .3, .5, .7, .88, 1], c) for c in ([.16, .20, .17, .20, .24, .19, .10], [.15, .185, .165, .185, .20, .17, .095], [.14, .17, .185, .195, .17, .165, .09])], -1)
pet = np.abs(((np.clip((np.arange(SIZE) - y) / h, 0, 1) * 30) % 1) - .5) * 2
nz = band[None] * (1.25 - .75 * step_(.80, 1, pet))[:, None, None] * (1 + noise(40, 2) * .09 + noise(3, 3) * .04)[..., None]
col[m] = nz[m] * 1.35; metal[m] = .9; rough[m] = np.clip(.42 + noise(20, 3) * .05, .3, .6)[m]
dm = chart_mask('duct'); du = np.clip((np.arange(SIZE) - R['duct'][0]) / R['duct'][2], 0, 1)
col[dm] = (lin((190, 192, 190))[None, None] * np.interp(du, [0, .1, .25, .5, 1], [.8, .7, .3, .06, .01])[None, :, None] * np.ones((SIZE, 1, 1)))[dm]
sm = chart_mask('store'); col[sm] = (lin((150, 154, 156)) * (1 - line[..., None] * .5) * (1 + noise(8, 8)[..., None] * .04))[sm]
xs = np.arange(SIZE); stripe = sm & (((xs > R['store'][0] + 235) & (xs < R['store'][0] + 262))[None]); col[stripe] = lin((40, 92, 150))

rough = np.clip(rough + grime * .22 - back * .02 + noise(18, 10) * .03, .3, .95) if True else rough
rough[m] = np.clip(.40 + noise(20, 3) * .05, .3, .6)[m]
rough[radome] = .66

# Low-visibility marks: a number and the word on the fin, warning triangles, walkway lines
marks = Image.new('L', (SIZE * 2,) * 2, 0); G = ImageDraw.Draw(marks)
font = lambda k: ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', k)
for chart, mir in (('finR', False), ('finL', True)):
    tag = Image.new('L', (360, 130), 0); g = ImageDraw.Draw(tag); g.text((180, 65), 'JG 07', font=font(104), fill=255, anchor='mm')
    # The right side is seen with the nose to the right, so its picture runs backwards in the atlas.
    if not mir: tag = tag.transpose(Image.FLIP_LEFT_RIGHT)
    q = px(chart, *CHART['finR'](12.35, 1.62)); marks.paste(tag, (int(q[0] * 2 - 180), int(q[1] * 2 - 65)))
mk = np.asarray(marks.resize((SIZE, SIZE), Image.BOX), float) / 255 * .8
col = col * (1 - mk[..., None]) + lin((52, 56, 61)) * mk[..., None]
walk = Image.new('L', (SIZE, SIZE), 0); G = ImageDraw.Draw(walk)
uv = lambda x, c: CHART['wingT'](wing(x)[0] + c * wing(x)[1], x)
for pts in ([(1.35, .2), (1.35, .76)], [(2.3, .22), (2.3, .76)]):
    q = [px('wingT', *uv(*p)) for p in pts]; n = 26
    for k in range(0, n, 2):
        G.line([tuple(np.array(q[0]) + (np.array(q[1]) - q[0]) * (k + e) / n) for e in (0, 1)], fill=120, width=1)
wk = np.asarray(walk, float)[..., None] / 255; col = col * (1 - wk) + lin((40, 43, 47)) * wk

for n, c, ro, me in (('white', (205, 207, 205), .45, 0), ('rubber', (28, 28, 29), .9, 0), ('steel', (120, 122, 125), .35, .9), ('dark', (20, 20, 21), .8, 0), ('frame', (92, 98, 104), .55, 0),
                     ('seat', (38, 40, 38), .8, 0), ('helmet', (176, 178, 176), .35, 0), ('suit', (72, 78, 60), .9, 0), ('chrome', (210, 212, 215), .12, 1), ('doorIn', (196, 198, 194), .6, 0)):
    m = chart_mask(n); col[m] = lin(c); rough[m] = ro; metal[m] = me; ao[m] = 1

rgb = np.clip(col, 0, 1) ** (1 / 2.2) * 255
Image.fromarray(rgb.round().astype(np.uint8)).save(f'{OUT}/jet-color.webp', quality=84, method=6)

# Depth of seams, rivets and slightly buckled skin -> normals
hgt = -gaussian_filter(line, .7) * 1.5 - gaussian_filter(rivet, .5) * .5 + noise(16, 16) * .10 * (~chart_mask('nozzle', *SW))
gy, gx = np.gradient(hgt); k = 1.1
n3 = np.stack([-gx * k, gy * k, np.ones_like(gx)], -1); n3 /= np.linalg.norm(n3, axis=-1, keepdims=True)
n3[chart_mask(*SW)] = [0, 0, 1]
Image.fromarray(((n3 * .5 + .5) * 255).round().astype(np.uint8)).save(f'{OUT}/jet-normal.webp', quality=88, method=6)
orm = Image.fromarray((np.clip(np.stack([ao, rough, metal], -1), 0, 1) * 255).round().astype(np.uint8)).resize((1024, 1024), Image.BOX)
orm.save(f'{OUT}/jet-orm.webp', quality=84, method=6)

# ================================================================ mesh file
head, vb, ib, vo, io = [], [], [], 0, 0
SCALE = 9.0
for name, p in parts.items():
    lone = name.endswith('R')
    variants = [(name, 1), (name[:-1] + 'L', -1)] if lone else [(name, 0)]
    for nm, side in variants:
        v, n, uv, f = p['v'], p['n'], p['uv'], p['f']
        mirror = side == 0 and name not in ('gearN', 'rudder', 'fin')
        if side == -1 or mirror:
            v2, n2, f2 = v * [-1, 1, 1], n * [-1, 1, 1], f[:, ::-1]
            if mirror:
                v, n, uv, f = np.concatenate([v, v2]), np.concatenate([n, n2]), np.concatenate([uv, uv]), np.concatenate([f, f2 + len(v)])
            else: v, n, f = v2, n2, f2
        piv = np.array(p['pivot'], float) * [side or 1, 1, 1]; # The same angle moves both sides like a mirror image.
        ax = np.array(p['axis'], float) * [1, side or 1, side or 1]
        q = v - piv
        assert np.abs(q).max() < SCALE and len(v) < 65536, (nm, np.abs(q).max(), len(v))
        a = np.zeros(len(v), dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('t', '<u2', 2)])
        a['p'][:, :3] = np.round(q / SCALE * 32767); a['n'][:, :3] = np.round(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9) * 127); a['t'] = np.round(np.clip(uv, 0, 1) * 65535)
        head.append(dict(name=nm, v=[vo, len(v)], i=[io, f.size], pivot=[round(float(c), 4) for c in piv - [0, 0, CG]], axis=[round(float(c), 5) for c in ax]))
        vb.append(a); ib.append(f.astype('<u2').ravel()); vo += len(v); io += f.size
js = json.dumps(dict(scale=SCALE, vertices=vo, indices=io, parts=head)).encode(); js += b' ' * (-len(js) % 4)
raw = b''.join([struct.pack('<I', len(js)), js] + [a.tobytes() for a in vb + ib])
with open(f'{OUT}/jet.json', 'w') as fh: json.dump(dict(mesh=base64.b64encode(raw).decode()), fh)
print(vo, 'vertices', io // 3, 'triangles', {f: os.path.getsize(f'{OUT}/{f}') // 1024 for f in ('jet.json', 'jet-color.webp', 'jet-normal.webp', 'jet-orm.webp')})
