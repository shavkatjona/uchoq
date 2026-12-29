// Height of the ground in metres. Shared by the terrain mesh and by the physics.

export const RUNWAY = { halfLength: 1400, halfWidth: 23, aimZ: 1100 };

function hash(ix: number, iz: number): number {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function noise(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** The runway lies along z at the centre of a wide valley, with mountains on both sides. */
export function groundHeight(x: number, z: number): number {
  const dx = Math.max(Math.abs(x) - 1500, 0);
  const dz = Math.max(Math.abs(z) - 9000, 0) * 0.7;
  const d = Math.hypot(dx, dz);
  if (d === 0) return 0;

  const hills = smooth(0, 4000, d) * 140 * noise(x / 1900 + 7, z / 1900 + 3);

  let ridge = 0, amp = 0.55, f = 1 / 9000;
  for (let i = 0; i < 6; i++) {
    const n = 1 - Math.abs(noise(x * f + i * 17.3, z * f - i * 9.1) * 2 - 1);
    ridge += n * n * amp;
    amp *= 0.47;
    f *= 2.1;
  }
  const mountains = smooth(3000, 15000, d) * Math.pow(ridge, 1.6) * 3900;
  return hills + mountains;
}
