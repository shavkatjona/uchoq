"""Builds the F-35A: python tools/build_f35.py public

Shape, panel lines and coating are made here from numbers. Span, length, wing area, sweep, tail span
and wheel base follow published figures (Lockheed Martin F-35 Fast Facts 2020; Virginia Tech F-35A study 2011);
where everything sits was measured in 2026 from public photographs on Wikimedia Commons (one square from below,
four from the side, solved together); the body's cross-sections in between are still estimated by eye.
Writes f35.json (mesh with named moving parts), f35-color.webp, f35-normal.webp, f35-orm.webp.
"""
import sys
from jetkit import *

OUT, CG = sys.argv[1], 8.8
R.update(body=(4, 4, 2040, 500), wingT=(4, 512, 700, 520), wingB=(712, 512, 700, 520), stab=(1420, 512, 400, 270),
         finR=(4, 1040, 640, 330), finL=(652, 1040, 640, 330), intake=(4, 1378, 900, 260), nozzle=(1300, 1040, 420, 330),
         boom=(912, 1378, 560, 130), gun=(912, 1516, 330, 90), duct=(1250, 1516, 500, 110),
         under=(1728, 1040, 300, 200), doors=(1728, 1250, 300, 120), eots=(724, 1650, 64, 64), mark=(796, 1650, 64, 64), liner=(868, 1650, 64, 64))
SW.append('eots'); SW.append('mark'); SW.append('liner')

# ---------------------------------------------------------------- fuselage
# s; top; upper corner x, y; sharp edge x, y; lower corner x, y; bottom
T0, X1, Y1, XE, YE, X3, Y3, B0 = curve([
    (0.00, -.090, .006, -.092, .012, -.10, .006, -.108, -.110),
    (0.10, -.035, .040, -.048, .072, -.10, .045, -.150, -.165),
    (0.35, .040, .110, .015, .190, -.098, .120, -.230, -.255),
    (0.80, .140, .190, .100, .335, -.090, .215, -.340, -.380),
    (1.40, .245, .260, .195, .480, -.080, .315, -.460, -.515),
    (2.10, .335, .310, .275, .590, -.065, .395, -.565, -.630),
    (2.80, .415, .400, .360, .715, -.045, .500, -.670, -.740),
    (3.60, .450, .500, .420, .810, -.020, .600, -.760, -.830),
    (4.40, .480, .590, .450, .870, .000, .670, -.830, -.910),
    (5.00, .520, .680, .470, .920, .040, .720, -.880, -.960),
    (5.50, .620, .800, .500, .980, .100, .780, -.920, -1.00),
    (5.78, .660, .870, .510, 1.620, .165, 1.120, -.945, -1.02),
    (7.00, .720, .950, .540, 1.710, .125, 1.180, -.98, -1.05),
    (8.50, .740, 1.00, .560, 1.740, .095, 1.190, -.98, -1.06),
    (10.0, .740, .980, .540, 1.740, .075, 1.120, -.940, -1.02),
    (11.5, .710, .920, .490, 1.700, .055, .980, -.830, -.920),
    (12.4, .680, .820, .460, 1.560, .040, .800, -.700, -.790),
    (12.85, .660, .660, .440, 1.240, .030, .660, -.600, -.700),
    (13.10, .645, .490, .450, .690, -.010, .480, -.460, -.660),
    (13.35, .630, .470, .430, .650, -.015, .460, -.440, -.645)])
# The top was first drawn with the canopy too far back; this says which old station now stands at s.
OLD = PchipInterpolator([0, 1.2, 1.87, 3.35, 4.70, 5.5, 14], [0, 1.45, 2.42, 4.65, 5.45, 5.6, 14.1])
NEW = PchipInterpolator([0, 1.45, 2.42, 4.65, 5.62, 14.1], [0, 1.2, 1.87, 3.35, 4.70, 13.2])
SPINE_W, SPINE_T = curve([(3.95, .30, .30), (4.25, .40, .80), (4.6, .47, 1.09), (5.2, .49, 1.10), (7.0, .50, 1.08),
                          (9.0, .48, 1.03), (11.0, .42, .98), (12.2, .34, .84), (13.0, .24, .66), (13.4, .2, .5)])


