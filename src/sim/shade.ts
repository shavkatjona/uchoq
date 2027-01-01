import { Vector3 } from 'three';

const p = new Vector3();
/** How far the sun's ray is followed down to the ground, in metres */
const MOST = 1600;

/**
 * Where a jet's shadow falls on hills and walls: down the sun's ray until it meets the ground, and how that ground leans there.
 * `sun`: towards the sun. `reach`: half the jet's length, over which the lean is taken. `rest`: how far the ground there stands out of a flat sheet, in metres.
 * Null when the ray meets nothing near enough.
 */
export function shade(from: Vector3, sun: Vector3, groundAt: (x: number, z: number) => number, reach: number, out: { spot: Vector3; up: Vector3; far: number; rest: number }) {
  const over = (t: number) => { p.copy(from).addScaledVector(sun, -t); return p.y - groundAt(p.x, p.z); };
  let t = 0, last = 0, gap = over(0);
  if (gap <= 0) return null;
  while (gap > 0) { if (t >= MOST) return null; last = t; t += Math.max(5, gap * 0.5); gap = over(t); }
  for (let i = 0; i < 8; i++) { const mid = (last + t) / 2; if (over(mid) > 0) last = mid; else t = mid; }
  out.far = t; out.spot.copy(from).addScaledVector(sun, -t);
  const { x, z } = out.spot, y = out.spot.y = groundAt(x, z), a = groundAt(x + reach, z), b = groundAt(x - reach, z), c = groundAt(x, z + reach), d = groundAt(x, z - reach);
  out.up.set(b - a, 2 * reach, d - c).normalize();
  out.rest = Math.max(0, (a + b) / 2 - y, (c + d) / 2 - y);
  return out;
}

/** How much of the sun reaches the jet: 1 in the open, 0 behind a mountain, with a soft edge. */
export function sunlit(from: Vector3, sun: Vector3, groundAt: (x: number, z: number) => number) {
  let k = 1;
  for (let t = 60; t < 5000 && k > 0; t *= 1.35) { p.copy(from).addScaledVector(sun, t); if (p.y > 5000) break; k = Math.min(k, (p.y - groundAt(p.x, p.z)) / (4 + t * 0.01)); }
  return Math.max(0, k);
}
