// Height of the ground in metres above the runway. Shared by the picture and by the physics.

import { columns, summed } from '../pack';

export const RUNWAY = { halfLength: 1400, halfWidth: 23, aimZ: 1100 };

/**
 * The runway as a jet sees it that flies along it. `dir` is 1 on the way north, from the usual end, and -1 from the other one;
 * `togo` is how far the touchdown marks still lie ahead, `side` how far right of the middle line it is.
 * `lined`: it really comes in to land. From the far end only a path that leads to the runway counts, or every round of the field would.
 */
export function inbound(pos: { x: number; z: number }, vel: { x: number; z: number }, heading: number) {
  const dir: 1 | -1 = Math.cos(heading) < -0.5 ? -1 : 1, togo = pos.z * dir - RUNWAY.aimZ, side = pos.x * dir, pace = -vel.z * dir;
  const straight = Math.abs(Math.cos(heading)) > 0.8 && togo > 0;
  const meets = pace > 20 && Math.abs(side + vel.x * dir / pace * togo) < 450;
  return { dir, togo, side, lined: straight && (dir > 0 ? Math.abs(side) < togo * 0.5 + 60 : Math.abs(side) < togo * 0.3 + 60 && meets) };
}

/** Written by tools/pack.mjs. `trees` is how many there are; each has a place and a colour. */
export interface ReliefData { grids: { span: number; n: number; step: number }[]; trees: number; data: string }
export interface Grid { span: number; n: number; h: Float32Array }

/** Every height is told as how far it lies off the plane through its three neighbours to the left and above. */
export function unpackRelief({ grids, trees, data }: ReliefData) {
  const read = columns(data);
  const ground = grids.map(({ span, n, step }): Grid => {
    const d = read(n * n), h = new Float32Array(n * n);
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
      d[k] += (i ? d[k - 1] : 0) + (j ? d[k - n] : 0) - (i && j ? d[k - n - 1] : 0);
      h[k] = d[k] * step;
    }
    return { span, n, h };
  });
  const [x, z, r, g, b] = Array.from({ length: 5 }, () => summed(read(trees)));
  const shade = (v: number) => Math.min(255, v * 4);
  return { grids: ground, trees: Array.from(x, (_, k) => [x[k] * 2, z[k] * 2, shade(r[k]) << 16 | shade(g[k]) << 8 | shade(b[k])] as const) };
}

let near: Grid | null = null, far: Grid | null = null;

/** Returns the lone trees of the valley, which come in the same file: x, z, colour */
export function setRelief(data: ReliefData | null) {
  const all = data && unpackRelief(data);
  [near, far] = all ? all.grids : [null, null];
  return all?.trees ?? [];
}

function sample({ span, n, h }: Grid, x: number, z: number) {
  const u = Math.min(Math.max((x / span + 0.5) * (n - 1), 0), n - 1.001);
  const v = Math.min(Math.max((z / span + 0.5) * (n - 1), 0), n - 1.001);
  const i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, k = j * n + i;
  return (h[k] * (1 - fx) + h[k + 1] * fx) * (1 - fz) + (h[k + n] * (1 - fx) + h[k + n + 1] * fx) * fz;
}

/** A finer piece of ground laid over the relief for one mission */
export interface Patch { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array }
let patch: Patch | null = null;
export function setGorge(p: Patch | null) { patch = p; }
export const inGorge = (x: number, z: number) => !!patch && x > patch.x0 && z > patch.z0 && x < patch.x0 + (patch.nx - 1) * patch.step && z < patch.z0 + (patch.nz - 1) * patch.step;

/** How far from the runway the measured land goes, in metres; beyond it the last heights only repeat. */
export const landEnds = () => (far ? far.span / 2 : 0);

/** Real relief of the Shahrisabz valley, levelled around the runway. Without data the ground is flat. */
export function groundHeight(x: number, z: number): number {
  if (patch && inGorge(x, z)) {
    const { x0, z0, step, nx, h } = patch, u = (x - x0) / step, v = (z - z0) / step, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * nx + i;
    return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + nx] * (1 - a) + h[k + nx + 1] * a) * b;
  }
  if (!near || !far) return 0;
  const edge = near.span / 2 - Math.max(Math.abs(x), Math.abs(z));
  if (edge <= 0) return sample(far, x, z);
  const a = sample(near, x, z);
  if (edge >= 1200) return a;
  const t = edge / 1200;
  return a * t + sample(far, x, z) * (1 - t);
}

/** The ground is drawn in squares this wide, in metres: the inner part, as far as `INNER` from the middle, and the rest */
export const CELLS = { inner: 80, outer: 200 }, INNER = 10_240;

/** The height of the drawn ground, which runs straight from corner to corner. Whatever stands on it is put here, or it would float or sink by up to some metres. */
export function drawnHeight(x: number, z: number): number {
  if (inGorge(x, z)) return groundHeight(x, z);
  const s = Math.max(Math.abs(x), Math.abs(z)) < INNER ? CELLS.inner : CELLS.outer, a = Math.floor(x / s) * s, c = Math.floor(z / s) * s, u = (x - a) / s, v = (z - c) / s;
  const q = groundHeight(a + s, c), r = groundHeight(a, c + s);
  if (u + v < 1) { const p = groundHeight(a, c); return p + (q - p) * u + (r - p) * v; }
  const t = groundHeight(a + s, c + s);
  return t + (r - t) * (1 - u) + (q - t) * (1 - v);
}
