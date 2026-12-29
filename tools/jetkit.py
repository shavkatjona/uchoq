"""Shared workshop for the jets: surfaces, atlas painting, contact shadows and the mesh file.

Coordinates while building: s = metres behind the nose, x = right, y = up from the wing plane.
Only the right half is built; the left half is its mirror image.
"""
import base64, json, os, struct
import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFont
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import distance_transform_edt, gaussian_filter, gaussian_filter1d, zoom
from trimesh.ray.ray_pyembree import RayMeshIntersector

SIZE = 2048
rnd = np.random.default_rng(7)

# Atlas: name -> x, y, w, h in pixels. Each jet fills in its own large areas.
R = {}
# How a point of a wing or fin lies in its area
CHART = {}
SW = ['white', 'rubber', 'steel', 'dark', 'frame', 'seat', 'helmet', 'suit', 'chrome', 'doorIn']
for i, n in enumerate(SW): R[n] = (4 + i * 72, 1650, 64, 64)

parts = {}   # name -> dict(v, n, uv, f lists, pivot, axis)


def part(name, pivot=(0, 0, 8.0), axis=(1, 0, 0)):
    return parts.setdefault(name, dict(v=[], n=[], uv=[], f=[], c=0, pivot=pivot, axis=axis))


def rect(name, u, v):
    x, y, w, h = R[name]
    return np.stack([(x + np.clip(u, 0, 1) * w) / SIZE, (y + np.clip(v, 0, 1) * h) / SIZE], -1)


def grid_normals(P):
    du = np.gradient(P, axis=0); dv = np.gradient(P, axis=1)
    n = np.cross(du, dv)
    l = np.linalg.norm(n, axis=-1, keepdims=True)
    # Collapsed rows (the tip of the nose) borrow the neighbour's normal.
    bad = l[..., 0] < 1e-10
    n = n / np.maximum(l, 1e-12)
    if bad.any():
        for i in np.argwhere(bad): n[tuple(i)] = n[min(i[0] + 1, P.shape[0] - 1), i[1]]
    return n


def add(name, P, uv, N=None, flip=False, **kw):
    """Adds a grid of points (n, m, 3) in s, x, y order given as x, y, s."""
    p = part(name, **kw)
    N = grid_normals(P) if N is None else N
    if flip: N = -N
    n, m = P.shape[:2]
    i = np.arange(n * m).reshape(n, m)
    a, b, c, d = i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]
    f = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
    if flip: f = f[:, ::-1]
    v = P.reshape(-1, 3)
    area = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1)
    f = f[area > 1e-9]
    p['v'].append(v); p['n'].append(N.reshape(-1, 3)); p['uv'].append(uv.reshape(-1, 2)); p['f'].append(f + p['c'])
    p['c'] += n * m


def curve(table):
    t = np.array(table, float)
    return [PchipInterpolator(t[:, 0], t[:, k]) for k in range(1, t.shape[1])]



def smax(a, b, k): h = np.clip(.5 + .5 * (a - b) / k, 0, 1); return b + (a - b) * h + k * h * (1 - h)


def hump(x, w, top, mid, n=2.25):
    q = np.clip(x / w, 0, 1)
    return np.where(x < w, mid + (top - mid) * (1 - q ** n) ** (1 / n), mid - 6 * (x - w))


def hull(name, chart, ST, section, M, length):
    """Long body from section(s, M) -> top and bottom half outlines, both from the middle to the edge."""
    sec = [section(s, M) for s in ST]
    half = []
    for k in (0, 1):
        P = np.array([[(x, y, s) for x, y in sc[k]] for s, sc in zip(ST, sec)])
        half.append((P, grid_normals(P) * (1 if k == 0 else -1)))
    for k in (0, 1):
        n = half[k][1]
        n[:, 0, 0] = 0; n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
        if n[40, 5, 1] * (1 if k == 0 else -1) < 0: n *= -1
    tn, bn = half[0][1][:, -1], half[1][1][:, -1]
    soft = np.sum(tn * bn, -1) > .1
    avg = tn + bn; avg /= np.maximum(np.linalg.norm(avg, axis=-1, keepdims=True), 1e-9)
    tn[soft] = avg[soft]; bn[soft] = avg[soft]
    v = np.linspace(0, .5, M)
    for k in (0, 1):
        P, N = half[k]
        uv = rect(chart, np.repeat(ST[:, None] / length, M, 1), np.repeat((v if k == 0 else 1 - v)[None], len(ST), 0))
        p0 = grid_normals(P)[40, 5, 1]
        want_up = k == 0
        fl = (p0 > 0) != want_up
        add(name, P, uv, -N if fl else N, flip=fl)


