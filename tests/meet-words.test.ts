import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { PLANES } from '../src/planes';
import { Meet, type Kind } from '../src/sim/meet';
import { Flight, clamp } from '../src/sim/flight';
import { Assist } from '../src/sim/assist';
/** Somebody who has never flown beside anything: steers for the marker, a third of a second late, and does what the words say */
function play(id: keyof typeof PLANES, kind: Kind, easy: boolean, lag: number, gain: number) {
  const f = new Flight(), m = new Meet(), as = new Assist(); f.spec = PLANES[id].flight; m.start(f, kind); const c = f.controls, dt = 1 / 30;
  const eyes: { az: number; el: number; cl: number; bank: number; w: string }[] = []; let want = c.throttle, t = 0;
  for (; t < 400 && !f.crash && m.phase !== 'done' && m.phase !== 'lost'; t += dt) {
    const p = m.spot(new Vector3()).sub(f.pos); if (kind === 'refuel' && m.phase === 'follow') p.copy(f.vel).setY(0);
    const w = m.hint(false).replace(/\[[^\]]*\]/g, '').trim();
    eyes.push({ az: Math.atan2(p.x, -p.z) - Math.atan2(f.vel.x, -f.vel.z), el: Math.asin(p.y / p.length()), cl: Math.asin(f.vel.y / f.speed), bank: f.attitude().bank, w });
    const s = eyes.length > lag ? eyes.shift()! : eyes[0], near = p.length();
    const pc = /(\d+)%/.exec(s.w); if (pc) want = +pc[1] / 100; else if (/[Tt]hrottle back|Ease the throttle/.test(s.w)) want = Math.max(0, c.throttle - 0.1); else if (/Add throttle|[Aa]dd throttle|Add a touch/.test(s.w)) want = Math.min(1, c.throttle + 0.1); else want = c.throttle;
    if (/tap Brake/.test(s.w)) c.brake = true; if (/brake off/.test(s.w)) c.brake = false;
    c.throttle += clamp(want - c.throttle, -dt * 0.5, dt * 0.5);
    let x = 0, y = 0;
    if (/let go of the stick/.test(s.w) || m.good && kind === 'refuel') { x = y = 0; }
    else if (m.phase === 'rock' && /stick/.test(s.w)) { x = /stick (a little )?left/.test(s.w) ? -0.5 : 0.5; if (easy) y = 0; }
    else if (/Too close/.test(s.w)) x = clamp(-0.5 - (s.bank + 0.5) * 0.8, -0.5, 0.3);
    else if (near > 30) {
      const az = Math.atan2(Math.sin(s.az), Math.cos(s.az));
      if (easy) { x = clamp(az * gain * 2, -1, 1); y = clamp((s.el - s.cl) * gain * 2, -1, 1); if (Math.abs(x) < 0.06) x = 0; if (Math.abs(y) < 0.06) y = 0; }
      else { const to = clamp(az * gain * 1.5, -1, 1); x = clamp((to - s.bank) * 0.9, -0.6, 0.6); y = clamp((s.el - s.cl) * 1.6 * gain + (1 / Math.cos(Math.min(1.1, Math.abs(s.bank))) - 1) * 0.35, -0.3, 0.6); if (Math.abs(x) < 0.05) x = 0; }
    }
    if (easy) { as.fly(f, x, y, dt); } else { c.roll = x; c.pitch = y; }
    f.update(dt); m.update(dt, f, () => {});
  }
  return m.phase === 'done' ? m.score().total : 0;
}
test('the words alone lead through the escort and the refuelling, in every jet', () => {
  // One escort of sixteen before the throttle was named in numbers and the rocking of the wings taught side by side
  for (const kind of ['escort', 'refuel'] as const) for (const easy of [false, true]) for (const id of ['f35', 'f16', 'f22', 'f18'] as const) expect(play(id, kind, easy, 9, 1.5), `${kind} ${easy} ${id}`).toBeGreaterThan(75);
}, 60_000);
