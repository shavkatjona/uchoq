import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvas, rng } from '../util';
import { tinted } from './gear';

const GREY = 0x4d5356, DARK = 0x17191a, METAL = 0x85898b, CABLE = [0x1b1c1c, 0x2a2b28, 0xb9b6a8, 0x3a3128];
type V3 = [number, number, number];
/** What covers the side walls between the rail and the consoles: ribs with rivets, cables in clamps, an air outlet, a lamp on a coiled cord, printed plates.
 *  `half`: half the width, `sill` and `con`: heights of rail and console. Where each thing sits is a judgement. */
export function walls(f14: boolean, half: number, sill: number, con: number): { things: THREE.BufferGeometry; signs: THREE.BufferGeometry; sheet: THREE.CanvasTexture } {
  const list: THREE.BufferGeometry[] = [], signs: THREE.BufferGeometry[] = [], r = rng(f14 ? 5 : 9), add = (g: THREE.BufferGeometry, c: number, x = 0, y = 0, z = 0) => list.push(tinted(g.translate(x, y, z), c));
  const X = half - .019, top = sill - .020, low = con - .01, high = top - low, mid = (top + low) / 2, line = top - .052, v = (p: V3) => new THREE.Vector3(...p);
  const tube = (p: V3[], rad: number, c: number, n: number, R = 6) => list.push(tinted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(v)), n, rad, R, false), c));
  for (const s of [-1, 1]) {
    // ribs of the wall, each held by rivets
    for (let i = 0; i < 7; i++) { const z = -.93 + i * .235; add(new RoundedBoxGeometry(.008, high, .022, 1, .002), GREY, s * X, mid, z); add(new THREE.BoxGeometry(.016, high, .0025), GREY, s * (X - .006), mid, z); for (let k = 0; k < Math.round(high / .026); k++) add(new THREE.ConeGeometry(.0024, .0016, 6, 1, true).rotateZ(s * Math.PI / 2), METAL, s * (X - .0048), low + .016 + k * .026, z + .007); }
    // a bundle of cables, a little slack between its clamps
    const at = Array.from({ length: 9 }, (_, i) => -.98 + i * .175); for (let c = 0; c < 4; c++) { const dy = [.0052, -.0048, .001, -.0095][c], dx = [0, .001, -.0068, -.006][c], p: V3[] = []; for (const z of at) p.push([s * (X - .012) + s * dx, line + dy, z], [s * (X - .012) + s * (dx - r() * .003), line + dy - .003 - r() * .005, z + .0875]); tube(p, [.0046, .0042, .0030, .0034][c], CABLE[c], 36, 5); }
    for (const z of at) { add(new THREE.TorusGeometry(.0125, .0016, 5, 14).scale(1, 1.1, 4), DARK, s * (X - .014), line - .001, z); add(new RoundedBoxGeometry(.003, .016, .012, 1, .001), METAL, s * (X - .004), line + .019, z); add(new THREE.CylinderGeometry(.0034, .0034, .003, 6).rotateZ(Math.PI / 2), METAL, s * (X - .007), line + .021, z); }
    // one cable leaves the bundle for the console
    tube([[s * (X - .014), line - .004, -.34], [s * (X - .020), line - .022, -.325], [s * (X - .030), low + .030, -.318], [s * (X - .038), low + .004, -.316]], .0034, CABLE[1], 12); add(new THREE.CylinderGeometry(.0068, .0074, .012, 12), METAL, s * (X - .038), low + .008, -.316);
    // air outlet: a ball in a ring
    { const z = -.72, y = low + high * .30; add(new THREE.TorusGeometry(.0165, .0035, 8, 24).rotateY(Math.PI / 2), DARK, s * (X - .010), y, z); add(new THREE.SphereGeometry(.0145, 16, 10), DARK, s * (X - .006), y, z); add(new THREE.CylinderGeometry(.0070, .0085, .012, 14, 1, true).rotateZ(s * Math.PI / 2).rotateY(s * .35), METAL, s * (X - .020), y, z + .003); }
  }
  // a small lamp to read by, on the right, with its cord
  { const z = .16, y = low + high * .36, x = X - .026; add(new RoundedBoxGeometry(.014, .020, .030, 1, .003), DARK, X - .008, y, z); add(new THREE.CylinderGeometry(.0105, .0085, .040, 16).rotateX(Math.PI / 2), DARK, x, y, z - .006); add(new THREE.CylinderGeometry(.0115, .0115, .007, 16).rotateX(Math.PI / 2), METAL, x, y, z - .029); add(new THREE.CylinderGeometry(.0085, .0085, .002, 14).rotateX(Math.PI / 2), 0x6a1410, x, y, z - .0335); const p: V3[] = []; for (let i = 0; i <= 84; i++) { const a = i / 84, t = i * .785; p.push([x + .006 + Math.cos(t) * .0052, y - .004 - Math.sin(a * Math.PI) * .022 + Math.sin(t) * .0052, z + .018 + a * .13]); } list.push(tinted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(v)), 168, .0014, 4, false), DARK)); }
  // printed plates
  const [c, d] = canvas(512, 512), plate = (x: number, y: number, w: number, h: number, back: string, ink: string, rows: string[], px: number) => { d.fillStyle = back; d.fillRect(x, y, w, h); d.strokeStyle = ink; d.lineWidth = 3; d.strokeRect(x + 6, y + 6, w - 12, h - 12); d.fillStyle = ink; d.textAlign = 'center'; d.textBaseline = 'middle'; d.font = `700 ${px}px "Arial Narrow", Arial, sans-serif`; rows.forEach((t, i) => d.fillText(t, x + w / 2, y + h / 2 + (i - (rows.length - 1) / 2) * px * 1.08, w - 24)); };
  plate(0, 0, 256, 128, '#c9a31e', '#15130c', ['CAUTION', 'KEEP HANDS CLEAR', 'CLOSING CANOPY'], 29); plate(256, 0, 256, 128, '#16181a', '#d9dcda', ['OXYGEN', '70 PSI MAX'], 36); plate(0, 128, 256, 128, '#16181a', '#d9dcda', ['ANTI-G', 'AIR SUPPLY'], 38); plate(256, 128, 256, 128, '#a5a9a8', '#15181a', ['LIFT LATCH', 'TO OPEN PANEL'], 32);
  /* for the seat (seatSigns in headbox.ts): the warning beside the head, 150 by 250, and the slanting stripes of a thing that goes off, 96 by 248 */ plate(0, 260, 150, 250, '#a09e90', '#6a120c', ['WARNING', 'EJECTION SEAT', 'CARTRIDGES', 'KEEP SAFETY', 'PINS IN ON', 'THE GROUND', 'SEE T.O.'], 22);
  d.save(); d.beginPath(); d.rect(160, 260, 96, 248); d.clip(); d.fillStyle = '#16181a'; d.fillRect(160, 260, 96, 248); d.fillStyle = '#b98f1c'; for (let i = -3; i < 9; i++) { d.beginPath(); d.moveTo(160, 270 + i * 44); d.lineTo(256, 222 + i * 44); d.lineTo(256, 244 + i * 44); d.lineTo(160, 292 + i * 44); d.fill(); } d.fillStyle = 'rgba(20, 20, 18, .55)'; let n = 7; for (let i = 0; i < 46; i++) { n = n * 16807 % 2147483647; const x = 160 + n % 96, y = 260 + (n >> 8) % 248; d.fillRect(x, y, 1 + n % 5, 1 + (n >> 4) % 2); } d.restore();
  const sheet = new THREE.CanvasTexture(c); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 8;
  const sign = (k: number, s: number, y: number, z: number, w = .052) => { const g = new THREE.PlaneGeometry(w, w / 2).rotateY(-s * Math.PI / 2).translate(s * (X - .0012), y, z), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + (k & 1)) / 2, (uv.getY(i) + (k & 2 ? 2 : 3)) / 4); signs.push(g); };
  const y = low + high * .36; sign(0, 1, y, -.58); sign(0, -1, y, -.58); sign(1, -1, y, .09); sign(2, -1, y, .16, .046); sign(3, 1, y, -.10);
  return { things: mergeGeometries(list)!, signs: mergeGeometries(signs)!, sheet };
}
