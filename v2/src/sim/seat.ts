import type { Flight } from './flight';
import { clamp, D2R } from '../maths';

/** The pilot's head on its neck: a weight on a spring, moved by what the seat does. It sinks under load, is pushed back by the burner, nods at a blow from the wheels, stays behind for a moment when a roll begins and then comes back level with the jet: it never leans into a turn.
    Two centimetres to a g and a swing of some two a second are judgements; a real neck differs from one pilot to the next. Metres and radians, in the jet's own axes. */
export class Seat {
  x = 0; y = 0; z = 0; pitch = 0; roll = 0; yaw = 0; private vx = 0; private vy = 0; private vz = 0; private vp = 0; private vr = 0; private vw = 0; private used = 1; private p = 0; private r = 0; private seam = 0; private main = 0; private n = [0, 0, 0, 0]; private seed = 11;
  constructor(private quiet = 1) {}
  clear() { this.x = this.y = this.z = this.pitch = this.roll = this.yaw = this.vx = this.vy = this.vz = this.vp = this.vr = this.vw = this.p = this.r = 0; this.used = 1; this.n.fill(0); }
  private rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 1073741823.5 - 1; }
  step(dt: number, f: Flight) {
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n, Q = this.quiet, v = f.vel.length(), p = -f.w.z, r = -f.w.y, dp = clamp((p - this.p) / Math.max(dt, .004), -14, 14), dr = clamp((r - this.r) / Math.max(dt, .004), -4, 4); this.p = p; this.r = r; if (dt <= 0) return;
    // lumps of torn air, the runway's grain and the burner standing on the brakes, all without a beat of their own
    const rough = Q * (f.buffet * 1.0 + (f.onGround ? .05 * clamp(v / 12) + .30 * clamp(v / 85) : 0) + .05 * f.engines[0].burn * (f.onGround ? 1 : .35));
    if (f.onGround && v > .5) { /* the nose wheel goes over the seam first, then the main wheels */ const back = (f.seam + 70 - (f.s.main[1] - f.s.nose[0])) % 7, k = Q * clamp(v / 40, .15, 1); if (f.seam < this.seam && f.wow[0]) { this.vy += .016 * k; this.vp -= .05 * k; } if (back < this.main) { this.vy += .016 * k; this.vp += .025 * k; } this.seam = f.seam; this.main = back; }
    for (let i = 0; i < n; i++) {
      const k = 1 - Math.exp(-h * 95), N = this.n; for (let j = 0; j < 4; j++) N[j] += (this.rnd() * 5 - N[j]) * k; const S = (x: number, v: number, a: number, w: number, d: number) => v + (a - w * w * x - 2 * d * w * v) * h;
      this.used += (f.nz - this.used) * (1 - Math.exp(-h * 1.1)); const load = clamp(f.nz - 1, -4, 9), soft = load / (1 + Math.abs(load) * .13);
      this.vx = S(this.x, this.vx, -clamp(f.ny, -1.5, 1.5) * 8.5 * Q + N[0] * rough * 2.4, 19, .45); this.x += this.vx * h; this.vy = S(this.y, this.vy, -soft * 5.2 * Q + N[1] * rough * 5, 19, .42); this.y += this.vy * h; this.vz = S(this.z, this.vz, clamp(f.nx, -2, 2) * 9 * Q + N[2] * rough * 1.5, 18, .5); this.z += this.vz * h;
      this.vp = S(this.pitch, this.vp, (-clamp(f.nz - this.used, -3, 4) * 1.25 + clamp(f.nx, -2, 2) * 1.6) * Q + N[3] * rough * 1.5, 13, .5); this.pitch += this.vp * h; this.vr = S(this.roll, this.vr, dp * .55 * Q + N[0] * rough * .9, 12, .6); this.roll += this.vr * h; this.vw = S(this.yaw, this.vw, dr * .8 * Q, 12, .6); this.yaw += this.vw * h;
    }
    this.y = clamp(this.y, -.075, .05); this.x = clamp(this.x, -.05, .05); this.z = clamp(this.z, -.06, .05); const a = 3 * D2R; this.pitch = clamp(this.pitch, -a, a); this.roll = clamp(this.roll, -a, a); this.yaw = clamp(this.yaw, -a, a);
  }
}
