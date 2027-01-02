"""Small parts shared by the jets: hoses, legs, brakes, wheel wells, engine insides, seats, probes."""
import random
from jetlib import *
A = lambda *p: np.array(p, float)

def hose(pts, r=.011, mat='rub', n=6, sub=4):
    """A pipe through the points."""
    P = np.array(pts, float) + [1e-5, 0, 0]; P = spline(P, (), sub) if len(P) > 2 else P
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; u = np.cross(T[0], (0, 0, 1) if abs(T[0][2]) < .9 else (1, 0, 0)); V, F = [], []
    for p, t in zip(P, T):
        u = u - t * (u @ t); u /= np.linalg.norm(u); w = np.cross(t, u)
        V += [p + r * (u * math.cos(a) + w * math.sin(a)) for a in np.arange(n) * 2 * math.pi / n]
    m = len(P)
    for i in range(m - 1):
        for j in range(n): k = (j + 1) % n; F.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
    F += [tuple(range(n)), tuple(range((m - 1) * n, m * n))]; return obj('h', V, F, mat=mat, sharp=50)

def rod(a, b, prof, mat='white', n=18):
    """Turned part from a towards b; prof: (metres from a, radius)."""
    a, b = A(*a), A(*b); return lathe('r', prof, a, (b - a) / np.linalg.norm(b - a), n, mat)

def collar(c, d, r, w=.03, h=.01, mat='white', n=18):
    c, d = A(*c), A(*d); d = d / np.linalg.norm(d); return lathe('c', [(-w / 2, r * .9), (-w / 2, r + h), (w / 2, r + h), (w / 2, r * .9)], c, d, n, mat, close=True)

def pin(c, half, r=.018, d=(1, 0, 0), mat='stl'):
    """Bolt with a head and a nut, across."""
    c, d = A(*c), A(*d); return rod(c - d * half, c + d * half, [(0, 0), (0, r * 1.5), (r * .8, r * 1.5), (r * .8, r), (2 * half - r * .8, r), (2 * half - r * .8, r * 1.5), (2 * half, r * 1.5), (2 * half, 0)], mat, 10)

def oleo(top, bot, r, rp, split=.56):
    """Shock absorber: painted cylinder with its bands, bright piston."""
    top, bot = A(*top), A(*bot); L = np.linalg.norm(bot - top); S = split * L; d = (bot - top) / L
    return [rod(top, bot, [(0, 0), (0, r * 1.22), (.07, r * 1.22), (.085, r), (S * .42, r), (S * .43, r * 1.14), (S * .43 + .035, r * 1.14), (S * .44 + .045, r), (S - .10, r), (S - .09, r * 1.2), (S - .03, r * 1.2), (S - .02, r * 1.06), (S, r * 1.06), (S, 0)], n=24),
            rod(top + d * (S - .01), bot, [(0, rp), (L - S + .01, rp)], 'chrome', 20), collar(top + d * (S + .006), d, rp, .014, .008, 'stl', 20), collar(top + d * (S - .12), d, r, .012, .006, 'cad', 20)]

def bar(a, b, w0, w1, t, side):
    """Flat arm from a to b, w0 wide at a and w1 at b (along `side`), t thick."""
    a, b, s = A(*a), A(*b), A(*side); s = s / np.linalg.norm(s); k = np.cross(b - a, s); k = k / np.linalg.norm(k) * t / 2; V = []
    for p, w in ((a, w0), (b, w1)): V += [p + s * w / 2 + k, p - s * w / 2 + k, p - s * w / 2 - k, p + s * w / 2 - k]
    return obj('b', V, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat='white', smooth=False)

def scissors(up, mid, low, half, side=(1, 0, 0)):
    """Torque links: two forked arms meeting behind the leg."""
    up, mid, low, s = A(*up), A(*mid), A(*low), A(*side); o = []
    for p in (up, low):
        for d in (-1, 1): o.append(bar(p + s * d * half, mid + s * d * .016, .022, .026, .034, side))
        o += [bar(p + (mid - p) * .55, mid, half * 1.05, .05, .014, side), pin(p, half * 1.35, .013, side)]
    o.append(pin(mid, .05, .012, side)); return o

