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
/** What his arms say to a pilot who rolls: come ahead, turn to the pilot's left or right, slow down, stop, engines off. */
export type Sign = '' | 'ahead' | 'left' | 'right' | 'slow' | 'stop' | 'cut';
/** Each arm of a sign at the time t: upper arm forward and out, forearm bent further and, where given, forward (minus). Angles as in the joints, for the right side; the left one is a mirror. */
const arms = (s: Sign, t: number): [number[], number[]] => {
  const o = .5 - .5 * Math.cos(t * 4.4), come = [.15, 1.32, .45 + 1.45 * o], out = [0, 1.52, 0], down = [0, .06, 0];
  return s === 'ahead' ? [come, come] : s === 'left' ? [out, come] : s === 'right' ? [come, out] : s === 'slow' ? [[.1, .42 + .5 * o, 0], [.1, .42 + .5 * o, 0]] : s === 'stop' ? [[.12, 2.68, 1.12], [.02, 2.68, 1.12]] : s === 'cut' ? [[.1, 1.2, 3.35, -.5 + .22 * Math.sin(t * 5)], down] : [down, down]; };
/** Corners closer than 3 cm become one. */
function coarse(g: THREE.BufferGeometry, olive: boolean, size: number) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color'), ix = g.index!, at = new Map<string, number>(), P: number[] = [], N: number[] = [], C: number[] = [], M: number[] = [], I: number[] = [], to: number[] = [], e = .03 / size; // packed corners have a measure of their own
  for (let i = 0; i < p.count; i++) { let [r, h, b] = [c.getX(i), c.getY(i), c.getZ(i)]; if (olive) { if (h > .08 && b < .05 && r > .08) { [r, h, b] = [.05, .062, .03]; } else if (b > r * 1.25 && b > .03) { const k = (r + h + b) / .17; [r, h, b] = [.062 * k, .074 * k, .034 * k]; } else if (r > .15 && h < .03) [r, h, b] = [.02, .022, .016]; }
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v / e)).join() + (r * 30 | 0) + ',' + (h * 30 | 0); let j = at.get(k); if (j === undefined) { at.set(k, j = M.length); P.push(0, 0, 0); N.push(0, 0, 0); C.push(r, h, b, c.itemSize > 3 ? c.getW(i) : 1); M.push(0); } P[j * 3] += p.getX(i); P[j * 3 + 1] += p.getY(i); P[j * 3 + 2] += p.getZ(i); N[j * 3] += n.getX(i); N[j * 3 + 1] += n.getY(i); N[j * 3 + 2] += n.getZ(i); M[j]++; to.push(j); }
  for (let i = 0; i < ix.count; i += 3) { const [a, b, d] = [to[ix.getX(i)], to[ix.getX(i + 1)], to[ix.getX(i + 2)]]; if (a !== b && b !== d && a !== d) I.push(a, b, d); } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P.map((v, i) => v / M[Math.floor(i / 3)]), 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.normalizeNormals(); o.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); o.setIndex(I); return o;
}
/** The crew chief: walks where he is sent, looks at you, salutes before you roll. Shapes come from tools/people.py. */
export class Chief {
  root = new THREE.Group(); goal = new THREE.Vector3(); face = new THREE.Vector3(); private p: Record<string, THREE.Object3D> = {}; private beat = 0; private go = 0; private hand = 0; private till = -1; private yaw = 0; private t = 0;
  constructor(parts: Record<string, THREE.Mesh>) {
    const g = this.p; for (const [n, [x, y, z]] of Object.entries(JOINTS)) for (const s of n === 'tors' ? [''] : ['L', 'R']) { const q = g[n + s] = new THREE.Group(), m = parts[n + s]; q.position.set(s === 'L' ? -x : x, y, z); m.position.sub(q.position); m.castShadow = true; q.add(m); }
    for (const s of ['L', 'R']) { g['fore' + s].position.sub(g['upper' + s].position); g['upper' + s].add(g['fore' + s]); g['shin' + s].position.sub(g['thigh' + s].position); g['thigh' + s].add(g['shin' + s]); g['upper' + s].position.sub(g.tors.position); g.tors.add(g['upper' + s]); this.root.add(g['thigh' + s]); } this.root.add(g.tors); this.hip = g.tors.position.y; this.stick();
  }
  private hip = 1; private wands: THREE.Mesh[] = []; private pose = [[0, 0, 0, 0], [0, 0, 0, 0]]; private say = 0;
  /** Shown to the pilot until it is changed; while he walks, the arms hang. */ sign: Sign = '';
  private stick() { const g = new THREE.CylinderGeometry(.021, .017, .34, 8).translate(0, -.56, -.02), m = new THREE.MeshStandardMaterial({ color: 0xff5a14, emissive: 0xff3c08, emissiveIntensity: 1.1, roughness: .5 }); for (const s of ['L', 'R']) { const q = new THREE.Mesh(g, m); q.visible = false; this.p['fore' + s].add(q); this.wands.push(q); } }
  put(at: THREE.Vector3, face: THREE.Vector3) { this.root.position.copy(at); this.goal.copy(at); this.face.copy(face); this.yaw = Math.atan2(at.x - face.x, at.z - face.z); this.till = -1; this.hand = 0; this.next = null; this.sign = ''; this.say = 0; }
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
    // marshalling
    this.say += clamp((this.sign && left < .4 && this.hand < .05 ? 1 : 0) - this.say, -2.5 * dt, 2.5 * dt); if (this.say > 0) { const q = this.say * this.say * (3 - 2 * this.say), a = arms(this.sign, this.t), e2 = 1 - Math.exp(-dt * 9); for (const i of [0, 1]) { const g = i ? 'L' : 'R', m = i ? -1 : 1, c = this.pose[i]; for (let j = 0; j < 4; j++) c[j] += ((a[i][j] ?? 0) - c[j]) * e2; const u = P['upper' + g].rotation, f = P['fore' + g].rotation; u.set(u.x * (1 - q) + c[0] * q, 0, u.z * (1 - q) + c[1] * q * m); f.set(f.x * (1 - q) + c[3] * q, 0, c[2] * q * m); } } for (const w of this.wands) w.visible = this.say > .02;
    P.tors.position.y = this.hip + .022 * Math.abs(Math.cos(this.beat)) * k - .012 * k; P.tors.rotation.set(-.05 * k + .006 * Math.sin(this.t * 1.5), .07 * s * k, sway);
  }
}
/** Pilots for the seats, wedges for the wheels, and the chief. */
export class People {
  private mat = paint(); private src: Record<string, THREE.Mesh> = {}; chief!: Chief;
  async load() { const g = await glb('land/people.glb'); g.updateMatrixWorld(true); const l: THREE.Mesh[] = []; g.traverse((o) => { if ((o as THREE.Mesh).isMesh) l.push(o as THREE.Mesh); }); for (const o of l) { const n = o.name || o.parent!.name, q = new THREE.Mesh(o.geometry, this.mat); q.name = n; o.matrixWorld.decompose(q.position, q.quaternion, q.scale); this.src[n] = q; } this.chief = this.another(); /* from copies: he moves the parts he is made of */ return this; }
  /** One more of them, for whoever walks about outside. */
  another() { return new Chief(this.parts()); }
  private parts() { return Object.fromEntries(Object.keys(this.src).map((n) => [n, this.copy(n)])); }
  /** For whoever walks about outside: far fewer faces, and in olive if he is a soldier. */
  passer(soldier: boolean) { const p = this.parts(); for (const n in p) { const k = n + soldier; p[n].geometry = this.thin.get(k) ?? this.thin.set(k, coarse(p[n].geometry, soldier, p[n].scale.x)).get(k)!; } return new Chief(p); } private thin = new Map<string, THREE.BufferGeometry>();
  private copy(n: string) { const q = this.src[n].clone(); q.castShadow = true; return q; }
  /** Somebody in each seat; `heads` turn with the pilot's look. */
  crew(s: Spec) { const g = new THREE.Group(), heads: THREE.Object3D[] = [], f14 = s.id === 'f14'; for (const e of f14 ? [s.eye, [0, 1.07, 6.75]] : [s.eye]) { const q = new THREE.Group(), h = this.copy(s.id === 'f35' ? 'headB' : 'headA'); q.position.set(e[0], e[1], e[2]); q.add(this.copy(f14 ? 'pilotC' : 'pilotS'), h); heads.push(h); g.add(q); } return { g, heads }; }
  chocks(s: Spec) { const g = new THREE.Group(); for (const x of [-1, 1]) { const q = this.copy('chock'); q.position.add(A.set(x * s.main[0], s.ground, s.main[1])); if (x < 0) q.quaternion.premultiply(Q.setFromAxisAngle(up, Math.PI)); g.add(q); } return g; }
  look(env: THREE.Texture, k: number) { if (this.mat.envMap === env) return; this.mat.envMap = env; this.mat.envMapIntensity = k; this.mat.needsUpdate = true; }
}
