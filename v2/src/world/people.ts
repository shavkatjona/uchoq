import * as THREE from 'three';
import * as Skel from 'three/addons/utils/SkeletonUtils.js';
import { glb, tex } from '../util';
import { clamp } from '../maths';
import { spot } from './contact';
import { lit, misty } from './sky';
import { STEPS } from '../ladder';
import type { Spec } from '../jets/specs';

/** People: real bodies, clothes and faces from tools/folk.py, moved by bones whose axes stand straight while the arms hang. Right is +x, ahead is -z. */
const up = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3(), Q = new THREE.Quaternion(), P = new THREE.Quaternion(), M = new THREE.Matrix4();
const turnTo = (from: number, to: number) => { let d = (to - from) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
type Kind = 'chief' | 'man' | 'pilot'; type Bones = Record<string, THREE.Bone>;

/** Skin, told from cloth by its colour: pores and fine lines seen from near, and light that goes in and comes out red where the shade begins. Fades within three metres, so it costs nothing to see on a small screen further off. By judgement. */
const skinned = (m: THREE.MeshStandardMaterial) => {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFace; varying vec3 vBody, vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBody = position; vFace = aFace;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vBody, vFace; float fleshy = 0.;
      float h31(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
      float grain(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 c = diffuseColor.rgb; fleshy = smoothstep(1.25, 1.5, c.r / max(c.g, .01)) * smoothstep(3.6, 2.6, c.r / max(c.g, .01)) * smoothstep(1.12, 1.35, c.g / max(c.b, .01)) * smoothstep(.06, .12, c.r);
        /* a grown man's face: shaved this morning, folds beside the mouth, weather on cheeks and nose. vFace is measured from the head's joint: eyes at .042, tip of the nose .005, mouth -.035, chin -.065; the face looks to -z */
        float age = fleshy * smoothstep(9., 4., length(vViewPosition)) * smoothstep(.01, -.03, vFace.z) * step(-.16, vFace.y); if (age > .01) { float x = abs(vFace.x), y = vFace.y, lips = smoothstep(.030, .022, x) * smoothstep(.013, .008, abs(y + .036));
          float cheek = -.016 + .75 * max(0., x - .030), beard = smoothstep(cheek + .010, cheek - .010, y) * smoothstep(-.115, -.085, y) * (1. - lips), hair = mix(.5, grain(vFace * 1500.), smoothstep(2.2, .9, length(vViewPosition)));
          float fold = smoothstep(.0050, .0, abs(x - (.019 + (-.004 - y) * .42))) * smoothstep(-.046, -.034, y) * smoothstep(.004, -.008, y);
          float arch = .0560 + .004 * smoothstep(.012, .036, x) - .009 * smoothstep(.036, .056, x), brow = smoothstep(.0052, .0022, abs(y - arch)) * smoothstep(.011, .017, x) * smoothstep(.056, .044, x) * (.55 + .45 * grain(vec3(vFace.x * 1500. + y * 900., y * 260., 3.)));
          float red = smoothstep(.032, .0, length(vec2(x - .042, y - .006))) + smoothstep(.018, .0, length(vec2(x, y - .004)));
          diffuseColor.rgb *= mix(vec3(1.), vec3(.50, .56, .64), age * beard * (.38 + .62 * hair)) * mix(vec3(1.), vec3(.70, .58, .54), age * fold * .7) * mix(vec3(1.), vec3(1.02, .86, .82), age * min(red, 1.) * .7) * mix(vec3(1.), vec3(.88, .83, .78), age) * mix(vec3(1.), vec3(.13, .11, .10), age * brow * .85); roughnessFactor = min(1., roughnessFactor + .12 * age * beard); }
        float near = fleshy * smoothstep(3., 1., length(vViewPosition)) * smoothstep(.12, .55, dot(normal, normalize(vViewPosition)));
        if (near > .01) { vec3 q = vBody * 620.; float e = .55, a = grain(q) + .5 * grain(q * 2.3); vec3 g = vec3(grain(q + vec3(e, 0, 0)) + .5 * grain((q + vec3(e, 0, 0)) * 2.3) - a, grain(q + vec3(0, e, 0)) + .5 * grain((q + vec3(0, e, 0)) * 2.3) - a, grain(q + vec3(0, 0, e)) + .5 * grain((q + vec3(0, 0, e)) * 2.3) - a); g = mat3(viewMatrix) * g; normal = normalize(normal - (g - normal * dot(g, normal)) * .14 * near); diffuseColor.rgb *= 1. + (a - .75) * .16 * near; roughnessFactor = clamp(roughnessFactor - .10 * near + (a - .75) * .22 * near, .3, 1.); } }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      if (fleshy > .01) { float d = dot(normal, directionalLights[0].direction), b = smoothstep(-.30, .05, d) * smoothstep(.45, .05, d); reflectedLight.directDiffuse += directLight.color * material.diffuseColor * vec3(.026, .012, .007) * b * fleshy; /* directLight still holds the sun as it falls here, so nothing glows under a helmet or a cap */ }
      #endif`);
  }; m.customProgramCacheKey = () => 'skinned'; return m;
};
/** Each corner's place in metres from the head's joint at rest: the files hold places as whole numbers of a scale of their own. */
const faced = (m: THREE.SkinnedMesh) => { const g = m.geometry, i = m.skeleton.bones.findIndex((b) => b.name === 'head'); if (g.attributes.aFace || i < 0) return; const p = g.attributes.position, a = new Float32Array(p.count * 3), v = new THREE.Vector3(); for (let k = 0; k < p.count; k++) v.fromBufferAttribute(p, k).applyMatrix4(m.skeleton.boneInverses[i]).toArray(a, k * 3); g.setAttribute('aFace', new THREE.BufferAttribute(a, 3)); };
/** One person's body with its bones; far away a mesh with fewer faces hangs on the same bones. */
class Folk {
  root = new THREE.Group(); b: Bones = {}; private near!: THREE.SkinnedMesh; private far: THREE.SkinnedMesh | null = null;
  constructor(src: THREE.Object3D, thin: THREE.Object3D | null, mat: THREE.Material, size = 1) {
    const s = Skel.clone(src); s.traverse((o) => { if ((o as THREE.Bone).isBone) this.b[o.name] = o as THREE.Bone; if ((o as THREE.SkinnedMesh).isSkinnedMesh) this.near = o as THREE.SkinnedMesh; }); this.root.add(s); this.root.scale.setScalar(size);
    if (thin) { let t!: THREE.SkinnedMesh; thin.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) t = o as THREE.SkinnedMesh; }); const f = this.far = new THREE.SkinnedMesh(t.geometry, mat); f.bindMode = t.bindMode; f.bind(new THREE.Skeleton(t.skeleton.bones.map((q) => this.b[q.name]), t.skeleton.boneInverses), t.bindMatrix); f.visible = false; this.near.parent!.add(f); f.position.copy(t.position); f.quaternion.copy(t.quaternion); f.scale.copy(t.scale); }
    for (const m of [this.near, this.far]) if (m) { faced(m); m.material = mat; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; }
  }
  /** Which of the two is drawn. */
  coarse(k: boolean, shade = true) { if (this.far) { this.far.visible = k; this.near.visible = !k; this.far.castShadow = shade; } }
  set(n: string, x: number, y = 0, z = 0) { this.b[n].rotation.set(x, y, z); }
  /** Bends an arm or a leg so that its end stands at `to` (in the axes of the root); the joint between points to `pole`. */
  reach(s: 'L' | 'R', to: THREE.Vector3, pole: THREE.Vector3, k = 1, leg = false) {
    const u = this.b[(leg ? 'thigh' : 'upper') + s], f = this.b[(leg ? 'shin' : 'fore') + s], h = this.b[(leg ? 'foot' : 'hand') + s], own = u.parent!; if (k <= 0) return; this.root.updateWorldMatrix(true, false); own.updateWorldMatrix(true, false); M.copy(own.matrixWorld).invert().multiply(this.root.matrixWorld);
    const a = f.position.length(), b = h.position.length(), t = A.copy(to).applyMatrix4(M).sub(u.position), d = Math.min(t.length(), (a + b) * .998), e = t.normalize(), c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), q = B.copy(pole).transformDirection(M), n = q.addScaledVector(e, -q.dot(e)).normalize(), mid = N.copy(e).multiplyScalar(a * c).addScaledVector(n, a * Math.sqrt(1 - c * c));
    const q1 = new THREE.Quaternion().setFromUnitVectors(D.copy(f.position).normalize(), mid.clone().normalize()), q2 = new THREE.Quaternion().setFromUnitVectors(D.copy(h.position).normalize(), e.clone().multiplyScalar(d).sub(mid).normalize().applyQuaternion(P.copy(q1).invert())); u.quaternion.slerp(q1, k); f.quaternion.slerp(q2, k);
  }
  /** Fingers: 0 half bent, 1 a fist, -.45 straight. */
  grip(s: 'L' | 'R', k: number) { const m = s === 'L' ? 1 : -1; this.set('fist' + s, .1 * k, 0, m * 1.15 * k); this.set('tips' + s, 0, 0, m * 1.35 * k); this.set('thumb' + s, .5 * k, m * .5 * k, 0); }
}

