import { afterAll, expect, test } from 'vitest';
import { Flight } from '../src/sim/flight';
import { PLANES } from '../src/planes';
import { hint } from '../src/ui/coach';

const old = Math.random, seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
afterAll(() => { Math.random = old; });

const offs: number[] = [];

/** Somebody who has never flown: reads the words, acts half a second later, does nothing else but hold the wings level. */
function land(id: keyof typeof PLANES, far: number, run: number) {
  Math.random = seeded(run * 7919 + 13);
  const f = new Flight(), late: string[] = []; f.spec = PLANES[id].flight; f.setWind(2 + (run % 4) * 1.5, (run * 1.7) % 6.28); f.startOnFinal(far);
  const c = f.controls; let text = '';
  for (let i = 0; i < 400 * 60; i++) {
    if (i % 6 === 0) { late.push(hint(f, PLANES[id], 'landing', i / 60)); text = late.length > 6 ? late.shift()! : ''; }
    const { bank, pitch } = f.attitude(), little = text.includes('a little');
    let x = /stick left|turn left|Turn left|back left/.test(text) ? -0.3 : /stick right|turn right|Turn right|back right/.test(text) ? 0.3 : 0;
    if (x && Math.abs(bank) > (little ? 0.25 : 0.6) && Math.sign(bank) === Math.sign(x)) x = 0; else if (!x && Math.abs(bank) > 0.05) x = -Math.sign(bank) * Math.min(0.3, Math.abs(bank));
    const to = text.includes('Flaps') ? null : /(\d+)%/.exec(text), off = to ? Number(to[1]) / 100 - c.throttle : /throttle up|add throttle|full throttle/i.test(text) ? 1 : /throttle back|throttle all the way down/i.test(text) ? -1 : 0;
    if (Math.abs(off) > 0.04 && i % 20 === 0) c.throttle = Math.max(0, Math.min(1, c.throttle + Math.sign(off) * 0.08));
    c.roll = f.onGround ? (/left stick/.test(text) ? -0.25 : /right stick/.test(text) ? 0.25 : 0) : x;
    c.pitch = /raise the nose|hold the nose|climb straight/i.test(text) && pitch < 0.24 ? (little ? 0.14 : 0.22) : /stick up/.test(text) && pitch > 0.02 ? -0.14 : 0;
    if (f.onGround && /brake/i.test(text)) c.brake = true;
    f.update(1 / 60);
    if (f.crash) return false;
    if (f.onGround && f.speed < 3) offs.push(Math.abs(f.pos.x));
    if (f.onGround && f.speed < 3) return Math.abs(f.pos.x) < 23;
  }
  return false;
}

test('whoever only does what the words say gets down on the runway most of the time', () => {
  const down: string[] = []; let all = 0;
  for (const id of ['f16', 'f35', 'f18', 'f22'] as const) for (const far of [3000, 7000]) for (let run = 1; run <= 4; run++) { all++; if (land(id, far, run)) down.push(`${id} ${far} ${run}`); }
  // One in ten before the words looked ahead
  expect(down.length / all, down.join()).toBeGreaterThan(0.7);
  // And stops near the middle of it
  expect(offs.reduce((a, b) => a + b, 0) / offs.length).toBeLessThan(8);
}, 60_000);
