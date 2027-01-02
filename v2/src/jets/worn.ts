// What use leaves on the paint: streaks that the air draws aft, sun-bleached and touched up places, hand and boot marks, the grain of the paint close to the eye.
// Worked out in the shader from the place on the jet, so it stays sharp at arm's length and adds nothing to load. How strong is judgement.
import * as THREE from 'three';
const P = new THREE.Vector3(), N = new THREE.Vector3(), N3 = new THREE.Matrix3();
/** Gives each corner of the skin its place on the jet at rest (x to the side, y up, z aft) and how much it faces up. */
export function placed(root: THREE.Object3D, skin: THREE.Material) {
  root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert(), M = new THREE.Matrix4();
  root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || m.material !== skin || m.geometry.attributes.aOwn) return; const p = m.geometry.attributes.position, n = m.geometry.attributes.normal; if (!n) return; M.multiplyMatrices(back, m.matrixWorld); N3.getNormalMatrix(M); const a = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) { P.fromBufferAttribute(p, i).applyMatrix4(M); N.fromBufferAttribute(n, i).applyMatrix3(N3).normalize(); a.set([P.x, P.y, P.z, N.y], i * 4); } m.geometry.setAttribute('aOwn', new THREE.BufferAttribute(a, 4)); });
}
/** `much`: 1 for a jet long at sea, less for one that is washed and kept under a roof. Meshes without places stay as they are. */
export function worn(s: THREE.WebGLProgramParametersWithUniforms, much: number) {
  s.uniforms.uWorn = { value: much };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aOwn; varying vec4 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = aOwn;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec4 vOwn; uniform float uWorn;
float wornH(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float wornN(vec3 p) { vec3 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); vec2 e = vec2(0., 1.);
  return mix(mix(mix(wornH(i), wornH(i + e.yxx), f.x), mix(wornH(i + e.xyx), wornH(i + e.yyx), f.x), f.y), mix(mix(wornH(i + e.xxy), wornH(i + e.yxy), f.x), mix(wornH(i + e.xyy), wornH(i + e.yyy), f.x), f.y), f.z); }`)
    .replace('#include <map_fragment>', `#include <map_fragment>
float wornR = 0.; { float far = length(vViewPosition), mid = smoothstep(110., 30., far); if (mid > 0. && vOwn.z != 0.) { mid *= uWorn;
  float low = smoothstep(.35, -.6, vOwn.w), up = smoothstep(.45, .9, vOwn.w), near = smoothstep(13., 3., far);
  float smear = smoothstep(.42, .85, wornN(vec3(vOwn.xy * 8., vOwn.z * .7)) * .6 + wornN(vec3(vOwn.xy * 29., vOwn.z * 1.9) + 7.) * .4);
  float blot = wornN(vOwn.xyz * 1.6 + 3.), fresh = smoothstep(.27, .24, blot), grain = near > 0. ? near * (wornN(vOwn.xyz * 140.) - .5) : 0.;
  float dirt = mid * (smear * (.12 + .05 * low) * mix(.45, 1., smoothstep(45., 12., far)) + up * smoothstep(.45, .8, blot) * .10);
  diffuseColor.rgb *= (1. + mid * ((blot - .5) * .12 - fresh * .07) + grain * .07) * mix(vec3(1.), vec3(.41, .40, .38), dirt);
  wornR = mid * ((blot - .5) * .16 + dirt * .4 - fresh * .10) + grain * .18; } }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + wornR, .12, 1.);');
}
