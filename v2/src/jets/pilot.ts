import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { canvas, clamp, smooth } from '../util';
import type { JetId } from './model';
import type { Act } from './cockpit';
import type { Matter } from './matter';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gear, Hose, tinted } from './gear';

type V3 = [number, number, number];
/** A limb between two joints, thick at a and b, with a colour. Limbs that meet flow into each other. */
type Limb = { a: V3; b: V3; r: number; s: number; c: number; k?: number };
const SUIT = 0x484a38, GSUIT = 0x3a3c2f, GLOVE = 0x454838, PALM = 0x5f5b4d, BOOT = 0x383633, SOLE = 0x0f0f0f, STRAP = 0x57553f;
const hash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x: number, y: number, z: number) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (q: number) => q * q * (3 - 2 * q), u = f(x - i), v = f(y - j), w = f(z - k), l = (a: number, b: number, t: number) => a + (b - a) * t; return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w); };
const V = new THREE.Color(), W = new THREE.Color();
/** Two colours, `t` of the way from the first to the second. */
const blendOf = (a: number, b: number, t: number, dark = 1) => V.set(a).lerp(W.set(b), t).multiplyScalar(dark).getHex();
/** Leather sewn to cloth: `t` runs from 0 to 1 over the edge, the seam itself lies in the shade. */
const sewn = (c: number, t: number) => t <= 0 ? c : blendOf(c, PALM, t, 1 - .38 * Math.max(0, 1 - Math.abs(t * 2 - 1)) ** 2);
/** Skin over limbs: how far a spot is from it, and the colour of the nearest limb. */
export function flesh(limbs: Limb[], blend: number, more: (x: number, y: number, z: number) => number = () => 0) {
  const all = limbs.map((l) => { const ux = l.b[0] - l.a[0], uy = l.b[1] - l.a[1], uz = l.b[2] - l.a[2]; return { ...l, ux, uy, uz, uu: 1 / (ux * ux + uy * uy + uz * uz), x: l.a[0], y: l.a[1], z: l.a[2], d: 0 }; }); let use = all; const near = { c: 0 };
  /** Only the limbs that can matter within `r` of a spot. */
  const only = (x: number, y: number, z: number, r: number) => { use = all; let m = 1e9; for (const l of all) { const px = x - l.x, py = y - l.y, pz = z - l.z, t = clamp((px * l.ux + py * l.uy + pz * l.uz) * l.uu); l.d = Math.sqrt((px - l.ux * t) ** 2 + (py - l.uy * t) ** 2 + (pz - l.uz * t) ** 2) - (l.r + (l.s - l.r) * t); if (l.d < m) m = l.d; } use = all.filter((l) => l.d < m + 2.2 * r + blend * 1.2); return f(x, y, z); };
  const f = (x: number, y: number, z: number) => { let d = 1e9, best = 1e9; for (const l of use) { const { ux, uy, uz } = l, px = x - l.x, py = y - l.y, pz = z - l.z, t = clamp((px * ux + py * uy + pz * uz) * l.uu), qx = px - ux * t, qy = py - uy * t, qz = pz - uz * t; const e = Math.sqrt(qx * qx + qy * qy + qz * qz) - (l.r + (l.s - l.r) * t), k = l.k ?? blend; if (e < best) { best = e; near.c = l.c; } const h = Math.max(0, k - Math.abs(d - e)) / k; d = Math.min(d, e) - h * h * k * .25; } return d; };
  return { near, f, only, get use() { return use; }, set use(u: typeof all) { use = u; }, g: (x: number, y: number, z: number) => { const d = f(x, y, z); return Math.abs(d) < .03 ? d + more(x, y, z) : d; } };
}
/** Turns such a skin into triangles: one corner for each cell that the skin passes through. */
export function mesh(s: ReturnType<typeof flesh>, lo: V3, hi: V3, c: number, tone: (p: V3, n: V3, c: number, soft: () => V3) => number = (_p, _n, k) => k) {
  const X = Math.ceil((hi[0] - lo[0]) / c) + 1, Y = Math.ceil((hi[1] - lo[1]) / c) + 1, Z = Math.ceil((hi[2] - lo[2]) / c) + 1, v = new Float32Array(X * Y * Z).fill(1), B = 5, kept = new Map<number, typeof s.use>(); const at = (x: number, y: number, z: number) => x + X * (y + Y * z);
  for (let z = 0; z < Z; z += B) for (let y = 0; y < Y; y += B) for (let x = 0; x < X; x += B) { const r = B * c * .87 + .012, d = s.only(lo[0] + (x + B / 2) * c, lo[1] + (y + B / 2) * c, lo[2] + (z + B / 2) * c, r); if (Math.abs(d) > r) { if (d < 0) for (let k = z; k < Math.min(Z, z + B); k++) for (let j = y; j < Math.min(Y, y + B); j++) for (let i = x; i < Math.min(X, x + B); i++) v[at(i, j, k)] = -1; continue; } kept.set(at(x, y, z), s.use); for (let k = z; k < Math.min(Z, z + B); k++) for (let j = y; j < Math.min(Y, y + B); j++) for (let i = x; i < Math.min(X, x + B); i++) v[at(i, j, k)] = s.g(lo[0] + i * c, lo[1] + j * c, lo[2] + k * c); }
  /** Which way the skin faces there without its folds, so that an edge drawn by it runs straight. */
  let at3: V3 = [0, 0, 0]; const soft = (): V3 => { const [x, y, z] = at3, e = .008, g: V3 = [s.f(x + e, y, z) - s.f(x - e, y, z), s.f(x, y + e, z) - s.f(x, y - e, z), s.f(x, y, z + e) - s.f(x, y, z - e)], l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
  const id = new Int32Array(X * Y * Z).fill(-1), pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], K = new THREE.Color();
  for (let z = 0; z < Z - 1; z++) for (let y = 0; y < Y - 1; y++) for (let x = 0; x < X - 1; x++) {
    let n = 0, sx = 0, sy = 0, sz = 0, mask = 0; for (let q = 0; q < 8; q++) if (v[at(x + (q & 1), y + (q >> 1 & 1), z + (q >> 2))] < 0) mask |= 1 << q; if (!mask || mask === 255) continue;
    for (let q = 0; q < 8; q++) for (const b of [1, 2, 4]) { if (q & b) continue; const r = q | b; if ((mask >> q & 1) === (mask >> r & 1)) continue; const A = v[at(x + (q & 1), y + (q >> 1 & 1), z + (q >> 2))], C = v[at(x + (r & 1), y + (r >> 1 & 1), z + (r >> 2))], t = A / (A - C); sx += (q & 1) + (b === 1 ? t : 0); sy += (q >> 1 & 1) + (b === 2 ? t : 0); sz += (q >> 2) + (b === 4 ? t : 0); n++; }
    s.use = kept.get(at(x - x % B, y - y % B, z - z % B)) ?? s.use; const p: V3 = [lo[0] + (x + sx / n) * c, lo[1] + (y + sy / n) * c, lo[2] + (z + sz / n) * c], e = c * .6, g: V3 = [s.g(p[0] + e, p[1], p[2]) - s.g(p[0] - e, p[1], p[2]), s.g(p[0], p[1] + e, p[2]) - s.g(p[0], p[1] - e, p[2]), s.g(p[0], p[1], p[2] + e) - s.g(p[0], p[1], p[2] - e)], l = Math.hypot(...g) || 1; g[0] /= l; g[1] /= l; g[2] /= l; s.f(...p); at3 = p; K.set(tone(p, g, s.near.c, soft)); id[at(x, y, z)] = pos.length / 3; pos.push(...p); nor.push(...g); col.push(K.r, K.g, K.b);
  }
  const quad = (a: number, b: number, d: number, e: number, turn: boolean) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; if (turn) idx.push(a, d, b, a, e, d); else idx.push(a, b, d, a, d, e); };
  for (let z = 1; z < Z - 1; z++) for (let y = 1; y < Y - 1; y++) for (let x = 1; x < X - 1; x++) { const q = v[at(x, y, z)] < 0; if (q !== v[at(x + 1, y, z)] < 0) quad(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], !q); if (q !== v[at(x, y + 1, z)] < 0) quad(id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)], !q); if (q !== v[at(x, y, z + 1)] < 0) quad(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], !q); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
