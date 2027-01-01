"""Village houses and yards. Each is modelled in full (sunk windows, sheets of the roof, pipes, sheds), then looked at straight on, face by face; those pictures, painted with dirt and wear, go on a light body of a few dozen triangles. python homes.py [2048]  (bpy 4.5)
Writes public/land/homes.json, homes-color.webp, homes-color-s.webp. Alpha: 1 takes the roof's colour, .5 the wall's, 0 keeps its own. X along the street, the front towards -Y, Z up."""
import sys, os, json, time; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parts import *
from mathutils.bvhtree import BVHTree
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
N = int(sys.argv[1]) if len(sys.argv) > 1 else 2048; HERE = os.path.dirname(os.path.abspath(__file__))
for k in ('wall', 'foot', 'slate', 'sheet', 'pan', 'tin', 'plank', 'pipe', 'clay', 'brick', 'door', 'gate', 'straw', 'leaf', 'cloth', 'earth', 'inside', 'pole', 'coal'): MATS.append(k); COL[k] = (.5, .5, .5)
reset(); TYPES = []
class Home:
    """o: the full model. cards: faces of the light body, each with its own picture. near: cards and little boxes drawn only from close by."""
    def __init__(s, name, L, W, H, top): s.name, s.dim, s.o, s.cards, s.boxes = name, (L, W, H, top), [], [], []; TYPES.append(s)
    def box(s, c, d, m, r=0, rot=None, low=False):
        s.o.append(box('b', c, d, m, r, rot))
        if low: s.boxes.append((c, d, m))
    def card(s, o, u, v, poly=None, off=.14, near=False, dens=1.):
        """A flat face: corner o, its sides u and v; seen from u x v. poly: corners as parts of u and v."""
        s.cards.append(dict(o=A(*o), u=A(*u), v=A(*v), poly=poly or [(0, 0), (1, 0), (1, 1), (0, 1)], off=off, near=near, dens=dens))
    def body(s, x0, x1, y0, y1, h, rise=0, m='wall', along='x', near=False, foot=True, gable=None, faces='fblr'):
        """Walls, with a pointed top when rise is given; `along`: how the ridge runs."""
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        if rise and along == 'x': w = sideprism('w', [(y0, 0), (y1, 0), (y1, h), (cy, h + rise), (y0, h)], x0, x1, m)
        elif rise: w = obj('w', [(x, y, z) for y in (y0, y1) for x, z in ((x0, 0), (x1, 0), (x1, h), (cx, h + rise), (x0, h))], [(0, 1, 2, 3, 4), (9, 8, 7, 6, 5)] + [(i, i + 5, (i + 1) % 5 + 5, (i + 1) % 5) for i in range(5)], mat=m)
        else: w = box('w', (cx, cy, h / 2), (x1 - x0, y1 - y0, h), m)
        bm = bmesh.new(); bm.from_mesh(w.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(w.data); bm.free(); s.o.append(w); q = h / (h + rise)
        if foot: s.box((cx, cy, .20), (x1 - x0 + .12, y1 - y0 + .12, .46), 'foot')
        P = [(0, 0), (1, 0), (1, q), (.5, 1), (0, q)] if rise else None; X, Y, e = along == 'x', along != 'x', 0
        if 'f' in faces: s.card((x0, y0, e), (x1 - x0, 0, 0), (0, 0, h + (rise if Y else 0)), P if Y else None, near=near)
        if 'b' in faces: s.card((x1, y1, e), (x0 - x1, 0, 0), (0, 0, h + (rise if Y else 0)), P if Y else None, near=near)
        if 'r' in faces: s.card((x1, y0, e), (0, y1 - y0, 0), (0, 0, h + (rise if X else 0)), P if X else None, near=near)
        if 'l' in faces: s.card((x0, y1, e), (0, y0 - y1, 0), (0, 0, h + (rise if X else 0)), P if X else None, near=near)
        if gable and rise: # boards or bare brick in the gable
            for a in ((x0, 1), (x1, -1)) if X else ((y0, 1), (y1, -1)):
                T = [(y0 + .05, h), (y1 - .05, h), (cy, h + rise - .03)] if X else [(x0 + .05, h), (x1 - .05, h), (cx, h + rise - .03)]; g = sideprism('g', T, a[0] - .03 * a[1], a[0] + .05 * a[1], gable) if X else obj('g', [(x, y, z) for y in (a[0] - .03 * a[1], a[0] + .05 * a[1]) for x, z in T], [(0, 1, 2), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], mat=gable); s.o.append(g)
        return w
    def slab(s, a, b, c, d, m, t=.07, near=False, under=True):
        """One slope of a roof through four corners, seen from above anticlockwise; a to b runs along the eave."""
        a, b, c, d = A(*a), A(*b), A(*c), A(*d); n = np.cross(b - a, d - a); n /= np.linalg.norm(n); V = [*(p for p in (a, b, c, d)), *(p - n * t for p in (a, b, c, d))]; F = [(0, 1, 2, 3), (7, 6, 5, 4)] + [(i, i + 4, (i + 1) % 4 + 4, (i + 1) % 4) for i in range(4)]; o = obj('r', V, F, mat=m, sharp=5); s.o.append(o); setkind(o, lambda p, q: abs(Vector(q).dot(Vector(n))) < .5 or Vector(q).dot(Vector(n)) < -.5, 'plank')
        u = b - a; L = np.linalg.norm(u); u /= L; v = np.cross(n, u); h = max((c - a) @ v, (d - a) @ v); P = [(((p - a) @ u) / L, ((p - a) @ v) / h) for p in (a, b, c, d)]; P = [q for i, q in enumerate(P) if i == 0 or np.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) > 1e-4]; lo = min(0, *(q[0] for q in P)); hi = max(1, *(q[0] for q in P)); P = [((q[0] - lo) / (hi - lo), q[1]) for q in P]; s.card(a + u * L * lo, u * L * (hi - lo), v * h, P, off=.35, near=near, dens=.8)
        if under: s.card(b - n * t, -u * L, v * h, [(1 - q[0], q[1]) for q in P][::-1] if lo == 0 and hi == 1 else None, off=.05, near=True, dens=.25); e = (a + b) / 2 - n * t / 2; s.edge(a, b, n, t)
    def edge(s, a, b, n, t): s.card(a - n * (t + .05), b - a, n * (t + .05), off=.1, near=True, dens=.5); s.o.append(obj('e', [*(p + q for p in (a, b) for q in (np.cross(n, (b - a) / np.linalg.norm(b - a)) * -.02, np.cross(n, (b - a) / np.linalg.norm(b - a)) * -.02 - n * (t + .05), -n * (t + .05), 0 * n))], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (0, 3, 2, 1), (4, 5, 6, 7)], mat='plank'))
    def gable(s, x0, x1, y0, y1, h, rise, m, over=.5, side=.45, along='x', near=False):
        h += .10 # the sheets lie on battens, above the walls
        if along == 'x':
            cy = (y0 + y1) / 2; d = over * rise / (cy - y0); s.slab((x0 - side, y0 - over, h - d), (x1 + side, y0 - over, h - d), (x1 + side, cy, h + rise), (x0 - side, cy, h + rise), m, near=near); s.slab((x1 + side, y1 + over, h - d), (x0 - side, y1 + over, h - d), (x0 - side, cy, h + rise), (x1 + side, cy, h + rise), m, near=near); s.o.append(tube('ri', (x0 - side, cy, h + rise), (x1 + side, cy, h + rise), .09, n=8, mat=m))
        else:
            cx = (x0 + x1) / 2; d = over * rise / (cx - x0); s.slab((x1 + over, y0 - side, h - d), (x1 + over, y1, h - d), (cx, y1, h + rise), (cx, y0 - side, h + rise), m, near=near); s.slab((x0 - over, y1, h - d), (x0 - over, y0 - side, h - d), (cx, y0 - side, h + rise), (cx, y1, h + rise), m, near=near); s.o.append(tube('ri', (cx, y0 - side, h + rise), (cx, y1, h + rise), .09, n=8, mat=m))
    def hip(s, x0, x1, y0, y1, h, rise, m, over=.55):
        x0 -= over; x1 += over; y0 -= over; y1 += over; cy = (y0 + y1) / 2; k = (y1 - y0) / 2; z = h - .02; rise += .1; a, b = (x0 + k, cy, h + rise), (x1 - k, cy, h + rise); s.slab((x0, y0, z), (x1, y0, z), b, a, m); s.slab((x1, y1, z), (x0, y1, z), a, b, m); s.slab((x1, y0, z), (x1, y1, z), b, b, m); s.slab((x0, y1, z), (x0, y0, z), a, a, m); s.o += [tube('ri', p, q, .07, n=8, mat=m) for p, q in ((a, b), ((x0, y0, z), a), ((x0, y1, z), a), ((x1, y0, z), b), ((x1, y1, z), b))]
    def hole(s, w, c, d): cut(w, box('c', c, d, 'inside')); setkind(w, lambda p, q: all(abs(p[i] - c[i]) < d[i] / 2 + .002 for i in range(3)) and max(abs(p[i] - c[i]) / d[i] for i in range(3)) > .499 and (abs(p[1] - c[1]) < d[1] / 2 - .001 or abs(p[0] - c[0]) < d[0] / 2 - .001), 'inside') if False else None
    def window(s, w, x, y, z, wd=1.35, ht=1.35, f=-1, m='white', ax=1, curtain=True):
        """Sunk window on the face that looks along f on axis ax."""
        P = lambda a, d, h: (a, y - f * d, h) if ax else (x - f * d, a, h); S_ = lambda a, d, h: (a, d, h) if ax else (d, a, h); c = x if ax else y; s.hole(w, P(c, .0, z), S_(wd, .30, ht)); B_ = lambda p, q, m, r=0: s.box(p, q, m, r)
        B_(P(c, .145, z), S_(wd, .01, ht), 'glass'); [B_(P(c + q * (wd / 2 - .04), .11, z), S_(.08, .07, ht), m) for q in (-1, 1)]; [B_(P(c, .11, z + q * (ht / 2 - .04)), S_(wd, .07, .08), m) for q in (-1, 1)]; [B_(P(c + q, .115, z), S_(.06, .05, ht), m) for q in ((-wd / 6, wd / 6) if wd > 1.5 else (0,))]; B_(P(c, .115, z + ht * .22), S_(wd, .05, .05), m); B_(P(c, -.05, z - ht / 2 - .03), S_(wd + .16, .18, .06), 'tin')
        [B_(P(c + q * (wd / 2 + .07), -.015, z), S_(.14, .05, ht + .28), 'foot') for q in (-1, 1)] if s.trim else None; B_(P(c, -.015, z + ht / 2 + .07), S_(wd, .05, .14), 'foot') if s.trim else None
    trim = False
    def door(s, w, x, y, wd=1.0, ht=2.1, f=-1, m='door', ax=1, z0=.35):
        P = lambda a, d, h: (a, y - f * d, h) if ax else (x - f * d, a, h); S_ = lambda a, d, h: (a, d, h) if ax else (d, a, h); c = x if ax else y; s.hole(w, P(c, 0, z0 + ht / 2), S_(wd, .30, ht)); s.box(P(c, .13, z0 + ht / 2), S_(wd, .04, ht), m); [s.box(P(c + q * wd * .24, .105, z0 + ht * h), S_(wd * .36, .03, ht * .34), m, .012) for q in (-1, 1) for h in (.28, .72)]; s.box(P(c, -.35, .14), S_(wd + .8, .75, .28), 'foot'); s.box(P(c, -.6, .08), S_(wd + .8, .9, .16), 'foot')
    def chimney(s, x, y, z0, z1, w=.5): s.box((x, y, (z0 + z1) / 2), (w, w, z1 - z0), 'brick', low=True); s.box((x, y, z1), (w + .14, w + .14, .10), 'foot', low=False); s.box((x, y, z1 + .04), (w - .2, w - .2, .06), 'coal')
    def gas(s, x0, x1, y, h, drops): s.o.append(hose([(x0, y - .08, h), (x1, y - .08, h)], .03, 'pipe', 6)); s.o += [hose([(x, y - .08, h), (x, y - .08, .7), (x, y, .7)], .025, 'pipe', 6, 1) for x in drops]
    def shed(s, x0, x1, y0, y1, hl, hh, m, rm, low='f', near=True, faces='fblr', over=.25):
        """A lean-to or a shed: one slope, low at the front or an end."""
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; f = low == 'f'; V = [(x, y, 0) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]; z = (lambda x, y: hl + (hh - hl) * ((y - y0) / (y1 - y0) if f else (x1 - x) / (x1 - x0) if low == 'r' else (x - x0) / (x1 - x0))); V += [(x, y, z(x, y)) for x, y, _ in V]; w = obj('s', V, [(3, 2, 1, 0), (4, 5, 6, 7)] + [(i, (i + 1) % 4, (i + 1) % 4 + 4, i + 4) for i in range(4)], mat=m, sharp=5); s.o.append(w)
        for k, a, b in (('f', 0, 1), ('r', 1, 2), ('b', 2, 3), ('l', 3, 0)):
            if k in faces: p, q = A(*V[a]), A(*V[b]); za, zb = V[a + 4][2], V[b + 4][2]; M = max(za, zb); s.card(p, q - p, (0, 0, M), [(0, 0), (1, 0), (1, zb / M), (0, za / M)], near=near)
        o = over; X0, X1, Y0, Y1 = x0 - (o if low != 'r' else 0), x1 + (o if low != 'l' else 0), y0 - o, y1 + (0 if f else o); g = lambda x, y: (x, y, z(x, y) + .07)
        if f: s.slab(g(X0, Y0), g(X1, Y0), g(X1, Y1), g(X0, Y1), rm, .05, near=near)
        elif low == 'r': s.slab(g(X1, Y0), g(X1, Y1), g(X0, Y1), g(X0, Y0), rm, .05, near=near)
        else: s.slab(g(X0, Y1), g(X0, Y0), g(X1, Y0), g(X1, Y1), rm, .05, near=near)
        return w
    def dish(s, x, y, z): s.o += [lathe('d', [(0, 0), (.03, .2), (.10, .36), (.09, .36), (.02, .2)], (x, y, z), (.3, -.8, .5), 18, 'white'), tube('dp', (x, y + .05, z - .05), (x, y + .3, z - .3), .02, n=6, mat='stl')]

