import { FEED, clamp, type Flight } from './flight';

/** In a gorge: how far ahead the walls are felt, in seconds, and metres to each side of the middle that are the player's own */
const SOON = 1.2, FREE = 34;
/** The strongest push to the side there, in m/s2: about 5 g on the wings */
const HARD = 50;
/** The hardest push, in g: the jets stand -3, but that drives the blood to the head, and a pilot who wants to go down hard rolls over instead. By judgement */
const PUSH = -1.5;
/** Seconds that the load is asked for ahead of the bank */
const LEAD = 0.3;

/** How high over the line it would be after `t` seconds, straight on */
const above = (f: Flight, line: (z: number) => [number, number], t: number) => f.pos.y + f.vel.y * t - line(f.pos.z + f.vel.z * t)[1];

/**
 * Easy flying: the stick says where to go, not how the wings should roll. To the side: the jet banks and comes round by itself.
 * Up and down: its path rises or sinks. Near the runway with the wheels out it rounds out by itself. Let go, and it levels its wings and keeps its path. It works the same stick as the player's.
 */
export class Assist {
  /** The path to be kept, in radians above the horizon; null while the hand decides */
  private path: number | null = null;
  private trim = 0;
  /** How fast the speed changes, m/s2, and the speed a step before */
  private gain = 0; private was = 0;
  /** Seconds since the hand let go, and whether the jet is on its way out of a dive */
  private free = 0; private out = false;
  /** Whether the jet has rolled onto its back to pull itself down */
  private over = false;
  reset() { this.over = false; this.path = null; this.out = false; this.free = this.trim = this.gain = this.was = 0; }

