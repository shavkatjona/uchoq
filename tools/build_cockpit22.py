"""Cuts the F-22 cockpit picture into an overlay: the green outside becomes transparent, the button caps lose their glare.

Usage: python build_cockpit22.py <cockpit.png 1536x2752> <output dir>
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
# Grey caps, not white ones: beside the live screens they would glare. The paint loses its blue cast.
f = img.astype(np.float32); l = f.max(-1, keepdims=True)
f *= np.where(l > 120, (120 + (l - 120) * .45) / np.maximum(l, 1), 1); f *= [1.03, 1.0, .95]
img = np.clip(f, 0, 255).astype(np.uint8)
# Live screens, on the game's grid of 1116 x 2000: plain dark glass
for box in ((556, 966, 656, 1063), (304, 1064, 416, 1152), (700, 1064, 812, 1152), (447, 1184, 669, 1407), (226, 1215, 399, 1388), (717, 1215, 891, 1388), (471, 1499, 645, 1674)):
    x0, y0, x1, y1 = [round(v * W / 1116) for v in box]; img[y0:y1, x0:x1] = (4, 7, 9)

rgba = np.dstack([img, (alpha * 255).astype(np.uint8)]); rgba[alpha == 0, :3] = 20
Image.fromarray(rgba).resize((1206, round(1206 * H / W)), Image.LANCZOS).save(sys.argv[2] + '/f22-cockpit.webp', quality=84, alpha_quality=90, method=6)