def slate():
    s = Home('slate', 12.6, 7.4, 3.05, 5.0); w = s.body(-6.3, 6.3, -3.7, 3.7, 3.05, 1.95, gable='plank')
    for x in (-5.0, -2.9, 2.5, 4.7): s.window(w, x, -3.7, 1.72)
    s.door(w, -.3, -3.7); [s.window(w, x, 3.7, 1.8, 1.1, 1.1, 1) for x in (-3.5, 2.8)]; s.window(w, -6.3, .6, 1.75, f=-1, ax=0); s.gable(-6.3, 6.3, -3.7, 3.7, 3.05, 1.95, 'slate'); s.chimney(2.0, .9, 3.9, 5.75); s.gas(-6.2, 6.0, -3.7, 2.7, (1.2, 5.9)); s.dish(5.6, -3.95, 2.3); q = s.shed(6.25, 9.0, -2.6, 2.9, 2.0, 2.6, 'clay', 'tin', 'r', faces='fbr'); s.door(q, 7.3, -2.6, .9, 1.8, m='plank', z0=.02); s.box((-.3, -4.5, 2.62), (2.2, 1.7, .06), 'tin', rot=Matrix.Rotation(.12, 3, 'X')); s.slab((-1.4, -5.3, 2.55), (.8, -5.3, 2.55), (.8, -3.72, 2.8), (-1.4, -3.72, 2.8), 'tin', .04, near=True); [s.box((x, -5.15, 1.27), (.08, .08, 2.55), 'pole', low=True) for x in (-1.3, .7)]; s.box((3.6, -3.95, 1.95), (.8, .32, .55), 'white', .02)