def section(s, m):
    f = lambda c: float(c(s)); g = lambda c: float(c(OLD(s))) if s < 5.5 else f(c)
    k = np.interp(s, [0, 1, 5, 7], [1.1, 1.0, .9, .85])
    top = outline([(0, g(T0)), (min(g(X1), f(XE) - .02), g(Y1)), (f(XE), f(YE))], 400, k)
    low = outline([(0, f(B0)), (f(X3), f(Y3)), (f(XE), f(YE))], 400, k * .8)
    if s > 3.95: top[:, 1] = smax(top[:, 1], hump(top[:, 0], f(SPINE_W), f(SPINE_T), .2, 2.1), .10)
    # Two weapon bays swell the belly on either side of a flatter middle.
    low[:, 1] -= .075 * np.exp(-((low[:, 0] - .70) / .27) ** 2) * step_(5.0, 6.2, s) * step_(10.4, 9.0, s)
    # The swelling ahead of each intake pushes slow air aside; it is part of the skin, without an edge.
    low[:, 0] += .15 * np.exp(-((low[:, 1] + .34) / .23) ** 2) * step_(3.0, 4.5, s) * step_(5.4, 4.8, s) * np.clip(low[:, 0] / .5, 0, 1) * np.clip((f(YE) - low[:, 1]) / .12, 0, 1)
    out = []
    for P in (top, low):
        P[:, 1] -= .12 * max(1 - s / 2.2, 0) ** 2       # the nose points a little down
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; q = np.linspace(0, d[-1], m)
        out.append(np.stack([np.interp(q, d, P[:, 0]), np.interp(q, d, P[:, 1])], -1))
    return out


ST = np.unique(np.r_[0, .03, .1, .2, np.linspace(.35, 12.8, 74), 5.50, 5.59, 5.69, 5.78, 12.85, 12.95, 13.05, 13.1, 13.2, 13.35])
hull('body', 'body', ST, section, 28, 14)

# Diverterless intake: a thin sleeve swept in two directions, its duct, and the bulge that turns slow air away.
lip = [(.62, .345), (1.46, .155), (1.055, -.865), (.50, -.830)]
swept = lambda P: np.clip((1.46 - P[..., 0]) * .515 - (P[..., 1] - .15) * .323, -.1, .85) * np.clip((5.4 - P[..., 2]) / 1.17, 0, 1)
tube('body', 'intake', [(4.23, lip), (4.28, [(.60, .375), (1.495, .160), (1.075, -.895), (.48, -.86)]), (4.7, [(.66, .43), (1.600, .172), (1.10, -.925), (.48, -.93)]),
                        (5.78, [(.86, .515), (1.634, .170), (1.135, -.952), (.45, -1.0)]), (5.86, [(.80, .42), (1.55, .12), (1.07, -.87), (.45, -.92)])], 9, 5, .45, (3.8, 6.1), swept)
tube('body', 'duct', [(4.23, lip), (4.31, [(.64, .310), (1.38, .125), (1.03, -.83), (.52, -.80)]), (5.0, [(.60, .22), (1.22, .06), (.95, -.72), (.50, -.70)]),
                      (6.2, [(.30, .15), (.95, .05), (.80, -.60), (.30, -.62)]), (6.22, [(.60, -.25), (.62, -.25), (.62, -.27), (.60, -.27)])], 9, 4, .45, (3.8, 6.3), swept, inward=True)
# Tail booms beside the nozzle carry the fins and the tailplanes.
tube('body', 'boom', [(11.0, [(.90, .40), (1.62, .10), (1.42, -.30), (.90, -.42)]), (12.4, [(.80, .46), (1.62, .10), (1.42, -.34), (.80, -.46)]),
                      (13.4, [(.74, .34), (1.52, .08), (1.38, -.28), (.74, -.36)]), (14.4, [(.86, .20), (1.44, .05), (1.32, -.18), (.86, -.22)]),
                      (15.5, [(1.00, .05), (1.30, .03), (1.27, -.05), (1.00, -.07)]), (15.52, [(1.14, 0), (1.15, 0), (1.15, -.01), (1.14, -.01)])], 7, 4, .7, (11.0, 15.6))
# The A model alone has a gun: its bulge sits over the left intake only.
blister('gun', 'gun', (-1.12, .30, 6.05), (.24, .27, 1.35), 24)
# Camera window under the nose, cut like a gem
a = np.array([[0, -.50, 1.72], [.13, -.49, 1.72], [.25, -.44, 1.78]]); b = np.array([[0, -.73, 1.98], [.15, -.72, 1.98], [.31, -.57, 2.02]])
c = np.array([[0, -.75, 2.34], [.17, -.74, 2.34], [.35, -.60, 2.36]]); d = np.array([[0, -.60, 2.80], [.13, -.59, 2.80], [.27, -.56, 2.80]])
for q in (a, b, c, d): q += [0, .075, -.45]
for p, q in ((a, b), (b, c), (c, d)):
    for i in (0, 1):
        P = np.array([[p[i], p[i + 1]], [q[i], q[i + 1]]]); n = np.cross(P[1, 0] - P[0, 0], P[0, 1] - P[0, 0]); n /= np.linalg.norm(n)
        n = n if n[1] < 0 else -n; g = grid_normals(P)[0, 0]
        u, w = np.meshgrid([.05, .95], [.05, .95], indexing='ij')
        add('body', P, rect('eots', u, w), np.broadcast_to(n, P.shape).copy() * (1 if g @ n > 0 else -1), flip=g @ n < 0)

