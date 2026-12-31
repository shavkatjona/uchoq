"""Builds the fighter: python tools/build_jet.py public

Shape, panel lines, paint and dirt are all made here from numbers, so nobody else's licence is
involved. The proportions are those of a light single-engine fighter: 15 m long, 9.6 m span.
Writes jet.json (mesh with named moving parts), jet-color.webp, jet-normal.webp, jet-orm.webp.

Coordinates while building: s = metres behind the nose, x = right, y = up from the wing plane.
"""
import sys
from jetkit import *

OUT, CG = sys.argv[1], 8.0
R.update(body=(4, 4, 2040, 500), wingT=(4, 512, 640, 520), wingB=(652, 512, 640, 520), stab=(1300, 512, 360, 270),
         finR=(4, 1040, 700, 330), finL=(712, 1040, 700, 330), intake=(4, 1378, 1300, 260), nozzle=(1420, 1040, 420, 330),
         ventral=(1668, 512, 260, 130), brake=(1668, 650, 150, 90), base=(1312, 1378, 730, 100), store=(1312, 1486, 730, 60),
         duct=(1312, 1554, 500, 84))


R.update(lume=(724, 1650, 64, 64), strap=(796, 1650, 64, 64)); SW.extend(['lume', 'strap'])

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

hull('body', 'body', ST, section, 26, 14)



# Air intake: a thin lip under the cockpit, its duct, and the belly behind it.
INTAKE = [(4.40, .700, .285, -.800, 2.7), (4.46, .735, .315, -.800, 2.7), (5.2, .765, .345, -.785, 2.8), (6.5, .780, .395, -.735, 2.8),
          (8.2, .760, .430, -.640, 2.6), (10.0, .690, .400, -.500, 2.4), (11.6, .55, .30, -.36, 2.2), (12.6, .40, .18, -.28, 2)]