def brace(a, b, r, side=(1, 0, 0), act=False):
    """Folding stay or jack with an eye at each end."""
    a, b = A(*a), A(*b); L = np.linalg.norm(b - a); d = (b - a) / L; o = [pin(a, r * 1.7, r * .5, side), pin(b, r * 1.7, r * .5, side)]
    if act: o += [rod(a, b, [(0, 0), (0, r * .8), (.05, r), (L * .58, r), (L * .58, r * 1.15), (L * .62, r * 1.15), (L * .62, 0)]), rod(a + d * L * .6, b, [(0, r * .5), (L * .4, r * .5)], 'chrome', 12)]
    else: o += [rod(a, b, [(0, 0), (0, r * .7), (.06, r), (L * .47, r), (L * .48, r * 1.3), (L * .54, r * 1.3), (L * .55, r), (L - .06, r), (L, r * .7), (L, 0)], n=14), pin(a + d * L * .51, r * 2, r * .45, side)]
    return o

def brakes(c, s, r, w):
    """Stack of discs and its pistons on the inner side of a wheel; s: +1 when the wheel stands outboard to +x of the leg."""
    x = c[0] - s * w * .5; f = lambda q: (x - s * q, c[1], c[2]); R = r * .44; P = [(0, r * .15)]
    for i in range(5): P += [(.006 + i * .016, R), (.016 + i * .016, R), (.016 + i * .016, R * .93), (.0215 + i * .016, R * .93)]
    o = [rod(f(0), f(1), [*P, (.09, r * .15)], 'stl', 30), rod(f(.088), f(1), [(0, 0), (0, R * .9), (.016, R * .9), (.02, R * .55), (.03, r * .2), (.03, 0)], 'metal', 24)]
    for i in range(7):
        a = 2 * math.pi * i / 7 + .3; q = (0, math.cos(a) * R * .7, math.sin(a) * R * .7); p = A(*f(.10)) + q; o.append(rod(p, p - A(s, 0, 0), [(0, r * .055), (.028, r * .055), (.032, r * .04), (.032, 0)], 'cad', 8))
    return o

def wheel2(name, c, r, w, s=1, n=44):
    """Tyre with its grooves, bolted rim with cooling holes, hub cap, valve. s: the outer side."""
    h = w / 2; g = [(-h * .60, r * .60), (-h * .86, r * .64), (-h * .99, r * .74), (-h, r * .84), (-h * .9, r * .935), (-h * .68, r * .98)]
    for q in (-.5, -.17, .17, .5): g += [(h * (q - .035), r * (1 - .012 * abs(q))), (h * (q - .03), r * .972), (h * (q + .03), r * .972), (h * (q + .035), r * (1 - .012 * abs(q)))]
    g += [(-a, b) for a, b in g[:6][::-1]]; t = lathe(name, g, c, (1, 0, 0), n, 'tyre'); o = []
    for d in (-1, 1):
        out = d == s; f = lambda q: (c[0] + d * q, c[1], c[2]); X = (c[0] + d, c[1], c[2])
        o.append(rod(c, X, [(h * .60, r * .615), (h * .74, r * .60), (h * .74, r * .575), (h * .56, r * .55), (h * .22, r * .50), (h * .14, r * .46), (h * .10, r * .31), (h * .22, r * .26), (h * .46, r * .225), *([(h * .5, r * .2), (h * .66, r * .19), (h * .72, r * .16), (h * .72, 0)] if out else [(h * .46, 0)])], 'white' if out else 'metal', 32))
        for i in range(10):
            a = math.pi * i / 5; q = A(0, math.cos(a), math.sin(a)); p = A(*c) + q * r * .385
            o.append(rod(p, p + A(d, 0, 0), [(h * .105, r * .047), (h * .135, r * .047), (h * .135, 0)], 'dark', 8)); a += math.pi / 10; p = A(*c) + A(0, math.cos(a), math.sin(a)) * r * .525; o.append(rod(p, p + A(d, 0, 0), [(h * .3, r * .022), (h * .52, r * .022), (h * .52, 0)], 'stl', 6))
        if out:
            for i in range(6): a = math.pi * i / 3; p = A(*c) + A(0, math.cos(a), math.sin(a)) * r * .135; o.append(rod(p, p + A(d, 0, 0), [(h * .7, r * .018), (h * .77, r * .018), (h * .77, 0)], 'stl', 6))
            p = A(*c) + A(0, .47 * r, .1 * r); o.append(rod(p, p + A(d, 0, 0), [(h * .1, .007), (h * .62, .007), (h * .66, .004), (h * .66, 0)], 'cad', 6))
    return t, o