def ayvan():
    s = Home('ayvan', 14.2, 8.0, 3.15, 5.25); w = s.body(-7.1, 7.1, -4, 4, 3.15, 2.1, gable='brick'); cut(w, box('c', (3.0, -3.3, 1.72), (7.2, 2.6, 2.75), 'wall')); s.box((3.0, -2.95, .33), (7.3, 2.1, .1), 'plank')
    for x in (-.5, 1.3, 3.1, 4.9, 6.5): s.box((x, -3.86, 1.72), (.16, .16, 2.75), 'pole', .02); s.box((x, -3.86, 2.95), (.7, .15, .18), 'pole', .04); s.box((x, -3.86, .5), (.28, .28, .3), 'pole', .03)
    s.box((3.0, -3.86, 3.06), (7.2, .2, .18), 'pole'); s.door(w, 2.2, -2.0, 1.1, 2.1, z0=.4); [s.window(w, x, -2.0, 1.85, 1.3, 1.3) for x in (.4, 4.2, 5.8)]; [s.window(w, x, -4, 1.8, 1.5, 1.35) for x in (-5.5, -3.0)]; [s.window(w, x, 4, 1.9, 1.0, 1.0, 1) for x in (-4, 0, 4)]; s.window(w, 7.1, 1.4, 1.8, f=1, ax=0)
    s.gable(-7.1, 7.1, -4, 4, 3.15, 2.1, 'sheet', .55); s.chimney(-2.2, 1.2, 4.2, 6.0); s.gas(-7.0, -.9, -4, 2.85, (-1.2,)); s.dish(-6.6, -4.2, 2.5)
