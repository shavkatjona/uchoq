import { expect, test } from 'vitest';
import { Flight } from '../src/sim/flight'; import { Systems } from '../src/sim/systems'; import { Flow, ROUTES } from '../src/flow'; import { Robot } from '../src/sim/robot'; import { SPECS } from '../src/jets/specs'; import { field, RUNWAY, world } from '../src/world/field'; import type { JetId } from '../src/jets/model';
// from the first switch in the hangar to the stop on the runway, every step in its turn
test.each(['f14', 'f35', 'f22'] as JetId[])('%s flies the whole way', (id) => {
  const bay = ['f14', 'f35', 'f22'].indexOf(id), f = new Flight(SPECS[id], () => 0), s = new Systems(id, f), w = new Flow(s, f), r = new Robot(w, bay), [u, v] = ROUTES[bay][0], p = world(u, v + 14), log: string[] = []; f.onRunway = () => true; f.park(p.x, p.z, 166.6); w.onStep = (x) => log.push(`${Math.round(f.time)}:${x.id}`); w.go(w.steps[0].id); let far = 0;
  for (let i = 0; i < 60 * 1500 && !w.over && !f.crashed; i++) { r.step(1 / 60); s.step(1 / 60); f.step(1 / 60); w.update(1 / 60); far = Math.max(far, w.toField); }
  const q = w.result(); console.log(id, log.join(' '), '|', f.crashed, JSON.stringify(q), 'far', Math.round(far), 'at', field(f.pos).map(Math.round), w.step.id); expect(f.crashed).toBe(''); expect(w.over).toBe(true); expect(far).toBeGreaterThan(35000); expect(q.score).toBeGreaterThan(50); expect(Math.abs(field(f.pos)[1])).toBeLessThan(RUNWAY.width / 2);
}, 120000);
