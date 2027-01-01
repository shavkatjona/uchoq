"""The alert hangar: three bays open at both ends. Light from sun and sky is baked by Cycles. Axes: +Y = out of the front door, X = along the front."""
import sys, os, math, itertools; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy
from PIL import Image
from jetlib import reset, obj, MATS
from mathutils import Vector, Matrix
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/land'); reset(); W, D, H, RI = 78, 32, 8.5, 12.0
parts = {k: [] for k in ('floor', 'wall', 'sheet', 'steel', 'yellow', 'lamp', 'red', 'door')}
def quad(k, p): parts[k].append([tuple(map(float, q)) for q in p])
def box(k, c, s):
    x, y, z = c; a, b, d = s[0] / 2, s[1] / 2, s[2] / 2; v = [(x + i * a, y + j * b, z + l * d) for i in (-1, 1) for j in (-1, 1) for l in (-1, 1)]
    for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)): quad(k, [v[i] for i in f])
def beam(k, a, b, w, h=None):
    a, b = Vector(a), Vector(b); d = (b - a); l = d.length; d.normalize(); s = d.cross(Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))).normalized(); u = s.cross(d); h = h or w; c = [(a if i else b) + s * (w / 2 * j) + u * (h / 2 * m) for i in (1, 0) for j in (-1, 1) for m in (-1, 1)]
    for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)): quad(k, [c[i] for i in f])
for i in range(13):
    for j in range(6): x0 = -W / 2 + i * 6; y0 = -D / 2 + j * D / 6; quad('floor', [(x0, y0, 0), (x0 + 6, y0, 0), (x0 + 6, y0 + D / 6, 0), (x0, y0 + D / 6, 0)])
roof = lambda x: H + (RI - H) * (1 - abs(x) / (W / 2))
for s in (-1, 1):
    for i in range(8): y0 = -D / 2 - 1 + i * (D + 2) / 8; y1 = y0 + (D + 2) / 8; quad('sheet', [(0, y0, RI), (0, y1, RI), (s * W / 2, y1, H), (s * W / 2, y0, H)]); quad('sheet', [(0, y0, RI + .25), (0, y1, RI + .25), (s * (W / 2 + .6), y1, H + .2), (s * (W / 2 + .6), y0, H + .2)])
    quad('wall', [(s * W / 2, -D / 2, 0), (s * W / 2, D / 2, 0), (s * W / 2, D / 2, 2.6), (s * W / 2, -D / 2, 2.6)]); quad('sheet', [(s * W / 2, -D / 2, 2.6), (s * W / 2, D / 2, 2.6), (s * W / 2, D / 2, H), (s * W / 2, -D / 2, H)])
    quad('wall', [(s * (W / 2 + .3), -D / 2, 0), (s * (W / 2 + .3), D / 2, 0), (s * (W / 2 + .3), D / 2, 2.6), (s * (W / 2 + .3), -D / 2, 2.6)]); quad('sheet', [(s * (W / 2 + .3), -D / 2, 2.6), (s * (W / 2 + .3), D / 2, 2.6), (s * (W / 2 + .3), D / 2, H), (s * (W / 2 + .3), -D / 2, H)])
for e in (-1, 1):  # gables over the doors
    for s in (-1, 1):
        for q in (0, .15): y = e * (D / 2 + q); quad('sheet', [(0, y, 6.9), (s * W / 2, y, 6.9), (s * W / 2, y, H), (0, y, RI)])
    box('steel', (0, e * D / 2, 6.9), (W, .5, .45))
    for x in (-39, -13, 13, 39): box('steel', (x * .992, e * D / 2, 3.4), (.55, .55, 6.9)); box('yellow', (x * .992, e * D / 2, .8), (.6, .6, 1.5))
    for b in (-26, 0, 26):  # doors pushed open to the sides
        for s in (-1, 1):
            for k_ in range(2): box('door', (b + s * (11.55 - .0), e * (D / 2 + .45 + k_ * .25), 3.35), (2.2, .12, 6.6))
for x in (-13, 13):  # walls between the bays
    quad('wall', [(x - .2, -D / 2 + 3, 0), (x - .2, D / 2 - 3, 0), (x - .2, D / 2 - 3, 2.6), (x - .2, -D / 2 + 3, 2.6)]); quad('wall', [(x + .2, -D / 2 + 3, 0), (x + .2, D / 2 - 3, 0), (x + .2, D / 2 - 3, 2.6), (x + .2, -D / 2 + 3, 2.6)]); box('steel', (x, 0, 2.66), (.5, D - 6, .12))
    for y in (-13, 13): box('steel', (x, y, 1.3), (.5, .2, 2.7))
