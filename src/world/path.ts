type P = [number, number];

/** A road or a railway: a smooth line through a few places, cut into pieces of some 20 m */
export class Path {
  readonly points: P[] = []; readonly along: number[] = []; readonly length: number;
  /** Which pieces come within 40 m of each square of 64 m, as houses, lamps and trees all ask for it */
  private readonly pieces = new Map<number, number[]>();

  constructor(through: P[]) {
    const o = this.points, at = (k: number) => through[Math.min(Math.max(k, 0), through.length - 1)];
    for (let k = 0; k < through.length - 1; k++) {
      const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)], n = Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / 20);
      for (let i = 0; i < n; i++) { const t = i / n; o.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t * t + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t ** 3)) as P); }
    }
    o.push(through[through.length - 1]);
    o.forEach((p, i) => this.along.push(i ? this.along[i - 1] + Math.hypot(p[0] - o[i - 1][0], p[1] - o[i - 1][1]) : 0)); this.length = this.along[o.length - 1];
    for (let i = 1; i < o.length; i++) {
      const of = (e: number) => [Math.floor((Math.min(o[i - 1][e], o[i][e]) - 40) / 64), Math.floor((Math.max(o[i - 1][e], o[i][e]) + 40) / 64)], [x0, x1] = of(0), [z0, z1] = of(1);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 1000 + z, l = this.pieces.get(k); if (l) l.push(i); else this.pieces.set(k, [i]); }
    }
  }

  /** The place `s` metres on and `off` metres to the right of the middle, and which way something looks that drives on from there */
  at(s: number, off = 0) {
    const { points, along } = this; let a = 1, b = along.length - 1; while (a < b) { const m = (a + b) >> 1; if (along[m] < s) a = m + 1; else b = m; }
    const [x0, z0] = points[a - 1], [x1, z1] = points[a], l = along[a] - along[a - 1], t = (s - along[a - 1]) / l, dx = (x1 - x0) / l, dz = (z1 - z0) / l;
    return { x: x0 + (x1 - x0) * t - dz * off, z: z0 + (z1 - z0) * t + dx * off, turn: Math.atan2(-dz, dx) };
  }

  /** Metres to the middle, or very far if it is more than some 40 m away */
  from(x: number, z: number) { return this.nearest(x, z)[0]; }

  /** The same, and how far down the line that is */
  nearest(x: number, z: number): [off: number, s: number] {
    const here = this.pieces.get(Math.floor(x / 64) * 1000 + Math.floor(z / 64)); if (!here) return [1e4, 0];
    let best = 1e8, s = 0;
    for (const i of here) {
      const [ax, az] = this.points[i - 1], dx = this.points[i][0] - ax, dz = this.points[i][1] - az, t = Math.min(Math.max(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0), 1), d = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
      if (d < best) { best = d; s = this.along[i - 1] + t * (this.along[i] - this.along[i - 1]); }
    }
    return [Math.sqrt(best), s];
  }
}