# ---------------------------------------------------------------- wings, tails, fins
S0 = 6.44
wing = lambda x: (S0 + np.asarray(x) * .669, 6.38 - np.asarray(x) * .914)
CHART.update(wingT=lambda s, x: ((s - 6.75) / 5.85, (x - 1.35) / 4.05), stab=lambda s, x: ((s - 12.45) / 3.3, (x - .95) / 2.55),
             finR=lambda s, h: ((s - 11.0) / 4.0, 1 - (h + .55) / 2.75))
flat = lambda x, s, y: np.stack([x, y + .06 - (x - 1.4) * .012, s], -1)
W = dict(plan=wing, chart='wingT', two=('wingT', 'wingB'), t=.052, place=flat, camber=.007)
ROOT, FL0, FL1, TIP, HL, LE = 1.40, 2.00, 4.82, 5.25, .775, .135
hinge = lambda x, c: flat(np.float64(x), wing(x)[0] + c * wing(x)[1], np.float64(0))
# The root runs forward along the intake in a steeper edge. Drawn first: where the two overlap, the wing's paint counts.
front = lambda x: 7.95 - (2.26 - np.asarray(x)) * 1.755
blade('body', lambda x: (front(x), wing(x)[0] + .55 - front(x)), s0=1.50, s1=2.26, c0=0, c1=1, ns=5, nc=14, **{k: v for k, v in W.items() if k not in ('plan', 't')}, t=.16)
blade('body', s0=ROOT, s1=FL0, c0=0, c1=1, ns=3, nc=20, **W)
blade('body', s0=FL0, s1=FL1, c0=LE - .002, c1=HL, ns=10, nc=12, **W)
blade('body', s0=FL1, s1=TIP, c0=LE - .002, c1=1, ns=6, nc=14, **W)
blade('body', lambda x: (wing(TIP)[0] + (x - TIP) * 2.6, wing(TIP)[1] - (x - TIP) * 3.6), s0=TIP, s1=5.335, c0=0, c1=1, ns=3, nc=14, **{k: v for k, v in W.items() if k != 'plan'})
blade('slatR', s0=FL0 + .002, s1=TIP, c0=0, c1=LE, ns=12, nc=8, pivot=tuple(hinge(FL0, LE)), axis=axis(hinge(FL0, LE), hinge(TIP, LE)), **W)
blade('flapR', s0=FL0 + .002, s1=FL1 - .002, c0=HL - .002, c1=1, ns=8, nc=5, pivot=tuple(hinge(FL0, HL)), axis=axis(hinge(FL0, HL), hinge(FL1, HL)), **W)


def stab(x):
    le = 12.68 + np.maximum(x - 1.85, 0) * .669 + np.maximum(1.85 - x, 0) * .5; te = 15.66 - (x - 1.02) * .228
    return le, te - le


blade('stabR', stab, 'stab', .035, 1.04, 3.43, 0, 1, lambda x, s, y: np.stack([x, y + .0 * x, s], -1), 18, 14, pivot=(1.4, 0, 14.25), axis=(1, 0, 0))

CANT = np.radians(25); FX, FY = 1.23, .53
up = lambda h, s, y: np.stack([FX + h * np.sin(CANT) + y * np.cos(CANT), FY + h * np.cos(CANT) - y * np.sin(CANT), s], -1)
# Both edges lean back and the tip stays broad, about half as deep as the root; the tip is cut at an angle.
fin = lambda h: (11.70 + np.asarray(h) * .89, 2.27 - np.asarray(h) * .50)
F = dict(plan=fin, chart='finR', two=('finR', 'finL'), t=.045, place=up)
rud = lambda h: up(np.float64(h), fin(h)[0] + .70 * fin(h)[1], np.float64(0))
blade('body', s0=-.52, s1=.22, c0=0, c1=1, ns=4, nc=16, **F)
blade('body', s0=.22, s1=1.84, c0=0, c1=.6995, ns=8, nc=14, **F)
blade('body', s0=1.84, s1=2.00, c0=0, c1=1, ns=3, nc=16, **F)
blade('body', lambda h: (fin(2.00)[0] + (h - 2.00) * 1.6, fin(2.00)[1] - (h - 2.00) * 1.6), s0=2.00, s1=2.08, c0=0, c1=1, ns=3, nc=16, **{k: v for k, v in F.items() if k != 'plan'})
blade('rudderR', s0=.222, s1=1.838, c0=.697, c1=1, ns=6, nc=4, pivot=tuple(rud(.22)), axis=axis(rud(.22), rud(1.84)), **F)

