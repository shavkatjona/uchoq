"""Shapes for the jets of v2. Blender axes: +X right wing, +Y nose, +Z up, metres."""
import bpy, bmesh, math, numpy as np
from mathutils import Matrix, Vector
from scipy.interpolate import PchipInterpolator

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def obj(name, V, F, smooth=True, mat='skin', sharp=35):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in F]); me.validate()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    o['mat'] = mat; clean(o, sharp if smooth else 1); return o

def clean(o, sharp=35, merge=1e-4):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces: f.smooth = True
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) != 2 or e.calc_face_angle(0) > math.radians(sharp))
    bm.to_mesh(o.data); bm.free()

def flip(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()

def spline(P, sharp, sub):
    """Smooth line through P (k,3), broken at the indices in `sharp`; `sub` points for each span."""
    P = np.asarray(P, float); k = len(P); cuts = sorted({0, k - 1, *sharp}); out = []
    for a, b in zip(cuts, cuts[1:]):
        Q = P[a:b + 1]
        if len(Q) == 2:
            for t in np.linspace(0, 1, sub, endpoint=False): out.append(Q[0] * (1 - t) + Q[1] * t)
            continue
        E = np.vstack([2 * Q[0] - Q[1], Q, 2 * Q[-1] - Q[-2]])
        # the middle line of the jet is crossed squarely
        if a == 0 and abs(Q[0][0]) < 1e-6: E[0] = Q[1] * [-1, 1, 1]
        if b == k - 1 and abs(Q[-1][0]) < 1e-6: E[-1] = Q[-2] * [-1, 1, 1]
        for i in range(1, len(E) - 2):
            p0, p1, p2, p3 = E[i - 1:i + 3]
            d = [max(1e-5, np.linalg.norm(q - p) ** .5) for p, q in ((p0, p1), (p1, p2), (p2, p3))]
            t0, t1, t2, t3 = 0, d[0], d[0] + d[1], sum(d)
            for t in np.linspace(t1, t2, sub, endpoint=False):
                A1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
                A2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
                A3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
                B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2
                B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
                out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    out.append(P[-1]); return np.array(out)

def loft(name, rows, sharp=(), step=.15, sub=5, closed=False, mirror=True, cap=(True, True), mat='skin', extra=(), linear=False, sh=35):
    """rows: (y, [(x, z[, dy]), ...]) from nose to tail. Half sections (mirrored) from top middle to bottom middle, or closed rings."""
    Y = np.array([-r[0] for r in rows], float); K = len(rows[0][1])
    R = np.array([[(p[0], r[0] + (p[2] if len(p) > 2 else 0), p[1]) for p in r[1]] for r in rows], float)
    ys = sorted({*Y, *extra, *np.arange(Y[0], Y[-1], step)})
    G = np.zeros((len(ys), K, 3))
    for k in range(K):
        for c in range(3): G[:, k, c] = np.interp(ys, Y, R[:, k, c]) if linear else PchipInterpolator(Y, R[:, k, c])(ys)
    rings = []
    for g in G:
        if closed:
            s = spline(np.vstack([g, g[:1]]), sharp, sub)[:-1] if sharp else None
            if s is None:
                e = spline(np.vstack([g[-2:], g, g[:3]]), (), sub); s = e[2 * sub:2 * sub + K * sub]
            rings.append(s)
        else:
            h = spline(g, sharp, sub)
            if mirror:
                m = h[::-1] * [-1, 1, 1]; rings.append(np.vstack([h, m[1:-1]]))
            else: rings.append(h)
    n = len(rings[0]); V = np.vstack(rings); F = []; wrap = closed or mirror
    for i in range(len(rings) - 1):
        for j in range(n if wrap else n - 1):
            k = (j + 1) % n; F.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
    if wrap:
        for e, r in ((0, 0), (1, len(rings) - 1)):
            if cap[e]:
                c = len(V); V = np.vstack([V, V[r * n:(r + 1) * n].mean(0)])
                F += [(r * n + j, r * n + (j + 1) % n, c) for j in range(n)]
    return obj(name, V, F, mat=mat, sharp=sh)

def line(L):
    a = np.array(L, float); return lambda s: np.interp(s, a[:, 0], a[:, 1])

class Wing:
    """Lifting surface: front and rear edge as (span, y) lines; `frame` = origin, span direction, up direction."""
    def __init__(s, le, te, tc, frame, tip=None, camber=0., drop=None, sharp_=False):
        s.le, s.te, s.tc = line(le), line(te), (tc if callable(tc) else (lambda q: tc)); s.o, s.S, s.U = (np.array(v, float) for v in frame)
        s.kinks = {p[0] for p in [*le, *te]}; s.end = max(s.kinks); s.tip = tip or .03; s.camber = camber; s.drop = drop or (lambda q: 0.); s.diamond = sharp_
    def half(s, q, f):
        f = np.clip(f, 0, 1)
        t = 5 * (.2969 * np.sqrt(f) - .126 * f - .3516 * f * f + .2843 * f ** 3 - .1036 * f ** 4) * .5
        t2 = np.where(f < .45, np.sin(np.clip(f / .45, 0, 1) * np.pi / 2) ** .62, np.cos((f - .45) / .55 * np.pi / 2) ** 1.05) * .5
        if s.diamond: t = np.minimum(f / .4, (1 - f) / .6) * .5 * .9 + .1 * t2
        else: t = .35 * t + .65 * t2
        c = s.le(q) - s.te(q); e = np.clip((s.end - q) / s.tip, 0, 1)
        return np.maximum(t * c * s.tc(q) * np.sqrt(1 - (1 - e) ** 2), .0035)
    def point(s, q, y, side):
        c = max(1e-6, s.le(q) - s.te(q)); f = (s.le(q) - y) / c; z = side * s.half(q, f) + s.camber * c * 4 * f * (1 - f) + s.drop(q)
        return s.o + s.S * q + np.array([0, y, 0]) + s.U * z
    def part(s, name, s0, s1, front=None, rear=None, nose=False, nc=10, ds=.35, mat='skin', gap=0.):
        front = line(front) if front else s.le; rear = line(rear) if rear else s.te
        q = sorted({s0 + gap, s1 - gap, *[k for k in s.kinks if s0 < k < s1], *np.arange(s0 + ds, s1 - .02, ds), *([s.end - s.tip * u for u in (1, .5, .2, .05)] if s1 >= s.end - 1e-6 else [])})
        V, F = [], []; u = (1 - np.cos(np.linspace(0, np.pi, nc + 1))) / 2
        if front is not s.le: u = np.linspace(0, 1, nc + 1)
        m = nc + 1
        for a in q:
            a = min(a, s.end); A, B = front(a) - gap, rear(a) + (gap if rear is not s.te else 0)
            if nose:
                t = s.point(a, A, 1); b = s.point(a, A, -1); r = np.linalg.norm(t - b) / 2; c = (t + b) / 2
                arc = [c + np.array([0, 1, 0]) * r * math.sin(w) + s.U * r * math.cos(w) for w in (math.pi * .25, math.pi * .5, math.pi * .75)]
            ring = [s.point(a, A + (B - A) * w, 1) for w in u[::-1]] + (arc if nose else []) + [s.point(a, A + (B - A) * w, -1) for w in u]
            V += ring
        n = len(ring)
        for i in range(len(q) - 1):
            for j in range(n): k = (j + 1) % n; F.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
        for r in (0, len(q) - 1):
            for j in range(n // 2): F.append((r * n + j, r * n + j + 1, r * n + n - 2 - j, r * n + n - 1 - j) if j + 1 < n - 2 - j else (r * n + j, r * n + j + 1, r * n + n - 1 - j))
        return obj(name, V, F, mat=mat, sharp=40)
    def hinge(s, o, a, b):
        """Turns about the line from span a to span b, each (span, y)."""
        p, q = (s.o + s.S * v[0] + np.array([0, v[1], 0]) + s.U * s.drop(v[0]) for v in (a, b)); pivot(o, p, q - p, s.U); return o

def pivot(o, p, axis, up=(0, 0, 1)):
    """Moves the origin to p and turns the local X axis along `axis`, without moving the shape."""
    x = Vector(axis).normalized(); u = Vector(up); y = u.cross(x).normalized(); z = x.cross(y)
    M = Matrix((x, y, z)).transposed().to_4x4(); M.translation = Vector(p)
    o.data.transform(M.inverted() @ o.matrix_world); o.matrix_world = M; return o

def mirrored(o, name):
    me = o.data.copy(); me.transform(Matrix.Diagonal((-1, 1, 1, 1)) @ o.matrix_world); me.flip_normals()
    n = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(n); n['mat'] = o['mat']
    w = o.matrix_world
    if w != Matrix.Identity(4):
        p = w.translation; x = w.col[0].xyz; u = w.col[2].xyz; pivot(n, (-p.x, p.y, p.z), (-x.x, x.y, x.z), (-u.x, u.y, u.z))
    return n

def box(name, c, s, mat='dark', bevel=0., rot=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    if bevel: bmesh.ops.scale(bm, vec=s, verts=bm.verts); bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bevel, segments=2, affect='EDGES', profile=.5)
    else: bmesh.ops.scale(bm, vec=s, verts=bm.verts)
    return _put(bm, name, c, rot, mat)

def _put(bm, name, c, rot, mat, sharp=35):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if rot is not None: me.transform(rot.to_4x4())
    me.transform(Matrix.Translation(c)); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o['mat'] = mat; clean(o, sharp); return o

def tube(name, a, b, r, r2=None, n=16, mat='metal'):
    a, b = Vector(a), Vector(b); d = b - a; bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    return _put(bm, name, (a + b) / 2, Vector((0, 0, 1)).rotation_difference(d).to_matrix(), mat)

def lathe(name, prof, c, axis=(0, -1, 0), n=48, mat='metal', close=False, sh=35):
    """prof: (distance along axis, radius)."""
    R = Vector((0, 0, 1)).rotation_difference(Vector(axis)).to_matrix(); V, F = [], []; m = len(prof)
    for i in range(n):
        w = 2 * math.pi * i / n
        for d, r in prof: V.append(Vector(c) + R @ Vector((r * math.cos(w), r * math.sin(w), d)))
    for i in range(n):
        for j in range(m if close else m - 1): k = (i + 1) % n; l = (j + 1) % m; F.append((i * m + j, i * m + l, k * m + l, k * m + j))
    return obj(name, V, F, mat=mat, sharp=sh)

def wheel(name, c, r, w, mat='tyre'):
    """Tyre with its rim as one turning piece; the axle lies across."""
    h = w / 2; t = lathe(name, [(-h * .62, r * .60), (-h * .95, r * .70), (-h, r * .84), (-h * .86, r * .95), (-h * .55, r * .99), (-h * .3, r), (-h * .28, r * .985), (-h * .22, r * .985), (-h * .2, r), (h * .2, r), (h * .22, r * .985), (h * .28, r * .985), (h * .3, r), (h * .55, r * .99), (h * .86, r * .95), (h, r * .84), (h * .95, r * .70), (h * .62, r * .60)], c, (1, 0, 0), 40, mat)
    parts = [lathe(name + 'rim', [(-h * .62, r * .61), (-h * .7, r * .56), (-h * .35, r * .5), (-h * .3, r * .2), (-h * .8, r * .17), (-h * .8, 0)], c, (1, 0, 0), 32, 'metal'),
             lathe(name + 'rim2', [(h * .62, r * .61), (h * .7, r * .56), (h * .35, r * .5), (h * .3, r * .2), (h * .8, r * .17), (h * .8, 0)], c, (1, 0, 0), 32, 'metal')]
    for i in range(8):
        a = math.pi * i / 4
        for d in (-1, 1): parts.append(tube('b', (c[0] + d * h * .25, c[1] + r * .36 * math.cos(a), c[2] + r * .36 * math.sin(a)), (c[0] + d * h * .42, c[1] + r * .36 * math.cos(a), c[2] + r * .36 * math.sin(a)), r * .05, n=6))
    return t, parts

def apply(o, kind, other, op='DIFFERENCE'):
    m = o.modifiers.new('b', 'BOOLEAN'); m.object = other; m.operation = op; m.solver = 'EXACT'
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
def cut(o, *cutters, keep=False, op='DIFFERENCE'):
    for c in cutters:
        apply(o, 'b', c, op)
        if not keep: bpy.data.objects.remove(c)
    clean(o); return o

def copy(o, name):
    n = o.copy(); n.data = o.data.copy(); n.name = name; bpy.context.scene.collection.objects.link(n); return n

def skinpatch(src, name, poly, zside, thick=.025, grow=0., axis=2):
    """The piece of `src`'s skin over the outline `poly` (x, y), as a door of its own. zside -1: the underside."""
    bm = bmesh.new(); bm.from_mesh(src.data); P = [Vector((*p, 0)) for p in poly]; c = sum(P, Vector()) / len(P)
    for a, b in zip(P, P[1:] + P[:1]):
        nrm = Vector((b.y - a.y, a.x - b.x, 0)).normalized()
        if nrm.dot(c - a) > 0: nrm = -nrm
        g = bm.verts[:] + bm.edges[:] + bm.faces[:]; bmesh.ops.bisect_plane(bm, geom=g, plane_co=a - nrm * grow, plane_no=nrm, clear_outer=True)
    bm.normal_update(); dead = [f for f in bm.faces if f.normal.z * zside < .05]; bmesh.ops.delete(bm, geom=dead, context='FACES')
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o['mat'] = src['mat']
    if not len(me.polygons): raise SystemExit('empty door ' + name)
    m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = thick; m.offset = -1; bpy.context.view_layer.update()
    o.data = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); clean(o); return o

def prism(name, poly, z0, z1, mat='bay'):
    n = len(poly); V = [(*p, z0) for p in poly] + [(*p, z1) for p in poly]
    return obj(name, V, [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat=mat)

def bay(body, poly, z0, z1, name):
    """Cuts a wheel well and lines it with walls."""
    cut(body, prism('c', poly, z0 - 2, z1)); w = prism(name, [(p[0], p[1]) for p in poly], z0, z1, 'bay'); flip(w); bm = bmesh.new(); bm.from_mesh(w.data)
    bm.normal_update(); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z > .5 and f.calc_center_median().z < (z0 + z1) / 2], context='FACES'); bm.to_mesh(w.data); bm.free(); return w

