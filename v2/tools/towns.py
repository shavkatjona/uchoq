"""The villages along the way, found again on way.webp: the first map (way.py) knew only the bright, bare ones and left out those that stand among gardens.
A village is where light roofs and dark trees change from dot to dot over a wide area; a field is even, its border is a thin line. Writes the green of kinds.webp."""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.ndimage import gaussian_filter, zoom, label, binary_opening, binary_closing, binary_dilation
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/land')
def villages(p, wet=0., hint=0., river=None):
    """How closely houses stand, 0 to 1, for a picture of 12.5 m to the dot. wet: water, hint: where an earlier map had a town, river: its dots."""
    l = p @ np.array([.4, .5, .1], np.float32)
    fine = l - gaussian_filter(l, 1.6); busy = np.sqrt(gaussian_filter(fine ** 2, 2.2)) # how much neighbours differ, apart from slow changes
    # a border is busy along a line only: there all slopes point one way, in a village they point everywhere
    gy, gx = np.gradient(l); G = lambda a: gaussian_filter(a, 4.5); xx, yy, xy = G(gx * gx), G(gy * gy), G(gx * gy); one = np.sqrt((xx - yy) ** 2 + 4 * xy * xy) / (xx + yy + 1e-7)
    leaf = p[..., 1] - p[..., 0]; mixed = np.sqrt(gaussian_filter((leaf - gaussian_filter(leaf, 1.6)) ** 2, 3.)) # roofs beside trees, which bare steppe has not
    on = ((busy > .033) & (one < .56) & ((mixed > .0042) | (busy > .046)) | (busy > .045) & (hint > .45) & (one < .8)).astype(np.float32); share = gaussian_filter(on, 5.)
    t = np.clip((share - .50) * 4., 0, 1) * np.clip((busy - .020) * 50, 0, 1); m = binary_opening(t > .35, iterations=4); lab, n = label(m); big = np.bincount(lab.ravel()) > 420; big[0] = False; m = binary_closing(big[lab], iterations=3); t = gaussian_filter(m.astype(np.float32), 1.2) * (wet < .3)
    bare = np.clip((gaussian_filter(l, 4.) - gaussian_filter(leaf, 4.) * 2.2 - .27) / .18, 0, 1); print('bare', np.percentile(bare[m], [10, 30, 50, 70, 90]).round(2)); t *= .37 + .6 * bare # how closely the houses stand: thin among gardens, thick where roofs fill the picture
    # farmsteads and short rows of houses by a road: a small patch of the same kind among the fields; gullies of bare hills look alike but have no green beside the bright
    G = lambda a: gaussian_filter(a, 2.6); xx, yy, xy = G(gx * gx), G(gy * gy), G(gx * gy); few = np.sqrt((xx - yy) ** 2 + 4 * xy * xy) / (xx + yy + 1e-7); near = np.sqrt(gaussian_filter(fine ** 2, 1.6)); side = np.sqrt(gaussian_filter((leaf - gaussian_filter(leaf, 1.6)) ** 2, 2.2)); pale = gaussian_filter(l, 4.) - gaussian_filter(leaf, 4.) * 2.2
    thin = (gaussian_filter(((near > .03) & (few < .5)).astype(np.float32), 2.2) > .5) & ~binary_dilation(t > .2, iterations=2) & (wet < .3)
    if river is not None: thin &= ~binary_dilation(river, iterations=4) # a picture with the river in its alpha: its stones are no houses
    lab, n = label(binary_opening(thin, iterations=2)); i = np.arange(n + 1); big = np.bincount(lab.ravel()); ok = (big > 45) & (ndimage.mean(side, lab, i) > .0065) & (ndimage.mean(pale, lab, i) < .40); ok[0] = False; print('farmsteads', ok.sum(), 'of', n)
    t = np.maximum(t, gaussian_filter(binary_dilation(ok[lab], iterations=1).astype(np.float32), .8) * .47)
    return t
if __name__ == "__main__":
    src = sys.argv[1] if len(sys.argv) > 1 else f'{D}/kinds.webp'
    p = np.asarray(Image.open(f'{D}/way.webp').convert('RGB')).astype(np.float32) / 255
    K = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255; k = K[1024:]; up = lambda a: zoom(a, 2, order=1)
    river = up(np.asarray(Image.open(sys.argv[2]))[1024:, :, 3].astype(np.float32)) < 250 if len(sys.argv) > 2 else None # a picture with the river in its alpha
    t = villages(p, up(k[..., 0]), up(k[..., 1]), river)
    t = t[::2, ::2] * .25 + t[1::2, ::2] * .25 + t[::2, 1::2] * .25 + t[1::2, 1::2] * .25; old = k[..., 1].copy(); new = t * (np.arange(2048)[None] * 25 > 2600) + old * (np.arange(2048)[None] * 25 <= 2600); print('village share before', (old > .43).mean().round(4), 'now', (new > .43).mean().round(4))
    K = K.copy(); K[1024:, :, 1] = new; Image.fromarray((K * 255 + .5).astype('u1')).save(f'{D}/kinds.webp', quality=78, method=6); print(os.path.getsize(f'{D}/kinds.webp') // 1024, 'KB')
