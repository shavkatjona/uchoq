import { Color, Vector3, type Material, type WebGLProgramParametersWithUniforms } from 'three';

/** The runway points to 120°, so "north" on the compass is this far to the left of -z. */
export const BEARING = (120 * Math.PI) / 180;

// The satellite took its picture with the sun in the south-east. The game's sun stands on the same
// side, so the shadows painted on the mountains are right.
const azimuth = (146 * Math.PI) / 180 - BEARING, height = (41 * Math.PI) / 180;
export const SUN_DIR = new Vector3(Math.sin(azimuth) * Math.cos(height), Math.sin(height), -Math.cos(azimuth) * Math.cos(height));
export const SUN_COLOR = new Color(1, 0.9, 0.76);

const v3 = (v: Vector3) => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;

/** Sky colour in a direction, and what a kilometre of air does to a colour behind it. */
export const AIR = `
const vec3 SUN = ${v3(SUN_DIR)};
vec3 skyColor(vec3 v){
  float up = max(v.y, 0.0), mu = max(dot(v, SUN), 0.0);
  vec3 c = mix(vec3(0.40,0.56,0.76), vec3(0.045,0.145,0.42), 1.0 - exp(-up * 3.0));
  c = mix(c, vec3(0.60,0.66,0.71), 0.6 * exp(-up * 13.0));
  c += vec3(1.0,0.86,0.66) * (0.16 * pow(mu, 5.0) + 0.42 * pow(mu, 48.0));
  return c;
}
vec3 air(vec3 c, vec3 ray, float eyeY){
  float d = length(ray);
  vec3 v = ray / max(d, 0.001);
  float k = exp(-max(eyeY + ray.y * 0.5, 0.0) / 2700.0);
  vec3 t = exp(-d * k * vec3(0.85, 1.35, 2.2) * 1e-5 - pow(d / 66000.0, 4.0));
  vec3 haze = skyColor(normalize(vec3(v.x, max(v.y, 0.0) * 0.5 + 0.035, v.z)));
  return c * t + haze * (1.0 - t);
}`;

/** Puts the same air in front of a built-in three.js material. */
export function withAir<T extends Material>(m: T, more?: (s: WebGLProgramParametersWithUniforms) => void): T {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAir;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAir = mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAir;\n${AIR}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        gl_FragColor.rgb = air(gl_FragColor.rgb, (vec4(vAir, 0.0) * viewMatrix).xyz, cameraPosition.y);`);
    more?.(s);
  };
  m.customProgramCacheKey = () => `air${more ? more.toString().length : ''}`;
  return m;
}