# Tail letters, cut from strips. Each fin gets its own, so that both read the right way round.
GLYPH = {'J': [(0, 0, 1, 0), (1, 0, 1, 2), (0, 0, 0, .7)], 'G': [(1, 2, 0, 2), (0, 2, 0, 0), (0, 0, 1, 0), (1, 0, 1, 1), (1, 1, .5, 1)],
         '0': [(0, 0, 1, 0), (1, 0, 1, 2), (1, 2, 0, 2), (0, 2, 0, 0)], '3': [(0, 0, 1, 0), (1, 0, 1, 2), (1, 2, 0, 2), (.3, 1, 1, 1)],
         '5': [(0, 0, 1, 0), (1, 0, 1, 1), (1, 1, 0, 1), (0, 1, 0, 2), (0, 2, 1, 2)]}
for side in (1, -1):
    for word, h0, size in (('JG', .92, .20), ('035', .62, .10)):
        for k, ch in enumerate(word):
            for x0, y0, x1, y1 in GLYPH[ch]:
                d = np.array([x1 - x0, y1 - y0], float); d /= np.hypot(*d); e = np.array([-d[1], d[0]]) * .13; d = d * .13
                quad = np.array([[(x0, y0) - d + e, (x0, y0) - d - e], [(x1, y1) + d + e, (x1, y1) + d - e]]) + [(k - (len(word) - 1) / 2) * 1.6 - .5, 0]
                h = h0 + quad[..., 1] * size
                # Read from outside, the right fin's front is on the right, the left fin's on the left.
                q = fin(.95)[0] + .40 * fin(.95)[1] - side * quad[..., 0] * size
                c = np.clip((q - fin(h)[0]) / fin(h)[1], 0, 1)
                P = up(h, q, thick(c, .045) * fin(h)[1] + .004) * [side, 1, 1]; n = np.array([side * np.cos(CANT), -np.sin(CANT), 0])
                fl = grid_normals(P)[0, 0] @ n < 0
                add('tag', P, rect('mark', np.full((2, 2), .5), np.full((2, 2), .5)), np.broadcast_to(n * (-1 if fl else 1), P.shape).copy(), flip=fl)

# ---------------------------------------------------------------- nozzle: fifteen petals that end in teeth
PET, FINE = 15, 6
n = PET * FINE; a = np.radians(np.linspace(-90, 90, n + 1)); NY = -.015
zig = np.abs(((np.arange(n + 1) / (FINE)) % 2) - 1)          # 0 at a tooth's tip, 1 between two teeth


