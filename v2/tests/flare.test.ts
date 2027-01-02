import { expect, test } from 'vitest';
import { Flight } from '../src/sim/flight'; import { Systems } from '../src/sim/systems'; import { Flow } from '../src/flow'; import { Robot } from '../src/sim/robot'; import { SPECS } from '../src/jets/specs'; import { field, world } from '../src/world/field'; import type { JetId } from '../src/jets/model';
// who does just what the card says in the last seconds must come down softly
test.each(['f14', 'f35', 'f22'] as JetId[])('%s lands by the words on the card', (id) => {
  const f = new Flight(SPECS[id], () => 0), s = new Systems(id, f), w = new Flow(s, f), r = new Robot(w, 1), p = world(9000, 0, 440); f.onRunway = () => true; s.ready(); s.on.park = f.c.park = false; s.on.gear = f.c.gear = false; f.fly(p.x, p.y, p.z, 256.6, 200, .5); w.go('down'); let up = -99, heard = '';
  for (let i = 0; i < 60 * 400 && !f.touch.n && !f.crashed; i++) {
    const l = w.step.id === 'final' ? w.flare() : ''; if (!l) r.step(1 / 60); else { if (up < -90) up = f.pitch * 57.3 + 3; if (!heard.includes(l)) heard += l + '|'; if (l.includes('yoping')) f.c.throttle = Math.max(0, f.c.throttle - 1 / 60); if (l.includes('gaz bering')) f.c.throttle = Math.min(.8, f.c.throttle + .5 / 60); f.c.pitch = Math.max(-.2, Math.min(.5, (up - f.pitch * 57.3) * .12)); f.c.roll = Math.max(-.3, Math.min(.3, -f.bank)); }
    s.step(1 / 60); f.step(1 / 60); w.update(1 / 60);
  }
  console.log('FLARE', id, f.touch.vs.toFixed(1), 'm/s', heard, f.crashed); expect(f.crashed).toBe(''); expect(f.touch.vs).toBeLessThan(4); expect(heard).toContain('ko‘taring'); expect(heard).toContain('yoping');
});
// the stick held right back after touchdown brakes with the raised nose and must never put the tail on the ground; the F-14's nose comes down whatever the pilot does
test.each((['f14', 'f35', 'f22'] as JetId[]).flatMap((id) => [0, .5, .9, 1].map((k) => [id, k] as [JetId, number])))('%s rolls out with the stick at %f', (id, k) => {
  const f = new Flight(SPECS[id], () => 0), s = new Systems(id, f), w = new Flow(s, f), r = new Robot(w, 1), p = world(9000, 0, 440); f.onRunway = () => true; s.ready(); s.on.park = f.c.park = false; s.on.gear = f.c.gear = false; f.fly(p.x, p.y, p.z, 256.6, 200, .5); w.go('down');
  const go = () => { s.step(1 / 60); f.step(1 / 60); w.update(1 / 60); }; for (let i = 0; i < 60 * 400 && !f.touch.n && !f.crashed; i++) { r.step(1 / 60); go(); }
  let nose = 0; for (let i = 0; i < 60 * 70 && f.vel.length() > 20 && !f.crashed; i++) { f.c.throttle = f.c.roll = f.c.brake = 0; f.c.pitch = k; go(); if (!nose && f.wow[0]) nose = f.cas * 1.944; }
  console.log('ROLL', id, k, 'nose down at', nose.toFixed(0)); expect(f.crashed).toBe(''); expect(nose).toBeGreaterThan(20); if (k > .8) { if (id === 'f14') expect(nose).toBeGreaterThan(110); else expect(nose).toBeLessThan(100); }
});

// a thumb half a second behind the words, pulling weakly or hard for as long as the card says so: no climbing away from the runway
const play = (id: JetId, pull: number, late: number) => {
  const f = new Flight(SPECS[id], () => 0), s = new Systems(id, f), w = new Flow(s, f), r = new Robot(w, 1), p = world(9000, 0, 440), q: string[] = []; f.onRunway = () => true; s.ready(); s.on.park = f.c.park = false; s.on.gear = f.c.gear = false; f.fly(p.x, p.y, p.z, 256.6, 200, .5); w.go('down'); let heard = '', low = 99, rise = 0, top = -99, last = '', n = 0, hand = 0;
  for (let i = 0; i < 60 * 400 && !f.touch.n && !f.crashed && w.step.id !== 'back'; i++) {
    const l = w.step.id === 'final' ? w.flare() : ''; q.push(l); const old = q[Math.max(0, q.length - 1 - Math.round(late * 60))];
    if (!l) r.step(1 / 60); else { if (l !== last) { last = l; n++; heard += `${f.agl.toFixed(0)}m ${(f.pitch * 57.3).toFixed(1)} ${l}|`; } const want = old.includes('ko‘taring') ? pull : old.includes('tushiring') ? -.15 : 0; hand += Math.max(-1 / 12, Math.min(1 / 12, want - hand)); f.c.pitch = hand; f.c.roll = Math.max(-.3, Math.min(.3, -f.bank)); if (old.includes('yoping')) f.c.throttle = Math.max(0, f.c.throttle - 1 / 60); low = Math.min(low, f.agl); rise = Math.max(rise, f.agl - low); top = Math.max(top, f.pitch * 57.3); }
    s.step(1 / 60); f.step(1 / 60); w.update(1 / 60);
  }
  console.log('WORDS', id, pull, late, f.touch.vs.toFixed(1), 'm/s at', field(f.pos)[0].toFixed(0), 'rise', rise.toFixed(1), 'nose', top.toFixed(1), n, heard, f.crashed); return { vs: f.touch.vs, rise, n, touched: f.touch.n, crashed: f.crashed, u: field(f.pos)[0] };
};
test.each((['f14', 'f35', 'f22'] as JetId[]).flatMap((id) => [.18, .35, .6, 1].map((k) => [id, k] as [JetId, number])))('%s, the stick pulled by %f while the card says so: down without ballooning', (id, k) => { for (const late of [.3, .6]) { const r = play(id, k, late); expect(r.crashed).toBe(''); expect(r.touched).toBeGreaterThan(0); expect(r.vs).toBeLessThan(3.8); expect(r.rise).toBeLessThan(k === 1 ? 6 : 2); } });
