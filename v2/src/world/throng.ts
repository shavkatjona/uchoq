import * as THREE from 'three';
import type { Home } from './homes';
import { PHONE } from '../util';
/** Houses or yards of one kind in one square of land. */
export interface Lot { h: Home; yard: boolean; m: Float32Array; c: Float32Array; n: number; /** Near the airfield, where nothing takes their place from afar. */ all?: boolean }
export const lot = (h: Home, l: { m: THREE.Matrix4; c: number[] }[]): Lot => { const m = new Float32Array(l.length * 16), c = new Float32Array(l.length * 3); l.forEach((e, i) => { m.set(e.m.elements, i * 16); c.set(e.c, i * 3); }); return { h, yard: h.name.startsWith('yard'), m, c, n: l.length }; };
const ALL = PHONE ? 170 : 300, FAR = PHONE ? 380 : 620, YARD = PHONE ? 1100 : 2000, TURN = Math.cos(.05), MOST = PHONE ? 90000 : 140000;
/**
 * All houses of the villages round the eye, in one crowd for each kind and grade: whole ones close by, without small parts further on, only the
 * large faces beyond that. What lies behind the eye is left out. It is sorted anew when the eye has moved or turned a little, so the view is taken somewhat wider than it is.
 */
export class Throng {
  group = new THREE.Group(); private sets = new Map<Home, THREE.InstancedMesh[]>(); private at = new THREE.Vector3(1e9, 0, 0); private way = new THREE.Quaternion(); private look = new THREE.Quaternion(); private lens = 0; /** Over a town there are too many houses for the usual distances: they all draw in until the faces fit. */ pull = 1; private view = new THREE.Frustum(); private vp = new THREE.Matrix4();
  constructor(private mat: THREE.Material) {}
  /** Squares have come or gone. */ stale() { this.at.x = 1e9; }
  private mesh(h: Home, k: number, need: number) {
    let l = this.sets.get(h); if (!l) this.sets.set(h, l = []); let m = l[k]; if (m && m.instanceMatrix.count >= need) return m; if (m) { this.group.remove(m); m.dispose(); }
    m = l[k] = new THREE.InstancedMesh([h.all, h.far, h.mid][k], this.mat, Math.ceil(need * 1.4) + 16); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; this.group.add(m); return m;
  }
  update(lots: Lot[], eye: THREE.Vector3, over: number, cam?: THREE.Camera, cut = 1e9) {
    if (cam) { cam.updateWorldMatrix(true, false); cam.getWorldQuaternion(this.look); } const lens = cam ? cam.projectionMatrix.elements[0] + cam.projectionMatrix.elements[5] * 7 : 0;
    if (lens === this.lens && this.at.distanceToSquared(eye) < 400 && Math.abs(this.look.dot(this.way)) > TURN) return; const near = ALL * this.pull, mid = FAR * this.pull, yard = YARD * this.pull; let faces = 0; this.at.copy(eye); this.way.copy(this.look); this.lens = lens;
    if (cam) this.view.setFromProjectionMatrix(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const P = this.view.planes, by = new Map<Home, Lot[]>(); for (const o of lots) (by.get(o.h) ?? by.set(o.h, []).get(o.h)!).push(o);
    for (const l of this.sets.values()) for (const m of l) if (m) m.count = 0;
    for (const [h, l] of by) { let total = 0; for (const o of l) total += o.n; const s = [0, 1, 2].map((k) => this.mesh(h, k, total)), n = [0, 0, 0];
      for (const o of l) for (let i = 0; i < o.n; i++) { const q = i * 16, x = o.m[q + 12], y = o.m[q + 13], z = o.m[q + 14], b = Math.hypot(x - eye.x, z - eye.z), d = Math.hypot(b, over); if (b > cut && !o.all || o.yard && d > yard) continue;
        if (cam && d > 120) { const r = -(30 + d * .2); let out = false; for (let e = 0; e < 4; e++) { const a = P[e]; if (a.normal.x * x + a.normal.y * y + a.normal.z * z + a.constant < r) { out = true; break; } } if (out) continue; }
        const k = d < near ? 0 : d < mid ? 1 : 2, m = s[k], j = n[k]++; (m.instanceMatrix.array as Float32Array).set(o.m.subarray(q, q + 16), j * 16); (m.instanceColor!.array as Float32Array).set(o.c.subarray(i * 3, i * 3 + 3), j * 3); }
      s.forEach((m, k) => { m.count = n[k]; const g = m.geometry; faces += n[k] * (g.index ? g.index.count : g.attributes.position.count) / 3; for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor!, 3]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, n[k] * w); a.needsUpdate = n[k] > 0; } }); }
    for (const l of this.sets.values()) for (const m of l) if (m) m.visible = m.count > 0;
    this.pull = Math.min(1, Math.max(.45, this.pull * (1 + (Math.sqrt(MOST / Math.max(faces, 1)) - 1) * .6)));
  }
}
