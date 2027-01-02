import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tinted } from './gear';

const FLOOR = 0x5d6264, PLATE = 0x8b8f90, DARK = 0x1a1c1d, METAL = 0x94989a, GREY = 0x565c5f, WEB = 0x3d4a5c, YEL = 0xd0a214;
const join = (l: THREE.BufferGeometry[]) => mergeGeometries(l)!;
const box = (w: number, h: number, d: number, r = 0) => r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d);
/** A rudder pedal: a cast frame with ribs for the sole and a heel rest; its middle at zero, the sole looks towards +z. */
export function pedal(s: number) {
  const l: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number) => l.push(tinted(g.translate(x, y, z), c));
  add(box(.100, .158, .010, .004), GREY, 0, 0, -.004); for (const q of [-1, 1]) add(box(.008, .164, .030, .003), METAL, q * .050, 0, 0); add(box(.104, .010, .032, .003), METAL, 0, -.080, .006); add(box(.104, .008, .018, .003), METAL, 0, .081, .001);
  for (let i = 0; i < 6; i++) add(box(.078, .0065, .007, .002), i % 2 ? PLATE : METAL, 0, -.056 + i * .0225, .004); for (const q of [-1, 1]) for (const y of [-.07, .07]) add(new THREE.CylinderGeometry(.0042, .0042, .003, 8).rotateX(Math.PI / 2), METAL, q * .040, y, .003);
  // the brake's own hinge, on the outer side
  add(new THREE.CylinderGeometry(.008, .008, .020, 12).rotateZ(Math.PI / 2), DARK, s * .062, -.070, -.006); return join(l);
}
/** What lies round the feet: floor with worn plates for the heels, beams, the tunnel's lid and grille, rails and straps of the seat.
 *  `floor`, `reach`: where floor and pedals are; `sy`, `sz`: the seat. Shapes are a judgement. */
export function well(floor: number, reach: number, sy: number, sz: number, side: boolean) {
  const l: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number) => l.push(tinted(g.translate(x, y, z), c)), F = floor + .016;
  add(box(.72, .003, 1.05), FLOOR, 0, F, -.86); for (const x of [-.27, -.04, .04, .27]) add(box(.006, .010, 1.0), GREY, x, F + .005, -.86); for (const z of [-.55, -.90]) add(box(.70, .008, .008), GREY, 0, F + .004, z);
  for (const s of [-1, 1]) { const z = reach + .17; add(box(.165, .004, .38, .0015), PLATE, s * .15, F + .009, z); for (let i = 0; i < 9; i++) for (let k = 0; k < 5; k++) add(box(.020, .0022, .0042).rotateY((i + k) % 2 ? .78 : -.78), METAL, s * .15 + (k - 2) * .030, F + .0120, z - .16 + i * .040); for (const a of [-1, 1]) for (const b of [-1, 1]) add(new THREE.CylinderGeometry(.0048, .0048, .003, 8), DARK, s * .15 + a * .073, F + .0115, z + b * .18);
    // foot rest beside the pedals, rails on which the seat goes up, straps that hold the legs when it leaves
    add(box(.030, .012, .34, .003), METAL, s * .205, F + .012, -.42); for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(.0040, .0040, .002, 8), DARK, s * .205, F + .019, -.55 + i * .065);
    { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(s * .10, sy - .05, sz - .42), new THREE.Vector3(s * .11, sy - .14, sz - .47), new THREE.Vector3(s * .135, (sy + F) / 2, sz - .52), new THREE.Vector3(s * .15, F + .02, sz - .56)]); l.push(tinted(new THREE.TubeGeometry(c, 14, .010, 4, false), WEB)); add(box(.034, .020, .026, .004), METAL, s * .15, F + .014, sz - .565); } }
  // tunnel: lid with screws, grille towards the pilot, knob that moves the pedals
  const T = floor + .46, front = -.63; add(box(.156, .006, .50, .002), GREY, 0, T + .001, -.88); for (const a of [-1, 1]) for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(.0042, .0046, .003, 8), METAL, a * .066, T + .005, -1.09 + i * .105);
  add(box(.118, .150, .006, .002), DARK, 0, T - .125, front + .003); for (let i = 0; i < 9; i++) /* slats that leave gaps to an eye above them */ add(box(.100, .0024, .010).rotateX(-.30), GREY, 0, T - .066 - i * .0145, front + .008); add(box(.118, .070, .005, .002), GREY, 0, T - .250, front + .002); for (const a of [-1, 1]) for (const b of [-1, 1]) add(new THREE.CylinderGeometry(.0036, .0036, .003, 8).rotateX(Math.PI / 2), METAL, a * .050, T - .250 + b * .027, front + .006);
  add(new THREE.CylinderGeometry(.006, .006, .020, 10).rotateX(Math.PI / 2), METAL, 0, T - .030, front + .010); add(new THREE.CylinderGeometry(.015, .017, .012, 18).rotateX(Math.PI / 2), DARK, 0, T - .030, front + .024);
  // front of the seat: pan, pouch, bolts; lever that arms it on the right
  add(box(.40, .050, .012, .004), DARK, 0, sy - .045, sz - .402); add(box(.20, .032, .012, .004), GREY, 0, sy - .050, sz - .412); for (const a of [-1, 1]) for (const b of [.17, .13]) add(new THREE.CylinderGeometry(.0050, .0050, .004, 8).rotateX(Math.PI / 2), METAL, a * b, sy - .045, sz - .411);
  { const x = side ? -.256 : .256; add(box(.012, .030, .060, .003), DARK, x, sy + .150, sz - .31); for (let i = 0; i < 4; i++) add(box(.014, .016, .014, .003), i % 2 ? DARK : YEL, x, sy + .170 + i * .0135, sz - .322 - i * .004); }
  // pull handle: a loop of rope in yellow and black, its ends in a socket
  { const c = new THREE.CatmullRomCurve3([[-.026, -.012, 0], [-.037, .018, -.004], [-.030, .046, -.010], [0, .058, -.013], [.030, .046, -.010], [.037, .018, -.004], [.026, -.012, 0]].map(([a, b, d]) => new THREE.Vector3(a, sy + .040 + b, sz - .405 + d))), n = 14; for (let i = 0; i < n; i++) { const p = [0, .5, 1].map((t) => c.getPointAt((i + t) / n)); l.push(tinted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 3, .0082, 9, false), i % 2 ? DARK : YEL)); } add(box(.078, .022, .026, .005), METAL, 0, sy + .022, sz - .404); }
  return join(l);
}
