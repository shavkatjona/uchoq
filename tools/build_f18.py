"""Builds the F/A-18E: python tools/build_f18.py public

Shape, panel lines and paint are made here from numbers. Length 18.31 m, span 13.62 m over the missiles, height 4.88 m and wing
area 46.5 m2 are published figures; where everything else sits is estimated by eye from the type's general look.
Writes f18.json (mesh with named moving parts), f18-color.webp, f18-normal.webp, f18-orm.webp.
"""
import sys
from jetkit import *

OUT, CG = sys.argv[1], 10.6
R.update(body=(4, 4, 2040, 500), wingT=(4, 512, 700, 520), wingB=(712, 512, 700, 520), stab=(1420, 512, 400, 270),
         finR=(4, 1040, 560, 330), finL=(572, 1040, 560, 330), intake=(4, 1378, 900, 260), nozzle=(1300, 1040, 420, 330),
         lex=(912, 1378, 560, 260), duct=(1480, 1378, 300, 110), store=(1480, 1496, 500, 140), pod=(1140, 1040, 150, 330),
         doors=(1728, 1250, 300, 120), tank=(1728, 1040, 300, 200), mark=(724, 1650, 64, 64), liner=(796, 1650, 64, 64), lens=(868, 1650, 64, 64), olive=(940, 1650, 64, 64))
SW.extend(['mark', 'liner', 'lens', 'olive'])

# ---------------------------------------------------------------- fuselage
# s; top; upper corner x, y; widest x, y; lower corner x, y; bottom
T0, X1, Y1, XE, YE, X3, Y3, B0 = curve([
    (0.00, -.115, .004, -.115, .010, -.12, .004, -.125, -.127),
    (0.08, -.055, .040, -.062, .068, -.12, .044, -.170, -.185),
    (0.40, .055, .110, .030, .190, -.115, .120, -.250, -.275),
    (1.00, .200, .215, .160, .335, -.10, .215, -.385, -.425),
    (1.70, .335, .320, .275, .465, -.09, .300, -.505, -.565),
    (2.50, .460, .400, .385, .565, -.07, .370, -.610, -.690),
    (3.30, .580, .460, .490, .640, -.04, .430, -.675, -.765),
    (4.20, .680, .520, .590, .700, .00, .480, -.700, -.795),
    (5.50, .720, .600, .620, .760, .04, .540, -.710, -.800),
    (6.80, .760, .650, .650, .800, .08, .580, -.710, -.800),
    (8.20, .800, .680, .690, .840, .12, .620, -.730, -.820),
    (9.30, .820, .740, .700, .900, .14, .680, -.760, -.850),
    (9.62, .825, .900, .690, 1.560, .20, 1.220, -.790, -.860),
    (11.0, .820, .960, .670, 1.610, .16, 1.230, -.800, -.870),
    (13.0, .780, .980, .620, 1.600, .12, 1.160, -.760, -.830),
    (14.5, .700, .960, .560, 1.500, .06, 1.060, -.670, -.740),
    (15.6, .600, .900, .490, 1.330, .02, .960, -.560, -.620),
    (16.25, .520, .820, .430, 1.170, .00, .860, -.480, -.540),
    (16.42, .480, .780, .390, 1.100, .00, .820, -.440, -.500)])
SPINE_W, SPINE_T = curve([(5.9, .30, .40), (6.2, .40, .98), (6.6, .47, 1.17), (7.4, .50, 1.18), (9.0, .50, 1.12), (11.0, .46, 1.02),
                          (13.0, .40, .90), (14.6, .30, .76), (15.8, .2, .58), (16.5, .15, .4)])


def section(s, m):
    f = lambda c: float(c(s)); k = np.interp(s, [0, 5, 9.3, 9.7], [1.15, 1.05, 1.0, .8])
    top = outline([(0, f(T0)), (min(f(X1), f(XE) - .004), f(Y1)), (f(XE), f(YE))], 400, k)
    low = outline([(0, f(B0)), (f(X3), f(Y3)), (f(XE), f(YE))], 400, k)
    if s < 9.7:
        # Ahead of the intakes the body is round: egg shapes above and below its widest line.
        r = step_(9.7, 9.35, s); w = f(XE)
        for P, end, side in ((top, f(T0), f(X1) / w), (low, f(B0), f(X3) / w)):
            t = np.linspace(0, np.pi / 2, 400); e = 2 / (2.05 + .5 * step_(2, 8, s))
            P += (np.stack([w * np.sin(t) ** e, f(YE) + (end - f(YE)) * np.cos(t) ** e], -1) - P) * r
    if s > 5.9: top[:, 1] = smax(top[:, 1], hump(top[:, 0], f(SPINE_W), f(SPINE_T), .3, 2.1), .10)
    # Between the engines the back and the belly dip a little.
    tuck = .16 * step_(13.6, 16.2, s) * np.exp(-(np.r_[top[:, 0]] / .22) ** 2); top[:, 1] -= tuck
    low[:, 1] += .16 * step_(13.2, 16.2, s) * np.exp(-(low[:, 0] / .22) ** 2)
    out = []
    for P in (top, low):
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; q = np.linspace(0, d[-1], m)
        out.append(np.stack([np.interp(q, d, P[:, 0]), np.interp(q, d, P[:, 1])], -1))
    return out


