import { Color, Vector3, Vector4, type Material, type WebGLProgramParametersWithUniforms } from 'three';

/** The runway points to 120°, so "north" on the compass is this far to the left of -z. */
export const BEARING = (120 * Math.PI) / 180;

// The satellite took its picture with the sun in the south-east. The game's sun stands on the same
// side, so the shadows painted on the mountains are right.
const azimuth = (146 * Math.PI) / 180 - BEARING, height = (41 * Math.PI) / 180;
const towards = (azimuth: number, height: number) => new Vector3(Math.sin(azimuth) * Math.cos(height), Math.sin(height), -Math.cos(azimuth) * Math.cos(height));
export const SUN_DIR = towards(azimuth, height);
export const SUN_COLOR = new Color(1, 0.9, 0.76);

/**
 * Clear is the noon that the satellite saw; dawn has the sun low beside the far end of the runway; rain hides it. At night a half
 * moon stands where the noon sun did, so the painted shadows still agree. Fog lies over the valley up to FOG_TOP, with the sun above it.
 */
export type Weather = 'clear' | 'dawn' | 'rain' | 'night' | 'fog';
export const WEATHERS: readonly Weather[] = ['clear', 'dawn', 'rain', 'night', 'fog'];
/** Top of the fog in metres above the runway, and the distance in it after which a third of a thing's contrast is left */
export const FOG_TOP = 230, FOG_THICK = 250;
/** Under rain a closed layer of cloud lies between these heights, in metres above the runway; above it the sun shines on a white sea. */
export const LID = 2500, ROOF = 3300;
const NOON = SUN_DIR.clone();
// In autumn it rises a little south of east here, 14 degrees to the left of the runway's own direction.
const DAWN = towards((106 * Math.PI) / 180 - BEARING, (8.5 * Math.PI) / 180);
/** Every material that uses AIR carries these, one set for all of them. */
export const WEATHER = { /** Where the burner's flame is, and how bright */ uFire: { value: new Vector4() }, uSun: { value: SUN_DIR }, uLit: { value: new Vector3(1, 1, 1) }, uDawn: { value: 0 }, uRain: { value: 0 }, uNight: { value: 0 }, uFog: { value: 0 }, /** 1 when a rain cloud lies over the valley, wherever the pilot is; uRain is what is left of its gloom at their height. */ uDeck: { value: 0 }, /** Lightning lights everything for a moment. */ uFlash: { value: 0 }, /** The landing light: where it is, how strong, and which way it shines */ uBeam: { value: new Vector4() }, uBeamDir: { value: new Vector3(0, 0, -1) } };
/** Changes the sky's light everywhere at once. Shadows that are painted into the ground stay where the noon sun put them. */
export function setWeather(w: Weather) {
  SUN_DIR.copy(w === 'dawn' ? DAWN : NOON);
  SUN_COLOR.setRGB(...(w === 'dawn' ? [1, 0.55, 0.27] : w === 'rain' ? [0.8, 0.86, 0.95] : w === 'night' ? [0.55, 0.68, 1] : [1, 0.9, 0.76]) as [number, number, number]);
  WEATHER.uDawn.value = Number(w === 'dawn'); WEATHER.uRain.value = Number(w === 'rain'); WEATHER.uNight.value = Number(w === 'night'); WEATHER.uFog.value = Number(w === 'fog'); WEATHER.uFlash.value = 0; WEATHER.uDeck.value = Number(w === 'rain');
  WEATHER.uLit.value.set(...(w === 'dawn' ? [0.60, 0.485, 0.44] : w === 'rain' ? [0.47, 0.51, 0.55] : w === 'night' ? [0.030, 0.040, 0.066] : w === 'fog' ? [0.80, 0.82, 0.84] : [1, 1, 1]) as [number, number, number]);
}

