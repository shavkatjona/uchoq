import { STAND } from './things';
import * as THREE from 'three';
import { LAID } from './order';
import { clamp } from '../maths';
import { Kit, LX, LZ, hull, type Skin } from './kit';
import { inAir } from './sky';
import { now } from './weather';
import { Birds, Dust } from './birds';
import { fleet, PAINT, SIZE, type Ride } from './fleet';
import type { Chief, People } from './people';

/** What goes about on the field: cars on the roads behind the hangar, a lorry by the shelters, people on foot. Roads follow the tracks on the satellite picture roughly; who drives is judgement. */
type P2 = [number, number];
/** The road along the fence, and the two that cross the garrison. */
const r1 = (u: number) => 446 + .25 * (u + 1230), gF = (u: number) => 535 + .25 * (u + 1392), gG = (u: number) => 588 + .25 * (u + 1392), GATE: P2 = [-1206, 477.5];
export const ROADS: { p: P2[]; w: number }[] = [
  { p: [[-1228, r1(-1228)], [-650, r1(-650)], [-300, 678]], w: 7 }, { p: [[-1100, 352], [-1100, r1(-1100)]], w: 7 }, { p: [[-766, 388], [-766, r1(-766)]], w: 7 }, { p: [[-1206, r1(-1206)], [-1206, gG(-1206)]], w: 7 },
  { p: [[-1202, gF(-1202)], [-1440, gF(-1440)]], w: 6 }, { p: [[-1440, gF(-1440) - 3], [-1440, gG(-1440) + 3]], w: 6 }, { p: [[-1202, gG(-1202)], [-1440, gG(-1440)]], w: 6 }, { p: [[-815, 406], [-752, 406]], w: 15 }, { p: [[-1104, 350], [-1090, 350]], w: 16 },
  // from the white roof down to the tower, where the cars stand before it, and on to the radar: this track is on the picture too
  { p: [[90, 628], [86, 560], [74, 450], [62, 345], [63, 262], [63, 222]], w: 5.5 }, { p: [[4, 221], [69, 221]], w: 14 }, { p: [[30, 216], [30, 166], [27, 155], [20, 151], [8, 151]], w: 4 } ];
/** Metres from the edge of the nearest road. */
export const offRoad = (u: number, v: number) => Math.min(...ROADS.map(({ p, w }) => Math.min(...p.slice(1).map(([c, d], i) => { const [a, b] = p[i], x = c - a, y = d - b, t = clamp(((u - a) * x + (v - b) * y) / (x * x + y * y)); return Math.hypot(u - a - x * t, v - b - y * t); })) - w / 2));

/** The line moved to the right of the way it goes. */
const lane = (p: P2[], o: number): P2[] => p.map((e, i) => { const dir = (a: P2, b: P2) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, d = i ? dir(p[i - 1], e) : dir(e, p[1]), f = i + 1 < p.length ? dir(e, p[i + 1]) : d, n = [d[1] + f[1], -d[0] - f[0]], k = 2 / (n[0] * n[0] + n[1] * n[1]); return [e[0] + n[0] * k * o, e[1] + n[1] * k * o]; });
/** A closed way with its corners rounded, one point a metre. */
class Way {
  p: P2[] = []; top: number[] = [];
  constructor(q: P2[], r: number, fast: number) {
    const l: P2[] = [], n = q.length, mix = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; for (let i = 0; i < n; i++) { const a = q[(i + n - 1) % n], b = q[i], c = q[(i + 1) % n], A = Math.hypot(a[0] - b[0], a[1] - b[1]), C = Math.hypot(c[0] - b[0], c[1] - b[1]), d = Math.min(r, A / 2, C / 2), s = mix(b, a, d / A), e = mix(b, c, d / C); for (let k = 0; k <= 8; k++) l.push(mix(mix(s, b, k / 8), mix(b, e, k / 8), k / 8)); }
    l.push(l[0]); let rest = 0; for (let i = 1; i < l.length; i++) { const L = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); let s = rest; for (; s < L; s++) this.p.push(mix(l[i - 1], l[i], s / L)); rest = s - L; }
    const raw = this.p.map((_, i) => { let d = this.yaw(i + 3) - this.yaw(i - 3); d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.min(fast, Math.max(2.2, Math.sqrt(1.5 * 6 / Math.max(1e-3, Math.abs(d))))); }); this.top = raw.map((v, i) => { for (let k = 1; k < 45; k++) v = Math.min(v, Math.sqrt(raw[(i + k) % raw.length] ** 2 + 2 * 1.1 * k)); return v; });
  }
  get length() { return this.p.length; }
  at(s: number): P2 { const n = this.p.length, i = Math.floor(s), f = s - i, a = this.p[((i % n) + n) % n], b = this.p[(((i + 1) % n) + n) % n]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
  yaw(s: number) { const a = this.at(s - 1.3), b = this.at(s + 1.3); return Math.atan2(b[1] - a[1], b[0] - a[0]); }
}
interface Car { o: THREE.Group; ride: Ride; under: THREE.Mesh; way: Way; s: number; v: number; yaw: number; u: number; w: number; len: number; box: V3; sh: THREE.BufferGeometry; lamps: THREE.Sprite[]; left: number } type V3 = [number, number, number];
interface Foot { c: Chief; to: P2[]; i: number; wait: number; off: number; aim: P2; home?: THREE.Vector3 }

