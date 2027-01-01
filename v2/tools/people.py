"""The people: a pilot in the seat (`pilotS` with a side stick, `pilotC` with a stick between the knees, heads apart) and the crew chief in parts that swing at the joints; chocks too. Coloured by vertex like shop.py. Origin of the pilots: the eye; of the chief: the ground between the feet. +Y ahead."""
import os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'shop.py')).read(); exec(src.split('L, R_ = ')[0]); exec('def bake(' + src.split('def bake(')[1].split("\nbake('bay'")[0])
C.update(suit=(.070, .082, .052), vest=(.045, .052, .036), glove=(.10, .105, .08), boot=(.012, .012, .012), helmet=(.40, .41, .41), visor=(.012, .010, .009), mask=(.030, .032, .032), skinf=(.36, .19, .12), cover=(.035, .050, .085), hivis=(.27, .29, .012), strip=(.42, .43, .44), cup=(.50, .03, .02), strap=(.13, .135, .11), rope=(.50, .42, .25), black=(.02, .02, .022), hair=(.015, .010, .007), wood2=(.58, .40, .03))
METAL.update(visor=.75, strip=.25); MATS.extend(k for k in C if k not in MATS)

def flesh(caps, mat, tris=900, vox=.014, smooth=6, wrinkle=.004, seed=1):
    """One soft body out of tapered pills: (a, b, radius at a, radius at b[, flatten]) grown together."""
    bm = bmesh.new()
    for q in caps:
        a, b, r1, r2 = A(*q[0]), A(*q[1]), q[2], q[3]; n = max(2, int(np.linalg.norm(b - a) / .03) + 1)
        for i in range(n):
            t = i / (n - 1); p = a + (b - a) * t; r = r1 + (r2 - r1) * t; s = q[4] if len(q) > 4 else (1, 1, 1)
            bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r, matrix=Matrix.Translation(Vector(p)) @ Matrix.Diagonal((*s, 1)))
    me = bpy.data.meshes.new('f'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('f', me); bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = vox; m = o.modifiers.new('s', 'SMOOTH'); m.iterations = smooth; m.factor = .5
    if wrinkle: t = bpy.data.textures.new('w', 'CLOUDS'); t.noise_scale = .055; m = o.modifiers.new('w', 'DISPLACE'); m.texture = t; m.strength = wrinkle * 2; m.mid_level = .5
    d = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(d)); o.modifiers.clear(); o.data = me; k = sum(len(p.vertices) - 2 for p in me.polygons)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / k); d = bpy.context.evaluated_depsgraph_get(); o.data = bpy.data.meshes.new_from_object(o.evaluated_get(d)); o.modifiers.clear(); o['mat'] = mat; clean(o, 70); return o
def ball(c, r, mat, s=(1, 1, 1), n=3, rot=None):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=n, radius=r); bmesh.ops.scale(bm, vec=s, verts=bm.verts); me = bpy.data.meshes.new('b')
    bmesh.ops.transform(bm, matrix=Matrix.Translation(Vector(c)) @ (rot.to_4x4() if rot else Matrix.Identity(4)), verts=bm.verts); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('b', me); bpy.context.scene.collection.objects.link(o); o['mat'] = mat; clean(o, 60); return o

def head35(big):
    """Helmet with visor and mask. big: the F-35's black helmet with its bulged visor."""
    h = [ball((0, -.075, .035), .142, 'black' if big else 'helmet', (.93, 1.06, 1.02)), ball((0, -.045, .0), .1435, 'visor', (.90, 1.0, .74) if not big else (.955, 1.06, .80))]
    h += [flesh([((0, .05, -.055), (0, .085, -.075), .050, .036), ((-.03, .03, -.06), (.03, .03, -.06), .042, .042)], 'mask', 260, .010, 4, 0), hose([(.0, .10, -.085), (.02, .12, -.16), (.08, .09, -.26), (.13, .05, -.34)], .017, 'mask', 8, 5), cyl((0, .10, -.085), (0, .118, -.095), .022, 'grey', 12)]
    for s in (-1, 1): h += [box('x', (s * .125, -.06, -.025), (.03, .07, .085), 'black' if big else 'helmet', .012), cyl((s * .135, -.055, -.03), (s * .146, -.055, -.03), .018, 'grey', 10), hose([(s * .128, -.02, -.05), (s * .09, .03, -.065)], .006, 'strap', 5, 2)]
    h += [box('x', (0, .035, .115), (.05, .05, .028), 'black', .01)] if not big else [box('x', (0, -.02, .165), (.07, .12, .02), 'black', .008)]
    h += [flesh([((0, -.07, -.10), (0, -.06, -.17), .062, .066)], 'skinf', 120, .014, 3, 0)]; return h