def lampbox(c, r, mat='lampW'):
    """Landing lamp in its housing, looking ahead."""
    c = A(*c); return [rod(c - A(0, .09, 0), c, [(0, 0), (.0, r * .45), (.03, r * .8), (.07, r * 1.12), (.095, r * 1.12), (.095, r), (.088, r)], 'stl', 18), lathe('lamp', [(.0, 0), (.004, r * .6), (-.006, r)], c, (0, 1, 0), 18, mat), bar(c + A(0, -.06, 0), c + A(0, -.14, 0), .05, .05, .03, (1, 0, 0))]

def well(x0, x1, y0, y1, z0, z1, seed=1, walls=(-1, 1), pitch=.3, m='bay'):
    """What stands in a wheel well: frames, stringers, pipes with clips, boxes, a jack. y0 is the front (the larger y)."""
    r = random.Random(seed); o = []; w = x1 - x0; L = y0 - y1; H = z1 - z0; d = .045
    k = max(2, round(L / pitch))
    for i in range(k + 1):
        y = y0 - .03 - (L - .06) * i / k
        for s in walls: o.append(box('f', ((x0 if s < 0 else x1) - s * d / 2, y, z0 + H * .55), (d, .014, H * .9), m)); o.append(box('f', ((x0 if s < 0 else x1) - s * d, y, z0 + H * .55), (.008, .036, H * .9), m))
        o.append(box('f', ((x0 + x1) / 2, y, z1 - d / 2), (w, .014, d), m)); o.append(box('f', ((x0 + x1) / 2, y, z1 - d), (w, .036, .008), m))
    for q in (.3, .7): o.append(box('s', (x0 + w * q, (y0 + y1) / 2, z1 - .02), (.014, L, .04), m))
    for s in walls:
        for i, (mat, rr) in enumerate((('cad', .009), ('chrome', .008), ('rub', .012), ('cad', .007), ('red', .006))):
            z = z1 - .09 - i * .034 - (.05 if s > 0 else 0)
            if z < z0 + .05: break
            x = (x0 if s < 0 else x1) - s * (d + .014); b = r.uniform(.25, .75); j = r.choice((-1, 1)) * .03
            o.append(hose([(x, y0 - .01, z), (x, y0 - L * (b - .09), z), (x, y0 - L * b, z + j), (x, y0 - L * (b + .09), z + j), (x, y1 + .01, z + j)], rr, mat, 6, 3))
        for i in range(k): o.append(box('cl', ((x0 if s < 0 else x1) - s * (d + .018), y0 - .03 - (L - .06) * (i + .5) / k, z1 - .15), (.016, .022, .17), 'stl'))
    for i in range(3):
        bx = .09 + r.random() * .07; y = y0 - L * (.18 + .3 * i); s = r.choice(walls); x = (x0 if s < 0 else x1) - s * (d + bx * .55); q = (bx, .13 + r.random() * .1, .07 + r.random() * .05); z = z1 - .31 if H > .45 else z1 - .1
        o.append(box('bx', (x, y, z), q, r.choice(('dark', 'skin', 'metal')), .008)); o += [hose([(x + (e - .5) * bx * .5, y, z + q[2] / 2), (x + (e - .5) * bx * .5, y, z + q[2] / 2 + .05), (x - s * .01, y + .1, z + .13)], .006, 'rub', 5, 2) for e in (0, 1)]
    return o

