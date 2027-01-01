import * as THREE from 'three';
import { canvas, rng, tex } from '../util';
import { MASTS, world } from './field';
import { Blades, type Flat } from './blades';
import { inAir } from './sky';
import { Kit, casts, shade, skin, type Skin } from './kit';
import { Things } from './things';
import { Moves, offRoad } from './moves';
import { fleet } from './fleet';
import { Green, type Tree } from './green';

/**
 * What stands on the field. Places and ground plans follow the satellite picture (10 m to the dot): the long red roof by the
 * apron, the white sunshade, the arched shelters, the parking places in the east. Heights, looks and uses are judgement.
 */
const white: Skin = { c: 0xcfc9ba }, grey: Skin = { c: 0x85878a }, dark: Skin = { c: 0x33383c }, steel: Skin = { c: 0x8b9194, k: 'steel' }, conc: Skin = { c: 0xa9a498, k: 'concrete' }, felt: Skin = { c: 0x4b4a48, k: 'felt' }, pipe: Skin = { c: 0xa9a9a4 }, glass: Skin = { c: 0, k: 'glass' };
const red: Skin = { c: 0x8d3a30, k: 'sheet' }, blue: Skin = { c: 0x466a86, k: 'sheet' }, zinc: Skin = { c: 0x9aa0a1, k: 'sheet' }, green: Skin = { c: 0x50684f, k: 'sheet' }, slate: Skin = { c: 0x8c8b87, k: 'sheet' };
const r = rng(77), pick = <T>(a: T[]) => a[Math.floor(r() * a.length)];

