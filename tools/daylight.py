"""Brings the F-16's panel to grey paint. That it is FS 36231 is from memory; that colour is #7e7e87 in full light (w3schools.com/colors/colors_fs595.asp), and the
picture showed it dark blue, as at dusk. Black bezels and the hood stay black. How much light reaches the panel is by judgement.
Run once, after build_cockpit.py: python3 tools/daylight.py public/cockpit.webp"""
import sys
import numpy as np
from PIL import Image

def lift(rgb, strength=1.2):
    v = rgb.mean(-1, keepdims=True)
    k = np.clip((v - 18) / 27, 0, 1); k = k * k * (3 - 2 * k)
    # Blue leaves the grey paint, but not the coloured lamps and lines
    spread = rgb.max(-1, keepdims=True) - rgb.min(-1, keepdims=True)
    grey = np.clip(1 - (spread - 22) / 20, 0, 1) * .8
    out = rgb + (v * np.array([.995, .995, 1.02]) - rgb) * grey
    return np.clip(out * (1 + strength * k * (1 - v / 255)), 0, 255)

if __name__ == '__main__':
    a = np.array(Image.open(sys.argv[1]).convert('RGBA')); top = int(1060 * a.shape[1] / 1116)
    a[top:, :, :3] = lift(a[top:, :, :3].astype(np.float32)).round().astype(np.uint8)
    Image.fromarray(a).save(sys.argv[1], quality=88, alpha_quality=95, method=6, exact=True)
