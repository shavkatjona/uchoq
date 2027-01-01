import sys, math; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from jetlib import *
from f22 import bay_top
T = lambda d: math.tan(math.radians(d))

def build():
    reset(); P = {}
    def s(st, *p): return (-st, [(0, p[0][1]), *p[1:-1], (0, p[-1][1])])
    # top, shoulder, side high, side, side low, belly corner, belly
    rows = [
        s(0.00, (0, .0), (.006, -.002), (.011, -.007), (.014, -.014), (.011, -.021), (.006, -.026), (0, -.028)),
        s(0.40, (0, .13), (.08, .115), (.15, .07), (.175, -.01), (.15, -.09), (.08, -.135), (0, -.15)),
        s(1.20, (0, .30), (.20, .27), (.35, .15), (.41, -.03), (.36, -.22), (.21, -.34), (0, -.38)),
        s(2.20, (0, .46), (.29, .41), (.50, .22), (.585, -.04), (.52, -.33), (.32, -.50), (0, -.56)),
        s(3.20, (0, .60), (.35, .51), (.58, .26), (.67, -.05), (.60, -.40), (.39, -.60), (0, -.67)),
        s(3.55, (0, .68), (.36, .56), (.60, .28), (.685, -.05), (.61, -.42), (.40, -.62), (0, -.69)),
        s(4.10, (0, 1.05), (.37, .86), (.615, .42), (.70, -.05), (.62, -.43), (.41, -.64), (0, -.71)),
        s(4.60, (0, 1.24), (.41, 1.02), (.63, .50), (.71, -.05), (.63, -.44), (.42, -.65), (0, -.72)),
        s(5.60, (0, 1.37), (.44, 1.12), (.645, .54), (.72, -.04), (.64, -.45), (.43, -.66), (0, -.73)),
        s(6.80, (0, 1.33), (.45, 1.10), (.66, .54), (.73, -.02), (.65, -.45), (.43, -.67), (0, -.74)),
        s(7.60, (0, 1.17), (.46, 1.00), (.68, .54), (.76, .0), (.66, -.45), (.43, -.66), (0, -.73)),
        s(8.80, (0, .92), (.50, .82), (.80, .52), (.90, .10), (.68, -.36), (.43, -.56), (0, -.62)),
        s(10.5, (0, .74), (.55, .68), (.95, .52), (1.10, .24), (.75, -.06), (.42, -.24), (0, -.28)),
        s(12.5, (0, .60), (.60, .57), (1.0, .48), (1.15, .28), (.75, .10), (.42, .04), (0, .02)),
        s(15.0, (0, .44), (.60, .43), (.95, .38), (1.05, .25), (.75, .12), (.42, .08), (0, .07)),
        s(17.0, (0, .28), (.45, .28), (.66, .26), (.72, .19), (.60, .12), (.40, .10), (0, .09)),
        s(17.95, (0, .19), (.40, .19), (.60, .18), (.66, .165), (.56, .15), (.38, .145), (0, .14)),
    ]
    body = loft('body', rows, step=.12, sub=6, sh=30)
    # engine boxes with raked intakes, tilted a little as on the real one
    def n(st, it, ot, ob, ib, d=(0, 0, 0, 0)): return (-st, [(*it, d[0]), (*ot, d[1]), (*ob, d[2]), (*ib, d[3])])
    duct = [n(6.55, (1.02, .46), (1.90, .40), (1.86, -.68), (1.00, -.64), (0, 0, -.62, -.62)), n(7.9, (1.00, .52), (1.98, .44), (1.93, -.76), (.98, -.74), (0, 0, -.2, -.2)),
            n(9.0, (.96, .54), (2.05, .46), (1.99, -.78), (.93, -.76)), n(11.0, (.88, .54), (2.14, .46), (2.02, -.72), (.88, -.72))]
    eng = loft('eng', duct, sharp=(0, 1, 2, 3), step=.15, sub=7, closed=True, cap=(False, False))
    def ring(st, cx, cz, w, h, p): # rounded box, superellipse
        o = []
        for i in range(28):
            a = 2 * math.pi * i / 28 + math.pi / 4; c_, s_ = math.cos(a), math.sin(a); o.append((cx - w * abs(c_) ** (2 / p) * (1 if c_ > 0 else -1) * -1, cz + h * abs(s_) ** (2 / p) * (1 if s_ > 0 else -1)))
        return (-st, o)
    cow = loft('cow', [ring(10.85, 1.50, -.115, .62, .60, 9), ring(12.2, 1.49, -.13, .63, .59, 5), ring(13.8, 1.45, -.12, .63, .60, 3.2), ring(15.4, 1.41, -.10, .62, .61, 2.5), ring(16.6, 1.40, -.08, .60, .60, 2.1), ring(16.95, 1.40, -.08, .585, .585, 2)], step=.15, sub=2, closed=True, cap=(False, False))
    k = .03
    def inner(r, back, sh): return (r[0] - back, [(p[0] + (sh if i in (0, 3) else -sh), p[1] + (-sh if i < 2 else sh), *p[2:]) for i, p in enumerate(r[1])])
    duck = loft('duck', [duct[0], inner(duct[0], .04, k), inner(duct[1], 0, .06), n(9.5, (1.08, .30), (1.92, .28), (1.86, -.62), (1.06, -.62)), n(11.0, (1.15, .2), (1.85, .2), (1.85, -.5), (1.15, -.5))], sharp=(0, 1, 2, 3), step=.2, sub=7, closed=True, cap=(False, True), mat='white'); flip(duck)
    ramp = obj('ramp', [(1.05, -6.6, .43), (1.87, -6.6, .37), (1.90, -8.0, .12), (1.03, -8.0, .15), (1.05, -9.2, .30), (1.90, -9.2, .27)], [(0, 1, 2, 3), (3, 2, 5, 4)], mat='white', smooth=False)
    # fixed glove over the intake, up to the turning point of the wing
    gl = Wing([(.55, -5.75), (1.0, -6.35), (2.86, -6.35 - 1.86 * T(68)), (3.05, -11.4)], [(.55, -13.9), (2.1, -13.6), (2.60, -13.0), (3.05, -11.9)], lambda q: .052, ((0, 0, .47), (1, 0, 0), (0, 0, 1)), tip=.12)
    glove = gl.part('glove', .55, 3.05, nc=14)
    # turning wing, drawn at 20 degrees of sweep; its tip at 9.77 m
    pv = (2.72, -10.55)
    le = [(2.2, -9.75), (3.1, -9.98), (9.60, -9.98 - 6.5 * T(20)), (9.77, -12.75)]; te = [(2.2, -13.25), (3.1, -13.20), (9.60, -13.2 - 6.5 * T(2.5)), (9.77, -13.35)]
    W = Wing(le, te, lambda q: .10 - .004 * q, ((0, 0, .46), (1, 0, 0), (0, 0, 1)), tip=.12, camber=.012, drop=lambda q: -.012 * (q - 2.7))
    f_ = line(le); t_ = line(te); ch = lambda c: [(q, f_(q) + (t_(q) - f_(q)) * c) for q in (2.2, 3.1, 9.6, 9.77)]
    wing = join('wingR', [W.part('w', 2.2, 3.35, nc=14), W.part('w', 3.35, 9.3, ch(.10), ch(.74)), W.part('w', 9.3, 9.77)])
    slat = W.hinge(W.part('slatR', 3.35, 9.3, None, ch(.10), nc=6, gap=.004), (3.35, ch(.12)[1][1] - .09), (9.3, -12.55))
    flap = W.hinge(W.part('flapR', 3.35, 9.3, ch(.74), None, nose=True, nc=6, gap=.005), (3.35, line(ch(.76))(3.35)), (9.3, line(ch(.76))(9.3)))
    la = lathe('la', [(0, 0), (.012, .05), (-.02, .06)], (9.73, -12.6, .37), (1, .3, 0), 12, 'lampG'); wing = join('wingR', [wing, la])
    P['wingR'] = pivot(wing, (*pv, .46), (0, 0, 1), (0, 1, 0)); P['slatR'], P['flapR'] = slat, flap; child(slat, P['wingR']); child(flap, P['wingR'])
    st = Wing([(1.95, -14.05), (4.75, -14.05 - 2.8 * T(51)), (4.985, -17.95)], [(1.95, -17.1), (4.75, -18.95), (4.985, -18.75)], .045, ((0, 0, -.06), (1, 0, 0), (0, 0, 1)), tip=.05, sharp_=True)
    P['stabR'] = st.hinge(st.part('stabR', 2.03, 4.985, nc=12), (2.0, -16.1), (4.9, -16.1))
    c = math.radians(5); S, U = (math.sin(c), 0, math.cos(c)), (-math.cos(c), 0, math.sin(c))
    fin = Wing([(0, -13.1), (.35, -13.45), (2.55, -13.45 - 2.2 * T(47)), (2.68, -16.35)], [(0, -16.9), (2.55, -17.45), (2.68, -17.3)], .05, ((1.52, 0, .30), S, U), tip=.05, sharp_=True)
    rh = [(0, -15.95), (2.68, -16.95)]
    parts = [fin.part('f', 0, .32), fin.part('f', .32, 1.95, None, rh), fin.part('f', 1.95, 2.68)]
    P['rudR'] = fin.hinge(fin.part('rudR', .32, 1.95, rh, None, nose=True, nc=6, gap=.006), (.32, -16.1), (1.95, -16.7))
    c2 = math.radians(18); parts.append(Wing([(0, -14.6), (.5, -15.3)], [(0, -16.5), (.5, -16.3)], .05, ((1.75, 0, -.55), (math.sin(c2), 0, -math.cos(c2)), (math.cos(c2), 0, math.sin(c2))), tip=.04, sharp_=True).part('vent', 0, .5))
    # variable nozzle of the F110
    noz = []; N = 12; V, F = [], []; M = N * 4; y0, y1 = -16.9, -17.95
    for d, dr in ((0, 0), (1, -.03)):
        for i in range(M):
            a = 2 * math.pi * i / M; gr = .012 if i % 4 == 0 else 0
            for t in (0, .3, .65, 1): r = .585 - .15 * t ** 1.4 + dr - gr; V.append((1.40 + r * math.cos(a), y0 + (y1 - y0) * t, -.08 + r * math.sin(a)))
    for d in (0, 1):
        for i in range(M):
            for j in range(3): a, b = d * M * 4 + i * 4 + j, d * M * 4 + (i + 1) % M * 4 + j; F.append((a, b, b + 1, a + 1))
    for i in range(M): a, b = i * 4 + 3, (i + 1) % M * 4 + 3; F.append((a, b, b + M * 4, a + M * 4))
    tail = [obj('noz', V, F, mat='metal', sharp=25), lathe('jp', [(0, .54), (-.7, .52), (-2.0, .48), (-2.0, 0)], (1.40, -17.3, -.08), n=40, mat='hot')]; flip(tail[1])
    for r in (.2, .34): tail.append(lathe('ring', [(0, r), (.05, r + .02), (.05, r - .02)], (1.40, -15.6, -.08), n=32, mat='hot', close=True))
    for i in range(10): a = math.pi * i / 5; tail.append(box('sp', (1.40 + .27 * math.cos(a), -15.62, -.08 + .27 * math.sin(a)), (.4, .05, .025), 'hot', rot=Matrix.Rotation(-a, 3, 'Y')))
    # canopy: fixed windscreen and a long moving part for two
    def pl(z): return ((0, -5, z), (0, 0, -1))
    a, b, bow = .50, -7.95, -4.42
    F0 = ((0, -3.3, 0), (0, 1, 0))
    wind = planepatch(body, 'wind', [pl(.56), F0, ((0, bow + .03, 0), (0, -1, 0))], .02, mat='glass')
    wf = [planepatch(body, 'wf', [pl(a), ((0, -5, .56), (0, 0, 1)), F0, ((0, bow, 0), (0, -1, 0))], .05), planepatch(body, 'wb', [pl(.56), ((0, bow + .03, 0), (0, 1, 0)), ((0, bow, 0), (0, -1, 0))], .03, mat='dark')]
    for x in (-.30, .30):  # posts of the flat front pane
        q = tube('post', (x * 1.02, -3.52, .60), (x * .95, -4.40, 1.045), .022, mat='skin', n=8); wf.append(q)
    gp = [((0, bow, 0), (0, 1, 0)), ((0, b, 0), (0, -1, 0))]
    glass = planepatch(body, 'canopy', [pl(.56), ((0, bow - .035, 0), (0, 1, 0)), ((0, b + .25, 0), (0, -1, 0))], .02, mat='glass')
    cf = [planepatch(body, 'c1', [pl(a), ((0, -5, .56), (0, 0, 1)), *gp], .05), planepatch(body, 'c2', [pl(.56), gp[0], ((0, bow - .035, 0), (0, -1, 0))], .03, mat='dark'), planepatch(body, 'c3', [pl(.56), gp[1], ((0, b + .25, 0), (0, 1, 0))], .05), planepatch(body, 'c4', [pl(.56), ((0, -6.05, 0), (0, 1, 0)), ((0, -6.17, 0), (0, -1, 0))], .05)]
    cut(body, sideprism('c', [(-3.3, a), (-3.3, 1.9), (b, 1.9), (b, a)], -2, 2))
    P['canopy'] = pivot(join('canopy', [glass, *cf]), (0, b, a + .1), (1, 0, 0))
    tub = bay_top(body, [(.50, -3.75), (.56, -4.4), (.58, -7.3), (.48, -7.7), (-.48, -7.7), (-.58, -7.3), (-.56, -4.4), (-.50, -3.75)], -.42, 'tub')
    # wells
    nb = [(.30, -3.6), (.30, -5.45), (-.30, -5.45), (-.30, -3.6)]
    P['doorNR'] = pivot(skinpatch(body, 'dNR', [(0, -3.6), (.30, -3.6), (.30, -5.1), (0, -5.1)], -1), (.30, -4.3, -.66), (0, 1, 0)); P['doorNL'] = pivot(skinpatch(body, 'dNL', [(-.30, -3.6), (0, -3.6), (0, -5.1), (-.30, -5.1)], -1), (-.30, -4.3, -.66), (0, 1, 0))
    wells = [bay(body, nb, -.72, -.43, 'wellN')]
    dm = planepatch(eng, 'dM', [((1.35, 0, 0), (-1, 0, 0)), ((0, -9.2, 0), (0, 1, 0)), ((0, -10.95, 0), (0, -1, 0)), ((0, 0, -.3), (0, 0, 1))], .03)
    P['doorMR'] = pivot(dm, (1.35, -10.1, -.74), (0, 1, 0))
    wm = bay(eng, [(1.35, -9.2), (1.92, -9.2), (1.92, -10.9), (1.35, -10.9)], -.8, -.2, 'wellM'); cut(eng, prism('c', [(1.5, -9.2), (2.6, -9.2), (2.6, -10.9), (1.5, -10.9)], -1, -.3))
    G = -1.95; y = -4.95
    w1 = wheel('tyreN', (.16, y, G + .28), .28, .14); w2 = wheel('tyreN2', (-.16, y, G + .28), .28, .14)
    leg = join('gearN', [tube('l', (0, y, -.45), (0, y, -1.25), .085, mat='white'), tube('l', (0, y, -1.2), (0, y, G + .28), .055, mat='chrome'), tube('l', (0, y, -1.05), (0, y + .9, -.5), .04, mat='white'), tube('ax', (-.2, y, G + .28), (.2, y, G + .28), .04), box('lt', (0, y + .1, -1.05), (.18, .06, .16), 'dark', .01),
        lathe('lamp', [(0, 0), (.01, .06), (-.04, .065)], (0, y + .14, -1.05), (0, 1, 0), 16, 'lampW'), box('bar', (0, y + .28, G + .45), (.08, .5, .06), 'white', .015), tube('sc', (0, y - .1, -1.2), (0, y - .24, -1.4), .02, mat='white', n=8), tube('sc', (0, y - .24, -1.4), (0, y - .1, -1.6), .02, mat='white', n=8)])
    P['gearN'] = pivot(leg, (0, y, -.45), (1, 0, 0)); P['wheelN'] = pivot(join('wheelN', [w1[0], *w1[1], w2[0], *w2[1]]), (0, y, G + .28), (1, 0, 0)); child(P['wheelN'], P['gearN'])
    x, y = 2.5, -11.6; t, r = wheel('tyreR', (x, y, G + .47), .47, .29)
    leg = join('gearR', [tube('l', (1.95, y + .5, -.1), (2.2, y, -1.15), .10, mat='white'), tube('l', (2.19, y, -1.1), (2.25, y, G + .42), .065, mat='chrome'), tube('ax', (2.2, y, G + .47), (x, y, G + .47), .055), tube('b', (2.15, y + .1, -.95), (1.75, y + 1.3, -.5), .045, mat='white'), tube('b', (2.15, y, -.95), (1.5, y + .2, -.6), .04, mat='white'),
        tube('sc', (2.2, y - .1, -1.1), (2.22, y - .28, -1.28), .024, mat='white', n=8), tube('sc', (2.22, y - .28, -1.28), (2.25, y - .1, -1.5), .024, mat='white', n=8), lathe('br', [(-.1, .2), (-.02, .2)], (x - .1, y, G + .47), (1, 0, 0), 24, 'dark')])
    P['gearR'] = pivot(leg, (1.95, y + .5, -.2), (1, 0, 0)); P['wheelR'] = pivot(join('wheelR', [t, *r]), (x, y, G + .47), (1, 0, 0)); child(P['wheelR'], P['gearR'])
    extra = [lathe('hook', [(0, .035), (1.6, .03), (1.65, .06), (1.8, .05), (1.82, 0)], (0, -15.6, -.02), (0, -1, -.02), 10, 'dark'), lathe('tcs', [(0, 0), (.06, .09), (.14, .125), (.9, .13), (1.15, .05), (1.2, 0)], (0, -1.45, -.60), (0, -1, -.06), 24, 'dark'), lathe('pit', [(0, .008), (.45, .014)], (0, .42, -.014), (0, -1, 0), 8, 'metal')]
    eng = join('eng', [eng, cow, duck, ramp, glove, *parts, *tail, wm]); other = mirrored(eng, 'engL')
    for q in ('stabR', 'rudR', 'doorMR'): P[q].name = q; P[q[:-1] + 'L'] = mirrored(P[q], q[:-1] + 'L')
    for q, kids in (('gearR', ('wheelR',)), ('wingR', ('slatR', 'flapR'))):
        P[q[:-1] + 'L'] = mirrored(P[q], q[:-1] + 'L')
        for c in kids: P[c[:-1] + 'L'] = mirrored(P[c], c[:-1] + 'L'); child(P[c[:-1] + 'L'], P[q[:-1] + 'L'])
    w = P['wingL'].data.attributes['kind']; v = np.zeros(len(w.data), np.int32); w.data.foreach_get('value', v); v[v == MATS.index('lampG')] = MATS.index('lampR'); w.data.foreach_set('value', v)
    P['body'] = join('body', [body, tub, *wells, eng, other, wind, *wf, *extra])
    for q, o in P.items(): o.name = q
    return P

if __name__ == '__main__':
    P = build(); print({k: len(o.data.polygons) for k, o in P.items()})
    preview('/tmp/f14.png', [dict(dir=(0, 0, 1), at=(0, -9.5, 0), ortho=21), dict(dir=(1, 0, 0), at=(0, -9.5, .5), ortho=21), dict(dir=(.8, 1, .35), at=(0, -8.5, 0), dist=26), dict(dir=(.7, -1, .5), at=(0, -11, 0), dist=26), dict(dir=(0, 1, .0), at=(0, 0, .5), ortho=21), dict(dir=(.9, .8, -.25), at=(0, -8, -.5), dist=15)])