/** Angles of a leg over one stride, from the heel's touch: hip, knee, ankle in degrees, as measured in walking people. */
const GAIT = { hip: [30, 28, 20, 11, 2, -7, -12, -8, 6, 21, 31, 33], knee: [5, 16, 18, 13, 7, 6, 15, 42, 62, 53, 23, 4], foot: [0, -7, 0, 5, 9, 12, 4, -17, -8, 0, 2, 1] };
const wave = (l: number[], t: number) => { const n = l.length, x = ((t % 1) + 1) % 1 * n, i = Math.floor(x), f = x - i, a = l[(i + n - 1) % n], b = l[i], c = l[(i + 1) % n], d = l[(i + 2) % n]; return (b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))) * Math.PI / 180; };

/** What his arms say to a pilot who rolls: come ahead, turn to the pilot's left or right, slow down, stop, engines off. */
export type Sign = '' | 'ahead' | 'left' | 'right' | 'slow' | 'stop' | 'cut';
/** Each arm of a sign at the time t: upper arm forward and out, forearm bent further and, where given, forward (minus). Angles as in the joints, for the right side; the left one is a mirror. */
const arms = (s: Sign, t: number): [number[], number[]] => {
  const o = .5 - .5 * Math.cos(t * 4.4), come = [.15, 1.32, .45 + 1.45 * o], out = [0, 1.52, 0], down = [0, .06, 0];
  return s === 'ahead' ? [come, come] : s === 'left' ? [out, come] : s === 'right' ? [come, out] : s === 'slow' ? [[.1, .42 + .5 * o, 0], [.1, .42 + .5 * o, 0]] : s === 'stop' ? [[.12, 2.68, 1.12], [.02, 2.68, 1.12]] : s === 'cut' ? [[.1, 1.2, 3.35, -.5 + .22 * Math.sin(t * 5)], down] : [down, down]; };