loft('body', 'intake', INTAKE, 24, 5,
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
CHART.update(wingT=lambda s, x: ((s - 6.35) / 4.5, (x - .95) / 3.75), stab=lambda s, x: ((s - 11.9) / 2.8, (x - 1.0) / 2.0),
             finR=lambda s, y: ((s - 8.8) / 5.6, 1 - (y - .55) / 2.65), ventral=lambda s, y: ((s - 10.8) / 1.8, y / .65))
flat = lambda x, s, y: np.stack([x, y, s], -1)
wing = lambda x: (6.55 + (x - 1.05) * .839, 10.76 - (6.55 + (x - 1.05) * .839))
W = dict(plan=wing, chart='wingT', two=('wingT', 'wingB'), t=.042, place=flat, camber=.008)
TIP, FL0, FL1, HL = 4.62, 1.18, 3.45, .79
hinge = lambda x, c: np.array([x, 0, wing(x)[0] + c * wing(x)[1]])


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

# ---------------------------------------------------------------- small things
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

# Small things that give away the size: identification blades ahead of the canopy, flow probes, needles that shed static
for x in (-.085, -.03, .03, .085): plate('body', 'frame', [(x, .345, 2.06), (x, .352, 2.17), (x, .43, 2.19), (x, .43, 2.13)], .008)
for s0, y0 in ((1.05, -.12), (1.95, -.10)): rod('body', 'steel', (.29 if s0 < 1.5 else .43, y0, s0), (.39 if s0 < 1.5 else .52, y0 - .01, s0 + .03), .016, .010, 6)
for x in (3.62, 3.95, 4.3): rod('body', 'dark', (x, 0, 10.74), (x + .02, 0, 11.0), .007, .003, 4)
for y in (2.80, 2.95, 3.08): rod('fin', 'dark', (0, y, fin(np.float64(y))[0] + fin(np.float64(y))[1] - .01), (0, y, fin(np.float64(y))[0] + fin(np.float64(y))[1] + .2), .007, .003, 4)
# Pale strips that glow at night, on the nose, behind the cockpit and on the fin
for s0, s1, x, y in ((1.95, 2.45, .452, -.03), (6.3, 6.9, 1.02, .02)): plate('body', 'lume', [(x, y, s0), (x + .035 * (s0 < 3), y, s1), (x + .035 * (s0 < 3), y + .055, s1), (x, y + .055, s0)], .012)
for x in (-.062, .062): plate('fin', 'lume', [(x * .75, 2.62, 12.62), (x * .75, 2.62, 13.15), (x * .75, 2.68, 13.15), (x * .75, 2.68, 12.62)], .012)

# Landing gear. Ground is at y = -2 with the legs at full length.
N0 = dict(pivot=(0, -1.0, 6.35), axis=(1, 0, 0))
oleo('gearN', (0, -1.0, 6.35), (0, -1.60, 6.14), .066, .66, **N0)
rod('gearN', 'white', (0, -1.25, 6.27), (0, -1.05, 6.95), .032, m=10); rod('gearN', 'alloy', (0, -1.17, 6.54), (0, -1.13, 6.66), .042, m=10)
rod('gearN', 'white', (-.145, -1.44, 6.19), (.145, -1.44, 6.19), .040, m=12)
for x in (-.138, .138): rod('gearN', 'white', (x, -1.42, 6.18), (x, -1.745, 6.1), .030, .024, m=10); rod('gearN', 'steel', (x * .94, -1.745, 6.10), (x * 1.14, -1.745, 6.10), .030, m=10)
wheel('gearN', 0, 6.1, .255, .08)
scissors('gearN', (0, -1.26, 6.33), (0, -1.48, 6.25), (0, -1.38, 6.45), .05)
hose('gearN', [(.05, -1.02, 6.42), (.085, -1.2, 6.36), (.07, -1.35, 6.27), (.12, -1.5, 6.22)], .009)
for x in (-.07, .07): rod('gearN', 'alloy', (x, -1.20, 6.22), (x, -1.20, 6.13), .052, .060, m=16); rod('gearN', 'chrome', (x, -1.20, 6.134), (x, -1.20, 6.122), .050, m=16)
M0 = dict(pivot=(.55, -.92, 9.55), axis=(0, 0, 1))
oleo('gearR', (.55, -.92, 9.55), (1.05, -1.62, 9.62), .074, .70, **M0)
rod('gearR', 'white', (.70, -.80, 9.15), (1.00, -1.42, 9.55), .040, m=10); rod('gearR', 'alloy', (.88, -1.17, 9.39), (.92, -1.25, 9.44), .050, m=10)
rod('gearR', 'white', (.35, -.98, 9.9), (.92, -1.40, 9.68), .038, m=10); rod('gearR', 'alloy', (1.0, -1.655, 9.62), (1.12, -1.655, 9.62), .052, m=12)
rod('gearR', 'white', (1.01, -1.54, 9.61), (1.065, -1.68, 9.62), .060, m=12)
wheel('gearR', 1.18, 9.62, .345, .11, -1)
scissors('gearR', (.84, -1.36, 9.68), (1.02, -1.60, 9.69), (1.0, -1.44, 9.86), .045)
hose('gearR', [(.60, -.90, 9.64), (.76, -1.10, 9.70), (.92, -1.36, 9.72), (1.06, -1.50, 9.74)], .011); hose('gearR', [(.62, -.93, 9.47), (.80, -1.18, 9.48), (.96, -1.40, 9.49), (1.06, -1.54, 9.52)], .009)
# Doors: hinged along the belly
door('doorNR', 'intake', [(.22, -1.05, 5.75), (.22, -1.05, 7.2), (.27, -1.42, 7.1), (.27, -1.42, 5.85)], .03, pivot=(.22, -1.05, 6.5), axis=(0, 0, 1))
door('doorR', 'intake', [(.78, -.70, 8.75), (.78, -.66, 10.3), (1.06, -1.05, 10.25), (1.06, -1.08, 8.85)], .03, pivot=(.78, -.68, 9.5), axis=(0, 0, 1))

# Open wheel wells: sheets that lie just outside the belly and show only while the doors are open. They follow the round of the belly
# from x0 out to where the door hangs, at the height y1.
LOFT = np.array(INTAKE)


def well(name, x0, y1, s0, s1, flat=False):
    S_ = np.linspace(s0, s1, 14); P = np.zeros((14, 10, 3))
    for i, q in enumerate(S_):
        r = ring([[q, *(PchipInterpolator(LOFT[:, 0], LOFT[:, k])(q) for k in (1, 2, 3, 4))]], 1200)[0]
        lo = np.searchsorted(r[:, 0], x0) if x0 else 0
        hi = np.searchsorted(r[:, 0], y1) if flat else np.searchsorted(r[:, 1], y1)
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(r[lo:hi + 1, :2], axis=0).T))]; at = np.linspace(0, d[-1], 10)
        P[i, :, 0], P[i, :, 1], P[i, :, 2] = np.interp(at, d, r[lo:hi + 1, 0]), np.interp(at, d, r[lo:hi + 1, 1]), q
    n = grid_normals(P); n = n * (-1 if n[7, 4, 1] > 0 else 1); P[..., :2] += .012 * n[..., :2]
    if not x0: P[:, 0, 0] = 0
    add(name, P, rect('dark', np.full((14, 10), .5), np.full((14, 10), .5)), flip=grid_normals(P)[7, 4, 1] > 0)