def join(name, objs, mat=None):
    """One object out of several; each keeps its material as a slot."""
    first = objs[0]; bm = bmesh.new(); lay = bm.faces.layers.int.new('kind')
    for o in objs:
        k = MATS.index(mat or (o['mat'] if o['mat'] in MATS else 'skin')); n0 = len(bm.faces); me = o.data.copy(); me.transform(first.matrix_world.inverted() @ o.matrix_world)
        sm = {e.key: e.use_edge_sharp for e in me.edges}; bm.from_mesh(me); bm.faces.ensure_lookup_table()
        keep = me.attributes.get('kind')
        for i, f in enumerate(bm.faces[n0:]): f[lay] = k if not keep else keep.data[i].value
        bpy.data.meshes.remove(me)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); M = first.matrix_world.copy()
    for o in objs: bpy.data.objects.remove(o)
    n = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(n); n.matrix_world = M; n['mat'] = 'mixed'; return n

MATS = ['skin', 'metal', 'dark', 'bay', 'tyre', 'hot', 'glass', 'chrome', 'white', 'lampR', 'lampG', 'lampW', 'seat', 'nose', 'rub', 'cad', 'red', 'stl', 'ti', 'yel', 'lampS']

def child(o, parent):
    w = o.matrix_world.copy(); o.parent = parent; o.matrix_parent_inverse = Matrix.Identity(4); bpy.context.view_layer.update(); o.matrix_basis = parent.matrix_world.inverted() @ w; bpy.context.view_layer.update()

