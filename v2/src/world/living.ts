import * as THREE from 'three';
import { inAir } from './sky';
import { rng } from '../util';
import type { Yard } from './quarter';

/** What stands and walks about in a village: cars at the gates, people, hay, sheep and cows on the open ground beside it. One mesh for a square kilometre, since none of it is more than a few dots from the air. */
type V3 = [number, number, number];
export interface Ground { height(x: number, z: number): number; sunAt(x: number, z: number): number; /** May something lie here: no road, no river, no concrete. */ free(x: number, z: number, d: number): boolean; built(x: number, z: number): number; /** Ground that nobody ploughs, 0 to 1. */ open(x: number, z: number): number; cast(x: number, z: number, yaw: number, l: number, h: number, w: number): void }
const COATS: V3[] = [[.62, .62, .60], [.62, .62, .60], [.55, .56, .56], [.30, .31, .32], [.06, .065, .07], [.10, .14, .22], [.30, .04, .03], [.42, .38, .30]], WOOL: V3[] = [[.42, .385, .32], [.36, .32, .26], [.16, .12, .09], [.47, .44, .385]], HIDE: V3[] = [[.17, .085, .045], [.055, .045, .04], [.40, .37, .33], [.24, .14, .08]], CLOTH: V3[] = [[.05, .055, .08], [.33, .07, .06], [.10, .16, .28], [.42, .40, .37], [.09, .10, .09], [.36, .24, .08]], HAY: V3 = [.36, .285, .13], GLASS: V3 = [.05, .06, .07], TYRE: V3 = [.03, .03, .03], SKIN: V3 = [.30, .19, .13];
let mat: THREE.Material | null = null;

export class Herd {
  P: number[] = []; K: number[] = []; private c = 1; private s = 0; private at: V3 = [0, 0, 0]; private light = 1;
  constructor(private g: Ground) {}
  /** Everything after this stands at x, z and looks along yaw. */
  put(x: number, z: number, yaw: number) { this.c = Math.cos(yaw); this.s = Math.sin(yaw); this.at = [x, this.g.height(x, z), z]; this.light = .4 + .6 * this.g.sunAt(x, z); }
  /** A block from x0 to x1 and y0 to y1, w to each side, drawn in to x2, x3 and w2 at its top. No underside. */
  block(x0: number, x1: number, y0: number, y1: number, w: number, k: V3, top = k, x2 = x0, x3 = x1, w2 = w, z = 0) {
    const a: V3[] = [[x0, y0, -w], [x1, y0, -w], [x1, y0, w], [x0, y0, w]], b: V3[] = [[x2, y1, -w2], [x3, y1, -w2], [x3, y1, w2], [x2, y1, w2]], f = (q: V3[], c: V3) => { for (const i of [0, 1, 2, 0, 2, 3]) { const [X, Y, Z] = q[i]; this.P.push(this.at[0] + X * this.c + (Z + z) * this.s, this.at[1] + Y, this.at[2] - X * this.s + (Z + z) * this.c); this.K.push(c[0] * this.light, c[1] * this.light, c[2] * this.light); } };
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; f([a[j], a[i], b[i], b[j]], k); } f([b[3], b[2], b[1], b[0]], top);
  }
  car(k: V3, high: boolean) { const h = high ? 1.3 : 1; this.block(-1.95, 1.95, .05, .34, .78, TYRE); this.block(-2.15, 2.15, .3, .84 * h, .84, k); this.block(-1.75, high ? 1.5 : 1, .84 * h, 1.42 * h, .8, GLASS, k, high ? -1.6 : -1.25, high ? .9 : .3, .66); }
  beast(k: V3, size: number) { this.block(-.5 * size, .5 * size, .38 * size, .86 * size, .2 * size, k, k, -.42 * size, .44 * size, .13 * size); this.block(.46 * size, .76 * size, .62 * size, .98 * size, .09 * size, k); this.block(-.4 * size, .4 * size, 0, .4 * size, .1 * size, [k[0] * .4, k[1] * .4, k[2] * .4]); }
  person(k: V3, legs: V3) { this.block(-.11, .11, 0, .85, .15, legs, legs, -.12, .12, .17); this.block(-.13, .13, .82, 1.45, .2, k, k, -.1, .1, .22); this.block(-.1, .1, 1.47, 1.72, .09, SKIN, TYRE); }
  rick(l: number) { this.block(-l, l, 0, 1.7, 1.5, HAY, HAY, -l * .96, l * .96, 1.45); this.block(-l * .96, l * .96, 1.7, 2.7, 1.45, [HAY[0] * .9, HAY[1] * .88, HAY[2] * .85], [HAY[0] * .8, HAY[1] * .76, HAY[2] * .72], -l * .8, l * .8, .35); }
  mesh() { if (!this.P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.K, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); mat ??= inAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .75 }), () => {}, 'living'); const m = new THREE.Mesh(g, mat); m.name = 'living'; return m; }
}

