"""Builds the F-22A: python tools/build_f22.py public

Shape, panel lines and coating are made here from numbers. Length 18.92 m, span 13.56 m, wing area 78 m2 and the wing's angles
(42 degrees in front, 17 behind, tips 3.25 degrees low) are published figures (Air Force; Virginia Tech F-22 study 2005). Everything
else was measured in 2026 from two three-view drawings and from photographs on Wikimedia Commons (from below, the side, the front,
the tail, over a tanker); the body's cross-sections between those views are estimated by eye.
Writes f22.json (mesh with named moving parts), f22-color.webp, f22-normal.webp, f22-orm.webp.
"""
import sys
from jetkit import *

OUT, CG = sys.argv[1], 10.8
R.update(body=(4, 4, 2040, 500), wingT=(4, 512, 700, 520), wingB=(712, 512, 700, 520), stab=(1420, 512, 400, 400),
         finR=(4, 1040, 640, 330), finL=(652, 1040, 640, 330), intake=(4, 1378, 900, 260), nozzle=(1300, 1040, 200, 330), vane=(1510, 1040, 210, 330),
         boom=(912, 1378, 560, 130), beam=(912, 1516, 560, 90), duct=(1480, 1516, 400, 110), doors=(1728, 1250, 300, 120))
SW.extend(['mark', 'liner'])
R['mark'] = (724, 1650, 64, 64); R['liner'] = (796, 1650, 64, 64)
part('body', pivot=(0, 0, 8.9))

# ---------------------------------------------------------------- fuselage; y = 0 is the wing's root, all is lowered at the end
# s; top; upper corner x, y; sharp edge x, y; side x, y; lower corner x, y; bottom
T0, X1, Y1, XE, YE, X2, Y2, X3, Y3, B0 = curve([
    (0.00, -.352, .005, -.354, .011, -.360, .009, -.364, .005, -.368, -.370),
    (0.10, -.290, .030, -.310, .055, -.358, .046, -.390, .026, -.425, -.435),
    (0.40, -.180, .095, -.225, .185, -.345, .155, -.430, .085, -.520, -.545),
    (0.80, -.070, .165, -.130, .320, -.325, .265, -.470, .140, -.625, -.660),
    (1.40, .090, .255, .010, .480, -.285, .400, -.510, .200, -.745, -.785),
    (2.04, .265, .330, .165, .655, -.245, .535, -.530, .260, -.850, -.890),
    (2.60, .400, .390, .290, .755, -.200, .610, -.540, .290, -.890, -.935),
    (3.40, .500, .470, .400, .835, -.145, .670, -.540, .320, -.920, -.965),
    (4.20, .560, .540, .470, .890, -.090, .715, -.530, .345, -.940, -.985),
    (4.75, .600, .580, .520, .920, -.050, .740, -.520, .355, -.955, -1.00),
    (5.20, .630, .760, .470, 1.400, -.030, .745, -.520, .360, -.960, -1.01),
    (5.64, .650, .950, .420, 1.870, -.010, .745, -.520, .360, -.965, -1.02),
    (7.30, .670, 1.05, .410, 2.020, .010, .745, -.520, .370, -.980, -1.035),
    (7.34, .670, 1.05, .410, 2.020, .010, 1.63, -.50, 1.23, -1.020, -1.04),
    (8.44, .640, 1.10, .410, 2.130, .020, 1.70, -.50, 1.25, -1.020, -1.045),
    (10.0, .610, 1.10, .420, 2.130, .030, 1.74, -.48, 1.29, -.990, -1.030),
    (12.0, .600, 1.10, .440, 2.100, .030, 1.76, -.44, 1.35, -.900, -.960),
    (13.5, .575, 1.10, .440, 2.050, .025, 1.74, -.37, 1.34, -.760, -.830),
    (14.6, .490, 1.10, .415, 2.030, .020, 1.70, -.30, 1.26, -.640, -.700),
    (15.0, .445, 1.10, .395, 2.020, .020, 1.68, -.28, 1.22, -.590, -.650)])
# The shoulder over the intake is cut straight, corner to corner.
_xe = XE; XE = lambda s: np.interp(s, [4.75, 5.64, 8.44], [.92, 1.87, 2.13]) if 4.75 < s < 8.44 else _xe(s)
SPINE_W, SPINE_T = curve([(4.55, .32, .45), (4.80, .42, .86), (5.3, .47, 1.00), (5.7, .50, 1.00), (6.3, .58, .95), (7.4, .74, .74), (8.6, .90, .64), (13.2, .90, .56), (15.1, .90, .44)])


