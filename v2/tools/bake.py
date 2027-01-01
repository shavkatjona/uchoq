"""python bake.py f22 [size]: builds a jet, paints its textures texel by texel in 3D, bakes the soft shadows, writes v2/public/jets/."""
import sys, os, importlib, math, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from PIL import Image
from scipy.ndimage import gaussian_filter, distance_transform_edt
from jetlib import *
name = sys.argv[1]; N = int(sys.argv[2]) if len(sys.argv) > 2 else 2048; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/jets'); os.makedirs(OUT, exist_ok=True)
t0 = time.time(); P = importlib.import_module(name).build()
SEP = {k: MATS.index(k) for k in ('glass', 'lampR', 'lampG', 'lampW', 'lampS')}
mats = {k: bpy.data.materials.new(k) for k in ('jet', 'glass', 'lampR', 'lampG', 'lampW', 'lampS')}
for m in mats.values(): m.use_nodes = True
objs = list(P.values())
def kinds(o):
    a = o.data.attributes.get('kind'); v = np.full(len(o.data.polygons), MATS.index(o['mat']) if o['mat'] in MATS else 0, np.int32)
    if a: a.data.foreach_get('value', v)
    return v
for o in objs:
    k = kinds(o); used = ['jet'] + [s for s in SEP if (k == SEP[s]).any()]; o.data.materials.clear()
    for u in used: o.data.materials.append(mats[u])
    idx = np.zeros(len(k), np.int32)
    for i, u in enumerate(used[1:], 1): idx[k == SEP[u]] = i
    o.data.polygons.foreach_set('material_index', idx); o.data.uv_layers.new(name='UVMap')
# one atlas for everything
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0, area_weight=.3, correct_aspect=True, scale_to_bounds=False)
bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
SMALL = {MATS.index(k): s for k, s in dict(tyre=.45, bay=.45, hot=.5, white=.5, dark=.4, chrome=.4, glass=.02, lampR=.02, lampG=.02, lampW=.02, lampS=.02, rub=.3, cad=.3, red=.3, stl=.35, yel=.3, seat=.5, ti=.8).items()}
for o in objs:  # the hidden pieces get fewer texels
    k = kinds(o); uv = np.zeros(len(o.data.loops) * 2); o.data.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    for p in o.data.polygons:
        s = SMALL.get(int(k[p.index])) or (.5 if o.name.startswith('wheel') else None)
        if s: uv[p.loop_start:p.loop_start + p.loop_total] *= s
    o.data.uv_layers[0].data.foreach_set('uv', uv.ravel())
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=.0012, rotate=True, scale=True, shape_method='CONCAVE' if N > 1024 else 'AABB'); bpy.ops.object.mode_set(mode='OBJECT'); print('uv', round(time.time() - t0))

# which point of the jet lies under each texel
pos = np.zeros((N, N, 3), np.float32); nor = np.zeros((N, N, 3), np.float32); kind = np.full((N, N), -1, np.int8); part = np.full((N, N), -1, np.int16)
for oi, o in enumerate(objs):
    me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); L = np.zeros(n * 3, int); me.loop_triangles.foreach_get('loops', L); VI = np.zeros(n * 3, int); me.loop_triangles.foreach_get('vertices', VI); pg = np.zeros(n, int); me.loop_triangles.foreach_get('polygon_index', pg)
    co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', co); M = np.array(o.matrix_world); co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
    nl = np.zeros(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nl); nl = nl.reshape(-1, 3) @ M[:3, :3].T
    uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) * N - .5; k = kinds(o); mi = np.zeros(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi)
    L = L.reshape(-1, 3); VI = VI.reshape(-1, 3)
    for t in range(n):
        if mi[pg[t]]: continue
        a, b, c = uv[L[t]]; x0, x1 = int(max(0, math.floor(min(a[0], b[0], c[0])))), int(min(N - 1, math.ceil(max(a[0], b[0], c[0])))); y0, y1 = int(max(0, math.floor(min(a[1], b[1], c[1])))), int(min(N - 1, math.ceil(max(a[1], b[1], c[1]))))
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
        e = .02; q = (w1 > -e) & (w2 > -e) & (w1 + w2 < 1 + e)
        if not q.any(): continue
        Yq, Xq = Y[q], X[q]; W = np.stack([1 - w1[q] - w2[q], w1[q], w2[q]], 1); pos[Yq, Xq] = W @ co[VI[t]]; nor[Yq, Xq] = W @ nl[L[t]]; kind[Yq, Xq] = k[pg[t]]; part[Yq, Xq] = oi