def fan(c, R, hub, n=26, twist=.6, mat='metal', depth=.07, d=-1, cone=.22):
    """Row of blades with its hub; d: where the cone points along y."""
    c = A(*c); V, F = [], []
    for i in range(n):
        a = 2 * math.pi * i / n; e = A(math.cos(a), 0, math.sin(a)); t = A(-math.sin(a), 0, math.cos(a)); b = len(V)
        for q in (0, .5, 1):
            rr = hub + (R - hub) * q; w = twist + .5 * q; ch = (A(0, math.cos(w), 0) + t * math.sin(w)) * (depth * (.8 + .5 * q)) / 2; th = np.cross(ch, e) / np.linalg.norm(ch) * .004; p = c + e * rr
            V += [p - ch, p + th, p + ch, p - th]
        for k in (0, 4):
            for j in range(4): F.append((b + k + j, b + k + (j + 1) % 4, b + k + 4 + (j + 1) % 4, b + k + 4 + j))
    o = [obj('fan', V, F, mat=mat, sharp=60), lathe('hub', [(cone, 0), (cone * .8, hub * .35), (cone * .4, hub * .78), (0, hub), (-.08, hub)], c, (0, d, 0), 24, mat), lathe('bk', [(0, 0), (0, R * 1.02)], c - A(0, d * .09, 0), (0, d, 0), 28, 'dark')]; return o

def burner(c, R):
    """Back of the engine as seen down the pipe: turbine, cone, flame rings with their struts."""
    o = fan(c, R * .96, R * .42, 36, .7, 'hot', .06, -1, .3); y = c[1] - .42
    for q in (.5, .74): o.append(lathe('ring', [(0, R * q), (.06, R * q + .022), (.06, R * q - .022)], (c[0], y, c[2]), n=36, mat='hot', close=True))
    for i in range(12): a = math.pi * i / 6 + .1; o.append(box('sp', (c[0] + R * .62 * math.cos(a), y - .02, c[2] + R * .62 * math.sin(a)), (R * .7, .05, .02), 'hot', rot=Matrix.Rotation(-a, 3, 'Y')))
    return o

