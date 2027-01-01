import * as THREE from 'three';
import { expect, test } from 'vitest';
import { Chase } from '../src/chase';
const H = 1 / 60;
/** A jet at 200 m/s whose path bends by `rate` in the upright plane, or to the right. */
function fly(c: Chase, secs: number, s: { p: THREE.Vector3; g: number; h: number }, up: number, right: number, each: (v: THREE.Vector3) => void) { for (let t = 0; t < secs; t += H) { s.g += up * H; s.h += right * H; const v = new THREE.Vector3(Math.sin(s.h) * Math.cos(s.g), Math.sin(s.g), -Math.cos(s.h) * Math.cos(s.g)).multiplyScalar(200); s.p.addScaledVector(v, H); c.update(H, s.p, v, s.h, 24, 0, 0, () => -1e4); each(v); } }
test('a loop: never below the jet on the way up, and the eye moves without a jerk', () => {
  const c = new Chase(), s = { p: new THREE.Vector3(0, 1000, 0), g: 0, h: 0 }; fly(c, 2, s, 0, 0, () => 0); let old: THREE.Vector3 | null = null, past: THREE.Vector3 | null = null, jerk = 0, low = 9;
  fly(c, 2 * Math.PI / .3, s, .3, 0, () => { const r = c.at.clone().sub(s.p); if (Math.sin(s.g) > 0) low = Math.min(low, r.y); expect(Math.hypot(r.x, r.z)).toBeGreaterThan(12); const look = c.aim.clone().sub(c.at).normalize(); expect(Math.abs(look.y)).toBeLessThan(.8); if (old && past) jerk = Math.max(jerk, r.clone().sub(old).sub(past).length() / H / H); if (old) past = r.clone().sub(old); old = r; }); console.log('low', low, 'm, jerk', jerk, 'm/s2');
  expect(low).toBeGreaterThan(-1.8); expect(jerk).toBeLessThan(260);
});
test('weight: a pull lifts the jet in the picture, a turn takes it inside, and it comes back to the middle', () => {
  const c = new Chase(), s = { p: new THREE.Vector3(0, 1000, 0), g: 0, h: 0 }, cam = new THREE.PerspectiveCamera(52, 1.6, 1, 1e4); const see = () => { cam.position.copy(c.at); cam.lookAt(c.aim); cam.updateMatrixWorld(); return s.p.clone().project(cam); };
  fly(c, 2, s, 0, 0, () => 0); const mid = see(); expect(Math.abs(mid.x)).toBeLessThan(.01); fly(c, 1.2, s, .25, 0, () => 0); expect(see().y - mid.y).toBeGreaterThan(.08); fly(c, 2.4, s, 0, .25, () => 0); const a = see(); console.log(mid.y, a); expect(a.x).toBeGreaterThan(.03); expect(a.x).toBeLessThan(.5); fly(c, 4, s, 0, 0, () => 0); expect(Math.abs(see().x)).toBeLessThan(.01);
});
test('straight up: level behind, the jet in the picture', () => { const c = new Chase(), s = { p: new THREE.Vector3(0, 1000, 0), g: 0, h: 1 }; fly(c, 1, s, 0, 0, () => 0); fly(c, Math.PI / 2 / .4, s, .4, 0, () => 0); fly(c, 4, s, 0, 0, () => 0); const r = c.at.clone().sub(s.p); expect(r.y).toBeGreaterThan(0); expect(r.y).toBeLessThan(5); expect(Math.hypot(r.x, r.z)).toBeGreaterThan(20); });