well('wellN', 0, .21, 5.78, 7.15, flat=True); well('wellR', .30, -.69, 8.72, 10.28)

# ---------------------------------------------------------------- cockpit
loft('glass', 'frame', [(2.32, .03, .04, .40), (2.55, .17, .22, .40), (3.05, .335, .55, .40), (3.65, .425, .82, .40), (4.25, .455, .93, .40), (4.85, .445, .91, .40), (5.45, .395, .80, .40), (6.02, .352, .705, .40)], 26, 5)
for s0, w, h in ((4.93, .4485, .908),):
    P = ring([(s0, w + .0, h, .40), (s0 + .005, w + .012, h + .012, .40), (s0 + .075, w + .010, h + .010, .40), (s0 + .08, w - .003, h - .003, .40)], 20, start=0)
    add('body', P, rect('frame', np.full(P.shape[:2], .5), np.full(P.shape[:2], .5)), flip=grid_normals(P)[1, 3, 0] < 0)
rod('body', 'seat', (0, .45, 5.0), (0, 1.02, 5.12), .19, .17, 8)
rod('body', 'seat', (0, .98, 5.06), (0, 1.17, 5.10), .15, .11, 8)
loft('body', 'suit', [(4.58, .10, .10, .55), (4.62, .19, .20, .56), (4.74, .25, .26, .55), (4.86, .22, .25, .56), (4.92, .1, .12, .56)], 14, 3)
# Arms bent to the stick and the throttle, gloves, mask, hose and straps
rod('body', 'suit', (.22, .73, 4.76), (.335, .53, 4.66), .068, .058, 10); rod('body', 'suit', (.335, .53, 4.66), (.33, .47, 4.36), .058, .045, 10)
rod('body', 'dark', (.33, .47, 4.37), (.325, .48, 4.24), .045, .035, 8)
rod('body', 'dark', (0, .885, 4.60), (0, .865, 4.50), .062, .045, 10); rod('body', 'dark', (0, .85, 4.53), (.09, .62, 4.55), .022, .022, 8)
plate('body', 'strap', [(.07, .74, 4.545), (.11, .74, 4.56), (.10, .46, 4.545), (.06, .46, 4.53)], .012)
rod('body', 'dark', (0, .42, 3.35), (0, .66, 3.55), .30, .22, 10)
th, ph = np.meshgrid(np.linspace(0, np.pi, 12), np.linspace(0, np.pi, 12), indexing='ij')
P = np.stack([.135 * np.sin(th) * np.sin(ph), .955 + .15 * np.cos(th), 4.72 - .165 * np.sin(th) * np.cos(ph)], -1)
visor = (P[..., 2] < 4.68) & (P[..., 1] < 1.0)
uvh = np.where(visor[..., None], rect('dark', th * 0 + .5, th * 0 + .5), rect('helmet', th * 0 + .5, th * 0 + .5))
add('body', P, uvh, flip=grid_normals(P)[6, 6, 0] < 0)

# ================================================================ texture
pos, nor, hit = rasterise()
pos, nor, ao = ambient(pos, nor, hit)
X, Y, S = pos[..., 0], pos[..., 1], pos[..., 2]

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
line, rivet, tone = drawn()
# Real seams are 2 mm gaps: seen mostly as a faint line with dirt in it, not as a drawn grid.
line = line * np.clip(.62 + noise(24, 24) * .22, .25, 1)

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
trail = seep(line)
grime = np.clip(gaussian_filter(line, 3.2) * 1.0 + trail * .55 + .10 * np.clip(noise(30, 14), 0, 3), 0, .75)
aft = step_(11.2, 14.2, S) * .28 * chart_mask('body', 'stab', 'finR', 'finL', 'base', 'brake')
grime = np.clip(grime + aft, 0, .8) * (~chart_mask('nozzle', 'store', 'duct'))
col = col * (1 - grime[..., None] * .55) + lin((46, 43, 39)) * grime[..., None] * .16
# Bare edges where rain and dust hit first
for chart, edge in (('wingT', wing), ('wingB', wing)):
    m = chart_mask(chart); le, ch = edge(np.clip(X, 1.05, 4.62)); q = (S - le) / ch
    e = m * step_(.022, .004, q + np.clip(noise(4, 4), -1, 2) * .004); col = col * (1 - e[..., None] * .5) + lin((178, 182, 186)) * e[..., None] * .5; metal = np.maximum(metal, e * .4)
