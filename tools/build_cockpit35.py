"""Cuts the F-35 cockpit picture into an overlay: the green outside becomes transparent, invented lettering goes.

Usage: python build_cockpit35.py <cockpit.png 1536x2752> <output dir>
"""
import sys
import cv2, numpy as np
from PIL import Image

src = cv2.cvtColor(cv2.imread(sys.argv[1]), cv2.COLOR_BGR2RGB)
H, W = src.shape[:2]
a = src.astype(np.float32)
other = np.maximum(a[..., 0], a[..., 2])
alpha = 1 - np.clip((a[..., 1] - other - 12) / 200, 0, 1)
alpha = np.clip((alpha - .12) / .76, 0, 1)
# Edge pixels lose the green that shone into them.
a[..., 1] = np.minimum(a[..., 1], other * 1.02 + 2)
solid = alpha > .97
img = np.clip(a, 0, 255).astype(np.uint8)
img = cv2.inpaint(img, ((alpha > 0) & ~solid).astype(np.uint8), 4, cv2.INPAINT_TELEA)

# Small bright strokes on the side panels are lettering without meaning.
def wipe(x0, y0, x1, y1, thr=26):
    p = img[y0:y1, x0:x1]; l = p.max(-1)
    m = (cv2.morphologyEx(l, cv2.MORPH_TOPHAT, cv2.getStructuringElement(cv2.MORPH_RECT, (9, 9))) > thr).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(cv2.dilate(m, np.ones((3, 9), np.uint8)))
    keep = np.zeros_like(m)
    for i in range(1, n):
        if st[i, 3] < 24: keep[lab == i] = 1
    img[y0:y1, x0:x1] = cv2.inpaint(p, cv2.dilate(keep, np.ones((3, 3), np.uint8)), 5, cv2.INPAINT_TELEA)
for box in ((0, 1880, 200, 2050), (0, 2090, 190, 2280), (0, 2350, 80, 2500), (170, 1600, 240, 1800), (1330, 1880, 1536, 2060), (1360, 2080, 1536, 2500), (575, 1890, 640, 2100), (590, 2140, 700, 2190), (890, 1890, 960, 2110)): wipe(*box)
# Live screens: plain dark glass
for x0, y0, x1, y1 in ((276, 1360, 1261, 1804), (670, 1909, 862, 2104)): img[y0:y1, x0:x1] = (4, 6, 8)

rgba = np.dstack([img, (alpha * 255).astype(np.uint8)]); rgba[alpha == 0, :3] = 20
im = Image.fromarray(rgba).resize((1206, round(1206 * H / W)), Image.LANCZOS)
im.save(sys.argv[2] + '/f35-cockpit.webp', quality=84, alpha_quality=90, method=6)
test = Image.new('RGBA', im.size, (120, 170, 220, 255)); test.alpha_composite(im); test.convert('RGB').save('/tmp/cockpit-test.jpg', quality=90)
