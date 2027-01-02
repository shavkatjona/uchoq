import { Vector3 } from 'three';
import { FEET, clamp, type Flight } from './flight';
import { groundHeight } from './terrain-height';

/** Low flying over the hills: the lower and the faster, the quicker the points come, and more so where the ground rises and falls */
export const LOW = { time: 90, /** Above this height nothing is earned, metres */ roof: 120, /** Above this one the multiplier is lost */ lost: 190, most: 3, at: [12500, -15000] as const, heading: 300 * Math.PI / 180, speed: 215 };

export class Low {
  phase: 'fly' | 'done' = 'fly';
  points = 0; left = LOW.time;
  /** 1 to 3: grows while the jet stays under the roof */
  chain = 1;
  /** Points a second just now */
  rate = 0;
  /** The lowest moment, the average height under the roof, and the longest stay there */
  lowest = Infinity; stay = 0; longest = 0;
  readonly feats: { text: string; more: string; points: number }[] = [];
  private sum = 0; private under = 0; private last = 0; private skim = 0; private rested = 0; private rough = 0;

  get mean() { return this.under ? this.sum / this.under : 0; }

  start(f: Flight) {
    f.startInAir(420, LOW.speed, 0.8);
    const [x, z] = LOW.at, up = new Vector3(0, 1, 0);
    f.pos.set(x, groundHeight(x, z) + 190, z); f.vel.applyAxisAngle(up, -LOW.heading); f.quat.premultiply(f.quat.clone().setFromAxisAngle(up, -LOW.heading));
    this.phase = 'fly'; this.points = this.stay = this.longest = this.rate = this.sum = this.under = this.skim = this.rough = 0; this.rested = 9; this.left = LOW.time; this.chain = 1; this.lowest = Infinity; this.feats.length = 0;
    this.last = groundHeight(f.pos.x, f.pos.z);
  }

  /** `on`: the multiplier has reached a whole number, or was lost */
  update(dt: number, f: Flight, on: (what: 'more' | 'lost') => void) {
    if (this.phase === 'done') return;
    const h = f.heightAboveGround, climb = Math.min(25, Math.abs(groundHeight(f.pos.x, f.pos.z) - this.last) / Math.max(dt, 1e-3));
    this.last = groundHeight(f.pos.x, f.pos.z); this.rough += (climb - this.rough) * Math.min(1, dt * 0.8);
    const low = clamp((LOW.roof - h) / (LOW.roof - 25), 0, 1) ** 1.4, fast = clamp((f.speed - 90) / 150, 0, 1.4);
    this.rate = 9 * low * fast * (1 + 0.8 * clamp(this.rough / 14, 0, 1)) * this.chain;
    this.points += this.rate * dt;
    if (h < LOW.roof) {
      this.stay += dt; this.longest = Math.max(this.longest, this.stay); this.sum += h * dt; this.under += dt; this.lowest = Math.min(this.lowest, h);
      const was = Math.floor(this.chain); this.chain = Math.min(LOW.most, this.chain + dt / 12);
      if (Math.floor(this.chain) > was) { on('more'); this.feats.push({ text: `Score ×${Math.floor(this.chain)} [Ball ×${Math.floor(this.chain)}]`, more: 'stay low [pastda qoling]', points: 0 }); }
    } else if (h > LOW.lost && this.stay > 0) { if (this.chain >= 1.5) on('lost'); this.stay = 0; this.chain = 1; }
    this.rested += dt; this.skim = h < 35 ? this.skim + dt : 0;
    if (this.skim > 2 && this.rested > 14) { this.rested = this.skim = 0; this.points += 80; this.feats.push({ text: 'That was close! [Yerga tegay dedi!]', more: `${Math.max(1, Math.round(this.lowest * FEET))} ft`, points: 80 }); }
    if ((this.left -= dt) <= 0) { this.left = 0; this.phase = 'done'; this.points = Math.round(this.points); }
  }

  hint(f: Flight, desk: boolean): string {
    const h = f.heightAboveGround;
    if (LOW.time - this.left < 6) return desk ? 'Fly low: get below 330 ft with W [Past uching: W bilan 330 ft (100 metr)dan pastga tushing]' : 'Fly low: get below 330 ft [Past uching: 330 ft (100 metr)dan pastga tushing]';
    // High ground within the next four seconds comes first, and so does what the alarm has just asked for.
    for (let t = 1; t <= 4; t++) if (groundHeight(f.pos.x + f.vel.x * t, f.pos.z + f.vel.z * t) > f.pos.y + Math.min(0, f.vel.y * t) - 45) return "Hill ahead: go over it [Oldinda tepalik: ustidan oshib o'ting]";
    if (f.warned < 4) return '';
    if (h > LOW.lost) return "Too high: you're not scoring [Juda balandsiz: ball yozilmayapti]";
    if (h > LOW.roof) return 'Lower: you only score below 400 ft [Yana pastroq: 400 ft (120 metr)dan pastda ball yoziladi]';
    if (f.speed < 170) return desk ? 'Faster: hold Shift [Tezroq: Shift ni bosib turing]' : 'Faster: add throttle [Tezroq: tortqini oshiring]';
    return h > 70 ? "The lower and faster you fly, the faster you score [Qancha past va tez bo'lsangiz, ball shuncha tez o'sadi]" : '';
  }
}
