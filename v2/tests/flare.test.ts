import { expect, test } from 'vitest';
import { Flight } from '../src/sim/flight'; import { Systems } from '../src/sim/systems'; import { Flow } from '../src/flow'; import { Robot } from '../src/sim/robot'; import { SPECS } from '../src/jets/specs'; import { world } from '../src/world/field'; import type { JetId } from '../src/jets/model';
// who does just what the card says in the last seconds must come down softly
test.each(['f14', 'f35', 'f22'] as JetId[])('%s lands by the words on the card', (id) => {
  const f = new Flight(SPECS[id], () => 0), s = new Systems(id, f), w = new Flow(s, f), r = new Robot(w, 1), p = world(9000, 0, 440); f.onRunway = () => true; s.ready(); s.on.park = f.c.park = false; s.on.gear = f.c.gear = false; f.fly(p.x, p.y, p.z, 256.6, 200, .5); w.go('down'); let up = -99, heard = '';
  for (let i = 0; i < 60 * 400 && !f.touch.n && !f.crashed; i++) {
    const l = w.step.id === 'final' ? w.flare() : ''; if (!l) r.step(1 / 60); else { if (up < -90) up = f.pitch * 57.3 + 3; if (!heard.includes(l)) heard += l + '|'; if (l.includes('yoping')) f.c.throttle = Math.max(0, f.c.throttle - 1 / 60); if (l.includes('gaz bering')) f.c.throttle = Math.min(.8, f.c.throttle + .5 / 60); f.c.pitch = Math.max(-.2, Math.min(.5, (up - f.pitch * 57.3) * .12)); f.c.roll = Math.max(-.3, Math.min(.3, -f.bank)); }
    s.step(1 / 60); f.step(1 / 60); w.update(1 / 60);
  }
  console.log('FLARE', id, f.touch.vs.toFixed(1), 'm/s', heard, f.crashed); expect(f.crashed).toBe(''); expect(f.touch.vs).toBeLessThan(4); expect(heard).toContain('ko‘taring'); expect(heard).toContain('yoping');
});
