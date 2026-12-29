"""Builds the F-35A: python tools/build_f35.py public

Shape, panel lines and coating are made here from numbers. Span, length, wing area, sweep, tail span
and wheel base follow published figures (Lockheed Martin F-35 Fast Facts 2020; Virginia Tech F-35A study 2011);
the body's cross-sections in between are estimated by eye from public photographs.
Writes f35.json (mesh with named moving parts), f35-color.webp, f35-normal.webp, f35-orm.webp.
"""
import sys
from jetkit import *

OUT, CG = sys.argv[1], 8.1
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
    (5.66, .620, .800, .500, .990, .100, .780, -.920, -1.00),
    (5.94, .660, .870, .510, 1.500, .165, 1.100, -.945, -1.02),
    (7.00, .720, .950, .540, 1.600, .125, 1.160, -1.00, -1.07),
    (8.50, .740, 1.00, .560, 1.650, .095, 1.190, -1.02, -1.10),
    (10.0, .720, .980, .540, 1.650, .075, 1.120, -.980, -1.06),
    (11.5, .670, .900, .480, 1.600, .055, .980, -.860, -.950),
    (12.6, .640, .780, .440, 1.480, .040, .800, -.720, -.820),
    (13.05, .630, .640, .420, 1.200, .030, .660, -.620, -.720),
    (13.30, .625, .480, .440, .680, -.010, .480, -.460, -.660),
    (13.60, .610, .460, .420, .640, -.015, .460, -.440, -.640)])
SPINE_W, SPINE_T = curve([(4.9, .30, .30), (5.2, .40, .75), (5.5, .47, 1.09), (6.0, .49, 1.10), (7.0, .50, 1.03),
                          (8.5, .48, .93), (10.0, .42, .83), (11.5, .34, .73), (13.0, .24, .62), (13.6, .2, .5)])


def section(s, m):
    f = lambda c: float(c(s))
    k = np.interp(s, [0, 1, 5, 7], [1.1, 1.0, .9, .85])
    top = outline([(0, f(T0)), (f(X1), f(Y1)), (f(XE), f(YE))], 400, k)
    low = outline([(0, f(B0)), (f(X3), f(Y3)), (f(XE), f(YE))], 400, k * .8)
    if s > 4.9: top[:, 1] = smax(top[:, 1], hump(top[:, 0], f(SPINE_W), f(SPINE_T), .2, 2.1), .10)
    # Two weapon bays swell the belly on either side of a flatter middle.
    low[:, 1] -= .075 * np.exp(-((low[:, 0] - .70) / .27) ** 2) * step_(5.9, 7.0, s) * step_(10.8, 9.6, s)
    # The swelling ahead of each intake pushes slow air aside; it is part of the skin, without an edge.
    low[:, 0] += .15 * np.exp(-((low[:, 1] + .34) / .23) ** 2) * step_(3.2, 4.7, s) * step_(5.55, 4.95, s) * np.clip(low[:, 0] / .5, 0, 1)
    out = []
    for P in (top, low):
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; q = np.linspace(0, d[-1], m)
        out.append(np.stack([np.interp(q, d, P[:, 0]), np.interp(q, d, P[:, 1])], -1))
    return out


ST = np.unique(np.r_[0, .03, .1, .2, np.linspace(.35, 13.0, 74), 5.66, 5.75, 5.85, 5.94, 13.05, 13.15, 13.25, 13.3, 13.45, 13.6])
hull('body', 'body', ST, section, 28, 14)

# Diverterless intake: a thin sleeve swept in two directions, its duct, and the bulge that turns slow air away.
lip = [(.62, .345), (1.43, .155), (1.055, -.865), (.50, -.830)]
swept = lambda P: (np.clip((P[..., 0] - 1) * .55, -.4, .4) - np.clip(P[..., 1] + .3, -.8, .8) * .50) * np.clip((5.5 - P[..., 2]) / 1.1, 0, 1)
tube('body', 'intake', [(4.42, lip), (4.47, [(.60, .375), (1.465, .160), (1.075, -.895), (.48, -.86)]), (5.0, [(.66, .43), (1.485, .170), (1.09, -.925), (.48, -.93)]),
                        (5.94, [(.86, .515), (1.512, .168), (1.112, -.952), (.45, -1.0)]), (6.02, [(.80, .42), (1.44, .12), (1.05, -.87), (.45, -.92)])], 9, 5, .45, (4.0, 6.3), swept)
