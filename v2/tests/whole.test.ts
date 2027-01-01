import { expect, test } from 'vitest';
import { D2R } from '../src/maths';
import { Flight } from '../src/sim/flight'; import { Systems } from '../src/sim/systems'; import { Flow, ROUTES } from '../src/flow'; import { Robot } from '../src/sim/robot'; import { SPECS } from '../src/jets/specs'; import { field, world } from '../src/world/field'; import type { JetId } from '../src/jets/model';
// from the first switch in the hangar to the stop on the runway, every step in its turn
test.each(['f14', 'f35', 'f22'] as JetId[])('%s flies the whole way', (id) => {
  const bay = ['f14', 'f35', 'f22'].indexOf(id), f = new Flight(SPECS[id], () => 0), s = new Systems(id, f), w = new Flow(s, f), r = new Robot(w, bay), [u, v] = ROUTES[bay][0], p = world(u, v + 14), log: string[] = []; f.onRunway = () => true; f.park(p.x, p.z, 166.6); w.onStep = (x) => log.push(`${Math.round(f.time)}:${x.id}`); w.go(w.steps[0].id); let far = 0;
  for (let i = 0; i < 60 * 1500 && !w.over && !f.crashed; i++) { r.step(1 / 60); s.step(1 / 60); f.step(1 / 60); w.update(1 / 60); far = Math.max(far, w.toField); }
  const q = w.result(); console.log(id, log.join(' '), '|', f.crashed, JSON.stringify(q), 'far', Math.round(far), 'at', field(f.pos).map(Math.round), w.step.id); expect(f.crashed).toBe(''); expect(w.over).toBe(true); expect(far).toBeGreaterThan(35000); expect(q.score).toBeGreaterThan(50); expect(q.off).toBe(false); expect(w.left()).toBeLessThan(16); expect(f.engines.every((e) => e.n < .3)).toBe(true); expect(Math.max(f.harm.gear, f.harm.flap)).toBeLessThan(.5);
}, 120000);
// the same with the strongest wind that a flight may bring, from either side: taxi, take-off and landing hold the middle line
test.each((['f14', 'f35', 'f22'] as JetId[]).flatMap((id) => [[id, 319], [id, 15], [id, 167]] as [JetId, number][]))('%s with wind from %i', (id, from) => {
  const f = new Flight(SPECS[id], () => 0), s = new Systems(id, f), w = new Flow(s, f), r = new Robot(w, 1), p = world(-1150, 0), d = from * D2R; f.onRunway = () => true; f.wind.set(-Math.sin(d) * 6, 0, Math.cos(d) * 6); s.ready(); s.on.park = f.c.park = false; f.flap = 1; f.park(p.x, p.z, 76.6); w.go('roll'); let side = 0;
  for (let i = 0; i < 60 * 1500 && !w.at('home') && !f.crashed; i++) { r.step(1 / 60); s.step(1 / 60); f.step(1 / 60); w.update(1 / 60); if (w.step.id === 'roll' || w.step.id === 'slow') side = Math.max(side, Math.abs(field(f.pos)[1])); }
  const q = w.result(); console.log(id, from, f.crashed, JSON.stringify(q), 'aside', side.toFixed(1)); expect(f.crashed).toBe(''); expect(w.at('home')).toBe(true); expect(q.off).toBe(false); expect(side).toBeLessThan(19);
}, 60000);
// breaks off the first landing and comes round once more
test.each(['f14', 'f35'] as JetId[])('%s goes round', (id) => {
  const f = new Flight(SPECS[id], () => 0), s = new Systems(id, f), w = new Flow(s, f), r = new Robot(w, 1), p = world(9000, 0, 440); f.onRunway = () => true; s.ready(); s.on.park = f.c.park = false; s.on.gear = f.c.gear = false; f.fly(p.x, p.y, p.z, 256.6, 200, .5); w.go('down'); let up = false, far = 0, since = 0, said = '', wait = 9, low = '';
  for (let i = 0; i < 60 * 1200 && !w.at('vacate') && !f.crashed; i++) { if (w.at('final') && f.agl < 50 && !w.missed) up = true; if (w.missed && !low) low = w.way(); if (up && !w.missed) { f.c.throttle = 1; r.ap.pitchTo(f, 8, .1); since += 1 / 60; if (w.step.id === 'final' && since > .8) said = w.flare(); wait = since; } else r.step(1 / 60); s.step(1 / 60); f.step(1 / 60); w.update(1 / 60); far = Math.max(far, field(f.pos)[0]); }
  const q = w.result(); console.log('round', id, w.missed, far.toFixed(0), JSON.stringify(q), f.crashed); expect(low).toContain('avval balandlik'); /* full power is understood within a second, and the new circuit comes soon after */ expect(said).toContain('Ikkinchi doira'); expect(wait).toBeLessThan(5); console.log('called after', wait); expect(w.missed).toBe(1); expect(w.at('vacate')).toBe(true); expect(q.off).toBe(false); expect(Math.abs(q.side)).toBeLessThan(12);
}, 60000);
