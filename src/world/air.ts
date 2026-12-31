import { Color, Vector3, type Material, type WebGLProgramParametersWithUniforms } from 'three';

/** The runway points to 120°, so "north" on the compass is this far to the left of -z. */
export const BEARING = (120 * Math.PI) / 180;

// The satellite took its picture with the sun in the south-east. The game's sun stands on the same
// side, so the shadows painted on the mountains are right.
const azimuth = (146 * Math.PI) / 180 - BEARING, height = (41 * Math.PI) / 180;
const towards = (azimuth: number, height: number) => new Vector3(Math.sin(azimuth) * Math.cos(height), Math.sin(height), -Math.cos(azimuth) * Math.cos(height));
export const SUN_DIR = towards(azimuth, height);
export const SUN_COLOR = new Color(1, 0.9, 0.76);

/** Clear is the noon that the satellite saw; dawn has the sun low beside the far end of the runway; rain hides it. */
export type Weather = 'clear' | 'dawn' | 'rain';
const NOON = SUN_DIR.clone();
// In autumn it rises a little south of east here, 14 degrees to the left of the runway's own direction.
const DAWN = towards((106 * Math.PI) / 180 - BEARING, (8.5 * Math.PI) / 180);
/** Every material that uses AIR carries these, one set for all of them. */
export const WEATHER = { uSun: { value: SUN_DIR }, uLit: { value: new Vector3(1, 1, 1) }, uDawn: { value: 0 }, uRain: { value: 0 } };
/** Changes the sky's light everywhere at once. Shadows that are painted into the ground stay where the noon sun put them. */
export function setWeather(w: Weather) {
  SUN_DIR.copy(w === 'dawn' ? DAWN : NOON);
  SUN_COLOR.setRGB(...(w === 'dawn' ? [1, 0.55, 0.27] : w === 'rain' ? [0.8, 0.86, 0.95] : [1, 0.9, 0.76]) as [number, number, number]);
  WEATHER.uDawn.value = Number(w === 'dawn'); WEATHER.uRain.value = Number(w === 'rain');
  WEATHER.uLit.value.set(...(w === 'dawn' ? [0.60, 0.485, 0.44] : w === 'rain' ? [0.47, 0.51, 0.55] : [1, 1, 1]) as [number, number, number]);
}

/** Sky colour in a direction, and what a kilometre of air does to a colour behind it. */
export const AIR = `
uniform vec3 uSun, uLit; uniform float uDawn, uRain;
#define SUN uSun
vec3 skyColor(vec3 v){
  float up = max(v.y, 0.0), mu = max(dot(v, SUN), 0.0);
  vec3 c = mix(vec3(0.40,0.56,0.76), vec3(0.045,0.145,0.42), 1.0 - exp(-up * 3.0));
  c = mix(c, vec3(0.60,0.66,0.71), 0.6 * exp(-up * 13.0));
  c += vec3(1.0,0.86,0.66) * (0.16 * pow(mu, 5.0) + 0.42 * pow(mu, 48.0));
  if (uDawn > 0.0) {
    float side = 0.5 + 0.5 * dot(normalize(v.xz), normalize(SUN.xz));
    c = mix(vec3(0.34,0.30,0.36), vec3(0.035,0.075,0.21), 1.0 - exp(-up * 3.6));
    c = mix(c, mix(vec3(0.42,0.27,0.30), vec3(1.0,0.46,0.16), side * side), exp(-up * 6.5) * 0.85);
    c += vec3(1.0,0.55,0.24) * (0.30 * pow(mu, 9.0) + 0.75 * pow(mu, 110.0));
  }
  if (uRain > 0.0) c = mix(vec3(0.31,0.34,0.37), vec3(0.17,0.195,0.22), 1.0 - exp(-up * 2.4));
  return c;
}
/** Only the air: for things that three.js lights itself */
vec3 veil(vec3 c, vec3 ray, float eyeY){
  float d = length(ray);
  vec3 v = ray / max(d, 0.001);
  float k = exp(-max(eyeY + ray.y * 0.5, 0.0) / 2700.0);
  vec3 t = exp(-d * k * (vec3(0.85, 1.35, 2.2) + 9.0 * uRain) * 1e-5 - pow(d / 66000.0, 4.0));
  vec3 haze = skyColor(normalize(vec3(v.x, max(v.y, 0.0) * 0.5 + 0.035, v.z)));
  return c * t + haze * (1.0 - t);
}
vec3 air(vec3 c, vec3 ray, float eyeY){ return veil(c * uLit, ray, eyeY); }`;

/** Puts the same air in front of a built-in three.js material. */
export function withAir<T extends Material>(m: T, more?: (s: WebGLProgramParametersWithUniforms) => void): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, WEATHER);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAir;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvAir = mvPosition.xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAir;\n${AIR}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        gl_FragColor.rgb = veil(gl_FragColor.rgb, (vec4(vAir, 0.0) * viewMatrix).xyz, cameraPosition.y);`);
    more?.(s);
  };
  m.customProgramCacheKey = () => `air${more ? more.toString().length : ''}`;
  return m;
}
