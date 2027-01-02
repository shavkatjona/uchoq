import { Vector3 } from 'three';
import type { Flight } from './flight';

export type Flare = { at: Vector3; way: Vector3; age: number; /** A number of its own, for the flicker */ own: number };
/** What throws them: a place, a direction and a speed are enough */
export type Thrower = Pick<Flight, 'pos' | 'quat' | 'vel'>;

/** One press throws this many pairs, so many seconds apart */
const PAIRS = 4, APART = 0.25;
/** Seconds until it is fully alight and until it has burnt out. Published for this kind of flare: below ten; about five is usual at an air show. */
export const LIT = 0.16, BURN = 5;
/** About a kilogram, and blunt: the air takes half its speed within a second, and it ends up sinking at some 45 m/s. */
const AIR = 0.005, G = 9.81;

/**
 * Decoy flares. Each is a cartridge shot out of a box under the jet, downwards and a little to the side, which catches fire in the
 * wind behind it. The jet flies on, the flare is left behind, slows down hard and then sinks in a bow, dragging white smoke.
 */
export class Flares {
  readonly list: Flare[] = [];
  /** Presses left */
  left = 0;
  private more = 0; private wait = 0;

  /** `port`: where the boxes are, to the right, up and back from the jet's middle */
  constructor(private readonly port: readonly [number, number, number], private readonly random: () => number = Math.random) {}

  reset(left: number) { this.left = left; this.list.length = this.more = 0; }

  throw(f: Thrower) {
    if (!this.left) return false;
    this.left--; this.more = PAIRS - 1; this.wait = APART; this.pair(f, 0);
    return true;
  }

  private pair(f: Thrower, late: number) {
    const [x, y, z] = this.port, r = () => this.random() - 0.5;
    for (const s of [-1, 1]) {
      const way = new Vector3(s * (13 + r() * 6), -30 + r() * 6, 5 + r() * 8).applyQuaternion(f.quat).add(f.vel);
      this.list.push({ at: new Vector3(s * x, y, z).applyQuaternion(f.quat).add(f.pos).addScaledVector(f.vel, -late), way, age: 0, own: this.random() });
    }
  }

  /** Gives back how many pairs have left in this frame, for their sound */
  update(dt: number, f: Thrower) {
    let gone = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const a = this.list[i], n = Math.max(1, Math.ceil(dt / 0.03)), h = dt / n;
      for (let k = 0; k < n; k++) { a.way.multiplyScalar(1 / (1 + AIR * a.way.length() * h)); a.way.y -= G * h; a.at.addScaledVector(a.way, h); }
      if ((a.age += dt) > BURN) this.list.splice(i, 1);
    }
    for (this.wait -= dt; this.more > 0 && this.wait <= 0; this.wait += APART) { this.more--; gone++; this.pair(f, Math.min(dt, -this.wait)); }
    return gone;
  }
}
