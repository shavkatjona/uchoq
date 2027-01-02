import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tinted } from './gear';

const SEAM = 0x30341f, PIPE = 0x2b2e24, METAL = 0x4f5356, DARK = 0x17191a, WEB = 0x6c6a52, YEL = 0xc89b14, CARD = 0xb9b7a8, GREY = 0x4c5255;
/** What one sees on turning round: the top of the ejection seat with the seams of its cushions, the tubes that hold the small parachute, belts that run into
 *  the reel, warning stripes, plates and bolts. By judgement, from what such seats have in common. Two pieces: round the head, and on the back. */
export function headbox(f14: boolean) {
  const mk = (fill: (add: (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number) => void) => void) => { const l: THREE.BufferGeometry[] = []; fill((g, c, x, y, z) => l.push(tinted(g.translate(x, y, z), c))); return mergeGeometries(l)!; };
  const box = (w: number, h: number, d: number, r = 0) => r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d), tube = (r: number, h: number, n = 12) => new THREE.CylinderGeometry(r, r, h, n), bolt = (r = .0045) => new THREE.CylinderGeometry(r, r, .004, 8).rotateX(Math.PI / 2);
  const edge = (w: number, h: number, r: number, y: number, z: number) => { const s = new THREE.CurvePath<THREE.Vector3>(), c = .03, pts: THREE.Vector3[] = []; for (const [cx, cy, a] of [[w - c, h - c, 0], [-w + c, h - c, 1], [-w + c, -h + c, 2], [w - c, -h + c, 3]]) for (let i = 0; i <= 4; i++) { const t = (a + i / 4) * Math.PI / 2; pts.push(new THREE.Vector3(cx + Math.cos(t) * c, y + cy + Math.sin(t) * c, z)); } void s; return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, r, 6, true); };
  const head = mk((add) => {
    add(edge(.118, .083, .0042, 0, -.021), PIPE, 0, 0, 0); for (const y of [-.028, .028]) add(box(.214, .0022, .0026), SEAM, 0, y, -.0252); for (const x of [-.06, .06]) add(box(.0022, .150, .0026), SEAM, x, 0, -.0252);
    for (const q of [-1, 1]) { add(tube(.021, .30, 16), GREY, q * .204, .03, .085); for (const y of [-.07, .05, .165]) add(tube(.0235, .012, 16), METAL, q * .204, y, .085); add(new THREE.SphereGeometry(.021, 14, 8, 0, 7, 0, 1.6), DARK, q * .204, .18, .085);
      for (const y of [-.094, .094]) add(bolt(), METAL, q * .160, y, .0095); for (const y of [.050, -.041]) add(box(.032, y > 0 ? .052 : .0795, .0016), DARK, q * .155, y, .0092); }
  });
  const back = mk((add) => {
    add(edge(.178, .298, .0042, 0, -.026), PIPE, 0, 0, 0); for (const y of [.13, 0, -.13]) add(box(.330, .0024, .0026), SEAM, 0, y, -.0302);
    // belts come over the edge of the seat out of the reel, with their stitches, and a steel tongue each
    add(box(.215, .052, .040, .008), DARK, 0, .345, -.012); add(box(.190, .004, .012), METAL, 0, .345, -.034); for (const q of [-1, 1]) { add(box(.046, .012, .030, .003), METAL, q * .070, .322, -.032); add(bolt(.005), METAL, q * .095, .356, -.034); }
    add(box(.070, .030, .002), f14 ? YEL : METAL, 0, .402, -.0085);
  });
  return { head, back };
}
/** What is printed on the seat beside the head, on the picture made in walls.ts; same middle and same turn as the piece round the head. */
export function seatSigns(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = []; for (const q of [-1, 1]) for (const [w, h, y, x0, x1] of [[.030, .050, .050, 0, 150], [.030, .0775, -.041, 160, 256]]) { const g = new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(q * .155, y, .0080), uv = g.attributes.uv, y0 = 260, y1 = x0 ? 508 : 510; for (let i = 0; i < uv.count; i++) uv.setXY(i, (x0 + uv.getX(i) * (x1 - x0)) / 512, 1 - (y1 - uv.getY(i) * (y1 - y0)) / 512); l.push(g); } return mergeGeometries(l)!;
}
/** A shoulder belt between the reel behind the head and the harness: woven band with a darker edge, sewn double near its upper end, hanging a little loose. Middle at zero, `s` the side. */
export function belt(s: number): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [], band = (w: number, x: number, t: number, c: number, a = -.25, b = .270) => { const g = new THREE.BoxGeometry(w, b - a, t, 1, Math.max(1, Math.round((b - a) * 32))).translate(x, (a + b) / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / .25, k = s * .16 * y, X = p.getX(i), Z = p.getZ(i); p.setXYZ(i, X * Math.cos(k) - Z * Math.sin(k), p.getY(i), X * Math.sin(k) + Z * Math.cos(k) - .016 * Math.cos(Math.min(1.25, y) * 1.25) - .003 * Math.sin(y * 7)); } g.computeVertexNormals(); l.push(tinted(g, c)); };
  band(.042, 0, .0032, WEB); for (const q of [-1, 1]) { band(.0042, q * .0195, .0042, 0x504e3c); band(.0012, q * .013, .0040, 0x8d8a6c); } band(.041, 0, .0060, 0x625f49, .10, .19); for (let i = 0; i < 5; i++) band(.030, 0, .0068, 0x8d8a6c, .112 + i * .016, .1136 + i * .016); return mergeGeometries(l)!;
}

