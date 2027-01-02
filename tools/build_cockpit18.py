"""Cuts the F/A-18E cockpit picture into an overlay: the green outside becomes transparent, invented lettering goes.

Usage: python build_cockpit18.py <cockpit.png 1536x2752> <output dir>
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

# Positions are measured on the game's grid, 1116 x 2000.
def px(*box): return [round(v * W / 1116) for v in box]

# Small bright strokes round the knobs are lettering without meaning.
def wipe(*box):
    x0, y0, x1, y1 = px(*box)
    p = img[y0:y1, x0:x1]; l = p.max(-1)
    m = (cv2.morphologyEx(l, cv2.MORPH_TOPHAT, cv2.getStructuringElement(cv2.MORPH_RECT, (13, 13))) > 24).astype(np.uint8)
    img[y0:y1, x0:x1] = cv2.inpaint(p, cv2.dilate(m, np.ones((5, 5), np.uint8)), 5, cv2.INPAINT_TELEA)
for box in ((474, 1279, 500, 1292), (618, 1279, 642, 1292), (490, 1342, 545, 1372), (606, 1342, 625, 1352), (596, 1352, 610, 1382), (194, 1590, 262, 1603),
            (1028, 1172, 1046, 1186), (1046, 1220, 1082, 1236), (1072, 1210, 1086, 1222), (402, 1056, 426, 1064), (402, 1120, 426, 1128), (402, 1163, 426, 1175), (690, 1056, 714, 1064), (690, 1163, 714, 1175)): wipe(*box)
# Live screens: plain dark glass
for box in ((139, 1117, 353, 1330), (764, 1117, 984, 1330), (437, 1032, 681, 1237), (442, 1461, 677, 1694), (206, 1445, 370, 1583)):
    x0, y0, x1, y1 = px(*box); img[y0:y1, x0:x1] = (4, 7, 6)

rgba = np.dstack([img, (alpha * 255).astype(np.uint8)]); rgba[alpha == 0, :3] = 20
Image.fromarray(rgba).resize((1206, round(1206 * H / W)), Image.LANCZOS).save(sys.argv[2] + '/f18-cockpit.webp', quality=84, alpha_quality=90, method=6)
