import * as THREE from 'three';
import { LAID } from './order';
import { inAir, near, SUN } from './sky';
import { A } from './field';
import { merged, type Piece } from './outline';

/** What a face is made of; the shader paints each in metres, so nothing repeats and no picture is loaded. */
export const K = { plain: 0, wall: 1, sheet: 2, concrete: 3, glass: 4, steel: 5, brick: 6, felt: 7, door: 8, fence: 9, cloth: 10, earth: 11, paint: 12, tyre: 13, hide: 14, plate: 15, rubber: 16, entry: 17, cooler: 18, vault: 19 } as const;
export type Kind = keyof typeof K;
/** colour, kind, and for walls: metres from window to window and from floor to floor. */
export interface Skin { c: number; k?: Kind; a?: number; b?: number }
type V3 = [number, number, number];
/** Where a thing's top throws its shadow, per metre of height, in the world's own axes. */
export const SX = -SUN.x / SUN.y, SZ = -SUN.z / SUN.y;
const sunL = SUN.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -A);
/** The same in the axes of the field. */
export const LX = -sunL.x / sunL.y, LZ = -sunL.z / sunL.y;
/** Outline of a cloud of points. */
export function hull(l: [number, number][]) {
  const q = l.sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (l: [number, number][]) => { const h: [number, number][] = []; for (const p of l) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(q), ...half(q.slice().reverse())];
}