def seat(e, lean=22, f14=False):
    """Ejection seat; e: the pilot's eye (Blender axes)."""
    x, y, z = e; c = math.radians(lean); u = A(0, -math.sin(c), math.cos(c)); f = A(0, math.cos(c), math.sin(c)); b = A(x, y - .20, z - .08); R = Matrix.Rotation(c, 3, 'X'); q = lambda a, h, d: tuple(b + A(a, 0, 0) + u * h + f * d)
    # parachute box with slanted cheeks, pad for the helmet, back with seams, shell with its two rails, straps with buckles
    def loaf(nm, h, half, mat, round_=.02):
        # h: list of (height, half width, back, front) from below; the sides lean in
        V = [q(a, hh, d) for hh, w_, b0, b1 in h for a, d in ((-w_, b0), (-w_, b1 - round_), (-w_ + round_, b1), (w_ - round_, b1), (w_, b1 - round_), (w_, b0))]; n = len(h); F = [(r * 6 + i, r * 6 + (i + 1) % 6, r * 6 + 6 + (i + 1) % 6, r * 6 + 6 + i) for r in range(n - 1) for i in range(6)] + [tuple(range(5, -1, -1)), tuple(range(n * 6 - 6, n * 6))]; return obj(nm, V, F, mat=mat, sharp=40)
    o = [loaf('hr', [(-.06, .150, -.13, .07), (-.02, .165, -.14, .09), (.09, .165, -.14, .09), (.135, .135, -.11, .06), (.145, .10, -.08, .03)], 0, 'stl', .03), loaf('hp', [(-.05, .085, .06, .10), (-.03, .105, .06, .118), (.07, .105, .06, .118), (.095, .08, .06, .10)], 0, 'seat', .02),
         box('sh', q(0, -.34, -.10), (.42, .05, .62), 'stl', .012, R), box('bk', q(0, -.20, -.04), (.33, .075, .22), 'seat', .03, R), box('bk2', q(0, -.43, -.035), (.35, .085, .23), 'seat', .035, R), box('bl', q(0, -.60, -.01), (.30, .09, .12), 'seat', .035, R), rod(q(-.16, .0, -.155), q(.16, .0, -.155), [(0, .035), (.32, .035)], 'dark', 10)]
    for s in (-1, 1): o += [box('rl', q(s * .195, -.30, -.115), (.028, .055, .86), 'stl', .006, R), rod(q(s * .178, -.66, -.15), q(s * .178, .05, -.15), [(0, .024), (.60, .024), (.60, .015), (.71, .015), (.715, 0)], 'metal', 10), box('br', q(s * .145, .16, -.07), (.016, .03, .07), 'metal', .004, R),
        hose([q(s * .06, -.06, .05), q(s * .08, -.16, .035), q(s * .095, -.34, .035), q(s * .12, -.56, .07)], .017, 'cad', 5, 3), box('bu', q(s * .093, -.33, .052), (.05, .012, .035), 'metal', .004, R), box('bo', (x + s * .215, y + .10, z - .74), (.045, .44, .18), 'stl', .018), box('bo2', (x + s * .222, y + .10, z - .655), (.05, .36, .02), 'seat', .008)]
    o += [box('pn', (x, y + .10, z - .80), (.40, .46, .16), 'stl', .02), box('cu', (x, y + .12, z - .70), (.34, .42, .07), 'seat', .025), hose([(x - .17, y - .08, z - .63), (x - .05, y + .05, z - .61), (x, y + .07, z - .61), (x + .05, y + .05, z - .61), (x + .17, y - .08, z - .63)], .014, 'cad', 5, 3)]
    if f14: o += [hose([q(-.10, .17, .0), q(-.10, .20, .10), q(-.06, .17, .13), q(.06, .17, .13), q(.10, .20, .10), q(.10, .17, .0)], .012, 'yel', 6, 3), hose([(x - .05, y + .36, z - .68), (x - .05, y + .36, z - .60), (x, y + .36, z - .58), (x + .05, y + .36, z - .60), (x + .05, y + .36, z - .68)], .011, 'yel', 6, 3)]
    else: o += [hose([(x + s * .225, y + .22, z - .62), (x + s * .225, y + .24, z - .57), (x + s * .225, y + .32, z - .57), (x + s * .225, y + .34, z - .62)], .012, 'yel', 6, 3) for s in (-1, 1)]
    return o

