import sys, math; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from jetlib import *
from detail import *
T = lambda d: math.tan(math.radians(d))

def build():
    reset(); P = {}
    # fuselage: top middle, shoulder, upper side, edge (sharp), lower side, lower corner, belly middle
    def s(st, *p): return (-st, [(0, p[0][1]), *p[1:-1], (0, p[-1][1])])
    rows = [
        s(0.00, (0, -.06), (.004, -.055), (.008, -.058), (.012, -.07), (.008, -.082), (.004, -.085), (0, -.086)),
        s(0.35, (0, .07), (.07, .055), (.135, .01), (.175, -.065), (.13, -.13), (.06, -.17), (0, -.18)),
        s(1.00, (0, .21), (.17, .18), (.32, .08), (.40, -.05), (.30, -.19), (.15, -.27), (0, -.29)),
        s(1.90, (0, .36), (.25, .31), (.47, .15), (.60, -.03), (.47, -.24), (.24, -.37), (0, -.40)),
        s(2.75, (0, .48), (.31, .42), (.57, .22), (.73, .00), (.58, -.28), (.30, -.45), (0, -.48)),
        s(3.30, (0, .69), (.34, .58), (.60, .28), (.79, .02), (.63, -.30), (.34, -.49), (0, -.52)),
        s(3.90, (0, .96), (.37, .80), (.61, .38), (.84, .05), (.67, -.32), (.37, -.54), (0, -.57)),
        s(4.60, (0, 1.12), (.39, .95), (.62, .46), (.89, .08), (.70, -.34), (.39, -.58), (0, -.61)),
        s(5.40, (0, 1.10), (.39, .93), (.63, .48), (.93, .11), (.74, -.35), (.41, -.61), (0, -.64)),
        s(6.20, (0, .98), (.40, .84), (.66, .47), (.96, .14), (.78, -.36), (.43, -.63), (0, -.66)),
        s(7.20, (0, .84), (.44, .75), (.78, .48), (1.02, .18), (.84, -.38), (.45, -.64), (0, -.67)),
        s(9.00, (0, .78), (.55, .72), (1.10, .50), (1.42, .22), (1.10, -.38), (.60, -.65), (0, -.68)),
        s(11.5, (0, .72), (.60, .68), (1.25, .48), (1.62, .20), (1.20, -.36), (.65, -.62), (0, -.64)),
        s(14.0, (0, .58), (.50, .56), (1.10, .42), (1.50, .16), (1.10, -.28), (.55, -.46), (0, -.46)),
        s(15.9, (0, .36), (.30, .36), (.60, .32), (.85, .10), (.60, -.14), (.30, -.24), (0, -.24)),
        s(17.0, (0, .16), (.20, .16), (.33, .13), (.40, .06), (.33, -.02), (.20, -.05), (0, -.05)),
    ]
    body = loft('body', rows, sharp=(3,), step=.12, sub=6, sh=30)
    # engine box with its intake: inner top, outer top, outer bottom, inner bottom
    def n(st, it, ot, ob, ib, d=(0, 0, 0, 0)): return (-st, [(*it, d[0]), (*ot, d[1]), (*ob, d[2]), (*ib, d[3])])
    lip = (.0, .0, -.98, -.62)
    duct = [n(5.45, (.98, .47), (1.72, .36), (1.36, -.60), (.90, -.60), lip), n(6.6, (.92, .53), (1.86, .36), (1.44, -.66), (.78, -.66), (0, 0, -.2, -.1)),
            n(7.6, (.60, .60), (1.98, .34), (1.52, -.70), (.40, -.70)), n(9.5, (.30, .68), (2.06, .32), (1.58, -.72), (.25, -.72)),
            n(12.0, (.25, .66), (2.05, .28), (1.55, -.70), (.20, -.68)), n(14.2, (.26, .58), (1.86, .24), (1.50, -.58), (.22, -.52)),
            n(15.6, (.30, .48), (1.62, .36), (1.50, -.40), (.28, -.40)), n(16.45, (.33, .40), (1.34, .38), (1.30, -.28), (.33, -.28))]
    eng = loft('eng', duct, sharp=(0, 1, 2, 3), step=.15, sub=7, closed=True, cap=(False, True))
    k = .035
    def inner(r, back, sh): return (r[0] - back, [(p[0] + (sh if i in (0, 3) else -sh), p[1] + (-sh if i < 2 else sh), *p[2:]) for i, p in enumerate(r[1])])
    duck = loft('duck', [duct[0], inner(duct[0], .05, k), inner(duct[1], 0, .07), n(8.6, (.62, .42), (1.5, .30), (1.35, -.5), (.60, -.5)), n(10.2, (.45, .35), (1.15, .32), (1.12, -.4), (.45, -.4))], sharp=(0, 1, 2, 3), step=.2, sub=7, closed=True, cap=(False, True), mat='white'); flip(duck)
    face = join('face', fan((.80, -10.05, -.03), .42, .15, 24, .5, 'metal', .09, 1, .26))
    # two flat nozzle flaps for each engine
    noz = []
    for z, d in ((.38, 1), (-.28, -1)):
        q = [(.36, -16.35), (1.32, -16.35), (1.26, -17.45), (.84, -17.68), (.42, -17.45)]
        f = prism('nozT' if d > 0 else 'nozB', q, z - .10 * (d > 0), z + .10 * (d < 0), 'hot')
        bm = bmesh.new(); bm.from_mesh(f.data)
        for v in bm.verts:
            t = (-16.35 - v.co.y) / 1.3; outer = (v.co.z - z) * d > -.02
            v.co.z = z - d * (t * (.13 if outer else .035) + (0 if outer else .12))
        bm.to_mesh(f.data); bm.free(); clean(f); noz.append(pivot(f, (.84, -16.35, z), (1, 0, 0)))
    for f, d in zip(noz, (1, -1)): reface(f, lambda c, q, d=d: f.matrix_world.to_3x3().col[2].z * 0 + (f.matrix_world.to_3x3() @ q).z * d > .25, 'ti')
    wall = [sideprism('sw', [(-16.15, .37), (-16.15, -.27), (-16.9, -.15), (-17.16, .05), (-16.9, .25)], x - .03, x + .03, 'ti') for x in (.335, 1.335)]
    core = join('core', [ducting(.84, .035, .36, -14.9, -16.42, .475, .275), *burner((.84, -14.95, .035), .36)])
    # wing
    le = [(1.2, -7.2), (1.72, -7.55), (1.95, -7.75), (6.35, -7.75 - 4.4 * T(42)), (6.78, -12.35)]
    te = [(1.2, -14.55), (1.95, -14.32), (5.72, -14.32 + 3.77 * T(17)), (6.78, -12.60)]
    W = Wing(le, te, lambda q: .055 - .002 * q, ((0, 0, .22), (1, 0, 0), (0, 0, 1)), tip=.06, camber=.004, drop=lambda q: -.055 * max(0, q - 1.9))
    fl = [(0, -7.2 - .0), (1.95, -8.15), (6.35, -12.03), (6.78, -12.43)]   # behind the leading edge flap
    fr = [(0, -13.2), (1.95, -13.02), (5.72, -12.15), (6.78, -11.8)]       # hinge of the rear flaps
    body2 = W.part('wing', 1.2, 2.05); parts = [body2, W.part('w', 2.05, 5.6, fl, fr), W.part('w', 6.2, 6.78), ]  # one skin everywhere: two in one place flicker
    P['slatR'] = W.hinge(W.part('slatR', 2.05, 6.2, None, fl, nc=6, gap=.005), (2.05, -8.24), (6.2, -11.9))
    P['flapR'] = W.hinge(W.part('flapR', 2.05, 3.95, fr, None, nose=True, nc=6, gap=.006), (2.05, -13.0), (3.95, -12.56))
    P['ailR'] = W.hinge(W.part('ailR', 3.95, 5.6, fr, None, nose=True, nc=6, gap=.006), (3.95, -12.56), (5.6, -12.18))
    parts += [W.part('w', 5.6, 6.2, fl, None)]
    # tailplane, all of it turns
    st = Wing([(1.35, -14.35), (1.75, -14.35), (4.42, -14.35 - 2.67 * T(42)), (4.46, -16.9)], [(1.35, -17.6), (1.75, -17.9), (2.75, -18.92), (4.2, -18.05), (4.46, -17.3)], .045, ((0, 0, .1), (1, 0, 0), (0, 0, 1)), tip=.05, sharp_=True)
    P['stabR'] = st.hinge(st.part('stabR', 1.72, 4.46, nc=12), (1.4, -16.2), (4.4, -16.2))
    c = math.radians(28); S, U = (math.sin(c), 0, math.cos(c)), (-math.cos(c), 0, math.sin(c))
    fin = Wing([(0, -11.55), (.1, -11.55), (3.0, -11.55 - 2.9 * T(23)), (3.05, -13.2)], [(0, -15.8), (1.1, -15.75), (3.0, -14.85), (3.05, -14.5)], .05, ((1.66, 0, .25), S, U), tip=.05, sharp_=True)
    rh = [(0, -14.55), (3.05, -13.95)]
    parts += [fin.part('f', 0, .28), fin.part('f', .28, 2.72, None, rh), fin.part('f', 2.72, 3.05)]
    P['rudR'] = fin.hinge(fin.part('rudR', .28, 2.72, rh, None, nose=True, nc=6, gap=.006), (.28, -14.49), (2.72, -14.02))
    # canopy: one piece of the real outline above the sill
    sill = [((0, -4.9, .47), (0, -.035, -1)), ((0, -6.72, 0), (0, -1, 0))]
    glass = planepatch(body, 'canopy', [((0, -4.9, .52), (0, -.035, -1)), ((0, -6.66, 0), (0, -1, 0)), ((0, -2.5, 0), (0, 1, 0))], .018, mat='glass')
    frame = planepatch(body, 'frame', [sill[0], ((0, -4.9, .52), (0, .035, 1)), sill[1], ((0, -2.5, 0), (0, 1, 0))], .05)
    back = planepatch(body, 'frame2', [((0, -4.9, .52), (0, -.035, -1)), sill[1], ((0, -6.60, 0), (0, 1, 0))], .05)
    cut(body, sideprism('c', [(-2.55, .385), (-2.55, 1.6), (-6.72, 1.6), (-6.72, .534)], -2, 2))
    P['canopy'] = pivot(join('canopy', [glass, frame, back]), (0, -6.75, .55), (1, 0, 0))
    tub = bay_top(body, [(.50, -3.25), (.54, -4.0), (.54, -6.2), (.42, -6.5), (-.42, -6.5), (-.54, -6.2), (-.54, -4.0), (-.50, -3.25)], -.42, 'tub')
    # wheel wells and doors
    nb = [(.26, -3.55), (.26, -5.45), (-.26, -5.45), (-.26, -3.55)]
    d1 = skinpatch(body, 'dNR', [(0, -3.55), (.26, -3.55), (.26, -5.0), (0, -5.0)], -1); d2 = skinpatch(body, 'dNL', [(-.26, -3.55), (0, -3.55), (0, -5.0), (-.26, -5.0)], -1)
    for d, a in ((d1, 1), (d2, -1)): inside(d, (-a * .3, 0, 1)); d.name = 'x'
    zf = lambda x: -.565 + .12 * abs(x); d1 = join('dNR', [d1, *doorribs((.03, .22), -3.6, -4.95, zf, 5)]); d2 = join('dNL', [d2, *doorribs((-.03, -.22), -3.6, -4.95, zf, 5)])
    P['doorNR'] = pivot(d1, (.26, -4.3, -.58), (0, 1, 0)); P['doorNL'] = pivot(d2, (-.26, -4.3, -.58), (0, 1, 0))
    wells = [bay(body, nb, -.62, -.12, 'wellN'), *well(-.25, .25, -3.56, -5.44, -.56, -.13, 3)]
    mb = [(1.02, -10.6), (1.66, -10.6), (1.66, -12.35), (1.02, -12.35)]
    dm = planepatch(eng, 'dM', [((1.02, 0, 0), (-1, 0, 0)), ((0, -10.6, 0), (0, 1, 0)), ((0, -12.35, 0), (0, -1, 0)), ((0, 0, .02), (0, 0, 1))], .03)
    dm = join('dM', [inside(dm, (-.5, 0, 1)), *doorribs((1.08, 1.34), -10.7, -12.25, lambda x: -.655 - .02 * (x - 1.08), 6), *doorribs((1.5, 1.74), -10.7, -12.25, lambda x: -.60 + 1.5 * (x - 1.5), 6)])
    P['doorMR'] = pivot(dm, (1.84, -11.5, .0), (0, 1, 0))
    wm = bay(eng, [*mb], -.75, .06, 'wellM'); cut(eng, prism('c', [(1.3, -10.6), (2.2, -10.6), (2.2, -12.35), (1.3, -12.35)], -1, .02))
    # undercarriage; ground at z = -2.02
    G = -2.02
    y = -4.72; t, r = wheel2('tyreN', (0, y, G + .29), .29, .22); ax = G + .29
    leg = join('gearN', [*oleo((0, y, -.30), (0, y, G + .46), .062, .042, .62), pin((0, y, -.34), .20, .035, mat='white'), *[bar((d * .145, y, G + .56), (d * .145, y, ax - .03), .07, .05, .03, (0, 1, 0)) for d in (-1, 1)], box('yk', (0, y, G + .58), (.32, .09, .07), 'white', .018), pin((0, y, ax), .165, .024),
        *brace((0, y + .02, -1.00), (0, -3.92, -.28), .026), *brace((.07, y + .03, -.62), (.07, -4.02, -.22), .022, act=True), *scissors((0, y - .05, -1.06), (0, y - .21, -1.25), (0, y - .04, G + .60), .05), collar((0, y, -.92), (0, 0, 1), .062, .09, .016), *lampbox((.0, y + .20, -.90), .062), *lampbox((.0, y + .17, -1.10), .05),
        *[rod((d * .085, y - .01, -.95), (d * .085, y - .01, -1.2), [(0, 0), (0, .022), (.16, .022), (.16, 0)], 'metal', 10) for d in (-1, 1)], hose([(.05, y - .07, -.3), (.07, y - .08, -.6), (.07, y - .07, -.9), (.05, y - .13, -1.1), (.05, y - .18, -1.25), (.10, y - .07, G + .62)], .008), hose([(-.05, y - .07, -.3), (-.07, y - .08, -.6), (-.065, y - .07, -.95)], .008, 'cad'), hose([(.02, y + .07, -.3), (.02, y + .075, -.7), (.01, y + .11, -.9)], .006), *[collar((0, y, z), (0, 0, 1), .062, .016, .02, 'stl') for z in (-.48, -.70)], rod((0, y + .05, G + .58), (0, y + 1, G + .58), [(0, .02), (.09, .02), (.1, .03), (.12, .03), (.12, 0)], 'stl', 10)])
    P['gearN'] = pivot(leg, (0, y, -.35), (1, 0, 0)); P['wheelN'] = pivot(join('wheelN', [t, *r]), (0, y, ax), (1, 0, 0)); child(P['wheelN'], P['gearN'])
    x, y, l = 1.62, -11.35, 1.40; ax = G + .47; t, r = wheel2('tyreR', (x, y, ax), .47, .30)
    leg = join('gearR', [*oleo((l, y, -.12), (l, y, ax + .05), .088, .058, .60), pin((l, y, -.16), .05, .05, (0, 1, 0), 'white'), rod((l, y + .42, -.2), (l, y - .42, -.2), [(0, 0), (0, .045), (.06, .06), (.36, .07), (.42, .09), (.48, .07), (.78, .06), (.84, .045), (.84, 0)]), rod((l - .07, y, ax), (x + .05, y, ax), [(0, 0), (0, .075), (.14, .075), (.15, .045), (.32, .045), (.32, 0)], 'white'),
        *brace((l, y + .04, -.92), (1.16, -10.72, -.2), .038, (0, 1, 0)), *brace((l - .03, y - .03, -.70), (1.06, y - .25, -.12), .034, (0, 1, 0), True), *scissors((l, y - .09, -.99), (l, y - .33, -1.20), (l, y - .07, ax + .07), .065), *brakes((x, y, ax), 1, .47, .30), collar((l, y, -.62), (0, 0, 1), .088, .07, .018),
        hose([(l - .03, y - .10, -.2), (l - .04, y - .12, -.6), (l - .05, y - .11, -.9), (l - .06, y - .20, -1.08), (l - .06, y - .31, -1.2), (l - .05, y - .15, ax + .12), (l + .01, y - .12, ax + .05)], .010), hose([(l + .03, y - .10, -.2), (l + .05, y - .12, -.6), (l + .05, y - .11, -.9), (l + .06, y - .21, -1.08), (l + .05, y - .32, -1.21), (l + .03, y - .17, ax + .14), (l + .02, y - .14, ax + .06)], .010), hose([(l + .08, y + .05, -.2), (l + .1, y + .05, -.5), (l + .1, y + .04, -.88)], .007, 'cad'),
        *[collar((l, y, z), (0, 0, 1), .088, .016, .022, 'stl') for z in (-.42, -.78)], box('pl', (l + .092, y + .01, -.70), (.006, .07, .10), 'metal'), rod((l - .02, y + .06, ax + .1), (l - .02, y + 1, ax + .1), [(0, .02), (.05, .02), (.06, .034), (.075, .034), (.075, 0)], 'stl', 10)])
    P['gearR'] = pivot(leg, (l, y, -.2), (0, 1, 0)); P['wheelR'] = pivot(join('wheelR', [t, *r]), (x, y, ax), (1, 0, 0)); child(P['wheelR'], P['gearR'])
    wm = join('wm', [wm, *well(1.04, 1.64, -10.62, -12.33, -.66, .055, 5, (-1,))])
    e = (0, -4.62, .84); crew = join('crew', [*seat(e), *office(e)]); P['crew'] = crew
    bits = [*probe((.155, -.62, -.10), 1), *probe((.28, -1.05, -.16), 1, .06, .13), lathe('bc', [(0, .05), (.02, .045), (.04, .02), (.045, 0)], (1.15, -13.1, .5), (0, 0, 1), 14, 'lampS')]; bits += [mirrored(b, 'm') for b in bits]
    bits += [blade((0, -8.4, -.66), .12, .22, -1), blade((0, -12.6, -.56), .09, .18, -1)]
    # lamps
    lamps = [lathe('la', [(0, 0), (.012, .05), (-.02, .06)], (6.62, -12.25, -.02), (1, .3, 0), 12, 'lampG')]
    eng = join('eng', [eng, duck, face, core, *wall, *parts, wm]); other = mirrored(eng, 'engL')
    a = other.data.attributes['kind']; v = np.zeros(len(other.data.polygons), np.int32); a.data.foreach_get('value', v)
    lampl = mirrored(lamps[0], 'laL'); lampl['mat'] = 'lampR'
    P['nozTR'], P['nozBR'] = noz; P['nozTR'].name, P['nozBR'].name = 'nozTR', 'nozBR'
    for k in ('slatR', 'flapR', 'ailR', 'stabR', 'rudR', 'nozTR', 'nozBR', 'doorMR'): P[k].name = k; P[k[:-1] + 'L'] = mirrored(P[k], k[:-1] + 'L')
    gl = mirrored(P['gearR'], 'gearL'); wl = mirrored(P['wheelR'], 'wheelL'); P['gearL'], P['wheelL'] = gl, wl; child(wl, gl)
    P['body'] = join('body', [body, tub, *wells, *bits, eng, other, *lamps, lampl])
    for k, o in P.items(): o.name = k
    return P

