import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, Raycaster, Sprite,
  SpriteMaterial, Vector2, Vector3, type CanvasTexture, type Texture,
} from 'three';
import { BAY, RAIL, type Arm } from '../sim/duel';

/** Length and radius in metres: the radar missile is 3.65 m by 18 cm, the heat missile 3 m by 13 cm. */
const SIZE = { radar: [3.65, 0.089], heat: [3.0, 0.064] } as const;

/** A missile as it hangs and flies, nose towards +z, its flame as the last child */
export function createArm(kind: Arm, halo: CanvasTexture) {
  const [long, r] = SIZE[kind], g = new Group(), front = long / 2;
  const body = new MeshStandardMaterial({ color: 0xb9bec2, roughness: 0.55, metalness: 0.15 }), dark = new MeshStandardMaterial({ color: 0x3a3e42, roughness: 0.6 });
  const nose: Vector2[] = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; nose.push(new Vector2(r * Math.sqrt(1 - t ** 1.7), t * r * (kind === 'radar' ? 5.2 : 1.6))); }
  const tip = nose[8].y, tube = new CylinderGeometry(r, r, long - tip, 16).rotateX(Math.PI / 2).translate(0, 0, -tip / 2);
  g.add(new Mesh(tube, body), new Mesh(new LatheGeometry(nose, 16).rotateX(Math.PI / 2).translate(0, 0, front - tip), kind === 'radar' ? body : dark));
  // Coloured bands tell a live motor, as on the real ones.
  const band = new MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7 }); g.add(new Mesh(new CylinderGeometry(r * 1.02, r * 1.02, 0.06, 16).rotateX(Math.PI / 2).translate(0, 0, -long * 0.12), band));
  const fins = (at: number, span: number, chord: number) => { for (const turn of [0, 1]) g.add(new Mesh(new BoxGeometry(span * 2, 0.012, chord).rotateZ(Math.PI / 4 + turn * Math.PI / 2).translate(0, 0, at), body)); };
  if (kind === 'radar') { fins(0.05, 0.24, 0.38); fins(-front + 0.2, 0.29, 0.3); } else { fins(front - 0.55, 0.17, 0.14); fins(-front + 0.18, 0.22, 0.26); }
  const flame = new Sprite(new SpriteMaterial({ map: halo, color: '#ffd9a0', blending: AdditiveBlending, depthWrite: false, transparent: true }));
  flame.position.z = -front - 0.6; flame.visible = false; g.add(flame);
  return g;
}

/**
 * The bays under the belly and the rails near the wing tips of the F-35A. The doors are cut from the belly's own shape, so that
 * nothing shows while they are shut.
 */
export function createArms(jet: Group, halo: CanvasTexture, sky: Texture) {
  const group = new Group(), rays = new Raycaster(), from = new Vector3(), UP = new Vector3(0, 1, 0), skins: Mesh[] = [];
  jet.updateMatrixWorld(true);
  jet.traverse((o) => { const m = o as Mesh; if (m.isMesh && m.visible && (m.material as MeshStandardMaterial).isMeshStandardMaterial && m.geometry.getAttribute('position').count > 500) skins.push(m); });
  const paint = new MeshStandardMaterial({ color: 0x59616a, roughness: 0.5, metalness: 0.3, envMap: sky, envMapIntensity: 0.6, side: DoubleSide });
  const inside = new MeshStandardMaterial({ color: 0xc9ccc8, roughness: 0.8, side: DoubleSide }), hole = new MeshStandardMaterial({ color: 0x15171a, roughness: 1, side: DoubleSide });
  const [bx, , bz] = BAY, W = 0.37, Z0 = bz - 2.05, Z1 = bz + 2.05, N = 10;
  /** Height of the belly at a place, measured from below */
  const belly = (x: number, z: number) => {
    rays.set(jet.localToWorld(from.set(x, -6, z)), UP.clone().transformDirection(jet.matrixWorld));
    const hit = rays.intersectObjects(skins, false)[0];
    return hit ? jet.worldToLocal(hit.point.clone()).y : -0.8;
  };
  const doors: { mesh: Group; turn: number; bay: number }[] = [], inner: Group[] = [], held: { kind: Arm; side: number; mesh: Group }[] = [];
  for (const [bay, side] of [-1, 1].entries()) {
    const room = new Group(); inner.push(room); group.add(room);
    const xs = [bx - W, bx, bx + W].map((x) => x * side), rows = xs.map((x) => Array.from({ length: N + 1 }, (_, i) => belly(x, Z0 + (Z1 - Z0) * i / N)));
    const sheet = (a: number, b: number, lift: number, home: Vector3) => {
      const at: number[] = [], index: number[] = [];
      for (let i = 0; i <= N; i++) for (const k of [a, b]) at.push(xs[k] - home.x, rows[k][i] + lift - home.y, Z0 + (Z1 - Z0) * i / N - home.z);
      for (let i = 0; i < N; i++) { const q = i * 2; index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setIndex(index); g.computeVertexNormals(); return g;
    };
    room.add(new Mesh(sheet(0, 1, -0.012, new Vector3()), hole), new Mesh(sheet(1, 2, -0.012, new Vector3()), hole));
    for (const [k, turn] of [[0, -1], [2, 1]] as const) {
      const hinge = new Vector3(xs[k], rows[k][N / 2], 0), door = new Group(); door.position.copy(hinge);
      door.add(new Mesh(sheet(k ? 1 : 0, k ? 2 : 1, -0.03, hinge), paint), new Mesh(sheet(k ? 1 : 0, k ? 2 : 1, -0.018, hinge), inside));
      room.add(door); doors.push({ mesh: door, turn: turn * side, bay });
    }
    const m = createArm('radar', halo); m.position.set(bx * side, rows[1][N / 2] - 0.1, bz); m.rotation.y = Math.PI; m.scale.setScalar(0.98); room.add(m); held.push({ kind: 'radar', side, mesh: m });
    // Pylon and rail under the wing, leaning outwards a little
    const post = new Mesh(new BoxGeometry(0.07, 0.3, 1.5), paint), rail = new Mesh(new BoxGeometry(0.1, 0.07, 2.3), paint), heat = createArm('heat', halo);
    post.position.set(RAIL[0] * side, RAIL[1] + 0.27, RAIL[2] + 0.25); rail.position.set(RAIL[0] * side, RAIL[1] + 0.1, RAIL[2]);
    heat.position.set(RAIL[0] * side, RAIL[1], RAIL[2]); heat.rotation.y = Math.PI; group.add(post, rail, heat);
    for (const o of [post, rail, heat]) { o.userData.y = o.position.y; (jet.userData.hung ??= []).push(o); } held.push({ kind: 'heat', side, mesh: heat });
  }
  group.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  jet.add(group);
  return {
    group,
    /** `bays`: how far each stands open. `left`: missiles still aboard. `leaving`: the side of one that hangs in its open bay. */
    update(bays: readonly number[], left: Record<Arm, number>, leaving: number) {
      inner.forEach((r, i) => { r.visible = bays[i] > 0.01; });
      for (const d of doors) { const k = bays[d.bay]; d.mesh.rotation.z = d.turn * 1.65 * k * k * (3 - 2 * k); }
      // The right one goes first where two are left.
      for (const h of held) h.mesh.visible = h.kind === 'radar' ? leaving === h.side || left.radar > 2 : left.heat === 2 || (left.heat === 1 && h.side === -1);
    },
  };
}