def empty(name, p):
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o); o.matrix_world = Matrix.Translation(Vector(p)); return o

COL = dict(skin=(.28, .30, .32), metal=(.55, .55, .56), dark=(.05, .05, .055), bay=(.75, .76, .74), tyre=(.03, .03, .03), hot=(.2, .18, .17), glass=(.3, .35, .4), chrome=(.8, .8, .82), white=(.8, .8, .8), lampR=(1, .05, .03), lampG=(.03, 1, .3), lampW=(1, 1, 1), seat=(.1, .12, .08), nose=(.2, .22, .24), rub=(.03, .03, .03), cad=(.5, .38, .14), red=(.5, .03, .02), stl=(.16, .15, .15), ti=(.3, .28, .27), yel=(.7, .45, .03), lampS=(1, .1, .05))

def preview(path, views, size=(900, 560), samples=12):
    """Quick pictures for checking by eye."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = size
    ms = {}
    for k, c in COL.items():
        m = ms[k] = bpy.data.materials.new('p_' + k); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = .45 if k != 'glass' else .05; b.inputs['Metallic'].default_value = 1. if k in ('metal', 'chrome') else 0.
        if k == 'glass': b.inputs['Alpha'].default_value = .35
    for o in sc.objects:
        if o.type != 'MESH': continue
        o.data.materials.clear(); a = o.data.attributes.get('kind')
        if a:
            for k in MATS: o.data.materials.append(ms[k])
            v = np.zeros(len(o.data.polygons), np.int32); a.data.foreach_get('value', v); o.data.polygons.foreach_set('material_index', v)
        else: o.data.materials.append(ms[o['mat']])
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.75, .82, .95, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (.7, .3, .5); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.clip_end = 500
    from PIL import Image
    ims = []
    for v in views:
        at = Vector(v.get('at', (0, -1, 0))); d = Vector(v['dir']).normalized(); cam.data.type = 'ORTHO' if 'ortho' in v else 'PERSP'
        if 'ortho' in v: cam.data.ortho_scale = v['ortho']
        else: cam.data.lens = v.get('lens', 50)
        cam.location = at + d * v.get('dist', 40); cam.rotation_euler = (-d).to_track_quat('-Z', 'Y' if abs(d.z) < .99 else 'X').to_euler()
        sc.render.filepath = '/tmp/_v.png'; bpy.ops.render.render(write_still=True); ims.append(Image.open('/tmp/_v.png').convert('RGB').copy())
    c = 2; W, H = size; S = Image.new('RGB', (W * c, H * ((len(ims) + 1) // c)))
    for i, m in enumerate(ims): S.paste(m, (i % c * W, i // c * H))
    S.save(path)

def planepatch(src, name, planes, thick=0., up=True, mat=None):
    """The piece of `src`'s surface on the inner side of all planes (point, outward normal)."""
    bm = bmesh.new(); bm.from_mesh(src.data)
    for p, n in planes: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=p, plane_no=Vector(n).normalized(), clear_outer=True)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o['mat'] = mat or src['mat']
    if thick:
        m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = thick; m.offset = -1; bpy.context.view_layer.update()
        o.data = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear()
    clean(o); return o

def sideprism(name, yz, x0, x1, mat='dark'):
    n = len(yz); V = [(x0, *p) for p in yz] + [(x1, *p) for p in yz]
    return obj(name, V, [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat=mat)

def strut(name, pieces):
    return join(name, pieces)