const GLOOM = { sun: new Color(0.8, 0.86, 0.95), lit: new Vector3(0.47, 0.51, 0.55) }, BRIGHT = { sun: new Color(1, 0.9, 0.76), lit: new Vector3(1, 1, 1) };
/** Climbing through the rain cloud, the light changes while nothing else can be seen. Gives how far out in the sun this height is, 0 to 1. */
export function emerge(y: number) {
  if (!WEATHER.uDeck.value) return 0;
  const t = Math.min(1, Math.max(0, (y - LID - 350) / (ROOF - LID - 500))), k = t * t * (3 - 2 * t);
  WEATHER.uRain.value = 1 - k; WEATHER.uLit.value.lerpVectors(GLOOM.lit, BRIGHT.lit, k); SUN_COLOR.lerpColors(GLOOM.sun, BRIGHT.sun, k);
  return k;
}
/** How thick the rain cloud is around this height, 0 to 1 */
export const inDeck = (y: number) => WEATHER.uDeck.value * Math.min(1, Math.max(0, (y - LID) / 80)) * Math.min(1, Math.max(0, (ROOF - y) / 60));

/** Sky colour in a direction, and what a kilometre of air does to a colour behind it. */
export const AIR = `
uniform vec3 uSun, uLit, uBeamDir; uniform vec4 uBeam, uFire; uniform float uDawn, uRain, uNight, uFog, uFlash, uDeck;
#define FOGGY vec3(0.60, 0.635, 0.67)
#define SUN uSun
vec3 skyColor(vec3 v){
  float up = max(v.y, 0.0), mu = max(dot(v, SUN), 0.0);
  // The higher the jet, the less air is left above it: dark blue overhead, and the pale band shrinks to the horizon.
  float thin = 1.0 - exp(-max(cameraPosition.y - 1200.0, 0.0) / 9500.0);
  up *= 1.0 + 1.3 * thin;
  vec3 c = mix(vec3(0.40,0.56,0.76), vec3(0.045,0.145,0.42) * mix(vec3(1.0), vec3(0.16,0.26,0.42), thin), 1.0 - exp(-up * 3.0));
  c = mix(c, vec3(0.60,0.66,0.71), 0.6 * exp(-up * 13.0));
  c += vec3(1.0,0.86,0.66) * (0.16 * pow(mu, 5.0) * (1.0 - 0.8 * thin) + 0.42 * pow(mu, 48.0) * (1.0 - 0.4 * thin));
  if (uDawn > 0.0) {
    float side = 0.5 + 0.5 * dot(normalize(v.xz), normalize(SUN.xz));
    c = mix(vec3(0.36,0.37,0.42), vec3(0.042,0.105,0.255) * mix(1.0, 0.35, thin), 1.0 - exp(-up * 3.6));
    c = mix(c, mix(vec3(0.43,0.355,0.36), vec3(1.0,0.48,0.17), side * side), exp(-up * 6.5) * 0.85);
    c += vec3(1.0,0.55,0.24) * (0.30 * pow(mu, 9.0) + 0.75 * pow(mu, 110.0));
  }
  if (uRain > 0.0) c = mix(c, mix(vec3(0.31,0.34,0.37), vec3(0.17,0.195,0.22), 1.0 - exp(-up * 2.4)), uRain);
  if (uRain > 0.0) {
    // Far showers hang from the cloud as grey curtains, with lighter sky between them.
    vec2 h = normalize(v.xz + 1e-5); h += vec2(0.55, 0.30) * up; float fall = sin(9.0 * h.x + 4.0 * h.y + 0.6) + sin(13.0 * h.y - 7.0 * h.x + 1.0) + 0.3 * sin(31.0 * h.x + 23.0 * h.y);
    c *= 1.0 + uRain * (0.07 - 0.36 * smoothstep(-2.3, 2.3, fall)) * exp(-up * 5.0);
  }
  if (uNight > 0.0) {
    c = mix(vec3(0.020,0.027,0.046), vec3(0.0035,0.0055,0.013), 1.0 - exp(-up * 3.2));
    // The last red of the evening lies over the end of the runway.
    c += vec3(0.085,0.030,0.012) * exp(-up * 15.0) * pow(max(0.0, 0.5 - 0.5 * normalize(v.xz + 1e-5).y), 4.0);
    c += vec3(0.030,0.038,0.055) * (0.35 * pow(mu, 8.0) + 0.9 * pow(mu, 160.0));
  }
  return c + uFlash * uRain * vec3(0.42,0.46,0.60) * (0.35 + 0.65 * exp(-up * 2.0));
}
/** How much of the way there lies in the fog: its top is level, so only the heights at both ends matter. A thin mist stands over the top, so that far hills rise out of it softly. */
/** How far the sun itself is hidden from a thing at this height, by the rain's cloud or by fog: 0 to 1 */
float murk(float y){ return max(uRain, uFog * smoothstep(%TOP% + 20.0, %TOP% - 60.0, y)); }
float fogged(float a, float b, float d){
  float lo = min(a, b), hi = max(a, b);
  float part = clamp((%TOP% - lo) / max(hi - lo, 1.0), 0.0, 1.0);
  float over = max(lo - %TOP%, 0.0), rise = max(hi - %TOP%, over + 1.0);
  return exp(-d * (part + 7.0 * (exp(-over / 26.0) - exp(-rise / 26.0)) / max(hi - lo, 1.0)) / %THICK%);
}
/** The same for the layer of a rain cloud */
float decked(float a, float b, float d){
  float lo = min(a, b), hi = max(max(a, b), lo + 1.0);
  return exp(-d * clamp((min(hi, %ROOF%) - max(lo, %LID%)) / (hi - lo), 0.0, 1.0) / 130.0);
}
// Without a sine: some phones work that out too roughly for far-off places, and it takes longer to build
float heap(vec2 p){ vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); vec4 x = fract((i.x + vec4(0.0, 1.0, 0.0, 1.0)) * 0.1031), y = fract((i.y + vec4(0.0, 0.0, 1.0, 1.0)) * 0.1137), h = x * (y + 33.3) + y * (x + 21.7); h = fract((h + x) * (h + y) * 0.37); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
// Round tops with narrow hollows between them
float puff(vec2 p){ float h = abs(2.0 * heap(p) - 1.0); return h * (2.0 - h); }
float heaps(vec2 p, float far){
  return 0.34 * heap(p / 3100.0) + 0.30 * puff(p / 1500.0 + 3.0) + 0.22 * puff(p.yx / 560.0 + 7.0) * exp(-far / 40000.0) + 0.14 * puff(p / 210.0 + 5.0) * exp(-far / 12000.0) + (far < 9000.0 ? 0.17 * (heap(p / 64.0) + 0.5 * heap(p.yx / 27.0) - 0.7) * exp(-far / 2500.0) : 0.0);
}
/** The sunlit top of a layer of cloud, this far below the eye; rough is how high its heaps stand. Every material carries this, and a phone unrolls each call when it builds them: so it is called in one place only. */
vec3 sea(vec3 v, float above, float rough){
  float far = above / max(-v.y, 0.001);
  vec2 p = (cameraPosition.xz + v.xz * far) / rough;
  p += 260.0 * vec2(heap(p / 700.0), heap(p.yx / 700.0 + 9.0));
  // The heaps stand up: those in front hide a little of what lies behind them. Then the height here, and a little way towards the sun.
  float h = 0.0, side = 0.0;
  for (int i = 0; i < 3; i++) {
    float t = heaps(p, far);
    if (i == 0) p -= v.xz * (t - 0.5) * 420.0 * rough / max(-v.y, 0.25) * exp(-far / 30000.0);
    else if (i == 1) { h = t; p += normalize(SUN.xz) * (110.0 + 0.012 * far); }
    else side = h - t;
  }
  vec3 c = mix(mix(vec3(0.72,0.755,0.80), vec3(0.42,0.50,0.63), rough), vec3(0.98,0.96,0.93), smoothstep(0.12, 0.80, h + 1.7 * side));
  return mix(skyColor(normalize(vec3(v.x, 0.035, v.z))), c, exp(-far / 75000.0) * smoothstep(0.0, -0.004, v.y));
}
/** How much of a thing is left behind the fog or the rain cloud */
float clearly(float a, float b, float d){ return uFog > 0.0 ? fogged(a, b, d) : uDeck > 0.0 ? decked(a, b, d) : 1.0; }
/** What is seen in its place. Fog: brighter towards its top. Rain cloud: its grey lid from below, murk inside. From above both are a sunlit sea, the fog's with low heaps, so that speed can be seen over it. */
vec3 shroud(vec3 v, float eyeY){
  bool fog = uFog > 0.0; float over = eyeY - (fog ? %TOP% : %ROOF%); vec3 c;
  if (fog) c = FOGGY * mix(1.22, 1.0, smoothstep(-40.0, 260.0, -over));
  else {
    c = skyColor(v);
    if (eyeY < %LID%) return c;
    c = mix(mix(c, vec3(0.27,0.30,0.33), smoothstep(%LID%, %LID% + 150.0, eyeY)), vec3(0.74,0.78,0.82), smoothstep(%LID% + 100.0, %ROOF%, eyeY));
    if (over < 0.0) {
      // Thicker and thinner places drift past.
      vec3 q = cameraPosition + v * 130.0; vec2 s = vec2(q.x + 0.7 * q.y, q.z - 0.6 * q.y) / 75.0;
      return c * (1.0 + 0.16 * (0.65 * heap(s) + 0.35 * heap(s * 2.7 + 4.0) - 0.5) * smoothstep(0.0, 60.0, eyeY - %LID%)) + uFlash * 0.4;
    }
  }
  if (over > 0.0) c = mix(c, sea(v, over, fog ? 0.55 : 1.0), smoothstep(0.0, fog ? 40.0 : 120.0, over));
  return fog ? c : c + uFlash * vec3(0.10,0.11,0.15);
}
/** Only the air: for things that three.js lights itself */
vec3 veil(vec3 c, vec3 ray, float eyeY){
  float d = length(ray);
  vec3 v = ray / max(d, 0.001);
  float seen = clearly(eyeY, eyeY + ray.y, d);
  if (seen >= 0.005) {
    float k = exp(-max(eyeY + ray.y * 0.5, 0.0) / 2700.0);
    vec3 t = exp(-d * k * (vec3(0.85, 1.35, 2.2) + 9.0 * uRain) * 1e-5 - pow(d / (66000.0 + 9.0 * max(eyeY - 1500.0, 0.0)), 4.0)); // high up one sees farther
    if (uDawn > 0.0) {
      // The night's cool air still lies on the plain, hazy, some 200 m deep; hills and the jet stand out of it.
      float a = max(eyeY, 0.0), b = max(eyeY + ray.y, 0.0), e = exp(-a / 200.0);
      t *= exp(-d * 7e-5 * (abs(b - a) < 2.0 ? e : 200.0 * (e - exp(-b / 200.0)) / (b - a)));
    }
    vec3 haze = skyColor(normalize(vec3(v.x, max(v.y, 0.0) * 0.5 + 0.035, v.z)));
    c = c * t + haze * (1.0 - t);
  } else seen = 0.0;
  return seen < 0.995 ? mix(shroud(v, eyeY), c, seen) : c;
}
vec3 air(vec3 c, vec3 ray, float eyeY){
  vec3 light = uLit + uFlash * vec3(0.55, 0.60, 0.75);
  if (uNight > 0.0) {
    vec3 p = cameraPosition + ray, q = p - uBeam.xyz; float s = length(q);
    light += vec3(1.0, 0.95, 0.86) * uBeam.w * smoothstep(0.90, 0.992, dot(q / max(s, 0.01), uBeamDir)) * 3600.0 / (s * s + 5200.0);
    // The burner's flame, a few metres long, on the ground close to it
    q = p - uFire.xyz; light += vec3(1.0, 0.50, 0.20) * uFire.w / (1.0 + dot(q, q) / 14.0);
    // Pools under the floodlights of the apron, one every 110 m
    float x = p.x - 352.0, z = (fract(p.z / 110.0 + 0.5) - 0.5) * 110.0;
    light += vec3(0.95, 0.74, 0.46) * 0.52 * exp(-(x * x + z * z) / 2100.0) * step(abs(p.z), 385.0) * smoothstep(40.0, 0.0, p.y);
    // A lamp hangs in the mouth of every shelter, see lampBy
    x = abs(p.x - 259.0) - 30.0; z = (fract((p.z - 440.0) / 130.0 + 0.5) - 0.5) * 130.0;
    light += vec3(0.95, 0.88, 0.72) * 0.52 * exp(-x * x / 430.0 - z * z / 190.0) * step(abs(p.z - 635.0), 260.0) * smoothstep(8.5, 5.5, p.y);
  }
  return veil(c * light, ray, eyeY);
}`.replaceAll('%TOP%', FOG_TOP.toFixed(1)).replaceAll('%THICK%', FOG_THICK.toFixed(1)).replaceAll('%LID%', LID.toFixed(1)).replaceAll('%ROOF%', ROOF.toFixed(1));

