import * as THREE from 'three';
import { canvas } from '../util';
import { inAir } from './sky';
import { Kit, casts, type Skin } from './kit';
import { fleet, PAINT, SIZE, type Kind as VKind } from './fleet';

/** Vehicles, parked aircraft, people and the small things of an airfield. Shapes follow well-known types roughly; who stands where is judgement. */
type V3 = [number, number, number];
const tyre: Skin = { c: 0x1b1b1c, k: 'tyre' }, hub: Skin = { c: 0x5f625c, k: 'steel' }, glass: Skin = { c: 0, k: 'glass' }, dark: Skin = { c: 0x24272a }, steel: Skin = { c: 0x8b9194, k: 'steel' }, khaki = PAINT.olive, lamp: Skin = { c: 0xe9e6d8, k: 'paint' }, rear: Skin = { c: 0x8e120c, k: 'paint' }, conc: Skin = { c: 0xa9a498, k: 'concrete' };
const P = (c: number): Skin => ({ c, k: 'paint' });
const wheel = (k: Kit, x: number, z: number, r: number, w: number) => { const s = Math.sign(z); k.drum([x, r, z - s * w], [x, r, z], r, tyre, 14); k.drum([x, r, z - s * .05], [x, r, z + s * .02], r * .55, hub, 10); };

// Vehicles: fleet.ts draws them, the kit keeps only their flat shadow.
const ride = (k: Kit, n: VKind, c: readonly number[]) => { fleet.add(n, c, k.here()); k.only(SIZE[n][0], SIZE[n][1], SIZE[n][2]); };
const lorry = (k: Kit, c: readonly number[], body: 'tank' | 'box' | 'fire') => ride(k, body, c), van = (k: Kit, c: readonly number[]) => ride(k, 'van', c), jeep = (k: Kit, c: readonly number[]) => ride(k, 'jeep', c), bus = (k: Kit) => ride(k, 'bus', PAINT.blue);
/** The tractor and the bar it pulls aircraft with. */
const tug = (k: Kit) => { const pole: Skin = { c: 0xb9a24a, k: 'paint' }; k.bar([2.15, .5, 0], [6.2, .3, 0], .045, pole, 10); k.bar([6.2, .3, -.28], [6.2, .3, .28], .04, steel, 8); for (const z of [-.42, .42]) { k.drum([4.6, .2, z - .06], [4.6, .2, z + .06], .2, tyre, 20); k.drum([4.6, .2, z - .065], [4.6, .2, z + .065], .1, hub, 14); } k.bar([4.6, .2, -.42], [4.6, .2, .42], .025, steel, 8); k.bar([4.6, .2, 0], [4.6, .38, 0], .03, steel, 8); k.still(); ride(k, 'tug', PAINT.yellow); };

