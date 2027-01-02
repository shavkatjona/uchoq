import type { Kit, Skin } from './kit';
type V3 = [number, number, number];
/**
 * The field's radar and the cabins on wheels: a hut for the instruments under a lattice tower, a generator, a fence, trailers.
 * Shaped after what such things commonly look like; no particular make is copied. Judgement, not measured.
 */
const steel: Skin = { c: 0x8b9194, k: 'steel' }, iron: Skin = { c: 0x3a3e40, k: 'paint' }, conc: Skin = { c: 0xa9a498, k: 'concrete' }, tyre: Skin = { c: 0x1d1d1c, k: 'tyre' }, pale: Skin = { c: 0xb9bab4, k: 'paint' }, glass: Skin = { c: 0, k: 'glass' }, zinc: Skin = { c: 0x9fa4a3, k: 'steel' };

/** A box whose long edges are cut off, as pressed sheet is: about x, standing on y, along x. */
function shellOf(k: Kit, x: number, y: number, w: number, h: number, d: number, side: Skin, top: Skin, cut = .16) {
  const a = x - w / 2, b = x + w / 2, z = d / 2, t = y + h, l: [number, number][] = [[y, z], [t - cut, z], [t - cut * .3, z - cut * .3], [t, z - cut], [t, -z + cut], [t - cut * .3, -z + cut * .3], [t - cut, -z], [y, -z]];
  for (let i = 0; i < 7; i++) { const [p, q] = l[i], [r, s] = l[i + 1], f = i > 0 && i < 6 ? top : side; k.quad([a, p, q], [b, p, q], [b, r, s], [a, r, s], f); }
  k.quad([a, y, z], [b, y, z], [b, y, -z], [a, y, -z], iron); for (const s of [-1, 1]) { const e = s < 0 ? a : b; if (s > 0) { k.quad([e, y, z], [e, y, -z], [e, t - cut, -z], [e, t - cut, z], side); k.quad([e, t - cut, z], [e, t - cut, -z], [e, t, -z + cut], [e, t, z - cut], side); } else { k.quad([e, y, -z], [e, y, z], [e, t - cut, z], [e, t - cut, -z], side); k.quad([e, t - cut, -z], [e, t - cut, z], [e, t, z - cut], [e, t, -z + cut], side); } }
}
const wheel = (k: Kit, x: number, z: number, s: number, r = .46) => { k.drum([x, r, z - s * .26], [x, r, z], r, tyre, 16); k.drum([x, r, z], [x, r, z + s * .012], r * .58, { c: 0x4d5646, k: 'paint' }, 12, r * .5); k.drum([x, r, z + s * .012], [x, r, z + s * .06], r * .17, iron, 8); };