/** The lamp of the airfield that lights this place most at night, and how strongly, 0 to 1: the floodlights of the apron, and those in the mouths of the shelters. As in `air` above. */
export function lampBy(x: number, z: number): [x: number, y: number, z: number, strength: number] {
  const row = Math.min(Math.max(Math.round(z / 110), -3), 3) * 110, flood = Math.exp(-((x - 352) ** 2 + (z - row) ** 2) / 2100);
  const at = Math.min(Math.max(Math.round((z - 440) / 130), 0), 3) * 130 + 440, side = x < 259 ? -1 : 1, shed = Math.exp(-((Math.abs(x - 259) - 30) ** 2) / 430 - (z - at) ** 2 / 190);
  return shed > flood ? [259 + side * 38.5, 7.3, at, shed] : [352, 25, row, flood];
}

/** From high up the satellite's stretched colours are a chessboard of orange and black green. The eye sees pale soil, softer contrasts and the blue of the air below. For the ground, and the land painted on the sky past its edge. */
export const ALOFT = `vec3 aloft(vec3 c, float d, float eyeY){
  float k = smoothstep(1500.0, 5500.0, d), tone = max(dot(c, vec3(0.3, 0.6, 0.1)), 0.004);
  c = mix(c, tone * vec3(1.24, 0.99, 0.66), 0.64 * k * smoothstep(1.06, 1.42, c.r / max(c.g, 0.002)));
  c = mix(c, vec3(tone), 0.12 * k) * mix(1.0, pow(tone / 0.14, -0.22), k);
  return mix(c, vec3(0.105, 0.145, 0.205), 0.13 * smoothstep(1800.0, 9000.0, eyeY) * k);
}`;

