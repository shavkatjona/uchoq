"""Trees, grown and not drawn: points are strewn where the crown's masses lie, twigs grow towards them, every limb is as thick as what it carries asks for, real leaves hang on the twigs.
  python v2/tools/trees.py [only]
Writes public/tex/trees.webp (nine trees from the side, 3 by 3, each in its own box: colour with soft shade), trees-n.webp (which way each tuft faces: right, up, towards the eye),
leaf.webp (three branches from above, stem at the foot: poplar, broad, juniper), public/land/trees.json (light bodies for the airfield). Shapes and colours are by judgement."""
import bpy, sys, os, json, math, time
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(HERE, '..', 'public'); T0 = time.time()
unit = lambda v: v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))
def ball(r, n): v = unit(r.normal(size=(n, 3))); return v * r.random((n, 1)) ** (1 / 3)
# name, height, width, kind of leaf; the masses of the crown: middle and half sizes
def lobes(name, r):
    L = []
    if name.startswith('poplar'):
        W = 1.25 if name == 'poplar' else 1.5
        for i in range(17): t = (i + .5) / 17; y = 1.4 + 13 * t; w = W * (math.sin(math.pi * min(1, .12 + t * .93)) ** .6); a = i * 2.4; L.append(((math.cos(a) * w * .5, math.sin(a) * w * .5, y), (w * .62, w * .62, 1.25)))
        return 15, .27 * 15, 'poplar', 1.3, L, .45
    if name.startswith('elm'):
        k = 7 if name == 'elm' else 9
        for i in range(k): a = i * 2.4 + r.random(); q = 2.5 * (.75 + .5 * r.random()); z = 3.5 + 3.3 * r.random(); s = 1.2 + .7 * r.random(); L.append(((math.cos(a) * q, math.sin(a) * q, z), (s * 1.15, s * 1.15, s * .8)))
        for i in range(3): a = i * 2.1 + .5; q = 1.1 * r.random() + .3; L.append(((math.cos(a) * q, math.sin(a) * q, 7.1 + 1.2 * r.random()), (1.5, 1.5, 1.05)))
        return 9.6, 9.1, 'broad', 1.9, L, .0
    if name == 'mulberry':
        for i in range(8): a = i * .785 + r.random() * .5; L.append(((math.cos(a) * 1.9, math.sin(a) * 1.9, 3.3 + 1.9 * r.random()), (1.2, 1.2, 1.35)))
        L.append(((0, 0, 5.6), (1.5, 1.5, 1.2))); return 7.2, 6.8, 'broad', 1.9, L, .3
    if name == 'apricot':
        for i in range(8): a = i * 2.4; q = 1.9 * (.7 + .5 * r.random()); L.append(((math.cos(a) * q, math.sin(a) * q, 1.7 + 2.5 * (i * .618 % 1)), (1.05, 1.05, .9)))
        return 5.4, 5.1, 'broad', .75, L, .1
    if name == 'willow':
        for i in range(10): a = i * 2.4; q = 2.3 * (.6 + .5 * r.random()); L.append(((math.cos(a) * q, math.sin(a) * q, 4.2 + 2.6 * r.random()), (1.1, 1.1, 1.0)))
        L.append(((0, 0, 7.2), (1.7, 1.7, 1.0))); return 9, 8.6, 'broad', 2.0, L, -.1
    if name == 'young':
        for i in range(8): a = i * 2.4; q = 1.25 * (.6 + .5 * r.random()); L.append(((math.cos(a) * q, math.sin(a) * q, 2.5 + 3.4 * (i * .618 % 1)), (1.0, 1.0, 1.0)))
        L.append(((0, 0, 6.3), (.7, .7, .9))); return 7.6, 6, 'broad', 1.7, L, .35
    for i in range(14): t = (i + .5) / 14; w = 1.75 * (1.03 - t) ** .8 * min(1, .6 + t * 4); a = i * 2.4; L.append(((math.cos(a) * w * .45, math.sin(a) * w * .45, .5 + 6.2 * t), (w * .7, w * .7, .6)))
    return 7.4, 3.9, 'juniper', .35, L, .05