def pilot(side):
    hip = [(s * .09, .13, -.56) for s in (-1, 1)]; o = []
    o.append(flesh([((0, .14, -.57), (0, .07, -.40), .125, .135, (1.2, .9, 1)), ((0, .07, -.40), (0, .0, -.25), .135, .12, (1.3, .85, 1)), ((-.15, -.04, -.20), (.15, -.04, -.20), .065, .065)], 'suit', 900, .018, 6, .005))
    o.append(flesh([((-.07, .10, -.44), (-.085, .03, -.24), .10, .085), ((.07, .10, -.44), (.085, .03, -.24), .10, .085), ((-.10, -.02, -.17), (-.06, -.07, -.13), .05, .05), ((.10, -.02, -.17), (.06, -.07, -.13), .05, .05)], 'vest', 700, .018, 6, .004))  # survival vest
    for s in (-1, 1):
        k, a = (s * .17, .56, -.47), (s * .15, .90, -.90); o += [flesh([((s * .09, .12, -.57), k, .095, .072), (k, a, .072, .050)], 'suit', 500, .016, 6, .005), flesh([(a, (s * .15, .99, -.97), .052, .045), ((s * .15, .99, -.97), (s * .15, 1.05, -.90), .045, .038)], 'boot', 200, .014, 4, 0)]
        o += [hose([(s * .05, -.08, -.10), (s * .09, .10, -.22), (s * .075, .185, -.38), (s * .04, .21, -.50)], .013, 'strap', 5, 4), box('x', (s * .085, .165, -.33), (.045, .03, .05), 'black', .008), box('x', (s * .11, .145, -.45), (.085, .05, .09), 'vest', .015)]
        el = (s * .30, .06, -.44); hd = (s * .375, .37, -.435) if side or s < 0 else (.03, .36, -.555)
        if not side and s < 0: hd = (-.37, .37, -.47)
        o += [flesh([((s * .18, -.04, -.20), el, .068, .056), (el, hd, .056, .038)], 'suit', 420, .015, 6, .005), flesh([(hd, tuple(A(*hd) + A(0, .07, .01)), .040, .036), (tuple(A(*hd) + A(0, .07, .01)), tuple(A(*hd) + A(-s * .025, .10, -.03)), .03, .024)], 'glove', 200, .011, 4, 0)]
    o += [box('x', (0, .215, -.50), (.07, .03, .05), 'steel', .01), cyl((0, .225, -.50), (0, .24, -.50), .025, 'grey', 12)]; return o

