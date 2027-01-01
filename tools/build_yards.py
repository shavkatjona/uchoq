"""Puts things into the yards of town.webp: beds of vegetables where the picture is green, a wide low seat, washing, hay, an oven, people.
Writes `things` into src/world/town.json: kind, middle along and across the block, turn, width, depth. Run after build_ground.py."""
import json, random
import numpy as np
from PIL import Image

FILE = 'src/world/town.json'
town = json.load(open(FILE))
pic = np.asarray(Image.open('public/town.webp').convert('RGB')).astype(float)
k = pic.shape[0] / 256
green = (pic[..., 1] > pic[..., 0] * 1.12) & (pic[..., 1] > pic[..., 2] * 1.25)
random.seed(7)
homes = [town['houses'][i:i + 6] for i in range(0, len(town['houses']), 6)]
crowns = [town['crowns'][i:i + 3] for i in range(0, len(town['crowns']), 3)]
yards = [town['yards'][i:i + 5] for i in range(0, len(town['yards']), 5)]
SEAT, WASHING, HAY, OVEN, PERSON, BED = range(6)
things = []


def lush(u, v, w, d):
    a = green[int((v - d / 2) * k):int((v + d / 2) * k) + 1, int((u - w / 2) * k):int((u + w / 2) * k) + 1]
    return a.mean() if a.size else 0


for x, z, w, d, face in yards:
    near = [h for h in homes if abs(h[0] - x - w / 2) < w and abs(h[1] - z - d / 2) < d]
    taken = [(h[0], h[1], h[2] + 1.2, h[3] + 1.2) for h in near]
    def free(u, v, a, b):
        if u - a / 2 < x + 0.7 or u + a / 2 > x + w - 0.7 or v - b / 2 < z + 0.7 or v + b / 2 > z + d - 0.7: return False
        return all(abs(u - t[0]) > (a + t[2]) / 2 or abs(v - t[1]) > (b + t[3]) / 2 for t in taken)
    # The garden is the green end of the plot: find where it begins, strip by strip.
    rows = [q for q in np.arange(z + 1, z + d - 1, 0.5) if lush(x + w / 2, q, w - 2.4, 0.4) > 0.62]
    if len(rows) > 10 and w > 8:
        lo, hi = min(rows) + 0.8, max(rows) - 0.6
        # Sheds and vines stand in it: the beds stop beside them.
        left = x + 1
        for a, b in sorted((t[0] - t[2] / 2, t[0] + t[2] / 2) for t in taken if t[1] + t[3] / 2 > lo and t[1] - t[3] / 2 < hi) + [(x + w - 1, 1e9)]:
            a = min(a, x + w - 1)
            if a - left > 2.5: things.append([BED, (left + a) / 2, (lo + hi) / 2, 0, a - left, hi - lo])
            left = max(left, b)
    for kind, share, a, b, grass in ((SEAT, 0.62, 2.6, 2.6, 0), (WASHING, 0.42, 6.4, 1.2, 0), (HAY, 0.3, 4.2, 2.8, 0), (OVEN, 0.55, 3.6, 2.0, 0), (PERSON, 0.62, 0.8, 0.8, 1), (PERSON, 0.3, 0.8, 0.8, 1)):
        if random.random() > share: continue
        for _ in range(30):
            u, v, side = x + random.random() * w, z + random.random() * d, random.random() < 0.5
            p, q = (b, a) if side else (a, b)
            if not free(u, v, p, q) or (not grass and lush(u, v, p, q) > 0.15): continue
            if any((u - c[0]) ** 2 + (v - c[1]) ** 2 < (min(a, b) / 2 + 0.7) ** 2 for c in crowns): continue
            turn = random.random() * 6.28 if kind == PERSON else (1.571 if side else 0) + random.gauss(0, 0.06)
            things.append([kind, u, v, turn, a, b]); taken.append((u, v, p + 0.6, q + 0.6)); break

town['things'] = [int(a) if i % 6 == 0 else round(float(a), 1 if i % 6 != 3 else 2) for t in things for i, a in enumerate(t)]
json.dump(town, open(FILE, 'w'), separators=(',', ':'))
print(len(things), [sum(t[0] == n for t in things) for n in range(6)])