const chain = (r: number[], c: number, ...p: V3[]): Limb[] => p.slice(1).map((b, i) => ({ a: p[i], b, r: r[i], s: r[i + 1], c }));
/** A gloved finger: it stays apart from its neighbours, with a thicker ring of leather at each joint. */
const finger = (r: number[], c: number, ...p: V3[]): Limb[] => [...chain(r.map((q) => q * .95), c, ...p).map((l) => ({ ...l, k: .0028 })), ...p.slice(1, -1).map((q, i) => ({ a: q, b: [q[0] + .0001, q[1], q[2]] as V3, r: r[i + 1] * 1.07, s: r[i + 1] * 1.07, c, k: .004 }))];
/** Folds of cloth: sharp little ridges that run round a limb. */
const folds = (x: number, y: number, z: number, k: number, deep: number) => { const a = noise(x * k, y * k, z * k * 1.7), b = noise(x * k * 2.3 + 9, y * k * 2.3, z * k * 3.1); return -deep * (1 - Math.abs(a * 2 - 1)) ** 2 - deep * .45 * (1 - Math.abs(b * 2 - 1)) ** 2 + deep * .5; };
const shop = new Map<string, THREE.BufferGeometry>(), make = (k: string, f: () => THREE.BufferGeometry) => { let g = shop.get(k); if (!g) shop.set(k, g = f()); return g; };
const worn = new Map<string, ReturnType<typeof gear>>();
const seam = (x: number, y: number, z: number) => folds(x, y, z, 48, .0011);
/** Right hand round an upright stick: the palm on the right, the fingers round the front, the thumb on top. */
const gripHand = () => make('grip', () => {
  const at = (deg: number, R: number, y: number): V3 => [Math.cos(deg * .01745) * R, y, -Math.sin(deg * .01745) * R], L: Limb[] = []; [[.101, .0096], [.081, .010], [.0615, .0097], [.0435, .0086]].forEach(([y, r], i) => { const far = i ? 1 : 1.12, root = at(24 - i * 3, .043, y + .006 - i * .001); L.push(...finger([r * 1.18, r * 1.08, r, r * .88], GLOVE, root, at(88, .036 * far, y + .004), at(150, .0335 * far, y), at(i ? 205 : 182, .031 * far, y - .002))); L.push({ a: [.026, .060 - i * .002, .078], b: root, r: .0155, s: r * 1.25, c: GLOVE }); });
  L.push(...chain([.0165, .0135, .0118, .0102], GLOVE, [.008, .068, .058], [-.017, .094, .041], [-.0285, .116, .017], [-.021, .131, -.007])); L.push(...chain([.029, .030, .0325], GLOVE, [.024, .060, .076], [.029, .054, .105], [.033, .047, .140]));
  return mesh(flesh(L, .011, seam), [-.055, .0, -.07], [.085, .17, .18], .0036, (p, _n, c, soft) => { if (Math.abs(p[2] - .112) < .0045) return STRAP; if (p[2] > .086) return c; const n = soft(); return sewn(c, smooth(-.02, .30, (n[0] * -p[0] + n[2] * -p[2]) / (Math.hypot(p[0], p[2]) + 1e-4)) * smooth(.086, .074, p[2])); });
});
/** Left hand lying on the throttle, the fingers over its front edge. */
const gasHand = () => make('gas', () => {
  const L: Limb[] = []; [[.029, .0098, 0], [.0095, .0102, .006], [-.010, .0098, .003], [-.028, .0087, -.008]].forEach(([x, r, f]) => { const root: V3 = [x, .1215, -.018 - f]; L.push(...finger([r * 1.2, r * 1.1, r, r * .9], GLOVE, root, [x * 1.02, .118, -.054 - f], [x * 1.02, .094, -.066 - f * .6], [x, .073, -.060 - f * .3])); L.push({ a: [x * .55, .121, .074], b: root, r: .0165, s: r * 1.28, c: GLOVE }); });
  L.push(...chain([.0165, .0138, .0118, .0104], GLOVE, [.022, .112, .060], [.041, .103, .028], [.0455, .092, .002], [.041, .082, -.018])); L.push(...chain([.028, .029, .0325], GLOVE, [0, .119, .076], [-.003, .117, .105], [-.008, .112, .140]));
  return mesh(flesh(L, .011, seam), [-.06, .045, -.10], [.075, .165, .18], .0036, (p, _n, c, soft) => Math.abs(p[2] - .112) < .0045 ? STRAP : p[2] > .086 ? c : sewn(c, smooth(.06, -.26, soft()[1]) * smooth(.086, .074, p[2])));
});
/** Right hand with the first finger out: its tip is at zero, the arm comes from +z. */
const pokeHand = () => make('poke', () => {
  const L = chain([.0118, .0106, .0095, .0084], GLOVE, [0, .016, .086], [0, .018, .042], [0, .010, .018], [0, .003, .007]); L.push({ a: [.016, .004, .150], b: [0, .016, .086], r: .0165, s: .0125, c: GLOVE }); [[.0195, .0102], [.0385, .0097], [.056, .0086]].forEach(([x, r], i) => { const z = .088 + i * .005; L.push(...finger([r * 1.18, r * 1.1, r, r * .9], GLOVE, [x, .014 - i * .002, z], [x, .010 - i * .002, z - .039], [x, -.018, z - .038], [x - .002, -.024, z - .014])); L.push({ a: [.018 + i * .006, .003, .150], b: [x, .014 - i * .002, z], r: .0165, s: r * 1.25, c: GLOVE }); });
  L.push(...chain([.0165, .0138, .0118, .0102], GLOVE, [.002, -.008, .135], [-.016, -.014, .100], [-.007, -.024, .070], [.008, -.029, .050])); L.push(...chain([.028, .029, .0325], GLOVE, [.022, 0, .152], [.024, -.001, .182], [.026, -.003, .215]));
  return mesh(flesh(L, .011, seam), [-.045, -.055, -.008], [.085, .05, .255], .0036, (p, _n, c, soft) => Math.abs(p[2] - .188) < .0045 ? STRAP : p[2] > .16 ? c : sewn(c, smooth(-.02, -.32, soft()[1]) * smooth(.16, .148, p[2])));
});
/** Creases of a sleeve: rings that lean, break off and run into each other, `many` to the metre. */
const crease = (x: number, y: number, z: number, many: number, deep: number) => { const n = noise(x * 15 + 3, y * 15, z * 9), u = z * many + n * 2.4 + .55 * Math.sin(Math.atan2(y, x) + n * 5), s = 1 - Math.abs(Math.sin(u * Math.PI)), m = noise(x * 13, y * 13 + 7, z * 10 + 4); return -deep * s ** 1.6 * smooth(.25, .7, m) + deep * .25; };
/** Forearm along z: the wrist at zero, the elbow at .27. The cloth gathers at the elbow. */
const sleeve = () => make('sleeve', () => mesh(flesh(chain([.0365, .043, .051, .050], SUIT, [0, 0, .008], [0, -.002, .09], [0, -.005, .19], [0, 0, .275]), .02, (x, y, z) => crease(x, y, z, 23, .0035 + .006 * smooth(.13, .25, z)) + folds(x, y, z, 40, .0016) + (z < .03 ? .0025 : 0)), [-.085, -.085, -.05], [.085, .085, .345], .0075, (p, _n, c) => p[2] < .012 || Math.abs(p[2] - .034) < .004 ? 0x35382b : c));
/** Upper arm along z: the elbow at zero, the shoulder at .31. The left one has the pocket for pens, each a patch; the seam of the sleeve runs round below the shoulder. */
const upper = (side: number) => make(`upper${side}`, () => { const out = (x: number, y: number) => x * side * .8 + y * .6, across = (x: number, y: number) => x * .6 - y * side * .8, inside = (x: number, y: number, z: number, z0: number, z1: number, w: number) => out(x, y) > .02 ? smooth(z0 - .003, z0 + .003, z) * smooth(z1 + .003, z1 - .003, z) * smooth(w + .003, w - .003, Math.abs(across(x, y))) : 0;
  return mesh(flesh(chain([.058, .060, .068, .079], SUIT, [0, 0, 0], [0, .002, .10], [0, .003, .22], [0, 0, .305]), .02, (x, y, z) => { const patch = inside(x, y, z, .185, .245, .032), pen = side < 0 ? inside(x, y, z, .065, .165, .026) : 0, flat = 1 - .8 * Math.max(patch, pen); return (crease(x, y, z, 19, .0032 + .0065 * smooth(.10, .0, z) + .004 * smooth(.20, .25, z) * smooth(.29, .26, z)) * smooth(.33, .27, z) + folds(x, y, z, 36, .0018)) * flat - .0022 * patch - .0045 * pen + .0032 * smooth(.005, .002, Math.abs(z - .268)); }), [-.10, -.10, -.07], [.10, .10, .40], .0078, (p, _n, c) => inside(...p, .185, .245, .032) > .5 ? (inside(...p, .190, .240, .027) > .5 ? 0x2c3026 : 0x3b3e30) : side < 0 && Math.abs(p[2] - .150) < .0025 && inside(...p, .065, .165, .026) > .5 ? 0x2d3025 : c); });