export class Moves {
  group = new THREE.Group(); private cars: Car[] = []; private feet: Foot[] = []; private bar!: THREE.Group; private birds = new Birds(); private dust = new Dust(); private lift = 0; private t = -1; private at = new THREE.Vector3();
  constructor(skin: THREE.Material, shade: THREE.Material, glow: THREE.Texture) {
    this.group.add(this.birds.mesh, this.dust.mesh); this.pave(); const o = 1.75, stemA: P2[] = [[-1100, 366], [-1100, r1(-1100)], [-1206, r1(-1206)], [-1206, gF(-1206)]], stemB: P2[] = [[-766, 414], [-766, r1(-766)], [-1206, r1(-1206)], [-1206, gF(-1206)]], round: P2[] = [[-1206, gF(-1206)], [-1440, gF(-1440)], [-1440, gG(-1440)], [-1206, gG(-1206)], [-1206, gF(-1206)]];
    const trip = (stem: P2[], end: P2[]) => new Way([...lane([...stem, ...round.slice(1, -1), ...stem.slice().reverse()], o), ...end], 7, 9.5); const a = trip(stemA, [[-1102.5, 346], [-1090, 346], [-1091, 358]]), b = trip(stemB, [[-767.5, 401], [-764, 393], [-756, 394], [-755, 402]]), c = new Way([...lane([[130, 611], [650, 366], [1130, 357]], 3.5), [1147, 350], [1147, 364], ...lane([[1130, 357], [650, 366], [130, 611]], 3.5), [112, 614], [116, 622]], 9, 12);
    const glowM = new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(1.5, 1.35, 1), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    for (const [way, s, k, tint] of [[a, 40, 'bus', PAINT.blue], [a, 620, 'van', PAINT.sage], [b, 30, 'jeep', PAINT.olive], [b, 900, 'box', PAINT.olive], [c, 200, 'tank', PAINT.olive], [c, 900, 'van', PAINT.grey], [b, 480, 'car', PAINT.white]] as const) {
      const [len, h, w] = SIZE[k], g = new THREE.Group(), sh = new THREE.BufferGeometry(); sh.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24), 3)); const m = new THREE.Mesh(sh, shade); m.renderOrder = -.5; m.frustumCulled = false; this.group.add(g, m); const lamps = [-.7, .7].map((z) => { const q = new THREE.Sprite(glowM); q.scale.setScalar(1.1); q.position.set(len / 2 + .1, k === 'tank' || k === 'box' ? 1.22 : .9, z * w / 2); g.add(q); return q; }); this.cars.push({ o: g, ride: fleet.add(k, tint), under: m, way, s: s % way.length, v: 0, yaw: way.yaw(s), u: 0, w: 0, len, box: [len, h, w], sh, lamps, left: 0 }); }
    // the gate: a hut, a bar that rises for those who drive up
    const red: Skin = { c: 0xa31712, k: 'paint' }, wht: Skin = { c: 0xdedbd0, k: 'paint' }, k = new Kit(); k.at(GATE[0] + 6.4, GATE[1] - 1, 0, () => { k.box(0, 0, 0, 2.6, 2.6, 2.6, { c: 0xcfc8b6 }, { c: 0x6a6660 }); k.box(0, 1, 0, 2.66, 1, 2, { c: 0, k: 'glass' }); k.box(0, 1, 0, 2, 1, 2.66, { c: 0, k: 'glass' }); k.box(0, 2.6, 0, 3.4, .16, 3.4, { c: 0x466a86, k: 'sheet' }); k.only(2.8, 2.7, 2.8); }); k.at(GATE[0] + 4.3, GATE[1], 0, () => { k.box(0, 0, 0, .35, 1.1, .35, red); }); k.at(GATE[0] - 4.2, GATE[1], 0, () => { k.box(0, 0, 0, .15, 1, .15, wht); }); this.group.add(k.build(skin, shade));
    const q = new Kit(); q.at(0, 0, 0, () => { for (let i = 0; i < 9; i++) q.bar([-i * .95, 0, 0], [-(i + 1) * .95, 0, 0], .05, i & 1 ? wht : red, 6); q.box(.55, -.18, 0, .6, .36, .3, { c: 0x2b2d2f }, { c: 0x2b2d2f }, true); q.still(); }); this.bar = q.build(skin, shade); this.bar.position.set(GATE[0] + 4.3, 1.02, -GATE[1]); this.group.add(this.bar);
  }
  /** Old asphalt: worn in two tracks, cracked, its edges lost under dust. */
  private pave() {
    const P: number[] = [], W: number[] = [], I: number[] = []; for (const { p, w } of ROADS) { let run = 0; const half = w / 2 + 1, L = p.map((e, i) => { const d = (a: P2, b: P2) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, a = i ? d(p[i - 1], e) : d(e, p[1]), b = i + 1 < p.length ? d(e, p[i + 1]) : a, n = [a[1] + b[1], -a[0] - b[0]], k = 2 / (n[0] * n[0] + n[1] * n[1]); return [n[0] * k, n[1] * k]; }); const whole = p.slice(1).reduce((s, e, i) => s + Math.hypot(e[0] - p[i][0], e[1] - p[i][1]), 0); p.forEach((e, i) => { if (i) run += Math.hypot(e[0] - p[i - 1][0], e[1] - p[i - 1][1]); const n = P.length / 3; for (const s of [-1, 1]) { P.push(e[0] + L[i][0] * half * s, 0, -e[1] - L[i][1] * half * s); W.push(half * s, run, w / 2, whole); } if (i) I.push(n - 2, n - 1, n + 1, n - 2, n + 1, n); }); }
    // long strips are cut, so that the lift by distance below holds all along them
    const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g0.setAttribute('way', new THREE.Float32BufferAttribute(W, 4)); g0.setIndex(I); const g = cut(g0, 14), m = new THREE.Mesh(g, inAir(new THREE.MeshStandardMaterial({ roughness: .93, blending: THREE.CustomBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -6, ...LAID }), (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 way; varying vec4 vW; varying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = way; vG = position.xz; transformed.y += distance(cameraPosition, (modelMatrix * vec4(position, 1.)).xyz) * .0009;').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec4 vW; varying vec2 vG; float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n21(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); } float gWet = 0.;`).replace('#include <color_fragment>', `#include <color_fragment>
        { float f = max(fwidth(vG.x), fwidth(vG.y)), fine = 1. - smoothstep(.01, .08, f), a = abs(vW.x), big = n21(vG * .13), mid = n21(vG * .9), small = n21(vG * 5.); vec3 c = vec3(.17, .165, .155) * (.78 + .3 * big + .16 * mid); c *= 1. + (h21(mod(floor(vG * 60.), 211.)) - .5) * .35 * fine;
          c *= vW.z < 4. ? 1. - .14 * exp(-pow((mod(a, 3.5) - 1.75 + .8 * sign(mod(a, 3.5) - 1.75) * -1.) * 2.6, 2.)) : 1.; float patch_ = step(.84, h21(floor(vec2(vW.x / vW.z * 1.5, vW.y * .17)) + 7.)); c *= 1. - .22 * patch_;
          float q = vW.y / 9. + (n21(vG * .5) - .5) * .12 + (n21(vG * 2.7) - .5) * .03, k = h21(vec2(floor(q), 3.)), cr = abs(fract(q) - .5) * 9., lng = abs(vW.x - .15 + (n21(vec2(vW.y * .3, 1.)) - .5) * .5 + (small - .5) * .08), line = max((1. - smoothstep(.006, .016 + f, cr)) * step(.35, k), (1. - smoothstep(.006, .016 + f, lng)) * step(.5, n21(vec2(vW.y * .05, 9.)))); c *= 1. - .6 * line * (1. - smoothstep(.03, .25, f)); // cracks across, and one along where two strips were laid
          float edge = vW.z - a + (mid - .5) * .7 + (small - .5) * .25, ends = min(vW.y, vW.w - vW.y) + .8 + (mid - .5) * .8; float dust = smoothstep(1.3, -.1, edge) * (.6 + .5 * mid); c = mix(c, vec3(.36, .31, .235) * (.85 + .3 * small), clamp(dust, 0., 1.) * .85); gWet = smoothstep(.5, .7, big * .6 + mid * .4) * uDay.y; c *= 1. - (.42 + .2 * gWet) * uDay.y;
          diffuseColor = vec4(c, smoothstep(-.95, -.1 + f, edge) * smoothstep(-.4, .5, ends)); }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, mix(.45, .07, gWet), uDay.y);');
    }, 'road')); m.receiveShadow = true; m.renderOrder = -.95; this.group.add(m);
  }
  /** People on foot; call once the shapes are there. */
  staff(p: People) { for (const [u, v, a, k, crew] of STAND) { const c = p.passer(!crew); c.ease = (['talk', 'point', 'hips', 'folded'] as const)[k]; c.put(new THREE.Vector3(u, 0, -v), new THREE.Vector3(u + Math.cos(a) * 3, 0, -v - Math.sin(a) * 3)); this.group.add(c.root); this.feet.push({ c, to: [[u, v]], i: 0, wait: 1e9, off: 0, aim: [u, v], home: c.face.clone() }); }
    for (const [to, off] of [[[[-962, 361.5], [-1000, 363], [-1046, 361], [-1000, 363]], 0], [[[-842, 360], [-825, 354], [-838.5, 370]], 0], [[[-955, 425], [-895, 423], [-835, 423], [-895, 423]], 0], [[[-955, 425], [-895, 423], [-835, 423], [-895, 423]], .95], [[[-772, 420], [-772, 530], [-960, 498], [-772, 530]], 0]] as [P2[], number][]) { const c = p.passer(to[0][1] > 400), s = new THREE.Vector3(to[0][0], 0, -to[0][1] - off); c.put(s, new THREE.Vector3(to[1][0], 0, -to[1][1])); this.group.add(c.root); this.feet.push({ c, to, i: 0, wait: 2 + Math.random() * 5, off, aim: to[0] }); } }
  /** eye in the field's own axes. */
  update(t: number, eye: THREE.Vector3) {
    const dt = this.t < 0 ? 0 : clamp(t - this.t, 0, .1); this.t = t; const clear = now.kind === 'clear', dry = clear || now.kind === 'cloud'; let want = 0; this.birds.update(t, eye); this.dust.update(t, eye);
    for (const c of this.cars) {
      let top = c.way.top[Math.floor(c.s) % c.way.length], d: P2; const fx = Math.cos(c.yaw), fy = Math.sin(c.yaw), ahead = (u: number, w: number, wide: number) => { const x = (u - c.u) * fx + (w - c.w) * fy, y = Math.abs((w - c.w) * fx - (u - c.u) * fy); return x > 0 && y < wide ? x - c.len / 2 : 1e9; };
      for (const e of this.cars) if (e !== c && Math.cos(e.yaw - c.yaw) > .3) { const x = ahead(e.u, e.w, 2) - e.len / 2; if (x < 30) top = Math.min(top, Math.max(0, (x - 5) * .6)); } if (eye.y < 12) { const x = ahead(eye.x, -eye.z, 3); if (x < 22) top = Math.min(top, Math.max(0, (x - 6) * .6)); }
      // the bar: wait until it is up
      const gx = (GATE[0] - c.u) * fx + (GATE[1] - c.w) * fy, gy = Math.abs((GATE[1] - c.w) * fx - (GATE[0] - c.u) * fy); if (gy < 4 && Math.abs(gx) < 20 + c.len / 2) { want = 1; if (gx > c.len / 2 && this.lift < .93) top = Math.min(top, Math.max(0, (gx - c.len / 2 - 2.5) * .55)); }
      c.v += clamp(top - c.v, -2.6 * dt, .9 * dt); c.s = (c.s + c.v * dt) % c.way.length; d = c.way.at(c.s); c.u = d[0]; c.w = d[1]; c.yaw = c.way.yaw(c.s);
      const far = Math.hypot(c.u - eye.x, eye.y, -c.w - eye.z), see = far < 1500; c.o.visible = see; c.under.visible = see && now.sun > .05; c.ride.on = see; if (!see) continue; c.left -= c.v * dt; c.ride.run += c.v * dt; if (dry && c.left < 0 && c.v > 3 && far < 500) { c.left = 2.4; this.dust.puff(c.u - fx * (c.len / 2 - .3), -c.w + fy * (c.len / 2 - .3), Math.min(.9, c.v * (c.way === this.cars[4].way ? .11 : .045))); }
      c.o.position.set(c.u, .01 + Math.sin(c.s * 1.9) * .006 * Math.min(1, c.v / 4), -c.w); c.o.rotation.set(Math.sin(c.s * .83) * .004, c.yaw, Math.sin(c.s * 1.27) * .003); c.o.updateMatrix(); c.ride.m.copy(c.o.matrix); for (const l of c.lamps) l.visible = (!clear || now.time.lamps > 0) && (eye.x - c.u) * fx + (-eye.z - c.w) * fy > 0;
      const [L, H, B] = c.box, pts: P2[] = []; for (const x of [-L / 2, L / 2]) for (const z of [-B / 2, B / 2]) for (const y of [0, H]) pts.push([c.u + x * fx + z * fy + LX * y, -c.w - x * fy + z * fx + LZ * y]); const h = hull(pts), A = c.sh.getAttribute('position') as THREE.BufferAttribute; let n = 0; for (let i = 1; i + 1 < h.length; i++) for (const q of [h[0], h[i + 1], h[i]]) if (n < 24) A.setXYZ(n++, q[0], 0, q[1]); c.sh.setDrawRange(0, n); A.needsUpdate = true;
    }
    this.lift += clamp(want - this.lift, -.45 * dt, .6 * dt); { const k = this.lift * this.lift * (3 - 2 * this.lift); this.bar.rotation.z = -k * 1.35; }
    for (const f of this.feet) { const p = f.c.root.position, d = Math.hypot(p.x - eye.x, eye.y, p.z - eye.z); f.c.root.visible = d < 160; if (d > 160) continue; f.c.coarse(d > 11, d < 30); const close = d < 3.2 && Math.hypot(p.x - eye.x, p.z - eye.z) < 1.5, goal = this.at.set(f.aim[0], 0, -f.aim[1] - f.off); if (close) { f.c.goal.copy(p); f.c.face.set(eye.x, 0, eye.z); } else { f.c.goal.copy(goal); if (f.home) f.c.face.copy(f.home); if (Math.hypot(p.x - goal.x, p.z - goal.z) < .3) { const last = f.i % 2 === 0; f.wait -= dt; if (f.wait < 0 || !last) { f.i = (f.i + 1) % f.to.length; f.aim = f.to[f.i]; f.wait = 6 + (f.i * 37 % 11); } } } f.c.update(dt); }
  }
}
/** Cuts long faces until no side is longer than l. */
function cut(g: THREE.BufferGeometry, l: number) {
  const n = g.toNonIndexed(), p = n.getAttribute('position'), w = n.getAttribute('way'), P: number[] = [], W: number[] = []; type C = number[]; const at = (i: number): C => [p.getX(i), p.getY(i), p.getZ(i), w.getX(i), w.getY(i), w.getZ(i), w.getW(i)], go = (a: C, b: C, c: C) => { const d = (x: C, y: C) => Math.hypot(x[0] - y[0], x[2] - y[2]), s = [d(a, b), d(b, c), d(c, a)], m = Math.max(...s); if (m <= l) { for (const q of [a, b, c]) { P.push(q[0], q[1], q[2]); W.push(q[3], q[4], q[5], q[6]); } return; } const mid = (x: C, y: C) => x.map((e, i) => (e + y[i]) / 2); if (m === s[0]) { const q = mid(a, b); go(a, q, c); go(q, b, c); } else if (m === s[1]) { const q = mid(b, c); go(a, b, q); go(a, q, c); } else { const q = mid(c, a); go(a, b, q); go(q, b, c); } };
  for (let i = 0; i < p.count; i += 3) go(at(i), at(i + 1), at(i + 2)); const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); r.setAttribute('way', new THREE.Float32BufferAttribute(W, 4)); r.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => +(i % 3 === 1)), 3)); return r;
}
