import { afterAll, expect, test } from 'vitest';
import { Vector3 } from 'three';
import { Flight } from '../src/sim/flight';
import { PLANES } from '../src/planes';
import { hint } from '../src/ui/coach';
const old = Math.random; afterAll(() => { Math.random = old; });
const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
/** Somebody who does only what the words say, half a second late, and keeps level by eye, from a broken-off landing or from high beside the field */
function land(id: keyof typeof PLANES, run: number, from: string) {
  Math.random = seeded(run * 7919 + 13);
  const f = new Flight(), late: string[] = []; f.spec = PLANES[id].flight; f.setWind(2 + (run % 4) * 1.5, (run * 1.7) % 6.28); f.startOnFinal(300);
  const c = f.controls; c.gearDown = true; c.flaps = 1; let text = '';
  if (from === 'over') { f.pos.set(0, 60, 900); c.throttle = 1; } else { f.pos.set(-3000, 760, 0); f.quat.setFromAxisAngle(new Vector3(0, 1, 0), Math.PI); f.vel.set(0, 0, 126); c.throttle = .6; }
  for (let i = 0; i < 700 * 60; i++) {
    if (i % 6 === 0) { const h = hint(f, PLANES[id], 'landing', i / 60); late.push(h); text = late.length > 6 ? late.shift()! : ''; }
    const { bank, pitch } = f.attitude(), little = text.includes('a little');
    let x = /stick left|turn left|turning left|Turn left|back left/.test(text) ? -0.3 : /stick right|turn right|Turn right|back right/.test(text) ? 0.3 : 0;
    const turn = !!x && !little;
    if (x && Math.abs(bank) > (little ? 0.25 : 0.55) && Math.sign(bank) === Math.sign(x)) x = 0; else if (!x && Math.abs(bank) > 0.05) x = -Math.sign(bank) * Math.min(0.3, Math.abs(bank));
    const to = text.includes('Flaps') ? null : /(\d+)%/.exec(text), off = to ? Number(to[1]) / 100 - c.throttle : /throttle up|add throttle|full throttle/i.test(text) ? 1 : /throttle back|throttle all the way down/i.test(text) ? -1 : 0;
    if (Math.abs(off) > 0.04 && i % 20 === 0) c.throttle = Math.max(0, Math.min(1, c.throttle + Math.sign(off) * 0.08));
    c.roll = f.onGround ? Math.max(-0.3, Math.min(0.3, -f.pos.x * 0.02 - f.vel.x * 0.1)) : x;
    // Level flight is kept by eye, as anyone does: a light pull in the turn, a light push when the nose stands high.
    const round = f.pos.y > 150 && !/Coming down/.test(text) && /^(Fly|Turn (left|right) toward|Keep turning|Turn right, back|Add throttle|Fast enough)/.test(text);
    c.pitch = /Pull the stick/.test(text) ? 0.6 : /raise the nose|hold the nose|climb straight/i.test(text) && pitch < 0.24 ? (little ? 0.14 : 0.22) : /stick up/i.test(text) ? (f.vel.y > -6 ? -0.14 : 0) : round ? Math.max(-0.2, Math.min(0.35, -f.vel.y * 0.04 + (turn ? 0.05 : 0))) : 0;
    if (f.onGround && /brake/i.test(text)) c.brake = true;
    f.update(1 / 60);
    if (f.crash) return false;
    if (f.onGround && f.speed < 3) return Math.abs(f.pos.x) < 23;
  }
  return false;
}
test('whoever broke off a landing gets down by the words alone more often than not', () => {
  const down: string[] = []; let all = 0;
  for (const from of ['over', 'down']) for (const id of ['f16', 'f35', 'f18', 'f22'] as const) for (let run = 1; run <= 6; run++) { all++; if (land(id, run, from)) down.push(`${id} ${from} ${run}`); }
  // None at all before the words named a height and a speed for the way round
  expect(down.length / all, down.join()).toBeGreaterThan(0.45);
}, 120_000);