NAMES = ['poplar', 'poplar2', 'elm', 'elm2', 'mulberry', 'apricot', 'willow', 'young', 'juniper']
ROOT = dict(poplar=.17, poplar2=.19, elm=.21, elm2=.23, mulberry=.24, apricot=.13, willow=.22, young=.085, juniper=.12)
class Tree:
    def __init__(s, name, seed):
        s.name = name; r = s.r = np.random.default_rng(seed); s.h, s.w, s.leaf, fork, L, up = lobes(name, r); C = np.array([c for c, _ in L]); S = np.array([e for _, e in L]); vol = np.prod(S, 1)
        n = {'poplar': 1500, 'broad': 1900, 'juniper': 1500}[s.leaf]; n = int(n * {'apricot': .62, 'young': .5, 'mulberry': .8}.get(name, 1)); k = r.choice(len(L), n, p=vol / vol.sum()); P = C[k] + ball(r, n) * S[k]; P = P[P[:, 2] > fork * .8]
        # trunk, a little bent, then grow
        N = [np.zeros(3)]; par = [-1]; lean = r.normal(size=2) * (.008 if name.startswith('poplar') else .03)
        while N[-1][2] < fork: p = N[-1].copy(); p[2] += .25; p[:2] += lean + r.normal(size=2) * .018; par.append(len(N) - 1); N.append(p)
        step = .24; kill = .34 if s.leaf != 'juniper' else .28; alive = np.ones(len(P), bool); seen = set()
        for it in range(220):
            if not alive.any(): break
            A = np.array(N); tree = cKDTree(A); Q = P[alive]; d, j = tree.query(Q); force = {}
            for q, i in zip(Q, j): force.setdefault(i, []).append(unit(q - A[i]))
            grown = 0
            for i, f in force.items():
                v = unit(np.sum(f, 0) + r.normal(size=3) * .25 + np.array([0, 0, up])); p = A[i] + v * step; key = tuple(np.round(p / .07).astype(int))
                if key in seen: continue
                seen.add(key); par.append(i); N.append(p); grown += 1
            d, _ = cKDTree(np.array(N)).query(P); alive &= d > kill
            if not grown: break
        s.N = np.array(N); s.par = np.array(par); m = len(N); rad = np.zeros(m); child = np.zeros(m, int)
        for i in range(m - 1, 0, -1): rad[i] = max(rad[i], .0055 ** 2.25); rad[s.par[i]] += rad[i]; child[s.par[i]] += 1
        s.rad = rad ** (1 / 2.25); s.rad = np.where(s.rad > .012, s.rad * (ROOT[name] / s.rad[0]) ** np.clip((s.rad - .012) / (s.rad[0] - .012), 0, 1), s.rad); foot = np.arange(m) < fork / .25 + 1; s.rad *= np.where(foot, 1 + .35 * np.exp(-s.N[:, 2] / .35), 1); s.rad = np.maximum(s.rad, .005); s.child = child; s.C, s.S = C, S
        if name == 'willow': # the ends hang
            o = np.maximum(0, .03 - s.rad) / .03; pass
        tw = np.where((s.rad < .021) & (s.N[:, 2] > fork * .9))[0]; s.tw = tw; s.dir = unit(s.N - s.N[np.maximum(s.par, 0)]); print(name, 'nodes', m, 'twigs', len(tw), 'trunk %.2f' % s.rad[0], '%.0fs' % (time.time() - T0), flush=True)
    def tuft(s, P):
        """Which way the foliage at P faces: out of its own mass and out of the crown."""
        d = ((P[:, None] - s.C[None]) / s.S[None]); k = np.argmin((d ** 2).sum(-1), 1); a = unit((P - s.C[k]) / s.S[k] + 1e-6); mid = np.array([0, 0, s.h * .55]); b = P - mid; b[:, 2] *= .35 if s.leaf != 'broad' else .9; return unit(.62 * a + .5 * unit(b) + np.array([0, 0, .16]))
