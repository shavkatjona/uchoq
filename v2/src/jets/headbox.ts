import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tinted } from './gear';

const SEAM = 0x30341f, PIPE = 0x2b2e24, METAL = 0x8d9194, DARK = 0x17191a, WEB = 0x6c6a52, YEL = 0xc89b14, CARD = 0xb9b7a8, GREY = 0x4c5255;
/** What one sees on turning round: the top of the ejection seat with the seams of its cushions, the tubes that hold the small parachute, belts that run into
 *  the reel, warning stripes, plates and bolts. By judgement, from what such seats have in common. Two pieces: round the head, and on the back. */
export function headbox(f14: boolean) {
  const mk = (fill: (add: (g: THREE.BufferGeometry, c: number, x: number, y: number, z: number) => void) => void) => { const l: THREE.BufferGeometry[] = []; fill((g, c, x, y, z) => l.push(tinted(g.translate(x, y, z), c))); return mergeGeometries(l)!; };
  const box = (w: number, h: number, d: number, r = 0) => r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d), tube = (r: number, h: number, n = 12) => new THREE.CylinderGeometry(r, r, h, n), bolt = (r = .0045) => new THREE.CylinderGeometry(r, r, .004, 8).rotateX(Math.PI / 2);
  const edge = (w: number, h: number, r: number, y: number, z: number) => { const s = new THREE.CurvePath<THREE.Vector3>(), c = .03, pts: THREE.Vector3[] = []; for (const [cx, cy, a] of [[w - c, h - c, 0], [-w + c, h - c, 1], [-w + c, -h + c, 2], [w - c, -h + c, 3]]) for (let i = 0; i <= 4; i++) { const t = (a + i / 4) * Math.PI / 2; pts.push(new THREE.Vector3(cx + Math.cos(t) * c, y + cy + Math.sin(t) * c, z)); } void s; return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 64, r, 6, true); };
  const head = mk((add) => {
    add(edge(.118, .083, .0042, 0, -.021), PIPE, 0, 0, 0); for (const y of [-.028, .028]) add(box(.214, .0022, .0026), SEAM, 0, y, -.0252); for (const x of [-.06, .06]) add(box(.0022, .150, .0026), SEAM, x, 0, -.0252);
    for (const q of [-1, 1]) { add(tube(.021, .30, 16), GREY, q * .204, .03, .085); for (const y of [-.07, .05, .165]) add(tube(.0235, .012, 16), METAL, q * .204, y, .085); add(new THREE.SphereGeometry(.021, 14, 8, 0, 7, 0, 1.6), DARK, q * .204, .18, .085);
      for (let i = 0; i < 5; i++) add(box(.030, .0155, .0025), i % 2 ? DARK : YEL, q * .155, -.072 + i * .0155, .0085); for (const y of [-.094, .094]) add(bolt(), METAL, q * .160, y, .0095); add(box(.030, .050, .003, .001), CARD, q * .155, .050, .0085); for (let i = 0; i < 5; i++) add(box(.022 - (i % 2) * .006, .0022, .001), DARK, q * .155, .066 - i * .008, .0068); }
  });
  const back = mk((add) => {
    add(edge(.178, .298, .0042, 0, -.026), PIPE, 0, 0, 0); for (const y of [.13, 0, -.13]) add(box(.330, .0024, .0026), SEAM, 0, y, -.0302);
    // belts come over the edge of the seat out of the reel, with their stitches, and a steel tongue each
    add(box(.215, .052, .040, .008), DARK, 0, .345, -.012); add(box(.190, .004, .012), METAL, 0, .345, -.034); for (const q of [-1, 1]) { add(box(.046, .012, .030, .003), METAL, q * .070, .322, -.032); add(box(.040, .075, .0035, .001), WEB, q * .074, .283, -.036); for (let i = 0; i < 6; i++) add(box(.026, .0016, .001), SEAM, q * .074, .312 - i * .0055, -.0383); add(bolt(.005), METAL, q * .095, .356, -.034); }
    add(box(.070, .030, .002), f14 ? YEL : CARD, 0, .402, -.0085); for (let i = 0; i < 3; i++) add(box(.050 - i * .010, .003, .001), DARK, 0, .410 - i * .008, -.0100);
  });
  return { head, back };
}
