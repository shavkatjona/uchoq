import { Vector3 } from 'three';
import type { Plane } from '../planes';
import type { Flight } from './flight';
import { Gun } from './gun';
import type { Feat } from './duel';

export const RANGE = { seconds: 90, balloons: 6, radius: 11, rockets: 6 };
/** Metres within which it is worth firing */
export const REACH = 1100;
/** The throttle to begin with: about 430 kt in level flight, 250 to 350 while turning after balloons. At full power a jet runs past them at over 500, and a late thumb bursts half as many. */
export const PACE: Record<Plane['id'], number> = { f16: 0.5, f35: 0.58, f18: 0.55, f22: 0.4 };
/** What counts is how soon a balloon can be reached: each radian the nose has to come round weighs as many metres (fitted to simulated flights) */
const TURN = 2000;
/** A party rocket: this much faster than the jet, and it always gets to its balloon */
const ROCKET = 260;

export type Balloon = { at: Vector3; colour: number };
export type Rocket = { at: Vector3; way: Vector3; speed: number; age: number; balloon: Balloon };

/**
 * An arcade game in the air: big balloons hang in front of the jet, and its gun bursts them.
 * There are also a few party rockets, each of which flies to the marked balloon by itself.
 * The rounds have the pace, the speed and the fall of the real gun; the ring shows where they will be at the marked balloon.
 */
export class Range extends Gun {
  readonly balloons: Balloon[] = Array.from({ length: RANGE.balloons }, (_, i) => ({ at: new Vector3(), colour: i }));
  readonly flying: Rocket[] = [];
  left = 0; burst = 0; rockets = 0;
  /** Said aloud on the screen: several in a row, or one from far away */
  readonly feats: Feat[] = [];
  private kept: Balloon | null = null;
  private row = 0; private since = 99;
  constructor(ground: (x: number, z: number) => number, random: () => number = Math.random) { super(ground, random); }

  start(f: Flight, gun: Plane['gun']) {
    this.arm(gun); this.kept = null;
    this.left = RANGE.seconds; this.burst = this.flying.length = 0; this.rockets = RANGE.rockets; this.feats.length = this.row = 0; this.since = 99;
    this.balloons.forEach((b, i) => this.hang(b, f, 900 + i * 420));
  }

  /** True when a round fired now would burst this balloon */
  onTarget(b: Balloon, f: Flight) {
    const far = b.at.distanceTo(f.pos);
    return far < REACH && this.aim(f, far, this.step).distanceTo(b.at) < RANGE.radius;
  }

  /** Radians from the ring to the marked balloon, when the gun reaches it */
  miss(f: Flight, out: { right: number; up: number }) {
    const b = this.marked(f), far = b.at.distanceTo(f.pos);
    return far > REACH || !this.rounds ? null : this.apart(f, this.aim(f, far, this.step), this.to.copy(b.at), out);
  }

  /** The balloon in the frame: the nearest one ahead that no rocket is already on its way to */
  marked(f: Flight) {
    let best = this.balloons[0], least = Infinity;
    for (const b of this.balloons) {
      this.to.copy(b.at).sub(f.pos);
      const far = this.to.length(), off = Math.acos(Math.max(-1, Math.min(1, this.to.dot(this.ahead.set(0, 0, -1).applyQuaternion(f.quat)) / Math.max(far, 1))));
      const rank = far + off * TURN - (b === this.kept ? 400 : 0) + (off < Math.PI / 3 ? 0 : 1e4) + (this.flying.some((r) => r.balloon === b) ? 1e5 : 0);
      if (rank < least) { best = b; least = rank; }
    }
    return (this.kept = best);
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
    this.left = Math.max(0, this.left - dt); this.since += dt;
    // A balloon has no will of its own: it goes where the air goes, which up here moves about half as fast again as over the runway.
    for (const b of this.balloons) b.at.addScaledVector(f.breeze, 1.5 * dt);
    this.shoot(dt, f, fire && this.left > 0, onShot);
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
        this.burst++; this.row = this.since < 6 ? this.row + 1 : 1; this.since = 0;
        const far = balloon.at.distanceTo(f.pos);
        if (this.row > 1) this.feats.push({ text: `${this.row} in a row! [${this.row === 2 ? 'Ikkitasi' : this.row === 3 ? 'Uch' : `${this.row} ta`} ketma-ket!]`, more: this.row > 4 ? "Unstoppable [To'xtatib bo'lmayapti]" : '', points: 0 });
        else if (hit >= 0 && far > 700) this.feats.push({ text: 'Long shot! [Uzoqdan!]', more: `${Math.round(far / 10) * 10} m`, points: 0 });
        onBurst(balloon.at.clone(), balloon.colour);
        this.hang(balloon, f, 1500 + this.random() * 1200);
        continue;
      }
      this.to.copy(balloon.at).sub(f.pos);
      const forward = this.to.dot(this.course(f));
      if (this.flying.some((r) => r.balloon === balloon)) continue;
      if (forward < -60 || this.to.length() > 5500) this.hang(balloon, f, 1400 + this.random() * 1400);
    }
    this.spend();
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
}
