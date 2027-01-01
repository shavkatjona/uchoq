"""Rounded bodies, let-in panes, wheels, lamps, mirrors: shared by everything modelled for the airfield."""
from detail import *
for k in ('paint', 'paint2', 'lamp', 'amber', 'canvas', 'silver', 'grille', 'frame', 'wood', 'hazard', 'shut'): MATS.append(k)
COL.update(paint=(.16, .19, .10), paint2=(.6, .6, .56), lamp=(.8, .8, .78), amber=(.8, .3, .03), canvas=(.15, .16, .10), silver=(.55, .55, .52), grille=(.05, .05, .05), frame=(.04, .04, .045), wood=(.3, .2, .1), hazard=(.7, .5, .05), shut=(.6, .6, .6))
PARTS = {}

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
    keep, n0 = o.data.copy(), len(o.data.polygons) # the boolean sometimes eats the whole body: then once more, a hair aside
    for i in range(6):
        cut(o, k, keep=True)
        if len(o.data.polygons) > n0 * .7: break
        o.data = keep.copy(); k.data.transform(Matrix.Translation((.0007, .0011, -.0009)))
    else: print('pane failed', axis, s, [round(float(v), 2) for v in P[0]])
    bpy.data.objects.remove(k); bm = bmesh.new(); bm.from_mesh(g.data); bm.normal_update()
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

