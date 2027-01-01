import { Quaternion, Vector3 } from 'three';
import { clamp, type Flight } from './flight';
import { CROSSINGS, RUN, floor, gorge, met, middle } from './gorge';
import { pathHeight } from './strike';
import { setGorge } from './terrain-height';

/** Rings, metres from the first to the last, half the width of a ring, and what a missed one costs in seconds */
export const RACE = { rings: 15, from: -46_700, to: -31_200, radius: 46, fine: 3 } as const;
/** About 390 kt: a simulated thumb missed 8 of 14 rings at 430 kt and 4 or 5 of a dozen at 330 */
const HASTY = 200;
/** About 490 kt */
const WILD = 250;
/** Seconds between two saved places of the ghost, and numbers for each: place in decimetres, turn in thousandths */
const EVERY = 0.2, PER = 7;
/** The fastest flight: its time, what the clock said at each ring, and its way */
export interface Best { time: number; at: number[]; way: number[] }
export interface Ring { at: Vector3; way: Vector3; /** 0 ahead, 1 flown through, 2 missed */ state: 0 | 1 | 2; /** Half its width, metres */ wide: number }
/** The first bends are learnt on larger rings: a late thumb passes 50 to 65 m beside their middle */
const EARLY = 7, LARGE = 64;

/** In the bends the rings lie where a jet at full speed really comes round, metres from the middle of the gorge */
const BENDS: Partial<Record<number, number>> = { 2: -36, 4: 8, 6: -48, 8: -8 };
const UP = new Vector3(0, 1, 0);

/** Fifteen rings through the winter gorge, over the ridge and out over the far wall, against the clock and against one's own best flight. */
export class Race {
  phase: 'wait' | 'run' | 'done' = 'wait';
  readonly rings: Ring[] = Array.from({ length: RACE.rings }, (_, i) => {
    const z = RACE.from + (RACE.to - RACE.from) * i / (RACE.rings - 1), near = Math.min(...CROSSINGS.map((c) => Math.abs(c.z - z)));
    // To the left and to the right of the middle in turn, but straight on where a bridge is near and at the two ends
    const aside = near < 700 || !i || i === RACE.rings - 1 || Math.abs(z - RUN.target) < 1200 ? 0 : BENDS[i] ?? (i % 2 ? 1 : -1) * 24;
    const way = new Vector3(middle(z + 40) - middle(z - 40), pathHeight(z + 40) - pathHeight(z - 40), 80).normalize();
    return { at: new Vector3(middle(z) + aside, pathHeight(z), z), way, state: 0 as const, wide: i && i < EARLY ? LARGE : RACE.radius };
  });
  next = 0;
  /** Seconds since the first ring, with the fines */
  time = 0; missed = 0; fast = 0;
  /** Speed now, m/s. Above `HASTY` the bends between the rings are too tight for most hands */
  private speed = 0;
  readonly at: number[] = [];
  /** Seconds behind (+) or ahead (-) of the best flight at the last ring, and how long ago that was */
  gap: number | null = null; since = 9;
  best: Best | null = null;
  readonly ghost = { on: false, pos: new Vector3(), quat: new Quaternion() };
  private way: number[] = []; private raw = 0; private readonly was = new Vector3(); private readonly to = new Vector3(); private readonly other = new Quaternion();

  start(f: Flight, best: Best | null) {
    setGorge(gorge());
    this.phase = 'wait'; this.next = this.time = this.raw = this.missed = this.fast = 0; this.gap = null; this.since = 9; this.best = best;
    this.at.length = this.way.length = 0; this.ghost.on = false;
    for (const r of this.rings) r.state = 0;
    // The nose already points at the first ring, so that the race begins well even for somebody who is still looking for the stick.
    const z = RUN.start, first = this.rings[0].at, x = middle(z), way = new Vector3(first.x - x, 0, first.z - z).normalize();
    f.startInAir(0, 185, 0.6);
    f.pos.set(x, Math.max(floor(z) + 120, first.y + 6), z); f.vel.copy(way).multiplyScalar(185); f.quat.setFromAxisAngle(UP, Math.atan2(-way.x, -way.z));
    this.was.copy(f.pos);
  }

  /** The way from ring to ring at a place along the gorge: it bends as the gorge does, and passes through the middle of every ring */
  line(z: number, out: Vector3) {
    const u = clamp((z - RACE.from) / (RACE.to - RACE.from) * (RACE.rings - 1), 0, RACE.rings - 1.001), i = Math.floor(u), t = u - i, a = this.rings[i].at, b = this.rings[i + 1].at, aside = a.x - middle(a.z);
    return out.set(middle(z) + aside + (b.x - middle(b.z) - aside) * t * t * (3 - 2 * t), pathHeight(z), z);
  }

  get ring() { return this.rings[Math.min(this.next, RACE.rings - 1)]; }

