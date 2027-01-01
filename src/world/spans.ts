import { BufferGeometry, Group, Mesh, MeshLambertMaterial, type Vector3 } from 'three';
import { RIVERS } from '../sim/rivers';
import { groundHeight } from '../sim/terrain-height';
import { withAir } from './air';
import { Builder, M } from './solid';
import { BLOCK, LANES, local, world } from './village';

type P3 = [number, number, number];
/** One bridge: on which line across the land, and where along it the two feet stand */
export interface Span { v: number; from: number; to: number }
const FIELD = 320 * 8, TOWN = BLOCK * 4, RAMP = 26, HIGH = 3.4, WIDE = 8.4;

/** Where the tracks of the fields and the main streets of the towns come to a river. `wet`: is this spot in the bed or close to it */
export function crossings(townAt: (x: number, z: number) => number, wet: (x: number, z: number) => boolean): Span[] {
  const found: Span[] = [];
  for (const [, , ...p] of RIVERS) for (let k = 0; k + 3 < p.length; k += 2) {
    const [u0, v0] = local(p[k], p[k + 1]), [u1, v1] = local(p[k + 2], p[k + 3]);
    for (const [every, off, town] of [[FIELD, 0, false], [TOWN, LANES[0] + 3.6, true]] as const) {
      const v = Math.ceil((Math.min(v0, v1) - off) / every) * every + off;
      if (v > Math.max(v0, v1) || v0 === v1) continue;
      const u = u0 + (u1 - u0) * (v - v0) / (v1 - v0), bank = (way: number) => { let d = 0; while (d < 160 && wet(...world(u + way * d, v))) d += 4; return d; };
      const a = bank(-1), b = bank(1), from = u - a - RAMP, to = u + b + RAMP;
      if (a >= 160 || b >= 160 || a + b < 30 || found.some((f) => Math.abs(f.v - v) < 600 && Math.abs(f.from - from) < 900)) continue;
      const lived = Math.min(townAt(...world(from, v)), townAt(...world(to, v))); // streets lead to a bridge in the town, tracks to one in the fields
      if (town ? lived < 0.3 : Math.max(townAt(...world(from, v)), townAt(...world(to, v))) > 0.2) continue;
      const g0 = groundHeight(...world(from, v)), g1 = groundHeight(...world(to, v)); let clear = Math.abs(g1 - g0) < 7;
      for (let t = from + RAMP; t <= to - RAMP; t += 10) if (groundHeight(...world(t, v)) > g0 + (g1 - g0) * (t - from) / (to - from) + HIGH - 1.6) clear = false;
      if (clear) found.push({ v, from, to });
    }
  }
  return found;
}

/** A plain concrete bridge on piers, with a ramp at each end */
function build(b: Builder, { v, from, to }: Span) {
  const [x0, z0] = world(from, v), [x1, z1] = world(to, v), x = (x0 + x1) / 2, z = (z0 + z1) / 2, half = Math.hypot(x1 - x0, z1 - z0) / 2, g0 = groundHeight(...world(from, v)), g1 = groundHeight(...world(to, v)), top = half - RAMP, w = WIDE / 2;
  const old = { layer: M.PLAIN, tint: [0.86, 0.79, 0.66] as P3 }, road = { layer: M.PLAIN, tint: [0.26, 0.245, 0.22] as P3 }, rail = { layer: M.PLAIN, tint: [1.15, 1.06, 0.90] as P3 }, bank = { layer: M.PLAIN, tint: [0.46, 0.40, 0.27] as P3 };
  const y = (t: number) => (g0 + g1) / 2 + (g1 - g0) / 2 * t / half, deck = (t: number) => y(t) + HIGH;
  b.at(x, z, Math.atan2(z0 - z1, x1 - x0));
  b.quad([-top, deck(-top), w], [top, deck(top), w], [top, deck(top), -w], [-top, deck(-top), -w], road);
  for (const s of [-1, 1]) {
    const face = (a: P3, c: P3, d: P3, e: P3, k: Parameters<Builder['quad']>[4]) => (s > 0 ? b.quad(a, c, d, e, k) : b.quad(c, a, e, d, k));
    // The edge beam, the parapet on it and the parapet's inner side
    face([-top, deck(-top) - 1.1, s * w], [top, deck(top) - 1.1, s * w], [top, deck(top) + 0.1, s * w], [-top, deck(-top) + 0.1, s * w], old);
    face([-top, deck(-top) + 0.1, s * w], [top, deck(top) + 0.1, s * w], [top, deck(top) + 1, s * w], [-top, deck(-top) + 1, s * w], rail);
    face([top, deck(top), s * (w - 0.3)], [-top, deck(-top), s * (w - 0.3)], [-top, deck(-top) + 1, s * (w - 0.3)], [top, deck(top) + 1, s * (w - 0.3)], rail);
    face([-top, deck(-top) + 1, s * w], [top, deck(top) + 1, s * w], [top, deck(top) + 1, s * (w - 0.3)], [-top, deck(-top) + 1, s * (w - 0.3)], rail);
    // The ramps: a road on an earth bank
    const a = s * top, e = s * half, up = (q: P3, c: P3, d: P3, f: P3, k: Parameters<Builder['quad']>[4]) => face(q, c, d, f, k);
    up([a, deck(a), w - 0.6], [e, y(e) + 0.05, w - 0.6], [e, y(e) + 0.05, 0.6 - w], [a, deck(a), 0.6 - w], road);
    for (const r of [-1, 1]) { const q = [[a, deck(a), r * (w - 0.6)], [e, y(e), r * (w - 0.6)], [e, y(e) - 0.6, r * w], [a, y(a) - 0.6, r * (w + 4)]] as P3[]; if (r * s > 0) b.quad(q[3], q[2], q[1], q[0], bank); else b.quad(q[2], q[3], q[0], q[1], bank); }
  }
  const piers = Math.max(Math.round(top * 2 / 17), 2);
  for (let i = 0; i <= piers; i++) { const t = -top + i / piers * top * 2; b.box(t, y(t) - 2, 0, i % piers ? 1.3 : 2.4, HIGH + 1, WIDE - (i % piers ? 2.2 : 0.2), old); }
}

/** All bridges of the plain. Each patch of land is one mesh, drawn only from closer than `reach`. */
export function createSpans(townAt: (x: number, z: number) => number, wet: (x: number, z: number) => boolean) {
  const group = new Group(), CELL = 6000, reach = 7000, cells = new Map<string, Span[]>();
  for (const s of crossings(townAt, wet)) { const [x, z] = world((s.from + s.to) / 2, s.v), key = `${Math.round(x / CELL)} ${Math.round(z / CELL)}`; cells.set(key, [...(cells.get(key) ?? []), s]); }
  const material = withAir(new MeshLambertMaterial({ vertexColors: true }));
  for (const spans of cells.values()) {
    const b = new Builder(); for (const s of spans) build(b, s);
    const g: BufferGeometry = b.geometry(); g.setAttribute('color', g.getAttribute('tint')); for (const k of ['tint', 'kind', 'uv']) g.deleteAttribute(k); g.computeBoundingSphere();
    group.add(new Mesh(g, material));
  }
  return { group, update(eye: Vector3) { for (const m of group.children as Mesh[]) { const s = m.geometry.boundingSphere!; m.visible = s.center.distanceTo(eye) < reach + s.radius; } } };
}