/** What the airfield's own lamps light on the ground at night: rounds under the runway's edge lamps, the bars before it, the blue ones of the taxiways. Only for the ground and the paving. */
export const SPILL = `vec3 spill(vec2 p){
  float x = abs(p.x), z = mod(p.y + 1430.0, 60.0) - 30.0, r2 = (x - 25.0) * (x - 25.0) + z * z;
  vec3 l = vec3(0.0);
  if (abs(p.y) < 1420.0) {
    l = vec3(1.0, 0.82, 0.52) * 3.2 / (r2 + 5.0) * exp(-r2 / 130.0);
    z = mod(p.y + 1360.0, 40.0) - 20.0; r2 = min((p.x - 139.0) * (p.x - 139.0), (p.x - 161.0) * (p.x - 161.0) + 400.0 * step(abs(p.y), 360.0)) + z * z;
    l += vec3(0.10, 0.24, 1.0) * 2.4 / (r2 + 5.0) * exp(-r2 / 60.0);
  } else if (p.y > 0.0 && p.y < 2320.0) {
    z = mod(p.y - 1415.0, 30.0) - 15.0; float out_ = max(x - 2.8, 0.0); r2 = out_ * out_ + z * z;
    l = vec3(1.0, 0.93, 0.80) * 9.0 / (r2 + 12.0) * exp(-r2 / 170.0);
  }
  z = abs(p.y) - 1403.0; r2 = z * z + max(x - 23.0, 0.0) * max(x - 23.0, 0.0);
  return l + (p.y > 0.0 ? vec3(0.08, 0.9, 0.32) : vec3(1.0, 0.12, 0.07)) * 2.0 / (r2 + 5.0) * exp(-r2 / 70.0);
}`;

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
