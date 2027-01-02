"""The people of v2, out of real body shapes (folk_base.py): crew chief, men of the airfield, pilots. Each becomes one mesh with one set of pictures (colour, occlusion/roughness/metal, normal) and weights for a few bones whose own axes stand straight. Usage: folk.py chief|man|pilot [size]"""
import sys, os, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from folk_base import *
import bpy, bmesh, struct
from PIL import Image
from mathutils import Matrix, Vector
rnd = np.random.default_rng(3)
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'people.py')).read().split('def pilot(')[0]; HERE = os.path.dirname(os.path.abspath(__file__)); exec(src.replace('os.path.abspath(__file__)', "HERE+'/x'"))
OUT = os.environ.get('OUT', '/tmp/folk'); os.makedirs(OUT, exist_ok=True); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
ROUGH = dict(steel=.35, visor=.08, helmet=.35, black=.45, cup=.35, boot=.45, mask=.6, hivis=.75, strip=.3, glove=.7, grey=.4)
BONES = {'pelvis': ('pelvis',), 'belly': ('spine_01',), 'chest': ('spine_02', 'spine_03'), 'neck': ('neck_01',), 'head': ('head',)}
for a, s in (('l', 'L'), ('r', 'R')):
    BONES |= {'clav' + s: ('clavicle_' + a,), 'upper' + s: ('upperarm_' + a,), 'fore' + s: ('lowerarm_' + a,), 'hand' + s: ('hand_' + a,), 'fist' + s: tuple(f'{f}_01_{a}' for f in ('index', 'middle', 'ring', 'pinky')), 'tips' + s: tuple(f'{f}_0{i}_{a}' for f in ('index', 'middle', 'ring', 'pinky') for i in (2, 3)), 'thumb' + s: tuple(f'thumb_0{i}_{a}' for i in (1, 2, 3)), 'thigh' + s: ('thigh_' + a,), 'shin' + s: ('calf_' + a,), 'foot' + s: ('foot_' + a,), 'toes' + s: ('ball_' + a,)}
UP = {'pelvis': '', 'belly': 'pelvis', 'chest': 'belly', 'neck': 'chest', 'head': 'neck'}
for s in 'LR': UP |= {'clav' + s: 'chest', 'upper' + s: 'clav' + s, 'fore' + s: 'upper' + s, 'hand' + s: 'fore' + s, 'fist' + s: 'hand' + s, 'tips' + s: 'fist' + s, 'thumb' + s: 'hand' + s, 'thigh' + s: 'pelvis', 'shin' + s: 'thigh' + s, 'foot' + s: 'shin' + s, 'toes' + s: 'foot' + s}
NAMES = list(BONES)
def lin(c): return tuple(c) + (1,)
def mat(name, img=None, col=(1, 1, 1), nrm=None, rough=.8, metal=0., hue=None, alpha=False, paint=None, tint=None, folds=None):
    """Picture from the source, tinted towards `hue` by its own light and dark; `paint` adds nodes."""
    m = bpy.data.materials.new(name); m.use_nodes = True; N = m.node_tree; L = N.links; B = N.nodes['Principled BSDF']; B.inputs['Roughness'].default_value = rough; B.inputs['Metallic'].default_value = metal; c = None
    if img:
        t = N.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img, check_existing=True); u = N.nodes.new('ShaderNodeUVMap'); u.uv_map = 'src'; L.new(u.outputs[0], t.inputs[0]); c = t.outputs[0]
        if alpha: m['alpha'] = 1; m['tex'] = t.name
        if hue:
            b = N.nodes.new('ShaderNodeRGBToBW'); L.new(c, b.inputs[0]); w_ = b; q = N.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = hue[1]; q.inputs[2].default_value = hue[2]; L.new(b.outputs[0], q.inputs[0]); x = N.nodes.new('ShaderNodeVectorMath'); x.operation = 'SCALE'; x.inputs[0].default_value = hue[0]; L.new(q.outputs[0], x.inputs[3]); c = x.outputs[0]
    else: r = N.nodes.new('ShaderNodeRGB'); r.outputs[0].default_value = lin(col); c = r.outputs[0]
    # wear: faint dirt in large soft patches
    g = N.nodes.new('ShaderNodeTexCoord'); n = N.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 9; n.inputs['Detail'].default_value = 6; L.new(g.outputs['Object'], n.inputs['Vector']); r = N.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; r.inputs[3].default_value = .84; r.inputs[4].default_value = 1.08; L.new(n.outputs[0], r.inputs[0]); k = N.nodes.new('ShaderNodeVectorMath'); k.operation = 'SCALE'; L.new(c, k.inputs[0]); L.new(r.outputs[0], k.inputs[3]); c = k.outputs[0]
    if tint: x = N.nodes.new('ShaderNodeVectorMath'); x.operation = 'MULTIPLY'; L.new(c, x.inputs[0]); x.inputs[1].default_value = tint; c = x.outputs[0]
    if paint: c = paint(N, c, g)
    L.new(c, B.inputs['Base Color'])
    if nrm: q = N.nodes.new('ShaderNodeTexImage'); q.image = bpy.data.images.load(nrm, check_existing=True); q.image.colorspace_settings.name = 'Non-Color'; u = N.nodes.new('ShaderNodeUVMap'); u.uv_map = 'src'; L.new(u.outputs[0], q.inputs[0]); z = N.nodes.new('ShaderNodeNormalMap'); z.uv_map = 'src'; z.inputs[0].default_value = 1.3; L.new(q.outputs[0], z.inputs[1]); L.new(z.outputs[0], B.inputs['Normal'])
    if folds: # soft creases the source does not have: (how deep in metres, how many to the metre)
        w = N.nodes.new('ShaderNodeTexNoise'); w.inputs['Scale'].default_value = folds[1]; w.inputs['Detail'].default_value = 2.5; w.inputs['Distortion'].default_value = 1.2; e = N.nodes.new('ShaderNodeMapping'); e.inputs['Scale'].default_value = (1, 1, folds[2]); L.new(g.outputs['Object'], e.inputs[0]); L.new(e.outputs[0], w.inputs['Vector']); h = N.nodes.new('ShaderNodeBump'); h.inputs['Strength'].default_value = 1; h.inputs['Distance'].default_value = folds[0]; L.new(w.outputs[0], h.inputs['Height']); old = B.inputs['Normal'].links
        if old: L.new(old[0].from_socket, h.inputs['Normal'])
        L.new(h.outputs[0], B.inputs['Normal'])
    return m