HUE = {'poplar': (.085, .145, .032), 'broad': (.070, .118, .026), 'juniper': (.036, .068, .034)}
TINT = {'mulberry': (1.1, 1.05, .8), 'apricot': (1.15, 1.02, .95), 'willow': (1.2, 1.15, 1.15), 'young': (1.2, 1.15, .9), 'elm2': (.92, .95, .95), 'poplar2': (.93, .95, 1.1)}
def leaves(r, P, D, kind, per, spread, size, fine=False):
    """Small bent leaves round the points P, turned towards the light."""
    n = len(P) * per; i = np.repeat(np.arange(len(P)), per); c = P[i] + r.normal(size=(n, 3)) * spread; a = unit(D[i] * .7 + r.normal(size=(n, 3)) * .8 + np.array([0, 0, -.35])); up = unit(r.normal(size=(n, 3)) * .75 + np.array([0, 0, 1.])); b = unit(np.cross(up, a)); u = np.cross(a, b); z = size * r.uniform(.65, 1.25, (n, 1)); w = z * {'poplar': .42, 'broad': .33, 'juniper': .13}[kind]
    if fine and kind != 'juniper': # oval with a tip, folded a little along its middle
        q = lambda t, e: c + a * z * t + b * w * e + u * w * .35 * abs(e); V = np.stack([q(0, 0), q(.16, .72), q(.4, 1), q(.72, .62), q(1, 0), q(.72, -.62), q(.4, -1), q(.16, -.72)], 1); return V.reshape(-1, 3), np.arange(n * 8).reshape(-1, 8), i
    V = np.stack([c, c + a * z * .45 + b * w + u * w * .3, c + a * z, c + a * z * .45 - b * w + u * w * .3], 1); return V.reshape(-1, 3), np.arange(n * 4).reshape(-1, 4), i
def tubes(t, least, n):
    V, F = [], []
    for i in range(1, len(t.N)):
        if t.rad[i] < least: continue
        a, b = t.N[t.par[i]], t.N[i]; d = unit(b - a); e = unit(np.cross(d, [0.3, 1, .1])); f = np.cross(d, e); ra = min(t.rad[t.par[i]], t.rad[i] * 1.35); k = len(V) * 1; o = len(V)
        for p, q in ((a, ra), (b, t.rad[i])):
            for j in range(n): g = j / n * 2 * math.pi; V.append(p + (e * math.cos(g) + f * math.sin(g)) * q)
        for j in range(n): F.append((o + j, o + (j + 1) % n, o + n + (j + 1) % n, o + n + j))
    return np.array(V), F
def mesh(name, V, F, C, mat):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F]); a = m.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[C, np.ones(len(C))].astype('f4').ravel()); m.materials.append(mat); o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); return o
def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Raw'; sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '32'; sc.cycles.max_bounces = 6; sc.cycles.transparent_max_bounces = 4
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; bg.inputs['Color'].default_value = (1, 1, 1, 1); g = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -.6; mr.inputs['From Max'].default_value = 1; mr.inputs['To Min'].default_value = .35; mr.inputs['To Max'].default_value = 1.5; nt.links.new(g.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs['Z'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], bg.inputs['Strength'])
    def mat(kind):
        m = bpy.data.materials.new(kind); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial'); a = t.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'c'
        if kind == 'n': e = t.nodes.new('ShaderNodeEmission'); t.links.new(a.outputs['Color'], e.inputs['Color']); t.links.new(e.outputs[0], o.inputs[0]); return m
        d = t.nodes.new('ShaderNodeBsdfDiffuse'); t.links.new(a.outputs['Color'], d.inputs['Color'])
        if kind == 'leaf': l = t.nodes.new('ShaderNodeBsdfTranslucent'); t.links.new(a.outputs['Color'], l.inputs['Color']); x = t.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value = .35; t.links.new(d.outputs[0], x.inputs[1]); t.links.new(l.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], o.inputs[0])
        else: t.links.new(d.outputs[0], o.inputs[0])
        return m
    return sc, mat('leaf'), mat('wood'), mat('n')
