import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { PLANES, type PlaneId } from '../src/planes';
import { Flight, KNOTS, clamp } from '../src/sim/flight';
import { hint } from '../src/ui/coach';

/** A pilot who knows nothing but what the words say, half a second late, until the runway lies ahead again */
const fly = (id: PlaneId, from: [number, number, number], heading: number, limit: number) => {
  const f = new Flight(), plane = PLANES[id], heard: string[] = []; f.spec = plane.flight; f.startOnFinal(300); f.pos.set(...from); f.controls.gearDown = true; f.controls.flaps = 1;
  if (heading) { f.quat.setFromAxisAngle(new Vector3(0, 1, 0), -heading); f.vel.set(Math.sin(heading), 0, -Math.cos(heading)).multiplyScalar(95); }
  const late: string[] = []; let t = 0, level = from[1] > 300 ? from[1] : 420, far = 0, back = false, set = from[1] > 300 ? 0.6 : 1;
  for (let i = 0; t < 420 && !f.crash && !back; i++, t = i / 30) {
    if (i % 3 === 0) late.push(hint(f, plane, 'landing', t)); const c = f.controls, h = (late.length > 5 ? late.shift()! : late[0]).split(' [')[0], { bank } = f.attitude(), key = h.replace(/[\d,]+/g, '#');
    if (heard[heard.length - 1] !== key) heard.push(key);
    const want = /left/.test(key) ? (/a little/.test(key) ? -0.25 : -0.5) : /right/.test(key) ? (/a little/.test(key) ? 0.25 : 0.5) : 0, named = /(\d+)%/.exec(h);
    if (named && !/Flaps/.test(h)) set = Number(named[1]) / 100; c.throttle += clamp(set - c.throttle, -0.25 / 30, 0.25 / 30);
    if (/High enough/.test(key)) level = Math.min(level, f.pos.y); if (/Too high/.test(key)) level = Math.min(level, 365); // as told
    if (/glideslope|Looking good/.test(key) && f.pos.z < 9000) level = Math.max(60, level - 4 / 30);
    const vy = /climb/.test(key) ? 8 : /Sink/.test(key) ? 0 : clamp((level - f.pos.y) * 0.05, -6, 6); c.roll = clamp((want - bank) * 1.6, -1, 1); c.pitch = clamp((vy - f.vel.y) * 0.05 + Math.abs(bank) * 0.15, -0.5, 0.7);
    f.update(1 / 30); far = Math.max(far, Math.hypot(f.pos.x, f.pos.z)); back = f.pos.z > 2500 && f.pos.z < 13_000 && Math.abs(f.pos.x) < 200 && Math.cos(f.attitude().heading) > 0.97;
  }
  const say = `${id} ${t.toFixed(0)} s, x ${f.pos.x.toFixed(0)} z ${f.pos.z.toFixed(0)} y ${f.pos.y.toFixed(0)}, ${(f.indicated * KNOTS).toFixed(0)} kt, far ${far.toFixed(0)}: ${heard.length} ${heard.join(' | ')}`;
  if (process.env.SAY) console.log(say);
  expect(back, say).toBe(true); expect(f.gearJammed, say).toBe(false); expect(far, say).toBeLessThan(14_000); expect(heard.length, say).toBeLessThan(limit);
};

const all = ['f16', 'f35', 'f18', 'f22'] as PlaneId[];
it.each(all)('%s: the words lead round the field and back in', (id) => fly(id, [0, 70, 900], 0, 32));
// The tester flew seven kilometres beside the runway, where two words took turns every second.
it.each(all)('%s: from far beside the runway the words turn it in once', (id) => fly(id, [-7000, 420, 6500], Math.PI, 16));