def obj(n, m, material, size=1.):
    """size: how much picture it gets for its area."""
    me = bpy.data.meshes.new(n); me.from_pydata(m.v.tolist(), [], [[i for i, _ in f] for f in m.F]); u = me.uv_layers.new(name='src'); k = 0
    for f in m.F:
        for _, t in f: u.data[k].uv = m.uv[t]; k += 1
    o = bpy.data.objects.new(n, me); sc.collection.objects.link(o); me.materials.append(material); dress(o, m.W, size); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return o
def dress(o, W, size):
    for b in NAMES: o.vertex_groups.new(name=b)
    K = np.stack([W[:, [ORDER.index(x) for x in BONES[b]]].sum(1) for b in NAMES], 1); K[:, 0] += 1 - K.sum(1)
    for j, b in enumerate(NAMES):
        for i in np.nonzero(K[:, j] > .004)[0]: o.vertex_groups[b].add([int(i)], float(K[i, j]), 'REPLACE')
    o['size'] = size
def gear(o, bone, size=.8, rough=None, W=None):
    """A part made by the old tools, hung on one bone."""
    n = o['mat']; m = bpy.data.materials.get('g_' + n) or mat('g_' + n, col=C[n], rough=ROUGH.get(n, .75), metal=METAL.get(n, 0) if n != 'visor' else 0); o.data.materials.clear(); o.data.materials.append(m)
    for p in o.data.polygons: p.material_index = 0; p.use_smooth = True
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=.01); bpy.ops.object.mode_set(mode='OBJECT'); o.data.uv_layers[0].name = 'src'
    K = np.zeros((len(o.data.vertices), len(ORDER)))
    if isinstance(bone, str): K[:, ORDER.index(BONES[bone][0])] = 1
    else: K = bone([v.co for v in o.data.vertices])
    dress(o, K, size); return o
def cut(m, h):
    """The part of m where the height h of its corners is above nought; new corners where the edge runs through a face."""
    h = np.where(np.abs(h) < .001, np.where(h > 0, .001, -.001), h); v, W, uv, F, at, tx = list(m.v), list(m.W), list(map(tuple, m.uv)), [], {}, {}
    for f in m.F:
        g = []
        for (a, s), (b, t) in zip(f, f[1:] + f[:1]):
            if h[a] > 0: g.append((a, s))
            if (h[a] > 0) != (h[b] > 0):
                k = h[a] / (h[a] - h[b]); e = (min(a, b), max(a, b))
                if e not in at: at[e] = len(v); v.append(m.v[a] * (1 - k) + m.v[b] * k); W.append(m.W[a] * (1 - k) + m.W[b] * k)
                c = (min(s, t), max(s, t))
                if c not in tx: tx[c] = len(uv); uv.append(tuple(np.asarray(m.uv[s]) * (1 - k) + np.asarray(m.uv[t]) * k))
                g.append((at[e], tx[c]))
        if len(g) > 2: F.append(g)
    return Mesh(np.array(v), np.array(uv), F, np.array(W))
def shell(m, keep, lift, iters=3):
    """Cloth over cloth: the part of m where `keep` is above nought, cut straight through the faces, pushed out and smoothed."""
    q = cut(m, keep); top = list(range(len(q.v))) # crumbs cut off beside it go
    def root(a):
        while top[a] != a: top[a] = top[top[a]]; a = top[a]
        return a
    for f in q.F:
        for a, _ in f[1:]: top[root(a)] = root(f[0][0])
    of = [root(f[0][0]) for f in q.F]; n_ = {k: of.count(k) for k in set(of)}; q.F = [f for f, k in zip(q.F, of) if n_[k] > 60]; q = q.tight() or q; n = np.zeros_like(q.v); nb = [set() for _ in q.v]; ed = {}
    for f in q.F:
        i = [a for a, _ in f]; c = np.cross(q.v[i[1]] - q.v[i[0]], q.v[i[2]] - q.v[i[0]])
        for a, b in zip(i, i[1:] + i[:1]): n[a] += c; nb[a].add(b); nb[b].add(a); k = (min(a, b), max(a, b)); ed[k] = ed.get(k, 0) + 1
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; v = q.v + n * lift; rim = {i for k, c in ed.items() if c == 1 for i in k}; rn = {i: [j for j in nb[i] if j in rim and ed.get((min(i, j), max(i, j))) == 1] for i in rim}
    for _ in range(iters):
        w = v.copy()
        for i, s in enumerate(nb):
            s = rn[i] if i in rim else s
            if s: w[i] = .5 * v[i] + .5 * np.mean([v[j] for j in s], 0)
        v = w + n * np.clip(lift * .75 - ((w - q.v) * n).sum(1), 0, None)[:, None] # never into the cloth below
    q.loops = []; left = set(rim) # its edges one after another, evened out, for the tape sewn round them
    while left:
        a = left.pop(); l = [a]
        while True:
            b = next((j for j in rn[l[-1]] if j in left), None)
            if b is None: break
            left.remove(b); l.append(b)
        if len(l) < 12: continue
        t = v[l].copy(); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[t, t[:1]], axis=0), axis=1))]; k = max(12, int(d[-1] / .016)); u = np.linspace(0, d[-1], k, endpoint=False); t = np.stack([np.interp(u, d, np.r_[t[:, c], t[:1, c]]) for c in range(3)], 1)
        for _ in range(6): t = .5 * t + .25 * (np.roll(t, 1, 0) + np.roll(t, -1, 0))
        q.loops.append(t)
    # hem: a second row folded in
    e = len(v); rim = sorted(rim); at = {a: e + k for k, a in enumerate(rim)}; q.v = np.concatenate([v, v[rim] - n[rim] * lift * 1.1]); q.W = np.concatenate([q.W, q.W[rim]]); d = {a: t for f in q.F for a, t in f}; G = []
    for f in q.F:
        i = [a for a, _ in f]
        for a, b in zip(i, i[1:] + i[:1]):
            if ed[(min(a, b), max(a, b))] == 1: G.append([(b, d[b]), (a, d[a]), (at[a], d[a]), (at[b], d[b])])
    q.F += G; q.n = n; return q