def shot(sc, mid, back, W, H, px, spp, rot):
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = max(W, H); c.clip_end = 200; o = bpy.data.objects.new('c', c); o.location = mid; o.rotation_euler = rot; sc.collection.objects.link(o); sc.camera = o; sc.render.resolution_x = px; sc.render.resolution_y = px; sc.cycles.samples = spp
    sc.render.pixel_aspect_x = sc.render.pixel_aspect_y = 1; sc.render.filepath = '/tmp/tree.exr'; bpy.ops.render.render(write_still=True); i = bpy.data.images.load('/tmp/tree.exr'); i.colorspace_settings.name = 'Non-Color'; a = np.array(i.pixels[:], 'f4').reshape(px, px, 4)[::-1]; bpy.data.images.remove(i); bpy.data.objects.remove(o); return a
def half(a, W, H, out):
    """Cut the box W by H out of a square picture and bring it to out by out (colour is already multiplied by cover)."""
    n = a.shape[0]; S = max(W, H); w, h = int(round(n * W / S)), int(round(n * H / S)); x = (n - w) // 2; y = (n - h) // 2; a = a[y:y + h, x:x + w]; return np.stack([np.array(Image.fromarray(a[..., k]).resize((out, out), Image.BOX if 0 else Image.LANCZOS)) for k in range(4)], -1)
def run_on(a):
    """Colour runs on under the clear part, so that small copies get no dark rims."""
    al = np.clip(a[..., 3:], 0, 1); c = a[..., :3] / np.maximum(al, .02); bad = al[..., 0] < .25; i = distance_transform_edt(bad, return_distances=False, return_indices=True); return np.clip(c[i[0], i[1]], 0, None), al[..., 0]
