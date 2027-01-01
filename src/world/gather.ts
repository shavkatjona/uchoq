import type { InstancedBufferAttribute, Vector3 } from 'three';

/** Copies what the camera may see into `shown` and `looks`, whenever it has gone on a little or turned by some 15 degrees. A tree up to 90 m behind it stays, for its long shadow at dawn. */
export function gatherer(at: Float32Array, look: Float32Array, reach: number, shown: InstancedBufferAttribute, looks: InstancedBufferAttribute, count: (n: number) => void) {
  let x = NaN, z = NaN, fx = 0, fz = 0; const step = Math.min(30, reach * 0.05), far = (reach + 2 * step) ** 2;
  return (eye: Vector3, to?: Vector3) => {
    // Looking steeply down one sees in every direction.
    const flat = to ? Math.hypot(to.x, to.z) : 0, tx = flat > 0.85 ? to!.x / flat : 0, tz = flat > 0.85 ? to!.z / flat : 0;
    if (Math.abs(eye.x - x) < step && Math.abs(eye.z - z) < step && (tx || tz ? tx * fx + tz * fz > 0.966 : !fx && !fz)) return;
    x = eye.x; z = eye.z; fx = tx; fz = tz; let n = 0;
    for (let i = 0; i < at.length; i += 4) {
      const dx = at[i] - x, dz = at[i + 2] - z; if (!(at[i + 3] > 0) || dx * dx + dz * dz > far || dx * tx + dz * tz < -90) continue;
      for (let e = 0; e < 4; e++) { shown.array[n + e] = at[i + e]; looks.array[n + e] = look[i + e]; } n += 4;
    }
    count(n / 4);
    for (const b of [shown, looks]) { b.clearUpdateRanges(); b.addUpdateRange(0, n); b.needsUpdate = true; }
  };
}
