"""The F-16's panel at night: its letters, figures and scales are lit from behind.

Takes what is small and bright out of public/cockpit.webp, only inside the places below, and writes public/cockpit-lit.webp:
black, with the lit letters in the pale green that night vision goggles allow. The hue and the strength are by judgement.
"""
from PIL import Image, ImageFilter
import numpy as np

# x0, y0, x1, y1 on the picture at half its size
LIT = [(215, 597, 395, 772), (32, 612, 202, 776), (412, 640, 568, 776), (244, 800, 362, 932), (30, 780, 202, 962), (404, 780, 580, 962), (0, 700, 26, 960), (582, 760, 603, 960), (212, 930, 392, 1000)]
im = Image.open('public/cockpit.webp').convert('RGBA'); im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
a = np.asarray(im).astype(float); light = a[..., :3].max(2) * a[..., 3] / 255
ground = Image.fromarray(light.astype('uint8')).filter(ImageFilter.MinFilter(7)).filter(ImageFilter.MaxFilter(7))
sign = np.clip((light - np.asarray(ground).astype(float) - 38) * 3, 0, 255); keep = np.zeros_like(sign)
for x0, y0, x1, y1 in LIT: keep[y0:y1, x0:x1] = 1
t = Image.fromarray((sign * keep).astype('uint8')); soft = np.asarray(t.filter(ImageFilter.GaussianBlur(3))).astype(float)
t = np.asarray(t).astype(float) * 0.8 + soft * 0.35
out = np.clip(t[..., None] * np.array([0.55, 1, 0.7]), 0, 255).astype('uint8')
Image.fromarray(out).save('public/cockpit-lit.webp', quality=72, method=6)
