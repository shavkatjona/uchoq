// The airfield as the wheels know it: what is paved, what stands in the way, and the way from the shelter to the runway.
import { RUNWAY } from './terrain-height';

const L = RUNWAY.halfLength, W = RUNWAY.halfWidth;

/** Where taxiways leave the runway, jets park and shelters stand */
export const EXITS = [-L + 70, -420, 420, L - 70], STANDS = [-120, -96, -72, -48, 60, 84, 108], SHELTERS = [440, 570, 700, 830];

/** What a strip is made of */
export const RUN = 0, TAXI = 1, SLABS = 2, ROAD = 3, DIRT = 4;
export interface Strip { x: number; z: number; w: number; l: number; kind: number; soft?: number }

/** Every paved strip. Later ones lie on top. */
export const PAVED: Strip[] = (() => {
  const s: Strip[] = [], road = (x: number, z: number, w: number, l: number) => s.push({ x, z, w, l, kind: ROAD, soft: 0.4 });
  const add = (x: number, z: number, w: number, l: number, kind: number) => {
    s.push({ x, z, w, l, kind, soft: kind === RUN ? 0.15 : 0.3 });
  };
  road(500, 330, 7, 1500); road(440, 215, 120, 7); road(440, -345, 120, 7); road(388, 120, 26, 150);
  add(150, 0, 20, L * 2 - 60, TAXI);
  for (const z of EXITS) add(85, z, 150, 22, TAXI);
  add(259, 690, 20, 700, TAXI); add(204, 1030, 128, 20, TAXI);
  add(265, 0, 220, 700, SLABS); add(383, -222, 24, 230, SLABS);
  for (const z of SHELTERS) { add(236, z, 30, 26, SLABS); add(282, z, 30, 26, SLABS); }
  add(0, 0, W * 2 + 6, L * 2 + 120, RUN);
  // Bare earth and gravel run out from under every edge into the grass.
  return [...s.map((p) => ({ ...p, w: p.w + 9, l: p.l + 9, kind: DIRT, soft: 6 })), ...s];
})();

/** Whether a spot is paved, or so close to paving that nothing grows there. */
export const paved = (x: number, z: number, margin = 2) => PAVED.some((p) => p.kind !== DIRT && Math.abs(x - p.x) < p.w / 2 + margin && Math.abs(z - p.z) < p.l / 2 + margin);

/** Buildings and parked jets a rolling jet can run into: middle, half width, half length */
const SOLIDS: [number, number, number, number][] = [
  ...SHELTERS.flatMap((z): [number, number, number, number][] => [[204, z, 17, 13], [314, z, 17, 13]]),
  ...[-300, -222, -144].map((z): [number, number, number, number] => [418, z, 26, 30]),
  [404, -66, 12, 11], [410, 60, 8, 42], [404, 160, 10, 17], [427, 276, 28, 29],
  ...STANDS.filter((_, i) => i !== 2).map((z): [number, number, number, number] => [334, z, 7, 4.6]),
  [230, SHELTERS[1], 7, 4.6],
];
/** Whether a jet that reaches so far from its middle touches one of them */
export const blocked = (x: number, z: number, reach: number) => SOLIDS.some(([a, b, w, l]) => Math.hypot(Math.max(Math.abs(x - a) - w, 0), Math.max(Math.abs(z - b) - l, 0)) < reach);

/** A quarter of a circle in `n` steps, as the yellow lines bend: leaves along x or along z */
const bend = (x: number, z: number, dx: number, dz: number, alongX: boolean, n = 8) =>
  Array.from({ length: n + 1 }, (_, i): [number, number] => { const t = i / n * Math.PI / 2, s = Math.sin(t), c = 1 - Math.cos(t); return alongX ? [x + dx * s, z + dz * c] : [x + dx * c, z + dz * s]; });

