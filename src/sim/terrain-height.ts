// Height of the ground in metres above the runway. Shared by the picture and by the physics.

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

interface Packed { span: number; n: number; step: number; data: string }
export interface ReliefData { grids: Packed[] }
export interface Grid { span: number; n: number; h: Float32Array }

function unpack({ span, n, step, data }: Packed): Grid {
  const raw = atob(data);
  const h = new Float32Array(n * n);
  let at = 0;
  const next = () => {
    let u = 0, mul = 1, b: number;
    do { b = raw.charCodeAt(at++); u += (b & 127) * mul; mul *= 128; } while (b & 128);
    return u & 1 ? -(u + 1) / 2 : u / 2;
  };
  for (let j = 0; j < n; j++) {
    let v = next() + (j ? h[(j - 1) * n] / step : 0);
    h[j * n] = v * step;
    for (let i = 1; i < n; i++) { v += next(); h[j * n + i] = v * step; }
  }
  return { span, n, h };
}

let near: Grid | null = null, far: Grid | null = null;

export function setRelief(data: ReliefData | null) {
  [near, far] = data ? data.grids.map(unpack) : [null, null];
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
