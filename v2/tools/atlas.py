"""One sheet of pictures for many objects: lays them out, finds the place under every texel, bakes the soft shade, saves colour, normal and occlusion/roughness/metal."""
import time
from detail import *
from PIL import Image
from scipy.ndimage import gaussian_filter, distance_transform_edt
def kinds(o):
    a = o.data.attributes.get('kind'); v = np.full(len(o.data.polygons), MATS.index(o['mat']) if o['mat'] in MATS else 0, np.int32)
    if a: a.data.foreach_get('value', v)
    return v
def srgb(h): v = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255; return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
class Atlas:
    def __init__(s, objs, N, small={}, margin=.0012, angle=72):
        s.N, s.objs = N, objs; t0 = time.time(); m = s.mat = bpy.data.materials.new('sheet'); m.use_nodes = True; bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            k = kinds(o); a = o.data.attributes.get('kind') or o.data.attributes.new('kind', 'INT', 'FACE'); a.data.foreach_set('value', k)
            o.data.materials.clear(); o.data.materials.append(m); o.data.polygons.foreach_set('material_index', np.zeros(len(k), np.int32)); o.data.uv_layers.new(name='UVMap'); o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=0, area_weight=.3, correct_aspect=True, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
        for o in objs:
            k = kinds(o); uv = np.zeros(len(o.data.loops) * 2); o.data.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); nz = np.zeros(len(k) * 3); o.data.polygons.foreach_get('normal', nz); nz = nz.reshape(-1, 3)[:, 2]
            ls = np.zeros(len(k), int); lt = np.zeros(len(k), int); o.data.polygons.foreach_get('loop_start', ls); o.data.polygons.foreach_get('loop_total', lt); f = np.array([small.get(MATS[i], 1.) for i in k]) * (np.where(nz < -.8, .5, 1)) * o.get('dens', 1.); uv *= np.repeat(f, lt)[:, None]; o.data.uv_layers[0].data.foreach_set('uv', uv.ravel())
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=margin, rotate=True, scale=True, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); print('uv', round(time.time() - t0)); s.raster(); print('raster', round(time.time() - t0), 'filled', round(float(s.mask.mean()), 2), 'texel mm', round(s.px * 1000, 1))
    def raster(s):
        N = s.N; pos = np.zeros((N, N, 3), np.float32); nor = np.zeros((N, N, 3), np.float32); kind = np.full((N, N), -1, np.int8); part = np.full((N, N), -1, np.int16); E = []
        for oi, o in enumerate(s.objs):
            me = o.data; me.calc_loop_triangles(); n = len(me.loop_triangles); L = np.zeros(n * 3, int); me.loop_triangles.foreach_get('loops', L); VI = np.zeros(n * 3, int); me.loop_triangles.foreach_get('vertices', VI); pg = np.zeros(n, int); me.loop_triangles.foreach_get('polygon_index', pg)
            co = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); nl = np.zeros(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nl); nl = nl.reshape(-1, 3); uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) * N - .5; k = kinds(o); L = L.reshape(-1, 3); VI = VI.reshape(-1, 3)
            for t in range(n):
                a, b, c = uv[L[t]]; x0, x1 = int(max(0, math.floor(min(a[0], b[0], c[0])))), int(min(N - 1, math.ceil(max(a[0], b[0], c[0])))); y0, y1 = int(max(0, math.floor(min(a[1], b[1], c[1])))), int(min(N - 1, math.ceil(max(a[1], b[1], c[1])))); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
                if abs(d) < 1e-9: continue
                X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1)); w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; e = .02 if abs(d) > 8 else .3; q = (w1 > -e) & (w2 > -e) & (w1 + w2 < 1 + e)
                if not q.any(): continue
                Yq, Xq = Y[q], X[q]; W = np.stack([1 - w1[q] - w2[q], w1[q], w2[q]], 1); P = co[VI[t]]; pos[Yq, Xq] = W @ P; nor[Yq, Xq] = W @ nl[L[t]]; kind[Yq, Xq] = k[pg[t]]; part[Yq, Xq] = oi
                if abs(d) > 200: E.append(math.sqrt(np.linalg.norm(np.cross(P[1] - P[0], P[2] - P[0])) / abs(d)))
        s.pos, s.nor, s.kind, s.part = pos, nor / np.maximum(1e-6, np.linalg.norm(nor, axis=2, keepdims=True)), kind, part; s.mask = kind >= 0; s.px = float(np.median(E)); s.x, s.y, s.z = (pos[..., i] for i in range(3)); s.nx, s.ny, s.nz = (s.nor[..., i] for i in range(3)); s.names = [o.name for o in s.objs]
    def isp(s, *w): return np.isin(s.part, [i for i, n in enumerate(s.names) if n in w])
    def K(s, *w): return np.isin(s.kind, [MATS.index(q) for q in w])
    def shade(s, dist=1.6, samples=32, AN=1024):
        sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = False; img = bpy.data.images.new('ao', AN, AN, float_buffer=True); w = bpy.data.worlds.new('w'); sc.world = w; w.light_settings.distance = dist
        nd = s.mat.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = img; s.mat.node_tree.nodes.active = nd; bpy.ops.object.select_all(action='DESELECT')
        for o in s.objs: o.select_set(True)
        bpy.context.view_layer.objects.active = s.objs[0]; bpy.ops.object.bake(type='AO', margin=3, use_clear=True); ao = np.array(img.pixels[:], np.float32).reshape(AN, AN, 4)[..., 0]; ao = np.asarray(Image.fromarray(ao).resize((s.N, s.N), Image.BICUBIC)); m = s.mask.astype(np.float32); g = gaussian_filter(np.clip(ao, 0, 1) * m, 1.1) / np.maximum(1e-3, gaussian_filter(m, 1.1)); s.ao = np.where(s.mask, g, 1); s.mat.node_tree.nodes.remove(nd); return s.ao
    def noise(s, size, seed, squash=(1, 1, 1)):
        r = np.random.default_rng(seed); G = r.random((32, 32, 32), np.float32); p = s.pos / (A(*squash) * size) + s.part[..., None] * 7.3; i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); o = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): o = o + G[(i[..., 0] + a) % 32, (i[..., 1] + b) % 32, (i[..., 2] + c) % 32] * (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
        return o
    def fbm(s, size, seed, n=4, **k): return sum(s.noise(size / 2 ** i, seed + i, **k) * .5 ** (i + 1) for i in range(n)) / (1 - .5 ** n)
    def dist(s, u, v, pts, closed=False):
        """How far each texel, seen along one axis as (u, v), is from a line of points."""
        d = np.full(u.shape, 9., np.float32); P = list(pts) + ([pts[0]] if closed else [])
        for a, b in zip(P, P[1:]): ex, ey = b[0] - a[0], b[1] - a[1]; t = np.clip(((u - a[0]) * ex + (v - a[1]) * ey) / (ex * ex + ey * ey + 1e-9), 0, 1); d = np.minimum(d, np.hypot(u - a[0] - t * ex, v - a[1] - t * ey))
        return d
    def save(s, path, base, rough, metal, height, alpha=None, strength=1., q=(86, 90, 80), half=True):
        idx = distance_transform_edt(~s.mask, return_distances=False, return_indices=True); fill = lambda a: a[idx[0], idx[1]]; enc = lambda a: np.where((a := np.clip(a, 0, 1)) <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
        gy, gx = np.gradient(fill(height)); gx = np.where(s.mask, gx, 0); gy = np.where(s.mask, gy, 0); print('height', float(np.nanmin(height)), float(np.nanmax(height)), np.isnan(height).sum(), 'px', s.px, float(np.abs(gx).max())); n = np.stack([-gx * strength / s.px, -gy * strength / s.px, np.ones_like(gx)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True); c = enc(fill(base)); c = np.dstack([c, fill(alpha)]) if alpha is not None else c
        for f, a, k in (('color', c, q[0]), ('normal', n * .5 + .5, q[1]), ('orm', np.stack([fill(s.ao), fill(rough), fill(metal)], 2), q[2])):
            im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)[::-1]); full = s.N if f != 'orm' else s.N // 2
            for z, t in ((full, ''), (full // 2, '-s')) if half else ((full, ''),): g = f'{path}-{f}{t}.webp'; (im if z == s.N else Image.merge(im.mode, [b.resize((z, z), 3) for b in im.split()])).save(g, quality=k, method=5, exact=True); print(os.path.basename(g), os.path.getsize(g) // 1024, 'KB')
def less(o, name, ratio):
    c = copy(o, name); m = c.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; bpy.context.view_layer.update(); c.data = bpy.data.meshes.new_from_object(c.evaluated_get(bpy.context.evaluated_depsgraph_get())); c.modifiers.clear(); return c
def export(path, objs):
    for o in objs:
        a = o.data.attributes.get('kind')
        if a: o.data.attributes.remove(a)
        o.data.validate()
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_animations=False, export_extras=False, export_image_format='NONE', export_materials='EXPORT'); print(path, os.path.getsize(path) // 1024, 'KB')
import os
