import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type V3 = [number, number, number];
/** Place on a leg: `s` metres along it from the knee (up the thigh is below zero, down the shin above), `A` degrees round it from the top, outwards. */
export interface Leg { at: (s: number, A: number) => { p: THREE.Vector3; way: THREE.Vector3 }; find: (p: V3) => { s: number; A: number }; thigh: number; shin: number }
/** The knee stays free: half length along the leg and half width round it. */
const HOLE = [.082, 78] as const;
export const free = (s: number, A: number) => (s / HOLE[0]) ** 2 + (A / HOLE[1]) ** 2;

export function leg(side: number, hip: V3, knee: V3, foot: V3): Leg {
  const H = new THREE.Vector3(hip[0] * side, hip[1], hip[2]), K = new THREE.Vector3(knee[0] * side, knee[1], knee[2]), F = new THREE.Vector3(foot[0] * side, foot[1], foot[2]), frame = (a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a), l = d.length(); d.divideScalar(l); const u = new THREE.Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize(), o = u.clone().cross(d).normalize(); if (o.x * side < 0) o.negate(); return { d, l, u, o }; }, T = frame(H, K), S = frame(K, F), M = { d: new THREE.Vector3(), u: new THREE.Vector3(), o: new THREE.Vector3() };
  /* near the knee the two frames flow into each other, or what runs over it would break */ const mixed = (s: number) => { const k = THREE.MathUtils.smoothstep(s, -.09, .09); M.u.lerpVectors(T.u, S.u, k).normalize(); M.o.lerpVectors(T.o, S.o, k).normalize(); return M; };
  return { thigh: T.l, shin: S.l, at: (s, A) => { const m = mixed(s), a = A * Math.PI / 180, out = m.u.clone().multiplyScalar(Math.cos(a)).addScaledVector(m.o, Math.sin(a)), c = K.clone().addScaledVector(s < 0 ? T.d : S.d, s); return { p: c.addScaledVector(out, .16), way: out.negate() }; },
    find: (q) => { const p = new THREE.Vector3(...q).sub(K), a = p.dot(T.d), b = p.dot(S.d), s = b > 0 && b > -a ? b : Math.min(0, a), m = mixed(s), r = p.addScaledVector(s < 0 ? T.d : S.d, -s); return { s, A: Math.atan2(r.dot(m.o), r.dot(m.u)) * 180 / Math.PI }; } };
}