/** How somebody stands who has nothing to do. */
export type Ease = 'down' | 'hips' | 'folded' | 'point' | 'talk';

/** Somebody who walks where he is sent, looks at you, salutes before you roll. */
export class Chief {
  root: THREE.Group; goal = new THREE.Vector3(); face = new THREE.Vector3(); private beat = Math.random() * 6; private go = 0; private hand = 0; private till = -1; private yaw = 0; private t = Math.random() * 50; private f: Folk; private tall: number; private look = [0, 0]; private glance = [0, 0, 0]; private pose = [[0, 0, 0, 0], [0, 0, 0, 0]]; private say = 0; private wands: THREE.Mesh[] = []; private legs: [number, number, number]; private soles: THREE.Mesh[] = [];
  /** Shown to the pilot until it is changed; while he walks, the arms hang. */ sign: Sign = ''; ease: Ease = 'down'; private eased = 0;
  constructor(f: Folk) { this.f = f; this.root = f.root; const b = f.b; this.tall = b.pelvis.position.y; this.legs = [-b.shinL.position.y, -b.footL.position.y, this.tall + b.thighL.position.y + b.shinL.position.y + b.footL.position.y]; this.stick(); for (const s of ['L', 'R']) { const q = spot(.24, .46, .62); q.name = s; this.soles.push(q); this.root.add(q); } const q = spot(1.05, .95, .30); q.position.y = .011; this.root.add(q); }
  private stick() { const g = new THREE.CylinderGeometry(.021, .017, .34, 12).rotateX(-.35).translate(0, -.215, -.045), m = new THREE.MeshStandardMaterial({ color: 0xd9481a, emissive: 0xff3c08, emissiveIntensity: .5, roughness: .45 }); for (const s of ['L', 'R']) { const q = new THREE.Mesh(g, m); q.visible = false; this.f.b['hand' + s].add(q); this.wands.push(q); } }
  coarse(k: boolean, shade = true) { this.f.coarse(k, shade); for (const q of this.soles) q.visible = shade; }
  put(at: THREE.Vector3, face: THREE.Vector3) { this.root.position.copy(at); this.goal.copy(at); this.face.copy(face); this.yaw = Math.atan2(at.x - face.x, at.z - face.z); this.till = -1; this.hand = 0; this.next = null; this.sign = ''; this.say = 0; }
  /** Raises his hand, then goes to `then`. */
  salute(then: THREE.Vector3) { this.till = this.t + 3.2; this.next = then; } private next: THREE.Vector3 | null = null;
  /** Right arm up round what lies on his shoulder, 0 to 1; call after update. */
  hold(k: number) { const u = this.f.b.upperR.rotation, f = this.f.b.foreR.rotation; u.set(u.x * (1 - k) + .95 * k, 0, u.z * (1 - k) + .22 * k); f.set(f.x * (1 - k) + 1.75 * k, 0, 0); this.f.grip('R', -.1 + .6 * k); }
  get near() { return this.root.position; }
  update(dt: number) {
    this.t += dt; if (this.next && this.t > this.till) { this.goal.copy(this.next); this.next = null; } const r = this.root, F = this.f, b = F.b, t = this.t, d = A.copy(this.goal).sub(r.position).setY(0), left = d.length(), want = left > .12 ? Math.min(1.4, left * 1.6 + .25) : 0; this.go += clamp(want - this.go, -3.2 * dt, 1.9 * dt);
    const to = left > .25 ? Math.atan2(-d.x, -d.z) : Math.atan2(r.position.x - this.face.x, r.position.z - this.face.z), e = turnTo(this.yaw, to), still0 = left < .25, idle = still0 && Math.abs(e) < .5 && this.go < .1; /* the head turns first, the body when it must */ if (!idle || this.sign) this.yaw += clamp(e, -2.4 * dt, 2.4 * dt); r.quaternion.setFromAxisAngle(up, this.yaw);
    if (left > .02 && Math.abs(e) < 1) r.position.addScaledVector(d.normalize(), Math.min(left, this.go * dt)); const turning = still0 && !idle ? clamp(Math.abs(e)) * .35 : 0, k = clamp(Math.max(this.go / 1.25, turning)), step = (this.legs[0] + this.legs[1]) * .74 * Math.max(.35, k) * r.scale.x; this.beat += (this.go + turning) * dt / step / 2;
    const q = 1 - k, sl = Math.sin(t * .33 + Math.sin(t * .13) * 2), rest = q * clamp(sl * 1.6, -1, 1), breath = Math.sin(t * 1.35), turn = Math.sin(this.beat * Math.PI * 2);
    // legs as they swing; standing, the weight goes now on one, now on the other
    let low = 1e9; for (const [s, o, m] of [['L', 0, -1], ['R', .5, 1]] as const) {
      const p = this.beat + o, lax = clamp(-rest * m), h = wave(GAIT.hip, p) * k + .20 * lax, n = wave(GAIT.knee, p) * k + .03 * q + .36 * lax, a = wave(GAIT.foot, p) * k + .16 * lax; F.set('thigh' + s, h, -m * .10 * q, m * .035 * q - rest * .045); F.set('shin' + s, -n); const sole = h - n; F.set('foot' + s, a - sole * q); F.set('toes' + s, clamp(-(sole + a) - .12) * .9 * k);
      const [l1, l2, l3] = this.legs, ank = -l1 * Math.cos(h) - l2 * Math.cos(sole), g = sole * k + a; for (const z of [.05, -.13]) low = Math.min(low, ank - l3 * Math.cos(g) - z * Math.sin(g)); }
    b.pelvis.position.y = -low + (b.thighL.position.y * -1); b.pelvis.position.x = rest * .028 + Math.cos(this.beat * Math.PI * 2 - .6) * -.018 * k; F.set('pelvis', -.03 * k, turn * -.07 * k, rest * .05); F.set('belly', .01 + .006 * breath, turn * .05 * k, -rest * .045); F.set('chest', -.02 * k + .008 * breath, turn * .11 * k, -rest * .03);
    for (const q of this.soles) { const m = q.name === 'L' ? -1 : 1, p = this.beat + (m < 0 ? 0 : .5), h = b['thigh' + q.name].rotation.x + b.pelvis.rotation.x, n = h + b['shin' + q.name].rotation.x, y = b.pelvis.position.y + b.thighL.position.y - this.legs[0] * Math.cos(h) - this.legs[1] * Math.cos(n) - this.legs[2]; q.position.set(m * .135 + b.pelvis.position.x, .012, -this.legs[0] * Math.sin(h) - this.legs[1] * Math.sin(n) - .035); (q.material as THREE.MeshBasicMaterial).opacity = .62 * clamp(1 - y / .14); void p; }
    // where he looks: to the one he faces, now and then past him
    if (t > this.glance[2]) this.glance = Math.random() < .55 ? [0, 0, t + 3 + Math.random() * 5] : [(Math.random() - .5) * 1.1, (Math.random() - .5) * .25, t + .9 + Math.random() * 1.6]; const see = B.copy(left > .6 ? this.goal : this.face).sub(r.position), ly = left > .6 ? this.glance[0] * .6 : clamp(turnTo(this.yaw, Math.atan2(-see.x, -see.z)), -1.15, 1.15) + this.glance[0] * (this.sign ? 0 : .8), lx = left > .6 ? -.08 : clamp((this.face.y > .8 ? this.face.y - 1.6 : 0) / Math.max(1, Math.hypot(see.x, see.z)), -.4, .5) + this.glance[1], w = 1 - Math.exp(-dt * 5); this.look[0] += (ly - this.look[0]) * w; this.look[1] += (lx - this.look[1]) * w; F.set('neck', this.look[1] * .4, this.look[0] * .4 - turn * .04 * k, 0); F.set('head', this.look[1] * .6 + .02 * k, this.look[0] * .6 - turn * .05 * k, rest * .03);
    this.hand += clamp((t < this.till && left < .25 ? 1 : 0) - this.hand, -2.5 * dt, 2.8 * dt); const h = this.hand * this.hand * (3 - 2 * this.hand);
    for (const [s, o, m] of [['L', .5, -1], ['R', 0, 1]] as const) { const c = Math.cos((this.beat + o - .06) * Math.PI * 2); F.set('clav' + s, 0, 0, m * .012 * breath * q); F.set('upper' + s, (.36 * c + .02) * k + .03 * q, 0, m * (.05 + .012 * breath)); F.set('fore' + s, (.34 + .2 * c) * k + .12 * q, 0, 0); F.set('hand' + s, 0, 0, 0); F.grip(s, -.1); }
    // at ease
    this.eased += clamp((this.ease !== 'down' && k < .05 && !this.sign && this.hand < .05 ? 1 : 0) - this.eased, -2 * dt, 1.4 * dt); if (this.eased > 0) { const g = this.eased * this.eased * (3 - 2 * this.eased), y = this.tall, V = (x: number, h: number, z: number) => new THREE.Vector3(x, h, z), talk = Math.sin(t * 2.1) * Math.sin(t * .43); if (this.ease === 'hips') for (const [s, m] of [['L', -1], ['R', 1]] as const) { F.reach(s, V(m * .205 + b.pelvis.position.x, y + .09, -.02), V(m, 0, .55), g); F.b['hand' + s].rotation.set(.5 * g, 0, -m * 1.1 * g); F.grip(s, .2 * g); } else if (this.ease === 'folded') { F.reach('R', V(-.10, y + .285, -.265), V(.7, -.9, .15), g); F.reach('L', V(.10, y + .235, -.245), V(-.7, -.9, .15), g); F.b.handR.rotation.set(0, 0, -.5 * g); F.b.handL.rotation.set(0, 0, .5 * g); for (const s of ['L', 'R'] as const) F.grip(s, -.1 - .2 * g); } else if (this.ease === 'point') { F.reach('R', V(.22, y + .50 + talk * .02, -.52), V(.5, -1, .1), g); F.grip('R', -.1 - .2 * g); } else { F.reach('R', V(.17, y + .17 + .05 * talk, -.33 - .03 * talk), V(.5, -1, .5), g); F.b.handR.rotation.set(.1, 1.2 * g, 0); F.grip('R', -.15); } }
    if (h > 0) { F.reach('R', A.set(.222, 1.585 + b.pelvis.position.y - this.tall, -.085), new THREE.Vector3(1, -.35, -.1), h); b.handR.rotation.set(.1 * h, 0, .6 * h); F.grip('R', -.1 - .32 * h); }
    // marshalling
    this.say += clamp((this.sign && left < .4 && this.hand < .05 ? 1 : 0) - this.say, -2.5 * dt, 2.5 * dt); if (this.say > 0) { const g = this.say * this.say * (3 - 2 * this.say), a = arms(this.sign, t), e2 = 1 - Math.exp(-dt * 9); for (const i of [0, 1]) { const s = i ? 'L' : 'R', m = i ? -1 : 1, c = this.pose[i]; for (let j = 0; j < 4; j++) c[j] += ((a[i][j] ?? 0) - c[j]) * e2; const u = b['upper' + s].rotation, f = b['fore' + s].rotation, lift = clamp((c[1] - 1) / 1.6) * .45; /* the collar bone carries a high arm */ b['clav' + s].rotation.z += lift * g * m; u.set(u.x * (1 - g) + c[0] * g, 0, u.z * (1 - g) + (c[1] - lift) * g * m); f.set(f.x * (1 - g) + c[3] * g, 0, c[2] * g * m); F.grip(s, -.1 + .62 * g); } } for (const w of this.wands) w.visible = this.say > .02;
  }
}
/** Pilots for the seats, wedges for the wheels, the chief, and whoever is about outside. */
export class People {
  private src: Record<string, THREE.Object3D> = {}; private mats: Record<string, THREE.MeshStandardMaterial> = {}; private wedge!: THREE.Mesh; private wood = misty(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, metalness: 0 })); chief!: Chief; private n = 0;
  /** The wedges, which lie under the wheels in the garage too. */
  async load() {
    const g = await glb('land/chock.glb'); g.updateMatrixWorld(true); g.traverse((o) => { if ((o as THREE.Mesh).isMesh && (o.name === 'chock' || o.parent!.name === 'chock')) { const q = this.wedge = new THREE.Mesh((o as THREE.Mesh).geometry, this.wood); o.matrixWorld.decompose(q.position, q.quaternion, q.scale); q.castShadow = true; } }); return this;
  }
  private seats: (() => void)[] = []; private here?: Promise<this>;
  /** The people themselves: nobody stands in the garage, so they come once it is on the screen. */
  come() { return this.here ??= this.fetch(); }
  private async fetch() {
    await Promise.all((['chief', 'man', 'pilot'] as Kind[]).map(async (k) => { const [a, b, c, n, r] = await Promise.all([glb(`land/${k}.glb`), glb(`land/${k}-far.glb`), tex(`land/${k}-c.webp`, { srgb: true }), tex(`land/${k}-n.webp`), tex(`land/${k}-r.webp`)]); this.src[k] = a; this.src[k + '-far'] = b; this.mats[k] = lit(misty(skinned(new THREE.MeshStandardMaterial({ map: c, normalMap: n, aoMap: r, roughnessMap: r, metalnessMap: r, metalness: 1, roughness: 1, aoMapIntensity: .6, alphaTest: .5, alphaToCoverage: true })))); }));
    this.chief = this.another(); this.chief.coarse(true); for (const f of this.seats) f(); this.seats = []; return this; }
  private body(k: Kind, size = 1) { return new Folk(this.src[k], this.src[k + '-far'], this.mats[k], size); }
  /** One more of them, for whoever walks about outside. */
  another() { return new Chief(this.body('chief')); }
  passer(soldier: boolean) { return new Chief(this.body(soldier ? 'man' : 'chief', .97 + (this.n++ * 37 % 9) * .009)); }
  /** Somebody in each seat; `heads` turn with the pilot's look. */
  crew(s: Spec) {
    const g = new THREE.Group(), heads: ((x: number, y: number) => void)[] = [], f14 = s.id === 'f14', sit = () => { /* the jet that loads first gets its people later, when it already stands on the field: they are placed away from it, or they would sit hundreds of metres off */ const jet = g.parent; g.removeFromParent(); g.updateMatrixWorld(true); for (const [i, e] of (f14 ? [s.eye, [0, 1.07, 6.75]] : [s.eye]).entries()) { const f = this.body('pilot'), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), b = f.b; g.add(f.root);
      f.set('pelvis', .30); f.set('belly', -.02); f.set('chest', -.05); f.set('neck', -.10); f.set('head', -.13); for (const m of [-1, 1]) { const q = m < 0 ? 'L' : 'R'; f.set('thigh' + q, 1.42, 0, m * .09); f.set('shin' + q, -1.12); f.set('foot' + q, .28); f.set('clav' + q, 0, m * .06, 0); }
      // the eyes come to where the seat has them
      f.root.updateMatrixWorld(true); const eye = V(0, 1.625, -.133).sub(V(0, 1.583, -.047)).applyMatrix4(b.head.matrixWorld), at = V(0, 0, 0).sub(eye); f.root.position.set(e[0], e[1], e[2]).add(at); const hand = (q: 'L' | 'R', x: number, y: number, z: number) => { f.reach(q, V(x, y, z).sub(at), V(q === 'L' ? -1 : 1, -.9, .25)); f.grip(q, .62); }; if (i) { hand('L', -.14, -.50, -.34); hand('R', .14, -.50, -.34); } else { hand('L', -.36, -.45, -.36); if (f14) hand('R', .05, -.44, -.46); else hand('R', .36, -.43, -.37); }
      heads.push((x, y) => b.head.rotation.set(x - .13, y, 0)); } jet?.add(g); }; if (this.chief) sit(); else this.seats.push(sit); return { g, heads }; }
  chocks(s: Spec) { const g = new THREE.Group(); for (const x of [-1, 1]) { const q = this.wedge.clone(); q.position.add(A.set(x * s.main[0], s.ground, s.main[1])); if (x < 0) q.quaternion.premultiply(Q.setFromAxisAngle(up, Math.PI)); g.add(q); } return g; }
  look(env: THREE.Texture, k: number) { for (const m of [...Object.values(this.mats), this.wood, STEPS]) { if (m.envMap === env) continue; m.envMap = env; m.envMapIntensity = k; m.needsUpdate = true; } }
}
