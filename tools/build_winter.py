"""Pictures for the mountain mission: python tools/build_winter.py <sources> public

<sources> holds qoya-qor.png (snowy cliff), beton.png (old concrete) and qaragay.png (16 conifers on magenta, two in each of
4 x 2 cells), all made with Kie AI (nano-banana-pro). Writes snowrock.webp, concrete.webp and spruces.webp (8 x 2 trees).
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter

SRC, OUT = sys.argv[1], sys.argv[2]


def seamless(t, f=.16):
    """Lays the picture over its own half-shifted copy, so that opposite edges meet."""
    n = t.shape[0]; a = np.minimum(np.arange(n), np.arange(n)[::-1]) / (n * f)
    w = np.clip(np.minimum.outer(a, a), 0, 1)[..., None]; w = w * w * (3 - 2 * w)
    return t * w + np.roll(t, (n // 2, n // 2), (0, 1)) * (1 - w)


def surface(name, to, size, even, quality):
    im = np.asarray(Image.open(f'{SRC}/{name}.png').convert('RGB').resize((size, size), Image.LANCZOS), float)
    low = np.stack([gaussian_filter(im[..., c], size / 5, mode='wrap') for c in range(3)], -1)
    im = np.clip(im - (low - im.mean((0, 1))) * even, 0, 255)
    Image.fromarray(seamless(im).round().astype(np.uint8)).save(f'{OUT}/{to}.webp', quality=quality, method=6)


def spruces():
    im = np.asarray(Image.open(f'{SRC}/qaragay.png').convert('RGB'), float)
    H, W, SW, SH = im.shape[0] // 2, im.shape[1] / 8, 192, 512
    sheet = np.zeros((SH * 2, SW * 8, 4))
    for k in range(16):
        x = int(k % 8 * W); c = im[k // 8 * H + 12:(k // 8 + 1) * H - 12, x + 10:x + int(W) - 10]
        a = 1 - np.clip((np.minimum(c[..., 0], c[..., 2]) - c[..., 1] + 2) / 170, 0, 1); a = np.where(a < .12, 0, a)
        rgb = np.clip((c - (1 - a[..., None]) * [255, 0, 255]) / np.maximum(a[..., None], .1), 0, 255)
        rgb[..., 0] = np.minimum(rgb[..., 0], rgb[..., 1] * 1.15 + 4); rgb[..., 2] = np.minimum(rgb[..., 2], rgb[..., 1] * 1.08 + 4)
        ys, xs = np.where(a > .5); y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
        solid = distance_transform_edt(a < .985, return_indices=True)[1]
        rgb = np.where(a[..., None] > .985, rgb, rgb[solid[0], solid[1]])
        q = max((y1 - y0) / (SH - 8), (x1 - x0) / (SW - 6)); w, h = int((x1 - x0) / q), int((y1 - y0) / q)
        cut = lambda t: np.asarray(Image.fromarray(t[y0:y1, x0:x1].astype(np.uint8)).resize((w, h), Image.LANCZOS), float)
        X, Y = k % 8 * SW + (SW - w) // 2, k // 8 * SH + SH - h
        sheet[Y:Y + h, X:X + w, :3] = cut(rgb); sheet[Y:Y + h, X:X + w, 3] = cut(a * 255)
    # Needle colour runs on under the empty parts, so that shrunken copies have no dark rims.
    i = distance_transform_edt(sheet[..., 3] < 128, return_indices=True)[1]; k = sheet[..., 3:] / 255
    sheet[..., :3] = sheet[..., :3] * k + sheet[i[0], i[1], :3] * (1 - k)
    Image.fromarray(sheet.round().astype(np.uint8)).save(f'{OUT}/spruces.webp', quality=84, alpha_quality=88, method=6, exact=True)


surface('qoya-qor', 'snowrock', 1024, .8, 78)
surface('beton', 'concrete', 768, .6, 78)
spruces()