def office(e, w=.46, hud=True, stick='side'):
    """What can be seen of a cockpit from outside: hood, panel with its screens, side benches."""
    x, y, z = e; W = w * .97; N = 17; rows = [(.66, -.285, .8), (.60, -.262, .93), (.585, -.235, 1), (.60, -.205, 1), (.66, -.19, 1), (.84, -.185, .97), (1.02, -.205, .9), (1.22, -.30, .8)]  # a padded hood that falls away to both sides
    V = [(x + k * W * c_, y + yy + .05 * k * k, z + zz - .15 * abs(k) ** 2.6) for yy, zz, c_ in rows for k in (-1 + 2 * i / (N - 1) for i in range(N))]; o = [obj('hood', V, [(r * N + i, r * N + i + 1, r * N + N + i + 1, r * N + N + i) for r in range(len(rows) - 1) for i in range(N - 1)], mat='dark', sharp=60), box('pa', (x, y + .74, z - .54), (w * 1.85, .05, .44), 'dark', .01, Matrix.Rotation(-.2, 3, 'X'))]
    for a, h, ww, hh in ((0, -.46, .2, .2), (-.28, -.44, .17, .17), (.28, -.44, .17, .17), (0, -.70, .17, .15)): o.append(box('mf', (x + a, y + .70 - (h + .5) * .2, z + h), (ww, .03, hh), 'stl', .006, Matrix.Rotation(-.2, 3, 'X')))
    for s in (-1, 1):
        o.append(box('be', (x + s * (w - .05), y + .12, z - .76), (.19, 1.15, .34), 'dark', .01))
        for i in range(5): o.append(box('pl', (x + s * (w - .05), y + .55 - i * .17, z - .588), (.15, .13, .01), 'stl'))
        for i in range(10): o.append(rod((x + s * (w - .09 + .05 * (i % 3)), y + .58 - i * .08, z - .583), (x + s * (w - .09 + .05 * (i % 3)), y + .58 - i * .08, z), [(0, .011), (.018, .009), (.018, 0)], 'metal', 7))
    sx = x + (w - .08 if stick == 'side' else 0); o += [rod((sx, y + .40, z - (.6 if stick == 'side' else .85)), (sx, y + .41, z), [(0, .022), (.06, .016), (.10, .020), (.18, .026), (.2, .016), (.2, 0)] if stick == 'side' else [(0, .02), (.24, .018), (.28, .026), (.38, .028), (.4, .01), (.4, 0)], 'dark', 10), box('th', (x - w + .08, y + .34, z - .50), (.06, .09, .12), 'dark', .015)]
    if hud:
        o += [box('hp', (x, y + .84, z - .165), (.2, .24, .06), 'dark', .02), box('hg', (x, y + .74, z - .045), (.25, .008, .21), 'glass', 0, Matrix.Rotation(-.6, 3, 'X'))]
        for s in (-1, 1): o.append(bar((x + s * .128, y + .80, z - .17), (x + s * .128, y + .69, z - .0), .008, .016, .016, (1, 0, 0)))
    return o

def blade(p, h, c, up=1, sweep=.5, mat='skin'):
    """Blade aerial."""
    p = A(*p); V = []
    for q in (0, 1):
        k = c * (1 - .45 * q); y = -h * sweep * q; zz = p[2] + up * h * q; t = .007 * (1 - .4 * q); V += [(p[0], p[1] + y + k / 2, zz), (p[0] + t, p[1] + y, zz), (p[0], p[1] + y - k / 2, zz), (p[0] - t, p[1] + y, zz)]
    return obj('bl', V, [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], mat=mat, smooth=False)

def probe(p, s, out=.07, L=.16):
    """Bent air data probe on the side of the nose; s: side."""
    p = A(*p); return [rod(p, p + A(s, 0, 0), [(0, .035), (.006, .035), (.008, 0)], 'metal', 14), bar(p, p + A(s * out, .02, -.01), .07, .03, .012, (0, 1, 0)), hose([p + A(s * out, -.01, -.01), p + A(s * out, L * .6, -.01), p + A(s * out, L, -.01)], .007, 'metal', 7, 2)]

def inside(o, d, mat='white', lim=.15):
    """Paints the faces of a door that look along d."""
    me = o.data; a = me.attributes.get('kind') or me.attributes.new('kind', 'INT', 'FACE'); d = Vector(d).normalized(); k = MATS.index(mat); k0 = MATS.index(o['mat']); me.update()
    for i, f in enumerate(me.polygons): a.data[i].value = k if f.normal.dot(d) > lim else k0
    return o

def reface(o, test, mat):
    """Another material for the faces where test(centre, normal) holds."""
    me = o.data; a = me.attributes.get('kind'); k0 = MATS.index(o['mat']) if o['mat'] in MATS else 0; me.update()
    if not a:
        a = me.attributes.new('kind', 'INT', 'FACE')
        for v in a.data: v.value = k0
    for i, f in enumerate(me.polygons):
        if test(f.center, f.normal): a.data[i].value = MATS.index(mat)
    return o

