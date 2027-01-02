"""Bodies and clothes from MakeHuman's own assets (CC0 since September 2020: static.makehumancommunity.org/about/license.html), read from the packages `anny` (body, shapes, weights) and `makehuman-data` (skins, clothes, hair). Here: shape, fit, pose. +Y ahead, metres."""
import numpy as np, gzip, json, os, glob
MH = os.environ.get('MH', os.path.expanduser('~/w/mh')); A = glob.glob(MH + '/x-anny/anny/data/mpfb2')[0]; D = glob.glob(MH + '/x-makehuman-data*/package/public/data')[0]
def turn(axis, a): axis = np.array(axis, float); axis /= np.linalg.norm(axis); K = np.array([[0, -axis[2], axis[1]], [axis[2], 0, -axis[0]], [-axis[1], axis[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def between(a, b): a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); c = np.cross(a, b); s = np.linalg.norm(c); return np.eye(3) if s < 1e-6 else turn(c, np.arctan2(s, a @ b))
def read_obj(f):
    v, vt, F, G, g = [], [], [], [], ''
    for l in open(f):
        t = l.split()
        if not t: continue
        if t[0] == 'v': v.append([float(x) for x in t[1:4]])
        elif t[0] == 'vt': vt.append([float(x) for x in t[1:3]])
        elif t[0] == 'g': g = t[1]
        elif t[0] == 'f': F.append([tuple(int(x or 1) - 1 for x in p.split('/')[:2]) for p in t[1:]]); G.append(g)
    return np.array(v), np.array(vt), F, G
BASE, VT, FACES, GROUP = read_obj(A + '/3dobjs/base.obj'); CUBES = {}
for f, g in zip(FACES, GROUP):
    if g.startswith('joint'): CUBES.setdefault(g, set()).update(i for i, _ in f)
def target(v, name, k):
    if not k: return
    f = glob.glob(f'{A}/targets/{name}.target.gz')
    if not f: raise SystemExit('no shape ' + name)
    for l in gzip.open(f[0], 'rt'):
        t = l.split()
        if len(t) == 4 and l[0] != '#': v[int(t[0])] += k * np.array([float(x) for x in t[1:]])
def shape(mix):
    """Body as MakeHuman builds it: sums of its shapes by weight."""
    v = BASE.copy()
    for n, k in mix.items(): target(v, n, k)
    return v
RIG = json.load(open(A + '/rigs/standard/rig.game_engine.json')); RIG = RIG.get('bones', RIG); WT = json.load(open(A + '/rigs/standard/weights.game_engine.json')); WT = WT.get('weights', WT)
ORDER = []
def _add(b):
    if b in ORDER: return
    p = RIG[b]['parent']
    if p: _add(p)
    ORDER.append(b)
for b in RIG: _add(b)
W = np.zeros((len(BASE), len(ORDER)))
for b, l in WT.items():
    if b in ORDER:
        for i, k in l: W[int(i), ORDER.index(b)] = k
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
def joint(v, spec):
    if spec.get('cube_name'): return v[list(CUBES[spec['cube_name']])].mean(0)
    i = spec.get('vertex_indices') or [spec['vertex_index']]; return v[i].mean(0)
to = lambda v: np.stack([-v[:, 0], v[:, 2], v[:, 1]], 1) * .1
class Body:
    def __init__(s, mix):
        s.raw = shape(mix); s.v = to(s.raw); s.low = s.v[[i for f, g in zip(FACES, GROUP) if g == 'body' for i, _ in f]][:, 2].min(); s.v[:, 2] -= s.low
        h = {b: joint(s.raw, RIG[b]['head']) for b in ORDER}; s.J = {b: to(p[None])[0] - [0, 0, s.low] for b, p in h.items()}; t = {b: joint(s.raw, RIG[b]['tail']) for b in ORDER}; s.T = {b: to(p[None])[0] - [0, 0, s.low] for b, p in t.items()}
        s.k = s.raw[:, 1].ptp() / BASE[:, 1].ptp() if hasattr(s.raw, 'ptp') else np.ptp(s.raw[:, 1]) / np.ptp(BASE[:, 1])
    def skin(s, hide=()):
        """Faces of the body itself, without those wholly under clothes."""
        h = np.zeros(len(BASE), bool)
        for d in hide: h |= d
        F = [f for f, g in zip(FACES, GROUP) if g == 'body' and not all(h[i] for i, _ in f)]; return Mesh(s.v, VT, F, W)
    def wear(s, kind, name, grow=0.):
        d = json.load(open(f'{D}/proxies/{kind}/{name}/{name}.json')); m = d['metadata']; r = np.array(m['ref_vIdxs']); w = np.array(m['weights'], float); o = np.array(m['offsets'], float) * s.k; v = to((s.raw[r] * w[..., None]).sum(1) + o) - [0, 0, s.low]
        q = np.clip(w, 0, None); q /= q.sum(1, keepdims=True); k = (W[r] * q[..., None]).sum(1); k /= np.maximum(k.sum(1, keepdims=True), 1e-9); uv = np.array(d['uvs'][0]).reshape(-1, 2); F = []; f = d['faces']; i = 0
        while i < len(f):
            t = f[i]; n = 4 if t & 1 else 3; i += 1; a = f[i:i + n]; i += n; i += (t >> 1) & 1; u = a
            if t & 8: u = f[i:i + n]; i += n
            if t & 16: i += 1
            if t & 32: i += n
            if t & 64: i += 1
            if t & 128: i += n
            F.append(list(zip(a, u)))
        dv = np.array(m.get('deleteVerts') or np.zeros(len(BASE)), bool); q = Mesh(v, uv, F, k); q.hide = dv if len(dv) == len(BASE) else np.zeros(len(BASE), bool); q.dir = f'{D}/proxies/{kind}/{name}/textures'; return q
    def pose(s, R):
        """World turns of the bones from their own: R[bone] acts on it and all below. Gives matrices for each bone."""
        g, p = {}, {}
        for b in ORDER:
            u = RIG[b]['parent']; r = R.get(b, np.eye(3))
            if u: g[b] = r @ g[u]; p[b] = p[u] + g[u] @ (s.J[b] - s.J[u])
            else: g[b] = r; p[b] = s.J[b] + R.get('move', np.zeros(3))
        return g, p
    def bend(s, m, R):
        g, p = s.pose(R); M = np.stack([g[b] for b in ORDER]); T = np.stack([p[b] - g[b] @ s.J[b] for b in ORDER]); m.v = np.einsum('ij,jkl,il->ik', m.W, M, m.v) + m.W @ T; return p
class Mesh:
    def __init__(s, v, uv, F, W): s.v, s.uv, s.F, s.W = v.copy(), uv, F, W
    def tight(s):
        """Without corners nobody uses."""
        u = sorted({i for f in s.F for i, _ in f}); n = {a: b for b, a in enumerate(u)}; s.F = [[(n[i], t) for i, t in f] for f in s.F]; s.v = s.v[u]; s.W = s.W[u]; return s