interface House { w: number; d: number; n: number; wall?: number; brick?: boolean; roof?: Skin; flat?: boolean; door?: number; storey?: number }
/** Ground plans of all houses and halls: u, v, turn, width, depth. */
const FOOT: [number, number, number, number, number][] = [];
/** Plastered or brick house of n floors; its front looks towards the runway (+z), before turning. */
function house(k: Kit, u: number, v: number, yaw: number, o: House) {
  const st = o.storey ?? 3.2, h = o.n * st + .55, { w, d } = o, wall: Skin = { c: o.wall ?? 0xcfc8b6, k: o.brick ? 'brick' : 'wall', a: 3.1, b: st }, roof = o.roof ?? slate; FOOT.push([u, v, yaw, w, d]);
  k.at(u, v, yaw, () => {
    k.box(0, 0, 0, w, h, d, wall, felt);
    if (o.flat) { for (const s of [1, -1]) { k.box(0, h, s * (d / 2 - .1), w + .5, .55, .35, pipe); k.box(s * (w / 2 - .1), h, 0, .35, .55, d - .3, pipe); } for (let i = 0; i < w / 14; i++) { const x = -w / 2 + 6 + i * 14 + r() * 3; k.box(x, h, r() * 3 - 1.5, 1.1, 1.3, .8, { c: 0xa89f8c, k: 'brick' }, grey); } k.box(w * .28, h, 0, 3.2, 2.2, 2.6, wall, felt); }
    else { const rise = Math.max(1.6, d * .2); k.gable(w, d, h, rise, roof, { c: o.wall ?? 0xcfc8b6 }); for (let i = 0; i < w / 18; i++) { const x = -w / 2 + 7 + i * 18 + r() * 4, z = (r() - .5) * 2; k.box(x, h + rise * .55, z, .9, rise * .45 + 1.1, .75, { c: 0x8f6250, k: 'brick' }, grey); k.box(x, h + rise + 1.1, z, 1.15, .1, 1, grey); } }
    // entrance: steps, a slab over it, a door with glass
    const e = o.door ?? 0, z = d / 2; k.box(e, 0, z + 1.1, 3.6, .3, 2.2, conc); k.box(e, 0, z + 2.5, 3.6, .15, .6, conc); k.box(e, 2.75, z + 1, 3.8, .2, 2.2, grey); for (const s of [-1, 1]) k.bar([e + s * 1.7, .3, z + 1.9], [e + s * 1.7, 2.75, z + 1.9], .07, steel); k.box(e, .3, z + .06, 2, 2.35, .16, { c: 0x6a4630, k: 'entry' }, grey); k.box(e, 2.95, z + .25, 1.1, .35, .3, dark);
    // rain pipes, cold-air machines, a dish, a path of slabs along the wall
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.bar([sx * (w / 2 - .35), .2, sz * (d / 2 + .12)], [sx * (w / 2 - .35), h, sz * (d / 2 + .12)], .07, pipe);
    for (let i = 0; i < w / 5; i++) { const x = (r() - .5) * (w - 4), s = r() < .6 ? 1 : -1, y = Math.floor(r() * o.n) * st + .35; if (Math.abs(x - e) < 3 && s > 0 && y < 2) continue; k.box(x, y + .1, s * (d / 2 + .25), .85, .58, .34, { c: 0xcfd0ca, k: 'cooler' }, { c: 0xb9bab4 }, true); } if (r() < .7) { const x = (r() - .5) * w * .7; k.drum([x, h - .4, d / 2 + .4], [x + .1, h - .32, d / 2 + .55], .45, pipe, 12); }
    k.only(w + (o.flat ? 0 : .6), h + (o.flat ? .4 : d * .06), d); // not of steps and pipes
  });
}
/** Steel hall with a low gable roof and big sliding doors on its front. */
function hall(k: Kit, u: number, v: number, yaw: number, w: number, d: number, h: number, roof: Skin, wall: Skin, doors: number, rise = d * .12) {
  FOOT.push([u, v, yaw, w, d]);
  k.at(u, v, yaw, () => {
    k.box(0, 0, 0, w, 1.1, d, conc); const a = w / 2, b = d / 2; for (const s of [1, -1]) { k.quad([-s * a, 1.1, s * b], [s * a, 1.1, s * b], [s * a, h, s * b], [-s * a, h, s * b], wall); k.quad([s * a, 1.1, s * b], [s * a, 1.1, -s * b], [s * a, h, -s * b], [s * a, h, s * b], wall); }
    k.gable(w, d, h, rise, roof, wall, .6); const dw = w / doors, dh = h - 1.4;
    for (let i = 0; i < doors; i++) { const x = -a + (i + .5) * dw, l = Math.min(dw * .72, 14); for (const s of [-1, 1]) k.box(x + s * l / 4, .12, b + .32 + (s > 0 ? .14 : 0), l / 2 + .1, dh, .14, { c: 0x6c7a80, k: 'door' }); k.box(x, dh + .1, b + .45, l * 1.35, .35, .5, dark); k.box(x, 0, b + .6, l * 1.3, .05, .5, steel); k.box(x + l / 4, .15, b + .56, .9, 2, .08, { c: 0x4d575c }); k.bar([x, h - .5, b + .2], [x, h - .5, b + 1], .05, steel); k.box(x, h - .8, b + 1.1, .5, .2, .4, dark); }
    for (const s of [1, -1]) { for (let x = -a + 3; x < a - 2; x += 6) k.box(x + 1.5, h - 1.5, s * (b + .05), 3.2, .95, .12, glass); for (const q of [-1, 1]) k.bar([q * (a - .3), .2, s * (b + .15)], [q * (a - .3), h, s * (b + .15)], .08, pipe); } for (let x = -a + 5; x < a; x += 10) { k.drum([x, h + rise - .05, 0], [x, h + rise + .7, 0], .35, steel, 10); k.drum([x, h + rise + .7, 0], [x, h + rise + .95, 0], .55, steel, 10, .1); }
  });
}
/** Arched concrete shelter; its doors look along +z before turning. */
function shelter(k: Kit, u: number, v: number, yaw: number, open: boolean, tone: number) {
  const R = 9.2, L = 27, n = 18, s: Skin = { c: tone, k: 'concrete' }, f = L / 2; k.at(u, v, yaw, () => {
    const q = (i: number, rr: number): [number, number] => { const a = i / n * Math.PI; return [Math.cos(a) * rr, Math.sin(a) * rr * .86]; };
    for (let i = 0; i < n; i++) { const [a, b] = q(i, R), [c, d] = q(i + 1, R); k.quad([a, b, f], [a, b, -f], [c, d, -f], [c, d, f], s, [0, i * 1.5]); }
    for (let x = -f + 1.5; x < f; x += 3.4) for (let i = 0; i < n; i++) { const [a, b] = q(i, R + .28), [c, d] = q(i + 1, R + .28), [a0, b0] = q(i, R), [c0, d0] = q(i + 1, R); k.quad([a, b, x + .35], [a, b, x - .35], [c, d, x - .35], [c, d, x + .35], s); k.quad([a0, b0, x + .35], [a, b, x + .35], [c, d, x + .35], [c0, d0, x + .35], s); k.quad([a, b, x - .35], [a0, b0, x - .35], [c0, d0, x - .35], [c, d, x - .35], s); }
    const face: Skin = { c: 0xa08d80, k: 'concrete' }; // front wall round the doorway, 13 by 5.4 m
    const X = 6.5, Y = 5.4, front = (z: number, sg: number, hole: boolean) => { for (let i = 0; i < n; i++) { const [a, b] = q(i, R + .5), [c, d] = q(i + 1, R + .5); const A_ = hole ? [Math.max(-X, Math.min(X, a)), Math.abs(a) > X ? Math.min(b, Y) * 0 + Math.min(Y, b) : Y] : [0, 0], B_ = hole ? [Math.max(-X, Math.min(X, c)), Math.abs(c) > X ? Math.min(Y, d) : Y] : [0, 0]; if (sg > 0) k.quad([a, b, z], [c, d, z], [B_[0], B_[1], z], [A_[0], A_[1], z], face); else k.quad([c, d, z], [a, b, z], [A_[0], A_[1], z], [B_[0], B_[1], z], face); } };
    front(f + .8, 1, true); front(-f - .1, -1, false); for (let i = 0; i < n; i++) { const [a, b] = q(i, R + .5), [c, d] = q(i + 1, R + .5); k.quad([a, b, f + .8], [a, b, f], [c, d, f], [c, d, f + .8], face); k.quad([c * .98, d * .98, f], [a * .98, b * .98, f], [a, b, f], [c, d, f], face); }
    for (const g of [-1, 1]) { k.box(g * (X + 3.1), 0, f + 1.2, 6.4, .25, 2.2, conc); k.box(g * (X + .2), 0, f + 1, .5, Y + .5, .5, conc); } if (open) for (const g of [-1, 1]) k.box(g * X * 2.05, 0, f + 1.1, .4, Y, .5, conc); k.box(0, Y, f + 1.1, X * (open ? 4.2 : 2.25), .5, .7, { c: 0x6a6660, k: 'steel' });
    const leaf: Skin = { c: 0x66706a, k: 'door' }; if (open) { k.box(-X * 1.5 - .2, .1, f + 1.15, X + .2, Y - .05, .35, leaf); k.box(X * 1.5 + .2, .1, f + 1.15, X + .2, Y - .05, .35, leaf); k.quad([-X, .02, f - 9], [X, .02, f - 9], [X, Y, f - 9], [-X, Y, f - 9], { c: 0x0c0d0e }); for (const g of [-1, 1]) k.quad([g * X, 0, f + (g > 0 ? -9 : .8)].map(Number) as [number, number, number], [g * X, 0, f + (g > 0 ? .8 : -9)], [g * X, Y, f + (g > 0 ? .8 : -9)], [g * X, Y, f + (g > 0 ? -9 : .8)], { c: 0x2a2826 }); k.quad([-X, Y, f - 9], [X, Y, f - 9], [X, Y, f + .8], [-X, Y, f + .8], { c: 0x1a1918 }); k.quad([-X, .05, f + .8], [X, .05, f + .8], [X, .05, f - 9], [-X, .05, f - 9], { c: 0x35332f }); }
    else for (const g of [-1, 1]) k.box(g * X / 2, .1, f + 1.15, X + .05, Y - .05, .35, leaf);
    // blast wall behind, vents on the back, a lamp over the doors
    k.box(0, 0, -f - 4.2, 11, 3.2, .6, conc); for (const g of [-3, 3]) k.box(g, 1, -f - .2, 2.2, 1.6, .4, dark); k.box(0, Y + .8, f + 1, .7, .3, .5, dark); for (const g of [-1, 1]) k.box(g * 8.2, 0, f + 2.6, .5, 1.2, .5, { c: 0xb3211a });
  });
}
/** Bank of earth of height h along the points, 2 m wide on top. */
function bank(k: Kit, pts: [number, number][], h: number, tone = 0x6f6a46) {
  const o = 1 + h * 1.35, ring = Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < .1; let way: [number, number][] = [];
  for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i], L = Math.hypot(c - a, d - b), n = Math.max(1, Math.round(L / 5)); for (let q = 0; q < n; q++) way.push([a + (c - a) * q / n, b + (d - b) * q / n]); k.at((a + c) / 2, (b + d) / 2, Math.atan2(d - b, c - a), () => k.hullOf([[2.5 - L / 2, h], [L / 2 - 2.5, h], [-L / 2, 0, o * .8], [L / 2, 0, o * .8], [-L / 2, 0, -o * .8], [L / 2, 0, -o * .8]])); } if (!ring) way.push(pts[pts.length - 1]);
  for (let q = 0; q < 2; q++) way = way.map((p, i) => { const a = ring ? way[(i + way.length - 1) % way.length] : way[i - 1], b = ring ? way[(i + 1) % way.length] : way[i + 1]; return a && b ? [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4] : p; }); // no heap of earth has a sharp corner
  // one rounded back along the way, sagging and bulging as rain and years have left it
  const wob = (i: number, n: number) => { const x = Math.sin(i * 12.9898 + n * 78.233 + pts[0][0]) * 43758.5453; return x - Math.floor(x); }, e: Skin = { c: tone, k: 'earth', a: 1, b: h }, N = way.length, rows = way.map((p, i) => { const a = ring ? way[(i + N - 1) % N] : way[Math.max(0, i - 1)], b = ring ? way[(i + 1) % N] : way[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, end = ring ? 1 : Math.min(1, .05 + Math.min(i, N - 1 - i) * .95), y = h * (.86 + .22 * wob(i, 1)) * end;
    return ([[-1, -.06], [-.74, .22], [-.46, .68], [-.2, .96], [.06, 1], [.24, .94], [.5, .64], [.76, .2], [1, -.06]] as const).map(([x, t], q): [number, number, number] => { const w = x * o * (.93 + .16 * wob(i, q + 2)); return [p[0] + nx * w, t * y * (.94 + .12 * wob(i, q + 20)), -(p[1] + ny * w)]; }); });
  k.at(0, 0, 0, () => { const first = k.corners; for (let i = 0; i < (ring ? N : N - 1); i++) { const a = rows[i], b = rows[(i + 1) % N]; for (let q = 0; q < 8; q++) k.quad(a[q], b[q], b[q + 1], a[q + 1], e); } k.smooth(first); k.still(); });
}
/** Fence of concrete slabs with wire on top. */
function fence(k: Kit, pts: [number, number][]) { const s: Skin = { c: 0xb0aca1, k: 'fence' }, wire: Skin = { c: 0x4d4741, k: 'steel' }, post: Skin = { c: 0x958f83, k: 'concrete' }; for (let i = 1; i < pts.length; i++) { const [a, b] = pts[i - 1], [c, d] = pts[i], L = Math.hypot(c - a, d - b), yaw = Math.atan2(d - b, c - a); k.at((a + c) / 2, (b + d) / 2, yaw, () => { k.box(0, 0, 0, L, 2.5, .16, s, grey); for (let x = -L / 2; x <= L / 2; x += 5) { k.box(x, 0, 0, .22, 2.6, .3, post); k.bar([x, 2.5, 0], [x, 3, .3], .03, steel); } for (const q of [.5, .75, 1]) k.bar([-L / 2, 2.5 + .5 * q, .3 * q], [L / 2, 2.5 + .5 * q, .3 * q], .006, wire, 3); }); } }
function mast(k: Kit, u: number, v: number, h: number, yaw: number) { k.at(u, v, yaw, () => {
  const rod = (a: [number, number, number], b: [number, number, number], r = .02) => k.bar(a, b, r, steel, 3), glass_: Skin = { c: 0xdfe2dc, k: 'paint' }, shell: Skin = { c: 0x4a4e4f, k: 'paint' };
  k.box(0, 0, 0, 1.3, .5, 1.3, conc); k.drum([0, .5, 0], [0, .56, 0], .42, steel, 12); for (let i = 0; i < 6; i++) { const a = i * 1.047; k.bar([Math.cos(a) * .35, .56, Math.sin(a) * .35], [Math.cos(a) * .35, .64, Math.sin(a) * .35], .025, { c: 0x5a4636, k: 'steel' }, 5); }
  // the post comes in three lengths, each pushed over the one below
  k.bar([0, .56, 0], [0, h * .4, 0], .27, steel, 12, .225); k.bar([0, h * .39, 0], [0, h * .72, 0], .215, steel, 12, .175); k.bar([0, h * .71, 0], [0, h, 0], .165, steel, 12, .13); k.box(0, .9, .3, .35, .6, .2, { c: 0x6c7a80, k: 'paint' }); k.bar([.1, .5, .34], [.1, .9, .34], .025, dark, 5);
  k.box(0, h, 0, 3.6, .1, 1.5, steel, steel, true); for (const z of [-.75, .75]) { for (const y of [.5, 1]) rod([-1.8, h + y, z], [1.8, h + y, z], .022); for (const x of [-1.8, 0, 1.8]) rod([x, h, z], [x, h + 1, z], .025); } for (const x of [-1.8, 1.8]) for (const y of [.5, 1]) rod([x, h + y, -.75], [x, h + y, .75], .022); for (const s of [-1, 1]) rod([0, h - 1.1, 0], [s * 1.5, h, 0], .035);
  for (let i = 0; i < 5; i++) { const x = -1.44 + i * .72, y = h + .5, z = .92, t = .42 + (i % 2) * .1; rod([x - .28, h + .1, .75], [x - .28, y, z - .1]); rod([x + .28, h + .1, .75], [x + .28, y, z - .1]); k.drum([x, y + .12, z - .3], [x, y - t * .1, z - .02], .13, shell, 10, .27); k.drum([x, y - t * .1, z - .02], [x, y - t * .25, z + .1], .28, shell, 12, .28, glass_); }
  // the ladder, with hoops round whoever climbs
  for (const s of [-.2, .2]) rod([s, 2.4, -.42], [s, h + 1, -.34], .02); for (let y = 2.6; y < h; y += .6) rod([-.2, y, -.42 + .08 * y / h], [.2, y, -.42 + .08 * y / h], .013); for (let y = 3; y < h; y += 1.8) { const z = -.42 + .08 * y / h; rod([-.2, y, z], [-.36, y, z - .4], .014); rod([-.36, y, z - .4], [0, y, z - .68], .014); rod([0, y, z - .68], [.36, y, z - .4], .014); rod([.36, y, z - .4], [.2, y, z], .014); rod([.14, y, z], [.1, y, -.1], .018); } rod([0, 3, -1.1], [0, h, -1.02], .014);
  k.only(.4, h, .4); }); }