mask = kind >= 0; print('raster', round(time.time() - t0), 'filled', round(mask.mean(), 3)); nor /= np.maximum(1e-6, np.linalg.norm(nor, axis=2, keepdims=True))

# soft shadows
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = False; AN = min(N, 1024); img = bpy.data.images.new('ao', AN, AN, float_buffer=True)
w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = 1.6
for m in mats.values():
    nd = m.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = img; m.node_tree.nodes.active = nd
# glass must not darken the seat below it
hid = []
for o in objs:
    gl = [i for i, m in enumerate(o.data.materials) if m.name == 'glass']
    if gl:
        c = copy(o, 'tmp'); bm = bmesh.new(); bm.from_mesh(c.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index == gl[0]], context='FACES'); bm.to_mesh(c.data); bm.free(); o.hide_render = True; c.parent = None; c.matrix_world = o.matrix_world; hid.append((o, c))
bpy.ops.object.select_all(action='DESELECT'); rep = dict((o.name, c) for o, c in hid)
bo = [rep.get(o.name, o) for o in objs]
for o in bo: o.select_set(True)
bpy.context.view_layer.objects.active = bo[0]; bpy.ops.object.bake(type='AO', margin=3, use_clear=True)
ao = np.array(img.pixels[:], np.float32).reshape(AN, AN, 4)[..., 0]
for o, c in hid: bpy.data.objects.remove(c); o.hide_render = False
ao = np.asarray(Image.fromarray(ao).resize((N, N), Image.BICUBIC)); ao = np.clip(ao * 1.08, 0, 1); g = gaussian_filter(ao * mask, 1.2) / np.maximum(1e-3, gaussian_filter(mask.astype(np.float32), 1.2)); ao = np.where(mask, g, 1); print('ao', round(time.time() - t0))

