import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flesh, mesh } from './pilot';
import { tinted } from './gear';

const BODY = 0x1b1c1d, CAP = 0x2b2d2f, GREY = 0x8f9496, RED = 0xb01812, RING = 0x0c0d0d, TAN = 0x9a8f72;
type Spot = (g: THREE.BufferGeometry, x: number, y: number, h?: number) => void;
/** Controls that stand on a flat place: x across, y along, h above it. */
const castle = (put: Spot, x: number, y: number, c = CAP, s = 1) => { put(new THREE.CylinderGeometry(.0074 * s, .0084 * s, .0024, 20), x, y, .0012); put(tinted(new THREE.CylinderGeometry(.0030 * s, .0036 * s, .005, 10), RING), x, y, .0045); put(tinted(new THREE.CylinderGeometry(.0052 * s, .0046 * s, .0030, 16), c), x, y, .0080); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; put(tinted(new THREE.BoxGeometry(i % 2 ? .0024 * s : .0034 * s, .0020, i % 2 ? .0034 * s : .0024 * s), c), x + Math.cos(a) * .0036 * s, y + Math.sin(a) * .0036 * s, .0102); } };
/** A trim hat with a hollow top. */
const hollow = (put: Spot, x: number, y: number, c = CAP) => { put(new THREE.CylinderGeometry(.0078, .0088, .0022, 20), x, y, .0011); put(tinted(new THREE.LatheGeometry([[.0035, 0], [.0052, .0010], [.0066, .0040], [.0062, .0048], [.0035, .0030], [0, .0026]].map(([a, b]) => new THREE.Vector2(a, b)), 20), c), x, y, .0052); };
const press = (put: Spot, x: number, y: number, c: number, r = .0046) => { put(tinted(new THREE.CylinderGeometry(r * 1.45, r * 1.6, .0028, 20), RING), x, y, .0014); put(tinted(new THREE.LatheGeometry([[r, 0], [r * .95, .0022], [r * .6, .0032], [0, .0034]].map(([a, b]) => new THREE.Vector2(a, b)), 18), c), x, y, .0026); };
/** A slide with ribs for the thumb. */
const slide = (put: Spot, x: number, y: number) => { put(tinted(new RoundedBoxGeometry(.011, .0018, .022, 1, .0008), RING), x, y, .0008); for (let i = -2; i <= 2; i++) put(tinted(new THREE.BoxGeometry(.0074, .0032 + (2 - Math.abs(i)) * .0005, .0016), CAP), x, y + i * .0023, .0030); };
const face = (list: THREE.BufferGeometry[], o: THREE.Vector3, n: THREE.Vector3, along: THREE.Vector3): Spot => { const z = along.clone().addScaledVector(n, -along.dot(n)).normalize(), x = new THREE.Vector3().crossVectors(n, z), m = new THREE.Matrix4(); return (g, a, b, h = 0) => { const q = g.attributes.color ? g : tinted(g, BODY); m.makeBasis(x, n, z).setPosition(o.clone().addScaledVector(x, a).addScaledVector(z, b).addScaledVector(n, h)); q.applyMatrix4(m); list.push(q); }; };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), done = new Map<string, THREE.BufferGeometry>();
const keep = (k: string, f: () => THREE.BufferGeometry[]) => { let g = done.get(k); if (!g) { g = mergeGeometries(f().map((q) => { const p = q.index ? q.toNonIndexed() : q; p.deleteAttribute('uv'); return p; }))!; done.set(k, g); } return g; };
/** Top of the stick for the right hand: shaped for the palm, a sloping head with the thumb's controls, a trigger before the first finger.
 *  `side`: the newer jets' stick beside the seat. Which control stands where follows what such sticks share, not one drawing. */