tube('body', 'duct', [(4.42, lip), (4.50, [(.64, .310), (1.38, .125), (1.03, -.83), (.52, -.80)]), (5.2, [(.60, .22), (1.22, .06), (.95, -.72), (.50, -.70)]),
                      (6.4, [(.30, .15), (.95, .05), (.80, -.60), (.30, -.62)]), (6.42, [(.60, -.25), (.62, -.25), (.62, -.27), (.60, -.27)])], 9, 4, .45, (4.0, 6.5), swept, inward=True)
# Tail booms beside the nozzle carry the fins and the tailplanes.
tube('body', 'boom', [(11.2, [(.90, .36), (1.52, .10), (1.36, -.30), (.90, -.42)]), (12.4, [(.88, .40), (1.50, .10), (1.36, -.34), (.88, -.46)]),
                      (13.4, [(.92, .30), (1.44, .08), (1.33, -.26), (.92, -.34)]), (14.3, [(1.02, .16), (1.38, .05), (1.30, -.17), (1.02, -.21)]),
                      (15.0, [(1.13, .05), (1.32, .03), (1.29, -.05), (1.13, -.07)]), (15.02, [(1.21, 0), (1.22, 0), (1.22, -.01), (1.21, -.01)])], 7, 4, .7, (11.2, 15.1))
# The A model alone has a gun: its bulge sits over the left intake only.
blister('gun', 'gun', (-1.03, .20, 6.85), (.35, .39, 1.8), 24)
# Camera window under the nose, cut like a gem
a = np.array([[0, -.50, 1.72], [.13, -.49, 1.72], [.25, -.44, 1.78]]); b = np.array([[0, -.73, 1.98], [.15, -.72, 1.98], [.31, -.57, 2.02]])
c = np.array([[0, -.75, 2.34], [.17, -.74, 2.34], [.35, -.60, 2.36]]); d = np.array([[0, -.60, 2.80], [.13, -.59, 2.80], [.27, -.56, 2.80]])
for p, q in ((a, b), (b, c), (c, d)):
    for i in (0, 1):
        P = np.array([[p[i], p[i + 1]], [q[i], q[i + 1]]]); n = np.cross(P[1, 0] - P[0, 0], P[0, 1] - P[0, 0]); n /= np.linalg.norm(n)
        n = n if n[1] < 0 else -n; g = grid_normals(P)[0, 0]
        u, w = np.meshgrid([.05, .95], [.05, .95], indexing='ij')
        add('body', P, rect('eots', u, w), np.broadcast_to(n, P.shape).copy() * (1 if g @ n > 0 else -1), flip=g @ n < 0)

# ---------------------------------------------------------------- wings, tails, fins
S0 = 5.28
wing = lambda x: (S0 + np.asarray(x) * .678, 6.46 - np.asarray(x) * .909)
CHART.update(wingT=lambda s, x: ((s - 6.1) / 5.6, (x - 1.35) / 4.05), stab=lambda s, x: ((s - 12.1) / 3.65, (x - 1.15) / 2.35),
             finR=lambda s, h: ((s - 9.9) / 4.2, 1 - (h + .2) / 2.6))
flat = lambda x, s, y: np.stack([x, y + .06 - (x - 1.4) * .012, s], -1)
W = dict(plan=wing, chart='wingT', two=('wingT', 'wingB'), t=.052, place=flat, camber=.007)
ROOT, FL0, FL1, TIP, HL, LE = 1.40, 1.72, 3.92, 5.25, .775, .135
hinge = lambda x, c: flat(np.float64(x), wing(x)[0] + c * wing(x)[1], np.float64(0))
blade('body', s0=ROOT, s1=FL0, c0=0, c1=1, ns=3, nc=20, **W)
blade('body', s0=FL0, s1=FL1, c0=LE - .002, c1=HL, ns=10, nc=12, **W)
blade('body', s0=FL1, s1=TIP, c0=LE - .002, c1=1, ns=6, nc=14, **W)
blade('body', lambda x: (wing(TIP)[0] + (x - TIP) * 2.6, wing(TIP)[1] - (x - TIP) * 3.6), s0=TIP, s1=5.335, c0=0, c1=1, ns=3, nc=14, **{k: v for k, v in W.items() if k != 'plan'})
blade('slatR', s0=FL0 + .002, s1=TIP, c0=0, c1=LE, ns=12, nc=8, pivot=tuple(hinge(FL0, LE)), axis=axis(hinge(FL0, LE), hinge(TIP, LE)), **W)
blade('flapR', s0=FL0 + .002, s1=FL1 - .002, c0=HL - .002, c1=1, ns=8, nc=5, pivot=tuple(hinge(FL0, HL)), axis=axis(hinge(FL0, HL), hinge(FL1, HL)), **W)


