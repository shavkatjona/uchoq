import { Quaternion, Vector3 } from 'three';
import type { Plane } from '../planes';
import type { Flight } from './flight';

/** Seconds a round is followed, seconds the barrels need to reach full speed, seconds to load again */
const LIFE = 2.2, SPIN = 0.3, LOAD = 5;
/** How much a metre of air slows a round, and how far from the line it may stray, radians */
const AIR = 0.0006, SPREAD = 0.004, GRAVITY = 9.81;

export type Ball = { at: Vector3; from: Vector3; move: Vector3; age: number; tracer: boolean };

/** The jet's gun. The rounds have the pace, the speed and the fall of the real one. */
export class Gun {
  readonly balls: Ball[] = [];
  shots = 0;
  /** Rounds left, and seconds until the gun is loaded again */
  rounds = 0; loading = 0;
  firing = false;
  readonly life = LIFE;
  private gun!: Plane['gun'];
  /** Where the jet was and which way it pointed over the last second and a half, newest first */
  protected readonly past: { age: number; pos: Vector3; quat: Quaternion; vel: Vector3 }[] = [];
  private spin = 0; private due = 0;
  protected readonly ahead = new Vector3(); protected readonly step = new Vector3(); protected readonly to = new Vector3(); private readonly turn = new Quaternion();

  constructor(protected readonly ground: (x: number, z: number) => number, protected readonly random: () => number = Math.random) {}

  protected arm(gun: Plane['gun']) {
    this.gun = gun; this.rounds = gun.rounds; this.loading = this.spin = this.due = this.shots = 0; this.firing = false;
    this.balls.length = this.past.length = 0;
  }

  /** Where the rounds leave the jet */
  muzzle(f: Flight, out: Vector3) { return out.fromArray(this.gun.port).applyQuaternion(f.quat).add(f.pos); }

  /** The point a round passes this far out, its fall included */
  aim(f: Flight, far: number, out: Vector3) {
    out.set(0, 0, -this.gun.speed).applyQuaternion(f.quat).add(f.vel);
    const v = out.length(), t = (Math.exp(AIR * far) - 1) / (AIR * v);
    out.multiplyScalar(far / v).add(f.pos);
    out.y -= GRAVITY * t * t / 2;
    return out;
  }

  private readonly seat = new Quaternion();
  /** Radians from the ring to what is aimed at, to the right and up as the pilot sees it. Null when either lies behind. Spoils both places */
  protected apart(f: Flight, ring: Vector3, at: Vector3, out: { right: number; up: number }) {
    this.seat.copy(f.quat).invert(); const r = ring.sub(f.pos).applyQuaternion(this.seat), j = at.sub(f.pos).applyQuaternion(this.seat);
    if (r.z > -1 || j.z > -1) return null;
    out.right = r.x / r.z - j.x / j.z; out.up = r.y / r.z - j.y / j.z;
    return out;
  }

  /** Seconds a round needs to get this far */
  protected takes(f: Flight, far: number) {
    const v = this.step.set(0, 0, -this.gun.speed).applyQuaternion(f.quat).add(f.vel).length();
    return (Math.exp(AIR * far) - 1) / (AIR * v);
  }

  /** Where a round fired this many seconds ago is now. In a turn these points trail behind the nose, like water from a hose. */
  trace(t: number, out: Vector3) {
    const i = this.past.findIndex((p) => p.age >= t);
    if (i < 0) return false;
    const a = this.past[Math.max(0, i - 1)], b = this.past[i], k = b.age > a.age ? (t - a.age) / (b.age - a.age) : 0;
    this.turn.copy(a.quat).slerp(b.quat, k);
    out.set(0, 0, -this.gun.speed).applyQuaternion(this.turn).add(this.step.copy(a.vel).lerp(b.vel, k));
    const v = out.length();
    out.multiplyScalar(Math.log(1 + AIR * v * t) / (AIR * v)).add(this.step.fromArray(this.gun.port).applyQuaternion(this.turn)).add(this.step.copy(a.pos).lerp(b.pos, k));
    out.y -= GRAVITY * t * t / 2;
    return true;
  }

  /** Fires while `fire` holds, and moves every round on its way */
  protected shoot(dt: number, f: Flight, fire: boolean, onShot: () => void) {
    for (const p of this.past) p.age += dt;
    while (this.past.length > 2 && this.past[this.past.length - 2].age > 1.5) this.past.pop();
    this.past.unshift({ age: 0, pos: f.pos.clone(), quat: f.quat.clone(), vel: f.vel.clone() });
    for (const b of this.balls) this.advance(b, dt);
    if (this.loading > 0 && (this.loading -= dt) <= 0) { this.loading = 0; this.rounds = this.gun.rounds; }
    this.firing = fire && this.rounds > 0;
    if (this.firing) {
      this.spin = Math.min(1, this.spin + dt / SPIN);
      this.due += this.gun.rate * this.spin * dt;
      for (; this.due >= 1 && this.rounds > 0; this.due--) {
        const at = this.muzzle(f, new Vector3()), stray = () => (this.random() + this.random() - 1) * SPREAD * this.gun.speed;
        const b: Ball = { at, from: at.clone(), move: new Vector3(stray(), stray(), -this.gun.speed).applyQuaternion(f.quat).add(f.vel), age: 0, tracer: this.shots % 4 === 0 };
        // Several leave within one frame, each a little further on its way.
        this.advance(b, Math.min(dt, (this.due - 1) / this.gun.rate));
        this.balls.push(b); this.shots++;
        if (!--this.rounds) this.loading = LOAD;
      }
      onShot();
    } else { this.spin = Math.max(0, this.spin - dt / 0.5); this.due = 0; }
  }

  /** Rounds that have flown their time or struck the ground */
  protected spend() {
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b.age > LIFE || b.at.y < this.ground(b.at.x, b.at.z)) this.balls.splice(i, 1);
    }
  }

  protected advance(b: Ball, dt: number) {
    b.age += dt;
    b.from.copy(b.at);
    b.move.multiplyScalar(1 / (1 + AIR * b.move.length() * dt)); b.move.y -= GRAVITY * dt;
    b.at.addScaledVector(b.move, dt);
  }

  protected near(a: Vector3, b: Vector3, p: Vector3) {
    this.step.copy(b).sub(a); this.to.copy(p).sub(a);
    const l = this.step.lengthSq(), k = l ? Math.min(1, Math.max(0, this.to.dot(this.step) / l)) : 0;
    return this.to.addScaledVector(this.step, -k).length();
  }
}