def stand(b, arms=.13):
    """Arms hang, feet under the hips, fingers half bent: the pose the mesh rests in."""
    R = {}
    for a, s in (('l', -1), ('r', 1)):
        d = lambda x, y: b.J[y] - b.J[x]; c = turn((0, 1, 0), s * .10); up = between(c @ d('upperarm_' + a, 'lowerarm_' + a), np.array([s * arms, -.03, -1])); R['clavicle_' + a] = c; R['upperarm_' + a] = up; g = up @ c; f = between(g @ d('lowerarm_' + a, 'hand_' + a), np.array([s * .05, .20, -1])); R['lowerarm_' + a] = f; g = turn((0, .2, -1), -s * .12) @ f @ g; h = between(g @ d('hand_' + a, 'middle_01_' + a), np.array([-s * .02, .16, -1])); R['hand_' + a] = turn((0, 0, 1), s * .1) @ h
        for i, n in enumerate(('index', 'middle', 'ring', 'pinky')):
            for j, k in ((1, .28), (2, .42), (3, .3)): R[f'{n}_0{j}_{a}'] = turn((-.15, 1, 0) if s < 0 else (-.15, -1, 0), -(k + .07 * i)) 
        t = between(d('thigh_' + a, 'calf_' + a), np.array([s * .035, .01, -1])); R['thigh_' + a] = t; q = between(t @ d('calf_' + a, 'foot_' + a), np.array([s * .03, -.05, -1])); R['calf_' + a] = q; R['foot_' + a] = np.linalg.inv(q @ t) @ np.eye(3) if False else turn((0, 0, 1), -s * .10) @ np.linalg.inv(q @ t)
    return R