def stab(x):
    le = 12.33 + np.maximum(x - 1.3, 0) * .678; te = 15.67 - np.maximum(x - 1.62, 0) * .30 - np.maximum(1.62 - x, 0) * 1.6 - np.maximum(x - 3.2, 0) * 1.6
    return le, te - le


blade('stabR', stab, 'stab', .035, 1.40, 3.43, 0, 1, lambda x, s, y: np.stack([x, y + .0 * x, s], -1), 16, 14, pivot=(1.4, 0, 14.05), axis=(1, 0, 0))

CANT = np.radians(25); FX, FY = 1.08, .28
up = lambda h, s, y: np.stack([FX + h * np.sin(CANT) + y * np.cos(CANT), FY + h * np.cos(CANT) - y * np.sin(CANT), s], -1)
# Both edges lean back and the tip stays broad, about half as deep as the root; the tip is cut at an angle.
fin = lambda h: (10.58 + np.asarray(h) * .80, 2.35 - np.asarray(h) * .47)
F = dict(plan=fin, chart='finR', two=('finR', 'finL'), t=.045, place=up)
rud = lambda h: up(np.float64(h), fin(h)[0] + .70 * fin(h)[1], np.float64(0))
blade('body', s0=-.15, s1=.42, c0=0, c1=1, ns=4, nc=16, **F)
blade('body', s0=.42, s1=2.00, c0=0, c1=.6995, ns=8, nc=14, **F)
blade('body', s0=2.00, s1=2.22, c0=0, c1=1, ns=3, nc=16, **F)
blade('body', lambda h: (fin(2.22)[0] + (h - 2.22) * 2.4, fin(2.22)[1] - (h - 2.22) * 3.0), s0=2.22, s1=2.32, c0=0, c1=1, ns=3, nc=16, **{k: v for k, v in F.items() if k != 'plan'})
blade('rudderR', s0=.422, s1=1.998, c0=.697, c1=1, ns=6, nc=4, pivot=tuple(rud(.42)), axis=axis(rud(.42), rud(2.00)), **F)

# Tail letters, cut from strips. Each fin gets its own, so that both read the right way round.
GLYPH = {'J': [(0, 0, 1, 0), (1, 0, 1, 2), (0, 0, 0, .7)], 'G': [(1, 2, 0, 2), (0, 2, 0, 0), (0, 0, 1, 0), (1, 0, 1, 1), (1, 1, .5, 1)],
         '0': [(0, 0, 1, 0), (1, 0, 1, 2), (1, 2, 0, 2), (0, 2, 0, 0)], '3': [(0, 0, 1, 0), (1, 0, 1, 2), (1, 2, 0, 2), (.3, 1, 1, 1)],
         '5': [(0, 0, 1, 0), (1, 0, 1, 1), (1, 1, 0, 1), (0, 1, 0, 2), (0, 2, 1, 2)]}