// Parked aircraft: fleet.ts draws them too, here only the outline their flat shadow takes.
const fighter = (k: Kit, c: readonly number[]) => { fleet.add('fighter', c, k.here()); k.hullOf([[8.6, 1.9], [3, 2.6, .9], [3, 2.6, -.9], [-3, 2.1, 5.7], [-3, 2.1, -5.7], [-8.6, 1.8, 3.9], [-8.6, 1.8, -3.9], [-7.2, 4.7, 1.8], [-7.2, 4.7, -1.8]]); };
const transport = (k: Kit) => { fleet.add('transport', PAINT.white, k.here()); k.hullOf([[11, 2.2], [1.2, 3.85, 14.6], [1.2, 3.85, -14.6], [.1, 3.85, 14.6], [.1, 3.85, -14.6], [-12.8, 8.6], [-12, 4.3, 4.9], [-12, 4.3, -4.9]]); };
const copter = (k: Kit) => { fleet.add('copter', PAINT.white, k.here()); k.only(10, 2.9, 2.6); };
/** Someone standing. pose: 0 at ease, 1 pointing, 2 hands on hips, 3 carrying a case. */
const cone = (k: Kit) => { const o: Skin = { c: 0xd0501c, k: 'rubber' }, w: Skin = { c: 0xd9d6cb, k: 'rubber' }; k.box(0, 0, 0, .4, .035, .4, { c: 0x2c2d2e, k: 'rubber' }); k.bar([0, .035, 0], [0, .065, 0], .175, o, 18, .155); k.bar([0, .065, 0], [0, .3, 0], .155, o, 18, .1); k.bar([0, .3, 0], [0, .44, 0], .1, w, 18, .07); k.bar([0, .44, 0], [0, .64, 0], .07, o, 18, .03); k.drum([0, .64, 0], [0, .66, 0], .03, o, 12, .022, { c: 0x1a1512 }); };
const bottle = (k: Kit) => { k.drum([0, .35, 0], [0, 1.25, 0], .17, P(0xb31a12), 12); k.drum([0, 1.25, 0], [0, 1.45, 0], .17, P(0xb31a12), 12, .05); for (const s of [-1, 1]) k.drum([-.16, .2, s * .22], [-.16, .2, s * .29], .2, tyre, 10); k.bar([-.16, .3, 0], [-.42, 1.15, 0], .025, steel, 6); k.bar([.1, 1.3, 0], [.2, .6, .1], .02, dark, 6); };