/** The life of one square kilometre whose yards are these. All of it is made up; the seed is the square's own, so it is the same at every visit. */
export function living(homes: Yard[], g: Ground, seed: number): THREE.Mesh | null {
  const r = rng(seed), o = new Herd(g), any = <T>(l: T[]) => l[Math.floor(r() * l.length) % l.length];
  let herds = 0;
  for (const y of homes) { const { x, z, row, c, s } = y, d = r(), e = row ? -1 : 1, out = (p: number, q: number): [number, number] => [x + c * p - s * q * e, z - s * p - c * q * e]; /* p along the lane, q from the yard's middle towards it */
    if (d < .15) { const [X, Z] = out((r() - .5) * 11, 17.9 + r() * .5), yaw = y.face + (r() < .5 ? 0 : Math.PI) + (r() - .5) * .08, high = r() < .25; if (g.free(X, Z, 4)) { o.put(X, Z, yaw); o.car(any(COATS), high); g.cast(X, Z, yaw, 4.2, high ? 1.7 : 1.3, 1.7); } }
    if (r() < .13) { const n = 1 + Math.floor(r() * r() * 4), [X, Z] = out((r() - .5) * 16, 18.5 + r() * 2); for (let i = 0; i < n; i++) { const a = X + (r() - .5) * 2.4, b = Z + (r() - .5) * 2.4; o.put(a, b, r() * 6.28); o.person(any(CLOTH), any(CLOTH)); g.cast(a, b, 0, .3, 1.6, .4); } }
    if (r() < .07) { const [X, Z] = out((r() - .5) * 8, -11 + r() * 3), l = 2 + r() * 2.5, yaw = y.face + (r() < .5 ? 0 : 1.57); o.put(X, Z, yaw); o.rick(l); g.cast(X, Z, yaw, l * 2, 2.3, 2.6); }
    if (herds < 2 && r() < .05) { /* the open ground nearest to this house */ const a0 = r() * 6.28; for (let k = 0; k < 12; k++) { const a = a0 + k * .785, D = 100 + r() * 260, X = x + Math.cos(a) * D, Z = z + Math.sin(a) * D; if (g.built(X, Z) > .08 || !g.free(X, Z, 45) || [[0, 0], [28, 0], [-28, 0], [0, 28], [0, -28]].some(([p, q]) => g.open(X + p, Z + q) < .3)) continue; herds++; flock(o, g, r, X, Z); break; } } }
  return o.mesh();
}
/** Sheep drift one way as they graze, close in the middle and straggling behind, the shepherd after them; now and then cows, wider apart. */
function flock(o: Herd, g: Ground, r: () => number, x: number, z: number) {
  const cows = r() < .3, n = cows ? 6 + Math.floor(r() * 9) : 24 + Math.floor(r() * 36), way = r() * 6.28, c = Math.cos(way), s = Math.sin(way), one = WOOL[r() < .7 ? 0 : 3], L = cows ? 30 : 9 + n * .16, W = cows ? 22 : 5 + n * .1;
  for (let i = 0; i < n; i++) { const p = (r() + r() - 1) * L - r() * r() * L * .8, q = (r() + r() + r() - 1.5) * W, X = x + c * p + s * q, Z = z - s * p + c * q, yaw = way + (r() - .5) * (r() < .25 ? 5 : 1.3); o.put(X, Z, yaw); const k = cows ? HIDE[Math.floor(r() * 4) % 4] : r() < .7 ? one : WOOL[Math.floor(r() * 4) % 4], size = cows ? 1.65 : .95 + r() * .2; o.beast(k, size); g.cast(X, Z, yaw, size * 1.1, size * .8, size * .4); }
  const X = x - c * (L * 1.5) + s * 4, Z = z + s * (L * 1.5) + c * 4; o.put(X, Z, way); o.person([.09, .10, .09], [.05, .055, .08]); g.cast(X, Z, 0, .3, 1.6, .4);
}
