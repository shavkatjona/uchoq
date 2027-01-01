"""The airfield's vehicles: modelled with rounded edges and real panels, then painted texel by texel with soft shade, dust and wear. python cars.py [look]  (bpy 4.5)
Shapes and sizes follow well-known types by memory and published lengths; no maker's badge. +Y ahead, Z up, the origin on the ground below the middle."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from detail import *
for k in ('paint', 'paint2', 'lamp', 'amber', 'canvas', 'silver', 'grille', 'frame', 'wood', 'hazard', 'shut'): MATS.append(k)
COL.update(paint=(.16, .19, .10), paint2=(.6, .6, .56), lamp=(.8, .8, .78), amber=(.8, .3, .03), canvas=(.15, .16, .10), silver=(.55, .55, .52), grille=(.05, .05, .05), frame=(.04, .04, .045), wood=(.3, .2, .1), hazard=(.7, .5, .05), shut=(.6, .6, .6))
reset(); PARTS = {}

def setkind(o, test, mat):
    """Faces for which test(centre, normal) holds become another material."""
    me = o.data; a = me.attributes.get('kind') or me.attributes.new('kind', 'INT', 'FACE'); v = np.zeros(len(me.polygons), np.int32); a.data.foreach_get('value', v)
    if not o.get('kinded'): v[:] = MATS.index(o['mat']); o['kinded'] = 1
    for p in me.polygons:
        if test(p.center, p.normal): v[p.index] = MATS.index(mat)
    a.data.foreach_set('value', v)
def round_(o, r, seg=3, ang=28):
    m = o.modifiers.new('b', 'BEVEL'); m.width = r; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(ang); m.use_clamp_overlap = True; m.miter_outer = 'MITER_ARC'
    bpy.context.view_layer.update(); o.data = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); clean(o, 30); return o
def solid(prof, hw, r=.05, mat='paint', cuts=(), seg=3, rows=(), x0=None):
    """A body from its side outline (y, z); hw(y, z): half its width there. cuts, rows: where y or z gets an extra ring of points."""
    o = sideprism('s', prof, -1, 1, mat); bm = bmesh.new(); bm.from_mesh(o.data)
    for c in cuts: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, c, 0), plane_no=(0, 1, 0))
    for c in rows: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, c), plane_no=(0, 0, 1))
    for v in bm.verts: v.co.x *= hw(v.co.y, v.co.z)
    bm.to_mesh(o.data); bm.free(); clean(o, 30); return round_(o, r, seg) if r else o
def arch(o, y, z, r, deep, w):
    for s in (-1, 1): cut(o, tube('c', (s * (w - deep), y, z), (s * (w + .3), y, z), r, n=28))
    setkind(o, lambda c, n: math.hypot(c[1] - y, c[2] - z) < r + .004 and abs(c[0]) < w + .05 and (abs(c[0]) < w - .03) and (abs(n[0]) < .5 or abs(c[0]) < w - deep + .02), 'frame')
def pane(o, poly, axis, s=1, deep=.022, mat='glass', gasket=.013, r=.05):
    """A window let into the skin: poly in (y, z) for axis 0, in (x, z) for axis 1. Corners are rounded."""
    P = [A(*p) for p in poly]; Q = []; n = len(P)
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]; u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); k = min(r, lu * .4, lv * .4); p, q = b + u / lu * k, b + v / lv * k
        for t in (0, .33, .67, 1): Q.append((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q)
    c = sum(Q) / len(Q); pl = []
    for a, b in zip(Q, Q[1:] + Q[:1]):
        d = b - a; m = A(d[1], -d[0]); m = m if m @ (a - c) > 0 else -m
        pl.append(((0, a[0], a[1]), (0, m[0], m[1])) if axis == 0 else ((a[0], 0, a[1]), (m[0], 0, m[1])))
    pl.append(((0, 0, 0), (-s, 0, 0)) if axis == 0 else ((0, 0, 0), (0, -s, 0)))
    t_ = copy(o, 't'); bm = bmesh.new(); bm.from_mesh(t_.data); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(t_.data); bm.free(); g = planepatch(t_, 'g', pl, mat=mat); bpy.data.objects.remove(t_); bm = bmesh.new(); bm.from_mesh(g.data); bm.normal_update(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal[axis] * s < .25], context='FACES'); bm.to_mesh(g.data); bm.free(); n_ = len(g.data.polygons)
    if g.data.attributes.get('kind'): g.data.attributes.remove(g.data.attributes['kind'])
    k = copy(g, 'k'); m = k.modifiers.new('s', 'SOLIDIFY'); m.thickness = deep + .012; m.offset = (deep - .012) / (deep + .012) * -1; bpy.context.view_layer.update(); k.data = bpy.data.meshes.new_from_object(k.evaluated_get(bpy.context.evaluated_depsgraph_get())); k.modifiers.clear(); clean(k)
    cut(o, k); bm = bmesh.new(); bm.from_mesh(g.data); bm.normal_update()
    for v in bm.verts: v.co -= v.normal * (deep - .003)
    e = [x for x in bm.edges if len(x.link_faces) == 1]; loop = []
    if e:
        st = e[0].verts[0]; cur = st; prev = None
        while True:
            loop.append(cur.co.copy() + cur.normal * (deep + .001)); nx = [x for x in cur.link_edges if len(x.link_faces) == 1 and x is not prev]
            if not nx: break
            prev = nx[0]; cur = prev.other_vert(cur)
            if cur is st or len(loop) > 400: break
        loop.append(loop[0])
    bm.to_mesh(g.data); bm.free(); clean(g); out = [g]
    if len(g.data.polygons) == 0 or len(loop) < 8: print('pane?', mat, axis, s, [round(float(v), 2) for v in P[0]], n_, len(g.data.polygons), len(loop))
    if gasket and loop: out.append(hose(loop, gasket, 'rub', 5, 1))
    return out
def sides(o, poly, **k): return pane(o, poly, 0, 1, **k) + pane(o, poly, 0, -1, **k)
def B(c, s, m, r=.008, rot=None): return box('x', c, s, m, r, rot)
def two(f):
    o = []
    for s in (-1, 1): v = f(s); o += v if isinstance(v, list) else [v]
    return o
def lampF(x, y, z, r=.09, m='lamp'): return [lathe('l', [(0, r * 1.12), (.03, r * 1.16), (.045, r * 1.04), (.04, r)], (x, y - .02, z), (0, 1, 0), 24, 'chrome'), lathe('l', [(.04, r), (.055, r * .75), (.062, 0)], (x, y - .02, z), (0, 1, 0), 20, m)]
def mirror(x, y, z, s, h=.24): return [hose([(x, y, z), (x + s * .10, y + .06, z + .02), (x + s * .17, y + .05, z + .06)], .010, 'frame', 6, 2), B((x + s * .19, y + .05, z + .10), (.13, .045, h), 'rub', .02), B((x + s * .19, y + .027, z + .10), (.11, .004, h - .03), 'chrome', 0)]
def wiper(a, b): a, b = A(*a), A(*b); return [hose([a, (a + b) / 2 + A(0, .015, 0), b], .006, 'rub', 5, 2)]
def handle(x, y, z, s): return [B((x + s * .018, y, z), (.02, .13, .022), 'chrome', .008), B((x + s * .006, y + .05, z), (.02, .03, .03), 'chrome', .006)]
def tyreP(r, w, n=32, lug=True):
    h = w / 2; prof = [(-h * .62, r * .58), (-h * .96, r * .68), (-h, r * .82), (-h * .9, r * .93), (-h * .74, r * .985), (-h * .3, r), (h * .3, r), (h * .74, r * .985), (h * .9, r * .93), (h, r * .82), (h * .96, r * .68), (h * .62, r * .58)]
    o = [lathe('t', prof, (0, 0, 0), (1, 0, 0), n, 'tyre')]
    if lug:
        m = 22
        for i in range(m):
            for s in (-1, 1):
                a = 2 * math.pi * (i + (.5 if s > 0 else 0)) / m; R = Matrix.Rotation(a, 3, 'X') @ Matrix.Rotation(s * .5, 3, 'Z'); c = Matrix.Rotation(a, 3, 'X') @ Vector((s * h * .46, 0, r * 1.0)); o.append(box('lug', c, (h * .86, r * .09, r * .05), 'tyre', 0, R))
    return o
def wheelA(r, w, rim='paint', n=32, lug=True, nuts=6):
    """Outer side towards +X."""
    h = w / 2; o = tyreP(r, w, n, lug); o.append(lathe('rim', [(h * .60, r * .60), (h * .78, r * .575), (h * .70, r * .54), (h * .35, r * .50), (h * .28, r * .42), (h * .55, r * .28), (h * .6, r * .16), (h * .95, r * .14), (h * 1.0, r * .10), (h * 1.0, 0)], (0, 0, 0), (1, 0, 0), 28, rim))
    o.append(lathe('back', [(-h * .6, r * .6), (-h * .3, r * .5), (-h * .3, 0)], (0, 0, 0), (1, 0, 0), 16, 'frame'))
    for i in range(nuts): a = 2 * math.pi * i / nuts; p = A(h * .5, r * .22 * math.cos(a), r * .22 * math.sin(a)); o.append(tube('n', p, p + A(.03, 0, 0), .014, n=6, mat='metal'))
    return o
def done(name, objs, wheels=()): PARTS[name] = (join(name, objs), wheels)

def van():
    hw = lambda y, z: (.955 - .125 * max(0, z - 1.22) / .85) * (1 - .05 * max(0, y - 1.75) / .4 - .02 * max(0, -y - 1.95) / .2)
    b = solid([(2.03, .50), (2.14, .62), (2.19, .9), (2.17, 1.24), (1.94, 1.90), (1.74, 2.05), (1.3, 2.10), (-1.9, 2.09), (-2.12, 1.98), (-2.17, 1.3), (-2.17, .62), (-2.1, .50)], hw, .11, cuts=(1.75, -1.95), rows=(1.22,), seg=4); o = []
    arch(b, 1.20, .40, .48, .30, .955); arch(b, -1.10, .40, .48, .30, .955)
    for y0, y1, t0, t1 in ((1.62, .98, .10, 0), (.84, .08, 0, 0), (-.06, -.82, 0, 0), (-.96, -1.78, 0, 0)): o += sides(b, [(y1, 1.32), (y0 + t0, 1.32), (y0 - .02, 1.80), (y1, 1.80)])
    for s in (-1, 1): o += pane(b, [(s * .05, 1.31), (s * .76, 1.33), (s * .70, 1.84), (s * .05, 1.86)], 1, 1); o += pane(b, [(s * .07, 1.34), (s * .66, 1.34), (s * .62, 1.82), (s * .07, 1.82)], 1, -1)
    for s in (-1, 1):
        o += lampF(s * .66, 2.165, .93, .095) + [lathe('l', [(0, .045), (.03, .05), (.04, 0)], (s * .84, 2.12, 1.12), (0, 1, 0), 14, 'amber')]; o += mirror(s * .90, 1.78, 1.40, s, .26) + handle(s * .955, 1.02, 1.14, s) + handle(s * .955, .70 if s > 0 else -.2, 1.14, s)
        o += [B((s * .80, -2.19, .95), (.09, .03, .20), 'red', .01), B((s * .965, 0, 1.235), (.016, 3.9, .03), 'paint', .006), B((s * .35, 2.0, 1.285), (.02, .05, .02), 'rub', .004)]; o += wiper((s * .30, 2.165, 1.29), (s * .58, 2.06, 1.60)); o += [B((s * .5, -.0, .42), (.10, 3.9, .14), 'frame', .01), B((s * .80, .55, .47), (.28, .75, .03), 'frame', .008)]
        for z in (1.02, 1.62): o += [tube('h', (s * .945, 1.66, z - .035), (s * .945, 1.66, z + .035), .014, n=8, mat='paint')]
    for z in (.78, .74, .70, .66): o.append(B((0, 2.165, z + .12), (.62, .03, .012), 'grille', .004))
    o += [B((0, 2.16, .84), (.66, .035, .20), 'grille', .01), B((0, 2.25, .58), (1.86, .05, .13), 'frame', .02), B((0, -2.25, .55), (1.80, .05, .11), 'frame', .02), *two(lambda s: B((s * .5, 2.19, .53), (.06, .14, .07), 'frame', .008)), B((0, 2.28, .58), (.52, .008, .11), 'paint2', .002), B((-.3, -2.18, .76), (.52, .01, .11), 'paint2', .002), B((0, 0, .36), (.5, 2.6, .18), 'frame', .03), tube('e', (.55, -1.0, .33), (.55, -2.2, .33), .028, n=10, mat='hot'), B((0, .25, 2.10), (.5, .5, .03), 'paint', .012)]
    for y in (1.2, -1.1): o += [tube('ax', (-.72, y, .38), (.72, y, .38), .05, n=10, mat='frame'), lathe('d', [(-.16, 0), (-.13, .12), (0, .16), (.13, .12), (.16, 0)], (0, y, .38), (1, 0, 0), 14, 'frame')]
    o += [B((.07, -2.185, 1.05), (.03, .03, .16), 'chrome', .006), B((0, -2.177, 1.2), (.012, .012, 1.3), 'paint', .004)]
    done('van', [b] + o, [('wS', s * .74, y, .375) for s in (-1, 1) for y in (1.2, -1.1)])

def jeep():
    hw = lambda y, z: .80 if z < 1.16 else .80 - .07 * (z - 1.16) / .85
    b = solid([(.72, .55), (.78, 1.16), (-1.92, 1.16), (-1.95, .62), (-1.85, .52)], hw, .035); o = []; arch(b, -1.16, .42, .47, .24, .80)
    h = solid([(1.90, .62), (1.92, 1.07), (1.86, 1.13), (.74, 1.20), (.74, .62)], lambda y, z: .60 - .05 * max(0, y - 1.0), .05); o += [h]
    for s in (-1, 1): # front wings, flat on top, rounded down ahead of the wheel
        w = solid([(1.95, .60), (1.97, .93), (1.90, .99), (.72, 1.00), (.72, .55), (.9, .55)], lambda y, z: .13, .04); arch(w, 1.22, .42, .47, .5, .14); w.data.transform(Matrix.Translation((s * .72, 0, 0))); o += [w]; o += lampF(s * .46, 1.93, .88, .09); o += [lathe('l', [(0, .04), (.03, .045), (.04, 0)], (s * .74, 1.97, .84), (0, 1, 0), 14, 'amber'), B((s * .70, -1.97, .88), (.10, .03, .16), 'red', .01)]
        o += mirror(s * .80, .62, 1.24, s, .20) + handle(s * .80, -.22, 1.05, s) + handle(s * .80, -.95, 1.05, s); o += [B((s * .4, -.0, .46), (.09, 3.8, .12), 'frame', .01), B((s * .71, -.1, .48), (.20, .9, .03), 'frame', .008)]
        for z in (.72, 1.05): o += [tube('h', (s * .807, .60, z - .03), (s * .807, .60, z + .03), .014, n=8, mat='paint'), tube('h', (s * .807, -.34, z - .03), (s * .807, -.34, z + .03), .014, n=8, mat='paint')]
    t = solid([(.52, 1.80), (.40, 1.93), (0, 1.97), (-1.3, 1.95), (-1.78, 1.88), (-1.90, 1.5), (-1.92, 1.15), (.70, 1.15)], lambda y, z: .765 - .06 * (z - 1.15) / .8, .06, 'canvas')
    o += sides(t, [(-.20, 1.24), (.58, 1.24), (.40, 1.74), (-.20, 1.74)]) + sides(t, [(-1.08, 1.24), (-.34, 1.24), (-.34, 1.74), (-1.08, 1.74)]) + sides(t, [(-1.74, 1.30), (-1.24, 1.30), (-1.24, 1.68), (-1.66, 1.68)], gasket=.008) + pane(t, [(-.45, 1.3), (.45, 1.3), (.42, 1.68), (-.42, 1.68)], 1, -1, gasket=.008); o += pane(t, [(-.66, 1.24), (.66, 1.24), (.62, 1.76), (-.62, 1.76)], 1, 1)
    setkind(t, lambda c, n: c[1] > .1 and n[1] > .5, 'paint'); o += [t]; o += [B((0, .735, 1.215), (1.5, .05, .03), 'paint', .01)]; o += wiper((-.3, .70, 1.27), (.02, .60, 1.55)) + wiper((.3, .70, 1.27), (.6, .60, 1.52))
    o += [B((0, 1.915, .84), (.66, .03, .34), 'paint', .01), *[B((i * .075 - .26, 1.935, .84), (.035, .012, .27), 'grille', .004) for i in range(8)], B((0, 2.03, .60), (1.62, .05, .13), 'frame', .02), *two(lambda s: B((s * .45, 1.96, .58), (.06, .14, .07), 'frame', .008)), *two(lambda s: B((s * .62, -2.02, .60), (.36, .05, .12), 'frame', .02)), B((0, 2.06, .60), (.5, .008, .11), 'paint2', .002), B((0, 0, .42), (.45, 2.2, .16), 'frame', .03)]
    for y in (1.22, -1.16): o += [tube('ax', (-.62, y, .39), (.62, y, .39), .05, n=10, mat='frame'), lathe('d', [(-.16, 0), (-.13, .12), (0, .16), (.13, .12), (.16, 0)], (0, y, .39), (1, 0, 0), 14, 'frame')]
    done('jeep', [b] + o, [('wS', s * .70, y, .375) for s in (-1, 1) for y in (1.22, -1.16)] + [('wSb', 0, -2.06, 1.02)])

def lorry():
    o = []; rn = range
    for s in (-1, 1): o += [B((s * .42, -.35, .98), (.08, 7.1, .24), 'frame', .008), B((s * .62, .25, .78), (.5, .95, .50), 'paint', .05), B((s * .62, .0, .78), (.505, .03, .505), 'frame', .004), B((s * .62, .5, .78), (.505, .03, .505), 'frame', .004)]
    for y in rn(-4, 3): o.append(B((0, y * .95 + .2, .98), (.84, .08, .16), 'frame', .006))
    c = solid([(1.55, .98), (1.62, 1.62), (1.36, 2.58), (1.20, 2.70), (.05, 2.72), (-.12, 2.60), (-.16, .98)], lambda y, z: 1.03 if z < 1.62 else 1.03 - .11 * (z - 1.62) / 1.1, .065, rows=(1.62,)); h = solid([(3.22, 1.02), (3.25, 1.62), (3.14, 1.76), (1.50, 1.92), (1.50, 1.02)], lambda y, z: (.66 - .09 * (y - 1.5) / 1.7) * (1 if z < 1.7 else .93), .07)
    o += [h]; o += sides(c, [(.10, 1.72), (1.42, 1.72), (1.22, 2.46), (.10, 2.46)]); o += [x for s in (-1, 1) for x in pane(c, [(s * .04, 1.76), (s * .86, 1.76), (s * .80, 2.48), (s * .04, 2.48)], 1, 1)] + pane(c, [(-.5, 1.9), (.5, 1.9), (.5, 2.4), (-.5, 2.4)], 1, -1)
    for s in (-1, 1):
        w = solid([(3.05, 1.04), (3.12, 1.22), (3.0, 1.36), (1.55, 1.42), (1.45, 1.34), (1.30, .98), (1.5, .98)], lambda y, z: .31, .05); arch(w, 2.25, .62, .74, .8, .32); w.data.transform(Matrix.Translation((s * .86, 0, 0))); o += [w, B((s * .94, 1.28, .62), (.42, .40, .035), 'frame', .008), B((s * .94, 1.28, .90), (.42, .36, .035), 'frame', .008)]
        o += lampF(s * .90, 3.10, 1.22, .10) + [lathe('l', [(0, .05), (.03, .055), (.045, 0)], (s * 1.08, 3.02, 1.38), (0, .4, 1), 14, 'amber')]; o += mirror(s * .99, 1.52, 1.82, s, .36) + handle(s * 1.03, .20, 1.50, s); o += wiper((s * .18, 1.60, 1.73), (s * .6, 1.42, 2.25))
        o += [B((s * 1.0, -4.00, .98), (.26, .04, .13), 'red', .01), B((s * .60, 3.30, 1.0), (.06, .10, .05), 'chrome', .01), tube('hk', (s * .42, 3.40, .78), (s * .42, 3.52, .78), .035, n=10, mat='frame')]
        o += [B((s * (.615 - .0), 2.3, 1.50), (.02, .9 - i * .0, .025), 'grille', .004, Matrix.Rotation(.0, 3, 'X')) for i in (0,)] + [B((s * .612, 2.35, 1.38 + i * .07), (.03, .8, .02), 'grille', .004) for i in rn(4)]
        for z in (1.25, 2.0): o.append(tube('h', (s * 1.035, 1.50, z - .04), (s * 1.035, 1.50, z + .04), .016, n=8, mat='paint'))
        o += [solid([(-1.02, 1.30), (-1.06, 1.37), (-3.72, 1.37), (-3.8, 1.30), (-3.95, 1.05), (-3.92, 1.05), (-3.76, 1.30)], lambda y, z: .22, 0, 'frame')]; o[-1].data.transform(Matrix.Translation((s * .95, 0, 0)))
    o += [B((0, 3.235, 1.36), (.96, .03, .50), 'paint', .015), *[B((i * .088 - .396, 3.255, 1.36), (.045, .014, .44), 'grille', .005) for i in rn(10)], B((0, 3.40, .78), (2.42, .09, .24), 'paint', .025), B((0, 3.47, .78), (.52, .008, .11), 'paint2', .002), tube('ex', (-.98, 1.0, .72), (-.98, -.3, .72), .10, n=14, mat='hot'), B((0, .8, .78), (.7, 1.8, .4), 'frame', .05), B((0, 1.56, 2.74), (.0, .0, .0), 'frame', 0) if False else B((0, .6, 2.73), (.9, .5, .03), 'paint', .012)]
    for y in (2.25, -1.55, -2.95): o += [tube('ax', (-.85, y, .60), (.85, y, .60), .075, n=12, mat='frame'), lathe('d', [(-.24, 0), (-.2, .18), (0, .24), (.2, .18), (.24, 0)], (.1, y, .62), (1, 0, 0), 16, 'frame')]
    for s in (-1, 1): o += [B((s * .50, -2.25, .74), (.09, 1.3, .10), 'frame', .02), B((s * .50, 2.25, .80), (.09, 1.3, .07), 'frame', .02)]
    o += [tube('ps', (0, 1.0, .72), (.1, -2.9, .64), .05, n=10, mat='frame')]
    done('lorry', [c] + o, [('wL', s * .96, y, .60) for s in (-1, 1) for y in (2.25, -1.55, -2.95)])
    # ---- what stands on the frame
    n = 40; prof = [(0, 0), (.02, .45), (.07, .80), (.17, .97), (.30, 1.0), (3.55, 1.0), (3.68, .97), (3.78, .80), (3.83, .45), (3.85, 0)]; t = lathe('t', prof, (0, 0, 0), (0, -1, 0), n, 'silver'); t.data.transform(Matrix.Translation((0, -.30, 1.96)) @ Matrix.Diagonal((1.10, 1, .76, 1))); q = [t]
    for y in (-.75, -1.9, -3.1, -3.95): r = lathe('r', [(-.035, 1.003), (-.03, 1.018), (.03, 1.018), (.035, 1.003)], (0, 0, 0), (0, -1, 0), n, 'silver'); r.data.transform(Matrix.Translation((0, y, 1.96)) @ Matrix.Diagonal((1.10, 1, .76, 1))); q.append(r)
    for y in (-1.3, -2.9): q += [lathe('m', [(0, .30), (.10, .30), (.11, .33), (.14, .33), (.16, .28), (.17, 0)], (0, y, 2.70), (0, 0, 1), 24, 'silver'), *[tube('b', (.26 * math.cos(a), y + .26 * math.sin(a), 2.84), (.26 * math.cos(a), y + .26 * math.sin(a), 2.885), .018, n=6, mat='metal') for a in np.arange(6) * 1.047], B((0, y + .33, 2.86), (.10, .08, .04), 'metal', .01)]
    for s in (-1, 1): q += [hose([(s * .55, -.5, 2.66), (s * .55, -.5, 3.0), (s * .55, -3.9, 3.0), (s * .55, -3.9, 2.66)], .018, 'paint2', 8, 1), B((s * .40, -2.2, 2.715), (.36, 3.3, .02), 'metal', .004), B((s * .62, -2.15, 1.28), (.12, 3.6, .20), 'frame', .01), B((s * 1.0, -3.3, 1.50), (.25, 1.0, .30), 'paint', .03), hose([(s * 1.12, -.9, 1.62), (s * 1.16, -2.0, 1.60), (s * 1.12, -3.0, 1.62)], .05, 'rub', 10, 4)]
    q += [B((0, -4.28, 1.50), (1.5, .34, .62), 'paint', .03), *[lathe('g', [(0, .055), (.02, .06), (.03, .045), (.03, 0)], (x, -4.45, 1.66), (0, -1, 0), 14, 'paint2') for x in (-.3, -.12, .06)], *[lathe('v', [(0, .05), (.08, .05), (.09, .075), (.12, .075), (.12, 0)], (x, -4.44, 1.38), (0, -1, 0), 12, 'metal') for x in (-.45, -.15, .15, .45)]]
    for s in (-.18, .18): q.append(tube('l', (.9 + s, -4.30, .95), (.55 + s * .8, -4.22, 2.72), .014, n=6, mat='metal'))
    for i in rn(7): q.append(tube('l', (.72 + .0, -4.31, 1.1 + i * .25), (1.06 - i * .045, -4.31, 1.1 + i * .25), .010, n=5, mat='metal'))
    done('tank', q)
    def house(name, m, hh, fire):
        k = solid([(-.28, 1.24), (-.28, hh - .12), (-.42, hh), (-3.98, hh), (-4.12, hh - .12), (-4.12, 1.24)], lambda y, z: 1.19, .05, m); q = []
        if not fire:
            for y in (-.9, -1.9, -2.9): q += sides(k, [(y - .30, 2.15), (y + .30, 2.15), (y + .30, 2.55), (y - .30, 2.55)], r=.07)
            for s in (-1, 1):
                for y in (-.62, -1.40, -2.40, -3.40): q.append(B((s * 1.192, y, 1.86), (.02, .045, 1.10), m, .006))
                q += [B((s * 1.02, -2.2, 1.14), (.28, 1.1, .22), m, .02)]
            q += [B((0, -4.13, 1.95), (.86, .03, 1.34), m, .015), B((.36, -4.16, 1.95), (.03, .03, .16), 'chrome', .006), B((0, -4.25, 1.10), (.6, .25, .03), 'metal', .005), B((0, -4.25, .80), (.6, .25, .03), 'metal', .005), tube('ch', (.6, -.55, hh), (.6, -.55, hh + .30), .05, n=12, mat='hot'), lathe('v', [(0, .14), (.06, .14), (.07, .2), (.12, .18), (.14, 0)], (-.4, -1.6, hh), (0, 0, 1), 18, m), lathe('v', [(0, .14), (.06, .14), (.07, .2), (.12, .18), (.14, 0)], (-.4, -3.0, hh), (0, 0, 1), 18, m)]
        else:
            for s in (-1, 1):
                for y in (-.90, -1.85, -2.80, -3.62): w_ = .40 if y < -3.5 else .84; q += [B((s * 1.19, y, 1.98), (.012, w_, 1.20), 'shut', .004), B((s * 1.20, y, 1.36), (.03, w_ * .5, .03), 'chrome', .008)]
                q += [B((s * 1.195, -2.2, 1.28), (.012, 3.8, .045), 'paint2', .003), hose([(s * .75, -.5, hh), (s * .75, -.5, hh + .12), (s * .75, -3.9, hh + .12), (s * .75, -3.9, hh)], .018, 'metal', 8, 1)]
            q += [tube('la', (.42, -.5, hh + .16), (.42, -4.1, hh + .16), .028, n=8, mat='metal'), tube('la', (.72 - .6, -.5, hh + .16), (.12, -4.1, hh + .16), .028, n=8, mat='metal'), *[tube('ru', (.12, -.7 - i * .3, hh + .16), (.42, -.7 - i * .3, hh + .16), .014, n=6, mat='metal') for i in rn(12)], lathe('mo', [(0, .14), (.10, .14), (.12, .09), (.26, .09), (.28, 0)], (-.35, -.8, hh), (0, 0, 1), 18, 'paint'), lathe('mo', [(0, .05), (.9, .075), (.92, .1), (1.05, .10), (1.06, 0)], (-.35, -1.0, hh + .32), (0, 1, .12), 16, 'paint'), B((0, -4.13, 1.9), (1.3, .03, 1.1), 'shut', .01)]
        done(name, [k] + q)
    house('box', 'paint', 3.05, False); house('fire', 'paint', 2.85, True)

def beacons():
    o = [B((0, .62, 2.79), (1.3, .22, .05), 'frame', .015)]
    for s in (-1, 1): o.append(B((s * .42, .62, 2.87), (.42, .20, .12), 'lampS', .03))
    done('beacon', o)

def bus():
    hw = lambda y, z: 1.22 - .10 * max(0, z - 1.35) / 1.5
    b = solid([(3.42, .48), (3.52, .7), (3.54, 1.30), (3.30, 2.45), (3.05, 2.78), (2.6, 2.90), (-2.9, 2.90), (-3.32, 2.76), (-3.48, 2.3), (-3.50, .7), (-3.42, .48)], hw, .11, cuts=(3.0, -3.1), rows=(1.34,), seg=4); o = []
    arch(b, 2.25, .46, .58, .36, 1.22); arch(b, -1.45, .46, .58, .36, 1.22)
    for i in range(6): y = 1.52 - i * .84; o += sides(b, [(y - .74, 1.46), (y, 1.46), (y, 2.30), (y - .74, 2.30)], r=.08)
    o += pane(b, [(2.52, 1.50), (3.26, 1.50), (3.06, 2.28), (2.52, 2.28)], 0, -1) + pane(b, [(2.52, 1.50), (3.26, 1.50), (3.06, 2.28), (2.52, 2.28)], 0, 1); o += pane(b, [(1.70, .78), (2.36, .78), (2.36, 2.30), (1.70, 2.30)], 0, 1, mat='glass') if False else pane(b, [(1.72, 1.20), (2.30, 1.20), (2.30, 2.28), (1.72, 2.28)], 0, 1)
    for s in (-1, 1): o += pane(b, [(s * .04, 1.42), (s * 1.06, 1.42), (s * .98, 2.42), (s * .04, 2.46)], 1, 1, r=.09); o += lampF(s * .90, 3.505, .92, .10) + lampF(s * .66, 3.515, .92, .075); o += [B((s * 1.07, 3.47, 1.14), (.12, .05, .08), 'amber', .015), B((s * 1.05, -3.50, 1.0), (.13, .04, .30), 'red', .015), B((s * 1.235, -.2, 1.32), (.012, 5.9, .04), 'chrome', .004), B((s * .5, 0, .52), (.1, 6.4, .2), 'frame', .01)] + mirror(s * 1.14, 3.28, 1.9, s, .36) + wiper((s * .25, 3.55, 1.38), (s * .75, 3.40, 2.0))
    o += pane(b, [(-.9, 1.55), (.9, 1.55), (.82, 2.35), (-.82, 2.35)], 1, -1, r=.1); o += [B((0, 3.535, .92), (.86, .03, .22), 'grille', .012), *[B((0, 3.55, .84 + i * .05), (.82, .012, .016), 'chrome', .004) for i in range(4)], B((0, 3.60, .55), (2.36, .08, .20), 'paint2', .035), B((0, -3.57, .55), (2.34, .08, .20), 'paint2', .035), B((0, 3.645, .56), (.52, .008, .11), 'paint2', .002), B((0, 0, .40), (1.5, 4.6, .24), 'frame', .04), *[B((0, y, 2.92), (.7, .6, .06), 'paint2', .02) for y in (1.3, -1.2)]]
    for y in (2.25, -1.45): o.append(tube('ax', (-.95, y, .45), (.95, y, .45), .07, n=10, mat='frame'))
    setkind(b, lambda c, n: c[2] > 1.34 and abs(c[0]) > -1, 'paint2') ; done('bus', [b] + o, [('wM', s * 1.0, y, .45) for s in (-1, 1) for y in (2.25, -1.45)])

def tug():
    b = solid([(1.94, .42), (2.02, .55), (2.02, .98), (1.94, 1.06), (.62, 1.14), (-1.88, 1.14), (-1.96, 1.05), (-1.96, .46), (-1.9, .40)], lambda y, z: .98, .06); o = []; arch(b, 1.16, .46, .55, .42, .98); arch(b, -1.16, .46, .55, .42, .98)
    for x, y in ((-.72, .50), (.72, .50), (-.72, -.92), (.72, -.92)): o.append(tube('p', (x, y, 1.12), (x * .93, y - (.14 if y > 0 else 0), 2.0), .032, n=10, mat='paint'))
    o += [B((0, -.28, 2.03), (1.56, 1.50, .07), 'paint', .03), lathe('be', [(0, .09), (.03, .09), (.035, .07), (.14, .065), (.16, 0)], (0, -.3, 2.065), (0, 0, 1), 18, 'amber'), *[B((s * .68, .435, 1.58), (.05, .03, .74), 'rub', .008, Matrix.Rotation(.16, 3, 'X')) for s in (-1, 1)], B((0, .50, 1.20), (1.44, .05, .05), 'rub', .01), B((0, .37, 1.95), (1.36, .05, .05), 'rub', .01)]
    for s in (-1, 1): o += [B((s * .32, -.45, 1.30), (.50, .48, .16), 'canvas', .05), B((s * .32, -.70, 1.58), (.50, .13, .50), 'canvas', .05), B((s * .70, 2.02, .78), (.26, .03, .15), 'frame', .01), B((s * .70, 2.035, .78), (.20, .02, .10), 'lamp', .01), B((s * .78, -1.97, .88), (.16, .03, .08), 'red', .01), B((s * .985, 0, .72), (.01, .9, .30), 'hazard', .003), B((s * .985, 0, .50), (.05, 1.0, .04), 'frame', .008)]
    o += [lathe('w', [(0, .17), (.012, .185), (.024, .17), (.012, .155)], (-.32, .18, 1.52), (0, -.8, .9), 24, 'rub', close=True), tube('w', (-.32, .36, 1.34), (-.32, .19, 1.52), .02, n=8, mat='frame'), B((0, .42, 1.24), (1.38, .16, .18), 'frame', .03), B((0, 2.06, .55), (1.9, .07, .16), 'hazard', .02), B((0, -2.0, .55), (1.9, .07, .16), 'hazard', .02), B((0, 2.15, .52), (.22, .16, .08), 'frame', .01), tube('pin', (0, 2.17, .42), (0, 2.17, .72), .022, n=8, mat='metal'), B((0, 0, .36), (1.1, 3.0, .2), 'frame', .03), *[B((-.5 + i * .12, 1.4, 1.085), (.07, .55, .02), 'grille', .005) for i in range(9)], *[B((0, -1.35 - i * .1, 1.145), (1.2, .04, .02), 'grille', .005) for i in range(5)], tube('ex', (.80, -1.45, 1.1), (.80, -1.45, 1.75), .035, n=10, mat='hot')]
    done('tug', [b] + o, [('wM2', s * .80, y, .45) for s in (-1, 1) for y in (1.16, -1.16)])

def saloon():
    hw = lambda y, z: (.845 - .03 * max(0, .55 - z) - .20 * max(0, z - .88) / .55) * (1 - .10 * max(0, abs(y) - 1.45) ** 1.5)
    low = solid([(2.10, .30), (2.20, .42), (2.23, .58), (2.13, .74), (1.95, .80), (1.0, .93), (-1.45, .97), (-2.08, .94), (-2.20, .78), (-2.20, .45), (-2.10, .28), (-.3, .22), (.9, .22)], hw, .055, cuts=(1.75, 1.45, .5, -.5, -1.45, -1.8), rows=(.60,), seg=3); o = []
    for y in (1.28, -1.30): arch(low, y, .31, .355, .26, .845)
    c = solid([(1.05, .88), (.32, 1.36), (.05, 1.415), (-.75, 1.41), (-1.05, 1.36), (-1.72, .92)], hw, .06, cuts=(.3, -.35), rows=(.94,), seg=3); o += sides(c, [(-.30, .955), (.80, .955), (.22, 1.325), (-.30, 1.345)], r=.04) + sides(c, [(-1.36, .965), (-.38, .965), (-.38, 1.345), (-.88, 1.33)], r=.04)
    o += pane(c, [(-.72, .96), (.72, .96), (.60, 1.345), (-.60, 1.345)], 1, 1, r=.07, deep=.010) + pane(c, [(-.66, .99), (.66, .99), (.56, 1.33), (-.56, 1.33)], 1, -1, r=.07, deep=.010); o += [c]
    for s in (-1, 1): o += [B((s * .60, 2.10, .66), (.36, .16, .13), 'lamp', .035, Matrix.Rotation(-s * .22, 3, 'Z')), B((s * .62, -2.15, .76), (.34, .10, .16), 'red', .03, Matrix.Rotation(s * .18, 3, 'Z')), B((s * .845, 0, .52), (.018, 2.0, .05), 'rub', .008)] + handle(s * .835, -.18, .84, s) + handle(s * .835, -1.02, .86, s) + [B((s * .90, .72, 1.00), (.15, .10, .11), 'paint', .035), B((s * .905, .668, 1.00), (.12, .006, .085), 'chrome', .002)] + wiper((s * .35 - .1, 1.0, .93), (s * .35 + .3, .74, 1.10))
    o += [B((0, 2.20, .63), (.66, .04, .10), 'grille', .015), B((0, 2.225, .68), (.66, .012, .014), 'chrome', .003), B((0, 2.20, .36), (1.2, .05, .10), 'grille', .015), B((0, 2.238, .50), (.52, .008, .11), 'paint2', .002), B((0, -2.212, .60), (.52, .008, .11), 'paint2', .002), B((0, 0, .24), (1.3, 3.4, .10), 'frame', .02), tube('e', (.45, -1.9, .24), (.45, -2.24, .24), .025, n=10, mat='chrome')]
    done('car', [low] + o, [('wC', s * .735, y, .30) for s in (-1, 1) for y in (1.28, -1.30)])

van(); jeep(); lorry(); beacons(); bus(); tug(); saloon()
WH = {}
for k, a in dict(wS=(.375, .22, 'paint', 32), wL=(.60, .36, 'paint', 36), wM=(.45, .25, 'silver', 32, False), wM2=(.45, .28, 'paint', 32), wC=(.30, .19, 'silver', 32, False, 4)).items(): WH[k] = join(k, wheelA(*a))
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
for k, (o, w) in PARTS.items(): print(k, tris(o), 'wheels', sum(tris(WH[q[0].rstrip('b')]) for q in w))
if sys.argv[-1] == 'look':
    i = 0
    for k, (o, w) in PARTS.items():
        at = {'van': (0, 0), 'jeep': (3.5, 0), 'lorry': (7.5, 0), 'tank': (7.5, 0), 'box': (11.5, 0), 'fire': (15.5, 0), 'beacon': (7.5, 0), 'bus': (-4.5, 0), 'tug': (-8.5, 0), 'car': (-12, 0)}[k]; o.location = (*at, 0)
        for n, x, y, z in w:
            q = copy(WH[n.rstrip('b')], 'w'); q.matrix_world = Matrix.Translation((at[0] + x, y, z)) @ (Matrix.Rotation(-math.pi / 2, 4, 'Z') if n.endswith('b') else Matrix.Rotation(math.pi if x < 0 else 0, 4, 'Z'))
    for w in WH.values(): w.location = (0, 60, 0)
    obj('g', [(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [(0, 1, 2, 3)], mat='bay'); preview('/tmp/a/cars.png', [dict(at=(0, 0, 1), dir=(.8, 1, .35), dist=9, lens=45), dict(at=(3.5, 0, 1), dir=(.8, 1, .35), dist=9, lens=45), dict(at=(7.5, -.3, 1.4), dir=(1, .9, .3), dist=13, lens=45), dict(at=(-4.5, 0, 1.4), dir=(.8, 1, .3), dist=13, lens=45), dict(at=(-8.5, 0, 1), dir=(.8, 1, .4), dist=9, lens=45), dict(at=(-12, 0, .7), dir=(.8, 1, .35), dist=9, lens=45)], samples=16)
    sys.exit()

# ---- the sheet of pictures
from atlas import *
import atlas
N = int(sys.argv[1]) if len(sys.argv) > 1 else 2048; SHEET = sys.argv[2] if len(sys.argv) > 2 else 'small' # two sheets: small and big vehicles
PARTS = {k: v for k, v in PARTS.items() if k in dict(small=('van', 'jeep', 'tug', 'car'), big=('lorry', 'tank', 'box', 'fire', 'beacon', 'bus'))[SHEET]}; WH = {k: v for k, v in WH.items() if any(q[0].rstrip('b') == k for _, w in PARTS.values() for q in w)}
for o in list(bpy.data.objects):
    if o not in [v[0] for v in PARTS.values()] + list(WH.values()): bpy.data.objects.remove(o)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/land'); objs = []; tmp = []
for i, (k, (o, w)) in enumerate(PARTS.items()):
    o.name = k; objs.append(o); o['dens'] = .8 if k in ('beacon',) else 1.; off = i * 14 if k not in ('tank',) else list(PARTS).index('lorry') * 14; o.location = (off, 0, 0)
    for n, x, y, z in w: q = copy(WH[n.rstrip('b')], 'tmp'); q.matrix_world = Matrix.Translation((off + x, y, z)) @ (Matrix.Rotation(-math.pi / 2, 4, 'Z') if n.endswith('b') else Matrix.Rotation(math.pi if x < 0 else 0, 4, 'Z')); tmp.append(q)
for i, (k, o) in enumerate(WH.items()): o.name = k; o['dens'] = .75; o.location = (i * 4, 40, 20); objs.append(o)
gr = obj('g', [(-60, -60, 0), (200, -60, 0), (200, 20, 0), (-60, 20, 0)], [(0, 1, 2, 3)], mat='bay')
T = Atlas(objs, N, dict(frame=.22, tyre=.5, metal=.35, rub=.3, chrome=.4, glass=.4, hot=.4, shut=.8, lampS=.4, grille=.5, paint2=.8)); ao = T.shade(1.4)
for q in tmp + [gr]: bpy.data.objects.remove(q)
x, y, z, nx, ny, nz, K, isp = T.x, T.y, T.z, T.nx, T.ny, T.nz, T.K, T.isp; ax = np.abs(x); S = np.zeros((N, N)); line = S.copy(); near = np.full((N, N), 9., np.float32)
side, ends, top = np.abs(nx) > .6, np.abs(ny) > .5, nz > .6; skin = K('paint', 'paint2', 'silver', 'canvas')
def seam(name, v, pts, closed=True, on=True, w=.0055, a=1.):
    """A gap between panels. v: seen from the side (y, z), the ends (x, z) or above (x, y)."""
    global line, near; u_, v_, m = dict(side=(y, z, side), front=(x, z, ends & (ny > 0)), back=(x, z, ends & (ny < 0)), top=(x, y, top))[v]; m = m & isp(name) & skin & on; d = np.where(m, T.dist(u_, v_, pts, closed), 9.); line = np.maximum(line, np.clip(1.35 - d / max(w, T.px * .8), 0, 1) * a); near = np.minimum(near, d)
bx = lambda a, b, c, d: [(a, c), (b, c), (b, d), (a, d)]
seam('van', 'side', [(1.70, 1.02), (1.68, 1.28), (1.56, 1.90), (.90, 1.90), (.90, .74), (.78, .60), (.78, .56)], False); seam('van', 'side', bx(.84, .02, .58, 1.90), on=x > 0); seam('van', 'back', [(0, .6), (0, 1.94)], False); seam('van', 'back', bx(-.78, .78, .62, 1.92)); seam('van', 'front', bx(-.40, .40, .68, 1.16)); seam('van', 'side', [(-2.1, 1.96), (1.5, 1.98)], False, w=.009); seam('van', 'side', bx(-1.9, -1.62, .98, 1.14), on=x < 0)
for a in (-.9, -.05, .8): seam('van', 'top', [(-.9, a), (.9, a)], False, w=.008)
seam('jeep', 'side', [(.68, 1.18), (.68, .58), (-.32, .58), (-.32, 1.18)], False); seam('jeep', 'side', [(-.38, 1.18), (-.38, .58), (-.66, .58), (-.72, .80), (-1.02, .92), (-1.02, 1.18)], False); seam('jeep', 'back', bx(-.70, .70, .62, 1.12)); seam('jeep', 'side', [(.74, 1.02), (1.88, .98)], False); seam('jeep', 'top', [(-.56, .80), (.56, .80)], False)
seam('lorry', 'side', bx(.02, 1.50, 1.06, 2.56), on=y < 1.56); seam('lorry', 'side', [(1.56, 1.52), (3.1, 1.46)], False, on=ax < .75); seam('lorry', 'top', [(0, 1.5), (0, 3.2)], False, a=.6); seam('lorry', 'back', bx(-.9, .9, 1.1, 2.5), a=.6)
for a in (-1.2, -2.2, -3.2): seam('box', 'side', [(a, 1.3), (a, 2.95)], False, a=.8)
seam('box', 'side', [(-4.1, 1.36), (-.3, 1.36)], False); seam('box', 'side', [(-4.1, 2.86), (-.3, 2.86)], False); seam('box', 'back', bx(-.45, .45, 1.26, 2.64)); seam('box', 'side', bx(-3.9, -3.05, 1.40, 2.05), on=x > 0)
for a in (-.44, -1.38, -2.32, -3.26, -3.95): seam('fire', 'side', [(a, 1.3), (a, 2.7)], False, a=.8)
seam('bus', 'side', bx(2.34, 1.66, .56, 2.40), on=x > 0); seam('bus', 'side', [(2.0, .58), (2.0, 2.38)], False, on=x > 0); seam('bus', 'side', bx(3.24, 2.50 + .32, .70, 2.34), on=(x < 0) & (z < 1.3))
for a in (1.1, .2, -.7, -2.3, -3.1): seam('bus', 'side', [(a, .55), (a, 1.30)], False, a=.8)
for a in (2.0, .6, -.8, -2.2): seam('bus', 'top', [(-1.1, a), (1.1, a)], False, w=.009)
seam('bus', 'front', bx(-.55, .55, .72, 1.24)); seam('bus', 'back', bx(-.7, .7, .70, 1.36)); seam('tug', 'side', bx(1.9, .66, .60, 1.02), on=(y > .62), a=.9); seam('tug', 'top', [(0, .7), (0, 1.9)], False); seam('tug', 'side', bx(-.62, -1.86, .58, 1.06), on=ax > .9); seam('tug', 'top', bx(-.9, .9, -1.84, -.95))
seam('car', 'side', [(.80, .96), (.84, .62), (.78, .34), (-.30, .30), (-.34, .95)], False); seam('car', 'side', [(-.34, .30), (-.88, .30), (-.96, .56), (-1.24, .74), (-1.40, .96)], False); seam('car', 'top', [(-.70, .98), (-.64, 1.95), (.64, 1.95), (.70, .98)], False); seam('car', 'back', [(-.66, .92), (-.60, .68), (.60, .68), (.66, .92)], False); seam('car', 'side', [(-1.75, .93), (-2.02, .88)], False); seam('car', 'side', bx(1.74, 1.72, .36, .78), a=.9); seam('car', 'side', bx(-1.80, -1.66, .72, .84), on=x < 0, a=.8)
# ---- what each thing is made of
base = np.zeros((N, N, 3)); rough = np.full((N, N), .5); metal = S.copy(); low, mid, fine, grit = T.fbm(1.3, 11), T.fbm(.32, 31), T.fbm(.06, 61, 3), T.fbm(.018, 91, 2)
def put(k, c, r, m=0., v=0.): q = K(k); base[q] = srgb(c) * (1 + v * (mid[q][:, None] - .5)); rough[q] = r; metal[q] = m
put('paint', 'bcbcbc', .34); put('paint2', 'd3d0c4', .36); put('silver', 'a9aaa4', .42, .55, .3); put('canvas', '5c5f45', .93, 0, .5); put('glass', '1d2224', .05); put('rub', '18181a', .62); put('tyre', '242322', .88, 0, .5); put('metal', '8e8d88', .45, .85, .5); put('chrome', 'c9c9c9', .16, 1.); put('dark', '202123', .6); put('frame', '191a1b', .72, 0, .6); put('hot', '4d3b2f', .8, .4, .9); put('lamp', 'd9dcd8', .10); put('red', '6e0d0a', .14); put('lampS', '1746a0', .14); put('amber', 'b8560c', .14); put('grille', '0d0e0f', .7); put('shut', 'a6a9a8', .38, .6); put('wood', '6b5236', .8, 0, .5)
base[K('paint')] = .5; h = S.copy()
q = K('hazard'); s_ = ((y + z + x) / .12 % 2 < 1); base[q] = np.where(s_[q][:, None], srgb('c99a12'), srgb('17171a')); rough[q] = .5
q = K('shut'); w_ = (z / .045) % 1; h[q] += (.0035 * np.sin(w_ * math.pi))[q]; base[q] *= (.72 + .36 * np.sin(w_ * math.pi))[q][:, None]
q = K('lamp'); c_ = ((x / .016) % 1 < .14) | ((z / .05) % 1 < .05); base[q] *= np.where(c_[q], .6, 1)[:, None] * (.55 + .45 * (fine[q])[:, None]); metal[q] = .25
q = K('grille') & isp('van', 'bus'); base[q] *= np.where((z[q] / .035) % 1 < .5, .4, 1.8)[:, None]
q = K('canvas'); h[q] += .0012 * ((x + y + z)[q] / .006 % 1 < .5) + .012 * (T.noise(.35, 5)[q] - .5); base[q] *= (.75 + .5 * mid[q])[:, None]
q = K('silver'); h[q] += .004 * (low[q] - .5)
q = K('tyre'); rr = np.where(isp('wL'), .60, np.where(isp('wC'), .30, np.where(isp('wS'), .375, .45))); pr = np.hypot(y, z) / rr; h[q] += .003 * (np.abs(((pr[q] - .72) / .035) % 1 - .5) < .12) * (pr[q] > .68) * (pr[q] < .88) # rings moulded into the wall
# inside, seen through the glass: darker below, pale shapes of the seats
q = K('glass'); lo, hi = np.full((N, N), 1.3), np.full((N, N), 1.9)
for k, a, b in (('car', .95, 1.36), ('jeep', 1.22, 1.78), ('van', 1.30, 1.86), ('bus', 1.45, 2.35), ('lorry', 1.72, 2.5)): lo[isp(k)] = a; hi[isp(k)] = b
g_ = np.clip((z - lo) / (hi - lo), 0, 1); al = np.where(side, y, x); seat = (np.abs((al / .78) % 1 - .5) < .26) & (g_ < .52 + .1 * np.cos((al / .78 % 1 - .5) * 9)); light = .030 + .060 * g_ ** 1.5 + .03 * (np.abs((al / 1.56) % 1 - .5) < .33) * (g_ > .55); light = np.where(seat, .020 + .012 * mid, light); base[q] = (light[..., None] * A(.92, 1.0, 1.02))[q]
# sheet metal is never quite flat; the gaps, and a hint of spray in the paint
h += np.where(K('paint', 'paint2') & ~isp(*WH), .0035 * (T.noise(.42, 3) - .5) + .0016 * (T.noise(.16, 4) - .5), 0) + .0001 * (grit - .5); h -= max(.004, T.px * .6) * line
# age: dust from the ground up, more behind the wheels and on flat tops, runs of rain down from the gaps, chipped paint at edges of doors, oil and rust below
wheelY = {k: [q[2] for q in w] for k, (o, w) in PARTS.items()}; d_w = np.full((N, N), 9., np.float32); WZ = {'wL': .6}
for k, (o, w) in PARTS.items():
    for n, a, b, c in w:
        if not n.endswith('b'): m = isp(k); d_w[m] = np.minimum(d_w[m], np.hypot(y[m] - b + .18, (z[m] - c) * .9))
body = ~isp(*WH); streak = T.noise(.05, 17, (1, 1, 22)); H = np.where(isp('car'), .55, np.where(isp('lorry', 'tank', 'box', 'fire'), 1.35, .95)); dust = np.clip((H - z) / H, 0, 1) ** 1.3 * (.35 + 1.0 * mid) + np.clip(1 - (d_w - .42) / .55, 0, 1) * .75 * mid + np.clip(nz, 0, 1) ** 3 * (.16 + .30 * np.clip(low * 1.8 - .5, 0, 1)) + .10 * np.clip(streak * 2 - .7, 0, 1) * (np.abs(nz) < .5); dust = np.where(body, dust, .10 + .42 * np.clip(mid * 1.9 - .55, 0, 1)); dust += .30 * (1 - ao) * mid
age = np.select([isp('car'), isp('bus'), isp('fire'), isp('tug')], [.30, .55, .6, .8], .95); dust = np.clip(dust * age, 0, .80) * np.where(K('glass'), .42, 1) * np.where(K('lamp', 'red', 'amber', 'lampS'), .3, 1)
mask = np.where(K('paint'), 1., 0.); chip = skin & ~K('canvas') & ((T.fbm(.05, 77, 3) + .22 * np.clip(1 - near / .03, 0, 1) > .80)) & (nz > -.5); chip &= ~isp('car', 'bus'); base[chip] = srgb('57402f') * (.5 + fine[chip])[:, None]; rough[chip] = .8; mask[chip] = 0; h[chip] -= .0006
run = np.clip(T.noise(.035, 23, (1, 1, 14)) * 1.9 - 1.15, 0, 1) * np.clip(1 - near / .5, 0, 1) * .6 * (near < 8) * (np.abs(nz) < .5) * age; fade = 1 + .22 * (low - .5) + .10 * (mid - .5)
base = np.where(skin[..., None], base * fade[..., None], base); base *= (1 - .85 * line)[..., None]; base *= (1 - .45 * run)[..., None]
D = srgb('8c7a5e'); base = base * (1 - dust[..., None]) + D * dust[..., None] * np.where(mask > .5, .95, .8)[..., None]; rough = rough + (.92 - rough) * np.clip(dust * 1.5, 0, 1); rough = np.clip(rough + .10 * (mid - .5) + .15 * line, .05, 1); metal *= 1 - dust; mask *= 1 - dust * .92
base *= (.62 + .38 * ao)[..., None] # part of the shade stays in sunlight too: gaps and corners
T.save(f'{OUT}/cars-{SHEET}', base, rough, metal, h, mask); out = []
for k, (o, w) in PARTS.items():
    bits = [o]
    for n, a, b, c in w: q = copy(WH[n.rstrip('b')], 'w'); q.matrix_world = Matrix.Translation((a, b, c)) @ (Matrix.Rotation(-math.pi / 2, 4, 'Z') if n.endswith('b') else Matrix.Rotation(math.pi if a < 0 else 0, 4, 'Z')); bits.append(q)
    o.location = (0, 0, 0); bpy.context.view_layer.update(); bpy.ops.object.select_all(action='DESELECT')
    for q in bits: q.select_set(True)
    bpy.context.view_layer.objects.active = o
    if len(bits) > 1: bpy.ops.object.join()
    clean(o, 32, 1e-5); out += [o, less(o, k + '_1', .28), less(o, k + '_2', .05)]; print(k, [tris(q) for q in out[-3:]])
export(f'/tmp/cars-{SHEET}.glb', out)