ys = [-15.6, -10.4, -5.2, 0, 5.2, 10.4, 15.6]
for y in ys:  # lattice trusses
    for s in (-1, 1):
        beam('steel', (0, y, RI - .18), (s * W / 2, y, H - .18), .22); beam('steel', (0, y, 7.35), (s * W / 2, y, 7.35), .2); box('steel', (s * (W / 2 - .2), y, H / 2), (.35, .3, H))
        n = 13
        for i in range(n):
            a, b = i * 3, i * 3 + 1.5; beam('steel', (s * a, y, roof(a) - .2), (s * b, y, 7.35), .09); beam('steel', (s * b, y, 7.35), (s * min(39, a + 3), y, roof(min(39, a + 3)) - .2), .09)
    for x in (-13, 13): box('steel', (x, y, 4.9), (.35, .3, 4.9))
for i in range(-6, 7):  # purlins
    x = i * 6; beam('steel', (x, -D / 2, roof(x) - .1), (x, D / 2, roof(x) - .1), .14)
for b in (-26, 0, 26):
    for x in (-5.5, 5.5):
        for y in (-7.8, 0, 7.8): box('lamp', (b + x, y, 7.0), (1.5, .35, .08)); box('steel', (b + x, y, 7.12), (1.6, .45, .14))
# pipes, trays, heaters and the small iron of the building (what stands on the floor comes from shop.py)
for y in (-9.6, 9.6):  # sprinkler mains with their heads
    for s in (-1, 1): beam('red', (s * .2, y, 7.62), (s * 38.6, y, 7.62), .09)
    for i in range(-12, 13): box('red', (i * 3, y, 7.52), (.03, .03, .16)); box('steel', (i * 3, y, 7.43), (.07, .07, .02))
for x in (-38.4, -13.6, 12.4, 38.2): box('steel', (x, 0, 7.18), (.3, D - 1, .05)); box('steel', (x - .15, 0, 7.22), (.02, D - 1, .1)); box('steel', (x + .15, 0, 7.22), (.02, D - 1, .1))
for b in (-26, 0, 26):
    for s in (-1, 1):  # glowing-tube heaters under the roof, with their hoods
        box('door', (b + s * 9.4, 0, 6.7), (.55, 9, .05)); box('door', (b + s * 9.4 - .27, 0, 6.64), (.03, 9, .14)); box('door', (b + s * 9.4 + .27, 0, 6.64), (.03, 9, .14)); beam('steel', (b + s * 9.4 - .1, -4.4, 6.62), (b + s * 9.4 - .1, 4.4, 6.62), .07); beam('steel', (b + s * 9.4 + .1, -4.4, 6.62), (b + s * 9.4 + .1, 4.4, 6.62), .07); box('red', (b + s * 9.4, 4.7, 6.66), (.3, .4, .25))
        for y in (-4, 4): beam('steel', (b + s * 9.4, y, 6.7), (b + s * 9.4, y, 7.35), .02)
    for e in (-1, 1):  # ribs, rails and rollers of the doors
        for s in (-1, 1):
            for k_ in range(2):
                y = e * (D / 2 + .45 + k_ * .25); x = b + s * 11.55
                for q in (-1.05, -.35, .35, 1.05): box('door', (x + q, y - e * .08, 3.35), (.07, .05, 6.5))
                for z in (.12, 1.7, 3.3, 4.9, 6.55): box('door', (x, y - e * .08, z), (2.16, .05, .09))
        box('steel', (b, e * (D / 2 + .57), .012), (25.4, .5, .02))
for y in ys:  # base plates, gussets and bolts of the posts
    for s in (-1, 1):
        box('steel', (s * (W / 2 - .2), y, .03), (.6, .55, .05)); beam('steel', (s * (W / 2 - .25), y, 6.2), (s * (W / 2 - 1.6), y, 7.35), .12)
        for a in (-.22, .22): box('steel', (s * (W / 2 - .2) - s * .25, y + a * .9, .07), (.05, .05, .05))
for s in (-1, 1):
    for z in (3.4, 5.0, 6.6): box('steel', (s * (W / 2 - .06), 0, z), (.1, D, .14))
    beam('steel', (s * (W / 2 - .3), 7.6, 2.5), (s * (W / 2 - .3), 7.6, 7.4), .05); beam('steel', (s * (W / 2 - .3), 7.8, 2.5), (s * (W / 2 - .3), 7.8, 7.4), .05)
