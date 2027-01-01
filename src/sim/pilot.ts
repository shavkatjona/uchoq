import { clamp, type Flight } from './flight';

/** The runway is laid in pieces this long, with a tar joint between them (the same as in the picture) */
const JOINT = 45;
/** From the middle of the jet to its front wheel, metres */
const NOSE = 4;

/** Uneven motion without a beat of its own, -1..1; `k` tells one use from another */
export function wobble(t: number, k: number) {
  const at = (n: number) => { const s = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  return at(i) * (1 - u) + at(i + 1) * u;
}

/** What the flight does to the person in the seat: sight that fails under load, a head on a neck, wheels that knock. */
export class Pilot {
  /** 0 clear .. 1: colours gone, only the middle still seen */
  grey = 0;
  /** The same for a push over the top, when the blood goes to the head */
  red = 0;
  /** 0..1: how near the pilot is to fainting, and the seconds without senses still to go */
  tired = 0; out = 0;
  /** 0..1: how hard the pilot has to strain, which is heard in the breath */
  strain = 0;
  /** Pixels at scale 1: the head sunk by the load, thrown down by a knock, left behind by a roll */
  sag = 0; jolt = 0; sway = 0;
  /** The load beside what the body has got used to: a bump in the air, in G */
  bump = 0;
  /** Less for those whose device asks for a still picture */
  nods = 1;
  /** G that the eyes bear less after a push */
  private light = 0;
  private used = 1; private sink = 0; private knocked = 0; private slow = 0;
  private front = 0; private main = 0; private raised = false;

  reset(f: Flight) {
    this.bump = 0; this.used = f.load;
    this.light = this.tired = this.out = this.grey = this.red = this.strain = this.sag = this.jolt = this.sway = this.sink = this.knocked = this.slow = 0;
    this.front = piece(f.pos.z - NOSE); this.main = piece(f.pos.z); this.raised = false;
  }

  /** A blow from below, in m/s */
  knock(hit: number) { this.knocked += 70 + 135 * Math.min(hit, 6); }

  /** `felt` hears of each knock of the wheels: 0..1, and whether it was the front wheel coming down */
  update(dt: number, f: Flight, felt: (force: number, nose: boolean) => void = () => {}) {
    // Body and suit hold about six G; straining against it adds up to four more, and that tires. So a fresh pilot at nine G loses the edges
    // and keeps the middle, and it closes in as the strength goes: who sees it close is about to faint (Air & Space Forces Magazine,
    // "G-Lock and the Fighter Jock", 1991; how much of the sight goes at which G is a guess).
    // It never gets quite dark, so that the player always knows where the jet is going.
    // Who keeps pulling near nine G for about a quarter of a minute faints, and flies on without hands for some seconds.
    // Blood that has gone to the head under a push makes the heart slow down; pulled hard right after it, a pilot loses sight sooner. Ten seconds
    // at 0, -1 and -3 G each cost more, and some were close to fainting at 2.8 G after the last (T-7 flights, in the Indian Journal of Aerospace
    // Medicine). Nothing says how much by G: the share here is a guess, and so are its ten seconds to pass.
    const light = clamp(1 - f.load, 0, 4) * 0.75;
    this.light += (light - this.light) * (1 - Math.exp(-dt / (light > this.light ? 4 : 10)));
    const loss = clamp((f.load - 5.9 + this.light) / 3.1, 0, 1) - clamp((f.load - 5.9) / 3.1, 0, 1) * 0.55 * (1 - this.tired), push = clamp((-f.load - 0.8) / 2, 0, 1);
    this.grey += (loss - this.grey) * (1 - Math.exp(-dt / (loss > this.grey ? 1.9 : 0.8)));
    this.red += (push - this.red) * (1 - Math.exp(-dt / (push > this.red ? 1.2 : 0.7)));
    if (this.out > 0) this.out = Math.max(0, this.out - dt);
    else if ((this.tired = clamp(this.tired + (f.load > 7 ? (f.load - 6.5) / 2.3 / 15 : -0.12) * dt, 0, 1)) >= 1) { this.out = 4.5; this.tired = 0.3; }
    if (this.out > 0) this.grey = 1;
    this.strain += (clamp((f.load - 3.2) / 3, 0, 1) - this.strain) * (1 - Math.exp(-dt * 3));

    if (f.onGround) {
      const { pitch } = f.attitude(), pace = Math.min(f.speed / 75, 1);
      if (pitch > 0.035) this.raised = true;
      else if (this.raised && pitch < 0.008) { this.raised = false; this.knock(0.5); felt(0.6, true); }
      const front = piece(f.pos.z - NOSE), main = piece(f.pos.z);
      if (f.onPavement() && f.speed > 4) {
        if (front !== this.front && !this.raised) { this.knocked += 26 * pace; felt(0.2 + 0.35 * pace, false); }
        if (main !== this.main) { this.knocked += 40 * pace; felt(0.3 + 0.7 * pace, false); }
      }
      this.front = front; this.main = main;
    } else this.raised = f.attitude().pitch > 0.035;

    // A steady load only presses; what the head nods to are the small quick changes of rough air.
    this.used += (f.load - this.used) * (1 - Math.exp(-dt / 0.5)); this.bump = f.onGround ? 0 : f.load - this.used;
    // Small equal steps: a spring would fly apart in one long frame
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, load = clamp(f.load - 1, -3, 8) * 2.4 + clamp(this.bump, -0.4, 0.4) * 11 * this.nods;
    for (let i = 0; i < n; i++) {
      this.sink += ((load - this.sag) * 130 - this.sink * 13) * h; this.sag += this.sink * h;
      this.knocked += (-this.jolt * 260 - this.knocked * 13) * h; this.jolt += this.knocked * h;
    }
    this.slow += (f.rates.roll - this.slow) * (1 - Math.exp(-dt * 3));
    this.sway += (clamp(f.rates.roll - this.slow, -2, 2) * 9 - this.sway) * (1 - Math.exp(-dt * 10));
  }
}

const piece = (z: number) => Math.floor(z / JOINT - 0.5);