export class Site {
  group = new THREE.Group(); private spin: THREE.Object3D | null = null; private flag: THREE.Mesh | null = null; private beacon: THREE.Sprite[] = [];
  constructor(glow: THREE.Texture) {
    const W = new Kit(), M = new Kit(), E = new Kit(), T = Math.PI;
    // ---- west: the apron, its hall with the red roof, the squadron, the garrison behind
    hall(W, -992, 381, 0, 92, 25, 9, red, { c: 0xa9aca8, k: 'sheet' }, 4, 3.2); hall(W, -838, 384, 0, 26, 20, 6.4, red, { c: 0xb4b2a8, k: 'sheet' }, 1, 2.4);
    house(W, -796, 424, 0, { w: 46, d: 13, n: 2, roof: slate, door: -8, wall: 0xd2cab4 }); house(W, -742, 470, .1, { w: 32, d: 12, n: 1, roof: blue, storey: 3.8, wall: 0xc8c6bd }); house(W, -1043, 424, 0, { w: 24, d: 13, n: 1, flat: true, storey: 4, wall: 0xdcd8cc });
    house(W, -986, 440, 0, { w: 48, d: 13, n: 2, roof: green, door: 6, wall: 0xc2b48f }); house(W, -900, 448, 0, { w: 54, d: 12.5, n: 3, flat: true, wall: 0xc9c5ba, door: -4 });
    hall(W, -1396, 166, T, 78, 30, 9.5, red, zinc, 3, 3.6);
    for (const [u, v, w, n, c] of [[-1392, 556, 46, 2, 0xc7bfa8], [-1330, 566, 40, 2, 0xb9a888], [-1268, 590, 42, 3, 0xcac5b8], [-1375, 620, 50, 3, 0xbfb6a0], [-1310, 640, 46, 2, 0xd0cab8], [-1236, 654, 36, 2, 0xb7ab91], [-1352, 462, 52, 1, 0xc9c3b4], [-1440, 480, 40, 1, 0xb8b2a2]] as const) house(W, u, v, .24, { w, d: 12.5, n, wall: c, roof: pick([slate, slate, green, red, zinc]), flat: n === 3, brick: r() < .3, door: (r() - .5) * 12 });
    hall(W, -1290, 445, .1, 56, 18, 6.5, zinc, { c: 0x9fa6a0, k: 'sheet' }, 3, 2.4); hall(W, -700, 463, .12, 42, 20, 6, blue, { c: 0xb8bcb8, k: 'sheet' }, 2, 2.4);
    for (const [u, v, q] of [[-855, 690, 8.5], [-818, 676, 8.5], [-850, 648, 6.5], [-822, 642, 6.5]]) W.at(u, v, 0, () => { const s: Skin = { c: 0xc4c4bb, k: 'plate' }, N = 32, on = (a: number, e: number, y: number): [number, number, number] => [Math.cos(a) * e, y, Math.sin(a) * e]; W.box(0, 0, 0, q * 1.5, .25, q * 1.5, conc); W.bar([0, 0, 0], [0, .3, 0], q + .35, conc, N); W.bar([0, .3, 0], [0, 7.5, 0], q, s, N); W.drum([0, 7.5, 0], [0, 8.4, 0], q, s, N, .5); for (const y of [2.7, 5.1, 7.4]) W.bar([0, y, 0], [0, y + .1, 0], q + .06, s, N); W.drum([q * .5, 7.9, 0], [q * .5, 8.5, 0], .4, steel, 10); W.drum([0, 8.3, 0], [0, 9, 0], .18, steel, 8); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832, b = (i + 1) / 24 * 6.2832; W.bar(on(a, q - .1, 7.5), on(a, q - .1, 8.55), .025, steel); for (const y of [8.05, 8.55]) W.bar(on(a, q - .1, y), on(b, q - .1, y), .02, steel, 3); } for (let i = 0; i < 26; i++) { const a = .3 + i * .9 / q * .62, y = .3 + i * .277, b = .3 + (i + 1) * .9 / q * .62; W.bar(on(a, q, y), on(a, q + .8, y), .06, steel); W.bar(on(a, q + .8, y), on(b, q + .8, y + .277), .04, steel); W.bar(on(a, q + .8, y + 1), on(b, q + .8, y + 1.277), .022, steel, 3); if (i % 3 === 0) W.bar(on(a, q + .8, y), on(a, q + .8, y + 1), .022, steel, 3); } W.bar([0, 1, q], [0, 1, q + 6], .14, pipe); });
    bank(W, [[-880, 620], [-796, 620], [-796, 712], [-880, 712], [-880, 620]], 1.5, 0x7d7452); hall(W, -934, 586, .2, 30, 14, 5, zinc, white, 1); house(W, -890, 594, .2, { w: 22, d: 10, n: 1, flat: true });
    fence(W, [[-1235, 470], [-1214, 475.3]]); fence(W, [[-1198, 479.4], [-1085, 508], [-905, 553], [-770, 588]]); fence(W, [[-640, 618], [-400, 682], [-180, 742]]);
    for (const m of MASTS) mast(W, ...m);
    for (let i = 0; i < 9; i++) W.at(-1230 + i * 62, 455 + i * 15.5, 0, () => { W.bar([0, 0, 0], [0, 8.5, 0], .12, conc, 6, .08); W.bar([-.9, 8, 0], [.9, 8, 0], .05, steel); }); // poles along the road
    W.at(-772, 409, 0, () => { W.bar([0, 0, 0], [0, 11, 0], .07, white, 8, .04); W.box(0, 0, 0, 1.4, .3, 1.4, conc); W.drum([0, 11, 0], [0, 11.12, 0], .09, { c: 0xc9a227, k: 'steel' }, 8); });
    // ---- middle: tower, radar, the white sunshade over the flight line
    const tu = 25, tv = 236;
    M.at(tu, tv, 0, () => { const w: Skin = { c: 0xd3ccba, k: 'wall', a: 2.6, b: 3.4 }; M.box(0, 0, 0, 8, 17.5, 8, w, grey); M.box(-4.4, 0, 0, 1.2, 17, 2.6, { c: 0xa89f8c }); M.box(0, 17.5, 0, 11, .45, 11, conc, grey, true); for (let i = 0; i < 4; i++) { const s = Math.sin(i * T / 2), c = Math.cos(i * T / 2), at = (x: number, y: number, z: number): [number, number, number] => [x * c + z * s, y, -x * s + z * c]; for (let x = -5.4; x <= 5.5; x += 1.8) M.bar(at(x, 17.95, 5.4), at(x, 19, 5.4), .03, steel); for (const y of [18.5, 19]) M.bar(at(-5.4, y, 5.4), at(5.4, y, 5.4), .03, steel); } });
    M.at(tu, tv, 0, () => { const n = 8, at = (i: number, q: number, y: number): [number, number, number] => { const a = -(i + .5) / n * 2 * T; return [Math.cos(a) * q, y, Math.sin(a) * q]; }; for (let i = 0; i < n; i++) { M.quad(at(i + 1, 4.3, 17.9), at(i, 4.3, 17.9), at(i, 4.3, 18.9), at(i + 1, 4.3, 18.9), white); M.quad(at(i + 1, 4.3, 18.9), at(i, 4.3, 18.9), at(i, 4.95, 21.3), at(i + 1, 4.95, 21.3), glass); M.quad(at(i + 1, 5.6, 21.3), at(i, 5.6, 21.3), at(i, 5.6, 21.8), at(i + 1, 5.6, 21.8), white); M.quad(at(i, 5.6, 21.3), at(i + 1, 5.6, 21.3), at(i + 1, 3, 21.3), at(i, 3, 21.3), grey); } M.drum([0, 21.79, 0], [0, 22, 0], 5.5, grey, 16); M.bar([1.5, 22, 0], [1.5, 29, 0], .06, steel); M.bar([-1.5, 22, 1], [-1.5, 26, 1], .04, steel); M.bar([-2, 22, -1.5], [-2, 27.5, -1.5], .035, steel); M.box(0, 22, -2, 1.4, .9, 1.1, pipe); });
    house(M, tu + 19, tv + 3, 0, { w: 26, d: 11, n: 1, flat: true, storey: 3.8, wall: 0xcdc6b5 }); house(M, tu - 16, tv + 6, 0, { w: 14, d: 9, n: 1, roof: slate, wall: 0xc2bba8 });
    for (const q of [0, 1, 2]) M.at(10 + q * 9, 340 + q * 6, .2, () => { M.box(0, .4, 0, 6, 2.5, 2.4, { c: 0x55604a, k: 'sheet' }, { c: 0x4c5643 }); for (const x of [-2, 2]) M.bar([x, .45, -1.25], [x, .45, 1.25], .45, dark, 10); });
    M.at(12, 168, 0, () => { M.box(0, 0, 0, 7, 3.2, 5, { c: 0xc24a2a }, white); for (let i = 0; i < 4; i++) { const x = i < 2 ? -2.4 : 2.4, z = i % 2 ? -1.8 : 1.8; M.bar([x, 3.2, z], [x * .5, 8, z * .5], .09, steel); } M.box(0, 8, 0, 3, .15, 2.4, steel); M.box(-6, 0, 2, 3, 2.4, 2.4, { c: 0x55604a, k: 'sheet' }, grey); });
    const ang = Math.atan2(113, 302); for (let s = 0; s < 3; s++) { const c = -161 + 54 + s * 107, cu = -61 + Math.cos(ang) * c, cv = 611 + Math.sin(ang) * c, L = 104, D = 38, n = 10; M.at(cu, cv, ang, () => { const cloth: Skin = { c: 0xe6e5de, k: 'cloth' }, under: Skin = { c: 0xc9c7bd, k: 'cloth', a: .55 }, y = (i: number) => 6.2 + 4.6 * (1 - ((i / n) * 2 - 1) ** 2), z = (i: number) => D / 2 - i / n * D; for (let i = 0; i < n; i++) { M.quad([-L / 2, y(i), z(i)], [L / 2, y(i), z(i)], [L / 2, y(i + 1), z(i + 1)], [-L / 2, y(i + 1), z(i + 1)], cloth, [0, i * 4]); M.quad([L / 2, y(i) - .15, z(i)], [-L / 2, y(i) - .15, z(i)], [-L / 2, y(i + 1) - .15, z(i + 1)], [L / 2, y(i + 1) - .15, z(i + 1)], under); }
      for (let x = -L / 2; x <= L / 2 + .1; x += L / 8) { for (const q of [-1, 1]) { M.box(x, 0, q * (D / 2 - .4), .7, .6, .7, conc); M.bar([x, .5, q * (D / 2 - .4)], [x, 6.3, q * (D / 2 - .4)], .17, steel, 6); } for (let i = 0; i < n; i++) { M.bar([x, y(i) - .2, z(i)], [x, y(i + 1) - .2, z(i + 1)], .09, steel); const b = (j: number) => 5.4 + 3.6 * (1 - ((j / n) * 2 - 1) ** 2); M.bar([x, b(i), z(i)], [x, b(i + 1), z(i + 1)], .07, steel); M.bar([x, y(i) - .2, z(i)], [x, b(i + 1), z(i + 1)], .05, steel); } } for (const q of [-1, 1]) M.bar([-L / 2, 6.1, q * (D / 2 - .1)], [L / 2, 6.1, q * (D / 2 - .1)], .12, steel); }); }
    // ---- shelters on both sides of their taxiway
    const way = -27 * T / 180, tones = [0xa98a7c, 0x9d8f80, 0xa68f78, 0xb0958a]; for (const [i, [u, v, side]] of ([[228, 665, 1], [262, 655, 1], [303, 627, 1], [553, 478, 1], [590, 458, 1], [624, 435, 1], [166, 585, 0], [203, 566, 0], [284, 521, 0], [318, 506, 0], [360, 475, 0], [398, 450, 0], [430, 437, 0], [466, 415, 0]] as const).entries()) shelter(E, u, v, side ? way : way + T, i === 3 || i === 9 || i === 6, tones[i % 4]);
    // ---- parking places between banks in the east, the store behind its walls of earth
    for (const u of [765, 888, 1012, 1140]) for (const s of [1, -1]) { const v = 345, a = v + s * 34, b = v + s * 74, w = 21; bank(E, [[u - w, a], [u - w, b], [u + w, b], [u + w, a]], 2.8); }
    bank(E, [[778, 542], [925, 542], [925, 682], [778, 682], [778, 560]], 3.4); for (const [u, v] of [[820, 585], [880, 590], [818, 640], [882, 642]]) hall(E, u, v, .05, 34, 12, 4.6, slate, { c: 0xb0a890, k: 'concrete' }, 1, 1.8); hall(E, 1392, 462, .62, 34, 26, 7, zinc, { c: 0x8fa3b0, k: 'sheet' }, 1);
    house(E, 1262, 200, T / 2, { w: 20, d: 9, n: 1, roof: slate }); fence(E, [[700, 505], [760, 470], [1230, 455]]);
    const m = skin(), s = shade(); for (const k of [W, M, E]) { const o = k.build(m, s); this.halls.push(o); this.group.add(o); } const th = this.things = new Things(m, s); this.group.add(th.group); this.moves = new Moves(m, s, glow); this.group.add(this.moves.group, this.green.group, fleet.group); this.dark = shade(.5); this.faces = W.faces + M.faces + E.faces + th.faces;
    // radar that turns
    const R = new Kit(); R.at(0, 0, 0, () => { const c: Skin = { c: 0xb9bdb8, k: 'steel' }; for (let i = 0; i < 9; i++) { const x = -4 + i, z = .9 - x * x * .055; R.bar([x, -1, z - .5], [x, 0, z], .05, c); R.bar([x, 0, z], [x, 1.3, z - .5], .05, c); } for (const [y, o] of [[-1, -.5], [-.5, -.2], [0, 0], [.45, -.13], [.9, -.3], [1.3, -.5]]) for (let i = 0; i < 8; i++) { const x = -4 + i, x1 = x + 1; R.bar([x, y, .9 - x * x * .055 + o], [x1, y, .9 - x1 * x1 * .055 + o], .035, c); } R.bar([0, -1.6, 0], [0, 0, .8], .12, c); R.bar([0, -1, .5], [0, -.6, -2.2], .06, c); R.box(0, -.8, -2.3, .5, .4, .4, dark, dark, true); R.still(); }); const q = R.build(m, s); q.position.set(12, 9.8, -168); this.spin = q; this.group.add(q);
    this.hoist(); const lamp = (x: number, y: number, z: number) => { const o = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(1.6, .12, .05), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, sizeAttenuation: false })); o.scale.setScalar(.006); o.position.set(x, y, z); this.group.add(o); this.beacon.push(o); }; lamp(tu + 1.5, 29.2, -tv);
  }
  moves!: Moves; private green = new Green(); private blades = new Blades(); private dark!: THREE.Material;
  /** Trees in rows along the roads and round the houses, never on a road or in a wall. */
  async grow(flats: Flat[]) {
    const q = rng(41), l: Tree[] = [], r1 = (u: number) => 446 + .25 * (u + 1230), free = (u: number, v: number, k: number) => offRoad(u, v) > 2.2 && v > 400 && !(u > -990 && u < -768 && v < 432) && FOOT.every(([a, b, y, w, d]) => { const x = u - a, z = v - b, c = Math.cos(y), s = Math.sin(y), e = k === 1 ? 4.6 : 2.6; return Math.abs(x * c + z * s) > w / 2 + e || Math.abs(z * c - x * s) > d / 2 + e; }) && l.every((t) => Math.hypot(t[0] - u, t[1] - v) > (k === 1 || t[2] === 1 ? 6.5 : 3)), add = (u: number, v: number, k: number, z = 1) => { if (q() > .07 && free(u, v, k)) l.push([u + q() * .6, v + q() * .6, k, z]); };
    for (let u = -1222; u < -655; u += 5.2) add(u, r1(u) + 12, 0); for (let u = -1222; u < -655; u += 11) add(u, r1(u) - 7.5, 1, .9); // along the fence and across the road from it
    for (let u = -1440; u < -1210; u += 10) { add(u, 528.5 + .25 * (u + 1392), 1); add(u, 595 + .25 * (u + 1392), 1, .85); } for (let v = 384; v < 470; v += 5) { add(-1106.5, v, 0, .9); add(-1093.5, v, 0, .9); } for (let v = 420; v < 560; v += 7) add(-759.5, v, 2); for (let v = 500; v < 600; v += 6) add(-1448, v, 0);
    for (const [a, b, y, w, d] of FOOT) { if (a < -1460 || a > -690 || b < 410) continue; const c = Math.cos(y), s = Math.sin(y); for (let x = -w / 2 + 2; x < w / 2; x += 8.5) for (const e of [-1, 1]) { const z = e * (d / 2 + (e > 0 ? 6.2 : 7)); add(a + x * c - z * s, b + x * s + z * c, q() < .45 ? 2 : 1, .6 + q() * .3); } }
    await this.green.plant(l);
    this.group.add(this.blades.make(await tex('land/near.webp', { srgb: true }), world, flats, FOOT, l.map((t) => [t[0], t[1], t[2], t[3] ?? 1] as const)));
  }
  faces = 0; private halls: THREE.Object3D[] = []; things!: Things; private local = new THREE.Vector3();
  /** The flag of Uzbekistan by the squadron's door. */
  private hoist() {
    const [c, d] = canvas(256, 128), f = (k: string, y: number, h: number) => { d.fillStyle = k; d.fillRect(0, y, 256, h); }; f('#0099b5', 0, 41); f('#ce1126', 41, 3); f('#fff', 44, 40); f('#ce1126', 84, 3); f('#1eb53a', 87, 41); d.fillStyle = '#fff'; d.beginPath(); d.arc(36, 20, 14, 0, 7); d.fill(); d.fillStyle = '#0099b5'; d.beginPath(); d.arc(41, 20, 13.2, 0, 7); d.fill(); d.fillStyle = '#fff'; for (let j = 0; j < 3; j++) for (let i = 2 - j; i < 5; i++) { const x = 60 + i * 9.5, y = 10 + j * 10; d.beginPath(); for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, q = k % 2 ? 1.5 : 3.8; d.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } d.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const u = { time: { value: 0 } }, g = new THREE.PlaneGeometry(3, 1.5, 18, 6).translate(1.5, 0, 0), m = new THREE.Mesh(g, inAir(new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .8 }), (s) => { s.uniforms.time = u.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float a_ = position.x / 3., w_ = sin(position.x * 2.6 - time * 4.2 + position.y * .6) * .2 * a_ + sin(position.x * 5.1 - time * 6.7) * .06 * a_; transformed.z += w_; transformed.y -= a_ * a_ * .35; transformed.x *= .94;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(-(cos(position.x * 2.6 - time * 4.2 + position.y * .6) * .52 * position.x / 3.), 0., 1.));'); }, 'flag'));
    m.position.set(-772, 10.1, -409); m.rotation.y = .5; m.userData.time = u.time; this.flag = m; this.group.add(m);
  }
  update(t: number, eye: THREE.Vector3, cam?: THREE.Camera) { const e = this.group.worldToLocal(this.local.copy(eye)); this.things.update(e); this.moves.update(t, e); fleet.update(e, cam); this.green.update(t, e); this.blades.update(t, e); for (const o of this.halls) casts(o, e); if (this.spin) this.spin.rotation.y = -t * .9; if (this.flag) (this.flag.userData.time as { value: number }).value = t; for (const b of this.beacon) b.visible = t % 1.6 < .8; }
}
