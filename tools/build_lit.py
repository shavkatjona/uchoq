"""The panels at night: their letters, scales and keys are lit from behind.

Takes what is small and bright out of the picture of each cockpit, only inside the places below, and writes a black picture with
the lit signs in the pale green that night vision goggles allow. Hue, strength and which keys are lit are by judgement.
"""
from PIL import Image, ImageFilter
import numpy as np

# Picture, result, size of what counts as small (odd), strength, and the places: x0, y0, x1, y1 on the picture at half its size
PANELS = [
    ('cockpit', 'cockpit-lit', 7, 0.8, [(215, 597, 395, 772), (32, 612, 202, 776), (412, 640, 568, 776), (244, 800, 362, 932), (30, 780, 202, 962), (404, 780, 580, 962), (0, 700, 26, 960), (582, 760, 603, 960), (212, 930, 392, 1000)]),
    ('f35-cockpit', 'f35-lit', 5, 0.8, [(66, 628, 92, 716), (0, 730, 97, 802), (0, 818, 80, 894), (225, 738, 378, 840), (225, 842, 276, 856), (524, 736, 603, 802), (524, 826, 603, 972)]),
    ('f18-cockpit', 'f18-lit', 17, 0.3, [(55, 582, 212, 738), (212, 672, 392, 690), (396, 582, 552, 738), (16, 636, 58, 680), (216, 766, 391, 940)]),
    ('f22-cockpit', 'f22-lit', 17, 0.42, [(240, 540, 300, 580), (106, 640, 226, 766), (226, 626, 378, 778), (378, 640, 497, 766), (238, 794, 364, 920)]),
]
for name, result, small, strength, places in PANELS:
    im = Image.open(f'public/{name}.webp').convert('RGBA'); im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
    a = np.asarray(im).astype(float); light = a[..., :3].max(2) * a[..., 3] / 255
    ground = Image.fromarray(light.astype('uint8')).filter(ImageFilter.MinFilter(small)).filter(ImageFilter.MaxFilter(small))
    sign = np.clip((light - np.asarray(ground).astype(float) - 38) * 3, 0, 255); keep = np.zeros_like(sign)
    for x0, y0, x1, y1 in places: keep[y0:y1, x0:x1] = 1
    t = Image.fromarray((sign * keep).astype('uint8')); soft = np.asarray(t.filter(ImageFilter.GaussianBlur(3))).astype(float)
    t = np.asarray(t).astype(float) * strength + soft * strength * 0.44
    out = np.clip(t[..., None] * np.array([0.55, 1, 0.7]), 0, 255).astype('uint8')
    Image.fromarray(out).save(f'public/{result}.webp', quality=72, method=6)