def bay_top(body, poly, z, name):
    cut(body, prism('c', poly, z, 3)); w = prism(name, [(x * .99, y + (.006 if y < sum(q[1] for q in poly) / len(poly) else -.006)) for x, y in poly], z + .006, .47, 'dark'); flip(w)  # a hair inside the hole, or the two walls fight for the same points
    bm = bmesh.new(); bm.from_mesh(w.data); bm.normal_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -.5], context='FACES'); bm.to_mesh(w.data); bm.free(); return w

if __name__ == '__main__':
    P = build(); print({k: len(o.data.polygons) for k, o in P.items()})

    import os
    views = eval(os.environ['VIEWS']) if 'VIEWS' in os.environ else None
    if views: preview('/tmp/f22.png', views, samples=10)
    else: preview('/tmp/f22.png', [dict(dir=(0, 0, 1), at=(0, -9.5, 0), ortho=20), dict(dir=(1, 0, 0), at=(0, -9.5, .5), ortho=20), dict(dir=(.8, 1, .35), at=(0, -8.5, 0), dist=24), dict(dir=(.7, -1, .5), at=(0, -10.5, 0), dist=24), dict(dir=(0, 1, .0), at=(0, 0, .5), ortho=14), dict(dir=(.9, .8, -.25), at=(0, -8, -.5), dist=14)])
