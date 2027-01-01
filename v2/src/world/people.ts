import * as THREE from 'three';
import { glb } from '../util';
import { clamp } from '../maths';
import type { Spec } from '../jets/specs';

const up = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), Q = new THREE.Quaternion();
/** Colours stand in the corners of the mesh; the fourth number is 1 - metal (as in shop.ts). */
const paint = () => { const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: 1 }); m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 1. - vColor.a; roughnessFactor = mix(.82, .14, metalnessFactor);'); }; m.customProgramCacheKey = () => 'people'; return m; };
const turnTo = (from: number, to: number) => { let d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

/** Where the parts hang, metres from the ground between the feet, as in tools/people.py. */
const JOINTS: Record<string, [number, number, number]> = { tors: [0, .96, 0], upper: [.20, 1.43, .01], fore: [.235, 1.14, .01], thigh: [.09, .95, 0], shin: [.105, .52, -.01] };
/** The crew chief: walks where he is sent, looks at you, salutes before you roll. Shapes come from tools/people.py. */
export class Chief {
  root = new THREE.Group(); goal = new THREE.Vector3(); face = new THREE.Vector3(); private p: Record<string, THREE.Object3D> = {}; private beat = 0; private go = 0; private hand = 0; private till = -1; private yaw = 0; private t = 0;
  constructor(parts: Record<string, THREE.Mesh>) {
    const g = this.p; for (const [n, [x, y, z]] of Object.entries(JOINTS)) for (const s of n === 'tors' ? [''] : ['L', 'R']) { const q = g[n + s] = new THREE.Group(), m = parts[n + s]; q.position.set(s === 'L' ? -x : x, y, z); m.position.sub(q.position); m.castShadow = true; q.add(m); }
    for (const s of ['L', 'R']) { g['fore' + s].position.sub(g['upper' + s].position); g['upper' + s].add(g['fore' + s]); g['shin' + s].position.sub(g['thigh' + s].position); g['thigh' + s].add(g['shin' + s]); g['upper' + s].position.sub(g.tors.position); g.tors.add(g['upper' + s]); this.root.add(g['thigh' + s]); } this.root.add(g.tors); this.hip = g.tors.position.y;
  }
  private hip = 1;
  put(at: THREE.Vector3, face: THREE.Vector3) { this.root.position.copy(at); this.goal.copy(at); this.face.copy(face); this.yaw = Math.atan2(at.x - face.x, at.z - face.z); this.till = -1; this.hand = 0; this.next = null; }
  /** Raises his hand, then goes to `then`. */
  salute(then: THREE.Vector3) { this.till = this.t + 3.2; this.next = then; } private next: THREE.Vector3 | null = null;
  /** Right arm up round what lies on his shoulder, 0 to 1; call after update. */
  hold(k: number) { const u = this.p.upperR.rotation, f = this.p.foreR.rotation; u.set(u.x * (1 - k) + .95 * k, 0, u.z * (1 - k) + .22 * k); f.set(f.x * (1 - k) + 1.75 * k, 0, 0); }
  get near() { return this.root.position; }
  update(dt: number) {
    this.t += dt; if (this.next && this.t > this.till) { this.goal.copy(this.next); this.next = null; } const r = this.root, d = A.copy(this.goal).sub(r.position).setY(0), left = d.length(), want = left > .12 ? Math.min(1.45, left * 1.6 + .25) : 0; this.go += clamp(want - this.go, -3.5 * dt, 2.2 * dt);
    const to = left > .25 ? Math.atan2(-d.x, -d.z) : Math.atan2(r.position.x - this.face.x, r.position.z - this.face.z), e = turnTo(this.yaw, to); this.yaw += clamp(e, -2.6 * dt, 2.6 * dt); r.quaternion.setFromAxisAngle(up, this.yaw);
    if (left > .02 && Math.abs(e) < 1) r.position.addScaledVector(d.normalize(), Math.min(left, this.go * dt)); this.beat += this.go * dt / .74 * Math.PI;
    const k = clamp(this.go / 1.3), s = Math.sin(this.beat), still = 1 - k, sway = Math.sin(this.t * .7) * .012 * still; this.hand += clamp((this.t < this.till && left < .25 ? 1 : 0) - this.hand, -2.5 * dt, 2.8 * dt); const h = this.hand * this.hand * (3 - 2 * this.hand), P = this.p;
    for (const [n, w] of [['L', s], ['R', -s]] as const) { P['thigh' + n].rotation.x = .46 * w * k + .04 * k; P['shin' + n].rotation.x = -(.10 + .62 * clamp(Math.cos(this.beat) * (n === 'L' ? 1 : -1)) ** 1.5) * k; P['upper' + n].rotation.set(-.42 * w * k + .05, 0, (n === 'R' ? 1 : -1) * (.07 + .01 * Math.sin(this.t * 1.4))); P['fore' + n].rotation.set(.16 + .22 * k, 0, 0); }
    if (h > 0) { const u = P.upperR.rotation, f = P.foreR.rotation; u.set(u.x * (1 - h) + .55 * h, 0, u.z * (1 - h) + 1.42 * h); f.set(f.x * (1 - h), 0, 2.42 * h); }
    P.tors.position.y = this.hip + .022 * Math.abs(Math.cos(this.beat)) * k - .012 * k; P.tors.rotation.set(-.05 * k + .006 * Math.sin(this.t * 1.5), .07 * s * k, sway);
  }
}
/** Pilots for the seats, wedges for the wheels, and the chief. */
export class People {
  private mat = paint(); private src: Record<string, THREE.Mesh> = {}; chief!: Chief;
  async load() { const g = await glb('land/people.glb'); g.updateMatrixWorld(true); const l: THREE.Mesh[] = []; g.traverse((o) => { if ((o as THREE.Mesh).isMesh) l.push(o as THREE.Mesh); }); for (const o of l) { const n = o.name || o.parent!.name, q = new THREE.Mesh(o.geometry, this.mat); q.name = n; o.matrixWorld.decompose(q.position, q.quaternion, q.scale); this.src[n] = q; } this.chief = new Chief(this.src); return this; }
  private copy(n: string) { const q = this.src[n].clone(); q.castShadow = true; return q; }
  /** Somebody in each seat; `heads` turn with the pilot's look. */
  crew(s: Spec) { const g = new THREE.Group(), heads: THREE.Object3D[] = [], f14 = s.id === 'f14'; for (const e of f14 ? [s.eye, [0, 1.07, 6.75]] : [s.eye]) { const q = new THREE.Group(), h = this.copy(s.id === 'f35' ? 'headB' : 'headA'); q.position.set(e[0], e[1], e[2]); q.add(this.copy(f14 ? 'pilotC' : 'pilotS'), h); heads.push(h); g.add(q); } return { g, heads }; }
  chocks(s: Spec) { const g = new THREE.Group(); for (const x of [-1, 1]) { const q = this.copy('chock'); q.position.add(A.set(x * s.main[0], s.ground, s.main[1])); if (x < 0) q.quaternion.premultiply(Q.setFromAxisAngle(up, Math.PI)); g.add(q); } return g; }
  look(env: THREE.Texture, k: number) { if (this.mat.envMap === env) return; this.mat.envMap = env; this.mat.envMapIntensity = k; this.mat.needsUpdate = true; }
}