def pipe(st, name, flip):
    P = np.array([np.stack([np.cos(a) * (r - g * zig), NY + np.sin(a) * (r - g * zig), s - e * zig], -1) for s, r, g, e in st])
    L_ = np.linspace(0, 1, len(st))[:, None].repeat(n + 1, 1)
    add('nozzle', P, rect(name, L_, np.linspace(0, 1, n + 1)[None].repeat(len(st), 0)), flip=(np.sum(grid_normals(P)[1, n // 2] * [1, 0, 0]) > 0) == flip, pivot=(0, NY, 13.2))


pipe([(13.10, .625, 0, 0), (13.30, .634, .002, 0), (13.46, .628, .006, 0), (13.64, .608, .010, .01), (13.82, .580, .012, .05), (14.05, .540, .012, .17)], 'nozzle', False)
pipe([(14.05, .540, .012, .17), (14.04, .525, .012, .17), (13.75, .515, .010, .04), (13.40, .46, .004, 0), (12.55, .53, 0, 0)], 'liner', True)

# ---------------------------------------------------------------- landing gear, ground at y = -2
N0 = dict(pivot=(0, -.80, 3.98), axis=(1, 0, 0))
oleo('gearN', (0, -.70, 3.98), (0, -1.62, 4.07), .078, .66, **N0)
B0_ = dict(pivot=(0, -.80, 4.73), axis=(1, 0, 0))
for x in (-.07, .07): rod('braceN', 'white', (x * .6, -1.12, 4.04), (x * 1.6, -.80, 4.73), .026, **B0_)
rod('braceN', 'white', (-.10, -.90, 4.53), (.10, -.90, 4.53), .018)
rod('gearN', 'white', (-.175, -1.40, 4.06), (.175, -1.40, 4.06), .050, m=12)          # fork over the single wheel
for x in (-.165, .165): rod('gearN', 'white', (x, -1.37, 4.06), (x, -1.72, 4.1), .036, .028, m=10); rod('gearN', 'steel', (x * .95, -1.70, 4.10), (x * 1.12, -1.70, 4.10), .034, m=10)
wheel('gearN', 0, 4.10, .30, .095)
scissors('gearN', (0, -1.10, 4.10), (0, -1.38, 4.13), (0, -1.24, 4.30), .06)
rod('gearN', 'white', (-.13, -1.02, 3.93), (.13, -1.02, 3.93), .034)                   # steering motors
for x in (-.085, .085): rod('gearN', 'alloy', (x, -1.20, 3.93), (x, -1.20, 3.845), .058, .066, m=16); rod('gearN', 'chrome', (x, -1.20, 3.85), (x, -1.20, 3.838), .055, m=16)
hose('gearN', [(.05, -.78, 3.92), (.085, -.98, 3.95), (.07, -1.22, 4.0), (.13, -1.42, 4.0)], .010)
hose('gearN', [(-.06, -.80, 4.05), (-.09, -1.0, 4.07), (-.075, -1.25, 4.09)], .008)
M0 = dict(pivot=(1.16, -.80, 9.82), axis=(0, 0, 1))
oleo('gearR', (1.16, -.70, 9.82), (1.84, -1.50, 9.97), .100, .64, **M0)
rod('gearR', 'white', (1.77, -1.42, 9.955), (1.86, -1.60, 9.97), .072, .066, m=14)      # axle block
rod('gearR', 'alloy', (1.80, -1.58, 9.97), (1.97, -1.58, 9.97), .062, m=12)
rod('gearR', 'white', (.98, -.64, 10.47), (1.62, -1.22, 10.0), .046, .038, m=12); rod('gearR', 'alloy', (1.34, -.98, 10.26), (1.40, -1.03, 10.205), .058, m=12)
rod('gearR', 'white', (1.38, -.50, 9.90), (1.58, -1.12, 9.93), .040, m=12); rod('gearR', 'chrome', (1.36, -.62, 9.70), (1.60, -1.16, 9.88), .024)
scissors('gearR', (1.55, -1.24, 10.04), (1.81, -1.50, 10.06), (1.74, -1.32, 10.26), .055)
hose('gearR', [(1.20, -.66, 9.74), (1.36, -.96, 9.72), (1.58, -1.24, 9.80), (1.72, -1.34, 9.78), (1.86, -1.44, 9.83)], .012)
hose('gearR', [(1.30, -.72, 10.0), (1.46, -.98, 10.04), (1.66, -1.24, 10.07), (1.86, -1.40, 10.12)], .010)
wheel('gearR', 2.04, 9.97, .42, .135, -1)
door('doorNR', 'doors', [(.26, -.70, 2.40), (.26, -.84, 4.20), (.40, -1.26, 4.12), (.40, -1.14, 2.50)], .025, 3, 'frame', pivot=(.26, -.77, 3.3), axis=(0, 0, 1))
door('doorR', 'doors', [(1.50, -.34, 8.95), (1.50, -.34, 10.70), (1.80, -1.02, 10.50), (1.80, -1.02, 9.15)], .03, 4, 'frame', 4, pivot=(1.50, -.34, 9.8), axis=(0, 0, 1))

# Open wheel wells: dark sheets that lie just outside the skin and show only while the doors are open
def well(name, x0, x1, s0, s1):
    S_, X_ = np.linspace(s0, s1, 14), np.linspace(x0, x1, 8)
    P = np.zeros((14, 8, 3))
    for i, q in enumerate(S_):
        low = section(q, 60)[1]; o = np.argsort(low[:, 0]); P[i] = np.stack([X_, np.interp(X_, low[o, 0], low[o, 1]) - .012, np.full(8, q)], -1)
    add(name, P, rect('dark', np.full((14, 8), .5), np.full((14, 8), .5)), flip=grid_normals(P)[7, 4, 1] > 0)


well('wellN', 0, .25, 2.42, 4.20)
well('wellR', .86, 1.36, 9.00, 10.65)

# ---------------------------------------------------------------- cockpit
GL = [(float(NEW(a)), *b) for a, *b in [(2.42, .03, .03, .36), (2.62, .17, .15, .36), (3.05, .33, .36, .36), (3.55, .43, .57, .37), (4.10, .48, .72, .38), (4.65, .495, .775, .38), (5.15, .485, .76, .38), (5.62, .475, .735, .38)]]
loft('glass', 'frame', GL, 26, 5)
gt = np.array(GL); wid, hei = PchipInterpolator(gt[:, 0], gt[:, 1]), PchipInterpolator(gt[:, 0], gt[:, 2])
P = ring([(s, float(wid(s)) + o, float(hei(s)) + o, .375) for s, o in ((2.76, -.004), (2.765, .010), (2.86, .010), (2.865, -.004))], 24, start=0)
add('body', P, rect('dark', np.full(P.shape[:2], .5), np.full(P.shape[:2], .5)), flip=grid_normals(P)[1, 3, 0] < 0)
pilot(.865, 3.32)
# Shroud over the screens, and the sticks at the pilot's sides
rod('body', 'dark', (0, .30, 2.30), (0, .47, 2.74), .30, .30, 18); rod('body', 'hole', (-.24, .56, 2.78), (.24, .56, 2.78), .012, m=6)
for x in (-.33, .33): rod('body', 'frame', (x, .34, 3.1), (x, .34, 3.62), .055, m=8)

# ================================================================ coating
pos, nor, hit = rasterise()
pos, nor, ao = ambient(pos, nor, hit)
X, Y, S = pos[..., 0], pos[..., 1], pos[..., 2]
s = lambda m: m / 14
edges = Image.new('L', (SIZE * 2,) * 2, 0); E = ImageDraw.Draw(edges)     # light filler strips along the seams


def tape(chart, pts, w=9, val=255):
    E.line([tuple(2 * c for c in px(chart, *p)) for p in pts], fill=val, width=w, joint='curve')


def saw(chart, u0, v0, u1, v1, teeth=6, deep=.35, across=True):
    """Doors and panels end in teeth, so that radar waves bounce off to the side."""
    x, y, w, h = R[chart]; pts = []
    if across:                                  # an edge running round the body
        k = np.linspace(v0, v1, 2 * teeth + 1); d = abs(v1 - v0) * h / teeth * deep / w
        pts = [(u0 + (d if i % 2 else 0), v) for i, v in enumerate(k)]
    else:
        k = np.linspace(u0, u1, 2 * teeth + 1); d = abs(u1 - u0) * w / teeth * deep / h
        pts = [(u, v0 + (d if i % 2 else 0)) for i, u in enumerate(k)]
    tape(chart, pts); seam(chart, pts, False)


def bay(chart, u0, v0, u1, v1, teeth=4):
    saw(chart, u0, v0, u0, v1, teeth); saw(chart, u1, v0, u1, v1, teeth)
    for v in (v0, v1): tape(chart, [(u0, v), (u1, v)], 7); seam(chart, [(u0, v), (u1, v)], False)


frames = [1.45, 2.4, 3.4, 4.6, 5.78, 7.1, 8.3, 9.5, 10.7, 11.9, 13.0]
for a0, a1 in zip(frames, frames[1:]):
    for v0, v1 in zip([0, .14, .3, .5, .7, .86], [.14, .3, .5, .7, .86, 1]): tile('body', s(a0), v0, s(a1), v1, rnd.normal(0, 5))
saw('body', s(1.45), 0, s(1.45), 1, 14, .3)
for f in (5.78, 8.3, 10.7, 13.0): saw('body', s(f), .02, s(f), .46, 7, .3)
for f in (4.6, 10.9, 12.4): saw('body', s(f), .54, s(f), .98, 7, .3)
for u, v0, w, h in ((6.4, .16, .7, .10), (7.6, .17, .55, .08), (8.6, .15, .8, .11), (9.9, .17, .6, .09), (11.1, .13, .8, .10), (12.0, .05, .5, .06), (4.75, .20, .8, .09), (6.9, .32, .9, .09), (9.0, .33, .7, .08),
                    (2.6, .33, .55, .08), (2.65, .62, .5, .09), (1.85, .17, .4, .12), (11.3, .62, .6, .10), (11.2, .80, .7, .10), (3.5, .30, .7, .07), (4.45, .62, .6, .10), (12.2, .86, .5, .09)):
    bay('body', s(u), v0, s(u + w), v0 + h, 2)
# Weapon bays: two long pairs of doors along the belly; nose wheel door ahead of them
for v0, v1 in ((.70, .795), (.80, .895)): bay('body', s(5.1), v0, s(9.0), v1, 3)
bay('body', s(2.40), .885, s(4.22), 1.0, 3); bay('body', s(8.98), .56, s(10.68), .69, 3)
saw('intake', .12, 0, .12, 1, 9, .3); saw('intake', .62, 0, .62, 1, 9, .3); bay('intake', .25, .34, .5, .46, 2)
saw('boom', .25, 0, .25, 1, 6, .25); saw('boom', .6, 0, .6, 1, 6, .25); saw('gun', .3, 0, .3, 1, 4, .3); hatch('gun', .02, .05, .12, .45, False)
for chart in ('wingT', 'wingB'):
    uv = lambda x, c: CHART['wingT'](wing(x)[0] + c * wing(x)[1], x)
    ribs, spars = [1.72, 2.5, 3.3, 3.92, 4.6, TIP], [LE, .36, .56, HL]
    for a0, a1 in zip(ribs, ribs[1:]):
        for c0, c1 in zip(spars, spars[1:]): T.polygon([px(chart, *uv(q, c)) for q, c in ((a0, c0), (a1, c0), (a1, c1), (a0, c1))], fill=int(128 + rnd.normal(0, 4)))
    seam(chart, [uv(1.4, LE), uv(TIP, LE)], False, 3); seam(chart, [uv(FL0, HL), uv(FL1, HL)], False, 3)
    for x in (FL0, FL1): seam(chart, [uv(x, HL), uv(x, 1)], False, 3)
    tape(chart, [uv(1.4, LE + .02), uv(TIP, LE + .02)], 12); tape(chart, [uv(FL0, HL - .02), uv(TIP, HL - .02)], 10)
    tape(chart, [uv(1.4, .985), uv(TIP, .985)], 10); tape(chart, [uv(TIP, 0), uv(TIP, 1)], 8)
    for x, c in ((2.45, .30), (3.3, .52), (4.3, .42)):          # panels cut parallel to the wing's edges
        q = [uv(x + dx, c + dc) for dx, dc in ((-.28, .06), (0, -.02), (.28, .06), (.28, .15), (0, .07), (-.28, .15), (-.28, .06))]; tape(chart, q, 6, 200); seam(chart, q, False)
    if chart == 'wingB':
        for x in (2.35, 3.45): bay(chart, uv(x, .3)[0], uv(x, .3)[1] - .02, uv(x, .62)[0], uv(x, .62)[1] + .02, 2)
sv = lambda x, c: CHART['stab'](stab(np.float64(x))[0] + c * stab(np.float64(x))[1], x)
for c in (.10, .93): tape('stab', [sv(x, c) for x in np.linspace(1.9, 3.35, 8)], 10); seam('stab', [sv(x, c) for x in np.linspace(1.9, 3.35, 8)], False)
bay('stab', *sv(1.7, .42), *sv(2.2, .72), 2)
for chart in ('finR', 'finL'):
    q = lambda h, c: CHART['finR'](fin(h)[0] + c * fin(h)[1], h)
    for c in (.10, .68): tape(chart, [q(-.1, c), q(2.05, c)], 10); seam(chart, [q(-.1, c), q(2.05, c)], False)
    seam(chart, [q(.22, .70), q(1.84, .70)], False, 3)
    for h in (.22, 1.84): seam(chart, [q(h, .70), q(h, 1)], False, 3); tape(chart, [q(h, .1), q(h, .69)], 7)
    tape(chart, [q(.22, .97), q(1.84, .97)], 8)
line, rivet, tone = drawn()
strip = gaussian_filter(np.asarray(edges.resize((SIZE, SIZE), Image.BOX), float) / 255, .5)

# One grey all over, belly included
GREY, PALE = lin((102, 105, 107)), lin((127, 130, 131))
col = np.empty((SIZE, SIZE, 3)); col[:] = GREY
col *= (1 + tone * .5 + noise(70, 50) * .030 + noise(2, 2) * .014 + noise(30, 2) * .018)[..., None]
col = col * (1 - strip[..., None] * .42) + PALE * strip[..., None] * .42
radome = chart_mask('body') & (S < 1.45); col[radome] = (col * .35 + lin((113, 115, 116)) * .65)[radome]
# Leading edges of wings and tails wear a lighter absorbent strip.
for chart, plan, lo, hi in (('wingT', wing, 1.4, 5.3), ('wingB', wing, 1.4, 5.3), ('stab', stab, 1.4, 3.2)):
    le, ch = plan(np.clip(X, lo, hi)); e = chart_mask(chart) * step_(.060, .052, (S - le) / ch)
    col = col * (1 - e[..., None] * .7) + PALE * e[..., None] * .7
sill = chart_mask('body') & (S > 1.83) & (S < 4.72) & (nor[..., 1] > .1) & (X < np.where(S < 4.68, wid(np.clip(S, 1.87, 4.70)), 0) + .012)
col[sill] = lin((22, 23, 25))
# The canopy's rim has a pale toothed seal.
rim = chart_mask('body') & (S > 1.76) & (S < 4.71) & (nor[..., 1] > 0) & ~sill & (X < wid(np.clip(S, 1.87, 4.70)) + .045 + .018 * np.abs((S * 4) % 2 - 1))
col[rim] = (col * .4 + PALE * .6)[rim]

rough = np.full((SIZE, SIZE), .54); metal = np.full((SIZE, SIZE), .16)
grime = np.clip(gaussian_filter(line, 2.6) * .8 + seep(line, .95) * .35 + .08 * np.clip(noise(30, 14), 0, 3), 0, .6)
grime = np.clip(grime + step_(11.0, 14.6, S) * .16 * chart_mask('body', 'stab', 'finR', 'finL', 'boom'), 0, .7) * (~chart_mask('nozzle', 'duct'))
col = col * (1 - grime[..., None] * .5) + lin((44, 42, 39)) * grime[..., None] * .14
col *= (1 - line * .55)[..., None]
col *= (.8 + .2 * ao)[..., None]      # the game applies the rest, to the light of the sky only
rough = np.clip(rough + grime * .22 + strip * .10 + noise(18, 10) * .03, .3, .95); metal *= 1 - strip * .6
rough[radome] = .55; metal[radome] = .1

# Ceramic petals: pale grey-brown, sooty towards the teeth
m = chart_mask('nozzle'); x, y, w, h = R['nozzle']; u = np.clip((np.arange(SIZE) - x) / w, 0, 1)
band = np.stack([np.interp(u, [0, .10, .13, .45, .8, 1], c) for c in ([.10, .11, .21, .23, .17, .07], [.10, .11, .195, .21, .155, .065], [.105, .115, .18, .19, .14, .06])], -1)
pet = np.abs(((np.clip((np.arange(SIZE) - y) / h, 0, 1) * PET / 2) % 1) - .5) * 2
half_ = np.abs(((np.clip((np.arange(SIZE) - y) / h, 0, 1) * PET) % 1) - .5) * 2
nz = band[None] * (1.12 - .75 * step_(.90, 1, half_))[:, None, None] * (1 + (step_(.4, .6, pet) - .5) * .18)[:, None, None] * (1 + noise(30, 2) * .10 + noise(3, 3) * .05)[..., None]
col[m] = nz[m]; metal[m] = .55; rough[m] = np.clip(.55 + noise(20, 3) * .05, .4, .75)[m]
dm = chart_mask('duct'); du = np.clip((np.arange(SIZE) - R['duct'][0]) / R['duct'][2], 0, 1)
col[dm] = (lin((132, 136, 138))[None, None] * np.interp(du, [0, .12, .3, .55, 1], [.85, .7, .28, .06, .01])[None, :, None] * np.ones((SIZE, 1, 1)))[dm]; metal[dm] = 0; rough[dm] = .7
# What stands behind the lip in the duct's shade
deep = chart_mask('body') & (S > 4.70) & (S < 5.77) & (Y < .36) & (nor[..., 0] > .2)
col[deep] *= (1 - .93 * step_(4.70, 5.25, S))[..., None][deep]

for name, c, ro, me in (('white', (196, 199, 198), .45, 0), ('rubber', (28, 28, 29), .9, 0), ('steel', (120, 122, 125), .35, .9), ('dark', (14, 14, 15), .55, 0), ('frame', (98, 102, 105), .5, .2),
                        ('seat', (34, 36, 35), .8, 0), ('helmet', (58, 60, 62), .3, .1), ('suit', (72, 78, 60), .9, 0), ('chrome', (210, 212, 215), .12, 1), ('doorIn', (196, 198, 194), .6, 0), ('eots', (52, 40, 58), .06, .85), ('mark', (54, 57, 60), .7, 0), ('liner', (92, 88, 80), .7, 0)):
    m = chart_mask(name); col[m] = lin(c); rough[m] = ro; metal[m] = me; ao[m] = 1

save_textures(f'{OUT}/f35', col, line, rivet, ao, rough, metal, ['nozzle'])
save_mesh(f'{OUT}/f35', CG, ('gearN', 'wheelN', 'braceN', 'gun', 'tag'))
