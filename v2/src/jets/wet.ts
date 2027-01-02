import * as THREE from 'three';
import { sheet } from '../world/weather';
import { clamp, smooth } from '../maths';

/** Drops of rain on the canopy, seen from the seat. They sit while the jet stands, creep back along the glass as it rolls, are drawn out into threads and
 *  blown off at speed. Each is a small lens: the sky stands in its lower half, the ground in the upper. Sizes, speeds and how many there are: by judgement. */
export class Wet {
  private u = { uTo: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uMuch: { value: 0 }, uRun: { value: 0 }, uFast: { value: 0 }, uT: { value: 0 }, uWhite: sheet.uWhite };
  readonly glass: THREE.MeshBasicMaterial;
  constructor(tint: THREE.MeshBasicMaterial) {
    const m = this.glass = tint.clone(); /* the glass has an inner and an outer face; the rain lies on the outer one, seen from behind */ m.side = THREE.BackSide; m.customProgramCacheKey = () => 'wet'; m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uTo; uniform vec3 uEye; varying vec3 vQ;').replace('#include <project_vertex>', '#include <project_vertex>\nvQ = (uTo * mvPosition).xyz - uEye;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vQ; uniform float uMuch, uRun, uFast, uT; uniform vec3 uWhite;
float h1(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// one drop in each square of the glass: xy where in the drop, z how much of it is there
vec3 drops(vec2 p, float size, float slide, float long1, float seed, float often) {
  p.y -= slide; p /= size * vec2(1., long1); p.x += h1(vec2(floor(p.y), seed)) * 7.; /* or they stand in columns */ vec2 c = floor(p), f = p - c; float a = h1(c + seed), b = h1(c + seed + 17.3), k = h1(c + seed + 41.9), life = fract(uT * (.05 + .07 * k) + a);
  float r = (.10 + .15 * b * b) * (.55 + .45 * smoothstep(0., .25, life)); vec2 d = (f - (.26 + .48 * fract(vec2(b, a) * 7.31))) / r; d.x *= 1. + uFast * 1.2; d.x *= 1. + .25 * sin(a * 40. + d.y * 2.); // none is quite round
  float e = length(d), w = fwidth(e) + .16; return vec3(d, step(k, often) * smoothstep(0., .06, life) * (1. - smoothstep(.93, 1., life)) * (1. - smoothstep(1. - w, 1. + w * .4, e))); }`)
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
{ float an = atan(vQ.x, vQ.y + .6), ph = atan(length(vec2(vQ.x, vQ.y + .6)), -vQ.z); /* round the jet and back along it, drawn so that a drop is as high as it is wide from the seat, on the flat windscreen as well */ vec2 p = vec2(an, log(tan(ph * .5))) * .85, up = normalize(vec2(-sin(an) * 1.2, cos(an))); float lng = 1. + 5. * uFast;
  vec3 a = drops(p, .030, uRun * .8, lng, 3., uMuch * .85), b = drops(p + .37, .064, uRun, lng, 11., uMuch * .45), c = drops(p + .71, .013, uRun * .3, lng, 29., uMuch * .8);
  c.z *= .6 * (1. - uFast); vec3 d = a.z > b.z ? a : b; if (c.z > d.z) d = c; d.z *= 1. - .55 * uFast;
  float t = dot(d.xy, up), rim = smoothstep(.45, 1., length(d.xy)); vec3 sky = uWhite * .62, low = uWhite * .17;
  vec3 col = mix(sky * 1.25, low, smoothstep(-.75, .55, t)) * (1. - .35 * rim) + uWhite * .9 * smoothstep(.30, .10, length(d.xy - up * .5)) * (1. - uFast);
  float w = d.z * (.50 + .25 * rim); gl_FragColor.rgb = mix(gl_FragColor.rgb * gl_FragColor.a, col, w) / max(1e-3, mix(gl_FragColor.a, 1., w)); gl_FragColor.a = mix(gl_FragColor.a, 1., w); }`);
    };
  }
  /** `fall`: how hard it rains on the glass, 0 under a roof. Says whether there is anything to see. */
  step(dt: number, t: number, root: THREE.Object3D, cam: THREE.Camera, eye: readonly number[], fall: number, v: number) {
    const u = this.u, want = fall * (1 - .8 * smooth(55, 120, v)); u.uMuch.value += (want - u.uMuch.value) * (1 - Math.exp(-dt / (want > u.uMuch.value ? 6 : 12 / (1 + v * .1)))); if (!fall && u.uMuch.value < .01) u.uMuch.value = 0; if (!u.uMuch.value) return false;
    u.uRun.value = (u.uRun.value + dt * (.03 * smooth(6, 25, v) + 1.1 * smooth(25, 90, v))) % 500; u.uFast.value = clamp(smooth(28, 85, v)); u.uT.value = t % 5000; u.uEye.value.set(eye[0], eye[1], eye[2]); u.uTo.value.copy(root.matrixWorld).invert().multiply(cam.matrixWorld); return true;
  }
  /** As if it had rained for a while. */
  soak(fall: number) { this.u.uMuch.value = fall; }
}
