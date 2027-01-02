import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3, Vector4 } from 'three';
import { mirrored, mirrors } from '../src/world/mirror';

const eye = new PerspectiveCamera(60, 0.55, 3, 90000), below = new PerspectiveCamera();
eye.setViewOffset(390, 844, 0, 90, 390, 700); eye.position.set(20, 4, 60); eye.lookAt(3, 1, 0); eye.updateProjectionMatrix(); eye.updateMatrixWorld();
mirrored(eye, below);

it('shows each thing where the wet ground would mirror it, turned from left to right', () => {
  for (const [x, y, z] of [[3, 2, 0], [-6, 5, -30], [12, 0.5, 20], [0, 18, -200]]) {
    const real = new Vector3(x, -y, z).project(eye), seen = new Vector4(x, y, z, 1).applyMatrix4(below.matrixWorldInverse).applyMatrix4(below.projectionMatrix);
    expect(-seen.x / seen.w).toBeCloseTo(real.x, 5); expect(seen.y / seen.w).toBeCloseTo(real.y, 5);
    expect(Math.abs(seen.z / seen.w)).toBeLessThan(1);
  }
});
it('leaves out what lies below the ground', () => {
  for (const [x, y, z] of [[3, -0.2, 0], [0, -2, -40]]) { const p = new Vector4(x, y, z, 1).applyMatrix4(below.matrixWorldInverse).applyMatrix4(below.projectionMatrix); expect(p.z).toBeLessThan(-p.w); }
});
it('works only low over the wet airfield', () => {
  expect(mirrors(233, 2, 830, 1)).toBe(true); expect(mirrors(0, 20, 1500, 1)).toBe(true);
  expect(mirrors(233, 2, 830, 0)).toBe(false); expect(mirrors(0, 60, 0, 1)).toBe(false); expect(mirrors(4000, 10, 0, 1)).toBe(false);
});