def section(s, m):
    f = lambda c: float(c(s)); k = np.interp(s, [0, 1.5, 4.7, 5.6, 8], [1.1, 1.0, .85, .7, .6])
    top = outline([(0, f(T0)), (min(f(X1), f(XE) - .004), f(Y1)), (f(XE), f(YE))], 400, k)
    side = [(f(X2), f(Y2))]
    if 4.75 < s < 7.32: side.append((min(.93, f(XE) - .002), f(YE) - .06))           # the plate over the intake, and the body beside it
    low = outline([(0, f(B0)), (f(X3), f(Y3)), *side, (f(XE), f(YE))], 400, k * (.7 if s > 4.75 else 1))
    if s > 4.55: top[:, 1] = smax(top[:, 1], hump(top[:, 0], f(SPINE_W), f(SPINE_T), .3, 2.1), .12)
    out = []
    for P in (top, low):
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; q = np.linspace(0, d[-1], m)
        out.append(np.stack([np.interp(q, d, P[:, 0]), np.interp(q, d, P[:, 1])], -1))
    return out


LEN = 15.2
ST = np.unique(np.r_[0, .03, .1, .2, np.linspace(.35, 14.9, 80), 4.75, 5.64, 7.30, 7.34, 8.44, 15.0])
hull('body', 'body', ST, section, 30, LEN)
a = section(15.0, 28); W = np.r_[a[0], a[1][::-1][1:]]
P = np.stack([np.c_[W, np.full(len(W), 15.0)], np.c_[W * [.3, .3], np.full(len(W), 15.02)]])
add('body', P, rect('dark', np.full(P.shape[:2], .5), np.full(P.shape[:2], .5)), flip=grid_normals(P)[0, 5, 2] < 0)

# Intakes: slanted boxes under the shoulders, a hand's width from the body; the mouth is swept to the side and downwards
swept = lambda P: ((P[..., 0] - .92) * .94 - P[..., 1] * .92) * np.clip((7.2 - P[..., 2]) / 2.4, 0, 1)
lip = [(.985, -.045), (1.80, -.050), (1.165, -.985), (.430, -.930)]
tube('body', 'intake', [(4.75, lip), (4.80, [(.955, -.020), (1.865, -.018), (1.205, -1.030), (.390, -.965)]), (5.60, [(.90, .01), (1.96, .000), (1.225, -1.045), (.37, -1.01)]),
                        (7.30, [(.80, .10), (2.03, .012), (1.245, -1.045), (.34, -1.045)]), (7.42, [(.80, .06), (1.95, -.02), (1.18, -.98), (.34, -.98)])], 9, 6, .30, (4.75, 7.7), swept)
tube('body', 'duct', [(4.75, lip), (4.84, [(1.03, -.085), (1.735, -.088), (1.13, -.935), (.475, -.885)]), (5.6, [(1.02, -.12), (1.70, -.12), (1.13, -.90), (.52, -.86)]),
                      (7.0, [(.92, -.16), (1.40, -.16), (1.0, -.76), (.60, -.74)]), (7.02, [(1.0, -.44), (1.02, -.44), (1.02, -.46), (1.0, -.46)])], 9, 4, .30, (4.75, 7.6), swept, inward=True)
# Tail booms carry the fins and the tailplanes; they end in a slanted edge. A slender beam lies between the two nozzles.
slant = lambda P: (P[..., 0] - 1.60) * .90 * step_(15.6, 17.4, P[..., 2])
A = dict(pivot=(0, 0, 14.0))
tube('aft', 'boom', [(13.2, [(1.22, .40), (1.96, .02), (1.62, -.40), (1.22, -.62)]), (14.9, [(1.215, .425), (2.02, .035), (1.72, -.33), (1.215, -.58)]), (16.0, [(1.215, .37), (2.03, .035), (1.80, -.25), (1.215, -.49)]),
                     (17.0, [(1.22, .20), (2.03, .03), (1.90, -.13), (1.22, -.32)]), (17.72, [(1.23, .035), (2.02, .025), (2.01, -.005), (1.23, -.015)]), (17.78, [(1.25, .015), (2.0, .012), (2.0, .008), (1.25, .005)])], 8, 5, .4, (13.2, 18.2), slant, **A)
tube('aft', 'beam', [(13.8, [(0, .46), (.14, .42), (.14, -.58), (0, -.66)]), (15.2, [(0, .40), (.135, .30), (.135, -.42), (0, -.54)]), (16.4, [(0, .20), (.125, .12), (.125, -.26), (0, -.34)]),
                     (17.5, [(0, .05), (.10, .03), (.10, -.13), (0, -.16)]), (17.68, [(0, -.03), (.05, -.03), (.05, -.06), (0, -.07)])], 5, 4, .4, (13.8, 17.7), **A)

