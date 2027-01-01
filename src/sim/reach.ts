import type { Vector3 } from 'three';

/** m/s, sea level; thin cold air carries sound about a tenth slower, which nobody can hear here */
const SOUND = 340;

/**
 * Seconds until a bang at `at` is heard in a jet that flies on with the speed it has now: a jet that runs away from the sound hears it
 * much later than one that stands still, and a supersonic one never does (Infinity).
 */
export function reach(at: Vector3, pos: Vector3, vel: Vector3) {
  const x = pos.x - at.x, y = pos.y - at.y, z = pos.z - at.z, far2 = x * x + y * y + z * z;
  const a = SOUND * SOUND - vel.lengthSq(), b = x * vel.x + y * vel.y + z * vel.z;
  if (Math.abs(a) < 1) return b < 0 ? far2 / (-2 * b) : Infinity;
  const root = b * b + a * far2;
  if (root < 0) return Infinity;
  // Slower than sound there is one moment; faster, the first of two, if the jet flies towards it at all.
  const t = (b + Math.sqrt(root)) / a, u = (b - Math.sqrt(root)) / a, first = a > 0 ? t : Math.min(t, u);
  return first >= 0 ? first : Infinity;
}

/** How loud a bang is from so many metres away, 1 close by */
export const loud = (far: number) => Math.min(1, (250 / Math.max(far, 1)) ** 0.8);