col *= (1 - line * .42 - rivet * .13)[..., None]
col *= (.8 + .2 * ao)[..., None]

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
for chart, mir in (('finR', False), ('finL', True)):
    tag = Image.new('L', (360, 130), 0); g = ImageDraw.Draw(tag); g.text((180, 65), 'JG 07', font=font(104), fill=255, anchor='mm')
    # The right side is seen with the nose to the right, so its picture runs backwards in the atlas.
    if not mir: tag = tag.transpose(Image.FLIP_LEFT_RIGHT)
    q = px(chart, *CHART['finR'](12.35, 1.62)); marks.paste(tag, (int(q[0] * 2 - 180), int(q[1] * 2 - 65)))
mk = np.asarray(marks.resize((SIZE, SIZE), Image.BOX), float) / 255 * .8
col = col * (1 - mk[..., None]) + lin((52, 56, 61)) * mk[..., None]
# Warning triangles at the cockpit, a rescue arrow, and paint touched up by hand in slightly other greys
fix = Image.new('L', (SIZE, SIZE), 0); G = ImageDraw.Draw(fix)
for _ in range(120):
    x0, y0 = rnd.integers(0, SIZE, 2); w0, h0 = rnd.integers(5, 34), rnd.integers(4, 18); G.rounded_rectangle([x0, y0, x0 + w0, y0 + h0], 3, fill=int(rnd.integers(60, 200)))
fx = gaussian_filter(np.asarray(fix, float) / 255, 1.2) * chart_mask('body', 'wingT', 'wingB', 'stab', 'finR', 'finL', 'intake', 'base'); fx *= .16 * np.sign(noise(50, 50)); col *= (1 + fx)[..., None]
warn = Image.new('RGBA', (SIZE * 2, SIZE * 2)); G = ImageDraw.Draw(warn)
for a0, v0 in ((4.62, .36), (5.05, .38)):
    q = px('body', s(a0), v0); G.polygon([(q[0] * 2 - 13, q[1] * 2 - 11), (q[0] * 2 + 13, q[1] * 2 - 11), (q[0] * 2, q[1] * 2 + 12)], fill=(150, 34, 26, 255)); G.polygon([(q[0] * 2 - 6, q[1] * 2 - 7), (q[0] * 2 + 6, q[1] * 2 - 7), (q[0] * 2, q[1] * 2 + 4)], fill=(196, 198, 194, 255))
q = px('body', s(3.55), .40); G.polygon([(q[0] * 2 - 26, q[1] * 2 - 5), (q[0] * 2 + 8, q[1] * 2 - 5), (q[0] * 2 + 8, q[1] * 2 - 11), (q[0] * 2 + 26, q[1] * 2), (q[0] * 2 + 8, q[1] * 2 + 11), (q[0] * 2 + 8, q[1] * 2 + 5), (q[0] * 2 - 26, q[1] * 2 + 5)], fill=(176, 138, 30, 255))
wa = np.asarray(warn.resize((SIZE, SIZE), Image.BOX), float); col = col * (1 - wa[..., 3:] / 255 * .85) + lin(wa[..., :3]) * wa[..., 3:] / 255 * .85
walk = Image.new('L', (SIZE, SIZE), 0); G = ImageDraw.Draw(walk)
uv = lambda x, c: CHART['wingT'](wing(x)[0] + c * wing(x)[1], x)
for pts in ([(1.35, .2), (1.35, .76)], [(2.3, .22), (2.3, .76)]):
    q = [px('wingT', *uv(*p)) for p in pts]; n = 26
    for k in range(0, n, 2):
        G.line([tuple(np.array(q[0]) + (np.array(q[1]) - q[0]) * (k + e) / n) for e in (0, 1)], fill=120, width=1)
wk = np.asarray(walk, float)[..., None] / 255; col = col * (1 - wk) + lin((40, 43, 47)) * wk

for n, c, ro, me in (('lume', (176, 184, 138), .6, 0), ('strap', (96, 92, 74), .8, 0), ('white', (178, 181, 180), .45, 0), ('rubber', (28, 28, 29), .9, 0), ('steel', (120, 122, 125), .35, .9), ('dark', (20, 20, 21), .8, 0), ('frame', (78, 83, 88), .55, 0),
                     ('seat', (38, 40, 38), .8, 0), ('helmet', (128, 131, 132), .32, 0), ('suit', (54, 60, 44), .9, 0), ('chrome', (210, 212, 215), .12, 1), ('doorIn', (196, 198, 194), .6, 0)):
    m = chart_mask(n); col[m] = lin(c); rough[m] = ro; metal[m] = me; ao[m] = 1

save_textures(f'{OUT}/jet', col, line, rivet, ao, rough, metal, ['nozzle'])
save_mesh(f'{OUT}/jet', CG, ('gearN', 'wheelN', 'rudder', 'fin'))