def chief():
    """Overalls, yellow vest, ear defenders. Parts hang in their joints: shoulder, elbow, hip, knee."""
    t = [flesh([((0, 0, .96), (0, .0, 1.16), .115, .125, (1.3, .9, 1)), ((0, 0, 1.16), (0, -.01, 1.36), .125, .12, (1.35, .85, 1)), ((-.15, -.015, 1.43), (.15, -.015, 1.43), .062, .062), ((0, -.01, 1.46), (0, 0, 1.55), .058, .052)], 'cover', 1000, .018, 7, .006)]
    v = flesh([((0, 0, 1.06), (0, .0, 1.18), .128, .135, (1.3, .92, 1)), ((0, 0, 1.18), (0, -.01, 1.37), .135, .128, (1.35, .88, 1)), ((-.12, -.015, 1.44), (.12, -.015, 1.44), .062, .062)], 'hivis', 800, .018, 7, .004); k0, k1 = MATS.index('hivis'), MATS.index('strip'); t.append(v)
    for z in (1.10, 1.24): t.append(flesh([((-.01, 0, z), (.01, 0, z), .1385, .1385, (1.31, .935, .20))], 'strip', 260, .012, 2, 0))
    t += [flesh([((0, .005, 1.62), (0, .0, 1.70), .083, .092, (.9, 1.05, 1.05)), ((0, .06, 1.60), (0, .085, 1.585), .045, .035), ((0, .09, 1.645), (0, .108, 1.63), .016, .016), ((0, -.005, 1.50), (0, .0, 1.60), .056, .056)], 'skinf', 800, .010, 4, 0), flesh([((0, -.012, 1.715), (0, -.012, 1.745), .097, .088, (.95, 1.08, .9)), ((0, .09, 1.735), (0, .14, 1.725), .055, .045, (1.1, 1, .22))], 'cover', 400, .011, 4, 0), flesh([((-.06, -.06, 1.63), (.06, -.06, 1.63), .045, .045)], 'hair', 100, .014, 3, 0)]
    for s in (-1, 1): t += [cyl((s * .078, .0, 1.655), (s * .122, .0, 1.655), .043, 'cup', 18), cyl((s * .070, .0, 1.655), (s * .080, .0, 1.655), .046, 'black', 18), flesh([((s * .016, .092, 1.668), (s * .052, .080, 1.668), .021, .020, (1, .5, .95))], 'visor', 90, .008, 2, 0), hose([(s * .066, .07, 1.672), (s * .085, .0, 1.675)], .004, 'black', 4, 2)]
    t += [hose([(-.105, 0, 1.69), (-.10, 0, 1.80), (0, 0, 1.845), (.10, 0, 1.80), (.105, 0, 1.69)], .010, 'black', 6, 5), hose([(-.11, .02, 1.63), (-.08, .11, 1.585), (-.02, .125, 1.585)], .005, 'black', 5, 4), ball((-.015, .125, 1.585), .013, 'black', n=1), box('x', (0, .0, .985), (.285, .205, .04), 'black', .015), box('x', (.10, .12, 1.33), (.05, .035, .12), 'black', .008), cyl((.115, .12, 1.39), (.115, .12, 1.50), .005, 'black', 6)]
    P = {'tors': (t, (0, 0, .96))}
    P['upperR'] = ([flesh([((.205, -.01, 1.43), (.235, -.01, 1.14), .066, .050)], 'cover', 320, .014, 6, .006), ball((.205, -.01, 1.425), .066, 'cover', n=2)], (.20, -.01, 1.43))
    P['foreR'] = ([flesh([((.235, -.01, 1.14), (.245, .02, .90), .050, .036)], 'cover', 280, .013, 6, .005), flesh([((.245, .02, .885), (.245, .03, .80), .036, .038, (.7, 1, 1)), ((.245, .035, .80), (.24, .045, .725), .032, .020, (.7, 1, 1)), ((.235, .06, .85), (.225, .085, .79), .015, .012)], 'glove', 260, .010, 4, 0)], (.235, -.01, 1.14))
    P['thighR'] = ([flesh([((.09, 0, .95), (.105, .01, .52), .098, .068)], 'cover', 420, .016, 6, .008), box('x', (.185, .02, .70), (.02, .13, .17), 'cover', .01)], (.09, 0, .95))
    P['shinR'] = ([flesh([((.105, .01, .52), (.11, -.015, .14), .067, .060)], 'cover', 360, .015, 6, .009), flesh([((.11, -.02, .075), (.112, .03, .06), .058, .052), ((.112, .03, .055), (.118, .14, .045), .050, .042, (1, 1, .9))], 'boot', 260, .012, 4, 0), box('x', (.114, .058, .012), (.088, .235, .024), 'black', .011)], (.105, .01, .52)); return P

def chock():
    """Two yellow wedges with their rope, for a wheel that stands at the origin."""
    o = []
    for s in (-1, 1): w = sideprism('w', [(s * .20, 0), (s * .42, 0), (s * .42, .04), (s * .33, .145), (s * .27, .15)], -.17, .17, 'wood2'); w['mat'] = 'wood2'; o += [w, *[box('x', (a * .12, s * .385, .065), (.05, .07, .014), 'black', .003, Matrix.Rotation(-s * .85, 3, 'X')) for a in (-1, 0, 1)]]
    o.append(hose([(.17, -.34, .05), (.24, -.25, .015), (.29, 0, .012), (.24, .25, .015), (.17, .34, .05)], .011, 'rope', 6, 6)); return o

def put(name, parts, at=(0, 0, 0)):
    bake(name, parts); o = bpy.data.objects[name]; o.data.transform(Matrix.Translation(-Vector(at))); o.location = at; o.hide_render = True
if __name__ == '__main__':
    put('pilotS', pilot(True)); put('pilotC', pilot(False)); put('headA', head35(False)); put('headB', head35(True)); put('chock', chock())
    for n, (l, at) in chief().items():
        put(n, l, at)
        if n.endswith('R'): o = bpy.data.objects[n]; m = o.copy(); m.data = o.data.copy(); m.name = n[:-1] + 'L'; m.data.transform(Matrix.Diagonal((-1, 1, 1, 1))); m.data.flip_normals(); m.location.x *= -1; bpy.context.scene.collection.objects.link(m)
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath='/tmp/people.glb', export_format='GLB', export_yup=True, export_materials='EXPORT', export_texcoords=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False); print(os.path.getsize('/tmp/people.glb') // 1024, 'KB')