objs = []
for k, q in parts.items():
    V, F = [], []
    for p in q: F.append(tuple(range(len(V), len(V) + 4))); V += p
    me = bpy.data.meshes.new(k); me.from_pydata(V, [], F); o = bpy.data.objects.new(k, me); bpy.context.scene.collection.objects.link(o); m = bpy.data.materials.new(k); m.use_nodes = True; objs.append(o); me.materials.append(m)
    c = dict(floor=(.33, .34, .33), wall=(.55, .56, .54), sheet=(.55, .57, .58), steel=(.35, .38, .40), yellow=(.7, .45, .03), lamp=(1, 1, 1), red=(.5, .03, .02), door=(.28, .33, .36))[k]; bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = (*c, 1); bs.inputs['Roughness'].default_value = .7
    if k == 'lamp': bs.inputs['Emission Color'].default_value = (1, .96, .88, 1); bs.inputs['Emission Strength'].default_value = 22
    uv = me.uv_layers.new(name='UVMap').data  # metres, for the repeating textures
    for p in me.polygons:
        n = p.normal
        for li in p.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co; uv[li].uv = (v.x, v.y) if abs(n.z) > .6 else ((v.y, v.z) if abs(n.x) > .6 else (v.x, v.z))
    if k == 'sheet':
        for p in me.polygons:
            for li in p.loop_indices: v = me.vertices[me.loops[li].vertex_index].co; uv[li].uv = (v.y, v.x) if abs(p.normal.z) > .6 else uv[li].uv
    me.uv_layers.new(name='light')
FL = next(o for o in objs if o.name == 'floor'); rest = [o for o in objs if o is not FL]  # the floor has a light picture of its own, one piece without seams
for l in FL.data.loops: v = FL.data.vertices[l.vertex_index].co; FL.data.uv_layers['light'].data[l.index].uv = (v.x / W + .5, v.y / D + .5)
bpy.ops.object.select_all(action='DESELECT')
for o in rest: o.data.uv_layers.active_index = 1; o.select_set(True)
FL.data.uv_layers.active_index = 1
bpy.context.view_layer.objects.active = rest[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=0); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
for o in rest:
    s = {'steel': .22, 'lamp': .3, 'yellow': .5, 'red': .5, 'sheet': .55}.get(o.name); u = o.data.uv_layers['light'].data
    if s:
        for d in u: d.uv = d.uv * s
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=.0015, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT')
if '--night' in sys.argv:  # packing does not come out the same twice: the corners take their places in the picture from the glb the game has (argument after --night, before pack.mjs)
    was = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=sys.argv[sys.argv.index('--night') + 1]); new = [o for o in bpy.data.objects if o not in was]; at = lambda v: (round(v.x, 2), round(v.y, 2), round(v.z, 2)); side = lambda n: (round(n.x, 1) + 0., round(n.y, 1) + 0., round(n.z, 1) + 0.); D_ = {}; miss = 0
    for o in new:
        if o.type != 'MESH' or len(o.data.uv_layers) < 2: continue
        me = o.data; M = o.matrix_world; u = me.uv_layers[1].data
        for p in me.polygons:
            q = [M @ me.vertices[me.loops[i].vertex_index].co for i in p.loop_indices]; n = (q[1] - q[0]).cross(q[2] - q[0]).normalized(); D_.setdefault((me.materials[0].name.split('.')[0], frozenset(at(v) for v in q)), []).append((n, {at(v): tuple(u[i].uv) for v, i in zip(q, p.loop_indices)}))
    for o in rest:
        me = o.data; M = o.matrix_world; u = me.uv_layers['light'].data
        for p in me.polygons:
            q = {at(M @ me.vertices[me.loops[i].vertex_index].co): i for i in p.loop_indices}; got = {}
            for c in itertools.combinations(q, 3):
                l = D_.get((me.materials[0].name, frozenset(c)), [])
                for n, t in l:
                    if n.dot(p.normal) > .9: got.update(t); break
            if len(got) < len(q): miss += 1; continue
            for k, i in q.items(): u[i].uv = got[k]
    print('corners not found', miss, 'of', sum(len(o.data.polygons) for o in rest), flush=True)
    for o in new: bpy.data.objects.remove(o)
