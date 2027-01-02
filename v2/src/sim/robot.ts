import type { Flow } from '../flow';
import type { Flight } from './flight';
import { HOME, ROUTES, beam } from '../flow';
import { field, world } from '../world/field';
import { WAYPOINT } from '../plan';
import { clamp, D2R, turn } from '../maths';
import { Autopilot } from './autopilot';

const KT = 1.94384;
/** The A/P button: out to the lake, back, and down to the landing beam. Says false where the pilot has to fly. */
export function cruise(w: Flow, ap: Autopilot, dt: number) {
  const { f } = w, id = w.step.id, nav = w.nav(); ap.maxBank = 50;
  if (id === 'out') { ap.hdg = nav.brg; ap.alt = WAYPOINT.h; ap.kt = f.s.id === 'f14' ? 500 : 420; ap.fly(f, dt); return true; }
  if (id === 'back' && w.round) { ap.maxBank = 30; ap.hdg = f.agl < 150 ? 256.6 : nav.brg; ap.alt = 800; ap.kt = 220; ap.fly(f, dt); return true; }
  if (id === 'back' || id === 'down' || id === 'flapdn') { const b = beam(f); ap.hdg = b.d < 21000 ? 256.6 + clamp(b.loc * 6, -30, 30) : nav.brg; if (b.d < 21000 && Math.abs(turn(f.heading, ap.hdg)) > 125) ap.hdg = f.heading + (b.v > 0 ? 125 : -125); /* turns towards the line, never away from it */ ap.alt = Math.min(800, b.d < 14000 ? b.d * .0524 : 1e9); ap.kt = Math.min(w.most, b.d < 19000 ? 220 : 330); ap.fly(f, dt, 7); return true; }
  return false;
}
/** Down the landing beam to the touch, with the nose raised in the last seconds. Also what the help for beginners does with the stick let go. */
export function approach(f: Flight, ap: Autopilot, dt: number, skip = false) {
  const c = f.c, b = beam(f), h = f.agl; ap.maxBank = h < 40 ? 7 : 20; ap.hdg = f.heading + 1.6 * clamp(turn(f.track, 256.6 - clamp(b.v * .1, -25, 25)), -15, 15); /* asks for a way over the ground that leads to the middle line, whatever the nose does in the wind */ ap.alt = f.pos.y; const sp = f.s.app + 4; ap.kt = sp; ap.fly(f, dt); const fl = f.s.id === 'f14' ? 34 : 18, g = h > fl ? -3 + (b.gs > 0 ? Math.min(b.gs * (h > 60 ? 4 : 2.2), h > 60 ? 3 : 2.5) /* below the line: level until it is met again, but softly close to the ground */ : Math.max(b.gs * 2.2, -2.5)) : -3 + (1 - h / fl) * 2.4; ap.pitchTo(f, clamp(g, -6, 0), .09); if (skip && f.s.id !== 'f14' && f.vel.y > -.5 && h > .4) c.pitch = Math.min(c.pitch, -.12 - .12 * clamp(f.vel.y + .5)); /* light and rising again with the power shut: the nose comes down a little before the speed is gone. The F-14 sinks by itself */ if (h < 8) c.throttle = Math.min(c.throttle, h < 5 ? .25 * clamp((-f.vel.y - .4) / .9) : .25); /* the air under the wings carries a light jet: with the power shut it settles */ c.speedbrake = f.cas * KT > sp + 10 ? 1 : 0;
}
/** Does every step by itself, from the first switch to the stop. For the tests and for looking at the game while building it. */
export class Robot {
  ap = new Autopilot(); way: [number, number][]; k = 1; t = 0; flare = 0; wait = 0;
  constructor(public w: Flow, bay: number) { this.way = ROUTES[bay]; w.bay = bay; this.back = HOME[bay]; } private back: [number, number][];
  step(dt: number) {
    const { w } = this, { f, s } = w, c = f.c, id = w.step.id; this.t += dt; if (this.last !== id) { this.last = id; this.wait = 0; } this.wait += dt;
    if (w.step.sw && this.wait > .5 && !this.done.has(id) && !(id === 'up' && f.agl < 30) && !(id === 'down' && w.kt > 240)) { if (s.press(w.step.sw)) this.done.add(id); }
    if (id === 'check') { const a = Math.floor(this.wait * 2); c.pitch = a === 0 ? 1 : a === 1 ? -1 : 0; c.roll = a === 2 ? 1 : a === 3 ? -1 : 0; return; } c.brake = 0; c.speedbrake = 0;
    if (['taxi', 'hold', 'line'].includes(id)) {
      const [u, v] = field(f.pos); while (this.k < this.way.length - 1 && Math.hypot(this.way[this.k][0] - u, this.way[this.k][1] - v) < 14) this.k++; const end = id === 'line' && Math.hypot(-1200 - u, 2 - v) < 30 || this.k === this.way.length - 1, q = end ? [Math.max(u + 40, -1160), 0] : this.way[this.k], p = world(q[0], q[1]), e = turn(f.heading, Math.atan2(p.x - f.pos.x, -(p.z - f.pos.z)) / D2R);
      c.pitch = c.roll = 0; c.yaw = clamp(e * .05, -1, 1); const want = id === 'hold' ? (this.wait > 0 && v > 62 ? 4 : 0) : Math.abs(e) > 12 ? 4 : 9, sp = f.vel.length(); c.throttle = clamp((want - sp) * .09, 0, .35); c.brake = want === 0 ? 1 : sp > want + 1 ? .4 : 0; if (want === 0) c.throttle = 0; return;
    }
    if (id === 'run') { const go = f.vel.length() > .3 && this.wait < 6 ? 0 : 1; c.brake = 1; c.pitch = c.roll = 0; c.yaw = 0; c.throttle = go * .48; return; }
    if (id === 'roll') { const [, v] = field(f.pos); c.throttle = 1; c.yaw = clamp(turn(f.heading, 76.6 + clamp(v * 1.2, -6, 6)) * .08, -1, 1); return; } c.yaw = 0;
    if (id === 'rotate') { c.throttle = 1; c.pitch = .85; c.roll = clamp(-f.bank, -1, 1); return; }
    if (id === 'up' || id === 'flapup') { c.throttle = .8; c.pitch = clamp((10 - f.pitch / D2R) * .05, -.3, .5); c.roll = clamp(-f.bank, -1, 1); return; }
    if (cruise(w, this.ap, dt)) return;
    if (id === 'final' || w.skip) { approach(f, this.ap, dt, w.skip); if (w.skip && f.agl < 6) c.throttle = 0; return; }
    if (id === 'slow') { const [, v] = field(f.pos); c.throttle = 0; c.pitch = f.cas * KT > 90 && f.dump > .5 /* held back any sooner a light jet flies off again */ ? .15 : 0; c.roll = 0; c.brake = f.cas * KT > 110 ? .5 : .85; c.yaw = clamp(turn(f.heading, 256.6 - clamp(v * 1, -6, 6)) * .06, -1, 1); return; }
    if (['vacate', 'home', 'stand'].includes(id)) {
      if (this.way !== this.back) { this.way = this.back; this.k = 0; } const [u, v] = field(f.pos); while (this.k < this.way.length - 1 && (Math.hypot(this.way[this.k][0] - u, this.way[this.k][1] - v) < 14 || (this.k < 2 && u < this.way[this.k][0]))) this.k++; const far = this.way[this.k][0] < u - 90 && this.k === 0, p = far ? world(u - 60, 0) : world(...this.way[this.k]), e = turn(f.heading, Math.atan2(p.x - f.pos.x, -(p.z - f.pos.z)) / D2R), left = w.left();
      c.pitch = c.roll = 0; c.yaw = clamp(e * .05, -1, 1); const want = id === 'stand' ? 0 : left < 30 && id !== 'vacate' ? 2.5 : far ? (u > this.way[0][0] + 330 ? 23 : 12) : Math.abs(e) > 12 || this.k < 5 ? 4.5 : 9, sp = f.vel.length(); c.throttle = want ? clamp((want - sp) * .16 + .08, 0, .5) : 0; c.brake = want === 0 ? 1 : sp > want + 1 ? .4 : 0; return;
    }
    if (['parkin', 'offL', 'offR', 'open'].includes(id)) { c.throttle = c.yaw = c.pitch = c.roll = 0; c.brake = 1; }
  }
  private last = ''; private done = new Set<string>();
}
