import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../util';

type V3 = [number, number, number];
/** How far a spot is from the pilot's body, minus inside. */
export type Skin = (x: number, y: number, z: number) => number;
const WEB = 0x3a3b30, VEST = 0x34372b, DARK = 0x1d1f1b, HOSE = 0x23251f, SLEEVE = 0x3d4232, METAL = 0x8d9092, BRASS = 0x6d6a5c;
/** One colour for all corners; three corners for each triangle, without places on a picture. */
export const tinted = (g: THREE.BufferGeometry, c: number) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, k = new THREE.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.deleteAttribute('uv'); return q; };
/** What a pilot wears over the suit: vest with pockets, harness of woven straps with its buckles, the hoses for oxygen and for the trousers.
 *  Drawn after what such gear has in common; the cut of each air force's own vest is not copied. `wall`: where the hoses end, on the left. */
export function gear(skin: Skin, wall: V3): { cloth: THREE.BufferGeometry; metal: THREE.BufferGeometry; top: V3[] } {
  let top: V3[] = [];
  const cloth: THREE.BufferGeometry[] = [], metal: THREE.BufferGeometry[] = [], P = new THREE.Vector3(), r = rng(31);
  const up = (p: THREE.Vector3) => { const e = .004; return new THREE.Vector3(skin(p.x + e, p.y, p.z) - skin(p.x - e, p.y, p.z), skin(p.x, p.y + e, p.z) - skin(p.x, p.y - e, p.z), skin(p.x, p.y, p.z + e) - skin(p.x, p.y, p.z - e)).normalize(); };
  /** The place on the chest or belly seen from the spine at height y: `a` degrees from straight ahead, `t` degrees up. */
  const on = (y: number, a: number, t = 0) => { const A = a * Math.PI / 180, T = t * Math.PI / 180, d = new THREE.Vector3(Math.sin(A) * Math.cos(T), Math.sin(T), -Math.cos(A) * Math.cos(T)); let s = .34; for (let i = 0; i < 60; i++) { P.set(d.x * s, y + d.y * s, .125 + d.z * s); const q = skin(P.x, P.y, P.z); if (q < .0004) break; s -= q * .8; } return P.clone(); };
  /** A woven strap laid over those places: thick, with a stitched edge, pulled straight over the folds. */
  const strap = (pts: THREE.Vector3[], w: number, c: number, lift = .0035, thick = .0035) => {
    const line = new THREE.CatmullRomCurve3(pts), n = Math.max(8, Math.round(line.getLength() / .013)), pos: number[] = [], col: number[] = [], idx: number[] = [], t = new THREE.Vector3(), b = new THREE.Vector3(), k = new THREE.Color(), prof = [[-.5, 0], [-.5, 1], [-.40, 1.12], [-.34, 1], [.34, 1], [.40, 1.12], [.5, 1], [.5, 0]];
    for (let i = 0; i <= n; i++) { const p = line.getPointAt(i / n); line.getTangentAt(i / n, t); const u = up(p), high = skin(p.x, p.y, p.z); p.addScaledVector(u, lift - high); b.crossVectors(t, u).normalize(); prof.forEach(([s, h], j) => { const q = p.clone().addScaledVector(b, s * w); const d = skin(q.x, q.y, q.z); q.addScaledVector(u, h ? Math.max(0, lift - d) + h * thick : -Math.max(.002, d + .002)); pos.push(q.x, q.y, q.z); k.set(c).multiplyScalar((j === 2 || j === 5 ? .72 : j % 7 === 0 ? .5 : 1) * (.95 + .1 * r())); col.push(k.r, k.g, k.b); }); }
    const L = prof.length; for (let i = 0; i < n; i++) for (let j = 0; j < L - 1; j++) { const a = i * L + j; idx.push(a, a + 1, a + L, a + 1, a + L + 1, a + L); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); cloth.push(g.toNonIndexed()); };
  /** Something stiff lying on the body at p, its top edge towards `dir`. */
  const lay = (g: THREE.BufferGeometry, p: THREE.Vector3, h: number, turn = 0) => { const u = up(p), x = new THREE.Vector3(0, 1, 0).cross(u).normalize(), y = u.clone().cross(x), m = new THREE.Matrix4().makeBasis(x, y, u).setPosition(p.clone().addScaledVector(u, h)); return g.rotateZ(turn).applyMatrix4(m); };
  const box = (w: number, h: number, d: number, q = .003) => new RoundedBoxGeometry(w, h, d, w * h > .004 ? 2 : 1, Math.min(q, d * .45));
  /** A frame that a strap runs through, with its bar. */
  const buckle = (p: THREE.Vector3, w: number, h: number, turn = 0) => { const f: [number, number, number, number][] = [[0, h / 2, w, .006], [0, -h / 2, w, .006], [-w / 2, 0, .006, h + .006], [w / 2, 0, .006, h + .006], [0, 0, w, .007]]; for (const [x, y, a, b] of f) metal.push(tinted(lay(box(a, b, .005, .002).translate(x, y, 0), p, .0095, turn), METAL)); };
  // straps over the shoulders and down to the belt
  /** The top of the body at a place: looked for from above. */
  const crown = (x: number, z: number) => { P.set(x, -.12, z); for (let i = 0; i < 80; i++) { const q = skin(P.x, P.y, P.z); if (q < .0004) break; P.y -= q * .8; } return P.clone(); };
  for (const s of [-1, 1]) {
    strap([crown(s * .096, .252), crown(s * .101, .228), crown(s * .108, .195), crown(s * .114, .150), crown(s * .116, .105), on(-.35, s * 50, 34), on(-.37, s * 36, 16), on(-.42, s * 30, 0), on(-.48, s * 27, 0), on(-.55, s * 25, 0)], .044, WEB);
    { const p = on(-.355, s * 45, 27); metal.push(tinted(lay(box(.048, .026, .008, .003), p, .0115, s * -.35), METAL), tinted(lay(box(.022, .013, .005, .002).translate(0, 0, .005), p, .012, s * -.35), DARK)); }
    buckle(on(-.455, s * 28.5), .050, .024, s * -.06);
    // pockets of the vest: flap with a stud, a bulge below it
    { const p = on(-.475, s * 62), q = on(-.415, s * 66); cloth.push(tinted(lay(box(.092, .096, .026, .010), p, .007), VEST), tinted(lay(box(.098, .034, .007, .003).translate(0, .036, .016), p, .007), SLEEVE)); metal.push(tinted(lay(new THREE.CylinderGeometry(.0045, .0045, .003, 12).rotateX(Math.PI / 2).translate(0, .026, .021), p, .007), DARK)); void q; }
  }
  // round the chest and round the hips
  strap([-70, -45, -22, 0, 22, 45, 70].map((a) => on(-.395, a, 4)), .036, WEB, .0052); buckle(on(-.395, 0, 4), .030, .044, 0);
  strap([-100, -72, -44, -18, 0, 18, 44, 72, 100].map((a) => on(-.575 - Math.abs(a) * .0002, a)), .050, WEB, .0045, .004);
  { const p = on(-.575, 0); metal.push(tinted(lay(box(.068, .054, .014, .005), p, .013), METAL), tinted(lay(box(.050, .018, .006, .003).translate(0, .010, .009), p, .013), BRASS)); }
  // the zip of the suit between the straps
  { const z = [on(-.34, 0, 62), on(-.35, 0, 40), on(-.37, 0, 18)]; strap(z, .016, VEST, .0015, .0015); strap(z, .0035, 0x3c3e3e, .0035, .0010); { const p = on(-.345, 0, 47); metal.push(tinted(lay(box(.007, .022, .003, .001), p, .008), METAL)); } }
  /** A ribbed hose. */
  const hose = (pts: V3[], rad: number, step: number, c: number, deep = .11) => { const line = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), E = 4, n = Math.round(line.getLength() / step) * E, R = 14, { normals, binormals, tangents } = line.computeFrenetFrames(n), pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], mid = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3(), k = new THREE.Color(c);
    for (let i = 0; i <= n; i++) { line.getPointAt(i / n, mid); const w = i * Math.PI * 2 / E, h = -Math.cos(w), slope = rad * deep * Math.sin(w) * Math.PI * 2 / step * .8, f = [.28, .95, 1.45, .95][i % E]; for (let j = 0; j <= R; j++) { const a = j / R * Math.PI * 2; d.copy(normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(binormals[i], Math.sin(a)); q.copy(mid).addScaledVector(d, rad * (1 + deep * h)); pos.push(q.x, q.y, q.z); d.addScaledVector(tangents[i], -slope).normalize(); nor.push(d.x, d.y, d.z); /* the grooves between the ribs lie in the shade */ col.push(k.r * f, k.g * f, k.b * f); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); cloth.push(g.toNonIndexed()); };
  // oxygen: from the mask to the block on the harness, from there to the wall
  { const p = on(-.37, -19, 20), u = up(p), x = new THREE.Vector3(0, 1, 0).cross(u).normalize(), y = u.clone().cross(x), a = (h: number, out = .022) => p.clone().addScaledVector(u, out).addScaledVector(y, h).toArray() as V3, turned = (c: number, h: number, ...r: [number, number][]) => tinted(lay(new THREE.LatheGeometry(r.map(([q, t]) => new THREE.Vector2(q, t)), 22).translate(0, h, .004), p, .018), c);
    /* the block with its plate and two screws, a cuff of rubber on each hose, a ring with a grip that locks it */
    metal.push(tinted(lay(box(.042, .052, .030, .008), p, .018), DARK), tinted(lay(box(.026, .030, .002, .0008).translate(0, 0, .0155), p, .018), METAL)); for (const s of [-1, 1]) metal.push(tinted(lay(new THREE.CylinderGeometry(.0022, .0022, .0015, 8).rotateX(Math.PI / 2).translate(0, s * .011, .017), p, .018), DARK));
    for (const s of [-1, 1]) { const t = (...r: [number, number][]) => (s > 0 ? r : r.map(([q, h]) => [q, -h] as [number, number]).reverse()); metal.push(turned(0x5a5d5e, 0, ...t([.0150, .024], [.0172, .025], [.0178, .027], [.0178, .032], [.0168, .034], [.0140, .034]))); cloth.push(turned(0x17181a, 0, ...t([.0160, .033], [.0166, .035], [.0166, .046], [.0152, .049], [.0152, .056], [.0140, .058], [.0120, .058]))); for (let i = 0; i < 14; i++) { const w = i / 14 * Math.PI * 2; metal.push(tinted(lay(new THREE.BoxGeometry(.0022, .0055, .0022).translate(0, 0, .0178).rotateY(w).translate(0, s * .0295, .004), p, .018), METAL)); } }
    top = [a(.100, .040), a(.074, .026), a(.052)];
    hose([a(-.050), a(-.085, .020), [p.x - .085, p.y - .165, p.z - .018], [(p.x - .09 + wall[0]) / 2, wall[1] + .035, wall[2] - .02], wall], .0125, .0062, HOSE);
    hose([[wall[0], wall[1] - .035, wall[2] - .05], [wall[0] + .05, wall[1] - .03, wall[2] - .07], [-.215, -.60, .0], [-.172, -.645, .02]], .0105, .009, SLEEVE, .07);
    for (const y of [0, -.035]) metal.push(tinted(new THREE.CylinderGeometry(.018, .020, .016, 20).rotateZ(Math.PI / 2).translate(wall[0] - .004, wall[1] + y, wall[2] + (y ? -.05 : 0)), METAL)); }
  return { top, cloth: mergeGeometries(cloth)!, metal: mergeGeometries(metal.map((g) => { g.deleteAttribute('uv'); return g; }))! };
}

