import { Euler, Quaternion, Vector3 } from 'three';
import { guide, meet } from './missile';
import { clamp, type Flight } from './flight';
import { Flares, type Flare } from './flares';
import { RUN, SITES, floor, gorge, met, middle } from './gorge';
import { groundHeight, setGorge } from './terrain-height';

export const STRIKE = { seconds: 110, bombs: 2, flares: 8, missiles: 5 };
/** Above this height over the floor of the gorge the radar sees the jet, and after so many seconds in all it knows for sure */
const CEILING = 330, SEEN = 5;
/** A bomb can steer this far to the side of where it would have fallen, in metres. It bursts a target this near. */
const STEER = 170, BLAST = 45, G = 9.81;
/** Seconds after the last good moment in which a tap still counts: nobody's thumb is quicker than the word */
const GRACE = 0.5;

/** Where a failed mission can be taken up again: the beginning, behind the first bridges, before the ridge. One more lies after the hit. */
const MARKS = [RUN.start, -43_500, -39_700], ESCAPE = MARKS.length;

/** A missile's motor and fins, the seconds it flies, and how near it has to come. It starts from the ground, so it is pushed harder than one from a jet. */
export const SAM = { push: 190, burn: 3.4, most: 30, late: 0.42 }; const LIFE = 12, FUSE = 13, SPENT = 170;
/** A flare draws a missile off while it is this young, if the missile is this near */
const HOT = 4, LURE = 2000;

export type Bomb = { at: Vector3; way: Vector3; help: Vector3; own: boolean };
export type Missile = { at: Vector3; way: Vector3; /** The load it pulls, m/s2 */ pull: Vector3; speed: number; age: number; after: Flare | null };
export type Lost = 'seen' | 'late' | 'missed' | 'hit';

/** What went off: a missile, a bomb beside the target, the leader's bomb on its roof, or the player's inside it */
export type Burst = 'air' | 'ground' | 'open' | 'hit';
/** How far ahead the leader keeps, in metres */
const GAP = 270;

/**
 * The leader's height along the gorge, every `D` metres: 150 m over the floor, but bent no harder than a pilot pulls, about 6 g
 * upwards and 4 g over a crest at the usual 230 m/s. So it leaves the floor well before a ridge instead of jumping over it.
 */
const D = 20, FIRST = -48_000, COUNT = 960, UP = 9e-4, OVER = 8e-4;
let track: { y: Float64Array; rolls: number[] } | null = null;
/** How high the leader's path runs at this place along the gorge */
export function pathHeight(z: number) { const { y } = rail(), u = clamp((z - FIRST) / D, 0, COUNT - 1.001), i = Math.floor(u); return y[i] + (y[i + 1] - y[i]) * (u - i); }

function rail() {
  if (track) return track;
  const y = new Float64Array(COUNT), at = (i: number) => FIRST + i * D, reach = 80;
  for (let i = 0; i < COUNT; i++) { let sum = 0; for (let k = -13; k <= 13; k++) sum += floor(at(i) + k * D); y[i] = sum / 27 + 150; }
  // First the lowest line over the floor that bends no harder than allowed over a crest, then the lowest over that which bends no harder in a pull-up
  const most = (line: Float64Array, bend: number) => line.map((_, i) => { let top = -Infinity; for (let k = -reach; k <= reach; k++) top = Math.max(top, line[clamp(i + k, 0, COUNT - 1)] - bend * (k * D) ** 2 / 2); return top; });
  const high = most(most(y, OVER), UP);
  const line = high.map((_, i) => { let low = Infinity; for (let k = -reach; k <= reach; k++) low = Math.min(low, high[clamp(i + k, 0, COUNT - 1)] + UP * (k * D) ** 2 / 2); return low; });
  const soft = line.map((_, i) => { let sum = 0; for (let k = -6; k <= 6; k++) sum += line[clamp(i + k, 0, COUNT - 1)]; return sum / 13; });
  // Where the path falls away faster than the jet would by itself, it flies on its back: half a roll at each end of such a stretch.
  const rolls: number[] = []; let back = false;
  for (let i = 4; i < COUNT - 4; i++) { const falls: boolean = (soft[i + 4] + soft[i - 4] - 2 * soft[i]) / (4 * D) ** 2 < -(back ? 1 : 1.6) * G / 230 ** 2; if (falls !== back) { back = falls; rolls.push(at(i)); } }
  return (track = { y: soft, rolls });
}