export const stickGrip = (side: boolean) => keep(`stick${side}`, () => {
  const L = (a: [number, number, number], b: [number, number, number], r: number, s = r) => ({ a, b, r, s, c: BODY }), y = .150;
  const s = flesh([L([.001, .008, .003], [.001, .060, .001], .0200, .0188), L([.001, .060, .001], [0, .118, -.002], .0188, .0182), L([.002, .012, .012], [.018, .010, .008], .0190, .0165), L([-.010, y - .016, .004], [.013, y - .016, .004], .0165), L([-.009, y - .006, -.015], [.012, y - .006, -.015], .0125)], .016), raw = s.g;
  s.g = (x, h, z) => Math.max(raw(x, h, z) + (z < -.004 && h > .03 && h < .115 ? .0011 * Math.cos((h - .0435) / .019 * 6.283) * -1 : 0), ((h - y) * .87 + (z - .004) * .5), .004 - h);
  const list: THREE.BufferGeometry[] = [mesh(s, [-.045, -.004, -.045], [.05, .175, .045], .0037)], put = face(list, V(0, y, .004), V(0, .87, .5), V(0, -.5, .87));
  if (side) { hollow(put, .001, -.014, 0x45484a); press(put, -.0125, -.010, RED); castle(put, .0135, -.004, CAP, .92); castle(put, .002, .006, TAN, .82); }
  else { hollow(put, .001, -.010, 0x45484a); press(put, -.0125, -.004, RED, .0050); press(put, .0140, -.008, CAP, .0042); slide(put, .003, .0065); }
  // trigger, and the lever under the little finger
  { const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, .128, -.0235), V(0, .118, -.0275), V(0, .106, -.0262), V(0, .098, -.0285)]), 10, .0034, 8, false).scale(1.25, 1, 1); list.push(tinted(t, side ? GREY : RED)); const q = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.004, .046, -.0205), V(-.005, .034, -.0245), V(-.006, .018, -.0225)]), 8, .0032, 7, false); list.push(tinted(q, CAP)); }
  // foot: collar, screws
  list.push(tinted(new THREE.CylinderGeometry(.0235, .0250, .008, 28).translate(.001, .003, .003), CAP)); for (const a of [.6, 2.5, 4.4]) list.push(tinted(new THREE.CylinderGeometry(.0024, .0024, .0016, 8).rotateX(Math.PI / 2).rotateY(a).translate(.001 + Math.sin(a) * .0196, .030, .002 + Math.cos(a) * .0196), GREY));
  return list;
});
/** What the left hand lies on. F-14: one of two tall handles, `out` = the side away from the other one; the others: a long rest for the palm, split where there are two engines. */
export const gasGrip = (kind: 'f14' | 'one' | 'two', out = 1) => keep(`gas${kind}${out}`, () => {
  const list: THREE.BufferGeometry[] = [], L = (a: [number, number, number], b: [number, number, number], r: number, s = r) => ({ a, b, r, s, c: BODY });
  if (kind === 'f14') { const s = flesh([L([out * .001, -.020, .010], [out * .001, .012, .012], .0155, .0160), L([out * .001, -.018, -.010], [out * .001, .016, -.012], .0140, .0158)], .012), raw = s.g; s.g = (x, y, z) => Math.max(raw(x, y, z), -out * x - .0165); list.push(mesh(s, [-.024, -.042, -.034], [.024, .038, .034], .0032)); const put = face(list, V(out * .0165, -.002, -.001), V(out, 0, 0), V(0, -1, 0)); if (out > 0) { castle(put, -.008, -.010); slide(put, .009, -.002); press(put, -.008, .010, GREY, .0038); } else { press(put, 0, -.010, GREY, .0038); castle(put, 0, .006, CAP, .85); } return list; }
  const s = flesh([L([-.014, .058, .036], [.014, .060, .036], .0235), L([-.014, .070, -.006], [.014, .072, -.006], .0215), L([-.014, .066, -.034], [.014, .068, -.034], .0165)], .022), raw = s.g; s.g = (x, y, z) => Math.max(raw(x, y, z), kind === 'two' ? .0009 - Math.abs(x) : -9, .036 - y); list.push(mesh(s, [-.044, .030, -.058], [.044, .102, .068], .0044));
  list.push(tinted(new RoundedBoxGeometry(.050, .010, .078, 2, .004).translate(0, .034, .002), CAP)); const put = face(list, V(.0345, .068, -.006), V(1, .18, 0), V(0, -1, 0)); castle(put, -.018, -.002, CAP, .9); slide(put, -.002, .004); press(put, .013, -.004, GREY, .0040); const nose = face(list, V(0, .076, -.0485), V(0, .35, -1), V(0, -1, 0)); castle(nose, -.012, .002, CAP, .85); press(nose, .010, .002, GREY, .0038); return list;
});
