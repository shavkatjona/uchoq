import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lit, misty } from './world/sky';
import type { Spec } from './jets/specs';
import type { Chief } from './world/people';

const YEL = 0xd29a0c, BLK = 0x17181a, ALU = 0x9aa0a2, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), up = V(0, 1, 0);
/** One for all ladders; it sees what people see round them (People.look). */
export const STEPS = lit(misty(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .48, metalness: .25 })));
/** The crew ladder: box rails, grooved steps that lie level, rubber feet, a padded bar on the cockpit's edge, grab rails. Own frame: y along the rails, +x toward the jet. */
function shape(len: number, lean: number) {
  const l: THREE.BufferGeometry[] = [], put = (g: THREE.BufferGeometry, c: number) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color(c); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.deleteAttribute('uv'); l.push(q); };
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, r = 0) => put(new THREE.BoxGeometry(w, h, d).rotateZ(r).translate(x, y, z), c), tube = (p: THREE.Vector3[], r: number, c: number, n = 14) => put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, false, 'centripetal'), n, r, 8), c);
  for (const z of [-.205, .205]) {
    box(0, len / 2, z, .062, len, .026, YEL); for (const y of [.14, .26, .38]) box(0, y, z, .0635, .06, .0275, BLK); box(-.008, .012, z, .10, .05, .05, BLK, lean); box(0, .05, z, .066, .07, .032, ALU);
    tube([V(-.01, len - .5, z * 1.07), V(-.05, len - .2, z * 1.1), V(-.05, len + .3, z * 1.1), V(0, len + .52, z * 1.1), V(.09, len + .50, z * 1.1), V(.13, len + .36, z * 1.1), V(.12, len + .05, z * 1.07)], .0145, YEL, 22);
    tube([V(0, len - .06, z), V(.02, len + .02, z), V(.1, len + .045, z), V(.19, len + .01, z), V(.215, len - .06, z)], .017, ALU); for (const y of [len - .5, len - .12]) box(-.01, y, z * 1.04, .05, .04, .03, ALU);
  }
  put(new THREE.CylinderGeometry(.03, .03, .5, 12).rotateX(Math.PI / 2).translate(.215, len - .07, 0), BLK);
  const n = Math.round(len / .3); for (let i = 1; i <= n; i++) { const y = i * len / (n + .35); box(0, y, 0, .072, .022, .388, ALU, lean); box(-Math.sin(lean) * .013, y + Math.cos(lean) * .013, 0, .066, .005, .36, BLK, lean); for (const z of [-.19, .19]) box(0, y - .022, z, .04, .03, .012, ALU, lean); }
  tube([V(-.034, .32, -.2), V(-.034, .95, .2)], .006, ALU, 2); tube([V(-.034, .32, .2), V(-.034, .95, -.2)], .006, ALU, 2);
  return mergeGeometries(l)!;
}
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), p0 = V(0, 0, 0), p1 = V(0, 0, 0), m = new THREE.Matrix4();
/** Stands at the jet, rides on the chief's shoulder, or lies on the floor. */
export class Ladder {
  root = new THREE.Group(); private at = V(0, 0, 0); private q = new THREE.Quaternion(); private len: number; private where: 'jet' | 'chief' | 'floor' = 'jet'; private from = V(0, 0, 0); private fq = new THREE.Quaternion(); private k = 1; private lay = V(0, 0, 0); private lq = new THREE.Quaternion();
  constructor(s: Spec, private jet: THREE.Object3D) {
    const y = s.ground, top = s.eye[1] - .42, x0 = -2.15, x1 = s.id === 'f14' ? -.86 : -1.12, d = V(x1 - x0, top - y, 0); this.len = d.length(); this.at.set(x0, y, s.eye[2] + .1); this.q.setFromUnitVectors(up, d.normalize());
    const g = new THREE.Mesh(shape(this.len, Math.atan2(x1 - x0, top - y)), STEPS); g.castShadow = g.receiveShadow = true; this.root.add(g); jet.add(this.root); this.home();
  }
  /** Back at the jet, at once. */
  home() { this.where = 'jet'; this.k = 1; this.jet.add(this.root); this.root.position.copy(this.at); this.root.quaternion.copy(this.q); }
  /** On the floor with its middle at `c`, rails along `dir`, at once. */
  drop(c: THREE.Vector3, dir: THREE.Vector3, scene: THREE.Object3D) { scene.attach(this.root); this.floor(c, dir); this.k = 1; this.root.position.copy(this.lay); this.root.quaternion.copy(this.lq); }
  get done() { return this.k >= 1; } get place() { return this.where; }
  private move(w: 'jet' | 'chief' | 'floor') { this.where = w; this.k = 0; this.from.copy(this.root.position); this.fq.copy(this.root.quaternion); }
  private floor(c: THREE.Vector3, dir: THREE.Vector3) { const f = dir.clone().setY(0).normalize(); m.makeBasis(V(0, 1, 0), f, V(0, 1, 0).cross(f)); this.where = 'floor'; this.lq.setFromRotationMatrix(m); this.lay.copy(c).addScaledVector(f, -this.len / 2).setY(.05); }
  private twin: THREE.Object3D | null = null;
  /** For a flight seen again: the jet as it was then, with the ladder at it or without. What the ladder does now stays as it is; null ends it. */
  recall(on: boolean | null) { const here = this.root.parent === this.jet; if (on && !here && !this.twin) { this.twin = this.root.clone(); this.twin.position.copy(this.at); this.twin.quaternion.copy(this.q); this.jet.add(this.twin); } if (this.twin) this.twin.visible = !!on && !here; this.root.visible = on === null || (on ? here : !here); }
  lift(scene: THREE.Object3D) { scene.attach(this.root); this.move('chief'); }
  put(c: THREE.Vector3, dir: THREE.Vector3) { this.move('floor'); this.floor(c, dir); }
  set() { this.jet.updateWorldMatrix(true, false); this.move('jet'); }
  update(dt: number, c: Chief) {
    if (this.where === 'jet' && this.k >= 1) { if (this.root.parent !== this.jet) this.home(); return; } if (this.where === 'floor' && this.k >= 1) return; this.k = Math.min(1, this.k + dt / 1.3); const k = this.k * this.k * (3 - 2 * this.k);
    if (this.where === 'chief') { const f = V(0, .1, -1).normalize().applyQuaternion(c.root.quaternion), r = V(1, 0, 0).applyQuaternion(c.root.quaternion); m.makeBasis(r, f, r.clone().cross(f)); q1.setFromRotationMatrix(m); p1.copy(c.root.position).addScaledVector(r, .255).addScaledVector(f, -this.len * .46).add(V(0, 1.33, 0)); }
    else if (this.where === 'floor') { p1.copy(this.lay); q1.copy(this.lq); } else { p1.copy(this.at).applyMatrix4(this.jet.matrixWorld); this.jet.getWorldQuaternion(q0); q1.copy(q0).multiply(this.q); }
    this.root.position.copy(p0.copy(this.from).lerp(p1, k)); this.root.position.y += Math.sin(k * Math.PI) * (this.where === 'floor' ? 0 : .12); this.root.quaternion.copy(this.fq).slerp(q1, k);
    if (this.where === 'chief' || this.k < 1) c.hold(this.where === 'chief' ? k : 1 - k);
  }
}
/** What the chief does with the ladder: takes it off the jet, lays it aside, and brings it again. */
export class Errand {
  private i = 0; private plan: { go?: THREE.Vector3; act?: () => void; when?: () => boolean }[] = []; private told = false;
  constructor(private c: () => Chief) {}
  clear() { this.plan = []; this.i = 0; this.told = false; } get busy() { return this.i < this.plan.length; }
  /** One more way to go when all is done. */
  last(go: THREE.Vector3) { this.plan[this.plan.length - 1] = { go }; if (this.i === this.plan.length - 1) this.told = false; }
  begin(plan: Errand['plan']) { this.clear(); this.plan = plan; }
  update(l: Ladder, near: number) {
    const s = this.plan[this.i]; if (!s) return; if (!this.told) { if (s.go) this.c().goal.copy(s.go); if (s.act) { s.act(); } this.told = true; return; }
    const c = this.c(); if (s.go && Math.hypot(c.near.x - s.go.x, c.near.z - s.go.z) > near) return; if (!l.done || s.when && !s.when()) return; this.i++; this.told = false;
  }
}
