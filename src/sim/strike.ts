import { Vector3 } from 'three';
import type { Flight } from './flight';
import { RUN, floor, gorge, middle } from './gorge';
import { groundHeight, setGorge } from './terrain-height';

export const STRIKE = { seconds: 110, bombs: 2 };
/** Above this height over the floor of the gorge the radar sees the jet, and after so many seconds in all it knows for sure */
const CEILING = 330, SEEN = 5;
/** A bomb can steer this far to the side of where it would have fallen, in metres. It bursts a target this near. */
const STEER = 170, BLAST = 45, G = 9.81;

export type Bomb = { at: Vector3; way: Vector3; help: Vector3 };
export type Lost = 'seen' | 'late' | 'missed';

/**
 * The gorge mission: low between the walls where the radar cannot see, up over a ridge, a bomb on the target at the bottom
 * of the bowl behind it, then a hard pull over the far wall and home. The target is an empty bunker on a practice ground.
 */
export class Strike {
  phase: 'run' | 'attack' | 'home' | 'done' | 'lost' = 'run';
  readonly target = new Vector3();
  readonly bombs: Bomb[] = [];
  readonly spot = new Vector3();
  left = 0; carried = 0; seen = 0; pull = 0; near = Infinity;
  /** Metres from the target at which the last hit fell, and why the mission was lost */
  why: Lost = 'late';
  visible = false;

  start(f: Flight) {
    setGorge(gorge());
    this.target.set(middle(RUN.target), 0, RUN.target); this.target.y = groundHeight(this.target.x, this.target.z);
    this.phase = 'run'; this.left = STRIKE.seconds; this.carried = STRIKE.bombs; this.bombs.length = 0;
    this.seen = this.pull = 0; this.near = Infinity; this.visible = false;
    f.startInAir(0, 225, 0.72);
    const z = RUN.start, way = new Vector3(middle(z + 60) - middle(z - 60), 0, 120).normalize();
    f.pos.set(middle(z), floor(z) + 170, z);
    f.vel.copy(way).multiplyScalar(225);
    f.quat.setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-way.x, -way.z));
  }

  /** Where a bomb let go now would fall, at the height of the target */
  fall(f: Flight, out: Vector3) {
    const down = f.pos.y - this.target.y, t = (f.vel.y + Math.sqrt(Math.max(0, f.vel.y ** 2 + 2 * G * down))) / G;
    out.copy(f.pos).addScaledVector(f.vel, t); out.y = this.target.y;
    return t;
  }

  /** True while a bomb let go now would reach the target */
  ready(f: Flight) {
    return this.phase === 'attack' && this.carried > 0 && f.pos.y > this.target.y + 40 && (this.fall(f, this.spot), this.spot.distanceTo(this.target) < STEER);
  }

  drop(f: Flight) {
    if (!this.carried || (this.phase !== 'run' && this.phase !== 'attack')) return false;
    this.carried--;
    const t = Math.max(this.fall(f, this.spot), 0.1), help = this.target.clone().sub(this.spot);
    // Within reach its fins bring it onto the target; otherwise it simply falls.
    if (help.length() < STEER) help.divideScalar(t); else help.set(0, 0, 0);
    this.bombs.push({ at: f.pos.clone().add(new Vector3(0, -2, 0).applyQuaternion(f.quat)), way: f.vel.clone(), help });
    return true;
  }

  update(dt: number, f: Flight, onBurst: (at: Vector3, hit: boolean) => void) {
    if (this.phase === 'done' || this.phase === 'lost') return;
    this.pull = Math.max(this.pull, f.load);
    if (this.phase !== 'home') this.left = Math.max(0, this.left - dt);
    const z = f.pos.z;
    this.visible = this.phase === 'run' && z < RUN.ridge - 500 && (f.pos.y > floor(z) + CEILING || Math.abs(f.pos.x - middle(z)) > 1100);
    this.seen = Math.min(1, Math.max(0, this.seen + (this.visible ? dt : -dt * 0.5) / SEEN));
    if (this.phase === 'run' && z > RUN.ridge - 300) this.phase = 'attack';

    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      // Small steps, so that at any frame rate it meets the ground and not the inside of a hill
      const n = Math.ceil(dt / 0.02);
      for (let k = 0; k < n; k++) {
        b.at.addScaledVector(b.way, dt / n).addScaledVector(b.help, dt / n); b.at.y -= G * (dt / n) ** 2 / 2; b.way.y -= G * dt / n;
        const ground = groundHeight(b.at.x, b.at.z);
        if (b.at.y > ground) continue;
        b.at.y = ground;
        const away = b.at.distanceTo(this.target), hit = away < BLAST;
        this.bombs.splice(i, 1);
        if (hit) { this.near = Math.min(this.near, away); this.phase = 'home'; }
        onBurst(b.at, hit);
        break;
      }
    }

    if (this.phase === 'home') { if (z > RUN.home || Math.hypot(f.pos.x - this.target.x, z - this.target.z) > 6000) this.phase = 'done'; return; }
    if (this.seen >= 1) this.lose('seen');
    else if (this.bombs.length) return;
    else if (!this.carried || z > RUN.wall + 400) this.lose('missed');
    else if (!this.left) this.lose('late');
  }

  private lose(why: Lost) { this.phase = 'lost'; this.why = why; }

  hint(f: Flight, desk: boolean, elapsed: number) {
    if (this.visible) return 'Radar ko\'ryapti! Pastroq uching';
    if (this.phase === 'home') return f.pos.z < RUN.wall + 300 ? (desk ? 'Tegdi! S ni bosib turing, tog\' ustidan chiqing' : 'Tegdi! Dastakni pastga torting, tog\' ustidan chiqing') : 'Tog\'dan chiqdingiz, to\'g\'ri uching';
    if (this.phase === 'attack') return this.bombs.length ? (desk ? 'Tashlandi! Endi S: tepaga' : 'Tashlandi! Endi tepaga torting') : this.ready(f) ? (desk ? 'Hozir! R ni bosing' : 'Hozir! Tashlashni bosing') : "Doirachani nishonga olib boring";
    if (f.pos.z > RUN.ridge - 2600) return "Oldinda do'nglik: ustidan oshib o'ting, nishon orqasida";
    if (elapsed < 7) return "Yashil ramkalar ichidan, tog' orasida past uching";
    return elapsed < 14 ? "Balandga chiqmang: radar ko'radi" : '';
  }
}
