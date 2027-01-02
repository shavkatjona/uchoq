import * as THREE from 'three';
import type { Flight } from '../sim/flight';
import { clamp } from '../maths';
import { sheet } from './weather';

/** What the wheels leave behind: smoke and dark rubber where they are spun up to the speed of the ground, dust on earth, a tail of spray on a wet runway. */
const N = 84, MARKS = 10;
export class Smoke {
  group = new THREE.Group(); private m: THREE.InstancedMesh; private a: { p: THREE.Vector3; v: THREE.Vector3; t: number; l: number; s: number; o: number; d: number }[] = []; private next = 0; private owed = [0, 0, 0];
  private info = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); private marks: THREE.Mesh[] = []; private line: (number | null)[] = [null, null, null]; private from = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]; private k = 0;
  constructor() {
    const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('info', this.info);
    const mat = new THREE.ShaderMaterial({ uniforms: { uVault: sheet.uVault, uNight: sheet.uNight }, transparent: true, depthWrite: false, vertexShader: `attribute vec3 info; varying vec2 v; varying vec3 i; void main() { v = uv * 2. - 1.; i = info; vec4 c = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.); float s = length(instanceMatrix[0].xyz), a = info.z * 6.28; c.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * s; gl_Position = projectionMatrix * c; }`,
      fragmentShader: `uniform vec3 uVault; uniform vec2 uNight; varying vec2 v; varying vec3 i; float h(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } float n(vec2 p) { vec2 f = fract(p), c = floor(p); f *= f * (3. - 2. * f); return mix(mix(h(c), h(c + vec2(1, 0)), f.x), mix(h(c + vec2(0, 1)), h(c + 1.), f.x), f.y); }
        void main() { float r = length(v), q = n(v * 2.2 + i.z * 37.) * .65 + n(v * 5. + i.z * 11.) * .35, a = smoothstep(1., .15, r + (q - .5) * .7) * i.x; if (a < .004) discard; gl_FragColor = vec4((i.y > 1.5 ? vec3(1.02, 1.08, 1.14) : mix(vec3(2.1, 2.16, 2.25), vec3(1.05, .84, .58), i.y)) * (uVault + .02 * uNight.y) * (.72 + .28 * v.y * .6 + .2 * q), a); #include <tonemapping_fragment>\n#include <colorspace_fragment>\n }`.replace('; #include', ';\n#include') });
    this.m = new THREE.InstancedMesh(g, mat, N); this.m.frustumCulled = false; this.m.renderOrder = 7; this.m.visible = false; this.group.add(this.m);
    for (let i = 0; i < N; i++) this.a.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 9, l: 1, s: 1, o: 0, d: 0 });
    const strip = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, .5), dark = new THREE.MeshBasicMaterial({ color: 0x0b0b0c, transparent: true, opacity: .42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -24 });
    for (let i = 0; i < MARKS; i++) { const q = new THREE.Mesh(strip, dark); q.visible = false; q.renderOrder = 1; this.marks.push(q); this.group.add(q); }
  }
  /** Nothing in the air and nothing on the ground. */
  clear() { for (const q of this.a) q.t = 9; for (const q of this.marks) q.visible = false; this.line = [null, null, null]; this.m.visible = false; }
  update(f: Flight, dt: number) {
    const sp = f.vel.length();
    for (let i = 0; i < 3; i++) {
      const at = f.foot[i], rub = f.rub[i], on = f.wow[i], paved = f.paved[i];
      // rubber on the paving
      const water = paved && f.wet > .6; if (i && on && paved && !water && rub > 6) { if (this.line[i] === null) { this.line[i] = this.k++ % MARKS; this.from[i].copy(at); } const q = this.marks[this.line[i]!], d = Math.hypot(at.x - this.from[i].x, at.z - this.from[i].z); q.visible = d > .1; q.position.copy(this.from[i]); q.position.y += .012; q.rotation.y = Math.atan2(at.x - this.from[i].x, at.z - this.from[i].z); q.scale.set(.3, 1, d); } else this.line[i] = null;
      const want = !on ? 0 : water ? (sp > 7 ? clamp((sp - 5) / 40) * (i ? 34 : 20) : 0) : paved ? (rub > 6 ? clamp((rub - 6) / 45) * (i ? 150 : 50) : 0) : sp > 6 ? clamp(sp / 45) * 26 * (1 - f.wet) : 0; /* wet soil gives no dust */ if (!want) { this.owed[i] = 0; continue; }
      this.owed[i] = Math.min(8, this.owed[i] + want * dt + (this.owed[i] === 0 ? 1 : 0));
      while (this.owed[i] >= 1) { this.owed[i]--; const q = this.a[this.next++ % N], r = Math.random; q.p.copy(at).addScaledVector(f.vel, -dt * r()); q.p.y += .25; q.v.copy(f.vel).multiplyScalar(.5 + .38 * r()); /* drawn along behind the jet, so that it is seen for a moment */ q.v.x += (r() - .5) * 2.4; q.v.z += (r() - .5) * 2.4; q.v.y = .5 + 1.3 * r(); q.t = 0; q.l = 1.5 + 1.7 * r(); q.s = 1 + .6 * r(); q.o = paved ? .34 + .3 * clamp(rub / 60) : .34; q.d = paved ? 0 : 1; if (water) { /* thrown up and back in a low fan, gone within a second */ const k = clamp(sp / 60); q.p.y -= .15; q.v.copy(f.vel).multiplyScalar(.3 + .35 * r()); q.v.x += (r() - .5) * 6; q.v.z += (r() - .5) * 5; q.v.y = 1 + 5 * k * r(); q.l = .6 + .75 * r(); q.s = .4 + .35 * r(); q.o = .22 + .24 * k; q.d = 2; } }
    }
    let any = false; for (let i = 0; i < N; i++) {
      const q = this.a[i]; if (q.t < q.l) { any = true; q.t += dt; const e = 1 - Math.exp(-dt * 1.3); q.v.x += (f.wind.x - q.v.x) * e; q.v.z += (f.wind.z - q.v.z) * e; q.v.y += (.25 - q.v.y) * e; q.p.addScaledVector(q.v, dt); }
      const k = clamp(q.t / q.l), s = k < 1 ? q.s + (q.d > 1 ? 2 : 4.4) * Math.sqrt(k) : 0; M.makeScale(s, s, s).setPosition(q.p); this.m.setMatrixAt(i, M); this.info.setXYZ(i, q.o * Math.min(1, q.t * 12) * (1 - k) ** 1.5, q.d, (i * .618) % 1);
    }
    this.m.visible = any; this.m.instanceMatrix.needsUpdate = this.info.needsUpdate = true;
  }
}
const M = new THREE.Matrix4();
