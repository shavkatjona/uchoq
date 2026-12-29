import { groundHeight, setGorge, type Patch } from './terrain-height';

/**
 * The mission's gorge. It follows a real valley of the Hisor mountains, 35 to 47 km north of the runway, but the narrow walls,
 * the ridge before the target and the bowl behind it are invented: the relief data has one height every 200 m.
 */
const Z0 = -48_000, Z1 = -29_568;
/** Where the jet starts, the top of the ridge, the target, and the top of the wall behind it, along the run */
export const RUN = { start: -47_300, ridge: -37_500, target: -35_300, wall: -33_500, home: -27_500 };
/** Viaducts across the gorge: how high the road lies over the floor, and how far its two legs stand from the middle */
export const BRIDGES = { at: [-44_700, -41_000], high: 225, legs: 118, long: 480 };
/** Launchers on the rims: where along the gorge, and on which side. The last four watch the way out. */
export const SITES: [number, number][] = [[-45_600, 1], [-43_000, -1], [-40_000, 1], [-35_900, -1], [-34_300, 1], [-33_300, -1], [-32_700, 1]];
/** Lowest heights of the real valley, every kilometre from z = -48 km */
const VALLEY = [1398, 1276, 1226, 1166, 1124, 1110, 1060, 1015, 980, 935, 890, 830, 800, 770, 744, 702, 680, 665, 622];

const step01 = (a: number, b: number, x: number) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const hump = (z: number, at: number, wide: number) => Math.exp(-(((z - at) / wide) ** 2));

/** The middle of the gorge: bends of about 2 km radius, straight for the last stretch before the target */
export function middle(z: number) {
  const bend = 430 * step01(-47_500, -46_000, z) * (1 - step01(-40_200, -38_200, z));
  return -1500 - 500 * step01(-48_000, -34_000, z) + bend * Math.sin((z + 47_000) / 6200 * Math.PI * 2);
}

/** Floor of the gorge under its middle line, the ridge and the far wall included */
export function floor(z: number) {
  const u = Math.min(Math.max((z - Z0) / 1000, 0), VALLEY.length - 1.001), i = Math.floor(u), t = u - i;
  return VALLEY[i] * (1 - t) + VALLEY[i + 1] * t - 30 + 340 * hump(z, RUN.ridge, 620) + 470 * hump(z, RUN.wall, 560);
}

function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const r = (p: number, q: number) => { const s = Math.sin(p * 127.1 + q * 311.7) * 43758.5453; return s - Math.floor(s); };
  return (r(i, j) * (1 - u) + r(i + 1, j) * u) * (1 - v) + (r(i, j + 1) * (1 - u) + r(i + 1, j + 1) * u) * v;
}

/** Noise folded at its middle: sharp crests with hollows between them, 0 to 1 */
const crest = (x: number, z: number) => 1 - Math.abs(noise(x, z) * 2 - 1);

/** Where the stream runs in the snow, in metres to the side of the middle line */
export const creek = (z: number) => 58 * Math.sin(z / 190) + 34 * Math.sin(z / 83 + 1) + 12 * Math.sin(z / 31);

let patch: Patch | null = null;

/** Heights on a fine grid, worked out once: the picture and the physics read the same ones. */
export function gorge(): Patch {
  if (patch) return patch;
  setGorge(null);
  const step = 24, x0 = -5600, nx = 321, nz = (Z1 - Z0) / step + 1 | 0, h = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    const z = Z0 + j * step, m = middle(z), f = floor(z);
    // Across the line, not across the map, or the bends would be narrower than the straights
    const lean = Math.cos(Math.atan((middle(z + 20) - middle(z - 20)) / 40));
    const bowl = hump(z, RUN.target, 900), out = step01(Z0, Z0 + 900, z) * (1 - step01(-32_600, Z1 - 200, z));
    // Both saddles, before the target and behind it, have a gate of rock towers.
    const gate = hump(z, RUN.ridge, 420) + hump(z, RUN.wall, 420);
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * step, real = groundHeight(x, z), side = x < m ? 0 : 50, d = Math.abs(x - m) * lean;
      // Buttresses and gullies: the foot of the wall comes and goes, and its face is broken
      const foot = 185 + 380 * bowl + 90 * (noise(z / 330 + side, side) - 0.4) + 40 * (noise(z / 90 + side, side) - 0.5);
      const t = Math.min(Math.max((d - foot) / (330 + 120 * bowl), 0), 1);
      // A cone of fallen snow at the foot, a cliff with two ledges, a rounded shoulder
      const wall = step01(0, 1, t ** 1.3) * 0.9 + t * 0.1 + 0.035 * Math.sin(t * 19) * t * (1 - t) * 4, face = Math.min(1, t * (1 - t) * 5);
      // Side valleys let the rim sink; between them it breaks up into towers.
      const vale = step01(0.62, 0.8, noise(z / 900 + side * 3, 7.7)) * (1 - Math.min(1, gate));
      const top = Math.exp(-(((d - foot - 470) / 300) ** 2)), over = Math.exp(-(((d - foot - 1150) / 520) ** 2));
      const big = crest(x / 520 + side, z / 430), mid = crest(x / 210 + 9, z / 190), small = crest(x / 88, z / 88 + 4);
      const towers = top * (1 - vale) * (240 * big ** 3 + (150 + 130 * gate) * mid ** 4 + 85 * small ** 3) + over * (330 * big ** 2 * noise(z / 1300, side) + 160 * mid ** 3 + 60 * small ** 2);
      const rim = Math.max(real, f + 440 - 190 * vale - Math.max(0, d - 600) * 0.3);
      // Ribs that run down the face, with chutes between them
      const ribs = face * (105 * (crest(z / 150 + 0.25 * noise(d / 80, z / 200), d / 900 + side) - 0.55) + 48 * (crest(z / 61 + side, d / 260) - 0.5) + 30 * (noise(x / 47, z / 47) - 0.5));
      const cut = f + (rim - f) * wall + (ribs + (14 * (noise(x / 170, z / 170) - 0.5) + 5 * (noise(x / 62, z / 62) - 0.5)) * (1 + 3 * wall)) * step01(0, 260, d) + towers * step01(0.55, 1, t);
      const edge = out * (1 - step01(1700, 2700, d)) * step01(0, 400, Math.min(i, nx - 1 - i) * step);
      // Levelled round the target, for its pad
      const pad = 1 - step01(120, 230, Math.hypot(x - middle(RUN.target), z - RUN.target));
      h[j * nx + i] = (real + (cut - real) * edge) * (1 - pad) + floor(RUN.target) * pad;
    }
  }
  return (patch = { x0, z0: Z0, step, nx, nz, h });
}