def doorribs(xs, y0, y1, zf, n=4, mat='white'):
    """Frames on the inner side of a door lying at z = zf(x)."""
    o = []
    for i in range(n):
        y = y0 + (y1 - y0) * (i + .5) / n
        for a, b in zip(xs, xs[1:]): o.append(bar((a, y, zf(a) + .015), (b, y, zf(b) + .015), .022, .022, .03, (0, 1, 0)))
    for x in (xs[0], xs[-1]): o.append(bar((x, y0, zf(x) + .012), (x, y1, zf(x) + .012), .02, .02, .024, (1, 0, 0)))
    return o

def ducting(x, z, R, y0, y1, w, h, n=28, k=8):
    """Pipe that turns from round (radius R at y0) into a flat box (half sizes w, h at y1); seen from inside."""
    V, F = [], []
    for i in range(k + 1):
        t = i / k; e = t * t * (3 - 2 * t); p = 2 + 12 * e ** 2; a_, b_ = R + (w - R) * e, R + (h - R) * e
        for j in range(n):
            a = 2 * math.pi * j / n + math.pi / n; c, s = math.cos(a), math.sin(a); V.append((x + a_ * abs(c) ** (2 / p) * (1 if c > 0 else -1), y0 + (y1 - y0) * t, z + b_ * abs(s) ** (2 / p) * (1 if s > 0 else -1)))
    for i in range(k):
        for j in range(n): m = (j + 1) % n; F.append((i * n + j, i * n + m, (i + 1) * n + m, (i + 1) * n + j))
    o = obj('du', V, F, mat='hot', sharp=40); me = o.data; me.update(); f = me.polygons[0]
    if (f.center - Vector((x, f.center.y, z))).dot(f.normal) > 0: flip(o)
    return o

def noseleg(y, zt, G, R, w, r=.064, fwd=.8, zf=-.5, twin=0, lamps=(.20, .17)):
    """Nose leg with fork or twin wheels; zt: its top, zf: where the stay meets the jet, fwd metres ahead."""
    ax = G + R; L = zt - ax; z = lambda q: zt - L * q; lo = ax + (.17 if not twin else .02); m = z(.52)
    o = [*oleo((0, y, zt), (0, y, lo), r, r * .68, .60), pin((0, y, zt - .03), .21, .036, mat='white'), *brace((0, y + .02, z(.46)), (0, y + fwd, zf), .027), *brace((.075, y + .03, z(.20)), (.075, y + fwd * .88, zf + .05), .022, act=True), *scissors((0, y - .055, m), (0, y - .22, (m + lo) / 2 + .03), (0, y - .045, lo + .07), .052),
        collar((0, y, z(.40)), (0, 0, 1), r, .09, .016), *lampbox((0, y + lamps[0], z(.36)), .060), *lampbox((0, y + lamps[1], z(.55)), .050), *[collar((0, y, z(q)), (0, 0, 1), r, .016, .02, 'stl') for q in (.12, .28)], *[rod((d * (r + .025), y - .01, z(.44)), (d * (r + .025), y - .01, z(.6)), [(0, 0), (0, .022), (.16, .022), (.16, 0)], 'metal', 10) for d in (-1, 1)],
        hose([(.05, y - .07, zt), (.07, y - .085, z(.2)), (.07, y - .075, z(.44)), (.05, y - .14, z(.56)), (.05, y - .19, z(.66)), (.09, y - .07, lo + .10)], .008), hose([(-.05, y - .07, zt), (-.07, y - .085, z(.2)), (-.066, y - .075, z(.46))], .008, 'cad'), hose([(.02, y + .075, zt), (.02, y + .08, z(.22)), (.01, y + .12, z(.34))], .006)]
    if twin: o += [pin((0, y, ax), twin + w * .7, .028), box('kn', (0, y, ax), (.13, .13, .15), 'white', .03)]
    else: o += [*[bar((d * (w * .5 + .035), y, lo + .11), (d * (w * .5 + .035), y, ax - .03), .07, .05, .03, (0, 1, 0)) for d in (-1, 1)], box('yk', (0, y, lo + .12), (w + .10, .09, .07), 'white', .018), pin((0, y, ax), w * .5 + .055, .024), rod((0, y + .05, lo + .12), (0, y + 1, lo + .12), [(0, .02), (.09, .02), (.1, .03), (.12, .03), (.12, 0)], 'stl', 10)]
    return o