# ---- paint
rng = np.random.default_rng(7); x, y, z = pos[..., 0], -pos[..., 1], pos[..., 2]; nx, ny, nz = nor[..., 0], nor[..., 1], nor[..., 2]; pn = [o.name for o in objs]
def isp(*w): return np.isin(part, [i for i, n in enumerate(pn) if any(n.startswith(q) for q in w)])
K = lambda *w: np.isin(kind, [MATS.index(q) for q in w])
def noise3(s, seed):  # smooth noise of a place on the jet
    r = np.random.default_rng(seed); G = r.random((32, 32, 32), np.float32); p = pos / s; i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): o = o + G[(i[..., 0] + a) % 32, (i[..., 1] + b) % 32, (i[..., 2] + c) % 32] * (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
    return o
def fbm(s, seed, n=4): return sum(noise3(s / 2 ** i, seed + i) * .5 ** (i + 1) for i in range(n)) / (1 - .5 ** n)
side = np.abs(nz) < .5; top = nz >= .5; skin = K('skin', 'nose')
TEX = 1 / max(1, N) ; px = np.sqrt(np.abs(np.gradient(pos[..., 1], axis=0)) ** 2 + np.abs(np.gradient(pos[..., 0], axis=0)) ** 2 + np.abs(np.gradient(pos[..., 2], axis=0)) ** 2); px = float(np.median(px[skin])); print('texel mm', round(px * 1000, 1))
line = np.zeros((N, N), np.float32); tape = np.zeros((N, N), np.float32); cell = np.zeros((N, N), np.int64); rivet = np.zeros((N, N), np.float32)
LW = max(px * .9, .004)
def mark(d, w=LW, a=1., on=True): global line; line = np.maximum(line, np.where(on, np.clip(1.2 - np.abs(d) / w, 0, 1) * a, 0))
def rivets(d, along, on, pitch=.05, off=.02):
    global rivet; u = (along / pitch) % 1 - .5; r = np.hypot(u * pitch, np.abs(d) - off); rivet = np.maximum(rivet, np.where(on, np.clip(1.4 - r / (px * .8), 0, 1), 0))
def saw(v, pitch, depth): return depth * np.abs(((v / pitch) % 1) * 2 - 1)
STEALTH = name != 'f14'
body = isp('body') & skin; ax = np.abs(x); flat = body & ~side
# lines across the jet and along it
L_ = y.max(); cuts = []; c = .9
while c < L_ - .3: cuts.append(c); c += rng.uniform(.45, 1.05)
for i, c in enumerate(cuts):
    hi = rng.uniform(.5, 2.4); lo = rng.uniform(0, .25) if rng.random() < .5 else 0; on = body & (ax < hi) & (ax >= lo)
    d = y - c - (saw(ax, .5, .09) if STEALTH and i % 3 == 0 else 0); mark(d, on=on, a=.8)
    if not STEALTH: rivets(d, np.where(side, z, x), on)
    cell += (y > c) * (i * 7 + 3)
for i, c in enumerate((.0, .33, .62, .98, 1.38, 1.75) if name != 'f14' else (.0, .30, .55, .92, 1.25, 1.62, 1.95, 2.3)):
    r = np.random.default_rng(i); a, b = r.uniform(2, 6), r.uniform(11, 17.5); on = flat & (y > a) & (y < b); mark(ax - c - .01 * (y - 8), on=on, a=.7)
    if not STEALTH: rivets(ax - c - .01 * (y - 8), y, on)
    cell += (ax > c) * (i * 31 + 11) * flat
for i, c in enumerate((-.45, -.12, .22, .5)):
    on = body & side; mark(z - c, on=on & (y > 1.2 + i * .4), a=.7); cell += (z > c) * (i * 53 + 5) * on
    if not STEALTH: rivets(z - c, y, on)
# lifting surfaces
for w, a0 in (('wing', 1), ('flap', 0), ('slat', 0), ('ail', 0), ('stab', 1), ('rud', 0)):
    on = isp(w) & skin
    if a0 and w == 'wing':
        for i, c in enumerate(np.arange(3.1, 9.6, .82)): mark(ax - c, on=on, a=.8); rivets(ax - c, y, on) if not STEALTH else None; cell += (ax > c) * (i * 17 + 1) * on
        for i, c in enumerate((.9, 1.5, 2.1)): mark(y - (9.9 + c + (ax - 2.7) * .2), on=on, a=.7); cell += (y > 9.9 + c + (ax - 2.7) * .2) * (i * 91) * on
    if w == 'stab': mark(ax - (ax[on].min() + .25), on=on, a=.8) if on.any() else None
# access covers
for i in range(46):
    c = (rng.uniform(.15, 1.5) * rng.choice((-1, 1)), rng.uniform(1.5, L_ - 2.5)); h = (rng.uniform(.05, .16), rng.uniform(.06, .22)); up = rng.choice((-1, 1)); d = np.maximum(np.abs(x - c[0]) - h[0], np.abs(y - c[1]) - h[1] - (saw(x - c[0], .1, .03) if STEALTH else 0)); on = flat & (nz * up > 0) & (d < .05)
    mark(d, on=on, a=.75); cell += (d < 0) * on * (i * 131 + 77)
    if not STEALTH: rivets(d, x + y, on, .035, .012)
def doors(x0, x1, y0, y1, zside=-1, pitch=.45):
    global tape; d = np.maximum(np.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2, np.abs(y - (y0 + y1) / 2 + saw(x, pitch, .12)) - (y1 - y0) / 2); on = flat & (nz * zside > 0); mark(d, LW * 1.4, 1, on); tape = np.maximum(tape, np.where(on & (np.abs(d) < .035), 1, 0))
if name == 'f22':
    for a, b in ((-.92, -.02), (.02, .92)): doors(a, b, 7.3, 11.2)
if name == 'f35':
    for s_ in (-1, 1):
        for a, b in ((.12, .5), (.5, .95)): doors(*(sorted((s_ * a, s_ * b))), 6.0, 10.2)
r = np.random.default_rng(3); J = r.random(4096).astype(np.float32); tone = J[np.abs(cell) % 4096] - .5
# colours, linear light
def srgb(h): v = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255; return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
base = np.zeros((N, N, 3), np.float32); rough = np.full((N, N), .55, np.float32); metal = np.zeros((N, N), np.float32); low = fbm(2.6, 11); mid = fbm(.5, 31); fine = fbm(.09, 61, 3)
def put(m, c, ro, me=0.):
    base[m] = srgb(c) if isinstance(c, str) else c; rough[m] = ro; metal[m] = me
if name == 'f22':
    A, B = srgb('6e757b'), srgb('868d92'); s_ = np.clip((low - .5) * 9 + .5 + .35 * np.sign(nz) * (np.abs(nz) > .5) * 0, 0, 1)[..., None]; base[:] = A * (1 - s_) + B * s_; rough[:] = .46; metal[:] = .35
    edge = isp('slat') | (isp('stab') & (noise3(.01, 1) < -1)); put(edge & skin, '8d9498', .5, .3)
    put(skin & body & (y < 1.55 - saw(np.where(side, z, x), .3, .08)), '7b8288', .5, .1)
elif name == 'f35':
    base[:] = srgb('60666b'); rough[:] = .52; metal[:] = .28; put(skin & body & (y < 1.35 - saw(np.where(side, z, x), .25, .08)), '545a5f', .5, .05)
    lt = isp('slat'); put(lt & skin, '6f757a', .5, .2)
else:
    w_ = srgb('e4e4df'); g_ = srgb('a9adab'); s_ = np.clip((z - .17 + .03 * np.sin(y * 1.3)) * 14, 0, 1); s_ = np.where(isp('wing', 'slat', 'flap'), nz > 0, s_); s_ = np.where(isp('flap', 'stab', 'rud'), 0, s_)[..., None]; base[:] = w_ * (1 - s_) + g_ * s_; rough[:] = .33
    f = body & (ax > 1.35) & (z > .75) & (y > 12.5); put(f, 'a9adab', .33); put(body & (y < 2.25), 'd9d6c8', .35); gl = (body & (y > 2.25) & (y < 4.0)) * np.clip(np.minimum(.42 - ax, z - .33) / px + .5, 0, 1); base = base * (1 - gl[..., None]) + srgb('15171a') * gl[..., None]; rough = rough * (1 - gl) + .6 * gl
    put(isp('canopy') & skin, 'a9adab', .33); put(body & (ax > .9) & (y > 6) & (y < 7.9) & (np.abs(nx) < .9) & (nz < -2), 'e4e4df', .3)
    put(skin & (isp('slat') | (isp('stab') & (y < 14.2 + (ax - 1.95) * 1.235))), 'b9bdbd', .35, .2)
if STEALTH:  # sealing tape along the joints is lighter
    dl = distance_transform_edt(line < .6) * px; tape = np.maximum(tape, np.clip(1.3 - dl / .016, 0, 1) * .8 * (line.max() > 0)); tape *= skin; lc = base * (1.22 if name == 'f35' else 1.14); base = base * (1 - tape[..., None]) + lc * tape[..., None]; rough = rough - .06 * tape
base = np.where(skin[..., None], base * (1 + tone[..., None] * (.13 if STEALTH else .09)), base); rough = np.where(skin, rough + tone * .1, rough)
# weather: dirt runs aft from the joints, oil below, wear
streak = noise3(1, 0) * 0; r2 = np.random.default_rng(5); G = gaussian_filter(r2.random((256, 512)).astype(np.float32), (2.2, .6), mode='wrap'); G = (G - G.min()) / (G.max() - G.min()); cr = np.where(side, z, x); streak = G[(y * 22).astype(int) % 256, (cr * 90).astype(int) % 512]
dirt = np.clip((mid * .6 + streak * .7 - .62) * 2.4, 0, 1) * np.where(nz < 0, 1, .6); amt = .20 if name != 'f14' else .30
base = np.where(skin[..., None], base * (1 - amt * dirt[..., None]) + srgb('4a4239') * amt * .35 * dirt[..., None], base); rough = np.where(skin, rough + .12 * dirt + .08 * (fine - .5), rough)
put(K('tyre'), '18181a', .9); put(K('metal'), 'a5a19b', .38, .95); put(K('dark'), '141517', .6); put(K('bay'), 'd5d7d3', .55); put(K('white'), 'dcddda', .45); put(K('chrome'), 'd9d9d9', .12, 1.); put(K('hot'), '4a423c', .6, .7); put(K('seat'), '33382c', .85); put(K('rub'), '1c1c1d', .5); put(K('cad'), 'a8873f', .4, .8); put(K('red'), '9c1a12', .45); put(K('stl'), '4b4c4d', .42, .85); put(K('yel'), 'd8a012', .5); put(K('ti'), '77706a', .42, .85); base[K('ti')] *= (.62 + .7 * mid[K('ti')])[..., None]
mt = K('metal') & isp('body'); base[mt] *= (.55 + .6 * mid[mt])[..., None]; hm = mt & (y > 13); base[hm] = base[hm] * np.array([1.0, .9, .78]); base[K('bay')] *= (.72 + .4 * mid[K('bay')])[..., None]; base[K('hot')] *= (.5 + .9 * mid[K('hot')])[..., None]; base[K('tyre')] *= (.8 + .5 * mid[K('tyre')])[..., None]
if name == 'f22': put(K('hot'), '6a6460', .45, .8); base[K('hot')] *= (.55 + .8 * mid[K('hot')])[..., None]
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'marks.py')).read())
line *= skin | K('hot', 'ti'); rivet *= skin; base *= (1 - .55 * line - .0)[..., None]; base *= (1 - .18 * rivet)[..., None]; rough = np.clip(rough + .15 * line, .06, 1); base *= (1 - .28 * (1 - ao))[..., None]
h = -line * 1.0 - rivet * .5 + tape * .22 + fine * .05 * skin + np.where(K('bay', 'white'), 0, 0)
gy, gx = np.gradient(h); st = 1.1; nrm = np.stack([-gx * st, -gy * st, np.ones_like(h)], 2); nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
# colour runs over the seams so that no dark edge shows
idx = distance_transform_edt(~mask, return_distances=False, return_indices=True)
def fill(a): return a[idx[0], idx[1]]
def enc(a): a = np.clip(a, 0, 1); return np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
def save(a, f, q):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)[::-1])
    for s, t in (((N, ''), (N // 2, '-s')) if f != 'orm' else ((N // 2, ''),)) if N > 2048 else ((N, '-s' if f != 'orm' else ''),): (im if s == N else im.resize((s, s), 3)).save(f'{OUT}/{name}-{f}{t}.webp', quality=q, method=5); print(f + t, os.path.getsize(f'{OUT}/{name}-{f}{t}.webp') // 1024, 'KB')
save(enc(fill(base)), 'color', 84); save(fill(nrm) * .5 + .5, 'normal', 86); save(np.stack([fill(ao), fill(rough), fill(metal)], 2), 'orm', 80)
for o in objs:
    a = o.data.attributes.get('kind')
    if a: o.data.attributes.remove(a)
    for m in list(o.modifiers): o.modifiers.remove(m)
# every part hangs on an empty of its own name, which carries the hinge; packing may then move the mesh as it likes
wm = {k: o.matrix_world.copy() for k, o in P.items()}; par = {k: o.parent.name if o.parent else None for k, o in P.items()}; E = {}
for k, o in P.items(): o.parent = None; o.name = 'm_' + k; o.matrix_world = Matrix.Identity(4); E[k] = bpy.data.objects.new(k, None); bpy.context.scene.collection.objects.link(E[k])
for k in P: E[k].matrix_world = wm[k]
bpy.context.view_layer.update()
for k in P:
    if par[k]: E[k].parent = E[par[k]]; E[k].matrix_parent_inverse = Matrix.Identity(4); E[k].matrix_basis = wm[par[k]].inverted() @ wm[k]
    P[k].parent = E[k]; P[k].matrix_parent_inverse = Matrix.Identity(4); P[k].matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()
bpy.ops.object.select_all(action='DESELECT')
for m in mats.values():
    for nd in list(m.node_tree.nodes):
        if nd.type == 'TEX_IMAGE': m.node_tree.nodes.remove(nd)
bpy.ops.export_scene.gltf(filepath=f'/tmp/{name}.glb', export_format='GLB', export_yup=True, export_apply=False, export_animations=False, export_extras=False, export_image_format='NONE', export_materials='EXPORT')
print('done', round(time.time() - t0), os.path.getsize(f'/tmp/{name}.glb') // 1024, 'KB')
