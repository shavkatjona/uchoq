import * as THREE from 'three';
import { clamp } from './maths';

/** The eye outside: level behind the jet on a long soft arm. It has weight of its own, so a pull lifts the jet in the picture, a turn carries it to the inside and the burner pushes it ahead.
    It follows where the jet goes over the ground, never its nose, and never sinks below it in a climb. */
export class Chase {
  at = new THREE.Vector3(); aim = new THREE.Vector3(); az = 0; private turn = 0; private off = new THREE.Vector3(); private go = new THREE.Vector3(); private was = new THREE.Vector3(); private tilt = 0; private fresh = true;
  reset() { this.fresh = true; }
  update(dt: number, pos: THREE.Vector3, vel: THREE.Vector3, heading: number, arm: number, yaw: number, pitch: number, floor: (x: number, z: number) => number) {
    const sp = vel.length(), flat = Math.hypot(vel.x, vel.z); let want = sp < 12 ? heading : flat > sp * .3 ? Math.atan2(vel.x, -vel.z) : this.az; const climb = sp > 12 ? vel.y / sp : 0;
    if (this.fresh) { this.fresh = false; if (flat <= sp * .3) want = heading; this.az = want; this.turn = 0; this.off.set(0, 0, 0); this.go.set(0, 0, 0); this.was.copy(vel); this.tilt = climb; }
    const n = Math.max(1, Math.ceil(dt / .012)), h = dt / n, a = X.copy(vel).sub(this.was).divideScalar(Math.max(dt, 1e-4)); if (dt > 0) this.was.copy(vel); else a.set(0, 0, 0); if (a.length() > 110) a.setLength(110);
    for (let i = 0; i < n && h > 0; i++) {
      const e = Math.atan2(Math.sin(want - this.az), Math.cos(want - this.az)); this.turn = clamp(this.turn + (clamp(e, -.7, .7) * 9 - this.turn * 6) * h, -1.7, 1.7); this.az += this.turn * h;
      this.go.addScaledVector(a, h).addScaledVector(this.off, -10.2 * h).addScaledVector(this.go, -6.4 * h); this.off.addScaledVector(this.go, h); this.tilt += (climb - this.tilt) * (1 - Math.exp(-h * 2));
    }
    // how far the jet has got away from the middle of the picture, held within a few metres
    const shown = Y.copy(this.off).multiplyScalar(1 / (1 + this.off.length() / (arm * .15))), mid = Z.copy(pos).sub(shown), q = this.az - yaw, up = clamp(.17 - (this.tilt > 0 ? .09 : .42) * this.tilt + Math.sin(pitch * .8) * 1.0, -.95, .95), back = arm * Math.cos(Math.min(1.35, Math.abs(pitch * .8)));
    this.at.set(mid.x - Math.sin(q) * back, mid.y + arm * up, mid.z + Math.cos(q) * back); this.at.y = Math.max(this.at.y, floor(this.at.x, this.at.z) + 1.2);
    this.aim.set(mid.x + Math.sin(q) * 8, mid.y + arm * .02, mid.z - Math.cos(q) * 8);
  }
}
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
