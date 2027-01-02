import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tinted } from './gear';

const METAL = 0x94989a, DARK = 0x24282a, GREY = 0x565c5f, RUBBER = 0x17191a;
const merged = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; }))!;
/** What a bat switch stands on: washer with its tab, six-sided nut, threaded neck. */
export const neck = () => merged([new THREE.CylinderGeometry(.0094, .0094, .0012, 24).translate(0, .0006, 0), new THREE.CylinderGeometry(.0074, .0076, .0034, 6).translate(0, .0027, 0), ...[0, 1, 2].map((i) => new THREE.CylinderGeometry(.0048, .0052, .0013, 16).translate(0, .0051 + i * .0014, 0))]);
/** The bat itself, thicker towards its round end; the joint at zero. */
export const bat = () => new THREE.LatheGeometry(([[0, .004], [.0023, .005], [.0025, .009], [.0031, .018], [.0040, .0262], [.0041, .0282], [.0036, .0300], [.0023, .0313], [.0001, .0318]] as const).map(([r, y]) => new THREE.Vector2(r, y)), 14);
/** A cover that swings up on its hinge: cheeks with a slanting edge, a top, a lip for the finger. The hinge at zero, the cover lies towards +z. */
export function lid(k = 1) {
  const W = .0195, L = .034, t = .0015, side = new THREE.Shape(([[0, -.002], [L - .002, -.002], [L, .004], [L - .004, .0265], [.007, .0265], [0, .014]] as const).map(([z, y]) => new THREE.Vector2(z, y))), l: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) l.push(new THREE.ExtrudeGeometry(side, { depth: t - .0009, bevelEnabled: true, bevelThickness: .00045, bevelSize: .00045, bevelOffset: -.00045, bevelSegments: 2 }).rotateY(-Math.PI / 2).translate(s * (W / 2 - t / 2) + t / 2 - .00045, 0, 0));
  const plate = (a: [number, number], b: [number, number]) => { const dz = b[0] - a[0], dy = b[1] - a[1]; l.push(new RoundedBoxGeometry(W, t, Math.hypot(dz, dy) + .0006, 2, .0006).rotateX(-Math.atan2(dy, dz)).translate(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2)); };
  plate([0, .0135], [.007, .0262]); plate([.0065, .0262], [L - .0035, .0262]); plate([L - .004, .0262], [L - .0005, .006]); plate([L - .003, .026], [L + .003, .0285]); /* ribs for the finger, a step round the foot, the ears of the hinge */ for (let i = 0; i < 5; i++) l.push(new RoundedBoxGeometry(W - .005, .0012, .0013, 1, .0004).translate(0, .0273, .0125 + i * .0032)); for (const s of [-1, 1]) { l.push(new RoundedBoxGeometry(.0012, .0022, L - .005, 1, .0005).translate(s * (W / 2 + .0003), .0002, L / 2)); l.push(new THREE.CylinderGeometry(.0036, .0036, .0016, 14).rotateZ(Math.PI / 2).translate(s * (W / 2 + .0006), 0, 0)); } l.push(new THREE.CylinderGeometry(.0021, .0021, W + .003, 10).rotateZ(Math.PI / 2)); return merged(l).scale(k, k, k);
}
/** The sides of the consoles and what lies beside the feet in front of them: screwed-on doors, a strip against kicks, a duct along the wall with its clamps and two pipes. By judgement. */
export function flanks(half: number, con: number, floor: number, end = -.685, ahead = -1.36): THREE.BufferGeometry {
  const l: THREE.BufferGeometry[] = [], add = (g: THREE.BufferGeometry, c: number) => l.push(tinted(g, c)), F = floor + .016, H = con - F, x0 = half - .2275, far = end - ahead;
  for (const s of [-1, 1]) {
    const X = s * x0, out = -s, door = (z: number, w: number, y: number, h: number) => { add(new THREE.BoxGeometry(.0026, h, w).translate(X + out * .0013, y, z), GREY); add(new THREE.BoxGeometry(.0006, h + .005, w + .005).translate(X + out * .0004, y, z), RUBBER); const n = Math.max(2, Math.round(w / .075)); for (let i = 0; i <= n; i++) for (const q of [-1, 1]) { const zz = z + (i / n - .5) * (w - .016), yy = y + q * (h / 2 - .008); add(new THREE.CylinderGeometry(.0033, .0036, .0016, 10).rotateZ(Math.PI / 2).translate(X + out * .0032, yy, zz), METAL); add(new THREE.BoxGeometry(.0006, .0009, .0052).rotateX(i * 1.3 + q).translate(X + out * .0042, yy, zz), DARK); } };
    door(end + .135, .225, F + H * .60, H * .52); door(end + .395, .250, F + H * .60, H * .52);
    /* the edge under the plates, the strip along the floor */ add(new THREE.BoxGeometry(.004, .010, 1.20).translate(X + out * .001, con - .012, end + .61), DARK); add(new THREE.BoxGeometry(.003, .045, 1.20).translate(X + out * .0012, F + .0225, end + .61), RUBBER);
    /* front end of the console */ add(new THREE.BoxGeometry(.190, H * .8, .003).translate(s * (half - .125), F + H * .48, end - .001), GREY); for (const a of [-1, 1]) for (const b of [-1, 0, 1]) add(new THREE.CylinderGeometry(.0034, .0036, .002, 8).rotateX(Math.PI / 2).translate(s * (half - .125) + a * .086, F + H * (.48 + b * .36), end - .0035), METAL);
    /* floor out to the wall, duct, pipes */ const fx = (half + .355) / 2, fw = half - .355; add(new THREE.BoxGeometry(fw, .003, far + .02).translate(s * fx, F - .001, (end + ahead) / 2), 0x4a5052);
    add(new THREE.BoxGeometry(.095, .085, far).translate(s * (half - .065), F + .0425, (end + ahead) / 2), GREY); for (let i = 0; i < 5; i++) { const z = end - far * (i + .5) / 5; add(new THREE.BoxGeometry(.099, .089, .012).translate(s * (half - .065), F + .0435, z), DARK); add(new THREE.CylinderGeometry(.0036, .0036, .003, 8).translate(s * (half - .095), F + .089, z), METAL); }
    for (const [dx, r, c] of [[.128, .0075, METAL], [.146, .0052, 0x6b5f3c]] as const) add(new THREE.CylinderGeometry(r, r, far, 10, 1, true).rotateX(Math.PI / 2).translate(s * (half - dx), F + r + .004, (end + ahead) / 2), c);
  }
  return merge(l);
}
const merge = (l: THREE.BufferGeometry[]) => mergeGeometries(l)!;