for side in (1, -1):
    for word, h0, size in (('JG', 1.16, .20), ('035', .86, .10)):
        for k, ch in enumerate(word):
            for x0, y0, x1, y1 in GLYPH[ch]:
                d = np.array([x1 - x0, y1 - y0], float); d /= np.hypot(*d); e = np.array([-d[1], d[0]]) * .13; d = d * .13
                quad = np.array([[(x0, y0) - d + e, (x0, y0) - d - e], [(x1, y1) + d + e, (x1, y1) + d - e]]) + [(k - (len(word) - 1) / 2) * 1.6 - .5, 0]
                h = h0 + quad[..., 1] * size
                # Read from outside, the right fin's front is on the right, the left fin's on the left.
                q = fin(1.2)[0] + .40 * fin(1.2)[1] - side * quad[..., 0] * size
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
    add('nozzle', P, rect(name, L_, np.linspace(0, 1, n + 1)[None].repeat(len(st), 0)), flip=(np.sum(grid_normals(P)[1, n // 2] * [1, 0, 0]) > 0) == flip, pivot=(0, NY, 13.5))


pipe([(13.42, .625, 0, 0), (13.55, .632, .002, 0), (13.85, .625, .006, 0), (14.15, .600, .010, .01), (14.42, .565, .012, .05), (14.72, .520, .012, .17)], 'nozzle', False)
pipe([(14.72, .520, .012, .17), (14.71, .505, .012, .17), (14.35, .505, .010, .04), (13.95, .46, .004, 0), (13.1, .53, 0, 0)], 'liner', True)

# ---------------------------------------------------------------- landing gear, ground at y = -2
N0 = dict(pivot=(0, -.80, 3.35), axis=(1, 0, 0))
rod('gearN', 'white', (0, -.70, 3.35), (0, -1.38, 3.42), .07, **N0)
rod('gearN', 'chrome', (0, -1.38, 3.42), (0, -1.60, 3.44), .045)
B0_ = dict(pivot=(0, -.80, 4.10), axis=(1, 0, 0))
rod('braceN', 'white', (0, -1.15, 3.40), (0, -.80, 4.10), .035, **B0_)
rod('gearN', 'white', (-.14, -1.40, 3.42), (.14, -1.40, 3.42), .045)
for x in (-.15, .15): rod('gearN', 'white', (x, -1.38, 3.42), (x, -1.70, 3.47), .028, m=8)
wheel('gearN', 0, 3.47, .30, .095)
for x in (-.085, .085): rod('gearN', 'steel', (x, -1.16, 3.30), (x, -1.16, 3.22), .06, .07, m=14)
M0 = dict(pivot=(1.10, -.80, 9.05), axis=(0, 0, 1))
rod('gearR', 'white', (1.10, -.70, 9.05), (1.78, -1.46, 9.20), .085, **M0)
rod('gearR', 'chrome', (1.50, -1.15, 9.02), (1.86, -1.58, 9.20), .045)
rod('gearR', 'white', (1.05, -.80, 9.70), (1.70, -1.40, 9.22), .042)
rod('gearR', 'white', (1.30, -.55, 9.15), (1.68, -1.36, 9.19), .036)
wheel('gearR', 1.98, 9.20, .42, .135)
plate('doorNR', 'doors', [(.26, -.74, 2.95), (.26, -.84, 4.25), (.44, -1.22, 4.12), (.44, -1.14, 3.02)], .03, pivot=(.26, -.79, 3.5), axis=(0, 0, 1))
plate('doorR', 'doors', [(1.42, -.42, 8.35), (1.42, -.42, 9.95), (1.98, -.86, 9.82), (1.98, -.86, 8.48)], .035, pivot=(1.42, -.42, 9.1), axis=(0, 0, 1))

# Open wheel wells: dark sheets that lie just outside the skin and show only while the doors are open
def well(name, x0, x1, s0, s1):
    S_, X_ = np.linspace(s0, s1, 14), np.linspace(x0, x1, 8)
    P = np.zeros((14, 8, 3))
    for i, q in enumerate(S_):
        low = section(q, 60)[1]; o = np.argsort(low[:, 0]); P[i] = np.stack([X_, np.interp(X_, low[o, 0], low[o, 1]) - .012, np.full(8, q)], -1)
    add(name, P, rect('dark', np.full((14, 8), .5), np.full((14, 8), .5)), flip=grid_normals(P)[7, 4, 1] > 0)


well('wellN', 0, .25, 2.97, 4.25)
well('wellR', .86, 1.36, 8.36, 9.94)

# ---------------------------------------------------------------- cockpit
GL = [(2.42, .03, .03, .36), (2.62, .17, .15, .36), (3.05, .33, .37, .36), (3.55, .43, .59, .37), (4.10, .48, .75, .38), (4.65, .495, .80, .38), (5.15, .485, .77, .38), (5.62, .475, .735, .38)]
loft('glass', 'frame', GL, 26, 5)
gt = np.array(GL); wid, hei = PchipInterpolator(gt[:, 0], gt[:, 1]), PchipInterpolator(gt[:, 0], gt[:, 2])
P = ring([(s, float(wid(s)) + o, float(hei(s)) + o, .375) for s, o in ((3.82, -.004), (3.825, .010), (3.93, .010), (3.935, -.004))], 24, start=0)
add('body', P, rect('dark', np.full(P.shape[:2], .5), np.full(P.shape[:2], .5)), flip=grid_normals(P)[1, 3, 0] < 0)
rod('body', 'seat', (0, .42, 4.95), (0, .92, 5.10), .20, .18, 8)
rod('body', 'seat', (0, .90, 5.04), (0, 1.07, 5.08), .16, .12, 8)
rod('body', 'suit', (0, .35, 4.66), (0, .70, 4.76), .24, .18, 12)
rod('body', 'suit', (.22, .64, 4.72), (.32, .40, 4.40), .075, .06, 8)
rod('body', 'dark', (0, .36, 3.20), (0, .52, 3.45), .30, .26, 12)
th, ph = np.meshgrid(np.linspace(0, np.pi, 12), np.linspace(0, np.pi, 12), indexing='ij')
P = np.stack([.145 * np.sin(th) * np.sin(ph), .875 + .155 * np.cos(th), 4.67 - .18 * np.sin(th) * np.cos(ph)], -1)
visor = (P[..., 2] < 4.63) & (P[..., 1] < .95)
add('body', P, np.where(visor[..., None], rect('dark', th * 0 + .5, th * 0 + .5), rect('helmet', th * 0 + .5, th * 0 + .5)), flip=grid_normals(P)[6, 6, 0] < 0)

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


frames = [1.62, 2.4, 3.4, 4.6, 5.94, 7.1, 8.3, 9.5, 10.7, 11.9, 13.0]
for a0, a1 in zip(frames, frames[1:]):
    for v0, v1 in zip([0, .14, .3, .5, .7, .86], [.14, .3, .5, .7, .86, 1]): tile('body', s(a0), v0, s(a1), v1, rnd.normal(0, 5))
saw('body', s(1.62), 0, s(1.62), 1, 14, .3)
for f in (5.94, 8.3, 10.7, 13.0): saw('body', s(f), .02, s(f), .46, 7, .3)
for f in (4.6, 10.9, 12.4): saw('body', s(f), .54, s(f), .98, 7, .3)
for u, v0, w, h in ((6.4, .16, .7, .10), (7.6, .17, .55, .08), (8.6, .15, .8, .11), (9.9, .17, .6, .09), (11.1, .13, .8, .10), (12.0, .05, .5, .06), (4.75, .20, .8, .09), (6.9, .32, .9, .09), (9.0, .33, .7, .08),
                    (2.6, .33, .55, .08), (2.65, .62, .5, .09), (1.85, .17, .4, .12), (11.3, .62, .6, .10), (11.2, .80, .7, .10), (3.5, .30, .7, .07), (4.45, .62, .6, .10), (12.2, .86, .5, .09)):
    bay('body', s(u), v0, s(u + w), v0 + h, 2)
# Weapon bays: two long pairs of doors along the belly; nose wheel door ahead of them
for v0, v1 in ((.70, .795), (.80, .895)): bay('body', s(6.0), v0, s(10.2), v1, 3)
bay('body', s(2.95), .885, s(4.3), 1.0, 3); bay('body', s(8.3), .56, s(10.0), .69, 3)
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
for c in (.10, .93): tape('stab', [sv(x, c) for x in np.linspace(1.62, 3.2, 8)], 10); seam('stab', [sv(x, c) for x in np.linspace(1.62, 3.2, 8)], False)
bay('stab', *sv(1.6, .42), *sv(2.1, .72), 2)
for chart in ('finR', 'finL'):
    q = lambda h, c: CHART['finR'](fin(h)[0] + c * fin(h)[1], h)
    for c in (.10, .68): tape(chart, [q(-.1, c), q(2.2, c)], 10); seam(chart, [q(-.1, c), q(2.2, c)], False)
    seam(chart, [q(.42, .70), q(2.00, .70)], False, 3)
    for h in (.42, 2.00): seam(chart, [q(h, .70), q(h, 1)], False, 3); tape(chart, [q(h, .1), q(h, .69)], 7)
    tape(chart, [q(.42, .97), q(2.00, .97)], 8)
line, rivet, tone = drawn()
strip = gaussian_filter(np.asarray(edges.resize((SIZE, SIZE), Image.BOX), float) / 255, .5)

# One grey all over, belly included
GREY, PALE = lin((82, 85, 87)), lin((108, 111, 112))
col = np.empty((SIZE, SIZE, 3)); col[:] = GREY
col *= (1 + tone * .5 + noise(70, 50) * .030 + noise(2, 2) * .014 + noise(30, 2) * .018)[..., None]
col = col * (1 - strip[..., None] * .8) + PALE * strip[..., None] * .8
radome = chart_mask('body') & (S < 1.62); col[radome] = (col * .35 + lin((94, 96, 97)) * .65)[radome]
# Leading edges of wings and tails wear a lighter absorbent strip.
for chart, plan, lo, hi in (('wingT', wing, 1.4, 5.3), ('wingB', wing, 1.4, 5.3), ('stab', stab, 1.4, 3.2)):
    le, ch = plan(np.clip(X, lo, hi)); e = chart_mask(chart) * step_(.060, .052, (S - le) / ch)
    col = col * (1 - e[..., None] * .7) + PALE * e[..., None] * .7
sill = chart_mask('body') & (S > 2.38) & (S < 5.66) & (nor[..., 1] > .1) & (X < np.where(S < 5.6, wid(np.clip(S, 2.42, 5.62)), 0) + .012)
col[sill] = lin((22, 23, 25))
# The canopy's rim has a pale toothed seal.
rim = chart_mask('body') & (S > 2.30) & (S < 5.64) & (nor[..., 1] > 0) & ~sill & (X < wid(np.clip(S, 2.42, 5.62)) + .045 + .018 * np.abs((S * 4) % 2 - 1))
col[rim] = (col * .4 + PALE * .6)[rim]

rough = np.full((SIZE, SIZE), .54); metal = np.full((SIZE, SIZE), .16)
grime = np.clip(gaussian_filter(line, 2.6) * .8 + seep(line, .95) * .35 + .08 * np.clip(noise(30, 14), 0, 3), 0, .6)
grime = np.clip(grime + step_(11.0, 14.6, S) * .16 * chart_mask('body', 'stab', 'finR', 'finL', 'boom'), 0, .7) * (~chart_mask('nozzle', 'duct'))
col = col * (1 - grime[..., None] * .5) + lin((44, 42, 39)) * grime[..., None] * .14
col *= (1 - line * .55)[..., None]
col *= (.5 + .5 * ao)[..., None]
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
deep = chart_mask('body') & (S > 4.75) & (S < 5.93) & (Y < .36) & (nor[..., 0] > .2)
col[deep] *= (1 - .93 * step_(4.75, 5.35, S))[..., None][deep]

for name, c, ro, me in (('white', (196, 199, 198), .45, 0), ('rubber', (28, 28, 29), .9, 0), ('steel', (120, 122, 125), .35, .9), ('dark', (14, 14, 15), .55, 0), ('frame', (98, 102, 105), .5, .2),
                        ('seat', (34, 36, 35), .8, 0), ('helmet', (58, 60, 62), .3, .1), ('suit', (72, 78, 60), .9, 0), ('chrome', (210, 212, 215), .12, 1), ('doorIn', (196, 198, 194), .6, 0), ('eots', (52, 40, 58), .06, .85), ('mark', (54, 57, 60), .7, 0), ('liner', (92, 88, 80), .7, 0)):
    m = chart_mask(name); col[m] = lin(c); rough[m] = ro; metal[m] = me; ao[m] = 1

save_textures(f'{OUT}/f35', col, line, rivet, ao, rough, metal, ['nozzle'])
save_mesh(f'{OUT}/f35', CG, ('gearN', 'braceN', 'gun', 'tag'))
