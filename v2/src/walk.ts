import * as THREE from 'three';
import { canvas, clamp } from './util';
import { field, HANGAR, world } from './world/field';
import { BLOCKS } from './world/things';
import type { Spec } from './jets/specs';

const EYE = 1.72, W = 39.3, F = HANGAR.v - 16, K = HANGAR.v + 16;
/** Half the body's width behind the nose cone, the main leg's place, where the tail ends: F-14, F-35, F-22 as they stand in the bays. */
const JETS = [[2.5, 2.5, 11.6, 17.4], [2.1, 1.98, 9.35, 14.2], [2.3, 1.62, 11.35, 16.5]];
/** The pilot on foot: from the squadron's door to the ladder, in the frame of the field (u east-ish, v north-ish). */
export class Walk {
  pos = new THREE.Vector3(); yaw = 0; pitch = -.04; v = new THREE.Vector2(); private beat = 0; private side = 1; onStep = () => {}; moved = 0;
  constructor(public spec: Spec, public bay: number) { const p = world(-838, 348); this.pos.set(p.x, EYE, p.z); this.look(world(HANGAR.u - HANGAR.bays[bay], HANGAR.v - 6, 2.4)); }
  look(p: THREE.Vector3) { const d = p.clone().sub(this.pos); this.yaw = Math.atan2(-d.x, -d.z); this.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); }
  /** Says where carts and boxes stand, in the hangar's frame. */ blocked: (a: number, along: number) => boolean = () => false;
  /** Keeps clear of walls and jets. */
  test(p: { x: number; z: number }) { const [u, v] = field(p); return this.free(u, v); }
  private free(u: number, v: number) {
    const a = u - HANGAR.u, r = .35; if (Math.abs(Math.abs(a) - W) < .5 + r && v > F - r && v < K + r) return false; for (const x of [-13, 13]) if (Math.abs(a - x) < .3 + r && v > F + 3 - r && v < K - 3 + r) return false; for (const x of [-39, -13, 13, 39]) for (const y of [F, K]) if (Math.hypot(a - x, v - y) < .5 + r) return false;
    for (const [i, b] of HANGAR.bays.entries()) { // z: metres behind the nose; the belly hangs lower than a head, the wings do not
      const side = Math.abs(a + b), along = v - HANGAR.v, z = along + 9.5, [body, gear, at, end] = JETS[i]; if (z > -.2 && z < end && side < (z < 5.4 ? 1.1 : body) + r) return false; if (Math.hypot(side - gear, z - at) < .4 + r) return false;
    }
    if (this.blocked(a, v - HANGAR.v)) return false;
    if (u > -824 && v > 412 || u > -852 && u < -823 && v > 372.5 || u < -945 && v > 366.5 || Math.hypot(u + 819, v - 361) < .9) return false; // squadron, store, workshop, lamp mast
    for (const [a, b, c] of BLOCKS) if (Math.hypot(u - a, v - b) < c + r) return false;
    return u > -985 && u < -770 && v > 332 && v < 432;
  }
  update(dt: number, x: number, y: number, run: boolean) {
    const sp = run ? 4.6 : 2.6, l = Math.max(1, Math.hypot(x, y)); this.v.lerp(new THREE.Vector2(x / l * sp, y / l * sp), 1 - Math.exp(-dt * 9)); const s = Math.sin(this.yaw), c = Math.cos(this.yaw), dx = (this.v.x * c - this.v.y * s) * dt, dz = (-this.v.x * s - this.v.y * c) * dt;
    const go = (ax: number, az: number) => { const p = { x: this.pos.x + ax, z: this.pos.z + az }, [u, v] = field(p); if (!this.free(u, v)) return false; this.pos.x = p.x; this.pos.z = p.z; return true; }; if (!go(dx, dz) && !go(dx, 0)) go(0, dz);
    const sp2 = this.v.length(); this.moved += sp2 * dt; this.beat += sp2 * dt / .78; if (this.beat > 1) { this.beat -= 1; this.side *= -1; this.onStep(); } const a = Math.min(1, sp2 / 2); this.pos.y = EYE + Math.sin(this.beat * Math.PI) * .035 * a; this.sway = Math.sin(this.beat * Math.PI) * .012 * this.side * a;
  }
  sway = 0;
}
/** Ladder, and the red ribbons that hang on a parked jet. All in the jet's own metres. */
export class Parked {
  ladder = new THREE.Group(); tags: { m: THREE.Mesh; at: THREE.Vector3; name: string; off: boolean }[] = []; foot: THREE.Vector3; top: THREE.Vector3;
  constructor(public s: Spec, root: THREE.Object3D) {
    const y = s.ground, e = s.eye, top = e[1] - .42, x0 = -2.15, x1 = s.id === 'f14' ? -.86 : -1.12, z = e[2] + .1, yellow = new THREE.MeshStandardMaterial({ color: 0xd9a310, roughness: .5, metalness: .1 }), steel = new THREE.MeshStandardMaterial({ color: 0x8d9496, roughness: .4, metalness: .7 }); this.foot = new THREE.Vector3(x0 - .55, y, z); this.top = new THREE.Vector3(x1 - .25, top + 1.25, z);
    const bar = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => { const d = b.clone().sub(a), g = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), m); g.position.copy(a).add(b).multiplyScalar(.5); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.castShadow = true; this.ladder.add(g); }; const P = (t: number, dz: number) => new THREE.Vector3(x0 + (x1 - x0) * t, y + (top - y) * t, z + dz);
    for (const q of [-.21, .21]) { bar(P(0, q), P(1, q), .022, yellow); bar(P(1, q), P(1, q).add(new THREE.Vector3(.2, .05, 0)), .02, yellow); bar(P(0, q), P(.06, q), .032, steel); bar(P(1, q), P(1, q).add(new THREE.Vector3(-.03, .55, 0)), .016, yellow); } const n = Math.round((top - y) / .3); for (let i = 1; i <= n; i++) bar(P(i / (n + .4), -.21), P(i / (n + .4), .21), .016, steel); root.add(this.ladder);
    const [c, d] = canvas(64, 384); d.fillStyle = '#c8160f'; d.fillRect(0, 0, 64, 384); d.fillStyle = '#fff'; d.translate(32, 192); d.rotate(Math.PI / 2); d.font = '700 30px "Saira Condensed", Arial'; d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillText('REMOVE BEFORE FLIGHT', 0, 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const m = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .9 }); for (const [name, x, yy, zz] of [['Burun shassisi', .16, y + 1.02, s.nose[0] - .12], ['Chap shassi', -s.main[0] - .12, y + 1.05, s.main[1] - .2], ['O‘ng shassi', s.main[0] + .12, y + 1.05, s.main[1] - .2]] as const) { const g = new THREE.PlaneGeometry(.085, .52, 2, 8).translate(0, -.26, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getY(i) * 9) * .018); g.computeVertexNormals(); const q = new THREE.Mesh(g, m); q.castShadow = true; q.position.set(x, yy, zz); q.rotation.y = x < 0 ? -.9 : .6; root.add(q); this.tags.push({ m: q, at: q.position.clone(), name, off: false }); }
  }
  update(t: number) { for (const [i, g] of this.tags.entries()) if (!g.off) g.m.rotation.x = Math.sin(t * 1.7 + i) * .07; }
  show(on: boolean) { this.ladder.visible = on; for (const g of this.tags) g.m.visible = on && !g.off; }
  reset() { for (const g of this.tags) g.off = false; this.show(true); }
}
/** From the ground over the ladder into the seat. 0 to 1. */
export function climb(k: number, from: THREE.Vector3, foot: THREE.Vector3, top: THREE.Vector3, seat: THREE.Vector3) {
  const p = [from, foot.clone().setY(from.y), foot.clone().lerp(top, .5).setY((from.y + top.y) / 2), top, top.clone().lerp(seat, .55).setY(Math.max(top.y, seat.y) + .18), seat], c = new THREE.CatmullRomCurve3(p, false, 'centripetal'); return c.getPoint(clamp(k));
}