/** Nose out of the last shelter */
export const PARKING = { x: 233, z: SHELTERS[3] };
/** Middle of the way at each point: out of the shelter, along the taxiways, over the stop line and round onto the runway */
export const WAY: [number, number][] = [
  [PARKING.x, PARKING.z], ...bend(247, PARKING.z, 12, 12, true), ...bend(259, 1010, -20, 20, false), ...bend(170, 1030, -20, 20, true),
  ...bend(150, L - 96, -26, 26, false), ...bend(26, L - 70, -26, -30, true), [0, L - 150],
];
/** Metres from the parking place at each of those points */
export const MILES = WAY.reduce<number[]>((m, [x, z], i) => { m.push(i ? m[i - 1] + Math.hypot(x - WAY[i - 1][0], z - WAY[i - 1][1]) : 0); return m; }, []);

/** The point so many metres along the way */
export function along(m: number): [number, number] {
  let i = 1; while (i < MILES.length - 1 && MILES[i] < m) i++;
  const t = Math.min(1, Math.max(0, (m - MILES[i - 1]) / (MILES[i] - MILES[i - 1])));
  return [WAY[i - 1][0] + (WAY[i][0] - WAY[i - 1][0]) * t, WAY[i - 1][1] + (WAY[i][1] - WAY[i - 1][1]) * t];
}

/** Where the way crosses the stop line, 69 m from the middle of the runway, and where it is on the runway */
export const STOP = MILES[WAY.findIndex(([x, z]) => x === 26 && z === L - 70)] - 43, LINED = MILES[MILES.length - 2];

/** How far along the way a spot is, looking only near where the jet was before, and how far beside it (right is more than nothing) */
export function follow(x: number, z: number, before: number) {
  let best = { at: before, off: Infinity };
  for (let i = 1; i < WAY.length; i++) {
    if (MILES[i] < before - 60 || MILES[i - 1] > before + 90) continue;
    const [ax, az] = WAY[i - 1], [bx, bz] = WAY[i], l = MILES[i] - MILES[i - 1], ux = (bx - ax) / l, uz = (bz - az) / l;
    const t = Math.min(l, Math.max(0, (x - ax) * ux + (z - az) * uz)), dx = x - ax - ux * t, dz = z - az - uz * t, off = Math.hypot(dx, dz);
    if (off < Math.abs(best.off)) best = { at: MILES[i - 1] + t, off: off * (dz * ux - dx * uz < 0 ? -1 : 1) };
  }
  return best;
}

/** The way to the runway, and how much of it lies behind the jet */
export class Route {
  at = 0;
  /** Metres to the right of the middle, less than nothing to the left */
  off = 0;
  /** From the parking place until the jet stands on the runway */
  active = false;
  start(on: boolean) { this.at = this.off = 0; this.active = on; }
  /** On the runway, and not yet pointing down it from its middle: `aim` is how far the nose should still come round, right is more than nothing */
  get turning() { return this.at > LINED - 4; }
  aim = 0;
  /** Which way to turn, 0 for straight on; it changes its mind only at a clear difference, so that the words stay calm */
  swing = 0;
  update({ x, z }: { x: number; z: number }, onGround: boolean, heading = 0, speed = 0) {
    if (!this.active) return;
    const { at, off } = follow(x, z, this.at);
    if (Number.isFinite(off)) this.off = off;
    this.at = Math.max(this.at, at);
    // Back to the middle at a shallow angle, and straight once there
    const round = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)); this.aim = round(Math.max(-0.5, Math.min(0.5, -x / 40)) - heading);
    if (Math.abs(this.aim) > 0.35) this.swing = Math.sign(this.aim); else if (Math.abs(this.aim) < 0.08 || this.aim * this.swing < 0) this.swing = 0;
    if (!onGround || (this.turning && (speed > 35 || (Math.abs(x) < 7 && Math.abs(round(heading)) < 0.17)))) this.active = false;
  }
}

/** Metres to the next bend, which way it goes (1 right) and whether the jet is in it now */
export function bendAhead(at: number): { far: number; way: number } | null {
  for (let i = 1; i < WAY.length - 1; i++) {
    if (MILES[i] < at - 1) continue;
    const [a, b, c] = [WAY[i - 1], WAY[i], WAY[i + 1]], turn = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(turn) > 0.5) return { far: Math.max(0, MILES[i] - at - 3), way: Math.sign(turn) };
  }
  return null;
}
