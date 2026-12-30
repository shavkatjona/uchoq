import { Quaternion, Vector3 } from 'three';
import type { Plane } from '../planes';
import type { Flight } from './flight';

export const RANGE = { seconds: 90, balloons: 6, radius: 11, rockets: 6 };
/** Seconds a round is followed, seconds the barrels need to reach full speed, seconds to load again */
const LIFE = 2.2, SPIN = 0.3, LOAD = 5;
/** How much a metre of air slows a round, and how far from the line it may stray, radians */
const AIR = 0.0006, SPREAD = 0.004, GRAVITY = 9.81;
/** Metres within which it is worth firing */
export const REACH = 1100;
/** A party rocket: this much faster than the jet, and it always gets to its balloon */
const ROCKET = 260;

export type Balloon = { at: Vector3; colour: number };
export type Ball = { at: Vector3; from: Vector3; move: Vector3; age: number; tracer: boolean };
export type Rocket = { at: Vector3; way: Vector3; speed: number; age: number; balloon: Balloon };

/**
 * An arcade game in the air: big balloons hang in front of the jet, and its gun bursts them.
 * There are also a few party rockets, each of which flies to the marked balloon by itself.
 * The rounds have the pace, the speed and the fall of the real gun; the ring shows where they will be at the marked balloon.
 */
export class Range {
  readonly balloons: Balloon[] = Array.from({ length: RANGE.balloons }, (_, i) => ({ at: new Vector3(), colour: i }));
  readonly balls: Ball[] = [];
  readonly flying: Rocket[] = [];
  left = 0; burst = 0; shots = 0; rockets = 0;
  /** Rounds left, and seconds until the gun is loaded again */
  rounds = 0; loading = 0;
  firing = false;
  readonly life = LIFE;
  private gun!: Plane['gun'];
  /** Where the jet was and which way it pointed over the last second and a half, newest first */
  private readonly past: { age: number; pos: Vector3; quat: Quaternion; vel: Vector3 }[] = [];
  private spin = 0; private due = 0;
  private readonly ahead = new Vector3(); private readonly step = new Vector3(); private readonly to = new Vector3(); private readonly turn = new Quaternion();

  constructor(private readonly ground: (x: number, z: number) => number, private readonly random: () => number = Math.random) {}

