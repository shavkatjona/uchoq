"""Finds the lakes in the satellite pictures (public/ground-*.webp) and writes src/sim/lakes.ts: for each lake, rows of 100 m with the two shores.
Run from the repository: python3 tools/find_lakes.py  (numpy, scipy, pillow)"""
from PIL import Image; import numpy as np
from scipy import ndimage as N
LAKES = [(-9732, -22212, 3200), (12252, -9972, 900), (24132, -2604, 700), (30200, 34700, 5400), (35875, 26525, 2400)]  # seen in the pictures by their colour; half the side of the square to look in
STEP = 100
def linear(name):
    a = np.asarray(Image.open(f'public/ground-{name}.webp').convert('RGB')).astype(float) / 255
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
far = linear('far'); rows = []
for X, Z, half in LAKES:
    c = np.arange(-half, half, 25); gx, gz = np.meshgrid(X + c, Z + c)
    at = lambda v: (v / 102400 + .5) * 2048 - .5
    r, g, b = (N.map_coordinates(far[..., k], [at(gz), at(gx)], order=1) for k in range(3))
    m = N.binary_opening((g > 1.9 * r) & (b > .27 * g) & (g > .02), np.ones((3, 3)))
    q, k = N.label(m); s = N.sum(m, q, range(1, k + 1)); m = N.binary_fill_holes(q == 1 + int(np.argmax(s)))
    print(X, Z, 'km2', m.sum() * 625 / 1e6, 'rows', int((m.sum(1) > 0).sum() / 4), 'touches', bool(m[0].any() or m[-1].any() or m[:, 0].any() or m[:, -1].any()))
    for i in range(0, len(c), STEP // 25):
        line = m[i:i + STEP // 25].max(0); q, k = N.label(line)
        for t in range(1, k + 1):
            on = np.nonzero(q == t)[0]
            if len(on) > 2: rows.append([int((Z + c[i]) // STEP), int(round(X + c[on[0]], -1)), int(round(X + c[on[-1]] + 25, -1))])

rows.sort()
flat = ', '.join(','.join(map(str, r)) for r in rows)
open('src/sim/lakes.ts', 'w').write(f'''/** The lakes of the satellite picture, so that nothing is built or planted on them. Written by tools/find_lakes.py: row of {STEP} m, western shore, eastern shore. */
const SHORES = [{flat}];
const rows = new Map<number, number[]>();
for (let i = 0; i < SHORES.length; i += 3) rows.set(SHORES[i], [...(rows.get(SHORES[i]) ?? []), SHORES[i + 1], SHORES[i + 2]]);

/** Is there water here, or within about `near` metres of here */
export function onLake(x: number, z: number, near = 0) {{
  for (let k = Math.floor((z - near) / {STEP}); k <= Math.floor((z + near) / {STEP}); k++) {{
    const row = rows.get(k);
    if (row) for (let i = 0; i < row.length; i += 2) if (x > row[i] - near && x < row[i + 1] + near) return true;
  }}
  return false;
}}
''')