def hip():
    s = Home('hip', 11.2, 9.2, 3.4, 5.9); s.trim = True; w = s.body(-5.6, 5.6, -4.6, 4.6, 3.4); [s.window(w, x, -4.6, 1.95, 1.7, 1.5) for x in (-4.0, 3.9)]; s.window(w, -1.95, -4.6, 1.95, 1.0, 1.5); s.door(w, .6, -4.6, 1.3, 2.25, m='door'); [s.window(w, x, 4.6, 2.0, 1.3, 1.2, 1) for x in (-3.4, 0, 3.4)]; [s.window(w, f * 5.6, y, 1.95, 1.4, 1.5, f=f, ax=0) for f in (-1, 1) for y in (-2.2, 2.2)]
    s.hip(-5.6, 5.6, -4.6, 4.6, 3.4, 2.5, 'pan'); s.body(-.7, 1.9, -6.0, -4.6, 2.9, .9, 'wall', 'y', True, False, None, '') ; cut(s.o[-1] if s.o[-1].name.startswith('w') else s.o[-2], box('c', (.6, -5.4, 1.3), (2.2, 1.7, 2.6), 'wall')); s.card((-.7, -6.0, 0), (2.6, 0, 0), (0, 0, 3.8), [(0, .69), (1, .69), (1, .763), (.5, 1), (0, .763)], near=True); [s.box((x, -5.88, 1.3), (.24, .24, 2.6), 'white', .03, low=True) for x in (-.55, 1.75)]; s.gable(-.7, 1.9, -6.0, -4.0, 2.9, .9, 'pan', .25, .25, 'y', True); s.gas(2.2, 5.5, -4.6, 3.05, (5.3,)); s.box((-5.75, .2, 2.6), (.32, .85, .6), 'white', .02); s.box((2.4, 1.0, 5.6), (.45, .45, 1.2), 'brick', low=True)