LEN = 16.6
ST = np.unique(np.r_[0, .02, .05, .1, .2, np.linspace(.35, 16.2, 72), 9.30, 9.40, 9.50, 9.62, 16.25, 16.33, 16.42])
hull('body', 'body', ST, section, 28, LEN)
# The flat wall round the two nozzles
a = section(16.42, 28); W = np.r_[a[0], a[1][::-1][1:]]
P = np.stack([np.c_[W, np.full(len(W), 16.42)], np.c_[W * [.3, .3], np.full(len(W), 16.44)]])
add('body', P, rect('dark', np.full(P.shape[:2], .5), np.full(P.shape[:2], .5)), flip=grid_normals(P)[0, 5, 2] < 0)

# Intakes: slanted boxes under the leading edge extensions, top edge first, a hand's width from the body
swept = lambda P: np.clip((.30 - P[..., 1]) * .62 - (P[..., 0] - 1.0) * .10, -.1, .8) * np.clip((9.5 - P[..., 2]) / 1.5, 0, 1)
lip = [(.99, .315), (1.70, .260), (1.52, -.735), (.93, -.790)]
tube('body', 'intake', [(7.70, lip), (7.76, [(.965, .335), (1.735, .280), (1.548, -.765), (.905, -.822)]), (8.6, [(.94, .36), (1.76, .29), (1.56, -.80), (.88, -.85)]),
                        (9.70, [(.90, .42), (1.70, .30), (1.42, -.835), (.80, -.89)]), (9.80, [(.85, .30), (1.5, .22), (1.3, -.72), (.78, -.78)])], 9, 5, .35, (7.7, 10.4), swept)
tube('body', 'duct', [(7.70, lip), (7.80, [(1.02, .285), (1.665, .230), (1.49, -.705), (.96, -.755)]), (8.8, [(.96, .22), (1.52, .18), (1.38, -.62), (.92, -.66)]),
                      (10.2, [(.60, .15), (1.1, .12), (1.0, -.5), (.6, -.5)]), (10.22, [(.80, -.18), (.82, -.18), (.82, -.2), (.80, -.2)])], 9, 4, .35, (7.7, 10.3), swept, inward=True)

# ---------------------------------------------------------------- leading edge extensions
WY = .40
XO = PchipInterpolator([3.9, 4.3, 5.0, 6.0, 7.0, 7.8, 8.4, 8.8, 9.1, 9.35, 9.6], [.62, .74, .93, 1.20, 1.50, 1.79, 2.00, 2.09, 2.12, 2.12, 2.10])
q = np.r_[np.linspace(3.9, 9.35, 34), 9.6, 10.2]; e = np.linspace(0, 1, 9)
xo = np.where(q < 9.6, XO(np.minimum(q, 9.6)), 2.1)
for sg in (1, -1):
    xi = .35; X = xi + (xo[:, None] - xi) * e[None]; t = (.012 + .115 * step_(3.9, 7, q)[:, None] * (1 - e[None]))
    P = np.stack([X, WY + (.05 - .05 * step_(4, 9, q))[:, None] + sg * t, np.repeat(q[:, None], 9, 1)], -1)
    add('body', P, rect('lex', (q[:, None] - 3.9) / 6.3 + 0 * X, (X - .35) / 1.8 * .5 + (0 if sg > 0 else .5)), flip=grid_normals(P)[20, 4, 1] * sg < 0)
E_ = np.stack([np.stack([xo, WY + .05 - .05 * step_(4, 9, q) + sg * .012, q], -1) for sg in (1, -1)])
add('body', E_, rect('frame', np.full(E_.shape[:2], .5), np.full(E_.shape[:2], .5)), flip=grid_normals(E_)[0, 20, 0] < 0)

# ---------------------------------------------------------------- wings, tails, fins
wing = lambda x: (8.22 + np.asarray(x) * .53, 5.30 - np.asarray(x) * .55)
STEP_ = .17                                              # how far the outer wing reaches ahead of the inner one
outer = lambda x: (wing(x)[0] - STEP_, wing(x)[1] + STEP_)
CHART.update(wingT=lambda s, x: ((s - 8.9) / 4.9, (x - 1.35) / 5.1), stab=lambda s, x: ((s - 14.6) / 3.8, (x - 1.0) / 2.75),
             finR=lambda s, h: ((s - 11.9) / 3.7, 1 - (h + .35) / 2.85))