  /** What happened: a ring flown through, or one passed outside of it */
  update(dt: number, f: Flight, on: (what: 'through' | 'missed') => void) {
    if (this.phase === 'done') return;
    if (met(this.was, f.pos)) f.crash = 'bridge';
    this.since += dt; this.speed = f.speed; this.fast = Math.max(this.fast, f.speed);
    let left = dt;
    const r = this.ring, a = this.to.copy(this.was).sub(r.at).dot(r.way), b = this.to.copy(f.pos).sub(r.at).dot(r.way);
    if (a < 0 && b >= 0) {
      // The moment of the crossing lies between two frames.
      const k = a / (a - b), through = this.to.copy(this.was).lerp(f.pos, k).distanceTo(r.at) < r.wide;
      if (this.phase === 'run') { this.time += dt * k; this.raw += dt * k; }
      if (this.phase === 'run' || through) {
        r.state = through ? 1 : 2; left = dt * (1 - k);
        if (this.phase === 'wait') this.phase = 'run';
        if (!through) { this.missed++; this.time += RACE.fine; }
        this.at.push(this.time); this.since = 0;
        this.gap = this.best && this.next ? this.time - this.best.at[this.next] : null;
        on(through ? 'through' : 'missed');
        if (++this.next >= RACE.rings) { this.phase = 'done'; this.was.copy(f.pos); return; }
      }
    }
    // Without the first ring no time runs, so whoever flies past it starts there all the same.
    if (this.phase === 'wait' && b > 60) { this.phase = 'run'; r.state = 2; this.missed++; this.time = RACE.fine; this.at.push(this.time); this.since = 0; this.next = 1; on('missed'); }
    if (this.phase === 'run') {
      if (left !== dt || a >= 0 || b < 0) { this.time += left; this.raw += left; }
      while (this.way.length / PER * EVERY <= this.raw) { const { x, y, z, w } = f.quat; this.way.push(...[f.pos.x, f.pos.y, f.pos.z].map((n) => Math.round(n * 10)), ...[x, y, z, w].map((n) => Math.round(n * 1000))); }
      this.haunt();
    }
    this.was.copy(f.pos);
  }

  /** The best flight, at the place where it was after as many seconds */
  private haunt() {
    const w = this.best?.way, u = this.raw / EVERY, i = Math.floor(u), n = w ? w.length / PER : 0;
    this.ghost.on = !!w && i < n - 1;
    if (!w || !this.ghost.on) return;
    const p = (k: number, c: number) => w[clamp(k, 0, n - 1) * PER + c] / 10, t = u - i;
    // A smooth curve through four places, or the ghost would jerk at every one
    const c = (k: number) => { const [a, b, d, e] = [p(i - 1, k), p(i, k), p(i + 1, k), p(i + 2, k)]; return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); };
    this.ghost.pos.set(c(0), c(1), c(2));
    const q = (k: number, out: Quaternion) => out.set(w[k * PER + 3], w[k * PER + 4], w[k * PER + 5], w[k * PER + 6]).normalize();
    q(i, this.ghost.quat).slerp(q(i + 1, this.other), t);
  }

  /** This flight, to be kept if it was the fastest */
  get kept(): Best { return { time: this.time, at: this.at.map((n) => Math.round(n * 1000) / 1000), way: this.way.slice() }; }

  hint(desk: boolean) {
    if (this.phase === 'wait') return this.best ? "The ghost jet is your best run. Beat it [Shaffof samolyot sizning eng tez parvozingiz. Undan o'zing]" : 'Follow the lights through the gates. The clock starts at the first one [Chiroqlar bo\'ylab halqalar ichidan uching. Vaqt birinchi halqadan boshlanadi]';
    const lost = this.rings[this.next - 1]?.state === 2, hasty = this.speed > HASTY;
    // Down from the ridge a jet gathers speed until no hand brings it through the last bends. Whoever misses nothing may go a little faster.
    const wild = this.phase === 'run' && this.speed > (this.missed ? WILD : WILD + 30) && this.since > 1.6;
    if (wild || (lost && hasty && this.since > 1.2 && this.since < 5)) return desk ? 'Too fast: slow down before the turn, hold Q [Juda tez: burilishdan oldin sekinlang, Q ni bosib turing]' : 'Too fast: slow down before the turn [Juda tez: burilishdan oldin tortqini tushiring]';
    if (this.since < 1.6 && lost) return `Gate missed: +${RACE.fine} seconds [Halqa o'tkazib yuborildi: +${RACE.fine} soniya]`;
    // The ridge: from one ring to the next the way goes up by more than 200 metres, and a jet that has just been slowed down for the bends runs out of speed on it.
    const up = this.phase === 'run' && this.next < RACE.rings ? this.ring.at.y - this.was.y : 0;
    if (up > 90 && this.speed < 200) return desk ? 'Climb ahead: add power, hold Shift [Oldinda ko\'tarilish: tortqini oshiring, Shift ni bosib turing]' : 'Climb ahead: add throttle [Oldinda ko\'tarilish: tortqini oshiring]';
    if (this.phase === 'run' && this.speed < 160) return desk ? 'Too slow: add power, hold Shift [Juda sekin: tortqini oshiring, Shift ni bosib turing]' : 'Too slow: add throttle [Juda sekin: tortqini oshiring]';
    if (this.next < 3 && hasty) return desk ? 'Slow down in the turns: Q [Burilishda sekinlang: Q]' : 'Ease the throttle back in the turns [Burilishda tortqini biroz tushiring]';
    if (this.next < 3) return desk ? 'Faster: Shift. Slow down in the turns: Q [Tezroq: Shift. Burilishda sekinlang: Q]' : 'Faster: throttle up. Ease it back in the turns [Tezroq: tortqini tepaga. Burilishda biroz tushiring]';
    return '';
  }
}
