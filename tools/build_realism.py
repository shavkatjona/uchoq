"""Photographic plants, building materials and parked jets: python tools/build_realism.py <sources> public

<sources> holds trees.png (plants on magenta, 4 x 2 cells) and mat.png (materials, 4 x 4 tiles), both made
with Kie AI (nano-banana-pro). The parked jets are a light copy of public/jet.json with the paint in its points.
"""
import base64, json, struct, sys
import fast_simplification
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.spatial import cKDTree

SRC, OUT = sys.argv[1], sys.argv[2]


def plants():
    im = np.asarray(Image.open(f'{SRC}/trees.png').convert('RGB'), float)
    H, W = im.shape[0] // 2, im.shape[1] // 4
    S = 256
    sheet = np.zeros((S * 2, S * 4, 4))
    # The game expects round trees first and a poplar as number 3.
    for to, frm in enumerate([2, 3, 4, 0, 5, 1, 6, 7]):
        c = im[frm // 4 * H + 14:(frm // 4 + 1) * H - 14, frm % 4 * W + 14:(frm % 4 + 1) * W - 14]
        a = 1 - np.clip((np.minimum(c[..., 0], c[..., 2]) - c[..., 1] + 2) / 170, 0, 1)
        a = np.where(a < .12, 0, a)
        rgb = np.clip((c - (1 - a[..., None]) * [255, 0, 255]) / np.maximum(a[..., None], .1), 0, 255)
        # What is left of the pink fringe turns into the green beside it.
        rgb[..., 0] = np.minimum(rgb[..., 0], rgb[..., 1] * 1.12); rgb[..., 2] = np.minimum(rgb[..., 2], rgb[..., 1] * .95)
        ys, xs = np.where(a > .5); y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
        solid = distance_transform_edt(a < .985, return_indices=True)[1]
        rgb = np.where(a[..., None] > .985, rgb, rgb[solid[0], solid[1]])
        q = max(y1 - y0, x1 - x0) / (S - 6)
        w, h = int((x1 - x0) / q), int((y1 - y0) / q)
        cut = lambda k: np.asarray(Image.fromarray(k[y0:y1, x0:x1].astype(np.uint8)).resize((w, h), Image.LANCZOS), float)
        X, Y = to % 4 * S + (S - w) // 2, to // 4 * S + S - h
        sheet[Y:Y + h, X:X + w, :3] = cut(rgb); sheet[Y:Y + h, X:X + w, 3] = cut(a * 255)
    # The last cell is a tuft of dry steppe grass, drawn blade by blade.
    r = np.random.default_rng(3); big = Image.new('RGBA', (S * 4, S * 4)); g = ImageDraw.Draw(big)
    for k in range(420):
        x0 = S * 2 + r.normal(0, S * .55); lean = r.normal(0, .5) + (x0 - S * 2) / (S * 2.2); h = S * 4 * r.uniform(.35, .97) * (1 - .35 * abs(x0 - S * 2) / (S * 2)); b = r.uniform(.6, 1.15)
        hue = np.array([150, 140, 82]) if r.random() < .6 else np.array([112, 124, 60])
        q = [(x0 + lean * h * .55 * t * t, S * 4 - h * (t - .12 * abs(lean) * t * t)) for t in np.linspace(0, 1, 9)]
        for i in range(8): g.line([q[i], q[i + 1]], fill=(*(hue * b * (.45 + .6 * i / 7)).astype(int).tolist(), 255), width=max(3, int(11 - i * 1.1)))
    sheet[S:, S * 3:] = np.asarray(big.resize((S, S), Image.LANCZOS), float)
    # Leaf colour runs on under the empty parts, so that shrunken copies have no dark rims.
    i = distance_transform_edt(sheet[..., 3] < 128, return_indices=True)[1]
    fill = sheet[i[0], i[1], :3]
    k = sheet[..., 3:] / 255
    sheet[..., :3] = sheet[..., :3] * k + fill * (1 - k)
    Image.fromarray(sheet.round().astype(np.uint8)).save(f'{OUT}/trees.webp', quality=86, alpha_quality=88, method=6, exact=True)


def seamless(t, f=.16):
    """Lays the picture over its own half-shifted copy, so that opposite edges meet."""
    n = t.shape[0]; a = np.minimum(np.arange(n), np.arange(n)[::-1]) / (n * f)
    w = np.clip(np.minimum.outer(a, a), 0, 1)[..., None]; w = w * w * (3 - 2 * w)
    return t * w + np.roll(t, (n // 2, n // 2), (0, 1)) * (1 - w)


def materials():
    im = Image.open(f'{SRC}/mat.png').convert('RGB'); Q = im.width // 4; S = 384
    out = Image.new('RGB', (S * 4, S * 4))
    for k in range(16):
        x, y = k % 4 * Q, k // 4 * Q
        # Doors and windows are cut where the pattern repeats; the rest lose only their soft borders.
        l, t, r, b = {4: (0, 25, 0, 27), 1: (62, 80, 52, 18), 5: (30, 46, 34, 40), 6: (66, 78, 62, 22), 12: (30, 30, 30, 30), 13: (4, 4, 4, 270)}.get(k, (5, 5, 5, 5))
        tile = np.asarray(im.crop((x + l, y + t, x + Q - r, y + Q - b)).resize((S, S), Image.LANCZOS), float)
        if k in (8, 9, 10, 11, 2, 15):
            low = np.stack([gaussian_filter(tile[..., c], S / 5, mode='wrap') for c in range(3)], -1)
            tile = np.clip(tile - (low - tile.mean((0, 1))) * .85, 0, 255)
            if k != 8: tile = seamless(tile)
        out.paste(Image.fromarray(tile.round().astype(np.uint8)), (k % 4 * S, k // 4 * S))
    out.save(f'{OUT}/materials.webp', quality=80, method=6)


def parked():
    raw = base64.b64decode(json.load(open(f'{OUT}/jet.json'))['mesh']); n = struct.unpack('<I', raw[:4])[0]
    head = json.loads(raw[4:4 + n]); pts = np.frombuffer(raw, [('p', '<i2', 4), ('n', 'i1', 4), ('t', '<u2', 2)], head['vertices'], 4 + n)
    idx = np.frombuffer(raw, '<u2', head['indices'], 4 + n + head['vertices'] * 16)
    paint = np.asarray(Image.open(f'{OUT}/jet-color.webp').convert('RGB'), float); N = paint.shape[0]
    V, F, C, o = [], [], [], 0
    for p in head['parts']:
        if p['name'] in ('nozzle',) : target = .95
        elif p['name'] in ('body', 'glass'): target = .925
        else: target = .75
        a = pts[p['v'][0]:p['v'][0] + p['v'][1]]; f = idx[p['i'][0]:p['i'][0] + p['i'][1]].reshape(-1, 3).astype(int)
        v = a['p'][:, :3] / 32767 * head['scale'] + p['pivot']; uv = a['t'] / 65535 * (N - 1)
        # Only right halves are stored
        if p.get('twin'): m = [-1, 1, 1]; o_ = len(v); v, uv, f = np.r_[v, v * m], np.r_[uv, uv], np.r_[f, f[:, ::-1] + o_]
        c = paint[uv[:, 1].astype(int), uv[:, 0].astype(int)] if p['name'] != 'glass' else np.full((len(v), 3), [30, 34, 36.])
        # Points that differ only in paint are joined, or the shape would tear when it is thinned.
        key, inv = np.unique(np.round(v, 3), axis=0, return_inverse=True); f = inv.reshape(-1)[f]
        f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        if len(f) > 300: v2, f2 = fast_simplification.simplify(key.astype(np.float32), f, target)
        else: v2, f2 = key, f
        near = cKDTree(v).query(v2)[1]
        V.append(v2); C.append(c[near]); F.append(f2 + o); o += len(v2)
    V, F, C = np.concatenate(V), np.concatenate(F), np.concatenate(C)
    assert len(V) < 65536
    data = np.round(V / 9 * 32767).astype('<i2').tobytes() + b'\0' * (len(V) * 6 % 4)
    json.dump(dict(points=len(V), scale=9, mesh=base64.b64encode(data + F.astype('<u2').tobytes()).decode(), paint=base64.b64encode(C.round().astype(np.uint8).tobytes()).decode()), open(f'{OUT}/parked.json', 'w'))
    print('parked', len(V), len(F))


for job in sys.argv[3:] or ['plants', 'materials', 'parked']: globals()[job]()