# ground outside throws light in
me = bpy.data.meshes.new('g'); me.from_pydata([(-300, -300, -.02), (300, -300, -.02), (300, 300, -.02), (-300, 300, -.02)], [], [(0, 1, 2, 3)]); g = bpy.data.objects.new('g', me); bpy.context.scene.collection.objects.link(g); m = bpy.data.materials.new('g'); m.use_nodes = True; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.38, .36, .32, 1); me.materials.append(m)
sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.42, .62, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
# the front looks to 166.6 degrees, the sun stands at 128 degrees, 38 high
rel = math.radians(166.6 - 128); el = math.radians(38); d = Vector((math.sin(rel) * -1 * math.cos(el), math.cos(rel) * math.cos(el), math.sin(el))); d.x = -d.x if '--flip' in sys.argv else d.x
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.6; sun.data.angle = .009; sun.data.color = (1, .95, .87); sun.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); sc.collection.objects.link(sun)
S = 1024 if '--fast' in sys.argv or '--night' in sys.argv else 2048; img = bpy.data.images.new('lm', S, S, float_buffer=True); sc.render.engine = 'CYCLES'; sc.cycles.samples = 24 if S == 1024 else 40; sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 5; sc.cycles.use_denoising = False
from scipy.ndimage import median_filter, gaussian_filter
bk = sc.render.bake; bk.use_pass_direct = bk.use_pass_indirect = True; bk.use_pass_color = False; bg = w.node_tree.nodes['Background'].inputs[1]; lamp = bpy.data.materials['lamp'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength']; lit = lamp.default_value
NIGHT = '--night' in sys.argv  # the lamps alone, six times as strong so that the picture uses its range; the corners' places in the picture stay as they are, so the glb need not be made again
def light(group, X, Y, samples, soft, name):
    im = bpy.data.images.new(name, X, Y, float_buffer=True); bpy.ops.object.select_all(action='DESELECT')
    for o in group: o.select_set(True); nt = o.data.materials[0].node_tree; n = nt.nodes.new('ShaderNodeTexImage'); n.image = im; nt.nodes.active = n
    bpy.context.view_layer.objects.active = group[0]; got = []
    if NIGHT: bg.default_value = 0; sun.data.energy = 0; lamp.default_value = lit * 6; sc.cycles.samples = samples; bpy.ops.object.bake(type='DIFFUSE', margin=4, use_clear=True); one = np.array(im.pixels[:], np.float32).reshape(Y, X, 4)[..., :3]
    if NIGHT and group[0] is not FL:  # single sheets look outwards, where no lamp is: their other side too, the brighter one counts
        for o in group: o.data.flip_normals()
        bpy.ops.object.bake(type='DIFFUSE', margin=4, use_clear=True); two = np.array(im.pixels[:], np.float32).reshape(Y, X, 4)[..., :3]; print('other side brighter', (two.max(2) > one.max(2) * 1.5 + .02).mean()); one = np.maximum(one, two)
    if NIGHT: got = [one, one * 0]; print('mean', one.mean((0, 1)), one.max())
    for day in () if NIGHT else (1, 0):  # second time the sun alone: it comes from the game, with the jets' shadows; here only what it throws back
        bg.default_value = .55 * day; lamp.default_value = lit * day; bk.use_pass_indirect = bool(day); sc.cycles.samples = samples if day else 24; bpy.ops.object.bake(type='DIFFUSE', margin=4, use_clear=True); got.append(np.array(im.pixels[:], np.float32).reshape(Y, X, 4)[..., :3])
    bk.use_pass_indirect = True; bg.default_value = .55; lamp.default_value = lit; a = np.maximum(0, got[0] - got[1]); a = np.stack([median_filter(a[..., c], 3) for c in range(3)], 2)
    if soft: a = np.stack([gaussian_filter(a[..., c], soft, mode='nearest') for c in range(3)], 2)
    a = np.sqrt(np.clip(a / 4, 0, 1)); Image.fromarray((a * 255 + .5).astype('u1')[::-1]).save(f'{OUT}/{name}.webp', quality=90 if soft else 86, method=6); print(name, os.path.getsize(f'{OUT}/{name}.webp') // 1024)  # the game squares it and multiplies by four
k_ = .25 if '--fast' in sys.argv else 1; n_ = '-night' if NIGHT else ''; light([FL], 1024, 420, int(900 * k_), 2.2, 'hangar-floor' + n_); light(rest, S, S, int((120 if NIGHT else 130) * k_), 0, 'hangar-light' + n_)
if NIGHT: sys.exit()
for o in (g, sun): bpy.data.objects.remove(o)
for m in bpy.data.materials:
    for n in list(m.node_tree.nodes):
        if n.type == 'TEX_IMAGE': m.node_tree.nodes.remove(n)
for o in objs: o.data.uv_layers.active_index = 0
bpy.ops.export_scene.gltf(filepath='/tmp/hangar.glb', export_format='GLB', export_yup=True, export_image_format='NONE', export_materials='EXPORT'); print('glb', os.path.getsize('/tmp/hangar.glb') // 1024)
