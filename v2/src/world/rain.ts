import * as THREE from 'three';
import { PHONE, rng } from '../util';
import { now, sheet } from './weather';
import { HANGAR, world } from './field';

const N = PHONE ? 1100 : 2400, L = 16, F = 7.5;
/** Falling rain: streaks in a box that goes with the eye. How long and which way they lean comes from how fast the eye itself moves. Near the ground, splashes. */
export class Rain {
  group = new THREE.Group(); private u = { at: { value: new THREE.Vector3() }, go: { value: new THREE.Vector3() }, off: { value: new THREE.Vector3() }, near: { value: .6 }, roof: { value: new THREE.Vector4() }, uDay: sheet.uDay, uVault: sheet.uVault, uNight: sheet.uNight, grey: { value: 1 } }; private was = new THREE.Vector3(); private v = new THREE.Vector3(); private d = new THREE.Vector3(); private s!: THREE.Mesh;
  constructor() {
    const r = rng(4), g = new THREE.InstancedBufferGeometry(), p = new Float32Array(N * 4); for (let i = 0; i < p.length; i++) p[i] = r(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('seed', new THREE.InstancedBufferAttribute(p, 4)); g.instanceCount = N; const h = HANGAR, c = world(h.u, h.v); this.u.roof.value.set(c.x, c.z, 0, 0);
    const ROOF = `bool under(vec3 p) { vec2 q = p.xz - roof.xy; float a = .2335, c = cos(a), s = sin(a); vec2 k = vec2(q.x * c - q.y * s, q.x * s + q.y * c); return abs(k.x) < 40.5 && abs(k.y) < 20.5 && p.y < 14.; }`;
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 seed; uniform vec3 at, go, off; uniform float near; uniform vec4 roof; varying float a, x; ${ROOF}
      void main() { vec3 p = (fract(seed.xyz - off) - .5) * ${(L * 2).toFixed(1)}; vec3 w = at + p; float sp = length(go), l = clamp(sp / 45., .12, 3.2); vec3 dir = go / max(sp, .01); vec3 q = w + dir * l * (position.y - .5); vec3 side = normalize(cross(dir, q - cameraPosition) + 1e-5); float d = length(q - cameraPosition);
        float wide = .0015 + d * .0010; q += side * wide * position.x; x = position.x; a = smoothstep(near, near * 1.8, length(p)) * (1. - smoothstep(${(L * .7).toFixed(1)}, ${L.toFixed(1)}, length(p))) * (.5 + .5 * seed.w) * mix(1., .42, smoothstep(10., 120., sp)); if (under(w) || q.y < 0.) a = 0.;
        gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); if (a <= 0.) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: `varying float a, x; uniform vec4 uDay; uniform float grey; uniform vec3 uVault; uniform vec2 uNight; void main() { gl_FragColor = vec4(vec3(1.9, 2., 2.1) * grey * (uVault + .05 * uNight.y), a * (1. - x * x) * .8 * uDay.w);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 7.5; this.group.add(o);
    // splashes: small rings that open and fade
    const k = new THREE.InstancedBufferGeometry(); k.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); k.setIndex([0, 2, 1, 0, 3, 2]); k.setAttribute('seed', g.getAttribute('seed')); k.instanceCount = PHONE ? 300 : 600; const t = this.time;
    this.s = new THREE.Mesh(k, new THREE.ShaderMaterial({ uniforms: { ...this.u, t }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 seed; uniform vec3 at; uniform float t; uniform vec4 roof; varying vec2 v; varying float age, far_; ${ROOF}
      void main() { float c = t * 2.6 + seed.w * 7., n = floor(c); age = c - n; vec2 r = fract(seed.xy + vec2(n * .618, n * .414) + sin(n * 12.9 + seed.zx * 78.) * .5); vec2 b = at.xz + (fract(r - at.xz / 28.) - .5) * 28.; v = position.xz; vec3 w = vec3(b.x, .03, b.y) + vec3(position.x, 0., position.z) * (.02 + .09 * age); far_ = distance(w, cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); if (under(w)) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: `varying vec2 v; varying float age, far_; uniform vec4 uDay; uniform float grey; uniform vec3 uVault; uniform vec2 uNight; void main() { float r = length(v), a = smoothstep(.55, .8, r) * (1. - smoothstep(.8, 1., r)) * (1. - age) * .55 * (1. - smoothstep(7., 14., far_)); if (a < .01) discard; gl_FragColor = vec4(vec3(1.7, 1.8, 1.9) * grey * (uVault + .05 * uNight.y), a * uDay.w);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.s.frustumCulled = false; this.s.renderOrder = .5; this.group.add(this.s); this.group.visible = false;
  }
  private time = { value: 0 };
  /** near: nothing falls closer to the eye than this (the cockpit). */
  update(cam: THREE.Camera, t: number, dt: number, near: number, wind: { x: number; z: number }) {
    const on = now.day.rain > 0 && now.lid > .02; this.group.visible = on; const e = cam.position; if (!on) { this.was.copy(e); return; }
    this.d.subVectors(e, this.was); this.was.copy(e); if (dt > 0 && this.d.length() < 500 * dt + 5) this.v.lerp(this.d.divideScalar(dt), .3); else this.v.multiplyScalar(dt > 0 ? 0 : 1);
    const u = this.u; u.at.value.copy(e); u.grey.value = now.day.grey; u.near.value = near; u.go.value.set(wind.x - this.v.x, -F - this.v.y, wind.z - this.v.z); // as the eye sees it fall
    // drops keep their own place in the world: what the eye moves through, less what they fell
    const b = L * 2; this.fell.x += wind.x * dt; this.fell.y -= F * dt; this.fell.z += wind.z * dt; u.off.value.set((e.x - this.fell.x) / b % 1, (e.y - this.fell.y) / b % 1, (e.z - this.fell.z) / b % 1); this.time.value = t % 1000; this.s.visible = e.y < 12;
  }
  private fell = new THREE.Vector3();
}
