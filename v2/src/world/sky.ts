import * as THREE from 'three';
import { D2R } from '../util';
import { MASTS, world } from './field';
import { feel, now, sheet } from './weather';

/** Where the sun stands: a spring morning, 128 degrees on the compass, 38 above the horizon (the hangar's light is baked for it). */
const az = 128 * D2R, el = 38 * D2R;
export const SUN = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
export const SUNLIGHT = 10.5;

/** How light becomes a picture: a film-like curve (AgX) that lets bright things fade to white without turning gaudy, with a little more contrast and colour than its base, as in a printed photograph. */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', /* glsl */`
vec3 CustomToneMapping( vec3 color ) {
  const mat3 IN = mat3(.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859);
  const mat3 OUT = mat3(1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405);
  color = LINEAR_SRGB_TO_LINEAR_REC2020 * color * toneMappingExposure; color = IN * color; color = clamp((log2(max(color, 1e-10)) + 12.47393) / 16.5, 0., 1.); color = agxDefaultContrastApprox(color);
  color = pow(max(color, 0.), vec3(1.32)); float l = dot(color, vec3(.2126, .7152, .0722)); color = l + (color - l) * 1.16; color = OUT * color; color = pow(max(color, 0.), vec3(2.2)); return clamp(LINEAR_REC2020_TO_LINEAR_SRGB * color, 0., 1.); }`);
const SCATTER = /* glsl */`
const vec3 BR = vec3(5.8e-6, 13.5e-6, 33.1e-6), BO = vec3(.65e-6, 1.88e-6, .085e-6); const float BM = 7.5e-6, HR = 8000., HM = 1400., RE = 6371000.;
vec2 depths(float h, float mu) { // air between height h and space in the direction with cosine mu
  float c = max(mu, -.02); vec2 H = vec2(HR, HM); float ch = 1. / (c + .15 * pow(93.885 - degrees(acos(clamp(c, 0., 1.))), -1.253)); return H * exp(-h / H) * min(vec2(ch), vec2(38., 90.));
}
vec3 thin(vec2 d) { return exp(-(BR * d.x + BO * d.x + BM * 1.1 * d.y)); }
`;
/** Shared by everything that stands outside: the haze between the eye and a thing takes the colour of the sky behind it. */
export const air = { uSky: { value: null as THREE.Texture | null }, uSun: { value: SUN }, uHaze: { value: 1 }, ...sheet };
const MAST = MASTS.map(([u, v, , yaw]) => { const p = world(u, v), a = world(u + Math.sin(yaw) * 100, v - Math.cos(yaw) * 100).sub(p).normalize(); return `vec4(${[p.x, p.z, a.x, a.z].map((e) => e.toFixed(3)).join()})`; });
const mid = world(-785, 300);
/** Light of the lamp masts on a face at p that looks along n: soft pools on the apron, a little behind the masts too. */
const FLOOD = /* glsl */`
vec3 flood(vec3 p, vec3 n) {
  if (uNight.y < .5) return vec3(0.); vec3 jet = vec3(0.);
  if (uLand.w > .01) { vec3 l = uLand.xyz - p; float q = dot(l, l), a = -dot(l, uAim) / sqrt(q); if (a > .8 && q < 4e5) { float e = uLand.w * (.05 * smoothstep(.80, .97, a) + .95 * smoothstep(.966, .998, a)) * (max(dot(n, l) / sqrt(q), 0.) + .006) * 9000. / (q + 60.); jet = e / (1. + e * .8) * vec3(1., .95, .85); } }
  if (distance(p.xz, vec2(${mid.x.toFixed(1)}, ${mid.z.toFixed(1)})) > 800.) return jet;
  const vec4 M[${MAST.length}] = vec4[${MAST.length}](${MAST.join()}); float s = 0.;
  for (int i = 0; i < ${MAST.length}; i++) { vec3 l = vec3(M[i].x, 23.5, M[i].y) - p; float q = dot(l, l); if (q > 4e4) continue; l /= sqrt(q); float a = dot(-l.xz, M[i].zw); s += (.10 + .90 * smoothstep(-.30, .45, a)) * (.12 + .88 * max(dot(n, l), 0.)) / (q + 260.) * (1. - q / 4e4); }
  return jet + s * uNight.x * vec3(2500., 2300., 1930.);
}
`;
export const AIR = /* glsl */`
uniform sampler2D uSky; uniform vec3 uSun; uniform float uHaze; uniform vec4 uMist, uDay; uniform vec3 uWhite, uBeam, uVault; uniform vec2 uNight; uniform vec4 uLand; uniform vec3 uAim;
vec2 skyUV(vec3 d) { float e = asin(clamp(d.y, -1., 1.)) / 1.5707963; return vec2(atan(d.x, -d.z) / 6.2831853 + .5, .5 + .5 * sign(e) * sqrt(abs(e))); }
vec3 skyAt(vec3 d) { return texture2D(uSky, skyUV(d)).rgb; }
float column(float a, float b, float H, float l) { float k = (b - a) / H; return l * exp(-max(a, 0.) / H) * (abs(k) < .03 ? 1. - k * .5 : (1. - exp(-clamp(k, -30., 30.))) / k); }
float clearOf(vec3 eye, vec3 p) { return uMist.x > 0. ? exp(-uMist.x * column(eye.y, p.y, uMist.y, length(p - eye))) : 1.; }
vec3 airy(vec3 eye, vec3 p) { float l = length(p - eye); return exp(-uHaze * (vec3(6.4e-6, 15.4e-6, 33.2e-6) * column(eye.y, p.y, 8000., l) + 8.5e-6 * column(eye.y, p.y, 1400., l))); }
vec3 through(vec3 eye, vec3 p) { return airy(eye, p) * clearOf(eye, p); }
vec3 hazed(vec3 c, vec3 eye, vec3 p) { vec3 t = airy(eye, p), d = normalize(p - eye); d.y = max(d.y, .012); return mix(uWhite, c * t + skyAt(normalize(d)) * (1. - t), clearOf(eye, p)); }
` + FLOOD;
/** For what is drawn without haze, the jets and people by them: only the light of the lamps after dark. where: how much of it gets to the point vLit, whose face looks along vN. */
export function lit<T extends THREE.Material>(m: T, where = ''): T {
  const was = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); Object.assign(s.uniforms, { uNight: air.uNight, uLand: air.uLand, uAim: air.uAim });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLit;').replace('#include <project_vertex>', '#include <project_vertex>\nvLit = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLit; uniform vec2 uNight; uniform vec4 uLand; uniform vec3 uAim;\n${FLOOD}`).replace('#include <opaque_fragment>', `#include <opaque_fragment>\nif (uNight.y > .5) { vec3 vN = inverseTransformDirection(normal, viewMatrix); gl_FragColor.rgb += diffuseColor.rgb * flood(vLit, vN)${where && ' * ' + where}; }`); };
  m.customProgramCacheKey = () => 'lit' + where + key.call(m); return m;
}
/** Puts a ready-made material into the air. */
export function inAir<T extends THREE.Material>(m: T, more?: (s: THREE.WebGLProgramParametersWithUniforms) => void, key = ''): T {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAir;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w_ = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        w_ = instanceMatrix * w_;
      #endif
      vAir = (modelMatrix * w_).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAir;\n${AIR}`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n#ifdef STANDARD\nif (uNight.y > .5) gl_FragColor.rgb += diffuseColor.rgb * flood(vAir, inverseTransformDirection(normal, viewMatrix));\n#endif\ngl_FragColor.rgb = hazed(gl_FragColor.rgb, cameraPosition, vAir);');
    more?.(s);
  };
  m.customProgramCacheKey = () => 'air' + key; return m;
}

/** For what is lit in its own way (hangar, people, jets): only the mist of the weather, from 40 m on, so that it does not stand in halls and cockpits. */
export function misty<T extends THREE.Material>(m: T): T {
  const old = m.onBeforeCompile, key = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : old.toString();
  m.onBeforeCompile = (s, gl) => {
    old.call(m, s, gl); s.uniforms.uMist = sheet.uMist; s.uniforms.uWhite = sheet.uWhite;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uMist; uniform vec3 uWhite;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (uMist.x > 0.) gl_FragColor.rgb = mix(uWhite, gl_FragColor.rgb, exp(-uMist.x * max(0., length(vViewPosition) - 40.) * exp(-max(cameraPosition.y, 0.) / uMist.y)));');
  };
  m.customProgramCacheKey = () => 'misty' + key; return m;
}

/** Middle and half width of the sharp shadows. */
export const near = { value: new THREE.Vector4(0, 0, 0, 1) };

export class Sky {
  private lit = ''; dome: THREE.Mesh; sun: THREE.DirectionalLight; env: THREE.Texture | null = null;
  private rt = new THREE.WebGLRenderTarget(256, 192, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
  private paint: THREE.Mesh; private last = -1e9; private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private scene = new THREE.Scene();
  constructor(private gl: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.paint = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { uSun: { value: SUN }, h: { value: 400 }, lid: { value: 0 }, grey: { value: 1 }, gain: { value: new THREE.Vector3(1, 1, 1) }, over: { value: new THREE.Vector3(1, 1, 1) }, soft: { value: 1 } }, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 v; uniform vec3 uSun, gain, over; uniform float h, lid, grey, soft;\n${SCATTER}
      void main() {
        float a = (v.x - .5) * 6.2831853, s = (v.y - .5) * 2., e = sign(s) * s * s * 1.5707963; vec3 d = vec3(sin(a) * cos(e), sin(e), -cos(a) * cos(e));
        float r = RE + h, b = r * d.y, top = sqrt(max(0., b * b - r * r + (RE + 60000.) * (RE + 60000.))) - b, disc = b * b - r * r + RE * RE; bool low = d.y < 0. && disc > 0.; float L = low ? -b - sqrt(disc) : top;
        float mu = dot(d, uSun), pr = .0596831 * (1. + mu * mu), g = .76, pm = .1193662 * (1. - g * g) * (1. + mu * mu) / ((2. + g * g) * pow(1. + g * g - 2. * g * mu, 1.5));
        vec2 od = vec2(0.); vec3 sum = vec3(0.); const int N = 28; float t0 = 0.;
        for (int i = 0; i < N; i++) { // short steps near the eye
          float q = (float(i) + 1.) / float(N), t1 = L * q * q * q, dt = t1 - t0, t = .5 * (t0 + t1); t0 = t1; float y = sqrt(r * r + t * t + 2. * r * t * d.y) - RE; vec2 m = exp(-max(y, 0.) / vec2(HR, HM));
          vec2 o = od + m * dt * .5; od += m * dt; float up = (uSun.y * r + t * mu) / (RE + y); vec3 T = thin(o) * dt; vec3 S; if (up > 0. || uSun.y > .1) S = thin(depths(y, up)); else { /* the sun is below this place's horizon: its light grazes the earth on the way, or is cut off by it */ float yt = (RE + y) * sqrt(max(0., 1. - up * up)) - RE; S = thin(2. * vec2(HR, HM) * vec2(38., 90.) * exp(-max(yt, 0.) / vec2(HR, HM)) - depths(y, -up)) * smoothstep(-1500., 1500., yt); }
          sum += T * (S * (BR * m.x * pr + BM * m.y * pm) + (BR * m.x + BM * m.y) * vec3(.066, .070, .074) * soft); }
        vec3 c = sum; if (low) c += thin(od) * vec3(.17, .165, .12) * (thin(depths(0., uSun.y)) * max(uSun.y, 0.) / 3.14159 + .05 * soft);
        c *= gain * ${(SUNLIGHT * 1.15).toFixed(3)}; vec3 g_ = over * vec3(1.50, 1.60, 1.74) * grey * (d.y > 0. ? .66 + .55 * smoothstep(0., .8, d.y) : .24 + .42 * smoothstep(-.12, 0., d.y)); // under closed cloud the light comes from overhead
        gl_FragColor = vec4(mix(c, g_, lid), 1.);
      }` }));
    this.scene.add(this.paint); air.uSky.value = this.rt.texture;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
      uniforms: { ...air, disc: { value: 1 }, time: { value: 0 }, orb: { value: new THREE.Vector4(1, 1, 1, 1) }, stars: { value: 0 } }, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position * 100., 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 d; uniform float disc, time, stars; uniform vec4 orb;\n${AIR}
      float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.13 + vec2(3.1, 7.7); a *= .5; } return s; }
      void main() {
        vec3 r = normalize(d), c = skyAt(r); float mu = dot(r, uSun), ice = 0.;
        if (stars > 0. && disc > .5 && r.y > 0.) { // each small box of directions holds at most one star
          vec3 q = r * 130., i = floor(q); float a = h2(i.xy + i.z * 7.13), b = h2(i.yz + i.x * 3.71), e = h2(i.zx + i.y * 5.37); if (a > .972) { vec3 s = normalize(i + .25 + .5 * vec3(b, e, fract(a * 57.))); float w = max(fwidth(r.x) + fwidth(r.y) + fwidth(r.z), 7e-4) * .36, k = exp(-dot(r - s, r - s) / (w * w)), m = pow(fract(a * 917.3), 14.) * 1.6 + .02 + .10 * pow(fract(a * 411.), 4.); c += stars * k * m * mix(vec3(1., .80, .62), vec3(.72, .84, 1.), e) * smoothstep(.0, .35, r.y) * (1. - uDay.z); } }
        float shut = 1. - uDay.z; if (r.y > .01 && shut > .01) { // high ice cloud, combed by the wind
          vec2 p = r.xz / (r.y + .10) * .9 + time * .00006; vec2 q = vec2(p.x * .8 + p.y * .6, p.y * .8 - p.x * .6); // q.x along the wind
          float where = smoothstep(.50, .74, fbm(q * vec2(.42, .7) + 11.3)), k = 0.; if (where > 0.) { float bend = fbm(q * vec2(.8, 1.1) + 5.), body = fbm(q * vec2(1.1, 2.2) + bend * 2.);
          float hair = fbm(vec2(q.x * 1.5 + bend * 1.5, (q.y + bend * .55 + .12 * sin(q.x * 1.7)) * 9.)), fine = fbm(vec2(q.x * 4. + 9., (q.y + bend * .55) * 26.));
          k = where * smoothstep(.34, .85, body * .55 + hair * .5 + (fine - .5) * .22) * smoothstep(.015, .2, r.y); } k += .10 * smoothstep(.45, .8, fbm(q * .5 + 31.)) * smoothstep(.03, .3, r.y); // a thin veil elsewhere
          c = mix(c, uVault * vec3(2.0, 2.05, 2.15) * (1. + .9 * pow(max(mu, 0.), 12.)), min(k, 1.) * .55 * shut); ice = min(k, 1.) * .55; }
        float s = acos(clamp(mu, -1., 1.)); c += disc * shut * vec3(1., .94, .84) * orb.rgb * (smoothstep(.0062, .0046, s) * 60. * orb.w * (orb.w < .5 ? (1. - ice) * (.55 + .55 * n2(r.xz * 520.)) : 1.) + .9 * exp(-s * 42.) + .22 * exp(-s * 9.));
        if (uMist.x > 0.) c = mix(uWhite * (1. + .5 * shut * pow(max(mu, 0.), 6.)), c, exp(-uMist.x * uMist.y * exp(-max(cameraPosition.y, 0.) / uMist.y) / max(r.y + .01, .004)) * (1. - .55 * smoothstep(.0005, .002, uMist.x) * exp(-max(r.y, 0.) * 70.)));
        if (disc < .5 && uMist.x > .002) c *= 1. + .9 * smoothstep(.02, .12, uDay.x) * (1. - smoothstep(.3, .7, uDay.x)) * smoothstep(.0, .7, r.y); // the sun that the fog has scattered comes from everywhere overhead
        if (disc < .5) c = mix(c, vec3(dot(c, vec3(.2126, .7152, .0722))), .68 * shut * smoothstep(-.05, .1, r.y)); // light scattered more than once, which the sum above leaves out, is paler
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(new THREE.Color(1, .93, .82), SUNLIGHT * .86); this.sun.position.copy(SUN).multiplyScalar(200); scene.add(this.sun, this.sun.target);
  }
  shadows(size: number, span: number) { const s = this.sun.shadow; this.sun.castShadow = true; s.mapSize.set(size, size); Object.assign(s.camera, { left: -span, right: span, top: span, bottom: -span, near: 10, far: 700 }); s.camera.updateProjectionMatrix(); s.bias = -.00025; s.normalBias = .035; }
  /** Keeps the sharp shadows round p. */
  follow(p: THREE.Vector3) { const k = this.sun.shadow.camera.right * 2 / this.sun.shadow.mapSize.x * 4; const q = new THREE.Vector3(Math.round(p.x / k) * k, Math.round(p.y / k) * k, Math.round(p.z / k) * k); near.value.set(q.x, q.y, q.z, this.sun.shadow.camera.right); this.sun.target.position.copy(q); this.sun.position.copy(q).addScaledVector(SUN, 300); }
  private when = ''; private of = ''; private seen = -9; private gen: THREE.PMREMGenerator | null = null; private envAt: THREE.WebGLRenderTarget | null = null;
  update(h: number, scene: THREE.Scene) {
    feel(h, SUN.y); scene.environmentIntensity = now.time.fill ?? 1; { const b = now.time.beam, e = now.time.edge; this.sun.intensity = SUNLIGHT * .86 * now.sun * (e > 0 ? 1 : 0); if (now.hour !== this.when) this.sun.color.setRGB(1 * b[0], .93 * b[1], .82 * b[2]); }
    if (this.of === now.kind && this.when === now.hour && Math.abs(now.lid - this.seen) < .04 && Math.abs(h - this.last) < 60 + Math.abs(h) * .06) return;
    this.last = h; (this.paint.material as THREE.ShaderMaterial).uniforms.h.value = Math.max(2, h) + 400; { const u = (this.paint.material as THREE.ShaderMaterial).uniforms; u.lid.value = now.lid; u.grey.value = now.day.grey; const T = now.time, D = (this.dome.material as THREE.ShaderMaterial).uniforms; u.gain.value.set(...T.gain); u.over.value.set(...T.vault); u.soft.value = T.soft; u.uSun.value = T.at ? new THREE.Vector3(Math.sin(T.at[0] * D2R) * Math.cos(T.at[1] * D2R), Math.sin(T.at[1] * D2R), -Math.cos(T.at[0] * D2R) * Math.cos(T.at[1] * D2R)) : SUN; D.stars.value = T.stars; if (T.at) D.orb.value.set(0, 0, 0, 1); else if (T.night) D.orb.value.set(.05, .058, .075, .9 * .5); else D.orb.value.set(1, 1, 1, 1); } const t = this.gl.getRenderTarget(), a = this.gl.autoClear; this.gl.setRenderTarget(this.rt); this.gl.render(this.scene, this.cam); this.gl.setRenderTarget(t); this.gl.autoClear = a;
    // what shines reflects the sky of this weather; above and below closed cloud it differs
    const key = now.kind + now.hour + (now.lid > .5) + (now.sun > .5); this.when = now.hour; if (this.env && this.of === now.kind && this.lit === key) { this.seen = now.lid; return; } this.of = now.kind; this.seen = now.lid; this.lit = key;
    const s = new THREE.Scene(), d = this.dome.clone(), m = (this.dome.material as THREE.ShaderMaterial).clone(); Object.assign(m.uniforms, air); m.uniforms.disc.value = 0; m.toneMapped = false; d.material = m; s.add(d);
    const g = this.gen ??= new THREE.PMREMGenerator(this.gl), tm = this.gl.toneMapping; this.gl.toneMapping = THREE.NoToneMapping; const old = this.envAt; this.envAt = g.fromScene(s, 0, .1, 200); this.env = this.envAt.texture; this.gl.toneMapping = tm; scene.environment = this.env; if (old) setTimeout(() => old.dispose(), 2000); m.dispose();
  }
}
