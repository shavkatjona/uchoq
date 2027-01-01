import * as THREE from 'three';
import { PHONE, rng } from '../util';
import { AIR, air } from './sky';
import { now } from './weather';

const END = `
        #include <tonemapping_fragment>
        #include <colorspace_fragment>`;
/** Rooks in loose flocks, and a few kites that sail round on still wings. Seven triangles a bird, all moved on the graphics chip. They keep away from the runway. Kinds and numbers are judgement. */
export class Birds {
  mesh: THREE.Mesh; private t = { value: 0 };
  constructor() {
    const r = rng(77), g = new THREE.InstancedBufferGeometry();
    // nose along x, wings along z: body, tail, two parts to each wing; w tells how far out on the wing
    const P: number[] = [], W: number[] = [], tri = (...a: [number, number, number, number][]) => { for (const q of a) { P.push(q[0], q[1], q[2]); W.push(q[3]); } };
    tri([.26, 0, 0, 0], [-.05, .04, .06, 0], [-.05, .04, -.06, 0]); tri([-.05, .04, .06, 0], [-.3, 0, .08, 0], [-.3, 0, -.08, 0]); tri([-.05, .04, .06, 0], [-.3, 0, -.08, 0], [-.05, .04, -.06, 0]);
    for (const s of [1, -1]) { tri([.1, .03, .04 * s, 0], [.12, .03, .25 * s, .5], [-.1, .03, .05 * s, 0]); tri([.12, .03, .25 * s, .5], [-.08, .03, .5 * s, 1], [-.1, .03, .05 * s, 0]); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('out_', new THREE.Float32BufferAttribute(W, 1));
    // middle of the round (u, height, v), its half width; own place in the flock; start, speed, size, 1 for a kite
    const A: number[] = [], B: number[] = [], C: number[] = [], k = PHONE ? 12 : 22; for (const [u, v, h, R] of [[-980, 560, 38, 95], [-250, 480, 26, 130], [700, 520, 45, 150], [-1500, -420, 30, 140]]) { const s = r() * 6; for (let i = 0; i < k; i++) { A.push(u, h, v, R); B.push((r() - .5) * 46, (r() - .5) * 17, (r() - .5) * 46, r() * 6.28); C.push(s + r() * .12, 9.5 + r() * .5, .85 + r() * .3, 0); } }
    for (const [u, v, h, R] of [[-600, 700, 120, 60], [-560, 730, 150, 75], [900, -700, 140, 80]]) { A.push(u, h, v, R); B.push(0, 0, 0, r() * 6.28); C.push(r() * 6, 10, 1.75, 1); }
    for (const [n, a] of [['ring', A], ['own', B], ['how', C]] as const) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(a), 4)); g.instanceCount = A.length / 4;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...air, t: this.t }, side: THREE.DoubleSide,
      vertexShader: `attribute float out_; attribute vec4 ring, own, how; uniform float t; varying vec3 vP, vC; varying float lit;
      vec3 way(float q) { float a = how.x + q * how.y / ring.w, f = how.w; float R = ring.w * (1. + (1. - f) * (.28 * sin(a * 2. + ring.x) + .12 * sin(a * 3.7))); return vec3(ring.x + cos(a) * R, ring.y + (1. - f) * 9. * sin(a * 1.6) + f * 7. * sin(a * .31), -ring.z + sin(a) * R) + own.xyz * (1. + .25 * sin(q * .4 + own.w)) + .7 * sin(vec3(q * .9, q * 1.3, q * 1.1) + own.w * vec3(1., 2., 3.)); }
      void main() { vec3 c = way(t), fw = normalize(way(t + .25) - c), sd = normalize(cross(fw, vec3(0., 1., 0.))), up = cross(sd, fw); vec3 p = position * how.z; float glide = how.w > .5 ? 1. : smoothstep(.25, .7, sin(t * .7 + own.w * 5.)), beat = sin(t * 24. * (.9 + .02 * own.w) + own.w * 9.) * (1. - glide); // a few beats, then a glide
        p.y += out_ * how.z * (.05 + .13 * glide * (1. + how.w * .3) + .34 * beat); p.z *= 1. - .22 * out_ * abs(beat); float bank = how.w > .5 ? .38 : .15; float s = sin(bank), q = cos(bank); vec3 u2 = up * q + sd * s, s2 = sd * q - up * s; vec3 w = (modelMatrix * vec4(c + fw * p.x + u2 * p.y + s2 * p.z, 1.)).xyz;
        vP = w; vC = mix(vec3(.016, .016, .02), mix(vec3(.10, .062, .035), vec3(.03, .024, .02), smoothstep(.4, 1., out_)), how.w); lit = max(0., (mat3(modelMatrix) * u2).y); float d = distance(w, cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); if (d > 1500.) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader: `varying vec3 vP, vC; varying float lit;\n${AIR}
      void main() { gl_FragColor = vec4(hazed(vC * uVault * (.55 + lit * (gl_FrontFacing ? 1.5 : 1.1) * (1. - .7 * uDay.z)), cameraPosition, vP), 1.);${END}
      }` })); this.mesh.frustumCulled = false; this.mesh.castShadow = false;
  }
  update(t: number, eye: THREE.Vector3) { this.t.value = t % 4000; this.mesh.visible = now.kind !== 'rain' && now.kind !== 'fog' && eye.y < 900 && Math.hypot(eye.x, eye.z) < 4000; }
}

const N = 96;
/** What wheels leave behind them on a dry road: a low cloud that opens, drifts and thins out. */
export class Dust {
  mesh: THREE.Mesh; private a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4).fill(-99), 4); private i = 0; private t = { value: 0 };
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', this.a); g.instanceCount = N; this.a.setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...air, t: this.t }, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 at; uniform float t; varying vec2 v; varying vec3 vP; varying float a, n;
      void main() { float g = (t - at.y) / 4.5, h = fract(at.x * 7.31 + at.z * 3.7), R = .45 + 2.1 * sqrt(clamp(g, 0., 1.)); v = position.xy; n = h * 50.; a = g < 0. || g > 1. ? 0. : at.w * smoothstep(0., .05, g) * (1. - g); vec3 w = (modelMatrix * vec4(at.x + g * 3.2, .2 + R * .7, at.z + (h - .5) * 1.2 + g * 1.4, 1.)).xyz, s = normalize(vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]));
        w += s * position.x * R * 1.25 + vec3(0., 1., 0.) * position.y * R * .85; vP = w; gl_Position = a <= 0. ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(w, 1.); }`,
      fragmentShader: `varying vec2 v; varying vec3 vP; varying float a, n;\n${AIR}
      void main() { vec2 q = v * 2.6 + n; float k = sin(q.x + 1.7 * sin(q.y * 1.3)) * sin(q.y + 1.9 * sin(q.x * 1.1 + 2.)) * .5 + .5, r = length(v) + .35 * (k - .5), d = 1. - smoothstep(.15, .95, r); if (d <= 0.) discard; gl_FragColor = vec4(hazed(vec3(.95, .82, .64) * uVault * (.72 + .3 * k + .25 * v.y) * (1. - .45 * uDay.z), cameraPosition, vP), a * d);${END}
      }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  /** One breath of dust at a place in the field's own axes; k: how thick. */
  puff(x: number, z: number, k: number) { this.a.setXYZW(this.i, x, this.t.value, z, k); this.a.needsUpdate = true; this.i = (this.i + 1) % N; }
  update(t: number, eye: THREE.Vector3) { this.t.value = t; this.mesh.visible = eye.y < 300 && Math.hypot(eye.x, eye.z) < 3000; }
}
