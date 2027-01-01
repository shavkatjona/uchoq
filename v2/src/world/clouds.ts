import * as THREE from 'three';
import { clamp, PHONE, rng, smooth, tex } from '../util';
import { AIR, air, SUN, SUNLIGHT } from './sky';

/** Fair weather cumulus: heaps of puffs on a flat bottom, standing in rows along the wind. Each puff knows how much sun the rest of its cloud leaves it. */
interface Puff { x: number; y: number; z: number; r: number; turn: number; tile: number; sun: number; n: [number, number, number] }
interface Cloud { x: number; z: number; w: number; base: number; top: number; all: Puff[]; main: number }
const BASE = 2050, far = PHONE ? 52000 : 64000;
function grow(r: () => number, x: number, z: number, w: number): Cloud {
  const base = BASE + (r() - .5) * 90, H = Math.min(w, 700 + w * .2) * (.42 + r() * .5) + 60, yaw = .5 + (r() - .5) * .7, c = Math.cos(yaw), s = Math.sin(yaw), all: Puff[] = [], add = (a: number, y: number, b: number, q: number) => all.push({ x: x + a * c + b * s, y: base + y, z: z - a * s + b * c, r: q, turn: r() * 6.283, tile: Math.floor(r() * 4), sun: 1, n: [0, 1, 0] });
  // towers, the highest near the middle, each a pile that gets narrower
  const towers = 2 + Math.round(w / 190 + r() * 2); const T: [number, number, number, number][] = []; for (let i = 0; i < towers; i++) { const a = r() * 6.283, q = i ? Math.sqrt(r()) * .78 : .1, h = H * (1 - .75 * q * q) * (.55 + .45 * r()), t = Math.min(w * (.27 + .16 * r()), h * .55 + 60); T.push([Math.cos(a) * q * w, Math.sin(a) * q * w * .62, h, t]); }
  for (const [a, b, h, t] of T) { const k = Math.max(1, Math.round(h / (t * .75))); for (let i = 0; i < k; i++) { const f = k === 1 ? .35 : i / (k - 1), q = t * (1.1 - .42 * f); add(a + (r() - .5) * t * .4, Math.max(q * .28, h * f - q * .35), b + (r() - .5) * t * .4, q); } }
  const main = all.length; for (let i = 0; i < main * (PHONE ? 1.6 : 2.6); i++) { const p = all[Math.floor(r() * main)], e = Math.acos(1 - r() * 1.15), g = r() * 6.283, q = p.r * (.28 + .3 * r()), d = p.r * .74, y = p.y - base + Math.cos(e) * d; if (y < q * .15) continue; all.push({ x: p.x + Math.sin(e) * Math.cos(g) * d, y: base + y, z: p.z + Math.sin(e) * Math.sin(g) * d, r: q, turn: r() * 6.283, tile: Math.floor(r() * 4), sun: 1, n: [0, 1, 0] }); }
  const top = Math.max(...all.map((p) => p.y + p.r)) - base, my = base + top * .3;
  for (const p of all) { let way = 0; for (let i = 0; i < main; i++) { const o = all[i]; if (o === p) continue; const a = o.x - p.x, b = o.y - p.y, d = o.z - p.z, l = a * SUN.x + b * SUN.y + d * SUN.z; if (l < 0) continue; const m = a * a + b * b + d * d - l * l, R = o.r * .72; if (m < R * R) way += Math.min(l + R * .5, 2 * Math.sqrt(R * R - m)); } p.sun = .16 + .84 * Math.exp(-way / 210); const v = new THREE.Vector3((p.x - x) / w, (p.y - my) / (top * .6), (p.z - z) / w).normalize(); p.n = [v.x, v.y, v.z]; }
  return { x, z, w, base, top, all, main };
}
/** The sky of the day. The airfield itself stays in the sun: its light is baked for it. */
const sky: Cloud[] = (() => {
  const r = rng(23), l: Cloud[] = [], dir = 1.02, c = Math.cos(dir), s = Math.sin(dir), want = PHONE ? 300 : 520, hash = (i: number, j: number) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); }, patch = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), f = smooth(0, 1, x - i), g = smooth(0, 1, z - j); return (hash(i, j) * (1 - f) + hash(i + 1, j) * f) * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g; };
  for (let n = 0; l.length < want && n < want * 30; n++) {
    const along = (r() - .5) * 150000, row = Math.round((r() - .5) * 30) * 4600 + (r() - .5) * 1500, x = 18000 + along * c - row * s, z = -6000 + along * s + row * c, m = patch(x / 13000, z / 13000); if (r() > smooth(.25, .62, m)) continue;
    const w = 210 + 1500 * r() ** 2.3 * (.35 + .65 * m), k = BASE / SUN.y, sx = x - SUN.x * k, sz = z - SUN.z * k; if (Math.hypot(x, z) < 5200 + w || Math.hypot(sx, sz) < 3600 + w || l.some((o) => Math.hypot(o.x - x, o.z - z) < (o.w + w) * .95)) continue;
    l.push(grow(r, x, z, w));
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
        Z = normalize(cameraPosition - at.xyz); X = normalize(cross(vec3(0., 1., .0001), Z)); Y = cross(Z, X); float a = cos(info.x), b = sin(info.x); vec2 p = position.xy; w = at.xyz + (X * p.x + Y * p.y) * at.w;
        vec2 q = vec2(a * p.x + b * p.y, a * p.y - b * p.x); v = q * .5 + .5; tile = vec2(mod(info.y, 2.), floor(info.y * .5)); k = vec4(info.z, info.w, face.w, at.w); out_ = face.xyz;
        vec3 x0 = X, y0 = Y; X = x0 * a + y0 * b; Y = y0 * a - x0 * b; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      }`,
      fragmentShader: `varying vec2 v; flat varying vec2 tile; varying vec3 w, X, Y, Z, out_; varying vec4 k; uniform sampler2D map;\n${AIR}
      void main() {
        vec2 f = clamp(v, .01, .99); vec4 t = texture2D(map, (vec2(f.x, 1. - f.y) + tile) * .5); float l = distance(w, cameraPosition), h = (w.y - k.x) / k.z, by = l / k.w, under = smoothstep(.2, .85, -Z.y), sun = mix(k.y, .22 + .12 * k.y, under), det = (.25 + .75 * smoothstep(1.5, 9., by)) * (1. - .35 * under), a = mix(smoothstep(.0, 1.6, t.a) * .9, t.a, smoothstep(1., 7., by)); // close by it is mist, not rock
        a *= smoothstep(-.02, .07, h + (t.b - .5) * .05) * smoothstep(.15, 1.1, by) * (1. - smoothstep(${(far * .72).toFixed(0)}., ${far}., l)); if (a < .012) discard;
        vec2 e = (t.rg * 2. - 1.) * det; t.b = mix(.55, t.b, det); vec3 n = normalize(X * e.x + Y * e.y + Z * sqrt(max(0., 1. - dot(e, e))) + out_ * .7), d = normalize(w - cameraPosition); float mu = dot(d, uSun);
        float lit = sun * smoothstep(-.35, .95, dot(n, uSun)) * (.72 + .28 * t.b); vec3 c = vec3(1., .955, .89) * ${(S * .30).toFixed(2)} * lit;
        c += vec3(.50, .60, .78) * ${(S * .115).toFixed(2)} * (.42 + .58 * clamp(n.y * .5 + .5, 0., 1.)) * (.6 + .4 * t.b) * (.62 + .38 * smoothstep(0., .55, h)) + vec3(.40, .37, .29) * ${(S * .05).toFixed(2)} * clamp(.5 - n.y * .5, 0., 1.);
        c += vec3(1., .95, .86) * ${(S * .16).toFixed(2)} * pow(max(mu, 0.), 10.) * sun * .6 * (1. - .7 * a); // sun through the thin rim
        gl_FragColor = vec4(hazed(c, cameraPosition, w), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.m = new THREE.Mesh(g, m); this.m.frustumCulled = false; this.m.renderOrder = 4; this.group.add(this.m);
    // inside a cloud: white all round, but the cockpit stays clear
    this.veil = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.75, 1.82, 1.95), transparent: true, opacity: 0, depthWrite: false })); this.veil.renderOrder = 3; this.veil.visible = false; this.veil.frustumCulled = false; this.group.add(this.veil);
  }
  /** How deep in cloud a place lies, 0 to 1. */
  inside(p: THREE.Vector3) {
    if (p.y < BASE - 60 || p.y > BASE + 1500) return 0; let s = 0;
    for (const c of sky) { if (Math.abs(c.x - p.x) > c.w * 1.6 || Math.abs(c.z - p.z) > c.w * 1.6) continue; for (let i = 0; i < c.main; i++) { const o = c.all[i], d = Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) / (o.r * .8); if (d < 1) s += (1 - d) * 5; } s *= smooth(-20, 60, p.y - c.base); if (s) break; }
    return clamp(s);
  }
  /** The farthest puffs are drawn first; of clouds far away only the large ones. */
  update(cam: THREE.Camera, t: number) {
    void t; if (!this.m) return; const e = cam.position, v = this.inside(e), o = this.veil; o.visible = v > .01; if (o.visible) { (o.material as THREE.MeshBasicMaterial).opacity = v * .97; cam.getWorldDirection(this.q); o.position.copy(e).addScaledVector(this.q, 5); o.quaternion.copy(cam.quaternion); }
    if (e.distanceToSquared(this.last) < 200 * 200) return; this.last.copy(e);
    const l: { p: Puff; c: Cloud; d: number }[] = []; for (const c of sky) { const d = Math.hypot(c.x - e.x, c.z - e.z); if (d > far) continue; const n = d < (PHONE ? 11000 : 18000) ? c.all.length : c.main; for (let i = 0; i < n; i++) { const p = c.all[i]; l.push({ p, c, d: (p.x - e.x) ** 2 + (p.y - e.y) ** 2 + (p.z - e.z) ** 2 }); } }
    l.sort((a, b) => b.d - a.d); const [A, B, C] = this.a; l.forEach(({ p, c }, i) => { A.setXYZW(i, p.x, p.y, p.z, p.r * 1.12); B.setXYZW(i, p.turn, p.tile, c.base, p.sun); C.setXYZW(i, p.n[0], p.n[1], p.n[2], c.top); }); this.g.instanceCount = l.length; for (const b of this.a) { b.clearUpdateRanges(); b.addUpdateRange(0, l.length * 4); b.needsUpdate = true; }
  }
}