def mainleg(top, low, wc, R, w, r, drag, side):
    """Main leg from `top` down to `low` beside the wheel at wc; stays to the points drag and side."""
    t, l = A(*top), A(*low); L = np.linalg.norm(l - t); d = (l - t) / L; p = lambda q, a=0., b=0.: t + d * L * q + A(a, b, 0); x, y, z = wc; l0 = l + d * (-.06)
    o = [*oleo(t, l, r, r * .66, .60), rod(t + A(0, .36, -.03), t - A(0, .36, .03), [(0, 0), (0, .05), (.06, .062), (.30, r * .8), (.36, r * 1.04), (.42, r * .8), (.66, .062), (.72, .05), (.72, 0)]), rod((l[0] - .07, y, z), (x + .05, y, z), [(0, 0), (0, .078), (.15, .078), (.16, .047), (x - l[0] + .1, .047), (x - l[0] + .1, 0)], 'white'), rod(p(.97), p(1.06), [(0, 0), (0, r), (.09, r), (.09, 0)]),
        *brace(p(.52, 0, .04), drag, .040, (0, 1, 0)), *brace(p(.40, -.03, -.03), side, .035, (0, 1, 0), True), *scissors(p(.57, 0, -r), p(.74, 0, -.33), p(.92, 0, -r * .8), .066), *brakes(wc, 1, R, w), collar(p(.36), d, r, .07, .018), *[collar(p(q), d, r, .016, .022, 'stl') for q in (.18, .46)],
        hose([p(.02, -.03, -r - .01), p(.3, -.04, -r - .03), p(.5, -.05, -r - .02), p(.62, -.06, -.2), p(.74, -.06, -.33), p(.9, -.05, -.16), (l[0], y - .12, z + .06)], .010), hose([p(.02, .03, -r - .01), p(.3, .05, -r - .03), p(.5, .05, -r - .02), p(.62, .06, -.21), p(.74, .05, -.34), p(.9, .03, -.18), (l[0] + .02, y - .14, z + .05)], .010),
        hose([p(.02, r, .05), p(.25, r + .012, .05), p(.5, r + .012, .04)], .007, 'cad'), box('pl', tuple(p(.42, r + .004, .01)), (.008, .07, .10), 'metal'), rod(l0 + A(-.02, .05, .02), l0 + A(-.02, 1, .02), [(0, .02), (.05, .02), (.06, .034), (.075, .034), (.075, 0)], 'stl', 10)]
    return o

def nosedoors(P, d1, d2, x, y0, y1, yh, zh, zc, k=.12):
    """Left and right nose doors with white ribbed inner sides; x: half width, zc: inner face at the middle."""
    zf = lambda q: zc + k * abs(q); o = []
    for d, a in ((d1, 1), (d2, -1)):
        inside(d, (-a * .3, 0, 1)); j = join('dn', [d, *doorribs((.03 * a, (x - .04) * a), y0 - .05, y1 + .05, zf, 5), *[bar(((x - .01) * a, y, zc + k * x + .0), ((x - .07) * a, y, zc + .12), .03, .03, .02, (0, 1, 0)) for y in (y0 - .2, y1 + .2)]]); P['doorN' + 'LR'[a > 0]] = pivot(j, (x * a, yh, zh), (0, 1, 0))