const CLOTH = 0x404334, EDGE = 0x2a2c22, TAPE = 0x2b2d25, TEETH = 0x6a6b64, LACE = 0x6d7059, GUSSET = 0x24261e, HIDE = 0x322f28;
/** Needle and thread: pieces of cloth, cords and rows of stitches that lie on a skin. `at` gives the place to start from and the way to the skin for a place along and round, `R` is about how thick the body is there. */
export function tailor(skin: (x: number, y: number, z: number) => number, L: Pick<Leg, 'at'>, R: number, all: THREE.BufferGeometry[]) {
  const keep = (g: THREE.BufferGeometry) => { g.deleteAttribute('uv'); all.push(g.index ? g.toNonIndexed() : g); };
  const on = (s: number, A: number, lift: number) => { const { p, way } = L.at(s, A); for (let i = 0; i < 40; i++) { const d = skin(p.x, p.y, p.z) - lift; if (d < .0002) break; p.addScaledVector(way, Math.max(.0004, d * .85)); } return p; };
  /** A piece of cloth lying on the leg, its rim turned down; `w` is the half width in metres at each place along the way. */
  const piece = (path: (t: number) => [number, number], w: number, c: number, lift: number, n: number, m = 2, closed = false) => {
    const pos: number[] = [], col: number[] = [], idx: number[] = [], k = new THREE.Color(), row = m + 3; for (let i = 0; i <= n; i++) { const t = i / n, [s, A] = path(t), [s1, A1] = path(t + .01), [s0, A0] = path(t - .01), ds = s1 - s0, da = (A1 - A0) * Math.PI / 180 * R, l = Math.hypot(ds, da) || 1, end = !closed && (i === 0 || i === n); for (let j = 0; j < row; j++) { const rim = j === 0 || j === row - 1, f = THREE.MathUtils.clamp((j - 1) / m, 0, 1) * 2 - 1, p = on(s - da / l * f * w, A + ds / l * f * w / R * 180 / Math.PI, rim || end ? -.003 : lift); pos.push(p.x, p.y, p.z); k.set(c).multiplyScalar(rim ? .55 : 1); col.push(k.r, k.g, k.b); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < row - 1; j++) { const a = i * row + j; idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    /* the right way out, whichever leg it is */ const P = g.attributes.position, N = g.attributes.normal, q = (row >> 1) + row * (n >> 1), v = new THREE.Vector3().fromBufferAttribute(P, q), u = new THREE.Vector3().fromBufferAttribute(N, q), e = .006; if (skin(v.x + u.x * e, v.y + u.y * e, v.z + u.z * e) < skin(v.x, v.y, v.z)) { for (let i = 0; i < idx.length; i += 3) { const z = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = z; } g.setIndex(idx); g.computeVertexNormals(); } keep(g);
  };
  /** A cord or a row of stitches: two colours in turn. */
  const cord = (v: THREE.Vector3[], r: number, a: number, b: number, per: number, closed = false) => { const c = new THREE.CatmullRomCurve3(v, closed), n = Math.max(4, Math.round(c.getLength() / per)), t = new THREE.TubeGeometry(c, n, r, 3, closed), A = new THREE.Color(a), B = new THREE.Color(b), q = new Float32Array((n + 1) * 12); for (let i = 0; i <= n; i++) for (let j = 0; j < 4; j++) { const k = i % 2 ? A : B; q.set([k.r, k.g, k.b], (i * 4 + j) * 3); } t.setAttribute('color', new THREE.BufferAttribute(q, 3)); keep(t); };
  const along = (path: (t: number) => [number, number], lift: number, n: number, closed = false) => Array.from({ length: closed ? n : n + 1 }, (_, i) => on(...path(i / n), lift));
  const sheet = (a: number, b: number, A0: number, A1: number, c: number, lift: number, n = 8, m = 6) => { const mid = (A0 + A1) / 2, w = (A1 - A0) / 2 * Math.PI / 180 * R; piece((t) => [a + (b - a) * t, mid], w, c, lift, n, m); const e = (t: number): [number, number] => { const q = t * 4 % 4, i = Math.floor(q), f = q - i, x = a + (b - a) * .06, y = b - (b - a) * .06, p = A0 + 3, r = A1 - 3; return i === 0 ? [x + (y - x) * f, p] : i === 1 ? [y, p + (r - p) * f] : i === 2 ? [y - (y - x) * f, r] : [x, r - (r - p) * f]; }; cord(along(e, lift + .0006, 32, true), .0008, EDGE, LACE, .0036, true); };
  /** Anything with a shape of its own, in one colour. */
  const solid = (g: THREE.BufferGeometry, c: number) => { const n = g.attributes.position.count, K = new THREE.Color(c); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [K.r, K.g, K.b][i % 3]), 3)); keep(g); };
  /** A zip: tape, teeth, and its slider `f` of the way along. */
  const zip = (a: number, b: number, A: number, f: number, n: number) => { const way = (t: number): [number, number] => [a + (b - a) * t, A]; piece(way, .0125, TAPE, .0030, n); cord(along(way, .0042, n), .0013, TEETH, 0x34352f, .0024); const g = new THREE.BoxGeometry(.0065, .0035, .016), p = on(a + (b - a) * f, A, .007), q = on(a + (b - a) * (f - .05), A, .007), o = new THREE.Object3D(); o.position.copy(p); o.up.copy(L.at(a + (b - a) * f, A).way.negate()); o.lookAt(q); o.updateMatrix(); solid(g.applyMatrix4(o.matrix), TEETH); };
  return { on, piece, cord, along, sheet, solid, zip };
}
/**
 * The trousers that press on the legs in a hard turn, worn over the suit: cut away at the knees, with a zip down the inside of each leg, cords to fit them on the thighs and calves, a pocket on each thigh and one
 * with leather edges on each shin. What there is follows the descriptions of the CSU-13B/P (switlik.com) and CSU-15/P (navyaviation.tpub.com/14218); where each piece sits is a judgement.
 */