def tall():
    s = Home('tall', 9.4, 8.2, 3.2, 6.5); w = s.body(-4.7, 4.7, -4.1, 4.1, 3.2, 3.3, along='y', gable='plank'); [s.window(w, x, -4.1, 1.85, 1.5, 1.4) for x in (-3.0, 3.0)]; s.door(w, 0, -4.1, 1.1); [s.window(w, x, 4.1, 1.85, 1.2, 1.2, 1) for x in (-2.4, 2.4)]; [s.window(w, f * 4.7, y, 1.85, 1.3, 1.3, f=f, ax=0) for f in (-1, 1) for y in (-2, 1.6)]; g = s.o[-1]
    s.box((0, -4.2, 4.5), (1.25, .12, 1.15), 'white'); s.box((0, -4.25, 4.5), (1.05, .08, .95), 'glass'); s.box((0, -4.28, 4.5), (.06, .08, 1.0), 'white'); s.gable(-4.7, 4.7, -4.1, 4.1, 3.2, 3.3, 'sheet', .5, .5, 'y'); s.slab((1.0 + 3.7 + .5, 4.1, 2.7), (5.2, 4.1, 2.7), (5.2, 4.1, 2.7), (5.2, 4.1, 2.7), 'sheet') if False else None; s.chimney(1.4, 1.5, 5.0, 7.0); s.gas(-4.6, 4.6, -4.1, 2.85, (-1.2, 4.4)); q = s.shed(-7.4, -4.65, -1.5, 3.9, 2.1, 2.7, 'brick', 'slate', 'l', faces='fbl'); s.door(q, -6.1, -1.5, 1.0, 1.9, m='plank', z0=.02)
def ell():
    s = Home('ell', 13.0, 7.0, 3.05, 4.9); w = s.body(-6.5, 6.5, -3.5, 3.5, 3.05, 1.85, gable='plank'); v = s.body(1.6, 6.3, -7.3, -3.4, 2.95, 1.45, along='y', gable='plank', faces='flr'); s.window(v, 3.95, -7.3, 1.75, 1.7, 1.4); s.window(v, 1.6, -5.4, 1.75, f=-1, ax=0); [s.window(w, x, -3.5, 1.75) for x in (-5.2, -3.0)]; s.door(w, -.6, -3.5); [s.window(w, x, 3.5, 1.8, 1.1, 1.1, 1) for x in (-4, 0, 4)]; s.window(w, -6.5, .2, 1.75, f=-1, ax=0); s.gable(-6.5, 6.5, -3.5, 3.5, 3.05, 1.85, 'slate'); s.gable(1.6, 6.3, -7.3, 0, 2.95, 1.45, 'slate', .45, .45, 'y'); s.chimney(-2.6, .8, 3.9, 5.6); s.gas(-6.4, 1.5, -3.5, 2.7, (-1.5,)); s.slab((-2.6, -5.6, 2.5), (1.5, -5.6, 2.5), (1.5, -3.55, 2.75), (-2.6, -3.55, 2.75), 'tin', .04, near=True); [s.box((x, -5.45, 1.25), (.09, .09, 2.5), 'pole', low=True) for x in (-2.5, -.6, 1.3)]