# ---------------------------------------------------------------- wings, tails, fins
LEAD = lambda x: 6.477 + np.asarray(x) * .909
AHEAD = lambda x: 14.95 + (np.asarray(x) - 2.05) * .919                                # front edge of the tailplane
wing = lambda x: (LEAD(x), np.minimum(np.minimum(16.50 - np.asarray(x) * .333, AHEAD(x) - .03), 14.52 - (np.asarray(x) - 5.95) * .904) - LEAD(x))
CHART.update(wingT=lambda s, x: ((s - 8.2) / 7.6, (x - 1.8) / 5.1), stab=lambda s, x: ((s - 14.8) / 4.2, (x - 1.95) / 2.6),
             finR=lambda s, h: ((s - 13.0) / 4.6, 1 - (h + .35) / 3.65))
flat = lambda x, s, y: np.stack([x, y + .005 - (x - 2.0) * .0568, s], -1)
W = dict(plan=wing, chart='wingT', two=('wingT', 'wingB'), t=.052, place=flat, camber=.006)
ROOT, SL0, FL0, FL1, AI1, SL1, TIP = 1.95, 2.36, 3.01, 4.54, 5.93, 6.56, 6.78
lead = lambda x: .48 / wing(x)[1]                                                      # hinge of the front flap: the same depth all along
back = lambda d: lambda x: 1 - d / wing(x)[1]
FD, AD = 1.13, .72
hinge = lambda x, c: flat(np.float64(x), wing(x)[0] + c(np.float64(x)) * wing(x)[1], np.float64(0))
less = lambda f: lambda x: f(x) - .001
blade('body', s0=ROOT, s1=SL0, c0=0, c1=1, ns=4, nc=22, **W)
blade('body', s0=SL0, s1=FL0, c0=less(lead), c1=1, ns=6, nc=20, **W)
blade('body', s0=FL0, s1=FL1, c0=less(lead), c1=back(FD), ns=7, nc=14, **W)
blade('body', s0=FL1, s1=AI1, c0=less(lead), c1=back(AD), ns=7, nc=14, **W)
blade('body', s0=AI1, s1=SL1, c0=less(lead), c1=1, ns=5, nc=14, **W)
blade('body', s0=SL1, s1=TIP, c0=0, c1=1, ns=3, nc=14, **W)
blade('slatR', s0=SL0 + .004, s1=SL1 - .004, c0=0, c1=lead, ns=14, nc=8, pivot=tuple(hinge(SL0, lead)), axis=axis(hinge(SL0, lead), hinge(SL1, lead)), **W)
blade('flapR', s0=FL0 + .006, s1=FL1 - .006, c0=less(back(FD)), c1=1, ns=6, nc=6, pivot=tuple(hinge(FL0, back(FD))), axis=axis(hinge(FL0, back(FD)), hinge(FL1, back(FD))), **W)
blade('ailR', s0=FL1 + .006, s1=AI1 - .006, c0=less(back(AD)), c1=1, ns=6, nc=6, pivot=tuple(hinge(FL1, back(AD))), axis=axis(hinge(FL1, back(AD)), hinge(AI1, back(AD))), **W)
# Bulges over the hinges' motors, under the wing
for x, s_, l in ((4.54, 14.05, .75), (3.12, 14.55, .60)):
    y = float(flat(np.float64(x), 0, 0.)[1]); blister('body', 'frame', (x, y - .07, s_), (.13, .09, l), 10)


def stab(x):
    x = np.asarray(x, float); te = np.where(x < 2.86, 18.14 + (x - 1.98) * .886, 18.92 - (x - 2.86) * .317)
    return AHEAD(x), te - AHEAD(x)


SY = .01; ST_ = dict(plan=stab, chart='stab', t=.036, c0=0, c1=1, place=lambda x, s, y: np.stack([x, y + SY - (x - 2.05) * .02, s], -1), nc=16, pivot=(2.05, SY, 16.7), axis=(1, 0, 0))
blade('stabR', s0=2.05, s1=2.86, ns=7, **ST_); blade('stabR', s0=2.86, s1=4.47, ns=10, **ST_)

CANT = np.radians(28); FX, FY = 1.49, .15
up = lambda h, s, y: np.stack([FX + h * np.sin(CANT) + y * np.cos(CANT), FY + h * np.cos(CANT) - y * np.sin(CANT), s], -1)
TOP = 3.19
fin = lambda h: (13.2 + np.asarray(h) * .439, 4.2 - np.asarray(h) * .94)
F = dict(plan=fin, chart='finR', two=('finR', 'finL'), t=.045, place=up)
split = lambda h: (16.20 - np.asarray(h) * .41 - fin(h)[0]) / fin(h)[1]
rud = lambda h: up(np.float64(h), fin(h)[0] + split(np.float64(h)) * fin(h)[1], np.float64(0))
RB = .40
blade('body', s0=-.30, s1=RB, c0=0, c1=1, ns=5, nc=18, **F)
blade('body', s0=RB, s1=TOP, c0=0, c1=split, ns=12, nc=16, **F)
blade('rudderR', s0=RB + .006, s1=TOP, c0=less(split), c1=1, ns=9, nc=6, pivot=tuple(rud(RB)), axis=axis(rud(RB), rud(TOP)), **F)