/** Collects faces of things that never move into one mesh, and the outlines of their shadows into another. Local frame: x = u, z = -v. */
export class Kit {
  private P: number[] = []; private N: number[] = []; private C: number[] = []; private S: number[] = []; private D: number[] = []; private I: number[] = []; private sp: number[] = []; private si: number[] = []; private hull: [number, number][] = [];
  private m = new THREE.Matrix4(); private stack: THREE.Matrix4[] = []; private v = new THREE.Vector3(); private col = new THREE.Color(); private seed = 1;
  /** Everything inside f stands at u, v, turned by yaw (from u towards v), and throws one shadow. */
  at(u: number, v: number, yaw: number, f: () => void, y = 0) { this.stack.push(this.m.clone()); this.m.multiply(new THREE.Matrix4().makeRotationY(yaw).setPosition(u, y, -v)); const top = this.stack.length === 1, from = this.P.length; if (top) this.hull = []; this.seed = (this.seed * 16807) % 2147483647; f(); if (top) { this.cast(); this.spot(from); } this.m.copy(this.stack.pop()!); return this; }
  /** Where things are being put just now. */
  here() { return this.m.clone(); }
  private p(a: V3) { return this.v.set(a[0], a[1], a[2]).applyMatrix4(this.m); }
  /** Four corners, anticlockwise from outside; the first two along the bottom. */
  quad(a: V3, b: V3, c: V3, d: V3, s: Skin, off: [number, number] = [0, 0]) {
    const q = [a, b, c, d].map((x) => this.p(x).clone()), e = q[1].clone().sub(q[0]), f = q[3].clone().sub(q[0]), g = q[2].clone().sub(q[1]), W = e.length() || q[2].distanceTo(q[3]), H = Math.max(f.length(), g.length()), n = e.lengthSq() > 1e-8 ? e.clone().cross(q[2].clone().sub(q[0])) : q[2].clone().sub(q[0]).cross(f); n.normalize(); this.col.set(s.c); const i = this.P.length / 3, ud: [number, number][] = [[0, 0], [W, 0], [W, H], [0, H]];
    q.forEach((x, k) => { this.P.push(x.x, x.y, x.z); this.N.push(n.x, n.y, n.z); this.C.push(this.col.r, this.col.g, this.col.b); this.S.push(ud[k][0] + off[0], ud[k][1] + off[1], W, H); this.D.push(K[s.k ?? 'plain'], s.a ?? 0, s.b ?? 0, (this.seed % 997) / 997); this.hull.push([x.x + LX * x.y, x.z + LZ * x.y]); });
    this.I.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  /** A box standing on y; x and z are its middle. Without `all`, its lower side is left out. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, side: Skin, top: Skin = side, all = false) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h;
    this.quad([a, y, e], [b, y, e], [b, t, e], [a, t, e], side); this.quad([b, y, c], [a, y, c], [a, t, c], [b, t, c], side); this.quad([b, y, e], [b, y, c], [b, t, c], [b, t, e], side); this.quad([a, y, c], [a, y, e], [a, t, e], [a, t, c], side); this.quad([a, t, e], [b, t, e], [b, t, c], [a, t, c], top); if (all) this.quad([a, y, c], [b, y, c], [b, y, e], [a, y, e], side); return this;
  }
  /** Bar from a to b with a square or many-sided section. */
  bar(a: V3, b: V3, r: number, s: Skin, n = 4, r2 = r) {
    const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p), l = d.length(); d.normalize(); const u = Math.abs(d.y) < .9 ? new THREE.Vector3(0, 1, 0).cross(d).normalize() : new THREE.Vector3(1, 0, 0).addScaledVector(d, -d.x).normalize(), w = d.clone().cross(u), at = (i: number, t: number): V3 => { const g = (i + .5) / n * Math.PI * 2, q = t ? r2 : r, k = p.clone().addScaledVector(d, t * l).addScaledVector(u, Math.cos(g) * q).addScaledVector(w, Math.sin(g) * q); return [k.x, k.y, k.z]; };
    const first = this.P.length; for (let i = 0; i < n; i++) this.quad(at(i, 0), at(i + 1, 0), at(i + 1, 1), at(i, 1), s, [i * 2 * Math.PI * r / n, 0]);
    if (n > 5) { const inv = this.m, x = new THREE.Vector3(), c0 = p.clone().applyMatrix4(inv), dd = d.clone().transformDirection(inv); for (let i = first; i < this.P.length; i += 3) { x.set(this.P[i], this.P[i + 1], this.P[i + 2]).sub(c0); x.addScaledVector(dd, -x.dot(dd)).normalize(); this.N[i] = x.x; this.N[i + 1] = x.y; this.N[i + 2] = x.z; } }
    return this;
  }
  /** Upright or lying drum with ends. */
  drum(a: V3, b: V3, r: number, s: Skin, n = 14, r2 = r, cap = s) { this.bar(a, b, r, s, n, r2); const p = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(p).normalize(), u = Math.abs(d.y) < .9 ? new THREE.Vector3(0, 1, 0).cross(d).normalize() : new THREE.Vector3(1, 0, 0), w = d.clone().cross(u), e = (c: V3, q: number, f: number) => { const at = (i: number): V3 => { const g = (i * f + .5) / n * Math.PI * 2, k = new THREE.Vector3(...c).addScaledVector(u, Math.cos(g) * q).addScaledVector(w, Math.sin(g) * q); return [k.x, k.y, k.z]; }; for (let i = 0; i < n; i += 2) this.quad(at(i), at(i + 1), at(i + 2), c, cap); }; e(b, r2, 1); e(a, r, -1); return this; }
  /** Roof with two slopes over a house w by d that ends at height y; the ridge runs along x. Gable ends included. */
  gable(w: number, d: number, y: number, rise: number, roof: Skin, end: Skin, over = .5) {
    const a = w / 2, b = d / 2, o = over, k = rise / b, e = y - o * k, A_ = a + o, t = .16;
    for (const s of [1, -1]) { this.quad([-s * A_, e + t, s * (b + o)], [s * A_, e + t, s * (b + o)], [s * A_, y + rise + t, 0], [-s * A_, y + rise + t, 0], roof); this.quad([s * A_, e, s * (b + o)], [-s * A_, e, s * (b + o)], [-s * A_, y + rise, 0], [s * A_, y + rise, 0], { c: 0x6d6a64 }); this.quad([-s * A_, e, s * (b + o)], [s * A_, e, s * (b + o)], [s * A_, e + t, s * (b + o)], [-s * A_, e + t, s * (b + o)], { c: 0xb9b6ae });
      const g = (x: number, m: Skin) => this.quad([s * x, y, s * b], [s * x, y, -s * b], [s * x, y + rise, 0], [s * x, y + rise, 0], m); g(a, end); for (const q of [1, -1]) this.quad([s * A_, e, s * q * (b + o) * 1], [s * A_, y + rise, 0], [s * A_, y + rise + t, 0], [s * A_, e + t, s * q * (b + o)], { c: 0xb9b6ae }); }
    return this;
  }
  /** Outline in x and y (anticlockwise seen from +z), pushed from z0 to z1; `edge` paints the rim. */
  prism(pts: [number, number][], z0: number, z1: number, face: Skin, edge: Skin = face) {
    const n = pts.length, c: [number, number] = [pts.reduce((a, p) => a + p[0], 0) / n, pts.reduce((a, p) => a + p[1], 0) / n]; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; this.quad([a[0], a[1], z1], [b[0], b[1], z1], [c[0], c[1], z1], [c[0], c[1], z1], face); this.quad([b[0], b[1], z0], [a[0], a[1], z0], [c[0], c[1], z0], [c[0], c[1], z0], face); this.quad([b[0], b[1], z1], [a[0], a[1], z1], [a[0], a[1], z0], [b[0], b[1], z0], edge); } return this;
  }
  /** Smooth body through ovals along x: [x, middle height, half height, half width, middle z]. */
  loft(r: [number, number, number, number, number?][], s: Skin, n = 12) {
    const at = (k: number, i: number): V3 => { const [x, y, h, w, z = 0] = r[k], a = i / n * 2 * Math.PI; return [x, y + Math.sin(a) * h, z + Math.cos(a) * w]; }, first = this.P.length / 3;
    for (let k = 0; k + 1 < r.length; k++) for (let i = 0; i < n; i++) this.quad(at(k + 1, i), at(k, i), at(k, i + 1), at(k + 1, i + 1), s);
    return this.smooth(first);
  }
  /** How many corners there are so far, for `smooth`. */
  get corners() { return this.P.length / 3; }
  /** Every corner since `first` takes the mean of the faces that meet there. */
  smooth(first: number) {
    const m = new Map<string, THREE.Vector3>(), key = (i: number) => `${this.P[i * 3].toFixed(2)},${this.P[i * 3 + 1].toFixed(2)},${this.P[i * 3 + 2].toFixed(2)}`; for (let i = first; i < this.P.length / 3; i++) { const q = key(i), v = m.get(q) ?? m.set(q, new THREE.Vector3()).get(q)!; v.x += this.N[i * 3]; v.y += this.N[i * 3 + 1]; v.z += this.N[i * 3 + 2]; } for (let i = first; i < this.P.length / 3; i++) { const v = m.get(key(i))!.clone().normalize(); this.N[i * 3] = v.x; this.N[i * 3 + 1] = v.y; this.N[i * 3 + 2] = v.z; } return this;
  }
  /** Shadow on the ground: the outline of everything put down since `at` began, seen from the sun. */
  private cast() {
    if (this.hull.length < 3) return;
    const h = hull(this.hull), i = this.sp.length / 3; for (const p of h) this.sp.push(p[0], 0, p[1]); for (let k = 1; k + 1 < h.length; k++) this.si.push(i, i + k + 1, i + k); this.hull = [];
  }
  /** Middle and reach on the ground of each thing, see casts(). */
  private spots: [number, number, number][] = [];
  private spot(from: number) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let i = from; i < this.P.length; i += 3) { a = Math.min(a, this.P[i]); b = Math.max(b, this.P[i]); c = Math.min(c, this.P[i + 2]); d = Math.max(d, this.P[i + 2]); } if (b >= a) this.spots.push([(a + b) / 2, (c + d) / 2, Math.hypot(b - a, d - c) / 2]); }
  /** What stands here so far throws no shadow. */
  still() { this.hull = []; }
  /** Only the shadow of a box w by h by d. */
  only(w: number, h: number, d: number) { this.hull = []; for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) for (const y of [0, h]) { const q = this.p([x, y, z]); this.hull.push([q.x + LX * q.y, q.z + LZ * q.y]); } }
  /** Only the shadow of these points: x, height, z. */
  hullOf(l: [number, number, number?][]) { this.hull = l.map(([x, y, z = 0]) => { const q = this.p([x, y, z]); return [q.x + LX * q.y, q.z + LZ * q.y]; }); }
  /** The shadow of something made of several pieces, in its true shape. */
  shape(l: Piece[]) { this.hull = []; const t = merged(l.map((p) => hull(p.map(([x, y, z = 0]): [number, number] => { const q = this.p([x, y, z]); return [q.x + LX * q.y, q.z + LZ * q.y]; })))); for (let i = 0; i < t.length; i += 2) { this.si.push(this.sp.length / 3); this.sp.push(t[i], 0, t[i + 1]); } }
  get faces() { return this.I.length / 3; }
  build(skin: THREE.Material, shade: THREE.Material) {
    const o = new THREE.Group(), g = new THREE.BufferGeometry(), f = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', this.P, 3); f('normal', this.N, 3); f('color', this.C, 3); f('face', this.S, 4); f('stuff', this.D, 4); g.setIndex(this.I); const m = new THREE.Mesh(g, skin); m.receiveShadow = true; m.userData.spots = this.spots; o.add(m);
    if (this.si.length) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(this.sp, 3)); q.setIndex(this.si); const s = new THREE.Mesh(q, shade); s.renderOrder = -.5; o.add(s); }
    return o;
  }
}
/** The real shadow map reaches 40 m at most: whatever has nothing within REACH of the eye is left out of it. */
const REACH = 110;
export const casts = (o: THREE.Object3D, eye: THREE.Vector3) => { const m = o.children[0]; m.castShadow = (m.userData.spots as [number, number, number][]).some(([x, z, r]) => Math.hypot(x - eye.x, z - eye.z) < r + REACH); };
/** Leaves out of a mesh of four-cornered faces what the eye cannot see from where it is: faces smaller than a dot, and far ones that look away. `eye` in the mesh's own axes; does its work again only after a stretch. */
export function slim(o: THREE.Object3D, eye: THREE.Vector3) {
  const m = o.children[0] as THREE.Mesh, g = m.geometry, d = m.userData as { slim?: { q: Float32Array; all: Uint32Array; at: THREE.Vector3 } };
  if (!d.slim) { const I = g.index!, P = g.getAttribute('position'), F = g.getAttribute('face'), n = I.count / 6, q = new Float32Array(n * 7), all = new Uint32Array(I.array); const e = [0, 1, 2, 3].map(() => new THREE.Vector3()), N = new THREE.Vector3(), M = new THREE.Vector3(); for (let i = 0; i < n; i++) { const a = all[i * 6], c = all[i * 6 + 2]; e.forEach((v, k) => v.fromBufferAttribute(P, a + k)); N.crossVectors(e[2].clone().sub(e[0]), e[3].clone().sub(e[1])); M.copy(N).normalize(); q.set([(P.getX(a) + P.getX(c)) / 2, (P.getY(a) + P.getY(c)) / 2, (P.getZ(a) + P.getZ(c)) / 2, Math.sqrt(F.getZ(a) * F.getW(a)) || .01, M.x, M.y, M.z], i * 7); } const i = new THREE.BufferAttribute(new Uint32Array(all), 1); i.setUsage(THREE.DynamicDrawUsage); g.computeBoundingSphere(); g.setIndex(i); d.slim = { q, all, at: new THREE.Vector3(1e9, 0, 0) }; }
  const { q, all, at } = d.slim, b = g.boundingSphere!, move = Math.max(12, (b.center.distanceTo(eye) - b.radius) * .08); if (at.distanceTo(eye) < move) return; at.copy(eye);
  const out = g.index!.array as Uint32Array; let k = 0; for (let i = 0, n = q.length / 7; i < n; i++) { const j = i * 7, x = eye.x - q[j], y = eye.y - q[j + 1], z = eye.z - q[j + 2], l = Math.sqrt(x * x + y * y + z * z), size = q[j + 3]; if (l > NEAR_ + size) { if (size < (l - move) * DOT) continue; if (x * q[j + 4] + y * q[j + 5] + z * q[j + 6] < -(move + size)) continue; } for (let c = 0; c < 6; c++) out[k++] = all[i * 6 + c]; }
  g.setDrawRange(0, k); g.index!.needsUpdate = true;
}
/** Within NEAR_ metres all faces stay: the real shadow needs them too. DOT: how much of its distance a face must measure to be worth drawing. */
const NEAR_ = 170, DOT = .0011;
/** One material for everything built. */
export function skin() {
  return inAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 face, stuff; varying vec4 vF; flat varying vec4 vK;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = face; vK = stuff;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vF; flat varying vec4 vK; float kRough, kMetal, kGlow = 0.; vec3 kLamp = vec3(0.); vec2 kBump;
      float h31(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n31(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h31(i), h31(i + vec2(1, 0)), f.x), mix(h31(i + vec2(0, 1)), h31(i + vec2(1, 1)), f.x), f.y); }
      /** The eye and the sun as seen by the face: along it, up it, out of it. */
      void frame_(vec3 vAir, vec3 uSun, out vec3 eye, out vec3 sun) { vec3 px = dFdx(vAir), py = dFdy(vAir); vec2 a = dFdx(vF.xy), b = dFdy(vF.xy); float dt = a.x * b.y - b.x * a.y; if (abs(dt) < 1e-9) { eye = vec3(0., 0., 1.); sun = vec3(0., 1., -1.); return; } vec3 T = normalize((px * b.y - py * a.y) / dt), B = normalize((py * a.x - px * b.x) / dt), N = normalize(cross(T, B)), V = normalize(cameraPosition - vAir); eye = vec3(dot(V, T), dot(V, B), max(.07, dot(V, N))); sun = vec3(dot(uSun, T), dot(uSun, B), dot(uSun, N)); }
      float bnd(float x, float a, float b, float w) { return clamp((x - a) / w + .5, 0., 1.) * clamp((b - x) / w + .5, 0., 1.); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 p = vF.xy, q = p + vK.w * 91.7; float W = vF.z, H = vF.w; int k = int(vK.x + .5); vec2 fw = max(fwidth(p), vec2(.004)); float f = max(fw.x, fw.y); vec3 c = diffuseColor.rgb; kRough = .88; kMetal = 0.; kBump = vec2(0.);
        float fine = 1. - smoothstep(.02, .35, f), dirt = n31(q * .35) * .6 + n31(q * 1.3) * .4, run = n31(vec2(q.x * 2.7, q.y * .18));
        if (k == 1 || k == 6) { // plaster or brick with rows of windows
          c *= .88 + .2 * dirt; c *= 1. - .22 * smoothstep(.55, .95, run) * smoothstep(0., H, p.y); 
          if (k == 6) { vec2 b = vec2(p.x / .26, p.y / .077); b.x += .5 * mod(floor(b.y), 2.); vec2 g = fract(b); float mort = max(1. - bnd(g.x, .03, .97, fw.x / .26), 1. - bnd(g.y, .08, .92, fw.y / .077)), on = 1. - smoothstep(.02, .06, f); c *= mix(1., .8 + .4 * h31(floor(b)), on); c = mix(c, vec3(.42, .40, .37), mort * .7 * on + (1. - on) * .16); }
          else c *= 1. + .07 * (n31(q * 14.) - .5) * fine;
          vec3 eye, sun; frame_(vAir, uSun, eye, sun); float lit = step(.02, sun.z) * uDay.x;
          if (k == 1) { // paint renewed in squares, plaster that fell off and was patched, cracks, joints of the panels
            float st = vK.z > 0. ? vK.z : 3.2, bay = vK.y > 0. ? vK.y : 3.1; vec2 cell = floor(p / vec2(bay * 1.5, st)); c *= .95 + .1 * h31(cell + vK.w * 13.); c = mix(c, vec3(dot(c, vec3(.33))) * vec3(1.02, 1., .95), .22 * dirt);
            float wet = max(smoothstep(1.7, .5, p.y), .75 * smoothstep(H - 1., H - .1, p.y)), flake = n31(q * 1.15) * .55 + n31(q * 3.9) * .3 + n31(q * 11.) * .15 + wet * .2, off_ = smoothstep(.785, .80 + f * .4, flake), rim = smoothstep(.75, .785, flake) * (1. - off_); vec3 under = vec3(.36, .33, .285) * (.8 + .4 * n31(q * 9.)); vec2 b = vec2(p.x / .26, p.y / .077); b.x += .5 * mod(floor(b.y), 2.); vec2 g = fract(b); float deep = smoothstep(.85, .865, flake) * (1. - smoothstep(.02, .07, f)); under = mix(under, mix(vec3(.33, .17, .11) * (.75 + .5 * h31(floor(b))), vec3(.33, .31, .28), max(step(.94, g.x), step(.84, g.y))), deep); c = mix(c * (1. - .25 * rim), under, off_ * .85);
            float cr = abs(n31(q * vec2(1.1, .8) + 3.) + .25 * n31(q * 5.) - .62), crack = (1. - smoothstep(.0, .006 + f * .35, cr)) * smoothstep(.45, .7, n31(q * .3 + 8.)) * min(1., .012 / max(f, .004)); c *= 1. - .5 * crack;
            if (vK.w > .5 && vK.y > 0. && H > 8.) { float m = (W - max(1., floor((W - .7) / vK.y)) * vK.y) * .5, j = max(bnd(mod(p.x - m + .02, vK.y * 2.), 0., .035, fw.x), bnd(mod(p.y - .28, st), 0., .035, fw.y)); c *= 1. - .42 * j; }
            c = mix(c, vec3(.30, .255, .19), .42 * smoothstep(1.25, .45, p.y + .5 * n31(vec2(q.x * 1.7, 2.))) * (.5 + .5 * dirt)); }
          c = mix(c, vec3(.17, .165, .155) * (.8 + .4 * dirt), 1. - smoothstep(.48 - fw.y, .52 + fw.y, p.y)); c *= mix(1., .72, smoothstep(.9, .5, p.y) * .6 * n31(vec2(q.x * .9, 4.)));
          if (vK.y > 0. && W > vK.y * .8) { float n = max(1., floor((W - .7) / vK.y)), m = (W - n * vK.y) * .5, x = (p.x - m) / vK.y, ix = floor(x), iy = floor(p.y / vK.z), fx = (fract(x) - .5) * vK.y, fy = p.y - iy * vK.z; 
            if (x > 0. && x < n && (iy + .9) * vK.z < H) { float hw = min(.78, vK.y * .33), rnd = h31(vec2(ix, iy) + vK.w * 37.); const float DEEP = .17; vec2 par = eye.xy / eye.z, o2 = vec2(fx, fy); float o = bnd(fx, -hw, hw, fw.x) * bnd(fy, .92, 2.42, fw.y);
              float sill = bnd(fx, -hw - .1, hw + .1, fw.x) * bnd(fy, .84, .92, fw.y); c = mix(c, vec3(.47, .46, .44) * (.8 + .3 * dirt), sill); vec2 drop = lit * min(vec2(3.), sun.xy / max(sun.z, .05)) * .09; c *= 1. - .5 * lit * bnd(fx + drop.x, -hw - .1, hw + .1, fw.x) * bnd(fy, .84 - max(.05, drop.y), .84, fw.y); c *= 1. - .34 * (bnd(abs(fx), hw - .12, hw + .12, .12) + .35 * bnd(fx, -hw, hw, .1)) * smoothstep(.0, .84, fy) * step(fy, .84) * n31(vec2(q.x * 7., iy));
              if (o > .001) { vec2 i2 = o2 - par * DEEP; float blur = max(fw.x, fw.y), in2 = bnd(i2.x, -hw, hw, fw.x) * bnd(i2.y, .92, 2.42, fw.y); // where the eye's ray meets the frame, or the side of the opening
                vec3 side_ = mix(c, vec3(.62, .61, .58), .55) * (i2.y > 2.42 ? .38 : i2.y < .92 ? .95 : .62); float fxx = i2.x, fyy = i2.y, pane = bnd(abs(fxx - hw * .18), .035, 9., fw.x) * bnd(fxx, -hw + .07, hw - .07, fw.x) * bnd(fyy, .99, 2.35, fw.y) * (1. - bnd(fyy, 1.9, 1.96, fw.y) * step(fxx, hw * .18));
                vec3 fr = (rnd > .35 ? vec3(.66, .65, .61) : rnd > .15 ? vec3(.30, .37, .41) : vec3(.27, .17, .10)) * (.8 + .25 * n31(i2 * 9. + ix)); fr *= 1. - .35 * (1. - bnd(fxx, -hw + .02, hw - .02, .04) * bnd(fyy, .95, 2.38, .05));
                vec2 cu = i2 - par * .14, ro = i2 - par * 2.6; float far_ = smoothstep(-1.6, 1.2, ro.y - 1.6) * .6 + .4; vec3 in_ = vec3(.030, .030, .028) * far_ * (.6 + .9 * h31(floor(ro * vec2(.9, .7)) + ix)); in_ += vec3(.09, .085, .07) * bnd(ro.y, 2.55, 2.75, .3) * step(.5, fract(rnd * 71.));
                float cur = step(.38, rnd) * step(.25, fract(rnd * 17.)), open = fract(rnd * 53.) * .9 + .08, fold = .72 + .2 * sin(cu.x * 38. + 2. * sin(cu.x * 9.)) * (1. - smoothstep(.02, .08, blur)) + .08 * sin(cu.x * 13.); vec3 cloth = mix(vec3(.36, .34, .29), mix(vec3(.20, .24, .22), vec3(.34, .24, .18), fract(rnd * 97.)), fract(rnd * 31.)); in_ = mix(in_, cloth * fold * (.55 + .45 * smoothstep(.9, 2.3, cu.y)), cur * smoothstep(open - .03, open + .03, abs(cu.x) / hw));
                in_ = mix(in_, vec3(.16, .15, .13), .10 + .22 * smoothstep(.55, .0, min(min(hw - abs(fxx), fyy - .92), 2.42 - fyy) * 5.) * dirt); vec2 s2 = i2 + sun.xy / max(sun.z, .05) * DEEP; float clear_ = bnd(s2.x, -hw, hw, .03) * bnd(s2.y, .92, 2.42, .03), dark_ = mix(1., mix(.36, 1., clear_), lit);
                vec3 w_ = mix(fr * dark_, in_ * mix(1., dark_, .5), pane); w_ *= mix(.62, 1., smoothstep(2.42, 2.05, fyy)); if (uNight.y > .5) { /* somebody is in: a bulb or a tube, softer through a curtain */ float on = step(fract(rnd * 131.), .36), tube = step(.5, fract(rnd * 211.)), shut_ = cur * smoothstep(open - .03, open + .03, abs(cu.x) / hw); kLamp = on * pane * o * in2 * mix(vec3(1., .62, .30), vec3(.80, .95, .92), tube) * mix(.35 + .75 * smoothstep(.4, 2.7, ro.y), .62 * fold, shut_) * (.6 + .5 * fract(rnd * 19.)); } c = mix(c, mix(side_, w_, in2), o); kRough = mix(kRough, mix(.8, mix(.5, .06 + .12 * dirt, pane), in2), o); } } }
          c *= mix(1., .7, smoothstep(H - .9, H - .05, p.y) * .62); }
        else if (k == 2) { float r = p.x / .2; float a = 1. - smoothstep(.02, .12, fw.x); kBump.x = cos(r * 6.2831853) * .75 * a; float seam = bnd(mod(p.x, 1.1), 0., .025, fw.x), lap = bnd(mod(p.y, 5.8), 0., .05, fw.y); c *= (1. - .35 * seam * a - .25 * lap) * (.82 + .3 * dirt) * (.93 + .14 * h31(vec2(floor(p.x / 1.1), floor(p.y / 5.8)) + vK.w)); c = mix(c, vec3(.19, .085, .04), smoothstep(.66, .95, n31(q * vec2(1.9, .32)) * .6 + n31(q * vec2(6., 1.4)) * .4) * .7); c = mix(c, vec3(dot(c, vec3(.3, .5, .2))) * vec3(1.06, 1., .92) + .02, .30 + .25 * dirt); c = mix(c, vec3(.33, .29, .225), .16 * dirt + .2 * smoothstep(.9, .0, p.y)); kRough = .62; kMetal = .18; }
        else if (k == 3) { c *= .78 + .36 * dirt; c *= 1. - .3 * smoothstep(.5, .9, run) * smoothstep(0., H, p.y + .5); float j = max(bnd(mod(p.x, 3.), 0., .04, fw.x), bnd(mod(p.y, 1.5), 0., .03, fw.y)); c *= 1. - .4 * j; c *= 1. + .12 * (n31(q * 18.) - .5) * fine; c *= mix(.7, 1., smoothstep(0., .6, p.y)); kRough = .92; }
        else if (k == 4) { float j = max(1. - bnd(mod(p.x, 1.45), .05, 1.4, fw.x), 1. - bnd(p.y, .08, H - .08, fw.y)); c = mix(vec3(.012, .02, .022), vec3(.10, .11, .11), j); kRough = mix(.04, .5, j); }
        else if (k == 5) { c *= .85 + .25 * dirt; kRough = .45; kMetal = .55; c = mix(c, vec3(.17, .08, .04), smoothstep(.74, .95, n31(q * 3.1)) * .5); }
        else if (k == 7) { float j = bnd(mod(p.y, 1.), 0., .05, fw.y); c *= (.75 + .45 * dirt) * (1. - .3 * j); c = mix(c, c * .55, smoothstep(.62, .7, n31(q * .22))); }
        else if (k == 8) { float a = 1. - smoothstep(.03, .2, fw.x), r = mod(p.x, 1.2); kBump.x = (bnd(r, 0., .06, fw.x) - bnd(r, .14, .2, fw.x)) * 1.2 * a; c *= (1. - .3 * bnd(r, .0, .2, fw.x) * a) * (.8 + .32 * dirt); c *= 1. - .35 * bnd(mod(p.x, 6.), 0., .09, fw.x); c = mix(c, mix(vec3(.03), vec3(.62, .40, .02), bnd(fract((p.x + p.y) / .6), .0, .5, f / .6)), bnd(p.y, .15, .65, fw.y) * .85); c = mix(c, vec3(.17, .08, .04), smoothstep(.7, .95, run) * .5); kRough = .6; kMetal = .2; }
        else if (k == 9) { // the concrete fence every garrison has: rows of raised diamonds
          float a = 1. - smoothstep(.03, .16, f); vec2 g = vec2(p.x / .52, (p.y - .35) / .32); float u = abs(fract(g.x) - .5), v = abs(fract(g.y) - .5); float on = step(.35, p.y) * step(p.y, H - .12), d = u + v; kBump = (step(d, .46) * vec2(sign(fract(g.x) - .5), sign(fract(g.y) - .5)) * .55) * a * on; c *= (.72 + .4 * dirt) * (1. - .3 * bnd(mod(p.x, 2.5), 0., .06, fw.x)) * (1. - .25 * smoothstep(.44, .5, d) * a * on); c *= mix(.72, 1., smoothstep(0., .7, p.y));
          // thirty winters: every slab has its own grey, rain has run down it, earth has splashed up, the rims are chipped and the iron in them rusts
          float slab = h31(vec2(floor(p.x / 5.), 3.)), m3 = n31(q * 5.1), grain = mix(.5, n31(q * 46.), fine), drip = n31(vec2(p.x * 7.3, p.y * .5 + 3.)) * .55 + run * .45; c *= mix(vec3(.86, .87, .90), vec3(1.08, 1.04, .97), slab) * (.90 + .2 * grain);
          c = mix(c, c * vec3(.44, .43, .42), smoothstep(.50, .74, drip + .20 * smoothstep(1.1, H, p.y) - .10) * (.35 + .65 * smoothstep(.4, H, p.y)) * .85); c = mix(c, c * vec3(.55, .56, .50), smoothstep(H - .30 - .35 * m3, H, p.y) * .7);
          float splash = smoothstep(.75, .0, p.y + (m3 - .5) * .5 + (dirt - .5) * .5); c = mix(c, vec3(.27, .215, .145) * (.75 + .5 * grain), splash * .8); c = mix(c, vec3(.10, .115, .06), smoothstep(.55, .8, n31(q * 2.3 + 20.)) * smoothstep(.5, .1, p.y) * .5);
          float rim = min(min(mod(p.x, 2.5), 2.5 - mod(p.x, 2.5)), H - p.y), chip = smoothstep(.02 + f, -.02 - f, rim - .16 * smoothstep(.56, .78, n31(q * 1.9 + 7.)) * (.4 + m3)); c = mix(c, vec3(.235, .22, .195) * (.6 + .8 * grain), chip); kBump *= 1. - chip;
          float rust = chip * bnd(fract(p.x / .2), .42, .56, f / .2) * step(.5, m3); c = mix(c, vec3(.19, .075, .03), rust); c = mix(c, c * vec3(.9, .62, .42), smoothstep(.70, .84, n31(vec2(p.x * 3.1 + 40., p.y * .25))) * smoothstep(.3, H, p.y) * .55);
          float crack = abs(n31(q * 1.4 + 3.) - .5) + .5 * (1. - step(.62, n31(q * .31 + 11.))); c *= 1. - .55 * (1. - smoothstep(.004, .010 + f * .8, crack)) * (1. - smoothstep(.01, .05, f)); kRough = .95; }
        else if (k == 10) { float a = 1. - smoothstep(.05, .4, fw.x); c *= .9 + .12 * dirt; c *= 1. - .12 * bnd(mod(p.x, 6.), 0., .12, fw.x); c *= 1. - .2 * smoothstep(.6, .95, run); kRough = .7; kBump.x = sin(p.x * 1.0471) * .05 * a; kGlow = vK.y * uDay.x * uBeam.g; }
        else if (k == 11) { // heaped earth: dry grass has grown over it in tufts, the crown is trodden bare, rain has cut runnels into its sides
          vec2 g = vAir.xz + vAir.y * vec2(.9, -.7); float big = n31(g * .23), mid_ = n31(g * 1.1 + 4.), tiny = mix(.5, n31(g * 7.3), 1. - smoothstep(.06, .3, f)), hair = mix(.5, n31(vec2(g.x * 31., g.y * 27.)), fine), grass_ = smoothstep(.30, .62, big * .55 + mid_ * .3 + tiny * .25 - .22 * vK.y * smoothstep(.72, 1., vAir.y / max(vK.z, .1)));
          vec3 soil_ = c * vec3(1.12, 1.10, 1.16) * (.66 + .45 * mid_ + .35 * (tiny - .5)), tuft = mix(vec3(.195, .18, .10), vec3(.105, .12, .05), smoothstep(.35, .75, n31(g * .4 + 9.))) * (.55 + .55 * tiny + .5 * hair); c = mix(soil_, tuft, grass_ * .9); c *= 1. + .5 * (hair - .5); kBump = (vec2(n31(g * 3.1), n31(g * 3.1 + 7.)) - .5) * .7 + (vec2(tiny, n31(g * 7.3 + 5.)) - .5) * .5; kRough = 1.; }
        else if (k == 12) { c *= .92 + .1 * dirt; c = mix(c, vec3(.33, .28, .20), .10 + .25 * smoothstep(.5, .9, dirt)); kRough = .42; }
        else if (k == 13) { c *= .8 + .4 * dirt; c = mix(c, vec3(.20, .17, .13), .25); kRough = .95; }
        else if (k == 14) { // an aircraft's skin: sheets with seams and rivets, patches of camouflage, oil and rain marks running back
          vec3 w = vAir * .42 + vK.w * 9.; float blot = n31(w.xz + w.y * .7) * .65 + n31(w.zx * 2.3 - w.y) * .35; if (vK.y > 0.) { vec3 second = vK.y < 1.5 ? vec3(.33, .27, .16) : vK.y < 2.5 ? vec3(.13, .19, .15) : vec3(.20, .27, .30); c = mix(c, second, smoothstep(.49, .53, blot)); }
          vec2 e = min(p, max(vec2(W, H) - p, 0.)); float pan = min(1., .016 / max(f, .004)), near_ = 1. - smoothstep(.02, .09, f), seam = (1. - smoothstep(.006, .010 + f, min(e.x, e.y))) * step(.35, min(W, H)); c *= 1. - .42 * seam * pan; vec2 s2 = abs(fract(p / vec2(.94, .71)) - .5) * vec2(.94, .71); float inner = (1. - smoothstep(.004, .008 + f, min(.47 - s2.x, .355 - s2.y))) * step(.5, h31(floor(p / vec2(.94, .71)) + vK.w * 7.)); c *= 1. - .22 * inner * near_;
          float riv = (1. - smoothstep(.006, .012, length(vec2(abs(fract(p.x / .09) - .5) * .09, abs(min(e.y, e.x) - .035))))) * (1. - smoothstep(.004, .012, f)); c *= 1. - .25 * riv; c *= .84 + .24 * dirt; c *= 1. - .25 * smoothstep(.62, .95, n31(vec2(vAir.y * 5., (vAir.x + vAir.z) * .35))); c *= .94 + .12 * h31(floor(p / vec2(.94, .71)) + vK.w); kRough = .58 - .1 * dirt; }
        else if (k == 15) { // a storage tank: welded plates, rust that runs down from the seams, dust at its foot
          vec2 b = vec2(p.x / 6., p.y / 1.5); b.x += .37 * floor(b.y); vec2 g = fract(b); float near_ = min(1., .03 / max(f, .004)), sm = max(1. - bnd(g.x, .004, .996, fw.x / 6.), 1. - bnd(g.y, .012, .988, fw.y / 1.5)); c *= .90 + .10 * h31(floor(b) + vK.w); c *= .84 + .22 * dirt; c *= 1. - .30 * sm * near_;
          float drip = smoothstep(.60, .92, n31(vec2(q.x * 3.1, floor(b.y) * 7.)) * .7 + n31(vec2(q.x * 11., q.y * .5)) * .3) * g.y * g.y, top = smoothstep(.45, .9, n31(vec2(q.x * 1.7, 5.)) * .6 + n31(vec2(q.x * 6.3, q.y * .22)) * .4) * smoothstep(H - 3.5, H, p.y); c = mix(c, vec3(.24, .115, .05), clamp(drip * .75 + top * .55, 0., .8)); c = mix(c, vec3(.33, .28, .20), .45 * smoothstep(1.1, .0, p.y + .6 * dirt)); kRough = .6; kMetal = .1; }
        else if (k == 16) { vec2 o = vec2(vAir.x + vAir.z * 1.3, vAir.y); float sc = smoothstep(.60, .74, n31(o * 15.) * .6 + n31(o * vec2(37., 58.)) * .4); c = mix(c, vec3(dot(c, vec3(.4, .5, .1))), .18); c = mix(c, vec3(.16, .14, .115), .22 + .30 * dirt); c = mix(c, c * .45, sc * .7); kRough = .78; }
        else if (k == 17) { // two leaves of an entrance: frame, glass above, board below, worn round the handle
          float x = abs(p.x - W * .5), y = p.y, in_ = bnd(x, .03, W * .5 - .10, fw.x) * bnd(y, .02, H - .12, fw.y), px = x - .03, pw = W * .5 - .13, gl = bnd(px, .13, pw - .13, fw.x) * bnd(y, 1.02, H - .30, fw.y), pn = bnd(px, .13, pw - .13, fw.x) * bnd(y, .22, .86, fw.y), rim = pn * (1. - bnd(px, .17, pw - .17, .03) * bnd(y, .26, .82, .03));
          vec3 wood = c * (.72 + .5 * n31(vec2(q.x * 34., q.y * 2.3))) * (.8 + .3 * dirt); wood = mix(wood, wood * 1.5 + .02, smoothstep(.62, .85, n31(q * 7.)) * .35); wood *= 1. - .45 * rim; wood *= mix(.62, 1., smoothstep(.0, .5, y)); vec3 pane_ = vec3(.03, .035, .036) + vec3(.07, .065, .05) * smoothstep(1.2, 2., y) * n31(vec2(floor(p.x * 2.), 3.)); c = mix(vec3(.43, .42, .39) * (.8 + .2 * dirt), mix(wood, pane_, gl), in_); c *= 1. - .7 * (1. - smoothstep(.004, .012 + fw.x, x)); c = mix(c, vec3(.45, .43, .38), bnd(x, .07, .10, fw.x) * bnd(y, .93, 1.13, fw.y)); kRough = mix(.62, .09, gl * in_); }
        else if (k == 18) { // the outer half of a cooling machine: a fan behind its grille, louvres, yellowed enamel
          c = mix(c, c * vec3(.86, .80, .66), .3 + .5 * dirt); c *= 1. - .3 * smoothstep(.55, .9, run); if (W > .6 && H > .5) { vec2 m = p - vec2(W * .37, H * .5); float d = length(m), fan = 1. - smoothstep(H * .40, H * .40 + f, d), on = 1. - smoothstep(.004, .02, f), ring = smoothstep(.25, .5, abs(fract(d / .022) - .5)), arm = smoothstep(.1, .3, abs(fract(atan(m.y, m.x) / 1.0472) - .5)); c = mix(c, mix(vec3(.05), c * .75, mix(.35, max(1. - ring, 1. - arm), on)), fan); c *= 1. - .35 * on * bnd(p.x, W * .76, W * .94, fw.x) * step(.5, fract(p.y / .035)) * bnd(p.y, .08, H - .08, fw.y); } kRough = .5; }
        else if (k == 19) { // concrete cast in place long ago: marks of the boards, lime and soot that rain has drawn down it, what is left of the war paint, moss at its foot
          float y = vAir.y, grain = mix(.5, n31(q * 31.), 1. - smoothstep(.01, .035, f)), mid_ = mix(n31(q * 4.3), .5, smoothstep(.08, .25, f)), cam = n31(vAir.xz * .17 + vK.w * 20.) * .7 + n31(vAir.zx * .55 + y * .3) * .3; c = mix(c, mix(vec3(.22, .215, .13), vec3(.30, .245, .15), step(.5, fract(vK.w * 7.))), smoothstep(.50, .56, cam) * .55 * smoothstep(.25, .6, mid_ * .6 + dirt * .5));
          c *= (.80 + .30 * dirt) * (.90 + .2 * grain); float pour = bnd(mod(p.y, 1.4), 0., .035, fw.y); c *= 1. - .22 * pour; c *= 1. - .10 * bnd(mod(p.y, .175), 0., .02, fw.y) * (1. - smoothstep(.01, .05, f)); c *= .93 + .12 * h31(vec2(floor(p.y / 1.4), floor(p.x / 3.4)) + vK.w);
          float w1 = n31(vec2(q.x * 2.9, y * .16 + vK.w * 9.)), w2 = mix(n31(vec2(q.x * 8.3, y * .32 + 5.)), .5, smoothstep(.03, .14, fw.x)), soot = smoothstep(.46, .82, w1 * .65 + w2 * .35), lime = smoothstep(.66, .84, n31(vec2(q.x * 4.1 + 30., y * .22)) * .7 + w2 * .3); c = mix(c, c * vec3(.46, .45, .43), soot * .75); c = mix(c, vec3(.46, .44, .40), lime * .35);
          float flake = smoothstep(.70, .73 + f * .3, n31(q * .8 + 17.) * .55 + mid_ * .45); c = mix(c, vec3(.27, .255, .225) * (.75 + .5 * grain), flake * .7); float crack = abs(n31(q * .9 + 3.) + .22 * n31(q * 4.7) - .6); c *= 1. - .5 * (1. - smoothstep(0., .007 + f * .4, crack)) * smoothstep(.45, .65, n31(q * .24 + 8.)) * min(1., .015 / max(f, .004));
          c = mix(c, vec3(.085, .10, .05) * (.7 + .6 * grain), .55 * smoothstep(.5, .78, n31(q * 1.7 + 11.) * .6 + .5 * smoothstep(2.6, .2, y))); c = mix(c, vec3(.27, .22, .15) * (.8 + .4 * mid_), .7 * smoothstep(1., .1, y + (mid_ - .5) * .9)); kBump = (vec2(grain, n31(q * 31. + 9.)) - .5) * .35 * (1. - smoothstep(.008, .03, f)); kRough = .95; }
        else { c *= .88 + .22 * dirt; }
        diffuseColor.rgb = c; }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * kGlow + kLamp;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = kRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kMetal;')
      .replace('#include <normal_fragment_maps>', `if (abs(kBump.x) + abs(kBump.y) > .002) { vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition); vec2 a = dFdx(vF.xy), b = dFdy(vF.xy); float dt = a.x * b.y - b.x * a.y; vec3 T = (px * b.y - py * a.y) / dt, B = (py * a.x - px * b.x) / dt; if (abs(dt) > 1e-9) normal = normalize(normal - normalize(T) * kBump.x * -1. - normalize(B) * kBump.y * -1.); }`);
  }, 'kit');
}
/** Shadows of far things: the sharp shadow map reaches only a few metres round the eye, so these take over where it ends. Drawn in the solid pass after the paving (-1, -.9, -.8) and before all that stands (0), so they never lie over a wall. */
export function shade(strength = .66) {
  return inAir(new THREE.MeshBasicMaterial({ color: 0x05080d, blending: THREE.CustomBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -24, ...LAID, side: THREE.DoubleSide }), (s) => {
    s.uniforms.near_ = near; s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y += .02 + distance(cameraPosition, (modelMatrix * vec4(position, 1.)).xyz) * .0013;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 near_;').replace('gl_FragColor.rgb = hazed(gl_FragColor.rgb, cameraPosition, vAir);', `{ vec3 d = vAir - near_.xyz; d -= uSun * dot(d, uSun); gl_FragColor = vec4(vec3(.008, .011, .018) * (uNight.x > .5 || uNight.y > .5 ? 0. : 1.), ${strength.toFixed(2)} * uDay.x * smoothstep(.86, .99, length(d) / near_.w) * through(cameraPosition, vAir).g); }`);
  }, 'shade' + strength);
}
