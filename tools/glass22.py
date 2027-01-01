"""Makes the F-22's head-up display wider than the F-16's, as it is: its field of view is 30 by 25 degrees (oocities.org/southbeach/bay/8200/Cockpit.htm),
the F-16's shows 20 across at once (Marconi's text, quoted at forum.warthunder.com). Here the glass comes to about 27 degrees, what the hood has room for.
The shape of the arch is by judgement. Run once, after build_cockpit22.py: python3 tools/glass22.py public/f22-cockpit.webp"""
import sys
import numpy as np
from PIL import Image

WIDER = 150  # how far each post moves, on the game's grid of 1116 x 2000
im = Image.open(sys.argv[1]).convert('RGBA'); a = np.array(im); k = im.width / 1116
# In pixels of the picture: top of the glass, top of the posts, where the posts are cut, the lowest they can reach; post columns and the middle
top, head, cut, foot = 470, 559, 965, 1080
x0, x1, mid, shift = 405, 450, 603, round(WIDER * k)
back = np.zeros_like(a)
# The arch: stretched as a whole, its ends stay on the posts. Colours are weighed by how solid they are, or the edge goes dark.
f = a[top:head, 405:802].astype(np.float32); f[..., :3] *= f[..., 3:] / 255
s = (mid - 428 + shift) / (mid - 428); w = round(f.shape[1] * s); x = round(mid - (mid - 405) * s)
m = np.stack([np.array(Image.fromarray(f[..., c]).resize((w, head - top), Image.BICUBIC)) for c in range(4)], -1)
m[..., 3] = np.clip(m[..., 3], 0, 255); m[..., :3] = np.clip(m[..., :3] * 255 / np.maximum(m[..., 3:], 1), 0, 255)
back[top:head, x:x + w] = m.round().astype(np.uint8)
# The posts: moved, and carried on down behind the hood
for lo, hi, d in ((x0, x1, -shift), (1206 - x1, 1206 - x0, shift)):
    for y in range(head, foot): back[y, lo + d:hi + d] = a[min(y, cut), lo:hi]
a[top:cut, x0:1206 - x0] = (20, 20, 20, 0)
# What is left of the old feet above the edge of the hood
for lo, hi, ya, yb in ((415, 455, 1016, 1007), (752, 792, 1007, 1016)):
    for c in range(lo, hi):
        y = round(ya + (yb - ya) * (c - lo) / (hi - lo)); a[cut:y, c] = (20, 20, 20, 0); a[y:y + 6, c] = a[y + 6, c]
out = Image.fromarray(back); out.alpha_composite(Image.fromarray(a)); r = np.array(out); r[r[..., 3] == 0, :3] = 20
Image.fromarray(r).save(sys.argv[1], quality=86, alpha_quality=92, method=6)
