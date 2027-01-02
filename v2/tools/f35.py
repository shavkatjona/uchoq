import sys, math; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from jetlib import *
from detail import *
from f22 import bay_top
T = lambda d: math.tan(math.radians(d))

def build():
    reset(); P = {}
    def s(st, *p): return (-st, [(0, p[0][1]), *p[1:-1], (0, p[-1][1])])
    rows = [
        s(0.00, (0, -.13), (.004, -.125), (.008, -.13), (.012, -.14), (.008, -.15), (.004, -.155), (0, -.157)),
        s(0.35, (0, .03), (.08, .015), (.155, -.04), (.20, -.125), (.15, -.21), (.07, -.255), (0, -.265)),
        s(1.00, (0, .22), (.18, .19), (.35, .07), (.45, -.10), (.34, -.30), (.17, -.41), (0, -.44)),
        s(1.80, (0, .42), (.25, .37), (.50, .17), (.66, -.06), (.50, -.38), (.25, -.56), (0, -.60)),
        s(2.45, (0, .58), (.30, .50), (.57, .25), (.78, -.02), (.60, -.44), (.30, -.65), (0, -.69)),
        s(3.10, (0, .90), (.35, .74), (.62, .36), (.88, .03), (.68, -.48), (.34, -.71), (0, -.75)),
        s(3.80, (0, 1.14), (.39, .95), (.65, .47), (.97, .08), (.75, -.50), (.38, -.75), (0, -.79)),
        s(4.50, (0, 1.19), (.41, 1.01), (.68, .54), (1.06, .12), (.82, -.52), (.42, -.78), (0, -.82)),
        s(5.20, (0, 1.10), (.43, .97), (.76, .58), (1.15, .16), (.90, -.54), (.46, -.80), (0, -.85)),
        s(6.20, (0, .96), (.52, .88), (.95, .60), (1.32, .18), (1.02, -.56), (.52, -.84), (0, -.90)),
        s(7.60, (0, .88), (.58, .82), (1.08, .58), (1.50, .18), (1.12, -.58), (.58, -.88), (0, -.94)),
        s(9.40, (0, .84), (.58, .78), (1.05, .55), (1.48, .16), (1.08, -.56), (.56, -.84), (0, -.90)),
        s(11.2, (0, .76), (.50, .70), (.88, .48), (1.14, .10), (.90, -.50), (.48, -.72), (0, -.76)),
        s(12.6, (0, .67), (.38, .60), (.64, .36), (.76, .03), (.64, -.34), (.38, -.56), (0, -.60)),
        s(13.55, (0, .63), (.32, .54), (.55, .32), (.63, .0), (.55, -.32), (.32, -.54), (0, -.62)),
    ]
    body = loft('body', rows, sharp=(3,), step=.12, sub=6, sh=30, cap=(True, False))
    def n(st, it, ot, ob, ib, d=(0, 0, 0, 0)): return (-st, [(*it, d[0]), (*ot, d[1]), (*ob, d[2]), (*ib, d[3])])
    lip = (-.25, .0, -.55, -.75)
    duct = [n(4.55, (.98, .50), (1.55, .30), (1.36, -.62), (.86, -.74), lip), n(5.5, (.95, .58), (1.70, .28), (1.46, -.66), (.78, -.78), (0, 0, -.1, -.15)),
            n(6.6, (.80, .66), (1.79, .26), (1.53, -.70), (.6, -.84)), n(8.6, (.55, .74), (1.84, .22), (1.56, -.72), (.5, -.86)),
            n(10.6, (.50, .70), (1.68, .18), (1.42, -.64), (.45, -.76)), n(12.2, (.62, .46), (1.52, .16), (1.34, -.44), (.62, -.50)),
            n(13.6, (.72, .24), (1.46, .12), (1.32, -.28), (.74, -.30)), n(15.0, (.94, .09), (1.42, .05), (1.34, -.10), (.98, -.10))]
    eng = loft('eng', duct, sharp=(0, 1, 2, 3), step=.15, sub=7, closed=True, cap=(False, True))
    k = .035
    def inner(r, back, sh): return (r[0] - back, [(p[0] + (sh if i in (0, 3) else -sh), p[1] + (-sh if i < 2 else sh), *p[2:]) for i, p in enumerate(r[1])])
    duck = loft('duck', [duct[0], inner(duct[0], .05, k), inner(duct[1], 0, .07), n(6.9, (.72, .50), (1.45, .24), (1.3, -.55), (.66, -.6)), n(8.4, (.35, .40), (1.0, .32), (.95, -.4), (.35, -.45))], sharp=(0, 1, 2, 3), step=.2, sub=7, closed=True, cap=(False, True), mat='white'); flip(duck)
    # the bump before the intake
    bump = obj('bump', *ball((.90, -5.05, -.10), (.26, 1.15, .50)))
    le = [(1.0, -5.55), (1.62, -5.95), (5.1, -5.95 - 3.48 * T(34.2)), (5.335, -8.75)]
    te = [(1.0, -11.25), (1.62, -11.10), (5.1, -11.10 + 3.48 * T(13.5)), (5.335, -9.85)]
    W = Wing(le, te, lambda q: .058 - .003 * q, ((0, 0, .18), (1, 0, 0), (0, 0, 1)), tip=.05, camber=.004)
    fl = [(0, -5.9), (1.62, -6.42), (5.1, -8.66), (5.335, -8.95)]; fr = [(0, -9.95), (1.62, -9.78), (5.1, -9.45), (5.335, -9.4)]
    parts = [W.part('w', 1.0, 1.95), W.part('w', 1.95, 4.95, fl, fr), W.part('w', 4.95, 5.335)]
    P['slatR'] = W.hinge(W.part('slatR', 1.95, 4.95, None, fl, nc=6, gap=.005), (1.95, -6.63), (4.95, -8.56))
    P['flapR'] = W.hinge(W.part('flapR', 1.95, 4.95, fr, None, nose=True, nc=6, gap=.006), (1.95, -9.75), (4.95, -9.46))
    st = Wing([(1.15, -11.75), (1.45, -11.95), (3.35, -11.95 - 1.9 * T(34.2)), (3.43, -13.6)], [(1.15, -14.9), (1.45, -15.15), (2.0, -15.6), (3.2, -15.1), (3.43, -14.7)], .045, ((0, 0, .0), (1, 0, 0), (0, 0, 1)), tip=.05, sharp_=True)
    P['stabR'] = st.hinge(st.part('stabR', 1.47, 3.43, nc=12), (1.3, -13.65), (3.3, -13.65))
    c = math.radians(25); S, U = (math.sin(c), 0, math.cos(c)), (-math.cos(c), 0, math.sin(c))
    fin = Wing([(0, -9.75), (.2, -9.75), (2.42, -9.75 - 2.22 * T(35)), (2.5, -11.6)], [(0, -13.35), (.5, -13.3), (2.42, -12.75), (2.5, -12.5)], .05, ((1.30, 0, .28), S, U), tip=.05, sharp_=True)
    rh = [(0, -12.25), (2.5, -12.05)]
    parts += [fin.part('f', 0, .3), fin.part('f', .3, 2.2, None, rh), fin.part('f', 2.2, 2.5)]
    P['rudR'] = fin.hinge(fin.part('rudR', .3, 2.2, rh, None, nose=True, nc=6, gap=.006), (.3, -12.2), (2.2, -12.04))
    cut(eng, prism('c', [(1.0, -5.0), (.2, -5.0), (.2, -4.0), (.95, -4.0)], .0, .01)) if 0 else None
    # round nozzle with saw edges
    V, F = [], []; N = 15; z0 = .0; R0, R1 = .635, .50; y0, y1 = -13.5, -14.75
    for side, dr in ((0, 0), (1, -.035)):
        for i in range(N * 4):
            a = 2 * math.pi * i / (N * 4); u = (i % 4) / 4; tooth = .16 * (1 - abs(2 * u - 1)); gr = .006 if i % 4 == 0 else 0
            for t in (0, .35, .7, 1): r = R0 + (R1 - R0) * t ** 1.5 + dr - gr; V.append((r * math.cos(a), y0 + (y1 - y0 + .08 - tooth) * t, z0 + r * math.sin(a)))
    M = N * 4
    for d in (0, 1):
        for i in range(M):
            for j in range(3): a, b = d * M * 4 + i * 4 + j, d * M * 4 + (i + 1) % M * 4 + j; F.append((a, b, b + 1, a + 1))
    for i in range(M): a, b = i * 4 + 3, (i + 1) % M * 4 + 3; F.append((a, b, b + M * 4, a + M * 4))
    noz = obj('noz', V, F, mat='metal', sharp=25)
    tail = [lathe('jp', [(0, .59), (-.8, .56), (-1.9, .53)], (0, -14.1, z0), n=48, mat='hot'), *burner((0, -12.15, z0), .53)]; flip(tail[0])
    # glass window of the sensor under the nose, gun bulge on the left shoulder
    eots = obj('eots', [(0, -1.45, -.515), (.17, -1.75, -.55), (.17, -2.05, -.59), (0, -2.3, -.665), (-.17, -2.05, -.59), (-.17, -1.75, -.55), (0, -1.72, -.69), (0, -2.05, -.73)], [(0, 1, 6), (1, 2, 7, 6), (2, 3, 7), (3, 4, 7), (4, 5, 6, 7), (5, 0, 6)], mat='chrome', smooth=False)
    gun = obj('gun', *ball((-1.02, -6.9, .62), (.18, 1.15, .15)))
    # canopy
    a, b = .50, -6.05
    def pl(z): return ((0, -4.2, z), (0, -.05, -1))
    F0 = ((0, -2.2, 0), (0, 1, 0))
    glass = planepatch(body, 'canopy', [pl(.56), ((0, b + .1, 0), (0, -1, 0)), F0], .02, mat='glass')
    fr1 = planepatch(body, 'f1', [pl(a), ((0, -4.2, .56), (0, .05, 1)), ((0, b, 0), (0, -1, 0)), F0], .05)
    fr2 = planepatch(body, 'f2', [pl(.56), ((0, b, 0), (0, -1, 0)), ((0, b + .1, 0), (0, 1, 0))], .05)
    bow = planepatch(body, 'f3', [pl(.56), ((0, -3.40, 0), (0, -1, 0)), ((0, -3.345, 0), (0, 1, 0))], .035, mat='dark')
    bm = bmesh.new(); bm.from_mesh(bow.data)
    for v in bm.verts: v.co.x *= .965; v.co.z -= .03
    bm.to_mesh(bow.data); bm.free()
    cut(body, sideprism('c', [(-2.2, .40), (-2.2, 1.7), (b, 1.7), (b, .5925)], -2, 2))
    P['canopy'] = pivot(join('canopy', [glass, fr1, fr2, bow]), (0, -2.6, .45), (1, 0, 0))
    tub = bay_top(body, [(.50, -2.95), (.55, -3.7), (.55, -5.55), (.45, -5.85), (-.45, -5.85), (-.55, -5.55), (-.55, -3.7), (-.50, -2.95)], -.42, 'tub')
    nb = [(.28, -2.9), (.28, -4.55), (-.28, -4.55), (-.28, -2.9)]
    nosedoors(P, skinpatch(body, 'dNR', [(0, -2.9), (.28, -2.9), (.28, -4.1), (0, -4.1)], -1), skinpatch(body, 'dNL', [(-.28, -2.9), (0, -2.9), (0, -4.1), (-.28, -4.1)], -1), .28, -2.9, -4.1, -3.5, -.74, -.735)
    wells = [bay(body, nb, -.8, -.45, 'wellN'), *well(-.27, .27, -2.92, -4.54, -.72, -.455, 3)]
    dm = planepatch(eng, 'dM', [((1.02, 0, 0), (-1, 0, 0)), ((0, -7.75, 0), (0, 1, 0)), ((0, -9.65, 0), (0, -1, 0)), ((0, 0, -.05), (0, 0, 1))], .03)
    dm = join('dM', [inside(dm, (-.5, 0, 1)), *doorribs((1.08, 1.36), -7.85, -9.55, lambda x: -.72 + .1 * (x - 1.08), 6), *doorribs((1.52, 1.66), -7.85, -9.55, lambda x: -.58 + 2.6 * (x - 1.5), 6)])
    P['doorMR'] = pivot(dm, (1.70, -8.7, -.06), (0, 1, 0))
    wm = bay(eng, [(1.02, -7.75), (1.66, -7.75), (1.66, -9.65), (1.02, -9.65)], -.85, .02, 'wellM'); cut(eng, prism('c', [(1.3, -7.75), (2.2, -7.75), (2.2, -9.65), (1.3, -9.65)], -1, -.05))
    bo = bay(body, [(1.02, -7.75), (1.3, -7.75), (1.3, -9.65), (1.02, -9.65)], -.85, .02, 'wb'); wells.append(bo); wells.append(mirrored(bo, 'wbl')); cut(body, prism('c', [(-1.3, -7.75), (-1.02, -7.75), (-1.02, -9.65), (-1.3, -9.65)], -2, .02))
    wm = join('wm', [wm, *well(1.04, 1.64, -7.77, -9.63, -.72, .01, 5, (-1,))])
    G = -2.0; y = -4.2
    t, r = wheel2('tyreN', (0, y, G + .28), .28, .20); leg = join('gearN', noseleg(y, -.52, G, .28, .20, .064, .82, -.52))
    P['gearN'] = pivot(leg, (0, y, -.55), (1, 0, 0)); P['wheelN'] = pivot(join('wheelN', [t, *r]), (0, y, G + .28), (1, 0, 0)); child(P['wheelN'], P['gearN'])
    x, y = 1.98, -9.35; t, r = wheel2('tyreR', (x, y, G + .43), .43, .29); leg = join('gearR', mainleg((1.45, y, -.12), (1.80, y, G + .47), (x, y, G + .43), .43, .29, .088, (1.30, y + .85, -.22), (1.08, y + .05, -.26)))
    P['gearR'] = pivot(leg, (1.45, y, -.15), (1, 0, 0)); P['wheelR'] = pivot(join('wheelR', [t, *r]), (x, y, G + .43), (1, 0, 0)); child(P['wheelR'], P['gearR'])
    lamp = lathe('la', [(0, 0), (.012, .05), (-.02, .06)], (5.29, -8.6, .17), (1, .4, 0), 12, 'lampG'); ll = mirrored(lamp, 'll'); ll['mat'] = 'lampR'
    e = (0, -4.38, .90); P['crew'] = join('crew', [*seat(e), *office(e, .47, False)])
    bits = [*probe((.285, -.72, -.22), 1, .06, .14)]; bits += [mirrored(b, 'm') for b in bits]
    bits += [blade((0, -7.4, -.93), .11, .2, -1), lathe('bc', [(0, .05), (.02, .045), (.04, .02), (.045, 0)], (0, -7.3, .875), (0, 0, 1), 14, 'lampS'), lathe('bc', [(0, .05), (.02, .045), (.04, .02), (.045, 0)], (0, -6.7, -.905), (0, 0, -1), 14, 'lampS')]
    bits += [obj('das', [(-.09, -2.02, .345), (.09, -2.02, .345), (.07, -2.2, .40), (-.07, -2.2, .40), (0, -2.12, .405)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], mat='chrome', smooth=False)]
    eng = join('eng', [eng, duck, bump, *parts, wm]); other = mirrored(eng, 'engL')
    for q in ('slatR', 'flapR', 'stabR', 'rudR', 'doorMR'): P[q].name = q; P[q[:-1] + 'L'] = mirrored(P[q], q[:-1] + 'L')
    gl = mirrored(P['gearR'], 'gearL'); wl = mirrored(P['wheelR'], 'wheelL'); P['gearL'], P['wheelL'] = gl, wl; child(wl, gl)
    P['body'] = join('body', [body, tub, *wells, *bits, eng, other, noz, *tail, eots, gun, lamp, ll])
    for q, o in P.items(): o.name = q
    return P

def ball(c, r, n=24, m=16):
    V, F = [], []
    for i in range(m + 1):
        a = math.pi * i / m
        for j in range(n): b = 2 * math.pi * j / n; V.append((c[0] + r[0] * math.sin(a) * math.cos(b), c[1] + r[1] * math.cos(a), c[2] + r[2] * math.sin(a) * math.sin(b)))
    for i in range(m):
        for j in range(n): k = (j + 1) % n; F.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
    return V, F

if __name__ == '__main__':
    P = build(); print({k: len(o.data.polygons) for k, o in P.items()})
    import os
    views = eval(os.environ['VIEWS']) if 'VIEWS' in os.environ else None
    if views: preview('/tmp/f35.png', views, samples=10)
    else: preview('/tmp/f35.png', [dict(dir=(0, 0, 1), at=(0, -8, 0), ortho=17), dict(dir=(1, 0, 0), at=(0, -8, .2), ortho=17), dict(dir=(.8, 1, .35), at=(0, -7, 0), dist=20), dict(dir=(.7, -1, .5), at=(0, -9, 0), dist=20), dict(dir=(0, 1, .0), at=(0, 0, .2), ortho=11), dict(dir=(.9, .8, -.25), at=(0, -7, -.3), dist=13)])