# Tail letters, invented; each fin gets its own, so that both read the right way round.
GLYPH = {'J': [(0, 0, 1, 0), (1, 0, 1, 2), (0, 0, 0, .7)], 'G': [(1, 2, 0, 2), (0, 2, 0, 0), (0, 0, 1, 0), (1, 0, 1, 1), (1, 1, .5, 1)],
         '0': [(0, 0, 1, 0), (1, 0, 1, 2), (1, 2, 0, 2), (0, 2, 0, 0)], '2': [(0, 2, 1, 2), (1, 2, 1, 1), (1, 1, 0, 1), (0, 1, 0, 0), (0, 0, 1, 0)]}
for side in (1, -1):
    for word, h0, size in (('JG', 1.18, .24), ('022', .82, .115)):
        for k, ch in enumerate(word):
            for x0, y0, x1, y1 in GLYPH[ch]:
                d = np.array([x1 - x0, y1 - y0], float); d /= np.hypot(*d); e = np.array([-d[1], d[0]]) * .13; d = d * .13
                quad = np.array([[(x0, y0) - d + e, (x0, y0) - d - e], [(x1, y1) + d + e, (x1, y1) + d - e]]) + [(k - (len(word) - 1) / 2) * 1.6 - .5, 0]
                h = h0 + quad[..., 1] * size
                q = 14.95 - side * quad[..., 0] * size
                c = np.clip((q - fin(h)[0]) / fin(h)[1], 0, 1)
                P = up(h, q, thick(c, .045) * fin(h)[1] + .004) * [side, 1, 1]; n = np.array([side * np.cos(CANT), -np.sin(CANT), 0])
                fl = grid_normals(P)[0, 0] @ n < 0
                add('tag', P, rect('mark', np.full((2, 2), .5), np.full((2, 2), .5)), np.broadcast_to(n * (-1 if fl else 1), P.shape).copy(), flip=fl)

# ---------------------------------------------------------------- two flat nozzles: a fixed box, and an upper and a lower flap that steer the jet
NY, HS = -.06, 15.62
box = lambda x0, x1, y0, y1: [(x0, y1), (x1, y1), (x1, y0), (x0, y0)]
tube('nozzle', 'nozzle', [(14.6, box(.15, 1.18, -.54, .34)), (15.05, box(.15, 1.20, -.60, .44)), (15.3, box(.15, 1.20, -.59, .455)), (HS, box(.15, 1.20, -.55, .43)), (HS + .01, box(.18, 1.17, -.49, .37))], 8, 4, .25, (14.6, 15.7), pivot=(0, NY, 15.2))
tube('nozzle', 'liner', [(HS + .01, box(.18, 1.17, -.49, .37)), (15.2, box(.19, 1.16, -.50, .38)), (14.3, box(.17, 1.17, -.50, .28)), (14.28, box(.66, .68, -.06, -.04))], 8, 3, .5, inward=True, pivot=(0, NY, 15.2))
q, x = np.linspace(0, 1, 9), np.linspace(.17, 1.18, 13); Q, X_ = np.meshgrid(q, x, indexing='ij')
rear = 16.50 + .27 * (1 - np.abs(X_ - .675) / .505); S_ = HS + (rear - HS) * Q
for name, sg in (('vaneU', 1), ('vaneD', -1)):
    K = dict(pivot=(0, NY + sg * .43, HS), axis=(1, 0, 0))
    skin, gas = .485 - .30 * Q ** 1.35, .41 - .24 * Q ** .8
    for d, chart, face in ((skin, 'vane', sg), (gas, 'liner', -sg)):
        P = np.stack([X_, NY + sg * d, S_], -1); add(name, P, rect(chart, Q, (X_ - .17) / 1.01), flip=grid_normals(P)[4, 6, 1] * face < 0, **K)
    for e, out in ((0, -1), (-1, 1)):
        P = np.stack([np.stack([X_[:, e], NY + sg * d[:, e], S_[:, e]], -1) for d in (skin, gas)]); add(name, P, rect('dark', P[..., 0] * 0 + .5, P[..., 0] * 0 + .5), flip=grid_normals(P)[0, 4, 0] * out < 0, **K)
    P = np.stack([np.stack([X_[-1], NY + sg * d[-1], S_[-1]], -1) for d in (skin, gas)]); add(name, P, rect('dark', P[..., 0] * 0 + .5, P[..., 0] * 0 + .5), flip=grid_normals(P)[0, 6, 2] < 0, **K)