/**
 * The gorge mission: low between the walls where the radar cannot see, up over a ridge, a bomb on the target at the bottom
 * of the bowl behind it, then a hard pull over the far wall, away from the missiles that wait there, and home.
 * Another jet leads the way; its bomb opens the bunker for the player's. The target is an empty bunker on a practice ground.
 */
export class Strike {
  phase: 'run' | 'attack' | 'home' | 'done' | 'lost' = 'run';
  readonly target = new Vector3();
  readonly bombs: Bomb[] = [];
  readonly spot = new Vector3();
  readonly missiles: Missile[] = [];
  /** The boxes are under the air intakes. */
  readonly decoys = new Flares([0.95, -0.75, -1.2]);
  get flares(): Flare[] { return this.decoys.list; }
  get flaresLeft() { return this.decoys.left; }
  /** Pairs of flares that left in the last frame */
  thrown = 0;
  readonly sites = SITES.map(() => new Vector3());
  /** The jet in front */
  readonly lead = { pos: new Vector3(), quat: new Quaternion(), speed: 225, dropped: false };
  /** True once the leader's bomb has opened the roof */
  open = false;
  private launched = 0; private wait = 0; private readonly was = new Vector3();
  left = 0; carried = 0; seen = 0; /** The most the radar has had of the jet */ most = 0; pull = 0; near = Infinity;
  /** Metres from the target at which the last hit fell, and why the mission was lost */
  why: Lost = 'late';
  /** Whether the jet has flown past the target with a bomb still on it */
  passed = false;
  /** Seconds since a bomb would last have reached the target */
  private stale = 9;
  visible = false;
  /** The furthest place reached, from which the mission can go on after a mistake: 0 is the beginning */
  mark = 0;
  /** Seconds for which the player is told that a new one is reached */
  private news = 0;

