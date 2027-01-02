"""Makes the F/A-18E's head-up display as wide as the F-16's: in the first picture it was the smallest of the four, too small for angle of attack and Mach number.
How wide it is in truth against the F-16's: no source found, by judgement. Run once, after build_cockpit18.py and before build_lit.py: python3 tools/glass18.py public/f18-cockpit.webp"""
import sys
import numpy as np
from PIL import Image

WIDER = 34  # how far each post moves, on the game's grid of 1116 x 2000
im = Image.open(sys.argv[1]).convert('RGBA'); a = np.array(im); k = im.width / 1116
p = lambda v: round(v * k)
# Top of the frame, top of the posts, edge of the hood; outer and inner side of the posts, the knob between them
top, head, foot, mid = p(462), p(575), p(895), 557 * k
x0, x1, r1, r0, shift = p(340), p(425), p(690), p(778), p(WIDER)
knob = (slice(p(852), foot), slice(p(524), p(592)))
def wide(part, w):
    """Stretched sideways; colours are weighed by how solid they are, or the edges go dark"""
    f = part.astype(np.float32); f[..., :3] *= f[..., 3:] / 255
    m = np.stack([np.array(Image.fromarray(f[..., c]).resize((w, f.shape[0]), Image.BICUBIC)) for c in range(4)], -1)
    m[..., 3] = np.clip(m[..., 3], 0, 255); m[..., :3] = np.clip(m[..., :3] * 255 / np.maximum(m[..., 3:], 1), 0, 255)
    return m.round().astype(np.uint8)
new = np.zeros((foot - top, im.width, 4), np.uint8); old = a[top:foot].copy(); old[p(890) - top:] = old[p(890) - top]; kept = a[knob].copy()
s = (mid - p(365) + shift) / (mid - p(365)); l = p(350); r = p(764); x = round(mid - (mid - l) * s); w = round((r - l) * s)
new[:head - top, x:x + w] = wide(old[:head - top, l:r], w)
low = old[head - top:]; cut = low.copy(); cut[knob[0].start - head:, knob[1]] = 0
new[head - top:, x0 - shift:x1 - shift] = low[:, x0:x1]; new[head - top:, r1 + shift:r0 + shift] = low[:, r1:r0]
new[head - top:, x1 - shift:r1 + shift] = wide(cut[:, x1:r1], r1 - x1 + 2 * shift)
a[top:foot, x0 - shift:r0 + shift] = new[:, x0 - shift:r0 + shift]
a[knob] = kept
# The edge of the hood is not quite level: the posts go on behind it
for lo, hi in ((x0 - shift, x1 - shift), (r1 + shift, r0 + shift)):
    solid = a[foot - 1, lo:hi, 3] > 200; n = p(14)
    b = np.repeat(a[foot - 1:foot, lo:hi], n, 0); b[:, ~solid] = 0; b = Image.fromarray(b)
    b.alpha_composite(Image.fromarray(a[foot:foot + n, lo:hi])); a[foot:foot + n, lo:hi] = np.array(b)
a[a[..., 3] == 0, :3] = 20
Image.fromarray(a).save(sys.argv[1], quality=86, alpha_quality=92, method=6)