# ---------------------------------------------------------------- everything above is lowered, so that the wheels stand at y = -2
LOW = -.09
wells = {}


def well(name, x0, x1, s0, s1):
    S_, X_ = np.linspace(s0, s1, 14), np.linspace(x0, x1, 8); P = np.zeros((14, 8, 3))
    for i, q in enumerate(S_):
        low = section(q, 60)[1]; o = np.argsort(low[:, 0]); P[i] = np.stack([X_, np.interp(X_, low[o, 0], low[o, 1]) - .012, np.full(8, q)], -1)
    add(name, P, rect('dark', np.full((14, 8), .5), np.full((14, 8), .5)), flip=grid_normals(P)[7, 4, 1] > 0)


well('wellN', 0, .25, 4.45, 5.85); well('wellR', 1.40, 2.02, 10.95, 12.35)
# Canopy: one piece of glass without a bow
GL = [(2.46, .03, .03, .345), (2.72, .19, .19, .345), (3.10, .34, .42, .36), (3.60, .45, .66, .39), (4.15, .50, .80, .44), (4.70, .48, .72, .50), (5.20, .40, .52, .58), (5.62, .24, .30, .68)]
loft('glass', 'frame', GL, 28, 5)
gt = np.array(GL); wid, hei, mid = (PchipInterpolator(gt[:, 0], gt[:, k]) for k in (1, 2, 3))
pilot(.90, 3.92)
rod('body', 'dark', (0, .28, 2.75), (0, .44, 3.20), .24, .24, 18)
for x in (-.36, .36): rod('body', 'frame', (x, .36, 3.6), (x, .36, 4.15), .055, m=8)
# Head-up display: a glass plate on two short posts over the cowl
for x in (-.13, .13): rod('body', 'dark', (x * .9, .66, 3.30), (x * .9, .85, 3.42), .012, m=6)
rod('body', 'dark', (-.117, .85, 3.42), (.117, .85, 3.42), .010, m=6); tube('body', 'dark', [(3.14, box(0, .11, .58, .66)), (3.36, box(0, .11, .58, .69))], 3, 1, .3)
for name, p in parts.items():
    p['v'] = [v + [0, LOW, 0] for v in p['v']]; p['pivot'] = tuple(np.array(p['pivot'], float) + [0, LOW, 0])

# ---------------------------------------------------------------- landing gear, ground at y = -2
N0 = dict(pivot=(0, -.90, 5.60), axis=(1, 0, 0))
oleo('gearN', (0, -.80, 5.60), (0, -1.60, 5.66), .080, .66, **N0)
for x in (-.06, .06): rod('gearN', 'white', (x, -1.20, 5.62), (x * 1.9, -.90, 6.10), .026)
rod('gearN', 'white', (-.10, -1.00, 5.95), (.10, -1.00, 5.95), .018)
rod('gearN', 'white', (-.165, -1.38, 5.65), (.165, -1.38, 5.65), .046, m=12)
for x in (-.155, .155): rod('gearN', 'white', (x, -1.36, 5.65), (x, -1.72, 5.68), .034, .027, m=10); rod('gearN', 'steel', (x * .95, -1.70, 5.68), (x * 1.12, -1.70, 5.68), .034, m=10)
wheel('gearN', 0, 5.68, .30, .095)
scissors('gearN', (0, -1.14, 5.70), (0, -1.38, 5.72), (0, -1.26, 5.88), .055)
for x in (-.085, .085): rod('gearN', 'alloy', (x, -1.12, 5.54), (x, -1.12, 5.455), .056, .064, m=16); rod('gearN', 'chrome', (x, -1.12, 5.46), (x, -1.12, 5.448), .053, m=16)
hose('gearN', [(.05, -.88, 5.53), (.085, -1.02, 5.56), (.07, -1.24, 5.6), (.12, -1.42, 5.62)], .010)
M0 = dict(pivot=(1.16, -.86, 11.70), axis=(0, 0, 1))
oleo('gearR', (1.10, -.74, 11.70), (1.44, -1.44, 11.75), .105, .62, **M0)
rod('gearR', 'white', (1.38, -1.34, 11.75), (1.46, -1.56, 11.75), .076, .070, m=14); rod('gearR', 'alloy', (1.41, -1.53, 11.75), (1.56, -1.53, 11.75), .066, m=12)
rod('gearR', 'white', (1.14, -.80, 12.35), (1.32, -1.20, 11.82), .046, .038, m=12); rod('gearR', 'white', (1.52, -.58, 11.75), (1.32, -1.16, 11.74), .042, m=12); rod('gearR', 'chrome', (1.12, -.82, 11.2), (1.30, -1.16, 11.64), .026)
scissors('gearR', (1.30, -1.16, 11.82), (1.44, -1.46, 11.85), (1.42, -1.28, 12.05), .055)
hose('gearR', [(1.08, -.84, 11.60), (1.18, -1.06, 11.58), (1.32, -1.26, 11.62), (1.46, -1.44, 11.62)], .012); hose('gearR', [(1.20, -.80, 11.84), (1.32, -1.04, 11.87), (1.42, -1.28, 11.9), (1.50, -1.42, 11.86)], .010)
wheel('gearR', 1.62, 11.75, .47, .145, -1)
door('doorNR', 'doors', [(.27, -1.02, 4.45), (.27, -1.05, 5.82), (.46, -1.42, 5.70), (.46, -1.40, 4.62)], .025, 3, 'frame', pivot=(.27, -1.04, 5.0), axis=(0, 0, 1))
door('doorR', 'doors', [(2.62, -.20, 11.00), (2.62, -.20, 12.45), (2.50, -.98, 12.20), (2.50, -.98, 11.20)], .03, 4, 'frame', 4, pivot=(2.62, -.20, 11.7), axis=(0, 0, 1))

