import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { JetId } from './model';
import { tinted } from './gear';

const METAL = 0x54585a, RUBBER = 0x121313, INSIDE = 0x26292b;
type P = [number, number]; type P3 = [number, number, number];
/** The lower edge of the glass on the right, from the front back: z, x, y from the eye. Measured on the models. */
const EDGE: Record<JetId, [number, number, number][]> = {
  f14: [[-.66, .603, -.5], [-.5, .610, -.5], [-.2, .623, -.5], [.1, .632, -.5], [.4, .638, -.5], [.7, .642, -.5], [1, .646, -.5]],
  f35: [[-1.5, .482, -.406], [-1.1, .553, -.386], [-.8, .592, -.371], [-.5, .616, -.356], [-.2, .640, -.342], [.1, .657, -.326], [.4, .685, -.311], [.7, .721, -.296], [1, .761, -.281]],
  f22: [[-1.5, .414, -.382], [-1.2, .486, -.372], [-.8, .547, -.358], [-.4, .578, -.344], [0, .596, -.330], [.4, .599, -.316], [.8, .597, -.302], [1, .596, -.295]],
};
/** The edge between the cockpit and the glass: the frame the glass sits in (moves with it), with its seal and screws, and the longeron between it and the rail.
 *  The jet's own model is made to be seen from outside and is laid in flat faces here; this lies a few millimetres over it. Section by judgement, no drawing was found. */
