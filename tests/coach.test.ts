import { expect, test } from 'vitest';
import { Flight } from '../src/sim/flight';
import { hint } from '../src/ui/coach';
import { PLANES } from '../src/planes';

test('upside down near the ground the way out is to roll level, not to pull', () => {
  for (const [bank, way] of [[2.8, 'chapga'], [-2.8, "o'ngga"]] as const) {
    const f = Object.create(new Flight(), { pullUp: { value: true }, heightAboveGround: { value: 300 }, attitude: { value: () => ({ pitch: -0.3, bank, heading: 0 }) } });
    const said = hint(f, PLANES.f35, 'learn', 20);
    expect(said).toContain(way); expect(said).not.toContain('pastga');
  }
});

test('after a stall it says to wait for speed, then to pull up, until the jet flies level again', () => {
  for (const id of ['f16', 'f35', 'f18', 'f22'] as const) {
    const f = new Flight(), said: string[] = []; f.spec = PLANES[id].flight; f.startInAir(5000, 200, 0.1);
    for (let t = 0; t < 70 && !f.crash; t += 1 / 60) {
      const text = hint(f, PLANES[id], 'free', 30 + t); if (text !== said.at(-1)) said.push(text);
      // Pulls until it stalls, and from then on does only what is said
      const c = f.controls, fell = said.some((s) => s.startsWith('Low speed'));
      c.pitch = !fell ? (f.attitude().pitch < 1.2 && t < 12 ? 1 : 0) : text.includes('pull up') ? 0.5 : 0; c.roll = text.includes('stick left') ? -0.4 : text.includes('stick right') ? 0.4 : 0; c.throttle = 0.1;
      f.update(1 / 60);
    }
    expect(said.some((s) => s.includes('pull up gently'))).toBe(true); expect(f.crash).toBeNull(); expect(f.vel.y).toBeGreaterThan(-25); expect(said.length).toBeLessThan(16);
  }
});

test('straight down it only says to pull, whatever the bank', () => {
  const f = new Flight(); f.startInAir(5000, 120); f.fell = 3; f.indicated = 120; f.vel.set(0, -118, -20);
  for (const bank of [1.2, -1.2]) { const g = Object.create(f, { attitude: { value: () => ({ pitch: -1.4, bank, heading: 0 }) }, stalling: { value: false }, pullUp: { value: false } }); expect(hint(g, PLANES.f22, 'free', 30)).toContain('pull up gently'); }
});

test('a newcomer left on his back in free flight is told how to come level, and it works', () => {
  for (const id of ['f16', 'f35', 'f18', 'f22'] as const) for (const side of [-1, 1]) {
    const f = new Flight(), said: string[] = []; f.spec = PLANES[id].flight; f.startInAir(3000, 230, 0.75);
    for (let t = 0; t < 25; t += 1 / 60) {
      const text = hint(f, PLANES[id], side > 0 ? 'free' : 'takeoff', t + 1), c = f.controls; if (text !== said.at(-1)) said.push(text);
      // Rolls over, lets go and waits, then does what is said for as long as it is said
      c.roll = t < 1.1 ? side : t < 4 ? 0 : text.includes('stick left') ? -0.14 : text.includes('stick right') ? 0.14 : 0; f.update(1 / 60);
    }
    if (side > 0) expect(said[0]).toContain('bank'); expect(said.some((s) => /upside down|on your side/.test(s))).toBe(true); expect(Math.abs(f.attitude().bank)).toBeLessThan(1.2);
  }
});
