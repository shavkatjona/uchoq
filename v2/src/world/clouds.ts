import * as THREE from 'three';
import { clamp, PHONE, rng, smooth, tex } from '../util';
import { AIR, air, SUN, SUNLIGHT } from './sky';
import { now } from './weather';

/** Fair weather cumulus: heaps of puffs on a flat bottom, standing in rows along the wind. Each puff knows how much sun the rest of its cloud leaves it. */
interface Puff { x: number; y: number; z: number; r: number; turn: number; tile: number; sun: number; n: [number, number, number] }
interface Cloud { x: number; z: number; w: number; base: number; top: number; all: Puff[]; main: number }
const BASE = 2050, far = PHONE ? 52000 : 64000;
function grow(r: () => number, x: number, z: number, w: number): Cloud {
  const base = BASE + (r() - .5) * 90, kind = r(), H = Math.min(w * .8, 420 + w * .24) * (w < 700 ? .22 + .62 * kind * kind : .42 + .5 * kind) + 40, thin = w < 700 ? .34 + .3 * r() : .62, yaw = .5 + (r() - .5) * .7, c = Math.cos(yaw), s = Math.sin(yaw), all: Puff[] = [], add = (a: number, y: number, b: number, q: number) => all.push({ x: x + a * c + b * s, y: base + y, z: z - a * s + b * c, r: q, turn: (r() - .5) * 1.1, tile: Math.floor(r() * 4), sun: 1, n: [0, 1, 0] });
  // towers, the highest near the middle, each a pile that gets narrower
  const towers = w < 260 ? 1 + Math.round(r() * 2) : 3 + Math.round(w / 260 + r() * 2); const T: [number, number, number, number][] = []; for (let i = 0; i < towers; i++) { const a = r() * 6.283, q = i ? Math.sqrt(r()) * .78 : .1, h = H * (1 - .75 * q * q) * (.4 + .6 * r()), t = Math.min(w * (.24 + .2 * r()), h * .7 + 60); T.push([Math.cos(a) * q * w, Math.sin(a) * q * w * thin, h, t]); }
  for (const [a, b, h, t] of T) { const k = Math.max(1, Math.round(h / (t * .75))); for (let i = 0; i < k; i++) { const f = k === 1 ? .35 : i / (k - 1), q = t * (1.1 - .42 * f); add(a + (r() - .5) * t * .4, Math.max(q * .28, h * f - q * .35), b + (r() - .5) * t * .4, q); } }
  // one level floor under them all, with torn bits at its rim
  for (let i = 0, n = 3 + Math.round(Math.min(w / 260, 5)); i < n; i++) { const a = (i + r() * .7) / n * 6.283, q = .3 + .55 * r(), t = Math.min(w * .28, 60 + H * .5) * (1.15 - .5 * q) * (.75 + .5 * r()) + 14; add(Math.cos(a) * q * w, t * (.05 + .16 * r()), Math.sin(a) * q * w * thin, t); }
  const main = all.length; for (let i = 0; i < main * (PHONE ? .45 : .65); i++) { const p = all[Math.floor(r() * main)], e = Math.acos(1 - r() * 1.15), g = r() * 6.283, q = p.r * (.4 + .3 * r()), d = p.r * .74, y = p.y - base + Math.cos(e) * d; if (y < q * .15) continue; all.push({ x: p.x + Math.sin(e) * Math.cos(g) * d, y: base + y, z: p.z + Math.sin(e) * Math.sin(g) * d, r: q, turn: r() * 6.283, tile: Math.floor(r() * 4), sun: 1, n: [0, 1, 0] }); }
  const top = Math.max(...all.map((p) => p.y + p.r)) - base, my = base + top * .3;
  for (const p of all) { let way = 0; for (let i = 0; i < main; i++) { const o = all[i]; if (o === p) continue; const a = o.x - p.x, b = o.y - p.y, d = o.z - p.z, l = a * SUN.x + b * SUN.y + d * SUN.z; if (l < 0) continue; const m = a * a + b * b + d * d - l * l, R = o.r * .72; if (m < R * R) way += Math.min(l + R * .5, 2 * Math.sqrt(R * R - m)); } p.sun = .34 + .66 * Math.exp(-way / 420); const v = new THREE.Vector3((p.x - x) / w, (p.y - my) / (top * .6), (p.z - z) / w).normalize(); p.n = [v.x, v.y, v.z]; }
  return { x, z, w, base, top, all, main };
}
/** The sky of the day. The airfield itself stays in the sun: its light is baked for it. */
const sky: Cloud[] = (() => {
  const r = rng(23), l: Cloud[] = [], dir = 1.02, c = Math.cos(dir), s = Math.sin(dir), want = PHONE ? 320 : 480, hash = (i: number, j: number) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); }, patch = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), f = smooth(0, 1, x - i), g = smooth(0, 1, z - j); return (hash(i, j) * (1 - f) + hash(i + 1, j) * f) * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g; };
  for (let n = 0; l.length < want && n < want * 30; n++) {
    const along = (r() - .5) * 150000, row = Math.round((r() - .5) * 30) * 4600 + (r() - .5) * 1500, x = 18000 + along * c - row * s, z = -6000 + along * s + row * c, m = patch(x / 13000, z / 13000); if (r() > smooth(.25, .62, m)) continue;
    const w = 230 + 2500 * r() ** 2.3 * (.3 + .7 * m), k = BASE / SUN.y, sx = x - SUN.x * k, sz = z - SUN.z * k; if (Math.hypot(x, z) < 5200 + w || Math.hypot(sx, sz) < 3600 + w || l.some((o) => Math.hypot(o.x - x, o.z - z) < (o.w + w) * .8)) continue;
    l.push(grow(rng(900 + l.length), x, z, w)); // a cloud's own numbers: its shape may change without moving the others
  }
  return l;
})();
/** How much sun reaches the ground, 0 to 255, on n by n places over 2R by 2R metres. */
export function overcast(n: number, R: number) {
  const o = new Float32Array(n * n), m = (n - 1) / (2 * R), d = new Uint8Array(n * n);
  for (const c of sky) for (let i = 0; i < c.main; i++) { const p = c.all[i], k = p.y / SUN.y, x = (p.x - SUN.x * k + R) * m, z = (p.z - SUN.z * k + R) * m, q = Math.max(p.r * m, .8), a = Math.ceil(q); for (let v = Math.max(0, Math.floor(z - a)); v <= Math.min(n - 1, z + a); v++) for (let u = Math.max(0, Math.floor(x - a)); u <= Math.min(n - 1, x + a); u++) { const e = ((u - x) ** 2 + (v - z) ** 2) / (q * q); if (e < 1) o[v * n + u] += (1 - e) * 2.2; } }
  for (let i = 0; i < o.length; i++) d[i] = 255 * (.34 + .66 * Math.exp(-o[i])); return d;
}
export class Clouds {
  group = new THREE.Group(); list = sky; private m!: THREE.Mesh; private g = new THREE.InstancedBufferGeometry(); private a!: THREE.InstancedBufferAttribute[]; private last = new THREE.Vector3(1e9, 0, 0); private veil!: THREE.Mesh; private q = new THREE.Vector3();
  async load() {
    const t = await tex('tex/cloud.webp'), N = sky.reduce((n, c) => n + c.all.length, 0), g = this.g; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = ['at', 'info', 'face'].map((n) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; }); g.instanceCount = 0;
    const S = SUNLIGHT, m = new THREE.ShaderMaterial({ uniforms: { ...air, map: { value: t } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      // at: middle and size; info: turn, tile, bottom, sun left by the others; face: which way it looks out of the heap, height of the cloud
      vertexShader: `attribute vec4 at, info, face; varying vec2 v; flat varying vec2 tile; varying vec3 w, X, Y, Z, out_; varying vec4 k;
      void main() {
        Z = normalize(cameraPosition - at.xyz); X = normalize(cross(vec3(0., 1., .0001), Z)); Y = cross(Z, X); float a = cos(info.x), b = sin(info.x); vec2 p = position.xy; p.y = max(p.y, min(1., (info.z - .09 * face.w - at.y) / (at.w * max(Y.y, .02)))); /* nothing shows under the floor */ w = at.xyz + (X * p.x + Y * p.y) * at.w;
        vec2 q = vec2(a * p.x + b * p.y, a * p.y - b * p.x); v = q * .5 + .5; tile = vec2(mod(info.y, 2.), floor(info.y * .5)); k = vec4(info.z, info.w, face.w, at.w); out_ = face.xyz;
        vec3 x0 = X, y0 = Y; X = x0 * a + y0 * b; Y = y0 * a - x0 * b; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
      fragmentShader: `varying vec2 v; flat varying vec2 tile; varying vec3 w, X, Y, Z, out_; varying vec4 k; uniform sampler2D map;\n${AIR}
      void main() {
        vec2 f = clamp(v, .006, .994); vec4 t = texture2D(map, (vec2(f.x, 1. - f.y) + tile) * .5); float l = distance(w, cameraPosition), h = (w.y - k.x) / k.z, by = l / k.w, under = smoothstep(.25, .9, -Z.y), a = mix(t.a * .55, t.a, smoothstep(.8, 4., by)); // close by it is mist, not rock
        a *= smoothstep(-.03, .13, h + (t.b - .5) * .10) * smoothstep(.15, 1.1, by) * (1. - smoothstep(${(far * .72).toFixed(0)}., ${far}., l)); if (a < .006) discard;
        // the picture knows from which side light gets in: right and top, left and bottom, and how much in all
        vec2 e = (t.rg - .5) / .6; vec3 s = vec3(dot(uSun, X), dot(uSun, Y), dot(uSun, Z)), d = normalize(w - cameraPosition); float mu = dot(d, uSun), sun = mix(k.y, .30 + .2 * k.y, under), heap = smoothstep(-.7, .8, dot(normalize(out_ + Z * .35), uSun));
        float lit = clamp(t.b * (.80 + .42 * s.z) + .46 * (e.x * s.x + e.y * s.y), .02, 1.15) * mix(.45, 1., heap) * mix(.30, 1., smoothstep(-.02, .46, h + (t.b - .5) * .16)) * sun; vec3 c = vec3(1., .96, .90) * ${(S * .40).toFixed(2)} * lit * uBeam;
        c += uVault * (vec3(.56, .65, .80) * ${(S * .125).toFixed(2)} * (.35 + .75 * t.b) * (.72 + .28 * e.y) * (.50 + .50 * smoothstep(0., .5, h)) + vec3(.34, .34, .32) * ${(S * .035).toFixed(2)} * (1. - .5 * e.y) * (1. - smoothstep(0., .5, h)));
        c += uBeam * vec3(1., .95, .86) * ${(S * .20).toFixed(2)} * pow(max(mu, 0.), 7.) * (.35 + .65 * sun) * (1. - .75 * a); // sun through the thin rim
        gl_FragColor = vec4(hazed(c, cameraPosition, w), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 4; this.group.add(this.m);
    // inside a cloud: white all round, but the cockpit stays clear
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.82, 1.95), transparent: true, opacity: 0, depthWrite: false })); this.veil.renderOrder = 3; this.veil.visible = false; this.veil.frustumCulled = false; this.group.add(this.veil); this.sheets();
  }
  /** A closed cloud: its underside and its upper side, each a disc that goes with the eye. */
  private sheets() {
    const g = new THREE.CircleGeometry(95000, 48).rotateX(-Math.PI / 2), m = (top: boolean) => new THREE.ShaderMaterial({ uniforms: { ...air, grey: this.grey }, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 w; void main() { vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec3 w; uniform float grey;\n${AIR}
      float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float hill(vec2 p, float fp) { float s = 0., a = .5, l = 2600.; mat2 m = mat2(.8, .6, -.6, .8); for (int i = 0; i < 6; i++) { float k = 1. - smoothstep(l * .15, l * .5, fp); s += a * mix(.5, k > 0. ? n2(p / l) : .5, k); p = m * p + 371.; l *= .46; a *= .55; } return s; }
      vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      // heaps side by side with soft furrows between: slope in xy, height in z
      vec3 heaps(vec2 p) { vec2 i = floor(p), f = fract(p), g = vec2(0.); float s = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = vec2(float(x), float(y)); c += h22(i + c) * .9 - f; float w = exp(-7. * dot(c, c)); s += w; g += w * c; } return vec3(2. * g / max(s, 1e-5), 1. + log(max(s, 1e-5)) / 7.); }
      void main() { float fa = length(dFdx(w.xz)), fb = length(dFdy(w.xz)), fp = sqrt(max(fa, fb) * max(min(fa, fb), max(fa, fb) * .04)); vec3 c; ${top ? `
        vec2 q = w.xz + 260. * (vec2(n2(w.xz / 900.), n2(w.xz / 900. + 40.)) - .5); vec3 sum = vec3(0.); float l = 1500., a = 1.; for (int i = 0; i < 4; i++) { float k = 1. - smoothstep(l * .12, l * .45, fp); if (k > 0.) sum += heaps(q / l + float(i) * 17.3) * vec3(vec2(a * k), a * l / 1500. * k); q = mat2(.8, .6, -.6, .8) * q; l *= .42; a *= .8; }
        float big = hill(w.xz * .35, fp * .35), h = clamp(.25 + .55 * sum.z * .6 + .5 * (big - .5), 0., 1.); vec3 n = normalize(vec3(-sum.xy * .42, 1.)); float lit = smoothstep(-.15, 1., dot(n, uSun)); c = vec3(1., .955, .89) * ${(SUNLIGHT * .27).toFixed(2)} * uBeam * lit * (.55 + .5 * h) + uVault * vec3(.50, .60, .78) * ${(SUNLIGHT * .10).toFixed(2)} * (.35 + 1.1 * h);` : `
        float h = hill(w.xz * vec2(1., .8), fp); c = uVault * vec3(1.50, 1.60, 1.74) * grey * (.30 + 1.55 * h);`}
        gl_FragColor = vec4(hazed(c, cameraPosition, w), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.under = new THREE.Mesh(g, m(false)); this.over = new THREE.Mesh(g, m(true)); for (const o of [this.under, this.over]) { o.frustumCulled = false; o.renderOrder = -1.5; o.visible = false; this.group.add(o); }
  }
  private under!: THREE.Mesh; private over!: THREE.Mesh; private grey = { value: 1 }; private lift = 0; private of = '';
  /** How deep in cloud a place lies, 0 to 1. */
  inside(p: THREE.Vector3) {
    const lid = now.day.lid; if (lid && p.y > lid[0] - 60 && p.y < lid[1] + 60) { const k = smooth(lid[0] - 50, lid[0] + 50, p.y) * (1 - smooth(lid[1] - 90, lid[1] + 25, p.y)); if (k > .01) return k; }
    p = this.q.set(p.x, p.y - this.lift, p.z); if (p.y < BASE - 60 || p.y > BASE + 1500) return 0; let s = 0;
    for (const c of sky) { if (Math.abs(c.x - p.x) > c.w * 1.6 || Math.abs(c.z - p.z) > c.w * 1.6) continue; for (let i = 0; i < c.main; i++) { const o = c.all[i], d = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) / (o.r * .8); if (d < 1) s += (1 - d) * 5; } s *= smooth(-20, 60, p.y - c.base); if (s) break; }
    return clamp(s);
  }
  /** The farthest puffs are drawn first; of clouds far away only the large ones. */
  update(cam: THREE.Camera, t: number) {
    void t; if (!this.m) return; const e = cam.position, lid = now.day.lid; this.lift = lid ? lid[1] - 170 - BASE : 0; this.grey.value = now.day.grey;
    this.under.visible = !!lid && e.y < lid[0] + 60; this.over.visible = !!lid && e.y > lid[1] - 100; if (lid) { this.under.position.set(e.x, Math.max(lid[0], e.y + 12), e.z); this.over.position.set(e.x, Math.min(lid[1], e.y - 12), e.z); } // while the eye goes through, they give way this.m.visible = !lid || e.y > lid[1] - 100; if (this.of !== now.kind) { this.of = now.kind; this.last.set(1e9, 0, 0); }
    const v = this.inside(e), o = this.veil; o.visible = v > .01; if (o.visible) { const q = o.material as THREE.MeshBasicMaterial, b = lid && e.y < lid[1] + 60 ? now.day.grey * .8 + (1 - now.day.grey * .8) * smooth(lid[0], lid[1], e.y) : 1; q.opacity = v * (lid ? 1 : .97); const z = air.uVault.value; q.color.setRGB(1.75 * b * z.x, 1.82 * b * z.y, 1.95 * b * z.z); cam.getWorldDirection(this.q); o.position.copy(e).addScaledVector(this.q, 5); o.quaternion.copy(cam.quaternion); }
    if (e.distanceToSquared(this.last) < 200 * 200) return; this.last.copy(e);
    const l: { p: Puff; c: Cloud; d: number }[] = []; for (const c of sky) { const d = Math.hypot(c.x - e.x, c.z - e.z); if (d > far) continue; const n = d < (PHONE ? 11000 : 18000) ? c.all.length : c.main; for (let i = 0; i < n; i++) { const p = c.all[i]; l.push({ p, c, d: (p.x - e.x) ** 2 + (p.y + this.lift - e.y) ** 2 + (p.z - e.z) ** 2 }); } }
    l.sort((a, b) => b.d - a.d); const [A, B, C] = this.a; l.forEach(({ p, c }, i) => { A.setXYZW(i, p.x, p.y + this.lift, p.z, p.r * 1.62); B.setXYZW(i, p.turn, p.tile, c.base + this.lift, p.sun); C.setXYZW(i, p.n[0], p.n[1], p.n[2], c.top); }); this.g.instanceCount = l.length; for (const b of this.a) { b.clearUpdateRanges(); b.addUpdateRange(0, l.length * 4); b.needsUpdate = true; }
  }
}
