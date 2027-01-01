import { expect, it, vi } from 'vitest';
import { SPECS } from '../src/jets/specs';
import { HANGAR, world } from '../src/world/field';

vi.stubGlobal('matchMedia', () => ({ matches: false })); vi.stubGlobal('navigator', { maxTouchPoints: 0 });
const { Walk } = await import('../src/walk');

// whoever walks into a jet's side at an angle comes along it and does not stop dead
for (const [bay, id] of (['f14', 'f35', 'f22'] as const).entries()) it(`slides along the ${id}`, () => {
  const a0 = HANGAR.u - HANGAR.bays[bay], nose = HANGAR.v - 9.5; let tried = 0;
  for (const side of [-1, 1]) for (const back of [2, 4, 7, 9]) for (const t of [-60, -30, 30, 60]) {
    const w = new Walk(SPECS[id], bay), p = world(a0 + side * 3.2, nose + back), to = world(a0 + side * (3.2 - Math.cos(t / 57.3)), nose + back + Math.sin(t / 57.3)); if (!w.test(p)) continue; tried++;
    w.pos.x = p.x; w.pos.z = p.z; w.yaw = Math.atan2(-(to.x - p.x), -(to.z - p.z)); for (let k = 0; k < 120; k++) w.update(1 / 30, 0, 1, false);
    expect(w.test(w.pos)).toBe(true); expect(Math.hypot(w.pos.x - p.x, w.pos.z - p.z), `${id} ${side} ${back} ${t}`).toBeGreaterThan(1.5);
  }
  expect(tried).toBeGreaterThan(12);
});
