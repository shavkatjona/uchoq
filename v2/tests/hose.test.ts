import { expect, test, vi } from 'vitest';
import * as THREE from 'three';

vi.stubGlobal('matchMedia', () => ({ matches: false })); vi.stubGlobal('navigator', { maxTouchPoints: 0 });
const { Hose } = await import('../src/jets/gear');

test('the oxygen hose keeps its end on the chest and follows the head without tearing', () => {
  const block: [number, number, number][] = [[-.09, -.27, -.09], [-.085, -.295, -.075], [-.083, -.316, -.070]], h = new Hose(block, new THREE.MeshBasicMaterial()), p = h.mesh.geometry.attributes.position, q = new THREE.Quaternion(), ring = (i: number) => { const m = new THREE.Vector3(); for (let j = 0; j < 14; j++) m.add(new THREE.Vector3().fromBufferAttribute(p, i * 15 + j)); return m.divideScalar(14); }, n = p.count / 15;
  let t = 0, k = 0; for (let yaw = -2.7; yaw <= 2.7; yaw += .3) for (let pitch = -1.4; pitch <= 1.2; pitch += .2) { q.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')); const a = performance.now(); h.bend(q); t += performance.now() - a; k++;
    expect(ring(n - 1).distanceTo(new THREE.Vector3(...block[2]))).toBeLessThan(.002); expect(ring(0).distanceTo(new THREE.Vector3(0, -.105, -.05).applyQuaternion(q))).toBeLessThan(.002);
    let last = ring(0); for (let i = 1; i < n; i++) { const c = ring(i); expect(c.distanceTo(last)).toBeLessThan(.006); last = c; } }
  console.log('ms per bend', (t / k).toFixed(3));
});