# ================================================================ coating
pos, nor, hit = rasterise()
pos, nor, ao = ambient(pos, nor, hit)
X, Y, S = pos[..., 0], pos[..., 1] - LOW, pos[..., 2]
s = lambda m: m / LEN
edges = Image.new('L', (SIZE * 2,) * 2, 0); E = ImageDraw.Draw(edges)     # filler strips along the seams


def tape(chart, pts, w=9, val=255):
    E.line([tuple(2 * c for c in px(chart, *p)) for p in pts], fill=val, width=w, joint='curve')


def saw(chart, u0, v0, u1, v1, teeth=6, deep=.35, strip=True):
    """Doors and panels end in teeth, so that radar waves bounce off to the side. An edge running round the body."""
    x, y, w, h = R[chart]; k = np.linspace(v0, v1, 2 * teeth + 1); d = abs(v1 - v0) * h / teeth * deep / w
    pts = [(u0 + (d if i % 2 else 0), v) for i, v in enumerate(k)]
    if strip: tape(chart, pts)
    seam(chart, pts, False)


def bay(chart, u0, v0, u1, v1, teeth=4):
    saw(chart, u0, v0, u0, v1, teeth); saw(chart, u1, v0, u1, v1, teeth)
    for v in (v0, v1): tape(chart, [(u0, v), (u1, v)], 6); seam(chart, [(u0, v), (u1, v)], False)


frames = [1.35, 2.5, 3.6, 4.75, 5.9, 7.35, 8.6, 9.8, 11.0, 12.2, 13.4, 14.9]
for a0, a1 in zip(frames, frames[1:]):
    for v0, v1 in zip([0, .14, .3, .5, .7, .86], [.14, .3, .5, .7, .86, 1]): tile('body', s(a0), v0, s(a1), v1, rnd.normal(0, 5))
saw('body', s(1.32), 0, s(1.32), 1, 12, .3)
for f in (7.0, 9.4, 10.6, 12.0): saw('body', s(f), .01, s(f), .40, 9, .3, f in (7.0, 10.6))
for f in (13.0,): saw('body', s(f), .54, s(f), .98, 7, .3)
seam('body', [(s(2.3), .27), (s(4.7), .30)], False); seam('body', [(s(6.6), .11), (s(14.9), .13)], False); seam('body', [(s(6.6), .30), (s(14.9), .33)], False)
# Weapon bays: two long pairs of doors under the belly, a narrow one in each side; nose wheel doors
for v0, v1 in ((.785, .885), (.895, .985)): bay('body', s(7.45), v0, s(10.4), v1, 3)
bay('body', s(7.5), .60, s(10.1), .70, 3); bay('body', s(4.45), .90, s(5.85), 1.0, 2); bay('body', s(10.95), .53, s(12.4), .70, 3)
for u, v0, w, h in ((12.7, .80, .6, .08), (11.4, .84, .5, .07), (13.6, .62, .6, .09), (2.7, .62, .5, .08), (3.5, .70, .6, .09), (1.7, .33, .35, .06), (12.9, .20, .6, .07), (8.0, .20, .5, .06)): bay('body', s(u), v0, s(u + w), v0 + h, 2)
saw('intake', .16, 0, .16, 1, 9, .3); saw('intake', .70, 0, .70, 1, 9, .3)
saw('boom', .30, 0, .30, 1, 6, .25); saw('boom', .62, 0, .62, 1, 6, .25)
uvw = lambda x, d, end=False: CHART['wingT']((wing(x)[0] + wing(x)[1] - d) if end else wing(x)[0] + d, x)      # d metres behind the front edge, or ahead of the rear one
for chart in ('wingT', 'wingB'):
    for a0, a1 in zip([2.0, 2.8, 3.6, 4.5, 5.3], [2.8, 3.6, 4.5, 5.3, 6.1]):
        for d0, d1 in ((.5, 1.6), (1.6, 2.9), (2.9, 4.2)):
            if d1 < wing(a1)[1] - .9: T.polygon([px(chart, *uvw(q, d)) for q, d in ((a0, d0), (a1, d0), (a1, d1), (a0, d1))], fill=int(128 + rnd.normal(0, 4)))
    seam(chart, [uvw(SL0, .48), uvw(SL1, .48)], False, 3); tape(chart, [uvw(2.1, .53), uvw(6.7, .53)], 11)
    seam(chart, [uvw(FL0, FD, True), uvw(FL1, FD, True), uvw(FL1, AD, True), uvw(AI1, AD, True)], False, 3)
    tape(chart, [uvw(FL0, FD + .08, True), uvw(FL1, FD + .08, True)], 9); tape(chart, [uvw(FL1, AD + .08, True), uvw(AI1, AD + .08, True)], 9)
    for x, d in ((FL0, FD), (FL1, FD), (AI1, AD)): seam(chart, [uvw(x, d, True), uvw(x, 0, True)], False, 3)
    if chart == 'wingB':
        for x, d in ((3.0, 2.3), (4.4, 1.7)):
            u, v = uvw(x, d); bay(chart, u, v, u + .13, v + .06, 1)