const RIBS = 48, E = 4, R = 14, N = RIBS * E, RAD = .0125, DEEP = .11, CUTS = 48, SLACK = .128;
/** The oxygen hose between the mask and the block on the chest. The mask turns with the head, so the hose is bent anew when the pilot looks round; its slack hangs out in front of the chest. Length by judgement. */
export class Hose {
  mesh: THREE.Mesh; private at = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3()); private line = new THREE.CatmullRomCurve3(this.at); private was = new THREE.Quaternion(2, 0, 0, 0); private cut = Array.from({ length: CUTS + 1 }, () => new THREE.Vector3()); private far = new Float32Array(CUTS + 1);
  constructor(top: V3[], m: THREE.Material) {
    const n = (N + 1) * (R + 1), col = new Float32Array(n * 3), idx: number[] = [], k = new THREE.Color(HOSE); for (let i = 0; i <= N; i++) { const f = [.28, .95, 1.45, .95][i % E]; for (let j = 0; j <= R; j++) col.set([k.r * f, k.g * f, k.b * f], (i * (R + 1) + j) * 3); } for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); for (const q of ['position', 'normal']) g.setAttribute(q, new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; top.forEach((p, i) => this.at[3 + i].set(...p)); this.bend(new THREE.Quaternion());
  }
  /** `head`: how the head is turned in the seat; the eye is at zero. */
  bend(head: THREE.Quaternion) {
    if (Math.abs(head.dot(this.was)) > .99999) return; this.was.copy(head); const p = this.at; p[0].set(0, -.105, -.050).applyQuaternion(head); p[1].set(-.014, -.150, -.046).applyQuaternion(head); const d = p[1].distanceTo(p[3]); p[2].copy(p[1]).add(p[3]).multiplyScalar(.5).addScaledVector(OUT, Math.sqrt(Math.max(.0004, SLACK ** 2 - d * d / 4)) * .8);
    this.cut.forEach((q, i) => { this.line.getPoint(i / CUTS, q); this.far[i] = i ? this.far[i - 1] + q.distanceTo(this.cut[i - 1]) : 0; }); const g = this.mesh.geometry, pos = g.attributes.position.array as Float32Array, nor = g.attributes.normal.array as Float32Array, len = this.far[CUTS], step = len / RIBS; let c = 0, o = 0; A.set(1, 0, 0);
    for (let i = 0; i <= N; i++) { const s = i / N * len; while (c < CUTS - 1 && this.far[c + 1] < s) c++; const t = (s - this.far[c]) / (this.far[c + 1] - this.far[c]), a = this.cut[Math.max(0, c - 1)], b = this.cut[c], e = this.cut[c + 1], f = this.cut[Math.min(CUTS, c + 2)]; MID.lerpVectors(b, e, t); /* the way the hose runs, smooth over the joints */ T.subVectors(e, a).normalize(); B.subVectors(f, b).normalize(); T.lerp(B, t).normalize(); A.addScaledVector(T, -A.dot(T)).normalize(); B.crossVectors(T, A);
      const w = i * Math.PI * 2 / E, h = i ? RAD * (1 - DEEP * Math.cos(w)) : 0 /* closed towards the mask */, slope = RAD * DEEP * Math.sin(w) * Math.PI * 2 / step * .8, l = 1 / Math.sqrt(1 + slope * slope);
      for (let j = 0; j <= R; j++, o += 3) { const u = j / R * Math.PI * 2, x = Math.cos(u), y = Math.sin(u), nx = A.x * x + B.x * y, ny = A.y * x + B.y * y, nz = A.z * x + B.z * y; pos[o] = MID.x + nx * h; pos[o + 1] = MID.y + ny * h; pos[o + 2] = MID.z + nz * h; nor[o] = (nx - T.x * slope) * l; nor[o + 1] = (ny - T.y * slope) * l; nor[o + 2] = (nz - T.z * slope) * l; } }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), T = new THREE.Vector3(), MID = new THREE.Vector3(), OUT = new THREE.Vector3(-.55, -.15, -.82).normalize();
