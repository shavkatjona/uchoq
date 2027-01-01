import type { Flight } from '../sim/flight';
import { clamp, lerp, smooth, toward } from '../maths';

/** What the tail, ailerons, rudders and spoilers show, in degrees. The computer's wish goes through rams that need time (some 70 degrees a second), slow air asks for larger movements than fast air,
    and the computer never rests: in rough air and on the approach the tails work all the time. How busy they are is a judgement from films of these jets. Trailing edge down is plus. */
export class Surfaces {
  stabL = 0; stabR = 0; ailL = 0; ailR = 0; flapL = 0; flapR = 0; rud = 0; spoilL = 0; spoilR = 0; private nz = 1;
  clear() { this.stabL = this.stabR = this.ailL = this.ailR = this.flapL = this.flapR = this.rud = this.spoilL = this.spoilR = 0; this.nz = 1; }
  step(dt: number, f: Flight) {
    if (!f.hyd) return; const id = f.s.id, f14 = id === 'f14', f22 = id === 'f22', still = f.onGround ? 1 - smooth(25, 60, f.tas) : 0, big = clamp(Math.sqrt(9000 / Math.max(f.qbar, 900)), .35, 1.9), aDeg = f.onGround ? 0 : clamp(f.alpha * 57.3, -5, 25);
    this.nz += (f.nz - this.nz) * (1 - Math.exp(-dt * 1.6)); const air = f.onGround ? 0 : 1, nod = clamp((f.nz - this.nz) * 4 + f.w.x * 14, -1, 1) * 3.5 * big * air, lean = clamp(-f.w.z * 1.4, -1, 1) * 3 * big * air, yaw = clamp(f.beta * 30 - f.w.y * 2, -1, 1) * 4 * big * air;
    // standing still the stick moves everything to its end, as in the check before taxi; in flight only as far as the air asks for
    const e = lerp(f.elev * clamp(.8 + .5 * big), clamp(f.c.pitch), still), a = lerp(clamp(f.ail * (.45 + .5 * big), -1, 1), clamp(f.c.roll, -1, 1), still), pitch = -(f.c.pitch < 0 && still > .5 ? f.c.pitch : e) * (e < 0 || f.c.pitch < 0 && still > .5 ? 13 : 26) + nod - (f14 ? .5 * Math.max(0, aDeg - 2) : 0), r = a * (f14 ? 9 : 5) + lean * .5;
    const go = (k: 'stabL' | 'stabR' | 'ailL' | 'ailR' | 'flapL' | 'flapR' | 'rud' | 'spoilL' | 'spoilR', to: number, rate: number) => { this[k] = toward(this[k], to, rate * dt); };
    const out = f22 ? Math.max(f.dump, f.sb) : 0, thick = f.mach > 1 ? .35 : 1, ail = (a * 20 + lean) * thick; go('stabL', clamp(pitch + r, -30, 16), 70); go('stabR', clamp(pitch - r, -30, 16), 70); go('ailL', ail - out * 24, 90); go('ailR', -ail - out * 24, 90);
    const fl = f.flap * (f14 ? 35 : 20), share = f14 ? 0 : f22 ? .45 : 0, down = f22 ? f.sb * (1 - f.dump) * 18 : 0; go('flapL', fl + down + ail * share, 60); go('flapR', fl + down - ail * share, 60); go('rud', clamp(lerp(f.rud, f.c.yaw, still) * 24 * clamp(big, .3, 1) - yaw, -28, 28), 90);
    const sp = f14 && f.sweep < 57 ? a * 50 : 0, flat = f14 ? f.dump * 55 : 0; go('spoilL', Math.max(flat, -sp), 180); go('spoilR', Math.max(flat, sp), 180);
  }
}