flat = lambda x, s, y: np.stack([x, y + WY - .02 - (x - 1.4) * .05, s], -1)
W = dict(plan=wing, chart='wingT', two=('wingT', 'wingB'), t=.045, place=flat, camber=.008)
W2 = {**W, 'plan': outer, 't': .043}
ROOT, FL0, FOLD, FL1, TIP, HL, LE = 1.40, 1.80, 4.12, 6.05, 6.36, .76, .15
hinge = lambda x, c: flat(np.float64(x), wing(x)[0] + c * wing(x)[1], np.float64(0))
blade('body', s0=ROOT, s1=FL0, c0=0, c1=1, ns=3, nc=20, **W)
blade('body', s0=FL0, s1=FL1, c0=LE - .002, c1=HL, ns=12, nc=12, **W)
blade('body', s0=FL1, s1=TIP, c0=LE - .002, c1=1, ns=4, nc=14, **W)
pv = dict(pivot=tuple(hinge(FL0, LE)), axis=axis(hinge(FL0, LE), hinge(TIP, LE)))
blade('slatR', s0=2.13, s1=FOLD, c0=0, c1=LE, ns=8, nc=8, **pv, **W)
blade('slatR', s0=FOLD, s1=TIP, c0=0, c1=.21, ns=8, nc=8, **pv, **W2)
blade('body', s0=1.7, s1=2.128, c0=0, c1=LE, ns=4, nc=8, **W)
blade('flapR', s0=FL0 + .002, s1=FL1 - .002, c0=HL - .002, c1=1, ns=8, nc=5, pivot=tuple(hinge(FL0, HL)), axis=axis(hinge(FL0, HL), hinge(FL1, HL)), **W)
# Hinge fairing of the folding wing
rod('body', 'frame', flat(FOLD, 10.6, .07), flat(FOLD, 13.0, .03), .035, .02, 8)


def stab(x):
    le = 14.72 + np.maximum(x - 1.25, 0) * .93; te = 17.42 + (x - 1.25) * .385
    return le, te - le


SY = -.02
blade('stabR', stab, 'stab', .035, 1.22, 3.52, 0, 1, lambda x, s, y: np.stack([x, y + SY - (x - 1.2) * .035, s], -1), 16, 14, pivot=(1.4, SY, 16.15), axis=(1, 0, 0))

CANT = np.radians(20); FX, FY = 1.13, .60
up = lambda h, s, y: np.stack([FX + h * np.sin(CANT) + y * np.cos(CANT), FY + h * np.cos(CANT) - y * np.sin(CANT), s], -1)
fin = lambda h: (12.05 + np.asarray(h) * .80, 2.92 - np.asarray(h) * .665)
TOP = 2.42
F = dict(plan=fin, chart='finR', two=('finR', 'finL'), t=.042, place=up)
rud = lambda h: up(np.float64(h), fin(h)[0] + .70 * fin(h)[1], np.float64(0))
blade('body', s0=-.30, s1=.25, c0=0, c1=1, ns=4, nc=16, **F)
blade('body', s0=.25, s1=1.75, c0=0, c1=.6995, ns=8, nc=14, **F)
blade('body', s0=1.75, s1=TOP, c0=0, c1=1, ns=5, nc=16, **F)
blade('rudderR', s0=.252, s1=1.748, c0=.697, c1=1, ns=6, nc=4, pivot=tuple(rud(.25)), axis=axis(rud(.25), rud(1.75)), **F)
for h in (2.02, 2.26): rod('body', 'frame', up(np.float64(h), fin(h)[0] + fin(h)[1] - .5, np.float64(0)), up(np.float64(h), fin(h)[0] + fin(h)[1] + .16, np.float64(0)), .035, .045, 8)

# Side number and letters, invented; each fin gets its own, so that both read the right way round.
GLYPH = {'J': [(0, 0, 1, 0), (1, 0, 1, 2), (0, 0, 0, .7)], 'G': [(1, 2, 0, 2), (0, 2, 0, 0), (0, 0, 1, 0), (1, 0, 1, 1), (1, 1, .5, 1)],
         '0': [(0, 0, 1, 0), (1, 0, 1, 2), (1, 2, 0, 2), (0, 2, 0, 0)], '1': [(.5, 0, .5, 2)], '8': [(0, 0, 1, 0), (1, 0, 1, 2), (1, 2, 0, 2), (0, 2, 0, 0), (0, 1, 1, 1)]}
for side in (1, -1):
    for word, h0, size in (('JG', 1.12, .21), ('018', .72, .10)):
        for k, ch in enumerate(word):
            for x0, y0, x1, y1 in GLYPH[ch]:
                d = np.array([x1 - x0, y1 - y0], float); d /= np.hypot(*d); e = np.array([-d[1], d[0]]) * .13; d = d * .13
                quad = np.array([[(x0, y0) - d + e, (x0, y0) - d - e], [(x1, y1) + d + e, (x1, y1) + d - e]]) + [(k - (len(word) - 1) / 2) * 1.6 - .5, 0]
                h = h0 + quad[..., 1] * size
                q = fin(1.2)[0] + .38 * fin(1.2)[1] - side * quad[..., 0] * size
                c = np.clip((q - fin(h)[0]) / fin(h)[1], 0, 1)
                P = up(h, q, thick(c, .042) * fin(h)[1] + .004) * [side, 1, 1]; n = np.array([side * np.cos(CANT), -np.sin(CANT), 0])
                fl = grid_normals(P)[0, 0] @ n < 0
                add('tag', P, rect('mark', np.full((2, 2), .5), np.full((2, 2), .5)), np.broadcast_to(n * (-1 if fl else 1), P.shape).copy(), flip=fl)