/** Cabin on two axles: where people sit at screens, or spares lie. */
export function trailer(k: Kit, tone: number, kind: number) {
  const body: Skin = { c: tone, k: 'hide' }, rib: Skin = { c: tone, k: 'paint' }, w = 6, d = 2.35, y = .98, h = 2.15, z = d / 2;
  shellOf(k, 0, y, w, h, d, body, { c: tone, k: 'hide' }); for (const s of [-1, 1]) { k.box(0, y - .2, s * .55, w - .1, .2, .1, iron); for (const q of [.04, h - .28]) k.box(0, y + q, s * (z + .012), w, .06, .03, rib, rib, true); for (const x of [-w / 2 + .04, w / 2 - .04]) k.box(x, y, s * (z + .01), .08, h - .16, .035, rib); }
  for (const x of [-1.95, 1.95]) { k.bar([x, .46, -z + .2], [x, .46, z - .2], .06, iron, 6); for (const s of [-1, 1]) { wheel(k, x, s * (z - .03), s); k.box(x, .5, s * .55, 1, .07, .08, iron); k.box(x, .95, s * (z - .15), 1.15, .05, .32, iron, iron, true); k.box(x - .6, .72, s * (z - .15), .03, .26, .3, tyre); } }
  for (const x of [-2.75, 2.75]) for (const s of [-1, 1]) { k.bar([x, .06, s * .95], [x, y, s * .95], .04, steel, 6); k.box(x, 0, s * .95, .28, .06, .28, iron); }
  for (const s of [-1, 1]) k.bar([w / 2, .82, s * .5], [w / 2 + 1.35, .7, 0], .05, iron, 5); k.drum([w / 2 + 1.35, .7, -.02], [w / 2 + 1.35, .7, .03], .09, steel, 10); k.bar([w / 2 + 1.1, .02, .1], [w / 2 + 1.1, .75, .1], .03, steel, 5);
  // door with steps and a rail, windows behind flaps, air holes, a lamp, the box the cable goes into
  const e = kind ? 1.7 : -1.6, g = z + .03; k.box(e, y + .06, g, .82, 1.85, .05, { c: tone, k: 'paint' }); for (const q of [-.4, .4]) k.box(e + q, y + .06, g + .03, .035, 1.85, .02, iron); k.box(e + .29, y + .95, g + .05, .05, .2, .04, steel); for (const q of [.3, 1.5]) k.box(e - .42, y + q, g + .03, .1, .12, .04, steel);
  for (let i = 0; i < 3; i++) k.box(e, .24 + i * .27, z + .85 - i * .26, .8, .035, .24, steel, steel, true); for (const s of [-.4, .4]) k.bar([e + s, .02, z + 1.03], [e + s, y, z + .12], .022, steel, 5); k.bar([e + .42, .3, z + .95], [e + .42, 1.25, z + .95], .018, steel, 5); k.bar([e + .42, 1.25, z + .95], [e + .42, y + .95, z + .05], .018, steel, 5);
  for (const x of kind ? [-1.9, -.4] : [.2, 1.8]) { k.box(x, y + 1.02, g - .01, .74, .56, .035, iron); k.box(x, y + 1.07, g + .012, .64, .46, .03, glass); k.quad([x - .38, y + 1.44, g + .42], [x + .38, y + 1.44, g + .42], [x + .38, y + 1.63, g], [x - .38, y + 1.63, g], rib); k.quad([x + .38, y + 1.43, g + .42], [x - .38, y + 1.43, g + .42], [x - .38, y + 1.62, g], [x + .38, y + 1.62, g], iron); for (const s of [-.35, .35]) k.bar([x + s, y + 1.05, g], [x + s, y + 1.44, g + .4], .009, steel, 3); }
  for (const x of [-1.6, .9]) { k.box(x, y + 1.35, -g, .9, .5, .03, iron); for (let i = 0; i < 5; i++) k.box(x, y + 1.39 + i * .09, -g - .03, .84, .035, .05, rib, rib, true); } k.box(w / 2 + .17, y + .95, -.45, .34, .6, .85, { c: 0xc4c5bf, k: 'cooler' }, pale, true); k.box(w / 2 + .05, y + .5, .6, .1, .5, .4, pale);
  k.box(-w * .2, y + h, 0, .55, .16, .55, rib); k.bar([-w / 2 + .1, y + .2, -z + .2], [-w / 2 + .1, y + h + (kind ? 3.2 : 1.1), -z + .2], .018, steel, 5); k.only(w, y + h, d);
}
/** The hut under the radar, orange and white in squares as such huts are beside a runway, faded by sun and dust. */
export function station(k: Kit) {
  const w = 7, d = 3.2, y = .32, h = 2.75, z = d / 2, a = w / 2, tone = (i: number): Skin => i % 2 ? { c: 0xb5b0a2, k: 'hide' } : { c: 0x95583f, k: 'hide' }, seam: Skin = { c: 0x8f9290, k: 'steel' };
  for (const x of [-2.9, 0, 2.9]) for (const s of [-1, 1]) k.box(x, .12, s * 1.3, .5, .22, .5, conc); k.box(0, .2, 0, w, .14, d, iron, iron, true);
  const nx = 6, ny = 2, nz = 3; for (const s of [-1, 1]) { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x0 = s * (-a + i * w / nx), x1 = s * (-a + (i + 1) * w / nx), y0 = y + j * h / ny, y1 = y + (j + 1) * h / ny; k.quad([x0, y0, s * z], [x1, y0, s * z], [x1, y1, s * z], [x0, y1, s * z], tone(i + j)); } for (let i = 0; i < nz; i++) for (let j = 0; j < ny; j++) { const z0 = s * (z - i * d / nz), z1 = s * (z - (i + 1) * d / nz), y0 = y + j * h / ny, y1 = y + (j + 1) * h / ny; k.quad([s * a, y0, z0], [s * a, y0, z1], [s * a, y1, z1], [s * a, y1, z0], tone(i + j + 1)); } for (const q of [-1, 1]) k.bar([s * a, y, q * z], [s * a, y + h, q * z], .05, seam, 6); }
  k.box(0, y + h, 0, w + .24, .12, d + .24, { c: 0xa9a79e, k: 'sheet' }, { c: 0x9d9a90, k: 'felt' }, true); k.box(0, y + h / 2 - .03, 0, w + .03, .06, d + .03, seam);
  // door and steps, a lamp over it, a window, two cooling machines, louvres, the earthing strip, a fire bottle
  const e = -2.1, g = z + .05; k.box(e, y + .02, g, .95, 2.05, .07, { c: 0x6d7472, k: 'paint' }); k.box(e + .34, y + 1, g + .05, .06, .22, .05, steel); k.box(e, y + 1.45, g + .04, .34, .34, .02, glass); k.quad([e - .7, y + 2.14, g + .6], [e + .7, y + 2.14, g + .6], [e + .7, y + 2.3, z], [e - .7, y + 2.3, z], zinc); k.quad([e + .7, y + 2.13, g + .6], [e - .7, y + 2.13, g + .6], [e - .7, y + 2.29, z], [e + .7, y + 2.29, z], iron); k.box(e, .0, z + .55, 1.3, .18, 1, conc); k.box(e + .75, y + 1.95, g + .05, .14, .2, .14, pale);
  for (const x of [.6, 1.9]) k.box(x, y + 1.35, z + .2, .88, .62, .36, { c: 0xcfd0ca, k: 'cooler' }, pale, true); for (const x of [.6, 1.9]) k.bar([x + .5, y + .1, z + .05], [x + .5, y + 1.5, z + .05], .025, iron, 4); k.box(1.2, y + .5, -z - .02, 1.5, .8, .04, iron); for (let i = 0; i < 7; i++) k.box(1.2, y + .54 + i * .11, -z - .05, 1.42, .04, .06, pale, pale, true); k.box(-a - .12, y + .7, .5, .24, .8, .5, { c: 0x7c8482, k: 'paint' });
  k.only(w, y + h, d);
}
/** Lattice tower with a floor, rails and a ladder; the drive of the dish stands on it, 8 m up. */
export function tower(k: Kit) {
  const H = 8, rod = (a: V3, b: V3, r = .025, n = 4) => k.bar(a, b, r, zinc, n), at = (i: number, y: number): V3 => { const q = 2.25 - 1.05 * y / H, s = [[-1, -1], [1, -1], [1, 1], [-1, 1]][i % 4]; return [s[0] * q * 1.75 + (s[0] * -.75) * y / H, y, s[1] * q]; }, lv = [0, 3.5, 5.15, 6.65, H];
  for (let i = 0; i < 4; i++) { const f = at(i, 0); k.box(f[0], 0, f[2], .8, .3, .8, conc); rod(at(i, .25), at(i, H), .065, 5); for (let j = 1; j < lv.length; j++) { rod(at(i, lv[j]), at(i + 1, lv[j]), .032); if (j > 1) { rod(at(i, lv[j - 1]), at(i + 1, lv[j])); rod(at(i + 1, lv[j - 1]), at(i, lv[j])); } } for (const y of [3.5, 5.15, 6.65]) { const p = at(i, y); k.box(p[0], y - .12, p[2], .2, .24, .2, zinc); } }
  k.box(0, H, 0, 3.2, .1, 2.9, { c: 0x6f7675, k: 'steel' }, zinc, true); for (const s of [-1, 1]) { for (const y of [.5, 1]) { rod([-1.55, H + y, s * 1.4], [1.55, H + y, s * 1.4], .02); rod([s * 1.55, H + y, -1.4], [s * 1.55, H + y, 1.4], .02); } for (const x of [-1.55, 0, 1.55]) rod([x, H, s * 1.4], [x, H + 1, s * 1.4], .022); rod([s * 1.55, H, 0], [s * 1.55, H + 1, 0], .022); }
  k.drum([0, H + .1, 0], [0, H + .55, 0], .55, pale, 16, .42); k.drum([0, H + .55, 0], [0, H + 1.1, 0], .3, pale, 14); k.box(.62, H + .1, 0, .45, .5, .4, { c: 0x5d6a70, k: 'paint' }); k.drum([.62, H + .6, 0], [.62, H + .95, 0], .15, iron, 10);
  for (const s of [-.2, .2]) { rod([4.3, 0, s], [1.62, H + 1, s], .024); } for (let y = .35; y < H; y += .33) { const x = 4.3 - 2.68 * y / (H + 1); rod([x, y, -.2], [x, y, .2], .012, 3); } rod([-1.3, 3, 1.3], [-1.1, H, 1.2], .035, 5);
  k.only(1.1, H + 2, 1.1);
}
/** Generator on two wheels, with its cable to the hut. */
export function generator(k: Kit) {
  const c: Skin = { c: 0x56604a, k: 'hide' }, p: Skin = { c: 0x56604a, k: 'paint' }; shellOf(k, 0, .62, 2.7, 1.25, 1.35, c, c, .12); k.box(0, .5, 0, 2.9, .12, 1.2, iron); for (const s of [-1, 1]) { wheel(k, -.2, s * .86, s, .38); k.box(-.2, .8, s * .76, .95, .04, .3, iron, iron, true); for (const x of [-.75, .55]) { k.box(x, .8, s * .685, 1.05, .78, .03, p); k.box(x, 1.18, s * .71, .22, .04, .03, steel); } for (let i = 0; i < 6; i++) k.box(.55, .88 + i * .1, s * .71, .8, .035, .04, iron, iron, true); k.bar([1.4, .55, s * .45], [2.5, .5, 0], .04, iron, 5); }
  k.bar([2.35, .03, 0], [2.35, .6, 0], .03, steel, 5); k.bar([-.8, 1.85, .3], [-.8, 2.25, .3], .05, { c: 0x4a3a30, k: 'steel' }, 8); k.bar([-.8, 2.25, .3], [-.95, 2.38, .3], .05, { c: 0x4a3a30, k: 'steel' }, 8); k.box(-1.37, .85, 0, .05, .8, .9, iron);
  k.only(2.8, 1.85, 1.35);
}
/** Posts and wire round it, with a gate towards the tower. */
export function yard(k: Kit, w: number, d: number) {
  const post: Skin = { c: 0x8d8a80, k: 'concrete' }, wire: Skin = { c: 0x7b7f7e, k: 'steel' }, a = w / 2, b = d / 2, run = (x0: number, z0: number, x1: number, z1: number) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.8)), at = (t: number, y: number): V3 => [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t]; for (let i = 0; i <= n; i++) { const p = at(i / n, 0); k.bar(p, [p[0], 2.1, p[2]], .06, post, 4); } for (const y of [.25, .65, 1.05, 1.45, 1.85, 2.05]) k.bar(at(0, y), at(1, y), .007, wire, 3); };
  run(-a, -b, a, -b); run(a, -b, a, b); run(-a, b, -a, -b); run(-a, b, -2.2, b); run(2.2, b, a, b); for (const s of [-1, 1]) { const e = s * 2.1; for (const y of [.2, 1, 1.95]) k.bar([e, y, b], [e * .04, y, b + .02], .022, zinc, 4); for (const x of [e, e * .04]) k.bar([x, .2, b], [x, 1.95, b], .022, zinc, 4); k.bar([e, .2, b], [e * .04, 1.95, b], .014, zinc, 3); }
  k.box(-3.2, 1.1, b + .07, .55, .4, .02, { c: 0xc3a02a, k: 'paint' }); k.still();
}
/** The dish: a bent grid on ribs, with its horn in front. `fine`: the wires between, for whoever stands close. */
export function dish(k: Kit, fine: boolean) {
  const rod = (a: V3, b: V3, r: number, n = 4) => k.bar(a, b, r, zinc, n), at = (x: number, y: number): V3 => [x, y, .95 - x * x * .05 - (y - .15) ** 2 * .3], A = 4.2, lo = -1, hi = 1.35;
  if (fine) { for (let x = -A + .2; x < A; x += .2) for (let j = 0; j < 3; j++) { const y = lo + j * (hi - lo) / 3; rod(at(x, y), at(x, y + (hi - lo) / 3), .006, 3); } for (let y = lo + .13; y < hi; y += .13) for (let i = 0; i < 8; i++) { const x = -A + i * A / 4; rod(at(x, y), at(x + A / 4, y), .006, 3); } return; }
  for (let i = 0; i <= 8; i++) { const x = -A + i * A / 4; for (let j = 0; j < 4; j++) rod(at(x, lo + j * .5875), at(x, lo + (j + 1) * .5875), .03); const p = at(x, .15), q: V3 = [x, .15, p[2] - .55 + Math.abs(x) * .06]; rod(at(x, lo), q, .022); rod(at(x, hi), q, .022); rod(p, q, .022); }
  for (const y of [lo, -.42, .15, .76, hi]) for (let i = 0; i < 8; i++) { const x = -A + i * A / 4; rod(at(x, y), at(x + A / 4, y), y === lo || y === hi ? .035 : .024); }
  for (let i = 0; i < 8; i++) { const x = -A + i * A / 4, b = (v: number): V3 => [v, .15, at(v, .15)[2] - .55 + Math.abs(v) * .06]; rod(b(x), b(x + A / 4), .032); rod(b(x), at(x + A / 4, i % 2 ? hi : lo), .016); }
  k.drum([0, -.75, 0], [0, .1, 0], .17, pale, 12); k.box(0, .0, .1, .5, .45, .7, pale, pale, true); for (const x of [-1.05, 1.05]) rod([x * .2, -.3, .1], [x, .15, .36], .035); // what carries it
  for (const s of [-1, 1]) rod([s * .5, lo, .6], [s * .12, -.62, -1.75], .03); rod([0, -.55, 0], [0, -.6, -1.75], .045, 6); k.box(0, -.72, -1.85, .5, .24, .3, pale, pale, true); k.quad([-.45, -.84, -1.52], [.45, -.84, -1.52], [.45, -.44, -1.52], [-.45, -.44, -1.52], iron); k.box(0, .0, -.62, .4, .35, .75, { c: 0x6f7b80, k: 'paint' }, pale, true);
}