export function gsuit(skin: (x: number, y: number, z: number) => number, legs: Leg[]): THREE.BufferGeometry {
  const all: THREE.BufferGeometry[] = [];
  for (const L of legs) { const { on, piece, cord, along, sheet, zip } = tailor(skin, L, .085, all);
    // the edge round the knee
    const ring = (k: number) => (t: number): [number, number] => [HOLE[0] * k * Math.cos(t * 2 * Math.PI), HOLE[1] * k * Math.sin(t * 2 * Math.PI)]; piece(ring(1.02), .0085, EDGE, .0040, 40, 2, true); cord(along(ring(1.10), .0042, 40, true), .0009, EDGE, LACE, .003, true);
    // the zip: tape, teeth, slider
    zip(-L.thigh * .90, -HOLE[0] * .80, -62, .94, 18); zip(HOLE[0] * .80, L.shin * .80, -58, .94, 18);
    // the cords that fit it to the leg, over a strip that gives
    for (const [a, b, A, n] of [[-L.thigh * .80, -L.thigh * .36, 33, 9], [L.shin * .30, L.shin * .70, 50, 7]]) { const way = (d: number) => (t: number): [number, number] => [a + (b - a) * t, A + d]; piece(way(0), .0165, GUSSET, .0022, 14); for (const d of [-13, 13]) { piece(way(d), .0065, CLOTH, .0040, 14); } const v: THREE.Vector3[] = []; for (let i = 0; i <= n * 2; i++) v.push(on(a + (b - a) * (.04 + .92 * i / (n * 2)), A + (i % 2 ? 11 : -11), .0054)); cord(v, .0011, LACE, 0x56594a, .004); const w: THREE.Vector3[] = []; for (let i = 0; i <= n * 2; i++) w.push(on(a + (b - a) * (.04 + .92 * i / (n * 2)), A + (i % 2 ? -11 : 11), .0058)); cord(w, .0011, LACE, 0x56594a, .004); }
    // pockets: on the thigh with a flap, on the shin with leather round the mouth
    sheet(-L.thigh * .62, -L.thigh * .24, 60, 112, CLOTH, .0060); sheet(-L.thigh * .64, -L.thigh * .52, 58, 114, 0x454838, .0095); sheet(L.shin * .30, L.shin * .68, -36, 14, CLOTH, .0050); sheet(L.shin * .28, L.shin * .345, -38, 16, HIDE, .0080);
  }
  return mergeGeometries(all)!;
}

/** The chest as the pilot looks down on it: height in metres, over the top of the shoulders once it has passed them, and degrees from straight ahead. */
const TOP = -.34, chest: Pick<Leg, 'at'> = { at: (y, a) => { const A = a * Math.PI / 180, T = Math.max(0, y - TOP) / .15, way = new THREE.Vector3(-Math.sin(A) * Math.cos(T), -Math.sin(T), Math.cos(A) * Math.cos(T)).normalize(); return { p: new THREE.Vector3(.155 * Math.sin(A) * Math.sin(T), Math.min(y, TOP), .128).addScaledVector(way, -.30), way }; } };
/** The vest under the straps: two fronts with a sewn edge, a zip between them, rows of webbing to hang things on, a pocket with the radio and its aerial, a lamp. After survival vests in general; cut and places by judgement. */
export function vest(skin: (x: number, y: number, z: number) => number, middle = false): THREE.BufferGeometry {
  const all: THREE.BufferGeometry[] = [], { on, piece, cord, sheet, solid, zip } = tailor(skin, chest, .155, all), FRONT = 0x35382b, WEBBING = 0x3e4134; zip(-.545, -.110, 0, .72, 22);
  for (const s of [-1, 1]) { const A = (a: number, b: number) => s < 0 ? [-b, -a] as const : [a, b] as const;
    sheet(-.560, -.108, ...A(4.2, 76), FRONT, .0043, 22, 14); for (const y of [-.505, -.470, -.330, -.290, -.250, -.210]) { const [a, b] = A(10, y < -.4 ? 25 : 27); piece((t) => [y, a + (b - a) * t], .0115, WEBBING, .0060, 6, 2); for (const q of [.06, .5, .94]) cord([on(y - .0100, a + (b - a) * q, .0067), on(y, a + (b - a) * q, .0071), on(y + .0100, a + (b - a) * q, .0067)], .0010, 0x2a2c22, 0x5a5c4a, .003); } }
  const put = (g: THREE.BufferGeometry, y: number, a: number, lift: number, c: number, turn = 0) => { const o = new THREE.Object3D(), w = chest.at(y, a).way, p = on(y, a, lift); o.position.copy(p); o.up.set(0, 1, 0); o.lookAt(p.clone().sub(w)); o.rotateZ(turn); o.updateMatrix(); solid(g.applyMatrix4(o.matrix), c); };
  /* radio on the left */ put(new RoundedBoxGeometry(.050, .078, .026, 2, .006), -.338, -60, .013, FRONT); put(new RoundedBoxGeometry(.054, .024, .030, 2, .005), -.307, -60, .014, 0x3d4032); put(new THREE.CylinderGeometry(.0042, .0050, .060, 10).translate(.013, .060, 0), -.338, -60, .014, 0x14150f); put(new THREE.CylinderGeometry(.0062, .0062, .010, 14).translate(-.012, .046, 0), -.338, -60, .014, 0x1b1c17);
  /* lamp on the right, its head bent forward; where the stick is in the middle that arm lies against the chest, so there it hangs under the radio */ const LAMP = middle ? [-.440, -50] : [-.345, 58]; put(new THREE.CylinderGeometry(.0105, .0105, .070, 18), LAMP[0], LAMP[1], .015, 0x3a3e2b); put(new THREE.CylinderGeometry(.0132, .0112, .030, 20).rotateX(Math.PI / 2).translate(0, .044, .003), LAMP[0], LAMP[1], .015, 0x262920); put(new THREE.CylinderGeometry(.0108, .0108, .002, 20).rotateX(Math.PI / 2).translate(0, .044, .0182), LAMP[0], LAMP[1], .015, 0x9aa09a); put(new RoundedBoxGeometry(.006, .012, .005, 1, .0015).translate(0, .014, .014), LAMP[0], LAMP[1], .015, 0x17180f); piece((t) => [LAMP[0] - .007, LAMP[1] - 8 + 16 * t], .009, WEBBING, .029, 6, 2);
  return mergeGeometries(all.map((g) => { g.deleteAttribute('uv'); return g; }))!;
}

