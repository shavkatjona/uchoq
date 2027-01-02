import * as THREE from 'three';
import { PHONE } from '../util';
import { card, cellOf, treeMat, treeShade } from './trees';

/** What the country lends: heights, sunlight, and how wild a spot is, 0 (field, yard, road, water) to 1 (open steppe). */
export interface Steppe { height(x: number, z: number): number; sunAt(x: number, z: number): number; wild(x: number, z: number): number }
export const CELL = 100, REACH = PHONE ? 380 : 560, LOW = 320, MOST = PHONE ? 700 : 1700;
const hash = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const noise = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
/** The bushes of one square: x, height, z, how high, how wide, how light. Always the same ones; they stand in loose stands, most of them small. */
export function bushes(i: number, j: number, s: Steppe): number[] {
  const o: number[] = []; for (let n = 0; n < 130; n++) { const x = (i + hash(i * 57 + n, j * 91 + 3)) * CELL, z = (j + hash(i * 57 + n + .5, j * 91 + 7)) * CELL, d = noise(x * .011 + 40, z * .011) * .62 + noise(x * .043, z * .043 + 9) * .5 - .5, dice = hash(x, z); if (dice > d * 2.4) continue; const w = s.wild(x, z); if (dice > d * 2.4 * w || w < .3) continue;
    const size = hash(z, x), h = .5 + 1.9 * size * size * size + .5 * d, b = .4 + .6 * s.sunAt(x, z); o.push(x, s.height(x, z), z, h, h * (1.15 + .7 * hash(x + 5, z)), b * (.8 + .35 * hash(x, z + 5))); } return o;
}
/** Camel thorn and young tamarisk standing on the open steppe round a low eye. Further off the land's shader paints them. */
export class Shrubs {
  group = new THREE.Group(); private at = ''; private held = new Map<string, number[]>(); private up?: THREE.InstancedMesh; private down?: THREE.InstancedMesh; private asked = false;
  constructor(private steppe: Steppe) {}
  private async make() {
    const [m, d] = await Promise.all([treeMat(), treeShade()]), g = card(cellOf('poplar2')), make = (q: THREE.Material) => { const o = new THREE.InstancedMesh(g, q, MOST); o.frustumCulled = false; o.count = 0; this.group.add(o); return o; };
    for (const i of [0, 1]) g.attributes.uv.setY(i, .14); // a bush has no trunk: its leaves begin at the ground
    const up = make(m); up.setColorAt(0, new THREE.Color()); const down = make(d); down.renderOrder = -.5; down.instanceMatrix = up.instanceMatrix; this.up = up; this.down = down; this.at = '';
  }
  update(eye: THREE.Vector3, over: number) {
    const on = over < LOW && (Math.abs(eye.x * .973 - eye.z * .2315) > 1300 || Math.abs(eye.x * .2315 + eye.z * .973) > 800); /* not from the airfield itself: there every draw call counts */ this.group.visible = on; if (!on) return; if (!this.asked) { this.asked = true; void this.make(); } const { up, down } = this; if (!up || !down) return;
    const step = 25, k = Math.round(eye.x / step) + ',' + Math.round(eye.z / step); if (k === this.at) return; this.at = k;
    const ex = Math.floor(eye.x / CELL), ez = Math.floor(eye.z / CELL), n = Math.ceil(REACH / CELL), M = up.instanceMatrix.array as Float32Array, C = up.instanceColor!.array as Float32Array, seen = new Map<string, number[]>(); let c = 0, fresh = 0;
    const around: [number, number, number][] = []; for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const d = Math.hypot((ex + a + .5) * CELL - eye.x, (ez + b + .5) * CELL - eye.z); if (d < REACH + CELL * .7) around.push([d, ex + a, ez + b]); } around.sort((p, q) => p[0] - q[0]);
    for (const [, i, j] of around) { const id = i + ',' + j; let l = this.held.get(id); if (!l) { if (fresh++ >= 12) { this.at = ''; continue; } l = bushes(i, j, this.steppe); } seen.set(id, l);
      for (let q = 0; q < l.length && c < MOST; q += 6) { const far = Math.hypot(l[q] - eye.x, l[q + 2] - eye.z), f = Math.min(1, (REACH - far) / 160); if (f <= .05) continue; const o = c * 16, g = .45 + .55 * f; M.fill(0, o, o + 16); M[o] = M[o + 10] = l[q + 4] * g; M[o + 5] = l[q + 3] * g; M[o + 12] = l[q]; M[o + 13] = l[q + 1] - .12; M[o + 14] = l[q + 2]; M[o + 15] = 1; const lit_ = ((l[q] - eye.x) * -.788 + (l[q + 2] - eye.z) * -.616) / Math.max(far, 1), b = l[q + 5] * (.8 - .22 * lit_); /* with the sun behind the eye they would shine like sheep, against it they would be black */ C[c * 3] = b * 2.3; C[c * 3 + 1] = b * 1.85; C[c * 3 + 2] = b * 2.0; c++; } }
    this.held = seen; up.count = down.count = c; up.instanceMatrix.needsUpdate = true; up.instanceColor!.needsUpdate = true;
  }
}
