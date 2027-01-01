/**
 * Flat land needs few triangles. A block of ground, `n` cells square, can be drawn with every second, fourth or eighth point only;
 * along its four sides all points stay, so neighbours drawn at different levels still close without a gap.
 */
export const STEPS = [1, 2, 4, 8];

/** The triangles of a block that keeps every `step`-th point inside */
export function corners(n: number, step: number): Uint16Array {
  const out: number[] = [], at = (i: number, j: number) => j * (n + 1) + i;
  for (let j = 0; j < n; j += step) for (let i = 0; i < n; i += step) {
    const a = i, b = i + step, c = j, d = j + step;
    if (step === 1 || (a > 0 && b < n && c > 0 && d < n)) { out.push(at(a, c), at(a, d), at(b, c), at(b, c), at(a, d), at(b, d)); continue; }
    // A square at the side is a fan round its middle: fine steps where it meets the neighbour, one step elsewhere.
    const ring: number[] = [], side = (fine: boolean, put: (k: number) => number) => { for (let k = 0; k < step; k += fine ? 1 : step) ring.push(put(k)); };
    side(a === 0, (k) => at(a, c + k)); side(d === n, (k) => at(a + k, d)); side(b === n, (k) => at(b, d - k)); side(c === 0, (k) => at(b - k, c));
    const middle = at(a + step / 2, c + step / 2);
    ring.forEach((p, k) => out.push(middle, p, ring[(k + 1) % ring.length]));
  }
  return new Uint16Array(out);
}

/** From how many metres away each level looks like the full one: no height is more than 0.07 degrees off, a pixel or two, and the slope is shaded nearly the same */
export function reaches(pos: Float32Array, nor: Float32Array, n: number): number[] {
  return STEPS.map((step) => {
    if (step === 1) return 0;
    let high = 0, tilt = 0;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const a = Math.min(Math.floor(i / step) * step, n - step), c = Math.min(Math.floor(j / step) * step, n - step), u = (i - a) / step, v = (j - c) / step;
      if (u % 1 === 0 && v % 1 === 0) continue;
      const k = (j * (n + 1) + i) * 3, p = (c * (n + 1) + a) * 3, q = p + step * 3, r = p + step * (n + 1) * 3, s = r + step * 3;
      const between = (f: Float32Array, m: number) => (f[p + m] * (1 - u) + f[q + m] * u) * (1 - v) + (f[r + m] * (1 - u) + f[s + m] * u) * v;
      high = Math.max(high, Math.abs(pos[k + 1] - between(pos, 1)));
      tilt += (nor[k] - between(nor, 0)) ** 2 + (nor[k + 2] - between(nor, 2)) ** 2;
    }
    return Math.max(high / 0.0012, 2.5 * Math.sqrt(tilt / (n + 1) ** 2) * 25_000);
  });
}