  start(f: Flight, gun: Plane['gun']) {
    this.gun = gun; this.rounds = gun.rounds; this.loading = this.spin = this.due = 0; this.firing = false;
    this.left = RANGE.seconds; this.burst = this.shots = 0; this.balls.length = this.flying.length = this.past.length = 0; this.rockets = RANGE.rockets;
    this.balloons.forEach((b, i) => this.hang(b, f, 900 + i * 420));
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

  /** True when a round fired now would burst this balloon */
  onTarget(b: Balloon, f: Flight) {
    const far = b.at.distanceTo(f.pos);
    return far < REACH && this.aim(f, far, this.step).distanceTo(b.at) < RANGE.radius;
  }

  /** The balloon in the frame: the nearest one ahead that no rocket is already on its way to */
  marked(f: Flight) {
    let best = this.balloons[0], least = Infinity;
    for (const b of this.balloons) {
      this.to.copy(b.at).sub(f.pos);
      const far = this.to.length(), ahead = this.to.dot(this.ahead.set(0, 0, -1).applyQuaternion(f.quat)) > far * 0.5;
      const rank = far + (ahead ? 0 : 1e4) + (this.flying.some((r) => r.balloon === b) ? 1e5 : 0);
      if (rank < least) { best = b; least = rank; }
    }
    return best;
  }

  /** Lets a rocket go at the marked balloon; false when there are none left */
  launch(f: Flight) {
    if (!this.rockets || !this.left) return false;
    const balloon = this.marked(f);
    this.rockets--;
    this.flying.push({ at: new Vector3(1.5, -2.2, -4).applyQuaternion(f.quat).add(f.pos), way: new Vector3(0, 0, -1).applyQuaternion(f.quat), speed: f.vel.length() + ROCKET, age: 0, balloon });
    return true;
  }

  update(dt: number, f: Flight, fire: boolean, onShot: () => void, onBurst: (at: Vector3, colour: number) => void) {
    this.left = Math.max(0, this.left - dt);
    for (const p of this.past) p.age += dt;
    while (this.past.length > 2 && this.past[this.past.length - 2].age > 1.5) this.past.pop();
    this.past.unshift({ age: 0, pos: f.pos.clone(), quat: f.quat.clone(), vel: f.vel.clone() });
    for (const b of this.balls) this.fly(b, dt);
    if (this.loading > 0 && (this.loading -= dt) <= 0) { this.loading = 0; this.rounds = this.gun.rounds; }
    this.firing = fire && this.rounds > 0 && this.left > 0;
    if (this.firing) {
      this.spin = Math.min(1, this.spin + dt / SPIN);
      this.due += this.gun.rate * this.spin * dt;
      for (; this.due >= 1 && this.rounds > 0; this.due--) {
        const at = this.muzzle(f, new Vector3()), stray = () => (this.random() + this.random() - 1) * SPREAD * this.gun.speed;
        const b: Ball = { at, from: at.clone(), move: new Vector3(stray(), stray(), -this.gun.speed).applyQuaternion(f.quat).add(f.vel), age: 0, tracer: this.shots % 4 === 0 };
        // Several leave within one frame, each a little further on its way.
        this.fly(b, Math.min(dt, (this.due - 1) / this.gun.rate));
        this.balls.push(b); this.shots++;
        if (!--this.rounds) this.loading = LOAD;
      }
      onShot();
    } else { this.spin = Math.max(0, this.spin - dt / 0.5); this.due = 0; }
    const reached = new Set<Balloon>();
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const r = this.flying[i];
      r.age += dt;
      this.to.copy(r.balloon.at).sub(r.at);
      const far = this.to.length();
      if (far < r.speed * dt + RANGE.radius) { reached.add(r.balloon); this.flying.splice(i, 1); continue; }
      r.way.lerp(this.to.divideScalar(far), Math.min(1, dt * (1 + r.age * 8))).normalize();
      r.at.addScaledVector(r.way, r.speed * dt);
      if (r.age > 8) this.flying.splice(i, 1);
    }
    for (const balloon of this.balloons) {
      const hit = this.balls.findIndex((b) => this.near(b.from, b.at, balloon.at) < RANGE.radius + 4);
      if (hit >= 0 || reached.has(balloon) || (!f.onGround && this.near(this.past[1]?.pos ?? f.pos, f.pos, balloon.at) < RANGE.radius + 3)) {
        if (hit >= 0) this.balls.splice(hit, 1);
        this.burst++;
        onBurst(balloon.at.clone(), balloon.colour);
        this.hang(balloon, f, 1500 + this.random() * 1200);
        continue;
      }
      this.to.copy(balloon.at).sub(f.pos);
      const forward = this.to.dot(this.course(f));
      if (this.flying.some((r) => r.balloon === balloon)) continue;
      if (forward < -60 || this.to.length() > 5500) this.hang(balloon, f, 1400 + this.random() * 1400);
    }
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b.age > LIFE || b.at.y < this.ground(b.at.x, b.at.z)) this.balls.splice(i, 1);
    }
  }

  private fly(b: Ball, dt: number) {
    b.age += dt;
    b.from.copy(b.at);
    b.move.multiplyScalar(1 / (1 + AIR * b.move.length() * dt)); b.move.y -= GRAVITY * dt;
    b.at.addScaledVector(b.move, dt);
  }

  private course(f: Flight) {
    this.ahead.copy(f.vel).setY(0);
    return this.ahead.lengthSq() > 1 ? this.ahead.normalize() : this.ahead.set(0, 0, -1);
  }

  /** Hangs a balloon ahead of the jet, a little to one side, and never close to the ground. */
  private hang(b: Balloon, f: Flight, far: number) {
    const c = this.course(f), side = (this.random() - 0.5) * far * 0.6;
    b.at.set(f.pos.x + c.x * far - c.z * side, 0, f.pos.z + c.z * far + c.x * side);
    b.at.y = Math.max(this.ground(b.at.x, b.at.z) + 180, Math.min(f.pos.y, 3000) + (this.random() - 0.5) * 220);
  }

  private near(a: Vector3, b: Vector3, p: Vector3) {
    this.step.copy(b).sub(a); this.to.copy(p).sub(a);
    const l = this.step.lengthSq(), k = l ? Math.min(1, Math.max(0, this.to.dot(this.step) / l)) : 0;
    return this.to.addScaledVector(this.step, -k).length();
  }
}