# ---------------------------------------------------------------- two nozzles, twelve petals each
NX, NY, PET, FINE = .575, -.03, 12, 5
n = PET * FINE; a = np.radians(np.linspace(-90, 270, n + 1)); groove = np.abs(((np.arange(n + 1) / FINE) % 1) - .5) * 2


def pipe(st, name, flip):
    P = np.array([np.stack([NX + np.cos(a) * (r - g * groove ** 6), NY + np.sin(a) * (r - g * groove ** 6), np.full(n + 1, s)], -1) for s, r, g in st])
    L_ = np.linspace(0, 1, len(st))[:, None].repeat(n + 1, 1)
    add('nozzle', P, rect(name, L_, np.linspace(0, 1, n + 1)[None].repeat(len(st), 0)), flip=(np.sum(grid_normals(P)[1, FINE // 2 + n // 2] * [np.cos(a[FINE // 2 + n // 2]), np.sin(a[FINE // 2 + n // 2]), 0]) > 0) == flip, pivot=(0, NY, 16.4))


pipe([(16.10, .50, 0), (16.42, .535, 0), (16.50, .535, .004), (16.68, .520, .010), (16.90, .488, .014), (17.10, .450, .014), (17.26, .412, .012)], 'nozzle', False)
pipe([(17.26, .412, .012), (17.25, .398, .010), (17.00, .400, .008), (16.70, .37, 0), (15.60, .45, 0)], 'liner', True)

# ---------------------------------------------------------------- what hangs under the wings and at their tips
def turned(name, chart, x, y, prof, m=16, **kw):
    """A round body along the flight path: (s, radius)."""
    t = np.linspace(0, 2 * np.pi, m + 1); f = PchipInterpolator(range(len(prof)), prof)(np.linspace(0, len(prof) - 1, (len(prof) - 1) * 3 + 1))
    P = np.array([np.stack([x + np.cos(t) * r, y + np.sin(t) * r, np.full(m + 1, s)], -1) for s, r in f])
    u = (P[..., 2] - f[0, 0]) / (f[-1, 0] - f[0, 0]); g = grid_normals(P); k = len(f) // 2
    add(name, P, rect(chart, u, (t / 2 / np.pi)[None].repeat(len(f), 0)), flip=g[k, 2] @ [np.cos(t[2]), np.sin(t[2]), 0] < 0, **kw)


def vane(name, chart, x, y, ang, r0, r1, a0, a1, b0, b1, **kw):
    d = np.array([np.cos(ang), np.sin(ang)]); at = lambda r, s: (x + d[0] * r, y + d[1] * r, s)
    plate(name, chart, [at(r0, a0), at(r0, a1), at(r1, b1), at(r1, b0)], .018, **kw)


tipY = float(flat(np.float64(TIP), 0, 0.)[1])
MX = 6.60
tube('body', 'frame', [(10.75, [(6.36, tipY + .02), (6.40, tipY + .02), (6.40, tipY - .02), (6.36, tipY - .02)]), (11.1, [(6.33, tipY + .07), (6.50, tipY + .05), (6.50, tipY - .05), (6.33, tipY - .07)]),
                       (13.3, [(6.33, tipY + .07), (6.50, tipY + .05), (6.50, tipY - .05), (6.33, tipY - .07)]), (13.6, [(6.36, tipY + .03), (6.46, tipY + .03), (6.46, tipY - .03), (6.36, tipY - .03)])], 3, 2, .3)
turned('body', 'store', MX, tipY, [(10.45, .004), (10.50, .04), (10.60, .063), (11.6, .064), (13.40, .064), (13.42, .05)], 12)
for k in range(4):
    an = np.pi / 4 + k * np.pi / 2
    vane('body', 'frame', MX, tipY, an, .06, .19, 10.86, 11.03, 11.0, 11.06); vane('body', 'frame', MX, tipY, an, .06, .21, 13.10, 13.36, 13.24, 13.40)
BX = 3.28; BYW = float(flat(np.float64(BX), 0, 0.)[1]); BY = BYW - .62
B_ = dict(pivot=(BX, BY, 11.2), axis=(1, 0, 0))
tube('body', 'frame', [(10.05, [(BX - .02, BYW), (BX + .02, BYW), (BX + .02, BYW - .10), (BX - .02, BYW - .10)]), (10.4, [(BX - .065, BYW + .02), (BX + .065, BYW + .02), (BX + .06, BY + .20), (BX - .06, BY + .20)]),
                       (12.4, [(BX - .065, BYW + .02), (BX + .065, BYW + .02), (BX + .06, BY + .20), (BX - .06, BY + .20)]), (12.9, [(BX - .02, BYW), (BX + .02, BYW), (BX + .02, BYW - .06), (BX - .02, BYW - .06)])], 3, 2, .3)
turned('bombR', 'olive', BX, BY, [(9.70, .055), (9.72, .075), (10.05, .085), (10.12, .12), (10.45, .155), (10.95, .205), (11.6, .23), (12.2, .20), (12.6, .165), (13.05, .14), (13.07, .06)], 18, **B_)
for k in range(4):
    an = np.pi / 4 + k * np.pi / 2
    vane('bombR', 'steel', BX, BY, an, .08, .29, 9.98, 10.24, 10.10, 10.26, **B_); vane('bombR', 'olive', BX, BY, an, .13, .52, 12.35, 13.05, 12.72, 13.08, **B_)
# Tank on the middle line, carried on a short pylon
turned('tankN', 'tank', 0, -1.27, [(7.60, .005), (7.68, .06), (8.1, .19), (8.8, .30), (9.6, .335), (11.2, .335), (12.1, .26), (12.9, .12), (13.2, .02)], 20)
plate('tankN', 'frame', [(0, -.80, 9.0), (0, -.80, 11.6), (0, -.98, 11.4), (0, -.98, 9.1)], .09)
for s_ in (1, -1): plate('tankN', 'frame', [(.05 * s_, -1.27, 12.35), (.05 * s_, -1.27, 13.15), (.52 * s_, -1.36, 13.2), (.52 * s_, -1.36, 12.85)], .02)
# Camera pod against the left intake: a ball with a pale window on a round body
turned('pod', 'pod', -1.36, -1.03, [(8.62, .02), (8.66, .10), (8.80, .165), (8.95, .175), (10.4, .165), (10.9, .12), (11.0, .02)], 18)
blister('pod', 'lens', (-1.42, -1.07, 8.73), (.10, .10, .09), 9)
plate('pod', 'frame', [(-1.34, -.70, 9.1), (-1.34, -.70, 10.6), (-1.36, -.92, 10.5), (-1.36, -.92, 9.2)], .08)

# ---------------------------------------------------------------- landing gear, ground at y = -2
N0 = dict(pivot=(0, -.62, 5.95), axis=(1, 0, 0))
oleo('gearN', (0, -.55, 5.95), (0, -1.70, 6.04), .095, .70, **N0)
for x in (-.045, .045): rod('gearN', 'white', (x * 1.5, -1.62, 5.98), (x, -1.50, 5.24), .022, m=8)      # catapult bar and its head
rod('gearN', 'red', (-.075, -1.50, 5.22), (.075, -1.50, 5.22), .030, m=9)
for x in (-.06, .06): rod('gearN', 'white', (x, -1.12, 6.03), (x * 2.4, -.62, 6.9), .036, m=10)
rod('gearN', 'white', (-.11, -.80, 6.58), (.11, -.80, 6.58), .02)
rod('gearN', 'alloy', (-.25, -1.715, 6.05), (.25, -1.715, 6.05), .042, m=12)
for x in (-.17, .17): wheel('gearN', x, 6.05, .285, .085)
scissors('gearN', (0, -1.28, 6.10), (0, -1.62, 6.11), (0, -1.45, 6.30), .055)
rod('gearN', 'white', (-.13, -1.16, 5.98), (.13, -1.16, 5.98), .040)
for x in (-.085, .085): rod('gearN', 'alloy', (x, -.98, 5.90), (x, -.98, 5.80), .062, .072, m=16); rod('gearN', 'chrome', (x, -.98, 5.805), (x, -.98, 5.793), .060, m=16)
hose('gearN', [(.07, -.60, 5.88), (.115, -.85, 5.92), (.10, -1.2, 5.93), (.07, -1.55, 5.98)], .010)
hose('gearN', [(-.07, -.60, 6.02), (-.12, -.9, 6.04), (-.10, -1.25, 6.05)], .009)
M0 = dict(pivot=(1.02, -.62, 11.05), axis=(0, 0, 1))
rod('gearR', 'white', (1.02, -.55, 11.05), (1.34, -1.32, 11.24), .115, .105, m=16, **M0); rod('gearR', 'alloy', (1.12, -.79, 11.11), (1.145, -.85, 11.125), .128, m=16)
rod('gearR', 'white', (1.24, -1.33, 11.24), (1.45, -1.33, 11.24), .085, m=14)                              # knee
for x in (1.30, 1.39): rod('gearR', 'white', (x, -1.32, 11.25), (x + .01, -1.60, 11.74), .058, .062, m=12)      # the trailing arm of a carrier jet
rod('gearR', 'white', (1.06, -.60, 11.62), (1.24, -1.14, 11.62), .070, m=14); rod('gearR', 'chrome', (1.24, -1.14, 11.62), (1.35, -1.48, 11.62), .044, m=12)
rod('gearR', 'alloy', (1.225, -1.10, 11.62), (1.24, -1.145, 11.62), .080, m=14)
rod('gearR', 'white', (.80, -.62, 11.35), (1.30, -1.24, 11.24), .045, m=10); rod('gearR', 'white', (1.05, -.60, 10.55), (1.30, -1.22, 11.16), .034, m=10)
rod('gearR', 'alloy', (1.30, -1.615, 11.75), (1.50, -1.615, 11.75), .055, m=12)
hose('gearR', [(1.10, -.62, 10.94), (1.24, -.92, 11.02), (1.42, -1.25, 11.14), (1.45, -1.40, 11.36), (1.44, -1.52, 11.6)], .012)
hose('gearR', [(1.0, -.70, 11.18), (1.14, -1.05, 11.28), (1.24, -1.38, 11.42), (1.36, -1.50, 11.66)], .010)
wheel('gearR', 1.56, 11.75, .385, .14, -1)
door('doorNR', 'doors', [(.27, -.74, 4.65), (.27, -.76, 5.85), (.42, -1.18, 5.75), (.42, -1.16, 4.85)], .035, edge='red', pivot=(.27, -.75, 5.2), axis=(0, 0, 1))
door('doorR', 'doors', [(1.33, -.62, 10.75), (1.33, -.60, 12.5), (1.60, -1.12, 12.4), (1.60, -1.14, 10.85)], .04, edge='red', pivot=(1.33, -.61, 11.6), axis=(0, 0, 1))


def well(name, x0, x1, s0, s1):
    S_, X_ = np.linspace(s0, s1, 14), np.linspace(x0, x1, 8)
    P = np.zeros((14, 8, 3))
    for i, q in enumerate(S_):
        low = section(q, 60)[1]; o = np.argsort(low[:, 0]); P[i] = np.stack([X_, np.interp(X_, low[o, 0], low[o, 1]) - .012, np.full(8, q)], -1)
    add(name, P, rect('dark', np.full((14, 8), .5), np.full((14, 8), .5)), flip=grid_normals(P)[7, 4, 1] > 0)


well('wellN', 0, .25, 4.65, 7.0); well('wellR', .62, 1.18, 10.75, 12.6)

# ---------------------------------------------------------------- cockpit
GL = [(3.02, .03, .03, .50), (3.30, .22, .20, .50), (3.75, .36, .47, .52), (4.15, .43, .68, .54), (4.60, .475, .82, .56), (5.10, .49, .85, .58), (5.70, .48, .78, .60), (6.20, .45, .66, .60), (6.70, .40, .55, .60)]
loft('glass', 'frame', GL, 26, 5)
gt = np.array(GL); wid, hei = PchipInterpolator(gt[:, 0], gt[:, 1]), PchipInterpolator(gt[:, 0], gt[:, 2]); cen = PchipInterpolator(gt[:, 0], gt[:, 3])
for a0 in (4.02, 6.28):
    P = ring([(s, float(wid(s)) + o, float(hei(s)) + o, float(cen(s))) for s, o in ((a0, -.004), (a0 + .005, .010), (a0 + .10, .010), (a0 + .105, -.004))], 24, start=0)
    add('body', P, rect('frame', np.full(P.shape[:2], .5), np.full(P.shape[:2], .5)), flip=grid_normals(P)[1, 3, 0] < 0)
pilot(1.045, 4.78)
rod('body', 'dark', (0, .55, 3.75), (0, .70, 3.98), .30, .26, 12)
rod('body', 'dark', (.09, .82, 3.98), (.10, 1.00, 4.02), .012, .010, 6)

# ================================================================ paint
pos, nor, hit = rasterise()
pos, nor, ao = ambient(pos, nor, hit)
X, Y, S = pos[..., 0], pos[..., 1], pos[..., 2]
s = lambda m: m / LEN
frames = [1.62, 2.6, 3.3, 4.4, 5.6, 6.8, 7.9, 9.3, 10.4, 11.5, 12.6, 13.7, 14.8, 15.7, 16.4]
for a0, a1 in zip(frames, frames[1:]):
    for v0, v1 in zip([0, .12, .26, .4, .5, .64, .78, .9], [.12, .26, .4, .5, .64, .78, .9, 1]): tile('body', s(a0), v0, s(a1), v1, rnd.normal(0, 7))
for f in frames: seam('body', [(s(f), 0), (s(f), 1)], f > 2)
for v in (.12, .26, .40, .62, .78, .90):
    for a0, a1 in zip(frames[1:], frames[2:]):
        if rnd.random() < .72: seam('body', [(s(a0), v), (s(a1), v)], rnd.random() < .6)
for u, v0, w, h in ((1.9, .06, .5, .10), (2.7, .30, .5, .12), (2.75, .66, .45, .10), (3.6, .34, .6, .10), (3.6, .62, .6, .10), (4.6, .36, .7, .08), (5.8, .64, .7, .10), (6.0, .30, .6, .08), (7.1, .22, .5, .08), (8.1, .20, .8, .09),
                    (9.6, .15, .6, .09), (10.6, .18, .7, .08), (11.7, .15, .6, .10), (12.8, .17, .7, .09), (13.9, .13, .6, .10), (14.9, .18, .6, .08), (11.0, .68, .5, .08), (12.0, .80, .4, .08), (13.0, .66, .6, .10), (14.0, .80, .6, .08), (15.0, .66, .5, .09)):
    hatch('body', s(u), v0, s(u + w), v0 + h)
hatch('body', s(4.65), .90, s(7.0), .999, False); hatch('body', s(10.75), .72, s(12.6), .84, False)
for u in (.10, .30, .48, .66): seam('intake', [(u, 0), (u, 1)])
for v in (.25, .5, .75): seam('intake', [(.1, v), (.66, v)])
hatch('intake', .34, .30, .44, .42); hatch('intake', .50, .55, .60, .70)
for k in (0, .5):
    for u in (.25, .45, .65, .82): seam('lex', [(u, k), (u, k + .49)])
    seam('lex', [(.1, k + .08), (.95, k + .08)]); seam('lex', [(.35, k + .22), (.95, k + .30)])
for chart in ('wingT', 'wingB'):
    uv = lambda x, c: CHART['wingT'](wing(x)[0] + c * wing(x)[1], x)
    ribs, spars = [1.45, 2.1, 2.8, 3.5, FOLD, 4.8, 5.5, FL1, TIP], [LE, .32, .47, .62, HL]
    for a0, a1 in zip(ribs, ribs[1:]):
        for c0, c1 in zip(spars, spars[1:]): T.polygon([px(chart, *uv(q, c)) for q, c in ((a0, c0), (a1, c0), (a1, c1), (a0, c1))], fill=int(128 + rnd.normal(0, 6)))
    for c in (.32, .47, .62): seam(chart, [uv(1.45, c), uv(TIP, c)])
    for x in ribs[1:-1]: seam(chart, [uv(x, LE), uv(x, HL)])
    seam(chart, [uv(1.4, LE), uv(TIP, LE)], False, 3); seam(chart, [uv(FL0, HL), uv(FL1, HL)], False, 3)
    seam(chart, [uv(FOLD, -.05), uv(FOLD, 1)], False, 6); seam(chart, [uv(FOLD + .05, 0), uv(FOLD + .05, 1)], False, 2)
    for x in (FL0, FL1): seam(chart, [uv(x, HL), uv(x, 1)], False, 3)
sv = lambda x, c: CHART['stab'](stab(np.float64(x))[0] + c * stab(np.float64(x))[1], x)
for c in (.12, .5, .88): seam('stab', [sv(x, c) for x in np.linspace(1.3, 3.45, 8)])
for x in (1.9, 2.6, 3.2): seam('stab', [sv(x, .03), sv(x, .97)])
for chart in ('finR', 'finL'):
    q = lambda h, c: CHART['finR'](fin(h)[0] + c * fin(h)[1], h)
    for c in (.10, .30, .50, .69): seam(chart, [q(-.1, c), q(TOP, c)], c < .6, 3 if c > .6 else 2)
    for h in (.25, .75, 1.25, 1.75, 2.15): seam(chart, [q(h, .03), q(h, .98 if h in (.25, 1.75) else .69)])
for u in (.12, .3, .55, .78): seam('tank', [(u, 0), (u, 1)]); seam('pod', [(u, 0), (u, 1)], False)
line, rivet, tone = drawn()

# Two greys: the darker one lies on top, the lighter one on the sides and below; the border is soft.
DARK, PALE = lin((124, 130, 134)), lin((156, 161, 164))
top = step_(.10, .62, nor[..., 1]) * ~chart_mask('wingB', 'store', 'tank', 'pod', 'finR', 'finL')
vv = np.clip((np.arange(SIZE) - R['lex'][1]) / R['lex'][3], 0, 1)[:, None] * np.ones((1, SIZE)); m = chart_mask('lex'); top[m] = (vv < .5)[m]
top[chart_mask('wingT')] = 1
col = PALE + (DARK - PALE) * top[..., None]
col *= (1 + tone * .55 + noise(70, 50) * .040 + noise(3, 3) * .016 + noise(34, 3) * .028)[..., None]
# Fresh paint over old: a jet that lives at sea is retouched in patches.
patch = step_(1.15, 1.45, noise(14, 9)); col *= (1 + patch * .10 - step_(1.2, 1.5, noise(10, 16)) * .08)[..., None]
radome = chart_mask('body') & (S < 1.62); col[radome] = (col * .4 + lin((128, 133, 135)) * .6)[radome]
# Dark sheen ahead of the windscreen, and the gun's sooty mouth
glare = chart_mask('body') & (S > 1.70) & (S < 3.35) & (nor[..., 1] > .80) & (X < .30); col[glare] = (col * .45 + lin((74, 80, 84)) * .55)[glare]
gunm = np.exp(-((S - 1.52) / .16) ** 2 - (X / .07) ** 2) * (nor[..., 1] > .4) * chart_mask('body'); col *= (1 - .85 * np.clip(gunm * 1.6, 0, 1))[..., None]
sill = chart_mask('body') & (S > 3.08) & (S < 6.4) & (nor[..., 1] > .1) & (X < wid(np.clip(S, 3.02, 6.7)) + .012); col[sill] = lin((24, 26, 27))
rim = chart_mask('body') & (S > 3.02) & (S < 6.5) & (nor[..., 1] > 0) & ~sill & (X < wid(np.clip(S, 3.02, 6.7)) + .05); col[rim] = (col * .6)[rim]
# Walkways: a rough darker strip on each extension beside the canopy
rough = np.full((SIZE, SIZE), .62); metal = np.full((SIZE, SIZE), .08)
walk = chart_mask('lex') & (vv < .5) & (X > .72) & (X < XO(np.clip(S, 3.9, 9.6)) - .22) & (S > 6.0) & (S < 9.6); col[walk] *= .90; rough[walk] = .85
grime = np.clip(gaussian_filter(line, 2.6) * .9 + seep(line, .965) * .55 + .10 * np.clip(noise(30, 14), 0, 3), 0, .7)
grime = np.clip(grime + step_(12.6, 16.4, S) * .18 * chart_mask('body', 'stab') * (Y < .5), 0, .8) * (~chart_mask('nozzle', 'duct'))
col = col * (1 - grime[..., None] * .45) + lin((58, 54, 48)) * grime[..., None] * .13
col *= (1 - line * .60)[..., None]
col *= (.8 + .2 * ao)[..., None]      # the game applies the rest, to the light of the sky only
rough = np.clip(rough + grime * .25 + noise(18, 10) * .03, .3, .95); rough[radome] = .45
# The strips along the engines take the heat bare: brown-grey metal
hot = chart_mask('body') * step_(15.75, 15.9, S); col = col * (1 - hot[..., None] * .6) + lin((104, 102, 98)) * hot[..., None] * .6 * (1 + noise(20, 4) * .12)[..., None]; metal += hot * .35
m = chart_mask('nozzle'); x, y, w, h = R['nozzle']; u = np.clip((np.arange(SIZE) - x) / w, 0, 1)
band = np.stack([np.interp(u, [0, .30, .34, .55, .8, 1], c) for c in ([.10, .13, .085, .105, .075, .035], [.10, .125, .078, .092, .066, .032], [.10, .115, .070, .082, .060, .030])], -1)
vane_ = np.clip((np.arange(SIZE) - y) / h, 0, 1) * PET; edge = np.abs((vane_ % 1) - .5) * 2
nz = band[None] * (1.10 - .65 * step_(.86, 1, edge))[:, None, None] * (1 + noise(30, 2) * .12 + noise(3, 3) * .06)[..., None]
col[m] = nz[m]; metal[m] = .75; rough[m] = np.clip(.45 + noise(20, 3) * .06, .3, .65)[m]
dm = chart_mask('duct'); du = np.clip((np.arange(SIZE) - R['duct'][0]) / R['duct'][2], 0, 1)
col[dm] = (lin((168, 174, 178))[None, None] * np.interp(du, [0, .10, .3, .55, 1], [.9, .7, .22, .05, .01])[None, :, None] * np.ones((SIZE, 1, 1)))[dm]; metal[dm] = 0; rough[dm] = .7
deep = chart_mask('body') & (S > 8.0) & (S < 9.55) & (Y < .34) & (nor[..., 0] > .2); col[deep] *= (1 - .85 * step_(8.0, 8.9, S))[..., None][deep]
for name, c, ro, me in (('white', (204, 206, 204), .45, 0), ('rubber', (28, 28, 29), .9, 0), ('steel', (112, 114, 116), .4, .8), ('dark', (14, 14, 15), .55, 0), ('frame', (124, 132, 138), .5, .1),
                        ('seat', (34, 36, 35), .8, 0), ('helmet', (196, 198, 196), .3, .05), ('suit', (72, 78, 60), .9, 0), ('chrome', (210, 212, 215), .12, 1), ('doorIn', (198, 200, 196), .6, 0), ('mark', (66, 72, 78), .7, 0),
                        ('liner', (70, 64, 58), .7, .2), ('lens', (150, 176, 120), .05, .4), ('olive', (86, 88, 72), .65, 0)):
    m = chart_mask(name); col[m] = lin(c); rough[m] = ro; metal[m] = me; ao[m] = 1

save_textures(f'{OUT}/f18', col, line, rivet, ao, rough, metal, ['nozzle'])
save_mesh(f'{OUT}/f18', CG, ('gearN', 'wheelN', 'tag', 'tankN', 'pod'))