srgb = lambda c: np.where(c < .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
def spray(kind, seed):
    """One branch lying flat, its stem at the origin, growing along y: what the light bodies carry many of."""
    r = np.random.default_rng(seed); k = 9 if kind != 'juniper' else 13; P = [np.c_[r.normal(size=(40, 1)) * .03, r.uniform(.3, 1.3, (40, 1)), r.normal(size=(40, 1)) * .04]]
    for i in range(k): # side twigs by turns, each with its own little fan, air between them
        y = .16 + .95 * i / k; l = (.62 * math.sin(math.pi * min(1, .25 + .72 * i / k)) ** .7 + .06) * r.uniform(.72, 1.1); e = -1 if i % 2 else 1; g = r.uniform(.45, .8); q = r.random((46, 1)) ** .7; P.append(np.array([0, y, 0]) + q * l * np.array([e * math.cos(g), math.sin(g), r.uniform(-.25, .25)]) + r.normal(size=(46, 3)) * np.array([.055, .055, .03]) * (.35 + q))
    P = np.concatenate(P); P = P[(P[:, 1] < 1.31) & (np.abs(P[:, 0]) < .62)]; N = [np.zeros(3), np.array([0, .12, 0])]; par = [-1, 0]; alive = np.ones(len(P), bool); seen = set()
    for it in range(90):
        if not alive.any(): break
        A = np.array(N); Q = P[alive]; _, j = cKDTree(A).query(Q); force = {}
        for q, i in zip(Q, j): force.setdefault(i, []).append(unit(q - A[i]))
        for i, f in force.items():
            p = A[i] + unit(np.sum(f, 0) + r.normal(size=3) * .2 + np.array([0, .3, 0])) * .06; k = tuple(np.round(p / .02).astype(int))
            if k not in seen: seen.add(k); par.append(i); N.append(p)
        alive &= cKDTree(np.array(N)).query(P)[0] > .075
    t = type('T', (), {})(); t.N, t.par = np.array(N), np.array(par); m = len(N); rad = np.zeros(m)
    for i in range(m - 1, 0, -1): rad[i] = max(rad[i], .0022 ** 2.3); rad[par[i]] += rad[i]
    t.rad = rad ** (1 / 2.3); t.r = r; t.tw = np.where(t.rad < .0085)[0]; t.dir = unit(t.N - t.N[np.maximum(t.par, 0)] + 1e-9); return t
def light(t, cards, size, least):
    """A body for the game: limbs as few-sided pipes, and cards of leaves spread evenly over the twigs."""
    p, n, u, c, I = [], [], [], [], []; W = np.array([t.w, t.w, t.h])
    kids = {}; [kids.setdefault(int(a), []).append(i) for i, a in enumerate(t.par) if a >= 0]; stack = [(0, None)]
    def ring(q, d, rad, k):
        e = unit(np.cross(d, [.3, 1, .1])); f = np.cross(d, e); o = len(p)
        for j in range(k): g = j / k * 2 * math.pi; x = e * math.cos(g) + f * math.sin(g); p.append(q + x * rad); n.append(x); u.append((-1, q[2])); c.append([.42 if t.leaf == 'poplar' else .33] * 3)
        return o
    def join(a, b, k):
        for j in range(k): J = (j + 1) % k; I.extend([a + j, a + J, b + J, a + j, b + J, b + j])
    while stack:
        i, frm = stack.pop(); chain = [i] if frm is None else [frm, i]
        while True:
            ks = [k for k in kids.get(chain[-1], []) if t.rad[k] >= least]
            if not ks: break
            ks.sort(key=lambda k: -t.rad[k]); stack += [(k, chain[-1]) for k in ks[1:]]; chain.append(ks[0])
        if len(chain) < 3: continue
        R = t.rad[chain[1] if frm is not None else chain[0]]; k = 8 if R > .09 and cards > 100 else 5 if R > .09 else 4 if R > .045 else 3; gap = 2 if R > .09 else 3; idx = sorted(set(list(range(0, len(chain), gap)) + [len(chain) - 1])); last = None
        for a in idx: q = chain[a]; d = unit(t.N[chain[min(a + 1, len(chain) - 1)]] - t.N[chain[max(a - 1, 0)]] + 1e-9); o = ring(t.N[q], d, min(t.rad[q], R) if a else min(R, t.rad[q]), k); last is not None and join(last, o, k); last = o
    X = t.N[t.tw]; D = t.dir[t.tw]; r = np.random.default_rng(5); gap = np.sin(X @ np.array([1.9, 1.3, 1.5]) + 1) + np.sin(X @ np.array([-1.5, 2.2, 1.1]) + 2.6) + .8 * np.sin(X @ np.array([.7, -1.1, 2.9])); ok = gap > np.percentile(gap, 24 if t.leaf != 'juniper' else 8); X, D = X[ok], D[ok] # no crown is closed: the sky looks through where no limb went
    pick = [int(np.argmax(X[:, 2]))]; d = np.linalg.norm(X - X[pick[0]], axis=1)
    while len(pick) < min(cards, len(X)): j = int(np.argmax(d)); pick.append(j); d = np.minimum(d, np.linalg.norm(X - X[j], axis=1))
    near = cKDTree(X); tf = t.tuft(X); hid = np.array([((lambda v, l: np.sum((l > .2) & ((v @ tf[j]) / np.maximum(l, .01) > .55) & (l < 2.6)))(X - X[j], np.linalg.norm(X - X[j], axis=1))) for j in pick], float); hid /= np.percentile(hid, 90) + 1e-6; cell = ['poplar', 'broad', 'juniper'].index(t.leaf)
    for j, h in zip(pick, hid):
        nb = near.query_ball_point(X[j], size * .5); y = unit(D[nb].mean(0) + tf[j] * .75 + r.normal(size=3) * .3 + (np.array([0, 0, .9]) if t.leaf == 'poplar' else 0)); z = unit(tf[j] * .6 + np.array([0, 0, .55]) + r.normal(size=3) * .8); x = unit(np.cross(y, z)); s = size * r.uniform(.75, 1.2); out = r.random() < .2 and h < .35 and cards > 100; w_ = .93
        if out: y = unit(tf[j] + np.array([0, 0, 1.1 if t.leaf == 'poplar' else .35]) + r.normal(size=3) * .25); x = unit(np.cross(y, z)); s *= 1.05; w_ = .6 # single twigs reach out of the crown
        b = X[j] - y * s * (.12 if out else .5); lit = (1.06 - .55 * min(1, h)) * r.uniform(.9, 1.1) * (.86 + .2 * X[j][2] / t.h); o = len(p); m = r.random() < .5
        for a, e in ((-.5, 0), (.5, 0), (.5, 1), (-.5, 1)): v = b + x * a * s * w_ + y * e * s; p.append(v); n.append(unit(t.tuft(v[None])[0] + z * .12)); u.append(((cell + .5 + (-a if m else a) * .985) / 3, 1 - e * .985 - .0075)); c.append([lit] * 3)
        I.extend([o, o + 1, o + 2, o, o + 2, o + 3])
    P = np.array(p) / W; N = np.array(n); f = lambda a, k: np.round(np.asarray(a) * k).astype(int).ravel().tolist(); return dict(p=f(np.c_[P[:, 0], P[:, 2], -P[:, 1]], 2000), n=f(np.c_[N[:, 0], N[:, 2], -N[:, 1]], 100), u=f(u, 2000), c=f(np.array(c)[:, :1], 200), i=[int(k) for k in I])
def lightones():
    out = []
    for name, a, b in (('poplar', (330, 1.25, .03), (90, 2.3, .07)), ('elm', (430, 1.5, .035), (110, 2.8, .09)), ('elm2', (430, 1.55, .035), (110, 2.9, .09)), ('mulberry', (320, 1.35, .035), (90, 2.4, .09)), ('juniper', (270, .95, .05), (80, 1.7, .09))):
        t = Tree(name, 40 + NAMES.index(name)); l = [light(t, *a), light(t, *b)]; out.append(dict(name=name, cell=NAMES.index(name), h=t.h, w=t.w, l=l)); print(name, [len(e['i']) // 3 for e in l], flush=True)
    json.dump(out, open(os.path.join(PUB, 'land/trees.json'), 'w'), separators=(',', ':'))
    C = 384; sheet = np.zeros((C, 3 * C, 4), 'f4')
    for q, kind in enumerate(('poplar', 'broad', 'juniper')):
        sc, mL, mW, mN = setup(); t = spray(kind, 7 + q); per, spread, size = {'poplar': (4, .028, .085), 'broad': (4, .028, .078), 'juniper': (12, .018, .07)}[kind]; V, F, k = leaves(t.r, t.N[t.tw], t.dir[t.tw], kind, per, spread, size, True); C0 = np.repeat(np.array(HUE[kind]) * t.r.uniform(.7, 1.35, (len(k), 1)) + (t.r.random((len(k), 1)) < .05) * np.array([.06, .03, 0.]), len(V) // len(k), 0); Vw, Fw = tubes(t, .002, 6); mesh('l', V, F, C0, mL); mesh('w', Vw, Fw, np.tile([.13, .10, .075], (len(Vw), 1)), mW)
        c, al = run_on(half(shot(sc, (0, .7, 20), 0, 1.4, 1.4, 1152, 64, (0, 0, 0)), 1.4, 1.4, C)); al[:3] = 0; al[:, :3] = 0; al[:, -3:] = 0; sheet[:, q * C:(q + 1) * C, :3] = c; sheet[:, q * C:(q + 1) * C, 3] = al; print(kind, 'spray', al.mean(), flush=True)
    Image.fromarray((np.clip(np.dstack([srgb(np.clip(sheet[..., :3] * 1.35, 0, 1)), sheet[..., 3]]), 0, 1) * 255).astype('u1'), 'RGBA').save(os.path.join(PUB, 'tex/leaf.webp'), quality=82, alpha_quality=85, method=6, exact=True)
if __name__ == '__main__':
    lightones()
    if sys.argv[1:] == ['light']: sys.exit()
    only = sys.argv[1].split(',') if len(sys.argv) > 1 else None; CELL = 256; col = np.zeros((3 * CELL, 3 * CELL, 4), 'f4'); nor = np.zeros((3 * CELL, 3 * CELL, 3), 'f4'); out = []
    for q, name in enumerate(NAMES):
        if only and name not in only: continue
        t = Tree(name, 40 + q); r = t.r; sc, mL, mW, mN = setup(); P = t.N[t.tw]; per, spread, size = {'poplar': (34, .17, .13), 'broad': (30, .19, .135), 'juniper': (60, .12, .13)}[t.leaf]; per = int(per * {'apricot': .8, 'young': .7, 'willow': 1.1}.get(name, 1)); V, F, k = leaves(r, P, t.dir[t.tw], t.leaf, per, spread, size)
        if name == 'willow': o = np.linalg.norm(V[:, :2], axis=1); V[:, 2] -= np.clip(o - 1.2, 0, 9) ** 1.3 * (.18 + .30 * (np.sin(V[:, 0] * 5 + V[:, 1] * 7) * .5 + .5)) 
        hue = np.array(HUE[t.leaf]) * np.array(TINT.get(name, (1, 1, 1))); g = r.uniform(.72, 1.32, (len(k), 1)) * (1 + .22 * np.sin(P[k] @ np.array([2.1, 1.7, 2.6]))[:, None]); y = (r.random((len(k), 1)) < .05) * np.array([.10, .05, 0.]); C = np.repeat(hue * g + y, 4, 0); Vw, Fw = tubes(t, .006, 7); bark = np.array([.15, .125, .10]) * (1.35 if 'poplar' in name else 1); Cw = bark * r.uniform(.8, 1.2, (len(Vw), 1))
        a, b = mesh('l', V, F, C, mL), mesh('w', Vw, Fw, Cw, mW); W, H = t.w, t.h; rot = (math.pi / 2, 0, 0); im = half(shot(sc, (0, -60, H / 2), 0, W, H, 768, 48, rot), W, H, CELL)
        N = t.tuft(V); enc = lambda n: np.c_[n[:, 0], n[:, 2], -n[:, 1]] * .5 + .5; face = lambda n: np.where(n[:, 1:2] > 0, n * np.array([1, -.4, 1]), n); Nw = unit(np.c_[Vw[:, 0] * .5, -np.ones(len(Vw)), np.zeros(len(Vw))]); bpy.data.objects.remove(a); bpy.data.objects.remove(b); mesh('l', V, F, enc(unit(face(N))), mN); mesh('w', Vw, Fw, enc(Nw), mN); nm = half(shot(sc, (0, -60, H / 2), 0, W, H, 768, 12, rot), W, H, CELL)
        c, al = run_on(im); n, _ = run_on(nm); x, yy = (q % 3) * CELL, (q // 3) * CELL; col[yy:yy + CELL, x:x + CELL, :3] = c; col[yy:yy + CELL, x:x + CELL, 3] = al; nor[yy:yy + CELL, x:x + CELL] = n; print(name, 'seen', '%.0fs' % (time.time() - T0), 'mean', (c * al[..., None]).sum((0, 1)) / al.sum(), flush=True)
    np.save('/tmp/trees-col.npy', col); np.save('/tmp/trees-n.npy', nor)
    for a in range(3):
        for b in range(3): # a clear rim, or neighbours shine through
            s = col[a * CELL:(a + 1) * CELL, b * CELL:(b + 1) * CELL, 3]; s[:2] = 0; s[:, :2] = 0; s[:, -2:] = 0
    rgba = np.dstack([srgb(np.clip(col[..., :3] * 1.35, 0, 1)), col[..., 3]]); Image.fromarray((np.clip(rgba, 0, 1) * 255).astype('u1'), 'RGBA').save(os.path.join(PUB, 'tex/trees.webp'), quality=82, alpha_quality=85, method=6, exact=True); Image.fromarray((np.clip(nor, 0, 1) * 255).astype('u1')).save(os.path.join(PUB, 'tex/trees-n.webp'), quality=80, method=6)