/** What is sewn onto the shoulder end of a sleeve, whose skin is given with the shoulder at z = .305: the seam where it is set in and one that runs over it. Places by judgement. */
export function shoulder(skin: (x: number, y: number, z: number) => number, side: number): THREE.BufferGeometry {
  const all: THREE.BufferGeometry[] = [], /* metres from the end of the sleeve towards the front, degrees outwards */ at = (s: number, A: number) => { const a = s / .085, b = A * Math.PI / 180, d = new THREE.Vector3(Math.sin(b) * side, Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b)); return { p: new THREE.Vector3(0, 0, .305).addScaledVector(d, .14), way: d.negate() }; }, { on, cord } = tailor(skin, { at }, .085, all);
  const ring = (k: number, lift: number) => Array.from({ length: 36 }, (_, i) => { const a = i / 36 * Math.PI * 2, d = new THREE.Vector3(Math.cos(a) * Math.sin(k), Math.sin(a) * Math.sin(k), Math.cos(k)), p = new THREE.Vector3(0, 0, .305).addScaledVector(d, .14); for (let i = 0; i < 40; i++) { const q = skin(p.x, p.y, p.z) - lift; if (q < .0002) break; p.addScaledVector(d, -Math.max(.0004, q * .85)); } return p; });
  cord(ring(1.16, .0006), .0016, 0x3a3c2e, 0x42442f, .006, true); for (const k of [1.09, 1.03]) cord(ring(k, .0008), .0007, 0x3c3e2f, 0x6d7059, .0034, true);
  for (const s of [-.034, -.0385]) cord(Array.from({ length: 13 }, (_, i) => on(s, -58 + i * 9.5, .0008)), .0007, 0x3c3e2f, 0x6d7059, .0034);
  return mergeGeometries(all)!;
}
/** The tabs on top of both shoulders with four small stars, a captain's. They lie on the round end of the sleeve, which turns under them when the arm moves, so they stay on top in every jet. `c` is the right shoulder. */
export function tabs(c: V3, r: number): THREE.BufferGeometry {
  const all: THREE.BufferGeometry[] = []; for (const side of [-1, 1]) { const m = new THREE.Vector3(c[0] * side, c[1], c[2]), at = (s: number, A: number) => { const a = s / r, b = A * Math.PI / 180, d = new THREE.Vector3(Math.sin(b) * side, Math.cos(a) * Math.cos(b), -Math.sin(a) * Math.cos(b)); return { p: m.clone().addScaledVector(d, r + .03), way: d.negate() }; }, { on, sheet, solid } = tailor((x, y, z) => Math.hypot(x - m.x, y - m.y, z - m.z) - r, { at }, r, all);
    const A = [-20, 40] as const; sheet(-.021, .021, ...A, 0x30332a, .0034, 8, 10);
    const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? .0019 : .0046, a = i * Math.PI / 5; return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r); })); for (let i = 0; i < 4; i++) { const a = -8 + i * 12, w = at(0, a).way, p = on(0, a, .0040), o = new THREE.Object3D(); o.position.copy(p); o.up.set(side, 0, 0); o.lookAt(p.clone().sub(w)); o.updateMatrix(); solid(new THREE.ExtrudeGeometry(star, { depth: .0008, bevelEnabled: false }).applyMatrix4(o.matrix), 0x8f7f48); } }
  return mergeGeometries(all)!;
}
