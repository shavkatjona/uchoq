import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tinted } from './gear';

const SHEET = 0x565d61, RIB = 0x4a5154, BOX = 0x22262a, METAL = 0x8d9194, DARK = 0x15171a, CARD = 0xb9b7a8, WIRE = 0xa39a86, GREEN = 0x4d5a3c;
/** The wall behind the seat as one sees it on looking back: a sheet with pressed ribs and a riveted angle along its top, the rails the seat runs up, a pressure bottle on one side and a box with
 *  plugs on the other, lines between them; behind it (`deck`) the shelf under the glass with its boxes and the jack of the canopy. No drawing was found: by judgement, from what such places have in common.
 *  Front of the sheet at z 0, heights as in the cockpit. */
export function bulk(half: number, floor: number, top: number, deck: boolean): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, c: number, x = 0, y = 0, z = 0) => { l.push(tinted(g.translate(x, y, z), c)); }, box = (w: number, h: number, d: number, r = .003) => new RoundedBoxGeometry(w, h, d, 2, r), pin = (r: number, h: number, n = 10) => new THREE.CylinderGeometry(r, r * 1.12, h, n);
  const line = (c: number, r: number, ...p: [number, number, number][]) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q)), false, 'centripetal'), p.length * 9, r, 8), c), w = half - .006;
  const clip = (x: number, y: number, z: number, W: number, turn = 0) => { add(box(W, .010, .012, .002).rotateZ(turn), DARK, x, y, z); }, plug = (x: number, y: number, z: number) => { add(pin(.0105, .016, 16).rotateX(-Math.PI / 2), METAL, x, y, z - .008); add(pin(.0088, .020, 16).rotateX(-Math.PI / 2), DARK, x, y, z - .022); };
  // the sheet, its corners cut, with the angle on top
  { const s = new THREE.Shape([[-w, floor], [w, floor], [w, top - .07], [w - .045, top], [-w + .045, top], [-w, top - .07]].map(([x, y]) => new THREE.Vector2(x, y))); add(new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: false }), SHEET); }
  add(box(w * 2 - .094, .006, .034, .002), RIB, 0, top, -.010); add(box(w * 2 - .094, .026, .005, .0015), RIB, 0, top - .014, -.004); for (const s of [-1, 1]) add(box(.084, .006, .034, .002).rotateZ(-s * 1.0), RIB, s * (w - .0225), top - .035, -.010);
  for (let i = -9; i <= 9; i++) { const x = i * (w - .06) / 9; add(pin(.0030, .003).rotateX(-Math.PI / 2), METAL, x, top - .016, -.0075); if (i % 2) add(pin(.0030, .002), METAL, x, top + .0035, -.014); }
  for (const s of [-1, 1]) {
    // pressed ribs and a doubler with its rivets down the edge
    add(box(.016, top - floor - .10, .012, .005), RIB, s * (w - .165), (top + floor) / 2 - .03, -.004); add(box(w - .255, .016, .012, .005), RIB, s * (w - .165) * 1.0 - s * .0, top - .215, -.004); add(box(.030, .36, .004, .001), RIB, s * (w - .020), top - .26, -.002); for (let i = 0; i < 9; i++) add(pin(.0028, .003).rotateX(-Math.PI / 2), METAL, s * (w - .020), top - .10 - i * .04, -.005);
    // the rails of the seat
    add(box(.030, top - floor + .10, .030, .003), METAL, s * .222, (top + floor) / 2 + .05, -.016); add(box(.012, top - floor + .09, .006, .001), DARK, s * .222, (top + floor) / 2 + .05, -.0325);
  }
  // left: bottle with its strap, gauge and line
  { const x = -(w - .090), y = top - .125; add(new THREE.CapsuleGeometry(.032, .105, 8, 20), GREEN, x, y, -.042); for (const q of [-.034, .034]) { add(pin(.0335, .010, 24), METAL, x, y + q, -.042); add(box(.014, .012, .020, .002), METAL, x + .036, y + q, -.022); } add(pin(.009, .022, 14), METAL, x, y + .094, -.042); add(pin(.0125, .010, 18).rotateX(-Math.PI / 2), METAL, x + .020, y + .096, -.046); add(new THREE.CircleGeometry(.0098, 18).rotateY(Math.PI), CARD, x + .020, y + .096, -.0515); add(box(.0012, .008, .0006, .0002), DARK, x + .020, y + .098, -.0520); add(box(.030, .024, .0012, .0004), CARD, x, y - .004, -.0742);
    line(METAL, .0034, [x, y + .104, -.042], [x + .008, y + .112, -.030], [x + .060, y + .096, -.012], [x + .066, y + .02, -.010], [x + .066, y - .14, -.010], [x + .060, y - .30, -.012]); for (const q of [-.02, -.16]) clip(x + .066, y + q, -.010, .022); }
  // right: a box with plugs, the looms that go down from it, a vent hose
  { const x = w - .086, y = top - .125; add(box(.118, .130, .052, .004), BOX, x, y, -.027); for (let i = 0; i < 5; i++) add(box(.104, .004, .006, .001), DARK, x, y + .020 + i * .009, -.0545); add(box(.046, .020, .0012, .0004), CARD, x - .024, y - .004, -.0537); for (const a of [-.050, .050]) for (const b of [-.056, .056]) add(pin(.0034, .003).rotateX(-Math.PI / 2), METAL, x + a, y + b, -.0545);
    for (let i = 0; i < 3; i++) { const X = x - .034 + i * .034; plug(X, y - .036, -.053); line(i === 1 ? WIRE : DARK, .0052, [X, y - .036, -.084], [X, y - .052, -.096], [X - .004, y - .090, -.060], [x - .012 + i * .011, y - .14, -.022], [x - .012 + i * .011, y - .34, -.016]); } clip(x - .001, y - .16, -.018, .044); clip(x - .001, y - .28, -.016, .044); }
  if (deck) { // the shelf behind, a little lower than the edge
    const y = top - .030; add(box(w * 2, .010, .62, .002), RIB, 0, y, .322); for (const s of [-1, 1]) { add(box(.014, .020, .60, .003), SHEET, s * .150, y + .012, .322); for (let i = 0; i < 8; i++) add(pin(.0032, .002), METAL, s * (w - .024), y + .0055, .05 + i * .072);
      add(box(.190, .062, .230, .005), BOX, s * (w - .150), y + .036, .230); for (let i = 0; i < 6; i++) add(box(.170, .004, .006, .001), DARK, s * (w - .150), y + .068, .150 + i * .030); add(box(.050, .0012, .026, .0004), CARD, s * (w - .190), y + .0678, .325); add(box(.060, .007, .008, .002), METAL, s * (w - .150), y + .040, .108); for (const a of [-.03, .03]) add(box(.007, .007, .016, .002), METAL, s * (w - .150) + a, y + .040, .114);
      for (const a of [-.080, .080]) add(pin(.0036, .003), METAL, s * (w - .150) + a, y + .0685, .124); line(s > 0 ? WIRE : DARK, .0062, [s * (w - .240), y + .034, .30], [s * (w - .275), y + .030, .31], [s * (w - .295), y + .012, .25], [s * (w - .300), y + .012, .10], [s * (w - .305), y + .012, .03]); clip(s * (w - .299), y + .010, .17, .026); }
    add(pin(.022, .34, 20).rotateX(Math.PI / 2), METAL, 0, y + .034, .36); add(pin(.012, .16, 16).rotateX(Math.PI / 2), 0xb5b9bb, 0, y + .034, .12); }
  return mergeGeometries(l)!;
}