  /** `from`: the place to start at, as `mark` counts them */
  start(f: Flight, from = 0) {
    const spare = from ? this.left : STRIKE.seconds;
    setGorge(gorge());
    this.target.set(middle(RUN.target), 0, RUN.target); this.target.y = groundHeight(this.target.x, this.target.z);
    this.passed = false; this.stale = 9; this.phase = 'run'; this.left = STRIKE.seconds; this.carried = STRIKE.bombs; this.bombs.length = 0;
    this.seen = this.most = this.pull = 0; this.near = Infinity; this.visible = this.open = false;
    this.missiles.length = this.launched = 0; this.wait = 1.2; this.decoys.reset(STRIKE.flares);
    SITES.forEach(([z, side], i) => { const x = middle(z) + side * 680; this.sites[i].set(x, groundHeight(x, z), z); });
    f.startInAir(0, 225, 0.72);
    this.mark = from; this.news = 0;
    const z = MARKS[from] ?? RUN.target + 350, way = new Vector3(middle(z + 60) - middle(z - 60), 0, 120).normalize();
    f.pos.set(middle(z), floor(z) + 170, z);
    f.vel.copy(way).multiplyScalar(225);
    f.quat.setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-way.x, -way.z));
    // Never with too little time to reach the target from here
    if (from) this.left = Math.max(spare, (RUN.target - z) / 225 + 54); // enough to turn round and come back once
    if (from >= ESCAPE) {
      // The bomb has hit, and the jet is on its way up the far wall.
      this.phase = 'home'; this.carried = 1; this.open = true; this.near = 0; this.left = spare;
      f.startInAir(0, 235, 1);
      f.pos.set(middle(z), this.target.y + 420, z);
      f.quat.setFromEuler(new Euler(0.5, Math.atan2(-way.x, -way.z), 0, 'YXZ'));
      f.vel.set(0, Math.sin(0.44), -Math.cos(0.44)).applyAxisAngle(new Vector3(0, 1, 0), Math.atan2(-way.x, -way.z)).multiplyScalar(235);
    }
    f.stores = this.carried;
    this.was.copy(f.pos);
    this.lead.speed = 225; this.lead.dropped = from >= ESCAPE; this.lead.pos.z = z + GAP; this.guide(0, f);
  }

  /** The leader follows the middle of the gorge, rolls over on its back across a ridge as pilots do, and waits for nobody but the player. */
  private guide(dt: number, f: Flight) {
    const l = this.lead, gap = l.pos.z - f.pos.z;
    l.speed += (clamp(f.speed + (GAP - gap) * 0.35, 130, 400) - l.speed) * Math.min(1, dt * 1.5);
    const z = l.pos.z + l.speed * dt * (this.slope(l.pos.z).z), way = this.slope(z);
    l.pos.set(this.line(z), this.rail(z), z);
    const turn = Math.atan2(this.slope(z + 60).x, this.slope(z + 60).z) - Math.atan2(this.slope(z - 60).x, this.slope(z - 60).z);
    const s = (a: number, b: number) => { const t = clamp((z - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const roll = Math.atan(turn / 120 * l.speed ** 2 / G) + Math.PI * rail().rolls.reduce((sum, at) => sum + s(at - 170, at + 170), 0);
    // The air over rock is never still: his wings rock a degree or so, and his nose a tenth of that.
    const rock = 0.014 * Math.sin(z / 21) + 0.010 * Math.sin(z / 13.3 + 2) * Math.sin(z / 190), nod = 0.0015 * Math.sin(z / 40);
    l.quat.setFromEuler(new Euler(Math.asin(way.y) + nod + 0.04 * Math.cos(roll), Math.atan2(-way.x, -way.z), roll + rock, 'YXZ'));
    if (!l.dropped && this.target.z > z) {
      const down = l.pos.y - this.target.y, vy = way.y * l.speed, t = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * G * down))) / G;
      if (z > RUN.ridge + 500 && this.target.z - z < l.speed * way.z * t) {
        l.dropped = true;
        const v = way.clone().multiplyScalar(l.speed), help = this.target.clone().sub(l.pos).addScaledVector(v, -t).setY(0).divideScalar(t);
        this.bombs.push({ at: l.pos.clone(), way: v, help, own: false });
      }
    }
  }

  // He flies by hand: a few metres to one side and the other, a little high and a little low, and always on his way back to the middle.
  private line(z: number) { return middle(z) + 3.5 * Math.sin(z / 330) + 0.8 * Math.sin(z / 150 + 1); }
  private rail(z: number) { return pathHeight(z) + 2.2 * Math.sin(z / 260 + 2) + 0.4 * Math.sin(z / 95); }
  private slope(z: number) { return new Vector3(this.line(z + 20) - this.line(z - 20), this.rail(z + 20) - this.rail(z - 20), 40).normalize(); }

  /** Whether the easy controls keep the jet to the leader's way: through the gorge, over the ridge and down to the target, until the bomb is gone */
  led(f: Flight) { return this.phase === 'run' || (this.phase === 'attack' && !this.passed && f.pos.z < this.target.z && !this.bombs.some((b) => b.own)); }

  flare(f: Flight) { return this.phase !== 'done' && this.phase !== 'lost' && this.decoys.throw(f); }

  /** The missile that is nearest to the jet and still after it, in metres */
  threat(f: Flight) {
    let near: Missile | null = null, far = Infinity;
    for (const m of this.missiles) { const d = m.at.distanceTo(f.pos); if (!m.after && d < far) { near = m; far = d; } }
    return near && { missile: near, far };
  }

  /** Launchers fire at a jet that has come up over the walls. Each missile bends towards it, or towards a fresh flare. */
  private defend(dt: number, f: Flight, onBurst: (at: Vector3, what: Burst) => void, onLaunch: (at: Vector3) => void) {
    this.thrown = this.decoys.update(dt, f);
    if (this.phase === 'home' && this.launched < STRIKE.missiles && f.pos.y > this.target.y + 260 && (this.wait -= dt) <= 0) {
      // Not from right below, and never from behind a jet that is already far away
      const ready = this.sites.filter((s) => { const d = s.distanceTo(f.pos); return d > 900 && d < 5200; });
      if (ready.length) {
        const from = ready[(this.launched * 3 + 1) % ready.length];
        this.missiles.push({ at: from.clone().add(new Vector3(0, 6, 0)), way: new Vector3(0, 1.4, 0).add(f.pos.clone().sub(from).normalize()).normalize(), pull: new Vector3(), speed: 60, age: 0, after: null });
        this.launched++; this.wait = 2.6; onLaunch(from);
      } else if (f.pos.z > RUN.wall + 2500) this.launched = STRIKE.missiles;
    }
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i], n = Math.ceil(dt / 0.02);
      m.age += dt;
      const far = m.at.distanceTo(f.pos);
      if (!m.after && far < LURE) m.after = this.flares.find((a) => a.age < HOT && a.at.distanceTo(m.at) < LURE) ?? null;
      let gone = m.age > LIFE;
      for (let k = 0; k < n && !gone; k++) {
        const h = dt / n, goal = m.after ? m.after.at : f.pos, move = m.after ? m.after.way : f.vel, to = goal.clone().addScaledVector(move, (k + 1) * h - dt).sub(m.at), d = to.length();
        to.addScaledVector(move, meet(to, move, Math.max(m.speed, 300))).normalize();
        m.speed = guide(m.way, m.pull, m.speed, m.age, SAM, to, h);
        // Too slow to follow anybody, or already past: it does not come round for a second try.
        if (m.age > SAM.burn && m.speed < SPENT || m.age > 1.5 && m.way.dot(to) < 0) gone = true;
        m.at.addScaledVector(m.way, m.speed * h);
        if (d < FUSE + m.speed * h * 0.5) { gone = true; if (!m.after) { onBurst(m.at, 'air'); this.lose('hit'); return; } }
        else if (m.at.y < groundHeight(m.at.x, m.at.z) && m.age > 0.6) gone = true;
      }
      if (gone) { onBurst(m.at, 'air'); this.missiles.splice(i, 1); }
    }
  }

  /** Flying through a bridge ends the flight. The crossing is found between two frames, so a slow screen cannot jump over it. */
  private cross(f: Flight) {
    if (met(this.was, f.pos)) f.crash = 'bridge';
    this.was.copy(f.pos);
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
    // The right one goes first.
    f.shed(this.carried > 1 ? 1 : -1); f.stores = --this.carried;
    const t = Math.max(this.fall(f, this.spot), 0.1), help = this.target.clone().sub(this.spot);
    // Within reach its fins bring it onto the target; otherwise it simply falls.
    if (help.length() < STEER || this.stale < GRACE) help.divideScalar(t); else help.set(0, 0, 0);
    this.bombs.push({ at: f.pos.clone().add(new Vector3(0, -2, 0).applyQuaternion(f.quat)), way: f.vel.clone(), help, own: true });
    return true;
  }

  update(dt: number, f: Flight, onBurst: (at: Vector3, what: Burst) => void, onLaunch: (at: Vector3) => void = () => {}) {
    if (this.phase === 'done' || this.phase === 'lost') return;
    this.guide(dt, f);
    this.cross(f);
    this.defend(dt, f, onBurst, onLaunch);
    if ((this.phase as string) === 'lost') return;
    this.pull = Math.max(this.pull, f.load);
    if (this.phase !== 'home') this.left = Math.max(0, this.left - dt);
    this.stale = this.ready(f) ? 0 : this.stale + dt;
    const z = f.pos.z;
    this.news = Math.max(0, this.news - dt);
    const reached = this.phase === 'home' ? ESCAPE : this.phase === 'run' && z > (MARKS[this.mark + 1] ?? Infinity) && !f.crash ? this.mark + 1 : this.mark;
    if (reached > this.mark) { this.mark = reached; this.news = 3; }
    this.visible = this.phase === 'run' && z < RUN.ridge - 500 && (f.pos.y > floor(z) + CEILING || Math.abs(f.pos.x - middle(z)) > 1100);
    this.seen = Math.min(1, Math.max(0, this.seen + (this.visible ? dt : -dt * 0.5) / SEEN)); this.most = Math.max(this.most, this.seen);
    if (this.phase === 'run' && z > RUN.ridge - 300) this.phase = 'attack';

    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      if (!b) continue;
      // Small steps, so that at any frame rate it meets the ground and not the inside of a hill
      const n = Math.ceil(dt / 0.02);
      for (let k = 0; k < n; k++) {
        b.at.addScaledVector(b.way, dt / n).addScaledVector(b.help, dt / n); b.at.y -= G * (dt / n) ** 2 / 2; b.way.y -= G * dt / n;
        const ground = groundHeight(b.at.x, b.at.z);
        if (b.at.y > ground) continue;
        b.at.y = ground;
        const away = b.at.distanceTo(this.target), hit = away < BLAST;
        this.bombs.splice(i, 1);
        if (hit && !b.own) this.open = true;
        // The two bombs fall close together: the leader's is always the one that opens the roof.
        if (hit && b.own && !this.open) { this.open = this.lead.dropped = true; this.bombs.length = 0; onBurst(b.at.clone(), 'open'); }
        if (hit && b.own) { this.near = Math.min(this.near, away); this.phase = 'home'; }
        onBurst(b.at, !hit ? 'ground' : b.own ? 'hit' : 'open');
        break;
      }
    }

    if (this.phase === 'home') { if (!this.missiles.length && (z > RUN.home || Math.hypot(f.pos.x - this.target.x, z - this.target.z) > 9000)) this.phase = 'done'; return; }
    if (this.seen >= 1) this.lose('seen');
    else if (this.bombs.some((b) => b.own)) return;
    else if (!this.carried || z > RUN.wall + 400) this.lose('missed');
    else if (!this.left) this.lose('late');
    if (z > this.target.z + 200) this.passed = true;
  }

  private lose(why: Lost) { this.phase = 'lost'; this.why = why; }

  hint(f: Flight, desk: boolean, elapsed: number) {
    const threat = this.threat(f);
    // Too early a flare has burnt out before the missile is near enough to follow it.
    if (threat) return threat.far > LURE ? 'Missile launch! Let it come closer, get ready [Raketa uchdi! Yaqinlashsin, tayyor turing]' : desk ? 'Now! Press Space: flares [Hozir! Probelni bosing: tuzoq]' : 'Now! Tap Flares [Hozir! Tuzoqni bosing]';
    if (this.visible && f.warned > 3) return "Radar sees you! Get lower [Radar sizni ko'ryapti! Pastroq uching]";
    if (this.news && this.phase === 'run') return 'Checkpoint: if you crash, you continue from here [Nuqta saqlandi: xato qilsangiz, shu yerdan davom etasiz]';
    if (this.phase === 'home') return f.pos.z < RUN.wall + 300 ? (desk ? 'Direct hit! Hold S and climb [Tegdi! S ni bosib turing, balandlang]' : 'Direct hit! Pull the stick down and climb [Tegdi! Dastakni pastga torting, balandlang]') : "You're clear of the mountains. Fly straight [Tog'dan chiqdingiz. To'g'ri uching]";
    if (this.phase === 'attack' && !this.bombs.some((b) => b.own)) {
      // Flown past it: the way back is round to the side on which it lies.
      const x = this.target.x - f.pos.x, z = this.target.z - f.pos.z, far = Math.hypot(x, z);
      if (x * f.vel.x + z * f.vel.z < -0.2 * far * f.speed) { const right = x * -f.vel.z + z * f.vel.x > 0; return desk ? `Target is behind you: climb, then turn back with ${right ? 'D' : 'A'} [Nishon orqada qoldi: balandlang, keyin ${right ? 'D' : 'A'} bilan qayrilib qayting]` : `Target is behind you: climb and turn back ${right ? 'right' : 'left'} [Nishon orqada qoldi: balandlab, ${right ? "o'ngga" : 'chapga'} qayrilib qayting]`; }
    }
    if (this.phase === 'attack') return this.bombs.some((b) => b.own) ? (desk ? 'Bomb away! Now hold S [Bomba tashlandi! Endi S ni bosib turing]' : 'Bomb away! Pull the stick down [Bomba tashlandi! Dastakni pastga torting]') : this.ready(f) ? (desk ? 'Now! Press R [Hozir! R ni bosing]' : 'Now! Tap Drop [Hozir! Tashlashni bosing]') : 'Put the circle on the target [Doirachani nishon ustiga keltiring]';
    if (f.pos.z > RUN.ridge - 2600) return "Go over the ridge: the target is behind it [Do'nglikdan oshing: nishon uning ortida]";
    // Turns cost speed, and the throttle stands where the mission began.
    if (this.phase === 'run' && f.speed < 165) return desk ? "Too slow: add power, hold Shift [Juda sekin: tortqini oshiring, Shift ni bosib turing]" : 'Too slow: add throttle [Juda sekin: tortqini oshiring]';
    if (elapsed < 7) return 'Follow the jet ahead, through the gates [Oldingi samolyot ortidan, ramkalar ichidan uching]';
    return elapsed < 14 && f.warned > 4 ? "Stay low: the radar will see you [Balandlamang: radar ko'rib qoladi]" : '';
  }
}
