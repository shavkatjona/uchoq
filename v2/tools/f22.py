import sys, math; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from jetlib import *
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
    face = lathe('face', [(0, 0), (.0, .42)], (.80, -10.1, -.03), n=32, mat='dark')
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
    wall = [box('sw', (x, -16.75, .05), (.06, .95, .58), 'hot') for x in (.33, 1.34)]
    core = lathe('core', [(0, .36), (-1.2, .36), (-1.2, 0)], (.84, -16.6, .05), n=32, mat='hot'); flip(core)
    # wing
    le = [(1.2, -7.2), (1.72, -7.55), (1.95, -7.75), (6.35, -7.75 - 4.4 * T(42)), (6.78, -12.35)]
    te = [(1.2, -14.55), (1.95, -14.32), (5.72, -14.32 + 3.77 * T(17)), (6.78, -12.60)]
    W = Wing(le, te, lambda q: .055 - .002 * q, ((0, 0, .22), (1, 0, 0), (0, 0, 1)), tip=.06, camber=.004, drop=lambda q: -.055 * max(0, q - 1.9))
    fl = [(0, -7.2 - .0), (1.95, -8.15), (6.35, -12.03), (6.78, -12.43)]   # behind the leading edge flap
    fr = [(0, -13.2), (1.95, -13.02), (5.72, -12.15), (6.78, -11.8)]       # hinge of the rear flaps
    body2 = W.part('wing', 1.2, 2.05); parts = [body2, W.part('w', 2.05, 6.2, fl, fr), W.part('w', 6.2, 6.78), ]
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
    P['doorNR'] = pivot(d1, (.26, -4.3, -.58), (0, 1, 0)); P['doorNL'] = pivot(d2, (-.26, -4.3, -.58), (0, 1, 0))
    wells = [bay(body, nb, -.62, -.12, 'wellN')]
    mb = [(1.02, -10.6), (1.66, -10.6), (1.66, -12.35), (1.02, -12.35)]
    dm = planepatch(eng, 'dM', [((1.02, 0, 0), (-1, 0, 0)), ((0, -10.6, 0), (0, 1, 0)), ((0, -12.35, 0), (0, -1, 0)), ((0, 0, .02), (0, 0, 1))], .03)
    P['doorMR'] = pivot(dm, (1.84, -11.5, .0), (0, 1, 0))
    wm = bay(eng, [*mb], -.75, .2, 'wellM'); cut(eng, prism('c', [(1.3, -10.6), (2.2, -10.6), (2.2, -12.35), (1.3, -12.35)], -1, .02))
    # undercarriage; ground at z = -2.02
    G = -2.02
    t, r = wheel('tyreN', (0, -4.72, G + .29), .29, .22)
    leg = join('gearN', [tube('l', (0, -4.72, -.35), (0, -4.72, -1.25), .062, mat='white'), tube('l', (0, -4.72, -1.2), (0, -4.72, G + .3), .04, mat='chrome'), tube('l', (0, -4.72, -1.0), (0, -3.95, -.3), .03, mat='white'),
        tube('ax', (-.1, -4.72, G + .29), (.1, -4.72, G + .29), .035), box('fk', (.0, -4.72, G + .52), (.1, .09, .12), 'white', .02), box('lt', (0, -4.63, -1.08), (.14, .05, .16), 'dark', .01), lathe('lamp', [(0, 0), (.01, .055), (-.04, .06)], (0, -4.6, -1.05), (0, 1, 0), 16, 'lampW'),
        tube('sc', (0, -4.8, -1.2), (0, -4.9, -1.42), .018, mat='white', n=8), tube('sc', (0, -4.9, -1.42), (0, -4.8, -1.62), .018, mat='white', n=8)])
    P['gearN'] = pivot(leg, (0, -4.72, -.35), (1, 0, 0)); P['wheelN'] = pivot(join('wheelN', [t, *r]), (0, -4.72, G + .29), (1, 0, 0)); child(P['wheelN'], P['gearN'])
    x = 1.62; t, r = wheel('tyreR', (x, -11.35, G + .47), .47, .30)
    leg = join('gearR', [tube('l', (1.45, -11.35, -.2), (1.45, -11.35, -1.15), .085, mat='white'), tube('l', (1.45, -11.35, -1.1), (1.45, -11.35, G + .42), .055, mat='chrome'), tube('ax', (1.42, -11.35, G + .47), (x, -11.35, G + .47), .05),
        tube('b', (1.45, -11.35, -.85), (1.2, -10.75, -.25), .035, mat='white'), tube('b', (1.45, -11.35, -.9), (1.05, -11.5, -.3), .035, mat='white'), tube('sc', (1.45, -11.43, -1.1), (1.45, -11.6, -1.32), .022, mat='white', n=8), tube('sc', (1.45, -11.6, -1.32), (1.45, -11.43, -1.55), .022, mat='white', n=8), lathe('br', [(-.1, .2), (-.02, .2)], (x - .1, -11.35, G + .47), (1, 0, 0), 24, 'dark')])
    P['gearR'] = pivot(leg, (1.45, -11.35, -.2), (0, 1, 0)); P['wheelR'] = pivot(join('wheelR', [t, *r]), (x, -11.35, G + .47), (1, 0, 0)); child(P['wheelR'], P['gearR'])
    # lamps
    lamps = [lathe('la', [(0, 0), (.012, .05), (-.02, .06)], (6.62, -12.25, -.02), (1, .3, 0), 12, 'lampG')]
    eng = join('eng', [eng, duck, face, core, *wall, *parts, wm]); other = mirrored(eng, 'engL')
    a = other.data.attributes['kind']; v = np.zeros(len(other.data.polygons), np.int32); a.data.foreach_get('value', v)
    lampl = mirrored(lamps[0], 'laL'); lampl['mat'] = 'lampR'
    P['nozTR'], P['nozBR'] = noz; P['nozTR'].name, P['nozBR'].name = 'nozTR', 'nozBR'
    for k in ('slatR', 'flapR', 'ailR', 'stabR', 'rudR', 'nozTR', 'nozBR', 'doorMR'): P[k].name = k; P[k[:-1] + 'L'] = mirrored(P[k], k[:-1] + 'L')
    gl = mirrored(P['gearR'], 'gearL'); wl = mirrored(P['wheelR'], 'wheelL'); P['gearL'], P['wheelL'] = gl, wl; child(wl, gl)
    P['body'] = join('body', [body, tub, *wells, eng, other, *lamps, lampl])
    for k, o in P.items(): o.name = k
    return P

def bay_top(body, poly, z, name):
    cut(body, prism('c', poly, z, 3)); w = prism(name, poly, z, .47, 'dark'); flip(w); bm = bmesh.new(); bm.from_mesh(w.data); bm.normal_update()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -.5], context='FACES'); bm.to_mesh(w.data); bm.free(); return w

if __name__ == '__main__':
    P = build(); print({k: len(o.data.polygons) for k, o in P.items()})
    preview('/tmp/f22.png', [dict(dir=(0, 0, 1), at=(0, -9.5, 0), ortho=20), dict(dir=(1, 0, 0), at=(0, -9.5, .5), ortho=20), dict(dir=(.8, 1, .35), at=(0, -8.5, 0), dist=24), dict(dir=(.7, -1, .5), at=(0, -10.5, 0), dist=24), dict(dir=(0, 1, .0), at=(0, 0, .5), ortho=14), dict(dir=(.9, .8, -.25), at=(0, -8, -.5), dist=14)])
