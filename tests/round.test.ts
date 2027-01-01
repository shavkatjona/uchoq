import { expect, it } from 'vitest';
import { PLANES, type PlaneId } from '../src/planes';
import { Flight, KNOTS, clamp } from '../src/sim/flight';
import { hint } from '../src/ui/coach';

/** A pilot who knows nothing but what the words say, from a broken-off landing until the runway lies ahead again */
it.each(['f16', 'f35', 'f18', 'f22'] as PlaneId[])('%s: the words lead round the field and back in', (id) => {
  const f = new Flight(), plane = PLANES[id], heard: string[] = []; f.spec = plane.flight; f.startOnFinal(300); f.pos.set(0, 60, 900); f.controls.gearDown = true;
  let t = 0, level = 450, far = 0, back = false, was = 0;
  for (; t < 420 && !f.crash && !back; t += 1 / 30) {
    const c = f.controls, h = t < 4 ? 'Go around: add throttle and climb' : hint(f, plane, 'landing', t), { bank } = f.attitude(), key = h.replace(/[\d,]+/g, '#').split(' [')[0];
    if (heard[heard.length - 1] !== key) heard.push(key);
    const want = /left/.test(key) ? (/a little/.test(key) ? -0.25 : -0.6) : /right/.test(key) ? (/a little/.test(key) ? 0.25 : 0.6) : 0, climb = /climb/.test(key) ? 9 : 0;
    if (/come down/.test(key)) level = 450; if (/High on/.test(key)) level = Math.max(60, level - 4 / 30); if (/Low on/.test(key)) level += 1 / 30;
    // The speed the words name is held as a person holds it: a little more or less, never to the stops.
    const aimed = /glideslope|Runway is|Looking good|^Too fast: throttle back$/.test(key) ? (plane.approach[0] + plane.approach[1]) / 2 : 200;
    if (t > 8) c.throttle = clamp(c.throttle + clamp((aimed - f.indicated * KNOTS) * 0.004 - (f.speed - was) * 0.9, -0.3, 0.3) / 30, 0.05, 0.9); else c.throttle = 1;
    was = f.speed;
    const vy = climb || clamp((level - f.pos.y) * 0.05, -8, 6); c.roll = clamp((want - bank) * 1.6, -1, 1); c.pitch = clamp((vy - f.vel.y) * 0.05 + Math.abs(bank) * 0.15, -0.5, 0.7);
    f.update(1 / 30); far = Math.max(far, Math.hypot(f.pos.x, f.pos.z)); back = t > 40 && f.pos.z > 3000 && f.pos.z < 13_000 && Math.abs(f.pos.x) < 250 && Math.cos(f.attitude().heading) > 0.95;
  }
  const say = `${id} ${t.toFixed(0)} s, x ${f.pos.x.toFixed(0)} z ${f.pos.z.toFixed(0)} y ${f.pos.y.toFixed(0)}, far ${far.toFixed(0)}: ${heard.length} ${heard.join(' | ')}`;
  expect(back, say).toBe(true); expect(f.gearJammed, say).toBe(false); expect(far, say).toBeLessThan(12_000); expect(heard.length, say).toBeLessThan(32);
});