sv = lambda x, c: CHART['stab'](stab(np.float64(x))[0] + c * stab(np.float64(x))[1], x)
fv = lambda h, c: CHART['finR'](fin(h)[0] + c * fin(h)[1], h)
for chart in ('finR', 'finL'):
    H = np.linspace(-.1, TOP, 12)
    seam(chart, [fv(h, split(h)) for h in H if h >= RB], False, 3); seam(chart, [fv(RB, split(RB)), fv(RB, 1)], False, 3)
line, rivet, tone = drawn()
strip = gaussian_filter(np.asarray(edges.resize((SIZE, SIZE), Image.BOX), float) / 255, .5)

# Two greys in large soft-edged fields with a dull metallic sheen, and a paler rim all round wings and tails
LIGHT, DARK, PALE = lin((113, 118, 122)), lin((95, 100, 105)), lin((131, 136, 139))
top = nor[..., 1] > -.1
field = np.zeros((SIZE, SIZE))
for x, s_, rx, rs in ((0.0, 7.7, 1.25, 1.35), (1.5, 11.6, 1.2, 1.5), (0.35, 14.4, .9, 1.0), (3.7, 12.4, 1.1, 1.5), (5.5, 13.2, .7, .9), (3.3, 17.0, .9, 1.1), (.4, 2.4, .8, .9)):
    d = np.hypot((X - x) / rx, (S - s_) / rs) + .12 * np.sin(S * 3.1 + x) + .10 * np.sin(X * 4.3 + s_); field = np.maximum(field, step_(1.12, .90, d))
field *= top * ~chart_mask('finR', 'finL', 'vane', 'nozzle', 'intake')
fh = (Y - FY) / np.cos(CANT); c = np.clip((S - fin(fh)[0]) / np.maximum(fin(fh)[1], .3), 0, 1)
patch = chart_mask('finR', 'finL') * step_(.12, .22, fh) * step_(2.45, 2.2, fh + 1.4 * np.maximum(c - .30, 0)) * step_(.13, .17, c) * step_(split(np.clip(fh, 0, TOP)) - .03, split(np.clip(fh, 0, TOP)) - .07, c)
field = np.maximum(field, patch)
col = np.empty((SIZE, SIZE, 3)); col[:] = LIGHT
col = col * (1 - field[..., None]) + DARK * field[..., None]
col *= (1 + tone * .5 + noise(70, 50) * .030 + noise(2, 2) * .014 + noise(30, 2) * .018)[..., None]
col = col * (1 - strip[..., None] * .30) + PALE * strip[..., None] * .30
rim = np.zeros((SIZE, SIZE))
xw = np.clip(X, 1.9, TIP); le, ch = wing(xw); m = chart_mask('wingT', 'wingB'); rim = np.maximum(rim, m * np.maximum(step_(.50, .46, S - le), np.maximum(step_(.17, .14, le + ch - S), step_(TIP - .20, TIP - .17, X))))
xw = np.clip(X, 2.05, 4.47); le, ch = stab(xw); m = chart_mask('stab'); rim = np.maximum(rim, m * np.maximum(step_(.30, .27, S - le), np.maximum(step_(.26, .23, le + ch - S), step_(4.25, 4.28, X))))
h = np.clip(fh, 0, TOP); le, ch = fin(h); m = chart_mask('finR', 'finL'); rim = np.maximum(rim, m * np.maximum(step_(.36, .33, S - le), np.maximum(step_(.26, .23, le + ch - S), step_(TOP - .22, TOP - .19, fh))))
col = col * (1 - rim[..., None] * .75) + PALE * rim[..., None] * .75
nose = chart_mask('body') & (S < 1.32); col[nose] = (col * .5 + lin((112, 116, 119)) * .5)[nose]
wd = np.where((S > 2.46) & (S < 5.62), wid(np.clip(S, 2.46, 5.62)), 0); over = chart_mask('body') & (nor[..., 1] > .05)
sill = over & (S > 2.42) & (S < 4.70) & (X < wd + .012); col[sill] = lin((22, 23, 25))
seal = over & (S > 2.36) & (S < 5.62) & ~sill & (X < wd + .05 + .018 * np.abs((S * 4) % 2 - 1)); col[seal] = (col * .5 + PALE * .5)[seal]