# ---------------------------------------------------------------- round lofts
def ring(stations, m, n=2.0, start=-90, end=90):
    """stations: s, half width, half height, centre y. Right half, from bottom to top."""
    a = np.radians(np.linspace(start, end, m)); c, sn = np.cos(a), np.sin(a)
    P = []
    for st in stations:
        s, w, h, y = st[:4]; e = st[4] if len(st) > 4 else n
        P.append(np.stack([np.abs(c) ** (2 / e) * w, y + np.sign(sn) * np.abs(sn) ** (2 / e) * h, np.full(m, s)], -1))
    return np.array(P)


def loft(name, chart, stations, m=20, steps=4, span=None, inward=False, shear=0, **kw):
    t = np.array(stations, float); q = np.arange(len(t))
    f = PchipInterpolator(q, t); fine = f(np.linspace(0, len(t) - 1, (len(t) - 1) * steps + 1))
    P = ring(fine, m)
    if shear:
        fade = np.clip(1 - (P[..., 2] - fine[0, 0]) / 1.2, 0, 1)
        P[..., 2] += shear * (P[:, :, 1] - fine[:, 3:4]) * fade
    s0, s1 = span or (fine[:, 0].min(), fine[:, 0].max())
    u = (P[..., 2] - s0) / (s1 - s0) if s1 > s0 else np.zeros(P.shape[:2])
    uv = rect(chart, u, np.repeat(np.linspace(1, 0, m)[None], len(P), 0))
    N = grid_normals(P)
    mid = len(P) // 2
    out = np.sum(N[mid, m // 2] * [1, 0, 0]) > 0
    N[:, 0, 0] = N[:, -1, 0] = 0; N /= np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
    add(name, P, uv, N, flip=(out == inward), **kw)


def soften(P, k):
    """Rounds the corners of an outline. The first point is on the middle line, the last one stays put."""
    n = min(len(P) - 1, int(k * 4) + 1)
    pre = P[1:n + 1][::-1] * [-1, 1]; post = 2 * P[-1] - P[-n - 1:-1][::-1]
    return gaussian_filter1d(np.r_[pre, P, post], k, axis=0)[n:-n] if k > 0 else P


def outline(corners, m, k=.9):
    """Half a cross-section through corners (x, y), from the middle line to the outer edge."""
    c = np.array(corners, float); per = np.linspace(0, len(c) - 1, 12 * (len(c) - 1) + 1)
    P = np.stack([np.interp(per, np.arange(len(c)), c[:, i]) for i in (0, 1)], -1)
    P = soften(P, k * 4); P[0, 0] = 0
    q = np.linspace(0, len(P) - 1, m)
    return np.stack([np.interp(q, np.arange(len(P)), P[:, i]) for i in (0, 1)], -1)


def tube(name, chart, stations, m=8, steps=4, k=.8, span=None, rake=None, inward=False, **kw):
    """Closed sleeve through four-cornered cross-sections: (s, (x, y) * 4). rake(P) moves points along s."""
    t = np.array([[s, *np.ravel(c)] for s, c in stations], float); q = np.arange(len(t))
    fine = PchipInterpolator(q, t)(np.linspace(0, len(t) - 1, (len(t) - 1) * steps + 1))
    rows = []
    for f in fine:
        c = f[1:].reshape(4, 2); w = np.linspace(0, 1, m, endpoint=False)[:, None]
        ring4 = np.concatenate([c[i] * (1 - w) + c[(i + 1) % 4] * w for i in range(4)])
        ring4 = gaussian_filter1d(ring4, k, axis=0, mode='wrap')
        rows.append(np.c_[np.r_[ring4, ring4[:1]], np.full(4 * m + 1, f[0])])
    P = np.array(rows); s0, s1 = span or (fine[:, 0].min(), fine[:, 0].max())
    if rake: P[..., 2] += rake(P)
    uv = rect(chart, (P[..., 2] - s0) / (s1 - s0), np.repeat(np.linspace(0, 1, 4 * m + 1)[None], len(P), 0))
    N = grid_normals(P); seam_n = N[:, 0] + N[:, -1]; seam_n /= np.maximum(np.linalg.norm(seam_n, axis=-1, keepdims=True), 1e-9)
    N[:, 0] = N[:, -1] = seam_n
    r = len(P) // 2; out = np.sum(N[r, :, :2] * (P[r, :, :2] - P[r, :-1, :2].mean(0))) > 0
    add(name, P, uv, N, flip=(out == inward), **kw)


def blister(name, chart, centre, size, m=14, **kw):
    """A smooth egg-shaped bulge."""
    a, b = np.meshgrid(np.linspace(0, np.pi, m), np.linspace(0, 2 * np.pi, 2 * m), indexing='ij')
    d = np.stack([np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), -np.cos(a)], -1)
    P = np.array(centre) + d * size; N = d / np.array(size); N /= np.linalg.norm(N, axis=-1, keepdims=True)
    add(name, P, rect(chart, a / np.pi, b / 2 / np.pi), N if np.sum(grid_normals(P)[m // 2, 3] * d[m // 2, 3]) > 0 else -N, flip=np.sum(grid_normals(P)[m // 2, 3] * d[m // 2, 3]) < 0, **kw)


# ---------------------------------------------------------------- wings, tails, fin
def thick(c, t): return 5 * t * (.2969 * np.sqrt(c) - .126 * c - .3516 * c ** 2 + .2843 * c ** 3 - .1015 * c ** 4) + .0012


def blade(name, plan, chart, t, s0, s1, c0, c1, place, ns=10, nc=14, camber=0.0, nose=True, two=None, **kw):
    """One closed piece of an aerofoil. plan(s) -> leading edge, chord; place(span, s, y) -> xyz."""
    sp = np.linspace(s0, s1, ns)
    q = np.linspace(0, 1, nc)
    c = c0 + (c1 - c0) * (q ** 2 if c0 == 0 else q)
    le, ch = plan(sp)
    S = le[:, None] + c[None] * ch[:, None]
    X = np.repeat(sp[:, None], nc, 1)
    H = thick(c, t)[None] * ch[:, None]
    C = camber * 4 * c * (1 - c) * ch[:, None]
    charts = two or (chart, chart)
    faces = []
    for sign, name2 in ((1, charts[0]), (-1, charts[1])):
        P = place(X, S, C + sign * H)
        uv = rect(name2, *CHART[chart](S, X))
        N = grid_normals(P)
        up = place(X * 0, S * 0, np.ones_like(S)) - place(X * 0, S * 0, np.zeros_like(S))
        good = np.sum(N * up, -1).mean() * sign > 0
        add(name, P, uv, flip=not good, **kw)
        faces.append(P)
    T, B = faces
    centre = (T.mean((0, 1)) + B.mean((0, 1))) / 2
    walls = [(T[0], B[0]), (T[-1], B[-1]), (T[:, -1], B[:, -1])] + ([(T[:, 0], B[:, 0])] if c0 > 0 else [])
    for a, b in walls:
        W = np.stack([a, b]); n = np.cross(a[-1] - a[0], b[len(b) // 2] - a[len(a) // 2]); l = np.linalg.norm(n)
        if l < 1e-9: continue
        n /= l
        if np.dot(n, W.mean((0, 1)) - centre) < 0: n = -n
        g = grid_normals(W).mean((0, 1))
        add(name, W, rect('frame', np.full(W.shape[:2], .5), np.full(W.shape[:2], .5)), np.broadcast_to(n, W.shape).copy() * (1 if np.dot(g, n) > 0 else -1), flip=np.dot(g, n) < 0, **kw)


def axis(a, b): d = b - a; return tuple(d / np.linalg.norm(d))


# ---------------------------------------------------------------- small round things
def rod(name, chart, p0, p1, r0, r1=None, m=10, cap=True, **kw):
    p0, p1 = np.array(p0, float), np.array(p1, float); d = p1 - p0; L = np.linalg.norm(d); d /= L
    u = np.cross(d, [0, 1, 0] if abs(d[1]) < .9 else [1, 0, 0]); u /= np.linalg.norm(u); w = np.cross(d, u)
    a = np.linspace(0, 2 * np.pi, m + 1); r1 = r0 if r1 is None else r1
    prof = ([(0, 0), (0, r0), (L, r1), (L, 0)] if cap else [(0, r0), (L, r1)])
    C = np.cos(a)[:, None] * u + np.sin(a)[:, None] * w
    for (l0, q0), (l1, q1) in zip(prof, prof[1:]):
        P = np.stack([p0 + d * l0 + C * q0, p0 + d * l1 + C * q1])
        N = grid_normals(P); ref = C if l1 > l0 else np.broadcast_to(d * (-1 if l0 == 0 else 1), C.shape)
        if l1 == l0: N = np.broadcast_to(ref, P.shape).copy()
        g = grid_normals(P[:, :2] + 0)[:, 0].sum(0); fl = np.dot(np.cross(P[1, 0] - P[0, 0] if l1 > l0 else (P[1, 0] - P[0, 0]), P[int(q0 < q1), 1] - P[int(q0 < q1), 0]), ref[0]) < 0
        N = N if np.sum(N[0, 0] * ref[0]) > 0 else -N
        add(name, P, rect(chart, np.array([[l0 / L], [l1 / L]]).repeat(m + 1, 1), (a / 2 / np.pi)[None].repeat(2, 0)), -N if fl else N, flip=fl, **kw)


def plate(name, chart, pts, t, **kw):
    """A thin flat quad from four corners."""
    p = np.array(pts, float); n = np.cross(p[1] - p[0], p[3] - p[0]); n /= np.linalg.norm(n)
    for sg in (1, -1):
        P = np.array([[p[0], p[3]], [p[1], p[2]]]) + n * t * sg / 2
        u, w = np.meshgrid([.05, .95], [.05, .95], indexing='ij')
        N = np.broadcast_to(n * sg, P.shape).copy(); fl = sg < 0
        add(name, P, rect(chart, u, w), -N if fl else N, flip=fl, **kw)


def wheel(name, x, s, r, w, **kw):
    for x0, x1, q0, q1 in ((-w, -w * .7, .80, .95), (-w * .7, -w * .35, .95, 1), (-w * .35, w * .35, 1, 1), (w * .35, w * .7, 1, .95), (w * .7, w, .95, .80)):
        rod(name, 'rubber', (x + x0, -2 + r, s), (x + x1, -2 + r, s), r * q0, r * q1, 22, cap=False, **kw)
    rod(name, 'rubber', (x - w * .97, -2 + r, s), (x + w * .97, -2 + r, s), r * .82, m=22, **kw)
    rod(name, 'white', (x - w * 1.04, -2 + r, s), (x + w * 1.04, -2 + r, s), r * .56, m=18, **kw)
    rod(name, 'steel', (x - w * 1.2, -2 + r, s), (x + w * 1.2, -2 + r, s), r * .2, m=8, **kw)


# ---------------------------------------------------------------- painting
def rasterise():
    """Where on the jet every pixel of the atlas lies, which way it faces, and whether it is used."""
    for p in parts.values():
        for k in ('v', 'n', 'uv', 'f'): p[k] = np.concatenate(p[k])
    pos = np.zeros((SIZE, SIZE, 3), np.float32); nor = np.zeros((SIZE, SIZE, 3), np.float32); hit = np.zeros((SIZE, SIZE), bool)
    sw_top = R['white'][1]
    for name, p in parts.items():
        if name == 'glass': continue
        T = p['uv'][p['f']] * SIZE
        for t, f in zip(T, p['f']):
            if t[:, 1].min() >= sw_top: continue
            x0, y0 = np.floor(t.min(0)).astype(int); x1, y1 = np.ceil(t.max(0)).astype(int) + 1
            X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
            d = (t[1, 1] - t[2, 1]) * (t[0, 0] - t[2, 0]) + (t[2, 0] - t[1, 0]) * (t[0, 1] - t[2, 1])
            if abs(d) < 1e-9: continue
            a = ((t[1, 1] - t[2, 1]) * (X - t[2, 0]) + (t[2, 0] - t[1, 0]) * (Y - t[2, 1])) / d
            b = ((t[2, 1] - t[0, 1]) * (X - t[2, 0]) + (t[0, 0] - t[2, 0]) * (Y - t[2, 1])) / d
            c = 1 - a - b; ok = (a >= -.02) & (b >= -.02) & (c >= -.02)
            if not ok.any(): continue
            w = np.stack([a, b, c], -1)[ok]; yy, xx = Y[ok].astype(int), X[ok].astype(int)
            yy, xx = np.clip(yy, 0, SIZE - 1), np.clip(xx, 0, SIZE - 1)
            pos[yy, xx] = w @ p['v'][f]; nor[yy, xx] = w @ p['n'][f]; hit[yy, xx] = True
    return pos, nor, hit


def both(names=None):
    V, Fc, o = [], [], 0
    for n, p in parts.items():
        if n in ('glass', 'gun') or n.startswith(('gear', 'door', 'brace', 'well', 'tag')): continue
        V += [p['v'], p['v'] * [-1, 1, 1]]; Fc += [p['f'] + o, p['f'][:, ::-1] + o + len(p['v'])]; o += 2 * len(p['v'])
    return np.concatenate(V), np.concatenate(Fc)


def ambient(pos, nor, hit):
    """Contact shadow: how much of the sky each spot sees. Also fills the gaps between the areas."""
    V, Fc = both(); rays = RayMeshIntersector(trimesh.Trimesh(V, Fc, process=False))
    Q = 4; hs = hit[2::Q, 2::Q]; ps, ns = pos[2::Q, 2::Q][hs], nor[2::Q, 2::Q][hs]
    ns = ns / np.maximum(np.linalg.norm(ns, axis=1, keepdims=True), 1e-6)
    seen = np.zeros(len(ps)); K = 72
    for k in range(K):
        u1, u2 = (k + .5) / K, (k * .618034) % 1
        r, ph = np.sqrt(u1), 2 * np.pi * (u2 + rnd.random(len(ps)))
        t = np.cross(ns, np.where(np.abs(ns[:, 1:2]) < .9, [[0, 1, 0]], [[1, 0, 0]])); t /= np.linalg.norm(t, axis=1, keepdims=True); b = np.cross(ns, t)
        d = t * (r * np.cos(ph))[:, None] + b * (r * np.sin(ph))[:, None] + ns * np.sqrt(1 - u1)
        tri = rays.intersects_any(ps + ns * .012, d)
        seen += ~tri
    ao = np.ones(hs.shape); ao[hs] = seen / K
    i = distance_transform_edt(~hs, return_indices=True)[1]; ao = ao[i[0], i[1]]
    ao = zoom(gaussian_filter(ao, .8), Q, order=1)
    i = distance_transform_edt(~hit, return_indices=True)[1]
    pos, nor = pos[i[0], i[1]], nor[i[0], i[1]]
    return pos, nor, ao


# Panel lines and rivets, drawn at double size in atlas pixels
Z = 2
line_im, rivet_im, tone_im = Image.new('L', (SIZE * Z,) * 2, 0), Image.new('L', (SIZE * Z,) * 2, 0), Image.new('L', (SIZE, SIZE), 128)
L, V_, T = ImageDraw.Draw(line_im), ImageDraw.Draw(rivet_im), ImageDraw.Draw(tone_im)


def px(chart, u, v): x, y, w, h = R[chart]; return x + u * w, y + v * h


def seam(chart, pts, rivets=True, w=2, val=255, step=5.2):
    q = [px(chart, *p) for p in pts]
    L.line([(x * Z, y * Z) for x, y in q], fill=val, width=w)
    if not rivets: return
    for (x0, y0), (x1, y1) in zip(q, q[1:]):
        d = np.hypot(x1 - x0, y1 - y0); nx, ny = -(y1 - y0) / max(d, 1e-6), (x1 - x0) / max(d, 1e-6)
        for k in np.arange(step / 2, d, step):
            for sg in (-1, 1):
                cx, cy = (x0 + (x1 - x0) * k / d + nx * 3.2 * sg) * Z, (y0 + (y1 - y0) * k / d + ny * 3.2 * sg) * Z
                V_.ellipse([cx - .9, cy - .9, cx + .9, cy + .9], fill=200)


def tile(chart, u0, v0, u1, v1, d): (x0, y0), (x1, y1) = px(chart, u0, v0), px(chart, u1, v1); T.rectangle([x0, y0, x1, y1], fill=int(128 + d))


def hatch(chart, u0, v0, u1, v1, rivets=True): seam(chart, [(u0, v0), (u1, v0), (u1, v1), (u0, v1), (u0, v0)], rivets, step=4)


def drawn():
    """Seams, rivets and panel tones as pictures of the atlas' size."""
    line = np.asarray(line_im.resize((SIZE, SIZE), Image.BOX), float) / 255
    rivet = np.asarray(rivet_im.resize((SIZE, SIZE), Image.BOX), float) / 255
    tone = gaussian_filter((np.asarray(tone_im, float) - 128) / 128, .7)
    return line, rivet, tone


def noise(sx, sy):
    n = gaussian_filter(rnd.standard_normal((SIZE, SIZE)), (sy, sx), mode='wrap'); return n / n.std()


def chart_mask(*names):
    m = np.zeros((SIZE, SIZE), bool)
    for n in names: x, y, w, h = R[n]; m[y - 3:y + h + 3, x - 3:x + w + 3] = True
    return m


lin = lambda c: (np.array(c) / 255.0) ** 2.2
step_ = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
font = lambda k: ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', k)


def seep(line, keep=.965):
    """Dirt gathers in the seams and is dragged back by the wind."""
    trail = np.zeros_like(line); acc = np.zeros(SIZE)
    wet = line * np.clip(noise(2, 5) - .7, 0, 2)
    for x in range(SIZE): acc = np.maximum(acc * keep, wet[:, x]); trail[:, x] = acc
    return gaussian_filter(trail, (1.0, 2))


def save_textures(path, col, line, rivet, ao, rough, metal, smooth):
    """Colour, depth of seams and rivets as normals, and shadow, roughness and metal in one picture."""
    rgb = np.clip(col, 0, 1) ** (1 / 2.2) * 255
    Image.fromarray(rgb.round().astype(np.uint8)).save(f'{path}-color.webp', quality=84, method=6)
    hgt = -gaussian_filter(line, .7) * 1.5 - gaussian_filter(rivet, .5) * .5 + noise(16, 16) * .10 * (~chart_mask(*smooth, *SW))
    gy, gx = np.gradient(hgt); k = 1.1
    n3 = np.stack([-gx * k, gy * k, np.ones_like(gx)], -1); n3 /= np.linalg.norm(n3, axis=-1, keepdims=True)
    n3[chart_mask(*SW)] = [0, 0, 1]
    Image.fromarray(((n3 * .5 + .5) * 255).round().astype(np.uint8)).save(f'{path}-normal.webp', quality=88, method=6)
    orm = Image.fromarray((np.clip(np.stack([ao, rough, metal], -1), 0, 1) * 255).round().astype(np.uint8)).resize((1024, 1024), Image.BOX)
    orm.save(f'{path}-orm.webp', quality=84, method=6)


def save_mesh(path, CG, single):
    """One buffer for all parts. Those named in single exist once; names ending in R get a twin on the left."""
    head, vb, ib, vo, io = [], [], [], 0, 0
    SCALE = 9.0
    for name, p in parts.items():
        lone = name.endswith('R')
        variants = [(name, 1), (name[:-1] + 'L', -1)] if lone else [(name, 0)]
        for nm, side in variants:
            v, n, uv, f = p['v'], p['n'], p['uv'], p['f']
            mirror = side == 0 and name not in single
            if side == -1 or mirror:
                v2, n2, f2 = v * [-1, 1, 1], n * [-1, 1, 1], f[:, ::-1]
                if mirror:
                    v, n, uv, f = np.concatenate([v, v2]), np.concatenate([n, n2]), np.concatenate([uv, uv]), np.concatenate([f, f2 + len(v)])
                else: v, n, f = v2, n2, f2
            piv = np.array(p['pivot'], float) * [side or 1, 1, 1]; # The same angle moves both sides like a mirror image.
            ax = np.array(p['axis'], float) * [1, side or 1, side or 1]
            q = v - piv
            assert np.abs(q).max() < SCALE and len(v) < 65536, (nm, np.abs(q).max(), len(v))
            a = np.zeros(len(v), dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('t', '<u2', 2)])
            a['p'][:, :3] = np.round(q / SCALE * 32767); a['n'][:, :3] = np.round(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9) * 127); a['t'] = np.round(np.clip(uv, 0, 1) * 65535)
            head.append(dict(name=nm, v=[vo, len(v)], i=[io, f.size], pivot=[round(float(c), 4) for c in piv - [0, 0, CG]], axis=[round(float(c), 5) for c in ax]))
            vb.append(a); ib.append(f.astype('<u2').ravel()); vo += len(v); io += f.size
    js = json.dumps(dict(scale=SCALE, vertices=vo, indices=io, parts=head)).encode(); js += b' ' * (-len(js) % 4)
    raw = b''.join([struct.pack('<I', len(js)), js] + [a.tobytes() for a in vb + ib])
    with open(f'{path}.json', 'w') as fh: json.dump(dict(mesh=base64.b64encode(raw).decode()), fh)
    print(vo, 'vertices', io // 3, 'triangles', [os.path.getsize(path + e) // 1024 for e in ('.json', '-color.webp', '-normal.webp', '-orm.webp')], 'KB')
