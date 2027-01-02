import * as THREE from 'three';
import { lost, LAID } from './order';
import { Laid, POPLAR, card, tall } from './trees';
import { clamp, PHONE, rng } from '../util';
import { AIR, air, inAir } from './sky';
import { now } from './weather';
import { fleet } from './fleet';
import type { Home, Homes } from './homes';
import { free, poles, thin } from './poles';
import { TOWN, yards, type Yard } from './quarter';
import { Throng, lot, type Lot } from './throng';

/** What the land lends: its height, its sunlight and the houses, yards and trees it already knows how to draw. */
export interface Lent {
  height(x: number, z: number): number; sunAt(x: number, z: number): number;
  homes: Homes; tree: THREE.BufferGeometry; treeM: THREE.Material; dim: THREE.Material; leafy: THREE.Material;
  /** Where the whole houses stand: round x, z within this many metres, square by square. */
  near: THREE.Vector3;
  cast(p: { P: number[]; I: number[] }, x: number, z: number, yaw: number, l: number, h: number, w: number): void;
}
// the strip of satellite picture along the way: s metres towards the reservoir, t metres to its left
const C = .95053, S = .31066;
export const strip = (x: number, z: number): [number, number] => [x * C - z * S, -x * S - z * C];
export const ground = (s: number, t: number): [number, number] => [s * C - t * S, -s * S - t * C];
const f32 = Math.fround, fract = (v: number) => f32(v - Math.floor(v));
/** The land shader's own random number, in the same short numbers, so that walls stand on the yards it paints. */
const h21 = (x: number, y: number) => { let a = fract(f32(f32(x) * f32(123.34))), b = fract(f32(f32(y) * f32(456.21))); const d = f32(a * f32(a + f32(45.32)) + b * f32(b + f32(45.32))); a = f32(a + d); b = f32(b + d); return fract(f32(a * b)); };
const TILE = 1000, NEAR = PHONE ? 2300 : 3300, HIGH = 2200, FULL = NEAR * .93, GONE = PHONE ? 600 : 700, STEP = 25, ROW = 2000, CARDS: THREE.BufferGeometry[] = [];

/** Half the width of the asphalt: a country road, a highway, an avenue of four lanes in town. */
const half = (k: number) => k > 2 ? 8.2 : k > 1 ? 4.6 : 3.3;
interface Road { k: number; p: Float32Array; n: number; len: number }
/** Even steps along a road read off the picture; x, height, z at each. */
function pave(k: number, pts: [number, number][], height: (x: number, z: number) => number): Road {
  const g = pts.map(([s, t]) => ground(s, t)), o: number[] = []; let left = 0; for (let i = 1; i < g.length; i++) { const [a, b] = g[i - 1], [c, d] = g[i], l = Math.hypot(c - a, d - b); let q = left; for (; q < l; q += STEP) { const x = a + (c - a) * q / l, z = b + (d - b) * q / l; o.push(x, height(x, z), z); } left = q - l; }
  const n = o.length / 3; return { k, p: new Float32Array(o), n, len: (n - 1) * STEP };
}