def finish(name, parts, J, size):
    """One mesh, one atlas: bakes the pictures, thins it, writes the glb."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True); u = o.data.uv_layers.new(name='atlas'); a = np.empty(len(o.data.loops) * 2, 'f4'); o.data.uv_layers['src'].data.foreach_get('uv', a); k = o.get('size', 1.); u.data.foreach_set('uv', a)
        # real size of its picture: metres to atlas units, then by what it is worth
        t = a.reshape(-1, 2); A3 = A2 = 0.
        for p in o.data.polygons: i = list(p.loop_indices); A3 += p.area; q = t[i]; A2 += abs(sum(q[j][0] * q[(j + 1) % len(i)][1] - q[(j + 1) % len(i)][0] * q[j][1] for j in range(len(i)))) / 2
        u.data.foreach_set('uv', (t * math.sqrt(A3 / max(A2, 1e-9)) * k * .25).ravel()); o.data.uv_layers.active = u; u.active_render = True
    bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = name; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin=.0025, margin_method='ADD', shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); print('packed', len(o.data.polygons))
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.bake.margin = 14; I = {}
    def bake(kind, samples, n=size, before=None, **kw):
        im = bpy.data.images.new(f'{name}-{kind}', n, n, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; N_ = []
        for m in o.data.materials: N = m.node_tree; t = N.nodes.new('ShaderNodeTexImage'); t.image = im; N.nodes.active = t; N_.append((N, t))
        sc.cycles.samples = samples; u = before() if before else None; bpy.ops.object.bake(type=kw.pop('type'), use_clear=True, **kw)
        if u: u()
        for N, t in N_: N.nodes.remove(t)
        a = np.empty(n * n * 4, 'f4'); im.pixels.foreach_get(a); return a.reshape(n, n, 4)[::-1, :, :3].copy()
    def emit(get):
        def go():
            back = []
            for m in o.data.materials:
                N = m.node_tree; L = N.links; out = [x for x in N.nodes if x.type == 'OUTPUT_MATERIAL'][0]; B = N.nodes['Principled BSDF']; e = N.nodes.new('ShaderNodeEmission'); v = get(m, N, B)
                if isinstance(v, float): e.inputs[0].default_value = (v, v, v, 1)
                else: L.new(v, e.inputs[0])
                L.new(e.outputs[0], out.inputs[0]); back.append((L, B, out, N, e))
            def un():
                for L, B, out, N, e in back: L.new(B.outputs[0], out.inputs[0]); N.nodes.remove(e)
            return un
        return go
    col = bake('c', 1, type='EMIT', before=emit(lambda m, N, B: B.inputs['Base Color'].links[0].from_socket)); alpha = bake('a', 1, type='EMIT', before=emit(lambda m, N, B: N.nodes[m['tex']].outputs[1] if m.get('alpha') else 1.))[..., 0]; rough = bake('r', 1, type='EMIT', before=emit(lambda m, N, B: float(B.inputs['Roughness'].default_value)))[..., 0]; met = bake('m', 1, type='EMIT', before=emit(lambda m, N, B: float(B.inputs['Metallic'].default_value)))[..., 0]; print('colour')
    nrm = bake('n', 1, type='NORMAL', normal_space='TANGENT'); 
    def bare():
        """Hair is thin cards with holes: to the light in the folds it would be a board before the face."""
        back = []
        for m in o.data.materials:
            if not m.get('alpha'): continue
            N = m.node_tree; out = [x for x in N.nodes if x.type == 'OUTPUT_MATERIAL'][0]; was = out.inputs[0].links[0].from_socket; t = N.nodes.new('ShaderNodeBsdfTransparent'); N.links.new(t.outputs[0], out.inputs[0]); back.append((N, out, was, t))
        def un():
            for N, out, was, t in back: N.links.new(was, out.inputs[0]); N.nodes.remove(t)
        return un
    ao = bake('o', 48, n=size // 2, type='AO', before=bare)[..., 0]; ao = np.asarray(Image.fromarray(ao).resize((size, size), 2)); print('light')
    srgb = lambda x: np.where(x <= .0031308, 12.92 * x, 1.055 * np.clip(x, 0, None) ** (1 / 2.4) - .055); px = lambda a: (np.clip(a, 0, 1) * 255 + .5).astype('u1')
    folds = np.clip(.72 + .28 * np.clip(ao * 1.15, 0, 1), 0, 1); Image.fromarray(np.dstack([px(srgb(col * folds[..., None])), px(alpha)])).save(f'{OUT}/{name}-c.webp', quality=88, alpha_quality=80, method=6); rough = np.clip(rough + .05 * (1 - ao), 0, 1); Image.fromarray(px(np.dstack([ao, rough, met]))).resize((size // 2, size // 2), 3).save(f'{OUT}/{name}-r.webp', quality=82, method=6); Image.fromarray(px(nrm)).save(f'{OUT}/{name}-n.webp', quality=84, method=6)
    print({k: os.path.getsize(f'{OUT}/{name}-{k}.webp') // 1024 for k in 'crn'}); o.data.uv_layers.remove(o.data.uv_layers['src'])
    write(f'{OUT}/{name}.glb', o, J)
def write(f, o, J):
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=True, depsgraph=bpy.context.evaluated_depsgraph_get()); me.calc_loop_triangles(); uv = me.uv_layers['atlas'].data; n = me.corner_normals; seen = {}; P, N, U, JN, WT_, I = [], [], [], [], [], []
    G = []
    for v in me.vertices: g = sorted(((e.weight, e.group) for e in v.groups), reverse=True)[:4]; s = sum(w for w, _ in g) or 1; g = [(w / s, k) for w, k in g] + [(0, 0)] * (4 - len(g)); G.append(g)
    for t in me.loop_triangles:
        for l in t.loops:
            i = me.loops[l].vertex_index; c = me.vertices[i].co; no = n[l].vector; w = uv[l].uv; k = (i, round(w[0], 4), round(w[1], 4), round(no[0], 1), round(no[1], 1), round(no[2], 1)); j = seen.get(k)
            if j is None: j = seen[k] = len(P); P.append((c[0], c[2], -c[1])); N.append((no[0], no[2], -no[1])); U.append((w[0], 1 - w[1])); JN.append([e[1] for e in G[i]]); WT_.append([e[0] for e in G[i]])
            I.append(j)
    arr = [(np.array(P, 'f4'), 'VEC3', 5126), (np.array(N, 'f4'), 'VEC3', 5126), (np.array(U, 'f4'), 'VEC2', 5126), (np.array(JN, 'u1'), 'VEC4', 5121), (np.array(WT_, 'f4'), 'VEC4', 5126), (np.array(I, 'u4'), 'SCALAR', 5125)]; at = {b: np.array([J[b][0], J[b][2], -J[b][1]]) for b in NAMES}; IB = np.tile(np.eye(4, dtype='f4'), (len(NAMES), 1, 1))
    for i, b in enumerate(NAMES): IB[i, 3, :3] = -at[b]
    arr.append((IB.reshape(-1, 16), 'MAT4', 5126)); blob = b''; views, acc = [], []
    for k, (a, t, c) in enumerate(arr): d = a.tobytes(); d += b'\0' * (-len(d) % 4); views.append(dict(buffer=0, byteOffset=len(blob), byteLength=len(d), **({'target': 34963 if t == 'SCALAR' else 34962} if k < 6 else {}))); blob += d; acc.append(dict(bufferView=k, componentType=c, count=len(a), type=t, **({'min': a.min(0).tolist(), 'max': a.max(0).tolist()} if k == 0 else {})))
    nodes = [dict(name=b, translation=(at[b] - (at[UP[b]] if UP[b] else 0)).tolist(), **({'children': [NAMES.index(x) for x in NAMES if UP[x] == b]} if any(UP[x] == b for x in NAMES) else {})) for b in NAMES] + [dict(name=o.name.split('.')[0], mesh=0, skin=0)]
    js = json.dumps(dict(asset=dict(version='2.0'), scene=0, scenes=[dict(nodes=[0, len(NAMES)])], nodes=nodes, meshes=[dict(primitives=[dict(attributes=dict(POSITION=0, NORMAL=1, TEXCOORD_0=2, JOINTS_0=3, WEIGHTS_0=4), indices=5)])], skins=[dict(joints=list(range(len(NAMES))), inverseBindMatrices=6)], accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(blob))])).encode(); js += b' ' * (-len(js) % 4)
    open(f, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + blob); print(f, len(I) // 3, 'faces', len(P), 'corners', os.path.getsize(f) // 1024, 'KB')
src_cyl=None
def look(name, views, res=(520, 800)):
    """Pictures of what is in the scene, by day."""
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.6, .7, .9, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .6; l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = 3; l.rotation_euler = (.7, .3, 2.6); sc.collection.objects.link(l); bpy.ops.mesh.primitive_plane_add(size=20); g = bpy.context.object; sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.cycles.use_denoising = False; sc.view_settings.view_transform = 'AgX'
    for m in bpy.data.materials:
        if m.get('alpha') and m.use_nodes: N = m.node_tree; N.links.new(N.nodes[m['tex']].outputs[1], N.nodes['Principled BSDF'].inputs['Alpha'])
    for i, (p, q, f) in enumerate(views): c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); c.data.angle = math.radians(f); c.location = p; c.rotation_euler = (Vector(q) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(c); sc.camera = c; sc.render.resolution_x, sc.render.resolution_y = res; sc.render.filepath = f'/tmp/{name}{i}.png'; bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(l); bpy.data.objects.remove(g)
tex = lambda m, *s: next((f for p in s for f in sorted(glob.glob(m.dir + '/*' + p))), None)
skinpic = lambda n: glob.glob(f'{D}/skins/{n}/textures/*.png')[0]
MAN = {'macrodetails/caucasian-male-young': .45, 'macrodetails/asian-male-young': .55, 'macrodetails/universal-male-young-averagemuscle-averageweight': 1., 'macrodetails/height/male-young-averagemuscle-averageweight-maxheight': .06}
def person(kind):
    b = Body(MAN); suit = b.wear('clothes', 'male_casualsuit01'); shoe = b.wear('clothes', 'shoes01'); hair = b.wear('hair', 'short04'); eye = b.wear('eyes', 'Low-Poly'); brow = b.wear('eyebrows', 'eyebrow001'); skin = b.skin([suit.hide, shoe.hide]).tight(); R = stand(b); parts = []
    un = lambda f: np.mean([suit.uv[t] for _, t in f], 0); suit.F = [f for f in suit.F if not ((un(f)[0] < .31 and un(f)[1] > .69) or (un(f)[0] > .7 and un(f)[1] > .8))]; suit.tight() # the shoes sewn to these clothes
    for m in (suit, shoe, hair, eye, brow, skin): J0 = b.bend(m, R)
    shoe.F = [f for f in shoe.F if min(shoe.v[i][2] for i, _ in f) < shoe.v[:, 2].min() + .135]; shoe.tight()
    low = shoe.v[:, 2].min(); J = {}
    for m in (suit, shoe, hair, eye, brow, skin): m.v[:, 2] -= low
    for n in NAMES: J[n] = np.mean([J0[x] for x in BONES[n][:4 if n[:4] in ('fist', 'tips') else 1]], 0) - [0, 0, low]
    print('tall', skin.v[:, 2].max(), {k: v.round(3).tolist() for k, v in J.items()}); return b, suit, shoe, hair, eye, brow, skin, J
if __name__ == '__main__':
    kind = sys.argv[1]; size = int(sys.argv[2]) if len(sys.argv) > 2 else 2048
    b, suit, shoe, hair, eye, brow, skin, J = person(kind)
    cloth = {'chief': ((.055, .075, .13), 3.2, .25), 'man': ((.085, .095, .05), 3.2, .3), 'pilot': ((.10, .115, .065), 3.0, .35)}[kind]
    parts = [obj('suit', suit, mat('suit', tex(suit, 'diffuse.png'), nrm=tex(suit, 'normal.png'), rough=.88, hue=cloth, folds=(.006, 13, .6)), 1.), obj('shoe', shoe, mat('shoe', tex(shoe, 'diffuse.png'), nrm=tex(shoe, 'normal.png'), rough=.5, hue=((.035, .032, .03), 1.6, .3)), .8), obj('eye', eye, mat('eye', glob.glob(eye.dir + '/brown*')[0], rough=.12, alpha=True), 1.6), obj('brow', brow, mat('brow', tex(brow, '.png'), rough=.7, alpha=True), 1.6)]
    E_ = eye.v.mean(0); head = skin.W[:, ORDER.index('head')] > .8; top = skin.v[head][:, 2].max(); ear = skin.v[head & (abs(skin.v[:, 2] - E_[2] + .02) < .02)]; ex = np.abs(ear[:, 0]).max(); ey = ear[np.abs(ear[:, 0]) > ex - .004][:, 1].mean(); face = skin.v[head & (abs(skin.v[:, 2] - E_[2]) < .006) & (abs(skin.v[:, 0]) < .01)][:, 1].max(); print('eye', E_, 'top', top, 'ear', ex, ey, 'face', face)
    def scalp(N, c, g):
        """Short hair seen through at its edge: dark skin below it, with a soft border."""
        q = N.nodes.new('ShaderNodeSeparateXYZ'); N.links.new(g.outputs['Object'], q.inputs[0]); r = []
        for out, a, b_ in ((1, ey - .002, ey - .022), (2, E_[2] - .060, E_[2] - .040)): m = N.nodes.new('ShaderNodeMapRange'); [setattr(m.inputs[i], 'default_value', float(x)) for i, x in ((1, a), (2, b_))]; N.links.new(q.outputs[out], m.inputs[0]); r.append(m.outputs[0])
        m = N.nodes.new('ShaderNodeMath'); m.operation = 'MULTIPLY'; N.links.new(r[0], m.inputs[0]); N.links.new(r[1], m.inputs[1]); x = N.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; N.links.new(m.outputs[0], x.inputs[0]); N.links.new(c, x.inputs[6]); x.inputs[7].default_value = (.022, .017, .014, 1); return x.outputs[2]
    def nodes(N):
        def M(op, *i):
            n = N.nodes.new('ShaderNodeMath'); n.operation = op
            for j, x in enumerate(i): N.links.new(x, n.inputs[j]) if not isinstance(x, (int, float, np.floating)) else setattr(n.inputs[j], 'default_value', float(x))
            return n.outputs[0]
        def ramp(v, a, b_): m = N.nodes.new('ShaderNodeMapRange'); m.interpolation_type = 'SMOOTHSTEP'; m.inputs[1].default_value = float(a); m.inputs[2].default_value = float(b_); N.links.new(v, m.inputs[0]); return m.outputs[0]
        def noise(g, k, d=3): n = N.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = k; n.inputs['Detail'].default_value = d; N.links.new(g.outputs['Object'], n.inputs['Vector']); return n.outputs[0]
        def times(c, k, col): x = N.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; N.links.new(k, x.inputs[0]); N.links.new(c, x.inputs[6]); x.inputs[7].default_value = (*col, 1); return x.outputs[2]
        return M, ramp, noise, times
    def living(N, c, g):
        """Skin of someone who works outdoors: blood in nose, cheeks and ears, a day's beard, blotches, darker lids and neck. By judgement."""
        M, ramp, noise, times = nodes(N); q = N.nodes.new('ShaderNodeSeparateXYZ'); N.links.new(g.outputs['Object'], q.inputs[0]); x, y, z = q.outputs; ax = M('ABSOLUTE', x); ez = E_[2]
        near = lambda px, py, pz, r_: M('SUBTRACT', 1., ramp(M('SQRT', M('ADD', M('ADD', M('POWER', M('SUBTRACT', ax, px), 2.), M('POWER', M('SUBTRACT', y, py), 2.)), M('POWER', M('SUBTRACT', z, pz), 2.))), r_ * .25, r_))
        red = M('MAXIMUM', M('MAXIMUM', near(0, face + .012, ez - .042, .030), M('MULTIPLY', near(.040, face - .018, ez - .042, .040), .8)), near(ex, ey, ez - .02, .035)); c = times(c, M('MULTIPLY', red, .75), (1.0, .76, .72))
        jaw = M('MULTIPLY', M('MULTIPLY', ramp(M('ADD', z, M('MULTIPLY', ax, -.45)), ez - .062, ez - .092), ramp(z, ez - .150, ez - .125)), ramp(y, ey + .004, ey + .030)); lips = M('SUBTRACT', 1., M('MULTIPLY', near(0, face + .008, ez - .077, .030), .85)); hair_ = ramp(noise(g, 1700, 1), .35, .65); c = times(c, M('MULTIPLY', M('MULTIPLY', jaw, lips), M('MULTIPLY_ADD', hair_, .26, .40)), (.44, .45, .50))
        c = times(c, M('MULTIPLY', ramp(noise(g, 70, 3), .38, .70), .22), (.84, .70, .64)); c = times(c, M('MULTIPLY', ramp(noise(g, 900, 2), .50, .75), .16), (.74, .62, .56)); c = times(c, M('MULTIPLY', ramp(z, ez - .130, ez - .165), .45), (.86, .74, .68)); return c if kind == 'pilot' else scalp(N, c, g)
    hands = skin.W[:, [ORDER.index(x) for x in ORDER if x[:4] in ('hand', 'inde', 'midd', 'ring', 'pink', 'thum')]].sum(1); hs = obj('skin', skin, mat('skin', skinpic('middleage_asian_male'), rough=.55, tint=(.73, .64, .57), paint=living), 1.9)
    if kind != 'man': # gloves
        hs.data.materials.append(mat('gloves', col=(.055, .055, .048), rough=.72)); [setattr(p, 'material_index', 1) for p in hs.data.polygons if all(hands[i] > .5 for i in p.vertices)]
    parts.append(hs)
    move = lambda o, d, k=(1, 1, 1): (o.data.transform(Matrix.Translation(Vector(d)) @ Matrix.Diagonal((*k, 1))), o)[1]
    if kind != 'pilot': # a cap: the crown follows the skull, the brim is stiff
        slope = lambda v: E_[2] + .044 + (v[:, 1] - face) * .25; crown = shell(skin, np.minimum(skin.W[:, ORDER.index('head')] - .8, skin.v[:, 2] - slope(skin.v)), .013, 9); crown.v[:, 2] += .004; cc = crown.v[:, :2].mean(0)
        def sewn(N, c, g):
            """Six panels with their seams, a button on top, a sweat band that is a little paler with salt."""
            M, ramp, noise, times = nodes(N); q = N.nodes.new('ShaderNodeSeparateXYZ'); N.links.new(g.outputs['Object'], q.inputs[0]); x, y, z = q.outputs; dx, dy = M('SUBTRACT', x, cc[0]), M('SUBTRACT', y, cc[1]); rr = M('SQRT', M('ADD', M('MULTIPLY', dx, dx), M('MULTIPLY', dy, dy))); a = M('ARCTAN2', dx, dy); d = M('MULTIPLY', M('ABSOLUTE', M('SUBTRACT', M('FRACT', M('ADD', M('DIVIDE', a, np.pi / 3), 6.5)), .5)), M('MULTIPLY', rr, np.pi / 3)); up_ = ramp(z, slope(np.array([[0, face, 0]]))[0] + .012, slope(np.array([[0, face, 0]]))[0] + .016)
            c = times(c, M('MULTIPLY', M('SUBTRACT', 1., ramp(d, .0006, .0020)), M('MULTIPLY', up_, .8)), (.35, .35, .35)); c = times(c, M('MULTIPLY', M('MULTIPLY', ramp(d, .0035, .0042), M('SUBTRACT', 1., ramp(d, .0050, .0057))), M('MULTIPLY', up_, .35)), (.55, .55, .55)); c = times(c, M('MULTIPLY', M('SUBTRACT', ramp(rr, .0075, .0085), ramp(rr, .0095, .0115)), .9), (.3, .3, .3)); return times(c, M('MULTIPLY', ramp(noise(g, 60, 5), .45, .68), .5), (.70, .70, .72))
        cm = mat('cap', col=cloth[0] if kind == 'man' else (.05, .065, .11), rough=.9, paint=sewn); parts.append(obj('cap', crown, cm, 1.1)); f = crown.v[np.abs(crown.v[:, 0]) < .02]; fy = f[f[:, 1] > ey][:, 1].max(); fz = f[f[:, 1] > fy - .004][:, 2].min() + .010
        u = np.linspace(-1, 1, 25); t = np.linspace(0, 1, 9); U_, T = np.meshgrid(u, t); rim = crown.v[(crown.v[:, 2] < slope(crown.v) + .016)]; side = lambda x: np.array([rim[np.argmin(np.abs(rim[:, 0] - a) - .4 * rim[:, 1])][1] for a in x]); x0 = .069 * u; y0 = fy - .007 - 6.2 * x0 ** 2 - 90 * x0 ** 4; X = x0 * (1 + .04 * T); Y = y0 + T * (.066 * np.sqrt(np.clip(1 - .997 * U_ ** 2, 0, 1))); Z = fz - .012 * T - 4.6 * X ** 2 * (.7 + T); P_ = np.stack([X, Y, Z], 2)[::-1]
        for l in (0, .004): o = sheet(P_, np.zeros(P_.shape[:2], bool), 'cover') if False else None
        m_ = bpy.data.meshes.new('brim'); h_, w_ = P_.shape[:2]; top_ = P_.reshape(-1, 3); q = [(a * w_ + c, a * w_ + c + 1, (a + 1) * w_ + c + 1, (a + 1) * w_ + c) for a in range(h_ - 1) for c in range(w_ - 1)]; m_.from_pydata(top_.tolist(), [], q); o = bpy.data.objects.new('brim', m_); sc.collection.objects.link(o); z = o.modifiers.new('s', 'SOLIDIFY'); z.thickness = .004; z.offset = 0; o['mat'] = 'cover'; bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.modifier_apply(modifier='s'); o = gear(o, 'head', 1.); o.data.materials[0] = cm; parts.append(o)
        bald = hair.v[:, 2] > slope(hair.v) + .024; hair.F = [f for f in hair.F if not any(bald[i] for i, _ in f)]; hair.tight()
    else: bald = None
    if kind != 'pilot': parts.append(obj('hair', hair, mat('hair', tex(hair, '.png'), rough=.6, alpha=True), 1.1))
    if kind == 'chief':
        arm = suit.W[:, [ORDER.index(x) for x in ORDER if x[:8] in ('upperarm', 'lowerarm')]].sum(1); z = suit.v[:, 2]; waist = J['pelvis'][2] - .03; neck = (np.hypot(suit.v[:, 0], suit.v[:, 1] + .01) < .088) & (z > J['neck'][2] - .075); v_ = (suit.v[:, 1] > .03) & (np.abs(suit.v[:, 0]) < .004 + np.clip(z - J['chest'][2] - .13, 0, 1) * .40)
        sx = np.abs(suit.v[:, 0]); rn = np.hypot(suit.v[:, 0], suit.v[:, 1] + .005) - .142; front = np.where(suit.v[:, 1] > .0, sx - .004 - np.clip(z - J['chest'][2] - .13, 0, 1) * .40, 1.); hang = (.42 - arm) * .12; vh = np.minimum.reduce([hang, z - waist, np.maximum(rn, J['neck'][2] - .10 - z), front]); vest = shell(suit, vh, .017, 9); inner = (vh > 0) & (arm < .06)
        for _ in range(2): bad = {i for f in suit.F if not all(inner[i] for i, _ in f) for i, _ in f}; inner[list(bad)] = False
        o = parts[0]; B_ = bmesh.new(); B_.from_mesh(o.data); B_.verts.ensure_lookup_table(); bmesh.ops.delete(B_, geom=[x for x in B_.verts if inner[x.index]], context='VERTS'); B_.to_mesh(o.data); B_.free(); zb = J['belly'][2]
        def strips(N, c, g):
            s_ = N.nodes.new('ShaderNodeSeparateXYZ'); N.links.new(g.outputs['Object'], s_.inputs[0]); M = lambda op, *i: (lambda n: (setattr(n, 'operation', op), [N.links.new(x, n.inputs[j]) if not isinstance(x, (int, float)) else setattr(n.inputs[j], 'default_value', x) for j, x in enumerate(i)], n.outputs[0])[2])(N.nodes.new('ShaderNodeMath')); band = lambda v, a, h: M('LESS_THAN', M('ABSOLUTE', M('SUBTRACT', v, a)), h); ax = M('ABSOLUTE', s_.outputs[0]); k = M('MAXIMUM', M('MAXIMUM', band(s_.outputs[2], zb + .02, .025), band(s_.outputs[2], zb + .145, .025)), M('MULTIPLY', band(ax, .132, .025), M('GREATER_THAN', s_.outputs[2], zb + .145))); x = N.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; N.links.new(k, x.inputs[0]); N.links.new(c, x.inputs[6]); x.inputs[7].default_value = (.46, .47, .47, 1); c = x.outputs[2]; _, ramp, noise, times = nodes(N)
            zip_ = M('MULTIPLY', M('LESS_THAN', ax, .0045), M('GREATER_THAN', s_.outputs[1], .03)); seam = lambda v, a: M('SUBTRACT', 1., ramp(M('ABSOLUTE', M('SUBTRACT', M('ABSOLUTE', M('SUBTRACT', v, a)), .0235)), .0006, .0018)); up_ = M('GREATER_THAN', s_.outputs[2], zb + .172); low = M('LESS_THAN', s_.outputs[2], zb + .172)
            c = times(c, M('MULTIPLY', M('MAXIMUM', M('MULTIPLY', M('MAXIMUM', seam(s_.outputs[2], zb + .02), seam(s_.outputs[2], zb + .145)), low), M('MULTIPLY', seam(ax, .132), up_)), .6), (.45, .45, .45)); c = times(c, M('MULTIPLY', ramp(noise(g, 11, 5), .42, .72), .55), (.74, .72, .62)); return times(c, zip_, (.06, .05, .2))
        parts.append(obj('vest', vest, mat('vest', col=(.42, .60, .03), rough=.7, paint=strips, folds=(.010, 9, .55)), 1.))
        def near(co): p_ = np.array(co); return vest.W[[int(np.argmin(((vest.v - q) ** 2).sum(1))) for q in p_]]
        for l in vest.loops: parts.append(gear(hose(np.r_[l, l[:1]].tolist(), .0052, 'black', 6, 1), near, .6))
        # ear defenders and dark glasses, moved from the head they were made for
        dz = E_[2] - 1.6695; k = (ex + .004) / .082; gl = []
        for s in (-1, 1): gl += [cyl((s * .077, .0, 1.655), (s * .094, .0, 1.655), .031, 'cup', 24), ball((s * .092, 0, 1.655), .030, 'cup', (.38, 1, 1.1)), cyl((s * .066, .0, 1.655), (s * .079, .0, 1.655), .035, 'black', 24)]
        gl += [hose([(-.096, 0, 1.675), (-.099, 0, 1.755), (-.062, 0, 1.825), (0, 0, 1.845), (.062, 0, 1.825), (.099, 0, 1.755), (.096, 0, 1.675)], .0055, 'black', 10, 9), hose([(-.060, 0, 1.828), (-.030, 0, 1.843), (0, 0, 1.847), (.030, 0, 1.843), (.060, 0, 1.828)], .0105, 'black', 12, 5), hose([(-.092, .02, 1.635), (-.085, .095, 1.585), (-.02, .128, 1.580)], .0035, 'black', 6, 5), ball((-.014, .130, 1.580), .011, 'black', n=2)]
        up_ = top + .034 - (1.655 + .19 * 1.02 + dz - .0)
        for o in gl: o.data.transform(Matrix.Translation((0, ey, E_[2] - .018)) @ Matrix.Diagonal((k, 1, (top + .018 - E_[2] + .018) / .190 if o.data.vertices and max(v.co.z for v in o.data.vertices) > 1.75 else 1, 1)) @ Matrix.Translation((0, 0, -1.655))); parts.append(gear(o, 'head', .8))
        for s in (-1, 1):
            for o in (lens(s), hose([(s * .0575, .079, 1.676), (s * .074, .030, 1.676), (s * .078, -.01, 1.670)], .0026, 'black', 6, 5), hose([(s * .0095, .0955, 1.675), (0, .0985, 1.678)], .0022, 'black', 6, 3)): move(o, (0, face + .006 - .0985, dz + .002)); parts.append(gear(o, 'head', 1.2))
        fr = lambda x, z: vest.v[(np.abs(vest.v[:, 0] - x) < .03) & (np.abs(vest.v[:, 2] - z) < .03)][:, 1].max(); zc = J['chest'][2] + .17; y = fr(.1, zc); parts += [gear(box('x', (.10, y + .014, zc - .01), (.052, .03, .115), 'black', .007), 'chest', .8), gear(cyl((.116, y + .014, zc + .045), (.116, y + .014, zc + .062), .0075, 'black', 14), 'chest', .6), gear(cyl((.116, y + .014, zc + .060), (.116, y + .014, zc + .165), .0042, 'black', 10), 'chest', .6), gear(cyl((.090, y + .014, zc + .045), (.090, y + .014, zc + .058), .0070, 'grey', 14), 'chest', .6), gear(box('x', (.10, y + .0300, zc + .022), (.034, .003, .018), 'grey', .001), 'chest', .6), *[gear(box('x', (.10, y + .0295, zc - .010 - .0075 * i), (.032, .0024, .0030), 'grey', .0008), 'chest', .5) for i in range(6)], gear(box('x', (.10, y - .003, zc + .02), (.020, .012, .060), 'strap', .003), 'chest', .5), gear(box('x', (-.10, y + .003, zc), (.085, .007, .055), 'grey', .003), 'chest', .8)]
    if kind == 'pilot':
        ix = ORDER.index; z = suit.v[:, 2]; arm = suit.W[:, [ix(x) for x in ORDER if x[:8] in ('upperarm', 'lowerarm')]].sum(1); x_ = np.abs(suit.v[:, 0]); neck = (np.hypot(suit.v[:, 0], suit.v[:, 1] + .01) < .10) & (z > J['neck'][2] - .09)
        # G-trousers over belly and legs, open at the crotch and the knees
        kz = J['shinL'][2]; leg = np.minimum.reduce([J['belly'][2] + .02 - z, z - .17, np.maximum(np.abs(z - kz) - .065, -.02 - suit.v[:, 1]), np.maximum.reduce([x_ - .05, z - J['pelvis'][2] - .03, J['pelvis'][2] - .16 - z]), (.1 - arm) * .2]); parts.append(obj('gsuit', shell(suit, leg, .008, 4), mat('gsuit', tex(suit, 'diffuse.png'), nrm=tex(suit, 'normal.png'), rough=.8, hue=((.060, .070, .042), 1.8, .5)), .8))
        # survival vest with its pockets, straps of the harness
        vh = np.minimum.reduce([(.25 - arm) * .12, z - J['belly'][2] - .03, J['clavL'][2] - .005 - z, np.maximum(np.hypot(suit.v[:, 0], suit.v[:, 1] + .01) - .10, J['neck'][2] - .09 - z), np.where(suit.v[:, 1] > .0, x_ - .02, 1.), .17 - x_]); vest = shell(suit, vh, .014, 5); parts.append(obj('vest', vest, mat('vest', col=(.050, .058, .036), rough=.85), .9)); at = lambda x, zz, back=False: (lambda l: l.min() if back else l.max())(vest.v[(np.abs(vest.v[:, 0] - x) < .035) & (np.abs(vest.v[:, 2] - zz) < .035)][:, 1]); c = J['chest'][2]
        for s in (-1, 1):
            for dz_, h, d_, w_ in ((.005, .10, .032, .085), (.135, .11, .028, .08)): y = at(s * .085, c + dz_); parts += [gear(box('x', (s * .085, y + d_ * .4, c + dz_), (w_, d_, h), 'vest', .010), 'chest', .9), gear(box('x', (s * .085, y + d_ * .9, c + dz_ + h * .32), (w_ + .004, .008, h * .36), 'vest', .003), 'chest', .8), gear(box('x', (s * .085, y + d_ * .9 + .006, c + dz_ + h * .2), (.018, .006, .018), 'black', .002), 'chest', .6)]
            pt = [(s * .105, at(s * .10, c + .20, True) if False else -.02, J['clavL'][2] + .062), (s * .098, .055, J['clavL'][2] + .035), (s * .075, at(s * .075, c + .20) + .012, c + .20), (s * .05, at(s * .05, c + .09) + .014, c + .09), (s * .035, at(s * .04, c - .0) + .012, c - .02)]; parts.append(gear(hose(pt, .017, 'strap', 7, 6), 'chest', .7)); o = parts[-1]; parts.append(gear(box('x', (pt[2][0], pt[2][1] + .016, pt[2][2]), (.045, .016, .055), 'steel', .004), 'chest', .6))
        y = at(0, c + .11); parts += [gear(box('x', (0, y + .014, c + .11), (.16, .010, .030), 'strap', .003), 'chest', .6), gear(box('x', (0, y + .022, c + .11), (.05, .014, .042), 'steel', .004), 'chest', .6)]
        # helmet round this head, visor down, mask with its hose
        ec = E_ + [0, -.012, 0]; hz = (top + E_[2]) / 2; hc = (0, .030, top + .034 - .128 - .030); R_x = ex + .030; shellm = mat('helm', col=(.34, .35, .35), rough=.38); u = np.linspace(0, 2 * np.pi, 49)[:-1]; t_ = np.linspace(0, 1, 30); G_ = []
        for t in t_:
            a = t * 2.28; r = np.sin(a) ** .92 if a < np.pi / 2 else np.sin(a) ** .55; zz = hc[2] + .030 + .128 * np.cos(a) * (1 if a < 1.57 else 1.35); G_.append([(R_x * r * np.sin(v), hc[1] + (.131 if np.cos(v) > 0 else .137) * r * np.cos(v), zz) for v in u])
        G_ = np.array(G_); ya = np.cos(u); mask = np.ones(G_.shape[:2], bool); mask &= ~((G_[..., 2] < E_[2] + .052) & (ya[None] > .45)); o = sheet(G_, mask, 'helmet'); z_ = o.modifiers.new('s', 'SOLIDIFY'); z_.thickness = .012; z_.offset = -1; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='s'); o = gear(o, 'head', 1.1); o.data.materials[0] = shellm; parts.append(o)
        V_ = [];
        for t in np.linspace(0, 1, 16):
            zz = E_[2] + .075 - t * .100; k = 1 - .16 * max(0, t - .45) ** 2 - .05 * (1 - t) ** 2; V_.append([((R_x + .006) * k * np.sin(a), hc[1] + .147 * k * np.cos(a), zz) for a in np.linspace(-1.35, 1.35, 41)])
        V_ = np.array(V_)[::1]; m_ = bpy.data.meshes.new('visor'); h_, w_ = V_.shape[:2]; m_.from_pydata(V_.reshape(-1, 3).tolist(), [], [(a * w_ + c_, (a + 1) * w_ + c_, (a + 1) * w_ + c_ + 1, a * w_ + c_ + 1) for a in range(h_ - 1) for c_ in range(w_ - 1)]); o = bpy.data.objects.new('visor', m_); sc.collection.objects.link(o); z_ = o.modifiers.new('s', 'SOLIDIFY'); z_.thickness = .004; z_.offset = 0; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='s'); o['mat'] = 'visor'; parts.append(gear(o, 'head', .9))
        my = face + .018; mz = E_[2] - .072; parts += [gear(flesh([((0, my - .03, mz + .022), (0, my + .016, mz - .012), .040, .030), ((-.022, my - .045, mz - .004), (.022, my - .045, mz - .004), .036, .036)], 'mask', 900, .005, 5, 0), 'head', 1.), gear(cyl((0, my + .030, mz - .012), (0, my + .050, mz - .022), .020, 'grey', 20), 'head', .8), gear(cyl((.03, my + .012, mz + .0), (.046, my + .020, mz - .002), .012, 'grey', 14), 'head', .7)]
        hw = lambda co: np.array([[(1. if ORDER[j] == 'head' else 0) * (q := min(1, max(0, (v[2] - (c + .22)) / (mz - .06 - c - .22)))) + (1. if ORDER[j] == 'spine_03' else 0) * (1 - q) for j in range(len(ORDER))] for v in co]); pts = [(0, my + .030, mz - .030), (.014, my + .020, mz - .085), (.045, my - .02, mz - .16), (.07, at(.07, c + .17) + .03, c + .17), (.10, at(.10, c + .06) + .05, c + .06), (.13, at(.11, c - .02) + .01, c - .05)]; parts.append(gear(hose(pts, .0155, 'mask', 10, 14), hw, .8))
        for s in (-1, 1): parts += [gear(hose([(s * .038, my - .02, mz + .006), (s * .075, .075, mz + .018), (s * (R_x - .006), .045, mz + .03)], .0055, 'strap', 6, 5), 'head', .6), gear(cyl((s * (R_x - .006), .03, E_[2] - .01), (s * (R_x + .010), .03, E_[2] - .01), .024, 'black', 20), 'head', .7)]
        parts = [p for p in parts if p.name.split('.')[0] not in ('eye', 'brow')] if False else parts
    if 'bake' not in sys.argv: look(kind, [((1.4, 2.9, 1.5), (0, 0, .92), 38), ((.45, 1.05, 1.72), (0, .02, 1.50), 28), ((-.7, -1.3, 1.7), (0, 0, 1.35), 34)])
    if 'bake' in sys.argv: finish(kind, parts, J, size)