export function sill(id: JetId, half: number, rail: number): { frame: THREE.BufferGeometry; shelf: THREE.BufferGeometry } {
  const c = new THREE.CatmullRomCurve3(EDGE[id].map(([z, x, y]) => new THREE.Vector3(x, y, z))), N = 72, paint = id === 'f14' ? 0xa3a8a8 : 0x5d6367, line = Array.from({ length: N + 1 }, (_, i) => c.getPointAt(i / N));
  /** A skin along the edge through the same points of every section; `s`: side. */
  const skin = (s: number, sec: (p: THREE.Vector3) => P[], color: number, from = -9) => { const pos: number[] = [], idx: number[] = []; let n = 0; const part = line.filter((p) => p.z > from), N = part.length - 1; for (const p of part) { const q = sec(p); n = q.length; for (const [x, y] of q) pos.push(s * x, y, p.z); } for (let i = 0; i < N; i++) for (let k = 0; k < n - 1; k++) { const a = i * n + k, b = a + 1, e = a + n, d = e + 1; idx.push(...(s > 0 ? [a, e, b, b, e, d] : [a, b, e, b, d, e])); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return tinted(g, color); };
  const tube = (s: number, dx: number, dy: number, r: number) => tinted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line.filter((_, i) => i % 6 === 0).map((p) => new THREE.Vector3(s * (p.x + dx), p.y + dy, p.z))), 72, r, 7), RUBBER);
  const frame: THREE.BufferGeometry[] = [], shelf: THREE.BufferGeometry[] = [], foot = (p: THREE.Vector3) => p.x - .032;
  for (const s of [-1, 1]) {
    // the frame: its inner face leans out towards the foot, a round edge, the flat top the glass is clamped under
    frame.push(skin(s, (p) => ([[-.030, -.088], [-.0485, -.026], [-.0505, -.018], [-.0500, -.012], [-.0470, -.0072], [-.0420, -.0045], [-.0365, -.0030], [-.018, .0030], [-.004, .0052]] as P[]).map(([x, y]) => [p.x + x, p.y + y] as P), INSIDE));
    frame.push(skin(s, (p) => ([[-.004, .0052], [.002, .0042], [.006, .0015], [.0095, -.004], [.026, -.040], [.033, -.058], [.034, -.064], [.032, -.070]] as P[]).map(([x, y]) => [p.x + x, p.y + y] as P), paint));
    // rubber on both sides of the glass, and the hollow seal under the frame
    frame.push(tube(s, -.0215, .0035, .0042), tube(s, .002, .0055, .0032), tube(s, -.0375, -.058, .0062));
    const L = c.getLength(), n = Math.round(L / .075); for (let i = 1; i < n; i++) { const p = c.getPointAt(i / n); if (p.x - .05 < half - .01) continue;
      frame.push(tinted(new THREE.CylinderGeometry(.0036, .0042, .0018, 10).rotateZ(s * .32).translate(s * (p.x - .0335), p.y - .0015, p.z), METAL));
      if (i % 5 === 2) { frame.push(tinted(new RoundedBoxGeometry(.006, .026, .048, 1, .002).rotateZ(s * .28).translate(s * (p.x - .0455), p.y - .036, p.z), METAL)); frame.push(tinted(new THREE.CylinderGeometry(.005, .005, .010, 12).rotateZ(Math.PI / 2).translate(s * (p.x - .050), p.y - .036, p.z), INSIDE)); } }
    /* F-14: the front ends of the frame stand in a cast corner under the front bow of the lid, by judgement */
    if (id === 'f14') { frame.push(tinted(new RoundedBoxGeometry(.034, .102, .092, 2, .007).rotateZ(s * .2).translate(s * .569, -.541, -.634), 0x35393b)); for (const [y, z] of [[.030, -.028], [.030, .028], [-.030, -.028], [-.030, .028]]) frame.push(tinted(new THREE.CylinderGeometry(.0055, .0055, .005, 6).rotateZ(Math.PI / 2).rotateZ(s * .2).translate(s * (.569 - .0175 - y * .2), -.541 + y, -.634 + z), METAL)); }
    /* F-35: the lid turns about its front end (the axis as in the outer model, the pin 4 cm lower, or it would stand out of the skin): the frame ends in a cast shoe, a forked arm goes from it to the hinge. Shape by judgement */
    if (id === 'f35') { const q = (g: THREE.BufferGeometry, x: number, y: number, z: number, color: number) => frame.push(tinted(g.translate(s * x, y, z), color)), A = new THREE.Vector3(.448, -.452, -1.47), B = new THREE.Vector3(.405, -.496, -1.78), d = B.clone().sub(A), L = d.length(), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), d.normalize());
      q(new RoundedBoxGeometry(.036, .100, .100, 2, .008).rotateZ(s * .22), .446, -.452, -1.485, METAL); for (const [y, z] of [[.030, -.030], [.030, .030], [-.030, -.030], [-.030, .030]]) q(new THREE.CylinderGeometry(.0062, .0062, .0060, 6).rotateZ(Math.PI / 2), .4275 + (y > 0 ? -.0068 : .0068), -.452 + y, -1.485 + z, 0x7a7f81);
      const arm = new THREE.ExtrudeGeometry(new THREE.Shape([[-.040, 0], [-.030, L * .55], [-.032, L], [.032, L], [.030, L * .55], [.040, 0]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: .016, bevelSize: .003, bevelThickness: .003, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, -.008).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0))).applyQuaternion(turn); if (s < 0) { arm.scale(-1, 1, 1); const i = arm.attributes.position, n = arm.attributes.normal; for (let k = 0; k < i.count; k += 3) for (const t of [i, n]) { const x = t.getX(k), y = t.getY(k), z = t.getZ(k); t.setXYZ(k, t.getX(k + 1), t.getY(k + 1), t.getZ(k + 1)); t.setXYZ(k + 1, x, y, z); } }
      q(arm, A.x, A.y, A.z, METAL); q(new THREE.CylinderGeometry(.036, .036, .030, 24).rotateZ(Math.PI / 2), B.x, B.y, B.z, METAL); q(new THREE.CylinderGeometry(.014, .014, .038, 16).rotateZ(Math.PI / 2), B.x, B.y, B.z, 0x8a9092); }
    // the longeron: up from the rail in a small step, then flat to the seal
    shelf.push(skin(s, (p) => { const f = Math.max(foot(p) + .012, half + .016), y = Math.max(p.y - .047, rail + .004); return [[half - .004, rail + .002], [half + .004, rail + .004], [half + .0075, y - .003], [half + .0095, y - .0008], [half + .013, y], [(half + f) / 2 + .006, y + .0003], [f, y], [f + .012, y - .012]]; }, 0x33373a, -.98));
    for (let i = 1; i < n; i++) { const p = c.getPointAt((i + .5) / (n + .5)), w = foot(p) - half; if (w > .045) shelf.push(tinted(new THREE.CylinderGeometry(.0034, .004, .0016, 10).translate(s * (half + .021), Math.max(p.y - .047, rail + .004) + .0008, p.z), METAL)); }
  }
  /* F-22: the frame goes round the front of the glass in one piece (foot of the glass measured on the model), here the section stands across the line, not across the jet */
  if (id === 'f22') {
    const R: P3[] = [[.414, -.382, -1.5], [.368, -.386, -1.605], [.322, -.390, -1.71], [.263, -.394, -1.841], [.208, -.397, -1.935], [.175, -.399, -1.980], [.145, -.400, -2.025], [.101, -.402, -2.075], [.055, -.4025, -2.100]], k = new THREE.CatmullRomCurve3([...R, [0, -.4025, -2.110] as P3, ...R.slice().reverse().map(([x, y, z]) => [-x, y, z] as P3)].map((v) => new THREE.Vector3(...v)), false, 'centripetal'), M = 96, pos: number[] = [], idx: number[] = []; let n = 0;
    const out = (u: number) => { const t = k.getTangentAt(u); return new THREE.Vector3(-t.z, 0, t.x).normalize(); }, deep = (u: number) => .056 + .032 * Math.min(1, Math.abs(u - .5) * 2.4) ** 3, at = (u: number, o: number, y: number) => k.getPointAt(u).addScaledVector(out(u), o).add(new THREE.Vector3(0, y, 0));
    for (let i = 0; i <= M; i++) { const u = i / M, b = deep(u), q: P[] = [[.004, -b], [-.030, -b], [-.0485, -.026], [-.0505, -.018], [-.0500, -.012], [-.0470, -.0072], [-.0420, -.0045], [-.0365, -.0030], [-.018, .0030], [-.004, .0052], [.003, .0030]]; n = q.length; for (const [o, y] of q) pos.push(...at(u, o, y).toArray()); }
    for (let i = 0; i < M; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, e = a + n, d = e + 1; idx.push(a, b, e, b, d, e); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); frame.push(tinted(g, INSIDE));
    for (const [o, y, r] of [[-.0215, .0035, .0042], [.002, .0055, .0032], [-.039, 0, .0062]]) frame.push(tinted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 33 }, (_, i) => at(i / 32, o, y || -.026 - .52 * (deep(i / 32) - .026)))), 72, r, 7), RUBBER));
    for (let i = 1; i < 18; i++) { const v = at(i / 18, -.0335, -.0015); frame.push(tinted(new THREE.CylinderGeometry(.0036, .0042, .0018, 10).translate(v.x, v.y, v.z), METAL)); }
    /* the hook that takes the lock in the middle of the front, by judgement */ frame.push(tinted(new RoundedBoxGeometry(.060, .034, .016, 2, .004).translate(0, -.4025 - .034, -2.060), METAL)); for (const x of [-.020, .020]) frame.push(tinted(new THREE.CylinderGeometry(.0045, .0045, .004, 6).rotateX(Math.PI / 2).translate(x, -.4365, -2.051), 0x7a7f81));
  }
  return { frame: mergeGeometries(frame)!, shelf: mergeGeometries(shelf)! };
}
/** F-14: the two slanting posts of the windscreen, round over the outer model's six-sided ones, with the strip that clamps the glass, its screws and rubber. */
export function posts(): THREE.BufferGeometry {
  const list: THREE.BufferGeometry[] = []; for (const s of [-1, 1]) {
    const a = new THREE.Vector3(s * .2855, -.012, -.645), b = new THREE.Vector3(s * .306, -.44, -1.49), up = a.clone().sub(b), L = up.length(), mid = a.clone().add(b).multiplyScalar(.5); up.normalize();
    // the face of the strip looks at the pilot
    const n = mid.clone().negate(); n.addScaledVector(up, -n.dot(up)).normalize(); const x = new THREE.Vector3().crossVectors(up, n), m = new THREE.Matrix4().makeBasis(x, up, n).setPosition(mid), put = (g: THREE.BufferGeometry, c: number) => list.push(tinted(g.applyMatrix4(m), c));
    put(new THREE.CylinderGeometry(.0268, .0268, L, 28, 1, true), INSIDE); put(new RoundedBoxGeometry(.036, L, .010, 2, .0025).translate(0, 0, .0255), 0x2d3133);
    for (const k of [-1, 1]) put(new THREE.CylinderGeometry(.0034, .0034, L, 8, 1, true).translate(k * .0205, 0, .0235), RUBBER);
    for (let i = 0; i < 13; i++) put(new THREE.CylinderGeometry(.0036, .0042, .0016, 12).rotateX(Math.PI / 2).translate(0, L * ((i + .5) / 13 - .5), .0311), METAL);
  }
  return mergeGeometries(list)!;
}
/** The rail the pilot's arm lies along, `x` and `y` its middle: six lengths of cast metal with a gap between them, each held by screws from above and from the side, and a ribbed rubber pad where the elbow rests. Lengths and pad by judgement. */
export function rail(s: number, x: number, y: number): { bars: THREE.BufferGeometry; pad: THREE.BufferGeometry; screws: THREE.BufferGeometry } {
  const bars: THREE.BufferGeometry[] = [], pad: THREE.BufferGeometry[] = [], screws: THREE.BufferGeometry[] = [], n = 6, L = 2.3 / n, W = .075, top = .014, X = s * x; const box = (w: number, h: number, l: number, r: number, dx: number, dy: number, z: number, n = 1) => new RoundedBoxGeometry(w, h, l, n, r).translate(X + dx, y + dy, z);
  pad.push(new THREE.BoxGeometry(W - .006, .022, 1.91).toNonIndexed().translate(X, y - .001, -.095)); const head = (g: THREE.BufferGeometry, cut: THREE.BufferGeometry, dx: number, dy: number, z: number) => { screws.push(g.toNonIndexed().translate(X + dx, y + dy, z)); pad.push(cut.toNonIndexed().translate(X + dx, y + dy, z)); };
  /* the first length would lie in front of the panel, where the jet is narrower */ for (let i = 1; i < n; i++) { const z = -1.43 + (i + .5) * L; bars.push(box(W, .028, L - .0024, .009, 0, 0, z, 3));
    for (const e of [-1, 1]) { for (const k of [-1, 1]) head(new THREE.CylinderGeometry(.0042, .0048, .0012, 14), new THREE.BoxGeometry(.0064, .0016, .001).rotateY(i * 2.1 + e + k * .7), k * .020 - s * .004, top + .0004, z + e * (L / 2 - .022));
      head(new THREE.CylinderGeometry(.0034, .004, .0012, 12).rotateZ(Math.PI / 2), new THREE.BoxGeometry(.0016, .005, .0009).rotateX(i * 1.7 + e), -s * (W / 2 + .0003), 0, z + e * L * .25); } }
  // the pad lies on the length beside the pilot, its ribs run across
  const z = -1.43 + 3.5 * L, l = L - .085; pad.push(box(.060, .005, l, .0022, 0, top + .0008, z)); for (let i = 0; i < 20; i++) pad.push(box(.050, .0034, .0074, .0015, 0, top + .0036, z + ((i + .5) / 20 - .5) * (l - .016)));
  return { bars: mergeGeometries(bars)!, pad: mergeGeometries(pad)!, screws: mergeGeometries(screws)! };
}
