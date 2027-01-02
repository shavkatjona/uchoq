import type { Flow } from '../flow';
import { beam } from '../flow';
import { field } from '../world/field';
import { clamp, D2R, turn } from '../maths';
import { Autopilot } from './autopilot';
import { approach } from './robot';

/** How much of an axis is left to the helper: all of it with the stick let go, nothing from a third of its travel on. */
const room = (x: number) => clamp(1 - Math.abs(x) * 3);
const TAXI = new Set(['taxi', 'hold', 'line', 'home', 'stand']);
/** For beginners. Whatever the player leaves alone is held: wings level, the way up or down, on the landing line the line itself and the last seconds.
 *  On the ground it keeps the jet from going too fast and keeps to the middle of the runway. The flight itself stays the same, and the player's hand always wins. */
export class Helper {
  private ap = new Autopilot(); private held: number | null = null;
  /** After the player's own controls are set. `gas`: the throttle is automatic as well. */
  step(w: Flow, dt: number, gas: boolean) {
    const { f } = w, c = f.c, id = w.step.id, mine = { p: c.pitch, r: c.roll, y: c.yaw, t: c.throttle, s: c.speedbrake };
    if (f.onGround) {
      this.held = null; const sp = f.vel.length();
      if (TAXI.has(id) || id === 'vacate') { const top = id === 'vacate' ? 13 : 9; c.throttle *= clamp(1 - (sp - top) / 2); if (sp > top + 1) c.brake = Math.max(c.brake, .35); }
      else if (id === 'roll' || id === 'rotate' || id === 'slow') { const v = field(f.pos)[1], k = room(mine.y), way = id === 'slow' ? 256.6 - clamp(v, -6, 6) : 76.6 + clamp(v * 1.2, -6, 6); c.yaw = mine.y + k * clamp(turn(f.heading, way) * .06, -1, 1); }
      return;
    }
    const b = beam(f), line = id === 'final' || w.skip || (id === 'down' || id === 'flapdn') && b.d < 15000 && b.d > 0 && Math.abs(b.loc) < 12 && Math.abs(turn(f.heading, 256.6)) < 40, off = w.away > .6;
    /* low and slow the wings cannot carry a jet that stands on one of them */ if (line && !off && mine.r * f.bank > 0) mine.r *= clamp((32 - Math.abs(f.bank / D2R)) / 10); const kr = room(mine.r);
    /* the last metres: the card asks for the nose up and the helper raises it already. Both together would carry the jet along above the runway for ever, so the hand adds only
       while the jet sinks faster than the way down to the touch asks. A hard pull, or the throttle opened by hand, is meant: then the landing is broken off */
    if (line && !off && gas && f.agl < 25 && mine.p > 0) { const due = f.vel.length() * Math.sin((.6 + 2.4 * clamp(f.agl / (f.s.id === 'f14' ? 34 : 18))) * D2R); mine.p *= Math.max(clamp(-f.vel.y - due - .4), clamp((mine.p - .6) / .2)); }
    /* the air cushion does not save an F-14, nor an F-35 with its throttle far back: coming down slow and steep they hit hard however the nose is held, so power goes on until the sink is broken. The engines need two seconds, hence from 45 m */
    if (line && !off && f.s.id !== 'f22' && f.agl < 45 && f.agl > 5) { const from = gas ? f.vel.length() * .0523 + (w.kt < f.s.app + 5 ? 1.1 : 1.8) : 3.2; /* the automatic throttle keeps to the slope by itself: only what sinks faster than three degrees ask at this speed is steep. Against a fixed number power made the F-35 faster, it sank faster for that and got more power, up to 185 kt */ if (-f.vel.y > from) mine.t = Math.max(mine.t, clamp(.3 + (-f.vel.y - 3.2) * .2, 0, .7)); }
    const kp = room(mine.p);
    if (line && !off) { approach(f, this.ap, dt, w.skip); this.held = null; /* the air under the wings carries a jet that hardly sinks any more: with the power shut it settles */ if (gas) mine.t = Math.min(mine.t, f.agl < 5 ? .25 * clamp((-f.vel.y - .4) / .9) : f.agl < 8 ? .25 : 1); }
    else {
      c.roll = clamp(-f.bank * 1.1 + f.w.z * .45, -1, 1); if (kp < .5) this.held = null; else this.held ??= clamp(f.gamma / D2R, off ? 6 : -12, 15);
      /* too low to go on down: off the line the way is never left pointing at the ground */ if (this.held !== null) this.ap.pitchTo(f, f.agl < 250 ? Math.max(this.held, 1) : this.held); else c.pitch = 0;
      if (id === 'rotate' || id === 'up' || id === 'flapup') c.pitch = clamp((10 - f.pitch / D2R) * .05, -.3, .5);
    }
    /* who holds the stick aside until the card says something else would swing from side to side across the line: near the ground the help lets the wings lean so far and no further */
    const most = line && f.agl < 20 ? 4 + .4 * f.agl /* a wing dipped here drops the jet onto the runway */ : line || f.agl < 250 && id !== 'up' && id !== 'flapup' ? 12 + 18 * clamp((f.agl - 80) / 170) : 60, lean = (f.bank - f.w.z * .4) / D2R, ease = clamp((most - Math.sign(mine.r) * lean) / 10), hold = Math.max(kr, 1 - ease); mine.r *= ease;
    c.pitch = clamp(mine.p + kp * c.pitch, -1, 1); c.roll = clamp(mine.r + hold * c.roll, -1, 1); c.yaw = f.engines.some((e) => e.dead) ? clamp(mine.y + room(mine.y) * this.ap.straight(f, dt), -1, 1) : mine.y; c.throttle = mine.t; c.speedbrake = mine.s;
  }
}