/** A laced leather boot on the pedal, `k` the knee and `f` the ankle: a sole with its edge, a cap over the toes, creases where it bends, laces through eyelets. Shape by judgement. */
function boot(k: V3, f: V3, toe: V3): THREE.BufferGeometry[] {
  const o = new THREE.Vector3(...f), F = new THREE.Vector3(...toe).sub(o).normalize(), N = new THREE.Vector3(...k).sub(o).normalize(); N.addScaledVector(F, -N.dot(F)).normalize(); const S = new THREE.Vector3().crossVectors(F, N), q = new THREE.Vector3(), w = (s: number, n: number, a: number): V3 => q.copy(o).addScaledVector(S, s).addScaledVector(N, n).addScaledVector(F, a).toArray() as V3, of = (x: number, y: number, z: number) => { q.set(x, y, z).sub(o); return [q.dot(S), q.dot(N), q.dot(F)]; };
  const up: V3 = [f[0] + (k[0] - f[0]) * .30, f[1] + (k[1] - f[1]) * .30, f[2] + (k[2] - f[2]) * .30], ank = w(0, .012, -.006), L: Limb[] = [...chain([.046, .0425, .040, .030], BOOT, up, ank, w(0, .004, .052), w(0, -.008, .112)), ...chain([.041, .036], BOOT, ank, w(0, -.010, -.034))]; for (const s of [-1, 1]) L.push({ a: w(s * .017, -.014, .062), b: w(s * .014, -.015, .124), r: .031, s: .028, c: BOOT });
  const s = flesh(L, .022), skin = Object.create(s) as typeof s, low = -.0385;
  skin.g = (x, y, z) => { const d = s.f(x, y, z); if (Math.abs(d) > .03) return d; const [, n, a] = of(x, y, z), bend = Math.exp(-(((a - .078) / .022) ** 2)) + Math.exp(-(((a + .002) / .03) ** 2)) * smooth(0, .03, n); return Math.max(d - .0042 * smooth(-.0235, -.0275, n) + folds(x, y, z, 30, .0016) * smooth(-.02, -.01, n) + .0026 * bend * Math.sin(a * 420 + noise(x * 60, y * 60, z * 60) * 5) * smooth(-.015, .005, n) + .0016 * Math.exp(-(((a - .102) / .003) ** 2)), low - n); };
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const l of L) for (const p of [l.a, l.b]) p.forEach((c, i) => { lo[i] = Math.min(lo[i], c - .058); hi[i] = Math.max(hi[i], c + .058); });
  const g = mesh(skin, lo as V3, hi as V3, .0068, (p) => { const [, n, a] = of(...p); if (n < -.0245) return SOLE; const rub = noise(p[0] * 40, p[1] * 40, p[2] * 40); return blendOf(BOOT, 0x5c5953, smooth(.5, .9, rub) * .35 + .3 * smooth(.112, .145, a), Math.abs(a - .099) < .004 ? .6 : 1); }).toNonIndexed();
  /* laces from eyelet to eyelet over the tongue, on the whole skin again */ s.only(...f, 1); const out: THREE.BufferGeometry[] = [g], path = [w(0, 0, .088), w(0, .004, .052), ank, [...up].map((c, i) => ank[i] + (c - ank[i]) * .55) as V3].map((p) => new THREE.Vector3(...p)), line = new THREE.CatmullRomCurve3(path), D = new THREE.Vector3(), E = new THREE.Vector3();
  const spot = (t: number, side: number, lift: number) => { line.getPoint(t, E); D.copy(N).multiplyScalar(1 - t * .9).addScaledVector(F, t * .9).normalize();D.addScaledVector(S, side).normalize(); let m = .07; for (let i = 0; i < 24; i++) { const d = skin.g(E.x + D.x * m, E.y + D.y * m, E.z + D.z * m); if (d < .0003 || m < .02) break; m -= d * .85; } return E.clone().addScaledVector(D, m + lift); }, rows = 8;
  for (let i = 0; i < rows; i++) { const t = .05 + i / rows * .75, u = .05 + (i + 1) / rows * .75; for (const e of [-1, 1]) { if (i < rows - 1) out.push(tinted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([spot(t, e * .48, .0008), spot((t + u) / 2, 0, e > 0 ? .0035 : .0018), spot(u, -e * .48, .0008)]), 6, .0016, 5), 0x6a665d)); out.push(tinted(new THREE.SphereGeometry(.0031, 6, 4).translate(...spot(t, e * .52, 0).toArray()), 0x9a958a)); } }
  for (const q of out) q.deleteAttribute('uv'); return out;
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), U = new THREE.Vector3(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
interface Arm { side: 1 | -1; hold: THREE.Object3D; hand: THREE.Mesh; poke: THREE.Mesh; wrist: THREE.Vector3; low: THREE.Mesh; high: THREE.Mesh; shoulder: THREE.Vector3; pole: THREE.Vector3; k: number; job: Act | null; at: THREE.Vector3; q: THREE.Quaternion; done: () => void }
/** The player's own body in the seat: legs on the pedals, one hand on the stick, one on the throttle; a hand goes to a switch when it is pressed. */
export class Pilot {
  root = new THREE.Group(); private arms: Arm[] = []; private m: THREE.MeshStandardMaterial; private shins: { g: THREE.Group; x: number }[] = [];
  constructor(id: JetId, matter: Matter, stick: THREE.Group, lever: THREE.Group, pedal: V3, steel: THREE.Material) {
    const f14 = id === 'f14'; this.m = matter.coat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .93, envMapIntensity: 1 }), 0, .9, 24, 0, 1.3); const plain = matter.coat(this.m.clone(), 0, .9, 24, 0, .25), put = (g: THREE.BufferGeometry, to: THREE.Object3D = this.root, m: THREE.Material = this.m) => { const x = new THREE.Mesh(g, m); x.castShadow = x.receiveShadow = true; to.add(x); return x; };
    // legs: the knee is where thigh and shin of their lengths meet
    const hip: V3 = [.095, -.685, .07], foot: V3 = [pedal[0], pedal[1] - .035, pedal[2] + .075], knee = (() => { const a = .475, b = .47, dy = foot[1] - hip[1], dz = foot[2] - hip[2], d = Math.min(Math.hypot(dy, dz), a + b - .004), g = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), t = Math.atan2(dy, -dz) + g; return [.185, hip[1] + Math.sin(t) * a, hip[2] - Math.cos(t) * a] as V3; })();
    const L: Limb[] = [], toe: V3 = [foot[0] + .012, foot[1] + .085, foot[2] - .075]; const x = (p: V3, s: number): V3 => [p[0] * s, p[1], p[2]], mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    for (const s of [-1, 1]) { const h = x(hip, s), k = x(knee, s), f = x(foot, s), mid = mix(h, k, .45); L.push(...chain([.098, .088, .068], GSUIT, h, [mid[0], mid[1] - .004, mid[2]], k), ...chain([.064, .061, .048], GSUIT, k, [...mix(k, f, .35)].map((q, i) => i === 2 ? q + .018 : q) as V3, mix(k, f, .8))); }
    L.push(...chain([.165, .150, .150], SUIT, [0, -.64, .12], [0, -.48, .12], [0, -.34, .135]));
    /* the shoulders, where the arms begin */ for (const s of [-1, 1]) L.push({ a: [s * .09, -.345, .135], b: [s * .172, -.322, .128], r: .100, s: .074, c: SUIT });
    const pocket = (px: number, py: number, pz: number) => { const sx = Math.abs(px), t = clamp((hip[2] - pz) / (hip[2] - knee[2])); return t > .38 && t < .72 && sx > mix(hip, knee, t)[0] + .030 ? -.006 * smooth(.38, .42, t) * smooth(.72, .68, t) : 0; };
    const body = make(`body-${id}`, () => mesh(flesh(L, .045, (a, b, c) => folds(a, b, c, 15, .0075) + folds(a + 5, b, c, 42, .0022) + pocket(a, b, c)), [-.36, foot[1] - .12, toe[2] - .07], [.36, -.17, .31], .0135, (p, _n, c) => { const t = clamp((hip[2] - p[2]) / (hip[2] - knee[2])); return p[1] > knee[1] - .1 && (Math.abs(t - .30) < .012 || Math.abs(t - .82) < .012) && c === GSUIT ? STRAP : c; })); put(body);
    put(make(`boots-${id}`, () => mergeGeometries([-1, 1].flatMap((s) => boot(x(knee, s), x(foot, s), x(toe, s))))!), this.root, matter.coat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58, envMapIntensity: 1 }), 0, .7, 24)).castShadow = /* they stand in the shade of the panel */ false;
    { const key = `gear-${id}`, t = flesh(L, .045); let k = worn.get(key); if (!k) worn.set(key, k = gear((a, b, c) => t.f(a, b, c) - .003, [f14 ? -.325 : -.325, -.60, .10])); put(k.cloth, this.root, plain); this.hose = new Hose(k.top, plain); this.root.add(this.hose.mesh); const q = new THREE.Mesh(k.metal, matter.coat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .75, envMapIntensity: 1 }), 0, .12)); q.receiveShadow = true; this.root.add(q); }
    // board on the thigh with the day's numbers
    { const s = f14 ? -1 : 1, [c, d] = canvas(300, 420); d.fillStyle = '#e9e6d8'; d.fillRect(0, 0, 300, 420); d.fillStyle = '#1b1d1e'; d.font = '700 30px "Share Tech Mono", monospace'; ['LOCHIN 1', '', 'GND   121.70', 'TWR   124.10', 'RWY 07   077°', 'CHQ    24 NM', 'ALT   9800 FT', 'SPD   400 KT', '', 'ILS 25  110.3', 'ALT   2600 FT'].forEach((t, i) => d.fillText(t, 22, 46 + i * 34)); d.strokeStyle = '#a33'; d.lineWidth = 3; d.strokeRect(10, 10, 280, 48); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const g = new THREE.Group(), p = mix(hip, knee, .66), a = Math.atan2(knee[1] - hip[1], hip[2] - knee[2]); g.position.set(p[0] * s, p[1] + .104, p[2]); g.rotation.set(a - .02, 0, 0); const plate = new THREE.Mesh(new RoundedBoxGeometry(.128, .010, .178, 2, .003), new THREE.MeshStandardMaterial({ color: 0x23261f, roughness: .6 })), card = new THREE.Mesh(new THREE.PlaneGeometry(.110, .154).rotateX(-Math.PI / 2).translate(0, .0058, .004), new THREE.MeshStandardMaterial({ map: t, roughness: .85 })), clip = new THREE.Mesh(new RoundedBoxGeometry(.05, .008, .016, 2, .003).translate(0, .008, -.080), steel); for (const q of [plate, card, clip]) { q.castShadow = q.receiveShadow = true; g.add(q); } matter.coat(plate.material, .5, .6); matter.coat(card.material, 0, .5); const band = new THREE.Mesh(new THREE.TorusGeometry(.088, .004, 6, 40).scale(1, 1, 5), new THREE.MeshStandardMaterial({ color: 0x3b3f33, roughness: .95 })); band.position.y = -.090; matter.coat(band.material, 0, 1.5, 24); g.add(band); this.root.add(g); }
    // arms
    this.lax = put(gasHand(), this.root, plain); this.lax.position.set(-.185, -.615, -.02); this.lax.visible = false;
    for (const s of [1, -1] as const) { const hold = s > 0 ? stick : lever, hand = put(s > 0 ? gripHand() : gasHand(), hold, plain), wrist = s > 0 ? new THREE.Vector3(.033, .047, .137) : new THREE.Vector3(-.008, .112, .137); if (f14) hand.position.set(0, s > 0 ? .36 : .026, s > 0 ? 0 : .014); if (!f14 && s < 0) hand.position.y = .003; wrist.add(hand.position); const poke = put(pokeHand(), this.root, plain); poke.visible = false; this.arms.push({ side: s, hold, hand, poke, wrist, low: put(sleeve()), high: put(upper(s)), shoulder: new THREE.Vector3(.215 * s, -.30, .12), pole: new THREE.Vector3(s * (f14 ? 1 : .55), -1, .35), k: 0, job: null, at: new THREE.Vector3(), q: new THREE.Quaternion(), done: () => {} }); }
  }
  /** Sends a hand to a switch; `then` runs when the finger is on it. */
  reach(a: Act, then: () => void) { const p = a.g.getWorldPosition(new THREE.Vector3()); this.root.worldToLocal(p); const h = this.arms[p.x > 0 ? 0 : 1]; if (h.job) { h.done(); } h.job = a; h.at.copy(p); h.done = then; if (h.k > .9) h.k = .6; return h; }
  get busy() { return this.arms.some((a) => a.job); }
  /** The left hand lies on the thigh: nothing to hold on the throttles before the engines run. */ free = false; private lax!: THREE.Mesh; private ease = 0;
  private air = 0; private load = 1;
  private hose!: Hose;
  /** Where the head is turned to, in the seat's own frame; `head` may be left out when nobody looks from here. */
  update(dt: number, g = 1, head?: THREE.Quaternion) {
    if (head && this.root.visible) this.hose.bend(head);
    // breathing, quicker under load; the arms sag when they weigh more
    this.load += (g - this.load) * Math.min(1, dt * 4); this.air += dt * (1.5 + .35 * clamp(Math.abs(this.load - 1), 0, 6)); const lift = Math.sin(this.air) * .0045 - clamp(this.load - 1, -2, 8) * .0045;
    for (const a of this.arms) {
      if (a.job && !this.root.visible) { a.done(); a.job = null; }
      const go = a.job ? 1 : 0; a.k = clamp(a.k + (go ? 1 : -1) * dt / (go ? .38 : .5)); const e = smooth(0, 1, a.k); if (a.job && a.k >= 1) { a.done(); a.job = null; }
      // where the wrist is: on the lever, or on the way to the switch
      A.copy(a.wrist).applyMatrix4(M.copy(a.hold.matrix.compose(a.hold.position, a.hold.quaternion, a.hold.scale))); let off = false; if (a.side < 0) { this.ease = clamp(this.ease + (this.free ? 1 : -1) * dt / .7); const r = smooth(0, 1, this.ease); off = this.ease > .5; C.copy(this.lax.position); C.x -= .008; C.y += .112; C.z += .137; A.lerp(C, r); A.y += Math.sin(Math.PI * r) * .06; }
      const away = e > .04; a.hand.visible = !away && !off; if (a.side < 0) this.lax.visible = !away && off; a.poke.visible = away;
      if (away) { // the finger points from the shoulder to the switch, the hand falls onto it from above
        B.copy(a.at).sub(a.shoulder).normalize(); B.y -= .25; B.normalize(); Q.setFromRotationMatrix(M.lookAt(U.set(0, 0, 0), B, UP)); a.poke.quaternion.copy(Q); a.poke.scale.set(a.side, 1, 1); C.set(.026 * a.side, -.003, .212).applyQuaternion(Q); B.copy(a.at).add(C); B.y += .012; const arc = Math.sin(Math.PI * e) * .07; A.lerp(B, e); A.y += arc; a.poke.position.copy(A).sub(C); }
      // elbow from the two lengths
      const l1 = .31, l2 = .275; a.shoulder.y = -.30 + lift; B.copy(A).sub(a.shoulder); const d = Math.min(B.length(), (l1 + l2) * .999); B.normalize(); U.copy(a.pole).addScaledVector(B, -a.pole.dot(B)).normalize(); const c = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d); C.copy(a.shoulder).addScaledVector(B, l1 * c).addScaledVector(U, l1 * Math.sqrt(Math.max(0, 1 - c * c)));
      const lay = (m: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => { m.position.copy(from); m.quaternion.setFromRotationMatrix(M.lookAt(to, from, UP)); }; lay(a.low, A, C); lay(a.high, C, a.shoulder);  a.low.scale.z = A.distanceTo(C) / .275;
    }
  }
}