  /**
   * `x`, `y`: the hand, -1 to 1, right and pull. `save`: pulls away from the ground by itself.
   * `roll`: with a `line`, a way down that is too steep for a push is flown as the leader does, on the back and pulling.
   * `line`: the middle of a gorge. There the jet banks and pulls harder, and is held off the walls and the floor: inside the free space the hand alone decides.
   */
  fly(f: Flight, x: number, y: number, dt: number, save = true, line: ((z: number) => [x: number, y: number]) | null = null, roll = false) {
    f.guided = true;
    const c = f.controls, { bank } = f.attitude(), V = Math.max(f.speed, 30), now = Math.asin(clamp(f.vel.y / V, -1, 1)), quick = clamp((f.indicated - 60) / 90, 0, 1);
    if (line) {
      // Where the jet will be in a moment, against the way of the gorge there. It runs towards +z, so its left is on the +x side.
      const [mx, my] = line(f.pos.z + f.vel.z * SOON), aside = f.pos.x + f.vel.x * SOON - mx, high = f.pos.y + f.vel.y * SOON - my, out = clamp((Math.abs(aside) - FREE) / 70, 0, 1);
      const back = Math.sign(aside) * Math.sign(f.vel.z || 1);
      x = clamp(x * (1 - out) + back * out, -1, 1);
      const under = clamp((-high - 28) / 50, 0, 1), over = clamp((high - 62) / 60, 0, 1); y = clamp(y * (1 - Math.max(under, over)) + under - over, -1, 1);
    }
    // The stick is round, so a corner gives only 0.7 of each: pushed there, both are meant in full.
    if (!line) { const full = Math.min(Math.hypot(x, y) / Math.max(Math.abs(x), Math.abs(y), 0.01), 1 / Math.max(Math.abs(x), Math.abs(y), 0.01)); x *= Math.max(full, 1); y *= Math.max(full, 1); }
    // A thumb that pushes aside is never quite level: what it is off by is not meant, and in a steep bank it would throw the jet up or down.
    if (!line) y = Math.sign(y) * Math.max(0, Math.abs(y) - 0.2 * Math.abs(x)) / (1 - 0.2 * Math.min(Math.abs(x), 1));
    // A climb costs speed. As it runs out the way up is made flatter, until what the engine gives is enough to hold it: the jet never hangs on its nose.
    const top = line || c.gearDown ? 0.95 : 0.02 + 0.93 * clamp((f.indicated - f.spec.approach.speed * 1.15 + this.gain * 2.5) / 60, 0, 1);
    if (this.was) this.gain += ((V - this.was) / Math.max(dt, 0.001) - this.gain) * Math.min(1, dt * 2); this.was = V;
    const danger = save && f.pullUp && !c.gearDown;
    // In the gorge the hand asks for a push to the side and one up or down; bank and load follow from both, so that neither spoils the other.
    const across = line ? clamp(x, -1, 1) * HARD * quick : 0;
    let tilt = danger ? 0 : clamp(x, -1, 1) * (0.42 + 0.72 * quick + (0.17 * quick + 0.065 * clamp((f.indicated - 215) / 55, 0, 1)) * Math.abs(x) ** 3);
    // Let go under load, the path goes on bending while the load runs out: it is kept where it comes to rest, not where the hand left it.
    const ease = f.spec.ride && !line ? (f.load * Math.cos(bank) - Math.cos(now)) * 9.81 / V * 0.5 * (1 - f.gear) : 0;
    const want = danger ? 0.5 : Math.abs(y) > 0.04 ? null : Math.min(top, (this.path ??= Math.abs(now) < 0.05 && !c.gearDown ? 0 : clamp(now + ease, -1.1, 1.1)));
    if (want === null || danger) this.path = want === null || Math.abs(y) > 0.04 ? null : 0; // saved from the ground it flies on level, not down the old way again
    // Let go in a steep dive it comes level by itself, after a moment in which a short pause of the thumb changes nothing. A gentle way down is kept: it is meant.
    this.free = Math.hypot(x, y) > 0.04 ? 0 : this.free + dt; if (!this.free) this.out = false;
    if (this.free > 1 && this.path !== null && !line && !c.gearDown && (this.path < -0.17 || this.out)) { this.path = Math.min(0, this.path + 0.11 * dt); this.out = this.path < 0; }
    // With the hand on the stick the path bends as fast as it asks, but never over the top.
    const room = y > 0 ? clamp((top - now) * 3, -0.5, 1) : clamp((0.95 + now) * 3, 0, 1); let turn = want === null ? y * Math.abs(y) ** 0.4 * (0.10 + 0.20 * quick) * room * (y < 0 && !line ? Math.max(Math.cos(bank), 0.35) : 1) : clamp((want - now) * (danger || line || c.gearDown ? 1.4 : 0.8), -0.12, danger ? 0.45 : 0.16);
    // Wheels out and the ground close: the lower, the slower it may sink, down to a soft touch. A hand that rounds out more than that still decides.
    // Both are taken a second ahead, since the wing needs that long to answer.
    const h = f.heightAboveGround, soon = now + (f.load - Math.cos(now)) * 9.81 / V * 0.7, floor = save && c.gearDown && h < 45 ? Math.asin(clamp(-(1 + Math.max(0, h + f.vel.y * 1.1) * 0.2) / V, -1, 0)) : -2;
    if (floor > -2) { turn = Math.max(turn, clamp((floor - soon) * 1.6, -0.12, 0.2)); if (this.path !== null) this.path = Math.max(this.path, floor); }
    // Wheels in and the nose held down: the nearer the ground, the flatter the way, so that it ends level some 60 m up instead of in leaps
    // between the hand that pushes and the rescue that pulls. Hills ahead are still the rescue's.
    if (save && !danger && !c.gearDown && !line) {
      const least = Math.asin(clamp(-Math.max(0, h + f.vel.y * 0.8 - 80) / 7 / V, -1, 0));
      if (least > now - 0.35) turn = Math.max(turn, clamp((least - soon) * 1.3, -0.12, 0.25));
      if (this.path !== null) this.path = Math.max(this.path, least);
    }
    // What the wing must carry: the turn of the path, and the weight, more of it in a bank.
    // Pushed for seconds on end the engine would run dry (`drained`): before it does, the push eases until the fuel lies in its tank again.
    const least = PUSH * clamp((FEED * 0.6 - f.drained) / (FEED * 0.12), 0, 1);
    const g = 9.81, lift = line ? V * turn / g + Math.cos(now) : Math.max(V * turn / g + Math.cos(now), least);
    if (line) tilt = Math.atan2(across, Math.max(lift * g, 3));
    // Rolling upright again takes a second, and bending the way up two more: on its back only while the way goes on down that long.
    this.over = !!line && roll && lift < (this.over ? -0.2 : -1.2) && above(f, line, 2.2) > 30 && above(f, line, 3.2) > 10;
    if (this.over) { tilt = Math.atan2(across, lift * g); if (Math.abs(tilt - bank) > Math.PI) tilt += Math.sign(bank) * 2 * Math.PI; }
    // Aside and down at once is a turn that goes down: the wing keeps pulling to the side and the bank grows past the vertical, instead of a push that stops the turn.
    const side = Math.tan(Math.abs(tilt)), slice = !line && !danger && y < 0 ? clamp((side - 0.2) * 2.5, 0, 1) : 0, down = Math.max(lift, side < 1.5 ? 0.45 - 0.5 * side : -0.2 * side);
    if (slice) tilt = Math.sign(tilt) * (Math.abs(tilt) + (Math.max(Math.atan2(side, down), Math.abs(tilt)) - Math.abs(tilt)) * slice);
    const need = this.over ? Math.min(Math.hypot(across / g, lift), 5.5) * clamp(Math.cos(tilt - bank), 0, 1) : line ? (lift < 0.3 && Math.abs(across) < 12 ? Math.max(lift, -1.4) : Math.hypot(across / g, Math.max(lift, 0.3)) * clamp(Math.cos(tilt - bank), 0.2, 1)) : Math.max(lift, slice ? down : least) / Math.max(Math.cos(bank), 0.18) * (1 - slice) + Math.hypot(side, down) * clamp(Math.cos(tilt - bank), 0, 1) * slice, miss = need - f.load;
    c.roll = clamp((tilt - bank) * (line ? 2.2 : 1.5) - f.rates.roll * 0.22, -1, 1);
    // A jet whose stick asks for load is asked for it outright; only what is left over has to be found by trying. Else it nods when let go.
    const wheels = line ? 0 : f.gear, asks = f.spec.ride && !line ? 1 - f.gear : 0;
    // What the jet carries with the stick let go: it holds a level turn by itself up to 66 degrees of bank, and less of it beyond (`rotate` in flight.ts).
    const helped = clamp((1.75 - Math.abs(bank)) / 0.5, 0, 1), level = Math.cos(f.attitude().pitch) * (Math.cos(bank) + Math.tan(clamp(Math.abs(bank), 0, 1.15)) * Math.abs(Math.sin(bank)) * helped);
    // While the wings still roll the load is asked for the bank that is coming, as a pilot pulls into a turn: else the nose sinks first and nods after.
    const soonBank = clamp(bank + f.rates.roll * LEAD, Math.min(bank, tilt), Math.max(bank, tilt)), ahead = (1 - slice) * asks * (lift / Math.max(Math.cos(soonBank), 0.18) - lift / Math.max(Math.cos(bank), 0.18)),
      ask = (need + ahead - level) / Math.max(need + ahead > level ? f.most - level : level - f.spec.minLoad, 1);
    this.trim = clamp(this.trim + miss * dt * ((line ? 0.6 : 0.35) - (0.35 - 0.2 * clamp(1 - Math.abs(miss), 0, 1)) * asks) * (1 - 0.7 * wheels), -0.5 + 0.35 * asks, (line ? 0.9 : 0.7) - 0.5 * asks);
    // Never further than the wing still lifts, even in a jet that can go on: there the nose would stand upright and the jet fall over.
    const slow = f.alpha > Math.min(f.spec.maxAlpha, 0.5) - 0.10 || f.stalling;
    // Over the runway the tail hangs low: the nose is held below the angle at which it would scrape.
    const high = c.gearDown && f.heightAboveGround < 25 ? clamp((f.spec.tail - 0.045 - f.attitude().pitch) * 12, -0.3, 1) : 1;
    // With the wheels out the stick turns the nose instead: it is asked for the turn of the path, and for what the wing still lacks in angle.
    const nose = (turn + miss * 0.18) / Math.min(0.36, 78 / Math.max(V, 60));
    c.pitch = clamp(ask * asks + miss * (0.22 - 0.17 * asks) * (1 - wheels) + nose * wheels + this.trim - f.rates.pitch * 0.3 * (1 - asks) * (1 - wheels), -1, Math.min(slow ? 0.1 : 1, high));
  }
}