def flat():
    s = Home('flat', 11.4, 6.6, 2.95, 3.3); w = s.body(-5.7, 5.7, -3.3, 3.3, 2.95, m='clay'); [s.window(w, x, -3.3, 1.65, 1.0, 1.15, m='plank') for x in (-4.3, -2.2, 3.9)]; s.door(w, .3, -3.3, 1.0, 2.0, m='plank'); s.window(w, 2.0, -3.3, 1.65, 1.0, 1.15, m='plank'); s.window(w, -2, 3.3, 1.9, .7, .6, 1, m='plank'); [s.o.append(tube('bm', (x, -3.95, 2.82), (x, -3.2, 2.82), .07, n=8, mat='pole')) for x in np.arange(-5.4, 5.5, .6)]; s.box((0, -.25, 3.03), (12.0, 7.5, .16), 'earth', .05); R_ = np.random.default_rng(2)
    s.card((-6, -4, 3.11), (12, 0, 0), (0, 7.5, 0), off=.9, dens=.8); s.card((-6, 3.5, 2.92), (12, 0, 0), (0, -7.5, 0), off=.02, near=True, dens=.25); [s.card(o, u, (0, 0, .2), off=.1, near=True, dens=.5) for o, u in (((-6, -4, 2.92), (12, 0, 0)), ((6, -4, 2.92), (0, 7.5, 0)), ((6, 3.5, 2.92), (-12, 0, 0)), ((-6, 3.5, 2.92), (0, -7.5, 0)))]
    for i in range(7): s.o.append(lathe('hay', [(-.1, .95), (.25, .9), (.55, .55), (.7, 0)], (-4.3 + (i % 4) * 1.0 + R_.uniform(-.2, .2), 1.2 + (i // 4) * 1.1, 3.1), (0, 0, 1), 9, 'straw'))
    q = s.shed(-8.6, -5.65, -3.3, 1.6, 2.0, 2.4, 'clay', 'slate', 'l', faces='fbl'); s.door(q, -7.1, -3.3, 1.3, 1.7, m='plank', z0=.02); s.chimney(4.4, 1.5, 3.0, 3.8, .4)
def high():
    s = Home('high', 11.0, 9.0, 6.3, 8.5); s.trim = True; w = s.body(-5.5, 5.5, -4.5, 4.5, 6.3, m='brick'); s.box((0, 0, 3.2), (11.1, 9.1, .22), 'foot')
    for z in (1.75, 4.85): [s.window(w, x, -4.5, z, 1.5, 1.5) for x in (-3.9, 3.9)]; [s.window(w, x, 4.5, z, 1.2, 1.3, 1) for x in (-3.5, 0, 3.5)]; [s.window(w, f * 5.5, y, z, 1.3, 1.4, f=f, ax=0) for f in (-1, 1) for y in (-2.2, 2.2)]
    s.door(w, 0, -4.5, 1.4, 2.3); s.window(w, 0, -4.5, 4.6, 1.6, 2.0); s.box((0, -5.15, 3.3), (4.0, 1.3, .16), 'foot', low=True); [s.box((x, -5.7, 1.65), (.3, .3, 3.3), 'white', .03, low=True) for x in (-1.85, 1.85)]; [s.box((x, -5.75, 3.85), (.06, .06, .95), 'stl') for x in np.arange(-1.9, 2, .2)]; s.card((-2, -5.8, 3.38), (4, 0, 0), (0, 0, .95), off=.1, near=True); s.o.append(box('rl', (0, -5.76, 4.3), (4, .08, .06), 'stl')); s.box((0, -5.72, 3.8), (4, .01, .84), 'stl')
    s.hip(-5.5, 5.5, -4.5, 4.5, 6.3, 2.3, 'pan'); s.gas(-5.4, -1.0, -4.5, 3.0, (-5.2,)); s.dish(5.2, -4.8, 5.6); s.box((-2.5, 1.0, 8.3), (.5, .5, 1.3), 'brick', low=True)
def long():
    s = Home('long', 15.6, 7.0, 2.95, 4.3); w = s.body(-7.8, 7.8, -3.5, 3.5, 2.95, 1.35, gable='tin'); [s.window(w, x, -3.5, 1.7, 1.4, 1.3) for x in (-6.5, -4.4, -.6, 1.5)]; s.door(w, -2.5, -3.5); s.hole(w, (5.7, -3.5, 1.3), (3.0, .3, 2.5)); s.box((5.7, -3.37, 1.3), (3.0, .05, 2.5), 'gate'); [s.box((5.7 + q, -3.40, 1.3), (.06, .04, 2.5), 'gate') for q in (-1.4, -.03, .03, 1.4)]; [s.box((5.7, -3.40, z), (3.0, .04, .06), 'gate') for z in (.3, 1.3, 2.3)]; [s.window(w, x, 3.5, 1.9, 1.0, .9, 1) for x in (-5.5, -1.5, 2.5)]; s.gable(-7.8, 7.8, -3.5, 3.5, 2.95, 1.35, 'sheet', .45, .35); s.chimney(-3.4, 1.0, 3.6, 5.1); s.gas(-7.7, 4.0, -3.5, 2.62, (-5.4, 3.9)); s.box((.4, -3.75, 2.2), (.8, .32, .55), 'white', .02)
def yard(k):
    """Garden walls 20.7 by 33.6 m round the plot; the house stands at the front, sheds and ovens behind."""
    X, Y = 10.35, 16.8; s = Home(f'yard{k}', 20.7, 33.6, 1.9, 2.9); m = ('clay', 'brick', 'wall')[k]; h = (1.9, 1.8, 2.0)[k]; t = .32; g0, g1 = ((-6.0, -2.6), (3.2, 6.6), (-7.4, -4.0))[k]; C = []
    def run(x0, y0, x1, y1): # a wall: outside, inside, its top
        d = A(x1 - x0, y1 - y0, 0); L = np.linalg.norm(d); u = d / L; n = A(u[1], -u[0], 0); a = A(x0, y0, 0); c = a + d / 2 - n * t / 2; s.box((c[0], c[1], h / 2 - .2), (L if abs(u[0]) > .5 else t, t if abs(u[0]) > .5 else L, h + .4), m); s.box((c[0], c[1], h + .03), (L + .05 if abs(u[0]) > .5 else t + .14, t + .14 if abs(u[0]) > .5 else L + .05, .08), 'foot' if k else 'earth', .02)
        s.card(a - A(0, 0, .4), d, (0, 0, h + .47), dens=.55); s.card(a + d - n * t - A(0, 0, .4), -d, (0, 0, h + .47), dens=.4); s.card(a + A(0, 0, h + .07), d, -n * t, off=.2, dens=.5)
        for q in np.arange(3, L, 3.4) if k else (): p = a + u * q + n * .03; s.box((p[0], p[1], h / 2), (.34 if abs(u[0]) > .5 else .1, .1 if abs(u[0]) > .5 else .34, h), m)
    run(-X, -Y, g0, -Y); run(g1, -Y, X, -Y); run(X, -Y, X, Y); run(X, Y, -X, Y); run(-X, Y, -X, -Y); cx = (g0 + g1) / 2; gw = g1 - g0
    for x in (g0, g1): s.box((x, -Y + .05, 1.2), (.42, .5, 2.4), 'brick' if k < 2 else 'wall', .02, low=True)
    s.box((cx, -Y + .1, 1.15), (gw - .4, .05, 2.3), 'gate'); [s.box((cx + q * (gw - .4), -Y + .06, 1.15), (.07, .05, 2.3), 'gate') for q in (-.49, -.01, .01, .49)]; [s.box((cx, -Y + .06, z), (gw - .4, .05, .07), 'gate') for z in (.1, 1.2, 2.25)]; s.card((g0 + .2, -Y + .07, 0), (gw - .4, 0, 0), (0, 0, 2.3), off=.1, dens=.8); s.card((g1 - .2, -Y + .13, 0), (.4 - gw, 0, 0), (0, 0, 2.3), off=.1, dens=.3)
    if k == 0: q = s.shed(4.4, 10.0, 11.6, 16.4, 2.1, 2.7, 'clay', 'slate', near=False, faces='fbl'); s.door(q, 6.2, 11.6, 1.0, 1.7, m='plank', z0=.02); s.hole(q, (8.6, 11.6, 1.1), (1.6, .3, 1.6)); s.box((8.6, 11.75, 1.1), (1.6, .05, 1.6), 'coal'); q = s.shed(-10.0, -8.4, 13.8, 15.6, 2.0, 2.3, 'plank', 'tin', near=False, faces='fbr'); s.trellis(-8.8, -3.6, -9.2, -4.6)
    elif k == 1: q = s.shed(-10.0, -2.6, 12.4, 16.4, 2.2, 2.8, 'brick', 'tin', near=False, faces='fbr'); [s.door(q, x, 12.4, 1.1, 1.8, m='plank', z0=.02) for x in (-8.4, -5.0)]; s.trellis(2.6, 9.0, 1.0, 6.2); s.box((7.6, 14.6, .55), (3.4, 2.4, 1.2), 'straw', .3, low=True); s.box((-7.5, 4.5, .42), (2.3, 2.0, .12), 'plank', low=True); s.box((-7.5, 4.5, .52), (2.1, 1.8, .1), 'cloth', .02)
    else: q = s.shed(3.0, 10.0, 10.8, 16.4, 2.4, 3.0, 'wall', 'sheet', near=False, faces='fbl'); s.hole(q, (6.4, 10.8, 1.15), (2.8, .3, 2.2)); s.box((6.4, 10.95, 1.15), (2.8, .05, 2.2), 'gate'); s.trellis(-9.0, -4.0, 2.0, 7.0); q = s.shed(-10.0, -8.2, 14.2, 16.2, 2.0, 2.3, 'brick', 'slate', near=False, faces='fbr'); s.o.append(lathe('ov', [(0, .62), (.5, .6), (.85, .42), (.9, .24), (.7, .2)], (-5.2, 14.8, 0), (0, 0, 1), 14, 'clay')); s.boxes.append(((-5.2, 14.8, .45), (1.0, 1.0, .9), 'clay'))
def trellis(s, x0, x1, y0, y1):
    """Vines over a frame of pipes."""
    z = 2.5; R_ = np.random.default_rng(7); [s.box((x, y, z / 2), (.07, .07, z), 'stl', low=True) for x in (x0, x1) for y in (y0, y1)]; [s.o.append(tube('tr', (x, y0, z), (x, y1, z), .025, n=5, mat='stl')) for x in np.linspace(x0, x1, 6)]
    for i in range(420): p = A(R_.uniform(x0 - .2, x1 + .2), R_.uniform(y0 - .2, y1 + .2), z + .08 + R_.uniform(0, .22)); s.box(tuple(p), (R_.uniform(.3, .8), R_.uniform(.3, .8), .03), 'leaf', 0, Matrix.Rotation(R_.uniform(-.5, .5), 3, 'X') @ Matrix.Rotation(R_.uniform(-.5, .5), 3, 'Y') @ Matrix.Rotation(R_.uniform(0, 3), 3, 'Z'))
    s.card((x0 - .3, y0 - .3, z + .12), (x1 - x0 + .6, 0, 0), (0, y1 - y0 + .6, 0), off=.6, dens=.6); s.card((x0 - .3, y1 + .3, z + .06), (x1 - x0 + .6, 0, 0), (0, y0 - y1 - .6, 0), off=.3, dens=.25, near=True)
Home.trellis = trellis
t0 = time.time(); [f() for f in (slate, ayvan, hip, tall, ell, flat, high, long)]; [yard(k) for k in range(3)]; print('models', round(time.time() - t0))

# ---- a place on the sheet for every card, as large as will fit
solid_ = ['brick', 'foot', 'pole', 'white', 'plank', 'stl', 'straw', 'clay', 'wall', 'tin', 'gate']
def pack(d):
    L = sorted([(math.ceil(np.linalg.norm(c['v']) * d * c['dens']) + 4, math.ceil(np.linalg.norm(c['u']) * d * c['dens']) + 4, i, j) for i, s in enumerate(TYPES) for j, c in enumerate(s.cards)], reverse=True); x = y = 0; row = 0; o = {}; y = 12 # the first rows: plain patches for little boxes
    for h, w, i, j in L:
        if w > N: return None
        if x + w > N: x = 0; y += row; row = 0
        o[i, j] = (x + 2, y + 2, w - 4, h - 4); x += w; row = max(row, h)
    return o if y + row <= N else None
lo, hi = 4., 90.
for _ in range(22): d = (lo + hi) / 2; lo, hi = (d, hi) if pack(d) else (lo, d)
AT = pack(lo); print('texels a metre', round(lo, 1))
pos, nor = np.zeros((N, N, 3), np.float32), np.zeros((N, N, 3), np.float32); pos[..., 2] = 1; kind = np.full((N, N), -1, np.int16); part = np.full((N, N), -1, np.int16); ao = np.ones((N, N), np.float32); R = np.random.default_rng(1)
for i, s in enumerate(TYPES):
    V, F, K = [], [], []
    for o in s.o:
        b = len(V); a = o.data.attributes.get('kind'); k = np.full(len(o.data.polygons), MATS.index(o['mat']), np.int32)
        if a and (o.get('kinded') or len(o.data.polygons) and o['mat'] not in MATS): a.data.foreach_get('value', k)
        M = o.matrix_world; V += [M @ v.co for v in o.data.vertices]
        for p in o.data.polygons: F.append([b + v for v in p.vertices]); K.append(int(k[p.index]))
    tree = BVHTree.FromPolygons(V, F); K = np.array(K); cast = tree.ray_cast; print(s.name, len(F), 'faces', len(s.cards), 'cards', round(time.time() - t0))
    for j, c in enumerate(s.cards):
        x, y, w, h = AT[i, j]; n = np.cross(c['u'], c['v']); n /= np.linalg.norm(n); u = (np.arange(w) + .5) / w; v = (np.arange(h) + .5) / h; P = c['o'] + n * c['off'] + u[None, :, None] * c['u'] + v[:, None, None] * c['v']; D = Vector(-n); pn = P.reshape(-1, 3); H = [cast(Vector(p), D, 6.) for p in pn.tolist()]
        ok = np.array([q[0] is not None and q[3] < c['off'] + 2.6 for q in H]); L = np.array([q[0] if q[0] is not None else (0, 0, 0) for q in H], np.float32); G = np.array([q[1] if q[1] is not None else (0, 0, 1) for q in H], np.float32); I_ = np.array([q[2] if q[2] is not None else 0 for q in H]); sl = (slice(y, y + h), slice(x, x + w)); kk = np.where(ok, K[I_], -1); G *= np.where((G @ n) < 0, -1, 1)[:, None]; pos[sl] = np.where(ok[:, None], L, pn).reshape(h, w, 3); nor[sl] = G.reshape(h, w, 3); kind[sl] = kk.reshape(h, w); part[sl] = i
        q = 5; gy, gx = np.meshgrid(np.arange(q // 2, max(h, q // 2 + 1), q).clip(0, h - 1), np.arange(q // 2, max(w, q // 2 + 1), q).clip(0, w - 1), indexing='ij'); ii = (gy * w + gx).ravel(); r = []
        for e in ii:
            if not ok[e]: r.append(1.); continue
            m = G[e]; p = Vector(L[e] + m * .02); z = R.normal(size=(22, 3)); z /= np.linalg.norm(z, axis=1)[:, None]; z = z + m * 1.02; z /= np.linalg.norm(z, axis=1)[:, None]; r.append(1 - sum(0 if (g := cast(p, Vector(b), 3.2)[3]) is None else 1 - .5 * g / 3.2 for b in z.tolist()) / 22)
        g = Image.fromarray(np.array(r, np.float32).reshape(gy.shape)).resize((w, h), Image.BICUBIC); ao[sl] = np.clip(np.asarray(g), 0, 1)
print('rays', round(time.time() - t0))
ao = np.clip(gaussian_filter(ao, .8), 0, 1)
for i, k in enumerate(solid_): kind[1:11, 2 + i * 14:14 + i * 14] = MATS.index(k); part[1:11, 2 + i * 14:14 + i * 14] = 90 + i; gg = np.mgrid[0:10, 0:12]; pos[1:11, 2 + i * 14:14 + i * 14] = np.stack([gg[1] * .02, gg[0] * 0 + i, 1 + gg[0] * .02], 2); nor[1:11, 2 + i * 14:14 + i * 14] = (0, -1, 0); ao[1:11, 2 + i * 14:14 + i * 14] = .9
np.savez('/tmp/homes.npz', pos=pos, nor=nor, kind=kind, part=part, ao=ao)
exec(open(os.path.join(HERE, 'homes_paint.py')).read())