/** People who stand about: u, v, where they look, 0 talking, 1 pointing, 2 hands on hips, 3 arms folded, and whether they belong to the ground crew. */
export const STAND: [number, number, number, number, number][] = [[-956, 358, 1.5, 2, 0], [-972, 348.6, -1.2, 0, 1], [-822, 349.5, 2.6, 0, 0], [-823.1, 350.6, -.5, 1, 0], [-850.2, 362.5, 3.14, 2, 1], [-803, 413.2, -1.4, 0, 0], [-801.9, 412.6, 3, 2, 0], [-806, 281, 2, 0, 1], [-808, 280.4, .2, 3, 1], [-985, 268, 2, 1, 0], [8, 214, 1.2, 2, 0]];
/** Round things the walker must go round: u, v, radius. */
export const BLOCKS: [number, number, number][] = STAND.map((q) => [q[0], q[1], .5]);
export class Things {
  group = new THREE.Group();
  constructor(skin: THREE.Material, shade: THREE.Material) {
    const W = new Kit(), V = new Kit(), F = new Kit(), A = new Kit(), B = new Kit(), S = new Kit(), T = Math.PI, put = (k: Kit, u: number, v: number, yaw: number, f: (k: Kit) => void, r = 0) => { k.at(u, v, yaw, () => f(k)); if (r) BLOCKS.push([u, v, r]); };
    // ---- round the hangar and on the apron
    put(V, -969, 352, .1, (k) => lorry(k, khaki, 'tank'), 4.2);
    put(V, -815, 352, T + .25, (k) => van(k, PAINT.sage), 2.6);
    put(V, -847, 365.5, T / 2, tug, 2.3); put(S, -941.5, 363, 0, bottle, .6); put(S, -855.5, 373.4, 1, bottle, .6);
    put(V, -786, 406, .02, bus); put(V, -806, 410.5, T, (k) => jeep(k, khaki));
    put(V, -1065, 352, 0, (k) => lorry(k, PAINT.red, 'fire')); put(V, -1078, 352, 0, (k) => lorry(k, PAINT.red, 'fire')); put(V, -1052, 353, -.1, (k) => lorry(k, khaki, 'box'));
    for (const [u, v] of [[-962.5, 347.5], [-962.5, 356.5], [-975.5, 347.5], [-852, 341], [-846, 336]] as const) put(S, u, v, 0, cone);
    put(W, -815, 262, T * .5, transport); put(W, -1000, 258, 1.75, copter); put(W, -1034, 258, 1.75, copter); for (const [u, n] of [[-1000, 3], [-1034, 8]]) for (const z of [-1, 1]) this.mark(u, 258, 1.75, [-1.95, 1.95], n, .62, z, 1.24, 1.75); for (const z of [-1, 1]) this.mark(-815, 262, T * .5, [7.5, 2.2], 5, .6, z, 1.44, 2.69, -.03); put(V, -836, 276, -.4, (k) => lorry(k, khaki, 'box'));
    for (const u of [-1000, -1034, -815]) for (const s of [-5, 5]) put(S, u + s, 250, 0, cone);
    put(V, -1230, 436, .1, (k) => van(k, PAINT.grey)); put(V, -1120, 430, 1.4, (k) => jeep(k, khaki)); put(V, -700, 446, .1, (k) => lorry(k, khaki, 'box'));
    // ---- flight line under the white roof, shelters
    const ang = Math.atan2(113, 302); for (let i = 0; i < 16; i++) { const c = -148 + i * 19.8 + (i > 4 ? 3 : 0) + (i > 9 ? 3 : 0); if (i === 6 || i === 11) continue; put(F, -61 + Math.cos(ang) * c + Math.sin(ang) * 1, 611 + Math.sin(ang) * c - Math.cos(ang) * 1, ang - T / 2, (k) => fighter(k, i % 5 === 2 ? PAINT.slate : PAINT.sky)); for (const z of [-1, 1]) this.mark(-61 + Math.cos(ang) * c + Math.sin(ang) * 1, 611 + Math.sin(ang) * c - Math.cos(ang) * 1, ang - T / 2, [6.02, 2.0], i, .36, z, .45, 2.01, -.1); }
    put(F, -30, 585, ang, (k) => lorry(k, khaki, 'tank')); put(F, -110, 560, ang + .2, (k) => van(k, PAINT.sage)); put(F, 41, 218, .1, (k) => jeep(k, khaki)); put(F, 52, 226, .1, (k) => van(k, PAINT.white));
    // ---- posts that carry the approach lights, aerials of the landing beam, near beacons
    const red: Skin = { c: 0xb4371c, k: 'paint' }, wht: Skin = { c: 0xd8d6cc, k: 'paint' }; for (const s of [-1, 1]) { const E = s < 0 ? B : A; for (let d = 60; d <= 720; d += 60) E.at(s * (1240 + d), 0, 0, () => { const w = d === 300 ? 12.4 : 1.9; E.box(0, .82, 0, .1, .08, w * 2, red, red, true); for (let z = -w + .4; z <= w; z += d === 300 ? 3 : 1.5) { E.box(0, 0, z, .3, .1, .3, conc); E.bar([0, 0, z], [0, .85, z], .04, red); } for (const z of d === 300 ? [-12, -9, -6, -3, 0, 3, 6, 9, 12] : [-1.5, 0, 1.5]) { E.drum([-s * -.12, 1, z], [-s * .1 + s * .3, 1, z], .13, dark, 8); } E.still(); }); }
    B.at(-1525, 0, 0, () => { for (let i = -10; i <= 10; i++) { const z = i * 2.1, c = i & 1 ? red : wht; B.bar([0, 0, z], [0, 2.9, z], .06, c); B.bar([0, 2.9, z], [2.6, 2.9, z], .05, c); for (const x of [.4, 1.1, 1.8, 2.4]) B.bar([x, 2.9, z - .55 + x * .08], [x, 2.9, z + .55 - x * .08], .03, c); } B.bar([0, 1.6, -21], [0, 1.6, 21], .05, red); B.still(); }); B.at(-1540, 62, 0, () => { B.box(0, 0, 0, 5, 2.8, 3, { c: 0xd9622a }, wht); B.bar([1, 2.8, 0], [1, 7, 0], .05, steel); });
    A.at(930, -125, 0, () => { const h = 15; for (const [x, z] of [[-.35, -.35], [.35, -.35], [.35, .35], [-.35, .35]]) for (let y = 0; y < h; y += 2.5) A.bar([x, y, z], [x, y + 2.5, z], .045, (y / 2.5) & 1 ? wht : red); for (let y = 0; y < h; y += 1.25) { const c = Math.floor(y / 2.5) & 1 ? wht : red, a = (y / 1.25) & 1 ? 1 : -1; for (const q of [-.35, .35]) { A.bar([-.35 * a, y, q], [.35 * a, y + 1.25, q], .025, c); A.bar([q, y, -.35 * a], [q, y + 1.25, .35 * a], .025, c); } } for (const y of [4.5, 9, 13.5]) A.box(.7, y, 0, .25, .7, 2.6, wht, wht, true); A.only(.7, h, .7); }); A.at(930, -133, 0, () => { A.box(0, 0, 0, 4, 2.7, 2.6, { c: 0xd9622a }, wht); });
    for (const s of [-1, 1]) { const E = s < 0 ? B : A; E.at(s * 2280, 0, 0, () => { E.box(0, 0, 9, 6, 3, 4, { c: 0xcfc8b6, k: 'wall', a: 2.6, b: 3 }, { c: 0x6b2f27, k: 'sheet' }); for (const z of [-14, 26]) { E.bar([0, 0, z], [0, 8, z], .07, steel); } E.bar([0, 7.8, -14], [0, 7.8, 26], .015, dark, 3); E.still(); }); }
    for (const [k, far] of [[W, 2500], [V, 1400], [F, 1800], [A, 2500], [B, 2500], [S, 500]] as const) { const o = k.build(skin, shade); this.group.add(o); const b = (o.children[0] as THREE.Mesh).geometry; b.computeBoundingSphere(); this.parts.push({ o, far: far + b.boundingSphere!.radius, at: b.boundingSphere!.center }); } this.faces = W.faces + V.faces + F.faces + A.faces + B.faces + S.faces; this.boards(); this.numbers();
  }
  private marks: { p: V3[]; n: number; t: [number, number] }[] = [];
  /** A number on the side of an aircraft: where it stands, then how far ahead and how high on it, which one, its height, which side; the body there has half width r round the height cy, changing by `slope` a metre ahead. */
  private mark(u: number, v: number, yaw: number, at: [number, number], n: number, h: number, side: number, r: number, cy: number, slope = 0) { const c = Math.cos(yaw), s = Math.sin(yaw), w = h * .62 * 2, q = (x: number, y: number): V3 => { const X = at[0] + x * side, Z = side * ((r + slope * x * side) * Math.sqrt(1 - ((at[1] + y - cy) / r) ** 2) + .012); return [u + X * c + Z * s, at[1] + y, -v - X * s + Z * c]; }; for (let i = 0; i < 6; i++) { const a = -h / 2 + h * i / 6, b = a + h / 6; this.marks.push({ p: [q(-w / 2, a), q(w / 2, a), q(w / 2, b), q(-w / 2, b)], n, t: [i / 6, (i + 1) / 6] }); } }
  private numbers() {
    const [c, d] = canvas(1024, 256); d.textAlign = 'center'; d.textBaseline = 'middle'; d.font = '700 118px Arial, sans-serif'; d.lineWidth = 9; for (let i = 0; i < 16; i++) { const x = (i % 8) * 128 + 64, y = Math.floor(i / 8) * 128 + 68, t = String(11 + i * 3); d.strokeStyle = '#e9e7de'; d.strokeText(t, x, y, 112); d.fillStyle = i < 10 ? '#a81912' : '#1c4a86'; d.fillText(t, x, y, 112); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const P: number[] = [], U: number[] = [], I: number[] = []; for (const { p, n, t: [t0, t1] } of this.marks) { const i = P.length / 3, a = (n % 8) / 8, b = 1 - Math.floor(n / 8) / 2; for (const q of p) P.push(...q); U.push(a, b - .5 + t0 * .5, a + .125, b - .5 + t0 * .5, a + .125, b - .5 + t1 * .5, a, b - .5 + t1 * .5); I.push(i, i + 1, i + 2, i, i + 2, i + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, inAir(new THREE.MeshStandardMaterial({ map: t, alphaTest: .5, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 }), undefined, 'numbers')); m.receiveShadow = true; this.group.add(m);
  }
  faces = 0; private parts: { o: THREE.Object3D; far: number; at: THREE.Vector3 }[] = [];
  /** eye: where the camera is, in the field's own axes. */
  update(eye: THREE.Vector3) { for (const p of this.parts) { p.o.visible = p.at.distanceTo(eye) < p.far; casts(p.o, eye); } }
  /** Signs beside the ways, lit from inside on the real thing; here only painted. */
  private boards() {
    const names = ['A', 'B', '07-25', 'A →', '← B', 'C', '25-07', 'STOP'], [c, d] = canvas(1024, 256); d.textAlign = 'center'; d.textBaseline = 'middle'; names.forEach((t, i) => { const x = (i % 4) * 256, y = Math.floor(i / 4) * 128, r = /\d|STOP/.test(t); d.fillStyle = r ? '#a81610' : i === 0 || i === 1 || i === 5 ? '#17181a' : '#d9a914'; d.fillRect(x, y, 256, 128); d.strokeStyle = r ? '#e8e4da' : '#d9a914'; d.lineWidth = 6; if (i < 2 || i === 5) d.strokeRect(x + 9, y + 9, 238, 110); d.fillStyle = r ? '#f0ede4' : i < 2 || i === 5 ? '#e0b01c' : '#17181a'; d.font = `700 ${t.length > 3 ? 74 : 92}px Arial, sans-serif`; d.fillText(t, x + 128, y + 68); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const Q: number[] = [], U: number[] = [], N: number[] = [], I: number[] = [], add = (u: number, v: number, yaw: number, n: number) => { const w = 1.15, y0 = .35, y1 = 1.5, e = [Math.cos(yaw), -Math.sin(yaw)], f = [Math.sin(yaw), Math.cos(yaw)], i = Q.length / 3, a = (n % 4) / 4, b = 1 - Math.floor(n / 4) / 2; for (const s of [1, -1]) for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { Q.push(u + e[0] * w * x * s + f[0] * .1 * s, y0 + (y1 - y0) * y, -v + e[1] * w * x * s + f[1] * .1 * s); U.push(a + (x + 1) / 8, b - .5 + y * .5); N.push(f[0] * s, 0, f[1] * s); } I.push(i, i + 1, i + 2, i, i + 2, i + 3, i + 4, i + 5, i + 6, i + 4, i + 6, i + 7); posts.push([u - e[0] * .8, v + e[1] * .8], [u + e[0] * .8, v - e[1] * .8]); }, posts: [number, number][] = [];
    // facing those who come along the yellow line: first the hold before the runway
    add(-1208, 60, T2 + 1.57, 2); add(-1254, 60, T2 + 1.57, 2); add(-1205, 84, T2 + 1.57, 0); add(-1150, 276, .6, 3); add(-1020, 346, 0, 0); add(-700, 62, T2 + 1.57, 2); add(-672, 62, T2 + 1.57, 1); add(-690, 30, 0, 4); add(612, 62, T2 + 1.57, 6); add(655, 62, T2 + 1.57, 5); add(-1160, 30, T2, 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); const m = new THREE.Mesh(g, inAir(new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .55, roughness: .5 }), undefined, 'board')); m.castShadow = true; this.group.add(m);
    const p = new THREE.InstancedMesh(new THREE.BoxGeometry(.08, .5, .08), inAir(new THREE.MeshStandardMaterial({ color: 0x3a3c3e })), posts.length), M = new THREE.Matrix4(); posts.forEach(([u, v], i) => p.setMatrixAt(i, M.makeTranslation(u, .2, -v))); this.group.add(p);
  }
}
const T2 = Math.PI / 2;