/** Radians from the aim within which the steadying hand is felt, and how much of the stick it may move */
const WITHIN = 0.12, MOST = 0.3;

/**
 * Air fight on a phone: a thumb acts a fifth of a second late, and with that nobody keeps the ring on a turning jet. Once the player has brought
 * it close, the flight computer damps the last swings and follows the turn. It never searches, and a stick pushed right over always wins.
 */
export class Steady {
  private held = 0;
  reset() { this.held = 0; }

  /** `right`, `up`: radians from the ring to the jet, seen from the seat */
  aim(f: Flight, right: number, up: number, dt: number) {
    const c = f.controls, hand = Math.abs(c.pitch) + Math.abs(c.roll) > 0.03, off = Math.hypot(right, up), k = f.stalling || f.pullUp ? 0 : clamp((WITHIN - off) / (WITHIN * 0.5), 0, 1);
    if (!k) { this.held *= Math.exp(-dt * 4); return; }
    // The load that the turn needs is found while the ring lies close.
    this.held = clamp(this.held + up * dt * 14 * k, -MOST, MOST);
    c.pitch = clamp(c.pitch + clamp((up * 9 + this.held) * k, -MOST, MOST), -1, 1);
    // To the side the nose is brought over by the pedals and a little bank, as long as a hand is on the stick: let go, the wings stay as they are.
    if (!hand) return;
    c.yaw = clamp(c.yaw + clamp(right * 14 * k, -MOST, MOST), -1, 1);
    c.roll = clamp(c.roll + clamp((right * 6 - f.rates.roll * 0.12) * k, -MOST, MOST), -1, 1);
  }
}
