import { Vector3 } from 'three';
import type { Flight } from './flight';

export const RANGE = { seconds: 90, balloons: 6, radius: 11 };
/** Balls a second, their speed in metres a second, and for how long they fly */
const RATE = 12, SPEED = 900, LIFE = 2;

export type Balloon = { at: Vector3; colour: number };
export type Ball = { at: Vector3; from: Vector3; move: Vector3; age: number };

/**
 * An arcade game in the air: big balloons hang in front of the jet, and glowing balls burst them.
 * The balls fly straight and there is nothing to lead: what the ring covers is what they hit.
 */
export class Range {
  readonly balloons: Balloon[] = Array.from({ length: RANGE.balloons }, (_, i) => ({ at: new Vector3(), colour: i }));
  readonly balls: Ball[] = [];
  left = 0; burst = 0; shots = 0;
  private wait = 0;
  private readonly ahead = new Vector3(); private readonly step = new Vector3(); private readonly to = new Vector3();

  constructor(private readonly ground: (x: number, z: number) => number, private readonly random: () => number = Math.random) {}

  start(f: Flight) {
    this.left = RANGE.seconds; this.burst = this.shots = 0; this.wait = 0; this.balls.length = 0;
    this.balloons.forEach((b, i) => this.hang(b, f, 900 + i * 420));
  }

  /** Where the balls go: the way the nose points, carried along with the jet */
  aim(f: Flight, out: Vector3) { return out.set(0, 0, -SPEED).applyQuaternion(f.quat).add(f.vel); }

  update(dt: number, f: Flight, fire: boolean, onShot: () => void, onBurst: (at: Vector3, colour: number) => void) {
    this.left = Math.max(0, this.left - dt);
    for (const b of this.balls) {
      b.age += dt;
      b.from.copy(b.at); b.at.addScaledVector(b.move, dt);
    }
    this.wait = Math.max(0, this.wait - dt);
    if (fire && this.wait === 0 && this.left > 0) {
      this.wait = 1 / RATE; this.shots++;
      const at = new Vector3(0, -0.6, -7).applyQuaternion(f.quat).add(f.pos);
      this.balls.push({ at, from: at.clone(), move: this.aim(f, new Vector3()), age: 0 });
      onShot();
    }
    for (const balloon of this.balloons) {
      const hit = this.balls.findIndex((b) => this.near(b.from, b.at, balloon.at) < RANGE.radius + 7);
      if (hit >= 0) {
        this.balls.splice(hit, 1);
        this.burst++;
        onBurst(balloon.at.clone(), balloon.colour);
        this.hang(balloon, f, 1500 + this.random() * 1200);
        continue;
      }
      this.to.copy(balloon.at).sub(f.pos);
      const forward = this.to.dot(this.course(f));
      if (forward < -60 || this.to.length() > 5500) this.hang(balloon, f, 1400 + this.random() * 1400);
    }
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b.age > LIFE || b.at.y < this.ground(b.at.x, b.at.z)) this.balls.splice(i, 1);
    }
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