rough = np.full((SIZE, SIZE), .48) + field * .05; metal = np.full((SIZE, SIZE), .30)
grime = np.clip(gaussian_filter(line, 2.6) * .7 + seep(line, .95) * .30 + .07 * np.clip(noise(30, 14), 0, 3), 0, .6)
grime = np.clip(grime + step_(12.5, 15.0, S) * .22 * chart_mask('body') + .16 * chart_mask('boom', 'beam'), 0, .7) * ~chart_mask('nozzle', 'duct', 'vane')
col = col * (1 - grime[..., None] * .5) + lin((44, 42, 39)) * grime[..., None] * .14
col *= (1 - line * .55)[..., None]; col *= (.8 + .2 * ao)[..., None]
rough = np.clip(rough + grime * .22 + strip * .08 + rim * .08 + noise(18, 10) * .03, .3, .95); metal *= 1 - np.clip(strip + rim, 0, 1) * .5
rough[nose] = .5; metal[nose] = .12

# Hot metal: the fixed box and the flaps, crossed by a dark zigzag
grid = lambda n: (np.clip((np.arange(SIZE) - R[n][0]) / R[n][2], 0, 1)[None], np.clip((np.arange(SIZE) - R[n][1]) / R[n][3], 0, 1)[:, None])
u, v = grid('nozzle'); m = chart_mask('nozzle'); tooth = np.abs((v * 12) % 2 - 1); shade = .115 - .05 * step_(.45, .5, u + tooth * .22); col[m] = (shade[..., None] * [1.0, .97, .92] * (1 + noise(20, 3) * .10)[..., None])[m]; metal[m] = .6; rough[m] = .5
u, v = grid('vane'); m = chart_mask('vane'); tooth = np.abs((v * 4) % 2 - 1); shade = .085 + .075 * step_(.40, .43, u + tooth * .20) - .085 * step_(.72, .75, u + tooth * .20) + .02 * (np.abs((v * 4) % 1 - .5) > .48)
col[m] = (shade[..., None] * [1.0, .96, .90] * (1 + noise(24, 2) * .12)[..., None])[m]; metal[m] = .6; rough[m] = .48
dm = chart_mask('duct'); du = grid('duct')[0]
col[dm] = (lin((120, 124, 127)) * np.interp(du[0], [0, .1, .25, .5, 1], [.8, .55, .22, .05, .01])[None, :, None] * np.ones((SIZE, 1, 1)))[dm]; metal[dm] = 0; rough[dm] = .7
# What stands behind the mouth, in its shade
deep = chart_mask('body') & (S > 5.0) & (S < 7.36) & (nor[..., 1] < .3) & (Y < .02)
col[deep] *= (1 - .93 * step_(5.0, 5.7, S))[..., None][deep]

for name, c, ro, me in (('white', (196, 199, 198), .45, 0), ('rubber', (28, 28, 29), .9, 0), ('steel', (120, 122, 125), .35, .9), ('dark', (14, 14, 15), .55, 0), ('frame', (112, 117, 121), .5, .25),
                        ('seat', (34, 36, 35), .8, 0), ('helmet', (118, 120, 120), .35, .1), ('suit', (72, 78, 60), .9, 0), ('chrome', (210, 212, 215), .12, 1), ('doorIn', (196, 198, 194), .6, 0), ('mark', (150, 154, 156), .7, 0), ('liner', (74, 70, 64), .7, .2)):
    m = chart_mask(name); col[m] = lin(c); rough[m] = ro; metal[m] = me; ao[m] = 1

save_textures(f'{OUT}/f22', col, line, rivet, ao, rough, metal, ['nozzle', 'vane'])
save_mesh(f'{OUT}/f22', CG, ('gearN', 'wheelN', 'tag'))