/** F-14: what the pilot sees between the two seats, the front of the second man's panel: a riveted sheet with ribs, two boxes with handles and the cables between them. By judgement. Middle of the sheet at zero. */
export function aft(): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number) => l.push(tinted(g.translate(x, y, z), c)), box = (w: number, h: number, d: number, r = .003) => new RoundedBoxGeometry(w, h, d, 1, r);
  add(box(.80, .46, .006), 0x5d6568, 0, 0, 0); for (const x of [-.385, -.13, .13, .385]) add(box(.022, .45, .016), 0x525a5d, x, 0, -.008); add(box(.78, .020, .016), 0x525a5d, 0, .215, -.008);
  for (const q of [-1, 1]) { add(box(.205, .250, .075, .006), 0x24282a, q * .258, -.03, -.045); add(box(.170, .004, .002, .0005), 0x8d9194, q * .258, .070, -.0835); for (const x of [-.03, .03]) add(new THREE.CylinderGeometry(.004, .004, .024, 8).rotateX(Math.PI / 2), METAL, q * .258 + x, .03, -.094); add(box(.072, .009, .009), METAL, q * .258, .03, -.108); add(box(.060, .024, .002, .0005), CARD, q * .258, -.05, -.0835); for (const x of [-.088, .088]) for (const y of [-.138, .078]) add(new THREE.CylinderGeometry(.0045, .0045, .004, 8).rotateX(Math.PI / 2), METAL, q * .258 + x, y, -.084);
    for (let i = 0; i < 3; i++) add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(q * (.20 + i * .03), .09, -.05), new THREE.Vector3(q * (.19 + i * .03), .135 + i * .008, -.055), new THREE.Vector3(q * .13, .16 + i * .012, -.030), new THREE.Vector3(0, .165 + i * .012, -.020)]), 20, .0048, 7), i === 1 ? 0xa39a86 : 0x1b1d1e, 0, 0, 0); for (let i = 0; i < 9; i++) add(new THREE.CylinderGeometry(.003, .003, .003, 6).rotateX(Math.PI / 2), METAL, q * (.03 + i * .042), .215, -.017); }
  return mergeGeometries(l)!;
}

/** F-14: the two joined loops over the head that pull the curtain before the face and fire the seat, yellow with black bands. Shape after the outer model. Middle of the bar at zero, the head before it. */
export function loops(): THREE.BufferGeometry {
  const half = [[0, 0, 0], [.040, .006, .001], [.078, .030, 0], [.104, .034, .010], [.114, .016, .045], [.100, -.018, .100], [.084, -.042, .140]], c = new THREE.CatmullRomCurve3([...half.slice(1).reverse().map(([x, y, z]) => new THREE.Vector3(-x, y, z)), ...half.map(([x, y, z]) => new THREE.Vector3(x, y, z))]), n = 27, l: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, part = new THREE.CatmullRomCurve3([0, 1, 2, 3].map((k) => c.getPointAt(a + (b - a) * k / 3))); l.push(tinted(new THREE.TubeGeometry(part, 3, .0062, 8), i % 2 ? YEL : DARK)); } return mergeGeometries(l)!;
}