/** Life on the land under the way: villages house by house round the eye, main roads with trees along them, traffic, smoke of ovens. Roads and built up places come from the satellite picture; each house, car and tree is made up. */
export class Life {
  group = new THREE.Group(); roads: Road[] = []; private tiles = new Map<string, { g: THREE.Group; homes: Lot[]; dark?: THREE.Mesh; leaf?: THREE.Object3D; wood?: THREE.Object3D; line?: THREE.Object3D; x: number; z: number; smoke: number[] }>(); private strips: { m: THREE.Object3D; at: THREE.Vector3; far: number }[] = [];
  private by = new Set<number>(); private cars: { r: Road; s: number; v: number; off: number; big: boolean; l: number; h: number }[] = []; private small!: THREE.InstancedMesh; private big!: THREE.InstancedMesh; private smoke!: THREE.Mesh; private fumes = new THREE.InstancedBufferAttribute(new Float32Array(COLUMNS * PUFFS * 4), 4); private t = { value: 0 }; private next = 0;
  constructor(private height: (x: number, z: number) => number, roads: { k: number; p: [number, number][] }[]) { this.roads = roads.map((r) => pave(r.k, r.p, height)); for (const r of this.roads) for (let i = 0; i < r.n - 1; i++) for (const f of [0, .5]) for (const e of r.k > 2 ? [-.4, 0, .4] : [0]) { const dx = r.p[i * 3 + 3] - r.p[i * 3], dz = r.p[i * 3 + 5] - r.p[i * 3 + 2]; this.by.add(this.key(r.p[i * 3] + dx * f - dz * e, r.p[i * 3 + 2] + dz * f + dx * e)); } }
  private land!: Lent; private town!: Uint8ClampedArray; private wide!: Uint8ClampedArray; private old = new Set<number>();
  /** True when a road passes within about `d` metres. */
  onRoad(x: number, z: number, d: number) { for (let a = -d; a <= d; a += 7) for (let b = -d; b <= d; b += 7) if (this.by.has(this.key(x + a, z + b))) return true; return false; }
  /** Whether another road passes this close: nothing is put in its way. */
  private crossing(own: Road, x: number, z: number, d: number) { for (const r of this.roads) if (r !== own) { const D = d + half(r.k); for (let i = 0; i < r.n; i++) if (Math.abs(r.p[i * 3] - x) < D + 13 && Math.abs(r.p[i * 3 + 2] - z) < D + 13) { const j = Math.min(r.n - 1, i + 1), ux = r.p[j * 3] - r.p[i * 3], uz = r.p[j * 3 + 2] - r.p[i * 3 + 2], k = clamp(((x - r.p[i * 3]) * ux + (z - r.p[i * 3 + 2]) * uz) / (ux * ux + uz * uz || 1)); if (Math.hypot(r.p[i * 3] + ux * k - x, r.p[i * 3 + 2] + uz * k - z) < D) return true; } } return false; }
  /** A house that is already there: no other is put on its plot. */
  taken(x: number, z: number) { for (const a of [-11, 11]) for (const b of [-11, 11]) this.old.add(this.key(x + a, z + b)); }
  /** Borders between fields, both ends of each in steps of two metres along the way and to its left. */
  rows = new Int16Array(0); private lines: Map<string, number[]> | null = null; private hedges = new Map<string, { g: THREE.Group; x: number; z: number }>();
  /** Rows of mulberry and poplar along the ditches between fields: one square of two kilometres, made when the eye comes near. Where a border runs is read off the picture, that trees stand on it is made up. */
  private hedge(key: string) {
    const L = this.land, g = new THREE.Group(), leaf = new Laid(), T: { m: THREE.Matrix4; c: number[] }[][] = [[], [], []], q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), [kx, kz] = key.split(',').map(Number);
    for (const i of this.lines!.get(key) ?? []) { const r = rng(i * 7 + 3), [a, b] = ground(this.rows[i * 4] * 2, this.rows[i * 4 + 1] * 2), [c, d] = ground(this.rows[i * 4 + 2] * 2, this.rows[i * 4 + 3] * 2), l = Math.hypot(c - a, d - b), dice = r(), old = r(), kind = r() < .3 ? 0 : 1, step = kind ? 5.5 + r() * 3 : 3.2 + r() * 1.5, size = .8 + r() * .4; if (dice > .66) continue;
      const nx = -(d - b) / l, nz = (c - a) / l, from = r() < .5 ? 0 : r() * .3, to = r() < .5 ? 1 : .7 + r() * .3; for (let s = from * l; s < to * l; s += step * (.8 + r() * .4)) { if (n1(s * .021 + i * 9.7) < .12 + old * .35) continue; const o = (r() - .5) * 1.4, x = a + (c - a) * s / l + nx * o, z = b + (d - b) * s / l + nz * o; if (this.onRoad(x, z, 7) || this.toRiver(x, z) < 24) continue; const h = (kind ? 4.6 + r() * 2.2 : 10 + r() * 4.5) * size, w = kind ? h * (.85 + r() * .25) : h * POPLAR, k = .4 + .6 * L.sunAt(x, z), y = L.height(x, z); leaf.add(x, z, w, h, L.height);
        T[kind].push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y - .2, z), q.setFromAxisAngle(Y, r() * 3), new THREE.Vector3(w, h, w)), c: [(.68 + r() * .36) * k, (.76 + r() * .3) * k, (.66 + r() * .26) * k] }); } }
    const B = this.banks.get(key) ?? [], r = rng(kx * 131 + kz * 17 + 5); for (let i = 0; i < B.length; i += 5) { const [bx, bz, dx, dz, half] = B.slice(i, i + 5), l = Math.hypot(dx, dz) || 1, lush = n1(bx * .0043 + bz * .0031 + 9) * .6 + n1(bx * .013 - bz * .011) * .5; // willows, poplars and tamarisk in thickets along the water
      for (const side of [-1, 1]) for (let n = 0; n < l * (PHONE ? .09 : .17); n++) { const far_ = r() ** 1.7, a = r(), d = half * 1.5 + 5 + far_ * 62, x = bx + dx * a - dz / l * d * side, z = bz + dz * a + dx / l * d * side, dice = r(); if (dice > (lush - .28) * 2.1 * (1 - .55 * far_) || this.toRiver(x, z) < half * 1.4 + 4 || this.onRoad(x, z, 7) || this.built(x, z) > .25) continue;
        const q_ = r(), k = q_ < .04 ? 0 : q_ < .27 ? 2 : 1, h = k ? k > 1 ? 5 + r() * 4 : 1.6 + r() * 2.2 : 9 + r() * 5, w = k ? h * (1 + r() * .5) : h * POPLAR, b = .4 + .6 * L.sunAt(x, z), y = L.height(x, z); leaf.add(x, z, w, h, L.height); T[k].push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y - .15 - h * .06, z), q.setFromAxisAngle(Y, r() * 3), new THREE.Vector3(w, h, w)), c: [(.62 + r() * .5) * b, (.72 + r() * .32) * b, (.55 + r() * .3) * b] }); } }
    T.forEach((t, k) => { if (t.length) g.add(crowd(CARDS[k] ??= card([0, 4, 6][k]), L.treeM, t)); }); const m = leaf.mesh(L.leafy); if (m) { m.name = 'leaf'; g.add(m); } return { g, x: (kx + .5) * ROW, z: (kz + .5) * ROW };
  }
  private borders: Map<string, number[]> | null = null;
  /** The nearest spot on a border between fields, 300 m away at most: nobody leaves a tree standing in the middle of a ploughed field. */
  edge(x: number, z: number): [number, number] | null {
    const B = this.rows, [s, t] = strip(x, z), S = 400; if (!this.borders) { this.borders = new Map(); for (let i = 0; i < B.length; i += 4) { const k = Math.floor((B[i] + B[i + 2]) / S) + ',' + Math.floor((B[i + 1] + B[i + 3]) / S); (this.borders.get(k) ?? this.borders.set(k, []).get(k)!).push(i); } }
    let best = 300, o: [number, number] | null = null; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of this.borders.get((Math.floor(s / S) + a) + ',' + (Math.floor(t / S) + b)) ?? []) { const p = B[i] * 2, q = B[i + 1] * 2, u = B[i + 2] * 2 - p, v = B[i + 3] * 2 - q, k = clamp(((s - p) * u + (t - q) * v) / (u * u + v * v)), m = p + u * k, n = q + v * k, d = Math.hypot(m - s, n - t); if (d < best) { best = d; o = [m, n]; } } return o && ground(...o);
  }
  /** The river: points every dozen metres or two in squares of 100 m, and by the large squares of `hedge`. */
  private bed = new Map<string, number[]>(); private banks = new Map<string, number[]>();
  /** Its courses, [half width, x, z, x, z ...] in metres; tools/river.py reads them off the satellite picture and paints the water by the same lines. */
  set river(l: [number, number[]][]) {
    for (const [half, p] of l) for (let i = 0; i + 3 < p.length; i += 2) { const a = [p[i], p[i + 1], p[i + 2] - p[i], p[i + 3] - p[i + 1], half], put = (m: Map<string, number[]>, k: string) => { (m.get(k) ?? m.set(k, []).get(k)!).push(...a); }; put(this.bed, Math.floor(p[i] / 100) + ',' + Math.floor(p[i + 1] / 100)); put(this.banks, Math.floor(p[i] / ROW) + ',' + Math.floor(p[i + 1] / ROW)); }
  }
  /** Metres to the middle of the river, at most 100. */
  toRiver(x: number, z: number) { let d = 100; const i = Math.floor(x / 100), j = Math.floor(z / 100); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = this.bed.get((i + a) + ',' + (j + b)); if (l) for (let k = 0; k < l.length; k += 5) d = Math.min(d, Math.hypot(l[k] - x, l[k + 1] - z)); } return d; }
  private hedgerows(eye: THREE.Vector3, over: number) {
    if (!this.lines) { this.lines = new Map(); for (let i = 0; i < this.rows.length / 4; i++) { const [x, z] = ground(this.rows[i * 4] + this.rows[i * 4 + 2], this.rows[i * 4 + 1] + this.rows[i * 4 + 3]), k = Math.floor(x / ROW) + ',' + Math.floor(z / ROW); (this.lines.get(k) ?? this.lines.set(k, []).get(k)!).push(i); } }
    const reach = PHONE ? 3600 : 5600, n = Math.ceil(reach / ROW), ex = Math.floor(eye.x / ROW), ez = Math.floor(eye.z / ROW); let best = reach, at = ''; if (over < HIGH) for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const k = (ex + a) + ',' + (ez + b); if (this.hedges.has(k) || !(this.lines.has(k) || this.banks.has(k))) continue; const d = Math.hypot((ex + a + .5) * ROW - eye.x, (ez + b + .5) * ROW - eye.z); if (d < best) { best = d; at = k; } }
    if (at) { const o = this.hedge(at); this.hedges.set(at, o); this.group.add(o.g); }
    for (const [k, o] of this.hedges) { const d = Math.hypot(o.x - eye.x, o.z - eye.z); o.g.visible = over < HIGH * 1.3; for (const m of o.g.children) if (m.name === 'leaf') m.visible = d < reach * .7; if (d > reach + 1500) { this.group.remove(o.g); for (const m of o.g.children) if ((m as THREE.InstancedMesh).isInstancedMesh) (m as THREE.InstancedMesh).dispose(); else (m as THREE.Mesh).geometry.dispose(); this.hedges.delete(k); } }
  }
  private given = new Map<string, { x: number; z: number; yaw: number; yard: Yard | null; narrow: boolean; px: number; pz: number }[]>(); private held = new Set<string>(); private near200 = new Map<number, Yard[]>();
  /** The free plot nearest to a house on the satellite picture, two doors away at most: villages are streets of walled yards, side by side and back to back, and the picture only tells a house to some ten metres. */
  plot(x: number, z: number) {
    let best = 46, o: Yard | null = null;
    for (let a = Math.floor((x - 46) / 200); a <= (x + 46) / 200; a++) for (let b = Math.floor((z - 46) / 200); b <= (z + 46) / 200; b++) { const k = a * 4096 + b; let l = this.near200.get(k); if (!l) this.near200.set(k, l = yards(a * 200, b * 200, a * 200 + 200, b * 200 + 200)); for (const y of l) { const d = Math.hypot(y.x - x, y.z - z); if (y.spare || d >= best || this.held.has(y.id) || this.onRoad(y.x, y.z, 21)) continue; best = d; o = y; } }
    if (o) this.held.add(o.id); return o;
  }
  /** A house found on the satellite picture, for the square it stands in. */
  give(x: number, z: number, yaw: number, yard: Yard | null, narrow: boolean, px: number, pz: number) { const k = Math.floor(x / TILE) + ',' + Math.floor(z / TILE); (this.given.get(k) ?? this.given.set(k, []).get(k)!).push({ x, z, yaw, yard, narrow, px, pz }); }
  start(land: Lent, town: Uint8ClampedArray, wide: Uint8ClampedArray) { this.land = land; this.town = town; this.wide = wide; this.lay(); this.bridges(); this.fleet(); this.ovens(); void this.dress(); }
  private key(x: number, z: number) { return Math.round(x / 14) * 65536 + Math.round(z / 14); }
  /** How thickly built a place is, 0 to 1. */
  private built(x: number, z: number) {
    const [s, t] = strip(x, z), i = Math.floor(s / 25), j = Math.floor((8000 - t) / 25), k = clamp((s - 500) / 2000) * clamp((51100 - s) / 2100) * clamp((7950 - Math.abs(t)) / 1050), a = k > 0 && i >= 0 && j >= 0 && i < 2048 && j < 640 ? this.town[j * 2048 + i] / 255 : 0; if (k >= 1) return a;
    const p = Math.floor((x + 25600) / 50), q = Math.floor((z + 25600) / 50), b = p < 0 || q < 0 || p > 1023 || q > 1023 || Math.max(Math.abs(x), Math.abs(z)) > 24400 ? 0 : this.wide[q * 1024 + p] / 255; return b + (a - b) * k * k * (3 - 2 * k); // the strip's own map where there is one, the wider one elsewhere, as in the land's shader
  }
  /** One square kilometre of houses, each on a plot that the land's shader paints. */
  private settle(tx: number, tz: number) {
    const L = this.land, g = new THREE.Group(), r = rng((tx + 500) * 1000 + tz + 500), x0 = tx * TILE, z0 = tz * TILE, H = new Map<Home, { m: THREE.Matrix4; c: number[] }[]>(), T: { m: THREE.Matrix4; c: number[] }[] = [], dark = { P: [] as number[], I: [] as number[] }, leaf = new Laid(), smoke: number[] = [], q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    const put = (h: Home, m: THREE.Matrix4, sun: number, c: number[]) => { m.elements[4] = (1 - sun) * .01; (H.get(h) ?? H.set(h, []).get(h)!).push({ m, c }); }, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const grow = ({ x: cx, z: cz, c: co, s: si }: Yard, row: number, sun: number) => { for (let n = 0; n < 4; n++) if (r() < .55) { const p = (r() - .5) * 17, o = (row ? -1 : 1) * (r() * 15 - 1), X = cx + co * p + si * o, Z = cz - si * p + co * o, poplar = tall(X), hh = (poplar ? 10 : 4.5) + r() * 4, ww = poplar ? hh * POPLAR : hh * .95, b2 = .4 + .6 * sun; leaf.add(X, Z, ww, hh, L.height); T.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(X, L.height(X, Z) - .2, Z), new THREE.Quaternion().setFromAxisAngle(Y, r() * 3), new THREE.Vector3(ww, hh, ww)), c: [(.75 + r() * .4) * b2, (.8 + r() * .35) * b2, (.7 + r() * .3) * b2] }); } };
    const held: Yard[] = []; for (const e of this.given.get(tx + ',' + tz) ?? []) { const { h, s, c } = L.homes.pick(e.px, e.pz, e.narrow), y = L.height(e.x, e.z), sun = L.sunAt(e.x, e.z); q.setFromAxisAngle(Y, e.yaw); put(h, new THREE.Matrix4().compose(V(e.x, y, e.z), q, V(s, s, s)), sun, c); if (e.yard) { held.push(e.yard); const k = L.homes.yard(e.yard.x, e.yard.z); put(k, new THREE.Matrix4().compose(V(e.yard.x, L.height(e.yard.x, e.yard.z), e.yard.z), q.setFromAxisAngle(Y, e.yard.face), V(.99, 1, 1)), sun, L.homes.roof(e.z, e.x)); grow(e.yard, e.yard.row, sun); } }
    // a pole at every other yard on one side of each lane, wires from one to the next
    const lane = new Map<string, number[]>(), stand = ({ id, x, z, row, c: co, s: si }: Yard) => { if (!row) return; const k = id.split(','), n = +k[3]; if (n % 2) return; const X = x - 10.5 * co + 17.6 * si, Z = z + 10.5 * si + 17.6 * co; if (this.onRoad(X, Z, 7)) return; lane.set(id, [X, L.height(X, Z), Z, Math.atan2(si, co)]); thin(dark, X, Z, 8.6, L.height); };
    let any = false; for (let a = 0; a <= 8 && !any; a++) for (let b = 0; b <= 8; b++) if (this.built(x0 + a * 125, z0 + b * 125) > .2) { any = true; break; }
    held.forEach(stand); if (any) for (const lot_ of yards(x0, z0, x0 + TILE, z0 + TILE)) { const { x: cx, z: cz, row, face, c: co, s: si } = lot_;
      const d = this.built(cx, cz), dice = r(), a1 = r(), a2 = r(), a3 = r(), a4 = r(); if (d < .28 || this.onRoad(cx, cz, 21)) continue;
      if (lot_.spare) { if (a1 < .8) grow(lot_, a2 < .5 ? 0 : 1, L.sunAt(cx, cz)); continue; }
      if (Math.max(Math.abs(cx), Math.abs(cz)) < 5100 || this.old.has(this.key(cx, cz))) continue; // there the houses found on the picture stand
      stand(lot_); if (dice > clamp((d - .22) * 3.2, 0, .9)) { if (a1 < .5) { const sun = L.sunAt(cx, cz); grow(lot_, row, sun); if (a2 < .5) grow(lot_, 1 - row, sun); } continue; } // a garden between the houses
      if (a4 < .012) smoke.push(cx, L.height(cx, cz) + 3, cz, a4 * 83);
      const turned = a2 < .2, yaw = face + (turned ? Math.PI / 2 * (a1 < .5 ? 1 : -1) : 0) + (a1 - .5) * .07, { h: kind, s: size, c } = L.homes.pick(cx, cz, turned), l = kind.dim[0] * size, w = kind.dim[1] * size, back = 2.4 + a3 * 3 + (turned ? l : w) / 2, out = row ? 17 - back : back - 17, su = (a4 - .5) * Math.max(0, 17 - (turned ? w : l)), ux = co * su + si * out, uz = -si * su + co * out, x = cx + ux, z = cz + uz, y = L.height(x, z), sun = L.sunAt(x, z);
      put(kind, new THREE.Matrix4().compose(V(x, y, z), q.setFromAxisAngle(Y, yaw), V(size, size, size)), sun, c); L.cast(dark, x, z, yaw, l, kind.dim[2] * size, w); { const k = L.homes.yard(cx, cz); put(k, new THREE.Matrix4().compose(V(cx, L.height(cx, cz), cz), q.setFromAxisAngle(Y, face), V(.99, 1, 1)), sun, L.homes.roof(cz, cx)); }
      grow(lot_, row, sun); }
    const o = { g, x: x0 + TILE / 2, z: z0 + TILE / 2, smoke, homes: [] as Lot[], dark: undefined as THREE.Mesh | undefined, leaf: undefined as THREE.Object3D | undefined, wood: undefined as THREE.Object3D | undefined, line: undefined as THREE.Object3D | undefined };
    if (lane.size) { const spans: [number[], number[]][] = []; for (const [id, p] of lane) { const k = id.split(','); k[3] = String(+k[3] + 2); const q = lane.get(k.join(',')); if (q && Math.hypot(q[0] - p[0], q[2] - p[2]) < 60) spans.push([p, q]); } g.add(o.line = poles([...lane.values()], spans)); }
    for (const [h, l] of H) o.homes.push({ ...lot(h, l), all: Math.max(Math.abs(o.x), Math.abs(o.z)) < 5600 }); if (T.length) g.add(o.wood = crowd(L.tree, L.treeM, T));
    { const m = leaf.mesh(L.leafy); if (m) { m.name = 'leaf'; g.add(o.leaf = m); } }
    if (dark.I.length) { const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(dark.P, 3)); s.setIndex(dark.I); s.computeBoundingSphere(); const m = new THREE.Mesh(s, L.dim); m.renderOrder = -.5; g.add(o.dark = m); }
    return o;
  }
  /** Asphalt, worn and patched, earth at its sides, the painted line, and the trees that are planted along roads here. */
  /** A plain concrete bridge wherever a main road meets the river: railings on both sides, kerbs, the ends of the beams over the piers. */
  private bridges() {
    const P: number[] = [], box = (o: THREE.Matrix4, x: number, y: number, z: number, a: number, b: number, c: number) => { const v = (i: number, j: number, k: number) => new THREE.Vector3(x + a * i, y + b * j, z + c * k).applyMatrix4(o), f = (q: THREE.Vector3[]) => { for (const i of [0, 1, 2, 0, 2, 3]) P.push(q[i].x, q[i].y, q[i].z); }; for (const e of [-1, 1]) { f([v(-e, -1, e), v(e, -1, e), v(e, 1, e), v(-e, 1, e)]); f([v(e, -1, e), v(e, -1, -e), v(e, 1, -e), v(e, 1, e)]); } f([v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1)]); };
    for (const road of this.roads) { const p = road.p, w = half(road.k); let best = 12, at: number[] | null = null; const place = () => { if (!at) return; const [x, z, dx, dz] = at, L = 30, y = Math.max(...[-L, 0, L].map((k) => this.height(x + dx * k, z + dz * k))), o = new THREE.Matrix4().makeRotationY(Math.atan2(-dz, dx)).setPosition(x, y, z);
        for (const e of [-1, 1]) { const q = (w + 1.1) * e; box(o, 0, .1, q, L, .28, .55); box(o, 0, 1.12, q, L, .07, .09); box(o, 0, .74, q, L, .035, .04); for (let k = -L; k <= L; k += 2.5) box(o, k, .7, q, .09, .42, .09); for (const k of [-L, L]) box(o, k, .6, q, .45, .75, .32); for (const k of [-10, 0, 10]) box(o, k, -.5, q + e * .5, .6, .55, .4); } };
      for (let i = 0; i < road.n - 1; i++) { const dx = p[i * 3 + 3] - p[i * 3], dz = p[i * 3 + 5] - p[i * 3 + 2], l = Math.hypot(dx, dz) || 1; for (let k = 0; k < 1; k += .2) { const x = p[i * 3] + dx * k, z = p[i * 3 + 2] + dz * k, d = this.toRiver(x, z); if (d < best) { best = d; at = [x, z, dx / l, dz / l]; } else if (d > 90) { place(); at = null; best = 12; } } } place(); }
    if (!P.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, inAir(new THREE.MeshStandardMaterial({ color: 0xa09b90, roughness: .9 }), () => {}, 'bridge')); this.strips.push({ m, at: g.boundingSphere!.center, far: PHONE ? 3000 : 5000 }); this.group.add(m);
  }
  private lay() {
    const L = this.land, r = rng(31), mat = inAir(new THREE.MeshStandardMaterial({ roughness: .92, blending: THREE.CustomBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -16, ...LAID }), (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 way; varying vec4 vWay;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWay = way; transformed.y += .05 + distance(cameraPosition, position) * .0011;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vWay; float h21(vec2 p) { p = fract(mod(p, 289.) * vec2(.12334, .45621)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`).replace('#include <map_fragment>', `{
        float a = abs(vWay.x), w = vWay.z, fx = max(fwidth(vWay.x), .02), fy = max(fwidth(vWay.y), .02), n = n21(vWay.xy * vec2(1.3, .21)), n2 = n21(vWay.xy * vec2(.5, .037) + 40.);
        vec3 c = mix(vec3(.125, .122, .115), vec3(.175, .168, .155), n2) * (.85 + .3 * n); c *= 1. - .18 * (1. - smoothstep(.25, .8, abs(mod(a, 3.6) - 1.75) - .55)); c = mix(c, vec3(.07), step(.86, h21(floor(vWay.xy * vec2(.28, .09)))) * .45 * (1. - smoothstep(.3, 1.2, fx)));
        float line = (1. - smoothstep(.07, .07 + fx, a)) * min(1., .2 / fx) * (1. - smoothstep(4., 4. + fy, mod(vWay.y, 12.))); line = max(line, min(vWay.w, 1.) * (1. - smoothstep(.07, .07 + fx, abs(a - w + .35))) * min(1., .2 / fx)); bool town = vWay.w > 1.5; if (town) { float two = (1. - smoothstep(.07, .07 + fx, abs(a - .17))) * min(1., .2 / fx), lane = (1. - smoothstep(.07, .07 + fx, abs(a - 4.))) * min(1., .2 / fx) * (1. - smoothstep(3., 3. + fy, mod(vWay.y, 9.))); line = max(two, lane); } c = mix(c, vec3(.62), line * (.45 + .4 * n));
        float side = smoothstep(w - .15 - fx * .5, w + .15 + fx * .5, a + (n - .5) * .5); vec3 rim = vec3(.30, .255, .185) * (.75 + .5 * n); if (town) { float slab = min(1., .06 / fx) * max(1. - smoothstep(.02, .02 + fx, abs(mod(a, .6) - .3)), 1. - smoothstep(.02, .02 + fy, abs(mod(vWay.y, .6) - .3))), kerb = 1. - smoothstep(.14, .14 + fx, abs(a - w - .15)); rim = vec3(.335, .32, .295) * (.82 + .3 * n) * (1. - .25 * slab); rim = mix(rim, vec3(.46, .45, .43), kerb * min(1., .3 / fx)); side = smoothstep(w - fx * .5, w + fx * .5, a); } c = mix(c, rim, side); /* in town a kerb and a pavement of slabs */ c *= 1. - .3 * uDay.y;
        diffuseColor = vec4(c, town ? 1. - smoothstep(w + 3.6, w + 4.4, a + (n2 - .5) * .8) : 1. - smoothstep(w + .8, w + 2.6, a + (n2 - .5) * 1.6)); }`);
    }, 'highway');
    const Y = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
    for (const road of this.roads) { const w = half(road.k), W = w + (road.k > 2 ? 5.4 : 2.8), p = road.p; for (let a = 0; a < road.n - 1; a += 90) { const b = Math.min(road.n - 1, a + 90), P: number[] = [], V: number[] = [], I: number[] = [], T: { m: THREE.Matrix4; c: number[] }[] = [], leaf = new Laid();
      for (let i = a; i <= b; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(road.n - 1, i + 1), dx = p[i1 * 3] - p[i0 * 3], dz = p[i1 * 3 + 2] - p[i0 * 3 + 2], l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l; for (const e of [-1, 1]) { const x = p[i * 3] + nx * W * e, z = p[i * 3 + 2] + nz * W * e; P.push(x, L.height(x, z) + .1, z); V.push(W * e, i * STEP, w, road.k - 1); } if (i < b) { const k = (i - a) * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
        const lush = n1(i * .07 + road.len) ; for (const e of [-1, 1]) for (const f of [0, .5]) { if (r() > .2 + .75 * lush) continue; const o = (W + 1.5 + r() * 2) * e, x = p[i * 3] + nx * o + dx / l * f * STEP, z = p[i * 3 + 2] + nz * o + dz / l * f * STEP; if (this.toRiver(x, z) < 30 || this.old.has(this.key(x, z)) || road.k > 2 && this.onRoad(x + nx * e * 18, z + nz * e * 18, 5)) continue; const poplar = tall(x), h = (poplar ? 11 : 6) + r() * 4, ww = poplar ? h * POPLAR : h * .9, s = .4 + .6 * L.sunAt(x, z); leaf.add(x, z, ww, h, L.height); T.push({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, L.height(x, z) - .2, z), q.setFromAxisAngle(Y, r() * 3), new THREE.Vector3(ww, h, ww)), c: [(.7 + r() * .4) * s, (.78 + r() * .35) * s, (.68 + r() * .3) * s] }); } }
      { const at: number[][] = [], spans: [number[], number[]][] = [], dark = { P: [] as number[], I: [] as number[] }, town = road.k > 2; let last: number[] | null = null; for (let i = a; i < b; i++) for (const f of town ? [0, .7] : [0]) { if (town ? f && i % 2 : i % 2) continue; const dx = p[i * 3 + 3] - p[i * 3], dz = p[i * 3 + 5] - p[i * 3 + 2], l = Math.hypot(dx, dz) || 1, e = town ? ((i + (f ? 1 : 0)) % 2 ? 1 : -1) * (w + .7) : W + 5.5, x = p[i * 3] + dx * f - dz / l * e, z = p[i * 3 + 2] + dz * f + dx / l * e; if (this.toRiver(x, z) < 24 || this.crossing(road, x, z, town ? 8 : 7)) { last = null; continue; } const q = [x, L.height(x, z), z, town ? Math.atan2(dx * Math.sign(e), dz * Math.sign(e)) : Math.atan2(-dz, dx)]; at.push(q); thin(dark, x, z, 8.6, L.height); if (!town && last) spans.push([last, q]); last = q; }
        if (at.length) { const o = poles(at, spans, town), c = (o.children[0] as THREE.InstancedMesh).boundingSphere!.center, far = PHONE ? 300 : 800; this.strips.push({ m: o, at: c, far }); this.group.add(o); const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(dark.P, 3)); s.setIndex(dark.I); s.computeBoundingSphere(); const m = new THREE.Mesh(s, L.dim); m.renderOrder = -.5; this.strips.push({ m, at: c, far }); this.group.add(m); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('way', new THREE.Float32BufferAttribute(V, 4)); g.setIndex(I); g.computeVertexNormals(); { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); } g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat); m.renderOrder = -.95; this.strips.push({ m, at: g.boundingSphere!.center, far: PHONE ? 7000 : 10000 }); this.group.add(m); if (T.length) { const t = crowd(L.tree, L.treeM, T); this.strips.push({ m: t, at: g.boundingSphere!.center, far: (PHONE ? 3500 : 5200) * (road.k > 2 ? .3 : 1) }); this.group.add(t); } { const o = leaf.mesh(L.leafy); if (o) { this.strips.push({ m: o, at: g.boundingSphere!.center, far: (PHONE ? 2500 : 4000) * (road.k > 2 ? .2 : 1) }); this.group.add(o); } } } }
  }
  /** Street lamps along the avenues, x, y, z, strength: one every 36 m, left and right in turn, and how bright: fainter towards the ends. */
  posts() { const o: number[] = []; for (const { k, n, p } of this.roads) if (k > 2) for (let i = 1; i < n - 1; i++) for (const f of [0, .7]) { if (f && i % 2) continue; const dx = p[i * 3 + 3] - p[i * 3], dz = p[i * 3 + 5] - p[i * 3 + 2], l = Math.hypot(dx, dz) || 1, e = (i + (f ? 1 : 0)) % 2 ? 8 : -8; o.push(p[i * 3] + dx * f - dz / l * e, p[i * 3 + 1] + 9, p[i * 3 + 2] + dz * f + dx / l * e, Math.min(1, .12 + Math.min(i, n - i) / 28)); } return o; }
  private fleet() {
    const r = rng(9); for (const road of this.roads) if (road.k > 2) for (const side of [1, -1]) for (const lane of [0, 1]) { const v = (lane ? 11.5 + r() : 15 + r() * 1.5) * side; for (let s = r() * 60; s < road.len; s += 16 + r() * r() * 230) { const big = lane > 0 && r() < .09; this.cars.push({ r: road, s, v, off: (lane ? 6.1 : 2.1) * side, big, l: .92 + r() * .16, h: !big && r() < .3 ? 1.3 : 1 }); } }
    for (const road of this.roads) if (road.k < 3) { const top = road.k > 1 ? 21.5 : 14; for (const side of [1, -1]) { const v = (top + r() * 1.5) * side; for (let s = r() * 90; s < road.len; s += (road.k > 1 ? 45 : 130) + r() * r() * (road.k > 1 ? 330 : 700)) { const big = r() < (road.k > 1 ? .16 : .07); this.cars.push({ r: road, s, v, off: (road.k > 1 ? 1.85 : 1.5) * side, big, l: .92 + r() * .16, h: !big && r() < .22 ? 1.3 : 1 }); } } } // on one lane all drive alike, so nobody passes through another
    const box = (P: number[], K: number[], x0: number, x1: number, y0: number, y1: number, w: number, k: number[], top = k, x2 = x0, x3 = x1, w2 = w) => { const a = [[x0, y0, -w], [x1, y0, -w], [x1, y0, w], [x0, y0, w]], b = [[x2, y1, -w2], [x3, y1, -w2], [x3, y1, w2], [x2, y1, w2]], f = (q: number[][], c: number[]) => { for (const i of [0, 1, 2, 0, 2, 3]) { P.push(...q[i]); K.push(...c); } }; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; f([a[j], a[i], b[i], b[j]], k); } f([b[3], b[2], b[1], b[0]], top); };
    const make = (f: (P: number[], K: number[]) => void, n: number) => { const P: number[] = [], K: number[] = []; f(P, K); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.computeVertexNormals(); const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); this.group.add(m); return m; };
    const mat = inAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .4, metalness: .1 }), () => {}, 'traffic'), o = [1, 1, 1], glass = [.05, .06, .07], tyre = [.03, .03, .03];
    this.small = make((P, K) => { box(P, K, -2.0, 2.0, .05, .32, .8, tyre); box(P, K, -2.15, 2.15, .3, .84, .84, o); box(P, K, -1.75, 1.0, .84, 1.4, .8, glass, o, -1.25, .3, .64); }, PHONE ? 180 : 420);
    this.big = make((P, K) => { box(P, K, -4.6, 4.3, .1, .9, 1.0, tyre); box(P, K, 2.6, 4.5, .7, 2.7, 1.2, o); box(P, K, 4.5, 4.52, 1.6, 2.5, 1.1, glass); box(P, K, -4.8, 2.3, 1.0, 3.5, 1.25, [.95, .95, .92]); }, PHONE ? 25 : 50);
  }
  private fine: THREE.InstancedMesh[] = [];
  private async dress() { await fleet.ready; for (const k of ['car', 'van']) { const f = fleet.far(k), m = new THREE.InstancedMesh(f.geometry, f.material, 30); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(90), 3); m.count = 0; m.frustumCulled = false; this.fine.push(m); this.group.add(m); } }
  /** Ovens and stoves: thin smoke that leans with the wind. */
  private ovens() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.fumes.setUsage(THREE.DynamicDrawUsage); g.setAttribute('at', this.fumes); g.instanceCount = 0;
    this.smoke = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...air, t: this.t }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 at; uniform float t; varying vec2 v; varying vec3 vP; varying float a, n;
      void main() { float k = float(gl_InstanceID % ${PUFFS}) / ${PUFFS}., g = fract(k + t / 34. + at.w), h = fract(at.w * 7.3 + k * 5.7), R = 1.4 + 8.5 * g; v = position.xy; n = h * 50.; a = smoothstep(0., .04, g) * pow(1. - g, 1.4); vec3 w = vec3(at.x + 30. * g * g + 14. * g + sin(g * 7. + n) * 1.6 * g, at.y + 34. * (1. - exp(-g * 2.2)), at.z + 20. * g * g + cos(g * 6. + n) * 1.6 * g), s = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0])), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        w += (s * position.x * 1.2 + u * position.y) * R; vP = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: `varying vec2 v; varying vec3 vP; varying float a, n;\n${AIR}
      void main() { vec2 q = v * 2.3 + n; float k = sin(q.x + 1.7 * sin(q.y * 1.3)) * sin(q.y + 1.9 * sin(q.x * 1.1 + 2.)) * .5 + .5, r = length(v) + .4 * (k - .5), d = 1. - smoothstep(.1, .95, r); if (d <= 0.) discard; gl_FragColor = vec4(hazed(vec3(.72, .76, .82) * uVault * (.75 + .25 * k + .15 * v.y) * (1. - .45 * uDay.z), cameraPosition, vP), a * d * .7);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.smoke.frustumCulled = false; this.smoke.renderOrder = 5; this.group.add(this.smoke);
  }
  private throng?: Throng; private seen = 0;
  update(t: number, eye: THREE.Vector3, cam?: THREE.Camera) {
    if (!this.throng && this.land.homes.ready) this.group.add((this.throng = new Throng(this.land.homes.mat)).group);
    this.t.value = t; const over = eye.y - this.height(eye.x, eye.z), cut = TOWN.value = this.land.homes.ready ? Math.round(FULL * clamp((GONE - over) / (GONE - 120)) * (this.throng?.pull ?? 1) / 100) * 100 : 0, low = cut > 0, [s] = strip(eye.x, eye.z); this.group.visible = s < 56000; if (!this.group.visible) return;
    for (const o of this.strips) o.m.visible = o.at.distanceTo(eye) < o.far + 1200 && !lost(o.m, o.at, eye, over);
    this.hedgerows(eye, over);
    // villages: one new square a frame at most, the nearest first
    let best = 1e9; if (low) { let bx = 0, bz = 0; const n = Math.ceil(NEAR / TILE), ex = Math.floor(eye.x / TILE), ez = Math.floor(eye.z / TILE); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const x = ex + a, z = ez + b, d = Math.hypot((x + .5) * TILE - eye.x, (z + .5) * TILE - eye.z); if (d < NEAR && d < best && !this.tiles.has(x + ',' + z)) { best = d; bx = x; bz = z; } } if (best < 1e9) { const o = this.settle(bx, bz); this.tiles.set(bx + ',' + bz, o); this.group.add(o.g); this.next = 0; } }
    const reach = this.land.near.set(eye.x, eye.z, low ? Math.min(NEAR, best, cut + 500) : 0).z; // further out, or while a square is still missing, the plain far houses stand
    const lots: Lot[] = []; for (const [k, o] of this.tiles) { const d = Math.hypot(o.x - eye.x, o.z - eye.z); o.g.visible = d < Math.min(reach, cut + 500); if (d > NEAR + 1100) { this.group.remove(o.g); if (o.line) { free(o.line); o.g.remove(o.line); } o.g.traverse((m) => { const i = m as THREE.InstancedMesh; if (i.isInstancedMesh) i.dispose(); else if (m === o.dark || m.name === 'leaf') (m as THREE.Mesh).geometry.dispose(); }); this.tiles.delete(k); this.next = 0; continue; } if (o.g.visible) lots.push(...o.homes); const home_ = Math.max(Math.abs(o.x), Math.abs(o.z)) < 5600; if (o.line) o.line.visible = Math.hypot(d, over) < (PHONE ? 1000 : 1300); if (o.wood) o.wood.visible = d < cut + 150 || home_; if (o.leaf) o.leaf.visible = d < cut * .8 || home_; if (o.dark) o.dark.visible = Math.hypot(d, over) < 3000 && (d < cut - 650 || home_); }
    if (this.seen !== this.tiles.size + reach) { this.seen = this.tiles.size + reach; this.throng?.stale(); } this.throng?.update(lots, eye, over, cam, cut);
    const dry = now.kind !== 'rain' && now.kind !== 'fog'; this.smoke.visible = low && dry; if (this.smoke.visible && t > this.next || this.next > t + 9) { this.next = t + 3; const l: number[][] = []; for (const o of this.tiles.values()) for (let i = 0; i < o.smoke.length; i += 4) l.push([Math.hypot(o.smoke[i] - eye.x, o.smoke[i + 2] - eye.z), ...o.smoke.slice(i, i + 4)]); l.sort((a, b) => a[0] - b[0]); const n = Math.min(COLUMNS, l.length); for (let i = 0; i < n; i++) for (let k = 0; k < PUFFS; k++) this.fumes.setXYZW(i * PUFFS + k, l[i][1], l[i][2], l[i][3], l[i][4]); this.fumes.needsUpdate = true; (this.smoke.geometry as THREE.InstancedBufferGeometry).instanceCount = n * PUFFS; }
    // traffic
    const far = PHONE ? 2600 : 3800; let a = 0, b = 0; for (const m of this.fine) m.count = 0; if (over < far) for (const c of this.cars) {
      const q = (((c.s + c.v * t) % c.r.len) + c.r.len) % c.r.len / STEP, i = Math.min(c.r.n - 2, q | 0), f = q - i, p = c.r.p, x = p[i * 3] + (p[i * 3 + 3] - p[i * 3]) * f, z = p[i * 3 + 2] + (p[i * 3 + 5] - p[i * 3 + 2]) * f; if (Math.abs(x - eye.x) > far || Math.abs(z - eye.z) > far) continue;
      const near = !c.big && this.fine.length > 0 && Math.hypot(x - eye.x, over, z - eye.z) < 450 ? this.fine[c.h > 1 ? 1 : 0] : null, m = near && near.count < 30 ? near : c.big ? this.big : this.small, k = m === near ? near!.count : c.big ? b : a; if (k >= m.instanceMatrix.count) continue; const d = c.v > 0 ? 1 : -1, dx = (p[i * 3 + 3] - p[i * 3]) / STEP, dz = (p[i * 3 + 5] - p[i * 3 + 2]) / STEP, n = Math.hypot(dx, dz) || 1, cx = dx / n * d, cz = dz / n * d, X = x - dz / n * c.off, Z = z + dx / n * c.off, y = this.land.height(X, Z), up = (this.land.height(X + cx * 3, Z + cz * 3) - y) / 3, e = m.instanceMatrix.array as Float32Array, o = k * 16, lift = .15 + Math.hypot(X - eye.x, over, Z - eye.z) * .0011;
      e[o] = cx * c.l; e[o + 1] = up; e[o + 2] = cz * c.l; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = m === near ? 1 : c.h; e[o + 6] = 0; e[o + 7] = 0; e[o + 8] = -cz; e[o + 9] = 0; e[o + 10] = cx; e[o + 11] = 0; e[o + 12] = X; e[o + 13] = y + lift; e[o + 14] = Z; e[o + 15] = 1;
      const w = PAINT[Math.floor((c.s * 7.13) % PAINT.length)], l = .35 + .65 * this.land.sunAt(X, Z); m.instanceColor!.setXYZ(k, w[0] * l, w[1] * l, w[2] * l); if (m === near) near!.count++; else if (c.big) b++; else a++; }
    for (const [m, n] of [[this.small, a], [this.big, b], ...this.fine.map((m) => [m, m.count] as const)] as const) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = n > 0; }
  }
}
const COLUMNS = PHONE ? 9 : 18, PUFFS = 19;
const PAINT = [[.78, .78, .76], [.80, .80, .78], [.74, .75, .75], [.42, .43, .44], [.05, .05, .055], [.30, .31, .33], [.07, .12, .24], [.34, .05, .04], [.55, .50, .38]]; // most cars here are white
const n1 = (x: number) => { const h = (i: number) => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); }, i = Math.floor(x), f = x - i; return h(i) + (h(i + 1) - h(i)) * f * f * (3 - 2 * f); };
function crowd(g: THREE.BufferGeometry, m: THREE.Material, l: { m: THREE.Matrix4; c: number[] }[]) { const o = new THREE.InstancedMesh(g, m, l.length), c = new THREE.Color(); l.forEach((e, i) => { o.setMatrixAt(i, e.m); o.setColorAt(i, c.setRGB(e.c[0], e.c[1], e.c[2])); }); o.computeBoundingSphere(); return o; }
